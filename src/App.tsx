import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CameraPreset,
  CraneParams,
  DisplayOptions,
  ForceVector,
  ImportedDataset,
  LOAD_CATEGORY_META,
  LoadCategory,
  StationDataPoint,
  StructureMode,
  WingParams,
} from './types';
import { DataManager } from './data/DataManager';
import { LoadManager } from './loads/LoadManager';
import { SceneManager } from './scene/SceneManager';
import { ControlPanel } from './components/ControlPanel';
import { AnalysisPanel } from './components/AnalysisPanel';
import { SourcePanel } from './components/SourcePanel';
import { DataCenterModal } from './components/DataCenterModal';
import { ComparisonView } from './components/ComparisonView';
import { formatForce } from './utils/units';
import {
  Database,
  GitCompare,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  RotateCcw,
} from 'lucide-react';

const INITIAL_WING_PARAMS: WingParams = {
  loadCase: 'combined',
  liftDistribution: 'elliptical',
  tipConfig: 'sharklet',
  showEngine: true,
  showFuelTanks: true,
  spanM: 15.5,
  liftScaleFactor: 1.0,
  weightScaleFactor: 1.0,
  fuelFillRatio: 0.72,
  engineMassKg: 3200,
  engineStationM: 5.2,
  loadFactor: 1.0,
  gustPeakNpm: 0,
  windPeakNpm: 0,
  wingDragPeakNpm: 2400,
  engineThrustN: 36000,
  engineFanDragN: 5500,
  liftOffsetM: 0.45,
  engineOffsetM: 1.15,
  elasticModulusPa: 71e9,
  inertiaRootM4: 0.042,
};

const INITIAL_CRANE_PARAMS: CraneParams = {
  loadCase: 'combined',
  jibGeometry: 'truss',
  spanM: 32,
  counterJibLengthM: 11,
  jibWeightNpm: 2600,
  trolleyMassKg: 450,
  payloadMassKg: 5500,
  trolleyPositionM: 18,
  windLoadNpm: 650,
  windDirectionDeg: 0,
  hoistAccelMs2: 0.5,
  trolleyAccelMs2: 0.0,
  slewAccelTipMs2: 0.2,
  elasticModulusPa: 205e9,
  inertiaRootM4: 0.085,
};

const INITIAL_DISPLAY: DisplayOptions = {
  arrowDensity: 320,
  arrowScale: 1.0,
  vectorScaleMode: 'sqrt',
  deformationScale: 6.0,
  transparentMode: false,
  showHeatmap: false,
  showStressColors: false,
  showFailureMode: false,
  showCutaway: false,
  showReferenceAxes: true,
  showUndeformedGhost: true,
  showCategory: {
    lift: true,
    drag: true,
    thrust: true,
    weight: true,
    fuel: true,
    engine: true,
    wind: true,
    inertial: true,
    resultant: true,
    reaction: true,
  },
  animationPlaying: false,
  animationSpeed: 1.0,
  animationMode: 'none',
  unitSystem: 'SI',
};

