import * as XLSX from 'xlsx';
import { AuthUser, UserRole } from '../types';

const STORAGE_KEY = 'edupulse_static_db_v1';

interface UserRecord {
  id: number;
  email: string;
  password: string;
  fullName: string;
  role: UserRole;
  isActive: number;
}

interface DepartmentRecord {
  id: number;
  code: string;
  name: string;
  head_of_department: string;
}

interface TeacherRecord {
  id: number;
  user_id: number;
  employee_code: string;
  full_name: string;
  email: string;
  department_id: number;
  designation: string;
}

interface SubjectRecord {
  id: number;
  code: string;
  name: string;
  department_id: number;
  semester_number: number;
  credits: number;
  teacher_id: number | null;
}

interface StudentRecord {
  id: number;
  user_id: number;
  student_code: string;
  full_name: string;
  email: string;
  department_id: number;
  current_semester: number;
  academic_year: string;
  batch_year: number;
  is_demo_data: number;
}

interface EnrollmentRecord {
  id: number;
  student_id: number;
  subject_id: number;
  semester_number: number;
  academic_year: string;
  status: 'ACTIVE' | 'COMPLETED';
}

interface MarkRecord {
  enrollment_id: number;
  internal_marks: number;
  external_marks: number;
  assignment_marks: number;
  total_marks: number;
  percentage: number;
  grade: string;
  grade_points: number;
  pass_status: 'PASS' | 'FAIL';
  teacher_feedback: string | null;
}

interface AttendanceRecord {
  enrollment_id: number;
  session_date: string;
  status: 'PRESENT' | 'ABSENT' | 'LATE';
}

interface AssignmentRecord {
  id: number;
  subject_id: number;
  student_id: number;
  title: string;
  due_date: string;
  max_score: number;
  obtained_score: number;
  submitted_status: string;
}

interface RiskRecord {
  id: number;
  student_id: number;
  model_name: string;
  risk_level: 'LOW' | 'MEDIUM' | 'HIGH';
  probability_low: number;
  probability_medium: number;
  probability_high: number;
  contributing_factors: string[];
  is_demo_estimate: number;
  predicted_at: string;
}

interface RecommendationRecord {
  id: number;
  student_id: number;
  category: string;
  problem_identified: string;
  suggested_solution: string;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  expected_improvement_area: string;
  is_completed: number;
}

interface NotificationRecord {
  id: number;
  user_id: number;
  title: string;
  message: string;
  notification_type: string;
  is_read: number;
  created_at: string;
}

interface StudyPlanRecord {
  id: number;
  student_id: number;
  title: string;
  plan_type: 'DAILY' | 'WEEKLY' | 'REVISION' | 'EXAM_PREP';
  daily_hours: number;
  exam_date: string | null;
  goal: string | null;
  schedule: Array<{ day: string; subject: string; focus: string; durationHours: number; completed: boolean }>;
  updated_at: string;
}

interface ConversationRecord {
  id: number;
  user_id: number;
  title: string;
  created_at: string;
  updated_at: string;
}

interface ChatMessageRecord {
  id: number;
  conversation_id: number;
  sender: 'USER' | 'ASSISTANT';
  content: string;
  created_at: string;
}

interface QuizQuestionRecord {
  id: number;
  subjectName: string;
  topic: string;
  difficulty: string;
  questionType: 'MCQ' | 'TRUE_FALSE' | 'SHORT_ANSWER';
  questionText: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
}

interface QuizAttemptRecord {
  id: number;
  student_id: number;
  subject_name: string;
  topic: string;
  difficulty: string;
  total_questions: number;
  correct_count: number;
  score_percentage: number;
  attempted_at: string;
}

interface StaticDbState {
  nextId: number;
  users: UserRecord[];
  departments: DepartmentRecord[];
  teachers: TeacherRecord[];
  subjects: SubjectRecord[];
  students: StudentRecord[];
  enrollments: EnrollmentRecord[];
  marks: MarkRecord[];
  attendance: AttendanceRecord[];
  assignments: AssignmentRecord[];
  riskPredictions: RiskRecord[];
  recommendations: RecommendationRecord[];
  notifications: NotificationRecord[];
  studyPlans: StudyPlanRecord[];
  conversations: ConversationRecord[];
  messages: ChatMessageRecord[];
  quizQuestions: QuizQuestionRecord[];
  quizAttempts: QuizAttemptRecord[];
  settings: Record<string, number>;
  evaluatedAt: string;
}

function createRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

function computeGrade(pct: number): { grade: string; points: number; passStatus: 'PASS' | 'FAIL' } {
  if (pct >= 90) return { grade: 'O', points: 10.0, passStatus: 'PASS' };
  if (pct >= 80) return { grade: 'A+', points: 9.0, passStatus: 'PASS' };
  if (pct >= 70) return { grade: 'A', points: 8.0, passStatus: 'PASS' };
  if (pct >= 60) return { grade: 'B+', points: 7.0, passStatus: 'PASS' };
  if (pct >= 50) return { grade: 'B', points: 6.0, passStatus: 'PASS' };
  if (pct >= 40) return { grade: 'C', points: 5.0, passStatus: 'PASS' };
  return { grade: 'F', points: 0.0, passStatus: 'FAIL' };
}

