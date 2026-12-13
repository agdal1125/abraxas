// Advance an errand only while its board can be played. Settings and rotation put
// inert on different ancestors. A replaced board must never wake up and submit a win.
export function boardClock(board: HTMLElement) {
  let elapsed = 0, previous: number | null = null, frame: number | null = null;
  let update: ((ms: number) => void) | undefined;
  const cues: { at: number; play: () => void }[] = [];
  const active = () => board.isConnected && !board.ownerDocument.hidden && !board.closest("[inert], [hidden]");
  function stop() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = previous = null;
    cues.length = 0;
    update = undefined;
  }
  function request() {
    if (frame === null) frame = requestAnimationFrame(tick);
  }
  function tick(now: number) {
    if (!board.isConnected) { stop(); return; }
    frame = null;
    if (!active()) { previous = null; request(); return; }
    // Some browsers suspend RAF without a final hidden frame. Don't skip the
    // pattern or fly past the oven window when the tab becomes visible again.
    if (previous !== null) elapsed += Math.min(100, Math.max(0, now - previous));
    previous = now;
    update?.(elapsed);
    while (cues.length && cues[0]!.at <= elapsed) cues.shift()!.play();
    if (update || cues.length) request();
    else previous = null;
  }
  return {
    active, stop,
    after(ms: number, play: () => void) {
      cues.push({ at: elapsed + ms, play });
      cues.sort((a, b) => a.at - b.at);
      request();
    },
    animate(fn: (ms: number) => void) { update = fn; request(); },
  };
}
