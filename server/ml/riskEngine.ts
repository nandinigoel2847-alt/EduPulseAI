import { db } from '../db/connection.js';

export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH';
const LABELS: RiskLevel[] = ['LOW', 'MEDIUM', 'HIGH'];

export interface StudentFeatures {
  studentId: number;
  studentCode: string;
  fullName: string;
  departmentCode: string;
  currentSemester: number;
  prevSemPct: number;
  internalPct: number;
  attendancePct: number;
  assignmentPct: number;
  subjectMinPct: number;
  trendDelta: number;
  currentOverallPct: number;
  failedSubjects: number;
  actualLabel: RiskLevel;
}

export interface ModelEvaluation {
  modelName: string;
  accuracy: number;
  precision: number;
  recall: number;
  f1Score: number;
  confusionMatrix: number[][]; // 3x3 [actual][predicted] for LOW, MEDIUM, HIGH
  trainSize: number;
  testSize: number;
}

export interface RiskEngineSummary {
  bestModel: string;
  evaluatedAt: string;
  datasetNote: string;
  totalStudents: number;
  counts: { LOW: number; MEDIUM: number; HIGH: number };
  models: ModelEvaluation[];
}

// ---------- Feature Extraction from SQLite ----------
export function extractStudentFeatures(): StudentFeatures[] {
  const students = db
    .prepare(
      `SELECT st.id, st.student_code, st.full_name, d.code as dept_code, st.current_semester
       FROM Students st
       JOIN Departments d ON st.department_id = d.id
       ORDER BY st.id ASC`
    )
    .all() as Array<{
    id: number;
    student_code: string;
    full_name: string;
    dept_code: string;
    current_semester: number;
  }>;

  const marksStmt = db.prepare(
    `SELECT s.semester_number, m.internal_marks, m.external_marks, m.assignment_marks, m.percentage, m.pass_status,
            sub.max_internal, sub.max_assignment
     FROM Enrollments e
     JOIN Semesters s ON e.semester_id = s.id
     JOIN Subjects sub ON e.subject_id = sub.id
     JOIN Marks m ON m.enrollment_id = e.id
     WHERE e.student_id = ?`
  );

  const attStmt = db.prepare(
    `SELECT COUNT(*) as total,
            SUM(CASE WHEN a.status IN ('PRESENT', 'LATE') THEN 1 ELSE 0 END) as attended
     FROM Attendance a
     JOIN Enrollments e ON a.enrollment_id = e.id
     WHERE e.student_id = ?`
  );

  const assignStmt = db.prepare(
    `SELECT COUNT(*) as total,
            AVG(CASE WHEN max_score > 0 THEN (obtained_score / max_score) * 100 ELSE 0 END) as avg_pct,
            SUM(CASE WHEN submitted_status != 'PENDING' THEN 1 ELSE 0 END) as completed
     FROM Assignments
     WHERE student_id = ?`
  );

  return students.map((st) => {
    const marksRows = marksStmt.all(st.id) as Array<{
      semester_number: number;
      internal_marks: number;
      external_marks: number;
      assignment_marks: number;
      percentage: number;
      pass_status: string;
      max_internal: number;
      max_assignment: number;
    }>;

    const currentRows = marksRows.filter((r) => r.semester_number === st.current_semester);
    const prevRows = marksRows.filter((r) => r.semester_number < st.current_semester);

    const avg = (arr: number[], fallback: number) =>
      arr.length > 0 ? arr.reduce((a, b) => a + b, 0) / arr.length : fallback;

    const currentOverallPct = Number(avg(currentRows.map((r) => r.percentage), 70).toFixed(2));
    const prevSemPct = Number(avg(prevRows.map((r) => r.percentage), currentOverallPct).toFixed(2));
    const internalPct = Number(
      avg(
        currentRows.map((r) => (r.max_internal > 0 ? (r.internal_marks / r.max_internal) * 100 : 70)),
        70
      ).toFixed(2)
    );
    const subjectMinPct =
      currentRows.length > 0 ? Number(Math.min(...currentRows.map((r) => r.percentage)).toFixed(2)) : 70;
    const failedSubjects = currentRows.filter((r) => r.pass_status === 'FAIL').length;
    const trendDelta = Number((currentOverallPct - prevSemPct).toFixed(2));

    const attRow = attStmt.get(st.id) as { total: number; attended: number | null };
    const attendancePct =
      attRow && attRow.total > 0 ? Number((((attRow.attended ?? 0) / attRow.total) * 100).toFixed(2)) : 82;

    const assignRow = assignStmt.get(st.id) as { total: number; avg_pct: number | null; completed: number | null };
    const assignmentPct =
      assignRow && assignRow.total > 0
        ? Number(((assignRow.avg_pct ?? 75) * 0.6 + ((assignRow.completed ?? 0) / assignRow.total) * 40).toFixed(2))
        : 75;

    // Ground truth risk label derived from academic outcomes (for supervised training & out-of-sample evaluation)
    let actualLabel: RiskLevel = 'LOW';
    if (failedSubjects >= 1 || attendancePct < 70 || currentOverallPct < 55 || (trendDelta <= -12 && currentOverallPct < 65)) {
      actualLabel = 'HIGH';
    } else if (attendancePct < 78 || currentOverallPct < 70 || subjectMinPct < 55 || trendDelta <= -6) {
      actualLabel = 'MEDIUM';
    }

    return {
      studentId: st.id,
      studentCode: st.student_code,
      fullName: st.full_name,
      departmentCode: st.dept_code,
      currentSemester: st.current_semester,
      prevSemPct,
      internalPct,
      attendancePct,
      assignmentPct,
      subjectMinPct,
      trendDelta,
      currentOverallPct,
      failedSubjects,
      actualLabel,
    };
  });
}

