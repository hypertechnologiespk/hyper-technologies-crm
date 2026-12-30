'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Briefcase,
  Calendar as CalendarIcon,
  CheckCircle2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  Plus,
  UserPlus,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorBanner,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  Skeleton,
  StatusBadge,
  Textarea,
} from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { PRIORITIES } from '@/config/navigation';
import { cn, formatCurrency, formatDate } from '@/lib/format';

type EventKind = 'TASK' | 'FOLLOW_UP' | 'DEAL_CLOSING' | 'INVOICE_DUE';

interface CalendarEventItem {
  id: string;
  recordId: string;
  kind: EventKind;
  date: string;
  dateKey: string;
  title: string;
  subtitle: string;
  status: string;
  priority?: string;
  assignee?: string | null;
  amount?: number;
  currency?: string;
  href: string;
}

const KIND_META: Record<
  EventKind,
  { label: string; chipClass: string; dotClass: string; icon: React.ElementType }
> = {
  TASK: {
    label: 'Tasks',
    chipClass: 'border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100',
    dotClass: 'bg-brand',
    icon: CheckSquare,
  },
  FOLLOW_UP: {
    label: 'Lead Follow-ups',
    chipClass: 'border-violet-200 bg-violet-50 text-violet-800 hover:bg-violet-100',
    dotClass: 'bg-violet-600',
    icon: UserPlus,
  },
  DEAL_CLOSING: {
    label: 'Deal Closings',
    chipClass: 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100',
    dotClass: 'bg-emerald-600',
    icon: Briefcase,
  },
  INVOICE_DUE: {
    label: 'Invoice Due Dates',
    chipClass: 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100',
    dotClass: 'bg-amber-500',
    icon: FileText,
  },
};

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function toDateKey(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function buildMonthGrid(year: number, monthIndex: number): Date[] {
  const firstDay = new Date(year, monthIndex, 1);
  const startDow = firstDay.getDay(); // 0=Sun..6=Sat
  const offset = startDow === 0 ? 6 : startDow - 1; // Monday start
  const start = new Date(year, monthIndex, 1 - offset);
  const cells: Date[] = [];
  for (let i = 0; i < 42; i += 1) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    cells.push(d);
  }
  return cells;
}

