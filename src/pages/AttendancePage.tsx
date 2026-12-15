import React, { useCallback, useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Calculator, CalendarCheck, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { FilterOptions } from '../types';

interface AttendanceResponse {
  thresholds: { good: number; warning: number };
  targetStudentId: number;
  subjectAttendance: Array<{
    subject_id: number;
    code: string;
    name: string;
    enrollment_id: number;
    total_classes: number;
    attended_classes: number;
    percentage: number;
    category: string;
  }>;
  calendarHeatmap: Array<{ date: string; present: number; total: number; pct: number }>;
  recentLogs: Array<{ session_date: string; subject_code: string; subject_name: string; status: string }>;
  lowAlerts: Array<{
    student_id: number;
    student_code: string;
    full_name: string;
    department_code: string;
    attendance_pct: number;
    status: string;
  }>;
}

export function AttendancePage() {
  const { user, apiFetch } = useAuth();
  const [filtersMeta, setFiltersMeta] = useState<FilterOptions | null>(null);
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [data, setData] = useState<AttendanceResponse | null>(null);

  // Attendance Requirement Calculator
  const [calcAttended, setCalcAttended] = useState<number>(60);
  const [calcTotal, setCalcTotal] = useState<number>(80);
  const [calcTarget, setCalcTarget] = useState<number>(80);
  const [calcResult, setCalcResult] = useState<{
    currentPercentage: number;
    classesNeeded: number;
    canSkipSafely: number;
    explanation: string;
  } | null>(null);

  // Teacher/Admin Daily Attendance Recorder
  const [recSubjectId, setRecSubjectId] = useState<string>('');
  const [recDate, setRecDate] = useState<string>('2026-12-15');
  const [roster, setRoster] = useState<Array<{ enrollment_id: number; student_code: string; full_name: string; status: 'PRESENT' | 'ABSENT' | 'LATE' }>>([]);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  const loadAttendance = useCallback(() => {
    const params = new URLSearchParams();
    if (selectedStudentId) params.set('studentId', selectedStudentId);
    apiFetch<AttendanceResponse>(`/api/attendance?${params.toString()}`).then((res) => {
      setData(res);
      if (res.subjectAttendance.length > 0) {
        const lowest = res.subjectAttendance[0];
        setCalcAttended(lowest.attended_classes);
        setCalcTotal(lowest.total_classes);
      }
    });
  }, [apiFetch, selectedStudentId]);

  useEffect(() => {
    apiFetch<FilterOptions>('/api/dashboard/filters').then((meta) => {
      setFiltersMeta(meta);
      if (meta.subjects[0]) setRecSubjectId(String(meta.subjects[0].id));
    });
  }, [apiFetch]);

  useEffect(() => {
    loadAttendance();
  }, [loadAttendance]);

  useEffect(() => {
    if ((user?.role === 'ADMIN' || user?.role === 'TEACHER') && recSubjectId && recDate) {
      apiFetch<{ roster: typeof roster }>(`/api/attendance/subject-roster/${recSubjectId}?date=${recDate}`)
        .then((res) => setRoster(res.roster))
        .catch(() => setRoster([]));
    }
  }, [apiFetch, user?.role, recSubjectId, recDate]);

  const handleCalculate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch<typeof calcResult>('/api/attendance/calculate-requirement', {
      method: 'POST',
      body: JSON.stringify({
        attendedClasses: calcAttended,
        totalClasses: calcTotal,
        targetPercentage: calcTarget,
      }),
    });
    setCalcResult(res);
  };

  const handleSaveRoster = async () => {
    if (roster.length === 0) return;
    const res = await apiFetch<{ message: string }>('/api/attendance/record', {
      method: 'POST',
      body: JSON.stringify({
        sessionDate: recDate,
        records: roster.map((r) => ({ enrollmentId: r.enrollment_id, status: r.status })),
      }),
    });
    setSaveMsg(res.message);
    loadAttendance();
  };

  if (!data) return <div className="p-8 text-center text-slate-500">Loading attendance analytics...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Attendance Monitoring & Analytics</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Thresholds: Good &ge;{data.thresholds.good}% · Warning {data.thresholds.warning}–{data.thresholds.good - 1}% · Critical &lt;{data.thresholds.warning}%
          </p>
        </div>
        {user?.role !== 'STUDENT' && filtersMeta && (
          <select
            value={selectedStudentId}
            onChange={(e) => setSelectedStudentId(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg max-w-xs"
          >
            <option value="">Default Student</option>
            {filtersMeta.students.map((st) => (
              <option key={st.id} value={st.id}>
                {st.full_name} ({st.student_code})
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Subject-wise Attendance + Requirement Calculator */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white p-5 rounded-xl border border-slate-200">
          <h3 className="font-display font-semibold text-base text-slate-900 mb-4">Subject-Wise Attendance %</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.subjectAttendance}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="code" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip />
                <Bar dataKey="percentage" name="Attendance %" radius={[4, 4, 0, 0]}>
                  {data.subjectAttendance.map((entry) => (
                    <Cell
                      key={entry.code}
                      fill={
                        entry.percentage >= data.thresholds.good
                          ? '#16a34a'
                          : entry.percentage >= data.thresholds.warning
                          ? '#d97706'
                          : '#dc2626'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-4 divide-y divide-slate-100">
            {data.subjectAttendance.map((s) => (
              <div key={s.code} className="py-2.5 flex items-center justify-between text-sm">
                <div>
                  <span className="font-mono text-xs text-slate-500 mr-2">{s.code}</span>
                  <span className="font-medium text-slate-900">{s.name}</span>
                </div>
                <div className="flex items-center gap-4 font-mono tabular-nums">
                  <span className="text-xs text-slate-500">
                    {s.attended_classes}/{s.total_classes}
                  </span>
                  <span
                    className={`font-semibold ${
                      s.category === 'Good'
                        ? 'text-emerald-600'
                        : s.category === 'Warning'
                        ? 'text-amber-600'
                        : 'text-rose-600'
                    }`}
                  >
                    {s.percentage}% · {s.category}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Attendance Requirement Calculator */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Calculator className="w-4 h-4 text-indigo-600" />
              <h3 className="font-display font-semibold text-base text-slate-900">Attendance Requirement Calculator</h3>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              Calculate the exact consecutive classes needed to hit your target attendance percentage.
            </p>
            <form onSubmit={handleCalculate} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Classes Attended</label>
                <input
                  type="number"
                  min={0}
                  value={calcAttended}
                  onChange={(e) => setCalcAttended(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Total Classes Held</label>
                <input
                  type="number"
                  min={1}
                  value={calcTotal}
                  onChange={(e) => setCalcTotal(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Target Attendance (%)</label>
                <input
                  type="number"
                  min={1}
                  max={99}
                  value={calcTarget}
                  onChange={(e) => setCalcTarget(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2 px-4 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg"
              >
                Calculate Required Classes
              </button>
            </form>
          </div>

          {calcResult && (
            <div className="p-4 bg-indigo-50 border border-indigo-200 rounded-lg space-y-1.5">
              <div className="font-mono text-xl font-bold text-indigo-900 tabular-nums">
                {calcResult.classesNeeded > 0
                  ? `${calcResult.classesNeeded} consecutive class(es)`
                  : `Target met (${calcResult.currentPercentage}%)`}
              </div>
              <p className="text-xs text-indigo-800 leading-relaxed">{calcResult.explanation}</p>
            </div>
          )}
        </div>
      </div>

      {/* Attendance Heatmap Calendar */}
      <div className="bg-white p-5 rounded-xl border border-slate-200">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="font-display font-semibold text-base text-slate-900">Session Attendance Heatmap</h3>
            <p className="text-xs text-slate-500">Daily attendance intensity across recorded semester dates</p>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-emerald-500 inline-block" /> 85%+</span>
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-amber-400 inline-block" /> 60-84%</span>
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-rose-500 inline-block" /> &lt;60%</span>
          </div>
        </div>
        <div className="grid grid-cols-5 sm:grid-cols-10 md:grid-cols-15 gap-2">
          {data.calendarHeatmap.map((cell) => (
            <div
              key={cell.date}
              title={`${cell.date}: ${cell.present}/${cell.total} (${cell.pct}%)`}
              className={`p-2 rounded-lg text-center border text-[11px] font-mono tabular-nums ${
                cell.pct >= 85
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : cell.pct >= 60
                  ? 'bg-amber-50 border-amber-200 text-amber-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              <div className="font-semibold">{cell.date.slice(5)}</div>
              <div>{cell.pct}%</div>
            </div>
          ))}
        </div>
      </div>

      {/* Teacher/Admin Daily Attendance Recorder & Low Attendance Alerts */}
      {(user?.role === 'ADMIN' || user?.role === 'TEACHER') && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarCheck className="w-4 h-4 text-indigo-600" />
                <h3 className="font-display font-semibold text-base text-slate-900">Record Daily Attendance</h3>
              </div>
              <button
                onClick={handleSaveRoster}
                className="px-3 py-1.5 text-xs font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
              >
                Save Session
              </button>
            </div>
            {saveMsg && (
              <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-700 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                <span>{saveMsg}</span>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <select
                value={recSubjectId}
                onChange={(e) => setRecSubjectId(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-slate-50"
              >
                {filtersMeta?.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={recDate}
                onChange={(e) => setRecDate(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-slate-50 font-mono"
              />
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {roster.slice(0, 25).map((r, idx) => (
                <div key={r.enrollment_id} className="px-3 py-2 flex items-center justify-between text-sm">
                  <div>
                    <div className="font-medium text-slate-900">{r.full_name}</div>
                    <div className="text-xs font-mono text-slate-400">{r.student_code}</div>
                  </div>
                  <select
                    value={r.status}
                    onChange={(e) => {
                      const next = [...roster];
                      next[idx] = { ...r, status: e.target.value as 'PRESENT' | 'ABSENT' | 'LATE' };
                      setRoster(next);
                    }}
                    className="px-2.5 py-1 text-xs border border-slate-200 rounded-md bg-white"
                  >
                    <option value="PRESENT">Present</option>
                    <option value="ABSENT">Absent</option>
                    <option value="LATE">Late</option>
                  </select>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <h3 className="font-display font-semibold text-base text-slate-900">
                Low-Attendance Alerts ({data.lowAlerts.length})
              </h3>
            </div>
            <div className="max-h-88 overflow-y-auto divide-y divide-slate-100">
              {data.lowAlerts.map((a) => (
                <div key={a.student_id} className="py-2.5 flex items-center justify-between text-sm">
                  <div>
                    <div className="font-medium text-slate-900">{a.full_name}</div>
                    <div className="text-xs text-slate-400 font-mono">
                      {a.student_code} · {a.department_code}
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div className={`font-semibold ${a.status === 'Critical' ? 'text-rose-600' : 'text-amber-600'}`}>
                      {a.attendance_pct}%
                    </div>
                    <div className="text-[11px] text-slate-500">{a.status}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