function toVector(f: StudentFeatures): number[] {
  return [f.prevSemPct, f.internalPct, f.attendancePct, f.assignmentPct, f.subjectMinPct, f.trendDelta];
}

// ---------- Stratified Deterministic Train/Test Split ----------
function stratifiedSplit(data: StudentFeatures[], trainRatio = 0.75) {
  const train: StudentFeatures[] = [];
  const test: StudentFeatures[] = [];
  for (const lbl of LABELS) {
    const bucket = data.filter((d) => d.actualLabel === lbl);
    // Deterministic shuffle via linear congruential hash on studentId
    bucket.sort((a, b) => ((a.studentId * 2654435761) % 997) - ((b.studentId * 2654435761) % 997));
    const splitIdx = Math.max(1, Math.floor(bucket.length * trainRatio));
    train.push(...bucket.slice(0, splitIdx));
    test.push(...bucket.slice(splitIdx));
  }
  return { train, test };
}

// ---------- Feature Standardization ----------
function fitScaler(X: number[][]) {
  const dims = X[0].length;
  const mean = Array(dims).fill(0);
  const std = Array(dims).fill(1);
  for (const row of X) {
    for (let j = 0; j < dims; j++) mean[j] += row[j];
  }
  for (let j = 0; j < dims; j++) mean[j] /= X.length || 1;
  for (const row of X) {
    for (let j = 0; j < dims; j++) std[j] += (row[j] - mean[j]) ** 2;
  }
  for (let j = 0; j < dims; j++) std[j] = Math.sqrt(std[j] / (X.length || 1)) || 1;
  return { mean, std };
}

function transformX(X: number[][], scaler: { mean: number[]; std: number[] }): number[][] {
  return X.map((row) => row.map((v, j) => (v - scaler.mean[j]) / scaler.std[j]));
}

// ---------- Model 1: Multiclass Logistic Regression (One-vs-Rest GD) ----------
class LogisticRegressionModel {
  weights: number[][] = [];
  biases: number[] = [0, 0, 0];
  scaler = { mean: [] as number[], std: [] as number[] };

