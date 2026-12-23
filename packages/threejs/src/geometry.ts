import { architecturalPositions, type GeometrySnapshot, isDeferredGeometry, resolveDeferredGeometry } from '@constructive-3d/core';
import {
  BoxGeometry, BufferGeometry, type Camera, CircleGeometry, Color, DataTexture, DataUtils, DoubleSide,   Float32BufferAttribute, Group, HalfFloatType, InstancedMesh, Line, LinearFilter,
  LinearMipmapLinearFilter, LineBasicMaterial, LineSegments, LOD, type Material, Matrix4, Mesh,
  type MeshPhongMaterial, type MeshPhysicalMaterial, Object3D,
  PlaneGeometry, Points, PointsMaterial, RepeatWrapping, RGBAFormat, RingGeometry, type Scene, ShaderMaterial, type WebGLRenderer,
  ShapeUtils, SphereGeometry, SRGBColorSpace, type Texture, Vector2, Vector3, Vector4,
} from 'three';

import { contactShade } from './contact-shade.js';
import { subtractMeshes } from './difference.js';
import { facesAlike } from './faces-alike.js';
import { cutoutShadow, farCutout } from './far-cutout.js';
import { groundBlend } from './ground-blend.js';
import { fogGlowShader } from './fog-lights.js';
import { domeBeforeGlow, hazeOpticalDepth, hazeWisps, LIGHT_DOMES, mistDistance, mistOpticalDepth, sunGlare, thinAir } from './haze.js';
import { imageShare } from './image-share.js';
import { disposeLazyLevels, LazyCell, type LazyLevels, lazyLevels, madeFrom, madeWith } from './lazy-levels.js';
import { type OpeningLayout, planOpenings } from './openings.js';
import { roundNormals } from './rounded-normals.js';
import { sinkAway } from './sink-away.js';
import { duskGlow, shareLensGlow } from './lens.js';
import { gridNumberShader } from './grid-number.js';
import { syncMaterialShaderPatches } from './material-shader.js';
import { townAirShader } from './atmosphere.js';
import { eyeSky } from './eye.js';
import { LAMP_GLOWS, lampGlowShader } from './lamp-glow.js';
import type { PavementGiven } from './street-ground.js';
import { surfaceDetail } from './surface-detail.js';
import { waterMirror } from './water-mirror.js';
import { waterSurface } from './water-surface.js';
import { clearGlass, windowFrame, windowGlass, windowRooms } from './window-glass.js';

export function isLine(primitive: string): boolean {
  return primitive === 'curve' || primitive === 'ellipse' || primitive === 'circle';
}

const segments = (value: number, minimum: number) => Math.min(256, Math.max(minimum, Math.floor(value)));

function grid(args: readonly number[]): PlaneGeometry {
  const [a, b, spacing = 10, x = 0, z = 0] = args;
  if (!args.length) return new PlaneGeometry(200, 200);
  if (args.length === 2) return new PlaneGeometry(a, b);
  const cellsX = Math.max(0, Math.trunc(a) - 1);
  const cellsZ = Math.max(0, Math.trunc(b ?? a) - 1);
  const width = cellsX * spacing, depth = cellsZ * spacing;
  return new PlaneGeometry(width, depth, segments(cellsX, 1), segments(cellsZ, 1))
    .rotateX(-Math.PI / 2).translate(x + width / 2, 0, z + depth / 2);
}

function ellipse(primitive: string, args: readonly number[]): BufferGeometry {
  const face = primitive.endsWith('Face');
  const circle = primitive.startsWith('circle');
  const defaultRadii = circle ? [10, 10] : face ? [20, 10] : [10, 15];
  const countOnly = args.length === 1 && primitive === 'ellipseFace';
  const x = countOnly ? defaultRadii[0] : args[0] ?? defaultRadii[0];
  const y = countOnly || !args.length ? defaultRadii[1]
    : primitive === 'circle' && args.length === 2 ? x : args[1] ?? x;
  const count = segments(countOnly ? args[0]
    : primitive === 'circle' && args.length === 2 ? args[1] : args[2] ?? 32, 3);
  if (face) return new CircleGeometry(1, count).scale(x, y, 1);
  return new BufferGeometry().setFromPoints(Array.from({ length: count + 1 }, (_, i) => {
    const angle = i / count * Math.PI * 2;
    return new Vector3(x * Math.cos(angle), y * Math.sin(angle), 0);
  }));
}

export function createGeometry({ primitive, args, vertices }: GeometrySnapshot): BufferGeometry {
  switch (primitive) {
  case 'gable': case 'hip': case 'baywindow': return architecture(primitive, args);
  case 'curve': return new BufferGeometry().setFromPoints((vertices ?? []).map(point => new Vector3(...point)));
  case 'cube': return new BoxGeometry(10, 10, 10).translate(5, 5, 5);
  case 'grid': return grid(args);
  case 'sphere': {
    const [width = 10, height = width, detail = 32] = args;
    return new SphereGeometry(1, segments(detail, 3), segments(detail / 2, 2)).scale(width, height, width);
  }
  case 'ellipse': case 'ellipseFace': case 'circle': case 'circleFace': return ellipse(primitive, args);
  case 'ring': {
    const [x = 10, b, detail = 32, width] = args;
    const y = args.length >= 3 ? b : x;
    const halfWidth = width === undefined ? 0.5 : width / 0.5;
    const geometry = new RingGeometry(1, 2, segments(args.length === 2 ? b : detail, 3));
    const positions = geometry.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      const px = positions.getX(i), py = positions.getY(i);
      const radius = Math.hypot(px, py);
      const side = radius < 1.5 ? -1 : 1;
      positions.setXY(i, px / radius * (x + side * halfWidth), py / radius * (y + side * halfWidth));
    }
    return geometry;
  }
  default: throw new Error('Unsupported Constructive3D geometry: ' + primitive);
  }
}

function architecture(primitive: 'gable' | 'hip' | 'baywindow', args: readonly number[]): BufferGeometry {
  return createMeshGeometry(architecturalPositions(primitive, args));
}

function numbers(value: unknown, count: number): value is number[] {
  return Array.isArray(value) && value.length === count && Array.from(value).every(Number.isFinite);
}

/** Metres per texture tile on extruded walls and roofs. */
export const EXTRUDE_TILE = 4;

const imageTextures = new WeakMap<object, DataTexture>();
const imageMaterials = new WeakMap<object, WeakMap<Material, Material>>();

type SceneImage = { width: number; height: number; pixels: ArrayLike<number>; repeat?: unknown };
type BlendValue = { mask: SceneImage; rect: [number, number, number, number]; layers: { image: SceneImage; normalImage?: unknown; size: number; roughness?: unknown }[] };
/** Whether a mesh's `blend` is one that can be drawn: an image of weights, what it covers, and one to three kinds. */
function isBlend(value: unknown): value is BlendValue {
  if (value === null || typeof value !== 'object') return false;
  const { mask, rect, layers } = value as Record<string, unknown>;
  return isImage(mask) && Array.isArray(rect) && rect.length === 4 && rect.every(Number.isFinite) && rect[2] > 0 && rect[3] > 0
    && Array.isArray(layers) && layers.length >= 1 && layers.length <= 3
    && layers.every(layer => layer !== null && typeof layer === 'object' && isImage((layer as { image?: unknown }).image) && typeof (layer as { size?: unknown }).size === 'number' && (layer as { size: number }).size > 0);
}
const lights = new WeakMap<object, number>();
/** How light an image is on the whole, 0 to 1, as the eye takes it (its bytes are in the display's own scale). */
function meanLight(image: SceneImage): number {
  let mean = lights.get(image);
  if (mean === undefined) {
    let sum = 0;
    const step = Math.max(1, Math.floor(image.width * image.height / 4096));
    let count = 0;
    for (let i = 0; i < image.width * image.height; i += step, count++) {
      for (let c = 0; c < 3; c++) sum += Math.pow(image.pixels[i * 4 + c] / 255, 2.2) / 3;
    }
    lights.set(image, mean = sum / Math.max(count, 1));
  }
  return mean;
}

const isImage = (image: unknown): image is { width: number; height: number; pixels: ArrayLike<number>; repeat?: unknown } => {
  if (image === null || typeof image !== 'object') return false;
  const { width, height, pixels } = image as Record<string, unknown>;
  // Its pixels are a list of numbers, or the bytes themselves where a host has them so.
  return typeof width === 'number' && typeof height === 'number' && (Array.isArray(pixels) || pixels instanceof Uint8Array) && pixels.length === width * height * 4;
};
/** The texture of an image a mesh carries: colours, or with `data` numbers (relief, roughness) that are not colours. */
function imageTexture(image: { width: number; height: number; pixels: ArrayLike<number>; repeat?: unknown }, data = false): DataTexture {
  let texture = imageTextures.get(image);
  if (!texture) {
    texture = new DataTexture(Uint8Array.from(image.pixels), image.width, image.height);
    if (!data) texture.colorSpace = SRGBColorSpace;
    texture.generateMipmaps = true;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.magFilter = LinearFilter;
    if (image.repeat === true) texture.wrapS = texture.wrapT = RepeatWrapping;
    // Marked, so that an exporter can tell an image the scene made from a texture loaded by name.
    texture.userData.constructive3dImage = true;
    texture.needsUpdate = true;
    imageTextures.set(image, texture);
    madeWith.now?.push(texture);
  }
  return texture;
}

/**
 * Whether a part is drawn rounded: a fine one that is paint or soft, so a car or a person, which are built of flat
 * faces and are not flat. A part that brings its own normals keeps them.
 */
function rounded(part: unknown): boolean {
  const { detail, surface, normals } = (part ?? {}) as Record<string, unknown>;
  return detail === 'fine' && (surface === 'paint' || surface === 'soft') && !Array.isArray(normals);
}

/**
 * A material of the same kind and settings, to be changed on its own. What was written into the first one's shader
 * (the haze, a plugin's patch) is not part of what `clone` copies, and is carried over here: a wall keeps its
 * place in the fog whichever material draws it.
 */
function copied<T extends Material>(material: T): T {
  const own = material.clone();
  // A copy has the shader hooks of the one it was copied from, and its patches each by name. (Were it handed the
  // other's patched hook, a patch given to both afterwards would be written into the copy's shader twice.)
  syncMaterialShaderPatches(material, own);
  shareLensGlow(material, own);
  madeFrom(material, own);
  return own;
}

const sharing = new WeakMap<Material, Material>();
/** A material for a mesh that says how much of its image each corner takes (`imageShare`): its own, kept. */
function shared<T extends Material>(material: T, part: unknown): T {
  const { image, imageShares } = (part ?? {}) as Record<string, unknown>;
  if (!Array.isArray(imageShares) || !isImage(image)) return material;
  let own = sharing.get(material);
  if (!own) {
    own = copied(material);
    imageShare(own, meanLight(image));
    sharing.set(material, own);
  }
  return own as T;
}

const liking = new WeakMap<Material, Material>();
/** A material for a mesh whose two faces are lit alike (`facesAlike`): its own, kept. */
function alike<T extends Material>(material: T, part: unknown): T {
  if ((part as { facesAlike?: unknown } | null)?.facesAlike !== true) return material;
  let own = liking.get(material);
  if (!own) {
    own = copied(material);
    facesAlike(own);
    liking.set(material, own);
  }
  return own as T;
}

const sinking = new WeakMap<Material, Map<string, Material>>();
/** A material for things that sink into the ground between two distances from the eye (`sinkAway`): its own, kept. */
function sunk<T extends Material>(material: T, [from, to]: readonly [number, number]): T {
  let made = sinking.get(material);
  if (!made) sinking.set(material, made = new Map());
  let own = made.get(from + ' ' + to);
  if (!own) {
    own = copied(material);
    sinkAway(own, from, to);
    made.set(from + ' ' + to, own);
  }
  return own as T;
}

const details = new WeakMap<Material, Map<string, Material>>();
/**
 * A part that says `detail: 'fine'` is drawn with the detail of a real surface (`surfaceDetail`), as its `surface`
 * where it names one (`glass`, `paint`; `soft` is left alone). It is drawn with a material of its own, made from the
 * object's the first time, since the parts of one object can be of different surfaces: the paint of a car and the
 * road it stands on. Water has its own treatment.
 */
function detailed<T extends Material>(material: T, part: unknown): T {
  const { detail, surface, water, lights, grid, shows, pavement } = (part ?? {}) as Record<string, unknown>;
  // Ground that says what it is made of has a material of its own for each such making.
  const paved = pavement && typeof pavement === 'object' ? JSON.stringify(pavement) : '';
  // A far wall says how far apart its windows are, and they are drawn on it.
  const lattice = Array.isArray(grid) && grid.length === 2 && grid.every(one => typeof one === 'number' && one > 0) ? grid as [number, number] : undefined;
  // The glass of a building is a window at either level: a room behind it at `fine`, a pane that is lit after dark without.
  const window = surface === 'glass' && water !== true, share = typeof lights === 'number' ? lights : undefined, glazed = typeof shows === 'number' && shows >= 0 && shows < 1 ? shows : undefined;
  // The glass of a car is seen through at either level too.
  const clear = surface === 'clear' && water !== true;
  if (!window && !clear && (detail !== 'fine' || water === true || surface === 'soft')) return material;
  const kind = window ? `window ${lattice ? lattice.join('x') : detail === 'fine'} ${share ?? ''} ${glazed ?? ''}` : clear ? 'clear' : surface === 'paint' || surface === 'grass' || surface === 'plant' ? surface : 'fine' + paved;
  let made = details.get(material);
  if (!made) details.set(material, made = new Map());
  let own = made.get(kind);
  if (!own) {
    own = copied(material);
    if (window) windowGlass(own, { fine: detail === 'fine' && !lattice, ...(share !== undefined && { lights: share }), ...(glazed !== undefined && { shows: glazed }), ...(lattice && { grid: lattice }) });
    else if (clear) clearGlass(own);
    else surfaceDetail(own, kind.startsWith('fine') ? (paved ? { pavement: pavement as PavementGiven } : {}) : { surface: kind as 'paint' });
    made.set(kind, own);
  }
  return own as T;
}

/**
 * A mesh can carry an image made by the scene itself (`{ width, height, pixels }`, RGBA bytes): its colours, and where
 * it is see-through. The image multiplies the mesh's colours; both faces are drawn. With it can come `normalImage`
 * (its relief) and `roughnessImage`, laid the same way, or `roughness`, one number for the whole mesh.
 */
const cutOuts = new WeakMap<object, boolean>();
/** Whether an image has places that are not drawn. */
function cutOut(image: { pixels: ArrayLike<number> }): boolean {
  let known = cutOuts.get(image);
  if (known === undefined) {
    known = false;
    for (let at = 3; at < image.pixels.length && !known; at += 4) known = image.pixels[at] < 128;
    cutOuts.set(image, known);
  }
  return known;
}

/** The lit part of a lamp that comes on at dusk (a part that says `dusk`) glows from dusk to dawn. */
function dusked<T extends Material>(material: T, part: unknown): T {
  const dusk = (part as { dusk?: unknown } | null)?.dusk;
  // (A number: all of it comes on together, among the first of the lamps or the last. The lamps of what moves.)
  return dusk === true ? duskGlow(material, copied) : typeof dusk === 'number' && Number.isFinite(dusk) ? duskGlow(material, copied, dusk) : material;
}

function withImage<T extends Material>(material: T, part: unknown): T {
  const { image, normalImage, roughnessImage, roughness, water, chop, foam, level, swell, toward, spread, square, slope, unbuilt, beach, bed, rain, blend } = (part ?? {}) as Record<string, unknown>;
  const numbers = (value: unknown, count: number): value is number[] => Array.isArray(value) && value.length === count && value.every(one => typeof one === 'number' && Number.isFinite(one));
  if (!isImage(image)) return alike(detailed(dusked(material, part), part), part);
  // Ground of several kinds (`blend`): the other kinds, each with how far its image reaches, and the image of
  // weights that says where each lies. Such a surface is one of a kind, and its material is kept by its weights.
  const mixed = isBlend(blend) ? blend : undefined;
  let made = imageMaterials.get(mixed ? mixed.mask : image);
  if (!made) imageMaterials.set(mixed ? mixed.mask : image, made = new WeakMap());
  let own = made.get(material);
  if (!own) {
    own = copied(material);
    if (madeWith.now) { madeWith.now.push(own); madeWith.of.set(own, madeWith.now); }
    (own as Material & { map: DataTexture | null }).map = imageTexture(image);
    if (isImage(normalImage) && 'normalMap' in own) (own as Material & { normalMap: DataTexture | null }).normalMap = imageTexture(normalImage, true);
    if (isImage(roughnessImage) && 'roughnessMap' in own) {
      // The image is the roughness: the material's own number only scales it.
      const rough = own as unknown as { roughnessMap: DataTexture | null; roughness: number };
      rough.roughnessMap = imageTexture(roughnessImage, true);
      rough.roughness = 1;
    } else if (typeof roughness === 'number' && 'roughness' in own) {
      // Or one roughness for the whole of it, in place of the object's: water says how sharply it mirrors.
      (own as unknown as { roughness: number }).roughness = Math.min(1, Math.max(0, roughness));
      own.userData.constructive3dRoughness = true;
    }
    own.alphaTest = 0.5;
    own.side = DoubleSide;
    // An image with see-through places keeps its cover when it is drawn small.
    if (cutOut(image)) farCutout(own);
    if (mixed) {
      const mask = imageTexture(mixed.mask, true);
      mask.generateMipmaps = false;
      mask.minFilter = LinearFilter;
      groundBlend(own, { mask, rect: mixed.rect, layers: mixed.layers.map(layer => ({
        map: imageTexture(layer.image), ...(isImage(layer.normalImage) && { normalMap: imageTexture(layer.normalImage, true) }),
        size: layer.size, roughness: typeof layer.roughness === 'number' ? Math.min(1, Math.max(0, layer.roughness)) : 0.9, mean: meanLight(layer.image),
      })) });
    }
    // Marked `water`, it is given what water has that an image cannot hold: moving ripples, a mirror, foam.
    if (water === true) waterSurface(own, { chop: typeof chop === 'number' ? chop : 0.5, foam: typeof foam === 'number' ? foam : 0,
      ...(typeof level === 'number' && { level }), ...(typeof swell === 'number' && { swell }), ...(typeof toward === 'number' && { toward }), ...(typeof spread === 'number' && { spread }),
      ...(typeof square === 'number' && { square }), ...(typeof slope === 'number' && { slope }), ...(typeof unbuilt === 'number' && { unbuilt }), ...(typeof rain === 'number' && { rain }),
      ...(numbers(beach, 5) && { shore: { slope: beach[0], swash: beach[1], period: beach[2], to: [beach[3], beach[4]], ...(numbers(bed, 3) && { bed: bed as [number, number, number] }) } }) });
    made.set(material, own);
  }
  return alike(shared(detailed(own as T, part), part), part);
}

