# Agent skills

The [skill index](../.agents/skills/README.md) lists the generic Constructive3D skills
and shows how to install them unchanged in another repository. In an agent
client that loads project skills, select a skill by name; otherwise point the
agent to its `SKILL.md`.

- [`constructive-3d-scenes`](../.agents/skills/constructive-3d-scenes/SKILL.md): author, animate,
  check and export scenes.
- [`constructive-3d-realism`](../.agents/skills/constructive-3d-realism/SKILL.md): tune
  materials, lighting, camera optics and colour, then choose a renderer and output passes.
- [`constructive-3d-procedural-assets`](../.agents/skills/constructive-3d-procedural-assets/SKILL.md): how
  every asset is built, as a recipe and not as stored geometry. It chooses between a kind, a definition,
  an expression, point data and a new part, names the rule behind a shape (lathe, loft, repeat, grammar,
  growth, field), drives settings with channels and formulas, draws one making at many places, and ends
  in a review list. The family skills below say what each node takes.
- [`constructive-3d-sky`](../.agents/skills/constructive-3d-sky/SKILL.md): put a sky over a
  scene, with a reference for each asset: skies by name, `clouds`, day and night,
  exposure and the film look, and a town's light on the cloud over it.
- [`constructive-3d-public-data`](../.agents/skills/constructive-3d-public-data/SKILL.md): catalog
  public sources and fetch only the data a view needs, without committing
  downloaded geometry, GeoJSON, elevation or other datasets.
- [`constructive-3d-city-gis`](../.agents/skills/constructive-3d-city-gis/SKILL.md): compose
  those layers in a Constructive3D scene, preview in Three.js, and bake a view for Cycles.
- [`constructive-3d-buildings-cities`](../.agents/skills/constructive-3d-buildings-cities/SKILL.md): make
  procedural houses, rows, hill streets and whole cities, and stamp a different house on every lot from point data.
- [`constructive-3d-plants`](../.agents/skills/constructive-3d-plants/SKILL.md): grow trees, shrubs,
  flowers and grass, cover ground with lawn, hedge and beds, and plant one tree at many places.
- [`constructive-3d-land-and-materials`](../.agents/skills/constructive-3d-land-and-materials/SKILL.md): give a
  surface a procedural material, make ground and terrain with hills, ridges and erosion, and add water.
- [`constructive-3d-streets`](../.agents/skills/constructive-3d-streets/SKILL.md): lay streets, junctions
  and a grid of streets, with their paint, wear, lamps, signs and furniture, and lots for houses.
- [`constructive-3d-people-and-vehicles`](../.agents/skills/constructive-3d-people-and-vehicles/SKILL.md): put
  people and crowds, cars and trams in a scene, and set them walking or on the road.
- [`constructive-3d-parks-and-structures`](../.agents/skills/constructive-3d-parks-and-structures/SKILL.md): make
  playgrounds and squares, and bridges and viaducts.

Give a city repository its own skill for local endpoints, fields and quirks
beside the installed skills. The [San Francisco guide](../readme.md#credits) is a
worked example; none of the generic skills requires its datasets.

With the scene skill, the agent writes plain-text `.c3d` files. Declare
host-provided operator libraries with `use @constructive-3d/<pkg>` and bind
a qualified operator to a scene-local short name with
`use ns::name as alias`. Create operator instances with
`add /ctx/name [ctx:][ns::]name[::ver]`, using camelCase operator names
such as `buildingRow`.
The scene skill shows a complete example and how to validate it with
`constructive-3d check`. For a rendering task, ask: “Create a scene with a
sphere moving sideways, render it at 320×240, and show me the first, middle,
and last frames.”

Skills are instructions; they do not install a runtime or add an API.
See the [Constructive3D specification](SPEC.md), [command syntax](commands.md), and
[CLI rendering guide](../packages/cli/README.md#render) for details.
