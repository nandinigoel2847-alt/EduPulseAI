import bcrypt from 'bcryptjs';
import { Router } from 'express';
import multer from 'multer';
import * as XLSX from 'xlsx';
import { db } from '../db/connection.js';
import { computeGrade } from '../db/seed.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { runRiskPredictionPipeline } from '../ml/riskEngine.js';
import { getSystemSettingsMap } from '../services/analyticsService.js';
import { generateRecommendationsForAllStudents } from '../services/recommendationService.js';
import {
  buildReportData,
  renderReportCsv,
  renderReportExcel,
  renderReportPdf,
  ReportFormat,
  ReportType,
} from '../services/reportService.js';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

router.use(requireAuth);

// Notifications
router.get('/notifications', (req, res) => {
  const rows = db
    .prepare(
      'SELECT id, title, message, notification_type, is_read, created_at FROM Notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 50'
    )
    .all(req.user!.userId);
  const unreadRow = db
    .prepare('SELECT COUNT(*) as count FROM Notifications WHERE user_id = ? AND is_read = 0')
    .get(req.user!.userId) as { count: number };
  res.json({ notifications: rows, unreadCount: unreadRow.count });
});

router.patch('/notifications/:id/read', (req, res) => {
  const notifId = Number(req.params.id);
  db.prepare('UPDATE Notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(
    notifId,
    req.user!.userId
  );
  res.json({ message: 'Notification marked as read.' });
});

router.post('/notifications/read-all', (req, res) => {
  db.prepare('UPDATE Notifications SET is_read = 1 WHERE user_id = ?').run(req.user!.userId);
  res.json({ message: 'All notifications marked as read.' });
});

// Settings
router.get('/settings', (req, res) => {
  const settings = getSystemSettingsMap();
  res.json({
    settings,
    database: {
      activeEngine: 'SQLite (WAL Mode)',
      oracleMigrationReady: true,
      oracleScriptPath: 'database/oracle_schema.sql',
    },
  });
});

router.put('/settings', requireRole('ADMIN'), (req, res) => {
  const updates = req.body as Record<string, number>;
  const allowed = [
    'attendance_good_threshold',
    'attendance_warning_threshold',
    'weightage_internal',
    'weightage_external',
    'weightage_assignment',
    'pass_percentage_threshold',
  ];

  const stmt = db.prepare('UPDATE System_Settings SET setting_value = ? WHERE setting_key = ?');
  db.transaction(() => {
    for (const key of allowed) {
      if (updates[key] !== undefined && !Number.isNaN(Number(updates[key]))) {
        stmt.run(String(Number(updates[key])), key);
      }
    }
  })();

  generateRecommendationsForAllStudents();
  res.json({ message: 'Institutional thresholds and assessment weightages updated.', settings: getSystemSettingsMap() });
});

// Admin Institution Management
router.get('/admin/overview', requireRole('ADMIN', 'TEACHER'), (req, res) => {
  const departments = db.prepare('SELECT * FROM Departments ORDER BY code').all();
  const subjects = db
    .prepare(
      `SELECT s.*, d.code as department_code, t.full_name as teacher_name
       FROM Subjects s
       JOIN Departments d ON s.department_id = d.id
       LEFT JOIN Teachers t ON s.teacher_id = t.id
       ORDER BY s.code`
    )
    .all();
  const semesters = db.prepare('SELECT * FROM Semesters ORDER BY semester_number').all();
  const teachers = db
    .prepare(
      `SELECT t.*, d.code as department_code
       FROM Teachers t
       JOIN Departments d ON t.department_id = d.id
       ORDER BY t.full_name`
    )
    .all();
  res.json({ departments, subjects, semesters, teachers });
});

router.post('/admin/departments', requireRole('ADMIN'), (req, res) => {
  const { code, name, headOfDepartment } = req.body as {
    code?: string;
    name?: string;
    headOfDepartment?: string;
  };
  if (!code || !name) {
    res.status(400).json({ error: 'Department code and name are required.' });
    return;
  }
  try {
    const info = db
      .prepare('INSERT INTO Departments (code, name, head_of_department) VALUES (?, ?, ?)')
      .run(code.trim().toUpperCase(), name.trim(), headOfDepartment?.trim() ?? '');
    res.status(201).json({ id: Number(info.lastInsertRowid), message: 'Department added.' });
  } catch {
    res.status(409).json({ error: 'Department code or name already exists.' });
  }
});

router.post('/admin/subjects', requireRole('ADMIN'), (req, res) => {
  const { code, name, departmentId, semesterNumber, credits, teacherId } = req.body as {
    code?: string;
    name?: string;
    departmentId?: number;
    semesterNumber?: number;
    credits?: number;
    teacherId?: number;
  };
  if (!code || !name || !departmentId || !semesterNumber) {
    res.status(400).json({ error: 'Code, name, department, and semester are required.' });
    return;
  }
  try {
    const info = db
      .prepare(
        'INSERT INTO Subjects (code, name, department_id, semester_number, credits, teacher_id) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .run(
        code.trim().toUpperCase(),
        name.trim(),
        departmentId,
        semesterNumber,
        credits ?? 4,
        teacherId ?? null
      );
    res.status(201).json({ id: Number(info.lastInsertRowid), message: 'Subject added.' });
  } catch {
    res.status(409).json({ error: 'Subject code already exists.' });
  }
});

