# Builds the layered Selen puppet: cuts legs, arm, tail and body plate, packs them into one atlas,
# and writes client/src/scenes/rig-data.ts. Coordinates in PARTS are original frame pixels (top-left origin).
import json, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

PICK = json.loads(sys.argv[1]) if len(sys.argv) > 1 else {}
GEN = '/mnt/user-data/uploads/abraxas/design/selen-pilot/rig2/'
REPO = '/home/user/abraxas/client/'
H, FW = 512, 320  # frame box in atlas pixels (aspect .625)
P = json.load(open('/tmp/claude-0/cut2/parts.json'))
frames = [Image.open(f'/tmp/claude-0/selen_f{i}.png').convert('RGBA') for i in range(3)]

# Plate regions (ellipse cx, cy, rx, ry) and pivots for body/head/ears; tail pivot only where the tail is its own layer.
R = {
 0: {"body": ((215,385,105,125),(215,480)), "head": ((212,200,122,92),(215,280)), "earL": ((152,75,58,95),(172,140)), "earR": ((290,75,55,95),(272,140)), "tail": ((50,450,100,160),(150,470))},
 1: {"body": ((150,390,85,120),(140,490)), "head": ((108,205,112,90),(120,285)), "earL": ((95,80,45,80),(110,145)), "earR": ((195,85,60,98),(172,150)), "tail": ((315,440,100,150),(222,470))},
 2: {"body": ((115,390,95,120),(115,500)), "head": ((125,205,115,90),(120,285)), "earL": ((50,85,50,98),(75,170)), "earR": ((178,85,52,98),(155,170)), "tail": ((220,490,120,112),(140,480))},
}
PATCH = {0: {"eyes": (152,190,296,236), "mouth": (190,236,265,272)}, 1: {"eyes": (36,184,176,236), "mouth": (44,236,122,274)}}
KEEP = {  # painted pixels the leg erase must not remove (hands)
 0: [[[128,452],[152,450],[170,466],[186,470],[188,530],[150,532],[130,516]], [[262,440],[302,440],[306,470],[304,512],[272,512],[262,490]]],
 1: [[[58,455],[112,455],[114,524],[62,526]]],
}
TAIL = {  # the tail as its own layer, drawn behind the legs
 0: [[0,318],[124,318],[132,440],[126,456],[132,520],[150,536],[190,534],[192,505],[224,505],[232,610],[0,615]],
 1: [[228,300],[400,300],[400,640],[232,640],[232,505],[224,440]],
}

def poly(size, pts, blur=0):
  m = Image.new('L', size, 0); ImageDraw.Draw(m).polygon([tuple(p) for p in pts], fill=255)
  return np.asarray(m.filter(ImageFilter.GaussianBlur(blur)) if blur else m, dtype=np.float32) / 255

def gen1x(name, f):
  W, Hf = frames[f].size
  im = Image.open(GEN + PICK[name]).convert('RGB').crop((0, 0, W*2, Hf*2)).resize((W, Hf), Image.LANCZOS)
  return np.asarray(im, dtype=np.float32)

def key_alpha(rgb):  # light ground (236,236,242) -> transparent
  d = np.sqrt(((rgb - np.array([236,236,242], np.float32))**2).sum(-1))
  return np.clip((d - 14) / 40, 0, 1)

