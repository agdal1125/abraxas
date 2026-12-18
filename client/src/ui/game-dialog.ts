// A native modal escapes inert ancestors. Yield the top layer to rotation and graphics recovery.
export function showGameDialog(dialog: HTMLDialogElement, opener: HTMLElement, onDismiss: () => void): void {
  const reading = dialog.querySelector("ul");
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  let paused = false, offset = 0;
  let focus: HTMLElement | null = null;
  reading?.addEventListener("scroll", () => {
    if (!paused && window.innerHeight <= window.innerWidth) offset = reading.scrollTop;
  }, options);
  window.addEventListener("abraxas:viewport", () => {
    if (dialog.closest("[inert]")) {
      if (!dialog.open) return;
      paused = true;
      focus = dialog.querySelector<HTMLElement>(":focus");
      dialog.close();
    } else if (paused) {
      paused = false;
      dialog.showModal();
      if (reading) reading.scrollTop = offset;
      focus?.focus({ preventScroll: true });
    }
  }, options);
  dialog.addEventListener("close", () => {
    // A queued close event can arrive after the same dialog has resumed.
    if (paused || dialog.open) return;
    listeners.abort();
    dialog.remove();
    onDismiss();
    opener.focus({ preventScroll: true });
  }, options);
  dialog.showModal();
}
