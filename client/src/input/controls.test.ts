import { afterEach, expect, it, vi } from "vitest";
import { Controls } from "./controls";

class Element extends EventTarget {
  className = ""; textContent = ""; hidden = false;
  children: Element[] = [];
  style = { setProperty: vi.fn() };
  classList = { add: vi.fn(), remove: vi.fn() };
  append(...children: Element[]) { this.children.push(...children); }
  setAttribute() {} closest() { return null; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 1000, height: 500 }; }
  setPointerCapture() {} hasPointerCapture() { return false; } releasePointerCapture() {}
}

function setup() {
  const windowTarget = new EventTarget(), documentTarget = new EventTarget(), app = new Element();
  vi.stubGlobal("window", windowTarget);
  vi.stubGlobal("document", Object.assign(documentTarget, { createElement: () => new Element(), hidden: false }));
  vi.stubGlobal("Element", Element);
  vi.stubGlobal("HTMLElement", Element);
  const village = { setMoveInput: vi.fn(), walkToGround: vi.fn(), hitTargetAt: vi.fn((): string | null => "target"), interactTarget: vi.fn(), interactNearby: vi.fn() };
  const controls = new Controls(app as unknown as HTMLElement, village);
  controls.setActive(true, "ko");
  const pointer = (type: string, x: number, y: number, time: number, id = 1) => { const event = Object.assign(new Event(type, { cancelable: true }), { pointerId: id, pointerType: "touch", button: 0, clientX: x, clientY: y }); Object.defineProperty(event, "timeStamp", { value: time }); app.dispatchEvent(event); };
  const key = (code: string, target?: Element, repeat = false) => {
    const event = Object.assign(new Event("keydown", { cancelable: true }), { code, key: code, repeat });
    if (target) Object.defineProperty(event, "target", { value: target });
    return windowTarget.dispatchEvent(event);
  };
  return { app, village, controls, windowTarget, documentTarget, pointer, key };
}

function hudButton() { return Object.assign(new Element(), { closest: (selector: string) => selector.includes("button") ? {} : null, blur: vi.fn() }); }

it("leaves a press on the settings SVG to its button while walking", () => {
  const { app, village } = setup();
  vi.stubGlobal("HTMLElement", class extends Element {});
  const icon = Object.assign(new Element(), { closest: (selector: string) => selector.includes("button") ? hudButton() : null });
  const down = Object.assign(new Event("pointerdown", { cancelable: true }), { button: 0 });
  Object.defineProperty(down, "target", { value: icon });
  expect(app.dispatchEvent(down)).toBe(true);
  expect(village.hitTargetAt).not.toHaveBeenCalled();
});

it("lets arrows walk while a HUD button keeps focus, and leaves Space to the button", () => {
  const { key, village } = setup(), button = hudButton();
  key("ArrowUp", button); expect(village.setMoveInput).toHaveBeenLastCalledWith(0, 1);
  key("Space", button); expect(village.interactNearby).not.toHaveBeenCalled();
});

it("keeps a held Enter from clicking a newly focused button across a menu transition", () => {
  const { key, controls } = setup(), button = hudButton();
  expect(key("Enter", button)).toBe(true);
  controls.setActive(false, "ko");
  expect(key("Enter", button, true)).toBe(false);
  expect(key("Enter", button)).toBe(true);
  expect(key("Enter", new Element(), true)).toBe(true);
  controls.setActive(true, "ko");
  expect(key("Enter", button, true)).toBe(false);
});

it("takes focus off a HUD button when the player taps the world", () => {
  const { pointer, documentTarget } = setup(), button = hudButton();
  Object.assign(documentTarget, { activeElement: button });
  pointer("pointerdown", 700, 200, 0);
  expect(button.blur).toHaveBeenCalledOnce();
});

it("walks to empty ground inside the pad on tap but not drag", () => {
  const { pointer, village } = setup();
  village.hitTargetAt.mockReturnValue(null);
  pointer("pointerdown", 100, 300, 0); pointer("pointerup", 102, 300, 60);
  pointer("pointerdown", 100, 300, 100); pointer("pointermove", 142, 300, 130); pointer("pointerup", 100, 300, 160);
  expect(village.walkToGround).toHaveBeenCalledExactlyOnceWith(102, 300);
  expect(village.interactTarget).not.toHaveBeenCalled();
});

it("interacts on a short tap but not a drag or a long press", () => {
  const { pointer, village } = setup();
  pointer("pointerdown", 700, 200, 0); pointer("pointerup", 705, 200, 100);
  expect(village.interactTarget).toHaveBeenCalledExactlyOnceWith("target");
  pointer("pointerdown", 700, 200, 200); pointer("pointermove", 720, 200, 220); pointer("pointerup", 700, 200, 250);
  pointer("pointerdown", 700, 200, 300); pointer("pointerup", 700, 200, 1600);
  expect(village.interactTarget).toHaveBeenCalledTimes(1);
});

