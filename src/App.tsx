import React, { useState } from 'react';
import { Layout } from './components/Layout';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AttendancePage } from './pages/AttendancePage';
import { DashboardPage } from './pages/DashboardPage';
import { DataImportPage } from './pages/DataImportPage';
import { EduBuddyPage } from './pages/EduBuddyPage';
import { LeaderboardPage } from './pages/LeaderboardPage';
import { LoginPage } from './pages/LoginPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { PerformanceAnalyticsPage } from './pages/PerformanceAnalyticsPage';
import { ProfilePage } from './pages/ProfilePage';
import { QuizGeneratorPage } from './pages/QuizGeneratorPage';
import { RecommendationsPage } from './pages/RecommendationsPage';
import { ReportsPage } from './pages/ReportsPage';
import { RiskPredictionPage } from './pages/RiskPredictionPage';
import { SemesterProgressPage } from './pages/SemesterProgressPage';
import { SettingsPage } from './pages/SettingsPage';
import { StudentProfilePage } from './pages/StudentProfilePage';
import { StudentsPage } from './pages/StudentsPage';
import { StudyPlannerPage } from './pages/StudyPlannerPage';
import { SubjectDifficultyPage } from './pages/SubjectDifficultyPage';
import { WhatIfCalculatorPage } from './pages/WhatIfCalculatorPage';
import { PageRoute } from './types';

function AppShell() {
  const { user } = useAuth();
  const [activePage, setActivePage] = useState<PageRoute>('dashboard');
  const [selectedStudentId, setSelectedStudentId] = useState<number | undefined>(undefined);

  if (!user) {
    return <LoginPage />;
  }

  const navigate = (page: PageRoute, studentId?: number) => {
    if (studentId !== undefined) {
      setSelectedStudentId(studentId);
    }
    setActivePage(page);
  };

  return (
    <Layout activePage={activePage} onNavigate={navigate}>
      {activePage === 'dashboard' && <DashboardPage onNavigate={navigate} />}
      {activePage === 'students' && <StudentsPage onSelectStudent={navigate} />}
      {activePage === 'student-profile' && <StudentProfilePage selectedStudentId={selectedStudentId} />}
      {activePage === 'performance' && <PerformanceAnalyticsPage />}
      {activePage === 'attendance' && <AttendancePage />}
      {activePage === 'subjects' && <SubjectDifficultyPage />}
      {activePage === 'risk-prediction' && <RiskPredictionPage />}
      {activePage === 'recommendations' && <RecommendationsPage />}
      {activePage === 'progress' && <SemesterProgressPage />}
      {activePage === 'leaderboard' && <LeaderboardPage />}
      {activePage === 'what-if' && <WhatIfCalculatorPage />}
      {activePage === 'edubuddy' && <EduBuddyPage />}
      {activePage === 'study-planner' && <StudyPlannerPage />}
      {activePage === 'quiz-generator' && <QuizGeneratorPage />}
      {activePage === 'data-import' && <DataImportPage />}
      {activePage === 'reports' && <ReportsPage />}
      {activePage === 'notifications' && <NotificationsPage />}
      {activePage === 'profile' && <ProfilePage />}
      {activePage === 'settings' && <SettingsPage />}
    </Layout>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  );
}