  fit(rawX: number[][], y: number[]) {
    this.scaler = fitScaler(rawX);
    const X = transformX(rawX, this.scaler);
    const n = X.length;
    const d = X[0].length;
    this.weights = [Array(d).fill(0), Array(d).fill(0), Array(d).fill(0)];
    this.biases = [0, 0, 0];
    const lr = 0.15;
    const l2 = 0.01;
    const epochs = 250;

    for (let c = 0; c < 3; c++) {
      const w = this.weights[c];
      let b = 0;
      for (let ep = 0; ep < epochs; ep++) {
        const gradW = Array(d).fill(0);
        let gradB = 0;
        for (let i = 0; i < n; i++) {
          const z = w.reduce((acc, wj, j) => acc + wj * X[i][j], b);
          const p = 1 / (1 + Math.exp(-Math.max(-20, Math.min(20, z))));
          const target = y[i] === c ? 1 : 0;
          const err = p - target;
          for (let j = 0; j < d; j++) gradW[j] += err * X[i][j];
          gradB += err;
        }
        for (let j = 0; j < d; j++) w[j] -= lr * (gradW[j] / n + l2 * w[j]);
        b -= lr * (gradB / n);
      }
      this.biases[c] = b;
    }
  }

  predictProba(rawX: number[][]): number[][] {
    const X = transformX(rawX, this.scaler);
    return X.map((row) => {
      const rawScores = [0, 1, 2].map((c) => {
        const z = this.weights[c].reduce((acc, wj, j) => acc + wj * row[j], this.biases[c]);
        return 1 / (1 + Math.exp(-Math.max(-20, Math.min(20, z))));
      });
      const sum = rawScores.reduce((a, b) => a + b, 0) || 1;
      return rawScores.map((s) => s / sum);
    });
  }
}

// ---------- Model 2: CART Decision Tree Classifier (Gini Impurity) ----------
interface TreeNode {
  leaf: boolean;
  probs: number[];
  featureIdx?: number;
  threshold?: number;
  left?: TreeNode;
  right?: TreeNode;
}

class DecisionTreeModel {
  root: TreeNode = { leaf: true, probs: [1, 0, 0] };

  constructor(private maxDepth = 4, private minSamples = 3, private featureSubset?: number[]) {}

  private gini(indices: number[], y: number[]): number {
    if (indices.length === 0) return 0;
    const counts = [0, 0, 0];
    for (const idx of indices) counts[y[idx]]++;
    let imp = 1;
    for (const c of counts) {
      const p = c / indices.length;
      imp -= p * p;
    }
    return imp;
  }

  private probsOf(indices: number[], y: number[]): number[] {
    const counts = [0, 0, 0];
    for (const idx of indices) counts[y[idx]]++;
    const total = indices.length || 1;
    return counts.map((c) => c / total);
  }

  private build(X: number[][], y: number[], indices: number[], depth: number): TreeNode {
    const probs = this.probsOf(indices, y);
    const pure = probs.some((p) => p === 1);
    if (depth >= this.maxDepth || indices.length < this.minSamples || pure) {
      return { leaf: true, probs };
    }

    const parentGini = this.gini(indices, y);
    let bestGain = 0;
    let bestFeat = -1;
    let bestThresh = 0;
    let bestLeft: number[] = [];
    let bestRight: number[] = [];

    const dims = this.featureSubset ?? Array.from({ length: X[0].length }, (_, i) => i);

    for (const fIdx of dims) {
      const vals = Array.from(new Set(indices.map((i) => X[i][fIdx]))).sort((a, b) => a - b);
      for (let v = 0; v < vals.length - 1; v++) {
        const thresh = (vals[v] + vals[v + 1]) / 2;
        const left: number[] = [];
        const right: number[] = [];
        for (const idx of indices) {
          if (X[idx][fIdx] <= thresh) left.push(idx);
          else right.push(idx);
        }
        if (left.length === 0 || right.length === 0) continue;
        const weightedGini =
          (left.length / indices.length) * this.gini(left, y) +
          (right.length / indices.length) * this.gini(right, y);
        const gain = parentGini - weightedGini;
        if (gain > bestGain) {
          bestGain = gain;
          bestFeat = fIdx;
          bestThresh = thresh;
          bestLeft = left;
          bestRight = right;
        }
      }
    }

    if (bestFeat === -1 || bestGain <= 1e-6) {
      return { leaf: true, probs };
    }

    return {
      leaf: false,
      probs,
      featureIdx: bestFeat,
      threshold: bestThresh,
      left: this.build(X, y, bestLeft, depth + 1),
      right: this.build(X, y, bestRight, depth + 1),
    };
  }

  fit(X: number[][], y: number[]) {
    const indices = Array.from({ length: X.length }, (_, i) => i);
    this.root = this.build(X, y, indices, 0);
  }