export default function CalendarPage() {
  const { toast } = useToast();
  const today = React.useMemo(() => new Date(), []);
  const todayKey = React.useMemo(() => toDateKey(today), [today]);

  const [cursor, setCursor] = React.useState(() => ({
    year: today.getFullYear(),
    month: today.getMonth(), // 0-11
  }));
  const [selectedKey, setSelectedKey] = React.useState<string>(todayKey);
  const [events, setEvents] = React.useState<CalendarEventItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [visibleKinds, setVisibleKinds] = React.useState<Record<EventKind, boolean>>({
    TASK: true,
    FOLLOW_UP: true,
    DEAL_CLOSING: true,
    INVOICE_DUE: true,
  });

  // Quick Add Task Modal
  const [modalOpen, setModalOpen] = React.useState(false);
  const [employees, setEmployees] = React.useState<Array<{ id: string; fullName: string }>>([]);
  const [taskTitle, setTaskTitle] = React.useState('');
  const [taskDescription, setTaskDescription] = React.useState('');
  const [taskDate, setTaskDate] = React.useState(todayKey);
  const [taskPriority, setTaskPriority] = React.useState('MEDIUM');
  const [taskAssignee, setTaskAssignee] = React.useState('');
  const [savingTask, setSavingTask] = React.useState(false);

  const fetchEvents = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/calendar?year=${cursor.year}&month=${cursor.month + 1}`);
      if (!res.ok) throw new Error('Failed to load calendar events');
      const data = await res.json();
      setEvents(data.events || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load calendar');
    } finally {
      setLoading(false);
    }
  }, [cursor.year, cursor.month]);

  React.useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  React.useEffect(() => {
    fetch('/api/employees')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.employees) setEmployees(d.employees);
      })
      .catch(() => {});
  }, []);

  const filteredEvents = React.useMemo(
    () => events.filter((e) => visibleKinds[e.kind]),
    [events, visibleKinds]
  );

  const eventsByDay = React.useMemo(() => {
    const map = new Map<string, CalendarEventItem[]>();
    for (const ev of filteredEvents) {
      const list = map.get(ev.dateKey) || [];
      list.push(ev);
      map.set(ev.dateKey, list);
    }
    return map;
  }, [filteredEvents]);

  const gridDays = React.useMemo(
    () => buildMonthGrid(cursor.year, cursor.month),
    [cursor.year, cursor.month]
  );

  const monthLabel = React.useMemo(
    () =>
      new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(
        new Date(cursor.year, cursor.month, 1)
      ),
    [cursor.year, cursor.month]
  );

  const selectedDayEvents = eventsByDay.get(selectedKey) || [];

  const goPrevMonth = () => {
    setCursor((prev) =>
      prev.month === 0 ? { year: prev.year - 1, month: 11 } : { year: prev.year, month: prev.month - 1 }
    );
  };

  const goNextMonth = () => {
    setCursor((prev) =>
      prev.month === 11 ? { year: prev.year + 1, month: 0 } : { year: prev.year, month: prev.month + 1 }
    );
  };

  const goToday = () => {
    setCursor({ year: today.getFullYear(), month: today.getMonth() });
    setSelectedKey(todayKey);
  };

  const toggleKind = (kind: EventKind) => {
    setVisibleKinds((prev) => ({ ...prev, [kind]: !prev[kind] }));
  };

  const openQuickTask = (dateStr?: string) => {
    setTaskTitle('');
    setTaskDescription('');
    setTaskDate(dateStr || selectedKey || todayKey);
    setTaskPriority('MEDIUM');
    setTaskAssignee('');
    setModalOpen(true);
  };

  const handleQuickTaskSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    setSavingTask(true);
    try {
      const res = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: taskTitle.trim(),
          description: taskDescription.trim() || null,
          dueDate: new Date(`${taskDate}T17:00:00`).toISOString(),
          priority: taskPriority,
          assignedEmployeeId: taskAssignee || null,
          status: 'PENDING',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not create task');
      toast({
        title: 'Task scheduled',
        description: `Scheduled "${taskTitle}" for ${formatDate(taskDate)}.`,
        type: 'success',
      });
      setModalOpen(false);
      fetchEvents();
    } catch (err) {
      toast({
        title: 'Error',
        description: err instanceof Error ? err.message : 'Failed to schedule task',
        type: 'error',
      });
    } finally {
      setSavingTask(false);
    }
  };

  const handleQuickCompleteTask = async (ev: CalendarEventItem) => {
    if (ev.kind !== 'TASK') return;
    try {
      const nextStatus = ev.status === 'COMPLETED' ? 'PENDING' : 'COMPLETED';
      const res = await fetch(`/api/tasks/${ev.recordId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!res.ok) throw new Error('Could not update task');
      toast({
        title: nextStatus === 'COMPLETED' ? 'Task completed' : 'Task reopened',
        description: ev.title,
        type: 'success',
      });
      fetchEvents();
    } catch {
      toast({ title: 'Update failed', type: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Calendar & Schedule"
        description="Unified monthly timeline of tasks, lead follow-ups, deal closing dates, and invoice due dates."
        badge={<Badge tone="blue">{filteredEvents.length} Scheduled Events</Badge>}
        actions={
          <>
            <Link href="/tasks">
              <Button variant="outline">
                <CheckSquare className="h-4 w-4" aria-hidden="true" />
                Task List
              </Button>
            </Link>
            <Button onClick={() => openQuickTask()}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Schedule Task
            </Button>
          </>
        }
      />

      {/* Toolbar: Month navigation + Kind filters */}
      <Card className="p-4">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="flex items-center gap-2">
            <Button size="icon" variant="outline" onClick={goPrevMonth} aria-label="Previous month">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <h2 className="min-w-[170px] text-center text-base font-bold text-ink">{monthLabel}</h2>
            <Button size="icon" variant="outline" onClick={goNextMonth} aria-label="Next month">
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Button size="sm" variant="secondary" onClick={goToday} className="ml-1">
              Today
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(Object.keys(KIND_META) as EventKind[]).map((kind) => {
              const meta = KIND_META[kind];
              const active = visibleKinds[kind];
              return (
                <button
                  key={kind}
                  type="button"
                  onClick={() => toggleKind(kind)}
                  className={cn(
                    'inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
                    active
                      ? 'border-navy/20 bg-slate-100 text-ink'
                      : 'border-line bg-surface text-ink-secondary opacity-55 hover:opacity-80'
                  )}
                >
                  <span className={cn('h-2 w-2 rounded-full', meta.dotClass)} />
                  {meta.label}
                </button>
              );
            })}
          </div>
        </div>
      </Card>

      {error && <ErrorBanner message={error} onRetry={fetchEvents} />}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Monthly Grid */}
        <Card className="overflow-hidden xl:col-span-8">
          <div className="grid grid-cols-7 border-b border-line bg-slate-50 text-center text-xs font-semibold uppercase tracking-wide text-ink-secondary">
            {WEEKDAYS.map((day) => (
              <div key={day} className="py-2.5">
                {day}
              </div>
            ))}
          </div>

          {loading ? (
            <div className="grid grid-cols-7 gap-2 p-4">
              {Array.from({ length: 35 }).map((_, i) => (
                <Skeleton key={i} className="h-24 w-full" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-7 divide-x divide-y divide-line">
              {gridDays.map((dayDate) => {
                const key = toDateKey(dayDate);
                const inMonth = dayDate.getMonth() === cursor.month;
                const isToday = key === todayKey;
                const isSelected = key === selectedKey;
                const dayItems = eventsByDay.get(key) || [];

                return (
                  <div
                    key={key}
                    onClick={() => setSelectedKey(key)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedKey(key);
                      }
                    }}
                    className={cn(
                      'min-h-[96px] cursor-pointer p-1.5 text-left transition-colors sm:min-h-[112px] sm:p-2',
                      !inMonth && 'bg-slate-50/70 text-slate-400',
                      isSelected && 'bg-blue-50/60 ring-2 ring-inset ring-brand/40',
                      !isSelected && 'hover:bg-slate-50'
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={cn(
                          'inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums',
                          isToday
                            ? 'bg-brand text-white'
                            : inMonth
                              ? 'text-ink'
                              : 'text-slate-400'
                        )}
                      >
                        {dayDate.getDate()}
                      </span>
                      {dayItems.length > 0 && (
                        <span className="text-[10px] font-semibold tabular-nums text-ink-secondary">
                          {dayItems.length}
                        </span>
                      )}
                    </div>

                    <div className="mt-1.5 space-y-1">
                      {dayItems.slice(0, 3).map((ev) => (
                        <div
                          key={ev.id}
                          className={cn(
                            'truncate rounded border px-1.5 py-0.5 text-[10px] font-medium',
                            KIND_META[ev.kind].chipClass
                          )}
                          title={`${ev.title} (${ev.subtitle})`}
                        >
                          {ev.title}
                        </div>
                      ))}
                      {dayItems.length > 3 && (
                        <div className="px-1 text-[10px] font-medium text-ink-secondary">
                          +{dayItems.length - 3} more
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Selected Day Agenda */}
        <div className="space-y-4 xl:col-span-4">
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>Agenda — {formatDate(selectedKey)}</CardTitle>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  {selectedDayEvents.length} item(s) scheduled on this date
                </p>
              </div>
              <Button size="sm" variant="outline" onClick={() => openQuickTask(selectedKey)}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {selectedDayEvents.length === 0 ? (
                <EmptyState
                  icon={CalendarIcon}
                  title="Clear schedule"
                  description="No tasks, follow-ups, deals, or invoices due on this date."
                  action={
                    <Button size="sm" variant="outline" onClick={() => openQuickTask(selectedKey)}>
                      Schedule Task for {formatDate(selectedKey)}
                    </Button>
                  }
                />
              ) : (
                selectedDayEvents.map((ev) => {
                  const meta = KIND_META[ev.kind];
                  const Icon = meta.icon;
                  return (
                    <div
                      key={ev.id}
                      className="rounded-lg border border-line bg-canvas/60 p-3 transition-colors hover:border-slate-300"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span
                            className={cn(
                              'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border',
                              meta.chipClass
                            )}
                          >
                            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-ink">{ev.title}</p>
                            <p className="mt-0.5 truncate text-[11px] text-ink-secondary">
                              {ev.subtitle}
                            </p>
                          </div>
                        </div>
                        <StatusBadge status={ev.status} />
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-2 text-[11px]">
                        <div className="flex items-center gap-2 text-ink-secondary">
                          {ev.assignee && <span>Owner: {ev.assignee}</span>}
                          {typeof ev.amount === 'number' && (
                            <span className="font-semibold tabular-nums text-ink">
                              {formatCurrency(ev.amount, ev.currency || 'PKR')}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          {ev.kind === 'TASK' && (
                            <button
                              type="button"
                              onClick={() => handleQuickCompleteTask(ev)}
                              className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {ev.status === 'COMPLETED' ? 'Reopen' : 'Complete'}
                            </button>
                          )}
                          <Link
                            href={ev.href}
                            className="inline-flex items-center gap-1 font-medium text-brand hover:underline"
                          >
                            Open
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>

          {/* Monthly Overview Card */}
          <Card>
            <CardHeader>
              <CardTitle>Month Breakdown</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {(Object.keys(KIND_META) as EventKind[]).map((kind) => {
                const count = events.filter((e) => e.kind === kind).length;
                const meta = KIND_META[kind];
                return (
                  <div key={kind} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 text-ink-secondary">
                      <span className={cn('h-2.5 w-2.5 rounded-full', meta.dotClass)} />
                      {meta.label}
                    </span>
                    <span className="font-semibold tabular-nums text-ink">{count}</span>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Quick Schedule Task Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Schedule Task"
        description="Quickly add a follow-up task directly to the CRM calendar."
        size="md"
      >
        <form onSubmit={handleQuickTaskSubmit} className="space-y-4">
          <Field label="Task Title" required>
            <Input
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="e.g., Follow up on proposal feedback"
              required
            />
          </Field>

          <Field label="Notes">
            <Textarea
              value={taskDescription}
              onChange={(e) => setTaskDescription(e.target.value)}
              placeholder="Optional context..."
              rows={2}
            />
          </Field>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Due Date" required>
              <Input
                type="date"
                value={taskDate}
                onChange={(e) => setTaskDate(e.target.value)}
                required
              />
            </Field>
            <Field label="Priority">
              <Select value={taskPriority} onChange={(e) => setTaskPriority(e.target.value)}>
                {PRIORITIES.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Assignee">
              <Select value={taskAssignee} onChange={(e) => setTaskAssignee(e.target.value)}>
                <option value="">Unassigned</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.fullName}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingTask}>
              Save Task
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
