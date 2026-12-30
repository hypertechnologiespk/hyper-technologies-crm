export const CRM_BRAND = {
  companyName: 'Hyper Technologies PK',
  appName: 'Hyper Technologies PK CRM',
  shortCode: 'HT',
  credit: 'Developed by hypertechnologiespk',
  defaultCurrency: 'PKR',
  supportedCurrencies: ['PKR', 'USD', 'AED', 'GBP', 'EUR'] as const,
} as const;

export type SidebarIconKey =
  | 'LayoutDashboard'
  | 'Users'
  | 'UserPlus'
  | 'Kanban'
  | 'Briefcase'
  | 'CheckSquare'
  | 'Calendar'
  | 'UserCog'
  | 'Package'
  | 'FileText'
  | 'BarChart3'
  | 'Bell'
  | 'Settings';

export interface SidebarNavItem {
  label: string;
  href: string;
  icon: SidebarIconKey;
  group: 'Core CRM' | 'Sales & Execution' | 'Operations & Billing' | 'Insights & System';
}

export const SIDEBAR_ITEMS: readonly SidebarNavItem[] = [
  { label: 'Dashboard', href: '/', icon: 'LayoutDashboard', group: 'Core CRM' },
  { label: 'Customers', href: '/customers', icon: 'Users', group: 'Core CRM' },
  { label: 'Leads', href: '/leads', icon: 'UserPlus', group: 'Core CRM' },
  { label: 'Sales Pipeline', href: '/pipeline', icon: 'Kanban', group: 'Sales & Execution' },
  { label: 'Deals', href: '/deals', icon: 'Briefcase', group: 'Sales & Execution' },
  { label: 'Tasks', href: '/tasks', icon: 'CheckSquare', group: 'Sales & Execution' },
  { label: 'Calendar', href: '/calendar', icon: 'Calendar', group: 'Sales & Execution' },
  { label: 'Employees', href: '/employees', icon: 'UserCog', group: 'Operations & Billing' },
  { label: 'Products & Services', href: '/products', icon: 'Package', group: 'Operations & Billing' },
  { label: 'Invoices', href: '/invoices', icon: 'FileText', group: 'Operations & Billing' },
  { label: 'Reports', href: '/reports', icon: 'BarChart3', group: 'Insights & System' },
  { label: 'Notifications', href: '/notifications', icon: 'Bell', group: 'Insights & System' },
  { label: 'Settings', href: '/settings', icon: 'Settings', group: 'Insights & System' },
] as const;

export const LEAD_STATUSES = [
  { value: 'NEW', label: 'New' },
  { value: 'CONTACTED', label: 'Contacted' },
  { value: 'QUALIFIED', label: 'Qualified' },
  { value: 'PROPOSAL_SENT', label: 'Proposal Sent' },
  { value: 'NEGOTIATION', label: 'Negotiation' },
  { value: 'CONVERTED', label: 'Converted' },
  { value: 'LOST', label: 'Lost' },
] as const;

export const LEAD_SOURCES = [
  'Website',
  'Referral',
  'LinkedIn',
  'Cold Call',
  'Event',
  'Partner',
  'Email Campaign',
  'Direct',
] as const;

export const CUSTOMER_CATEGORIES = [
  'Enterprise',
  'Mid-Market',
  'SMB',
  'Government',
  'Individual',
] as const;

export const CUSTOMER_STATUSES = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'VIP', label: 'VIP' },
  { value: 'AT_RISK', label: 'At Risk' },
  { value: 'INACTIVE', label: 'Inactive' },
] as const;

export const PRIORITIES = [
  { value: 'LOW', label: 'Low' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH', label: 'High' },
  { value: 'URGENT', label: 'Urgent' },
] as const;

export const TASK_STATUSES = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'OVERDUE', label: 'Overdue' },
] as const;

export const INVOICE_STATUSES = [
  { value: 'UNPAID', label: 'Unpaid' },
  { value: 'PARTIALLY_PAID', label: 'Partially Paid' },
  { value: 'PAID', label: 'Paid' },
  { value: 'OVERDUE', label: 'Overdue' },
  { value: 'CANCELLED', label: 'Cancelled' },
] as const;

export const PAYMENT_METHODS = [
  { value: 'BANK_TRANSFER', label: 'Bank Transfer (IBFT / RTGS)' },
  { value: 'CASH', label: 'Cash' },
  { value: 'CHEQUE', label: 'Cheque' },
  { value: 'ONLINE', label: 'Online Transfer' },
  { value: 'CARD', label: 'Credit / Debit Card' },
] as const;
