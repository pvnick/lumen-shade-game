# Procedural keyframed actions for Foto (30 fps). Each action keys every bone so clips never leak poses.
import bpy, math
import foto_model as F

def _tail_elev():
    pts = [(-0.20, 0.47)] + [F.tail_curve((i + 1) / 8) for i in range(8)]
    return [math.atan2(pts[i + 1][1] - pts[i][1], -(pts[i + 1][0] - pts[i][0])) for i in range(8)]
TAIL_ELEV = _tail_elev()   # rest elevation of each tail bone (radians above horizontal, pointing backward)

def tail_flat(p, yaw_each, drop=0.12, yaw0=0.0):
    """lay the tail along the ground, curling sideways by yaw_each per bone"""
    for i in range(8):
        rel = TAIL_ELEV[i] - (TAIL_ELEV[i - 1] if i else 0.0)
        p.r(f'tail_{i+1:02d}', -rel - (drop if i == 0 else 0.0), 0, yaw0 if i == 0 else yaw_each)
TAU = 2 * math.pi
FPS = 30
SIDES = (('L', 1), ('R', -1))

def sm(x): x = max(0.0, min(1.0, x)); return x * x * (3 - 2 * x)
def pos(x): return max(0.0, x)
def bump(t, a, b):  # smooth 0->1->0 between a and b
    if t <= a or t >= b: return 0.0
    u = (t - a) / (b - a); return math.sin(math.pi * u) ** 2

class Pose(dict):
    def r(self, b, x=0, y=0, z=0):
        e = self.setdefault(b, {}); r = e.setdefault('r', [0, 0, 0]); r[0] += x; r[1] += y; r[2] += z; return self
    def l(self, b, x=0, y=0, z=0):
        e = self.setdefault(b, {}); r = e.setdefault('l', [0, 0, 0]); r[0] += x; r[1] += y; r[2] += z; return self
    def s(self, b, x=1, y=1, z=1):
        e = self.setdefault(b, {}); r = e.setdefault('s', [1, 1, 1]); r[0] *= x; r[1] *= y; r[2] *= z; return self

def lerp_pose(a, b, t):
    out = Pose()
    for bn in set(a) | set(b):
        ea, eb = a.get(bn, {}), b.get(bn, {})
        for ch, dflt in (('r', [0, 0, 0]), ('l', [0, 0, 0]), ('s', [1, 1, 1])):
            va, vb = ea.get(ch, dflt), eb.get(ch, dflt)
            if ch in ea or ch in eb:
                out.setdefault(bn, {})[ch] = [va[i] + (vb[i] - va[i]) * t for i in range(3)]
    return out

def keyed(keys, f):
    """keys: [(frame, Pose)] -> eased interpolation"""
    if f <= keys[0][0]: return keys[0][1]
    for (fa, pa), (fb, pb) in zip(keys, keys[1:]):
        if f <= fb: return lerp_pose(pa, pb, sm((f - fa) / (fb - fa)))
    return keys[-1][1]

def add(p, q, w=1.0):
    for bn, e in q.items():
        for ch, v in e.items():
            if ch == 'r': p.r(bn, *(x * w for x in v))
            elif ch == 'l': p.l(bn, *(x * w for x in v))
            elif ch == 's': p.s(bn, *(1 + (x - 1) * w for x in v))
    return p

# ---------------------------------------------------------------- gait building blocks
def front_leg(p, sx, psi, amp, lift, base=0.0):
    sw = math.sin(psi); up = pos(math.cos(psi))
    p.r(f'scapula_{sx}', -0.18 * amp * sw)
    p.r(f'upperarm_{sx}', base - amp * sw)
    p.r(f'forearm_{sx}', lift * up ** 1.3 + 0.12 * pos(-sw))
    p.r(f'hand_{sx}', 0.9 * lift * up ** 1.2 - 0.25 * pos(-sw) * amp)

def hind_leg(p, sx, psi, amp, lift, base=0.0):
    sw = math.sin(psi); up = pos(math.cos(psi))
    p.r(f'thigh_{sx}', base - amp * sw)
    p.r(f'shin_{sx}', lift * up ** 1.3 - 0.15 * pos(-sw) * amp)
    p.r(f'foot_{sx}', -0.8 * lift * up ** 1.3 + 0.25 * pos(-sw) * amp)
    p.r(f'toe_{sx}', 0.6 * lift * up)