  private predictRow(row: number[], node: TreeNode): number[] {
    if (node.leaf || node.featureIdx === undefined || node.threshold === undefined) {
      return node.probs;
    }
    return row[node.featureIdx] <= node.threshold
      ? this.predictRow(row, node.left!)
      : this.predictRow(row, node.right!);
  }

  predictProba(X: number[][]): number[][] {
    return X.map((row) => this.predictRow(row, this.root));
  }
}

// ---------- Model 3: Random Forest Classifier (15 Bootstrapped Trees) ----------
class RandomForestModel {
  trees: DecisionTreeModel[] = [];

  fit(X: number[][], y: number[]) {
    this.trees = [];
    const n = X.length;
    const d = X[0].length;
    let seed = 1337;
    const nextRand = () => {
      seed = (1664525 * seed + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };

    for (let t = 0; t < 15; t++) {
      const bootX: number[][] = [];
      const bootY: number[] = [];
      for (let i = 0; i < n; i++) {
        const idx = Math.floor(nextRand() * n);
        bootX.push(X[idx]);
        bootY.push(y[idx]);
      }
      // Subsample 4 out of 6 features per tree
      const allFeats = Array.from({ length: d }, (_, i) => i);
      allFeats.sort(() => nextRand() - 0.5);
      const featSubset = allFeats.slice(0, 4);

      const tree = new DecisionTreeModel(4, 3, featSubset);
      tree.fit(bootX, bootY);
      this.trees.push(tree);
    }
  }

  predictProba(X: number[][]): number[][] {
    const allProbs = this.trees.map((tree) => tree.predictProba(X));
    return X.map((_, i) => {
      const avg = [0, 0, 0];
      for (const treeProbs of allProbs) {
        avg[0] += treeProbs[i][0];
        avg[1] += treeProbs[i][1];
        avg[2] += treeProbs[i][2];
      }
      const m = this.trees.length || 1;
      return [avg[0] / m, avg[1] / m, avg[2] / m];
    });
  }
}

// ---------- Evaluation Metrics (Accuracy, Macro Precision, Recall, F1, 3x3 Confusion Matrix) ----------
function evaluatePredictions(
  modelName: string,
  yTrue: number[],
  probs: number[][],
  trainSize: number
): ModelEvaluation {
  const cm = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  let correct = 0;
  for (let i = 0; i < yTrue.length; i++) {
    const p = probs[i];
    const pred = p.indexOf(Math.max(...p));
    cm[yTrue[i]][pred]++;
    if (pred === yTrue[i]) correct++;
  }

  const accuracy = yTrue.length > 0 ? correct / yTrue.length : 0;
  let precSum = 0;
  let recSum = 0;
  let f1Sum = 0;
  let activeClasses = 0;

  for (let c = 0; c < 3; c++) {
    const tp = cm[c][c];
    const fp = cm[0][c] + cm[1][c] + cm[2][c] - tp;
    const fn = cm[c][0] + cm[c][1] + cm[c][2] - tp;
    const support = cm[c][0] + cm[c][1] + cm[c][2];
    if (support === 0) continue;
    activeClasses++;
    const prec = tp + fp > 0 ? tp / (tp + fp) : 0;
    const rec = tp + fn > 0 ? tp / (tp + fn) : 0;
    const f1 = prec + rec > 0 ? (2 * prec * rec) / (prec + rec) : 0;
    precSum += prec;
    recSum += rec;
    f1Sum += f1;
  }

  const div = activeClasses || 1;
  return {
    modelName,
    accuracy: Number((accuracy * 100).toFixed(1)),
    precision: Number(((precSum / div) * 100).toFixed(1)),
    recall: Number(((recSum / div) * 100).toFixed(1)),
    f1Score: Number(((f1Sum / div) * 100).toFixed(1)),
    confusionMatrix: cm,
    trainSize,
    testSize: yTrue.length,
  };
}

function buildContributingFactors(f: StudentFeatures): string[] {
  const factors: string[] = [];
  if (f.attendancePct < 75) {
    factors.push(`Attendance at ${f.attendancePct.toFixed(1)}% is below the 75% critical threshold.`);
  } else if (f.attendancePct < 85) {
    factors.push(`Attendance at ${f.attendancePct.toFixed(1)}% is in the warning band (75%–84%).`);
  }
  if (f.failedSubjects > 0) {
    factors.push(`${f.failedSubjects} current subject(s) below passing marks (<40%).`);
  }
  if (f.subjectMinPct < 60) {
    factors.push(`Lowest subject score (${f.subjectMinPct.toFixed(1)}%) pulls down overall readiness.`);
  }
  if (f.trendDelta <= -5) {
    factors.push(`Performance declined by ${Math.abs(f.trendDelta).toFixed(1)} pts vs previous semester.`);
  } else if (f.trendDelta >= 5) {
    factors.push(`Positive momentum: +${f.trendDelta.toFixed(1)} pts improvement vs previous semester.`);
  }
  if (f.assignmentPct < 70) {
    factors.push(`Assignment completion & score (${f.assignmentPct.toFixed(1)}%) needs consistency.`);
  }
  if (factors.length === 0) {
    factors.push(`Consistent internal (${f.internalPct.toFixed(1)}%) and attendance (${f.attendancePct.toFixed(1)}%) metrics.`);
  }
  return factors;
}

let cachedSummary: RiskEngineSummary | null = null;

export function runRiskPredictionPipeline(): RiskEngineSummary {
  const features = extractStudentFeatures();
  if (features.length < 12) {
    throw new Error('Insufficient student records for ML training.');
  }

  const { train, test } = stratifiedSplit(features, 0.75);
  const trainX = train.map(toVector);
  const trainY = train.map((f) => LABELS.indexOf(f.actualLabel));
  const testX = test.map(toVector);
  const testY = test.map((f) => LABELS.indexOf(f.actualLabel));

  const lr = new LogisticRegressionModel();
  lr.fit(trainX, trainY);
  const lrEval = evaluatePredictions('Logistic Regression', testY, lr.predictProba(testX), train.length);

  const dt = new DecisionTreeModel(4, 3);
  dt.fit(trainX, trainY);
  const dtEval = evaluatePredictions('Decision Tree', testY, dt.predictProba(testX), train.length);

  const rf = new RandomForestModel();
  rf.fit(trainX, trainY);
  const rfEval = evaluatePredictions('Random Forest', testY, rf.predictProba(testX), train.length);

  const models = [rfEval, dtEval, lrEval].sort((a, b) => b.f1Score - a.f1Score);
  const bestModelName = models[0].modelName;
  const bestModel = bestModelName === 'Random Forest' ? rf : bestModelName === 'Decision Tree' ? dt : lr;

  // Predict on all students using the best validated model
  const allX = features.map(toVector);
  const allProbs = bestModel.predictProba(allX);

  const counts = { LOW: 0, MEDIUM: 0, HIGH: 0 };

  const persistTx = db.transaction(() => {
    db.prepare('DELETE FROM Risk_Predictions').run();
    const insertPred = db.prepare(
      `INSERT INTO Risk_Predictions (student_id, model_name, risk_level, probability_low, probability_medium, probability_high, contributing_factors, is_demo_estimate)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
    );

    features.forEach((f, idx) => {
      const probs = allProbs[idx];
      const predIdx = probs.indexOf(Math.max(...probs));
      const riskLevel = LABELS[predIdx];
      counts[riskLevel]++;
      const factors = buildContributingFactors(f);
      insertPred.run(
        f.studentId,
        bestModelName,
        riskLevel,
        Number(probs[0].toFixed(4)),
        Number(probs[1].toFixed(4)),
        Number(probs[2].toFixed(4)),
        JSON.stringify(factors)
      );
    });
  });

  persistTx();

  cachedSummary = {
    bestModel: bestModelName,
    evaluatedAt: new Date().toISOString(),
    datasetNote:
      'Models trained on a stratified 75% sample and evaluated strictly on the held-out 25% test set using demonstration student records. Predictions are statistical estimates, not guaranteed academic outcomes.',
    totalStudents: features.length,
    counts,
    models,
  };

  return cachedSummary;
}

export function getRiskSummary(): RiskEngineSummary {
  if (!cachedSummary) {
    return runRiskPredictionPipeline();
  }
  return cachedSummary;
}
