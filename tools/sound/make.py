import json, math

def env(a, d): return {"attack": a, "decay": d}
def lay(source, length, gain=0, start=0, pitch=None, a=0.002, **kw):
    l = {"source": source, "start": start, "length": length, "gain_db": gain, "env": env(a, round(length - a, 3))}
    if pitch is not None: l["pitch"] = pitch
    l.update(kw)
    return l
def sweep(a, b, t): return [[0, a, "exp"], [t, b]]
pulse = lambda duty=0.5: {"type": "chip", "wave": "pulse", "duty": duty}
tri = {"type": "osc", "wave": "triangle"}
sine = {"type": "osc", "wave": "sine"}
def noise(color="white"): return {"type": "noise", "color": color}
def lp(hz, q=0.707): return {"type": "lowpass", "cutoff": hz, "q": q}
def bp(hz, q): return {"type": "bandpass", "cutoff": hz, "q": q}
def hp(hz): return {"type": "highpass", "cutoff": hz}
def modal(mat, length, hz, gain, hard=0.5, **kw):
    return {"source": {"type": "modal", "material": mat, "hardness": hard}, "start": 0, "length": length, "pitch": hz, "gain_db": gain, **kw}

sounds = []
def snd(id, cat, layers, trim=0, notes="", vary=None, **kw):
    sounds.append({"id": id, "category": cat, "layers": layers, "trim_db": trim, "notes": notes,
                   "vary": vary or {"pitch_cents": 60, "time_pct": 6, "gain_db": 1.5}, **kw})

snd("jump", "retro", [lay(tri, 0.18, -3, pitch=sweep(260, 520, 0.14), a=0.012, filter=lp(2200)),
                      lay(sine, 0.16, -9, pitch=sweep(520, 1040, 0.14), a=0.02)], -7, "jump")

def step(id, what, layers, trim=-13): snd(id, "foley", layers, trim, what, {"pitch_cents": 150, "cutoff_cents": 250, "gain_db": 2}, variants=6)
step("step_grass", "step: green", [lay(noise("pink"), 0.1, 0, filter=bp(1400, 0.7), a=0.016)])
step("step_metal", "step: chrome", [modal("glass", 0.12, 1100, -6, 0.2), lay(noise("pink"), 0.04, -10, filter=bp(2400, 1.5), a=0.006)])
step("step_stone", "step: marble and asteroid", [lay(noise("pink"), 0.045, 0, filter=bp(1100, 1.2), a=0.004), modal("wood", 0.08, 300, -6, 0.3)])
step("step_water", "step: sea", [lay(noise("pink"), 0.14, -3, filter=lp(sweep(1800, 500, 0.13)), a=0.025), lay(sine, 0.08, -10, start=0.02, pitch=sweep(420, 720, 0.07), a=0.01)])
step("step_ash", "step: volcano", [lay(noise("brown"), 0.11, 0, filter=lp(700), a=0.012)])
step("step_soft", "step: donut", [lay(sine, 0.1, 0, pitch=sweep(200, 100, 0.09), a=0.012), lay(noise("pink"), 0.06, -12, filter=lp(800), a=0.01)])
step("step_neon", "step: neons", [lay(tri, 0.07, -4, pitch=sweep(880, 660, 0.05), a=0.006, filter=lp(2500))])

snd("land_soft", "impact", [lay(sine, 0.16, 0, pitch=sweep(130, 60, 0.12), a=0.008), lay(noise("pink"), 0.12, -12, filter=lp(600), a=0.012)], -9, "soft landing")
snd("land_hard", "impact", [lay(sine, 0.32, 0, pitch=sweep(140, 45, 0.25), a=0.006), lay(noise("pink"), 0.28, -9, filter=lp(sweep(1400, 250, 0.25)), a=0.01)], -5, "hard landing")
snd("pad", "magic", [lay(sine, 0.6, -3, pitch=523, a=0.06), lay(sine, 0.55, -7, start=0.09, pitch=784, a=0.05),
                     lay(sine, 0.5, -11, start=0.18, pitch=1047, a=0.05)], -9, "stepping on a launch pad")
snd("depart", "scifi", [lay(sine, 1.2, -3, pitch=sweep(220, 660, 1.0), a=0.25), lay(tri, 1.1, -14, pitch=sweep(330, 990, 1.0), a=0.4, filter=lp(2000)),
                        lay(noise("pink"), 1.2, -9, filter=bp(sweep(400, 1800, 1.0), 0.9), a=0.5)], -8, "you fly off")
snd("grab", "retro", [lay(sine, 0.2, -3, pitch=659, a=0.01), lay(sine, 0.35, -4, start=0.07, pitch=988, a=0.012),
                      lay(tri, 0.3, -14, start=0.14, pitch=1319, a=0.02)], -8, "grabbing the comet", {"pitch_cents": 20, "gain_db": 1})
snd("release", "retro", [lay(sine, 0.28, -5, pitch=sweep(700, 350, 0.25), a=0.02), lay(noise("pink"), 0.35, -7, filter=bp(sweep(2200, 600, 0.3), 0.9), a=0.05)], -9, "letting go of the comet")
snd("hiss", "impact", [lay(noise("pink"), 0.9, 0, filter=hp(sweep(1500, 3500, 0.8)), a=0.12)], -11, "steam")
snd("boom", "impact", [lay(noise(), 0.04, -4, filter=hp(1500)), lay(sine, 0.8, 0, pitch=sweep(130, 28, 0.6), drive=0.5),
                       lay(noise("brown"), 0.9, -3, filter=lp(sweep(1800, 120, 0.8)), drive=0.3),
                       lay({"type": "chip", "wave": "noise"}, 0.5, -12, pitch=sweep(40000, 2000, 0.45))], -1, "volcano blast, twin clash", crackle=True)
