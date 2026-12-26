import type { ColorGrade, DisplayLook, FrameSnapshot, GlareSettings } from '@constructive-3d/core';
import { beginLazyPicture, type CloudCut, configureLazyGeometry, Constructive3DPresentation, Constructive3DThreeScene, createBloomPlugin, createExposurePlugin, createFilmLookPlugin, createGradePlugin, createLightShaftsPlugin, drawCloudCut, eyeLit, filmLight, fitCameraLens, glassStreetDrawn, lazyGeometryStats, lazyLevelChanges, settleLazyGeometry } from '@constructive-3d/threejs';
import { Color, DefaultLoadingManager, type Object3D, WebGLRenderer } from 'three';

import { countGpu } from '../src/gpu-count.js';
import { joinPieces, unpackImages } from '../src/pack-images.js';
import type { RenderData } from '../src/render-data.js';
import { cardDraws } from './card.js';
import { capturePhoto } from './photo.js';

/** What is said when the graphics card has dropped the page's context: every picture from then on is black. */
const stopped = (index: number): Error => new Error(`the graphics card stopped drawing at picture ${index + 1} (the WebGL context was lost): the picture asks more of it than it will do at this size. Draw smaller, or without --gpu.`);

/** Waits until the graphics card has drawn the picture, by reading one pixel of it back. */
export function drawnOut(renderer: { getContext(): WebGLRenderingContext | WebGL2RenderingContext; setRenderTarget(target: null): void }): void {
  const gl = renderer.getContext();
  renderer.setRenderTarget(null);
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
}

async function capture(canvas: HTMLCanvasElement, index: number, report?: Record<string, number>): Promise<void> {
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(
    value => value ? resolve(value) : reject(new Error('Could not encode PNG')), 'image/png',
  ));
  // (Reading the picture is what waits for the graphics card to finish it: a card that gives up does so here, and
  // what was read is black. It is said, and the picture is not kept. The card is asked to prove that it draws:
  // the browser does not say at once that it has stopped.)
  const gl = canvas.getContext('webgl2');
  if (gl && !cardDraws(gl)) throw stopped(index);
  const response = await fetch('./capture/' + index, { method: 'POST', body: blob, ...(report && { headers: { 'x-constructive3d-report': JSON.stringify(report) } }) });
  if (!response.ok) throw new Error('Could not save capture ' + (index + 1));
}

/** How a scene asks for its finished picture. */
export interface Picture {
  readonly look?: DisplayLook;
  readonly exposure?: number;
  readonly grade?: ColorGrade;
  readonly glare?: GlareSettings;
}

/** The glow of light brighter than the picture can hold, for scenes under a computed sky. */
export const skyBloom = { threshold: 1.6, knee: 0.6, intensity: 0.3, radius: 0.7 };

/**
 * What is done to the finished picture of a scene. Under a sky that is worked out the light is real, so what is
 * brighter than the picture can hold glows: the sun, its path on water, a lit lamp. A scene that sets its own glare
 * (`view glare`) is given that in its place. A scene that asks for the film look (`view look film`) is metered and
 * graded, more warmly the lower its sun is; one that fixes its exposure (`view exposure`) is given that many stops
 * and not metered; and any other look, with what `view grade` sets over it, is graded after that.
 */
export function finishing(nishita: boolean, picture: Picture, exposed?: (exposure: number) => void) {
  const { look, exposure: stops, grade, glare } = picture;
  const bloom = glare ? glare.amount > 0 ? { ...skyBloom, threshold: glare.threshold, intensity: glare.amount } : undefined : nishita ? skyBloom : undefined;
  return [...(nishita ? [createLightShaftsPlugin()] : []), ...(bloom ? [createBloomPlugin(bloom)] : []),
    ...(look === 'film' ? [createFilmLookPlugin({ ...filmLight(), ...(exposed && { exposed }), ...(stops !== undefined && { exposure: () => 2 ** stops }) })]
      : stops !== undefined ? [createExposurePlugin(2 ** stops)] : []),
    ...(grade ? [createGradePlugin(grade)] : [])];
}

