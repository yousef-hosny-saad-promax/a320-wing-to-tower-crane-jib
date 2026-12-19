import { ImportedDataset, SourceMetadata, StationDataPoint } from '../types';
import { validateStationData, ValidationReport } from './DataValidator';

export interface ImportResult {
  dataset: ImportedDataset | null;
  report: ValidationReport;
}

function normalizeHeader(header: string): string {
  return header.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Parses CSV text with flexible column header matching for engineering stations.
 */
export function parseCSVDataset(
  csvText: string,
  metadata: Partial<SourceMetadata> = {},
): ImportResult {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));

  if (lines.length < 3) {
    return {
      dataset: null,
      report: {
        isValid: false,
        errors: ['CSV must include a header row and at least 2 numeric data rows.'],
        warnings: [],
        cleanedRows: [],
      },
    };
  }

  const headers = lines[0].split(',').map(normalizeHeader);
  const findIdx = (candidates: string[]) =>
    headers.findIndex((h) => candidates.some((c) => h.includes(c)));

  const stationIdx = findIdx(['station', 'span', 'ym', 'pos', 'distance']);
  const liftIdx = findIdx(['lift', 'ql', 'aero']);
  const weightIdx = findIdx(['weight', 'dead', 'qw', 'struct', 'mass']);
  const fuelIdx = findIdx(['fuel', 'qf']);
  const windIdx = findIdx(['wind', 'lat', 'gust']);
  const chordIdx = findIdx(['chord']);
  const eiIdx = findIdx(['ei', 'flexural', 'stiffness']);
  const gjIdx = findIdx(['gj', 'torsion']);

  if (stationIdx === -1) {
    return {
      dataset: null,
      report: {
        isValid: false,
        errors: ['CSV header must contain a span station column (e.g., "station_m" or "Span Station (m)").'],
        warnings: [],
        cleanedRows: [],
      },
    };
  }

  const rawRows: Partial<StationDataPoint>[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    const parseNum = (idx: number) => {
      if (idx < 0 || idx >= cols.length || cols[idx] === '') return NaN;
      return Number(cols[idx]);
    };

    rawRows.push({
      stationM: parseNum(stationIdx),
      liftNpm: liftIdx >= 0 ? parseNum(liftIdx) : 0,
      weightNpm: weightIdx >= 0 ? parseNum(weightIdx) : 0,
      fuelNpm: fuelIdx >= 0 ? parseNum(fuelIdx) : 0,
      windNpm: windIdx >= 0 ? parseNum(windIdx) : 0,
      chordM: chordIdx >= 0 ? parseNum(chordIdx) : undefined,
      eiNm2: eiIdx >= 0 ? parseNum(eiIdx) : undefined,
      gjNm2: gjIdx >= 0 ? parseNum(gjIdx) : undefined,
    });
  }

  const report = validateStationData(rawRows);
  if (!report.isValid) {
    return { dataset: null, report };
  }

  const fullMeta: SourceMetadata = {
    id: metadata.id || `imported_${Date.now()}`,
    title: metadata.title || 'User Imported CSV Load Distribution',
    issuingOrganization: metadata.issuingOrganization || 'User Provided',
    documentReference: metadata.documentReference || 'USER-CSV-IMPORT',
    revisionNumber: metadata.revisionNumber || '1.0',
    revisionDate: metadata.revisionDate || new Date().toISOString().slice(0, 10),
    variant: metadata.variant || 'Unspecified',
    msn: metadata.msn || '',
    pageNumber: metadata.pageNumber || '',
    tableOrFigure: metadata.tableOrFigure || '',
    units: metadata.units || 'm, N/m',
    description:
      metadata.description ||
      'Imported spanwise load station data. Verify official provenance before treating as certified values.',
    provenance: metadata.provenance === 'OFFICIAL SOURCE DATA' ? 'OFFICIAL SOURCE DATA' : 'USER IMPORTED DATA',
  };

  return {
    dataset: {
      id: fullMeta.id,
      metadata: fullMeta,
      rows: report.cleanedRows,
      warnings: report.warnings,
    },
    report,
  };
}

/**
 * Parses JSON dataset containing optional metadata and rows array.
 */
export function parseJSONDataset(jsonText: string): ImportResult {
  try {
    const parsed = JSON.parse(jsonText);
    const rowsArray: Partial<StationDataPoint>[] = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed.rows)
        ? parsed.rows
        : [];
    const meta: Partial<SourceMetadata> = !Array.isArray(parsed) && parsed.metadata ? parsed.metadata : {};

    const report = validateStationData(rowsArray);
    if (!report.isValid) {
      return { dataset: null, report };
    }

    const fullMeta: SourceMetadata = {
      id: meta.id || `imported_json_${Date.now()}`,
      title: meta.title || 'User Imported JSON Load Distribution',
      issuingOrganization: meta.issuingOrganization || 'User Provided',
      documentReference: meta.documentReference || 'USER-JSON-IMPORT',
      revisionNumber: meta.revisionNumber || '1.0',
      revisionDate: meta.revisionDate || new Date().toISOString().slice(0, 10),
      variant: meta.variant || 'Unspecified',
      msn: meta.msn || '',
      pageNumber: meta.pageNumber || '',
      tableOrFigure: meta.tableOrFigure || '',
      units: meta.units || 'm, N/m',
      description:
        meta.description || 'Imported JSON spanwise station table.',
      provenance: meta.provenance === 'OFFICIAL SOURCE DATA' ? 'OFFICIAL SOURCE DATA' : 'USER IMPORTED DATA',
    };

    return {
      dataset: {
        id: fullMeta.id,
        metadata: fullMeta,
        rows: report.cleanedRows,
        warnings: report.warnings,
      },
      report,
    };
  } catch (err) {
    return {
      dataset: null,
      report: {
        isValid: false,
        errors: [`Invalid JSON format: ${err instanceof Error ? err.message : String(err)}`],
        warnings: [],
        cleanedRows: [],
      },
    };
  }
}

export function exportRowsToCSV(rows: StationDataPoint[]): string {
  const header = 'station_m,lift_npm,weight_npm,fuel_npm,wind_npm';
  const body = rows.map(
    (r) =>
      `${r.stationM.toFixed(2)},${r.liftNpm.toFixed(1)},${r.weightNpm.toFixed(1)},${r.fuelNpm.toFixed(1)},${(r.windNpm ?? 0).toFixed(1)}`,
  );
  return [header, ...body].join('\n');
}
