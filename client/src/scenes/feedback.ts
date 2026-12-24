import * as THREE from "three";

export const TITLE_PITCH = 21;
const angle = THREE.MathUtils.degToRad(35);
const CHOICES_GAP = 8, HEAD_MARGIN = 12;
const UP = new THREE.Vector3(-Math.sin(angle) / Math.SQRT2, Math.cos(angle), -Math.sin(angle) / Math.SQRT2);

// Show the face beside the start controls without changing the walk camera or the player position.
export function titleView(player: THREE.Vector3, aspect: number) {
  const halfHeight = .736;
  const shift = .4 * halfHeight * aspect / Math.SQRT2;
  return { focus: new THREE.Vector3(player.x - shift, player.y + .37, player.z + shift), halfHeight };
}

// At 35 degrees the court reaches from the front paws (-.92) to the highest ear (+.76).
export function courtView(center: THREE.Vector3, height: number, base: number, choicesTop?: number, walking = false) {
  const row = choicesTop !== undefined;
  const available = choicesTop ?? (walking ? height - 96 : THREE.MathUtils.clamp(height - 128, height * .48, height * .78));
  const span = row || walking ? .86 : 1;
  const room = Math.max(1, available - (row ? 2 : 1) * CHOICES_GAP);
  const halfHeight = THREE.MathUtils.clamp(span * height / room, walking ? base * .77 : base, row ? 4.2 : 3.25);
  const offset = halfHeight * (available / height - 1) - (row ? .07 : 0);
  return { focus: center.clone().addScaledVector(UP, offset), halfHeight };
}

// Demi sits just behind the player. Fit the pair in the strip above the answers, even at large text.
export function lakesideView(player: THREE.Vector3, demi: THREE.Vector3, height: number, base: number, available: number) {
  const halfHeight = THREE.MathUtils.clamp(.4 * height / Math.max(1, available - CHOICES_GAP), base, 3.25);
  const focus = player.clone().lerp(demi, .5).addScaledVector(UP, halfHeight * (available / height - 1) + .23);
  return { focus, halfHeight };
}

// The book and the memory gate both need a shot from the highest landmark to the nearest feet.
export function landmarkView(top: THREE.Vector3, first: THREE.Vector3, second: THREE.Vector3, height: number, base: number, panel: number) {
  const bottom = first.dot(UP) < second.dot(UP) ? first : second;
  const available = THREE.MathUtils.clamp(height - panel, height * .46, height * .78);
  const span = top.dot(UP) - bottom.dot(UP);
  const halfHeight = Math.max(base, span * height / (2 * Math.max(1, available - 20)));
  const focus = top.clone().lerp(bottom, .5).addScaledVector(UP, halfHeight * (available / height - 1));
  return { focus, halfHeight };
}

export function dialogueView(player: THREE.Vector3, speaker: THREE.Vector3, base: number, choices?: { top: number; viewportHeight: number; board?: boolean; demi?: THREE.Vector3 }) {
  // A voice across the village should not pull the shot away from the interaction.
  const partner = player.distanceToSquared(speaker) <= base * base ? speaker : player;
  const focus = player.clone().lerp(partner, .5);
  if (!choices) {
    focus.y += .35;
    return { focus: focus.addScaledVector(UP, -base / 3), halfHeight: base };
  }

  // Reserve the projected height of a guardian and the space between both pairs of feet.
  const { top, viewportHeight } = choices;
  const spread = Math.abs(player.dot(UP) - partner.dot(UP));
  // At 35° Sola's antlers project .788 above the pivot and Selen's silhouette reaches .178 below it.
  const solo = partner.equals(player);
  const head = (solo ? .7 : .82) + spread / 2;
  let toes = (solo ? .1 : .18) + spread / 2;
  // A seated tail can project past the player's feet on the downhill flank.
  if (choices.demi) toes = Math.max(toes, focus.dot(UP) - choices.demi.dot(UP) + .148);
  // A craft tray sits higher than answer buttons. Use its clear rim to keep more of the cast on screen.
  const margin = choices.board ? 6 : HEAD_MARGIN, gap = choices.board ? 4 : CHOICES_GAP;
  const available = Math.max(1, top - margin - gap);
  const halfHeight = THREE.MathUtils.clamp((head + toes) * viewportHeight / (2 * available), base, choices.board ? 4.2 : 3.25);
  const pixel = 2 * halfHeight / viewportHeight;
  // In a very short viewport with large text, protect the faces first.
  const offset = Math.max(margin * pixel + head, (top - gap) * pixel - toes) - halfHeight;
  return { focus: focus.addScaledVector(UP, offset), halfHeight };
}
