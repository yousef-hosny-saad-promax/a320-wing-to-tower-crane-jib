import React from 'react';
import { ForceVector, LOAD_CATEGORY_META, UnitSystem } from '../types';
import { formatForce, formatLength } from '../utils/units';
import { X } from 'lucide-react';

interface SourcePanelProps {
  vector: ForceVector;
  unitSystem: UnitSystem;
  onClose: () => void;
}

export const SourcePanel: React.FC<SourcePanelProps> = ({ vector, unitSystem, onClose }) => {
  const meta = LOAD_CATEGORY_META[vector.category];
  const src = vector.sourceMetadata;

  return (
    <div
      role="region"
      aria-label="Selected Force Vector Inspector"
      className="absolute bottom-14 left-3 w-80 bg-[#0F151D]/95 border border-[#243040] rounded-md shadow-xl text-xs z-20"
    >
      <div className="flex items-center justify-between px-3 py-2 border-b border-[#1C2633]">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-2.5 h-2.5 rounded-[2px] shrink-0"
            style={{ backgroundColor: meta.color }}
          />
          <span className="font-medium text-slate-100 truncate">{vector.label}</span>
        </div>
        <button
          type="button"
          aria-label="Close vector inspector"
          onClick={onClose}
          className="text-slate-400 hover:text-slate-100 p-0.5 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="p-3 space-y-2.5">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <div className="text-[10px] text-slate-400">Category</div>
            <div className="text-slate-200 font-medium">{meta.label}</div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">Span Station</div>
            <div className="font-mono-num text-slate-100">{formatLength(vector.stationM, unitSystem)}</div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">Magnitude</div>
            <div className="font-mono-num text-cyan-300 font-medium">
              {formatForce(vector.magnitudeN, unitSystem)}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">Direction (x,y,z)</div>
            <div className="font-mono-num text-slate-200">
              {vector.direction.map((d) => d.toFixed(2)).join(', ')}
            </div>
          </div>
        </div>

        <div className="bg-[#0B0F14] border border-[#1C2633] rounded px-2.5 py-2 space-y-1">
          <div className="text-[10px] text-slate-400">Force Components</div>
          <div className="font-mono-num text-[11px] text-slate-200 flex justify-between">
            <span>Fx: {formatForce(vector.componentsN[0], unitSystem, false)}</span>
            <span>Fy: {formatForce(vector.componentsN[1], unitSystem, false)}</span>
            <span>Fz: {formatForce(vector.componentsN[2], unitSystem, false)}</span>
          </div>
        </div>

        <div className="border-t border-[#1C2633] pt-2 space-y-1 text-[10px]">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Provenance</span>
            <span
              className={`font-mono-num font-medium ${
                src.provenance === 'OFFICIAL SOURCE DATA'
                  ? 'text-emerald-400'
                  : src.provenance === 'USER IMPORTED DATA'
                    ? 'text-sky-400'
                    : 'text-amber-300'
              }`}
            >
              {src.provenance}
            </span>
          </div>
          <div className="text-slate-300 font-medium">{src.title}</div>
          <div className="text-slate-400">
            {src.documentReference} · Rev {src.revisionNumber} ({src.revisionDate})
          </div>
          {src.pageNumber && (
            <div className="text-slate-400">
              Page {src.pageNumber}
              {src.tableOrFigure ? ` · ${src.tableOrFigure}` : ''}
            </div>
          )}
          <div className="text-slate-500">Load case: {vector.loadCaseLabel}</div>
        </div>
      </div>
    </div>
  );
};