snd("rumble", "impact", [lay(noise("brown"), 0.34, 0, filter=lp(230, 1.2), a=0.08), lay(sine, 0.34, -8, pitch=sweep(52, 40, 0.3), a=0.08)], -6, "rumble, repeats every 0.1 s",
    {"pitch_cents": 200, "cutoff_cents": 300, "gain_db": 2})
snd("blast", "impact", [lay(noise(), 1.4, -3, filter=lp(sweep(9000, 200, 1.2)), drive=0.4), lay(sine, 1.2, 0, pitch=sweep(220, 26, 0.9), drive=0.5),
                        lay(pulse(0.5), 0.9, -12, pitch=sweep(500, 30, 0.8)), lay(noise(), 0.03, -2, filter=hp(2000))], 0, "cannon, geyser, white hole")
snd("heart", "impact", [lay(sine, 0.16, 0, pitch=sweep(95, 38, 0.12), a=0.006), lay(noise("brown"), 0.06, -12, filter=lp(200)),
                        lay(sine, 0.16, -4, start=0.17, pitch=sweep(75, 32, 0.12), a=0.006)], -3, "heartbeat near the black hole", {"pitch_cents": 30, "gain_db": 1})
# The trip follows the same equations as the picture (src/render/holes.js): the traveller's distance l to the throat
# gives how close the walls are (1 / r), and its speed gives the Doppler factor that bends every pitch.
def trip(t):
    p = t / 6
    x = 1 - 2 * p
    l = 7 * (0.55 * x ** 3 + 0.45 * x)
    u = 2 * max(abs(l) - 1.5, 0) / (math.pi * 0.35)
    r = 1 + 0.35 * (u * math.atan(u) - 0.5 * math.log(1 + u * u))
    v = 0.65 * math.sin(math.pi * p) ** 2
    return 1 / r, math.sqrt((1 + v) / (1 - v))
times = [i / 4 for i in range(25)]
def doppler(hz): return [[t, round(hz * trip(t)[1], 1), "exp"] for t in times]
def near(floor, top, power=1):
    return [[t, 0 if t in (0, 6) else round(floor + (top - floor) * trip(t)[0] ** power, 3)] for t in times]
def saw(hz, gain): return lay({"type": "osc", "wave": "saw"}, 6, gain, pitch=doppler(hz), filter=lp([[t, round(150 + 1100 * trip(t)[0]), "exp"] for t in times]))
def voice(hz, gain): return lay(sine, 6, gain, pitch=doppler(hz), vibrato={"rate_hz": 0.7, "depth_cents": 14})
layers = [saw(41.2, -5), saw(41.7, -5), lay(sine, 6, -3, pitch=doppler(41.2)),
          voice(220, -13), voice(329.6, -15), voice(493.9, -17), voice(740, -21),
          lay(noise("pink"), 6, -7, filter=bp([[t, round(350 * trip(t)[1] ** 2), "exp"] for t in times], 1.4)),
          lay(noise(), 6, -19, filter=bp(doppler(2600), 6), tremolo={"rate_hz": 9, "depth": 0.85})]
for l, floor in zip(layers, [0.15, 0.15, 0.3, 0.05, 0.03, 0.02, 0, 0.12, 0]):
    l["env"] = near(floor, 1, 2)
layers += [  # swallowed at the start, the throat in the middle, the way out at the end
    lay(sine, 1.1, 0, pitch=sweep(240, 28, 0.9), a=0.01, drive=0.4),
    lay(noise(), 1.0, -6, filter=lp(sweep(7000, 120, 0.9)), a=0.02),
    lay(sine, 2.2, -2, start=2.4, pitch=sweep(68, 30, 1.8), a=0.6),
    modal("glass", 2.6, 523, -12, 0.15) | {"start": 2.9},
    lay(sine, 1.3, -6, start=4.7, pitch=sweep(160, 1900, 1.25), a=1.2),
    lay(noise("pink"), 1.3, -3, start=4.7, filter=bp(sweep(300, 6000, 1.25), 0.8), a=1.22)]
snd("warp", "scifi", layers, -3, "inside the wormhole (6 s)", {"gain_db": 0}, variants=1,
    chain={"room": {"size": 2.6, "decay": 2.4, "mix": 0.3}})
for x in sounds:
    if x["id"] in ['boom', 'rumble', 'blast', 'heart', 'warp']: x["style"] = False

json.dump({"schema": "sound-effects/1", "title": "Planets", "variants": 3, "style": {"space": {"size": 1.3, "decay": 0.6, "mix": 0.14}, "tilt_db": -3}, "level": {"mode": "match", "ceiling_dbtp": -1, "target_lufs": -18}, "sounds": sounds,
           "flows": [{"name": "jump and fall", "sounds": ["jump", "land_soft"]}, {"name": "comet", "sounds": ["grab", "release"]},
                     {"name": "takeoff", "sounds": ["pad", "depart"]}]},
          open("tools/sound/planets.sfx.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
