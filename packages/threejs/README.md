# @constructive-3d/threejs

Draws the immutable frame snapshots produced by `@constructive-3d/core`. Core owns
channels, expressions, timed edits, and transforms. This package uses the
snapshot's world matrices directly for non-camera objects.

```ts
import { compileScene } from '@constructive-3d/core';
import { Constructive3DPlayer } from '@constructive-3d/threejs';

const compiled = compileScene({ path: 'scene.c3d', text }, { readFile, frameCount: 120 });
if ('diagnostics' in compiled) throw new Error(JSON.stringify(compiled.diagnostics));

const player = new Constructive3DPlayer(compiled.value, { canvas, loop: true });
player.play();
// Later: player.pause(), player.seek(60), player.step(-1), or player.stop().
// On teardown:
player.dispose();
```

Pass a canvas (including an `OffscreenCanvas`), or supply a Three.js renderer
or any compatible `render(scene, camera)` implementation. The player disposes
only a renderer it created. Choose a snapshot camera by canonical path or
pass a host camera for an editor view. By default it renders with the first
visible snapshot camera. A supplied scheduler can drive playback without
browser animation frames.

`Constructive3DViewControls` adds mouse, trackpad and keyboard navigation to a player:

```ts
const controls = new Constructive3DViewControls(player, canvas, { fly: false });
// Later: controls.frameScene(), controls.reset(), controls.dispose().
```

By default (`DEFAULT_VIEW_BINDINGS`): drag or Option/Alt-drag orbits;
Shift-drag, Option-Shift-drag, right-drag, middle-drag or a two-finger drag
pans; Option-Cmd-drag (Alt-Ctrl elsewhere), the wheel or a pinch zooms;
W/A/S/D fly and Q/E go down and up; F frames the visible scene; R resets.
Turn a group off with `orbit`, `pan`, `zoom`, `fly`, `frame` or
`reset: false`, or rebind it with `bindings`, which replaces the defaults of
each action or drag mode it lists (`[]` unbinds):

```ts
new Constructive3DViewControls(player, canvas, { bindings: {
  keys: { forward: ['ArrowUp'], reset: [] },
  drag: { orbit: [{ button: 2 }], pan: [{ button: 0, shift: true }] },
} });
```

Keys go to the canvas, which becomes focusable,
unless you pass `keyTarget` (e.g. `window`). The first gesture copies the
scene camera into `controls.camera` and renders through it with
`player.setViewCamera`, so playback keeps animating the scene without moving
the view; `reset()` returns to the scene camera. `getView()` and `setView()`
carry the view across a replaced player.

`renderFrame` and `seek` return core's result; a diagnostic leaves the last
drawn frame unchanged. Playback stops at the final frame unless looping is
enabled. Loops require a configured frame count. `setFps` changes playback
speed only, not the scene's evaluation clock. Use `onFrame` and
`onDiagnostics` to observe playback.

For live Web Audio channels, create a `WebAudioChannelSource` from an audio
file (`fromFile`, `fromAudioBuffer`, `fromMediaElement`) or microphone
(`fromMicrophone`, `fromMediaStream`), declare its `ports` in
`compileScene(..., { liveChannels: { music: audio.ports } })`, and pass
`liveChannels: { music: audio }` to `Constructive3DPlayer` (or `setLiveChannel`).
It feeds `loudness`, `bass`, `mid`, `treble`, `onset`, and `travel` (plus
optional custom frequency bands) into `/ch/<name>/*`, and can record them
to a Tier-1 JSON channel table with `toChannelTable()`.

If you already have a snapshot, use `Constructive3DThreeScene.applyFrameSnapshot` and
render its `scene` yourself. Cameras use the snapshot's evaluated position,
direction, and up to form a rigid view without rig scale or shear.
Authored lights use linear RGB, intensity, and kind-specific snapshot fields.
Rectangular emitters use four one-sided light samples on Phong surfaces without
shadows, or one centered, full-intensity sample with shadows to limit shadow
sampler use. Shadow softness maps to an approximate PCF filter width around the
scene bounds, not a physically traced penumbra.
Surface diffuse alpha controls opacity; Phong specular RGB and shininess are
mapped directly. Authored emission adds to the ambient-as-emissive RGB;
it does not illuminate other surfaces. Nulls and empty geometry do not draw.

