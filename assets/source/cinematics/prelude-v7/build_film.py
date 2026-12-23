"""The 24-second opening, with the same two meshes and surface paint as the game."""
from pathlib import Path
import json
import math
import sys

import bpy
import numpy as np
from mathutils import Euler, Vector

HERE = Path(__file__).resolve().parent
CAST = HERE / "out" / "cast"
sys.path.insert(0, str(HERE.parent / "prelude-v6"))
import build_film as sea

sin, cos, pi = math.sin, math.cos, math.pi
# Give the seated muzzle and the two walkers room in profile and at a distance.
DOCK = 20.85
HEIGHT = sea.SANCTUM_ORIGIN[2] - .012
STRIDE = .185
HERO_PATH = [*sea.HERO_KEYS[:-2],
             (sea.SHOT_REVEAL, .04, 1.52 + 6*STRIDE*1.485),
             sea.HERO_KEYS[-1]]
PUPPY_PATH = [
    *sea.DEMI_KEYS[:2],
    (sea.DEMI_TOUCH - .35, 0., 2.196),
    (sea.DEMI_LEAD - .1, 0., 2.196),
    (sea.DEMI_LEAD + .6, .06, 2.75),
    (sea.SHOT_REVEAL, .07, 4.73),
    (sea.DURATION + 1., .21, 10.3),
]


def ease(a, b, t):
    u = np.clip((t - a) / (b - a), 0., 1.)
    return u * u * (3 - 2 * u)


def curve(t, pairs):
    return float(sea.track(t, pairs))


def remap(points):
    """Keep handedness, mapping the game's forward axis to the path."""
    x, y, z = np.asarray(points, dtype=float).reshape((-1, 3)).T
    return np.stack((-x, z, y), axis=1)


def rotate(points, pivot, angles, weight=None):
    matrix = np.array(Euler(tuple(angles), "XYZ").to_matrix())
    moved = (points - pivot) @ matrix.T + pivot
    if weight is None:
        points[:] = moved
    else:
        points += (moved - points) * weight[:, None]


def texture(file):
    image = bpy.data.images.load(str(CAST / file), check_existing=True)
    image.colorspace_settings.name = "Non-Color"
    image.alpha_mode = "CHANNEL_PACKED"
    return image


def material(actor, finish):
    # The atlas stores sqrt(linear/4) to preserve the stars above white.
    dye = actor.image
    fur = 19 <= finish < 20
    cloth = finish == 8 or finish == 8.25
    gold = finish == 4
    glass = finish == 21 or finish == 5
    rough = .76 if fur else .87 if cloth else .25 if gold else .18 if glass else .44
    mat = sea.principled(actor.key + "-" + str(finish), "#f3e5d6", roughness=rough,
                         metallic=.69 if gold else 0, specular=.16 if fur else .22 if glass else .36,
                         coat=.18 if glass else .07 if finish in (1, 6) else 0,
                         sheen=.31 if fur else .21 if cloth else .025, sheen_tint="#ffe5f1")
    nodes = mat.node_tree.nodes
    link = mat.node_tree.links.new
    shader = nodes["Principled BSDF"]
    color = nodes.new("ShaderNodeTexImage")
    color.image = dye
    if finish == 6 or finish == 19.2:
        actor.face = color
    square = nodes.new("ShaderNodeVectorMath")
    square.operation = "MULTIPLY"
    link(color.outputs["Color"], square.inputs[0])
    link(color.outputs["Color"], square.inputs[1])
    level = nodes.new("ShaderNodeVectorMath")
    level.operation = "SCALE"
    link(square.outputs[0], level.inputs[0])
    level.inputs["Scale"].default_value = 3.05 if finish == 19.1 else 3. if glass else 4.
    rgb = level.outputs[0]
    link(rgb, shader.inputs["Base Color"])
    link(rgb, shader.inputs["Emission Color"])
    shader.inputs["Emission Strength"].default_value = 1.67 if gold else .28 if glass else .042 if fur else .076
    if finish == 6:
        mask = nodes.new("ShaderNodeTexImage")
        mask.image = texture("player-mask.png")
        face = nodes.new("ShaderNodeEmission")
        link(rgb, face.inputs["Color"])
        face.inputs["Strength"].default_value = 1.07
        mix = nodes.new("ShaderNodeMixShader")
        link(mask.outputs["Color"], mix.inputs[0])
        link(shader.outputs["BSDF"], mix.inputs[1])
        link(face.outputs[0], mix.inputs[2])
        link(mix.outputs[0], nodes["Material Output"].inputs["Surface"])
    if fur or cloth:
        bump = nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = .48 if fur else .18
        bump.inputs["Distance"].default_value = .0041 if fur else .0012
        link(rgb, bump.inputs["Height"])
        link(bump.outputs["Normal"], shader.inputs["Normal"])
        sea.add_rim(mat, "#CEB2FF", .36 if fur else .23, 3.4)
    if finish == 19.1:
        # Feather the first locks into the scalp without thinning the hanging part of the ear.
        edge = nodes.new("ShaderNodeAttribute")
        edge.attribute_name = "ear_fringe"
        layer = nodes.new("ShaderNodeMixShader")
        surface = nodes["Material Output"].inputs["Surface"]
        link(edge.outputs["Fac"], layer.inputs[0])
        link(nodes.new("ShaderNodeBsdfTransparent").outputs[0], layer.inputs[1])
        link(surface.links[0].from_socket, layer.inputs[2])
        link(layer.outputs[0], surface)
    return mat


