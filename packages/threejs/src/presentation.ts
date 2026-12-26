import type { FrameSnapshot } from '@constructive-3d/core';
import {
  type Camera, DepthTexture, FloatType, HalfFloatType, Mesh, OrthographicCamera, PCFShadowMap, PlaneGeometry,
  Scene, ShaderMaterial, type Texture, type TextureDataType, type ToneMapping, UnsignedByteType, type Vector2,
  Vector4, WebGLRenderer, WebGLRenderTarget,
} from 'three';

import {
  type AmbientOcclusionOptions,   type Constructive3DRenderPlugin,
  createGtaoPlugin, type GtaoPlugin, mergePluginOverrides, pluginsNeedPipeline,
  pluginsSampleCount, type RenderPassContext, type RenderPassStage, type RenderPluginOverrides,
  type RenderPluginPass, type RenderSceneContext, resolveAmbientOcclusion, type SceneAmbientOcclusion,
} from './plugins.js';
import { fitCameraLens, LensPlugins } from './lens-effects.js';
import type { Constructive3DThreeScene } from './scene.js';

export type { AmbientOcclusionOptions, SceneAmbientOcclusion } from './plugins.js';

export type FrameRenderer = Pick<WebGLRenderer, 'render'> & Partial<Pick<WebGLRenderer, 'getSize' | 'toneMapping'>>;

export interface PresentationOptions {
  readonly ambientOcclusion?: AmbientOcclusionOptions;
  readonly shadows?: boolean;
  readonly shadowMapSize?: number;
  /**
   * How far from the eye the sun's shadows are drawn, in scene units, in a scene wider than that. Left out, as far
   * as keeps a texel of the shadow map to six hundredths of a unit; 0 for one map over the whole scene.
   */
  readonly shadowReach?: number;
  readonly plugins?: readonly Constructive3DRenderPlugin[];
}

export interface FrameRendererOptions {
  readonly plugins?: readonly Constructive3DRenderPlugin[];
}

export interface ComposedFrameRenderer extends FrameRenderer {
  readonly renderer: WebGLRenderer;
  readonly plugins: readonly Constructive3DRenderPlugin[];
  getSize(target: Vector2): Vector2;
  toneMapping: ToneMapping;
  addPlugin(plugin: Constructive3DRenderPlugin): () => void;
  dispose(): void;
}

const COMPOSED_FRAME_RENDERER = Symbol('constructive-3d.composedFrameRenderer');

interface InternalComposedFrameRenderer extends ComposedFrameRenderer {
  readonly [COMPOSED_FRAME_RENDERER]: true;
  readonly currentWidth: number;
  readonly currentHeight: number;
  renderScene(
    scene: Scene,
    camera: Camera,
    snapshot?: FrameSnapshot,
    extraPlugins?: readonly Constructive3DRenderPlugin[],
    beforeAll?: (context: RenderSceneContext) => void,
  ): void;
  onPluginsChange(listener: () => void): () => void;
}

function isComposedFrameRenderer(renderer: FrameRenderer): renderer is InternalComposedFrameRenderer {
  return COMPOSED_FRAME_RENDERER in renderer;
}

const blitVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const blitFragment = /* glsl */ `
uniform sampler2D tDiffuse;
uniform bool applyToneMapping;
varying vec2 vUv;
void main() {
  gl_FragColor = texture2D(tDiffuse, vUv);
  if (applyToneMapping) {
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
}`;

class RenderPipeline {
  private readonly viewport = new Vector4();
  private width = 0;
  private height = 0;
  private sceneTarget?: WebGLRenderTarget;
  private hdrA?: WebGLRenderTarget;
  private hdrB?: WebGLRenderTarget;
  private targetSamples = -1;
  private targetType: TextureDataType = HalfFloatType;
  private blitScene?: Scene;
  private blitCamera?: OrthographicCamera;
  private blitMaterial?: ShaderMaterial;
  private blitGeometry?: PlaneGeometry;

  get currentWidth(): number { return this.width; }
  get currentHeight(): number { return this.height; }