const skyVertex = /* glsl */`
uniform vec4 volume;
uniform vec4 lay;
uniform vec2 perMetre;
varying vec2 vUv;
// (The way to each pixel is worked out where the layer covers it, not at the pixel's middle. A layer looked down on
// ends at the horizon, and a pixel the horizon runs through is only part layer: worked out at its middle, which is
// over the horizon, where the layer's own plane is behind the eye, the way came out turned round, and that part of
// the pixel was drawn as the far cloud on the other side of the sky: one dark row under a setting sun.)
centroid varying vec3 vDirection;
varying vec3 vEye;
void main() {
  vUv = uv;
  // Where the eye is in the layer: over which place on its image, and how far up it, from 0 at its base to 1 at its
  // top. (A sheet with no depth has no inside: the eye is under it or over it.)
  vec3 eye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz, place = position;
  float level = volume.x > 0.0 ? (eye.y - lay.z) / volume.x : -1.0;
  vEye = vec3(lay.xy + eye.xz * perMetre, level);
  bool within = level > 0.0 && level < 1.0;
  if (within) {
    // From inside a layer it is all round the eye, and no level sheet is: the mesh is drawn as a shell about the
    // eye, its middle overhead and its edge underfoot. Only the way each part of it lies from the eye is used.
    float polar = clamp(max(abs(position.x), abs(position.z)) / lay.w, 0.0, 1.0) * 3.14159265;
    vec2 way = dot(position.xz, position.xz) > 1e-9 ? normalize(position.xz) : vec2(1.0, 0.0);
    place = eye + 1000.0 * vec3(way.x * sin(polar), cos(polar), way.y * sin(polar));
  } else if (level >= 1.0 && position.y > lay.z - 1e-3) {
    // From above, what is seen first is its top.
    place.y += volume.x;
  }
  vDirection = (modelMatrix * vec4(place, 1.0)).xyz - cameraPosition;
  if (isOrthographic) {
    // A plan or an elevation has no sky.
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  // A sheet with no depth, seen from under it, is as far back as anything can be: whatever else is drawn is in
  // front of it. Seen from over it, it is where it is, and the ground is behind it. A layer with depth is where it
  // is from under it too: its base is a level at a height, and a hill or a tower that stands up through that
  // level is behind the base where it does, and has the cloud between drawn over it (the walk ends at the first
  // solid thing). What is under the base is before it, as before. From inside it, it is in front of everything.
  vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * vDirection, 1.0);
  float back = clip.w * 0.99998;
  gl_Position = vec4(clip.xy, within ? -clip.w * 0.9 : vDirection.y < 0.0 || volume.x > 0.0 ? min(clip.z, back) : back, clip.w);
}`;
const skyFragment = /* glsl */`
uniform sampler2D map;
uniform vec3 light;
uniform float opacity;
uniform vec4 horizon;
uniform bool transformSky;
uniform bool computed;
uniform sampler2D skyPicture;
uniform vec3 sunDirection;
uniform vec3 cloudSun;
uniform vec3 above;
uniform vec3 overheadSky;
uniform vec2 toSun;
uniform float billowScale;
uniform float clearRange;
uniform vec2 hazeAir;
// The mist over the scene's lowest layer that has any: its top, how much it scatters in a metre there, the height over which it thins.
uniform vec3 mistAir;
uniform vec3 mistLight;
uniform vec3 hazeTint;
// The sun as the sky draws its glare: its colour and whether it is drawn, where it is, and the scene's haze in its way.
uniform vec4 glareSun;
uniform vec3 glareDirection;
uniform vec2 glareHaze;
uniform vec2 perMetre;
uniform vec4 volume;
#define LEVEL_TOP 0.5
// How much light the cloud stops, against how much its kind commonly does: under 1 it is thin, as ice cloud is.
uniform float stops;
uniform sampler2D soft;
uniform sampler2D ice;
uniform vec4 trail;
uniform float fuzz;
uniform float lens;
uniform float roll;
uniform float wisps;
// Which of a band's pixels are drawn: all of them (0), the sixteenth that is drawn first to find how much work
// the band is (1), or the rest (2).
uniform float bandPart;
// The light of a town on the base of the layer: a picture of it, and where the picture lies (its middle x and z,
// how far it reaches each way) with what its brightest pixel stands for now, which is nothing by day.
uniform sampler2D glowMap;
uniform vec4 glowRegion;
// And the light of the towns around, that are not in the scene, on the base of any cloud over them.
uniform vec3 townUnder;
uniform float skySeen;
uniform sampler2D solid;
uniform vec4 solidView;
uniform mat4 solidInverse;
varying vec3 vEye;
const float ICE_STOPS = 4.5;
varying vec2 vUv;
centroid varying vec3 vDirection;
/** How strongly a droplet throws light forward, round the sun: 1 if it scattered evenly. */
// The number of a square (gridNumberShader: whole numbers, so a sky is the same sky wherever it is drawn). p is
// whole, and a tenth or so added to it asks for another number of the same square (0.1, 0.3, 0.7: the part after
// the point says which).
${gridNumberShader('cloud')}
float cloudHash(vec2 p) {
  highp ivec2 cell = ivec2(floor(p));
  return cloudUnit(uvec3(uvec2(cell), uint(fract(p.x) * 10.0 + 0.5)));
}
float cloudNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(cloudHash(i), cloudHash(i + vec2(1.0, 0.0)), u.x), mix(cloudHash(i + vec2(0.0, 1.0)), cloudHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
/** Billows: noise at four sizes, each half the last. */
float billows(vec2 p) { return cloudNoise(p) * 0.5 + cloudNoise(p * 2.03 + 7.1) * 0.25 + cloudNoise(p * 4.1 + 3.7) * 0.15 + cloudNoise(p * 8.3 + 1.3) * 0.1; }
float forward(float mu, float g) { float k = 1.0 + g * g - 2.0 * g * mu; return (1.0 - g * g) / (k * sqrt(k)); }
// The number of a cube of a grid, the same way: p is whole.
float cloudHash3(vec3 p) {
  highp ivec3 cell = ivec3(floor(p + 0.5));
  return cloudUnit(uvec3(cell) + 0x9e3779b9u);
}
float cloudNoise3(vec3 p) {
  vec3 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(cloudHash3(i), cloudHash3(i + vec3(1.0, 0.0, 0.0)), u.x), mix(cloudHash3(i + vec3(0.0, 1.0, 0.0)), cloudHash3(i + vec3(1.0, 1.0, 0.0)), u.x), u.y),
    mix(mix(cloudHash3(i + vec3(0.0, 0.0, 1.0)), cloudHash3(i + vec3(1.0, 0.0, 1.0)), u.x), mix(cloudHash3(i + vec3(0.0, 1.0, 1.0)), cloudHash3(i + vec3(1.0, 1.0, 1.0)), u.x), u.y), u.z);
}
/**
 * Domes standing side by side, of different sizes, each the upper half of a ball: how high the highest of them is
 * over a place, from 0 to 1. One stands somewhere in every square of a grid.
 */
float cloudDomes(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  float best = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)), d = g + vec2(cloudHash(i + g), cloudHash(i + g + 17.3)) - f;
    float r = 0.5 + 0.45 * cloudHash(i + g + 5.1);
    best = max(best, 1.0 - dot(d, d) / (r * r));
  }
  return sqrt(max(best, 0.0));
}
/**
 * The image of a layer repeats, and looked along, toward the horizon, its repeats would stand in rows. So a place is
 * read from the image a little way off, by an amount that wanders over two or three repeats and never repeats itself.
 */
vec2 cloudPlace(vec2 at) {
  vec2 p = at * 0.37;
  return at + (vec2(cloudNoise(p + 3.1), cloudNoise(p.yx * 1.13 + 17.7)) - 0.5) * 0.36;
}
/** How much more or less cloud there is hereabouts, from 0 to 1: it changes over several repeats of the image, askew to it. */
float cloudBroad(vec2 at) {
  vec2 p = mat2(0.8, 0.6, -0.6, 0.8) * at * 0.23 + 0.37;
  return cloudNoise(p) * 0.6 + cloudNoise(p * 2.3 + 9.2) * 0.4;
}
/** The layer's image, blurred, at a place on it: read as it lies over one stretch and turned over the next (see \`cloudAt\`). */
vec3 cloudSoft(vec2 at, float lod) {
  float turned = smoothstep(0.42, 0.58, cloudNoise(at * 0.43 + 31.7));
  vec3 blurred = turned < 1.0 ? textureLod(soft, at, lod).rgb : vec3(0.0);
  if (turned > 0.0) blurred = mix(blurred, textureLod(soft, mat2(0.832, 0.555, -0.555, 0.832) * at + vec2(0.37, 0.11), lod).rgb, turned);
  return blurred;
}
/**
 * The broad heads of a great heap, from 0 to 1: each most of a kilometre across. (Not its small ones, which are
 * billows. A head a few hundred metres across that stood higher than its neighbours would be a chimney, and the
 * side of the cloud under it a flute.)
 */
float cloudHeads(vec2 over) { return cloudNoise(over / 520.0 + 7.7); }
/**
 * A layer with depth is a volume, and this is how much cloud there is at one place in it, from 0 to 1. \`at\` is the
 * place on the layer's image, \`t\` how far up the layer (0 its base, 1 its top), \`fine\` how much of the billows
 * to carve (none for a place that is only asked about for its shade), \`lod\` how coarsely the image is read.
 *
 * The image says where there is cloud, seen from below. Read blurred it says how far inside a cloud a place is,
 * and a heap is that: widest at its level base, and narrower the higher, so only the middle of it reaches the top.
 * Billows are carved out of its skin and not its heart (Schneider, The Real-time Volumetric Cloudscapes of Horizon
 * Zero Dawn, 2015), three sizes of them, and they turn over slowly as the layer drifts.
 */
/** How much of the cloud one pixel spans where it is being asked about, in scene units: set by the walk. */
float cloudGrain = 0.0;
/**
 * Knobs at three sizes, each less than half the last, from 0 to 1 and about 0.4 on the whole: \`q\` is a place counted
 * in knobs of the largest size, \`seen\` how much of each size is drawn (the rest is taken as what it comes to),
 * \`share\` how much of the whole each size is.
 */
float cloudKnobs(vec3 q, vec3 seen, vec3 share) {
  vec3 q1 = mat3(0.00, 0.80, 0.60, -0.80, 0.36, -0.48, -0.60, -0.48, 0.64) * q;
  vec3 q2 = mat3(0.36, -0.80, 0.48, 0.80, 0.00, -0.60, 0.48, 0.60, 0.64) * q1 * 2.3 + 5.0;
  vec3 q3 = mat3(0.64, 0.48, -0.60, -0.48, 0.36, 0.80, 0.60, -0.80, 0.00) * q2 * 2.2 + 11.0;
  return mix(0.5, abs(cloudNoise3(q1) * 2.0 - 1.0), seen.x) * share.x + (seen.y > 0.0 ? mix(0.5, abs(cloudNoise3(q2) * 2.0 - 1.0), seen.y) : 0.5) * share.y
    + (seen.z > 0.0 ? mix(0.5, abs(cloudNoise3(q3) * 2.0 - 1.0), seen.z) : 0.5) * share.z;
}
float cloudAt(vec2 at, float t, float fine, float lod) {
  if (t <= 0.0 || t >= 1.0) return 0.0;
  // Fog is not even inside. Seen from a street it comes by in banks with thin air between them, some tens of
  // metres across to a couple of hundred, drawn out of the layer by the wind that carries it; and a bank is not
  // the same bank a minute later. (Three sizes, each let go where a pixel is as wide as it is. They ride with the
  // layer's image, and turn over as it drifts.)
  float wispy = 1.0, sunk = 0.0;
  if (wisps > 0.0) {
    vec3 air = vec3(at.x / perMetre.x, t * volume.x * 1.6 + volume.w * 0.12, at.y / perMetre.y);
    vec3 shown = fine <= 0.0 ? vec3(1.0, 0.0, 0.0) : 1.0 - smoothstep(0.2, 0.6, cloudGrain / vec3(160.0, 60.0, 22.0));
    float banks = mix(0.5, cloudNoise3(mat3(0.36, -0.80, 0.48, 0.80, 0.00, -0.60, 0.48, 0.60, 0.64) * air / 160.0 + vec3(2.9, 6.1, 4.4)), shown.x) * 0.5
      + (shown.y > 0.0 ? mix(0.5, cloudNoise3(mat3(0.64, 0.60, -0.48, -0.60, 0.00, -0.80, 0.48, -0.80, -0.36) * air / 60.0 + vec3(8.3, 1.2, 5.7)), shown.y) : 0.5) * 0.32
      + (shown.z > 0.0 ? mix(0.5, cloudNoise3(mat3(0.00, 0.80, 0.60, -0.80, 0.36, -0.48, -0.60, -0.48, 0.64) * air / 22.0 + vec3(0.7, 9.6, 3.3)), shown.z) : 0.5) * 0.18;
    wispy = mix(1.0, 0.04 + 0.96 * smoothstep(0.4, 0.6, banks), wisps);
    // And a bank stands higher than the thin air beside it: the top of such a fog is humps and hollows, not a floor.
    sunk = 0.6 * wisps * (1.0 - smoothstep(0.38, 0.62, banks));
  }
  // A sky of heaps is not even: there is more cloud over one stretch of country than over the next, by tens of
  // kilometres. That is laid over the image, which repeats, so that no two of its repeats are alike.
  // (A tower, in a layer deeper than two kilometres.)
  float tower = clamp((volume.x - 2000.0) / 800.0, 0.0, 1.0);
  // (Towers less so. How tall a heap stands goes by how much cloud there is where it is, and a tower that stood a
  // third as tall over one stretch of country as over the next would be no tower there.)
  float broad = smoothstep(0.22, 0.8, cloudBroad(at));
  float more = mix(1.0, mix(0.3 + 1.35 * broad, 0.85 + 0.3 * broad, tower), volume.y);
  if (tower > 0.0) {
    // A tower does not stand plumb. The air it rises through is moving, faster higher up, and each tower is
    // carried over as it climbs, its own way and not in a straight line: its middle is a leaning, wandering line.
    vec2 ground = at / perMetre;
    vec2 lean = vec2(cloudNoise(ground / 6100.0 + 17.3), cloudNoise(ground / 6100.0 + 71.9)) - 0.5;
    vec2 wander = vec2(sin(t * 5.1 + 6.2831853 * cloudNoise(ground / 4300.0 + 3.7)), sin(t * 4.3 + 6.2831853 * cloudNoise(ground / 4300.0 + 29.1)));
    at -= tower * perMetre * (lean * 1100.0 * t * sqrt(t) + wander * 130.0 * smoothstep(0.0, 0.25, t));
  }
  if (lens > 0.0) {
    // A cloud that is a lens does not stand plumb either: what is over a place high in the layer is not what is
    // over it low down, by a different way in each stretch of sky. Without it the side of a gap is a wall.
    vec2 ground = at / perMetre;
    vec2 slant = vec2(cloudNoise(ground / 1300.0 + 41.3), cloudNoise(ground / 1300.0 + 87.9)) - 0.5;
    at += lens * perMetre * slant * volume.x * 1.1 * (t - 0.4);
  }
  at = cloudPlace(at);
  // Blurred over a quarter of the layer's depth, and for how broad the cloud is, over most of it.
  // And over one stretch the image is read as it lies, over the next turned a third of a right angle: a gap in it
  // would otherwise come round again every repeat, in a line, and looked along, the line is a lane of clear sky to
  // the horizon.
  float turned = smoothstep(0.42, 0.58, cloudNoise(at * 0.43 + 31.7));
  vec3 blurred = turned < 1.0 ? textureLod(soft, at, lod).rgb : vec3(0.0);
  if (turned > 0.0) blurred = mix(blurred, textureLod(soft, mat2(0.832, 0.555, -0.555, 0.832) * at + vec2(0.37, 0.11), lod).rgb, turned);
  float within = mix(blurred.b, blurred.r, 0.6) * more;
  // A heap is as tall as it is broad, more or less: a small puff is low and only a broad cloud reaches the top of the layer.
  // It comes up steeply from its edge and goes on rising to its middle: a dome, not a table. And its top is not one
  // dome but several, of different heights: each is the head of a thermal of its own, some hundreds of metres
  // across, and they do not all rise as far. A field of heaps all cut off level at the top of their layer is a
  // stack of plates.
  vec2 over = vec2(at.x / perMetre.x, at.y / perMetre.y) + vec2(volume.w * 0.6, 0.0);
  // (A tower has bigger heads.)
  over /= 1.0 + 0.6 * tower;
  float heads = cloudNoise(over / 520.0 + 7.7) * 0.62 + cloudNoise(mat2(0.6, 0.8, -0.8, 0.6) * over / 210.0 + 2.9) * 0.38;
  // And each head is itself turrets, a hundred metres and more across: domes, each the top of a ball, with a
  // crease where one meets the next. The top of a heap is a cauliflower, against the sky from wherever it is seen.
  // (One too small to be walked over or drawn is left out, and its place taken by what such come to on the whole.)
  float turrets = volume.y > 0.0 ? mix(0.6, cloudDomes(mat2(0.8, -0.6, 0.6, 0.8) * over / 170.0 + 4.1), 1.0 - smoothstep(0.1, 0.3, cloudGrain / (170.0 + 100.0 * tower))) : 0.6;
  // (Round: it rises faster from the edge than over the middle.)
  float inward = 1.0 - clamp((blurred.g * more - 0.05 + 0.02 * tower) / (0.9 - 0.2 * tower), 0.0, 1.0);
  // (A head is about as tall as it is broad. On a heap a kilometre deep that is half its height; on a tower five
  // kilometres deep it is a sixth, or its crown would be a row of spires. And towers are not all one height: one is
  // still climbing and its neighbour has reached the top, by stretches of country several kilometres across.)
  float crown = mix(1.0, 1800.0 / volume.x, tower), stage = mix(1.0, 0.6 + 0.4 * smoothstep(0.2, 0.75, cloudNoise(over / 2900.0 + 13.1)), tower);
  float tall = mix(1.0, (0.16 + 0.84 * (1.0 - pow(inward, 1.5))) * mix(0.5 + 0.62 * heads, 1.0 + 0.62 * crown * (heads - 0.6), tower) * stage, volume.y);
  tall = min(tall * mix(1.0, 1.0 + 0.44 * crown * (turrets - 0.6) + mix(0.004, 0.0, tower), volume.y), 1.0);
  // (A tower does not go straight up from its outline. Round its foot it is no taller than the heaps beside it, and
  // it climbs from there to its full height over half a kilometre in: it has a skirt, and tapers.)
  tall *= mix(1.0, 0.3 + 0.7 * smoothstep(0.42, 0.98, blurred.r * more), tower);
  float lid = 0.0, torn = 1.0;
  if (roll > 0.0) {
    // The top of a sheet is not level. It rolls, in swells a kilometre or two across with smaller ones on them: seen
    // from above with the sun low, each swell is lit along its crest and the hollow behind it is in its shade.
    vec2 ground = vec2(at.x / perMetre.x, at.y / perMetre.y) + vec2(volume.w * 0.6, 0.0);
    // (A sea, not a field of dunes: the swells are low for their length, none of them is a rounded peak with a
    // crease beside it, and no two sizes of them lie the same way. The smallest are let go where a pixel is as wide
    // as they are: far off they would only glitter.)
    float near = 1.0 - smoothstep(0.15, 0.5, cloudGrain / 240.0);
    float swells = cloudNoise(ground / 4200.0 + 12.4) * 0.42 + cloudNoise(mat2(0.8, -0.6, 0.6, 0.8) * ground / 1700.0 + 3.1) * 0.3
      + cloudNoise(mat2(0.6, 0.8, -0.8, 0.6) * ground / 640.0 + 8.6) * 0.18 + mix(0.5, cloudNoise(mat2(0.28, 0.96, -0.96, 0.28) * ground / 240.0 + 4.9), near) * 0.1;
    tall *= 1.0 - roll * 0.4 * (1.0 - smoothstep(0.2, 0.8, swells));
    // And it is not a skin drawn over those swells. It is cloud: it billows, in masses two or three hundred metres
    // across with lesser ones on them, which are not the same from one height to the next, so that a billow can
    // overhang; and between billows it is torn, thin enough there to see down into. Each size is let go where a
    // pixel is as wide as it is.
    vec3 place = vec3(ground.x, t * volume.x * 1.4, ground.y) + vec3(0.0, volume.w * 0.0004, 0.0);
    vec3 kept = 1.0 - smoothstep(0.2, 0.6, cloudGrain / vec3(280.0, 95.0, 34.0));
    float billow = mix(0.5, cloudNoise3(mat3(0.36, -0.80, 0.48, 0.80, 0.00, -0.60, 0.48, 0.60, 0.64) * place / 280.0 + vec3(5.1, 2.7, 9.4)), kept.x) * 0.52
      + mix(0.5, cloudNoise3(mat3(0.64, 0.60, -0.48, -0.60, 0.00, -0.80, 0.48, -0.80, -0.36) * place / 95.0 + vec3(1.3, 8.8, 4.2)), kept.y) * 0.32
      + mix(0.5, cloudNoise3(mat3(0.00, 0.80, 0.60, -0.80, 0.36, -0.48, -0.60, -0.48, 0.64) * place / 34.0 + vec3(7.7, 3.1, 0.6)), kept.z) * 0.16;
    lid = (billow - 0.5) * 0.6 * roll;
    // (Thin, not gone: what is seen down a gap is the cloud under it in shade, not the ground.)
    torn = mix(1.0, 0.25 + 0.75 * smoothstep(0.2, 0.52, billow), roll);
  }
  // Heaps stand on one level, where the rising air cools to its dew point, but not to the metre: the air under one
  // is a little damper than under the next, and a base is ragged with scud. A field of bases ruled dead level reads
  // as plates laid on glass.
  // (By a share of a shallow layer's depth, and by metres in a deep one: some sixty over a few kilometres and
  // twenty-five more over one, and no more however deep. Towers a kilometre apart do not stand on different floors.)
  float base = volume.y * (0.11 * cloudNoise(at * 2.9 + 4.3) + 0.05 * cloudNoise(at * 11.0 + 8.1)) * min(1.0, 545.0 / volume.x);
  t = (t - base) / (1.0 - base);
  if (t <= 0.0) return 0.0;
  // A tower is not a heap stretched tall, and it is not shaped as one. A heap is a lid over its image: so high over
  // each place. Stretched to five kilometres that is a cone with flutes down it, since whatever moves a lid up and
  // down cuts grooves in a steep side. A tower is shaped by how far inside it a place is, in metres, every way
  // at once: inside its outline, under a top that closes over as it climbs, above its base. Billows then move its
  // skin out and in by so many metres whichever way the skin faces, and a knob on its side is as round as one on
  // its crown.
  float towered = 0.0;
  if (tower > 0.0) {
    float up = t * volume.x, grown = more * stage;
    // Two things say whether a place is inside: its image's outline, and a hill over each cloud (the image blurred
    // broadly, highest where the cloud is broadest) of which less and less is left as the level rises. The level
    // starts at what the hill comes to at a cloud's outline, so a cloud draws in from its base up and is a heap:
    // begun lower, the hill is not met until half way up, and below that the cloud is a column with upright walls.
    float level = 0.24 + 0.6 * pow(t, 1.5);
    float fa = blurred.r * more - 0.42, fb = blurred.g * grown * (1.0 + 0.15 * (cloudHeads(over) - 0.5)) - level;
    float inside = -900.0;
    if (fa > 0.5 && fb > 0.1) inside = 900.0;
    else if (fa > -0.25) {
      // Neither is a distance: each rises steeply in one place and hardly at all in another, and a billow added
      // to it moves the skin a little where it is steep and tears pieces off where it is not. So each is divided
      // by how fast it rises (found from the image a little to the east and a little to the south), which makes
      // of it how far inside a place is, in metres; and the way it rises fastest is the way in.
      float by = 90.0;
      vec3 east = cloudSoft(at + vec2(by * perMetre.x, 0.0), lod), south = cloudSoft(at + vec2(0.0, by * perMetre.y), lod);
      float there = by / (1.0 + 0.6 * tower);
      float fe = east.g * grown * (1.0 + 0.15 * (cloudHeads(over + vec2(there, 0.0)) - 0.5)) - level;
      float fs = south.g * grown * (1.0 + 0.15 * (cloudHeads(over + vec2(0.0, there)) - 0.5)) - level;
      vec3 ga = vec3(east.r - blurred.r, 0.0, south.r - blurred.r) * more / by;
      vec3 gb = vec3(fe - fb, -0.9 * sqrt(t) * by / volume.x, fs - fb) / by;
      float la = max(length(ga), 0.0005), lb = max(length(gb), 0.00005);
      float da = fa / la, db = fb / lb;
      vec3 na = ga / la, nb = gb / lb;
      // (And any cloud of the image is at least a mound, rounded over, about as tall as it is broad: the small
      // heaps beside a great one and between them.)
      float slope = up / 500.0, lc = sqrt(1.0 + slope * slope), dc = (da - up * up / 1000.0) / lc;
      // The cloud is what is under the dome or the mound, and inside its outline: and its outline draws in as it
      // climbs, by a quarter of the climb, so that it stands on a base broader than its shoulders. Where one of
      // these takes over from another they are run together over some hundreds of metres, and the way in turns
      // from the one's to the other's as smoothly: met at an edge, the billows on either side would not match.
      float run = 300.0, part = clamp(0.5 + 0.5 * (db - dc) / run, 0.0, 1.0);
      float under = mix(dc, db, part) + run * part * (1.0 - part);
      vec3 way = mix((na - vec3(0.0, slope, 0.0)) / lc, nb, part);
      float walled = (da - 0.28 * up) / 1.038;
      part = clamp(0.5 + 0.5 * (under - walled) / run, 0.0, 1.0);
      inside = mix(under, walled, part) - run * part * (1.0 - part);
      way = mix(way, (na - vec3(0.0, 0.28, 0.0)) / 1.038, part);
      way /= max(length(way), 0.2);
      if (fine != 0.0) {
        // Billows. Each is read not where the place is but where the cloud's skin is nearest it (half the
        // way back toward the place): it is then the same nearly all the way along a line through the skin, and
        // moves the skin out or in without leaving a piece of cloud out in clear air or a hole inside. Read where
        // the place is, a billow that stands out further than it is broad is a blob of its own.
        // (Asked with a negative \`fine\`, it is the cloud with its largest billows only, as the light finds it:
        // a billow shades the one beside it, and without that the sunward side of a cloud is one white sheet.)
        vec3 place = vec3(at.x / perMetre.x, up, at.y / perMetre.y);
        vec3 q = (place - 0.5 * way * clamp(inside, -700.0, 700.0)) / 460.0 + vec3(0.0, volume.w * 0.0004, 0.0);
        vec3 seen = fine < 0.0 ? vec3(1.0, 0.0, 0.0) : 1.0 - smoothstep(0.2, 0.6, cloudGrain * vec3(1.0, 2.3, 5.06) / 460.0);
        // Under them, the surges that built the cloud: it swells and draws in over a kilometre or so.
        float swell = cloudNoise3(mat3(0.36, -0.80, 0.48, 0.80, 0.00, -0.60, 0.48, 0.60, 0.64) * (q * 0.37 + vec3(3.3, 0.0, 9.1)));
        // (Each size of billow is as much of the whole as it is broad. And none at the base, which is level.)
        inside += abs(fine) * smoothstep(0.0, 350.0, up) * (560.0 * (cloudKnobs(q, seen, vec3(0.62, 0.26, 0.12)) - 0.45) + 360.0 * (swell - 0.5));
      }
    }
    // Its base is level, where the rising air cools to its dew point: but not cut with a knife. It is ragged by
    // some tens of metres, and the cloud's sides turn in to meet it, as the underside of a cushion does.
    float lower = min(up - 50.0 * cloudNoise(vec2(at.x / perMetre.x, at.y / perMetre.y) / 190.0 + 5.9), volume.x - up), round = 150.0;
    inside = inside < round && lower < round ? round - length(max(vec2(round - inside, round - lower), 0.0)) : min(inside, lower);
    // Its skin is crisp where it is growing, which is toward its top, and in other places it thins away into the
    // air over a few hundred metres: old cloud, drying out.
    float old = fine > 0.0 ? smoothstep(0.5, 0.85, cloudNoise3(vec3(at.x / perMetre.x, up, at.y / perMetre.y) / 700.0 + 23.7)) * (1.0 - 0.6 * smoothstep(0.1, 0.6, t)) : 0.0;
    towered = smoothstep(0.0, mix(50.0, 220.0, old), inside);
    towered *= mix(1.0, towered, old);
    if (tower >= 1.0) return towered;
  }
  float n = 0.4;
  if (fine > 0.0) {
    // Billows push the skin of the cloud out in one place and in at another: knobs, at three sizes. There are more
    // of them toward the top, where a heap is all knobs, than at its level base.
    // A knob is taller than it is broad: it is air going up. (And it has to be: the skin is pushed sideways by far
    // more than up, and knobs as low as they are broad would be drawn out into shelves, one above another.)
    // (A tower's are bigger: each is a turret of it.)
    float knob = min(volume.x * 0.34, 300.0 + 160.0 * tower);
    vec3 q = vec3(at.x / perMetre.x, t * volume.x * 0.65, at.y / perMetre.y) / knob + vec3(0.0, volume.w * 0.0004, 0.0);
    // A knob smaller than a few pixels is not drawn: it would be a bristle on the cloud's edge, and it would
    // crawl as the eye moved. Its place is taken by what knobs of its size come to on the whole.
    vec3 seen = 1.0 - smoothstep(0.2, 0.6, cloudGrain * vec3(1.0, 2.3, 5.06) / knob);
    // Each size is rounded on top with a crease between one knob and the next, as a cauliflower is.
    // The noise is made on a grid of cubes, and it is level where it crosses each layer of them: laid square to the
    // sky, every cloud would have a shelf at each layer, like a pagoda. So each size of it is turned out of true,
    // each a different way.
    n = cloudKnobs(q, seen, vec3(0.5, 0.3, 0.2));
  }
  // A heap's top is as high as its breadth says. A tower's is knobbed besides: its sides are not walls but the tops
  // of the heaps round its foot, climbing, and a top that only its breadth shaped would be as smooth as a haystack.
  // Each knob lifts the top over it or lets it down, by as much as a few hundred metres, and one overhangs the next.
  t /= tall * (1.0 + tower * fine * 0.45 * (n - 0.4));
  if (t >= 1.0) return towered * tower;
  // Its foot is the image's own outline, firm; above that its sides lean in, as the image blurred does. (Shaped by
  // the outline all the way up, a heap is a plate with a wall round it and a dome set on top.)
  // (For so much of its height as a heap's foot is, in metres: a tower does not stand on a plinth.)
  within = mix(within, blurred.r * more, volume.y * smoothstep(0.0, 0.3 * mix(1.0, 1100.0 / volume.x, tower), t));
  // The middle of a tower is one rising column from its base to its crown. Whatever its skin does, that is never
  // cut through: a tower is not a cap balanced on a stalk, nor a head floating over its foot.
  float core = tower * smoothstep(0.5, 0.78, blurred.g * more);
  // Round, not pointed: it keeps most of its width to half its height and closes over quickly above that.
  // A level layer is cloud only where its image is half cloud or more, so the gaps in it stay open; a heap spreads
  // at its base to wherever there is any.
  // (A tower stands on its image's own outline, and no wider.)
  float least = mix(0.45, mix(0.15, 0.4, tower), volume.y), need = least + (0.92 - least) * (1.0 - sqrt(max(0.0, 1.0 - t * t))) * volume.y;
  // A lens: the least cloud there has to be over a place grows as the square of how far a level is from the
  // lens's middle, both ways. Thin cloud is then a sliver about that middle, thicker cloud reaches further up and
  // down from it, and only the thickest fills the layer: weak parts taper out before dense ones.
  need = mix(need, 0.1 + 2.0 * (t - 0.4) * (t - 0.4), lens);
  if (fine > 0.0) {
    // (A little less on a tower. A tower's sides slope more gently than a small heap's, so the same push moves its
    // skin further: far enough, and pieces of it float free.)
    float push = (n - 0.27) * fine * (0.35 + 0.75 * t * (1.0 - 0.3 * tower)) * (1.1 - 0.3 * tower) * smoothstep(0.02, 0.2, within) * (1.0 - 0.75 * fuzz);
    if (tower > 0.0) {
      // And a tower has shoulders: it swells out and draws in as it climbs, differently on each side, in tiers a
      // kilometre or so deep. Each is a surge of the air that built it, and the next one came up through it.
      vec3 tier = vec3(at.x / perMetre.x, t * tall * volume.x * 0.8, at.y / perMetre.y) / 1250.0 + vec3(3.3, volume.w * 0.0002, 9.1);
      float swell = abs(cloudNoise3(mat3(0.36, -0.80, 0.48, 0.80, 0.00, -0.60, 0.48, 0.60, 0.64) * tier) * 2.0 - 1.0);
      // (It draws in less low down than high up: a tower is broadest at its base.)
      float tiers = (swell - 0.38) * 0.42;
      push += tower * (tiers > 0.0 ? tiers : tiers * smoothstep(0.1, 0.6, t)) * smoothstep(0.03, 0.3, t) * smoothstep(0.02, 0.2, within);
      // Its skin is never pushed in through its core, nor out past the outline of its base: a tower overhangs
      // its foot by a knob's width, and is not a cap on a stalk.
      push = clamp(push, -0.5 * (1.0 - core), mix(push, need - least + 0.03, tower));
    }
    within += push;
  }
  // Its base is level and its edge there is firm; higher up the edge is softer. (A cloud that is not rising air
  // pushing out a skin, but a thin patch of cloud mixing into the clear air round it, has no firm edge anywhere: it
  // thins away from its middle, by its \`fuzz\`.)
  float edge = mix(mix(0.08, mix(0.24, 0.07, volume.y), t), 0.42, fuzz);
  // (It comes in over its lowest hundred and fifty metres at most, however deep the layer.)
  // (A layer between two and three kilometres deep is part heap and part tower.)
  return mix(smoothstep(need, need + edge, within) * smoothstep(0.0, min(mix(0.08, 0.13, volume.y), 150.0 / (volume.x * tall)), t) * (1.0 - smoothstep(1.0 - mix(min(0.12, 150.0 / (volume.x * tall)), 0.3, min(roll * 2.0, 1.0)), 1.0, t + lid + sunk)) * torn * wispy, towered, tower);
}
/**
 * A sheet of cloud read from its image so that the image is never seen twice. The image repeats, and a sheet reaches
 * tens of repeats each way: read as it lies, the same tuft stands in a row to the horizon. So the sky is cut into
 * squares smaller than a repeat, three times over, each cutting a third of a square off the last, and each square
 * reads the image from a place of its own. A place is mostly of the square it is nearest the middle of.
 * (The image is not turned: the strands of a cirrus all lie one way.)
 */
vec4 cloudSheetOf(sampler2D image, vec2 at, vec2 dx, vec2 dy) {
  vec4 sum = vec4(0.0);
  float whole = 0.0;
  for (int n = 0; n < 3; n++) {
    vec2 p = at * 1.31 + 0.17 + float(n) * vec2(0.3333, 0.6667), i = floor(p) + float(n) * 19.0, f = fract(p);
    float share = (1.0 - abs(2.0 * f.x - 1.0)) * (1.0 - abs(2.0 * f.y - 1.0));
    share = share * share * (3.0 - 2.0 * share);
    share *= share;
    sum += textureGrad(image, at + vec2(cloudHash(i), cloudHash(i + 31.7)), dx, dy) * share;
    whole += share;
  }
  return sum / max(whole, 1e-5);
}
// (How coarsely it is read is by how the place itself changes across a pixel, not by the jump at a square's edge.)
vec4 cloudSheet(vec2 at) { return cloudSheetOf(map, at, dFdx(at), dFdy(at)); }
${hazeOpticalDepth}
${mistOpticalDepth}
${mistDistance}
${thinAir}
${sunGlare}
/**
 * Strands of ice, at a place \`along\` and \`across\` the way they lie, in metres: how much more or less ice there
 * is there than the image says, about 1 on the whole. An image's pixel is tens of metres and a strand is finer, so
 * the strands are worked out here, at three widths; one finer than \`grain\` (what a pixel of the picture spans
 * across them, or what the trail has moved across them since it was last looked at) is left out. \`age\` is how far
 * the ice there has fallen, on the whole, from 0 just formed to 1 at the end of its fall.
 */
float iceStrands(float along, float across, float grain, float age) {
  float broad = cloudNoise(vec2(along / 1700.0, across / 230.0)), mid = cloudNoise(vec2(along / 950.0 + 3.1, across / 78.0 + 7.7)), thin = cloudNoise(vec2(along / 520.0 + 11.3, across / 27.0 + 1.9));
  // Ice spreads as it falls: a strand is as wide as the air has had time to stir it (its width squared grows with
  // its age). Fresh ice under its cell is in fine strands; older, they have run together into broader ones; at the
  // far end of a trail it is a veil with hardly a strand in it.
  float young = 1.0 - smoothstep(0.12, 0.5, age), middling = 1.0 - smoothstep(0.35, 0.85, age);
  // And strands are not of a width: over one stretch of sky most are broad, over the next most are fine.
  float which = cloudNoise(vec2(along, across) / 4100.0 + 5.5);
  vec3 share = vec3(0.28 + 0.22 * which, 0.4, 0.32 - 0.22 * which);
  share *= vec3(1.0 - smoothstep(80.0, 280.0, grain), middling * (1.0 - smoothstep(27.0, 94.0, grain)), young * (1.0 - smoothstep(9.0, 32.0, grain)));
  // (What strands are left where the finer ones have run together stand out a little the more for it, but less
  // than all of them did: old ice is soft.)
  float n = 0.5 + dot(vec3(broad, mid, thin) - 0.5, share) / sqrt(max(share.x + share.y + share.z, 0.3));
  float soft = mix(0.15, 0.24, age);
  return 2.0 * smoothstep(0.5 - soft, 0.5 + soft, n);
}
/**
 * How far along this line of sight the first solid thing is, where the scene's depth has been drawn: or no distance
 * at all. (\`aside\`: for the line of sight so many pixels from this one.)
 */
float solidAt(vec2 aside) {
  if (solidView.z < 0.5) return 1e9;
  vec2 uv = (gl_FragCoord.xy + aside) * solidView.xy;
  float depth = texture2D(solid, uv).r;
  bool reversed = solidView.w > 0.5;
  if (reversed ? depth <= 0.0 : depth >= 1.0) return 1e9;
  vec4 view = solidInverse * vec4(uv * 2.0 - 1.0, reversed ? depth : depth * 2.0 - 1.0, 1.0);
  return length(view.xyz / view.w);
}
void main() {
  // (In blocks of two pixels by two, one block in sixteen, set out so that no two near ones are in line. A block
  // is what a card works out together: how fast a thing changes from one pixel to the next is found inside it.)
  if (bandPart > 0.5 && (mod(floor(gl_FragCoord.x * 0.5) + 5.0 * floor(gl_FragCoord.y * 0.5), 16.0) < 1.0) != (bandPart < 1.5)) {
    discard;
    return;
  }
  vec4 cloud = cloudSheet(vUv);
  if (computed) {
    // Under a sky that is worked out, cloud is lit and not painted. Its image says how much of it there is; from
    // that comes how thick it is, how much its thick parts shade its thin ones, the silver of an edge with the sun
    // behind it, the light of the sky on it, and the haze it is seen through.
    vec3 dir = normalize(vDirection);
    float mu = dot(dir, sunDirection), low = clamp(1.0 - sunDirection.y * 3.2, 0.0, 1.0);
    if (volume.x > 0.0) {
      // A layer with depth: the line of sight is walked through it, from where it comes into the layer to where it
      // leaves: up from its base for an eye under it, down from its top for one over it, and from the eye itself
      // for one inside it. At each step there is so
      // much cloud; the light that reaches it has come through so much more on its way from the sun (Beer's law);
      // and what it sends on to the eye is dimmed by the cloud already passed. Light scattered many times in a
      // cloud goes much further than light scattered once, which is why a thick cloud is grey beneath and not
      // black: a second, slower falling-off stands for it (Wrenninge, Kulla and Lundqvist, Oz: The Great and
      // Volumetric, 2013).
      float depth = volume.x, sigma = volume.z, level = vEye.z;
      bool within = level > 0.0 && level < 1.0;
      float rise = abs(dir.y) > 1e-5 ? dir.y : 1e-5;
      // How far along the line of sight the layer begins and ends.
      float far = max(0.0, ((rise > 0.0 ? 0.0 : 1.0) - level) * depth / rise), ends = ((rise > 0.0 ? 1.0 : 0.0) - level) * depth / rise;
      // And it ends at the first solid thing, if that is nearer: the cloud behind a hillside is not seen, and only
      // the cloud before it lies over it.
      // (The depth is of a pixel's middle. Along the outline of a hill against the fog behind it, a pixel whose
      // middle is hill is part fog, and that part is drawn: with nothing to draw there it would be a notch of
      // bare sky in the outline. It is drawn as the fog its neighbours see.)
      float nearest = solidAt(vec2(0.0));
      if (solidView.z > 0.5 && nearest <= far) {
        vec4 beside = vec4(solidAt(vec2(-1.0, -1.0)), solidAt(vec2(1.0, -1.0)), solidAt(vec2(-1.0, 1.0)), solidAt(vec2(1.0, 1.0)));
        nearest = max(max(beside.x, beside.y), max(beside.z, beside.w));
      }
      ends = min(ends, nearest);
      if (ends <= far) discard;
      // Where it begins: the place on the image, and how far up the layer.
      vec2 from = vEye.xy + dir.xz * far * perMetre;
      float t0 = clamp(level + rise * far / depth, 0.0, 1.0);
      // More steps the more level the line of sight, which is then long: never so few that a step is a slab of cloud.
      // And more the deeper the layer: a step is a length of cloud, and a tower of it three kilometres tall walked
      // in the steps of a fair-weather heap has a furred edge.
      float deep = clamp(depth / 1100.0, 1.0, 2.4);
      // (And never so long a step that the walk can pass over the head of a heap between one step and the next:
      // some lines of sight would find it and their neighbours miss it, and the cloud's top would be fur.)
      float count = floor(mix(170.0, 56.0, smoothstep(0.1, 0.7, abs(dir.y))) * deep);
      int most = int(380.0 * deep), fineUntil = int(300.0 * deep);
      // (Seven times the layer's depth is as far as a line of sight goes through it before it has met cloud or left.
      // Not where the layer's top rolls: there a level line of sight passes over the hollows, through clear air that
      // is inside the layer, for kilometres before it meets the next swell, and cut short it would find no cloud
      // at all and show the ground.)
      // (And from high over a rolling top, looking almost level at where it meets the sky: the line of sight comes
      // down on the layer so slowly that in that length it has sunk less than the top's own relief, and has passed
      // over every hollow and met nothing. One line would find a crest and the next none, and the far edge of a fog
      // was a ragged strip of dashes with the sky behind it showing through. So the walk goes on until it has sunk
      // through the relief, which is the upper half of the layer at most, however far that is.)
      float sink = roll > 0.0 && dir.y < 0.0 ? min(0.85 * roll, 0.6) * depth / max(-dir.y, 0.0005) : 0.0;
      float path = min(ends - far, max(depth * (7.0 + 33.0 * roll), sink)), dt = path / count;
      float fine = exp(-far / 45000.0), spans = max(length(dFdx(dir)), length(dFdy(dir)));
      // How coarsely the image is read is by how much of it a pixel spans. Near the horizon a pixel spans far more
      // along the line of sight than across it, and the walk itself adds up along it, so it is read nearer the
      // shorter of the two: by the longer the far clouds are smeared into streaks, by the shorter alone they glitter.
      // (From inside the layer there is no sheet for a pixel to span: it is read by how far off each step is.)
      float across = log2(length(dFdx(from))), along = log2(length(dFdy(from))), pixels = float(textureSize(map, 0).x);
      float lod = within ? 0.0 : max(0.0, mix(min(across, along), max(across, along), 0.3) + log2(pixels));
      // Each line of sight starts a different part of a step in, so the steps are not seen as slices.
      float start = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      float clear = 1.0, edge = min(forward(mu, 0.72), 9.0), before = 0.0;
      // Light scattered a few times still leans the way it was going, less with each time (the same paper: each
      // time's lean is half the last). So cloud looked at toward the sun is brighter than the same cloud looked at
      // across it: the top of a fog glows under a low sun, and its swells stand out from their hollows.
      vec2 ahead = max(vec2(1.0), vec2(min(forward(mu, 0.36), 4.0), forward(mu, 0.18)));
      vec3 sum = vec3(0.0), own = vec3(0.0);
      float reached = 0.0;
      // Clear air is walked in long steps. Where a step finds cloud, it is taken back and the cloud walked in steps
      // a quarter as long, until three of them find none: the face of a cloud is where the eye sees how long a step is.
      float s = start * dt, stepped = dt;
      bool close = false;
      // An eye that is itself in cloud sees no face of it: there is nothing for a short step to draw finely, only
      // cloud to add up, and that is added up as well in steps an eighth of the length in which the cloud dims a
      // beam to a third. (Where the cloud is steep to look through, a quarter of a step is a fraction of that, and
      // every pixel of the picture walked its three hundred of them: some seconds of a graphics card's work for a
      // picture, which is more than it will always do.) Until the walk comes out into clear air: from there on a
      // face is a face.
      bool amid = false;
      int empty = 0;
      for (int i = 0; i < 920; i++) {
        if (s >= path || i >= most) break;
        vec3 off = dir * s;
        float t = t0 + off.y / depth;
        if (t > 1.0 || t < 0.0) break;
        vec2 at = from + off.xz * perMetre;
        cloudGrain = (far + s) * spans;
        if (within) lod = max(0.0, log2(max(s, 30.0) * spans * abs(perMetre.x) * pixels));
        float here = cloudAt(at, t, fine, lod);
        if (i == 0) amid = within && here > 0.002;
        else if (here <= 0.002) amid = false;
        // (Nor does a fog that is banks and thin air: a bank has no face, it thickens over metres, and a walk that
        // took short steps wherever there was any of it would take them all the way through, since there is some
        // of it everywhere.)
        if (!close && !amid && here > 0.002 && i < fineUntil && wisps <= 0.0) {
          close = true;
          empty = 0;
          // (All the way back, to where there was none: taken back part of the way, the walk begins again
          // already inside the cloud, by a different amount on each line of sight, and the cloud's edge is fur.)
          if (s > dt) { s -= dt; stepped = dt * 0.25; before = 0.0; continue; }
        }
        float d = 0.5 * (here + before);
        before = here;
        if (d > 0.002) {
          // Toward the sun, in strides that lengthen: how much cloud the light came through. Each step of the walk
          // strides a little differently (by the golden ratio, so no two near steps alike): with the same strides
          // everywhere, each would leave the cloud at its own height and the shade would come in terraces.
          // (Strides by the depth of the layer, but never longer than suit a heap a kilometre and a half deep: on a
          // tower, strides three times that step clean over its knobs, one line of sight finds a knob in the way of
          // the sun and the next does not, and its shaded side is speckled and streaked.)
          float between = 0.0, last = 0.0, shift = fract(start + float(i) * 0.61803399), span = roll > 0.0 ? clamp(0.4 * roll * depth / max(sunDirection.y, 0.02), depth, 6000.0) : min(depth, 1500.0);
          for (int j = 0; j < 6; j++) {
            // (The way is cut into six stretches, each longer than the last and the same on every line of sight,
            // and the cloud is asked about once in each, somewhere along it. Asked about at the end of stretches
            // whose own lengths changed from one line of sight to the next, the same cloud came to twice as much
            // on one as on its neighbour, and a cloud's shaded side was a screen of dots.)
            float stride = float(j) + shift, reach = span * (0.004 * stride + 0.03 * stride * stride), next = float(j + 1), upto = span * (0.004 * next + 0.03 * next * next);
            vec3 q = off + sunDirection * reach;
            between += cloudAt(from + q.xz * perMetre, t0 + q.y / depth, -fine, lod + 1.0) * (upto - last);
            last = upto;
          }
          // And away from the sun, in three longer strides: how much cloud the light has still to go through.
          float behind = 0.0;
          last = 0.0;
          for (int j = 0; j < 3; j++) {
            float stride = float(j) + shift, reach = span * (0.03 * stride + 0.07 * stride * stride), next = float(j + 1), upto = span * (0.03 * next + 0.07 * next * next);
            vec3 q = off - sunDirection * reach;
            behind += cloudAt(from + q.xz * perMetre, t0 + q.y / depth, -fine, lod + 1.0) * (upto - last);
            last = upto;
          }
          // And straight up, in three: how much cloud the light of the sky has to come down through. (That is not
          // how much lies toward the sun. On the side of a tower away from a low sun there is the whole tower
          // toward the sun and open sky overhead.)
          float over = 0.0;
          last = 0.0;
          for (int j = 0; j < 3; j++) {
            // (Straight up there is never more than the layer's own depth of cloud, however far the sun's light is followed.)
            float rise = min(depth, 1500.0), stride = float(j) + shift, reach = rise * (0.02 * stride + 0.1 * stride * stride), next = float(j + 1), upto = rise * (0.02 * next + 0.1 * next * next);
            over += cloudAt(at, t + reach / depth, -fine, lod + 1.0) * (upto - last);
            last = upto;
          }
          float sunward = between * sigma, lee = behind * sigma;
          // A rolling top under a low sun is in the shade of billows further toward the sun than the light is
          // followed, and of ones too small to be found in six strides. A billow's shade is as wide as the billow and
          // as long as its height over the sun's slope, so with the sun a degree up the shade lies in streaks along
          // the sun's way, eight or ten times as long as wide; with the sun seven degrees up it is no longer than
          // wide, and is what the strides find. (A crest has little cloud between it and the sun, and stays lit in any lane.)
          if (roll > 0.0 && sunDirection.y < 0.12 && sunDirection.y > -0.02) {
            float drawn = clamp(0.12 / max(sunDirection.y, 0.012), 1.0, 10.0);
            vec2 way = normalize(sunDirection.xz), ground = at / perMetre + vec2(volume.w * 0.6, 0.0), along = vec2(dot(ground, vec2(-way.y, way.x)), dot(ground, way) / drawn);
            // (A lane's edge is not ruled: it falls on billows, and wanders by a billow's width.)
            along.x += (mix(0.5, cloudNoise(mat2(0.8, -0.6, 0.6, 0.8) * ground / 310.0 + 13.9), 1.0 - smoothstep(0.2, 0.6, cloudGrain / 310.0)) - 0.5) * 240.0;
            vec2 seen = 1.0 - smoothstep(0.2, 0.6, cloudGrain / vec2(520.0, 190.0));
            float shade = mix(0.5, cloudNoise(along / 520.0 + 7.3), seen.x) * 0.62 + mix(0.5, cloudNoise(along / 190.0 + 2.9), seen.y) * 0.38;
            // (Down one lane the sun comes over low cloud and reaches into the hollows; down the next it is behind a
            // billow and reaches nothing but the crests.)
            sunward *= mix(1.0, 0.1 + 1.5 * smoothstep(0.22, 0.78, shade), min(roll * 2.0, 1.0) * smoothstep(1.0, 4.0, drawn));
          }
          float whole = sunward + lee, overhead = over * sigma;
          // A cloud is water, which takes up no light: all that goes in comes out, most of it after being scattered
          // many times. Light scattered so often has no direction left and soaks through the cloud as heat does
          // through a wall: of what falls on a cloud, 1 / (1 + k tau) comes out of its far side, tau being how much
          // cloud there is to cross, and the rest comes back out of the side it went in at (the two-stream solution
          // for a scatterer that absorbs nothing). Inside, the light falls off evenly between the two: as bright as
          // a white wall just inside the sunward face of a thick cloud, and half of what comes through just inside
          // its far one. That is why a heap is dazzling above and on its sunward side and grey beneath, and the
          // thicker it is, the darker its base.
          // (k is 0.09 for a level sheet of droplets, which throw light forward. A heap is not a sheet: light leaks
          // from its sides on the way down, and less reaches its base, so its k is nearer twice that. And its sunward
          // face has the rest of the cloud behind it and to every side, whatever lies straight behind.)
          float k = mix(0.09, 0.17, volume.y), backed = lee + 4.0 * volume.y * exp(-0.5 * sunward);
          float soak = (1.0 + 2.0 * k * backed) / (2.0 * (1.0 + k * (sunward + backed)));
          // Cloud too thin to have scattered the light more than once has only that once: little of it sideways,
          // and a great deal nearly straight on, which is the silver edge of a cloud with the sun behind it.
          float thick = whole / (whole + 1.5);
          // That is the light far inside. What the eye sees is the skin of the cloud, and most of the light coming
          // out of a skin has been scattered only a few times: it remembers where the sun is, and a knob in the sun
          // stands out from the crease beside it. Light scattered n times goes on as if through less cloud, and
          // there is less of it (Wrenninge, Kulla and Lundqvist, Oz: The Great and Volumetric, 2013): three such,
          // through all the cloud there is, a third of it and a twelfth.
          float few = 0.45 * exp(-sunward) * ahead.x + 0.3 * exp(-sunward * 0.29) * ahead.y + 0.25 * exp(-sunward * 0.083);
          // Three lights: the sun scattered once, a few times and many times; the sky, of which the top of a cloud
          // sees all and its base little; and the ground under it, which is in the sun.
          // (The sunward face of a thick cloud is the brightest thing under the sky: brighter than a white wall on
          // the ground, which the sun strikes aslant and through more air.)
          // (The level top of a sheet under a high sun is as bright as a white wall laid flat there, and no brighter:
          // all the sun's light on a square metre of it, sent back up evenly. What is added up below comes to
          // twice that, which is the sunward face of a heap and a top looked along toward a low sun, where
          // droplets throw the light on forward. Twice a wall under a high sun leaves the blue sky over a fog
          // nearly black beside it, and the fog all sun and none of the sky's blue in its hollows.)
          // (Its top: where most of the cloud is behind the light and not before it. What comes out of its base
          // has soaked down through all of it, and is no more than a sheet lets through as it is.)
          vec3 sun = cloudSun * 0.8 * mix(1.0, LEVEL_TOP, smoothstep(0.1, 0.5, sunDirection.y) * min(roll * 2.0, 1.0) * smoothstep(0.3, 0.8, lee / max(whole, 0.001)));
          vec3 shine = sun * ((0.2 + 0.1 * edge) * exp(-sunward) + (0.65 * few + 0.41 * soak) * thick)
            // (Down in a hollow of a rolling top the swells round it hide the horizon, and it has only the sky overhead:
            // at sunset its crests are in the gold of the horizon and its hollows in the blue of the zenith.)
            // (And a rolling top lies level under the sky: the light from round the horizon strikes it aslant, and it
            // has half of it at most. The sky lights it from above only, where it lights a heap from every side, so
            // what cloud is over a place in it shades that place the more.)
            + mix(above, overheadSky, min(roll * 2.0, 1.0) * (0.5 + 0.5 * clamp((1.0 - t) / max(0.4 * roll, 0.01), 0.0, 1.0))) * mix(0.3, 1.0, t) / (1.0 + mix(0.05, 0.35, min(roll * 2.0, 1.0)) * overhead)
            + (sun * max(sunDirection.y, 0.0) * 0.5 + above * 0.5) * 0.16 * (1.0 - t) * (1.0 - t);
          // And the lamps of a town under it. Their light comes in at the base and soaks up through the layer as
          // the sun's soaks down: all of it is at the base, and at the top what a sheet so thick lets through.
          // Under the cloud a town's sky is a low ceiling the colour of its lamps; over it there is a dim patch
          // where the town is, dimmer the thicker the cloud, and none at all over the sea.
          if (glowRegion.w > 0.0) {
            vec2 across = (cameraPosition.xz + dir.xz * (far + s) - glowRegion.xy) / (2.0 * glowRegion.z) + 0.5, inside = smoothstep(0.0, 0.06, across) * smoothstep(0.0, 0.06, 1.0 - across);
            vec3 lamps = texture2D(glowMap, across).rgb;
            float under = sigma * depth * t;
            shine += lamps * lamps * glowRegion.w * inside.x * inside.y * 0.3183 * (1.0 + 2.0 * k * overhead) / (2.0 * (1.0 + k * (overhead + under)));
          }
          // And the towns around light the base of all of it alike, in their lamps' colour.
          shine += townUnder * (1.0 + 2.0 * k * overhead) / (2.0 * (1.0 + k * (overhead + sigma * depth * t)));
          float taken = 1.0 - exp(-d * sigma * stepped);
          sum += clear * taken * shine;
          reached += clear * taken * (far + s);
          own += clear * taken * pow(textureLod(map, cloudPlace(at), lod + 1.0).rgb, vec3(2.2));
          clear *= 1.0 - taken;
          if (clear < 0.02) break;
        }
        if (close) {
          empty = here > 0.002 ? 0 : empty + 1;
          if (empty >= 3 || i >= fineUntil) close = false;
        }
        stepped = close ? dt * 0.25 : amid ? max(dt * 0.25, min(dt, 0.12 / sigma)) : dt;
        s += stepped;
      }
      float solid = 1.0 - clear;
      // The image's own colours are its kind's: the slate of a storm, the slow swells of an overcast. They tint the
      // cloud: lightly where it is heaped, since a heap's shading is worked out now and not painted, and more where
      // it is a level layer, whose underside shows only what is painted.
      // (From beneath. The top of a sheet is not the grey of its underside: seen from above it is as white as any
      // cloud in the same light.)
      vec3 color = sum / max(solid, 1e-4) * mix(vec3(1.0), own / max(solid, 1e-4), mix(0.6, 0.0, volume.y) * smoothstep(-0.02, 0.05, dir.y));
      vec3 haze = texture2D(skyPicture, vec2(atan(dir.z, dir.x) / 6.2831853 + 0.5, asin(0.02) / 3.14159265 + 0.5)).rgb;
      // (Toward the horizon a layer seen from outside it thins into the air. From inside it there is no such edge.)
      // (Nor from above it. Looked down on, a layer is a floor that goes on to the horizon, paling into the air as
      // it goes: thinned there, it would show the ground through its far edge, as a dark line under the sky.)
      bool beneath = !within && dir.y > 0.0;
      if (beneath) solid *= smoothstep(0.012, 0.06, dir.y);
      float veil = beneath ? horizon.a * (1.0 - smoothstep(0.012, 0.09, dir.y)) : 0.0;
      // Far cloud is seen through a great deal of air, and goes the colour of the sky at the horizon: the far edge
      // of a field of heaps is lost in it, which is what says the sky goes on.
      // (As far off as the cloud that is seen is, which is not where the line of sight came into the layer: across a
      // rolling top that can be kilometres before. And through the scene's own haze as well as the clear air: a
      // scene's cloud is in the same air as its hills.)
      float away = solid > 1e-4 ? reached / solid : far;
      // (The haze has its tint, as it has over a hill; the clear air has none.)
      float murk = hazeAir.x > 0.0 ? hazeOpticalDepth(cameraPosition, cameraPosition + dir * away, hazeAir.x, hazeAir.y) : 0.0;
      // (And through the mist over a layer, its own or another's: the far reaches of a fog seen from just over it
      // are veiled in what it thins into.)
      // (Mist is not dust: it is thin cloud, and half the colour of cloud in this light.)
      float damp = mistOpticalDepth(cameraPosition, cameraPosition + dir * away, mistAir);
      color = mix(haze, color, exp(-away * thinAir(cameraPosition.y, cameraPosition.y + dir.y * away) / clearRange));
      // (And the mist is itself seen through the air between, as the cloud under it is. Looked at almost level
      // from high over a fog, all the mist in the way is hundreds of kilometres off, where the line of sight comes
      // down to it at last: with its own colour there, the fog's far edge was a bright band ruled under a darker
      // sky. From just over the fog the mist is about the eye, and is seen as it is.)
      float off = mistDistance(cameraPosition, dir, damp, mistAir);
      vec3 mistShown = mix(haze, mix(haze, mistLight, 0.5), exp(-off * thinAir(cameraPosition.y, cameraPosition.y + dir.y * off) / clearRange));
      vec3 shown = mix(mix(haze * hazeTint, mistShown, damp / max(murk + damp, 1e-6)), color, exp(-murk - damp));
      // (And the glare round a low sun is in that same air, in front of the far cloud as it is in front of the
      // sky. Looked down on, a layer lost in the air has the glare the sky has there, by as much as it is lost:
      // without it the sun's glow ended on a ruled line where the far fog began, as on a sea.)
      if (glareSun.a > 0.0 && !within && dir.y < 0.0) shown += glareSun.a * sunGlare(max(dot(dir, normalize(glareDirection)), 0.0), skyPast(dir.y, cameraPosition.y, glareHaze, mistAir), glareSun.rgb)
        * smoothstep(-0.02, 0.02, dir.y) * (1.0 - exp(-murk - damp - away * thinAir(cameraPosition.y, cameraPosition.y + dir.y * away) / clearRange));
      // (All a cloud has at night is the night's own light: the sky's, the moon's and the towns' on its base. An eye
      // among lamps sees less of that, as it does of the sky between the clouds: it is all seen by day and in the dark.)
      // And the light of the scene's towns, and of the lamps near the eye, is in the air in front of a cloud as it is
      // in front of a hill and of the sky: without it a lit, hazy street had a dark lid of cloud ruled off above the
      // pale far ground. (A town's light comes back bluer from the air overhead and as it was along the horizon, as
      // the sky has it: townAir.)
      gl_FragColor = vec4(shown * skySeen + constructive3dDomeBefore(dir, away) * townAir(dir.y) * constructive3dFogTint * hazeWispsAlong(cameraPosition, dir, away, layerLampWisps) + constructive3dFogGlow(dir, away, 1.0) * constructive3dFogTint * townAir(dir.y) + layerLampGlow(cameraPosition, dir, away), min(1.0, solid + veil) * opacity);
      if (transformSky) {
        #include <tonemapping_fragment>
      }
      #include <colorspace_fragment>
      return;
    }
    float far = length(vDirection), fine = exp(-far / 30000.0), tau, shade;
    if (trail.z > 0.0 && dir.y != 0.0) {
      // A sheet of falling ice. Its image is where the ice forms, at the sheet's own height. From there it falls,
      // and the wind under it is slower, so ice that has fallen a share f of its whole fall lies f squared of the
      // whole trail upwind of where it formed, and lower by f of the fall. The line of sight is followed down
      // through the fall, and at each height asks the image whether ice formed where this ice would have come
      // from. Seen from underneath a cell of ice is then a tuft with a tail (dense under the cell, where the ice
      // has hardly moved, and drawn out finer and finer); seen from the side the tail hangs and hooks, because
      // its far end is lower than its head.
      vec2 dx = dFdx(vUv), dy = dFdy(vUv);
      vec2 whole = trail.xy / perMetre, lie = whole / max(length(whole), 1e-3), here = vUv / perMetre, dxm = dx / perMetre, dym = dy / perMetre;
      // (From over the sheet as from under it: the ice hangs below where it formed, and the line of sight meets it
      // after the sheet and not before.)
      vec2 slope = -dir.xz / (dir.y > 0.0 ? max(dir.y, 0.06) : min(dir.y, -0.06)) * trail.z * perMetre;
      // (The strands wave a little, all together.)
      float bend = (cloudNoise(here / 3100.0) - 0.5) * 520.0 + (cloudNoise(here / 1300.0 + 9.0) - 0.5) * 160.0;
      float sum = 0.0, all = 0.0, combed = 0.0, old = 0.0, reach = length(trail.xy);
      vec2 runs = vec2(0.0);
      // (Not every stretch of sky has the same wind under it: trails are longer in one and shorter in the next.)
      float longer = 0.55 + 0.9 * cloudNoise(here / 5200.0 + 3.3);
      for (int i = 0; i < 40; i++) {
        float fallen = (float(i) + 0.5) / 40.0, left = sqrt(fallen) * pow(1.0 - fallen, 0.7);
        float turn = -trail.w * fallen, c = cos(turn), s = sin(turn);
        vec2 turned = vec2(c * trail.x - s * trail.y, s * trail.x + c * trail.y) * longer, drawn = turned * fallen * fallen;
        // (The further it has fallen the further apart on the trail two steps are, and the image is read no
        // finer than that: a trail is then smooth to its end, not a row of copies of its head. Ice that has
        // fallen far has spread, too.)
        float wide = max(2.0 * fallen * reach * longer, length(slope)) / 40.0;
        float there = left * cloudSheetOf(ice, vUv + slope * fallen - drawn, dx + vec2(wide, 0.0), dy + vec2(0.0, wide)).a;
        sum += there;
        all += left;
        // Which way the trail is seen to run where this ice is: on along the trail, and down.
        runs += there * (2.0 * fallen * turned - trail.w * fallen * fallen * vec2(-turned.y, turned.x) - slope) / perMetre;
        combed += there * smoothstep(0.08, 0.4, fallen);
        old += there * fallen;
      }
      // Ice that has been drawn out is in strands, finer than the image can hold, which lie the way the trail is
      // seen to run. (Under the cell that makes it the ice is a tuft.) A pattern of strands cannot be turned a
      // little without all of it sliding, so there are thirty-two of them, each lying its own way, and a place
      // has the two that lie nearest the way its trail runs.
      // Strands lie the way the ice is seen to run, and under a cell, where it has hardly begun to fall, it runs no
      // way in particular: the way found there turns right round within a few pixels, and strands laid by it would
      // be scribbles. They are left out where the way is not steady from one pixel to the next.
      vec2 twice = vec2(runs.x * runs.x - runs.y * runs.y, 2.0 * runs.x * runs.y) / max(dot(runs, runs), 1e-12);
      float steady = 1.0 - smoothstep(0.06, 0.3, length(fwidth(twice)));
      if (sum > 1e-4) {
        float way = mod(atan(runs.y, runs.x), 3.14159265) / 3.14159265 * 32.0, first = floor(way);
        vec2 both = vec2(0.0);
        for (int n = 0; n < 2; n++) {
          float which = mod(first + float(n), 32.0), angle = which * 3.14159265 / 32.0;
          vec2 along = vec2(cos(angle), sin(angle)), over = vec2(-along.y, along.x);
          both[n] = iceStrands(dot(here, along) + which * 371.7, dot(here, over) + bend + which * 53.1, max(abs(dot(dxm, over)), abs(dot(dym, over))), old / sum);
        }
        // (A fifth of the ice is not in any strand: it is the haze of ice the strands are seen in, and between two
        // strands the sky is never quite clear.)
        sum *= mix(1.0, mix(both.x, both.y, smoothstep(0.0, 1.0, way - first)), 0.8 * steady * combed / sum);
      }
      // Level cloud is looked through at a slant, and is the thicker for it.
      float straight = ICE_STOPS * stops * sum / all;
      tau = straight / max(abs(dir.y), 0.22);
      shade = 1.0 - exp(-straight * 0.7);
    } else {
      // The image is coarse. Billows finer than it break up its edges and heap up its middle, less and less with distance.
      vec2 at = vUv * billowScale;
      // (Thin cloud is not billows with firm edges, and is left as its image has it.)
      float dense = min(stops, 1.0);
      float lumps = billows(at), amount = clamp(cloud.a + (lumps - 0.5) * 2.6 * cloud.a * (1.0 - cloud.a) * 4.0 * fine * dense, 0.0, 1.0);
      amount = mix(amount, smoothstep(0.3, 0.7, amount), 0.8 * fine * dense);
      tau = amount * 5.0 * stops * (0.65 + 0.7 * mix(0.5, billows(at * 0.5 + 11.0), fine * dense));
      shade = cloudSheet(vUv + toSun * (0.3 + 1.2 * low)).a * 0.6 + cloudSheet(vUv + toSun * (0.72 + 2.9 * low)).a * 0.4;
      shade = clamp(shade + (billows(at + toSun * billowScale * 0.4) - lumps) * 1.6 * fine, 0.0, 1.0);
    }
    // Light that has soaked down through the cloud, against light that strikes it from the side.
    float through = 1.0 / (1.0 + tau * 0.55), lit = mix(through * (1.0 - 0.45 * shade), exp(-shade * 2.3), low);
    // The image's own colours are its kind's: white cumulus, the slate of a storm.
    vec3 own = pow(cloud.rgb, vec3(2.2));
    float edge = min(forward(mu, 0.72), 6.5);
    vec3 color = (cloudSun * (0.72 + 0.08 * edge) * (0.22 + 0.78 * lit) + above * mix(0.7, 1.2, through)) * mix(vec3(1.0), own, 0.85);
    // Far cloud is seen through a great deal of air, and goes the colour of the sky at the horizon.
    vec3 haze = texture2D(skyPicture, vec2(atan(dir.z, dir.x) / 6.2831853 + 0.5, asin(0.02) / 3.14159265 + 0.5)).rgb;
    // (A sheet with no depth is high cloud, seen through thinner air than the heaps under it: it keeps itself
    // over 1.6 times the distance.)
    float clear = exp(-far * thinAir(cameraPosition.y, cameraPosition.y + vDirection.y) / (clearRange * 1.6));
    float murk = hazeAir.x > 0.0 ? hazeOpticalDepth(cameraPosition, cameraPosition + vDirection, hazeAir.x, hazeAir.y) : 0.0;
    float damp = mistOpticalDepth(cameraPosition, cameraPosition + vDirection, mistAir);
    float solid = (1.0 - exp(-tau * 1.4)) * smoothstep(0.012, 0.06, abs(dir.y));
    float veil = horizon.a * (1.0 - smoothstep(0.012, 0.09, abs(dir.y)));
    gl_FragColor = vec4(mix(mix(haze * hazeTint, mix(haze, mistLight, 0.5), damp / max(murk + damp, 1e-6)), mix(haze, color, clear), exp(-murk - damp)) * skySeen + constructive3dDomeBefore(dir, far) * townAir(dir.y) * constructive3dFogTint * hazeWispsAlong(cameraPosition, dir, far, layerLampWisps) + constructive3dFogGlow(dir, far, 1.0) * constructive3dFogTint * townAir(dir.y) + layerLampGlow(cameraPosition, dir, far), min(1.0, solid + veil) * opacity);
    if (transformSky) {
      #include <tonemapping_fragment>
    }
    #include <colorspace_fragment>
    return;
  }
  // It thins away toward the horizon, as cloud seen through more and more air does.
  float fade = smoothstep(0.015, 0.16, abs(normalize(vDirection).y));
  // To nothing, or to what the mesh says it is at the horizon: one colour, as solid as its fourth number.
  float near = cloud.a * fade, far = horizon.a * (1.0 - fade), solid = near + far;
  gl_FragColor = vec4((cloud.rgb * near + horizon.rgb * far) / max(solid, 1e-5) * light, solid * opacity);
  if (transformSky) {
    gl_FragColor.rgb = pow(gl_FragColor.rgb, vec3(2.2));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
}`;
const skyMaterials = new WeakMap<object, ShaderMaterial>();
/** What a mesh in the sky is at the horizon: a colour and how solid, each from 0 to 1. Nothing where it does not say. */
const skyHorizon = (value: Record<string, unknown>): [number, number, number, number] => {
  const { horizon } = value;
  return Array.isArray(horizon) && horizon.length === 4 && horizon.every(part => typeof part === 'number' && part >= 0 && part <= 1)
    ? horizon as [number, number, number, number] : [0, 0, 0, 0];
};
/** What the sky is lit by, which the scene keeps up to date for whatever is drawn in it. */
export interface SkyLight {
  readonly light: Color;
  transform: boolean;
  /** A sky that is worked out: its picture, where its sun is, and the sun and the sky as they light a cloud. */
  readonly computed?: {
    readonly picture: Texture; readonly sunDirection: Vector3; readonly cloudSun: Color; readonly above: Color; readonly overhead?: Color; /** The light of the towns around on a cloud's base. */ readonly town?: Color; readonly haze?: readonly [number, number, number, number, number];
    /** The sun as it lights a cloud at a height (scene units), written into the colour given: a layer is lit by the sun at its own height. */
    readonly cloudSunAt?: (height: number, target: Color) => Color;
    /** Where the light on a cloud at a height comes from: the sun's place, or the moon's once the moon is its light. */
    readonly sunDirectionAt?: (height: number, target: Vector3) => Vector3;
    /** How far off a heap of cloud has lost all but a third or so of itself to the air between, in scene units: 24,000 where it is not said. A sheet with no depth keeps itself 1.6 times as far. */
    readonly clear?: number;
    /** The sun as the sky draws its glare: where it is, its colour, whether it is drawn (1 or 0) and the scene's haze in its way. A layer looked down on draws the same glare over as much of itself as is lost in the air. */
    readonly glare?: { readonly direction: Vector3; readonly color: Vector3; readonly visible: () => number; readonly haze: Vector2 };
  };
}

