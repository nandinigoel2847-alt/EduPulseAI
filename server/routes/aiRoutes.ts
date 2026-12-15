import { Router } from 'express';
import { db } from '../db/connection.js';
import { requireAuth } from '../middleware/auth.js';
import {
  chatWithEduBuddy,
  generateQuizWithAI,
  generateStudyPlanWithAI,
} from '../services/aiService.js';

const router = Router();

router.use(requireAuth);

router.get('/status', (req, res) => {
  const key = process.env.GEMINI_API_KEY;
  const configured = Boolean(key && key !== 'MY_GEMINI_API_KEY' && key.trim().length >= 10);
  res.json({
    configured,
    assistantName: 'EduBuddy',
    model: 'gemini-4-hydrogen',
  });
});

// Conversations
router.get('/conversations', (req, res) => {
  const convs = db
    .prepare(
      'SELECT id, title, created_at, updated_at FROM Chat_Conversations WHERE user_id = ? ORDER BY updated_at DESC'
    )
    .all(req.user!.userId);
  res.json({ conversations: convs });
});

router.post('/conversations', (req, res) => {
  const { title } = req.body as { title?: string };
  const info = db
    .prepare('INSERT INTO Chat_Conversations (user_id, title) VALUES (?, ?)')
    .run(req.user!.userId, title?.trim() || 'New EduBuddy Session');
  const conv = db
    .prepare('SELECT id, title, created_at, updated_at FROM Chat_Conversations WHERE id = ?')
    .get(Number(info.lastInsertRowid));
  res.status(201).json({ conversation: conv });
});

router.delete('/conversations/:id', (req, res) => {
  const convId = Number(req.params.id);
  const info = db
    .prepare('DELETE FROM Chat_Conversations WHERE id = ? AND user_id = ?')
    .run(convId, req.user!.userId);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }
  res.json({ message: 'Conversation deleted.' });
});

router.get('/conversations/:id/messages', (req, res) => {
  const convId = Number(req.params.id);
  const conv = db
    .prepare('SELECT id FROM Chat_Conversations WHERE id = ? AND user_id = ?')
    .get(convId, req.user!.userId);
  if (!conv) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }
  const messages = db
    .prepare('SELECT id, sender, content, created_at FROM Chat_Messages WHERE conversation_id = ? ORDER BY id ASC')
    .all(convId);
  res.json({ messages });
});

