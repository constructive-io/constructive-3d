# A sky by name

The weather in one line. Each sky is a small scene file that the tools know
by name, so the file need not be there.

```text
use @constructive-3d/patterns
world origin 37.7749 -122.4194 10
world datetime 2026-06-18T16:30:00-07:00
include skies/broken.c3d
```

| Sky | Sun | Light of the sky | Haze | Cloud |
| --- | ---: | ---: | --- | --- |
| `clear` | 1 | 1 | none | none |
| `fair` | 1 | 1 | none | `cumulus` 0.3, `cirrus` 0.26 |
| `hazy` | 0.75 | 1.1 | 0.0012 a unit, thinning over 400 | `cirrus` 0.55 |
| `mackerel` | 0.85 | 1 | none | `altocumulus` 0.6 |
| `broken` | 0.55 | 0.95 | none | `stratocumulus` 0.7 |
| `overcast` | 0.12 | 0.85 | 0.0004 a unit, thinning over 600 | `overcast` |
| `fog` | 1 | 1 | 0.05 a unit, thinning over 9, in patches (0.5) | `cirrus` 0.3 |
| `marine` | 1 | 1 | 0.00006 a unit, thinning over 1500 | `stratus` fog, `stratus` 0.22 high up, `cirrus` 0.55 |
| `mist` | 0.18 | 0.8 | 0.012 a unit, thinning over 60 | `stratus` 0.9 |
| `damp` | 1 | 1 | 0.02 a unit, thinning over 80, in patches (0.8); ground wet (0.85) | `overcast` at 1200, 500 deep |
| `storm` | 0.05 | 0.5 | 0.0008 a unit, thinning over 150 | `nimbus`, `stratocumulus` 0.6 |
| `rain` | 0.6 | 0.95 | none, ground wet | `stratocumulus` 0.62 |
| `rainfall` | 0.08 | 0.7 | 0.0006 a unit, thinning over 300; rain falling (0.7) | `nimbus` |
| `clearing` | 0.7 | 0.95 | none, ground wet (0.9) | thin ragged `cumulus` 0.26 low down, soft `stratocumulus` 0.46, `altocumulus` 0.38 high up |

The number after a cloud is its coverage. Sun and light multiply the
scene's own (`world sun intensity`, `world sky intensity`).

## Changing one

- Write `world` lines after the include: the last of a kind wins.
- Set its clouds. They are `/geo/sky-NAME`, or `/geo/sky-NAME-1`, `-2`,
  `-3` where there is more than one layer, from the lowest up.

  ```text
  include skies/marine.c3d
  select /geo/sky-marine-1
  set density 2
  set seed 4
  ```
- Or copy its file beside the scene as `skies/NAME.c3d` and edit it. A
  file that is there is used first.

## `marine`, the fog sea

Three layers: `/geo/sky-marine-1` is the fog (`stratus`, `height 170`,
`depth 300`, `density 1.5`, `roll 0.6`, `mist 40`), `-2` a broken sheet at
2,700 m (`depth 0`, `coverage 0.22`), `-3` cirrus. Under it the day is
grey and the air at walking height is clear. From over 470 m it is a floor
of cloud to the horizon. See [clouds.md](clouds.md) for what each setting
does and [town-light.md](town-light.md) for a town under it.

Every sky, with its picture and its whole file:
[the catalogue's Skies section](https://github.com/constructive-io/constructive-3d/blob/main/docs/patterns/README.md#skies).
