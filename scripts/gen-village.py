# Generates levels/village/level.json + heights.json for the M1 greybox.
# The opening meadow (z < 66: Dawn Shrine, brook, log, Courtyard Lamp, Trial I + Pasture Gate) is taken from
# levels/first-light/level.json at generation time, so the village never forks Level 1's file.
# Run: python3 scripts/gen-village.py
import math
import json, copy, os
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
L1 = json.load(open(os.path.join(root, 'levels/first-light/level.json')))
H1 = json.load(open(os.path.join(root, 'levels/first-light/heights.json')))
MEADOW_Z = 66
v = copy.deepcopy(L1)
v.update({'id': 'village', 'name': 'The Hushed Village', 'sub': 'A passage through the half-swallowed village',
          'goalName': 'Canopy Crown', 'intro': 'Find a safe way through the hushed village to the great tree.',
          'outro': 'Foto reached the Canopy Crown, the village survivors gathered safely at the Sunpool below.', 'origin': [41000, 0]})
# terrain: Level 1's rows up to the meadow edge, then held flat north to z 350
t = v['terrain']; nX = t['nX']; z0 = t['origin'][1]; res = t['res']
nZ = int((350 - z0) / res) + 1
cut = int((MEADOW_Z + 4 - z0) / res)
rows = [list(H1['rows'][i]) for i in range(cut + 1)]
while len(rows) < nZ: rows.append(list(rows[cut]))
t.update({'size': [t['size'][0], (nZ - 1) * res], 'nZ': nZ, 'mesh': False})
heights = {'unit': H1['unit'], 'nX': nX, 'nZ': nZ, 'rows': rows}
poly = [p for p in L1['bounds']['walkable'] if p[1] <= 56]
east = [p for p in poly if p[0] > 0]; west = [p for p in poly if p[0] < 0]
v['bounds'] = {'walkable': east + [[12, 66], [30, 66], [30, 356], [-30, 356], [-30, 66], [-12, 66]] + west[::-1], 'lips': L1['bounds']['lips']}
v['bounds']['walkable'] = [[-12, 0]] + [p for p in v['bounds']['walkable'] if p != [-12, 0]]
# P6 Canopy Climb (staged ascent, greybox): eight solid root terraces spiral once around the great trunk at (0, 343),
# each 1.2 m above the last (one hop; Foto's jump clears ~1.8 m). The last terrace is the Canopy Crown, the level goal
# (9.6 m up). No lamp on the climb (the 8-light cap): the crown's ring is the next light after the Root Lamp. The trunk's
# shadow and Act 7's eclipse make the dark stretches; the terraces' tops are where the sun lands.
import math as _m
P6_C = (0, 343)
P6_W = 4.6
P6_STEPS = [(round(P6_C[0] + 6 * _m.sin(-_m.pi / 4 * i), 2), round(P6_C[1] - 6 * _m.cos(_m.pi / 4 * i), 2), round(1.2 * (i + 1), 2)) for i in range(8)]
P6_CROWN = P6_STEPS[-1]
P6_TRUNK_H = 9.0  # the trunk stays below the crown deck (9.6) so it can never shade the crown's lamp ring
P6_POOL = (16.0, 332.5)  # r23: moved 6 m east off the trunk's sun shadow (0 shaded ring samples); the sunpool east of the trunk's foot (a rest point, not a lamp); the Canopy Gate is in view from it
P6B = (1.5, 352.5, 13.0, 9.0)  # great bough: centre x, z, height y, size (its shade falls south of it)
P6_GATE = (7.25, 340.9, P6_STEPS[6][2])  # gate line between terrace 7 and the crown: lx, lz, deck height
# lamps: Courtyard (meadow) + the village's lit lamps (rest/rekindle points). The Hush Lamp is NOT a lamp (dressing only).
v['lamps'] = [l for l in L1['lamps'] if l['z'] < MEADOW_Z] + [
  {'x': 0, 'z': 96, 'kind': 'post', 'name': 'Mill Lamp'},
  {'x': 0, 'z': 130, 'kind': 'post', 'name': 'Market Lamp'},
  {'x': 0, 'z': 170, 'kind': 'post', 'name': 'Square Lamp'},
  {'x': 0, 'z': 205, 'kind': 'post', 'name': 'Row Lamp'},
  {'x': 0, 'z': 268, 'kind': 'post', 'name': 'Root Lamp'},
  {'x': P6_CROWN[0], 'z': P6_CROWN[1], 'up': P6_CROWN[2], 'kind': 'shrine', 'name': 'Canopy Crown', 'goal': True}]
