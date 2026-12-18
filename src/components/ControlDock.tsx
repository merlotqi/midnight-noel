import React from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Flame,
  Orbit,
  Sparkles,
  TreePine,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { THEME_PALETTES, ThemeId, TreeMode } from '../utils/treeMath';

interface ControlDockProps {
  snowDensity: number;
  onSnowDensityChange: (val: number) => void;
  wind: number;
  onWindChange: (val: number) => void;
  auroraIntensity: number;
  onAuroraIntensityChange: (val: number) => void;
  themeId: ThemeId;
  onThemeChange: (id: ThemeId) => void;
  treeMode: TreeMode;
  onTreeModeChange: (mode: TreeMode) => void;
  audioEnabled: boolean;
  onToggleAudio: () => void;
  onReleaseLantern: () => void;
  wishComposerOpen: boolean;
  onToggleWishComposer: () => void;
  onEnterPhotoMode: () => void;
  dockCollapsed: boolean;
  onToggleDockCollapsed: () => void;
}

const THEME_LIST: ThemeId[] = ['classic-gold', 'nordic-aurora', 'crimson-hearth'];

export const ControlDock: React.FC<ControlDockProps> = ({
  snowDensity,
  onSnowDensityChange,
  wind,
  onWindChange,
  auroraIntensity,
  onAuroraIntensityChange,
  themeId,
  onThemeChange,
  treeMode,
  onTreeModeChange,
  audioEnabled,
  onToggleAudio,
  onReleaseLantern,
  wishComposerOpen,
  onToggleWishComposer,
  onEnterPhotoMode,
  dockCollapsed,
  onToggleDockCollapsed,
}) => {
  return (
    <div className="fixed bottom-3 sm:bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(1380px,calc(100vw-20px))] flex flex-col items-center pointer-events-none">
      {/* Collapsible Controls Tab */}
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

      {/* Unified Reference-Grade Bottom Controls Dock */}
      {!dockCollapsed && (
        <div
          role="region"
          aria-label="Scene Controls"
          className="pointer-events-auto w-full glass-surface rounded-2xl px-3 py-2 sm:px-3.5 sm:py-2.5 transition-all duration-200"
        >
          <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2.5 xl:gap-2.5">
            {/* 1. Environment Atmosphere Sliders: Snowfall, Wind, Aurora */}
            <div className="grid grid-cols-3 gap-2 sm:gap-3 xl:w-[330px] shrink-0">
              {/* Snowfall */}
              <div className="min-w-0">
                <div className="flex items-center justify-between text-[10px] sm:text-[11px] mb-0.5">
                  <label htmlFor="snow-density-slider" className="text-slate-200 font-medium">
                    Snowfall
                  </label>
                </div>
                <div className="flex items-center gap-1">
                  <span className="hidden 2xl:inline text-[10px] text-slate-400">Flurry</span>
                  <input
                    id="snow-density-slider"
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={snowDensity}
                    onChange={(e) => onSnowDensityChange(parseFloat(e.target.value))}
                    aria-label="Snowfall"
                    className="snow-slider flex-1 min-w-0"
                  />
                  <span className="hidden 2xl:inline text-[10px] text-slate-400">Blizzard</span>
                </div>
              </div>

              {/* Wind */}
              <div className="min-w-0">
                <div className="flex items-center justify-between text-[10px] sm:text-[11px] mb-0.5">
                  <label htmlFor="wind-slider" className="text-slate-200 font-medium">
                    Wind
                  </label>
                </div>
                <div className="flex items-center gap-1">
                  <span className="hidden 2xl:inline text-[10px] text-slate-400">Calm</span>
                  <input
                    id="wind-slider"
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={wind}
                    onChange={(e) => onWindChange(parseFloat(e.target.value))}
                    aria-label="Wind"
                    className="snow-slider flex-1 min-w-0"
                  />
                  <span className="hidden 2xl:inline text-[10px] text-slate-400">Gusty</span>
                </div>
              </div>

              {/* Aurora */}
              <div className="min-w-0">
                <div className="flex items-center justify-between text-[10px] sm:text-[11px] mb-0.5">
                  <label htmlFor="aurora-slider" className="text-slate-200 font-medium">
                    Aurora
                  </label>
                </div>
                <div className="flex items-center gap-1">
                  <span className="hidden 2xl:inline text-[10px] text-slate-400">Soft</span>
                  <input
                    id="aurora-slider"
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={auroraIntensity}
                    onChange={(e) => onAuroraIntensityChange(parseFloat(e.target.value))}
                    aria-label="Aurora"
                    className="snow-slider flex-1 min-w-0"
                  />
                  <span className="hidden 2xl:inline text-[10px] text-slate-400">Vivid</span>
                </div>
              </div>
            </div>

            <div className="hidden xl:block w-px h-7 bg-white/10 shrink-0" aria-hidden="true" />

            {/* 2. Color Theme Switcher + Tree / Galaxy Mode */}
            <div className="flex flex-wrap sm:flex-nowrap items-center justify-between xl:justify-center gap-1.5 shrink-0">
              <div
                role="group"
                aria-label="Color Theme"
                className="flex items-center gap-0.5 p-0.5 rounded-xl bg-white/[0.04] border border-white/10"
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
                      className={`flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-300 ${
                        active
                          ? 'bg-white/15 text-white shadow-sm'
                          : 'text-slate-300/80 hover:text-white hover:bg-white/[0.06]'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: palette.swatchHex }}
                        aria-hidden="true"
                      />
                      <span className="hidden md:inline">{palette.label}</span>
                      <span className="md:hidden">{shortLabel}</span>
                    </button>
                  );
                })}
              </div>

              {/* Tree <-> Galaxy Mode Toggle */}
              <div
                role="group"
                aria-label="Tree Mode"
                className="flex items-center gap-0.5 p-0.5 rounded-xl bg-white/[0.04] border border-white/10 shrink-0"
              >
                <button
                  type="button"
                  aria-pressed={treeMode === 'tree'}
                  onClick={() => onTreeModeChange('tree')}
                  className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-300 ${
                    treeMode === 'tree'
                      ? 'bg-white/15 text-white'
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
                  className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-300 ${
                    treeMode === 'galaxy'
                      ? 'bg-white/15 text-white'
                      : 'text-slate-300/80 hover:text-white'
                  }`}
                >
                  <Orbit className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
                  <span>Galaxy</span>
                </button>
              </div>
            </div>

            <div className="hidden xl:block w-px h-7 bg-white/10 shrink-0" aria-hidden="true" />

            {/* 3. Actions: Release Lantern, Send Wish, Audio Toggle, Photo Mode */}
            <div className="flex items-center justify-between sm:justify-end gap-1.5 sm:gap-2 shrink-0">
              {/* Instant Sky Lantern Release */}
              <button
                type="button"
                onClick={onReleaseLantern}
                className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold bg-amber-400/90 hover:bg-amber-300 text-slate-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-200"
              >
                <Flame className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Release Lantern</span>
              </button>

              {/* Custom Written Wish Composer */}
              <button
                type="button"
                onClick={onToggleWishComposer}
                aria-expanded={wishComposerOpen}
                className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-200 ${
                  wishComposerOpen
                    ? 'bg-amber-200 text-slate-950'
                    : 'bg-amber-300/90 hover:bg-amber-200 text-slate-950'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Send Wish</span>
              </button>

              {/* Audio On/Off */}
              <button
                type="button"
                onClick={onToggleAudio}
                aria-pressed={audioEnabled}
                aria-label={audioEnabled ? 'Mute Ambient Audio' : 'Enable Ambient Audio'}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-300 ${
                  audioEnabled
                    ? 'bg-amber-400/18 border-amber-300/40 text-amber-100'
                    : 'bg-white/[0.05] border-white/10 text-slate-300 hover:text-white hover:bg-white/10'
                }`}
              >
                {audioEnabled ? (
                  <Volume2 className="w-3.5 h-3.5 text-amber-200" aria-hidden="true" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                )}
                <span className="hidden sm:inline">Audio: {audioEnabled ? 'On' : 'Off'}</span>
              </button>

              {/* Photo Mode */}
              <button
                type="button"
                onClick={onEnterPhotoMode}
                aria-label="Enter Photo Mode"
                title="Hide all UI for clean fullscreen photography (Press P)"
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-white/10 bg-white/[0.05] hover:bg-white/12 text-slate-200 hover:text-white text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-300"
              >
                <Camera className="w-3.5 h-3.5 text-sky-200" aria-hidden="true" />
                <span className="hidden sm:inline">Photo Mode</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