layers = []  # (frame, name, rgba float array HxWx4 in orig px, z, skin)
for f in range(3):
  orig = np.asarray(frames[f], dtype=np.float32); W, Hf = frames[f].size; size = (W, Hf); spec = P[str(f)]
  plate = orig.copy()
  for pts in spec['_erase']: plate[..., 3] *= 1 - poly(size, pts)
  if f'f{f}_plate' in PICK:
    fill = np.zeros((Hf, W), np.float32)
    for pts in spec['_platefill']: fill = np.maximum(fill, poly(size, pts, 4))
    g = gen1x(f'f{f}_plate', f); ka = key_alpha(g)
    # Unmix the light ground from soft edges so no pale fringe survives, then harden the edge a little.
    bgc = np.array([236,236,242], np.float32)
    g = np.clip((g - bgc * (1 - ka[..., None])) / np.maximum(ka[..., None], .05), 0, 255)
    ga = np.clip((ka - .25) / .5, 0, 1) * 255
    for c in range(3): plate[..., c] = plate[..., c] * (1 - fill) + g[..., c] * fill
    plate[..., 3] = plate[..., 3] * (1 - fill) + ga * fill
  keep = np.zeros((Hf, W), np.float32)
  for pts in KEEP.get(f, []): keep = np.maximum(keep, poly(size, pts))
  plate = plate * (1 - keep[..., None]) + orig * keep[..., None]
  if f in TAIL:
    tm = poly(size, TAIL[f]) * (1 - keep)
    tail = plate.copy(); tail[..., 3] *= tm; plate[..., 3] *= 1 - tm
    layers.append((f, 'body', plate, 3, 'plate')); layers.append((f, 'tail', tail, 0, 'plate'))
  else:
    layers.append((f, 'body', plate, 3, 'plate'))
  # Limbs: near leg first in the bone naming (thighL), so the near arm swings against it.
  names = {0: [('legL','thighL','shinL'), ('legR','thighR','shinR')], 1: [('legNear','thighL','shinL'), ('legFar','thighR','shinR')], 2: [('legL','thighL','shinL')]}[f]
  for part, thigh, shin in names:
    src = gen1x(f'f{f}_legsrc', f) if (f'f{f}_legsrc' in PICK and part in ('legL','legNear') and f != 2) else orig[..., :3]
    a = orig[..., 3] * poly(size, spec[part]['poly'])
    if src is not orig[..., :3] and '_legfill' in spec:  # where the hand was, keep only what was repainted as leg
      lf = poly(size, spec['_legfill'], 2); a = a * (1 - lf + lf * np.clip((key_alpha(src) - .25) / .5, 0, 1))
    layers.append((f, part, np.dstack([src, a]), 2 if part == 'legNear' else 1, (thigh, shin)))
  if f == 2:  # the right leg hides behind the tail: reuse the left leg mirrored about x = 113
    l = layers[-1][2]; m = np.zeros_like(l)
    for x in range(W):
      sx = 226 - x
      if 0 <= sx < W: m[:, x] = l[:, sx]
    layers.append((f, 'legR', m, 1, ('thighR', 'shinR')))
  if f == 1:
    a = orig[..., 3] * poly(size, spec['armNear']['poly'])
    layers.append((f, 'arm', np.dstack([orig[..., :3], a]), 4, ('arm', 'fore')))

# Joints per frame.
J = {0: {"thighL": (191,482), "shinL": (190,548), "thighR": (252,482), "shinR": (258,548)},
     1: {"thighL": (192,482), "shinL": (196,552), "thighR": (135,482), "shinR": (132,550), "arm": (188,350), "fore": (190,435)},
     2: {"thighL": (76,482), "shinL": (76,548), "thighR": (150,482), "shinR": (150,548)}}

def bleed(rgba):  # spread edge colour into transparent pixels so filtering never pulls in black
  a = rgba[..., 3] > 90
  if not a.any(): return rgba
  # The outer two pixels often carry the pale ground of the painting: take their colour from just inside.
  inner = ndimage.binary_erosion(a, iterations=2)
  if inner.any(): a = inner
  idx = ndimage.distance_transform_edt(~a, return_distances=False, return_indices=True)
  out = rgba.copy(); out[..., :3] = rgba[idx[0], idx[1], :3]; return out

# Scale each layer into the frame box and crop to its content.
crops = []
for f, name, rgba, z, skin in layers:
  W, Hf = frames[f].size; s = H / Hf; off = (FW - W * s) / 2
  ys, xs = np.nonzero(rgba[..., 3] > 8)
  if not len(xs): continue
  x0, x1, y0, y1 = max(xs.min() - 2, 0), min(xs.max() + 3, W), max(ys.min() - 2, 0), min(ys.max() + 3, Hf)
  piece = Image.fromarray(np.clip(bleed(rgba[y0:y1, x0:x1]), 0, 255).astype(np.uint8), 'RGBA')
  w, h = max(1, round((x1 - x0) * s)), max(1, round((y1 - y0) * s))
  piece = piece.resize((w, h), Image.LANCZOS)
  U = lambda x: (off + x * s) / FW; V = lambda y: 1 - y * s / H
  crops.append(dict(f=f, name=name, img=piece, z=z, skin=skin, rect=[U(x0), V(y1), U(x1), V(y0)]))

# Shelf packing, tallest first.
AW, PAD = 1024, 4; x = y = row = 0
for c in sorted(crops, key=lambda c: -c['img'].height):
  w, h = c['img'].size
  if x + w + PAD > AW: x, y, row = 0, y + row + PAD, 0
  c['at'] = (x, y); x += w + PAD; row = max(row, h)
