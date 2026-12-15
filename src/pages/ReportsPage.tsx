import React, { useEffect, useState } from 'react';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { FilterOptions } from '../types';

const REPORT_TYPES = [
  { id: 'individual_student', title: 'Individual Student Performance Report', desc: 'Detailed internal, external, assignment marks, grade, rank, and automated insights.' },
  { id: 'class_performance', title: 'Class & Institutional Performance Report', desc: 'Aggregated KPIs, subject averages, and pass percentage breakdown.' },
  { id: 'attendance', title: 'Attendance Analytics Report', desc: 'Subject-wise attendance percentages, attended/total classes, and threshold categories.' },
  { id: 'subject_difficulty', title: 'Subject Difficulty Analysis Report', desc: 'Difficulty ranking, failure rates, and recommended academic interventions.' },
  { id: 'academic_risk', title: 'Academic Risk Prediction Report', desc: 'ML risk estimates (Low/Medium/High) with probability scores and contributing factors.' },
  { id: 'semester_comparison', title: 'Semester Comparison Report', desc: 'Semester-over-semester percentage and SGPA progression.' },
  { id: 'student_progress', title: 'Student Progress Report', desc: 'Comprehensive progress trajectory, strengths, and recommendations.' },
];

export function ReportsPage() {
  const { user, apiFetch, downloadFile } = useAuth();
  const [filtersMeta, setFiltersMeta] = useState<FilterOptions | null>(null);
  const [studentId, setStudentId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [downloading, setDownloading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<FilterOptions>('/api/dashboard/filters').then(setFiltersMeta).catch(() => {});
  }, [apiFetch]);

  const handleDownload = async (reportType: string, format: 'pdf' | 'csv' | 'xlsx') => {
    setDownloading(`${reportType}-${format}`);
    setError(null);
    try {
      const params = new URLSearchParams({ type: reportType, format });
      if (studentId) params.set('studentId', studentId);
      if (departmentId) params.set('departmentId', departmentId);
      await downloadFile(`/api/reports/download?${params.toString()}`, `edupulse_${reportType}.${format}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Academic Report Generation</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Generate downloadable PDF, Excel (.xlsx), and CSV academic intelligence reports from live records.
          </p>
        </div>

        {user?.role !== 'STUDENT' && filtersMeta && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
            >
              <option value="">All Departments</option>
              {filtersMeta.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code}
                </option>
              ))}
            </select>
            <select
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg max-w-[200px]"
            >
              <option value="">Default / First Student</option>
              {filtersMeta.students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name} ({s.student_code})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {error && <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-sm text-rose-700">{error}</div>}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {REPORT_TYPES.map((rep) => (
          <div key={rep.id} className="bg-white p-5 rounded-xl border border-slate-200 flex flex-col justify-between gap-4">
            <div>
              <h3 className="font-display font-semibold text-base text-slate-900">{rep.title}</h3>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">{rep.desc}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => handleDownload(rep.id, 'pdf')}
                disabled={downloading === `${rep.id}-pdf`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>{downloading === `${rep.id}-pdf` ? 'Generating...' : 'PDF'}</span>
              </button>
              <button
                onClick={() => handleDownload(rep.id, 'xlsx')}
                disabled={downloading === `${rep.id}-xlsx`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-lg"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                <span>Excel</span>
              </button>
              <button
                onClick={() => handleDownload(rep.id, 'csv')}
                disabled={downloading === `${rep.id}-csv`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-lg"
              >
                <Download className="w-3.5 h-3.5 text-slate-500" />
                <span>CSV</span>
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
