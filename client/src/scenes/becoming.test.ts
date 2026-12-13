import { expect, it, vi } from "vitest";
import * as THREE from "three";
import { data } from "../content";
import { constellation } from "../core/constellation";
import { Becoming, SHELL_BEATS } from "./becoming";

const answers = [...data.items, ...data.tiebreakers].map(({ id }) => ({ id, pick: "b" }));
const sky = constellation(answers, data)!;
it("poses the shell at every story beat, holds a still and releases all GPU resources", () => {
  const stage = new Becoming(sky);
  const shell = stage.scene.getObjectByName("porcelain-shell") as THREE.Mesh;
  expect(shell).toBeDefined();
  const dots = stage.scene.children.find(o => o instanceof THREE.Points) as THREE.Points;
  const positions = dots.geometry.getAttribute("position");
  expect(positions.count).toBe(42);
  const disposed = vi.fn();
  stage.scene.children.forEach(obj => (obj as THREE.Mesh).geometry.addEventListener("dispose", disposed));
  const count = stage.scene.children.length;
  for (let i = 1; i <= SHELL_BEATS.length; i++) {
    stage.cue(i); stage.pose(.1, true, 1200, 620);
    expect(shell.visible).toBe(i < 6);
    const first = positions.array.slice();
    expect(first.every(Number.isFinite)).toBe(true);
    stage.pose(.03, true, 1200, 620);
    expect(positions.array).toEqual(first);
  }
  stage.dispose();
  expect(disposed).toHaveBeenCalledTimes(count);
  expect(stage.scene.children).toHaveLength(0);
});