const softenedImages = new WeakMap<object, Map<string, DataTexture>>();
/**
 * How much of a sky's image is cloud, blurred over two widths (in its pixels), as an image of its own: the first in
 * its red, the second in its green, and barely blurred in its blue. A volume of cloud is shaped by these, and the blur has to be a true one, round
 * and smooth (a Gaussian): the image read coarsely instead is squares, and a cloud shaped by squares has straight
 * sides that line up down the sky.
 */
function softened(image: { width: number; height: number; pixels: ArrayLike<number>; repeat?: unknown }, first: number, second: number): DataTexture {
  const key = `${Math.round(first * 4)} ${Math.round(second * 4)}`;
  let made = softenedImages.get(image);
  if (!made) softenedImages.set(image, made = new Map());
  const found = made.get(key);
  if (found) return found;
  const { width, height } = image, wraps = image.repeat === true, count = width * height;
  const cover = new Float32Array(count);
  for (let i = 0; i < count; i++) cover[i] = image.pixels[i * 4 + 3] / 255;
  const blur = (wide: number): Float32Array => {
    // A blur over a width W is a Gaussian of deviation 0.4 W, near enough.
    const sigma = Math.max(0.5, wide * 0.4), reach = Math.ceil(sigma * 3), weights = new Float32Array(reach * 2 + 1);
    let total = 0;
    for (let k = -reach; k <= reach; k++) total += weights[k + reach] = Math.exp(-(k * k) / (2 * sigma * sigma));
    const pass = (from: Float32Array, along: boolean): Float32Array => {
      const to = new Float32Array(count), size = along ? width : height;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          let sum = 0;
          for (let k = -reach; k <= reach; k++) {
            let at = (along ? x : y) + k;
            at = wraps ? ((at % size) + size) % size : Math.max(0, Math.min(size - 1, at));
            sum += weights[k + reach] * from[along ? y * width + at : at * width + x];
          }
          to[y * width + x] = sum / total;
        }
      }
      return to;
    };
    return pass(pass(cover, true), false);
  };
  // And over three of its own pixels, which are otherwise seen as squares on the side of a near cloud.
  // (Kept finely, not as one of 256 steps: a cloud's shape is found from how fast these rise from place to place,
  // and the broad one rises by three such steps in a hundred metres. In steps, the side of a cloud is facets.)
  const one = blur(first), two = blur(second), three = blur(3), pixels = new Uint16Array(count * 4), whole = DataUtils.toHalfFloat(1);
  for (let i = 0; i < count; i++) {
    pixels[i * 4] = DataUtils.toHalfFloat(one[i]);
    pixels[i * 4 + 1] = DataUtils.toHalfFloat(two[i]);
    pixels[i * 4 + 2] = DataUtils.toHalfFloat(three[i]);
    pixels[i * 4 + 3] = whole;
  }
  const texture = new DataTexture(pixels, width, height, RGBAFormat, HalfFloatType);
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  if (wraps) texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.userData.constructive3dImage = true;
  texture.needsUpdate = true;
  made.set(key, texture);
  return texture;
}

