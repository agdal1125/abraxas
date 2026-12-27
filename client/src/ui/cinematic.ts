import "./cinematic.css";
import { FIRST_MEETING, PRELUDE, stillPrelude } from "./intro-hints";
import { setSound } from "./sfx";

/** `skipped` only when the player pressed skip. A fallback still that was read and continued counts as `ended`. */
export type PreludeOutcome = "ended" | "skipped";

export function playPrelude(
  host: HTMLElement,
  lang: "ko" | "en",
  copy: { play: string; pause: string; skip: string; continue: string; mute: string; unmute: string; sound: string; fallback: string },
): Promise<PreludeOutcome> {
  return new Promise(resolve => {
    const overlay = document.createElement("div");
    overlay.className = "cinematic waiting";
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "none";
    const message = document.createElement("p");
    const playback = document.createElement("button");
    const sound = document.createElement("button");
    const skip = document.createElement("button");
    playback.type = sound.type = skip.type = "button";
    playback.dataset.action = "play";
    playback.className = "is-primary";
    sound.dataset.action = "mute";
    skip.dataset.action = "skip";
    playback.textContent = copy.play;
    sound.hidden = true;
    // The name stays put while the visible text names the next action, so the pressed state always means "sound is on".
    sound.setAttribute("aria-label", copy.sound);
    const showSound = () => {
      sound.textContent = video.muted ? copy.unmute : copy.mute;
      sound.setAttribute("aria-pressed", String(!video.muted));
    };
    showSound();
    skip.textContent = copy.skip;
    overlay.append(video, message, playback, sound, skip);
    host.append(overlay);

    let fallback = false;
    let finished = false;
    let resume = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = (outcome: PreludeOutcome) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", syncVisibility);
      window.removeEventListener("abraxas:viewport", syncVisibility);
      video.removeEventListener("playing", onPlaying);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("ended", onEnded);
      video.removeEventListener("error", showFallback);
      playback.removeEventListener("click", togglePlayback);
      sound.removeEventListener("click", toggleSound);
      skip.removeEventListener("click", onSkip);
      video.pause();
      video.removeAttribute("src");
      overlay.remove();
      resolve(outcome);
    };
    const onEnded = () => finish("ended");
    const onSkip = () => finish("skipped");
    const showFallback = () => {
      if (finished || fallback) return;
      const moveFocus = document.activeElement === skip || document.activeElement === sound;
      fallback = true;
      overlay.className = "cinematic fallback";
      // CSS resolves relative URLs from the stylesheet in assets/, not the page.
      const still = new URL(FIRST_MEETING, document.baseURI);
      overlay.style.setProperty("--prelude-poster", `url("${still.href}")`);
      clearTimeout(timer);
      video.pause();
      video.removeAttribute("src");
      video.hidden = true;
      sound.hidden = true;
      skip.hidden = true;
      playback.dataset.action = "continue";
      playback.className = "is-primary";
      message.id = "prelude-description";
      message.textContent = copy.fallback;
      playback.textContent = copy.continue;
      playback.setAttribute("aria-describedby", message.id);
      if (moveFocus) playback.focus({ preventScroll: true });
    };
    const onPlaying = () => {
      if (fallback || finished) return;
      clearTimeout(timer);
      overlay.className = "cinematic";
      sound.hidden = false;
      playback.className = "";
      playback.textContent = copy.pause;
    };
    const onPause = () => {
      if (fallback) return;
      playback.className = "is-primary";
      playback.textContent = copy.play;
    };
    const start = () => {
      clearTimeout(timer);
      timer = setTimeout(showFallback, 10_000);
      void video.play().catch(error => {
        if (finished || fallback || error?.name === "AbortError") return;
        if (error?.name === "NotAllowedError") clearTimeout(timer);
        playback.textContent = copy.play;
      });
    };
    const syncVisibility = () => {
      if (finished || fallback) return;
      if (document.hidden || host.closest("[inert]")) {
        if (!video.paused) {
          resume = true;
          clearTimeout(timer);
          video.pause();
        }
      } else if (resume) {
        resume = false;
        start();
      }
    };
    const togglePlayback = () => {
      if (fallback) onEnded();
      else if (sound.hidden || video.paused) start();
      else { clearTimeout(timer); video.pause(); }
    };
    const toggleSound = () => {
      video.muted = !video.muted;
      setSound(!video.muted);
      showSound();
    };
    video.addEventListener("playing", onPlaying);
    video.addEventListener("pause", onPause);
    video.addEventListener("ended", onEnded);
    video.addEventListener("error", showFallback);
    playback.addEventListener("click", togglePlayback);
    sound.addEventListener("click", toggleSound);
    skip.addEventListener("click", onSkip);
    overlay.lang = lang;
    if (stillPrelude()) {
      showFallback();
    } else {
      video.poster = `${PRELUDE}.png`;
      overlay.style.setProperty("--prelude-poster", `url("${video.poster}")`);
      video.src = `${PRELUDE}.mp4`;
      document.addEventListener("visibilitychange", syncVisibility);
      window.addEventListener("abraxas:viewport", syncVisibility);
      syncVisibility();
    }
  });
}
