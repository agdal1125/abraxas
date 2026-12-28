"""Demi wakes a star. A single camera follows their first steps across the mirror sea."""
from math import cos, pi, sin
from pathlib import Path
import runpy

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

v8 = runpy.run_path(str(Path(__file__).resolve().parents[1] / "prelude-v8/build_film.py"))
sea = v8["sea"]
ease, mix, pulse = sea.ease, sea.mix, sea.pulse


# The first camera follows the shore. As the child turns, express both the camera and
# the two figures in causeway coordinates without changing their world positions.
TURN = 10.68
OFFSET = Vector((0., .61, 0.))
ALIGN = Matrix.Rotation(1.345, 3, "Z")
WALK = [(0., 0., .61), (11.25, 0., .61), (11.85, 0., .91), (13.05, .04, 1.22), *v8["HERO_PATH"][4:]]
WAIT = [(0., 0., 2.31), (14.95, 0., 2.31), (15.85, 0., 2.226), (17.3, 0., 2.226), *v8["PUPPY_PATH"][4:]]


def reunion(t):
    if t >= 18.43:
        return v8["encounter"](t)
    # Linger over the shoulder, then circle to the side for the shared spark.
    hx, hy = sea.place(WALK, t)
    dx, dy = sea.place(WAIT, t)
    walk = ease(11.97, 14.93, t)
    close = ease(15., 16.17, t)
    retreat = ease(16.78, 18.02, t)
    az = -.71 - .58*walk - .206*close
    target = Vector(((hx+dx)*.5, .5*(hy+dy) + .053*close, .482 + .144*close))
    radius = 3.12 - .51*walk - .86*close
    eye = target + Vector((sin(az)*radius, cos(az)*radius, .147 - .129*close))
    if t < 12.12:
        start = blossom(TURN)
        k = ease(TURN, 12.12, t)
        eye = (ALIGN @ start["eye"] + OFFSET).lerp(eye, k)
        target = (ALIGN @ start["look"] + OFFSET).lerp(target, k)
        return sea.view(eye, target, mix(start["fov"], 30.7, k), 5.)
    end = v8["encounter"](t)
    return sea.view(eye.lerp(end["eye"], retreat), target.lerp(end["look"], retreat),
                    mix(30.7 - 2.4*walk - 1.7*close, end["fov"], retreat), mix(5. + 4.2*close, end["fstop"], retreat))


class Dusk(v8["Sky"]):
    # A thin apricot horizon, a swathe of violet and the blue of the child's mantle.
    DUSK = ((0., "#140D2C"), (.475, "#43467B"), (.501, "#826ABA"), (.513, "#6354A1"),
            (.53, "#383679"), (.565, "#26255F"), (.615, "#171647"), (1., "#100B26"))
    NIGHT = ((0., "#180C30"), (.439, "#241A48"), (.483, "#773F89"), (.501, "#EE9E90"),
             (.515, "#B277AA"), (.538, "#5E4A90"), (.59, "#292360"), (1., "#100B2B"))

    SPACE = ("#0F0920", "#141039", "#171440", "#201C50", "#251747", "#22133E", "#121435", "#0A071C")

    def __init__(self):
        super().__init__()
        self.palette = self.blend.inputs[6].links[0].from_node.color_ramp.elements
        mask = self.band_gain.inputs[0].links[0].from_node
        self.height = mask.inputs[1].links[0].from_node
        # The galaxy also extends below the floating village, once the sea drops away.
        world = bpy.context.scene.world.node_tree
        self.band = next(node for node in world.nodes if node.type == "VECT_MATH"
                         and node.operation == "DOT_PRODUCT" and node.inputs[1].default_value[2] > .5)

    def update(self, t):
        super().update(t)
        stars = ease(19.7, 21.63, t)
        for element, (_, low), high in zip(self.palette, self.DUSK, self.SPACE):
            element.color = sea.rgba(low) if not stars else (*mix(sea.linear(low), sea.linear(high), stars), 1.)
        self.height.inputs["From Min"].default_value = -.9*stars
        self.height.inputs["From Max"].default_value = .12-.78*stars
        self.band.inputs[1].default_value = Vector((.8, -.05, .6)).lerp(Vector((.26, -.63, .73)), stars).normalized()
        # All the amber belongs to the shell until its light reaches the horizon.
        day = ease(9.30, 9.73, t)
        dusk = ease(10.1, 15.5, t)
        touch = ease(15.1, 16.23, t) * (1.-ease(16.76, 18.15, t))
        self.blend.inputs["Factor"].default_value = day * (1.-.55*dusk - .35*ease(10.42, 11.77, t)*(1.-ease(12.79, 15.26, t))) * (1.-ease(19.92, 21.47, t))
        self.strength.default_value = .47 + .78*day - .29*dusk - .32*touch
        self.fill.visible_glossy = self.moon.visible_glossy = False
        self.sun.data.energy *= day
        self.moon.data.energy *= .69 + .31*day
        self.sun_gain.inputs[1].default_value = 0.
        self.band_gain.inputs[1].default_value += 2.15 - .64*day - 1.86*stars
        self.dust_gain.inputs[1].default_value += 2.03 + 4.32*stars
        for i in range(9):
            bpy.data.objects[f"ShellRelic_{i}"].hide_render = True


