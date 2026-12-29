# Planets

A 3D platformer on spherical planets, each with its own gravity, with an SNES look.

## Language

### The player

**Cube**:
The character you control.

**Shadow**:
The dark circle on the ground under the cube, showing where you will land.

**Adrift**:
Floating far from every planet with nowhere to go. After a few seconds a comet comes to the rescue.

**Flung**:
Thrown through the air by something else, with no steering until you land.

### Places

**Planet**:
A body you can walk on, pulling towards itself. Each has its own name: green (where you start), chrome, marble, sea, volcano, donut, asteroid, pink neon and blue neon.
_Avoid_: brown planet (chrome), purple planet (marble), blue planet (sea), yellow planet (volcano)

**Night**:
The side of a planet the sun does not reach.
_Avoid_: shadow, shaded side

**Donut**:
The ring-shaped planet, pulling towards the circle that runs inside it.
_Avoid_: ring planet, torus

**Asteroid**:
The rock that travels back and forth between the green planet and the sea, carrying you on top.

**Neon**:
Either of the two glowing balls, pink and blue, that orbit each other wildly, in jolts, with the orbit tumbling.

**Black hole**:
The hole that swallows the cube and comets that get too close, and sends them to the white hole.

**White hole**:
Where whatever the black hole swallowed comes out, near the volcano.

### Getting around

**Comet**:
The flying light you catch by jumping into it or its tail, then steer. The longer the ride, the faster it goes.

**Stop**:
The spot on a planet where you wait and jump to catch the comet. The comet passes by without slowing to a halt.
_Avoid_: ring (only its drawing), station

**Drift**:
Floating across from one planet to a distant neighbour, by jumping high while it is above you.

**Cannon**:
The small golden sun that turns you into light when you jump into it and fires you at another planet: it links chrome with the sea, and the green planet with the pink neon.

**Hop**:
A jump that lands on the other neon.

### Events

**Supernova**:
What a cannon's sun does when you steer a comet into it: it swells into a red giant, bursts, shatters the planets nearby, leaves a nebula with a spinning core, and is born again. Its cannon does not fire meanwhile.

**Kilonova**:
What the two neons do after four hops: every hop shrinks their orbit until they spiral in, throw you off and merge, sending out a wave that tosses you wherever you stand. They stay as one ball for a while and split again.

**Tidal disruption**:
What the black hole does to the chrome planet every so often: it drags it off its orbit, stretches it and tears it into a stream that wraps around and lights up the disk. The planet later comes back where it was. Whoever is still on it falls into the hole.
_Avoid_: TDE (only in the code)

**Eruption**:
A burning rock bursting out of the volcano. It throws you if you stand where it comes out.

**Spout**:
The jet that the sea shoots up to the volcano every so often, leaving a black crust. Where it lands, the steam launches you.

**Steam**:
What bursts where water and fire touch: under the spout and where volcano rocks hit the sea. It launches whoever is on top.
_Avoid_: geyser

**Fly-by**:
The comet that sweeps past the cube when the game opens.
