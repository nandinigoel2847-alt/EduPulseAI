import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  Calculator,
  Calendar,
  ChevronRight,
  ClipboardCheck,
  Compass,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Send,
  Settings,
  Sparkles,
  TrendingUp,
  User,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { PageRoute } from '../types';

interface NavItem {
  id: PageRoute;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  group: string;
  roles?: Array<'STUDENT' | 'TEACHER' | 'ADMIN'>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Main Dashboard', icon: LayoutDashboard, group: 'Analytics' },
  { id: 'students', label: 'Student Directory', icon: Users, group: 'Analytics', roles: ['TEACHER', 'ADMIN'] },
  { id: 'student-profile', label: 'Student Profile', icon: GraduationCap, group: 'Analytics' },
  { id: 'performance', label: 'Performance', icon: BarChart3, group: 'Analytics' },
  { id: 'attendance', label: 'Attendance', icon: Calendar, group: 'Analytics' },
  { id: 'subjects', label: 'Subject Difficulty', icon: BookOpen, group: 'Analytics' },
  { id: 'risk-prediction', label: 'ML Risk Prediction', icon: AlertTriangle, group: 'Intelligence' },
  { id: 'recommendations', label: 'Recommendations', icon: Compass, group: 'Intelligence' },
  { id: 'progress', label: 'Semester Progress', icon: TrendingUp, group: 'Intelligence' },
  { id: 'leaderboard', label: 'Leaderboard', icon: Award, group: 'Intelligence' },
  { id: 'what-if', label: 'What-If Calculator', icon: Calculator, group: 'Intelligence' },
  { id: 'edubuddy', label: 'EduBuddy AI', icon: Bot, group: 'AI Companion' },
  { id: 'study-planner', label: 'AI Study Planner', icon: ClipboardCheck, group: 'AI Companion' },
  { id: 'quiz-generator', label: 'AI Quiz Generator', icon: HelpCircle, group: 'AI Companion' },
  { id: 'data-import', label: 'Data Import & Export', icon: FileSpreadsheet, group: 'Administration', roles: ['TEACHER', 'ADMIN'] },
  { id: 'reports', label: 'Academic Reports', icon: FileText, group: 'Administration' },
  { id: 'notifications', label: 'Notifications', icon: Bell, group: 'Account' },
  { id: 'profile', label: 'User Profile', icon: User, group: 'Account' },
  { id: 'settings', label: 'Settings', icon: Settings, group: 'Account' },
];

interface LayoutProps {
  activePage: PageRoute;
  onNavigate: (page: PageRoute, studentId?: number) => void;
  children: React.ReactNode;
}

