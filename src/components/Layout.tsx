import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Building2,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  HardHat,
  Home,
  IndianRupee,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PieChart,
  Receipt,
  Search,
  Settings,
  ShieldAlert,
  Truck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useBuildTrack } from '../context/BuildTrackContext';
import type { NavSectionId } from '../types/buildtrack';
import { formatDateIN, formatINR } from '../utils/format';

export interface NavItemConfig {
  id: NavSectionId;
  label: string;
  group: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const NAV_ITEMS: NavItemConfig[] = [
  { id: 'dashboard', label: 'Dashboard', group: 'Overview', icon: LayoutDashboard },
  { id: 'daily-progress', label: 'Daily Site Progress', group: 'Site Operations', icon: HardHat },
  { id: 'tasks', label: 'Tasks & Timeline', group: 'Site Operations', icon: CalendarClock },
  { id: 'materials', label: 'Materials & Inventory', group: 'Site Operations', icon: Package },
  { id: 'labour', label: 'Labour & Attendance', group: 'Site Operations', icon: Users },
  { id: 'issues', label: 'Issues & Safety', group: 'Site Operations', icon: ShieldAlert },
  { id: 'expenses', label: 'Expenses & Transactions', group: 'Financials', icon: IndianRupee },
  { id: 'owners-investment', label: 'Owners Investment', group: 'Financials', icon: Wallet },
  { id: 'budget', label: 'Budget Planning', group: 'Financials', icon: PieChart },
  { id: 'cash-bank', label: 'Cash & Bank', group: 'Financials', icon: Landmark },
  { id: 'pending-payments', label: 'Pending Payments', group: 'Financials', icon: Clock },
  { id: 'vendors', label: 'Vendors & Contractors', group: 'Partners & Sales', icon: Truck },
  { id: 'customers', label: 'Customers & Units', group: 'Partners & Sales', icon: Home },
  { id: 'receipts', label: 'Customer Receipts', group: 'Partners & Sales', icon: Receipt },
  { id: 'documents', label: 'Documents', group: 'Controls', icon: FolderOpen },
  { id: 'reports', label: 'Reports & Analytics', group: 'Controls', icon: BarChart3 },
  { id: 'settings', label: 'Settings', group: 'Controls', icon: Settings },
];

interface LayoutProps {
  activeSection: NavSectionId;
  onSelectSection: (section: NavSectionId) => void;
  children: React.ReactNode;
}

export function Layout({ activeSection, onSelectSection, children }: LayoutProps) {
  const {
    user,
    logout,
    project,
    metrics,
    expenses,
    customers,
    vendors,
    materials,
    tasks,
    receipts,
    documents,
  } = useBuildTrack();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const activeNav = NAV_ITEMS.find((item) => item.id === activeSection) || NAV_ITEMS[0];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setAlertsOpen(false);
        setProfileOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: { id: string; type: string; title: string; subtitle: string; section: NavSectionId }[] = [];

    expenses
      .filter(
        (e) =>
          e.description.toLowerCase().includes(q) ||
          e.txCode.toLowerCase().includes(q) ||
          e.category.toLowerCase().includes(q) ||
          (e.vendorName || '').toLowerCase().includes(q)
      )
      .slice(0, 5)
      .forEach((e) =>
        results.push({
          id: `exp_${e.id}`,
          type: 'Expense',
          title: `${e.txCode} — ${e.description}`,
          subtitle: `${e.category} · ${formatDateIN(e.date)} · ${formatINR(e.amount)}`,
          section: 'expenses',
        })
      );

    customers
      .filter(
        (c) =>
          c.fullName.toLowerCase().includes(q) ||
          c.unitNumber.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q)
      )
      .slice(0, 5)
      .forEach((c) =>
        results.push({
          id: `cust_${c.id}`,
          type: 'Customer',
          title: `${c.unitNumber} — ${c.fullName}`,
          subtitle: `${c.propertyType} · Agreement ${formatINR(c.agreementValue)}`,
          section: 'customers',
        })
      );

    receipts
      .filter(
        (r) =>
          r.receiptNumber.toLowerCase().includes(q) ||
          r.customerName.toLowerCase().includes(q) ||
          r.unitNumber.toLowerCase().includes(q)
      )
      .slice(0, 4)
      .forEach((r) =>
        results.push({
          id: `rcp_${r.id}`,
          type: 'Receipt',
          title: `${r.receiptNumber} — ${r.customerName}`,
          subtitle: `${r.unitNumber} · ${formatDateIN(r.receiptDate)} · ${formatINR(r.amountReceived)}`,
          section: 'receipts',
        })
      );