export default function App() {
  const dataManagerRef = useRef<DataManager | null>(null);
  if (!dataManagerRef.current) dataManagerRef.current = new DataManager();
  const loadManagerRef = useRef<LoadManager | null>(null);
  if (!loadManagerRef.current) loadManagerRef.current = new LoadManager(dataManagerRef.current);

  const [mode, setMode] = useState<StructureMode>('wing');
  const [wingParams, setWingParams] = useState<WingParams>(INITIAL_WING_PARAMS);
  const [craneParams, setCraneParams] = useState<CraneParams>(INITIAL_CRANE_PARAMS);
  const [display, setDisplay] = useState<DisplayOptions>(INITIAL_DISPLAY);

  const [tabulatedRows, setTabulatedRows] = useState<StationDataPoint[]>(
    () => dataManagerRef.current!.getTabulatedRows(),
  );
  const [importedDataset, setImportedDataset] = useState<ImportedDataset | null>(
    () => dataManagerRef.current!.getImportedDataset(),
  );

  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [dataCenterOpen, setDataCenterOpen] = useState(false);
  const [comparisonOpen, setComparisonOpen] = useState(false);

  const [selectedVector, setSelectedVector] = useState<ForceVector | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{
    vector: ForceVector;
    x: number;
    y: number;
  } | null>(null);
  const [activeArrowCount, setActiveArrowCount] = useState(0);
  const [webglLost, setWebglLost] = useState(false);

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const sceneManagerRef = useRef<SceneManager | null>(null);

  // Sync solver + force vector population whenever engineering parameters change
  const solved = useMemo(() => {
    const lm = loadManagerRef.current!;
    if (mode === 'crane') {
      return lm.solveCrane(craneParams, display.arrowDensity);
    }
    return lm.solveWing(wingParams, display.arrowDensity, mode === 'beam');
  }, [mode, wingParams, craneParams, display.arrowDensity, tabulatedRows, importedDataset]);

  // Mount Three.js scene ONCE
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;
    const manager = new SceneManager(mount, {
      onSelectVector: (v) => setSelectedVector(v),
      onHoverVector: (v, x, y) => {
        if (v) setHoverInfo({ vector: v, x, y });
        else setHoverInfo(null);
      },
      onActiveArrowCountChange: (count) => setActiveArrowCount(count),
      onWebGLContextLost: () => setWebglLost(true),
    });
    sceneManagerRef.current = manager;
    return () => {
      manager.dispose();
      sceneManagerRef.current = null;
    };
  }, []);

  // Push latest state into SceneManager without tearing down WebGL context
  useEffect(() => {
    if (!sceneManagerRef.current) return;
    sceneManagerRef.current.updateState({
      mode,
      wingParams,
      craneParams,
      display,
      analysis: solved.analysis,
      vectors: solved.vectors,
      selectedVectorId: selectedVector?.id ?? null,
    });
  }, [mode, wingParams, craneParams, display, solved, selectedVector]);

  const handleCameraPreset = useCallback((preset: CameraPreset) => {
    sceneManagerRef.current?.setCameraPreset(preset);
  }, []);

  const handleWingChange = useCallback((patch: Partial<WingParams>) => {
    setWingParams((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleCraneChange = useCallback((patch: Partial<CraneParams>) => {
    setCraneParams((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleDisplayChange = useCallback((patch: Partial<DisplayOptions>) => {
    setDisplay((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleToggleCategory = useCallback((cat: LoadCategory) => {
    setDisplay((prev) => ({
      ...prev,
      showCategory: {
        ...prev.showCategory,
        [cat]: !prev.showCategory[cat],
      },
    }));
  }, []);

  const handleSaveTabulated = useCallback((rows: StationDataPoint[]) => {
    dataManagerRef.current!.setTabulatedRows(rows);
    setTabulatedRows([...rows]);
    setWingParams((p) => ({ ...p, liftDistribution: 'tabulated' }));
  }, []);

  const handleApplyImported = useCallback((dataset: ImportedDataset | null) => {
    dataManagerRef.current!.setImportedDataset(dataset);
    setImportedDataset(dataset);
    if (dataset) {
      setWingParams((p) => ({ ...p, liftDistribution: 'imported' }));
    } else {
      setWingParams((p) =>
        p.liftDistribution === 'imported' ? { ...p, liftDistribution: 'elliptical' } : p,
      );
    }
  }, []);

  const handleStartTransformSequence = useCallback(() => {
    const seq: StructureMode[] = ['wing', 'beam', 'crane'];
    const currentIdx = seq.indexOf(mode);
    const next1 = seq[(currentIdx + 1) % seq.length];
    const next2 = seq[(currentIdx + 2) % seq.length];
    setMode(next1);
    window.setTimeout(() => {
      setMode(next2);
    }, 1100);
  }, [mode]);

  const activeLegendCategories = (Object.keys(LOAD_CATEGORY_META) as LoadCategory[]).filter(
    (c) => display.showCategory[c],
  );

  const activeProvenanceLabel =
    mode === 'wing' && wingParams.liftDistribution === 'imported' && importedDataset
      ? importedDataset.metadata.provenance
      : 'ILLUSTRATIVE MODEL';

  return (
    <div
      data-mode={mode}
      data-arrows={activeArrowCount}
      className="w-full h-full flex flex-col bg-[#0B0F14] text-slate-100 overflow-hidden select-none"
    >
      {/* Top Workstation Header */}
      <header className="h-12 shrink-0 flex items-center justify-between gap-6 px-4 bg-[#0F151D] border-b border-[#1C2633]">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="font-display text-lg font-semibold tracking-wide text-slate-100 whitespace-nowrap shrink-0">
            A320 Wing-to-Tower-Crane Jib
          </h1>
          <span className="hidden lg:inline text-[11px] text-slate-400 whitespace-nowrap">
            · Cantilever Structural Loads Simulator
          </span>
        </div>

        <nav className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setDataCenterOpen(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#0B0F14] border border-[#243040] hover:border-cyan-500/60 text-xs text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Database className="w-3.5 h-3.5 text-cyan-400" />
            Data Center
          </button>
          <button
            type="button"
            onClick={() => setComparisonOpen(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#0B0F14] border border-[#243040] hover:border-cyan-500/60 text-xs text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <GitCompare className="w-3.5 h-3.5 text-amber-400" />
            Compare Loads
          </button>
          <button
            type="button"
            onClick={() =>
              handleDisplayChange({
                unitSystem: display.unitSystem === 'SI' ? 'IMPERIAL' : 'SI',
              })
            }
            className="px-2.5 py-1.5 rounded bg-[#0B0F14] border border-[#243040] hover:border-slate-500 font-mono-num text-[11px] text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Units: {display.unitSystem}
          </button>
        </nav>
      </header>

      {/* Main Three-Panel Engineering Layout */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* LEFT PANEL: Engineering Controls */}
        {leftOpen && (
          <div className="w-[272px] shrink-0 h-full hidden md:block">
            <ControlPanel
              mode={mode}
              onModeChange={setMode}
              wingParams={wingParams}
              onWingChange={handleWingChange}
              craneParams={craneParams}
              onCraneChange={handleCraneChange}
              display={display}
              onDisplayChange={handleDisplayChange}
              onToggleCategory={handleToggleCategory}
              hasImportedData={Boolean(importedDataset)}
              onOpenDataCenter={() => setDataCenterOpen(true)}
              onStartTransformSequence={handleStartTransformSequence}
            />
          </div>
        )}

        {/* CENTER PANEL: Dominant 3D Viewport */}
        <main className="flex-1 relative min-w-0 h-full bg-[#0B1017] overflow-hidden">
          <div
            ref={canvasMountRef}
            data-testid="viewport-3d"
            className="w-full h-full"
          />

          {webglLost && (
            <div className="absolute inset-0 bg-[#0B1017] flex items-center justify-center p-6 text-center z-30">
              <div className="max-w-sm space-y-2">
                <div className="text-sm font-medium text-rose-300">WebGL context interrupted</div>
                <p className="text-xs text-slate-400">
                  Reload the page to restore the interactive 3D structural viewport.
                </p>
              </div>
            </div>
          )}

          {/* Top-left subtle viewport info strip (no pills, clean unboxed text) */}
          <div className="absolute top-2.5 left-3 flex items-center gap-3 z-10 pointer-events-none">
            <button
              type="button"
              aria-label={leftOpen ? 'Collapse controls panel' : 'Expand controls panel'}
              onClick={() => setLeftOpen((v) => !v)}
              className="pointer-events-auto p-1.5 rounded bg-[#0F151D] border border-[#243040] text-slate-300 hover:text-white cursor-pointer"
            >
              {leftOpen ? <PanelLeftClose className="w-3.5 h-3.5" /> : <PanelLeftOpen className="w-3.5 h-3.5" />}
            </button>
            <div className="font-mono-num text-[11px] text-slate-300 bg-[#0F151D]/90 px-2.5 py-1 rounded border border-[#1C2633]">
              <span>{mode === 'wing' ? 'A320 Semi-Wing' : mode === 'beam' ? 'Equivalent Cantilever' : 'Tower Crane Jib'}</span>
              <span className="text-slate-500 mx-1.5">·</span>
              <span className="text-cyan-300">{activeArrowCount} vectors</span>
              <span className="text-slate-500 mx-1.5">·</span>
              <span className={activeProvenanceLabel === 'OFFICIAL SOURCE DATA' ? 'text-emerald-400' : 'text-amber-300'}>
                {activeProvenanceLabel}
              </span>
            </div>
          </div>

          {/* Top-right camera preset buttons + Right panel toggle */}
          <div className="absolute top-2.5 right-3 flex items-center gap-1.5 z-10">
            <div className="flex items-center gap-0.5 bg-[#0F151D] border border-[#243040] rounded p-0.5">
              {(
                [
                  { id: 'iso', label: 'Iso' },
                  { id: 'top', label: 'Top' },
                  { id: 'side', label: 'Side' },
                  { id: 'front', label: 'Front' },
                  { id: 'under', label: 'Under' },
                  { id: 'fit', label: 'Fit' },
                ] as Array<{ id: CameraPreset; label: string }>
              ).map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => handleCameraPreset(cam.id)}
                  className="px-2 py-1 text-[10px] font-medium text-slate-300 hover:text-white hover:bg-[#1C2633] rounded-sm cursor-pointer"
                >
                  {cam.label}
                </button>
              ))}
              <button
                type="button"
                aria-label="Reset camera"
                onClick={() => handleCameraPreset('reset')}
                className="p-1 text-slate-400 hover:text-white hover:bg-[#1C2633] rounded-sm cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            </div>
            <button
              type="button"
              aria-label={rightOpen ? 'Collapse analysis panel' : 'Expand analysis panel'}
              onClick={() => setRightOpen((v) => !v)}
              className="p-1.5 rounded bg-[#0F151D] border border-[#243040] text-slate-300 hover:text-white cursor-pointer"
            >
              {rightOpen ? <PanelRightClose className="w-3.5 h-3.5" /> : <PanelRightOpen className="w-3.5 h-3.5" />}
            </button>
          </div>

          {/* Failure Education Warning Banner */}
          {display.showFailureMode && (
            <div className="absolute top-12 left-1/2 -translate-x-1/2 bg-rose-950/90 border border-rose-600/70 rounded px-3 py-1.5 text-[11px] text-rose-100 z-10 pointer-events-none whitespace-nowrap">
              Conceptual Failure Education: High root bending moment & compression-side buckling zone (Not an actual A320 failure prediction)
            </div>
          )}

          {/* Hover Tooltip */}
          {hoverInfo && (
            <div
              style={{ left: hoverInfo.x + 12, top: hoverInfo.y + 12 }}
              className="fixed z-40 pointer-events-none bg-[#0F151D] border border-[#334155] rounded px-2.5 py-1.5 text-[11px] shadow-lg"
            >
              <div className="font-medium text-slate-100">{hoverInfo.vector.label}</div>
              <div className="font-mono-num text-cyan-300">
                {formatForce(hoverInfo.vector.magnitudeN, display.unitSystem)}
              </div>
              <div className="text-[9px] text-slate-400">Click arrow to inspect provenance</div>
            </div>
          )}

          {/* Selected Vector Source Inspector Panel */}
          {selectedVector && (
            <SourcePanel
              vector={selectedVector}
              unitSystem={display.unitSystem}
              onClose={() => setSelectedVector(null)}
            />
          )}

          {/* Bottom Permanent Color-Coded Legend & Vector Scale */}
          <div className="absolute bottom-2.5 left-3 right-3 flex flex-wrap items-center justify-between gap-2 bg-[#0F151D]/92 border border-[#1C2633] rounded px-3 py-1.5 text-[10px] z-10 pointer-events-none">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {activeLegendCategories.map((cat) => {
                const meta = LOAD_CATEGORY_META[cat];
                return (
                  <span key={cat} className="flex items-center gap-1.5 text-slate-300 whitespace-nowrap">
                    <span
                      className="w-2.5 h-2 rounded-[1px]"
                      style={{ backgroundColor: meta.color }}
                    />
                    {meta.shortLabel}
                  </span>
                );
              })}
            </div>
            <div className="font-mono-num text-slate-400 whitespace-nowrap">
              Scale: {display.vectorScaleMode} ({display.arrowScale.toFixed(1)}×) · Click any arrow to inspect
            </div>
          </div>
        </main>

        {/* RIGHT PANEL: Engineering Analysis & 5 Diagrams */}
        {rightOpen && (
          <div className="w-[330px] shrink-0 h-full hidden lg:block">
            <AnalysisPanel analysis={solved.analysis} unitSystem={display.unitSystem} />
          </div>
        )}
      </div>

      {/* Modals */}
      <DataCenterModal
        isOpen={dataCenterOpen}
        onClose={() => setDataCenterOpen(false)}
        tabulatedRows={tabulatedRows}
        onSaveTabulated={handleSaveTabulated}
        importedDataset={importedDataset}
        onApplyImported={handleApplyImported}
      />

      <ComparisonView
        isOpen={comparisonOpen}
        onClose={() => setComparisonOpen(false)}
        loadManager={loadManagerRef.current!}
        wingParams={wingParams}
        craneParams={craneParams}
        unitSystem={display.unitSystem}
      />
    </div>
  );
}