export function Layout({ activePage, onNavigate, children }: LayoutProps) {
  const { user, logout, apiFetch } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState<Array<{ sender: 'USER' | 'ASSISTANT'; content: string }>>([
    {
      sender: 'ASSISTANT',
      content: 'Hi! I am EduBuddy. Ask me about your marks, attendance, weak subjects, or any concept you want explained.',
    },
  ]);
  const [drawerConvId, setDrawerConvId] = useState<number | undefined>(undefined);
  const [chatLoading, setChatLoading] = useState(false);

  useEffect(() => {
    let active = true;
    apiFetch<{ unreadCount: number }>('/api/notifications')
      .then((res) => {
        if (active) setUnreadCount(res.unreadCount);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [apiFetch, activePage]);

  const visibleNav = NAV_ITEMS.filter((item) => !item.roles || (user && item.roles.includes(user.role)));
  const groups = Array.from(new Set(visibleNav.map((i) => i.group)));
  const currentItem = NAV_ITEMS.find((i) => i.id === activePage);

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim().toLowerCase();
    if (!q) return;
    const matchedNav = visibleNav.find((n) => n.label.toLowerCase().includes(q));
    if (matchedNav) {
      onNavigate(matchedNav.id);
      setSearchQuery('');
      return;
    }
    if (user?.role !== 'STUDENT') {
      onNavigate('students');
    } else {
      onNavigate('student-profile');
    }
  };

  const handleDrawerSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const msg = chatInput.trim();
    if (!msg || chatLoading) return;
    setChatInput('');
    setChatMessages((prev) => [...prev, { sender: 'USER', content: msg }]);
    setChatLoading(true);
    try {
      const res = await apiFetch<{
        conversationId: number;
        assistantMessage: { content: string };
      }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({ conversationId: drawerConvId, message: msg }),
      });
      setDrawerConvId(res.conversationId);
      setChatMessages((prev) => [...prev, { sender: 'ASSISTANT', content: res.assistantMessage.content }]);
    } catch (err) {
      setChatMessages((prev) => [
        ...prev,
        {
          sender: 'ASSISTANT',
          content: err instanceof Error ? err.message : 'Unable to reach EduBuddy right now.',
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar (256px) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white border-r border-slate-200 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 shrink-0">
          <button
            onClick={() => onNavigate('dashboard')}
            className="flex items-center gap-2.5 text-left focus:outline-none"
          >
            <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white">
              <Activity className="w-4 h-4" />
            </div>
            <span className="font-display font-bold text-lg tracking-tight text-slate-900 whitespace-nowrap">
              EduPulse AI
            </span>
          </button>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {groups.map((groupName) => (
            <div key={groupName}>
              <div className="px-3 mb-1.5 text-xs font-medium text-slate-400">
                {groupName}
              </div>
              <div className="space-y-0.5">
                {visibleNav
                  .filter((i) => i.group === groupName)
                  .map((item) => {
                    const Icon = item.icon;
                    const active = activePage === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => {
                          onNavigate(item.id);
                          setSidebarOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-indigo-50 text-indigo-700'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 truncate">
                          <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-indigo-600' : 'text-slate-400'}`} />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {item.id === 'notifications' && unreadCount > 0 && (
                          <span className="text-xs font-mono font-semibold text-indigo-600 tabular-nums">
                            {unreadCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-slate-200 shrink-0">
          <div className="px-3 py-2 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900 truncate">{user?.fullName}</p>
              <p className="text-xs text-slate-500 truncate">
                {user?.role === 'STUDENT' ? 'Student' : user?.role === 'TEACHER' ? 'Faculty' : 'Administrator'} · {user?.email}
              </p>
            </div>
            <button
              onClick={logout}
              title="Sign out"
              className="p-2 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Navigation Bar */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm text-slate-500 truncate">
              <span className="hidden sm:inline font-medium text-slate-400">EduPulse AI</span>
              <ChevronRight className="hidden sm:inline w-4 h-4 text-slate-300" />
              <span className="font-display font-semibold text-slate-900 truncate">
                {currentItem?.label ?? 'Dashboard'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <form onSubmit={handleQuickSearch} className="hidden md:flex items-center relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Jump to module or search..."
                className="pl-9 pr-3 py-1.5 w-56 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </form>

            <button
              onClick={() => onNavigate('notifications')}
              className="relative p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 text-[10px] font-mono font-semibold bg-indigo-600 text-white rounded flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              onClick={() => onNavigate('profile')}
              className="flex items-center gap-2 px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
            >
              <div className="w-6 h-6 rounded-md bg-indigo-100 text-indigo-700 flex items-center justify-center text-xs font-bold">
                {user?.fullName.charAt(0).toUpperCase()}
              </div>
              <span className="hidden sm:inline max-w-[130px] truncate">{user?.fullName}</span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Floating EduBuddy AI Button & Quick Chat Drawer */}
      {activePage !== 'edubuddy' && (
        <>
          <button
            onClick={() => setDrawerOpen((v) => !v)}
            className="fixed bottom-5 right-5 z-40 flex items-center gap-2.5 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-xl shadow-lg transition-transform hover:scale-[1.02] whitespace-nowrap"
          >
            <Bot className="w-4 h-4" />
            <span>Ask EduBuddy</span>
          </button>

          {drawerOpen && (
            <div className="fixed bottom-20 right-5 z-50 w-[360px] max-w-[calc(100vw-2.5rem)] h-[480px] bg-white border border-slate-200 rounded-xl shadow-2xl flex flex-col overflow-hidden">
              <div className="px-4 py-3 bg-indigo-600 text-white flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <img
                    src="/src/assets/images/edubuddy_avatar_1797339515437.jpg"
                    alt="EduBuddy AI"
                    className="w-7 h-7 rounded-lg object-cover bg-white/10"
                    referrerPolicy="no-referrer"
                  />
                  <div>
                    <div className="text-sm font-semibold leading-tight">EduBuddy AI</div>
                    <div className="text-[11px] text-indigo-100">Personal Academic Assistant</div>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => {
                      setDrawerOpen(false);
                      onNavigate('edubuddy');
                    }}
                    className="px-2 py-1 text-xs bg-white/15 hover:bg-white/25 rounded text-white whitespace-nowrap"
                  >
                    Expand
                  </button>
                  <button
                    onClick={() => setDrawerOpen(false)}
                    className="p-1 hover:bg-white/15 rounded text-white"
                    aria-label="Close chat drawer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-3 bg-slate-50">
                {chatMessages.map((m, idx) => (
                  <div
                    key={idx}
                    className={`flex ${m.sender === 'USER' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-lg px-3 py-2 text-sm whitespace-pre-wrap leading-relaxed ${
                        m.sender === 'USER'
                          ? 'bg-indigo-600 text-white'
                          : 'bg-white border border-slate-200 text-slate-800'
                      }`}
                    >
                      {m.content}
                    </div>
                  </div>
                ))}
                {chatLoading && (
                  <div className="flex items-center gap-2 text-xs text-slate-500 px-2">
                    <Sparkles className="w-3.5 h-3.5 animate-spin text-indigo-600" />
                    <span>EduBuddy is analyzing your query...</span>
                  </div>
                )}
              </div>

              <form onSubmit={handleDrawerSend} className="p-2.5 bg-white border-t border-slate-200 flex items-center gap-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ask about marks, attendance, or topics..."
                  className="flex-1 px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
                />
                <button
                  type="submit"
                  disabled={chatLoading || !chatInput.trim()}
                  className="p-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50"
                  aria-label="Send message"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          )}
        </>
      )}
    </div>
  );
}
