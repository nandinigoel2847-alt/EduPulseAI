import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Circle, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface RecommendationItem {
  id: number;
  student_id: number;
  student_code: string;
  full_name: string;
  department_code: string;
  category: string;
  problem_identified: string;
  suggested_solution: string;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  expected_improvement_area: string;
  is_completed: number;
}

export function RecommendationsPage() {
  const { user, apiFetch } = useAuth();
  const [items, setItems] = useState<RecommendationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<'all' | 'open' | 'completed'>('all');

  const loadRecs = useCallback(() => {
    setLoading(true);
    apiFetch<{ recommendations: RecommendationItem[] }>('/api/ml/recommendations')
      .then((res) => setItems(res.recommendations))
      .finally(() => setLoading(false));
  }, [apiFetch]);

  useEffect(() => {
    loadRecs();
  }, [loadRecs]);

  const toggleComplete = async (id: number) => {
    const res = await apiFetch<{ id: number; is_completed: number }>(`/api/ml/recommendations/${id}/toggle`, {
      method: 'PATCH',
    });
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, is_completed: res.is_completed } : it)));
  };

  const refreshEngine = async () => {
    await apiFetch('/api/ml/recommendations/refresh', { method: 'POST' });
    loadRecs();
  };

  const filtered = items.filter((it) => {
    if (filterStatus === 'open') return !it.is_completed;
    if (filterStatus === 'completed') return Boolean(it.is_completed);
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Personalized Improvement Recommendations</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Actionable study and attendance interventions derived from stored marks, attendance, and semester trajectories.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex p-1 bg-slate-100 rounded-lg border border-slate-200">
            {(['all', 'open', 'completed'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setFilterStatus(tab)}
                className={`px-3 py-1 text-xs font-medium rounded-md capitalize ${
                  filterStatus === tab ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
          {(user?.role === 'ADMIN' || user?.role === 'TEACHER') && (
            <button
              onClick={refreshEngine}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Re-run Engine</span>
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="p-8 text-center text-slate-500">Generating recommendations...</div>
      ) : filtered.length === 0 ? (
        <div className="bg-white p-8 rounded-xl border border-slate-200 text-center text-slate-500">
          No recommendations in this view.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((rec) => (
            <div
              key={rec.id}
              className={`bg-white p-5 rounded-xl border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-opacity ${
                rec.is_completed ? 'opacity-70' : ''
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span
                    className={`font-semibold ${
                      rec.priority === 'HIGH'
                        ? 'text-rose-600'
                        : rec.priority === 'MEDIUM'
                        ? 'text-amber-600'
                        : 'text-emerald-600'
                    }`}
                  >
                    {rec.priority} PRIORITY
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-slate-700">{rec.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>Target: {rec.expected_improvement_area}</span>
                  {user?.role !== 'STUDENT' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{rec.full_name} ({rec.student_code})</span>
                    </>
                  )}
                </div>

                <h3 className={`font-display font-semibold text-base text-slate-900 ${rec.is_completed ? 'line-through' : ''}`}>
                  {rec.problem_identified}
                </h3>
                <p className="text-sm text-slate-600">{rec.suggested_solution}</p>
              </div>

              {(user?.role === 'STUDENT' || user?.role === 'ADMIN') && (
                <button
                  onClick={() => toggleComplete(rec.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border shrink-0 whitespace-nowrap ${
                    rec.is_completed
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {rec.is_completed ? <CheckCircle2 className="w-4 h-4" /> : <Circle className="w-4 h-4" />}
                  <span>{rec.is_completed ? 'Completed' : 'Mark Completed'}</span>
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