def tail_wave(p, t, lift0, amp_x, amp_z, freq=1.0, lag=0.55, curl=0.0):
    for i in range(8):
        b = f'tail_{i+1:02d}'
        p.r(b, (lift0 if i == 0 else curl) + amp_x * math.sin(TAU * freq * t - i * lag), 0, amp_z * math.sin(TAU * freq * t - i * lag - 0.8) * (0.5 + i * 0.12))

def ears(p, back, flutter=0.0, t=0.0, freq=2.0):
    for sx, s in SIDES:
        p.r(f'ear_1_{sx}', back + flutter * math.sin(TAU * freq * t + s))
        p.r(f'ear_2_{sx}', back * 0.3 + flutter * 1.3 * math.sin(TAU * freq * t - 0.7 + s))
        p.r(f'ear_3_{sx}', back * 0.2 + flutter * 1.6 * math.sin(TAU * freq * t - 1.4 + s))

def eyes(p, open_=1.0):
    for sx, s in SIDES: p.s(f'eye_{sx}', 1, 1, max(0.06, open_))

# ---------------------------------------------------------------- actions (t in [0,1])
def idle(t):
    p = Pose(); br = math.sin(TAU * 2 * t)
    p.l('body', 0, 0.004 * br, 0)
    p.r('spine', 0.02 * br); p.r('chest', -0.03 * br); p.r('neck', -0.03 * br)
    look = math.sin(TAU * t) * 0.22 + 0.1 * bump(t, 0.55, 0.85)
    p.r('neck', 0.04 * math.sin(TAU * t + 1), look * 0.4, 0); p.r('head', -0.06 * math.sin(TAU * 2 * t), look * 0.6, 0.08 * math.sin(TAU * t))
    ears(p, 0.05 * math.sin(TAU * 2 * t), 0.03, t, 2)
    tw = bump(t, 0.62, 0.70); p.r('ear_1_L', -0.45 * tw, 0, 0.2 * tw); p.r('ear_2_L', 0.25 * tw)
    tw2 = bump(t, 0.22, 0.27); p.r('ear_1_R', -0.25 * tw2); p.r('ear_3_R', 0.3 * tw2)
    tail_wave(p, t, 0.03, 0.06, 0.20, freq=2, lag=0.5)
    blink = max(bump(t, 0.36, 0.40), bump(t, 0.88, 0.92))
    eyes(p, 1 - 0.95 * blink)
    for sx, s in SIDES: p.r(f'upperarm_{sx}', 0.01 * br); p.r(f'thigh_{sx}', -0.01 * br)
    return p

