import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import { FilterOptions } from '../types';

export function PerformanceAnalyticsPage() {
  const { user, apiFetch } = useAuth();
  const [filtersMeta, setFiltersMeta] = useState<FilterOptions | null>(null);
  const [departmentId, setDepartmentId] = useState('');
  const [semester, setSemester] = useState('');
  const [analytics, setAnalytics] = useState<{
    kpis: { avgPercentage: number; passPercentage: number; topPerformingStudents: number; totalStudents: number };
    charts: {
      subjectAverages: Array<{ code: string; name: string; avg_marks: number; pass_rate: number; enrollments: number }>;
      gradeDistribution: Array<{ grade: string; count: number }>;
      passFailComparison: Array<{ status: string; count: number }>;
      studentComparison: Array<{ name: string; score: number; attendance: number }>;
    };
  } | null>(null);

  useEffect(() => {
    apiFetch<FilterOptions>('/api/dashboard/filters').then(setFiltersMeta).catch(() => {});
  }, [apiFetch]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (departmentId) params.set('departmentId', departmentId);
    if (semester) params.set('semester', semester);
    apiFetch<typeof analytics>(`/api/dashboard/analytics?${params.toString()}`).then(setAnalytics);
  }, [apiFetch, departmentId, semester]);

  if (!analytics) return <div className="p-8 text-center text-slate-500">Loading performance analytics...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Performance Analytics</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Comprehensive evaluation of subject averages, grade spread, and pass-fail ratios.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {user?.role !== 'STUDENT' && (
            <select
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
            >
              <option value="">All Departments</option>
              {filtersMeta?.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code}
                </option>
              ))}
            </select>
          )}
          <select
            value={semester}
            onChange={(e) => setSemester(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
          >
            <option value="">All Semesters</option>
            {filtersMeta?.semesters.map((s) => (
              <option key={s} value={s}>
                Semester {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs text-slate-500">Evaluated Students</div>
          <div className="font-mono text-2xl font-bold text-slate-900 mt-1 tabular-nums">{analytics.kpis.totalStudents}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs text-slate-500">Mean Score</div>
          <div className="font-mono text-2xl font-bold text-indigo-600 mt-1 tabular-nums">{analytics.kpis.avgPercentage}%</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs text-slate-500">Overall Pass Rate</div>
          <div className="font-mono text-2xl font-bold text-emerald-600 mt-1 tabular-nums">{analytics.kpis.passPercentage}%</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs text-slate-500">Distinction (85%+)</div>
          <div className="font-mono text-2xl font-bold text-slate-900 mt-1 tabular-nums">{analytics.kpis.topPerformingStudents}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-5 rounded-xl border border-slate-200">
          <h3 className="font-display font-semibold text-base text-slate-900 mb-4">Grade Spread</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.charts.gradeDistribution}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="grade" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip />
                <Bar dataKey="count" name="Enrollments" fill="#4f46e5" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200">
          <h3 className="font-display font-semibold text-base text-slate-900 mb-4">Pass vs Fail Ratio</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={analytics.charts.passFailComparison} dataKey="count" nameKey="status" cx="50%" cy="50%" outerRadius={85} label>
                  <Cell fill="#16a34a" />
                  <Cell fill="#dc2626" />
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="font-display font-semibold text-base text-slate-900">Subject Performance Matrix</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Code</th>
                <th className="py-3 px-4">Subject Name</th>
                <th className="py-3 px-4 text-right">Enrollments</th>
                <th className="py-3 px-4 text-right">Average Score</th>
                <th className="py-3 px-4 text-right">Pass Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {analytics.charts.subjectAverages.map((sub) => (
                <tr key={sub.code} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-mono text-xs text-slate-600">{sub.code}</td>
                  <td className="py-3 px-4 font-medium text-slate-900">{sub.name}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{sub.enrollments}</td>
                  <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">{sub.avg_marks}%</td>
                  <td className="py-3 px-4 text-right font-mono text-emerald-700 tabular-nums">{sub.pass_rate}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