Clouds cast their shade: the sun's light (the moon's, by night) on every lit
material is dimmed by the cloud between it and the light, from a map made
before each picture by `Constructive3DCloudShade` (`Constructive3DThreeScene`
keeps one). A custom material is shaded too if it includes three's
`lights_fragment_begin`.

`drawCloudCut(renderer, scene, camera, cut)` draws a cut through the scene's
layers of cloud to the canvas, white where the cloud is thickest: four numbers
for a level cut (height, middle x and z, half breadth), six for an upright one
(from x, z to x, z, and from a level up to a level). `constructive-3d render
--cloud-cut` uses it.

With positive `world haze density`, the renderer blends surfaces toward the
haze color by optical depth and approximates beam scattering inside each cone.
Scattering uses the authored color, anisotropy and height falloff instead of the
per-beam fade; zero density uses the original fade. It does not simulate
multiple scattering or cast volumetric shadows. `beam light on` also adds a
shadow-casting spot at the beam origin, with the beam's color, spread and length
controlling the spot. See `docs/examples/haze-beam.c3d`.

`Constructive3DPlayer` accepts `ambientOcclusion: true` for optional GTAO on a
`WebGLRenderer`, or `ambientOcclusion: { radius, strength, samples, resolutionScale }`.
Defaults are 1 scene unit, strength 1, 32 samples, and full resolution.
Set `resolutionScale: 0.5` to reduce GPU work at the cost of sharper contact edges.
Without a host override, the player and CLI use the frame's authored `ao`
settings. AO shades only ambient, hemisphere, and sky fill on opaque Phong
surfaces, not direct light, emission, the sky dome, or transparent objects.
Sun and authored shadows can be disabled with `shadows: false`, and hosts can
set `shadowMapSize` to a power of two from 256 to 8192.

The sun has one shadow map. Over a scene the size of a street it covers
the whole scene. Over a wider one it is laid about the eye each picture is
taken from: a circle `shadowReach` scene units in radius, most of it
before the eye, moved by whole texels so shadows do not crawl. Left out,
the reach is what keeps a texel of the map to 0.06 units (61 for a map of
2048, 123 for 4096); what is further off than that casts no shadow, and
whatever stands between the sun and the circle still shades it. `shadowReach: 0`
is one map over the whole scene, as it was. The CLI's `render` takes it as
`--shadow-reach`. A surface is held off its own shadow by a texel and a
half, as a length, whatever the depth of the map.

