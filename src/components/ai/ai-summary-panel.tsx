'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  RefreshCw,
  Send,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { Badge, Button, Input, Skeleton, StatusBadge } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { cn, formatDateTime } from '@/lib/format';
import type { AiConclusionReport, AiFocusMode } from '@/lib/ai-summary';

const FOCUS_TABS: ReadonlyArray<{ id: AiFocusMode; label: string }> = [
  { id: 'executive', label: 'Executive Brief' },
  { id: 'revenue', label: 'Revenue & Cashflow' },
  { id: 'pipeline', label: 'Sales & Pipeline' },
  { id: 'actions', label: 'Action Plan' },
];

const QUICK_PROMPTS = [
  'Summarize cashflow & receivables',
  'What are our urgent risks?',
  'Who is our top sales performer?',
  'Explain our pipeline forecast',
];

function HealthGauge({ score }: { score: number }) {
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, score));
  const offset = circumference - (clamped / 100) * circumference;

  const strokeColor =
    clamped >= 80 ? '#10B981' : clamped >= 60 ? 'rgb(var(--brand-rgb))' : clamped >= 45 ? '#F59E0B' : '#EF4444';

  return (
    <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
      <svg className="h-16 w-16 -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
        <circle
          cx="32"
          cy="32"
          r={radius}
          fill="none"
          stroke="rgb(var(--line-rgb))"
          strokeWidth="5"
          opacity="0.55"
        />
        <circle
          cx="32"
          cy="32"
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 500ms ease' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-base font-bold leading-none tabular-nums text-ink">
          {clamped}
        </span>
        <span className="mt-0.5 text-[9px] font-semibold uppercase tracking-wider text-ink-secondary">
          Score
        </span>
      </div>
    </div>
  );
}

export interface AiSummaryPanelProps {
  scope?: 'dashboard' | 'reports' | 'customer';
  range?: string;
  customFrom?: string;
  customTo?: string;
  customerId?: string;
  compact?: boolean;
  className?: string;
  onReportLoaded?: (report: AiConclusionReport) => void;
}

