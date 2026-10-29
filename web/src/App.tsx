import React, { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { MemberSelectorBar } from './components/MemberSelectorBar';
import { AuthScreen } from './components/AuthScreen';
import { DashboardView } from './views/DashboardView';
import { FamilyManagementView } from './views/FamilyManagementView';
import { MedicalRecordsView } from './views/MedicalRecordsView';
import { VitalsAnalyticsView } from './views/VitalsAnalyticsView';
import { RemindersScheduleView } from './views/RemindersScheduleView';
import { ExpensesInsuranceView } from './views/ExpensesInsuranceView';
import { AIAssistantView } from './views/AIAssistantView';
import { VaccineDiseaseAdminView } from './views/VaccineDiseaseAdminView';
import { HeartPulse } from 'lucide-react';

const MainLayout: React.FC = () => {
  const { user, isLoading } = useAuth();
  const [currentTab, setCurrentTab] = useState<string>(() => {
    try {
      return localStorage.getItem('family_health_current_tab') || 'dashboard';
    } catch {
      return 'dashboard';
    }
  });

  const handleTabChange = (tab: string) => {
    setCurrentTab(tab);
    try {
      localStorage.setItem('family_health_current_tab', tab);
    } catch {}
  };

  if (isLoading) {
    return (
      <div
        style={{
          height: '100vh',
          width: '100vw',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#090d16',
          color: '#f8fafc',
          gap: 16,
        }}
      >
        <div
          style={{
            width: 56,
            height: 56,
            borderRadius: 16,
            background: 'linear-gradient(135deg, #059669 0%, #0284c7 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 0 25px rgba(16, 185, 129, 0.4)',
          }}
          className="pulse-bubble"
        >
          <HeartPulse size={32} color="#ffffff" />
        </div>
        <div style={{ fontSize: 16, fontWeight: 700 }}>Đang khởi tạo hệ thống FamilyHealth AI...</div>
        <div style={{ fontSize: 12, color: '#94a3b8' }}>Đồng bộ dữ liệu cơ sở dữ liệu y tế Neon Cloud</div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  const renderContent = () => {
    switch (currentTab) {
      case 'dashboard':
        return <DashboardView onNavigate={handleTabChange} />;
      case 'family':
        return <FamilyManagementView />;
      case 'records':
        return <MedicalRecordsView />;
      case 'vitals':
        return <VitalsAnalyticsView />;
      case 'reminders':
        return <RemindersScheduleView />;
      case 'expenses':
        return <ExpensesInsuranceView />;
      case 'ai':
        return <AIAssistantView />;
      case 'vaccine-diseases':
        return user.is_admin ? <VaccineDiseaseAdminView /> : <DashboardView onNavigate={handleTabChange} />;
      default:
        return <DashboardView onNavigate={handleTabChange} />;
    }
  };

  return (
    <div className="app-container">
      <Sidebar currentTab={currentTab} onTabChange={handleTabChange} />
      <div className="main-content">
        <Header currentTab={currentTab} />
        <main className="content-viewport">
          <MemberSelectorBar />
          {renderContent()}
        </main>
      </div>
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <MainLayout />
    </AuthProvider>
  );
};

export default App;
