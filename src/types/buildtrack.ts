export const AUTHORIZED_PARTNER_EMAILS = [
  'ajay.data.acc@gmail.com',
  'varun.pandey4369@gmail.com',
] as const;

export const MAIN_PROJECT_ID = 'main-project';

export type NavSectionId =
  | 'dashboard'
  | 'daily-progress'
  | 'expenses'
  | 'owners-investment'
  | 'budget'
  | 'materials'
  | 'labour'
  | 'vendors'
  | 'customers'
  | 'receipts'
  | 'tasks'
  | 'cash-bank'
  | 'pending-payments'
  | 'documents'
  | 'issues'
  | 'reports'
  | 'settings';

export type PartnerKey = 'Partner 1' | 'Partner 2';

export type PaymentMethod = 'Cash' | 'UPI' | 'Bank Transfer' | 'Cheque' | 'Card' | 'Other';

export const PAYMENT_METHODS: PaymentMethod[] = [
  'Cash',
  'UPI',
  'Bank Transfer',
  'Cheque',
  'Card',
  'Other',
];

export const EXPENSE_CATEGORIES = [
  'Cement',
  'Steel',
  'Bricks',
  'Sand',
  'Aggregate',
  'Plumbing',
  'Electrical',
  'Labour',
  'Contractor',
  'Machinery',
  'Transport',
  'Architect',
  'Engineer',
  'Permissions',
  'Safety',
  'Finishing',
  'Other',
] as const;

export const CONSTRUCTION_PHASES = [
  'Planning',
  'Site Preparation',
  'Excavation',
  'Foundation',
  'RCC Structure',
  'Brickwork',
  'Plumbing',
  'Electrical',
  'Plastering',
  'Flooring',
  'Painting',
  'Doors and Windows',
  'Finishing',
  'Inspection',
  'Handover',
] as const;

export const BUDGET_CATEGORIES = [
  'Foundation',
  'Excavation',
  'RCC',
  'Steel',
  'Brickwork',
  'Plumbing',
  'Electrical',
  'Flooring',
  'Painting',
  'Doors and Windows',
  'Finishing',
  'Labour',
  'Other',
] as const;

export const MATERIAL_CATEGORIES = [
  'Cement',
  'Steel',
  'Bricks',
  'Sand',
  'Aggregate',
  'Tiles',
  'Pipes',
  'Electrical',
  'Paint',
  'Other',
] as const;

export const MATERIAL_UNITS = [
  'bags',
  'kg',
  'tonnes',
  'pieces',
  'cubic feet',
  'cubic metre',
  'litres',
  'sq ft',
  'bundles',
  'boxes',
] as const;

export const DOCUMENT_CATEGORIES = [
  'Bills',
  'Material Invoices',
  'Customer Agreements',
  'Receipts',
  'Building Drawings',
  'Architect Documents',
  'Structural Drawings',
  'Permission Documents',
  'Contracts',
  'Site Photographs',
  'Other',
] as const;

export const ISSUE_CATEGORIES = [
  'Safety Incident',
  'Quality Issue',
  'Construction Delay',
  'Material Problem',
  'Site Problem',
  'Work Rejection',
] as const;

export interface PhotoAttachment {
  url: string;
  caption: string;
}

