import React, { useState } from 'react';
import { ChevronRight, Send, X } from 'lucide-react';
import { MAX_WISH_LENGTH, validateWishText, WishLanternData } from '../utils/wishes';

interface WishOverlayProps {
  composerOpen: boolean;
  onCloseComposer: () => void;
  onSubmitWish: (sanitizedText: string) => void;
  selectedWish: WishLanternData | null;
  onCloseTooltip: () => void;
  onCycleWish: () => void;
  tooltipRef: React.RefObject<HTMLDivElement | null>;
}

export const WishOverlay: React.FC<WishOverlayProps> = ({
  composerOpen,
  onCloseComposer,
  onSubmitWish,
  selectedWish,
  onCloseTooltip,
  onCycleWish,
  tooltipRef,
}) => {
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateWishText(draft);
    if (!check.valid) {
      setError(check.error ?? 'Please write a short Christmas wish.');
      return;
    }
    setError(null);
    setDraft('');
    onSubmitWish(check.sanitized);
  };

  return (
    <>
      {/* Sleek Glass Tooltip anchored dynamically over the selected 3D Wishing Lantern */}
      {selectedWish && (
        <div
          ref={tooltipRef}
          role="dialog"
          aria-label="Wishing Lantern Message"
          className="fixed top-0 left-0 z-30 w-[min(300px,calc(100vw-32px))] glass-surface rounded-2xl p-4 pointer-events-auto"
          style={{
            transform: 'translate3d(50vw, 32vh, 0) translate(-50%, -100%)',
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <p className="text-[11px] font-medium text-amber-200/90 tracking-wide">
              Wishing Lantern · {selectedWish.author || 'Midnight Guest'}
            </p>
            <button
              type="button"
              onClick={onCloseTooltip}
              aria-label="Close wish tooltip"
              className="text-slate-400 hover:text-white transition-colors -mt-0.5 -mr-0.5 p-1 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-300 rounded"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <p className="font-display text-lg sm:text-xl text-slate-50 leading-snug mt-2">
            “{selectedWish.text}”
          </p>

          <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between">
            <span className="text-[11px] text-slate-400">Drifting skyward</span>
            <button
              type="button"
              onClick={onCycleWish}
              className="text-[11px] font-medium text-amber-200 hover:text-amber-100 flex items-center gap-0.5 cursor-pointer transition-colors"
            >
              <span>Next lantern</span>
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Floating Glass Wishing Lantern Composer Popover */}
      {composerOpen && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label="Send a Christmas Wish"
          className="fixed bottom-32 sm:bottom-28 left-1/2 -translate-x-1/2 z-30 w-[min(420px,calc(100vw-28px))] glass-surface rounded-2xl p-4 sm:p-5 pointer-events-auto"
        >
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="font-display text-2xl font-medium text-amber-100 leading-none">
                Release a Wishing Lantern
              </h2>
              <p className="text-xs text-slate-300/80 mt-1">
                Your wish folds into warm light and floats into the winter sky.
              </p>
            </div>
            <button
              type="button"
              onClick={onCloseComposer}
              aria-label="Close wish composer"
              className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <form onSubmit={handleSubmit} noValidate>
            <label htmlFor="christmas-wish-input" className="sr-only">
              Christmas Wish
            </label>
            <textarea
              id="christmas-wish-input"
              rows={2}
              maxLength={MAX_WISH_LENGTH}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Write a short Christmas wish..."
              className="w-full rounded-xl bg-slate-950/65 border border-white/12 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-400/70 focus:outline-none focus:border-amber-300/60 resize-none"
            />

            {error && (
              <p role="alert" className="text-xs text-rose-300 mt-1.5">
                {error}
              </p>
            )}

            <div className="mt-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 text-[11px] text-slate-400">
                <span className="font-mono-tabular">
                  {draft.trim().length}/{MAX_WISH_LENGTH}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onCloseComposer();
                    onCycleWish();
                  }}
                  className="text-sky-200/85 hover:text-sky-100 underline underline-offset-2 cursor-pointer"
                >
                  Read floating wishes
                </button>
              </div>

              <button
                type="submit"
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Send</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
};
