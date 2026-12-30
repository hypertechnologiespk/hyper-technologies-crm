'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BarChart3,
  Bell,
  Briefcase,
  Calendar,
  CheckCheck,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  FileText,
  Kanban,
  LayoutDashboard,
  Leaf,
  Loader2,
  Menu,
  Moon,
  Package,
  Plus,
  Search,
  Settings,
  Sparkles,
  Sun,
  UserCog,
  UserPlus,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import {
  CRM_BRAND,
  SIDEBAR_ITEMS,
  type SidebarIconKey,
  type SidebarNavItem,
} from '@/config/navigation';
import { cn, formatDateTime } from '@/lib/format';
import { Modal } from '@/components/ui/primitives';
import { useTheme, type ThemeMode } from '@/components/theme/theme-provider';
import { AiSummaryPanel } from '@/components/ai/ai-summary-panel';

const ICONS: Record<SidebarIconKey, LucideIcon> = {
  LayoutDashboard,
  Users,
  UserPlus,
  Kanban,
  Briefcase,
  CheckSquare,
  Calendar,
  UserCog,
  Package,
  FileText,
  BarChart3,
  Bell,
  Settings,
};

interface HeaderNotification {
  id: string;
  type: string;
  title: string;
  message: string;
  href?: string | null;
  isRead: boolean;
  createdAt: string;
}

interface SearchHit {
  id: string;
  type: string;
  title: string;
  subtitle: string;
  href: string;
}

