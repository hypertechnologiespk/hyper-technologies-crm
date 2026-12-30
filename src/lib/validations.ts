import { z } from 'zod';

export const employeeSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters'),
  email: z.string().trim().email('Valid email address is required'),
  phone: z.string().trim().optional().nullable(),
  department: z.string().trim().min(2, 'Department is required'),
  position: z.string().trim().min(2, 'Position is required'),
  roleLabel: z.string().trim().min(2, 'Role label is required').default('Sales Representative'),
  joiningDate: z.string().optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).default('ACTIVE'),
  notes: z.string().trim().optional().nullable(),
});

export const customerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required'),
  companyName: z.string().trim().optional().nullable(),
  email: z.string().trim().email('Invalid email').optional().or(z.literal('')).nullable(),
  phone: z.string().trim().optional().nullable(),
  altPhone: z.string().trim().optional().nullable(),
  address: z.string().trim().optional().nullable(),
  city: z.string().trim().optional().nullable(),
  country: z.string().trim().default('Pakistan'),
  category: z.enum(['Enterprise', 'Mid-Market', 'SMB', 'Government', 'Individual']).default('Enterprise'),
  status: z.enum(['ACTIVE', 'INACTIVE', 'VIP', 'AT_RISK']).default('ACTIVE'),
  assignedEmployeeId: z.string().optional().nullable(),
  source: z.string().trim().default('Direct'),
  notes: z.string().trim().optional().nullable(),
});

export const customerNoteSchema = z.object({
  content: z.string().trim().min(1, 'Note content is required').max(4000),
  authorEmployeeId: z.string().optional().nullable(),
});

export const leadSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required'),
  company: z.string().trim().optional().nullable(),
  email: z.string().trim().email('Invalid email').optional().or(z.literal('')).nullable(),
  phone: z.string().trim().optional().nullable(),
  source: z.string().trim().min(1).default('Website'),
  interestedService: z.string().trim().optional().nullable(),
  estimatedBudget: z.coerce.number().min(0, 'Budget must be 0 or greater').default(0),
  ownerId: z.string().optional().nullable(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).default('MEDIUM'),
  status: z
    .enum(['NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL_SENT', 'NEGOTIATION', 'CONVERTED', 'LOST'])
    .default('NEW'),
  notes: z.string().trim().optional().nullable(),
  nextFollowUpDate: z.string().optional().nullable(),
  allowDuplicate: z.boolean().optional(),
});

export const leadBulkSchema = z.object({
  leadIds: z.array(z.string().min(1)).min(1, 'Select at least one lead'),
  action: z.enum(['assign', 'status']),
  ownerId: z.string().optional().nullable(),
  status: z
    .enum(['NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL_SENT', 'NEGOTIATION', 'CONVERTED', 'LOST'])
    .optional(),
});

export const dealSchema = z.object({
  title: z.string().trim().min(2, 'Deal title is required'),
  customerId: z.string().optional().nullable(),
  leadId: z.string().optional().nullable(),
  stageId: z.string().min(1, 'Pipeline stage is required'),
  assignedEmployeeId: z.string().optional().nullable(),
  expectedRevenue: z.coerce.number().min(0, 'Expected revenue must be 0 or greater').default(0),
  currency: z.string().trim().min(3).max(5).default('PKR'),
  probability: z.coerce.number().int().min(0).max(100).default(20),
  closingDate: z.string().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
});

export const taskSchema = z.object({
  title: z.string().trim().min(2, 'Task title is required'),
  description: z.string().trim().optional().nullable(),
  assignedEmployeeId: z.string().optional().nullable(),
  customerId: z.string().optional().nullable(),
  leadId: z.string().optional().nullable(),
  dealId: z.string().optional().nullable(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).default('MEDIUM'),
  dueDate: z.string().min(1, 'Due date is required'),
  reminderAt: z.string().optional().nullable(),
  status: z.enum(['PENDING', 'IN_PROGRESS', 'COMPLETED', 'OVERDUE']).default('PENDING'),
});

export const productSchema = z.object({
  sku: z.string().trim().min(2, 'SKU is required').max(40),
  name: z.string().trim().min(2, 'Product/service name is required'),
  description: z.string().trim().optional().nullable(),
  category: z.string().trim().min(2, 'Category is required'),
  price: z.coerce.number().min(0, 'Price must be 0 or greater'),
  taxPercent: z.coerce.number().min(0).max(100).default(0),
  status: z.enum(['ACTIVE', 'INACTIVE']).default('ACTIVE'),
});

export const invoiceItemSchema = z.object({
  productId: z.string().optional().nullable(),
  description: z.string().trim().min(1, 'Item description is required'),
  quantity: z.coerce.number().positive('Quantity must be greater than 0'),
  unitPrice: z.coerce.number().min(0, 'Unit price must be 0 or greater'),
  taxPercent: z.coerce.number().min(0).max(100).default(0),
});

export const invoiceSchema = z.object({
  customerId: z.string().min(1, 'Customer is required'),
  dealId: z.string().optional().nullable(),
  currency: z.string().trim().min(3).max(5).default('PKR'),
  invoiceDate: z.string().min(1, 'Invoice date is required'),
  dueDate: z.string().min(1, 'Due date is required'),
  discountAmount: z.coerce.number().min(0).default(0),
  notes: z.string().trim().optional().nullable(),
  items: z.array(invoiceItemSchema).min(1, 'At least one line item is required'),
});

export const paymentSchema = z.object({
  amount: z.coerce.number().positive('Payment amount must be greater than 0'),
  paymentDate: z.string().optional(),
  method: z.enum(['BANK_TRANSFER', 'CASH', 'CHEQUE', 'ONLINE', 'CARD']).default('BANK_TRANSFER'),
  reference: z.string().trim().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
  recordedById: z.string().optional().nullable(),
});

export const companySettingsSchema = z.object({
  name: z.string().trim().min(2, 'Company name is required'),
  shortCode: z.string().trim().min(1).max(4).optional(),
  logoUrl: z.string().optional().nullable(),
  address: z.string().trim().optional().nullable(),
  city: z.string().trim().optional().nullable(),
  country: z.string().trim().optional().nullable(),
  phone: z.string().trim().optional().nullable(),
  email: z.string().trim().email('Invalid email').optional().or(z.literal('')).nullable(),
  website: z.string().trim().optional().nullable(),
  currency: z.string().trim().min(3).max(5).default('PKR'),
  timezone: z.string().trim().default('Asia/Karachi'),
  dateFormat: z.string().trim().default('DD MMM YYYY'),
  timeFormat: z.enum(['12h', '24h']).default('12h'),
  notificationPrefs: z.string().optional(),
  profileName: z.string().trim().min(2).optional(),
  profileEmail: z.string().trim().email().optional().or(z.literal('')),
  profilePhone: z.string().trim().optional(),
  profileAvatarUrl: z.string().optional().nullable(),
});

export const notificationAnnouncementSchema = z.object({
  title: z.string().trim().min(2, 'Title is required'),
  message: z.string().trim().min(2, 'Message is required'),
  type: z
    .enum([
      'LEAD_ASSIGNED',
      'CUSTOMER_ASSIGNED',
      'FOLLOW_UP',
      'TASK_OVERDUE',
      'DEAL_UPDATE',
      'INVOICE_DUE',
      'PAYMENT_RECEIVED',
      'ANNOUNCEMENT',
    ])
    .default('ANNOUNCEMENT'),
});
