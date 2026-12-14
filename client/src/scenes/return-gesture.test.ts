import { expect, it } from "vitest";
import { returnGesture } from "./return-gesture";

it("times Selen's sneeze before the child and dog's reactions", () => {
  const breath = returnGesture("C", .39)!;
  const sneeze = returnGesture("C", .59)!;
  expect(breath.guardian.pitch).toBeLessThan(-.15);
  expect(sneeze.guardian.pitch).toBeGreaterThan(.15);
  expect(sneeze.guardian.blink).toBeGreaterThan(.8);
  expect(sneeze.child.pitch).toBeCloseTo(0);
  expect(sneeze.dog.roll).toBeCloseTo(0);
  expect(returnGesture("C", .77)!.child.pitch).toBeLessThan(-.1);
  expect(returnGesture("C", 1.1)!.dog.roll).toBeCloseTo(-.11);
});

it("rests at both ends of each recollection and never restarts on a held line", () => {
  for (const who of ["A", "B", "C", "D"] as const) {
    for (const time of [0, 1.599]) {
      const group = returnGesture(who, time)!;
      for (const pose of Object.values(group)) {
        for (const n of Object.values(pose)) expect(Math.abs(n)).toBe(0);
      }
    }
    expect(returnGesture(who, 1.6)).toBeUndefined();
    expect(returnGesture(who, 60)).toBeUndefined();
  }
});
