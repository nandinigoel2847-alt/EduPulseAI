import { db } from '../db/connection.js';
import { AuthUser } from '../middleware/auth.js';

export interface DashboardFilters {
  departmentId?: number;
  semester?: number;
  academicYear?: string;
  subjectId?: number;
  studentId?: number;
}

export function getSystemSettingsMap(): Record<string, number> {
  const rows = db.prepare('SELECT setting_key, setting_value FROM System_Settings').all() as Array<{
    setting_key: string;
    setting_value: string;
  }>;
  const map: Record<string, number> = {
    attendance_good_threshold: 85,
    attendance_warning_threshold: 75,
    weightage_internal: 30,
    weightage_external: 60,
    weightage_assignment: 10,
    pass_percentage_threshold: 40,
  };
  for (const r of rows) {
    const val = Number(r.setting_value);
    if (!Number.isNaN(val)) map[r.setting_key] = val;
  }
  return map;
}

function buildFilterClause(filters: DashboardFilters, user: AuthUser) {
  const conditions: string[] = [];
  const params: Array<string | number> = [];

  if (user.role === 'STUDENT' && user.studentId) {
    conditions.push('st.id = ?');
    params.push(user.studentId);
  } else if (user.role === 'TEACHER' && user.departmentId && !filters.departmentId) {
    conditions.push('(st.department_id = ? OR sub.teacher_id = ?)');
    params.push(user.departmentId, user.teacherId ?? -1);
  }

  if (filters.departmentId) {
    conditions.push('st.department_id = ?');
    params.push(filters.departmentId);
  }
  if (filters.semester) {
    conditions.push('sem.semester_number = ?');
    params.push(filters.semester);
  }
  if (filters.academicYear) {
    conditions.push('e.academic_year = ?');
    params.push(filters.academicYear);
  }
  if (filters.subjectId) {
    conditions.push('sub.id = ?');
    params.push(filters.subjectId);
  }
  if (filters.studentId && user.role !== 'STUDENT') {
    conditions.push('st.id = ?');
    params.push(filters.studentId);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  return { where, params };
}

export function getFilterOptions(user: AuthUser) {
  const departments = db.prepare('SELECT id, code, name FROM Departments ORDER BY code').all();
  const semesters = db
    .prepare('SELECT DISTINCT semester_number FROM Semesters ORDER BY semester_number')
    .all() as Array<{ semester_number: number }>;
  const academicYears = db
    .prepare('SELECT DISTINCT academic_year FROM Semesters ORDER BY academic_year DESC')
    .all() as Array<{ academic_year: string }>;

  let subjectsQuery = 'SELECT id, code, name, department_id, semester_number FROM Subjects';
  const subjParams: number[] = [];
  if (user.role === 'TEACHER' && user.departmentId) {
    subjectsQuery += ' WHERE department_id = ? OR teacher_id = ?';
    subjParams.push(user.departmentId, user.teacherId ?? -1);
  }
  subjectsQuery += ' ORDER BY code';
  const subjects = db.prepare(subjectsQuery).all(...subjParams);

  let students: Array<{ id: number; student_code: string; full_name: string; department_id: number }> = [];
  if (user.role === 'ADMIN') {
    students = db
      .prepare('SELECT id, student_code, full_name, department_id FROM Students ORDER BY full_name')
      .all() as typeof students;
  } else if (user.role === 'TEACHER') {
    students = db
      .prepare('SELECT id, student_code, full_name, department_id FROM Students WHERE department_id = ? ORDER BY full_name')
      .all(user.departmentId ?? -1) as typeof students;
  } else if (user.role === 'STUDENT' && user.studentId) {
    students = db
      .prepare('SELECT id, student_code, full_name, department_id FROM Students WHERE id = ?')
      .all(user.studentId) as typeof students;
  }

  return {
    departments,
    semesters: semesters.map((s) => s.semester_number),
    academicYears: academicYears.map((y) => y.academic_year),
    subjects,
    students,
  };
}

export function getMainDashboardAnalytics(filters: DashboardFilters, user: AuthUser) {
  const settings = getSystemSettingsMap();
  const { where, params } = buildFilterClause(filters, user);

  const baseJoin = `
    FROM Enrollments e
    JOIN Students st ON e.student_id = st.id
    JOIN Departments d ON st.department_id = d.id
    JOIN Subjects sub ON e.subject_id = sub.id
    JOIN Semesters sem ON e.semester_id = sem.id
    JOIN Marks m ON m.enrollment_id = e.id
  `;

  // Per-student aggregated metrics under current filters
  const studentRows = db
    .prepare(
      `SELECT st.id as student_id, st.student_code, st.full_name, d.code as dept_code,
              ROUND(AVG(m.percentage), 2) as avg_pct,
              SUM(CASE WHEN m.pass_status = 'PASS' THEN 1 ELSE 0 END) as pass_count,
              COUNT(m.id) as total_subjects,
              (SELECT rp.risk_level FROM Risk_Predictions rp WHERE rp.student_id = st.id ORDER BY rp.id DESC LIMIT 1) as risk_level,
              (SELECT ROUND(100.0 * SUM(CASE WHEN a.status IN ('PRESENT','LATE') THEN 1 ELSE 0 END) / NULLIF(COUNT(*),0), 1)
               FROM Attendance a
               JOIN Enrollments e2 ON a.enrollment_id = e2.id
               WHERE e2.student_id = st.id) as att_pct
       ${baseJoin}
       ${where}
       GROUP BY st.id`
    )
    .all(...params) as Array<{
    student_id: number;
    student_code: string;
    full_name: string;
    dept_code: string;
    avg_pct: number;
    pass_count: number;
    total_subjects: number;
    risk_level: string | null;
    att_pct: number | null;
  }>;

  const totalStudents = studentRows.length;
  const avgPercentage =
    totalStudents > 0
      ? Number((studentRows.reduce((s, r) => s + r.avg_pct, 0) / totalStudents).toFixed(1))
      : 0;
  const attValid = studentRows.filter((r) => r.att_pct !== null);
  const avgAttendance =
    attValid.length > 0
      ? Number((attValid.reduce((s, r) => s + (r.att_pct ?? 0), 0) / attValid.length).toFixed(1))
      : 0;

  const totalEnrollments = studentRows.reduce((s, r) => s + r.total_subjects, 0);
  const totalPasses = studentRows.reduce((s, r) => s + r.pass_count, 0);
  const passPercentage = totalEnrollments > 0 ? Number(((totalPasses / totalEnrollments) * 100).toFixed(1)) : 0;
  const highRiskStudents = studentRows.filter((r) => r.risk_level === 'HIGH').length;
  const topPerformingStudents = studentRows.filter((r) => r.avg_pct >= 85).length;

  // 1. Subject-wise average marks
  const subjectAverages = db
    .prepare(
      `SELECT sub.code, sub.name,
              ROUND(AVG(m.percentage), 1) as avg_marks,
              ROUND(100.0 * SUM(CASE WHEN m.pass_status = 'PASS' THEN 1 ELSE 0 END) / COUNT(*), 1) as pass_rate,
              COUNT(*) as enrollments
       ${baseJoin}
       ${where}
       GROUP BY sub.id
       ORDER BY avg_marks ASC`
    )
    .all(...params);

  // 2. Semester-wise performance
  const semesterPerformance = db
    .prepare(
      `SELECT sem.semester_number as semester, sem.academic_year,
              ROUND(AVG(m.percentage), 1) as avg_percentage,
              ROUND(AVG(m.grade_points), 2) as avg_sgpa,
              COUNT(DISTINCT st.id) as student_count
       ${baseJoin}
       ${where}
       GROUP BY sem.semester_number, sem.academic_year
       ORDER BY sem.semester_number ASC`
    )
    .all(...params);

  // 3. Attendance distribution buckets
  const goodThresh = settings.attendance_good_threshold;
  const warnThresh = settings.attendance_warning_threshold;
  const attendanceDistribution = [
    {
      category: `Good (>=${goodThresh}%)`,
      count: attValid.filter((r) => (r.att_pct ?? 0) >= goodThresh).length,
    },
    {
      category: `Warning (${warnThresh}-${goodThresh - 1}%)`,
      count: attValid.filter((r) => (r.att_pct ?? 0) >= warnThresh && (r.att_pct ?? 0) < goodThresh).length,
    },
    {
      category: `Critical (<${warnThresh}%)`,
      count: attValid.filter((r) => (r.att_pct ?? 0) < warnThresh).length,
    },
  ];

  // 4. Grade distribution
  const gradeRows = db
    .prepare(
      `SELECT m.grade, COUNT(*) as count
       ${baseJoin}
       ${where}
       GROUP BY m.grade`
    )
    .all(...params) as Array<{ grade: string; count: number }>;
  const gradeOrder = ['O', 'A+', 'A', 'B+', 'B', 'C', 'F'];
  const gradeMap = new Map(gradeRows.map((g) => [g.grade, g.count]));
  const gradeDistribution = gradeOrder.map((g) => ({ grade: g, count: gradeMap.get(g) ?? 0 }));

  // 5. Pass vs Fail comparison
  const passFailComparison = [
    { status: 'Pass', count: totalPasses },
    { status: 'Fail', count: Math.max(0, totalEnrollments - totalPasses) },
  ];

  // 6. Monthly attendance & performance trends (from Attendance session_date grouped by month + monthly mark progression)
  const monthlyTrends = db
    .prepare(
      `SELECT substr(a.session_date, 1, 7) as month,
              ROUND(100.0 * SUM(CASE WHEN a.status IN ('PRESENT','LATE') THEN 1 ELSE 0 END) / COUNT(*), 1) as attendance_pct,
              COUNT(*) as sessions
       FROM Attendance a
       JOIN Enrollments e ON a.enrollment_id = e.id
       JOIN Students st ON e.student_id = st.id
       JOIN Subjects sub ON e.subject_id = sub.id
       JOIN Semesters sem ON e.semester_id = sem.id
       ${where}
       GROUP BY substr(a.session_date, 1, 7)
       ORDER BY month ASC`
    )
    .all(...params) as Array<{ month: string; attendance_pct: number; sessions: number }>;

  // 7. Student performance comparison (top/sample cohort comparison, privacy-safe for students)
  const studentComparison = [...studentRows]
    .sort((a, b) => b.avg_pct - a.avg_pct)
    .slice(0, 10)
    .map((s) => ({
      name: user.role === 'STUDENT' && s.student_id !== user.studentId ? s.student_code : s.full_name,
      score: s.avg_pct,
      attendance: s.att_pct ?? 0,
    }));

  // 8. Academic risk distribution
  const riskDistribution = [
    { level: 'Low Risk', count: studentRows.filter((r) => r.risk_level === 'LOW').length },
    { level: 'Medium Risk', count: studentRows.filter((r) => r.risk_level === 'MEDIUM').length },
    { level: 'High Risk', count: studentRows.filter((r) => r.risk_level === 'HIGH').length },
  ];

  return {
    kpis: {
      totalStudents,
      avgPercentage,
      avgAttendance,
      passPercentage,
      highRiskStudents,
      topPerformingStudents,
    },
    charts: {
      subjectAverages,
      semesterPerformance,
      attendanceDistribution,
      gradeDistribution,
      passFailComparison,
      monthlyTrends,
      studentComparison,
      riskDistribution,
    },
    thresholds: settings,
  };
}

export function getStudentDetailedProfile(studentId: number) {
  const student = db
    .prepare(
      `SELECT st.id, st.student_code, st.full_name, st.email, st.current_semester, st.academic_year, st.batch_year, st.is_demo_data,
              d.id as department_id, d.code as department_code, d.name as department_name
       FROM Students st
       JOIN Departments d ON st.department_id = d.id
       WHERE st.id = ?`
    )
    .get(studentId) as
    | {
        id: number;
        student_code: string;
        full_name: string;
        email: string;
        current_semester: number;
        academic_year: string;
        batch_year: number;
        is_demo_data: number;
        department_id: number;
        department_code: string;
        department_name: string;
      }
    | undefined;

  if (!student) return null;

  const subjects = db
    .prepare(
      `SELECT e.id as enrollment_id, sub.id as subject_id, sub.code as subject_code, sub.name as subject_name,
              sub.credits, sem.semester_number, sem.academic_year,
              m.internal_marks, m.external_marks, m.assignment_marks, m.total_marks,
              m.percentage, m.grade, m.grade_points, m.pass_status, m.teacher_feedback,
              (SELECT ROUND(AVG(m2.percentage), 1)
               FROM Marks m2
               JOIN Enrollments e2 ON m2.enrollment_id = e2.id
               WHERE e2.subject_id = sub.id) as class_average,
              (SELECT COUNT(*) FROM Attendance a WHERE a.enrollment_id = e.id) as total_classes,
              (SELECT SUM(CASE WHEN a.status IN ('PRESENT','LATE') THEN 1 ELSE 0 END)
               FROM Attendance a WHERE a.enrollment_id = e.id) as attended_classes
       FROM Enrollments e
       JOIN Subjects sub ON e.subject_id = sub.id
       JOIN Semesters sem ON e.semester_id = sem.id
       JOIN Marks m ON m.enrollment_id = e.id
       WHERE e.student_id = ?
       ORDER BY sem.semester_number ASC, sub.code ASC`
    )
    .all(studentId) as Array<{
    enrollment_id: number;
    subject_id: number;
    subject_code: string;
    subject_name: string;
    credits: number;
    semester_number: number;
    academic_year: string;
    internal_marks: number;
    external_marks: number;
    assignment_marks: number;
    total_marks: number;
    percentage: number;
    grade: string;
    grade_points: number;
    pass_status: string;
    teacher_feedback: string | null;
    class_average: number;
    total_classes: number;
    attended_classes: number | null;
  }>;

  const currentSubjects = subjects.filter((s) => s.semester_number === student.current_semester);
  const overallAvg =
    currentSubjects.length > 0
      ? Number((currentSubjects.reduce((acc, s) => acc + s.percentage, 0) / currentSubjects.length).toFixed(1))
      : 0;
  const overallGrade =
    overallAvg >= 90
      ? 'O'
      : overallAvg >= 80
      ? 'A+'
      : overallAvg >= 70
      ? 'A'
      : overallAvg >= 60
      ? 'B+'
      : overallAvg >= 50
      ? 'B'
      : overallAvg >= 40
      ? 'C'
      : 'F';

  // Class rank within same department & semester
  const peers = db
    .prepare(
      `SELECT st.id, AVG(m.percentage) as avg_pct
       FROM Students st
       JOIN Enrollments e ON e.student_id = st.id
       JOIN Semesters sem ON e.semester_id = sem.id
       JOIN Marks m ON m.enrollment_id = e.id
       WHERE st.department_id = ? AND sem.semester_number = ?
       GROUP BY st.id
       ORDER BY avg_pct DESC`
    )
    .all(student.department_id, student.current_semester) as Array<{ id: number; avg_pct: number }>;

  const rankIndex = peers.findIndex((p) => p.id === studentId);
  const classRank = rankIndex >= 0 ? rankIndex + 1 : 1;
  const classSize = peers.length || 1;

  // Semester progression
  const semMap = new Map<number, { sumPct: number; sumGp: number; count: number }>();
  for (const s of subjects) {
    const entry = semMap.get(s.semester_number) ?? { sumPct: 0, sumGp: 0, count: 0 };
    entry.sumPct += s.percentage;
    entry.sumGp += s.grade_points;
    entry.count++;
    semMap.set(s.semester_number, entry);
  }
  const semesterTrend = Array.from(semMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([semNum, v]) => ({
      semester: `Sem ${semNum}`,
      semesterNumber: semNum,
      percentage: Number((v.sumPct / v.count).toFixed(1)),
      sgpa: Number((v.sumGp / v.count).toFixed(2)),
    }));

  const cgpa =
    semesterTrend.length > 0
      ? Number((semesterTrend.reduce((acc, s) => acc + s.sgpa, 0) / semesterTrend.length).toFixed(2))
      : 0;

  // Automatic insights from real stored records
  const sortedCurr = [...currentSubjects].sort((a, b) => b.percentage - a.percentage);
  const highestSubject = sortedCurr[0] ?? null;
  const lowestSubject = sortedCurr[sortedCurr.length - 1] ?? null;

  const insights: string[] = [];
  if (highestSubject) {
    insights.push(
      `Strongest subject: ${highestSubject.subject_name} (${highestSubject.percentage}%, ${(highestSubject.percentage - highestSubject.class_average).toFixed(1)} pts vs class average of ${highestSubject.class_average}%).`
    );
  }
  if (lowestSubject) {
    insights.push(
      `Weakest subject: ${lowestSubject.subject_name} (${lowestSubject.percentage}%, class average ${lowestSubject.class_average}%). Focused practice is recommended.`
    );
  }
  if (semesterTrend.length >= 2) {
    const first = semesterTrend[0];
    const last = semesterTrend[semesterTrend.length - 1];
    const diff = Number((last.percentage - first.percentage).toFixed(1));
    if (diff > 0) {
      insights.push(
        `Academic performance improved by +${diff} percentage points from Semester ${first.semesterNumber} (${first.percentage}%) to Semester ${last.semesterNumber} (${last.percentage}%).`
      );
    } else if (diff < 0) {
      insights.push(
        `Academic performance declined by ${Math.abs(diff)} percentage points from Semester ${first.semesterNumber} (${first.percentage}%) to Semester ${last.semesterNumber} (${last.percentage}%).`
      );
    }
  }

  const risk = db
    .prepare('SELECT * FROM Risk_Predictions WHERE student_id = ? ORDER BY id DESC LIMIT 1')
    .get(studentId) as
    | {
        model_name: string;
        risk_level: string;
        probability_low: number;
        probability_medium: number;
        probability_high: number;
        contributing_factors: string;
      }
    | undefined;

  const assignments = db
    .prepare(
      `SELECT a.id, a.title, a.due_date, a.max_score, a.obtained_score, a.submitted_status, sub.name as subject_name
       FROM Assignments a
       JOIN Subjects sub ON a.subject_id = sub.id
       WHERE a.student_id = ?
       ORDER BY a.due_date DESC`
    )
    .all(studentId);

  return {
    student,
    summary: {
      overallAvg,
      overallGrade,
      cgpa,
      classRank,
      classSize,
      passStatus: currentSubjects.every((s) => s.pass_status === 'PASS') ? 'PASS' : 'NEEDS CLEARANCE',
    },
    currentSubjects: currentSubjects.map((s) => ({
      ...s,
      attendancePct:
        s.total_classes > 0 ? Number((((s.attended_classes ?? 0) / s.total_classes) * 100).toFixed(1)) : 0,
    })),
    allSubjectsHistory: subjects,
    semesterTrend,
    insights,
    risk: risk
      ? {
          ...risk,
          contributing_factors: JSON.parse(risk.contributing_factors) as string[],
        }
      : null,
    assignments,
  };
}

export function getSubjectDifficultyAnalysis(departmentId?: number) {
  const where = departmentId ? 'WHERE sub.department_id = ?' : '';
  const params = departmentId ? [departmentId] : [];

  const rows = db
    .prepare(
      `SELECT sub.id, sub.code, sub.name, d.code as department_code, sub.semester_number,
              ROUND(AVG(m.percentage), 1) as avg_marks,
              ROUND(MIN(m.percentage), 1) as min_marks,
              ROUND(MAX(m.percentage), 1) as max_marks,
              ROUND(100.0 * SUM(CASE WHEN m.pass_status = 'PASS' THEN 1 ELSE 0 END) / COUNT(*), 1) as pass_percentage,
              ROUND(100.0 * SUM(CASE WHEN m.pass_status = 'FAIL' THEN 1 ELSE 0 END) / COUNT(*), 1) as failure_rate,
              COUNT(*) as total_students
       FROM Subjects sub
       JOIN Departments d ON sub.department_id = d.id
       JOIN Enrollments e ON e.subject_id = sub.id
       JOIN Marks m ON m.enrollment_id = e.id
       ${where}
       GROUP BY sub.id
       ORDER BY avg_marks ASC`
    )
    .all(...params) as Array<{
    id: number;
    code: string;
    name: string;
    department_code: string;
    semester_number: number;
    avg_marks: number;
    min_marks: number;
    max_marks: number;
    pass_percentage: number;
    failure_rate: number;
    total_students: number;
  }>;

  const overallAvg =
    rows.length > 0 ? Number((rows.reduce((s, r) => s + r.avg_marks, 0) / rows.length).toFixed(1)) : 0;

  const ranked = rows.map((r, idx) => {
    const difficultyLabel = r.avg_marks < 65 || r.failure_rate > 12 ? 'Challenging' : r.avg_marks < 75 ? 'Moderate' : 'Accessible';
    const insight =
      r.avg_marks < overallAvg - 3
        ? `${r.name} (${r.code}) has a lower class average (${r.avg_marks}%) compared to the institutional mean (${overallAvg}%). Additional practice and revision sessions are recommended.`
        : r.failure_rate > 10
        ? `${r.name} (${r.code}) shows a ${r.failure_rate}% failure rate; targeted lab tutorials may help struggling students.`
        : `${r.name} (${r.code}) shows healthy student mastery with a ${r.pass_percentage}% pass rate.`;

    return {
      difficultyRank: idx + 1,
      ...r,
      difficultyLabel,
      insight,
    };
  });

  return { overallAvg, subjects: ranked };
}

export function getAttendanceAnalytics(user: AuthUser, studentIdFilter?: number, departmentIdFilter?: number) {
  const settings = getSystemSettingsMap();
  const goodThresh = settings.attendance_good_threshold;
  const warnThresh = settings.attendance_warning_threshold;

  let targetStudentId = user.role === 'STUDENT' ? user.studentId : studentIdFilter;
  if (!targetStudentId) {
    const first = db.prepare('SELECT id FROM Students ORDER BY id LIMIT 1').get() as { id: number } | undefined;
    targetStudentId = first?.id;
  }

  // Subject-wise attendance for target student
  const subjectAttendance = targetStudentId
    ? (db
        .prepare(
          `SELECT sub.id as subject_id, sub.code, sub.name, e.id as enrollment_id,
                  COUNT(a.id) as total_classes,
                  SUM(CASE WHEN a.status IN ('PRESENT','LATE') THEN 1 ELSE 0 END) as attended_classes,
                  ROUND(100.0 * SUM(CASE WHEN a.status IN ('PRESENT','LATE') THEN 1 ELSE 0 END) / NULLIF(COUNT(a.id),0), 1) as percentage
           FROM Enrollments e
           JOIN Subjects sub ON e.subject_id = sub.id
           JOIN Attendance a ON a.enrollment_id = e.id
           WHERE e.student_id = ?
           GROUP BY e.id
           ORDER BY percentage ASC`
        )
        .all(targetStudentId) as Array<{
        subject_id: number;
        code: string;
        name: string;
        enrollment_id: number;
        total_classes: number;
        attended_classes: number;
        percentage: number;
      }>)
    : [];

  // Daily calendar / heatmap logs for target student
  const dailyLogs = targetStudentId
    ? (db
        .prepare(
          `SELECT a.session_date, sub.code as subject_code, sub.name as subject_name, a.status
           FROM Attendance a
           JOIN Enrollments e ON a.enrollment_id = e.id
           JOIN Subjects sub ON e.subject_id = sub.id
           WHERE e.student_id = ?
           ORDER BY a.session_date DESC`
        )
        .all(targetStudentId) as Array<{
        session_date: string;
        subject_code: string;
        subject_name: string;
        status: string;
      }>)
    : [];

  // Aggregate by date for calendar heatmap
  const calendarMap = new Map<string, { present: number; total: number }>();
  for (const log of dailyLogs) {
    const item = calendarMap.get(log.session_date) ?? { present: 0, total: 0 };
    item.total++;
    if (log.status !== 'ABSENT') item.present++;
    calendarMap.set(log.session_date, item);
  }
  const calendarHeatmap = Array.from(calendarMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, val]) => ({
      date,
      present: val.present,
      total: val.total,
      pct: Math.round((val.present / val.total) * 100),
    }));

  // Low attendance alerts (scoped by role)
  let lowAlerts: Array<{
    student_id: number;
    student_code: string;
    full_name: string;
    department_code: string;
    attendance_pct: number;
    status: string;
  }> = [];

  if (user.role === 'ADMIN' || user.role === 'TEACHER') {
    const deptCond =
      user.role === 'TEACHER'
        ? 'WHERE st.department_id = ?'
        : departmentIdFilter
        ? 'WHERE st.department_id = ?'
        : '';
    const deptParam = user.role === 'TEACHER' ? [user.departmentId ?? -1] : departmentIdFilter ? [departmentIdFilter] : [];

    const allStudentsAtt = db
      .prepare(
        `SELECT st.id as student_id, st.student_code, st.full_name, d.code as department_code,
                ROUND(100.0 * SUM(CASE WHEN a.status IN ('PRESENT','LATE') THEN 1 ELSE 0 END) / COUNT(*), 1) as attendance_pct
         FROM Students st
         JOIN Departments d ON st.department_id = d.id
         JOIN Enrollments e ON e.student_id = st.id
         JOIN Attendance a ON a.enrollment_id = e.id
         ${deptCond}
         GROUP BY st.id
         HAVING attendance_pct < ?
         ORDER BY attendance_pct ASC`
      )
      .all(...deptParam, goodThresh) as Array<{
      student_id: number;
      student_code: string;
      full_name: string;
      department_code: string;
      attendance_pct: number;
    }>;

    lowAlerts = allStudentsAtt.map((s) => ({
      ...s,
      status: s.attendance_pct < warnThresh ? 'Critical' : 'Warning',
    }));
  }

  return {
    thresholds: { good: goodThresh, warning: warnThresh },
    targetStudentId,
    subjectAttendance: subjectAttendance.map((s) => ({
      ...s,
      category: s.percentage >= goodThresh ? 'Good' : s.percentage >= warnThresh ? 'Warning' : 'Critical',
    })),
    calendarHeatmap,
    recentLogs: dailyLogs.slice(0, 60),
    lowAlerts,
  };
}

