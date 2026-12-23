# Writing a part of your own

Write a part in TypeScript only when there is a new rule for a shape that no node has (step 7 of the ladder).
A part is data about what it takes and one function that turns settings into a mesh.
[`@constructive-3d/kit`](https://github.com/constructive-io/constructive-3d/blob/main/packages/kit/README.md)
has what that function is written with; [Digital assets](https://github.com/constructive-io/constructive-3d/blob/main/docs/assets.md#a-package-of-your-own)
has a whole package in twenty lines and how to name it to the command line.

## A part whose shape is a rule

A cog: a lathed hub, and one tooth repeated. Its settings are what a maker would say: how big, how many teeth.

```ts
import { type Made, made, type Part, type PartKinds, type Props, setUp } from '@constructive-3d/kit';

const cogKinds: PartKinds = {
  small: { about: 'A small cog.', numbers: { radius: 0.2, teeth: 12, width: 0.05, turn: 0 } },
  large: { about: 'A large cog.', numbers: { radius: 0.6, teeth: 36, width: 0.08, turn: 0 } },
};
const cogColors = { color: '#8a8f98' };

function cog(props: Props, node: string): Made {
  const { read, tone, mesh } = setUp(props, node, cogKinds, cogColors, 'invalid-cog');
  const radius = read('radius', 0.05, 5), teeth = Math.round(read('teeth', 6, 200)), width = read('width', 0.01, 1);
  const turn = read('turn', -1e6, 1e6) * Math.PI / 180;
  // What follows from the settings is worked out, never asked for.
  const pitch = 2 * Math.PI * radius / teeth, depth = pitch * 0.7, root = radius - depth / 2;
  mesh.lathe(0, 0, [[0, 0], [0, root], [width, root], [width, 0]], Math.max(12, teeth), tone('color'));
  for (let i = 0; i < teeth; i += 1) {
    const a = turn + i / teeth * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a);
    mesh.beam([root * c, 0, root * s], [(root + depth) * c, 0, (root + depth) * s], pitch / 2, width, tone('color'));
  }
  return made(mesh);
}

export const cogParts: readonly Part[] = [{
  type: 'own::cog', group: 'machines', about: 'A cog lying flat on the ground about the origin.',
  kinds: cogKinds, colors: cogColors, driven: ['turn'],
  make: (props, node) => ({ geometry: cog(props, node) }),
}];
```

- `teeth` and `radius` are stored; the tooth's pitch and depth follow from them, so every cog of the same pitch meshes.
- `driven: ['turn']` leaves the angle open to `expr`. Two cogs that mesh turn as their teeth:
  `expr /geo/b/turn "-ch('/geo/a/turn') * 12 / 36"`.
- A new look is a new entry in `cogKinds`, or a `definition` in a scene. No new code.

## What a part declares

| Field | Holds |
| --- | --- |
| `kinds` | Named sets of `numbers`, `choices`, `colors`; the first is the default. A kind may be `from` another. |
| `choices` | Words a setting may be, the first the default. |
| `colors` | Every paint by name. |
| `driven` | Numbers an expression or channel may drive through time. |
| `gives` | Outputs besides `geometry`: `glass`, and places where other parts go. |
| `takes` | Parts another node makes, wired in (a car's `wheel`). |
| `group`, `about`, `tables` | What its catalogue page says. |

`setUp` gives `read(name, min, max)`, `pick(name, words)`, `tone(color)` and a `Mesh`; a value out of range is
an error with the part's code that names the node.

## What the making is written with

| Need | Use |
| --- | --- |
| Round about an upright axis | `mesh.lathe(cx, cz, profile, sides, color)`, the profile a list of `[height, radius]` |
| Flat faces, boxes, bars | `mesh.face`, `mesh.box`, `mesh.beam` |
| A bar along points, points on an arc, a plate | `tube`, `arc`, `plate` |
| A skin through rings | `loftRings`, `loftPoints`, `roundedLoft` |
| One making at many places inside a part | `mesh.place(part, origin, x, y, z)`, `mesh.add(part, by)` |
| Chance | `chance(a, b, seed)`: the same number for the same whole numbers, every time |
| Finer close up | `withDetail`, `withRealism`, `realistic` |
| Its catalogue | `catalogPart`, `pictureRow`, `partMarkdown` |

## Chance that stays put

- Draw from `chance(index, salt, seed)` with a salt of its own for each decision, so a new decision changes no
  old one. Where a kind draws its numbers in order from one generator (a building grammar), never add a draw in
  the middle: derive the new value from the seed separately.
- Make a late option a threshold on a 0 to 1 draw (`porch: 0.3`), so a scene can force it on (`1`) or off (`0`).
- Never `Math.random`, a date, or the order of an object's keys.

## What a good part holds to

- It stands on the ground about the origin, in metres, and is made once however many are drawn.
- Its settings are few and each is bounded; the rest is derived.
- It gives the places where other parts go and takes parts by wire, and knows nothing else of them.
- Glass goes on a `glass` output so a renderer can give it a material.
- It has a plainer making for far off, or is light enough not to need one.
- Tests cover every kind, the bounds, and that the same seed gives the same mesh; the catalogue is written from
  the code (`node packages/<name>/scripts/catalog.mts`, `--render` for pictures) and its pictures are looked at.