  render(
    renderer: WebGLRenderer,
    scene: Scene,
    camera: Camera,
    plugins: readonly Constructive3DRenderPlugin[],
    snapshot?: FrameSnapshot,
    beforeAll?: (context: RenderSceneContext) => void,
  ): void {
    const viewport = renderer.getCurrentViewport(this.viewport);
    const width = Math.max(1, Math.round(viewport.z));
    const height = Math.max(1, Math.round(viewport.w));
    if (width !== this.width || height !== this.height) {
      this.width = width;
      this.height = height;
      this.disposeTargets();
      for (const plugin of plugins) plugin.resize?.(width, height);
    }

    const reversedDepth = Boolean(renderer.capabilities?.reversedDepthBuffer);
    const sceneContext: RenderSceneContext = {
      renderer, scene, camera, world: snapshot?.world, snapshot, width, height, reversedDepth,
    };

    beforeAll?.(sceneContext);

    let ranBefore = 0;
    try {
      for (const plugin of plugins) {
        plugin.beforeScene?.(sceneContext);
        ranBefore++;
      }

      if (!pluginsNeedPipeline(plugins)) {
        this.disposeTargets();
        renderer.render(scene, camera);
        return;
      }

      const samples = pluginsSampleCount(plugins);
      const { sceneTarget, hdrA, hdrB } = this.ensureTargets(renderer, width, height, samples);
      const outputTarget = renderer.getRenderTarget();
      const cubeFace = renderer.getActiveCubeFace();
      const mipLevel = renderer.getActiveMipmapLevel();
      const overrides = mergePluginOverrides(plugins);
      try {
        renderer.setRenderTarget(sceneTarget);
        renderer.render(scene, camera);

        let hdrIn: WebGLRenderTarget = sceneTarget;
        let hdrOut: WebGLRenderTarget = hdrA;
        const color: Texture = sceneTarget.texture;
        const depth = sceneTarget.depthTexture!;
        const makeContext = (): RenderPassContext => ({
          ...sceneContext, color, depth, sceneTarget, hdrIn, hdrOut, outputTarget,
        });

        for (const pass of this.passesFor(plugins, 'pre-composite')) {
          pass.render(makeContext());
        }
        for (const pass of this.passesFor(plugins, 'hdr')) {
          pass.render(makeContext());
          if (pass.writesHdr) {
            const previous = hdrIn;
            hdrIn = hdrOut;
            hdrOut = previous === sceneTarget ? hdrB : previous;
          }
        }
        const toneMapPasses = this.passesFor(plugins, 'tone-map');
        if (toneMapPasses.length > 0) {
          for (const pass of toneMapPasses) pass.render(makeContext());
        } else {
          this.blitToOutput(renderer, hdrIn.texture, outputTarget, !overrides.toneMapping);
        }
      } finally {
        renderer.setRenderTarget(outputTarget, cubeFace, mipLevel);
      }
    } finally {
      for (let i = ranBefore - 1; i >= 0; i--) {
        plugins[i].afterScene?.(sceneContext);
      }
    }
  }

  dispose(): void {
    this.disposeTargets();
    this.disposeBlit();
  }

  private passesFor(plugins: readonly Constructive3DRenderPlugin[], stage: RenderPassStage): RenderPluginPass[] {
    const result: RenderPluginPass[] = [];
    for (const plugin of plugins) {
      if (!plugin.passes) continue;
      for (const pass of plugin.passes) {
        if (pass.stage === stage) result.push(pass);
      }
    }
    return result;
  }

  private supportsHalfFloatRender(renderer: WebGLRenderer): boolean {
    const extensions = renderer.extensions as { has?: (name: string) => boolean } | undefined;
    if (!extensions?.has) return true;
    return Boolean(extensions.has('EXT_color_buffer_half_float') || extensions.has('EXT_color_buffer_float'));
  }

