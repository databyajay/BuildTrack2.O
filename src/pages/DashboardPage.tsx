import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  HardHat,
  Package,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useBuildTrack } from '../context/BuildTrackContext';
import type { NavSectionId } from '../types/buildtrack';
import { formatDateIN, formatINR, formatINRCompact, formatMonthLabel } from '../utils/format';
import { StatusText } from '../components/ui/Modal';

const CHART_COLORS = ['#D97706', '#0F172A', '#334155', '#0D9488', '#2563EB', '#EA580C', '#64748B', '#059669'];

export function DashboardPage({ onNavigate }: { onNavigate: (s: NavSectionId) => void }) {
  const {
    project,
    metrics,
    expenses,
    budgets,
    tasks,
    dailyLogs,
    receipts,
    accountTransactions,
  } = useBuildTrack();

  const activeExpenses = useMemo(() => expenses.filter((e) => e.status !== 'Voided'), [expenses]);
  const activeReceipts = useMemo(() => receipts.filter((r) => r.status !== 'Voided'), [receipts]);

  // 1. Monthly Expense Chart Data
  const monthlyExpenseData = useMemo(() => {
    const map: Record<string, number> = {};
    activeExpenses.forEach((e) => {
      const m = (e.date || '').slice(0, 7);
      if (m) map[m] = (map[m] || 0) + e.amount;
    });
    return Object.entries(map)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([ym, amount]) => ({ month: formatMonthLabel(ym), amount }));
  }, [activeExpenses]);

  // 2. Expense Breakdown by Category
  const categoryBreakdown = useMemo(() => {
    const map: Record<string, number> = {};
    activeExpenses.forEach((e) => {
      map[e.category] = (map[e.category] || 0) + e.amount;
    });
    return Object.entries(map)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);
  }, [activeExpenses]);

  // 3. Owner-wise Investment Comparison
  const ownerComparisonData = useMemo(
    () => [
      {
        partner: project?.partner1Name || 'Partner 1',
        capital: metrics.partner1.capitalContributions,
        unreimbursedPersonal: metrics.partner1.unreimbursedPersonal,
        netCapital: metrics.partner1.netCapitalInvested,
      },
      {
        partner: project?.partner2Name || 'Partner 2',
        capital: metrics.partner2.capitalContributions,
        unreimbursedPersonal: metrics.partner2.unreimbursedPersonal,
        netCapital: metrics.partner2.netCapitalInvested,
      },
    ],
    [project, metrics.partner1, metrics.partner2]
  );

  // 4. Budget vs Actual Chart
  const budgetVsActualData = useMemo(() => {
    return budgets.slice(0, 8).map((b) => {
      const actual = activeExpenses
        .filter((e) => {
          const cat = e.category.toLowerCase();
          const bCat = b.category.toLowerCase();
          if (bCat === 'rcc') return ['cement', 'sand', 'aggregate', 'contractor'].includes(cat);
          if (bCat === 'brickwork') return cat === 'bricks';
          if (bCat === 'labour') return ['labour', 'permissions', 'architect', 'engineer', 'safety'].includes(cat);
          return cat === bCat;
        })
        .reduce((s, e) => s + e.amount, 0);
      return {
        name: b.category,
        Budget: b.estimatedAmount,
        Actual: actual,
      };
    });
  }, [budgets, activeExpenses]);

  // 5. Construction Progress by Phase
  const phaseProgressData = useMemo(() => {
    const map: Record<string, { sum: number; count: number }> = {};
    tasks.forEach((t) => {
      if (!map[t.phase]) map[t.phase] = { sum: 0, count: 0 };
      map[t.phase].sum += t.progressPercent;
      map[t.phase].count += 1;
    });
    return Object.entries(map).map(([phase, v]) => ({
      phase,
      progress: Math.round(v.sum / v.count),
    }));
  }, [tasks]);

  // 6. Cash Inflow vs Outflow Chart (Transfers excluded!)
  const cashFlowData = useMemo(() => {
    const map: Record<string, { inflow: number; outflow: number }> = {};
    accountTransactions.forEach((tx) => {
      if (tx.direction === 'Transfer') return;
      const ym = (tx.date || '').slice(0, 7);
      if (!ym) return;
      if (!map[ym]) map[ym] = { inflow: 0, outflow: 0 };
      if (tx.direction === 'Inflow') map[ym].inflow += tx.amount;
      if (tx.direction === 'Outflow') map[ym].outflow += tx.amount;
    });
    return Object.entries(map)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([ym, v]) => ({ month: formatMonthLabel(ym), Inflow: v.inflow, Outflow: v.outflow }));
  }, [accountTransactions]);

  const upcomingTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.status !== 'Completed')
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
        .slice(0, 5),
    [tasks]
  );

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Executive Overview</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Live financial and site telemetry calculated directly from Firestore ledgers
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('daily-progress')}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            Log Site Progress
          </button>
          <button
            type="button"
            onClick={() => onNavigate('expenses')}
            className="px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg transition-colors whitespace-nowrap"
          >
            Add Expense
          </button>
        </div>
      </div>

      {/* Primary KPI Grid (All 11 Required Metrics) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Total Project Budget"
          value={formatINR(metrics.totalProjectBudget)}
          subtext={`${metrics.budgetConsumedPercent}% consumed · Remaining ${formatINRCompact(metrics.remainingBudget)}`}
          onClick={() => onNavigate('budget')}
        />
        <KpiCard
          label="Total Project Expenses"
          value={formatINR(metrics.totalProjectExpenses)}
          subtext={`This month: ${formatINR(metrics.expensesThisMonth)}`}
          accent="amber"
          onClick={() => onNavigate('expenses')}
        />
        <KpiCard
          label="Total Owners Investment"
          value={formatINR(metrics.combinedOwnersInvestment)}
          subtext={`P1 ${metrics.partner1.sharePercent}% · P2 ${metrics.partner2.sharePercent}%`}
          onClick={() => onNavigate('owners-investment')}
        />
        <KpiCard
          label="Total Customer Collections"
          value={formatINR(metrics.totalCustomerCollections)}
          subtext={`Outstanding: ${formatINRCompact(metrics.totalCustomerOutstanding)}`}
          accent="emerald"
          onClick={() => onNavigate('receipts')}
        />
        <KpiCard
          label="Current Cash & Bank Balance"
          value={formatINR(metrics.currentCashBankBalance)}
          subtext="Combined across Cash, Bank, UPI & Imprest"
          onClick={() => onNavigate('cash-bank')}
        />
        <KpiCard
          label="Remaining Budget"
          value={formatINR(metrics.remainingBudget)}
          subtext={metrics.remainingBudget < 0 ? 'Over total project budget' : 'Available project headroom'}
          accent={metrics.remainingBudget < 0 ? 'danger' : undefined}
          onClick={() => onNavigate('budget')}
        />
        <KpiCard
          label="Outstanding Vendor Payments"
          value={formatINR(metrics.outstandingVendorPayments)}
          subtext={`${metrics.overduePayments.length} overdue payable(s)`}
          accent={metrics.outstandingVendorPayments > 0 ? 'amber' : undefined}
          onClick={() => onNavigate('pending-payments')}
        />
        <KpiCard
          label="Construction Completion"
          value={`${metrics.constructionCompletionPercent}%`}
          subtext={
            metrics.todaysSiteProgress
              ? `Latest log: ${formatDateIN(metrics.todaysSiteProgress.date)} (${metrics.todaysSiteProgress.phase})`
              : 'No site log recorded yet'
          }
          onClick={() => onNavigate('daily-progress')}
        />
      </div>

      {/* Today's Site Progress Banner Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-10 h-10 rounded-lg bg-slate-900 text-amber-400 flex items-center justify-center shrink-0">
            <HardHat className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-slate-900">Today&apos;s / Latest Site Progress</span>
              {metrics.todaysSiteProgress && (
                <>
                  <span>·</span>
                  <span>{formatDateIN(metrics.todaysSiteProgress.date)}</span>
                  <span>·</span>
                  <span>{metrics.todaysSiteProgress.phase}</span>
                  <span>·</span>
                  <span className="font-mono tabular-nums">{metrics.todaysSiteProgress.workersPresent} workers on site</span>
                </>
              )}
            </div>
            <p className="text-sm text-slate-700 mt-1 line-clamp-2">
              {metrics.todaysSiteProgress?.workCompleted ||
                'No daily site progress logged yet. Record today’s completed work, manpower, and site photographs.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('daily-progress')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 hover:text-amber-800 whitespace-nowrap shrink-0"
        >
          View Site Logs
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Charts Row 1: Monthly Expenses + Expense Breakdown by Category */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Monthly Expense Trend</h2>
              <p className="text-xs text-slate-500">Total active project expenditures grouped by month (INR)</p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {formatINR(metrics.totalProjectExpenses)}
            </span>
          </div>
          <div className="h-64">
            {monthlyExpenseData.length === 0 ? (
              <ChartEmpty label="Add expense records to view monthly spending trend." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyExpenseData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis
                    tickFormatter={(v) => formatINRCompact(v)}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                    width={72}
                  />
                  <Tooltip formatter={(val: unknown) => formatINR(Number(val))} />
                  <Bar dataKey="amount" name="Expenses" fill="#D97706" radius={[4, 4, 0, 0]} maxBarSize={44} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-900">Expense Breakdown by Category</h2>
            <p className="text-xs text-slate-500">Top cost heads across active transactions</p>
          </div>
          <div className="h-64">
            {categoryBreakdown.length === 0 ? (
              <ChartEmpty label="No expense categories recorded." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryBreakdown}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="48%"
                    innerRadius={48}
                    outerRadius={80}
                    paddingAngle={2}
                  >
                    {categoryBreakdown.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val: unknown) => formatINR(Number(val))} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Charts Row 2: Owner-wise Investment + Cash Inflow vs Outflow */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Owner-wise Investment Comparison</h2>
              <p className="text-xs text-slate-500">Direct capital contributions vs net deployed capital</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('owners-investment')}
              className="text-xs font-medium text-amber-700 hover:underline"
            >
              Ledger
            </button>
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ownerComparisonData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="partner" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={(v) => formatINRCompact(v)}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  width={72}
                />
                <Tooltip formatter={(val: unknown) => formatINR(Number(val))} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="capital" name="Capital Contributions" fill="#0F172A" radius={[4, 4, 0, 0]} maxBarSize={44} />
                <Bar dataKey="netCapital" name="Net Invested Capital" fill="#D97706" radius={[4, 4, 0, 0]} maxBarSize={44} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Cash Inflow vs Outflow</h2>
              <p className="text-xs text-slate-500">Excludes inter-account transfers to prevent double counting</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('cash-bank')}
              className="text-xs font-medium text-amber-700 hover:underline"
            >
              Accounts
            </button>
          </div>
          <div className="h-60">
            {cashFlowData.length === 0 ? (
              <ChartEmpty label="Record account inflows and outflows to view cash flow." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={cashFlowData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis
                    tickFormatter={(v) => formatINRCompact(v)}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                    width={72}
                  />
                  <Tooltip formatter={(val: unknown) => formatINR(Number(val))} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="Inflow" fill="#16A34A" radius={[4, 4, 0, 0]} maxBarSize={36} />
                  <Bar dataKey="Outflow" fill="#DC2626" radius={[4, 4, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Charts Row 3: Budget vs Actual + Construction Progress by Phase */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Budget vs Actual Spending</h2>
              <p className="text-xs text-slate-500">Allocated estimates compared against actual ledger expenses</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('budget')}
              className="text-xs font-medium text-amber-700 hover:underline"
            >
              Plan Budget
            </button>
          </div>
          <div className="h-60">
            {budgetVsActualData.length === 0 ? (
              <ChartEmpty label="Configure budget allocations to compare against spending." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={budgetVsActualData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis
                    tickFormatter={(v) => formatINRCompact(v)}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                    width={72}
                  />
                  <Tooltip formatter={(val: unknown) => formatINR(Number(val))} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="Budget" fill="#94A3B8" radius={[4, 4, 0, 0]} maxBarSize={28} />
                  <Bar dataKey="Actual" fill="#EA580C" radius={[4, 4, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Construction Progress by Phase</h2>
              <p className="text-xs text-slate-500">Average task completion percentage per construction phase</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="text-xs font-medium text-amber-700 hover:underline"
            >
              Timeline
            </button>
          </div>
          <div className="space-y-3.5 max-h-60 overflow-y-auto pr-1">
            {phaseProgressData.length === 0 ? (
              <ChartEmpty label="Add construction tasks to track phase progress." />
            ) : (
              phaseProgressData.map((row) => (
                <div key={row.phase}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium text-slate-800">{row.phase}</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-700">{row.progress}%</span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        row.progress >= 100 ? 'bg-emerald-600' : 'bg-amber-600'
                      }`}
                      style={{ width: `${Math.min(100, row.progress)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Operational Lists Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Transactions */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Recent Transactions</h2>
            <button
              type="button"
              onClick={() => onNavigate('expenses')}
              className="text-xs font-medium text-amber-700 hover:underline"
            >
              View All
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-medium text-slate-500 bg-slate-50/70">
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4">Description</th>
                  <th className="py-2.5 px-4">Category</th>
                  <th className="py-2.5 px-4 text-right">Amount</th>
                  <th className="py-2.5 px-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {activeExpenses.slice(0, 6).map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {formatDateIN(e.date)}
                    </td>
                    <td className="py-2.5 px-4 text-slate-900 font-medium max-w-[260px] truncate">
                      {e.description}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">{e.category}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                      {formatINR(e.amount)}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <StatusText status={e.status} />
                    </td>
                  </tr>
                ))}
                {activeExpenses.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      No transactions logged yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Low Stock & Critical Project Alerts */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Alerts & Low Stock</h2>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {metrics.alerts.length} active
            </span>
          </div>
          <div className="divide-y divide-slate-100 flex-1 overflow-y-auto max-h-72">
            {metrics.alerts.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                No low-stock or overdue alerts.
              </div>
            ) : (
              metrics.alerts.slice(0, 7).map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => onNavigate(a.targetSection as NavSectionId)}
                  className="w-full text-left px-5 py-3 hover:bg-slate-50 flex items-start gap-3 transition-colors"
                >
                  {a.id.startsWith('lowstock') ? (
                    <Package className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                  ) : (
                    <AlertTriangle
                      className={`w-4 h-4 mt-0.5 shrink-0 ${
                        a.severity === 'critical' ? 'text-red-600' : 'text-amber-600'
                      }`}
                    />
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 truncate">{a.title}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{a.detail}</div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Bottom Row: Upcoming Deadlines + Recent Customer Payments + Recent Site Updates */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-slate-400" />
              Upcoming Deadlines
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="text-xs font-medium text-amber-700 hover:underline"
            >
              Tasks
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {upcomingTasks.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">All scheduled tasks completed.</div>
            ) : (
              upcomingTasks.map((t) => (
                <div key={t.id} className="px-5 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 truncate">{t.name}</span>
                    <StatusText status={t.status} />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 mt-1">
                    <span>{t.phase} · Due {formatDateIN(t.dueDate)}</span>
                    <span className="font-mono tabular-nums">{t.progressPercent}%</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-600" />
              Recent Customer Payments
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('receipts')}
              className="text-xs font-medium text-amber-700 hover:underline"
            >
              Receipts
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {activeReceipts.slice(0, 5).map((r) => (
              <div key={r.id} className="px-5 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 truncate">
                    {r.unitNumber} · {r.customerName}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {r.receiptNumber} · {formatDateIN(r.receiptDate)}
                  </div>
                </div>
                <span className="text-xs font-mono tabular-nums font-semibold text-emerald-700 whitespace-nowrap">
                  +{formatINR(r.amountReceived)}
                </span>
              </div>
            ))}
            {activeReceipts.length === 0 && (
              <div className="p-6 text-center text-xs text-slate-500">No customer receipts issued yet.</div>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Recent Site Updates</h2>
            <button
              type="button"
              onClick={() => onNavigate('daily-progress')}
              className="text-xs font-medium text-amber-700 hover:underline"
            >
              Site Log
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {dailyLogs.slice(0, 4).map((log) => (
              <div key={log.id} className="px-5 py-3">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span className="font-semibold text-slate-800">{log.phase}</span>
                  <span className="font-mono tabular-nums">{formatDateIN(log.date)}</span>
                </div>
                <p className="text-xs text-slate-600 mt-1 line-clamp-2">{log.workCompleted}</p>
              </div>
            ))}
            {dailyLogs.length === 0 && (
              <div className="p-6 text-center text-xs text-slate-500">No daily site logs recorded yet.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  subtext,
  accent,
  onClick,
}: {
  label: string;
  value: string;
  subtext: string;
  accent?: 'amber' | 'emerald' | 'danger';
  onClick?: () => void;
}) {
  const valueColor =
    accent === 'amber'
      ? 'text-amber-700'
      : accent === 'emerald'
        ? 'text-emerald-700'
        : accent === 'danger'
          ? 'text-red-700'
          : 'text-slate-900';

  return (
    <button
      type="button"
      onClick={onClick}
      className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-4 transition-colors"
    >
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className={`text-xl font-bold font-mono tabular-nums tracking-tight mt-1.5 ${valueColor}`}>
        {value}
      </div>
      <div className="text-[11px] text-slate-500 mt-1.5 truncate">{subtext}</div>
    </button>
  );
}

function ChartEmpty({ label }: { label: string }) {
  return (
    <div className="h-full flex items-center justify-center text-xs text-slate-400 text-center px-4">
      {label}
    </div>
  );
}
