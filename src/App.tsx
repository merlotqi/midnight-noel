import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Settings } from 'lucide-react';
import { WinterAudioEngine } from './audio/winterAudio';
import { CameraControlsPanel } from './components/CameraControlsPanel';
import { ChristmasSceneCanvas } from './components/ChristmasSceneCanvas';
import { ControlDock } from './components/ControlDock';
import { CountdownBadge } from './components/CountdownBadge';
import { HelpModal } from './components/HelpModal';
import { WishOverlay } from './components/WishOverlay';
import { CameraMode, ThemeId, TreeMode } from './utils/treeMath';
import { createUserWish, loadStoredWishes, saveWishes, WishLanternData } from './utils/wishes';

const QUICK_LANTERN_WISHES = [
  'Peace on earth and starlit wonder for every home.',
  'May golden warmth and quiet joy fill this winter night.',
  'Wishing bright skies, soft snow, and gentle hearts.',
  'Health, laughter, and magic beneath the northern lights.',
  'May every dream rise like a lantern into the midnight sky.',
];

export default function App() {
  const skipIntro = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  }, []);

  const [themeId, setThemeId] = useState<ThemeId>('classic-gold');
  const [treeMode, setTreeMode] = useState<TreeMode>('tree');
  const [cameraMode, setCameraMode] = useState<CameraMode>('orbit');
  const [fov, setFov] = useState<number>(55);
  const [snowDensity, setSnowDensity] = useState<number>(0.36);
  const [wind, setWind] = useState<number>(0.32);
  const [auroraIntensity, setAuroraIntensity] = useState<number>(0.52);
  const [audioEnabled, setAudioEnabled] = useState<boolean>(false);
  const [wishes, setWishes] = useState<WishLanternData[]>(() => loadStoredWishes());
  const [selectedWishId, setSelectedWishId] = useState<string | null>(null);
  const [wishComposerOpen, setWishComposerOpen] = useState<boolean>(false);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [photoMode, setPhotoMode] = useState<boolean>(false);
  const [helpOpen, setHelpOpen] = useState<boolean>(false);
  const [isSoftwareGl, setIsSoftwareGl] = useState<boolean>(true);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [burstCount, setBurstCount] = useState<number>(0);

  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<WinterAudioEngine | null>(null);
  const quickWishCounterRef = useRef<number>(0);

  useEffect(() => {
    const engine = new WinterAudioEngine();
    audioRef.current = engine;
    return () => {
      engine.dispose();
      audioRef.current = null;
    };
  }, []);

  const handleReleaseLantern = useCallback(() => {
    const phrase = QUICK_LANTERN_WISHES[quickWishCounterRef.current % QUICK_LANTERN_WISHES.length];
    quickWishCounterRef.current += 1;
    setWishes((prev) => {
      const created = createUserWish(phrase, prev.length);
      const next = [...prev, created];
      saveWishes(next);
      return next;
    });
    audioRef.current?.playLanternLaunchChime();
  }, []);

  // Keyboard shortcuts: 1-4 Camera modes, P Photo Mode, H Hide Controls, Space Release Lantern, Esc dismiss
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === '1') {
        setCameraMode('orbit');
      } else if (e.key === '2') {
        setCameraMode('free');
      } else if (e.key === '3') {
        setCameraMode('cinematic');
      } else if (e.key === '4') {
        setCameraMode('top-down');
      } else if (e.key === 'p' || e.key === 'P') {
        setPhotoMode((prev) => !prev);
      } else if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if (e.code === 'Space') {
        e.preventDefault();
        handleReleaseLantern();
      } else if (e.key === 'Escape') {
        setPhotoMode(false);
        setHelpOpen(false);
        setWishComposerOpen(false);
        setSelectedWishId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleReleaseLantern]);

  const handleSnowDensityChange = useCallback((val: number) => {
    setSnowDensity(val);
    audioRef.current?.setSnowDensity(val);
  }, []);

  const handleTreeModeChange = useCallback((nextMode: TreeMode) => {
    setTreeMode((prev) => {
      if (prev !== nextMode) {
        audioRef.current?.playModeMorphSweep(nextMode === 'galaxy');
      }
      return nextMode;
    });
  }, []);

  const handleToggleAudio = useCallback(() => {
    setAudioEnabled((prev) => {
      const next = !prev;
      audioRef.current?.setEnabled(next);
      return next;
    });
  }, []);

  const handleTreeBurst = useCallback(() => {
    setBurstCount((c) => c + 1);
    audioRef.current?.playTreeBurstChime();
  }, []);

  const handleSubmitWish = useCallback(
    (sanitizedText: string) => {
      const created = createUserWish(sanitizedText, wishes.length);
      setWishes((prev) => {
        const next = [...prev, created];
        saveWishes(next);
        return next;
      });
      setSelectedWishId(created.id);
      setWishComposerOpen(false);
      audioRef.current?.playLanternLaunchChime();
    },
    [wishes.length]
  );

  const handleCycleWish = useCallback(() => {
    setWishes((current) => {
      if (current.length === 0) return current;
      setSelectedWishId((prevId) => {
        const idx = current.findIndex((w) => w.id === prevId);
        const nextIdx = idx === -1 ? current.length - 1 : (idx + 1) % current.length;
        return current[nextIdx].id;
      });
      return current;
    });
  }, []);

  const selectedWish = useMemo(
    () => wishes.find((w) => w.id === selectedWishId) ?? null,
    [wishes, selectedWishId]
  );

  return (
    <main
      data-theme={themeId}
      data-mode={treeMode}
      data-camera-mode={cameraMode}
      data-photo-mode={photoMode ? 'on' : 'off'}
      data-bursts={burstCount}
      data-wish-count={wishes.length}
      className={`relative w-full h-full overflow-hidden bg-[#030816] ${
        isSoftwareGl ? '' : 'gpu-accelerated'
      }`}
    >
      {/* Full-Viewport Interactive 3D Alpine Winter Scene */}
      {webglError ? (
        <div className="fixed inset-0 flex items-center justify-center p-6 bg-gradient-to-b from-[#030816] to-[#0f172a]">
          <div className="glass-surface rounded-2xl p-6 max-w-md text-center">
            <h1 className="font-display text-3xl text-amber-200 mb-2">Midnight Noël</h1>
            <p className="text-sm text-slate-300">{webglError}</p>
          </div>
        </div>
      ) : (
        <ChristmasSceneCanvas
          themeId={themeId}
          treeMode={treeMode}
          cameraMode={cameraMode}
          fov={fov}
          snowDensity={snowDensity}
          wind={wind}
          auroraIntensity={auroraIntensity}
          wishes={wishes}
          selectedWishId={selectedWishId}
          skipIntro={skipIntro}
          tooltipRef={tooltipRef}
          onSelectWish={setSelectedWishId}
          onTreeBurst={handleTreeBurst}
          onGpuDetected={setIsSoftwareGl}
          onWebglError={setWebglError}
        />
      )}

      {/* Clean Photo Mode Exit Trigger */}
      {photoMode && (
        <button
          type="button"
          onClick={() => setPhotoMode(false)}
          className="fixed bottom-4 right-4 z-30 glass-surface rounded-xl px-3.5 py-2 text-xs font-medium text-slate-200 hover:text-white flex items-center gap-1.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-300"
        >
          <Camera className="w-3.5 h-3.5 text-amber-200" aria-hidden="true" />
          <span>Exit Photo Mode</span>
        </button>
      )}

      {/* Top HUD Bar: Editorial Title + Camera Freedom Panel (Left) & Countdown + Settings/Help (Right) */}
      {!photoMode && (
        <header className="fixed top-0 inset-x-0 z-10 px-3.5 py-3.5 sm:px-6 sm:py-5 flex items-start justify-between gap-3 pointer-events-none">
          <div className="min-w-0">
            <div className="pointer-events-auto">
              <h1 className="font-display text-2xl sm:text-4xl font-semibold tracking-wide text-amber-100 leading-none whitespace-nowrap drop-shadow-sm">
                Midnight Noël
              </h1>
              <p className="text-[11px] sm:text-xs text-slate-300/80 mt-1 tracking-wide">
                3D Interactive Experience
              </p>
            </div>

            <CameraControlsPanel
              cameraMode={cameraMode}
              onCameraModeChange={setCameraMode}
              fov={fov}
              onFovChange={setFov}
            />
          </div>

          <div className="flex flex-col items-end gap-2 shrink-0">
            <CountdownBadge />
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              aria-label="Settings and Help"
              className="pointer-events-auto glass-surface rounded-xl px-3 py-1.5 text-[11px] sm:text-xs font-medium text-slate-200 hover:text-white hover:bg-white/10 transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-300"
            >
              <Settings className="w-3.5 h-3.5 text-slate-300" aria-hidden="true" />
              <span>Settings / Help</span>
            </button>
          </div>
        </header>
      )}

      {/* Wishing Lantern Composer & 3D-Tracked Wish Tooltip */}
      <WishOverlay
        composerOpen={wishComposerOpen && !photoMode}
        onCloseComposer={() => setWishComposerOpen(false)}
        onSubmitWish={handleSubmitWish}
        selectedWish={photoMode ? null : selectedWish}
        onCloseTooltip={() => setSelectedWishId(null)}
        onCycleWish={handleCycleWish}
        tooltipRef={tooltipRef}
      />

      {/* Settings / Controls Guide Modal */}
      <HelpModal open={helpOpen && !photoMode} onClose={() => setHelpOpen(false)} />

      {/* Unified Collapsible Bottom Floating Controls Dock */}
      {!photoMode && (
        <ControlDock
          snowDensity={snowDensity}
          onSnowDensityChange={handleSnowDensityChange}
          wind={wind}
          onWindChange={setWind}
          auroraIntensity={auroraIntensity}
          onAuroraIntensityChange={setAuroraIntensity}
          themeId={themeId}
          onThemeChange={setThemeId}
          treeMode={treeMode}
          onTreeModeChange={handleTreeModeChange}
          audioEnabled={audioEnabled}
          onToggleAudio={handleToggleAudio}
          onReleaseLantern={handleReleaseLantern}
          wishComposerOpen={wishComposerOpen}
          onToggleWishComposer={() => {
            setWishComposerOpen((open) => !open);
          }}
          onEnterPhotoMode={() => {
            setWishComposerOpen(false);
            setHelpOpen(false);
            setSelectedWishId(null);
            setPhotoMode(true);
          }}
          dockCollapsed={dockCollapsed}
          onToggleDockCollapsed={() => setDockCollapsed((c) => !c)}
        />
      )}
    </main>
  );
}
