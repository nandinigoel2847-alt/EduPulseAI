-- EduPulse AI Relational Database Schema (SQLite / Oracle-Compatible Normalized Design)
-- Covers all 18 core entities + System_Settings for configurable thresholds & weightages

PRAGMA foreign_keys = ON;

-- 1. Users
CREATE TABLE IF NOT EXISTS Users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('STUDENT', 'TEACHER', 'ADMIN')),
  avatar_url TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 4. Departments
CREATE TABLE IF NOT EXISTS Departments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL UNIQUE,
  head_of_department TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 6. Semesters
CREATE TABLE IF NOT EXISTS Semesters (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  semester_number INTEGER NOT NULL,
  academic_year TEXT NOT NULL,
  label TEXT NOT NULL,
  is_current INTEGER NOT NULL DEFAULT 0,
  UNIQUE(semester_number, academic_year)
);

-- 2. Students
CREATE TABLE IF NOT EXISTS Students (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER UNIQUE REFERENCES Users(id) ON DELETE CASCADE,
  student_code TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  department_id INTEGER NOT NULL REFERENCES Departments(id) ON DELETE RESTRICT,
  current_semester INTEGER NOT NULL DEFAULT 1,
  academic_year TEXT NOT NULL DEFAULT '2025-26',
  batch_year INTEGER NOT NULL DEFAULT 2023,
  is_demo_data INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 3. Teachers
CREATE TABLE IF NOT EXISTS Teachers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER UNIQUE REFERENCES Users(id) ON DELETE CASCADE,
  employee_code TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  department_id INTEGER NOT NULL REFERENCES Departments(id) ON DELETE RESTRICT,
  designation TEXT NOT NULL DEFAULT 'Assistant Professor',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 5. Subjects
CREATE TABLE IF NOT EXISTS Subjects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  department_id INTEGER NOT NULL REFERENCES Departments(id) ON DELETE RESTRICT,
  semester_number INTEGER NOT NULL,
  credits INTEGER NOT NULL DEFAULT 4,
  teacher_id INTEGER REFERENCES Teachers(id) ON DELETE SET NULL,
  max_internal INTEGER NOT NULL DEFAULT 30,
  max_external INTEGER NOT NULL DEFAULT 60,
  max_assignment INTEGER NOT NULL DEFAULT 10
);

-- 7. Enrollments
CREATE TABLE IF NOT EXISTS Enrollments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES Students(id) ON DELETE CASCADE,
  subject_id INTEGER NOT NULL REFERENCES Subjects(id) ON DELETE CASCADE,
  semester_id INTEGER NOT NULL REFERENCES Semesters(id) ON DELETE CASCADE,
  academic_year TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'COMPLETED', 'DROPPED')),
  UNIQUE(student_id, subject_id, semester_id)
);

-- 8. Marks
CREATE TABLE IF NOT EXISTS Marks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  enrollment_id INTEGER NOT NULL UNIQUE REFERENCES Enrollments(id) ON DELETE CASCADE,
  internal_marks REAL NOT NULL DEFAULT 0,
  external_marks REAL NOT NULL DEFAULT 0,
  assignment_marks REAL NOT NULL DEFAULT 0,
  total_marks REAL NOT NULL DEFAULT 0,
  percentage REAL NOT NULL DEFAULT 0,
  grade TEXT NOT NULL DEFAULT 'F',
  grade_points REAL NOT NULL DEFAULT 0,
  pass_status TEXT NOT NULL DEFAULT 'FAIL' CHECK (pass_status IN ('PASS', 'FAIL')),
  teacher_feedback TEXT,
  recorded_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 9. Attendance
CREATE TABLE IF NOT EXISTS Attendance (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  enrollment_id INTEGER NOT NULL REFERENCES Enrollments(id) ON DELETE CASCADE,
  session_date TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('PRESENT', 'ABSENT', 'LATE')),
  remarks TEXT,
  UNIQUE(enrollment_id, session_date)
);