// Data Import / Export
router.get('/data/template', (req, res) => {
  const format = req.query.format === 'xlsx' ? 'xlsx' : 'csv';
  const sampleRows = [
    ['student_code', 'full_name', 'email', 'department_code', 'semester', 'subject_code', 'internal_marks', 'external_marks', 'assignment_marks'],
    ['EP2026-CSE-901', 'Riya Deshpande', 'riya.deshpande.901@edupulse.edu', 'CSE', 3, 'CS301', 24, 48, 8.5],
    ['EP2026-IT-902', 'Kunal Malhotra', 'kunal.malhotra.902@edupulse.edu', 'IT', 3, 'IT301', 22, 44, 8.0],
  ];

  if (format === 'xlsx') {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(sampleRows);
    XLSX.utils.book_append_sheet(wb, ws, 'ImportTemplate');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="edupulse_import_template.xlsx"');
    res.send(buf);
    return;
  }

  const csv = sampleRows.map((r) => r.join(',')).join('\n');
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="edupulse_import_template.csv"');
  res.send(csv);
});

router.post('/data/import', requireRole('ADMIN', 'TEACHER'), upload.single('file'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'Please upload a CSV or Excel (.xlsx/.xls) file.' });
    return;
  }

  try {
    const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
    const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: '' });

    if (rows.length === 0) {
      res.status(400).json({ error: 'Uploaded dataset is empty.' });
      return;
    }

    const errors: Array<{ row: number; reason: string }> = [];
    const seenKeys = new Set<string>();
    let importedCount = 0;
    let updatedCount = 0;

    const deptMap = new Map(
      (db.prepare('SELECT id, code FROM Departments').all() as Array<{ id: number; code: string }>).map((d) => [
        d.code.toUpperCase(),
        d.id,
      ])
    );
    const subjMap = new Map(
      (db.prepare('SELECT id, code FROM Subjects').all() as Array<{ id: number; code: string }>).map((s) => [
        s.code.toUpperCase(),
        s.id,
      ])
    );
    const semMap = new Map(
      (db.prepare('SELECT id, semester_number FROM Semesters').all() as Array<{ id: number; semester_number: number }>).map(
        (s) => [s.semester_number, s.id]
      )
    );

    const hash = bcrypt.hashSync('student123', 10);

    db.transaction(() => {
      rows.forEach((rawRow, idx) => {
        const rowNum = idx + 2;
        const studentCode = String(rawRow.student_code ?? '').trim();
        const fullName = String(rawRow.full_name ?? '').trim();
        const email = String(rawRow.email ?? '').trim().toLowerCase();
        const deptCode = String(rawRow.department_code ?? '').trim().toUpperCase();
        const semester = Number(rawRow.semester);
        const subjectCode = String(rawRow.subject_code ?? '').trim().toUpperCase();
        const internalMarks = Number(rawRow.internal_marks);
        const externalMarks = Number(rawRow.external_marks);
        const assignmentMarks = Number(rawRow.assignment_marks);

        if (!studentCode || !fullName || !email || !deptCode || !subjectCode) {
          errors.push({ row: rowNum, reason: 'Missing required identity, department, or subject code fields.' });
          return;
        }

        const dedupKey = `${studentCode}::${subjectCode}::${semester}`;
        if (seenKeys.has(dedupKey)) {
          errors.push({ row: rowNum, reason: `Duplicate record in file for ${studentCode} (${subjectCode}).` });
          return;
        }
        seenKeys.add(dedupKey);

        const deptId = deptMap.get(deptCode);
        const subjectId = subjMap.get(subjectCode);
        const semId = semMap.get(semester);
        if (!deptId) {
          errors.push({ row: rowNum, reason: `Unknown department code "${deptCode}".` });
          return;
        }
        if (!subjectId) {
          errors.push({ row: rowNum, reason: `Unknown subject code "${subjectCode}".` });
          return;
        }
        if (!semId) {
          errors.push({ row: rowNum, reason: `Invalid semester "${semester}".` });
          return;
        }
        if (
          Number.isNaN(internalMarks) ||
          Number.isNaN(externalMarks) ||
          Number.isNaN(assignmentMarks) ||
          internalMarks < 0 ||
          internalMarks > 30 ||
          externalMarks < 0 ||
          externalMarks > 60 ||
          assignmentMarks < 0 ||
          assignmentMarks > 10
        ) {
          errors.push({ row: rowNum, reason: 'Marks out of valid range (Internal 0-30, External 0-60, Assignment 0-10).' });
          return;
        }

        let student = db.prepare('SELECT id FROM Students WHERE student_code = ? OR LOWER(email) = ?').get(
          studentCode,
          email
        ) as { id: number } | undefined;

        if (!student) {
          const uRes = db
            .prepare('INSERT INTO Users (email, password_hash, full_name, role) VALUES (?, ?, ?, ?)')
            .run(email, hash, fullName, 'STUDENT');
          const stRes = db
            .prepare(
              'INSERT INTO Students (user_id, student_code, full_name, email, department_id, current_semester, academic_year, batch_year, is_demo_data) VALUES (?, ?, ?, ?, ?, ?, ?, 2024, 0)'
            )
            .run(Number(uRes.lastInsertRowid), studentCode, fullName, email, deptId, semester, '2025-26');
          student = { id: Number(stRes.lastInsertRowid) };
          importedCount++;
        } else {
          updatedCount++;
        }

        let enrollment = db
          .prepare('SELECT id FROM Enrollments WHERE student_id = ? AND subject_id = ? AND semester_id = ?')
          .get(student.id, subjectId, semId) as { id: number } | undefined;

        if (!enrollment) {
          const enRes = db
            .prepare(
              'INSERT INTO Enrollments (student_id, subject_id, semester_id, academic_year, status) VALUES (?, ?, ?, ?, ?)'
            )
            .run(student.id, subjectId, semId, '2025-26', 'ACTIVE');
          enrollment = { id: Number(enRes.lastInsertRowid) };
        }

        const total = Number((internalMarks + externalMarks + assignmentMarks).toFixed(1));
        const pct = Math.min(100, total);
        const { grade, points, passStatus } = computeGrade(pct);

        db.prepare(
          `INSERT INTO Marks (enrollment_id, internal_marks, external_marks, assignment_marks, total_marks, percentage, grade, grade_points, pass_status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(enrollment_id) DO UPDATE SET
             internal_marks = excluded.internal_marks,
             external_marks = excluded.external_marks,
             assignment_marks = excluded.assignment_marks,
             total_marks = excluded.total_marks,
             percentage = excluded.percentage,
             grade = excluded.grade,
             grade_points = excluded.grade_points,
             pass_status = excluded.pass_status,
             recorded_at = datetime('now')`
        ).run(enrollment.id, internalMarks, externalMarks, assignmentMarks, total, pct, grade, points, passStatus);
      });
    })();

    runRiskPredictionPipeline();
    generateRecommendationsForAllStudents();

    res.json({
      totalRows: rows.length,
      importedCount,
      updatedCount,
      errorCount: errors.length,
      errors,
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to parse uploaded file.' });
  }
});

