// The clock runs while this UI is visible. Removing it cancels pending cues and scene transitions.
export function visibleClock(element: HTMLElement) {
  let elapsed = 0, last = 0, frame = 0;
  let draw: ((ms: number) => void) | undefined;
  const pending = new Set<{ at: number; run: () => void }>();
  const tick = (now: number) => {
    if (!element.isConnected) return;
    if (document.hidden || element.closest("[inert]")) last = 0;
    else {
      // A suspended tab can resume without a single hidden frame.
      if (last) elapsed += Math.min(100, Math.max(0, now - last));
      last = now;
      for (const task of pending) if (task.at <= elapsed) { pending.delete(task); task.run(); }
      draw?.(elapsed);
    }
    frame = draw || pending.size ? requestAnimationFrame(tick) : 0;
  };
  const start = () => { if (!frame) { last = 0; frame = requestAnimationFrame(tick); } };
  return {
    after: (ms: number, run: () => void) => { pending.add({ at: elapsed + ms, run }); start(); },
    animate: (paint: (ms: number) => void) => { draw = paint; start(); },
    stop: () => { cancelAnimationFrame(frame); frame = 0; pending.clear(); draw = undefined; },
  };
}
