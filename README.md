# EduPulse AI — Smart Student Performance & Academic Intelligence System

EduPulse AI is a full-stack academic analytics, machine learning risk prediction, and AI-powered student support platform designed for students, faculty, and institutional administrators.

It answers three core questions for every learner:
1. **Where is the student right now?** — Through real-time marks, attendance monitoring, class rank, and multi-semester analytics.
2. **What problems might the student face?** — Through validated ML academic risk prediction (Logistic Regression, Decision Tree, Random Forest) and subject difficulty analysis.
3. **What can the student do to improve?** — Through personalized recommendations, the What-If Performance Calculator, AI Study Planner, AI Quiz Generator, and EduBuddy AI Assistant.

---

## Technology Stack

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Recharts, Lucide React
- **Backend:** Node.js, Express, TypeScript (`tsx`)
- **Database:** SQLite (`better-sqlite3` with WAL mode & foreign keys) + Oracle SQL 19c+/21c migration DDL (`database/oracle_schema.sql`)
- **Machine Learning:** Custom stratified 75/25 train-test validation engine implementing Multiclass Logistic Regression, CART Decision Tree (Gini impurity), and Random Forest Ensemble
- **Generative AI:** Google Gemini API (`@google/genai` Interactions API using `gemini-4-hydrogen`)
- **Data Processing & Reports:** SheetJS (`xlsx`) for CSV/Excel import & export, PDFKit (`pdfkit`) for PDF report generation, `bcryptjs` & `jsonwebtoken` for role-based security

---

## Folder Structure

```
├── database/
│   ├── sqlite_schema.sql          # Normalized 18-table SQLite schema + indexes
│   ├── oracle_schema.sql          # Oracle SQL 19c+/21c compatible DDL migration script
│   └── sample_students_import.csv # Sample dataset for CSV/Excel bulk import testing
├── server/
│   ├── db/
│   │   ├── connection.ts          # SQLite connection & schema initializer
│   │   └── seed.ts                # Deterministic 120-student demonstration dataset generator
│   ├── middleware/
│   │   └── auth.ts                # JWT verification, RBAC, and student privacy isolation
│   ├── ml/
│   │   └── riskEngine.ts          # Stratified 75/25 Logistic Regression, Decision Tree & Random Forest
│   ├── routes/
│   │   ├── adminRoutes.ts         # Notifications, settings, admin CRUD, CSV/Excel import, reports
│   │   ├── aiRoutes.ts            # EduBuddy chat, AI Study Planner, AI Quiz Generator
│   │   ├── attendanceRoutes.ts    # Attendance logs, daily recorder, requirement calculator
│   │   ├── authRoutes.ts          # Login, registration, password update
│   │   ├── dashboardRoutes.ts     # KPIs, 8 charts, filters, leaderboard, What-If calculator
│   │   ├── mlRoutes.ts            # ML risk summary, retrain, predictions, recommendations
│   │   └── studentRoutes.ts       # Student CRUD & inline marks/feedback updates
│   └── services/
│       ├── aiService.ts           # Server-side @google/genai integration + rate limiting
│       ├── analyticsService.ts    # SQL aggregations, difficulty analysis, semester progress
│       ├── recommendationService.ts # Automated personalized intervention generator
│       └── reportService.ts       # PDF, Excel, and CSV report builder
├── src/
│   ├── components/Layout.tsx      # Responsive 256px sidebar, top bar, floating EduBuddy drawer
│   ├── context/AuthContext.tsx    # In-memory JWT session state & API client
│   ├── pages/                     # All 20 integrated application views
│   └── types/index.ts             # Shared TypeScript models
└── server.ts                      # Express + Vite server entry point (Port 3000)
```

---

## Database Schema (18 Core Tables + Settings)

1. `Users` — Authentication accounts & roles (`STUDENT`, `TEACHER`, `ADMIN`)
2. `Students` — Student profiles, codes, batch & semester metadata
3. `Teachers` — Faculty profiles & department assignments
4. `Departments` — Academic departments & heads
5. `Subjects` — Course catalog with internal/external/assignment max weights
6. `Semesters` — Semester numbers & academic years
7. `Enrollments` — Student-subject-semester mapping
8. `Marks` — Internal, external, assignment scores, percentage, grade, pass/fail, feedback
9. `Attendance` — Daily session presence logs (`PRESENT`, `ABSENT`, `LATE`)
10. `Assignments` — Coursework scores & submission statuses
11. `Risk_Predictions` — ML risk classifications, class probabilities & contributing factors
12. `Recommendations` — Personalized academic/attendance action items & completion status
13. `Notifications` — Role-scoped alerts
14. `Study_Plans` — Saved & editable AI-generated schedules
15. `Chat_Conversations` — User-isolated EduBuddy sessions
16. `Chat_Messages` — Persistent chat transcripts
17. `Quiz_Questions` — Generated MCQ, True/False, and Short Answer items
18. `Quiz_Attempts` — Scored quiz history
19. `System_Settings` — Configurable attendance thresholds & examination weightages

---

## Environment Variables

Configure environment variables via `.env` or your runtime Secrets panel:

```env
GEMINI_API_KEY="YOUR_GOOGLE_GEMINI_API_KEY"
APP_URL="http://localhost:3000"
```

---

## Local Execution Instructions

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Start development server (port 3000):**
   ```bash
   npm run dev
   ```
3. **Production build & run:**
   ```bash
   npm run build
   npm start
   ```

### Demonstration Accounts
The database automatically seeds **120 fictional demonstration students**, 6 teachers, and 1 administrator on first startup:
- **Student:** `student@edupulse.edu` / `student123` (Aarav Sharma)
- **Teacher:** `teacher@edupulse.edu` / `teacher123` (Prof. Siddharth Verma)
- **Admin:** `admin@edupulse.edu` / `admin123` (Dr. Eleanor Vance)
