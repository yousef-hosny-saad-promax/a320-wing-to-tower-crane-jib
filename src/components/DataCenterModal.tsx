import React, { useState } from 'react';
import { ImportedDataset, ProvenanceLabel, SourceMetadata, StationDataPoint } from '../types';
import { exportRowsToCSV, parseCSVDataset, parseJSONDataset } from '../data/DataImporter';
import { DEFAULT_SOURCES, SAMPLE_CSV_TEMPLATE } from '../data/SourceRegistry';
import { validateStationData } from '../data/DataValidator';
import { X, Upload, Download, AlertCircle, CheckCircle2, FileText } from 'lucide-react';

interface DataCenterModalProps {
  isOpen: boolean;
  onClose: () => void;
  tabulatedRows: StationDataPoint[];
  onSaveTabulated: (rows: StationDataPoint[]) => void;
  importedDataset: ImportedDataset | null;
  onApplyImported: (dataset: ImportedDataset | null) => void;
}

export const DataCenterModal: React.FC<DataCenterModalProps> = ({
  isOpen,
  onClose,
  tabulatedRows,
  onSaveTabulated,
  importedDataset,
  onApplyImported,
}) => {
  const [activeTab, setActiveTab] = useState<'import' | 'table' | 'registry'>('import');
  const [rawText, setRawText] = useState(SAMPLE_CSV_TEMPLATE);
  const [metaDraft, setMetaDraft] = useState<Partial<SourceMetadata>>({
    title: importedDataset?.metadata.title || 'Custom Spanwise Load Dataset',
    issuingOrganization: importedDataset?.metadata.issuingOrganization || 'User Provided',
    documentReference: importedDataset?.metadata.documentReference || 'USER-REF-001',
    revisionNumber: importedDataset?.metadata.revisionNumber || '1.0',
    revisionDate: importedDataset?.metadata.revisionDate || new Date().toISOString().slice(0, 10),
    variant: importedDataset?.metadata.variant || 'A320-200 (User Specified)',
    msn: importedDataset?.metadata.msn || '',
    pageNumber: importedDataset?.metadata.pageNumber || '',
    tableOrFigure: importedDataset?.metadata.tableOrFigure || '',
    units: 'm, N/m',
    provenance: 'USER IMPORTED DATA' as ProvenanceLabel,
  });
  const [editableRows, setEditableRows] = useState<StationDataPoint[]>(tabulatedRows);
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'error' | 'warn';
    messages: string[];
  } | null>(null);

  if (!isOpen) return null;

  const handleImportText = () => {
    const trimmed = rawText.trim();
    const res = trimmed.startsWith('{') || trimmed.startsWith('[')
      ? parseJSONDataset(trimmed)
      : parseCSVDataset(trimmed, metaDraft);

    if (!res.report.isValid || !res.dataset) {
      setFeedback({ type: 'error', messages: res.report.errors });
      return;
    }

    onApplyImported(res.dataset);
    setEditableRows(res.dataset.rows);
    if (res.report.warnings.length > 0) {
      setFeedback({
        type: 'warn',
        messages: [
          `Imported ${res.dataset.rows.length} stations (${res.dataset.metadata.provenance}).`,
          ...res.report.warnings,
        ],
      });
    } else {
      setFeedback({
        type: 'ok',
        messages: [
          `Imported ${res.dataset.rows.length} stations and activated as "${res.dataset.metadata.provenance}".`,
        ],
      });
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRawText(reader.result);
        setFeedback({
          type: 'ok',
          messages: [`Loaded file "${file.name}". Review metadata and click "Validate & Apply Dataset".`],
        });
      }
    };
    reader.readAsText(file);
  };

  const handleSaveManualTable = () => {
    const report = validateStationData(editableRows);
    if (!report.isValid) {
      setFeedback({ type: 'error', messages: report.errors });
      return;
    }
    onSaveTabulated(report.cleanedRows);
    setFeedback({
      type: report.warnings.length ? 'warn' : 'ok',
      messages: [
        `Saved ${report.cleanedRows.length} editable station rows.`,
        ...report.warnings,
      ],
    });
  };

  const handleDownloadCSV = () => {
    const csv = exportRowsToCSV(editableRows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'a320_spanwise_stations_si.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const updateRowCell = (idx: number, field: keyof StationDataPoint, value: string) => {
    const num = Number(value);
    setEditableRows((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: Number.isFinite(num) ? num : 0 } : row)),
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="A320 Engineering Data Center"
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
    >
      <div className="bg-[#0F151D] border border-[#243040] rounded-lg w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden text-xs">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#1C2633]">
          <div>
            <h2 className="font-display text-lg font-semibold tracking-wide text-slate-100">
              A320 Engineering Data Center
            </h2>
            <p className="text-[11px] text-slate-400">
              Data provenance tracking, CSV/JSON spanwise import, and unit validation. Built-in curves are illustrative only.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close data center"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-100 p-1.5 rounded hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Integrity Warning Strip */}
        <div className="bg-amber-950/35 border-b border-amber-700/40 px-5 py-2 text-[11px] text-amber-200">
          Critical Integrity Rule: Never label illustrative or synthetic numbers as official Airbus data. Only authorized user-imported documentation should be tagged <span className="font-mono-num">OFFICIAL SOURCE DATA</span>.
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 px-5 pt-3 border-b border-[#1C2633]">
          {[
            { id: 'import', label: 'CSV / JSON Import' },
            { id: 'table', label: 'Editable Station Table' },
            { id: 'registry', label: 'Source Registry' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`px-3 py-2 text-[11px] font-medium border-b-2 transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? 'border-cyan-400 text-cyan-200'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Feedback banner */}
        {feedback && (
          <div
            className={`mx-5 mt-3 px-3 py-2 rounded border flex items-start gap-2 text-[11px] ${
              feedback.type === 'error'
                ? 'bg-rose-950/50 border-rose-700/50 text-rose-200'
                : feedback.type === 'warn'
                  ? 'bg-amber-950/40 border-amber-700/50 text-amber-200'
                  : 'bg-emerald-950/40 border-emerald-700/50 text-emerald-200'
            }`}
          >
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <div className="space-y-0.5">
              {feedback.messages.map((m, i) => (
                <div key={i}>{m}</div>
              ))}
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {activeTab === 'import' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label htmlFor="csv-input" className="font-medium text-slate-200">
                    Spanwise Table (CSV or JSON)
                  </label>
                  <label className="flex items-center gap-1.5 text-cyan-400 hover:text-cyan-300 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload File</span>
                    <input
                      type="file"
                      accept=".csv,.json,.txt"
                      onChange={handleFileUpload}
                      className="sr-only"
                    />
                  </label>
                </div>
                <textarea
                  id="csv-input"
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  rows={12}
                  className="w-full bg-[#0B0F14] border border-[#243040] rounded p-2.5 font-mono-num text-[11px] text-slate-200 focus:border-cyan-500 outline-none"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleImportText}
                    className="px-4 py-2 rounded bg-cyan-600 hover:bg-cyan-500 text-white font-medium cursor-pointer"
                  >
                    Validate & Apply Dataset
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadCSV}
                    className="flex items-center gap-1.5 px-3 py-2 rounded bg-[#0B0F14] border border-[#243040] text-slate-300 hover:text-white cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Export CSV
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                <h3 className="font-medium text-slate-200">Document Source Metadata</h3>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="col-span-2">
                    <label className="block text-[10px] text-slate-400 mb-1">Dataset Title</label>
                    <input
                      value={metaDraft.title || ''}
                      onChange={(e) => setMetaDraft((m) => ({ ...m, title: e.target.value }))}
                      className="w-full bg-[#0B0F14] border border-[#243040] rounded px-2 py-1.5 text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">Issuing Organization</label>
                    <input
                      value={metaDraft.issuingOrganization || ''}
                      onChange={(e) =>
                        setMetaDraft((m) => ({ ...m, issuingOrganization: e.target.value }))
                      }
                      className="w-full bg-[#0B0F14] border border-[#243040] rounded px-2 py-1.5 text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">Document Reference #</label>
                    <input
                      value={metaDraft.documentReference || ''}
                      onChange={(e) =>
                        setMetaDraft((m) => ({ ...m, documentReference: e.target.value }))
                      }
                      className="w-full bg-[#0B0F14] border border-[#243040] rounded px-2 py-1.5 text-slate-100 font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">Revision / Date</label>
                    <input
                      value={metaDraft.revisionNumber || ''}
                      onChange={(e) =>
                        setMetaDraft((m) => ({ ...m, revisionNumber: e.target.value }))
                      }
                      className="w-full bg-[#0B0F14] border border-[#243040] rounded px-2 py-1.5 text-slate-100 font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">A320 Variant / MSN</label>
                    <input
                      value={metaDraft.variant || ''}
                      onChange={(e) => setMetaDraft((m) => ({ ...m, variant: e.target.value }))}
                      className="w-full bg-[#0B0F14] border border-[#243040] rounded px-2 py-1.5 text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">Page / Table #</label>
                    <input
                      value={metaDraft.pageNumber || ''}
                      onChange={(e) => setMetaDraft((m) => ({ ...m, pageNumber: e.target.value }))}
                      placeholder="e.g. p.42 Table 3.2"
                      className="w-full bg-[#0B0F14] border border-[#243040] rounded px-2 py-1.5 text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">Provenance Label</label>
                    <select
                      value={metaDraft.provenance || 'USER IMPORTED DATA'}
                      onChange={(e) =>
                        setMetaDraft((m) => ({ ...m, provenance: e.target.value as ProvenanceLabel }))
                      }
                      className="w-full bg-[#0B0F14] border border-[#243040] rounded px-2 py-1.5 text-slate-100"
                    >
                      <option value="USER IMPORTED DATA">USER IMPORTED DATA</option>
                      <option value="OFFICIAL SOURCE DATA">OFFICIAL SOURCE DATA</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'table' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-slate-400 text-[11px]">
                  Edit spanwise tabulated stations (SI units). Solver linearly interpolates between stations.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setEditableRows((rows) => [
                        ...rows,
                        {
                          stationM: (rows[rows.length - 1]?.stationM ?? 0) + 1,
                          liftNpm: 0,
                          weightNpm: 0,
                          fuelNpm: 0,
                          windNpm: 0,
                        },
                      ])
                    }
                    className="px-3 py-1.5 rounded bg-[#0B0F14] border border-[#243040] text-slate-200 hover:border-cyan-500 cursor-pointer"
                  >
                    Add Station Row
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveManualTable}
                    className="px-4 py-1.5 rounded bg-cyan-600 hover:bg-cyan-500 text-white font-medium cursor-pointer"
                  >
                    Save Table
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto border border-[#1C2633] rounded">
                <table className="w-full text-left border-collapse font-mono-num text-[11px]">
                  <thead className="bg-[#0B0F14] text-slate-400 border-b border-[#1C2633]">
                    <tr>
                      <th className="py-2 px-3">Span Station (m)</th>
                      <th className="py-2 px-3">Lift q_L (N/m)</th>
                      <th className="py-2 px-3">Dead Weight (N/m)</th>
                      <th className="py-2 px-3">Fuel Load (N/m)</th>
                      <th className="py-2 px-3">Lateral Wind (N/m)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1C2633]">
                    {editableRows.map((row, i) => (
                      <tr key={i} className="hover:bg-[#131B25]">
                        {(['stationM', 'liftNpm', 'weightNpm', 'fuelNpm', 'windNpm'] as const).map(
                          (field) => (
                            <td key={field} className="p-1.5">
                              <input
                                type="number"
                                step="any"
                                value={row[field] ?? 0}
                                onChange={(e) => updateRowCell(i, field, e.target.value)}
                                className="w-full bg-[#0B0F14] border border-[#1C2633] rounded px-2 py-1 text-slate-100 focus:border-cyan-500 outline-none"
                              />
                            </td>
                          ),
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'registry' && (
            <div className="space-y-2.5">
              {importedDataset && (
                <div className="bg-[#0B0F14] border border-sky-700/50 rounded p-3 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-100 flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-sky-400" />
                      {importedDataset.metadata.title}
                    </span>
                    <span className="font-mono-num text-[10px] text-sky-400">
                      {importedDataset.metadata.provenance}
                    </span>
                  </div>
                  <div className="text-slate-400">
                    {importedDataset.metadata.issuingOrganization} · Ref {importedDataset.metadata.documentReference} · {importedDataset.rows.length} stations
                  </div>
                  <button
                    type="button"
                    onClick={() => onApplyImported(null)}
                    className="text-rose-400 hover:text-rose-300 text-[10px] mt-1 cursor-pointer"
                  >
                    Remove Imported Dataset
                  </button>
                </div>
              )}

              {Object.values(DEFAULT_SOURCES).map((src) => (
                <div key={src.id} className="bg-[#0B0F14] border border-[#1C2633] rounded p-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-200">{src.title}</span>
                    <span
                      className={`font-mono-num text-[10px] shrink-0 ${
                        src.provenance === 'CALCULATED VALUE' ? 'text-cyan-400' : 'text-amber-300'
                      }`}
                    >
                      {src.provenance}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {src.issuingOrganization} · {src.documentReference} · Units: {src.units}
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">{src.description}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
