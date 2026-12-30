'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  FileText,
  RefreshCw,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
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
  PageHeader,
  Skeleton,
  StatusBadge,
} from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { useTheme } from '@/components/theme/theme-provider';
import { AiSummaryPanel } from '@/components/ai/ai-summary-panel';
import type { AiConclusionReport } from '@/lib/ai-summary';
import { serializeCsv, triggerCsvDownload } from '@/lib/csv';
import { cn, formatCurrency, formatDate, formatNumber } from '@/lib/format';
import { downloadAnalyticsReportPdf } from '@/lib/pdf';

type DatePreset = 'all' | 'today' | 'week' | 'month' | 'last30' | 'year' | 'custom';

const PRESETS: Array<{ value: DatePreset; label: string }> = [
  { value: 'all', label: 'All Time' },
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'This Week' },
  { value: 'month', label: 'This Month' },
  { value: 'last30', label: 'Last 30 Days' },
  { value: 'year', label: 'This Year' },
  { value: 'custom', label: 'Custom' },
];

interface ReportPayload {
  range: string;
  currency: string;
  totalSales: {
    wonSalesValue: number;
    totalInvoiced: number;
    totalCollected: number;
    totalOutstanding: number;
    winRate: number;
    avgDealSize: number;
    totalCustomers: number;
    totalLeads: number;
    leadConversionRate: number;
    totalOpenPipelineValue: number;
    totalWeightedPipelineValue: number;
  };
  revenueByMonth: Array<{
    month: string;
    invoiced: number;
    collected: number;
    wonDeals: number;
    newCustomers: number;
  }>;
  customerGrowth: Array<{
    month: string;
    newCustomers: number;
    totalCustomers: number;
  }>;
  customersByCategory: Array<{ category: string; count: number }>;
  leadConversionByStatus: Array<{
    status: string;
    label: string;
    count: number;
    estimatedBudget: number;
  }>;
  dealPerformance: {
    openCount: number;
    openValue: number;
    wonCount: number;
    wonValue: number;
    lostCount: number;
    lostValue: number;
    winRate: number;
    avgDealSize: number;
  };
  employeePerformance: Array<{
    id: string;
    fullName: string;
    department: string;
    roleLabel: string;
    customersManaged: number;
    leadsOwned: number;
    leadsConverted: number;
    leadConversionRate: number;
    openDeals: number;
    wonDeals: number;
    wonRevenue: number;
    tasksCompleted: number;
  }>;
  outstandingInvoices: Array<{
    id: string;
    invoiceNumber: string;
    customerName: string;
    currency: string;
    dueDate: string;
    totalAmount: number;
    paidAmount: number;
    balanceDue: number;
    paymentStatus: string;
    daysOverdue: number;
  }>;
  paymentCollection: {
    collectionRate: number;
    totalInvoiced: number;
    totalCollected: number;
    totalOutstanding: number;
    byMethod: Array<{ method: string; count: number; amount: number }>;
  };
  leadSources: Array<{
    source: string;
    total: number;
    converted: number;
    conversionRate: number;
    budget: number;
  }>;
  pipelineValue: Array<{
    stageId: string;
    stageName: string;
    color: string;
    dealCount: number;
    rawValue: number;
    weightedValue: number;
  }>;
}