export function getLeaderboard(
  user: AuthUser,
  filters: { departmentId?: number; semester?: number; academicYear?: string; subjectId?: number }
) {
  const conds: string[] = [];
  const params: Array<string | number> = [];

  if (filters.departmentId) {
    conds.push('st.department_id = ?');
    params.push(filters.departmentId);
  }
  if (filters.semester) {
    conds.push('st.current_semester = ?');
    params.push(filters.semester);
  }
  if (filters.academicYear) {
    conds.push('st.academic_year = ?');
    params.push(filters.academicYear);
  }

  const where = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';

  const rows = db
    .prepare(
      `SELECT st.id as student_id, st.student_code, st.full_name, d.code as department_code, st.current_semester,
              ROUND(AVG(CASE WHEN sem.semester_number = st.current_semester THEN m.percentage END), 1) as current_pct,
              ROUND(AVG(CASE WHEN sem.semester_number = 1 THEN m.percentage END), 1) as sem1_pct,
              ROUND(AVG(m.grade_points), 2) as cgpa,
              (SELECT ROUND(100.0 * SUM(CASE WHEN a.status IN ('PRESENT','LATE') THEN 1 ELSE 0 END) / NULLIF(COUNT(*),0), 1)
               FROM Attendance a
               JOIN Enrollments e2 ON a.enrollment_id = e2.id
               WHERE e2.student_id = st.id) as attendance_pct
       FROM Students st
       JOIN Departments d ON st.department_id = d.id
       JOIN Enrollments e ON e.student_id = st.id
       JOIN Semesters sem ON e.semester_id = sem.id
       JOIN Marks m ON m.enrollment_id = e.id
       ${where}
       GROUP BY st.id
       HAVING current_pct IS NOT NULL
       ORDER BY current_pct DESC`
    )
    .all(...params) as Array<{
    student_id: number;
    student_code: string;
    full_name: string;
    department_code: string;
    current_semester: number;
    current_pct: number;
    sem1_pct: number | null;
    cgpa: number;
    attendance_pct: number | null;
  }>;

  // Privacy: for students, mask peer names outside top 3 or show student code unless it's themselves
  const formatName = (row: (typeof rows)[number], rank: number) => {
    if (user.role !== 'STUDENT') return row.full_name;
    if (row.student_id === user.studentId) return `${row.full_name} (You)`;
    if (rank <= 3) return row.full_name; // Honor roll top 3
    return `Peer (${row.student_code})`;
  };

  const overallTop = rows.slice(0, 15).map((r, i) => ({
    rank: i + 1,
    studentId: r.student_id,
    studentCode: r.student_code,
    displayName: formatName(r, i + 1),
    departmentCode: r.department_code,
    semester: r.current_semester,
    percentage: r.current_pct,
    cgpa: r.cgpa,
    attendancePct: r.attendance_pct ?? 0,
    isSelf: r.student_id === user.studentId,
  }));

  const highestAttendance = [...rows]
    .sort((a, b) => (b.attendance_pct ?? 0) - (a.attendance_pct ?? 0))
    .slice(0, 10)
    .map((r, i) => ({
      rank: i + 1,
      studentCode: r.student_code,
      displayName: formatName(r, i + 1),
      departmentCode: r.department_code,
      attendancePct: r.attendance_pct ?? 0,
      percentage: r.current_pct,
    }));

  const mostImproved = [...rows]
    .filter((r) => r.sem1_pct !== null)
    .map((r) => ({
      ...r,
      improvement: Number((r.current_pct - (r.sem1_pct ?? r.current_pct)).toFixed(1)),
    }))
    .sort((a, b) => b.improvement - a.improvement)
    .slice(0, 10)
    .map((r, i) => ({
      rank: i + 1,
      studentCode: r.student_code,
      displayName: formatName(r, i + 1),
      departmentCode: r.department_code,
      sem1Pct: r.sem1_pct,
      currentPct: r.current_pct,
      improvement: r.improvement,
    }));

  // Subject toppers
  const subjCond = filters.departmentId ? 'WHERE sub.department_id = ?' : '';
  const subjParams = filters.departmentId ? [filters.departmentId] : [];
  const subjectToppersRaw = db
    .prepare(
      `SELECT sub.code as subject_code, sub.name as subject_name, st.id as student_id, st.student_code, st.full_name, m.percentage
       FROM Marks m
       JOIN Enrollments e ON m.enrollment_id = e.id
       JOIN Subjects sub ON e.subject_id = sub.id
       JOIN Students st ON e.student_id = st.id
       ${subjCond}
       ORDER BY sub.code, m.percentage DESC`
    )
    .all(...subjParams) as Array<{
    subject_code: string;
    subject_name: string;
    student_id: number;
    student_code: string;
    full_name: string;
    percentage: number;
  }>;

  const subjectToppersMap = new Map<string, (typeof subjectToppersRaw)[number]>();
  for (const row of subjectToppersRaw) {
    if (!subjectToppersMap.has(row.subject_code)) {
      subjectToppersMap.set(row.subject_code, row);
    }
  }

  const subjectToppers = Array.from(subjectToppersMap.values()).map((r) => ({
    subjectCode: r.subject_code,
    subjectName: r.subject_name,
    studentName: user.role === 'STUDENT' && r.student_id !== user.studentId ? r.full_name : r.full_name,
    studentCode: r.student_code,
    percentage: r.percentage,
  }));

  return { overallTop, highestAttendance, mostImproved, subjectToppers };
}
