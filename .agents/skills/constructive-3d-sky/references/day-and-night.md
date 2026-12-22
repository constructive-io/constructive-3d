# Day and night

The sky is the sky of a place at a moment. Give both and everything else
follows: where the sun is, how long twilight lasts, whether there is a
moon and what phase it has, which stars are up.

```text
world origin 37.7749 -122.4194 10
world timezone America/Los_Angeles
world datetime 2026-06-18T20:26:00-07:00
world sky on
world sky lighting on
world environment nishita
world sun on
```

| Command | Meaning |
| --- | --- |
| `world origin LAT LON [ELEV]` | Where the scene's origin is. Needed before `world datetime`. |
| `world datetime ISO` | The moment at frame 0, with `Z` or an offset such as `-07:00`. |
| `world timezone TZ` | A zone name for display. It does not change the moment. |
| `world timescale N` | World seconds for each scene second. 60 runs a minute a second; 3600 an hour. |
| `world environment nishita` | The sky worked out from sunlight in air. Needed for twilight, the moon and the stars. |
| `world sky lighting on` | The sky lights the scene and is mirrored by it. |
| `world environment air N`, `dust N`, `ozone N` | Thicker or thinner air, 0 to 10, 1 as it comes. |
| `world haze density N`, `world haze height N` | Haze near the ground: per metre at height 0, thinning over that many metres. |
| `world sun intensity N`, `world sky intensity N` | Multipliers. Leave them at 1 unless a sky by name sets them. |

## The day in moments

For San Francisco on 18 June 2026, Pacific daylight time. Use these to
pick a moment, and work out your own place the same way: it is the sun's
height that matters, not the clock.

| Time | Sun | What the scene is |
| --- | ---: | --- |
| 13:10 | 75° up | Midday. White cloud, blue sky, short shadows. |
| 17:30 | 33° up | Afternoon side light. Cloud and land show their form. |
| 19:30 | 11° up | Golden. Long shadows, warm light. |
| 20:26 | 1° up | Sunset. Rose on cloud tops, the sun's disc on the horizon. |
| 20:45 | 2.5° down | Low fog has cooled to blue; high cloud is still pink. |
| 21:45 | 12° down | The end of dusk. The brightest stars are out; lamps and windows are on. |
| 01:00, 19 June | night, no moon | The whole star field; the land nearly black. |
| 23:45, 29 June | night, full moon 20° up | Silver light, shadows, few stars. |

## What happens after sunset

Nothing is switched on. The sun's light goes, and what was always there is
seen:

- **Twilight.** The sky keeps its glow, lowest where the sun went.
- **The moon** is where it truly is, with its phase and the way its horns
  point. It is the scene's light once the sun has less left than it gives.
  A full moon high up is a quarter of a lux; a half moon a tenth of that;
  one that has set, nothing, and then nothing casts a shadow. Moonlight is
  given as it is seen: nearly without colour and a little blue.
- **With no moon** the only light is the glow of the air and of stars too
  faint to see one by one. The land is very nearly black, which is right.
- **The stars** are the 1,630 real ones of magnitude 5 or brighter in
  their places, and 6,800 fainter ones made from a seed. They turn about
  the pole with the hours. Each has its true light and colour, so nothing
  decides when one shows but the sky behind it: the brightest are out when
  the sun is six degrees down, the faint ones not until night, and a
  moonlit night has far fewer. Thin cloud dims a star; thick cloud, land
  and buildings hide it. The air dims and yellows a star low down.
- **The Milky Way, the two Clouds and two galaxies** are there with the
  stars, where they are in the sky, and need nothing written: the Milky
  Way is the summed light of every star too faint to draw (from the Gaia
  catalogue, by patch of sky), so it has its real dark lanes, bright
  clouds and warm centre; Andromeda and Triangulum are faint glows in
  their places. They are light in true measure, so the sky decides what
  shows: a dark moonless night has the band at two to five times the sky
  beside it; a moon, a dusk, a town's glow under cloud or thin cloud takes
  it away, and nothing has to be switched. To see it as a camera on a
  tripod does, fix the exposure open (`view exposure 4`); as an eye sees
  it the whole picture is dark and the band is a faint cloud.
  The reference is `docs/examples/sky-milky-way.c3d`
  (`docs/gallery/reference/sky-milky-way.jpg`).