v['restPoints'] = [{'name': 'Sunpool of the Great Tree', 'x': P6_POOL[0], 'z': P6_POOL[1], 'r': 1.8}]
v['skyTemple'] = {'x': 5, 'z': 573, 'y': 150, 'size': 34, 'alpha': 0.6, 'color': [0.98, 0.97, 0.93]}  # visual only: pale temple glimpsed high beyond the crown
v['goal'] = {'x': P6_CROWN[0], 'z': P6_CROWN[1], 'up': P6_CROWN[2], 'r': 2.0}
v['colBoxes'] = [b for b in L1['colBoxes'] if b['z'] < MEADOW_Z]
# greybox buildings: solid ground-snapped boxes (thatched cottages, greenhouse, market stalls, bell tower, mill, tree trunk)
B = lambda i, x, z, w, h, d, s='stone': {'id': i, 'x': x, 'z': z, 'w': w, 'h': h, 'd': d, 'yaw': 0, 'occlude': True, 'surface': s}
v['groundBoxes'] = [
  B('mill', -20, 92, 6, 9, 6), B('cottageA', -14, 104, 8, 5, 7), B('cottageB', -14, 120, 8, 5, 7),
  B('greenhouse', 18, 110, 10, 4, 12, 'glass'), B('stallW', -10, 150, 5, 3, 4), B('stallE', 10, 150, 5, 3, 4),
  B('bellTower', 14, 200, 5, 18, 5),
  # Weaver's Row: a 6 m lane between the tall east row-houses and the low west orchard wall. The east row shades the
  # lane while the sun is in the east; Foto waits at the Row Lamp for the sun to swing over (rushing it goes dark).
  B('rowHousesE', 16.5, 238, 27, 14, 48), B('orchardWallW', -16.5, 238, 27, 3.2, 48),
  B('greatTreeTrunk', P6_C[0], P6_C[1], 5, P6_TRUNK_H, 5, 'grass')] + [B('rootTerrace%d' % (i + 1), x, z, P6_W, up, P6_W, 'grass') for i, (x, z, up) in enumerate(P6_STEPS)]
# P2: the greenhouse is glass: it passes sun (no occlusion), so its mirror catches the light behind the panes
for g in v['groundBoxes']:
  if g['id'] == 'greenhouse': g['occlude'] = False
v['walls'] = []
v['art'] = dict(L1['art']); v['art']['walls'] = {}
v['zones'] = []
v['interactables'] = []
pg = next(m for m in L1['movers'] if m['id'] == 'pastureGate')
DZ = 217.5
P5C = (285, 296)  # cloud z (their ground shade falls north of them; see findings)
P5S = ((-10, 296), (10, 296))  # orchard seals
root_gate = copy.deepcopy(pg); root_gate['id'] = 'rootDoor'; root_gate['motion']['trigger'] = {'allSw': [1, 10], 'on': 1, 'rest': 0}
for k in root_gate['motion']['keys']: k['p'][2] += DZ
# drifting cloud shade (the same cloud movers Level 1 uses, which the solver models). The sun stands low in the north,
# so a cloud's shadow lands ~32 m south of it: one shades the market lane (z~145), one
# over the square between the Square Lamp and the Row Lamp. Cross in the gaps; the lamps are the shelters.
CL = lambda i, x0, x1, y, z, per, ph, r: {'id': i, 'audioKind': 'cloud', 'telegraph': {'lead': 2.75},
  'motion': {'type': 'path', 'points': [[x0, y, z], [x1, y, z]], 'period': per, 'phase': ph, 'mode': 'pingpong', 'ease': 'smooth'},
  'target': {'kind': 'cloud', 'r': r, 'sy': 0.32, 't': 0.08, 'puffs': 5}}
# P1 Mill-blade cadence: two mill sails sweep shade bands across the mill crossing (z 68..92) in a 7 s rhythm,
# half a beat apart; Foto times his dash from the gate to the Mill Lamp between the bands.
# Band B escalates: a one-way sweep the other way (north to south, z 94 -> 86, then the next blade comes round) on a
# quicker 5 s beat, so Foto threads the gap between oncoming shadows instead of chasing a retreating one.
# Twist: the laundry-line sun pocket (z 76-82) between the two sails' sweeps is never crossed by a band, so the dash
# becomes two shorter dashes with a breather under the washing lines.
SAIL = lambda i, z0, z1, ph, per=7, mode='pingpong': {'id': i, 'audioKind': 'cloud', 'telegraph': {'lead': 1.2},
  'motion': {'type': 'path', 'points': [[0, 6.5, z0], [0, 6.5, z1]], 'period': per, 'phase': ph, 'mode': mode, 'ease': 'smooth'},
  'target': {'kind': 'wall', 'size': [9, 0.4, 3.2], 'occlude': True, 'color': 0xC9B48A}}
