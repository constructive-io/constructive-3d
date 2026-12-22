# Rain and wet ground: `world rain`, `world wet`

Two settings of the world, each from 0 to 1. Neither is a thing built in
the scene: they are weather, and every asset drawn finely
(`set realism fine`) takes them.

```text
include skies/overcast.c3d
world rain 0.8
```

```text
include skies/clearing.c3d
# (just after rain: cloud in pieces, and `world wet 0.9`)
```

## `world rain N`: rain falling

| What | How it is drawn |
| --- | --- |
| The drops | Short bright streaks, each as long as a drop falls while a shutter is open. About 26,000 at 1, fewer in lighter rain by the square root. They fill a box about the camera and keep their places as it moves. |
| Each drop | Has its own width, 1.5 to 5 mm (smaller ones are the veil): many small and few large, as in rain, and more large ones the harder it rains (`rainSize`). A wide drop falls faster (5.5 units a second at 1.5 mm, 8 at 3 mm: `rainSpeed`), so its streak is longer; it is brighter by its face (`rainGlint`); and a small slow drop goes further with the wind for its fall, so the streaks do not all lean one way. |
| With distance | A streak is as wide as its drop and the blur of a lens focused on the street (`RAIN_LENS`), and never narrower than a dot of the picture. So the nearest drops are wide, soft and faint; a few steps off they are thin and bright; and further off they are a dot wide and fainter the further they are. The light in each is the same however wide it is drawn, and its edge is soft. |
| Their light | Rain is clear water and is seen only where light comes through it. Each drop is lit by the lamps of the scene near it, by the square of how far, and most where the lamp is beyond the drop: rain is bright in front of a street lamp or a headlight and nearly nothing with the lamp behind the camera. By day the sky lights them a little, as a grey veil. |
| The air | Thicker by `0.0012 × N` a unit: the end of a street is pale in a downpour. |
| The ground | Wet at once: 0.7 in any rain to 1 in a downpour, or what `world wet` says if that is more. |
| Standing water | Ringed where drops fall. |

Rain wants lamps. A night street with rain and no light on it is a dark
picture with nothing in it, which is how it is. Stand the camera so that
a lamp or a car's headlights are ahead of it.

A car's headlamps are dipped: their beams are below the height of the
lamps, so they light the rain low over the road ahead of the car and not
the rain between the car and the camera. A street lamp lights the rain
under it. A picture with rain all through it has light all through it.

Do not make rain of one kind of streak. The sizes, speeds and widths
come from the drop, the lens and the size of the picture; change
`RAIN_SIZES`, `RAIN_LENS` or `RAIN_SHINE` in `packages/threejs/src/rain.ts`
if the look is to change, and look at a picture at full size: a streak a
dot wide is lost in a small one.

Rain does not make cloud. Give it a sky to fall from: `overcast` or
`storm`. The sky `rainfall` is both in one line (a low grey ceiling and
`world rain 0.7`).

The drops move with the scene's time, so a film of rain is rain falling.

## `world wet N`: the ground after rain

| `wet` | What is seen |
| --- | --- |
| 0.2 | A few dark places left, in hollows. |
| 0.5 | About half the ground dark, drying in patches. |
| 1 | Soaked, with water standing in hollows and in the tracks tyres have worn in a road. |

- What soaks water up (a road, concrete, bare wood) goes much darker
  than what sheds it (paint, metal).
- The film of water is smoother in one place than the next, which draws
  a lamp's light out along a wet road in streaks.
- Standing water is a mirror of the sky and the lamps.

## `world wet mirror <height>`: the street in the road

By itself wet ground mirrors the sky and the lamps. A signal's lens, a
car's headlamps, a lit window and a wall are not lights, so they do not
lie in the road. `world wet mirror` puts them there:

```
world wet 0.95
world wet mirror 0
```

- The number is the height of the road. One height only: use it for a
  level street or square, and leave it off on a hill.
- It draws the scene once more for each picture, so each picture takes
  longer. It is off unless asked for (`world wet mirror off`
  says so in a scene that includes one with it on).
- What lies in the road is drawn out toward the camera, more where the
  film of water is rougher. Standing water mirrors sharply; a damp road
  shows only the brightest things: lenses, headlamps, lanterns.
- A kerb top and a pavement a hand above the road keep the image. A
  roof does not.
- Look from low down. From a rooftop a wet road mirrors mostly sky.

A storm passing is three pictures: `include skies/rainfall.c3d`; then
`include skies/clearing.c3d` (cloud in ragged pieces at three heights,
the ground at 0.9); then `include skies/broken.c3d` with
`world wet 0.4`. The older sky `rain` is the same moment as `clearing`
with one even deck of cloud.

## Known limits

- A drop is one pixel wide at every distance. Rain very close to the
  camera is not blurred.
- The rain falls through roofs: under a porch or inside a room it is
  still drawn.
- Wet ground mirrors lights and the sky, and not the lit windows or
  signs beside it, unless `world wet mirror` is on; and that is for
  level ground at one height.
- Water does not run along curbs or gather at drains, and cars, leaves
  and steep roofs are not wetted.

## Pictures to check it by

- A street at night with a lamp ahead and to one side: the rain should
  be thick and bright round the lamp and thin away from it.
- The same with a car's headlights toward the camera: two cones of rain.
- By day under `overcast`: a faint grey veil, the far end of the street
  paler than without it.
- The road at the camera's feet: rings in the pools, none on the damp.
- With `world wet mirror`, from a low camera at night at a crossing: the
  green, amber or red of each signal as a streak in the road under it,
  and each headlamp as a streak toward the camera.

What the settings are:
[World](https://github.com/constructive-io/constructive-3d/blob/main/docs/SPEC.md#world).
