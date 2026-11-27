import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  Filter,
  Printer,
  TrendingUp,
} from 'lucide-react';
import { useBuildTrack } from '../context/BuildTrackContext';
import {
  exportToCSV,
  formatDateIN,
  formatINR,
  formatINRCompact,
  formatMonthLabel,
} from '../utils/format';
import { btnPrimary, btnSecondary, inputClass, StatusText } from '../components/ui/Modal';

type ReportKey =
  | 'progress'
  | 'expenses'
  | 'partner-investment'
  | 'materials'
  | 'labour'
  | 'vendors'
  | 'customers'
  | 'budget-vs-actual'
  | 'cash-flow'
  | 'profit-loss';

interface ReportDef {
  id: ReportKey;
  label: string;
  description: string;
}

const REPORT_DEFS: ReportDef[] = [
  {
    id: 'expenses',
    label: 'Expenses & Category Breakdown',
    description: 'Total, monthly, and category-wise construction expenditure excluding voided entries.',
  },
  {
    id: 'partner-investment',
    label: 'Partner Investment & Share',
    description: 'Capital contributions, unreimbursed personal outlays, withdrawals, and equity share.',
  },
  {
    id: 'budget-vs-actual',
    label: 'Budget vs Actual',
    description: 'Estimated budgets compared against live actual expenditure across phases and categories.',
  },
  {
    id: 'cash-flow',
    label: 'Cash Flow Statement',
    description: 'Monthly inflows vs outflows across accounts, excluding neutral inter-account transfers.',
  },
  {
    id: 'profit-loss',
    label: 'Project Profit / Loss Estimate',
    description: 'Projected revenue from customer agreements vs total project budget and actual spend.',
  },
  {
    id: 'customers',
    label: 'Customer Collections & Dues',
    description: 'Unit-wise agreement values, received inflows, and remaining receivable balances.',
  },
  {
    id: 'vendors',
    label: 'Vendor & Contractor Outstanding',
    description: 'Supplier and contractor billing totals, settled amounts, and unpaid dues.',
  },
  {
    id: 'materials',
    label: 'Material Purchases & Usage',
    description: 'Procurement quantities, site consumption, current stock, and procurement cost.',
  },
  {
    id: 'labour',
    label: 'Labour Attendance & Wages',
    description: 'Worker attendance days, earned wages, advances, and payments disbursed.',
  },
  {
    id: 'progress',
    label: 'Construction Progress (Daily / Weekly / Monthly)',
    description: 'Site progress trajectory across daily logs, workforce headcount, and phase completion.',
  },
];

const CHART_COLORS = ['#D97706', '#0F172A', '#0284C7', '#059669', '#EA580C', '#6366F1', '#64748B', '#DC2626'];

