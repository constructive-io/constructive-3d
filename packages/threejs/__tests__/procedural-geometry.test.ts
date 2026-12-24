import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { compileScene, type ContextValue, deferGeometry, evaluateFrame, resolveDeferredGeometry, type Result, sampleNoise2D, withDeferredGeometry } from '@constructive-3d/core';
import { BoxGeometry, BufferGeometry, Group, HalfFloatType, Line, type LineBasicMaterial, Mesh, MeshPhongMaterial, Points,
  type PointsMaterial, Raycaster, SphereGeometry, Vector3 } from 'three';

import { beginLazyPicture, configureLazyGeometry, Constructive3DPlayer, Constructive3DThreeScene, contactShade, eyeSky, lazyGeometryStats, lazyLevelChanges, LEAF_DAY, LEAF_SKY, LEAF_STRAW, LEAF_AMONG, LEAF_BACK, LEAF_PALE, LEAF_THROUGH, LEAF_NEAR, LEAF_REACH, LEAF_SEEN, settleLazyGeometry, windowFrame } from '../dist/index.js';

function value<T>(result: Result<T>): T {
  if ('diagnostics' in result) throw new Error(JSON.stringify(result.diagnostics));
  return result.value;
}

const compiled = (text: string) => value(compileScene({ path: 'memory', text }));
const path = '/obj/geo1';
const procedural = [
  'add geo', 'position 4 0 0', 'diffuse 1 0.25 0.5 0.75',
  'add /geo/box box', 'set width 2', 'set height 3', 'set depth 4',
  'add /geo/sphere sphere', 'set radius 1.5', 'set segments 24',
  'add /geo/move transform', 'add /geo/together merge',
  'connect /geo/sphere/geometry /geo/move/geometry',
  'add channel', 'expr /ch/ch1 "$F + 2"',
  'connect /ch/ch1 /geo/move/tx', 'expr /geo/move/sy "0.5"',
  'connect /geo/box/geometry /geo/together/a', 'connect /geo/move/geometry /geo/together/b',
  'connect /geo/together/geometry /obj/geo1/geometry',
].join('\n');

test('plays a compiled merge of a box and an animated, scaled sphere', () => {
  const renderer = { render: jest.fn() };
  const player = new Constructive3DPlayer(compiled(procedural), { renderer });
  const snapshot = value(player.seek(0));
  const root = player.adapter.getObject(path) as Group;
  expect(root).toBeInstanceOf(Group);
  expect(root.matrix.elements).toEqual(snapshot.objects.find(object => object.path === path).worldMatrix);
  const [box, moved] = root.children[0].children as [Mesh<BoxGeometry, MeshPhongMaterial>, Group];
  const sphere = moved.children[0] as Mesh<SphereGeometry, MeshPhongMaterial>;
  expect(box.geometry).toBeInstanceOf(BoxGeometry);
  expect(box.geometry.parameters).toMatchObject({ width: 2, height: 3, depth: 4 });
  expect(sphere.geometry).toBeInstanceOf(SphereGeometry);
  expect(sphere.geometry.parameters).toMatchObject({ radius: 1.5, widthSegments: 24 });
  expect(moved.scale.toArray()).toEqual([1, 0.5, 1]);
  expect(sphere.material).toBe(box.material);
  expect([...box.material.color.toArray(), box.material.opacity]).toEqual(
    snapshot.objects.find(object => object.path === path).material.diffuse);
  expect(box.material.transparent).toBe(true);
  expect(sphere.getWorldPosition(new Vector3()).toArray()).toEqual([6, 0, 0]);

  const geometry = sphere.geometry;
  const dispose = jest.spyOn(geometry, 'dispose');
  value(player.seek(3));
  expect(player.adapter.getObject(path)).toBe(root);
  expect(moved.children[0]).toBe(sphere);
  expect(sphere.geometry).toBe(geometry);
  expect(sphere.getWorldPosition(new Vector3()).toArray()).toEqual([9, 0, 0]);
  expect(renderer.render).toHaveBeenCalledTimes(2);
  expect(dispose).not.toHaveBeenCalled();
  player.dispose();
  expect(dispose).toHaveBeenCalledTimes(1);
});

test('renders framed copies and clears rotation when an unframed copy reuses the group', () => {
  const sample = { position: [2, 3, 4], tangent: [0, 1, 1], up: [0, 1, 0], scale: [2, 1, 3] };
  const frame = (point: object, orient = 'full') => value(evaluateFrame(compiled([
    'add geo', 'position 1 0 0',
    'add /geo/block box', 'add /geo/copies copy',
    'set orient ' + orient, 'set points ' + JSON.stringify([point, [7, 8, 9]]),
    'connect /geo/block/geometry /geo/copies/geometry', 'connect /geo/copies/geometry /obj/geo1/geometry',
  ].join('\n')), 0));
  const adapter = new Constructive3DThreeScene();
  const firstFrame = frame(sample);
  expect(firstFrame.objects.find(object => object.path === path).proceduralGeometry).toMatchObject({
    kind: 'merge', geometries: [expect.objectContaining({ kind: 'transform' }), expect.objectContaining({ kind: 'transform' })],
  });
  adapter.applyFrameSnapshot(firstFrame);
  const root = adapter.getObject(path) as Group;
  const [first, second] = root.children[0].children as [Group, Group];
  expect(first.children[0]).toBeInstanceOf(Mesh);
  expect(first.getWorldPosition(new Vector3()).toArray()).toEqual([3, 3, 4]);
  expect(first.scale.toArray()).toEqual([2, 1, 3]);
  expect(second.position.toArray()).toEqual([7, 8, 9]);
  const axis = (x: number, y: number, z: number) => new Vector3(x, y, z).applyQuaternion(first.quaternion);
  expect(axis(1, 0, 0).distanceTo(new Vector3(0, 1, 1).normalize())).toBeLessThan(1e-12);
  expect(axis(0, 0, 1).distanceTo(new Vector3(-1, 0, 0))).toBeLessThan(1e-12);

  adapter.applyFrameSnapshot(frame(sample, 'horizontal'));
  expect(axis(0, 1, 0).distanceTo(new Vector3(0, 1, 0))).toBeLessThan(1e-12);
  expect(axis(1, 0, 0).distanceTo(new Vector3(0, 0, 1))).toBeLessThan(1e-12);
  adapter.applyFrameSnapshot(frame([4, 5, 6]));
  expect(root.children[0].children[0]).toBe(first);
  expect(first.position.toArray()).toEqual([4, 5, 6]);
  expect([first.rotation.x, first.rotation.y, first.rotation.z]).toEqual([0, 0, 0]);
  expect(first.scale.toArray()).toEqual([1, 1, 1]);
  adapter.dispose();
});

test('prefers procedural geometry and releases replaced meshes and shared material exactly once', () => {
  const adapter = new Constructive3DThreeScene();
  const regular = value(evaluateFrame(compiled('add cube'), 0));
  const apply = (proceduralGeometry: ContextValue) => adapter.applyFrameSnapshot({
    ...regular, objects: regular.objects.map(object => object.path === path ? { ...object, proceduralGeometry } : object),
  });
  adapter.applyFrameSnapshot(regular);
  const initial = adapter.getObject(path) as Mesh;
  const initialDispose = jest.spyOn(initial.geometry, 'dispose');
  apply({ primitive: 'box', args: [1, 2, 3] });
  const root = adapter.getObject(path);
  expect(root).toBeInstanceOf(Group);
  expect(initialDispose).toHaveBeenCalledTimes(1);
  const mesh = root.children[0] as Mesh<BoxGeometry, MeshPhongMaterial>;
  const firstDispose = jest.spyOn(mesh.geometry, 'dispose');
  const materialDispose = jest.spyOn(mesh.material, 'dispose');
  apply({ kind: 'merge', geometries: [
    { primitive: 'box', args: [4, 5, 6] }, { primitive: 'sphere', args: [2, 2, 16] },
  ] });
  expect(firstDispose).toHaveBeenCalledTimes(1);
  expect(materialDispose).not.toHaveBeenCalled();
  const childDisposals = root.children[0].children.map(child => jest.spyOn((child as Mesh).geometry, 'dispose'));
  adapter.applyFrameSnapshot(regular);
  expect(adapter.getObject(path)).toBeInstanceOf(Mesh);
  expect(root.parent).toBeNull();
  expect(materialDispose).toHaveBeenCalledTimes(1);
  for (const dispose of childDisposals) expect(dispose).toHaveBeenCalledTimes(1);

  apply({ primitive: 'box', args: [1, 2, 3] });
  const removed = adapter.getObject(path).children[0] as Mesh<BoxGeometry, MeshPhongMaterial>;
  const removedGeometry = jest.spyOn(removed.geometry, 'dispose');
  const removedMaterial = jest.spyOn(removed.material, 'dispose');
  adapter.applyFrameSnapshot({ ...regular, objects: [] });
  adapter.dispose();
  expect(removedGeometry).toHaveBeenCalledTimes(1);
  expect(removedMaterial).toHaveBeenCalledTimes(1);
});

test('ignores malformed and empty branches without discarding valid siblings', () => {
  const adapter = new Constructive3DThreeScene();
  const snapshot = value(evaluateFrame(compiled('add geo'), 0));
  const proceduralGeometry = { kind: 'merge', geometries: [
    null, { primitive: 'no-such-shape' }, { primitive: 'sphere', args: [1, 1, Infinity] },
    { kind: 'transform', translate: [0, 0, 0], scale: [1, 1, 1], geometry: null },
    { primitive: 'box', args: [1, 1, 1] },
  ] };
  adapter.applyFrameSnapshot({ ...snapshot, objects: snapshot.objects.map(object =>
    object.path === path ? { ...object, proceduralGeometry } : object) });
  const [empty, box] = adapter.getObject(path).children[0].children;
  expect(empty).toBeInstanceOf(Group);
  expect(empty.children).toHaveLength(0);
  expect(box).toBeInstanceOf(Mesh);
  expect(adapter.getObject(path).children[0].children).toHaveLength(2);
  adapter.dispose();
});

test('cuts two oriented window openings into an extruded wall and reuses the static result', () => {
  const text = readFileSync(resolve(__dirname, '../../../docs/examples/window-cutouts.c3d'), 'utf8');
  const scene = compiled(text);
  const adapter = new Constructive3DThreeScene();
  adapter.applyFrameSnapshot(value(evaluateFrame(scene, 0)));
  const facade = adapter.getObject('/obj/facade');
  expect(facade.children).toHaveLength(1);
  const mesh = facade.children[0] as Mesh;
  const hits = (x: number, y: number) => new Raycaster(new Vector3(x, y, 5), new Vector3(0, 0, -1))
    .intersectObject(facade, true);
  expect(hits(-2, 2.3)).toHaveLength(0);
  expect(hits(2, 2.3)).toHaveLength(0);
  expect(hits(0, 2.3)).not.toHaveLength(0);
  expect(hits(-2, 1)).not.toHaveLength(0);
  const jamb = new Raycaster(new Vector3(-2, 2.3, 0), new Vector3(1, 0, 0)).intersectObject(facade, true)[0];
  expect(Math.abs(jamb.normal.z)).toBeCloseTo(Math.sin(12 * Math.PI / 180));

  const dispose = jest.spyOn(mesh.geometry, 'dispose');
  adapter.applyFrameSnapshot(value(evaluateFrame(scene, 1)));
  expect(facade.children[0]).toBe(mesh);
  expect(dispose).not.toHaveBeenCalled();

  const animated = compiled(text.replace('expr /geo/right/tx "2"', 'expr /geo/right/tx "2 - 3.3 * $F"'));
  adapter.applyFrameSnapshot(value(evaluateFrame(animated, 1)));
  expect(dispose).toHaveBeenCalledTimes(1);
  expect(hits(2, 2.3)).not.toHaveLength(0);
  expect(hits(-1.3, 2.3)).toHaveLength(0);
  adapter.dispose();
});

test.each([false, true])('preserves the wall above overlapping floor-aligned doorways (reversed: %s)', reverse => {
  const scene = compiled([
    'add /geo/wall extrude', 'set footprint [[-3.5,-0.3],[3.5,-0.3],[3.5,0.3],[-3.5,0.3]]', 'set height 4',
    ...[[-0.15, 1, 2], [0.15, 1.25, 1.6]].flatMap(([x, width, depth], i) => [
      `add /geo/box${i} box`, `set width ${width}`, 'set height 1.4', `set depth ${depth}`,
      `add /geo/door${i} transform`, `connect /geo/box${i}/geometry /geo/door${i}/geometry`,
      `expr /geo/door${i}/tx "${x}"`, `expr /geo/door${i}/ty "0.7"`,
    ]),
    'add /geo/doors merge',
    `connect /geo/door${reverse ? 1 : 0}/geometry /geo/doors/a`,
    `connect /geo/door${reverse ? 0 : 1}/geometry /geo/doors/b`,
    'add /geo/cut difference', 'connect /geo/wall/geometry /geo/cut/base', 'connect /geo/doors/geometry /geo/cut/cutters',
    'add geo', 'name wall', 'connect /geo/cut/geometry /obj/wall/geometry',
  ].join('\n'));
  const adapter = new Constructive3DThreeScene();
  adapter.applyFrameSnapshot(value(evaluateFrame(scene, 0)));
  const wall = adapter.getObject('/obj/wall');
  const hits = (y: number) => new Raycaster(new Vector3(0.35, y, 5), new Vector3(0, 0, -1)).intersectObject(wall, true);
  expect(hits(0.8)).toHaveLength(0);
  expect(hits(1.63)[0]?.point.z).toBeCloseTo(0.3);
  adapter.dispose();
});

test('renders indexed terrain with normals, a draped line and a draped marker', () => {
  const scene = compiled([
    'add /geo/hill heightfield',
    'set grid {"columns":3,"rows":3,"origin":[0,0],"spacing":[1,1],"heights":[0,0,0,0,8,0,0,0,0]}',
    'add /geo/trail drape',
    'set feature {"kind":"curve","vertices":[[0,0,1],[2,0,1]]}',
    'connect /geo/hill/heightfield /geo/trail/heightfield',
    'add /geo/marker drape',
    'set feature {"kind":"point","position":[1,0,1]}',
    'connect /geo/hill/heightfield /geo/marker/heightfield',
    'add geo', 'name hill', 'connect /geo/hill/geometry /obj/hill/geometry',
    'add geo', 'name trail', 'diffuse 1 0.5 0.25 1', 'connect /geo/trail/geometry /obj/trail/geometry',
    'add geo', 'name marker', 'connect /geo/marker/geometry /obj/marker/geometry',
  ].join('\n'));
  const adapter = new Constructive3DThreeScene();
  adapter.applyFrameSnapshot(value(evaluateFrame(scene, 0)));
  const [hill] = adapter.getObject('/obj/hill').children as Mesh[];
  expect(hill.geometry.index.count).toBe(24);
  expect(hill.geometry.getAttribute('position').count).toBe(9);
  expect(hill.geometry.getAttribute('normal').getY(4)).toBe(1);
  const [trail] = adapter.getObject('/obj/trail').children as Line[];
  expect(trail).toBeInstanceOf(Line);
  expect(Array.from(trail.geometry.getAttribute('position').array)).toEqual([0, 0, 1, 1, 8, 1, 2, 0, 1]);
  const [marker] = adapter.getObject('/obj/marker').children as Points[];
  expect(marker).toBeInstanceOf(Points);
  expect(Array.from(marker.geometry.getAttribute('position').array)).toEqual([1, 8, 1]);
  const dispose = jest.spyOn(trail.geometry, 'dispose');
  adapter.applyFrameSnapshot(value(evaluateFrame(scene, 0)));
  expect(dispose).not.toHaveBeenCalled();
  adapter.dispose();
  expect(dispose).toHaveBeenCalledTimes(1);
});

test('renders the sampled positions from resample as points', () => {
  const scene = compiled([
    'add /geo/sample resample',
    'set curve {"kind":"curve","vertices":[[0,0,0],[2,0,0],[2,0,6]]}',
    'set count 4',
    'add geo', 'name markers', 'connect /geo/sample/geometry /obj/markers/geometry',
  ].join('\n'));
  const adapter = new Constructive3DThreeScene();
  adapter.applyFrameSnapshot(value(evaluateFrame(scene, 0)));
  const [markers] = adapter.getObject('/obj/markers').children as Points[];
  expect(markers).toBeInstanceOf(Points);
  expect(Array.from(markers.geometry.getAttribute('position').array)).toEqual([0, 0, 0, 2, 0, 0, 2, 0, 2, 2, 0, 4, 2, 0, 6]);
  adapter.dispose();
});

test('adds authored emission to unlit curves and procedural points without changing opacity', () => {
  const scene = compiled([
    'add circle 1', 'diffuse 0.25 0.5 0.75 0.5', 'emission 0.5 0.25 0.5 1',
    'add /geo/sample resample',
    'set curve {"kind":"curve","vertices":[[0,0,0],[2,0,0]]}', 'set count 2',
    'add geo', 'name markers', 'diffuse 0.25 0.5 0.75 0.5', 'emission 0.5 0.25 0.5 1',
    'connect /geo/sample/geometry /obj/markers/geometry',
  ].join('\n'));
  const adapter = new Constructive3DThreeScene();
  adapter.applyFrameSnapshot(value(evaluateFrame(scene, 0)));
  const curve = adapter.getObject('/obj/geo1') as Line<BufferGeometry, LineBasicMaterial>;
  const [points] = adapter.getObject('/obj/markers').children as Points<BufferGeometry, PointsMaterial>[];
  const materialValues = [curve, points].map(({ material }) => {
    const { color, opacity } = material;
    return [...color.toArray(), opacity];
  });
  expect(materialValues).toEqual([[0.75, 0.75, 1.25, 0.5], [0.75, 0.75, 1.25, 0.5]]);
  adapter.dispose();
});

test('terrain bounds ignore NoData sentinel heights and other unreferenced vertices', () => {
  const scene = compiled([
    'add /geo/hill heightfield',
    'set grid {"columns":3,"rows":2,"origin":[0,0],"spacing":[1,1],"heights":[0,0,9000,-9999,0,-9999],'
      + '"noData":[false,false,false,true,false,true]}',
    'add geo', 'name hill', 'connect /geo/hill/geometry /obj/hill/geometry',
  ].join('\n'));
  const adapter = new Constructive3DThreeScene();
  adapter.applyFrameSnapshot(value(evaluateFrame(scene, 0)));
  const box = adapter.bounds();
  expect(box.min.toArray()).toEqual([0, 0, 0]);
  expect(box.max.toArray()).toEqual([1, 0, 1]);
  adapter.dispose();
});

test('renders a sweep as one indexed mesh with normals and UVs', () => {
  const scene = compiled([
    'add geo', 'name rail',
    'add /geo/rail sweep',
    'set path [[0,0,0],[0,0,4],[1,1,5]]',
    'set profile [[-0.2,-0.1],[0.2,-0.1],[0.2,0.1],[-0.2,0.1]]',
    'connect /geo/rail/geometry /obj/rail/geometry',
  ].join('\n'));
  const adapter = new Constructive3DThreeScene();
  adapter.applyFrameSnapshot(value(evaluateFrame(scene, 0)));
  const object = adapter.getObject('/obj/rail');
  expect(object.children).toHaveLength(1);
  const [rail] = object.children as Mesh[];
  expect(rail).toBeInstanceOf(Mesh);
  expect(rail.geometry.index.count).toBe(48);
  expect(rail.geometry.getAttribute('position').count).toBe(15);
  expect(rail.geometry.getAttribute('normal').count).toBe(15);
  expect(rail.geometry.getAttribute('uv').count).toBe(15);
  adapter.dispose();
});

test('rebasing a projected survey preserves sub-metre terrain and drape coordinates in Three.js', () => {
  const [easting0, northing0] = [500000, 5000000];
  const toXZ = (easting: number, northing: number) => [easting - easting0, northing0 - northing];
  const origin = toXZ(500000, 5000000);
  const [x, z] = toXZ(500000.25, 4999999.75);
  const scene = compiled([
    'add /geo/hill heightfield',
    'set grid ' + JSON.stringify({ columns: 2, rows: 2, origin, spacing: [0.25, 0.25], heights: [0, 0, 2, 2] }),
    'add geo', 'name hill', 'connect /geo/hill/geometry /obj/hill/geometry',
    'add /geo/trail drape',
    'set feature ' + JSON.stringify({ kind: 'curve', vertices: [[x, 0, 0], [x, 0, z]] }),
    'connect /geo/hill/heightfield /geo/trail/heightfield',
    'add geo', 'name trail', 'connect /geo/trail/geometry /obj/trail/geometry',
  ].join('\n'));
  const adapter = new Constructive3DThreeScene();
  adapter.applyFrameSnapshot(value(evaluateFrame(scene, 0)));
  const [hill] = adapter.getObject('/obj/hill').children as Mesh[];
  const positions = hill.geometry.getAttribute('position');
  expect(positions.getZ(2) - positions.getZ(0)).toBe(0.25);
  const [trail] = adapter.getObject('/obj/trail').children as Line[];
  expect(Array.from(trail.geometry.getAttribute('position').array)).toEqual([0.25, 0, 0, 0.25, 2, 0.25]);
  adapter.dispose();
});