router.post('/chat', async (req, res) => {
  const { conversationId, message } = req.body as { conversationId?: number; message?: string };
  if (!message || !message.trim()) {
    res.status(400).json({ error: 'Message text is required.' });
    return;
  }

  let activeConvId = conversationId;
  if (!activeConvId) {
    const info = db
      .prepare('INSERT INTO Chat_Conversations (user_id, title) VALUES (?, ?)')
      .run(req.user!.userId, message.trim().slice(0, 48));
    activeConvId = Number(info.lastInsertRowid);
  } else {
    const own = db
      .prepare('SELECT id FROM Chat_Conversations WHERE id = ? AND user_id = ?')
      .get(activeConvId, req.user!.userId);
    if (!own) {
      res.status(403).json({ error: 'Unauthorized conversation.' });
      return;
    }
  }

  // Save user message first
  const userMsgInfo = db
    .prepare('INSERT INTO Chat_Messages (conversation_id, sender, content) VALUES (?, ?, ?)')
    .run(activeConvId, 'USER', message.trim());

  try {
    const { reply, interactionId } = await chatWithEduBuddy(req.user!, activeConvId, message.trim());
    const botMsgInfo = db
      .prepare('INSERT INTO Chat_Messages (conversation_id, sender, content) VALUES (?, ?, ?)')
      .run(activeConvId, 'ASSISTANT', reply);

    db.prepare(
      `UPDATE Chat_Conversations
       SET last_interaction_id = COALESCE(?, last_interaction_id),
           title = CASE WHEN title = 'New EduBuddy Session' THEN ? ELSE title END,
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(interactionId ?? null, message.trim().slice(0, 48), activeConvId);

    res.json({
      conversationId: activeConvId,
      userMessage: { id: Number(userMsgInfo.lastInsertRowid), sender: 'USER', content: message.trim() },
      assistantMessage: { id: Number(botMsgInfo.lastInsertRowid), sender: 'ASSISTANT', content: reply },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'AI service unavailable.';
    if (msg === 'GEMINI_API_KEY_MISSING') {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to activate EduBuddy.',
        code: 'GEMINI_API_KEY_MISSING',
        conversationId: activeConvId,
      });
      return;
    }
    res.status(502).json({ error: msg, conversationId: activeConvId });
  }
});

// Study Plans
router.get('/study-plans', (req, res) => {
  const targetStudentId =
    req.user!.role === 'STUDENT'
      ? req.user!.studentId
      : req.query.studentId
      ? Number(req.query.studentId)
      : (db.prepare('SELECT id FROM Students ORDER BY id LIMIT 1').get() as { id: number } | undefined)?.id;

  if (!targetStudentId) {
    res.json({ plans: [] });
    return;
  }

  const plans = db
    .prepare('SELECT * FROM Study_Plans WHERE student_id = ? ORDER BY updated_at DESC')
    .all(targetStudentId) as Array<{
    id: number;
    student_id: number;
    title: string;
    plan_type: string;
    daily_hours: number;
    exam_date: string | null;
    goal: string | null;
    schedule_json: string;
    created_at: string;
    updated_at: string;
  }>;

  res.json({
    plans: plans.map((p) => ({
      ...p,
      schedule: JSON.parse(p.schedule_json),
    })),
  });
});

router.post('/study-plans/generate', async (req, res) => {
  const { planType, dailyHours, examDate, goal, focusSubjects } = req.body as {
    planType?: 'DAILY' | 'WEEKLY' | 'REVISION' | 'EXAM_PREP';
    dailyHours?: number;
    examDate?: string;
    goal?: string;
    focusSubjects?: string[];
  };

  const targetStudentId =
    req.user!.role === 'STUDENT'
      ? req.user!.studentId
      : (db.prepare('SELECT id FROM Students ORDER BY id LIMIT 1').get() as { id: number } | undefined)?.id;

  if (!targetStudentId) {
    res.status(400).json({ error: 'No student profile linked for study plan generation.' });
    return;
  }

  try {
    const generated = await generateStudyPlanWithAI(req.user!, {
      planType: planType ?? 'WEEKLY',
      dailyHours: Number(dailyHours ?? 3),
      examDate: examDate ?? '2027-01-15',
      goal: goal ?? 'Improve overall semester marks and strengthen weak subjects.',
      focusSubjects,
    });

    const info = db
      .prepare(
        `INSERT INTO Study_Plans (student_id, title, plan_type, daily_hours, exam_date, goal, schedule_json)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        targetStudentId,
        generated.title,
        planType ?? 'WEEKLY',
        Number(dailyHours ?? 3),
        examDate ?? '',
        goal ?? '',
        JSON.stringify(generated.schedule)
      );

    res.status(201).json({
      plan: {
        id: Number(info.lastInsertRowid),
        student_id: targetStudentId,
        title: generated.title,
        plan_type: planType ?? 'WEEKLY',
        daily_hours: Number(dailyHours ?? 3),
        exam_date: examDate ?? '',
        goal: goal ?? '',
        schedule: generated.schedule,
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to generate study plan.';
    if (msg === 'GEMINI_API_KEY_MISSING') {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
        code: 'GEMINI_API_KEY_MISSING',
      });
      return;
    }
    res.status(502).json({ error: msg });
  }
});

router.put('/study-plans/:id', (req, res) => {
  const planId = Number(req.params.id);
  const { title, schedule } = req.body as { title?: string; schedule?: unknown };
  const existing = db.prepare('SELECT id, student_id FROM Study_Plans WHERE id = ?').get(planId) as
    | { id: number; student_id: number }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Study plan not found.' });
    return;
  }
  if (req.user!.role === 'STUDENT' && existing.student_id !== req.user!.studentId) {
    res.status(403).json({ error: 'Unauthorized study plan edit.' });
    return;
  }

  db.prepare(
    `UPDATE Study_Plans
     SET title = COALESCE(?, title),
         schedule_json = COALESCE(?, schedule_json),
         updated_at = datetime('now')
     WHERE id = ?`
  ).run(title ?? null, schedule ? JSON.stringify(schedule) : null, planId);

  res.json({ message: 'Study plan saved.' });
});

router.delete('/study-plans/:id', (req, res) => {
  const planId = Number(req.params.id);
  const existing = db.prepare('SELECT id, student_id FROM Study_Plans WHERE id = ?').get(planId) as
    | { id: number; student_id: number }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Study plan not found.' });
    return;
  }
  if (req.user!.role === 'STUDENT' && existing.student_id !== req.user!.studentId) {
    res.status(403).json({ error: 'Unauthorized.' });
    return;
  }
  db.prepare('DELETE FROM Study_Plans WHERE id = ?').run(planId);
  res.json({ message: 'Study plan deleted.' });
});