-- 10. Assignments
CREATE TABLE IF NOT EXISTS Assignments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  subject_id INTEGER NOT NULL REFERENCES Subjects(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES Students(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  due_date TEXT NOT NULL,
  max_score REAL NOT NULL DEFAULT 10,
  obtained_score REAL NOT NULL DEFAULT 0,
  submitted_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (submitted_status IN ('SUBMITTED', 'LATE', 'PENDING', 'GRADED'))
);

-- 11. Risk_Predictions
CREATE TABLE IF NOT EXISTS Risk_Predictions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES Students(id) ON DELETE CASCADE,
  model_name TEXT NOT NULL,
  risk_level TEXT NOT NULL CHECK (risk_level IN ('LOW', 'MEDIUM', 'HIGH')),
  probability_low REAL NOT NULL DEFAULT 0,
  probability_medium REAL NOT NULL DEFAULT 0,
  probability_high REAL NOT NULL DEFAULT 0,
  contributing_factors TEXT NOT NULL, -- JSON array of explanation strings
  is_demo_estimate INTEGER NOT NULL DEFAULT 1,
  predicted_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 12. Recommendations
CREATE TABLE IF NOT EXISTS Recommendations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES Students(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  problem_identified TEXT NOT NULL,
  suggested_solution TEXT NOT NULL,
  priority TEXT NOT NULL CHECK (priority IN ('HIGH', 'MEDIUM', 'LOW')),
  expected_improvement_area TEXT NOT NULL,
  is_completed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 13. Notifications
CREATE TABLE IF NOT EXISTS Notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES Users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  notification_type TEXT NOT NULL CHECK (notification_type IN ('ATTENDANCE', 'PERFORMANCE', 'ASSIGNMENT', 'RISK', 'IMPROVEMENT', 'REPORT', 'SYSTEM')),
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 14. Study_Plans
CREATE TABLE IF NOT EXISTS Study_Plans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES Students(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  plan_type TEXT NOT NULL CHECK (plan_type IN ('DAILY', 'WEEKLY', 'REVISION', 'EXAM_PREP')),
  daily_hours REAL NOT NULL DEFAULT 3,
  exam_date TEXT,
  goal TEXT,
  schedule_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 15. Chat_Conversations
CREATE TABLE IF NOT EXISTS Chat_Conversations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES Users(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'New EduBuddy Session',
  last_interaction_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 16. Chat_Messages
CREATE TABLE IF NOT EXISTS Chat_Messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_id INTEGER NOT NULL REFERENCES Chat_Conversations(id) ON DELETE CASCADE,
  sender TEXT NOT NULL CHECK (sender IN ('USER', 'ASSISTANT')),
  content TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 17. Quiz_Questions
CREATE TABLE IF NOT EXISTS Quiz_Questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  subject_id INTEGER REFERENCES Subjects(id) ON DELETE SET NULL,
  subject_name TEXT NOT NULL,
  topic TEXT NOT NULL,
  difficulty TEXT NOT NULL CHECK (difficulty IN ('EASY', 'MEDIUM', 'HARD')),
  question_type TEXT NOT NULL CHECK (question_type IN ('MCQ', 'TRUE_FALSE', 'SHORT_ANSWER')),
  question_text TEXT NOT NULL,
  options_json TEXT, -- JSON array for MCQ/True-False
  correct_answer TEXT NOT NULL,
  explanation TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 18. Quiz_Attempts
CREATE TABLE IF NOT EXISTS Quiz_Attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES Students(id) ON DELETE CASCADE,
  subject_name TEXT NOT NULL,
  topic TEXT NOT NULL,
  difficulty TEXT NOT NULL,
  total_questions INTEGER NOT NULL,
  correct_count INTEGER NOT NULL,
  score_percentage REAL NOT NULL,
  details_json TEXT NOT NULL,
  attempted_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Configurable Institutional Settings
CREATE TABLE IF NOT EXISTS System_Settings (
  setting_key TEXT PRIMARY KEY,
  setting_value TEXT NOT NULL,
  description TEXT
);

-- Indexes for query speed
CREATE INDEX IF NOT EXISTS idx_students_dept ON Students(department_id);
CREATE INDEX IF NOT EXISTS idx_students_sem ON Students(current_semester);
CREATE INDEX IF NOT EXISTS idx_enrollments_student ON Enrollments(student_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_subject ON Enrollments(subject_id);
CREATE INDEX IF NOT EXISTS idx_marks_enrollment ON Marks(enrollment_id);
CREATE INDEX IF NOT EXISTS idx_attendance_enrollment ON Attendance(enrollment_id);
CREATE INDEX IF NOT EXISTS idx_attendance_date ON Attendance(session_date);
CREATE INDEX IF NOT EXISTS idx_assignments_student ON Assignments(student_id);
CREATE INDEX IF NOT EXISTS idx_risk_student ON Risk_Predictions(student_id);
CREATE INDEX IF NOT EXISTS idx_rec_student ON Recommendations(student_id);
CREATE INDEX IF NOT EXISTS idx_notif_user ON Notifications(user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_chat_user ON Chat_Conversations(user_id);
CREATE INDEX IF NOT EXISTS idx_chat_msg_conv ON Chat_Messages(conversation_id);