def gait(t, kind):
    p = Pose()
    if kind == 'walk':
        ph = {'thigh_L': 0.0, 'upperarm_L': 0.25, 'thigh_R': 0.5, 'upperarm_R': 0.75}
        amp, lift, flex, bobA, ear_b, tl = 0.38, 0.75, 0.03, 0.008, -0.05, 0.0
    elif kind == 'run':
        ph = {'upperarm_L': 0.0, 'upperarm_R': 0.10, 'thigh_L': 0.52, 'thigh_R': 0.62}
        amp, lift, flex, bobA, ear_b, tl = 0.62, 1.15, 0.13, 0.03, -0.75, -0.32
    else:  # sprint: rotary gallop, deep spine flex
        ph = {'upperarm_L': 0.0, 'upperarm_R': 0.12, 'thigh_R': 0.50, 'thigh_L': 0.60}
        amp, lift, flex, bobA, ear_b, tl = 0.85, 1.35, 0.24, 0.045, -1.05, -0.48
    for sx, s in SIDES:
        front_leg(p, sx, TAU * (t - ph[f'upperarm_{sx}']), amp, lift)
        hind_leg(p, sx, TAU * (t - ph[f'thigh_{sx}']), amp * 1.05, lift)
    if kind == 'walk':
        bob = math.cos(TAU * 2 * t)
        p.l('body', 0, bobA * bob, 0); p.r('body', 0, 0.04 * math.sin(TAU * t), 0.03 * math.sin(TAU * t))
        p.r('neck', 0.05 + 0.03 * bob); p.r('head', -0.05 - 0.03 * bob, -0.05 * math.sin(TAU * t))
        tail_wave(p, t, 0.0, 0.04, 0.22, freq=1, lag=0.45)
        ears(p, ear_b, 0.04, t, 2)
    else:
        c = math.sin(TAU * t)                      # spine: extended when legs spread, gathered when under
        p.l('body', 0, bobA * (0.5 + 0.5 * math.cos(TAU * 2 * t + 0.6)) - bobA * 0.3, 0)
        p.r('body', 0.06 * math.sin(TAU * t + 0.8))
        p.r('spine', flex * c); p.r('chest', flex * 0.6 * c); p.r('pelvis', flex * 0.9 * c)
        p.r('neck', 0.35 + 0.08 * math.cos(TAU * 2 * t)); p.r('head', -0.42 - 0.06 * math.sin(TAU * t + 0.8) - 0.06 * math.cos(TAU * 2 * t))
        tail_wave(p, t, tl, 0.12, 0.06, freq=1, lag=0.6, curl=-0.05)
        ears(p, ear_b, 0.07, t, 2)
    eyes(p, 1)
    return p

FALL = Pose()
def fall_base():
    p = Pose(); p.r('body', 0.12); p.r('neck', 0.15); p.r('head', -0.25)
    for sx, s in SIDES:
        p.r(f'upperarm_{sx}', -0.55); p.r(f'forearm_{sx}', 0.35); p.r(f'hand_{sx}', 0.3)
        p.r(f'thigh_{sx}', -0.35); p.r(f'shin_{sx}', 0.35); p.r(f'foot_{sx}', -0.3)
    for i in range(8): p.r(f'tail_{i+1:02d}', 0.25 if i == 0 else 0.06)
    ears(p, 0.35)
    return p

def fall(t):
    p = fall_base()
    ears(p, 0, 0.09, t, 3); tail_wave(p, t, 0, 0.1, 0.08, freq=2, lag=0.6)
    for sx, s in SIDES:
        p.r(f'upperarm_{sx}', 0.12 * math.sin(TAU * 2 * t + s)); p.r(f'thigh_{sx}', 0.1 * math.sin(TAU * 2 * t + s + 1))
    p.r('spine', 0.03 * math.sin(TAU * 2 * t)); eyes(p, 1)
    return p

def jump_keys():
    crouch = Pose(); crouch.l('body', 0, -0.05, 0); crouch.r('body', 0.05); crouch.r('neck', 0.1); ears(crouch, -0.2)
    for sx, s in SIDES:
        crouch.r(f'upperarm_{sx}', -0.25); crouch.r(f'forearm_{sx}', 0.55); crouch.r(f'hand_{sx}', -0.3)
        crouch.r(f'thigh_{sx}', -0.45); crouch.r(f'shin_{sx}', 0.55); crouch.r(f'foot_{sx}', -0.25)
    launch = Pose(); launch.l('body', 0, 0.06, 0); launch.r('body', -0.38); launch.r('spine', -0.12); launch.r('pelvis', 0.15)
    launch.r('neck', -0.1); launch.r('head', 0.15); ears(launch, -0.95)
    for sx, s in SIDES:
        launch.r(f'upperarm_{sx}', -0.8); launch.r(f'forearm_{sx}', 0.55); launch.r(f'hand_{sx}', 0.45)
        launch.r(f'thigh_{sx}', 0.75); launch.r(f'shin_{sx}', -0.35); launch.r(f'foot_{sx}', 0.55); launch.r(f'toe_{sx}', 0.4)
    for i in range(8): launch.r(f'tail_{i+1:02d}', -0.45 if i == 0 else -0.03)
    tuck = Pose(); tuck.l('body', 0, 0.05, 0); tuck.r('body', -0.08); tuck.r('spine', 0.15); tuck.r('chest', 0.1); tuck.r('pelvis', -0.12)
    tuck.r('neck', 0.15); tuck.r('head', -0.15); ears(tuck, -0.3)
    for sx, s in SIDES:
        tuck.r(f'upperarm_{sx}', -0.75); tuck.r(f'forearm_{sx}', 1.6); tuck.r(f'hand_{sx}', 1.1)
        tuck.r(f'thigh_{sx}', -0.95); tuck.r(f'shin_{sx}', 1.25); tuck.r(f'foot_{sx}', -1.0); tuck.r(f'toe_{sx}', 0.5)
    for i in range(8): tuck.r(f'tail_{i+1:02d}', 0.35 if i == 0 else 0.12)
    return [(0, crouch), (3, launch), (10, tuck), (18, fall_base())]