def slope(y):
    return HEIGHT * 1.8 / (DOCK-2) * sea.clamp((y-2) / (DOCK-2))**.8


def surface(t, y):
    return sea.ease(16.80, 17.27, t) * (.012 + HEIGHT * sea.clamp((y-2) / (DOCK-2))**1.8)


def contact(key, index):
    # A shallow bowl keeps the contact feathered via the card's generated height.
    mat, strength = sea.glow_card("Contact", "#0F072E", .38)
    unit = np.linspace(0, 2*pi, 32, endpoint=False)
    vertices = [(0, 0, 0)] + [(cos(a), sin(a), .0002) for a in unit]
    faces = [(0, i+1, (i+1)%32+1) for i in range(32)]
    mesh = sea.make_mesh(key+"Contact"+str(index), np.array(vertices), tris=faces, material=mat)
    mesh.visible_shadow = mesh.visible_glossy = mesh.visible_diffuse = False
    mesh.hide_render = True
    return mesh, strength


class Figure:
    def __init__(self, key, size, keys):
        self.key, self.size, self.keys = key, size, keys
        self.dist = sea.distance_table(keys)
        data = json.loads((CAST / (key + ".json")).read_text(encoding="utf8"))
        self.image = texture(key + "-rest.png")
        self.rest = remap(data["position"])
        self.paint = np.array(data["pigment"]).reshape((-1, 4))
        self.kind = self.paint[:, 3].round(3)
        if key == "demi":
            self.seated = remap(data["seated"])
        self.bones = [(bone["motion"], slice(bone["start"], bone["end"]),
                       remap(bone["joint"])[0], bone["swing"]) for bone in data["limbs"]]
        index = np.asarray(data["index"], dtype=np.int32).reshape((-1, 3))
        mesh = bpy.data.meshes.new(key)
        mesh.from_pydata(self.rest.tolist(), [], index.tolist())
        mesh.uv_layers.new().uv.foreach_set("vector", np.asarray(data["uv"], dtype=np.float32))
        mesh.polygons.foreach_set("use_smooth", np.ones(len(index), dtype=np.bool_))
        surface, ids = np.unique(self.kind[index[:, 0]], return_inverse=True)
        for finish in surface:
            mesh.materials.append(material(self, finish))
        mesh.polygons.foreach_set("material_index", ids.astype(np.int32))
        mesh.update()
        self.actor = sea.link(bpy.data.objects.new(key, mesh))
        self.actor.scale = (size,) * 3
        self.paws = [(ids, *contact(key, i)) for i, (motion, ids, _, _) in enumerate(self.bones) if motion == "stride"]
        self.mesh = mesh
        soft = self.actor.modifiers.new("Curved silhouettes", "SUBSURF")
        soft.levels = soft.render_levels = 1
        soft.uv_smooth = "NONE"

    def place(self, t, vertices, yaw):
        x, y = sea.place(self.keys, t)
        height = surface(t, y)
        self.actor.location = (x, y, height)
        sine, cosine = sin(yaw), cos(yaw)
        for ids, patch, density in self.paws:
            foot = vertices[ids]
            base = foot[foot[:,2] < foot[:,2].min() + .012]
            px, py, _ = base.mean(axis=0) * self.size
            depth = y + px*sine + py*cosine
            patch.location = (x + px*cosine - py*sine, depth, surface(t, depth) + .006)
            patch.rotation_euler = (math.atan(slope(depth)), 0., 0.)
            patch.scale = (.154,.17,1.) if self.key == "player" else (.122,.136,1.)
            patch.hide_render = t < 10.45
            density.default_value = .92 - .65 * sea.ease(.001, .056, foot[:,2].min())
        if t > 16.80:
            local = vertices[:,0]*sine + vertices[:,1]*cosine
            vertices[:,2] += local * slope(y) * (1 - ease(.055,.21,vertices[:,2]))
        self.actor.rotation_euler = (0., 0., yaw)
        self.mesh.vertices.foreach_set("co", np.ascontiguousarray(vertices, dtype=np.float32).ravel())
        self.mesh.update()

    def gait(self, t, step, speed):
        phase = self.dist(t) * pi / (step * self.size)
        moving = sea.clamp((self.dist(t+.055) - self.dist(t-.055)) / (.11*speed))
        return phase, moving