export function ReportsPage() {
  const {
    project,
    metrics,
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
    accountTransactions,
    pendingPayments,
  } = useBuildTrack();

  const [activeReport, setActiveReport] = useState<ReportKey>('expenses');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [monthFilter, setMonthFilter] = useState('');
  const [progressGranularity, setProgressGranularity] = useState<'daily' | 'weekly' | 'monthly'>('daily');

  const p1Name = project?.partner1Name || 'Partner 1';
  const p2Name = project?.partner2Name || 'Partner 2';

  const matchesDate = (iso?: string) => {
    if (!iso) return true;
    const d = iso.slice(0, 10);
    if (monthFilter && !d.startsWith(monthFilter)) return false;
    if (fromDate && d < fromDate) return false;
    if (toDate && d > toDate) return false;
    return true;
  };

  // Filtered datasets
  const filteredExpenses = useMemo(
    () => expenses.filter((e) => e.status !== 'Voided' && matchesDate(e.date)),
    [expenses, fromDate, toDate, monthFilter]
  );

  const filteredInvestments = useMemo(
    () => investments.filter((i) => i.status !== 'Voided' && matchesDate(i.date)),
    [investments, fromDate, toDate, monthFilter]
  );

  const filteredReceipts = useMemo(
    () => receipts.filter((r) => r.status !== 'Voided' && matchesDate(r.receiptDate)),
    [receipts, fromDate, toDate, monthFilter]
  );

  const filteredLogs = useMemo(
    () => dailyLogs.filter((l) => matchesDate(l.date)).slice().sort((a, b) => a.date.localeCompare(b.date)),
    [dailyLogs, fromDate, toDate, monthFilter]
  );

  const filteredAccountTx = useMemo(
    () => accountTransactions.filter((t) => matchesDate(t.date)),
    [accountTransactions, fromDate, toDate, monthFilter]
  );

  const filteredAttendance = useMemo(
    () => attendance.filter((a) => matchesDate(a.date)),
    [attendance, fromDate, toDate, monthFilter]
  );

  const filteredLabourPayments = useMemo(
    () => labourPayments.filter((p) => matchesDate(p.date)),
    [labourPayments, fromDate, toDate, monthFilter]
  );

  const filteredMovements = useMemo(
    () => inventoryMovements.filter((m) => matchesDate(m.date)),
    [inventoryMovements, fromDate, toDate, monthFilter]
  );

  // 1. Expenses Analytics
  const expenseByCategory = useMemo(() => {
    const map: Record<string, { category: string; count: number; total: number }> = {};
    filteredExpenses.forEach((e) => {
      if (!map[e.category]) map[e.category] = { category: e.category, count: 0, total: 0 };
      map[e.category].count += 1;
      map[e.category].total += e.amount;
    });
    return Object.values(map).sort((a, b) => b.total - a.total);
  }, [filteredExpenses]);

  const expenseByMonth = useMemo(() => {
    const map: Record<string, number> = {};
    filteredExpenses.forEach((e) => {
      const m = e.date.slice(0, 7);
      map[m] = (map[m] || 0) + e.amount;
    });
    return Object.entries(map)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([ym, total]) => ({ month: formatMonthLabel(ym), ym, total }));
  }, [filteredExpenses]);

  const totalFilteredExpense = filteredExpenses.reduce((s, e) => s + e.amount, 0);

  // 2. Budget vs Actual
  const budgetVsActualRows = useMemo(() => {
    const activeExp = expenses.filter((e) => e.status !== 'Voided' && matchesDate(e.date));
    return budgets.map((b) => {
      const actual = activeExp
        .filter(
          (e) =>
            e.category.toLowerCase() === b.category.toLowerCase() ||
            e.category.toLowerCase() === b.name.toLowerCase()
        )
        .reduce((s, e) => s + e.amount, 0);
      const variance = b.estimatedAmount - actual;
      const pct = b.estimatedAmount > 0 ? Math.round((actual / b.estimatedAmount) * 1000) / 10 : 0;
      return {
        id: b.id,
        name: b.name,
        scope: b.scope,
        category: b.category,
        estimated: b.estimatedAmount,
        actual,
        variance,
        pct,
      };
    });
  }, [budgets, expenses, fromDate, toDate, monthFilter]);

  // 3. Cash Flow (excluding neutral Transfers)
  const cashFlowByMonth = useMemo(() => {
    const map: Record<string, { ym: string; inflow: number; outflow: number }> = {};
    filteredAccountTx.forEach((t) => {
      if (t.direction === 'Transfer') return;
      const ym = t.date.slice(0, 7);
      if (!map[ym]) map[ym] = { ym, inflow: 0, outflow: 0 };
      if (t.direction === 'Inflow') map[ym].inflow += t.amount;
      if (t.direction === 'Outflow') map[ym].outflow += t.amount;
    });
    return Object.values(map)
      .sort((a, b) => a.ym.localeCompare(b.ym))
      .map((row) => ({
        month: formatMonthLabel(row.ym),
        inflow: row.inflow,
        outflow: row.outflow,
        net: row.inflow - row.outflow,
      }));
  }, [filteredAccountTx]);

  const totalInflow = cashFlowByMonth.reduce((s, r) => s + r.inflow, 0);
  const totalOutflow = cashFlowByMonth.reduce((s, r) => s + r.outflow, 0);

  // 4. Customer Collection Report
  const customerReportRows = useMemo(() => {
    const activeRcps = receipts.filter((r) => r.status !== 'Voided' && matchesDate(r.receiptDate));
    return customers
      .filter((c) => c.status !== 'Cancelled')
      .map((c) => {
        const collected = activeRcps
          .filter((r) => r.customerId === c.id)
          .reduce((s, r) => s + r.amountReceived, 0);
        const outstanding = Math.max(0, c.agreementValue - collected);
        const pct = c.agreementValue > 0 ? Math.round((collected / c.agreementValue) * 1000) / 10 : 0;
        return {
          ...c,
          collected,
          outstanding,
          pct,
        };
      });
  }, [customers, receipts, fromDate, toDate, monthFilter]);

  // 5. Vendor Outstanding Report
  const vendorReportRows = useMemo(() => {
    const activeExp = expenses.filter((e) => e.status !== 'Voided' && matchesDate(e.date));
    return vendors.map((v) => {
      const vendorExp = activeExp.filter((e) => e.vendorId === v.id || e.vendorName === v.name);
      const billed = (v.openingBalance || 0) + vendorExp.reduce((s, e) => s + e.amount, 0);
      const paid = vendorExp
        .filter((e) => e.status === 'Paid')
        .reduce((s, e) => s + e.amount, 0);
      const pendingFromQueue = pendingPayments
        .filter((p) => p.partyName.toLowerCase() === v.name.toLowerCase() && p.status !== 'Paid')
        .reduce((s, p) => s + Math.max(0, p.totalDue - p.amountPaid), 0);
      const unpaidFromExp = vendorExp
        .filter((e) => e.status === 'Pending' || e.status === 'Partially Paid')
        .reduce((s, e) => s + e.amount, 0);
      const outstanding = Math.max(pendingFromQueue, unpaidFromExp + (v.openingBalance || 0));
      return {
        ...v,
        billed,
        paid,
        outstanding,
      };
    });
  }, [vendors, expenses, pendingPayments, fromDate, toDate, monthFilter]);

  // 6. Labour Report
  const labourReportRows = useMemo(() => {
    return workers.map((w) => {
      const wAtt = filteredAttendance.filter((a) => a.workerId === w.id);
      const daysPresent = wAtt.filter((a) => a.status === 'Present').length;
      const halfDays = wAtt.filter((a) => a.status === 'Half Day').length;
      const earned = wAtt.reduce((s, a) => s + a.earnedAmount, 0);
      const paid = filteredLabourPayments
        .filter((p) => p.workerId === w.id)
        .reduce((s, p) => s + p.amount, 0);
      const balance = earned - paid;
      return {
        ...w,
        daysPresent,
        halfDays,
        earned,
        paid,
        balance,
      };
    });
  }, [workers, filteredAttendance, filteredLabourPayments]);

  // 7. Construction Progress Chart Series (Daily / Weekly / Monthly)
  const progressSeries = useMemo(() => {
    if (progressGranularity === 'daily') {
      return filteredLogs.map((l) => ({
        label: formatDateIN(l.date),
        progress: l.progressPercent,
        workers: l.workersPresent,
        phase: l.phase,
      }));
    }
    if (progressGranularity === 'weekly') {
      const buckets: Record<string, { label: string; progressSum: number; workersSum: number; count: number }> = {};
      filteredLogs.forEach((l) => {
        const dt = new Date(l.date);
        const startOfWeek = new Date(dt);
        startOfWeek.setDate(dt.getDate() - dt.getDay());
        const key = startOfWeek.toISOString().slice(0, 10);
        if (!buckets[key]) {
          buckets[key] = { label: `Wk ${formatDateIN(key)}`, progressSum: 0, workersSum: 0, count: 0 };
        }
        buckets[key].progressSum = Math.max(buckets[key].progressSum, l.progressPercent);
        buckets[key].workersSum += l.workersPresent;
        buckets[key].count += 1;
      });
      return Object.entries(buckets)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([, b]) => ({
          label: b.label,
          progress: b.progressSum,
          workers: Math.round(b.workersSum / Math.max(1, b.count)),
        }));
    }
    const monthly: Record<string, { ym: string; maxProgress: number; workersSum: number; count: number }> = {};
    filteredLogs.forEach((l) => {
      const ym = l.date.slice(0, 7);
      if (!monthly[ym]) monthly[ym] = { ym, maxProgress: 0, workersSum: 0, count: 0 };
      monthly[ym].maxProgress = Math.max(monthly[ym].maxProgress, l.progressPercent);
      monthly[ym].workersSum += l.workersPresent;
      monthly[ym].count += 1;
    });
    return Object.values(monthly)
      .sort((a, b) => a.ym.localeCompare(b.ym))
      .map((m) => ({
        label: formatMonthLabel(m.ym),
        progress: m.maxProgress,
        workers: Math.round(m.workersSum / Math.max(1, m.count)),
      }));
  }, [filteredLogs, progressGranularity]);

  // 8. Profit / Loss Estimate
  const profitLossSummary = useMemo(() => {
    const projectedRevenue = metrics.totalCustomerAgreementValue;
    const collectedRevenue = metrics.totalCustomerCollections;
    const totalBudget = metrics.totalProjectBudget;
    const actualExpenses = metrics.totalProjectExpenses;
    const projectedNetProfit = projectedRevenue - totalBudget;
    const realizedCashMargin = collectedRevenue - actualExpenses;
    const projectedMarginPct = projectedRevenue > 0 ? Math.round((projectedNetProfit / projectedRevenue) * 1000) / 10 : 0;
    return {
      projectedRevenue,
      collectedRevenue,
      totalBudget,
      actualExpenses,
      projectedNetProfit,
      realizedCashMargin,
      projectedMarginPct,
    };
  }, [metrics]);

  // Export CSV handler based on active report
  const handleExportCSV = () => {
    const dateStamp = new Date().toISOString().slice(0, 10);
    switch (activeReport) {
      case 'expenses':
        exportToCSV(
          `BuildTrack_Expenses_Report_${dateStamp}`,
          ['Tx ID', 'Date', 'Category', 'Description', 'Vendor', 'Paid By', 'Method', 'Status', 'Amount (INR)'],
          filteredExpenses.map((e) => [
            e.txCode,
            formatDateIN(e.date),
            e.category,
            e.description,
            e.vendorName || '',
            e.paidBy,
            e.paymentMethod,
            e.status,
            e.amount,
          ])
        );
        break;
      case 'partner-investment':
        exportToCSV(
          `BuildTrack_Partner_Investments_${dateStamp}`,
          ['Date', 'Partner', 'Entry Kind', 'Type', 'Method', 'Account', 'Amount (INR)', 'Notes'],
          filteredInvestments.map((i) => [
            formatDateIN(i.date),
            i.partner === 'Partner 1' ? p1Name : p2Name,
            i.entryKind,
            i.investmentType,
            i.paymentMethod,
            i.accountName || '',
            i.amount,
            i.notes || '',
          ])
        );
        break;
      case 'budget-vs-actual':
        exportToCSV(
          `BuildTrack_Budget_vs_Actual_${dateStamp}`,
          ['Budget Item', 'Scope', 'Category', 'Estimated (INR)', 'Actual (INR)', 'Variance (INR)', 'Utilized %'],
          budgetVsActualRows.map((r) => [r.name, r.scope, r.category, r.estimated, r.actual, r.variance, `${r.pct}%`])
        );
        break;
      case 'cash-flow':
        exportToCSV(
          `BuildTrack_Cash_Flow_${dateStamp}`,
          ['Month', 'Inflows (INR)', 'Outflows (INR)', 'Net Cash Flow (INR)'],
          cashFlowByMonth.map((r) => [r.month, r.inflow, r.outflow, r.net])
        );
        break;
      case 'profit-loss':
        exportToCSV(
          `BuildTrack_Profit_Loss_Estimate_${dateStamp}`,
          ['Metric', 'Amount (INR)'],
          [
            ['Projected Revenue (Total Customer Agreements)', profitLossSummary.projectedRevenue],
            ['Realized Customer Collections', profitLossSummary.collectedRevenue],
            ['Total Project Budget', profitLossSummary.totalBudget],
            ['Actual Project Expenses', profitLossSummary.actualExpenses],
            ['Projected Net Profit (Agreements - Budget)', profitLossSummary.projectedNetProfit],
            ['Realized Cash Margin (Collections - Actual Spend)', profitLossSummary.realizedCashMargin],
          ]
        );
        break;
      case 'customers':
        exportToCSV(
          `BuildTrack_Customer_Collections_${dateStamp}`,
          ['Unit', 'Customer', 'Property Type', 'Agreement Value (INR)', 'Collected (INR)', 'Outstanding (INR)', 'Collection %'],
          customerReportRows.map((r) => [
            r.unitNumber,
            r.fullName,
            r.propertyType,
            r.agreementValue,
            r.collected,
            r.outstanding,
            `${r.pct}%`,
          ])
        );
        break;
      case 'vendors':
        exportToCSV(
          `BuildTrack_Vendor_Outstanding_${dateStamp}`,
          ['Vendor', 'Type', 'Contact', 'Total Billed (INR)', 'Paid (INR)', 'Outstanding (INR)'],
          vendorReportRows.map((v) => [v.name, v.vendorType, v.contactPerson, v.billed, v.paid, v.outstanding])
        );
        break;
      case 'materials':
        exportToCSV(
          `BuildTrack_Materials_Report_${dateStamp}`,
          ['Material', 'Category', 'Unit', 'Required', 'Purchased', 'Used', 'Current Stock', 'Remaining to Procure', 'Total Cost (INR)'],
          materials.map((m) => [
            m.name,
            m.category,
            m.unit,
            m.requiredQty,
            m.purchasedQty,
            m.usedQty,
            m.currentStock,
            Math.max(0, m.requiredQty - m.currentStock),
            m.totalPurchaseCost,
          ])
        );
        break;
      case 'labour':
        exportToCSV(
          `BuildTrack_Labour_Expenses_${dateStamp}`,
          ['Worker', 'Category', 'Daily Wage (INR)', 'Present Days', 'Half Days', 'Earned (INR)', 'Paid (INR)', 'Balance (INR)'],
          labourReportRows.map((w) => [
            w.name,
            w.workCategory,
            w.dailyWage,
            w.daysPresent,
            w.halfDays,
            w.earned,
            w.paid,
            w.balance,
          ])
        );
        break;
      case 'progress':
        exportToCSV(
          `BuildTrack_Construction_Progress_${dateStamp}`,
          ['Date', 'Phase', 'Supervisor', 'Workers Present', 'Progress %', 'Work Completed'],
          filteredLogs.map((l) => [
            formatDateIN(l.date),
            l.phase,
            l.supervisor,
            l.workersPresent,
            `${l.progressPercent}%`,
            l.workCompleted,
          ])
        );
        break;
    }
  };

  const activeDef = REPORT_DEFS.find((d) => d.id === activeReport)!;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 no-print">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Reports & Analytics</h1>
          <p className="text-xs text-slate-500 mt-1">
            Live project financial statements, operational progress reports, CSV exports, and printable summaries.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={handleExportCSV} className={btnSecondary}>
            <Download className="w-3.5 h-3.5" />
            Export CSV / Excel
          </button>
          <button type="button" onClick={() => window.print()} className={btnPrimary}>
            <Printer className="w-3.5 h-3.5" />
            Print Report
          </button>
        </div>
      </div>

      {/* Report Selector Tabs + Date Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4 no-print">
        <div className="flex flex-wrap gap-1.5">
          {REPORT_DEFS.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setActiveReport(r.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                activeReport === r.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-end gap-3">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 mr-1 pb-2">
            <Filter className="w-3.5 h-3.5" />
            Period Filters:
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Month</label>
            <input
              type="month"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className={`${inputClass} !py-1.5 !text-xs w-40`}
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">From Date</label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className={`${inputClass} !py-1.5 !text-xs w-36`}
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">To Date</label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className={`${inputClass} !py-1.5 !text-xs w-36`}
            />
          </div>
          {(monthFilter || fromDate || toDate) && (
            <button
              type="button"
              onClick={() => {
                setMonthFilter('');
                setFromDate('');
                setToDate('');
              }}
              className="text-xs font-medium text-amber-700 hover:text-amber-900 pb-2 px-2"
            >
              Reset Dates
            </button>
          )}
        </div>
      </div>

      {/* Printable Report Canvas */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        {/* Report Title Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <div className="text-xs font-semibold text-amber-700">{project?.name || 'BuildTrack Project'}</div>
            <h2 className="text-lg font-bold text-slate-900 mt-0.5">{activeDef.label}</h2>
            <p className="text-xs text-slate-500 mt-0.5">{activeDef.description}</p>
          </div>
          <div className="text-right text-xs text-slate-500 font-mono tabular-nums">
            <div>Generated: {formatDateIN(new Date().toISOString().slice(0, 10))}</div>
            <div>
              Period:{' '}
              {monthFilter
                ? formatMonthLabel(monthFilter)
                : fromDate || toDate
                  ? `${fromDate ? formatDateIN(fromDate) : 'Start'} – ${toDate ? formatDateIN(toDate) : 'Today'}`
                  : 'All Time'}
            </div>
          </div>
        </div>

        {/* REPORT 1: EXPENSES */}
        {activeReport === 'expenses' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80">
                <div className="text-xs text-slate-500">Total Filtered Expenses</div>
                <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                  {formatINR(totalFilteredExpense)}
                </div>
                <div className="text-xs text-slate-500 mt-1">{filteredExpenses.length} active entries</div>
              </div>
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80">
                <div className="text-xs text-slate-500">Top Expense Category</div>
                <div className="text-xl font-bold text-slate-900 mt-1">
                  {expenseByCategory[0]?.category || '—'}
                </div>
                <div className="text-xs font-mono tabular-nums text-slate-500 mt-1">
                  {expenseByCategory[0] ? formatINR(expenseByCategory[0].total) : '₹0'}
                </div>
              </div>
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80">
                <div className="text-xs text-slate-500">Budget Consumed (Project-Wide)</div>
                <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                  {metrics.budgetConsumedPercent}%
                </div>
                <div className="text-xs font-mono tabular-nums text-slate-500 mt-1">
                  Remaining {formatINR(metrics.remainingBudget)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="border border-slate-200 rounded-xl p-4">
                <h3 className="text-xs font-semibold text-slate-900 mb-3">Monthly Expense Trend</h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={expenseByMonth}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} />
                      <YAxis tickFormatter={(v) => formatINRCompact(v)} tick={{ fontSize: 11, fill: '#64748B' }} />
                      <Tooltip formatter={(v) => formatINR(Number(v ?? 0))} />
                      <Bar dataKey="total" name="Expenses" fill="#D97706" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <div className="border border-slate-200 rounded-xl p-4">
                <h3 className="text-xs font-semibold text-slate-900 mb-3">Category Share</h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={expenseByCategory.slice(0, 8)}
                        dataKey="total"
                        nameKey="category"
                        cx="50%"
                        cy="50%"
                        outerRadius={88}
                        innerRadius={45}
                      >
                        {expenseByCategory.slice(0, 8).map((_, idx) => (
                          <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(v) => formatINR(Number(v ?? 0))} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3 text-right">Transactions</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3 text-right">Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {expenseByCategory.map((c) => (
                    <tr key={c.category}>
                      <td className="px-4 py-2.5 font-medium text-slate-900">{c.category}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">{c.count}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatINR(c.total)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">
                        {totalFilteredExpense > 0 ? `${((c.total / totalFilteredExpense) * 100).toFixed(1)}%` : '0%'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* REPORT 2: PARTNER INVESTMENT */}
        {activeReport === 'partner-investment' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80">
                <div className="text-xs text-slate-500">{p1Name} Net Capital</div>
                <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                  {formatINR(metrics.partner1.netCapitalInvested)}
                </div>
                <div className="text-xs text-slate-500 mt-1">
                  Share: {metrics.partner1.sharePercent}% · Unreimbursed Personal: {formatINR(metrics.partner1.unreimbursedPersonal)}
                </div>
              </div>
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80">
                <div className="text-xs text-slate-500">{p2Name} Net Capital</div>
                <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                  {formatINR(metrics.partner2.netCapitalInvested)}
                </div>
                <div className="text-xs text-slate-500 mt-1">
                  Share: {metrics.partner2.sharePercent}% · Unreimbursed Personal: {formatINR(metrics.partner2.unreimbursedPersonal)}
                </div>
              </div>
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80">
                <div className="text-xs text-slate-500">Combined Owners Capital</div>
                <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                  {formatINR(metrics.combinedOwnersInvestment)}
                </div>
                <div className="text-xs text-slate-500 mt-1">Reimbursements strictly excluded from capital</div>
              </div>
            </div>

            <div className="h-64 border border-slate-200 rounded-xl p-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={[
                    {
                      name: p1Name,
                      Capital: metrics.partner1.capitalContributions,
                      PersonalOutlay: metrics.partner1.personalPayments,
                      Reimbursed: metrics.partner1.reimbursements,
                      NetInvested: metrics.partner1.netCapitalInvested,
                    },
                    {
                      name: p2Name,
                      Capital: metrics.partner2.capitalContributions,
                      PersonalOutlay: metrics.partner2.personalPayments,
                      Reimbursed: metrics.partner2.reimbursements,
                      NetInvested: metrics.partner2.netCapitalInvested,
                    },
                  ]}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#334155' }} />
                  <YAxis tickFormatter={(v) => formatINRCompact(v)} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip formatter={(v) => formatINR(Number(v ?? 0))} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="Capital" name="Direct Capital" fill="#0F172A" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="PersonalOutlay" name="Personal Outlays" fill="#D97706" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Reimbursed" name="Reimbursements" fill="#64748B" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="NetInvested" name="Net Invested" fill="#059669" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Partner</th>
                    <th className="px-4 py-3">Entry Kind</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Method</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredInvestments.map((i) => (
                    <tr key={i.id}>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-slate-600">{formatDateIN(i.date)}</td>
                      <td className="px-4 py-2.5 font-medium text-slate-900">
                        {i.partner === 'Partner 1' ? p1Name : p2Name}
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">{i.entryKind}</td>
                      <td className="px-4 py-2.5 text-slate-600">{i.investmentType}</td>
                      <td className="px-4 py-2.5 text-slate-600">{i.paymentMethod}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatINR(i.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* REPORT 3: BUDGET VS ACTUAL */}
        {activeReport === 'budget-vs-actual' && (
          <div className="space-y-6">
            <div className="h-72 border border-slate-200 rounded-xl p-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={budgetVsActualRows}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis tickFormatter={(v) => formatINRCompact(v)} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip formatter={(v) => formatINR(Number(v ?? 0))} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="estimated" name="Estimated Budget" fill="#94A3B8" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="actual" name="Actual Expense" fill="#D97706" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="px-4 py-3">Budget Head</th>
                    <th className="px-4 py-3">Scope</th>
                    <th className="px-4 py-3 text-right">Estimated</th>
                    <th className="px-4 py-3 text-right">Actual</th>
                    <th className="px-4 py-3 text-right">Variance</th>
                    <th className="px-4 py-3 text-right">Consumed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {budgetVsActualRows.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-2.5 font-medium text-slate-900">{r.name}</td>
                      <td className="px-4 py-2.5 text-slate-600">{r.scope} · {r.category}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatINR(r.estimated)}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold">{formatINR(r.actual)}</td>
                      <td
                        className={`px-4 py-2.5 text-right font-mono tabular-nums font-semibold ${
                          r.variance < 0 ? 'text-red-700' : 'text-emerald-700'
                        }`}
                      >
                        {formatINR(r.variance)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{r.pct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* REPORT 4: CASH FLOW */}
        {activeReport === 'cash-flow' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80">
                <div className="text-xs text-slate-500">Total Cash Inflows</div>
                <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
                  {formatINR(totalInflow)}
                </div>
              </div>
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80">
                <div className="text-xs text-slate-500">Total Cash Outflows</div>
                <div className="text-xl font-bold font-mono tabular-nums text-red-700 mt-1">
                  {formatINR(totalOutflow)}
                </div>
              </div>
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80">
                <div className="text-xs text-slate-500">Net Period Cash Flow</div>
                <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                  {formatINR(totalInflow - totalOutflow)}
                </div>
              </div>
            </div>

            <div className="h-72 border border-slate-200 rounded-xl p-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={cashFlowByMonth}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis tickFormatter={(v) => formatINRCompact(v)} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip formatter={(v) => formatINR(Number(v ?? 0))} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="inflow" name="Inflows" fill="#059669" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="outflow" name="Outflows" fill="#DC2626" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="px-4 py-3">Month</th>
                    <th className="px-4 py-3 text-right">Inflows</th>
                    <th className="px-4 py-3 text-right">Outflows</th>
                    <th className="px-4 py-3 text-right">Net Cash Flow</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {cashFlowByMonth.map((r) => (
                    <tr key={r.month}>
                      <td className="px-4 py-2.5 font-medium text-slate-900">{r.month}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-emerald-700">
                        {formatINR(r.inflow)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-red-700">
                        {formatINR(r.outflow)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatINR(r.net)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* REPORT 5: PROFIT / LOSS ESTIMATE */}
        {activeReport === 'profit-loss' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80">
                <div className="text-xs text-slate-500">Total Agreement Revenue</div>
                <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
                  {formatINR(profitLossSummary.projectedRevenue)}
                </div>
              </div>
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80">
                <div className="text-xs text-slate-500">Total Project Budget</div>
                <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
                  {formatINR(profitLossSummary.totalBudget)}
                </div>
              </div>
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80">
                <div className="text-xs text-slate-500">Projected Net Profit</div>
                <div
                  className={`text-lg font-bold font-mono tabular-nums mt-1 ${
                    profitLossSummary.projectedNetProfit >= 0 ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {formatINR(profitLossSummary.projectedNetProfit)}
                </div>
                <div className="text-xs text-slate-500 mt-0.5">Est. Margin: {profitLossSummary.projectedMarginPct}%</div>
              </div>
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80">
                <div className="text-xs text-slate-500">Realized Collections vs Spend</div>
                <div
                  className={`text-lg font-bold font-mono tabular-nums mt-1 ${
                    profitLossSummary.realizedCashMargin >= 0 ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {formatINR(profitLossSummary.realizedCashMargin)}
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Collected {formatINRCompact(profitLossSummary.collectedRevenue)} vs Spent{' '}
                  {formatINRCompact(profitLossSummary.actualExpenses)}
                </div>
              </div>
            </div>

            <div className="h-64 border border-slate-200 rounded-xl p-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={[
                    { name: 'Projected Revenue', amount: profitLossSummary.projectedRevenue },
                    { name: 'Project Budget', amount: profitLossSummary.totalBudget },
                    { name: 'Collected Revenue', amount: profitLossSummary.collectedRevenue },
                    { name: 'Actual Spend', amount: profitLossSummary.actualExpenses },
                    { name: 'Projected Profit', amount: profitLossSummary.projectedNetProfit },
                  ]}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis tickFormatter={(v) => formatINRCompact(v)} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip formatter={(v) => formatINR(Number(v ?? 0))} />
                  <Bar dataKey="amount" name="Amount (INR)" fill="#0F172A" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="border border-slate-200 rounded-xl p-4 bg-slate-50 text-xs text-slate-700 space-y-2">
              <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-amber-600" />
                Partner Profit Distribution Preview (Based on Net Capital Share)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="bg-white border border-slate-200 rounded-lg p-3">
                  <div className="font-semibold text-slate-900">{p1Name} ({metrics.partner1.sharePercent}%)</div>
                  <div className="font-mono tabular-nums text-sm font-bold text-emerald-700 mt-1">
                    {formatINR(Math.round((profitLossSummary.projectedNetProfit * metrics.partner1.sharePercent) / 100))}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-3">
                  <div className="font-semibold text-slate-900">{p2Name} ({metrics.partner2.sharePercent}%)</div>
                  <div className="font-mono tabular-nums text-sm font-bold text-emerald-700 mt-1">
                    {formatINR(Math.round((profitLossSummary.projectedNetProfit * metrics.partner2.sharePercent) / 100))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* REPORT 6: CUSTOMER COLLECTIONS */}
        {activeReport === 'customers' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80">
                <div className="text-xs text-slate-500">Total Agreement Value</div>
                <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                  {formatINR(metrics.totalCustomerAgreementValue)}
                </div>
              </div>
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80">
                <div className="text-xs text-slate-500">Filtered Collections</div>
                <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
                  {formatINR(filteredReceipts.reduce((s, r) => s + r.amountReceived, 0))}
                </div>
              </div>
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80">
                <div className="text-xs text-slate-500">Remaining Receivable</div>
                <div className="text-xl font-bold font-mono tabular-nums text-amber-700 mt-1">
                  {formatINR(metrics.totalCustomerOutstanding)}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="px-4 py-3">Unit</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3 text-right">Agreement Value</th>
                    <th className="px-4 py-3 text-right">Collected</th>
                    <th className="px-4 py-3 text-right">Outstanding</th>
                    <th className="px-4 py-3 text-right">Collected %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {customerReportRows.map((c) => (
                    <tr key={c.id}>
                      <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">{c.unitNumber}</td>
                      <td className="px-4 py-2.5 font-medium text-slate-900">{c.fullName}</td>
                      <td className="px-4 py-2.5 text-slate-600">{c.propertyType}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatINR(c.agreementValue)}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-emerald-700 font-semibold">
                        {formatINR(c.collected)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-amber-700 font-semibold">
                        {formatINR(c.outstanding)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{c.pct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* REPORT 7: VENDOR OUTSTANDING */}
        {activeReport === 'vendors' && (
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <tr>
                  <th className="px-4 py-3">Vendor / Contractor</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3 text-right">Total Billed</th>
                  <th className="px-4 py-3 text-right">Paid</th>
                  <th className="px-4 py-3 text-right">Outstanding</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {vendorReportRows.map((v) => (
                  <tr key={v.id}>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{v.name}</td>
                    <td className="px-4 py-2.5 text-slate-600">{v.vendorType}</td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {v.contactPerson} · {v.phone}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatINR(v.billed)}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-emerald-700">{formatINR(v.paid)}</td>
                    <td
                      className={`px-4 py-2.5 text-right font-mono tabular-nums font-semibold ${
                        v.outstanding > 0 ? 'text-red-700' : 'text-slate-600'
                      }`}
                    >
                      {formatINR(v.outstanding)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* REPORT 8: MATERIALS */}
        {activeReport === 'materials' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80">
                <div className="text-xs text-slate-500">Tracked Material Lines</div>
                <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">{materials.length}</div>
              </div>
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80">
                <div className="text-xs text-slate-500">Total Procurement Value</div>
                <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                  {formatINR(materials.reduce((s, m) => s + m.totalPurchaseCost, 0))}
                </div>
              </div>
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80">
                <div className="text-xs text-slate-500">Filtered Movement Logs</div>
                <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                  {filteredMovements.length}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="px-4 py-3">Material</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3 text-right">Required</th>
                    <th className="px-4 py-3 text-right">Purchased</th>
                    <th className="px-4 py-3 text-right">Used</th>
                    <th className="px-4 py-3 text-right">Current Stock</th>
                    <th className="px-4 py-3 text-right">Remaining to Procure</th>
                    <th className="px-4 py-3 text-right">Total Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {materials.map((m) => (
                    <tr key={m.id}>
                      <td className="px-4 py-2.5 font-medium text-slate-900">{m.name}</td>
                      <td className="px-4 py-2.5 text-slate-600">{m.category}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                        {m.requiredQty} {m.unit}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                        {m.purchasedQty} {m.unit}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                        {m.usedQty} {m.unit}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold">
                        {m.currentStock} {m.unit}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-amber-700 font-semibold">
                        {Math.max(0, m.requiredQty - m.currentStock)} {m.unit}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                        {formatINR(m.totalPurchaseCost)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* REPORT 9: LABOUR */}
        {activeReport === 'labour' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80">
                <div className="text-xs text-slate-500">Total Earned (Filtered Period)</div>
                <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                  {formatINR(labourReportRows.reduce((s, w) => s + w.earned, 0))}
                </div>
              </div>
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80">
                <div className="text-xs text-slate-500">Total Paid (Filtered Period)</div>
                <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
                  {formatINR(labourReportRows.reduce((s, w) => s + w.paid, 0))}
                </div>
              </div>
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80">
                <div className="text-xs text-slate-500">Net Wage Balance</div>
                <div className="text-xl font-bold font-mono tabular-nums text-amber-700 mt-1">
                  {formatINR(labourReportRows.reduce((s, w) => s + w.balance, 0))}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="px-4 py-3">Worker</th>
                    <th className="px-4 py-3">Trade</th>
                    <th className="px-4 py-3 text-right">Daily Wage</th>
                    <th className="px-4 py-3 text-right">Present</th>
                    <th className="px-4 py-3 text-right">Half Day</th>
                    <th className="px-4 py-3 text-right">Earned</th>
                    <th className="px-4 py-3 text-right">Paid</th>
                    <th className="px-4 py-3 text-right">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {labourReportRows.map((w) => (
                    <tr key={w.id}>
                      <td className="px-4 py-2.5 font-medium text-slate-900">{w.name}</td>
                      <td className="px-4 py-2.5 text-slate-600">{w.workCategory}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatINR(w.dailyWage)}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{w.daysPresent}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{w.halfDays}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatINR(w.earned)}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-emerald-700">{formatINR(w.paid)}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold">
                        {formatINR(w.balance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* REPORT 10: CONSTRUCTION PROGRESS */}
        {activeReport === 'progress' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 no-print">
              <div className="flex items-center gap-1.5 text-xs text-slate-600">
                <BarChart3 className="w-4 h-4 text-amber-600" />
                Grouping:
              </div>
              <div className="flex items-center gap-1.5">
                {(['daily', 'weekly', 'monthly'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setProgressGranularity(g)}
                    className={`px-3 py-1 rounded-lg text-xs font-medium capitalize ${
                      progressGranularity === g
                        ? 'bg-amber-600 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            <div className="h-72 border border-slate-200 rounded-xl p-4">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={progressSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis yAxisId="left" domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line
                    yAxisId="left"
                    type="monotone"
                    dataKey="progress"
                    name="Completion %"
                    stroke="#D97706"
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="workers"
                    name="Workers on Site"
                    stroke="#0F172A"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Phase</th>
                    <th className="px-4 py-3">Supervisor</th>
                    <th className="px-4 py-3 text-right">Workers</th>
                    <th className="px-4 py-3 text-right">Progress</th>
                    <th className="px-4 py-3">Work Completed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLogs.map((l) => (
                    <tr key={l.id}>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {formatDateIN(l.date)}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-900 whitespace-nowrap">{l.phase}</td>
                      <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">{l.supervisor}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{l.workersPresent}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold">
                        <StatusText status={`${l.progressPercent}%`} tone="info" />
                      </td>
                      <td className="px-4 py-2.5 text-slate-700 max-w-md">{l.workCompleted}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Footer note */}
        <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
          <span className="flex items-center gap-1.5">
            <FileSpreadsheet className="w-3.5 h-3.5" />
            BuildTrack Live Analytical Engine — Figures calculated directly from Firestore records
          </span>
          <span>Currency: INR (₹) · Date Format: DD/MM/YYYY</span>
        </div>
      </div>
    </div>
  );
}
