import React, { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { RefreshCw, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface ModelEval {
  modelName: string;
  accuracy: number;
  precision: number;
  recall: number;
  f1Score: number;
  confusionMatrix: number[][];
  trainSize: number;
  testSize: number;
}

interface RiskSummary {
  bestModel: string;
  evaluatedAt: string;
  datasetNote: string;
  totalStudents: number;
  counts: { LOW: number; MEDIUM: number; HIGH: number };
  models: ModelEval[];
}

interface StudentRiskItem {
  id: number;
  student_id: number;
  student_code: string;
  full_name: string;
  department_code: string;
  current_semester: number;
  model_name: string;
  risk_level: 'LOW' | 'MEDIUM' | 'HIGH';
  probability_low: number;
  probability_medium: number;
  probability_high: number;
  contributing_factors: string[];
}

export function RiskPredictionPage() {
  const { user, apiFetch } = useAuth();
  const [summary, setSummary] = useState<RiskSummary | null>(null);
  const [predictions, setPredictions] = useState<StudentRiskItem[]>([]);
  const [riskFilter, setRiskFilter] = useState('');
  const [retraining, setRetraining] = useState(false);

  const loadData = async () => {
    const [sum, preds] = await Promise.all([
      apiFetch<RiskSummary>('/api/ml/risk-summary'),
      apiFetch<{ predictions: StudentRiskItem[] }>(
        `/api/ml/predictions${riskFilter ? `?riskLevel=${riskFilter}` : ''}`
      ),
    ]);
    setSummary(sum);
    setPredictions(preds.predictions);
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [riskFilter]);

  const handleRetrain = async () => {
    setRetraining(true);
    try {
      const updated = await apiFetch<RiskSummary>('/api/ml/retrain', { method: 'POST' });
      setSummary(updated);
      const preds = await apiFetch<{ predictions: StudentRiskItem[] }>('/api/ml/predictions');
      setPredictions(preds.predictions);
    } finally {
      setRetraining(false);
    }
  };

  if (!summary) return <div className="p-8 text-center text-slate-500">Evaluating ML risk models...</div>;

  const bestEval = summary.models.find((m) => m.modelName === summary.bestModel) ?? summary.models[0];
  const distData = [
    { level: 'Low Risk', count: summary.counts.LOW },
    { level: 'Medium Risk', count: summary.counts.MEDIUM },
    { level: 'High Risk', count: summary.counts.HIGH },
  ];
  const cmLabels = ['Low', 'Medium', 'High'];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">ML Academic Risk Prediction</h1>
          <p className="text-sm text-slate-500 mt-0.5">{summary.datasetNote}</p>
        </div>
        {(user?.role === 'ADMIN' || user?.role === 'TEACHER') && (
          <button
            onClick={handleRetrain}
            disabled={retraining}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${retraining ? 'animate-spin' : ''}`} />
            <span>{retraining ? 'Training...' : 'Re-run 75/25 Validation'}</span>
          </button>
        )}
      </div>

      {/* Risk Counts */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs text-slate-500">Selected Best Model</div>
          <div className="font-display text-lg font-bold text-indigo-700 mt-1">{summary.bestModel}</div>
          <div className="text-xs text-slate-400 mt-0.5">
            Held-out test F1: <span className="font-mono font-semibold">{bestEval.f1Score}%</span>
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs text-slate-500">Low Risk Students</div>
          <div className="font-mono text-2xl font-bold text-emerald-600 mt-1 tabular-nums">{summary.counts.LOW}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs text-slate-500">Medium Risk Students</div>
          <div className="font-mono text-2xl font-bold text-amber-600 mt-1 tabular-nums">{summary.counts.MEDIUM}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs text-slate-500">High Risk Students</div>
          <div className="font-mono text-2xl font-bold text-rose-600 mt-1 tabular-nums">{summary.counts.HIGH}</div>
        </div>
      </div>

      {/* Model Comparison & Confusion Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white p-5 rounded-xl border border-slate-200">
          <h3 className="font-display font-semibold text-base text-slate-900 mb-3">
            Held-Out Test Evaluation (Train: {bestEval.trainSize} / Test: {bestEval.testSize})
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-3">Algorithm</th>
                  <th className="py-2.5 px-3 text-right">Accuracy</th>
                  <th className="py-2.5 px-3 text-right">Precision</th>
                  <th className="py-2.5 px-3 text-right">Recall</th>
                  <th className="py-2.5 px-3 text-right">F1-Score</th>
                  <th className="py-2.5 px-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summary.models.map((m) => (
                  <tr key={m.modelName} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-medium text-slate-900">{m.modelName}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{m.accuracy}%</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{m.precision}%</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{m.recall}%</td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold text-indigo-700 tabular-nums">{m.f1Score}%</td>
                    <td className="py-2.5 px-3 text-right text-xs font-semibold">
                      {m.modelName === summary.bestModel ? (
                        <span className="text-indigo-600">Selected</span>
                      ) : (
                        <span className="text-slate-400">Evaluated</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-5 h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={distData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="level" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip />
                <Bar dataKey="count" name="Students" radius={[4, 4, 0, 0]}>
                  <Cell fill="#16a34a" />
                  <Cell fill="#d97706" />
                  <Cell fill="#dc2626" />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Confusion Matrix */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 flex flex-col justify-between">
          <div>
            <h3 className="font-display font-semibold text-base text-slate-900 mb-1">
              Confusion Matrix ({bestEval.modelName})
            </h3>
            <p className="text-xs text-slate-500 mb-4">Rows: Actual · Columns: Predicted (Test Set)</p>

            <div className="grid grid-cols-4 gap-1.5 text-center text-xs">
              <div />
              {cmLabels.map((lbl) => (
                <div key={lbl} className="font-semibold text-slate-500 py-1">
                  Pred {lbl}
                </div>
              ))}
              {bestEval.confusionMatrix.map((row, rIdx) => (
                <React.Fragment key={rIdx}>
                  <div className="font-semibold text-slate-500 flex items-center justify-end pr-2">
                    Act {cmLabels[rIdx]}
                  </div>
                  {row.map((val, cIdx) => (
                    <div
                      key={cIdx}
                      className={`py-4 rounded-lg font-mono font-bold text-sm tabular-nums border ${
                        rIdx === cIdx
                          ? 'bg-indigo-50 border-indigo-200 text-indigo-800'
                          : 'bg-slate-50 border-slate-200 text-slate-600'
                      }`}
                    >
                      {val}
                    </div>
                  ))}
                </React.Fragment>
              ))}
            </div>
          </div>

          <div className="mt-4 p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
            <span>
              Features: previous semester marks, internal scores, attendance %, assignment completion, lowest subject score, and semester trajectory.
            </span>
          </div>
        </div>
      </div>

      {/* Individual Risk Predictions */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display font-semibold text-base text-slate-900">
            Student Academic Risk Estimates ({predictions.length})
          </h3>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {['', 'HIGH', 'MEDIUM', 'LOW'].map((lvl) => (
              <button
                key={lvl || 'ALL'}
                onClick={() => setRiskFilter(lvl)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                  riskFilter === lvl ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {lvl || 'All'}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {predictions.slice(0, 40).map((p) => (
            <div key={p.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50">
              <div className="space-y-1">
                <div className="flex items-center gap-2.5">
                  <span className="font-medium text-slate-900">{p.full_name}</span>
                  <span className="text-xs font-mono text-slate-400">{p.student_code}</span>
                  <span className="text-xs text-slate-500">· {p.department_code} · Sem {p.current_semester}</span>
                </div>
                <div className="text-xs text-slate-600 space-y-0.5">
                  {p.contributing_factors.map((f, idx) => (
                    <div key={idx}>• {f}</div>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-4 shrink-0">
                <div className="text-right font-mono text-xs text-slate-500 tabular-nums">
                  <div>High: {(p.probability_high * 100).toFixed(0)}%</div>
                  <div>Med: {(p.probability_medium * 100).toFixed(0)}% · Low: {(p.probability_low * 100).toFixed(0)}%</div>
                </div>
                <span
                  className={`text-xs font-bold px-2.5 py-1 rounded-md border ${
                    p.risk_level === 'HIGH'
                      ? 'bg-rose-50 border-rose-200 text-rose-700'
                      : p.risk_level === 'MEDIUM'
                      ? 'bg-amber-50 border-amber-200 text-amber-700'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  }`}
                >
                  {p.risk_level} RISK
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
