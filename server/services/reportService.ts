import PDFDocument from 'pdfkit';
import * as XLSX from 'xlsx';
import { db } from '../db/connection.js';
import { AuthUser } from '../middleware/auth.js';
import {
  getAttendanceAnalytics,
  getMainDashboardAnalytics,
  getStudentDetailedProfile,
  getSubjectDifficultyAnalysis,
} from './analyticsService.js';

export type ReportType =
  | 'individual_student'
  | 'class_performance'
  | 'attendance'
  | 'subject_difficulty'
  | 'academic_risk'
  | 'semester_comparison'
  | 'student_progress';

export type ReportFormat = 'pdf' | 'csv' | 'xlsx';

interface ReportPayload {
  title: string;
  subtitle: string;
  generatedAt: string;
  summaryStats: Array<{ label: string; value: string }>;
  insights: string[];
  columns: string[];
  rows: Array<Array<string | number>>;
}

export function buildReportData(
  reportType: ReportType,
  user: AuthUser,
  studentId?: number,
  departmentId?: number
): ReportPayload {
  const generatedAt = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const targetStudentId = user.role === 'STUDENT' ? user.studentId : studentId;

  if (reportType === 'individual_student' || reportType === 'student_progress' || reportType === 'semester_comparison') {
    const sid =
      targetStudentId ??
      (db.prepare('SELECT id FROM Students ORDER BY id LIMIT 1').get() as { id: number } | undefined)?.id ??
      1;
    const profile = getStudentDetailedProfile(sid);
    if (!profile) {
      throw new Error('Student record not found for report generation.');
    }

    if (reportType === 'semester_comparison') {
      return {
        title: `Semester Comparison Report — ${profile.student.full_name}`,
        subtitle: `${profile.student.student_code} · ${profile.student.department_name}`,
        generatedAt,
        summaryStats: [
          { label: 'Current Average', value: `${profile.summary.overallAvg}%` },
          { label: 'CGPA', value: `${profile.summary.cgpa}` },
          { label: 'Class Rank', value: `${profile.summary.classRank} / ${profile.summary.classSize}` },
        ],
        insights: profile.insights,
        columns: ['Semester', 'Academic Percentage (%)', 'SGPA'],
        rows: profile.semesterTrend.map((s) => [s.semester, s.percentage, s.sgpa]),
      };
    }

    return {
      title:
        reportType === 'student_progress'
          ? `Student Academic Progress Report — ${profile.student.full_name}`
          : `Individual Student Performance Report — ${profile.student.full_name}`,
      subtitle: `${profile.student.student_code} · ${profile.student.department_name} · Semester ${profile.student.current_semester}`,
      generatedAt,
      summaryStats: [
        { label: 'Overall Percentage', value: `${profile.summary.overallAvg}%` },
        { label: 'Grade', value: profile.summary.overallGrade },
        { label: 'CGPA', value: `${profile.summary.cgpa}` },
        { label: 'Class Rank', value: `${profile.summary.classRank} / ${profile.summary.classSize}` },
        { label: 'Risk Status', value: profile.risk?.risk_level ?? 'LOW' },
      ],
      insights: profile.insights,
      columns: ['Code', 'Subject', 'Internal (30)', 'External (60)', 'Assignment (10)', 'Total (%)', 'Grade', 'Attendance (%)', 'Status'],
      rows: profile.currentSubjects.map((s) => [
        s.subject_code,
        s.subject_name,
        s.internal_marks,
        s.external_marks,
        s.assignment_marks,
        s.percentage,
        s.grade,
        s.attendancePct,
        s.pass_status,
      ]),
    };
  }

  if (reportType === 'attendance') {
    const att = getAttendanceAnalytics(user, targetStudentId, departmentId);
    return {
      title: 'Attendance Analytics Report',
      subtitle: `Thresholds: Good >= ${att.thresholds.good}% · Warning >= ${att.thresholds.warning}%`,
      generatedAt,
      summaryStats: [
        { label: 'Subjects Monitored', value: `${att.subjectAttendance.length}` },
        { label: 'Low-Attendance Alerts', value: `${att.lowAlerts.length}` },
      ],
      insights: att.subjectAttendance.map(
        (s) => `${s.name} (${s.code}): ${s.attended_classes}/${s.total_classes} classes (${s.percentage}%) — ${s.category}`
      ),
      columns: ['Subject Code', 'Subject Name', 'Attended', 'Total Classes', 'Percentage (%)', 'Category'],
      rows: att.subjectAttendance.map((s) => [
        s.code,
        s.name,
        s.attended_classes,
        s.total_classes,
        s.percentage,
        s.category,
      ]),
    };
  }

  if (reportType === 'subject_difficulty') {
    const diff = getSubjectDifficultyAnalysis(departmentId);
    return {
      title: 'Subject Difficulty Analysis Report',
      subtitle: `Institutional Mean: ${diff.overallAvg}%`,
      generatedAt,
      summaryStats: [
        { label: 'Total Subjects Analyzed', value: `${diff.subjects.length}` },
        { label: 'Institutional Mean', value: `${diff.overallAvg}%` },
      ],
      insights: diff.subjects.slice(0, 5).map((s) => s.insight),
      columns: ['Rank', 'Code', 'Subject', 'Dept', 'Avg (%)', 'Pass (%)', 'Fail Rate (%)', 'Difficulty'],
      rows: diff.subjects.map((s) => [
        s.difficultyRank,
        s.code,
        s.name,
        s.department_code,
        s.avg_marks,
        s.pass_percentage,
        s.failure_rate,
        s.difficultyLabel,
      ]),
    };
  }

  if (reportType === 'academic_risk') {
    const cond = user.role === 'STUDENT' && user.studentId ? 'WHERE st.id = ?' : '';
    const params = user.role === 'STUDENT' && user.studentId ? [user.studentId] : [];
    const rows = db
      .prepare(
        `SELECT st.student_code, st.full_name, d.code as dept_code, st.current_semester,
                rp.risk_level, rp.model_name, ROUND(rp.probability_high * 100, 1) as high_prob, rp.contributing_factors
         FROM Risk_Predictions rp
         JOIN Students st ON rp.student_id = st.id
         JOIN Departments d ON st.department_id = d.id
         ${cond}
         ORDER BY rp.probability_high DESC`
      )
      .all(...params) as Array<{
      student_code: string;
      full_name: string;
      dept_code: string;
      current_semester: number;
      risk_level: string;
      model_name: string;
      high_prob: number;
      contributing_factors: string;
    }>;

    return {
      title: 'Academic Risk Prediction Report (Demonstration Estimates)',
      subtitle: 'Generated by EduPulse AI ML Risk Pipeline',
      generatedAt,
      summaryStats: [
        { label: 'Evaluated Students', value: `${rows.length}` },
        { label: 'High Risk', value: `${rows.filter((r) => r.risk_level === 'HIGH').length}` },
        { label: 'Medium Risk', value: `${rows.filter((r) => r.risk_level === 'MEDIUM').length}` },
        { label: 'Low Risk', value: `${rows.filter((r) => r.risk_level === 'LOW').length}` },
      ],
      insights: [
        'Predictions are statistical estimates generated from attendance, internal scores, assignment completion, and semester trajectory.',
      ],
      columns: ['Student ID', 'Name', 'Dept', 'Semester', 'Risk Level', 'High-Risk Prob (%)', 'Primary Factor'],
      rows: rows.map((r) => {
        const factors = JSON.parse(r.contributing_factors) as string[];
        return [r.student_code, r.full_name, r.dept_code, r.current_semester, r.risk_level, r.high_prob, factors[0] ?? ''];
      }),
    };
  }

  // Default: class_performance
  const dash = getMainDashboardAnalytics({ departmentId }, user);
  return {
    title: 'Class & Institutional Performance Report',
    subtitle: 'Comprehensive Academic KPIs & Subject Breakdown',
    generatedAt,
    summaryStats: [
      { label: 'Total Students', value: `${dash.kpis.totalStudents}` },
      { label: 'Avg Percentage', value: `${dash.kpis.avgPercentage}%` },
      { label: 'Avg Attendance', value: `${dash.kpis.avgAttendance}%` },
      { label: 'Pass Rate', value: `${dash.kpis.passPercentage}%` },
      { label: 'High-Risk Students', value: `${dash.kpis.highRiskStudents}` },
    ],
    insights: [
      `Overall pass rate across evaluated enrollments is ${dash.kpis.passPercentage}%.`,
      `${dash.kpis.topPerformingStudents} students achieved 85%+ distinction average.`,
    ],
    columns: ['Subject Code', 'Subject Name', 'Avg Score (%)', 'Pass Rate (%)', 'Enrollments'],
    rows: (dash.charts.subjectAverages as Array<{ code: string; name: string; avg_marks: number; pass_rate: number; enrollments: number }>).map(
      (s) => [s.code, s.name, s.avg_marks, s.pass_rate, s.enrollments]
    ),
  };
}

