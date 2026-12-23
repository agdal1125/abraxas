import "./cinematic.css";

export function playPrelude(
  host: HTMLElement,
  lang: "ko" | "en",
  copy: { play: string; pause: string; skip: string; mute: string; unmute: string; fallback: string },
): Promise<void> {
  return new Promise(resolve => {
    const overlay = document.createElement("div");
    overlay.className = "cinematic waiting";
    const video = document.createElement("video");
    video.poster = `${import.meta.env.BASE_URL}cinematics/prelude-v6.png`;
    video.muted = true;
    video.playsInline = true;
    video.preload = "none";
    const message = document.createElement("p");
    const playback = document.createElement("button");
    const sound = document.createElement("button");
    const skip = document.createElement("button");
    playback.type = sound.type = skip.type = "button";
    playback.textContent = copy.play;
    sound.hidden = true;
    sound.textContent = copy.unmute;
    skip.textContent = copy.skip;
    overlay.append(video, message, playback, sound, skip);
    host.append(overlay);

    let fallback = false;
    let finished = false;
    let resume = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", syncVisibility);
      window.removeEventListener("abraxas:viewport", syncVisibility);
      video.removeEventListener("playing", onPlaying);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("ended", finish);
      video.removeEventListener("error", showFallback);
      playback.removeEventListener("click", togglePlayback);
      sound.removeEventListener("click", toggleSound);
      skip.removeEventListener("click", finish);
      video.pause();
      video.removeAttribute("src");
      overlay.remove();
      resolve();
    };
    const showFallback = () => {
      if (finished || fallback) return;
      fallback = true;
      overlay.className = "cinematic fallback";
      clearTimeout(timer);
      video.pause();
      video.removeAttribute("src");
      video.hidden = true;
      sound.hidden = true;
      message.textContent = copy.fallback;
      playback.textContent = lang === "ko" ? "계속" : "Continue";
    };
    const onPlaying = () => {
      if (fallback || finished) return;
      clearTimeout(timer);
      overlay.className = "cinematic";
      sound.hidden = false;
      playback.textContent = copy.pause;
    };
    const onPause = () => { if (!fallback) playback.textContent = copy.play; };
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
      if (fallback) finish();
      else if (sound.hidden || video.paused) start();
      else { clearTimeout(timer); video.pause(); }
    };
    const toggleSound = () => {
      video.muted = !video.muted;
      sound.textContent = video.muted ? copy.unmute : copy.mute;
    };
    video.addEventListener("playing", onPlaying);
    video.addEventListener("pause", onPause);
    video.addEventListener("ended", finish);
    video.addEventListener("error", showFallback);
    playback.addEventListener("click", togglePlayback);
    sound.addEventListener("click", toggleSound);
    skip.addEventListener("click", finish);
    overlay.lang = lang;
    if (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches) {
      showFallback();
    } else {
      // The film is cached for a year. Give the new score its own URL.
      video.src = `${import.meta.env.BASE_URL}cinematics/prelude-v6.mp4?mix=still-water`;
      document.addEventListener("visibilitychange", syncVisibility);
      window.addEventListener("abraxas:viewport", syncVisibility);
      syncVisibility();
    }
  });
}
