import * as THREE from "three";

/** Screen height of a character in CSS px; the head line sits this far above the feet. */
export const CHARACTER_SCREEN_HEIGHT = 70;
const angle = THREE.MathUtils.degToRad(35);
const CHOICES_GAP = 8, HEAD_MARGIN = 12;

/**
 * Distance in world units along the camera's up axis to move the dialogue focus so the feet midpoint
 * sits CHOICES_GAP px above the choices box, without the head line rising above HEAD_MARGIN px.
 */
export function choicesFocusShift(viewportHeight: number, halfHeight: number, choicesTop: number): number {
  // Feet midpoint is this many world units above the screen centre under the base dialogue focus.
  const feetAbove = halfHeight / 3 - .35 * Math.cos(angle);
  const baseFeetTop = viewportHeight / 2 - feetAbove * viewportHeight / (2 * halfHeight);
  const wantedFeetTop = Math.max(choicesTop - CHOICES_GAP, CHARACTER_SCREEN_HEIGHT + HEAD_MARGIN);
  return (wantedFeetTop - baseFeetTop) * 2 * halfHeight / viewportHeight;
}

const UP = new THREE.Vector3(-Math.sin(angle) / Math.SQRT2, Math.cos(angle), -Math.sin(angle) / Math.SQRT2);

// The upper row spans 1.4 world units in projection, the whole group just under two.
export function courtView(center: THREE.Vector3, height: number, base: number, choicesTop?: number, walking = false) {
  const row = choicesTop !== undefined;
  const available = choicesTop ?? (walking ? height - 96 : THREE.MathUtils.clamp(height - 128, height * .48, height * .78));
  const span = row ? .7 : walking ? .86 : 1;
  const halfHeight = THREE.MathUtils.clamp(span * height / Math.max(1, available - CHOICES_GAP), walking ? base * .77 : base, 3.25);
  const offset = halfHeight * (available / height - 1) + (row ? .34 : 0);
  return { focus: center.clone().addScaledVector(UP, offset), halfHeight };
}

// Demi sits just behind the player. Fit the pair in the strip above the answers, even at large text.
export function lakesideView(player: THREE.Vector3, demi: THREE.Vector3, height: number, base: number, available: number) {
  const halfHeight = THREE.MathUtils.clamp(.4 * height / Math.max(1, available - CHOICES_GAP), base, 3.25);
  const focus = player.clone().lerp(demi, .5).addScaledVector(UP, halfHeight * (available / height - 1) + .23);
  return { focus, halfHeight };
}

// The reader can approach either side of the book. Keep one shot from Selen's ears to the nearest feet.
export function readingView(selen: THREE.Vector3, book: THREE.Vector3, player: THREE.Vector3, height: number, base: number) {
  const top = selen.clone().setY(.95);
  const bottom = player.dot(UP) < book.dot(UP) ? player : book;
  const available = THREE.MathUtils.clamp(height - 128, height * .46, height * .78);
  const span = top.dot(UP) - bottom.dot(UP);
  const halfHeight = Math.max(base, span * height / (2 * Math.max(1, available - 20)));
  const focus = top.lerp(bottom, .5).addScaledVector(UP, halfHeight * (available / height - 1));
  return { focus, halfHeight };
}

export function dialogueFocus(player: THREE.Vector3, speaker: THREE.Vector3, halfHeight: number, choices?: { top: number; viewportHeight: number }): THREE.Vector3 {
  // A voice across the village should not pull the shot away from the interaction.
  const focus = player.clone();
  if (player.distanceToSquared(speaker) <= halfHeight * halfHeight) focus.lerp(speaker, .5);
  focus.add(new THREE.Vector3(0, .35, 0)).addScaledVector(UP, -halfHeight / 3);
  if (choices) focus.addScaledVector(UP, choicesFocusShift(choices.viewportHeight, halfHeight, choices.top));
  return focus;
}
