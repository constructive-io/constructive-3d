import {
  type CompiledScene, type CompileOptions,   compileScene, type Diagnostic, type FrameSnapshot,
  type Result, type SceneSource,
} from '@constructive-3d/core';
import {
  Constructive3DCommandPalette, type Constructive3DOverlay,
  Constructive3DPlayer, Constructive3DViewControls,
  type FrameRenderer, mountConstructive3DOverlay, type ViewControlsOptions, type ViewState, } from '@constructive-3d/threejs';
import {
  createElement, type CSSProperties,
  forwardRef, useEffect, useImperativeHandle, useRef, } from 'react';
import { Color, type ColorRepresentation, type Scene,WebGLRenderer } from 'three';

export interface Constructive3DRenderTarget extends FrameRenderer {
  setSize(width: number, height: number, updateStyle?: boolean): void;
  setPixelRatio?(ratio: number): void;
  dispose(): void;
}

export type Constructive3DViewerControls = Pick<ViewControlsOptions,
  'orbit' | 'pan' | 'zoom' | 'fly' | 'frame' | 'reset' | 'bindings' | 'preset' | 'keymap'> & {
  /** Draws the mode line, `:` palette, right-click menu and `?` key sheet over the viewer. */
  readonly overlay?: boolean;
};

interface ViewerPresentationProps {
  autoPlay?: boolean;
  playing?: boolean;
  frame?: number;
  fps?: number;
  loop?: boolean;
  width?: number | string;
  height?: number | string;
  pixelRatio?: number;
  camera?: string;
  backgroundColor?: ColorRepresentation;
  controls?: boolean | Constructive3DViewerControls;
  className?: string;
  style?: CSSProperties;
  createRenderer?: (canvas: HTMLCanvasElement) => Constructive3DRenderTarget;
  onCompile?: (result: Result<CompiledScene>) => void;
  onDiagnostics?: (diagnostics: readonly Diagnostic[]) => void;
  onError?: (error: Error) => void;
  onFrame?: (snapshot: FrameSnapshot) => void;
  onReady?: (player: Constructive3DPlayer) => void;
}

export interface Constructive3DViewerProps extends ViewerPresentationProps {
  source: string | SceneSource;
  compileOptions?: CompileOptions;
  compiledScene?: never;
}

export interface Constructive3DCompiledViewerProps extends ViewerPresentationProps {
  source?: never;
  compileOptions?: never;
  compiledScene: CompiledScene;
}

type ViewerProps = Constructive3DViewerProps | Constructive3DCompiledViewerProps;

export interface Constructive3DViewerHandle {
  play(): void;
  pause(): void;
  stop(): Result<FrameSnapshot> | undefined;
  seek(frame: number): Result<FrameSnapshot> | undefined;
  step(delta?: number): Result<FrameSnapshot> | undefined;
  getFrame(): number | undefined;
  getPlayer(): Constructive3DPlayer | undefined;
  getScene(): Scene | undefined;
  getControls(): Constructive3DViewControls | undefined;
}

function playback(props: ViewerProps, scene: CompiledScene) {
  return {
    fps: props.fps ?? scene.fps,
    loop: props.loop ?? false,
    playing: props.playing ?? props.autoPlay ?? true,
    frame: props.frame,
    background: props.backgroundColor,
  };
}

function controlsKey(controls: ViewerProps['controls']): string {
  if (controls === false) return '';
  const { orbit, pan, zoom, fly, frame, reset, bindings, preset, keymap, overlay } =
    typeof controls === 'object' ? controls : {} as Constructive3DViewerControls;
  return JSON.stringify({ orbit, pan, zoom, fly, frame, reset, bindings, preset, keymap, overlay });
}

function attempt<T>(run: () => T, props: ViewerProps): T | undefined {
  try {
    return run();
  } catch (error) {
    if (!props.onError) throw error;
    props.onError(error instanceof Error ? error : new Error(String(error)));
  }
}