class Light(v8["FirstLight"]):
    def update(self, t):
        super().update(t)
        key, fill, rim = [source[0] for source in self.sources]
        # The two faces turn into the light in the same instant.
        if t < sea.BURST:
            key.data.energy *= .29
            key.data.color = sea.linear("#A4BCFF")
            fill.data.energy *= 1.57
            fill.data.color = sea.linear("#E3CEFF")
            rim.data.energy *= .42
            rim.data.color = sea.linear("#9BD6FF")
        else:
            key.data.energy *= 1.15
            rim.data.energy *= 1.34
            fill.data.color = sea.linear("#95BCFF")


def pearl(t):
    # A single dolly. Reach the side of the shell in time to see the ember cross it.
    drift = ease(-.45, 2.91, t)
    turn = ease(2.52, 6.31, t)
    back = ease(6.12, 9.64, t)
    radius = 5.1 - 1.08*drift - .13*turn + .11*back
    az = .12 - .22*drift - .68*turn + .63*back
    eye = Vector((-sin(az)*radius, cos(az)*radius, .50 + .17*drift + .20*turn - .21*back))
    look = Vector((.12 + .31*drift - .055*turn + .02*back, 0., .38 + .09*drift + .08*turn))
    return sea.view(eye, look, 26.8 + 2.25*turn, 6.4)


