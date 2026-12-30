'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  Bell,
  Calendar,
  CheckCircle2,
  CheckSquare,
  Circle,
  Clock,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
  TableSkeleton,
  Textarea,
} from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { PRIORITIES, TASK_STATUSES } from '@/config/navigation';
import { cn, formatDate, formatDateTime, toInputDate } from '@/lib/format';

interface TaskRecord {
  id: string;
  title: string;
  description: string | null;
  assignedEmployeeId: string | null;
  customerId: string | null;
  leadId: string | null;
  dealId: string | null;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  dueDate: string;
  reminderAt: string | null;
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'OVERDUE';
  effectiveStatus: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'OVERDUE';
  completedAt: string | null;
  createdAt: string;
  assignedEmployee: { id: string; fullName: string; employeeCode: string; roleLabel: string } | null;
  customer: { id: string; fullName: string; companyName: string | null; customerCode: string } | null;
  lead: { id: string; fullName: string; company: string | null; leadCode: string } | null;
  deal: { id: string; title: string; dealCode: string } | null;
}

interface TaskSummary {
  total: number;
  pending: number;
  inProgress: number;
  completed: number;
  overdue: number;
}

interface OptionItem {
  id: string;
  label: string;
}

interface TaskFormState {
  title: string;
  description: string;
  assignedEmployeeId: string;
  customerId: string;
  leadId: string;
  dealId: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  dueDate: string;
  reminderAt: string;
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'OVERDUE';
}

function getDefaultDueDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 2);
  return toInputDate(d);
}

const EMPTY_FORM = (): TaskFormState => ({
  title: '',
  description: '',
  assignedEmployeeId: '',
  customerId: '',
  leadId: '',
  dealId: '',
  priority: 'MEDIUM',
  dueDate: getDefaultDueDate(),
  reminderAt: '',
  status: 'PENDING',
});

