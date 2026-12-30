'use client';

import * as React from 'react';
import {
  Activity as ActivityIcon,
  Edit2,
  Plus,
  Power,
  Search,
  Trash2,
  UserCog,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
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
import { formatCurrency, formatDate, formatDateTime, getInitials, toInputDate } from '@/lib/format';

interface EmployeeRow {
  id: string;
  employeeCode: string;
  fullName: string;
  email: string;
  phone?: string | null;
  department: string;
  position: string;
  roleLabel: string;
  joiningDate: string;
  status: 'ACTIVE' | 'INACTIVE';
  notes?: string | null;
  metrics: {
    customersCount: number;
    leadsCount: number;
    convertedLeadsCount: number;
    dealsCount: number;
    wonDealsCount: number;
    wonRevenue: number;
    activePipeline: number;
    tasksCount: number;
    completedTasksCount: number;
  };
}

interface EmployeeActivityDetail {
  id: string;
  action: string;
  entityType: string;
  entityLabel?: string | null;
  details?: string | null;
  createdAt: string;
}

const DEPARTMENTS = [
  'Enterprise Sales',
  'Commercial Sales',
  'Customer Success',
  'Finance & Billing',
  'Engineering',
  'Operations',
  'Executive',
];

const ROLE_LABELS = [
  'Director',
  'Sales Manager',
  'Sales Representative',
  'Account Manager',
  'Admin',
  'Employee',
];

const EMPTY_FORM = {
  fullName: '',
  email: '',
  phone: '',
  department: 'Enterprise Sales',
  position: '',
  roleLabel: 'Sales Representative',
  joiningDate: toInputDate(new Date()),
  status: 'ACTIVE' as 'ACTIVE' | 'INACTIVE',
  notes: '',
};

export default function EmployeesPage() {
  const { toast } = useToast();
  const [employees, setEmployees] = React.useState<EmployeeRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [search, setSearch] = React.useState('');
  const [departmentFilter, setDepartmentFilter] = React.useState('ALL');
  const [statusFilter, setStatusFilter] = React.useState('ALL');

  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<EmployeeRow | null>(null);
  const [form, setForm] = React.useState(EMPTY_FORM);
  const [saving, setSaving] = React.useState(false);

  const [deleteTarget, setDeleteTarget] = React.useState<EmployeeRow | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const [activityEmp, setActivityEmp] = React.useState<EmployeeRow | null>(null);
  const [activities, setActivities] = React.useState<EmployeeActivityDetail[]>([]);
  const [activityLoading, setActivityLoading] = React.useState(false);

  const fetchEmployees = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('q', search.trim());
      if (departmentFilter !== 'ALL') params.set('department', departmentFilter);
      if (statusFilter !== 'ALL') params.set('status', statusFilter);

      const res = await fetch(`/api/employees?${params.toString()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error('Failed to load employees');
      const json = await res.json();
      setEmployees(json.employees ?? []);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [search, departmentFilter, statusFilter]);

  React.useEffect(() => {
    const t = setTimeout(() => void fetchEmployees(), 150);
    return () => clearTimeout(t);
  }, [fetchEmployees]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (emp: EmployeeRow) => {
    setEditing(emp);
    setForm({
      fullName: emp.fullName,
      email: emp.email,
      phone: emp.phone || '',
      department: emp.department,
      position: emp.position,
      roleLabel: emp.roleLabel,
      joiningDate: toInputDate(emp.joiningDate),
      status: emp.status,
      notes: emp.notes || '',
    });
    setModalOpen(true);
  };

  const openActivity = async (emp: EmployeeRow) => {
    setActivityEmp(emp);
    setActivityLoading(true);
    setActivities([]);
    try {
      const res = await fetch(`/api/employees/${emp.id}`, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        setActivities(json.employee?.activities ?? []);
      }
    } finally {
      setActivityLoading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editing ? `/api/employees/${editing.id}` : '/api/employees';
      const method = editing ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: 'Could not save employee', description: json.error, type: 'error' });
        return;
      }
      toast({
        title: editing ? 'Employee updated' : 'Employee added',
        description: `${form.fullName} saved to team roster.`,
        type: 'success',
      });
      setModalOpen(false);
      await fetchEmployees();
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (emp: EmployeeRow) => {
    const nextStatus = emp.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    const res = await fetch(`/api/employees/${emp.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      toast({
        title: nextStatus === 'ACTIVE' ? 'Employee reactivated' : 'Employee deactivated',
        description: `${emp.fullName} is now ${nextStatus.toLowerCase()}.`,
        type: 'info',
      });
      await fetchEmployees();
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/employees/${deleteTarget.id}`, { method: 'DELETE' });
      if (res.ok) {
        toast({ title: 'Employee archived', description: deleteTarget.fullName, type: 'success' });
        setDeleteTarget(null);
        await fetchEmployees();
      }
    } finally {
      setDeleting(false);
    }
  };

  const activeCount = employees.filter((e) => e.status === 'ACTIVE').length;
  const totalWonRevenue = employees.reduce((s, e) => s + e.metrics.wonRevenue, 0);
  const totalPipeline = employees.reduce((s, e) => s + e.metrics.activePipeline, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Employees & Team Roster"
        description="Manage CRM business personnel, department assignments, sales rep ownership, and individual revenue performance (no login accounts required)."
        badge={<Badge tone="blue">{employees.length} Team Members</Badge>}
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Employee
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <div className="text-xs font-medium text-ink-secondary">Total Employees</div>
            <div className="mt-1 font-mono text-2xl font-bold text-ink tabular-nums">
              {employees.length}
            </div>
            <div className="mt-1 text-xs text-ink-secondary">{activeCount} active personnel</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs font-medium text-ink-secondary">Closed Won Revenue</div>
            <div className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
              {formatCurrency(totalWonRevenue)}
            </div>
            <div className="mt-1 text-xs text-ink-secondary">Attributed across team</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs font-medium text-ink-secondary">Active Open Pipeline</div>
            <div className="mt-1 font-mono text-2xl font-bold text-brand tabular-nums">
              {formatCurrency(totalPipeline)}
            </div>
            <div className="mt-1 text-xs text-ink-secondary">Assigned open opportunities</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs font-medium text-ink-secondary">Leads Managed</div>
            <div className="mt-1 font-mono text-2xl font-bold text-ink tabular-nums">
              {employees.reduce((s, e) => s + e.metrics.leadsCount, 0)}
            </div>
            <div className="mt-1 text-xs text-ink-secondary">Active & converted prospects</div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-12">
          <div className="relative sm:col-span-6">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, ID, email, position, or department..."
              className="pl-9"
            />
          </div>
          <div className="sm:col-span-3">
            <Select value={departmentFilter} onChange={(e) => setDepartmentFilter(e.target.value)}>
              <option value="ALL">All Departments</option>
              {DEPARTMENTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </Select>
          </div>
          <div className="sm:col-span-3">
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </Select>
          </div>
        </CardContent>
      </Card>

      {error && <ErrorBanner message={error} onRetry={fetchEmployees} />}

      <Card className="overflow-hidden">
        {loading ? (
          <TableSkeleton />
        ) : employees.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={UserCog}
              title="No employees found"
              description="Add employees so you can assign customers, leads, pipeline deals, and follow-up tasks."
              action={
                <Button onClick={openCreate}>
                  <Plus className="h-4 w-4" />
                  Add First Employee
                </Button>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-canvas text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Department &amp; Role</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3 text-right">Leads / Cust.</th>
                  <th className="px-4 py-3 text-right">Won Revenue</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {employees.map((emp) => (
                  <tr key={emp.id} className="transition-colors hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-navy font-mono text-xs font-bold text-white">
                          {getInitials(emp.fullName)}
                        </div>
                        <div>
                          <div className="font-semibold text-ink">{emp.fullName}</div>
                          <div className="font-mono text-[11px] text-ink-secondary">
                            {emp.employeeCode} • Joined {formatDate(emp.joiningDate)}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-medium text-ink">{emp.position}</div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-secondary">
                        <span>{emp.department}</span>
                        <span>•</span>
                        <Badge tone="blue">{emp.roleLabel}</Badge>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-ink-secondary">
                      <div className="text-ink">{emp.email}</div>
                      <div>{emp.phone || '—'}</div>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums">
                      <div className="font-semibold text-ink">
                        {emp.metrics.leadsCount} leads / {emp.metrics.customersCount} cust.
                      </div>
                      <div className="text-ink-secondary">
                        {emp.metrics.completedTasksCount}/{emp.metrics.tasksCount} tasks done
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs font-bold text-emerald-700 tabular-nums">
                      {formatCurrency(emp.metrics.wonRevenue)}
                      <div className="font-normal text-ink-secondary">
                        {emp.metrics.wonDealsCount} won / {emp.metrics.dealsCount} deals
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={emp.status} />
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          size="icon"
                          variant="ghost"
                          title="View activity"
                          aria-label={`View activity for ${emp.fullName}`}
                          onClick={() => void openActivity(emp)}
                        >
                          <ActivityIcon className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Edit employee"
                          aria-label={`Edit ${emp.fullName}`}
                          onClick={() => openEdit(emp)}
                        >
                          <Edit2 className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          title={emp.status === 'ACTIVE' ? 'Deactivate' : 'Reactivate'}
                          aria-label={`Toggle status for ${emp.fullName}`}
                          onClick={() => void handleToggleStatus(emp)}
                        >
                          <Power
                            className={`h-4 w-4 ${
                              emp.status === 'ACTIVE' ? 'text-amber-600' : 'text-emerald-600'
                            }`}
                          />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Archive employee"
                          aria-label={`Delete ${emp.fullName}`}
                          onClick={() => setDeleteTarget(emp)}
                        >
                          <Trash2 className="h-4 w-4 text-red-600" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Add / Edit Employee Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Employee — ${editing.employeeCode}` : 'Add Team Employee'}
        description="Operational team record used for assigning leads, deals, customers, and tasks."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full Name" required>
              <Input
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                placeholder="Ayesha Kamran"
              />
            </Field>
            <Field label="Business Email" required>
              <Input
                required
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="name@hypertechnologiespk.com"
              />
            </Field>
            <Field label="Phone">
              <Input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+92 300 0000000"
              />
            </Field>
            <Field label="Department" required>
              <Select
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Position / Title" required>
              <Input
                required
                value={form.position}
                onChange={(e) => setForm({ ...form, position: e.target.value })}
                placeholder="Senior Account Executive"
              />
            </Field>
            <Field label="Business Role Label" required>
              <Select
                value={form.roleLabel}
                onChange={(e) => setForm({ ...form, roleLabel: e.target.value })}
              >
                {ROLE_LABELS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Joining Date">
              <Input
                type="date"
                value={form.joiningDate}
                onChange={(e) => setForm({ ...form, joiningDate: e.target.value })}
              />
            </Field>
            <Field label="Account Status">
              <Select
                value={form.status}
                onChange={(e) =>
                  setForm({ ...form, status: e.target.value as 'ACTIVE' | 'INACTIVE' })
                }
              >
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </Select>
            </Field>
          </div>

          <Field label="Internal Notes">
            <Textarea
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Territory coverage, quota targets, or specialization..."
            />
          </Field>

          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Save Changes' : 'Add Employee'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Activity Modal */}
      <Modal
        open={Boolean(activityEmp)}
        onClose={() => setActivityEmp(null)}
        title={activityEmp ? `${activityEmp.fullName} — Recent Activity` : 'Employee Activity'}
        description={activityEmp ? `${activityEmp.position} • ${activityEmp.department}` : undefined}
      >
        {activityLoading ? (
          <TableSkeleton rows={4} />
        ) : activities.length === 0 ? (
          <p className="py-6 text-center text-xs text-ink-secondary">
            No recorded activities attributed to this employee yet.
          </p>
        ) : (
          <div className="divide-y divide-line">
            {activities.map((a) => (
              <div key={a.id} className="py-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink">
                    {a.action.replace(/_/g, ' ')} {a.entityLabel ? `— ${a.entityLabel}` : ''}
                  </span>
                  <span className="font-mono text-[10px] text-ink-secondary">
                    {formatDateTime(a.createdAt)}
                  </span>
                </div>
                {a.details && <p className="mt-1 text-xs text-ink-secondary">{a.details}</p>}
              </div>
            ))}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Archive Employee Record"
        description={`Archive ${deleteTarget?.fullName}? Their historical deals, invoices, and activity logs will remain intact.`}
      />
    </div>
  );
}
