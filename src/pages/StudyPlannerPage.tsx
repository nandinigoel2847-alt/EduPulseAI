import React, { useCallback, useEffect, useState } from 'react';
import { Calendar, CheckCircle2, Circle, Plus, Save, Sparkles, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface ScheduleSlot {
  day: string;
  subject: string;
  focus: string;
  durationHours: number;
  completed: boolean;
}

interface StudyPlan {
  id: number;
  title: string;
  plan_type: 'DAILY' | 'WEEKLY' | 'REVISION' | 'EXAM_PREP';
  daily_hours: number;
  exam_date: string | null;
  goal: string | null;
  schedule: ScheduleSlot[];
}

export function StudyPlannerPage() {
  const { apiFetch } = useAuth();
  const [plans, setPlans] = useState<StudyPlan[]>([]);
  const [activePlan, setActivePlan] = useState<StudyPlan | null>(null);
  const [planType, setPlanType] = useState<'DAILY' | 'WEEKLY' | 'REVISION' | 'EXAM_PREP'>('WEEKLY');
  const [dailyHours, setDailyHours] = useState(3.5);
  const [examDate, setExamDate] = useState('2027-01-12');
  const [goal, setGoal] = useState('Improve weak subjects and raise overall percentage above 80%.');
  const [generating, setGenerating] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadPlans = useCallback(async () => {
    const res = await apiFetch<{ plans: StudyPlan[] }>('/api/ai/study-plans');
    setPlans(res.plans);
    if (res.plans[0] && !activePlan) {
      setActivePlan(res.plans[0]);
    }
  }, [apiFetch, activePlan]);

  useEffect(() => {
    loadPlans();
  }, [loadPlans]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    setError(null);
    setMsg(null);
    try {
      const res = await apiFetch<{ plan: StudyPlan }>('/api/ai/study-plans/generate', {
        method: 'POST',
        body: JSON.stringify({ planType, dailyHours, examDate, goal }),
      });
      setPlans((prev) => [res.plan, ...prev]);
      setActivePlan(res.plan);
      setMsg('New AI study plan generated and saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Study plan generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveEdits = async () => {
    if (!activePlan) return;
    await apiFetch(`/api/ai/study-plans/${activePlan.id}`, {
      method: 'PUT',
      body: JSON.stringify({ title: activePlan.title, schedule: activePlan.schedule }),
    });
    setPlans((prev) => prev.map((p) => (p.id === activePlan.id ? activePlan : p)));
    setMsg('Study plan changes saved.');
  };

  const handleDelete = async (id: number) => {
    await apiFetch(`/api/ai/study-plans/${id}`, { method: 'DELETE' });
    const remaining = plans.filter((p) => p.id !== id);
    setPlans(remaining);
    setActivePlan(remaining[0] ?? null);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">AI Study Plan Generator</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Generate tailored schedules considering available hours, subject difficulty, and upcoming exam dates.
        </p>
      </div>

      {error && <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-sm text-rose-700">{error}</div>}
      {msg && <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-700">{msg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Generator Form + Saved List */}
        <div className="lg:col-span-4 space-y-6">
          <form onSubmit={handleGenerate} className="bg-white p-5 rounded-xl border border-slate-200 space-y-3">
            <h3 className="font-display font-semibold text-base text-slate-900">Create Personalized Plan</h3>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Plan Type</label>
              <select
                value={planType}
                onChange={(e) => setPlanType(e.target.value as typeof planType)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-slate-50"
              >
                <option value="DAILY">Daily Study Schedule</option>
                <option value="WEEKLY">Weekly Timetable</option>
                <option value="REVISION">Subject-Wise Revision Plan</option>
                <option value="EXAM_PREP">Exam Preparation Plan</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Daily Hours</label>
                <input
                  type="number"
                  step="0.5"
                  min={1}
                  max={14}
                  value={dailyHours}
                  onChange={(e) => setDailyHours(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Exam Date</label>
                <input
                  type="date"
                  value={examDate}
                  onChange={(e) => setExamDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Academic Goal</label>
              <textarea
                rows={2}
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={generating}
              className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Sparkles className={`w-4 h-4 ${generating ? 'animate-spin' : ''}`} />
              <span>{generating ? 'Generating with EduBuddy...' : 'Generate AI Study Plan'}</span>
            </button>
          </form>

          <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-2">
            <h4 className="text-xs font-semibold text-slate-500">Saved Study Plans ({plans.length})</h4>
            {plans.map((p) => (
              <div
                key={p.id}
                onClick={() => setActivePlan(p)}
                className={`p-3 rounded-lg border cursor-pointer flex items-center justify-between gap-2 ${
                  activePlan?.id === p.id ? 'bg-indigo-50 border-indigo-200' : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 truncate">{p.title}</div>
                  <div className="text-xs text-slate-500">
                    {p.plan_type} · {p.daily_hours}h/day
                  </div>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDelete(p.id);
                  }}
                  className="p-1 text-slate-400 hover:text-rose-600"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Editable Active Plan */}
        <div className="lg:col-span-8 bg-white p-6 rounded-xl border border-slate-200 space-y-4">
          {!activePlan ? (
            <div className="py-16 text-center text-slate-500">
              <Calendar className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p>Select or generate a study plan to view and edit your schedule.</p>
            </div>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
                <input
                  type="text"
                  value={activePlan.title}
                  onChange={(e) => setActivePlan({ ...activePlan, title: e.target.value })}
                  className="font-display text-lg font-bold text-slate-900 bg-transparent border-b border-transparent focus:border-indigo-500 focus:outline-none flex-1"
                />
                <div className="flex items-center gap-2">
                  <button
                    onClick={() =>
                      setActivePlan({
                        ...activePlan,
                        schedule: [
                          ...activePlan.schedule,
                          { day: 'Extra Slot', subject: 'Revision', focus: 'Practice questions', durationHours: 1, completed: false },
                        ],
                      })
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Slot</span>
                  </button>
                  <button
                    onClick={handleSaveEdits}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Plan</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                {activePlan.schedule.map((slot, idx) => (
                  <div key={idx} className="p-3 rounded-lg border border-slate-200 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                    <button
                      type="button"
                      onClick={() => {
                        const next = [...activePlan.schedule];
                        next[idx] = { ...slot, completed: !slot.completed };
                        setActivePlan({ ...activePlan, schedule: next });
                      }}
                      className="sm:col-span-1 text-indigo-600 flex justify-center"
                    >
                      {slot.completed ? <CheckCircle2 className="w-5 h-5 text-emerald-600" /> : <Circle className="w-5 h-5 text-slate-300" />}
                    </button>
                    <input
                      type="text"
                      value={slot.day}
                      onChange={(e) => {
                        const next = [...activePlan.schedule];
                        next[idx] = { ...slot, day: e.target.value };
                        setActivePlan({ ...activePlan, schedule: next });
                      }}
                      className="sm:col-span-2 px-2 py-1 text-xs font-medium bg-slate-50 border border-slate-200 rounded"
                    />
                    <input
                      type="text"
                      value={slot.subject}
                      onChange={(e) => {
                        const next = [...activePlan.schedule];
                        next[idx] = { ...slot, subject: e.target.value };
                        setActivePlan({ ...activePlan, schedule: next });
                      }}
                      className="sm:col-span-3 px-2 py-1 text-xs font-semibold bg-slate-50 border border-slate-200 rounded"
                    />
                    <input
                      type="text"
                      value={slot.focus}
                      onChange={(e) => {
                        const next = [...activePlan.schedule];
                        next[idx] = { ...slot, focus: e.target.value };
                        setActivePlan({ ...activePlan, schedule: next });
                      }}
                      className="sm:col-span-4 px-2 py-1 text-xs bg-slate-50 border border-slate-200 rounded"
                    />
                    <input
                      type="number"
                      step="0.5"
                      value={slot.durationHours}
                      onChange={(e) => {
                        const next = [...activePlan.schedule];
                        next[idx] = { ...slot, durationHours: Number(e.target.value) };
                        setActivePlan({ ...activePlan, schedule: next });
                      }}
                      className="sm:col-span-2 px-2 py-1 text-xs font-mono text-right bg-slate-50 border border-slate-200 rounded"
                    />
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
