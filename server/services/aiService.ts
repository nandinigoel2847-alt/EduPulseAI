import { GoogleGenAI } from '@google/genai';
import { db } from '../db/connection.js';
import { AuthUser } from '../middleware/auth.js';
import { getStudentDetailedProfile } from './analyticsService.js';

const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_REQUESTS = 25;
const rateBuckets = new Map<number, number[]>();

export function checkAiRateLimit(userId: number): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  const timestamps = (rateBuckets.get(userId) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
  if (timestamps.length >= RATE_MAX_REQUESTS) {
    const oldest = timestamps[0];
    return { allowed: false, retryAfterSec: Math.ceil((RATE_WINDOW_MS - (now - oldest)) / 1000) };
  }
  timestamps.push(now);
  rateBuckets.set(userId, timestamps);
  return { allowed: true };
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || apiKey.trim().length < 10) {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function withRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient = msg.includes('503') || msg.includes('429') || msg.includes('UNAVAILABLE');
      if (!isTransient || attempt === retries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
    }
  }
  throw lastErr;
}

function buildUserContextPrompt(user: AuthUser): string {
  if (user.role === 'STUDENT' && user.studentId) {
    const profile = getStudentDetailedProfile(user.studentId);
    if (!profile) return `Authenticated Student: ${user.fullName}. No academic records found yet.`;

    const subjectLines = profile.currentSubjects
      .map(
        (s) =>
          `- ${s.subject_code} ${s.subject_name}: Total ${s.percentage}% (Internal ${s.internal_marks}/30, External ${s.external_marks}/60, Assignment ${s.assignment_marks}/10), Grade ${s.grade}, Attendance ${s.attendancePct}% (${s.attended_classes}/${s.total_classes} classes), Class Avg ${s.class_average}%`
      )
      .join('\n');

    const semLines = profile.semesterTrend
      .map((t) => `- ${t.semester}: ${t.percentage}% (SGPA ${t.sgpa})`)
      .join('\n');

    const riskText = profile.risk
      ? `Risk Level: ${profile.risk.risk_level} (Model: ${profile.risk.model_name}). Factors: ${profile.risk.contributing_factors.join('; ')}`
      : 'Risk Level: Not evaluated yet.';

    const recs = db
      .prepare(
        'SELECT category, problem_identified, suggested_solution, priority, is_completed FROM Recommendations WHERE student_id = ?'
      )
      .all(user.studentId) as Array<{
      category: string;
      problem_identified: string;
      suggested_solution: string;
      priority: string;
      is_completed: number;
    }>;

    const recLines = recs
      .map((r) => `- [${r.priority}] ${r.problem_identified} -> ${r.suggested_solution} (${r.is_completed ? 'Completed' : 'Open'})`)
      .join('\n');

    return `VERIFIED RECORDS FOR AUTHENTICATED STUDENT:
Name: ${profile.student.full_name} (${profile.student.student_code})
Department: ${profile.student.department_name} (${profile.student.department_code}), Current Semester: ${profile.student.current_semester}
Overall Current Percentage: ${profile.summary.overallAvg}% (Grade ${profile.summary.overallGrade}), CGPA: ${profile.summary.cgpa}, Class Rank: ${profile.summary.classRank}/${profile.summary.classSize}

Current Semester Subjects:
${subjectLines}

Semester-by-Semester History:
${semLines}

Academic Risk Estimate:
${riskText}

Active Recommendations:
${recLines || 'None'}`;
  }

  return `Authenticated User: ${user.fullName} (Role: ${user.role}). You are assisting a faculty member or administrator with academic intelligence, curriculum insights, and student support strategies without disclosing unauthorized individual student data.`;
}

const EDUBUDDY_BASE_INSTRUCTION = `You are EduBuddy, a friendly and intelligent academic assistant for EduPulse AI. Your purpose is to help college students improve academic performance, understand difficult subjects, monitor attendance, prepare for examinations, and build effective study habits. Use simple, clear, and supportive language. When discussing personal academic performance, rely ONLY on verified information from the authenticated student's records provided below. Never invent marks, attendance, or grades. Explain concepts step by step, provide practical examples, and encourage independent learning.`;

