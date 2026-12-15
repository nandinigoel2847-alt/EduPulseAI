import React, { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Calculator } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface WhatIfResult {
  expectedFinalMarks: number;
  expectedPercentage: number;
  predictedGrade: string;
  predictedGradePoints: number;
  passStatus: string;
  deltaVsCurrent: number;
  requiredExternalPct: number;
  isTargetAchievable: boolean;
  weightagesUsed: { internal: number; external: number; assignment: number };
}

export function WhatIfCalculatorPage() {
  const { apiFetch } = useAuth();
  const [weightages, setWeightages] = useState({ internal: 30, external: 60, assignment: 10 });
  const [currentPct, setCurrentPct] = useState(65);
  const [internalPct, setInternalPct] = useState(72);
  const [externalPct, setExternalPct] = useState(85);
  const [assignmentPct, setAssignmentPct] = useState(80);
  const [targetPct, setTargetPct] = useState(80);
  const [result, setResult] = useState<WhatIfResult | null>(null);

  useEffect(() => {
    apiFetch<{ weightages: typeof weightages }>('/api/dashboard/what-if').then((res) => {
      setWeightages(res.weightages);
    });
  }, [apiFetch]);

  useEffect(() => {
    apiFetch<WhatIfResult>('/api/dashboard/what-if/calculate', {
      method: 'POST',
      body: JSON.stringify({
        currentPercentage: currentPct,
        internalScorePct: internalPct,
        expectedExternalPct: externalPct,
        assignmentScorePct: assignmentPct,
        targetPercentage: targetPct,
      }),
    }).then(setResult);
  }, [apiFetch, currentPct, internalPct, externalPct, assignmentPct, targetPct]);

  const chartData = result
    ? [
        { label: 'Current Baseline', score: currentPct },
        { label: 'Projected Final', score: result.expectedPercentage },
        { label: 'Target Goal', score: targetPct },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">What-If Performance Calculator</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Simulate upcoming examination outcomes using institutional assessment weightages: Internal {weightages.internal}% · External {weightages.external}% · Assignment {weightages.assignment}%
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Controls */}
        <div className="lg:col-span-5 bg-white p-6 rounded-xl border border-slate-200 space-y-4">
          <div className="flex items-center gap-2 text-slate-900 font-display font-semibold">
            <Calculator className="w-4 h-4 text-indigo-600" />
            <span>Hypothetical Assessment Inputs</span>
          </div>

          <div>
            <div className="flex justify-between text-xs font-medium text-slate-700 mb-1">
              <span>Current Overall Percentage</span>
              <span className="font-mono tabular-nums">{currentPct}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={currentPct}
              onChange={(e) => setCurrentPct(Number(e.target.value))}
              className="w-full accent-indigo-600"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs font-medium text-slate-700 mb-1">
              <span>Internal Marks Score ({weightages.internal}% weight)</span>
              <span className="font-mono tabular-nums">{internalPct}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={internalPct}
              onChange={(e) => setInternalPct(Number(e.target.value))}
              className="w-full accent-indigo-600"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs font-medium text-slate-700 mb-1">
              <span>Expected External Exam Score ({weightages.external}% weight)</span>
              <span className="font-mono tabular-nums">{externalPct}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={externalPct}
              onChange={(e) => setExternalPct(Number(e.target.value))}
              className="w-full accent-indigo-600"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs font-medium text-slate-700 mb-1">
              <span>Assignment Score ({weightages.assignment}% weight)</span>
              <span className="font-mono tabular-nums">{assignmentPct}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={assignmentPct}
              onChange={(e) => setAssignmentPct(Number(e.target.value))}
              className="w-full accent-indigo-600"
            />
          </div>

          <div className="pt-2 border-t border-slate-100">
            <label className="block text-xs font-medium text-slate-700 mb-1">Target Final Percentage (%)</label>
            <input
              type="number"
              min={40}
              max={100}
              value={targetPct}
              onChange={(e) => setTargetPct(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
            />
          </div>
        </div>

        {/* Outputs */}
        <div className="lg:col-span-7 space-y-6">
          {result && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="bg-white p-4 rounded-xl border border-slate-200">
                  <div className="text-xs text-slate-500">Projected Final %</div>
                  <div className="font-mono text-2xl font-bold text-indigo-600 mt-1 tabular-nums">
                    {result.expectedPercentage}%
                  </div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200">
                  <div className="text-xs text-slate-500">Predicted Grade</div>
                  <div className="font-mono text-2xl font-bold text-slate-900 mt-1">{result.predictedGrade}</div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200">
                  <div className="text-xs text-slate-500">Change vs Current</div>
                  <div
                    className={`font-mono text-2xl font-bold mt-1 tabular-nums ${
                      result.deltaVsCurrent >= 0 ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {result.deltaVsCurrent >= 0 ? '+' : ''}
                    {result.deltaVsCurrent}%
                  </div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200">
                  <div className="text-xs text-slate-500">Req. External Exam</div>
                  <div
                    className={`font-mono text-2xl font-bold mt-1 tabular-nums ${
                      result.isTargetAchievable ? 'text-slate-900' : 'text-rose-600'
                    }`}
                  >
                    {result.requiredExternalPct}%
                  </div>
                </div>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200">
                <h3 className="font-display font-semibold text-base text-slate-900 mb-2">
                  Target Achievement Analysis
                </h3>
                <p className="text-sm text-slate-600 mb-4">
                  {result.isTargetAchievable
                    ? `To reach your ${targetPct}% target with ${internalPct}% internals and ${assignmentPct}% assignments, you need at least ${Math.max(0, result.requiredExternalPct)}% in the external examination.`
                    : `Reaching ${targetPct}% requires ${result.requiredExternalPct}% in the external exam, which exceeds 100%. Consider raising assignment or internal marks if still open.`}
                </p>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} />
                      <Tooltip />
                      <Bar dataKey="score" name="Percentage %" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
