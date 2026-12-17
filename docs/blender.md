# Rendering Constructive3D scenes in Blender

Constructive3D evaluates a scene's geometry, animation, lights and camera at the
requested frame. Blender Cycles renders that evaluated frame. Preview the
scene in Three.js to tune its motion, then render a test frame before
rendering the final sequence.

With Blender 4.2 LTS or newer installed, run:

```sh
npx --package @constructive-3d/blender constructive-3d-blender scene.c3d -o frame.png --frame 0 --samples 128
```

Set `BLENDER` or pass `--blender PATH` if Blender is not on your path. Use
`--scene FILE` to keep the evaluated render scene as JSON.

See the [Blender package guide](../packages/blender/README.md) for render
options, scene lighting and the JavaScript API.