/**
 * A mesh marked `sky` is drawn in the sky: where it is from the camera but behind everything else, by its image
 * alone (its colours, and its alpha as how much of it is there), lit by the time of day, casting no shadow. Toward
 * the horizon its image thins away: to nothing, or to its `horizon`, a colour and how solid.
 */
type SkyImage = { width: number; height: number; pixels: ArrayLike<number>; repeat?: unknown };
const skyTextures = new WeakMap<object, DataTexture>();
const glowTextures = new WeakMap<object, DataTexture>();
/** The picture of the light under a layer, as a texture: read smoothly, and not repeated. */
function glowTexture(image: { width: number; height: number; pixels: ArrayLike<number> }): DataTexture {
  let map = glowTextures.get(image);
  if (map) return map;
  map = new DataTexture(Uint8Array.from(image.pixels), image.width, image.height);
  map.minFilter = map.magFilter = LinearFilter;
  map.needsUpdate = true;
  glowTextures.set(image, map);
  return map;
}

function skyTexture(image: SkyImage): DataTexture {
  let map = skyTextures.get(image);
  if (map) return map;
  // Its bytes are drawn as they are: the sky's own colours are written the same way.
  map = new DataTexture(Uint8Array.from(image.pixels), image.width, image.height);
  map.generateMipmaps = true;
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  if (image.repeat === true) map.wrapS = map.wrapT = RepeatWrapping;
  map.userData.constructive3dImage = true;
  map.needsUpdate = true;
  skyTextures.set(image, map);
  return map;
}

