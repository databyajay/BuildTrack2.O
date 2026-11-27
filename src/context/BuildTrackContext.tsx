import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isAuthorizedPartnerEmail,
  OperationType,
} from '../lib/firebase';
import { initializeEmptyProject, seedDemoProjectData } from '../data/demoSeed';
import {
  MAIN_PROJECT_ID,
  type AccountRecord,
  type AccountTransactionRecord,
  type AttendanceRecord,
  type AuditLogRecord,
  type BudgetItem,
  type CustomerRecord,
  type DailyLog,
  type ExpenseRecord,
  type InventoryMovement,
  type InvestmentRecord,
  type LabourPaymentRecord,
  type MaterialItem,
  type PendingPaymentRecord,
  type ProjectDocumentRecord,
  type ProjectSettings,
  type ReceiptRecord,
  type SiteIssueRecord,
  type TaskRecord,
  type VendorRecord,
  type WorkerRecord,
} from '../types/buildtrack';
import { currentMonthKey, generateId, isOverdue } from '../utils/format';

export interface PartnerSummary {
  capitalContributions: number;
  personalPayments: number;
  reimbursements: number;
  withdrawals: number;
  settlementsOut: number;
  settlementsIn: number;
  unreimbursedPersonal: number;
  netCapitalInvested: number;
  sharePercent: number;
}

export interface ProjectAlert {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  title: string;
  detail: string;
  targetSection: string;
}

export interface ComputedMetrics {
  totalProjectBudget: number;
  totalProjectExpenses: number;
  expensesThisMonth: number;
  remainingBudget: number;
  budgetConsumedPercent: number;
  partner1: PartnerSummary;
  partner2: PartnerSummary;
  combinedOwnersInvestment: number;
  totalCustomerCollections: number;
  totalCustomerAgreementValue: number;
  totalCustomerOutstanding: number;
  currentCashBankBalance: number;
  accountBalances: Record<string, number>;
  outstandingVendorPayments: number;
  constructionCompletionPercent: number;
  todaysSiteProgress: DailyLog | null;
  lowStockMaterials: MaterialItem[];
  overdueTasks: TaskRecord[];
  overduePayments: PendingPaymentRecord[];
  openSafetyIssues: SiteIssueRecord[];
  alerts: ProjectAlert[];
  hasDemoData: boolean;
}

interface BuildTrackContextValue {
  user: User | null;
  authLoading: boolean;
  unauthorizedEmail: string | null;
  dataLoading: boolean;
  seeding: boolean;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  project: ProjectSettings | null;
  dailyLogs: DailyLog[];
  expenses: ExpenseRecord[];
  investments: InvestmentRecord[];
  budgets: BudgetItem[];
  materials: MaterialItem[];
  inventoryMovements: InventoryMovement[];
  workers: WorkerRecord[];
  attendance: AttendanceRecord[];
  labourPayments: LabourPaymentRecord[];
  vendors: VendorRecord[];
  customers: CustomerRecord[];
  receipts: ReceiptRecord[];
  tasks: TaskRecord[];
  accounts: AccountRecord[];
  accountTransactions: AccountTransactionRecord[];
  pendingPayments: PendingPaymentRecord[];
  documents: ProjectDocumentRecord[];
  issues: SiteIssueRecord[];
  auditLogs: AuditLogRecord[];
  metrics: ComputedMetrics;
  createDocRecord: <T extends Record<string, unknown>>(
    colName: string,
    prefix: string,
    payload: T,
    options?: { appendOnly?: boolean; audit?: { entityType: string; summary: string; afterSummary?: string } }
  ) => Promise<string>;
  updateDocRecord: (
    colName: string,
    docId: string,
    updates: Record<string, unknown>,
    options?: {
      audit?: {
        entityType: string;
        action?: 'Update' | 'Void' | 'Adjustment';
        summary: string;
        beforeSummary?: string;
        afterSummary?: string;
      };
    }
  ) => Promise<void>;
  deleteDocRecord: (colName: string, docId: string) => Promise<void>;
  writeAuditLog: (entry: {
    entityType: string;
    entityId: string;
    action: 'Create' | 'Update' | 'Void' | 'Adjustment' | 'DeleteDemo';
    summary: string;
    beforeSummary?: string;
    afterSummary?: string;
  }) => Promise<void>;
  loadDemoData: () => Promise<void>;
  clearAllDemoData: () => Promise<void>;
}

const BuildTrackContext = createContext<BuildTrackContextValue | null>(null);

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