# P3 Market awnings on one coupled pulley (switch 2): pulling the rope furls the south awning and unfurls the north one.
# Cleats at the Market Lamp (south) and at the fountain pocket (mid) both work the same rope, so Foto pulls once to
# get in, crosses to the sunlit pocket, and pulls again to swap the shade behind him.
AWN = lambda i, z, closed, opened, trig: {'id': i, 'motion': {'type': 'keys', 'period': 1, 'unit': 'f', 'mode': 'clamp',
  'trigger': trig, 'keys': [{'at': 0, 'p': [closed, 3.4, z]}, {'at': 1, 'p': [opened, 3.4, z]}]},
  'target': {'kind': 'wall', 'size': [6.5, 0.3, 13], 'occlude': True, 'color': 0xB8574A}}
# P5 Cloud-Gap Orchard (north of the Root Door, z 282-306, under Act 5's figure-8 Anti-Sun, period 28). No lamp out here
# (the 8-light cap): the Root Lamp behind and the Root Door shrine ahead are the only rings.
# Compact on purpose (Neon: no lamp out here, so the trip must fit one sunlit half-turn): Root Lamp -> seals -> gate ->
# goal ring is ~75 m. Teach: one cloud lane (C1) drifts across the orchard path on a 14 s beat; wait at the Root Door for its shade to pass
# and cross in the sunlit gap. Twist: a counter-drifting lane (C2, half a beat behind C1) sweeps over the two orchard seals
# at the sides; each seal only takes in sunlight, so Foto threads the gaps sideways and back, and the Anti-Sun's
# magenta surge each 28 s turn punishes lingering. Both seals open the Orchard Gate (z 306) to the great tree.
# Cloud periods (14 s) divide the act period (28 s).
ORCHARD_CLOUDS = [CL('orchardCloudC1', -22, 22, 9, P5C[0], 14, 0.0, 4), CL('orchardCloudC2', 22, -22, 9, P5C[1], 14, 0.5, 4)]
v['movers'] = [pg, root_gate, SAIL('millSailA', 64, 73, 0.0), SAIL('millSailB', 94, 86, 0.5, 5, 'loop'),
  AWN('awningSouth', 142, 0, -7.5, {'sw': 2, 'on': 1, 'rest': 0}), AWN('awningNorth', 158, -7.5, 0, {'sw': 2, 'on': 1, 'rest': 0}),
  CL('squareCloud', 16, -16, 30, 172, 26, 0.3, 10)] + ORCHARD_CLOUDS
mkg = copy.deepcopy(pg); mkg['id'] = 'marketGate'; mkg['motion']['trigger'] = {'sw': 3, 'on': 1, 'rest': 0}
for k in mkg['motion']['keys']: k['p'][2] = 166
v['movers'].append(mkg)
ghg = copy.deepcopy(pg); ghg['id'] = 'greenhouseGate'; ghg['motion']['trigger'] = {'sw': 4, 'on': 1, 'rest': 0}
for k in ghg['motion']['keys']: k['p'][2] = 124
v['movers'].append(ghg)
org = copy.deepcopy(pg); org['id'] = 'orchardGate'; org['motion']['trigger'] = {'allSw': [5, 6], 'on': 1, 'rest': 0}
for k in org['motion']['keys']: k['p'][2] = 306
v['movers'].append(org)
# P6 the great bough: a leaf slab over the upper spiral (terraces 5-7) that keeps it in deep shade until both bough
# seals are charged; then it swings aside and the upper climb is sunlit.
P6_BOUGH = (P6B[0], P6B[1], P6B[2])
_t7y = 1.6 + P6_STEPS[6][2]  # terrace 7 deck (terrain ~1.6 m at the tree)
v['movers'].append({'id': 'canopyGate', 'motion': {'type': 'keys', 'period': 1, 'unit': 'f', 'mode': 'clamp',
  'trigger': {'allSw': [7, 8], 'on': 1, 'rest': 0}, 'keys': [{'at': 0, 'p': [P6_GATE[0], _t7y + 1.3, P6_GATE[1]]}, {'at': 1, 'p': [P6_GATE[0], -40, P6_GATE[1]]}]},
  'target': {'kind': 'wall', 'size': [11.0, 2.6, 0.5], 'occlude': False, 'color': 0x5E8A4A}})
