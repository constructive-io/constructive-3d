# Interactive paper: one value, three views

A slider sends `a` through an FBP graph boundary from the JS controls to the
web paper. Two `latex2js:Tex` blocks show an equation and a PSTricks plot, and
an authored `scene:orbit` block uses the same value as its frame. Try **2** and
**8**: the equation changes, and the parabola's vertex and cube move from left
to right.

This is a standalone, local-only Vite app. Installing or building Constructive3D's
root workspace does not install or build this example.

## Run locally

Use Node.js 24+ and the pnpm version declared in each workspace. From the
directory containing your Constructive3D checkout with this example, clone the other
workspaces if needed. Blocks must include its
[wildcard registry support](https://github.com/constructive-io/blocks/pull/81),
and LaTeX2JS must include its
[TeX block registry](https://github.com/Mathapedia/LaTeX2JS/pull/46).

```sh
git clone git@github.com:constructive-io/blocks.git
git clone git@github.com:Mathapedia/LaTeX2JS.git

packs="$(mktemp -d)"
(cd blocks && pnpm install --frozen-lockfile && pnpm --filter blocks-renderer... build &&
  cd packages/blocks-renderer && pnpm --config.ignore-scripts=true pack --pack-destination "$packs")
(cd LaTeX2JS && pnpm install --frozen-lockfile && pnpm --filter latex2react... build &&
  for package in utils latex2js react; do
    (cd "packages/$package" && pnpm --config.ignore-scripts=true pack --pack-destination "$packs") || exit
  done)
(cd constructive-3d && pnpm install --frozen-lockfile && pnpm --filter @constructive-3d/react... build &&
  for package in parser core threejs react; do
    (cd "packages/$package" && pnpm --config.ignore-scripts=true pack --pack-destination "$packs") || exit
  done)
```

Install the tarballs and the published FBP dependencies, then start the local server:

```sh
cd constructive-3d/examples/interactive-paper
npm install --no-save --no-package-lock "$packs"/*.tgz
npm run dev
```

Open <http://127.0.0.1:5173> in a WebGL-capable browser. The TeX renderer
loads MathJax from its CDN.
