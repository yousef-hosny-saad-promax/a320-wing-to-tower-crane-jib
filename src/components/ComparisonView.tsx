import React, { useMemo, useState } from 'react';
import { CraneLoadCaseId, CraneParams, UnitSystem, WingLoadCaseId, WingParams } from '../types';
import { LoadManager } from '../loads/LoadManager';
import { EngineeringChart } from '../visualization/ChartManager';
import { formatForce, formatLength, formatMoment } from '../utils/units';
import { X } from 'lucide-react';

interface ComparisonViewProps {
  isOpen: boolean;
  onClose: () => void;
  loadManager: LoadManager;
  wingParams: WingParams;
  craneParams: CraneParams;
  unitSystem: UnitSystem;
}

type ScenarioKey =
  | 'wing_combined'
  | 'wing_maneuver_pos'
  | 'wing_maneuver_neg'
  | 'wing_gust'
  | 'crane_combined'
  | 'crane_payload';

const SCENARIO_LABELS: Record<ScenarioKey, string> = {
  wing_combined: 'A320 Wing — Combined Cruise',
  wing_maneuver_pos: 'A320 Wing — +2.5g Pull-Up Maneuver',
  wing_maneuver_neg: 'A320 Wing — -1.0g Push-Over Maneuver',
  wing_gust: 'A320 Wing — Gust Increment',
  crane_combined: 'Tower Crane — Combined Working Load',
  crane_payload: 'Tower Crane — Payload Only (F = m·g)',
};

