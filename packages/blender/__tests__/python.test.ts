import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { cyclesSource } from '../src/cycles-source';

/** Runs `script` in Blender's Python after the renderer's own definitions. */
function inBlender(blender: string, script: string): void {
  const dir = mkdtempSync(join(tmpdir(), 'constructive-3d-python-'));
  try {
    writeFileSync(join(dir, 'check.py'), cyclesSource.replace(/\nmain\(\)\s*$/, '\n') + script);
    execFileSync(blender, ['--background', '--factory-startup', '--python-exit-code', '1', '--python', join(dir, 'check.py')], { stdio: 'pipe' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('a turning mesh keeps its shape through the shutter, when Blender is installed', () => {
  const blender = process.env.BLENDER;
  if (!blender) return;
  inBlender(blender, `
def box(turn, move=(0, 0, 0), stretch=1):
    c, s = math.cos(turn), math.sin(turn)
    return [v for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)
            for v in (c * x * stretch - s * y + 5 + move[0], s * x * stretch + c * y + move[1], z + move[2])]

def middle(next_positions):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    data = {"name": "box", "positions": box(0), "indices": [0, 1, 2], "color": [1, 1, 1], "next": {"positions": next_positions}}
    mesh(data, {"c0": [0, 0, 0], "c1": [0, 0, 0]}, None, False, 0)
    scene = bpy.context.scene
    scene.frame_set(1, subframe=0.5)
    obj = bpy.data.objects["box"].evaluated_get(bpy.context.evaluated_depsgraph_get())
    return obj, [obj.matrix_world @ v.co for v in obj.to_mesh().vertices]

obj, points = middle(box(math.pi / 2, (2, 0, 0)))
assert obj.data.shape_keys is None
centre = sum(points, Vector()) / 8
assert all(abs((p - centre).length - math.sqrt(3)) < 1e-3 for p in points), [(p - centre).length for p in points]
obj, points = middle(box(0, stretch=2))
assert abs(max(p.x for p in points) - min(p.x for p in points) - 3) < 1e-3
`);
}, 60000);

test('a light one pixel wide is streaked, when Blender is installed', () => {
  const blender = process.env.BLENDER;
  if (!blender) return;
  inBlender(blender, `
image = np.zeros((64, 64, 3), dtype=np.float32)
image[32, 32] = 3
out = streaks(image, 1.0, 2, 0.0, 1.0)
assert out[32, 44].max() > 0, out[32, 44]
`);
}, 60000);