export function CrmShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, setTheme, cycleTheme } = useTheme();
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);

  // Header live state
  const [companyName, setCompanyName] = React.useState<string>(CRM_BRAND.companyName);
  const [currency, setCurrency] = React.useState<string>(CRM_BRAND.defaultCurrency);
  const [unreadCount, setUnreadCount] = React.useState(0);
  const [notifOpen, setNotifOpen] = React.useState(false);
  const [notifications, setNotifications] = React.useState<HeaderNotification[]>([]);
  const [quickAddOpen, setQuickAddOpen] = React.useState(false);

  // Global search & AI Brief modal state
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [aiBriefOpen, setAiBriefOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [searchHits, setSearchHits] = React.useState<SearchHit[]>([]);
  const [searchLoading, setSearchLoading] = React.useState(false);

  const loadSettingsMeta = React.useCallback(async () => {
    try {
      const settingsRes = await fetch('/api/settings');
      if (settingsRes.ok) {
        const data = await settingsRes.json();
        if (data.company?.name) setCompanyName(data.company.name);
        if (data.company?.currency) setCurrency(data.company.currency);
      }
    } catch {
      // Non-fatal during initial boot
    }
  }, []);

  const loadHeaderMeta = React.useCallback(async () => {
    try {
      const notifRes = await fetch('/api/notifications?limit=8', { cache: 'no-store' });
      if (notifRes.ok) {
        const data = await notifRes.json();
        setNotifications(data.notifications ?? []);
        setUnreadCount(data.unreadCount ?? 0);
      }
    } catch {
      // Non-fatal during initial boot
    }
  }, []);

  React.useEffect(() => {
    void loadSettingsMeta();
    const onSettingsUpdated = () => void loadSettingsMeta();
    window.addEventListener('crm:settings-updated', onSettingsUpdated);
    return () => window.removeEventListener('crm:settings-updated', onSettingsUpdated);
  }, [loadSettingsMeta]);

  React.useEffect(() => {
    void loadHeaderMeta();
  }, [loadHeaderMeta, pathname]);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  React.useEffect(() => {
    if (!searchOpen) return;
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchHits([]);
      setSearchLoading(false);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearchLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, {
          signal: controller.signal,
          cache: 'no-store',
        });
        if (res.ok) {
          const json = await res.json();
          setSearchHits(json.results ?? []);
        }
      } catch {
        // ignore abort
      } finally {
        setSearchLoading(false);
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, searchOpen]);

  const groupedNav = React.useMemo(() => {
    const map: Record<string, SidebarNavItem[]> = {};
    for (const item of SIDEBAR_ITEMS) {
      if (!map[item.group]) map[item.group] = [];
      map[item.group].push(item);
    }
    return map;
  }, []);

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);

  const handleMarkAllRead = async () => {
    await fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ markAll: true }),
    }).catch(() => undefined);
    setUnreadCount(0);
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  const handleNotifClick = async (item: HeaderNotification) => {
    if (!item.isRead) {
      await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id }),
      }).catch(() => undefined);
      setUnreadCount((c) => Math.max(0, c - 1));
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n))
      );
    }
    setNotifOpen(false);
    if (item.href) router.push(item.href);
  };

  const renderSidebar = (isCompact: boolean) => (
    <div className="flex h-full flex-col bg-navy text-slate-200">
      {/* Brand Lockup */}
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-4">
        <Link
          href="/"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-3 overflow-hidden"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand font-mono text-sm font-bold text-white shadow-sm">
            {CRM_BRAND.shortCode}
          </div>
          {!isCompact && (
            <div className="min-w-0">
              <div className="truncate text-sm font-bold tracking-tight text-white">
                {companyName}
              </div>
              <div
                className="font-mono text-[10px] font-medium uppercase tracking-wider"
                style={{ color: 'var(--sidebar-accent-text)' }}
              >
                Enterprise CRM
              </div>
            </div>
          )}
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
          aria-label="Close sidebar"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* 13 Navigation Links */}
      <nav aria-label="CRM primary navigation" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {Object.entries(groupedNav).map(([group, items]) => (
          <div key={group} className="space-y-1">
            {!isCompact && (
              <div className="px-2.5 pb-1 font-mono text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                {group}
              </div>
            )}
            {items.map((item) => {
              const Icon = ICONS[item.icon];
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  title={isCompact ? item.label : undefined}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'group relative flex items-center gap-3 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors',
                    active
                      ? 'bg-brand text-white shadow-sm'
                      : 'text-slate-300 hover:bg-white/[0.07] hover:text-white',
                    isCompact && 'justify-center px-2'
                  )}
                >
                  <Icon
                    className={cn(
                      'h-4 w-4 shrink-0',
                      active ? 'text-white' : 'text-slate-400 group-hover:text-white'
                    )}
                    aria-hidden="true"
                  />
                  {!isCompact && <span className="flex-1 truncate">{item.label}</span>}
                  {!isCompact && item.href === '/notifications' && unreadCount > 0 && (
                    <span
                      className={cn(
                        'rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold',
                        active ? 'bg-white/20 text-white' : 'bg-brand text-white'
                      )}
                    >
                      {unreadCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Attribution, Mobile Theme Selector & Collapse Footer */}
      <div className="border-t border-white/10 p-3">
        {!isCompact && (
          <div className="mb-2.5 flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] p-1 lg:hidden">
            {(
              [
                { id: 'light', label: 'Light', icon: Sun },
                { id: 'dark', label: 'Dark', icon: Moon },
                { id: 'dark-green', label: 'Emerald', icon: Leaf },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = theme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTheme(opt.id)}
                  className={cn(
                    'flex flex-1 items-center justify-center gap-1 rounded-md py-1.5 text-[11px] font-semibold transition-colors',
                    active
                      ? 'bg-brand text-white shadow-sm'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  )}
                >
                  <Icon className="h-3 w-3" aria-hidden="true" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        )}
        {!isCompact && (
          <div className="mb-2.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-[11px] text-slate-300">
            <div className="font-semibold text-white">{CRM_BRAND.credit}</div>
            <div className="mt-0.5 font-mono text-[10px] text-slate-400">
              Direct Workspace • {currency}
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden w-full items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white lg:flex"
        >
          {collapsed ? (
            <ChevronRight className="h-4 w-4" />
          ) : (
            <>
              <ChevronLeft className="h-4 w-4" />
              <span>Collapse Menu</span>
            </>
          )}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen w-full bg-canvas text-ink">
      {/* Desktop Fixed Sidebar */}
      <aside
        className={cn(
          'no-print hidden shrink-0 border-r border-white/10 transition-all duration-200 lg:sticky lg:top-0 lg:block lg:h-screen',
          collapsed ? 'w-[72px]' : 'w-64'
        )}
      >
        {renderSidebar(collapsed)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-navy/60 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 flex w-72 max-w-[85vw] flex-col">
            {renderSidebar(false)}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Navigation Bar */}
        <header className="glass-header no-print sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-surface/80 text-ink hover:bg-surface-muted lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex h-9 min-w-0 flex-1 max-w-md items-center justify-between gap-2 overflow-hidden rounded-xl border border-line/80 bg-surface/65 px-3 text-xs text-ink-secondary backdrop-blur-md transition-colors hover:border-brand/40 hover:bg-surface"
            >
              <span className="flex min-w-0 flex-1 items-center gap-2">
                <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                <span className="truncate">
                  Search customers, leads, deals, invoices, or tasks...
                </span>
              </span>
              <kbd className="hidden shrink-0 rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500 sm:inline-block">
                Ctrl K
              </kbd>
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            {/* Global AI Executive Summary Button */}
            <button
              type="button"
              onClick={() => {
                setAiBriefOpen(true);
                setQuickAddOpen(false);
                setNotifOpen(false);
              }}
              aria-label="Open AI Conclusion Summary"
              title="AI Executive Conclusion & Summary"
              className="hidden h-9 items-center gap-1.5 rounded-xl border border-brand/30 bg-brand/10 px-3 text-xs font-semibold text-brand backdrop-blur-md transition-colors hover:bg-brand hover:text-white sm:inline-flex"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden xl:inline">AI Summary</span>
            </button>

            {/* Desktop 3-Theme Switcher (Light | Dark | Dark Emerald) */}
            <div
              role="group"
              aria-label="Theme mode switcher"
              className="hidden items-center gap-0.5 rounded-lg border border-line bg-canvas p-0.5 md:flex"
            >
              {(
                [
                  { id: 'light' as ThemeMode, label: 'Light theme', text: 'Light', icon: Sun },
                  { id: 'dark' as ThemeMode, label: 'Dark theme', text: 'Dark', icon: Moon },
                  {
                    id: 'dark-green' as ThemeMode,
                    label: 'Dark Emerald green theme',
                    text: 'Emerald',
                    icon: Leaf,
                  },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTheme(opt.id)}
                    aria-label={opt.label}
                    aria-pressed={active}
                    title={opt.label}
                    className={cn(
                      'inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-semibold transition-colors',
                      active
                        ? 'bg-brand text-white shadow-sm'
                        : 'text-ink-secondary hover:bg-surface hover:text-ink'
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden xl:inline">{opt.text}</span>
                  </button>
                );
              })}
            </div>

            {/* Mobile Compact Cycle Theme Button */}
            <button
              type="button"
              onClick={cycleTheme}
              aria-label={`Switch theme (current: ${theme})`}
              title="Switch theme: Light / Dark / Dark Emerald"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink md:hidden"
            >
              {theme === 'light' ? (
                <Sun className="h-4 w-4 text-amber-500" aria-hidden="true" />
              ) : theme === 'dark' ? (
                <Moon className="h-4 w-4 text-blue-400" aria-hidden="true" />
              ) : (
                <Leaf className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              )}
            </button>

            <span className="hidden rounded-lg border border-line bg-canvas px-2.5 py-1.5 font-mono text-[11px] font-semibold text-ink sm:inline-block">
              {currency}
            </span>

            {/* Quick Add Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setQuickAddOpen((v) => !v);
                  setNotifOpen(false);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand px-3 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-brand-hover"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Quick Add</span>
              </button>
              {quickAddOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setQuickAddOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="glass-popover absolute right-0 z-50 mt-2 w-52 overflow-hidden rounded-xl p-1.5">
                    {[
                      { label: 'New Customer', href: '/customers?new=1', icon: Users },
                      { label: 'New Lead', href: '/leads?new=1', icon: UserPlus },
                      { label: 'New Deal', href: '/pipeline?new=1', icon: Briefcase },
                      { label: 'New Task', href: '/tasks?new=1', icon: CheckSquare },
                      { label: 'New Invoice', href: '/invoices?new=1', icon: FileText },
                    ].map((action) => {
                      const Icon = action.icon;
                      return (
                        <Link
                          key={action.href}
                          href={action.href}
                          onClick={() => setQuickAddOpen(false)}
                          className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-ink transition-colors hover:bg-slate-100"
                        >
                          <Icon className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                          <span>{action.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            {/* Notification Bell Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setQuickAddOpen(false);
                  if (!notifOpen) void loadHeaderMeta();
                }}
                aria-label="Open notifications"
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface text-ink-secondary transition-colors hover:bg-slate-50 hover:text-ink"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-brand px-1 font-mono text-[10px] font-bold text-white">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setNotifOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="glass-popover absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-xl sm:w-96">
                    <div className="flex items-center justify-between border-b border-line px-4 py-3">
                      <span className="text-xs font-bold text-ink">
                        Notifications ({unreadCount} unread)
                      </span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={handleMarkAllRead}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand hover:underline"
                        >
                          <CheckCheck className="h-3.5 w-3.5" />
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-80 divide-y divide-line overflow-y-auto">
                      {notifications.length === 0 ? (
                        <div className="p-6 text-center text-xs text-ink-secondary">
                          No notifications yet.
                        </div>
                      ) : (
                        notifications.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => void handleNotifClick(n)}
                            className={cn(
                              'flex w-full items-start gap-2.5 px-4 py-3 text-left transition-colors hover:bg-slate-50',
                              !n.isRead && 'bg-blue-50/50'
                            )}
                          >
                            <span
                              className={cn(
                                'mt-1.5 h-2 w-2 shrink-0 rounded-full',
                                n.isRead ? 'bg-slate-200' : 'bg-brand'
                              )}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-xs font-semibold text-ink">
                                {n.title}
                              </div>
                              <p className="mt-0.5 line-clamp-2 text-[11px] text-ink-secondary">
                                {n.message}
                              </p>
                              <div className="mt-1 font-mono text-[10px] text-slate-400">
                                {formatDateTime(n.createdAt)}
                              </div>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                    <div className="border-t border-line bg-canvas px-4 py-2.5 text-center">
                      <Link
                        href="/notifications"
                        onClick={() => setNotifOpen(false)}
                        className="text-xs font-semibold text-brand hover:underline"
                      >
                        Open Notification Center →
                      </Link>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Page Main Content */}
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-[1440px] space-y-6">{children}</div>
        </main>

        {/* Persistent Brand Attribution Footer */}
        <footer className="no-print border-t border-line/80 bg-surface/65 px-4 py-3.5 text-xs text-ink-secondary backdrop-blur-md sm:px-6">
          <div className="mx-auto flex max-w-[1440px] flex-col items-start justify-between gap-2 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-navy font-mono text-[9px] font-bold text-white">
                {CRM_BRAND.shortCode}
              </span>
              <span className="font-semibold text-ink">{CRM_BRAND.appName}</span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px]">
              <span className="font-semibold text-ink">{CRM_BRAND.credit}</span>
              <span className="text-slate-300">•</span>
              <span className="font-mono text-ink-secondary">
                © {new Date().getFullYear()} {CRM_BRAND.companyName}
              </span>
            </div>
          </div>
        </footer>
      </div>

      {/* Global AI Executive Summary Modal */}
      <Modal
        open={aiBriefOpen}
        onClose={() => setAiBriefOpen(false)}
        title="AI Conclusion & Business Summary"
        description="Real-time executive insights, risks, and interactive Q&A across Hyper Technologies PK CRM."
        size="xl"
      >
        <AiSummaryPanel scope="dashboard" compact />
      </Modal>

      {/* Global Search Command Modal */}
      <Modal
        open={searchOpen}
        onClose={() => {
          setSearchOpen(false);
          setSearchQuery('');
          setSearchHits([]);
        }}
        title="Global CRM Search"
        description="Search customers, leads, deals, invoices, tasks, products, or employees."
      >
        <div className="space-y-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="search"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Type 2+ characters to search CRM records..."
              className="flex h-10 w-full rounded-lg border border-line bg-surface pl-9 pr-9 text-sm text-ink focus-visible:border-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/20"
            />
            {searchLoading && (
              <Loader2 className="absolute right-3 top-3 h-4 w-4 animate-spin text-slate-400" />
            )}
          </div>

          <div className="max-h-80 space-y-1.5 overflow-y-auto">
            {searchQuery.trim().length < 2 ? (
              <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-3">
                {SIDEBAR_ITEMS.slice(0, 9).map((item) => {
                  const Icon = ICONS[item.icon];
                  return (
                    <button
                      key={item.href}
                      type="button"
                      onClick={() => {
                        setSearchOpen(false);
                        router.push(item.href);
                      }}
                      className="flex items-center gap-2 rounded-lg border border-line bg-canvas px-3 py-2 text-left text-xs font-medium text-ink transition-colors hover:border-brand/40 hover:bg-blue-50/40"
                    >
                      <Icon className="h-3.5 w-3.5 text-brand" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            ) : searchHits.length === 0 && !searchLoading ? (
              <div className="rounded-lg border border-dashed border-line p-6 text-center text-xs text-ink-secondary">
                No CRM records matched &ldquo;{searchQuery.trim()}&rdquo;.
              </div>
            ) : (
              searchHits.map((hit) => (
                <button
                  key={`${hit.type}-${hit.id}`}
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    setSearchQuery('');
                    router.push(hit.href);
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-lg border border-line px-3.5 py-2.5 text-left transition-colors hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-ink">{hit.title}</div>
                    <div className="truncate text-[11px] text-ink-secondary">{hit.subtitle}</div>
                  </div>
                  <span className="shrink-0 rounded bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-slate-600">
                    {hit.type}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}
