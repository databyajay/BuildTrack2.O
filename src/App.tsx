import React, { useState } from 'react';
import { Building2, Loader2 } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { BuildTrackProvider, useBuildTrack } from './context/BuildTrackContext';
import { AuthGate } from './components/AuthGate';
import { Layout } from './components/Layout';
import type { NavSectionId } from './types/buildtrack';

import { DashboardPage } from './pages/DashboardPage';
import { DailyProgressPage } from './pages/DailyProgressPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { OwnersInvestmentPage } from './pages/OwnersInvestmentPage';
import { BudgetPlanningPage } from './pages/BudgetPlanningPage';
import { MaterialsPage } from './pages/MaterialsPage';
import { LabourPage } from './pages/LabourPage';
import { VendorsPage } from './pages/VendorsPage';
import { CustomersPage } from './pages/CustomersPage';
import { ReceiptsPage } from './pages/ReceiptsPage';
import { TasksPage } from './pages/TasksPage';
import { CashBankPage } from './pages/CashBankPage';
import { PendingPaymentsPage } from './pages/PendingPaymentsPage';
import { DocumentsPage } from './pages/DocumentsPage';
import { IssuesSafetyPage } from './pages/IssuesSafetyPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';

function BuildTrackShell() {
  const { user, authLoading, dataLoading, seeding, project } = useBuildTrack();
  const [activeSection, setActiveSection] = useState<NavSectionId>('dashboard');

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#141619] flex flex-col items-center justify-center text-white gap-3">
        <div className="w-10 h-10 rounded-xl bg-amber-600 flex items-center justify-center">
          <Building2 className="w-5 h-5" />
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-300">
          <Loader2 className="w-4 h-4 animate-spin text-amber-500" />
          Verifying partner session…
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthGate />;
  }

  if ((dataLoading || seeding) && !project) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center text-slate-900 gap-3 p-6">
        <div className="w-10 h-10 rounded-xl bg-amber-600 text-white flex items-center justify-center">
          <Building2 className="w-5 h-5" />
        </div>
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Loader2 className="w-4 h-4 animate-spin text-amber-600" />
          {seeding ? 'Initializing BuildTrack project workspace…' : 'Loading project ledgers…'}
        </div>
        <p className="text-xs text-slate-500">Connecting to encrypted Firestore database</p>
      </div>
    );
  }

  const renderPage = () => {
    switch (activeSection) {
      case 'dashboard':
        return <DashboardPage onNavigate={setActiveSection} />;
      case 'daily-progress':
        return <DailyProgressPage />;
      case 'expenses':
        return <ExpensesPage />;
      case 'owners-investment':
        return <OwnersInvestmentPage />;
      case 'budget':
        return <BudgetPlanningPage />;
      case 'materials':
        return <MaterialsPage />;
      case 'labour':
        return <LabourPage />;
      case 'vendors':
        return <VendorsPage />;
      case 'customers':
        return <CustomersPage onNavigate={setActiveSection} />;
      case 'receipts':
        return <ReceiptsPage />;
      case 'tasks':
        return <TasksPage />;
      case 'cash-bank':
        return <CashBankPage />;
      case 'pending-payments':
        return <PendingPaymentsPage />;
      case 'documents':
        return <DocumentsPage />;
      case 'issues':
        return <IssuesSafetyPage />;
      case 'reports':
        return <ReportsPage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <DashboardPage onNavigate={setActiveSection} />;
    }
  };

  return (
    <Layout activeSection={activeSection} onSelectSection={setActiveSection}>
      {renderPage()}
    </Layout>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BuildTrackProvider>
        <BuildTrackShell />
      </BuildTrackProvider>
    </ErrorBoundary>
  );
}