class Pearl(v8["Shell"]):
    # The first seam is in line with the spark as the camera moves behind Demi.
    SEAM0 = .34

    def __init__(self):
        super().__init__()
        tree = self.shell.node_tree
        nodes, link = tree.nodes, tree.links.new
        bsdf = nodes["Principled BSDF"]
        grain = nodes["Noise Texture"]
        grain.inputs["Scale"].default_value = 3.1
        grain.inputs["Detail"].default_value = 3.5
        grain.inputs["Distortion"].default_value = .82
        nacre = bsdf.inputs["Base Color"].links[0].from_node.color_ramp
        for element, tint in zip(nacre.elements, ("#8277CF", "#F4F4FF", "#FFD892")):
            element.color = sea.rgba(tint)
        nacre.interpolation = "B_SPLINE"

        # Pearl at a grazing angle scatters the blue sky and a sliver of the setting sun.
        edge = nodes.new("ShaderNodeLayerWeight")
        colour = nodes.new("ShaderNodeValToRGB")
        ramp = colour.color_ramp
        ramp.elements[0].color = sea.rgba("#333060")
        ramp.elements.new(.32).color = sea.rgba("#413578")
        ramp.elements.new(.63).color = sea.rgba("#76D6F5")
        self.limb = ramp.elements.new(.87)
        ramp.elements[-1].color = sea.rgba("#FFF8C3")
        link(edge.outputs["Facing"], colour.inputs[0])
        sheen = nodes.new("ShaderNodeEmission")
        link(colour.outputs[0], sheen.inputs[0])
        self.sheen = sheen.inputs[1]
        add = nodes.new("ShaderNodeAddShader")
        outside = nodes["Mix Shader"].inputs[1]
        link(bsdf.outputs[0], add.inputs[0])
        link(sheen.outputs[0], add.inputs[1])
        link(add.outputs[0], outside)

        # A single ember stays where the nose caught the shell, then travels to the seam.
        halo = bsdf.inputs["Emission Color"].links[0].from_node
        halo.color_ramp.elements[-1].color = sea.rgba("#070519")
        scale = nodes.new("ShaderNodeMath")
        scale.operation = "MULTIPLY"
        link(halo.inputs[0].links[0].from_socket, scale.inputs[0])
        link(scale.outputs[0], halo.inputs[0])
        self.focus = scale.inputs[1]
        lamp = bpy.data.lights.new("Answer", "POINT")
        lamp.color = sea.linear("#FF9829")
        lamp.shadow_soft_size = .172
        self.light_touch = sea.link(bpy.data.objects.new("Answer", lamp))
        self.light_touch.visible_glossy = False
        self.light_touch.location = (.533, .163, .395)
        frost = sea.emissive("First touch", "#97ECFF", 9.7)
        self.tap = sea.star_shape("Frost", .065, frost, self.root, inner=.2)
        self.tap.location = (.495, .245, .392)
        sea.orient_to(self.tap, (.075, .99, .085))
        sea.no_shadow(self.tap)
        gold = sea.emissive("Thread of light", "#FFDA80", 5.4)
        self.thread = []
        for i in range(41):
            u = i / 40.
            lat, angle = self.trail(u)
            point = self.point(lat, angle)
            star = sea.star_shape("First stars", 1., gold, self.root, inner=.29)
            normal = Vector((sin(angle), cos(angle), point[2] - .58)).normalized()
            star.location = Vector(point) + .005 * normal
            sea.orient_to(star, normal)
            sea.no_shadow(star)
            star.visible_diffuse = False
            radius = {0: .019, 10: .039, 21: .058, 31: .034, 40: .089}.get(i, .0085)
            self.thread.append((star, radius, u))

    def trail(self, u):
        return (.36 + .19*u + .058*sin(2*pi*u), mix(.5*pi-.067, self.seam(0, .55), u))

    def update(self, t):
        super().update(t)
        self.limb.color = (*mix(sea.linear("#A7CAF1"), sea.linear("#FFABC9"), ease(.34, 1.95, t)), 1.)
        self.light_touch.hide_render = t >= sea.BURST
        glimmer = pulse(t, 2.16, .104, 1.48)*(1.-ease(3.25, 3.88, t))
        self.tap.hide_render = glimmer < .018
        self.tap.scale = (glimmer, glimmer, 1.42*glimmer)
        self.sheen.default_value = .16
        self.focus.default_value = 1.
        for star, _, _ in self.thread:
            star.hide_render = True
        if t >= sea.BURST:
            for hinge in self.petals:
                if cos(hinge.rotation_euler.z) > .8:
                    hinge.rotation_euler.x -= 1.13*ease(9.43, 9.70, t)*(1.-ease(9.78, 10.26, t))
                elif cos(hinge.rotation_euler.z) > -.71:
                    hinge.rotation_euler.x -= .345*ease(9.53, 10.03, t)*(1.-ease(10.13, 10.95, t))
            return
        tap = pulse(t, 3.98, .15, 2.54)
        answer = ease(3.98, 4.55, t)
        travel = ease(4.12, 5.83, t)
        spread = ease(5.62, 8.43, t)
        crack = sum(pulse(t, hit, .10, 3.5) for hit in sea.CRACK_HITS)
        heat = .34*answer + sum(v*ease(hit-.04, hit+.22, t) for hit, v in zip(sea.CRACK_HITS, (.15, .15, .20)))
        inhale = ease(8.84, 9.16, t)
        bloom = ease(9.26, 9.42, t)
        heat = heat*(1.-.68*inhale) + .85*bloom
        self.light_touch.data.color = sea.linear("#82DBFF" if t < 3.9 else "#FF9829")
        # The low blue fill on the fur yields to the point of light at first contact.
        self.light_touch.location = (.533 + .70*Companion.approach(t), .163, .279 + .116*ease(.89, 1.89, t))
        blue = .82*(1.-ease(.59, 1.88, t))
        self.light_touch.data.energy = blue + 1.15*glimmer + 4.2*tap + 8.4*heat + 2.72*crack
        self.sheen.default_value = (.65 + .09*cos(1.9*t)) * (1.-.52*inhale)
        self.glow_center.default_value = self.point(*self.trail(travel))
        self.focus.default_value = 5.6 - 3.5*answer - 1.01*spread
        self.shell_glow.default_value = 1.94*tap + 2.64*heat + .77*crack + 2.7*bloom
        self.gold_strength.default_value = 6.5 + 5.8*crack + 3.2*inhale
        self.core_strength.default_value = .38 + 5.8*heat + 2.2*crack + 5.2*bloom
        for star, radius, u in self.thread:
            rise = ease(-.06, .08, travel-u) if u else ease(3.98, 4.13, t)
            lift = ease(4.03, 4.48, t) if u else 1.
            fade = 1. - ease(5.93 + .69*u, 6.86 + .57*u, t)
            shine = pulse(t, 4.20 + 1.54*u, .13, 3.2) if u else tap
            s = rise*fade*lift*radius*(.65 + .94*shine)
            star.hide_render = s < .0003
            star.scale = (s, s, s*1.47)


