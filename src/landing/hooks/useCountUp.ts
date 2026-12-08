import { useEffect, useState } from "react";

function easeOutCubic(t: number) {
  return 1 - Math.pow(1 - t, 3);
}

export function useCountUp(target: number, durationMs = 2000, delayMs = 1200) {
  const [value, setValue] = useState(0);

  useEffect(() => {
    let frame = 0;
    let start: number | null = null;
    let started = false;

    const delayTimer = window.setTimeout(() => {
      started = true;
    }, delayMs);

    const tick = (now: number) => {
      if (!started) {
        frame = requestAnimationFrame(tick);
        return;
      }
      if (start === null) start = now;
      const progress = Math.min(1, (now - start) / durationMs);
      setValue(Math.round(easeOutCubic(progress) * target));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => {
      window.clearTimeout(delayTimer);
      cancelAnimationFrame(frame);
    };
  }, [target, durationMs, delayMs]);

  return value;
}
