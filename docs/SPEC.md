# Constructive3D Specification

This specification defines frame evaluation, contexts, expressions, and the
node graph for `@constructive-3d/core` and `@constructive-3d/threejs`.

## Coordinate system and units

Constructive3D uses a **right-handed, Y-up** coordinate system, with **1 scene unit = 1 meter**.
In the local geographic frame defined by [`world origin`](#world),
**+X is east, +Y is up, and −Z is north** (so +Z is south).
Rotations and camera field of view are specified in degrees;
[expression trigonometry](#3-expressions) uses radians.
Viewed from a camera at negative Z looking toward positive Z, positive X
appears on the left.

## Scene files

A scene is a UTF-8 text file, conventionally named with the `.c3d`
extension. Write one command per line, with its operands separated by spaces
or tabs. LF and CRLF line endings are accepted. Blank lines are ignored, and
a leading colon is optional. A double-quoted word can contain spaces, for
example `include "shared lights.c3d"`. A `#` at the start of a word begins
a comment to the end of the line; a `#` within a word or quoted operand is literal.
Write at most one leading colon and close every quote. The tokenizer also
accepts repeated leading colons and treats the rest of a line after an
unclosed quote as part of that word. Quoting groups an operand but does
not stop a command or subcommand from recognizing it as a keyword.

### Text expansion

Expansion happens before compilation.

- `include FILE` inserts FILE's lines at that point in the same scene scope.
  Relative include paths are resolved from the file containing the directive.
  This is textual inclusion, not a [namespaced scene import](#scene-imports).
- `repeat N` … `end` expands a block a nonnegative integer number of times.
  Each `$i` in its lines is replaced with the zero-based iteration index
  (for example, `name ball$i`). Nested repeats use the innermost index
  inside the inner block. Each `end` closes the nearest open block.
- `define NAME PARAM …` … `end` defines a macro. A subsequent line
  `NAME ARG …` substitutes the arguments for `$PARAM` occurrences in the
  body. Arguments containing spaces are kept together. Definitions are
  available after declaration, including to the file that included them.
  Macro and parameter names use ASCII letters, digits and underscores.
  Duplicate definitions, reserved names, duplicate parameters, wrong
  argument counts and recursive calls are errors. To use a repeat index
  inside a macro, pass it as an argument.

For example, the following makes three spheres named `ball0` through
`ball2`. Substitution is textual, not an arithmetic expression.

```text
define ball NAME X
add sphere 0.4
name $NAME
position $X 0 0
end

repeat 3
ball ball$i $i
end
```

Expanded commands retain their source file and line for diagnostics.
`constructive-3d check scene.c3d` compiles a scene without rendering it and
reports source locations and diagnostic codes on failure. Frame evaluation
can report additional errors for values only known at runtime.

## 1. Contexts and names

**`/obj`** contains scene objects: geometry, cameras, lights, beams,
nulls (empty transforms), and curves. It also contains `projector`
nodes, evaluated separately from ordinary objects. Adding a camera after a sphere
does not attach it to the sphere. Selection and source order are conveniences
for authoring, not graph edges. Parenting, constraints, and parameter reads
are explicit relationships. In text, `parent CHILD PARENT` sets a transform
parent; `parent CHILD /obj` removes it. An empty `add geo` may be used as a
null; `add null` creates one explicitly.

**`/ch`** is the network of time-varying numeric channels. A channel node may
provide one or more named scalar output ports: file samples, procedural
signals, math or filter results, or audio features. This context contains
both ordinary channels and typed ramps and operators.
`load channel FILE` reads a `.chan` file with one port, `value`, or a
`.json` file with the named ports defined in §5. It makes the channel
node current for `name`; its values are not object parameters.
`add channel` creates a channel with one port, `value`, which must be
driven by `expr`. **`/sim`**
is reserved for future dynamic, potentially stateful systems; it does not
define a simulator or an implicit feedback mechanism.
**`/audio`** supplies frame-local audio features. **`/img`** samples image,
video, or frame-sequence sources at scene time. **`/geo`** builds
procedural geometry that `/obj` geometry objects can instance. Hosts can
register additional contexts for plugin nodes (§7).

A **context** locates a node's path, and decides which node types can be
added there: `/geo/buildings-data` can have any type registered in `geo`,
such as `tileSource`. A **stage** determines when evaluation runs; that
source has stage `geo`. [Node types](#node-types) says how a type is named. See the [context registry](#7-context-registry) for stage
ordering and host extensions.

| Form | Meaning |
| --- | --- |
| `/obj/hero` | A scene object. |
| `/obj/hero/tx` | The object's scalar parameter, before world constraints. |
| `/ch/music/bass` | Output `bass` of channel node `music`. |
| `tx`, `./tx` | Parameter of the expression's owning object. |
| `../hero/tx` | Parameter of a peer of the owning node; `..` means a path scope, not a transform parent. |
| `/ch/ramp` | Short for `/ch/ramp/value` if the node has exactly that one output. |

Paths are case-sensitive. Relative paths start at the owning node's path;
`.` leaves it unchanged and `..` removes one segment. A path must not
traverse above the root. A segment is nonempty and cannot contain a slash
or a control character, or be `.` or `..`. The compiler must resolve
references to canonical absolute paths and reject unresolved paths and
ambiguous shorthand. In command positions requiring an object or channel
name, a bare name is resolved in the respective context, not by relative
expression rules.

Explicit names are preserved and unique within their context. Unnamed
nodes use a type prefix and a 1-based counter in creation order, skipping
occupied names: `geo1`, `cam1`, `light1`, `beam1`, `null1`, `curve1`, `ch1`.
Setup starts with the default camera `Cam0` current. It does not consume a
counter. `select NAME` (or `s NAME`) selects an existing node; an unqualified
name that matches both contexts is ambiguous and must be written as an absolute path.
`name NAME` renames the current object or channel, but not an imported
node or a registered context node. Operands to `name` and `select` are literal
strings, never channel reads or expressions, whether quoted or unquoted.
A slash-prefixed operand to `select` is still a literal string: `select /obj/Deck`
resolves to the object named `Deck`. Quoting does not change that lookup.
For example, `name ch(1)` names the current node `ch(1)`. Dependency
references bind to the final names at compilation.

### Creating objects and typed nodes

| Scene command | What it creates |
| --- | --- |
| `add KIND [OPERANDS …]` | One object with an automatic name, or one expression-backed channel with `add channel`. Simple kinds include `geo`, `null`, `curve`, `light`, `camera` (or `cam`), and `beam`. See [scene primitives](#scene-primitives) for geometry kinds and their operands. |
| `add /CTX/NAME TYPE` | One named node of a type registered in that context, including ramps, channel operators, and host types. An initial `/` in the first tokenized operand selects this form. |

`TYPE` is a [node type](#node-types): `box`, `c3d::box`, `c3d::box::1`, or any
of these after `geo:`. Both forms make the result current. Neither creates a parent or a wire.
A typed geometry producer is not drawn by itself. In the ground example
from [buildings.c3d](examples/buildings.c3d), `/geo/ground` produces geometry,
`/obj/ground` owns placement and material, and `connect` wires the two:

```constructive-3d
add /geo/ground box
set width 60
set height 0.1
set depth 30
add geo
name ground
position 0 -0.05 0
diffuse 0.62 0.6 0.55 1
connect /geo/ground/geometry /obj/ground/geometry
```

### Node types

A node type is an **operator**. Its identity has four parts:

| Part | Example | Meaning |
| --- | --- | --- |
| context | `geo` | The network the operator is valid in. The node's path decides it. |
| namespace | `c3d` | Who owns the operator. `c3d` is Constructive3D's own; a third party uses its own, such as `acme`. |
| name | `buildingRow` | The operator, in camelCase. |
| version | `1` | Its behaviour, as a whole number from 1. It changes only when saved scenes would otherwise change meaning. |

Written in full, that is `geo/c3d::buildingRow::1`. A scene writes a type as

    [CTX:][NS::]NAME[::VER]

so each of these adds the same node to `/geo`:

    add /geo/row buildingRow
    add /geo/row c3d::buildingRow
    add /geo/row c3d::buildingRow::1
    add /geo/row geo:c3d::buildingRow
    add /geo/row geo:c3d::buildingRow::1

- The **path** decides the context. A leading `CTX:` only asserts it: `add /geo/x ch:lag`
  is an error, and so is `add /ch/x box`, because `box` is an operator of `/geo`.
- A **short name** is looked up among the operators of the node's own context. If two
  namespaces have it there, the scene must say which: the error lists them
  (`acme::lamp or bolt::lamp`). The order libraries were installed in never decides.
- Without a **version** the highest installed one is taken, and the saved scene records
  which. A version that is not installed is an error naming those that are.
- A type's package is not part of its name. The package a node came from is recorded
  with it when the scene is [stored](#2-storing-the-graph).

#### Libraries

A **library** is an installed package of operators, named as npm names it. A scene says
which it depends on, and may bind short names, with `use`:

| Scene command | Meaning |
| --- | --- |
| `use LIBRARY` | The scene needs this library, for example `use @constructive-3d/buildings`. |
| `use NS::NAME[::VER] as ALIAS` | `ALIAS` means that operator in this scene, whatever else has the name. |
| `use NS::NAME[::VER] from LIBRARY` | Take that operator from this library, when two installed libraries provide the same one. `as ALIAS` may follow. |

`use` holds for the whole scene wherever it is written, and cannot run in an `at`
event. A scene that imports another says each `use LIBRARY` the imported scene does. It names a library, never a file: a scene cannot make a host run code. The
host decides which libraries exist. It passes them as `CompileOptions.libraries`, and
a `use` of any other is an error that says what to install. Every Constructive3D host
(the command-line tool, the Three.js viewer, Blocks, the Blender exporter and photo
matching) allows the same libraries, those of `@constructive-3d/assets`, through
`hostLibraries()`, and installs them by default, so their operators need no `use`.

`include FILE` shares scene text, `import PATH as NAME` mounts another scene, and
`use LIBRARY` names operators to resolve against. They do not overlap.

An editor lists what can be added with `createContextRegistry(contexts).operators.complete(context, typed)`.
It returns the operators of that context whose name or qualified name begins with
what was typed, each with the text to insert (the short name where that resolves to
it, the qualified name where it would not), its `label`, `menu`, `description`,
`icon` and `library`. It resolves names exactly as compilation does.

### Command surfaces

| Surface | Use it for | Examples and limits |
| --- | --- | --- |
| `.c3d` source, compiled by `compileScene` or `constructive-3d check` | Authoring a full scene | Both `add` forms, textual expansion, scoped imports, channels, graph wiring, and timed events. |
| Graph editor, `applySceneCommand` | Editing one command at a time on a stored graph | `add` creates objects only. `select` accepts object names and absolute channel or context paths; `name` renames ordinary objects only. See [stored graph edits](#stored-graph-edits). |
| Three.js command palette | Controlling the viewport and forwarding edits when the host provides an editor hook | `camera lookat X Y Z` aims the viewport camera; `view camera NAME` switches the viewport to an existing scene camera. Neither authors a scene change here. Without an edit hook, `add` is unavailable. |

The [`@constructive-3d/parser` checker](commands.md) checks a limited set of
command signatures. It is not `constructive-3d check`, which compiles and
validates the scene graph.

In scene source, `camera lookat X Y Z` aims the current camera at a fixed
point. `lookat SUBJECT TARGET [START END]` aims a named object at a live
target each frame of the active range. `view camera NAME` selects the
authored render camera without changing either pose or the current selection.

### Scene imports

`import PATH as NAME` compiles another scene in its own scope and makes
the resulting transform root `/obj/NAME` current. Quote paths that contain
spaces. `PATH` is relative to the file containing the import statement,
including when that statement comes from an included file or a macro body.
Unlike textual `include`, an import doesn't share selections, macros, or
local names with the calling scene.

```constructive-3d
import "buildings/city hall.c3d" as east
translate 12 0 0
import "buildings/city hall.c3d" as west
translate -12 0 0
rotate 180 0 1 0
```

Each alias creates an independent instance. A scene's unparented objects
become children of its transform root; existing parent relationships and
animation are preserved. Host commands can address imported nodes by their
qualified paths, such as `/obj/east/roof`, `/ch/east/anim/value`, or
`/geo/east/shape/geometry`. Nested imports add another segment in each
context, for example `/obj/east/annex/roof`. An import does not replace the
host's view or world settings. A host can select an imported camera
explicitly with `view camera /obj/east/eye`.

Aliases are single path segments and cannot reuse an occupied namespace.
Missing files and cyclic imports are errors at the import statement. Imports
cannot run in `at` events. Relative texture and map paths in an imported
scene resolve from the file that authored them; built-in assets and URLs
are unchanged. Saved graphs preserve the nested subnets and their boundary
connections without requiring the original scene files to load them.

Use `include FILE` to share authoring text in the same scope,
`import PATH as NAME` to mount a separate scene, and `load channel FILE`
to read numeric samples without compiling another scene.

### Scene view

Setup accepts `view camera CAMERA` (also `view cam CAMERA`),
`view bgcolor R G B`, and `display none` (also `disp none`). These select
a viewing camera, set the background colour with three finite numbers, and
request scene-only display without editor overlays, respectively. The
camera must already exist, and may be named by its bare name or absolute
object path. Choosing a viewing camera does not change the current node.
The Three.js player uses this camera unless the host supplies a camera.
When no camera is selected, cameras in the host scene take precedence
over imported cameras.

An authored camera with no transform starts at the origin, looking along
local −Z with +Y up. Its default vertical field of view is 45 degrees, and
its near and far clipping distances are 0.1 and 1000 meters.
`add cam` (also `add camera`) creates a camera and makes it current. Use
`select Cam0` to edit the default camera instead. On the current camera, set the
vertical field of view with `fovy DEG`, the clipping distances with `znear N`
and `zfar N`, and the up direction for `camera lookat` with `up X Y Z`.

#### Lens, sensor and shutter

A camera is a pinhole with no lens effects until a command below asks for one.
Each applies to the current camera, is timed and animated as `fovy` is, and is
stored in a camera parameter of the same meaning.

| Command | Meaning | Parameters | Default |
|---|---|---|---|
| `focal MM` | Focal length in millimetres; sets the field of view. A later `fovy` takes it back. | `focal` | 0 (use `fovy`) |
| `sensor W H` | Width and height of the sensor in millimetres. | `sensorw sensorh` | 36 24 |
| `fstop N\|off` | Aperture as an f-number; a smaller number blurs more. | `fstop` | off (0) |
| `focus D` | Distance in metres, along the view axis, that is sharp. | `focus` | 10 |
| `bokeh BLADES [ROTATION [RATIO]]` | Shape of out-of-focus points: 0 (round) or 3 to 16 diaphragm blades, their turn in degrees, and an anamorphic ratio from 0.5 to 2 (above 1 is tall). | `blades bladeangle bokehratio` | 0 0 1 |
| `shutter DEG\|off` | Shutter angle from 0 to 360: the part of a frame the shutter is open, from the frame's own time. | `shutter` | off (0) |
| `streaks STRENGTH [COUNT [ANGLE [THRESHOLD]]]\|off` | Star-filter streaks from light brighter than `THRESHOLD` (linear radiance): strength 0 to 1, 2 to 16 streaks, the first turned `ANGLE` degrees. The glow round bright light is `view glare`. | `streaks streakcount streakangle streakthreshold` | off, 4, 0, 1 |

The picture uses the largest part of the sensor that has its aspect ratio, so
a focal length keeps the same view across the sensor's width on a wider
picture and across its height on a narrower one. `fstop` and `shutter` change
what is blurred, not how bright the picture is; `view exposure` sets exposure.

The camera snapshot's `optics` is present when any of `focal`, `fstop`,
`shutter` or `streaks` is set, and carries `focalLength`, `sensor`,
`aperture` (`fstop`, `focusDistance`, `blades`, `rotation`, `ratio`),
`shutter` and `streaks` for what is set. With a focal length, the
snapshot's `fovy` is that of the whole sensor height; a renderer derives the
picture's field of view from the focal length and the picture's aspect.

Blender Cycles traces the aperture and the shutter: motion of the camera,
of moving and deforming meshes and of instances is blurred between the frame
and the one after it, while lights, beams, and meshes whose vertex or instance
count changes are not. The last frame of a finite scene has no blur. Streaks
are added to the scene-linear light before `view glare`, and an EXR output does
not have them. Three.js draws depth of field and bokeh from the depth of the
picture, and streaks as screen passes, so it does not see behind what is in
front. It does not draw motion blur, and reports the
shutter as left out (`unsupportedOptics`).

Use `view transform standard|agx` to select the display transform without
changing the scene's lighting. Standard is the default; AgX compresses
highlights for display. The Blender CLI can override this choice with
`--view-transform standard|agx`.

Use `view look NAME` to say how the finished picture is graded. `none`
is the default: the picture is left as drawn. The other names are `film`,
`punchy`, `soft`, `warm`, `cool` and `mono`, each reusable in any scene.
`film` does what a camera and a colourist do: it meters the light in view and moves the exposure part of the
way toward a middle grey (a brighter one while the sun is low, whose light
is the picture, and a darker one once the sun is some degrees down, so dusk
is dusk and night stays night; after sunset the exposure may open further
and further as the light goes, six times by the end of dusk and twelve by
night, which shows a moonlit night and leaves one with no moon nearly black;
and by night part of the picture is what an eye in the dark sees of it,
without colour and a little blue, so that moonlight is silver, and less of
it where the eye stands among lamps, which it is used to: by the lamp
light at the eye, each lamp's strength over the square of how far off it
is, none of it lost at 0.02 and two thirds at 0.25 and over (`lampLightAt`,
`EYE_DARK`, `EYE_LIT`, `EYE_MESOPIC` in `@constructive-3d/threejs`), so a
street at night keeps the colour of its trees, its cars and its house
fronts and a field under the moon has none; the same measure dims the
night sky for that eye, to a fifth of itself among lamps (`EYE_SKY`), so
a camera that walks out of a pool of light into the dark of the block
has the street's shadows open and the sky stay a night sky; and it is never
closed further than leaves the brightest part of the picture white, so a view
filled with fog in the sun or with snow is white and not a middle grey),
balances the picture for a high sun (what the noon sun lights squarely comes
out white and the sky bluer than it measures, as on daylight film; none of
that is left by the time the sun is six degrees up, which is what leaves a
sunset its warmth), adds a
little contrast, rolls the brightest light off toward white and does not cut
it off (half by each colour, which lets the sun burn out, and half by the
brightest of the three, which keeps a sunset red), deepens dull colours more than vivid ones, warms the light
and cools the shadows when the sun is low, darkens the corners and sharpens.
It is done to the scene's light before the display transform, so it works
with either. It is `FrameSnapshot.displayLook`; the viewer and `render` apply
it (`createFilmLookPlugin` in `@constructive-3d/threejs`), and a renderer
that does not know it draws the picture ungraded.
The meter reads all of the picture: the mean of the log of its light in each of 256 by 256 small parts
(`FILM_METER_FINE`), sixteen places in each, summed into eight by eight (`FILM_METER`) that count for more toward
the middle. Nothing is carried from one picture to the next, so a frame drawn by itself is the frame of the film,
and the exposure of a film moves only as its view does. (`filmExposure` is the same sum for a reader that has the
readings, and a look made with `exposed` is told the exposure of each picture it draws.)

Use `view exposure auto|STOPS` to fix the exposure. `auto` is the default:
the film look meters each picture, and a scene with no look is shown as its
light is. A number of stops, from -12 to 12, is a fixed exposure in place of
the meter: the scene's light times two to that power, `0` being the light as
it is given, with or without a look. It is for comparing one moment with
another, where a meter would hide what the light did: two pictures either
side of sunset at the same exposure show how much light went. (After sunset
a scene's light is already given as a camera that has followed the dusk has
it, by `nightGain` in `@constructive-3d/threejs`: for a truly fixed camera
between two moments after sunset, give the later one fewer stops by the
ratio of their gains.) It is `FrameSnapshot.displayExposure`; the viewer and
`render` apply it (`createExposurePlugin`, or the film look's own).

The other looks are fixed grades (`LOOK_GRADES` in `@constructive-3d/core`);
a value they do not name is neutral, and they do not meter the picture:

| Look | Grade |
| --- | --- |
| `punchy` | contrast 1.25, saturation 1.15, vignette 0.2 |
| `soft` | contrast 0.85, saturation 0.9 |
| `warm` | temperature 0.35 |
| `cool` | temperature −0.35 |
| `mono` | contrast 1.15, saturation 0, vignette 0.25 |

Use `view grade KEY N` to set one value of the grade. It replaces that value
of the named look and keeps the rest, and with `view look film` it is applied
after the film look. `view grade none` clears the authored values.

| Key | Range | Neutral | Meaning |
| --- | --- | --- | --- |
| `contrast` | 0.5 to 2 | 1 | spread of brightness about the middle grey, 0.18 |
| `saturation` | 0 to 2 | 1 | strength of colour; 0 is black and white |
| `temperature` | −1 to 1 | 0 | toward blue below 0, toward amber above |
| `tint` | −1 to 1 | 0 | toward green below 0, toward magenta above |
| `vignette` | 0 to 1 | 0 | how much the corners are darkened |

Use `view glare auto|AMOUNT [THRESHOLD]` for the glow a lens gives bright
light. `auto` is the default and leaves it to the renderer (the three.js
viewer blooms under `world environment nishita`; Blender adds none). An
amount from 0 to 1 replaces that, and 0 turns it off. Light above the
threshold glows; it is scene-linear and 1 by default.

A picture is worked out in this order: the camera's streaks and then glare on
the scene-linear light,
exposure and the film look, the grade (`gradeColor` in
`@constructive-3d/core`), then the display transform. The grade is
`FrameSnapshot.displayGrade`, with the look's values and the authored ones
resolved together, and glare is `FrameSnapshot.displayGlare`.

Use `view pass NAME...` to name the render passes a linear EXR carries beside
the picture: `depth`, `normal`, `position`, `albedo`, `diffuse-direct`,
`diffuse-indirect`, `glossy-direct`, `glossy-indirect`, `transmission-direct`,
`transmission-indirect`, `emission`, `environment` and `ao`. `albedo` is the
surface colour, one pass each for diffuse, glossy and transmitted light; a
metal's is all in the glossy one. A later
`view pass` replaces the list and `view pass none` empties it. They are
`FrameSnapshot.renderPasses`. A path tracer that writes EXR
(`constructive-3d-blender -o frame.exr`) writes them; PNG output and the
three.js renderer have none. An EXR holds scene-linear light from before
glare, exposure, look, grade and display transform.

The last setting of each kind wins (for `view grade`, of each key). Core preserves authored settings as
optional `CompiledScene.view` metadata; the camera is stored as its final
canonical object path. The authored camera path, display transform, look,
exposure, grade, glare and passes survive storage; background colour and overlay
settings are not stored. An authored
transform is also available as `FrameSnapshot.displayTransform`. These commands
do not affect the evaluation graph and are not allowed in timed events.

### World

A scene may anchor its local frame to the Earth and carry a sun and sky.
Setup accepts:

| Command | Meaning |
| --- | --- |
| `world origin LAT LON [ELEV]` | WGS84 latitude and longitude in degrees and ellipsoid height in metres (default 0) of the scene origin |
| `world datetime ISO` | ISO 8601 date-time at frame 0, with `Z` or a `±hh:mm` offset; requires `world origin` |
| `world timezone TZ` (also `world tz`) | IANA zone name for host display; it does not change `datetime` |
| `world timescale N` | world seconds per scene second (default 1; 60 runs a minute per second) |
| `world sky on\|off`, `world sun on\|off` | whether a renderer draws the sky and the sun light (default on) |
| `world sky intensity N`, `world sun intensity N` | sky fill and sun (or moon) light multipliers, `N >= 0` (default 1); sky intensity 0 keeps the sky visible but lights nothing |
| `world wet N` | how wet the ground is, from 0 (dry, the default) to 1 (after rain, with water standing in it). A renderer may draw what lies flat darker and with a sheen, and as a mirror where water stands. The three.js renderer does, for every surface it draws finely: ground dries in patches (soaked at 1, about half of it wet at 0.5, a few dark places at 0.2); water stands in hollows and in the tracks tyres have worn in a road; what soaks water up (a road, concrete, bare wood) goes much darker than what sheds it (paint, metal); and the film of water is smoother in one place than the next, which draws a lamp's light out along a wet road in streaks. One that does not is right to draw it dry |
| `world wet mirror <height>` | wet ground at that height mirrors what stands on it: walls, lit windows, headlamps, the lenses of signals, as well as the sky and the lamps. `world wet mirror off` (the default) leaves wet ground mirroring the sky and the lamps alone. It needs wet ground to show (`world wet` or `world rain`), and one height: a level street. A renderer may draw it; one that does not draws the ground as `world wet` alone says. In the three.js renderer it is the scene drawn once more for each picture: see [wet ground that mirrors the street](#wet-ground-that-mirrors-the-street) |
| `world rain N` | how hard it is raining, from 0 (not at all, the default) to 1 (a downpour). A renderer may draw it. The three.js renderer does: the drops as short streaks, each as long as a drop falls while a shutter is open, no two alike (each drop has a width of its own, many small and few large and larger the harder it rains; a wide drop falls faster, so its streak is longer, and is brighter; a small one goes further with the wind, so they do not all lean one way) and seen as a camera sees them (the nearest wide and soft, out of focus; further off thin and bright; far off a dot wide and fainter with distance), lit by the scene's lamps near them (most where the lamp is beyond the drop, since clear water sends light on the way it was going) and a little by the sky; the air thicker for it; the ground wet (as `world wet` 0.7 in any rain, to 1 in a downpour); and rings on standing water where drops fall. It does not make cloud: give it a sky. The drops move with the scene's time |
| `world sky lighting on\|off` | illuminate and reflect the rendered sky as an environment instead of using approximate sky fill (default off) |
| `world environment hdr ASSET`, `world environment nishita`, `world environment off` | choose an equirectangular Radiance `.hdr` / OpenEXR `.exr` asset, a physical Nishita atmosphere, or the ordinary sky (default) |
| `world environment intensity N` | scale environment illumination and reflections, `N >= 0` (default 1); 0 leaves the visible background unchanged |
| `world environment rotation DEG` | rotate an HDRI clockwise viewed from above, or set the Nishita sun's azimuth clockwise from north (default 0) |
| `world environment elevation DEG` | Nishita sun elevation in `[0, 90]` degrees without a geographic sun (default 30) |
| `world environment altitude M` | Nishita observer altitude in `[0, 60000]` metres (default 0) |
| `world environment air N`, `world environment dust N`, `world environment ozone N` | Nishita density multipliers in `[0, 10]` (default 1 each) |
| `world environment town N` | the light of the towns around in the air after dark: how many times a dark sky's own glow it adds overhead, `[0, 1000]` (default 0, open country; 1 a village's edge, 5 a small town, 40 a city, 100 the middle of a great one) |
| `world environment ground R G B` | optional Nishita lower-hemisphere colour in linear RGB, each channel in `[0, 1]`; no override by default |
| `world haze density N` | scattering coefficient per metre at height 0, `N >= 0` (default 0, clear air; night lasers read well at 0.005 to 0.02) |
| `world haze color R G B` | scattering albedo, linear RGB, each `>= 0` (default 1 1 1) |
| `world haze anisotropy G` | Henyey-Greenstein phase `g`, `-1 < G < 1` (default 0.7, forward: shafts glow brightest looking toward their source) |
| `world haze height N` | exponential falloff height in metres, `N >= 0`; density at height `y` is `density × exp(−y / N)`, and 0 keeps it uniform (default 0) |
| `world haze patches N` | how uneven the haze is over the ground, from 0 (the same everywhere, the default) to 1 (thick in one place and nearly clear in the next). A renderer may draw it. The three.js renderer does: along each line of sight there is more of the haze or less, by where the line goes, in patches about 45 units across that go slowly with the scene's time; over all there is as much haze as there was. It is seen in what the haze hides: one house lost and the next seen, and of the lamps far down a street one dimmer than the next |
| `world haze banks N` | how far the haze lies in banks, from 0 (none, the default) to 1. A renderer may draw it. The three.js renderer does: banks about 900 units across with lesser swells of 300 in them, thick in one and thin in the next, that go with the scene's time as the patches do. Patches are a street's unevenness, block to block; banks are what a fog shows an eye in the air, and what a street is in for a while and then out of |
| `world haze wisps N` | how far the haze goes by in wisps, from 0 (none, the default) to 1. A renderer may draw it. The three.js renderer does: shreds about six units across, flatter than they are wide, with lesser shreds in them, thick and thin, that the air carries along as it does the patches and that rise and change as they go. They are seen where a lamp lights them and as a veil that is never the same twice over the far end of a street |

The last setting of each kind wins. Like `view`, these are setup only and
are not allowed in timed events. Core preserves them as
`CompiledScene.world` and stores them in the `@scene` settings node, so
they survive the storage round trip.

With sky lighting on, `world sky intensity` scales illumination and
reflections but not the visible sky. `world sky off` disables both sky
visibility and this environment contribution. Explicit lights and the
automatic sun remain independent of environment lighting. Three.js
prefilters the underlying sky gradient for image-based lighting; Cycles
uses it as a sampled world shader.
Cycles traces the sky's natural occlusion in this mode. To add stronger
contact shading, `ao on` also darkens mesh base colours near occluders
within `ao radius`, with `ao strength` controlling how much the colour
darkens. `ao off` leaves only the traced shading.
Cycles tests geometry for this effect: a fully transparent mesh is
excluded, but haze boundaries can still occlude surfaces within range.

An explicit environment replaces both sky fill and gradient lighting
regardless of `world sky lighting`. `world sky off` hides its camera
background without disabling light or reflections. HDRI assets may be local
paths (relative to the scene for the Blender and Constructive3D CLIs) or HTTP(S) URLs. Browsers
resolve paths relative to the viewer page unless the host supplies an asset
loader; cross-origin URLs need CORS. Three.js loads HDRIs asynchronously
and prefilters them for reflections. It uses an analytic sky gradient
while loading and if loading fails.

Three.js works the Nishita sky out, as Cycles does: sunlight followed through
an atmosphere of the Earth's size, scattered by air (`air`), by haze (`dust`)
and thinned by `ozone`, seen from `altitude`. One picture of that sky is the
backdrop, the light that falls on the scene and what its surfaces mirror, and
the sun light takes the colour and strength the same air leaves it: white and
strong at noon, amber and weak at the horizon. After sunset the sky keeps its
twilight, and then it is the night of the scene's place and date.
The picture is worked out again only when the sun, the moon or the air changes.
`Constructive3DWorld.atmosphere` gives a host the picture and the light.

A scene's light is in the units a camera set for daylight gives: the noon
sun is 1.8, 55,000 lux to the unit. Kept to after dark, night would be
black, as it is to a camera left at its noon setting. So after sunset the
light is given as an eye or a camera that has followed the dusk down has
it: a lux is worth more and more as the sun goes down, by the sky's own
twilight, until the night's own light stops it. That is sooner the brighter
the night. Under a full moon a lux comes to be worth about 1.4 units, and
the moon is 0.3, a sixth of the noon sun. An eye follows the dark only part
of the way, so a night with a hundredth of the light is given a tenth of
it: with no moon a lux is worth 14 by the time the sun is eighteen degrees
down, and starlight is dark beside moonlight and can still be seen by.
Everything the night has of its own is put through that one number
(`nightGain`, by the sun's height and `nightLux`), so the moon, the stars
and the glow of the air keep their true strengths beside one another at
every moment, and nothing is switched on:

- **The moon** is where `world.moon` says, with its phase. It is the light
  once the sun has less left than the moon gives, which is when the sun is
  two degrees down and either is a hundredth of what the sky still has. A
  full moon high up is a quarter of a lux; a half moon a tenth of that; a
  crescent four days old a hundredth; a moon that has set, nothing, and
  then nothing in the scene casts a shadow. Its light comes through the
  same air as the sun's and is dim at the horizon, and it is given as a dim
  light is seen, with most of its colour gone and the rest a little blue:
  moonlight is silver. A moonlit sky is
  the same air lit by the moon: blue, brightest round the moon, with some
  fifty times the light of the sky of a night without one, which is seen
  as four times as bright. The moon itself is drawn as a ball
  half a degree across lit from where the sun is, so its phase and the way
  its horns point are worked out. A cloud is in the moon's light once the
  sun has left its own height, which for high cloud is later than for fog.
- **With no moon** the sky is the glow of the air and of the stars too faint
  to see one by one, two ten-thousandths of a lux to the steradian, a little
  brighter toward the horizon. That is all the light there is: two
  thousandths of a lux on the ground, a hundredth of a full moon's.
- **The stars** are the 1,630 of the Bright Star Catalogue of magnitude 5 or
  brighter, in their places, and 6,800 fainter ones down to magnitude 6.5
  made from a seed. They turn with `world.sidereal` about the pole. Each is a
  point with its true light (2.54 millionths of a lux at magnitude 0, a
  hundredth of that five magnitudes on) and its colour, shared out over the
  small blur a lens makes of a point: one pixel wide (its standard
  deviation) in a picture up to 1,250 pixels high and 0.8 thousandths of
  the height of a higher one. (No narrower: under a pixel a star's
  brightest pixel changes by two fifths as the star crosses from the middle
  of a pixel to its corner, and the stars of a turning camera shimmer; at a
  pixel it changes by a fifth, and all the star's light is in the picture
  wherever the star is.) Nothing decides when a star shows but
  the sky behind it and what a lux is worth: the brightest are out when the
  sun is six degrees down, the faint ones not until night, and a night with
  a moon has far fewer than one without. The air dims a star the lower it stands, the blue more than the red,
  and so do the scene's haze and the mist over a layer of cloud. They are
  drawn just after the sky, so land, buildings and cloud are in front of them:
  thin cloud dims a star and thick cloud hides it.
- **A bright star is bigger than a faint one**, though both are points, by
  the veil an eye spreads round a point of light: ten over the cube of the
  angle from the star and five over its square (degrees; candelas to the
  square metre for each lux), from a tenth of a degree out, drawn two and a
  half as strong again because a picture of the sky is looked at smaller than
  the sky. The veil has its share of the star's light and the sharp image the
  rest, so each star has its whole light and no more. A first-magnitude
  star's veil is brighter than a dark sky for a fifth of a degree round it;
  a faint star's is nowhere brighter than the star. It is what makes a
  constellation's chief stars stand out from the field. What is over white
  in a star's image is taken in less and less, up to four whites and with
  its colour kept, as an eye and a film take it: the brightest stars stay
  points, and an orange one stays orange.
- **The faint light of the sky** that is not the air's is drawn with the
  stars and turns with them:
  - the stars too faint to draw one by one, summed by patch of sky from
    the Gaia catalogue (every star fainter than magnitude 6.5, 1.8 thousand
    million of them; 196,608 patches 0.46 degrees across; a byte to the
    patch, and a colour index to each of 12,288 coarser ones). That is the
    Milky Way with its dark lanes, its bright clouds and its warm centre,
    and the two Magellanic Clouds, in true measure: 27 tenth-magnitude
    stars to the square degree at the poles of the Milky Way, some hundreds
    along it, over a thousand below its centre. A dark sky's own glow is
    measured far from the Milky Way and has the first 27 in it already, so
    only what is over that is added, and a third as much again for the
    starlight the dust between the stars sends on. Its colour is told from
    the sky's usual by half as much again as it measures;
  - the galaxies an eye can find that are not in that sum, Andromeda and
    Triangulum, each a glow falling off evenly from its middle with its
    true place, size, tilt and whole light.
  Like a star it is dimmed by the air, the haze and the mist, hidden by
  cloud and land, and worth what a lux is worth: by day and under a moon
  it is there and is not seen. It is not drawn at all until a lux is worth
  a twentieth of a unit.
- **A town's sky** (`world environment town N`) is never dark: its lamps
  light the air over it, from when they come on at sunset. Overhead the
  glow is `N` dark skies' worth. It has two colours, from the two things
  in the air that send the light back. The air itself sends back blue far
  more than red, so overhead, where the line of sight is short in it, a
  town's sky is a dull navy and not the amber of its lamps. The haze that
  lies low over a town (`TOWN_HAZE`, times `dust`) sends on every colour
  alike, and the line of sight is all in it along the horizon: there the
  glow is the pale amber of a town's lights together. Between is a
  blue-grey. It is twice as bright thirty degrees up as overhead, four and
  a half times ten degrees up and eight times along the horizon, with no
  step anywhere (`townSky` gives the three colours at a height, `townGlow`
  how bright that is). More `dust` brings the warm part higher. An eye
  under it is used to more light (a
  quarter of the town's sky light is counted with the night's own), so a
  lux is worth less there. Nothing is done to the stars: the faint ones,
  the Milky Way and the galaxies are still there in true measure and are
  lost in the brighter sky, a small town keeping some hundreds of stars
  and a trace of the Milky Way overhead and a city a few dozen. An eye in
  the dark sees the glow grey; a picture opened up as a camera's shows it
  navy over amber.
  A cloud over such a town is lit from beneath: the base of every layer
  with depth has the town's glow overhead ten times over (`TOWN_UNDER`,
  `townUnder`), in the amber of street lamps, from when the lamps come
  on. Under a city cloud is the pale, warm part of a night sky and the
  gaps are dark and blue.
  Among lamps the night's own light in the sky is dim: an eye in a lit
  street is used to a thousand times the night sky's light. Once the sun
  is thirteen degrees down, an eye wholly used to lamps is drawn a fifth
  of the sky's own light, of its stars and of the glow of far towns
  (`EYE_SKY`, `skySeen`; none of it is taken while the sun is less than
  six degrees down, and none from an eye in the dark). The haze, which is
  the sky's colour, goes with it, and so does a cloud, which has nothing
  at night but the sky's light, the moon's and the towns' on its base:
  drawn whole, it stood many times brighter than the sky between the
  clouds. What the sky lights is lit as it was,
  and the light a lamp makes in the haze round it is not dimmed. Nothing
  is done to the stars' own measure: the same stars are there, fainter.

A sky that is not worked out keeps its made-up stars. (A sun put somewhere
by hand with `world environment elevation` is never below the horizon, so
only a scene with a place and a date has a night.)

Under that sky a mesh marked `sky` (a `clouds` layer) is lit and not painted.
Its image says how much cloud there is. From that the renderer works out how
thick it is, breaks its edges into billows finer than the image, shades its
thin parts by its thick ones toward the sun, brightens an edge that has the
sun behind it, lights it with the sun as it is at the cloud's height and with
the sky above, and fades it into the haze at the horizon with distance. The
image's own colours stay its kind's: white cumulus, the slate of a storm.

A layer's image repeats, and the layer reaches tens of repeats each way.
A layer without depth (cirrus) is read so that the image is never seen
twice: the sky is cut into squares smaller than a repeat, three times
over, and each square reads the image from a place of its own, a place
being mostly of the square it is nearest the middle of. The image is not
turned, since the strands of a cirrus all lie one way. (A layer with
depth is read a little way off by an amount that wanders, turned over
some stretches, and thinned over others.)

A sheet of falling ice (a mesh with `ice`, below) is not drawn from its
image. Ice forms at the sheet's height where `ice.sources` has cloud,
and falls. The wind under it is slower, so ice that has fallen a share
*f* of `ice.fall` lies *f*² of `ice.trail` from where it formed, turned
by *f* of `ice.veer`, and *f* of the fall lower; and there is
√*f* · (1 − *f*)^0.7 of it, which is most a third of the way down. The
renderer follows each line of sight down through the fall in 40 steps
and asks, at each height, whether ice formed where the ice there would
have come from. So a cell of ice is a tuft with a tail: seen from
underneath, dense under the cell and drawn out finer and finer; seen
from the side, hanging and hooked, because the tail's far end is lower
than its head. The sources are read no finer than two steps are apart,
so a trail is smooth to its end. Where the ice has been drawn out it is
in strands, finer than an image can hold (27, 78 and 230 units across,
none finer than a pixel of the picture), which lie the way the trail is
seen to run: thirty-two fixed patterns of strands, each lying its own
way, of which a place has the two nearest. Ice spreads as it falls, so
the strands are finest under the cell, run together into broader ones
further down the trail, and at its far end are a veil with hardly a
strand in it; and over one stretch of sky most are broad, over the next
most fine. A fifth of the ice is in no strand: between two strands the
sky is never quite clear. Where the way the ice runs is not steady from
one pixel to the next, as under a cell where it has hardly begun to
fall, there are no strands. How much light it stops is
4.5 times the layer's `density` for a fall full of ice seen from
underneath, and more seen at a slant, as any level cloud is.

A layer with depth is lit as thick cloud is. Cloud is water and takes up
no light: all that goes in comes out, most of it scattered many times.
At each place the renderer finds how much cloud lies toward the sun and
how much away from it, as optical depths (a heap stops a thirtieth of the
light in a metre; a level layer three tenths of that). From those come
three parts of the sun's light. Light scattered once goes mostly straight
on: it is the silver edge of a cloud with the sun behind it. Light
scattered a few times still knows where the sun is, and models the
cloud's knobs and creases; it still leans the way it was going too, half
as much with each scattering, so cloud looked at toward the sun is
brighter than the same cloud looked at across it, and the top of a fog
glows under a low sun. Light scattered many times soaks through as
heat does through a wall: of what falls on a cloud `1 / (1 + k tau)`
comes out of its far side (`k` 0.09 for a level sheet, 0.17 for a heap,
which leaks light from its sides), and that is all that reaches the base.
So a heap is white above and on its sunward side and grey beneath, and
the thicker it is the darker its base. To that are added the sky's light,
most at the top of the cloud, and the light of the sunlit ground under
it. The sun on a cloud is the colour the air has left it: white at noon,
and at sunset a little paler than the sun itself. And it is the sun as
it stands at the cloud's own height. Near sunset that is a great deal:
fog lying on the sea is in light that has come the length of the lower
air and is red and weak, a deck three kilometres up is in orange, and
ice nine kilometres up is still in gold. A sunset's layers are each
their own colour.

A layer deeper than 2000 units is one of great heaps (wholly so from
2800), and a great heap is not a small one stretched tall. A small heap
is a lid over its image, so high over each place; stretched to several
kilometres that is a cone, with flutes down its sides wherever a billow
moved the lid. A great heap is shaped by how far inside it a place is,
in units, every way at once. Three things say so. Its image's outline,
which draws in by a quarter of the climb, so that the cloud stands on a
base broader than its shoulders. A dome: the image blurred broadly is a
hill over each cloud, highest where the cloud is broadest, and less and
less of it is left as the level rises, beginning from what the hill
comes to at a cloud's outline, so the cloud draws in from its base up
and rounds over, about as tall as it is broad. And its base, which is
level. Any cloud of the image is at least a low rounded mound: the
small heaps beside a great one and between them.

Neither the outline nor the hill is a distance as it comes: each rises
steeply in one place and hardly at all in another, and a billow added
to it moves the cloud's skin a little where it is steep and tears
pieces off where it is not. Each is divided by how fast it rises, found
from the image a little to the east and a little to the south, which
makes of it a distance in units, and the way it rises fastest is the
way in. (So the blurred image is kept finely, not in 256 steps, or the
side of a cloud would be facets.) Where one of the three takes over
from another they are run together over some hundreds of units.

Billows move the skin out and in by so many units. Each is read where
the cloud's skin is nearest, half way back to the place asked about, so
it is nearly the same along a line through the skin: it moves the skin
and leaves no piece of cloud out in clear air and no hole inside. They
come in three sizes, each standing out in proportion to its breadth,
over surges a kilometre or so across; there are none at the base. The
base is ragged by some tens of units and the cloud's sides turn in to
meet it, as the underside of a cushion does. The skin is crisp where
the cloud is growing, toward its top; in other places it thins away
into the air over a couple of hundred units.

A great heap's middle is a line that leans and wanders as it climbs,
each its own way. It is one wherever it stands: how much cloud there is
over one stretch of country and the next changes how many small heaps
there are and how big, by a great deal; it moves a great heap's height
by little.

The light finds a great heap with its largest billows on it, so that
one billow shades the next: without that its sunward side is one white
sheet. The way toward the sun is cut into six stretches, each longer
than the last and the same on every line of sight, and the cloud is
asked about once somewhere along each; they reach no further than suits
a heap 1500 units deep, however deep the layer. And the sky's light on
any heap is dimmed by how much cloud is overhead, not by how much lies
toward the sun: the side of a cloud away from a low sun has the whole
cloud between it and the sun, and open sky above it.

Heaps stand on one level, where rising air cools to its dew point: a
base wanders from it by a sixth of a shallow layer's depth and never by
more than some 85 units, however deep the layer. A cloud comes in at
its base, and goes out at its top, over 150 units at most.

What a layer is inside can be looked at. `constructive-3d render` with
`--cloud-cut` draws, in place of the picture, a cut through the scene's
layers: white where the cloud is thickest and black where there is
none. Four numbers are a level cut (its height, its middle's x and z,
and how far it reaches each way, north at the top); six are an upright
one (from x, z to x, z along the ground, and from a level up to a
level). It is how much cloud the sky's shader finds at each place, with
nothing of light in it. It is no part of a scene.

Clouds shade the ground. Before each picture the renderer makes a map
of how much of the sun's beam (the moon's, by night) gets down to each
place on the ground round the eye: the beam is followed up from the
ground toward the light through every layer, and the cloud it meets on
the way is added up, as much as the sky's own shader finds there, so a
shadow has the outline of the cloud that casts it and lies further from
under it the lower the light is. Every lit material has that light, and
no other, dimmed by the map; a place above the ground is in the shade of
where its beam comes down, a place above the lowest cloud's base is in
none, and past the map's edge the light is what gets down on the whole.
The map covers 9000 units each way and four more for each unit the eye
is above the ground, up to 48000. What a cloud scatters down is not
lost: it is in the light of the sky the scene is lit by, so the ground
under a full deck is dim and grey and has no shadows on it. The map is
made again only when a layer, the light or the eye's place changes.

A layer with depth is the same layer from any height. The renderer
walks each line of sight from where it comes into the layer to where it
leaves: up from the base for an eye under it, down from the top for an
eye over it, and from the eye itself for one inside it, where the cloud
is all round and is drawn in front of everything. So one `clouds` node
is the sky over a street, the heaps beside an aircraft and the floor of
cloud under it; nothing else is made or kept for the view from above.

The walk ends at the first solid thing, where that is nearer than the
layer's far side. A hill standing in fog is not cut off level at the
fog's top, as land is by water: its slope goes down into the fog and
pales as it goes, by how much fog lies before each part of it, and the
fog that is behind the hill is not seen at all. For this the scene is
drawn once more before a picture taken from over such a layer or inside
it, without its sky, for its depth alone, at the picture's size (its
shadows are drawn with that and not a second time). From inside a
layer, what is near is clear and what is far is lost.

It is the same from under a layer. A hill with its head in a fog, or a
tower, stands up through the fog's base: from the street below, the
part of it under the base is clear, the part over it pales into the fog
from the base up, and a ridge that lies behind the fog is not seen
against it. The layer is drawn where its base is, so what stands up
through the base is behind the base there, and the walk ends at it as
it does from over the layer. The scene is drawn for its depth before
such a picture only where something solid (`solidTop`: the top of a
mesh's box where it stands, of whatever writes depth) reaches over the
base of the lowest layer with depth that is over the eye. A street
under fair-weather heaps, with nothing so high, costs nothing more and
is drawn exactly as it was.

An eye that is itself in cloud sees no face of it, so the walk does not
take the short steps that draw a face: it adds the cloud up in steps an
eighth of the length in which that cloud dims a beam to a third (never
shorter than a face's steps, never longer than a step through clear
air), until it comes out into clear air. From there on a cloud it meets
is walked as any other is. This is the same picture as the short steps
gave, for a third of the work where the eye looks steeply down or up
through the cloud.

From inside a layer every pixel of the picture walks it, from over it
every pixel that looks down at it, and from under it every pixel that
looks up, a long way aslant through it toward the horizon: the most work
any picture asks of a graphics card. A card that is given some seconds
of work in one piece gives all of it up: the page's context is lost and
that picture and each one after it is black. So a layer with depth is
drawn a band of the picture at a time (`LAYER_BAND` pixels at most:
eighty rows of a picture 1280 wide), and each band is waited for before
the next is sent. How much work a band is cannot be told from the band
before it: the rows that look along a layer toward the horizon walk it
many times further than the rows under them, and a fog that is thin in
places is walked through to its far side where a solid one is walked a
few steps. So of each band one block of pixels in sixteen is drawn
first, spread evenly over it (`LAYER_BAND_TRIED`), and timed: a
sixteenth of the band's work, wherever in the picture it is. The rest
of the band is then drawn whole where that is no more than a tenth of a
second's work (`LAYER_BAND_TIME`), and otherwise in pieces of as many
rows as are (`bandPieceRows`), each timed in its turn: where the walk
is long the pieces are a row or two, where it is short they are eighty.
(A picture of no more than `LAYER_BAND_FIRST` pixels is drawn in one
piece.)
Pieces sent one on the heels of another are still seconds in which the
card does nothing else, and whatever else waits on it for some two
seconds makes it give up as one long piece does. So after a piece that
took a fiftieth of a second or more the card is left alone for half as
long as the piece took (`LAYER_REST`, a quarter of a second at most): a
picture from inside a fog takes half as long again to draw, and a layer
that is quick to draw is not slowed. This is so in every drawing of the
layer. A layer with depth is not drawn into the six faces of the street
that fine glass mirrors: it is sky there, as the sky itself is. (Those
faces are half as many pixels again as a picture 1280 by 720 and were
drawn for each pass of a picture; with the layer in them a picture from
over a marine layer took twice as long, and at some places the card
gave the picture up however it was cut into pieces.)
Every pixel is drawn once, the same as it would be in one piece. `render`
waits for the card after each picture, and does not keep a black
picture from a card that has given up all the same
([it draws that picture again](#grouping-and-instancing), up to four
times). A
sheet with no depth is seen from over it as from under it, and its
falling ice hangs below it either way. Seen from under it a layer thins
into the air toward the horizon; looked down on it is a floor, solid all
the way there and paling into the sky's colour as it goes, and its top is
as white as any cloud in the same light, whatever grey its kind paints
its underside. Haze lies low (most of it is gone
two kilometres up), so cloud seen from height is clear to several times
the distance it is from the ground. The air is measured to where the
cloud that is seen lies, not to where its layer is entered: a floor of
cloud looked along from just over it pales with distance as a plain
does.

The clouds are also put into the picture the scene is lit by and mirrors
(`Constructive3DWorld.lit`), lit the same way. So water, window glass and car
paint show the clouds over them, and the light of an overcast sky is grey.
The picture drawn behind the scene has no clouds in it: there they are drawn
themselves.

A mesh marked `water` (a `water` surface) is drawn as water. Its geometry is
its long waves and its image its colour; the renderer adds what is too small
or too quick to build. Ripples at three sizes travel with the scene's time and
catch the sun as glitter, each fading out where it shrinks below a few pixels.
The body is dark seen from above and a mirror of whatever lights the scene
seen along it. A face turned away from the eye mirrors the sky at the horizon,
never the ground under it. A crest with the sun behind it lets light through,
and on water with `foam` the crests break white. `chop` (0 to 1) is how rough
the ripples are, `level` and `swell` where the surface lies and how high its
crests stand. Water takes shadows and casts none.

Under a computed sky distance fades into the sky's own colour, and into the
sky that is behind the thing: at sunset a hill toward the sun is lost in the
glow and one the other way in the dusk. A scene with no
`world haze` still has the air: it pales a hill a few kilometres off and hides
one at fifty, more with more `dust`. A `world haze` is as thick as it says, takes
its brightness from the sky at the horizon and keeps only its tint. It is
one haze for everything in the scene. A cloud is seen through as much of
it as a hill the same way off, and fades with it into the same tint. The sun is seen through
it too: by how much of it lies over the eye and how low the sun is, the
sun's disc is dimmed, and what the haze takes from it is thrown round it
as a pale light with no edge, cream nearest the sun and the sun's own
colour further out; the lowest few degrees of sky go the haze's colour.
And the haze stands between the sun and each cloud, so a fog at sunset
under a hazy sky is in weaker light than under a clear one, and ice far
above the haze is in the same. With no `world haze` none of this is
changed. The
Constructive3D viewer and `render` also let light brighter than the picture can
hold glow (the sun, its path on water, a lit lamp) for such scenes, and add
shafts of light: with the sun ahead of the camera and something partly in its
way, the lit air beside the shadow shows as soft rays
(`createLightShaftsPlugin`).

Cycles uses the Nishita sun disc instead of a second automatic sun light;
`world sun off` disables the disc and `world sun intensity` scales it.
A geographic sun overrides the manual azimuth and elevation, and Cycles
fades the atmosphere through twilight. Authored object lights remain
independent. Authored contact AO also applies to explicit environments.

An authored Nishita ground colour replaces the environment below the horizon
in the visible backdrop, lighting and reflections, without adding geometry.
It does not change the upper sky or affect HDRI environments.
`world environment intensity` still scales only lighting and reflections,
and `world sky off` still hides the backdrop.

The local east-north-up frame at the origin is mapped onto the
[scene axes](#coordinate-system-and-units).
The edit command `latlon LAT LON [ELEV]` sets the current object's
translation to the exact WGS84 position (ellipsoid to ECEF to local ENU,
no flat-earth approximation); `ELEV` defaults to the origin's height. It
requires a preceding `world origin`, which then cannot change, and works in
timed events (`at 10 latlon ...`); compilation lowers it to `position E U -N`.

When `world` is set, every frame snapshot carries `world`: the origin and
time zone, `time` (UTC ISO) and `epochMs` at `datetime + time × timescale`,
and, once origin and datetime are both set, `sun` with azimuth (degrees
clockwise from north), apparent elevation (degrees, with atmospheric
refraction) and `direction`, a unit vector toward the sun in scene axes.
Sun position follows the NOAA solar calculator (within 0.02° of NREL SPA
for 1900–2100). With them come `moon` and `sidereal`. `moon` has the same
`azimuth`, `elevation` and `direction` for the moon, as seen from the place
and not from the centre of the Earth (the two differ by up to a degree, twice
the moon's width), with `phase` (the angle in degrees between the sun and the
Earth as seen from the moon: 0 at full moon, 180 at new), `illuminated` (how
much of its disc is lit, 0 to 1) and `distance` in kilometres. It follows the
low-precision series of the Astronomical Almanac, within a third of a degree,
which is less than the moon's own width. `sidereal` is the local sidereal
time in degrees: the right ascension that is on the meridian. It is the one
number that turns the stars: `celestialToScene(rightAscension, declination,
lat, sidereal)` in `@constructive-3d/core` gives the unit vector in scene
axes toward a place on the celestial sphere, and `lunarPosition` and
`siderealTime` give the two for any place and time. `daylight` is `smoothstep` of elevation from −6° to +6°
(0 at night, 1 in daylight, smooth through civil twilight), and 1 when
there is no sun. `sky`, `sunLight`, `skyLightIntensity` and `sunIntensity` echo the settings (intensities default to 1); without a geographic or Nishita sun the sky is drawn in daylight with no sun light.
[`docs/examples/world-city.c3d`](examples/world-city.c3d) is a textured city block whose afternoon runs into night (`world timescale 600`).
`@constructive-3d/threejs` draws a sky dome (day gradient, twilight glow, sun disc,
stars at night), a directional sun (moonlight at night) and hemisphere
ambient light from `world`. The sun casts soft shadows from every mesh onto
every mesh, its shadow camera fitted to the scene each frame (the player's
`shadows: false` option turns them off). Hosts read `geodeticToScene` and
`sceneToGeodetic` from `@constructive-3d/core` to place generated geometry.

### Path tracing

The following setup commands are stored in `CompiledScene.pathTracing`,
the `@scene` storage node and frame snapshots. Three.js ignores these
integrator controls.

| Command | Meaning |
| --- | --- |
| `pathtrace bounces max N` | total path bounce limit (default 12) |
| `pathtrace bounces diffuse N`, `pathtrace bounces glossy N` | diffuse and glossy bounce limits (defaults 4 and 4) |
| `pathtrace bounces transmission N`, `pathtrace bounces volume N` | transmission and volume bounce limits (defaults 12 and 2) |
| `pathtrace bounces transparent N` | transparent surface bounce limit (default 8) |
| `pathtrace clamp direct N`, `pathtrace clamp indirect N` | direct/indirect sample intensity caps, `0 <= N <= 100000000`, with 0 disabling the cap (default 0 each) |

Bounce limits are integers from 0 to 1024. The last setting for each limit
wins. These Cycles defaults apply only when an explicit environment or a
`pathtrace` command is authored. Otherwise existing Cycles settings are
unchanged. The controls tune the integrator but do not turn on environment
lighting by themselves. EEVEE does not use them and lists them in the
[Blender render profile](blender.md).

### Lighting

Lights are `add light` objects; their pose follows §4 and their colour is
`diffuse` (linear RGB, alpha ignored). These edit commands set the current
light and may appear in timed events:

| Command | Meaning |
| --- | --- |
| `light point\|directional\|dir\|spot [DX DY DZ]\|area [W H]\|ambient\|hemisphere` | kind (default `point`); `dir` means `directional`, `spot` optionally aims along a direction, `area` optionally sets width and height in metres (default 1 1) |
| `light on\|off` | enable or disable the light |
| `light intensity N` | `N >= 0` (default 1), see units below |
| `light range N` | point and spot: distance in metres beyond which a renderer may cut the light; 0 (default) is unlimited, falloff is inverse-square either way |
| `light cone DEG` | spot half-angle, `0 < DEG <= 90` (default 60) |
| `light penumbra N` | spot edge, 0 (default) hard to 1 fading from the axis to the edge |
| `light ground R G B` | hemisphere ground colour (default 0 0 0); `diffuse` is the sky colour |
| `light shadow on\|off` | whether the light casts shadows (default off) |
| `light softness N` | shadow softness, `N >= 0` (default 0, sharp): emitter radius in metres for point and spot, angular diameter in degrees for directional (the sun is about 0.53); area lights soften by their size |

Light scalar ports are `intensity`, `range`, `cone`, `penumbra`,
`softness`, `width`, `height`, `groundr`, `groundg`, and `groundb`.
They can be driven by `expr`, `ref`, or `register`: for example,
`register Lamp intensity signal` drives the light `Lamp` from the channel
`signal`. Kinds and their units:

- `directional`: parallel light along −Z; intensity is irradiance on a
  surface facing it (a white sun at 1 lights a white diffuse surface to
  about 1/π of full white in Lambert terms; renderers map 1 to the same
  look they give today's default light).
- `point`, `spot`: emit from the light's origin (spot along −Z);
  intensity is radiant intensity, falling off with inverse-square distance.
- `area`: a one-sided W × H rectangle in the light's local XY plane,
  emitting along −Z; intensity is radiance of the face. Spot and area
  lights may be `lookat` subjects.
- `ambient`: uniform light from every direction; intensity is irradiance.
- `hemisphere`: sky colour from +Y blending to ground colour from −Y by
  the normal's Y; intensity is irradiance.

`ambient`, `hemisphere` and the world sky are environment fill. Every
frame snapshot's `lights[].light` carries `kind`, `enabled`, `position`,
`direction`, `color`, `intensity`, plus `groundColor` (hemisphere),
`range` (point, spot), `coneAngle` and `penumbra` (spot), `size` (area) and
`shadow: { enabled, softness }` (every kind but ambient and hemisphere).
A scene that sets none of these looks as it does without them.

Connect a geo node's object output to `/obj/NAME/points` to instance a
point or spot light. The points use the same formats as the point attribute nodes
(an array or wrapper of XYZ positions or samples, or a points primitive).
The light's world matrix, including any parent transform, places each
sample's position. A sample can override `color` (linear RGB in [0, 1])
and `intensity` (finite and nonnegative); direct fields take precedence
over fields in `attributes`. Missing fields inherit from the light, as
do enablement, range and shadow settings. The template light itself
does not emit, and an empty cloud emits no lights. The authored object
retains its `light` template in the snapshot; `lightInstances` contains
the world-space copies in point order. A template that is neither a point
nor a spot, or an invalid sample, fails evaluation with
`invalid-light-points`.

A spot's own turn is its aim, and every copy has it. It does not turn the
places as well: they are moved by where the light is and by what it
stands in, so `light spot 0 -1 0` puts a spot looking straight down over
every point.

A street lamp is two lights at the same places. A lantern has a cap: most
of its light goes down and out over the pavement, and a little goes every
way. One bare point light strong enough to light the pavement lights a
wall beside the lamp more than the pavement under it, since the wall is
nearer, and burns it white. So: a spot looking down, as wide as it can be
and fading from its middle to its edge, for the pool; and a weak point
light for what the lantern spills on the walls about it.

```text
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

A town has hundreds of lamps, and a picture is lit by a few lights at
once. The snapshot has them all; a renderer may make lights of the
nearest the eye only. The built-in one makes lights of the nearest
thirty-two and dims the furthest of those, the last to nothing, so none goes
out all at once as the eye moves (`nearLights`, `NEAR_LIGHTS`). A lamp
further off is seen by its lantern, and further off still as a point of
light: see [lights seen from far off](#lights-seen-from-far-off).

What such a lamp lights is still lit. The built-in renderer works out
once what every lamp of the field gives level ground under it, as a map
of the town from above (`poolMap`: a square a unit or more across, at
most 1,024 squares a side), and every surface reads it where the lamps
that are lights end. The map's light comes in over the same stretch the
furthest lights go out, so nothing is lit twice. A wall takes three
tenths of what the ground does, what stands above the lanterns none,
and this light casts no shadow. The map is of lamps that hang over the
ground and stand still. The lights of what drives are neither: of a
`light` whose places are dipped beams the nearest are lights in the same
way, and the rest are seen by their lamps alone. A lamp is taken to hang at its `range`
over 6.4 (`POOL_REACH`), which is what `streetLamp` gives its lights, or
at 5 units where it says no range.

**A lantern has width.** The shadow under a pinpoint is as sharp ten
units from what casts it as at its foot, and the shadow of a leaf over a
lamp is a hard spike across the road. Under a lantern it is not: a
shadow is sharp where it touches what casts it and softer the further it
falls, its soft edge as wide as the lantern times how much further off
the ground is than the thing in the way (`wideEdge`: a lantern 0.4
across, a car's roof 4 units from it and the road 6 gives an edge 0.2
wide; a leaf 3 units from it and the road 15 gives 1.6, a soft patch).
A spot whose place says `wide` has its shadows so in the built-in
renderer: what is in the way is looked for round about the place being
lit, at five depths between the lantern and it, and the shadow is then
looked up over a patch of the size that says (`wideShadowShader`; 12
places and 32). It is the same one shadow map, so it costs no more
pictures of the scene, and a lamp that casts no shadow has none to
soften. A thing thinner than the lantern and close under it, as the
lamp's own post is, has no dark shadow at all, only a faint wide one.

**What the pavement gives back.** A lit pavement lights what stands by
it: the wall beside a lamp below the lantern's own light, the sides of
parked cars, the road past the pool's edge. Of every lamp whose place
says `bounce`, near or far, few or many, the built-in renderer keeps a
second map (`bounceMap`): the lamp's light on level ground times its
`bounce`, spread three units each way (`BOUNCE_SPREAD`; squares two
units across, at most 512 a side). Every lit surface reads it where it
stands. What faces down takes all of it, a wall half, and what faces up
a fifth (`BOUNCE_DOWN`, `BOUNCE_WALL`, `BOUNCE_UP`: level ground sees no
ground, and has only what walls, cars and leaves send down again); and
less of it the higher over the ground, half at 6 units (`BOUNCE_REACH`).
It is added as light from all round, so it casts no shadow and makes no
glint, and it is not counted among the lights of the picture.

A lit window lights what is outside it too. After dark the built-in
renderer takes the lit windows of buildings nearest the eye (32 of
them, `SPILL_MOST`, within 60 units) and gives each to every surface as
a patch of light of the window's size and colour: on a surface by how
squarely the window faces it (twice over: a window sends its light
forward) and it the window, over the square of the
way between them, and gone by 9 units (`SPILL_REACH`). Which windows are
lit, and in what colour, is worked out as the glass works it out, so the
light on a sill is of the room seen over it. It casts no shadow, adds no
light to the picture and draws nothing.

A lamp that casts no shadow lights everything in its reach, a tree's
crown all through. Leaves at `realism fine` do not take it so. Of such a
lamp's light a leaf has all or none, by a chance that has a place in the
crown (sprays a few hand-breadths across), and the share of leaves that
have it falls with how far the lamp is: nearly all within a hand of the
lantern, a third at two units (`LEAF_REACH`), never fewer than an eighth,
which is what a lamp finds through the gaps of a crown (`LEAF_SEEN`). So
a tree by a lantern has lit sprays and leaf edges against its own dark,
and is not a green lamp. And no leaf is lit by any lamp more strongly
than one four units from it would be (`LEAF_NEAR`, about as far as a
street lamp hangs over its pavement): a spray is a few cards standing
for many leaves that shade each other, and hard by a lantern it would
be forty times as bright as the pavement. The wood of a plant is held to
the same (a part whose `surface` is `plant`: what of it is not green):
a bough by a lantern stands behind the leaves nearer the lamp, and bark
is paler than a leaf, so that unheld it is the brightest thing in the
street after the lamp. And a spray by a lamp is lit
leaf by leaf, whether or not the lamp casts a shadow, since cards of one
colour as bright behind as before read as a thing that glows of itself.
About half of what is seen has the lamp straight on it (`LEAF_AMONG`),
in dapples a hand across and less; the rest has it through one leaf,
which lets a deep yellow-green through (`LEAF_THROUGH`). A leaf's far
side shows half of what daylight would show through it (`LEAF_BACK`).
And its lit face is paler than its own green by three tenths
(`LEAF_PALE`), a waxed leaf throwing some of a lamp's light back as it
came. A light that casts a shadow is left to its
shadow, and one easing between the two (`SHADOW_EASE`) has the part of
this it is short of a whole shadow. Only leaves: a wall, a trunk and the
pavement are lit as they were.

The leaves of a plant in any other light are not as green as their green
either. A leaf has yellow pigments under its green and a waxed skin over
it, and throws back half as much red as green: a sunlit crown in a
photograph is about half saturated and yellower than a lawn, where the
leaf's own colour, drawn as it is, is three quarters. So where a part's
`surface` is `plant`, what is leaf of it is drawn part of the way to a
grey as bright that leans to straw (`LEAF_STRAW`, 1.1, 1, 0.7): four
tenths of the way under the sun or the moon (`LEAF_DAY`), six under the
sky and all else that lights from round about (`LEAF_SKY`), and what the
sun sends through a leaf is of the sunlit colour. The colour a tree is
given is still the colour of its leaves: this is what the light makes
of it, at every distance alike. A lawn, a wall painted green and plain
trees (`realism plain`) are drawn in their own colour.

A light set out at many places that is told to cast shadows
(`light shadow on`) casts them from the two places nearest the eye
(`NEAR_SHADOWS`), chosen for each picture from those that are lit; the
count is fixed, so nothing is built again as the eye moves. No shadow
comes or goes all at once: each of the two is as strong as its place is
nearer the eye than the nearest place that casts none, whole when it is
a quarter nearer (`SHADOW_EASE`) and nothing when it is as far, which is
where the two change. That is worked out from where the eye is alone, so
a picture is the same however the eye came there. Its shadow
is fitted at every place as far as its `light range`, which it should be
given. A spot wider than 75° from its axis has its shadows inside 75°
and lights what is outside that unshadowed, since a shadow is a picture
taken from the light and a picture cannot take in a half-space. A point
light's shadow is six pictures, each at most 1024 across
(`POINT_SHADOW_MAP`), looked up within a few squares of that picture
from the face it falls on rather than by the size of the scene. And
nothing nearer such a light than 0.4 units casts a shadow in it
(`FIXTURE_CLEAR`): it stands inside its own lantern. For a spot that is
the slab 0.4 deep in front of it; for a point light, the cube 0.4 round
it.

```text
add light
name emitters
light point
light intensity 2
add /geo/cloud attributeSet
set points [[-1,0,0],[1,0,0]]
set attributes [{"name":"color","value":[0.3,0.6,1]}]
connect /geo/cloud/points /obj/emitters/points
```

**A place may say what its own light is.** That is how a thing that is
lit carries its light with it: a street lamp, a headlight, a traffic
signal, a porch light. The thing gives places, each saying its light, and
one `light` object joined to them is all of its lights. What a place says
is used, and the light's own setting for whatever it does not say.

| A place's | Meaning |
| --- | --- |
| `color` | The light's colour, linear RGB in 0 to 1. |
| `intensity` | Its strength. |
| `kind` | `point` or `spot`. One object's places may be of both kinds. |
| `aim` | The way a spot points. `copy` turns it with each copy, as it turns the place, and whatever the light object stands in turns it too. |
| `cone`, `penumbra` | A spot's half-angle in degrees (0 to 90) and how soft its edge is (0 to 1). |
| `pattern` | How a spot's light is shared out across its cone, where that is not evenly. `dipped` is the dipped beam of a headlamp: see below. |
| `range` | How far it reaches. |
| `shadow` | 1 for a light that casts shadows, 0 for one that casts none. |
| `dusk` | 1 for a lamp that comes on at dusk and goes off at dawn, by the scene's clock (0 to 1: how much of its light is switched so). |
| `chance` | Of a lamp that says `dusk`: whether it is among the first to come on (0) or the last (1), where that is not to go by where it stands. The lamps of what moves say it. |
| `eye` | How far the eye gets used to this light, from 0 to 1; left out, wholly. 0 is a lamp that is there to be seen and not to see by, as a car's tail lamps and brake lamps are: it lights what is near it, and one who follows the car does not have the night made darker each time it brakes. |
| `vary` | How far this lamp is unlike its fellows, from 0 to 1; left out, not at all. Each lamp is a little brighter or duller and warmer or cooler by where it stands, the same every time (`lampVaried`): at 1 from half to one and a half times as bright, a seventh more red and a quarter less blue or the other way. `streetLamp` says 0.1, which is a street whose lamps are not all one batch. All the lights of one lantern stand at one place and are varied alike. |
| `bounce` | How much of the light this gives level ground the ground gives back, from 0 to 1; left out, none. `streetLamp` says 0.25 of its pool. See below: it is not a light, and casts no shadow. |
| `wide` | Of a spot that casts shadows: how wide the thing that shines is, in units (a lantern, a globe, a flat head); left out or 0, a pinpoint. See "A lantern has width" below. `streetLamp` says its lantern's, 0.15 to 0.6 by kind. |

**A dipped beam.** A spot whose place says `pattern` `dipped` shines
in the pattern of a headlamp's dipped beam, laid across its cone.
The road a distance `d` ahead of a lamp at height `h` is lit by
`I sin³(a) / h²`, where `a` is how far below level the lamp looks there
(`tan(a) = h / d`). So to light a road evenly a beam must grow stronger
toward the level as `1 / sin³(a)`. The pattern does, up to its
strongest 4.5 degrees under a level line; above that line there is next
to nothing (six thousandths, the little that lights a sign), so the
lamp does not shine in the eyes of whoever is coming. It is 14 degrees
wide to either side where it is strongest and 28 near the car, and it
fades to nothing before the edge of the cone, so give it a cone of 46
degrees or more: to the sides by degrees from 26 degrees across to 45
(`DIPPED_ASIDE`), and under the lamp from 36 degrees below the level to
60 (`DIPPED_NEAR`), since a car's own front is in the way there. So the
road is lit from a pace ahead of a lamp at knee height and evenly from
two, and no edge of the cone is seen on it. The level line is three tenths of the way
from the axis of the cone to its top, as tangents (`DIPPED_CUT`, from
`@constructive-3d/core`): aim the spot down by
`atan(0.3 tan(cone))` and the line is level. A sculpted car's `beams`
are aimed so. A renderer that does not know the pattern draws the spot
plain. `dippedBeam(x, y, cone)` in `@constructive-3d/threejs` is the
pattern itself, for a test or a diagram.

The built-in renderer works the pattern out for each place the beam
lights, in the shader of every lit surface (`dippedBeamShader`), and
does not look it up in a picture of the beam: a picture is one more
texture for every lamp, a surface may have sixteen, and a street of
cars could then not each have a dipped beam. So a dipped beam needs no
shadow and no texture, and any number of them may be lights. It is the
same in software and on a graphics card. An eye that is used to lamps
(`lampLightAt`) has all of a dipped beam only when it is down in the
beam (`dippedToward`). One above its level line, or behind the lamp, has
a twentieth of it, from the road it lights (`DIPPED_AROUND`): one who
drives behind those lamps or follows the car sees a lit street in its
colours, and a car that passes a walker closes the eye no more than a
street lamp does, and by degrees.

**Lamps that come on at dusk.** A place that says `dusk` 1 is lit by
where the sun stands: not at all while it is up, nor for the first
minutes after it sets. The first lamps begin to come on with the sun
1° under the horizon and the last is fully on at 5.5° under
(`LAMPS_ON`), which is between six minutes and half an hour after sunset.
A lamp does not come on at once: it warms up, over as long as the sun
takes to go down two degrees and a half, a quarter of an hour
(`LAMPS_WARM`).
Its glass comes on as the square of its light (`LAMP_GLASS`): a lamp's
glass is looked at and its pool is looked by, so while the pool is still
nothing on the pavement the globe over it is dull, and the two are full
together.
And the lamps of a street do not begin together, since each is switched
by its own eye: each begins at its own moment, the same every time, by
where it stands (`lampChance`, `lampsOn`). Lights within a few units of
each other, the two lanterns of one post or a lantern and its own light,
begin together (`LAMP_APART`). At dawn it is the same
the other way round. A scene with no clock has such lamps on. The lit part
of such a lamp is a mesh that says `dusk: true`: an object's `emission`
glows on it by the same measure, so the lantern and the light it casts
come on together. A street's lamps are such lamps: their `fittings`,
their `lamps` places and their part of `lanterns` all say so. Signals
and windows do not: a signal is lit all day.

What moves does not go by where it is. A car that drove down a street
at dusk with lamps switched by place would have its headlamps swell and
fade from one street lamp's place to the next. So a place may say its
own `chance`, from 0 (it comes on with the first of the lamps) to 1
(with the last), and the lit mesh of such a lamp says `dusk` as that
number in place of `true`. All the lamps of a car say the same and come
on together. The traffic of a street with `lights dusk` says 0.

So a lamp that is copied along a street, turned to face the road or
leaned over takes its pool of light with it: copy its places as the lamp
is copied. `streetLamp` gives such places as `fittings`: at each lantern
a pool cast down and a spill all round.

```text
add /geo/lamp streetLamp
set kind crook
add /geo/lit copy
connect /geo/street/lamps /geo/lit/points
connect /geo/lamp/fittings /geo/lit/geometry
add light
name lamps
light point
connect /geo/lit/points /obj/lamps/points
```

`emission R G B A` sets a geometry or curve's emitted radiance (linear,
unclamped, default 0 0 0 1; ports `emisr emisg emisb emisa`). The material
snapshot carries `emission` only when any of R, G, B is non-zero.
Emission glows; it lights other surfaces only in renderers that trace
indirect light.

On a mesh with colours of its own, a face of deep colour is a lens and
passes the glow in its own colour; a pale face passes all of it. So one
object with one `emission` lights a street's lamps as the lamp is and its
signals green, amber and red. Depth is how far a colour's least part falls
short of its greatest: below 0.45 the glow is as written, from 0.72 it is
the face's colour (`LENS_DEEP`, `lensPasses`). A lens is a filter, and
light through a filter is purer than the filter's paint and less than its
lamp: each part of the colour is raised to the power 1.6 (`LENS_PURE`),
and 0.35 of the glow passes in the colour's strongest part
(`LENS_THROUGH`). So a green lens is green and not mint, and a camera set
for the night does not burn it white. An `ambient` is not changed.

#### Lights seen from far off

A lamp a kilometre off lights nothing the eye can make out, and its
lantern is smaller than a pixel. But a lamp is not seen by its shape: all
the light it sends the eye arrives in one point of the picture however
far off it is, which is how a town across a valley is seen, long after
its houses are lost. So places can be drawn as points of light.

`attributeSet`, `attributeRandom` and `copy` give `lights`: their places
as `{ primitive: 'lights', vertices, colors?, intensities?, normals? }`.
`colors` is there where any place has a `color` (white for one that has
none), `intensities` where any has an `intensity` (1 for one that has
none), and `normals` where any has a `normal`. A geometry object draws
them:

```text
add /geo/lampLights copy
set orient horizontal
connect /geo/town/lamps /geo/lampLights/points
connect /geo/lamp/points /geo/lampLights/geometry
add geo
name farLamps
emission 4 4 4 1
connect /geo/lampLights/lights /obj/farLamps/geometry
```

- A light's strength is the object's `emission` times the place's own
  `color` and `intensity`, as a radiant intensity: the number a light of
  the scene has as its `light intensity`. So a lamp whose spill is a
  `light point` of 4 is drawn with `emission 4 4 4 1`. With no
  `emission` the object's is white, 1.
- What reaches the eye is that strength over the square of the distance,
  less what the scene's haze and the mist over its fog take on the way.
  A pixel takes in a fixed piece of the view, so that light is as bright
  as a surface filling the pixel at the strength over the distance
  squared times the square of the pixels to a radian. It is drawn as a
  lens draws a point, in a blur 0.7 pixels wide (`FAR_LIGHT_BLUR`). A
  larger picture of the same view shows the same lights smaller and
  brighter, as it shows stars.
- Over white it is taken in less and less, by its strongest part of red,
  green and blue, and never more than white (`FAR_LIGHT_MOST`): a lamp
  keeps its colour however near or strong it is.
- A place with a `normal` is a flat thing that glows, as a window is: it
  sends most light straight out from its face, less to the side by the
  cosine of the angle, and none behind. A place without one shines every
  way. `copy` turns a place's `normal` with the thing it is copied onto.
- Lit by how dark it is out, as windows are: none by day, the first with
  the sun six degrees up, all once it is six degrees down. A scene with
  no `world` has them lit.
- Near, the fixture is seen as a shape, and is drawn by whatever draws
  it (a lantern with its own `emission`). The point fades as its fixture,
  taken as 0.15 units in radius (`FAR_LIGHT_FIXTURE`), grows from one
  pixel in radius to two (`FAR_LIGHT_NEAR`), and is gone nearer than
  that: in a picture 900 high with a 62° view, from about 110 units off
  down to 55.
- It is hidden by what stands in front of it, and is drawn 0.3 units
  nearer the eye than it is, so its own lantern or wall does not hide it.
- They light nothing and cast nothing, and an object's lights are one
  thing to draw however many there are. `farLightSeen` gives the
  brightness of one for a strength, a distance and a picture.

Windows are places too. A city gives `sites`, where each house stands
and the way its front looks; a few places on a house front, each with a
`normal`, copied to the sites are a window place on every house, and
`attributeRandom` then lights some of them, each in a colour of its own:

```text
add /geo/panes attributeSet
set points [{"position":[-2.4,3.6,8.5],"normal":[0,0,1]},{"position":[0.4,6.7,8.5],"normal":[0,0,1]},{"position":[2.4,3.6,8.5],"normal":[0,0,1]}]
set attributes [{"name":"pane","value":1}]
add /geo/windows copy
set orient horizontal
connect /geo/hill/sites /geo/windows/points
connect /geo/panes/points /geo/windows/geometry
add /geo/lit attributeRandom
set seed 7
set attributes [{"name":"intensity","type":"choice","choices":[0,0.5,1,1.6],"weights":[6,1,2,1]},{"name":"color","type":"choice","choices":[[1,0.6,0.28],[1,0.72,0.42],[0.7,0.82,1]],"weights":[4,4,1]}]
connect /geo/windows/points /geo/lit/points
add geo
name farWindows
emission 8 8 8 1
connect /geo/lit/lights /obj/farWindows/geometry
```

A place whose `intensity` is 0 is a dark window.

**Their light on the land.** A town seen from the air is not points on
black. Every lamp and window lights the ground about it, and at the
distance where a town's lights are points that ground is a few pixels:
the town is a faint glow that goes on from one light to the next,
brighter where they stand closer, along its roads and in its middle, and
the land between two neighbourhoods is seen by it. The built-in renderer
keeps a map of that for the far lights a scene has (`townMap`), with
nothing to set:

- Each square of the map (24 units across, `TOWN_FINE`; larger for a
  town more than 512 of them wide, `TOWN_MOST`) holds the mean of the
  light on level ground there. A light that sent `I` every way would
  send two pi `I` below the level. A place with no `normal` is a lamp
  under a cap, seen from far off by the little that leaves its lantern
  sideways: it sends down five and a half times that (`TOWN_DOWN`, as a
  street lamp's pool of 22 is to the 4 it spills all round). A place
  with a `normal` is a window, and sends a quarter of it (`TOWN_FACING`).
  Half of either comes to the ground (`TOWN_REACHES`: roofs, walls and
  trees take the rest). It is
  spread two squares each way (`TOWN_SPREAD`), so nothing of the map's
  squares is seen and a lit road is a band.
- Every lit surface reads the map where it stands, from 150 units off
  the eye and in full from 400 (`TOWN_NEAR`): nearer than that things
  are lit by the lights themselves. Level ground takes all of it, a wall
  three tenths, what faces down none. It casts no shadow and makes no
  glint.
- It goes by how dark it is out, as the lights do.
- A far light that stands within 3 units (`TOWN_SAME`) of a light of the
  scene is left out: it is that lamp's own lantern, and the lamp's light
  on the ground is worked out for itself.

The land has to be there to be lit: a `cityLights` stands its lights on
the land wired to its `relief`, and that land is what shows.

**The glow over them.** A town's lamps light the air over it, and from
outside the town that is a dome of light standing over it: brightest low
down toward the town, fading up the sky and to either side, in the colour
of its lamps. A sky that is worked out (`world environment nishita`)
draws it for the far lights a scene has, with nothing to set:

- Each object's lights are gathered into one glow: where the middle of
  their light is, how far they spread from it, and the light they send
  up, which is twice the strength they are drawn with (`DOME_UP`: under
  a lantern's cap most of a lamp's light goes down, and the pavement
  sends part of it back), or a quarter of that for a place with a
  `normal` (`DOME_FACING`). No more than eight are drawn (`LIGHT_DOMES`):
  past that the two nearest each other are made one, at the middle of
  their light and as wide as both, until eight are left. None is taken
  as narrower than 100 units (`DOME_NARROWEST`): the glow is a town's,
  seen from outside it, and a lamp or two close to the eye are not a
  town a pace across. `lightDomes` does this.
- At a place `r` from a glow the light is its strength over `r` squared.
  The air scatters `density` of it in each unit of the way, evenly all
  round, where `density` is the scene's haze (the air's own, 0.00004 a
  unit times `world environment dust`, when no `world haze` is set). Summed
  along a line of sight that is, for a glow at `to` from the eye, with
  `along` the part of that along the line and `off` how near the line
  passes it (with the glow's width counted in, so a line through its
  middle is not without end):
  `strength x density / (4 pi) x (pi / 2 + atan(along / off)) / off`
  where the air is the same all the way.
- The air thins upward, by e in each 1,500 units (`DOME_AIR`), or where
  the scene's haze has a height of its own (`world haze height`) in each
  of that (`domeDeep`): a town under a ground fog lights the fog's depth
  and not a kilometre and a half of it. So a line
  of sight that climbs has less and less of it to light. The line is
  taken in six parts (`DOME_PARTS`), each so many times the length in
  which the air along it thins by e, and each part counts for the air it
  has: the angle the part takes up, seen from the glow, over `off`, times
  the mean of the air over the part. Along the ground that is the sum
  above. Straight up, only the first kilometre or two of the line counts:
  five kilometres from a town the sky overhead has a tenth of what it
  would have in air that did not thin. So a town lights the sky low down
  toward itself and leaves it dark overhead, and the stars high up are
  as they were. An eye high over the glow has thinner air about it too.
  `domeSeen` gives it.
- The air takes some of the glow on its way to the eye. The light goes
  from the town to a place in the air and from there to the eye, and the
  haze takes its share on both legs, its `density` in each unit of the
  way (`domeLeft`, for the place on the line of sight nearest the town,
  which gives most of what is seen along it). In clear air most of it is
  left over a few kilometres. In fog none is: a far town's glow is not
  seen from inside a fog, on the sky or in front of anything.
- From the town is from the nearest of its lights, not from its middle:
  each leg is less by the glow's width (`domeEdge`: nothing at the
  middle, the whole width far outside, and no step between, since a
  town's lights thin out toward its edge and its lit fog has no rim). An eye among a town's lights has
  them all round it, and all of their light is in the air about it
  however thick that air is. So the fog of a lit town is lit: it is a
  veil of the lamps' colour over the far end of every street and on the
  sky, where the same fog over dark country is black. And fog a long way
  from the town has none of its light: from over a ground fog a town
  lights the fog over itself, not the fog over the country round it.
- The haze on each leg is what there is at the heights it goes through
  (`domeHaze`): the haze thins by e in each `world haze height`. An eye
  over a ground fog sees a town under it through the fog's depth, and
  not through as much fog as there is air between them. And of its line
  of sight down to the town only the end that is in the fog is counted:
  no more of the way than has all the fog there is on that line.
- And the light in the air along a line of sight is counted only as far
  into the glow as the eye sees through the haze, to an optical depth of
  1 (`domeReach`): what the haze sends the eye from beyond that, the
  haze takes again on the way. In a fog of 0.02 that is fifty units. So
  the veil is whole a block off and no brighter beyond: a house at the
  end of the street and a hill behind it have the same veil, and near
  things have less of it by how near they are. That is what gives a
  street in fog its depth. In clear air the eye sees twenty-five
  kilometres and nothing changes.
- A fog is lit street by street. In a haze thick enough that the eye
  sees only a few hundred units into it (`FOG_FROM`: from 0.0015, wholly
  from 0.004; falling rain is thinner and is not one), the light in it is
  not the glows': a glow is a town's whole sky seen from far off, and
  from over a fog that would be a soft oval where the town is. A lamp
  lights the fog about itself and little a block away, so a town under
  fog, seen from the air, is its own plan drawn in light: the roads with
  lamps along them are bright lines, a district of houses a dim field, a
  park or the country dark.
  - The fog is lit from a map of where the scene's `lights` are
    (`fogLights`): a square picture from above, twelve units to a square
    and up to 1,024 squares each way, of the light sent up from each
    square, with the same picture at half the size and half that down to
    one square. It is made when the lights change, and only for a haze
    that is a fog.
  - The town's light comes in at the bottom of the fog and soaks up
    through it, spreading as it comes (`fogLightFrom`). A place in the fog
    `h` over the lights is lit from about as far round as `h`: it reads
    the map at the levels whose squares are 2 `h` and 8 `h` across
    (`FOG_WIDE`). So just over a street that street's lamps count for
    most, and high in the fog the whole district does.
  - Fog turns light aside and takes none (`FOG_FORWARD`, `FOG_SOAK`):
    nearly all the town's light comes out of the top of its fog. At the
    bottom of a thick fog there is more than came in, since much is on
    its way back down.
  - A line of sight is looked at in six places (`FOG_PLACES`), each with
    as much of what the eye sees of the fog as the next, so none is
    spent where the fog hides it (`fogGlow`). The fog sends the eye
    `FOG_SENDS` of the light going up through it, and more to an eye that
    looks down against that light (`FOG_LEAN`): a thick fog over a town
    is a sheet that glows, brightest from straight over it and four
    tenths as bright from its edge. The two numbers together give all
    the town's light back out of the top of its fog.
  - The fog's own tint (`world haze color`) is on the light it sends on.
    A bluish haze over warm lamps is a cool grey fog with the warm glow
    still round each lamp, since that glow is the lamp's own.
  - The glows are then the light in the clear air over the fog, which is
    there as it is over anything: a far town's sky over a sea of fog.
  - The plan is what an eye over the fog sees. An eye in the fog sees
    none: it has the veil over the far end of its street and the lit
    fog over its head from the glows, as above. So the map is for an eye
    over the fog (`fogOver`: from 1.2 of the heights the fog thins over,
    wholly from 3) and the glows for an eye in it, with a part of each
    between. A camera that comes down into a fog goes from one to the
    other.
  - A fog's hue is on the town's light it sends on, the veil and the
    glows too. A thin haze's is not: the town's light in clear air is
    the colour the air makes it.
- A fog goes by in wisps (`world haze wisps`). They are in the air, at a
  place and a height (`hazeWispAt`), and not on the picture: a near one
  goes by fast and a far one slowly, and a camera that moves goes among
  them.
  - The glow round a near lamp is where they show most: the fog at two
    places on the line of sight, where it passes the lamp nearest and a
    little nearer the eye, is how thick the glow is there. Under a lamp
    the fog is seen to drift through its light.
  - The town's light in the fog, over a surface, the sky or a layer of
    cloud, is by the wisps in the first 48 units of the line of sight
    (`HAZE_WISP_REACH`), looked at in five places: that is as far as
    the eye sees into a fog, and where the veil over a street is made.
  - What the fog hides is by them too, near the eye. A long way through
    the fog crosses many wisps and is as thick as the fog is over all.
  - They go with the scene's time, by the air that carries the patches
    (`HAZE_DRIFT`), and rise as they go (`HAZE_WISP_CHURN`), so the fog
    at a place is another fog ten seconds on. The same scene at the
    same time has the same wisps.
- A lamp's unit is 12.5 candela to the square metre (`LAMP_LUX`), and
  the glow is added to the sky in what the night's eye sees, as the
  stars and the moon are. It is lit as the lights are: none by day.
- So it follows the lights. A hazier air glows more and shows the lights
  themselves less; a district of sodium lamps glows orange and one of
  white lamps white; a town to the left of the view lights the left of
  the sky. That colour is the glow's low down, where the haze sends the
  light on as it is; higher up the air sends it back bluer, as it does
  the light of the towns all round (`townAir`: half the red and twice
  the blue overhead, as bright as it was). So from inside a lit hillside
  the sky overhead is navy and its lamps' colour is along the horizon.
  `world environment town` is still the light of all the towns
  that are not in the scene, the same all round: a scene that draws its
  city's lights wants a low one.
- Everything in the scene is seen through it. A surface has the part of
  the glow that is in the air between the eye and it (`domeBefore`, in
  the haze every material is given): a hill beyond a town is paler than
  one before it, and the far side of a lit valley paler than the near.
  A layer of cloud has it too, as far as the cloud that is seen, and
  bluer overhead as the sky's own share of it is: a lid of cloud over a
  town meets the far ground at the horizon with no line between them.
- One object's lights are one glow when they are few (under 64), and up
  to eight when they are many: the lights are parted into groups, each
  light with the group whose middle is nearest, so that a whole town in
  one object lights the sky over its bright middle, its works and its
  houses each in their own colour.

**The glow round a light.** Most of what haze takes from a beam it sends
on nearly the way it was going, so that light arrives round the lamp. A
far light is drawn with it: half of what the air took
(`FAR_LIGHT_FORWARD`), itself less by half of what air is in the way, in
a bell curve 0.006 radians wide (`FAR_LIGHT_AUREOLE`) and wider by as
much again for each time over the light has been scattered, to 16 pixels
(`FAR_LIGHT_WIDEST`). `farLightAureole` gives it. In clear air one lamp's
is a thousandth of the lamp and is left out when it is too faint to add
to anything; the thousand lights of a town's middle make a soft light
about it; in fog a lamp is more glow than lamp.

**The glow round a lamp near the eye.** A `light` that is a point or a
spot lights the haze about it as well as what it shines on, in any haze
thicker than 0.0004 a unit (`LAMP_GLOW_LEAST`). Along a line of sight the
lamp's light is its strength over the square of how far off it is, and
that adds up, along a straight line, to the angle the lit part of the
line takes up as seen from the lamp, over how near the line passes it.
The haze sends the eye `density` of it in each unit: one part in 4 pi,
and up to five times that for the light it sends on more than once
(`LAMP_GLOW_MANY`), the more the further the light has come through the
haze (`lampGlowShare`), and more where the light is going on toward the
eye than where it is coming back (`LAMP_GLOW_ONWARD`). So a lamp a few
steps from the eye is seen in the middle of a small halo, and one far
down a foggy street is a wide glow. So a street lamp in
fog has a soft glow that falls off as one over the distance from it, a
headlight shining toward the eye glares and one shining away hardly
shows, and in clear air there is nothing.

- A spot lights only the haze in its cone: the part of each line of
  sight inside the cone is found exactly, and the glow fades toward the
  cone's edge as the light does (`penumbra`).
- The glow stops at the first solid thing on the line, and at the
  lamp's `range`. A lamp high over a ground fog (`world haze height`)
  has less haze about it and less glow.
- The sixteen lamps brightest at the eye are drawn (`LAMP_GLOWS`): each
  one's strength over the square of how far off it is. Of lights stood
  at many places these are among the ones that are lights
  ([A place may say what its own light is](#lighting)). Where a scene
  has more, one of the sixteen comes in from nothing: it has none of
  its glow where it is only as bright at the eye as the brightest lamp
  left out, and all of it from one and a half times that
  (`LAMP_GLOW_FADE`). A headlight that drives up into the count in a
  film does not light the fog in one frame.
- Every surface drawn in haze has the glow that is in front of it, the
  sky has it where the sky is behind a lamp, and a layer of cloud has it
  as far as the cloud that is seen. `lampGlowSeen` gives it, and
  `lampLit` the lit part of a line.
- Nothing casts a shadow in it: a lamp's glow is not cut by its own
  post or by a car's body.

**A light too bright for the picture.** Its middle is never over white
(`FAR_LIGHT_MOST`, 1), in its own colour. What is over makes it wider and
not brighter: by 0.16 of its width for each doubling, to twice
(`FAR_LIGHT_WIDER`, `farLightBlur`). So the near lamps of a town are a
little larger than the far ones, soft at the edge, and never discs.

A whole town's lights, laid out as a town is, come from `cityLights`
(`@constructive-3d/patterns`). Its `fill` (0 to 1, 0 as it comes) is how
it thins outward: at 0 from its middle on, as a town that grew along its
roads does, and most of its land is dark; at 1 it is built up evenly to
three quarters of the way to its edge and gone a quarter past it, its
streets lit along their whole length, and from the air it is one thing.
Stand it on the land that is drawn. Round a `city` that is its `country`
output (the heights of the town's own land and of the country `around`
it, at most 385 each way and no finer than 20 units: `COUNTRY_MOST`,
`COUNTRY_FINE`), and not its `grid`, which ends at the town's edge: a
far town stood on that is at the height of the edge wherever it is, and
the hills between bury its lights.

#### PBR materials

On the current geometry or curve, `diffuse R G B A`, `ambient R G B A`
and `specular R G B A` set the corresponding material channels; the
renderer's lighting model determines their contribution. `shininess N`
sets the highlight exponent. Use `emission R G B A` for emitted light.

Geometry objects also accept physically based material edit commands
(all work in timed events and expose matching scalar ports):

| Command | Meaning |
| --- | --- |
| `roughness N` | microfacet roughness, 0 (mirror) to 1 (matte) |
| `metalness N` | conductor factor, 0 (dielectric, default) to 1 (metal) |
| `transmission N` | dielectric transmission, 0 (opaque, default) to 1 (refracting glass) |
| `ior N` | index of refraction, `N ≥ 1` (default 1.5) |
| `clearcoat N` | strength of a glossy layer over the surface, such as varnish or automotive paint, 0 to 1 |
| `clearcoat roughness N` | roughness of the coating, 0 to 1; scalar port `clearcoatRoughness` |
| `sheen N` | grazing-angle reflection from fibres, 0 to 1 |
| `sheen roughness N` | spread of the fibre highlight, 0 to 1; scalar port `sheenRoughness` |
| `anisotropy N` | directional spread of reflections, as on brushed metal, 0 to 1 |
| `subsurface N` | light scattered beneath the surface, as in wax or skin, 0 to 1; drawn by Blender |
| `bump N` | height-map strength, `N ≥ 0`; scalar port `bumpScale`, default 1 with a bump map |
| `wetness N` | moisture on this object at any angle, 0 (dry) to 1 (soaked) |

The material snapshot carries the authored or driven fields under their scalar port names.
It also includes `ior` for transmission and `bumpScale` for a bound height map.
Authored values outside the stated ranges are errors; driven material values in the
snapshot are clamped to those ranges. Without an authored roughness or roughness map,
renderers derive roughness from `shininess` (`sqrt(2 / (shininess + 2))`).

In Three.js and Blender, material wetness `w` scales base colour by `1 - 0.55w`
and roughness by `1 - 0.72w`. When wet, the coating is at least `0.85w` with
roughness no higher than 0.08.

#### Material tags

`tag NAME [NAME ...]` gives the current `geo` or curve object semantic
tags, and `tag none` clears them. A tag is a lowercase identifier
(`[a-z][a-z0-9_-]*`); `none` is reserved. Each `tag` command replaces the
object's whole set. It is an edit command and works in timed events. The
material snapshot carries `tags` (sorted, unique) only when the set is
non-empty, and tags survive the storage round trip.

Tags say what a surface *is* (`water`, `road`, `glass`, `foliage`), not how
it is drawn: core gives them no meaning. Renderers and render plugins match
on tags instead of object names or material values, so a host can restyle
every tagged surface without knowing how the scene names its objects. The
tag `water` is the convention the built-in `@constructive-3d/threejs` water plugin
looks for.

```constructive-3d
add plane
name bay
diffuse 0.05 0.2 0.3 1
tag water
```

#### Ambient occlusion

| Command | Meaning |
| --- | --- |
| `ao on\|off` | ambient occlusion (default off) |
| `ao radius N` | metres, `N > 0` (default 1): only geometry closer than this occludes |
| `ao strength N` | 0 to 1 (default 1): how much fully occluded fill is removed |

Like `world`, `ao` is setup only; the last setting of each kind wins and
it survives the storage round trip (on the `@scene` node). Except for the
Cycles physical sky base-colour tint described above, AO darkens only
environment fill (ambient, hemisphere, sky), never direct lights:
`fill × (1 − strength × occlusion)`, where `occlusion` is the cosine-weighted
fraction of the hemisphere above the surface blocked within `radius`.
Every frame snapshot carries `ambientOcclusion: { enabled, radius, strength }`
once any `ao` command is used.

Haze (`world haze …`) is a participating medium filling the scene: it
scatters light from every source, so beams, spot cones and the sun show as
shafts, and it attenuates light and view rays by `exp(−∫ density)`. Every
frame's `world` carries `haze: { density, color, anisotropy, height }`
once any `world haze` command is used. With no haze command a scene is in
clear air.

Sample counts, shadow-map sizes, denoising, screen-space versus traced
AO, and volume step sizes or raymarched versus fogged haze are renderer options, not scene data: a realtime viewer and an offline
path tracer render the same scene fields.

### Textures

`texture ASSET` assigns a colour map to the current `geo` object,
`texture repeat U V` sets positive tile counts (default 1 1), and
`texture none` removes it. `texture normal ASSET`, `texture roughness ASSET`
and `texture bump ASSET` assign a tangent-space normal map, a linear roughness
map and a linear grayscale height map, respectively. Replace the asset with
`none` to clear that map. The roughness map multiplies the scalar roughness,
defaulting to 1 when `roughness` is not authored. `bump` controls the effect
of the height map without moving the silhouette. All
are edit commands and work in timed events. Subcommand words are
recognized after tokenization: `texture "repeat"` still means the `repeat`
subcommand. Use a distinct path such as `texture ./repeat` for an asset
named `repeat`. The object's material snapshot
carries `texture`, `normalMap`, `roughnessMap` and `bumpMap` as `{ asset, repeat }`;
the diffuse colour still multiplies `texture`. `builtin:NAME` names a procedural
tile every renderer must provide: `asphalt`, `brick`, `concrete`, `grass`,
`stone`, `water`, `windows` and `wood`. Other assets are host-resolved URLs
or paths (`@constructive-3d/threejs` takes a `loadTexture` option; `@constructive-3d/blender`
resolves file paths relative to the scene directory); core never reads
them. An unknown `builtin:` name renders untextured. Renderers also give each
builtin a matching tangent-space normal map (brick mortar, paving joints,
window frames) so lit surfaces show relief unless an explicit `texture normal`
overrides it; host assets get no automatic normal map.

### Beams

`add beam` creates a visible, simulation-only light shaft such as a laser or
searchlight beam. It is drawn, but it does not light or shadow other objects.
It starts at the object's world origin and fires along its world −Z axis, like
a camera or spotlight, so `position`, `rotate`, `parent` (to a fixture node)
and `lookat` place and aim it. Its colour is `diffr diffg diffb`.

| Command | Meaning |
| --- | --- |
| `beam aim X Y Z` | sets the rotation so −Z points along (X, Y, Z) in the parent's frame (nonzero) |
| `beam length N` | metres to the far end, > 0 (default 100) |
| `beam width N` | diameter at the origin in metres, ≥ 0 (default 0.1) |
| `beam spread N` | half-angle divergence in degrees, 0 ≤ N < 90 (default 0.1) |
| `beam intensity N` | brightness multiplier, ≥ 0 (default 1) |
| `beam haze N` | fade along the beam, 0 (none) to 1 (gone at the far end) (default 0.5) |
| `beam on\|off` | enables or hides it (default on) |
| `beam light on\|off` | whether it is also a light (default off): a spot at its origin with cone half-angle `spread`, lighting and shadowing what it hits |

All are edit commands and work in timed events. `length`, `width`, `spread`,
`intensity` and `haze` are scalar ports, so `expr`, `ref` and channel
wires animate them like any parameter, and `diffr diffg diffb` can follow a
fixture's colour channels. The snapshot carries `beam: { origin, direction,
length, width, spread, color, intensity, haze, enabled, light }` in world space. A
renderer draws it additively (emissive, no depth writes) as a cone of radius
`width / 2` at the origin and `width / 2 + length × tan(spread)` at the end,
brighter at its core and fading by `1 − haze × t` along its length.
`@constructive-3d/threejs` (and so `constructive-3d view`, `--blocks` and `constructive-3d:Scene`) draws
beams this way and leaves them out of shadow bounds. In a scene with `world
haze` a renderer that simulates the medium may instead show the beam as
light scattered by the haze, and then ignores the per-beam `haze` fade, which
is the fallback for renderers without a medium. With `beam light on` the
beam also lights the scene like a `spot` of colour `diffr diffg diffb`.
Its intensity follows the renderer's beam brightness, since `beam intensity`
is a brightness multiplier and not a photometric unit.

## 2. Storing the graph

A Constructive3D scene is stored as a graph in the
[`@fbp/spec` 2.2.x storage schema](https://github.com/constructive-io/fbp/tree/main/packages/spec#storage-schema).
`CompiledScene.graph` remains the typed execution graph for existing callers.
To save and load a compiled scene:

```ts
const stored = toStorageGraph(compiled);
const text = serializeStorageGraph(stored);
const hash = await hashStorageGraph(stored);
const loaded = fromStorageGraph(JSON.parse(text));
```

`fromStorageGraph` returns the same result shape as `compileScene`. The saved
scene includes authored state, channel samples, drivers, constraints, timed
events, timing settings, the authored camera path, and the picture settings of
`view` (transform, look, exposure, grade, glare and passes),
so loading needs neither the original scene text nor its asset files.
Background color and overlay visibility are not saved. Supply the original
host context definitions as `{ contexts }` and libraries as `{ libraries }` if the scene uses plugins; the graph
stores their data and identities, not executable implementations. Live inputs still come from the
host at evaluation time.

The root graph holds subnets for `obj`, `ch`, and the scene's other contexts,
so `/obj/hero` and `/ch/music` identify nodes by their existing scene paths. The reserved
`@scene` root node stores scene-wide settings. Stored nodes use only
`name`, `type`, `props`, `nodes`, and `edges`. Ports and property types
are declared by the inline definitions: for example, `scene:channel-2`
resolves to a definition with category `scene` and name `channel-2` in the
graph's `constructive-3d` context. Generated type names identify declaration shapes
within the saved graph, not scene paths or operators: a context node's `type` is
always `scene:extension-N`.

The operator a context node is an instance of is in the node's `/data`:

```json
{"identity": "geo/c3d::buildingRow::1", "context": "geo", "namespace": "c3d", "name": "buildingRow",
 "operatorVersion": 1, "library": {"name": "@constructive-3d/buildings", "version": "0.22.1"}}
```

`identity` is the whole name and the four fields beside it spell it out. `library` is
the release the operator came from; it is absent for an operator the host added
itself. The `/data` of `@scene` lists the releases the scene was resolved against, as
`libraries: [{name, version}]`, in the order they were installed. Loading uses these and nothing else: no short name,
alias or version is resolved again, so installing another library, or a higher
version of an operator, does not change a saved scene. A library that is missing is
an error that says what to install (`install @constructive-3d/buildings@^0.22.1`),
and so is an installed release that is not compatible with the saved one.

A scope stores only edges whose endpoints are immediate children of that
scope. Dataflow across contexts uses their boundary ports. For example, to
sample `/ch/music/bass` from `obj`, an edge in `ch` wires `music.bass` to
the `value` input of a `graphOutput` exposing `music/bass`. A root edge
connects the two subnets:

```json
{"src": {"node": "ch", "port": "music/bass"}, "dst": {"node": "obj", "port": "ch/music/bass"}}
```

An edge in `obj` wires the `value` output of its `graphInput` to the
reading node. The boundary nodes declare each port's `portName` and
`dataType`; here both have type `number`. A stored expression uses
`$ch/music/bass` as its input address, which the loader resolves by following
the root connection. The loader rejects expression reads and dependency
links that disagree. Matching port types alone is not enough: the resolved
source must also be valid for the destination or read, such as a `/geo`
output for an object's geometry input or a ramp output for `chramp()`.
FBP property references go inside the property's value, for example
`value: {ref: "./target.focus"}`. The path can be absolute or relative to the
scope of the node holding the property; the optional `.focus` suffix selects a
property on the target node. To store reference-shaped data verbatim, use
`value: {literal: {ref: "body"}}`. A literal is unwrapped only once, so it also
preserves data shaped like `{literal: ...}`. These wrappers are for property
values, not port connections. Dependencies between members of the same node
stay on that node. Transform parenting is a separate relationship, not containment.

`serializeStorageGraph` emits canonical JSON with object keys ordered by
UTF-8 bytes and nodes, props, edges, and declarations sorted in every scope,
including graphs nested inside definitions.
Order is preserved inside property values, such as sample arrays and timed
events. `hashStorageGraph` returns the lowercase SHA-256 hex digest of that
canonical JSON's UTF-8 bytes using Web Crypto. Reordering graph entries does not
change it. This Constructive3D scene hash is intentionally separate from FBP's
tree hash (`@fbp/spec`'s `hashOf`); using the same storage schema does not make
the digests interchangeable. These storage rules do not add any scene text syntax.

### Stored graph edits

`applySceneCommand(graph, line, selection?, { contexts })` applies one
modeling command to a stored graph and returns `{ graph, selection? }`
without changing its input, so an editor can keep the old graph for undo.
`selection` is the current node's path. Commands use scene-style quoting,
comments, and optional leading colons. `select` (`s`) takes a bare object
name or an absolute object, channel, or context path. The editor accepts
object shorthand `add`, `copy [NAME]` (`cp`), `name`, `delete [NAME]` (`rm`),
supported object property edits such as `translate` and `diffuse`, `set`
on a context node, and `connect` to a projector's `source`. Use scene source
for `add channel` or `add /CTX/NAME TYPE`. New objects get the next
free default name. Object renames update dependent paths and the authored
view camera; quote a name that contains spaces. A copy
keeps the original's drivers, input wires and ranges; copying an import
root copies its whole subgraph. Imported nodes cannot be renamed. `delete`
refuses cameras, import roots, and any object that is a parent, path or
aim target or is read by another node.

## 3. Expressions

`expr TARGET "EXPRESSION"` drives a writable scalar port or object
parameter. The second argument is **one scene word**; the grammar below
consumes its contents. To put a path literal inside that word, use single
quotes in scene text, e.g.:

```text
load channel ramp.chan
name ramp
add sphere 4
name hero
expr /obj/hero/ty "2 + 8 * ch('/ch/ramp/value')"
expr /obj/hero/tx "cos($T * $TAU)"
```

Both quote styles are accepted in the expression grammar (for example
`ch("/ch/music/bass")` in an AST editor). There are no escapes in path
literals; scene-word quoting is unchanged. For `expr`, TARGET must be an
absolute path. An output driven by a table cannot also be driven by an
expression.

```ebnf
expression = sum ;
sum        = product , { ("+" | "-") , product } ;
product    = unary , { ("*" | "/" | "%") , unary } ;
unary      = ("+" | "-") , unary | power ;
power      = primary , [ "^" , unary ] ;
primary    = number | variable | math-call | ref-call | "(" , expression , ")" ;
math-call  = function , "(" , expression , { "," , expression } , ")" ;
ref-call   = "ch" , "(" , path , ")"
           | ("chf" | "cht") , "(" , path , "," , expression , ")" ;
path       = "'" , { path-character - "'" } , "'"
           | '"' , { path-character - '"' } , '"' ;
variable   = "$F" | "$T" | "$FPS" | "$NFRAMES" | "$PI" | "$TAU" | "$E" ;
function   = "sin" | "cos" | "tan" | "atan2" | "abs" | "floor" | "ceil"
           | "round" | "min" | "max" | "clamp" | "lerp" | "fit"
           | "smoothstep" | "pow" | "sqrt" | "exp" | "log" | "noise" ;
number     = (digits , [ "." , [ digits ] ] | "." , digits) ,
             [ ("e" | "E") , [ "+" | "-" ] , digits ] ;
digits     = digit , { digit } ;
digit      = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" ;
```

`path-character` is any non-control character; path segments are validated
after tokenization. Spaces and tabs between expression tokens are ignored.
Sum and product operators associate left; exponentiation associates right
and binds more tightly than a leading sign (`-2^2 = -4`, `2^3^2 = 512`).
Arithmetic uses binary64 numbers. `%` is signed remainder, not the
Euclidean wrapping used for tracks. Division or remainder by zero, an
invalid function domain, and any non-finite result produce a diagnostic;
no host-language coercion is allowed.

| Names | Result |
| --- | --- |
| `$F`, `$T`, `$FPS`, `$NFRAMES` | Sample frame, sample frame divided by FPS, scene FPS, and the configured clip length in frames. Using `$NFRAMES` without a configured length is an error. |
| `$PI`, `$TAU`, `$E` | The usual constants, with `$TAU = 2 × $PI`. |
| `sin(x)`, `cos(x)`, `tan(x)`, `atan2(y,x)` | Trigonometry in radians. `atan2(0,0)` is an error. |
| `abs(x)`, `floor(x)`, `ceil(x)`, `round(x)` | Absolute value and integer rounding; nearest ties go toward positive infinity. |
| `min(x,...)`, `max(x,...)`, `clamp(x,lo,hi)` | Extrema of one or more arguments; clamp inclusively with `lo <= hi`. |
| `lerp(a,b,u)` | `a + (b-a) × u`; does not clamp. |
| `fit(x,a,b,c,d)` | `lerp(c,d,clamp((x-a)/(b-a),0,1))`, requiring `a < b`. |
| `fit01(x,c,d)`, `fit10(x,c,d)`, `fit11(x,c,d)` | Clamped remaps from 0→1, 1→0, and −1→1 respectively, to c→d. |
| `efit(x,a,b,c,d)` | `lerp(c,d,(x-a)/(b-a))` without clamping; requires `a != b`. |
| `sign(x)`, `deg(x)`, `rad(x)` | Sign (−1, 0, or 1), radians to degrees, and degrees to radians. |
| `modulo(a,b)` | `a - b × floor(a/b)`, requiring a nonzero divisor. |
| `rand(seed)` | Deterministic hash in [0, 1): truncate the seed, reduce modulo 2³², apply the noise mix below, and divide by 2³². |
| `smoothstep(a,b,x)` | `u² × (3-2u)`, where `u = clamp((x-a)/(b-a),0,1)` and `a < b`. |
| `pow(x,y)`, `sqrt(x)`, `exp(x)`, `log(x)` | Real power, nonnegative square root, base-e exponent and natural log (positive argument). |
| `noise(x[,seed])` | Deterministic one-dimensional value noise, defined below. |

`@constructive-3d/core` defines the functions below in `pattern-noise.ts`. They generate
values over a plane for patterns such as textures, clouds and water. Each
is a pure function based on an integer hash, so a pattern is the same on
every machine. A `seed` is a whole number (0 where left out). A
`period` above 0 makes the noise repeat every that many units both ways,
so that an image of it can be laid edge to edge; a second period after
it, where given, is the one along y.

| Names | Result |
| --- | --- |
| `noise2(x,y[,seed[,period[,periody]]])` | Gradient noise over a plane, from −1 to 1, 0 at every whole-numbered point. |
| `fbm(x,y[,octaves[,gain[,seed[,period[,periody]]]]])` | `noise2` summed over `octaves` scales (4; 1 to 12), each twice as fine and `gain` (0.5) as strong as the last, divided by the sum of the strengths: from −1 to 1. |
| `ridged(...)`, `billow(...)` | The same sum, of `1 − |noise2|` (sharp ridges) or of `|noise2|` (rounded billows): from 0 to 1. Arguments as `fbm`. |
| `worley(x,y[,seed[,period]])` | Cell noise: one point is scattered in each unit square, and this is the distance to the nearest. |
| `worley2(x,y[,seed[,period]])` | The distance to the second nearest point less the distance to the nearest: 0 along the lines where two cells meet. |
| `cell(x,y[,seed[,period]])` | A fixed number in [0, 1) for the cell a place is in, the same all over the cell. |
| `cellx(x,y[,seed[,period]])`, `celly(...)` | Where a place is in its cell: how far it is from the nearest point along x, and along y (`worley` is the length of the two). With `cell` for an angle, a shape of any outline can be drawn in every cell, each turned its own way. |
| `checker(x,y)` | 0 or 1, in squares one unit across. |
| `brick(x,y,length,height[,mortar])` | Bricks in courses, each half a brick along from the one below: how far a place is into its brick from the joint round it, 0 anywhere in a joint `mortar` wide. |
| `brickid(x,y,length,height[,seed[,columns[,rows]]])` | A fixed number in [0, 1) for the brick a place is in. With `columns` and `rows` the numbers repeat every that many bricks along and courses up. |
| `fract(x)`, `step(edge,x)`, `mix(a,b,u)`, `hypot(x,y)` | `x − floor(x)`; 0 below the edge and 1 from it; the same as `lerp`; `sqrt(x² + y²)`. |
| `bias(x,b)`, `gain(x,g)` | `x` in [0, 1] bent toward 0 or 1 (`b` below or above 0.5), or toward the ends or the middle (`g` below or above 0.5), keeping 0 and 1 (and for `gain` 0.5) where they are. `b` and `g` lie strictly between 0 and 1. |

A host evaluates an expression many times, once for each pixel of an
image, by compiling it:
`compileExpression(parseExpression(text, source, { attributes: true }), names, { seed })`
gives a function of the values of `names` (such as `['@x', '@y', '$T']`),
in that order. It reads no channels. `seed` is added to the seed of
every noise in the expression, so one number varies a whole pattern.

For `noise`, let `i = floor(x)`, `u = x-i`, and `s` be the seed (default
0). Require `i`, `i+1`, and `s` to be safe integers. Compute a lattice
value `h(j)` in [−1, 1]: start with `n = uint32(j) XOR uint32(s)`; then
`n = (n XOR (n >>> 16)) × 0x7feb352d`,
`n = (n XOR (n >>> 15)) × 0x846ca68b`,
`n = n XOR (n >>> 16)`. Bit operations, including the logical right shift
`>>>`, and multiplications are unsigned modulo 2³²; `uint32` means
Euclidean modulo 2³². Return
`lerp(h(i),h(i+1),u² × (3-2u))` where `h(j) = 2n/4294967295 - 1`.

`ch(path)` reads a scalar channel at the current sample frame or a scalar
object parameter at the current scene frame. It reads authored/evaluated
local parameters, not values adjusted by world constraints. `chf(path,f)`
reads a **channel** at the given signed, possibly fractional frame;
`cht(path,t)` does the same at `t × fps`. They do not run scene events at
the queried time. A channel may depend on other channels and audio, never
on objects;
live sources have no off-time reads. Within a sampled channel expression,
`$F`, `$T`, and implicit `ch()` use the queried sample time. In object
expressions they use the current scene time.

`add /ch/NAME ramp` defines a scalar ramp. Use `set stops JSON` to
give it a nonempty array of `{"pos":0,"value":0,"interp":"linear"}` objects.
Positions must be distinct and in [0, 1]; the evaluator sorts the stops.
The left stop controls interpolation to the next: `linear` (default),
`smooth` (smoothstep), or `constant` (hold until the next stop).
`chramp(path,u)` reads a ramp at position `u`, clamped to [0, 1], holding
the endpoint values outside its stops. An ordinary channel read samples
the ramp at position 0.

`range TARGET MIN MAX [clamp|error]` declares inclusive bounds on an
absolute numeric parameter or port path. Bounds must be finite with
`MIN <= MAX`. The default `clamp` bounds the evaluated value;
`error` reports `range-violation` instead. Ranges apply before consumers
read the value, including before object transforms and constraints.
They bound local parameters, not constrained world-space positions.
An explicit color range takes precedence over the default [0, 1] clamp.

An implementation must parse to an AST, check operator/function arities and
literal reference paths, and extract a dependency edge for every reference,
including those in the time arguments. Edges used by range-limited bindings also
count when checking cycles. A change of sample time does not remove a
dependency or permit self-reference. No dynamic paths, mutable variables,
assignment, host JavaScript evaluation, or other side effects are allowed.

## 4. Evaluating a frame

A scene has integer frames `f = 0,1,2,…` at `t = f / fps`. The configured
finite positive FPS defaults to 30; display refresh, wall-clock time, and
audio buffer callbacks do not advance the evaluator. Compile once, then
run **six phases** for each frame. Replay from setup or from a matching
checkpoint must produce the same result as sequential evaluation for
deterministic sources. A failed frame emits a diagnostic, not a partial
snapshot or a committed checkpoint.

### Compilation

Use the [scene file and text expansion rules](#scene-files).
Expand and parse setup and timed commands, preserving source locations and
token boundaries.
Build object/channel tables and lower `register`, `ref`,
`path`, `lookat`, `children lookat`, and `expr` to typed dependencies.
Resolve names, check operands and frame ranges, and reject a cycle with
its ordered dependency path. A stable topological order breaks ties by
canonical node/port path (ascending UTF-8 bytes); source order is retained
only where specified. Validate the union of dependencies, even for
bindings with disjoint active ranges. Constraint and hierarchy dependencies
must be included, at the level of the values each operation reads/writes.

`register` requires a numeric channel and drives a supported scalar
translation, rotation, material, or light property. A bare channel name
selects its sole `value` port; an absolute channel path can select a
named output of a multi-output node. `ref` reads any exposed
scalar parameter, applies `scale × value + offset`, and writes a supported
scalar parameter. Object reads are always at the current frame; `FREQ`
and `SHIFT` in a `ref` command have no effect. For `register`, omitted
frequency, scale, offset, and shift are 1, 1, 0, 0. Constraint and driver ranges are
inclusive, default to `0..∞`, and have nonnegative integer endpoints when
specified. Source bindings persist until their range ends, not until an
event happens to write the same parameter.

### Phase 1: Timed events

Apply every `at f COMMAND …` in expanded source order, with the current
selection left by setup and earlier events. Events may select existing
objects and update authored properties. They must not change topology
(create, delete, rename, reparent, or install bindings), schedule further
events, change the clock, or trigger output. Validate each event against
the objects available at its source and the selection at its execution
point. The first evaluation applies frame 0 events before sampling.

Timed property edits persist in the authored state until another event
changes the property; they do not interpolate between frames.
`at 1 diffuse 1 0 0 1` needs no trailing `hold`. Channel extend modes
(`hold`, `clamp`, `cycle`, and `wrap`) are not modifiers for `at`.

### Phase 2: Channel context

Evaluate frame-local audio nodes (§7) before channels.

Resolve demanded channel samples in dependency order. A `.chan`
file is a nonempty table of finite `x y` rows. Ignore `x` for sampling.
Its cadence defaults to one row per scene frame, and its default sampling
is `step` and `wrap`. For a table whose sample rate is explicit, convert
sample frame `q` to row coordinate `r = q × sampleRate / fps`. Otherwise
`r = q`. A registration queries frame `q = freq × f + shift`.

For either mode let `i = floor(r)` and `a = r-i`. A lookup of integer
index `j` uses `j - N × floor(j/N)` in `wrap` or
`clamp(j,0,N-1)` in `clamp`, for track length `N`.
`step` reads index `i`; `linear` interpolates the looked-up values at
`i` and `i+1` using `a`. In `wrap` mode linear interpolation can cross
the last-to-first boundary. Sampling an empty table is invalid.
`cycle` is an alias for `wrap`; `hold` is an alias for `clamp`.
JSON tracks accept `boundary` or its alias `extend`.
`set extend MODE` or `set boundary MODE` (also
`set /ch/NAME/extend MODE` or `set /ch/NAME/boundary MODE`) overrides a loaded
table's mode. On other deterministic channels it extends the scene frame
domain: `hold` clamps to frame zero and, when known, the last frame;
`cycle` wraps by the configured frame count, which is required.

Create a channel operator with `add /ch/NAME TYPE`. Each has a numeric
`value` input and output. Drive the input with `connect` or `expr` at
`/ch/NAME/value` or `/ch/NAME/input/value`. Read the output as
`ch('/ch/NAME')` or `ch('/ch/NAME/value')`. Use the explicit input path
to range the input separately from the output.

| Type | Properties and evaluation |
| --- | --- |
| `limit` | `min` and `max` are optional bounds. `type` is `clamp` (default), `loop` (wrap to the lower bound at the upper bound), or `zigzag` (reflect at each bound). Loop and zigzag require finite, distinct bounds. Optional positive `quantize` rounds to the nearest zero-based step (ties toward positive infinity), then clamps again. |
| `lag` | `lagUp` and `lagDown` are nonnegative time constants in seconds (both default to 0.1). Starting at the frame-zero input, approach each new input by `1 - exp(-1 / (fps × tau))` of the gap. A zero time constant snaps in that direction. |
| `spring` | Positive `stiffness` (120), nonnegative `damping` (12), positive `mass` (1). Starts at the frame-zero input with zero velocity. Advances the damped harmonic oscillator exactly over each fixed frame step, holding that step's target at the input sampled for the step. |
| `filter` | Nonnegative `width` in seconds (0.2), `type` is `gaussian` (default) or `box`. At each integer center, read offsets `-r…r` where `r = floor(width × fps / 2)`. Clamp each sample to the scene frame domain. Box weights are uniform; Gaussian weights are `exp(-2 × (offset/r)^2)`, normalized to sum to 1. A zero radius passes the input through. |

Temporal operators compute their samples from scene inputs, not playback
state. Lag, spring, and filter interpolate fractional samples between
integer results when smoothing. Operators requiring history reject
dependencies on current-frame-only audio or live channels. Limit and
zero-duration lag/filter can consume those channels at the current frame.

This phase establishes channel outputs as functions of sample time. If an
object's `chf` or `cht` time argument depends on another object parameter,
the sampler is called on demand once that argument is known in phase 3.
The channel subgraph still has no object inputs.

### Phase 3: Object parameters

Evaluate procedural geometry nodes (§7) after channels and before objects.

Start with the authored values from setup and phase 1. Resolve active scalar
drivers in dependency order. A driver overrides the authored value for
that frame; it does not mutate the authored value. An authored value
becomes visible again when its driver is inactive. Two simultaneously
active scalar drivers for the same port are an error, even if they would
produce the same value. Clamp computed color components to [0,1] before
exposing them to readers. `expr` and `ref` write absolute rotation angles.

All transform nodes expose parent-local position `tx ty tz`, Euler angles
`rx ry rz`, and scale `sx sy sz`. Material and light scalar ports include
`diffr diffg diffb diffa`, the corresponding `spec*` and `amb*` components,
and, for materials, `shine`. Camera scalar ports additionally include
`fovy`, `znear`, `zfar` and the lens parameters of §1 Lens, sensor and
shutter; beams have `diff*`, `spec*` and `amb*` plus
`length`, `width`, `spread`, `intensity` and `haze`; lights also have the lighting ports of §1 Lighting, and materials `emis*`, `roughness`, `metalness`, `transmission`, `ior`, `clearcoat`, `clearcoatRoughness`, `sheen`, `sheenRoughness`, `anisotropy`, `subsurface`, `bumpScale` and `wetness`. Reading or writing an unsupported parameter
is an error. A stored node definition may expose more scalar ports with
explicit types; names are not inferred from an expression.

A rotation driven by `register` instead writes the authored axis angle
plus an accumulated delta. The delta is zero at its first active frame
and then adds `scale × (sample(f-1) - sample(f))` at each active frame,
using the same frequency and shift for both samples. Offset cancels.
This is equivalent to `scale × (sample(START) - sample(f))` for
deterministic inputs. The delta applies to the current authored angle,
so timed edits to that angle still take effect.

### Phase 4: Unconstrained transforms

Transform edits apply to the current object in command order:

| Command | Effect |
| --- | --- |
| `position X Y Z` | Sets the translation in parent space. |
| `translate X Y Z` (also `m` or `mv`) | Adds to the translation in parent space. |
| `rotate DEG X Y Z` | Rotates the current orientation about a nonzero axis in parent space; leaves translation unchanged. |
| `scale X Y Z` | Multiplies the scale along the object's local axes. |
| `matrix M0 … M15` | Sets the local affine matrix in column-major order. |

Use a right-handed coordinate system, Y up, with column vectors. Angles in
scene parameters are degrees. Apply fixed-axis X, then Y, then Z rotations
using the right-hand rule: `R = Rz · Ry · Rx`. This object convention is
intentionally different from `R = Rx · Ry · Rz` in a [procedural geometry
descriptor](#built-in-nodes).
Construct `M_local = T × R × S` and compose
`M_world = M_parent × M_local` top down; a root's parent is identity.
Serialize matrices column by column. A static affine `matrix` may be
preserved as written; a node whose matrix is to be decomposed for TRS
drivers or constraints must admit a non-sheared, nonsingular TRS
representation. Use column lengths as scale magnitudes and normalize
the columns for rotation; assign a negative determinant to the Z scale
so the rotation is proper. If Euler angles are needed, take
`ry = asin(clamp(-R[2,0],-1,1))`,
`rx = atan2(R[2,1],R[2,2])`, and `rz = atan2(R[1,0],R[0,0])`
using zero-based row/column indices; if `abs(cos(ry)) <= 10⁻⁸`,
use `rx = 0` and `rz = atan2(-R[0,1],R[1,1])`. Convert to degrees.
Reject a projective or non-finite matrix.

The setup command `camera lookat X Y Z` sets an authored camera direction
towards a point in its parent space (world space for a root camera).
It does not create a target dependency; `lookat CAMERA TARGET` does.

### Phase 5: Constraints and final transforms

Read **final** positions/transforms for all declared dependencies, not the
preliminary positions of another constrained node. Execute the constraint
DAG in dependency order, recomposing descendants when an ancestor changes.
A node has at most one active translation constraint and one active
orientation constraint. These override their respective unconstrained
values in the snapshot, not the phase-3 values. More than one constraint
writing the same component in overlapping ranges is a compile error.

- **Path.** `path TARGET CURVE [DX DY DZ [FREQ_OR_EXPR [SHIFT [START END]]]]`
  samples the curve at vertex coordinate `u = freq × f + shift` when
  the operand is a numeric literal (defaults: frequency 1 and shift 0).
  A non-literal operand is one scene word containing a §3 expression;
  its value at the current frame is the vertex coordinate before adding
  `SHIFT`, not a frequency. References resolve relative to the follower.
  For example, `path Tour Rail 0 0 0 "ch('/ch/travel')"` follows the
  channel's output directly, with 0 at the first vertex and 0.5 halfway
  to the second. For curve vertices `P`, let `i = floor(u)` and
  `a = u - i`. Linearly interpolate between
  `P[wrap(i, P.length)]` and `P[wrap(i + 1, P.length)]` with weight
  `a`, using the phase-2 integer wrapping rule, including the last-to-first
  segment. Transform the sampled point by `M_curveWorld`, then add the
  world-space offsets (default zero) to get `goalWorld`. The follower
  local translation is the XYZ of `inverse(M_parentWorld) × goalWorld`.
  Use authored vertex order, not arc length. Empty paths or a singular
  parent inverse are errors.
- **Camera follow.** `camera follow CAMERA CURVE PROGRESS [DX DY DZ]`
  constrains both position and orientation. Resolve the camera and curve
  by bare name or absolute object path. Author a polyline as described in
  [scene primitives](#scene-primitives).
  `PROGRESS` is a literal or one scene word containing a §3 expression
  resolved relative to the camera. Clamp its finite value to [0,1], then
  multiply it by the total length of the curve in its final world space.
  Interpolate along that distance and add the optional world-space XYZ
  offset (default zero). For example,
  `camera follow Tour Rail "$F / 240" 0 1.7 0` travels the path in 240 frames.
  For repetition, use a repeating progress expression or loop the clip
  in the player.

  Camera −Z points along the forward tangent in authored vertex order,
  even if progress decreases. Skip zero-length segments; use the outgoing
  tangent at a corner and the last nonzero tangent at the end. A path
  with no nonzero segment is an error. Use the camera's authored `up`
  (world +Y by default), the look-at fallback for a parallel or zero hint,
  and the same parent/scale rules as look-at. The offset does not change
  the tangent. This is a setup constraint for the whole timeline and
  cannot be combined with `path` or an object `lookat` on the same camera.
  To render PNGs from the [camera-path example](examples/camera-path.c3d),
  run from the repository root with [`constructive-3d`](../packages/cli/README.md):

  ```sh
  npx constructive-3d render docs/examples/camera-path.c3d --t 0.05,0.55 --out shots
  ```

  To evaluate the authored progress and the rest of the scene at each frame,
  use `--frames 0-240` instead of `--t 0.05,0.55`. `--t` uses
  `EvaluateFrameOptions.cameraProgress`, `{ camera, progress }`, which
  replaces the progress expression of the named camera (canonical object
  path) for that evaluation; it is an error if that camera has no active
  follow path at the frame.
- **Look-at.** Let `d = normalize(targetWorld - subjectWorld)` where
  the two positions are the corresponding origins. Coincident origins
  leave the subject's unconstrained orientation unchanged. The up hint
  is world +Y unless supplied by the camera's authored `up` or by a
  stored constraint's world-space up prop. A zero hint, or a normalized
  hint with `abs(dot(hint,d)) >= 1 - 10⁻⁸`, uses the world axis least
  aligned with `d` (ties X, Y, Z). Set `z = d` for geometry and nulls;
  set `z = -d` for cameras, spot and area lights and beams. Then `x = normalize(up × z)`,
  `y = z × x`, and `R_lookat = [x y z]` in world space. Point,
  directional, ambient and hemisphere lights are not valid look-at subjects.

For a positive uniform-scale parent, compute the local rotation as
`R_local = inverse(R_parent) × R_lookat`. For a nonuniform or reflected
parent, use its full invertible world linear transform `A`. Set
`z_local = normalize(inverse(A) × z) × sign(Sz)`; project
`inverse(A) × y` perpendicular to `z_local`, normalize it, and
multiply by `sign(Sy)` to get the local up axis. Form the local X axis
as up cross Z and recompute Y as Z cross X. Apply the same signed-axis
rule if the subject itself has negative Y or Z scale under a uniform
parent. Zero Y/Z scale or a singular parent is an error for a noncoincident
look-at. This keeps local scale unchanged and the transformed forward axis
aimed at the target. Under shear or nonuniform scale the resulting world
matrix need not have orthogonal columns; matching every world basis axis
exactly and preserving local scale are not in general both possible.

A look-at reads its own **position**, not its own final rotation. Two
root objects may face one another if neither's position depends on the
other's rotation. A parent aiming at a child whose position needs that
same parent rotation is a cycle. Path reads the curve world matrix,
the parent inverse, and any position expression dependencies; parenting
reads the parent's final world matrix. These
dependencies ensure a chain resolves within one frame. `children lookat`
expands to one constraint per direct transform child at compilation.

### Phase 6: Snapshot

Produce an immutable, renderer-independent snapshot. It contains frame
and time, visible scene data, authored/evaluated scalar outputs, and final
local and world transforms. Run extension nodes at this point if contexts
are registered (§7). Camera and light pose must reflect final
constraints. An exporter or `@constructive-3d/threejs` must consume these results,
not run a second animation or constraint pass.

## 5. Audio and spectral channels

| Tier | Source and contract |
| --- | --- |
| **1 — deterministic tables** | `@constructive-3d/core` accepts `.chan` files and JSON multi-channel tracks. Example: `{"sampleRate":30,"boundary":"clamp","interpolation":"linear","channels":{"bass":[0,1],"onset":[0,0]}}`. Rate is finite and positive, channels are nonempty equal-length finite arrays, and omitted sampling options use phase-2 defaults. Authors can supply `loudness`, `bass`, `mid`, `treble`, `onset`, `travel`, or any valid port names. |
| **2 — host-analyzed audio** | The `/audio` nodes in §7 (`file`, `mic`, `fft`, `envelope`) publish features the host supplies per frame in `EvaluateFrameOptions.audio`. Core does not decode or analyze audio, so results are portable only when the host supplies recorded features. |
| **3 — live channels** | Declare ports in `CompileOptions.liveChannels`, e.g. `{ music: ['bass', 'mid'] }`, to create `/ch/music` with those ports. Supply each frame's numbers in `EvaluateFrameOptions.liveChannels`, keyed by channel name or path, as `{ bass: 0.4, mid: 0.1 }` or `{ timestamp, values }`; a missing value is an error. Off-time reads of a live channel (`chf`, `cht`, a `register` with non-default frequency or shift) are errors, and `evaluateFrame(..., { deterministic: true })` rejects a scene with live channels. Imported scenes do not receive the host's live channels. |

These tiers do not make video frames an audio playback clock. Input
resolution and audio I/O belong to the host; playback, mixing, device
permissions, and media container output are outside this contract.

## 6. Core contract and conformance

These TypeScript shapes describe the API boundary.

```ts
interface Diagnostic {
  readonly code: string;
  readonly message: string;
  readonly source?: { readonly file: string; readonly line: number };
  readonly dependencyPath?: readonly string[];
}
interface EvaluationGraph {
  readonly name: string;
  readonly nodes: readonly GraphNode[];
  readonly edges: readonly GraphEdge[];
}
type DisplayLook = 'film' | 'punchy' | 'soft' | 'warm' | 'cool' | 'mono';
interface ColorGrade {
  readonly contrast: number;
  readonly saturation: number;
  readonly temperature: number;
  readonly tint: number;
  readonly vignette: number;
}
interface GlareSettings {
  readonly amount: number;
  readonly threshold: number;
}
type RenderPass = 'depth' | 'normal' | 'position' | 'albedo' | 'diffuse-direct' | 'diffuse-indirect' |
  'glossy-direct' | 'glossy-indirect' | 'transmission-direct' | 'transmission-indirect' |
  'emission' | 'environment' | 'ao';
interface CompiledScene {
  readonly fps: number;
  readonly frameCount?: number;
  readonly graph: EvaluationGraph;
  readonly ranges?: Readonly<Record<string, { readonly min: number; readonly max: number; readonly mode: 'clamp' | 'error' }>>;
  readonly liveChannels: readonly string[];
  readonly view?: {
    readonly camera?: string;
    readonly backgroundColor?: readonly [number, number, number];
    readonly display?: 'none';
    readonly transform?: 'standard' | 'agx';
    readonly look?: DisplayLook;
    readonly exposure?: number;
    readonly grade?: Partial<ColorGrade>;
    readonly glare?: GlareSettings;
    readonly passes?: readonly RenderPass[];
  };
  readonly world?: {
    readonly origin?: { readonly lat: number; readonly lon: number; readonly elevation: number };
    readonly datetime?: string;
    readonly timezone?: string;
    readonly timescale: number;
    readonly sky: boolean;
    readonly skyLighting?: boolean;
    readonly sun: boolean;
    readonly skyLightIntensity?: number;
    readonly sunIntensity?: number;
    readonly haze?: { readonly density: number; readonly color: readonly [number, number, number]; readonly anisotropy: number; readonly height: number };
    readonly environment?: EnvironmentSettings;
  };
  readonly ambientOcclusion?: { readonly enabled: boolean; readonly radius: number; readonly strength: number };
  readonly pathTracing?: PathTracingSettings;
}
interface FrameSnapshot {
  readonly frame: number;
  readonly time: number;
  readonly fps: number;
  readonly objects: readonly ObjectSnapshot[];
  readonly cameras: readonly ObjectSnapshot[];
  readonly lights: readonly ObjectSnapshot[];
  readonly channels: Readonly<Record<string, number>>;
  readonly contexts?: Readonly<Record<string, readonly ContextNodeSnapshot[]>>;
  readonly displayTransform?: 'standard' | 'agx';
  readonly displayLook?: DisplayLook;
  readonly displayExposure?: number;
  readonly displayGrade?: ColorGrade;
  readonly displayGlare?: GlareSettings;
  readonly renderPasses?: readonly RenderPass[];
  readonly world?: {
    readonly origin?: { readonly lat: number; readonly lon: number; readonly elevation: number };
    readonly timezone?: string;
    readonly time?: string;
    readonly epochMs?: number;
    readonly sun?: { readonly azimuth: number; readonly elevation: number; readonly direction: readonly [number, number, number] };
    readonly daylight: number;
    readonly sky: boolean;
    readonly skyLighting: boolean;
    readonly sunLight: boolean;
    readonly skyLightIntensity: number;
    readonly sunIntensity: number;
    readonly haze?: { readonly density: number; readonly color: readonly [number, number, number]; readonly anisotropy: number; readonly height: number };
    readonly environment?: EnvironmentSettings;
  };
  readonly ambientOcclusion?: { readonly enabled: boolean; readonly radius: number; readonly strength: number };
  readonly pathTracing?: PathTracingSettings;
}
type Result<T> = { readonly value: T } |
  { readonly diagnostics: readonly Diagnostic[] };
declare function compileScene(source: SceneSource, options?: CompileOptions): Result<CompiledScene>;
declare function evaluateFrame(scene: CompiledScene, frame: number, options?: EvaluateFrameOptions): Result<FrameSnapshot>;
```

`GraphNode` and `GraphEdge` follow §2. `SceneSource` carries root path
and text; compile options supply asset lookup, FPS, optional frame count,
live channel declarations, and optional extension context definitions.
`ranges` is keyed by parameter path (`range`, §3), `liveChannels` lists the
declared live channel paths, and `cameras` and `lights` are the entries of
`objects` of those kinds. `EnvironmentSettings` and `PathTracingSettings`
hold the `world environment` and `pathtrace` settings of §1.
The compiled scene also owns its immutable assets, setup, and event plan.
`ObjectSnapshot` carries canonical path, kind, optional parent path, final
local and world matrices, scalar parameters, and the applicable geometry,
visibility, camera, light, beam, and material data. A frame number must be a
nonnegative safe integer and, if length is supplied, less than that length.

Store scene compiler fixtures under `conformance/compiler/`. Use
`cases/<case>.c3d` and adjacent input assets; put expected snapshots or
diagnostics in `expected/<case>.json`. A fixture specifies its FPS and
requested frames or relies on defaults documented with the case.
Core Jest tests should read these fixtures and compare identifiers and
diagnostics exactly, with an absolute numeric tolerance of `1e-6` for
snapshots. Expected results must follow this specification.

Coverage should include frame-zero events and quoted tokens; signed,
fractional and wrapped/clamped samples; rotation start and bounded
drivers; expression precedence and forbidden syntax; independent objects
and reversed-order reference chains; ambiguous writes and cycle paths;
curve and follower parents; explicit look-at up, degenerate directions
and scaled parents; replay versus sequential stepping; and a multi-output
recorded audio-feature table.

For example, with the following scene and a `ramp.chan` containing the two
rows `0 0.25` and `1 0.75`, the camera remains independent of the sphere.

```text
load channel ramp.chan
name ramp
add sphere 4
name hero
at 0 s hero
at 0 position 3 0 0
expr /obj/hero/ty "8 * ch('/ch/ramp')"
```

At frames 0, 1, and 2, `/obj/hero` has local and world translations
`(3,2,0)`, `(3,6,0)`, and `(3,2,0)` respectively.

## 7. Context registry

A host supplies plugin definitions through `CompileOptions.contexts`.
Each definition has a distinct `name` matching `^[a-z][a-z0-9_-]*$` (without
the slash), a `stage`, and a list of `nodeTypes`. The names `obj`, `ch`,
`sim`, `audio`, and `img` are reserved. One `{ name: 'geo', stage: 'geo', nodeTypes }`
entry can extend the built-in geometry context. It cannot replace built-in
node types.
Other host contexts must use the `evaluate` or `output` stage.
The `geo` entry may also supply `augmentNodeTypes`, a list of entries keyed
by built-in `type`. An entry can add `inputs` and `props` and specify
`tileSourcePorts` for that type. This extends its interface without replacing
its evaluator. Each built-in type may be augmented at most once.
`BUILTIN_CONTEXTS` lists the built-ins, including the reserved `sim` entry.
`createContextRegistry(extensions?)` provides the combined definitions by
name. There is no fixed limit on the number of contexts.

The order is **audio → channels → geometry → objects → media → projectors → evaluate plugins →
output plugins**. Dependencies cannot reach a later stage; cycles are
invalid even within one stage.

- **`geo`** nodes run with built-in geometry nodes before objects. Their
  evaluators must be pure functions of their declared inputs and props
  because results may be reused when the inputs are unchanged.
- **`evaluate`** nodes run after built-in channels, objects, and constraints.
  They are pure per-frame computations. They can read built-in values and
  other evaluate-stage outputs through declared inputs.
- **`output`** nodes are sinks. They run after all evaluate-stage nodes
  and receive the complete evaluated frame before any output nodes run.
  No node can read an output-stage port. Output side effects and safety
  gates belong to the plugin or host runner, not to scene text; scene
  props and inputs cannot disable a host safety gate.

Each node type is an [operator](#node-types): its `type` is `NS::NAME` (or
`NS::NAME::VER`), unique within its context, and a type without a namespace is
refused. It may also give a `label`, a `menu` path such as `Street/Lighting` for an
editor to group it under, a `description` and an `icon`; none of these is part of its
name. `operatorLibrary(name, version, add)` makes a library of the node types `add`
installs, for `CompileOptions.libraries`; `fromLibrary(release, base, next)` marks
node types a host installs itself as coming from a release. Its
`inputs` and `outputs` declare named ports of type `number`, `vector3`,
`matrix4`, `boolean`, `string`, or `object`. Vectors and matrices contain
3 and 16 finite numbers respectively, with matrices in column-major order.
Its `props` declare named `string`, `number`, `boolean`, or `object` values
with optional `default` and `required` fields. Object values are JSON objects
or arrays. The synchronous `evaluate(ctx)` callback receives frozen
`path`, `frame`, `time`, `fps`, `props` and `inputs`, with `snapshot` on
output nodes only. Undriven inputs and unset optional props are absent.
Return a record of all declared outputs, or return nothing for a node
with no outputs. All numbers in outputs must be finite.

| Setup command | Meaning |
| --- | --- |
| `add /CTX/NAME TYPE` | Create a node in a registered context and make it current. |
| `set KEY VALUE` or `set /CTX/NAME/KEY VALUE` | Set a declared prop. Strings follow the scene word rules; object values use a JSON literal. A later setting overrides an earlier one. |
| `connect SOURCE /CTX/NAME/INPUT` | Wire a typed output to an extension input of the same type. |
| `expr /CTX/NAME/INPUT "EXPRESSION"` | Drive a numeric extension input with the expression grammar in §3. |

Use `set` for a static property, `connect` for a typed wire from an existing
output, and `expr` for a calculated numeric driver. When a type exposes a
property and an input of the same name, its own contract decides how the
two interact; for example, `offset` uses the wired value over the
static property when both are present.

Use `select /CTX/NAME` to make an existing extension node current. Channel
sources use `/ch/NAME/PORT` (or the sole-value shorthand). Object sources
use `/obj/NAME/PARAM`, `/obj/NAME/localMatrix`, `/obj/NAME/worldMatrix`,
or `/obj/NAME/snapshot`. Extension sources use `/CTX/NAME/PORT`.
In an extension expression, `ch()` reads a numeric source at the current
frame; `chf()` and `cht()` still read only built-in channels. Built-in
expressions cannot read plugin outputs.

Core validates registrations, names, types, stages, required props, and
single drivers at compile time. The typed execution graph exposes each extension node
with its context, type, declared ports and configured props, and an edge
for each source read by an input, including reads in expressions. Cycles
are diagnosed with an ordered dependency path. Within each stage, core
runs nodes in topological order with the canonical tie-break from §4.

When a built-in context node is authored or a plugin context is
registered, `FrameSnapshot.contexts` maps context names
(without slashes) to arrays of `ContextNodeSnapshot`, sorted by canonical
path. Each entry contains `path`, `context`, `type`, `stage`, `props`,
`inputs`, and `outputs`. The snapshot and nested values are immutable.
Otherwise, `contexts` is omitted. Object and channel snapshots keep their
existing fields.

### Audio nodes

| Type | Props (defaults) | Inputs | Outputs |
| --- | --- | --- | --- |
| `file` | Required string `asset`, `gain` (1) | — | `signal` (object), `rms`, `peak` |
| `mic` | Optional string `device`, `gain` (1) | — | `signal` (object), `rms`, `peak` |
| `fft` | `fftSize` (2048), `smoothing` (0.8) | `signal` (object) | `bass`, `mid`, `high`, `centroid`, `flux`, `spectrum` (object) |
| `envelope` | `attack` (0.01), `release` (0.1) in seconds | `value` | `value` |

Unmarked ports and props are numeric. Audio nodes can only read other
audio nodes. The host owns device access, decoding, FFT, and stateful
envelope analysis. `EvaluateFrameOptions.audio` supplies a map of
`AudioFrameData` by audio node path (preferred) or name: optional `rms`,
`peak`, `bass`, `mid`, `high`, `centroid`, `flux`, and `spectrum` (an
array of numbers). File and mic nodes emit a signal record with gain-scaled
RMS and peak. FFT outputs use supplied features or zero (empty array for
spectrum); the envelope emits supplied RMS or passes through its input
(zero if undriven). Core does not capture or analyze audio.

`ch('/audio/NAME/PORT')` reads a numeric value at the current frame in a
channel, object, or eligible registry-node expression. Off-frame sampling
of a channel that depends on audio is not supported. Numeric audio
ports can drive a channel or object parameter through `connect`. Audio
and channel ports can also connect to geometry or plugin inputs of
matching type.

### Media and projectors

The `/img` context is separate from the numeric `/ch` network. Its nodes
declare a required string prop `asset` and publish an object on `media`.
Core does not open or decode the asset; paths are relative to the scene
that declares them, like texture assets.

| Type | Asset and sampling |
| --- | --- |
| `image` | Still image. Sample `time` is always 0. |
| `video` | MP4 video. Sample `time` is scene time `$T = frame / sceneFps` plus optional nonnegative `start` seconds (default 0); past the end, hold the last frame. |
| `sequence` | Quoted filename pattern with one run of `#`, e.g. `"slides-####.png"`. `fps` (24), `first` (0), `count` (1), and `start` (0 seconds) select `first + min(count - 1, floor(($T + start) * fps))`; the placeholder width is the minimum number of digits. The sample contains the resolved filename, the file's frame number, and its time from the first sequence frame. |

`projector` is a dedicated digital asset, independent of beams. Connect
an `/img` node's `media` output to its required object input `source`. All
numeric props have matching numeric input ports for live drivers or `expr`;
a driven input overrides its prop. Stored graphs retain these settings.
A panel can use `applySceneCommand(..., 'set KEY VALUE', path)` to edit props
and `connect /img/NAME/media /obj/NAME/source` to replace the source wire.

| Props | Meaning and defaults |
| --- | --- |
| `tx`, `ty`, `tz` | Position in scene metres (all 0). |
| `pan`, `tilt`, `roll` | Angles in degrees (all 0). With zero angles the projector faces −Z; positive pan turns towards +X, positive tilt towards +Y, and positive roll turns the horizontal raster axis towards its vertical axis. |
| `fovX`, `fovY` | Full horizontal and vertical fields of view at zero keystone (40°, 25°), strictly between 0° and 180°. |
| `keystoneX`, `keystoneY` | Perspective correction (both 0), with sum of absolute values below 1. For raster coordinates `u, v` in [−1, 1], the nominal angular slopes are divided by `1 + keystoneX * u + keystoneY * v`. |
| `brightness` | Nonnegative intensity multiplier (1; 0 disables projection). |
| `range` | Positive maximum throw distance in metres (100), measured along each ray. |

```
add /img/pattern video
set asset pattern.mp4
add /obj/projector projector
set ty 3
set fovX 48
set fovY 28
connect /img/pattern/media /obj/projector/source
```

The projector publishes evaluated optics, orientation, and media sample
on `projector` in `FrameSnapshot.contexts.obj` (read via `frameProjectors`).
Three.js shows a frustum and an additive surface preview, seeking a
`THREE.VideoTexture` by scene time for video (serve MP4s with HTTP byte-range
support). Its preview does not cast
projector shadows. Blender Cycles renders a textured spot with real shadows;
video decoding uses `ffmpeg` and `ffprobe` on PATH.

`inspectProjector` in `@constructive-3d/core` casts a grid through raster cell centers.
Pass target IDs and world-space triangle meshes and/or the footprints
and terrain used by `inspectBeam`. The nearest hit per ray is reported:
target hits are on-target, non-target object hits beyond the nearest
sampled target plane are overspray, and other hits are obstructions.
A rear surface in shadow is not counted. With no sampled target depth,
non-target hits are obstructions. Increase the grid resolution or reduce
the footprint/terrain sampling interval for small details.

To try [the projector scene](examples/projector.c3d), copy it into a
working directory and generate a test clip alongside it:

```sh
ffmpeg -f lavfi -i testsrc2=size=320x180:rate=24 -t 2 -pix_fmt yuv420p pattern.mp4
constructive-3d-blender projector.c3d --frame 12 -o projection.png
```

### Geometry nodes

`tileSource` publishes a serializable reader descriptor on its object
output `source`. Compilation and evaluation do not fetch data:

```
add /geo/buildings-data tileSource
set config {"kind":"socrata","url":"https://example.com/resource/demo.geojson","bounds":[-75.1,40,-75,40.1],"origin":{"lat":40,"lon":-75,"elevation":0},"minZoom":12,"maxZoom":17,"idField":"id","geomField":"shape"}
```

The required object prop `config` and its output edges round-trip in the
storage graph. A host supplies the reader for `kind` and connects this
output to a tile-aware geometry builder's `source` input. If the host
declares named secondary object inputs on the builder, additional
`tileSource` outputs may connect to those inputs with ordinary `connect`
statements and storage graph edges. The primary `source` input determines
the viewport grid and scene origin for the builder. Bounds are WGS84
`[west,south,east,north]`; the origin defines the local scene frame.
For the standard query-tile host, a secondary source's `config` may specify
`"marginMeters": 250` to expand its query around the primary cell by an
approximate distance in metres. The expanded bbox is clipped to the
secondary bounds, and a request that would cover the entire secondary
extent is skipped. The primary query and requested zoom are unchanged.

#### Scene primitives

Create geometry with `add`, then use `name` to give it a stable reference
and edit its transform and material while it is current.
These shorthands create objects, not typed producers. `add cube` starts at
a corner and is 10 metres on each side; `add sphere` defaults to radius
10 metres. In contrast, the [typed primitives](#built-in-nodes) `box`
and `sphere` default to 1 metre on each side and radius 1 metre,
respectively. Object Euler angles compose as `Rz · Ry · Rx`; procedural
descriptor angles compose as `Rx · Ry · Rz`.

| Command | Geometry in local space |
| --- | --- |
| `add cube` | A 10-metre cube with opposite corners at (0, 0, 0) and (10, 10, 10). |
| `add sphere [R [RY [DETAIL]]]` | A sphere centered at the origin, radius 10 by default. `RY` defaults to `R`; unequal radii give an ellipsoid. The tessellation detail defaults to 32. |
| `add grid` or `add grid W H` | An XY plane centered at the origin, 200 by 200 metres if no dimensions are given. |
| `add grid N` or `add grid NX NZ SPACING [X [Z]]` | An XZ grid with `NX` by `NZ` points (or `N` points on each axis), starting at `(X, 0, Z)`. The offsets default to zero, and spacing is 10 metres in the one-operand form. |
| `add circle [R [DETAIL]]`, `add ellipse [RX [RY [DETAIL]]]` | Closed outlines centered at the origin in the XY plane. Defaults are radius 10, radii 10 and 15, and detail 32. |
| `add circleFace [RX [RY [DETAIL]]]`, `add ellipseFace [DETAIL]` or `add ellipseFace RX RY [DETAIL]` | Filled XY discs, with default radii 10 and 10 for a circle, 20 and 10 for an ellipse, and detail 32. |
| `add ring [R [DETAIL]]` or `add ring RX RY DETAIL [WIDTH]` | An XY annulus, centered at the origin. Radius defaults to 10 and detail to 32. |

`add curve` creates an empty curve object. To supply vertices, use
`begin draw` (or `begin`), one XYZ vertex per line,
then `end`. A vertex may be bare or prefixed with `point`, `vertex` or `v`.
The curve becomes current and is not implicitly closed. Repeat the first
vertex at the end if a closing segment is needed.

```text
begin draw
0 0 0
5 2 0
10 0 0
end
name Arc
```

Use [profile sweep](#profile-sweep) and
[footprint extrusion](#footprints-extruded-and-explicit-meshes) to build
surfaces and [copy to points](#copy-to-points) to instance geometry along a curve.

`add grid A B` is the two-operand XY plane form. One operand or three to
five operands select the XZ grid form. Use whole-number grid counts and
tessellation detail, and the operand counts shown above. Core passes
ellipse and ring operands through without enforcing these limits;
Three.js rounds detail down and clamps it to supported bounds, and ignores
operands it does not use. Blender export uses the same geometry adapter.

#### Architectural primitives

Use `add gable [WIDTH [DEPTH [HEIGHT [OVERHANG]]]]`,
`add hip [WIDTH [DEPTH [HEIGHT [OVERHANG]]]]`, or
`add baywindow [WIDTH [DEPTH [HEIGHT [ANGLE]]]]` in setup to create a
geometry object. The equivalent `/geo` nodes use the named props below.
Both forms produce a descriptor `{ primitive, args }` with the primitive
name and all four arguments in command order, including defaults. Objects
use ordinary transforms and materials.

All dimensions are positive finite lengths in local scene units. A roof
has its underside at `y = 0`, with its rectangular eaves centered on the
origin in XZ. Width is along X, depth along Z, and the eave dimensions
are `width + 2 × overhang` and `depth + 2 × overhang`. Overhang is
nonnegative. Height is the rise from the eaves to the ridge. A gable has
two sloping sides and vertical triangular ends, with its ridge parallel
to Z. A hip slopes on all four sides; its centered ridge runs along the
longer eave dimension and has length `|width − depth|`. A square hip
has a single apex.

A bay window is a closed trapezoidal prism with its rear face centered
on X at `z = 0`, its base at `y = 0`, and its three exposed faces
projecting toward +Z. Width measures the rear face, depth measures the
projection, and height measures the vertical extent. Angle in degrees
is measured between a canted side and the plane of the facade, and must
be strictly between 0 and 90. The front face has width
`width − 2 × depth / tan(angle)` and must be positive. The primitive
uses one material; it does not add separate glazing or trim.

Out-of-range dimensions are rejected with `invalid-geometry` at compilation
for `add` and at evaluation for `/geo` nodes.

#### Built-in nodes

| Type | Props (defaults) | Inputs | Outputs |
| --- | --- | --- | --- |
| `box` | `width`, `height`, `depth` (1 each) | — | `geometry` (object) |
| `sphere` | `radius` (1), `segments` (32) | — | `geometry` (object) |
| `transform` | — | `geometry` (object), `tx`, `ty`, `tz`, `rx`, `ry`, `rz` (0 each), `sx`, `sy`, `sz` (1 each) | `geometry` (object) |
| `merge` | — | `a`, `b` (objects), `items` (array of geometries) | `geometry` (object) |
| `copy` | `points` (object), `orient` (`full`), `instances` (`off`), `type` (string), `props`, `bind`, `levels`, `where` (objects), `cell` (number) | `points` (object, overrides prop), `geometry` (object, required unless `type` is set) | `geometry`, `glass`, `points`, `lights` (objects) |
| `difference` | — | `base`, `cutters` (objects, both required) | `geometry` (object) |
| `openings` | `floors`, `floor_height`, `width`, `height`, `sill`, `spacing`, `margin`, `min_facet_width`, `depth`, `mode` (see below) | `base` (object, required), `cutters` (object, optional) | `geometry` (object) |
| `footprint` | `plan` (`rect`), `width`, `depth` (1 each), `wingWidth`, `wingDepth` (see below) | — | `geometry`, `footprint` (objects) |
| `extrude` | `footprint` (object), `height` (1), `base` (0), `roof` (string) | `footprint` (object), `base` (override props) | `geometry` (object) |
| `stack` | `footprint` (object), `storeys` (object, required), `base` (0), `roof` (string) | `footprint` (object, overrides prop), `base` (number, overrides prop) | `geometry` (object) |
| `lsystem` | `axiom` (string, required), `rules` (array of strings, empty), `seed` (integer, required), `generations` (1), `angle` (90°), `step` (1), `marks` (string, empty), `tropism` (`[0, -1, 0]`), `bend` (0°) | — | `geometry`, `polylines`, `polygons`, `footprint`, `points` (objects) |
| `branchTube` | `paths` (object), `radius` (1), `sides` (6), `bark` (0), `ridges` (0), `detail` (`mesh`), `pattern` (`furrowed`), `span` (0), `damp` (0), `resolution` (128), `collar` (0), `young` (0), `color`, `barkColor` (`#rrggbb` strings), `seed` (0) | `paths` (object, overrides prop) | `geometry` (object) |
| `leaf` | `length` (1), `width` (0.25), `arch` (30°), `fold` (0.2), `twist` (0°), `segments` (5), `stalk` (0), `shade` (1), `lobes` (0), `lobeDepth` (0.5), `wave` (0), `veins` (0), `shape` (`lance`), `color`, `tipColor`, `ribColor`, `edgeColor`, `veinColor` (`#rrggbb` strings), `detail` (`mesh`), and for `detail image`: `venation` (`pinnate`), `teeth` (0), `toothDepth` (0.15), `holes` (0), `resolution` (128), `seed` (0); for `shape taper`: `baseTaper` (0.6), `tipTaper` (1); `spray` (0), `sprayLength` (2.2), `twigColor` | — | `geometry` (object) |
| `flower` | `petals` (5), `length` (0.1), `width` (0.05), `open` (65°), `curl` (25°), `layers` (1), `center` (0.02), `fold` (0.15), `shade` (1), `shape` (`spoon`), `color`, `tipColor`, `edgeColor`, `centerColor` | — | `geometry` (object) |
| `fruit` | `size` (0.08), `length` (1), `stalk` (0.02), `sides` (8), `shade` (1), `color`, `tipColor` | — | `geometry` (object) |
| `plantStamp` | `type` (string, required), `props`, `bind`, `points` (objects), `orient` (`full`) | `points` (object, overrides prop) | `geometry` (object) |
| `plant` | `kind` (string) or `definition` (object), `height`, `spread`, `age`, `thickness` (numbers), `params` (object), `seed` (1), `detail` (`mesh` or `image`) | — | `geometry`, `stems`, `leaves`, `points`, `polylines` (objects) |
| `lawn`, `hedge`, `plantBed` | `kind` (string), numbers that are the kind's when -1, colours (strings), `seed` (0), `far`; `outline` (object) on a lawn and a bed, `path` (object) on a hedge, `plants` (object) and `detail` (string) on a bed. From `@constructive-3d/plants`: see "Planting that covers ground" under Plants. | | `geometry` (object); `plantBed` also `points` |
| `stand` | `kind` (`oak`), `sorts` (5), `vary` (0.25), `seed` (1), `points`, `props` (objects), `detail` (string). From `@constructive-3d/plants`: see "A stand of trees" under Plants. | `points` (object, overrides prop) | `geometry`, `points` (objects) |
| `surfacePattern` | `kind` (string) or `definition` (object), `params`, `colors` (objects), `seed` (0), `resolution` (128), `size`, `time` (0), `width` (2), `depth` (2), `lie` (`flat`), `ragged` (0), `tiles` (0: as many as the surface is across, up to 8). Installed by `@constructive-3d/patterns`: see Patterns below. | `geometry` (object, optional) | `geometry`, `image`, `normal`, `roughness` (objects) |
| `clouds` | `kind` (`cumulus`) or `definition` (object), `coverage`, `softness`, `height` (each −1: the kind's own), `scale` (1), `reach` (40), `wind` (270), `speed` (0), `opacity` (1), `horizon` (−1: the kind's own), `seed` (0), `resolution` (−1: the kind's own), `params`, `colors` (objects). Installed by `@constructive-3d/patterns`: see Clouds below. | `time` (number, optional) | `geometry`, `image` (objects) |
| `water` | `kind` (`lake`) or `definition` (object), `width` (40), `depth` (40), `level` (0), `calm` (1), `wind` (0), `cuts` (64), `seed` (0), `resolution` (256), `params`, `colors` (objects). Installed by `@constructive-3d/patterns`: see Water below. | `time` (number, optional) | `geometry`, `image`, `normal` (objects) |
| `ground` | `kind` (`grass`), `params`, `colors` (objects), `width` (40), `depth` (40), `seed` (0), `resolution` (128), `bare` (`earth`), `litter` (`litter`), `path` (`granite`), `response` (1), `uneven` (-1), `cell` (0.5), `sink` (0.04). Installed by `@constructive-3d/patterns`: see Ground that answers below. | `on`, `paths`, `marks`, `relief` (objects, optional) | `geometry`, `mask`, `land`, `grid` (objects) |
| `path` | `points` (object), `width` (1.6), `kind` (`granite`), `edge` (0.5), `verge` (1). Installed by `@constructive-3d/patterns`. | `points` (object, overrides prop) | `geometry`, `marks` (objects) |
| `groundMark` | `field` (`wear`; `shade`, `litter`, `roots`, `surface`, `spill`), `points` (object), `radius` (1), `strength` (1), `soft` (0.6). Installed by `@constructive-3d/patterns`. | `points` (object, overrides prop) | `geometry`, `marks` (objects) |
| `relief` | `width` (40), `depth` (40), `seed` (0), `cell` (0.5), `rise` (0.5), `roll` (0.08), `rough` (0.02), `long` (45), `middle` (6), `short` (0.9), `hills` (0), `beyond` (150), `ridge` (600), `ranges` (0), `erosion` (0). Installed by `@constructive-3d/patterns`. | none | `grid` (object) |
| `scatter` | `count` (40), `width` (40), `depth` (40), `seed` (0), `clear` (0), `apart` (0), `gather` (0.5), `group` (60). Installed by `@constructive-3d/patterns`. | `relief` (object) | `points` (object) |
| `strew` | `kind` (`stones`; `leaves`, `twigs`), `density`, `size` (the kind's when -1), `seed` (0), `far` (24), `reach` (0), `most` (60000), `sunk`, `shade` (the kind's when -1), `around`, `colors` (objects). Installed by `@constructive-3d/patterns`. | `land` (object) | `geometry` (object) |
| `sward` | `kind` (`lawn`; a kind of lawn), `height` (the kind's when -1), `blades` (1500), `seed` (0), `near` (9), `middle` (22), `far` (45), `fade` (0.4), `reach` (0), `edge` (0), `most` (90000), `around` (object), `color`, `tipColor`, `straw` (strings). Installed by `@constructive-3d/plants`. | `land` (object) | `geometry` (object) |
| `herbs` | `clover` (70), `weeds` (2.4), `heads` (5), `flowers` (0.25), `height` (0.085), `far` (30), `fade` (0.4), `reach` (0), `most` (60000), `seed` (0), `around` (object), `cloverColor`, `weedColor`, `headColor`, `flowerColor`, `cloverFlower` (strings). Installed by `@constructive-3d/plants`. | `land` (object) | `geometry` (object) |
| `junction` | *input* `time` (number); `time` (0), `kind` (`cross`; `tee`, `bend`) or `arms` (a list of `east`, `west`, `south`, `north`), `street` (`residential`), `cross` (as `street`), `length` (0), `crossLength` (−1: as `length`), `corner` (1.5), `crosswalk` (3), `crossing` (`zebra`), `control` (`none`; `stop`, `signals`), `signalSide` (`far`; `near`), `cycle` (0), `glass` (`clear`; `tinted`), `trees` (−1), `cars` (−1), `traffic` (−1), `people` (−1), `far` (0), `seed` (0). See Streets below. | | `geometry`, `lanterns`, `trees`, `lamps`, `fittings`, `signals` (objects) |
| `streetGrid` | *input* `time` (number); `time` (0), `columns` (2), `rows` (2), `width` (100), `depth` (60), `street`, `cross`, `lot` (8), `lotDepth` (20), `edges` (`open`; `closed`), `ground` (`paved`; `none`), `fronts` (`all`; `along`), and `corner`, `crosswalk`, `crossing`, `control`, `cycle`, `trees`, `cars`, `traffic`, `people`, `far`, `seed` as a junction has them. See Streets below. | | `geometry`, `lanterns`, `trees`, `lamps`, `fittings`, `signals`, `lots`, `blocks` (objects) |
| `street` | *input* `time` (number); `kind` (`residential`) or `definition` (object), `length` (60), `trees` (−1: the kind's own), `cars`, `traffic`, `people` (numbers: the kind's own), `glass` (`clear`; `tinted`), `time` (0), `far` (0), `seed` (0), `road`, `walk`, `furniture` (objects). Installed by `@constructive-3d/streets`: see Streets below. | | `geometry`, `lanterns`, `trees`, `lamps`, `fittings`, `signals` (objects) |
| `road` | `kind` (`two-way`) or `section` (object: a list of lanes); lengths and colours, the kind's unless set; `centre`, `crosswalks`, `crossing`, `stops`, `ways`, `traffic` (strings). From `@constructive-3d/streets`; see below. | | `geometry` (object) |
| `curb`, `sidewalk` | Lengths and colours, each with a value of its own; `curb` has `paint` (string), `sidewalk` has `paving` (string), `drives` and `zones` (objects). From `@constructive-3d/streets`; see below. | | `geometry` (object); `sidewalk` also `trees` |
| `roadLine`, `roadMarking`, `utilityCover`, `roadPatch` | `kind` (string: the part's first kind), the part's numbers (the kind's unless set) and colours (strings); `utilityCover` and `roadPatch` take a `definition` (object); `roadLine` has `path` (object), `roadMarking` has `text` (string). From `@constructive-3d/streets`; see below. | | `geometry` (object) |
| `bench`, `streetLamp`, `trafficSignal`, `bollard`, `litterBin`, `hydrant`, `bikeRack`, `planter`, `parkingMeter`, `streetSign`, `mailbox`, `treeGrate`, `busShelter`, `utilityPole`, `trafficCone`, `barrier`, `newsbox` | `kind` (string: the part's first kind) or `definition` (object), the part's numbers (none with a value of its own: the kind's is used unless one is set) and colours (strings); `trafficSignal` has `lit` (`green`); `streetSign` has `text` and `cross`, and `newsbox` `text` (strings). From `@constructive-3d/streets`; see below. | | `geometry` (object); `streetLamp` and `trafficSignal` also `lantern` and `points`; `planter` also `points` |
| `car`, `motorcycle`, `tram` | `kind` (string: the first kind) or `definition` (object), the vehicle's numbers (none with a value of its own: the kind's is used unless one is set) and colours (strings); `car` and `motorcycle` have their choices (strings: the kind's own); `tram` has `text` (string). From `@constructive-3d/vehicles`; see below. | *inputs of `car`* `wheel`, `lamp`, `load` (objects) | `geometry` (object); `car` also `glass`, `wheelPlaces`, `lampPlaces`, `loadPlace` |
| `wheel`, `carLamp`, `cargoBody` | `kind` (string: the first kind) or `definition` (object), the part's numbers, choices and colours (the kind's own unless set). The parts a sculpted `car` is put together of, each a node that can be made alone. From `@constructive-3d/vehicles`; see below. | | `geometry` (object); `carLamp` also `glass` |
| `bridge` | `kind` (`suspension`; `grand`, `footbridge`) or `definition` (object), `span`, `side`, `width`, `height`, `tower`, `clear`, `lanes`, `lane`, `walk`, `depth`, `leg`, `tiers`, `crossbars`, `cable`, `hanger`, `hangers`, `far` (numbers: the kind's own), `deck` (`girder`; `truss`), `ends` (`blocks`; `open`), `railing` (`bars`; `none`), `color`, `slab`, `road`, `line`, `center`, `paving`, `pier` (colours) | `geometry`, `lamps` (places) |
| `viaduct` | `kind` (`road`; `rail`, `arches`) or `definition` (object), `length`, `width`, `height`, `piers`, `pier`, `depth`, `lanes`, `lane`, `tracks`, `far` (numbers: the kind's own), `form` (`beams`; `arches`), `parapet` (`wall`; `bars`, `none`), `color`, `road`, `line`, `center`, `paving`, `ballast`, `rail`, `sleeper` (colours) | `geometry` |
| `playground` | `kind` (`neighbourhood`; `pocket`, `adventure`) or `definition` (object), `width`, `depth`, `swings`, `slides`, `climbers`, `pods`, `fence`, `gate`, `seed` (numbers: the kind's own), `surface` (`rubber`; `sand`, `bark`), `floor`, `track`, `podColor`, `color`, `fenceColor` (colours) | `geometry` |
| `swings` | *input* `swing` (number); `kind` (`pair`; `row`, `tot`) or `definition` (object), `seats`, `height`, `bay`, `swing` (numbers: the kind's own), `seat` (`belt`; `bucket`), `color`, `seatColor`, `chain` (colours) | `geometry` |
| `slide` | `kind` (`straight`; `wave`, `tot`) or `definition` (object), `height`, `length`, `width`, `bumps` (numbers: the kind's own), `color`, `chute`, `deck` (colours) | `geometry` |
| `climber` | `kind` (`dome`; `net`, `helix`) or `definition` (object), `radius`, `height`, `bars`, `rings` (numbers: the kind's own), `form` (`dome`; `net`, `helix`), `color`, `net` (colours) | `geometry` |
| `fountain` | `kind` (`basin`; `tiered`, `square`) or `definition` (object), `radius`, `rim`, `wall`, `tiers`, `jets`, `spray` (numbers: the kind's own), `plan` (`round`; `square`), `color`, `water`, `sprayColor` (colours) | `geometry`, `stone`, `water` |
| `monument` | `kind` (`statue`; `column`, `obelisk`) or `definition` (object), `height`, `base`, `width`, `steps`, `figure` (numbers: the kind's own), `form` (`block`; `column`, `obelisk`), `pose` (`idle`; `wave`, `look-up`, `stroll`), `color`, `bronze` (colours) | `geometry` |
| `parkSteps` | `kind` (`flight`; `terrace`, `ramp`) or `definition` (object), `width`, `rise`, `steps`, `tread` (numbers: the kind's own), `sides` (`walls`; `open`, `rails`), `color`, `rail` (colours) | `geometry` |
| `plaza` | `kind` (`square`; `court`, `terrace`) or `definition` (object), `width`, `depth`, `panel`, `band`, `border`, `raised`, `seed` (numbers: the kind's own), `paving` (`panels`; `checker`, `plain`), `color`, `bandColor`, `borderColor` (colours) | `geometry` |
| `person` | *input* `travel` (number); `kind` (`commuter`) or `definition` (object), `travel`, `stride`, `wander`, `seed` (numbers: walking, below), `path` (object), the build's numbers `height`, `shoulders`, `depth`, `limbs`, `head` (none with a value of its own: the kind's is used unless one is set), the choices `pose`, `outerwear`, `hair`, `hat`, `bag`, `carries`, `glasses` (strings: the kind's own), `turns` (object) and colours (strings). From `@constructive-3d/people`; see below. | | `geometry` (object) |
| `buildingRow` | `kinds` (list; the four San Francisco kinds), `count` (6), `lot` (8), `depth` (14), `yard` (0), `gap` (0), `setback` (−1), `ground` (`none`; `lots`), `variety` (8), `run` (3), `histories` (3), `detail` (`lod`; `full`, `panels`, `mass`), `near` (120), `far` (420), `cell` (64), `surfaces` (`mesh`), `seed` (1), and `params`, `parts`, `colors`, `paint`, `floors` for every building. See "Rows" under Buildings. | `points` (object, overrides prop) | `geometry`, `glass`, `ground`, `drives` (objects) |
| `cityBlocks` | *inputs* `lots`, `eye` (objects); `lots` (list, required), `kinds`, `towers`, `houses` (lists), `floors` (3), `storey` (3.3), `tall` (7), `house` (10), `base` (0), `near` (120), `far` (420), `seed` (1), `detail` (`panels`; `full`, `mass`, `auto`, `lod`), `eye` (`[0, 0, 0]`), `fronts` (`all`; `facing`, `one`), `params`, `parts`, `colors` (objects), `paint` (string) | `geometry`, `glass` |
| `city` | `kind` (`switchback`; `crescent`, `climb`), `definition`, the kind's numbers (`width`, `depth`, `fall`, `rise`, `long`, `runs`, `run`, `apart`, `bow`, `road`, `park`, `walk`, `curb`, `grade`, `bank`, `lot`, `plot`, `house`, `gap`, `variety`, `floors`, `cell`, `trees`, `lamps`, `cars`, `near`, `far`, `seed`), `plan`, `sides`, `lines`, `parking`, `detail`, `land`, `paint` (strings), `route`, `houses`, `params`, `parts`, `houseColors` (objects), and colours by name. See "Cities". | | `geometry`, `glass`, `land`, `streets`, `yards`, `houses`, `lots`, `sites`, `grid`, `country`, `route`, `trees`, `lamps`, `parking` |
| `windowLighting` | *input* `glass` (geometry); `share` (0.4), `cool` (0.2), `reach` (1), `dim` (0.45), `seed` (0) (numbers), `warmColor` (`#ffcf8a`), `coolColor` (`#cfe3ff`) (colours) | `lit`, `warm`, `cool`, `dark` |
| `building` | `kind` (string) or `definition` (object), `floors`, `width`, `depth` (numbers), `params`, `colors`, `parts` (objects), `paint` (string), `seed` (1), `history` (number), `detail` (`full`), `footprint` (object), `fronts` (`facing`). From `@constructive-3d/buildings`; see below. | `footprint` (object) | `geometry`, `glass`, `points`, `lights` (objects) |
| `buildingGrammar` | `rules` (object, required), `start` (string), `width` (10), `height` (0), `depth` (10), `params`, `colors` (objects), `seed` (1), `footprint` (object), `fronts` (`facing`). From `@constructive-3d/buildings`; see below. | `footprint` (object) | `geometry`, `glass`, `points`, `lights` (objects) |
| `window`, `door`, `roof`, `siding`, `cornice`, `wallPanel`, `stairs`, `deck`, `fence`, `portico`, `chimney`, `bracket`, `frieze`, `balustrade`, `column`, `shingles`, `pediment`, `turret`, `storefront` | The parts of a building, from `@constructive-3d/buildings`; see "Buildings" below. | — (`roof`: `footprint`) | `geometry` (object); a window, a door, a roof, a pediment, a turret and a storefront also `glass` |
| `mesh` | `positions` (object, required), `indices`, `uvs`, `normals`, `colors` (objects), `smooth` (boolean) | — | `geometry` (object) |
| `terraform` | `grid` (object), `edits` (array, defaults to `[]`) | `grid`, `edits` (override props) | `grid` (object) |
| `heightfield` | `grid` (object) | `grid` (object, overrides prop) | `heightfield`, `geometry` (objects) |
| `heightSample` | `x`, `z` (0 each) | `heightfield` (object, required), `x`, `z` (override props) | `height` (number) |
| `drape` | `feature`, `points` (objects), `spacing` (smaller grid spacing), `offset` (0), `footprintRadius` (0) | `heightfield` (object, required), exactly one of `feature` or `points` by wire or prop (objects; wires override props) | `feature`, `geometry`, `points` (objects) |
| `projectionMap` | `drawing`, `plane` (objects), `spacing` (see below), `offset` (0) | exactly one of `heightfield` or `target` (objects), `drawing` (object, overrides prop) | `feature`, `geometry` (objects) |
| `project` | `plane` (object, required), `drawing` (object), `spacing` (optional), `offset` (0) | `target` (object, required), `drawing` (object, overrides prop) | `feature`, `geometry` (objects) |
| `sweep` | `path`, `profile` (objects), `closed` (inferred from path), `profileClosed` (true) | `path`, `profile` (objects, override props) | `geometry` (object) |
| `offset` | `curve` (object), `distance` (0), `miterLimit` (4) | `curve` (object), `distance` (number); both override props | `curve`, `geometry` (objects) |
| `noise` | `x`, `z` (0 each), `algorithm` (`perlin`), `seed` (0), `frequency` (1), `amplitude` (1), `octaves` (1), `lacunarity` (2), `persistence` (0.5), `axis` (`y`) | Optional `geometry` (object); each prop can also be driven as an input of the same type | `value` (number), `geometry` (object) |
| `place` | `point` (object), `orient` (`full`) | `geometry` (object, required), `point` (object, overrides prop) | `geometry` (object) |
| `resample` | `curve` (object), exactly one of `length` or `count` (number), `loop` (boolean), `phase` (number) | `curve` (object), `phase` (number), override props | `geometry` (object), `points` (object) |
| `pointTint` | `points`, `baseColor` (objects), `radius` (number) | `geometry`, `points` (objects), `radius` (number); inputs override props | `geometry` (object) |
| `jitter` | `seed` (safe integer, required), `points` (object), `x`, `y`, `z`, `along`, `side`, `scale` (0 each) | `points` (object), each number prop as an input of the same name; all override props | `points`, `geometry` (objects) |
| `attributeRandom` | `seed` (safe integer, required), `attributes` (array, required), `points` (object) | `points` (object, overrides prop) | `points`, `geometry`, `lights` (objects) |
| `attributeSet` | `attributes` (array, required), `points` (object) | `points` (object, overrides prop) | `points`, `geometry`, `lights` (objects) |
| `pointFilter` | `points`, `obstacle` (objects), `clearance` (0), `overlapRadius` (0) | `points`, `obstacle` (objects, override props) | `points` (object) |
| `gable` | `width` (4), `depth` (6), `height` (2), `overhang` (0) | — | `geometry` (object) |
| `hip` | `width` (4), `depth` (6), `height` (2), `overhang` (0) | — | `geometry` (object) |
| `baywindow` | `width` (2), `depth` (0.5), `height` (1.5), `angle` (45°) | — | `geometry` (object) |

Geometry outputs are immutable descriptors: primitives carry `primitive`
and `args`, transforms wrap a descriptor with `translate`, optional
`rotate`, and `scale` vectors, and merges group descriptors in input order.
Transforms use `T · R · S`, with `rotate` in degrees in XYZ Euler order
(`R = Rx · Ry · Rz`), unlike the receiving object's `Rz · Ry · Rx`.
The typed `box` (1 metre on each side) and `sphere` (radius 1 metre)
also differ from the 10-metre corner-origin `add cube` and radius-10
`add sphere` object shorthands. Use
`connect /geo/NAME/geometry /obj/NAME/geometry` to instance a descriptor
on an empty `add geo` object. The graph stays in `/geo` and is visible
in `snapshot.contexts.geo`; the receiving object's snapshot carries the
descriptor as `proceduralGeometry` and its own object transforms.

`merge` accepts a geometry array on `items`, including nested arrays.
It flattens the arrays in list order after any connected `a` and `b`
inputs. Empty arrays contribute no geometry.

##### Grouping and instancing

- **Move objects together:** `add null`, `name Group`, then
  `parent Child Group` for each child. Child objects keep their own
  material and local transform.
- **Group geometry for one receiver:** `add /geo/group merge`, then
  `connect /geo/first/geometry /geo/group/a` and
  `connect /geo/second/geometry /geo/group/b`. Wire `/geo/group/geometry`
  to an `add geo` receiver as above.
- **Reuse geometry with independent placement and materials:** wire the
  same `/geo/NAME/geometry` output to the `geometry` port on each of
  several `add geo` objects. The producer is shared, not duplicated.
- **Draw a mesh at many points:** use [`copy`](#copy-to-points) with
  `set instances on`, connect the source geometry and supply points, then
  connect the result to an `add geo` object.

Use editor `copy` to duplicate an object or an imported subgraph, rather
than to share a producer.

Two more geometry values are made by nodes and drawn by a renderer:

- `{ "kind": "instances", "geometry": <one mesh>, "matrices": [...] }`:
  the mesh drawn at many places. `matrices` holds sixteen numbers for
  each place, a column at a time (the x, y and z directions it is
  turned to, each followed by 0, then its position followed by 1). It
  may have `tints` as well: three numbers for each place, 0 or more,
  which the mesh's colour is multiplied by there (red, green, blue, as
  light and not as a screen's values). Tints that are not three to a
  place are left out. It may have `sink` too: `[from, to]`, two
  distances from the camera, the first less than the second. From the
  first to the second each is drawn shorter (its mesh's own height,
  about the place it stands), down to nothing, each a little sooner or
  later than its neighbour. It is for what is drawn only so far off,
  such as grass: with it there is no line where that stops. Distances
  that are not two such numbers are left out.
- `{ "kind": "lod", "levels": [{ "distance": 0, "geometry": ... }, ...] }`:
  the same thing at several levels of detail. Each level is drawn from
  its `distance` from the camera, in scene metres, out to the next
  level's; a level whose `geometry` is `null` draws nothing.

An `instances` value may have `levels` in place of `geometry`: a list as
`lod` has, each level one mesh or `null`. The places are then grouped by
squares of ground `cell` wide (64, left out), and each group is drawn at
the level for the distance from the camera to the middle of its places.
A long street of one house so drawn is whole where the camera is and
plain boxes at its far end, and each level's mesh is stored once. A
level may be several meshes (a merge): each is drawn at every place.

**Geometry made when it is wanted.** A level's `geometry` may be a
description of it, `{ "kind": "deferred", "key": "…" }`, in place of the
geometry. Nothing of it is made until a group comes near enough to show
that level. It is asked for a little before then, while the level
beyond is still what is drawn, and until it is there the nearest level
that is there is drawn in its place, so nothing is missing. Every group
that shows the level draws the one geometry. A group changes level a
little further out than it changes back, so one on a threshold does not
flicker. What is held is counted, and past a budget (1.5 GB, left
alone) what has been longest out of every group's range is let go; it
is made again, the same, if the camera returns.

A key says everything its geometry is made from, so one key is one
geometry however often and in whatever order it is asked for: what is
drawn does not depend on where the camera has been. A node gives
descriptions only to a host that says it can draw them (`evaluateFrame`
with `deferGeometry: true`); for any other, `deferGeometry(key, make)` in
a node makes the geometry there and then. `resolveDeferredGeometry(key)`
gives a key's geometry, and `settledGeometry(value)` a geometry with
every description in it made, for a reader that wants the whole scene.
`buildingRow` gives each building in full this way, and `copy` with a
`type` and `instances on` everything it makes. The `render` command
draws this way: a scene of some hundreds of houses is then megabytes of
descriptions, and only what a picture shows in full is made for it.

In a film, an object that is the same as in the frame before is not sent
to the page again: the page keeps the object it has, and what was built
for it. A street that stands while the camera moves is built once.
A render gives up when no picture has come for 300 seconds, which is
longer than any scene should take to build; `--wait <seconds>` says
another time, for a large scene on a machine busy with other work.
With `--gpu`, a graphics card that has other work at the same time now
and then gives up on a picture (the page's context is lost). The render
says so (`the graphics card stopped drawing at picture N of M: drawing
it again`), stops the browser and starts another, which begins at that
picture: the pictures taken before it are kept, and the film is the same
pictures as if nothing had happened. A card that gives up on the same
picture five times running (`RENDER_AGAIN` is four more tries) is being
asked for more than it will do: the render stops and says to draw
smaller, or without `--gpu`.
The page does not wait for the browser to say that the card gave up
(`isContextLost`), which it says some time after: pictures drawn
meanwhile are black, and a film of quick pictures had three of them
saved so. After every picture, and again when the picture has been read
to save it, the card is asked to prove that it draws (`cardDraws`): one
pixel of a small picture of its own is cleared to a colour
(`CARD_PROOF`) and read back. A card that has given up reads back
nothing, and that picture is the one drawn again.
`render --report` counts what each picture cost and writes it beside the
pictures as `report.json`: the time to evaluate and to draw, the bytes
sent, the geometries asked for, the draw calls and triangles, what is
held of geometry made when wanted, and the memory here and in the page.
The page's heap is measured after it has collected what it no longer
holds, so it is what a picture leaves behind: a walk made again and again
that ends each time with the same heap keeps nothing from one time to the next.
It also counts what the page holds on the graphics card, which a browser
does not say: the buffers, textures, framebuffers, renderbuffers and
programs made and not yet deleted (`gpuBuffers` and the rest), and the
bytes of the buffers and, from their size and format, of the textures and
renderbuffers (`gpuBufferBytes`, `gpuTextureBytes`, `gpuRenderbufferBytes`). `gpuTextureSorts` lists the textures
held with alike ones together, the heaviest sixteen sorts first: each sort as its size, shape and format (`4096×4096
DEPTH_COMPONENT32F`, with `cube` for six faces, `×n` for layers and `mips` where it has smaller copies), how many
there are, and their bytes.
Under `view look film` each picture also says its `exposure`, the factor on its light that the look gave it (its
meter's, or the one the scene fixes; twice it is a stop more open), and every picture its `eye`, how far the eye is
used to lamp light, 0 to 1. The summary that is printed has a line for it: the least exposure and the most, how
many stops apart they are, and the most it changed from one picture to the next, with the frame. A film whose
exposure jumps has a step there many times the size of the rest (`exposureRange`).

`--show-levels` draws each level of detail in a colour of its own (the nearest green, then yellow, orange, red and violet), to see where each is in use; what is drawn one way at every distance keeps its own colours.

`--show-changes` draws in its new level's colour only what shows another level than in the picture before, and everything else as it is. With `--report`, each picture's `changed` counts those squares of ground by object and by level (`"/obj/trees 1>0": 4`; -1 is nothing drawn), and `meshes` is how many meshes each object shows in a pass. `changes` lists the two dozen nearest of those changes one by one: the object, the middle of its square on the ground (`at`, x and z), the level `from` and `to`, how far from the eye (`distance`) and how many `pixels` across it is in the picture. `--show-only /obj/trees,/obj/cars` keeps the colours of `--show-levels` and `--show-changes` to those objects, and draws every other as it is. `--geometry-budget <megabytes>` sets how much geometry made on demand is held before what is out of range is let go (1500). A picture is always given what it draws, however little room that is: what is let go is what the picture being made does not draw, the longest unwanted first, so a route seen again with too little room makes again only what was let go since.

### Wet ground that mirrors the street

Both Three.js and Blender use the greater of `world wet` and `0.7 + 0.3 × rain`
when it rains. Three.js applies world wetness to its finely drawn surfaces.
Blender applies it to upward-facing surfaces with irregular patches in world
space and uses the greater of that local amount and the object's `wetness` for
the material film. Steep walls stay dry from world wetness alone. Blender
renders surface moisture and its reflections, not rain streaks, ripples or
the separately authored planar mirror.

A wet road in the three.js renderer mirrors the sky, and shows the
highlight of each light within that light's reach. A signal's lens, a
headlamp's face, a lit window and a wall are not lights, and a
highlight ends where its light's reach does, so none of those lie in a
wet road by that alone. With `world wet mirror <height>` the renderer
draws the scene once more for each picture, turned over in level ground
at that height, exactly as water with `mirror scene` does (the two share
`drawMirror`): at half the picture's size, with no shadows drawn again,
the sky left out (the ground already mirrors it), and nothing drawn that
lies below the mirror.

Every surface drawn at `realism fine` that is not paint or glass reads
that image where it is wet. It is drawn out toward the eye by the film's
roughness, as a lamp's streak is (`WET_DRAWN` times the roughness
squared, of the picture's height, at most `WET_DRAWN_MOST`), and swung
by the film's own ripples. A light in it is given back some of its
brightness (`WET_LIGHTS`): a lens is thousands of times as bright as a
wall, and a picture holds it as a few times white. Where the image is
empty the ground mirrors the sky as before. Ground further above or
below the mirror's height than `WET_MIRROR_NEAR` has less of the image,
and none at two and a half times that: a kerb top and a pavement a
hand higher keep it, a roof does not. How much of it is seen at each
place is the surface's own gloss, so standing water is a mirror, a damp
road shows only the brightest things, and dry ground nothing.

It costs one more drawing of the scene for each picture, which is why
it is off unless a scene asks. A scene on a slope cannot use it: one
height is all it mirrors at.

The report's `mirrors` is how many times a picture drew the street again for window glass to mirror (each is the scene six times over). It is one for a picture whose eye has moved, however long the picture takes to draw.

An object whose text would be longer than a string can be (about half a gigabyte) cannot be sent to the page in one piece: `render` stops and names it. A big city's land and streets, and a big row's paving and grass, are sent as squares of ground made when they are drawn (kit `tiled`), so they are never one such piece. A picture that is being made whole keeps everything it has asked for until it is whole, even past the room allowed for geometry made on demand. `CONSTRUCTIVE3D_TRACE=1` prints where an error came from.

A long list of plain numbers (sixty-four or more: a mesh's corners, its
colours, the places of its copies) is not frozen in a node's result and
is not copied when the result is taken, though what holds it is frozen:
frozen, such a list takes three times the memory.

`@constructive-3d/threejs` draws both, changing the level as the camera moves.
The Blender exporter sends each thing at the one level the frame's
camera is at the distance for, and a mesh drawn by several groups once.
Other renderers and exporters do not, so a node gives them only when
asked.

`difference` removes one or more closed, consistently outward-wound
solids from one base solid. For multiple cutters, wire a `merge` (which
can contain nested merges) to `cutters`. Each solid uses the geometry
node's local coordinates, including any upstream `transform`; for
example, use a rotated box for a window opening and make it deeper than
the wall. Only the result needs an `/obj` consumer, so the cutters are not
rendered. The snapshot contains `{ kind: 'difference', base, cutters }`;
the Three.js renderer evaluates the mesh and uses the receiving object's
material for all faces, including new cut faces. Boolean operands must not
be open surfaces, have zero thickness, or self-intersect.
See [the window cutout scene](examples/window-cutouts.c3d).

#### Facade openings

`openings` places rectangular openings on the vertical facets of one
closed `base` solid in the geometry node's local coordinates. A facet is
a connected coplanar patch of triangles with an approximately horizontal
outward normal. The layout uses the bottom of the base as the floor datum,
centers as many columns as fit within each facet's horizontal margins,
and skips rectangles that would extend outside a facet. It does not use
randomness.

`stack` can supply the base, including setback storeys. Openings
cap the underside of the stack for subtraction and use the receiving
object's material for the resulting mesh; the stack's separate slab
lines are not part of that mesh.

| Prop | Default | Meaning |
| --- | --- | --- |
| `floors` | 1 | Number of floors to lay out, a nonnegative integer. Zero disables automatic layout. |
| `floor_height` | 3 | Vertical distance between floors. |
| `width`, `height` | 1.2, 1.5 | Opening dimensions. |
| `sill` | 0.8 | Height of each opening's bottom above its floor. |
| `spacing` | 2 | Horizontal center-to-center spacing. |
| `margin` | 0.3 | Minimum horizontal distance from openings to each facet's ends. |
| `min_facet_width` | 0 | Skip facets narrower than this. |
| `depth` | see below | Maximum distance the generated cutter extends inward along its facet normal. |
| `mode` | `cut` | `cut` or `inset`. |

In `cut` mode an omitted `depth` extends the opening through the solid
along the facet normal. For a solid building mass this can reach another
facade; set a depth to stop inside the mass. `inset` mode uses the same
CSG subtraction with a shallow default depth of 0.15; it does not add
separate panes. The optional `cutters` input takes one solid or a
`merge` of placed solids, exactly like `difference`; these are
combined with automatic cutters without changing their dimensions. Only
connect the output to an `/obj` to keep both the wall operand and the
cutters out of the rendered scene. The snapshot descriptor has
`kind: 'openings'`, the `base` and optional `cutters` descriptors, and
the layout props (omitting `depth` if unset). Missing `base` and
out-of-range layout values fail evaluation with `invalid-geometry`.
Lengths must be positive, except `sill`, `margin` and
`min_facet_width` can be zero. See the
[three-storey bay example](examples/facade-openings.c3d).

#### Footprints, extruded and explicit meshes

`footprint` generates a rectangle (`plan rect`) or an L (`plan L`) in
the horizontal plane. The lower corner is at `[0, 0]` in XZ, and the overall
dimensions extend along +X by `width` and +Z by `depth`, in scene metres.
For an L, the +X/+Z corner is removed: `wingWidth` is the remaining width
of the arm running along Z, and `wingDepth` is the remaining depth of
the arm running along X. Each defaults to half its corresponding overall
dimension and must be smaller than it. Rectangles ignore wing dimensions.
Unsupported plans and non-positive or non-finite dimensions fail with
`invalid-geometry` at evaluation.

The `footprint` output is an implicitly closed ring of `[x, z]` points,
without a duplicated endpoint. Connect it directly to the `footprint`
input of `extrude` or `stack`. As with a polygon from `lsystem`,
the outline is a curve with its first vertex repeated at the end; it is
available on `geometry` as `{ primitive: 'curve', vertices }` at Y=0.
See the [footprint example](examples/footprint.c3d).

`extrude` requires a footprint from either its prop or input. It turns at least three `[x, z]` points (scene
metres in the horizontal plane, so `z` is −north) into
`{ primitive: 'extrude', footprint, height, base, roof? }` (the footprint must
be a simple polygon that encloses an area): walls from `base` up `height`
metres, a flat roof and a bottom cap, with outward normals in either
footprint winding. Renderers texture walls at one
tile per 4 metres with `v = y / 4` (so courses line up across buildings and
storeys) and `u` running 0 to a whole number of tiles along each wall (so
window columns and bricks never break at a corner), and roofs with
`u = x / 4`, `v = −z / 4`. The bottom cap uses the wall material and
the same planar UV projection as the roof. `roof` names a texture asset for the roof only
(for example `builtin:concrete`); without it the roof uses the object's
texture. `mesh` carries arbitrary triangles as flat arrays: `positions`
(x, y, z per vertex), optional `indices` (vertex triples; else consecutive
triples, so the vertex count must be a multiple of 3), optional `uvs` (one
u, v per vertex) and optional `normals` (one x, y, z per vertex), as
`{ primitive: 'mesh', positions, indices?, uvs?, normals?, smooth? }`.
Without `normals`, faces are flat-shaded, or smooth-shaded across shared
indexed vertices when `smooth` is true. Without `uvs`, renderers project
each face onto the axis plane nearest its normal at one tile per 4 metres.
Both validate at
evaluation and fail with `invalid-geometry`. Set them with JSON, for
example `set footprint [[0,0],[12,0],[12,-9],[0,-9]]`.

`colors` is an optional flat array with one linear RGB triple per
vertex, each channel in [0, 1]. Renderers interpolate the colors over
faces and multiply them into the material's base color, including
any base color texture.

#### Point-cloud tint

`pointTint` writes vertex colors to a `mesh` geometry input
without changing its topology or other fields. Feed `points` by prop
or input in the formats accepted by the point attribute nodes. Each
sample needs a linear RGB `color` in [0, 1] as a field or attribute.
The mesh and points must use the same coordinate space. At each vertex
each sample contributes weight `max(0, 1 - distance / radius)`, where
distance is Euclidean and `radius` is positive in metres (default 1).
Weights above a total of 1 are normalized; below 1 the unused weight
is filled by `baseColor` (linear RGB, default white). An empty cloud
yields `baseColor` at every vertex. Invalid inputs fail with
`invalid-point-tint`.

`stack` extrudes a single simple footprint into a tower. Supply the
same `[x, z]` ring as for `extrude` as a prop or via the `footprint`
input (for example, from `footprint.footprint` or `lsystem.footprint`). Give `storeys` as a
nonempty JSON array ordered from bottom to top:
`set storeys [{"height":4},{"height":3,"inset":1,"material":"builtin:brick"}]`.
Each `height` is positive; `inset` is a non-negative distance in metres
(default 0) inward from the preceding ring, or from the input ring for the
first storey. Corners are mitered; an inset that collapses or crosses the
ring fails with `invalid-geometry`. Each optional `material` is a texture
asset for that storey's walls and any ledge at its top, otherwise the
object's texture is used. The first storey starts at `base`; interior floor
boundaries have slab lines and any setbacks are covered by horizontal
ledges, without hidden caps between floors. The top cap uses `roof` or the
object's texture, as with `extrude`. Walls and flat surfaces use the same
UV conventions as `extrude`.

The immutable output is `{ primitive: 'stack', storeys, roof? }`. Each output
storey carries `{ footprint, height, base, material? }` with its resolved
ring and elevation. See [the stack example](examples/stack.c3d).

#### Copy to points

`copy` places one `geometry` input at every point and merges the
copies. It takes `points` as a JSON array, or as an object with a `points`
or `samples` array. Each item is a finite `[x, y, z]` or a sample with
`position: [x, y, z]` and optional XYZ vectors `tangent`, `side`, `normal`
and `up`. Samples can also supply `scale` as a finite number or an XYZ
vector; the default is `[1, 1, 1]`. All positions are local to the
receiving object.

- `full` (default) aligns local +X with tangent and local +Z with the
  perpendicular component of side; local +Y is Z × X. Without side, use
  `up` (or `normal`) as the Y hint and compute Z as X × hint. The default
  hint is world +Y, or world +Z if it is parallel to tangent. With only
  side, keep it as +Z and derive +X from the up hint (world +X is the
  fallback if side is parallel to world +Y). With only an up hint,
  keep it as +Y and use the projection of world +X onto its plane
  (world +Z if parallel). Invalid zero or collinear axes are rejected.
- `horizontal` keeps local +Y vertical. It uses the tangent projected
  onto XZ, or the projected side if there is no horizontal tangent.
  A supplied tangent or side with no usable horizontal direction is
  an error.
- `none` ignores the orientation vectors. A bare XYZ point just
  translates in every mode; scaling is applied when specified on a sample.

`where` keeps only the points that say what it asks: `{"phase": 1}` is
the points whose `phase` is 1, read from the point itself and then from
its `attributes`; with more than one field a point must say them all. So
one set of places serves several copies, each of its own share: the
signals of one street of a crossing in one copy and those of the street
across in another. It is the same for a `geometry`, for places copied to
places, and for a `type`.

**A node made at each point.** With a `type`, `copy` takes no
`geometry`: it makes a node of that type afresh for each point, with
settings from the point's own data, and places what it gives there.
`type` is any node type of the context but `copy`. `props` are settings
every making shares. `bind` maps a setting of the node to a field of
the point, read from the point itself and then from its `attributes`:
`{"seed": "seed"}`, or for a number
`{"length": {"from": "value", "scale": 0.1, "offset": 0.3}}`; `index`
is the point's place in the list. A field that is a word is given as it
is, so a point can name a kind or a colour; a point without the field
leaves the node its own setting. A setting a host adds to every node,
set on the copy, is given to the node made.

    add /geo/posts copy
    set type box
    set points [{"position": [0, 0, 0], "attributes": {"tall": 2}}, {"position": [3, 0, 0], "attributes": {"tall": 5}}]
    set bind {"height": "tall"}

Points that give the same values share one making. With `instances
off` each point has a `transform` of its making; with `instances on`
the result is one `instances` value for each mesh of each different
making, with a matrix for every point that asked for it. `glass` is the
node's `glass` output given the same way, and an empty merge where the
node has none or `type` is not set.

With `instances on` a `type` may have `levels`, a list of
`{ "distance": 150, "props": { … } }`: from each distance outward the
thing is made with those settings over its own (a plainer tree, a car
without its interior), and with `"props": null` it is not drawn. The
result is then one `instances` value for each different making, with a
level for the thing itself and one for each of these, the places grouped
by squares of ground `cell` wide (64). Where the host makes geometry
when it is wanted, every level is a description, and a `copy` with no
`levels` is given so too: a thing is made when a group that has it comes
near. Distances that do not rise, settings the node does not have and
`levels` without `instances on` are `invalid-copy` errors.

A level may say `plainer`, a size in metres, with `props` or without:
the thing as that level makes it, in fewer triangles. Its corners are
gathered by cubes of space that size across and each cube's become one,
so it keeps its place, its bulk, its colours and its finishes and loses
whatever of it is smaller than the cube. It is a far level for a thing
that has no plainer making of its own (a car of 3,300 triangles is 1,350
at 0.1 and 650 at 0.2), and the same thing every time: nothing in it is
chosen at random.

    set type car
    set instances on
    set levels [{"distance": 140, "plainer": 0.12}, {"distance": 300, "plainer": 0.25}, {"distance": 700, "plainer": 0.5}]

    set type plant
    set instances on
    set levels [{"distance": 120, "props": {"detail": "image"}}, {"distance": 600, "props": null}]

A `type` that names no node, a
setting the node does not have, or a `bind` that is not a field name or
`{ from, scale, offset }` is an `invalid-copy` error.

Without a `type` it is a shortcut for the FBP pattern `core:forEach(items = points)` whose
subnet runs `place` on the shared `geometry` and the `item`, followed
by `merge` over the collected list, and returns the same value.
To vary the copies per point (a building whose floors come from a point
attribute, a seeded size), write that pattern out: put the template's
nodes inside `core:forEach`, read point fields through promoted
`core:graphProp` parameters (direct field, then `attributes`, then the
default) and the per-item `seed` graph input, then end the subnet in
`place` and merge its output.

The result is `{kind: "merge", geometries: [...]}`, with one transform per
point in input order. Empty points produce an empty `geometries` array.

`instances "on"` gives the same picture as one mesh drawn at every
point, in place of a copy for each: a tree in every pit of a street, a
post all along a fence. The geometry must then be a mesh or a merge of
meshes (merges inside merges are taken apart), and the result is a merge
with one `instances` value for each of those meshes, in order, each with
a matrix for each point in input order. A point's matrix scales, then
turns about x, y and z by the rotation its frame comes to, then moves to
its position. Any other geometry is an `invalid-copy` error, as is an
`instances` that is neither `off` nor `on`. Empty points give an empty
`geometries` array.

```text
add geo
name posts
add /geo/post box
set height 3
add /geo/posts copy
set points [[0,0,0],[5,0,0],[10,0,0]]
set instances on
connect /geo/post/geometry /geo/posts/geometry
connect /geo/posts/geometry /obj/posts/geometry
```

**Places copied are places.** Where the `geometry` wired in is not a
shape but points (a list, an object with `points` or `samples`, or a
points primitive), each of them is set at every point: moved, turned and
scaled as a shape would be, its `tangent`, `side`, `normal` and `up`
turned with it, and keeping whatever else it carries (a `color`, an
`intensity`, its `attributes`). They come out as `points`, in the order
of the points copied to and then of the points copied; `geometry` is
the same places as a points primitive, and `lights` the same places as
[lights seen from far off](#lights-seen-from-far-off). So what stands at a place on one
thing stands at that place on every copy of it. A street lamp gives
`points`, where its lights are; copied to the lamp posts of a street
with the `orient` the posts were copied with, they are the place inside
every lantern, whichever way its post faces:

```text
add /geo/lamp streetLamp
set kind crook
add /geo/posts copy
set orient horizontal
connect /geo/street/lamps /geo/posts/points
connect /geo/lamp/geometry /geo/posts/geometry
add /geo/lampLights copy
set orient horizontal
connect /geo/street/lamps /geo/lampLights/points
connect /geo/lamp/points /geo/lampLights/geometry
add light
name pools
light spot 0 -1 0
connect /geo/lampLights/points /obj/pools/points
```

A shape copied gives no `points` and no `lights`.

See [street.c3d](../starter/scenes/street.c3d) for point instancing in a
larger scene, and [copy-to-points.c3d](examples/copy-to-points.c3d) for
copies along a curve with per-point scale.

#### Placing geometry at a point

`place` transforms one `geometry` descriptor by the frame of one
point. The point is a prop or input in the form `copy` accepts for
each of its points: a finite `[x, y, z]`, or a sample with `position` and
optional `tangent`, `side`, `normal`, `up` and `scale`. `orient` takes
the same `full`, `horizontal` and `none` modes and applies the same
frame and scale rules as `copy`, with the same errors.

The immutable output is one `{ kind: 'transform', geometry, translate,
scale, rotate? }`, the same entry `copy` emits for that point, so
`place` at each point followed by a merge reproduces `copy`.
Inside `core:forEach`, wire the `item` graph input to `point`. This example stands a box at one sample with its local +X along +Z:

```text
add geo
name post
add /geo/box box
set height 3
add /geo/post place
set point {"position":[4,0,2],"tangent":[0,0,1]}
connect /geo/box/geometry /geo/post/geometry
connect /geo/post/geometry /obj/post/geometry
```

#### L-systems

`lsystem` rewrites its axiom in parallel: each generation replaces
symbols from left to right, and replacements are not rewritten until the
next generation. A rule is `A = replacement`; its predecessor is one
case-sensitive ASCII letter. An empty replacement deletes the symbol. If
no rule applies, the symbol stays unchanged. Whitespace between symbols
is ignored.

Rules for the same symbol and arity can be weighted, for example
`set rules ["A = F : 0.3", "A = +F : 0.7"]`. Among matching alternatives
the chance of picking a rule is its weight divided by their sum. Weights
range from 0 (disabled) to 1 (the default). Choices are made in authored
order. The explicit safe integer `seed` initializes a fresh seeded random
stream for each evaluation, shared by rewrite choices and random turns.

A symbol can carry finite numeric arguments, for example `F(8)` or
`A(1.4, 0.16)`. Its rule gives each a name, as in
`"A(l, w) ? l > 0.1 && w > 0.002 = !(w)F(l)[&(45)A(l*0.6, w*0.707)]/(137.5)A(l*0.9, w*0.707)"`.
The optional condition after `?` and every argument in the replacement
are arithmetic over those names: numbers, `+ - * / % ^`, brackets, `pi`,
and `min`, `max`, `abs`, `round`, `floor`, `ceil`, `sqrt`, `sin`, `cos`,
`pow`, `exp`, `log`, `clamp`. A condition also has `<`, `<=`, `>`, `>=`,
`==`, `!=`, `&&` and `||`, and holds when it is not zero. Arguments in
the axiom are arithmetic over numbers alone. A rule matches a symbol
with the same count of arguments, so `A`, `A(n)` and `A(l, w)` are three
different things. The turtle reads a symbol's first argument.

The turtle starts at the origin, facing +X with +Y up. It interprets the
final string as follows (other letters are ignored):

| Symbol | Action |
| --- | --- |
| `F`, `f` | Move forward, drawing a line only for `F`. Distance is the argument in metres or `step` (positive). |
| `+`, `-` | Turn left or right about local up. From the initial heading a left turn is toward −Z. |
| `&`, `^` | Pitch down or up. |
| `~` | Turn by a uniformly drawn angle between minus and plus the turn angle. |
| `/`, `\` | Roll about the heading, so the next branch leaves the stem on another side. In `rules`, a JSON array, write the backslash twice. |
| `$` | Roll until local up is as near to straight up as the heading allows, so the branches that follow spread level. Nothing happens when heading straight up or down. |
| `!` | Set the radius the next stretch is drawn to; it needs an argument, as in `!(0.05)`. |
| `[`, `]` | Save or restore position, orientation and radius, ending the current polyline. |
| `{`, `.`, `}` | Start a polygon, record the current position, and close the polygon. Use `f` between vertices to avoid drawing the edges twice. |

Turns take an argument in degrees or use the `angle` prop. A pen-up move
ends the current polyline. Each polyline and polygon outline is a
`{ primitive: 'curve', vertices }` descriptor, with vertices as
`[x, y, z]` triples; polygon outlines repeat the first vertex at the end.
`geometry` merges these descriptors for instancing. `footprint` supplies
the first horizontal polygon with nonzero area as open `[x, z]` pairs
(no repeated endpoint), or an empty array if there is none. Wire it to
`extrude.footprint` for walls and a roof.

Generations must be integers from 0 (trace the axiom directly) to 16.
The axiom and combined rules each have a 100,000-character limit, every
generation is capped at 100,000 symbols, and at most 64 alternatives are
allowed per predecessor and arity. Invalid rules, limit violations, and
unbalanced turtle delimiters report `invalid-geometry`.

Once a scene uses `!`, every polyline also carries `radii`, one per
vertex. A stretch tapers from the radius where it starts to the one set
for it. A branch that sets its radius before drawing starts at that
radius, not its parent's. Without `!` there are no `radii`.

`bend` turns the turtle toward `tropism` after every move, by `bend`
degrees when it faces straight across that direction and by nothing
when it already faces along it. With the default pull, straight down,
a shoot of many short steps hangs under its own weight; a negative
`bend` makes it reach up.

`marks` names letters that leave a point where the turtle stands. Each
point on the `points` output is `{ position, tangent, up, symbol, value,
radius }`: the turtle's position, heading and up, the letter, its
first argument if it has one (and `values`, all of them, when it has
more than one), and the radius there. This is what `copy`
and `plantStamp` take as points, so a mark is somewhere to put a leaf.

See [the L-system example](examples/lsystem.c3d) for a Koch curve and
a three-facet bay footprint wired into an extrusion.

#### Plants

The nodes of this section (`branchTube`, `leaf`, `flower`,
`fruit`, `plantStamp` and `plant`) are not built into
`@constructive-3d/core`. They come from the package `@constructive-3d/plants`, which a host
installs through the context registry (§7):
`compileScene(source, { contexts: plants() })`. The Constructive3D command line
and the Blender exporter install them for every scene. A scene that uses
one where they are not installed is rejected as naming an unknown node
type. `lsystem`, with its marks, radii and `points` output, is built
in.

Every kind and part is shown, with its numbers and choices, in
[the catalogue](plants/README.md). The package writes that page from its
own data: `plantsCatalog()` gives each kind's numbers with their limits
and what they change, each part's numbers and choices, how many
triangles a kind makes with its leaves built and with them drawn, and
scenes that show it. A host that adds kinds of its own gets them in its
catalogue: `plantsCatalog({ kinds })`. A definition may say what the
plant is in `about`, which nothing reads but the catalogue.

The scenes of a catalogue are written by `showcase()` of `@constructive-3d/core`:
given the things to show, it stands them in a row on the ground and
sets a camera back so that the row just fills the picture, and gives the
size to render the picture at (`constructive-3d render --size`). It can turn the
things, rest them on the ground, and be taken from another side. Given
the `library` the things are from, the scene says so in a `use` line and
names its nodes without the `c3d::`, as a scene written by hand does.
A thing may name other outputs to draw `also`, each as an object of its
own, as a row of buildings does its `ground`.
`measureGeometry()` gives the box round any geometry value and its
triangles, as drawn and as stored.

A plant is three things: a skeleton (an L-system), stems (tubes round
the skeleton's lines), and leaves (a shape made at each of the
skeleton's marks). Each is a node, and `plant` is the three of them
behind a few numbers. The result is grown when the scene is evaluated,
so a scene holds the recipe and not the triangles.

`branchTube` wraps a tube with `sides` sides round each curve of `paths`
(one curve, a list, or a merge of them, such as `lsystem.polylines`).
A curve with `radii` is drawn at those radii times `radius`; one without
is drawn at `radius`. The far end of each tube is closed. `bark` (0 to 1)
cuts furrows that deep, as a share of the radius; `ridges` is how many
run round the stem, or 0 for plain roughness. The mesh carries texture
coordinates: once round the stem, and distance along it.

With `detail image` and `bark` above 0 the bark is drawn into an image
instead, and the tube stays plain: it is not cut into short rings, so it
has fewer triangles. The mesh carries the image as `image: { width,
height, pixels, repeat: true }`, 128 by 256 RGBA bytes in sRGB that
repeat in both directions, to be multiplied by the mesh's colours: near
white on the ridges, and in the cracks `barkColor` as a share of
`color`. Across the image is once round the stem. Along it, the texture
coordinate counts turns round the stem, not distance (a stretch of
length `l` and mean radius `r` adds `l / (4 pi r)`), so the bark keeps
its proportions as the stem narrows.

Bark is seen at three sizes at once. The largest is the stem's own
shape, and is the mesh's. The image holds the other two: its ridges or
plates, each of its own height and tone, with cracks between them that
gape in one stretch and are tight in the next; and what a hand feels,
which is each ridge split along its length into strips, flaking, and
pitted. With the image goes `normalImage`, of the same size and
repeating the same way: how the bark stands, as slopes, in the tangent
space of the texture coordinates, so that light falls on it as on
something cracked. `resolution` is the image's width in pixels (16 to
512), its height being twice that.

`span` is how much bark one image is across, in the units the stems are
measured in. A stem that is more than that round carries the image
twice round, or three times, so that a ridge of bark is as wide on a
trunk as on a bough, as it is on a tree; at 0, the default, every stem
carries the image once round whatever its width. `damp` is how high the
wet of the ground stands in the wood: below it thick stems are darker,
most at the ground, and greener on one side. Both are 0 unless set, and
`damp` applies to bark cut into the mesh as well.

`collar` (0 to 1) is how a stem joins the one it grew from: the stem
that passes through its first point, or ends there (the thickest, if
several). With 0 a limb is a plain tube standing in another. With more:

- **A limb runs into its stem.** Near the stem its surface is not its
  own round one but the surface the two have together. With `a` the
  distance from a place to the stem's wood and `b` the distance to the
  limb's own, both less than nothing inside, the two are eased into each
  other over `k`, which is `collar` times the lesser of the two widths:
  `min(a, b) − h² k / 4`, where `h = max(k − |a − b|, 0) / k`. Each
  place on the limb is moved out along its own spoke to where that comes
  to nothing, followed as far as `2k`; a spoke that only goes deeper
  into the stem ends inside it. The limb's normals there are the way
  that eased distance grows, which turns from the limb's own way to the
  stem's, so light runs across the join with no break. Its colour is
  darker in the crease, where the two woods are equally near (`h` is
  1), by up to three tenths, and not elsewhere. Where the surface is
  the stem's own more than the limb's (the stem's share of it is
  `1 − h/2`: over the last quarter of that), the limb's skin is drawn
  under the stem's, by up to a twentieth of the stem's width (and by
  half of `bark` more, where bark is cut into the mesh): the stem as
  drawn has flat sides and is not the round thing the join is worked
  out against, and skin laid exactly on it would show through it in
  patches. The limb is given more rings about the stem's surface to
  hold the curve, and it begins inside the stem, 1.2 of the stem's
  width back down the stem's middle line, round its turns: begun where
  it leaves that line, its open end would stand out of the stem's side
  on a limb that leaves at a small angle.
- **The limb that carries a stem on tapers out of it.** Where a stem
  ends and forks, what it forks into is thinner than it is, and would
  stand on its end like a thinner pipe pushed into a thicker. The
  thickest of them begins as wide as the stem and draws in to its own
  width `w` by `(stem − w) × c² × exp(−s / (1.6 × stem))`, `s` being
  how far along it and `c` the cosine of how far it turns aside (0 past
  a right angle). The other limbs of the fork run into it as they run
  into the stem, so the valley between two limbs has a floor.
- **A stem that others grow on from where it ends is rounded over**
  there, as far out as it is thick, and not cut flat.
- A limb thinner than a tenth of the thickest stem is too small for its
  join to be seen: it is only wider at its foot, by `collar` of its
  width (never wider than nine tenths of the stem it leaves), gone
  within a few widths.

The first curve, which grew from nothing, has none of this.

`pattern` is one of:

- `furrowed`: long ridges with furrows between, about `ridges` of them
  round the stem, that run into one another and part again: a braid,
  with no closed cells. A furrow is the line where a noise drawn out
  along the stem (twice as fine across as there are ridges, and a
  dozen and more ridge widths long) crosses its own middle, the place
  looked up being pushed sideways by a slower noise so the ridges
  wander. Its distance from that line is the noise's distance from its
  middle over its slope there, so a furrow keeps its width where the
  noise lies flat; the width itself is greater in one stretch than the
  next, and its edge is torn. A furrow is not one line from root to
  crown: by a slower noise still it is shut in stretches, or all but,
  where the ridges either side have grown together, and opens again
  further on; where it is tight it is not deep either, and is a seam
  and not a pit. A ridge is round across: it goes on rising most of
  the way from the furrow's lip to its own middle, and its sides are
  darker than its top. Three finer orders cut the ridges:
  fissures of the same making at twice the fineness, in the ridge tops
  and more in one part than another; fractures at four times; and
  short breaks across a ridge that leave it in blocks. Ridges weather
  paler along their tops, and those either side of a furrow differ a
  little in tone.
- `plates`: cells nearer square, as on a pine. The cracks are the lines
  where two cells of a scattered grid meet (the second-nearest point's
  distance less the nearest's), with the grid pushed about by noise and
  a finer set of cracks inside.
- `bands`: rings round the stem, as on a palm or bamboo.
- `smooth`: plain bark with short marks across it, as on a birch or
  cherry.

`bark` sets how dark and wide the cracks are. `seed` changes the image.

`young` is the width under which wood is young and its bark has not
cracked yet. A stem no wider has an eighth of the bark the thick wood
has; one three times as wide has all of it; between the two it comes on
(eased). Cut into the mesh, that is how far the furrows stand in and
out and how dark they are. Drawn as an image, the mesh carries
`imageShares`, one number to a corner, which a renderer reads as how
much of the image that corner takes (below). At 0, the default, bark is
the same on a twig as at the foot of the trunk.

A mesh with an `image` may carry `imageShares`: one number from 0 to 1
to each corner, how much of the image the place takes. Where it takes
less, the image's shade is drawn toward the image's own mean (so the
place is no lighter or darker, only plainer) and the relief of its
`normalImage` is as much shallower. `@constructive-3d/threejs` draws it
(`imageShare(material, mean)`), with a material of its own, so a mesh
with the same image and no shares is drawn as before.

`leaf` makes one leaf as a mesh with a colour at every corner. It
grows from the origin along +X, lies across Z, and bends toward −Y.
`length` and `width` are in scene units. `arch` is how far it bends over
by its tip and `twist` how far it turns about its midrib, in degrees.
`fold` lifts the edges into a V (0 is flat). `shape` is the outline:
`strap`, `sword`, `lance`, `ovate`, `heart`, `round`, `needle` or
`spoon`. `stalk` adds a bare stalk before the blade. `lobes` cuts that
many slits into each edge, `lobeDepth` of the way to the midrib, for a
split leaf. `wave` ruffles the edges. `color` runs to `tipColor` along
the leaf, `edgeColor` tints the edges, `ribColor` tints the midrib and,
with `veins`, that many side veins. `shade` multiplies them all. Both
faces are drawn, and the mesh carries texture coordinates: across the
blade, and along it.

`shape taper` gives the outline as two numbers instead of a name: the
half-width along the leaf is `t^baseTaper * (1 - t)^tipTaper`. Equal
values put the widest point in the middle; a larger `baseTaper` moves it
toward the tip, and larger values make the ends more pointed.

With `detail image` the leaf's outline, veins and colours are drawn
into an image that the node makes from its own numbers, and the mesh is
a plain strip as wide as the blade's widest point (four triangles a
segment) that the image is cut out of. The mesh carries the image as
`image: { width, height, pixels }`: `resolution` pixels across and twice
as many along, RGBA bytes with the stalk in the first row, colours in
sRGB, and alpha 255 inside the blade and 0 outside. A renderer draws the
mesh with the image multiplied by the mesh's colours, discards what is
see-through, and draws both faces. Leaves with the same numbers share
one image.

Drawn small, such an image is read averaged over many of its pixels, and
one that is mostly gaps (a spray) would average to under a half
everywhere and vanish: a tree across a field would stand bare.
`@constructive-3d/threejs` keeps its cover instead. As the image is read
more coarsely, a pixel is tested against a number spread evenly from 0
to 1, and not against a half: where a third of the image is leaf, a
third of the pixels are drawn.

The number belongs to the place on the sheet, not to the pixel of the
picture. A crown is many sheets one behind another, and a pixel should
show sky only where every one of them lets it through: through six
sheets each a third solid, about one pixel in eleven. A number that goes
with the pixel is the same for all six, so each lets through the same
two pixels in three, and the crown is a net with the pattern of the
numbers woven across it. So the number is hashed from where on its own
sheet the pixel falls, in steps about a pixel across (steps in powers of
two; between two sizes the two numbers are mixed and the mixture spread
even again). What is left is grain that stays on the leaves when the eye
moves. A far oak drawn 130 pixels tall has the cover of the same oak
enlarged six times to within two parts in a hundred; with a number that
went with the pixel it had a quarter less.

A cut-out's shadow is drawn by the same test. One pixel of a shadow map
is some centimetres of leaf, where the image is read averaged; cut
against a half there, a spray casts no shadow, and the shade under a
tree is thinner than the tree.

- `venation` is how the veins run. `pinnate`: a midrib with `veins` side
  veins on each side that curve toward the tip. `palmate`: main veins
  fanning from the stalk, with a hand-shaped outline of `lobes` points
  cut `lobeDepth` deep between them. `parallel`: `veins` veins on each
  side running from stalk to tip. `open`: veins that only fork, grown
  from the stalk. `none`: no veins.
- Between the main veins of a pinnate, palmate or open leaf, fine veins
  are grown: sources are scattered in the blade, each pulls on the
  nearest vein, a pulled vein grows a step toward the average of its
  sources, and a source is used up when a vein comes close. `seed`
  scatters the sources. A vein's thickness is the cube root of the sum
  of the cubes of the veins it feeds.
- `teeth` cuts that many saw teeth into each edge, `toothDepth` deep.
- `holes` (0 to 1) opens holes midway between the main veins.
- `veinColor` is the veins' colour (default: `ribColor`, or a paler
  shade of `color`).

`spray` (0, or 2 to 24) draws a spray in place of the one leaf: a twig
with up to that many leaves, down its two sides and one at its tip, as
one image on a strip of two rows. It is not ruled: the twig bows a
little, the leaves take sides in turn four times in five, stand closer
and larger toward the tip and point more along the twig there, and of
more than five about one in eight is missing. The strip is `sprayLength` leaf
lengths long (default 2.2) and as wide as the leaves reach; `twigColor`
is the twig's colour. A spray is an image whatever `detail` says. A tree
in leaf is tens of thousands of leaves, too many to build one by one: a
spray carries a handful for the cost of one.

No two leaves on a twig lie in one plane, and a spray drawn flat would
read as a card. So with a spray's image goes `normalImage`, of the same
size: how each of its leaves lies, as slopes in the tangent space of the
texture coordinates. Each leaf is turned about its own midrib, lifted or
let fall as a whole, folded a little along the midrib, and curves over
to its tip, by amounts drawn from `seed`; where there is no leaf the
image is flat. Each leaf then takes the light its own way.

Without a `veinColor` or `ribColor` of their own, the veins of a drawn
leaf are a little paler than the blade: seen at any distance a leaf is
its colour, not its veins.

`flower` makes a flower at the end of a stem that runs along +X:
`petals` petals in each of `layers` rings round a centre of radius
`center`. `open` is how far the petals lean away from the stem's line
(90° is flat), and `curl` bends them back. A petal is a leaf, so `shape`,
`fold` and the colours mean what they do there; `centerColor` is the
middle.

`fruit` makes a rounded fruit `size` across and `length` times as
long, hanging from the origin toward −Y on a stalk `stalk` long. `color`
runs to `tipColor` at its lower end.

`plantStamp` makes a node of `type` at every point and moves it there, as
`copy` moves a finished geometry. The difference is that each point
can set the node's parameters. `props` are the parameters every copy
shares. `bind` maps a parameter to a field of the point, read from the
point itself and then from its `attributes`: `{"length": "value"}`, or
`{"length": {"from": "value", "scale": 0.1, "offset": 0.3}}`. Points
that give the same values share one copy. When the node gives meshes the
result is one mesh, so a thousand leaves are one object to draw. `orient`
is as for `copy`. A field that is a word is given as it is, so a point can
name a kind or a colour. A stamp cannot stamp `plantStamp` or `plant`;
`copy` with a `type` makes any node (see "Copy to points").

```
add /geo/shoots lsystem
set axiom "^(90)!(0.06)A(6)"
set rules ["A(n) ? n > 0 = F(0.45)!(n*0.008)[+(48)F(0.3)K(n)]/(137.5)A(n-1)"]
set generations 7
set marks K
set seed 1
add /geo/wood branchTube
connect /geo/shoots/polylines /geo/wood/paths
add /geo/foliage plantStamp
set type leaf
set bind {"length": {"from": "value", "scale": 0.16, "offset": 0.3}}
connect /geo/shoots/points /geo/foliage/points
```

`plant` grows a whole plant from a definition:

```
add /geo/oak plant
set kind tree
set height 9
set spread 8
set age 7
set thickness 0.34
set seed 11
```

`kind` names a built-in definition: `tree`, `oak`, `conifer`, `palm`, `shrub`,
`willow`, `blossom`, `citrus`, `flower`, `grass`, `tropical`, `bamboo`,
`boxwood`, `lavender`, `hydrangea`, `fern`, `agave`, `rose` or `fountain`. `definition` gives one in the scene instead. `height`, `spread`,
`age` and `thickness` set the parameters of those names; `params` sets
any others the definition has. A parameter the definition lacks reports
`invalid-plant`, and a value outside a parameter's limits is held to
them. The same definition, parameters and `seed` always give the same
plant.

A definition is an object:

| Key | Meaning |
| --- | --- |
| `params` | The numbers that can be set: `{"height": {"default": 6, "min": 0.5, "max": 40}}`, or just a number. |
| `derive` | Numbers worked out from the parameters, in order: `{"leaf": "clamp(height*0.05, 0.03, 0.5)"}`. |
| `skeleton` | `axiom`, `rules`, `generations`, `angle`, `step`, as on `lsystem`, and `gravity` (its `bend`, pulling down), `sag` and `stiffness` (below). `${...}` in the axiom and rules is replaced by its value. |
| `stems` | `radius` (multiplies the skeleton's radii), `sides`, `color`, and `thinColor` for stems thinner than `thin`. `bark`, `ridges` and `barkColor` (the furrows) apply to the thicker stems, with `pattern`, `span`, `damp`, `collar` and `young` as on `branchTube`; at `realism fine` bark is drawn as an image (512 across) unless `stems.detail` or the plant's `detail` says otherwise; `flare` widens the first stem where it meets the ground; with `roots` (a whole number to 12, 0 by default) the flare stands out as that many buttresses, turned and sized by the seed, and from each of the larger a root runs out over the ground and goes under it, as far as `rootReach` trunk radii (6) and no further than three tenths of `spread`. A trunk with buttresses is lit by its own shape. Roots are not in the plant's `polylines`. `exponent`, `base` and `tip` set the widths by one law (below). |
| `leaves` | One entry per marked letter, holding `leaf`'s parameters. |
| `fit` | `true` (the default) stretches the skeleton to stand `height` tall and `spread` wide when the definition has both parameters. |

Numbers in `derive`, `skeleton`, `stems` and a leaf entry can be given as
arithmetic over the parameters and earlier derived values: `+ - * / % ^`,
parentheses, `pi`, and `min`, `max`, `clamp`, `abs`, `round`, `floor`,
`ceil`, `sqrt`, `sin`, `cos`, `pow`. The plant's `seed` is available as
`seed`.

In a leaf entry, a mark's argument multiplies the leaf's `length`, so a
rule can write `L(0.6)` for a smaller leaf. `vary` gives each leaf its
own share of chance, drawn from the plant's seed: `{"length": 0.25}`
varies length by up to a quarter either way, and `twist` takes degrees.
`droop` (true by default) bends leaves toward the ground whichever way
their stem has rolled. `tuft` (1 to 12, default 1) puts that many of the
leaf at each mark, each leaning off the first a different way round it,
38 to 72 degrees. `shoot` (0 to 1, default 0) makes of a tuft a shoot:
at 1 its leaves do not burst from the mark but stand back along the twig
one behind another (a mark of a grown crown carries `along`, the way its
twig runs, and `back`, how far back the twig is straight; a turtle's mark
is taken to lie along its own tangent, with no room behind), lean 20 to
50 degrees off the twig and not off the first leaf, and lie nearer
level: the upward part of each one's direction is multiplied by 0.4 and
lowered by 0.1 before it is made a unit again. The first leaf is turned
0.45 of the way from its own direction to the twig's and levelled the
same. Between 0 and 1 each of these is in proportion. `inner` (0 to 1,
default 0) shades leaves by where they are among all the leaves of their
symbol: with `d` a leaf's distance from the middle of their bounding box
as a share of the box's half size on each axis (below the middle, the
vertical part counts 0.35), a leaf with `d` up to 0.35 is multiplied by
(0.62, 0.72, 0.8), one with `d` of 0.95 or more by (1.08, 1.05, 0.9),
smoothly between, and `inner` is how much of that is applied.

`fine` in a leaf entry is what changes at `realism fine`: an object of the
same values, laid over the entry. The kinds `tree`, `oak` and `citrus`
use it to come into full leaf, `"fine": {"spray": 9, "tuft": 3}`: sprays
of small leaves, several to a shoot, for fewer triangles than their plain
leaves. The oak's are `{"spray": 11, "tuft": 5, "shoot": 1, "length":
"leaf*0.72", "width": "leaf*0.4"}`: its leaves seen close are a hand
long, there are more sprays to make up the cover, and they stand along
its twigs as shoots. Its leaves have `inner` 0.7 at either realism.

A leaf entry with a `type` puts that node at each mark in place of a
leaf: `flower`, `fruit`, or any geometry node that gives
coloured meshes, another `plant` included. Its numbers can be
arithmetic too, and a mark's argument scales it. Fruit hangs straight
down; `droop` turns that on or off for any type. A frond or a flower is then a plant of its own, with its own
skeleton and leaves. `bind` works as on `plantStamp`, with `index` (the
mark's number) as one more field, so `{"seed": "index"}` makes every
frond different.

**A crown grown by competing for space.** In place of an axiom and
rules, `skeleton.crown` grows the skeleton into a shape (after Runions,
Lane and Prusinkiewicz, 2007). Points are scattered through the shape.
Each pulls on the nearest twig within `reach`; a twig with points
pulling on it grows one `step` toward their average direction; a point
is used up when a twig comes within `clear` of it. When points are left
and none is within reach of a twig, the twig nearest to one of them grows
a step toward it, so that a bare bough goes out to foliage that stands
apart. The branches fill the shape evenly and do not cross. The definition needs `height` and `spread` parameters and
`stems.exponent`, since widths can only come from the law.

| `crown` field | Meaning |
| --- | --- |
| `shape` | `round` (the default), `dome`, `cone`, `column`, `vase` or `weeping`: the outline the crown fills, `spread` wide, from the top of the bare trunk to `height`. |
| `trunk` | How far up the bare trunk runs, as a share of the height (0.3). |
| `points` | How many points are scattered, 1 to 5000 (400). More make a denser, twiggier crown. |
| `step` | The length of each piece of stem (`height*0.035`). |
| `reach` | How far a point pulls from (six steps). |
| `clear` | How near a twig comes before a point is used up (two steps). |
| `lift` | Added to the upward pull at every step: above 0 the shoots reach up, below 0 they droop (0). |
| `leaf` | The letter of the leaf entry put on the twigs (the first entry). |
| `uneven` | How far from round the crown is, from 0 (the shape itself, the default) to 1. The outline goes out and in by one, two and three waves round it, each turning with height; its underside is raised on one side; its middle leans as it rises. Where, by the seed. |
| `open` | How much of the crown is not foliage, from 0 (the default) to 0.8. The crown is grown full and then sheds what is in the shade: a twig goes where a leaf would have less light than the share `open` of the crown has, unless it carries wood that is in the light. Light is less the deeper in a place is and less in pockets, by a noise about a quarter of the crown across. What is left is bare boughs going out to a shell of foliage in masses, with gaps through it. |
| `smooth` | How far the turns of each bough are eased, from 0 (as grown, every step one length: the default) to 1. |
| `bend` | How far the trunk leans, as a share of the height, from 0 (straight, the default) to 0.5. It leans one way more and more and swings aside between, and the crown stands where the trunk arrives. |

A crown with `uneven`, `open`, `bend` and `smooth` all 0 is the crown it
is without them, point for point.

Leaves stand in pairs along the last pieces of each twig that forks no
further, each pair turned on from the last by 137.5 degrees. The plant's
`seed` scatters the points. At most 6000 pieces of stem are grown.

Two laws can stand in for numbers written into the rules.

**Widths.** With `stems.exponent` (n, from 1 to 4; trees measure between
2 and 3) the `!` widths in the rules are ignored, and where a stem forks
its width follows Leonardo's rule: `r^n` of the stem is the sum of `r^n`
of the stems it forks into. `stems.tip` is the width of an end shoot and
`stems.base` the width of the thickest stem at the ground (default: the
plant's `thickness`). With only one of them, every end shoot is alike
and the whole is scaled to fit. With both, a stem also thickens steadily
toward the ground, as if every stretch carried its share of leaves:
`r^n = e * tip^n + k * l`, where `e` is the number of end shoots above
the point, `l` the length of stem above it, and `k` is chosen so the
ground comes to `base`.

**Sag.** `skeleton.sag` (degrees) bends the grown skeleton under its own
weight, after the widths are set. Each piece of stem turns toward
straight down by

    sag * (piece length / plant height) * sin(angle from vertical)
        * (length of plant it carries / all of it)
        * (thickest stem's radius / its radius) ^ stiffness

and everything beyond it turns with it. `stiffness` is 3 unless given
(0 to 4; a solid beam's law is 4). A thin shoot hangs, a bough hardly
moves, and an upright stem does not bend. Leaves, flowers and fruit move
and turn with the stem they stand on. `gravity` bends each shoot as it
is drawn, whatever its width; `sag` knows the width and the load.

`detail image` on the plant draws the bark from an image when `stems`
has `bark` (its `pattern` picks which), and draws every leaf entry that does not say
otherwise from an image, which cuts a tree's leaf triangles by about six
times. All leaves of one entry share one image, whatever their size.

The outputs are `geometry` (stems and leaves merged), `stems` and
`leaves` (one mesh each, or for leaves one mesh for each image they are
drawn with), and the
fitted skeleton's `points` and `polylines`.

See [the leaves example](examples/leaves.c3d) for seven leaves drawn
from images, and [the plants example](examples/plants.c3d): the built-in kinds, a
fern defined in the scene whose fronds are plants, the same pieces
wired by hand, and a row with bark, hanging withes, blossom and fruit.

**A stand of trees.** `stand` is one kind of tree at many places, and no
two alike. It grows `sorts` trees of `kind` (1 to 12; no more than there
are places), each from its own seed and of its own size: the kind's
`height`, `spread` and `thickness`, or those in `props`, larger or smaller
together by up to the share `vary` (0 to 0.6), and height against spread
by a third as much again, kept inside what the kind allows. `props` are
settings for every tree, as on `plant`. One tree stands at each of
`points` (a list of `[x, z]` or `[x, y, z]`, or what `drape` and
`scatter` give; at most 2000): which, by `seed`, and never the one before
it in the list; turned by the seed; and scaled by up to four tenths of
`vary` again. The geometry is a `merge` of `instances` values, one for
each mesh of each tree, carrying every tree's ground marks moved to where
it stands. `points` is given back as `{ "points": [...] }` of
`{ "position", "kind" }`.

    add /geo/places drape
    set points [[-8, 0, 12], [9, 0, 4], [-2, 0, -15]]
    connect /geo/hills/grid /geo/places/heightfield
    add /geo/trees stand
    set kind oak
    connect /geo/places/points /geo/trees/points

**Planting that covers ground.** `lawn`, `hedge` and `plantBed`,
also from `@constructive-3d/plants`, are each one node. What repeats in them is
made a few times and is an `instances` value, drawn at every place it
stands. Each kind is pictured, with what it sets, in
[the catalogue](plants/README.md#planting-that-covers-ground).

    add /geo/lawn lawn
    set kind meadow
    set width 12
    set depth 8
    add geo
    name lawn
    connect /geo/lawn/geometry /obj/lawn/geometry

All three take `kind`; numbers that are -1 as they come and are then
the kind's; colours; `seed`; and `far`. Above 0, `far` makes the
geometry levels of detail: everything, and from that distance only the
ground or body. A lawn and a bed cover a rectangle `width` by `depth`
about the origin, or the ground inside `outline`, a list of 3 to 256
corners `[x, z]` given either way round, which must not cross itself.

| Node | Its kinds | Its settings |
| --- | --- | --- |
| `lawn` | `lawn`, `rough`, `meadow`, `dry`, `clover` | `height` of the grass, `density` (tufts to a square unit), `blades` in a tuft, `stripes` (the width of a mown stripe, on a rectangle), `flowers` to a square unit, `far` (60). Colours `color`, `tipColor`, `ground`, `flowerColor`. |
| `hedge` | `box`, `low`, `round`, `tall`, `loose` | `length` (6) along x, or `path`, a list of 2 to 512 places `[x, z]`; `height`, `width`, `round` (0 to 1: how far its top is rounded), `bumps` (how far it swells and dips, as a share of its width), `leaf` (the length of a leaf), `leaves` (sprays to a square unit of its surface), `far` (40). Colours `color`, `tipColor`. |
| `plantBed` | `border`, `roses`, `shade`, `dry`, `flowers` | `spacing` of its plants, `edge` (the height of its edging; 0: none), `sorts` (2: how many different plants of each kind are grown), `plants`, `detail` (`mesh` or `image`, for every plant), `far` (0). Colours `soil`, `edgeColor`. |

A lawn's geometry is its ground, a sheet at y = 0.012 so that it can lie
on other ground, and up to four tufts and two flowers, each an
`instances` value. The places are one to each square of a grid of side
1 / √`density`, moved about inside its square by the seed, kept where
they fall inside the outline. A lawn that would be more than 60,000
tufts is thinned to that many.

A hedge's `path` is followed at its middle; at a corner the hedge keeps
its width, and a path whose last place is its first is a ring with no
ends. Its geometry is its body, one mesh standing on y = 0, and three
sprays of leaves, each an `instances` value set on the body's surface.

A bed's `plants` is a list, each a kind of plant by name or
`{ "kind", "share", "props" }`: `share` (1) is how much of the bed is
that plant's, and `props` are settings of its `plant`. Each plant
is grown `sorts` times, with seeds that follow from `seed`, and each
mesh of each is an `instances` value. A bed of more than 5,000 plants
is an error. It also gives `points`, a `{ "points": [...] }` of
`{ "position", "kind" }`, one for each plant.

A blade of grass and a leaf of a hedge are sent without normals, as the
leaves of a plant are: each face is lit as the side it is.

A setting out of its range, a kind there is none of, or an outline or
path that is not a list of places, is an `invalid-planting` error that
names the node and the setting.

#### Patterns

The pattern node (`surfacePattern`) is not built into `@constructive-3d/core`: the
`@constructive-3d/patterns` package installs it, and `constructive-3d` commands install it
for every scene. Every kind it knows is pictured, with its numbers,
colours and definition, in [the catalogue](patterns/README.md).

A pattern is a texture written as expressions: a few of them, over a
place on a surface, that give its colour there and, where wanted, its
height, its roughness and how solid it is. The node bakes a pattern to
images. The same definition, seed and resolution give the same bytes on
every machine, so every renderer draws the same surface.

    add /geo/wall box
    set width 6
    set height 3
    set depth 0.3
    add /geo/brick surfacePattern
    set kind brick
    connect /geo/wall/geometry /geo/brick/geometry
    add geo
    name wall
    connect /geo/brick/geometry /obj/wall/geometry

| Setting | Meaning |
| --- | --- |
| `kind` | A built-in pattern: `brick`, `stone`, `concrete`, `plaster`, `wood`, `marble`, `tiles`, `shingles`, `asphalt`, `sand`, `grass`, `rust`, `fabric`, `rock`, `bark`, `gravel`, `granite`, `cobbles`, `siding`, `earth`, `checker`, or one a host has added. |
| `definition` | A pattern written in the scene, as below. It is used instead of `kind`. |
| `params`, `colors` | Objects that change the pattern's numbers and colours by name. A number outside the range its pattern gives is brought to the nearest end. A name the pattern does not have is an error that lists those it has. |
| `seed` (0) | A whole number: another of the same pattern. It is `@seed`, and is added to the seed of every noise. |
| `resolution` (128) | A tile of the image is this many pixels each way: a whole number from 4 to 1024. |
| `tiles` (0) | How many tiles the image holds each way, no two alike: every noise in the pattern repeats over that many tiles and not over one, so a wide surface shows no repeat. 0 is as many as the surface is across, up to 8, and no more than keeps the image to 1024 pixels. 1 is the one tile, repeated. |
| `size` | How far one tile of the image reaches, in scene units, in place of the pattern's own. |
| `time` (0) | `@t`, for a pattern that changes. |
| `width` (2), `depth` (2), `lie` (`flat`) | With nothing connected: the piece of surface the node makes, lying on the ground about the origin (`flat`) or standing on it facing +z (`upright`). |
| `ragged` (0) | For a piece lying flat: how far in from its outline its edge wanders, in metres, up to half the lesser of `width` and `depth`. At 0 the edge is ruled. Above 0 the piece is whole inside that margin and its edge runs in and out across it, in bays with a finer tooth on them, no stretch like another and a different edge for each `seed`, and its corners are rounded by as much: a lawn against a path, sand against grass, a patch of bare earth. Lay the piece a little above the ground it lies on. |

Its outputs are `image` (colours), `normal` (relief) and `roughness`,
each `{ width, height, pixels, repeat: true }` with RGBA bytes row by row
from the bottom, and `geometry`. An image's `pixels` are worked out when
they are first read, and are not listed among what the image holds: a
scene written out as text has each image's size and not its numbers, and
a scene that is only checked makes no image at all. A pattern with no `height` gives a level
`normal`, and one with no `roughness` a white one, each a single pixel.

`geometry` is the geometry connected to the node's `geometry` input,
wearing the pattern: a mesh, a box, or a merge, transform, instances or
levels of detail of those. Anything else is an error that names it. Each
triangle is laid on the image from the side it most nearly faces (above
or below, front or back, left or right), one image tile to `size` scene
units, with up the surface up the image, so that courses run level round
a corner and a brick is the same size on every wall. Corners are no
longer shared between triangles. The mesh keeps its colours, which tint
the image, or is white. It carries `image` and, where the pattern has
them, `normalImage` and `roughnessImage`, which a renderer lays by the
same `uvs`. `@constructive-3d/threejs` draws the relief on any object, and the
roughness on one drawn with its physical material: an object with a
physically based material setting or a roughness or bump map, or any geometry
under sky lighting or an environment. The roughness image is then the
roughness, and the object's own number does not scale it. The Blender
exporter sends each image once (`images` of the render scene; a texture
names one as `image:N`), so Blender draws the same pixels.

A definition is an object:

| Member | Meaning |
| --- | --- |
| `color` | Required. `"#rrggbb"`; `"@name"`, one of `colors`; `{ "ramp": EXPR, "stops": [[value, colour], ...] }`, the colour for each value of an expression, mixed between two stops and held past the ends; `{ "mix": [colour, colour], "by": EXPR }`, all the first at 0 and all the second at 1; or `{ "r": EXPR, "g": EXPR, "b": EXPR }`, each from 0 to 1. A colour inside a `mix` is any of these. |
| `height` | An expression: how high the surface stands, in scene units. Its slopes, taken across neighbouring pixels with the image repeating, become `normal`; `relief` (1) multiplies them. |
| `roughness` | An expression from 0 (a mirror) to 1. |
| `alpha` | An expression from 0 (nothing there) to 1. |
| `size` (1) | How far one tile reaches, in scene units. |
| `params` | Its numbers by name: each a number, or `{ "default", "min", "max" }`. |
| `colors` | Its colours by name, each `"#rrggbb"`. |
| `let` | Values by name, each an expression, worked out in the order written. One can read those before it. |
| `about`, `notes` | What it is and what each number changes, for a catalogue. |

An expression is as in section 3, with point attributes for names. It
reads `@u` and `@v` (the place, from 0 to 1 across a tile, at the middle
of a pixel), `@x` and `@y` (the same in scene units: `@u` and `@v` times
`@size`), `@size`, `@seed`, `@t`, each of `params` and each of `let`. It
reads no channel, and none of `$F`, `$FPS` or `$NFRAMES`. A value that is
not a finite number at some pixel is an error that names the place.

For the image to repeat with no seam, a noise is given its period: the
number of its units one tile holds. `fbm(@u * 8, @v * 8, 5, 0.5, 0, 8)`
repeats; `fbm(@u * 8, @v * 8, 5)` does not. `brickid` takes the number of
bricks and courses a tile holds the same way.

A host adds patterns of its own by name with
`patterns(contexts, { kinds })`, and `bakePattern(definition, options)`
makes the images with no scene.

#### Ground that answers

A thing can say what it does to the ground it stands on. A geometry value
may carry `marks`, a list of ground marks:

| Member | Meaning |
| --- | --- |
| `field` | What the mark is of, by name. `ground` knows `shade`, `litter`, `roots`, `wear`, `surface` and `spill`; a mark of any other field is carried and not read. |
| `at` or `line` | Where: one place `[x, z]`, or a line of two or more. One of the two. |
| `radius` | How far from the place or the line it reaches, in metres: above 0. |
| `strength` (1) | How much of it there is at its middle, from 0 to 1. |
| `soft` (0.5) | How much of the radius it fades over, from 0 (a hard edge) to 1 (fading from the middle). |
| `kind` | For `surface`: the pattern the path is made of. |

Marks are in the space of the geometry that carries them, and go with it:
`groundMarks(value)` of `@constructive-3d/core` reads them through `merge`,
`transform`, `instances` and the first level of `lod`, each moved, turned
about the upright and scaled as its geometry is (`placeMarks`). `copy`
gives every copy the marks of what it copies, also with `instances on`.
A value that is not a mark in a `marks` list is passed over. A renderer
ignores `marks`.

`ground`, from `@constructive-3d/patterns`, is a piece of land `width` by
`depth` about the origin, lying flat, of a pattern `kind` with that
pattern's `params`, `colors`, `seed` and `resolution`. It reads the marks
of whatever is connected to `on`, `paths` and `marks` (the three are read
alike) and works out what it is at every place:

| Field | What the ground makes of it |
| --- | --- |
| `shade` | The cover grows deeper green; in the deepest shade it gives out to bare earth, in patches. |
| `litter` | Fallen leaves: thick in drifts, and a leaf here and there beyond them. |
| `roots` | Bare earth. |
| `wear` | The cover thin and yellowed, and worn through to earth toward the middle. |
| `surface` | A path's surface, of the mark's `kind` (the first such mark's; with none, the ground's `path`). Its side wanders within the strip where the mark fades. |
| `spill` | Beside a path: earth trodden in lengths, the cover yellowed, and the path's stones out in the grass. |

Where two marks of a field overlap there is more of it, as `1 − (1 − a)(1 − b)`.
Every threshold is moved by noise at the size of a stride and of a hand,
from `seed`, so no edge is even and the same scene is the same ground.
`response` scales every effect but a path's surface.

No cover that lives grows evenly, whatever is on it. `uneven` (0 to 1)
is how far `grows` wanders of itself, as three fields of noise laid one
over another: the soil, deep and damp in one place and thin and dry in
the next, some tens of metres across; patches that do well or badly, a
few metres across; and turf by turf, a metre or so. The first two are
read a little aside, by noise some metres across, so no patch is round.
Each place is so like the place beside it and unlike one far off. Left
at -1 it is 0.75 for a cover of `grass` and 0 for any other. A ground
with no marks (or `response` 0) and `uneven` 0 is its cover and no more.

`path` leaves a `surface` mark along `points` (each `[x, z]` or
`[x, y, z]`), `width` wide with its side somewhere in a strip `edge` wide,
and a `spill` mark `verge` wider on each side. `groundMark` leaves one
mark of `field` at one point, or along several. Neither has a mesh: the
ground draws them.

The ground's `geometry` is its cover's mesh with a member `blend`:

| Member | Meaning |
| --- | --- |
| `mask` | An image `{ width, height, pixels }` over the whole ground, row by row from −z. Red is how much of a place is the first layer, green the second, blue the third: a half is where a layer takes over from the cover. Alpha is how well the cover grows: a half as it is, more deep green; less and it loses its green for the colour of straw, no brighter than it was, and least of all it is thin, with the soil dull through it. |
| `rect` | `[x, z, width, depth]`: the part of the mesh's own space the mask covers. |
| `layers` | One to three of `{ image, normalImage?, size, roughness? }`: a repeating image, the metres one tile of it covers, and its roughness (0.9). For `ground`: bare earth (`bare`), the path's surface, fallen leaves (`litter`). |

`@constructive-3d/threejs` draws the layers over the mesh's own image,
choosing at each pixel: a layer shows where its weight, raised by how far
its own image stands above its average there and by a fine grain, passes
a half. So gravel gives way to grass stone by stone, and earth in
crumbs, and no boundary is a line. The mask is read a little aside by
noise so that its pixels do not show in an edge. A layer brings its
relief and its roughness, and where a layer shows, the cover's own detail
(grass drawn as a sward) is not drawn. A renderer that does not know
`blend` draws the cover alone; the Blender exporter does so.

`mask` is also an output of the node, for a scene or a host that wants to
read what the ground decided.

**Ground that is not a plane.** `relief` gives a grid of heights,
`{ extent: [x0, z0, x1, z1], columns, rows, heights }` (row by row from
−z, the form `drape` takes as its `heightfield`), `width` by `depth` about
the origin with a height every `cell` metres (0.05 or more, and at most a
million of them). It is three sizes of wave on one another, each gradient
noise in two octaves turned to an angle of its own: `long` metres from
crest to crest and `rise` above and below the level, `middle` and `roll`,
`short` and `rough`. The heights are the same for the same `seed`.

Ground does not end where a scene does. `hills` (metres, 0 by default) is
how high the country far off stands: none of it within `beyond` metres of
the origin, rising over the next two `beyond`s to hills whose crests are
`ridge` apart, with gaps between them. The heights are of places, not of
samples, so a relief with hills made wide and coarse (`width 2400`,
`cell 8`) is the same ground as a fine one of the same `seed` where the
two overlap: a second `ground` on it, set a little lower, is the country
round the scene.

Hills as they come are rounded and each stands by itself. `ranges` (0 to
1, 0 by default) makes them a range: long ridges that join, `ridge`
apart, each a spine with high points and saddles along it, falling
steeply on one side and by a long back slope on the other, with spurs
branching from it and low land between the ridges (ridged noise in five
octaves, each standing only where the one before it is high, on a plane
that is bent first and leant one way). `erosion` (0 to 1, 0 by default)
is how much rain has since run off the far country: drops that fall,
run down the slope under them, take soil where they can carry more and
leave it where they can carry less, by the tens of thousands, cut
valleys that run down the slopes and join, and leave spurs standing
between them. It is worked out on the grid that is asked for, so a
finer grid of the same country has finer valleys, and it takes a second
or two on a grid of a few hundred each way. Neither touches the ground
within `beyond`.

`scatter` gives places for things to stand: `count` of them (to 2000) in
a rectangle `width` by `depth` about the origin, as `[x, y, z]`, none
within `clear` of the origin, no two nearer than `apart`, the same for
the same `seed`. `gather` (0 to 1) is how far they keep to groups: at 0
they fall anywhere, at 1 only where a noise `group` metres across is
high, as trees in open country stand in clumps with open ground between.
If they cannot all be fitted it gives as many as can. With a grid
connected to `relief`, each stands at the ground's height there. A
`stand` takes them as its `points`.

A ground with a grid connected to `relief` lies on it: its mesh is a grid
of squares `cell` across (made coarser, if need be, to keep to 250,000
squares), with normals from the heights, and it is shaped by its marks.
Under a path the relief is smoothed over a few strides and sunk by `sink`
metres, so a path is level across and lies below its verges; a worn place
is hollowed by half of `sink`; about a tree's foot the earth is heaped by
a little more than `sink`. Its `grid` output is the heights as they ended,
for what is stood on it afterwards; with nothing connected to `relief`
it is a level grid.

**What a ground hands on.** The `land` output is
`{ rect: [x, z, width, depth], mask, grid? }`: where the ground is in its
own space, the mask described above, and its heights when it has a
relief. Any node may read it (`landAt(land, x, z)` of
`@constructive-3d/patterns` gives `earth`, `path`, `leaves` and `grows`
from 0 to 1, `height`, and `on`, whether the place is on the land), so
that what lies and grows on a ground follows from the ground and a new
kind of thing needs no change to it. A consumer is placed where the
ground is: it works in the ground's own space.

`strew` lays small things on a land as shapes. Its kinds are `stones`
(on a path, and wherever a path has spilled into its verge), `leaves`
(where leaves have fallen: thick in the drifts, one by one beyond, fewer
on a path) and `twigs` (where leaves lie thick, off the path). One may lie
in each square of a grid of side 1 / √`density`, moved about in its
square, and lies there with a chance that is how much the land has of
what the kind follows; each lies on the land's height, turned and tipped
by the seed. `density` (0 to 2000, to the square metre where thickest)
and `size` (above 0, to 2 metres) are the kind's when -1; `colors` is a
list of colours in place of the kind's. With `reach` above 0, only what
is within `reach` of `around` (`[x, z]` or `[x, y, z]`) is laid. If more
than `most` (1 to 400,000) would lie, that many are kept, from all over
the land. The geometry is a `merge` of `instances` values, a few shapes
in a few colours, each with levels: drawn to `far` metres and not beyond.

What lies on the ground has weight by two things. Some of it is in the
ground: a stone is `sunk` (0 to 1, a share of its height; 0.42 for the
kind `stones`), each by from half of that to half as much again, and
never more than 0.85, so some stand nearly clear and of some only the
top shows; at 0 every stone stands on the ground. And the ground about
it is darker: the last of the `instances` is the `shade` under them all
(0 to 1: 0.38 under a stone, 0.4 under a twig, none under a leaf; at 0 it
is left out), one flat shape at every place one lies, at the ground,
turned as the thing is, and smaller under a stone that is deeper in
(by the root of what stands out). Under a stone it is darkest at the
stone's foot and gone by half as far again: wider or darker, a stone a
few strides off is a dark dot with no stone in it. What has shade under
it carries `castShadow: false`: a stone is smaller than one square of a
shadow drawn over a whole scene, and its shadow there is that whole
square, on the ground and on the stone. A stone's normals are leant
toward the upright and it is darker only at its foot: its sides are lit
by the ground round it, and under a light from the sky alone the side
turned from the sun is black. Its mesh is marked `shade: true`.

A mesh marked `shade: true` is not a thing but the shade under one:
what is behind it is multiplied by its colours at each corner, 1 where
the ground is to be left as it is and less where it is to be darker. It
writes no depth, casts no shadow and takes none, and two that overlap
darken the ground twice. `@constructive-3d/threejs` draws it
(`contactShade()`). A shadow drawn over a whole scene has no room for
the shade under a stone, which is smaller than one of its squares.

`sward` plants grass on a land, blade by blade. Blades stand in sods:
squares a third of a metre across laid edge to edge (larger, when the
land would take more than `most` of them, 1 to 400,000), each with
`blades` to the square metre, one in each square of a grid over the sod.
A sod is whole where the land's cover is whole. Where the land is bare
earth or under fallen leaves about one sod in three is planted, with three
blades in ten; a sod that lies across the edge of such a place or the side
of a path is thin as well, and may be left out; on a path there is none.
Where `grows` is low the grass is short and pale, where high long and
deep, and noise some strides across is added to `grows` so that a lawn is
better in patches; from one state to the next the sods change one by one,
so no patch has an edge. `kind` is a kind of lawn, for `height` and the
colours (`color` at a blade's root, `tipColor`, and `straw` for a dead
blade), each of which can be set.

Grass that varied only blade by blade would be even from any distance.
So what a sod is depends on where it stands, by fields that change
slowly, and its value carries `tints`, one to a sod. Its colour follows
`grows` as the ground's own does (toward straw below a half, deep above
it), so the grass and the ground beyond it are one lawn; grass is of two
sorts, one bluer and one yellower, in stands a stride or two across; and
every sod is a little lighter or darker than the next. Its length is by
noise under a metre across. And it lies over: the upright of a sod's
matrix leans, by up to a third of its height, the way the grass round it
leans, which turns over some metres.

`herbs` plants what grows in grass that is not grass, from the same
`land`, as `instances` with `tints`. It works in squares half a unit
across. With `g` how well the cover grows there (0.5 as it is) and `o`
how open the place is (1, less `max(earth, 0.85 × leaves) / 0.6`, never
below 0), a square unit has:

- `clover × p × clamp((g − 0.3) / 0.15) × o` clumps of clover, where
  `p` is its patches: a noise 2.3 units across, eased from 0.56 to 0.7,
  times `0.35 + 0.65 ×` a noise 0.45 across, so a patch is thick in one
  place and thin in the next.
- `weeds × (0.92 × clamp((0.5 − g) / 0.16) + 0.08) × (0.3 + 0.7 × o)`
  rosettes, and 1.6 times as many within a path's edge.
- `heads × s × clamp((g − 0.42) / 0.12) × o` seed heads, where `s` is
  a noise 3.1 units across eased from 0.55 to 0.75.

None where the land is more than half path or more than 0.6 earth. A
fraction of a plant is one plant that often. `flowers` is the share of
rosettes with a flower on a stalk; six tenths of that share of clover
clumps carry one. More than `most` in all are thinned evenly. Each
plant is turned any way, between 0.7 and 1.5 times its size, and
tinted a little lighter or darker and warmer or cooler than the next.
They take shadow and cast none, and are not drawn beyond `far`.

Within a sod the blades stand in tufts a hand across: each a little
toward the middle of its tuft and leaning out from it, a tuft's blades
long or short and light or dark together. A tuft's heart is anywhere in
its own square of the sod (one square to every three blades or so each
way, and a row of squares past the sod's edge every way), and a blade is
of the tuft whose heart is nearest it, not of the tuft whose square it
stands in: tufts kept to their squares stand in rows with lanes between,
which from above is a grid. Blades are from half to nearly
twice the kind's width, most of them fine.

A sod has three levels of detail, by an `instances` value's `levels`:
all its blades to `near` metres; a third as many, each twice as wide, to
`middle`; a ninth, each wider again, to `far`; and nothing beyond, where
the ground's own image is the grass. The further levels stand evenly and
keep a half and a fifth of the difference between one blade and the
next: where a blade is finer than a pixel that difference only glitters,
and the lawn's variety there is in its tints. (A line of sight that meets grass
at a low angle runs far through it before reaching earth, so far off few
blades hide as much as many do close to.) `near`, `middle` and `far` must
be in that order; equal distances leave a level out. `around` and `reach`
are as on `strew`.

Grass does not stop at a line. Its value carries `sink`: it sinks into
the ground over `fade` of `far` (0.4), ending half the diagonal of a
square of ground short of `far`, since a square is dropped whole by the
distance to its middle: `[far − 5.66 − fade × far, far − 5.66]` for
squares 8 across. `fade` 0: no `sink`. Toward the end of `reach`, over
the last `fade` of it, every sod is shorter in proportion, down to
nothing at the end, each sooner or later by a fifth. `edge` is the same
toward the edge of the land, over so many units: for land that is not
the end of the ground, with a country going on beyond it. `herbs` sinks
as grass does, by its own `far` and `fade`.
 A blade is one sheet: narrow at its foot (six tenths of its
width), widest a third of the way up, two thirds of that width higher
up, and from there to its tip, so that it draws in along a curve; from
further off it is one face, foot to tip. Its normal is near the upright,
and its mesh is marked `facesAlike: true`: a blade lit by its own two
faces would be sunlit from one side and dark from the other. The meshes
carry `castShadow: false`.

**`facesAlike`.** A mesh with the member `facesAlike: true` is lit by
its normals as they are given, whichever of its faces is seen. A sheet
drawn from both sides is otherwise lit on its far side as a thing facing
the other way, which is right for a wall and wrong for a blade given the
normal of the ground it stands on: turned about, that normal faces into
the earth and the blade is black from behind. `@constructive-3d/threejs`
draws it (`facesAlike(material)`). A renderer may ignore it.

**`castShadow`.** A mesh with the member `castShadow: false` takes shadow
and casts none. It is for what is too fine for its shadow to be drawn as
anything but noise, such as a blade of grass. A renderer may ignore it.

#### Clouds

`clouds`, also from `@constructive-3d/patterns`, is a layer of cloud. A kind
of cloud is a pattern, as a texture is: its `alpha` is where there is
cloud, and its colour how bright the cloud is there seen from below.
Every kind is pictured in [the catalogue](patterns/README.md#clouds).

A layer with depth has an input, `lights`: points, where the lamps
under it are (a street's `lamps`, or any scatter of places; a point may
say its `color`). The node works out their light on the layer's base as a
small picture, `glow` on its geometry (`width`, `height`, `pixels` holding
the square roots of the light against the brightest, `region` as the
middle x and z and how far the picture reaches each way, and `peak`, what
the brightest pixel stands for). A lamp at `h` under the base gives a
place `d` to the side `1 / (pi h^2) / (1 + (d / h)^2)^2` of what it sends
up (`LAMP_UP`, times the `glow` setting, 1 by default). A renderer that
draws the layer as a volume adds that light, after dark, coming in at the
base and soaking up through the layer; one that does not ignores it.

A kind is one definition, and the whole of the kind is in it: the
pattern, and beside it a `layer`, the layer of cloud the pattern makes.
A `layer` is an object with any of `height`, `depth`, `heap`, `density`,
`horizon`, `resolution`, `fall`, `shear`, `veer`, `fuzz`, `lens`, `roll` and
`mist`, each as the setting of that name below and within the same limits;
one it leaves out is 1500, 0, 0.5, 1, 0, 256, 0, 0.004, 0, 0, 0, 0 and 0.
A setting the node leaves as it comes is the kind's own. So a scene that
names a kind, a seed and what it changes has said a whole sky:

    add /geo/sky clouds
    set kind towering
    set seed 731

and a cloud a scene writes for itself is as whole as a built-in one:

    add /geo/mist clouds
    set definition {"size": 2000, "layer": {"height": 300, "depth": 120, "heap": 0.2, "horizon": 1}, "color": "#dddddd", "alpha": "smoothstep(0.3, 0.6, 0.5 + 0.5 * fbm(@u * 3, @v * 3, 4, 0.5, 0, 3))"}

(Baked as a texture by `surfacePattern`, a kind's `layer` is passed
over.)

    add /geo/sky clouds
    set kind cumulus
    set coverage 0.5
    add geo
    name clouds
    connect /geo/sky/geometry /obj/clouds/geometry

| Setting | Meaning |
| --- | --- |
| `kind` (`cumulus`) | `cumulus`, `stratocumulus`, `altocumulus`, `cirrus`, `stratus`, `overcast`, `towering`, `puffs`, `nimbus`, or one a host has added. |
| `definition` | A pattern with an `alpha`, and a `layer` if it says one, used instead of `kind`. |
| `coverage`, `softness` | From 0 to 1: how much of the sky the cloud fills, and how far its edges fade. Each sets the pattern's number of that name, where it has one. Left out (or −1), the kind's own stands. |
| `height` | How high the layer floats, in scene units, from 1 to 100000. Left out (or −1), the kind's own: cumulus 1500, stratocumulus 1800, altocumulus 4500, cirrus 9000, stratus 700, overcast 1200, towering 1300, puffs 1200, nimbus 600, and 1500 for a definition that does not say. |
| `scale` (1) | Multiplies the size of a tile of the pattern, from 0.05 to 20. |
| `reach` (14) | The layer is a level square about the origin reaching this many heights each way, from 1 to 60. |
| `wind` (270), `speed` (0) | The compass bearing the wind blows from, in degrees (north is −z, east is +x), and its speed in scene units a second. The image is laid `speed × time` further downwind, where `time` is the node's number input (0 with nothing connected). The image itself does not change. |
| `depth` | How deep the layer is, base to top, in scene units, from 0 to 20000. Left out (or −1), the kind's own: cumulus 1100, stratocumulus 450, altocumulus 300, stratus 380, overcast 800, towering 5200, puffs 380, nimbus 1800, and 0 for cirrus and for a definition. A layer with depth carries `depth`, `heap` and `drift` (how far it has slid) on its geometry, and a renderer that can draws it as a volume; at 0 it is a sheet. |
| `heap` | From 0 to 1: how heaped. At 1 each cloud is a dome on a level base; at 0 the layer is as wide at its top as at its base. Left out (or −1), the kind's own. |
| `density` (−1: the kind's own) | From 0.05 to 10: multiplies how much light the cloud stops. The kinds' own are 1, 0.7 for `cirrus`, 1.6 for `altocumulus` and 2 for `stratocumulus`. Where it is not 1 the mesh carries `density`, with or without a depth. |
| `fuzz` (−1: the kind's own) | From 0 to 1, for a layer with depth: how far a cloud thins away from its middle. At 0 it has a firm skin, as rising air pushing into clear air has; toward 1 it has no firm edge anywhere, as a thin patch of cloud mixing into the air round it has. The kinds' own are 0, 0.2 for `stratocumulus` and 0.8 for `altocumulus`. Above 0 the mesh carries `fuzz`, and a renderer that draws the layer as a volume widens the cloud's edge by it and pushes its skin out into knobs the less. |
| `lens` (−1: the kind's own) | From 0 to 1, for a layer with depth: how much each cloud of it is a lens. At 0 a cloud stands on the layer's base, from there up to wherever its top is. Toward 1 it is thickest at its middle and thins toward its edge from above and from below at once: where the pattern is nearly all cloud the layer is full, where it is a tenth cloud there is a sliver two fifths of the way up, and between them the cloud reaches as far up and down from that level as the square root of how much there is. A gap between two clouds is then wide at the top and bottom and narrow between, and no two levels of the layer have the same outline. The kinds' own are 0, and 1 for `stratocumulus`. Above 0 the mesh carries `lens`, and a renderer that draws the layer as a volume shapes it so. |
| `roll` (−1: the kind's own) | From 0 to 1, for a layer with depth: how much its top rolls. At 0 the top is level. Toward 1 it is a sea. It lies in long low swells, kilometres across, with hollows as deep as two fifths of the layer. On them it billows, in masses two or three hundred metres across with lesser ones on them down to thirty metres near the eye; they are not the same from one height to the next, so a billow can overhang, and between billows the cloud is torn thin, never clear. The top is soft, thinning over three tenths of the cloud's depth. It is the top of a sheet or a fog seen from above: with the sun low each billow is lit toward the sun and shades what is behind it, far enough to reach the next swell; a level top has the sky overhead more than the sky round the horizon, and is shaded by whatever cloud is over it, so at sunset the lit cloud is rose and gold and its hollows lavender. With the sun within a few degrees of the horizon the shade lies in lanes along the sun's way, many times longer than wide and with wandering edges, as the shade of far billows does: seen toward the sun they fan out from under it. From beneath the layer is as it was. The kinds' own are 0, and 0.6 for `stratus`. |
| `mist` (−1: the kind's own) | From 0 to 2000, in scene units, for a layer with depth: the height over which the layer thins into the air over its top. At 0 that air is clear at once. Otherwise there is mist over the top, a twenty-fifth as much in a unit as the cloud itself just over it, and less by e with each `mist` units up. From far over the layer it is not seen: looked straight down through, there is too little of it. From just over the layer, looking along it, there is a great deal of it in the way: the far cloud pales into it, so that a fog has no far edge but goes into the mist and the mist into the sky; and a hill standing in the fog has no waterline, since its foot is behind more mist than its flank and its flank than its crest, and it is lost by degrees downward. Every surface, every layer of cloud and the lowest sky are seen through it, as through `world haze`, and the sun through it is softer. Its colour is half the sky's at the horizon behind it and half thin cloud's in the light there is; and it is itself seen through the air between, as cloud is, as far off as the place by which half its light has been met. From just over a fog that is the mist about the eye, a few thousand units off, and it keeps its colour. From high over a fog, looking almost level, all the mist in the way is where the line of sight comes down to the fog at last, hundreds of thousands of units off: it is lost in the air as the fog under it is, and the fog's far reaches go into the sky at the horizon in the sky's own colour, with no band and no line. A scene has one layer's mist: the lowest layer's that has any. It needs a `world` whose sky is worked out or that has haze. |
| `wisps` (0) | From 0 to 1, for a layer with depth: how much the cloud is banks and thin air inside, as fog in a street is. At 0 it is even, as every kind comes. Toward 1 it is banks some tens of metres across to a couple of hundred, three sizes of them, with air between that is nearly clear (a twenty-fifth as much cloud at 1); a bank stands higher than the thin air beside it, by as much as three fifths of the layer's depth, so the top of such a fog is humps and hollows and not a floor; through a thin place a street's lamps are seen from over the fog, and from the street a house across the way comes and goes. The banks ride with the layer (`wind`, `speed`, `time`) and turn over as it drifts: one is not the same bank a minute later. It is for a shallow fog seen from near: in a layer a kilometre deep seen from far off the banks are smaller than a pixel and come to a thinner cloud. The walk through such a layer takes no short steps (a bank has no face), so it costs no more to draw than the same layer without. The mesh carries `wisps` where it is over 0. |
| `fall` (−1: the kind's own) | From 0 to 5000: how far ice falls from where it forms before it is gone, in scene units. Above 0, on a layer with no depth, the layer is a sheet of falling ice: its pattern is where the ice forms, and what is seen is its trails. The kinds' own are 0, and 1800 for `cirrus`. |
| `shear` (−1: the kind's own) | From 0 to 0.05: how much faster the wind is for each unit higher, a second. Ice falls a unit a second, so ice that has fallen `fall` lies `shear × fall² / 2` upwind (toward `wind`) of where it formed: 6480 for `cirrus`, whose own is 0.004. At 0 the ice hangs straight down. |
| `veer` (−1: the kind's own) | From 0 to 90: how many degrees the wind turns over the fall, clockwise seen from above, which hooks the trail. 18 for `cirrus`. |
| `opacity` (1) | From 0 to 1: multiplies how solid the cloud is. |
| `horizon` | From 0 to 1: how much of the layer holds to the horizon. Left out (or −1), the kind's own: 1 for stratus, overcast and nimbus, 0 for the rest and for a definition. |
| `seed` (0), `resolution` (−1), `params`, `colors` | As for `surfacePattern`. `resolution` at −1 is the kind's own: 256, and 512 for `cirrus`. A kind's colours are `lit` and `base`. |

Its outputs are `image` and `geometry`. The geometry is a mesh of 24 by
24 squares at `height`, finer toward the middle, with `uvs` that lay one
tile of the image to its size in scene units, the `image`, and
`sky: true` (and `opacity` when it is under 1).

A sheet of falling ice also carries `ice`: `sources` (the pattern's own
image: where the ice forms), `fall`, `trail` (two numbers, x and z:
where the far end of a trail lies from its head) and `veer` in degrees.
Its `image` is then the trails seen from straight underneath, each place
looking up through the whole fall, so that a renderer which draws a
sheet only by its image still draws cirrus. `iceTrails`, `iceDrawn` and
`iceLeft`, exported from the package, are that sum and its two parts.

With `horizon` above 0 the geometry also carries `horizon`, four numbers
from 0 to 1: the colour of the image taken as a whole (each pixel
weighted by its alpha) and the mean of its alpha times the setting. The
sheet then goes on past its reach: six more rings of squares at
`height`, at 1.6, 2.5, 12, 150, 2,000 and 25,000 times its reach, and a
last ring under the outermost, below the level of the origin by 0.06 of
its distance, so that the layer meets the horizon and passes under it.
(As far as that because a layer looked down on ends under the horizon by
the eye's height over how far off its edge is: a fog ending a thousand
kilometres out leaves a row of sky under the horizon from 1,800 m up.)

A mesh with `sky: true` and an `image` is drawn in the sky, not as a
surface:

- It is drawn where it is from the camera, with perspective, and in
  front of the sky and its stars. A sheet with no depth, seen from
  under it, is behind everything else, however far away that is. Seen
  from over it, it is where it is: in front of the ground and of
  whatever stands under it. A layer with depth is where it is from
  under it too: what stands up through its base is behind the base
  there and is seen through the cloud between.
  A camera with no perspective does not draw it.
- Of two of them the higher is drawn first, so that a low layer hides a
  high one, whichever the scene made first.
- Its colour is the image's own bytes times the light of the time of
  day: white in daylight, warm while the sun is near the horizon, dim and
  blue at night. It takes no light from the scene's lights and casts and
  receives no shadow.
- It is as solid as the image's alpha times `opacity`, and thins to
  nothing between 9 and 1 degrees above the horizon. A mesh that carries
  `horizon` thins instead to that: with `f` the share of the image left
  (1 at 9 degrees, 0 at 1), it is as solid as `alpha × f + horizon[3] ×
  (1 − f)`, times `opacity`, and its colour is the image's and the
  horizon's weighted by those two terms.
- Under a sky that is worked out (`world environment nishita`), cloud
  is seen through the air between: at a distance `d` along the line of
  sight its colour is `exp(−d / range)` its own and the rest the sky's
  at the horizon. For a layer with depth `range` is `60000 / (1.5 +
  dust)` scene units (24,000 at the dust a sky has unless told); for a
  sheet without depth, which is high cloud seen through thinner air, 1.6
  times that. So the far edge of a field of cloud pales into the
  horizon, and sooner in dusty air. That is from the ground. Haze thins
  with height, by e for every 2000 units, and `d` is counted by how
  thin the air is between the eye and the cloud against the air between
  the ground and it: cloud seen from over it is clear to several times
  as far.
- A line of sight is walked through a layer with depth for seven times
  that depth, or up to forty times where the layer's top rolls (`roll`),
  since a level line passes over the hollows of a rolling top. Looked at
  from high over such a layer and almost level, the walk goes on for as
  far as the line takes to sink through the top's relief, however far
  that is: stopped sooner, one line would meet a crest and the next
  none, and the far edge of a fog would be a ragged strip with the sky
  showing through it.
- The glare round a low sun is in the air in front of far cloud as it
  is in front of the sky. A layer with depth that is looked down on has
  the glare the sky draws in that direction laid over it, by as much as
  the layer is lost in the air, the haze and the mist between (`1 −
  exp(−(haze + mist + d / range))`), and fading as the sky's does through
  the degree under the horizon. So the sun's glow goes down into the far
  reaches of a fog by degrees and does not end on a level line where the
  fog begins, as it would on a sea. The sun's disc is not drawn over
  cloud.
- The direction to a pixel of a layer is worked out where the layer
  covers that pixel, not at the pixel's middle (centroid interpolation).
  A layer looked down on ends at the horizon, and a pixel the horizon
  runs through is only part layer. Where that pixel's middle is above
  the horizon, the layer's plane continued there is behind the eye, and
  a direction worked out at the middle comes out turned round: that part
  of the pixel would be drawn as the far cloud of the opposite side of
  the sky, which under a setting sun is one dark row across the picture
  that comes and goes as the camera tilts.

A renderer that does not know `sky` draws the mesh as any other that
carries an image. The Blender exporter sends such a mesh with each
corner brought along its line of sight to nine tenths of the camera's
far distance, which leaves it where it was in the picture, and Cycles
draws it as light seen by the camera only. With no camera it is left
out. Cloud does not dim the sun: a scene under an overcast sets its sun
and sky to suit.

#### Skies

A sky by name is a scene file that sets the weather: `world` lines for
the sun, the light of the sky and the haze, then a `clouds` node and
an object for each layer of cloud. A scene includes it:

    world origin 37.7749 -122.4194 10
    world datetime 2026-06-18T16:30:00-07:00
    include skies/broken.c3d

`@constructive-3d/patterns` has fourteen, as data (`skyKinds`): `clear`,
`fair`, `hazy`, `mackerel`, `broken`, `overcast`, `fog`, `marine`, `mist`,
`damp`, `storm`, `rain`, `rainfall` and `clearing`. Each is
pictured, with its file, in [the catalogue](patterns/README.md#skies).
The time of day is not part of a sky: it is the scene's `world datetime`.

A sky is `{ about, sun, light, haze, clouds }`: `sun` and `light` (1
each) are written as `world sun intensity` and `world sky intensity`;
`haze`, `{ density, height, color }`, as the three `world haze` lines,
with density 0 where there is none; and each of `clouds`, a kind and any
of `clouds`' settings, as a node `/geo/sky-NAME` on an object
`/obj/sky-NAME` (`-1`, `-2`, lowest first, where there are several).
Every file also writes `world sky on`, `world sky lighting on` and
`world sun on`, so a sky is the whole weather whatever came before it.
`skyScene(name, sky)` gives the text.

No file need be there. `withSkies(read)` wraps the function a host reads
a scene's files with: a file the host does not have whose path ends in
`skies/NAME.c3d`, for a sky of that name, is that sky's text. A file
that is there comes first, so a scene may keep and change its own copy.
The `constructive-3d` and `constructive-3d-blender` commands read through it. Since `world`
settings are last-one-wins, lines after the include change a sky.

#### Water

`water`, also from `@constructive-3d/patterns`, is a surface of water. Every
kind is pictured in [the catalogue](patterns/README.md#water).

    add /geo/bay water
    set kind harbour
    set width 200
    set depth 120
    add geo
    name bay
    connect /geo/bay/geometry /obj/bay/geometry

| Setting | Meaning |
| --- | --- |
| `kind` (`lake`) | `pond`, `pool`, `lake`, `river`, `harbour`, `sea`, or one a host has added. |
| `definition` | Water written in the scene, as below, used instead of `kind`. |
| `width` (40), `depth` (40), `level` (0) | A rectangle of water about the origin, with its surface at `level`. |
| `calm` (1) | Multiplies the height of every wave, from 0 (level) to 10. |
| `wind` (0) | Degrees added to the bearing of every wave and of the flow. |
| `windSpeed` (0) | From 0 to 40, metres a second. Above 0 the kind's `waves`, `chop` and `foam` are set aside for those of the sea that wind raises, running toward the bearing of the kind's flow (90 where it has none): six trains whose amplitudes are the square roots of twice the energy of six bands of the Pierson–Moskowitz spectrum (peak at 0.877 g / U), each of the length deep water gives its frequency; `chop` is (0.003 + 0.00512 U) / 0.054, from 0.05 to 1; `foam` is the square root of 3.84e-6 U^3.41 / 0.04, at most 1, and none under 3.5. |
| `fetch` (0) | Metres of water the wind has crossed, for `windSpeed`. Above 0, and where it gives a higher peak than open sea would, the spectrum is JONSWAP's: peak at 22 (g / U) (g F / U²)^−0.33, raised 3.3 times, with 0.076 (g F / U²)^−0.22 for 0.0081. |
| `shore` (`none`) | `north`, `south`, `east` or `west`: that edge of the water is a beach, and the waves come in to it over a bed that rises evenly to it. Any other word is an `invalid-water` error. |
| `slope` (0.03) | How steeply the bed rises to the shore, from 0.002 to 1. |
| `rain` (0) | How hard it is raining on the water, from 0 to 1. Above 0 the mesh carries `rain`, and a renderer may draw the rings of the drops. |
| `mirror` (`sky`) | `sky` or `scene`: what the water mirrors. Any other word is an `invalid-water` error. |
| `cuts` (64) | The surface is cut into this many squares along its longer side, from 1 to 256, and in proportion along the other. |
| `seed` (0), `resolution` (256), `params`, `colors` | As for `surfacePattern`, for the water's surface. A kind's colours are `deep` and `shallow`. |

A definition is an object: `surface`, required, a pattern (its colour is
the water's, its `height` its ripples, and its `roughness` how sharply
the water mirrors); `waves`, a list of `{ "length", "height", "toward" }`
with optional `steep` (0.7) and `speed` (1); `flow`,
`{ "speed", "toward" }`; `bed`, the colour of its bed at a shore
(`#c9b383`); and `about`. Lengths and heights are in scene
units, and a bearing is a compass bearing in degrees: north is −z and
east is +x.

The surface is the sum of its waves (Gerstner waves). For a corner at
rest at (x, z), a wave of length L, height A (above the level; the
trough is as far below) and bearing unit vector d moves it, at the
node's `time` input t (0 with nothing connected):

    k = 2π / L        c = sqrt(9.81 / k) × speed        φ = k × (d · (x, z) − c × t)
    up by A × sin φ,  along d by q × A × cos φ,  q = min(steep, 1 / (k × A × N))

where N is the number of waves, so that the surface never folds over.
Its normal is `(−Σ dx k A cos φ, 1 − Σ q k A sin φ, −Σ dz k A cos φ)`,
normalized. The corners on the edge of the rectangle are not moved, so
that the water meets its banks.

Its outputs are `image`, `normal` and `geometry`: a mesh with those
normals, `uvs` that lay one tile of the surface pattern to its size in
scene units, slid `flow.speed × t` toward the flow's bearing, the
pattern's `image` and `normalImage`, and two members of its own:
`water: true`, and `roughness`, the pattern's roughness as one number
(0.08 where it has none). A renderer uses a mesh's `roughness` in place
of the object's own when it draws the mesh's image; the Blender exporter
sends it the same way. The viewer mirrors the sky in the water; Cycles
mirrors the scene. The water is opaque, and does not know the ground
under it.

With a `shore`, the still waterline lies `swash` in from that edge, where
`swash` is sqrt(H × L), from 0.3 to three tenths of the water's reach,
for H twice the root of the sum of the squares of the waves' heights and
L the length of the highest. The depth d at a corner is `slope` times its
distance out from the waterline. Each wave keeps its period; its wave
number there is k = k0 / sqrt(tanh(k0 d)) (d never taken as less than
0.03), of which the part along the shore stays what it was in deep water
(never more than 0.995 of k), and its phase is the sum of the other part
from the far edge in. Its height is multiplied by
sqrt(c0 / (2 cg)) (from 0.5 to 2.5), cg = (c / 2)(1 + 2kd / sinh 2kd), and by
the square root of how much less it bears along the shore than it did; a
wave that runs out from the shore is multiplied by tanh(k0 d) instead.
Where twice the root of the sum of the squares of the heights is more than
0.78 d, every height is multiplied by what brings it to that, and one
less that is how much has `broken`. `steep` is 0.5 (1 − tanh(k0 d)) more.
Up the beach from the waterline the surface is level. The mesh then also
carries `shore`, two numbers for each corner (d, less than 0 up the beach,
and `broken`), `beach` (`slope`, `swash`, the period of the highest wave,
and the way the shore lies in x and z) and `bed`, a colour in linear red,
green and blue. A renderer draws the bed through shallow water, foam where
waves have broken, a swash that runs up the beach and back once a period,
and wet sand where it has been; it draws nothing up the beach beyond that.
The ground of the beach is the scene's: it should lie just under the
water's `level`, and stop near the waterline or lie deeper than the
troughs under the water.

With `mirror` `scene` the mesh carries `mirror: "scene"`. A renderer that
draws by rasterizing then draws the scene a second time each frame, from
the camera's place turned over in the water's level, without the water,
the sky, or anything under that level, and the water shows that picture
where it would mirror it were it flat, moved by its slopes: up and down
by twice a slope's lean toward the eye, across by that times the sine of
the angle the water is looked down on at. Where the picture is empty the
water mirrors the sky as it does with `sky`. A renderer that traces rays
mirrors the scene whatever this says.

#### Realism

Every asset node takes `realism` (`plain`, the default, or `fine`). At `fine`
each geometry the node gives carries `detail: "fine"`, on every part of it:
the parts of a merge, what is repeated, each level of detail. A part can also
say what it is made of with `surface`: `glass` (the windows of a building),
`clear` (the glass of a vehicle: seen through, a tint that mirrors more
the more it is seen aslant, casting no shadow), `paint` (vehicles), `grass` (a lawn, whatever colour it has
dried to: `surfacePattern` says so of its kind `grass`), `plant` (`plant`,
`stand` and `hedge`: wood among its own leaves, lit by a lamp as they
are, and leaves less green in the light than their own colour) or `soft` (people: left as they are). An output named `glass` says so at either level of realism,
and a node that has one and is not a vehicle takes `lights`, a number from
0 to 1 (left out, or −1, the renderer's own, 0.62): how many of its windows
are lit in the evening, carried on each mesh of its glass as `lights`.
A renderer may draw `glass` as windows. Plain, a pane that is dark by day
and after dark, where its window is lit, the colour of a lamp. Fine, with a
room behind it: the line of sight followed through the glass to the wall,
floor or ceiling of a box behind the window, lit by a lamp and by day by the
sky through the window, with curtains or a blind behind the glass (by the
room: nothing at one in four, curtains tied back at few, pushed to each
side and hanging straight, or drawn, a blind part way down, or nets). Panes in
one plane with less than 0.22 between them are one window and have one
room. A window is lit when it is dark enough out for that window (rooms
differ, from a sun 6 degrees up to one 6 degrees down) and the hour is not
too late for it: all of an evening's lights until ten by the scene's clock,
three in ten by half past midnight, one in ten from two to five. The
built-in renderer lights rooms by household too: the rooms of a couple of
strides of street go together on every floor, and one such in six is
wholly dark, a quarter have a room or two lit and a few have every light
on; one lit room in five has only a small lamp. It draws a lit room at
six tenths of its light (`ROOM_DRAWN`): a lit wall is some thirty times
as bright as the sidewalk under a street lamp, and drawn in full every
lit window is a card of one cream with nothing to make out in it. Drawn
curtains pass 0.15 of the room's light (`CURTAIN_PASSES`; a blind a
third, nets most of it), so a window with its curtains parted is two
tones. Cloth, and a room too far off to make out, are brighter toward
the room's lamp, by up to twice (`WINDOW_TOWARD`). The white of a tube
or of a shop's white lamps is a pale white with no blue in it, at three
quarters of a bulb's strength (`WHITE_LAMP`): only a screen is bluer
than daylight. A
renderer may draw such a part with the detail of a real surface: weathering,
grain, a road's stones, cracks and wear, the wet of `world wet`, leaves that
move and let light through (a leaf turned from the sun or the sky is lit by what falls on its far side, yellower for the passage, and one in another's shadow is not), grass that is thick in one place and dry in another with tufts a low sun picks out, glass that mirrors, paint under a clear coat. A mesh of `paint` may carry `finishes`, a number for each of its
corners saying what that corner is made of where it is not paint: 1 plated metal (drawn as a mirror of no colour), 2 the lens of a lamp, 3 a coloured
lens, 4 rubber (no clear coat). Vehicles write it for their chrome, lamps and tyres; a renderer that does not know it draws the colours as they are.
Fine window glass mirrors the street it looks on and not only the sky: the scene is drawn once more, all round, from where the eye is, without its sky or any layer of cloud that has depth (`leftOutOfStreet`), into a cube, and each pane looks there for what it mirrors, as strongly as glass mirrors at the angle it is seen at; where the cube is empty the pane mirrors the sky as before. So the faces of a bay show different pieces of the street, and what they show slides over the curtains as the eye moves. The cube is drawn again when the eye has moved or a quarter of a second has gone by.
A lamp is a point to the renderer, with all its light in it, and its glint in a smooth face would be a spark of thousands that blooms larger than the lantern and comes and goes whole as the eye or the face moves. Glass gives back of a lamp no more than a lantern's own image (`GLASS_GLINT`), and paint and plate no more than a glint a few times the lit road (`LAMP_GLINT`). A dry road gives back a sheen (`ROAD_GLINT`, `lampGlintPressed`): a headlamp stands knee high and lights the road at a glancing angle, and a smooth surface lit so throws nearly all of it on toward whoever is coming, a patch of white before every car. Asphalt is rough at every scale and scatters it, so the lamps' glint on what is road and dry grows ever more slowly (a glint a hundred times `ROAD_GLINT` is given back as under five times it), in the lamp's colour, brighter toward the car and with no edge. A wet road is left as it was: its water is smooth, and what it gives back is drawn as an image of the street. Of a dipped beam, though, a wet road gives back only the same sheen, and so does whatever else lies flat under it, the paint of a crossing or a sidewalk (`dippedGlintPressed`, each beam's own glint pressed as that beam is counted): the headlamp is in the image a wet road mirrors, and its beam on the water would be the same lamp given back a second time, a blaze on the road larger than the lamp. It is the lamps' glint that is cut, as the last of them is counted, whenever one is lit: at dusk, when lamps are on under a sky not yet dark, as at midnight. The sun's glint is left as it is.
Glass that is itself lit (a lantern's globe, a signal's lens, a car's lamp) is seen by its own light. Its lamp is a point a hand's breadth inside it, which would light whatever of the glass is turned to it hundreds of times brighter than the glass glows: nothing of a whole globe is, but at its rim a pixel is part glass and part sky, and what is worked out there may be. Such a pixel blooms into a ring of glare round the globe, and one renderer finds them where the next finds none. So the lamps neither glint in lit glass (`LENS_GLINT`) nor light it (`LENS_LIT`) brighter than a part of its own glow.
A picture is the same picture whether it is drawn in software or on a graphics card. Clouds, patches of ground fog, the grain of the ground and the lit and unlit leaves of a crown are made of noise, and noise of one number for each square of a grid; that number is worked out from the square's whole coordinates in whole numbers (`gridNumberShader`, and `gridNumber` for the same number outside a shader), which come out the same everywhere. The sine of a large number, the usual way, does not: its last digits are left to whoever made the graphics card, and a scene's clouds then stood in one place in software and in another on a card, so that a street was under a cloud's shadow in one picture and in the sun in the next.
The two sashes of a window, a sash's thickness apart, are one window looking into one room, and what hangs at a window goes by the room behind it: the three faces of a bay have the same.
Any other fine mesh may carry `finishes` too: 5 the oil paint of joinery (smoother than a wall, so a door or a cornice takes a soft light from
the sky), 6 bare sheet metal, 7 masonry (no sheen, whatever the material says). Buildings write it for each of their pieces.
The ground of a street says what it is in the same way: 12 asphalt, 13 concrete, 14 road paint. Each is drawn from
where it is in the world and from what the mesh says of itself, and nothing is a picture. A mesh of such ground
carries `pavement`, each material's settings by name (the numbers of an `asphalt`, a `concrete` or a `roadPaint`
node; what is not said is as the first kind of each has it), and `lays`, six numbers a corner: where the corner is
on its road (how far along it, how far left of its middle) or in its slab (along it and across it from one
corner), how many years that ground has lain (0: as the material says), a seed of its own, and then for a road
how far it is from the nearer curb and 1, for a slab how long and how wide the slab is. A mesh with `pavement` is
drawn with `detail fine`.
A run of paving may be given as one face, its corners placed along and across the whole run: where a place is
beyond the slab's length or width, a renderer cuts the run into slabs of that size, each with a seed of its own.
Flat concrete with no slab said is drawn in slabs 1.5 m square as the ground lies. A mesh set in another
(`Mesh.place`, `Mesh.add`) keeps its `finishes` and `lays`, and the whole has the `pavement` of its parts, of each
material the first brought.
A `street`, a `junction` and a `streetGrid` take `asphalt`, `concrete` and `paint`: a kind of each material by
name, or wired under that name the `pavement` of an `asphalt`, a `concrete` or a `roadPaint` node; they hand them
to the road, sidewalks and curbs they lay, and a junction lays its own middle with them. A `city` takes the same
as `roadAsphalt`, `walkConcrete` and `roadPaint` (`asphalt` and `paint` are a colour and its houses' paint there),
and every face of its streets says where on its street it lies: a road's corners how far along and how far from
the middle and the curb, a sidewalk's how far along and how far behind the curb, in slabs 1.5 m long.
Asphalt and concrete are each drawn from one height field, and colour, facing, roughness and shadow all follow
from it. For asphalt: crushed stone of three sizes, as scattered lumps that overlap or stand clear (not the cells
of a diagram, which read as a mosaic), sunk in binder that lies at the level the share of bare stone asks. For
concrete: cement paste with the furrows of the broom, sand, air holes, and the stone of the mix where the paste
has worn off it. The facing is the slope of the height by finite differences; a place low in the field is darker;
a second height a little way toward the sun says whether the place is in shadow. Above that scale lie the layers
that have a size and a seed of their own, so that no two fall in step: how the sun has greyed it and one load
differs from the next (tens of metres), stains, tyre polish and stone come loose (metres), cracks, some sealed
(decimetres). What is finer than a pixel is not drawn: it goes to its average, and to its statistics, grain fixed
to the ground at every size from two stones up, each as strong as one over its size (a pixel that holds n stones
differs from its neighbour as 1/sqrt(n)), so a road does not turn to plastic or shimmer as the camera moves off.
A slab's edge is rounded toward its joint and has the smooth band of the edging tool inside it; a curb is one
piece from its foot, up a face that leans back, round its edge and across its top, and a face that stands is lit
by the ground at its foot as well as by the sky. Numbers come from an integer hash (PCG), which is exact however
far from the middle of the world a place is, and a piece's seed is rounded before it is hashed. Road paint lies
over the asphalt it is on and wears from the tops of its stones first; the fraction of its finish, up to 0.9, is
how far across the stripe a corner is, which gives its edges their chips. Under a lamp it sends a little light
back toward the lamp, as its glass beads do. A city writes these for its streets.
A part that is `paint` or `soft` and brings no normals may be
drawn rounded: joins shallower than 50 degrees shaded as one curve, sharper
edges turned over a small radius. It adds no geometry and should fade out with
distance, so it is a level of detail. An asset may also be built differently
at `fine`: vehicles build what is round with more sides and turn the edges of
their bodies; the trees of `plant` come into full leaf. A renderer that does
not know `detail` draws the part as it is. `realism` with any other word is an `invalid-realism` error. `clouds` and
`water` do not take it.

#### Kinds and definitions

The nodes of the asset packages (streets, vehicles, people, buildings,
plants, patterns) each build a whole thing from a **definition**: data
that says what it is. A package's built-in definitions are its
**kinds**, asked for by name with `kind`. A node with no `kind` set is
its first kind. [Digital assets](assets.md) is the guide to them.

For a vehicle, a person and each thing that stands in a street (the
nodes whose rows above say `definition`, other than `street`), a
kind is numbers, choices, colours and words, and every one of them is a
setting of the node by the same name. A `definition` is a kind written
in the scene, laid over a built-in one:

| In a definition | Meaning |
| --- | --- |
| `from` | The kind it is laid over. Left out: the node's `kind`, or its first kind. |
| `numbers` | An object of numbers of that kind, by name. A name the kind lacks is an error. |
| `choices` | An object of the words the node takes from a few, by name. |
| `colors` | An object of colours, by name, each `"#rrggbb"`. |
| `words` | An object of what is written on it, by name. |

What is used for each setting is, in order: the setting of the node,
the definition's, the kind's. So these three give the same mesh:

    add /geo/a car
    set kind sedan
    set length 5.2
    set top sign
    add /geo/b car
    set definition {"from": "sedan", "numbers": {"length": 5.2}, "choices": {"top": "sign"}}
    add /geo/c car
    set kind sedan
    set definition {"numbers": {"length": 5.2}}
    set top sign

A `definition` that is not an object, a `from` there is no kind of, a
number the kind lacks, or a value of the wrong type is an error under
the node's own code (`invalid-street`, `invalid-vehicle`, `invalid-structure`, `invalid-park`,
`invalid-person`) that names the node and the setting. A number out of
its range, a colour that is not a colour and a choice there is none of
are errors as they are when set on the node.

`road`, `roadLine` and `roadMarking` take no such definition: a
road's kinds are sections of lanes, written with `section`, and a line's
and a marking's are shapes. `street`, `building`, `plant`,
`surfacePattern`, `clouds` and `water` have definitions of their
own shape, each described in its section below.

A host adds kinds of its own by name. For the nodes above they are
definitions by node type and name, each then a `kind` like any other,
with a `definition` in a scene laid over it in turn:
`assets(contexts, { kinds: { 'c3d::car': { patrol: { from: 'sedan' } } } })`,
or `vehicles(contexts, { kinds })`, `people(contexts, { kinds })` and
`streets(contexts, { parts })` for one package. A name a node already
has, a `from` there is no kind of, and a node type that takes none are
errors when the contexts are made. `streets(contexts, { kinds })`,
`buildings(contexts, { kinds })`, `plants(contexts, { kinds })` and
`patterns(contexts, { kinds })` add whole streets, buildings, plants and
patterns the same way.

#### Streets

`@constructive-3d/streets` makes the ground between buildings: a whole street as
one node, and each thing that stands in one as a node of its own. None
is a stored model; each is built from its numbers. `constructive-3d` commands
install the package. Every part and every kind is pictured, with its
numbers, in [the catalogue](streets/README.md).

    add /geo/street street
    set kind main
    set length 90
    add geo
    name street
    connect /geo/street/geometry /obj/street/geometry

A street runs along x, `length` long about the origin, with the middle
of its road at z = 0 and the road's surface at y = 0.

| Setting | Meaning |
| --- | --- |
| `kind` (`residential`) | `residential`, `main`, `avenue`, `bikeway`, `transit`, `cable`, `streetcar`, `alley`, `path`, or one a host has added. |
| `definition` | A street written in the scene, as below, used instead of `kind`. |
| `length` (60) | From 2 to 5000. |
| `trees` (−1) | How far apart its tree pits are. 0: none. −1: as the kind has them. |
| `road`, `walk` | Settings of `road` and `sidewalk`, laid over the kind's own. A `road` that has a `kind` or a `section` takes the place of the kind's lanes and width. |
| `furniture` | A list, used in place of the kind's. |
| `cars` | The share of the spaces along its curbs that have a car in them, from 0 to 1. Left out: as the kind has it. |
| `traffic` | How busy its lanes are, from 0 (empty) to 1. Left out: as the kind has it. |
| `far` (0) | Above 0, the geometry is levels of detail: everything, and from this distance only the ground and its lamps, signals and signs. |
| `seed` (0) | Another shading of the paving, and other cars. |

The sidewalks stand at the edges of the road, however wide its lanes make
it.

A definition is an object: `road`, settings for a `road`; `walk`,
settings for the `sidewalk` on each side (left out: none, and what
stands along the street stands on the ground); `median`, the width of an
island down the middle of a road longer than 20; `grates`, `true` for a
`treeGrate` in every pit; `cars`, `traffic` and `people`, as the
settings of those names; `furniture`; and `about`.

**Cars.** A street's cars have `glass clear` unless it says `glass
tinted`: their windows are meshes of their own, marked `surface:
"clear"` and drawn at the same places within the street's `geometry`,
which a renderer may draw seen through; their seats are drawn, and what
drives has a driver, and one in three a passenger (not what drives
itself, nor trams). The vehicles are nodes of `@constructive-3d/vehicles`, which a street
parks and drives; a setting of one that is wrong is an `invalid-vehicle`
error that names the node and the setting. `car` is a vehicle standing on the ground about the
origin, its front toward +x: a hull lofted from tail to nose, a cabin of
glass, bumpers, a grille, lamps, door seams, mirrors and wheels. Its
kinds are `sedan`, `taxi`, `hatchback`, `suv`, `crossover`, `robotaxi`,
`shuttle`, `convertible`, `lowrider`, `muscle`, `pickup`, `van`,
`cargo-van` and `bus`, which are of flat faces, and `coupe`, `sports`,
`roadster`, `wagon`, `compact`, `microcar`, `minivan`, `offroader`,
`limousine`, `classic`, `police`, `rally`, `box-truck`, `flatbed`,
`tipper`, `tanker`, `fire-engine`, `ambulance`, `school-bus` and
`camper`, which are sculpted: a skin of curved surfaces with normals of
its own. A kind is its numbers, its choices and its colours, and any of
them can be set.

A sculpted car is an assembly. The gaps round its doors, bonnet and boot
are grooves in the skin; its glass stands in from rubber seals; and its
wheels, its lamps and what a truck carries are parts of their own, the
nodes `wheel`, `carLamp` and `cargoBody`. The car says where each goes
and how big it may be, as places: `wheelPlaces` (each with a `radius`
and a `width`), `lampPlaces`, and of a truck `loadPlace` (with the
`length`, `width` and `height` there is room for). Geometry wired to its
input `wheel`, `lamp` or `load` takes the place of its own there: a
wheel is scaled to the radius of its place and turned to face out, a
lamp is scaled to its opening and mirrored on the right, and a load is
set on the frame as it is. `explode` (0 to 1) moves the parts apart.
`wheelSeed` turns each wheel on its axle; neither it nor `wheels` moves
a corner of the body or the seats. `detail` (`low`, `medium`, `high`,
`fine`) says how much is built: at `low` a tyre is smooth and a lamp is
a lens, at `fine` a tyre has its tread blocks. A sculpted car is 14,000
to 26,000 triangles at `low` and 28,000 to 52,000 at `high`; a faceted
one is under 2,400.

`wheel` stands on the ground with its outer face toward +z: a tyre
(`tread`: `road`, `rib`, `block`, `slick`; `whitewall`), a rim, a
`face` (`spokes`, `disc`, `cover`, `wire`) in a `metal` (`alloy`,
`chrome`, `painted`, `black`), a hub with its nuts, and a `brake`
(`disc`, `drilled`, `drum`, `none`). Its tyre and rim are profiles
turned about the axle (a lathe); its spokes are strips swept along
paths that are repeated round the hub. The path of one spoke is a
bracketed rule, as plants are drawn: `F` goes on, `+` and `-` turn,
`[` and `]` branch and return, and `rule` rewrites every `F`
`branching` times; the paths are logarithmic spirals from hub to rim,
bent by `twist`. Its kinds are `five-spoke`, `split-spoke`, `mesh`,
`turbine`, `steel`, `hubcap`, `whitewall`, `wire`, `off-road`, `truck`
and `dual` (two tyres on one hub).

`carLamp` stands with its face toward +x: a housing, a reflector, a
bulb or a lens, and a clear cover (its `glass` output), so that it
reads as a lamp when it is off. Its kinds are `round`, `rectangular`,
`projector`, `led`, `tail`, `tail-round` and `indicator`.

`cargoBody` stands on the ground about its middle, its front toward +x,
and knows only its own `length`, `width`, `height` and `over` (how far
it reaches over the cab). Its kinds are `box`, `flatbed`, `tipper`,
`tank`, `utility`, `fire` and `camper`. A truck is a cab and a chassis
(rails, axles on leaf springs, a drive shaft, a fuel tank and a battery
box, steps, guards and flaps over twin rear wheels, a bar across the
back and its lamps), and the same chassis carries any of them.

A bus (`body coach`) is a family of its own: upright walls from skirt
to roof behind a narrower bonnet, a roof turned over by `dome`, a bay
of windows for every row of seats, a door of two leaves, and with
`livery rails` rub rails along its sides. `bays` more than 0 makes it
as long as its bays; `school-bus` has its warning lamps, its mirrors
and its arm with a sign.

A sculpted body is shaped by more than its sizes: `screenRake` and
`backRake` lean its glass (degrees from upright; 0 leaves the cabin's
shares as they are), `wedge` slopes the line under the glass, `shoulder`
rounds or sharpens the turn from its sides to its top, `bow` raises the
middle of its bonnet and boot, `track` sets its wheels apart and
`frontOverhang` puts its front axle behind its nose. What is fitted to
the body is placed from the surface these make. Each wheel arch is
lined, so nothing is seen through it.

`lights on`, `brake on` and `signal` (`left`, `right`, `both`) light a
car. `headlights`, `tailLights`, `brakeLights` and `indicators` are the
lit faces of its lamps, as meshes for a scene to draw with `emission`;
`beams` is its lights as places for one `light`, each saying its own
kind, aim, cone, strength and reach. A car of flat faces has its
headlamps and tail lamps so too (its tail lamps are its brake lamps
while it brakes), with a beam for the lamps of each side; it has no
lamps that signal. A tail lamp shines back and level (`TAIL_CONE`,
`TAIL_GLOW`, `BRAKE_GLOW`): a dry road has a faint red a pace or two
behind the car, a soft red wash of some paces while it brakes (its
lamps are then twelve times as strong), and none under its bumper.

`roll`, `steer` and `ride` are inputs as well as settings, so an
expression may drive them: a car that drives is its object moved, with
`roll` the way it has gone divided by its wheel's radius and `steer`
its wheelbase times the rate its heading turns, divided by its speed.
A `wheel` takes `roll` the same way, and `explode` stands its pieces
apart along its axle.

- Numbers: `length`, `width`, `height`, `wheelbase`, `wheel`, `tyre`,
  `clearance`; the heights `hood`, `belt` and `deck`; where the cabin
  stands, each a share of the length from the back bumper, `cabinBack`,
  `roofBack`, `roofFront`, `cabinFront`; how it narrows, `nose`, `tail`
  and `roof`; `ride`, `steer`, `scoop`, `rearWheel`, `rim`,
  `noseLength`, `bed` and `board`; of a sculpted body `crown`, `fall`,
  `drop`, `corner`, `flare` and `dome`; `spare`; `wheelSeed` and
  `explode`; of a truck `axles` and `loadHeight`; and of a bus `bays`.
- Choices: `body` (`car`; `open`: no roof, two seats and a wheel in a
  tub; `fastback`: a roof that falls to the tail; `cargo`: a tall van in
  one hull; `coach`: a bus), `windows` (`full`, `coupe`, `panel`, `row`, `one`, `three`),
  `wheels` (`steel`, `wire`, `mag`, `whitewall`, `turbine`, and of a
  sculpted car `split-spoke`, `mesh`, `hubcap`, `off-road`, `truck`),
  `livery` (`none`, `stripes`, `pinstripe`, `two-tone`, `checker`,
  `band`, `doors`, `rails`), `top` (`none`, `sign`, `rack`, `vinyl`, `lightbar`),
  `spoiler` (`none`, `ducktail`, `wing`), `sensors` (`none`, `dome`,
  `pods`, `bar`: what a car that drives itself sees with), `glass`,
  `shape` (`faceted`, `sculpted`), and of a sculpted car `lamps`
  (`block`, `slim`, `round`), `grille` (`bars`, `mesh`, `none`),
  `bumper` (`body`, `chrome`, `guard`) and `load` (`none`, `box`,
  `flatbed`, `tipper`, `tank`, `ladder`, `camper`, `utility`: what a
  truck carries on a frame behind its cab) and `detail`.
- Colours: `color` (its paint; the sills are a shade of it),
  `bandColor` (what is painted on it), `trimColor`, `chromeColor`,
  `glassColor` (tinted glass), `clearColor` (clear glass), `tyreColor`,
  `hubColor`, `whitewallColor`, `lightColor`, `tailColor`, `signalColor`, `plateColor`, `interiorColor`,
  `seatColor`, `signColor`, `shadowColor`, `vinylColor`, `sensorColor`,
  `lensColor`, `boardColor` and `beaconColor`.

With `glass tinted` the windows are part of `geometry` and a closed car
is drawn without its seats. With `glass clear` the seats are drawn and
the windows are the `glass` output, a mesh of their own in
`clearColor`: connect it to an object that is partly solid
(`diffuse 1 1 1 0.25`) to see through them.

`people` (0 to 4; 0) seats that many people in a car, the driver first
with hands on the wheel (a car with `sensors` has no driver: all are
passengers). An open car, a van, a cargo van and a car with a `bed`
seat 2; more than there are seats for fills the seats. `seed` (0) says
who they are. Each is a `person` of `@constructive-3d/people` in the pose
`sit`, made a little shorter where the roof is low, and part of
`geometry`. They are made only where they show: in an open car, or
with `glass clear`.

`motorcycle` is a motorcycle on its two wheels, its front toward
+x: a `cruiser`, a `chopper` or a `standard`. Its numbers are
`wheelbase`, `wheel`, `tyre`, `rake`, `seat`, `bars` and `steer`; its
choices `wheels` and `livery` (`pinstripe`, `none`).

A street stands cars in the spaces of its parking lanes that lie
parallel to the curb, each facing the way of its side of the road, and
drives them in its lanes of traffic, each going the way of its lane; a
bus lane has buses, and now and then a space has a motorcycle. No car stands on a crossing or past a stop line. A
few different cars are made, each in a paint of its own, and each is
drawn at every place one of it stands, so a street full of cars costs
little more than a street with one of each. In a junction or a grid
every stretch of street has cars of its own.

**People.** A street has people on its sidewalks: `people`, from
0, none, to 1, crowded, or as its kind has them. A street with no
sidewalk and no cars, a path or a quiet alley, has them on the road
itself. Each is a `person`
from `@constructive-3d/people`, standing on the sidewalk clear of its curb; those
who walk face one way or the other along the street, and those who
stand face any way. Sixteen different people are made at most, and each
is drawn at every place one of it stands. In a junction or a grid every
stretch of street has people of its own, and `people` there sets them
for all its streets (−1: as the kinds have them). From beyond `far`
they are not drawn.

**Through time.** `time` (0) on a street, a junction or a grid is how
many seconds have gone by. It is an input as well as a setting, so
`expr /geo/street/time "$T"` runs it with the scene. By `time` each
person who walks has gone on at the pace of the pose (`walk` 1.4 a
second, `stroll` 1.1, `swagger` 1.2, `jog` 3, `carry-board` 1.3), in
the step of the walk that distance brings (see
[People](#people): `travel`), and each car in a lane has driven on (a
car 9 a second, a bus 7, a tram 6). Each goes along its own stretch of
street and comes in again at the other end. Those who stand, and cars
at the curb, stay. The ground and what stands along it are built once
and kept: at each frame only the people who walk are made again, one of
each different person, and placed with the cars. With `time` 0 a street
is exactly as it is without it.

**Rails.** A lane of traffic of the kind `tracks` has two rails set in a
strip of concrete; `cable` has them closer, with the slot of a cable
between them and a hatch over it now and then. `tram` is a car that
runs on them, its front toward +x: a `cablecar` (open at the front, with
benches that face the street and a board to stand on; `open` is the
share of its length that is so), a `streetcar` and a `tram`. Its numbers
are `length`, `width`, `height`, `floor`, `open`, `windows`,
`clerestory`, `pole` and `taper`; `text` is where it is going, written
on its front. With `traffic`, a street runs cable cars in its `cable`
lanes and streetcars in its `tracks` lanes, and no other traffic in
them. In a junction the rails of each way in run on to the middle, to
meet those of the way in opposite.

**Signs and lettering.** `streetSign` writes `text` on its plate in
strokes: capital letters, figures and hyphens, a `/` starting a new
line, made narrower where a line is too long for the plate. Its kinds
are `stop`, `yield`, `round`, `panel`, `name` (two blades, `text` and
`cross`, each read from both sides), `speed` (the last line, the number,
large), `oneway` (an arrow toward +x), `warning` and `bus`; each comes
with words of its own, and `text ""` leaves it blank. `textColor` is the
colour of the letters.

**At the roadside.** `busShelter` is a bus shelter (`glass`, `canopy`,
`classic`), its back wall on z = 0 and open toward +z. `utilityPole` is a
utility pole (`wood`, `double`, `service`): cross arms with their wires,
lower cables, a transformer or a street light as its numbers say. Its
wires run along x and reach half a `span` each way (`ahead` and `back`
where one way is another length), hanging lowest at the far end by
`sag`, so that two poles a span apart are joined; with a light it gives
`lantern` and `points` as a lamp does. `trafficCone` is a `cone`, a `tall`
one, a `drum` or a `post`; `barrier` a `sawhorse`, a `jersey`
barrier of concrete, one of plastic filled with `water`, a crowd `rail`
or a panel of site `fence`, its length along x; `newsbox` a
newspaper `box`, a `rack` of them or a `cabinet`, with `text` on each.

Each thing in `furniture` is an object:

| Member | Meaning |
| --- | --- |
| `type` | A part's node type, such as `"c3d::bench"`. Required. |
| `props` | The part's settings, as the node takes them. |
| `every` | How far apart they stand, from 0.5. Required. |
| `start` (0) | How far along the first one is. |
| `sides` (`both`) | `both`, `left` (z below 0), `right`, `alternate` (one side, then the other), or `middle` (on the line z = 0). |
| `back` (0.6) | How far behind the face of the curb. |
| `face` (`road`) | Which way its +z is turned: to the `road`, to the `walk`, `along` the street, or to the `traffic` that drives on its side (so a sign is read by those it is for). |
| `from` (`start`) | `end` measures `start` from the other end of its side: the end that traffic on that side leaves by, where a stop sign stands. |

The first on the right stands at x = `start` − `length` / 2 and the rest
follow toward +x; the left side is the right side turned half way round
about the origin. One that would stand in a tree pit is moved along to
clear it.

A part that is joined to the next of its kind (`utilityPole`, by its wires)
is stood another way: evenly from one end of the street to the other, as
near `every` apart as divides its length, half a span in from each end,
and each is told the span. Its wires so run the whole street and stop at
its ends. On a way in to a junction the first stands at the corner
instead, and its span toward the junction reaches the middle, to meet
the one from the street opposite; `left` and `right` are then the same
side of the road on both, so that one line of poles crosses every
junction of a grid.

The outputs:

| Output | What it is |
| --- | --- |
| `geometry` | A merge of the ground (one mesh: road, sidewalks, island) and, for each thing in `furniture` and for the grates, an `instances` geometry: the part's mesh once, and a matrix for each place. |
| `lanterns` | The same for the `lantern` of every part that gives one, at the same places. An object given it with an `emission` is the street's lights lit: its lamps in the emission's colour, and each signal in the colour of its lens. |
| `trees` | Points: one for each tree pit, on the soil. |
| `lamps` | Points: where each light of each lamp and signal is, each with the `color` of its lantern; a signal's also has an `intensity`, since it is fainter than a lamp. Connected to the `points` of a point light, they are a light at every lamp. |
| `fittings` | Points: what light each lamp is, where it stands. Each place says its whole light (`kind`, `aim`, `cone`, `penumbra`, `intensity`, `range`, `shadow`, and `dusk`), so one `light` object joined to it lights the street: a pool and a spill at every lantern, which come on at dusk. Each is carried by the matrix its lamp is drawn with, so a light cannot come apart from its lamp. |
| `headlights`, `tailLights`, `brakeLights` | With `lights dusk` or `lights on`: the lit faces of the lamps of every car and bus that drives, where each is at `time`, for objects with an `emission`. They are not part of `geometry` then. A car's tail lamps are in `brakeLights` while it brakes (at a signal: as it slows for a red light, while it waits, until it moves off) and in `tailLights` otherwise. With `dusk` the headlamps and tail lamps glow from dusk to dawn, all of a car's together; brake lamps glow at any hour. |
| `beams` | Points: the light they throw, for one `light`: ahead of each car one dipped beam for its pair of headlamps, which casts shadows, and behind one that brakes a little red on the road (`BRAKE_ON_ROAD` of what its two lamps give). With `dusk` they are lit from dusk. `lights off`, which is how a street is unless it says, gives none of these and leaves every lamp a face of its car. |
| `signals` | Points: what light each signal is, where it stands, in the same way: at every lit lens a light of the lens's colour, thrown the way it faces, lit all day. It is a second thing to join a `light` to, because only so many of one light's places are lights at once, and a crossing's signals would take them from its lamps. A lit lens is a tenth as strong as a lamp's pool, thrown ahead in a cone of 40 degrees: it lies in a wet road before it and touches what stands close in front, and is not what a street is seen by. |

The parts are the nodes in the table above. Each stands at the origin
with y = 0 as the ground it stands on. One with kinds takes `kind` and
the numbers its kinds are written in; a number left unset is the
kind's. The kinds and numbers of all of them are data, `streetParts`,
which the catalogue lists.

`streetLamp` gives its post as `geometry`, the part that is lit as
`lantern`, and `points`, one where each light is. Its numbers are
`height`, `arm`, `arms` (1 to 4 lanterns or arms round the post) and
`base`. `trafficSignal` does the same; `lit` chooses which light is on
(`red`, `amber`, `green`, `none`), and only that one is in `lantern`.
With a `cycle` (seconds, 24 or more) a signal goes round by its `time`
instead: half the round is its street's, green, then amber for 4
seconds, then red, with every way red for the last 2 seconds before
the street across has its green. `phase` says which street of its
crossing it stands on: 0 has green first and 1 is the street across, so
two signals that face each other say the same (`signalAt`,
`SIGNAL_AMBER`, `SIGNAL_CLEAR`, `SIGNAL_ROUND`). An expression drives
it: `expr /geo/signal/time "$T"`.

A `city` lays its own sidewalks, and opens each round its street trees: a tree stands in a well of soil a
little below the paving, between the curb and the walking way, and the scored lines of the paving stop at the
well. `treePlaces`, a list of `[how far along the road, 1 or -1 for its side]`, stands the trees where a scene
says in place of one every `trees`; a tree that is moved takes its well with it and nothing else changes. A
lamp is never in a well.

`sidewalk` has its curb's face at z = 0 and its paving toward +z.
`strip` is the width of a planted strip behind the curb, `pits` how far
apart tree pits are, and `drives` a list of places along x where a
driveway crosses: there the curb drops and the paving ramps. It gives
`trees`, a point for each pit or, with a strip, along the strip.

`paving` names how it is paved: `slabs`, `scored`, `plain`, `tinted`,
`brick`, `herringbone`, `basket`, `flags`, `setts` or `checker`. A
paving is data (`pavingKinds`): how its pieces are laid, the size of
one, the joint between them, how far their shade varies, and colours of
its own. Every piece is two triangles with a colour, so nothing is
textured. `slab` above 0 is the length of a piece, in place of the
paving's own, and `joint` from 0 the width of a joint. A walk has at
most 8,000 pieces: on a longer one they are made larger. `zones` is a
list of lengths of curb that are painted, each `[from, to, paint]`.
`curb` takes `paint` for the whole of it: `none`, `red`, `yellow`,
`white`, `green` or `blue`.

**Roads.** `road` is asphalt along x from curb to curb about z = 0,
with its paint, and it is a `kind` or a `section`. A section is a list
of lanes from the left curb (z below 0) to the right. Each lane is a
string of words: what it is, then in any order its width, its direction
and its kind.

    add /geo/road road
    set section ["parking", "bike green", "buffer posts", "drive", "yellow solid-dashed", "drive", "bike", "parking angle 5"]

| Lane | As wide as | Kinds (the first unless told) |
| --- | ---: | --- |
| `drive` | 3.3 | `plain`; `straight`, `left`, `right`, `left-straight`, `straight-right`: an arrow where the lane ends; `sharrow`; `tracks`: rails for a streetcar; `cable`: rails with the slot of a cable between them |
| `parking` | 2.4 | `parallel` (a tick at each space, every `stall`), `angle`, `unmarked` |
| `bike` | 1.6 | `painted`, `green` (painted all over) |
| `bus` | 3.5 | `red` (painted all over), `painted` |
| `turn` | 3.3 | A middle lane for turning left out of either direction. |
| `buffer` | 0.9 | `hatched`, `posts`, `curb` (a low island), `planted` |
| `median` | 2 | `planted`, `paved`, `painted` |
| `shoulder` | 1.5 | |

A direction is `forward` (along +x), `back` or `both`. A lane with none
goes the way of its side of the road: with `traffic` `right`, lanes at
z above 0 go forward; with `ways` `one`, every lane does. A lane can
also be an object: `type`, `kind`, `way`, `width`.

The line between two lanes follows from them. Between lanes of traffic
that go opposite ways it is yellow, of the kind `centre` names
(`double`, `solid`, `dashed`, `solid-dashed`, `dashed-solid`, `none`);
between lanes that go the same way, white dashes; beside a bike lane, a
bus lane or a shoulder, an unbroken white line; each side of a `turn`
lane, a yellow `solid-dashed` line with the dashes on the lane's own
side. A buffer and a median paint their own edges. A string in the
section that begins with a paint (`white`, `yellow`, `green`, `red`,
`blue`, `black`) or is `none` names the line at that place instead: the
paint, then the kind of line, then if wanted its width. One before the
first lane or after the last runs along that edge of the road.

A kind of road is a section by name (`roadKinds`): `two-way`,
`one-way`, `four-lane`, `turn-lane`, `country`, `bike-lanes`,
`green-lanes`, `protected`, `transit`, `boulevard`, `cable`, `streetcar`. `two-way` has no
section: it is built from `width`, `lanes` (an odd count is one-way)
and `parking`, the width of a parking lane along each curb. With a
section the road is as wide as its lanes; a `width` set as well is made
up by widening or narrowing the `drive` lanes, none below 2.

`crosswalks` (`none`, `start`, `end`, `both`) paints a crossing of the
kind `crossing` names (`zebra`, `ladder`, `lines`), `crosswalk` long,
and `stops` a stop line across the lanes that come to that end. Other
paint stops short of both. `symbols` is how far apart the bicycles of a
bike lane and the arrows of a turn lane are painted. `covers` is how
far apart manholes are, `drains` the storm drains in each gutter, and
`wear` from 0 to 1 how much the road is mended, cracked, stained and
holed; `seed` scatters them otherwise. A road is one mesh.

**Paint, covers and wear, one at a time.** `roadLine` is a line of a
kind (`lineKinds`: `solid`, `dashed`, `dotted`, `double`,
`solid-dashed`, `dashed-solid`, `double-dashed`, `wide`) in a `color`
that is a paint by name or any colour. It runs along x for its
`length`, or through `path`, a list of 2 to 512 places `[x, z]`; at a
corner it keeps its width, and a path that ends where it began goes all
the way round. Each stripe of a kind lies so many line-widths to the
right of the path, which for a path along +x is toward +z.
`roadMarking` is a sign painted on the road for traffic that travels
along +x, `length` from foot to head and `width` across
(`markingKinds`): `arrow`, `left`, `right`, `left-straight`,
`straight-right`, `bike`, `bike-lane`, `sharrow`, `diamond`,
`stop-bar`, `yield`, `zebra`, `ladder`, `lines`, `hatch`, and `word`,
which writes `text` in strokes, each word on a row of its own with the
first nearest the reader. It has the letters A to Z, the digits and a
hyphen; any other is left as a gap. `utilityCover` is iron in the ground:
`manhole`, `drain`, `utility`, `valve`, `vault`. `roadPatch` is wear:
`patch`, `trench`, `crack`, `pothole`, `stain`, each another shape for
another `seed`. A pothole is drawn on the road and is not a hollow in
it.

Paint lies above the road in layers, so that no two surfaces share a
height: wear at 0.004, a lane painted all over at 0.008, lines and
markings at 0.012, covers at 0.016.

**Where streets meet.** `junction` is the ground where streets meet,
about the origin. Its ways in are `east` (toward +x), `west`, `south`
(toward +z) and `north`: all four for the kind `cross`, east, west and
south for `tee`, east and south for `bend`, or the ones listed in
`arms`. `street` is the kind of street that runs along x and `cross` the
kind along z (the same, left out). The junction is the rectangle where
the two streets would overlap, sidewalks included: asphalt in the middle,
and in each of its four corners what the ways in on either side call
for. Between two ways in there is a sidewalk corner whose curb turns with
the radius `corner`, never more than the sidewalks leave room for; beside
one way in only, the sidewalk is carried straight across; beside none, it
goes round the outside of the bend. A street with no sidewalk leaves its
side of a corner bare, so an alley opens onto a street as a mouth of
asphalt. A crossing of the kind `crossing` (`zebra`, `ladder`, `lines`,
`none`) lies over each way in, `crosswalk` long where the sidewalk beside
it leaves room, with a pad of studs on the sidewalk at each end.

With `length` above 0 a street of that length stands on each way in
along x, and one `crossLength` long on each along z (−1: the same
length). Each starts at the edge of the junction and runs outward. A
street that comes to a junction paints no crossing of its own, and with
`control` set it has a stop bar at the junction and none at its far end.
`control stop` stands a stop sign on each way in; `control signals` a
signal on a mast, green for the street along x and red for the one along
z. Each faces those who arrive by its way in and stands to their right.
A stop sign is on their own corner. A signal is on the corner across the
crossing from them (`signalSide far`), where one who waits at the line
sees it without looking up, with its arm over the lanes they leave by;
a way in with no way out across from it has its signal on its own
corner, and with `signalSide near` every way in has. With `length` 0 the junction is the middle alone, for streets of
the scene to be brought to.

With a `cycle` (seconds, 24 or more; 0, none) the signals go round by
`time`, as a `trafficSignal` with a `cycle` does: the street along x has
green first. And what drives goes by them (`signalTraffic`): it waits in
a row behind the stop line while its light is red, moves off on green
one after another from the front, drives through the crossing and along
the street, each a little slower than the one ahead, and comes to a stand
at the next crossing, which has its green half a round later. So a car
goes one crossing on in half a round, nothing is in a crossing while the
street across has green, and each car is the same car from crossing to
crossing; it comes in at one end of a street and leaves at the other. In
a `streetGrid` each crossing is half a round after the next one along,
both ways. How a car pulls away and brakes is `TRAFFIC_PULL` and
`TRAFFIC_BRAKE` (`trafficGone`). Those who walk, and cars at the curb,
are as they are without it. A tram and a bus go by the signals too, one
at a time.

`streetGrid` is blocks of streets about the origin: `columns` blocks along
x and `rows` along z, the middles of its junctions `width` apart along x
and `depth` apart along z, with a street of the kind `street` along x and
`cross` along z between them. `edges open` runs the streets on half a
block past the outermost junctions; `closed` stops them there, with bends
at the corners of the grid and tees along its sides. `ground paved` draws
the ground of each block, level with the sidewalks. A grid may have 400
junctions.

Both give `lanterns`, `trees`, `lamps`, `fittings` and `signals` as a
street does, for all their streets together. A grid also gives `blocks`, the middle of each block,
and `lots`: places to build round the edge of each block. Each point is
the middle of a lot `lotDepth` deep (never more than half the block)
whose front is at the back of the sidewalk, and carries `side`, the way
its front looks, and `lot`, its width and depth. With `fronts all` the
lots at the two ends of a block face the cross streets and those between
them face the streets along x; a block too short to leave a lot between
its ends, and `fronts along`, have lots along x only. The lots of one
side are all one width, about `lot`, and fill it. `buildingRow` stands a
different building on each lot, its front to its street; `copy`
with `orient horizontal` stands any one thing on each.

    add /geo/town streetGrid
    set columns 3
    set rows 2
    set control stop
    add /geo/houses buildingRow
    connect /geo/town/lots /geo/houses/points

Nothing is made twice. A junction is one mesh for each set of ways in,
the street along x is one street and the street along z another, and
each thing that stands along them is one mesh; all are drawn as
instances at every place they stand. A grid of thirty-six blocks is made
of exactly as many triangles as a grid of four. With `far`, both are
levels of detail as a street is.

A setting that is not a number in its range, a colour that is not a
colour, a kind there is none of, or a part there is none of, is an
`invalid-street` error that names the node and the setting.

#### People

`@constructive-3d/people` makes people. `person` is a person standing on the
ground about the origin, facing +z with the left hand toward +x: a
low-poly figure of closed solids, about 1,500 triangles, with a face.
None is a stored model. `constructive-3d` commands install the package. Every
kind and every choice is pictured in
[the people catalogue](people/README.md).

Its kinds are `commuter`, `skater`, `professional`, `tourist`,
`shopper`, `courier`, `jogger` and `child`. A kind is a build, clothes,
a pose and colours, and any of them set is used in its place. The build
is `height` (0.8 to 2.6), and `shoulders`, `depth`, `limbs` and `head`
(each 0.6 to 1.6, where 1 is as most people are). The choices are
`pose` (`idle`, `sit-ground`, `jog`, `walk`, `swagger`, `wave`,
`stroll`, `carry-board`, `ride-board`, `sit`, `look-up`), `outerwear`
(`hoodie`, `jacket`, `puffer`, `coat`, `tee`), `hair` (`short`, `long`,
`ponytail`, `afro`, `buzz`, `bob`), `hat` (`none`, `beanie`, `cap`,
`cap-backwards`, `bucket`, `helmet`), `bag` (`none`, `daypack`,
`courier`, `messenger`), `carries` (`none`, `cup`, `tote`, `board`,
`riding`) and `glasses` (`none`, `sunglasses`). The colours are
`skinColor`, `hairColor`, `hatColor`, `color` (the outerwear),
`shirtColor`, `pantsColor`, `shoeColor`, `soleColor`, `accentColor`,
`bagColor`, `carriedColor`, `carriedAccentColor`, `metalColor`,
`eyeColor` and `gripColor`.

A pose is a turn about x, y and z, in degrees, at each of thirteen
joints: `pelvis`, `torso`, `head`, `shoulderL`, `elbowL`, `shoulderR`,
`elbowR`, `hipL`, `kneeL`, `ankleL`, `hipR`, `kneeR` and `ankleR`.
`turns` is an object of joints with turns of the scene's own, laid over
the pose. Whatever the pose, the lowest point of the person is at
y = 0; with `carries riding` that is the wheels of the board under the
feet.

**Walking.** `travel` (0) is how far the person has walked, in scene
units. In a pose that walks (`walk`, `stroll`, `swagger`, `jog`,
`carry-board`) it turns the arms and legs through a stride, one every
`stride` units (1.4; a jogger's is 2.4), and the lower foot is set on
the ground. `path` is a list of at least two `[x, z]` points: with one,
the person is also moved `travel` along it, facing the way it goes, and
comes back from the end, turning there. With no `path`, `wander` (0)
above 0 makes one: from the origin to five places within that distance,
chosen by `seed` (0). In a pose that does not walk a person is moved
along its path and does not step. `turns` are laid over the stride.

`travel` is an input as well as a setting, so an expression or a
channel drives it through time:

    add /geo/walker person
    set pose walk
    set path [[-6, 0], [6, 0]]
    expr /geo/walker/travel "$T * 1.3"

With `travel` 0 and no path a person is exactly its pose.

A setting that is not a number in its range, a colour that is not a
colour, a kind or a choice there is none of, or a joint there is none
of, is an `invalid-person` error that names the node and the setting.

#### Structures

`@constructive-3d/structures` makes bridges and viaducts. Each lies along x,
centred on the origin, with the water or the ground at y = 0 and the
top of its deck at `height`, flat from end to end. Every kind, with its
numbers and a picture, is in
[the structures catalogue](structures/README.md).

**`bridge`** is a suspension bridge: two towers `span` apart, a
side span of `side` beyond each (0: none), and a deck `width` wide
hung from two cables. A tower is two legs, one outside each edge of the
deck, `tower` high above it, rising in `tiers` that step in, joined by
`crossbars` above the deck and one bar below it, on a pier. Each cable
runs from the deck at one end over both towers to the deck at the
other, and hangs to `clear` above the deck at the middle of the main
span; a hanger joins it to the edge of the deck every `hangers`. The
deck carries `lanes` of road each way, each `lane` wide, and a walkway
each side of what is left, which must be at least `walk`; with no lanes
the whole deck is walkway. `deck` is a `girder` or a `truss` `depth`
deep. With `ends` `blocks` a block of concrete holds each cable at each
end. `lamps` is a place at the top of each tower leg.

**`viaduct`** is a deck `length` long on piers about `piers` apart,
set evenly. With `form` `beams` each pier is a column `pier` thick with
a head; with `arches` the piers are walls and a round arch spans each
opening. It carries `lanes` of road each way, or `tracks` of railway
(two rails 1.435 apart on sleepers, on a bed of stone), not both; with
neither, a path. `parapet` is a `wall`, `bars` or `none`.

Both take `far`: from further off than that the node gives a second
level of detail without hangers, railing posts, road lines, sleepers
and footings. A setting out of range is an `invalid-structure` error
that names the node. Both take a `definition`
([Kinds and definitions](#kinds-and-definitions)).

#### Parks

`@constructive-3d/parks` makes what stands in a park and a square. Everything
stands on the ground at y = 0, about the origin. Every kind, with its
numbers and a picture, is in [the parks catalogue](parks/README.md).

**`playground`** is a floor `width` by `depth` of `surface`
(`rubber`, `sand` or `bark`), a fence `fence` high round it (0: none)
with a gate `gate` wide in the middle of its front, toward +z, and on
it `swings`, `slides` and `climbers`, each on a round pad, set out from
left to right in an order `seed` chooses, with `pods` stepping pods
along the front. What does not fit is an error. Each thing in it is a
node of its own: **`swings`** (`seats` on a beam `height` high,
each with `bay` of it, a `belt` or a `bucket`; `swing`, in degrees
forward of straight down, is an input too, so that
`expr /geo/swings/swing "sin($T * 2.4) * 30"` swings them),
**`slide`** (a platform `height` high at the origin, a ladder
behind and a chute `length` toward +x with `bumps` rises) and
**`climber`** (`form` `dome`, a dome of bars; `net`, a mast with
ropes to the ground; `helix`, two rails that wind upward; `radius`,
`height`, `bars` round it and `rings` up it).

**`fountain`** is a pool of `radius` with a rim `rim` high and
`wall` thick, round or (`plan` `square`) square, with `tiers` bowls on
a stem and `jets` jets that rise `spray`. It gives `stone` and `water`
apart as well as `geometry`, which is both. **`monument`** is
`steps` steps round a base `base` high and `width` wide, carrying
(`form`) a figure, a `column` with a figure on top, or an `obelisk`,
`height` in all. The figure is a person of `@constructive-3d/people`, `figure`
tall, in `pose`, every part the colour `bronze`. **`parkSteps`** climb
`rise` toward −z in `steps` treads each `tread` deep, `width` wide,
with `sides` `walls`, `open` or `rails`; one tread is a ramp.
**`plaza`** is paving `width` by `depth`: `panels` about `panel`
across with a `band` between them, `checker`, or `plain`, inside a
`border`; `raised`, it has steps down across its front.

A setting out of range is an `invalid-park` error that names the node.
All of them take a `definition`
([Kinds and definitions](#kinds-and-definitions)). A fence by itself is
`fence` of the buildings.

#### Buildings

`building`, `buildingGrammar` and the part nodes (`window`,
`door`, `roof` and the rest) are not built into `@constructive-3d/core`. They come from the package
`@constructive-3d/buildings`, installed through the context registry (§7):
`compileScene(source, { contexts: buildings() })`. The Constructive3D command
line and the Blender exporter install them for every scene.

Every kind, paint and part is shown, with its numbers and choices, in
[the catalogue](buildings/README.md). The package writes that page from
its own data: `buildingCatalog()` gives each kind's numbers with what
they change, its paints with their colours, its parts, how many
triangles it makes at each level of detail, and scenes that show it.

Where `lsystem` rewrites a string, `buildingGrammar` rewrites a
**shape**: a name and a box in space (an origin, three axes `x`, `y`,
`z` and three sizes). A rule replaces a named shape by others, mostly by
cutting its box into parts, and each part is rewritten in turn. A name
with no rule is a final piece. So a building is a short list of rules,
and the same rules on another lot give another building.

| Prop | Meaning |
| --- | --- |
| `rules` | A list of rule strings (required). |
| `start` | The name of the start shape (the first rule's). |
| `width`, `depth` | The start shape's size along X and Z (10 each). |
| `footprint` | The lot's outline in place of a rectangle: a list of `[x, z]` corners, in either order round, or a list of such lists, the outline and then its courtyards. Also an input, so it can be wired from `footprint`. See "Lots of any shape" below. |
| `fronts` | On a footprint, which walls `comp` calls `front`: `facing` (the default), `all` or `one`. |
| `height` | Above 0, the start shape is a box that tall, standing on the ground and centred on the origin. At 0 (the default) it is a lot: a flat shape lying on the ground, to be extruded. |
| `params` | Numbers the rules can name: `{"floors": 3}`. |
| `colors` | The colour of final pieces by name: `{"Wall": "#c9b79a"}`. A name without one gets a grey fixed by the name. |
| `parts` | A part to build at final pieces, by name: `{"Window": {"type": "c3d::window", "arch": 1}}`. See "Parts" below. |
| `glass` | Names of final pieces that are glass (`["Glass"]`). |
| `finishes` | What named pieces are made of: `{"Trim": "paint", "Lead": "metal"}`. Each is `paint` (the oil paint of joinery, which takes a soft light), `metal` (bare sheet metal), `masonry` (brick, stone and concrete, with no sheen at all, and the grain and clouding of sand in a paste), `satin` (the flatter paint of a wall's boards, with a sheen and no gloss) or `plain` (whatever the scene's material says). The mesh says it at every corner in `finishes`, as 5, 6, 7 and 8, and a renderer that draws `realism fine` draws each as what it is. A piece with a part and no entry goes by its part: windows, doors, cornices, brackets, friezes, pediments, porticos, balustrades, columns, storefronts and wall panels are `paint`, chimneys and siding laid in a bond `masonry`, other siding `satin`. A `building` gives the names every kind uses (`Trim` paint, `Lead` and `Tin` metal, `Stone`, `Footing`, `Paving`, `Slab` and `Base` masonry) and takes `finishes` to say otherwise. |
| `seed` | Chooses between rules with weights (1). |

A rule is `Name = successor`, `Name ? condition = successor`, and either
with `: weight` at the end. The successor is a list of the following.

| Written | Does |
| --- | --- |
| `Name` | Makes a shape of that name with the current box. |
| `split(x) { size: successor \| ... }` | Cuts the box along `x`, `y` or `z` into parts, in order. |
| `comp { face: successor \| ... }` | Replaces a solid by its faces: `front` (+z), `back`, `left`, `right`, `top`, `bottom`. `side` is every upright face without an entry of its own and `all` every face without one. A face with no entry is left out. A solid with an outline gives a wall for each of its edges, named by the way it faces, and for each edge of a courtyard a `court`. |
| `inset(length)` | Draws a lot, a top or a solid in from its edges all round by that much, as its outline shrinks. If the outline comes apart the largest piece is kept, and if nothing is left the shape is gone. For a yard round a building, or a tower in tiers. |
| `place(x, y, width, depth)` | On a flat shape, a rectangle `width` by `depth` with its corner `x` along and `y` up the shape: what `move(x, y, 0) size(width, depth, 0)` makes. On a shape with an outline it is moved to the nearest place where all of it is on the shape and clear of any courtyard, and made smaller, by three tenths up to four times, while there is no such place; then it is left out. The rectangle has no outline. It is how a chimney or a room on a roof stays on the roof, whatever the lot: `Top = Roof [ place(w * 0.6, h * 0.3, 0.75, 0.6) Chimney ]`. `extrude` then stands a mass on it. |
| `bay(out, cut) { face: successor \| ... }` | Makes an angled bay on a face: a `front` standing `out` from the wall and narrower by `cut` at each end, a slanted `left` and `right` face joining it to the wall (`side` is both), and a `top` and `bottom` cap. With a `cut` of 0 the bay is square. The front and sides are faces like any other. A cap is a four-cornered piece: give it a name, not a rule that cuts it. |
| `extrude(length)` | Gives a flat shape depth. A lot becomes a mass standing on it, with `y` up. Any other face is pushed out along the way it faces, or into the wall when the length is below 0. |
| `slope(across, along)` | Tilts the top of a solid: `across` higher at its far side in `x` than at its near side, and `along` higher at its far side in `z` (0 when left out). Below 0 is lower. Its sides stay upright and its footprint the same; a slope steeper than the solid is tall stops at its base. For a fin or a wall cut on a rake. It comes last: a shape with a slope cannot be split or taken apart into faces. |
| `move(x, y, z)`, `size(x, y, z)` | Moves the box along its own axes, or sets its three sizes. |
| `[`, `]` | Remembers the box, and puts it back. |
| `Nil` | Nothing. |

**Sizes in a split.** A part's size is fixed (`1.2`) or flexible
(`~1.2`). Fixed parts get their size. Flexible parts share what is left
in proportion to their sizes: with length `L`, fixed sizes summing to
`A` and flexible sizes `f_i`, part `i` is `f_i * (L - A) / sum(f)`.
Fixed parts that do not fit all shrink alike.

**Repeats.** A part followed by `*` is repeated. With `R` the sum of the
repeated parts' sizes and `F` the sum of the other flexible sizes, there
are `n = max(1, round((L - A - F) / R))` copies, and repeated parts are
then flexible, so the row always fills the length exactly. Repeated
parts that stand together repeat together: `~1: A * | ~3: B *` gives
`A B A B`.

**A face** from `comp` is a flat shape (its `z` size is 0) with `x`
along it, `y` up it (on the top, toward the back) and `z` the way it
faces, so `split(x)` on a facade cuts it into bays and `split(y)` into
floors.

**Arithmetic** in sizes and conditions is that of `lsystem` rules.
It can name the node's `params`, `width`, `height` and `depth`; the
current box's sizes `w`, `h` and `d`; and `index` and `count`, the
shape's place in the split that made it (from 0) and how many parts that
split made; and `outlined`, 1 for a shape with an outline (a lot that is
not a rectangle) and 0 for a box.

**Which rule.** Rules for a name are tried in the order written, and
the first whose condition holds is used, so a rule with no condition
after others says what happens otherwise. The rules straight after it
with the same condition (or also none) are its alternatives: `seed`
picks among them by weight (1 unless given). If no rule's condition
holds the shape is dropped.

The outputs are `geometry`, one mesh with a colour at every corner (a
box for a solid piece, a rectangle for a flat one); `glass`, a second
mesh holding the glass of every window and every piece named in `glass`,
so a scene can connect it to an object with a shine the walls do not
have (`roughness 0.08`, `metalness 0.35`); and `points`, one
for each final piece: `{ position, tangent, up, normal, size, symbol,
value, index, count }`: the box's origin, its `x`, `y` and `z` axes, its
three sizes, its name, and its `x` size as `value`. These are what
`plantStamp` takes, so a final piece is somewhere to put a window. At
most 100,000 pieces are made and rules nest at most 64 deep.

```constructive-3d
add /geo/house buildingGrammar
set rules ["Lot = extrude(floors * 3 + 0.6) Mass", "Mass = comp { front: Front | side: Wall | top: Roof }", "Front = split(y) { ~3: Floor * | 0.6: Cornice }", "Floor = split(x) { 0.4: Wall | ~2.2: Bay * | 0.4: Wall }", "Bay = split(x) { ~1: Wall | 1.1: Opening | ~1: Wall }", "Opening = split(y) { 0.9: Wall | 1.5: Window | ~1: Wall }"]
set width 9
set depth 12
set params {"floors": 3}
```

**Parts.** A window, a door, a roof, a wall of boards, a cornice, a panel, steps,
a porch and a chimney are nodes of their own, each a
function of a few numbers, with a `geometry` output. Lengths are in
scene units and colours are `"#rrggbb"`.

A window or a door fills an opening: it is built with x across the
opening, y up it and z out of the wall, the opening's lower left corner
at the origin and the wall face at z = 0. The opening is cut back
`depth` into the wall, so the part carries its own reveal.

| Node | Props |
| --- | --- |
| `window` | `width` (1.1), `height` (1.5), `depth` (0.12): the opening and how far the glass is set back. `frame` (0.06): the frame's width. `columns` (1), `rows` (2): panes across and up; with two rows the bar between is a heavier meeting rail, as on a sash window. `arch` (0): 0 is a flat top and 1 a half circle. `trim` (0.1): a casing round the opening. `sill` (0.08): how far a sill stands out. `hood` (0): how far a hood on two brackets stands out above. `pediment` (0): above 0, a small gable on the hood; 1 rises a quarter of its width. `frameColor`, `glassColor`, `trimColor`, `sillColor`, `wallColor`. Also `scroll` (0): the hood's two brackets scrolled. `keystone` (0): the size of a keystone at the head, in `keyColor`. `colonnettes` (0): the thickness of a slim round column each side, with a head in `capitalColor`. `sashColor`: the sashes and glazing bars in a colour of their own. Over an arch the casing and the hood follow the arch. With two rows and no arch it is a double-hung window made as a joiner makes one: jambs and a head lining the opening, and two sashes, each a frame of stiles and rails round glass of its own, the upper the outer one and the lower a sash's thickness behind it, their meeting rails overlapping; the opening is then at least 0.13 deep, and the `glass` output has a pane to each sash. The sill falls toward its front edge, with a board under it against the wall. |
| `door` | `width` (1.1), `height` (2.3), `depth` (0.15), `frame` (0.07), `arch`, `trim` (0.12), `hood` as for a window. `panels` (3), `columns` (2): rows and columns of raised panels. `glazed` (0): the share of the rows, from the top, that are glass. `transom` (0): the share of the height taken by a light over the door. `color`, `frameColor`, `glassColor`, `trimColor`, `wallColor`. Each panel is a groove with a raised field in it, lifted a little whatever the paint so a dark door still shows them; the bottom rail is deeper; a door wider than 1.35 is two leaves meeting in the middle, each with a plate and knob; a threshold (`sillColor`) lies across the foot. `doors` (1) over 1 is that many doors side by side in the one opening, as the flats of a house have: a post between them, and each with its own panels, handle and letter plate. An opening 0.6 deep or more is a vestibule: its floor is tiled in a chequer inside a border, and its sides are panelled to the height of a chair rail. `bell` (0): 1 puts a brass bell push by the latch: on the frame of one door, on the casing for several, one each. `number` (0): above 0, the house's number in brass figures on a dark plate: over one door, in the middle of its casing, where the casing is wide enough and the head is flat; otherwise on the wall beside the door, with the next but one under it for each further door. In a building's rules `$number` is the house's number: odd, from its seed, unless `params` gives one. A vestibule has a lamp hung from its ceiling. |
| `siding` | `width` (4), `height` (3): a flat piece of wall. `board` (0.19): the height of one board (taller on a wall with room for more than 400). `offset` (0): how high the piece's lower edge stands; the lines between boards fall at whole numbers of `board` above the ground, so pieces side by side have their boards in line. A grammar sets it. `surface` (`mesh`): `mesh` makes a strip for every board and every line; `image` makes one flat piece with `uvs` and an `image` that repeats. `bond` (0): with an image, a brick's length, which makes the wall brick: courses `board` high with upright joints, each course half a brick along from the one below, each brick a little lighter or darker than the next. `color`, `lineColor`. `lip` (0.012): as a mesh, how far the foot of each board stands out over the head of the one below, with a line of shade along that head; 0, and brick, lie flat. |
| `roof` | `kind` (`hip`), `width` (8), `depth` (10): the rectangle it covers, x and y along its sides and z up. `pitch` (30): the slope in degrees. `overhang` (0.3): how far the eaves pass the walls. `ridge`: `x` or `y`, the way a hip's or gable's ridge runs (along the longer side). `parapet` (0.5): the height of a flat roof's low wall. `rise` (2.4): the height of a mansard. `color`, `wallColor`. A gable also takes `gableColor`, for its two triangles of wall, and `trimColor`, which adds boards along its slopes. `dormers` (0): that many dormers along each of the two slopes beside the ridge of a hip or a gable, or along the front and back of a mansard. Each is a window in a small gabled box `dormerWidth` (1.3) wide with walls `dormerHeight` (1.4) high, in `wallColor` with `trimColor` round its window and `glassColor` in it. As many are made as fit, and none on a roof too low to hold one. Has a `glass` output. `footprint`: an outline to cover in place of the rectangle, as `[x, y]` corners, or the outline and then its courtyards; see "Lots of any shape". A flat roof's low wall is in three layers: the roofing turned up its inside, a lining over that (`liningColor`), and a folded metal cap across the top (`capColor`) whose lip stands past both faces. A flat roof has a `fall` (0) to its back edge, a `drain` (−1 for none; 0 to 1 along that edge) that is a dark hole through the low wall with a metal spout outside it, and a `finish`: `plain`, `gravel` (stones in tar behind a metal strip), `mineral` (rolls laid across the fall, a lap at each) or `membrane` (wide sheets down the fall, a few seams). `age` (0 to 1) is dirt at the low edge, a stain toward the drain and patches of other covering, always the same for the same roof. A gable takes `courses` (the spacing of its shingles' laps, with a cap over the ridge), `gutter` (1: a board and a gutter along each eave) and `bars` (a glazed roof's bars up each slope). A gable with an overhang has its eaves closed in underneath. `cross` (0): the width of a cross gable, a smaller roof of two slopes running out of one slope over a wall of its own, with a metal valley each side; `crossSide` (0) is the slope it is on and `crossAt` (0.5) where along the ridge. |
| `cornice` | `width` (4), `height` (1): the band of wall it covers. `out` (0.4): how far its crown stands out. `spacing` (0.62): the step between brackets. A frieze, brackets with a motif between each two, a row of small blocks, and mouldings stepping out to the crown. `brackets` (1), `dentils` (1): 0 leaves the brackets or the small blocks out. `pairs` (0): 1 sets the brackets in pairs. `scroll` (1): scrolled brackets, or with 0 plain blocks. `frieze` (`panels`): the motif between brackets, one of a frieze's. `color`, `accentColor` (the motif), `bracketColor`, `dentilColor`, `friezeColor`, `crownColor`. |
| `wallPanel` | `width` (1), `height` (0.7), `border` (0.08): a raised panel in a moulded frame, as under a window. `motif` (`plain`): a figure on its field: `diamond`, `sunburst` (rays fanning up from the middle of the lower edge), `disc` or `cross`. `color`, `frameColor`, `motifColor`. |
| `stairs` | `width` (1.6), `height` (2.6): steps down from a door, out from the wall, a riser about every 0.18. `tread` (0.28), `landing` (1): the depth of a step and of the top. `wall` (0.16): the thickness of the wall each side, which slopes with the steps and ends in a post with a ball on it. `balusters` (0): 1 makes each side a rail on balusters over a low string; `kind` (`turned`) and `spacing` (0.15) as for a balustrade. `color`, `wallColor`, `trimColor`, `balusterColor`, `postColor`, `accentColor` (a panel on each post). `timber` (0): 1 makes it the flight at the back of a house: a board for each tread on a sloping string each side, open underneath, with a post under each string when it is long. A timber flight can `turn` (`none`; `left`, `right`): it comes down half its height to a landing on four posts, and a second flight comes back beside the first on that side, so it reaches half as far out. `pad` (0): a slab of paving that deep at the foot of the flight, `padColor`. `under` (0), `lifts` (0), `lift` (0): how far below the flight's foot the ground is, as `under` and `lifts` times `lift` more; the posts of a turning flight's landing go down to it. Each post of a timber landing stands on a block of concrete. |
| `deck` | `width` (4), `out` (2.6): a deck against a wall, that wide and that far out. `height` (2.6): its floor above the ground. `board` (0.14): the width of a floor board. `rail` (1): the height of the railing round its three open sides, 0 for none; `kind` (`square`) and `spacing` (0.12) are its balusters. `posts` (0.14): the size of a post, and `bay` (2.4) the most two posts stand apart; a deck high enough to see under stands on them. `stairs`: `none`, `front`, `left` or `right`, a flight `steps` (1.1) wide with treads `tread` (0.28) deep, down to the ground from that edge, with a gap in the railing for it. `skirt` (0): 1 closes in under the floor with upright boards. `color` (the boards), `frameColor`, `postColor`, `railColor`, `balusterColor`, `skirtColor`. `turn` (0): 1 makes the flight turn at a landing and come back beside itself: toward the wall when it leaves a side, on its right from the front, where it starts far enough left for both to be within the deck's width. `iron` (0): 1 makes it a platform of a fire escape, which stands on nothing: flat bars in a frame, a bracket under each end, a rail of thin bars, and at one end a `ladder` (0) that long hanging down through the floor. `screen` (0): a screen of upright boards that high along the side away from the stairs. `open` (0): 1 leaves the gap for the stairs in the rail and builds no flight. `at` (−1): where along the front the gap for the stairs starts; the middle without it. A deck 1.4 or more above the ground shows how it stands: a ledger on the wall, a beam under the joists on the front posts, a concrete footing under every post and, from 1.9, a brace from each front post up to the beam, clear of the steps. |
| `fence` | `width` (6), `height` (1.1): a fence along its piece, standing on the ground. `kind`: `picket` (pointed pickets on two rails), `board` (boards edge to edge under a cap), `rail` (three rails) or `iron` (bars with spear points). `posts` (0.1): the size of a post, and `bay` (2.4) the most two stand apart. `picket` (0.09): the width of a picket or a board, and `spacing` (0.07) the gap between pickets or bars. `gate` (0): the width of a gate in the middle, between two taller posts, braced and latched. `color`, `postColor`, `gateColor`. |
| `portico` | `width` (1.7), `height` (3), `out` (0.9): a porch over a door: two columns with bases and heads, two flat ones against the wall, a beam, and with `pediment` (1) a small gable. `column` (0.17). `round` (0): 1 makes the two columns round, with `flutes` (0) and a `capital` (`doric`) as for a column. `arch` (0): an arch between the columns under the beam, 1 a half circle. `spindles` (0): the height of a row of spindles there in its place. `balcony` (0): the height of a balustrade round a flat top. `dentils` (0): 1 puts small blocks under the top. `color`, `accentColor`, `capitalColor`, `balusterColor`. Under a `balcony` the top is a roof of seamed sheet metal that falls to the front and is turned up the wall behind. |
| `chimney` | `width` (0.7), `depth` (0.7), `height` (2.4): what stands up from a roof, on a rectangle. `kind` `brick`: a shaft whose courses step out near its top, and two round pots. `stub`: the shaft cut down to a metre and capped with a sheet (`potColor`). `flue`: a metal pipe under a cone, the vent of a furnace or a drain. `color`, `potColor`. At its foot an apron of metal wider than the shaft, and a second edge let into the brick over it (`flashingColor`). `mushroom`: a short pipe under a round hood. `cowl`: a square duct under a flat cover. `cap` (0): 1 puts a sheet on legs over a brick chimney's flues in place of pots. The brick shows a line every third course. `dish`: a pole with a round dish tilted to the sky. `unit`: a metal box on two feet with a grille in its top. |
| `bracket` | `width` (0.12), `height` (0.5), `out` (0.35): one bracket filling its piece: deep at the head, sweeping in, with a curl at the foot. `scroll` (1): with 0, two plain blocks. `color`. |
| `frieze` | `width` (4), `height` (0.45): a band across a wall, with a moulding above and below (`mould` 0.06 high, standing `out` 0.05) and a `motif` repeated every `spacing` (0.5): `dentils` (the default), `panels`, `discs`, `swags` (garlands hanging between knots), `scallops`, `diamonds` or `plain`. `color`, `motifColor`, `mouldColor`. |
| `balustrade` | `width` (2), `height` (0.95): balusters between two rails, with a post each end (`posts` 0.16 their size, 0 for none). `spacing` (0.14), `baluster` (0.08) and `rail` (0.07): the step between balusters and the thickness of each and of the rails. `kind` (`turned`): `turned`, `square` or `spindle`. `out` (0): how far from the wall it stands. `color`, `railColor`, `postColor`, `accentColor`. |
| `column` | `width` (0.4), `height` (3): a round column in the middle of its piece, its base as wide as the piece. `sides` (12). `flutes` (0): 1 stripes the shaft. `taper` (0.86): how much narrower the top is. `capital` (`doric`): `plain`, `doric`, `ionic` or `corinthian`. `out`: how far from the wall its middle stands (just clear of it). `color`, `capitalColor`. |
| `shingles` | `width` (3), `height` (1): a wall of shaped shingles `size` (0.16) wide in rows, each row half a shingle along from the one below. `pattern` (`fishscale`): `fishscale`, `diamond`, `square`, `sawtooth` or `hexagon`. Over about 5,000 shingles they are made bigger. `color`, `altColor` (odd rows), `lineColor` (the shadow between). |
| `pediment` | `width` (7), `pitch` (40): the triangle of wall under a roof's two slopes, as wide as its piece and as high as the pitch makes it. `field` (`shingles`): `shingles` (with `pattern` and `size` as above), `boards` or `plain`. `sunburst` (0.4): the share of the height, from the top, filled by rays in two colours. `window` (0.8), `windowHeight` (1.1): a window in the field, left out where it does not fit. `barge` (0.24): boards along the two slopes, standing `out` (0.3) and reaching `eave` (0.3) past the wall each side, with a disc at each foot (`scrolls` 1). `truss` (0): 1 puts a tie, a post and two struts across the peak. `finial` (0.9): the height of a spike on the peak. `color`, `altColor`, `lineColor`, `trimColor`, `bargeColor`, `sunColor`, `sunAltColor`, `finialColor`, `glassColor`, `sashColor`. Has a `glass` output. The boards are covered over, back to the wall (`roofColor`), and the finial stands in a block at the peak. `deep` (0): a gable standing by itself, over a bay, has a small roof of its own that far back, and a back. `returns` (0): at each foot the eave turns level and runs that far in along the wall. |
| `turret` | `width` (2.2), `height` (6): a round turret against a wall, as wide and as high as its piece, with a pointed roof `cone` (2.8) high above that and a spike (`finial` 0.8) on it. `sides` (12). `bands` (2): rings round it. `windows` (3): windows facing out, a row to each `storey` (3.4) of its height. `out`: how far from the wall its middle stands (a quarter of its width). `color`, `bandColor`, `roofColor`, `trimColor`, `glassColor`, `finialColor`. Has a `glass` output. Each window is flat on the round wall: a casing that stands off the wall and is closed back to it all round, the glass set back in it clear of the bands, a meeting rail and a sill. |
| `storefront` | `width` (5), `height` (3.4): a shop front. A pier (`pier` 0.22) each end and a sign band (`fascia` 0.5) across the top; between them show windows over a low solid base (`bulkhead` 0.5) with a row of small lights (`transom` 0.55) above, each show window in up to `bays` (2) panes. A door `door` (1.05) wide is set back `recess` (0.9) into the front, `doorAt` (0.5) of the way along from the left; a `door` of 0 is none. `awning` (0): how far a striped awning reaches out. `color`, `bulkheadColor`, `fasciaColor`, `glassColor`, `wallColor`, `doorColor`, `awningColor`, `awningAltColor`. Has a `glass` output. |

Roof kinds: `flat`; `hip`, four slopes, as high as half the shorter side
times tan(`pitch`); `gable`, two slopes and a triangle of wall at each
end; `shed`, one slope rising along y (with `low back` on a rectangle,
falling along y, as a lean-to against a house); `mansard`, steep slopes then a
flat top.

In a grammar's `parts`, an entry is a part's `type` and props. The part
is built at every final piece of that name, to the piece's `x` and `y`
sizes (which replace its `width` and `height`, or a roof's `width` and
`depth`) and in the piece's own frame, so a window faces out of whatever
wall it is in and a roof on a `top` face stands upright. `plantStamp`
can place any other geometry at the grammar's `points`.

```constructive-3d
set parts {"Window": {"type": "c3d::window", "hood": 0.18}, "Door": {"type": "c3d::door", "transom": 0.2}, "Roof": {"type": "c3d::roof", "kind": "mansard"}}
```

See [the buildings example](examples/buildings.c3d).

**`building`** is one building of a kind: a set of rules with the
numbers, parts and colours that finish them, run through `buildingGrammar`
on a lot. Its outputs are the grammar's.

| Prop | Meaning |
| --- | --- |
| `kind` | `victorian` (the default), `italianate`, `queenanne`, `edwardian`, `georgian`, `modern`, `contemporary`, `warehouse` or `tower`. |
| `seed` | Picks everything the kind leaves open (1). |
| `width`, `depth` | The lot. The kind's own if not given. |
| `footprint`, `fronts` | A lot that is not a rectangle, as on `buildingGrammar`. The width and depth are then the footprint's. |
| `floors` | Whole floors above the ground floor. |
| `params` | Any of the kind's numbers, such as `{"storey": 3.5}`. |
| `paint` | The name of one of the kind's palettes, in place of the seed's choice: `teal`. |
| `colors` | Colours by name, in place of the palette's: `{"Wall": "#ffffff"}`. |
| `parts` | Changes to the kind's parts, a part at a time: `{"Cornice": {"pairs": 1, "frieze": "swags"}}`. The rest of each part stays. |
| `definition` | A kind written in the scene, in place of `kind`. |
| `detail` | `full`, `panels`, `mass`, `auto` or `lod`. See "Detail" below. |
| `instances` | `off` (the default) or `on`: each part made once and placed. See "One part, many places" below. |
| `surfaces` | `mesh` (the default) or `image`: how boarded and brick walls are made. See "Walls as images" below. |
| `distance`, `near`, `far` | For `detail auto`: how far away the building is, and the two limits (80 and 400). |

| Kind | What it is |
| --- | --- |
| `italianate` | San Francisco, the 1870s. A flat false front under a deep cornice on scrolled brackets; a slanted bay the full height, its tall windows arched with slim columns between them; an arched window with a hood and a keystone over the door; a porch on fluted columns; a long flight of steps; boarded walls. |
| `victorian` | San Francisco, the 1880s: the Stick house. A square bay the full height with upright boards at its corners; panels with sunbursts under the windows and a band of discs over them; a porch on square posts with a row of spindles and a balustrade on top; a bracketed cornice that follows the bay. |
| `queenanne` | San Francisco, the 1890s. A gable to the street, its field in fish-scale shingles under a sunburst, with boards along the slopes and a finial; a slanted bay under it; a band of shingles between the floors; an arched porch on round columns with a balustrade on top. |
| `edwardian` | San Francisco after 1906: a flat classical front in two or three colours, of two or three floors. A slanted bay over the garage with two windows on its face and panels under them; the door set back behind two round columns up two steps; a band of small blocks over the ground floor; a deep cornice straight across. |
| `georgian` | A brick house: brick in courses, even bays of twelve-paned windows with shutters, the door in the middle up three steps under a porch with a gable, stone blocks up the corners, a band between the floors, a cornice, a hipped roof with a chimney at each end. |
| `modern` | A rendered box that stands out over the ground floor, glazed from floor to ceiling; beside it a boarded wall set back with a balcony and a glass rail at every floor; a glass room under a flat slab on the roof. |
| `contemporary` | A block of flats built since 2000, not even on purpose: boarded walls; two glazed bays in dark frames, of different heights, with a band at every floor that reaches past the bay; a pale fin taller than the wall; a stair tower between two fins; a few windows unevenly placed; a smaller box on the roof; a concrete ground floor with the garage and a slatted fence. |
| `warehouse` | Brick in courses, piers between the bays, wide arched windows of small panes with stone sills, a loading door under a canopy, corbels under a stone coping, a raised middle to the parapet. |
| `tower` | An office tower of the 1920s: a stone base with tall arched openings, piers running unbroken past dark panels and glass, solid corners, three setbacks, a crown and a mast. |

A kind gives each number as a value or a range, `[low, high]`, and the
seed picks within the range. It gives `palettes`, sets of colours that
go together, and the seed picks one. Where its rules have alternatives
the seed picks among them. So one kind and ten seeds are ten different
buildings of one family. A number given on the node replaces the seed's
choice and leaves every other choice as it was.

A kind's `later` lists those of its numbers that are not how the house
was built but what was done to it since: the four San Francisco kinds
list what stands at the back (`rear`, `hand`, `tail`, `wing`), a garage
cut in under the bay, the rail of the steps, and what became of the
chimney (`stack`: as built, cut down and capped, or gone), whether a flat
roof has been covered again (`reroof`), and on the Edwardian flats the
entry (`entry`: the porch, or two doors deep in the wall) and three
states of the ground floor under the bay (`garage`: the raised basement
still, a garage, an early garage with a pair of doors).

A flat roof of these kinds is planned from the rooms under it. The light
over the stair is on the side the door is (`flip`), and the way up to
the roof behind it; the parlour's chimney is on the other wall. The
vents of the drains, the fan's outlet and the kitchen's flue are at the
back on the side of the house's `hand`, and the water leaves at the back
corner where the downpipe is. What is there is the house's history:
`reroof` is the covering, from stones in tar, patched and stained, to a
new white sheet; `stack` what became of the chimneys; `light` no
skylight, a plain one, or the old glazed kind of two slopes; `roofdeck`
a hatch, or a small house over the stair and a railed deck; `solar`
rows of panels; `dish` a dish on a pole; `unit` the outside box of a
heater. Some of these go together: panels and a heater's box are only
on a roof that is not an old one, and a new white roof has had the
parlour's chimney cut down. Most roofs have little on them.

The Edwardian flats take `escape`: a fire escape on the front, an iron
platform at each floor's window over the door and a ladder from each to
the one below. Behind a square front the roof is now and then hipped
(`ridge` above 0.84), and one Queen Anne in three has a dormer on each
slope (`dormers`): its slopes look across the neighbours' roofs, so
most have none. The foot of every wall at the back shows the top of
the foundation. A door to the yard has a slab of paving outside it, and so
has the foot of every timber flight. A Queen Anne's roof now and then
has a cross gable (`cross`). A bay has a metal cap and a moulding under
it, a cornice ends at the corner of the house in a block, and the
enclosed porch stands on posts with a beam over its windows.

Some decks at the back have a screen on the neighbour's side (`screen`),
and a Queen Anne's turret is one house in five, not every other.

What an owner did later is drawn for each thing by its own name, so one
more thing a house may have changes nothing else in any house, and
setting one (`escape`, say) leaves the rest as it was. A garage cut into flats has its door well back in the
opening under a plain header. A fire escape is
for flats of three floors or more, from `escape` 0.9: most rows have
none. A cross gable stands on the roof a little back from the eave, as
a wall with a window, cheeks, and a roof whose ridge runs back into the
main roof. At the back of flats the door of each landing is at one
side and the flights at the other, and the posts end at a beam and a
roof over the top landing.

The Edwardian flats take `tier`: from 0.4, where the back has a deck,
every floor above has its own door, a landing, and a flight of two
halves down to the landing below, with posts from the ground. A cross
gable's wall stands out past the eave and has a window.

The houses of a `buildingRow` stand wall to wall: `gap` is 0 unless it
is set.

The Italianate and Stick kinds take `ridge`, which is the builder's:
from 0.55 the square front is a wall as high as its cornice and the
house behind it is lower, under a long low ridge running back, with
the roof's own end to the yard. From the street it is the same house. With a `history`, a
whole number, those numbers and the paint are drawn from it and not
from the seed. Houses of one seed and different histories are one
builder's houses, alike in every height and moulding, each with the
paint and the back its own life gave it.

A `definition` has `rules`, `width`, `depth`, `floors`, `params`,
`palettes` and `parts`. With a `kind` of its own it is that kind with
changes: its `params` and `parts` are added to the kind's and the rest
replace it. `palettes` is an object of palettes by name, or a list of
them. It can say what it is in `about`, and what each of its `params`
changes in `notes`, by name; the catalogue shows both. A note that
begins "From 0.5" marks a number as an option that is on or off. A colour in a part can name one of the building's colours with
`@`, as in `"wallColor": "@Wall"`, and a number can name one of its
numbers with `$`, as in `"pairs": "$pairs"`. The rules can name
`floors` and every entry of `params`.

```constructive-3d
add /geo/house building
set kind victorian
set seed 7
```

See [the street example](examples/street.c3d).

**Paint and ornament.** Every kind's palettes have names. `paint`
names one, and `colors` changes any one colour of it. The four San
Francisco kinds are painted as that city's wooden houses are: a body
colour (`Wall`), a `Trim`, two accents (`Accent`, `Accent2`) that pick
out panels, brackets and small blocks, the sashes (`Sash`), and `Gold`
for capitals, finials and discs.

| Kinds | `paint` |
| --- | --- |
| `italianate`, `victorian`, `queenanne` | `teal`, `sage`, `terracotta`, `cream`, `dove`, `lavender`, `olive`, `butter`, `sky`, `plum`, `midnight`, `rose` |
| `edwardian` | `ivory`, `fog`, `sand`, `slate`, `mint`, `brick`, `white` |
| `georgian` | `bottle`, `navy`, `oxblood`, `buff` |
| `modern` | `white`, `charcoal`, `putty`, `ink` |
| `contemporary` | `graphite`, `sand`, `steel` |
| `warehouse` | `red`, `tan`, `buff`, `dark` |
| `tower` | `limestone`, `sandstone`, `verdigris`, `granite` |

Their ornament is a set of options in `params`. One that is on or off
is a number, on above 0.5; left out, the seed decides.

| Kind | Options |
| --- | --- |
| `italianate` | `quoins`: blocks up the corners in place of a panelled board. `pairs`: the cornice's brackets in pairs. `balusters`: balusters beside the steps in place of plain walls. `garage`: a garage door under the bay, or a small window. `crown`: the cornice's height. `out`, `cant`: how far the bay stands out and how much its sides slant. |
| `victorian` | `gablet`: a small gable with a sunburst standing over the bay. `balusters`, `garage`, `crown`, `out` as above. |
| `queenanne` | `turret`: a round turret at the corner by the door. `truss`: a truss across the gable's peak. `sunburst`: the share of the gable the sunburst fills. `pitch`: the roof's slope. `dormers`: how many dormers on each slope of the roof (0). `balusters`, `garage`, `out`, `cant` as above. |
| `edwardian` | `garlands`: garlands in the cornice's frieze, on scrolled brackets set wide, in place of plain blocks set close. `garage`: a garage door, or a window. `shop`: a shop front under the bay in place of either, with the flats' own door beside it. `awning`: how far the shop's awning reaches out. |
| `georgian` | `dormers`: how many dormers on each long slope of the roof (2). |
| `contemporary` | `rake`: how much lower the top of each fin is at its outer edge than at the wall (0.55); 0 is level. `deck` (0): 1 gives the back a deck at the first floor, with a glazed door onto it and steps down to the yard. |

Everything else is a part, and `parts` changes any of its props:

```constructive-3d
add /geo/house building
set kind queenanne
set seed 4
set paint "terracotta"
set params {"turret": 1, "truss": 1}
set parts {"Gable": {"pattern": "diamond", "finial": 1.4}, "Portico": {"arch": 0, "spindles": 0.3}}
```

See [the painted houses example](examples/painted-houses.c3d).

**Detail.** `buildingGrammar` and `building` take `detail`, for a
building seen from far away:

| `detail` | What is made |
| --- | --- |
| `full` | Everything (the default). |
| `panels` | No parts. A piece with a part is a flat panel in the part's main colour: a window its glass (still in the `glass` output), a door its leaf, siding its boards' colour, a roof a flat top. Usually a tenth of the triangles. |
| `mass` | One box round the whole building, in the colour that covers most of its walls: 12 triangles. |

The rules run the same at every level, so the building is the same
size and the `points` are the same. Parts that stand in front of a wall
or above it (a porch, a chimney, a column, a balustrade, a bracket, a
pediment, a turret) are left out below `full`, and steps are the wall
behind them.

`detail auto` picks the level from `distance`, how far the building is
from where it is looked at: `full` nearer than `near` (80), `panels` up
to `far` (400), `mass` beyond. Whatever places many buildings (a
script, a city importer) sets each one's distance.

`detail lod` gives every level at once, for the renderer to change
between as the camera moves: `geometry` is a `lod` value with `full`
from 0, `panels` from `near` and `mass` from `far`, and `glass` is one
with the same three. It is three times the work to make and is
only drawn by `@constructive-3d/threejs`.

The `glass` of `mass` is not panes: it is a sheet over each wall more than
2 wide and high, 0.05 out from it, in the wall's colour, and it carries
`grid`, two numbers: how far apart windows are across (3.4) and from
floor to floor (the height of the box over the nearest whole number of
storeys of 3.2). A renderer draws rows of windows on it, as many as fit,
spread evenly: each a dark pane on the wall's colour, lit or dark by the
hour as a window is (see Realism), one in four with its curtains drawn by
day, and where a window is under a pixel across, the light of all of them
together.

**Blocks.** `cityBlocks` stands a building on every outline in `lots`,
a setting or an input: a list of at most 4000, each a footprint as
`building` takes one (corners `[x, z]`, or the outline and then its
courtyards), or an object with a `footprint` and any of `height`,
`floors`, `base`, `kind` and `seed`.

    add /geo/town cityBlocks
    set lots [{"footprint": [[0, 0], [24, 0], [24, 22], [0, 22]], "height": 62}, [[30, 0], [37, 0], [37, 14], [30, 14]]]

A building has the `floors` its outline gives; or, given a `height`,
the floors that bring it nearest that height, found by measuring it,
since each kind has floors of its own height; or `floors` of the node.
It stands on its outline's `base`, the height of its ground, or the
node's `base`: on a hill each outline gives its own, and a `height` is
from there.
Its kind is the outline's `kind`, or one drawn from a list: `towers`
(`modern`, `contemporary`) when it has `tall` floors or more (a `height`
is reckoned at `storey` a floor for this); `houses` (`italianate`,
`victorian`, `queenanne`, `edwardian`) when its outline is no more than
`house` across its shorter way and two and a half times that across its
longer; and otherwise `kinds` (`warehouse`, `contemporary`, `georgian`),
whose walls repeat along any length. Which of a list, and the
building's own seed, are settled by `seed` and by the middle of the
outline, so a building stays the same one when outlines are added or
taken away; an outline's `seed` fixes its building whatever the node's.
`fronts`, `params`, `parts`, `colors` and `paint` are given to every
building as `building` takes them; `fronts` is `all` as it comes,
every wall a front.

`detail` is `panels` as it comes: a town is many buildings, and flat
panels keep each to a few thousand triangles, with its glass. `full` is
every part and `mass` plain boxes. With `auto` each building is made at
the one level its distance from `eye` asks for (a place, a setting or
an input): full nearer than `near`, panels nearer than `far`, a box
beyond. With `lod` each carries all three for a renderer to change
between, which is three times the work. `geometry` and `glass` are each
a merge of one value for each outline, in the order of `lots`. An
outline that is not a footprint, or a setting out of range, is an
`invalid-geometry` error that names the outline, `lots[3]`.

**Lit windows.** `windowLighting` takes glass and gives it back as windows
that are lit and windows that are dark:

    add /geo/houses buildingRow
    add /geo/lit windowLighting
    set share 0.45
    connect /geo/houses/glass /geo/lit/glass
    add geo
    name windows-warm
    emission 1.7 0.95 0.35 1
    connect /geo/lit/warm /obj/windows-warm/geometry
    add geo
    name windows-dark
    roughness 0.08
    connect /geo/lit/dark /obj/windows-dark/geometry

Its `glass` input is the `glass` of a building, a row, a window or any
part that gives one: a mesh, or meshes merged and drawn at many places,
each taken where it stands at its nearest level of detail. Triangles
that share corners are a pane; panes whose middles are within `reach`
of each other and that face the same way are one window (0: each pane
by itself). `share` of the windows are lit, `cool` of those with
`coolColor`, the white of a screen, and the rest with `warmColor`, the
light of a lamp; some are dimmer than others, by as much as `dim`.
`lit` is the lit glass in the colours of its light, `warm` and `cool`
the same in two parts, since an object has one `emission`, and `dark`
is the rest, its colours as they were. Every triangle of the glass is
in `lit` or in `dark`. Which windows are lit is settled by `seed` and by
where each window is, so the same windows are lit when more buildings
are added, and at every frame. The objects that draw them take the
position of the object that draws the building. Glass that is not
geometry of meshes, or a number out of range, is an `invalid-geometry`
error.

**Rows.** `buildingRow` stands a building on every lot. Its lots are
`points`: each a place, or an object with a `position` (the middle of
the lot), `side` (the way its front looks along the ground; +z, left
out) and `lot` (its width and depth; `lot` wide and as deep as the
building and its setback, left out). Without `points` it is `count` lots
side by side along x about the origin, their fronts on the x axis,
looking toward +z.

It has `variety` plans, the first of the first kind in `kinds`, the
next of the next, each with a seed of its own. Lots are built on a run
at a time, as a builder did: from 1 to `run` lots side by side get
houses to one plan, no run to the plan of the run before, and in six
runs of ten the houses of a run are each the mirror of the one beside
it (their `flip`). Every house then has one of `histories` lives (its
`history`), which gives it paint and a back of its own, and never the
life of the house beside it. So neighbours of one builder share their
floor heights, bays and cornice line, and differ as their owners made
them; no two neighbours are the same house. With `run 1` and
`histories 1` each lot has a plan of its own, a plan is one house, and
no two neighbours have the same plan. A building
is as wide as its lot less `gap` and `depth` deep, or as deep as its lot
leaves. Its front wall stands `setback` behind the front of the lot;
with −1 that is as far as the longest steps among the row's buildings
reach, so the walls are in one line and no step is on the sidewalk.
`params`, `parts`, `colors`, `paint` and `floors` are given to every
building as `building` takes them: `kinds ["edwardian"]` with
`params {"shop": 1, "awning": 1.1}` is a street of shops, a shop front
and an awning under every bay and the flats over it.

**Lots.** With `ground lots` a row lays out the ground of its lots and
gives it as `ground`, apart from the houses: `geometry` is the same with
it or without. Without `points`, `yard` is how deep the open ground
behind each building is; a point's lot has what its own depth leaves.
In front, from the lot's front to the wall, is paving, with a darker
slab scored across for each garage, a joint on each side line and, on
six level lots in ten where there is room, a bed at the wall's foot between
the steps and the garage. Where the wall stands more than 2.2 back from
the lot's line, most lots have a garden there instead, out to the
line, in whatever the steps, the driveway and the way to a door at the
level of the paving leave: a kerb or a low wall round soil, taller
shrubs along the house, a clipped hedge or a few low ones along the
front, and a lawn or more shrubs between. Where the paving leans the
garden does not: it is level, as high as the paving's high side, and its
wall goes down to the paving on the low side, so up a hill the gardens
step. Behind is a paved place at the back wall and
then, by the lot: all paving; grass; grass with a path of slabs; or
gravel; and in most yards a bed along the back. Grass is a mesh of its
own marked `surface: 'grass'`. A fence stands on the line at each
lot's right from where both it and its neighbour have left off
building (no fence is wanted beside a wall), on its left where no lot
stands against it, and along its back. Each is a `fence` of boards,
from 1.5 to 1.95 high and of one of six woods, by its line and not by
its house; between a higher lot and a lower it stands on the higher.
With `detail lod` a fence is a plain slab from `near`.

A point may have `slope`: how much the street rises in a metre along
the lot's front, toward the lot's right as one faces it (from −1 to
1). The paving in front is then level at the wall and leans to meet the
sidewalk at the lot's line, closed down to the ground at each side;
steps stand level on a footing down to it, a low retaining wall darker
than the paving under a coping that stands out past its face; and no bed
is planted.

`drives` is a point for each garage, at the lot's front in the middle
of the garage's slab, with `side` (the way the lot looks) and `width`.
A street drops its curb there.

Each different building is one `instances` value in `geometry` and one
in `glass`, drawn at every lot it was given. With `detail lod` each has
its three levels (`full`, `panels` from `near`, `mass` from `far`, whose
glass is windows drawn on a sheet), grouped by squares of ground `cell` wide; with
another `detail` each is that one level. Each plan, life and hand of each size of lot is a different building,
made when a lot asks for it; a row makes no more than 192.

**One part, many places.** `instances "on"` (on `buildingGrammar` and
`building`) makes each part once and lists where it goes: a part of
one size put in three places or more is an `instances` value inside the
merged `geometry`. What is drawn is the same; what is stored and sent
to the graphics card is less, by a tenth for a house whose parts are
all different sizes and by three quarters for a warehouse of one window
repeated. Each such part is a draw of its own, so it suits a few large
buildings better than a street of small ones.

**Walls as images.** `buildingGrammar` and `building` take `surfaces`.
With `mesh` a boarded or brick wall is a strip of mesh for every board
or course. With `image` every `siding` piece is one flat piece
drawn with a small image that repeats, and brick has its upright
joints. `geometry` is then a merge: the building's mesh, and one more
mesh for each image, with `uvs` and an `image`
(`{ width, height, pixels, repeat }`, as the plant nodes make). The
pieces and `points` are the same. A brick house is a third of the
triangles. `@constructive-3d/threejs` draws the images; a renderer that does not
shows those walls white, which is why `mesh` is the default.

A solid pushed out of a wall by `extrude` leaves out the face against
the wall, and parts leave out the faces nothing can see.

**Lots of any shape.** `footprint` on `buildingGrammar` and `building`
is the lot's outline: `[x, z]` corners on the ground, 3 to 200 of them,
in either order round. It must not cross itself. The lot is then where
its corners are (a plain lot is centred on the node), and its front is
its edge at the greatest z.

A lot with courtyards is a list of outlines: the lot first, then up to
16 courtyards, each inside the lot and clear of its edge and of the
others: `[[[0,0],[20,0],[20,20],[0,20]], [[6,6],[14,6],[14,14],[6,14]]]`.
A courtyard's walls face into it. In a rule's `comp` each is a `court`,
or with no entry for that a `side`. The top of the mass and every roof
leave the courtyard open, and `inset` widens it as it narrows the lot.
See [the courtyards example](examples/courtyards.c3d).

```constructive-3d
add /geo/lot footprint
set plan L
set width 30
set depth 24
add /geo/b building
set kind warehouse
set fronts all
connect /geo/lot/footprint /geo/b/footprint
```

`extrude` stands the outline up as a solid. `comp` then gives a wall
for each edge, each a flat face as wide as its edge that splits as any
wall does, and a `top` and a `bottom` with the outline's shape. A wall
is `front`, `back`, `left` or `right` by the way it faces, so an L has
two fronts: its front and the wall in its corner. `fronts all` calls
every wall a front, for a building that stands free; `fronts one` only
the wall that faces forward most, for one door. A solid with an outline
is split along `y` only (into floors), `size` stretches the outline
with the box, and `inset` draws it in. `slope` and `bay` need a box.
`detail mass` is the outline standing, not the box round it.

A `roof` on a top with an outline is made to the outline, and the
node takes one itself: `footprint`, a list of `[x, y]` corners, as a
prop or an input.

The roof is the outline's straight skeleton (Aichholzer et al. 1995).
Every edge moves inward at the same speed, staying parallel to itself.
The strip an edge sweeps is one face of the roof, and a point's height
is `distance the edge has moved * tan(pitch)`: with `d` the distance
from a point to the line of the edge that reached it first,
`height = d * tan(pitch)`. Where two strips meet is a hip, a valley
or a ridge. The outline changes at two kinds of moment: an edge
shrinks to nothing, or a corner runs into another edge and cuts the
outline in two, each half then shrinking by itself.

| Roof | How it is made |
| --- | --- |
| `hip` | The skeleton as it is. `overhang` starts the edges that far outside the walls, and so below their tops. |
| `gable` | The same with some edges standing still: such an edge's face is an upright wall (Held and Palfrader 2016). They are the short ends of the outline's wings: an edge shorter than both its neighbours with a square corner or sharper at each end. With none (a square), or with `ridge` given, the edges that run across the ridge. |
| `mansard` | The skeleton at 70 degrees, stopped at `rise`, with what is left of the outline as a flat top. |
| `flat` | The outline, with the `parapet` round its edge: a wall 0.22 thick whose top is the strip the outline sweeps in moving in that far. |
| `shed` | One plane over the whole outline, climbing from its furthest point forward, with each wall carried up to meet it. `overhang` carries the plane on that far past every wall, and into a courtyard; its low edge is level with the wall top. |

Round a courtyard every roof does the same from both sides: a hip or a
gable slopes down to eaves round the court as well, a mansard is steep
to both, a flat roof has its low wall round the court, and a shed's one
plane is cut through.

Over an outline, `dormers` is how many stand on each slope that looks
out of the building, where the slope has the room for them at the depth
they reach: a short slope gets fewer or none, a hip's ends get them when
they are wide enough, a gable end that stands gets none, and no dormer
looks into a courtyard.

The package exports the skeleton
as `skeleton(loops, { weights, from, until })`, with `tidy` and
`triangulate(outline, holes)`. A hole is a loop that runs clockwise.
Two courtyards whose roofs meet each other and the outer roof at the
very same moment are not dependable: give one a slightly different
size.

See [the lots example](examples/lots.c3d).

**A kind on a lot it was not written for** still builds. A shape
squeezed to nothing, or given a size below zero by a rule's arithmetic,
is dropped with everything it would have made. A piece too small for
its part (under 0.3 either way) is a plain panel. Fixed parts of a
split that do not fit shrink alike. So a tower on a 4 m lot loses its
setbacks, and a row house too narrow for its steps has a blank wall
there, and neither fails. What a kind stands on its roof (a chimney, a
glass room, a smaller box, a tower's crown and mast) is put there with
`place`, so on a lot with a notch or a courtyard it is still on the
roof. A tower's setbacks are the lot drawn in with `inset`, so they
follow its shape, and stop where the lot is too narrow to draw in.

#### Cities

`@constructive-3d/cities` makes a city on a hill as one node, `city`:
land with a slope and hills of its own, a road graded over it, level
lots along the road and a house on every lot. Every kind is pictured,
with its numbers, in [the catalogue](cities/README.md).

    add /geo/hill city
    set kind switchback
    add geo
    name hill
    connect /geo/hill/geometry /obj/hill/geometry

A city is centred on the origin, `width` along x and `depth` along z,
with the low side of its land toward +z. It is worked out in four
steps, each from the one before, and the same `seed` gives the same
city.

**The land.** Its height at a place is `fall × (0.5 − z / depth)`, a
slope that climbs from the front to the back, and on it two octaves of
gradient noise, `rise` high with crests `long` apart.

**The road.** Its route is the plan of the kind (`plan`): `switchback`,
`runs` straight runs each `run` long and `apart` from the next, joined
by half circles, the first coming in from the edge of the land and the
last going out to it; `crescent`, one curve across the land that swings
`bow` from side to side; `climb`, straight up the land along z, swung
by `bow`. A `route`, a list of 2 to 400 places `[x, z]` or `[x, y, z]`,
takes the plan's place; its corners are cut three times, so each is a
curve. The route is taken a metre at a time. The road's height at each
metre is the land's there, averaged along the route, and then held so
that no metre climbs or falls more than `grade`: where the land is
steeper the road leaves it. `road` is what is driven on, and `parking`
(`both`, `left`, `right`, `none`) says which sides are parked on: the
street is `park` wider from curb to curb for each, so a street with
parked cars keeps its lanes clear and one without is not left too wide.
Where one side is parked on, the paint down the middle keeps to the
middle of what is driven on. The street is level across,
with a sidewalk `walk` wide and `curb` high each side (`walk 0`: none)
and a wall down from the back of each. `lines` is the paint down its
middle: `double`, `dashed` or `none`.

**The lots.** Along the back of each sidewalk (`sides`: `both`, `left`
or `right` of the route) one lot follows another, each `lot` wide and
`plot` deep, level at the height of the sidewalk at its middle, with a
slab under it, from the house's front wall back, down into the land. A lot is left out when its front
would be shorter than `lot` by more than 0.6 (inside a bend), when any
of it would be nearer the road's middle than the back of the sidewalk,
when it would lie over a lot already placed, or when it would come
within 2 of the land's edge.

**The land again.** Within a cell and a half of the road and its
sidewalks, and of every lot, the land is 0.3 under them (under the
lowest, where two meet). From there it runs back to its own height over
`bank`. `cell` is how far apart its heights are; `grid` gives them as
they were left, `{ extent, columns, rows, heights }`, the form
`ground`'s `relief`, `drape`'s `heightfield` and `scatter` take. Its
mesh is coloured `grass`, `dry` in patches and `earth` where it is
steep, is marked `surface: 'grass'`, and has a wall of earth round its
edge. With `land none` it is left out of `geometry`.

**The houses.** `buildingRow` stands a house on every lot: `houses` is
its `kinds` (the four painted houses of San Francisco, left out),
`house` its `depth`, and `gap`, `variety`, `detail`, `near`, `far`,
`params`, `parts`, `paint`, `floors` (0: as each kind has them) and
`houseColors` (its `colors`) are passed to it. It lays out the lots too
(`ground lots`), given as `yards`, and every lot has its `slope`, so
the paving in front of a house meets the sidewalk as it climbs. Where
the row has a garage (`drives`) the curb is dropped to 0.15 of its
height across the driveway and 0.25 beyond each side, with a flare of
0.7 back up to the whole curb, and the sidewalk ramps up from it over
0.9 (or 0.6 of its width). No tree, lamp or parked car is given a
place in a driveway.

| Output | What it is |
| --- | --- |
| `geometry` | The land, the street, the lots and the houses, merged. |
| `glass` | The houses' windows. |
| `land`, `streets`, `yards`, `houses` | Each alone: the land; the road, sidewalks and slabs; the ground of the lots, with their fences; the houses without glass. |
| `lots` | Points: the middle of each lot, with `side` (the way its front looks) and `lot` (its width and depth). |
| `sites` | Points: the middle of each house as the row stood it, with `side`. |
| `trees`, `lamps` | Points in the sidewalk by the curb, `trees` and `lamps` apart along each side (0: none). A lamp has `tangent` and `side` so that `copy` with `orient horizontal` turns its +z to the road. |
| `parking` | Points at the curb, one for each space 6.1 long that `cars`, a share from 0 to 1, fills: `tangent` along the road as it climbs, on the right-hand side of its own way, and `side` to its right. |
| `route` | `{ primitive: 'curve', vertices }`: the middle of the road at its height. |
| `grid` | The land's heights. |

Every point of `lots`, `sites`, `trees`, `lamps` and `parking` has
`attributes`: `seed`, a whole number from 1 to 999,983 of its own;
`station`, how far along the route it is; `way`, 1 on the left of the
route and −1 on its right. `lots` and `sites` have `height`, the lot's
level, and with `parking` `slope`, the road's rise for a metre along it
there. `sites` have `width` and `depth`, the house's.

A setting out of its range, a plan that does not fit its land, or a
`route` that is not a list of places is an `invalid-city` error that
names the node and the setting.

With these, `copy` with a `type` (see "Copy to points") makes the
houses, cars and trees of a city each from the data of its place:

    add /geo/lots attributeRandom
    set seed 3
    set attributes [{"name": "kind", "type": "choice", "choices": ["victorian", "edwardian"]}]
    connect /geo/hill/sites /geo/lots/points
    add /geo/houses copy
    set instances on
    set type building
    set bind {"seed": "seed", "kind": "kind", "width": "width", "depth": "depth"}
    connect /geo/lots/points /geo/houses/points

#### Heightfields and draping

`heightfield` takes a grid as JSON (by prop or input) and emits that
same serializable grid as `heightfield` plus an indexed `mesh` descriptor
as `geometry`. The grid contains:

- `columns` and `rows` (integers ≥ 2), and `heights` (one finite scene Y per
  sample, row-major, with X changing fastest).
- Either `origin: [x, z]` and `spacing: [dx, dz]` (positive), or
  `extent: [minX, minZ, maxX, maxZ]` at the first and last sample centres.
  Columns advance toward +X and rows toward +Z. All coordinates are in
  the same projected scene frame, in metres. The host fetches, decodes,
  reprojects, and converts heights to the scene's vertical datum as needed;
  the node never fetches data or interprets geographic degrees.
- Optional `noData` (one boolean per sample; `true` marks a missing sample
  even though its stored height is finite). Any triangle touching a masked
  sample is omitted, as are samples not used by any rendered triangle.
  `nodata` is also accepted; if both masks are present, either can mark a sample missing.
- Optional `window: [firstColumn, firstRow, lastColumn, lastRow]` (inclusive
  zero-based indices). Only cells between these samples are rendered and
  queryable. Any samples outside the window are available as a normal halo.

Use local scene coordinates for projected grids. Three.js stores mesh
positions as 32-bit floats, so nearby samples can collapse if you pass
large absolute eastings or northings directly. Before building the graph,
choose one nearby projected origin `[easting0, northing0]` and use
`x = easting − easting0`, `z = northing0 − northing`. For example, with
origin `[500000, 5000000]`, the projected point `[500000.25, 4999999.75]`
becomes scene XZ `[0.25, 0.25]`. Use this same frame for every tile
origin or extent, draped feature, height query, and camera.

Each cell's diagonal runs from its low-X, low-Z corner to its high-X,
high-Z corner. Triangles face +Y, normals are normalized area-weighted
sums of incident valid faces, and UVs use `u = x / 4`, `v = −z / 4`.
Adjacent tiles must have matching samples (positions, heights and masks)
along the shared edge. Give both tiles a one-sample halo across that edge
to make their normals match as well; tiles at different resolutions are
not stitched. A tiled renderer can drape a feature spanning tiles against
the corresponding unwindowed grid.

`heightSample` takes scene-space XZ and returns a scalar Y on the
rendered triangle, not a bilinear grid sample. On an edge shared with a
hole, any incident rendered triangle supplies the height. A query outside
the window or without an incident triangle fails with `missing-height`.
Connect its `height` to `extrude.base` for a building at a sampled scalar
base, still with vertical walls and a flat roof.

`drape` takes either a single `feature` or a list of `points`, by
prop or input. A single feature has one of these forms:

| `kind` | Required field |
| --- | --- |
| `point` | `position`: one XYZ vertex |
| `curve` | `vertices`: two or more ordered XYZ vertices (repeat the first to close) |
| `ribbon` | `sections`: two or more ordered pairs of XYZ vertices, one pair of corresponding edge points per section |

The output `feature` preserves IDs, other metadata and ordering, with
each Y replaced by the terrain height plus `offset`. Curves and ribbon
edges insert samples at grid edges and triangle diagonals as well as
subdividing to the maximum horizontal `spacing` (positive metres).
Ribbons share corresponding sample parameters on both edges; their mesh
interior spans between those edges and does not conform to the terrain.
Polygon interior draping is not supported. `geometry` can drive an
`add geo` object as a point marker (`points` descriptor), line (`curve`),
or strip (`mesh`). A missing sample along a point, curve or ribbon edge
fails with `missing-height`; paths are never bridged over holes.

For `points`, supply an array of XYZ tuples or point objects with a
`position` XYZ tuple. A wrapper with a `points` or `samples` array is
also accepted. The `points` output is an array in input order; each
element keeps its shape and metadata (such as frame axes, scale and
attributes), with only its Y coordinate replaced. `geometry` contains
the projected positions as a `points` descriptor, and `feature` is
`{ kind: 'points', points }`. An empty list is valid; in single-feature
mode the `points` output is empty.

By default each point uses the rendered terrain height at its XZ
position. A positive `footprintRadius` (metres) instead uses the lowest
rendered height within the horizontal disk of that radius, including
interpolated positions on triangles. The center must still lie on a
rendered triangle; otherwise the node reports `missing-height` with the
point's index. Terrain outside the grid window or inside NoData holes
does not contribute to the minimum. `offset` is added after sampling.
`spacing` is only used for curves and ribbons.

In `@constructive-3d/core`, `new Heightfield(grid)` exposes `mesh()` and
`sampleHeight(x, z)` (returns `null` on a miss). The host helper
`drapeFeature(field, feature, { spacing, offset, onMissing })` shares the
same sampling; `onMissing: 'omit'` returns `null` for the affected feature
instead of throwing. See [terrain.c3d](examples/terrain.c3d) for the
scene wiring.

#### Projection maps

Use `projectionMap` when drawing in two dimensions rather than
specifying scene XYZ vertices. Set `drawing` to a `point`, `curve` or
`ribbon` in the same format as `drape`, but write each vertex as a
finite pair `[a, b]` instead of a triple. Repeat the first vertex to close
a curve. The drawing can also come from the `drawing` input.

A drawing vertex is placed at `origin + a * u + b * v`, where the plane's
axes `u` and `v` must be independent. With no plane, pairs are scene
`[x, z]) and the direction is −Y. A plane with three XZ pairs can shift,
rotate, or scale the drawing in XZ. Connect one surface:

- **`heightfield`** — wire the numeric grid from `heightfield.heightfield`.
  It uses the default or XZ-pair plane and queries Y on the rendered
  triangle, as in `drape`. Default `spacing` is the smaller grid step.
- **`target`** — wire a procedural `geometry` output. Indexed and
  non-indexed meshes, solid geometry primitives, transforms and merges
  are supported. Lines and points do not contribute triangles. With
  no plane or an XZ-pair plane, rays start on the near side of the entire
  target, in the direction of `u × v`. For a plane placed in 3D use XYZ
  triples for `origin`, `u` and `v`, e.g.
  `set plane {"origin":[0,10,0],"u":[1,0,0],"v":[0,0,1]}`.
  Rays start at the placed vertices and travel along the normalized
  `u × v`. The nearest forward triangle wins, regardless of winding;
  surfaces parallel to the ray and hits behind the plane are ignored.
  A planar triangle index is reused for an unchanged target and plane.
  Paths split at projected triangle boundaries and nearest-surface
  switches. A jump in depth inserts coincident planar vertices at the two
  depths instead of a ramp. A nearer hit at an isolated contact, such as
  a triangle tip, is kept whether or not the contact is a drawing vertex.
  When both edges of a ribbon jump at the same section, the projected
  feature keeps the nearest hit on each edge as a pair. For opposing
  jumps, the step faces and adjoining strip faces share a vertex at the
  crossing, so the step does not overlap or open a seam when deformed.
  Set `spacing` to also subdivide paths by a maximum distance on the
  drawing plane.

Any missed point or uncovered part of a curve or ribbon edge fails
with `missing-height`; paths do not bridge holes. `offset` is measured
toward the ray origin (+Y for heightfields). Both `offset` and `spacing`
are in scene units. The XYZ `feature` preserves metadata and `geometry`
can drive an `add geo` object. The node projects line and ribbon edges,
not filled polygon interiors. See
[projection-map.c3d](examples/projection-map.c3d) for shared terrain
and mesh target wiring.

#### Facade projection

`project` uses the same mesh projection as `projectionMap`
with an explicit 3D plane and a curve drawing. Connect the massing's
`geometry` to `target`. Set `plane` to finite XYZ triples `origin`, `u`
and `v`; the axes must be independent. Place the origin in front of
the facade and orient `u × v` toward it. The drawing is a
`{"kind":"curve","vertices":[[a,b],…]}` object with at least two finite
pairs, supplied via `drawing` or its input. Repeat the first vertex to
close a polyline; use one node per separate polyline.

The nearest forward surface wins. The output follows facade facets,
including changes in depth, and reports `missing-height` instead of
bridging a hole. Optional `spacing` subdivides the line in the drawing
plane; a positive `offset` displaces it toward the ray origin so it can
be drawn over the surface. Both are in scene units. The resulting XYZ
`feature` preserves drawing metadata and `geometry` is a `curve`
descriptor. See [facade-projection.c3d](examples/facade-projection.c3d)
for a line wrapping a bay.

#### Profile sweep

`sweep` places the same 2D profile at each sample of a 3D polyline,
then joins corresponding edges into triangles. Supply `path` and `profile`
as JSON props or connect them as inputs. The path may be an array of
`[x, y, z]` points, a `{kind: "curve", vertices: [...]}` feature, or a
`{primitive: "curve", vertices: [...]}` geometry descriptor (both curve
forms are available from `drape`). The profile is an array of `[u, v]`
points. Both use scene metres. For example:

```constructive-3d
add geo
name rail
add /geo/rail sweep
set path [[0,1,0],[0,1,4],[2,2,7]]
set profile [[-0.15,-0.1],[0.15,-0.1],[0.15,0.1],[-0.15,0.1]]
connect /geo/rail/geometry /obj/rail/geometry
```

Consecutive duplicates are ignored. A path sample is also treated as a
duplicate if its distance to the preceding retained sample is at most
10⁻¹² times the longest input segment. An open path needs at least two
points; a closed one needs at least three. By default, repeating the first
point at the end closes the path; `set closed true` joins the last point to
the first without requiring a repeat. A closed profile (the default) needs
at least three points and must enclose an area. Either winding works; a
repeated first point at the end is optional and does not add an edge.
Use `set profileClosed false` for an open strip with at least two points.
Angles that reverse the path direction at a vertex are rejected with
`invalid-geometry`, as are malformed points and insufficient point counts.

The endpoint frames follow the first and last segments; interior frames
follow the angle bisectors. At the first point, the profile's v-axis is
scene +Y projected onto the section plane (or +Z for nearly vertical
paths), and u × v points along the path. Rotation-minimizing frames
transport the section with double reflection; on a closed path the
remaining twist is distributed by distance along the loop. The mesh is
uncapped and does not resolve intersections at tight corners.

The output is an indexed `mesh` descriptor with shared smooth normals.
UVs follow distance along the profile and the path respectively, at one
tile per 4 metres, with matching normals on both sides of each UV seam.
See [sweep.c3d](examples/sweep.c3d).

#### Terraforming

`terraform` applies an ordered array of edits to a height grid and
outputs a new `grid` without changing the source. Wire that output to
`heightfield.grid` for rendering and wire the resulting `heightfield`
output to `heightSample` or `drape`. The same grid can also feed
another `terraform` node. See [terraform.c3d](examples/terraform.c3d)
for a terrain with a draped trail.

Each edit has `op`, `x`, `z`, and `radius` (the brush center and radius
in scene metres), plus optional `strength`, `targetHeight` (scene Y in metres),
`shape`, and `falloff`. For example:

```text
add /geo/sculpt terraform
set edits [{"op":"raise","x":10,"z":20,"radius":8,"strength":2},{"op":"level","x":12,"z":20,"radius":3,"targetHeight":5,"falloff":"flat"}]
```

| Operation | Effect at a valid sample |
| --- | --- |
| `raise`, `lower` | Add or subtract `strength × weight`; the default strength is 1 metre. |
| `level` | Blend toward `targetHeight`, or the nearest valid sample in the footprint (ties go to the first sample in row-major order). Default strength is 1. |
| `flatten` | Blend toward `targetHeight`, or the unweighted mean of valid samples in the footprint. Default strength is 0.5. |
| `smooth` | Blend toward the mean of each sample's valid 3×3 neighborhood, including itself, using heights from before the edit. Default strength is 0.5. |

Blend operations clamp strength to [0, 1] before multiplying by the weight.
The default `circle` shape uses Euclidean distance; `square` uses the larger
of the absolute X and Z offsets. For normalized distance `t = distance / radius`
within the brush, falloff is `smooth` (default, `(1 − t)²(1 + 2t)`), `linear`
(`1 − t`), `flat` (1), or `gaussian` (`exp(−4.5t²)`). Samples outside the
brush or marked NoData never change. Nonpositive radii and footprints with
no valid samples are no-ops. Edits can affect halo samples; the window,
placement, and masks are preserved.

In `@constructive-3d/core`, `applyTerrainEdit` and `applyTerrainEdits` return the
transformed grid. Their `WithBounds` variants also return the inclusive grid
indices changed by any edit, or `null` if none changed. The host helpers
leave non-finite source elevations untouched; use finite masked samples in
scene JSON. `applyTerrainEditInPlace` updates a host-owned elevation buffer
for interactive previews and returns just the changed bounds.

#### Curve offset

`offset` takes a curve feature, `{"kind":"curve","vertices":[[x,y,z],…]}`,
as a prop or input. `distance` is signed scene metres in the XZ plane:
positive goes to the left looking along the path with +Y up (travel along
+X offsets toward −Z); negative goes to the right. Each vertex keeps its Y.
Use two nodes with opposite distances for both sides.

Consecutive vertices with equal XZ are collapsed, keeping the first Y.
To close a curve, repeat the first vertex at the end; closure is detected
in XZ and the output repeats its first XYZ vertex. Open curves need at
least two vertices after collapsing duplicates, and closed curves need
at least three before the closing repeat. Invalid curves report
`invalid-geometry`.

Open endpoints move by the normal of their adjacent segment. Corners
are mitered unless the miter length divided by the absolute distance
exceeds `miterLimit` (finite and at least 1); those corners and exact
reversals bevel by emitting the two adjacent segment offsets in order.
Zero distance only normalizes duplicates and closure. This is a local,
linear-time polyline offset; it does not trim self-intersections or
remove loops in a large inset.

The immutable `curve` output retains feature metadata and can drive
`drape.feature` or another `offset.curve`. The `geometry` output
is a renderable curve descriptor. See [curve-offset.c3d](examples/curve-offset.c3d).

#### Curve resampling

`resample` samples a polyline at equal intervals of 3D arc length.
Supply the curve by prop or input as `{ kind: 'curve', vertices }` or
`{ primitive: 'curve', vertices }`, so either `drape` curve output
can drive it. The curve needs at least two finite XYZ vertices and
nonzero total length. Consecutive duplicate vertices are skipped.

Set exactly one of `count` (a positive integer number of intervals) or
`length` (a positive maximum interval length in metres). The length mode
uses at least one interval, rounding the total length divided by `length`
up (within floating-point precision), then spaces the samples evenly
rather than leaving a short last interval. Both endpoints are included,
so `count` intervals yield `count + 1` samples. Requests for more than
100,000 samples fail with `invalid-geometry`. A curve closed by repeating
its first vertex therefore includes that position twice.

With `loop true`, the sampler closes the polyline back to its first
vertex and emits one sample per interval without duplicating the seam.
`phase` offsets the samples by a fraction of the total length before
wrapping (default 0, one complete revolution per unit). Drive it as a
numeric input to move the samples along the curve. In loop mode samples
remain in index order across the seam; their distances wrap and all
segment junctions use the outgoing tangent. A nonzero phase requires
loop mode.

The immutable `geometry` output is `{ primitive: 'points', vertices, tangents, sides }`.
The two vector arrays align with the vertices. The unit tangent follows
the sampled segment in the direction of the curve; at a bend it uses the
outgoing segment, except at the last point, which uses the incoming one.
The unit side is horizontal and points to the right (tangent × scene +Y,
normalized); a vertical segment uses +X.

The immutable `points` output is an array of
`{ position, tangent, side, up, distance, index }` samples in curve order.
`position`, `tangent`, and `side` match the geometry arrays. The unit
`up` is the normalized cross product of side × tangent, so tangent,
up, and side form a right-handed frame for local +X, +Y, and +Z.
`distance` is the 3D arc length in metres from the first vertex;
`index` is the zero-based sample index. This array can be wired directly
to `copy.points`. Use `geometry` to render the sampled points:

```constructive-3d
add /geo/sample resample
set curve {"kind":"curve","vertices":[[0,0,0],[2,0,0],[2,0,6]]}
set count 4
add geo
name markers
connect /geo/sample/geometry /obj/markers/geometry
```

#### Point jitter

`jitter` moves and rescales points by seeded random amounts, for
example to vary spacing and size along a street before `copy`. It
accepts `points` in three shapes and returns the same shape on its
`points` output:

- a JSON array of `[x, y, z]` tuples or samples with `position`, the
  same items `copy` reads;
- an object with a `points` or `samples` array of those items, whose
  other fields are kept;
- points geometry `{ primitive: 'points', vertices }` with optional
  `tangents`, `sides` and `scales` arrays aligned with the vertices,
  such as the `resample` output.

All amounts are finite and non-negative. `x`, `y` and `z` bound the
world-axis offset; `along` and `side` bound the offset along the
point's normalized `tangent` and `side` vectors, which must be present
and nonzero on every point when that amount is nonzero. `scale` (less
than 1) bounds the relative scale change: each point's scale is
multiplied by a factor in `[1 - scale, 1 + scale)`. A sample's numeric
or XYZ `scale` keeps its type, and a sample without one gets the factor
as a number. A tuple stays a tuple unless `scale` is nonzero, when it
becomes `{ position, scale }`. Points geometry gets a `scales` array
when `scale` is nonzero. Other sample fields, such as `attributes` or
frames, are kept unchanged.

Each point's jitter depends only on `seed` and its zero-based index.
Let `h` be the `core:forEach` item seed for `seed` and that index:
with `low = seed >>> 0` and `high = floor(seed / 2³²) >>> 0`,
`h = mix32((low ^ imul(high, 0x9e3779b1)) + imul(index, 0x9e3779b1))`,
where `imul` is 32-bit integer multiplication and `mix32` is the integer
mix used by `rand` before normalization. For
channel `c` (`x` = 1, `y` = 2, `z` = 3, `along` = 4, `side` = 5,
`scale` = 6) let `r(c) = 2 * mix32(h + imul(c, 0x85ebca6b)) / 2³² - 1`,
a value in `[-1, 1)`. The new position is
`position + (r(1)·x, r(2)·y, r(3)·z) + r(4)·along·tangent + r(5)·side·side`
and the scale factor is `1 + r(6)·scale`. The `geometry` output is
`{ primitive: 'points', vertices }` of the jittered positions, so the
result can be rendered directly. Invalid points or amounts fail with
`invalid-jitter`, naming the point index where one applies. See
[jitter.c3d](examples/jitter.c3d).

#### Point attributes

`attributeRandom` and `attributeSet` write named attributes on
each point of a point set, so later nodes such as `copy` can read
them. Supply the points by prop or input as an array of XYZ positions
or `{ position, ... }` samples (such as the `resample` or
`jitter` `points` output), as `{ points }` or `{ samples }` wrapping
that array, or as points geometry
`{ primitive: 'points', vertices, tangents?, sides?, normals?, scales? }`,
whose aligned arrays become the `tangent`, `side`, `normal` and `scale`
fields of the samples.

Both nodes return `points`, an immutable array of samples in input order
that keeps every input field and writes into each sample's `attributes`
object, and `geometry`, `{ primitive: 'points', vertices }` for display.
They return `lights` too: the same places as
[lights seen from far off](#lights-seen-from-far-off).
Each entry of `attributes` names an attribute matching
`[A-Za-z_][A-Za-z0-9_]*`. The names `position`, `attributes`, `index`
and `total` are reserved, and a name that is also a top-level sample
field (for example `tangent`) fails, because readers check top-level
fields first. Entries run in order; a later entry overwrites an existing
attribute of the same name. Invalid props or points fail with
`invalid-attribute`. An empty point set returns empty outputs.

`attributeRandom` entries are one of:

| Entry | Value |
| ----- | ----- |
| `{"name","type":"number","min","max"}` | `min + u × (max - min)`, with finite `min <= max` |
| `{"name","type":"integer","min","max"}` | `min + floor(u × (max - min + 1))`, with safe integers `min <= max` |
| `{"name","type":"choice","choices","weights"?}` | The first choice whose cumulative weight exceeds `u × sum`; any finite JSON values |

| `{"name","type":"choice","choices","sizes","within","weights"?}` | A choice that fits: `sizes` is a number per choice and `within` names a number on the point; only choices whose size is no more than that number are drawn from, by their weights, and where none is small enough the smallest is taken |

`weights` defaults to 1 per choice; weights are finite and nonnegative
with a positive sum, and a zero-weight choice is never picked. With
`sizes` and `within`, a car is chosen for a parking space by the length
of the space: `"sizes": [4.2, 4.8, 5.5], "within": "length"`. The draw
`u` in [0, 1) depends only on `seed`, the point index and the attribute
name, so reordering entries or adding another attribute leaves existing
draws unchanged. The point key `p` is the `core:forEach` item seed for
`seed` and the point index, the name hash `h` is 32-bit FNV-1a over the name's
UTF-16 code units, and `u = mix32(p ^ h) / 2³²`.

`attributeSet` entries are `{"name","value"}`, which writes the same
JSON value on every point, or `{"name","expression"}`, which evaluates a
point expression for each point. Point expressions use the expression
language with `@name` reading a number attribute (top-level field first,
then `attributes`) and `@name.x`, `.y` or `.z` reading a component of an
XYZ vector such as `@position.x` or `@tangent.z`. `@index` is the
zero-based point index and `@total` the number of points. Attributes
written by earlier entries are visible to later ones. The constants
`$PI`, `$TAU` and `$E` are available; time variables (`$F`, `$T`, `$FPS`,
`$NFRAMES`) and channel references are not, because geometry nodes are
evaluated from their props and inputs alone. Reading a missing or
non-numeric attribute fails. `@` references are a syntax
error in other expressions.

```constructive-3d
add /geo/sample resample
set curve {"kind":"curve","vertices":[[0,0,0],[40,0,0]]}
set count 8
add /geo/lots attributeRandom
set seed 7
set attributes [{"name":"floors","type":"integer","min":2,"max":6},{"name":"roof","type":"choice","choices":["flat","gable"],"weights":[3,1]}]
connect /geo/sample/points /geo/lots/points
add /geo/heights attributeSet
set attributes [{"name":"height","expression":"@floors * 3 + @distance / 10"}]
connect /geo/lots/points /geo/heights/points
```

#### Point filtering

`pointFilter` accepts a point array (or an object with a `points` or
`samples` array), with each point either an XYZ triple or a sample with an
XYZ `position`. It returns an array of surviving points without changing
their order or sample fields.

The optional `obstacle` is a curve (either `kind: 'curve'` or
`primitive: 'curve'` with `vertices`) or a ribbon (`kind: 'ribbon'` with
paired `sections`, as in `drape`). All tests use XZ distance, ignoring
height. Points on or inside the ribbon's projected strip are dropped even
at zero clearance. Otherwise a point is dropped if its distance from the
obstacle is less than `clearance`. Without an obstacle no clearance test runs.

After clearance, points are considered in input order. With positive
`overlapRadius`, each point is treated as a disk of that radius and dropped
if it overlaps a disk already kept. Rejected points do not block later
points, and disks that just touch are kept. Zero radius disables overlap
filtering. Both distances must be finite and nonnegative.

#### Procedural noise

`noise` samples a deterministic, continuous two-dimensional gradient
field at `x`, `z` in scene metres. `algorithm` chooses `perlin` (square
lattice) or `simplex` (triangular lattice). The safe integer `seed` is
reduced modulo 2³². `frequency` is the base lattice frequency in cycles
per metre; `amplitude` is a nonnegative bound in metres. There are 1–32
`octaves`: each successive octave multiplies the frequency by
`lacunarity` and the weight by `persistence`. Frequency and lacunarity
must be positive, and persistence must be in [0, 1]. The weighted sum
is divided by the sum of weights, then scaled by amplitude, so `value`
lies in [−amplitude, +amplitude]. Zero amplitude gives zero everywhere.
Driven inputs override the corresponding props.

With a `mesh` descriptor connected to `geometry`, the node also
returns a new mesh with the field value at each original vertex's XZ
coordinates added to its `axis` (`x`, `y`, or `z`; default `y`).
Coordinates are sampled before any receiving object transforms.
Indices, UVs, and smoothing are preserved; any supplied normals are
discarded so the renderer computes them from the displaced mesh.
The scalar `value` is independent of the mesh. With no connected mesh,
the `geometry` output is an empty merge.
