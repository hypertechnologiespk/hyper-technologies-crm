'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Activity as ActivityIcon,
  AlertTriangle,
  ArrowRight,
  Banknote,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  Circle,
  Clock,
  FileText,
  Plus,
  RefreshCw,
  TrendingUp,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorBanner,
  Input,
  Skeleton,
  StatusBadge,
} from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { useTheme } from '@/components/theme/theme-provider';
import { AiSummaryPanel } from '@/components/ai/ai-summary-panel';
import { cn, formatCurrency, formatDate, formatDateTime, formatNumber, getInitials } from '@/lib/format';

type DatePreset = 'all' | 'today' | 'week' | 'month' | 'last30' | 'year' | 'custom';

const DATE_PRESETS: Array<{ value: DatePreset; label: string }> = [
  { value: 'all', label: 'All Time' },
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'This Week' },
  { value: 'month', label: 'This Month' },
  { value: 'last30', label: 'Last 30 Days' },
  { value: 'year', label: 'This Year' },
  { value: 'custom', label: 'Custom' },
];

interface DashboardData {
  range: string;
  currency: string;
  kpis: {
    totalCustomers: number;
    totalLeads: number;
    activeDeals: number;
    activePipelineValue: number;
    totalRevenue: number;
    wonRevenueInRange: number;
    pendingPayments: number;
    unpaidInvoiceCount: number;
    conversionRate: number;
    convertedLeads: number;
    newCustomersThisMonth: number;
    overdueTasks: number;
  };
  revenueOverview: Array<{ month: string; collected: number; invoiced: number }>;
  monthlySalesPerformance: Array<{
    month: string;
    wonValue: number;
    pipelineValue: number;
    dealsWon: number;
  }>;
  leadConversionChart: Array<{ status: string; label: string; count: number; budget: number }>;
  pipelineOverview: Array<{
    id: string;
    key: string;
    name: string;
    color: string;
    isWon: boolean;
    isLost: boolean;
    dealCount: number;
    totalValue: number;
    weightedValue: number;
  }>;
  recentCustomers: Array<{
    id: string;
    customerCode: string;
    fullName: string;
    companyName: string | null;
    city: string | null;
    status: string;
    category: string;
    createdAt: string;
    assignedEmployee: { id: string; fullName: string } | null;
  }>;
  recentActivities: Array<{
    id: string;
    action: string;
    entityType: string;
    entityLabel: string | null;
    details: string | null;
    createdAt: string;
    actor: { id: string; fullName: string } | null;
  }>;
  upcomingTasks: Array<{
    id: string;
    title: string;
    dueDate: string;
    priority: string;
    effectiveStatus: string;
    assignedEmployee: { id: string; fullName: string } | null;
    customer: { id: string; fullName: string; companyName: string | null } | null;
  }>;
  pendingFollowUps: Array<{
    id: string;
    leadCode: string;
    fullName: string;
    company: string | null;
    status: string;
    priority: string;
    nextFollowUpDate: string;
    estimatedBudget: number;
    owner: { id: string; fullName: string } | null;
  }>;
  topSalesReps: Array<{
    id: string;
    fullName: string;
    roleLabel: string;
    department: string;
    wonDeals: number;
    openDeals: number;
    wonRevenue: number;
    openRevenue: number;
    convertedLeads: number;
    completedTasks: number;
  }>;
}

