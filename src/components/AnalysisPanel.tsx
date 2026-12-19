import React, { useMemo, useState } from 'react';
import { BeamAnalysisResult, UnitSystem } from '../types';
import { EngineeringChart } from '../visualization/ChartManager';
import { formatForce, formatLength, formatMoment, formatStress } from '../utils/units';
import { ChevronDown, ChevronUp } from 'lucide-react';

interface AnalysisPanelProps {
  analysis: BeamAnalysisResult;
  unitSystem: UnitSystem;
}

export const AnalysisPanel: React.FC<AnalysisPanelProps> = ({ analysis, unitSystem }) => {
  const [showAssumptions, setShowAssumptions] = useState(false);

  const lengthFactor = unitSystem === 'IMPERIAL' ? 3.280839895 : 1;
  const xUnit = unitSystem === 'IMPERIAL' ? 'ft' : 'm';
  const forceKN = unitSystem === 'IMPERIAL' ? 0.0002248089 : 0.001; // kip or kN
  const forceUnit = unitSystem === 'IMPERIAL' ? 'kip' : 'kN';
  const qFactor = unitSystem === 'IMPERIAL' ? 0.2248089431 / 3.280839895 : 0.001; // lbf/ft or kN/m
  const qUnit = unitSystem === 'IMPERIAL' ? 'lbf/ft' : 'kN/m';
  const momFactor = unitSystem === 'IMPERIAL' ? 0.0007375621 : 0.001; // kip·ft or kN·m
  const momUnit = unitSystem === 'IMPERIAL' ? 'kip·ft' : 'kN·m';
  const deflFactor = unitSystem === 'IMPERIAL' ? 39.37007874 : 1000; // in or mm
  const deflUnit = unitSystem === 'IMPERIAL' ? 'in' : 'mm';

  const chartData = useMemo(() => {
    const xValues = analysis.stations.map((s) => s.y * lengthFactor);
    return {
      xValues,
      qNet: analysis.stations.map((s) => s.qY_Npm * qFactor),
      qLift: analysis.stations.map((s) => s.qLift_Npm * qFactor),
      qWeight: analysis.stations.map((s) => (s.qWeight_Npm + s.qFuel_Npm) * qFactor),
      shear: analysis.stations.map((s) => s.shearY_N * forceKN),
      moment: analysis.stations.map((s) => s.momentZ_Nm * momFactor),
      torque: analysis.stations.map((s) => s.torque_Nm * momFactor),
      deflection: analysis.stations.map((s) => s.deflectionY_m * deflFactor),
    };
  }, [analysis, lengthFactor, qFactor, forceKN, momFactor, deflFactor]);

  return (
    <aside
      aria-label="Engineering Analysis"
      className="h-full overflow-y-auto bg-[#0F151D] border-l border-[#1C2633] flex flex-col divide-y divide-[#1C2633]"
    >
      {/* Numerical KPI Summary */}
      <section className="p-3.5">
        <div className="flex items-baseline justify-between mb-2.5">
          <h2 className="text-[11px] font-semibold text-slate-300 tracking-wide">Calculated Beam Response</h2>
          <span className="font-mono-num text-[9px] text-cyan-400">CALCULATED VALUE</span>
        </div>

        <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 text-xs">
          <div className="bg-[#0B0F14] border border-[#1C2633] rounded px-2.5 py-2">
            <div className="text-[10px] text-slate-400">Total Vertical Load</div>
            <div className="font-mono-num text-sm font-medium text-slate-100 mt-0.5">
              {formatForce(analysis.totalVerticalForceN, unitSystem)}
            </div>
          </div>
          <div className="bg-[#0B0F14] border border-[#1C2633] rounded px-2.5 py-2">
            <div className="text-[10px] text-slate-400">Net Aft / Lat. (Z)</div>
            <div className="font-mono-num text-sm font-medium text-purple-300 mt-0.5">
              {formatForce(analysis.totalHorizontalForceN, unitSystem)}
            </div>
          </div>
          <div className="bg-[#0B0F14] border border-[#1C2633] rounded px-2.5 py-2">
            <div className="text-[10px] text-slate-400">Root Reaction (V_0)</div>
            <div className="font-mono-num text-sm font-medium text-blue-300 mt-0.5">
              {formatForce(analysis.rootReactionY_N, unitSystem)}
            </div>
          </div>
          <div className="bg-[#0B0F14] border border-[#1C2633] rounded px-2.5 py-2">
            <div className="text-[10px] text-slate-400">Root Bending Moment</div>
            <div className="font-mono-num text-sm font-medium text-amber-300 mt-0.5">
              {formatMoment(analysis.rootBendingMomentNm, unitSystem)}
            </div>
          </div>
          <div className="bg-[#0B0F14] border border-[#1C2633] rounded px-2.5 py-2">
            <div className="text-[10px] text-slate-400">Max Shear |V|</div>
            <div className="font-mono-num text-sm font-medium text-slate-100 mt-0.5">
              {formatForce(analysis.maxAbsShearN, unitSystem)}
            </div>
          </div>
          <div className="bg-[#0B0F14] border border-[#1C2633] rounded px-2.5 py-2">
            <div className="text-[10px] text-slate-400">Max Torsion |T|</div>
            <div className="font-mono-num text-sm font-medium text-emerald-300 mt-0.5">
              {formatMoment(analysis.maxAbsTorqueNm, unitSystem)}
            </div>
          </div>
          <div className="bg-[#0B0F14] border border-[#1C2633] rounded px-2.5 py-2">
            <div className="text-[10px] text-slate-400">Tip Deflection w(L)</div>
            <div className="font-mono-num text-sm font-medium text-cyan-300 mt-0.5">
              {formatLength(analysis.tipDeflectionY_m, unitSystem, true)}
            </div>
          </div>
          <div className="bg-[#0B0F14] border border-[#1C2633] rounded px-2.5 py-2">
            <div className="text-[10px] text-slate-400">Nominal Stress (M·c/I)</div>
            <div className="font-mono-num text-sm font-medium text-rose-300 mt-0.5">
              {formatStress(analysis.maxAbsStressPa, unitSystem)}
            </div>
          </div>
        </div>
      </section>

      {/* 5 Engineering Plots */}
      <section className="p-3 space-y-2.5">
        <EngineeringChart
          title="1. Spanwise Load Distribution q(y)"
          unitLabel={qUnit}
          xValues={chartData.xValues}
          xUnit={`Span (${xUnit})`}
          height={120}
          series={[
            { label: 'Net q_Y', data: chartData.qNet, color: '#F8FAFC', fill: true },
            { label: 'Lift', data: chartData.qLift, color: '#00E5FF', dashed: true },
            { label: 'Mass', data: chartData.qWeight, color: '#FF4D4F', dashed: true },
          ]}
        />

        <EngineeringChart
          title="2. Shear Force Diagram V(y)"
          unitLabel={forceUnit}
          xValues={chartData.xValues}
          xUnit={`Span (${xUnit})`}
          height={112}
          series={[{ label: 'Shear V', data: chartData.shear, color: '#38BDF8', fill: true }]}
        />

        <EngineeringChart
          title="3. Bending Moment Diagram M(y)"
          unitLabel={momUnit}
          xValues={chartData.xValues}
          xUnit={`Span (${xUnit})`}
          height={112}
          series={[{ label: 'Moment M', data: chartData.moment, color: '#FACC15', fill: true }]}
        />

        <EngineeringChart
          title="4. Torsional Moment Diagram T(y)"
          unitLabel={momUnit}
          xValues={chartData.xValues}
          xUnit={`Span (${xUnit})`}
          height={102}
          series={[{ label: 'Torque T', data: chartData.torque, color: '#22E58B', fill: true }]}
        />

        <EngineeringChart
          title="5. Vertical Deflection w(y)"
          unitLabel={deflUnit}
          xValues={chartData.xValues}
          xUnit={`Span (${xUnit})`}
          height={108}
          series={[{ label: 'Deflection', data: chartData.deflection, color: '#B56BFF', fill: true }]}
        />
      </section>

      {/* Expandable Assumptions & Limitations */}
      <section className="p-3.5 text-[11px]">
        <button
          type="button"
          aria-expanded={showAssumptions}
          onClick={() => setShowAssumptions((v) => !v)}
          className="w-full flex items-center justify-between text-slate-300 font-medium cursor-pointer"
        >
          <span>Model Assumptions & Limitations</span>
          {showAssumptions ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
        {showAssumptions && (
          <ul className="mt-2 space-y-1.5 text-slate-400 leading-relaxed list-disc pl-4">
            {analysis.assumptions.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        )}
      </section>
    </aside>
  );
};
