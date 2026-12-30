'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Banknote,
  Bell,
  Briefcase,
  CalendarClock,
  Check,
  CheckCheck,
  ExternalLink,
  FileText,
  Megaphone,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  TableSkeleton,
  Textarea,
} from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { cn, formatDateTime } from '@/lib/format';

interface NotificationRecord {
  id: string;
  type: string;
  title: string;
  message: string;
  href: string | null;
  isRead: boolean;
  createdAt: string;
  recipient: { id: string; fullName: string } | null;
}

const NOTIFICATION_TYPES = [
  { value: 'ALL', label: 'All Notifications' },
  { value: 'LEAD_ASSIGNED', label: 'Lead Assignments' },
  { value: 'CUSTOMER_ASSIGNED', label: 'Customer Assignments' },
  { value: 'FOLLOW_UP', label: 'Upcoming Follow-ups' },
  { value: 'TASK_OVERDUE', label: 'Overdue Tasks' },
  { value: 'DEAL_UPDATE', label: 'Deal Updates' },
  { value: 'INVOICE_DUE', label: 'Invoice Due Dates' },
  { value: 'PAYMENT_RECEIVED', label: 'Payment Confirmations' },
  { value: 'ANNOUNCEMENT', label: 'Announcements' },
] as const;

function getTypeStyle(type: string): { icon: React.ElementType; color: string; label: string } {
  switch (type) {
    case 'LEAD_ASSIGNED':
      return { icon: UserPlus, color: 'bg-violet-50 text-violet-600 border-violet-200', label: 'Lead' };
    case 'CUSTOMER_ASSIGNED':
      return { icon: Users, color: 'bg-blue-50 text-brand border-blue-200', label: 'Customer' };
    case 'FOLLOW_UP':
      return { icon: CalendarClock, color: 'bg-sky-50 text-sky-600 border-sky-200', label: 'Follow-up' };
    case 'TASK_OVERDUE':
      return { icon: AlertTriangle, color: 'bg-red-50 text-red-600 border-red-200', label: 'Overdue Task' };
    case 'DEAL_UPDATE':
      return { icon: Briefcase, color: 'bg-indigo-50 text-indigo-600 border-indigo-200', label: 'Deal' };
    case 'INVOICE_DUE':
      return { icon: FileText, color: 'bg-amber-50 text-amber-600 border-amber-200', label: 'Invoice' };
    case 'PAYMENT_RECEIVED':
      return { icon: Banknote, color: 'bg-emerald-50 text-emerald-600 border-emerald-200', label: 'Payment' };
    default:
      return { icon: Megaphone, color: 'bg-slate-100 text-navy border-slate-200', label: 'Announcement' };
  }
}