v['movers'].append({'id': 'greatBough', 'motion': {'type': 'keys', 'period': 1, 'unit': 'f', 'mode': 'clamp',
  'trigger': {'allSw': [7, 8], 'on': 1, 'rest': 0}, 'keys': [{'at': 0, 'p': [P6B[0], P6B[2], P6B[1]]}, {'at': 1, 'p': [P6B[0], -40, P6B[1]]}]},
  'target': {'kind': 'wall', 'size': [P6B[3], 0.5, P6B[3]], 'occlude': True, 'color': 0x6E9A5A}})
v['switches'] = [L1['switches'][0], {'sw': 1, 'name': 'Bell-Tower Beam (Root Door)'}, {'sw': 2, 'name': 'Market Awning Pulley'}, {'sw': 3, 'name': 'Market Gate Sun Seal'}, {'sw': 4, 'name': 'Greenhouse Mirror'}, {'sw': 5, 'name': 'West Orchard Seal'}, {'sw': 6, 'name': 'East Orchard Seal'}, {'sw': 7, 'name': 'Low Bough Seal'}, {'sw': 8, 'name': 'High Bough Seal'}, {'sw': 9, 'name': 'Conservatory Shade Shutter'}, {'sw': 10, 'name': 'Bell-Tower Eclipse Beam'}]
t1 = copy.deepcopy(L1['trials'][0])
tr = copy.deepcopy(t1)
tr.update({'id': 'trial_root_door', 'trialNum': 2, 'name': 'The Root Door', 'logic': {'sets': [1, 10], 'reads': [1, 10], 'unlocks': 'rootDoor'}})
tr['gate'].update({'id': 'rootDoor', 'trialNum': 2, 'name': 'Root Door', 'lz': t1['gate']['lz'] + DZ,
                   'orbs': [{'id': 'root_eclipse', 'polarity': 'eclipse', 'swIdx': 10}, {'id': 'root_sun', 'polarity': 'sun', 'swIdx': 1}]})
# P4 Bell-tower dual sundial: golden sun mirror at the tower's north-west foot (sw[1]) + violet eclipse mirror on the
# open west side of Square Lamp (sw[10], 0% burn, fires only during the Anti-Sun phase); twin conduits run north to Root Door.
P4M, P4R = (5.6, 207.2), (2.6, 211.6)
P4EM, P4ER = (-6.0, 170.0), (-3.6, 178.0)
tr['receptors'] = [
  {'id': 'root_rec', 'name': 'Root Door Sun Seal', 'polarity': 'sun', 'lx': P4R[0], 'lz': P4R[1], 'swIdx': 1, 'hoodOpenDir': '+x',
   'conduitPoints': [[P4R[0], P4R[1]], [P4R[0], 277.8], [1.3, 277.8], [1.15, 278.4]]},
  {'id': 'root_ecl_rec', 'name': 'Root Door Eclipse Seal', 'polarity': 'eclipse', 'lx': P4ER[0], 'lz': P4ER[1], 'swIdx': 10, 'hoodOpenDir': '-z',
   'conduitPoints': [[P4ER[0], P4ER[1]], [P4ER[0], 209.6], [-2.6, 211.6], [-2.6, 277.8], [-1.3, 277.8], [-1.15, 278.4]]},
]
tr['mirrors'] = [
  {'id': 'root_mirror', 'name': 'Bell-Tower Mirror', 'polarity': 'sun', 'lx': P4M[0], 'lz': P4M[1], 'targetReceptorId': 'root_rec', 'swIdx': 1,
   'yawAngles': [0.6, -1.9, math.atan2(P4R[0] - P4M[0], P4R[1] - P4M[1])], 'initialIdx': 0, 'solutionIdx': 2, 'maxRange': 13.5},
  {'id': 'root_ecl_mirror', 'name': 'Bell-Tower Eclipse Mirror', 'polarity': 'eclipse', 'lx': P4EM[0], 'lz': P4EM[1], 'targetReceptorId': 'root_ecl_rec', 'swIdx': 10,
   'yawAngles': [-0.9, 1.4, math.atan2(P4ER[0] - P4EM[0], P4ER[1] - P4EM[1])], 'initialIdx': 0, 'solutionIdx': 2, 'maxRange': 13.5},
]
# P2 Shuttered conservatory (switches 9 + 4): a shade shutter across the beam line blocks gh_mirror -> gh_rec until
# Foto slides it open from the sunlit west side of the glass greenhouse (sw[9]), then aims the mirror (sw[4]).
P2M, P2R = (12.0, 111.0), (4.2, 121.4)
tg = copy.deepcopy(t1)
tg.update({'id': 'trial_greenhouse', 'trialNum': 4, 'name': 'The Greenhouse Bounce', 'logic': {'sets': [4, 9], 'reads': [4, 9], 'unlocks': 'greenhouseGate'}})
tg['gate'].update({'id': 'greenhouseGate', 'trialNum': 4, 'name': 'Greenhouse Gate', 'lz': 124})
for o in tg['gate']['orbs']: o.update({'id': 'gh_sun', 'swIdx': 4})
tg['shutters'] = [{'id': 'gh_shutter', 'name': 'Conservatory Shade Shutter', 'swIdx': 9,
                   'lx': 8.1, 'lz': 116.2, 'w': 2.8, 'h': 3.2, 'd': 0.85,
                   'slideOffset': [-3.8, 0, 0], 'leverLx': 10.6, 'leverLz': 107.0,
                   'conduitPoints': [[10.6, 107.0], [8.1, 107.0], [8.1, 115.8]]}]
