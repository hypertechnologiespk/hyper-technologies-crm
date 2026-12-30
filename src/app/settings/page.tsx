'use client';

import * as React from 'react';
import {
  Activity as ActivityIcon,
  Building2,
  Check,
  Palette,
  Save,
  Sliders,
  Upload,
  User,
} from 'lucide-react';
import { CRM_BRAND } from '@/config/navigation';
import { THEME_OPTIONS, useTheme } from '@/components/theme/theme-provider';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Field,
  Input,
  PageHeader,
  Select,
  TableSkeleton,
} from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { formatDateTime } from '@/lib/format';

interface CompanySettings {
  id: string;
  name: string;
  shortCode: string;
  logoUrl?: string | null;
  address?: string | null;
  city?: string | null;
  country?: string | null;
  phone?: string | null;
  email?: string | null;
  website?: string | null;
  currency: string;
  timezone: string;
  dateFormat: string;
  timeFormat: '12h' | '24h';
  notificationPrefs: string;
  profileName: string;
  profileEmail: string;
  profilePhone: string;
  profileAvatarUrl?: string | null;
}

interface ActivityRecord {
  id: string;
  action: string;
  entityType: string;
  entityLabel?: string | null;
  details?: string | null;
  createdAt: string;
  actor?: { fullName: string; position: string } | null;
}

type SettingsTab = 'company' | 'profile' | 'system' | 'activity';