/**
 * What the sky's shader knows of cloud, without the picture it makes of it: how much cloud there is at a place in a
 * layer (`cloudAt`) and on a sheet (`cloudSheetOf`). What works out the shade clouds cast is made of it, so the
 * shade on the ground is the shade of the cloud that is drawn.
 */
export const skyCloudFunctions = skyFragment.slice(0, skyFragment.indexOf('\nvoid main() {'));
/**
 * A layer as it is drawn: with the light that is in the air before it, of the scene's far towns (`domeBeforeGlow`, `townAirShader`)
 * and of the lamps near the eye in the haze (`lampGlowShader`), which what only reads a layer's cloud (its shadow,
 * its cut) has no use for.
 */
const layerFragment = skyFragment.replace('\nvoid main() {', `\n${domeBeforeGlow}\n${fogGlowShader('constructive3dFog')}\nuniform vec3 constructive3dFogTint;\n${townAirShader}\n${hazeWisps}\n${lampGlowShader('layerLamp', 'layerLampGlow')}\nvoid main() {`);
/** No towns and no lamps: what a layer has until a scene gives it its own (`userData.constructive3dAirGlow`). */
const noLamps = { domeAt: Array.from({ length: LIGHT_DOMES }, () => new Vector4(0, 0, 0, 1)), domeLight: Array.from({ length: LIGHT_DOMES }, () => new Vector3()), at: Array.from({ length: LAMP_GLOWS }, () => new Vector4()), light: Array.from({ length: LAMP_GLOWS }, () => new Vector4(0, 0, 0, 1)), aim: Array.from({ length: LAMP_GLOWS }, () => new Vector4(0, -1, 0, -2)) };
/** The far towns that light the air over them and the lamps that light the haze about them, as a scene shares them with its layers of cloud. */
export interface LayerLamps { readonly domeAt: { value: Vector4[] }; readonly domeLight: { value: Vector3[] }; readonly domeThins: { value: number }; readonly domeHigh?: { value: number }; readonly fogMap?: { value: Texture | null }; readonly fogBox?: { value: Vector4 }; readonly fogLight?: { value: Vector3 }; readonly fogAir?: { value: Vector2 }; readonly fogTint?: Vector3; readonly at: { value: Vector4[] }; readonly light: { value: Vector4[] }; readonly aim: { value: Vector4[] }; readonly air: { value: number }; readonly thins: { value: number }; readonly wisps?: { value: Vector2 } }