class StarChild(Figure):
    def __init__(self):
        super().__init__("player", 1.485, HERO_PATH)
        self.moods = {k: texture("player-" + k + ".png") for k in ("rest", "opening", "drowsy", "sleep", "smile", "gaze", "fond")}

    def update(self, t):
        # Keep the cloak inside the pearl until the petals clear its hem.
        self.actor.hide_render = t < sea.BURST + .11
        if self.actor.hide_render:
            return
        phase, walk = self.gait(t, STRIDE, .55)
        if t > sea.SHOT_DEMI:
            phase -= self.dist(sea.SHOT_DEMI) * pi / (STRIDE*self.size)
        wake = ease(9.55, 10.62, t)
        nod = curve(t, [(15.17, 0.), (16.18, 1.), (16.72, .94), (17.45, .44), (18.12, 0.)])
        blink = curve(t, [(9.97, 1.), (10.24, 0.), (12.54, 0.), (12.62, 1.), (12.74, 0.),
                          (16.48, 0.), (16.57, 1.), (16.72, 0.)])
        mood = "sleep" if blink > .89 else "drowsy" if blink > .62 else "opening" if blink > .23 else "smile" if 16.54 < t < 18.1 else "rest"
        if nod > .57 and mood in ("rest", "smile"):
            mood = "gaze" if mood == "rest" else "fond"
        if self.face.image != self.moods[mood]:
            self.face.image = self.moods[mood]
        p = self.rest.copy()
        head = ease(.315, .391, p[:, 2]) * (self.kind <= 6)
        yaw = curve(t, [(10.55, 0.), (10.95, .294), (11.13, .28), (11.7, -.205), (12.35, 0.),
                        (14.35, .0), (15.14, -.135), (15.95, .158), (16.85, .177), (17.52, .06), (18.06, 0.)])
        pitch = curve(t, [(9.42, -.18), (10.47, .158), (11.39, -.044), (13.61, 0.), (14.9, -.04)])
        pitch += -.445 * nod + .018 * sin(t*2.6)
        rotate(p, (0., -.012, .383), (pitch, .036 * walk * sin(phase) - .042*nod, yaw), head)
        for motion, ids, pivot, side in self.bones:
            if motion == "arm":
                open_arms = curve(t, [(10.19, 0.), (10.63, .55), (11.37, 0.)])
                rotate(p[ids], pivot, (side * 2.7 * sin(phase) * walk + .21*nod, -np.sign(pivot[0])*open_arms, 0.))
            elif motion == "stride":
                ankle = p[ids]
                lift = 1 - ease(.025, .077, ankle[:, 2])
                ankle[:, 1] += .072 * side * sin(phase) * walk * lift
                ankle[:, 2] += .035 * max(0., side * cos(phase)) * walk * lift
            elif motion == "drape":
                rotate(p[ids], pivot, (.077*sin(phase-.75)*walk + .024*sin(2.65*t) + .13*(1.-wake), 0., -.03*walk*cos(phase)))
        chest = ease(.045, .186, self.rest[:, 2])
        p[:, 2] += chest * (.004*sin(2.6*t) + .011*sin(phase)**2*walk)
        p[:, 2] *= .814 + .186 * wake
        p[:, 1] += chest * (.026*nod + .018*walk)
        p[:, 0] += chest * .014 * sin(phase) * walk
        p[:, 2] -= .063 * (1 - wake)
        self.place(t, p, .04*sin(phase)*walk)


