import { formatCurrency } from '@/lib/format';
import { calculateConversionRate, roundMoney } from '@/lib/calculations';

export type AiFocusMode = 'executive' | 'revenue' | 'pipeline' | 'actions';

export interface AiActionItem {
  id: string;
  priority: 'URGENT' | 'HIGH' | 'MEDIUM';
  title: string;
  detail: string;
  href: string;
  cta: string;
}

export interface AiMetricPill {
  label: string;
  value: string;
  tone?: 'emerald' | 'blue' | 'amber' | 'red' | 'neutral';
}

export interface AiConclusionReport {
  generatedAt: string;
  scope: 'dashboard' | 'reports' | 'customer';
  focus: AiFocusMode;
  currency: string;
  healthScore: number;
  healthLabel: 'Strong Growth' | 'Healthy Momentum' | 'Attention Needed' | 'Action Required';
  headline: string;
  executiveConclusion: string;
  plainSummaryText: string;
  metricsSnapshot: AiMetricPill[];
  highlights: string[];
  risks: string[];
  recommendations: AiActionItem[];
  customAnswer?: { question: string; answer: string } | null;
}

export interface WorkspaceAnalyticsInput {
  scope: 'dashboard' | 'reports';
  focus: AiFocusMode;
  rangeLabel: string;
  currency: string;
  totalCustomers: number;
  newCustomersThisMonth: number;
  totalLeads: number;
  convertedLeads: number;
  openDealsCount: number;
  openPipelineValue: number;
  weightedPipelineValue: number;
  wonDealsCount: number;
  wonDealsValue: number;
  lostDealsCount: number;
  totalInvoiced: number;
  totalCollected: number;
  totalOutstanding: number;
  overdueInvoices: Array<{
    id: string;
    invoiceNumber: string;
    customerName: string;
    balanceDue: number;
    currency: string;
  }>;
  overdueTasksCount: number;
  pendingTasksCount: number;
  overdueFollowUpsCount: number;
  topRep: {
    fullName: string;
    wonRevenue: number;
    wonDeals: number;
    openDeals: number;
  } | null;
  topLeadSource: {
    source: string;
    total: number;
    converted: number;
    conversionRate: number;
  } | null;
  largestOpenDeal: {
    title: string;
    expectedRevenue: number;
    stageName: string;
    probability: number;
  } | null;
  question?: string | null;
}

export interface CustomerAnalyticsInput {
  currency: string;
  customer: {
    id: string;
    fullName: string;
    companyName?: string | null;
    status: string;
    category: string;
    assignedEmployeeName?: string | null;
  };
  deals: Array<{
    title: string;
    status: string;
    expectedRevenue: number;
    probability: number;
    stageName: string;
  }>;
  invoices: Array<{
    id: string;
    invoiceNumber: string;
    totalAmount: number;
    paidAmount: number;
    balanceDue: number;
    paymentStatus: string;
    currency: string;
  }>;
  tasks: Array<{
    title: string;
    effectiveStatus: string;
    priority: string;
  }>;
  notesCount: number;
}

function classifyHealth(score: number): AiConclusionReport['healthLabel'] {
  if (score >= 82) return 'Strong Growth';
  if (score >= 65) return 'Healthy Momentum';
  if (score >= 48) return 'Attention Needed';
  return 'Action Required';
}

