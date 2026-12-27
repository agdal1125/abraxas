import { Movement, type VillageInput } from "./movement";

const directions = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "KeyW", "KeyA", "KeyS", "KeyD"]);
const typing = "input, textarea, select, [contenteditable=true]";
const pressable = `button, [role=button], ${typing}`;
const within = (target: EventTarget | null, selector: string) => target instanceof Element && !!target.closest(selector);

export class Controls {
  private root = document.createElement("div");
  private pad = document.createElement("div");
  private movement = new Movement();
  private active = false;
  private blocked = false;
  private pointer: { id: number; x: number; y: number; time: number; distance: number; pad: boolean; target: string | null } | null = null;

  constructor(private app: HTMLElement, private village: VillageInput) {
    this.root.className = "game-controls"; this.pad.className = "move-pad";
    this.pad.setAttribute("aria-hidden", "true"); this.root.append(this.pad); app.append(this.root);
    app.addEventListener("pointerdown", event => {
      if (within(event.target, pressable)) return;
      event.stopPropagation();
      if (!this.active || this.blocked || this.pointer || event.button !== 0) return;
      event.preventDefault();
      // preventDefault keeps focus where it was; a HUD button left focused (the map after closing) would swallow keys.
      if (within(document.activeElement, pressable)) (document.activeElement as HTMLElement).blur();
      const rect = app.getBoundingClientRect();
      const pad = event.pointerType !== "mouse" && event.clientX >= rect.left && event.clientX < rect.left + rect.width * .45 && event.clientY >= rect.top + rect.height * .4 && event.clientY <= rect.top + rect.height;
      // The camera can still be easing after a dialogue, so another object may be under the finger by the time it lifts.
      const target = this.village.hitTargetAt?.(event.clientX, event.clientY) ?? null;
      this.pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp, distance: 0, pad, target };
      app.setPointerCapture(event.pointerId);
      if (pad) {
        this.pad.style.setProperty("--pad-x", `${event.clientX - rect.left}px`); this.pad.style.setProperty("--pad-y", `${event.clientY - rect.top}px`);
        this.pad.style.setProperty("--knob-x", "0px"); this.pad.style.setProperty("--knob-y", "0px"); this.pad.classList.add("is-active");
      }
    }, true);
    app.addEventListener("pointermove", event => {
      const pointer = this.pointer; if (!pointer || event.pointerId !== pointer.id) return;
      event.stopPropagation(); event.preventDefault();
      const x = event.clientX - pointer.x, y = event.clientY - pointer.y, distance = Math.hypot(x, y);
      pointer.distance = Math.max(pointer.distance, distance);
      if (pointer.pad) {
        const scale = distance > 32 ? 32 / distance : 1;
        this.pad.style.setProperty("--knob-x", `${x * scale}px`); this.pad.style.setProperty("--knob-y", `${y * scale}px`);
        if (distance < 14) this.movement.pad = [0, 0];
        else { const angle = Math.round(Math.atan2(-y, x) / (Math.PI / 4)); this.movement.pad = [Math.round(Math.cos(angle * Math.PI / 4)), Math.round(Math.sin(angle * Math.PI / 4))]; }
        this.send();
      }
    }, true);
    for (const name of ["pointerup", "pointercancel", "lostpointercapture"] as const) app.addEventListener(name, event => {
      if (within(event.target, pressable)) return;
      event.stopPropagation();
      const pointer = this.pointer; if (!pointer || event.pointerId !== pointer.id) return;
      const distance = Math.max(pointer.distance, Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y));
      const tap = name === "pointerup" && distance < 10 && event.timeStamp - pointer.time < 1200;
      this.releasePointer();
      if (tap && this.active && !this.blocked) {
        if (pointer.target) this.village.interactTarget?.(pointer.target);
        else this.village.walkToGround?.(event.clientX, event.clientY);
      }
    }, true);
    window.addEventListener("keydown", event => {
      // Opening a menu moves focus immediately. A held Enter must not click its new button.
      if (event.repeat && event.key === "Enter" && !event.isComposing && within(event.target, "#app button")) {
        event.preventDefault();
        return;
      }
      if (!this.active || this.blocked || event.isComposing || event.ctrlKey || event.altKey || event.metaKey || within(event.target, typing)) return;
      // Arrows still walk while a HUD button holds focus; Space and Enter stay with the button.
      if (directions.has(event.code)) { event.preventDefault(); if (!event.repeat) { this.movement.keys.add(event.code); this.send(); } }
      else if (within(event.target, pressable)) return;
      else if (event.code === "Space" || event.code === "Enter" || event.code === "KeyE") { event.preventDefault(); event.stopImmediatePropagation(); if (!event.repeat) this.village.interactNearby?.(); }
    }, true);
    window.addEventListener("keyup", event => { if (directions.has(event.code)) { this.movement.keys.delete(event.code); this.send(); } }, true);
    window.addEventListener("blur", () => this.clear());
    window.addEventListener("abraxas:viewport", event => { this.blocked = this.app.inert || (event as CustomEvent<{ portrait: boolean }>).detail.portrait; this.clear(); });
    document.addEventListener("visibilitychange", () => { if (document.hidden) this.clear(); });
    this.setActive(false, "ko");
  }
  setActive(active: boolean, _lang: "ko" | "en"): void { this.active = active; this.clear(); this.root.hidden = !active; }
  private releasePointer(): void {
    const pointer = this.pointer; this.pointer = null;
    if (pointer && this.app.hasPointerCapture(pointer.id)) this.app.releasePointerCapture(pointer.id);
    this.pad.classList.remove("is-active"); this.movement.pad = [0, 0]; this.send();
  }
  private clear(): void { this.releasePointer(); this.movement.clear(); this.send(); }
  private send(): void { const [x, y] = this.movement.value(); this.village.setMoveInput?.(x, y); }
}