class Puppy(Figure):
    def __init__(self):
        super().__init__("demi", 1.38, PUPPY_PATH)
        self.closed = texture("demi-blink.png")
        density = 1. - ease(.353, .412, self.rest[:, 2])
        fringe = self.mesh.attributes.new("ear_fringe", "FLOAT", "POINT")
        fringe.data.foreach_set("value", density.astype(np.float32))
        self.head = (self.kind != 19.) & (self.kind != 19.3)

    def update(self, t):
        self.actor.hide_render = t < sea.SHOT_DEMI
        if self.actor.hide_render:
            return
        phase, trot = self.gait(t, .166, .82)
        sit = curve(t, [(15.65, 0.), (16.24, 1.), (16.91, 1.), (17.48, 0.)])
        look = curve(t, [(15., .04), (15.84, .18), (16.27, .365), (16.81, .314), (17.5, .035), (18., 0.)])
        yaw = curve(t, [(15., pi-.13), (15.89, pi), (17.21, pi), (18.05, 0.), (19., .024)])
        # Check over the left shoulder as the stepping stones rise.
        glance = curve(t, [(18.27, 0.), (19.05, 1.), (19.38, .97), (20.14, 0.)])
        yaw += .102 * glance
        p = self.rest * (1.-sit) + self.seated * sit
        listen = curve(t, [(16.21, 0.), (16.44, 1.), (16.70, .63), (17.08, 0.)])
        blink = curve(t, [(15.18, 0.), (15.25, 1.), (15.35, 0.), (16.85, 0.), (16.94, 1.), (17.07, 0.)])
        # Exchange the open socket for the closed arc on the fur as the lenses flatten.
        dye = self.closed if blink > .68 else self.image
        if self.face.image != dye:
            self.face.image = dye
        eye = self.kind == 21
        q = self.paint[eye]
        dy = (q[:,1]*2.-1.) * (1.-.18*(q[:,0]*2.-1.)**2) * q[:,2] * blink
        p[eye] -= np.stack((-.141*np.sign(p[eye,0]), np.full_like(dy, -.363), np.full_like(dy, .921)), axis=1) * dy[:,None]
        for motion, ids, pivot, side in self.bones:
            if motion == "stride":
                paw = p[ids]
                lift = 1 - ease(.025, .129, paw[:,2])
                if pivot[1] < 0:
                    # Bend at the hock, then reach along the floor to the toes.
                    z = paw[:,2]
                    heel = np.exp(-((z-.054)/.024)**2)
                    # The seated model already has the folded thigh. Add only a small transition at the hock.
                    knee = np.exp(-((z-.076)/.057)**2) * sit
                    toes = ease(-.166, -.056, paw[:,1]) * (1 - ease(.019, .055, z))
                    paw[:,1] += .018*sit*toes + .003*knee - .016*(1.-sit)*heel
                    paw[:,0] += np.sign(pivot[0]) * (.005*sit*lift + .007*heel*(1.-sit))
                    # Roll the back of the heel towards the sole, leaving the pads on the waterline.
                    paw[:,1] += .029*sit*(1 - ease(.001, .043, z))*(1 - ease(-.145, -.098, paw[:,1]))
                    # Compress the haunch into the waterline while keeping the toes flat.
                    haunch = (1 - ease(-.177, -.104, paw[:,1])) * (1 - ease(.036, .105, z))
                    paw[:,2] = np.maximum(0., z + .004*knee - .002*sit*haunch)
                paw[:,1] += .081 * side * sin(phase) * trot * lift
                paw[:,2] += .042 * max(0., side*cos(phase)) * trot * lift
            elif motion == "lean":
                center = pivot + np.array((0., -.074*sit, .005*sit))
                # Let the lower fringe lift while the broad fold on the crown stays in place.
                free = ease(.01, .139, center[2] - p[ids, 2])
                angles = (.16*trot*sin(phase*2-.62) + .085*sit + .293*listen, -side*(.061*trot + .123*listen), 0.)
                rotate(p[ids], center, angles, 1. - (1. - free) * sit)
            elif motion == "wag":
                # Carry the curl down with the sacrum without flattening the arc.
                delta = (self.seated[ids.start] - self.rest[ids.start]) * sit
                p[ids] = self.rest[ids] + delta
                fan = curve(t, [(17.17, 0.), (17.53, .04), (17.89, 0.), (18.55, -.83), (20.46, -.97)])
                drop = curve(t, [(17.08, 0.), (17.48, 1.12), (17.58, 1.12), (18.04, 0.)])
                rotate(p[ids], pivot+delta, (.63*sit + drop - .27*listen, .25*cos(t*9.3)*(1.-.65*sit), fan + (.24 + .21*listen)*sin(t*10.2)))
        pivot = (0., .096-.074*sit, .334+.005*sit)
        turn = curve(t, [(15., .14), (15.91, -.082), (16.63, -.096), (17.17, -.34), (17.61, -.52), (18.09, 0.)])
        rotate(p, pivot, (look + .037*trot*sin(2*phase) + .12*glance - .045*listen, .065*sin(t*4.7) - .112*listen, turn + 1.06*glance - .165*listen),
               self.head.astype(float))
        p[:, 2] += ease(.035, .18, p[:,2]) * (.003*sin(t*3.2) + .012*trot*sin(phase)**2)
        self.place(t, p, yaw)


class Greeting(sea.Greeting):
    def __init__(self):
        super().__init__()
        light = bpy.data.lights.new("Star at the nose", "POINT")
        light.color = sea.linear("#FFD181")
        light.shadow_soft_size = .096
        self.warmth = sea.link(bpy.data.objects.new("Star at the nose", light))
        self.warmth.location = (-.076, 1.931, .55)
        # Keep the flare inside the space between their faces, with a real light on the coat.
        glow, self.opacity = sea.glow_card("Reflected starlight", "#FFDDA3", 2.1)
        circle = np.linspace(0, 2*pi, 48, endpoint=False)
        vertices = [(0., 0., 0.)] + [(.064*cos(a), .076*sin(a), .0001) for a in circle]
        faces = [(0, i+1, (i+1)%48+1) for i in range(48)]
        self.halo = sea.make_mesh("Greeting veil", np.array(vertices), tris=faces, material=glow)
        self.halo.visible_glossy = self.halo.visible_shadow = self.halo.visible_diffuse = False
        self.halo.rotation_mode = "QUATERNION"

    def update(self, t, camera):
        super().update(t, camera)
        # Carry the chime onto both faces, then fade before the nose leaves the glint.
        response = sea.pulse(t, sea.DEMI_TOUCH - .026, .132, 2.57) * (1. - ease(16.73, 16.94, t))
        self.warmth.data.energy = 1.86 * response
        self.halo.hide_render = bool(response < .011)
        self.opacity.default_value = .31 * response
        self.glint.hide_render = bool(response < .011)
        if not self.glint.hide_render:
            self.glint.location = (-.062, 1.926, .551)
            direction = (camera.location - self.glint.location).normalized()
            self.halo.location = self.glint.location + .27 * direction
            self.halo.rotation_quaternion = direction.to_track_quat("Z", "Y")
            self.glint.scale = (.10 + .65 * response ** .62,) * 3
            self.strength.default_value = 13.6 * response