function answerCustomQuestion(input: WorkspaceAnalyticsInput, question: string): string {
  const q = question.toLowerCase();
  const c = input.currency;
  const collectionRate =
    input.totalInvoiced > 0
      ? Math.min(100, Math.round((input.totalCollected / input.totalInvoiced) * 1000) / 10)
      : 0;
  const convRate = calculateConversionRate(input.convertedLeads, input.totalLeads);
  const winRate = calculateConversionRate(
    input.wonDealsCount,
    input.wonDealsCount + input.lostDealsCount
  );

  if (/(revenue|cash|payment|collect|invoice|money|receivable|balance)/.test(q)) {
    const overdueSum = roundMoney(
      input.overdueInvoices.reduce((s, inv) => s + inv.balanceDue, 0)
    );
    return `Collected revenue stands at ${formatCurrency(input.totalCollected, c)} out of ${formatCurrency(input.totalInvoiced, c)} invoiced (${collectionRate}% collection rate). Outstanding receivables total ${formatCurrency(input.totalOutstanding, c)}, including ${input.overdueInvoices.length} overdue invoice(s) worth ${formatCurrency(overdueSum, c)}. Prioritizing overdue settlement is the fastest lever to boost immediate cashflow.`;
  }

  if (/(risk|overdue|late|urgent|problem|bottleneck|issue|warn)/.test(q)) {
    const parts: string[] = [];
    if (input.overdueInvoices.length > 0) {
      const topInv = input.overdueInvoices[0];
      parts.push(
        `${input.overdueInvoices.length} overdue invoice(s) led by ${topInv.invoiceNumber} (${topInv.customerName}: ${formatCurrency(topInv.balanceDue, topInv.currency)})`
      );
    }
    if (input.overdueTasksCount > 0) {
      parts.push(`${input.overdueTasksCount} overdue task(s) awaiting completion`);
    }
    if (input.overdueFollowUpsCount > 0) {
      parts.push(`${input.overdueFollowUpsCount} lead follow-up(s) past their scheduled date`);
    }
    if (parts.length === 0) {
      return `No critical operational bottlenecks detected right now: zero overdue invoices, zero overdue tasks, and clean follow-up discipline across ${input.openDealsCount} active deals.`;
    }
    return `Primary risks identified: ${parts.join('; ')}. Resolving these items first will directly protect revenue velocity and client retention.`;
  }

  if (/(rep|employee|team|top|best|perform|staff|salesperson)/.test(q)) {
    if (!input.topRep) {
      return 'No active sales representative performance records exist yet. Assign leads and deals to employees to unlock team benchmarking.';
    }
    return `${input.topRep.fullName} leads team performance with ${formatCurrency(input.topRep.wonRevenue, c)} in closed-won deals (${input.topRep.wonDeals} won, ${input.topRep.openDeals} active open deals). Replicating their qualification playbook across the sales team can elevate the current ${winRate}% win rate.`;
  }

  if (/(lead|source|convert|conversion|prospect|funnel)/.test(q)) {
    const srcText = input.topLeadSource
      ? ` The highest-volume acquisition channel is ${input.topLeadSource.source} (${input.topLeadSource.total} leads, ${input.topLeadSource.conversionRate}% conversion).`
      : '';
    return `Current lead conversion rate is ${convRate}% (${input.convertedLeads} converted out of ${input.totalLeads} leads).${srcText} Focusing timely outreach on ${input.overdueFollowUpsCount} pending/overdue follow-up(s) will accelerate pipeline entry.`;
  }

  if (/(deal|pipeline|forecast|close|won|stage|opportunity)/.test(q)) {
    const biggest = input.largestOpenDeal
      ? ` The flagship active opportunity is "${input.largestOpenDeal.title}" worth ${formatCurrency(input.largestOpenDeal.expectedRevenue, c)} in ${input.largestOpenDeal.stageName} (${input.largestOpenDeal.probability}% probability).`
      : '';
    return `Your active pipeline holds ${input.openDealsCount} open deal(s) valued at ${formatCurrency(input.openPipelineValue, c)} with a probability-weighted forecast of ${formatCurrency(input.weightedPipelineValue, c)} and a ${winRate}% closed win rate.${biggest}`;
  }

  return `Executive conclusion (${input.rangeLabel}): Hyper Technologies PK CRM tracks ${input.totalCustomers} customers, ${formatCurrency(input.totalCollected, c)} collected revenue (${collectionRate}% collected), and ${formatCurrency(input.openPipelineValue, c)} in open pipeline (${formatCurrency(input.weightedPipelineValue, c)} weighted). Immediate priority is clearing ${input.overdueTasksCount} overdue task(s) and collecting ${formatCurrency(input.totalOutstanding, c)} in remaining receivables.`;
}

