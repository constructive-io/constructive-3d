# Constructive3D

<p align="center">
  <a href="https://github.com/constructive-io/constructive-3d/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/constructive-io/constructive-3d/actions/workflows/ci.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="BSD 3-Clause license" src="https://img.shields.io/badge/license-BSD--3--Clause-blue.svg"></a>
</p>

**Build and animate 3D scenes from plain text.**

Constructive3D is a JavaScript and TypeScript toolkit for turning `.c3d` files into
scenes you can edit in a text editor, preview in your browser, and render in
Blender. Build a street or garden with procedural assets, or bring in real
terrain and buildings for a city scene.

Explore the [Constructive 3D Gallery](https://github.com/constructive-io/constructive-3d-gallery)
or try the [San Francisco starter](https://github.com/san-francisco-data/sf-3d).

![Constructive3D aerial render of San Francisco's Civic Center and Market Street](docs/gallery/readme/sf-city.webp)

*Rendered in Blender Cycles. See [Credits](#credits) for the source scene.*

## Contents

- [Features](#features)
- [Install](#install)
- [Open your first scene](#open-your-first-scene)
- [Render a PNG](#render-a-png)
- [What to try next](#what-to-try-next)
- [Find your way around the repo](#find-your-way-around-the-repo)
- [Credits](#credits)

## Features

- 📝 **Plain-text scenes** — Describe geometry, lighting, cameras, and animation in [`.c3d` files](docs/SPEC.md).
- 🔄 **Live Three.js preview** — Open a scene in the browser and see your changes as you save.
- 🎬 **Blender Cycles rendering** — Render frames with [`@constructive-3d/blender`](packages/blender/README.md).
- 🏙️ **Procedural assets** — Generate buildings, streets, bridges, parks, people, vehicles, and plants from the [asset library](docs/assets.md).
- 🌤️ **Sky, weather and finish** — Give a scene a sky worked out from the air, lit clouds, water, haze and fog with one line ([skies](docs/patterns/README.md#skies)), then `set realism fine` on any asset and `view look film` for [the detail of real surfaces](docs/assets.md#how-real-it-looks-realism).
- 🗺️ **Live public map data** — Stream terrain and city data into a scene with the [tiles package](packages/tiles/README.md).
- 🤖 **Agent skills** — Give your coding agent [guides for authoring scenes and sourcing public data](.agents/skills/README.md).

## Install

With Node.js 24 or newer, install the CLI globally:

```sh
npm install -g constructive-3d
```

Clone the repository for the example scenes:

```sh
git clone https://github.com/constructive-io/constructive-3d.git
cd constructive-3d
```

## Open your first scene

From the repository root:

```sh
constructive-3d check starter/scenes/street.c3d
constructive-3d view starter/scenes/street.c3d
```

`check` exits silently if the scene is valid. The viewer opens in your browser. Try
changing `set kind main` to `set kind avenue` in the
[street scene](starter/scenes/street.c3d). Save to see the street update.

## Render a PNG

Install Chrome or Chromium, then run this from a second terminal at the
repository root, or stop the viewer with Ctrl+C:

```sh
constructive-3d render starter/scenes/street.c3d --frames 0-0 --out starter/out/street --size 960x480
```

Open `starter/out/street/shot-0001.png` to see the result. If the browser
executable is not named `google-chrome`, add `--browser /path/to/executable`.
To render again, choose a new output directory or remove the previous PNG.

## What to try next

- Pick another starter scene in the [starter guide](starter/README.md).
- Browse rendered examples and scene files in the [Constructive 3D Gallery](https://github.com/constructive-io/constructive-3d-gallery).
- Change what a node builds using the [asset catalogs](docs/assets.md).
- Learn the [scene language](docs/SPEC.md), or give your editor's coding agent
  the [Constructive3D skills](.agents/skills/README.md).

## Find your way around the repo

- [`starter/`](starter/README.md): ten ready-to-run scenes.
- [`docs/`](docs/): language and asset guides, including runnable
  [scene examples](docs/examples/).
- [`packages/`](packages/): the runtime, CLI, viewers, and asset libraries.
- [`examples/`](examples/): app integrations, including the standalone
  [interactive paper](examples/interactive-paper/README.md).

## Credits

Constructive3D grew out of [Vim3D](https://github.com/vim3d/vim3d), a vi-style
modeler with a command line in the 3D viewport. Thanks to its contributors for
laying the groundwork.

The computed sky, the lit clouds, the water, the light shafts and the film look
follow the renderer of Fly for Fog by William Chen.

The San Francisco render comes from the [San Francisco starter walkthrough](https://github.com/san-francisco-data/sf-3d/blob/main/docs/sf-city.md).