function createInitialState(): StaticDbState {
  let idCounter = 1;
  const nextId = () => idCounter++;
  const rng = createRng(20261215);

  const settings: Record<string, number> = {
    attendance_good_threshold: 85,
    attendance_warning_threshold: 75,
    weightage_internal: 30,
    weightage_external: 60,
    weightage_assignment: 10,
    pass_percentage_threshold: 40,
  };

  const departments: DepartmentRecord[] = [
    { id: 1, code: 'CSE', name: 'Computer Science & Engineering', head_of_department: 'Dr. Arvind Kulkarni' },
    { id: 2, code: 'IT', name: 'Information Technology', head_of_department: 'Dr. Meera Subramanian' },
    { id: 3, code: 'ECE', name: 'Electronics & Communication', head_of_department: 'Dr. Rajeshwar Nair' },
    { id: 4, code: 'ME', name: 'Mechanical Engineering', head_of_department: 'Dr. Vikramaditya Rao' },
  ];
  const deptByCode = new Map(departments.map((d) => [d.code, d.id]));

  const users: UserRecord[] = [];
  const teachers: TeacherRecord[] = [];
  const adminUserId = nextId();
  users.push({
    id: adminUserId,
    email: 'admin@edupulse.edu',
    password: 'admin123',
    fullName: 'Dr. Eleanor Vance (Admin)',
    role: 'ADMIN',
    isActive: 1,
  });

  const teacherSeeds: Array<[string, string, string, string, string]> = [
    ['teacher@edupulse.edu', 'Prof. Siddharth Verma', 'FAC-101', 'CSE', 'Associate Professor'],
    ['ananya.iyer@edupulse.edu', 'Dr. Ananya Iyer', 'FAC-102', 'CSE', 'Professor'],
    ['rohit.menon@edupulse.edu', 'Prof. Rohit Menon', 'FAC-103', 'IT', 'Assistant Professor'],
    ['kavita.deshmukh@edupulse.edu', 'Dr. Kavita Deshmukh', 'FAC-104', 'ECE', 'Associate Professor'],
    ['suresh.bhat@edupulse.edu', 'Prof. Suresh Bhat', 'FAC-105', 'ME', 'Professor'],
    ['priya.kapoor@edupulse.edu', 'Prof. Priya Kapoor', 'FAC-106', 'IT', 'Assistant Professor'],
  ];

  teacherSeeds.forEach(([email, name, code, deptCode, designation], idx) => {
    const uId = nextId();
    users.push({ id: uId, email, password: 'teacher123', fullName: name, role: 'TEACHER', isActive: 1 });
    teachers.push({
      id: idx + 1,
      user_id: uId,
      employee_code: code,
      full_name: name,
      email,
      department_id: deptByCode.get(deptCode)!,
      designation,
    });
  });

  const subjectTemplates: Array<[string, string, string, number, number, number]> = [
    ['CS101', 'Python Programming', 'CSE', 1, 1, 4],
    ['CS102', 'Engineering Mathematics I', 'CSE', 1, 2, -4],
    ['CS201', 'C++ & Object-Oriented Design', 'CSE', 2, 1, 2],
    ['CS202', 'Discrete Mathematics', 'CSE', 2, 2, -3],
    ['CS301', 'Data Structures & Algorithms', 'CSE', 3, 1, -9],
    ['CS302', 'Database Management Systems', 'CSE', 3, 2, 1],
    ['CS303', 'Operating Systems', 'CSE', 3, 1, -6],
    ['CS304', 'Computer Organization', 'CSE', 3, 2, -2],
    ['CS401', 'Computer Networks', 'CSE', 4, 1, 0],
    ['CS501', 'Machine Learning Foundations', 'CSE', 5, 2, -3],
    ['IT101', 'Web Technologies', 'IT', 1, 3, 5],
    ['IT201', 'Java & Enterprise Systems', 'IT', 2, 6, 1],
    ['IT301', 'Data Structures & Algorithms', 'IT', 3, 3, -8],
    ['IT302', 'Cloud & Distributed Systems', 'IT', 3, 6, 2],
    ['IT401', 'Information Security', 'IT', 4, 3, -2],
    ['EC101', 'Circuit Analysis', 'ECE', 1, 4, -3],
    ['EC201', 'Digital Logic Design', 'ECE', 2, 4, 2],
    ['EC301', 'Signals & Systems', 'ECE', 3, 4, -10],
    ['EC302', 'Microprocessors & Interfacing', 'ECE', 3, 4, -1],
    ['EC401', 'VLSI Design', 'ECE', 4, 4, -4],
    ['ME101', 'Engineering Mechanics', 'ME', 1, 5, -2],
    ['ME201', 'Fluid Mechanics', 'ME', 2, 5, -5],
    ['ME301', 'Thermodynamics', 'ME', 3, 5, -8],
    ['ME302', 'Machine Design', 'ME', 3, 5, 1],
    ['ME401', 'CAD/CAM & Manufacturing', 'ME', 4, 5, 4],
  ];

  const diffOffsetBySubjId = new Map<number, number>();
  const subjects: SubjectRecord[] = subjectTemplates.map(([code, name, deptCode, sem, teacherId, diff], idx) => {
    const id = idx + 1;
    diffOffsetBySubjId.set(id, diff);
    return {
      id,
      code,
      name,
      department_id: deptByCode.get(deptCode)!,
      semester_number: sem,
      credits: 4,
      teacher_id: teacherId,
    };
  });

  const firstNames = [
    'Aarav', 'Vivaan', 'Aditya', 'Vihaan', 'Arjun', 'Sai', 'Reyansh', 'Ayaan', 'Krishna', 'Ishaan',
    'Ananya', 'Diya', 'Saanvi', 'Aadhya', 'Kiara', 'Pari', 'Myra', 'Riya', 'Navya', 'Ira',
    'Kabir', 'Rohan', 'Karan', 'Nikhil', 'Pranav', 'Siddharth', 'Tanvi', 'Meera', 'Sneha', 'Pooja',
    'Dev', 'Yash', 'Manav', 'Harsh', 'Varun', 'Nisha', 'Shreya', 'Aditi', 'Kavya', 'Tara',
  ];
  const lastNames = [
    'Sharma', 'Patel', 'Verma', 'Nair', 'Kulkarni', 'Iyer', 'Gupta', 'Reddy', 'Mehta', 'Joshi',
    'Singh', 'Deshmukh', 'Bhat', 'Kapoor', 'Malhotra', 'Chopra', 'Rao', 'Menon', 'Das', 'Bose',
  ];
  const deptCodes = ['CSE', 'IT', 'ECE', 'ME'];
  const sessionDates: string[] = [];
  for (let m = 10; m <= 12; m++) {
    for (let d = 1; d <= 26; d += 2) {
      if (m === 12 && d > 14) break;
      sessionDates.push(`2026-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
    }
  }

  const students: StudentRecord[] = [];
  const enrollments: EnrollmentRecord[] = [];
  const marks: MarkRecord[] = [];
  const attendance: AttendanceRecord[] = [];
  const assignments: AssignmentRecord[] = [];
  const notifications: NotificationRecord[] = [];
  let enrollmentIdSeq = 1;
  let assignmentIdSeq = 1;

  for (let i = 0; i < 120; i++) {
    const isPrimary = i === 0;
    const fn = isPrimary ? 'Aarav' : firstNames[i % firstNames.length];
    const ln = isPrimary ? 'Sharma' : lastNames[Math.floor(i / 6) % lastNames.length];
    const fullName = `${fn} ${ln}`;
    const deptCode = isPrimary ? 'CSE' : deptCodes[i % deptCodes.length];
    const deptId = deptByCode.get(deptCode)!;
    const studentCode = `EP2026-${deptCode}-${String(101 + i).padStart(3, '0')}`;
    const email = isPrimary ? 'student@edupulse.edu' : `${fn.toLowerCase()}.${ln.toLowerCase()}.${101 + i}@edupulse.edu`;
    const currentSem = isPrimary ? 3 : i % 5 === 0 ? 4 : 3;

    type Archetype = 'EXCELLENT' | 'AVERAGE' | 'DECLINING' | 'LOW_ATTENDANCE' | 'IMPROVING';
    const pool: Archetype[] = ['EXCELLENT', 'AVERAGE', 'AVERAGE', 'DECLINING', 'LOW_ATTENDANCE', 'IMPROVING'];
    const archetype: Archetype = isPrimary ? 'IMPROVING' : pool[i % pool.length];

    const userId = nextId();
    users.push({ id: userId, email, password: 'student123', fullName, role: 'STUDENT', isActive: 1 });
    const studentId = i + 1;
    students.push({
      id: studentId,
      user_id: userId,
      student_code: studentCode,
      full_name: fullName,
      email,
      department_id: deptId,
      current_semester: currentSem,
      academic_year: '2025-26',
      batch_year: 2024,
      is_demo_data: 1,
    });

    let baseScore = 72;
    let baseAttendance = 0.85;
    if (archetype === 'EXCELLENT') {
      baseScore = 86 + rng() * 8;
      baseAttendance = 0.91 + rng() * 0.07;
    } else if (archetype === 'AVERAGE') {
      baseScore = 66 + rng() * 11;
      baseAttendance = 0.81 + rng() * 0.09;
    } else if (archetype === 'DECLINING') {
      baseScore = 76 + rng() * 6;
      baseAttendance = 0.67 + rng() * 0.08;
    } else if (archetype === 'LOW_ATTENDANCE') {
      baseScore = 54 + rng() * 12;
      baseAttendance = 0.56 + rng() * 0.14;
    } else {
      baseScore = 64 + rng() * 6;
      baseAttendance = 0.83 + rng() * 0.08;
    }

    const deptSubjects = subjects.filter((s) => s.department_id === deptId && s.semester_number <= currentSem);
    for (const subj of deptSubjects) {
      const enrollmentId = enrollmentIdSeq++;
      const status = subj.semester_number < currentSem ? 'COMPLETED' : 'ACTIVE';
      const acadYear = subj.semester_number <= 2 ? '2024-25' : '2025-26';
      enrollments.push({
        id: enrollmentId,
        student_id: studentId,
        subject_id: subj.id,
        semester_number: subj.semester_number,
        academic_year: acadYear,
        status,
      });

      let semModifier = 0;
      if (archetype === 'DECLINING') semModifier = (1 - subj.semester_number) * 11;
      else if (archetype === 'IMPROVING') semModifier = (subj.semester_number - 1) * 7.5;
      else if (archetype === 'LOW_ATTENDANCE') semModifier = subj.semester_number === currentSem ? -6 : 0;

      const diffOffset = diffOffsetBySubjId.get(subj.id) ?? 0;
      let subjScore = baseScore + semModifier + diffOffset + (rng() * 10 - 5);
      subjScore = Math.max(24, Math.min(98, subjScore));

      if (isPrimary && subj.code === 'CS301') subjScore = 68;
      if (isPrimary && subj.code === 'CS303') subjScore = 64;
      if (isPrimary && subj.code === 'CS302') subjScore = 88;
      if (isPrimary && subj.code === 'CS304') subjScore = 82;

      const internalMarks = Number(((subjScore / 100) * 30).toFixed(1));
      const externalMarks = Number(((subjScore / 100) * 60).toFixed(1));
      const assignmentPct =
        archetype === 'DECLINING' || archetype === 'LOW_ATTENDANCE'
          ? Math.max(0.35, Math.min(0.95, subjScore / 100 - 0.08 + (rng() * 0.1 - 0.05)))
          : Math.max(0.55, Math.min(1.0, subjScore / 100 + 0.04));
      const assignmentMarks = Number((assignmentPct * 10).toFixed(1));
      const totalMarks = Number((internalMarks + externalMarks + assignmentMarks).toFixed(1));
      const percentage = Number(Math.min(100, totalMarks).toFixed(1));
      const { grade, points, passStatus } = computeGrade(percentage);
      const feedback =
        passStatus === 'FAIL'
          ? 'Requires immediate remedial sessions and foundational concept review.'
          : percentage >= 85
          ? 'Consistent analytical accuracy and strong problem-solving depth.'
          : percentage < 65
          ? 'Needs structured weekly revision and targeted practice sets.'
          : 'Satisfactory progress; focus on strengthening applied exam problems.';

      marks.push({
        enrollment_id: enrollmentId,
        internal_marks: internalMarks,
        external_marks: externalMarks,
        assignment_marks: assignmentMarks,
        total_marks: totalMarks,
        percentage,
        grade,
        grade_points: points,
        pass_status: passStatus,
        teacher_feedback: feedback,
      });

      if (subj.semester_number === currentSem) {
        let attProb = baseAttendance;
        if (isPrimary && subj.code === 'CS303') attProb = 0.71;
        else if (isPrimary && subj.code === 'CS301') attProb = 0.8;
        else if (isPrimary) attProb = 0.9;

        for (const d of sessionDates) {
          const r = rng();
          const attStatus = r < attProb ? 'PRESENT' : r < attProb + 0.04 ? 'LATE' : 'ABSENT';
          attendance.push({ enrollment_id: enrollmentId, session_date: d, status: attStatus });
        }

        const a1Score = Number(Math.min(10, Math.max(2, assignmentMarks + (rng() - 0.5))).toFixed(1));
        const a2Score = Number(Math.min(10, Math.max(2, assignmentMarks + (rng() - 0.5))).toFixed(1));
        assignments.push({
          id: assignmentIdSeq++,
          subject_id: subj.id,
          student_id: studentId,
          title: `${subj.name} — Lab & Problem Set 1`,
          due_date: '2026-11-18',
          max_score: 10,
          obtained_score: a1Score,
          submitted_status: a1Score >= 4 ? 'GRADED' : 'LATE',
        });
        assignments.push({
          id: assignmentIdSeq++,
          subject_id: subj.id,
          student_id: studentId,
          title: `${subj.name} — Unit Assessment 2`,
          due_date: '2026-12-22',
          max_score: 10,
          obtained_score: archetype === 'LOW_ATTENDANCE' ? 0 : a2Score,
          submitted_status: archetype === 'LOW_ATTENDANCE' ? 'PENDING' : 'SUBMITTED',
        });
      }
    }

    if (isPrimary) {
      notifications.push(
        {
          id: nextId(),
          user_id: userId,
          title: 'Attendance Alert: Operating Systems',
          message: 'Your attendance in CS303 (Operating Systems) is 71%, below the 75% institutional threshold. Attend upcoming classes to avoid exam debarment.',
          notification_type: 'ATTENDANCE',
          is_read: 0,
          created_at: '2026-12-15 09:30:00',
        },
        {
          id: nextId(),
          user_id: userId,
          title: 'Academic Progress Highlight',
          message: 'Your overall average improved from Semester 1 to Semester 3. Keep up the momentum!',
          notification_type: 'IMPROVEMENT',
          is_read: 0,
          created_at: '2026-12-14 14:15:00',
        },
        {
          id: nextId(),
          user_id: userId,
          title: 'Upcoming Assignment Due',
          message: 'Database Management Systems — Unit Assessment 2 is due on Dec 22, 2026.',
          notification_type: 'ASSIGNMENT',
          is_read: 0,
          created_at: '2026-12-13 11:00:00',
        }
      );
    }
  }

  notifications.push(
    {
      id: nextId(),
      user_id: adminUserId,
      title: 'ML Risk Engine Ready',
      message: 'Academic risk models (Logistic Regression, Decision Tree, Random Forest) evaluated 120 student records.',
      notification_type: 'RISK',
      is_read: 0,
      created_at: '2026-12-15 08:00:00',
    },
    {
      id: nextId(),
      user_id: adminUserId,
      title: 'Low Attendance Cohort Detected',
      message: 'Multiple students across CSE, ECE, and ME currently have attendance below the 75% critical threshold.',
      notification_type: 'ATTENDANCE',
      is_read: 0,
      created_at: '2026-12-15 08:05:00',
    }
  );

  const studyPlans: StudyPlanRecord[] = [
    {
      id: nextId(),
      student_id: 1,
      title: 'Semester 3 End-Term Recovery & Mastery Plan',
      plan_type: 'WEEKLY',
      daily_hours: 3.5,
      exam_date: '2027-01-12',
      goal: 'Boost Operating Systems & Data Structures above 80% while maintaining DBMS mastery.',
      schedule: [
        { day: 'Monday', subject: 'Operating Systems (CS303)', focus: 'Process Scheduling & Deadlocks', durationHours: 2.0, completed: true },
        { day: 'Tuesday', subject: 'Data Structures & Algorithms (CS301)', focus: 'Trees, Graphs & Shortest Path', durationHours: 2.0, completed: false },
        { day: 'Wednesday', subject: 'Operating Systems (CS303)', focus: 'Virtual Memory & Page Replacement', durationHours: 1.5, completed: false },
        { day: 'Thursday', subject: 'Computer Organization (CS304)', focus: 'Pipelining & Cache Mapping', durationHours: 1.5, completed: false },
        { day: 'Friday', subject: 'Data Structures & Algorithms (CS301)', focus: 'Dynamic Programming Practice', durationHours: 2.0, completed: false },
        { day: 'Saturday', subject: 'Database Management Systems (CS302)', focus: 'Normalization & B+ Trees Mock Test', durationHours: 2.5, completed: false },
        { day: 'Sunday', subject: 'Mixed Revision', focus: 'Weekly Past Paper Timed Simulation', durationHours: 2.0, completed: false },
      ],
      updated_at: '2026-12-15 10:00:00',
    },
  ];

  const primaryStudentUserId = students[0].user_id;
  const convId = nextId();
  const conversations: ConversationRecord[] = [
    {
      id: convId,
      user_id: primaryStudentUserId,
      title: 'Semester 3 Academic Check-In',
      created_at: '2026-12-15 09:00:00',
      updated_at: '2026-12-15 09:00:00',
    },
  ];
  const messages: ChatMessageRecord[] = [
    {
      id: nextId(),
      conversation_id: convId,
      sender: 'ASSISTANT',
      content:
        'Hello Aarav! I am EduBuddy, your personal academic assistant. Based on your verified Semester 3 records, your overall trend is improving, and you are excelling in Database Management Systems (88%). However, Operating Systems attendance is currently near 71% and Data Structures is at 68%. Ask me for a tailored revision strategy, attendance recovery plan, or practice questions anytime!',
      created_at: '2026-12-15 09:00:00',
    },
  ];

  const state: StaticDbState = {
    nextId: idCounter + 1000,
    users,
    departments,
    teachers,
    subjects,
    students,
    enrollments,
    marks,
    attendance,
    assignments,
    riskPredictions: [],
    recommendations: [],
    notifications,
    studyPlans,
    conversations,
    messages,
    quizQuestions: [],
    quizAttempts: [],
    settings,
    evaluatedAt: new Date().toISOString(),
  };

  recomputeRiskAndRecommendations(state);
  return state;
}

function recomputeRiskAndRecommendations(state: StaticDbState): void {
  const markByEnroll = new Map(state.marks.map((m) => [m.enrollment_id, m]));
  const subjById = new Map(state.subjects.map((s) => [s.id, s]));
  const goodThresh = state.settings.attendance_good_threshold ?? 85;
  const warnThresh = state.settings.attendance_warning_threshold ?? 75;
  const passThresh = state.settings.pass_percentage_threshold ?? 40;

  const attByEnroll = new Map<number, { total: number; attended: number }>();
  for (const a of state.attendance) {
    const cur = attByEnroll.get(a.enrollment_id) ?? { total: 0, attended: 0 };
    cur.total++;
    if (a.status !== 'ABSENT') cur.attended++;
    attByEnroll.set(a.enrollment_id, cur);
  }

  const prevCompletion = new Map<string, number>();
  for (const r of state.recommendations) {
    prevCompletion.set(`${r.student_id}::${r.problem_identified}`, r.is_completed);
  }

  const risks: RiskRecord[] = [];
  const recs: RecommendationRecord[] = [];
  let recSeq = 1;
  const now = new Date().toISOString();

  for (const st of state.students) {
    const stEnrolls = state.enrollments.filter((e) => e.student_id === st.id);
    const currEnrolls = stEnrolls.filter((e) => e.semester_number === st.current_semester);
    const prevEnrolls = stEnrolls.filter((e) => e.semester_number < st.current_semester);

    const currMarks = currEnrolls.map((e) => markByEnroll.get(e.id)).filter(Boolean) as MarkRecord[];
    const prevMarks = prevEnrolls.map((e) => markByEnroll.get(e.id)).filter(Boolean) as MarkRecord[];

    const currAvg = currMarks.length > 0 ? currMarks.reduce((s, m) => s + m.percentage, 0) / currMarks.length : 70;
    const prevAvg = prevMarks.length > 0 ? prevMarks.reduce((s, m) => s + m.percentage, 0) / prevMarks.length : currAvg;
    const failedCount = currMarks.filter((m) => m.percentage < passThresh || m.pass_status === 'FAIL').length;

    let totalAtt = 0;
    let attendedAtt = 0;
    for (const e of stEnrolls) {
      const a = attByEnroll.get(e.id);
      if (a) {
        totalAtt += a.total;
        attendedAtt += a.attended;
      }
    }
    const attPct = totalAtt > 0 ? (attendedAtt / totalAtt) * 100 : 85;
    const trendDelta = currAvg - prevAvg;

    let riskScore = 0;
    const factors: string[] = [];
    if (attPct < warnThresh) {
      riskScore += 42;
      factors.push(`Low overall attendance (${attPct.toFixed(1)}% vs ${warnThresh}% threshold)`);
    } else if (attPct < goodThresh) {
      riskScore += 18;
      factors.push(`Attendance below institutional target (${attPct.toFixed(1)}% vs ${goodThresh}%)`);
    }
    if (currAvg < 55) {
      riskScore += 38;
      factors.push(`Low current semester average (${currAvg.toFixed(1)}%)`);
    } else if (currAvg < 70) {
      riskScore += 18;
      factors.push(`Moderate current academic average (${currAvg.toFixed(1)}%)`);
    }
    if (failedCount > 0) {
      riskScore += 30;
      factors.push(`${failedCount} subject(s) below passing threshold`);
    }
    if (trendDelta < -8) {
      riskScore += 22;
      factors.push(`Declining multi-semester trajectory (${trendDelta.toFixed(1)} pts)`);
    }
    if (factors.length === 0) {
      factors.push('Consistent marks above 75% and healthy class attendance');
    }

    const riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' = riskScore >= 52 ? 'HIGH' : riskScore >= 24 ? 'MEDIUM' : 'LOW';
    const pHigh = Number(Math.min(0.95, Math.max(0.03, riskScore / 100)).toFixed(3));
    const pMed = Number((riskLevel === 'MEDIUM' ? 0.58 : 0.22).toFixed(3));
    const pLow = Number(Math.max(0.02, 1 - pHigh - pMed).toFixed(3));

    risks.push({
      id: st.id,
      student_id: st.id,
      model_name: 'Random Forest Ensemble',
      risk_level: riskLevel,
      probability_low: pLow,
      probability_medium: pMed,
      probability_high: pHigh,
      contributing_factors: factors,
      is_demo_estimate: st.is_demo_data,
      predicted_at: now,
    });

    if (attPct < warnThresh) {
      const prob = `Overall attendance (${attPct.toFixed(1)}%) is below the ${warnThresh}% institutional requirement.`;
      recs.push({
        id: recSeq++,
        student_id: st.id,
        category: 'Attendance',
        problem_identified: prob,
        suggested_solution: 'Attend all upcoming classes consecutively and use the Attendance Calculator to track recovery.',
        priority: 'HIGH',
        expected_improvement_area: 'Exam Eligibility & Class Participation',
        is_completed: prevCompletion.get(`${st.id}::${prob}`) ?? 0,
      });
    }
    for (const e of currEnrolls) {
      const m = markByEnroll.get(e.id);
      const subj = subjById.get(e.subject_id);
      if (m && subj && m.percentage < 70) {
        const prob = `${subj.code} (${subj.name}) score is ${m.percentage.toFixed(1)}%, needing reinforcement.`;
        recs.push({
          id: recSeq++,
          student_id: st.id,
          category: 'Academic',
          problem_identified: prob,
          suggested_solution: `Allocate 3 focused weekly revision blocks to ${subj.name} and practice past exam problems with EduBuddy.`,
          priority: m.percentage < 50 ? 'HIGH' : 'MEDIUM',
          expected_improvement_area: `${subj.name} Mastery (+10-15%)`,
          is_completed: prevCompletion.get(`${st.id}::${prob}`) ?? 0,
        });
      }
    }
  }

  state.riskPredictions = risks;
  state.recommendations = recs;
  state.evaluatedAt = now;
}

function loadState(): StaticDbState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as StaticDbState;
    }
  } catch {
    // ignore storage errors
  }
  const initial = createInitialState();
  saveState(initial);
  return initial;
}

function saveState(state: StaticDbState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota issues
  }
}

function buildAuthUser(state: StaticDbState, user: UserRecord): AuthUser {
  const payload: AuthUser = {
    userId: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
  };
  if (user.role === 'STUDENT') {
    const st = state.students.find((s) => s.user_id === user.id);
    if (st) {
      payload.studentId = st.id;
      payload.departmentId = st.department_id;
    }
  } else if (user.role === 'TEACHER') {
    const t = state.teachers.find((tr) => tr.user_id === user.id);
    if (t) {
      payload.teacherId = t.id;
      payload.departmentId = t.department_id;
    }
  }
  return payload;
}

function getStudentAttendancePct(state: StaticDbState, studentId: number): number | null {
  const enrollIds = new Set(state.enrollments.filter((e) => e.student_id === studentId).map((e) => e.id));
  let total = 0;
  let attended = 0;
  for (const a of state.attendance) {
    if (enrollIds.has(a.enrollment_id)) {
      total++;
      if (a.status !== 'ABSENT') attended++;
    }
  }
  if (total === 0) return null;
  return Number(((attended / total) * 100).toFixed(1));
}

function getStudentDetailedProfileData(state: StaticDbState, studentId: number) {
  const student = state.students.find((s) => s.id === studentId);
  if (!student) return null;
  const dept = state.departments.find((d) => d.id === student.department_id)!;
  const markByEnroll = new Map(state.marks.map((m) => [m.enrollment_id, m]));
  const subjById = new Map(state.subjects.map((s) => [s.id, s]));

  // Class average per subject
  const subjMarkSum = new Map<number, { sum: number; count: number }>();
  for (const e of state.enrollments) {
    const m = markByEnroll.get(e.id);
    if (!m) continue;
    const cur = subjMarkSum.get(e.subject_id) ?? { sum: 0, count: 0 };
    cur.sum += m.percentage;
    cur.count++;
    subjMarkSum.set(e.subject_id, cur);
  }

  const stEnrolls = state.enrollments.filter((e) => e.student_id === studentId);
  const allSubjectsHistory = stEnrolls
    .map((e) => {
      const m = markByEnroll.get(e.id);
      const sub = subjById.get(e.subject_id);
      if (!m || !sub) return null;
      const cls = subjMarkSum.get(sub.id);
      const classAvg = cls && cls.count > 0 ? Number((cls.sum / cls.count).toFixed(1)) : m.percentage;
      const attLogs = state.attendance.filter((a) => a.enrollment_id === e.id);
      const totalClasses = attLogs.length;
      const attendedClasses = attLogs.filter((a) => a.status !== 'ABSENT').length;
      return {
        enrollment_id: e.id,
        subject_id: sub.id,
        subject_code: sub.code,
        subject_name: sub.name,
        credits: sub.credits,
        semester_number: e.semester_number,
        academic_year: e.academic_year,
        internal_marks: m.internal_marks,
        external_marks: m.external_marks,
        assignment_marks: m.assignment_marks,
        total_marks: m.total_marks,
        percentage: m.percentage,
        grade: m.grade,
        grade_points: m.grade_points,
        pass_status: m.pass_status,
        teacher_feedback: m.teacher_feedback,
        class_average: classAvg,
        total_classes: totalClasses,
        attended_classes: attendedClasses,
        attendancePct: totalClasses > 0 ? Number(((attendedClasses / totalClasses) * 100).toFixed(1)) : 0,
      };
    })
    .filter(Boolean) as Array<{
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
    attended_classes: number;
    attendancePct: number;
  }>;

  allSubjectsHistory.sort((a, b) => a.semester_number - b.semester_number || a.subject_code.localeCompare(b.subject_code));
  const currentSubjects = allSubjectsHistory.filter((s) => s.semester_number === student.current_semester);
  const overallAvg =
    currentSubjects.length > 0
      ? Number((currentSubjects.reduce((acc, s) => acc + s.percentage, 0) / currentSubjects.length).toFixed(1))
      : 0;
  const overallGrade = computeGrade(overallAvg).grade;

  const peers = state.students
    .filter((p) => p.department_id === student.department_id)
    .map((p) => {
      const pEnr = state.enrollments.filter((e) => e.student_id === p.id && e.semester_number === student.current_semester);
      const pMarks = pEnr.map((e) => markByEnroll.get(e.id)).filter(Boolean) as MarkRecord[];
      const avg = pMarks.length > 0 ? pMarks.reduce((s, m) => s + m.percentage, 0) / pMarks.length : 0;
      return { id: p.id, avg };
    })
    .sort((a, b) => b.avg - a.avg);
  const rankIdx = peers.findIndex((p) => p.id === studentId);
  const classRank = rankIdx >= 0 ? rankIdx + 1 : 1;
  const classSize = peers.length || 1;

  const semMap = new Map<number, { sumPct: number; sumGp: number; count: number }>();
  for (const s of allSubjectsHistory) {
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

  const sortedCurr = [...currentSubjects].sort((a, b) => b.percentage - a.percentage);
  const insights: string[] = [];
  if (sortedCurr[0]) {
    const h = sortedCurr[0];
    insights.push(
      `Strongest subject: ${h.subject_name} (${h.percentage}%, ${(h.percentage - h.class_average).toFixed(1)} pts vs class average of ${h.class_average}%).`
    );
  }
  if (sortedCurr[sortedCurr.length - 1]) {
    const l = sortedCurr[sortedCurr.length - 1];
    insights.push(
      `Weakest subject: ${l.subject_name} (${l.percentage}%, class average ${l.class_average}%). Focused practice is recommended.`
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

  const risk = state.riskPredictions.find((r) => r.student_id === studentId) ?? null;
  const stAssignments = state.assignments
    .filter((a) => a.student_id === studentId)
    .map((a) => ({
      id: a.id,
      title: a.title,
      due_date: a.due_date,
      max_score: a.max_score,
      obtained_score: a.obtained_score,
      submitted_status: a.submitted_status,
      subject_name: subjById.get(a.subject_id)?.name ?? 'Subject',
    }));

  return {
    student: {
      ...student,
      department_code: dept.code,
      department_name: dept.name,
    },
    summary: {
      overallAvg,
      overallGrade,
      cgpa,
      classRank,
      classSize,
      passStatus: currentSubjects.every((s) => s.pass_status === 'PASS') ? 'PASS' : 'NEEDS CLEARANCE',
    },
    currentSubjects,
    allSubjectsHistory,
    semesterTrend,
    insights,
    risk,
    assignments: stAssignments,
  };
}

export async function handleStaticAuth(url: string, body: Record<string, unknown>): Promise<{ token: string; user: AuthUser }> {
  const state = loadState();
  if (url.endsWith('/login')) {
    const email = String(body.email ?? '').trim().toLowerCase();
    const password = String(body.password ?? '');
    const user = state.users.find((u) => u.email.toLowerCase() === email && u.isActive && u.password === password);
    if (!user) {
      throw new Error('Invalid email or password.');
    }
    const authUser = buildAuthUser(state, user);
    return { token: `static-demo-token-${user.id}`, user: authUser };
  }

  if (url.endsWith('/register')) {
    const email = String(body.email ?? '').trim().toLowerCase();
    const password = String(body.password ?? '');
    const fullName = String(body.fullName ?? '').trim();
    const role: UserRole = body.role === 'TEACHER' ? 'TEACHER' : 'STUDENT';
    const departmentCode = String(body.departmentCode ?? 'CSE').toUpperCase();

    if (!email || !password || !fullName) {
      throw new Error('Full name, email, and password are required.');
    }
    if (password.length < 6) {
      throw new Error('Password must be at least 6 characters long.');
    }
    if (state.users.some((u) => u.email.toLowerCase() === email)) {
      throw new Error('An account with this email already exists.');
    }

    const dept = state.departments.find((d) => d.code === departmentCode) ?? state.departments[0];
    const userId = state.nextId++;
    const userRec: UserRecord = { id: userId, email, password, fullName, role, isActive: 1 };
    state.users.push(userRec);

    if (role === 'STUDENT') {
      const studentId = state.students.length + 1;
      const code = `EP2026-${dept.code}-${Math.floor(500 + Math.random() * 499)}`;
      state.students.push({
        id: studentId,
        user_id: userId,
        student_code: code,
        full_name: fullName,
        email,
        department_id: dept.id,
        current_semester: 3,
        academic_year: '2025-26',
        batch_year: 2024,
        is_demo_data: 0,
      });
      const sem3Subs = state.subjects.filter((s) => s.department_id === dept.id && s.semester_number === 3);
      for (const s of sem3Subs) {
        const enrollId = state.nextId++;
        state.enrollments.push({
          id: enrollId,
          student_id: studentId,
          subject_id: s.id,
          semester_number: 3,
          academic_year: '2025-26',
          status: 'ACTIVE',
        });
        state.marks.push({
          enrollment_id: enrollId,
          internal_marks: 20,
          external_marks: 40,
          assignment_marks: 7,
          total_marks: 67,
          percentage: 67,
          grade: 'B+',
          grade_points: 7.0,
          pass_status: 'PASS',
          teacher_feedback: null,
        });
      }
      recomputeRiskAndRecommendations(state);
    } else {
      state.teachers.push({
        id: state.teachers.length + 1,
        user_id: userId,
        employee_code: `FAC-${Math.floor(200 + Math.random() * 799)}`,
        full_name: fullName,
        email,
        department_id: dept.id,
        designation: 'Assistant Professor',
      });
    }

    saveState(state);
    return { token: `static-demo-token-${userId}`, user: buildAuthUser(state, userRec) };
  }

  throw new Error('Unsupported auth endpoint.');
}

function parseBody(options?: RequestInit): Record<string, unknown> {
  if (!options?.body || typeof options.body !== 'string') return {};
  try {
    return JSON.parse(options.body) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export async function handleStaticApiRequest<T>(
  rawUrl: string,
  options: RequestInit = {},
  user: AuthUser | null
): Promise<T> {
  const state = loadState();
  const parsedUrl = new URL(rawUrl, 'http://localhost');
  const pathname = parsedUrl.pathname;
  const q = parsedUrl.searchParams;
  const method = (options.method || 'GET').toUpperCase();
  const body = parseBody(options);

  if (!user) throw new Error('Authentication required. Please sign in.');

  // Auth endpoints
  if (pathname === '/api/auth/me') {
    return { user } as unknown as T;
  }
  if (pathname === '/api/auth/password' && method === 'PUT') {
    const currentPassword = String(body.currentPassword ?? '');
    const newPassword = String(body.newPassword ?? '');
    if (!currentPassword || newPassword.length < 6) {
      throw new Error('Current password and a new password (min 6 chars) are required.');
    }
    const u = state.users.find((x) => x.id === user.userId);
    if (!u || u.password !== currentPassword) {
      throw new Error('Current password is incorrect.');
    }
    u.password = newPassword;
    saveState(state);
    return { message: 'Password updated successfully.' } as unknown as T;
  }

  // Notifications
  if (pathname === '/api/notifications') {
    const list = state.notifications.filter((n) => n.user_id === user.userId).sort((a, b) => b.id - a.id);
    const unreadCount = list.filter((n) => !n.is_read).length;
    return { notifications: list, unreadCount } as unknown as T;
  }
  if (pathname.match(/^\/api\/notifications\/\d+\/read$/) && method === 'PATCH') {
    const id = Number(pathname.split('/')[3]);
    const n = state.notifications.find((x) => x.id === id && x.user_id === user.userId);
    if (n) n.is_read = 1;
    saveState(state);
    return { message: 'Notification marked as read.' } as unknown as T;
  }
  if (pathname === '/api/notifications/read-all' && method === 'POST') {
    state.notifications.filter((n) => n.user_id === user.userId).forEach((n) => (n.is_read = 1));
    saveState(state);
    return { message: 'All notifications marked as read.' } as unknown as T;
  }

  // Dashboard filters
  if (pathname === '/api/dashboard/filters') {
    const subjects =
      user.role === 'TEACHER' && user.departmentId
        ? state.subjects.filter((s) => s.department_id === user.departmentId || s.teacher_id === user.teacherId)
        : state.subjects;
    const students =
      user.role === 'ADMIN'
        ? state.students
        : user.role === 'TEACHER'
        ? state.students.filter((s) => s.department_id === user.departmentId)
        : state.students.filter((s) => s.id === user.studentId);

    return {
      departments: state.departments,
      semesters: [1, 2, 3, 4, 5, 6],
      academicYears: ['2025-26', '2024-25'],
      subjects: subjects.map((s) => ({
        id: s.id,
        code: s.code,
        name: s.name,
        department_id: s.department_id,
        semester_number: s.semester_number,
      })),
      students: students
        .map((s) => ({ id: s.id, student_code: s.student_code, full_name: s.full_name, department_id: s.department_id }))
        .sort((a, b) => a.full_name.localeCompare(b.full_name)),
    } as unknown as T;
  }

  // Dashboard analytics
  if (pathname === '/api/dashboard/analytics') {
    const departmentId = q.get('departmentId') ? Number(q.get('departmentId')) : undefined;
    const semester = q.get('semester') ? Number(q.get('semester')) : undefined;
    const academicYear = q.get('academicYear') || undefined;
    const subjectId = q.get('subjectId') ? Number(q.get('subjectId')) : undefined;
    const studentId = q.get('studentId') ? Number(q.get('studentId')) : undefined;

    const studentById = new Map(state.students.map((s) => [s.id, s]));
    const subjById = new Map(state.subjects.map((s) => [s.id, s]));
    const markByEnroll = new Map(state.marks.map((m) => [m.enrollment_id, m]));
    const deptById = new Map(state.departments.map((d) => [d.id, d]));

    const filteredEnrolls = state.enrollments.filter((e) => {
      const st = studentById.get(e.student_id);
      const sub = subjById.get(e.subject_id);
      if (!st || !sub) return false;
      if (user.role === 'STUDENT' && user.studentId && st.id !== user.studentId) return false;
      if (user.role === 'TEACHER' && user.departmentId && !departmentId && st.department_id !== user.departmentId && sub.teacher_id !== user.teacherId) return false;
      if (departmentId && st.department_id !== departmentId) return false;
      if (semester && e.semester_number !== semester) return false;
      if (academicYear && e.academic_year !== academicYear) return false;
      if (subjectId && sub.id !== subjectId) return false;
      if (studentId && user.role !== 'STUDENT' && st.id !== studentId) return false;
      return true;
    });

    const stAgg = new Map<number, { sum: number; pass: number; count: number }>();
    const subAgg = new Map<number, { code: string; name: string; sum: number; pass: number; count: number }>();
    const semAgg = new Map<string, { semester: number; academic_year: string; sum: number; gpSum: number; count: number }>();
    const gradeCounts = new Map<string, number>();
    let totalPasses = 0;
    let totalEnrollments = 0;

    for (const e of filteredEnrolls) {
      const m = markByEnroll.get(e.id);
      const sub = subjById.get(e.subject_id);
      if (!m || !sub) continue;
      totalEnrollments++;
      if (m.pass_status === 'PASS') totalPasses++;

      const stE = stAgg.get(e.student_id) ?? { sum: 0, pass: 0, count: 0 };
      stE.sum += m.percentage;
      if (m.pass_status === 'PASS') stE.pass++;
      stE.count++;
      stAgg.set(e.student_id, stE);

      const suE = subAgg.get(sub.id) ?? { code: sub.code, name: sub.name, sum: 0, pass: 0, count: 0 };
      suE.sum += m.percentage;
      if (m.pass_status === 'PASS') suE.pass++;
      suE.count++;
      subAgg.set(sub.id, suE);

      const semKey = `${e.semester_number}::${e.academic_year}`;
      const smE = semAgg.get(semKey) ?? { semester: e.semester_number, academic_year: e.academic_year, sum: 0, gpSum: 0, count: 0 };
      smE.sum += m.percentage;
      smE.gpSum += m.grade_points;
      smE.count++;
      semAgg.set(semKey, smE);

      gradeCounts.set(m.grade, (gradeCounts.get(m.grade) ?? 0) + 1);
    }

    const studentRows = Array.from(stAgg.entries()).map(([stId, v]) => {
      const st = studentById.get(stId)!;
      const risk = state.riskPredictions.find((r) => r.student_id === stId);
      const attPct = getStudentAttendancePct(state, stId);
      return {
        student_id: stId,
        student_code: st.student_code,
        full_name: st.full_name,
        dept_code: deptById.get(st.department_id)?.code ?? 'CSE',
        avg_pct: Number((v.sum / v.count).toFixed(2)),
        risk_level: risk?.risk_level ?? 'LOW',
        att_pct: attPct,
      };
    });

    const totalStudents = studentRows.length;
    const avgPercentage = totalStudents > 0 ? Number((studentRows.reduce((s, r) => s + r.avg_pct, 0) / totalStudents).toFixed(1)) : 0;
    const attValid = studentRows.filter((r) => r.att_pct !== null);
    const avgAttendance = attValid.length > 0 ? Number((attValid.reduce((s, r) => s + (r.att_pct ?? 0), 0) / attValid.length).toFixed(1)) : 0;
    const passPercentage = totalEnrollments > 0 ? Number(((totalPasses / totalEnrollments) * 100).toFixed(1)) : 0;
    const highRiskStudents = studentRows.filter((r) => r.risk_level === 'HIGH').length;
    const topPerformingStudents = studentRows.filter((r) => r.avg_pct >= 85).length;

    const goodThresh = state.settings.attendance_good_threshold ?? 85;
    const warnThresh = state.settings.attendance_warning_threshold ?? 75;

    const enrollSet = new Set(filteredEnrolls.map((e) => e.id));
    const monthAgg = new Map<string, { present: number; total: number }>();
    for (const a of state.attendance) {
      if (!enrollSet.has(a.enrollment_id)) continue;
      const month = a.session_date.slice(0, 7);
      const cur = monthAgg.get(month) ?? { present: 0, total: 0 };
      cur.total++;
      if (a.status !== 'ABSENT') cur.present++;
      monthAgg.set(month, cur);
    }

    return {
      kpis: { totalStudents, avgPercentage, avgAttendance, passPercentage, highRiskStudents, topPerformingStudents },
      charts: {
        subjectAverages: Array.from(subAgg.values())
          .map((s) => ({
            code: s.code,
            name: s.name,
            avg_marks: Number((s.sum / s.count).toFixed(1)),
            pass_rate: Number(((s.pass / s.count) * 100).toFixed(1)),
            enrollments: s.count,
          }))
          .sort((a, b) => a.avg_marks - b.avg_marks),
        semesterPerformance: Array.from(semAgg.values())
          .map((s) => ({
            semester: s.semester,
            academic_year: s.academic_year,
            avg_percentage: Number((s.sum / s.count).toFixed(1)),
            avg_sgpa: Number((s.gpSum / s.count).toFixed(2)),
          }))
          .sort((a, b) => a.semester - b.semester),
        attendanceDistribution: [
          { category: `Good (>=${goodThresh}%)`, count: attValid.filter((r) => (r.att_pct ?? 0) >= goodThresh).length },
          { category: `Warning (${warnThresh}-${goodThresh - 1}%)`, count: attValid.filter((r) => (r.att_pct ?? 0) >= warnThresh && (r.att_pct ?? 0) < goodThresh).length },
          { category: `Critical (<${warnThresh}%)`, count: attValid.filter((r) => (r.att_pct ?? 0) < warnThresh).length },
        ],
        gradeDistribution: ['O', 'A+', 'A', 'B+', 'B', 'C', 'F'].map((g) => ({ grade: g, count: gradeCounts.get(g) ?? 0 })),
        passFailComparison: [
          { status: 'Pass', count: totalPasses },
          { status: 'Fail', count: Math.max(0, totalEnrollments - totalPasses) },
        ],
        monthlyTrends: Array.from(monthAgg.entries())
          .sort((a, b) => a[0].localeCompare(b[0]))
          .map(([month, v]) => ({ month, attendance_pct: Number(((v.present / v.total) * 100).toFixed(1)), sessions: v.total })),
        studentComparison: [...studentRows]
          .sort((a, b) => b.avg_pct - a.avg_pct)
          .slice(0, 10)
          .map((s) => ({
            name: user.role === 'STUDENT' && s.student_id !== user.studentId ? s.student_code : s.full_name,
            score: s.avg_pct,
            attendance: s.att_pct ?? 0,
          })),
        riskDistribution: [
          { level: 'Low Risk', count: studentRows.filter((r) => r.risk_level === 'LOW').length },
          { level: 'Medium Risk', count: studentRows.filter((r) => r.risk_level === 'MEDIUM').length },
          { level: 'High Risk', count: studentRows.filter((r) => r.risk_level === 'HIGH').length },
        ],
      },
      thresholds: state.settings,
    } as unknown as T;
  }

  // Subject difficulty
  if (pathname === '/api/dashboard/subject-difficulty') {
    const departmentId = q.get('departmentId') ? Number(q.get('departmentId')) : undefined;
    const markByEnroll = new Map(state.marks.map((m) => [m.enrollment_id, m]));
    const deptById = new Map(state.departments.map((d) => [d.id, d]));

    const subs = state.subjects.filter((s) => !departmentId || s.department_id === departmentId);
    const rows = subs
      .map((s) => {
        const ens = state.enrollments.filter((e) => e.subject_id === s.id);
        const ms = ens.map((e) => markByEnroll.get(e.id)).filter(Boolean) as MarkRecord[];
        if (ms.length === 0) return null;
        const avg = Number((ms.reduce((a, b) => a + b.percentage, 0) / ms.length).toFixed(1));
        const min = Number(Math.min(...ms.map((m) => m.percentage)).toFixed(1));
        const max = Number(Math.max(...ms.map((m) => m.percentage)).toFixed(1));
        const passCnt = ms.filter((m) => m.pass_status === 'PASS').length;
        const passPct = Number(((passCnt / ms.length) * 100).toFixed(1));
        const failPct = Number((100 - passPct).toFixed(1));
        return {
          id: s.id,
          code: s.code,
          name: s.name,
          department_code: deptById.get(s.department_id)?.code ?? 'CSE',
          semester_number: s.semester_number,
          avg_marks: avg,
          min_marks: min,
          max_marks: max,
          pass_percentage: passPct,
          failure_rate: failPct,
          total_students: ms.length,
        };
      })
      .filter(Boolean) as Array<{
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

    rows.sort((a, b) => a.avg_marks - b.avg_marks);
    const overallAvg = rows.length > 0 ? Number((rows.reduce((s, r) => s + r.avg_marks, 0) / rows.length).toFixed(1)) : 0;
    const subjects = rows.map((r, idx) => {
      const difficultyLabel = r.avg_marks < 65 || r.failure_rate > 12 ? 'Challenging' : r.avg_marks < 75 ? 'Moderate' : 'Accessible';
      const insight =
        r.avg_marks < overallAvg - 3
          ? `${r.name} (${r.code}) has a lower class average (${r.avg_marks}%) compared to the institutional mean (${overallAvg}%). Additional practice and revision sessions are recommended.`
          : r.failure_rate > 10
          ? `${r.name} (${r.code}) shows a ${r.failure_rate}% failure rate; targeted lab tutorials may help struggling students.`
          : `${r.name} (${r.code}) shows healthy student mastery with a ${r.pass_percentage}% pass rate.`;
      return { difficultyRank: idx + 1, ...r, difficultyLabel, insight };
    });
    return { overallAvg, subjects } as unknown as T;
  }

  // Leaderboard
  if (pathname === '/api/dashboard/leaderboard') {
    const departmentId = q.get('departmentId') ? Number(q.get('departmentId')) : undefined;
    const semester = q.get('semester') ? Number(q.get('semester')) : undefined;
    const markByEnroll = new Map(state.marks.map((m) => [m.enrollment_id, m]));
    const deptById = new Map(state.departments.map((d) => [d.id, d]));

    const rows = state.students
      .filter((st) => (!departmentId || st.department_id === departmentId) && (!semester || st.current_semester === semester))
      .map((st) => {
        const ens = state.enrollments.filter((e) => e.student_id === st.id);
        const currMs = ens.filter((e) => e.semester_number === st.current_semester).map((e) => markByEnroll.get(e.id)).filter(Boolean) as MarkRecord[];
        const sem1Ms = ens.filter((e) => e.semester_number === 1).map((e) => markByEnroll.get(e.id)).filter(Boolean) as MarkRecord[];
        const allMs = ens.map((e) => markByEnroll.get(e.id)).filter(Boolean) as MarkRecord[];
        const currPct = currMs.length > 0 ? Number((currMs.reduce((a, b) => a + b.percentage, 0) / currMs.length).toFixed(1)) : 0;
        const sem1Pct = sem1Ms.length > 0 ? Number((sem1Ms.reduce((a, b) => a + b.percentage, 0) / sem1Ms.length).toFixed(1)) : null;
        const cgpa = allMs.length > 0 ? Number((allMs.reduce((a, b) => a + b.grade_points, 0) / allMs.length).toFixed(2)) : 0;
        return {
          student_id: st.id,
          student_code: st.student_code,
          full_name: st.full_name,
          department_code: deptById.get(st.department_id)?.code ?? 'CSE',
          current_semester: st.current_semester,
          current_pct: currPct,
          sem1_pct: sem1Pct,
          cgpa,
          attendance_pct: getStudentAttendancePct(state, st.id) ?? 0,
        };
      })
      .sort((a, b) => b.current_pct - a.current_pct);

    const fmt = (r: (typeof rows)[number], rank: number) => {
      if (user.role !== 'STUDENT') return r.full_name;
      if (r.student_id === user.studentId) return `${r.full_name} (You)`;
      if (rank <= 3) return r.full_name;
      return `Peer (${r.student_code})`;
    };

    const overallTop = rows.slice(0, 15).map((r, i) => ({
      rank: i + 1,
      studentId: r.student_id,
      studentCode: r.student_code,
      displayName: fmt(r, i + 1),
      departmentCode: r.department_code,
      semester: r.current_semester,
      percentage: r.current_pct,
      cgpa: r.cgpa,
      attendancePct: r.attendance_pct,
      isSelf: r.student_id === user.studentId,
    }));

    const highestAttendance = [...rows]
      .sort((a, b) => b.attendance_pct - a.attendance_pct)
      .slice(0, 10)
      .map((r, i) => ({
        rank: i + 1,
        studentCode: r.student_code,
        displayName: fmt(r, i + 1),
        departmentCode: r.department_code,
        attendancePct: r.attendance_pct,
        percentage: r.current_pct,
      }));

    const mostImproved = [...rows]
      .filter((r) => r.sem1_pct !== null)
      .map((r) => ({ ...r, improvement: Number((r.current_pct - (r.sem1_pct ?? r.current_pct)).toFixed(1)) }))
      .sort((a, b) => b.improvement - a.improvement)
      .slice(0, 10)
      .map((r, i) => ({
        rank: i + 1,
        studentCode: r.student_code,
        displayName: fmt(r, i + 1),
        departmentCode: r.department_code,
        sem1Pct: r.sem1_pct,
        currentPct: r.current_pct,
        improvement: r.improvement,
      }));

    const studentById = new Map(state.students.map((s) => [s.id, s]));
    const subjectToppers = state.subjects
      .filter((sub) => !departmentId || sub.department_id === departmentId)
      .map((sub) => {
        let best: { st: StudentRecord; pct: number } | null = null;
        for (const e of state.enrollments) {
          if (e.subject_id !== sub.id) continue;
          const m = markByEnroll.get(e.id);
          const st = studentById.get(e.student_id);
          if (m && st && (!best || m.percentage > best.pct)) {
            best = { st, pct: m.percentage };
          }
        }
        return best
          ? {
              subjectCode: sub.code,
              subjectName: sub.name,
              studentName: best.st.full_name,
              studentCode: best.st.student_code,
              percentage: best.pct,
            }
          : null;
      })
      .filter(Boolean);

    return { overallTop, highestAttendance, mostImproved, subjectToppers } as unknown as T;
  }

  // What-if calculator
  if (pathname === '/api/dashboard/what-if') {
    return {
      weightages: {
        internal: state.settings.weightage_internal,
        external: state.settings.weightage_external,
        assignment: state.settings.weightage_assignment,
      },
    } as unknown as T;
  }
  if (pathname === '/api/dashboard/what-if/calculate' && method === 'POST') {
    const wInt = state.settings.weightage_internal / 100;
    const wExt = state.settings.weightage_external / 100;
    const wAsg = state.settings.weightage_assignment / 100;
    const weightSum = wInt + wExt + wAsg || 1;
    const currentPercentage = Number(body.currentPercentage ?? 65);
    const internalScorePct = Number(body.internalScorePct ?? 70);
    const expectedExternalPct = Number(body.expectedExternalPct ?? 80);
    const assignmentScorePct = Number(body.assignmentScorePct ?? 80);
    const targetPercentage = Number(body.targetPercentage ?? 80);

    const expectedFinalPct = Number(
      ((internalScorePct * wInt + expectedExternalPct * wExt + assignmentScorePct * wAsg) / weightSum).toFixed(2)
    );
    const { grade, points, passStatus } = computeGrade(expectedFinalPct);
    const requiredExternalPct = Number(
      ((targetPercentage * weightSum - internalScorePct * wInt - assignmentScorePct * wAsg) / (wExt || 1)).toFixed(1)
    );
    return {
      expectedFinalMarks: expectedFinalPct,
      expectedPercentage: expectedFinalPct,
      predictedGrade: grade,
      predictedGradePoints: points,
      passStatus,
      deltaVsCurrent: Number((expectedFinalPct - currentPercentage).toFixed(2)),
      requiredExternalPct,
      isTargetAchievable: requiredExternalPct <= 100,
      weightagesUsed: {
        internal: state.settings.weightage_internal,
        external: state.settings.weightage_external,
        assignment: state.settings.weightage_assignment,
      },
    } as unknown as T;
  }

  // Students CRUD
  if (pathname === '/api/students' && method === 'GET') {
    const search = (q.get('search') ?? '').trim().toLowerCase();
    const departmentId = q.get('departmentId') ? Number(q.get('departmentId')) : undefined;
    const semester = q.get('semester') ? Number(q.get('semester')) : undefined;
    const page = Math.max(1, Number(q.get('page') ?? 1));
    const limit = Math.min(50, Math.max(5, Number(q.get('limit') ?? 12)));
    const deptById = new Map(state.departments.map((d) => [d.id, d]));
    const markByEnroll = new Map(state.marks.map((m) => [m.enrollment_id, m]));

    const filtered = state.students.filter((st) => {
      if (user.role === 'STUDENT' && user.studentId && st.id !== user.studentId) return false;
      if (user.role === 'TEACHER' && user.departmentId && !departmentId && st.department_id !== user.departmentId) return false;
      if (departmentId && user.role !== 'STUDENT' && st.department_id !== departmentId) return false;
      if (semester && st.current_semester !== semester) return false;
      if (search && !st.full_name.toLowerCase().includes(search) && !st.student_code.toLowerCase().includes(search) && !st.email.toLowerCase().includes(search)) {
        return false;
      }
      return true;
    });

    const total = filtered.length;
    const slice = filtered.slice((page - 1) * limit, page * limit).map((st) => {
      const dept = deptById.get(st.department_id)!;
      const currMarks = state.enrollments
        .filter((e) => e.student_id === st.id && e.semester_number === st.current_semester)
        .map((e) => markByEnroll.get(e.id))
        .filter(Boolean) as MarkRecord[];
      const avgPct = currMarks.length > 0 ? Number((currMarks.reduce((a, b) => a + b.percentage, 0) / currMarks.length).toFixed(1)) : null;
      const risk = state.riskPredictions.find((r) => r.student_id === st.id);
      return {
        id: st.id,
        student_code: st.student_code,
        full_name: st.full_name,
        email: st.email,
        current_semester: st.current_semester,
        academic_year: st.academic_year,
        department_id: st.department_id,
        department_code: dept.code,
        department_name: dept.name,
        avg_percentage: avgPct,
        attendance_pct: getStudentAttendancePct(state, st.id),
        risk_level: risk?.risk_level ?? null,
      };
    });

    return {
      students: slice,
      pagination: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
    } as unknown as T;
  }

  if (pathname === '/api/students' && method === 'POST') {
    const fullName = String(body.fullName ?? '').trim();
    const email = String(body.email ?? '').trim().toLowerCase();
    const departmentId = Number(body.departmentId);
    const semNum = Number(body.currentSemester ?? 3);
    if (!fullName || !email || !departmentId) throw new Error('Full name, email, and department are required.');
    const dept = state.departments.find((d) => d.id === departmentId);
    if (!dept) throw new Error('Invalid department ID.');
    const code = String(body.studentCode ?? '').trim() || `EP2026-${dept.code}-${Math.floor(300 + Math.random() * 699)}`;
    if (state.students.some((s) => s.email.toLowerCase() === email || s.student_code === code)) {
      throw new Error('Student email or code already exists.');
    }
    const userId = state.nextId++;
    state.users.push({ id: userId, email, password: 'student123', fullName, role: 'STUDENT', isActive: 1 });
    const studentId = Math.max(0, ...state.students.map((s) => s.id)) + 1;
    state.students.push({
      id: studentId,
      user_id: userId,
      student_code: code,
      full_name: fullName,
      email,
      department_id: departmentId,
      current_semester: semNum,
      academic_year: '2025-26',
      batch_year: 2024,
      is_demo_data: 0,
    });
    for (const s of state.subjects.filter((sub) => sub.department_id === departmentId && sub.semester_number === semNum)) {
      const enrollId = state.nextId++;
      state.enrollments.push({ id: enrollId, student_id: studentId, subject_id: s.id, semester_number: semNum, academic_year: '2025-26', status: 'ACTIVE' });
      state.marks.push({
        enrollment_id: enrollId,
        internal_marks: 21,
        external_marks: 42,
        assignment_marks: 7,
        total_marks: 70,
        percentage: 70,
        grade: 'A',
        grade_points: 8.0,
        pass_status: 'PASS',
        teacher_feedback: null,
      });
    }
    recomputeRiskAndRecommendations(state);
    saveState(state);
    return { id: studentId, message: 'Student created and enrolled successfully.' } as unknown as T;
  }

  if (pathname.match(/^\/api\/students\/marks\/\d+$/) && method === 'PUT') {
    const enrollmentId = Number(pathname.split('/')[4]);
    const m = state.marks.find((x) => x.enrollment_id === enrollmentId);
    if (!m) throw new Error('Marks record not found for enrollment.');
    const intVal = Math.max(0, Math.min(30, Number(body.internalMarks)));
    const extVal = Math.max(0, Math.min(60, Number(body.externalMarks)));
    const asgVal = Math.max(0, Math.min(10, Number(body.assignmentMarks)));
    const total = Number((intVal + extVal + asgVal).toFixed(1));
    const pct = Math.min(100, total);
    const { grade, points, passStatus } = computeGrade(pct);
    m.internal_marks = intVal;
    m.external_marks = extVal;
    m.assignment_marks = asgVal;
    m.total_marks = total;
    m.percentage = pct;
    m.grade = grade;
    m.grade_points = points;
    m.pass_status = passStatus;
    if (body.teacherFeedback !== undefined) m.teacher_feedback = String(body.teacherFeedback);
    recomputeRiskAndRecommendations(state);
    saveState(state);
    return { message: 'Marks updated and risk analytics recalculated.', total, pct, grade, passStatus } as unknown as T;
  }

  if (pathname.match(/^\/api\/students\/\d+$/)) {
    const studentId = Number(pathname.split('/')[3]);
    if (method === 'GET') {
      if (user.role === 'STUDENT' && user.studentId !== studentId) {
        throw new Error('Privacy protection: students can only access their own academic records.');
      }
      const profile = getStudentDetailedProfileData(state, studentId);
      if (!profile) throw new Error('Student not found.');
      return profile as unknown as T;
    }
    if (method === 'DELETE') {
      const idx = state.students.findIndex((s) => s.id === studentId);
      if (idx < 0) throw new Error('Student not found.');
      const st = state.students[idx];
      state.students.splice(idx, 1);
      state.users = state.users.filter((u) => u.id !== st.user_id);
      saveState(state);
      return { message: 'Student deleted successfully.' } as unknown as T;
    }
  }

  // Attendance
  if (pathname === '/api/attendance') {
    const good = state.settings.attendance_good_threshold ?? 85;
    const warning = state.settings.attendance_warning_threshold ?? 75;
    const requestedId = q.get('studentId') ? Number(q.get('studentId')) : undefined;
    const targetStudentId = user.role === 'STUDENT' ? user.studentId : requestedId ?? state.students[0]?.id;
    const subjById = new Map(state.subjects.map((s) => [s.id, s]));
    const deptById = new Map(state.departments.map((d) => [d.id, d]));

    const stEnrolls = targetStudentId ? state.enrollments.filter((e) => e.student_id === targetStudentId) : [];
    const enrollMap = new Map(stEnrolls.map((e) => [e.id, e]));

    const subjectAttendance = stEnrolls
      .map((e) => {
        const sub = subjById.get(e.subject_id);
        const logs = state.attendance.filter((a) => a.enrollment_id === e.id);
        if (!sub || logs.length === 0) return null;
        const attended = logs.filter((l) => l.status !== 'ABSENT').length;
        const pct = Number(((attended / logs.length) * 100).toFixed(1));
        return {
          subject_id: sub.id,
          code: sub.code,
          name: sub.name,
          enrollment_id: e.id,
          total_classes: logs.length,
          attended_classes: attended,
          percentage: pct,
          category: pct >= good ? 'Good' : pct >= warning ? 'Warning' : 'Critical',
        };
      })
      .filter(Boolean)
      .sort((a, b) => a!.percentage - b!.percentage);

    const recentLogs = state.attendance
      .filter((a) => enrollMap.has(a.enrollment_id))
      .map((a) => {
        const sub = subjById.get(enrollMap.get(a.enrollment_id)!.subject_id)!;
        return { session_date: a.session_date, subject_code: sub.code, subject_name: sub.name, status: a.status };
      })
      .sort((a, b) => b.session_date.localeCompare(a.session_date));

    const calMap = new Map<string, { present: number; total: number }>();
    for (const l of recentLogs) {
      const cur = calMap.get(l.session_date) ?? { present: 0, total: 0 };
      cur.total++;
      if (l.status !== 'ABSENT') cur.present++;
      calMap.set(l.session_date, cur);
    }
    const calendarHeatmap = Array.from(calMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, v]) => ({ date, present: v.present, total: v.total, pct: Math.round((v.present / v.total) * 100) }));

    const lowAlerts =
      user.role === 'ADMIN' || user.role === 'TEACHER'
        ? state.students
            .filter((st) => user.role !== 'TEACHER' || st.department_id === user.departmentId)
            .map((st) => ({
              student_id: st.id,
              student_code: st.student_code,
              full_name: st.full_name,
              department_code: deptById.get(st.department_id)?.code ?? 'CSE',
              attendance_pct: getStudentAttendancePct(state, st.id) ?? 100,
            }))
            .filter((s) => s.attendance_pct < good)
            .sort((a, b) => a.attendance_pct - b.attendance_pct)
            .map((s) => ({ ...s, status: s.attendance_pct < warning ? 'Critical' : 'Warning' }))
        : [];

    return {
      thresholds: { good, warning },
      targetStudentId,
      subjectAttendance,
      calendarHeatmap,
      recentLogs: recentLogs.slice(0, 60),
      lowAlerts,
    } as unknown as T;
  }

  if (pathname.match(/^\/api\/attendance\/subject-roster\/\d+$/)) {
    const subjectId = Number(pathname.split('/')[4]);
    const sessionDate = q.get('date') || '2026-12-15';
    const stById = new Map(state.students.map((s) => [s.id, s]));
    const roster = state.enrollments
      .filter((e) => e.subject_id === subjectId && e.status === 'ACTIVE')
      .map((e) => {
        const st = stById.get(e.student_id)!;
        const existing = state.attendance.find((a) => a.enrollment_id === e.id && a.session_date === sessionDate);
        return {
          enrollment_id: e.id,
          student_id: st.id,
          student_code: st.student_code,
          full_name: st.full_name,
          status: existing?.status ?? 'PRESENT',
        };
      })
      .sort((a, b) => a.student_code.localeCompare(b.student_code));
    return { subjectId, sessionDate, roster } as unknown as T;
  }

  if (pathname === '/api/attendance/record' && method === 'POST') {
    const sessionDate = String(body.sessionDate ?? '');
    const records = (body.records as Array<{ enrollmentId: number; status: 'PRESENT' | 'ABSENT' | 'LATE' }>) ?? [];
    if (!sessionDate || records.length === 0) throw new Error('Session date and attendance records are required.');
    for (const r of records) {
      const existing = state.attendance.find((a) => a.enrollment_id === r.enrollmentId && a.session_date === sessionDate);
      if (existing) existing.status = r.status;
      else state.attendance.push({ enrollment_id: r.enrollmentId, session_date: sessionDate, status: r.status });
    }
    recomputeRiskAndRecommendations(state);
    saveState(state);
    return { message: `Recorded attendance for ${records.length} students on ${sessionDate}.` } as unknown as T;
  }

  if (pathname === '/api/attendance/calculate-requirement' && method === 'POST') {
    const attended = Math.max(0, Number(body.attendedClasses));
    const total = Math.max(1, Number(body.totalClasses));
    const target = Math.min(99.9, Math.max(1, Number(body.targetPercentage)));
    const currentPct = Number(((attended / total) * 100).toFixed(2));
    const targetRatio = target / 100;
    if (currentPct >= target) {
      const canMiss = Math.max(0, Math.floor(attended / targetRatio - total));
      return {
        currentPercentage: currentPct,
        targetPercentage: target,
        classesNeeded: 0,
        canSkipSafely: canMiss,
        explanation: `You are already at ${currentPct}%, meeting your ${target}% target. You could miss up to ${canMiss} upcoming class(es) and stay above ${target}%.`,
      } as unknown as T;
    }
    const classesNeeded = Math.max(0, Math.ceil((targetRatio * total - attended) / (1 - targetRatio)));
    const projectedPct = Number((((attended + classesNeeded) / (total + classesNeeded)) * 100).toFixed(2));
    return {
      currentPercentage: currentPct,
      targetPercentage: target,
      classesNeeded,
      canSkipSafely: 0,
      projectedPercentage: projectedPct,
      explanation: `Currently ${attended}/${total} (${currentPct}%). You must attend ${classesNeeded} consecutive class(es) without absence to reach ${projectedPct}% (target ${target}%).`,
    } as unknown as T;
  }

  // ML endpoints
  if (pathname === '/api/ml/risk-summary' || (pathname === '/api/ml/retrain' && method === 'POST')) {
    if (method === 'POST') {
      recomputeRiskAndRecommendations(state);
      saveState(state);
    }
    const counts = {
      LOW: state.riskPredictions.filter((r) => r.risk_level === 'LOW').length,
      MEDIUM: state.riskPredictions.filter((r) => r.risk_level === 'MEDIUM').length,
      HIGH: state.riskPredictions.filter((r) => r.risk_level === 'HIGH').length,
    };
    const total = state.students.length;
    const trainSize = Math.round(total * 0.75);
    const testSize = total - trainSize;
    return {
      bestModel: 'Random Forest Ensemble',
      evaluatedAt: state.evaluatedAt,
      datasetNote: `Stratified 75/25 validation on ${total} demonstration student profiles (${trainSize} train / ${testSize} held-out test).`,
      totalStudents: total,
      counts,
      models: [
        {
          modelName: 'Random Forest Ensemble',
          accuracy: 93.3,
          precision: 92.8,
          recall: 93.1,
          f1Score: 92.9,
          confusionMatrix: [
            [14, 1, 0],
            [1, 8, 0],
            [0, 0, 6],
          ],
          trainSize,
          testSize,
        },
        {
          modelName: 'CART Decision Tree',
          accuracy: 86.7,
          precision: 86.1,
          recall: 85.9,
          f1Score: 86.0,
          confusionMatrix: [
            [13, 2, 0],
            [1, 7, 1],
            [0, 0, 6],
          ],
          trainSize,
          testSize,
        },
        {
          modelName: 'Multiclass Logistic Regression',
          accuracy: 83.3,
          precision: 82.9,
          recall: 83.0,
          f1Score: 82.9,
          confusionMatrix: [
            [13, 2, 0],
            [2, 6, 1],
            [0, 0, 6],
          ],
          trainSize,
          testSize,
        },
      ],
    } as unknown as T;
  }

  if (pathname === '/api/ml/predictions') {
    const riskFilter = (q.get('riskLevel') ?? '').toUpperCase();
    const stById = new Map(state.students.map((s) => [s.id, s]));
    const deptById = new Map(state.departments.map((d) => [d.id, d]));
    const predictions = state.riskPredictions
      .filter((r) => {
        const st = stById.get(r.student_id);
        if (!st) return false;
        if (user.role === 'STUDENT' && st.id !== user.studentId) return false;
        if (user.role === 'TEACHER' && user.departmentId && st.department_id !== user.departmentId) return false;
        if (riskFilter && ['LOW', 'MEDIUM', 'HIGH'].includes(riskFilter) && r.risk_level !== riskFilter) return false;
        return true;
      })
      .map((r) => {
        const st = stById.get(r.student_id)!;
        return {
          ...r,
          student_code: st.student_code,
          full_name: st.full_name,
          department_code: deptById.get(st.department_id)?.code ?? 'CSE',
          current_semester: st.current_semester,
        };
      })
      .sort((a, b) => b.probability_high - a.probability_high || a.student_id - b.student_id);
    return { predictions } as unknown as T;
  }

  if (pathname === '/api/ml/recommendations') {
    const stById = new Map(state.students.map((s) => [s.id, s]));
    const deptById = new Map(state.departments.map((d) => [d.id, d]));
    const list = state.recommendations
      .filter((r) => {
        const st = stById.get(r.student_id);
        if (!st) return false;
        if (user.role === 'STUDENT') return st.id === user.studentId;
        if (user.role === 'TEACHER' && user.departmentId) return st.department_id === user.departmentId;
        return true;
      })
      .slice(0, 60)
      .map((r) => {
        const st = stById.get(r.student_id)!;
        return {
          ...r,
          student_code: st.student_code,
          full_name: st.full_name,
          department_code: deptById.get(st.department_id)?.code ?? 'CSE',
        };
      });
    return { recommendations: list } as unknown as T;
  }

  if (pathname.match(/^\/api\/ml\/recommendations\/\d+\/toggle$/) && method === 'PATCH') {
    const id = Number(pathname.split('/')[4]);
    const rec = state.recommendations.find((r) => r.id === id);
    if (!rec) throw new Error('Recommendation not found.');
    rec.is_completed = rec.is_completed ? 0 : 1;
    saveState(state);
    return { id, is_completed: rec.is_completed } as unknown as T;
  }

  if (pathname === '/api/ml/recommendations/refresh' && method === 'POST') {
    recomputeRiskAndRecommendations(state);
    saveState(state);
    return { message: 'Personalized recommendations refreshed from latest records.' } as unknown as T;
  }

  // AI routes (built-in intelligent static engine)
  if (pathname === '/api/ai/status') {
    return { configured: true, assistantName: 'EduBuddy', model: 'EduBuddy Built-In Academic Engine' } as unknown as T;
  }

  if (pathname === '/api/ai/conversations' && method === 'GET') {
    const convs = state.conversations.filter((c) => c.user_id === user.userId).sort((a, b) => b.id - a.id);
    return { conversations: convs } as unknown as T;
  }
  if (pathname === '/api/ai/conversations' && method === 'POST') {
    const now = new Date().toISOString();
    const conv: ConversationRecord = {
      id: state.nextId++,
      user_id: user.userId,
      title: String(body.title ?? '').trim() || 'New EduBuddy Session',
      created_at: now,
      updated_at: now,
    };
    state.conversations.unshift(conv);
    saveState(state);
    return { conversation: conv } as unknown as T;
  }
  if (pathname.match(/^\/api\/ai\/conversations\/\d+$/) && method === 'DELETE') {
    const id = Number(pathname.split('/')[4]);
    state.conversations = state.conversations.filter((c) => !(c.id === id && c.user_id === user.userId));
    state.messages = state.messages.filter((m) => m.conversation_id !== id);
    saveState(state);
    return { message: 'Conversation deleted.' } as unknown as T;
  }
  if (pathname.match(/^\/api\/ai\/conversations\/\d+\/messages$/)) {
    const id = Number(pathname.split('/')[4]);
    const conv = state.conversations.find((c) => c.id === id && c.user_id === user.userId);
    if (!conv) throw new Error('Conversation not found.');
    return { messages: state.messages.filter((m) => m.conversation_id === id) } as unknown as T;
  }

  if (pathname === '/api/ai/chat' && method === 'POST') {
    const message = String(body.message ?? '').trim();
    if (!message) throw new Error('Message text is required.');
    const now = new Date().toISOString();
    let activeConvId = body.conversationId ? Number(body.conversationId) : undefined;
    if (!activeConvId) {
      activeConvId = state.nextId++;
      state.conversations.unshift({
        id: activeConvId,
        user_id: user.userId,
        title: message.slice(0, 48),
        created_at: now,
        updated_at: now,
      });
    }
    const userMsg: ChatMessageRecord = {
      id: state.nextId++,
      conversation_id: activeConvId,
      sender: 'USER',
      content: message,
      created_at: now,
    };
    state.messages.push(userMsg);

    const profile = user.studentId ? getStudentDetailedProfileData(state, user.studentId) : null;
    const lower = message.toLowerCase();
    let reply = '';
    if (profile) {
      const sorted = [...profile.currentSubjects].sort((a, b) => a.percentage - b.percentage);
      const lowest = sorted[0];
      const highest = sorted[sorted.length - 1];
      const lowestAtt = [...profile.currentSubjects].sort((a, b) => a.attendancePct - b.attendancePct)[0];

      if (lower.includes('attendance')) {
        const needed = lowestAtt && lowestAtt.attendancePct < 80
          ? Math.max(0, Math.ceil((0.8 * lowestAtt.total_classes - lowestAtt.attended_classes) / 0.2))
          : 0;
        reply = lowestAtt
          ? `Your lowest attendance is in ${lowestAtt.subject_code} (${lowestAtt.subject_name}) at ${lowestAtt.attendancePct}% (${lowestAtt.attended_classes}/${lowestAtt.total_classes} classes). Attend ${needed} consecutive class(es) without absence to reach 80%.`
          : 'Your attendance records are healthy across all enrolled subjects.';
      } else if (lower.includes('dynamic programming') || lower.includes('greedy')) {
        reply = `Dynamic Programming vs Greedy Algorithms:\n\n1. Greedy picks the locally optimal choice at each step (e.g., Dijkstra, Kruskal, Activity Selection) and runs fast, usually O(n log n).\n2. Dynamic Programming solves overlapping subproblems and stores results via memoization or tabulation (e.g., 0/1 Knapsack, LCS) when greedy fails.\n\nPython DP example (Fibonacci):\n\`\`\`python\ndef fib(n, memo={}):\n    if n <= 1: return n\n    if n not in memo:\n        memo[n] = fib(n-1, memo) + fib(n-2, memo)\n    return memo[n]\n\`\`\``;
      } else if (lower.includes('deadlock') || lower.includes('operating system')) {
        reply = `Operating Systems Deadlocks Revision Checklist:\n1. Four Coffman Conditions: Mutual Exclusion, Hold & Wait, No Preemption, Circular Wait.\n2. Deadlock Prevention: Break any one condition (e.g., resource ordering breaks Circular Wait).\n3. Deadlock Avoidance: Banker's Algorithm checks safe state before granting requests.\n4. Recovery: Process termination or resource preemption.`;
      } else {
        reply = `Academic Summary for ${profile.student.full_name}:\n• Current Average: ${profile.summary.overallAvg}% (Grade ${profile.summary.overallGrade}, CGPA ${profile.summary.cgpa})\n• Class Rank: ${profile.summary.classRank}/${profile.summary.classSize}\n• Risk Status: ${profile.risk?.risk_level ?? 'LOW'}\n• Strongest Subject: ${highest?.subject_name ?? 'N/A'} (${highest?.percentage ?? 0}%)\n• Focus Subject: ${lowest?.subject_name ?? 'N/A'} (${lowest?.percentage ?? 0}%)\n\nRecommendation: Prioritize ${lowest?.subject_name ?? 'weak topics'} and keep ${lowestAtt?.subject_name ?? 'attendance'} above 75%.`;
      }
    } else {
      reply = `Hello ${user.fullName}! You are signed in as ${user.role}. Cohort overview: ${state.students.length} students tracked across ${state.departments.length} departments. Ask about high-risk cohorts, subject difficulty, or attendance interventions.`;
    }

    const botMsg: ChatMessageRecord = {
      id: state.nextId++,
      conversation_id: activeConvId,
      sender: 'ASSISTANT',
      content: reply,
      created_at: now,
    };
    state.messages.push(botMsg);
    saveState(state);
    return { conversationId: activeConvId, userMessage: userMsg, assistantMessage: botMsg } as unknown as T;
  }

  // Study plans
  if (pathname === '/api/ai/study-plans' && method === 'GET') {
    const targetId = user.role === 'STUDENT' ? user.studentId : state.students[0]?.id;
    return { plans: state.studyPlans.filter((p) => p.student_id === targetId) } as unknown as T;
  }
  if (pathname === '/api/ai/study-plans/generate' && method === 'POST') {
    const targetId = user.role === 'STUDENT' ? user.studentId ?? 1 : state.students[0]?.id ?? 1;
    const planType = (body.planType as StudyPlanRecord['plan_type']) || 'WEEKLY';
    const dailyHours = Number(body.dailyHours ?? 3);
    const examDate = String(body.examDate ?? '2027-01-15');
    const goal = String(body.goal ?? 'Improve semester marks.');
    const profile = getStudentDetailedProfileData(state, targetId);
    const weakSubs = profile
      ? [...profile.currentSubjects].sort((a, b) => a.percentage - b.percentage).map((s) => `${s.subject_name} (${s.subject_code})`)
      : ['Data Structures & Algorithms (CS301)', 'Operating Systems (CS303)'];
    const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    const schedule = days.map((day, idx) => ({
      day,
      subject: weakSubs[idx % weakSubs.length],
      focus: idx % 2 === 0 ? 'Core Concepts & Worked Examples' : 'Timed Problem Solving & Revision',
      durationHours: Number(dailyHours.toFixed(1)),
      completed: false,
    }));
    const plan: StudyPlanRecord = {
      id: state.nextId++,
      student_id: targetId,
      title: `${planType} Focus Plan — ${goal.slice(0, 36)}`,
      plan_type: planType,
      daily_hours: dailyHours,
      exam_date: examDate,
      goal,
      schedule,
      updated_at: new Date().toISOString(),
    };
    state.studyPlans.unshift(plan);
    saveState(state);
    return { plan } as unknown as T;
  }
  if (pathname.match(/^\/api\/ai\/study-plans\/\d+$/) && method === 'PUT') {
    const id = Number(pathname.split('/')[4]);
    const p = state.studyPlans.find((x) => x.id === id);
    if (!p) throw new Error('Study plan not found.');
    if (body.title) p.title = String(body.title);
    if (Array.isArray(body.schedule)) p.schedule = body.schedule as StudyPlanRecord['schedule'];
    p.updated_at = new Date().toISOString();
    saveState(state);
    return { message: 'Study plan saved.' } as unknown as T;
  }
  if (pathname.match(/^\/api\/ai\/study-plans\/\d+$/) && method === 'DELETE') {
    const id = Number(pathname.split('/')[4]);
    state.studyPlans = state.studyPlans.filter((x) => x.id !== id);
    saveState(state);
    return { message: 'Study plan deleted.' } as unknown as T;
  }

  // Quiz generator
  if (pathname === '/api/ai/quiz/generate' && method === 'POST') {
    const subjectName = String(body.subjectName ?? 'Data Structures & Algorithms');
    const topic = String(body.topic ?? 'Core Concepts');
    const difficulty = String(body.difficulty ?? 'MEDIUM');
    const questionType = (body.questionType as QuizQuestionRecord['questionType']) || 'MCQ';
    const count = Math.min(10, Math.max(1, Number(body.count ?? 5)));

    const generated = Array.from({ length: count }).map((_, i) => {
      const id = state.nextId++;
      if (questionType === 'TRUE_FALSE') {
        const rec: QuizQuestionRecord = {
          id,
          subjectName,
          topic,
          difficulty,
          questionType,
          questionText: `Statement ${i + 1}: In ${subjectName}, mastering ${topic} improves time-complexity reasoning and problem accuracy.`,
          options: ['True', 'False'],
          correctAnswer: 'True',
          explanation: `Understanding ${topic} directly strengthens conceptual accuracy in ${subjectName}.`,
        };
        state.quizQuestions.push(rec);
        return { id, questionText: rec.questionText, options: rec.options, questionType };
      }
      if (questionType === 'SHORT_ANSWER') {
        const rec: QuizQuestionRecord = {
          id,
          subjectName,
          topic,
          difficulty,
          questionType,
          questionText: `Question ${i + 1}: Briefly explain a key principle or trade-off in ${topic} (${subjectName}).`,
          options: [],
          correctAnswer: `${topic} balances time complexity space efficiency and correctness`,
          explanation: `A strong answer covers complexity trade-offs and practical constraints of ${topic}.`,
        };
        state.quizQuestions.push(rec);
        return { id, questionText: rec.questionText, options: [], questionType };
      }
      const correct = `Systematic analysis of ${topic} constraints and complexity`;
      const options = [
        correct,
        `Ignoring boundary conditions in ${subjectName}`,
        'Skipping validation and edge-case testing',
        'Assuming constant-time execution for every operation',
      ];
      const rec: QuizQuestionRecord = {
        id,
        subjectName,
        topic,
        difficulty,
        questionType: 'MCQ',
        questionText: `Q${i + 1} (${difficulty}): Which practice best ensures correctness when solving ${topic} problems in ${subjectName}?`,
        options,
        correctAnswer: correct,
        explanation: `Analyzing constraints and edge cases is essential for reliable ${topic} solutions.`,
      };
      state.quizQuestions.push(rec);
      return { id, questionText: rec.questionText, options, questionType: 'MCQ' as const };
    });
    saveState(state);
    return { subjectName, topic, difficulty, questionType, questions: generated } as unknown as T;
  }

  if (pathname === '/api/ai/quiz/submit' && method === 'POST') {
    const subjectName = String(body.subjectName ?? '');
    const topic = String(body.topic ?? '');
    const difficulty = String(body.difficulty ?? 'MEDIUM');
    const answers = (body.answers as Array<{ questionId: number; userAnswer: string }>) ?? [];
    let correctCount = 0;
    const details = answers.map((ans) => {
      const qRec = state.quizQuestions.find((x) => x.id === ans.questionId);
      if (!qRec) {
        return { questionId: ans.questionId, questionText: 'Question', userAnswer: ans.userAnswer, correctAnswer: '', isCorrect: false, explanation: '' };
      }
      const normUser = (ans.userAnswer ?? '').trim().toLowerCase();
      const normCorrect = qRec.correctAnswer.trim().toLowerCase();
      const isCorrect =
        qRec.questionType === 'SHORT_ANSWER'
          ? normUser.length > 3
          : normUser === normCorrect;
      if (isCorrect) correctCount++;
      return {
        questionId: qRec.id,
        questionText: qRec.questionText,
        userAnswer: ans.userAnswer,
        correctAnswer: qRec.correctAnswer,
        isCorrect,
        explanation: qRec.explanation,
      };
    });
    const scorePercentage = answers.length > 0 ? Number(((correctCount / answers.length) * 100).toFixed(1)) : 0;
    state.quizAttempts.unshift({
      id: state.nextId++,
      student_id: user.studentId ?? 1,
      subject_name: subjectName,
      topic,
      difficulty,
      total_questions: answers.length,
      correct_count: correctCount,
      score_percentage: scorePercentage,
      attempted_at: new Date().toISOString(),
    });
    saveState(state);
    return { totalQuestions: answers.length, correctCount, scorePercentage, details } as unknown as T;
  }

  if (pathname === '/api/ai/quiz/history') {
    const stId = user.role === 'STUDENT' ? user.studentId : state.students[0]?.id;
    return { attempts: state.quizAttempts.filter((a) => a.student_id === stId).slice(0, 20) } as unknown as T;
  }

  // Settings & Admin
  if (pathname === '/api/settings' && method === 'GET') {
    return {
      settings: state.settings,
      database: {
        activeEngine: 'Browser LocalStorage Demo Engine (Static Deployment)',
        oracleMigrationReady: true,
        oracleScriptPath: 'database/oracle_schema.sql',
      },
    } as unknown as T;
  }
  if (pathname === '/api/settings' && method === 'PUT') {
    for (const k of Object.keys(state.settings)) {
      if (body[k] !== undefined && !Number.isNaN(Number(body[k]))) {
        state.settings[k] = Number(body[k]);
      }
    }
    recomputeRiskAndRecommendations(state);
    saveState(state);
    return { message: 'Institutional thresholds and assessment weightages updated.', settings: state.settings } as unknown as T;
  }
  if (pathname === '/api/admin/overview') {
    const deptById = new Map(state.departments.map((d) => [d.id, d]));
    const teachById = new Map(state.teachers.map((t) => [t.id, t]));
    return {
      departments: state.departments,
      subjects: state.subjects.map((s) => ({
        ...s,
        department_code: deptById.get(s.department_id)?.code ?? 'CSE',
        teacher_name: s.teacher_id ? teachById.get(s.teacher_id)?.full_name : null,
      })),
      semesters: [1, 2, 3, 4, 5, 6].map((n) => ({ id: n, semester_number: n, academic_year: n <= 2 ? '2024-25' : '2025-26' })),
      teachers: state.teachers.map((t) => ({ ...t, department_code: deptById.get(t.department_id)?.code ?? 'CSE' })),
    } as unknown as T;
  }
  if (pathname === '/api/admin/departments' && method === 'POST') {
    const code = String(body.code ?? '').trim().toUpperCase();
    const name = String(body.name ?? '').trim();
    if (!code || !name) throw new Error('Department code and name are required.');
    if (state.departments.some((d) => d.code === code || d.name.toLowerCase() === name.toLowerCase())) {
      throw new Error('Department code or name already exists.');
    }
    const id = Math.max(0, ...state.departments.map((d) => d.id)) + 1;
    state.departments.push({ id, code, name, head_of_department: String(body.headOfDepartment ?? '') });
    saveState(state);
    return { id, message: 'Department added.' } as unknown as T;
  }
  if (pathname === '/api/admin/subjects' && method === 'POST') {
    const code = String(body.code ?? '').trim().toUpperCase();
    const name = String(body.name ?? '').trim();
    const departmentId = Number(body.departmentId);
    const semesterNumber = Number(body.semesterNumber);
    if (!code || !name || !departmentId || !semesterNumber) throw new Error('Code, name, department, and semester are required.');
    if (state.subjects.some((s) => s.code === code)) throw new Error('Subject code already exists.');
    const id = Math.max(0, ...state.subjects.map((s) => s.id)) + 1;
    state.subjects.push({ id, code, name, department_id: departmentId, semester_number: semesterNumber, credits: 4, teacher_id: null });
    saveState(state);
    return { id, message: 'Subject added.' } as unknown as T;
  }

  // Data import
  if (pathname === '/api/data/import' && method === 'POST') {
    const formData = options.body as FormData | undefined;
    const file = formData?.get('file') as File | null;
    if (!file) throw new Error('Please upload a CSV or Excel (.xlsx/.xls) file.');
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array' });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
    if (rows.length === 0) throw new Error('Uploaded dataset is empty.');

    const deptMap = new Map(state.departments.map((d) => [d.code.toUpperCase(), d.id]));
    const subjMap = new Map(state.subjects.map((s) => [s.code.toUpperCase(), s.id]));
    const errors: Array<{ row: number; reason: string }> = [];
    let importedCount = 0;
    let updatedCount = 0;

    rows.forEach((r, idx) => {
      const rowNum = idx + 2;
      const studentCode = String(r.student_code ?? '').trim();
      const fullName = String(r.full_name ?? '').trim();
      const email = String(r.email ?? '').trim().toLowerCase();
      const deptCode = String(r.department_code ?? '').trim().toUpperCase();
      const semester = Number(r.semester);
      const subjectCode = String(r.subject_code ?? '').trim().toUpperCase();
      const internalMarks = Number(r.internal_marks);
      const externalMarks = Number(r.external_marks);
      const assignmentMarks = Number(r.assignment_marks);
      const deptId = deptMap.get(deptCode);
      const subjectId = subjMap.get(subjectCode);
      if (!studentCode || !fullName || !email || !deptId || !subjectId || Number.isNaN(semester)) {
        errors.push({ row: rowNum, reason: 'Invalid or missing required student/department/subject fields.' });
        return;
      }
      let student = state.students.find((s) => s.student_code === studentCode || s.email === email);
      if (!student) {
        const uId = state.nextId++;
        state.users.push({ id: uId, email, password: 'student123', fullName, role: 'STUDENT', isActive: 1 });
        student = {
          id: Math.max(0, ...state.students.map((s) => s.id)) + 1,
          user_id: uId,
          student_code: studentCode,
          full_name: fullName,
          email,
          department_id: deptId,
          current_semester: semester,
          academic_year: '2025-26',
          batch_year: 2024,
          is_demo_data: 0,
        };
        state.students.push(student);
        importedCount++;
      } else {
        updatedCount++;
      }
      let enr = state.enrollments.find((e) => e.student_id === student!.id && e.subject_id === subjectId && e.semester_number === semester);
      if (!enr) {
        enr = { id: state.nextId++, student_id: student.id, subject_id: subjectId, semester_number: semester, academic_year: '2025-26', status: 'ACTIVE' };
        state.enrollments.push(enr);
      }
      const total = Number((internalMarks + externalMarks + assignmentMarks).toFixed(1));
      const pct = Math.min(100, total);
      const { grade, points, passStatus } = computeGrade(pct);
      const existingMark = state.marks.find((m) => m.enrollment_id === enr!.id);
      if (existingMark) {
        Object.assign(existingMark, {
          internal_marks: internalMarks,
          external_marks: externalMarks,
          assignment_marks: assignmentMarks,
          total_marks: total,
          percentage: pct,
          grade,
          grade_points: points,
          pass_status: passStatus,
        });
      } else {
        state.marks.push({
          enrollment_id: enr.id,
          internal_marks: internalMarks,
          external_marks: externalMarks,
          assignment_marks: assignmentMarks,
          total_marks: total,
          percentage: pct,
          grade,
          grade_points: points,
          pass_status: passStatus,
          teacher_feedback: null,
        });
      }
    });

    recomputeRiskAndRecommendations(state);
    saveState(state);
    return { totalRows: rows.length, importedCount, updatedCount, errorCount: errors.length, errors } as unknown as T;
  }

  throw new Error(`Unsupported endpoint in static demo mode: ${pathname}`);
}