function compactAxis(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(0)}k`;
  return String(value);
}

export default function ReportsPage() {
  const { toast } = useToast();
  const { chartPalette } = useTheme();
  const [range, setRange] = React.useState<DatePreset>('all');
  const [customFrom, setCustomFrom] = React.useState('');
  const [customTo, setCustomTo] = React.useState('');
  const [data, setData] = React.useState<ReportPayload | null>(null);
  const [aiReport, setAiReport] = React.useState<AiConclusionReport | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const abortRef = React.useRef<AbortController | null>(null);

  const fetchReport = React.useCallback(async () => {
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
      const res = await fetch(`/api/reports?${params.toString()}`, {
        signal: controller.signal,
      });
      if (!res.ok) throw new Error('Could not generate analytics report');
      const json = await res.json();
      setData(json);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'Failed to load reports');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [range, customFrom, customTo]);

  React.useEffect(() => {
    if (range === 'custom' && !customFrom && !customTo) return;
    void fetchReport();
    return () => abortRef.current?.abort();
  }, [fetchReport, range, customFrom, customTo]);

  const currency = data?.currency || 'PKR';

  const handleExportCsv = () => {
    if (!data) return;
    const csv = serializeCsv(data.employeePerformance, [
      { header: 'Employee', accessor: (r) => r.fullName },
      { header: 'Department', accessor: (r) => r.department },
      { header: 'Role', accessor: (r) => r.roleLabel },
      { header: 'Customers', accessor: (r) => r.customersManaged },
      { header: 'Leads Owned', accessor: (r) => r.leadsOwned },
      { header: 'Leads Converted', accessor: (r) => r.leadsConverted },
      { header: 'Conversion %', accessor: (r) => r.leadConversionRate },
      { header: 'Open Deals', accessor: (r) => r.openDeals },
      { header: 'Won Deals', accessor: (r) => r.wonDeals },
      { header: `Won Revenue (${currency})`, accessor: (r) => r.wonRevenue },
      { header: 'Tasks Completed', accessor: (r) => r.tasksCompleted },
    ]);
    triggerCsvDownload(`hyper-tech-crm-analytics-${range}.csv`, csv);
    toast({
      title: 'CSV exported',
      description: 'Analytics performance CSV has been downloaded.',
      type: 'success',
    });
  };

  const handleExportOutstandingCsv = () => {
    if (!data) return;
    const csv = serializeCsv(data.outstandingInvoices, [
      { header: 'Invoice #', accessor: (r) => r.invoiceNumber },
      { header: 'Customer', accessor: (r) => r.customerName },
      { header: 'Due Date', accessor: (r) => formatDate(r.dueDate) },
      { header: 'Currency', accessor: (r) => r.currency },
      { header: 'Total Amount', accessor: (r) => r.totalAmount },
      { header: 'Paid Amount', accessor: (r) => r.paidAmount },
      { header: 'Balance Due', accessor: (r) => r.balanceDue },
      { header: 'Status', accessor: (r) => r.paymentStatus },
      { header: 'Days Overdue', accessor: (r) => r.daysOverdue },
    ]);
    triggerCsvDownload(`hyper-tech-outstanding-invoices-${range}.csv`, csv);
    toast({
      title: 'Outstanding invoices CSV exported',
      type: 'success',
    });
  };

  const handleExportPdf = async () => {
    if (!data) return;
    try {
      await downloadAnalyticsReportPdf({
      title: 'Hyper Technologies PK CRM — Executive Analytics Report',
      subtitle: `Range: ${PRESETS.find((p) => p.value === range)?.label || range} • Currency: ${currency} • Generated ${formatDate(new Date())}`,
      kpis: [
        { label: 'Total Collected Revenue', value: formatCurrency(data.totalSales.totalCollected, currency) },
        { label: 'Total Invoiced', value: formatCurrency(data.totalSales.totalInvoiced, currency) },
        { label: 'Outstanding Receivables', value: formatCurrency(data.totalSales.totalOutstanding, currency) },
        { label: 'Closed-Won Deal Value', value: formatCurrency(data.totalSales.wonSalesValue, currency) },
        { label: 'Open Sales Pipeline Value', value: formatCurrency(data.totalSales.totalOpenPipelineValue, currency) },
        { label: 'Weighted Pipeline Forecast', value: formatCurrency(data.totalSales.totalWeightedPipelineValue, currency) },
        { label: 'Lead Conversion Rate', value: `${data.totalSales.leadConversionRate}%` },
        { label: 'Deal Win Rate', value: `${data.totalSales.winRate}%` },
        { label: 'Payment Collection Rate', value: `${data.paymentCollection.collectionRate}%` },
      ],
      sections: [
        ...(aiReport
          ? [
              {
                heading: `AI Executive Conclusion (Health Score: ${aiReport.healthScore}/100 — ${aiReport.healthLabel})`,
                columns: ['Category', 'Executive Insight'],
                rows: [
                  ['Headline', aiReport.headline],
                  ['Conclusion', aiReport.executiveConclusion],
                  ...aiReport.highlights.map((h) => ['Highlight', h]),
                  ...aiReport.risks.map((r) => ['Risk / Watchlist', r]),
                ],
              },
            ]
          : []),
        {
          heading: 'Employee Performance Summary',
          columns: ['Employee', 'Dept', 'Leads Conv.', 'Won Deals', `Won Revenue (${currency})`, 'Tasks Done'],
          rows: data.employeePerformance.map((e) => [
            e.fullName,
            e.department,
            `${e.leadsConverted}/${e.leadsOwned} (${e.leadConversionRate}%)`,
            String(e.wonDeals),
            formatCurrency(e.wonRevenue, currency),
            String(e.tasksCompleted),
          ]),
        },
        {
          heading: 'Lead Sources Breakdown',
          columns: ['Source', 'Leads', 'Converted', 'Conversion %', `Est. Budget (${currency})`],
          rows: data.leadSources.map((s) => [
            s.source,
            String(s.total),
            String(s.converted),
            `${s.conversionRate}%`,
            formatCurrency(s.budget, currency),
          ]),
        },
        {
          heading: 'Sales Pipeline Value by Stage',
          columns: ['Stage', 'Deals', `Raw Value (${currency})`, `Weighted Value (${currency})`],
          rows: data.pipelineValue.map((p) => [
            p.stageName,
            String(p.dealCount),
            formatCurrency(p.rawValue, currency),
            formatCurrency(p.weightedValue, currency),
          ]),
        },
        {
          heading: 'Outstanding Invoices',
          columns: ['Invoice #', 'Customer', 'Due Date', 'Status', 'Balance Due'],
          rows: data.outstandingInvoices.map((inv) => [
            inv.invoiceNumber,
            inv.customerName,
            formatDate(inv.dueDate),
            inv.paymentStatus.replace(/_/g, ' '),
            formatCurrency(inv.balanceDue, inv.currency),
          ]),
        },
      ],
    });
    toast({
      title: 'PDF report generated',
      description: 'Executive Analytics Report PDF downloaded.',
      type: 'success',
    });
    } catch {
      toast({
        title: 'PDF export failed',
        description: 'Could not generate PDF report.',
        type: 'error',
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Analytics"
        description="Real-time revenue, customer growth, lead conversion, pipeline valuation, and team performance analytics."
        badge={<Badge tone="blue">10 Live Reports</Badge>}
        actions={
          <>
            <Button variant="outline" onClick={handleExportCsv} disabled={!data}>
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              Export CSV
            </Button>
            <Button variant="navy" onClick={handleExportPdf} disabled={!data}>
              <Download className="h-4 w-4" aria-hidden="true" />
              Download PDF Report
            </Button>
          </>
        }
      />

      {/* Date Filters */}
      <Card className="p-4">
        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
          <div className="flex flex-wrap items-center gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p.value}
                type="button"
                onClick={() => setRange(p.value)}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                  range === p.value
                    ? 'bg-brand text-white shadow-sm'
                    : 'bg-surface-muted text-ink-secondary hover:text-ink'
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
          <Button size="sm" variant="outline" onClick={fetchReport}>
            <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
            Refresh Data
          </Button>
        </div>

        {range === 'custom' && (
          <div className="mt-3 flex flex-wrap items-end gap-3 border-t border-line pt-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink">From</label>
              <Input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="w-44"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink">To</label>
              <Input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="w-44"
              />
            </div>
            <Button size="md" onClick={fetchReport}>
              Apply
            </Button>
          </div>
        )}
      </Card>

      {error && <ErrorBanner message={error} onRetry={fetchReport} />}

      {loading && !data ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
      ) : data ? (
        <>
          {/* AI Executive Conclusion & Summarization */}
          <AiSummaryPanel
            scope="reports"
            range={range}
            customFrom={customFrom}
            customTo={customTo}
            onReportLoaded={setAiReport}
          />

          {/* Summary KPI Strip */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card className="p-4">
              <p className="text-xs font-medium text-ink-secondary">Total Sales (Won Deals)</p>
              <p className="mt-2 text-2xl font-bold tabular-nums text-ink">
                {formatCurrency(data.totalSales.wonSalesValue, currency)}
              </p>
              <p className="mt-0.5 text-xs text-ink-secondary">
                {data.dealPerformance.wonCount} won • {data.totalSales.winRate}% win rate
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs font-medium text-ink-secondary">Payment Collection</p>
              <p className="mt-2 text-2xl font-bold tabular-nums text-emerald-700">
                {formatCurrency(data.paymentCollection.totalCollected, currency)}
              </p>
              <p className="mt-0.5 text-xs text-ink-secondary">
                {data.paymentCollection.collectionRate}% of{' '}
                {formatCurrency(data.paymentCollection.totalInvoiced, currency)} invoiced
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs font-medium text-ink-secondary">Open Pipeline Value</p>
              <p className="mt-2 text-2xl font-bold tabular-nums text-brand">
                {formatCurrency(data.totalSales.totalOpenPipelineValue, currency)}
              </p>
              <p className="mt-0.5 text-xs tabular-nums text-ink-secondary">
                Weighted: {formatCurrency(data.totalSales.totalWeightedPipelineValue, currency)}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs font-medium text-ink-secondary">Lead Conversion</p>
              <p className="mt-2 text-2xl font-bold tabular-nums text-ink">
                {data.totalSales.leadConversionRate}%
              </p>
              <p className="mt-0.5 text-xs text-ink-secondary">
                {formatNumber(data.totalSales.totalLeads)} leads •{' '}
                {formatNumber(data.totalSales.totalCustomers)} customers
              </p>
            </Card>
          </div>

          {/* Charts Grid: Revenue by Month + Customer Growth */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Revenue by Month</CardTitle>
                <CardDescription>
                  Monthly comparison of invoiced amount, collected cash, and won deals ({currency})
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-[270px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.revenueByMonth}>
                      <CartesianGrid strokeDasharray="3 3" stroke={chartPalette.grid} vertical={false} />
                      <XAxis dataKey="month" tick={{ fontSize: 11, fill: chartPalette.axisText }} />
                      <YAxis
                        tickFormatter={compactAxis}
                        tick={{ fontSize: 11, fill: chartPalette.axisText }}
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
                      />
                      <Legend wrapperStyle={{ fontSize: 12, color: chartPalette.axisText }} />
                      <Bar dataKey="invoiced" name="Invoiced" fill={chartPalette.secondary} radius={[4, 4, 0, 0]} />
                      <Bar dataKey="collected" name="Collected" fill={chartPalette.primary} radius={[4, 4, 0, 0]} />
                      <Bar dataKey="wonDeals" name="Won Deals" fill={chartPalette.tertiary} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Customer Growth</CardTitle>
                <CardDescription>
                  Cumulative customer base expansion & monthly acquisitions
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-[270px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data.customerGrowth}>
                      <defs>
                        <linearGradient id="custGrowth" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={chartPalette.primary} stopOpacity={0.28} />
                          <stop offset="95%" stopColor={chartPalette.primary} stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke={chartPalette.grid} vertical={false} />
                      <XAxis dataKey="month" tick={{ fontSize: 11, fill: chartPalette.axisText }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: chartPalette.axisText }} width={36} />
                      <Tooltip
                        contentStyle={{
                          borderRadius: 10,
                          backgroundColor: chartPalette.tooltipBg,
                          borderColor: chartPalette.tooltipBorder,
                          color: chartPalette.tooltipText,
                          fontSize: 12,
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: 12, color: chartPalette.axisText }} />
                      <Area
                        type="monotone"
                        dataKey="totalCustomers"
                        name="Cumulative Customers"
                        stroke={chartPalette.primary}
                        strokeWidth={2.5}
                        fill="url(#custGrowth)"
                      />
                      <Area
                        type="monotone"
                        dataKey="newCustomers"
                        name="New This Month"
                        stroke={chartPalette.tertiary}
                        strokeWidth={2}
                        fill="transparent"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Charts Grid: Pipeline Value + Lead Sources */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Sales Pipeline Value by Stage</CardTitle>
                <CardDescription>Raw expected revenue vs. probability-weighted forecast</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-[270px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.pipelineValue}>
                      <CartesianGrid strokeDasharray="3 3" stroke={chartPalette.grid} vertical={false} />
                      <XAxis
                        dataKey="stageName"
                        tick={{ fontSize: 10, fill: chartPalette.axisText }}
                        interval={0}
                        angle={-15}
                        textAnchor="end"
                        height={48}
                      />
                      <YAxis
                        tickFormatter={compactAxis}
                        tick={{ fontSize: 11, fill: chartPalette.axisText }}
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
                      />
                      <Legend wrapperStyle={{ fontSize: 12, color: chartPalette.axisText }} />
                      <Bar dataKey="rawValue" name="Pipeline Value" fill={chartPalette.secondary} radius={[4, 4, 0, 0]} />
                      <Bar dataKey="weightedValue" name="Weighted Value" fill={chartPalette.primary} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Lead Sources & Conversion</CardTitle>
                <CardDescription>Acquisition channels ranked by volume and conversion efficiency</CardDescription>
              </CardHeader>
              <CardContent className="overflow-x-auto p-0">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-line bg-slate-50 text-ink-secondary">
                    <tr>
                      <th className="px-4 py-2.5">Source</th>
                      <th className="px-4 py-2.5 text-right">Leads</th>
                      <th className="px-4 py-2.5 text-right">Converted</th>
                      <th className="px-4 py-2.5 text-right">Conv. Rate</th>
                      <th className="px-4 py-2.5 text-right">Est. Budget</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {data.leadSources.map((src) => (
                      <tr key={src.source} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 font-semibold text-ink">{src.source}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{src.total}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-emerald-700">
                          {src.converted}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          <Badge tone={src.conversionRate >= 25 ? 'emerald' : 'blue'}>
                            {src.conversionRate}%
                          </Badge>
                        </td>
                        <td className="px-4 py-2.5 text-right font-medium tabular-nums">
                          {formatCurrency(src.budget, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </div>

          {/* Deal Performance & Payment Methods Breakdown */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Deal Performance Summary</CardTitle>
                <CardDescription>Outcome breakdown across open, won, and lost deals</CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-3 gap-3">
                <div className="rounded-lg border border-line bg-blue-50/40 p-3.5">
                  <p className="text-[11px] font-semibold uppercase text-blue-700">Open Deals</p>
                  <p className="mt-1 text-xl font-bold tabular-nums text-ink">
                    {data.dealPerformance.openCount}
                  </p>
                  <p className="mt-0.5 text-xs tabular-nums text-ink-secondary">
                    {formatCurrency(data.dealPerformance.openValue, currency)}
                  </p>
                </div>
                <div className="rounded-lg border border-line bg-emerald-50/40 p-3.5">
                  <p className="text-[11px] font-semibold uppercase text-emerald-700">Won Deals</p>
                  <p className="mt-1 text-xl font-bold tabular-nums text-ink">
                    {data.dealPerformance.wonCount}
                  </p>
                  <p className="mt-0.5 text-xs tabular-nums text-ink-secondary">
                    {formatCurrency(data.dealPerformance.wonValue, currency)}
                  </p>
                </div>
                <div className="rounded-lg border border-line bg-red-50/40 p-3.5">
                  <p className="text-[11px] font-semibold uppercase text-red-700">Lost Deals</p>
                  <p className="mt-1 text-xl font-bold tabular-nums text-ink">
                    {data.dealPerformance.lostCount}
                  </p>
                  <p className="mt-0.5 text-xs tabular-nums text-ink-secondary">
                    {formatCurrency(data.dealPerformance.lostValue, currency)}
                  </p>
                </div>
                <div className="col-span-3 flex items-center justify-between rounded-lg border border-line bg-slate-50 px-4 py-2.5 text-xs">
                  <span className="text-ink-secondary">Average Closed-Won Deal Size</span>
                  <span className="font-bold tabular-nums text-ink">
                    {formatCurrency(data.dealPerformance.avgDealSize, currency)}
                  </span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Payment Collection by Method</CardTitle>
                <CardDescription>
                  Settled payments grouped by transaction channel ({data.paymentCollection.collectionRate}% collection rate)
                </CardDescription>
              </CardHeader>
              <CardContent>
                {data.paymentCollection.byMethod.length === 0 ? (
                  <p className="text-xs text-ink-secondary">No payments recorded in this period.</p>
                ) : (
                  <div className="space-y-3">
                    {data.paymentCollection.byMethod.map((row) => {
                      const pct =
                        data.paymentCollection.totalCollected > 0
                          ? Math.round((row.amount / data.paymentCollection.totalCollected) * 100)
                          : 0;
                      return (
                        <div key={row.method} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-ink">
                              {row.method.replace(/_/g, ' ')} ({row.count})
                            </span>
                            <span className="font-semibold tabular-nums text-ink">
                              {formatCurrency(row.amount, currency)} ({pct}%)
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-brand"
                              style={{ width: `${Math.max(4, pct)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Employee Performance Table */}
          <Card className="overflow-hidden">
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>Employee Performance Leaderboard</CardTitle>
                <CardDescription>
                  Sales conversions, deals closed, revenue generated, and task completion per team member
                </CardDescription>
              </div>
              <Badge tone="navy">
                <BarChart3 className="h-3.5 w-3.5" /> {data.employeePerformance.length} Team Members
              </Badge>
            </CardHeader>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-xs">
                <thead className="border-b border-line bg-slate-50 text-ink-secondary">
                  <tr>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">Department / Role</th>
                    <th className="px-4 py-3 text-right">Customers</th>
                    <th className="px-4 py-3 text-right">Leads Conv.</th>
                    <th className="px-4 py-3 text-right">Open Deals</th>
                    <th className="px-4 py-3 text-right">Won Deals</th>
                    <th className="px-4 py-3 text-right">Won Revenue</th>
                    <th className="px-4 py-3 text-right">Tasks Done</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {data.employeePerformance.map((emp) => (
                    <tr key={emp.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-semibold text-ink">{emp.fullName}</td>
                      <td className="px-4 py-3 text-ink-secondary">
                        {emp.department} • {emp.roleLabel}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">{emp.customersManaged}</td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {emp.leadsConverted}/{emp.leadsOwned} ({emp.leadConversionRate}%)
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">{emp.openDeals}</td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums text-emerald-700">
                        {emp.wonDeals}
                      </td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums text-ink">
                        {formatCurrency(emp.wonRevenue, currency)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">{emp.tasksCompleted}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Outstanding Invoices Aging Table */}
          <Card className="overflow-hidden">
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>Outstanding Invoices</CardTitle>
                <CardDescription>
                  Unpaid, partially paid, and overdue balances across all active accounts
                </CardDescription>
              </div>
              <Button size="sm" variant="outline" onClick={handleExportOutstandingCsv}>
                <FileText className="h-3.5 w-3.5" />
                Export Receivables CSV
              </Button>
            </CardHeader>
            {data.outstandingInvoices.length === 0 ? (
              <CardContent>
                <p className="text-xs text-ink-secondary">
                  All invoices are fully settled with zero outstanding balance.
                </p>
              </CardContent>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-xs">
                  <thead className="border-b border-line bg-slate-50 text-ink-secondary">
                    <tr>
                      <th className="px-4 py-3">Invoice #</th>
                      <th className="px-4 py-3">Customer</th>
                      <th className="px-4 py-3">Due Date</th>
                      <th className="px-4 py-3 text-right">Total</th>
                      <th className="px-4 py-3 text-right">Paid</th>
                      <th className="px-4 py-3 text-right">Balance Due</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {data.outstandingInvoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <Link
                            href={`/invoices/${inv.id}`}
                            className="font-mono font-bold text-brand hover:underline"
                          >
                            {inv.invoiceNumber}
                          </Link>
                        </td>
                        <td className="px-4 py-3 font-medium text-ink">{inv.customerName}</td>
                        <td className="px-4 py-3 tabular-nums text-ink-secondary">
                          {formatDate(inv.dueDate)}
                          {inv.daysOverdue > 0 && (
                            <span className="ml-1.5 font-semibold text-red-600">
                              ({inv.daysOverdue}d overdue)
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {formatCurrency(inv.totalAmount, inv.currency)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-emerald-700">
                          {formatCurrency(inv.paidAmount, inv.currency)}
                        </td>
                        <td className="px-4 py-3 text-right font-bold tabular-nums text-ink">
                          {formatCurrency(inv.balanceDue, inv.currency)}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={inv.paymentStatus} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      ) : null}
    </div>
  );
}