def jump(f):
    p = Pose(); add(p, keyed(jump_keys(), f)); eyes(p, 1); return p

def climb(t):
    p = Pose()
    p.r('body', -1.3); p.l('body', 0, -0.02 + 0.012 * math.cos(TAU * 2 * t), 0.13)
    p.r('neck', 0.25); p.r('head', 0.65); ears(p, -0.85, 0.04, t, 2)
    p.r('spine', 0, 0, 0); p.r('chest', 0, 0.08 * math.sin(TAU * t)); p.r('pelvis', 0, -0.08 * math.sin(TAU * t))
    for sx, s in SIDES:
        a = TAU * (t + (0 if sx == 'L' else 0.5)); b = TAU * (t + (0.5 if sx == 'L' else 0))
        sw, up = math.sin(a), pos(math.cos(a))
        p.r(f'upperarm_{sx}', -0.75 - 0.5 * sw); p.r(f'forearm_{sx}', 0.35 + 0.9 * up); p.r(f'hand_{sx}', 0.2 + 0.6 * up)
        sw2, up2 = math.sin(b), pos(math.cos(b))
        p.r(f'thigh_{sx}', -1.55 - 0.35 * sw2); p.r(f'shin_{sx}', 1.1 + 0.6 * up2); p.r(f'foot_{sx}', -0.9 - 0.4 * up2); p.r(f'toe_{sx}', 0.5)
    for i in range(8): p.r(f'tail_{i+1:02d}', (-0.6 if i == 0 else -0.08), 0, 0.12 * math.sin(TAU * t - i * 0.5))
    eyes(p, 1)
    return p

def rest_pose():
    p = Pose(); p.l('body', 0, -0.30, 0.02); p.r('body', 0.04, -0.15, 0)
    p.r('spine', 0, 0, 0.3); p.r('chest', 0.05, 0, 0.3); p.r('pelvis', 0.05, 0, 0.35)
    p.r('neck', 1.15, 0.0, 0.45); p.r('head', 0.35, 0.35, -0.25)
    for sx, s in SIDES:
        p.r(f'scapula_{sx}', -0.1); p.r(f'upperarm_{sx}', -1.25); p.r(f'forearm_{sx}', -0.1 if s > 0 else 0.1); p.r(f'hand_{sx}', 0.6)
        p.r(f'thigh_{sx}', -1.35); p.r(f'shin_{sx}', 2.1); p.r(f'foot_{sx}', -1.2); p.r(f'toe_{sx}', 0.6)
    tail_flat(p, 0.36, drop=0.25, yaw0=0.45)
    ears(p, -1.35)
    return p

def rest(t):
    p = rest_pose(); br = math.sin(TAU * 2 * t)
    p.l('body', 0, 0.006 * br, 0); p.r('spine', 0.015 * br); p.r('chest', 0.02 * br)
    p.r('tail_08', 0.0, 0, 0.12 * math.sin(TAU * t)); p.r('tail_07', 0, 0, 0.06 * math.sin(TAU * t - 0.4))
    tw = bump(t, 0.7, 0.76); p.r('ear_1_R', 0.35 * tw)
    eyes(p, 0.06)
    return p