function compactAxis(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(0)}k`;
  return String(value);
}

export default function ExecutiveDashboardPage() {
  const { toast } = useToast();
  const { chartPalette } = useTheme();
  const [range, setRange] = React.useState<DatePreset>('all');
  const [customFrom, setCustomFrom] = React.useState('');
  const [customTo, setCustomTo] = React.useState('');
  const [data, setData] = React.useState<DashboardData | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [completingTaskId, setCompletingTaskId] = React.useState<string | null>(null);

  const abortRef = React.useRef<AbortController | null>(null);

  const fetchDashboard = React.useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ range });
      if (range === 'custom') {
        if (customFrom) params.set('from', customFrom);
        if (customTo) params.set('to', customTo);
      }
      const res = await fetch(`/api/dashboard?${params.toString()}`, {
        signal: controller.signal,
      });
      if (!res.ok) throw new Error('Could not load dashboard metrics');
      const json = await res.json();
      setData(json);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [range, customFrom, customTo]);

  React.useEffect(() => {
    if (range === 'custom' && !customFrom && !customTo) return;
    void fetchDashboard();
    return () => abortRef.current?.abort();
  }, [fetchDashboard, range, customFrom, customTo]);

  const handleQuickComplete = async (taskId: string, title: string) => {
    setCompletingTaskId(taskId);
    try {
      const res = await fetch(`/api/tasks/${taskId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'COMPLETED' }),
      });
      if (!res.ok) throw new Error('Unable to complete task');
      toast({
        title: 'Task completed',
        description: title,
        type: 'success',
      });
      fetchDashboard();
    } catch {
      toast({ title: 'Could not complete task', type: 'error' });
    } finally {
      setCompletingTaskId(null);
    }
  };

  const currency = data?.currency || 'PKR';
  const maxPipelineStageValue = Math.max(
    1,
    ...(data?.pipelineOverview.map((s) => s.totalValue) ?? [1])
  );

  return (
    <div className="space-y-6">
      {/* Executive Header + Date Filter Controls */}
      <div className="flex flex-col justify-between gap-4 border-b border-line/80 pb-5 xl:flex-row xl:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-[28px]">
              Executive Dashboard
            </h1>
            <Badge tone="blue">Live Database</Badge>
          </div>
          <p className="mt-1 text-sm text-ink-secondary">
            Real-time overview of Hyper Technologies PK customers, sales pipeline, revenue, AI insights, and team execution.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="glass-card flex flex-wrap items-center gap-1 rounded-xl p-1">
            {DATE_PRESETS.map((p) => (
              <button
                key={p.value}
                type="button"
                onClick={() => setRange(p.value)}
                className={cn(
                  'whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors',
                  range === p.value
                    ? 'bg-brand text-white shadow-sm'
                    : 'text-ink-secondary hover:bg-surface-muted hover:text-ink'
                )}
              >
                {p.label}
              </button>
            ))}
          </div>

          <Button size="icon" variant="outline" onClick={fetchDashboard} aria-label="Refresh dashboard">
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
          </Button>
        </div>
      </div>

      {/* User-Friendly Quick Action Shortcut Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-ink-secondary">Quick Actions:</span>
        {[
          { label: 'New Customer', href: '/customers?new=1', icon: Users },
          { label: 'New Lead', href: '/leads?new=1', icon: UserPlus },
          { label: 'New Deal', href: '/pipeline?new=1', icon: Briefcase },
          { label: 'New Task', href: '/tasks?new=1', icon: Plus },
          { label: 'Generate Invoice', href: '/invoices?new=1', icon: FileText },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="glass-card glass-card-interactive inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-ink hover:border-brand/50 hover:text-brand"
            >
              <Icon className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
              {item.label}
            </Link>
          );
        })}
      </div>

      {/* Custom Date Range Picker Row */}
      {range === 'custom' && (
        <Card className="p-3.5">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink">From Date</label>
              <Input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="w-44"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink">To Date</label>
              <Input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="w-44"
              />
            </div>
            <Button size="md" onClick={fetchDashboard}>
              Apply Range
            </Button>
          </div>
        </Card>
      )}

      {error && <ErrorBanner message={error} onRetry={fetchDashboard} />}

      {/* 8 Executive KPI Cards */}
      {loading && !data ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Card key={i} className="p-5">
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="mt-3 h-8 w-36" />
              <Skeleton className="mt-2 h-3 w-24" />
            </Card>
          ))}
        </div>
      ) : data ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Link href="/customers">
              <Card className="glass-card-interactive h-full p-5 hover:border-brand/40">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
                    Total Customers
                  </span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-brand">
                    <Users className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
                <p className="mt-3 font-display text-2xl font-bold tabular-nums text-ink">
                  {formatNumber(data.kpis.totalCustomers)}
                </p>
                <p className="mt-1 text-xs text-ink-secondary">Active client directory</p>
              </Card>
            </Link>

            <Link href="/leads">
              <Card className="glass-card-interactive h-full p-5 hover:border-brand/40">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
                    Total Leads
                  </span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
                    <UserPlus className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
                <p className="mt-3 font-display text-2xl font-bold tabular-nums text-ink">
                  {formatNumber(data.kpis.totalLeads)}
                </p>
                <p className="mt-1 text-xs text-ink-secondary">
                  {data.kpis.convertedLeads} converted to customers
                </p>
              </Card>
            </Link>

            <Link href="/pipeline">
              <Card className="glass-card-interactive h-full p-5 hover:border-brand/40">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
                    Active Deals
                  </span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                    <Briefcase className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
                <p className="mt-3 font-display text-2xl font-bold tabular-nums text-ink">
                  {formatNumber(data.kpis.activeDeals)}
                </p>
                <p className="mt-1 text-xs tabular-nums text-ink-secondary">
                  {formatCurrency(data.kpis.activePipelineValue, currency)} in open pipeline
                </p>
              </Card>
            </Link>

            <Link href="/invoices">
              <Card className="glass-card-interactive h-full p-5 hover:border-brand/40">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
                    Total Revenue
                  </span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                    <Banknote className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
                <p className="mt-3 font-display text-2xl font-bold tabular-nums text-emerald-700">
                  {formatCurrency(data.kpis.totalRevenue, currency)}
                </p>
                <p className="mt-1 text-xs text-ink-secondary">Collected client payments</p>
              </Card>
            </Link>

            <Link href="/invoices">
              <Card className="glass-card-interactive h-full p-5 hover:border-brand/40">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
                    Pending Payments
                  </span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                    <Clock className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
                <p className="mt-3 font-display text-2xl font-bold tabular-nums text-ink">
                  {formatCurrency(data.kpis.pendingPayments, currency)}
                </p>
                <p className="mt-1 text-xs text-ink-secondary">
                  {data.kpis.unpaidInvoiceCount} invoice(s) with balance due
                </p>
              </Card>
            </Link>

            <Link href="/reports">
              <Card className="glass-card-interactive h-full p-5 hover:border-brand/40">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
                    Conversion Rate
                  </span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
                    <TrendingUp className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
                <p className="mt-3 font-display text-2xl font-bold tabular-nums text-ink">
                  {data.kpis.conversionRate}%
                </p>
                <p className="mt-1 text-xs text-ink-secondary">Lead-to-customer ratio</p>
              </Card>
            </Link>

            <Link href="/customers">
              <Card className="glass-card-interactive h-full p-5 hover:border-brand/40">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
                    New Customers (Month)
                  </span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-600">
                    <UserCheck className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
                <p className="mt-3 font-display text-2xl font-bold tabular-nums text-ink">
                  {formatNumber(data.kpis.newCustomersThisMonth)}
                </p>
                <p className="mt-1 text-xs text-ink-secondary">Onboarded this calendar month</p>
              </Card>
            </Link>

            <Link href="/tasks?overdue=1">
              <Card className="glass-card-interactive h-full p-5 hover:border-red-300">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
                    Overdue Tasks
                  </span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-50 text-red-600">
                    <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
                <p
                  className={cn(
                    'mt-3 font-display text-2xl font-bold tabular-nums',
                    data.kpis.overdueTasks > 0 ? 'text-red-600' : 'text-ink'
                  )}
                >
                  {formatNumber(data.kpis.overdueTasks)}
                </p>
                <p className="mt-1 text-xs text-ink-secondary">Require immediate follow-up</p>
              </Card>
            </Link>
          </div>

          {/* Glassy AI Conclusion & Summarization Engine */}
          <AiSummaryPanel
            scope="dashboard"
            range={range}
            customFrom={customFrom}
            customTo={customTo}
          />

          {/* Charts Row 1: Revenue Overview + Monthly Sales Performance */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle>Revenue Overview</CardTitle>
                  <CardDescription>
                    Invoiced billing vs. collected revenue over the last 6 months ({currency})
                  </CardDescription>
                </div>
                <Link
                  href="/reports"
                  className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
                >
                  Full Report <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </CardHeader>
              <CardContent>
                <div className="h-[280px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={data.revenueOverview}
                      margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id="revCollected" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={chartPalette.primary} stopOpacity={0.28} />
                          <stop offset="95%" stopColor={chartPalette.primary} stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="revInvoiced" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={chartPalette.secondary} stopOpacity={0.18} />
                          <stop offset="95%" stopColor={chartPalette.secondary} stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke={chartPalette.grid} vertical={false} />
                      <XAxis
                        dataKey="month"
                        tick={{ fontSize: 11, fill: chartPalette.axisText }}
                        axisLine={{ stroke: chartPalette.axis }}
                        tickLine={false}
                      />
                      <YAxis
                        tickFormatter={compactAxis}
                        tick={{ fontSize: 11, fill: chartPalette.axisText }}
                        axisLine={false}
                        tickLine={false}
                        width={52}
                      />
                      <Tooltip
                        formatter={(val: number) => formatCurrency(val, currency)}
                        contentStyle={{
                          borderRadius: 10,
                          backgroundColor: chartPalette.tooltipBg,
                          borderColor: chartPalette.tooltipBorder,
                          color: chartPalette.tooltipText,
                          fontSize: 12,
                          boxShadow: '0 8px 20px -4px rgba(0,0,0,0.22)',
                        }}
                        labelStyle={{ color: chartPalette.tooltipText, fontWeight: 600 }}
                      />
                      <Legend wrapperStyle={{ fontSize: 12, color: chartPalette.axisText }} />
                      <Area
                        type="monotone"
                        dataKey="invoiced"
                        name="Invoiced"
                        stroke={chartPalette.secondary}
                        strokeWidth={2}
                        fill="url(#revInvoiced)"
                      />
                      <Area
                        type="monotone"
                        dataKey="collected"
                        name="Collected"
                        stroke={chartPalette.primary}
                        strokeWidth={2.5}
                        fill="url(#revCollected)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle>Monthly Sales Performance</CardTitle>
                  <CardDescription>
                    Closed-won deal value vs. open opportunity creation by month ({currency})
                  </CardDescription>
                </div>
                <Link
                  href="/deals"
                  className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
                >
                  View Deals <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </CardHeader>
              <CardContent>
                <div className="h-[280px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={data.monthlySalesPerformance}
                      margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={chartPalette.grid} vertical={false} />
                      <XAxis
                        dataKey="month"
                        tick={{ fontSize: 11, fill: chartPalette.axisText }}
                        axisLine={{ stroke: chartPalette.axis }}
                        tickLine={false}
                      />
                      <YAxis
                        tickFormatter={compactAxis}
                        tick={{ fontSize: 11, fill: chartPalette.axisText }}
                        axisLine={false}
                        tickLine={false}
                        width={52}
                      />
                      <Tooltip
                        formatter={(val: number) => formatCurrency(val, currency)}
                        contentStyle={{
                          borderRadius: 10,
                          backgroundColor: chartPalette.tooltipBg,
                          borderColor: chartPalette.tooltipBorder,
                          color: chartPalette.tooltipText,
                          fontSize: 12,
                        }}
                        labelStyle={{ color: chartPalette.tooltipText, fontWeight: 600 }}
                      />
                      <Legend wrapperStyle={{ fontSize: 12, color: chartPalette.axisText }} />
                      <Bar
                        dataKey="wonValue"
                        name="Won Deals"
                        fill={chartPalette.tertiary}
                        radius={[6, 6, 0, 0]}
                        maxBarSize={32}
                      />
                      <Bar
                        dataKey="pipelineValue"
                        name="Open Pipeline"
                        fill={chartPalette.primary}
                        radius={[6, 6, 0, 0]}
                        maxBarSize={32}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Charts Row 2: Lead Conversion Chart + Sales Pipeline Overview */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle>Lead Conversion Funnel</CardTitle>
                  <CardDescription>
                    Distribution of leads across lifecycle stages ({data.kpis.conversionRate}% converted)
                  </CardDescription>
                </div>
                <Link
                  href="/leads"
                  className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
                >
                  Manage Leads <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </CardHeader>
              <CardContent>
                <div className="h-[260px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={data.leadConversionChart}
                      layout="vertical"
                      margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={chartPalette.grid} horizontal={false} />
                      <XAxis
                        type="number"
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: chartPalette.axisText }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        dataKey="label"
                        type="category"
                        width={98}
                        tick={{ fontSize: 11, fill: chartPalette.tooltipText }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        formatter={(val: number) => [`${val} lead(s)`, 'Count']}
                        contentStyle={{
                          borderRadius: 10,
                          backgroundColor: chartPalette.tooltipBg,
                          borderColor: chartPalette.tooltipBorder,
                          color: chartPalette.tooltipText,
                          fontSize: 12,
                        }}
                        labelStyle={{ color: chartPalette.tooltipText, fontWeight: 600 }}
                      />
                      <Bar dataKey="count" radius={[0, 6, 6, 0]} maxBarSize={22}>
                        {data.leadConversionChart.map((entry, idx) => (
                          <Cell
                            key={entry.status}
                            fill={chartPalette.funnel[idx % chartPalette.funnel.length]}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle>Sales Pipeline Overview</CardTitle>
                  <CardDescription>
                    Live stage distribution and expected deal value across all 7 stages
                  </CardDescription>
                </div>
                <Link
                  href="/pipeline"
                  className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
                >
                  Open Kanban <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </CardHeader>
              <CardContent className="space-y-3">
                {data.pipelineOverview.map((stage) => {
                  const pct = Math.max(
                    stage.dealCount > 0 ? 6 : 0,
                    Math.round((stage.totalValue / maxPipelineStageValue) * 100)
                  );
                  return (
                    <div key={stage.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: stage.color }}
                          />
                          <span className="font-medium text-ink">{stage.name}</span>
                          <Badge tone="neutral">{stage.dealCount}</Badge>
                        </div>
                        <span className="font-semibold tabular-nums text-ink">
                          {formatCurrency(stage.totalValue, currency)}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{ width: `${pct}%`, backgroundColor: stage.color }}
                        />
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          </div>

          {/* Operational Row: Upcoming Tasks, Pending Follow-ups, Top Sales Reps */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            {/* Upcoming Tasks */}
            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle>Upcoming Tasks</CardTitle>
                  <CardDescription>Next due & overdue action items</CardDescription>
                </div>
                <Link href="/tasks" className="text-xs font-medium text-brand hover:underline">
                  View all
                </Link>
              </CardHeader>
              <CardContent className="divide-y divide-line p-0">
                {data.upcomingTasks.length === 0 ? (
                  <p className="p-5 text-xs text-ink-secondary">All tasks are up to date.</p>
                ) : (
                  data.upcomingTasks.map((task) => (
                    <div
                      key={task.id}
                      className="flex items-start justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/70"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <button
                          type="button"
                          disabled={completingTaskId === task.id}
                          onClick={() => handleQuickComplete(task.id, task.title)}
                          aria-label={`Mark ${task.title} complete`}
                          className="mt-0.5 text-slate-400 hover:text-emerald-600 disabled:opacity-50"
                        >
                          {completingTaskId === task.id ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          ) : (
                            <Circle className="h-4 w-4" />
                          )}
                        </button>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-ink">{task.title}</p>
                          <p className="mt-0.5 truncate text-[11px] text-ink-secondary">
                            {task.assignedEmployee?.fullName || 'Unassigned'} • Due{' '}
                            <span
                              className={cn(
                                'tabular-nums',
                                task.effectiveStatus === 'OVERDUE' && 'font-semibold text-red-600'
                              )}
                            >
                              {formatDate(task.dueDate)}
                            </span>
                          </p>
                        </div>
                      </div>
                      <StatusBadge status={task.effectiveStatus} />
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            {/* Pending Follow-ups */}
            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle>Pending Follow-ups</CardTitle>
                  <CardDescription>Scheduled lead outreach & callbacks</CardDescription>
                </div>
                <Link href="/leads" className="text-xs font-medium text-brand hover:underline">
                  View leads
                </Link>
              </CardHeader>
              <CardContent className="divide-y divide-line p-0">
                {data.pendingFollowUps.length === 0 ? (
                  <p className="p-5 text-xs text-ink-secondary">No pending lead follow-ups.</p>
                ) : (
                  data.pendingFollowUps.map((lead) => {
                    const isLate = new Date(lead.nextFollowUpDate).getTime() < Date.now();
                    return (
                      <div
                        key={lead.id}
                        className="flex items-start justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/70"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-ink">
                            {lead.fullName}
                            {lead.company ? ` — ${lead.company}` : ''}
                          </p>
                          <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-ink-secondary">
                            <CalendarClock
                              className={cn(
                                'h-3.5 w-3.5',
                                isLate ? 'text-red-500' : 'text-brand'
                              )}
                            />
                            <span className={cn('tabular-nums', isLate && 'font-semibold text-red-600')}>
                              {formatDate(lead.nextFollowUpDate)}
                            </span>
                            {lead.owner && <span>• {lead.owner.fullName}</span>}
                          </p>
                        </div>
                        <StatusBadge status={lead.status} />
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>

            {/* Top-Performing Sales Representatives */}
            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle>Top Sales Representatives</CardTitle>
                  <CardDescription>Ranked by won deal value & conversions</CardDescription>
                </div>
                <Link href="/employees" className="text-xs font-medium text-brand hover:underline">
                  Team
                </Link>
              </CardHeader>
              <CardContent className="divide-y divide-line p-0">
                {data.topSalesReps.length === 0 ? (
                  <p className="p-5 text-xs text-ink-secondary">No active team members yet.</p>
                ) : (
                  data.topSalesReps.map((rep, idx) => (
                    <div
                      key={rep.id}
                      className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/70"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={cn(
                            'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold',
                            idx === 0
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-navy text-white'
                          )}
                        >
                          {idx === 0 ? <Trophy className="h-4 w-4" /> : getInitials(rep.fullName)}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-ink">{rep.fullName}</p>
                          <p className="truncate text-[11px] text-ink-secondary">
                            {rep.wonDeals} won • {rep.openDeals} open • {rep.convertedLeads} conv.
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-xs font-bold tabular-nums text-emerald-700">
                          {formatCurrency(rep.wonRevenue, currency)}
                        </p>
                        <p className="text-[10px] text-ink-secondary">Won value</p>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          {/* Bottom Row: Recent Customers + Recent Activities */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Recent Customers */}
            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle>Recent Customers</CardTitle>
                  <CardDescription>Newest client accounts added to the CRM</CardDescription>
                </div>
                <Link href="/customers" className="text-xs font-medium text-brand hover:underline">
                  All customers
                </Link>
              </CardHeader>
              <CardContent className="divide-y divide-line p-0">
                {data.recentCustomers.length === 0 ? (
                  <p className="p-5 text-xs text-ink-secondary">No customers added yet.</p>
                ) : (
                  data.recentCustomers.map((cust) => (
                    <Link
                      key={cust.id}
                      href={`/customers/${cust.id}`}
                      className="flex items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-slate-50/80"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-bold text-navy">
                          {getInitials(cust.companyName || cust.fullName)}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-ink">
                            {cust.companyName || cust.fullName}
                          </p>
                          <p className="truncate text-[11px] text-ink-secondary">
                            {cust.fullName}
                            {cust.city ? ` • ${cust.city}` : ''}
                            {cust.assignedEmployee ? ` • ${cust.assignedEmployee.fullName}` : ''}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge status={cust.status} />
                      </div>
                    </Link>
                  ))
                )}
              </CardContent>
            </Card>

            {/* Recent Activities */}
            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle>Recent Business Activities</CardTitle>
                  <CardDescription>Live audit log across CRM modules</CardDescription>
                </div>
                <Link href="/settings" className="text-xs font-medium text-brand hover:underline">
                  Audit log
                </Link>
              </CardHeader>
              <CardContent className="divide-y divide-line p-0">
                {data.recentActivities.length === 0 ? (
                  <p className="p-5 text-xs text-ink-secondary">No recorded activities yet.</p>
                ) : (
                  data.recentActivities.map((act) => (
                    <div
                      key={act.id}
                      className="flex items-start justify-between gap-3 px-5 py-3 text-xs"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-blue-50 text-brand">
                          <ActivityIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="font-semibold text-ink">
                            {act.action.replace(/_/g, ' ')}
                            {act.entityLabel ? ` — ${act.entityLabel}` : ''}
                          </p>
                          {act.details && (
                            <p className="mt-0.5 line-clamp-1 text-[11px] text-ink-secondary">
                              {act.details}
                            </p>
                          )}
                          <p className="mt-0.5 text-[10px] text-slate-400">
                            {act.actor?.fullName || 'CRM Operations'} • {formatDateTime(act.createdAt)}
                          </p>
                        </div>
                      </div>
                      <Badge tone="neutral">{act.entityType}</Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </>
      ) : null}
    </div>
  );
}
