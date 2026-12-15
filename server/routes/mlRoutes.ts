import { Router } from 'express';
import { db } from '../db/connection.js';
import { assertStudentAccess, requireAuth, requireRole } from '../middleware/auth.js';
import { getRiskSummary, runRiskPredictionPipeline } from '../ml/riskEngine.js';
import { generateRecommendationsForAllStudents } from '../services/recommendationService.js';

const router = Router();

router.use(requireAuth);

router.get('/risk-summary', (req, res) => {
  const summary = getRiskSummary();
  res.json(summary);
});

router.post('/retrain', requireRole('ADMIN', 'TEACHER'), (req, res) => {
  const summary = runRiskPredictionPipeline();
  generateRecommendationsForAllStudents();
  res.json(summary);
});

router.get('/predictions', (req, res) => {
  const user = req.user!;
  const riskFilter = req.query.riskLevel ? String(req.query.riskLevel).toUpperCase() : undefined;
  const departmentId = req.query.departmentId ? Number(req.query.departmentId) : undefined;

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
  if (riskFilter && ['LOW', 'MEDIUM', 'HIGH'].includes(riskFilter)) {
    conds.push('rp.risk_level = ?');
    params.push(riskFilter);
  }

  const where = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';

  const rows = db
    .prepare(
      `SELECT rp.id, st.id as student_id, st.student_code, st.full_name, d.code as department_code, st.current_semester,
              rp.model_name, rp.risk_level, rp.probability_low, rp.probability_medium, rp.probability_high,
              rp.contributing_factors, rp.is_demo_estimate, rp.predicted_at
       FROM Risk_Predictions rp
       JOIN Students st ON rp.student_id = st.id
       JOIN Departments d ON st.department_id = d.id
       ${where}
       ORDER BY rp.probability_high DESC, st.id ASC`
    )
    .all(...params) as Array<{
    id: number;
    student_id: number;
    student_code: string;
    full_name: string;
    department_code: string;
    current_semester: number;
    model_name: string;
    risk_level: string;
    probability_low: number;
    probability_medium: number;
    probability_high: number;
    contributing_factors: string;
    is_demo_estimate: number;
    predicted_at: string;
  }>;

  res.json({
    predictions: rows.map((r) => ({
      ...r,
      contributing_factors: JSON.parse(r.contributing_factors) as string[],
    })),
  });
});

router.get('/recommendations', (req, res) => {
  const user = req.user!;
  const requestedStudentId = req.query.studentId ? Number(req.query.studentId) : undefined;

  let studentId = user.role === 'STUDENT' ? user.studentId : requestedStudentId;
  if (studentId && !assertStudentAccess(req, res, studentId)) return;

  if (!studentId) {
    // Admin/Teacher overview: return top priority recommendations across students
    const deptCond = user.role === 'TEACHER' ? 'WHERE st.department_id = ?' : '';
    const deptParams = user.role === 'TEACHER' ? [user.departmentId ?? -1] : [];
    const list = db
      .prepare(
        `SELECT r.*, st.student_code, st.full_name, d.code as department_code
         FROM Recommendations r
         JOIN Students st ON r.student_id = st.id
         JOIN Departments d ON st.department_id = d.id
         ${deptCond}
         ORDER BY CASE r.priority WHEN 'HIGH' THEN 1 WHEN 'MEDIUM' THEN 2 ELSE 3 END, r.is_completed ASC
         LIMIT 60`
      )
      .all(...deptParams);
    res.json({ recommendations: list });
    return;
  }

  const list = db
    .prepare(
      `SELECT r.*, st.student_code, st.full_name, d.code as department_code
       FROM Recommendations r
       JOIN Students st ON r.student_id = st.id
       JOIN Departments d ON st.department_id = d.id
       WHERE r.student_id = ?
       ORDER BY r.is_completed ASC, CASE r.priority WHEN 'HIGH' THEN 1 WHEN 'MEDIUM' THEN 2 ELSE 3 END`
    )
    .all(studentId);
  res.json({ recommendations: list });
});

router.patch('/recommendations/:id/toggle', (req, res) => {
  const recId = Number(req.params.id);
  const rec = db.prepare('SELECT id, student_id, is_completed FROM Recommendations WHERE id = ?').get(recId) as
    | { id: number; student_id: number; is_completed: number }
    | undefined;
  if (!rec) {
    res.status(404).json({ error: 'Recommendation not found.' });
    return;
  }
  if (!assertStudentAccess(req, res, rec.student_id)) return;

  const nextVal = rec.is_completed ? 0 : 1;
  db.prepare('UPDATE Recommendations SET is_completed = ? WHERE id = ?').run(nextVal, recId);
  res.json({ id: recId, is_completed: nextVal });
});

router.post('/recommendations/refresh', requireRole('ADMIN', 'TEACHER'), (req, res) => {
  generateRecommendationsForAllStudents();
  res.json({ message: 'Personalized recommendations refreshed from latest records.' });
});

export default router;
