"""Bake Demi's v8 walk and sit for the two ground-level tracking shots."""
from math import pi
from pathlib import Path
import runpy
import sys

import numpy as np

if sys.argv[-2:-1] != ['--'] or Path(sys.argv[-1]).suffix != '.bin':
    raise SystemExit("Expected -- <path>/paws.bin")

v8 = runpy.run_path(str(Path(__file__).resolve().parents[2] / 'cinematics/prelude-v8/build_film.py'))


class Puppy(v8['Puppy']):
    def gait(self, t, step, speed):
        return (pi*self.distance/(step*.42*.84), 1.) if t >= 20. else (0., 0.)

    def place(self, t, points, yaw):
        # Keep the village's +Z forward, +Y up and its original .42 high mesh.
        self.vertices = points[:, [0, 2, 1]] * (-.42, .42, .42)


dog = Puppy()
dog.place(0, dog.rest, 0)
frames = [dog.vertices]
for i in range(75):
    dog.distance = (i/30-.16)*.32/.56 + .708
    dog.update(21.1+i/30)
    frames.append(dog.vertices)
for i in range(96):
    dog.update(15.66+1.25*i/95)
    frames.append(dog.vertices)
data = np.array(frames, dtype='<f4')
assert data.shape == (172, len(dog.rest), 3)
assert np.isfinite(data).all() and data[:, :, 1].min() > -.003
data.tofile(sys.argv[-1])
print('Demi', data.shape, data[:, :, 1].min(), data[:, :, 1].max())