export default function SettingsPage() {
  const { toast } = useToast();
  const { theme, setTheme } = useTheme();
  const [tab, setTab] = React.useState<SettingsTab>('company');
  const [settings, setSettings] = React.useState<CompanySettings | null>(null);
  const [notifPrefs, setNotifPrefs] = React.useState<Record<string, boolean>>({});
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);

  const [activities, setActivities] = React.useState<ActivityRecord[]>([]);
  const [activityFilter, setActivityFilter] = React.useState('ALL');
  const [activityLoading, setActivityLoading] = React.useState(false);

  const loadSettings = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/settings', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        setSettings(json.company);
        try {
          setNotifPrefs(JSON.parse(json.company.notificationPrefs || '{}'));
        } catch {
          setNotifPrefs({});
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const loadActivities = React.useCallback(async () => {
    setActivityLoading(true);
    try {
      const params = new URLSearchParams({ limit: '100' });
      if (activityFilter !== 'ALL') params.set('entityType', activityFilter);
      const res = await fetch(`/api/activities?${params.toString()}`, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        setActivities(json.activities ?? []);
      }
    } finally {
      setActivityLoading(false);
    }
  }, [activityFilter]);

  React.useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  React.useEffect(() => {
    if (tab === 'activity') void loadActivities();
  }, [tab, loadActivities]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...settings,
          notificationPrefs: JSON.stringify(notifPrefs),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: 'Save failed', description: json.error, type: 'error' });
        return;
      }
      setSettings(json.company);
      window.dispatchEvent(new Event('crm:settings-updated'));
      toast({
        title: 'Settings saved',
        description: 'Workspace configuration has been persisted.',
        type: 'success',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleImageUpload = async (
    file: File | undefined,
    field: 'logoUrl' | 'profileAvatarUrl'
  ) => {
    if (!file || !settings) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('entityType', 'COMPANY');
      fd.append('entityId', settings.id);
      const res = await fetch('/api/uploads', { method: 'POST', body: fd });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: 'Upload failed', description: json.error, type: 'error' });
        return;
      }
      setSettings({ ...settings, [field]: json.url });
      toast({ title: 'Image uploaded', description: 'Click Save to persist.', type: 'success' });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings & Workspace Configuration"
        description="Configure Hyper Technologies PK company branding, workspace operator details, currency/date standards, notification rules, and business activity logs."
        badge={<Badge tone="navy">{CRM_BRAND.credit}</Badge>}
      />

      {/* Tab Navigation */}
      <div className="flex flex-wrap gap-2 rounded-xl border border-line bg-surface p-1.5 shadow-card">
        {[
          { key: 'company' as const, label: 'Company Settings', icon: Building2 },
          { key: 'profile' as const, label: 'Workspace Profile', icon: User },
          { key: 'system' as const, label: 'System & Notifications', icon: Sliders },
          { key: 'activity' as const, label: 'Activity Audit Log', icon: ActivityIcon },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-brand text-white shadow-sm'
                  : 'text-ink-secondary hover:bg-surface-muted hover:text-ink'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {item.label}
            </button>
          );
        })}
      </div>

      {loading || !settings ? (
        <Card>
          <TableSkeleton rows={5} />
        </Card>
      ) : tab === 'activity' ? (
        <Card>
          <CardHeader className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <CardTitle>Business Activity Audit Log</CardTitle>
              <CardDescription>
                Real-time chronological audit trail across customers, leads, deals, tasks, invoices, payments, and employees.
              </CardDescription>
            </div>
            <Select
              className="w-48"
              value={activityFilter}
              onChange={(e) => setActivityFilter(e.target.value)}
            >
              <option value="ALL">All Entities</option>
              <option value="CUSTOMER">Customers</option>
              <option value="LEAD">Leads</option>
              <option value="DEAL">Deals</option>
              <option value="TASK">Tasks</option>
              <option value="INVOICE">Invoices &amp; Payments</option>
              <option value="EMPLOYEE">Employees</option>
              <option value="PRODUCT">Products</option>
              <option value="COMPANY">Settings</option>
            </Select>
          </CardHeader>
          <CardContent className="p-0">
            {activityLoading ? (
              <TableSkeleton rows={6} />
            ) : activities.length === 0 ? (
              <div className="p-8 text-center text-xs text-ink-secondary">
                No activities recorded for this filter.
              </div>
            ) : (
              <div className="divide-y divide-line">
                {activities.map((a) => (
                  <div
                    key={a.id}
                    className="flex flex-col justify-between gap-2 px-5 py-3.5 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone="blue">{a.entityType}</Badge>
                        <span className="text-xs font-bold text-ink">
                          {a.action.replace(/_/g, ' ')}
                        </span>
                        {a.entityLabel && (
                          <span className="text-xs font-medium text-ink-secondary">
                            — {a.entityLabel}
                          </span>
                        )}
                      </div>
                      {a.details && (
                        <p className="mt-1 text-xs text-ink-secondary">{a.details}</p>
                      )}
                    </div>
                    <div className="shrink-0 text-right font-mono text-[11px] text-ink-secondary">
                      <div>{a.actor?.fullName || 'CRM Workspace'}</div>
                      <div>{formatDateTime(a.createdAt)}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <form onSubmit={handleSave} className="space-y-6">
          {tab === 'company' && (
            <Card>
              <CardHeader>
                <CardTitle>Company Information &amp; Branding</CardTitle>
                <CardDescription>
                  Appears across the navigation shell, downloadable PDF invoices, and printed reports.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="flex flex-wrap items-center gap-4 rounded-xl border border-line bg-canvas p-4">
                  <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-xl bg-navy font-mono text-lg font-bold text-white">
                    {settings.logoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={settings.logoUrl}
                        alt={settings.name}
                        className="h-full w-full bg-white object-contain p-1"
                      />
                    ) : (
                      settings.shortCode || 'HT'
                    )}
                  </div>
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-ink">Company Logo</div>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-slate-50">
                      <Upload className="h-3.5 w-3.5 text-brand" />
                      <span>{uploading ? 'Uploading...' : 'Upload Logo (PNG/JPG/SVG)'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                        className="sr-only"
                        onChange={(e) => void handleImageUpload(e.target.files?.[0], 'logoUrl')}
                      />
                    </label>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Company Name" required>
                    <Input
                      required
                      value={settings.name}
                      onChange={(e) => setSettings({ ...settings, name: e.target.value })}
                    />
                  </Field>
                  <Field label="Brand Short Code">
                    <Input
                      maxLength={4}
                      value={settings.shortCode}
                      onChange={(e) =>
                        setSettings({ ...settings, shortCode: e.target.value.toUpperCase() })
                      }
                    />
                  </Field>
                  <Field label="Business Email">
                    <Input
                      type="email"
                      value={settings.email || ''}
                      onChange={(e) => setSettings({ ...settings, email: e.target.value })}
                    />
                  </Field>
                  <Field label="Phone Number">
                    <Input
                      value={settings.phone || ''}
                      onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
                    />
                  </Field>
                  <Field label="Website">
                    <Input
                      value={settings.website || ''}
                      onChange={(e) => setSettings({ ...settings, website: e.target.value })}
                    />
                  </Field>
                  <Field label="City">
                    <Input
                      value={settings.city || ''}
                      onChange={(e) => setSettings({ ...settings, city: e.target.value })}
                    />
                  </Field>
                  <Field label="Country">
                    <Input
                      value={settings.country || ''}
                      onChange={(e) => setSettings({ ...settings, country: e.target.value })}
                    />
                  </Field>
                  <Field label="Street Address">
                    <Input
                      value={settings.address || ''}
                      onChange={(e) => setSettings({ ...settings, address: e.target.value })}
                    />
                  </Field>
                </div>
              </CardContent>
            </Card>
          )}

          {tab === 'profile' && (
            <Card>
              <CardHeader>
                <CardTitle>Workspace Operator Profile</CardTitle>
                <CardDescription>
                  Contact profile displayed on workspace summaries and outgoing records. (Direct access workspace — no login password required.)
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Operator Name" required>
                    <Input
                      required
                      value={settings.profileName}
                      onChange={(e) => setSettings({ ...settings, profileName: e.target.value })}
                    />
                  </Field>
                  <Field label="Email Address">
                    <Input
                      type="email"
                      value={settings.profileEmail}
                      onChange={(e) => setSettings({ ...settings, profileEmail: e.target.value })}
                    />
                  </Field>
                  <Field label="Phone">
                    <Input
                      value={settings.profilePhone}
                      onChange={(e) => setSettings({ ...settings, profilePhone: e.target.value })}
                    />
                  </Field>
                </div>
              </CardContent>
            </Card>
          )}

          {tab === 'system' && (
            <div className="space-y-6">
              {/* Theme & Appearance Card */}
              <Card>
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <Palette className="h-4 w-4 text-brand" aria-hidden="true" />
                    <CardTitle>Appearance &amp; Theme Mode</CardTitle>
                  </div>
                  <CardDescription>
                    Switch instantaneously between Corporate Light, Midnight Dark, and Dark Emerald (Green). Preference persists automatically.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid gap-4 sm:grid-cols-3">
                    {THEME_OPTIONS.map((opt) => {
                      const active = theme === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setTheme(opt.id);
                            toast({
                              title: `${opt.label} activated`,
                              description: opt.description,
                              type: 'success',
                            });
                          }}
                          className={`group flex flex-col rounded-xl border p-4 text-left transition-all ${
                            active
                              ? 'border-brand bg-brand-soft/40 ring-2 ring-brand/30'
                              : 'border-line bg-canvas hover:border-brand/50'
                          }`}
                        >
                          {/* Mini Theme Swatch Preview */}
                          <div
                            className="mb-3 flex h-16 w-full overflow-hidden rounded-lg border"
                            style={{
                              backgroundColor: opt.swatches.bg,
                              borderColor: active ? opt.swatches.accent : 'rgba(148,163,184,0.25)',
                            }}
                          >
                            <div
                              className="w-1/4 p-1.5"
                              style={{ backgroundColor: opt.id === 'light' ? '#101827' : opt.swatches.bg }}
                            >
                              <div
                                className="h-2 w-full rounded-sm"
                                style={{ backgroundColor: opt.swatches.accent }}
                              />
                              <div className="mt-1.5 h-1.5 w-3/4 rounded-sm bg-white/25" />
                              <div className="mt-1 h-1.5 w-2/3 rounded-sm bg-white/15" />
                            </div>
                            <div className="flex flex-1 flex-col justify-between p-2">
                              <div className="flex items-center justify-between">
                                <div
                                  className="h-2 w-12 rounded-sm opacity-80"
                                  style={{ backgroundColor: opt.swatches.text }}
                                />
                                <div
                                  className="h-2.5 w-2.5 rounded-full"
                                  style={{ backgroundColor: opt.swatches.accent }}
                                />
                              </div>
                              <div className="grid grid-cols-3 gap-1">
                                <div
                                  className="h-5 rounded-sm"
                                  style={{ backgroundColor: opt.swatches.surface }}
                                />
                                <div
                                  className="h-5 rounded-sm"
                                  style={{ backgroundColor: opt.swatches.surface }}
                                />
                                <div
                                  className="h-5 rounded-sm"
                                  style={{ backgroundColor: opt.swatches.surface }}
                                />
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-ink">{opt.label}</span>
                            {active && (
                              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-brand text-white">
                                <Check className="h-3 w-3" aria-hidden="true" />
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-[11px] leading-relaxed text-ink-secondary">
                            {opt.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>System Standards &amp; Notification Preferences</CardTitle>
                <CardDescription>
                  Default billing currency (PKR), regional timezone, date/time formats, and automated alert preferences.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Field label="Default Currency">
                    <Select
                      value={settings.currency}
                      onChange={(e) => setSettings({ ...settings, currency: e.target.value })}
                    >
                      {CRM_BRAND.supportedCurrencies.map((cur) => (
                        <option key={cur} value={cur}>
                          {cur}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Time Zone">
                    <Select
                      value={settings.timezone}
                      onChange={(e) => setSettings({ ...settings, timezone: e.target.value })}
                    >
                      <option value="Asia/Karachi">Asia/Karachi (PKT)</option>
                      <option value="Asia/Dubai">Asia/Dubai (GST)</option>
                      <option value="Europe/London">Europe/London (GMT)</option>
                      <option value="America/New_York">America/New_York (EST)</option>
                      <option value="UTC">UTC</option>
                    </Select>
                  </Field>
                  <Field label="Date Format">
                    <Select
                      value={settings.dateFormat}
                      onChange={(e) => setSettings({ ...settings, dateFormat: e.target.value })}
                    >
                      <option value="DD MMM YYYY">DD MMM YYYY</option>
                      <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                      <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                    </Select>
                  </Field>
                  <Field label="Time Format">
                    <Select
                      value={settings.timeFormat}
                      onChange={(e) =>
                        setSettings({ ...settings, timeFormat: e.target.value as '12h' | '24h' })
                      }
                    >
                      <option value="12h">12-Hour (AM/PM)</option>
                      <option value="24h">24-Hour</option>
                    </Select>
                  </Field>
                </div>

                <div className="border-t border-line pt-5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-ink-secondary">
                    In-App Notification Triggers
                  </h4>
                  <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                    {[
                      { key: 'leadAssigned', label: 'New lead assignments' },
                      { key: 'customerAssigned', label: 'New customer assignments' },
                      { key: 'followUps', label: 'Upcoming lead follow-ups' },
                      { key: 'overdueTasks', label: 'Overdue task alerts' },
                      { key: 'dealUpdates', label: 'Deal & pipeline stage updates' },
                      { key: 'invoiceDue', label: 'Invoice due & overdue reminders' },
                      { key: 'paymentConfirmations', label: 'Payment receipt confirmations' },
                      { key: 'announcements', label: 'Administrative announcements' },
                    ].map((pref) => (
                      <label
                        key={pref.key}
                        className="flex cursor-pointer items-center justify-between rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-xs font-medium text-ink"
                      >
                        <span>{pref.label}</span>
                        <input
                          type="checkbox"
                          checked={notifPrefs[pref.key] !== false}
                          onChange={(e) =>
                            setNotifPrefs({ ...notifPrefs, [pref.key]: e.target.checked })
                          }
                          className="h-4 w-4 rounded border-slate-300 accent-brand"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
            </div>
          )}

          <div className="flex items-center justify-between rounded-xl border border-line bg-surface px-5 py-3.5 shadow-card">
            <span className="text-xs text-ink-secondary">
              {CRM_BRAND.appName} • <strong className="text-ink">{CRM_BRAND.credit}</strong>
            </span>
            <Button type="submit" loading={saving}>
              <Save className="h-4 w-4" aria-hidden="true" />
              Save Settings
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
