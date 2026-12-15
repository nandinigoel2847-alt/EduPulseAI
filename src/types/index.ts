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

export type PageRoute =
  | 'dashboard'
  | 'students'
  | 'student-profile'
  | 'performance'
  | 'attendance'
  | 'subjects'
  | 'risk-prediction'
  | 'recommendations'
  | 'progress'
  | 'leaderboard'
  | 'what-if'
  | 'edubuddy'
  | 'study-planner'
  | 'quiz-generator'
  | 'data-import'
  | 'reports'
  | 'notifications'
  | 'profile'
  | 'settings';

export interface Department {
  id: number;
  code: string;
  name: string;
  head_of_department?: string;
}

export interface SubjectItem {
  id: number;
  code: string;
  name: string;
  department_id: number;
  semester_number: number;
}

export interface FilterOptions {
  departments: Department[];
  semesters: number[];
  academicYears: string[];
  subjects: SubjectItem[];
  students: Array<{ id: number; student_code: string; full_name: string; department_id: number }>;
}

export interface StudentListItem {
  id: number;
  student_code: string;
  full_name: string;
  email: string;
  current_semester: number;
  academic_year: string;
  department_id: number;
  department_code: string;
  department_name: string;
  avg_percentage: number | null;
  attendance_pct: number | null;
  risk_level: 'LOW' | 'MEDIUM' | 'HIGH' | null;
}
