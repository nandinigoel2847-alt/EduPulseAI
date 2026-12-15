import React, { useEffect, useState } from 'react';
import { Award, Calendar, TrendingUp, Trophy } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { FilterOptions } from '../types';

interface LeaderboardData {
  overallTop: Array<{
    rank: number;
    studentCode: string;
    displayName: string;
    departmentCode: string;
    semester: number;
    percentage: number;
    cgpa: number;
    attendancePct: number;
    isSelf: boolean;
  }>;
  highestAttendance: Array<{
    rank: number;
    studentCode: string;
    displayName: string;
    departmentCode: string;
    attendancePct: number;
    percentage: number;
  }>;
  mostImproved: Array<{
    rank: number;
    studentCode: string;
    displayName: string;
    departmentCode: string;
    sem1Pct: number;
    currentPct: number;
    improvement: number;
  }>;
  subjectToppers: Array<{
    subjectCode: string;
    subjectName: string;
    studentName: string;
    studentCode: string;
    percentage: number;
  }>;
}

export function LeaderboardPage() {
  const { apiFetch } = useAuth();
  const [filtersMeta, setFiltersMeta] = useState<FilterOptions | null>(null);
  const [departmentId, setDepartmentId] = useState('');
  const [semester, setSemester] = useState('');
  const [tab, setTab] = useState<'overall' | 'attendance' | 'improved' | 'subjects'>('overall');
  const [data, setData] = useState<LeaderboardData | null>(null);

  useEffect(() => {
    apiFetch<FilterOptions>('/api/dashboard/filters').then(setFiltersMeta).catch(() => {});
  }, [apiFetch]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (departmentId) params.set('departmentId', departmentId);
    if (semester) params.set('semester', semester);
    apiFetch<LeaderboardData>(`/api/dashboard/leaderboard?${params.toString()}`).then(setData);
  }, [apiFetch, departmentId, semester]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Student Rankings & Leaderboard</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Privacy-aware academic honor roll, top attendance, and most improved trajectories.
          </p>
        </div>
        <div className="flex items-center gap-2">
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
          <select
            value={semester}
            onChange={(e) => setSemester(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
          >
            <option value="">All Semesters</option>
            {filtersMeta?.semesters.map((s) => (
              <option key={s} value={s}>
                Sem {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Category Tabs */}
      <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 w-fit">
        {[
          { id: 'overall', label: 'Overall Top 15', icon: Trophy },
          { id: 'attendance', label: 'Highest Attendance', icon: Calendar },
          { id: 'improved', label: 'Most Improved', icon: TrendingUp },
          { id: 'subjects', label: 'Subject Toppers', icon: Award },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5 text-indigo-600" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {!data ? (
        <div className="p-8 text-center text-slate-500">Loading leaderboard...</div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          {tab === 'overall' && (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Rank</th>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Dept</th>
                  <th className="py-3 px-4">Sem</th>
                  <th className="py-3 px-4 text-right">Overall %</th>
                  <th className="py-3 px-4 text-right">CGPA</th>
                  <th className="py-3 px-4 text-right">Attendance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.overallTop.map((r) => (
                  <tr key={r.studentCode} className={r.isSelf ? 'bg-indigo-50/60' : 'hover:bg-slate-50'}>
                    <td className="py-3 px-4 font-mono font-bold text-indigo-600 tabular-nums">#{r.rank}</td>
                    <td className="py-3 px-4 font-medium text-slate-900">{r.displayName}</td>
                    <td className="py-3 px-4 text-slate-600">{r.departmentCode}</td>
                    <td className="py-3 px-4 font-mono tabular-nums">Sem {r.semester}</td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">{r.percentage}%</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{r.cgpa}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{r.attendancePct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'attendance' && (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Rank</th>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4 text-right">Attendance %</th>
                  <th className="py-3 px-4 text-right">Academic %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.highestAttendance.map((r) => (
                  <tr key={r.studentCode} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-bold text-emerald-600 tabular-nums">#{r.rank}</td>
                    <td className="py-3 px-4 font-medium text-slate-900">{r.displayName}</td>
                    <td className="py-3 px-4 text-slate-600">{r.departmentCode}</td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-emerald-700 tabular-nums">{r.attendancePct}%</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{r.percentage}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'improved' && (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Rank</th>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Dept</th>
                  <th className="py-3 px-4 text-right">Sem 1 %</th>
                  <th className="py-3 px-4 text-right">Current %</th>
                  <th className="py-3 px-4 text-right">Gain</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.mostImproved.map((r) => (
                  <tr key={r.studentCode} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-bold text-indigo-600 tabular-nums">#{r.rank}</td>
                    <td className="py-3 px-4 font-medium text-slate-900">{r.displayName}</td>
                    <td className="py-3 px-4 text-slate-600">{r.departmentCode}</td>
                    <td className="py-3 px-4 text-right font-mono text-slate-500 tabular-nums">{r.sem1Pct}%</td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">{r.currentPct}%</td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-emerald-600 tabular-nums">
                      +{r.improvement} pts
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'subjects' && (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Subject Name</th>
                  <th className="py-3 px-4">Top Scorer</th>
                  <th className="py-3 px-4 text-right">Top Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.subjectToppers.map((r) => (
                  <tr key={r.subjectCode} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono text-xs text-slate-500">{r.subjectCode}</td>
                    <td className="py-3 px-4 font-medium text-slate-900">{r.subjectName}</td>
                    <td className="py-3 px-4 text-slate-700">
                      {r.studentName} <span className="text-xs font-mono text-slate-400">({r.studentCode})</span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-indigo-600 tabular-nums">{r.percentage}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
