import React, { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useAuth } from '../context/AuthContext';
import { Department } from '../types';

interface SubjectDifficultyItem {
  difficultyRank: number;
  id: number;
  code: string;
  name: string;
  department_code: string;
  semester_number: number;
  avg_marks: number;
  min_marks: number;
  max_marks: number;
  pass_percentage: number;
  failure_rate: number;
  total_students: number;
  difficultyLabel: string;
  insight: string;
}

export function SubjectDifficultyPage() {
  const { apiFetch } = useAuth();
  const [departments, setDepartments] = useState<Department[]>([]);
  const [departmentId, setDepartmentId] = useState('');
  const [data, setData] = useState<{ overallAvg: number; subjects: SubjectDifficultyItem[] } | null>(null);

  useEffect(() => {
    apiFetch<{ departments: Department[] }>('/api/dashboard/filters').then((r) => setDepartments(r.departments));
  }, [apiFetch]);

  useEffect(() => {
    const q = departmentId ? `?departmentId=${departmentId}` : '';
    apiFetch<typeof data>(`/api/dashboard/subject-difficulty${q}`).then(setData);
  }, [apiFetch, departmentId]);

  if (!data) return <div className="p-8 text-center text-slate-500">Analyzing subject difficulty...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Subject Difficulty Analysis</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Ranked from lowest to highest class average · Institutional baseline: <span className="font-mono font-semibold">{data.overallAvg}%</span>
          </p>
        </div>
        <select
          value={departmentId}
          onChange={(e) => setDepartmentId(e.target.value)}
          className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
        >
          <option value="">All Departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.code} — {d.name}
            </option>
          ))}
        </select>
      </div>

      <div className="bg-white p-5 rounded-xl border border-slate-200">
        <h3 className="font-display font-semibold text-base text-slate-900 mb-4">
          Average Marks vs Pass Rate by Subject
        </h3>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.subjects.slice(0, 12)}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="code" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="avg_marks" name="Class Avg %" fill="#4f46e5" radius={[3, 3, 0, 0]} />
              <Bar dataKey="pass_percentage" name="Pass Rate %" fill="#16a34a" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Rank</th>
                <th className="py-3 px-4">Subject</th>
                <th className="py-3 px-4">Dept / Sem</th>
                <th className="py-3 px-4 text-right">Avg %</th>
                <th className="py-3 px-4 text-right">Pass %</th>
                <th className="py-3 px-4 text-right">Fail Rate</th>
                <th className="py-3 px-4">Difficulty</th>
                <th className="py-3 px-4">Dynamic Insight</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {data.subjects.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-mono font-semibold text-slate-500 tabular-nums">#{s.difficultyRank}</td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-900">{s.name}</div>
                    <div className="text-xs font-mono text-slate-400">{s.code}</div>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600">
                    {s.department_code} · Sem {s.semester_number}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">{s.avg_marks}%</td>
                  <td className="py-3 px-4 text-right font-mono text-emerald-700 tabular-nums">{s.pass_percentage}%</td>
                  <td className="py-3 px-4 text-right font-mono text-rose-600 tabular-nums">{s.failure_rate}%</td>
                  <td className="py-3 px-4">
                    <span
                      className={`text-xs font-semibold ${
                        s.difficultyLabel === 'Challenging'
                          ? 'text-rose-600'
                          : s.difficultyLabel === 'Moderate'
                          ? 'text-amber-600'
                          : 'text-emerald-600'
                      }`}
                    >
                      {s.difficultyLabel}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600 max-w-md">{s.insight}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
