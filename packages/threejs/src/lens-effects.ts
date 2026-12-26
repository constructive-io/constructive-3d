import { type CameraOptics, type CameraSnapshot, usedSensorHeight, verticalFov } from '@constructive-3d/core';
import {
  type Camera, type IUniform, Matrix4, Mesh, OrthographicCamera, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial,
  Vector2, type WebGLRenderer, WebGLRenderTarget,
} from 'three';

import { createBloomPlugin } from './builtin-plugins.js';
import type { Constructive3DRenderPlugin, RenderPassContext } from './plugins.js';

const LENS = 'constructive3dLens';

type Lens = Pick<CameraSnapshot, 'fovy' | 'optics'>;

/** Puts an authored camera's lens on a Three.js camera, where the frame renderer reads it. */
export function setCameraLens(camera: PerspectiveCamera, { fovy, optics }: Lens): void {
  if (optics) camera.userData[LENS] = { fovy, optics };
  else delete camera.userData[LENS];
  camera.fov = verticalFov({ fovy, optics }, camera.aspect);
}

export function copyCameraLens(from: Camera, to: Camera): void {
  if (from.userData[LENS]) to.userData[LENS] = from.userData[LENS];
  else delete to.userData[LENS];
}

export function cameraLens(camera: Camera): Lens | undefined {
  return camera.userData[LENS] as Lens | undefined;
}

/** A focal length gives a field of view that depends on the picture's shape, which the host sets after the frame. */
export function fitCameraLens(camera: Camera): void {
  const lens = cameraLens(camera);
  if (!lens?.optics?.focalLength || !(camera instanceof PerspectiveCamera)) return;
  const fov = verticalFov(lens, camera.aspect);
  if (camera.fov === fov) return;
  camera.fov = fov;
  camera.updateProjectionMatrix();
}

/** What of a camera's optics a Three.js picture leaves out. */
export function unsupportedOptics(optics: CameraOptics | undefined): readonly string[] {
  return optics?.shutter ? ['motion blur (shutter): render with Blender Cycles'] : [];
}

const vertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

class Pass {
  private readonly geometry = new PlaneGeometry(2, 2);
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  readonly material: ShaderMaterial;

