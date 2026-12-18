import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { WinterAudioEngine } from './audio/winterAudio';
import { ChristmasSceneCanvas } from './components/ChristmasSceneCanvas';
import { ControlDock } from './components/ControlDock';
import { CountdownBadge } from './components/CountdownBadge';
import { WishOverlay } from './components/WishOverlay';
import { ThemeId, TreeMode } from './utils/treeMath';
import { createUserWish, loadStoredWishes, saveWishes, WishLanternData } from './utils/wishes';

export default function App() {
  const skipIntro = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  }, []);

  const [themeId, setThemeId] = useState<ThemeId>('classic-gold');
  const [treeMode, setTreeMode] = useState<TreeMode>('tree');
  const [snowDensity, setSnowDensity] = useState<number>(0.42);
  const [audioEnabled, setAudioEnabled] = useState<boolean>(false);
  const [wishes, setWishes] = useState<WishLanternData[]>(() => loadStoredWishes());
  const [selectedWishId, setSelectedWishId] = useState<string | null>(null);
  const [wishComposerOpen, setWishComposerOpen] = useState<boolean>(false);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [isSoftwareGl, setIsSoftwareGl] = useState<boolean>(true);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [burstCount, setBurstCount] = useState<number>(0);

  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<WinterAudioEngine | null>(null);

  useEffect(() => {
    const engine = new WinterAudioEngine();
    audioRef.current = engine;
    return () => {
      engine.dispose();
      audioRef.current = null;
    };
  }, []);

  // Keyboard shortcut 'H' to toggle Cinema / Zen mode (when not typing inside an input)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === 'Escape') {
        setWishComposerOpen(false);
        setSelectedWishId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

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
      data-bursts={burstCount}
      data-wish-count={wishes.length}
      className={`relative w-full h-full overflow-hidden bg-[#050814] ${
        isSoftwareGl ? '' : 'gpu-accelerated'
      }`}
    >
      {/* Full-Viewport Interactive 3D Scene */}
      {webglError ? (
        <div className="fixed inset-0 flex items-center justify-center p-6 bg-gradient-to-b from-[#050814] to-[#0f172a]">
          <div className="glass-surface rounded-2xl p-6 max-w-md text-center">
            <h1 className="font-display text-3xl text-amber-200 mb-2">Midnight Noël</h1>
            <p className="text-sm text-slate-300">{webglError}</p>
          </div>
        </div>
      ) : (
        <ChristmasSceneCanvas
          themeId={themeId}
          treeMode={treeMode}
          snowDensity={snowDensity}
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

      {/* Top HUD Bar: Minimal Editorial Title (Left) & Live Countdown (Right) */}
      <header className="fixed top-0 inset-x-0 z-10 px-3.5 py-3.5 sm:px-7 sm:py-6 flex items-start justify-between gap-3 pointer-events-none">
        <div className="pointer-events-auto min-w-0">
          <h1 className="font-display text-xl sm:text-4xl font-medium tracking-wide text-slate-50 leading-none whitespace-nowrap">
            Midnight Noël
          </h1>
          <p className="hidden sm:block text-xs text-slate-300/75 mt-1.5 tracking-wide">
            Drag to orbit · Click the tree to ignite · Tap floating lanterns to read wishes
          </p>
        </div>

        <CountdownBadge />
      </header>

      {/* Wishing Lantern Composer & 3D-Tracked Wish Tooltip */}
      <WishOverlay
        composerOpen={wishComposerOpen}
        onCloseComposer={() => setWishComposerOpen(false)}
        onSubmitWish={handleSubmitWish}
        selectedWish={selectedWish}
        onCloseTooltip={() => setSelectedWishId(null)}
        onCycleWish={handleCycleWish}
        tooltipRef={tooltipRef}
      />

      {/* Unified Collapsible Bottom Floating Controls Dock */}
      <ControlDock
        snowDensity={snowDensity}
        onSnowDensityChange={handleSnowDensityChange}
        themeId={themeId}
        onThemeChange={setThemeId}
        treeMode={treeMode}
        onTreeModeChange={handleTreeModeChange}
        audioEnabled={audioEnabled}
        onToggleAudio={handleToggleAudio}
        wishComposerOpen={wishComposerOpen}
        onToggleWishComposer={() => {
          setWishComposerOpen((open) => !open);
        }}
        wishCount={wishes.length}
        dockCollapsed={dockCollapsed}
        onToggleDockCollapsed={() => setDockCollapsed((c) => !c)}
      />
    </main>
  );
}