A cut-out image (a leaf, a spray of leaves) is a sheet among sheets, and
its shadow is looked up `sheetLift` (0.9) units toward the sun: leaves
nearer one another than that do not shade each other, so a crown is lit on
its sunny side to about that depth and shaded within and beyond.
Drawn small, a cut-out keeps its cover: each pixel is tested against a
number hashed from where on its own sheet it falls, so sheet behind sheet
closes up as a crown does, with no pattern across the picture. Its shadow
is drawn by the same test (`cutoutShadow(material)` is the material, set
as a mesh's `customDepthMaterial`), so shade is as thick as what casts it.

A mesh with an image and `imageShares` (one number to a corner, 0 to 1)
takes that much of the image at each place (`imageShare(material, mean)`):
less of it is the image's shade drawn toward its mean, and its relief
shallower. Bark is fainter on a tree's young limbs by it.

A mesh marked `shade: true` is the shade under a thing and not a thing
(`contactShade()` is its material): what is behind it is multiplied by
its colours, it writes no depth, and it casts no shadow. Stones and
twigs lie on theirs.

A mesh marked `facesAlike: true` is lit by its normals as given from
whichever side it is seen (`facesAlike(material)`): a blade of grass is
one sheet, and no darker from behind.

An `instances` value with `sink: [from, to]` is drawn shorter from the
first distance from the camera to the second, down to nothing
(`sinkAway(material, from, to)`): grass drawn only so far off sinks into
the ground and does not stop at a line.
Snapshot-based hosts can use `Constructive3DPresentation` for the
same options and call `dispose()` when done.

## Render plugins

`plugins` on `Constructive3DPlayer` or `Constructive3DPresentation` takes `Constructive3DRenderPlugin`s.
A plugin can restyle materials (`onMaterial`), prepare the scene
(`beforeScene`), replace the default sky, lights, haze or tone mapping
(`overrides`), and add post passes that share one HDR colour and depth target.
Four are built in:

```ts
import {
  createBloomPlugin, createDepthFogPlugin, createPhysicalSkyPlugin, createWaterPlugin, Constructive3DPlayer,
} from '@constructive-3d/threejs';

const player = new Constructive3DPlayer(compiled.value, { canvas, plugins: [
  createWaterPlugin(),        // animated ripples and reflection on every surface tagged `water`
  createPhysicalSkyPlugin(),  // scattering sky that follows the scene's `world` sun
  createDepthFogPlugin(),     // distance and height fog from the depth buffer, using `world haze`
  createBloomPlugin(),        // glow around pixels brighter than the threshold
] });
```

Post passes run in plugin order, so list fog before bloom to let lights glow
through the fog. Each factory takes options (`WaterPluginOptions`,
`PhysicalSkyPluginOptions`, `DepthFogPluginOptions`, `BloomPluginOptions`) and
rejects out-of-range values with a `RangeError`.

- **Water** matches the scene's `tag water` (or the `tag` option) rather than
  object names, and patches the surface's own Phong or physical material, so
  authored colour, textures and other plugins' patches keep working. Its clock
  is the snapshot's scene time unless you pass `time`.
- **Physical sky** replaces the default sky dome and its environment light and
  keeps the world's sun and fill lights. It lights the scene with a baked
  environment when `world sky lighting` is on, re-baked only when the sun moves.
- **Depth fog** replaces the per-material haze with one pass, so it also fogs
  materials supplied by a host or another plugin. It mixes in scene-linear
  light before tone mapping; set `sky` to fog the background too.
- **Bloom** thresholds in scene-linear light, so emissive surfaces and sun
  glints above `threshold` glow.
- **Section cut** (`createSectionCutPlugin`) applies per-material clipping
  planes (with optional `resolvePlanes` for multiple cut heights), fills
  exposed back faces of closed solids with a flat cap colour (`capColor` /
  `resolveCapColor`), and supports an optional world-space dash pattern
  (`resolveDash`), enabling and restoring `localClippingEnabled` automatically.
- **Outline** (`createOutlinePlugin`) renders eligible meshes into a
  nearest-filtered object-ID target (respecting clipping planes and skipping
  helpers, `@world` furniture, and faint transparent meshes) and composites
  crisp edges over the HDR beauty buffer. Use `resolveId` to group sub-meshes
  under one ID or return `null` to omit a mesh.
- **Studio lighting** (`createStudioLightingPlugin`) supplies a fixed
  hemisphere + directional rig and optional solid background while overriding
  `@world` sky/lights, authored scene lights (`overrides.authoredLights`), and
  haze.

Bundle plugins into a single reusable style with `composeRenderPlugins(...)`,
or wrap a `WebGLRenderer` and plugins into a standalone `FrameRenderer` with
`createFrameRenderer(webglRenderer, { plugins })` — pass it directly to
`Constructive3DPlayer({ renderer })` or call `render(scene, camera)` on any Three.js
scene:

```ts
import {
  composeRenderPlugins, createFrameRenderer, createOutlinePlugin,
  createSectionCutPlugin, createStudioLightingPlugin, Constructive3DPlayer,
} from '@constructive-3d/threejs';
import { Plane, Vector3, WebGLRenderer } from 'three';

const drawingStyle = composeRenderPlugins(
  createStudioLightingPlugin({ background: 0xf7f5f0 }),
  createSectionCutPlugin({ planes: [new Plane(new Vector3(0, -1, 0), 1.4)], capColor: 0x2b2e33 }),
  createOutlinePlugin({ color: 0x1b1d20, opacity: 0.85, lineWidth: 1.3 }),
);

const renderer = createFrameRenderer(new WebGLRenderer({ canvas }), { plugins: [drawingStyle] });
const player = new Constructive3DPlayer(compiled.value, { renderer, shadows: false, ambientOcclusion: false });
```

`onMaterial` receives `tags`, the surface's authored semantic tags
(`tag NAME ...`). Custom plugins should match on tags and add shader code with
`patchMaterialShader(material, key, patch)`, which chains `onBeforeCompile`
and the program cache key so several plugins can patch one material and be
removed in any order:

```ts
const tint: Constructive3DRenderPlugin = {
  onMaterial(material, { tags }) {
    if (!tags.includes('foliage')) return;
    patchMaterialShader(material, 'wind', shader => { /* edit shader.vertexShader */ });
  },
};
```

See `docs/examples/tagged-water.c3d`. When you drive `Constructive3DPresentation`
yourself, pass the frame as the third argument of `render(camera, ao, frame)`
so plugins can read its world and time.