test('renders a noise-displaced mesh with normals recomputed from the displaced triangle', () => {
  const vertices = [0.31, 0, 0.72, -0.27, 0, 1.17, 2.61, 0, -0.63];
  const options = { seed: 571, frequency: 0.27, amplitude: 4.2 };
  const scene = compiled([
    'add geo', 'add /geo/mesh mesh', `set positions ${JSON.stringify(vertices)}`,
    'set indices [0,1,2]', 'set uvs [0,0,0,1,1,0]', 'set smooth true', 'set normals [0,1,0,0,1,0,0,1,0]',
    'add /geo/noise noise', ...Object.entries(options).map(([name, setting]) => `set ${name} ${setting}`),
    'connect /geo/mesh/geometry /geo/noise/geometry', 'connect /geo/noise/geometry /obj/geo1/geometry',
  ].join('\n'));
  const adapter = new Constructive3DThreeScene();
  adapter.applyFrameSnapshot(value(evaluateFrame(scene, 0)));
  const { geometry } = adapter.getObject(path).children[0] as Mesh;
  expect(geometry).toBeInstanceOf(BufferGeometry);
  expect(Array.from(geometry.getIndex().array)).toEqual([0, 1, 2]);
  const positions = geometry.getAttribute('position'), normals = geometry.getAttribute('normal');
  for (let i = 0; i < 3; i++) {
    const [x, , z] = vertices.slice(i * 3, i * 3 + 3);
    expect(positions.getX(i)).toBe(Math.fround(x));
    expect(positions.getY(i)).toBe(Math.fround(sampleNoise2D(x, z, options)));
    expect(positions.getZ(i)).toBe(Math.fround(z));
  }
  const [a, b, c] = [0, 1, 2].map(index => new Vector3().fromBufferAttribute(positions, index));
  const normal = b.sub(a).cross(c.sub(a)).normalize();
  expect(Math.hypot(normal.x, normal.z)).toBeGreaterThan(0.01);
  for (let i = 0; i < 3; i++) {
    const actual = new Vector3().fromBufferAttribute(normals, i);
    expect(actual.distanceTo(normal)).toBeLessThan(1e-6);
  }
  adapter.dispose();
});

test('a mesh that carries images is drawn with them: its colours, its relief and its roughness', () => {
  const { DataTexture, DoubleSide, NoColorSpace, RepeatWrapping, SRGBColorSpace } = jest.requireActual('three') as typeof import('three');
  const adapter = new Constructive3DThreeScene();
  const regular = value(evaluateFrame(compiled('add cube\nroughness 0.4'), 0));
  const apply = (proceduralGeometry: unknown) => adapter.applyFrameSnapshot({
    ...regular, objects: regular.objects.map(object => object.path === path ? { ...object, proceduralGeometry: proceduralGeometry as ContextValue } : object),
  });
  const image = (r: number, g: number, b: number) => ({ width: 2, height: 2, pixels: Array.from({ length: 4 }, () => [r, g, b, 255]).flat(), repeat: true });
  const mesh = {
    primitive: 'mesh', positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2], colors: [1, 1, 1, 1, 1, 1, 1, 1, 1], uvs: [0, 0, 3, 0, 0, 3],
    image: image(200, 100, 50), normalImage: image(128, 128, 255), roughnessImage: image(64, 64, 64),
  };
  type Drawn = { map: InstanceType<typeof DataTexture>; normalMap: InstanceType<typeof DataTexture> | null; roughnessMap: InstanceType<typeof DataTexture> | null; roughness: number; side: number };
  const material = () => (adapter.getObject(path).children[0] as InstanceType<typeof Mesh>).material as unknown as Drawn;
  apply(mesh);
  const drawn = material();
  expect(drawn.map).toBeInstanceOf(DataTexture);
  expect([drawn.map.colorSpace, drawn.map.wrapS, drawn.side]).toEqual([SRGBColorSpace, RepeatWrapping, DoubleSide]);
  // Relief and roughness are numbers, not colours, and repeat as the colours do.
  expect([drawn.normalMap!.colorSpace, drawn.normalMap!.wrapT, drawn.roughnessMap!.colorSpace]).toEqual([NoColorSpace, RepeatWrapping, NoColorSpace]);
  expect(Array.from(drawn.roughnessMap!.image.data as Uint8Array).slice(0, 4)).toEqual([64, 64, 64, 255]);
  // The image is the roughness: the object's own number does not scale it.
  expect(drawn.roughness).toBe(1);
  // The same images again are the same textures; a mesh with colours alone has none of them.
  apply({ ...mesh, positions: [0, 0, 0, 2, 0, 0, 0, 2, 0] });
  expect([material().map, material().normalMap, material().roughnessMap]).toEqual([drawn.map, drawn.normalMap, drawn.roughnessMap]);
  apply({ ...mesh, normalImage: undefined, roughnessImage: undefined, image: image(1, 2, 3) });
  expect([material().normalMap, material().roughnessMap, material().roughness]).toEqual([null, null, 0.4]);
  // One roughness for the whole mesh stands in place of the object's own, where there is no image of it.
  apply({ ...mesh, roughnessImage: undefined, image: image(4, 5, 6), roughness: 0.07 });
  expect([material().roughnessMap, material().roughness]).toEqual([null, 0.07]);
  // An image of the wrong size is left out, and the rest is drawn.
  apply({ ...mesh, image: image(9, 9, 9), normalImage: { width: 3, height: 3, pixels: [0, 0, 0, 0] } });
  expect(material().normalMap).toBeNull();
  expect(material().roughnessMap).not.toBeNull();
  // An image with see-through places is cut out, and keeps its cover when it is drawn small: read coarsely, a pixel
  // is tested against a number of its own and not against a half, so a spray that is mostly gaps does not vanish
  // and leave a far tree bare. An image with no such places is drawn as it was.
  const patched = () => {
    const program = { uniforms: {}, vertexShader: '#include <shadowmap_vertex>', fragmentShader: '#include <alphatest_fragment>' };
    (material() as unknown as { onBeforeCompile(shader: unknown, renderer: unknown): void }).onBeforeCompile(program, undefined);
    return program;
  };
  const written = () => patched().fragmentShader;
  expect(patched().vertexShader).toBe('#include <shadowmap_vertex>');
  expect(written()).toBe('#include <alphatest_fragment>');
  apply({ ...mesh, normalImage: undefined, roughnessImage: undefined, image: { width: 2, height: 2, pixels: [20, 90, 20, 255, 20, 90, 20, 0, 20, 90, 20, 255, 20, 90, 20, 255] } });
  expect(written()).toMatch(/textureSize\(map, 0\)[\s\S]*if \(diffuseColor\.a < mix\(alphaTest, [^;]*smoothstep\(1\.0, 3\.0, c3dCutLevel\)\)\) discard;[\s\S]*#else\s+#include <alphatest_fragment>/);
  expect((material() as unknown as { alphaTest: number }).alphaTest).toBe(0.5);
  // The number belongs to the place on the sheet, not to the pixel of the picture. One that went with the pixel was
  // the same for every sheet behind it: all let the sky through at the same pixels, and a far crown was a net, woven
  // at the slant the numbers were dealt in. Hashed from where on its own sheet a pixel falls, in steps about a pixel
  // across, the cover of sheet behind sheet multiplies up, and what is left is grain that stays on the leaves.
  const whole = (of: unknown) => {
    const program = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>\n#include <shadowmap_vertex>', fragmentShader: '#include <common>\n#include <alphatest_fragment>' };
    (of as { onBeforeCompile(shader: unknown, renderer: unknown): void }).onBeforeCompile(program, undefined);
    return program;
  };
  expect(whole(material()).vertexShader).toMatch(/^#include <common>\nvarying vec3 c3dCutAt;\n#include <begin_vertex>\nc3dCutAt = position;\n/);
  const test = whole(material()).fragmentShader;
  expect(test).toMatch(/^#include <common>\s+varying vec3 c3dCutAt;\s[\s\S]*float c3dCutHash\(vec3 cell\)/);
  expect(test).toMatch(/float c3dCutFine = -log2\(max\(max\(length\(dFdx\(c3dCutAt\)\), length\(dFdy\(c3dCutAt\)\)\), 1e-7\)\);/);
  expect(test).toMatch(/mix\(c3dCutHash\(floor\(exp2\(floor\(c3dCutFine\)\) \* c3dCutAt\)\), c3dCutHash\(floor\(exp2\(ceil\(c3dCutFine\)\) \* c3dCutAt\)\), c3dCutPart\)/);
  expect(test).not.toContain('gl_FragCoord');
  // The shadow of a cut-out is drawn by the same test: a shadow is a coarse picture from the light, where cut against
  // a half a spray casts none. So the shade under a tree is as thick as the tree. An image with no see-through
  // places casts its shadow as any mesh does.
  const { MeshDepthMaterial, RGBADepthPacking } = jest.requireActual('three') as typeof import('three');
  const cast = () => (adapter.getObject(path).children[0] as InstanceType<typeof Mesh>).customDepthMaterial as (InstanceType<typeof MeshDepthMaterial> & { side: number }) | undefined;
  expect(cast()).toBeInstanceOf(MeshDepthMaterial);
  expect([cast()!.map, cast()!.alphaTest, cast()!.side, cast()!.depthPacking]).toEqual([material().map, 0.5, DoubleSide, RGBADepthPacking]);
  expect(whole(cast()).fragmentShader).toBe(test);
  expect(whole(cast()).vertexShader).toBe('#include <common>\nvarying vec3 c3dCutAt;\n#include <begin_vertex>\nc3dCutAt = position;\n#include <shadowmap_vertex>');
  const leaves = cast();
  apply({ ...mesh, normalImage: undefined, roughnessImage: undefined, image: image(7, 8, 9) });
  expect(cast()).toBeUndefined();
  apply({ ...mesh, normalImage: undefined, roughnessImage: undefined, image: { width: 2, height: 2, pixels: [20, 90, 20, 255, 20, 90, 20, 0, 20, 90, 20, 255, 20, 90, 20, 255] } });
  expect(cast()).toBeInstanceOf(MeshDepthMaterial);
  expect(cast()).not.toBe(leaves);
  // A cut-out is a sheet among sheets. Under the sun its shadow is looked up some way toward the light, along the
  // way the shadow's own depth runs, and not along its normal: so the leaves of one spray do not shade one another,
  // and a leaf whose normal points away from the sun is not put behind itself.
  const vertex = patched().vertexShader;
  expect(vertex).toContain('vec3 shadowWorldNormal = vec3( 0.0 );');
  expect(vertex).toMatch(/shadowWorldPosition = worldPosition - vec4\( normalize\( vec3\( directionalShadowMatrix\[ i \]\[ 0 \]\[ 2 \], directionalShadowMatrix\[ i \]\[ 1 \]\[ 2 \], directionalShadowMatrix\[ i \]\[ 2 \]\[ 2 \] \) \) \* 0\.90, 0 \);/);
  expect(vertex).not.toContain('directionalLightShadows[ i ].shadowNormalBias');
  adapter.dispose();
});

test('a mesh marked as shade darkens what is behind it and is not a thing', () => {
  const { CustomBlending, DstColorFactor, InstancedMesh, ShaderMaterial, ZeroFactor } = jest.requireActual('three') as typeof import('three');
  const adapter = new Constructive3DThreeScene();
  const regular = value(evaluateFrame(compiled('add cube'), 0));
  const apply = (proceduralGeometry: unknown) => adapter.applyFrameSnapshot({
    ...regular, objects: regular.objects.map(object => object.path === path ? { ...object, proceduralGeometry: proceduralGeometry as ContextValue } : object),
  });
  const mesh = { primitive: 'mesh', positions: [0, 0, 0, 1, 0, 0, 0, 0, 1], indices: [0, 2, 1], normals: [0, 1, 0, 0, 1, 0, 0, 1, 0], colors: [0.4, 0.4, 0.4, 1, 1, 1, 1, 1, 1] };
  const drawn = () => adapter.getObject(path).children[0] as InstanceType<typeof Mesh>;
  apply(mesh);
  const solid = drawn().material;
  expect(drawn().castShadow).toBe(true);
  // Marked `shade`, it is drawn with the one material shade has: what is there already times its colours, nothing
  // added, no depth written, a little nearer than the ground it lies in. It casts no shadow and takes none.
  apply({ ...mesh, shade: true });
  const shade = drawn().material as InstanceType<typeof ShaderMaterial>;
  expect(shade).toBe(contactShade());
  expect(shade).not.toBe(solid);
  expect(shade).toBeInstanceOf(ShaderMaterial);
  expect([shade.blending, shade.blendSrc, shade.blendDst]).toEqual([CustomBlending, DstColorFactor, ZeroFactor]);
  expect([shade.transparent, shade.depthWrite, shade.vertexColors, shade.polygonOffset, shade.toneMapped, shade.fog]).toEqual([true, false, true, true, false, false]);
  expect(shade.fragmentShader).toMatch(/gl_FragColor = vec4\(clamp\(c3dShade, 0\.0, 1\.0\), 1\.0\);/);
  expect(shade.vertexShader).toMatch(/c3dShade = color;[^}]*#ifdef USE_INSTANCING\s+at = instanceMatrix \* at;/);
  expect([drawn().castShadow, drawn().receiveShadow]).toEqual([false, false]);
  expect(Array.from(drawn().geometry.getAttribute('color').array).slice(0, 3).map(c => +c.toFixed(6))).toEqual([0.4, 0.4, 0.4]);
  // The same again (the next frame of a film) is the same mesh, and still shade.
  const kept = drawn();
  apply({ ...mesh, shade: true });
  expect(drawn()).toBe(kept);
  expect(drawn().material).toBe(contactShade());
  // Drawn at many places it is the same, and casts nothing there either.
  apply({ kind: 'instances', geometry: { ...mesh, shade: true }, matrices: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 3, 0, 4, 1] });
  const many = adapter.getObject(path).children[0] as InstanceType<typeof InstancedMesh>;
  expect(many.material).toBe(contactShade());
  expect(many.castShadow).toBe(false);
  apply({ kind: 'instances', geometry: { ...mesh, shade: true }, matrices: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 3, 0, 4, 1] });
  expect((adapter.getObject(path).children[0] as InstanceType<typeof InstancedMesh>).material).toBe(contactShade());
  // Without colours there is nothing to darken by, and it is a mesh like another.
  apply({ ...mesh, colors: undefined, shade: true });
  expect(drawn().material).not.toBe(contactShade());
  adapter.dispose();
});

test('a sheet can be lit alike from both sides', () => {
  const adapter = new Constructive3DThreeScene();
  const regular = value(evaluateFrame(compiled('add cube'), 0));
  const apply = (proceduralGeometry: unknown) => adapter.applyFrameSnapshot({
    ...regular, objects: regular.objects.map(object => object.path === path ? { ...object, proceduralGeometry: proceduralGeometry as ContextValue } : object),
  });
  const mesh = { primitive: 'mesh', positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2], normals: [0, 1, 0, 0, 1, 0, 0, 1, 0], colors: [1, 1, 1, 1, 1, 1, 1, 1, 1] };
  const drawn = () => adapter.getObject(path).children[0] as InstanceType<typeof Mesh>;
  apply(mesh);
  const turned = drawn().material;
  // Marked `facesAlike`, its normal is turned back for the face seen from behind, so that face is lit as the
  // other is. It is a material of its own, kept; the plain one is left as it was.
  apply({ ...mesh, facesAlike: true });
  const same = drawn().material;
  expect(same).not.toBe(turned);
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: '#include <normal_fragment_begin>\n#include <normal_fragment_maps>' };
  (same as unknown as { onBeforeCompile(shader: unknown, renderer: unknown): void }).onBeforeCompile(shader, undefined);
  expect(shader.fragmentShader).toMatch(/#include <normal_fragment_begin>\s+#if defined\(DOUBLE_SIDED\) && !defined\(FLAT_SHADED\)[^#]*normal \*= faceDirection;\s+nonPerturbedNormal = normal;\s+#endif/);
  const plain = { uniforms: {}, vertexShader: '', fragmentShader: '#include <normal_fragment_begin>' };
  (turned as unknown as { onBeforeCompile?(shader: unknown, renderer: unknown): void }).onBeforeCompile?.(plain, undefined);
  expect(plain.fragmentShader).not.toContain('nonPerturbedNormal = normal;');
  apply({ ...mesh, facesAlike: true });
  expect(drawn().material).toBe(same);
  // At many places it is the same.
  const { InstancedMesh } = jest.requireActual('three') as typeof import('three');
  apply({ kind: 'instances', geometry: { ...mesh, facesAlike: true }, matrices: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 3, 0, 4, 1] });
  expect((adapter.getObject(path).children[0] as InstanceType<typeof InstancedMesh>).material).toBe(same);
  adapter.dispose();
});

