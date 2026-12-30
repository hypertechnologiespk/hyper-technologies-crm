import { PrismaClient, type Company, type PipelineStage } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  sqliteOptimized: boolean | undefined;
  companyCache: { data: Company; expiresAt: number } | undefined;
  stagesCache: { data: PipelineStage[]; expiresAt: number } | undefined;
  lastOverdueSyncAt: number | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

const CACHE_TTL_MS = 60_000;
const OVERDUE_SYNC_TTL_MS = 60_000;

/**
 * Configures SQLite for high-concurrency low-latency reads/writes (WAL mode, 16MB cache,
 * memory temp store, busy timeout). Safely no-ops if connected to PostgreSQL.
 */
export async function ensureSqlitePerformancePragmas() {
  if (globalForPrisma.sqliteOptimized) return;
  globalForPrisma.sqliteOptimized = true;
  try {
    await prisma.$queryRawUnsafe('PRAGMA journal_mode = WAL;');
    await prisma.$queryRawUnsafe('PRAGMA synchronous = NORMAL;');
    await prisma.$queryRawUnsafe('PRAGMA busy_timeout = 5000;');
    await prisma.$queryRawUnsafe('PRAGMA cache_size = -16000;');
    await prisma.$queryRawUnsafe('PRAGMA temp_store = MEMORY;');
  } catch {
    // Non-SQLite database provider (e.g. PostgreSQL) — ignore pragmas safely
  }
}

export const DEFAULT_PIPELINE_STAGES = [
  { key: 'new_opportunity', name: 'New Opportunity', order: 1, defaultProbability: 10, color: '#64748B', isWon: false, isLost: false },
  { key: 'contacted', name: 'Contacted', order: 2, defaultProbability: 25, color: '#0284C7', isWon: false, isLost: false },
  { key: 'qualified', name: 'Qualified', order: 3, defaultProbability: 45, color: '#2563EB', isWon: false, isLost: false },
  { key: 'proposal', name: 'Proposal', order: 4, defaultProbability: 65, color: '#7C3AED', isWon: false, isLost: false },
  { key: 'negotiation', name: 'Negotiation', order: 5, defaultProbability: 85, color: '#D97706', isWon: false, isLost: false },
  { key: 'won', name: 'Won', order: 6, defaultProbability: 100, color: '#059669', isWon: true, isLost: false },
  { key: 'lost', name: 'Lost', order: 7, defaultProbability: 0, color: '#DC2626', isWon: false, isLost: true },
] as const;

export function invalidateCompanySettingsCache() {
  globalForPrisma.companyCache = undefined;
}

export async function ensureCompanySettings(): Promise<Company> {
  void ensureSqlitePerformancePragmas();
  const now = Date.now();
  if (globalForPrisma.companyCache && globalForPrisma.companyCache.expiresAt > now) {
    return globalForPrisma.companyCache.data;
  }

  let company = await prisma.company.findFirst();
  if (!company) {
    company = await prisma.company.create({
      data: {
        name: 'Hyper Technologies PK',
        shortCode: 'HT',
        city: 'Karachi',
        country: 'Pakistan',
        currency: 'PKR',
        timezone: 'Asia/Karachi',
      },
    });
  }

  globalForPrisma.companyCache = { data: company, expiresAt: now + CACHE_TTL_MS };
  return company;
}

export async function ensurePipelineStages(): Promise<PipelineStage[]> {
  void ensureSqlitePerformancePragmas();
  const now = Date.now();
  if (globalForPrisma.stagesCache && globalForPrisma.stagesCache.expiresAt > now) {
    return globalForPrisma.stagesCache.data;
  }

  const existing = await prisma.pipelineStage.findMany({ orderBy: { order: 'asc' } });
  if (existing.length >= DEFAULT_PIPELINE_STAGES.length) {
    globalForPrisma.stagesCache = { data: existing, expiresAt: now + CACHE_TTL_MS };
    return existing;
  }

  for (const s of DEFAULT_PIPELINE_STAGES) {
    await prisma.pipelineStage.upsert({
      where: { key: s.key },
      update: {},
      create: { ...s },
    });
  }
  const stages = await prisma.pipelineStage.findMany({ orderBy: { order: 'asc' } });
  globalForPrisma.stagesCache = { data: stages, expiresAt: now + CACHE_TTL_MS };
  return stages;
}

/**
 * Throttled overdue sync (at most once per 60s) so GET endpoints stay purely read-fast
 * without issuing SQLite write locks on every dashboard/list refresh.
 */
export async function syncOverdueRecordsIfNeeded(now: Date = new Date()) {
  const ts = now.getTime();
  if (
    globalForPrisma.lastOverdueSyncAt &&
    ts - globalForPrisma.lastOverdueSyncAt < OVERDUE_SYNC_TTL_MS
  ) {
    return;
  }
  globalForPrisma.lastOverdueSyncAt = ts;
  await Promise.all([
    prisma.task.updateMany({
      where: { status: { in: ['PENDING', 'IN_PROGRESS'] }, dueDate: { lt: now } },
      data: { status: 'OVERDUE' },
    }),
    prisma.invoice.updateMany({
      where: {
        deletedAt: null,
        paymentStatus: { in: ['UNPAID', 'PARTIALLY_PAID'] },
        dueDate: { lt: now },
        balanceDue: { gt: 0.01 },
      },
      data: { paymentStatus: 'OVERDUE' },
    }),
  ]);
}
