import { Router } from 'express';
import { db } from '../db/connection.js';
import { assertStudentAccess, requireAuth, requireRole } from '../middleware/auth.js';
import { runRiskPredictionPipeline } from '../ml/riskEngine.js';
import { getAttendanceAnalytics } from '../services/analyticsService.js';
import { generateRecommendationsForAllStudents } from '../services/recommendationService.js';

const router = Router();

router.use(requireAuth);

router.get('/', (req, res) => {
  const studentId = req.query.studentId ? Number(req.query.studentId) : undefined;
  const departmentId = req.query.departmentId ? Number(req.query.departmentId) : undefined;

  if (studentId && req.user!.role === 'STUDENT' && !assertStudentAccess(req, res, studentId)) {
    return;
  }

  const data = getAttendanceAnalytics(req.user!, studentId, departmentId);
  res.json(data);
});

router.get('/subject-roster/:subjectId', requireRole('ADMIN', 'TEACHER'), (req, res) => {
  const subjectId = Number(req.params.subjectId);
  const sessionDate = String(req.query.date ?? new Date().toISOString().slice(0, 10));

  const roster = db
    .prepare(
      `SELECT e.id as enrollment_id, st.id as student_id, st.student_code, st.full_name,
              COALESCE((SELECT a.status FROM Attendance a WHERE a.enrollment_id = e.id AND a.session_date = ?), 'PRESENT') as status
       FROM Enrollments e
       JOIN Students st ON e.student_id = st.id
       WHERE e.subject_id = ? AND e.status = 'ACTIVE'
       ORDER BY st.student_code ASC`
    )
    .all(sessionDate, subjectId);

  res.json({ subjectId, sessionDate, roster });
});

router.post('/record', requireRole('ADMIN', 'TEACHER'), (req, res) => {
  const { sessionDate, records } = req.body as {
    sessionDate: string;
    records: Array<{ enrollmentId: number; status: 'PRESENT' | 'ABSENT' | 'LATE' }>;
  };

  if (!sessionDate || !Array.isArray(records) || records.length === 0) {
    res.status(400).json({ error: 'Session date and attendance records are required.' });
    return;
  }

  const upsert = db.prepare(
    `INSERT INTO Attendance (enrollment_id, session_date, status)
     VALUES (?, ?, ?)
     ON CONFLICT(enrollment_id, session_date) DO UPDATE SET status = excluded.status`
  );

  db.transaction(() => {
    for (const r of records) {
      const safeStatus = r.status === 'ABSENT' ? 'ABSENT' : r.status === 'LATE' ? 'LATE' : 'PRESENT';
      upsert.run(r.enrollmentId, sessionDate, safeStatus);
    }
  })();

  runRiskPredictionPipeline();
  generateRecommendationsForAllStudents();

  res.json({ message: `Recorded attendance for ${records.length} students on ${sessionDate}.` });
});

router.post('/calculate-requirement', (req, res) => {
  const { attendedClasses, totalClasses, targetPercentage } = req.body as {
    attendedClasses: number;
    totalClasses: number;
    targetPercentage: number;
  };

  const attended = Math.max(0, Number(attendedClasses));
  const total = Math.max(1, Number(totalClasses));
  const target = Math.min(99.9, Math.max(1, Number(targetPercentage)));

  const currentPct = Number(((attended / total) * 100).toFixed(2));
  const targetRatio = target / 100;

  if (currentPct >= target) {
    // Also compute how many classes can be missed safely without dropping below target
    const canMiss = Math.max(0, Math.floor(attended / targetRatio - total));
    res.json({
      currentPercentage: currentPct,
      targetPercentage: target,
      classesNeeded: 0,
      canSkipSafely: canMiss,
      explanation: `You are already at ${currentPct}%, meeting your ${target}% target. You could miss up to ${canMiss} upcoming class(es) and stay above ${target}%.`,
    });
    return;
  }

  // Formula: (attended + x) / (total + x) >= targetRatio  =>  x >= (targetRatio * total - attended) / (1 - targetRatio)
  const rawNeeded = (targetRatio * total - attended) / (1 - targetRatio);
  const classesNeeded = Math.max(0, Math.ceil(rawNeeded));
  const projectedPct = Number((((attended + classesNeeded) / (total + classesNeeded)) * 100).toFixed(2));

  res.json({
    currentPercentage: currentPct,
    targetPercentage: target,
    classesNeeded,
    canSkipSafely: 0,
    projectedPercentage: projectedPct,
    explanation: `Currently ${attended}/${total} (${currentPct}%). You must attend ${classesNeeded} consecutive class(es) without absence to reach ${projectedPct}% (target ${target}%).`,
  });
});

export default router;
