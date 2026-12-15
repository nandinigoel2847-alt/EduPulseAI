import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Upload } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface ImportResult {
  totalRows: number;
  importedCount: number;
  updatedCount: number;
  errorCount: number;
  errors: Array<{ row: number; reason: string }>;
}

export function DataImportPage() {
  const { apiFetch, downloadFile } = useAuth();
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    setError(null);
    setResult(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await apiFetch<ImportResult>('/api/data/import', {
        method: 'POST',
        body: formData,
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Data Import & Export Center</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Upload CSV or Excel datasets with automated schema validation, duplicate detection, and missing-value diagnostics.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Upload Dataset */}
        <form onSubmit={handleUpload} className="bg-white p-6 rounded-xl border border-slate-200 space-y-4">
          <div className="flex items-center gap-2 text-slate-900 font-display font-semibold">
            <Upload className="w-4 h-4 text-indigo-600" />
            <span>Import Academic Dataset (CSV / XLSX)</span>
          </div>
          <p className="text-xs text-slate-500">
            Required columns: <code className="font-mono">student_code, full_name, email, department_code, semester, subject_code, internal_marks, external_marks, assignment_marks</code>
          </p>

          <input
            type="file"
            accept=".csv,.xlsx,.xls"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="block w-full text-sm text-slate-600 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100"
          />

          <button
            type="submit"
            disabled={!file || uploading}
            className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg disabled:opacity-50"
          >
            {uploading ? 'Validating & Importing...' : 'Validate & Import Dataset'}
          </button>

          {error && <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700">{error}</div>}
        </form>

        {/* Templates & Processed Exports */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 space-y-4">
          <div className="flex items-center gap-2 text-slate-900 font-display font-semibold">
            <FileSpreadsheet className="w-4 h-4 text-indigo-600" />
            <span>Templates & Processed Dataset Exports</span>
          </div>
          <p className="text-xs text-slate-500">
            Download sample import templates or export the entire normalized academic dataset for institutional backup.
          </p>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              onClick={() => downloadFile('/api/data/template?format=csv', 'edupulse_import_template.csv')}
              className="flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              <Download className="w-4 h-4 text-indigo-600" />
              <span>CSV Template</span>
            </button>
            <button
              onClick={() => downloadFile('/api/data/template?format=xlsx', 'edupulse_import_template.xlsx')}
              className="flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              <Download className="w-4 h-4 text-indigo-600" />
              <span>Excel Template</span>
            </button>
            <button
              onClick={() => downloadFile('/api/data/export?format=csv', 'edupulse_processed_dataset.csv')}
              className="flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
            >
              <Download className="w-4 h-4" />
              <span>Export All CSV</span>
            </button>
            <button
              onClick={() => downloadFile('/api/data/export?format=xlsx', 'edupulse_processed_dataset.xlsx')}
              className="flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
            >
              <Download className="w-4 h-4" />
              <span>Export All Excel</span>
            </button>
          </div>
        </div>
      </div>

      {/* Validation Results */}
      {result && (
        <div className="bg-white p-6 rounded-xl border border-slate-200 space-y-4">
          <div className="flex items-center gap-2 font-display font-semibold text-slate-900">
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            <span>Import Validation Summary</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 font-mono tabular-nums">
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
              <div className="text-xs text-slate-500">Rows Scanned</div>
              <div className="text-xl font-bold text-slate-900">{result.totalRows}</div>
            </div>
            <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-200">
              <div className="text-xs text-emerald-700">New Students</div>
              <div className="text-xl font-bold text-emerald-800">{result.importedCount}</div>
            </div>
            <div className="p-3 bg-indigo-50 rounded-lg border border-indigo-200">
              <div className="text-xs text-indigo-700">Updated Marks</div>
              <div className="text-xl font-bold text-indigo-800">{result.updatedCount}</div>
            </div>
            <div className="p-3 bg-rose-50 rounded-lg border border-rose-200">
              <div className="text-xs text-rose-700">Validation Errors</div>
              <div className="text-xl font-bold text-rose-800">{result.errorCount}</div>
            </div>
          </div>

          {result.errors.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-700">
                <AlertTriangle className="w-4 h-4" />
                <span>Row-Level Validation & Duplicate Issues</span>
              </div>
              <div className="max-h-48 overflow-y-auto border border-rose-200 rounded-lg divide-y divide-rose-100 text-xs">
                {result.errors.map((e, idx) => (
                  <div key={idx} className="px-3 py-2 flex items-center gap-3 text-rose-800">
                    <span className="font-mono font-semibold">Row {e.row}</span>
                    <span>{e.reason}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