export function renderReportCsv(payload: ReportPayload): string {
  const escape = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const lines = [
    escape(payload.title),
    escape(`${payload.subtitle} | Generated: ${payload.generatedAt}`),
    '',
    payload.columns.map(escape).join(','),
    ...payload.rows.map((row) => row.map(escape).join(',')),
  ];
  return lines.join('\n');
}

export function renderReportExcel(payload: ReportPayload): Buffer {
  const wb = XLSX.utils.book_new();
  const sheetData = [
    [payload.title],
    [payload.subtitle, `Generated: ${payload.generatedAt}`],
    [],
    ['Summary Metric', 'Value'],
    ...payload.summaryStats.map((s) => [s.label, s.value]),
    [],
    payload.columns,
    ...payload.rows,
  ];
  const ws = XLSX.utils.aoa_to_sheet(sheetData);
  XLSX.utils.book_append_sheet(wb, ws, 'Academic Report');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

export function renderReportPdf(payload: ReportPayload): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: 'A4' });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Header
    doc.fontSize(18).fillColor('#312e81').text('EduPulse AI — Academic Intelligence Report');
    doc.moveDown(0.3);
    doc.fontSize(14).fillColor('#0f172a').text(payload.title);
    doc.fontSize(10).fillColor('#475569').text(`${payload.subtitle}  |  Generated: ${payload.generatedAt}`);
    doc.moveDown(1);

    // Summary Stats
    doc.fontSize(11).fillColor('#1e293b').text('Key Summary Statistics', { underline: true });
    doc.moveDown(0.3);
    for (const stat of payload.summaryStats) {
      doc.fontSize(10).fillColor('#334155').text(`• ${stat.label}: ${stat.value}`);
    }
    doc.moveDown(0.8);

    // Insights
    if (payload.insights.length > 0) {
      doc.fontSize(11).fillColor('#1e293b').text('Analytical Insights & Recommendations', { underline: true });
      doc.moveDown(0.3);
      for (const ins of payload.insights.slice(0, 8)) {
        doc.fontSize(9.5).fillColor('#334155').text(`• ${ins}`);
      }
      doc.moveDown(0.8);
    }

    // Data Table
    doc.fontSize(11).fillColor('#1e293b').text('Detailed Records', { underline: true });
    doc.moveDown(0.4);
    doc.fontSize(8.5).fillColor('#4f46e5').text(payload.columns.join('  |  '));
    doc.moveDown(0.2);
    for (const row of payload.rows.slice(0, 40)) {
      doc.fontSize(8.5).fillColor('#0f172a').text(row.join('  |  '));
    }

    doc.end();
  });
}