for r in tg['receptors']:
  r.update({'id': 'gh_rec', 'name': 'Greenhouse Sun Seal', 'lx': P2R[0], 'lz': P2R[1], 'swIdx': 4, 'hoodOpenDir': '-z',
            'conduitPoints': [[P2R[0], P2R[1]], [P2R[0], 123.4], [1.3, 123.4], [0, 123.9]]})
for m in tg['mirrors']:
  m.update({'id': 'gh_mirror', 'name': 'Greenhouse Mirror', 'lx': P2M[0], 'lz': P2M[1], 'targetReceptorId': 'gh_rec', 'swIdx': 4,
            'yawAngles': [2.4, 0.9, math.atan2(P2R[0] - P2M[0], P2R[1] - P2M[1])], 'initialIdx': 0, 'solutionIdx': 2, 'maxRange': 15})
# P3 trial: coupled awning pulley (switch 2) + Market Gate Sun Seal (switch 3) directly under awningNorth's closed shade.
# Pulling cleat_south opens awningSouth and unfurls awningNorth over mk_seal; pulling cleat_mid swaps the shade back so
# mk_seal is flooded with sunlight and can charge (1.2 s unbroken sun) to open marketGate.
SEAL_CHARGE = 1.2
tm = {'id': 'trial_market_awnings', 'trialNum': 3, 'name': 'The Market Awnings', 'logic': {'sets': [2, 3], 'reads': [3], 'unlocks': 'marketGate'},
      'gate': {'id': 'marketGate', 'trialNum': 3, 'name': 'Market Gate', 'lx': 0, 'lz': 166, 'width': 4.2, 'height': 3.1,
               'orbs': [{'id': 'mk_latch', 'polarity': 'sun', 'swIdx': 3}]},
      # the two rope cleats are shutter components (lever + post): the game's own switch mechanism
      'shutters': [{'id': 'mk_cleat_s', 'name': 'Awning Rope Cleat', 'swIdx': 2, 'lx': 3.4, 'lz': 133.5, 'w': 0.4, 'h': 1.2, 'd': 0.4,
                    'slideOffset': [0, -1.1, 0], 'leverLx': 2.6, 'leverLz': 133.5},
                   {'id': 'mk_cleat_m', 'name': 'Awning Rope Cleat (mid)', 'swIdx': 2, 'lx': 3.4, 'lz': 150, 'w': 0.4, 'h': 1.2, 'd': 0.4,
                    'slideOffset': [0, -1.1, 0], 'leverLx': 2.6, 'leverLz': 150}],
      'sunSeals': [{'id': 'mk_seal', 'name': 'Market Gate Sun Seal', 'swIdx': 3, 'lx': 0.0, 'lz': 161.5, 'chargeSec': SEAL_CHARGE,
                    'conduitPoints': [[0.0, 161.5], [0.0, 165.4]]}]}
