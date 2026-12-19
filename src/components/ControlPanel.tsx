import React from 'react';
import {
  CraneLoadCaseId,
  CraneParams,
  DisplayOptions,
  JibGeometryType,
  LiftDistributionType,
  LOAD_CATEGORY_META,
  LoadCategory,
  StructureMode,
  VectorScaleMode,
  WingLoadCaseId,
  WingParams,
  WingTipConfig,
} from '../types';
import { CRANE_LOAD_CASES, WING_LOAD_CASES } from '../loads/LoadCases';
import { formatForce, formatLength, formatMass } from '../utils/units';
import { Play, Pause, Eye, Layers, Flame, AlertTriangle } from 'lucide-react';

interface ControlPanelProps {
  mode: StructureMode;
  onModeChange: (mode: StructureMode) => void;
  wingParams: WingParams;
  onWingChange: (patch: Partial<WingParams>) => void;
  craneParams: CraneParams;
  onCraneChange: (patch: Partial<CraneParams>) => void;
  display: DisplayOptions;
  onDisplayChange: (patch: Partial<DisplayOptions>) => void;
  onToggleCategory: (cat: LoadCategory) => void;
  hasImportedData: boolean;
  onOpenDataCenter: () => void;
  onStartTransformSequence: () => void;
}

const ALL_CATEGORIES: LoadCategory[] = [
  'lift',
  'drag',
  'thrust',
  'weight',
  'fuel',
  'engine',
  'wind',
  'inertial',
  'resultant',
  'reaction',
];