export async function capturePngs(): Promise<void> {
  try {
    const { count, start = 0, camera: path, background, size: [width, height] = [960, 540], photo, beam, cloudCut, report, showLevels, showChanges, showOnly, geometryBudget, ...quality }: RenderData =
      await (await fetch('./render.json')).json();
    const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    // (For a report, what the page holds on the graphics card is counted from here on.)
    const gpu = report ? countGpu(renderer.getContext()) : undefined;
    renderer.setSize(width, height);
    const adapter = new Constructive3DThreeScene();
    // Geometry that is made when it is wanted is made by the command line, which has the scene: asked for by its
    // key, a few at a time, since each is a mesh of some size.
    let asking = 0;
    const queue: (() => void)[] = [];
    configureLazyGeometry({
      ...(showLevels && { showLevels: true }),
      ...(showChanges && { showChanges: true }),
      ...(showOnly && { showOnly }),
      ...(geometryBudget !== undefined && { budget: geometryBudget }),
      resolve: async key => {
        if (asking >= 3) await new Promise<void>(next => queue.push(next));
        asking++;
        try {
          const made = await fetch('./geometry/' + encodeURIComponent(key));
          if (!made.ok) throw new Error('Could not load a geometry of the frame');
          return unpackImages(await made.json() as unknown);
        } finally {
          asking--;
          queue.shift()?.();
        }
      },
    });
    // An object that has not changed since the frame before is not sent again: the page keeps the one it has.
    let last: readonly unknown[] = [];
    const load = async (index: number): Promise<FrameSnapshot> => {
      const source = await fetch('./frames/' + index + '.json');
      if (!source.ok) throw new Error('Could not load frame ' + (index + 1));
      // A large frame comes as a head and its objects one at a time.
      const whole = await joinPieces(unpackImages(await source.json() as FrameSnapshot), async piece => {
        const part = await fetch('./frames/' + index + '/pieces/' + piece + '.json');
        if (!part.ok) throw new Error('Could not load frame ' + (index + 1));
        return unpackImages(await part.json());
      }, piece => last[piece]);
      last = whole.objects;
      return whole;
    };
    // Under a sky that is worked out the light is real, so what is brighter than the picture can hold glows: the
    // sun, its path on water, a lit lamp.
    const first = count > start ? await load(start) : undefined;
    // (For a report, the exposure the film look gives each picture is asked for.)
    let exposure: number | undefined;
    const glow = finishing(first?.world?.environment?.kind === 'nishita',
      { look: first?.displayLook, exposure: first?.displayExposure, grade: first?.displayGrade, glare: first?.displayGlare }, report ? value => { exposure = value; } : undefined);
    const presentation = new Constructive3DPresentation(adapter, renderer, { ...quality, plugins: glow });
    if (background) adapter.scene.background = new Color(...background);
    DefaultLoadingManager.setURLModifier(asset => /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(asset) ? asset : './assets/' + asset);
    try {
      for (let index = start; index < count; index++) {
        const frame = index === start && first ? first : await load(index);
        let loading: Promise<void> | undefined;
        DefaultLoadingManager.onStart = () => {
          loading = new Promise((resolve, reject) => {
            DefaultLoadingManager.onLoad = resolve;
            DefaultLoadingManager.onError = url => reject(new Error('Failed to load texture ' + url));
          });
        };
        adapter.applyFrameSnapshot(frame);
        await Promise.all([loading, adapter.world.whenEnvironmentReady(), adapter.whenProjectorMediaReady()]);
        const camera = adapter.getCamera(path);
        if (!camera) throw new Error('No render camera found: ' + path);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        fitCameraLens(camera);
        // Everything this picture draws in full is made before it is drawn.
        beginLazyPicture();
        await settleLazyGeometry(adapter.scene, camera);
        if (photo) {
          if (adapter.toneMapping !== undefined) renderer.toneMapping = adapter.toneMapping;
          await capturePhoto(renderer, adapter.scene, camera, photo, capture, beam);
          break;
        }
        // For a report, every pass of the picture is counted, not the last.
        if (report) { renderer.info.autoReset = false; renderer.info.reset(); }
        const mirrorsBefore = glassStreetDrawn.count;
        exposure = undefined;
        presentation.render(camera, frame.ambientOcclusion);
        // (The picture is drawn first: it is what puts each layer where the frame has it.)
        if (cloudCut) drawCloudCut(renderer, adapter.scene, camera, cloudCut as unknown as CloudCut);
        // A graphics card asked for more than it will do drops the page's context, and every picture after is
        // black and says nothing: it is said here, and the render stops.
        // (The card is waited for first, or it has not given up yet. Asking it to finish does not wait in a
        // browser; reading a pixel of the picture back does.)
        drawnOut(renderer);
        if (!cardDraws(renderer.getContext() as WebGL2RenderingContext)) throw stopped(index);
        const fault = renderer.getContext().getError();
        if (fault === 0x0505) throw new Error(`the graphics card ran out of memory at picture ${index + 1}. Draw smaller, or with a smaller --shadow-map-size.`);
        // (For a report the page is started so that it can be told to collect what it no longer holds: the heap
        // that is measured is then what is kept, and not what happens not to have been swept yet.)
        if (report) (globalThis as unknown as { gc?: () => void }).gc?.();
        const heap = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize;
        // Where the triangles are: what each object of the scene shows in one pass, the heaviest first.
        const heavy = new Map<string, number>(), drawn = new Map<string, number>();
        const count = (object: Object3D, owner: string): void => {
          if (!object.visible) return;
          const name = object.name.startsWith('/') ? object.name : owner, mesh = object as unknown as { isMesh?: boolean; count?: number; geometry?: { index: { count: number } | null; attributes: { position?: { count: number } } } };
          if (mesh.isMesh && mesh.geometry) drawn.set(name, (drawn.get(name) ?? 0) + 1);
          if (mesh.isMesh && mesh.geometry) heavy.set(name, (heavy.get(name) ?? 0) + (mesh.geometry.index?.count ?? mesh.geometry.attributes.position?.count ?? 0) / 3 * (mesh.count ?? 1));
          for (const child of object.children) count(child, name);
        };
        if (report) count(adapter.scene, '');
        // And what changed its level since the picture before: how many squares of each object, from which level to which.
        const changed = new Map<string, number>();
        const changes = report ? lazyLevelChanges() : [];
        for (const change of changes) { const name = `changed ${change.object} ${change.from}>${change.to}`; changed.set(name, (changed.get(name) ?? 0) + 1); }
        // And each of the nearest of them by itself: which square of which object (its middle on the ground), how far
        // off, and how many pixels across it is in the picture.
        const across = (change: { radius: number; distance: number }): number => Math.round(change.radius * 2 / Math.max(change.distance, 1e-3) * height / 2 / Math.tan(((camera as { fov?: number }).fov ?? 50) * Math.PI / 360));
        const nearest = [...changes].sort((a, b) => a.distance - b.distance).slice(0, 24).map(change => [`change ${change.object} ${Math.round(change.at[0])},${Math.round(change.at[2])} ${change.from}>${change.to} ${across(change)}px`, Math.round(change.distance * 10) / 10] as const);
        await capture(renderer.domElement, index, report ? {
          ...Object.fromEntries([...heavy].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([name, triangles]) => ['shown ' + name, Math.round(triangles)])),
          ...Object.fromEntries([...drawn].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([name, meshes]) => ['meshes ' + name, meshes])),
          ...Object.fromEntries([...changed].slice(0, 40)),
          ...Object.fromEntries(nearest),
          calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures,
          lazyBytes: lazyGeometryStats.bytes, lazyHeld: lazyGeometryStats.held, lazyMade: lazyGeometryStats.made, lazyReleased: lazyGeometryStats.released, mirrors: glassStreetDrawn.count - mirrorsBefore,
          ...(heap !== undefined && { pageHeap: heap }),
          // (How the picture was exposed, and how far its eye is used to lamp light: what a film is checked for a jump by.)
          ...(exposure !== undefined && { exposure: Math.round(exposure * 1e4) / 1e4 }),
          eye: Math.round(eyeLit.value * 1e4) / 1e4,
          ...(gpu && { gpuBuffers: gpu.buffers, gpuTextures: gpu.textures, gpuFramebuffers: gpu.framebuffers, gpuRenderbuffers: gpu.renderbuffers, gpuPrograms: gpu.programs,
            gpuBufferBytes: gpu.bufferBytes, gpuTextureBytes: gpu.textureBytes, gpuRenderbufferBytes: gpu.renderbufferBytes }),
          // (The textures held, alike ones together: `textures <sort> x<how many>` with their bytes, the heaviest sixteen.)
          ...(gpu && Object.fromEntries(gpu.textureSorts().slice(0, 16).map(one => [`textures ${one.sort} x${one.count}`, one.bytes]))),
        } : undefined);
      }
    } finally {
      presentation.dispose();
      adapter.dispose();
      renderer.dispose();
    }
  } catch (error) {
    await fetch('./error', { method: 'POST', body: String(error) });
  }
}
