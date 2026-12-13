import "./hud.css";

// Intersect the bearing from screen centre with the frame below the top HUD.
export function directionPoint(x: number, y: number, width: number, height: number, hudBottom: number) {
  const cx = width / 2, cy = height / 2;
  const top = hudBottom + 24;
  // A tall, wrapped objective can briefly leave no room above the player on short screens.
  if (top > cy || cx < 84 || (y < 0 && cy - top < 48)) return null;
  const scale = Math.min((cx - 84) / Math.max(1, Math.abs(x)), (cy - (y < 0 ? top : 92)) / Math.max(1, Math.abs(y)));
  return { left: cx + x * scale, top: cy + y * scale, angle: Math.atan2(y, x) };
}

export function objectiveKey(segment: string, stage: string): "hub" | "character" | "quest" | "return" | "interlude" | "festival" | "gate" {
  if (segment.startsWith("ep_")) return stage === "quest" ? "quest" : stage === "return" ? "return" : "character";
  if (segment.startsWith("interlude_")) return "interlude";
  if (segment === "festival" || segment === "gate") return segment;
  return "hub";
}