- **Bright stars are bigger** by the veil an eye spreads round a point, so
  a constellation's chief stars stand out: in a picture 1,000 high with a
  60 degree view the Dog Star is 8 pixels across at half white, Rigel 5,
  Betelgeuse 6, a second-magnitude star 4 and a faint star 2. What is over
  white in a star is rolled off with its colour kept, so the brightest
  stay points when a picture is opened up. To find a constellation, work out where it
  is from the place and the hour (`celestialToScene` and `siderealTime` in
  the core give a direction for a right ascension and declination) and aim
  the camera there; Orion is due south and 50 degrees up from San
  Francisco at 21:30 in mid January.
- **The sky of a town** is one line, `world environment town N` after
  `world environment nishita` (or after a sky preset): how many dark skies'
  worth of glow the towns around put in the air overhead. 0 is open
  country and the default; 1 a village's edge; 5 a small town; 40 a city;
  100 the middle of a great one. Nothing else is set: the faint stars, the
  Milky Way and the galaxies go of themselves as the sky brightens, and it
  comes on with the lamps at sunset. Its colour is worked out and is not
  one colour: a dull navy overhead, blue-grey half way down, and the pale
  amber of the town's lights in the last few degrees over the horizon,
  eight times as bright there as overhead. More `world environment dust`
  brings the warm part higher up the sky. It says how large the town is that the scene stands in, which is
  mostly town the scene does not hold; the scene's own lamps and windows
  light the street and are set as `town-light.md` says. Counted in one
  1,600 by 1,000 view of the summer Milky Way: 790 stars standing clear of
  the sky with no town, 260 with `town 5`, 60 with `town 40`. A cloud
  under a town's sky is lit from beneath only where it is given the town's
  lamps (`town-light.md`); this setting is for the clear air.
- **Choose a night with no moon** for a dark sky: the moon is the real one
  for the date, and a half moon washes the Milky Way out. New moons in
  2026 fall near 18 January, 17 February, 19 March, 17 April, 16 May,
  15 June, 14 July, 12 August, 11 September, 10 October, 9 November and
  9 December.
- **A star's size in a picture.** A star is a point; it is drawn as a
  blur one pixel wide in a picture up to 1,250 pixels high, and the same
  share of a higher one. That is as narrow as stays steady: a narrower
  blur puts a star's light in one pixel when the star is at the middle of
  it and in four at a corner, so the stars shimmer as a camera turns and
  are unequal in a still. What follows from it:
  - **A small picture has fewer stars than a large one made smaller.**
    A star's light is shared by the sky one pixel takes in, and a small
    picture's pixel takes in more sky. A clear moonless field with 510
    stars standing 25 levels of 255 over the sky at 1,600 pixels wide has
    287 at 960 wide and 40 at 508 wide. The same 1,600-wide picture made
    508 wide afterwards keeps 248. So draw large and reduce; and beside a
    sheet of small pictures put a piece of the sky at its drawn size.
  - **The brightest stars are bigger, not brighter,** once they are past a
    picture's white: `view look film` spreads what is over white into a
    glow. Without it they are only as large as the blur.
  - **To check a moving picture,** turn the camera a quarter of a pixel a
    frame over 33 frames (a `lookat` on a null whose place is an `expr` of
    `$F`), follow each star from frame to frame, and read its brightest
    pixel. At 960 by 600 the faint stars change by 6 levels of 255 along
    the way and the middling ones by 9; the ten brightest keep their
    summed light within 2 in 100.

A scene's light after sunset is given as a camera that has followed the
dusk down has it, so that night is not simply black. See
[exposure-and-look.md](exposure-and-look.md).

## Do and do not

- Do change only `world datetime` to move through a day. Hold the cloud
  `seed`, the camera and the weather.
- Do pick the date for the moon you want: a full moon, a crescent or none.
- Do not add a light to stand for the moon, or paint stars on.
- Do not expect stars under a continuous layer of fog. From over it there
  are many.
- A sun put up by hand with `world environment elevation` is never below
  the horizon: such a scene has no night.

The whole account, with the numbers:
[the specification's World section](https://github.com/constructive-io/constructive-3d/blob/main/docs/SPEC.md#world).