export function AiSummaryPanel({
  scope = 'dashboard',
  range = 'all',
  customFrom = '',
  customTo = '',
  customerId,
  compact = false,
  className,
  onReportLoaded,
}: AiSummaryPanelProps) {
  const { toast } = useToast();
  const [focus, setFocus] = React.useState<AiFocusMode>('executive');
  const [report, setReport] = React.useState<AiConclusionReport | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [asking, setAsking] = React.useState(false);
  const [question, setQuestion] = React.useState('');
  const [copied, setCopied] = React.useState(false);
  const [expanded, setExpanded] = React.useState(true);
  const abortRef = React.useRef<AbortController | null>(null);

  const fetchSummary = React.useCallback(
    async (overrideFocus?: AiFocusMode) => {
      if (scope === 'customer' && !customerId) return;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setLoading(true);
      try {
        const params = new URLSearchParams({
          scope,
          focus: overrideFocus ?? focus,
        });
        if (scope !== 'customer') {
          params.set('range', range);
          if (range === 'custom') {
            if (customFrom) params.set('from', customFrom);
            if (customTo) params.set('to', customTo);
          }
        } else if (customerId) {
          params.set('customerId', customerId);
        }

        const res = await fetch(`/api/ai-summary?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error('Unable to generate AI conclusion');
        const data = await res.json();
        if (data.report) {
          setReport(data.report);
          onReportLoaded?.(data.report);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    },
    [scope, focus, range, customFrom, customTo, customerId, onReportLoaded]
  );

  React.useEffect(() => {
    void fetchSummary();
    return () => abortRef.current?.abort();
  }, [fetchSummary]);

  const handleAsk = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed) return;
    setAsking(true);
    setQuestion(trimmed);
    try {
      const res = await fetch('/api/ai-summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scope,
          focus,
          range,
          from: customFrom || undefined,
          to: customTo || undefined,
          customerId,
          question: trimmed,
        }),
      });
      if (!res.ok) throw new Error('Failed to analyze question');
      const data = await res.json();
      if (data.report) {
        setReport(data.report);
        onReportLoaded?.(data.report);
      }
    } catch {
      toast({
        title: 'Analysis failed',
        description: 'Could not run CRM AI summary query.',
        type: 'error',
      });
    } finally {
      setAsking(false);
    }
  };

  const handleCopySummary = async () => {
    if (!report) return;
    try {
      await navigator.clipboard.writeText(report.plainSummaryText);
      setCopied(true);
      toast({
        title: 'AI Conclusion copied',
        description: 'Ready to paste into Email, Slack, or WhatsApp.',
        type: 'success',
      });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({ title: 'Copy failed', type: 'error' });
    }
  };

  const healthTone =
    !report
      ? 'blue'
      : report.healthScore >= 82
        ? 'emerald'
        : report.healthScore >= 65
          ? 'blue'
          : report.healthScore >= 48
            ? 'amber'
            : 'red';

  return (
    <section
      aria-label="AI Conclusion and Summarization"
      className={cn('glass-ai relative overflow-hidden rounded-2xl', className)}
    >
      {/* Subtle Top Luminous Accent Bar */}
      <div
        className="h-1 w-full"
        style={{
          background:
            'linear-gradient(90deg, rgb(var(--brand-rgb)) 0%, rgba(16,185,129,0.85) 55%, rgba(56,189,248,0.6) 100%)',
        }}
      />

      <div className="p-5 sm:p-6">
        {/* Header Bar */}
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="flex items-start gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand text-white shadow-sm">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-base font-bold tracking-tight text-ink sm:text-lg">
                  {scope === 'customer'
                    ? 'AI Account Conclusion'
                    : 'AI Executive Conclusion & Summary'}
                </h2>
                <Badge tone={healthTone}>
                  {report ? report.healthLabel : 'Analyzing live records...'}
                </Badge>
              </div>
              <p className="mt-0.5 text-xs text-ink-secondary">
                Live synthesized takeaways, risk detection, and next-best actions from your CRM database.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleCopySummary}
              disabled={!report}
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {copied ? 'Copied' : 'Copy Summary'}
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void fetchSummary()}
              disabled={loading}
              aria-label="Regenerate AI conclusion"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
              Refresh
            </Button>

            {!compact && (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                onClick={() => setExpanded((e) => !e)}
                aria-label={expanded ? 'Collapse AI summary' : 'Expand AI summary'}
              >
                {expanded ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </Button>
            )}
          </div>
        </div>

        {/* Focus Mode Switcher (Workspace scopes) */}
        {expanded && scope !== 'customer' && (
          <div className="mt-4 flex flex-wrap items-center gap-1.5">
            {FOCUS_TABS.map((t) => {
              const active = focus === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setFocus(t.id)}
                  className={cn(
                    'rounded-lg px-3 py-1.5 text-xs font-semibold transition-all',
                    active
                      ? 'bg-brand text-white shadow-sm'
                      : 'border border-line/80 bg-surface/60 text-ink-secondary hover:bg-surface hover:text-ink'
                  )}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Body Content */}
        {expanded && (
          <div className="mt-4 space-y-5">
            {loading && !report ? (
              <div className="space-y-3">
                <Skeleton className="h-6 w-3/4" />
                <Skeleton className="h-14 w-full" />
                <div className="grid gap-3 sm:grid-cols-2">
                  <Skeleton className="h-24 w-full" />
                  <Skeleton className="h-24 w-full" />
                </div>
              </div>
            ) : report ? (
              <>
                {/* Main Conclusion Box + Health Score Gauge */}
                <div className="flex flex-col gap-4 rounded-xl border border-line/80 bg-surface/65 p-4 backdrop-blur-md sm:flex-row sm:items-center">
                  <HealthGauge score={report.healthScore} />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <h3 className="font-display text-sm font-bold text-ink sm:text-[15px]">
                      {report.headline}
                    </h3>
                    <p className="text-xs leading-relaxed text-ink-secondary sm:text-[13px]">
                      {report.executiveConclusion}
                    </p>
                  </div>
                </div>

                {/* Snapshot Metric Pills */}
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {report.metricsSnapshot.map((m) => (
                    <div
                      key={m.label}
                      className="rounded-xl border border-line/75 bg-surface/60 px-3.5 py-2.5 backdrop-blur-sm"
                    >
                      <p className="text-[11px] font-medium text-ink-secondary">{m.label}</p>
                      <p
                        className={cn(
                          'mt-0.5 font-display text-base font-bold tabular-nums',
                          m.tone === 'emerald'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : m.tone === 'red'
                              ? 'text-red-600 dark:text-red-400'
                              : m.tone === 'amber'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-ink'
                        )}
                      >
                        {m.value}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Highlights & Risks 2-Col Grid */}
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <div className="rounded-xl border border-line/75 bg-surface/55 p-4 backdrop-blur-sm">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                      <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                      Key Highlights
                    </div>
                    <ul className="mt-2.5 space-y-2">
                      {report.highlights.map((item, i) => (
                        <li
                          key={i}
                          className="flex items-start gap-2 text-xs leading-relaxed text-ink"
                        >
                          <CheckCircle2
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500"
                            aria-hidden="true"
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-xl border border-line/75 bg-surface/55 p-4 backdrop-blur-sm">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      Risks &amp; Watchlist
                    </div>
                    <ul className="mt-2.5 space-y-2">
                      {report.risks.map((item, i) => (
                        <li
                          key={i}
                          className="flex items-start gap-2 text-xs leading-relaxed text-ink"
                        >
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Prioritized Next-Best Actions */}
                {report.recommendations.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-ink-secondary">
                      Recommended Next Actions
                    </p>
                    <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                      {report.recommendations.map((action) => (
                        <Link
                          key={action.id}
                          href={action.href}
                          className="group flex items-center justify-between gap-3 rounded-xl border border-line/80 bg-surface/65 p-3.5 transition-all hover:border-brand/50 hover:bg-surface"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-2">
                              <StatusBadge status={action.priority} />
                              <span className="truncate text-xs font-semibold text-ink">
                                {action.title}
                              </span>
                            </div>
                            <p className="line-clamp-1 text-[11px] text-ink-secondary">
                              {action.detail}
                            </p>
                          </div>
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-brand/10 px-2.5 py-1 text-[11px] font-semibold text-brand transition-colors group-hover:bg-brand group-hover:text-white">
                            {action.cta}
                            <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                          </span>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}

                {/* Interactive Ask CRM AI Bar (Workspace Scopes) */}
                {scope !== 'customer' && (
                  <div className="space-y-3 border-t border-line/75 pt-4">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-ink-secondary">
                        Quick Ask:
                      </span>
                      {QUICK_PROMPTS.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => void handleAsk(chip)}
                          disabled={asking}
                          className="rounded-full border border-line/80 bg-surface/65 px-2.5 py-1 text-[11px] font-medium text-ink transition-colors hover:border-brand/50 hover:text-brand disabled:opacity-50"
                        >
                          {chip}
                        </button>
                      ))}
                    </div>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleAsk(question);
                      }}
                      className="flex items-center gap-2"
                    >
                      <Input
                        value={question}
                        onChange={(e) => setQuestion(e.target.value)}
                        placeholder="Ask AI to summarize revenue, overdue risks, top reps, leads, or pipeline..."
                        className="bg-surface/80"
                        aria-label="Ask CRM AI a question"
                      />
                      <Button type="submit" loading={asking} className="shrink-0">
                        <Send className="h-3.5 w-3.5" aria-hidden="true" />
                        Ask AI
                      </Button>
                    </form>

                    {report.customAnswer && (
                      <div className="rounded-xl border border-brand/35 bg-brand/10 p-3.5 text-xs">
                        <p className="font-semibold text-brand">
                          Q: {report.customAnswer.question}
                        </p>
                        <p className="mt-1 leading-relaxed text-ink">
                          {report.customAnswer.answer}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between text-[11px] text-ink-secondary">
                  <span>Updated {formatDateTime(report.generatedAt)}</span>
                  <span className="font-mono text-[10px]">
                    Grounded in live SQLite/Prisma records
                  </span>
                </div>
              </>
            ) : null}
          </div>
        )}
      </div>
    </section>
  );
}
