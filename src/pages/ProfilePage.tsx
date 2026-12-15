import React, { useState } from 'react';
import { KeyRound, Shield, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function ProfilePage() {
  const { user, apiFetch } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handlePasswordUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/password', {
        method: 'PUT',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setMessage(res.message);
      setCurrentPassword('');
      setNewPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update password.');
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">User Profile & Security</h1>
        <p className="text-sm text-slate-500 mt-0.5">Manage your EduPulse AI account details and credentials.</p>
      </div>

      <div className="bg-white p-6 rounded-xl border border-slate-200 flex items-center gap-4">
        <div className="w-14 h-14 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center font-display text-2xl font-bold">
          {user?.fullName.charAt(0).toUpperCase()}
        </div>
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">{user?.fullName}</h2>
          <div className="text-sm text-slate-500 flex flex-wrap items-center gap-2 mt-0.5">
            <span className="inline-flex items-center gap-1"><User className="w-3.5 h-3.5" /> {user?.email}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 font-medium text-indigo-700">
              <Shield className="w-3.5 h-3.5" /> {user?.role}
            </span>
          </div>
        </div>
      </div>

      <form onSubmit={handlePasswordUpdate} className="bg-white p-6 rounded-xl border border-slate-200 space-y-4">
        <div className="flex items-center gap-2 font-display font-semibold text-slate-900">
          <KeyRound className="w-4 h-4 text-indigo-600" />
          <span>Change Account Password</span>
        </div>

        {message && <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-700">{message}</div>}
        {error && <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-sm text-rose-700">{error}</div>}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Current Password</label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">New Password (min 6 chars)</label>
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
        </div>
        <button type="submit" className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg">
          Update Password
        </button>
      </form>
    </div>
  );
}
