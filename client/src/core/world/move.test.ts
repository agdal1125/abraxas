import { describe, expect, it } from 'vitest';
import { step, walkable } from './move';
import { nearest } from './nearby';
import type { Bounds, Collider, Vec2 } from './types';

const rect = (x1: number, z1: number, x2: number, z2: number): Vec2[] => [
  { x: x1, z: z1 }, { x: x2, z: z1 }, { x: x2, z: z2 }, { x: x1, z: z2 },
];
const bounds: Bounds = { outer: rect(-5, -5, 5, 5), holes: [], bridges: [] };
const walk = (pos: Vec2, input: Vec2, count: number, colliders: Collider[] = [], area = bounds, speed = 1.4): Vec2 => {
  for (let i = 0; i < count; i++) pos = step(pos, input, 0.05, colliders, area, { speed });
  return pos;
};

describe('world movement', () => {
  it('does not stop on a rounding error at the basket stand corner', () => {
    const stand: Collider = { type: 'box', x: 8.7, z: -4.1, halfX: .27, halfZ: .2, rot: 0 };
    const area = { ...bounds, outer: rect(-12, -12, 12, 12) };
    const at = { x: 8.970000020596814, z: -3.7200000000000006 };
    const result = step(at, { x: -1, z: 0 }, .038, [stand], area);
    expect(result.x).toBeCloseTo(at.x - .038 * 1.4, 8);
    expect(result.z).toBeCloseTo(at.z, 8);
  });

  it('checks the entire route, including thin fences and endpoints inside large boxes', () => {
    const clear = walkable([
      { type: 'box', x: 0, z: 0, halfX: .01, halfZ: 1, rot: Math.PI / 4 },
      { type: 'box', x: 3, z: 3, halfX: 1, halfZ: 1, rot: 0 },
      { type: 'circle', x: 0, z: -3, radius: .5 },
    ], bounds);
    expect(clear({ x: -4, z: 0 }, { x: 4, z: 0 })).toBe(false);
    expect(clear({ x: 3, z: 3 }, { x: 3.1, z: 3 })).toBe(false);
    expect(clear({ x: -4, z: -3 }, { x: 4, z: -3 })).toBe(false);
    expect(clear({ x: -4, z: -4 }, { x: 4, z: -4 })).toBe(true);
  });

  it('keeps edge collisions when reusing a cell and when crossing several cells', () => {
    const post: Collider = { type: 'circle', x: 2.12, z: 0, radius: .2 };
    const fence: Collider = { type: 'box', x: -2.35, z: -1.45, halfX: .01, halfZ: 2.1, rot: Math.PI / 4 };
    const clear = walkable([post, fence], bounds);
    expect(clear({ x: .01, z: .01 }, { x: .15, z: .01 })).toBe(true);
    // The post is just within reach from the far side of the same cell.
    expect(clear({ x: .99, z: .01 }, { x: 1.8, z: .01 })).toBe(false);
    expect(clear({ x: .01, z: .01 }, { x: 3.5, z: .01 })).toBe(false);
    expect(clear({ x: .01, z: .01 }, { x: -.8, z: .01 })).toBe(false);
    const outside = step({ x: 0, z: 0 }, { x: 1, z: 0 }, .05, [post], bounds, { speed: 34 });
    expect(outside.x).toBeCloseTo(1.7);
    const hit = step({ x: 0, z: 0 }, { x: 1, z: 0 }, .05, [post], bounds, { speed: 36 });
    expect(hit.x).toBeCloseTo(1.74);
  });

  it('limits diagonal input and elapsed time', () => {
    const straight = step({ x: 0, z: 0 }, { x: 1, z: 0 }, 1, [], bounds);
    const diagonal = step({ x: 0, z: 0 }, { x: 1, z: 1 }, 1, [], bounds);
    expect(Math.hypot(diagonal.x, diagonal.z)).toBeCloseTo(straight.x);
    expect(straight.x).toBeCloseTo(0.07);
  });

  it('slides along a circular obstacle', () => {
    const p = walk({ x: -1, z: -0.3 }, { x: 1, z: 0.2 }, 20, [{ type: 'circle', x: 0, z: 0, radius: 0.5 }]);
    expect(Math.hypot(p.x, p.z)).toBeGreaterThanOrEqual(0.67999);
    expect(p.z).toBeLessThan(-0.3);
  });

  it('cannot cross a thin rotated fence even at high speed', () => {
    const p = step({ x: -1, z: 0 }, { x: 1, z: 0 }, 0.05, [{ type: 'box', x: 0, z: 0, halfX: 0.01, halfZ: 2, rot: Math.PI / 4 }], bounds, { speed: 60 });
    expect(p.x - p.z).toBeLessThan(-0.25);
  });

  it('keeps cached edges per bounds and per collider object', () => {
    const narrow: Bounds = { outer: rect(-1, -1, 1, 1), holes: [], bridges: [] };
    expect(walk({ x: 0, z: 0 }, { x: 1, z: 0 }, 40, [], bounds).x).toBeGreaterThan(1.5);
    expect(walk({ x: 0, z: 0 }, { x: 1, z: 0 }, 40, [], narrow).x).toBeLessThanOrEqual(0.820001);
    const wall = (x: number): Collider[] => [{ type: 'box', x, z: 0, halfX: 0.05, halfZ: 2, rot: 0 }];
    expect(walk({ x: 0, z: 0 }, { x: 1, z: 0 }, 40, wall(1)).x).toBeLessThan(0.8);
    expect(walk({ x: 0, z: 0 }, { x: 1, z: 0 }, 40, wall(3)).x).toBeGreaterThan(2);
  });

  it('keeps the whole player inside the island', () => {
    const p = walk({ x: 4, z: 0 }, { x: 1, z: 0.5 }, 30);
    expect(p.x).toBeLessThanOrEqual(4.820001);
    expect(p.z).toBeGreaterThan(0.5);
    const corner = walk({ x: 4, z: 4 }, { x: 1, z: 1 }, 30);
    expect(corner.x).toBeLessThanOrEqual(4.820001);
    expect(corner.z).toBeLessThanOrEqual(4.820001);
  });

  it('blocks water but permits a bridge across it', () => {
    const area: Bounds = { outer: rect(-5, -5, 5, 5), holes: [rect(-1, -2, 1, 2)], bridges: [{ points: rect(-2, -0.5, 2, 0.5) }] };
    const blocked = walk({ x: -2, z: 1 }, { x: 1, z: 0 }, 50, [], area);
    const crossed = walk({ x: -2, z: 0 }, { x: 1, z: 0 }, 60, [], area);
    expect(blocked.x).toBeLessThanOrEqual(-1.17999);
    expect(crossed.x).toBeGreaterThan(1.5);
    const extending: Bounds = { ...area, bridges: [{ points: rect(-6, -0.5, 6, 0.5) }] };
    expect(walk({ x: 4, z: 0 }, { x: 1, z: 0 }, 30, [], extending).x).toBeLessThanOrEqual(4.820001);
  });

  it('chooses the nearest target with deterministic ties and hysteresis', () => {
    const targets = [{ id: 'b', x: 0.5, z: 0 }, { id: 'a', x: -0.5, z: 0 }];
    expect(nearest({ x: 0, z: 0 }, targets)).toBe('a');
    expect(nearest({ x: -0.03, z: 0 }, targets, 0.85, 'b')).toBe('b');
    expect(nearest({ x: -0.1, z: 0 }, targets, 0.85, 'b')).toBe('a');
    expect(nearest({ x: 0, z: 0 }, targets, 0.4, 'b')).toBe('b');
    expect(nearest({ x: 0, z: 0 }, targets, 0.39, 'b')).toBeNull();
  });

  it('uses the nearest collision edge for props and the center when there is no collision', () => {
    const pos = { x: 0, z: 0 };
    expect(nearest(pos, [{ id: 'circle', x: 2, z: 0, colliders: [{ type: 'circle', x: 2, z: 0, radius: 1.2 }] }])).toBe('circle');
    expect(nearest(pos, [{ id: 'box', x: 0, z: 2, colliders: [{ type: 'box', x: 0, z: 2, halfX: 1.2, halfZ: 0.2, rot: Math.PI / 2 }] }])).toBe('box');
    expect(nearest(pos, [{ id: 'plain', x: 2, z: 0, colliders: [] }])).toBeNull();
  });
});
