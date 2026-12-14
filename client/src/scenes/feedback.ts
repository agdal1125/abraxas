import * as THREE from "three";

export const VIEW_UP = new THREE.Vector3(-1, Math.sqrt(2) / Math.tan(THREE.MathUtils.degToRad(35)), -1).normalize();

/** Keep the face on the listener's side of the frame, even when their feet are behind the speaker. */
export function conversationYaw(dx: number, dz: number, speaking: boolean): number {
  const side = (dx - dz) * Math.SQRT1_2, depth = (dx + dz) * Math.SQRT1_2;
  const limit = speaking ? Math.PI * .29 : Math.PI * .49;
  return Math.PI / 4 + THREE.MathUtils.clamp(Math.atan2(side, depth), -limit, limit);
}

export function dialogueFocus(player: THREE.Vector3, speaker: THREE.Vector3, halfHeight: number): THREE.Vector3 {
  const focus = player.clone().lerp(speaker, .5);
  focus.y += .35;
  return focus.addScaledVector(VIEW_UP, -halfHeight / 3);
}

/**
 * A tall pair can be offset both on the ground and in elevation. Fit their projected silhouettes
 * in the space left by the actual translated text. Never move or re-order the choices.
 */
export function pairFrame(player: THREE.Vector3, speaker: THREE.Vector3, playerHeight: number, speakerHeight: number,
  base: number, { top, viewportHeight, align = .5 }: { top: number; viewportHeight: number; align?: number }): { focus: THREE.Vector3; halfHeight: number } {
  const a = player.dot(VIEW_UP), b = speaker.dot(VIEW_UP);
  const low = Math.min(a, b);
  const high = Math.max(a + playerHeight * VIEW_UP.y, b + speakerHeight * VIEW_UP.y);
  // Leave a little room for a breath and a contact shadow. If the panel fills the
  // screen (e.g. four wrapped options), don't send the camera miles out of the map.
  const visible = THREE.MathUtils.clamp(top, 1, Math.max(1, viewportHeight));
  const fit = (high - low) * viewportHeight / (2 * Math.max(1, visible - 20));
  const halfHeight = THREE.MathUtils.clamp(fit, base, Math.max(2.7, base * 1.5));
  // Align within the space left over after the pair and the two margins fit.
  const halfSpan = 10 + (high - low) * viewportHeight / (4 * halfHeight);
  const centre = halfSpan + Math.max(0, visible - 2 * halfSpan) * align;
  const focus = player.clone().lerp(speaker, .5);
  focus.addScaledVector(VIEW_UP, (low + high) / 2 - focus.dot(VIEW_UP) - halfHeight * (1 - 2 * centre / Math.max(1, viewportHeight)));
  return { focus, halfHeight };
}