it("keeps the target the finger landed on when the camera moves before the lift", () => {
  const { pointer, village } = setup();
  village.hitTargetAt.mockReturnValue("moka-reservation-bread");
  pointer("pointerdown", 458, 203, 0);
  village.hitTargetAt.mockReturnValue("demi");
  pointer("pointerup", 458, 203, 100);
  expect(village.interactTarget).toHaveBeenCalledExactlyOnceWith("moka-reservation-bread");
});

it("accepts a stationary touch delayed by a busy rendering thread", () => {
  const { pointer, village } = setup();
  pointer("pointerdown", 890, 40, 0); pointer("pointerup", 890, 40, 890);
  expect(village.interactTarget).toHaveBeenCalledExactlyOnceWith("target");
});

it("releases the floating joystick without triggering a tap", () => {
  const { pointer, village, app } = setup();
  pointer("pointerdown", 200, 400, 0); pointer("pointermove", 240, 400, 20);
  expect(village.setMoveInput).toHaveBeenLastCalledWith(1, 0);
  pointer("pointerup", 240, 400, 40);
  expect(village.setMoveInput).toHaveBeenLastCalledWith(0, 0);
  expect(village.interactTarget).not.toHaveBeenCalled();
  expect(app.children[0]!.children[0]!.classList.remove).toHaveBeenCalledWith("is-active");
});

it("allows a short target tap in the joystick area and ignores a second pointer", () => {
  const { pointer, village } = setup();
  pointer("pointerdown", 200, 400, 0);
  pointer("pointerdown", 700, 200, 10, 2); pointer("pointerup", 700, 200, 20, 2);
  expect(village.interactTarget).not.toHaveBeenCalled();
  pointer("pointerup", 205, 400, 100);
  expect(village.interactTarget).toHaveBeenCalledExactlyOnceWith("target");
});

it("clears joystick input on cancellation and viewport changes", () => {
  const { pointer, village, windowTarget } = setup();
  pointer("pointerdown", 200, 400, 0); pointer("pointermove", 240, 400, 20);
  pointer("pointercancel", 240, 400, 40);
  expect(village.setMoveInput).toHaveBeenLastCalledWith(0, 0);
  pointer("pointerdown", 200, 400, 50); pointer("pointermove", 240, 400, 60);
  windowTarget.dispatchEvent(new CustomEvent("abraxas:viewport", { detail: { portrait: false } }));
  pointer("pointerup", 240, 400, 70);
  expect(village.setMoveInput).toHaveBeenLastCalledWith(0, 0);
  expect(village.interactTarget).not.toHaveBeenCalled();
});

it("uses E to interact with the nearest target", () => {
  const { key, village } = setup();
  key("KeyE");
  expect(village.interactNearby).toHaveBeenCalledOnce();
});

it("clears held movement on rotation and waits for fresh input after returning", () => {
  const { key, village, windowTarget } = setup();
  key("KeyW"); expect(village.setMoveInput).toHaveBeenLastCalledWith(0, 1);
  windowTarget.dispatchEvent(new CustomEvent("abraxas:viewport", { detail: { portrait: true } }));
  key("KeyW"); expect(village.setMoveInput).toHaveBeenLastCalledWith(0, 0);
  windowTarget.dispatchEvent(new CustomEvent("abraxas:viewport", { detail: { portrait: false } }));
  expect(village.setMoveInput).toHaveBeenLastCalledWith(0, 0);
  key("KeyW"); expect(village.setMoveInput).toHaveBeenLastCalledWith(0, 1);
});
afterEach(() => vi.unstubAllGlobals());

it("hands a tap walk over to the joystick and takes the next tap right after release", () => {
  const { pointer, village } = setup();
  pointer("pointerdown", 700, 200, 0); pointer("pointerup", 700, 200, 80);
  expect(village.interactTarget).toHaveBeenCalledTimes(1);
  // The pad takes over while the tap walk would still be running: the first drag past the dead zone sends a direction.
  pointer("pointerdown", 200, 400, 200); pointer("pointermove", 240, 400, 220);
  expect(village.setMoveInput).toHaveBeenLastCalledWith(1, 0);
  pointer("pointerup", 240, 400, 400);
  expect(village.setMoveInput).toHaveBeenLastCalledWith(0, 0);
  pointer("pointerdown", 700, 200, 500); pointer("pointerup", 700, 200, 560);
  expect(village.interactTarget).toHaveBeenCalledTimes(2);
});