/**
 * Before a picture, the layers of the sky are put in the order they are drawn for where the eye is. Under them
 * all, they come before everything else and the higher first: cirrus is behind the heaps under it. A layer the eye
 * is over comes after everything else, and of two the lower first: it is in front of the ground, and behind the
 * layer over it. One the eye is inside comes last of all.
 */
export function orderSky(scene: Object3D, eye: number): void {
  scene.traverse(object => {
    const layer = object.userData.constructive3dLayer as { base: number; top: number } | undefined;
    if (!layer) return;
    const lifted = object.matrixWorld.elements[13], base = layer.base + lifted, top = layer.top + lifted;
    object.renderOrder = eye > base && eye < top ? 2e9 : eye >= top ? 1e9 + Math.max(0, top) : -1e9 - Math.max(0, top);
  });
}

/**
 * The mist there is over a scene's cloud: the lowest layer's that has any, since that is the fog or the sheet a
 * scene is looked at across. It is kept on the scene for whatever is drawn in it. \`userData.constructive3dMist\`:
 * the height of that layer's top, how much the mist scatters in a metre there, and the height over which it thins;
 * all nothing where no layer has any. And \`userData.constructive3dMistLight\`: the mist's own colour in the light
 * there is, which is thin cloud's: the sun's on it at that height and the sky's from over it.
 */
export function skyMist(scene: Object3D): Vector3 {
  const mist = (scene.userData.constructive3dMist ??= new Vector3()) as Vector3, light = (scene.userData.constructive3dMistLight ??= new Color()) as Color;
  let lowest = Infinity;
  mist.set(0, 0, 0);
  scene.traverse(object => {
    const layer = object.userData.constructive3dLayer as { top: number; mist?: readonly [number, number] } | undefined;
    if (!layer?.mist) return;
    for (let shown: Object3D | null = object; shown; shown = shown.parent) if (!shown.visible) return;
    const top = layer.top + object.matrixWorld.elements[13];
    if (top < lowest) { lowest = top; mist.set(top, layer.mist[0], layer.mist[1]); }
  });
  const sky = scene.userData.constructive3dSky as SkyLight | undefined, computed = sky?.computed;
  if (computed && mist.y > 0) {
    if (computed.cloudSunAt) computed.cloudSunAt(mist.x, light); else light.copy(computed.cloudSun);
    light.multiplyScalar(0.55).add(mistSky.copy(computed.above).multiplyScalar(0.9));
  } else if (sky) light.copy(sky.light);
  else light.setRGB(1, 1, 1);
  return mist;
}
const mistSky = new Color();

function skyMesh(value: Record<string, unknown>, geometry: BufferGeometry): Mesh {
  const image = value.image as SkyImage;
  let material = skyMaterials.get(image);
  if (!material) {
    const map = skyTexture(image);
    material = new ShaderMaterial({
      vertexShader: skyVertex, fragmentShader: layerFragment, transparent: true, depthWrite: false, side: DoubleSide, fog: false,
      uniforms: { map: { value: map }, light: { value: new Color(1, 1, 1) }, opacity: { value: 1 }, horizon: { value: new Vector4() }, transformSky: { value: false },
        computed: { value: false }, skyPicture: { value: null }, sunDirection: { value: new Vector3(0, 1, 0) }, cloudSun: { value: new Color() }, above: { value: new Color() }, townUnder: { value: new Color(0, 0, 0) }, skySeen: eyeSky, overheadSky: { value: new Color() }, hazeAir: { value: new Vector2() }, mistAir: { value: new Vector3() }, mistLight: { value: new Color() }, glareSun: { value: new Vector4() }, glareDirection: { value: new Vector3(0, 1, 0) }, glareHaze: { value: new Vector2(0, 1) }, hazeTint: { value: new Vector3(1, 1, 1) }, clearRange: { value: 24000 }, toSun: { value: new Vector2() }, billowScale: { value: 1 },
        perMetre: { value: new Vector2(1, 1) }, volume: { value: new Vector4() }, stops: { value: 1 }, soft: { value: null }, ice: { value: null }, trail: { value: new Vector4() }, fuzz: { value: 0 }, lens: { value: 0 }, roll: { value: 0 }, wisps: { value: 0 }, bandPart: { value: 0 }, glowMap: { value: null }, glowRegion: { value: new Vector4() }, lay: { value: new Vector4(0, 0, 0, 1) },
        solid: { value: null }, solidView: { value: new Vector4(1, 1, 0, 0) }, solidInverse: { value: new Matrix4() },
        constructive3dDomeAt: { value: noLamps.domeAt }, constructive3dDomeLight: { value: noLamps.domeLight }, constructive3dDomeThins: { value: 0 }, constructive3dDomeHigh: { value: 0 },
        constructive3dFogMap: { value: null }, constructive3dFogBox: { value: new Vector4() }, constructive3dFogLight: { value: new Vector3() }, constructive3dFogAir: { value: new Vector2() }, constructive3dFogTint: { value: new Vector3(1, 1, 1) },
        layerLampAt: { value: noLamps.at }, layerLampLight: { value: noLamps.light }, layerLampAim: { value: noLamps.aim }, layerLampAir: { value: 0 }, layerLampThins: { value: 0 }, layerLampWisps: { value: new Vector2() } },
    });
    (material as ShaderMaterial & { map: DataTexture }).map = map;
    material.userData.constructive3dSky = true;
    skyMaterials.set(image, material);
  }
  const mesh = new Mesh(geometry, material);
  const opacity = typeof value.opacity === 'number' ? value.opacity : 1, horizon = skyHorizon(value);
  mesh.frustumCulled = false;
  // Sky is drawn before everything else, and of two layers the higher first: cirrus is behind the heaps under it,
  // whichever the scene made first. (That is for an eye under them: \`orderSky\` puts them in order for any other.)
  geometry.computeBoundingBox();
  mesh.renderOrder = -1e9 - Math.max(0, geometry.boundingBox?.max.y ?? 0);
  // How far the image moves for a step across the sheet: what turns a direction toward the sun into one on the image.
  const position = geometry.getAttribute('position'), uv = geometry.getAttribute('uv');
  let perX = 0, perZ = 0;
  for (let i = 1; uv && i < position.count && !(perX && perZ); i++) {
    const dx = position.getX(i) - position.getX(0), dz = position.getZ(i) - position.getZ(0);
    if (!perX && Math.abs(dx) > 1e-6 && Math.abs(dz) < 1e-6) perX = (uv.getX(i) - uv.getX(0)) / dx;
    if (!perZ && Math.abs(dz) > 1e-6 && Math.abs(dx) < 1e-6) perZ = (uv.getY(i) - uv.getY(0)) / dz;
  }
  const height = Math.abs(position.count ? position.getY(0) : 0);
  // Where the layer lies in the mesh's own space: the place on its image over the mesh's origin, the level of its
  // base, and how far it reaches each way.
  const base = position.count ? position.getY(0) : 0;
  // (Its first corner is the corner of the sheet itself; what is past that is the layer going on to the horizon.)
  const breadth = position.count ? Math.max(Math.abs(position.getX(0)), Math.abs(position.getZ(0))) : 0;
  const lay = uv && position.count ? [uv.getX(0) - position.getX(0) * perX, uv.getY(0) - position.getZ(0) * perZ, base, breadth || 1] as const : [0, 0, base, 1] as const;
  // A layer with depth is drawn as a volume: how deep, how heaped, how much light a metre of it stops, and how far it has drifted.
  const depth = typeof value.depth === 'number' && value.depth > 0 && perX && perZ ? value.depth : 0, heap = typeof value.heap === 'number' ? value.heap : 0.5;
  const drift = typeof value.drift === 'number' ? value.drift : 0, density = typeof value.density === 'number' && value.density > 0 ? value.density : 1;
  // The image blurred over a quarter of the layer's depth, and over four fifths of it. (Never over more than a few
  // hundred metres: a tall cloud is still firm-sided. But a layer deeper than two kilometres is one of towers, and a
  // tower narrows all the way up: it is blurred over more, by how much deeper it is.)
  const pixel = 1 / Math.max(1e-9, Math.abs(perX || 1) * image.width), tower = Math.max(0, depth - 2000);
  const soft = depth ? softened(image, Math.min(depth * 0.25, 220 + tower * 0.16) / pixel, Math.min(depth * 0.8, 700 + tower * 0.7) / pixel) : null;
  // A sheet of falling ice says where the ice forms, how far it falls, where the far end of a trail lies from its
  // head, and how far the trail turns.
  const fallen = value.ice as { sources?: SkyImage; fall?: unknown; trail?: unknown; veer?: unknown } | undefined;
  const ice = !depth && perX && perZ && fallen && typeof fallen === 'object' && isImage(fallen.sources) && typeof fallen.fall === 'number' && fallen.fall > 0
    && Array.isArray(fallen.trail) && fallen.trail.length === 2 && fallen.trail.every(part => typeof part === 'number' && Number.isFinite(part))
    ? { sources: skyTexture(fallen.sources as SkyImage), fall: fallen.fall, trail: fallen.trail as [number, number], veer: typeof fallen.veer === 'number' ? fallen.veer * Math.PI / 180 : 0 } : null;
  // A metre of cloud stops as much light whatever the layer's depth, but a thin layer is not left transparent.
  // (A heap stops a thirtieth of the light in a metre: a kilometre of it is thirty times as much cloud as will
  // dim a beam to a third, as fair-weather cumulus is measured to be. A level layer is thinner stuff.)
  const sigma = Math.max(4.5 / Math.max(depth, 1), 0.03 * (0.3 + 0.7 * heap)) * density;
  // A layer with depth can thin into mist over its top: a twenty-fifth as much in a metre as the cloud itself, just
  // over it, and less by e with each \`mist\` metres up. Seen from far over it that is nothing. Seen from just over
  // it, along it, it is what the far fog and the foot of a hill standing in it are lost in.
  const mist = depth > 0 && typeof value.mist === 'number' && value.mist > 0 ? [sigma * 0.04, value.mist] as const : undefined;
  // The light of a town's lamps on its base, where the layer was given them.
  const lit = value.glow as { width?: unknown; height?: unknown; pixels?: unknown; region?: unknown; peak?: unknown } | undefined;
  // (Its numbers may come as a list or packed, as a frame sent from one place to another has them.)
  const listed = (numbers: unknown, count: number): numbers is ArrayLike<number> => (Array.isArray(numbers) || ArrayBuffer.isView(numbers)) && (numbers as ArrayLike<number>).length === count;
  const glow = depth > 0 && lit && typeof lit === 'object' && typeof lit.width === 'number' && typeof lit.height === 'number' && listed(lit.pixels, lit.width * lit.height * 4)
    && listed(lit.region, 3) && Array.from(lit.region).every(part => Number.isFinite(part)) && typeof lit.peak === 'number' && lit.peak > 0
    ? { map: glowTexture(lit as { width: number; height: number; pixels: ArrayLike<number> }), region: Array.from(lit.region) as [number, number, number], peak: lit.peak } : null;
  mesh.userData.constructive3dLayer = { base, top: (geometry.boundingBox?.max.y ?? base) + depth, deep: depth > 0, ...(mist && { mist }) };
  // A layer with depth is drawn a band of the picture at a time (`LAYER_BAND`), and each band is waited for before
  // the next is sent. Every pixel that looks at the layer walks it: down to the ground from inside or over it, and
  // a long way aslant through it from under, toward the horizon. A picture's worth of that sent all at once, with a
  // town's drawing before it and the next picture after it, is work a graphics card has had for longer than it will
  // keep any. It gives all of it up, and that picture and every one after it comes out black. The bands are the
  // same pixels, drawn the same.
  // How much work a band is depends on where the eye is: from a clear place inside a layer, with cloud all round at
  // its own height, every line of sight walks cloud to the horizon, and a band that is a tenth of a second's work
  // from over the layer is many seconds' there, which a card gives up as surely as a whole picture. So the first
  // band of a picture is a small one (`LAYER_BAND_FIRST`), each band is timed, and the next is as many rows as
  // would take `LAYER_BAND_TIME` at that rate: never more than twice the last, nor than `LAYER_BAND` pixels.
  // And after a band that was real work the card is left alone for a while (`LAYER_REST`). Bands sent one on the
  // heels of another, each waited for, are still seconds in which the card does nothing else: whatever else has
  // been asked of it in that time (by the page that holds the picture, or by another program) waits, and after
  // some two seconds of waiting the card gives that up and the picture's context with it.
  // But how much work a band is cannot be told from the band before it. The rows that look along a layer toward the
  // horizon walk it many times further than the rows under them, and a fog that is thin in places is walked to its
  // far side where a solid one is walked a few steps: a band sized by the last one's time was, there, twenty times
  // the work it was sized for, and the card gave it up. So of each band a sixteenth of the pixels is drawn first,
  // spread evenly over it (`LAYER_BAND_TRIED`), and timed: that is a sixteenth of the band's work, wherever in the
  // picture it is. The rest of the band is then drawn whole if that is quick, and otherwise in pieces of as many
  // rows as take `LAYER_BAND_TIME` (`bandPieceRows`), each timed in its turn. Every pixel is drawn once, the same.
  let most = 0, began = 0;
  mesh.onAfterRender = (renderer, scene, camera, drawn, material, group) => {
    if (!most) return;
    const gl = renderer.getContext(), limit = most, target = renderer.getRenderTarget(), shader = mesh.material as ShaderMaterial, part = shader.uniforms.bandPart;
    most = 0;
    const send = (from: number, high: number, which: number): void => {
      part.value = which;
      shader.uniformsNeedUpdate = true;
      began = layerClock.now();
      renderer.state.scissor(bandBox.set(bandView.x, bandView.y + from, bandView.z, high));
      // (What the renderer hands on as the group is the part of the mesh it drew, whatever its type is called.)
      renderer.renderBufferDirect(camera, scene as Scene, drawn, material, mesh, group as unknown as Parameters<typeof renderer.renderBufferDirect>[5]);
    };
    for (let row = 0; row < bandView.w;) {
      // The band's sixteenth: the first band's is the renderer's own drawing of the mesh.
      const high = Math.min(limit, bandView.w - row);
      if (row > 0) send(row, high, 1);
      drawnOut(gl);
      let took = layerClock.now() - began;
      layerRest(took);
      // And the rest of it.
      let piece = bandPieceRows(high, took);
      for (let at = row; at < row + high;) {
        const rows = Math.min(piece, row + high - at);
        send(at, rows, 2);
        drawnOut(gl);
        took = layerClock.now() - began;
        layerRest(took);
        piece = nextBandRows(rows, took, high);
        at += rows;
      }
      row += high;
    }
    part.value = 0;
    shader.uniformsNeedUpdate = true;
    // As it was: nothing cut off (a layer is drawn in bands only where nothing was), and the box the renderer keeps.
    renderer.state.setScissorTest(false);
    renderer.state.scissor(target ? bandBox.copy(target.scissor) : renderer.getScissor(bandBox).multiplyScalar(renderer.getPixelRatio()).round());
  };
  mesh.onBeforeRender = (renderer, scene, camera) => {
    if (depth > 0 && !onlySet && typeof renderer?.getCurrentViewport === 'function') {
      const target = renderer.getRenderTarget(), shader = mesh.material as ShaderMaterial;
      renderer.getCurrentViewport(bandView);
      const banded = !(target ? target.scissorTest : renderer.getScissorTest()) && bandView.z * bandView.w > LAYER_BAND_FIRST && bandView.w > 1;
      if (banded) {
        most = Math.ceil(bandView.w / layerBands(bandView.z, bandView.w));
        drawnOut(renderer.getContext());
        began = layerClock.now();
        shader.uniforms.bandPart.value = 1;
        shader.uniformsNeedUpdate = true;
        renderer.state.setScissorTest(true);
        renderer.state.scissor(bandBox.set(bandView.x, bandView.y, bandView.z, Math.min(most, bandView.w)));
      } else if (shader.uniforms.bandPart.value !== 0) {
        shader.uniforms.bandPart.value = 0;
        shader.uniformsNeedUpdate = true;
      }
    }
    const sky = scene.userData.constructive3dSky as SkyLight | undefined, uniforms = (mesh.material as ShaderMaterial).uniforms;
    uniforms.opacity.value = opacity;
    uniforms.horizon.value.set(...horizon);
    uniforms.perMetre.value.set(perX || 1, perZ || 1);
    uniforms.lay.value.set(...lay);
    uniforms.volume.value.set(depth, heap, sigma, drift);
    if (scene.userData.constructive3dMist) { uniforms.mistAir.value.copy(scene.userData.constructive3dMist as Vector3); uniforms.mistLight.value.copy(scene.userData.constructive3dMistLight as Color); }
    else uniforms.mistAir.value.set(0, 0, 0);
    // (The scene's far towns, its lamps and its haze, as every surface has them: the same numbers, read for each picture.)
    const lamps = scene.userData.constructive3dAirGlow as LayerLamps | undefined;
    uniforms.constructive3dDomeAt.value = lamps?.domeAt.value ?? noLamps.domeAt;
    uniforms.constructive3dDomeLight.value = lamps?.domeLight.value ?? noLamps.domeLight;
    uniforms.constructive3dDomeThins.value = lamps?.domeThins.value ?? 0;
    uniforms.constructive3dDomeHigh.value = lamps?.domeHigh?.value ?? 0;
    uniforms.constructive3dFogMap.value = lamps?.fogMap?.value ?? null;
    if (lamps?.fogBox && lamps.fogLight && lamps.fogAir) { uniforms.constructive3dFogBox.value.copy(lamps.fogBox.value); uniforms.constructive3dFogLight.value.copy(lamps.fogLight.value); uniforms.constructive3dFogAir.value.copy(lamps.fogAir.value); }
    else uniforms.constructive3dFogLight.value.set(0, 0, 0);
    if (lamps?.fogTint) uniforms.constructive3dFogTint.value.copy(lamps.fogTint);
    uniforms.layerLampAt.value = lamps?.at.value ?? noLamps.at;
    uniforms.layerLampLight.value = lamps?.light.value ?? noLamps.light;
    uniforms.layerLampAim.value = lamps?.aim.value ?? noLamps.aim;
    uniforms.layerLampAir.value = lamps?.air.value ?? 0;
    uniforms.layerLampThins.value = lamps?.thins.value ?? 0;
    if (lamps?.wisps) uniforms.layerLampWisps.value.copy(lamps.wisps.value); else uniforms.layerLampWisps.value.set(0, 0);
    uniforms.stops.value = density;
    uniforms.soft.value = soft;
    uniforms.fuzz.value = typeof value.fuzz === 'number' ? Math.min(1, Math.max(0, value.fuzz)) : 0;
    uniforms.lens.value = typeof value.lens === 'number' ? Math.min(1, Math.max(0, value.lens)) : 0;
    uniforms.roll.value = typeof value.roll === 'number' ? Math.min(1, Math.max(0, value.roll)) : 0;
    uniforms.wisps.value = typeof value.wisps === 'number' ? Math.min(1, Math.max(0, value.wisps)) : 0;
    // A town's lamps come on as the windows do, by how dark it is out.
    uniforms.glowMap.value = glow?.map ?? null;
    if (glow) uniforms.glowRegion.value.set(glow.region[0], glow.region[1], glow.region[2], glow.peak * windowFrame.night.value.x);
    else uniforms.glowRegion.value.set(0, 0, 1, 0);
    // Where the scene's depth has been drawn for it, the layer's walk stops at the first solid thing.
    // (For the eye it was drawn for: a picture drawn inside the picture, a mirror's, is from another.)
    const drawn = scene.userData.constructive3dSolid as { depth: Texture | null; view: Vector4; inverse: Matrix4; camera: unknown } | undefined, solid = drawn?.camera === camera ? drawn : undefined;
    uniforms.solid.value = solid?.depth ?? null;
    if (solid) { uniforms.solidView.value.copy(solid.view); uniforms.solidInverse.value.copy(solid.inverse); } else uniforms.solidView.value.set(1, 1, 0, 0);
    uniforms.ice.value = ice?.sources ?? null;
    if (ice) uniforms.trail.value.set(ice.trail[0] * perX, ice.trail[1] * perZ, ice.fall, ice.veer);
    else uniforms.trail.value.set(0, 0, 0, 0);
    uniforms.transformSky.value = sky?.transform === true;
    if (sky) uniforms.light.value.copy(sky.light);
    else uniforms.light.value.setRGB(1, 1, 1);
    const computed = sky?.computed;
    uniforms.computed.value = Boolean(computed);
    uniforms.skyPicture.value = computed?.picture ?? null;
    if (computed) {
      const toLight = computed.sunDirectionAt ? computed.sunDirectionAt(height + depth * 0.5, uniforms.sunDirection.value) : uniforms.sunDirection.value.copy(computed.sunDirection);
      if (computed.cloudSunAt) computed.cloudSunAt(height + depth * 0.5, uniforms.cloudSun.value);
      else uniforms.cloudSun.value.copy(computed.cloudSun);
      uniforms.above.value.copy(computed.above);
      uniforms.overheadSky.value.copy(computed.overhead ?? computed.above);
      if (computed.town) uniforms.townUnder.value.copy(computed.town); else uniforms.townUnder.value.setRGB(0, 0, 0);
      uniforms.hazeAir.value.set(computed.haze?.[0] ?? 0, computed.haze?.[1] ?? 0);
      uniforms.hazeTint.value.set(computed.haze?.[2] ?? 1, computed.haze?.[3] ?? 1, computed.haze?.[4] ?? 1);
      uniforms.clearRange.value = computed.clear ?? 24000;
      const glare = computed.glare;
      if (glare) {
        uniforms.glareSun.value.set(glare.color.x, glare.color.y, glare.color.z, glare.visible());
        uniforms.glareDirection.value.copy(glare.direction);
        uniforms.glareHaze.value.copy(glare.haze);
      } else uniforms.glareSun.value.set(0, 0, 0, 0);
      // A step toward the sun across the sheet, a fifth of the layer's height long.
      const flat = Math.hypot(toLight.x, toLight.z) || 1, step = height * 0.2;
      // Billows a fifth of the layer's height across.
      uniforms.billowScale.value = 1 / Math.max(1e-9, Math.abs(perX || perZ) * height * 0.2);
      uniforms.toSun.value.set(toLight.x / flat * step * perX, toLight.z / flat * step * perZ);
    }
  };
  return mesh;
}