# P5 trial: two sun seals at the orchard's sides; each charges only while Foto stands on it in unbroken sun for
# SEAL_CHARGE s (the shared rule in src/core/sun-act.ts, the same one the solver's needsSun acts use), then stays lit
# and a root-vein glows from it to the Orchard Gate. Both open the gate.
to = {'id': 'trial_orchard_seals', 'trialNum': 5, 'name': 'The Cloud-Gap Orchard', 'logic': {'sets': [5, 6], 'reads': [5, 6], 'unlocks': 'orchardGate'},
      'gate': {'id': 'orchardGate', 'trialNum': 5, 'name': 'Orchard Gate', 'lx': 0, 'lz': 306, 'width': 4.2, 'height': 3.1,
               'orbs': [{'id': 'or_seal_w', 'polarity': 'sun', 'swIdx': 5}, {'id': 'or_seal_e', 'polarity': 'sun', 'swIdx': 6}]},
      'sunSeals': [{'id': 'or_seal_w', 'name': 'West Orchard Seal', 'swIdx': 5, 'lx': P5S[0][0], 'lz': P5S[0][1], 'chargeSec': SEAL_CHARGE,
                    'conduitPoints': [list(P5S[0]), [-1.3, 304.6], [0, 305.4]]},
                   {'id': 'or_seal_e', 'name': 'East Orchard Seal', 'swIdx': 6, 'lx': P5S[1][0], 'lz': P5S[1][1], 'chargeSec': SEAL_CHARGE,
                    'conduitPoints': [list(P5S[1]), [1.3, 304.6], [0, 305.4]]}]}

# P6 trial: two bough seals on terraces 3 and 4 (1.2 s unbroken sun each, the shared rule). Both lit: the great bough
# swings aside and the Canopy Gate (a hanging branch across the last hop, terrace 7 -> crown) lifts into it.
tc = {'id': 'trial_canopy_seals', 'trialNum': 6, 'name': 'The Great Bough', 'logic': {'sets': [7, 8], 'reads': [7, 8], 'unlocks': 'canopyGate'},
      'gate': {'id': 'canopyGate', 'trialNum': 6, 'name': 'Canopy Gate', 'lx': P6_GATE[0] - 1.6, 'lz': P6_GATE[1], 'up': P6_GATE[2], 'width': 3.6, 'height': 2.8,
               'orbs': [{'id': 'bough_seal_low', 'polarity': 'sun', 'swIdx': 7}, {'id': 'bough_seal_high', 'polarity': 'sun', 'swIdx': 8}]},
      'sunSeals': [{'id': 'bough_seal_low', 'name': 'Low Bough Seal', 'swIdx': 7, 'lx': P6_STEPS[2][0], 'lz': P6_STEPS[2][1], 'up': P6_STEPS[2][2], 'chargeSec': SEAL_CHARGE,
                    'conduitPoints': [[P6_STEPS[2][0] + 1.6, P6_STEPS[2][1]], [-2.75, 343.0], [-2.75, 345.6], [-1.5, 346.5]], 'conduitUp': [P6_STEPS[2][2], P6_STEPS[2][2], 9.2, 12.0]},
                   {'id': 'bough_seal_high', 'name': 'High Bough Seal', 'swIdx': 8, 'lx': P6_STEPS[3][0], 'lz': P6_STEPS[3][1], 'up': P6_STEPS[3][2], 'chargeSec': SEAL_CHARGE,
                    'conduitPoints': [[P6_STEPS[3][0] + 1.2, P6_STEPS[3][1] - 0.9], [-2.8, 346.2], [-2.2, 346.0], [-0.8, 347.5]], 'conduitUp': [P6_STEPS[3][2], P6_STEPS[3][2] + 0.2, 9.2, 12.0]}]}
v['trials'] = [t1, tr, tm, tg, to, tc]
n = L1['navigation']
anch = [a for a in n['anchors'] if a['at'][1] < MEADOW_Z + 8 and a['name'] != 'cairn']
# rope levers toggle, exactly like the game's lever (src/mechanics/puzzles.ts shutter use(): sw = sw ? 0 : 1); two levers work one rope
anch += [{'name': 'cleat_south', 'at': [2.6, 133.5], 'act': {'sw': 2, 'kind': 'toggle', 'v': 1, 'label': 'Pull the awning rope'}},
         {'name': 'cleat_mid', 'at': [2.6, 150], 'act': {'sw': 2, 'kind': 'toggle', 'v': 1, 'label': 'Pull the awning rope back'}},
         {'name': 'mk_seal', 'at': [0.0, 161.5], 'act': {'sw': 3, 'kind': 'set', 'v': 1, 'label': 'Charge the market gate sun seal in the sun', 'dur': SEAL_CHARGE, 'needsSun': True}},
         {'name': 'mgate_s', 'at': [0, 163.5]}, {'name': 'mgate_n', 'at': [0, 168.5]}]
