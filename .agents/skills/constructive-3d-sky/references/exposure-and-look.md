# Exposure and the film look

These `view` commands decide how a sky's light becomes a picture.

| Command | As it comes | Meaning |
| --- | --- | --- |
| `view transform standard\|agx` | `standard` | The display transform. Use `standard` with the film look. |
| `view look none\|film\|punchy\|soft\|warm\|cool\|mono` | `none` | `film` meters and grades the picture, as a camera and a colourist do. The others are fixed grades and do not meter. |
| `view exposure auto\|STOPS` | `auto` | A fixed exposure in stops, -12 to 12, in place of the meter. 0 is the light as given. |
| `view grade KEY N` | neutral | `contrast`, `saturation`, `temperature`, `tint` or `vignette`, over the look. |
| `view glare auto\|AMOUNT [THRESHOLD]` | `auto` | The glow about bright light, 0 to 1. `auto` blooms under the worked-out sky in the viewer. |

## What `view look film` does

- **Meters** the light in view and moves the exposure part of the way
  toward a middle grey: a brighter one while the sun is low, a darker one
  once it is down, so dusk is dusk and night stays night.
- **Opens up after sunset**: up to six times by the end of dusk and twelve
  by night. That shows a moonlit night and leaves a moonless one nearly
  black.
- **Never closes further than leaves the brightest part white**: a view
  filled with fog in the sun is white, not grey.
- **Balances for a high sun**: what the noon sun lights squarely is white
  and the sky a little bluer. None of that is left by the time the sun is
  six degrees up, which leaves a sunset its warmth.
- **By night**, shows dim parts as an eye in the dark sees them: without
  colour and a little blue.
- **Among lamps, less so.** An eye standing in lamp light is used to the
  lamps, and sees the colour of what is dim beside them. Where lamps are
  lit about the camera only a third of that grey is left: a street at
  night has green trees, coloured cars and painted house fronts. And the
  night sky is dim beside lamps: once the night is deep, an eye among
  them sees a fifth of the sky's own light, its stars, the glow of far
  towns and the clouds, so the sky over a lit street is a dark navy with a low warm edge
  and not a pale ceiling. The lamps, what they light, and what the sky
  lights are as they were. Nothing is set. It goes
  by the lamp light at the camera (each lit lamp's `intensity` over the
  square of its distance): none of it at 0.02, all of it from 0.25, which
  is a street lamp about ten metres off. A camera out in the dark looking
  at a lit town is still an eye in the dark. A scene with no lamps is as
  it was.
  A camera that moves between pools of light and the dark of a block
  keeps one sky: the measure eases with the lamp light at the camera, the
  same for a frame however the camera came there, so a film has no jump
  and a still is the frame of the film.
- Adds a little contrast, rolls bright light off toward white, warms the
  light and cools the shadows when the sun is low, darkens the corners.

With the worked-out sky (`world environment nishita`) bright things also
bloom: the sun's disc, a lantern, a lit window.

## When to fix the exposure

The meter hides what the light did. To compare two moments, two settings
or a light on and off, give every picture the same stops:

```text
view look film
view exposure 2
```

After sunset a scene's light is already given as a camera that has
followed the dusk has it. Two pictures at different times of night at the
same stops are therefore not a truly fixed camera; pictures at the same
moment are.

## Exposure through a film

The meter reads each picture by itself, all of it. Nothing is carried
from one picture to the next: a frame drawn alone is the frame of the
film. A camera that moves makes the exposure move with what it sees, and
it moves smoothly because the view does.

- `render --report` writes each picture's `exposure` (a factor on its
  light: twice it is a stop more open) and `eye` (how far the eye is used
  to lamp light, 0 to 1) into `report.json`, and prints one line:
  `exposure 1.10 to 1.52 (0.46 stops apart); the most it changed between
  two pictures 0.072 stops, at frame 46` (that one of a walk drawn every
  fourth frame).
- Measured on a midnight street: a walk at 1.4 units a second goes half a
  stop from under a lamp to the middle of the block and back, over ten
  seconds or so, and no more than 0.035 stops in one frame.
- A step many times the rest is a jump. Draw the two frames either side
  by themselves and see what entered the view: a lamp coming on, a level
  of detail, something bright crossing the middle.
- A lag (an exposure that takes a second to follow) is not there, on
  purpose. On that walk it would change no frame by more than 0.15 stops,
  and every frame would then need the seconds before it drawn.
- To hold the exposure still through a film, fix it: `view exposure`.

## Reading a picture's brightness

- A lit thing that comes out pure white with no surface left is over what
  the picture can hold. Lower that light, do not close the whole picture.
- A night street that is all grey, trees and cars and house fronts alike,
  has no lit lamps near the camera, or lamps that are geometry and not
  lights: connect the street's `fittings` to a `light`.
- A night picture that is flat grey has been opened too far by a meter
  with nothing bright in view. Fix the exposure, or put the moon, a lamp
  or the horizon glow in view.
- A noon picture that is grey where it should be white is a sign the film
  look is off: check `view look film` is there.
