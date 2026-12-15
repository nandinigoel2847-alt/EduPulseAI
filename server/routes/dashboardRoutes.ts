import { Router } from 'express';
import { computeGrade } from '../db/seed.js';
import { requireAuth } from '../middleware/auth.js';
import {
  getFilterOptions,
  getLeaderboard,
  getMainDashboardAnalytics,
  getSubjectDifficultyAnalysis,
  getSystemSettingsMap,
} from '../services/analyticsService.js';

const router = Router();

router.use(requireAuth);

router.get('/filters', (req, res) => {
  const options = getFilterOptions(req.user!);
  res.json(options);
});

router.get('/analytics', (req, res) => {
  const departmentId = req.query.departmentId ? Number(req.query.departmentId) : undefined;
  const semester = req.query.semester ? Number(req.query.semester) : undefined;
  const academicYear = req.query.academicYear ? String(req.query.academicYear) : undefined;
  const subjectId = req.query.subjectId ? Number(req.query.subjectId) : undefined;
  const studentId = req.query.studentId ? Number(req.query.studentId) : undefined;

  const data = getMainDashboardAnalytics(
    { departmentId, semester, academicYear, subjectId, studentId },
    req.user!
  );
  res.json(data);
});

router.get('/subject-difficulty', (req, res) => {
  const departmentId = req.query.departmentId ? Number(req.query.departmentId) : undefined;
  const data = getSubjectDifficultyAnalysis(departmentId);
  res.json(data);
});

router.get('/leaderboard', (req, res) => {
  const departmentId = req.query.departmentId ? Number(req.query.departmentId) : undefined;
  const semester = req.query.semester ? Number(req.query.semester) : undefined;
  const academicYear = req.query.academicYear ? String(req.query.academicYear) : undefined;
  const subjectId = req.query.subjectId ? Number(req.query.subjectId) : undefined;

  const data = getLeaderboard(req.user!, { departmentId, semester, academicYear, subjectId });
  res.json(data);
});

router.get('/what-if', (req, res) => {
  const settings = getSystemSettingsMap();
  res.json({
    weightages: {
      internal: settings.weightage_internal,
      external: settings.weightage_external,
      assignment: settings.weightage_assignment,
    },
  });
});

router.post('/what-if/calculate', (req, res) => {
  const {
    currentPercentage,
    internalScorePct,
    expectedExternalPct,
    assignmentScorePct,
    targetPercentage,
  } = req.body as {
    currentPercentage: number;
    internalScorePct: number;
    expectedExternalPct: number;
    assignmentScorePct: number;
    targetPercentage: number;
  };

  const settings = getSystemSettingsMap();
  const wInt = settings.weightage_internal / 100;
  const wExt = settings.weightage_external / 100;
  const wAsg = settings.weightage_assignment / 100;
  const weightSum = wInt + wExt + wAsg || 1;

  const expectedFinalPct = Number(
    ((internalScorePct * wInt + expectedExternalPct * wExt + assignmentScorePct * wAsg) / weightSum).toFixed(2)
  );
  const { grade, points, passStatus } = computeGrade(expectedFinalPct);

  // Required external percentage to hit targetPercentage
  const requiredExternalPct = Number(
    (((targetPercentage * weightSum - internalScorePct * wInt - assignmentScorePct * wAsg) / (wExt || 1))).toFixed(1)
  );

  const deltaVsCurrent = Number((expectedFinalPct - (currentPercentage ?? expectedFinalPct)).toFixed(2));

  res.json({
    expectedFinalMarks: expectedFinalPct,
    expectedPercentage: expectedFinalPct,
    predictedGrade: grade,
    predictedGradePoints: points,
    passStatus,
    deltaVsCurrent,
    requiredExternalPct,
    isTargetAchievable: requiredExternalPct <= 100,
    weightagesUsed: {
      internal: settings.weightage_internal,
      external: settings.weightage_external,
      assignment: settings.weightage_assignment,
    },
  });
});

export default router;
