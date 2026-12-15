import React, { useEffect, useState } from 'react';
import { Database, Plus, Save, Sliders } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Department } from '../types';

export function SettingsPage() {
  const { user, apiFetch } = useAuth();
  const [settings, setSettings] = useState({
    attendance_good_threshold: 85,
    attendance_warning_threshold: 75,
    weightage_internal: 30,
    weightage_external: 60,
    weightage_assignment: 10,
    pass_percentage_threshold: 40,
  });
  const [dbInfo, setDbInfo] = useState<{ activeEngine: string; oracleMigrationReady: boolean; oracleScriptPath: string } | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [deptForm, setDeptForm] = useState({ code: '', name: '', headOfDepartment: '' });
  const [subjForm, setSubjForm] = useState({ code: '', name: '', departmentId: '1', semesterNumber: '3' });
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ settings: typeof settings; database: typeof dbInfo }>('/api/settings').then((res) => {
      setSettings(res.settings);
      setDbInfo(res.database);
    });
    if (user?.role === 'ADMIN' || user?.role === 'TEACHER') {
      apiFetch<{ departments: Department[] }>('/api/admin/overview').then((res) => {
        setDepartments(res.departments);
        if (res.departments[0]) {
          setSubjForm((s) => ({ ...s, departmentId: String(res.departments[0].id) }));
        }
      });
    }
  }, [apiFetch, user?.role]);

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      const res = await apiFetch<{ message: string; settings: typeof settings }>('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      });
      setSettings(res.settings);
      setMsg(res.message);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Unable to save settings.');
    }
  };

  const addDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      await apiFetch('/api/admin/departments', { method: 'POST', body: JSON.stringify(deptForm) });
      setMsg(`Department ${deptForm.code.toUpperCase()} added.`);
      setDeptForm({ code: '', name: '', headOfDepartment: '' });
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to add department.');
    }
  };

  const addSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      await apiFetch('/api/admin/subjects', {
        method: 'POST',
        body: JSON.stringify({
          code: subjForm.code,
          name: subjForm.name,
          departmentId: Number(subjForm.departmentId),
          semesterNumber: Number(subjForm.semesterNumber),
        }),
      });
      setMsg(`Subject ${subjForm.code.toUpperCase()} added.`);
      setSubjForm({ ...subjForm, code: '', name: '' });
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to add subject.');
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Institutional Settings & Architecture</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Configure institutional attendance thresholds, examination weightages, and inspect database connectivity.
        </p>
      </div>

      {msg && <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-700">{msg}</div>}
      {err && <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-sm text-rose-700">{err}</div>}

      <form onSubmit={saveSettings} className="bg-white p-6 rounded-xl border border-slate-200 space-y-4">
        <div className="flex items-center gap-2 font-display font-semibold text-slate-900">
          <Sliders className="w-4 h-4 text-indigo-600" />
          <span>Attendance Thresholds & Assessment Weightages</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Good Attendance Threshold (%)</label>
            <input
              type="number"
              disabled={user?.role !== 'ADMIN'}
              value={settings.attendance_good_threshold}
              onChange={(e) => setSettings({ ...settings, attendance_good_threshold: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Warning Threshold (%)</label>
            <input
              type="number"
              disabled={user?.role !== 'ADMIN'}
              value={settings.attendance_warning_threshold}
              onChange={(e) => setSettings({ ...settings, attendance_warning_threshold: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Pass Percentage (%)</label>
            <input
              type="number"
              disabled={user?.role !== 'ADMIN'}
              value={settings.pass_percentage_threshold}
              onChange={(e) => setSettings({ ...settings, pass_percentage_threshold: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Internal Weightage (%)</label>
            <input
              type="number"
              disabled={user?.role !== 'ADMIN'}
              value={settings.weightage_internal}
              onChange={(e) => setSettings({ ...settings, weightage_internal: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">External Exam Weightage (%)</label>
            <input
              type="number"
              disabled={user?.role !== 'ADMIN'}
              value={settings.weightage_external}
              onChange={(e) => setSettings({ ...settings, weightage_external: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Assignment Weightage (%)</label>
            <input
              type="number"
              disabled={user?.role !== 'ADMIN'}
              value={settings.weightage_assignment}
              onChange={(e) => setSettings({ ...settings, weightage_assignment: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg disabled:bg-slate-50"
            />
          </div>
        </div>

        {user?.role === 'ADMIN' ? (
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg"
          >
            <Save className="w-4 h-4" />
            <span>Save Thresholds & Weightages</span>
          </button>
        ) : (
          <p className="text-xs text-slate-400">Only Administrators can modify institutional thresholds and weightages.</p>
        )}
      </form>

      {/* Admin Department & Subject Setup */}
      {user?.role === 'ADMIN' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <form onSubmit={addDepartment} className="bg-white p-5 rounded-xl border border-slate-200 space-y-3">
            <h3 className="font-display font-semibold text-base text-slate-900">Add Department</h3>
            <input
              type="text"
              required
              placeholder="Code (e.g., AI)"
              value={deptForm.code}
              onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
            <input
              type="text"
              required
              placeholder="Department Name"
              value={deptForm.name}
              onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
            <input
              type="text"
              placeholder="Head of Department"
              value={deptForm.headOfDepartment}
              onChange={(e) => setDeptForm({ ...deptForm, headOfDepartment: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
            <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg">
              <Plus className="w-3.5 h-3.5" />
              <span>Add Department</span>
            </button>
          </form>

          <form onSubmit={addSubject} className="bg-white p-5 rounded-xl border border-slate-200 space-y-3">
            <h3 className="font-display font-semibold text-base text-slate-900">Add Subject</h3>
            <input
              type="text"
              required
              placeholder="Subject Code (e.g., CS405)"
              value={subjForm.code}
              onChange={(e) => setSubjForm({ ...subjForm, code: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
            <input
              type="text"
              required
              placeholder="Subject Name"
              value={subjForm.name}
              onChange={(e) => setSubjForm({ ...subjForm, name: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={subjForm.departmentId}
                onChange={(e) => setSubjForm({ ...subjForm, departmentId: e.target.value })}
                className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code}
                  </option>
                ))}
              </select>
              <select
                value={subjForm.semesterNumber}
                onChange={(e) => setSubjForm({ ...subjForm, semesterNumber: e.target.value })}
                className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {[1, 2, 3, 4, 5, 6].map((s) => (
                  <option key={s} value={s}>
                    Sem {s}
                  </option>
                ))}
              </select>
            </div>
            <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg">
              <Plus className="w-3.5 h-3.5" />
              <span>Add Subject</span>
            </button>
          </form>
        </div>
      )}

      {/* Database Engine Status */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 flex items-start gap-3">
        <Database className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
        <div className="text-sm text-slate-600 space-y-1">
          <div className="font-display font-semibold text-slate-900">Relational Persistence Layer</div>
          <div>
            Active Engine: <span className="font-mono font-semibold text-slate-900">{dbInfo?.activeEngine ?? 'SQLite'}</span>
          </div>
          <div className="text-xs text-slate-500">
            Normalized 18-table schema active. Oracle SQL migration DDL available at{' '}
            <code className="font-mono">{dbInfo?.oracleScriptPath ?? 'database/oracle_schema.sql'}</code>.
          </div>
        </div>
      </div>
    </div>
  );
}
