import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { db } from '../db/connection.js';
import { computeGrade } from '../db/seed.js';
import { assertStudentAccess, requireAuth, requireRole } from '../middleware/auth.js';
import { runRiskPredictionPipeline } from '../ml/riskEngine.js';
import { getStudentDetailedProfile } from '../services/analyticsService.js';
import { generateRecommendationsForAllStudents } from '../services/recommendationService.js';

const router = Router();

router.use(requireAuth);

router.get('/', (req, res) => {
  const user = req.user!;
  const search = String(req.query.search ?? '').trim().toLowerCase();
  const departmentId = req.query.departmentId ? Number(req.query.departmentId) : undefined;
  const semester = req.query.semester ? Number(req.query.semester) : undefined;
  const page = Math.max(1, Number(req.query.page ?? 1));
  const limit = Math.min(50, Math.max(5, Number(req.query.limit ?? 12)));
  const offset = (page - 1) * limit;

  const conds: string[] = [];
  const params: Array<string | number> = [];

  if (user.role === 'STUDENT' && user.studentId) {
    conds.push('st.id = ?');
    params.push(user.studentId);
  } else if (user.role === 'TEACHER' && user.departmentId && !departmentId) {
    conds.push('st.department_id = ?');
    params.push(user.departmentId);
  }

  if (departmentId && user.role !== 'STUDENT') {
    conds.push('st.department_id = ?');
    params.push(departmentId);
  }
  if (semester) {
    conds.push('st.current_semester = ?');
    params.push(semester);
  }
  if (search) {
    conds.push('(LOWER(st.full_name) LIKE ? OR LOWER(st.student_code) LIKE ? OR LOWER(st.email) LIKE ?)');
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }

  const where = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';

  const totalRow = db
    .prepare(`SELECT COUNT(*) as total FROM Students st ${where}`)
    .get(...params) as { total: number };

  const students = db
    .prepare(
      `SELECT st.id, st.student_code, st.full_name, st.email, st.current_semester, st.academic_year,
              d.id as department_id, d.code as department_code, d.name as department_name,
              ROUND((SELECT AVG(m.percentage) FROM Enrollments e JOIN Semesters sem ON e.semester_id = sem.id JOIN Marks m ON m.enrollment_id = e.id WHERE e.student_id = st.id AND sem.semester_number = st.current_semester), 1) as avg_percentage,
              ROUND((SELECT 100.0 * SUM(CASE WHEN a.status IN ('PRESENT','LATE') THEN 1 ELSE 0 END) / NULLIF(COUNT(*),0) FROM Attendance a JOIN Enrollments e2 ON a.enrollment_id = e2.id WHERE e2.student_id = st.id), 1) as attendance_pct,
              (SELECT rp.risk_level FROM Risk_Predictions rp WHERE rp.student_id = st.id ORDER BY rp.id DESC LIMIT 1) as risk_level
       FROM Students st
       JOIN Departments d ON st.department_id = d.id
       ${where}
       ORDER BY st.id ASC
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);

  res.json({
    students,
    pagination: {
      total: totalRow.total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(totalRow.total / limit)),
    },
  });
});

router.get('/:id', (req, res) => {
  const studentId = Number(req.params.id);
  if (!assertStudentAccess(req, res, studentId)) return;

  const profile = getStudentDetailedProfile(studentId);
  if (!profile) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }
  res.json(profile);
});

router.post('/', requireRole('ADMIN', 'TEACHER'), (req, res) => {
  const { fullName, email, studentCode, departmentId, currentSemester, academicYear } = req.body as {
    fullName?: string;
    email?: string;
    studentCode?: string;
    departmentId?: number;
    currentSemester?: number;
    academicYear?: string;
  };

  if (!fullName || !email || !departmentId) {
    res.status(400).json({ error: 'Full name, email, and department are required.' });
    return;
  }

  const existing = db
    .prepare('SELECT id FROM Students WHERE LOWER(email) = LOWER(?) OR student_code = ?')
    .get(email.trim(), studentCode ?? '');
  if (existing) {
    res.status(409).json({ error: 'Student email or code already exists.' });
    return;
  }

  const dept = db.prepare('SELECT id, code FROM Departments WHERE id = ?').get(departmentId) as
    | { id: number; code: string }
    | undefined;
  if (!dept) {
    res.status(400).json({ error: 'Invalid department ID.' });
    return;
  }

  const semNum = currentSemester ?? 3;
  const code = studentCode?.trim() || `EP2026-${dept.code}-${Math.floor(300 + Math.random() * 699)}`;
  const hash = bcrypt.hashSync('student123', 10);

  const createdId = db.transaction(() => {
    const uRes = db
      .prepare('INSERT INTO Users (email, password_hash, full_name, role) VALUES (?, ?, ?, ?)')
      .run(email.trim().toLowerCase(), hash, fullName.trim(), 'STUDENT');
    const userId = Number(uRes.lastInsertRowid);

    const stRes = db
      .prepare(
        'INSERT INTO Students (user_id, student_code, full_name, email, department_id, current_semester, academic_year, batch_year, is_demo_data) VALUES (?, ?, ?, ?, ?, ?, ?, 2024, 0)'
      )
      .run(userId, code, fullName.trim(), email.trim().toLowerCase(), departmentId, semNum, academicYear ?? '2025-26');
    const studentId = Number(stRes.lastInsertRowid);

    const semRow = db.prepare('SELECT id FROM Semesters WHERE semester_number = ? LIMIT 1').get(semNum) as
      | { id: number }
      | undefined;
    const subjects = db
      .prepare('SELECT id FROM Subjects WHERE department_id = ? AND semester_number = ?')
      .all(departmentId, semNum) as Array<{ id: number }>;

    if (semRow) {
      for (const s of subjects) {
        const enRes = db
          .prepare(
            'INSERT INTO Enrollments (student_id, subject_id, semester_id, academic_year, status) VALUES (?, ?, ?, ?, ?)'
          )
          .run(studentId, s.id, semRow.id, academicYear ?? '2025-26', 'ACTIVE');
        db.prepare(
          'INSERT INTO Marks (enrollment_id, internal_marks, external_marks, assignment_marks, total_marks, percentage, grade, grade_points, pass_status) VALUES (?, 21, 42, 7, 70, 70, ?, 8.0, ?)'
        ).run(Number(enRes.lastInsertRowid), 'A', 'PASS');
      }
    }
    return studentId;
  })();

  runRiskPredictionPipeline();
  generateRecommendationsForAllStudents();

  res.status(201).json({ id: createdId, message: 'Student created and enrolled successfully.' });
});

router.put('/:id', requireRole('ADMIN', 'TEACHER'), (req, res) => {
  const studentId = Number(req.params.id);
  const { fullName, email, departmentId, currentSemester } = req.body as {
    fullName?: string;
    email?: string;
    departmentId?: number;
    currentSemester?: number;
  };

  const st = db.prepare('SELECT id, user_id FROM Students WHERE id = ?').get(studentId) as
    | { id: number; user_id: number | null }
    | undefined;
  if (!st) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }

  db.transaction(() => {
    db.prepare(
      `UPDATE Students
       SET full_name = COALESCE(?, full_name),
           email = COALESCE(?, email),
           department_id = COALESCE(?, department_id),
           current_semester = COALESCE(?, current_semester)
       WHERE id = ?`
    ).run(fullName ?? null, email ?? null, departmentId ?? null, currentSemester ?? null, studentId);

    if (st.user_id) {
      db.prepare('UPDATE Users SET full_name = COALESCE(?, full_name), email = COALESCE(?, email) WHERE id = ?').run(
        fullName ?? null,
        email ?? null,
        st.user_id
      );
    }
  })();

  res.json({ message: 'Student profile updated.' });
});

router.delete('/:id', requireRole('ADMIN'), (req, res) => {
  const studentId = Number(req.params.id);
  const st = db.prepare('SELECT id, user_id FROM Students WHERE id = ?').get(studentId) as
    | { id: number; user_id: number | null }
    | undefined;
  if (!st) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }

  db.transaction(() => {
    db.prepare('DELETE FROM Students WHERE id = ?').run(studentId);
    if (st.user_id) {
      db.prepare('DELETE FROM Users WHERE id = ?').run(st.user_id);
    }
  })();

  res.json({ message: 'Student deleted successfully.' });
});

router.put('/marks/:enrollmentId', requireRole('ADMIN', 'TEACHER'), (req, res) => {
  const enrollmentId = Number(req.params.enrollmentId);
  const { internalMarks, externalMarks, assignmentMarks, teacherFeedback } = req.body as {
    internalMarks: number;
    externalMarks: number;
    assignmentMarks: number;
    teacherFeedback?: string;
  };

  const intVal = Math.max(0, Math.min(30, Number(internalMarks)));
  const extVal = Math.max(0, Math.min(60, Number(externalMarks)));
  const asgVal = Math.max(0, Math.min(10, Number(assignmentMarks)));
  const total = Number((intVal + extVal + asgVal).toFixed(1));
  const pct = Math.min(100, total);
  const { grade, points, passStatus } = computeGrade(pct);

  const info = db
    .prepare(
      `UPDATE Marks
       SET internal_marks = ?, external_marks = ?, assignment_marks = ?, total_marks = ?, percentage = ?, grade = ?, grade_points = ?, pass_status = ?, teacher_feedback = COALESCE(?, teacher_feedback), recorded_at = datetime('now')
       WHERE enrollment_id = ?`
    )
    .run(intVal, extVal, asgVal, total, pct, grade, points, passStatus, teacherFeedback ?? null, enrollmentId);

  if (info.changes === 0) {
    res.status(404).json({ error: 'Marks record not found for enrollment.' });
    return;
  }

  runRiskPredictionPipeline();
  generateRecommendationsForAllStudents();

  res.json({ message: 'Marks updated and risk analytics recalculated.', total, pct, grade, passStatus });
});

export default router;
