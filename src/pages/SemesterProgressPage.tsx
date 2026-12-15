import React, { useEffect, useState } from 'react';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { FilterOptions } from '../types';

interface ProgressData {
  student: { id: number; full_name: string; student_code: string; current_semester: number };
  summary: { overallAvg: number; cgpa: number };
  semesterTrend: Array<{ semester: string; semesterNumber: number; percentage: number; sgpa: number }>;
  allSubjectsHistory: Array<{
    semester_number: number;
    subject_code: string;
    subject_name: string;
    percentage: number;
    grade: string;
    grade_points: number;
  }>;
}

export function SemesterProgressPage() {
  const { user, apiFetch } = useAuth();
  const [students, setStudents] = useState<Array<{ id: number; student_code: string; full_name: string }>>([]);
  const [activeId, setActiveId] = useState<number>(user?.studentId ?? 1);
  const [data, setData] = useState<ProgressData | null>(null);

  useEffect(() => {
    if (user?.role !== 'STUDENT') {
      apiFetch<FilterOptions>('/api/dashboard/filters').then((res) => {
        setStudents(res.students);
        if (res.students[0]) setActiveId(res.students[0].id);
      });
    }
  }, [apiFetch, user?.role]);

  useEffect(() => {
    if (!activeId) return;
    apiFetch<ProgressData>(`/api/students/${activeId}`).then(setData);
  }, [apiFetch, activeId]);

  if (!data) return <div className="p-8 text-center text-slate-500">Loading semester progression...</div>;

  const trend = data.semesterTrend;
  const first = trend[0];
  const last = trend[trend.length - 1];
  const pctDelta = first && last ? Number((last.percentage - first.percentage).toFixed(1)) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Semester-Wise Progress Tracker</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            SGPA, CGPA, and multi-semester academic trajectory for {data.student.full_name}.
          </p>
        </div>
        {user?.role !== 'STUDENT' && students.length > 0 && (
          <select
            value={activeId}
            onChange={(e) => setActiveId(Number(e.target.value))}
            className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg max-w-xs"
          >
            {students.map((st) => (
              <option key={st.id} value={st.id}>
                {st.full_name} ({st.student_code})
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Trajectory Summary Card */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          {pctDelta >= 0 ? (
            <TrendingUp className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <TrendingDown className="w-6 h-6 text-rose-600 shrink-0 mt-0.5" />
          )}
          <div>
            <h2 className="font-display font-semibold text-lg text-slate-900">
              {first && last && first.semesterNumber !== last.semesterNumber
                ? pctDelta >= 0
                  ? `Academic performance improved by +${pctDelta} percentage points from Semester ${first.semesterNumber} to Semester ${last.semesterNumber}.`
                  : `Academic performance declined by ${Math.abs(pctDelta)} percentage points from Semester ${first.semesterNumber} to Semester ${last.semesterNumber}.`
                : `Current Semester Percentage: ${data.summary.overallAvg}%`}
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Calculated directly from completed and active semester subject marks.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-6 shrink-0 font-mono tabular-nums">
          <div>
            <div className="text-xs text-slate-400">Cumulative CGPA</div>
            <div className="text-2xl font-bold text-indigo-600">{data.summary.cgpa}</div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Latest Avg</div>
            <div className="text-2xl font-bold text-slate-900">{data.summary.overallAvg}%</div>
          </div>
        </div>
      </div>

      {/* SGPA & Percentage Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-5 rounded-xl border border-slate-200">
          <h3 className="font-display font-semibold text-base text-slate-900 mb-4">Semester Percentage Progression</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="semester" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis domain={[35, 100]} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="percentage" name="Percentage %" stroke="#4f46e5" strokeWidth={2.5} dot={{ r: 5 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200">
          <h3 className="font-display font-semibold text-base text-slate-900 mb-4">SGPA Trajectory (Scale 10.0)</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="semester" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis domain={[0, 10]} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="sgpa" name="SGPA" stroke="#7c3aed" strokeWidth={2.5} dot={{ r: 5 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Full Semester Subject History */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="font-display font-semibold text-base text-slate-900">Complete Multi-Semester Subject Transcript</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Semester</th>
                <th className="py-3 px-4">Code</th>
                <th className="py-3 px-4">Subject Name</th>
                <th className="py-3 px-4 text-right">Percentage</th>
                <th className="py-3 px-4">Grade</th>
                <th className="py-3 px-4 text-right">Grade Points</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.allSubjectsHistory.map((row, idx) => (
                <tr key={idx} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4 font-mono text-xs text-slate-600">Sem {row.semester_number}</td>
                  <td className="py-2.5 px-4 font-mono text-xs text-slate-500">{row.subject_code}</td>
                  <td className="py-2.5 px-4 font-medium text-slate-900">{row.subject_name}</td>
                  <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">{row.percentage}%</td>
                  <td className="py-2.5 px-4 font-mono font-semibold text-indigo-700">{row.grade}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">{row.grade_points.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