test('a mesh can take less of its image in one place than another', () => {
  const adapter = new Constructive3DThreeScene();
  const regular = value(evaluateFrame(compiled('add cube'), 0));
  const apply = (proceduralGeometry: unknown) => adapter.applyFrameSnapshot({
    ...regular, objects: regular.objects.map(object => object.path === path ? { ...object, proceduralGeometry: proceduralGeometry as ContextValue } : object),
  });
  // An image half of it white and half black: its mean, in light, is a half.
  const image = { width: 2, height: 1, pixels: [255, 255, 255, 255, 0, 0, 0, 255], repeat: true };
  const mesh = { primitive: 'mesh', positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2], normals: [0, 0, 1, 0, 0, 1, 0, 0, 1], colors: [1, 1, 1, 1, 1, 1, 1, 1, 1], uvs: [0, 0, 1, 0, 0, 1], image };
  const drawn = () => adapter.getObject(path).children[0] as InstanceType<typeof Mesh>;
  apply(mesh);
  const whole = drawn().material;
  expect(drawn().geometry.getAttribute('c3dImageShare')).toBeUndefined();
  // With `imageShares`, one number to a corner, the corners carry them and the material is one of its own: the
  // plain one, which other meshes with the image and no shares are drawn with, is left as it was.
  apply({ ...mesh, imageShares: [1, 0.5, 0.125] });
  expect(Array.from(drawn().geometry.getAttribute('c3dImageShare').array)).toEqual([1, 0.5, 0.125]);
  const partly = drawn().material;
  expect(partly).not.toBe(whole);
  const shader = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <map_fragment>\n#include <normal_fragment_maps>' };
  (partly as unknown as { onBeforeCompile(shader: unknown, renderer: unknown): void }).onBeforeCompile(shader, undefined);
  expect(shader.uniforms.c3dImageMean.value).toBeCloseTo(0.5, 6);
  expect(shader.vertexShader).toMatch(/attribute float c3dImageShare;\nvarying float c3dImageTakes;/);
  expect(shader.vertexShader).toMatch(/#include <begin_vertex>\nc3dImageTakes = c3dImageShare;/);
  // Where it takes less, what the image gave is drawn toward the image's mean, and its relief toward flat.
  expect(shader.fragmentShader).toMatch(/#include <map_fragment>\s+#ifdef USE_MAP\s+\{[^}]*diffuseColor\.rgb \*= mix\(vec3\(c3dImageMean\), c3dShareGiven, clamp\(c3dImageTakes, 0\.0, 1\.0\)\) \/ max\(c3dShareGiven, vec3\(1e-3\)\);/);
  expect(shader.fragmentShader).toMatch(/vec3 c3dSharePlain = normal;\s+#include <normal_fragment_maps>\s+#ifdef USE_NORMALMAP\s+normal = normalize\(mix\(c3dSharePlain, normal, clamp\(c3dImageTakes, 0\.0, 1\.0\)\)\);/);
  // The same again is the same material; a list of the wrong length is not laid on the corners.
  apply({ ...mesh, imageShares: [0, 0, 0] });
  expect(drawn().material).toBe(partly);
  apply({ ...mesh, imageShares: [1, 1] });
  expect(drawn().geometry.getAttribute('c3dImageShare')).toBeUndefined();
  apply(mesh);
  expect(drawn().material).toBe(whole);
  adapter.dispose();
});

test('a mesh marked for the sky is drawn there: by its image, behind everything, casting no shadow', () => {
  const { Color, DataTexture, PerspectiveCamera, Scene, ShaderMaterial, Vector3 } = jest.requireActual('three') as typeof import('three');
  const adapter = new Constructive3DThreeScene();
  const regular = value(evaluateFrame(compiled('add cube'), 0));
  const apply = (proceduralGeometry: unknown) => adapter.applyFrameSnapshot({
    ...regular, objects: regular.objects.map(object => object.path === path ? { ...object, proceduralGeometry: proceduralGeometry as ContextValue } : object),
  });
  const image = { width: 2, height: 2, pixels: Array.from({ length: 4 }, () => [250, 250, 250, 128]).flat(), repeat: true };
  const sheet = { primitive: 'mesh', positions: [-9, 5, -9, 9, 5, -9, 9, 5, 9], indices: [0, 1, 2], colors: [1, 1, 1, 1, 1, 1, 1, 1, 1], uvs: [0, 0, 1, 0, 1, 1], image, sky: true, opacity: 0.5 };
  apply(sheet);
  const cloud = adapter.getObject(path).children[0] as InstanceType<typeof Mesh>, material = cloud.material as InstanceType<typeof ShaderMaterial>;
  expect(material).toBeInstanceOf(ShaderMaterial);
  expect([cloud.castShadow, cloud.receiveShadow, cloud.frustumCulled, material.transparent, material.depthWrite]).toEqual([false, false, false, true, false]);
  expect(cloud.renderOrder).toBeLessThan(-1e6);
  // Its image is sent as it is, and repeats.
  const map = material.uniforms.map.value as InstanceType<typeof DataTexture>;
  expect(Array.from(map.image.data as Uint8Array).slice(0, 4)).toEqual([250, 250, 250, 128]);
  // When it is drawn it takes the sky's light and the scene's way of writing colours; with neither it is white.
  const scene = new Scene(), camera = new PerspectiveCamera();
  const draw = cloud.onBeforeRender as unknown as (renderer: unknown, scene: unknown, camera: unknown) => void;
  draw(null, scene, camera);
  expect([(material.uniforms.light.value as InstanceType<typeof Color>).getHex(), material.uniforms.opacity.value, material.uniforms.transformSky.value]).toEqual([0xffffff, 0.5, false]);
  scene.userData.constructive3dSky = { light: new Color(1, 0.5, 0.25), transform: true };
  draw(null, scene, camera);
  expect([(material.uniforms.light.value as InstanceType<typeof Color>).toArray(), material.uniforms.transformSky.value]).toEqual([[1, 0.5, 0.25], true]);
  // Under a sky that is worked out it is lit, not painted: it is given the sky, the sun as it is up there, and a step
  // across its image toward the sun, for its thick parts to shade its thin ones.
  expect(material.uniforms.computed.value).toBe(false);
  const picture = new DataTexture(new Uint8Array(4), 1, 1), sunDirection = new Vector3(0.6, 0.8, 0);
  scene.userData.constructive3dSky = { light: new Color(1, 1, 1), transform: false, computed: { picture, sunDirection, cloudSun: new Color(1.5, 1.2, 0.9), above: new Color(0.1, 0.2, 0.3) } };
  draw(null, scene, camera);
  expect([material.uniforms.computed.value, material.uniforms.skyPicture.value === picture]).toEqual([true, true]);
  expect((material.uniforms.cloudSun.value as InstanceType<typeof Color>).toArray()).toEqual([1.5, 1.2, 0.9]);
  // Where the sky can say what the sun is at a height, a layer asks for the sun at its own.
  const asked: number[] = [];
  scene.userData.constructive3dSky = { light: new Color(1, 1, 1), transform: false, computed: { picture, sunDirection, cloudSun: new Color(1.5, 1.2, 0.9), above: new Color(0.1, 0.2, 0.3),
    cloudSunAt: (height: number, target: InstanceType<typeof Color>) => { asked.push(height); return target.setRGB(0.5, 0.25, 0.125); } } };
  draw(null, scene, camera);
  expect(asked.length).toBe(1);
  expect(asked[0]).toBeGreaterThan(0);
  expect((material.uniforms.cloudSun.value as InstanceType<typeof Color>).toArray()).toEqual([0.5, 0.25, 0.125]);
  scene.userData.constructive3dSky = { light: new Color(1, 1, 1), transform: false, computed: { picture, sunDirection, cloudSun: new Color(1.5, 1.2, 0.9), above: new Color(0.1, 0.2, 0.3) } };
  draw(null, scene, camera);
  // Far cloud is lost in the air between: by e for every 24,000 units where the sky does not say, and as it says.
  expect(material.uniforms.clearRange.value).toBe(24000);
  // A heap by that range; a sheet with no depth, which is higher and seen through thinner air, by 1.6 times it.
  // (And by how thin the air is between: haze lies low, and from height cloud is clear to several times as far.)
  // (The air is measured to where the cloud that is seen lies, not to where the layer is entered: a layer looked
  // along from just above is entered near by and seen kilometres off. And the scene's own haze is in the way as
  // well, as much of it as a mesh the same way off is seen through.)
  for (const part of ['reached += clear * taken * (far + s);', 'float away = solid > 1e-4 ? reached / solid : far;', 'float murk = hazeAir.x > 0.0 ? hazeOpticalDepth(cameraPosition, cameraPosition + dir * away, hazeAir.x, hazeAir.y) : 0.0;',
    'color = mix(haze, color, exp(-away * thinAir(cameraPosition.y, cameraPosition.y + dir.y * away) / clearRange));', // (The mist is seen through the air between as the cloud is, as far off as the mist is.)
    'float off = mistDistance(cameraPosition, dir, damp, mistAir);', 'vec3 mistShown = mix(haze, mix(haze, mistLight, 0.5), exp(-off * thinAir(cameraPosition.y, cameraPosition.y + dir.y * off) / clearRange));',
    'vec3 shown = mix(mix(haze * hazeTint, mistShown, damp / max(murk + damp, 1e-6)), color, exp(-murk - damp));',
    // (And the glare round a low sun is in the air in front of the far cloud as it is in front of the sky: a layer
    // looked down on has the sky's glare there, by as much as it is lost in that air, so the glow does not end on a line.)
    'if (glareSun.a > 0.0 && !within && dir.y < 0.0) shown += glareSun.a * sunGlare(max(dot(dir, normalize(glareDirection)), 0.0), skyPast(dir.y, cameraPosition.y, glareHaze, mistAir), glareSun.rgb)',
    '* smoothstep(-0.02, 0.02, dir.y) * (1.0 - exp(-murk - damp - away * thinAir(cameraPosition.y, cameraPosition.y + dir.y * away) / clearRange));',
    'gl_FragColor = vec4(shown * skySeen + constructive3dDomeBefore(dir, away) * townAir(dir.y) * constructive3dFogTint * hazeWispsAlong(cameraPosition, dir, away, layerLampWisps) + constructive3dFogGlow(dir, away, 1.0) * constructive3dFogTint * townAir(dir.y) + layerLampGlow(cameraPosition, dir, away), min(1.0, solid + veil) * opacity);',
    'float clear = exp(-far * thinAir(cameraPosition.y, cameraPosition.y + vDirection.y) / (clearRange * 1.6));', 'float murk = hazeAir.x > 0.0 ? hazeOpticalDepth(cameraPosition, cameraPosition + vDirection, hazeAir.x, hazeAir.y) : 0.0;',
    'gl_FragColor = vec4(mix(mix(haze * hazeTint, mix(haze, mistLight, 0.5), damp / max(murk + damp, 1e-6)), mix(haze, color, clear), exp(-murk - damp)) * skySeen + constructive3dDomeBefore(dir, far) * townAir(dir.y) * constructive3dFogTint * hazeWispsAlong(cameraPosition, dir, far, layerLampWisps) + constructive3dFogGlow(dir, far, 1.0) * constructive3dFogTint * townAir(dir.y) + layerLampGlow(cameraPosition, dir, far), min(1.0, solid + veil) * opacity);'])
    expect(material.fragmentShader).toContain(part);
  // (With no haze in the scene there is none over a cloud, and no tint.)
  expect(material.uniforms.hazeAir.value.toArray()).toEqual([0, 0]);
  expect(material.uniforms.hazeTint.value.toArray()).toEqual([1, 1, 1]);
  expect(material.fragmentShader).toContain('return between / fromGround;');
  expect(material.fragmentShader).not.toMatch(/exp\(-far \/ (38000|60000)\.0\)/);
  scene.userData.constructive3dSky = { light: new Color(1, 1, 1), transform: false, computed: { picture, sunDirection, cloudSun: new Color(1.5, 1.2, 0.9), above: new Color(0.1, 0.2, 0.3), clear: 9000, haze: [0.0008, 150, 0.75, 0.85, 1] } };
  draw(null, scene, camera);
  expect(material.uniforms.clearRange.value).toBe(9000);
  // And the scene's haze, when it has one: how thick at the ground, the height it thins over, and its tint.
  expect(material.uniforms.hazeAir.value.toArray()).toEqual([0.0008, 150]);
  expect(material.uniforms.hazeTint.value.toArray()).toEqual([0.75, 0.85, 1]);
  // The image moves 1/18 for each unit of x, the sheet is 5 up, and the step is a fifth of that, toward +x.
  const toSun = (material.uniforms.toSun.value as { toArray(): number[] }).toArray();
  expect(toSun[0]).toBeCloseTo(1 / 18, 6);
  expect(toSun[1]).toBeCloseTo(0, 6);
  expect(material.fragmentShader).toMatch(/if \(computed\) \{/);
  // A sheet that says no depth is one: nothing is walked through.
  expect((material.uniforms.volume.value as { toArray(): number[] }).toArray()[0]).toBe(0);
  // One that says how deep is drawn as a volume: how deep, how heaped, how much light a metre stops (never so
  // little that a thin layer is left clear, and more with `density`), and how far it has drifted.
  const deepImage = { ...image, pixels: [...image.pixels] };
  apply({ ...sheet, positions: [-9, 5, -9, 9, 5, -9, -9, 5, 9], uvs: [0, 0, 1, 0, 0, -1], indices: [0, 1, 2], image: deepImage, depth: 500, heap: 1, drift: 40, density: 2 });
  const deep = adapter.getObject(path).children[0] as InstanceType<typeof Mesh>, volume = deep.material as InstanceType<typeof ShaderMaterial>;
  (deep.onBeforeRender as unknown as typeof draw)(null, scene, camera);
  const [depth, heap, stops, drift] = (volume.uniforms.volume.value as { toArray(): number[] }).toArray();
  expect([depth, heap, drift]).toEqual([500, 1, 40]);
  // The blurred image a volume is shaped by is kept finely, not in 256 steps: a cloud's shape is found from how
  // fast it rises from place to place, and in steps the side of a cloud is facets.
  expect((volume.uniforms.soft.value as { type: number }).type).toBe(HalfFloatType);
  // (A heap stops a thirtieth of the light in a metre; a level layer three tenths of that, but never so little
  // that the whole of it is clear.)
  expect(stops).toBeCloseTo(0.03 * 2, 9);
  apply({ ...sheet, positions: [-9, 5, -9, 9, 5, -9, -9, 5, 9], uvs: [0, 0, 1, 0, 0, -1], indices: [0, 1, 2], image: { ...image, pixels: [...image.pixels] }, depth: 100, heap: 0 });
  const level = adapter.getObject(path).children[0] as InstanceType<typeof Mesh>;
  (level.onBeforeRender as unknown as typeof draw)(null, scene, camera);
  expect(((level.material as InstanceType<typeof ShaderMaterial>).uniforms.volume.value as { toArray(): number[] }).toArray()[2]).toBeCloseTo(4.5 / 100, 9);
  apply({ ...sheet, positions: [-9, 5, -9, 9, 5, -9, -9, 5, 9], uvs: [0, 0, 1, 0, 0, -1], indices: [0, 1, 2], image: { ...image, pixels: [...image.pixels] }, depth: 1000, heap: 0 });
  const sheeted = adapter.getObject(path).children[0] as InstanceType<typeof Mesh>;
  (sheeted.onBeforeRender as unknown as typeof draw)(null, scene, camera);
  expect(((sheeted.material as InstanceType<typeof ShaderMaterial>).uniforms.volume.value as { toArray(): number[] }).toArray()[2]).toBeCloseTo(0.03 * 0.3, 9);
  // The image moves 1/18 for a unit of x and back 1/18 for a unit of z, which is how a place in the layer is found on it.
  const per = (volume.uniforms.perMetre.value as { toArray(): number[] }).toArray();
  expect(per[0]).toBeCloseTo(1 / 18, 9);
  expect(per[1]).toBeCloseTo(-1 / 18, 9);
  for (const part of ['float cloudAt(vec2 at, float t, float fine, float lod)', 'if (volume.x > 0.0) {']) expect(volume.fragmentShader).toContain(part);
  // It is lit by how much cloud lies toward the sun and how much away from it: light scattered a few times, which
  // models its knobs, and light that has soaked through, which is all that reaches its base.
  // Under a high sun the level top of a sheet is as bright as a white wall laid flat there, half of what the sunward
  // face of a heap is given; under a sun six degrees up or lower it is as it was.
  expect(volume.fragmentShader).toContain('#define LEVEL_TOP 0.5');
  // (Its top only: what comes out of its base has soaked through all of it, and is left as it was.)
  expect(volume.fragmentShader).toContain('vec3 sun = cloudSun * 0.8 * mix(1.0, LEVEL_TOP, smoothstep(0.1, 0.5, sunDirection.y) * min(roll * 2.0, 1.0) * smoothstep(0.3, 0.8, lee / max(whole, 0.001)));');
  // Under a low sun the shade on a rolling top lies in lanes along the sun's way, as much longer than wide as the
  // sun is low (ten times at most, and not at all from seven degrees up), with edges that wander by a billow's
  // width: down one lane the sun reaches into the hollows, down the next only the crests.
  for (const part of ['if (roll > 0.0 && sunDirection.y < 0.12 && sunDirection.y > -0.02) {', 'float drawn = clamp(0.12 / max(sunDirection.y, 0.012), 1.0, 10.0);',
    'along = vec2(dot(ground, vec2(-way.y, way.x)), dot(ground, way) / drawn);', 'along.x += (mix(0.5, cloudNoise(mat2(0.8, -0.6, 0.6, 0.8) * ground / 310.0 + 13.9), 1.0 - smoothstep(0.2, 0.6, cloudGrain / 310.0)) - 0.5) * 240.0;',
    'sunward *= mix(1.0, 0.1 + 1.5 * smoothstep(0.22, 0.78, shade), min(roll * 2.0, 1.0) * smoothstep(1.0, 4.0, drawn));']) expect(volume.fragmentShader).toContain(part);
  for (const part of ['float sunward = between * sigma, lee = behind * sigma;', 'float whole = sunward + lee, overhead = over * sigma;', 'float soak = (1.0 + 2.0 * k * backed) / (2.0 * (1.0 + k * (sunward + backed)));',
    'float few = 0.45 * exp(-sunward) * ahead.x + 0.3 * exp(-sunward * 0.29) * ahead.y + 0.25 * exp(-sunward * 0.083);',
    // Light scattered a few times still leans the way it was going: cloud toward the sun is the brighter for it, and none the darker for it.
    'vec2 ahead = max(vec2(1.0), vec2(min(forward(mu, 0.36), 4.0), forward(mu, 0.18)));']) expect(volume.fragmentShader).toContain(part);
  // A flat layer's image is never seen twice: the sky is cut into squares smaller than a repeat, three times over,
  // and each square reads the image from a place of its own. Its shade is read the same way.
  for (const part of ['vec4 cloudSheet(vec2 at)', 'vec2 p = at * 1.31 + 0.17 + float(n) * vec2(0.3333, 0.6667)', 'vec4 cloud = cloudSheet(vUv);',
    'shade = cloudSheet(vUv + toSun * (0.3 + 1.2 * low)).a * 0.6']) expect(volume.fragmentShader).toContain(part);
  expect(volume.fragmentShader).not.toContain('texture2D(map, vUv');
  // A flat layer that stops less light than most is thin: no billows, no firm edge, and sky through it.
  expect(volume.fragmentShader).toContain('tau = amount * 5.0 * stops *');
  expect(volume.uniforms.stops.value).toBe(2);
  // A layer with depth is the same layer from any height. The mesh says where it lies (the place on its image
  // over the mesh's origin, its base, how far it reaches), and each line of sight is walked from where it comes
  // into the layer to where it leaves: up from the base, down from the top, or from an eye inside it.
  expect((volume.uniforms.lay.value as { toArray(): number[] }).toArray()).toEqual([0.5, -0.5, 5, 9]);
  for (const part of ['float level = volume.x > 0.0 ? (eye.y - lay.z) / volume.x : -1.0;', 'vEye = vec3(lay.xy + eye.xz * perMetre, level);',
    'place.y += volume.x;', 'place = eye + 1000.0 * vec3(way.x * sin(polar), cos(polar), way.y * sin(polar));',
    // A layer with depth is where it is, seen from under it as from over it: a hill or a tower that stands up through
    // its base is behind the base there, and the cloud between is drawn over it. Only a sheet with no depth is as
    // far back as anything can be.
    'within ? -clip.w * 0.9 : vDirection.y < 0.0 || volume.x > 0.0 ? min(clip.z, back) : back']) expect(volume.vertexShader).toContain(part);
  // (And its walk ends at the first solid thing, so only the cloud before a hillside lies over it.)
  for (const part of ['float nearest = solidAt(vec2(0.0));', 'ends = min(ends, nearest);']) expect(volume.fragmentShader).toContain(part);
  for (const part of ['if (volume.x > 0.0) {', 'if (ends <= far) discard;', 'vec2 from = vEye.xy + dir.xz * far * perMetre;', 'float t = t0 + off.y / depth;',
    // Looked at almost level from high over a rolling top, the walk goes on until it has sunk through the top's
    // relief: cut short, one line of sight found a crest and the next none, and the far edge was a strip of dashes.
    'float sink = roll > 0.0 && dir.y < 0.0 ? min(0.85 * roll, 0.6) * depth / max(-dir.y, 0.0005) : 0.0;',
    'float path = min(ends - far, max(depth * (7.0 + 33.0 * roll), sink)), dt = path / count;',
    // A layer thins into the air toward the horizon seen from beneath it. Looked down on it is a floor, solid to the horizon.
    'bool beneath = !within && dir.y > 0.0;', 'if (beneath) solid *= smoothstep(0.012, 0.06, dir.y);',
    // And seen from above it is not tinted the grey of its underside.
    'mix(0.6, 0.0, volume.y) * smoothstep(-0.02, 0.05, dir.y)']) expect(volume.fragmentShader).toContain(part);
  expect(volume.fragmentShader).not.toContain('volume.x > 0.0 && dir.y > 0.0');
  // Before each picture the layers are put in order for the eye: under it (base 5, top 1005), first of all; over
  // it, after everything else; inside it, last.
  const layer = adapter.getObject(path).children[0] as InstanceType<typeof Mesh>, order = (eye: number): number => {
    camera.position.set(0, eye, 0);
    camera.updateMatrixWorld();
    (adapter.scene.onBeforeRender as unknown as typeof draw)(null, adapter.scene, camera);
    return layer.renderOrder;
  };
  expect(layer.userData.constructive3dLayer).toEqual({ base: 5, top: 1005, deep: true });
  expect([order(1), order(6), order(2000)]).toEqual([-1e9 - 1005, 2e9, 1e9 + 1005]);
  order(0);
  // (A sheet of ice hangs below where it formed, seen from over it as from under it.)
  expect(volume.fragmentShader).toContain('if (trail.z > 0.0 && dir.y != 0.0) {');
  // A tower (a layer deeper than two kilometres) is not a heap stretched tall. Its middle leans and wanders as it
  // climbs; its crown is heads as tall as they are broad, not spires; it has shoulders in tiers; one tower is
  // further grown than the next; and its skin is never pushed in through its core nor out past its base.
  for (const part of ['float tower = clamp((volume.x - 2000.0) / 800.0, 0.0, 1.0);', 'at -= tower * perMetre * (lean * 1100.0 * t * sqrt(t) + wander * 130.0 * smoothstep(0.0, 0.25, t));',
    'float crown = mix(1.0, 1800.0 / volume.x, tower)', 'float core = tower * smoothstep(0.5, 0.78, blurred.g * more);', 'float tiers = (swell - 0.38) * 0.42;',
    'push = clamp(push, -0.5 * (1.0 - core), mix(push, need - least + 0.03, tower));']) expect(volume.fragmentShader).toContain(part);
  // A tower is a tower wherever it stands: how much cloud there is over a stretch of country moves its height by a
  // little, and a heap's by a great deal. It stands on its image's own outline, climbs from a skirt no taller than
  // the heaps beside it, and its top is knobbed as its sides are, so it is not a haystack.
  for (const part of ['float more = mix(1.0, mix(0.3 + 1.35 * broad, 0.85 + 0.3 * broad, tower), volume.y);', 'float least = mix(0.45, mix(0.15, 0.4, tower), volume.y)',
    'tall *= mix(1.0, 0.3 + 0.7 * smoothstep(0.42, 0.98, blurred.r * more), tower);', 't /= tall * (1.0 + tower * fine * 0.45 * (n - 0.4));']) expect(volume.fragmentShader).toContain(part);
  // Heaps stand on one level to within some tens of metres, however deep their layer; and a cloud comes in at its
  // base and goes out at its top over a hundred and fifty metres at most.
  for (const part of ['float base = volume.y * (0.11 * cloudNoise(at * 2.9 + 4.3) + 0.05 * cloudNoise(at * 11.0 + 8.1)) * min(1.0, 545.0 / volume.x);', 'min(mix(0.08, 0.13, volume.y), 150.0 / (volume.x * tall))',
    '(1.0 - smoothstep(1.0 - mix(min(0.12, 150.0 / (volume.x * tall)), 0.3, min(roll * 2.0, 1.0)), 1.0, t + lid + sunk))']) expect(volume.fragmentShader).toContain(part);
  // A layer may be banks and thin air inside (`wisps`): three sizes of them, tens of metres across to a couple of
  // hundred, riding with the layer and turning over as it drifts; a bank stands higher than the thin air beside
  // it; and the walk takes no short steps through such a fog, which has no face. As a layer comes it has none.
  expect(volume.uniforms.wisps.value).toBe(0);
  for (const part of ['uniform float wisps;', 'float wispy = 1.0, sunk = 0.0;', 'vec3 air = vec3(at.x / perMetre.x, t * volume.x * 1.6 + volume.w * 0.12, at.y / perMetre.y);',
    '1.0 - smoothstep(0.2, 0.6, cloudGrain / vec3(160.0, 60.0, 22.0))', 'wispy = mix(1.0, 0.04 + 0.96 * smoothstep(0.4, 0.6, banks), wisps);',
    'sunk = 0.6 * wisps * (1.0 - smoothstep(0.38, 0.62, banks));', '* torn * wispy, towered, tower);',
    'if (!close && !amid && here > 0.002 && i < fineUntil && wisps <= 0.0) {']) expect(volume.fragmentShader).toContain(part);
  // A layer says how far its clouds thin away from their middles with no firm skin, and is drawn so: a wider edge,
  // and less of the knobs that push a skin out.
  expect(volume.uniforms.fuzz.value).toBe(0);
  expect(volume.fragmentShader).toContain('float edge = mix(mix(0.08, mix(0.24, 0.07, volume.y), t), 0.42, fuzz);');
  expect(volume.fragmentShader).toContain('* (1.0 - 0.75 * fuzz);');
  // And how much each of its clouds is a lens: the least cloud there has to be over a place grows as the square of
  // how far a level is from the lens's middle, so thin cloud is a sliver there and only thick cloud fills the
  // layer; and what is over a place high up is not what is over it low down.
  expect(volume.uniforms.lens.value).toBe(0);
  expect(volume.fragmentShader).toContain('need = mix(need, 0.1 + 2.0 * (t - 0.4) * (t - 0.4), lens);');
  expect(volume.fragmentShader).toContain('at += lens * perMetre * slant * volume.x * 1.1 * (t - 0.4);');
  // And how much its top rolls. It lies in long low swells, kilometres across, that take up to two fifths off the
  // layer's height; on them it billows, in masses of three sizes that are not the same from one height to the next,
  // each let go where a pixel is as wide as it is; and between billows it is torn thin, but never clear. The sun's
  // light is followed far enough to find the next swell when the sun is low, while straight up there is never more
  // than the layer's own depth; and a level top has the sky overhead more than the sky round the horizon, and is
  // shaded by what cloud is over it.
  expect(volume.uniforms.roll.value).toBe(0);
  for (const part of ['tall *= 1.0 - roll * 0.4 * (1.0 - smoothstep(0.2, 0.8, swells));', 'float near = 1.0 - smoothstep(0.15, 0.5, cloudGrain / 240.0);',
    'vec3 place = vec3(ground.x, t * volume.x * 1.4, ground.y) + vec3(0.0, volume.w * 0.0004, 0.0);', 'vec3 kept = 1.0 - smoothstep(0.2, 0.6, cloudGrain / vec3(280.0, 95.0, 34.0));',
    'lid = (billow - 0.5) * 0.6 * roll;', 'torn = mix(1.0, 0.25 + 0.75 * smoothstep(0.2, 0.52, billow), roll);',
    '(1.0 - smoothstep(1.0 - mix(min(0.12, 150.0 / (volume.x * tall)), 0.3, min(roll * 2.0, 1.0)), 1.0, t + lid + sunk)) * torn * wispy, towered, tower);',
    'span = roll > 0.0 ? clamp(0.4 * roll * depth / max(sunDirection.y, 0.02), depth, 6000.0) : min(depth, 1500.0);', 'float rise = min(depth, 1500.0), stride = float(j) + shift, reach = rise * (0.02 * stride + 0.1 * stride * stride)',
    '+ mix(above, overheadSky, min(roll * 2.0, 1.0) * (0.5 + 0.5 * clamp((1.0 - t) / max(0.4 * roll, 0.01), 0.0, 1.0))) * mix(0.3, 1.0, t) / (1.0 + mix(0.05, 0.35, min(roll * 2.0, 1.0)) * overhead)'])
    expect(volume.fragmentShader).toContain(part);
  apply({ ...sheet, positions: [-9, 5, -9, 9, 5, -9, -9, 5, 9], uvs: [0, 0, 1, 0, 0, -1], indices: [0, 1, 2], image: { ...image, pixels: [...image.pixels] }, depth: 300, heap: 0.75, fuzz: 0.8 });
  const soft = adapter.getObject(path).children[0] as InstanceType<typeof Mesh>;
  (soft.onBeforeRender as unknown as typeof draw)(null, scene, camera);
  expect((soft.material as InstanceType<typeof ShaderMaterial>).uniforms.fuzz.value).toBe(0.8);
  // A layer given the lamps under it has their light on its base: a picture of it, where the picture lies, and
  // what its brightest pixel stands for, which is nothing by day and all of it once it is dark out.
  expect((soft.material as InstanceType<typeof ShaderMaterial>).uniforms.glowRegion.value.toArray()).toEqual([0, 0, 1, 0]);
  const glow = { width: 2, height: 2, pixels: [255, 200, 150, 255, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255], region: [40, -60, 900], peak: 0.15 };
  apply({ ...sheet, positions: [-9, 5, -9, 9, 5, -9, -9, 5, 9], uvs: [0, 0, 1, 0, 0, -1], indices: [0, 1, 2], image: { ...image, pixels: [...image.pixels] }, depth: 300, heap: 0.1, glow });
  const lit = adapter.getObject(path).children[0] as InstanceType<typeof Mesh>, town = (lit.material as InstanceType<typeof ShaderMaterial>).uniforms;
  const dark = windowFrame.night.value.x;
  windowFrame.night.value.x = 1;
  (lit.onBeforeRender as unknown as typeof draw)(null, scene, camera);
  expect(town.glowRegion.value.toArray()).toEqual([40, -60, 900, 0.15]);
  expect([town.glowMap.value.image.width, [...town.glowMap.value.image.data.slice(0, 3)]]).toEqual([2, [255, 200, 150]]);
  windowFrame.night.value.x = 0;
  (lit.onBeforeRender as unknown as typeof draw)(null, scene, camera);
  expect(town.glowRegion.value.w).toBe(0);
  windowFrame.night.value.x = dark;
  // It comes in at the base and soaks up through the layer: all of it at the base, and at the top what so thick a
  // sheet lets through. Its picture holds square roots, and is faded out at its edge.
  for (const part of ['if (glowRegion.w > 0.0) {', 'vec2 across = (cameraPosition.xz + dir.xz * (far + s) - glowRegion.xy) / (2.0 * glowRegion.z) + 0.5',
    'shine += lamps * lamps * glowRegion.w * inside.x * inside.y * 0.3183 * (1.0 + 2.0 * k * overhead) / (2.0 * (1.0 + k * (overhead + under)));'])
    expect((lit.material as InstanceType<typeof ShaderMaterial>).fragmentShader).toContain(part);
  // And the towns that are not in the scene light the base of every cloud over them alike: nothing where the sky
  // says of none.
  expect((lit.material as InstanceType<typeof ShaderMaterial>).fragmentShader).toContain('shine += townUnder * (1.0 + 2.0 * k * overhead) / (2.0 * (1.0 + k * (overhead + sigma * depth * t)));');
  expect(town.townUnder.value.toArray()).toEqual([0, 0, 0]);
  // All a cloud has at night is the night's own light, so an eye among lamps sees as much less of the cloud as it
  // does of the sky between the clouds: both ways a worked-out cloud is drawn read the one number the sky, its
  // stars and the haze are drawn by (1 by day and in the dark).
  expect(town.skySeen).toBe(eyeSky);
  const drawn = (lit.material as InstanceType<typeof ShaderMaterial>).fragmentShader;
  expect(drawn).toContain('gl_FragColor = vec4(shown * skySeen + constructive3dDomeBefore(dir, away) * townAir(dir.y) * constructive3dFogTint * hazeWispsAlong(cameraPosition, dir, away, layerLampWisps) + constructive3dFogGlow(dir, away, 1.0) * constructive3dFogTint * townAir(dir.y) + layerLampGlow(cameraPosition, dir, away), min(1.0, solid + veil) * opacity);');
  expect(drawn).toContain('mix(haze, color, clear), exp(-murk - damp)) * skySeen + constructive3dDomeBefore(dir, far) * townAir(dir.y) * constructive3dFogTint * hazeWispsAlong(cameraPosition, dir, far, layerLampWisps) + constructive3dFogGlow(dir, far, 1.0) * constructive3dFogTint * townAir(dir.y) + layerLampGlow(cameraPosition, dir, far), min(1.0, solid + veil) * opacity);');
  expect(drawn.split('skySeen').length - 1).toBe(3);
  // A sheet of falling ice says where the ice forms, how far it falls, where the far end of a trail lies from its
  // head and how far the trail turns. The renderer follows each line of sight down through the fall.
  expect((volume.uniforms.trail.value as { toArray(): number[] }).toArray()).toEqual([0, 0, 0, 0]);
  expect(volume.uniforms.ice.value).toBeNull();
  const sources = { ...image, pixels: Uint8Array.from(image.pixels) };
  apply({ ...sheet, positions: [-9, 5, -9, 9, 5, -9, -9, 5, 9], uvs: [0, 0, 1, 0, 0, -1], indices: [0, 1, 2], image: { ...image, pixels: [...image.pixels] }, ice: { sources, fall: 3, trail: [-36, 9], veer: 90 } });
  const icy = adapter.getObject(path).children[0] as InstanceType<typeof Mesh>, frozen = icy.material as InstanceType<typeof ShaderMaterial>;
  (icy.onBeforeRender as unknown as typeof draw)(null, scene, camera);
  // (The trail on the image: 36 back along x is 2 of the image, 9 along z is half of it back; and a quarter turn.)
  const [alongU, alongV, fall, veer] = (frozen.uniforms.trail.value as { toArray(): number[] }).toArray();
  expect(alongU).toBeCloseTo(-2, 9);
  expect(alongV).toBeCloseTo(-0.5, 9);
  expect([fall, veer]).toEqual([3, Math.PI / 2]);
  expect((frozen.uniforms.ice.value as { image: { width: number } }).image.width).toBe(image.width);
  // Ice fallen a share of the fall lies that share squared along the trail, and that share of the fall lower; what
  // is left of it is as the node's own sum has it; and the image is read no finer than two steps are apart.
  for (const part of ['if (trail.z > 0.0 && dir.y != 0.0)', 'drawn = turned * fallen * fallen;', 'left = sqrt(fallen) * pow(1.0 - fallen, 0.7);', 'vUv + slope * fallen - drawn',
    'float wide = max(2.0 * fallen * reach * longer, length(slope)) / 40.0;', 'tau = straight / max(abs(dir.y), 0.22);', 'const float ICE_STOPS = 4.5;']) expect(frozen.fragmentShader).toContain(part);
  // Drawn-out ice is in strands that lie the way the trail is seen to run, from a fixed set of patterns of strands.
  for (const part of ['float iceStrands(float along, float across, float grain, float age)', 'float way = mod(atan(runs.y, runs.x), 3.14159265) / 3.14159265 * 32.0, first = floor(way);',
    'sum *= mix(1.0, mix(both.x, both.y, smoothstep(0.0, 1.0, way - first)), 0.8 * steady * combed / sum);']) expect(frozen.fragmentShader).toContain(part);
  // Ice spreads as it falls: the finest strands are only in young ice, the middling ones go next, and old ice is
  // soft. A fifth of the ice is in no strand, and there are none where the way it runs is not steady.
  for (const part of ['float young = 1.0 - smoothstep(0.12, 0.5, age), middling = 1.0 - smoothstep(0.35, 0.85, age);', 'old += there * fallen;', 'old / sum);',
    'float soft = mix(0.15, 0.24, age);', 'float steady = 1.0 - smoothstep(0.06, 0.3, length(fwidth(twice)));']) expect(frozen.fragmentShader).toContain(part);
  // A layer with depth is not one of falling ice, whatever it says; nor is one that does not say how far it falls.
  apply({ ...sheet, positions: [-9, 5, -9, 9, 5, -9, -9, 5, 9], uvs: [0, 0, 1, 0, 0, -1], indices: [0, 1, 2], image: { ...image, pixels: [...image.pixels] }, depth: 100, heap: 0, ice: { sources, fall: 3, trail: [-36, 9], veer: 0 } });
  const both = adapter.getObject(path).children[0] as InstanceType<typeof Mesh>;
  (both.onBeforeRender as unknown as typeof draw)(null, scene, camera);
  expect(((both.material as InstanceType<typeof ShaderMaterial>).uniforms.trail.value as { toArray(): number[] }).toArray()[2]).toBe(0);
  apply({ ...sheet, positions: [-9, 5, -9, 9, 5, -9, -9, 5, 9], uvs: [0, 0, 1, 0, 0, -1], indices: [0, 1, 2], image: { ...image, pixels: [...image.pixels] }, ice: { sources, trail: [-36, 9] } });
  const unsaid = adapter.getObject(path).children[0] as InstanceType<typeof Mesh>;
  (unsaid.onBeforeRender as unknown as typeof draw)(null, scene, camera);
  expect(((unsaid.material as InstanceType<typeof ShaderMaterial>).uniforms.ice.value)).toBeNull();
  // A heap's top is several heads of different heights, not one level.
  // Each head is turrets (domes side by side), and above its foot a heap's sides lean in.
  for (const part of ['float heads = cloudNoise(over / 520.0 + 7.7)', 'float cloudDomes(vec2 p)', 'tall = min(tall * mix(1.0, 1.0 + 0.44 * crown * (turrets - 0.6) + mix(0.004, 0.0, tower), volume.y), 1.0);',
    'within = mix(within, blurred.r * more, volume.y * smoothstep(0.0, 0.3 * mix(1.0, 1100.0 / volume.x, tower), t));']) expect(volume.fragmentShader).toContain(part);
  // A great heap is shaped by how far inside it a place is, in metres, every way at once: inside its image's outline
  // (which draws in as it climbs), under a dome that begins at its base, above a level base. Shaped as a small heap
  // is, a lid so high over each place, it is a cone with flutes down its sides.
  for (const part of ['float level = 0.24 + 0.6 * pow(t, 1.5);', 'float fa = blurred.r * more - 0.42, fb = blurred.g * grown * (1.0 + 0.15 * (cloudHeads(over) - 0.5)) - level;',
    'float walled = (da - 0.28 * up) / 1.038;', 'float slope = up / 500.0, lc = sqrt(1.0 + slope * slope), dc = (da - up * up / 1000.0) / lc;', 'if (tower >= 1.0) return towered;',
    'n = cloudKnobs(q, seen, vec3(0.5, 0.3, 0.2));']) expect(volume.fragmentShader).toContain(part);
  // Each of the two fields is made a distance by dividing it by how fast it rises, found from the image a little to
  // the east and south: a billow added to a field that hardly rises tears pieces off the cloud.
  for (const part of ['vec3 east = cloudSoft(at + vec2(by * perMetre.x, 0.0), lod), south = cloudSoft(at + vec2(0.0, by * perMetre.y), lod);', 'float la = max(length(ga), 0.0005), lb = max(length(gb), 0.00005);',
    'float da = fa / la, db = fb / lb;', 'float cloudHeads(vec2 over) { return cloudNoise(over / 520.0 + 7.7); }']) expect(volume.fragmentShader).toContain(part);
  // Billows are read where the cloud's skin is nearest (half way back to the place), so they move the skin and leave
  // nothing out in clear air; each size is as much of the whole as it is broad; and there are none at the base.
  for (const part of ['vec3 q = (place - 0.5 * way * clamp(inside, -700.0, 700.0)) / 460.0', 'way /= max(length(way), 0.2);',
    'inside += abs(fine) * smoothstep(0.0, 350.0, up) * (560.0 * (cloudKnobs(q, seen, vec3(0.62, 0.26, 0.12)) - 0.45) + 360.0 * (swell - 0.5));']) expect(volume.fragmentShader).toContain(part);
  // The base is level but ragged, the sides turn in to meet it, and the skin is crisp in one place and thins away
  // over a couple of hundred metres in another.
  for (const part of ['round = 150.0;', 'inside = inside < round && lower < round ? round - length(max(vec2(round - inside, round - lower), 0.0)) : min(inside, lower);',
    'towered = smoothstep(0.0, mix(50.0, 220.0, old), inside);', 'towered *= mix(1.0, towered, old);']) expect(volume.fragmentShader).toContain(part);
  // The light finds a great heap with its largest billows on it, so one billow shades the next; it looks toward the
  // sun over stretches that are the same on every line of sight, no further than suits a heap however deep the
  // layer; and the sky's light is dimmed by the cloud overhead, not by the cloud toward the sun.
  for (const part of ['vec3 seen = fine < 0.0 ? vec3(1.0, 0.0, 0.0) :', 'reach = span * (0.004 * stride + 0.03 * stride * stride), next = float(j + 1), upto = span * (0.004 * next + 0.03 * next * next);',
    'between += cloudAt(from + q.xz * perMetre, t0 + q.y / depth, -fine, lod + 1.0) * (upto - last);', 'over += cloudAt(at, t + reach / depth, -fine, lod + 1.0) * (upto - last);',
    '* mix(0.3, 1.0, t) / (1.0 + mix(0.05, 0.35, min(roll * 2.0, 1.0)) * overhead)']) expect(volume.fragmentShader).toContain(part);
  // A tower (a layer deeper than two kilometres) has knobs its own size, pushed less far, least at its top.
  for (const part of ['float knob = min(volume.x * 0.34, 300.0 + 160.0 * tower);', '(1.1 - 0.3 * tower) * smoothstep(0.02, 0.2, within)', 'over /= 1.0 + 0.6 * tower;']) expect(volume.fragmentShader).toContain(part);
  // Where a step of the walk finds cloud it goes all the way back to where there was none, and on in quarter steps.
  for (const part of ['if (s > dt) { s -= dt; stepped = dt * 0.25; before = 0.0; continue; }', 'float count = floor(mix(170.0, 56.0, smoothstep(0.1, 0.7, abs(dir.y))) * deep);']) expect(volume.fragmentShader).toContain(part);
  // A deeper layer is walked in more steps, and a billow smaller than a few pixels is left out.
  for (const part of ['float deep = clamp(depth / 1100.0, 1.0, 2.4);', 'if (s >= path || i >= most) break;', 'cloudGrain = (far + s) * spans;']) expect(volume.fragmentShader).toContain(part);
  scene.userData.constructive3dSky = { light: new Color(1, 0.5, 0.25), transform: true };
  draw(null, scene, camera);
  expect(material.uniforms.computed.value).toBe(false);
  // The scene itself keeps that light: white by day here, since the scene has no world.
  expect((adapter.scene.userData.constructive3dSky as { light: InstanceType<typeof Color> }).light.getHex()).toBe(0xffffff);
  // Toward the horizon it thins to nothing, unless it says what it is there.
  expect((material.uniforms.horizon.value as { toArray(): number[] }).toArray()).toEqual([0, 0, 0, 0]);
  apply({ ...sheet, horizon: [0.6, 0.62, 0.65, 0.9] });
  const held = adapter.getObject(path).children[0] as InstanceType<typeof Mesh>;
  expect(held).not.toBe(cloud);
  (held.onBeforeRender as unknown as typeof draw)(null, scene, camera);
  expect((material.uniforms.horizon.value as { toArray(): number[] }).toArray()).toEqual([0.6, 0.62, 0.65, 0.9]);
  expect(held.userData.skyHorizon).toEqual([0.6, 0.62, 0.65, 0.9]);
  // One that is not four numbers from 0 to 1 is none.
  apply({ ...sheet, horizon: [0.6, 0.62, 2] });
  expect((adapter.getObject(path).children[0] as InstanceType<typeof Mesh>).userData.skyHorizon).toEqual([0, 0, 0, 0]);
  apply(sheet);
  const again = adapter.getObject(path).children[0] as InstanceType<typeof Mesh>;
  (again.onBeforeRender as unknown as typeof draw)(null, scene, camera);
  expect((material.uniforms.horizon.value as { toArray(): number[] }).toArray()).toEqual([0, 0, 0, 0]);
  // The same sheet again is the same object, with its own material still; slid along, it is made again with the same image.
  const cloud2 = again;
  apply(sheet);
  expect(adapter.getObject(path).children[0]).toBe(cloud2);
  expect((adapter.getObject(path).children[0] as InstanceType<typeof Mesh>).material).toBe(material);
  apply({ ...sheet, uvs: [0.5, 0, 1.5, 0, 1.5, 1] });
  expect(adapter.getObject(path).children[0]).not.toBe(cloud2);
  expect((adapter.getObject(path).children[0] as InstanceType<typeof Mesh>).material).toBe(material);
  // Not marked, it is an ordinary mesh with an image.
  apply({ ...sheet, sky: false });
  expect((adapter.getObject(path).children[0] as InstanceType<typeof Mesh>).material).not.toBeInstanceOf(ShaderMaterial);
  expect((adapter.getObject(path).children[0] as InstanceType<typeof Mesh>).castShadow).toBe(true);
  adapter.dispose();
});

test('draws one mesh at many places, and changes level of detail with distance', async () => {
  const { InstancedMesh, LOD, Matrix4, PerspectiveCamera } = jest.requireActual('three') as typeof import('three');
  const adapter = new Constructive3DThreeScene();
  const regular = value(evaluateFrame(compiled('add cube'), 0));
  const apply = (proceduralGeometry: ContextValue) => adapter.applyFrameSnapshot({
    ...regular, objects: regular.objects.map(object => object.path === path ? { ...object, proceduralGeometry } : object),
  });
  const triangle = { primitive: 'mesh', positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2], colors: [1, 0, 0, 1, 0, 0, 1, 0, 0] };
  const at = (x: number) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, 0, 1];
  const instances = { kind: 'instances', geometry: triangle, matrices: [...at(0), ...at(5), ...at(10)] } as unknown as ContextValue;
  apply(instances);
  const placed = adapter.getObject(path).children[0] as InstanceType<typeof InstancedMesh>;
  expect(placed).toBeInstanceOf(InstancedMesh);
  expect(placed.count).toBe(3);
  const matrix = new Matrix4();
  placed.getMatrixAt(2, matrix);
  expect(matrix.elements[12]).toBe(10);
  expect(placed.geometry.getAttribute('position').count).toBe(3);
  // The same value again keeps the same object.
  apply(instances);
  expect(adapter.getObject(path).children[0]).toBe(placed);
  // A list of places that is not whole sixteens is ignored.
  apply({ kind: 'merge', geometries: [{ kind: 'instances', geometry: triangle, matrices: [1, 2, 3] }, { primitive: 'box', args: [1, 1, 1] }] } as unknown as ContextValue);
  expect(adapter.getObject(path).children[0].children).toHaveLength(1);

  // Instances with levels of their own: the places are grouped by squares of ground `cell` wide, each group
  // changes level by its own distance, and every group draws the one geometry of a level.
  const small = { primitive: 'mesh', positions: [0, 0, 0, 0.5, 0, 0, 0, 0.5, 0], indices: [0, 1, 2], colors: [0, 1, 0, 0, 1, 0, 0, 1, 0] };
  const leveled = {
    kind: 'instances', cell: 10, matrices: [...at(1), ...at(5), ...at(42)],
    levels: [{ distance: 0, geometry: triangle }, { distance: 50, geometry: small }, { distance: 200, geometry: null }],
  } as unknown as ContextValue;
  apply(leveled);
  const grouped = adapter.getObject(path).children[0];
  expect(grouped.children).toHaveLength(2);
  const [here, there] = grouped.children as InstanceType<typeof LOD>[];
  expect([here, there].every(group => group instanceof LOD)).toBe(true);
  // A group stands at the middle of its places, and its places are written from there.
  expect([here.position.x, there.position.x]).toEqual([3, 42]);
  // Nothing is drawn of a group until it is looked at: then the level for its distance, and only that.
  expect([here.children.length, there.children.length]).toEqual([0, 0]);
  // Seen from x = -18, the near group is whole and the group 60 off is at its second level.
  const lens = new PerspectiveCamera();
  lens.position.set(-18, 0, 0);
  lens.updateMatrixWorld();
  grouped.updateMatrixWorld(true);
  for (const group of [here, there]) group.update(lens);
  const drawnOf = (group: InstanceType<typeof LOD>) => group.children.filter(child => child.visible) as InstanceType<typeof InstancedMesh>[];
  const [whole] = drawnOf(here), [lesser] = drawnOf(there);
  expect([drawnOf(here).length, drawnOf(there).length, whole.count, lesser.count]).toEqual([1, 1, 2, 1]);
  whole.getMatrixAt(1, matrix);
  expect(matrix.elements[12]).toBe(2);
  expect([whole.geometry.getAttribute('position').getX(1), lesser.geometry.getAttribute('position').getX(1)]).toEqual([1, 0.5]);
  // From the other side each shows the other level, and every group draws the one geometry of a level.
  lens.position.set(62, 0, 0);
  lens.updateMatrixWorld();
  for (const group of [here, there]) group.update(lens);
  expect(drawnOf(there)[0].geometry).toBe(whole.geometry);
  expect(drawnOf(here)[0].geometry).toBe(lesser.geometry);
  // Past the last distance, with no geometry there, nothing.
  lens.position.set(-400, 0, 0);
  lens.updateMatrixWorld();
  for (const group of [here, there]) group.update(lens);
  expect([drawnOf(here).length, drawnOf(there).length]).toEqual([0, 0]);

  // A level given as a description of its geometry (`deferred`) is made when a group comes near enough to show it,
  // and asked for a little before that; until it is there, the level that is there is drawn. One making serves every group.
  let asked = 0;
  const lazy = withDeferredGeometry(true, () => ({
    kind: 'instances', cell: 10, matrices: [...at(1), ...at(5), ...at(42)],
    levels: [{ distance: 0, geometry: deferGeometry('test whole triangle', () => { asked++; return triangle; }) }, { distance: 50, geometry: small }],
  })) as unknown as ContextValue;
  apply(lazy);
  const [nearby, beyond] = adapter.getObject(path).children[0].children as InstanceType<typeof LOD>[];
  adapter.getObject(path).updateMatrixWorld(true);
  lens.position.set(-200, 0, 0);
  lens.updateMatrixWorld();
  for (const group of [nearby, beyond]) group.update(lens);
  expect(asked).toBe(0);
  expect(drawnOf(nearby)[0].geometry.getAttribute('position').getX(1)).toBe(0.5);
  // Within the distance and a third again it is asked for, while the plainer level is still what is drawn.
  lens.position.set(-58, 0, 0);
  lens.updateMatrixWorld();
  nearby.update(lens);
  expect(asked).toBe(1);
  expect(lazyGeometryStats.held).toBeGreaterThan(0);
  expect(drawnOf(nearby)[0].geometry.getAttribute('position').getX(1)).toBe(0.5);
  lens.position.set(-10, 0, 0);
  lens.updateMatrixWorld();
  for (const group of [nearby, beyond]) group.update(lens);
  expect(drawnOf(nearby)[0].geometry.getAttribute('position').getX(1)).toBe(1);
  lens.position.set(40, 0, 0);
  lens.updateMatrixWorld();
  for (const group of [nearby, beyond]) group.update(lens);
  expect(drawnOf(beyond)[0].geometry).toBe(drawnOf(nearby)[0].geometry);
  expect(asked).toBe(1);
  // The same description again is the same object; and when its object goes, what was made for it is let go.
  const before = lazyGeometryStats.bytes;
  apply(withDeferredGeometry(true, () => ({ ...(lazy as object), levels: [{ distance: 0, geometry: deferGeometry('test whole triangle', () => triangle) }, { distance: 50, geometry: small }] })) as unknown as ContextValue);
  expect(adapter.getObject(path).children[0].children[0]).toBe(nearby);
  expect(before).toBeGreaterThan(0);
  apply(leveled);
  expect(lazyGeometryStats.bytes).toBe(0);
  const regrouped = adapter.getObject(path).children[0];
  apply(leveled);
  expect(adapter.getObject(path).children[0]).toBe(regrouped);

  // What changes its level between one picture and the next is told: which object, from which level to which.
  apply(leveled);
  const [first, second] = adapter.getObject(path).children[0].children as InstanceType<typeof LOD>[];
  adapter.getObject(path).updateMatrixWorld(true);
  const look = (x: number): void => { lens.position.set(x, 0, 0); lens.updateMatrixWorld(); for (const group of [first, second]) group.update(lens); };
  look(-18);
  beginLazyPicture();
  look(-18);
  expect(lazyLevelChanges()).toEqual([]);
  beginLazyPicture();
  look(62);
  const changes = lazyLevelChanges();
  expect(changes.map(change => [change.object, change.from, change.to]).sort()).toEqual([[path, 0, 1], [path, 1, 0]]);
  expect(changes.every(change => change.distance > 0 && change.at.length === 3 && change.radius > 0)).toBe(true);
  // In colours: every square in the colour of its level, or only those of the objects named, the rest as they are;
  // and what tints a thing at each place is left off while it is in its level's colour.
  const shownBy = (group: InstanceType<typeof LOD>): InstanceType<typeof InstancedMesh> => group.children.find(child => child.visible) as InstanceType<typeof InstancedMesh>;
  const own = shownBy(first).material;
  configureLazyGeometry({ showLevels: true });
  look(62);
  expect(shownBy(first).material).not.toBe(own);
  expect([0x3fae4a, 0xe6d23a]).toContain((shownBy(first).material as unknown as { color: { getHex(): number } }).color.getHex());
  expect(shownBy(first).instanceColor).toBeNull();
  configureLazyGeometry({ showOnly: ['/obj/another'] });
  look(62);
  expect(shownBy(first).material).toBe(own);
  configureLazyGeometry({ showOnly: [path] });
  look(62);
  expect(shownBy(first).material).not.toBe(own);
  configureLazyGeometry({ showLevels: false, showOnly: [] });
  look(62);
  expect(shownBy(first).material).toBe(own);
  beginLazyPicture();
  look(62);
  expect(lazyLevelChanges()).toEqual([]);

  // A picture made whole keeps all it asked for until it is whole, however long the rest takes to come and however
  // little room there is: nothing it draws is let go to make way for something else it draws.
  const clock = jest.spyOn(performance, 'now');
  let time = 1e6;
  clock.mockImplementation(() => time);
  const late: (() => void)[] = [];
  configureLazyGeometry({ budget: 1, resolve: key => new Promise(resolve => late.push(() => { time += 5000; resolve(resolveDeferredGeometry(key)); })) });
  try {
    const square = (name: string, x: number): unknown => ({ kind: 'instances', cell: 10, matrices: at(x), levels: [{ distance: 0, geometry: deferGeometry('test square ' + name, () => triangle) }] });
    apply(withDeferredGeometry(true, () => ({ kind: 'merge', geometries: [square('one', 1), square('two', 30), square('three', 60)] })) as unknown as ContextValue);
    adapter.getObject(path).updateMatrixWorld(true);
    const let0 = lazyGeometryStats.released, held0 = lazyGeometryStats.held;
    const whole = settleLazyGeometry(adapter.getObject(path), lens);
    // They come one at a time, five seconds apart.
    for (let n = 0; n < 12 && (late.length || n < 3); n++) { late.shift()?.(); await new Promise(resolve => setTimeout(resolve, 0)); }
    await whole;
    expect(lazyGeometryStats.held - held0).toBe(3);
    expect(lazyGeometryStats.released).toBe(let0);
    // The next picture from the same place, long after, makes nothing again: what it draws is what is held, and with
    // no room at all it is still not let go to be made a moment later. Nor is it while the picture is being drawn.
    time += 60000;
    const made0 = lazyGeometryStats.made;
    await settleLazyGeometry(adapter.getObject(path), lens);
    expect(lazyGeometryStats.made).toBe(made0);
    expect(lazyGeometryStats.released).toBe(let0);
    time += 60000;
    adapter.getObject(path).traverse(object => { if ((object as { isLazyCell?: boolean }).isLazyCell) (object as unknown as { update(camera: unknown): void }).update(lens); });
    expect(lazyGeometryStats.released).toBe(let0);
    // A picture that draws less lets go of what it does not draw, when there is no room for it: here two of the
    // three are out of sight (their object is hidden), and go; shown again, they are made again, the same.
    const [, far1, far2] = adapter.getObject(path).children[0].children;
    far1.visible = far2.visible = false;
    time += 60000;
    await settleLazyGeometry(adapter.getObject(path), lens);
    expect(lazyGeometryStats.released - let0).toBe(2);
    expect(lazyGeometryStats.held - held0).toBe(1);
    // While that picture is drawn, something asked for ahead comes: what the picture draws stays, though it was
    // last looked at a minute ago.
    time += 60000;
    far1.traverse(object => { if ((object as { isLazyCell?: boolean }).isLazyCell) (object as unknown as { update(camera: unknown): void }).update(lens); });
    late.shift()?.();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(lazyGeometryStats.released - let0).toBe(2);
    expect(lazyGeometryStats.held - held0).toBe(2);
    far1.visible = far2.visible = true;
    time += 60000;
    const again = settleLazyGeometry(adapter.getObject(path), lens);
    for (let n = 0; n < 12 && (late.length || n < 3); n++) { late.shift()?.(); await new Promise(resolve => setTimeout(resolve, 0)); }
    await again;
    expect(lazyGeometryStats.held - held0).toBe(3);
    expect(lazyGeometryStats.made - made0).toBe(2);
    // What a geometry brought with it goes when it does: the texture of its image, and the material that holds it.
    // (Or a town gone through again and again keeps the pictures of every tree it ever drew.)
    const pictured = { ...(triangle as unknown as Record<string, unknown>), image: { width: 2, height: 2, pixels: Array.from({ length: 16 }, () => 255) } };
    apply(withDeferredGeometry(true, () => ({ kind: 'merge', geometries: [
      { kind: 'instances', cell: 10, matrices: at(1), levels: [{ distance: 0, geometry: deferGeometry('test pictured', () => pictured) }] }, square('two', 30)] })) as unknown as ContextValue);
    adapter.getObject(path).updateMatrixWorld(true);
    time += 60000;
    const once = settleLazyGeometry(adapter.getObject(path), lens);
    for (let n = 0; n < 12 && (late.length || n < 3); n++) { late.shift()?.(); await new Promise(resolve => setTimeout(resolve, 0)); }
    await once;
    const holds: { map: { addEventListener(type: string, heard: () => void): void } }[] = [];
    adapter.getObject(path).traverse(object => { const material = (object as unknown as { material?: { map?: unknown } }).material; if (material?.map) holds.push(material as never); });
    expect(holds.length).toBeGreaterThan(0);
    let gone = 0;
    holds[0].map.addEventListener('dispose', () => { gone++; });
    adapter.getObject(path).children[0].children[0].visible = false;
    time += 60000;
    await settleLazyGeometry(adapter.getObject(path), lens);
    expect(gone).toBe(1);
  } finally {
    clock.mockRestore();
    configureLazyGeometry({ budget: 1.5e9, resolve: resolveDeferredGeometry });
    apply(leveled);
  }

  // Tinted at each place: `tints` is three numbers for each, which the mesh's own colour is multiplied by there.
  const tinted = { kind: 'instances', geometry: triangle, matrices: [...at(0), ...at(5)], tints: [1, 1, 1, 0.5, 1.2, 0.25] } as unknown as ContextValue;
  apply(tinted);
  const shaded = adapter.getObject(path).children[0] as InstanceType<typeof InstancedMesh>;
  expect(Array.from(shaded.instanceColor!.array)).toEqual([1, 1, 1, 0.5, 1.2000000476837158, 0.25]);
  apply(tinted);
  expect(adapter.getObject(path).children[0]).toBe(shaded);
  // Other tints are another thing; tints that are not three to a place are left out.
  apply({ ...(tinted as object), tints: [1, 1, 1, 1, 1, 1] } as unknown as ContextValue);
  expect(adapter.getObject(path).children[0]).not.toBe(shaded);
  apply({ ...(tinted as object), tints: [1, 1, 1] } as unknown as ContextValue);
  expect((adapter.getObject(path).children[0] as InstanceType<typeof InstancedMesh>).instanceColor).toBeNull();
  // Sinking: with `sink`, each is drawn shorter from the first distance from the eye to the second, down to nothing,
  // so that what is drawn only so far off does not stop at a line. It is a material of its own, kept, and the plain
  // one is left as it was; the height that shrinks is the mesh's own, about the place it stands.
  const plainly = (adapter.getObject(path).children[0] as InstanceType<typeof InstancedMesh>).material;
  const sinking = { ...(tinted as object), tints: undefined, sink: [20, 30] } as unknown as ContextValue;
  apply(sinking);
  const low = adapter.getObject(path).children[0] as InstanceType<typeof InstancedMesh>;
  expect(low.material).not.toBe(plainly);
  const sunk = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '' };
  (low.material as unknown as { onBeforeCompile(shader: unknown, renderer: unknown): void }).onBeforeCompile(sunk, undefined);
  expect(sunk.uniforms.c3dSink.value).toEqual([20, 30]);
  expect(sunk.vertexShader).toMatch(/^#include <common>\nuniform vec2 c3dSink;\n\nhighp uint c3dSinkBits\(highp uvec3 v\) \{[\s\S]*?float c3dSinkUnit\(highp uvec3 v\)[^\n]*\n\n#include <begin_vertex>\s+#ifdef USE_INSTANCING/);
  // (Its own number is of where it stands, in whole numbers: the same in software and on a graphics card.)
  expect(sunk.vertexShader).toMatch(/float c3dSinkOwn = c3dSinkUnit\(uvec3\(uvec2\(c3dSinkCell\), 0x165667b1u\)\);/);
  expect(sunk.vertexShader).toMatch(/vec3 c3dSinkAt = \(modelMatrix \* instanceMatrix \* vec4\(0\.0, 0\.0, 0\.0, 1\.0\)\)\.xyz;/);
  expect(sunk.vertexShader).toMatch(/float c3dSinkGone = \(distance\(c3dSinkAt, cameraPosition\) - c3dSink\.x\) \/ max\(c3dSink\.y - c3dSink\.x, 1e-4\);\s+transformed\.y \*= 1\.0 - smoothstep\(0\.0, 1\.0, c3dSinkGone \* \(1\.0 \+ 0\.6 \* c3dSinkOwn\)\);/);
  apply(sinking);
  expect(adapter.getObject(path).children[0]).toBe(low);
  // Other distances are another thing, with a material of its own; the same distances again share one.
  apply({ ...(sinking as object), sink: [20, 40] } as unknown as ContextValue);
  expect(adapter.getObject(path).children[0]).not.toBe(low);
  expect((adapter.getObject(path).children[0] as InstanceType<typeof InstancedMesh>).material).not.toBe(low.material);
  apply({ ...(sinking as object), matrices: [...at(0), ...at(7)] } as unknown as ContextValue);
  expect((adapter.getObject(path).children[0] as InstanceType<typeof InstancedMesh>).material).toBe(low.material);
  // Distances that are not two numbers in order are left out.
  for (const bad of [[30, 20], [20], [-1, 5], ['a', 'b'], 20]) {
    apply({ ...(sinking as object), sink: bad } as unknown as ContextValue);
    expect((adapter.getObject(path).children[0] as InstanceType<typeof InstancedMesh>).material).toBe(plainly);
  }
  // With levels, every level of every group sinks.
  apply({ ...(leveled as object), sink: [100, 180] } as unknown as ContextValue);
  // (What a group draws at a distance: its level for that distance, shown as it is when it is looked at from there.)
  const levelAt = (group: InstanceType<typeof LOD>, distance: number): InstanceType<typeof InstancedMesh> => {
    (group as unknown as { showAt(distance: number): void }).showAt(distance);
    return group.children.find(child => child.visible) as InstanceType<typeof InstancedMesh>;
  };
  for (const group of adapter.getObject(path).children[0].children as InstanceType<typeof LOD>[]) for (const distance of [1, 120]) {
    const shader = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: '#include <begin_vertex>', fragmentShader: '' };
    (levelAt(group, distance).material as unknown as { onBeforeCompile(shader: unknown, renderer: unknown): void }).onBeforeCompile(shader, undefined);
    expect(shader.uniforms.c3dSink.value).toEqual([100, 180]);
  }
  const sunkGroups = adapter.getObject(path).children[0];
  apply({ ...(leveled as object), sink: [100, 180] } as unknown as ContextValue);
  expect(adapter.getObject(path).children[0]).toBe(sunkGroups);
  apply({ ...(leveled as object), sink: [90, 180] } as unknown as ContextValue);
  expect(adapter.getObject(path).children[0]).not.toBe(sunkGroups);
  // With levels, each group's meshes are tinted by the places they draw, at every level.
  apply({ ...(leveled as object), tints: [1, 1, 1, 0.5, 0.5, 0.5, 0.25, 0.75, 1] } as unknown as ContextValue);
  const [close, away] = adapter.getObject(path).children[0].children as InstanceType<typeof LOD>[];
  expect(Array.from(levelAt(close, 1).instanceColor!.array)).toEqual([1, 1, 1, 0.5, 0.5, 0.5]);
  expect(Array.from(levelAt(away, 120).instanceColor!.array)).toEqual([0.25, 0.75, 1]);

  apply({ kind: 'lod', levels: [
    { distance: 0, geometry: { primitive: 'box', args: [1, 1, 1] } }, { distance: 50, geometry: { primitive: 'sphere', args: [1, 1, 8] } }, { distance: 200, geometry: null },
  ] } as unknown as ContextValue);
  const lod = adapter.getObject(path).children[0] as InstanceType<typeof LOD>;
  expect(lod).toBeInstanceOf(LOD);
  expect(lod.levels.map(level => level.distance)).toEqual([0, 50, 200]);
  expect(lod.levels[0].object).toBeInstanceOf(Mesh);
  // Past the last distance there is nothing to draw.
  expect(lod.levels[2].object.children).toHaveLength(0);
  const camera = new PerspectiveCamera();
  const shown = (distance: number) => {
    camera.position.set(0, 0, distance);
    camera.updateMatrixWorld();
    lod.updateMatrixWorld();
    lod.update(camera);
    return lod.levels.findIndex(level => level.object.visible);
  };
  expect([10, 100, 500].map(shown)).toEqual([0, 1, 2]);
  adapter.dispose();
});