  constructor(fragmentShader: string, uniforms: Record<string, IUniform>) {
    this.material = new ShaderMaterial({ vertexShader: vertex, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
    const mesh = new Mesh(this.geometry, this.material);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
  }

  render(renderer: WebGLRenderer, target: WebGLRenderTarget): void {
    renderer.setRenderTarget(target);
    renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}

// One gather over a disk as wide as the largest blur, each sample counted if its own blur reaches back to the pixel.
const depthOfFieldFragment = /* glsl */ `
#define SAMPLES 160
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform mat4 inverseProjection;
uniform bool reversedDepth;
uniform vec2 texel;
uniform float focus;
uniform float scale;
uniform float maxRadius;
uniform float blades;
uniform float rotation;
uniform float ratio;
varying vec2 vUv;

float distanceAt(vec2 uv) {
  float depth = texture2D(tDepth, uv).x;
  if (reversedDepth ? depth <= 0.0 : depth >= 1.0) return 1.0e8;
  vec4 view = inverseProjection * vec4(uv * 2.0 - 1.0, reversedDepth ? depth : depth * 2.0 - 1.0, 1.0);
  return max(-view.z / view.w, 1.0e-4);
}

// Radius in pixels of the disk a point at this distance is spread over.
float blurAt(float distance) {
  return min(scale * abs(1.0 - focus / distance), maxRadius);
}

void main() {
  float centre = distanceAt(vUv);
  float centreBlur = blurAt(centre);
  vec4 base = texture2D(tColor, vUv);
  vec3 sum = base.rgb;
  float total = 1.0;
  float reach = maxRadius;
  for (int i = 0; i < SAMPLES; i++) {
    float radius = reach * sqrt((float(i) + 0.5) / float(SAMPLES));
    float angle = float(i) * 2.39996323;
    float edge = 1.0;
    if (blades > 2.5) {
      float side = 6.28318531 / blades;
      edge = cos(side * 0.5) / cos(mod(angle - rotation, side) - side * 0.5);
    }
    vec2 offset = vec2(cos(angle) / ratio, sin(angle)) * radius * edge;
    vec2 uv = vUv + offset * texel;
    float distance = distanceAt(uv);
    float blur = blurAt(distance);
    // What is behind a sharp thing does not spread over it.
    if (distance > centre) blur = min(blur, centreBlur * 2.0);
    float reaches = smoothstep(radius - 1.0, radius + 1.0, blur);
    sum += mix(sum / total, texture2D(tColor, uv).rgb, reaches);
    total += 1.0;
  }
  gl_FragColor = vec4(sum / total, base.a);
}`;

/** Depth of field of a thin lens at the camera's f-number and focus distance, with bokeh in the shape of its blades. */
function createDepthOfFieldPlugin(): Constructive3DRenderPlugin {
  const pass = new Pass(depthOfFieldFragment, {
    tColor: { value: null }, tDepth: { value: null }, inverseProjection: { value: new Matrix4() }, reversedDepth: { value: false },
    texel: { value: new Vector2() }, focus: { value: 1 }, scale: { value: 0 }, maxRadius: { value: 0 },
    blades: { value: 0 }, rotation: { value: 0 }, ratio: { value: 1 },
  });
  const { uniforms } = pass.material;
  return {
    name: 'constructive-3d-depth-of-field',
    needsDepth: true,
    needsHdr: true,
    passes: [{
      name: 'constructive-3d-depth-of-field',
      stage: 'hdr',
      writesHdr: true,
      render({ renderer, camera, hdrIn, hdrOut, depth, reversedDepth, width, height }: RenderPassContext) {
        const { fovy, optics } = cameraLens(camera)!;
        const { sensor, aperture, focalLength } = optics!;
        const used = usedSensorHeight(sensor, width / height);
        const focal = focalLength ?? used / (2 * Math.tan(fovy * Math.PI / 360));
        const focus = Math.max(aperture!.focusDistance * 1000, focal * 1.001);
        // Circle of confusion of a point far behind the focus, on the sensor, then as a radius in pixels.
        const scale = focal * focal / (aperture!.fstop * (focus - focal)) / used * height / 2;
        uniforms.tColor.value = hdrIn.texture;
        uniforms.tDepth.value = depth;
        uniforms.inverseProjection.value.copy(camera.projectionMatrixInverse);
        uniforms.reversedDepth.value = reversedDepth;
        uniforms.texel.value.set(1 / width, 1 / height);
        uniforms.focus.value = aperture!.focusDistance;
        uniforms.scale.value = scale;
        uniforms.maxRadius.value = Math.min(Math.max(scale * 2, 1), height * 0.05);
        uniforms.blades.value = aperture!.blades;
        uniforms.rotation.value = aperture!.rotation * Math.PI / 180;
        uniforms.ratio.value = aperture!.ratio;
        pass.render(renderer, hdrOut);
      },
    }],
    dispose: () => pass.dispose(),
  };
}

const brightFragment = /* glsl */ `
uniform sampler2D tColor;
uniform vec2 texel;
uniform float threshold;
varying vec2 vUv;
vec3 bright(vec2 uv) {
  vec3 c = min(max(texture2D(tColor, uv).rgb, 0.0), 64.0);
  float level = max(c.r, max(c.g, c.b));
  return c * max(level - threshold, 0.0) / max(level, 1.0e-5);
}
void main() {
  gl_FragColor = vec4(0.25 * (bright(vUv + texel * vec2(-0.5, -0.5)) + bright(vUv + texel * vec2(0.5, -0.5))
    + bright(vUv + texel * vec2(-0.5, 0.5)) + bright(vUv + texel * vec2(0.5, 0.5))), 1.0);
}`;

const streakFragment = /* glsl */ `
uniform sampler2D tColor;
uniform vec2 stride;
uniform float fade;
varying vec2 vUv;
void main() {
  vec3 sum = vec3(0.0);
  float weights = 0.0;
  for (int i = 0; i < 4; i++) {
    float weight = pow(fade, float(i));
    sum += texture2D(tColor, vUv + stride * float(i)).rgb * weight;
    weights += weight;
  }
  gl_FragColor = vec4(sum / weights, 1.0);
}`;

const addFragment = /* glsl */ `
uniform sampler2D tColor;
uniform sampler2D tStreaks;
uniform float strength;
varying vec2 vUv;
void main() {
  vec4 base = texture2D(tColor, vUv);
  gl_FragColor = vec4(base.rgb + strength * texture2D(tStreaks, vUv).rgb, base.a);
}`;

/** Streaks from what is brighter than the threshold, as a diaphragm or a star filter draws them. */
function createGlarePlugin({ strength, streaks, angle, threshold }: NonNullable<CameraOptics['glare']>): Constructive3DRenderPlugin {
  const bright = new Pass(brightFragment, { tColor: { value: null }, texel: { value: new Vector2() }, threshold: { value: threshold } });
  const streak = new Pass(streakFragment, { tColor: { value: null }, stride: { value: new Vector2() }, fade: { value: 1 } });
  const add = new Pass(addFragment, { tColor: { value: null }, tStreaks: { value: null }, strength: { value: strength } });
  // Adds one finished streak onto the sum of those before it.
  const gather = new Pass(addFragment, { tColor: { value: null }, tStreaks: { value: null }, strength: { value: 1 } });
  let targets: WebGLRenderTarget[] = [];
  const release = () => {
    for (const target of targets) target.dispose();
    targets = [];
  };
  return {
    name: 'constructive-3d-glare',
    needsHdr: true,
    passes: [{
      name: 'constructive-3d-glare',
      stage: 'hdr',
      writesHdr: true,
      render({ renderer, hdrIn, hdrOut, width, height }: RenderPassContext) {
        const w = Math.max(1, width >> 1), h = Math.max(1, height >> 1);
        if (targets[0]?.width !== w || targets[0]?.height !== h) {
          release();
          targets = Array.from({ length: 5 }, () => new WebGLRenderTarget(w, h, { type: hdrIn.texture.type, depthBuffer: false }));
        }
        const [source, first, second, sumA, sumB] = targets;
        bright.material.uniforms.tColor.value = hdrIn.texture;
        bright.material.uniforms.texel.value.set(1 / width, 1 / height);
        bright.render(renderer, source);
        let sum = sumA, next = sumB;
        for (let ray = 0; ray < streaks; ray++) {
          const turn = angle * Math.PI / 180 + ray * 2 * Math.PI / streaks;
          let from = source;
          // Each pass steps four times as far as the last, so three of them cover 64 steps.
          for (let step = 0; step < 3; step++) {
            const to = step % 2 ? second : first;
            const length = 4 ** step * Math.max(h / 360, 0.5);
            streak.material.uniforms.tColor.value = from.texture;
            streak.material.uniforms.stride.value.set(Math.cos(turn) * length / w, Math.sin(turn) * length / h);
            streak.material.uniforms.fade.value = 0.92 ** (4 ** step);
            streak.render(renderer, to);
            from = to;
          }
          gather.material.uniforms.strength.value = ray === 0 ? 0 : 1;
          gather.material.uniforms.tColor.value = ray === 0 ? from.texture : sum.texture;
          gather.material.uniforms.tStreaks.value = from.texture;
          gather.render(renderer, next);
          [sum, next] = [next, sum];
        }
        add.material.uniforms.tColor.value = hdrIn.texture;
        add.material.uniforms.tStreaks.value = sum.texture;
        // The three passes average the light along a streak; this gives a point's streak back some of its brightness.
        add.material.uniforms.strength.value = strength * 1.2 / streaks;
        add.render(renderer, hdrOut);
      },
    }],
    dispose() {
      release();
      for (const pass of [bright, streak, add, gather]) pass.dispose();
    },
  };
}

/** The render plugins for the lens of the camera a picture is drawn with, kept from one picture to the next. */
export class LensPlugins {
  private key = '';
  private plugins: readonly Constructive3DRenderPlugin[] = [];

  for(camera: Camera): readonly Constructive3DRenderPlugin[] {
    const optics = cameraLens(camera)?.optics;
    const { aperture, bloom, glare } = optics ?? {};
    const key = JSON.stringify([Boolean(aperture), bloom, glare]);
    if (key !== this.key) {
      this.dispose();
      this.key = key;
      this.plugins = [
        ...(aperture ? [createDepthOfFieldPlugin()] : []),
        ...(bloom ? [createBloomPlugin({ threshold: bloom.threshold, intensity: bloom.strength, radius: bloom.size })] : []),
        ...(glare ? [createGlarePlugin(glare)] : []),
      ];
    }
    return this.plugins;
  }

  dispose(): void {
    for (const plugin of this.plugins) plugin.dispose?.();
    this.plugins = [];
    this.key = '';
  }
}
