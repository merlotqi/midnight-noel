import React from 'react';
import {
  ChevronDown,
  ChevronUp,
  Flame,
  Orbit,
  Snowflake,
  TreePine,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { getSnowParameters, THEME_PALETTES, ThemeId, TreeMode } from '../utils/treeMath';

interface ControlDockProps {
  snowDensity: number;
  onSnowDensityChange: (val: number) => void;
  themeId: ThemeId;
  onThemeChange: (id: ThemeId) => void;
  treeMode: TreeMode;
  onTreeModeChange: (mode: TreeMode) => void;
  audioEnabled: boolean;
  onToggleAudio: () => void;
  wishComposerOpen: boolean;
  onToggleWishComposer: () => void;
  wishCount: number;
  dockCollapsed: boolean;
  onToggleDockCollapsed: () => void;
}

const THEME_LIST: ThemeId[] = ['classic-gold', 'nordic-aurora', 'crimson-hearth'];

export const ControlDock: React.FC<ControlDockProps> = ({
  snowDensity,
  onSnowDensityChange,
  themeId,
  onThemeChange,
  treeMode,
  onTreeModeChange,
  audioEnabled,
  onToggleAudio,
  wishComposerOpen,
  onToggleWishComposer,
  wishCount,
  dockCollapsed,
  onToggleDockCollapsed,
}) => {
  const snowMeta = getSnowParameters(snowDensity, 1800);

  return (
    <div className="fixed bottom-3 sm:bottom-5 left-1/2 -translate-x-1/2 z-20 w-[min(1060px,calc(100vw-20px))] flex flex-col items-center pointer-events-none">
      {/* Collapsible Cinema / Zen Mode Toggle Tab */}
      <button
        type="button"
        onClick={onToggleDockCollapsed}
        aria-expanded={!dockCollapsed}
        aria-label={dockCollapsed ? 'Show Controls' : 'Hide Controls'}
        className="pointer-events-auto mb-1.5 glass-surface rounded-lg px-3 py-1 text-[11px] font-medium text-slate-300 hover:text-white transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-300"
      >
        {dockCollapsed ? (
          <>
            <ChevronUp className="w-3.5 h-3.5 text-amber-200" aria-hidden="true" />
            <span>Show Controls</span>
          </>
        ) : (
          <>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
            <span>Hide Controls</span>
          </>
        )}
      </button>

      {/* Unified Floating Bottom Controls Dock */}
      {!dockCollapsed && (
        <div
          role="region"
          aria-label="Scene Controls"
          className="pointer-events-auto w-full glass-surface rounded-2xl px-3 py-2.5 sm:px-4 sm:py-3 transition-all duration-200"
        >
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 lg:gap-3.5">
            {/* 1. Snow Density Slider */}
            <div className="flex items-center gap-2.5 min-w-0 lg:w-[172px] shrink-0">
              <Snowflake className="w-4 h-4 text-sky-200 shrink-0" aria-hidden="true" />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <label htmlFor="snow-density-slider" className="text-slate-300 font-medium">
                    Snowfall
                  </label>
                  <span className="text-sky-200/90 truncate ml-2">{snowMeta.label}</span>
                </div>
                <input
                  id="snow-density-slider"
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={snowDensity}
                  onChange={(e) => onSnowDensityChange(parseFloat(e.target.value))}
                  aria-label="Snow Density"
                  className="snow-slider w-full"
                />
              </div>
            </div>

            <div className="hidden lg:block w-px h-7 bg-white/10 shrink-0" aria-hidden="true" />

            {/* 2. Color Theme Switcher */}
            <div
              role="group"
              aria-label="Color Theme"
              className="grid grid-cols-3 lg:flex lg:items-center gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/10"
            >
              {THEME_LIST.map((id) => {
                const palette = THEME_PALETTES[id];
                const active = themeId === id;
                const shortLabel =
                  id === 'classic-gold' ? 'Gold' : id === 'nordic-aurora' ? 'Aurora' : 'Crimson';
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    aria-label={palette.label}
                    onClick={() => onThemeChange(id)}
                    className={`flex items-center justify-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-300 ${
                      active
                        ? 'bg-white/15 text-white shadow-sm'
                        : 'text-slate-300/80 hover:text-white hover:bg-white/[0.06]'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: palette.swatchHex }}
                      aria-hidden="true"
                    />
                    <span className="hidden sm:inline">{palette.label}</span>
                    <span className="sm:hidden">{shortLabel}</span>
                  </button>
                );
              })}
            </div>

            <div className="hidden lg:block w-px h-7 bg-white/10 shrink-0" aria-hidden="true" />

            {/* 3. Tree Mode Toggle + Wishing Lantern CTA + Ambient Audio */}
            <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
              {/* Tree <-> Galaxy Mode Toggle */}
              <div
                role="group"
                aria-label="Tree Mode"
                className="flex items-center gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/10"
              >
                <button
                  type="button"
                  aria-pressed={treeMode === 'tree'}
                  onClick={() => onTreeModeChange('tree')}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-300 ${
                    treeMode === 'tree'
                      ? 'bg-white/14 text-white'
                      : 'text-slate-300/80 hover:text-white'
                  }`}
                >
                  <TreePine className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
                  <span>Tree</span>
                </button>
                <button
                  type="button"
                  aria-pressed={treeMode === 'galaxy'}
                  onClick={() => onTreeModeChange('galaxy')}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-300 ${
                    treeMode === 'galaxy'
                      ? 'bg-white/14 text-white'
                      : 'text-slate-300/80 hover:text-white'
                  }`}
                >
                  <Orbit className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
                  <span>Galaxy</span>
                </button>
              </div>

              {/* Make a Wish Primary Action */}
              <button
                type="button"
                onClick={onToggleWishComposer}
                aria-expanded={wishComposerOpen}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-300 ${
                  wishComposerOpen
                    ? 'bg-amber-300 text-slate-950'
                    : 'bg-amber-400/90 hover:bg-amber-300 text-slate-950'
                }`}
              >
                <Flame className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Send Wish</span>
                <span className="text-[11px] font-mono-tabular opacity-75">({wishCount})</span>
              </button>

              {/* Ambient Audio Toggle */}
              <button
                type="button"
                onClick={onToggleAudio}
                aria-pressed={audioEnabled}
                aria-label={audioEnabled ? 'Mute Ambient Audio' : 'Enable Ambient Audio'}
                title={audioEnabled ? 'Mute Ambient Audio' : 'Enable Ambient Audio'}
                className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-300 ${
                  audioEnabled
                    ? 'bg-amber-400/20 border-amber-300/40 text-amber-200'
                    : 'bg-white/[0.05] border-white/10 text-slate-300 hover:text-white hover:bg-white/10'
                }`}
              >
                {audioEnabled ? (
                  <Volume2 className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <VolumeX className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