test('a mesh marked water is given moving ripples and a mirror, and casts no shadow', () => {
  const { MeshPhysicalMaterial, Object3D } = jest.requireActual('three') as typeof import('three');
  const { waterFrame, waterSurface } = jest.requireActual('../dist/index.js') as typeof import('../src/index');
  const adapter = new Constructive3DThreeScene();
  const regular = value(evaluateFrame(compiled('add cube'), 0));
  const image = { width: 2, height: 2, pixels: Array.from({ length: 4 }, () => [40, 90, 120, 255]).flat(), repeat: true };
  const sheet = { primitive: 'mesh', positions: [-9, 0, -9, 9, 0, -9, 9, 0, 9], indices: [0, 1, 2], colors: [1, 1, 1, 1, 1, 1, 1, 1, 1], uvs: [0, 0, 1, 0, 1, 1], image,
    roughness: 0.06, water: true, chop: 0.75, foam: 0.5, level: 0, swell: 0.4, toward: 90, spread: 0.45, square: 2.5, slope: 0.11, unbuilt: 0.07 };
  adapter.applyFrameSnapshot({ ...regular, time: 2.5, objects: regular.objects.map(object => object.path === path ? { ...object, proceduralGeometry: sheet as unknown as ContextValue } : object) });
  const water = adapter.getObject(path).children[0] as InstanceType<typeof Mesh>, material = water.material as InstanceType<typeof MeshPhysicalMaterial>;
  expect([water.castShadow, water.receiveShadow, material.userData.constructive3dWater]).toEqual([false, true, true]);
  // It moves with the scene's time.
  expect(waterFrame.time.value).toBe(2.5);
  // Its shader is the scene's own material with the water written into it.
  const shader = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: '#include <common>\n#include <project_vertex>',
    fragmentShader: '#include <common>\n#include <map_fragment>\n#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>\n#include <emissivemap_fragment>' };
  material.onBeforeCompile(shader as never, undefined as never);
  expect(shader.uniforms.c3dWaterTime).toBe(waterFrame.time);
  expect((shader.uniforms.c3dWaterKind.value as { toArray(): number[] }).toArray()).toEqual([0.75, 0.5, 0, 0.4]);
  // Its ripples are packets that run about its wind (east here: +x), three sizes of them.
  const wind = (shader.uniforms.c3dWaterWind.value as { toArray(): number[] }).toArray();
  expect([+wind[0].toFixed(6), +wind[1].toFixed(6), wind[2]]).toEqual([1, -0, 0.45]);
  // How finely the water was cut, how steep what was built is, and how steep what was left out: far off, and for
  // what was never built, steepness is drawn as a rougher mirror and not as shape.
  expect((shader.uniforms.c3dWaterBuilt.value as { toArray(): number[] }).toArray()).toEqual([2.5, 0.11, 0.07]);
  expect(shader.fragmentShader).toContain('c3dWaterFootprint() / c3dWaterBuilt.x');
  expect(shader.fragmentShader).toContain('c3dWaterBuilt.z * c3dWaterBuilt.z');
  // Crests are crooked, so that crossing trains weave no lattice.
  expect(shader.fragmentShader).toContain('crook * 5.0');
  // A ripple is left out by how far a pixel reaches the way it runs, and a pixel on water is long and narrow.
  for (const part of ['float runs = dot(dir, c3dWaterLook), span = pixel * sqrt(runs * runs + (1.0 - runs * runs) * c3dWaterNarrow * c3dWaterNarrow);', 'c3dWaterUnder = smoothstep(0.0, 0.16, c3dWaterNeed);']) expect(shader.fragmentShader).toContain(part);
  for (const size of ['7.0', '1.9', '0.45']) expect(shader.fragmentShader).toContain(`c3dWaterPackets(c3dWaterAt.xz, c3dWaterTime, ${size}, c3dWaterPixel`);
  // A group of ripples travels at half the ripples' own speed.
  expect(shader.fragmentShader).toMatch(/along - 0\.5 \* turns \/ k \* t/);
  // Nothing is laid over it in tiles: its image of ripples is not used, and its colour is read so that no repeat shows.
  expect(shader.fragmentShader).not.toContain('#include <normal_fragment_maps>');
  expect(shader.fragmentShader).not.toContain('#include <map_fragment>');
  expect(shader.fragmentShader).toMatch(/mix\(texture2D\(map, c3dWaterLaid\), texture2D\(map, c3dWaterTurned\)/);
  expect(shader.vertexShader).toMatch(/c3dWaterLift = transformed\.y;/);
  // Done twice it is still one patch, and water bends light as water does.
  const plain = new MeshPhysicalMaterial();
  expect(waterSurface(waterSurface(plain, { chop: 2, foam: -1 }), { chop: 0, foam: 0 })).toBe(plain);
  expect(plain.ior).toBeCloseTo(1.333, 6);
  // With a shore the mesh says how deep each corner is and how much has broken there, and the material where the
  // beach lies, how far the swash runs and what the bed is.
  const beach = { ...sheet, image: { ...image }, shore: [4, 0, 0.3, 0.6, -0.1, 0], beach: [0.04, 3.5, 5, 0, 1], bed: [0.6, 0.45, 0.2] };
  adapter.applyFrameSnapshot({ ...regular, time: 2.5, objects: regular.objects.map(object => object.path === path ? { ...object, proceduralGeometry: beach as unknown as ContextValue } : object) });
  const shelving = adapter.getObject(path).children[0] as InstanceType<typeof Mesh>, program = { ...shader, uniforms: {} as Record<string, { value: unknown }>, vertexShader: '#include <common>\n#include <project_vertex>',
    fragmentShader: '#include <common>\n#include <map_fragment>\n#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>\n#include <emissivemap_fragment>' };
  expect(Array.from(shelving.geometry.getAttribute('c3dShore').array)).toEqual([4, 0, 0.3, 0.6, -0.1, 0].map(Math.fround));
  (shelving.material as InstanceType<typeof MeshPhysicalMaterial>).onBeforeCompile(program as never, undefined as never);
  expect((program.uniforms.c3dWaterShore.value as { toArray(): number[] }).toArray().map(one => +one.toFixed(4))).toEqual([0.04, 3.5, +(Math.PI * 2 / 5).toFixed(4), 1]);
  expect((program.uniforms.c3dWaterBed.value as { toArray(): number[] }).toArray().map(one => +one.toFixed(2))).toEqual([0.6, 0.45, 0.2]);
  expect(program.vertexShader).toMatch(/c3dWaterShelf = c3dShore;/);
  expect(program.fragmentShader).toMatch(/if \(c3dWaterShore\.w > 0\.0\)/);
  // Water with no shore has none drawn.
  expect((shader.uniforms.c3dWaterShore.value as { toArray(): number[] }).toArray()[3]).toBe(0);
  // Water mirrors the sky. Asked to mirror the scene, its mesh draws the scene's mirror image for itself before it
  // is drawn, and its material reads that picture: until there is one (how.x is 0) it mirrors the sky as before.
  expect(shelving.onBeforeRender).toBe(Object3D.prototype.onBeforeRender);
  const mirroring = { ...sheet, image: { ...image }, mirror: 'scene' };
  adapter.applyFrameSnapshot({ ...regular, time: 2.5, objects: regular.objects.map(object => object.path === path ? { ...object, proceduralGeometry: mirroring as unknown as ContextValue } : object) });
  const mirrored = adapter.getObject(path).children[0] as InstanceType<typeof Mesh>, reads = { ...program, uniforms: {} as Record<string, { value: unknown }>,
    vertexShader: '#include <common>\n#include <project_vertex>', fragmentShader: '#include <common>\n#include <lights_fragment_maps>' };
  expect(mirrored.onBeforeRender).not.toBe(Object3D.prototype.onBeforeRender);
  (mirrored.material as InstanceType<typeof MeshPhysicalMaterial>).onBeforeCompile(reads as never, undefined as never);
  expect(reads.uniforms.c3dWaterMirror.value).toBeNull();
  // The back of a wave that would mirror under the horizon mirrors the dark face of the next wave, not flat sky.
  expect(reads.fragmentShader).toContain('radiance *= 1.0 - 0.5 * c3dWaterUnder;');
  expect((reads.uniforms.c3dWaterMirrorHow.value as { toArray(): number[] }).toArray()).toEqual([0, 0, 0, 0]);
  expect(reads.vertexShader).toMatch(/c3dWaterMirrorAt = c3dWaterMirrorMatrix \* vec4\(c3dWaterAt\.x, c3dWaterMirrorHow\.y, c3dWaterAt\.z, 1\.0\)/);
  expect(reads.fragmentShader).toMatch(/radiance = mix\(radiance, seen\.rgb \+ radiance \* \(1\.0 - seen\.a\), kept\)/);
  // With nothing to draw into (the scene is being drawn for its depth alone) it does nothing.
  expect(() => mirrored.onBeforeRender({} as never, { overrideMaterial: {} } as never, {} as never, mirrored.geometry, mirrored.material as never, undefined as never)).not.toThrow();
  // Rain: the mesh says how hard, and the material draws the rings of its drops. With none it draws none.
  expect(wind[3]).toBe(0);
  const raining = { ...sheet, image: { ...image }, rain: 0.6 };
  adapter.applyFrameSnapshot({ ...regular, time: 2.5, objects: regular.objects.map(object => object.path === path ? { ...object, proceduralGeometry: raining as unknown as ContextValue } : object) });
  const rained = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: '#include <common>\n#include <project_vertex>', fragmentShader: '#include <common>\n#include <normal_fragment_maps>' };
  ((adapter.getObject(path).children[0] as InstanceType<typeof Mesh>).material as InstanceType<typeof MeshPhysicalMaterial>).onBeforeCompile(rained as never, undefined as never);
  expect((rained.uniforms.c3dWaterWind.value as { toArray(): number[] }).toArray()[3]).toBe(0.6);
  expect(rained.fragmentShader).toMatch(/c3dWaterTilt \+= c3dWaterRings\(c3dWaterAt\.xz, c3dWaterTime, c3dWaterWind\.w\)/);
  // A function is written before what calls it, and after what it calls: a shader that does not compile draws nothing.
  expect(rained.fragmentShader.indexOf('float c3dWaterHash(')).toBeLessThan(rained.fragmentShader.indexOf('vec2 c3dWaterRings('));
  expect(rained.fragmentShader.indexOf('vec2 c3dWaterRings(')).toBeLessThan(rained.fragmentShader.indexOf('c3dWaterTilt += c3dWaterRings('));
  adapter.dispose();
});

