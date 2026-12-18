import React from 'react';
import { Minus, Plus } from 'lucide-react';
import { CAMERA_PRESETS, CameraMode } from '../utils/treeMath';

interface CameraControlsPanelProps {
  cameraMode: CameraMode;
  onCameraModeChange: (mode: CameraMode) => void;
  fov: number;
  onFovChange: (nextFov: number) => void;
}

const CAMERA_MODES: CameraMode[] = ['orbit', 'free', 'cinematic', 'top-down'];

export const CameraControlsPanel: React.FC<CameraControlsPanelProps> = ({
  cameraMode,
  onCameraModeChange,
  fov,
  onFovChange,
}) => {
  const activePreset = CAMERA_PRESETS[cameraMode];

  return (
    <div
      role="region"
      aria-label="Camera Controls"
      className="pointer-events-auto mt-2.5 sm:mt-3 glass-surface rounded-xl px-2.5 py-2 sm:px-3 sm:py-2.5 max-w-[calc(100vw-28px)] sm:max-w-[395px]"
    >
      {/* Camera Mode Switcher */}
      <div
        role="group"
        aria-label="Camera Mode"
        className="flex items-center gap-1 flex-wrap sm:flex-nowrap"
      >
        {CAMERA_MODES.map((mode) => {
          const preset = CAMERA_PRESETS[mode];
          const active = cameraMode === mode;
          return (
            <button
              key={mode}
              type="button"
              aria-pressed={active}
              onClick={() => onCameraModeChange(mode)}
              className={`px-2 sm:px-2.5 py-1 rounded-md text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-300 ${
                active
                  ? 'bg-white/18 text-white border border-white/20 shadow-sm'
                  : 'text-slate-300/85 hover:text-white hover:bg-white/[0.08] border border-transparent'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {/* Live FOV Stepper & Contextual Hint */}
      <div className="mt-2 pt-1.5 border-t border-white/10 flex items-center gap-2 text-[11px] text-slate-300/80">
        <div className="flex items-center gap-1 shrink-0">
          <span className="text-slate-400">FOV:</span>
          <button
            type="button"
            aria-label="Decrease Field of View"
            onClick={() => onFovChange(Math.max(38, fov - 5))}
            className="w-4 h-4 rounded bg-white/[0.07] hover:bg-white/15 flex items-center justify-center text-slate-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-300"
          >
            <Minus className="w-2.5 h-2.5" aria-hidden="true" />
          </button>
          <span className="font-mono-tabular text-slate-100 w-7 text-center">{fov}°</span>
          <button
            type="button"
            aria-label="Increase Field of View"
            onClick={() => onFovChange(Math.min(82, fov + 5))}
            className="w-4 h-4 rounded bg-white/[0.07] hover:bg-white/15 flex items-center justify-center text-slate-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-300"
          >
            <Plus className="w-2.5 h-2.5" aria-hidden="true" />
          </button>
        </div>
        <span className="text-white/20 hidden sm:inline" aria-hidden="true">
          |
        </span>
        <span className="hidden sm:inline truncate" title={activePreset.hint}>
          {activePreset.hint}
        </span>
      </div>
    </div>
  );
};