anch += [{'name': 'gh_shutter', 'at': [10.6, 107.0], 'act': {'sw': 9, 'kind': 'set', 'v': 1, 'label': 'Open the conservatory shade shutter'}},
         {'name': 'gh_mirror', 'at': [11.2, 112.4], 'act': {'sw': 4, 'kind': 'set', 'v': 1, 'label': 'Aim the greenhouse mirror', 'dur': 1.8, 'needsSun': True, 'needsSw': [9]}},
         {'name': 'ghgate_s', 'at': [0, 121.5]}, {'name': 'ghgate_n', 'at': [0, 126.5]}]
anch += [{'name': 'root_mirror', 'at': [4.8, 208.0], 'act': {'sw': 1, 'kind': 'set', 'v': 1, 'label': 'Turn the bell-tower mirror', 'dur': 1.8, 'needsSun': True}},
         {'name': 'root_ecl_mirror', 'at': [-5.2, 170.0], 'act': {'sw': 10, 'kind': 'set', 'v': 1, 'label': 'Turn the bell-tower eclipse mirror during the Anti-Sun', 'dur': 1.8, 'needsEclipse': True}},
         {'name': 'rdoor_s', 'at': [0, 277.5]}, {'name': 'rdoor_n', 'at': [0, 281.5]}]
# orchard seals latch for good (set) after SEAL_CHARGE s of unbroken sun on them (needsSun + dur: the game's own rule)
anch += [{'name': 'seal_w', 'at': list(P5S[0]), 'act': {'sw': 5, 'kind': 'set', 'v': 1, 'label': 'Charge the west orchard seal in the sun', 'dur': SEAL_CHARGE, 'needsSun': True}},
         {'name': 'seal_e', 'at': list(P5S[1]), 'act': {'sw': 6, 'kind': 'set', 'v': 1, 'label': 'Charge the east orchard seal in the sun', 'dur': SEAL_CHARGE, 'needsSun': True}},
         {'name': 'ogate_s', 'at': [0, 303.5]}, {'name': 'ogate_n', 'at': [0, 308.5]}]
anch += [{'name': 'climb_base', 'at': [P6_C[0], round(P6_STEPS[0][1] - P6_W / 2 - 1.6, 2)]}]
anch += [{'name': 'terrace%d' % (i + 1), 'at': [x, z], 'up': up} for i, (x, z, up) in enumerate(P6_STEPS[:-1])]
for a in anch:
  if a['name'] == 'terrace3': a['act'] = {'sw': 7, 'kind': 'set', 'v': 1, 'label': 'Charge the low bough seal in the early sun', 'dur': SEAL_CHARGE, 'needsSun': True}
  if a['name'] == 'terrace4': a['act'] = {'sw': 8, 'kind': 'set', 'v': 1, 'label': 'Charge the high bough seal when the late sun reaches it', 'dur': SEAL_CHARGE, 'needsSun': True}