AH = 1 << (y + row).bit_length()
atlas = Image.new('RGBA', (AW, AH), (0, 0, 0, 0))
for c in crops:
  atlas.alpha_composite(c['img'], c['at']); X, Y = c['at']; w, h = c['img'].size
  c['uv'] = [X / AW, 1 - (Y + h) / AH, (X + w) / AW, 1 - Y / AH]
atlas.save(REPO + 'public/assets/abraxas/sprites/selen-rig.webp', quality=92, method=6, exact=True)

r4 = lambda v: float(f'{v:.4f}')
def frame_ts(f):
  W, Hf = frames[f].size; s = H / Hf; off = (FW - W * s) / 2
  U = lambda x: r4((off + x * s) / FW); V = lambda y: r4(1 - y * s / H)
  bones = []
  for b, (region, (px, py)) in R[f].items():
    reg = f', region: {{ c: [{U(region[0])}, {V(region[1])}], r: [{r4(region[2]*s/FW)}, {r4(region[3]*s/H)}] }}' if region else ''
    bones.append(f'{b}: {{ p: [{U(px)}, {V(py)}]{reg} }}')
  for b, (px, py) in J[f].items(): bones.append(f'{b}: {{ p: [{U(px)}, {V(py)}] }}')
  ls = []
  for c in [c for c in crops if c['f'] == f]:
    skin = '"plate"' if c['skin'] == 'plate' else f'["{c["skin"][0]}", "{c["skin"][1]}"]'
    ls.append(f'      {{ name: "{c["name"]}", rect: [{", ".join(str(r4(v)) for v in c["rect"])}], uv: [{", ".join(str(r4(v)) for v in c["uv"])}], z: {c["z"]}, skin: {skin} }},')
  pt = ', '.join(f'{k}: [{U(x0)}, {V(y1)}, {U(x1)}, {V(y0)}]' for k, (x0, y0, x1, y1) in PATCH.get(f, {}).items())
  return f'    {{\n      bones: {{ {", ".join(bones)} }},\n      patches: {{ {pt} }},\n      layers: [\n{chr(10).join(ls)}\n      ],\n    }},'

ts = f'''// Generated by the Selen rig builder (notes: assets/source/concepts/characters-v2/selen-pilot/README.md). Do not edit by hand.
export type BoneName = "body" | "head" | "earL" | "earR" | "tail" | "thighL" | "shinL" | "thighR" | "shinR" | "arm" | "fore";
/** u0, v0, u1, v1 */
export type Rect = readonly [number, number, number, number];
export type Layer = {{ name: string; rect: Rect; uv: Rect; z: number; skin: "plate" | readonly [BoneName, BoneName] }};
export type FrameRig = {{
  bones: Partial<Record<BoneName, {{ p: readonly [number, number]; region?: {{ c: readonly [number, number]; r: readonly [number, number] }} }}>>;
  patches: {{ eyes?: Rect; mouth?: Rect }};
  layers: readonly Layer[];
}};
export type RigData = {{ atlas: string; face: string; aspect: number; frames: readonly [FrameRig, FrameRig, FrameRig]; faceCells: {{ eyes?: readonly [Rect, Rect]; mouth?: readonly [Rect, Rect] }} }};

export const RIG_DATA: Record<string, RigData> = {{
  "char-c": {{
    atlas: "selen-rig",
    face: "selen-face",
    aspect: {FW / H},
    frames: [
{chr(10).join(frame_ts(f) for f in range(3))}
    ],
    faceCells: {{ eyes: [[0, .1132, .3196, 1], [.5022, 0, .8109, 1]], mouth: [[.3283, .3019, .4935, 1], [.8196, .2642, .9913, 1]] }},
  }},
}};
'''
open(REPO + 'src/scenes/rig-data.ts', 'w').write(ts)

# Debug sheet: each frame's layers composited in z order, plus the atlas.
dbg = Image.new('RGBA', (FW * 3, H), (60, 60, 80, 255))
for c in sorted(crops, key=lambda c: c['z']):
  u0, v0, u1, v1 = c['rect']; dbg.alpha_composite(c['img'].resize((round((u1-u0)*FW), round((v1-v0)*H))), (round(u0*FW) + c['f']*FW, round((1-v1)*H)))
dbg.save('/tmp/claude-0/cut2/dbg_compose.png'); atlas.save('/tmp/claude-0/cut2/dbg_atlas.png')
print(AW, AH, [(c['f'], c['name'], c['img'].size) for c in crops])