router.get('/data/export', requireRole('ADMIN', 'TEACHER'), (req, res) => {
  const format = req.query.format === 'xlsx' ? 'xlsx' : 'csv';
  const rows = db
    .prepare(
      `SELECT st.student_code, st.full_name, st.email, d.code as department_code, sem.semester_number as semester,
              sub.code as subject_code, m.internal_marks, m.external_marks, m.assignment_marks, m.total_marks, m.grade, m.pass_status
       FROM Marks m
       JOIN Enrollments e ON m.enrollment_id = e.id
       JOIN Students st ON e.student_id = st.id
       JOIN Departments d ON st.department_id = d.id
       JOIN Semesters sem ON e.semester_id = sem.id
       JOIN Subjects sub ON e.subject_id = sub.id
       ORDER BY st.student_code, sem.semester_number, sub.code`
    )
    .all() as Array<Record<string, unknown>>;

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'StudentDataset');

  if (format === 'xlsx') {
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="edupulse_processed_dataset.xlsx"');
    res.send(buf);
    return;
  }

  const csv = XLSX.utils.sheet_to_csv(ws);
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="edupulse_processed_dataset.csv"');
  res.send(csv);
});

// Report Generation (PDF / CSV / Excel)
router.get('/reports/download', async (req, res) => {
  const reportType = (req.query.type as ReportType) || 'class_performance';
  const format = (req.query.format as ReportFormat) || 'pdf';
  const studentId = req.query.studentId ? Number(req.query.studentId) : undefined;
  const departmentId = req.query.departmentId ? Number(req.query.departmentId) : undefined;

  try {
    const payload = buildReportData(reportType, req.user!, studentId, departmentId);

    if (format === 'csv') {
      const csv = renderReportCsv(payload);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="edupulse_${reportType}.csv"`);
      res.send(csv);
      return;
    }

    if (format === 'xlsx') {
      const buf = renderReportExcel(payload);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="edupulse_${reportType}.xlsx"`);
      res.send(buf);
      return;
    }

    const pdfBuf = await renderReportPdf(payload);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="edupulse_${reportType}.pdf"`);
    res.send(pdfBuf);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to generate report.' });
  }
});

export default router;
