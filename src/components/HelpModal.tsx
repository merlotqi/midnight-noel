import React from 'react';
import { Camera, Flame, Keyboard, Mouse, Sparkles, X } from 'lucide-react';

interface HelpModalProps {
  open: boolean;
  onClose: () => void;
}

export const HelpModal: React.FC<HelpModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/60"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="help-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md glass-surface rounded-2xl p-5 sm:p-6 shadow-2xl border border-white/15"
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <h2
              id="help-modal-title"
              className="font-display text-2xl font-medium text-amber-100 leading-tight"
            >
              Controls & Guide
            </h2>
            <p className="text-xs text-slate-300/80 mt-0.5">
              Explore freely around the frozen alpine cove
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close help dialog"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-300"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-3 text-xs text-slate-200">
          <div className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white/[0.04] border border-white/10">
            <Mouse className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-semibold text-white">Camera Navigation</p>
              <p className="text-slate-300/85 mt-0.5 leading-relaxed">
                Drag to rotate, right-drag (or two-finger drag) to pan across the lake, and scroll
                or pinch to zoom from close-up crystal views out to the full forest cove.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white/[0.04] border border-white/10">
            <Sparkles className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-semibold text-white">Interactive Magic</p>
              <p className="text-slate-300/85 mt-0.5 leading-relaxed">
                Click the tree to send a golden wave upward with fireworks. Sweep your cursor to
                part falling snow with stardust, and click any floating lantern to read its wish.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white/[0.04] border border-white/10">
            <Keyboard className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="w-full">
              <p className="font-semibold text-white mb-1.5">Keyboard Shortcuts</p>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-slate-300">
                <div className="flex items-center justify-between">
                  <span>Camera Modes</span>
                  <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-amber-200 font-mono-tabular">
                    1–4
                  </kbd>
                </div>
                <div className="flex items-center justify-between">
                  <span>Free Cam Fly</span>
                  <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-amber-200 font-mono-tabular">
                    WASD / QE
                  </kbd>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1">
                    <Camera className="w-3 h-3 text-slate-400" aria-hidden="true" />
                    Photo Mode
                  </span>
                  <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-amber-200 font-mono-tabular">
                    P
                  </kbd>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1">
                    <Flame className="w-3 h-3 text-slate-400" aria-hidden="true" />
                    Release Lantern
                  </span>
                  <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-amber-200 font-mono-tabular">
                    Space
                  </kbd>
                </div>
                <div className="flex items-center justify-between">
                  <span>Hide Dock</span>
                  <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-amber-200 font-mono-tabular">
                    H
                  </kbd>
                </div>
                <div className="flex items-center justify-between">
                  <span>Dismiss / Exit</span>
                  <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-amber-200 font-mono-tabular">
                    Esc
                  </kbd>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
