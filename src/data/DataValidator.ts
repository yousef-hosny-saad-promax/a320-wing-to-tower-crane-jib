import { StationDataPoint } from '../types';

export interface ValidationReport {
  isValid: boolean;
  errors: string[];
  warnings: string[];
  cleanedRows: StationDataPoint[];
}

/**
 * Validates user-supplied or imported tabular spanwise station data.
 */
export function validateStationData(
  rows: Partial<StationDataPoint>[],
  expectedSpanM?: number,
): ValidationReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const cleanedRows: StationDataPoint[] = [];

  if (!Array.isArray(rows) || rows.length < 2) {
    errors.push('At least 2 spanwise station rows are required to interpolate a distribution.');
    return { isValid: false, errors, warnings, cleanedRows: [] };
  }

  let missingLift = 0;
  let missingWeight = 0;
  let missingFuel = 0;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const station = Number(row.stationM);
    if (!Number.isFinite(station) || station < 0) {
      errors.push(`Row ${i + 1}: Invalid or negative span station "${row.stationM}".`);
      continue;
    }

    let lift = Number(row.liftNpm);
    if (!Number.isFinite(lift)) {
      lift = 0;
      missingLift++;
    }

    let weight = Number(row.weightNpm);
    if (!Number.isFinite(weight)) {
      weight = 0;
      missingWeight++;
    }

    let fuel = Number(row.fuelNpm);
    if (!Number.isFinite(fuel)) {
      fuel = 0;
      missingFuel++;
    }

    const wind = Number.isFinite(Number(row.windNpm)) ? Number(row.windNpm) : 0;
    const chordM = Number.isFinite(Number(row.chordM)) && Number(row.chordM) > 0 ? Number(row.chordM) : undefined;
    const eiNm2 = Number.isFinite(Number(row.eiNm2)) && Number(row.eiNm2) > 0 ? Number(row.eiNm2) : undefined;
    const gjNm2 = Number.isFinite(Number(row.gjNm2)) && Number(row.gjNm2) > 0 ? Number(row.gjNm2) : undefined;

    cleanedRows.push({
      stationM: station,
      liftNpm: lift,
      weightNpm: Math.abs(weight),
      fuelNpm: Math.abs(fuel),
      windNpm: wind,
      chordM,
      eiNm2,
      gjNm2,
    });
  }

  if (cleanedRows.length < 2) {
    errors.push('Validation failed: fewer than 2 valid numeric station rows remained.');
    return { isValid: false, errors, warnings, cleanedRows: [] };
  }

  // Sort by station ascending and warn if duplicates exist
  cleanedRows.sort((a, b) => a.stationM - b.stationM);
  let duplicateCount = 0;
  const deduped: StationDataPoint[] = [];
  for (const pt of cleanedRows) {
    const prev = deduped[deduped.length - 1];
    if (prev && Math.abs(prev.stationM - pt.stationM) < 1e-6) {
      duplicateCount++;
      deduped[deduped.length - 1] = pt;
    } else {
      deduped.push(pt);
    }
  }

  if (duplicateCount > 0) {
    warnings.push(`Merged ${duplicateCount} duplicate span station row(s).`);
  }
  if (missingLift > 0) {
    warnings.push(`${missingLift} row(s) missing lift values; defaulted to 0 N/m.`);
  }
  if (missingWeight > 0) {
    warnings.push(`${missingWeight} row(s) missing dead-weight values; defaulted to 0 N/m.`);
  }
  if (missingFuel > 0) {
    warnings.push(`${missingFuel} row(s) missing fuel values; defaulted to 0 N/m.`);
  }

  // Check negative lift or unrealistic unit mismatch hint (e.g. entered in kN/m instead of N/m)
  const maxAbsLift = Math.max(...deduped.map((r) => Math.abs(r.liftNpm)));
  if (maxAbsLift > 0 && maxAbsLift < 150) {
    warnings.push(
      'Maximum lift value is below 150 N/m. Verify units are N/m (not kN/m).',
    );
  }

  if (deduped[0].stationM > 0.05) {
    warnings.push(
      `First station starts at ${deduped[0].stationM.toFixed(2)} m; values from 0.0 m to ${deduped[0].stationM.toFixed(2)} m will clamp to the first station.`,
    );
  }

  if (expectedSpanM && deduped[deduped.length - 1].stationM < expectedSpanM * 0.9) {
    warnings.push(
      `Dataset ends at ${deduped[deduped.length - 1].stationM.toFixed(2)} m, shorter than model span ${expectedSpanM.toFixed(2)} m.`,
    );
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
    cleanedRows: deduped,
  };
}