export const Constructive3DViewer = forwardRef<Constructive3DViewerHandle, ViewerProps>(function Constructive3DViewer(props, ref) {
  const container = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const current = useRef(props);
  const savedView = useRef<{ camera: string | undefined; view: ViewState }>(undefined);
  const controller = useRef<{ player: Constructive3DPlayer; controls?: Constructive3DViewControls; sync(): void }>(null);
  const { source, compileOptions, compiledScene, createRenderer, camera, width = 640, height = 360, className, style } = props;

  useImperativeHandle(ref, () => {
    const call = <T>(run: (player: Constructive3DPlayer) => T) => {
      const player = controller.current?.player;
      return player && attempt(() => run(player), current.current);
    };
    return {
      play: () => call(player => player.play()),
      pause: () => call(player => player.pause()),
      stop: () => call(player => player.stop()),
      seek: frame => call(player => player.seek(frame)),
      step: delta => call(player => player.step(delta)),
      getFrame: () => controller.current?.player.getFrame(),
      getPlayer: () => controller.current?.player,
      getScene: () => controller.current?.player.adapter.scene,
      getControls: () => controller.current?.controls,
    };
  }, []);

  useEffect(() => { current.current = props; });
  useEffect(() => {
    const output = canvas.current;
    output.style.visibility = 'hidden';
    const result = compiledScene ? { value: compiledScene } : attempt(() => compileScene(
      typeof source === 'string' ? { path: 'scene.c3d', text: source } : source, compileOptions,
    ), current.current);
    if (!result) return;
    if (!compiledScene) current.current.onCompile?.(result);
    if ('diagnostics' in result) {
      current.current.onDiagnostics?.(result.diagnostics);
      return;
    }

    const host = container.current;
    const scene = result.value;
    let renderer: Constructive3DRenderTarget | undefined;
    let player: Constructive3DPlayer | undefined;
    let resizeObserver: ResizeObserver | undefined;
    let listenToWindow = false;
    let rendered = false;
    let lastWidth = -1, lastHeight = -1, lastRatio = -1;
    let settings = playback(current.current, scene);
    let navigation: Constructive3DViewControls | undefined;
    let navigationKey: string | undefined;
    let ui: Constructive3DOverlay | undefined;

    function navigate(): void {
      const key = controlsKey(current.current.controls);
      if (key === navigationKey) return;
      const previous = savedView.current;
      const saved = navigation ? navigation.getView() : previous?.camera === sceneCamera() ? previous?.view : undefined;
      savedView.current = undefined;
      navigation?.reset();
      ui?.dispose();
      navigation?.dispose();
      const { overlay, ...options } = key ? JSON.parse(key) as Constructive3DViewerControls : {};
      navigation = key ? new Constructive3DViewControls(player, output, options) : undefined;
      ui = navigation && overlay ? mountConstructive3DOverlay(host, navigation, new Constructive3DCommandPalette({ controls: navigation })) : undefined;
      if (navigation && saved) navigation.setView(saved);
      navigationKey = key;
      if (controller.current?.player === player) controller.current.controls = navigation;
    }

    function sceneCamera(): string | undefined {
      return player?.getSceneCamera()?.name;
    }

    function resize(): boolean {
      const w = host.clientWidth, h = host.clientHeight;
      if (!w || !h) return false;
      const ratio = current.current.pixelRatio ?? (window.devicePixelRatio || 1);
      if (w === lastWidth && h === lastHeight && ratio === lastRatio) return false;
      if (ratio !== lastRatio) renderer.setPixelRatio?.(ratio);
      renderer.setSize(w, h, false);
      lastWidth = w;
      lastHeight = h;
      lastRatio = ratio;
      return true;
    }

    function background(color: ColorRepresentation | undefined): void {
      player.adapter.scene.background = color === undefined ? null : new Color(color);
    }

    function onResize(): void {
      if (controller.current?.player !== player) return;
      attempt(() => {
        if (resize() && rendered) player.renderFrame(player.getFrame());
      }, current.current);
    }

    function dispose(): void {
      if (controller.current?.player === player) controller.current = null;
      const view = navigation?.getView();
      savedView.current = view && { camera: sceneCamera(), view };
      ui?.dispose();
      navigation?.dispose();
      resizeObserver?.disconnect();
      if (listenToWindow) window.removeEventListener('resize', onResize);
      player?.dispose();
      renderer?.dispose();
    }

    try {
      renderer = createRenderer ? createRenderer(output) : new WebGLRenderer({ canvas: output, antialias: true });
      player = new Constructive3DPlayer(scene, {
        renderer: renderer.getSize ? renderer : {
          render: renderer.render.bind(renderer),
          getSize: size => size.set(lastWidth, lastHeight),
        },
        fps: settings.fps, loop: settings.loop, camera,
        onFrame: snapshot => {
          if (!rendered) output.style.visibility = '';
          rendered = true;
          current.current.onFrame?.(snapshot);
        },
        onDiagnostics: diagnostics => current.current.onDiagnostics?.(diagnostics),
      });
      controller.current = {
        player,
        sync() {
          const next = playback(current.current, scene);
          if (next.fps !== settings.fps) player.setFps(next.fps);
          if (next.loop !== settings.loop) player.setLoop(next.loop);
          const resized = resize();
          const recolored = next.background !== settings.background;
          if (recolored) background(next.background);
          navigate();
          let seekSucceeded = false;
          if (next.frame !== settings.frame && next.frame !== undefined) {
            seekSucceeded = 'value' in player.seek(next.frame);
          } else if ((resized || recolored) && rendered) player.renderFrame(player.getFrame());
          if (next.playing && (seekSucceeded || !settings.playing)) player.play();
          else if (!next.playing && settings.playing) player.pause();
          settings = next;
        },
      };
      resize();
      background(settings.background);
      player.renderFrame(settings.frame ?? 0);
      navigate();
      if (settings.playing && rendered) player.play();
      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(onResize);
        resizeObserver.observe(host);
      } else {
        window.addEventListener('resize', onResize);
        listenToWindow = true;
      }
      current.current.onReady?.(player);
    } catch (error) {
      dispose();
      attempt(() => { throw error; }, current.current);
      return;
    }
    return dispose;
  }, [source, compileOptions, compiledScene, createRenderer, camera]);

  useEffect(() => {
    attempt(() => controller.current?.sync(), current.current);
  });

  return createElement('div', { ref: container, className, style: { position: 'relative', width, height, ...style } },
    createElement('canvas', { ref: canvas, style: { display: 'block', width: '100%', height: '100%' } }));
});
