import { db } from '../db/connection.js';

export function generateRecommendationsForAllStudents(): void {
  const students = db.prepare('SELECT id, current_semester FROM Students').all() as Array<{
    id: number;
    current_semester: number;
  }>;

  const attThresholdRow = db
    .prepare("SELECT setting_value FROM System_Settings WHERE setting_key = 'attendance_warning_threshold'")
    .get() as { setting_value: string } | undefined;
  const minAttendance = Number(attThresholdRow?.setting_value ?? 75);

  const subjectMarksStmt = db.prepare(
    `SELECT sub.name as subject_name, sub.code as subject_code, m.percentage, m.pass_status, s.semester_number,
            (SELECT ROUND(100.0 * SUM(CASE WHEN a.status IN ('PRESENT','LATE') THEN 1 ELSE 0 END) / COUNT(*), 1)
             FROM Attendance a WHERE a.enrollment_id = e.id) as att_pct
     FROM Enrollments e
     JOIN Subjects sub ON e.subject_id = sub.id
     JOIN Semesters s ON e.semester_id = s.id
     JOIN Marks m ON m.enrollment_id = e.id
     WHERE e.student_id = ?`
  );

  const assignStmt = db.prepare(
    `SELECT COUNT(*) as total,
            SUM(CASE WHEN submitted_status = 'PENDING' THEN 1 ELSE 0 END) as pending,
            AVG(CASE WHEN max_score > 0 THEN (obtained_score / max_score) * 100 ELSE 0 END) as avg_pct
     FROM Assignments WHERE student_id = ?`
  );

  const riskStmt = db.prepare(
    'SELECT risk_level FROM Risk_Predictions WHERE student_id = ? ORDER BY id DESC LIMIT 1'
  );

  const existingCompletedStmt = db.prepare(
    'SELECT problem_identified FROM Recommendations WHERE student_id = ? AND is_completed = 1'
  );

  const insertRec = db.prepare(
    `INSERT INTO Recommendations (student_id, category, problem_identified, suggested_solution, priority, expected_improvement_area, is_completed)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );

  const tx = db.transaction(() => {
    for (const st of students) {
      const completedSet = new Set(
        (existingCompletedStmt.all(st.id) as Array<{ problem_identified: string }>).map(
          (r) => r.problem_identified
        )
      );
      db.prepare('DELETE FROM Recommendations WHERE student_id = ?').run(st.id);

      const rows = subjectMarksStmt.all(st.id) as Array<{
        subject_name: string;
        subject_code: string;
        percentage: number;
        pass_status: string;
        semester_number: number;
        att_pct: number | null;
      }>;

      const currentRows = rows.filter((r) => r.semester_number === st.current_semester);
      const prevRows = rows.filter((r) => r.semester_number < st.current_semester);

      const avgCurr =
        currentRows.length > 0
          ? currentRows.reduce((a, b) => a + b.percentage, 0) / currentRows.length
          : 0;
      const avgPrev =
        prevRows.length > 0 ? prevRows.reduce((a, b) => a + b.percentage, 0) / prevRows.length : avgCurr;

      const recs: Array<{
        category: string;
        problem: string;
        solution: string;
        priority: 'HIGH' | 'MEDIUM' | 'LOW';
        area: string;
      }> = [];

      // 1. Attendance checks per subject
      for (const r of currentRows) {
        if (r.att_pct !== null && r.att_pct < minAttendance) {
          recs.push({
            category: 'Attendance',
            problem: `Attendance in ${r.subject_name} (${r.att_pct}%) is below the ${minAttendance}% threshold.`,
            solution: `Attend upcoming ${r.subject_name} sessions consistently and use the Attendance Calculator to track recovery classes.`,
            priority: r.att_pct < 65 ? 'HIGH' : 'MEDIUM',
            area: `${r.subject_name} Eligibility`,
          });
        }
      }

      // 2. Weak subjects
      const sortedByScore = [...currentRows].sort((a, b) => a.percentage - b.percentage);
      if (sortedByScore.length > 0 && sortedByScore[0].percentage < 72) {
        const weak = sortedByScore[0];
        recs.push({
          category: 'Subject Mastery',
          problem: `${weak.subject_name} is your lowest-scoring subject (${weak.percentage.toFixed(1)}%).`,
          solution: `Schedule 3 focused revision blocks per week for ${weak.subject_name}, solve past-paper problems, and generate topic quizzes in EduBuddy.`,
          priority: weak.percentage < 50 ? 'HIGH' : 'MEDIUM',
          area: weak.subject_name,
        });
      }

      // 3. Assignments
      const assign = assignStmt.get(st.id) as { total: number; pending: number; avg_pct: number | null };
      if (assign && (assign.pending > 0 || (assign.avg_pct ?? 100) < 65)) {
        recs.push({
          category: 'Assignments',
          problem: `${assign.pending} pending assignment(s) or assignment average at ${(assign.avg_pct ?? 0).toFixed(0)}%.`,
          solution: 'Complete pending lab/unit assignments before deadlines and review graded rubric feedback to secure internal marks.',
          priority: assign.pending >= 2 ? 'HIGH' : 'MEDIUM',
          area: 'Internal Assessment Score',
        });
      }

      // 4. Semester Trend
      const delta = avgCurr - avgPrev;
      if (prevRows.length > 0 && delta <= -4) {
        recs.push({
          category: 'Academic Trend',
          problem: `Recent semester average (${avgCurr.toFixed(1)}%) declined by ${Math.abs(delta).toFixed(1)} percentage points compared to earlier semesters.`,
          solution: 'Increase weekly structured revision hours and meet your subject faculty during office hours to address conceptual gaps early.',
          priority: 'HIGH',
          area: 'Overall Semester Percentage',
        });
      } else if (prevRows.length > 0 && delta >= 4) {
        recs.push({
          category: 'Positive Momentum',
          problem: `Your academic average improved by +${delta.toFixed(1)} percentage points (${avgPrev.toFixed(1)}% → ${avgCurr.toFixed(1)}%).`,
          solution: 'Maintain your current study cadence and stretch your target using the What-If Performance Calculator.',
          priority: 'LOW',
          area: 'CGPA Optimization',
        });
      }

      // 5. Risk check fallback
      const risk = riskStmt.get(st.id) as { risk_level: string } | undefined;
      if (recs.length === 0) {
        recs.push({
          category: 'Academic Excellence',
          problem: `All core metrics are healthy (${risk?.risk_level ?? 'LOW'} risk profile).`,
          solution: 'Challenge yourself with Hard-level AI quizzes and peer mentoring to sustain top-tier rank.',
          priority: 'LOW',
          area: 'Leaderboard Standing',
        });
      }

      for (const rec of recs.slice(0, 5)) {
        insertRec.run(
          st.id,
          rec.category,
          rec.problem,
          rec.solution,
          rec.priority,
          rec.area,
          completedSet.has(rec.problem) ? 1 : 0
        );
      }
    }
  });

  tx();
}