    vendors
      .filter((v) => v.name.toLowerCase().includes(q) || v.servicesProvided.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((v) =>
        results.push({
          id: `ven_${v.id}`,
          type: 'Vendor',
          title: v.name,
          subtitle: `${v.vendorType} · ${v.contactPerson}`,
          section: 'vendors',
        })
      );

    materials
      .filter((m) => m.name.toLowerCase().includes(q) || m.category.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((m) =>
        results.push({
          id: `mat_${m.id}`,
          type: 'Material',
          title: m.name,
          subtitle: `Stock: ${m.currentStock} ${m.unit} · Required: ${m.requiredQty} ${m.unit}`,
          section: 'materials',
        })
      );

    tasks
      .filter((t) => t.name.toLowerCase().includes(q) || t.phase.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((t) =>
        results.push({
          id: `tsk_${t.id}`,
          type: 'Task',
          title: t.name,
          subtitle: `${t.phase} · ${t.status} · ${t.progressPercent}%`,
          section: 'tasks',
        })
      );

    documents
      .filter((d) => d.title.toLowerCase().includes(q) || d.fileName.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((d) =>
        results.push({
          id: `doc_${d.id}`,
          type: 'Document',
          title: d.title,
          subtitle: `${d.category} · ${d.fileName}`,
          section: 'documents',
        })
      );

    return results;
  }, [searchQuery, expenses, customers, receipts, vendors, materials, tasks, documents]);

  const groups = ['Overview', 'Site Operations', 'Financials', 'Partners & Sales', 'Controls'];

  const partnerLabel =
    user?.email?.toLowerCase() === 'ajay.data.acc@gmail.com'
      ? project?.partner1Name || 'Partner 1'
      : project?.partner2Name || 'Partner 2';

  const handleNavClick = (id: NavSectionId) => {
    onSelectSection(id);
    setMobileOpen(false);
  };

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex flex-col h-full bg-[#141619] text-slate-300 select-none">
      {/* Brand header */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-amber-600 flex items-center justify-center text-white shrink-0">
            <Building2 className="w-4 h-4" />
          </div>
          {(!collapsed || isMobile) && (
            <span className="text-base font-bold tracking-tight text-white truncate">BuildTrack</span>
          )}
        </div>
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close sidebar"
            className="p-1.5 text-slate-400 hover:text-white rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-white/5 rounded-lg transition-colors"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        )}
      </div>

      {/* Navigation items */}
      <nav className="flex-1 overflow-y-auto py-4 px-2.5 space-y-5">
        {groups.map((group) => {
          const items = NAV_ITEMS.filter((i) => i.group === group);
          return (
            <div key={group}>
              {(!collapsed || isMobile) && (
                <div className="px-2.5 mb-1.5 text-[11px] font-medium text-slate-500">
                  {group}
                </div>
              )}
              <div className="space-y-0.5">
                {items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeSection === item.id;
                  const badgeCount =
                    item.id === 'materials' && metrics.lowStockMaterials.length > 0
                      ? metrics.lowStockMaterials.length
                      : item.id === 'pending-payments' && metrics.overduePayments.length > 0
                        ? metrics.overduePayments.length
                        : item.id === 'issues' && metrics.openSafetyIssues.length > 0
                          ? metrics.openSafetyIssues.length
                          : 0;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={collapsed && !isMobile ? item.label : undefined}
                      onClick={() => handleNavClick(item.id)}
                      className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                        isActive
                          ? 'bg-amber-600 text-white'
                          : 'text-slate-300 hover:text-white hover:bg-white/5'
                      } ${collapsed && !isMobile ? 'justify-center' : ''}`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      {(!collapsed || isMobile) && (
                        <>
                          <span className="truncate flex-1 text-left">{item.label}</span>
                          {badgeCount > 0 && (
                            <span
                              className={`text-[11px] font-mono tabular-nums font-semibold ${
                                isActive ? 'text-amber-100' : 'text-amber-400'
                              }`}
                            >
                              {badgeCount}
                            </span>
                          )}
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Bottom Partner Card */}
      <div className="p-3 border-t border-white/10 shrink-0">
        {!collapsed || isMobile ? (
          <div className="flex items-center justify-between gap-2 px-2 py-1.5">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white truncate">{partnerLabel}</div>
              <div className="text-[11px] text-slate-400 truncate">{user?.email}</div>
            </div>
            <button
              type="button"
              onClick={logout}
              title="Sign out"
              className="p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={logout}
            title="Sign out"
            className="w-full flex items-center justify-center p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors"
          >
            <LogOut className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 sticky top-0 h-screen transition-all duration-200 no-print ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-slate-950/60 flex no-print"
          onClick={() => setMobileOpen(false)}
        >
          <div className="w-72 max-w-[85vw] h-full" onClick={(e) => e.stopPropagation()}>
            {renderSidebarContent(true)}
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Workspace Header */}
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 -ml-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0 flex items-center gap-2 text-sm">
              <span className="font-semibold text-slate-900 truncate max-w-[180px] sm:max-w-[300px]">
                {project?.name || 'BuildTrack Project'}
              </span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="text-slate-600 font-medium hidden sm:inline whitespace-nowrap">
                {activeNav.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Global Search Trigger */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex items-center gap-2 px-3 py-1.5 text-xs text-slate-500 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
            >
              <Search className="w-3.5 h-3.5 text-slate-400" />
              <span className="hidden md:inline">Search records…</span>
              <kbd className="hidden md:inline text-[10px] font-mono text-slate-400 border border-slate-200 bg-white px-1.5 py-0.5 rounded">
                ⌘K
              </kbd>
            </button>

            {/* Notifications Area */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setAlertsOpen((o) => !o);
                  setProfileOpen(false);
                }}
                aria-label="Project alerts"
                className="relative p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <Bell className="w-4 h-4" />
                {metrics.alerts.length > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-amber-600 text-white text-[10px] font-mono font-semibold flex items-center justify-center">
                    {metrics.alerts.length}
                  </span>
                )}
              </button>

              {alertsOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white border border-slate-200 rounded-xl shadow-lg z-40 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900">
                      Project Alerts ({metrics.alerts.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setAlertsOpen(false)}
                      className="text-xs text-slate-500 hover:text-slate-900"
                    >
                      Close
                    </button>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {metrics.alerts.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        All systems nominal. No active project alerts.
                      </div>
                    ) : (
                      metrics.alerts.map((alert) => (
                        <button
                          key={alert.id}
                          type="button"
                          onClick={() => {
                            onSelectSection(alert.targetSection as NavSectionId);
                            setAlertsOpen(false);
                          }}
                          className="w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors flex items-start gap-3"
                        >
                          <AlertTriangle
                            className={`w-4 h-4 mt-0.5 shrink-0 ${
                              alert.severity === 'critical' ? 'text-red-600' : 'text-amber-600'
                            }`}
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900">{alert.title}</div>
                            <div className="text-xs text-slate-500 mt-0.5">{alert.detail}</div>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((o) => !o);
                  setAlertsOpen(false);
                }}
                className="flex items-center gap-2 pl-2 pr-2.5 py-1.5 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <div className="w-7 h-7 rounded-lg bg-slate-900 text-white text-xs font-semibold flex items-center justify-center">
                  {partnerLabel.charAt(0).toUpperCase()}
                </div>
                <span className="hidden sm:inline text-xs font-semibold text-slate-800 whitespace-nowrap">
                  {partnerLabel}
                </span>
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-60 bg-white border border-slate-200 rounded-xl shadow-lg z-40 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-100">
                    <div className="text-xs font-semibold text-slate-900">{partnerLabel}</div>
                    <div className="text-[11px] text-slate-500 truncate mt-0.5">{user?.email}</div>
                  </div>
                  <div className="p-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectSection('settings');
                        setProfileOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-slate-700 hover:bg-slate-100 rounded-lg"
                    >
                      <Settings className="w-3.5 h-3.5" />
                      Project Settings
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectSection('reports');
                        setProfileOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-slate-700 hover:bg-slate-100 rounded-lg"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      Reports & Exports
                    </button>
                    <button
                      type="button"
                      onClick={logout}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-red-700 hover:bg-red-50 rounded-lg"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Subtle Demo Data Notice Strip (if demo records exist) */}
        {metrics.hasDemoData && (
          <div className="bg-amber-50 border-b border-amber-200/80 px-4 lg:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950 no-print">
            <span>
              <strong>Sample Demo Data Active:</strong> Fictional project records labeled (DEMO) are
              loaded for evaluation.
            </span>
            <button
              type="button"
              onClick={() => onSelectSection('settings')}
              className="font-semibold text-amber-800 hover:text-amber-950 underline underline-offset-2 whitespace-nowrap"
            >
              Manage or Remove Demo Data in Settings
            </button>
          </div>
        )}

        {/* Main Content Viewport */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>

      {/* Global Search Modal */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 flex items-start justify-center pt-20 px-4 no-print"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search expenses, receipts, customers, vendors, materials, tasks, documents…"
                className="flex-1 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="text-xs text-slate-400 hover:text-slate-700"
              >
                ESC
              </button>
            </div>
            <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
              {!searchQuery.trim() ? (
                <div className="p-6 text-xs text-slate-500 text-center">
                  Type a keyword, unit number, receipt number, transaction ID, or vendor name to jump directly to a module.
                </div>
              ) : searchResults.length === 0 ? (
                <div className="p-6 text-xs text-slate-500 text-center">
                  No matching records found for “{searchQuery}”.
                </div>
              ) : (
                searchResults.map((res) => (
                  <button
                    key={res.id}
                    type="button"
                    onClick={() => {
                      onSelectSection(res.section);
                      setSearchOpen(false);
                      setSearchQuery('');
                    }}
                    className="w-full px-4 py-3 text-left hover:bg-slate-50 flex items-center justify-between gap-4 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 truncate">{res.title}</div>
                      <div className="text-xs text-slate-500 mt-0.5 truncate">{res.subtitle}</div>
                    </div>
                    <span className="text-xs font-medium text-amber-700 whitespace-nowrap shrink-0 flex items-center gap-1">
                      <FileText className="w-3 h-3" />
                      {res.type}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
