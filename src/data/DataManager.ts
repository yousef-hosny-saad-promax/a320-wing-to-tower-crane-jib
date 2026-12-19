import { ImportedDataset, SourceMetadata, StationDataPoint } from '../types';
import { DEFAULT_SOURCES, DEFAULT_TABULATED_WING_ROWS } from './SourceRegistry';

const STORAGE_KEY = 'a320_jib_imported_dataset_v1';

export class DataManager {
  private tabulatedRows: StationDataPoint[];
  private importedDataset: ImportedDataset | null = null;

  constructor() {
    this.tabulatedRows = DEFAULT_TABULATED_WING_ROWS.map((r) => ({ ...r }));
    this.loadFromStorage();
  }

  private loadFromStorage() {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as ImportedDataset;
      if (parsed && Array.isArray(parsed.rows) && parsed.rows.length >= 2) {
        this.importedDataset = parsed;
      }
    } catch {
      // Ignore malformed localStorage cache
    }
  }

  private saveToStorage() {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      if (this.importedDataset) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.importedDataset));
      } else {
        window.localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }

  getTabulatedRows(): StationDataPoint[] {
    return this.tabulatedRows;
  }

  setTabulatedRows(rows: StationDataPoint[]) {
    this.tabulatedRows = [...rows].sort((a, b) => a.stationM - b.stationM);
  }

  getImportedDataset(): ImportedDataset | null {
    return this.importedDataset;
  }

  setImportedDataset(dataset: ImportedDataset | null) {
    this.importedDataset = dataset;
    this.saveToStorage();
  }

  getSourceMetadata(sourceId: string): SourceMetadata {
    if (this.importedDataset && this.importedDataset.id === sourceId) {
      return this.importedDataset.metadata;
    }
    return DEFAULT_SOURCES[sourceId] || DEFAULT_SOURCES.illustrative_wing_lift;
  }
}

/**
 * Linearly interpolates a numeric field across sorted station data points.
 */
export function interpolateStationValue(
  rows: StationDataPoint[],
  stationM: number,
  field: 'liftNpm' | 'weightNpm' | 'fuelNpm' | 'windNpm',
): number {
  if (!rows.length) return 0;
  if (stationM <= rows[0].stationM) return rows[0][field] ?? 0;
  const last = rows[rows.length - 1];
  if (stationM >= last.stationM) return last[field] ?? 0;

  for (let i = 0; i < rows.length - 1; i++) {
    const a = rows[i];
    const b = rows[i + 1];
    if (stationM >= a.stationM && stationM <= b.stationM) {
      const span = b.stationM - a.stationM;
      const t = span > 1e-9 ? (stationM - a.stationM) / span : 0;
      const va = a[field] ?? 0;
      const vb = b[field] ?? 0;
      return va + (vb - va) * t;
    }
  }
  return 0;
}
