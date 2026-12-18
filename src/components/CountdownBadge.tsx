import React, { useEffect, useState } from 'react';
import { getChristmasCountdown, padTwo } from '../utils/countdown';

export const CountdownBadge: React.FC = () => {
  const [countdown, setCountdown] = useState(() => getChristmasCountdown());

  useEffect(() => {
    const interval = window.setInterval(() => {
      setCountdown(getChristmasCountdown());
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  if (countdown.isChristmasDay) {
    return (
      <div
        className="glass-surface rounded-xl px-4 py-2.5 text-right pointer-events-auto"
        aria-label="Christmas Day celebration"
      >
        <p className="font-display text-lg font-medium tracking-wide text-amber-200 leading-tight">
          Merry Christmas
        </p>
        <p className="text-[11px] text-slate-300/80 mt-0.5">December 25</p>
      </div>
    );
  }

  const units = [
    { value: padTwo(countdown.days), label: 'd' },
    { value: padTwo(countdown.hours), label: 'h' },
    { value: padTwo(countdown.minutes), label: 'm' },
    { value: padTwo(countdown.seconds), label: 's' },
  ];

  return (
    <div
      className="glass-surface rounded-xl px-2.5 py-1.5 sm:px-4 sm:py-2.5 pointer-events-auto shrink-0"
      aria-label={`Countdown to Christmas: ${countdown.days} days, ${countdown.hours} hours, ${countdown.minutes} minutes, ${countdown.seconds} seconds`}
    >
      <p className="text-[10px] sm:text-[11px] text-slate-300/75 tracking-wide leading-none mb-1 sm:mb-1.5 text-right whitespace-nowrap">
        Until Christmas · Dec 25
      </p>
      <div className="flex items-baseline justify-end gap-1.5 sm:gap-2.5 font-mono-tabular">
        {units.map((unit, idx) => (
          <React.Fragment key={unit.label}>
            <div className="flex items-baseline gap-0.5">
              <span className="text-xs sm:text-base font-medium text-amber-100 leading-none">
                {unit.value}
              </span>
              <span className="text-[10px] sm:text-[11px] text-slate-400 leading-none">
                {unit.label}
              </span>
            </div>
            {idx < units.length - 1 && (
              <span className="text-slate-500/70 text-[10px] sm:text-xs leading-none" aria-hidden="true">
                :
              </span>
            )}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
};