test('a part marked fine is drawn with the detail of a real surface, each kind of surface with a material of its own', () => {
  const { MeshPhysicalMaterial } = jest.requireActual('three') as typeof import('three');
  const { surfaceDetail } = jest.requireActual('../dist/index.js') as typeof import('../src/index');
  const adapter = new Constructive3DThreeScene();
  const regular = value(evaluateFrame(compiled('add cube'), 0));
  const part = (more: Record<string, unknown>) => ({ primitive: 'mesh', positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2], colors: [1, 1, 1, 1, 1, 1, 1, 1, 1], ...more });
  const merged = { kind: 'merge', geometries: [part({}), part({ detail: 'fine' }), part({ detail: 'fine', surface: 'clear' }), part({ detail: 'fine', surface: 'paint' }), part({ detail: 'fine', surface: 'soft' }), part({ detail: 'fine', surface: 'plant' })] };
  adapter.applyFrameSnapshot({ ...regular, objects: regular.objects.map(object => object.path === path ? { ...object, proceduralGeometry: merged as unknown as ContextValue } : object) });
  const meshes: InstanceType<typeof Mesh>[] = [];
  adapter.getObject(path).traverse(object => { if ((object as InstanceType<typeof Mesh>).isMesh) meshes.push(object as InstanceType<typeof Mesh>); });
  const kinds = meshes.map(mesh => (mesh.material as InstanceType<typeof MeshPhysicalMaterial>).userData.constructive3dDetail ?? 'plain');
  expect(kinds).toEqual(['plain', 'fine', 'clear', 'paint', 'plain', 'plant']);
  // The plain part and the soft one are drawn with the object's own material; the others each with one made from it.
  expect(meshes[0].material).toBe(meshes[4].material);
  expect(new Set(meshes.map(mesh => mesh.material)).size).toBe(5);
  // Each of those is in the scene's haze as the first one is: what the haze writes into a shader is carried over.
  for (const mesh of meshes) {
    const program = { uniforms: {} as Record<string, unknown>, vertexShader: '#include <fog_pars_vertex>\n#include <fog_vertex>', fragmentShader: '#include <fog_pars_fragment>\n#include <fog_fragment>' };
    (mesh.material as InstanceType<typeof MeshPhysicalMaterial>).onBeforeCompile(program as never, undefined as never);
    expect(program.uniforms.constructive3dHazeDensity).toBeDefined();
    expect(program.fragmentShader).toContain('hazeOpticalDepth');
    // And fades into the sky that is behind it, where the sky is worked out.
    expect(program.uniforms.constructive3dHazePicture).toBeDefined();
    expect(program.fragmentShader).toContain('texture2D(constructive3dHazePicture, vec2(atan(way.z, way.x) / 6.2831853 + 0.5, asin(0.02) / 3.14159265 + 0.5)).rgb * constructive3dHazeTint');
    // One of many copies is hazed where it stands, which is where its own matrix puts it.
    expect(program.vertexShader).toMatch(/constructive3dHazeAt = instanceMatrix \* constructive3dHazeAt;[\s\S]*constructive3dWorldPosition = \(modelMatrix \* constructive3dHazeAt\)\.xyz/);
  }
  // The detail is written into the material's shader, and comes off again.
  // Paint is under a clear coat, and has it taken off again with the detail.
  const car = new MeshPhysicalMaterial(), off = surfaceDetail(car, { surface: 'paint' });
  expect(car.clearcoat).toBe(1);
  off();
  expect(car.clearcoat).toBe(0);
  const plain = new MeshPhysicalMaterial(), shader = () => ({ uniforms: {} as Record<string, unknown>, vertexShader: '#include <common>\n#include <begin_vertex>\n#include <project_vertex>',
    fragmentShader: '#include <common>\n#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>\n#include <emissivemap_fragment>\n#include <lights_physical_pars_fragment>\n#include <lights_fragment_end>' });
  const remove = surfaceDetail(plain), with_ = shader();
  plain.onBeforeCompile(with_ as never, undefined as never);
  expect(with_.fragmentShader).toMatch(/c3dDetailLeaf/);
  // A leaf is lit through: by each light that falls on its far side, after that light's shadow has been counted,
  // and by the sky on its far side. It does not glow of itself, so a leaf in shadow is in shadow.
  expect(with_.fragmentShader).toMatch(/#define RE_Direct c3dDetailDirect/);
  expect(with_.fragmentShader).toMatch(/RE_Direct_Physical\(lit[^;]*;\s*reflectedLight\.directDiffuse \+= saturate\(dot\(-geometryNormal, lit\.direction\)\) \* lit\.color \* RECIPROCAL_PI \* \(c3dDetailLamp > 0\.0 \? c3dDetailThin : c3dDetailThinDay\) \* back;/);
  // A lamp that casts no shadow lights a crown by chance and not all through: nearly all of the leaves next it, fewer
  // the deeper in, never less than what a lamp finds through the gaps; and only leaves, and only by as much as the
  // lamp is short of casting a whole shadow.
  expect(with_.fragmentShader).toContain(`float share = max(exp(-c3dDetailFar / ${LEAF_REACH.toFixed(2)}), ${LEAF_SEEN.toFixed(3)});`);
  expect(with_.fragmentShader).toContain('lit.color *= mix(1.0, smoothstep(-0.12, 0.12, c3dDetailPatch - (1.0 - share)), c3dDetailBare * c3dDetailLeafy);');
  expect(with_.fragmentShader).toMatch(/if \(c3dDetailBare > 0\.0 && c3dDetailLeafy > 0\.0\) \{/);
  expect(LEAF_REACH).toBe(2);
  expect(LEAF_SEEN).toBe(0.12);
  // And no leaf has more of a lamp than a leaf four units from it has, which is about what the pavement under a
  // street lamp has: a spray hard by a lantern does not burn.
  expect(with_.fragmentShader).toContain('float c3dDetailHeld = c3dDetailLeafy;');
  expect(with_.fragmentShader).toContain('if (c3dDetailLamp > 0.0 && c3dDetailHeld > 0.0) lit.color *= mix(1.0, min(1.0, c3dDetailFar * c3dDetailFar / 16.0000), c3dDetailHeld);');
  expect(LEAF_NEAR).toBe(4);
  // Of a plant the wood is held to the same: what of it is not leaf. Its leaves are held as any leaf is.
  const tree = new MeshPhysicalMaterial(), grown = shader();
  surfaceDetail(tree, { surface: 'plant' });
  tree.onBeforeCompile(grown as never, undefined as never);
  expect(tree.userData.constructive3dDetail).toBe('plant');
  expect(grown.fragmentShader).toContain('float c3dDetailHeld = max(c3dDetailLeafy, 1.0 - smoothstep(0.0, 0.15, c3dDetailLeafy));');
  // A plant's leaves in the light are not as green as their green: part of the way to a straw grey as bright, under
  // the sun and more under the sky, and what the sun sends through them is of that colour. The colour is set where
  // the lights read it. Grass, and whatever else is green and no plant, keeps its own.
  expect([LEAF_DAY, LEAF_SKY, LEAF_STRAW]).toEqual([0.4, 0.6, [1.1, 1, 0.7]]);
  expect(grown.fragmentShader).toContain('return mix(c, dot(c, vec3(0.2126, 0.7152, 0.0722)) * vec3(1.10, 1.00, 0.70), much * c3dDetailLeafy);');
  expect(grown.fragmentShader).toContain('seen.diffuseContribution = c3dDetailLeafDay(material.diffuseContribution, 0.40);');
  expect(grown.fragmentShader).toMatch(/if \(c3dDetailLeafy > 0\.0\) material\.diffuseContribution = c3dDetailLeafDay\(material\.diffuseContribution, 0\.60\);\s*#include <lights_fragment_end>/);
  expect(grown.fragmentShader).toContain('c3dDetailThinDay = c3dDetailLeafDay(diffuseColor.rgb, 0.40) * vec3(1.3, 1.12, 0.36) * c3dDetailLeafy;');
  expect(grown.fragmentShader).toContain('getIBLIrradiance(-geometryNormal) * RECIPROCAL_PI * c3dDetailThinDay;');
  expect(with_.fragmentShader).toContain('c3dDetailThinDay = c3dDetailThin;');
  expect(with_.fragmentShader).not.toMatch(/c3dDetailLeafDay\(material|seen\.diffuse/);
  expect(grown.fragmentShader).not.toMatch(/seen\.diffuseColor|material\.diffuseColor =/);
  const { ShaderChunk } = jest.requireActual('three');
  expect(ShaderChunk.lights_physical_pars_fragment).toContain('BRDF_Lambert( material.diffuseContribution )');
  // A spray by a lamp is lit leaf by leaf. Half of it has the lamp straight on it and the rest has it through one
  // leaf, in dapples a hand across that are their share where they are too small to see apart.
  expect([LEAF_AMONG, LEAF_BACK, LEAF_PALE, LEAF_THROUGH]).toEqual([0.5, 0.5, 0.3, [0.3, 0.42, 0.08]]);
  expect(with_.fragmentShader).toContain('c3dDetailOpen = mix(0.50, smoothstep(-0.1, 0.1, clamp((c3dDetailNoise3(c3dDetailAt * 8.0 + 3.0) * 0.6 + c3dDetailNoise3(c3dDetailAt * 17.0 + 7.0) * 0.4 - 0.5) * 2.6 + 0.5, 0.0, 1.0) - 0.50), 1.0 - smoothstep(0.03, 0.12, c3dDetailSeen));');
  expect(with_.fragmentShader).toContain('lit.color *= mix(vec3(1.0), mix(vec3(0.30, 0.42, 0.08), vec3(1.0), c3dDetailOpen), c3dDetailLeafy);');
  // Less shows on a leaf's far side than on its lit face, and the lit face is paler than the leaf's own green.
  expect(with_.fragmentShader).toContain('back = mix(1.0, 0.50, c3dDetailLeafy);');
  expect(grown.fragmentShader).toContain('seen.diffuseContribution = mix(material.diffuseContribution, vec3(dot(material.diffuseContribution, vec3(0.2126, 0.7152, 0.0722))), 0.30 * c3dDetailLeafy);');
  // All of it is a lamp's light on leaves and nothing else: the sun, the sky and every other surface are as they were.
  const leafByLeaf = with_.fragmentShader.slice(with_.fragmentShader.indexOf('PhysicalMaterial seen = material;'), with_.fragmentShader.indexOf('RE_Direct_Physical(lit,'));
  expect(leafByLeaf).toMatch(/^PhysicalMaterial seen = material;\s*float back = 1\.0;\s*if \(c3dDetailLamp > 0\.0 && c3dDetailLeafy > 0\.0\) \{[^}]*\}\s*$/);
  // Each lamp says as it is counted whether it casts a shadow and how far off it is; the sun says it casts one.
  const lamps = shader();
  lamps.fragmentShader += '\n#include <lights_fragment_begin>';
  plain.onBeforeCompile(lamps as never, undefined as never);
  expect(lamps.fragmentShader).not.toContain('#include <lights_fragment_begin>');
  expect(lamps.fragmentShader).toMatch(/getPointLightInfo\( pointLight, geometryPosition, directLight \);\s*c3dDetailBare = 1\.0; c3dDetailLamp = 1\.0; c3dDetailFar = distance\( pointLight\.position, geometryPosition \);/);
  expect(lamps.fragmentShader).toMatch(/pointLightShadow = pointLightShadows\[ i \];\s*c3dDetailBare = 1\.0 - pointLightShadow\.shadowIntensity;/);
  expect(lamps.fragmentShader).toMatch(/getSpotLightInfo\( spotLight, geometryPosition, directLight \);\s*c3dDetailBare = 1\.0; c3dDetailLamp = 1\.0; c3dDetailFar = distance\( spotLight\.position, geometryPosition \);/);
  expect(lamps.fragmentShader).toMatch(/spotLightShadow = spotLightShadows\[ i \];\s*c3dDetailBare = 1\.0 - spotLightShadow\.shadowIntensity;/);
  // (Between the last lamp and the sun, the lamps' glint on a dry road is pressed: see lamp-glint.test.)
  expect(lamps.fragmentShader).toMatch(/c3dDetailBare = 0\.0; c3dDetailLamp = 0\.0;\s*\{\s*float c3dGlintIs = [^}]*\}\s*#if \( NUM_DIR_LIGHTS > 0 \) && defined\( RE_Direct \)/);
  // (The light is counted where it was: after its own shadow, before the next light.)
  expect(lamps.fragmentShader.indexOf('c3dDetailBare = 1.0 - spotLightShadow.shadowIntensity;')).toBeLessThan(lamps.fragmentShader.lastIndexOf('RE_Direct( directLight'));
  expect(with_.fragmentShader).toMatch(/reflectedLight\.indirectDiffuse \+= getIBLIrradiance\(-geometryNormal\) \* RECIPROCAL_PI \* c3dDetailThinDay;/);
  expect(with_.fragmentShader).toMatch(/c3dDetailLeafy = c3dDetailLeaf\(diffuseColor\.rgb\);\s*c3dDetailThin = diffuseColor\.rgb \* vec3\([^)]*\) \* c3dDetailLeafy;/);
  expect(with_.fragmentShader).not.toMatch(/totalEmissiveRadiance \+= diffuseColor\.rgb \* vec3/);
  expect(with_.vertexShader).toMatch(/c3dDetailSway/);
  // Grass is known by its green. A surface that says it is grass is a sward whatever its colour: a parched lawn is straw.
  expect(with_.fragmentShader).toContain('float sward = leaf * smoothstep(0.8, 0.97, c3dDetailFacing.y);');
  const lawn = new MeshPhysicalMaterial(), dried = shader();
  surfaceDetail(lawn, { surface: 'grass' });
  lawn.onBeforeCompile(dried as never, undefined as never);
  expect(dried.fragmentShader).toContain('float sward = 1.0 * smoothstep(0.8, 0.97, c3dDetailFacing.y);');
  // A road is known by its colour, is given its stones, its cracks and its wear, and takes a sheen where it is worn.
  expect(with_.fragmentShader).toMatch(/c3dDetailTar = c3dDetailRoad\(diffuseColor\.rgb, c3dDetailFacing\)/);
  expect(with_.fragmentShader).toMatch(/c3dDetailCells/);
  expect(with_.fragmentShader).toMatch(/#include <roughnessmap_fragment>\s+roughnessFactor = mix\(roughnessFactor, min\(roughnessFactor, 0\.6\), c3dDetailTar/);
  // Grain 4 cm across is gone before a pixel is 2 cm: drawn any smaller it is static, and crawls as the camera moves.
  expect(with_.fragmentShader).toMatch(/grain \* 0\.07 \* \(1\.0 - smoothstep\(0\.004, 0\.016, pixel\)\)/);
  expect(with_.fragmentShader).toMatch(/c3dDetailNoise\(flat2 \* 61\.0\) \* 0\.4 \* \(1\.0 - smoothstep\(0\.0015, 0\.006, pixel\)\)/);
  // After rain (\`world wet\`) what lies flat is darker, has a sheen, and is a mirror where water stands.
  expect(with_.uniforms.c3dDetailWet).toBe((jest.requireActual('../dist/index.js') as typeof import('../src/index')).waterFrame.wet);
  // It dries in patches, water stands in hollows and in worn tracks, what soaks water up goes darker than what
  // sheds it, and the film of water is not equally smooth everywhere.
  expect(with_.fragmentShader).toContain('c3dDetailDamp = smoothstep(0.8, 0.97, c3dDetailFacing.y) * (1.0 - leaf) * smoothstep(0.0, 0.3, c3dDetailWet * 1.3 - drying);');
  expect(with_.fragmentShader).toContain('hollow + 0.1 * c3dDetailWorn');
  expect(with_.fragmentShader).toContain('plain *= 1.0 - mix(0.16, 0.56, smoothstep(0.3, 0.85, roughness)) * c3dDetailDamp;');
  expect(with_.fragmentShader).toContain('min(roughnessFactor, mix(0.2, 0.46, c3dDetailSheen))');
  expect(with_.fragmentShader).toMatch(/0\.08, c3dDetailPool\)/);
  // Paint is not a road: its roughness is left to its clear coat. What is on a car and is not paint has a finish of
  // its own, marked at each corner (\`c3dFinish\`): chrome is a mirror, a lamp's lens is glass, a tyre is rubber
  // with no clear coat over it.
  const painted = shader();
  surfaceDetail(car, { surface: 'paint' });
  car.onBeforeCompile(painted as never, undefined as never);
  expect(painted.fragmentShader).not.toMatch(/c3dDetailTar \*/);
  expect(painted.vertexShader).toMatch(/attribute float c3dFinish;/);
  expect(painted.fragmentShader).toMatch(/roughnessFactor = mix\(mix\(mix\(roughnessFactor, 0\.07, c3dDetailChrome\), 0\.14, c3dDetailLens\), 0\.93, c3dDetailRubber\)/);
  remove();
  const without = shader();
  plain.onBeforeCompile(without as never, undefined as never);
  expect(without.fragmentShader).not.toMatch(/c3dDetail/);
  adapter.dispose();
});

test('a fine part that is paint or soft is drawn rounded: shallow joins share a normal, sharp edges are kept and known', () => {
  const { BufferGeometry, Float32BufferAttribute } = jest.requireActual('three') as typeof import('three');
  const { roundNormals } = jest.requireActual('../dist/index.js') as typeof import('../src/index');
  // Two faces along the x axis meeting at `degrees`: one flat on the ground, one tilted up from it.
  const folded = (degrees: number) => {
    const a = degrees * Math.PI / 180, geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 0, 0, 0, Math.sin(a), Math.cos(a), 1, 0, 0], 3));
    roundNormals(geometry);
    const read = (name: string) => Array.from(geometry.getAttribute(name).array as Float32Array).map(value => +value.toFixed(3));
    return { normal: read('normal'), round: read('c3dRound'), edge: read('c3dEdge') };
  };
  // At 20 degrees the corners they share have one normal, between the two faces; no edge is sharp.
  const shallow = folded(20);
  expect(shallow.normal.slice(0, 3)).toEqual(shallow.normal.slice(9, 12));
  expect(shallow.normal[1]).toBeLessThan(1);
  expect(shallow.normal.slice(6, 9)).toEqual([0, 1, 0]);
  expect(Math.min(...shallow.edge)).toBe(1000);
  // At 80 degrees each face keeps its own normal, and the edge between them is known to both: the corner across
  // from it is as far from it as the face is high, the two on it are on it.
  const sharp = folded(80);
  expect(sharp.normal.slice(0, 9)).toEqual([0, 1, 0, 0, 1, 0, 0, 1, 0]);
  expect(sharp.edge.slice(0, 9)).toEqual([1000, 1000, 0, 1000, 1000, 0, 1000, 1000, 1]);
  // What the shape would face if that edge were turned: between the two, the same for both faces.
  expect(sharp.round.slice(0, 3)).toEqual(sharp.round.slice(9, 12));
  expect(sharp.round[1]).toBeGreaterThan(0.5);
  expect(sharp.round[1]).toBeLessThan(1);

  // In a scene: a part marked fine and paint gets them, a plain one does not, and changing the mark rebuilds it.
  const adapter = new Constructive3DThreeScene();
  const regular = value(evaluateFrame(compiled('add cube'), 0));
  const part = (more: Record<string, unknown>) => ({ primitive: 'mesh', positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2], colors: [1, 1, 1, 1, 1, 1, 1, 1, 1], ...more });
  const shown = (geometry: unknown) => {
    adapter.applyFrameSnapshot({ ...regular, objects: regular.objects.map(object => object.path === path ? { ...object, proceduralGeometry: geometry as ContextValue } : object) });
    return (adapter.getObject(path).children[0] as InstanceType<typeof Mesh>).geometry;
  };
  expect(shown(part({})).getAttribute('c3dRound')).toBeUndefined();
  expect(shown(part({ detail: 'fine', surface: 'paint' })).getAttribute('c3dRound')).toBeDefined();
  expect(shown(part({ detail: 'fine', surface: 'soft' })).getAttribute('c3dEdge')).toBeDefined();
  expect(shown(part({ detail: 'fine' })).getAttribute('c3dRound')).toBeUndefined();
  adapter.dispose();
});