  private ensureTargets(renderer: WebGLRenderer, width: number, height: number, samples: number): {
    sceneTarget: WebGLRenderTarget; hdrA: WebGLRenderTarget; hdrB: WebGLRenderTarget;
  } {
    const type = this.supportsHalfFloatRender(renderer) ? HalfFloatType : UnsignedByteType;
    if (this.sceneTarget && this.hdrA && this.hdrB &&
        this.sceneTarget.width === width && this.sceneTarget.height === height &&
        this.targetSamples === samples && this.targetType === type) {
      return { sceneTarget: this.sceneTarget, hdrA: this.hdrA, hdrB: this.hdrB };
    }
    this.disposeTargets();
    const depth = new DepthTexture(width, height);
    depth.type = FloatType;
    this.sceneTarget = new WebGLRenderTarget(width, height, { type, samples, depthTexture: depth });
    this.hdrA = new WebGLRenderTarget(width, height, { type, depthBuffer: false });
    this.hdrB = new WebGLRenderTarget(width, height, { type, depthBuffer: false });
    this.targetSamples = samples;
    this.targetType = type;
    return { sceneTarget: this.sceneTarget, hdrA: this.hdrA, hdrB: this.hdrB };
  }

  private disposeTargets(): void {
    this.sceneTarget?.depthTexture?.dispose();
    this.sceneTarget?.dispose();
    this.hdrA?.dispose();
    this.hdrB?.dispose();
    this.sceneTarget = undefined;
    this.hdrA = undefined;
    this.hdrB = undefined;
    this.targetSamples = -1;
  }

  private blitToOutput(renderer: WebGLRenderer, texture: Texture, outputTarget: WebGLRenderTarget | null,
    applyToneMapping: boolean): void {
    if (!this.blitScene || !this.blitCamera || !this.blitMaterial) {
      this.blitGeometry = new PlaneGeometry(2, 2);
      this.blitMaterial = new ShaderMaterial({
        vertexShader: blitVertex,
        fragmentShader: blitFragment,
        depthTest: false,
        depthWrite: false,
        uniforms: {
          tDiffuse: { value: null },
          applyToneMapping: { value: applyToneMapping },
        },
      });
      this.blitScene = new Scene();
      this.blitScene.add(new Mesh(this.blitGeometry, this.blitMaterial));
      this.blitCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    }
    this.blitMaterial.uniforms.tDiffuse.value = texture;
    this.blitMaterial.uniforms.applyToneMapping.value = applyToneMapping;
    renderer.setRenderTarget(outputTarget);
    renderer.render(this.blitScene, this.blitCamera);
  }

  private disposeBlit(): void {
    this.blitGeometry?.dispose();
    this.blitMaterial?.dispose();
    this.blitGeometry = undefined;
    this.blitMaterial = undefined;
    this.blitScene = undefined;
    this.blitCamera = undefined;
  }
}

/**
 * Wraps a `WebGLRenderer` and an ordered list of `Constructive3DRenderPlugin`s into a reusable `FrameRenderer`.
 * Works both standalone (`frameRenderer.render(scene, camera)`) and when passed to `Constructive3DPlayer` or
 * `Constructive3DPresentation` via `{ renderer }`, where its plugins' `overrides` and `onMaterial` hooks
 * integrate automatically with `Constructive3DThreeScene`.
 */