class FirstLight(sea.PortraitLights):
    def update(self, t):
        super().update(t)
        tints = ("#FFE0C1", "#C6BDFF", "#FFB572") if t < sea.BURST else ("#FFD9E6", "#AEA3FF", "#FFE0BD")
        for (lamp, _, _), tint in zip(self.sources, tints):
            lamp.data.color = sea.linear(tint)
        # Hold a rim on both silhouettes as the camera pulls back from the path.
        rim, _, power = self.sources[-1]
        rim.data.energy += power * .45 * sea.ease(19.1, 21., t) * (1 - sea.ease(22.55, 23.2, t))


class Sky(sea.Sky):
    def update(self, t):
        super().update(t)
        self.fill.visible_glossy = self.moon.visible_glossy = t < sea.BURST
        for i in range(9):
            shell = bpy.data.objects[f"ShellRelic_{i}"]
            shell.hide_render = t >= sea.BURST and shell.location.x > 0


class Sanctuary(sea.Sanctum):
    def __init__(self, kit, rng):
        super().__init__(kit, rng)
        self.light.visible_glossy = False
        # Follow the irregular rim. The original shelf ended .6 units short
        # of the terrain and the tips of the rock and crystals pierced the sea.
        ox, oy, oz = sea.SANCTUM_ORIGIN
        terrain = self.collection.objects["terrain"]
        points = np.array([tuple(terrain.matrix_world @ v.co) for v in terrain.data.vertices])
        edge = points[points[:, 2] < oz - .34] - sea.SANCTUM_ORIGIN
        angles = np.arctan2(edge[:, 1], edge[:, 0])
        radii = np.hypot(edge[:, 0], edge[:, 1])
        assert len(edge) and radii.min() > 14
        mesh = self.collection.objects["IslandUnderside"].data
        top = max(v.co.z for v in mesh.vertices)
        sides = sum(top - v.co.z < .01 for v in mesh.vertices)
        for v in mesh.vertices:
            x, y, z = v.co
            if top - z < .01:
                a = math.atan2(y-oy, x-ox)
                r = np.interp(a, angles, radii, period=2*pi) - .14
                v.co = ox + r*cos(a), oy + r*sin(a), oz - .23
            else:
                v.co.z = oz - .49 - (top-z)*.37
        mesh.update()
        mesh.materials.append(sea.principled("Lapis", "#504F7F", emission="#534D93", strength=.46))
        mesh.materials.append(sea.principled("Iolite", "#61568E", emission="#7261A3", strength=.62))
        for face in mesh.polygons:
            facing = face.normal.x + .12*cos(face.center.x*1.7 + face.center.y)
            face.material_index = 2 if facing < -.23 else 1 if facing < .09 else 0

        # A common prism, growing from the same vertices that form the underside.
        crystal = bpy.data.meshes.new("Hanging prism")
        verts = [(r*cos(i*pi/3), r*sin(i*pi/3), z) for r, z in ((.73,.23),(1.,-.1),(.81,-.64))
                 for i in range(6)] + [(.04, .09, -1.)]
        faces = [(i+k,i+k+6,(i+1)%6+k+6,(i+1)%6+k) for k in (0,6) for i in range(6)]
        faces.extend((12+i,18,12+(i+1)%6) for i in range(6))
        crystal.from_pydata(verts, [], faces)
        for tint, power in [("#6381CE", .54), ("#7FABD6", .91), ("#A2E0DE", 1.22)]:
            crystal.materials.append(sea.principled("Prism facet", tint, roughness=.19, coat=.37,
                                                    emission=tint, strength=power))
        for face in crystal.polygons:
            face.material_index = 2 if face.index >= 12 else (face.index%3 if face.index >= 6 else 0)
        # Place varying groups along the relief, leaving the landing clear.
        for i in range(16):
            shard = self.collection.objects[f"IslandShard_{i}"]
            site = (2 + i%3)*sides + (i*sides//16+1)%sides
            shard.data = crystal
            shard.location = mesh.vertices[site].co + Vector((0., 0., .07))
            length = 1.19 + .59*sin(i*2.79)
            width = .23 * length
            shard.scale = (width, width, length)
            shard.rotation_euler = (.09*cos(i), .12*sin(i*1.6), i*1.36)
            for side in (-1, 1):
                child = bpy.data.objects.new("Crystal bud", crystal)
                self.collection.objects.link(child)
                child.location = shard.location + Vector((side*width*.68, 0., .1))
                child.rotation_euler = (.17*cos(i*2), -.46*side, i + side)
                child.scale = shard.scale * (.58 + side*.11)


class Shell(sea.CosmicEgg):
    # Leave the joints sealed until the bloom. Lift the gold only radially:
    # at the crown both edges converge on the very same vertex as the shell.
    CRACK_TILT = 0.
    SEAM_SCALE = np.array((1.0013, 1.0013, 1.))

    def __init__(self):
        super().__init__()
        # Both sides of each widening gap share one smooth pool of light.
        for glow in (self.core_strength.node, self.inner_glow.node):
            tree = glow.id_data
            space = tree.nodes.new("ShaderNodeTexCoord")
            space.object = self.root
            radius = tree.nodes.new("ShaderNodeVectorMath")
            radius.operation = "DISTANCE"
            radius.inputs[1].default_value = (0., .37, .61)
            tree.links.new(space.outputs["Object"], radius.inputs[0])
            light = tree.nodes.new("ShaderNodeValToRGB")
            ramp = light.color_ramp
            ramp.interpolation = "B_SPLINE"
            ramp.elements[0].color = sea.rgba("#FFEFBD")
            ramp.elements.new(.47).color = sea.rgba("#FFAA5A")
            ramp.elements[-1].color = sea.rgba("#95365A")
            tree.links.new(radius.outputs["Value"], light.inputs[0])
            tree.links.new(light.outputs[0], glow.inputs["Color"])
        # A narrow meniscus follows the *actual* cross-section of all six pieces.
        nodes = self.shell.node_tree.nodes
        link = self.shell.node_tree.links.new
        position = nodes.new("ShaderNodeNewGeometry")
        split = nodes.new("ShaderNodeSeparateXYZ")
        line = nodes.new("ShaderNodeMapRange")
        line.interpolation_type = "SMOOTHERSTEP"
        line.inputs["From Max"].default_value = .018
        line.inputs["To Min"].default_value = 1.
        line.inputs["To Max"].default_value = 0.
        link(position.outputs["Position"], split.inputs[0])
        link(split.outputs["Z"], line.inputs["Value"])
        glow = nodes.new("ShaderNodeEmission")
        glow.inputs["Color"].default_value = sea.rgba("#FFE2A2")
        intensity = nodes.new("ShaderNodeMath")
        intensity.operation = "MULTIPLY"
        link(line.outputs[0], intensity.inputs[0])
        self.contact = intensity.inputs[1]
        link(intensity.outputs[0], glow.inputs["Strength"])
        surface = nodes.get("Material Output").inputs["Surface"]
        add = nodes.new("ShaderNodeAddShader")
        link(surface.links[0].from_socket, add.inputs[0])
        link(glow.outputs[0], add.inputs[1])
        # Underwater faces would otherwise illuminate the back of the mirror.
        submerged = nodes.new("ShaderNodeMath")
        submerged.operation = "LESS_THAN"
        submerged.inputs[1].default_value = -.00001
        link(split.outputs["Z"], submerged.inputs[0])
        wet = nodes.new("ShaderNodeMixShader")
        link(submerged.outputs[0], wet.inputs[0])
        link(add.outputs[0], wet.inputs[1])
        link(nodes.new("ShaderNodeBsdfTransparent").outputs[0], wet.inputs[2])
        link(wet.outputs[0], surface)

    def update(self, t):
        super().update(t + 1.25 * sea.ease(9.5, 11., t))
        self.contact.default_value = 1.85 * sea.ease(9.47, 9.79, t) * (1. - sea.ease(10.52, 10.91, t))
        if t >= sea.SHOT_REVEAL:
            return
        # The camera crosses to the far side of the pearl at the bloom.
        self.glow_center.default_value = (0., .47 if t >= sea.BURST else -.48, .63)
        self.shell_glow.default_value += 1.86 * sea.ease(8.86, sea.BURST, t) * (1 - sea.ease(sea.BURST, 9.72, t))
        if t >= sea.BURST:
            # Carry the pearl's light through the first opening, then reveal the face.
            self.core.hide_render = t >= 9.58
            if not self.core.hide_render:
                scale = 1 - sea.ease(9.47, 9.58, t)
                self.core.scale = (1.55*scale, 1.55*scale, 1.77*scale)
                self.core_strength.default_value = 6.9*scale
            self.inner_glow.default_value += 4.1 * (1 - sea.ease(sea.BURST, 9.86, t))
            for seam, _ in self.seams:
                seam.hide_render = True
            # Sink the intact petals with their reflection. Open the rear one
            # sooner so its point clears the shoulder when the eyes open.
            descent = sea.ease(9.91, 11.01, t)
            self.root.location.z = -.17 * sea.ease(9.43, 9.93, t) - .82 * descent
            for hinge in self.petals:
                hinge.scale = (1.,) * 3
                hinge.rotation_euler.x -= .12 * descent
                facing = cos(hinge.rotation_euler.z)
                if facing < -.8:
                    hinge.rotation_euler.x -= .61 * sea.ease(9.49, 9.91, t)
                elif facing > .8:
                    hinge.rotation_euler.x -= .49 * sea.ease(9.8, 10.26, t)
        self.inner_glow.default_value *= 1 - .83 * sea.ease(9.57, 10.3, t)


class Dawn(sea.AwakeningLight):
    MOTE_DETAIL = 2

    def __init__(self, rng):
        super().__init__(rng)
        for ray, amount, _ in self.rays:
            az = ray.rotation_euler.z
            ray.location = (.26*sin(az), -.32 - .14*cos(az), .28)
            ray.visible_diffuse = ray.visible_glossy = False
            for vertex in ray.data.vertices:
                spread = 3.2 if vertex.co.z < .02 else 1.26
                vertex.co.x *= spread
                vertex.co.y *= spread
            # Feather the silhouettes of the shafts, not the stars alongside them.
            nodes = ray.active_material.node_tree.nodes
            link = ray.active_material.node_tree.links.new
            geom = nodes.new("ShaderNodeNewGeometry")
            dot = nodes.new("ShaderNodeVectorMath")
            dot.operation = "DOT_PRODUCT"
            link(geom.outputs["Normal"], dot.inputs[0])
            link(geom.outputs["Incoming"], dot.inputs[1])
            mask = dot.outputs["Value"]
            for _ in range(2):
                square = nodes.new("ShaderNodeMath")
                square.operation = "MULTIPLY"
                link(mask, square.inputs[0])
                link(mask, square.inputs[1])
                mask = square.outputs[0]
            mixer = nodes.get("Mix Shader")
            fade = nodes.new("ShaderNodeMath")
            fade.operation = "MULTIPLY"
            link(amount.node.outputs[0], fade.inputs[0])
            link(mask, fade.inputs[1])
            link(fade.outputs[0], mixer.inputs[0])
        for cloud, _ in self.motes:
            cloud.visible_diffuse = cloud.visible_glossy = False
            cloud.data.polygons.foreach_set("use_smooth", np.ones(len(cloud.data.polygons), dtype=np.bool_))
            tree = cloud.active_material.node_tree
            mixer = tree.nodes.new("ShaderNodeMixShader")
            falloff = tree.nodes.new("ShaderNodeLayerWeight")
            tree.links.new(falloff.outputs["Facing"], mixer.inputs[0])
            tree.links.new(tree.nodes["Emission"].outputs[0], mixer.inputs[1])
            tree.links.new(tree.nodes.new("ShaderNodeBsdfTransparent").outputs[0], mixer.inputs[2])
            tree.links.new(mixer.outputs[0], tree.nodes["Material Output"].inputs["Surface"])

    def mote(self, i, t):
        position, radius = super().mote(i, t)
        # Split the foreground spray around the face before the eyes open.
        x, y, _ = position
        lateral = x + .12*y
        if y > 0 and abs(lateral) < 1.1:
            offset = .40 * (1 - abs(lateral) / 1.1) * sea.ease(0., .36, y)
            position[0] += math.copysign(offset, lateral)
        return position, radius

    def update(self, t):
        super().update(t)
        for ray, amount, _ in self.rays:
            if not ray.hide_render:
                amount.default_value *= .81


class Reflections(sea.Stars):
    def __init__(self, rng):
        super().__init__(rng)
        for _, idx in self.groups:
            bpy.data.objects[f"Stars_{idx}"].visible_glossy = False


class Waves(sea.StarRipples):
    def __init__(self):
        super().__init__()
        for start, radius, color in [(9.61, 1.77, "#FFE6AD"), (10.01, 1.22, "#AAE8EB")]:
            ring = self.rings[2][0].copy()
            ring.data = ring.data.copy()
            bpy.context.collection.objects.link(ring)
            ring.location.z += .004 + (start - 9.61)*.004
            ring.active_material = sea.emissive("ShellRipple", color, 0.)
            self.events.append((start, 0., 0., radius, color))
            self.rings.append((ring, ring.active_material.node_tree.nodes["Emission"].inputs["Strength"]))
        for i, (ring, intensity) in enumerate(self.rings):
            ring.visible_glossy = False
            ring.visible_diffuse = False
            mat = ring.active_material
            nodes = mat.node_tree.nodes
            link = mat.node_tree.links.new
            mix = nodes.new("ShaderNodeMixShader")
            link(nodes.new("ShaderNodeBsdfTransparent").outputs[0], mix.inputs[1])
            link(nodes["Emission"].outputs[0], mix.inputs[2])
            link(mix.outputs[0], nodes["Material Output"].inputs["Surface"])
            intensity.default_value = 3.6 if i < 2 else 2.1 if i == 2 else 1.6
            self.rings[i] = ring, mix.inputs[0]
            if 3 <= i <= 6:
                ring.location.xy = ((.103,.19),(-.067,.72),(-.107,1.39),(0.,1.926))[i-3]

    def update(self, t):
        super().update(t)
        for i, (ring, fade) in enumerate(self.rings):
            fade.default_value /= 3.6
            if i == 2:
                fade.default_value *= 1 - sea.ease(9.58, 10.45, t)
            if i >= 7:
                age = t - self.events[i][0]
                fade.default_value *= .44 * sea.ease(0., .14, age) * (1. - sea.ease(.36, 1.12, age))
            elif i == 6:
                # The last glimmer spreads from the shared reflection, after the two faces have lit.
                ring.scale *= .47
                fade.default_value *= .204 * sea.ease(.09, .42, t - sea.DEMI_TOUCH) * (1. - sea.ease(16.74, 17.19, t))
            elif i >= 3:
                ring.scale *= .78


class Walkway:
    def __init__(self):
        mat = sea.principled("StarStone", "#6A638D", roughness=.34, coat=.32, emission="#969AFE", strength=.28)
        lower = sea.principled("Moonstone edge", "#8278A4", roughness=.31, emission="#A099FD", strength=.65)
        guide = sea.emissive("PathStar", "#FFE29F", 1.55)
        self.stones = []
        # Two planted footsteps per stone, then longer strides of the causeway.
        edges = np.r_[1.22, 1.96 + np.arange(10)*2*STRIDE*1.485, np.linspace(7.68, DOCK, 15)]
        for i, (a, b) in enumerate(zip(edges, edges[1:])):
            y = (a+b)*.5
            x = .019*i if i < 9 else .17+.15*sin((i-9)*.61)
            h = (b-a)*.489
            w = .432 + .028*cos(i*1.57)
            edge = [(-.26,-h),(.26,-h),(w,-h*.47),(w,h*.55),(.25,h),(-.25,h),(-w,h*.47),(-w,-h*.54)]
            vertices = [(u*r,v*r,z) for z,r in ((-.086,.88),(-.024,1.),(0.,.981)) for u,v in edge] + [(0.,0.,0.)]
            rim = [(k+j,k+(j+1)%8,k+8+(j+1)%8,k+8+j) for k in (0,8) for j in range(8)]
            faces = [(24,16+j,16+(j+1)%8) for j in range(8)] + [(0,j+1,j) for j in range(1,7)]
            stone = sea.make_mesh("StarStone", np.array(vertices), quads=rim, tris=faces, material=mat)
            stone.data.materials.append(lower)
            for face in stone.data.polygons:
                if face.index < 8 or face.index >= len(rim) + 8:
                    face.material_index = 1
            stone.location.xy = (x,y)
            stone.rotation_euler.x = math.atan(slope(y))
            mark = sea.star_shape("PathStar", .156, guide, stone)
            mark.rotation_euler.x = pi*.5
            mark.location.z = .003
            self.stones.append((stone, mark))

    def update(self, t):
        for i, (stone, mark) in enumerate(self.stones):
            rise = sea.ease(16.8 + .108*i, 17.18 + .103*i, t)
            if i == 1:
                rise = sea.ease(16.84, 17.11, t)
            stone.hide_render = mark.hide_render = rise <= 0.
            stone.scale = (rise, rise / cos(stone.rotation_euler.x), rise)
            stone.location.z = surface(t, stone.location.y) - (.13 if i > 1 else .015) * (1 - rise)


def awakening(t):
    shot = sea.shot_awakening(t)
    flower = sea.ease(9.4, 9.83, t) * (1. - sea.ease(10.12, 11.12, t))
    shot["look"].z -= .14 * flower
    shot["fov"] += 4.7 * flower
    return shot


def encounter(t):
    hx, hy = sea.place(HERO_PATH, t)
    dx, dy = sea.place(PUPPY_PATH, t)
    meet = sea.ease(sea.SHOT_DEMI, sea.DEMI_TOUCH - .1, t)
    follow = sea.ease(sea.DEMI_LEAD - .36, sea.SHOT_REVEAL, t)
    az = sea.mix(sea.mix(-1.77, -1.51, meet), -2.29, follow)
    target = Vector(((hx+dx)*.5, (hy+dy)*.5 + .41*follow, .47 + surface(t, hy) - .062*follow))
    d = sea.mix(3.62, 2.54, meet) + 2.08 * follow
    eye = target + Vector((sin(az)*d, cos(az)*d, .17 + 1.17*follow))
    return sea.view(eye, target, sea.mix(31, 28, meet) + 3*follow, sea.mix(4., 6., follow))


def reveal(t):
    # Pull away along the water first. Let the audience follow the pair up
    # the path before the camera rises above the village.
    start = encounter(sea.SHOT_REVEAL)
    pull = sea.ease(20., 22.16, t)
    crane = sea.ease(22.26, 24., t)
    eye = start["eye"].lerp(Vector((-10., -16.7, 5.55)), pull).lerp(Vector((-5., -9.2, 15.5)), crane)
    look = start["look"].lerp(Vector((0., 40., 0.)), sea.ease(20., 22.12, t))
    pitch = sea.mix(-1.34 / 4.62, -.012, sea.ease(20., 21.42, t)) - .086*crane
    look.z = eye.z + pitch*math.hypot(eye.x-look.x, eye.y-look.y)
    return sea.view(eye, look, sea.mix(31., 34., pull))


def build_stage(rng):
    sky = Sky()
    lights = FirstLight()
    sea.build_mirror_sea()
    sea.build_horizon(rng)
    stars = Reflections(rng)
    mist = sea.Mist()
    path = Walkway()
    sanctum = Sanctuary(sea.Kit(), rng)
    egg = Shell()
    light = Dawn(rng)
    ripples = Waves()
    hero = StarChild()
    demi = Puppy()
    greeting = Greeting()
    shots = [*sea.SHOTS[:2], (sea.SHOT_DEMI, awakening), (sea.SHOT_REVEAL, encounter), (sea.DURATION + 1., reveal)]
    camera, update_camera = sea.build_camera(shots)
    veil = sea.Veil(camera)
    return [sky.update, lights.update, stars.update, mist.update, path.update, sanctum.update,
            egg.update, light.update, ripples.update, hero.update, demi.update,
            update_camera, lambda t: greeting.update(t, camera), lambda t: veil.update(min(t, 1.))]


if __name__ == "__main__":
    sea.main(stage=build_stage)
