import type { Guest } from "./festival";

/** A brief addition to the neck and ear joints, in radians and world units. */
export type Accent = { pitch: number; roll: number; follow: number; blink: number };
type Trio = { guardian: Accent; child: Accent; dog: Accent };

const pose = (pitch: number, roll = 0, follow = 0, blink = 0): Accent => ({ pitch, roll, follow, blink });

// The peaks are seconds from opening the line. Settle with zero velocity at both ends.
function beat(t: number, start: number, peak: number, end: number): number {
  if (t <= start || t >= end) return 0;
  const k = t < peak ? (t - start) / (peak - start) : (end - t) / (end - peak);
  return k * k * (3 - 2 * k);
}

export function returnGesture(who: Guest, t: number): Trio | undefined {
  if (t < 0 || t >= 1.6) return;
  switch (who) {
    case "A": { // Sola looks up to the hill. The child tilts toward the cape.
      const sky = beat(t, .08, .56, 1.4), star = beat(t, .52, 1.03, 1.57);
      return {
        guardian: pose(-.18 * sky, .06 * sky, .024 * beat(t, .22, .71, 1.46)),
        child: pose(.132 * star, -.036 * star),
        dog: pose(-.09 * beat(t, .36, .72, 1.42), .07 * star),
      };
    }
    case "B": { // Pomu savours the last crumb. The puppy sniffs twice.
      const smile = beat(t, .21, .48, .74), nod = beat(t, .7, .96, 1.39);
      const sniff = beat(t, .47, .59, .76) + beat(t, .77, .91, 1.16);
      return {
        guardian: pose(-.084 * smile + .11 * nod, .094 * smile, -.014 * nod, smile),
        child: pose(.082 * beat(t, .83, 1.18, 1.57)),
        dog: pose(-.099 * sniff, 0, .007 * sniff),
      };
    }
    case "C": { // Inhale, close the eyes, sneeze. Ears follow the head. The two listeners startle in turn.
      const breath = beat(t, .04, .39, .59), sneeze = beat(t, .435, .59, .87), settle = beat(t, .68, .89, 1.25);
      const ear = beat(t, .53, .68, .89) - .54 * beat(t, .8, .96, 1.18);
      const surprise = beat(t, .62, .77, 1.16), curious = beat(t, .79, 1.1, 1.58);
      return {
        guardian: pose(-.156 * breath + .16 * sneeze - .052 * settle, -.06 * sneeze, -.016 * ear, beat(t, .374, .538, .794)),
        child: pose(-.112 * surprise, .064 * surprise, 0, beat(t, .607, .69, .822)),
        dog: pose(-.115 * beat(t, .695, .84, 1.15), -.11 * curious, .007 * curious),
      };
    }
    case "D": { // Tors studies his palm. The child and puppy listen for the last note.
      const hand = beat(t, .09, .74, 1.55), listen = beat(t, .55, 1, 1.59);
      return {
        guardian: pose(.125 * hand, -.048 * hand, .013 * beat(t, .12, .54, 1.39), beat(t, .72, .9, 1.19)),
        child: pose(.05 * listen, -.08 * listen),
        dog: pose(.05 * hand, .1 * beat(t, .45, .86, 1.48)),
      };
    }
  }
}