export default function NotificationsPage() {
  const { toast } = useToast();
  const [items, setItems] = React.useState<NotificationRecord[]>([]);
  const [unreadCount, setUnreadCount] = React.useState(0);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [typeFilter, setTypeFilter] = React.useState('ALL');
  const [unreadOnly, setUnreadOnly] = React.useState(false);

  // Announcement modal
  const [announceOpen, setAnnounceOpen] = React.useState(false);
  const [annTitle, setAnnTitle] = React.useState('');
  const [annMessage, setAnnMessage] = React.useState('');
  const [annType, setAnnType] = React.useState('ANNOUNCEMENT');
  const [posting, setPosting] = React.useState(false);

  const fetchNotifications = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: '100' });
      if (typeFilter !== 'ALL') params.set('type', typeFilter);
      if (unreadOnly) params.set('unreadOnly', 'true');
      const res = await fetch(`/api/notifications?${params.toString()}`);
      if (!res.ok) throw new Error('Could not load notifications');
      const data = await res.json();
      setItems(data.notifications || []);
      setUnreadCount(data.unreadCount ?? 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load notifications');
    } finally {
      setLoading(false);
    }
  }, [typeFilter, unreadOnly]);

  React.useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  const handleMarkRead = async (id: string, isRead = true) => {
    try {
      const res = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, isRead }),
      });
      if (!res.ok) throw new Error('Update failed');
      fetchNotifications();
    } catch {
      toast({ title: 'Could not update notification', type: 'error' });
    }
  };

  const handleMarkAllRead = async () => {
    try {
      const res = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ markAll: true }),
      });
      if (!res.ok) throw new Error('Failed to mark all read');
      toast({ title: 'All notifications marked as read', type: 'success' });
      fetchNotifications();
    } catch {
      toast({ title: 'Action failed', type: 'error' });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/notifications?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Delete failed');
      toast({ title: 'Notification removed', type: 'info' });
      fetchNotifications();
    } catch {
      toast({ title: 'Could not delete notification', type: 'error' });
    }
  };

  const handlePostAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annMessage.trim()) return;
    setPosting(true);
    try {
      const res = await fetch('/api/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: annTitle.trim(),
          message: annMessage.trim(),
          type: annType,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to publish announcement');
      toast({
        title: 'Announcement published',
        description: annTitle.trim(),
        type: 'success',
      });
      setAnnTitle('');
      setAnnMessage('');
      setAnnounceOpen(false);
      fetchNotifications();
    } catch (err) {
      toast({
        title: 'Error',
        description: err instanceof Error ? err.message : 'Failed to post announcement',
        type: 'error',
      });
    } finally {
      setPosting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notification Center"
        description="Real-time alerts for lead assignments, follow-ups, deals, overdue tasks, payments, and announcements."
        badge={
          <Badge tone={unreadCount > 0 ? 'blue' : 'neutral'}>
            {unreadCount} Unread
          </Badge>
        }
        actions={
          <>
            {unreadCount > 0 && (
              <Button variant="outline" onClick={handleMarkAllRead}>
                <CheckCheck className="h-4 w-4" aria-hidden="true" />
                Mark All Read
              </Button>
            )}
            <Button onClick={() => setAnnounceOpen(true)}>
              <Megaphone className="h-4 w-4" aria-hidden="true" />
              Post Announcement
            </Button>
          </>
        }
      />

      {/* Filter Toolbar */}
      <Card className="p-4">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="w-56"
              aria-label="Filter notification category"
            >
              {NOTIFICATION_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </Select>

            <button
              type="button"
              onClick={() => setUnreadOnly((prev) => !prev)}
              className={cn(
                'h-9 rounded-lg border px-3 text-xs font-medium transition-colors',
                unreadOnly
                  ? 'border-brand bg-blue-50 text-brand'
                  : 'border-line bg-surface text-ink-secondary hover:bg-slate-50'
              )}
            >
              {unreadOnly ? 'Showing Unread Only' : 'Unread Only'}
            </button>
          </div>

          <span className="text-xs text-ink-secondary">
            Showing <strong className="text-ink">{items.length}</strong> notification(s)
          </span>
        </div>
      </Card>

      {error && <ErrorBanner message={error} onRetry={fetchNotifications} />}

      {/* Notification Feed */}
      <Card className="overflow-hidden">
        {loading ? (
          <TableSkeleton rows={5} />
        ) : items.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Bell}
              title={unreadOnly ? 'All caught up!' : 'No notifications found'}
              description={
                unreadOnly
                  ? 'You have zero unread notifications right now.'
                  : 'CRM alerts for leads, deals, invoices, tasks, and announcements will appear here.'
              }
              action={
                unreadOnly ? (
                  <Button variant="outline" onClick={() => setUnreadOnly(false)}>
                    View All Notifications
                  </Button>
                ) : (
                  <Button onClick={() => setAnnounceOpen(true)}>
                    <Megaphone className="h-4 w-4" />
                    Post Team Announcement
                  </Button>
                )
              }
            />
          </div>
        ) : (
          <div className="divide-y divide-line">
            {items.map((item) => {
              const style = getTypeStyle(item.type);
              const Icon = style.icon;
              return (
                <div
                  key={item.id}
                  className={cn(
                    'flex flex-col justify-between gap-4 px-5 py-4 transition-colors sm:flex-row sm:items-center',
                    !item.isRead ? 'bg-blue-50/35 hover:bg-blue-50/60' : 'hover:bg-slate-50/70'
                  )}
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={cn(
                        'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border',
                        style.color
                      )}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {!item.isRead && (
                          <span
                            className="h-2 w-2 rounded-full bg-brand"
                            aria-label="Unread indicator"
                          />
                        )}
                        <p className="text-sm font-semibold text-ink">{item.title}</p>
                        <Badge tone="neutral">{style.label}</Badge>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                        {item.message}
                      </p>
                      <p className="mt-1.5 text-[11px] text-slate-400">
                        {formatDateTime(item.createdAt)}
                        {item.recipient ? ` • For ${item.recipient.fullName}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5 self-end sm:self-center">
                    {item.href && item.href !== '/notifications' && (
                      <Link href={item.href}>
                        <Button size="sm" variant="outline">
                          Open
                          <ExternalLink className="h-3 w-3" />
                        </Button>
                      </Link>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleMarkRead(item.id, !item.isRead)}
                      title={item.isRead ? 'Mark as unread' : 'Mark as read'}
                    >
                      <Check className="h-3.5 w-3.5" />
                      {item.isRead ? 'Unread' : 'Read'}
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label="Delete notification"
                      onClick={() => handleDelete(item.id)}
                    >
                      <Trash2 className="h-4 w-4 text-red-600" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Post Announcement Modal */}
      <Modal
        open={announceOpen}
        onClose={() => setAnnounceOpen(false)}
        title="Post Administrative Announcement"
        description="Broadcast an important operational update to the Hyper Technologies PK CRM workspace."
        size="md"
      >
        <form onSubmit={handlePostAnnouncement} className="space-y-4">
          <Field label="Category">
            <Select value={annType} onChange={(e) => setAnnType(e.target.value)}>
              <option value="ANNOUNCEMENT">Administrative Announcement</option>
              <option value="FOLLOW_UP">Follow-up Reminder</option>
              <option value="DEAL_UPDATE">Sales Pipeline Notice</option>
              <option value="INVOICE_DUE">Billing / Finance Notice</option>
            </Select>
          </Field>

          <Field label="Headline" required>
            <Input
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              placeholder="e.g., Q4 Enterprise Pricing & SLA Update"
              required
            />
          </Field>

          <Field label="Announcement Message" required>
            <Textarea
              value={annMessage}
              onChange={(e) => setAnnMessage(e.target.value)}
              placeholder="Share key instructions, deadlines, or company news..."
              rows={4}
              required
            />
          </Field>

          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <Button type="button" variant="outline" onClick={() => setAnnounceOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={posting}>
              Publish Announcement
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
