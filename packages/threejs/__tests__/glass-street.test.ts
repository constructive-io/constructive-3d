import { Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Scene, WebGLCoordinateSystem, type WebGLRenderer } from 'three';

import { glassStreetDrawn, glassStreetUniforms, windowGlass } from '../dist/index.js';

/** A renderer that only counts: every `render` is a pass. */
function counting(): WebGLRenderer {
  const info = { render: { frame: 0 } };
  return {
    info, coordinateSystem: WebGLCoordinateSystem, xr: { enabled: false }, shadowMap: { autoUpdate: true },
    getRenderTarget: () => null, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0, setRenderTarget: () => undefined,
    getClearColor: () => undefined, getClearAlpha: () => 1, setClearColor: () => undefined,
    render: () => { info.render.frame++; },
  } as unknown as WebGLRenderer;
}

test('glass draws the street once for a pass, however long the pass takes', () => {
  const material = new MeshStandardMaterial(), remove = windowGlass(material, { fine: true });
  const scene = new Scene(), camera = new PerspectiveCamera(), pane = new Mesh(new PlaneGeometry(), material), renderer = counting();
  const clock = jest.spyOn(performance, 'now');
  const draw = (): void => material.onBeforeRender(renderer, scene, camera, pane.geometry, pane, null as never);
  try {
    const before = glassStreetDrawn.count;
    clock.mockReturnValue(1000);
    renderer.info.render.frame++;
    draw();
    expect(glassStreetDrawn.count - before).toBe(1);
    // Later panes of the same pass, seconds on: the same picture.
    clock.mockReturnValue(9000);
    draw();
    draw();
    expect(glassStreetDrawn.count - before).toBe(1);
    // The next pass, long after: drawn again, and once.
    renderer.info.render.frame++;
    draw();
    clock.mockReturnValue(20000);
    draw();
    expect(glassStreetDrawn.count - before).toBe(2);
    // An eye that has moved sees another street.
    camera.position.set(3, 0, 0);
    camera.updateMatrixWorld(true);
    draw();
    expect(glassStreetDrawn.count - before).toBe(3);
  } finally {
    clock.mockRestore();
    remove();
  }
});

test('while the street is drawn for the glass, no glass holds the picture it is drawn into', () => {
  const material = new MeshStandardMaterial(), remove = windowGlass(material, { fine: true });
  const scene = new Scene(), camera = new PerspectiveCamera(), pane = new Mesh(new PlaneGeometry(), material), renderer = counting();
  // What the glass holds at each pass of a drawing of the street: a machine refuses a draw whose shader holds the picture drawn into.
  const held: unknown[] = [];
  renderer.render = () => { renderer.info.render.frame++; held.push(glassStreetUniforms.c3dStreet.value); };
  const draw = (): void => material.onBeforeRender(renderer, scene, camera, pane.geometry, pane, null as never);
  try {
    renderer.info.render.frame++;
    draw();
    expect(glassStreetUniforms.c3dStreet.value).toBeTruthy();
    // Drawn again from another place, with a picture already in hand: the six faces are drawn with none held.
    held.length = 0;
    camera.position.set(5, 0, 0);
    camera.updateMatrixWorld(true);
    renderer.info.render.frame++;
    draw();
    expect(held).toHaveLength(6);
    expect(held.every(value => value === null)).toBe(true);
    expect(glassStreetUniforms.c3dStreet.value).toBeTruthy();
    expect(glassStreetUniforms.c3dStreetOn.value).toBe(1);
  } finally {
    remove();
  }
});

test('the street drawn for the glass has things in it and no sky: not the sky itself, nor a layer of cloud with depth', () => {
  const material = new MeshStandardMaterial(), remove = windowGlass(material, { fine: true });
  const scene = new Scene(), camera = new PerspectiveCamera(), pane = new Mesh(new PlaneGeometry(), material), renderer = counting();
  const house = new Mesh(), sky = new Mesh(), deep = new Mesh(), sheet = new Mesh(), hiddenBefore = new Mesh();
  sky.renderOrder = -1e9;
  // A layer that is walked through, and a flat sheet of cloud, which is one surface and stays.
  deep.userData.constructive3dLayer = { base: 170, top: 470, deep: true };
  sheet.userData.constructive3dLayer = { base: 3000, top: 3000, deep: false };
  hiddenBefore.visible = false;
  scene.add(house, sky, deep, sheet, hiddenBefore);
  const seen: boolean[][] = [];
  renderer.render = () => { renderer.info.render.frame++; seen.push([house.visible, sky.visible, deep.visible, sheet.visible, hiddenBefore.visible]); };
  try {
    renderer.info.render.frame++;
    material.onBeforeRender(renderer, scene, camera, pane.geometry, pane, null as never);
    // Six faces, each with the house and the sheet and without the sky or the deep layer.
    expect(seen).toHaveLength(6);
    for (const face of seen) expect(face).toEqual([true, false, false, true, false]);
    // And after it they are shown again as they were: what was hidden before stays hidden.
    expect([house.visible, sky.visible, deep.visible, sheet.visible, hiddenBefore.visible]).toEqual([true, true, true, true, false]);
  } finally {
    remove();
  }
});