export function synthesizeWorkspaceConclusion(
  input: WorkspaceAnalyticsInput
): AiConclusionReport {
  const c = input.currency;
  const collectionRate =
    input.totalInvoiced > 0
      ? Math.min(100, Math.round((input.totalCollected / input.totalInvoiced) * 1000) / 10)
      : 100;
  const conversionRate = calculateConversionRate(input.convertedLeads, input.totalLeads);
  const winRate = calculateConversionRate(
    input.wonDealsCount,
    input.wonDealsCount + input.lostDealsCount
  );

  // Weighted CRM Health Score (0-100)
  const collectionScore = Math.min(35, Math.round((collectionRate / 100) * 35));
  const pipelineScore =
    input.openDealsCount > 0 ? Math.min(25, Math.round(12 + (winRate / 100) * 13)) : 10;
  const conversionScore = Math.min(20, Math.round(6 + Math.min(1, conversionRate / 35) * 14));
  const executionPenalty = Math.min(
    20,
    input.overdueTasksCount * 4 + input.overdueInvoices.length * 4 + input.overdueFollowUpsCount * 2
  );
  const executionScore = Math.max(0, 20 - executionPenalty);
  const healthScore = Math.max(
    18,
    Math.min(99, collectionScore + pipelineScore + conversionScore + executionScore)
  );
  const healthLabel = classifyHealth(healthScore);

  const overdueInvoiceTotal = roundMoney(
    input.overdueInvoices.reduce((sum, inv) => sum + inv.balanceDue, 0)
  );

  // Highlights
  const highlights: string[] = [];
  if (input.totalCollected > 0) {
    highlights.push(
      `Cash collection reached ${formatCurrency(input.totalCollected, c)} (${collectionRate}% of ${formatCurrency(input.totalInvoiced, c)} billed).`
    );
  }
  if (input.openPipelineValue > 0) {
    highlights.push(
      `${input.openDealsCount} active deals represent ${formatCurrency(input.openPipelineValue, c)} raw pipeline (${formatCurrency(input.weightedPipelineValue, c)} weighted forecast).`
    );
  }
  if (input.topRep && input.topRep.wonRevenue > 0) {
    highlights.push(
      `Top performer ${input.topRep.fullName} closed ${formatCurrency(input.topRep.wonRevenue, c)} across ${input.topRep.wonDeals} won deal(s).`
    );
  }
  if (input.topLeadSource) {
    highlights.push(
      `${input.topLeadSource.source} is your strongest lead acquisition source (${input.topLeadSource.total} leads, ${input.topLeadSource.conversionRate}% converted).`
    );
  }
  if (input.newCustomersThisMonth > 0) {
    highlights.push(
      `${input.newCustomersThisMonth} new customer account(s) onboarded this calendar month.`
    );
  }
  if (highlights.length === 0) {
    highlights.push(
      `CRM workspace is active with ${input.totalCustomers} customers and ${input.totalLeads} leads ready for pipeline progression.`
    );
  }

  // Risks
  const risks: string[] = [];
  if (input.overdueInvoices.length > 0) {
    risks.push(
      `${input.overdueInvoices.length} overdue invoice(s) hold ${formatCurrency(overdueInvoiceTotal, c)} past due date.`
    );
  }
  if (input.overdueTasksCount > 0) {
    risks.push(
      `${input.overdueTasksCount} overdue task(s) are slowing follow-up execution and client SLA response.`
    );
  }
  if (input.overdueFollowUpsCount > 0) {
    risks.push(
      `${input.overdueFollowUpsCount} active lead(s) have past-due follow-up reminders and risk cooling off.`
    );
  }
  if (input.totalLeads > 0 && conversionRate < 20) {
    risks.push(
      `Lead-to-customer conversion sits at ${conversionRate}% — faster qualification could lift monthly signings.`
    );
  }
  if (risks.length === 0) {
    risks.push('No urgent receivables or SLA bottlenecks detected in the selected window.');
  }

  // Prioritized Action Plan
  const recommendations: AiActionItem[] = [];
  if (input.overdueInvoices.length > 0) {
    const first = input.overdueInvoices[0];
    recommendations.push({
      id: 'collect-overdue',
      priority: 'URGENT',
      title: `Collect ${formatCurrency(overdueInvoiceTotal, c)} in overdue receivables`,
      detail: `Start with ${first.invoiceNumber} for ${first.customerName} (${formatCurrency(first.balanceDue, first.currency)} due).`,
      href: `/invoices/${first.id}`,
      cta: 'Open Invoice',
    });
  } else if (input.totalOutstanding > 0) {
    recommendations.push({
      id: 'track-receivables',
      priority: 'MEDIUM',
      title: `Monitor ${formatCurrency(input.totalOutstanding, c)} in open balances`,
      detail: 'Send proactive reminders ahead of upcoming due dates to keep collection velocity high.',
      href: '/invoices',
      cta: 'Review Invoices',
    });
  }

  if (input.overdueTasksCount > 0) {
    recommendations.push({
      id: 'clear-overdue-tasks',
      priority: 'URGENT',
      title: `Clear ${input.overdueTasksCount} overdue follow-up task(s)`,
      detail: 'Complete or reschedule overdue tasks to restore 100% team execution health.',
      href: '/tasks?overdue=1',
      cta: 'View Overdue Tasks',
    });
  }

  if (input.largestOpenDeal) {
    recommendations.push({
      id: 'advance-flagship-deal',
      priority: 'HIGH',
      title: `Advance "${input.largestOpenDeal.title}" (${formatCurrency(input.largestOpenDeal.expectedRevenue, c)})`,
      detail: `Currently in ${input.largestOpenDeal.stageName} at ${input.largestOpenDeal.probability}% probability — closing this single deal drives major quarterly impact.`,
      href: '/pipeline',
      cta: 'Open Pipeline',
    });
  }

  if (input.overdueFollowUpsCount > 0 || conversionRate < 25) {
    recommendations.push({
      id: 'nurture-leads',
      priority: input.overdueFollowUpsCount > 0 ? 'HIGH' : 'MEDIUM',
      title: 'Accelerate lead qualification & conversion',
      detail: `${input.totalLeads - input.convertedLeads} unconverted lead(s) remain in your funnel (${conversionRate}% conversion rate).`,
      href: '/leads',
      cta: 'Open Leads',
    });
  }

  // Focus-specific Headline & Executive Conclusion
  let headline = '';
  let executiveConclusion = '';

  if (input.focus === 'revenue') {
    headline = `Revenue & Cashflow Conclusion: ${collectionRate}% Collected, ${formatCurrency(input.totalOutstanding, c)} Outstanding`;
    executiveConclusion = `Across ${input.rangeLabel}, Hyper Technologies PK billed ${formatCurrency(input.totalInvoiced, c)} and successfully collected ${formatCurrency(input.totalCollected, c)}. Remaining open receivables stand at ${formatCurrency(input.totalOutstanding, c)}${input.overdueInvoices.length > 0 ? `, with ${formatCurrency(overdueInvoiceTotal, c)} currently overdue across ${input.overdueInvoices.length} invoice(s)` : ' with zero overdue accounts'}. Settling pending balances alongside your ${formatCurrency(input.weightedPipelineValue, c)} weighted pipeline gives clear near-term revenue visibility.`;
  } else if (input.focus === 'pipeline') {
    headline = `Sales Pipeline Conclusion: ${formatCurrency(input.openPipelineValue, c)} Active Across ${input.openDealsCount} Deals`;
    executiveConclusion = `Your active sales funnel carries ${formatCurrency(input.openPipelineValue, c)} in expected deal value (${formatCurrency(input.weightedPipelineValue, c)} probability-weighted) with a ${winRate}% win rate on closed opportunities.${input.largestOpenDeal ? ` Focus executive support on "${input.largestOpenDeal.title}" (${formatCurrency(input.largestOpenDeal.expectedRevenue, c)} in ${input.largestOpenDeal.stageName})` : ''}${input.topRep ? ` while leveraging ${input.topRep.fullName}'s closing momentum.` : '.'}`;
  } else if (input.focus === 'actions') {
    headline = `Action Priority Conclusion: ${recommendations.length} High-Impact Moves Ready Now`;
    executiveConclusion = `To maximize immediate commercial results, resolve ${input.overdueTasksCount} overdue task(s), follow up on ${input.overdueInvoices.length} overdue invoice(s) totaling ${formatCurrency(overdueInvoiceTotal, c)}, and progress your highest-probability pipeline opportunities. Executing the top 2 action items below will raise your CRM Health Score from ${healthScore}/100 toward 90+.`;
  } else {
    headline = `${healthLabel}: ${formatCurrency(input.totalCollected, c)} Collected with ${formatCurrency(input.weightedPipelineValue, c)} Weighted Forecast`;
    executiveConclusion = `In summary (${input.rangeLabel}), Hyper Technologies PK CRM shows a ${healthScore}/100 operational health score across ${input.totalCustomers} customers and ${input.totalLeads} leads (${conversionRate}% conversion). Cash collection is at ${collectionRate}% (${formatCurrency(input.totalCollected, c)} received), while ${input.openDealsCount} open deals hold ${formatCurrency(input.openPipelineValue, c)} in active pipeline.${input.overdueInvoices.length > 0 || input.overdueTasksCount > 0 ? ` Immediate attention on ${input.overdueInvoices.length} overdue invoice(s) and ${input.overdueTasksCount} overdue task(s) will unlock faster cashflow and stronger conversion.` : ' Operations are running cleanly with zero overdue blockers.'}`;
  }

  const metricsSnapshot: AiMetricPill[] = [
    {
      label: 'Collection Rate',
      value: `${collectionRate}%`,
      tone: collectionRate >= 70 ? 'emerald' : collectionRate >= 45 ? 'amber' : 'red',
    },
    {
      label: 'Weighted Forecast',
      value: formatCurrency(input.weightedPipelineValue, c),
      tone: 'blue',
    },
    {
      label: 'Deal Win Rate',
      value: `${winRate}%`,
      tone: winRate >= 50 ? 'emerald' : 'blue',
    },
    {
      label: 'Overdue Items',
      value: `${input.overdueTasksCount + input.overdueInvoices.length}`,
      tone: input.overdueTasksCount + input.overdueInvoices.length === 0 ? 'emerald' : 'red',
    },
  ];

  const plainSummaryText = [
    `HYPER TECHNOLOGIES PK CRM — AI EXECUTIVE CONCLUSION (${input.rangeLabel})`,
    `Health Score: ${healthScore}/100 (${healthLabel})`,
    '',
    `Headline: ${headline}`,
    '',
    `Summary: ${executiveConclusion}`,
    '',
    'Key Highlights:',
    ...highlights.map((h) => `• ${h}`),
    '',
    'Risks & Watchlist:',
    ...risks.map((r) => `• ${r}`),
    '',
    'Recommended Next Actions:',
    ...recommendations.map((a, idx) => `${idx + 1}. [${a.priority}] ${a.title} — ${a.detail}`),
    '',
    'Generated by Hyper Technologies PK CRM • Developed by hypertechnologiespk',
  ].join('\n');

  const customAnswer =
    input.question && input.question.trim().length > 0
      ? {
          question: input.question.trim(),
          answer: answerCustomQuestion(input, input.question.trim()),
        }
      : null;

  return {
    generatedAt: new Date().toISOString(),
    scope: input.scope,
    focus: input.focus,
    currency: c,
    healthScore,
    healthLabel,
    headline,
    executiveConclusion,
    plainSummaryText,
    metricsSnapshot,
    highlights: highlights.slice(0, 4),
    risks: risks.slice(0, 3),
    recommendations: recommendations.slice(0, 4),
    customAnswer,
  };
}