test('the sun\'s shadow covers what casts one: a sea or a sheet of cloud is not counted in', () => {
  const adapter = new Constructive3DThreeScene();
  const regular = value(evaluateFrame(compiled('add cube'), 0));
  const flat = (half: number, more: Record<string, unknown>) => ({ primitive: 'mesh', positions: [-half, 0, -half, half, 0, -half, 0, 1, half], indices: [0, 1, 2], colors: [1, 1, 1, 1, 1, 1, 1, 1, 1], ...more });
  const merged = { kind: 'merge', geometries: [flat(2, {}), flat(60000, { water: true, chop: 0.5, foam: 0 })] };
  adapter.applyFrameSnapshot({ ...regular, objects: regular.objects.map(object => object.path === path ? { ...object, proceduralGeometry: merged as unknown as ContextValue } : object) });
  const wide = (box: { min: { x: number }; max: { x: number } }) => box.max.x - box.min.x;
  expect(wide(adapter.bounds())).toBeGreaterThan(100000);
  expect(wide(adapter.shadowBounds())).toBeLessThan(10);
  // Where nothing casts a shadow, it is everything.
  const sea = { kind: 'merge', geometries: [flat(60000, { water: true, chop: 0.5, foam: 0 })] };
  adapter.applyFrameSnapshot({ ...regular, objects: regular.objects.map(object => object.path === path ? { ...object, proceduralGeometry: sea as unknown as ContextValue } : object) });
  expect(wide(adapter.shadowBounds())).toBeGreaterThan(100000);
  // Flat ground at the feet of what stands on it is not counted in either, however wide; a flat thing overhead is.
  const plane = (half: number, y: number) => ({ primitive: 'mesh', positions: [-half, y, -half, half, y, -half, half, y, half, -half, y, half], indices: [0, 2, 1, 0, 3, 2], colors: Array.from({ length: 12 }, () => 1) });
  const show = (...geometries: unknown[]) => adapter.applyFrameSnapshot({ ...regular, objects: regular.objects.map(object => object.path === path ? { ...object, proceduralGeometry: { kind: 'merge', geometries } as unknown as ContextValue } : object) });
  show(flat(2, {}), plane(300, 0));
  expect(wide(adapter.shadowBounds())).toBeLessThan(10);
  show(flat(2, {}), plane(300, 0), plane(20, 3));
  expect(wide(adapter.shadowBounds())).toBeCloseTo(40, 6);
  // Ground alone is still what the shadow covers.
  show(plane(300, 0));
  expect(wide(adapter.shadowBounds())).toBeCloseTo(600, 6);
  adapter.dispose();
});