const sameNumbers = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  return a.every((value, i) => Array.isArray(value) ? sameNumbers(value, b[i]) : value === b[i]);
};

/**
 * The most pixels of a layer with depth that are drawn in one piece of work for the graphics card: a ninth of a
 * picture 1280 by 720, which is a tenth of a second's work from over a layer or under it.
 */
export const LAYER_BAND = 102400;
/** And in how many bands a picture so wide and so high is drawn at the fewest: where every band is quick. */
export function layerBands(width: number, height: number): number {
  return Math.max(1, Math.min(256, Math.ceil(width * height / LAYER_BAND), Math.floor(height)));
}
/**
 * The pixels of a picture's first band, which is drawn before anything is known of how much work the layer is from
 * where the eye stands: a sixteenth of the most. A picture of no more pixels than this is drawn in one piece.
 */
export const LAYER_BAND_FIRST = 6400;
/** How long a band is meant to take, in thousandths of a second: a card gives up work it has had for some seconds. */
export const LAYER_BAND_TIME = 100;
/** Of a band's pixels, one in so many is drawn first, to find how much work the band is. */
export const LAYER_BAND_TRIED = 16;
/**
 * In pieces of how many rows the rest of a band is drawn, when its sixteenth took `took` thousandths of a second:
 * the whole of it (`rows`) where that is no more than `LAYER_BAND_TIME`'s work, and otherwise as many rows as are;
 * one at least.
 */
export function bandPieceRows(rows: number, took: number): number {
  const whole = took * (LAYER_BAND_TRIED - 1);
  return whole > LAYER_BAND_TIME ? Math.max(1, Math.floor(rows * LAYER_BAND_TIME / whole)) : rows;
}
/**
 * How many rows the next band of a layer is: as many as would take `LAYER_BAND_TIME` at the rate the last band was
 * drawn (`rows` of them in `took` thousandths of a second), never more than twice as many as the last (the rows
 * further up the picture look further through the layer, and may be more work each), never more than `most`, and
 * one at least.
 */
export function nextBandRows(rows: number, took: number, most: number): number {
  const aimed = took > 0 ? rows * LAYER_BAND_TIME / took : rows * 2;
  return Math.max(1, Math.min(most, rows * 2, Math.floor(aimed)));
}
/** The clock the bands are timed by. */
export const layerClock = { now: (): number => performance.now() };
/**
 * How long the card is left alone after a band, as a share of the time the band took, and the least a band takes
 * that is rested after and the longest rest, in thousandths of a second. (A layer that is quick to draw is not
 * slowed: its bands are under the least.)
 */
export const LAYER_REST = 0.5, LAYER_REST_FROM = 20, LAYER_REST_MOST = 250;
/** How long to rest after a band that took so long. */
export function layerRestFor(took: number): number {
  return took >= LAYER_REST_FROM ? Math.min(LAYER_REST_MOST, took * LAYER_REST) : 0;
}
/** Leaves the card alone for that long: nothing is sent to it, and the page does nothing else. */
function layerRest(took: number): void {
  const rest = layerRestFor(took);
  if (!(rest > 0)) return;
  const until = layerClock.now() + rest;
  // (Counted as well as timed, so that a clock that stands still cannot hold the page here.)
  for (let turns = 0; turns < 5e7 && layerClock.now() < until; turns++);
}
const bandBox = new Vector4(), bandView = new Vector4();
let onlySet = false;
/**
 * Sets a layer's material for one of its meshes, as drawing that mesh does, where the mesh itself is not about to
 * be drawn: for a pass that draws something else with what the material holds.
 */
export function layerSet(mesh: Mesh, renderer: WebGLRenderer, scene: Scene, camera: Camera): void {
  onlySet = true;
  try { mesh.onBeforeRender(renderer, scene, camera, mesh.geometry, mesh.material as Material, null as never); } finally { onlySet = false; }
}
const probes = new WeakMap<object, Map<number, WebGLFramebuffer>>();
/**
 * Waits until the graphics card has drawn all it has been sent to the picture being drawn. Reading a pixel of that
 * picture back is the one thing that waits. (A picture of several samples a pixel cannot be read: one pixel of it
 * is copied to a picture of one pixel, kept for the purpose, and that is read.)
 */
function drawnOut(gl: WebGLRenderingContext | WebGL2RenderingContext): void {
  if (!('READ_FRAMEBUFFER' in gl) || typeof gl.readPixels !== 'function' || typeof gl.getParameter !== 'function') { gl.flush?.(); return; }
  const drawing = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING) as WebGLFramebuffer | null, reading = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
  let from = drawing;
  if (drawing && (gl.getParameter(gl.SAMPLES) as number) > 0) {
    const store = gl.getFramebufferAttachmentParameter(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.FRAMEBUFFER_ATTACHMENT_OBJECT_NAME) as WebGLRenderbuffer | null;
    if (!store || gl.getFramebufferAttachmentParameter(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.FRAMEBUFFER_ATTACHMENT_OBJECT_TYPE) !== gl.RENDERBUFFER) { gl.flush(); return; }
    const kept = gl.getParameter(gl.RENDERBUFFER_BINDING) as WebGLRenderbuffer | null;
    gl.bindRenderbuffer(gl.RENDERBUFFER, store);
    const format = gl.getRenderbufferParameter(gl.RENDERBUFFER, gl.RENDERBUFFER_INTERNAL_FORMAT) as number;
    let made = probes.get(gl);
    if (!made) probes.set(gl, made = new Map());
    let probe = made.get(format);
    if (!probe || !gl.isFramebuffer(probe)) {
      const one = gl.createRenderbuffer();
      probe = gl.createFramebuffer()!;
      gl.bindRenderbuffer(gl.RENDERBUFFER, one);
      gl.renderbufferStorage(gl.RENDERBUFFER, format, 1, 1);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, probe);
      gl.framebufferRenderbuffer(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, one);
      made.set(format, probe);
    }
    gl.bindRenderbuffer(gl.RENDERBUFFER, kept);
    // (A copy is cut off by the box that drawing is, and the one pixel is not in it.)
    const cut = gl.isEnabled(gl.SCISSOR_TEST);
    if (cut) gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, drawing);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, probe);
    // (Of a picture of several samples, a part can only be copied to the same place in another: so its first pixel.)
    gl.blitFramebuffer(0, 0, 1, 1, 0, 0, 1, 1, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, drawing);
    if (cut) gl.enable(gl.SCISSOR_TEST);
    from = probe;
  }
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from);
  const type = from ? gl.getParameter(gl.IMPLEMENTATION_COLOR_READ_TYPE) as number : gl.UNSIGNED_BYTE;
  gl.readPixels(0, 0, 1, 1, from ? gl.getParameter(gl.IMPLEMENTATION_COLOR_READ_FORMAT) as number : gl.RGBA, type,
    type === gl.FLOAT ? new Float32Array(4) : type === gl.UNSIGNED_BYTE ? new Uint8Array(4) : type === gl.UNSIGNED_INT_2_10_10_10_REV ? new Uint32Array(4) : new Uint16Array(4));
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, reading);
}

function addWalls(positions: number[], uvs: number[], points: Vector2[], base: number, top: number): void {
  const v0 = base / EXTRUDE_TILE, v1 = top / EXTRUDE_TILE;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    const u1 = Math.max(1, Math.round(a.distanceTo(b) / EXTRUDE_TILE));
    positions.push(a.x, base, a.y, b.x, top, b.y, b.x, base, b.y, a.x, base, a.y, a.x, top, a.y, b.x, top, b.y);
    uvs.push(0, v0, u1, v1, u1, v0, 0, v0, 0, v1, u1, v1);
  }
}

function addHorizontal(positions: number[], uvs: number[], y: number, ...points: Vector2[]): void {
  for (const p of points) {
    positions.push(p.x, y, p.y);
    uvs.push(p.x / EXTRUDE_TILE, -p.y / EXTRUDE_TILE);
  }
}

function addCap(positions: number[], uvs: number[], points: Vector2[], triangles: number[][], y: number, bottom = false): void {
  for (const [i, j, k] of triangles) {
    addHorizontal(positions, uvs, y, points[i], points[bottom ? j : k], points[bottom ? k : j]);
  }
}

function extrusionBuffer(positions: number[], uvs: number[]): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  return geometry;
}

/** A closed extrusion of [x, z] points. Material 0 is the walls and bottom, material 1 the roof. */
export function createExtrudeGeometry(footprint: readonly (readonly number[])[], height: number, base = 0): BufferGeometry {
  const points = footprint.map(([x, z]) => new Vector2(x, z));
  if (points.length > 3 && points[0].equals(points[points.length - 1])) points.pop();
  if (ShapeUtils.isClockWise(points)) points.reverse();
  const positions: number[] = [], uvs: number[] = [];
  const top = base + height;
  addWalls(positions, uvs, points, base, top);
  const walls = positions.length / 3;
  const triangles = ShapeUtils.triangulateShape(points, []);
  addCap(positions, uvs, points, triangles, top);
  const roof = positions.length / 3 - walls;
  addCap(positions, uvs, points, triangles, base, true);
  const geometry = extrusionBuffer(positions, uvs);
  geometry.addGroup(0, walls, 0);
  geometry.addGroup(walls, roof, 1);
  geometry.addGroup(walls + roof, roof, 0);
  return geometry;
}

interface StackFloor {
  footprint: readonly (readonly number[])[];
  base: number;
  height: number;
  material?: string;
}

export type SurfaceMaterial = MeshPhongMaterial | MeshPhysicalMaterial;

function createStack(storeys: StackFloor[], roof: string | undefined, material: SurfaceMaterial,
  texture: RoofMaterial, line: LineBasicMaterial, closeBottom: boolean): Group {
  const positions: number[] = [], uvs: number[] = [], lines: number[] = [];
  const groups: { start: number; count: number; materialIndex: number }[] = [];
  const materials = [material], indices = new Map<string, number>();
  const addGroup = (start: number, asset: string | undefined) => {
    let materialIndex = asset ? indices.get(asset) : 0;
    if (asset && materialIndex === undefined) {
      materialIndex = materials.length;
      indices.set(asset, materialIndex);
      materials.push(texture(asset));
    }
    groups.push({ start, count: positions.length / 3 - start, materialIndex: materialIndex ?? 0 });
  };
  const rings = storeys.map(floor => floor.footprint.map(([x, z]) => new Vector2(x, z)));
  if (closeBottom) {
    const ring = rings[0];
    addCap(positions, uvs, ring, ShapeUtils.triangulateShape(ring, []), storeys[0].base, true);
    addGroup(0, storeys[0].material);
  }
  for (let i = 0; i < storeys.length; i++) {
    const { base, height, material: asset } = storeys[i];
    const top = base + height, ring = rings[i], next = rings[i + 1];
    const start = positions.length / 3;
    addWalls(positions, uvs, ring, base, top);
    if (next) {
      for (let j = 0; j < ring.length; j++) {
        const k = (j + 1) % ring.length;
        const a = ring[j], b = ring[k];
        if (!a.equals(next[j])) {
          addHorizontal(positions, uvs, top, a, next[k], b, a, next[j], next[k]);
        }
        lines.push(a.x, top, a.y, b.x, top, b.y);
      }
    }
    addGroup(start, asset);
    if (!next) {
      const cap = positions.length / 3;
      addCap(positions, uvs, ring, ShapeUtils.triangulateShape(ring, []), top);
      addGroup(cap, roof);
    }
  }
  const geometry = extrusionBuffer(positions, uvs);
  groups.forEach(({ start, count, materialIndex }) => geometry.addGroup(start, count, materialIndex));
  const group = new Group();
  group.add(shadowed(new Mesh(geometry, materials)));
  if (lines.length) group.add(new LineSegments(
    new BufferGeometry().setAttribute('position', new Float32BufferAttribute(lines, 3)), line));
  group.userData.stackAssets = [...indices.keys()];
  return group;
}

/** Planar UVs in metres (one tile per `EXTRUDE_TILE`), projected along each triangle's dominant normal axis. */
function projectUvs(positions: ArrayLike<number>): number[] {
  const uvs: number[] = [];
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), n = new Vector3();
  for (let i = 0; i + 8 < positions.length; i += 9) {
    a.fromArray(positions, i); b.fromArray(positions, i + 3); c.fromArray(positions, i + 6);
    n.subVectors(b, a).cross(c.clone().sub(b));
    const [x, y, z] = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
    for (const p of [a, b, c]) {
      if (y >= x && y >= z) uvs.push(p.x / EXTRUDE_TILE, -p.z / EXTRUDE_TILE);
      else if (x >= z) uvs.push(-Math.sign(n.x) * p.z / EXTRUDE_TILE, p.y / EXTRUDE_TILE);
      else uvs.push(Math.sign(n.z) * p.x / EXTRUDE_TILE, p.y / EXTRUDE_TILE);
    }
  }
  return uvs;
}

/**
 * An indexed or triangle-soup mesh from flat position, index, UV and normal arrays. Without `normals`, faces are
 * flat-shaded unless `smooth` (shared indexed vertices average their faces); without `uvs`, each face gets planar
 * UVs in metres, so such meshes are de-indexed to keep faces on different planes from sharing UVs.
 */
export function createMeshGeometry(positions: readonly number[], indices?: readonly number[], uvs?: readonly number[],
  normals?: readonly number[], smooth = false, colors?: readonly number[], finishes?: readonly number[], shore?: readonly number[],
  imageShares?: readonly number[], lays?: readonly number[]): BufferGeometry {
  let geometry = new BufferGeometry();
  // How much of the mesh's image each corner takes, where a mesh says (see `imageShare`).
  if (imageShares && imageShares.length * 3 === positions.length) geometry.setAttribute('c3dImageShare', new Float32BufferAttribute(imageShares, 1));
  // What each corner is made of, where a mesh says: read by the material of what is painted (see \`surfaceDetail\`).
  if (finishes && finishes.length * 3 === positions.length) geometry.setAttribute('c3dFinish', new Float32BufferAttribute(finishes, 1));
  // Where each corner of the ground of a street lies on its road or its slab, how old that is and its seed (see \`streetGround\`).
  if (lays && lays.length === positions.length * 2) {
    const first = new Float32Array(lays.length / 6 * 4), second = new Float32Array(lays.length / 6 * 2);
    for (let k = 0; k * 6 < lays.length; k++) { first.set(lays.slice(k * 6, k * 6 + 4), k * 4); second.set(lays.slice(k * 6 + 4, k * 6 + 6), k * 2); }
    geometry.setAttribute('c3dLay', new Float32BufferAttribute(first, 4));
    geometry.setAttribute('c3dLay2', new Float32BufferAttribute(second, 2));
  }
  // How deep a water is at each corner and how much of its waves has broken there, where it has a shore (see `waterSurface`).
  if (shore && shore.length * 3 === positions.length * 2) geometry.setAttribute('c3dShore', new Float32BufferAttribute(shore, 2));
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  if (uvs) geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  if (normals) geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  if (colors) geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  if (indices) geometry.setIndex([...indices]);
  if (indices && smooth && !normals) geometry.computeVertexNormals();
  if (indices && (!uvs || !geometry.getAttribute('normal'))) {
    const soup = geometry.toNonIndexed();
    geometry.dispose();
    geometry = soup;
  }
  if (!uvs) geometry.setAttribute('uv', new Float32BufferAttribute(projectUvs(geometry.getAttribute('position').array), 2));
  if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
  return geometry;
}

export function disposeProceduralGeometry(root: Object3D): void {
  root.traverse(object => {
    if (object.userData.lazy) disposeLazyLevels(object.userData.lazy as LazyLevels);
    if (object instanceof Mesh || object instanceof Line || object instanceof Points) object.geometry.dispose();
  });
  root.clear();
}

/** Roof material for an extrusion: `asset` is its `roof` texture, or undefined for an untextured roof. */
export type RoofMaterial = (asset: string | undefined) => SurfaceMaterial;

function shadowed<T extends Mesh>(mesh: T): T {
  mesh.castShadow = mesh.receiveShadow = true;
  return cast(mesh);
}

/** A mesh of cut-outs casts the shadow of what is drawn of it: brought up to date whenever its material is. */
function cast<T extends Mesh>(mesh: T): T {
  const shadow = Array.isArray(mesh.material) ? undefined : cutoutShadow(mesh.material);
  if (shadow) mesh.customDepthMaterial = shadow; else delete (mesh as { customDepthMaterial?: Material }).customDepthMaterial;
  return mesh;
}