def death_keys():
    neutral = Pose()
    flinch = Pose(); flinch.l('body', 0, 0.03, 0); flinch.r('body', -0.18); flinch.r('neck', -0.35); flinch.r('head', 0.15, 0, 0.15)
    ears(flinch, -1.1); eyes(flinch, 1.2)
    for i in range(8): flinch.r(f'tail_{i+1:02d}', 0.35 if i == 0 else 0.05)
    for sx, s in SIDES: flinch.r(f'upperarm_{sx}', -0.2); flinch.r(f'thigh_{sx}', 0.15)
    sag = Pose(); sag.l('body', 0, -0.12, 0); sag.r('body', 0.1, 0, 0.35); sag.r('neck', 0.5); sag.r('head', 0.3); ears(sag, -1.1); eyes(sag, 0.5)
    for sx, s in SIDES: sag.r(f'upperarm_{sx}', 0.1); sag.r(f'forearm_{sx}', 0.6); sag.r(f'thigh_{sx}', -0.3); sag.r(f'shin_{sx}', 0.7)
    for i in range(8): sag.r(f'tail_{i+1:02d}', -0.6 if i == 0 else -0.05)
    down = Pose(); down.l('body', 0, -0.33, 0); down.r('body', 0.05, 0, 1.4)
    down.r('spine', 0, 0, 0.1); down.r('neck', 0.45, 0, 0.35); down.r('head', 0.25, 0, 0.5); ears(down, -1.3); eyes(down, 0.1)
    for sx, s in SIDES:
        down.r(f'upperarm_{sx}', -0.35 + 0.15 * s, 0, 0); down.r(f'forearm_{sx}', 0.45); down.r(f'hand_{sx}', 0.4)
        down.r(f'thigh_{sx}', -0.45 + 0.12 * s); down.r(f'shin_{sx}', 0.6); down.r(f'foot_{sx}', -0.2)
    tail_flat(down, 0.12, drop=0.1, yaw0=0.5)
    settle = lerp_pose(down, Pose(), 0); settle = add(Pose(), down); settle.l('body', 0, -0.012, 0); eyes(settle, 0.6)  # eyes fully shut
    return [(0, neutral), (7, flinch), (18, sag), (30, down), (44, settle)]

def death(f):
    return keyed(death_keys(), f)

ACTIONS = [  # name, frames, fn(frame)->Pose, loop
    ('idle', 120, lambda f: idle(f / 120), True),
    ('walk', 30, lambda f: gait(f / 30, 'walk'), True),
    ('run', 16, lambda f: gait(f / 16, 'run'), True),
    ('sprint', 12, lambda f: gait(f / 12, 'sprint'), True),
    ('jump', 18, jump, False),
    ('fall', 30, lambda f: fall(f / 30), True),
    ('climb', 20, lambda f: climb(f / 20), True),
    ('rest', 120, lambda f: rest(f / 120), True),
    ('death', 44, death, False),
]

def bake_actions(rig):
    bones = [pb.name for pb in rig.pose.bones]
    rig.animation_data_create()
    made = []
    for name, N, fn, loop in ACTIONS:
        act = bpy.data.actions.new(name); act.use_fake_user = True
        poses = [fn(f) for f in range(N + 1)]
        for bn in bones:
            for ch, path, dflt in (('r', 'rotation_euler', (0, 0, 0)), ('l', 'location', (0, 0, 0)), ('s', 'scale', (1, 1, 1))):
                if ch != 'r' and not any(ch in p.get(bn, {}) for p in poses):
                    if not (bn == 'body' and ch == 'l') and not (bn.startswith('eye') and ch == 's'): continue
                for i in range(3):
                    fc = act.fcurves.new(f'pose.bones["{bn}"].{path}', index=i, action_group=bn)
                    vals = [p.get(bn, {}).get(ch, dflt)[i] for p in poses]
                    fc.keyframe_points.add(N + 1)
                    co = []
                    for f, v in enumerate(vals): co += [f, v]
                    fc.keyframe_points.foreach_set('co', co)
                    for kp in fc.keyframe_points: kp.interpolation = 'LINEAR'
                    fc.update()
        act.use_frame_range = True; act.frame_start = 0; act.frame_end = N; act.use_cyclic = loop
        tr = rig.animation_data.nla_tracks.new(); tr.name = name
        tr.strips.new(name, 0, act); tr.mute = True
        made.append((name, N / FPS, loop))
    rig.animation_data.action = None
    return made