test('the sun\'s shadow is laid where a thing stands, before it has ever been drawn', () => {
  // A tree is levels of detail, each a group of parts, in an object that stands somewhere in the scene. Its parts
  // are counted where the object stands, not in the middle of the world where an undrawn group is taken to be.
  const adapter = new Constructive3DThreeScene();
  const regular = value(evaluateFrame(compiled('add cube'), 0));
  const part = { primitive: 'mesh', positions: [-2, 0, -2, 2, 0, -2, 0, 9, 2], indices: [0, 1, 2], colors: [1, 1, 1, 1, 1, 1, 1, 1, 1] };
  const tree = { kind: 'lod', levels: [{ distance: 0, geometry: { kind: 'merge', geometries: [part] } }, { distance: 200, geometry: part }] };
  const placed = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 500, 0, -300, 1];
  adapter.applyFrameSnapshot({ ...regular, objects: regular.objects.map(object => object.path === path ? { ...object, worldMatrix: placed, proceduralGeometry: tree as unknown as ContextValue } : object) });
  const box = adapter.shadowBounds();
  expect(box.min.x).toBeCloseTo(498, 6);
  expect(box.max.x).toBeCloseTo(502, 6);
  expect(box.min.z).toBeCloseTo(-302, 6);
  expect(box.max.y).toBeCloseTo(9, 6);
  adapter.dispose();
});

test('under a computed sky the clouds are in what lights the scene and what it mirrors, and are taken out with the clouds', () => {
  const adapter = new Constructive3DThreeScene();
  const regular = value(evaluateFrame(compiled('world sky on\nworld environment nishita\nworld environment elevation 40\nadd cube'), 0));
  const pixels = Array.from({ length: 4 * 4 * 4 }, () => 255);
  const sheet = (opacity: number) => ({ primitive: 'mesh', sky: true, opacity, image: { width: 4, height: 4, pixels },
    positions: [-20000, 2000, -20000, 20000, 2000, -20000, -20000, 2000, 20000, 20000, 2000, 20000], uvs: [0, 0, 1, 0, 0, 1, 1, 1], indices: [0, 2, 1, 1, 2, 3], normals: [0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0] });
  const show = (geometry?: unknown) => adapter.applyFrameSnapshot({ ...regular, objects: regular.objects.map(object => object.path === path ? { ...object, proceduralGeometry: geometry as ContextValue } : object) });
  show();
  const clear = adapter.world.atmosphere!.texture;
  expect(adapter.world.lit).toBe(clear);
  expect(adapter.scene.environment).toBe(clear);
  // With a sheet of cloud overhead the scene is lit by another picture: the sky's, with the cloud in it.
  const solid = sheet(1);
  show(solid);
  const clouded = adapter.world.lit!;
  expect(clouded).not.toBe(clear);
  expect(adapter.world.atmosphere!.texture).toBe(clear);
  expect(adapter.scene.environment).toBe(clouded);
  const top = (texture: { image: { data: ArrayLike<number>; width: number; height: number } }) => texture.image.data[((texture.image.height - 1) * texture.image.width) * 4 + 2];
  expect(top(clouded as never)).not.toBe(top(clear as never));
  // The same clouds: the same picture. Other clouds: another, and the old one is let go.
  show(solid);
  expect(adapter.world.lit).toBe(clouded);
  const disposed = jest.fn();
  clouded.addEventListener('dispose', disposed);
  show(sheet(0.5));
  expect(adapter.world.lit).not.toBe(clouded);
  expect(adapter.scene.environment).toBe(adapter.world.lit);
  expect(disposed).toHaveBeenCalledTimes(1);
  // No clouds: the sky's own picture again.
  show();
  expect(adapter.world.lit).toBe(clear);
  expect(adapter.scene.environment).toBe(clear);
  adapter.dispose();
});

test('the glass of a building is a window: a room behind it when it is fine, a pane that is lit after dark when it is not', () => {
  const { BufferGeometry, Float32BufferAttribute, MeshPhysicalMaterial } = jest.requireActual('three') as typeof import('three');
  const { darkAt, hourAt, lightsAt, windowFrame, windowGlass, windowLights, windowRooms } = jest.requireActual('../dist/index.js') as typeof import('../src/index');
  // Two sashes of one window, a hand's width of rail between them, and another window two metres along the wall;
  // a fourth pane faces another way. Each pane is two triangles.
  const pane = (x: number, y: number, w: number, h: number, turned = false): number[] => {
    const at = (u: number, v: number) => (turned ? [3, v, u] : [u, v, 0]);
    return [at(x, y), at(x + w, y), at(x + w, y + h), at(x, y), at(x + w, y + h), at(x, y + h)].flat();
  };
  const positions = [...pane(0, 1, 1, 0.8), ...pane(0, 1.9, 1, 0.8), ...pane(3, 1, 1, 1.7), ...pane(0, 1, 1, 1.7, true)];
  const normals = [...Array.from({ length: 18 }, () => [0, 0, 1]).flat(), ...Array.from({ length: 6 }, () => [1, 0, 0]).flat()];
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  windowRooms(geometry);
  const room = geometry.getAttribute('c3dRoom'), half = geometry.getAttribute('c3dPane');
  const of = (i: number) => [room.getX(i), room.getY(i), room.getZ(i), half.getX(i), half.getY(i)].map(n => +n.toFixed(3));
  // Both sashes say the one window: its middle, half its width, half its height.
  expect(of(0)).toEqual([0.5, 1.85, 0, 0.5, 0.85]);
  expect(of(6)).toEqual(of(0));
  expect(of(12)).toEqual([3.5, 1.85, 0, 0.5, 0.85]);
  expect(of(18)).toEqual([3, 1.85, 0.5, 0.5, 0.85]);
  // Glass brought out from its window says by how much, and its window is where it was.
  const out = new BufferGeometry();
  out.setAttribute('position', new Float32BufferAttribute(positions.map((at, i) => at + normals[i] * 0.4), 3));
  out.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  windowRooms(out, 0.4);
  const stood = out.getAttribute('c3dRoom');
  expect([0, 12, 18].map(i => [stood.getX(i), stood.getY(i), stood.getZ(i)].map(n => +n.toFixed(3)))).toEqual([[0.5, 1.85, 0], [3.5, 1.85, 0], [3, 1.85, 0.5]]);

  // Lights: all of an evening's until ten, few in the small hours, some before dawn; none of it while the sun is well up.
  expect([18, 21.9, 23.25, 0, 3, 6, 12].map(hour => +lightsAt(hour).toFixed(2))).toEqual([1, 1, 0.65, 0.44, 0.1, 0.25, 0.4]);
  expect([20, 6, 0, -6, -30].map(darkAt)).toEqual([0, 0, 0.5, 1, 1]);
  // The hour is the scene's own: by its time zone, or by its longitude, and evening where no time is said.
  const nine = Date.UTC(2026, 5, 19, 4, 0);
  expect(hourAt({ epochMs: nine, timezone: 'America/Los_Angeles' })).toBe(21);
  expect(hourAt({ epochMs: nine, origin: { lon: -120 } })).toBe(20);
  expect(hourAt()).toBe(20);

  // In a scene, glass is drawn with a material of its own at either level, and says how many of its windows are lit.
  const adapter = new Constructive3DThreeScene();
  const regular = value(evaluateFrame(compiled('world datetime 2026-06-18T21:00:00-07:00\nworld origin 37.77 -122.42 10\nworld timezone America/Los_Angeles\nadd cube'), 0));
  const glass = (more: Record<string, unknown>) => ({ primitive: 'mesh', positions: pane(0, 1, 1, 1.7), indices: [0, 1, 2, 3, 4, 5], normals: Array.from({ length: 6 }, () => [0, 0, 1]).flat(), colors: Array.from({ length: 18 }, () => 0.1), surface: 'glass', ...more });
  const merged = { kind: 'merge', geometries: [glass({}), glass({ detail: 'fine' }), glass({ detail: 'fine', lights: 0.9 })] };
  adapter.applyFrameSnapshot({ ...regular, objects: regular.objects.map(object => object.path === path ? { ...object, proceduralGeometry: merged as unknown as ContextValue } : object) });
  const meshes: InstanceType<typeof Mesh>[] = [];
  adapter.getObject(path).traverse(object => { if ((object as InstanceType<typeof Mesh>).isMesh) meshes.push(object as InstanceType<typeof Mesh>); });
  expect(meshes.map(mesh => (mesh.material as InstanceType<typeof MeshPhysicalMaterial>).userData.constructive3dDetail)).toEqual(['pane', 'window', 'window']);
  expect(new Set(meshes.map(mesh => mesh.material)).size).toBe(3);
  for (const mesh of meshes) expect(mesh.geometry.getAttribute('c3dRoom')).toBeDefined();
  const shader = () => ({ uniforms: {} as Record<string, { value: unknown }>, vertexShader: '#include <common>\n#include <project_vertex>', fragmentShader: '#include <common>\n#include <color_fragment>\n#include <emissivemap_fragment>' });
  const programs = meshes.map(mesh => { const program = shader(); (mesh.material as InstanceType<typeof MeshPhysicalMaterial>).onBeforeCompile(program as never, undefined as never); return program; });
  expect(programs.map(program => program.uniforms.c3dWindowLights.value)).toEqual([windowLights, windowLights, 0.9]);
  // Only the fine one follows the line of sight into a room; both give light after dark.
  expect(programs.map(program => program.fragmentShader.includes('float tz = deep / d.z'))).toEqual([false, true, true]);
  for (const program of programs) expect(program.fragmentShader).toContain('totalEmissiveRadiance += c3dWinGlow * c3dWindowShows;');
  // The scene keeps the hour: nine at night in June is past sunset and before ten.
  expect(windowFrame.night.value.x).toBeGreaterThan(0.5);
  expect(windowFrame.night.value.y).toBe(1);
  // Glass is smooth and no metal, and the material is given back as it was.
  const own = new MeshPhysicalMaterial({ roughness: 0.4, metalness: 0.35 }), off = windowGlass(own, { fine: true });
  expect([own.roughness, own.metalness]).toEqual([0.05, 0]);
  off();
  expect([own.roughness, own.metalness, own.userData.constructive3dDetail]).toEqual([0.4, 0.35, undefined]);
  // A far wall says how far apart its windows are, and rows of them are drawn on it: a wall between them, lit or dark.
  const wall = new MeshPhysicalMaterial({ roughness: 0.85 }), far = windowGlass(wall, { fine: true, grid: [3.4, 3.2] });
  expect([wall.userData.constructive3dDetail, wall.roughness]).toEqual(['windows', 0.85]);
  const drawn = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: '#include <common>\n#include <begin_vertex>\n#include <project_vertex>', fragmentShader: '#include <common>\n#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <emissivemap_fragment>' };
  wall.onBeforeCompile(drawn as never, undefined as never);
  expect((drawn.uniforms.c3dWindowGrid.value as { x: number; y: number }).y).toBe(3.2);
  expect(drawn.fragmentShader).toContain('floor(2.0 * c3dWinHalf / c3dWindowGrid + 0.5)');
  expect(drawn.fragmentShader).not.toContain('float tz = deep / d.z');
  far();
  // A pane that stands for a whole window says how much of it is glass, and glows by that much: 1 where it says nothing.
  const plain = new MeshPhysicalMaterial(), shown = { ...drawn, uniforms: {} as Record<string, { value: unknown }>, vertexShader: '#include <common>\n#include <begin_vertex>\n#include <project_vertex>', fragmentShader: '#include <common>\n#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <emissivemap_fragment>' };
  windowGlass(plain, { fine: true, shows: 0.78 });
  plain.onBeforeCompile(shown as never, undefined as never);
  expect(shown.uniforms.c3dWindowShows.value).toBe(0.78);
  expect(shown.fragmentShader).toContain('totalEmissiveRadiance += c3dWinGlow * c3dWindowShows;');
  expect(drawn.uniforms.c3dWindowShows.value).toBe(1);
});

test('the glass of a car is seen through: a tint that mirrors more the more it is seen aslant, and casts no shadow', () => {
  const { MeshPhysicalMaterial } = jest.requireActual('three') as typeof import('three');
  const { clearGlass } = jest.requireActual('../dist/index.js') as typeof import('../src/index');
  const adapter = new Constructive3DThreeScene();
  const regular = value(evaluateFrame(compiled('add cube'), 0));
  const pane = { primitive: 'mesh', positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2], colors: [1, 1, 1, 1, 1, 1, 1, 1, 1], surface: 'clear' };
  const places = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 0, 0, 1];
  // At either level of realism, alone or drawn at many places as a street draws its cars.
  const merged = { kind: 'merge', geometries: [pane, { ...pane, positions: [...pane.positions], detail: 'fine' }, { kind: 'instances', matrices: places, geometry: { ...pane, positions: [...pane.positions] } }] };
  adapter.applyFrameSnapshot({ ...regular, objects: regular.objects.map(object => object.path === path ? { ...object, proceduralGeometry: merged as unknown as ContextValue } : object) });
  const meshes: InstanceType<typeof Mesh>[] = [];
  adapter.getObject(path).traverse(object => { if ((object as InstanceType<typeof Mesh>).isMesh) meshes.push(object as InstanceType<typeof Mesh>); });
  expect(meshes.length).toBe(3);
  for (const mesh of meshes) {
    const material = mesh.material as InstanceType<typeof MeshPhysicalMaterial>;
    expect([material.userData.constructive3dDetail, material.transparent, material.depthWrite, mesh.castShadow]).toEqual(['clear', true, false, false]);
  }
  const own = new MeshPhysicalMaterial({ roughness: 0.5, metalness: 0.3 }), off = clearGlass(own);
  const program = { uniforms: {}, vertexShader: '', fragmentShader: '#include <normal_fragment_maps>' };
  own.onBeforeCompile(program as never, undefined as never);
  expect(program.fragmentShader).toContain('diffuseColor.a = mix(0.5, 0.96, 0.04 + 0.96 * c3dClearAslant);');
  expect([own.roughness, own.metalness]).toEqual([0.04, 0]);
  off();
  expect([own.transparent, own.depthWrite, own.roughness, own.metalness]).toEqual([false, true, 0.5, 0.3]);
});