export const ControlPanel: React.FC<ControlPanelProps> = ({
  mode,
  onModeChange,
  wingParams,
  onWingChange,
  craneParams,
  onCraneChange,
  display,
  onDisplayChange,
  onToggleCategory,
  hasImportedData,
  onOpenDataCenter,
  onStartTransformSequence,
}) => {
  const sys = display.unitSystem;

  return (
    <aside
      aria-label="Engineering Controls"
      className="h-full overflow-y-auto bg-[#0F151D] border-r border-[#1C2633] flex flex-col divide-y divide-[#1C2633] text-xs"
    >
      {/* Structure Mode Selector */}
      <section className="p-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-[11px] font-semibold text-slate-300 tracking-wide">Structural Model</h2>
          <button
            type="button"
            onClick={onStartTransformSequence}
            className="text-[10px] font-medium text-cyan-400 hover:text-cyan-300 transition-colors cursor-pointer"
          >
            Animate Morph
          </button>
        </div>
        <div className="grid grid-cols-3 gap-1 p-0.5 bg-[#0B0F14] border border-[#1C2633] rounded">
          {(
            [
              { id: 'wing', label: 'A320 Wing' },
              { id: 'beam', label: 'Beam' },
              { id: 'crane', label: 'Crane Jib' },
            ] as Array<{ id: StructureMode; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={mode === item.id}
              onClick={() => onModeChange(item.id)}
              className={`py-1.5 px-1 rounded-sm text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                mode === item.id
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </section>

      {/* Wing Parameters */}
      {(mode === 'wing' || mode === 'beam') && (
        <section className="p-3.5 space-y-3">
          <h2 className="text-[11px] font-semibold text-slate-300 tracking-wide">Aircraft Wing Load Case</h2>
          <div>
            <label htmlFor="wing-load-case" className="sr-only">
              Wing load case
            </label>
            <select
              id="wing-load-case"
              value={wingParams.loadCase}
              onChange={(e) => onWingChange({ loadCase: e.target.value as WingLoadCaseId })}
              className="w-full bg-[#0B0F14] border border-[#243040] rounded px-2 py-1.5 text-slate-100 text-[11px] focus:border-cyan-500 outline-none"
            >
              {WING_LOAD_CASES.map((lc) => (
                <option key={lc.id} value={lc.id}>
                  {lc.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between items-center">
              <label htmlFor="lift-dist" className="text-slate-400">
                Lift Distribution q_L(y)
              </label>
              <button
                type="button"
                onClick={onOpenDataCenter}
                className="text-[10px] text-cyan-400 hover:text-cyan-300 cursor-pointer"
              >
                Import CSV
              </button>
            </div>
            <select
              id="lift-dist"
              value={wingParams.liftDistribution}
              onChange={(e) =>
                onWingChange({ liftDistribution: e.target.value as LiftDistributionType })
              }
              className="w-full bg-[#0B0F14] border border-[#243040] rounded px-2 py-1.5 text-slate-100 text-[11px] focus:border-cyan-500 outline-none"
            >
              <option value="elliptical">Elliptical (Illustrative)</option>
              <option value="uniform">Uniform (Illustrative)</option>
              <option value="tabulated">Tabulated Station Table</option>
              <option value="imported" disabled={!hasImportedData}>
                {hasImportedData ? 'User Imported Dataset' : 'User Imported (None Loaded)'}
              </option>
            </select>
          </div>

          <div className="grid grid-cols-3 gap-1">
            {(
              [
                { id: 'sharklet', label: 'Sharklet' },
                { id: 'fence', label: 'Fence' },
                { id: 'clean', label: 'Clean Tip' },
              ] as Array<{ id: WingTipConfig; label: string }>
            ).map((tip) => (
              <button
                key={tip.id}
                type="button"
                onClick={() => onWingChange({ tipConfig: tip.id })}
                className={`py-1 rounded text-[10px] border transition-colors cursor-pointer ${
                  wingParams.tipConfig === tip.id
                    ? 'bg-slate-700/70 text-slate-100 border-slate-500'
                    : 'bg-[#0B0F14] text-slate-400 border-[#1C2633] hover:text-slate-200'
                }`}
              >
                {tip.label}
              </button>
            ))}
          </div>

          <div className="space-y-2.5 pt-1">
            <div>
              <div className="flex justify-between mb-1">
                <label htmlFor="wing-load-factor" className="text-slate-400">
                  Load Factor (n)
                </label>
                <span className="font-mono-num text-cyan-300">{wingParams.loadFactor.toFixed(2)} g</span>
              </div>
              <input
                id="wing-load-factor"
                type="range"
                min={-1.5}
                max={3.5}
                step={0.05}
                value={wingParams.loadFactor}
                onChange={(e) => onWingChange({ loadFactor: Number(e.target.value) })}
                className="eng-slider"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <label htmlFor="wing-lift-scale" className="text-slate-400">
                  Lift Scale
                </label>
                <span className="font-mono-num text-slate-200">
                  {(wingParams.liftScaleFactor * 100).toFixed(0)}%
                </span>
              </div>
              <input
                id="wing-lift-scale"
                type="range"
                min={0.1}
                max={2.0}
                step={0.05}
                value={wingParams.liftScaleFactor}
                onChange={(e) => onWingChange({ liftScaleFactor: Number(e.target.value) })}
                className="eng-slider"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <label htmlFor="wing-fuel-fill" className="text-slate-400">
                  Fuel Tank Fill
                </label>
                <span className="font-mono-num text-amber-300">
                  {(wingParams.fuelFillRatio * 100).toFixed(0)}%
                </span>
              </div>
              <input
                id="wing-fuel-fill"
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={wingParams.fuelFillRatio}
                onChange={(e) => onWingChange({ fuelFillRatio: Number(e.target.value) })}
                className="eng-slider"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <label htmlFor="wing-gust" className="text-slate-400">
                  Gust Increment
                </label>
                <span className="font-mono-num text-emerald-300">
                  {(wingParams.gustPeakNpm / 1000).toFixed(1)} kN/m
                </span>
              </div>
              <input
                id="wing-gust"
                type="range"
                min={0}
                max={25000}
                step={500}
                value={wingParams.gustPeakNpm}
                onChange={(e) => onWingChange({ gustPeakNpm: Number(e.target.value) })}
                className="eng-slider"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <label htmlFor="wing-drag" className="text-slate-400">
                  Wing Aero Drag
                </label>
                <span className="font-mono-num text-pink-300">
                  {(wingParams.wingDragPeakNpm / 1000).toFixed(1)} kN/m
                </span>
              </div>
              <input
                id="wing-drag"
                type="range"
                min={0}
                max={12000}
                step={200}
                value={wingParams.wingDragPeakNpm}
                onChange={(e) => onWingChange({ wingDragPeakNpm: Number(e.target.value) })}
                className="eng-slider"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <label htmlFor="engine-thrust" className="text-slate-400">
                  Turbofan Thrust
                </label>
                <span className="font-mono-num text-lime-300">
                  {(wingParams.engineThrustN / 1000).toFixed(1)} kN
                </span>
              </div>
              <input
                id="engine-thrust"
                type="range"
                min={0}
                max={120000}
                step={1000}
                value={wingParams.engineThrustN}
                onChange={(e) => onWingChange({ engineThrustN: Number(e.target.value) })}
                className="eng-slider"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <label htmlFor="engine-fan-drag" className="text-slate-400">
                  Fan / Nacelle Drag
                </label>
                <span className="font-mono-num text-pink-300">
                  {(wingParams.engineFanDragN / 1000).toFixed(1)} kN
                </span>
              </div>
              <input
                id="engine-fan-drag"
                type="range"
                min={0}
                max={25000}
                step={500}
                value={wingParams.engineFanDragN}
                onChange={(e) => onWingChange({ engineFanDragN: Number(e.target.value) })}
                className="eng-slider"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <label htmlFor="wing-wind" className="text-slate-400">
                  Crosswind / Lateral
                </label>
                <span className="font-mono-num text-purple-300">
                  {(wingParams.windPeakNpm / 1000).toFixed(1)} kN/m
                </span>
              </div>
              <input
                id="wing-wind"
                type="range"
                min={0}
                max={12000}
                step={250}
                value={wingParams.windPeakNpm}
                onChange={(e) => onWingChange({ windPeakNpm: Number(e.target.value) })}
                className="eng-slider"
              />
            </div>

            <div className="flex items-center gap-4 pt-1">
              <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={wingParams.showEngine}
                  onChange={(e) => onWingChange({ showEngine: e.target.checked })}
                  className="accent-cyan-500"
                />
                Engine & Pylon
              </label>
              <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={wingParams.showFuelTanks}
                  onChange={(e) => onWingChange({ showFuelTanks: e.target.checked })}
                  className="accent-amber-400"
                />
                Fuel Bays
              </label>
            </div>
          </div>
        </section>
      )}

      {/* Tower Crane Parameters */}
      {mode === 'crane' && (
        <section className="p-3.5 space-y-3">
          <h2 className="text-[11px] font-semibold text-slate-300 tracking-wide">Tower Crane Load Case</h2>
          <div>
            <label htmlFor="crane-load-case" className="sr-only">
              Crane load case
            </label>
            <select
              id="crane-load-case"
              value={craneParams.loadCase}
              onChange={(e) => onCraneChange({ loadCase: e.target.value as CraneLoadCaseId })}
              className="w-full bg-[#0B0F14] border border-[#243040] rounded px-2 py-1.5 text-slate-100 text-[11px] focus:border-cyan-500 outline-none"
            >
              {CRANE_LOAD_CASES.map((lc) => (
                <option key={lc.id} value={lc.id}>
                  {lc.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-1 p-0.5 bg-[#0B0F14] border border-[#1C2633] rounded">
            {(
              [
                { id: 'truss', label: 'Lattice Truss' },
                { id: 'box', label: 'Box Girder' },
              ] as Array<{ id: JibGeometryType; label: string }>
            ).map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => onCraneChange({ jibGeometry: g.id })}
                className={`py-1.5 rounded-sm text-[11px] font-medium transition-colors cursor-pointer ${
                  craneParams.jibGeometry === g.id
                    ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>

          <div className="space-y-2.5 pt-1">
            <div>
              <div className="flex justify-between mb-1">
                <label htmlFor="crane-trolley" className="text-slate-300 font-medium">
                  Trolley Position
                </label>
                <span className="font-mono-num text-orange-300">
                  {formatLength(craneParams.trolleyPositionM, sys)}
                </span>
              </div>
              <input
                id="crane-trolley"
                type="range"
                min={2.5}
                max={craneParams.spanM - 1.0}
                step={0.5}
                value={craneParams.trolleyPositionM}
                onChange={(e) => onCraneChange({ trolleyPositionM: Number(e.target.value) })}
                className="eng-slider"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <label htmlFor="crane-payload" className="text-slate-300 font-medium">
                  Payload Mass (m)
                </label>
                <span className="font-mono-num text-orange-300">
                  {formatMass(craneParams.payloadMassKg, sys)}
                </span>
              </div>
              <input
                id="crane-payload"
                type="range"
                min={0}
                max={16000}
                step={250}
                value={craneParams.payloadMassKg}
                onChange={(e) => onCraneChange({ payloadMassKg: Number(e.target.value) })}
                className="eng-slider"
              />
              <div className="text-[10px] font-mono-num text-slate-500 mt-0.5">
                F = m·g = {formatForce(craneParams.payloadMassKg * 9.80665, sys, true)}
              </div>
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <label htmlFor="crane-wind" className="text-slate-400">
                  Lateral Wind Load
                </label>
                <span className="font-mono-num text-purple-300">
                  {(craneParams.windLoadNpm / 1000).toFixed(2)} kN/m
                </span>
              </div>
              <input
                id="crane-wind"
                type="range"
                min={0}
                max={5000}
                step={100}
                value={craneParams.windLoadNpm}
                onChange={(e) => onCraneChange({ windLoadNpm: Number(e.target.value) })}
                className="eng-slider"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <label htmlFor="crane-hoist-accel" className="text-slate-400">
                  Hoist Acceleration
                </label>
                <span className="font-mono-num text-emerald-300">
                  {craneParams.hoistAccelMs2.toFixed(1)} m/s²
                </span>
              </div>
              <input
                id="crane-hoist-accel"
                type="range"
                min={-3.0}
                max={4.0}
                step={0.1}
                value={craneParams.hoistAccelMs2}
                onChange={(e) => onCraneChange({ hoistAccelMs2: Number(e.target.value) })}
                className="eng-slider"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <label htmlFor="crane-slew-accel" className="text-slate-400">
                  Slewing Accel (Tip)
                </label>
                <span className="font-mono-num text-emerald-300">
                  {craneParams.slewAccelTipMs2.toFixed(1)} m/s²
                </span>
              </div>
              <input
                id="crane-slew-accel"
                type="range"
                min={-2.5}
                max={2.5}
                step={0.1}
                value={craneParams.slewAccelTipMs2}
                onChange={(e) => onCraneChange({ slewAccelTipMs2: Number(e.target.value) })}
                className="eng-slider"
              />
            </div>
          </div>
        </section>
      )}

      {/* Load Category Visibility */}
      <section className="p-3.5 space-y-2">
        <h2 className="text-[11px] font-semibold text-slate-300 tracking-wide">Force Categories</h2>
        <div className="grid grid-cols-1 gap-1.5">
          {ALL_CATEGORIES.map((cat) => {
            const meta = LOAD_CATEGORY_META[cat];
            const active = display.showCategory[cat];
            return (
              <label
                key={cat}
                className="flex items-center justify-between py-0.5 cursor-pointer group"
              >
                <span className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={() => onToggleCategory(cat)}
                    className="accent-cyan-500"
                  />
                  <span
                    className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                    style={{ backgroundColor: meta.color, opacity: active ? 1 : 0.3 }}
                  />
                  <span className={active ? 'text-slate-200' : 'text-slate-500'}>
                    {meta.label}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </section>

      {/* Force Vector & Deformation Controls */}
      <section className="p-3.5 space-y-2.5">
        <h2 className="text-[11px] font-semibold text-slate-300 tracking-wide">Vector Field & Deflection</h2>

        <div>
          <div className="flex justify-between mb-1">
            <label htmlFor="arrow-density" className="text-slate-400">
              Arrow Density
            </label>
            <span className="font-mono-num text-cyan-300">{display.arrowDensity}</span>
          </div>
          <input
            id="arrow-density"
            type="range"
            min={100}
            max={500}
            step={20}
            value={display.arrowDensity}
            onChange={(e) => onDisplayChange({ arrowDensity: Number(e.target.value) })}
            className="eng-slider"
          />
        </div>

        <div>
          <div className="flex justify-between mb-1">
            <label htmlFor="arrow-scale" className="text-slate-400">
              Arrow Scale
            </label>
            <span className="font-mono-num text-slate-200">{display.arrowScale.toFixed(2)}×</span>
          </div>
          <input
            id="arrow-scale"
            type="range"
            min={0.35}
            max={2.2}
            step={0.05}
            value={display.arrowScale}
            onChange={(e) => onDisplayChange({ arrowScale: Number(e.target.value) })}
            className="eng-slider"
          />
        </div>

        <div>
          <label htmlFor="vector-scale-mode" className="block text-slate-400 mb-1">
            Scaling Method
          </label>
          <select
            id="vector-scale-mode"
            value={display.vectorScaleMode}
            onChange={(e) =>
              onDisplayChange({ vectorScaleMode: e.target.value as VectorScaleMode })
            }
            className="w-full bg-[#0B0F14] border border-[#243040] rounded px-2 py-1.5 text-slate-100 text-[11px] outline-none"
          >
            <option value="linear">Linear Magnitude</option>
            <option value="sqrt">Square-Root Scaling</option>
            <option value="log">Logarithmic Scaling</option>
            <option value="normalized">Normalized (Uniform Length)</option>
          </select>
        </div>

        <div>
          <div className="flex justify-between mb-1">
            <label htmlFor="deform-scale" className="text-slate-400">
              Deformation Scale
            </label>
            <span className="font-mono-num text-slate-200">{display.deformationScale.toFixed(1)}×</span>
          </div>
          <input
            id="deform-scale"
            type="range"
            min={0}
            max={25}
            step={0.5}
            value={display.deformationScale}
            onChange={(e) => onDisplayChange({ deformationScale: Number(e.target.value) })}
            className="eng-slider"
          />
        </div>

        {/* Display Overlays */}
        <div className="grid grid-cols-2 gap-1.5 pt-1">
          <button
            type="button"
            aria-pressed={display.transparentMode}
            onClick={() => onDisplayChange({ transparentMode: !display.transparentMode })}
            className={`flex items-center gap-1.5 px-2 py-1.5 rounded border text-[10px] cursor-pointer ${
              display.transparentMode
                ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/40'
                : 'bg-[#0B0F14] text-slate-400 border-[#1C2633] hover:text-slate-200'
            }`}
          >
            <Eye className="w-3 h-3" /> X-Ray Spars
          </button>
          <button
            type="button"
            aria-pressed={display.showCutaway}
            onClick={() => onDisplayChange({ showCutaway: !display.showCutaway })}
            className={`flex items-center gap-1.5 px-2 py-1.5 rounded border text-[10px] cursor-pointer ${
              display.showCutaway
                ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/40'
                : 'bg-[#0B0F14] text-slate-400 border-[#1C2633] hover:text-slate-200'
            }`}
          >
            <Layers className="w-3 h-3" /> Cutaway
          </button>
          <button
            type="button"
            aria-pressed={display.showHeatmap}
            onClick={() =>
              onDisplayChange({
                showHeatmap: !display.showHeatmap,
                showStressColors: false,
              })
            }
            className={`flex items-center gap-1.5 px-2 py-1.5 rounded border text-[10px] cursor-pointer ${
              display.showHeatmap
                ? 'bg-amber-500/20 text-amber-200 border-amber-500/40'
                : 'bg-[#0B0F14] text-slate-400 border-[#1C2633] hover:text-slate-200'
            }`}
          >
            <Flame className="w-3 h-3" /> Load Map
          </button>
          <button
            type="button"
            aria-pressed={display.showFailureMode}
            onClick={() => onDisplayChange({ showFailureMode: !display.showFailureMode })}
            className={`flex items-center gap-1.5 px-2 py-1.5 rounded border text-[10px] cursor-pointer ${
              display.showFailureMode
                ? 'bg-rose-500/20 text-rose-200 border-rose-500/40'
                : 'bg-[#0B0F14] text-slate-400 border-[#1C2633] hover:text-slate-200'
            }`}
          >
            <AlertTriangle className="w-3 h-3" /> Buckling Info
          </button>
        </div>

        <label className="flex items-center gap-1.5 text-slate-400 cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={display.showUndeformedGhost}
            onChange={(e) => onDisplayChange({ showUndeformedGhost: e.target.checked })}
            className="accent-cyan-500"
          />
          Show undeformed wireframe reference
        </label>
      </section>

      {/* Animation Controls */}
      <section className="p-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-[11px] font-semibold text-slate-300 tracking-wide">Animation Sequence</h2>
          <button
            type="button"
            onClick={() => onDisplayChange({ animationPlaying: !display.animationPlaying })}
            className="flex items-center gap-1 px-2 py-1 rounded bg-[#0B0F14] border border-[#243040] text-slate-200 hover:border-cyan-500/50 cursor-pointer"
          >
            {display.animationPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            {display.animationPlaying ? 'Pause' : 'Play'}
          </button>
        </div>

        <select
          aria-label="Animation mode"
          value={display.animationMode}
          onChange={(e) =>
            onDisplayChange({
              animationMode: e.target.value as DisplayOptions['animationMode'],
              animationPlaying: e.target.value !== 'none',
            })
          }
          className="w-full bg-[#0B0F14] border border-[#243040] rounded px-2 py-1.5 text-slate-100 text-[11px] outline-none"
        >
          <option value="none">Static Full Field</option>
          <option value="root_to_tip">Progressive Root to Tip</option>
          <option value="sequential_loads">Sequential Load Build-Up</option>
          <option value="deformation_cycle">Bending Response Cycle</option>
        </select>

        <div>
          <div className="flex justify-between mb-1">
            <label htmlFor="anim-speed" className="text-slate-400">
              Animation Speed
            </label>
            <span className="font-mono-num text-slate-200">{display.animationSpeed.toFixed(1)}×</span>
          </div>
          <input
            id="anim-speed"
            type="range"
            min={0.25}
            max={3.0}
            step={0.25}
            value={display.animationSpeed}
            onChange={(e) => onDisplayChange({ animationSpeed: Number(e.target.value) })}
            className="eng-slider"
          />
        </div>
      </section>
    </aside>
  );
};
