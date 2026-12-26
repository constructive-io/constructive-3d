# Constructive3D agent skills

Install these generic skills unchanged. They are independent of any city's
datasets and can be used on their own or together.

| Skill | Use it for |
| --- | --- |
| [`constructive-3d-scenes`](constructive-3d-scenes/SKILL.md) | Author, animate, check and export Constructive3D scenes. |
| [`constructive-3d-procedural-assets`](constructive-3d-procedural-assets/SKILL.md) | Build any asset as a recipe and not as stored geometry: which of kind, definition, expression, point data or new part to use, the rule behind a shape, channels and formulas, one making at many places, copying with point attributes bound to settings, and a review list. Read it before the family skills below. |
| [`constructive-3d-realism`](constructive-3d-realism/SKILL.md) | Tune materials, lighting, optics and colour for realistic scenes, and choose a renderer and output passes. |
| [`constructive-3d-sky`](constructive-3d-sky/SKILL.md) | Put a sky over a scene: weather by name, cloud and fog, a real time of day with its moon and stars, and a town lighting the fog over it. |
| [`constructive-3d-public-data`](constructive-3d-public-data/SKILL.md) | Catalog public endpoints and choose bounded readers for geometry, GeoJSON, elevation and other data. |
| [`constructive-3d-city-gis`](constructive-3d-city-gis/SKILL.md) | Build a Constructive3D city view from those layers, preview it in Three.js, and bake a Cycles render. |
| [`constructive-3d-buildings-cities`](constructive-3d-buildings-cities/SKILL.md) | Make procedural houses, rows, hill streets and whole cities, and stamp a different house on every lot from point data. |
| [`constructive-3d-plants`](constructive-3d-plants/SKILL.md) | Grow trees, shrubs, flowers and grass, cover ground with lawn, hedge and beds, and plant one tree at many places. |
| [`constructive-3d-land-and-materials`](constructive-3d-land-and-materials/SKILL.md) | Give a surface a procedural material, make ground and terrain with hills, ridges and erosion, and add water. |
| [`constructive-3d-streets`](constructive-3d-streets/SKILL.md) | Lay streets, junctions and a grid of streets, with their paint, wear, lamps, signs and furniture, and lots for houses. |
| [`constructive-3d-people-and-vehicles`](constructive-3d-people-and-vehicles/SKILL.md) | Put people and crowds, cars and trams in a scene, and set them walking or on the road. |
| [`constructive-3d-parks-and-structures`](constructive-3d-parks-and-structures/SKILL.md) | Make playgrounds and squares, and bridges and viaducts. |

## Scene authoring

Declare host-provided operator libraries with `use @constructive-3d/<pkg>`
and bind a qualified operator to a scene-local short name with
`use ns::name as alias`. Create operator instances with
`add /ctx/name [ctx:][ns::]name[::ver]`, using camelCase operator names
such as `buildingRow`, `heightSample`, and `tileSource`.
The [scene skill](constructive-3d-scenes/SKILL.md) explains how these forms
resolve and shows how to check a working scene.

## Install in another repository

Run from the downstream repository root and select the skills and agents
you want:

~~~sh
npx skills add constructive-io/constructive-3d
~~~

Or, for an agent that reads `.agents/skills/`, copy the skill directories
from a Constructive3D checkout. For a first install:

~~~sh
constructive3d_src="$(mktemp -d)"
git clone --depth 1 https://github.com/constructive-io/constructive-3d.git "$constructive3d_src/constructive-3d"
mkdir -p .agents/skills
for skill in constructive-3d-scenes constructive-3d-realism constructive-3d-sky constructive-3d-public-data constructive-3d-city-gis constructive-3d-buildings-cities \
    constructive-3d-plants constructive-3d-land-and-materials constructive-3d-streets \
    constructive-3d-people-and-vehicles constructive-3d-parks-and-structures; do
  cp -R "$constructive3d_src/constructive-3d/.agents/skills/$skill" .agents/skills/
done
~~~

Copy whole directories, not just the skill text. The skills link to upstream
reference docs so a downstream repository does not need a copy of Constructive3D's
docs or examples just to use them. Installing the instructions does not
install any Constructive3D binaries or JavaScript packages.

## Add city-specific knowledge beside them

Give the local skill its own name, such as
`.agents/skills/example-city-data/SKILL.md`. Use it to describe **where and
how to get this city's data**, not how the Constructive3D pipeline works:

- Keep a source catalog with canonical public endpoints or tile templates,
  metadata and credit links, and the geometry, ID and attribute fields.
- Record the starting bbox, coverage, CRS, coordinate order, units and
  elevation datum, plus provider quirks such as pagination, CORS or nulls.
- Refer the agent to `constructive-3d-public-data` for bounded loading policies and to
  `constructive-3d-city-gis` for projection, geometry, preview and bake. Keep the local
  catalog and any references inside the local skill directory.
- Commit references and adapters, not downloads or generated scene data.
  Update the installed Constructive3D skills independently of the local one.

The [San Francisco walkthrough](../../readme.md#credits) shows this pattern
with real sources. It is a worked example, not an installable SF skill.