lat = dict(n['lattice']); lat.update({'x': [-28, 28], 'z': [8, 350]})
blk = [b for b in n['blockers'] if b['from'][1] < MEADOW_Z and 'cairn' not in b['note']]
blk.append({'from': [-31, 279.5], 'to': [31, 279.5], 'radius': 0.9, 'note': 'root door line'})
blk.append({'from': [-31, 306], 'to': [31, 306], 'radius': 0.9, 'note': 'orchard gate line'})
# every gate's line is sealed in the nav graph (only the gate's own nav pair crosses it while it is open)
blk.append({'from': [-31, 166], 'to': [31, 166], 'radius': 0.9, 'note': 'market gate line'})
blk.append({'from': [-31, 124], 'to': [31, 124], 'radius': 0.9, 'note': 'greenhouse gate line'})
# each building blocks along its long side: parallel capsules tile the short side (radius = slice half-width + 0.6 m),
# so a big block is sealed corner to corner and a blocker never reaches more than 0.6 m past its box
for g in v['groundBoxes']:
  lng, sht = max(g['w'], g['d']), min(g['w'], g['d'])
  ns = max(1, int(-(-sht // 5.2)))
  r0 = sht / (2 * ns)
  for k in range(ns):
    off = -sht / 2 + r0 * (2 * k + 1)
    h = max(0.0, lng / 2 - r0)
    if g['w'] >= g['d']:
      a, b = [g['x'] - h, g['z'] + off], [g['x'] + h, g['z'] + off]
    else:
      a, b = [g['x'] + off, g['z'] - h], [g['x'] + off, g['z'] + h]
    blk.append({'from': a, 'to': b, 'radius': round(r0 + 0.6, 3), 'note': g['id'] + ('' if ns == 1 else '#' + str(k))})
v['navigation'] = {'start': n['start'], 'goal': [P6_CROWN[0], P6_CROWN[1]], 'goalUp': P6_CROWN[2], 'anchors': anch, 'lattice': lat, 'blockers': blk,
                   'jumps': [j for j in n['jumps'] if j[0] in ('brook_s', 'log1_s')] + [['climb_base', 'terrace1']] + [['terrace%d' % i, 'terrace%d' % (i + 1)] for i in range(1, 7)], 'links': []}  # terrace7 -> goal is the Canopy Gate's gated jump
g0 = copy.deepcopy(L1['gates'][0])
v['gates'] = [g0, {'id': 'rootDoor', 'trial': 'trial_root_door', 'nav': ['rdoor_s', 'rdoor_n'], 'solverNeeds': [1, 10], 'gameNeeds': [1, 10],
                   'barrier': {'lz': 279.5, 'halfOpen': 2.1}},
              {'id': 'marketGate', 'trial': 'trial_market_awnings', 'nav': ['mgate_s', 'mgate_n'], 'solverNeeds': [3], 'gameNeeds': [3],
               'barrier': {'lz': 166, 'halfOpen': 2.1}},
              {'id': 'greenhouseGate', 'trial': 'trial_greenhouse', 'nav': ['ghgate_s', 'ghgate_n'], 'solverNeeds': [4], 'gameNeeds': [4],
               'barrier': {'lz': 124, 'halfOpen': 2.1}},
              {'id': 'orchardGate', 'trial': 'trial_orchard_seals', 'nav': ['ogate_s', 'ogate_n'], 'solverNeeds': [5, 6], 'gameNeeds': [5, 6],
               'barrier': {'lz': 306, 'halfOpen': 2.1}},
              {'id': 'canopyGate', 'trial': 'trial_canopy_seals', 'nav': ['terrace7', 'goal'], 'kind': 'jump', 'solverNeeds': [7, 8], 'gameNeeds': [7, 8],
               'barrier': {'lz': P6_GATE[1], 'halfOpen': 5.5, 'lx': P6_GATE[0], 'halfWidth': 5.75, 'up': P6_GATE[2]}}]
v['gateBarrier'] = dict(L1['gateBarrier']); v['gateBarrier']['halfWidth'] = 31
v['rooms'] = [{'id': 'village', 'rect': [-32, 0, 32, 356], 'role': 'default', 'counterSunMode': 'full'}]
v['events'] = []; v['triggers'] = []
v['dressing'] = {'spawn': L1['dressing']['spawn'], 'lamps': [], 'acts': [], 'walls': [], 'zones': [], 'rooms': [], 'waterEdges': []}
# Sunpool night light: a safe light pool (no shader light, the 8-light cap stays full) over the sunpool's 4.5 m ring, so a
# Foto who rekindles there at nightfall is held in light until the sun returns (p4d: 8 locks, sunpool -> crown at t0 160 s).
# The pool's own disc is its visual; the climb above stays lampless.
v['movers'].append({'id': 'sunpoolGlow', 'motion': {'type': 'keys', 'period': 1, 'unit': 'f', 'mode': 'clamp',
  'keys': [{'at': 0, 'p': [P6_POOL[0], 0.2, P6_POOL[1]]}, {'at': 1, 'p': [P6_POOL[0], 0.2, P6_POOL[1]]}]},
  'target': {'kind': 'light', 'r': 4.75, 'value': 0.8, 'safe': True, 'rate': 40, 'visual': False}})
os.makedirs(os.path.join(root, 'levels/village'), exist_ok=True)
json.dump(v, open(os.path.join(root, 'levels/village/level.json'), 'w'), indent=1)


json.dump(heights, open(os.path.join(root, 'levels/village/heights.json'), 'w'), separators=(',', ':'))
print('village: nZ', nZ, 'lamps', len(v['lamps']), 'boxes', len(v['groundBoxes']), 'anchors', len(anch))
