import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { db } from '../db/connection.js';
import { AuthUser, requireAuth, signToken, UserRole } from '../middleware/auth.js';

const router = Router();

function buildAuthPayload(userRow: {
  id: number;
  email: string;
  full_name: string;
  role: UserRole;
}): AuthUser {
  const payload: AuthUser = {
    userId: userRow.id,
    email: userRow.email,
    fullName: userRow.full_name,
    role: userRow.role,
  };

  if (userRow.role === 'STUDENT') {
    const st = db
      .prepare('SELECT id, department_id FROM Students WHERE user_id = ?')
      .get(userRow.id) as { id: number; department_id: number } | undefined;
    if (st) {
      payload.studentId = st.id;
      payload.departmentId = st.department_id;
    }
  } else if (userRow.role === 'TEACHER') {
    const t = db
      .prepare('SELECT id, department_id FROM Teachers WHERE user_id = ?')
      .get(userRow.id) as { id: number; department_id: number } | undefined;
    if (t) {
      payload.teacherId = t.id;
      payload.departmentId = t.department_id;
    }
  }

  return payload;
}

router.post('/login', (req, res) => {
  const { email, password } = req.body as { email?: string; password?: string };
  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const user = db
    .prepare('SELECT id, email, password_hash, full_name, role, is_active FROM Users WHERE LOWER(email) = LOWER(?)')
    .get(email.trim()) as
    | {
        id: number;
        email: string;
        password_hash: string;
        full_name: string;
        role: UserRole;
        is_active: number;
      }
    | undefined;

  if (!user || !user.is_active || !bcrypt.compareSync(password, user.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const authUser = buildAuthPayload(user);
  const token = signToken(authUser);
  res.json({ token, user: authUser });
});

router.post('/register', (req, res) => {
  const { email, password, fullName, role, departmentCode } = req.body as {
    email?: string;
    password?: string;
    fullName?: string;
    role?: UserRole;
    departmentCode?: string;
  };

  if (!email || !password || !fullName) {
    res.status(400).json({ error: 'Full name, email, and password are required.' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    return;
  }

  const safeRole: UserRole = role === 'TEACHER' ? 'TEACHER' : 'STUDENT';
  const existing = db.prepare('SELECT id FROM Users WHERE LOWER(email) = LOWER(?)').get(email.trim());
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const dept = db
    .prepare('SELECT id, code FROM Departments WHERE code = ?')
    .get(departmentCode || 'CSE') as { id: number; code: string } | undefined;
  const deptId = dept?.id ?? 1;
  const deptCode = dept?.code ?? 'CSE';

  const passwordHash = bcrypt.hashSync(password, 10);

  const createdUser = db.transaction(() => {
    const uRes = db
      .prepare('INSERT INTO Users (email, password_hash, full_name, role) VALUES (?, ?, ?, ?)')
      .run(email.trim().toLowerCase(), passwordHash, fullName.trim(), safeRole);
    const userId = Number(uRes.lastInsertRowid);

    if (safeRole === 'STUDENT') {
      const code = `EP2026-${deptCode}-${Math.floor(500 + Math.random() * 499)}`;
      const stRes = db
        .prepare(
          'INSERT INTO Students (user_id, student_code, full_name, email, department_id, current_semester, academic_year, batch_year, is_demo_data) VALUES (?, ?, ?, ?, ?, 3, ?, 2024, 0)'
        )
        .run(userId, code, fullName.trim(), email.trim().toLowerCase(), deptId, '2025-26');
      const studentId = Number(stRes.lastInsertRowid);

      // Auto-enroll in current semester subjects of department
      const semRow = db.prepare('SELECT id FROM Semesters WHERE semester_number = 3 LIMIT 1').get() as
        | { id: number }
        | undefined;
      const subjects = db
        .prepare('SELECT id FROM Subjects WHERE department_id = ? AND semester_number = 3')
        .all(deptId) as Array<{ id: number }>;

      if (semRow) {
        for (const s of subjects) {
          const enRes = db
            .prepare(
              'INSERT INTO Enrollments (student_id, subject_id, semester_id, academic_year, status) VALUES (?, ?, ?, ?, ?)'
            )
            .run(studentId, s.id, semRow.id, '2025-26', 'ACTIVE');
          db.prepare(
            'INSERT INTO Marks (enrollment_id, internal_marks, external_marks, assignment_marks, total_marks, percentage, grade, grade_points, pass_status) VALUES (?, 20, 40, 7, 67, 67, ?, 7.0, ?)'
          ).run(Number(enRes.lastInsertRowid), 'B+', 'PASS');
        }
      }
    } else if (safeRole === 'TEACHER') {
      const empCode = `FAC-${Math.floor(200 + Math.random() * 799)}`;
      db.prepare(
        'INSERT INTO Teachers (user_id, employee_code, full_name, email, department_id, designation) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(userId, empCode, fullName.trim(), email.trim().toLowerCase(), deptId, 'Assistant Professor');
    }

    return {
      id: userId,
      email: email.trim().toLowerCase(),
      full_name: fullName.trim(),
      role: safeRole,
    };
  })();

  const authUser = buildAuthPayload(createdUser);
  const token = signToken(authUser);
  res.status(201).json({ token, user: authUser });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

router.put('/password', requireAuth, (req, res) => {
  const { currentPassword, newPassword } = req.body as {
    currentPassword?: string;
    newPassword?: string;
  };
  if (!currentPassword || !newPassword || newPassword.length < 6) {
    res.status(400).json({ error: 'Current password and a new password (min 6 chars) are required.' });
    return;
  }

  const user = db.prepare('SELECT password_hash FROM Users WHERE id = ?').get(req.user!.userId) as
    | { password_hash: string }
    | undefined;
  if (!user || !bcrypt.compareSync(currentPassword, user.password_hash)) {
    res.status(400).json({ error: 'Current password is incorrect.' });
    return;
  }

  const nextHash = bcrypt.hashSync(newPassword, 10);
  db.prepare('UPDATE Users SET password_hash = ? WHERE id = ?').run(nextHash, req.user!.userId);
  res.json({ message: 'Password updated successfully.' });
});

export default router;