export const ComparisonView: React.FC<ComparisonViewProps> = ({
  isOpen,
  onClose,
  loadManager,
  wingParams,
  craneParams,
  unitSystem,
}) => {
  const [scenarioA, setScenarioA] = useState<ScenarioKey>('wing_maneuver_pos');
  const [scenarioB, setScenarioB] = useState<ScenarioKey>('crane_combined');

  const solved = useMemo(() => {
    const run = (key: ScenarioKey) => {
      switch (key) {
        case 'wing_combined':
          return loadManager.solveWing({ ...wingParams, loadCase: 'combined' as WingLoadCaseId }, 120).analysis;
        case 'wing_maneuver_pos':
          return loadManager.solveWing(
            { ...wingParams, loadCase: 'maneuver_pos' as WingLoadCaseId, loadFactor: 2.5 },
            120,
          ).analysis;
        case 'wing_maneuver_neg':
          return loadManager.solveWing(
            { ...wingParams, loadCase: 'maneuver_neg' as WingLoadCaseId, loadFactor: -1.0 },
            120,
          ).analysis;
        case 'wing_gust':
          return loadManager.solveWing(
            { ...wingParams, loadCase: 'gust' as WingLoadCaseId, gustPeakNpm: Math.max(8000, wingParams.gustPeakNpm) },
            120,
          ).analysis;
        case 'crane_payload':
          return loadManager.solveCrane({ ...craneParams, loadCase: 'payload' as CraneLoadCaseId }, 120).analysis;
        case 'crane_combined':
        default:
          return loadManager.solveCrane({ ...craneParams, loadCase: 'combined' as CraneLoadCaseId }, 120).analysis;
      }
    };
    return { a: run(scenarioA), b: run(scenarioB) };
  }, [loadManager, wingParams, craneParams, scenarioA, scenarioB]);

  if (!isOpen) return null;

  // Normalize x-axis to 0..100% span so wing (15.5m) and crane jib (32m) compare directly!
  const normSpan = Array.from({ length: 61 }, (_, i) => (i / 60) * 100);
  const momUnit = unitSystem === 'IMPERIAL' ? 'kip·ft' : 'kN·m';
  const momFactor = unitSystem === 'IMPERIAL' ? 0.0007375621 : 0.001;
  const forceUnit = unitSystem === 'IMPERIAL' ? 'kip' : 'kN';
  const forceFactor = unitSystem === 'IMPERIAL' ? 0.0002248089 : 0.001;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Load Case Comparison"
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
    >
      <div className="bg-[#0F151D] border border-[#243040] rounded-lg w-full max-w-4xl max-h-[86vh] flex flex-col overflow-hidden text-xs">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#1C2633]">
          <div>
            <h2 className="font-display text-lg font-semibold tracking-wide text-slate-100">
              Load Vector & Bending Moment Comparison
            </h2>
            <p className="text-[11px] text-slate-400">
              Side-by-side comparison plotted over normalized cantilever span (0% Fixed Root → 100% Free Tip).
            </p>
          </div>
          <button
            type="button"
            aria-label="Close comparison view"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-100 p-1.5 rounded hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-[#0B0F14] border border-cyan-500/30 rounded p-3 space-y-2">
              <label className="block text-[10px] text-cyan-400 font-medium">Scenario A</label>
              <select
                value={scenarioA}
                onChange={(e) => setScenarioA(e.target.value as ScenarioKey)}
                className="w-full bg-[#0F151D] border border-[#243040] rounded px-2 py-1.5 text-slate-100"
              >
                {Object.entries(SCENARIO_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-3 gap-2 font-mono-num text-[11px] pt-1">
                <div>
                  <span className="text-slate-500 block text-[9px]">Root M_0</span>
                  <span className="text-cyan-300">{formatMoment(solved.a.rootBendingMomentNm, unitSystem)}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[9px]">Max |V|</span>
                  <span className="text-slate-200">{formatForce(solved.a.maxAbsShearN, unitSystem)}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[9px]">Tip Defl.</span>
                  <span className="text-slate-200">{formatLength(solved.a.tipDeflectionY_m, unitSystem, true)}</span>
                </div>
              </div>
            </div>

            <div className="bg-[#0B0F14] border border-amber-500/30 rounded p-3 space-y-2">
              <label className="block text-[10px] text-amber-400 font-medium">Scenario B</label>
              <select
                value={scenarioB}
                onChange={(e) => setScenarioB(e.target.value as ScenarioKey)}
                className="w-full bg-[#0F151D] border border-[#243040] rounded px-2 py-1.5 text-slate-100"
              >
                {Object.entries(SCENARIO_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-3 gap-2 font-mono-num text-[11px] pt-1">
                <div>
                  <span className="text-slate-500 block text-[9px]">Root M_0</span>
                  <span className="text-amber-300">{formatMoment(solved.b.rootBendingMomentNm, unitSystem)}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[9px]">Max |V|</span>
                  <span className="text-slate-200">{formatForce(solved.b.maxAbsShearN, unitSystem)}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[9px]">Tip Defl.</span>
                  <span className="text-slate-200">{formatLength(solved.b.tipDeflectionY_m, unitSystem, true)}</span>
                </div>
              </div>
            </div>
          </div>

          <EngineeringChart
            title="Bending Moment M(y) Overlay"
            unitLabel={momUnit}
            xValues={normSpan}
            xUnit="Normalized Span (% from Root)"
            height={175}
            series={[
              {
                label: SCENARIO_LABELS[scenarioA],
                data: solved.a.stations.map((s) => s.momentZ_Nm * momFactor),
                color: '#00E5FF',
                fill: true,
              },
              {
                label: SCENARIO_LABELS[scenarioB],
                data: solved.b.stations.map((s) => s.momentZ_Nm * momFactor),
                color: '#FACC15',
                dashed: true,
              },
            ]}
          />

          <EngineeringChart
            title="Shear Force V(y) Overlay"
            unitLabel={forceUnit}
            xValues={normSpan}
            xUnit="Normalized Span (% from Root)"
            height={155}
            series={[
              {
                label: SCENARIO_LABELS[scenarioA],
                data: solved.a.stations.map((s) => s.shearY_N * forceFactor),
                color: '#38BDF8',
              },
              {
                label: SCENARIO_LABELS[scenarioB],
                data: solved.b.stations.map((s) => s.shearY_N * forceFactor),
                color: '#FF8A00',
                dashed: true,
              },
            ]}
          />
        </div>
      </div>
    </div>
  );
};
