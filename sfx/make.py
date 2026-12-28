# Genera planets.sfx.json: efectos de un disparo, suaves; fuertes solo los caóticos, solo síntesis.
import json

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
                      lay(sine, 0.16, -9, pitch=sweep(520, 1040, 0.14), a=0.02)], -7, "salto")

# Pisadas: una por material, apenas un roce.
def step(id, what, layers, trim=-13): snd(id, "foley", layers, trim, what, {"pitch_cents": 150, "cutoff_cents": 250, "gain_db": 2}, variants=6)
step("step_grass", "pisada: verde", [lay(noise("pink"), 0.1, 0, filter=bp(1400, 0.7), a=0.016)])
step("step_metal", "pisada: cromo", [modal("glass", 0.12, 1100, -6, 0.2), lay(noise("pink"), 0.04, -10, filter=bp(2400, 1.5), a=0.006)])
step("step_stone", "pisada: mármol y asteroide", [lay(noise("pink"), 0.045, 0, filter=bp(1100, 1.2), a=0.004), modal("wood", 0.08, 300, -6, 0.3)])
step("step_water", "pisada: mar", [lay(noise("pink"), 0.14, -3, filter=lp(sweep(1800, 500, 0.13)), a=0.025), lay(sine, 0.08, -10, start=0.02, pitch=sweep(420, 720, 0.07), a=0.01)])
step("step_ash", "pisada: volcán", [lay(noise("brown"), 0.11, 0, filter=lp(700), a=0.012)])
step("step_soft", "pisada: donut", [lay(sine, 0.1, 0, pitch=sweep(200, 100, 0.09), a=0.012), lay(noise("pink"), 0.06, -12, filter=lp(800), a=0.01)])
step("step_neon", "pisada: neones", [lay(tri, 0.07, -4, pitch=sweep(880, 660, 0.05), a=0.006, filter=lp(2500))])

snd("land_soft", "impact", [lay(sine, 0.16, 0, pitch=sweep(130, 60, 0.12), a=0.008), lay(noise("pink"), 0.12, -12, filter=lp(600), a=0.012)], -9, "aterrizaje suave")
snd("land_hard", "impact", [lay(sine, 0.32, 0, pitch=sweep(140, 45, 0.25), a=0.006), lay(noise("pink"), 0.28, -9, filter=lp(sweep(1400, 250, 0.25)), a=0.01)], -5, "aterrizaje fuerte")
snd("pad", "magic", [lay(sine, 0.6, -3, pitch=523, a=0.06), lay(sine, 0.55, -7, start=0.09, pitch=784, a=0.05),
                     lay(sine, 0.5, -11, start=0.18, pitch=1047, a=0.05)], -9, "pisas una plataforma de salida")
snd("depart", "scifi", [lay(sine, 1.2, -3, pitch=sweep(220, 660, 1.0), a=0.25), lay(tri, 1.1, -14, pitch=sweep(330, 990, 1.0), a=0.4, filter=lp(2000)),
                        lay(noise("pink"), 1.2, -9, filter=bp(sweep(400, 1800, 1.0), 0.9), a=0.5)], -8, "sales volando")
snd("grab", "retro", [lay(sine, 0.2, -3, pitch=659, a=0.01), lay(sine, 0.35, -4, start=0.07, pitch=988, a=0.012),
                      lay(tri, 0.3, -14, start=0.14, pitch=1319, a=0.02)], -8, "agarras el cometa", {"pitch_cents": 20, "gain_db": 1})
snd("release", "retro", [lay(sine, 0.28, -5, pitch=sweep(700, 350, 0.25), a=0.02), lay(noise("pink"), 0.35, -7, filter=bp(sweep(2200, 600, 0.3), 0.9), a=0.05)], -9, "sueltas el cometa")
snd("hiss", "impact", [lay(noise("pink"), 0.9, 0, filter=hp(sweep(1500, 3500, 0.8)), a=0.12)], -11, "vapor")
snd("boom", "impact", [lay(noise(), 0.04, -4, filter=hp(1500)), lay(sine, 0.8, 0, pitch=sweep(130, 28, 0.6), drive=0.5),
                       lay(noise("brown"), 0.9, -3, filter=lp(sweep(1800, 120, 0.8)), drive=0.3),
                       lay({"type": "chip", "wave": "noise"}, 0.5, -12, pitch=sweep(40000, 2000, 0.45))], -1, "explosión del volcán, choque de gemelas", crackle=True)
snd("rumble", "impact", [lay(noise("brown"), 0.34, 0, filter=lp(230, 1.2), a=0.08), lay(sine, 0.34, -8, pitch=sweep(52, 40, 0.3), a=0.08)], -6, "temblor, se repite cada 0,1 s",
    {"pitch_cents": 200, "cutoff_cents": 300, "gain_db": 2})
snd("blast", "impact", [lay(noise(), 1.4, -3, filter=lp(sweep(9000, 200, 1.2)), drive=0.4), lay(sine, 1.2, 0, pitch=sweep(220, 26, 0.9), drive=0.5),
                        lay(pulse(0.5), 0.9, -12, pitch=sweep(500, 30, 0.8)), lay(noise(), 0.03, -2, filter=hp(2000))], 0, "cañón, géiser, agujero blanco")
snd("heart", "impact", [lay(sine, 0.16, 0, pitch=sweep(95, 38, 0.12), a=0.006), lay(noise("brown"), 0.06, -12, filter=lp(200)),
                        lay(sine, 0.16, -4, start=0.17, pitch=sweep(75, 32, 0.12), a=0.006)], -3, "latido junto al agujero negro", {"pitch_cents": 30, "gain_db": 1})
snd("warp", "scifi", [lay({"type": "osc", "wave": "saw"}, 6, -6, pitch=sweep(38, 58, 5.6), filter=lp(400), a=4),
                      lay({"type": "osc", "wave": "saw"}, 6, -6, pitch=sweep(41, 66, 5.6), filter=lp(400), a=4),
                      lay(pulse(0.125), 6, -14, pitch=sweep(190, 1700, 5.7), a=5.6),
                      lay({"type": "fm", "ratio": 1.414, "index": [[0, 1], [6, 6]]}, 6, -10, pitch=sweep(900, 45, 6), a=5.2)], -3, "dentro del agujero de gusano (6 s)",
    {"gain_db": 0}, variants=1)
for x in sounds:
    if x["id"] in ['boom', 'rumble', 'blast', 'heart', 'warp']: x["style"] = False

json.dump({"schema": "sound-effects/1", "title": "Planets", "variants": 3, "style": {"space": {"size": 1.3, "decay": 0.6, "mix": 0.14}, "tilt_db": -3}, "level": {"mode": "match", "ceiling_dbtp": -1, "target_lufs": -18}, "sounds": sounds,
           "flows": [{"name": "salto y caída", "sounds": ["jump", "land_soft"]}, {"name": "cometa", "sounds": ["grab", "release"]},
                     {"name": "despegue", "sounds": ["pad", "depart"]}]},
          open("sfx/planets.sfx.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
