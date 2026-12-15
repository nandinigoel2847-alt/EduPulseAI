import React, { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Award, Calendar, CheckCircle2, Filter, RotateCcw, TrendingUp, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { FilterOptions, PageRoute } from '../types';

interface DashboardData {
  kpis: {
    totalStudents: number;
    avgPercentage: number;
    avgAttendance: number;
    passPercentage: number;
    highRiskStudents: number;
    topPerformingStudents: number;
  };
  charts: {
    subjectAverages: Array<{ code: string; name: string; avg_marks: number; pass_rate: number }>;
    semesterPerformance: Array<{ semester: number; avg_percentage: number; avg_sgpa: number }>;
    attendanceDistribution: Array<{ category: string; count: number }>;
    gradeDistribution: Array<{ grade: string; count: number }>;
    passFailComparison: Array<{ status: string; count: number }>;
    monthlyTrends: Array<{ month: string; attendance_pct: number; sessions: number }>;
    studentComparison: Array<{ name: string; score: number; attendance: number }>;
    riskDistribution: Array<{ level: string; count: number }>;
  };
}

export function DashboardPage({ onNavigate }: { onNavigate: (page: PageRoute, studentId?: number) => void }) {
  const { user, apiFetch } = useAuth();
  const [filtersMeta, setFiltersMeta] = useState<FilterOptions | null>(null);
  const [departmentId, setDepartmentId] = useState<string>('');
  const [semester, setSemester] = useState<string>('');
  const [academicYear, setAcademicYear] = useState<string>('');
  const [subjectId, setSubjectId] = useState<string>('');
  const [studentId, setStudentId] = useState<string>('');
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<FilterOptions>('/api/dashboard/filters')
      .then(setFiltersMeta)
      .catch(() => {});
  }, [apiFetch]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams();
    if (departmentId) params.set('departmentId', departmentId);
    if (semester) params.set('semester', semester);
    if (academicYear) params.set('academicYear', academicYear);
    if (subjectId) params.set('subjectId', subjectId);
    if (studentId) params.set('studentId', studentId);

    apiFetch<DashboardData>(`/api/dashboard/analytics?${params.toString()}`)
      .then((res) => {
        if (active) {
          setData(res);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [apiFetch, departmentId, semester, academicYear, subjectId, studentId]);

  const resetFilters = () => {
    setDepartmentId('');
    setSemester('');
    setAcademicYear('');
    setSubjectId('');
    setStudentId('');
  };

  const kpiCards = data
    ? [
        { label: 'Total Students', value: String(data.kpis.totalStudents), sub: 'Evaluated cohort', icon: Users, color: 'text-indigo-600' },
        { label: 'Avg Academic %', value: `${data.kpis.avgPercentage}%`, sub: 'Weighted mean', icon: TrendingUp, color: 'text-blue-600' },
        { label: 'Avg Attendance', value: `${data.kpis.avgAttendance}%`, sub: 'Session presence', icon: Calendar, color: 'text-violet-600' },
        { label: 'Overall Pass Rate', value: `${data.kpis.passPercentage}%`, sub: 'Subject pass ratio', icon: CheckCircle2, color: 'text-emerald-600' },
        { label: 'High-Risk Students', value: String(data.kpis.highRiskStudents), sub: 'Needs intervention', icon: AlertTriangle, color: 'text-rose-600' },
        { label: 'Top Performers (85%+)', value: String(data.kpis.topPerformingStudents), sub: 'Distinction band', icon: Award, color: 'text-indigo-700' },
      ]
    : [];

  return (
    <div className="space-y-6">
      {/* Header & Quick Intelligence Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Academic Intelligence Overview
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Real-time analytics calculated from stored enrollment, marks, attendance, and ML risk records (demonstration dataset).
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => onNavigate('risk-prediction')}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap"
          >
            Inspect ML Risk
          </button>
          <button
            onClick={() => onNavigate('edubuddy')}
            className="px-3.5 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg whitespace-nowrap"
          >
            Open EduBuddy AI
          </button>
        </div>
      </div>

      {/* 5 Dynamic Dashboard Filters */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 mr-1">
          <Filter className="w-3.5 h-3.5 text-indigo-600" />
          <span>Filters</span>
        </div>

        {user?.role !== 'STUDENT' && (
          <select
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-indigo-500"
          >
            <option value="">All Departments</option>
            {filtersMeta?.departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>
        )}

        <select
          value={semester}
          onChange={(e) => setSemester(e.target.value)}
          className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-indigo-500"
        >
          <option value="">All Semesters</option>
          {filtersMeta?.semesters.map((s) => (
            <option key={s} value={s}>
              Semester {s}
            </option>
          ))}
        </select>

        <select
          value={academicYear}
          onChange={(e) => setAcademicYear(e.target.value)}
          className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-indigo-500"
        >
          <option value="">All Academic Years</option>
          {filtersMeta?.academicYears.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>

        <select
          value={subjectId}
          onChange={(e) => setSubjectId(e.target.value)}
          className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 max-w-[200px] focus:outline-none focus:border-indigo-500"
        >
          <option value="">All Subjects</option>
          {filtersMeta?.subjects.map((sub) => (
            <option key={sub.id} value={sub.id}>
              {sub.code} — {sub.name}
            </option>
          ))}
        </select>

        {user?.role !== 'STUDENT' && (
          <select
            value={studentId}
            onChange={(e) => setStudentId(e.target.value)}
            className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 max-w-[200px] focus:outline-none focus:border-indigo-500"
          >
            <option value="">All Students</option>
            {filtersMeta?.students.map((st) => (
              <option key={st.id} value={st.id}>
                {st.full_name} ({st.student_code})
              </option>
            ))}
          </select>
        )}

        <button
          onClick={resetFilters}
          className="ml-auto flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset</span>
        </button>
      </div>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-sm text-rose-700">{error}</div>
      )}

      {/* 6 KPI Cards */}
      {loading && !data ? (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
          {kpiCards.map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.label} className="bg-white p-4 rounded-xl border border-slate-200 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-500 truncate">{card.label}</span>
                  <Icon className={`w-4 h-4 shrink-0 ${card.color}`} />
                </div>
                <div className="mt-2">
                  <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums">{card.value}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{card.sub}</div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 8 Interactive Visualizations */}
      {data && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* 1. Subject-wise Average Marks */}
          <div className="bg-white p-5 rounded-xl border border-slate-200">
            <div className="mb-4">
              <h3 className="font-display font-semibold text-base text-slate-900">Subject-Wise Average Marks</h3>
              <p className="text-xs text-slate-500">Mean percentage across filtered enrollments</p>
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.charts.subjectAverages.slice(0, 10)}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="code" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Bar dataKey="avg_marks" name="Average %" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 2. Semester-wise Performance */}
          <div className="bg-white p-5 rounded-xl border border-slate-200">
            <div className="mb-4">
              <h3 className="font-display font-semibold text-base text-slate-900">Semester-Wise Performance</h3>
              <p className="text-xs text-slate-500">Progression of average percentage by semester</p>
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.charts.semesterPerformance}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="semester" tickFormatter={(v) => `Sem ${v}`} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="avg_percentage" name="Avg %" stroke="#6366f1" strokeWidth={2.5} dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 3. Attendance Distribution */}
          <div className="bg-white p-5 rounded-xl border border-slate-200">
            <div className="mb-4">
              <h3 className="font-display font-semibold text-base text-slate-900">Attendance Distribution</h3>
              <p className="text-xs text-slate-500">Good, Warning, and Critical institutional bands</p>
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.charts.attendanceDistribution}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Students" radius={[4, 4, 0, 0]}>
                    <Cell fill="#16a34a" />
                    <Cell fill="#d97706" />
                    <Cell fill="#dc2626" />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 4. Grade Distribution */}
          <div className="bg-white p-5 rounded-xl border border-slate-200">
            <div className="mb-4">
              <h3 className="font-display font-semibold text-base text-slate-900">Grade Distribution</h3>
              <p className="text-xs text-slate-500">Count of subject enrollments per grade tier</p>
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.charts.gradeDistribution}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="grade" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Enrollments" fill="#7c3aed" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 5. Pass vs Fail Comparison */}
          <div className="bg-white p-5 rounded-xl border border-slate-200">
            <div className="mb-4">
              <h3 className="font-display font-semibold text-base text-slate-900">Pass vs Fail Comparison</h3>
              <p className="text-xs text-slate-500">Subject clearance distribution</p>
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.charts.passFailComparison}
                    dataKey="count"
                    nameKey="status"
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={88}
                    paddingAngle={3}
                  >
                    <Cell fill="#16a34a" />
                    <Cell fill="#dc2626" />
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 6. Monthly Attendance Trends */}
          <div className="bg-white p-5 rounded-xl border border-slate-200">
            <div className="mb-4">
              <h3 className="font-display font-semibold text-base text-slate-900">Monthly Attendance Trends</h3>
              <p className="text-xs text-slate-500">Session attendance rate over recent academic months</p>
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.charts.monthlyTrends}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis domain={[40, 100]} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Area type="monotone" dataKey="attendance_pct" name="Attendance %" stroke="#2563eb" fill="#dbeafe" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 7. Student Performance Comparison */}
          <div className="bg-white p-5 rounded-xl border border-slate-200">
            <div className="mb-4">
              <h3 className="font-display font-semibold text-base text-slate-900">Top Cohort Performance Comparison</h3>
              <p className="text-xs text-slate-500">Academic score vs attendance across leading profiles</p>
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.charts.studentComparison}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748b' }} interval={0} angle={-15} textAnchor="end" height={45} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="score" name="Score %" fill="#4f46e5" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="attendance" name="Attendance %" fill="#94a3b8" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 8. Academic Risk Distribution */}
          <div className="bg-white p-5 rounded-xl border border-slate-200">
            <div className="mb-4">
              <h3 className="font-display font-semibold text-base text-slate-900">Academic Risk Distribution</h3>
              <p className="text-xs text-slate-500">ML-estimated risk breakdown (Low / Medium / High)</p>
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.charts.riskDistribution}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="level" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Students" radius={[4, 4, 0, 0]}>
                    <Cell fill="#16a34a" />
                    <Cell fill="#d97706" />
                    <Cell fill="#dc2626" />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