export function createFrameRenderer(
  renderer: WebGLRenderer,
  options: FrameRendererOptions = {},
): ComposedFrameRenderer {
  const plugins = [...(options.plugins ?? [])];
  pluginsSampleCount(plugins);
  const pipeline = new RenderPipeline();
  const listeners = new Set<() => void>();
  const notify = () => { for (const listener of listeners) listener(); };

  const composed: InternalComposedFrameRenderer = {
    [COMPOSED_FRAME_RENDERER]: true,
    renderer,
    get currentWidth(): number {
      return pipeline.currentWidth;
    },
    get currentHeight(): number {
      return pipeline.currentHeight;
    },
    get plugins(): readonly Constructive3DRenderPlugin[] {
      return plugins;
    },
    get toneMapping(): ToneMapping {
      return renderer.toneMapping;
    },
    set toneMapping(value: ToneMapping) {
      renderer.toneMapping = value;
    },
    getSize(target: Vector2): Vector2 {
      return renderer.getSize(target);
    },
    render(scene: Scene, camera: Camera): void {
      pipeline.render(renderer, scene, camera, plugins);
    },
    renderScene(
      scene: Scene,
      camera: Camera,
      snapshot?: FrameSnapshot,
      extraPlugins?: readonly Constructive3DRenderPlugin[],
      beforeAll?: (context: RenderSceneContext) => void,
    ): void {
      const combined = extraPlugins && extraPlugins.length > 0 ? [...plugins, ...extraPlugins] : plugins;
      pipeline.render(renderer, scene, camera, combined, snapshot, beforeAll);
    },
    addPlugin(plugin: Constructive3DRenderPlugin): () => void {
      pluginsSampleCount([...plugins, plugin]);
      plugins.push(plugin);
      if (pipeline.currentWidth > 0 && pipeline.currentHeight > 0) {
        plugin.resize?.(pipeline.currentWidth, pipeline.currentHeight);
      }
      notify();
      return () => {
        const index = plugins.indexOf(plugin);
        if (index !== -1) {
          plugins.splice(index, 1);
          notify();
        }
      };
    },
    onPluginsChange(listener: () => void): () => void {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    dispose(): void {
      for (let i = plugins.length - 1; i >= 0; i--) plugins[i].dispose?.();
      plugins.length = 0;
      listeners.clear();
      pipeline.dispose();
    },
  };
  return composed;
}

function withLens(host: readonly Constructive3DRenderPlugin[], lens: readonly Constructive3DRenderPlugin[]): Constructive3DRenderPlugin[] {
  const plugins = host.filter(plugin => !lens.some(own => own.name === plugin.name));
  const grading = plugins.findIndex(plugin => plugin.name === 'constructive-3d-film-look' || plugin.name === 'constructive-3d-exposure');
  plugins.splice(grading < 0 ? plugins.length : grading, 0, ...lens);
  return plugins;
}

export class Constructive3DPresentation {
  private readonly gtao: GtaoPlugin;
  private readonly plugins: Constructive3DRenderPlugin[];
  private readonly pipeline = new RenderPipeline();
  private readonly unbindComposed?: () => void;
  private readonly lens = new LensPlugins();

  constructor(private readonly adapter: Constructive3DThreeScene, private readonly renderer: FrameRenderer,
    private readonly options: PresentationOptions = {}) {
    const { shadows, shadowMapSize, shadowReach } = options;
    if (shadowReach !== undefined && !(shadowReach >= 0)) throw new RangeError('Shadow reach must be 0 or more');
    if (shadowReach !== undefined) adapter.world.shadowReach = shadowReach;
    if (shadowMapSize !== undefined && (!Number.isInteger(shadowMapSize) || shadowMapSize < 256 ||
        shadowMapSize > 8192 || (shadowMapSize & (shadowMapSize - 1)) !== 0)) {
      throw new RangeError('Shadow map size must be a power of two from 256 to 8192');
    }
    resolveAmbientOcclusion(options.ambientOcclusion);
    this.plugins = [...(options.plugins ?? [])];
    pluginsSampleCount(this.allPlugins());
    this.gtao = createGtaoPlugin(options.ambientOcclusion);
    this.syncAdapterPlugins();
    if (isComposedFrameRenderer(renderer)) {
      this.unbindComposed = renderer.onPluginsChange(() => this.syncAdapterPlugins());
    }

    adapter.configureBeamShadows(shadows !== false, shadowMapSize);
    const { sun } = adapter.world;
    sun.castShadow = shadows !== false;
    const targetRenderer = isComposedFrameRenderer(renderer) ? renderer.renderer : renderer;
    const { shadowMap } = targetRenderer as { shadowMap?: WebGLRenderer['shadowMap'] };
    const { shadow } = sun;
    if (shadowMapSize !== undefined && (shadow.mapSize.x !== shadowMapSize || shadow.mapSize.y !== shadowMapSize)) {
      shadow.map?.dispose();
      shadow.map = null;
      shadow.mapSize.setScalar(shadowMapSize);
      shadow.needsUpdate = true;
      if (shadowMap) shadowMap.needsUpdate = true;
    }
    if (shadowMap && shadows !== false) {
      shadowMap.enabled = true;
      shadowMap.type = PCFShadowMap;
    }
    adapter.configureAuthoredShadows(shadows !== false, shadowMapSize);
  }

  /** Merged override flags declared by active render plugins (empty when the renderer does not support plugins). */
  get overrides(): RenderPluginOverrides {
    if (this.renderer instanceof WebGLRenderer || isComposedFrameRenderer(this.renderer)) {
      return mergePluginOverrides(this.allPlugins());
    }
    return {};
  }

  /** Registers an additional render plugin. Returns an unsubscribe function. */
  addPlugin(plugin: Constructive3DRenderPlugin): () => void {
    pluginsSampleCount([...this.allPlugins(), plugin]);
    this.plugins.push(plugin);
    this.syncAdapterPlugins();
    const dims = isComposedFrameRenderer(this.renderer) ? this.renderer : this.pipeline;
    if (dims.currentWidth > 0 && dims.currentHeight > 0) {
      plugin.resize?.(dims.currentWidth, dims.currentHeight);
    }
    return () => {
      const index = this.plugins.indexOf(plugin);
      if (index !== -1) {
        this.plugins.splice(index, 1);
        this.syncAdapterPlugins();
      }
    };
  }

  render(camera: Camera, sceneAO?: SceneAmbientOcclusion, snapshot?: FrameSnapshot): void {
    const { adapter: { toneMapping }, renderer } = this;
    const { toneMapping: overrideToneMapping } = this.overrides;
    const previous = renderer.toneMapping;
    if (!overrideToneMapping && toneMapping !== undefined && previous !== undefined) renderer.toneMapping = toneMapping;
    try {
      this.renderFrame(camera, sceneAO, snapshot);
    } finally {
      if (!overrideToneMapping && toneMapping !== undefined && previous !== undefined) renderer.toneMapping = previous;
    }
  }

  private renderFrame(camera: Camera, sceneAO?: SceneAmbientOcclusion, snapshot?: FrameSnapshot): void {
    const { adapter: { scene }, renderer } = this;
    this.gtao.setSceneAO(sceneAO);
    fitCameraLens(camera);
    // The camera's lens comes before the host's grading, and its bloom replaces the host's.
    const lens = this.lens.for(camera);
    const plugins = lens.length === 0 ? this.plugins : withLens(this.plugins, lens);
    if (isComposedFrameRenderer(renderer)) {
      renderer.renderScene(scene, camera, snapshot, plugins, context => this.gtao.beforeScene?.(context));
      return;
    }
    if (!(renderer instanceof WebGLRenderer)) {
      this.gtao.dispose?.();
      renderer.render(scene, camera);
      return;
    }
    this.pipeline.render(renderer, scene, camera, plugins, snapshot, context => this.gtao.beforeScene?.(context));
  }

  dispose(): void {
    this.unbindComposed?.();
    this.gtao.dispose?.();
    for (let i = this.plugins.length - 1; i >= 0; i--) this.plugins[i].dispose?.();
    this.plugins.length = 0;
    this.lens.dispose();
    this.adapter.setPluginOverrides({});
    this.adapter.setMaterialHooks([]);
    this.pipeline.dispose();
  }

  private allPlugins(): readonly Constructive3DRenderPlugin[] {
    return isComposedFrameRenderer(this.renderer)
      ? [...this.renderer.plugins, ...this.plugins]
      : this.plugins;
  }

  private syncAdapterPlugins(): void {
    this.adapter.setPluginOverrides(this.overrides);
    this.adapter.setMaterialHooks(this.allPlugins());
  }
}
