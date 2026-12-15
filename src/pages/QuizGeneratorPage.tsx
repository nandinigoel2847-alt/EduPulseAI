import React, { useEffect, useState } from 'react';
import { CheckCircle2, HelpCircle, Sparkles, XCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface QuizQuestion {
  id: number;
  questionText: string;
  options: string[];
  questionType: 'MCQ' | 'TRUE_FALSE' | 'SHORT_ANSWER';
}

interface QuizResult {
  totalQuestions: number;
  correctCount: number;
  scorePercentage: number;
  details: Array<{
    questionId: number;
    questionText: string;
    userAnswer: string;
    correctAnswer: string;
    isCorrect: boolean;
    explanation: string;
  }>;
}

interface QuizAttempt {
  id: number;
  subject_name: string;
  topic: string;
  difficulty: string;
  total_questions: number;
  correct_count: number;
  score_percentage: number;
  attempted_at: string;
}

export function QuizGeneratorPage() {
  const { apiFetch } = useAuth();
  const [subjectName, setSubjectName] = useState('Data Structures & Algorithms');
  const [topic, setTopic] = useState('Binary Search Trees and Graph Traversal');
  const [difficulty, setDifficulty] = useState<'EASY' | 'MEDIUM' | 'HARD'>('MEDIUM');
  const [questionType, setQuestionType] = useState<'MCQ' | 'TRUE_FALSE' | 'SHORT_ANSWER'>('MCQ');
  const [count, setCount] = useState(5);

  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [result, setResult] = useState<QuizResult | null>(null);
  const [history, setHistory] = useState<QuizAttempt[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = () => {
    apiFetch<{ attempts: QuizAttempt[] }>('/api/ai/quiz/history')
      .then((res) => setHistory(res.attempts))
      .catch(() => {});
  };

  useEffect(() => {
    loadHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setResult(null);
    setAnswers({});
    try {
      const res = await apiFetch<{ questions: QuizQuestion[] }>('/api/ai/quiz/generate', {
        method: 'POST',
        body: JSON.stringify({ subjectName, topic, difficulty, questionType, count }),
      });
      setQuestions(res.questions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate quiz.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = questions.map((q) => ({ questionId: q.id, userAnswer: answers[q.id] ?? '' }));
    const res = await apiFetch<QuizResult>('/api/ai/quiz/submit', {
      method: 'POST',
      body: JSON.stringify({ subjectName, topic, difficulty, answers: payload }),
    });
    setResult(res);
    loadHistory();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">AI Quiz Generator & Practice Lab</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Generate MCQ, True/False, or Short Answer quizzes with instant evaluation and explanations.
        </p>
      </div>

      {error && <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-sm text-rose-700">{error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 space-y-6">
          <form onSubmit={handleGenerate} className="bg-white p-5 rounded-xl border border-slate-200 space-y-3">
            <h3 className="font-display font-semibold text-base text-slate-900">Configure Quiz</h3>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Subject</label>
              <select
                value={subjectName}
                onChange={(e) => setSubjectName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-slate-50"
              >
                <option>Data Structures & Algorithms</option>
                <option>Operating Systems</option>
                <option>Database Management Systems</option>
                <option>Computer Networks</option>
                <option>Python Programming</option>
                <option>C++ & Object-Oriented Design</option>
                <option>Engineering Mathematics I</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Topic</label>
              <input
                type="text"
                required
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Type</label>
                <select
                  value={questionType}
                  onChange={(e) => setQuestionType(e.target.value as typeof questionType)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-slate-50"
                >
                  <option value="MCQ">Multiple Choice</option>
                  <option value="TRUE_FALSE">True / False</option>
                  <option value="SHORT_ANSWER">Short Answer</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Difficulty</label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as typeof difficulty)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-slate-50"
                >
                  <option value="EASY">Easy</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HARD">Hard</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Number of Questions (1-10)</label>
              <input
                type="number"
                min={1}
                max={10}
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Sparkles className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              <span>{loading ? 'Generating Quiz...' : 'Generate Practice Quiz'}</span>
            </button>
          </form>

          {/* Quiz History */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-3">
            <h3 className="font-display font-semibold text-sm text-slate-900">Recent Quiz Score History</h3>
            {history.length === 0 ? (
              <p className="text-xs text-slate-400">No quiz attempts recorded yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {history.slice(0, 8).map((h) => (
                  <div key={h.id} className="py-2 flex items-center justify-between text-xs">
                    <div className="min-w-0 pr-2">
                      <div className="font-medium text-slate-800 truncate">{h.topic}</div>
                      <div className="text-slate-400">{h.subject_name} · {h.difficulty}</div>
                    </div>
                    <div className="font-mono font-bold text-indigo-600 tabular-nums shrink-0">
                      {h.score_percentage}% ({h.correct_count}/{h.total_questions})
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Active Quiz Area */}
        <div className="lg:col-span-8 bg-white p-6 rounded-xl border border-slate-200">
          {questions.length === 0 && !result && (
            <div className="py-20 text-center text-slate-500">
              <HelpCircle className="w-9 h-9 text-slate-300 mx-auto mb-2" />
              <p className="text-sm">Select a subject and topic on the left to generate a custom AI quiz.</p>
            </div>
          )}

          {questions.length > 0 && !result && (
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="pb-3 border-b border-slate-200 flex items-center justify-between">
                <h2 className="font-display font-bold text-lg text-slate-900">{subjectName}: {topic}</h2>
                <span className="text-xs font-mono text-slate-500">{questions.length} Questions · {difficulty}</span>
              </div>

              {questions.map((q, idx) => (
                <div key={q.id} className="space-y-2.5 pb-4 border-b border-slate-100">
                  <div className="text-sm font-semibold text-slate-900">
                    {idx + 1}. {q.questionText}
                  </div>
                  {q.questionType === 'SHORT_ANSWER' ? (
                    <input
                      type="text"
                      required
                      value={answers[q.id] ?? ''}
                      onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}
                      placeholder="Type your short answer..."
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    />
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt) => (
                        <label
                          key={opt}
                          className={`flex items-center gap-2.5 p-3 rounded-lg border text-sm cursor-pointer ${
                            answers[q.id] === opt
                              ? 'bg-indigo-50 border-indigo-300 text-indigo-900 font-medium'
                              : 'border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="radio"
                            name={`q-${q.id}`}
                            value={opt}
                            checked={answers[q.id] === opt}
                            onChange={() => setAnswers({ ...answers, [q.id]: opt })}
                          />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              ))}

              <button
                type="submit"
                className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg"
              >
                Submit & Evaluate Quiz
              </button>
            </form>
          )}

          {result && (
            <div className="space-y-5">
              <div className="p-4 bg-indigo-50 border border-indigo-200 rounded-xl flex items-center justify-between">
                <div>
                  <div className="text-xs text-indigo-700 font-medium">Quiz Evaluation Complete</div>
                  <div className="font-display text-2xl font-bold text-indigo-950 font-mono tabular-nums">
                    Score: {result.scorePercentage}% ({result.correctCount} / {result.totalQuestions} correct)
                  </div>
                </div>
                <button
                  onClick={() => {
                    setResult(null);
                    setQuestions([]);
                  }}
                  className="px-3.5 py-2 text-xs font-medium bg-white border border-indigo-200 text-indigo-700 rounded-lg hover:bg-indigo-100"
                >
                  New Quiz
                </button>
              </div>

              <div className="space-y-4">
                {result.details.map((d, idx) => (
                  <div key={d.questionId} className="p-4 rounded-xl border border-slate-200 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900">
                        {idx + 1}. {d.questionText}
                      </span>
                      {d.isCorrect ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                      ) : (
                        <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
                      )}
                    </div>
                    <div className="text-xs space-y-1">
                      <div>
                        <span className="text-slate-500">Your answer: </span>
                        <span className={d.isCorrect ? 'text-emerald-700 font-medium' : 'text-rose-700 font-medium'}>
                          {d.userAnswer || '(blank)'}
                        </span>
                      </div>
                      {!d.isCorrect && (
                        <div>
                          <span className="text-slate-500">Correct answer: </span>
                          <span className="text-emerald-700 font-semibold">{d.correctAnswer}</span>
                        </div>
                      )}
                      <div className="pt-1 text-slate-600">
                        <span className="font-semibold text-slate-700">Explanation: </span>
                        {d.explanation}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