export async function chatWithEduBuddy(
  user: AuthUser,
  conversationId: number,
  userMessage: string
): Promise<{ reply: string; interactionId?: string }> {
  const rate = checkAiRateLimit(user.userId);
  if (!rate.allowed) {
    throw new Error(`Rate limit reached. Please wait ${rate.retryAfterSec} seconds before sending another AI request.`);
  }

  const ai = getGeminiClient();
  const conv = db
    .prepare('SELECT id, user_id, last_interaction_id FROM Chat_Conversations WHERE id = ? AND user_id = ?')
    .get(conversationId, user.userId) as
    | { id: number; user_id: number; last_interaction_id: string | null }
    | undefined;

  if (!conv) {
    throw new Error('Conversation not found or unauthorized.');
  }

  const recentMessages = db
    .prepare(
      'SELECT sender, content FROM Chat_Messages WHERE conversation_id = ? ORDER BY id DESC LIMIT 8'
    )
    .all(conversationId) as Array<{ sender: string; content: string }>;

  const historyContext =
    recentMessages.length > 0
      ? `Recent conversation history:\n${recentMessages
          .reverse()
          .map((m) => `${m.sender === 'USER' ? 'Student' : 'EduBuddy'}: ${m.content}`)
          .join('\n')}\n\nLatest question: ${userMessage}`
      : userMessage;

  const systemInstruction = `${EDUBUDDY_BASE_INSTRUCTION}\n\n${buildUserContextPrompt(user)}`;

  const interaction = await withRetry(() =>
    ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: historyContext,
      system_instruction: systemInstruction,
      store: false,
    })
  );

  const reply = interaction.output_text?.trim();
  if (!reply) {
    throw new Error('EduBuddy received an empty response from the AI service.');
  }

  return { reply, interactionId: interaction.id };
}

export async function generateStudyPlanWithAI(
  user: AuthUser,
  params: {
    planType: 'DAILY' | 'WEEKLY' | 'REVISION' | 'EXAM_PREP';
    dailyHours: number;
    examDate: string;
    goal: string;
    focusSubjects?: string[];
  }
) {
  const rate = checkAiRateLimit(user.userId);
  if (!rate.allowed) {
    throw new Error(`Rate limit reached. Please wait ${rate.retryAfterSec} seconds.`);
  }

  const ai = getGeminiClient();
  const context = buildUserContextPrompt(user);

  const prompt = `Create a personalized ${params.planType} study plan for the user.
Daily available study hours: ${params.dailyHours} hours
Target exam date: ${params.examDate || 'Upcoming end-semester exams'}
Student goal: ${params.goal}
${params.focusSubjects?.length ? `Priority subjects requested: ${params.focusSubjects.join(', ')}` : ''}

Prioritize weaker subjects and subjects with lower attendance/marks from the verified records. Return structured JSON.`;

  const interaction = await withRetry(() =>
    ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: prompt,
      system_instruction: `${EDUBUDDY_BASE_INSTRUCTION}\n\n${context}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string', description: 'Concise study plan title' },
            schedule: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  day: { type: 'string', description: 'Day or Time Slot (e.g., Monday or 6:00 PM - 7:30 PM)' },
                  subject: { type: 'string', description: 'Subject name' },
                  focus: { type: 'string', description: 'Specific topics and practice tasks' },
                  durationHours: { type: 'number', description: 'Duration in hours' },
                },
                required: ['day', 'subject', 'focus', 'durationHours'],
              },
            },
          },
          required: ['title', 'schedule'],
        },
      },
    })
  );

  const raw = interaction.output_text?.trim();
  if (!raw) throw new Error('Empty study plan response from Gemini API.');
  const parsed = JSON.parse(raw) as {
    title: string;
    schedule: Array<{ day: string; subject: string; focus: string; durationHours: number }>;
  };

  return {
    title: parsed.title,
    schedule: parsed.schedule.map((item) => ({ ...item, completed: false })),
  };
}

export async function generateQuizWithAI(
  user: AuthUser,
  params: {
    subjectName: string;
    topic: string;
    difficulty: 'EASY' | 'MEDIUM' | 'HARD';
    questionType: 'MCQ' | 'TRUE_FALSE' | 'SHORT_ANSWER';
    count: number;
  }
) {
  const rate = checkAiRateLimit(user.userId);
  if (!rate.allowed) {
    throw new Error(`Rate limit reached. Please wait ${rate.retryAfterSec} seconds.`);
  }

  const ai = getGeminiClient();
  const safeCount = Math.max(1, Math.min(10, params.count));

  const prompt = `Generate ${safeCount} ${params.difficulty} difficulty ${params.questionType} practice questions for the college subject "${params.subjectName}" on the topic "${params.topic}".
For MCQ: provide exactly 4 clear options in "options" and set "correctAnswer" to the exact matching option string.
For TRUE_FALSE: set "options" to ["True", "False"] and "correctAnswer" to "True" or "False".
For SHORT_ANSWER: set "options" to [] and provide a concise model "correctAnswer" (1-2 sentences or key phrase).
Always include a clear step-by-step educational "explanation" for every question.`;

  const interaction = await withRetry(() =>
    ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: prompt,
      system_instruction:
        'You are an expert college professor and academic tutor creating accurate, unambiguous practice assessments with clear step-by-step explanations.',
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              questionText: { type: 'string' },
              options: { type: 'array', items: { type: 'string' } },
              correctAnswer: { type: 'string' },
              explanation: { type: 'string' },
            },
            required: ['questionText', 'options', 'correctAnswer', 'explanation'],
          },
        },
      },
    })
  );

  const raw = interaction.output_text?.trim();
  if (!raw) throw new Error('Empty quiz response from Gemini API.');
  const questions = JSON.parse(raw) as Array<{
    questionText: string;
    options: string[];
    correctAnswer: string;
    explanation: string;
  }>;

  return questions;
}
