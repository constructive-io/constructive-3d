# Town light: windows, lamps, and the fog over them

Three things light a town after dark, and each is a line or two.

## Windows

A row of houses gives its glass as an output of its own. Draw it, and the
windows of lived-in rooms come on as it gets dark, some warm, some cool,
some left dark. Not drawn, the windows are open holes.

A lit room is drawn at six tenths of its real light, so that its lamp,
its walls and its curtains can be told apart at a night exposure, and
drawn curtains pass a sixth of it. A tube-lit room or a shop's white
lamps are a pale white, never blue-white: a blue-white window at full
strength reads as a blank white sign. None of this is a setting; the
numbers are `ROOM_DRAWN`, `CURTAIN_PASSES`, `WINDOW_TOWARD` and
`WHITE_LAMP` in the renderer's `window-glass.ts`.

```text
add /geo/blocks buildingRow
connect /geo/town/lots /geo/blocks/points
add geo
name blocks
connect /geo/blocks/geometry /obj/blocks/geometry
add geo
name glass
roughness 0.1
connect /geo/blocks/glass /obj/glass/geometry
```

Draw the glass by day as well. `building` and `city` give `glass` the same
way.

## Street lamps

A street gives `lanterns`, the lit part of every lamp and signal, and
`lamps`, the place of each light with its colour. One `emission` lights
them all: a lamp's pale glass passes it as it is, and a signal's lens
passes it green, amber or red.

Street lamps come on at dusk by the scene's clock, with nothing to set:
off while the sun is up (golden hour has no lamps lit), the first coming
on six minutes after sunset, all on by half an hour after, and off
again before sunrise. Each lamp warms up over a quarter of an hour, and
each begins at its own moment, the same every time, by where it stands:
a street does not light up in one frame. The lantern's glow and the light
it casts come on together, the glass a little behind its pool: while the
pavement under a lamp is hardly lit yet, its globe is dull, not a bright
ball over a dark street.
Signals are lit all day. To make a lamp of your own that does this, give
its light places `dusk` 1 and mark its lit mesh `dusk: true`; a headlight
or a porch light on a switch says nothing and is always on.

```text
add geo
name lanterns
emission 2 1.7 1.05 1
connect /geo/town/lanterns /obj/lanterns/geometry

add light
name pools
light spot 0 -1 0
light cone 88
light penumbra 1
light intensity 22
connect /geo/town/lamps /obj/pools/points

add light
name spill
light point
light intensity 4
connect /geo/town/lamps /obj/spill/points
```

A lamp is two lights at the same places, because a lantern has a cap: most
of its light goes down and out over the pavement, and a little goes every
way.

Two more things a street lamp has, with nothing to set, and both are
settings of `streetLamp` (and words a light's place may say, for a lamp
of your own):

- **`bounce` (0.25).** The lit pavement gives a quarter of the pool back
  to what stands by it: the wall beside the lamp, the sides of parked
  cars, a little on the road past the pool's edge. It is read from a map
  of the town, so it costs no light of the thirty-two, casts no shadow
  and reaches every lamp however far. `bounce 0` is a lamp with none;
  0.5 is pale new concrete.
- **`vary` (0.1).** No two lamps of a street are quite alike: each is up
  to a twentieth brighter or duller and a little warmer or cooler, by
  where it stands, the same every time. `vary 0` is a street lit all
  alike; 0.3 is an old street with lamps of several ages.