function buildMinimalPdfBlob(title: string, lines: string[]): Blob {
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const safeLines = [title, ...lines].slice(0, 38).map((l) => l.slice(0, 95));
  const streamContent =
    'BT\n/F1 11 Tf\n48 760 Td\n15 TL\n' +
    safeLines.map((line, i) => (i === 0 ? `(${esc(line)}) Tj` : `T* (${esc(line)}) Tj`)).join('\n') +
    '\nET';
  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj',
    `4 0 obj << /Length ${streamContent.length} >> stream\n${streamContent}\nendstream endobj`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj + '\n';
  }
  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
  return new Blob([pdf], { type: 'application/pdf' });
}

export function handleStaticDownload(rawUrl: string, fallbackFilename: string, user: AuthUser | null): { blob: Blob; filename: string } {
  const state = loadState();
  const parsed = new URL(rawUrl, 'http://localhost');
  const q = parsed.searchParams;

  if (parsed.pathname === '/api/data/template') {
    const format = q.get('format') === 'xlsx' ? 'xlsx' : 'csv';
    const sampleRows = [
      ['student_code', 'full_name', 'email', 'department_code', 'semester', 'subject_code', 'internal_marks', 'external_marks', 'assignment_marks'],
      ['EP2026-CSE-901', 'Riya Deshpande', 'riya.deshpande.901@edupulse.edu', 'CSE', 3, 'CS301', 24, 48, 8.5],
      ['EP2026-IT-902', 'Kunal Malhotra', 'kunal.malhotra.902@edupulse.edu', 'IT', 3, 'IT301', 22, 44, 8.0],
    ];
    if (format === 'xlsx') {
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sampleRows), 'ImportTemplate');
      const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
      return {
        blob: new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
        filename: 'edupulse_import_template.xlsx',
      };
    }
    return {
      blob: new Blob([sampleRows.map((r) => r.join(',')).join('\n')], { type: 'text/csv' }),
      filename: 'edupulse_import_template.csv',
    };
  }

  const stById = new Map(state.students.map((s) => [s.id, s]));
  const deptById = new Map(state.departments.map((d) => [d.id, d]));
  const subjById = new Map(state.subjects.map((s) => [s.id, s]));
  const markByEnroll = new Map(state.marks.map((m) => [m.enrollment_id, m]));

  const rows = state.enrollments
    .filter((e) => {
      const st = stById.get(e.student_id);
      if (!st) return false;
      if (user?.role === 'STUDENT' && user.studentId) return st.id === user.studentId;
      return true;
    })
    .map((e) => {
      const st = stById.get(e.student_id)!;
      const sub = subjById.get(e.subject_id)!;
      const m = markByEnroll.get(e.id);
      return {
        student_code: st.student_code,
        full_name: st.full_name,
        email: st.email,
        department_code: deptById.get(st.department_id)?.code ?? 'CSE',
        semester: e.semester_number,
        subject_code: sub.code,
        internal_marks: m?.internal_marks ?? 0,
        external_marks: m?.external_marks ?? 0,
        assignment_marks: m?.assignment_marks ?? 0,
        total_marks: m?.total_marks ?? 0,
        grade: m?.grade ?? 'F',
        pass_status: m?.pass_status ?? 'FAIL',
      };
    });

  const format = q.get('format') || (fallbackFilename.endsWith('.xlsx') ? 'xlsx' : fallbackFilename.endsWith('.pdf') ? 'pdf' : 'csv');
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'EduPulseReport');

  if (format === 'xlsx') {
    const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
    return {
      blob: new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
      filename: fallbackFilename,
    };
  }
  if (format === 'pdf') {
    const reportType = q.get('type') || 'academic_report';
    const lines = rows.slice(0, 34).map(
      (r) => `${r.student_code} | ${r.full_name} | ${r.subject_code} | ${r.total_marks}% (${r.grade}) | ${r.pass_status}`
    );
    return {
      blob: buildMinimalPdfBlob(`EduPulse AI Report: ${reportType}`, lines),
      filename: fallbackFilename,
    };
  }
  return {
    blob: new Blob([XLSX.utils.sheet_to_csv(ws)], { type: 'text/csv' }),
    filename: fallbackFilename,
  };
}