export interface ProjectSettings {
  id: string;
  projectId: string;
  name: string;
  address?: string;
  details?: string;
  startDate?: string;
  targetCompletionDate?: string;
  totalBudget: number;
  currency: string;
  partner1Name: string;
  partner1Email: string;
  partner1Phone?: string;
  partner2Name: string;
  partner2Email: string;
  partner2Phone?: string;
  nextReceiptNumber?: number;
  nextTransactionNumber?: number;
  demoDataSeeded?: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DailyLog {
  id: string;
  projectId: string;
  date: string;
  phase: string;
  workCompleted: string;
  workPlanned?: string;
  supervisor: string;
  workersPresent: number;
  materialsUsed?: string;
  progressPercent: number;
  issues?: string;
  weather?: string;
  notes?: string;
  photos?: PhotoAttachment[];
  isDemo?: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ExpenseStatus = 'Paid' | 'Pending' | 'Partially Paid' | 'Voided';

export interface ExpenseRecord {
  id: string;
  projectId: string;
  txCode: string;
  date: string;
  category: string;
  description: string;
  amount: number;
  vendorId?: string;
  vendorName?: string;
  paymentMethod: string;
  paidBy: string;
  paidPersonally?: boolean;
  accountId?: string;
  accountName?: string;
  invoiceUrl?: string;
  invoiceName?: string;
  notes?: string;
  status: ExpenseStatus;
  isDemo?: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type InvestmentEntryKind =
  | 'Capital Contribution'
  | 'Personal Payment'
  | 'Reimbursement'
  | 'Withdrawal'
  | 'Partner Settlement';

export interface InvestmentRecord {
  id: string;
  projectId: string;
  date: string;
  partner: PartnerKey;
  entryKind: InvestmentEntryKind;
  investmentType: string;
  amount: number;
  paymentMethod: string;
  accountId?: string;
  accountName?: string;
  counterpartPartner?: string;
  proofUrl?: string;
  proofName?: string;
  notes?: string;
  status: 'Confirmed' | 'Voided';
  isDemo?: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BudgetItem {
  id: string;
  projectId: string;
  name: string;
  scope: 'Phase' | 'Category';
  category: string;
  estimatedAmount: number;
  notes?: string;
  isDemo?: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MaterialItem {
  id: string;
  projectId: string;
  name: string;
  category: string;
  unit: string;
  requiredQty: number;
  purchasedQty: number;
  usedQty: number;
  currentStock: number;
  minStockLevel: number;
  purchaseRate: number;
  totalPurchaseCost: number;
  supplierId?: string;
  supplierName?: string;
  lastPurchaseDate?: string;
  notes?: string;
  isDemo?: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InventoryMovement {
  id: string;
  projectId: string;
  materialId: string;
  materialName: string;
  date: string;
  type: 'Purchase' | 'Usage' | 'Adjustment';
  quantity: number;
  unit: string;
  rate?: number;
  totalCost?: number;
  supplierName?: string;
  notes?: string;
  isDemo?: boolean;
  createdBy: string;
  createdAt?: unknown;
}

export interface WorkerRecord {
  id: string;
  projectId: string;
  name: string;
  workerType: string;
  contractorName?: string;
  phone?: string;
  dailyWage: number;
  workCategory: string;
  advancesPaid: number;
  totalPaid: number;
  active: boolean;
  notes?: string;
  isDemo?: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AttendanceRecord {
  id: string;
  projectId: string;
  workerId: string;
  workerName: string;
  date: string;
  status: 'Present' | 'Half Day' | 'Absent';
  overtimeHours: number;
  dailyWageSnapshot: number;
  earnedAmount: number;
  notes?: string;
  isDemo?: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LabourPaymentRecord {
  id: string;
  projectId: string;
  workerId: string;
  workerName: string;
  date: string;
  amount: number;
  paymentType: 'Wage' | 'Advance';
  paymentMethod: string;
  accountId?: string;
  notes?: string;
  isDemo?: boolean;
  createdBy: string;
  createdAt?: unknown;
}

export interface VendorRecord {
  id: string;
  projectId: string;
  name: string;
  vendorType: string;
  contactPerson: string;
  phone: string;
  address?: string;
  servicesProvided: string;
  openingBalance: number;
  notes?: string;
  isDemo?: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CustomerRecord {
  id: string;
  projectId: string;
  fullName: string;
  phone: string;
  email?: string;
  address?: string;
  unitNumber: string;
  floor: string;
  propertyType: string;
  bookingDate: string;
  agreementDate?: string;
  agreementValue: number;
  status: 'Booked' | 'Active' | 'Completed' | 'Cancelled';
  notes?: string;
  isDemo?: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ReceiptRecord {
  id: string;
  projectId: string;
  receiptNumber: string;
  receiptDate: string;
  customerId: string;
  customerName: string;
  unitNumber: string;
  amountReceived: number;
  amountInWords: string;
  paymentMethod: string;
  referenceNumber?: string;
  receivedBy: PartnerKey;
  accountId?: string;
  accountName?: string;
  paymentPurpose: string;
  agreementValueSnapshot: number;
  previousOutstanding: number;
  remainingOutstanding: number;
  notes?: string;
  status: 'Issued' | 'Voided';
  isDemo?: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type TaskStatus = 'Not Started' | 'In Progress' | 'Completed' | 'Delayed';
export type PriorityLevel = 'Low' | 'Medium' | 'High' | 'Critical';

export interface TaskRecord {
  id: string;
  projectId: string;
  name: string;
  phase: string;
  startDate: string;
  dueDate: string;
  assignedTo: string;
  contractorName?: string;
  status: TaskStatus;
  priority: PriorityLevel;
  estimatedCost: number;
  actualCost: number;
  progressPercent: number;
  notes?: string;
  isDemo?: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type AccountType = 'Project Cash' | 'Bank Account' | 'UPI Account' | 'Partner Account';

export interface AccountRecord {
  id: string;
  projectId: string;
  name: string;
  accountType: AccountType;
  accountNumber?: string;
  bankName?: string;
  openingBalance: number;
  notes?: string;
  isDemo?: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AccountTransactionRecord {
  id: string;
  projectId: string;
  date: string;
  txType: string;
  direction: 'Inflow' | 'Outflow' | 'Transfer';
  amount: number;
  accountId: string;
  accountName: string;
  toAccountId?: string;
  toAccountName?: string;
  referenceId?: string;
  description: string;
  reconciled: boolean;
  notes?: string;
  isDemo?: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PendingPaymentRecord {
  id: string;
  projectId: string;
  partyType: 'Vendor' | 'Contractor' | 'Labour' | 'Supplier' | 'Customer Due';
  partyName: string;
  totalDue: number;
  amountPaid: number;
  dueDate: string;
  priority: 'Low' | 'Medium' | 'High' | 'Urgent';
  status: 'Pending' | 'Partial' | 'Paid' | 'Overdue';
  notes?: string;
  isDemo?: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProjectDocumentRecord {
  id: string;
  projectId: string;
  title: string;
  category: string;
  fileName: string;
  fileType?: string;
  fileSize?: number;
  fileUrl?: string;
  documentDate: string;
  relatedType?: string;
  relatedName?: string;
  notes?: string;
  isDemo?: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SiteIssueRecord {
  id: string;
  projectId: string;
  title: string;
  description: string;
  dateReported: string;
  priority: PriorityLevel;
  category: string;
  assignedTo: string;
  status: 'Open' | 'In Progress' | 'Resolved' | 'Closed';
  resolution?: string;
  resolutionDate?: string;
  relatedTaskName?: string;
  photos?: PhotoAttachment[];
  isDemo?: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLogRecord {
  id: string;
  projectId: string;
  entityType: string;
  entityId: string;
  action: 'Create' | 'Update' | 'Void' | 'Adjustment' | 'DeleteDemo';
  summary: string;
  beforeSummary?: string;
  afterSummary?: string;
  actorEmail: string;
  actorName?: string;
  createdBy: string;
  createdAt?: unknown;
}