test('ground of several kinds: a mesh with `blend` is drawn with the other kinds laid over its own by an image of weights', () => {
  const adapter = new Constructive3DThreeScene();
  const regular = value(evaluateFrame(compiled('add cube'), 0));
  const image = (shade: number) => ({ width: 2, height: 2, pixels: Array.from({ length: 16 }, (_, i) => (i % 4 === 3 ? 255 : shade)), repeat: true });
  const layers = [{ image: image(90), normalImage: image(128), size: 2 }, { image: image(160), size: 1 }, { image: image(120), normalImage: image(128), size: 1.6, roughness: 0.8 }];
  const ground = (blend: unknown) => ({ primitive: 'mesh', positions: [-5, 0, 5, 5, 0, 5, 5, 0, -5, -5, 0, -5], indices: [0, 1, 2, 0, 2, 3], colors: Array.from({ length: 12 }, () => 1),
    uvs: [0, 0, 5, 0, 5, 5, 0, 5], image: image(100), normalImage: image(128), blend });
  const shown = (blend: unknown) => {
    adapter.applyFrameSnapshot({ ...regular, world: { ...regular.world, skyLighting: true } as never, objects: regular.objects.map(object => object.path === path ? { ...object, proceduralGeometry: ground(blend) as unknown as ContextValue } : object) });
    return (adapter.getObject(path).children[0] as InstanceType<typeof Mesh>).material as InstanceType<typeof MeshPhysicalMaterial>;
  };
  const material = shown({ mask: image(0), rect: [-5, -5, 10, 10], layers });
  expect(material.userData.constructive3dGround).toBe(3);
  const program = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: '#include <common>\n#include <begin_vertex>',
    fragmentShader: '#include <common>\n#include <map_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>' };
  material.onBeforeCompile(program as never, undefined as never);
  expect(program.uniforms.c3dBlendRect.value).toEqual([-5, -5, 10, 10]);
  expect(program.uniforms.c3dBlendLayer1.value).toEqual([1, 0.9, expect.any(Number)]);
  expect((program.uniforms.c3dBlendLayer2.value as number[])[1]).toBe(0.8);
  // Each kind is weighed by its own part of the mask, and a kind with relief brings its relief.
  for (const part of ['#define C3D_GROUND_BLEND', 'c3dBlendIs.r + stands', 'c3dBlendIs.g + stands', 'c3dBlendIs.b + stands', 'uniform sampler2D c3dBlendNormal0;', 'uniform sampler2D c3dBlendNormal2;',
    'roughnessFactor = mix(roughnessFactor, c3dBlendLayer0.y, c3dBlendWeight.x);', 'texture2D(c3dBlendNormal2']) expect(program.fragmentShader).toContain(part);
  expect(program.fragmentShader).not.toContain('uniform sampler2D c3dBlendNormal1;');
  expect(program.vertexShader).toContain('c3dBlendAt = transformed;');
  // What is not a blend is not drawn as one: the mesh is its own cover.
  expect(shown({ mask: image(0), rect: [-5, -5, 0, 10], layers }).userData.constructive3dGround).toBeUndefined();
  expect(shown({ mask: image(0), rect: [-5, -5, 10, 10], layers: [] }).userData.constructive3dGround).toBeUndefined();
  adapter.dispose();
});

test('a mesh that says it casts no shadow casts none, and still takes shadow', () => {
  const adapter = new Constructive3DThreeScene();
  const regular = value(evaluateFrame(compiled('add cube'), 0));
  const blade = (castShadow?: unknown) => ({ primitive: 'mesh', positions: [-0.01, 0, 0, 0.01, 0, 0, 0, 0.1, 0], indices: [0, 1, 2], colors: Array.from({ length: 9 }, () => 0.5), ...(castShadow === undefined ? {} : { castShadow }) });
  const shown = (castShadow?: unknown) => {
    adapter.applyFrameSnapshot({ ...regular, objects: regular.objects.map(object => object.path === path ? { ...object, proceduralGeometry: blade(castShadow) as unknown as ContextValue } : object) });
    return adapter.getObject(path).children[0] as InstanceType<typeof Mesh>;
  };
  expect(shown().castShadow).toBe(true);
  const quiet = shown(false);
  expect(quiet.castShadow).toBe(false);
  expect(quiet.receiveShadow).toBe(true);
  // Only `false` says so.
  expect(shown(0).castShadow).toBe(true);
  adapter.dispose();
});

test('lamps that are not lights of the picture still light the ground under them, from a map of the town', () => {
  const { poolLight, poolMap, POOL_REACH } = jest.requireActual('../dist/index.js') as typeof import('../src/index');
  // Under a lamp: its strength over the square of its height. Further out less, and nothing past its reach.
  const lamp = { at: [10, 5, 20] as const, light: [2, 1, 0.5] as const, range: 5 * POOL_REACH };
  expect(poolLight(lamp, 5, 0)).toBeCloseTo(1 / 25, 3);
  expect(poolLight(lamp, 5, 5)).toBeLessThan(poolLight(lamp, 5, 0));
  expect(poolLight(lamp, 5, 5 * POOL_REACH)).toBe(0);
  // A spot gives nothing outside its cone.
  expect(poolLight({ ...lamp, cone: 30, penumbra: 0.5 }, 5, 1)).toBeGreaterThan(0);
  expect(poolLight({ ...lamp, cone: 30, penumbra: 0.5 }, 5, 10)).toBe(0);
  expect(poolMap([])).toBeUndefined();
  // The map covers the lamps and their reach; it is brightest under a lamp, in the lamp's colour, and says how high the lantern is.
  const map = poolMap([lamp, { ...lamp, at: [50, 6, 20] }])!;
  expect(map.low[0]).toBeCloseTo(10 - 32, 6);
  expect(map.size[0]).toBeGreaterThanOrEqual(40 + 64);
  const square = map.size[0] / map.across, at = (x: number, z: number) => { const i = (Math.floor((z - map.low[1]) / square) * map.across + Math.floor((x - map.low[0]) / square)) * 4; return [...map.data.slice(i, i + 4)]; };
  const under = at(10.2, 20.2), aside = at(22, 20), between = at(30, 20);
  expect(under[0]).toBeGreaterThan(aside[0]);
  expect(under[0] / under[1]).toBeCloseTo(2, 5);
  expect(under[3]).toBeCloseTo(5, 1);
  // Both lamps reach the ground between them, and its lanterns are between their heights.
  expect(between[0]).toBeGreaterThan(0);
  expect(between[3]).toBeGreaterThan(5);
  expect(between[3]).toBeLessThan(6);
  // A town too wide for the finest map has fewer, larger squares.
  const wide = poolMap([lamp, { ...lamp, at: [5000, 5, 20] }])!;
  expect(wide.across).toBeLessThanOrEqual(1024);
});

test('a lit window lights what is outside it: the nearest of them, each a patch of light of its own size and colour', () => {
  const { BufferGeometry, Float32BufferAttribute, Mesh, MeshStandardMaterial, Scene, Vector3 } = jest.requireActual('three') as typeof import('three');
  const { litWindows, SPILL_REACH, spillAt, windowGlass, windowHash, windowLight, windowRooms, windowsOf } = jest.requireActual('../dist/index.js') as typeof import('../src/index');
  // The glass's own hash, as the picture works it out: a number from 0 up to 1, the same each time.
  const hashes = Array.from({ length: 200 }, (_, i) => windowHash(i * 3 + 733, 2 + 733, -i + 733));
  expect(hashes.every(h => h >= 0 && h < 1)).toBe(true);
  expect(new Set(hashes.map(h => h.toFixed(4))).size).toBeGreaterThan(190);
  expect(windowHash(5, 7, 9)).toBe(windowHash(5, 7, 9));
  // Rooms: some lit and some dark of an evening, none by day, fewer in the small hours; every window of a room the same.
  const rooms = Array.from({ length: 300 }, (_, i) => [i * 3.4 + 1, 4.5, 0] as [number, number, number]);
  const count = (night: [number, number, number]) => rooms.filter(mid => windowLight(mid, [0, 0, 1], 0.62, night)).length;
  expect(count([1, 1, 0])).toBeGreaterThan(140);
  expect(count([1, 1, 0])).toBeLessThan(230);
  expect(count([0, 1, 0])).toBe(0);
  expect(count([1, 0.1, 0])).toBeLessThan(count([1, 1, 0]) / 3);
  const first = rooms.find(mid => windowLight(mid, [0, 0, 1]))!;
  expect(windowLight([first[0] + 0.6, first[1] + 0.3, first[2]], [0, 0, 1])).toEqual(windowLight(first, [0, 0, 1]));
  // Households: a couple of strides of street at every height. Some are wholly dark on every floor, some have
  // every room lit, and the rest are between.
  const homes = Array.from({ length: 150 }, (_, h) => [0, 1, 2, 3].flatMap(floor => [0, 1].map(room => !!windowLight([(h * 2 + room) * 3.4 + 1, floor * 3 + 1.5, 0], [0, 0, 1], 0.62, [1, 1, 0]))));
  const dark = homes.filter(lit => !lit.some(Boolean)).length, bright = homes.filter(lit => lit.every(Boolean)).length;
  expect(dark).toBeGreaterThan(150 * 0.1);
  expect(dark).toBeLessThan(150 * 0.3);
  expect(bright).toBeGreaterThan(150 * 0.08);
  // And some lit rooms have only a small lamp on.
  const strengths = rooms.map(mid => windowLight(mid, [0, 0, 1], 0.62, [1, 1, 0])).filter(Boolean).map(light => Math.max(...light!));
  expect(strengths.filter(most => most < 0.45 * Math.max(...strengths)).length).toBeGreaterThan(strengths.length * 0.08);
  // What a window gives a place: most straight out in front of it on a surface that faces it, none behind it,
  // none on a surface that faces away, and none past its reach.
  const window = { at: [0, 2, 0] as const, way: [0, 0, 1] as const, area: 1.5, light: [1, 0.5, 0.25] as const };
  const front = spillAt(window, [0, 2, 1], [0, 0, -1]);
  expect(front[0]).toBeCloseTo(1.5 / 2.5 * (1 - 1 / SPILL_REACH ** 2) ** 2, 6);
  expect(front[1] / front[0]).toBeCloseTo(0.5, 6);
  expect(spillAt(window, [0, 0, 2], [0, 1, 0])[0]).toBeGreaterThan(0);
  expect(spillAt(window, [0, 0, 2], [0, 1, 0])[0]).toBeLessThan(front[0]);
  expect(spillAt(window, [0, 2, -1], [0, 0, 1])).toEqual([0, 0, 0]);
  expect(spillAt(window, [0, 2, 1], [0, 0, 1])).toEqual([0, 0, 0]);
  expect(spillAt(window, [0, 2, SPILL_REACH], [0, 0, -1])).toEqual([0, 0, 0]);
  // The lit windows about an eye: found in the glass of a scene, nearest first, each once.
  const pane = (x: number): number[] => [[x, 1, 0], [x + 1, 1, 0], [x + 1, 2.6, 0], [x, 1, 0], [x + 1, 2.6, 0], [x, 2.6, 0]].flat();
  const geometry = new BufferGeometry(), places = Array.from({ length: 40 }, (_, i) => i * 3.4);
  geometry.setAttribute('position', new Float32BufferAttribute(places.flatMap(pane), 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(places.flatMap(() => Array.from({ length: 6 }, () => [0, 0, 1]).flat()), 3));
  windowRooms(geometry);
  expect(windowsOf(geometry)).toHaveLength(40 * 8);
  const material = new MeshStandardMaterial();
  windowGlass(material, { fine: true });
  const scene = new Scene(), glass = new Mesh(geometry, material), twice = new Mesh(geometry, material);
  scene.add(glass, twice);
  scene.updateMatrixWorld(true);
  const found = litWindows(scene, new Vector3(20, 1.8, 10), [1, 1, 0]);
  expect(found.length).toBeGreaterThan(5);
  expect(found.length).toBeLessThan(40);
  expect(found.every((one, i) => i === 0 || one.away >= found[i - 1].away)).toBe(true);
  expect(found[0].area).toBeCloseTo(1.6, 5);
  expect(found[0].way).toEqual([0, 0, 1]);
  expect(found.map(one => +one.at[0].toFixed(3))).toEqual(places.map(x => +(x + 0.5).toFixed(3)).filter(x => windowLight([x, 1.8, 0], [0, 0, 1]) && Math.hypot(x - 20, 10) <= 60).sort((a, b) => Math.abs(a - 20) - Math.abs(b - 20)));
  // And none by day.
  expect(litWindows(scene, new Vector3(20, 1.8, 10), [0, 1, 0])).toHaveLength(0);
});

test('a lit room holds below white: drawn at part of its light, less through curtains, brighter toward its lamp, and no white lamp is blue', () => {
  const { CURTAIN_PASSES, ROOM_DRAWN, WHITE_LAMP, WINDOW_TOWARD, windowGlass } = jest.requireActual('../dist/index.js') as typeof import('../src/index');
  const { MeshPhysicalMaterial } = jest.requireActual('three') as typeof import('three');
  expect([ROOM_DRAWN, CURTAIN_PASSES, WINDOW_TOWARD]).toEqual([0.6, 0.15, 2]);
  // A pale white: no part of it more than another by a tenth, the blue least, and less of it than a bulb gives.
  expect(WHITE_LAMP[2]).toBeLessThan(Math.min(WHITE_LAMP[0], WHITE_LAMP[1]));
  expect(Math.max(...WHITE_LAMP) - Math.min(...WHITE_LAMP)).toBeLessThan(0.1);
  expect(Math.max(...WHITE_LAMP)).toBeLessThan(0.8);
  const drawn = (options: { fine?: boolean; grid?: [number, number] }) => {
    const material = new MeshPhysicalMaterial(), shader = { uniforms: {} as Record<string, unknown>, vertexShader: '#include <common>\n#include <begin_vertex>\n#include <project_vertex>',
      fragmentShader: '#include <common>\n#include <color_fragment>\n#include <emissivemap_fragment>\n#include <lights_fragment_begin>' };
    windowGlass(material, options);
    material.onBeforeCompile(shader as never, undefined as never);
    return shader.fragmentShader;
  };
  const room = drawn({ fine: true }), pane = drawn({}), wall = drawn({ grid: [3.4, 3.2] });
  // The room: its lamps at six tenths, a shop's as they were; curtains pass a sixth, a blind a third, nets most.
  expect(room).toContain('power = mix(power * 0.60, 1.0 + 0.3 * r4, show);');
  expect(room).toContain('* pleat * pleat * head * toward * mix(mix(0.34, 0.15, hangs), 0.8, sheer);');
  // Cloth and a room too far off to make out are brighter toward the lamp: between a half and twice the middle.
  expect(room).toMatch(/toward = clamp\(\(lampAt\.z \* inversesqrt\(paneSpan\)[^;]*, 0\.500, 2\.000\);/);
  expect(room).toContain('inside = mix(mean + wall * lit * lamp * power * 0.4 * (toward - 1.0), inside, seen);');
  // The plain pane that stands for such a window is drawn at the same part of its light, and falls off the same way.
  expect(pane).toContain('* (0.55 + 0.45 * h4) * 0.96 * toward, c3dWinShowLamp(key) * 0.8 * (1.6 + 0.35 * rise), show);');
  expect(pane).toMatch(/float toward = clamp\([^;]*, 0\.500, 2\.000\);/);
  // No lamp behind a window is the old blue-white, in a room, a shop or a pane; a far wall of windows is as it was.
  for (const one of [room, pane]) {
    expect(one).toContain('vec3(0.75, 0.77, 0.71)');
    expect(one).not.toMatch(/vec3\(0\.82, 0\.9, 1\.0\)|vec3\(0\.85, 0\.92, 1\.0\)/);
  }
  expect(wall).toContain('vec3 glow = c3dWinLamp(h3) * c3dWinWall(h4) * (0.55 + 0.45 * h4) * 1.6;');
});

test('a show window is lit for the street: most of an evening, half of those all night, the same near and far', () => {
  const { SHOW_HIGH, SHOW_LIT, SHOW_WIDE, windowLight } = jest.requireActual('../dist/index.js') as typeof import('../src/index');
  const shops = Array.from({ length: 400 }, (_, i) => [i * 6.1 + 1, 1.6, (i % 7) * 30] as [number, number, number]);
  const show: [number, number] = [SHOW_WIDE + 0.5, SHOW_HIGH + 0.4], house: [number, number] = [0.45, 0.8];
  const lit = (night: [number, number, number], half: [number, number], room = true) => shops.filter(mid => windowLight(mid, [0, 0, 1], 0.62, night, room, half));
  const evening = lit([1, 1, 0], show).length / shops.length, late = lit([1, 0, 0], show).length / shops.length;
  expect(Math.abs(evening - SHOW_LIT)).toBeLessThan(0.08);
  expect(Math.abs(late - SHOW_LIT / 2)).toBeLessThan(0.08);
  expect(lit([0, 1, 0], show).length).toBe(0);
  // More of them than of the windows of houses, and stronger.
  expect(evening).toBeGreaterThan(lit([1, 1, 0], house).length / shops.length * 1.3);
  const strength = (half: [number, number]) => { const found = lit([1, 1, 0], half).map(mid => Math.max(...windowLight(mid, [0, 0, 1], 0.62, [1, 1, 0], true, half)!)); return found.reduce((sum, one) => sum + one, 0) / found.length; };
  expect(strength(show)).toBeGreaterThan(strength(house) * 1.2);
  // The same windows are lit whether the glass has a room behind it or is a flat pane further off.
  expect(lit([1, 1, 0], show, false)).toEqual(lit([1, 1, 0], show, true));
  // A window that is wide but a slit, or tall but narrow, is not one.
  expect(lit([1, 1, 0], [SHOW_WIDE + 0.5, 0.2])).toEqual(lit([1, 1, 0], house));
});

test('a window comes into the light of the street from nothing, whether the list is full or not', () => {
  const { SPILL_FAR, SPILL_MOST, spillShares } = jest.requireActual('../dist/index.js') as typeof import('../src/index.js');
  // A few windows: near ones give all their light, and one at the limit of the search gives none.
  expect(spillShares([5, 30, SPILL_FAR * 0.75])).toEqual([1, 1, 1]);
  expect(spillShares([5, SPILL_FAR])[1]).toBe(0);
  expect(spillShares([5, SPILL_FAR - 0.1])[1]).toBeLessThan(0.01);
  // More than are counted: the last counted is next to nothing, and no step as the eye moves a hand's breadth.
  const many = Array.from({ length: SPILL_MOST + 8 }, (_, i) => 4 + i), shares = spillShares(many);
  expect(shares).toHaveLength(SPILL_MOST);
  expect(shares[SPILL_MOST - 1]).toBeLessThan(0.15);
  const moved = spillShares(many.map(one => one + 0.1));
  expect(Math.max(...shares.map((one, i) => Math.abs(one - moved[i])))).toBeLessThan(0.02);
});

test('glass that says a shop is behind it is lit and furnished as that trade is, and a name lit from within shines after dark', () => {
  const { GLASS_ROOMS, LIT_FINISH, LIT_PANEL, LIT_SHINES, surfaceDetail, windowGlass } = jest.requireActual('../dist/index.js') as typeof import('../src/index');
  const { MeshPhysicalMaterial } = jest.requireActual('three') as typeof import('three');
  const written = (patch: (material: InstanceType<typeof MeshPhysicalMaterial>) => void) => {
    const material = new MeshPhysicalMaterial(), shader = { uniforms: {} as Record<string, unknown>, vertexShader: '#include <common>\n#include <begin_vertex>\n#include <project_vertex>',
      fragmentShader: '#include <common>\n#include <color_fragment>\n#include <emissivemap_fragment>\n#include <lights_fragment_begin>' };
    patch(material);
    material.onBeforeCompile(shader as never, undefined as never);
    return shader;
  };
  // The trade comes down each corner of the glass as the mesh's finish, from the buildings' number up.
  expect(GLASS_ROOMS).toBe(20);
  for (const options of [{ fine: true }, {}]) {
    const glass = written(material => windowGlass(material, options));
    expect(glass.vertexShader).toContain('c3dWinTrade = c3dFinish;');
    expect(glass.fragmentShader).toContain('float trade = c3dWinTradeOf();');
    expect(glass.fragmentShader).toContain('lit = c3dWinTradeOpen(trade);');
  }
  // Only a room that is drawn has anything in it.
  expect(written(material => windowGlass(material, { fine: true })).fragmentShader).toContain('c3dWinShelves(vec2(run, rise), 1.0, wall)');
  // A panel of light is dimmer than letters of it, and neither shines by day.
  expect(LIT_PANEL).toBeLessThan(LIT_SHINES);
  const wall = written(material => surfaceDetail(material, {})).fragmentShader;
  expect(wall).toContain(`abs(c3dDetailFinish - ${LIT_FINISH.toFixed(1)})`);
  expect(wall).toContain('smoothstep(0.15, 0.5, c3dDetailDark.x)');
});