export function updateProceduralGeometry(root: Group, descriptor: unknown, material: SurfaceMaterial,
  roofMaterial: RoofMaterial, materials: { line: () => LineBasicMaterial; points: () => PointsMaterial; lights: () => ShaderMaterial; color: () => SurfaceMaterial }): void {
  const ancestors = new Set<object>();

  function updateChildren(group: Group, descriptors: readonly unknown[], closeStack = false): void {
    const previous = [...group.children];
    const next: Object3D[] = [];
    for (const child of descriptors) {
      const object = update(previous[next.length], child, closeStack);
      if (object) next.push(object);
    }
    if (previous.length === next.length && previous.every((object, i) => object === next[i])) return;
    group.clear();
    for (let i = 0; i < previous.length; i++) {
      if (previous[i] !== next[i]) disposeProceduralGeometry(previous[i]);
    }
    for (const object of next) group.add(object);
  }

  /**
   * What a mesh is drawn with: the object's material; or, with colours of its own, the material that takes them
   * and its images; or, marked `shade`, the one material shade has (`contactShade`).
   */
  function surfaceOf(part: unknown): Material | Material[] {
    const { primitive, colors, shade } = (part ?? {}) as Record<string, unknown>;
    if (primitive !== 'mesh' || !Array.isArray(colors)) return material;
    return shade === true ? contactShade() : withImage(materials.color(), part);
  }

  function update(previous: Object3D | undefined, value: unknown, closeStack = false): Object3D | undefined {
    if (!value || typeof value !== 'object' || Array.isArray(value) || ancestors.has(value)) return;
    // A description of a geometry where nothing waits for it: made now, by the making kept in core.
    if (isDeferredGeometry(value)) return update(previous, resolveDeferredGeometry(value.key), closeStack);
    const { kind, primitive, args, geometry, geometries, translate, rotate, scale, base, cutters, matrices, levels } = value as Record<string, unknown>;
    if (kind === 'instances') {
      // One mesh drawn at many places: `matrices` holds sixteen numbers for each place, a column at a time.
      if (!Array.isArray(matrices) || !matrices.length || matrices.length % 16 || !matrices.every(Number.isFinite)) return;
      // And it may be tinted at each: `tints` holds three numbers for each place, which its colour there is multiplied by.
      const given = (value as { tints?: unknown }).tints;
      const tints = Array.isArray(given) && given.length === matrices.length / 16 * 3 && given.every(part => typeof part === 'number' && part >= 0) ? given as number[] : undefined;
      const tint = new Color();
      // And it may sink into the ground before it is too far off to be drawn: `sink` is where that begins and ends.
      const sinks = (value as { sink?: unknown }).sink;
      const sink = Array.isArray(sinks) && sinks.length === 2 && sinks.every(Number.isFinite) && sinks[0] >= 0 && sinks[1] > sinks[0] ? sinks as [number, number] : undefined;
      const drawn = (material: Material | Material[]): Material => (sink ? sunk(material as Material, sink) : material as Material);
      if (Array.isArray(levels)) {
        // With levels of its own: the places are grouped by squares of ground, and each group shows the level for
        // its distance from the camera. Each level's mesh is one geometry, however many groups draw it.
        const steps = (levels as unknown[]).filter((level): level is { distance: number; geometry?: unknown } =>
          level !== null && typeof level === 'object' && Number.isFinite((level as { distance?: unknown }).distance));
        if (!steps.length) return;
        const size = (value as { cell?: unknown }).cell, cell = typeof size === 'number' && size > 0 ? size : 64;
        if (previous instanceof Group && previous.userData.primitive === 'instances-lod' && previous.userData.cell === cell
          && sameNumbers(previous.userData.key, matrices) && sameNumbers(previous.userData.tints ?? [], tints ?? []) && sameNumbers(previous.userData.sink ?? [], sink ?? []) && sameNumbers(previous.userData.distances, steps.map(step => step.distance))
          && steps.every((step, i) => previous.userData.levelsOf[i] === step.geometry || (isDeferredGeometry(step.geometry) && isDeferredGeometry(previous.userData.levelsOf[i]) && previous.userData.levelsOf[i].key === step.geometry.key))) return previous;
        // Each level's mesh is made now if it was given whole, and when a square comes near enough to show it if it was
        // given as a description (see `lazyLevels`). Each square draws the level for its distance of those that are made.
        ancestors.add(value);
        const lazy = lazyLevels(steps, matrices as number[], tints, given => {
          // A level is a mesh, or several (a car is its paint, its glass and its tyres): each is drawn at every place.
          const one = update(undefined, given, closeStack), parts: { mesh: Mesh; local?: Matrix4 }[] = [];
          if (!one) return parts;
          one.updateMatrixWorld(true);
          one.traverse(child => {
            if (child instanceof Mesh && !(child instanceof InstancedMesh)) parts.push(child === one ? { mesh: child } : { mesh: child, local: child.matrixWorld.clone() });
            else if (child instanceof InstancedMesh || child instanceof Line || child instanceof Points) child.geometry.dispose();
          });
          return parts;
        }, drawn);
        ancestors.delete(value);
        const cells = new Map<string, number[]>(), places = matrices as number[];
        for (let i = 0; i < places.length; i += 16) {
          const key = Math.floor(places[i + 12] / cell) + ' ' + Math.floor(places[i + 14] / cell);
          if (!cells.has(key)) cells.set(key, []);
          cells.get(key)!.push(i);
        }
        const all = new Group();
        for (const members of cells.values()) {
          // A group is as far off as the middle of its places.
          const middle = [0, 0, 0];
          for (const i of members) for (let k = 0; k < 3; k++) middle[k] += places[i + 12 + k] / members.length;
          const one = new LazyCell(lazy, members, middle, tint, (mesh, from) => { shadowed(mesh).castShadow = from.castShadow; return mesh; });
          lazy.cells.push(one);
          all.add(one);
        }
        all.userData = { primitive: 'instances-lod', lazy, key: matrices, tints, sink, cell, distances: steps.map(step => step.distance), levelsOf: steps.map(step => step.geometry) };
        return all;
      }
      if (previous instanceof InstancedMesh && previous.userData.instancesOf === geometry && sameNumbers(previous.userData.key, matrices) && sameNumbers(previous.userData.tints ?? [], tints ?? []) && sameNumbers(previous.userData.sink ?? [], sink ?? [])) {
        // The same part at the same places: only its material is brought up to date, as a mesh's is.
        previous.material = drawn(surfaceOf(geometry));
        return cast(previous);
      }
      ancestors.add(value);
      const one = update(undefined, geometry, closeStack);
      ancestors.delete(value);
      if (!(one instanceof Mesh) || one instanceof InstancedMesh) {
        if (one) disposeProceduralGeometry(one);
        return;
      }
      const mesh = shadowed(new InstancedMesh(one.geometry as BufferGeometry, drawn(one.material), matrices.length / 16));
      mesh.castShadow = one.castShadow;
      const matrix = new Matrix4();
      for (let i = 0; i < mesh.count; i++) {
        mesh.setMatrixAt(i, matrix.fromArray(matrices as number[], i * 16));
        if (tints) mesh.setColorAt(i, tint.setRGB(tints[i * 3], tints[i * 3 + 1], tints[i * 3 + 2]));
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      mesh.userData = { primitive: 'instances', instancesOf: geometry, key: matrices, tints, sink };
      return mesh;
    }
    if (kind === 'lod') {
      // The same thing at several levels of detail: each is shown from its `distance` from the camera outward.
      if (!Array.isArray(levels) || !levels.length) return;
      const steps = (levels as unknown[]).filter((level): level is { distance: number; geometry?: unknown } =>
        level !== null && typeof level === 'object' && Number.isFinite((level as { distance?: unknown }).distance));
      if (!steps.length) return;
      const lod = previous instanceof LOD ? previous : new LOD();
      const before = lod.levels.map(level => level.object);
      ancestors.add(value);
      // A level with nothing in it is an empty group, so the thing is not drawn from that distance.
      const next = steps.map((step, i) => update(before[i], step.geometry, closeStack) ?? (before[i] instanceof Group && !before[i].children.length ? before[i] : new Group()));
      ancestors.delete(value);
      if (before.length !== next.length || next.some((object, i) => object !== before[i] || lod.levels[i].distance !== steps[i].distance)) {
        for (const object of before) {
          lod.remove(object);
          if (!next.includes(object)) disposeProceduralGeometry(object);
        }
        lod.levels.length = 0;
        next.forEach((object, i) => lod.addLevel(object, steps[i].distance));
      }
      return lod;
    }
    if (primitive === 'box' && numbers(args, 3)) {
      const [width, height, depth] = args;
      if (previous instanceof Mesh && previous.geometry instanceof BoxGeometry) {
        const p = previous.geometry.parameters;
        if (p.width === width && p.height === height && p.depth === depth) {
          previous.material = material;
          return previous;
        }
      }
      return shadowed(new Mesh(new BoxGeometry(width, height, depth), material));
    }
    if (primitive === 'sphere' && numbers(args, 3)) {
      const [radius, , detail] = args;
      const widthSegments = segments(detail, 3), heightSegments = segments(detail / 2, 2);
      if (previous instanceof Mesh && previous.geometry instanceof SphereGeometry) {
        const p = previous.geometry.parameters;
        if (p.radius === radius && p.widthSegments === widthSegments && p.heightSegments === heightSegments) {
          previous.material = material;
          return previous;
        }
      }
      return shadowed(new Mesh(new SphereGeometry(radius, widthSegments, heightSegments), material));
    }
    if ((primitive === 'gable' || primitive === 'hip' || primitive === 'baywindow') && numbers(args, 4)) {
      if (previous instanceof Mesh && previous.userData.primitive === primitive
          && sameNumbers(previous.userData.key, args)) {
        previous.material = material;
        return previous;
      }
      const mesh = shadowed(new Mesh(architecture(primitive, args), material));
      mesh.userData = { primitive, key: [...args] };
      return mesh;
    }
    if (primitive === 'curve' || primitive === 'points') {
      const { vertices } = value as Record<string, unknown>;
      if (!Array.isArray(vertices) || !vertices.length || !vertices.every(vertex => numbers(vertex, 3))) return;
      if ((previous instanceof Line || previous instanceof Points) && previous.userData.primitive === primitive &&
          sameNumbers(previous.userData.key, vertices)) {
        previous.material = primitive === 'curve' ? materials.line() : materials.points();
        return previous;
      }
      const geometry = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(vertices.flat(), 3));
      const object = primitive === 'curve' ? new Line(geometry, materials.line()) : new Points(geometry, materials.points());
      object.userData = { primitive, key: vertices };
      return object;
    }
    if (primitive === 'lights') {
      // Lights seen from far off: a point of light at each place, in its own colour and as strong as it says.
      const { vertices, colors, intensities, normals } = value as Record<string, unknown>;
      if (!Array.isArray(vertices) || !vertices.length || !vertices.every(vertex => numbers(vertex, 3))) return;
      const key = [vertices, colors ?? 0, intensities ?? 0, normals ?? 0];
      if (previous instanceof Points && previous.userData.primitive === primitive && sameNumbers(previous.userData.key, key)) {
        previous.material = materials.lights();
        return previous;
      }
      const geometry = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(vertices.flat(), 3));
      const light = vertices.flatMap((_, i) => {
        const colour = Array.isArray(colors) && numbers(colors[i], 3) ? colors[i] as number[] : [1, 1, 1];
        const strength = Array.isArray(intensities) && Number.isFinite(intensities[i]) ? Math.max(0, intensities[i] as number) : 1;
        return colour.map(part => part * strength);
      });
      geometry.setAttribute('light', new Float32BufferAttribute(light, 3));
      // And the way it faces, where it faces one way (nothing: it shines every way).
      geometry.setAttribute('facing', new Float32BufferAttribute(vertices.flatMap((_, i) => Array.isArray(normals) && numbers(normals[i], 3) ? normals[i] as number[] : [0, 0, 0]), 3));
      const object = new Points(geometry, materials.lights());
      object.userData = { primitive, key };
      return object;
    }
    if (primitive === 'stack') {
      const { storeys, roof } = value as { storeys?: StackFloor[]; roof?: string };
      if (!Array.isArray(storeys) || !storeys.length || !storeys.every(floor => floor && Array.isArray(floor.footprint)
          && floor.footprint.length >= 3 && floor.footprint.length === storeys[0].footprint.length &&
          floor.footprint.every(point => numbers(point, 2)) && Number.isFinite(floor.base) && Number.isFinite(floor.height))) return;
      const key = [roof, ...storeys.map(floor => [floor.footprint, floor.base, floor.height, floor.material])];
      if (previous instanceof Group && previous.userData.primitive === primitive &&
          sameNumbers(previous.userData.key, key)) {
        const lineMaterial = materials.line();
        const assets = (previous.userData.stackAssets as string[] | undefined) ?? [];
        const stackMaterials = [material, ...assets.map(asset => roofMaterial(asset))];
        for (const child of previous.children) {
          if (child instanceof Mesh) child.material = stackMaterials;
          else if (child instanceof LineSegments) child.material = lineMaterial;
        }
        return previous;
      }
      const group = createStack(storeys, roof, material, roofMaterial, materials.line(), closeStack);
      group.userData = { ...group.userData, primitive, key };
      return group;
    }
    if (primitive === 'extrude' || primitive === 'mesh') {
      const { footprint, height, positions, indices, uvs, normals, smooth, roof, colors, image } = value as Record<string, unknown>;
      const key = primitive === 'extrude' ? [footprint, height, base] : [positions, indices, uvs, normals, colors, image, (value as Record<string, unknown>).finishes, (value as Record<string, unknown>).lays, (value as Record<string, unknown>).shore, (value as Record<string, unknown>).imageShares, (value as Record<string, unknown>).shade, (value as Record<string, unknown>).mirror, (value as Record<string, unknown>).castShadow];
      const inSky = primitive === 'mesh' && (value as Record<string, unknown>).sky === true && isImage(image);
      const flags = primitive === 'extrude' ? (typeof roof === 'string' ? roof : '') : inSky ? 'sky ' + (value as Record<string, unknown>).opacity + ' ' + skyHorizon(value as Record<string, unknown>) : rounded(value) ? 'rounded' : smooth === true;
      if (previous instanceof Mesh && previous.userData.primitive === primitive && previous.userData.flags === flags
          && sameNumbers(previous.userData.key, key)) {
        if (inSky) return previous;
        previous.material = primitive === 'extrude'
          ? [material, roofMaterial(typeof roof === 'string' ? roof : undefined)]
          : surfaceOf(value);
        return cast(previous as Mesh);
      }
      if (primitive === 'extrude' && Array.isArray(footprint) && typeof height === 'number') {
        const mesh = shadowed(new Mesh(createExtrudeGeometry(footprint, height, typeof base === 'number' ? base : 0),
          [material, roofMaterial(typeof roof === 'string' ? roof : undefined)]));
        mesh.userData = { primitive, key, flags };
        return mesh;
      }
      if (inSky && Array.isArray(positions)) {
        const mesh = skyMesh(value as Record<string, unknown>, createMeshGeometry(positions, Array.isArray(indices) ? indices : undefined, Array.isArray(uvs) ? uvs : undefined));
        mesh.userData = { constructive3dLayer: mesh.userData.constructive3dLayer, primitive, key, flags, skyOpacity: typeof (value as Record<string, unknown>).opacity === 'number' ? (value as Record<string, unknown>).opacity : 1, skyHorizon: skyHorizon(value as Record<string, unknown>) };
        return mesh;
      }
      if (primitive === 'mesh' && Array.isArray(positions)) {
        const vertexColors = Array.isArray(colors) ? colors : undefined;
        // A mesh marked `shade` darkens what is behind it by its colours (`contactShade`).
        const shade = (value as Record<string, unknown>).shade === true && vertexColors !== undefined;
        const mesh = shadowed(new Mesh(createMeshGeometry(positions, Array.isArray(indices) ? indices : undefined,
          Array.isArray(uvs) ? uvs : undefined, Array.isArray(normals) ? normals : undefined, smooth === true, vertexColors,
          Array.isArray((value as Record<string, unknown>).finishes) ? (value as Record<string, unknown>).finishes as number[] : undefined,
          Array.isArray((value as Record<string, unknown>).shore) ? (value as Record<string, unknown>).shore as number[] : undefined,
          Array.isArray((value as Record<string, unknown>).imageShares) ? (value as Record<string, unknown>).imageShares as number[] : undefined,
          Array.isArray((value as Record<string, unknown>).lays) ? (value as Record<string, unknown>).lays as number[] : undefined),
        surfaceOf(value)));
        // Shade is not a thing: it casts no shadow and takes none.
        if (shade) mesh.castShadow = mesh.receiveShadow = false;
        // Water that mirrors the scene draws the scene's mirror image for itself, each frame, before it is drawn.
        const { water, mirror, level } = value as Record<string, unknown>;
        if (water === true && mirror === 'scene') waterMirror(mesh, typeof level === 'number' ? level : 0);
        if (rounded(value)) roundNormals(mesh.geometry);
        if ((value as Record<string, unknown>).surface === 'glass') windowRooms(mesh.geometry, typeof (value as Record<string, unknown>).proud === 'number' ? (value as Record<string, unknown>).proud as number : 0);
        // Glass that is seen through lets the sun in: it casts no shadow on the seats behind it.
        if ((value as Record<string, unknown>).surface === 'clear') mesh.castShadow = false;
        // And a mesh can say that it casts none: grass, whose blades are finer than a shadow drawn over a scene can hold.
        if ((value as Record<string, unknown>).castShadow === false) mesh.castShadow = false;
        // Water takes the shadow of what stands over it, and casts none: its own waves would only blotch it.
        if ((value as Record<string, unknown>).water === true) mesh.castShadow = false;
        mesh.userData = { primitive, key, flags };
        return mesh;
      }
      return;
    }
    if (kind === 'difference' || kind === 'openings') {
      const key = Object.isFrozen(value) ? JSON.stringify(value) : undefined;
      if (key !== undefined && previous instanceof Mesh && previous.userData.booleanKey === key) {
        previous.material = material;
        return previous;
      }
      const operands = new Group();
      ancestors.add(value);
      try {
        const baseObject = update(undefined, base, kind === 'openings');
        if (!baseObject) return;
        operands.add(baseObject);
        const cutterObject = update(undefined, cutters);
        if (cutterObject) operands.add(cutterObject);
        if (kind === 'difference' && !cutterObject) return;
        operands.updateMatrixWorld(true);
        const collect = (object: Object3D) => {
          const meshes: Mesh[] = [];
          object.traverse(child => { if (child instanceof Mesh) meshes.push(child); });
          return meshes;
        };
        const bases = collect(baseObject), cuts = cutterObject ? collect(cutterObject) : [];
        if (bases.length !== 1 || (kind === 'difference' && !cuts.length) ||
            [bases[0], ...cuts].some(mesh => mesh.matrixWorld.determinant() === 0)) return;
        if (kind === 'openings') {
          const layout = value as OpeningLayout;
          for (const { position, normal, depth } of planOpenings(bases[0], layout)) {
            const cutter = new Mesh(new BoxGeometry(layout.width, layout.height, depth), material);
            cutter.position.copy(position);
            cutter.rotation.y = Math.atan2(normal.x, normal.z);
            cutter.updateMatrixWorld();
            operands.add(cutter);
            cuts.push(cutter);
          }
        }
        const mesh = shadowed(new Mesh(subtractMeshes(bases[0], cuts, material), material));
        mesh.userData.booleanKey = key;
        return mesh;
      } finally {
        ancestors.delete(value);
        disposeProceduralGeometry(operands);
      }
    }
    const transform = kind === 'transform' && numbers(translate, 3) && numbers(scale, 3)
      && (rotate === undefined || numbers(rotate, 3));
    const merge = kind === 'merge' && Array.isArray(geometries);
    if (!transform && !merge) return;
    const group = previous instanceof Group && previous.userData.primitive !== 'stack' ? previous : new Group();
    if (transform) {
      group.position.fromArray(translate);
      const [rx, ry, rz] = (rotate ?? [0, 0, 0]) as number[];
      group.rotation.set(rx * Math.PI / 180, ry * Math.PI / 180, rz * Math.PI / 180, 'XYZ');
      group.scale.fromArray(scale);
    } else {
      group.position.set(0, 0, 0);
      group.rotation.set(0, 0, 0);
      group.scale.setScalar(1);
    }
    ancestors.add(value);
    updateChildren(group, transform ? [geometry] : geometries as unknown[], closeStack);
    ancestors.delete(value);
    return group;
  }

  updateChildren(root, [descriptor]);
}
