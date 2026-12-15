import React, { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Edit3, Save, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { FilterOptions } from '../types';

interface SubjectMarkRow {
  enrollment_id: number;
  subject_code: string;
  subject_name: string;
  internal_marks: number;
  external_marks: number;
  assignment_marks: number;
  total_marks: number;
  percentage: number;
  grade: string;
  pass_status: string;
  class_average: number;
  attendancePct: number;
  teacher_feedback: string | null;
}

interface StudentProfileData {
  student: {
    id: number;
    student_code: string;
    full_name: string;
    email: string;
    current_semester: number;
    department_name: string;
    department_code: string;
  };
  summary: {
    overallAvg: number;
    overallGrade: string;
    cgpa: number;
    classRank: number;
    classSize: number;
    passStatus: string;
  };
  currentSubjects: SubjectMarkRow[];
  semesterTrend: Array<{ semester: string; semesterNumber: number; percentage: number; sgpa: number }>;
  insights: string[];
  risk: {
    model_name: string;
    risk_level: string;
    contributing_factors: string[];
  } | null;
  assignments: Array<{
    id: number;
    title: string;
    subject_name: string;
    due_date: string;
    obtained_score: number;
    max_score: number;
    submitted_status: string;
  }>;
}

export function StudentProfilePage({ selectedStudentId }: { selectedStudentId?: number }) {
  const { user, apiFetch } = useAuth();
  const [studentChoices, setStudentChoices] = useState<Array<{ id: number; student_code: string; full_name: string }>>([]);
  const [activeId, setActiveId] = useState<number>(selectedStudentId ?? user?.studentId ?? 1);
  const [profile, setProfile] = useState<StudentProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [editingRow, setEditingRow] = useState<SubjectMarkRow | null>(null);
  const [marksForm, setMarksForm] = useState({ internal: 0, external: 0, assignment: 0, feedback: '' });
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (selectedStudentId) setActiveId(selectedStudentId);
  }, [selectedStudentId]);

  useEffect(() => {
    if (user?.role !== 'STUDENT') {
      apiFetch<FilterOptions>('/api/dashboard/filters').then((res) => {
        setStudentChoices(res.students);
        if (!selectedStudentId && res.students[0]) {
          setActiveId(res.students[0].id);
        }
      });
    }
  }, [apiFetch, user?.role, selectedStudentId]);

  const loadProfile = useCallback(() => {
    if (!activeId) return;
    setLoading(true);
    apiFetch<StudentProfileData>(`/api/students/${activeId}`)
      .then(setProfile)
      .finally(() => setLoading(false));
  }, [apiFetch, activeId]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const startEdit = (row: SubjectMarkRow) => {
    setEditingRow(row);
    setMarksForm({
      internal: row.internal_marks,
      external: row.external_marks,
      assignment: row.assignment_marks,
      feedback: row.teacher_feedback ?? '',
    });
  };

  const saveMarks = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRow) return;
    try {
      await apiFetch(`/api/students/marks/${editingRow.enrollment_id}`, {
        method: 'PUT',
        body: JSON.stringify({
          internalMarks: Number(marksForm.internal),
          externalMarks: Number(marksForm.external),
          assignmentMarks: Number(marksForm.assignment),
          teacherFeedback: marksForm.feedback,
        }),
      });
      setEditingRow(null);
      setStatusMsg('Marks and academic feedback updated; risk scores recalculated.');
      loadProfile();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to update marks.');
    }
  };

  if (loading && !profile) {
    return <div className="p-8 text-center text-slate-500">Loading individual student analytics...</div>;
  }
  if (!profile) {
    return <div className="p-8 text-center text-slate-500">Student record not available.</div>;
  }

  return (
    <div className="space-y-6">
      {/* Header + Student Selector for Teachers/Admin */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-slate-200">
        <div>
          <div className="text-xs text-slate-500 flex items-center gap-2">
            <span className="font-mono">{profile.student.student_code}</span>
            <span aria-hidden="true">·</span>
            <span>{profile.student.department_name}</span>
            <span aria-hidden="true">·</span>
            <span>Semester {profile.student.current_semester}</span>
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900 mt-1">{profile.student.full_name}</h1>
        </div>

        {user?.role !== 'STUDENT' && studentChoices.length > 0 && (
          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-slate-500">Inspect Student:</label>
            <select
              value={activeId}
              onChange={(e) => setActiveId(Number(e.target.value))}
              className="px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg max-w-xs"
            >
              {studentChoices.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.full_name} ({st.student_code})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {statusMsg && (
        <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-lg text-sm text-indigo-800 flex items-center justify-between">
          <span>{statusMsg}</span>
          <button onClick={() => setStatusMsg(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 5 Summary Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs text-slate-500">Current Percentage</div>
          <div className="font-mono text-2xl font-bold text-slate-900 mt-1 tabular-nums">{profile.summary.overallAvg}%</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs text-slate-500">Overall Grade</div>
          <div className="font-mono text-2xl font-bold text-indigo-600 mt-1">{profile.summary.overallGrade}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs text-slate-500">Cumulative CGPA</div>
          <div className="font-mono text-2xl font-bold text-slate-900 mt-1 tabular-nums">{profile.summary.cgpa}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs text-slate-500">Class Rank</div>
          <div className="font-mono text-2xl font-bold text-slate-900 mt-1 tabular-nums">
            #{profile.summary.classRank} <span className="text-sm font-normal text-slate-400">/ {profile.summary.classSize}</span>
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs text-slate-500">ML Risk Status</div>
          <div
            className={`font-display text-lg font-bold mt-1.5 ${
              profile.risk?.risk_level === 'HIGH'
                ? 'text-rose-600'
                : profile.risk?.risk_level === 'MEDIUM'
                ? 'text-amber-600'
                : 'text-emerald-600'
            }`}
          >
            {profile.risk?.risk_level ?? 'LOW'} RISK
          </div>
        </div>
      </div>

      {/* Automatic Insights */}
      <div className="bg-white p-5 rounded-xl border border-slate-200">
        <h3 className="font-display font-semibold text-base text-slate-900 mb-3">
          Automatic Academic Insights
        </h3>
        <ul className="space-y-2 text-sm text-slate-700">
          {profile.insights.map((ins, i) => (
            <li key={i} className="flex items-start gap-2">
              <span className="text-indigo-600 font-bold">•</span>
              <span>{ins}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* 4 Charts: Subject Bar, Class Average Comparison, Performance Trend Line, Subject Strengths Radar */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-5 rounded-xl border border-slate-200">
          <h3 className="font-display font-semibold text-base text-slate-900 mb-4">
            Subject Marks vs Class Average
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={profile.currentSubjects}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="subject_code" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="percentage" name="Student %" fill="#4f46e5" radius={[3, 3, 0, 0]} />
                <Bar dataKey="class_average" name="Class Avg %" fill="#cbd5e1" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200">
          <h3 className="font-display font-semibold text-base text-slate-900 mb-4">
            Subject Strengths Radar
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={profile.currentSubjects}>
                <PolarGrid stroke="#e2e8f0" />
                <PolarAngleAxis dataKey="subject_code" tick={{ fontSize: 11, fill: '#475569' }} />
                <PolarRadiusAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                <Radar name="Score %" dataKey="percentage" stroke="#4f46e5" fill="#6366f1" fillOpacity={0.35} />
                <Radar name="Attendance %" dataKey="attendancePct" stroke="#16a34a" fill="#16a34a" fillOpacity={0.15} />
                <Legend />
                <Tooltip />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 lg:col-span-2">
          <h3 className="font-display font-semibold text-base text-slate-900 mb-4">
            Semester-Over-Semester Performance Trend
          </h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={profile.semesterTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="semester" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis domain={[40, 100]} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip />
                <Line type="monotone" dataKey="percentage" name="Average %" stroke="#4f46e5" strokeWidth={2.5} dot={{ r: 5 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Detailed Subject Marks Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="font-display font-semibold text-base text-slate-900">
            Current Semester Subject Breakdown
          </h3>
          <span className="text-xs text-slate-500">Internal (30) + External (60) + Assignment (10)</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Subject</th>
                <th className="py-3 px-4 text-right">Internal</th>
                <th className="py-3 px-4 text-right">External</th>
                <th className="py-3 px-4 text-right">Assign.</th>
                <th className="py-3 px-4 text-right">Total %</th>
                <th className="py-3 px-4 text-right">Class Avg</th>
                <th className="py-3 px-4">Grade</th>
                <th className="py-3 px-4 text-right">Attendance</th>
                <th className="py-3 px-4">Status</th>
                {(user?.role === 'ADMIN' || user?.role === 'TEACHER') && <th className="py-3 px-4 text-right">Edit</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {profile.currentSubjects.map((s) => (
                <tr key={s.enrollment_id} className="hover:bg-slate-50">
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-900">{s.subject_name}</div>
                    <div className="text-xs text-slate-400 font-mono">{s.subject_code}</div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{s.internal_marks}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{s.external_marks}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{s.assignment_marks}</td>
                  <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">{s.percentage}%</td>
                  <td className="py-3 px-4 text-right font-mono text-slate-500 tabular-nums">{s.class_average}%</td>
                  <td className="py-3 px-4 font-mono font-semibold text-indigo-700">{s.grade}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{s.attendancePct}%</td>
                  <td className="py-3 px-4">
                    <span className={`text-xs font-semibold ${s.pass_status === 'PASS' ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {s.pass_status}
                    </span>
                  </td>
                  {(user?.role === 'ADMIN' || user?.role === 'TEACHER') && (
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => startEdit(s)}
                        className="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-md"
                        title="Update marks & feedback"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Marks Modal */}
      {editingRow && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-slate-900">
                Update Marks — {editingRow.subject_code}
              </h3>
              <button onClick={() => setEditingRow(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={saveMarks} className="space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Internal (0-30)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="30"
                    value={marksForm.internal}
                    onChange={(e) => setMarksForm({ ...marksForm, internal: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">External (0-60)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="60"
                    value={marksForm.external}
                    onChange={(e) => setMarksForm({ ...marksForm, external: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Assign (0-10)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="10"
                    value={marksForm.assignment}
                    onChange={(e) => setMarksForm({ ...marksForm, assignment: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Academic Feedback</label>
                <textarea
                  rows={3}
                  value={marksForm.feedback}
                  onChange={(e) => setMarksForm({ ...marksForm, feedback: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditingRow(null)} className="px-4 py-2 text-sm text-slate-600 rounded-lg hover:bg-slate-100">
                  Cancel
                </button>
                <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-700">
                  <Save className="w-4 h-4" />
                  <span>Save & Recalculate</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