// Quiz Generator
router.post('/quiz/generate', async (req, res) => {
  const { subjectName, topic, difficulty, questionType, count } = req.body as {
    subjectName?: string;
    topic?: string;
    difficulty?: 'EASY' | 'MEDIUM' | 'HARD';
    questionType?: 'MCQ' | 'TRUE_FALSE' | 'SHORT_ANSWER';
    count?: number;
  };

  if (!subjectName || !topic) {
    res.status(400).json({ error: 'Subject and topic are required.' });
    return;
  }

  try {
    const generated = await generateQuizWithAI(req.user!, {
      subjectName,
      topic,
      difficulty: difficulty ?? 'MEDIUM',
      questionType: questionType ?? 'MCQ',
      count: Number(count ?? 5),
    });

    const insertQ = db.prepare(
      `INSERT INTO Quiz_Questions (subject_name, topic, difficulty, question_type, question_text, options_json, correct_answer, explanation)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const savedQuestions = db.transaction(() => {
      return generated.map((q) => {
        const info = insertQ.run(
          subjectName,
          topic,
          difficulty ?? 'MEDIUM',
          questionType ?? 'MCQ',
          q.questionText,
          JSON.stringify(q.options ?? []),
          q.correctAnswer,
          q.explanation
        );
        return {
          id: Number(info.lastInsertRowid),
          questionText: q.questionText,
          options: q.options ?? [],
          questionType: questionType ?? 'MCQ',
        };
      });
    })();

    res.status(201).json({
      subjectName,
      topic,
      difficulty: difficulty ?? 'MEDIUM',
      questionType: questionType ?? 'MCQ',
      questions: savedQuestions,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Quiz generation failed.';
    if (msg === 'GEMINI_API_KEY_MISSING') {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
        code: 'GEMINI_API_KEY_MISSING',
      });
      return;
    }
    res.status(502).json({ error: msg });
  }
});

router.post('/quiz/submit', (req, res) => {
  const { subjectName, topic, difficulty, answers } = req.body as {
    subjectName: string;
    topic: string;
    difficulty: string;
    answers: Array<{ questionId: number; userAnswer: string }>;
  };

  if (!Array.isArray(answers) || answers.length === 0) {
    res.status(400).json({ error: 'Answers are required.' });
    return;
  }

  const getQ = db.prepare(
    'SELECT id, question_text, question_type, correct_answer, explanation FROM Quiz_Questions WHERE id = ?'
  );

  let correctCount = 0;
  const details = answers.map((ans) => {
    const q = getQ.get(ans.questionId) as
      | {
          id: number;
          question_text: string;
          question_type: string;
          correct_answer: string;
          explanation: string;
        }
      | undefined;

    if (!q) {
      return {
        questionId: ans.questionId,
        questionText: 'Question',
        userAnswer: ans.userAnswer,
        correctAnswer: '',
        isCorrect: false,
        explanation: '',
      };
    }

    const normUser = (ans.userAnswer ?? '').trim().toLowerCase();
    const normCorrect = q.correct_answer.trim().toLowerCase();
    let isCorrect = false;
    if (q.question_type === 'SHORT_ANSWER') {
      // Check key overlap for short answer evaluation
      const keywords = normCorrect.split(/\s+/).filter((w) => w.length > 3);
      const matches = keywords.filter((kw) => normUser.includes(kw));
      isCorrect = normUser.length > 2 && (normUser === normCorrect || (keywords.length > 0 && matches.length / keywords.length >= 0.4));
    } else {
      isCorrect = normUser === normCorrect;
    }
    if (isCorrect) correctCount++;

    return {
      questionId: q.id,
      questionText: q.question_text,
      userAnswer: ans.userAnswer,
      correctAnswer: q.correct_answer,
      isCorrect,
      explanation: q.explanation,
    };
  });

  const scorePct = Number(((correctCount / answers.length) * 100).toFixed(1));
  const studentId =
    req.user!.studentId ??
    (db.prepare('SELECT id FROM Students ORDER BY id LIMIT 1').get() as { id: number } | undefined)?.id ??
    1;

  db.prepare(
    `INSERT INTO Quiz_Attempts (student_id, subject_name, topic, difficulty, total_questions, correct_count, score_percentage, details_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(studentId, subjectName, topic, difficulty, answers.length, correctCount, scorePct, JSON.stringify(details));

  res.json({
    totalQuestions: answers.length,
    correctCount,
    scorePercentage: scorePct,
    details,
  });
});

router.get('/quiz/history', (req, res) => {
  const studentId =
    req.user!.role === 'STUDENT'
      ? req.user!.studentId
      : (db.prepare('SELECT id FROM Students ORDER BY id LIMIT 1').get() as { id: number } | undefined)?.id;
  if (!studentId) {
    res.json({ attempts: [] });
    return;
  }
  const attempts = db
    .prepare(
      'SELECT id, subject_name, topic, difficulty, total_questions, correct_count, score_percentage, attempted_at FROM Quiz_Attempts WHERE student_id = ? ORDER BY attempted_at DESC LIMIT 20'
    )
    .all(studentId);
  res.json({ attempts });
});

export default router;
