import React, { useState } from 'react';
import { Activity, ArrowRight, GraduationCap, Lock, Mail, ShieldCheck, User, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { UserRole } from '../types';

export function LoginPage() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('student@edupulse.edu');
  const [password, setPassword] = useState('student123');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<UserRole>('STUDENT');
  const [departmentCode, setDepartmentCode] = useState('CSE');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register({ fullName, email, password, role, departmentCode });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const quickLogin = async (demoEmail: string, demoPassword: string) => {
    setError(null);
    setEmail(demoEmail);
    setPassword(demoPassword);
    setLoading(true);
    try {
      await login(demoEmail, demoPassword);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 grid lg:grid-cols-2">
      {/* Left Architectural Showcase */}
      <div className="hidden lg:flex flex-col justify-between bg-slate-900 text-white p-10 relative overflow-hidden">
        <img
          src="/src/assets/images/login_campus_hero_1797339516707.jpg"
          alt="University research library study hub"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-900/75 to-slate-900/60" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center text-white">
            <Activity className="w-5 h-5" />
          </div>
          <span className="font-display font-bold text-xl tracking-tight">EduPulse AI</span>
        </div>

        <div className="relative z-10 max-w-lg space-y-6">
          <h1 className="font-display text-4xl font-bold leading-tight text-balance">
            Smart Student Performance & Academic Intelligence System
          </h1>
          <p className="text-slate-300 text-base leading-relaxed">
            Understand where students stand right now, predict academic risks early with validated machine learning models, and empower improvement through personalized study plans and EduBuddy AI.
          </p>

          <div className="grid grid-cols-3 gap-4 pt-4 border-t border-white/15">
            <div>
              <div className="font-mono text-2xl font-bold text-white tabular-nums">120+</div>
              <div className="text-xs text-slate-300 mt-0.5">Demo Student Profiles</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-bold text-white tabular-nums">3 ML</div>
              <div className="text-xs text-slate-300 mt-0.5">Risk Prediction Models</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-bold text-white tabular-nums">20</div>
              <div className="text-xs text-slate-300 mt-0.5">Integrated Modules</div>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-slate-400">
          Academic Demonstration Environment · Role-Based Access Control · SQLite & Oracle-Ready Architecture
        </div>
      </div>

      {/* Right Authentication Form */}
      <div className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          <div className="lg:hidden flex items-center gap-2.5 mb-2">
            <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white">
              <Activity className="w-4 h-4" />
            </div>
            <span className="font-display font-bold text-lg text-slate-900">EduPulse AI</span>
          </div>

          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900">
              {mode === 'login' ? 'Sign in to EduPulse AI' : 'Create your academic account'}
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              {mode === 'login'
                ? 'Access role-specific analytics, attendance, and EduBuddy AI.'
                : 'Register as a student or faculty member to begin.'}
            </p>
          </div>

          <div className="flex p-1 bg-slate-100 rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex-1 py-2 text-sm font-medium rounded-md transition-colors ${
                mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`flex-1 py-2 text-sm font-medium rounded-md transition-colors ${
                mode === 'register' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Register
            </button>
          </div>

          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-sm text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4 bg-white p-6 rounded-xl border border-slate-200">
            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Full Name</label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g., Priya Nair"
                      className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Role</label>
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value as UserRole)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-indigo-500"
                    >
                      <option value="STUDENT">Student</option>
                      <option value="TEACHER">Teacher</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Department</label>
                    <select
                      value={departmentCode}
                      onChange={(e) => setDepartmentCode(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-indigo-500"
                    >
                      <option value="CSE">CSE</option>
                      <option value="IT">IT</option>
                      <option value="ECE">ECE</option>
                      <option value="ME">ME</option>
                    </select>
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Academic Email</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@edupulse.edu"
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              <span>{loading ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* 1-Click Demonstration Role Access */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-3">
            <div className="text-xs font-medium text-slate-500">
              Demonstration Dataset Quick Sign-In (Sample Accounts)
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={() => quickLogin('student@edupulse.edu', 'student123')}
                className="flex flex-col items-center gap-1.5 p-2.5 rounded-lg border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/50 transition-colors text-center"
              >
                <GraduationCap className="w-4 h-4 text-indigo-600" />
                <span className="text-xs font-semibold text-slate-800">Student</span>
                <span className="text-[11px] text-slate-500">Aarav S.</span>
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => quickLogin('teacher@edupulse.edu', 'teacher123')}
                className="flex flex-col items-center gap-1.5 p-2.5 rounded-lg border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/50 transition-colors text-center"
              >
                <Users className="w-4 h-4 text-violet-600" />
                <span className="text-xs font-semibold text-slate-800">Teacher</span>
                <span className="text-[11px] text-slate-500">Prof. Verma</span>
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => quickLogin('admin@edupulse.edu', 'admin123')}
                className="flex flex-col items-center gap-1.5 p-2.5 rounded-lg border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/50 transition-colors text-center"
              >
                <ShieldCheck className="w-4 h-4 text-blue-600" />
                <span className="text-xs font-semibold text-slate-800">Admin</span>
                <span className="text-[11px] text-slate-500">Dr. Vance</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
