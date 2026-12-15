import bcrypt from 'bcryptjs';
import fs from 'fs';
import path from 'path';
import { db } from './connection.js';

// Deterministic pseudo-random generator for reproducible demonstration dataset
function createRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

export function computeGrade(pct: number): { grade: string; points: number; passStatus: 'PASS' | 'FAIL' } {
  if (pct >= 90) return { grade: 'O', points: 10.0, passStatus: 'PASS' };
  if (pct >= 80) return { grade: 'A+', points: 9.0, passStatus: 'PASS' };
  if (pct >= 70) return { grade: 'A', points: 8.0, passStatus: 'PASS' };
  if (pct >= 60) return { grade: 'B+', points: 7.0, passStatus: 'PASS' };
  if (pct >= 50) return { grade: 'B', points: 6.0, passStatus: 'PASS' };
  if (pct >= 40) return { grade: 'C', points: 5.0, passStatus: 'PASS' };
  return { grade: 'F', points: 0.0, passStatus: 'FAIL' };
}

export function seedDatabaseIfEmpty(): void {
  const existingUsers = db.prepare('SELECT COUNT(*) as count FROM Users').get() as { count: number };
  if (existingUsers.count > 0) {
    return;
  }

  const rng = createRng(20261215);
  const adminHash = bcrypt.hashSync('admin123', 10);
  const teacherHash = bcrypt.hashSync('teacher123', 10);
  const studentHash = bcrypt.hashSync('student123', 10);

  const runSeed = db.transaction(() => {
    // 1. System Settings
    const insertSetting = db.prepare(
      'INSERT INTO System_Settings (setting_key, setting_value, description) VALUES (?, ?, ?)'
    );
    insertSetting.run('attendance_good_threshold', '85', 'Minimum attendance % considered Good');
    insertSetting.run('attendance_warning_threshold', '75', 'Minimum attendance % before Critical alert');
    insertSetting.run('weightage_internal', '30', 'Internal examination weightage (%)');
    insertSetting.run('weightage_external', '60', 'External examination weightage (%)');
    insertSetting.run('weightage_assignment', '10', 'Assignment evaluation weightage (%)');
    insertSetting.run('pass_percentage_threshold', '40', 'Minimum total percentage to pass a subject');

    // 2. Departments
    const insertDept = db.prepare(
      'INSERT INTO Departments (code, name, head_of_department) VALUES (?, ?, ?)'
    );
    const deptIds: Record<string, number> = {};
    const departments = [
      ['CSE', 'Computer Science & Engineering', 'Dr. Arvind Kulkarni'],
      ['IT', 'Information Technology', 'Dr. Meera Subramanian'],
      ['ECE', 'Electronics & Communication', 'Dr. Rajeshwar Nair'],
      ['ME', 'Mechanical Engineering', 'Dr. Vikramaditya Rao'],
    ];
    for (const [code, name, hod] of departments) {
      const info = insertDept.run(code, name, hod);
      deptIds[code] = Number(info.lastInsertRowid);
    }

    // 3. Semesters
    const insertSem = db.prepare(
      'INSERT INTO Semesters (semester_number, academic_year, label, is_current) VALUES (?, ?, ?, ?)'
    );
    const semIds: Record<number, number> = {};
    const semesters = [
      [1, '2024-25', 'Semester 1 (2024-25)', 0],
      [2, '2024-25', 'Semester 2 (2024-25)', 0],
      [3, '2025-26', 'Semester 3 (2025-26)', 1],
      [4, '2025-26', 'Semester 4 (2025-26)', 1],
      [5, '2025-26', 'Semester 5 (2025-26)', 1],
      [6, '2025-26', 'Semester 6 (2025-26)', 1],
    ] as const;
    for (const [num, year, label, isCurrent] of semesters) {
      const info = insertSem.run(num, year, label, isCurrent);
      semIds[num] = Number(info.lastInsertRowid);
    }

    // 4. Users (Admin + Teachers)
    const insertUser = db.prepare(
      'INSERT INTO Users (email, password_hash, full_name, role) VALUES (?, ?, ?, ?)'
    );
    const adminUserId = Number(
      insertUser.run('admin@edupulse.edu', adminHash, 'Dr. Eleanor Vance (Admin)', 'ADMIN').lastInsertRowid
    );

    const insertTeacher = db.prepare(
      'INSERT INTO Teachers (user_id, employee_code, full_name, email, department_id, designation) VALUES (?, ?, ?, ?, ?, ?)'
    );

    const teacherData = [
      ['teacher@edupulse.edu', 'Prof. Siddharth Verma', 'FAC-101', 'CSE', 'Associate Professor'],
      ['ananya.iyer@edupulse.edu', 'Dr. Ananya Iyer', 'FAC-102', 'CSE', 'Professor'],
      ['rohit.menon@edupulse.edu', 'Prof. Rohit Menon', 'FAC-103', 'IT', 'Assistant Professor'],
      ['kavita.deshmukh@edupulse.edu', 'Dr. Kavita Deshmukh', 'FAC-104', 'ECE', 'Associate Professor'],
      ['suresh.bhat@edupulse.edu', 'Prof. Suresh Bhat', 'FAC-105', 'ME', 'Professor'],
      ['priya.kapoor@edupulse.edu', 'Prof. Priya Kapoor', 'FAC-106', 'IT', 'Assistant Professor'],
    ];

    const teacherIds: number[] = [];
    for (const [email, name, empCode, deptCode, desig] of teacherData) {
      const uId = Number(insertUser.run(email, teacherHash, name, 'TEACHER').lastInsertRowid);
      const tId = Number(
        insertTeacher.run(uId, empCode, name, email, deptIds[deptCode], desig).lastInsertRowid
      );
      teacherIds.push(tId);
    }

    // 5. Subjects
    const insertSubject = db.prepare(
      'INSERT INTO Subjects (code, name, department_id, semester_number, credits, teacher_id, max_internal, max_external, max_assignment) VALUES (?, ?, ?, ?, ?, ?, 30, 60, 10)'
    );

    interface SubjectDef {
      id: number;
      code: string;
      name: string;
      deptCode: string;
      semester: number;
      difficultyOffset: number; // negative = harder subject
    }

    const subjectTemplates: Array<[string, string, string, number, number, number]> = [
      // CSE
      ['CS101', 'Python Programming', 'CSE', 1, 0, 4],
      ['CS102', 'Engineering Mathematics I', 'CSE', 1, 1, -4],
      ['CS201', 'C++ & Object-Oriented Design', 'CSE', 2, 0, 2],
      ['CS202', 'Discrete Mathematics', 'CSE', 2, 1, -3],
      ['CS301', 'Data Structures & Algorithms', 'CSE', 3, 0, -9],
      ['CS302', 'Database Management Systems', 'CSE', 3, 1, 1],
      ['CS303', 'Operating Systems', 'CSE', 3, 0, -6],
      ['CS304', 'Computer Organization', 'CSE', 3, 1, -2],
      ['CS401', 'Computer Networks', 'CSE', 4, 0, 0],
      ['CS501', 'Machine Learning Foundations', 'CSE', 5, 1, -3],
      // IT
      ['IT101', 'Web Technologies', 'IT', 1, 2, 5],
      ['IT201', 'Java & Enterprise Systems', 'IT', 2, 5, 1],
      ['IT301', 'Data Structures & Algorithms', 'IT', 3, 2, -8],
      ['IT302', 'Cloud & Distributed Systems', 'IT', 3, 5, 2],
      ['IT401', 'Information Security', 'IT', 4, 2, -2],
      // ECE
      ['EC101', 'Circuit Analysis', 'ECE', 1, 3, -3],
      ['EC201', 'Digital Logic Design', 'ECE', 2, 3, 2],
      ['EC301', 'Signals & Systems', 'ECE', 3, 3, -10],
      ['EC302', 'Microprocessors & Interfacing', 'ECE', 3, 3, -1],
      ['EC401', 'VLSI Design', 'ECE', 4, 3, -4],
      // ME
      ['ME101', 'Engineering Mechanics', 'ME', 1, 4, -2],
      ['ME201', 'Fluid Mechanics', 'ME', 2, 4, -5],
      ['ME301', 'Thermodynamics', 'ME', 3, 4, -8],
      ['ME302', 'Machine Design', 'ME', 3, 4, 1],
      ['ME401', 'CAD/CAM & Manufacturing', 'ME', 4, 4, 4],
    ];

    const allSubjects: SubjectDef[] = [];
    for (const [code, name, deptCode, sem, teacherIdx, diffOffset] of subjectTemplates) {
      const sId = Number(
        insertSubject.run(code, name, deptIds[deptCode], sem, 4, teacherIds[teacherIdx]).lastInsertRowid
      );
      allSubjects.push({ id: sId, code, name, deptCode, semester: sem, difficultyOffset: diffOffset });
    }

    // 6. Generate 120 Fictional Students with varied profiles
    const firstNames = [
      'Aarav', 'Vivaan', 'Aditya', 'Vihaan', 'Arjun', 'Sai', 'Reyansh', 'Ayaan', 'Krishna', 'Ishaan',
      'Ananya', 'Diya', 'Saanvi', 'Aadhya', 'Kiara', 'Pari', 'Myra', 'Riya', 'Navya', 'Ira',
      'Kabir', 'Rohan', 'Karan', 'Nikhil', 'Pranav', 'Siddharth', 'Tanvi', 'Meera', 'Sneha', 'Pooja',
      'Dev', 'Yash', 'Manav', 'Harsh', 'Varun', 'Nisha', 'Shreya', 'Aditi', 'Kavya', 'Tara'
    ];
    const lastNames = [
      'Sharma', 'Patel', 'Verma', 'Nair', 'Kulkarni', 'Iyer', 'Gupta', 'Reddy', 'Mehta', 'Joshi',
      'Singh', 'Deshmukh', 'Bhat', 'Kapoor', 'Malhotra', 'Chopra', 'Rao', 'Menon', 'Das', 'Bose'
    ];

    type ProfileArchetype = 'EXCELLENT' | 'AVERAGE' | 'DECLINING' | 'LOW_ATTENDANCE' | 'IMPROVING';

    const insertStudent = db.prepare(
      'INSERT INTO Students (user_id, student_code, full_name, email, department_id, current_semester, academic_year, batch_year, is_demo_data) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)'
    );
    const insertEnrollment = db.prepare(
      'INSERT INTO Enrollments (student_id, subject_id, semester_id, academic_year, status) VALUES (?, ?, ?, ?, ?)'
    );
    const insertMarks = db.prepare(
      'INSERT INTO Marks (enrollment_id, internal_marks, external_marks, assignment_marks, total_marks, percentage, grade, grade_points, pass_status, teacher_feedback) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    const insertAttendance = db.prepare(
      'INSERT INTO Attendance (enrollment_id, session_date, status) VALUES (?, ?, ?)'
    );
    const insertAssignment = db.prepare(
      'INSERT INTO Assignments (subject_id, student_id, title, due_date, max_score, obtained_score, submitted_status) VALUES (?, ?, ?, ?, 10, ?, ?)'
    );
    const insertNotif = db.prepare(
      'INSERT INTO Notifications (user_id, title, message, notification_type, is_read) VALUES (?, ?, ?, ?, ?)'
    );

    const deptCodes = ['CSE', 'IT', 'ECE', 'ME'];
    // Generate 30 class dates over Oct - Dec 2026
    const sessionDates: string[] = [];
    for (let m = 10; m <= 12; m++) {
      for (let d = 1; d <= 26; d += 2) {
        if (m === 12 && d > 14) break;
        sessionDates.push(`2026-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
      }
    }

    const csvSampleRows: string[] = [
      'student_code,full_name,email,department_code,semester,subject_code,internal_marks,external_marks,assignment_marks,attendance_percentage'
    ];

    let primaryDemoStudentId = 0;
    let primaryDemoUserId = 0;

    for (let i = 0; i < 120; i++) {
      const isPrimaryDemo = i === 0;
      const fn = isPrimaryDemo ? 'Aarav' : firstNames[i % firstNames.length];
      const ln = isPrimaryDemo ? 'Sharma' : lastNames[Math.floor(i / 6) % lastNames.length];
      const fullName = `${fn} ${ln}`;
      const deptCode = isPrimaryDemo ? 'CSE' : deptCodes[i % deptCodes.length];
      const studentCode = `EP2026-${deptCode}-${String(101 + i).padStart(3, '0')}`;
      const email = isPrimaryDemo
        ? 'student@edupulse.edu'
        : `${fn.toLowerCase()}.${ln.toLowerCase()}.${101 + i}@edupulse.edu`;

      // Most students in Sem 3 or Sem 4 so we have rich multi-semester history (Sem 1 -> 2 -> 3)
      const currentSem = isPrimaryDemo ? 3 : (i % 5 === 0 ? 4 : 3);
      const archetypePool: ProfileArchetype[] = [
        'EXCELLENT',
        'AVERAGE',
        'AVERAGE',
        'DECLINING',
        'LOW_ATTENDANCE',
        'IMPROVING',
      ];
      // Give primary demo student an interesting 'IMPROVING' / 'MEDIUM' nuance or slight attendance alert in OS
      const archetype: ProfileArchetype = isPrimaryDemo ? 'IMPROVING' : archetypePool[i % archetypePool.length];

      const userId = Number(insertUser.run(email, studentHash, fullName, 'STUDENT').lastInsertRowid);
      const studentId = Number(
        insertStudent.run(userId, studentCode, fullName, email, deptIds[deptCode], currentSem, '2025-26', 2024).lastInsertRowid
      );

      if (isPrimaryDemo) {
        primaryDemoStudentId = studentId;
        primaryDemoUserId = userId;
      }

      // Enroll student in Semesters 1..currentSem for their department
      const deptSubjects = allSubjects.filter((s) => s.deptCode === deptCode && s.semester <= currentSem);

      // Base ability score per archetype
      let baseScore = 72;
      let baseAttendance = 0.85;
      if (archetype === 'EXCELLENT') {
        baseScore = 86 + rng() * 8;
        baseAttendance = 0.91 + rng() * 0.07;
      } else if (archetype === 'AVERAGE') {
        baseScore = 66 + rng() * 11;
        baseAttendance = 0.81 + rng() * 0.09;
      } else if (archetype === 'DECLINING') {
        baseScore = 76 + rng() * 6; // starts good in sem 1, drops in sem 3
        baseAttendance = 0.67 + rng() * 0.08;
      } else if (archetype === 'LOW_ATTENDANCE') {
        baseScore = 54 + rng() * 12;
        baseAttendance = 0.56 + rng() * 0.14;
      } else if (archetype === 'IMPROVING') {
        baseScore = 64 + rng() * 6; // starts ~65, improves to ~79+
        baseAttendance = 0.83 + rng() * 0.08;
      }

      for (const subj of deptSubjects) {
        const semId = semIds[subj.semester];
        const status = subj.semester < currentSem ? 'COMPLETED' : 'ACTIVE';
        const acadYear = subj.semester <= 2 ? '2024-25' : '2025-26';
        const enrollmentId = Number(insertEnrollment.run(studentId, subj.id, semId, acadYear, status).lastInsertRowid);

        // Calculate semester trajectory modifier
        let semModifier = 0;
        if (archetype === 'DECLINING') {
          semModifier = (1 - subj.semester) * 11; // Sem1: 0, Sem2: -11, Sem3: -22
        } else if (archetype === 'IMPROVING') {
          semModifier = (subj.semester - 1) * 7.5; // Sem1: 0, Sem2: +7.5, Sem3: +15
        } else if (archetype === 'LOW_ATTENDANCE') {
          semModifier = subj.semester === currentSem ? -6 : 0;
        }

        // Special realistic nuance for demo student Aarav Sharma: lower Operating Systems attendance & Data Structures needs boost
        let subjScore = baseScore + semModifier + subj.difficultyOffset + (rng() * 10 - 5);
        subjScore = Math.max(24, Math.min(98, subjScore));

        if (isPrimaryDemo && subj.code === 'CS301') subjScore = 68;
        if (isPrimaryDemo && subj.code === 'CS303') subjScore = 64;
        if (isPrimaryDemo && subj.code === 'CS302') subjScore = 88;
        if (isPrimaryDemo && subj.code === 'CS304') subjScore = 82;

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

        insertMarks.run(
          enrollmentId,
          internalMarks,
          externalMarks,
          assignmentMarks,
          totalMarks,
          percentage,
          grade,
          points,
          passStatus,
          feedback
        );

        // Record daily attendance for active current semester enrollments
        if (subj.semester === currentSem) {
          let attProb = baseAttendance;
          if (isPrimaryDemo && subj.code === 'CS303') {
            attProb = 0.71; // Below 75% threshold in Operating Systems for authentic demo alert!
          } else if (isPrimaryDemo && subj.code === 'CS301') {
            attProb = 0.80;
          } else if (isPrimaryDemo) {
            attProb = 0.90;
          }

          let presentCount = 0;
          for (let dIdx = 0; dIdx < sessionDates.length; dIdx++) {
            const r = rng();
            const attStatus = r < attProb ? 'PRESENT' : r < attProb + 0.04 ? 'LATE' : 'ABSENT';
            if (attStatus !== 'ABSENT') presentCount++;
            insertAttendance.run(enrollmentId, sessionDates[dIdx], attStatus);
          }

          // Two assignments per current subject
          const attRatio = presentCount / sessionDates.length;
          const a1Score = Number(Math.min(10, Math.max(2, assignmentMarks + (rng() - 0.5))).toFixed(1));
          const a2Score = Number(Math.min(10, Math.max(2, assignmentMarks + (rng() - 0.5))).toFixed(1));
          insertAssignment.run(
            subj.id,
            studentId,
            `${subj.name} — Lab & Problem Set 1`,
            '2026-11-18',
            a1Score,
            a1Score >= 4 ? 'GRADED' : 'LATE'
          );
          insertAssignment.run(
            subj.id,
            studentId,
            `${subj.name} — Unit Assessment 2`,
            '2026-12-22',
            archetype === 'LOW_ATTENDANCE' ? 0 : a2Score,
            archetype === 'LOW_ATTENDANCE' ? 'PENDING' : 'SUBMITTED'
          );

          if (i < 15) {
            csvSampleRows.push(
              `${studentCode},"${fullName}",${email},${deptCode},${currentSem},${subj.code},${internalMarks},${externalMarks},${assignmentMarks},${Math.round(attRatio * 100)}`
            );
          }
        }
      }

      // Seed realistic notifications for demo student
      if (isPrimaryDemo) {
        insertNotif.run(
          userId,
          'Attendance Alert: Operating Systems',
          'Your attendance in CS303 (Operating Systems) is 71%, below the 75% institutional threshold. Attend upcoming classes to avoid exam debarment.',
          'ATTENDANCE',
          0
        );
        insertNotif.run(
          userId,
          'Academic Progress Highlight',
          'Your overall average improved by +14.2 percentage points from Semester 1 to Semester 3. Keep up the momentum!',
          'IMPROVEMENT',
          0
        );
        insertNotif.run(
          userId,
          'Upcoming Assignment Due',
          'Database Management Systems — Unit Assessment 2 is due on Dec 22, 2026.',
          'ASSIGNMENT',
          0
        );
      }
    }

    // Admin & Teacher notifications
    insertNotif.run(
      adminUserId,
      'ML Risk Engine Ready',
      'Academic risk models (Logistic Regression, Decision Tree, Random Forest) evaluated 120 student records.',
      'RISK',
      0
    );
    insertNotif.run(
      adminUserId,
      'Low Attendance Cohort Detected',
      '22 students across CSE, ECE, and ME currently have attendance below the 75% critical threshold.',
      'ATTENDANCE',
      0
    );

    // Sample Study Plan for Demo Student
    if (primaryDemoStudentId > 0) {
      db.prepare(
        `INSERT INTO Study_Plans (student_id, title, plan_type, daily_hours, exam_date, goal, schedule_json)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(
        primaryDemoStudentId,
        'Semester 3 End-Term Recovery & Mastery Plan',
        'WEEKLY',
        3.5,
        '2027-01-12',
        'Boost Operating Systems & Data Structures above 80% while maintaining DBMS mastery.',
        JSON.stringify([
          { day: 'Monday', subject: 'Operating Systems (CS303)', focus: 'Process Scheduling & Deadlocks', durationHours: 2.0, completed: true },
          { day: 'Tuesday', subject: 'Data Structures & Algorithms (CS301)', focus: 'Trees, Graphs & Shortest Path', durationHours: 2.0, completed: false },
          { day: 'Wednesday', subject: 'Operating Systems (CS303)', focus: 'Virtual Memory & Page Replacement', durationHours: 1.5, completed: false },
          { day: 'Thursday', subject: 'Computer Organization (CS304)', focus: 'Pipelining & Cache Mapping', durationHours: 1.5, completed: false },
          { day: 'Friday', subject: 'Data Structures & Algorithms (CS301)', focus: 'Dynamic Programming Practice', durationHours: 2.0, completed: false },
          { day: 'Saturday', subject: 'Database Management Systems (CS302)', focus: 'Normalization & B+ Trees Mock Test', durationHours: 2.5, completed: false },
          { day: 'Sunday', subject: 'Mixed Revision', focus: 'Weekly Past Paper Timed Simulation', durationHours: 2.0, completed: false },
        ])
      );

      // Welcome conversation for EduBuddy
      const convId = Number(
        db.prepare('INSERT INTO Chat_Conversations (user_id, title) VALUES (?, ?)').run(
          primaryDemoUserId,
          'Semester 3 Academic Check-In'
        ).lastInsertRowid
      );
      db.prepare('INSERT INTO Chat_Messages (conversation_id, sender, content) VALUES (?, ?, ?)').run(
        convId,
        'ASSISTANT',
        'Hello Aarav! I am EduBuddy, your personal academic assistant. Based on your verified Semester 3 records, your overall trend is improving (+14.2 points since Semester 1), and you are excelling in Database Management Systems (88%). However, Operating Systems attendance is currently near 71% and Data Structures is at 68%. Ask me for a tailored revision strategy, attendance recovery plan, or practice questions anytime!'
      );
    }

    // Write sample import CSV
    const sampleCsvPath = path.resolve(process.cwd(), 'database', 'sample_students_import.csv');
    fs.writeFileSync(sampleCsvPath, csvSampleRows.join('\n'), 'utf-8');
  });

  runSeed();
}