function toDateTimeLocal(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function TasksPageInner() {
  const searchParams = useSearchParams();
  const { toast } = useToast();

  const [tasks, setTasks] = React.useState<TaskRecord[]>([]);
  const [summary, setSummary] = React.useState<TaskSummary>({
    total: 0,
    pending: 0,
    inProgress: 0,
    completed: 0,
    overdue: 0,
  });
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [employees, setEmployees] = React.useState<OptionItem[]>([]);
  const [customers, setCustomers] = React.useState<OptionItem[]>([]);
  const [leads, setLeads] = React.useState<OptionItem[]>([]);
  const [deals, setDeals] = React.useState<OptionItem[]>([]);

  // Filters
  const [q, setQ] = React.useState('');
  const [employeeFilter, setEmployeeFilter] = React.useState('');
  const [priorityFilter, setPriorityFilter] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('');
  const [overdueOnly, setOverdueOnly] = React.useState(false);

  // Modal state
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editingTask, setEditingTask] = React.useState<TaskRecord | null>(null);
  const [form, setForm] = React.useState<TaskFormState>(EMPTY_FORM);
  const [saving, setSaving] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  // Delete state
  const [deleteTarget, setDeleteTarget] = React.useState<TaskRecord | null>(null);
  const [deleting, setDeleting] = React.useState(false);
  const [togglingId, setTogglingId] = React.useState<string | null>(null);

  const fetchLookups = React.useCallback(async () => {
    try {
      const [empRes, custRes, leadRes, dealRes] = await Promise.all([
        fetch('/api/employees'),
        fetch('/api/customers'),
        fetch('/api/leads'),
        fetch('/api/deals'),
      ]);
      if (empRes.ok) {
        const d = await empRes.json();
        setEmployees(
          (d.employees || []).map((e: { id: string; fullName: string; roleLabel: string }) => ({
            id: e.id,
            label: `${e.fullName} (${e.roleLabel})`,
          }))
        );
      }
      if (custRes.ok) {
        const d = await custRes.json();
        setCustomers(
          (d.customers || []).map((c: { id: string; fullName: string; companyName: string | null }) => ({
            id: c.id,
            label: c.companyName ? `${c.companyName} — ${c.fullName}` : c.fullName,
          }))
        );
      }
      if (leadRes.ok) {
        const d = await leadRes.json();
        setLeads(
          (d.leads || []).map((l: { id: string; fullName: string; company: string | null }) => ({
            id: l.id,
            label: l.company ? `${l.fullName} (${l.company})` : l.fullName,
          }))
        );
      }
      if (dealRes.ok) {
        const d = await dealRes.json();
        setDeals(
          (d.deals || []).map((dl: { id: string; title: string; dealCode: string }) => ({
            id: dl.id,
            label: `${dl.dealCode} — ${dl.title}`,
          }))
        );
      }
    } catch {
      // non-blocking lookup error
    }
  }, []);

  const fetchTasks = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (employeeFilter) params.set('assignedEmployeeId', employeeFilter);
      if (priorityFilter) params.set('priority', priorityFilter);
      if (statusFilter) params.set('status', statusFilter);
      if (overdueOnly) params.set('overdueOnly', 'true');

      const res = await fetch(`/api/tasks?${params.toString()}`);
      if (!res.ok) throw new Error('Could not load tasks');
      const data = await res.json();
      setTasks(data.tasks || []);
      if (data.summary) setSummary(data.summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load tasks');
    } finally {
      setLoading(false);
    }
  }, [q, employeeFilter, priorityFilter, statusFilter, overdueOnly]);

  React.useEffect(() => {
    fetchLookups();
  }, [fetchLookups]);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      fetchTasks();
    }, 180);
    return () => clearTimeout(timer);
  }, [fetchTasks]);

  React.useEffect(() => {
    if (searchParams.get('create') === '1' || searchParams.get('new') === '1') {
      setEditingTask(null);
      setForm(EMPTY_FORM());
      setFormError(null);
      setModalOpen(true);
    }
    if (searchParams.get('overdue') === '1') {
      setOverdueOnly(true);
    }
  }, [searchParams]);

  const openCreate = () => {
    setEditingTask(null);
    setForm(EMPTY_FORM());
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (task: TaskRecord) => {
    setEditingTask(task);
    setForm({
      title: task.title,
      description: task.description || '',
      assignedEmployeeId: task.assignedEmployeeId || '',
      customerId: task.customerId || '',
      leadId: task.leadId || '',
      dealId: task.dealId || '',
      priority: task.priority,
      dueDate: toInputDate(task.dueDate),
      reminderAt: toDateTimeLocal(task.reminderAt),
      status: task.effectiveStatus,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setFormError('Task title is required');
      return;
    }
    if (!form.dueDate) {
      setFormError('Due date is required');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        ...form,
        dueDate: new Date(`${form.dueDate}T17:00:00`).toISOString(),
        reminderAt: form.reminderAt ? new Date(form.reminderAt).toISOString() : null,
        assignedEmployeeId: form.assignedEmployeeId || null,
        customerId: form.customerId || null,
        leadId: form.leadId || null,
        dealId: form.dealId || null,
      };

      const url = editingTask ? `/api/tasks/${editingTask.id}` : '/api/tasks';
      const method = editingTask ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save task');

      toast({
        title: editingTask ? 'Task updated' : 'Task created',
        description: `"${form.title}" has been saved.`,
        type: 'success',
      });
      setModalOpen(false);
      fetchTasks();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save task');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleComplete = async (task: TaskRecord) => {
    setTogglingId(task.id);
    const nextStatus = task.effectiveStatus === 'COMPLETED' ? 'PENDING' : 'COMPLETED';
    try {
      const res = await fetch(`/api/tasks/${task.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!res.ok) throw new Error('Could not update task status');
      toast({
        title: nextStatus === 'COMPLETED' ? 'Task completed' : 'Task reopened',
        description: task.title,
        type: 'success',
      });
      fetchTasks();
    } catch (err) {
      toast({
        title: 'Action failed',
        description: err instanceof Error ? err.message : 'Unable to update task',
        type: 'error',
      });
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/tasks/${deleteTarget.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete task');
      toast({
        title: 'Task deleted',
        description: `"${deleteTarget.title}" was removed.`,
        type: 'info',
      });
      setDeleteTarget(null);
      fetchTasks();
    } catch (err) {
      toast({
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Could not delete task',
        type: 'error',
      });
    } finally {
      setDeleting(false);
    }
  };

  const hasFilters = Boolean(q || employeeFilter || priorityFilter || statusFilter || overdueOnly);

  const clearFilters = () => {
    setQ('');
    setEmployeeFilter('');
    setPriorityFilter('');
    setStatusFilter('');
    setOverdueOnly(false);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tasks & Follow-ups"
        description="Coordinate follow-up calls, client deliverables, reminders, and team execution."
        badge={<Badge tone="blue">{summary.total} Total</Badge>}
        actions={
          <>
            <Link href="/calendar">
              <Button variant="outline">
                <Calendar className="h-4 w-4" aria-hidden="true" />
                Calendar View
              </Button>
            </Link>
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              New Task
            </Button>
          </>
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-secondary">Pending & In Progress</span>
            <Clock className="h-4 w-4 text-brand" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-ink">
            {summary.pending + summary.inProgress}
          </p>
          <p className="mt-0.5 text-xs text-ink-secondary">
            {summary.pending} pending • {summary.inProgress} active
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-secondary">Completed Tasks</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-ink">{summary.completed}</p>
          <p className="mt-0.5 text-xs text-ink-secondary">
            {summary.total > 0 ? Math.round((summary.completed / summary.total) * 100) : 0}% completion rate
          </p>
        </Card>

        <button
          type="button"
          onClick={() => {
            setOverdueOnly((prev) => !prev);
            setStatusFilter('');
          }}
          className="text-left"
        >
          <Card
            className={cn(
              'h-full p-4 transition-colors',
              overdueOnly
                ? 'border-red-400 bg-red-50/40 ring-1 ring-red-300'
                : 'hover:border-red-300'
            )}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-ink-secondary">Overdue Tasks</span>
              <AlertTriangle className="h-4 w-4 text-red-600" aria-hidden="true" />
            </div>
            <p className="mt-2 text-2xl font-bold tabular-nums text-red-600">{summary.overdue}</p>
            <p className="mt-0.5 text-xs text-ink-secondary">
              {overdueOnly ? 'Showing overdue only (click to clear)' : 'Click to filter overdue'}
            </p>
          </Card>
        </button>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-secondary">Total Scheduled</span>
            <CheckSquare className="h-4 w-4 text-navy" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-ink">{summary.total}</p>
          <p className="mt-0.5 text-xs text-ink-secondary">Synced with Calendar module</p>
        </Card>
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search tasks, customers, leads, or deals..."
              className="pl-9"
              aria-label="Search tasks"
            />
          </div>

          <Select
            value={employeeFilter}
            onChange={(e) => setEmployeeFilter(e.target.value)}
            aria-label="Filter by employee"
          >
            <option value="">All Employees</option>
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.label}
              </option>
            ))}
          </Select>

          <Select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            aria-label="Filter by priority"
          >
            <option value="">All Priorities</option>
            {PRIORITIES.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </Select>

          <Select
            value={overdueOnly ? 'OVERDUE' : statusFilter}
            onChange={(e) => {
              const val = e.target.value;
              setOverdueOnly(val === 'OVERDUE');
              setStatusFilter(val === 'OVERDUE' ? '' : val);
            }}
            aria-label="Filter by status"
          >
            <option value="">All Statuses</option>
            {TASK_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </Select>
        </div>

        {hasFilters && (
          <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-xs">
            <span className="text-ink-secondary">
              Showing <strong className="text-ink">{tasks.length}</strong> filtered task(s)
            </span>
            <Button size="sm" variant="ghost" onClick={clearFilters}>
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Reset filters
            </Button>
          </div>
        )}
      </Card>

      {error && <ErrorBanner message={error} onRetry={fetchTasks} />}

      {/* Task List Table */}
      <Card className="overflow-hidden">
        {loading ? (
          <TableSkeleton rows={6} />
        ) : tasks.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={CheckSquare}
              title={hasFilters ? 'No tasks match your filters' : 'No tasks scheduled yet'}
              description={
                hasFilters
                  ? 'Try clearing filters or broadening your search terms.'
                  : 'Create your first follow-up task and link it to a customer, lead, or deal.'
              }
              action={
                hasFilters ? (
                  <Button variant="outline" onClick={clearFilters}>
                    Clear Filters
                  </Button>
                ) : (
                  <Button onClick={openCreate}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Create First Task
                  </Button>
                )
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead className="border-b border-line bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-ink-secondary">
                <tr>
                  <th className="w-10 px-4 py-3 text-center">Done</th>
                  <th className="px-4 py-3">Task & Details</th>
                  <th className="px-4 py-3">Related Record</th>
                  <th className="px-4 py-3">Assignee</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Due & Reminder</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {tasks.map((task) => {
                  const isDone = task.effectiveStatus === 'COMPLETED';
                  const isOverdue = task.effectiveStatus === 'OVERDUE';
                  return (
                    <tr
                      key={task.id}
                      className={cn(
                        'transition-colors hover:bg-slate-50/80',
                        isDone && 'bg-slate-50/40'
                      )}
                    >
                      <td className="px-4 py-3.5 text-center">
                        <button
                          type="button"
                          disabled={togglingId === task.id}
                          onClick={() => handleToggleComplete(task)}
                          aria-label={isDone ? 'Mark as pending' : 'Mark as completed'}
                          className="inline-flex items-center justify-center rounded-full p-1 text-slate-400 transition-colors hover:text-brand disabled:opacity-50"
                        >
                          {isDone ? (
                            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                          ) : (
                            <Circle className="h-5 w-5" />
                          )}
                        </button>
                      </td>
                      <td className="px-4 py-3.5">
                        <p
                          className={cn(
                            'font-semibold text-ink',
                            isDone && 'text-ink-secondary line-through'
                          )}
                        >
                          {task.title}
                        </p>
                        {task.description && (
                          <p className="mt-0.5 line-clamp-1 max-w-md text-xs text-ink-secondary">
                            {task.description}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap gap-1.5">
                          {task.customer && (
                            <Link
                              href={`/customers/${task.customer.id}`}
                              className="inline-flex items-center rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700 hover:bg-blue-100"
                            >
                              Customer: {task.customer.companyName || task.customer.fullName}
                            </Link>
                          )}
                          {task.lead && (
                            <Link
                              href="/leads"
                              className="inline-flex items-center rounded-md border border-violet-200 bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-700 hover:bg-violet-100"
                            >
                              Lead: {task.lead.fullName}
                            </Link>
                          )}
                          {task.deal && (
                            <Link
                              href="/deals"
                              className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-200"
                            >
                              Deal: {task.deal.title}
                            </Link>
                          )}
                          {!task.customer && !task.lead && !task.deal && (
                            <span className="text-xs text-ink-secondary">General</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs font-medium text-ink">
                        {task.assignedEmployee ? task.assignedEmployee.fullName : 'Unassigned'}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={task.priority} />
                      </td>
                      <td className="px-4 py-3.5">
                        <div
                          className={cn(
                            'text-xs font-medium tabular-nums',
                            isOverdue ? 'font-semibold text-red-600' : 'text-ink'
                          )}
                        >
                          {formatDate(task.dueDate)}
                        </div>
                        {task.reminderAt && (
                          <div className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-ink-secondary">
                            <Bell className="h-3 w-3 text-amber-500" aria-hidden="true" />
                            {formatDateTime(task.reminderAt)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={task.effectiveStatus} />
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label="Edit task"
                            onClick={() => openEdit(task)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label="Delete task"
                            onClick={() => setDeleteTarget(task)}
                          >
                            <Trash2 className="h-4 w-4 text-red-600" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingTask ? 'Edit Task' : 'Create New Task'}
        description="Assign follow-ups, set priority and reminders, and link to CRM entities."
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && <ErrorBanner message={formError} />}

          <Field label="Task Title" required>
            <Input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g., Send revised cloud infrastructure proposal to Systems Corp"
              required
            />
          </Field>

          <Field label="Description">
            <Textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Action items, call notes, or deliverables..."
              rows={3}
            />
          </Field>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Assigned Employee">
              <Select
                value={form.assignedEmployeeId}
                onChange={(e) => setForm({ ...form, assignedEmployeeId: e.target.value })}
              >
                <option value="">Unassigned</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.label}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Priority" required>
              <Select
                value={form.priority}
                onChange={(e) =>
                  setForm({
                    ...form,
                    priority: e.target.value as TaskFormState['priority'],
                  })
                }
              >
                {PRIORITIES.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Due Date" required>
              <Input
                type="date"
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                required
              />
            </Field>

            <Field label="Reminder (Optional)">
              <Input
                type="datetime-local"
                value={form.reminderAt}
                onChange={(e) => setForm({ ...form, reminderAt: e.target.value })}
              />
            </Field>

            <Field label="Status">
              <Select
                value={form.status}
                onChange={(e) =>
                  setForm({
                    ...form,
                    status: e.target.value as TaskFormState['status'],
                  })
                }
              >
                {TASK_STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Related Customer">
              <Select
                value={form.customerId}
                onChange={(e) => setForm({ ...form, customerId: e.target.value })}
              >
                <option value="">None</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Related Lead">
              <Select
                value={form.leadId}
                onChange={(e) => setForm({ ...form, leadId: e.target.value })}
              >
                <option value="">None</option>
                {leads.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Related Deal">
              <Select
                value={form.dealId}
                onChange={(e) => setForm({ ...form, dealId: e.target.value })}
              >
                <option value="">None</option>
                {deals.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editingTask ? 'Save Changes' : 'Create Task'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Task"
        description={`Are you sure you want to permanently delete "${deleteTarget?.title}"? This action cannot be undone.`}
      />
    </div>
  );
}

export default function TasksPage() {
  return (
    <React.Suspense fallback={<TableSkeleton rows={6} />}>
      <TasksPageInner />
    </React.Suspense>
  );
}