export function synthesizeCustomerConclusion(input: CustomerAnalyticsInput): AiConclusionReport {
  const c = input.currency;
  const label = input.customer.companyName || input.customer.fullName;
  const totalInvoiced = roundMoney(input.invoices.reduce((s, i) => s + i.totalAmount, 0));
  const totalPaid = roundMoney(input.invoices.reduce((s, i) => s + i.paidAmount, 0));
  const totalBalance = roundMoney(input.invoices.reduce((s, i) => s + i.balanceDue, 0));
  const overdueInvoices = input.invoices.filter((i) => i.paymentStatus === 'OVERDUE');
  const openDeals = input.deals.filter((d) => d.status === 'OPEN');
  const wonDeals = input.deals.filter((d) => d.status === 'WON');
  const openPipeline = roundMoney(openDeals.reduce((s, d) => s + d.expectedRevenue, 0));
  const overdueTasks = input.tasks.filter((t) => t.effectiveStatus === 'OVERDUE');
  const collectionRate =
    totalInvoiced > 0 ? Math.min(100, Math.round((totalPaid / totalInvoiced) * 1000) / 10) : 100;

  let score = 78;
  if (input.customer.status === 'VIP') score += 10;
  if (input.customer.status === 'AT_RISK') score -= 22;
  if (overdueInvoices.length > 0) score -= overdueInvoices.length * 12;
  if (overdueTasks.length > 0) score -= overdueTasks.length * 8;
  if (openDeals.length > 0) score += 6;
  const healthScore = Math.max(20, Math.min(98, score));
  const healthLabel = classifyHealth(healthScore);

  const headline = `${label} Account Health: ${healthLabel} (${collectionRate}% Billed Collected)`;
  const executiveConclusion = `${label} (${input.customer.category} • ${input.customer.status}) has ${formatCurrency(totalInvoiced, c)} in total billing with ${formatCurrency(totalPaid, c)} paid and ${formatCurrency(totalBalance, c)} remaining balance. Active sales pipeline includes ${openDeals.length} open opportunity(ies) worth ${formatCurrency(openPipeline, c)} alongside ${wonDeals.length} closed-won deal(s) and ${input.notesCount} logged interaction note(s).`;

  const highlights: string[] = [
    `Lifetime paid billing: ${formatCurrency(totalPaid, c)} (${collectionRate}% collection rate).`,
    openDeals.length > 0
      ? `Active expansion opportunity: ${openDeals.length} open deal(s) worth ${formatCurrency(openPipeline, c)}.`
      : `${wonDeals.length} won deal(s) closed with this account.`,
    input.customer.assignedEmployeeName
      ? `Account owner: ${input.customer.assignedEmployeeName} with ${input.notesCount} interaction note(s).`
      : `${input.notesCount} logged interaction note(s) on file.`,
  ];

  const risks: string[] = [];
  if (overdueInvoices.length > 0) {
    risks.push(
      `${overdueInvoices.length} overdue invoice(s) totaling ${formatCurrency(
        overdueInvoices.reduce((s, i) => s + i.balanceDue, 0),
        c
      )}.`
    );
  }
  if (overdueTasks.length > 0) {
    risks.push(`${overdueTasks.length} overdue account task(s) need immediate follow-up.`);
  }
  if (input.customer.status === 'AT_RISK') {
    risks.push('Account is flagged AT RISK — schedule an executive check-in call.');
  }
  if (risks.length === 0) {
    risks.push('No overdue invoices or delayed deliverables for this client.');
  }

  const recommendations: AiActionItem[] = [];
  if (overdueInvoices.length > 0) {
    const first = overdueInvoices[0];
    recommendations.push({
      id: 'cust-overdue',
      priority: 'URGENT',
      title: `Follow up on overdue invoice ${first.invoiceNumber}`,
      detail: `Remaining balance is ${formatCurrency(first.balanceDue, first.currency)}.`,
      href: `/invoices/${first.id}`,
      cta: 'View Invoice',
    });
  }
  if (openDeals.length > 0) {
    recommendations.push({
      id: 'cust-deal',
      priority: 'HIGH',
      title: `Advance "${openDeals[0].title}" (${openDeals[0].stageName})`,
      detail: `Expected revenue ${formatCurrency(openDeals[0].expectedRevenue, c)} at ${openDeals[0].probability}% probability.`,
      href: '/pipeline',
      cta: 'Open Pipeline',
    });
  }
  if (overdueTasks.length > 0) {
    recommendations.push({
      id: 'cust-task',
      priority: 'HIGH',
      title: `Complete overdue task: "${overdueTasks[0].title}"`,
      detail: 'Keep client delivery commitments on schedule.',
      href: '/tasks?overdue=1',
      cta: 'Open Tasks',
    });
  }
  if (recommendations.length === 0) {
    recommendations.push({
      id: 'cust-upsell',
      priority: 'MEDIUM',
      title: 'Schedule quarterly account review & upsell proposal',
      detail: `Healthy account standing makes ${label} a strong candidate for new products & services.`,
      href: `/pipeline?new=1`,
      cta: 'Create Deal',
    });
  }

  const plainSummaryText = [
    `AI ACCOUNT CONCLUSION — ${label}`,
    `Health Score: ${healthScore}/100 (${healthLabel})`,
    '',
    executiveConclusion,
    '',
    'Highlights:',
    ...highlights.map((h) => `• ${h}`),
    '',
    'Risks:',
    ...risks.map((r) => `• ${r}`),
    '',
    'Developed by hypertechnologiespk',
  ].join('\n');

  return {
    generatedAt: new Date().toISOString(),
    scope: 'customer',
    focus: 'executive',
    currency: c,
    healthScore,
    healthLabel,
    headline,
    executiveConclusion,
    plainSummaryText,
    metricsSnapshot: [
      { label: 'Collected', value: formatCurrency(totalPaid, c), tone: 'emerald' },
      {
        label: 'Balance Due',
        value: formatCurrency(totalBalance, c),
        tone: totalBalance > 0 ? 'amber' : 'emerald',
      },
      { label: 'Open Deals', value: `${openDeals.length}`, tone: 'blue' },
      {
        label: 'Overdue Tasks',
        value: `${overdueTasks.length}`,
        tone: overdueTasks.length > 0 ? 'red' : 'emerald',
      },
    ],
    highlights,
    risks,
    recommendations,
    customAnswer: null,
  };
}