class Tide(v8["Waves"]):
    """Use displaced water for ripples so both reflections break on the same crest."""
    def __init__(self, steps):
        super().__init__()
        self.steps = steps
        self.mesh = bpy.data.objects["MirrorSea"].data
        x, y = np.meshgrid(np.r_[-300., -3.6:3.61:.03, 300.],
                           np.r_[-300., -3.6:5.41:.03, 300.])
        width = x.shape[1]
        start = np.arange(x.size).reshape(x.shape)[:-1, :-1].ravel()
        quads = np.stack((start, start + 1, start + 1 + width, start + width), axis=1)
        self.xyz = np.stack((x.ravel(), y.ravel(), np.zeros(x.size)), axis=1).astype(np.float32)
        self.mesh.clear_geometry()
        self.mesh.from_pydata(self.xyz.tolist(), [], quads.tolist())
        self.mesh.polygons.foreach_set("use_smooth", np.ones(len(quads), dtype=np.bool_))
        self.mesh.update()
        x, y, _ = self.xyz.T
        self.window = v8["ease"](3.53, 2.97, np.maximum(abs(x), abs(y-.76)-.75))
        for i, y in enumerate((.73, 1.062, 1.407), 3):
            self.rings[i][0].location.y = y
        for ring, _ in self.rings[3:7]:
            ring.location = ALIGN.transposed() @ (ring.location - OFFSET)
        fronts = [(-.48, 0., 0., .95), (.75, 1.81, .06, .75), (1.12, 1.23, .02, .75), (1.55, .78, -.015, .7)]
        fronts += [(time, ring.location.x, ring.location.y, rad)
                   for (time, _, _, rad, _), (ring, _) in zip(self.events, self.rings)]
        self.widths = [(time, np.hypot(x-px, y-py), rad) for time, px, py, rad in fronts]

        # Reuse the first two rings for alternating forepaws. Only the lip facing
        # the pearl catches the cool sky. The opposite edge tapers into the sea.
        for ring, _ in self.rings[:2]:
            ring.active_material.node_tree.nodes["Emission"].inputs["Color"].default_value = sea.rgba("#A5CEEB")
            points = ring.data.vertices
            for i in range(len(points)//2):
                outer = points[i+len(points)//2].co
                light = (.5-.5*outer.x)**1.5
                points[i].co = (.98-.157*light)*outer + Vector((0., 0., .010+.067*light))
            ring.data.update()

    def update(self, t):
        super().update(t)
        for i, (ring, fade) in enumerate(self.rings):
            if i < 2:
                ring.hide_render = True
            else:
                fade.default_value *= .123
        x, y, z = self.xyz.T
        z[:] = .00078*np.sin(6*y+1.4*t+np.sin(2*x+t)) + .00031*np.sin(13*y-2.3*t+4*x)
        for when, distance, radius in self.widths:
            age = t-when
            if not 0. < age < 2.8:
                continue
            w = distance - (.052 + radius*(1.-(1.-age/2.8)**2))
            k = ease(0., .13, age) * (1.-ease(.28, 2.8, age))
            z += min(.0028, radius*.002)*k*np.cos(28*w)*np.exp(-12*w*w)
        for i, (when, px, py) in enumerate(self.steps):
            age = t - when
            if not 0. < age < .296:
                continue
            ring, fade = self.rings[i%2]
            radius = .052 + .163*(1.-(1.-age/.296)**1.6)
            k = ease(0., .044, age)*(1.-ease(.097, .296, age))
            z += .0017*k*np.exp(-((np.hypot(x-px, y-py)-radius)*29.)**2)
            ring.location = (px, py, .0032)
            ring.scale = (radius,)*3
            ring.hide_render = False
            fade.default_value = .26*k
        z *= self.window
        self.mesh.vertices.foreach_set("co", self.xyz.ravel())
        self.mesh.update()


class Companion(v8["Puppy"]):
    APPROACH_STEP = .371

    def __init__(self):
        super().__init__()
        self.keys = WAIT
        self.dist = sea.distance_table(WAIT)

    @staticmethod
    def approach(t):
        # Stay at a steady run up to the last stride, then brake on planted paws.
        u = max(0., 1.55-t)
        return 1.41 * (u-.17 if u>.34 else u*u/.68)

    def landings(self):
        # Invert the run and brake at the start of each diagonal stance. Sample
        # the actual sole, so the crest stays where that foot first met the sea.
        for n in range(9, 0, -1):
            u = (n-.16)*self.size*self.APPROACH_STEP/1.41
            t = 1.38-u if u >= .17 else 1.55-(.68*u)**.5
            self.update(t)
            front = self.paws[(n+1)%2][1]
            yield t, front.location.x, front.location.y

    def gait(self, t, step, speed):
        if self.clock >= TURN:
            return super().gait(self.clock, step, speed)
        return -pi*self.approach(self.clock)/(self.size*self.APPROACH_STEP), 1-ease(1.25, 1.55, self.clock)

    def stride(self, p, t, phase, trot):
        if self.clock >= TURN:
            return super().stride(p, t, phase, trot)
        # The contact phase moves back at exactly the running speed. A short
        # flight lets the two broad paws pass under the belly without folding.
        for weight, front, side in self.legs:
            u = (phase/pi + (0 if (side > 0) == front else 1)) % 2
            swing = (u - .84) % 2 / 1.32
            if .16 <= u <= .84:
                travel, lift = .5-u, 0.
            else:
                travel, lift = -.34*cos(pi*swing), sin(pi*swing)**2
            p[:, 1] += weight*trot*(self.APPROACH_STEP*travel + (.054 if front else -.054))
            p[:, 2] += weight*trot*.095*lift
            flex = weight*(1.-weight)*lift*trot
            p[:, 1] += (.095 if front else -.075)*flex
        p[:, 2] += self.settle*(.004*sin(t*3.2) + trot*(.047*cos(phase)**2 - .012))
        p[:, 0] += self.settle*trot*.014*sin(phase)

    def update(self, t):
        self.clock = t
        if t >= TURN:
            age = 15. + .41*ease(TURN, 14.84, t) if t < 14.84 else max(15.41, t)
            return super().update(age)
        # Reuse the seated pose, but separately time the stride and the little tilt.
        age = (15. + .64*ease(0., 1.55, t) + .60*ease(2.57, 3.59, t)
               + .60*ease(3.68, 7.30, t) + .13*ease(7.30, 7.73, t) + .47*ease(9.185, 9.91, t))
        super().update(age)

    def place(self, age, p, yaw):
        t = self.clock
        if t >= TURN:
            # A small play bow invites the first hesitant step. The paws stay planted.
            bow = ease(11.08, 11.46, t)*(1.-ease(11.56, 12.12, t))
            tip = ease(12.55, 13.16, t)*(1.-ease(13.45, 14.10, t))
            p[:, 2] -= .136*bow*self.settle*v8["ease"](-.26, .12, self.rest[:, 1])
            v8["rotate"](p, self.NECK, (.20*bow, .21*tip, -.09*tip), self.head)
            v8["rotate"](p, self.TAIL, (0., .65*sin(11*t)*(1.-ease(14.10, 15.41, t)), 0.), self.tail)
            return super().place(t, p, yaw)
        reach = ease(1.55, 2.20, t) * (1.-ease(2.56, 2.98, t))
        wait = ease(2.54, 3.68, t)
        follow = ease(4.16, 5.62, t)
        listen = sum(pulse(t, beat, .19, 3.75) for beat in (4., *sea.CRACK_HITS))
        gaze = (.06*follow + .047*sin(3.6*t)*wait + .085*listen) * (1.-ease(9.39, 9.86, t))
        v8["rotate"](p, self.NECK, (-.18*reach + gaze, -.13*wait + .11*listen, .22*reach-.045*follow + .66*ease(9.48, 9.99, t)), self.head)
        p[:, 1] += reach*(.083*self.settle + .05*self.head)
        # A tentative paw, a head tilt, then a breath before the shell opens.
        paw = ease(4.14, 4.54, t)*(1.-ease(5.57, 6.12, t))
        gather = ease(7.23, 7.76, t)*(1.-ease(8.92, 9.42, t))
        for weight, front, side in self.legs:
            if front and side == 1:
                p[:, 1:] += (paw*weight)[:, None] * (.125, .16)
        p[:, 1] += self.settle*(.023*paw - .088*gather)
        v8["rotate"](p, self.NECK, (-.17*paw + .14*gather, .28*paw, .17*gather-.13*paw-.331*ease(2.85, 4.57, t)*(1.-ease(6.14, 7.35, t))), self.head)
        v8["rotate"](p, self.TAIL, (0., .32*wait*sin(11*t), 0.), self.tail)
        super().place(age, p, pi/2-.09*ease(1.18, 1.61, t) + .186*ease(9.45, TURN, t))
        retreat = ease(9.25, 9.73, t)
        origin = self.actor.location.copy()
        self.actor.location = (.891+self.approach(t)+.766*retreat, -.013 + .393*retreat, .169*sin(pi*retreat))
        for _, patch, _ in self.paws:
            patch.location += self.actor.location - origin
            patch.hide_render = True


def blossom(t):
    # Keep the first pair in frame as the petal folds down in front of us.
    start = pearl(sea.BURST)
    push = ease(9.39, 10.65, t)
    lift = ease(9.4, 9.94, t)
    eye = start["eye"].lerp(Vector((.028, 3.56, 1.43)), push)
    eye.z += .33*sin(pi*lift*.63)*(1.-push)
    look = start["look"].lerp(Vector((.62, 0., .463)), lift)
    return sea.view(eye, look, 29.05 + 4.37*lift - 3.35*push, 5.2)


class Stardust:
    """Small lights at different depths give the camera parallax over an open sea."""
    def __init__(self):
        rng = np.random.default_rng(2312)
        self.lights = []
        for colour, count, warmth in [("#C0DCFF", 154, False), ("#FFCA6D", 86, True)]:
            mat = sea.emissive("Sea dust", colour, 3.4 if not warmth else 6.93)
            for i in range(count):
                point = sea.star_shape("Sea dust", 1., mat, None, inner=.248 if i%6 else .17)
                sea.no_shadow(point)
                point.visible_diffuse = False
                # Leave a clear lane between the faces and the camera.
                angle, d = rng.uniform(0., 2*pi), rng.uniform(.42, 2.74)
                x = d*cos(angle) if warmth else rng.uniform(-6.8, 6.8)
                y = min(.36, d*sin(angle)) if warmth else rng.uniform(-6.4, -.66)
                z = rng.uniform(.027, .11) if warmth else rng.uniform(.028, 2.18)
                radius = rng.uniform(.004, .011) if warmth else rng.uniform(.008, .024)
                if i%8 == 0:
                    radius *= 2.2
                self.lights.append((point, Vector((x,y,z)), radius, angle, warmth))

    def update(self, t, camera):
        for point, start, radius, phase, warm in self.lights:
            if warm:
                age = t-(3.96 + phase*.63)
                gain = ease(0., .27, age)*(1.-ease(.75, 2.86, age))
                up = age*(.083 + .21*cos(phase*7)**2)
            else:
                gain = 1.-ease(9.41, 11.11, t)
                up = .073*cos(phase + t*.53)
            r = radius*gain*(.49 + .51*cos(phase + (2.1 if warm else .96)*t))
            point.hide_render = r < .0011
            if point.hide_render:
                continue
            point.location = start + Vector((.10*sin(t*.87 + phase), 0., up))
            point.scale = (r, r, 1.47*r)
            sea.orient_to(point, camera.location - point.location)


class Greeting(v8["Greeting"]):
    """The same star answers the first touch and lights both faces at the second."""
    def update(self, t, camera):
        self.halo.scale = (1.,) * 3
        super().update(t, camera)
        if 16.17 < t < 16.95:
            spark = ease(16.17, 16.32, t)*(1.-ease(16.51, 16.92, t))
            self.glint.location = (-.05, 1.95, .47)
            direction = (camera.location - self.glint.location).normalized()
            self.glint.scale = (.74*spark**.56, 1., .87*spark**.56)
            self.strength.default_value = (10.6 + 5.2*ease(16.32, 16.51, t))*spark
            self.halo.location = self.glint.location + .25*direction
            self.opacity.default_value = .38*spark
            self.warmth.location = (-.076, 1.95, .47)
            self.warmth.data.energy = 1.86*spark
        if not 3.98 < t < 5.57:
            return
        spark = pulse(t, 3.98, .13, 1.40)*(1.-ease(4.67, 5.35, t))
        self.glint.hide_render = self.halo.hide_render = spark < .008
        point = Vector((.521, .123, .38 + .02*sin(1.5*t)))
        direction = (camera.location - point).normalized()
        self.glint.location = point
        sea.orient_to(self.glint, direction)
        self.glint.scale = (1.29*spark**.57, 1., 1.89*spark**.57)
        self.strength.default_value = 17.1*spark
        self.opacity.default_value = .55*spark
        self.halo.location = point + .18*direction
        self.halo.scale = (1.83, 1.83, 1.83)
        self.halo.rotation_quaternion = direction.to_track_quat("Z", "Y")


class Child(v8["StarChild"]):
    def __init__(self):
        super().__init__()
        self.keys = [(0.,0.,0.), (TURN-.01, 0.,0.), (TURN, 0.,.61), *WALK[1:]]
        self.dist = sea.distance_table(WALK)
        self.gleam = v8["texture"]("player-gleam.png")

    def place(self, t, vertices, yaw):
        if 16.37 <= t < 16.70:
            if t < 16.42 or t > 16.66:
                self.face.image = self.moods["opening"]
            elif t < 16.46 or t > 16.615:
                self.face.image = self.moods["drowsy"]
            else:
                self.face.image = self.gleam
        # First recognise the friend at our left, then find the way across the water.
        gaze = ease(9.94, 10.47, t)
        turn = ease(10.32, 11.30, t)
        if gaze and t < 15.80:
            head = v8["ease"](.31, .393, self.rest[:, 2]) * (self.kind <= 6)
            incline = mix(-.37*gaze, -.18, turn)*(1.-ease(14.99, 15.80, t))
            glance = -.746*gaze*(1.-turn) - .265*ease(10.44, 10.97, t)*(1.-ease(11.05, 11.56, t))
            v8["rotate"](vertices, (0., -.012, .383), (incline, .089*gaze*(1.-turn), glance), head)
            yaw += 1.345 * (int(t >= TURN)-turn)
        super().place(t, vertices, yaw)


def vista(t):
    # The stepping stones lead the eye to the village. Leave room for the title above.
    start = reunion(sea.SHOT_REVEAL)
    pull = ease(20., 21.63, t)
    rise = ease(20.38, 23.86, t)
    eye = start["eye"].lerp(Vector((-4.74, -14.93, 6.33)), pull).lerp(Vector((-4.75, -8.15, 16.95)), rise)
    look = start["look"].lerp(Vector((0., 40., 0.)), ease(20.21, 21.64, t))
    horizon = .048 + (sea.SANCTUM_ORIGIN[2]-eye.z) / max(7., (eye-Vector((0.,40.,eye.z))).length)
    pitch = mix(-1.34 / 4.62, horizon, ease(20.08, 21.26, t))
    look.z = eye.z + pitch*(Vector((eye.x, eye.y))-Vector((look.x, look.y))).length
    return sea.view(eye, look, 31. + 3.84*pull - .92*rise)


def starlight():
    # Diffuse only the highlights in scene-linear light, ahead of the display transform.
    effect = bpy.context.scene.compositor_effects.new("Starlight")
    tree = bpy.data.node_groups.new("Starlight", "CompositorNodeTree")
    tree.interface.new_socket(name="Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    capture = tree.nodes.new("CompositorNodeRLayers")
    glow = tree.nodes.new("CompositorNodeGlare")
    glow.inputs["Type"].default_value = "Fog Glow"
    glow.inputs["Threshold"].default_value = 1.24
    glow.inputs["Smoothness"].default_value = .67
    glow.inputs["Strength"].default_value = 1.17
    glow.inputs["Size"].default_value = .36
    glow.inputs["Quality"].default_value = "High"
    tree.links.new(capture.outputs["Image"], glow.inputs["Image"])
    tree.links.new(glow.outputs["Image"], tree.nodes.new("NodeGroupOutput").inputs["Image"])
    effect.node_group = tree


class Village(v8["Sanctuary"]):
    def __init__(self, kit, rng):
        super().__init__(kit, rng)
        # Give the shoreline a vertical face and leave the roots of the crystals in the rock.
        island = self.collection.objects["IslandUnderside"].data
        for point in island.vertices:
            point.co.z -= max(0., 5.11-point.co.z)*1.61
        island.update()
        for obj in self.collection.objects:
            if obj.name.startswith(("IslandShard_", "Crystal bud")):
                obj.location.z -= max(0., 5.11-obj.location.z)*1.61
                obj.scale *= 1.31
            if obj.name.startswith("Lantern") and obj.type == "LIGHT":
                obj.data.energy *= 2.2
        self.landing(kit)

    def landing(self, kit):
        # A twin lantern landing anchors the last stone to the island's rim.
        x, y, z = .26, v8["DOCK"] + 1.04, sea.SANCTUM_ORIGIN[2]
        for name, bottom, top, r, h, color, power in [
            ("Landing", .78, 1.22, -.31, .44, "#5A497B", .48),
            ("Brass edge", 1.22, 1.24, -.069, .049, "#FFBE70", 2.45),
            ("Threshold", 1.24, 1.16, .001, .09, "#9B90B6", .51),
        ]:
            mat = sea.principled(name, color, roughness=.38, emission=color, strength=power)
            data = bmesh.new()
            bmesh.ops.create_cone(data, cap_ends=True, segments=12, radius1=bottom, radius2=top, depth=h)
            deck = sea.from_bmesh(name, data, mat, smooth_faces=False, collection=self.collection)
            deck.location = (x, y, z+r)
        for side in (-1, 1):
            spot = (x+.88*side, y-.41, z+.045)
            kit.place("streetlight", *spot, side*pi*.5, 1.04*kit.manifest["streetlight"]["scale"], self.collection)
            lamp = bpy.data.lights.new("Pier lantern", "POINT")
            lamp.color = sea.linear("#FFBC7B")
            lamp.energy, lamp.shadow_soft_size = 51., .45
            bob = sea.link(bpy.data.objects.new("Pier lantern", lamp), self.collection)
            bob.location = Vector(spot) + Vector((0., 0., 1.31))


class Road(v8["Walkway"]):
    def __init__(self):
        super().__init__()
        self.lights = []
        for _, mark in self.stones:
            mark.active_material = mark.active_material.copy()
            self.lights.append(mark.active_material.node_tree.nodes["Emission"].inputs["Strength"])

    def update(self, t):
        super().update(t)
        for i, light in enumerate(self.lights):
            light.default_value = 2.1 + 10*pulse(t, 17.04+.126*i, .19, 2.85)


def horizon():
    # Reveal open sky beneath the island before a finite mirror could cut across it.
    sea.build_mirror_sea()
    tree = bpy.data.materials["MirrorSea"].node_tree
    water = tree.nodes
    water["Principled BSDF"].inputs["Roughness"].default_value = .017
    water["Bump"].inputs["Strength"].default_value = .05
    dissolve = water.new("ShaderNodeMixShader")
    tree.links.new(water["Principled BSDF"].outputs[0], dissolve.inputs[1])
    tree.links.new(water.new("ShaderNodeBsdfTransparent").outputs[0], dissolve.inputs[2])
    tree.links.new(dissolve.outputs[0], water["Material Output"].inputs["Surface"])

    def update(t):
        dissolve.inputs[0].default_value = ease(19.25, 21.08, t)
        waterline = bpy.data.objects["MirrorSea"]
        waterline.location.z = -.38*ease(19.3, 20.96, t)
        waterline.hide_render = t >= 21.08
    return update


def join_path(camera, child, demi, greeting, path, island, lamps):
    group = sea.pivot("Causeway", None)
    for cast in (demi, child):
        cast.actor.parent = group
        for _, patch, _ in cast.paws:
            patch.parent = group
    for stone, _ in path.stones:
        stone.parent = group
    for obj in island.collection.objects:
        obj.visible_glossy = False
        if obj.parent is None:
            obj.parent = group
    for obj in (camera, greeting.glint, greeting.halo, greeting.warmth):
        obj.parent = group
    portrait = sea.pivot("Portrait", None)
    for lamp, _, _ in lamps.sources:
        lamp.parent = portrait

    def update(t):
        group.rotation_euler.z = -1.345 if t >= TURN else 0.
        group.location = -(ALIGN.transposed() @ OFFSET) if t >= TURN else Vector()
        k = ease(10.34, 12.2, t)
        portrait.rotation_euler.z = -1.345*k
        portrait.location = -(ALIGN.transposed() @ OFFSET)*k
    return update


def stage(rng):
    starlight()
    bpy.context.scene.cycles.volume_biased = True
    sky, lamps = Dusk(), Light()
    water = horizon()
    sea.build_horizon(rng)
    stars, mist, path = v8["Reflections"](rng), sea.Mist(), Road()
    mist.box.location.z -= .05
    island = Village(sea.Kit(), rng)
    egg, dawn = Pearl(), v8["Dawn"](rng)
    child, demi, greeting = Child(), Companion(), Greeting()
    waves = Tide(list(demi.landings()))
    shots = [(sea.BURST, pearl), (TURN, blossom), (sea.SHOT_REVEAL, reunion), (sea.DURATION + 1., vista)]
    camera, move = sea.build_camera(shots)
    dust = Stardust()
    align = join_path(camera, child, demi, greeting, path, island, lamps)
    return [align, water, sky.update, lamps.update, stars.update, mist.update, path.update, island.update,
            egg.update, dawn.update, waves.update, child.update, demi.update, move,
            lambda t: dust.update(t, camera), lambda t: greeting.update(t, camera)]


if __name__ == "__main__":
    sea.main(stage=stage)