export function BuildTrackProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [unauthorizedEmail, setUnauthorizedEmail] = useState<string | null>(null);
  const [dataLoading, setDataLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const [project, setProject] = useState<ProjectSettings | null>(null);
  const [dailyLogs, setDailyLogs] = useState<DailyLog[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [investments, setInvestments] = useState<InvestmentRecord[]>([]);
  const [budgets, setBudgets] = useState<BudgetItem[]>([]);
  const [materials, setMaterials] = useState<MaterialItem[]>([]);
  const [inventoryMovements, setInventoryMovements] = useState<InventoryMovement[]>([]);
  const [workers, setWorkers] = useState<WorkerRecord[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [labourPayments, setLabourPayments] = useState<LabourPaymentRecord[]>([]);
  const [vendors, setVendors] = useState<VendorRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [receipts, setReceipts] = useState<ReceiptRecord[]>([]);
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [accounts, setAccounts] = useState<AccountRecord[]>([]);
  const [accountTransactions, setAccountTransactions] = useState<AccountTransactionRecord[]>([]);
  const [pendingPayments, setPendingPayments] = useState<PendingPaymentRecord[]>([]);
  const [documents, setDocuments] = useState<ProjectDocumentRecord[]>([]);
  const [issues, setIssues] = useState<SiteIssueRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);

  const clearLocalState = () => {
    setProject(null);
    setDailyLogs([]);
    setExpenses([]);
    setInvestments([]);
    setBudgets([]);
    setMaterials([]);
    setInventoryMovements([]);
    setWorkers([]);
    setAttendance([]);
    setLabourPayments([]);
    setVendors([]);
    setCustomers([]);
    setReceipts([]);
    setTasks([]);
    setAccounts([]);
    setAccountTransactions([]);
    setPendingPayments([]);
    setDocuments([]);
    setIssues([]);
    setAuditLogs([]);
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        clearLocalState();
        setUser(null);
        setAuthLoading(false);
        return;
      }
      const isGoogleProvider = firebaseUser.providerData.some((p) => p.providerId === 'google.com');
      if (!isGoogleProvider || !firebaseUser.emailVerified || !isAuthorizedPartnerEmail(firebaseUser.email)) {
        const rejected = firebaseUser.email || 'Unknown Account';
        clearLocalState();
        setUnauthorizedEmail(rejected);
        setUser(null);
        setAuthLoading(false);
        try {
          await signOut(auth);
        } catch {
          // ignore sign-out error
        }
        return;
      }
      setUnauthorizedEmail(null);
      setUser(firebaseUser);
      setAuthLoading(false);
    });
    return () => unsub();
  }, []);

  // Subscribe to Firestore collections ONLY when authenticated & authorized partner
  useEffect(() => {
    if (!user || !isAuthorizedPartnerEmail(user.email)) {
      return;
    }

    setDataLoading(true);
    let initialProjectChecked = false;

    const projectRef = doc(db, 'projects', MAIN_PROJECT_ID);
    const unsubs: (() => void)[] = [];

    unsubs.push(
      onSnapshot(
        projectRef,
        async (snap) => {
          if (snap.exists()) {
            setProject({ id: snap.id, ...(snap.data() as Omit<ProjectSettings, 'id'>) });
            setDataLoading(false);
          } else if (!initialProjectChecked) {
            initialProjectChecked = true;
            setSeeding(true);
            try {
              await initializeEmptyProject(user.uid, user.email || 'ajay.data.acc@gmail.com');
            } finally {
              setSeeding(false);
              setDataLoading(false);
            }
          }
        },
        (error) => {
          setDataLoading(false);
          handleFirestoreError(error, OperationType.GET, `projects/${MAIN_PROJECT_ID}`);
        }
      )
    );

    const subscribeCol = <T extends { id: string }>(
      colName: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>,
      sortFn?: (a: T, b: T) => number
    ) => {
      const q = query(collection(db, colName), where('projectId', '==', MAIN_PROJECT_ID));
      unsubs.push(
        onSnapshot(
          q,
          (snap) => {
            const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) } as T));
            if (sortFn) list.sort(sortFn);
            setter(list);
          },
          (error) => handleFirestoreError(error, OperationType.LIST, colName)
        )
      );
    };

    subscribeCol<DailyLog>('dailyLogs', setDailyLogs, (a, b) => b.date.localeCompare(a.date));
    subscribeCol<ExpenseRecord>('expenses', setExpenses, (a, b) => b.date.localeCompare(a.date));
    subscribeCol<InvestmentRecord>('investments', setInvestments, (a, b) => b.date.localeCompare(a.date));
    subscribeCol<BudgetItem>('budgets', setBudgets, (a, b) => a.name.localeCompare(b.name));
    subscribeCol<MaterialItem>('materials', setMaterials, (a, b) => a.name.localeCompare(b.name));
    subscribeCol<InventoryMovement>('inventoryMovements', setInventoryMovements, (a, b) => b.date.localeCompare(a.date));
    subscribeCol<WorkerRecord>('workers', setWorkers, (a, b) => a.name.localeCompare(b.name));
    subscribeCol<AttendanceRecord>('attendance', setAttendance, (a, b) => b.date.localeCompare(a.date));
    subscribeCol<LabourPaymentRecord>('labourPayments', setLabourPayments, (a, b) => b.date.localeCompare(a.date));
    subscribeCol<VendorRecord>('vendors', setVendors, (a, b) => a.name.localeCompare(b.name));
    subscribeCol<CustomerRecord>('customers', setCustomers, (a, b) => a.unitNumber.localeCompare(b.unitNumber));
    subscribeCol<ReceiptRecord>('receipts', setReceipts, (a, b) => b.receiptDate.localeCompare(a.receiptDate));
    subscribeCol<TaskRecord>('tasks', setTasks, (a, b) => a.startDate.localeCompare(b.startDate));
    subscribeCol<AccountRecord>('accounts', setAccounts, (a, b) => a.name.localeCompare(b.name));
    subscribeCol<AccountTransactionRecord>('accountTransactions', setAccountTransactions, (a, b) =>
      b.date.localeCompare(a.date)
    );
    subscribeCol<PendingPaymentRecord>('pendingPayments', setPendingPayments, (a, b) =>
      a.dueDate.localeCompare(b.dueDate)
    );
    subscribeCol<ProjectDocumentRecord>('documents', setDocuments, (a, b) =>
      b.documentDate.localeCompare(a.documentDate)
    );
    subscribeCol<SiteIssueRecord>('issues', setIssues, (a, b) => b.dateReported.localeCompare(a.dateReported));
    subscribeCol<AuditLogRecord>('auditLogs', setAuditLogs, (a, b) => {
      const aSec = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
      const bSec = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
      return bSec - aSec;
    });

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [user]);

  const signInWithGoogle = async () => {
    setUnauthorizedEmail(null);
    const result = await signInWithPopup(auth, googleProvider);
    const email = result.user.email;
    const isGoogleProvider = result.user.providerData.some((p) => p.providerId === 'google.com');
    if (!isGoogleProvider || !result.user.emailVerified || !isAuthorizedPartnerEmail(email)) {
      clearLocalState();
      setUnauthorizedEmail(email || 'Unknown Account');
      await signOut(auth);
    }
  };

  const logout = async () => {
    await signOut(auth);
    clearLocalState();
    setUnauthorizedEmail(null);
  };

  const writeAuditLog: BuildTrackContextValue['writeAuditLog'] = async (entry) => {
    if (!user?.email) return;
    const auditId = generateId('aud');
    try {
      await setDoc(doc(db, 'auditLogs', auditId), {
        projectId: MAIN_PROJECT_ID,
        entityType: entry.entityType.slice(0, 60),
        entityId: entry.entityId.slice(0, 128),
        action: entry.action,
        summary: entry.summary.slice(0, 500),
        beforeSummary: (entry.beforeSummary || '').slice(0, 1000),
        afterSummary: (entry.afterSummary || '').slice(0, 1000),
        actorEmail: user.email,
        actorName: (user.displayName || user.email.split('@')[0]).slice(0, 120),
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `auditLogs/${auditId}`);
    }
  };

  const createDocRecord: BuildTrackContextValue['createDocRecord'] = async (
    colName,
    prefix,
    payload,
    options
  ) => {
    if (!user) throw new Error('Not authenticated');
    const docId = generateId(prefix);
    const now = serverTimestamp();
    const cleaned = stripUndefined({
      ...payload,
      projectId: MAIN_PROJECT_ID,
      isDemo: payload.isDemo ?? false,
      createdBy: user.uid,
      createdAt: now,
      ...(options?.appendOnly ? {} : { updatedAt: now }),
    });
    try {
      await setDoc(doc(db, colName, docId), cleaned);
      if (options?.audit) {
        await writeAuditLog({
          entityType: options.audit.entityType,
          entityId: docId,
          action: 'Create',
          summary: options.audit.summary,
          afterSummary: options.audit.afterSummary,
        });
      }
      return docId;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `${colName}/${docId}`);
    }
  };

  const updateDocRecord: BuildTrackContextValue['updateDocRecord'] = async (
    colName,
    docId,
    updates,
    options
  ) => {
    if (!user) throw new Error('Not authenticated');
    const cleaned = stripUndefined({
      ...updates,
      updatedAt: serverTimestamp(),
    });
    try {
      await updateDoc(doc(db, colName, docId), cleaned);
      if (options?.audit) {
        await writeAuditLog({
          entityType: options.audit.entityType,
          entityId: docId,
          action: options.audit.action || 'Update',
          summary: options.audit.summary,
          beforeSummary: options.audit.beforeSummary,
          afterSummary: options.audit.afterSummary,
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${colName}/${docId}`);
    }
  };

  const deleteDocRecord: BuildTrackContextValue['deleteDocRecord'] = async (colName, docId) => {
    if (!user) throw new Error('Not authenticated');
    try {
      await deleteDoc(doc(db, colName, docId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${colName}/${docId}`);
    }
  };

  const loadDemoData = async () => {
    if (!user?.email) return;
    setSeeding(true);
    try {
      await seedDemoProjectData(user.uid, user.email, Boolean(project));
    } finally {
      setSeeding(false);
    }
  };

  const clearAllDemoData = async () => {
    if (!user?.email) return;
    setSeeding(true);
    try {
      const demoCollections: { name: string; items: { id: string; isDemo?: boolean }[] }[] = [
        { name: 'dailyLogs', items: dailyLogs },
        { name: 'expenses', items: expenses },
        { name: 'investments', items: investments },
        { name: 'budgets', items: budgets },
        { name: 'materials', items: materials },
        { name: 'inventoryMovements', items: inventoryMovements },
        { name: 'workers', items: workers },
        { name: 'attendance', items: attendance },
        { name: 'labourPayments', items: labourPayments },
        { name: 'vendors', items: vendors },
        { name: 'customers', items: customers },
        { name: 'receipts', items: receipts },
        { name: 'tasks', items: tasks },
        { name: 'accounts', items: accounts },
        { name: 'accountTransactions', items: accountTransactions },
        { name: 'pendingPayments', items: pendingPayments },
        { name: 'documents', items: documents },
        { name: 'issues', items: issues },
      ];

      const batch = writeBatch(db);
      let count = 0;
      for (const col of demoCollections) {
        for (const item of col.items) {
          if (item.isDemo) {
            batch.delete(doc(db, col.name, item.id));
            count++;
          }
        }
      }
      if (project) {
        const hasRealReceipts = receipts.some((r) => !r.isDemo);
        const hasRealExpenses = expenses.some((e) => !e.isDemo);
        batch.update(doc(db, 'projects', MAIN_PROJECT_ID), {
          name: project.name.replace(' (DEMO)', ''),
          demoDataSeeded: false,
          ...(hasRealReceipts ? {} : { nextReceiptNumber: 1 }),
          ...(hasRealExpenses ? {} : { nextTransactionNumber: 1 }),
          updatedAt: serverTimestamp(),
        });
      }
      if (count > 0 || project) {
        await batch.commit();
      }
      await writeAuditLog({
        entityType: 'Project',
        entityId: MAIN_PROJECT_ID,
        action: 'DeleteDemo',
        summary: `Removed ${count} clearly labeled demo records to start fresh`,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'demo records');
    } finally {
      setSeeding(false);
    }
  };

  const metrics = useMemo<ComputedMetrics>(() => {
    const activeExpenses = expenses.filter((e) => e.status !== 'Voided');
    const totalProjectExpenses = activeExpenses.reduce((sum, e) => sum + (e.amount || 0), 0);

    const monthKey = currentMonthKey();
    const expensesThisMonth = activeExpenses
      .filter((e) => (e.date || '').startsWith(monthKey))
      .reduce((sum, e) => sum + (e.amount || 0), 0);

    const budgetSum = budgets.reduce((sum, b) => sum + (b.estimatedAmount || 0), 0);
    const totalProjectBudget = project?.totalBudget ?? budgetSum;
    const remainingBudget = totalProjectBudget - totalProjectExpenses;
    const budgetConsumedPercent =
      totalProjectBudget > 0 ? Math.round((totalProjectExpenses / totalProjectBudget) * 1000) / 10 : 0;

    // Partner Investment Breakdown (strictly distinguishes Reimbursements from New Capital!)
    const calcPartner = (partnerKey: 'Partner 1' | 'Partner 2'): PartnerSummary => {
      const confirmed = investments.filter((i) => i.status !== 'Voided');
      const capitalContributions = confirmed
        .filter((i) => i.partner === partnerKey && i.entryKind === 'Capital Contribution')
        .reduce((s, i) => s + i.amount, 0);
      const personalPayments = confirmed
        .filter((i) => i.partner === partnerKey && i.entryKind === 'Personal Payment')
        .reduce((s, i) => s + i.amount, 0);
      const reimbursements = confirmed
        .filter((i) => i.partner === partnerKey && i.entryKind === 'Reimbursement')
        .reduce((s, i) => s + i.amount, 0);
      const withdrawals = confirmed
        .filter((i) => i.partner === partnerKey && i.entryKind === 'Withdrawal')
        .reduce((s, i) => s + i.amount, 0);
      const settlementsOut = confirmed
        .filter((i) => i.partner === partnerKey && i.entryKind === 'Partner Settlement')
        .reduce((s, i) => s + i.amount, 0);
      const settlementsIn = confirmed
        .filter((i) => i.counterpartPartner === partnerKey && i.entryKind === 'Partner Settlement')
        .reduce((s, i) => s + i.amount, 0);

      // Reimbursements reduce unreimbursed personal outlay — NEVER counted as new capital!
      const unreimbursedPersonal = Math.max(0, personalPayments - reimbursements);
      const netCapitalInvested =
        capitalContributions +
        personalPayments -
        reimbursements -
        withdrawals +
        settlementsOut -
        settlementsIn;

      return {
        capitalContributions,
        personalPayments,
        reimbursements,
        withdrawals,
        settlementsOut,
        settlementsIn,
        unreimbursedPersonal,
        netCapitalInvested,
        sharePercent: 0,
      };
    };

    const p1 = calcPartner('Partner 1');
    const p2 = calcPartner('Partner 2');
    const combinedOwnersInvestment = p1.netCapitalInvested + p2.netCapitalInvested;
    if (combinedOwnersInvestment > 0) {
      p1.sharePercent = Math.round((p1.netCapitalInvested / combinedOwnersInvestment) * 1000) / 10;
      p2.sharePercent = Math.round((p2.netCapitalInvested / combinedOwnersInvestment) * 1000) / 10;
    }

    // Customer Receipts (Project Inflows — never expenses)
    const activeReceipts = receipts.filter((r) => r.status !== 'Voided');
    const totalCustomerCollections = activeReceipts.reduce((sum, r) => sum + (r.amountReceived || 0), 0);

    const activeCustomers = customers.filter((c) => c.status !== 'Cancelled');
    const totalCustomerAgreementValue = activeCustomers.reduce((sum, c) => sum + (c.agreementValue || 0), 0);
    const totalCustomerOutstanding = activeCustomers.reduce((sum, c) => {
      const receivedForCust = activeReceipts
        .filter((r) => r.customerId === c.id)
        .reduce((s, r) => s + r.amountReceived, 0);
      return sum + Math.max(0, c.agreementValue - receivedForCust);
    }, 0);

    // Cash & Bank Account Balances (Transfers shift balances between accounts without inflating income/expense)
    const accountBalances: Record<string, number> = {};
    accounts.forEach((acc) => {
      accountBalances[acc.id] = acc.openingBalance || 0;
    });
    accountTransactions.forEach((tx) => {
      if (tx.direction === 'Inflow') {
        accountBalances[tx.accountId] = (accountBalances[tx.accountId] ?? 0) + tx.amount;
      } else if (tx.direction === 'Outflow') {
        accountBalances[tx.accountId] = (accountBalances[tx.accountId] ?? 0) - tx.amount;
      } else if (tx.direction === 'Transfer') {
        accountBalances[tx.accountId] = (accountBalances[tx.accountId] ?? 0) - tx.amount;
        if (tx.toAccountId) {
          accountBalances[tx.toAccountId] = (accountBalances[tx.toAccountId] ?? 0) + tx.amount;
        }
      }
    });
    const currentCashBankBalance = Object.values(accountBalances).reduce((s, b) => s + b, 0);

    // Outstanding Vendor/Contractor/Supplier Payments
    const pendingVendorDue = pendingPayments
      .filter((p) => p.partyType !== 'Customer Due' && p.status !== 'Paid')
      .reduce((sum, p) => sum + Math.max(0, p.totalDue - p.amountPaid), 0);
    const unpaidVendorExpenses = activeExpenses
      .filter((e) => e.status === 'Pending' || e.status === 'Partially Paid')
      .reduce((sum, e) => sum + e.amount, 0);
    const outstandingVendorPayments = pendingVendorDue + unpaidVendorExpenses;

    // Construction completion %
    const constructionCompletionPercent =
      tasks.length > 0
        ? Math.round(tasks.reduce((sum, t) => sum + (t.progressPercent || 0), 0) / tasks.length)
        : dailyLogs[0]?.progressPercent ?? 0;

    const todaysSiteProgress = dailyLogs[0] ?? null;

    const lowStockMaterials = materials.filter((m) => m.currentStock <= m.minStockLevel);
    const overdueTasks = tasks.filter((t) => t.status !== 'Completed' && isOverdue(t.dueDate));
    const overduePayments = pendingPayments.filter((p) => p.status !== 'Paid' && isOverdue(p.dueDate));
    const openSafetyIssues = issues.filter(
      (i) => (i.status === 'Open' || i.status === 'In Progress') && (i.priority === 'Critical' || i.category === 'Safety Incident')
    );

    const alerts: ProjectAlert[] = [];
    lowStockMaterials.forEach((m) => {
      alerts.push({
        id: `lowstock_${m.id}`,
        severity: 'warning',
        title: `Low stock: ${m.name}`,
        detail: `${m.currentStock} ${m.unit} on site (min ${m.minStockLevel} ${m.unit})`,
        targetSection: 'materials',
      });
    });
    overduePayments.forEach((p) => {
      alerts.push({
        id: `overduepay_${p.id}`,
        severity: 'critical',
        title: `Overdue payment: ${p.partyName}`,
        detail: `Balance ₹${Math.max(0, p.totalDue - p.amountPaid).toLocaleString('en-IN')} due ${p.dueDate}`,
        targetSection: 'pending-payments',
      });
    });
    overdueTasks.forEach((t) => {
      alerts.push({
        id: `overduetask_${t.id}`,
        severity: 'warning',
        title: `Delayed task: ${t.name}`,
        detail: `${t.phase} — ${t.progressPercent}% complete`,
        targetSection: 'tasks',
      });
    });
    openSafetyIssues.forEach((i) => {
      alerts.push({
        id: `safety_${i.id}`,
        severity: 'critical',
        title: `Safety / Critical Issue: ${i.title}`,
        detail: `${i.category} assigned to ${i.assignedTo}`,
        targetSection: 'issues',
      });
    });

    const hasDemoData =
      Boolean(project?.demoDataSeeded) ||
      expenses.some((e) => e.isDemo) ||
      materials.some((m) => m.isDemo) ||
      customers.some((c) => c.isDemo);

    return {
      totalProjectBudget,
      totalProjectExpenses,
      expensesThisMonth,
      remainingBudget,
      budgetConsumedPercent,
      partner1: p1,
      partner2: p2,
      combinedOwnersInvestment,
      totalCustomerCollections,
      totalCustomerAgreementValue,
      totalCustomerOutstanding,
      currentCashBankBalance,
      accountBalances,
      outstandingVendorPayments,
      constructionCompletionPercent,
      todaysSiteProgress,
      lowStockMaterials,
      overdueTasks,
      overduePayments,
      openSafetyIssues,
      alerts,
      hasDemoData,
    };
  }, [
    project,
    expenses,
    budgets,
    investments,
    receipts,
    customers,
    accounts,
    accountTransactions,
    pendingPayments,
    tasks,
    dailyLogs,
    materials,
    issues,
  ]);

  return (
    <BuildTrackContext.Provider
      value={{
        user,
        authLoading,
        unauthorizedEmail,
        dataLoading,
        seeding,
        signInWithGoogle,
        logout,
        project,
        dailyLogs,
        expenses,
        investments,
        budgets,
        materials,
        inventoryMovements,
        workers,
        attendance,
        labourPayments,
        vendors,
        customers,
        receipts,
        tasks,
        accounts,
        accountTransactions,
        pendingPayments,
        documents,
        issues,
        auditLogs,
        metrics,
        createDocRecord,
        updateDocRecord,
        deleteDocRecord,
        writeAuditLog,
        loadDemoData,
        clearAllDemoData,
      }}
    >
      {children}
    </BuildTrackContext.Provider>
  );
}

export function useBuildTrack(): BuildTrackContextValue {
  const ctx = useContext(BuildTrackContext);
  if (!ctx) throw new Error('useBuildTrack must be used inside BuildTrackProvider');
  return ctx;
}