- **`wide` (the kind's lantern, 0.15 to 0.6).** A lantern is not a
  pinpoint. The shadow of a parked car is an edge at the tyre and a soft
  band a pace out; the shadow of a branch over the lamp is a soft patch
  far down the road, and of a twig nothing. `wide 0` is the hard shadow
  of a pinpoint, as it was. Only the lamps nearest the eye cast shadows
  at all (two of them), so this shows near the camera.

```text
add /geo/lamp streetLamp
set kind crook
set bounce 0.4
set vary 0.3
set wide 0.5
```

What to look for in a picture: the foot of a post or a tyre still has a
crisp shadow; a car's shadow on the road has an edge you could not draw
a line along; under a tree the far ground is mottled, with no leaf
shapes in it. If a shadow near the lantern looks speckled, the thing
casting it is thinner than the lantern and close to it, and its shadow
is nearly nothing: that is right, and it should read as a faint smear.

The street itself knows this, and it is the way to light one. A `street`,
a `junction` and a `streetGrid` give `fittings`: what light each lamp is,
where it stands, each place saying its own kind, aim, cone, strength,
reach and shadow. One light joined to it is all of them: a pool and a
spill at every lantern, on from dusk to dawn. They give `signals` too: at
every lit lens of a signal a light of the lens's colour, thrown the way it
faces, on all day. It is a second light, so that the signals of a crossing
do not take the lamps' share of the thirty-two that shine at once.

```text
add light
name lamps
light point
light shadow on
connect /geo/town/fittings /obj/lamps/points

add light
name signals
light point
connect /geo/town/signals /obj/signals/points
```

A lit lens is a tenth as strong as a lamp's pool and is thrown ahead of
it in a cone of 40 degrees. On a dry street it is hardly seen but on
what stands close in front of it. On a wet one it lies in the road
before it in its colour.

Each is carried by the matrix its housing is drawn with, so a lens, its
glow and its light cannot come apart.

A lamp stood by hand has the same: `streetLamp` (and `trafficSignal`)
give `fittings` for one of them. Copy them to the places the lamps
themselves are copied to, where they stand, and join them to one light,
and every lamp is lit, whichever way it is turned:

```text
add /geo/lamp streetLamp
set kind crook
add /geo/lit copy
set orient horizontal
connect /geo/feet/points /geo/lit/points
connect /geo/lamp/fittings /geo/lit/geometry
add light
name lamps
light point
connect /geo/lit/points /obj/lamps/points
```

(Not a street's `lamps`: those are where its lanterns are, already at
their height, and a lamp's fittings stood there are twice as high as the
lamp. A street's own `fittings` are the lights of its lamps, in place.)

A taller lamp is stronger and reaches further, so the ground under it
is lit the same. Use the two lights by hand, as above, only to light a
lamp some other way than it lights itself. Anything else that is lit
can give such places: see
[Lighting](https://github.com/constructive-io/constructive-3d/blob/main/docs/SPEC.md#lighting)
in the spec, "A place may say what its own light is".

- `pools` is a spot looking straight down, as wide as it can be
  (`light cone 88`) and fading from its middle to its edge
  (`light penumbra 1`). It makes the pool across the sidewalk and curb and
  a wash low on a wall beside it. A narrower cone puts a hard-edged tent
  of light on that wall.
- `spill` is a weak point light for what the lantern throws on the walls
  about it. Keep it a fifth or less of the pool.
- Do not use one strong point light for a lamp. A wall beside the lamp is
  nearer than the pavement under it, comes out brighter than the pavement
  and burns to white: at `light intensity 60` a pale wall two metres off
  loses its colour and its boards.
- `emission` is how bright the lantern itself looks. About 2 leaves its
  cap and post readable; 5 burns it out to a ball.
- A light object connected to `lamps` puts a light at every lamp. The
  template may be a point or a spot; a spot's aim does not move the
  places. A point may give its own `color` and `intensity`.
- A town has hundreds of lamps. Of each light object the thirty-two nearest
  the camera are lights and the furthest of those are dimmed, so none
  goes out all at once as the camera moves. A lamp further off is seen by
  its lantern.
- Lamps cast no shadow unless told to, and then only the two nearest the
  camera do: a shadow is a picture taken from the light, and a town's
  worth of them cannot be taken for every frame. Give each of the two
  lights `light range 30` and `light shadow on`:

  ```text
  light intensity 22
  light range 30
  light shadow on
  ```

  The range is how far the light reaches, and a shadow needs it: without
  one the shadow is fitted to the whole scene and is too coarse to see.
  With both lights casting, a thing between the lamp and a wall takes the
  lamp's light off the wall behind it and leaves the pavement lit.
- Draw lamp shadows with large shadow pictures: `--shadow-map-size 4096`
  on the command line. At the default size a tree's leaf shadows on a
  wall and on the pavement come out in blocks.
- A lamp's lights belong in its lantern, wherever that hangs. A crook
  lamp's lantern is 1.05 units out from its post toward the street and
  3.8 up, so one fixed `position` on the light does not find it on both
  sides of a street. Where the lamps are a `streetLamp` copied to places
  (a `city` gives `lamps` as the foot of each post), copy the lamp's own
  `points` to the same places and stand the lights there:

  ```text
  add /geo/lampLights copy
  set orient horizontal
  connect /geo/city/lamps /geo/lampLights/points
  connect /geo/lamp/points /geo/lampLights/geometry
  connect /geo/lampLights/points /obj/pools/points
  connect /geo/lampLights/points /obj/spill/points
  ```

  Each light takes the colour of the lamp's `lightColor` from its place.
- A street tree can stand close enough to a lamp for its leaves to wrap
  the lantern. Three things together keep that a patch of lit leaves by
  the lantern and not a bright green ball: the lights in the lantern (a
  light at the top of the post is inside the crown), the pool looking
  down with a weak spill (not one strong point light), and both casting
  shadows (`light range 30`, `light shadow on`), so leaves that cannot
  see the lantern are not lit through the leaves that can.
- A light that casts no shadow (the spill of a street's own `fittings`,
  and every lamp past the nearest two) does not light a crown all
  through. Leaves at `realism fine` take such a light by chance: nearly
  every leaf next the lantern, a third of them two units in, an eighth
  further off, in sprays. So a tree by a lamp shows lit sprays and leaf
  edges against a dark crown. And the leaves hard by a lantern are no
  brighter than the pavement it lights: a leaf has no more of any lamp
  than it would have four units from it. Nor has the wood of a `plant`,
  `stand` or `hedge` at `realism fine` (their geometry says `surface:
  plant`): boughs by a lantern are lit about as the sidewalk under it,
  not several times brighter. A tree built some other way is not known
  to be one, and its wood is lit as a wall would be. And a spray by any lamp is lit
  leaf by leaf: about half of it straight, in dapples a hand across, the
  rest through one leaf (darker and a deep yellow-green); a leaf's far
  side shows less than its lit face; and the lit face is a little paler
  than the leaf's green. So the spray by a lantern is mottled lit leaves,
  and not a patch of one bright green. Nothing is set, and trunks, walls and
  pavement are lit as before. Plain trees (`realism plain`) are lit all
  through by such a lamp: use `fine` for a tree near a lamp at night.
- By day the same trees (`plant`, `stand`, `hedge` at `realism fine`)
  are drawn less green than the colour they are given, and a little
  yellower: about half saturated in the sun, as sunlit crowns are in
  photographs, where the colour drawn as it is comes out three quarters
  and reads as plastic. Nothing is set, and the colour a tree is given
  is still what tells one kind from another. Lawns keep their own
  colour. To judge it, draw the street at mid-afternoon and compare the
  crowns with a photograph of street trees in sun, not with the last
  picture.
- What that does not do, so it is not a surprise:
  - A lamp past the nearest two still shines through walls. Which two
    cast changes as the camera moves, and a shadow fades in as the camera
    nears its lamp: it is whole once the lamp is a quarter nearer than
    the third nearest, and nothing where the two are equally far. So in a
    walk a shadow a few lamps off is faint or missing, and grows over a
    few metres; it does not snap. A still picture taken between two
    lamps can have a faint shadow for the same reason. For a shot that
    needs one shadow whole, stand the camera nearer its lamp, or light
    that one thing with a light of its own.
  - In a street's own `fittings` the pool casts the shadows and the spill
    casts none: a light that shines every way needs six pictures for its
    shadow, and with the spill casting them the two shadows a picture has
    would both be one lantern's. So the two nearest lanterns each cast
    one, and a picture of a street at night has a quarter fewer triangles
    to draw (measured: 42.7 million where it had 56.6).
  - The pool's shadow reaches 75° from straight down. Past that, high on
    a wall close beside the lamp, the pool is weak; a spill of your own
    that casts shadows covers it. Measured: on a house front 7 units from a lamp, behind a
    street tree, the unshadowed part of the pool is worth 3 levels of
    255; on a wall 2.5 units from the lamp it shows as a step in a
    shadow's edge about 2.8 up.
  - Nothing within 0.4 m of the light casts a shadow in it, or the lamp's
    own lantern would. For the pool that is the 0.4 m under the light, so
    the part of a thing standing beside the lamp that is higher than
    that casts none in the pool: behind a panel taller than the lamp and
    less than a metre from it, a band of the wall keeps some of the
    pool's light. A person, a car or a fence is below it and casts whole.
  - Draw with `--shadow-map-size 4096` for clean edges.

## Headlamps of what drives

A street's traffic has its lights with `lights dusk` on the `street`, `junction` or `streetGrid`, and four
outputs to wire: see
[the streets skill, Lights on what drives](../../constructive-3d-streets/references/life.md#lights-on-what-drives).
What the renderer does with them, and what to look for in a picture:

- **A dipped beam is worked out, not looked up.** The pattern of a spot that says `pattern` `dipped` is a
  formula in the shader of every lit surface. It costs no texture and needs no shadow, so thirty-two cars may
  each have one; and it is the same picture in software and on a graphics card.
- **On a dry road it is a soft pool.** A lamp at knee height lights the road at a glancing angle, and seen
  from ahead of the car most of what comes back is glint. Left alone that is a patch of pure white on the road
  before every oncoming car. The lamps' glint on dry asphalt is pressed (`ROAD_GLINT`): it grows ever more
  slowly, in the lamp's colour, so the pool is brighter toward the car and has no edge.
- **On a wet road it is the lamp's image, once.** A wet road mirrors the street, and a car's lit lamps are in
  that image: two bright marks under each car, drawn out toward the eye. The beam's own glint on the water
  would give the same lamp back a second time, as a blaze on the road larger than the lamp, so each dipped
  beam's glint is pressed on a wet road too, and on crossing paint and sidewalks wet or dry. Street lamps on a
  wet road are not pressed. If a picture shows a white blaze before a car, look for a surface that is neither
  flat nor road.
- **The eye and a car's lamps.** How used to lamps the eye is goes by the lamp light where it stands. An eye
  down in a dipped beam has all of it. Any other has a twentieth, from the road the beam lights
  (`DIPPED_AROUND`). That is enough for a camera in the driver's seat or following a car (within some fourteen
  metres of its lamps) to be wholly used to them: the street keeps its colours and the sky stays dark. And it is
  little enough that a car across the street leaves a walker's eye as the street lamps have it; one that
  passes close darkens the picture a little, by degrees, as passing under a street lamp does. A lamp also
  counts less and less toward the end of its range, so nothing changes all at once as a lamp comes within
  range.
  A car's tail lamps and brake lamps do not count at all: their places say `eye` 0, a lamp to be seen and not
  to see by. Give any light of your own that is a marker the same (`"eye": 0` on its place), or the whole
  picture darkens when it comes on near the camera.
- **Cars are not in the map of lamp pools.** That map is of lamps that stand still over the ground. Of the
  beams, the thirty-two nearest are lights and the two nearest cast shadows; a car further off is seen by its
  lamps.
- **Dusk.** A car's lamps come on together and with the first of the street's lamps (`chance` 0 on its places,
  `dusk` 0 on its lit meshes), wherever it has driven to. A street lamp goes by where it stands; a car cannot.
- **Checking a film.** Step through it at the frames where a car passes close to the eye and where one turns
  toward a wall. Look for: a pool that jumps or flashes white (the road sheen), the whole picture growing
  lighter or darker as a car goes by (the eye), and a beam that lights a house front above its ground floor
  (the level line). None of these should happen.

## Depth down a street at night

Clear night air shows the far end of a street as sharp as the near, and
a long street ends in a hard dark edge under the sky. A little haze
gives the blocks their distance:

```text
world haze density 0.004
world haze height 40
```

- Each block is paler than the one before it, and the far end goes into
  the glow low in the sky, whose colour the haze has.
- It is too thin to glow round a lamp or to dim the near street. From
  0.012 (mist) lamps begin to glow; see below.
- Leave it out for a view from above or across a short distance: there
  is nothing far off to separate.

## Lamps in fog and mist

Any `light` that is a point or a spot lights the haze about it. Nothing
is set: give the scene a haze (`include skies/fog.c3d`, or `world haze
density 0.05`) and its lamps glow.

- A street lamp has a soft glow that is brightest next to the lantern
  and falls away over a few metres.
- A headlight shining toward the camera glares, and hides the car
  behind it. One shining away from the camera hardly shows.
- A spot glows only in its cone, and fades to the cone's edge.
- Thicker haze is more glow: fog (0.05) a great deal, mist (0.012) a
  quarter of that, falling rain a trace, clear air none.
- The sixteen lamps brightest at the camera glow. A strong lamp across
  the street is kept before a weak one beside the camera. In a film a
  lamp comes into the sixteen from nothing and leaves the same way, so
  the fog does not jump as traffic comes and goes.

A car has its own lights. Ask for them (`set lights on`), make their
faces glow, and join one `light point` object to its `beams`: each
headlamp is a dipped beam, thrown down onto the road and stopping at the
horizon, and the little it spills every other way. Stand the object
where the car stands and it turns with the car.

```text
add /geo/car car
set shape sculpted
set lights on
add geo
name car
position 56 0 28.2
rotate 180 0 1 0
connect /geo/car/geometry /obj/car/geometry
add geo
name heads
position 56 0 28.2
rotate 180 0 1 0
emission 40 38 35 1
connect /geo/car/headlights /obj/heads/geometry
add light
name beams
position 56 0 28.2
rotate 180 0 1 0
light point
connect /geo/car/beams /obj/beams/points
```

(`light point`, not `light spot`: a spot object's own turn is its aim,
and it does not turn its places.)

- From ahead, in fog as in clear air, a dipped lamp is a bright lens
  with a small glow, and the two of a car are seen apart. The beam is
  seen from the side, going down to the road.
- A wide spot aimed level at the camera is a ball of light metres
  across in fog, with the car lost in it. Do not make headlights so.

How wide a glow is goes by how far its light has come through the fog.
Light sent on once by the fog has not gone far; what has been sent on
many times has. So a lamp a few steps from the camera sits in a small
halo and is itself seen, and a lamp far down the street is a wide soft
glow (`lampGlowShare`).

## The fog of a lit street

Fog over dark country is black at night. Fog in a town is lit by the
town: a veil the colour of its lamps, over the far end of every street
and on the sky. It is what gives a foggy street its depth: the near
houses dark and plain, the next paler, the far ones gone into the glow.

Nothing is set for it. It needs two things in the scene:

- a haze thick enough to see (`world haze density 0.012` and up);
- the town's lamps drawn as `lights` ("A town seen from far off",
  below), since the veil is their light in the air. A street with only
  `light` objects has halos round its nearest lamps and black fog
  between.

```text
world haze density 0.02
world haze height 80
world haze patches 0.8
```

- The veil is whole about a block off (fifty units at 0.02, the distance
  the eye sees into the fog) and no brighter beyond. Thinner haze is a
  thinner veil that builds over a longer way.
- An eye among the lamps has all of their light about it, however thick
  the fog. An eye outside the town sees the town's glow less by the fog
  between it and the town's edge.
- `world haze height` is how deep the fog is. From a street inside it
  the sky is the lit fog, with no stars.
- From the air the fog is the town's plan in light: bright along roads
  with lamps, dim over houses, dark over a park or the country. It is
  read from a map of the scene's `lights`, so a town drawn with
  `cityLights` has its main roads, its middle and its works in its fog.
  The deeper the fog, the wider each light is spread in it: 80 deep
  shows main roads, 45 deep shows streets.
- That is for a camera over the fog: from three times
  `world haze height` up it is the plan, below 1.2 times it is the veil
  of the street, and between them a part of each. A camera coming down
  into the fog goes from one to the other.
- `world haze banks 0.8` lays the fog in banks some hundreds of metres
  across. From the air that is thin places with the street lights sharp
  in them and thick ones that only glow. Patches are for the street:
  from well over the fog they count for a third.
- For a picture from the air a thicker fog reads better than the
  street's: `world haze density 0.05` at `height 80` is a sheet that
  glows, with the lamps themselves soft or gone. At 0.02 the lamps
  still show as points and the fog is a veil over them.
- Look down at it. At a low angle (under about fifteen degrees) the eye
  sees only the top of the fog, a few hundred metres over the lamps,
  where their light is spread wide: a soft glow over the town and no
  streets. From thirty degrees and steeper the roads show.
- `world haze wisps 0.7` makes it go by: shreds of fog a few metres
  across drift through each lamp's glow and across the veil at the far
  end of the street. A still shows a fog that is uneven across the
  street. A film shows it move, at walking pace: give the film at least
  six seconds. The wisps go by the scene's time, which is the frame
  over the frames to the second (`render --fps 24`). Leave it at 0 for
  a picture that has to match one drawn before.
- The colour is the lamps'. Warm lamps make a brown-grey fog, white ones
  a grey. `world haze color 0.75 0.86 1` is a cool sea fog over the same
  lamps: the fog between them blue-grey, the glow round each lamp still
  warm.
- A camera's exposure closes a little in it, as it does in any bright
  air: the pavement at your feet is darker in the picture than on a
  clear night.

Checked by: the same street with `world haze density 0.00002` should
show no veil at all; the sky in fog should have no arc or edge in it;
and the far end of the street should be about as bright as the fog
beside it.

## Fog in patches

Ground fog is not the same everywhere. `world haze patches N` (0 to 1)
makes it lie thick in one place and thin in the next:

```text
include skies/fog.c3d
world haze patches 0.8
```

- 0 is even fog, and the default. The `fog` sky says 0.5.
- At 1 the thinnest places are nearly clear and the thickest nearly
  twice the fog: one side of a crossing is lost and the other is seen.
- A patch is about 45 units across, and they go with the air, most of
  a patch's width in a minute: in a film the fog drifts.
- There is as much fog over all as there was. Patches move it about.
- It is seen in what the fog hides: houses, trees, and the lamps far
  down a street, one dimmer than the next. Seen from above through a
  fog a few metres deep there is little to see, as with even fog.
- It follows the land already: fog thins with height (`world haze
  height`), so low ground has more of it than high.

Checked by: the fog about a lantern should be brightest at the lantern
with no ring or edge; a headlight's glare should lean toward the side
the beam points; nothing should glow in clear air.

How it is worked out:
[The glow round a lamp near the eye](https://github.com/constructive-io/constructive-3d/blob/main/docs/SPEC.md#lights-seen-from-far-off).

## A town seen from far off

Past a hundred metres or so a lantern is smaller than a pixel and a lamp
lights nothing you can make out, but the lamp itself is still seen: as a
point of light. Draw the places as `lights`:

```text
add /geo/lampLights copy
set orient horizontal
connect /geo/city/lamps /geo/lampLights/points
connect /geo/lamp/points /geo/lampLights/geometry
add geo
name farLamps
emission 4 4 4 1
connect /geo/lampLights/lights /obj/farLamps/geometry
```

- `attributeSet`, `attributeRandom` and `copy` give `lights`. A street
  that gives `lamps` directly (a `streetGrid`) goes through an
  `attributeSet` to get it.
- `emission` is the strength, in the units of a `light intensity`: use
  the spill's (4), since that is what a lantern sends sideways. Each
  place's own `color` and `intensity` multiply it.
- Brightness goes by distance, the haze and the size of the picture. At
  1600 x 900 with a 62° view a lamp of 4 is a full bright dot to about 400
  units, two thirds as bright at 700, and a faint speck at 2,000.
- They come on at dusk by themselves and are off by day.
- Within about 60 units the point is gone and the lantern itself is what
  is seen, so the same lamps can have both.
- They light nothing. Keep `pools` and `spill` for the street the camera
  stands in.
- A window is a place with a `normal`: it is seen from in front and not
  from behind. For houses too far off to have glass, copy a few window
  places to the city's `sites` and light some at random with
  `attributeRandom` (`intensity` of 0 is a dark one). `emission 8 8 8 1`
  for windows.
- A far hillside of plain houses is dark without them and reads as
  empty. With them: lamps up every street, windows on the fronts and on
  the end walls that stand clear of a lower neighbour, and a few
  stronger, cooler lights where streets cross.

### The glow over a far town

Far lights light the sky over them, with nothing to set: each object's
lights are one dome of glow, brightest low down toward them and in their
colour. So the glow of a city seen from outside it is not the same all
round, and is whatever its lights are.

- Lower `world environment town` for a scene that draws its city's
  lights: `town` is the towns that are not in the scene, the same all
  round the horizon. With a town or a city in view: `town 0.5` or less.
  Standing in the city's lit streets: `town 12`. Among lamps the camera
  sees a fifth of the sky's own light, so that is a navy sky with a warm
  edge and a few stars, and a cool light from it on what the lamps do
  not reach. `town 40` is a paler sky and a brighter street; from a
  roof or a hill with no lamp near the camera, `town 40` is a city's
  sky as it was.
- More of a city than is built is its lights alone, and `cityLights`
  lays them out: houses, a middle with tall buildings, shops, works, the
  roads out and the houses beyond. See [city-lights.md](city-lights.md).
- By hand, for a few lights: `scatter` gives places, `attributeRandom`
  gives each a strength and a colour, and one geometry object draws
  them. A far light's strength is a `light intensity`: about 8 for a
  window, 20 for a road's lamp.
- The glow is low. It is brightest toward the town and a few degrees
  up, and gone overhead: five kilometres from a city the stars high up
  are as they are with no city.
- It is the lights' own colour low down and bluer the higher, as a
  town's sky is: amber over a far district of sodium lamps, navy
  overhead when the camera stands among the lights.
- Hazier air (`world haze density`, `world environment dust`) is more
  glow and dimmer lights. Clear air is sharp lights under a faint dome.
- The glow is in front of the land too: a hill beyond a town is paler
  than one before it.
- In fog there is no far glow: the fog takes it. A foggy night is lit
  by the lamps near the camera.
- Far lights are for lights far off. A lamp twenty units from the
  camera drawn as a far light is not seen as one (its fixture is what is
  seen at that distance), and a few of them are never a glow in the
  sky. For a car's headlight near the camera see "Lamps in fog and
  mist" above.

How it is worked out:
[Lights seen from far off](https://github.com/constructive-io/constructive-3d/blob/main/docs/SPEC.md#lights-seen-from-far-off).

## Lamps lighting the cloud from beneath

A layer with depth takes `lights`: points where the lamps under it are.

```text
connect /geo/town/lamps /geo/fog/lights
```

With a sky by name the fog is `/geo/sky-marine-1`:

```text
include skies/marine.c3d
connect /geo/town/lamps /geo/sky-marine-1/lights
```

- From the street the fog over a town is a dim ceiling the colour of its
  lamps. With no town it is black.
- From over the fog there is a soft patch where the town is: dimmer the
  thicker the fog, as wide as the town and the fog's height together.
  Where there are no lamps, over the sea, it stays dark. Streets are not
  seen through thick fog.
- It comes on as windows do, by how dark it is out.

The towns that are not in the scene (`world environment town`) light
cloud too, with nothing to connect: the base of every layer with depth
is lit from beneath, ten times as bright as that town's clear sky
overhead, in its lamps' colour. So over a city at night cloud is pale
and the gaps in it are dark, with stars in them: the other way round
from open country, where cloud is the dark part of a night sky.
`town 20` to `40` standing in a city's streets.
- `glow` on the layer is how strong, 1 as it comes and 0 for none. At 1
  the patch shows on a night with a thin moon or none. Under a full moon
  the fog top is far brighter, and it takes about 10 to show beside it.

Any points will do, so a city wider than the streets you draw can still
light its fog. Give places by hand or from a scatter, each with a colour:

```text
add /geo/districts attributeSet
set points [[0,0,0],[400,0,-300],[900,0,200]]
set attributes [{"name":"color","value":[1,0.74,0.46]}]
connect /geo/districts/points /geo/fog/lights
```

Points may be a list, a thing with `points` or `samples`, or a points
primitive. One that gives no `color` is the warm white of a street lamp.
Each point stands for the town about it as well as its own lamp: light off
the street, and the windows, signs and cars near it. Many points close
together make one broad patch; separate clusters make separate pools.

How it is worked out:
[A town under cloud](https://github.com/constructive-io/constructive-3d/blob/main/docs/patterns/README.md#a-town-under-cloud).
