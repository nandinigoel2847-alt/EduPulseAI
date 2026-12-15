import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { db } from '../db/connection.js';

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getJwtSecret(): string {
  return process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 16
    ? process.env.JWT_SECRET
    : EPHEMERAL_SECRET;
}

export type UserRole = 'STUDENT' | 'TEACHER' | 'ADMIN';

export interface AuthUser {
  userId: number;
  email: string;
  fullName: string;
  role: UserRole;
  studentId?: number;
  teacherId?: number;
  departmentId?: number;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function signToken(payload: AuthUser): string {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: '12h' });
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = authHeader.slice(7).trim();
  try {
    const decoded = jwt.verify(token, getJwtSecret()) as AuthUser;
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({ error: 'Access denied for your current account role.' });
      return;
    }
    next();
  };
}

export function assertStudentAccess(req: Request, res: Response, targetStudentId: number): boolean {
  const user = req.user;
  if (!user) {
    res.status(401).json({ error: 'Authentication required.' });
    return false;
  }
  if (user.role === 'ADMIN') return true;
  if (user.role === 'STUDENT') {
    if (user.studentId !== targetStudentId) {
      res.status(403).json({ error: 'Privacy protection: students can only access their own academic records.' });
      return false;
    }
    return true;
  }
  if (user.role === 'TEACHER') {
    const student = db.prepare('SELECT department_id FROM Students WHERE id = ?').get(targetStudentId) as
      | { department_id: number }
      | undefined;
    if (!student) {
      res.status(404).json({ error: 'Student not found.' });
      return false;
    }
    // Teachers can access students in their department or enrolled in subjects they teach
    const teaches = db
      .prepare(
        `SELECT 1 FROM Enrollments e
         JOIN Subjects s ON e.subject_id = s.id
         WHERE e.student_id = ? AND s.teacher_id = ? LIMIT 1`
      )
      .get(targetStudentId, user.teacherId ?? -1);
    if (student.department_id !== user.departmentId && !teaches) {
      res.status(403).json({ error: 'Teachers can only access students in their assigned department or courses.' });
      return false;
    }
    return true;
  }
  return false;
}
