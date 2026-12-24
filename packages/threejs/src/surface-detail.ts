/**
 * What `realism fine` adds to a surface: detail too small to build, drawn by the material.
 *
 * An asset is shapes with a colour for each. Up close that reads as a model, because nothing real is one colour:
 * a wall is weathered in patches and streaked where rain runs down it, paint and stone have a grain, and light
 * catches that grain unevenly. Leaves are darker in their clumps and lighter on top, they move in the wind, and
 * with the sun behind them they glow, because a leaf lets light through. Window glass is dark with the room behind
 * it, mirrors the sky, and no two panes sit quite in one plane, so each mirrors a different piece of it.
 *
 * None of it is an image: it is worked out from where the surface is. And all of it fades out as the surface gets
 * small on the screen, so a far house costs what a plain one does: it is a level of detail, not a second model.
 *
 * It is a patch on the scene's own material, so the surface is lit, shadowed and fogged as before.
 */
import { Color, type Material, MeshPhysicalMaterial } from 'three';

import { glassStreet, glassStreetUniforms } from './glass-street.js';
import { gridNumberShader } from './grid-number.js';
import { lensGlowOf } from './lens.js';
import { dippedGlintPressed, lampGlintCapped, lampGlintPressed, lightsWrittenOut, patchMaterialShader } from './material-shader.js';
import { type PavementGiven, pavementUniforms, streetGround } from './street-ground.js';
import { waterFrame } from './water-surface.js';
import { wetMirrored, wetMirrorUniforms } from './wet-mirror.js';
import { windowFrame } from './window-glass.js';

/** The number a mesh's `finishes` carries for a face that is lit from within after dark (the buildings' `lit` finish), and how many times its colour it shines. */
export const LIT_FINISH = 16, LIT_SHINES = 3;
/** And a whole panel of light (the next number, the buildings' `panel`): how many times its colour that shines. */
export const LIT_PANEL = 0.6;

/**
 * A lamp that casts no shadow lights a crown of leaves by chance: of the leaves next the lamp nearly all, a share
 * that falls by e in each `LEAF_REACH` units from it, and never less than `LEAF_SEEN`, which is what a lamp finds
 * of a crown across the street through the gaps in it.
 *
 * And no leaf is lit by a lamp more strongly than one `LEAF_NEAR` units from it would be. A spray drawn as a few
 * cards stands for many leaves that shade each other, the more so hard by a lantern, where the light comes from
 * one place: without this the leaves a hand from a lantern are forty times as bright as the pavement under it,
 * and burn green. `LEAF_NEAR` is about as far as a street lamp hangs over its pavement, so the brightest spray by
 * a lantern has about the light the pavement right under it has. (At two and a half units it still had three and
 * a half times that, and one spray by each lantern stood out a vivid green in a street that was otherwise right.)
 *
 * The wood of a plant is held to the same (a mesh that says it is a `plant`): a bough by a lantern stands in the
 * spray, behind the leaves that are nearer the lamp than it is, and bark is paler than a leaf. Without it the
 * boughs by a lantern are several times as bright as the sidewalk under it, the brightest things in the street
 * after the lamp itself.
 */
/**
 * The most a face of paint or plate gives back of a lamp: a glint a few times the lit road beside it, and not a
 * second lamp. (See `lampGlintCapped`. A car's skin is curved all over and shows a lamp as a glint the size of a
 * coin; drawn in flat faces it would show it as a patch the size of the face, which flashes as the car goes by.)
 */
export const LAMP_GLINT = 0.12;
/**
 * How much of the lamps' glint a dry road gives back before it is pressed (`lampGlintPressed`). A headlamp stands
 * knee high and lights the road at a glancing angle, and a smooth surface lit so throws nearly all of it on toward
 * whoever is coming: a patch of white on the road before every car. Dry asphalt is stone and tar, rough at every
 * scale, and scatters it: it shows the pool of a lamp by its matt light, with a sheen on it that is brighter toward
 * the lamp. A wet road is another matter and is not pressed: its water is smooth, and what it gives back is drawn
 * as an image of the street (`WET_LIGHTS`). But of a dipped beam it too gives back only this sheen
 * (`dippedGlintPressed`): the headlamp is in that image already, and its beam on the water would be the same lamp
 * given back twice. So does whatever else lies flat under a beam: the paint of a crossing is on the same road.
 */
export const ROAD_GLINT = 0.03;
export const LEAF_REACH = 2, LEAF_SEEN = 0.12, LEAF_NEAR = 4;
/**
 * A spray by a lamp, leaf by leaf. Lit by the one lamp and nothing else, a spray drawn as flat cards of one colour,
 * as bright behind as before, reads as a thing that glows of itself. A real one does not, for three reasons, and
 * each is given to a lamp's light on leaves (the sun's and the sky's are as they were):
 *
 * - The leaves of a spray stand in each other's light. About half of what is seen has the lamp straight on it
 *   (`LEAF_AMONG`), in dapples the size of a leaf or less; the rest has it through one leaf, which keeps most of
 *   it and lets through a deep yellow-green (`LEAF_THROUGH`).
 * - A leaf seen from its far side shows less of a lamp than its lit face does (`LEAF_BACK`, of what daylight
 *   shows through it).
 * - The waxed face of a leaf throws some of a lamp's light back as it came, so a leaf close under a lamp is paler
 *   than its own green (`LEAF_PALE`, toward a grey as bright).
 */
export const LEAF_AMONG = 0.5, LEAF_BACK = 0.5, LEAF_PALE = 0.3;
export const LEAF_THROUGH = [0.3, 0.42, 0.08] as const;
/**
 * A leaf in the light is not as green as its green. Under the green are yellow pigments, and over it a waxed skin
 * that gives back a little of every colour: a leaf throws back half as much red as green, and not the fifth or less
 * that a paint-box green does. So the leaves of a plant (a part whose `surface` is `plant`) are drawn part of the
 * way to a grey as bright that leans to straw (`LEAF_STRAW`): by four tenths under a light that casts a shadow, the
 * sun or the moon (`LEAF_DAY`), and by six under the sky and whatever else lights from all round (`LEAF_SKY`), where
 * the green of leaf on leaf is not there to deepen it. Sunlit crowns in photographs are near half saturated and
 * yellower than a lawn; drawn in their own green these were three quarters. Grass is left its own colour.
 */
export const LEAF_DAY = 0.4, LEAF_SKY = 0.6;
export const LEAF_STRAW = [1.1, 1, 0.7] as const;

/**
 * Wet ground that mirrors what stands on it (`wetMirror`) shows the image drawn out toward the eye. A film of water
 * on a road is not flat: its slopes swing what each place mirrors up and down by twice their lean, and hardly at all
 * to the side when the road is seen along. So a lamp's image is a streak, as long as the film is rough: its
 * roughness squared is the slope, and the image is read over `WET_DRAWN` times that (and never over more than
 * `WET_DRAWN_MOST` of the picture's height, where it is too faint to see). Ground further above or below the
 * mirror's height than `WET_MIRROR_NEAR` has less of the image, and none at two and a half times that.
 *
 * A light in the image is `WET_LIGHTS` times and once more as bright as the picture has it: a lamp or a signal's
 * lens is thousands of times as bright as the wall beside it, a picture holds it as a few times white, and drawn
 * out along a road at that it would be lost, where on a real wet road it is the brightest thing there.
 */
export const WET_LIGHTS = 8;
export const WET_DRAWN = 1.2, WET_DRAWN_MOST = 0.09, WET_MIRROR_NEAR = 0.3;

export interface SurfaceDetail {
  /**
   * `glass`: window glass, dark, a mirror, each pane a little out of true. `paint`: the paint of a car, smooth under a
   * clear coat. `grass`: a sward whatever its colour (grass is otherwise known by its green, and a parched lawn is straw).
   * `plant`: a tree or a hedge, wood and leaves: its wood is lit by a lamp no more strongly than its leaves are (`LEAF_NEAR`).
   */
  readonly surface?: 'glass' | 'paint' | 'grass' | 'plant';
  /** What the ground of a street is made of, where the mesh says: the settings of its asphalt, concrete and road paint (see `streetGround`). */
  readonly pavement?: PavementGiven;
}

const declarations = /* glsl */`
uniform vec4 c3dDetailDark;
uniform float c3dDetailTime;
uniform vec3 c3dDetailSun;
uniform vec3 c3dDetailSunColor;
uniform float c3dDetailWet;
uniform float c3dDetailRain;
varying vec3 c3dDetailAt;
varying vec3 c3dDetailFacing;
// The number of a square (p is whole), in whole numbers (gridNumberShader): the same leaves are lit, the same grain
// lies in a road and the same puddles stand, wherever a picture is drawn.
${gridNumberShader('c3dDetail')}
float c3dDetailHash(vec2 p) { highp ivec2 cell = ivec2(floor(p + 0.5)); return c3dDetailUnit(uvec3(uvec2(cell), 0x9e3779b9u)); }
float c3dDetailNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(c3dDetailHash(i), c3dDetailHash(i + vec2(1.0, 0.0)), u.x), mix(c3dDetailHash(i + vec2(0.0, 1.0)), c3dDetailHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
/** How high the grass stands at a place, 0 to 1: tufts of two sizes, each laid askew so that no rows of them show. */
float c3dDetailTuft(vec2 g) {
  return c3dDetailNoise(mat2(0.857, 0.515, -0.515, 0.857) * g * 8.0) * 0.6 + c3dDetailNoise(mat2(0.391, 0.921, -0.921, 0.391) * g * 19.0 + 5.0) * 0.4;
}
/** How much of a road this is, worked out from its colour before anything is laid over it: see \`c3dDetailRoad\`. */
float c3dDetailTar = 0.0;
// What a leaf lets through of the light that falls on its far side: nothing, for whatever is not a leaf.
vec3 c3dDetailThin = vec3(0.0), c3dDetailThinDay = vec3(0.0);
// How much of a leaf this is, and where it falls among the lit and unlit patches of a crown (0 to 1, even).
float c3dDetailLeafy = 0.0, c3dDetailPatch = 0.0, c3dDetailOpen = 1.0;
// Of the light now being counted: how far it is from casting a whole shadow (1 for a lamp that casts none), and how far off it stands.
float c3dDetailBare = 0.0, c3dDetailFar = 0.0, c3dDetailLamp = 0.0;
float c3dDetailNoise3(vec3 p) {
  vec3 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  vec2 a = i.xy + i.z * vec2(37.0, 17.0), b = a + vec2(37.0, 17.0);
  return mix(mix(mix(c3dDetailHash(a), c3dDetailHash(a + vec2(1.0, 0.0)), u.x), mix(c3dDetailHash(a + vec2(0.0, 1.0)), c3dDetailHash(a + vec2(1.0, 1.0)), u.x), u.y),
    mix(mix(c3dDetailHash(b), c3dDetailHash(b + vec2(1.0, 0.0)), u.x), mix(c3dDetailHash(b + vec2(0.0, 1.0)), c3dDetailHash(b + vec2(1.0, 1.0)), u.x), u.y), u.z);
}
/** How worn the road is here, 0 to 1: where tyres have polished it. */
float c3dDetailWorn = 0.0;
/** How wet this is, 0 to 1, and how much of it is standing water. Only what lies flat is wet. */
float c3dDetailDamp = 0.0;
float c3dDetailPool = 0.0;
/** How smooth the film of water on a wet thing is here, 0 to 1: it is never the same from one step to the next. */
float c3dDetailSheen = 0.0;
/** How much a colour lying flat is asphalt: dark and without a colour of its own. Paint on a road is neither. */
float c3dDetailRoad(vec3 c, vec3 facing) {
  float most = max(c.r, max(c.g, c.b)), least = min(c.r, min(c.g, c.b));
  return smoothstep(0.85, 0.97, facing.y) * (1.0 - smoothstep(0.1, 0.2, most)) * (1.0 - smoothstep(0.015, 0.05, most - least));
}
/** How far a point is from the nearest edge between the cells of a scatter of points, one to a square: the lines an old road cracks along. */
float c3dDetailCells(vec2 p) {
  vec2 cell = floor(p), within = fract(p);
  float first = 8.0, second = 8.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 other = vec2(float(i), float(j)), at = other + vec2(c3dDetailHash(cell + other), c3dDetailHash(cell + other + 19.0)) - within;
    float d = dot(at, at);
    if (d < first) { second = first; first = d; } else if (d < second) second = d;
  }
  return sqrt(second) - sqrt(first);
}
/** Rings where drops fall on standing water: in each cell of ground one drop at a time, its ring widening and dying away. */
float c3dDetailRings(vec2 p, float t) {
  vec2 cell = floor(p), within = fract(p) - 0.5;
  float own = c3dDetailHash(cell), age = fract(t * 1.4 + own);
  float off = length(within - (vec2(c3dDetailHash(cell + 7.0), c3dDetailHash(cell + 13.0)) * 0.5 - 0.25)) - age * 0.42;
  return sin(20.0 * off) * (1.0 - smoothstep(0.0, 0.16, abs(off))) * (1.0 - age);
}
/** A leaf's colour in the light: part of the way to a straw grey as bright (\`LEAF_DAY\`, \`LEAF_SKY\`, \`LEAF_STRAW\`). */
vec3 c3dDetailLeafDay(vec3 c, float much) {
  return mix(c, dot(c, vec3(0.2126, 0.7152, 0.0722)) * vec3(${LEAF_STRAW.map(part => part.toFixed(2)).join(', ')}), much * c3dDetailLeafy);
}
/** How green a colour is: 1 for a leaf or a blade of grass, 0 for bark, a wall or a road. */
float c3dDetailLeaf(vec3 c) { return smoothstep(0.02, 0.12, c.g - max(c.r * 1.06, c.b * 1.15)); }
/** Where a point is on its own surface, flat: across and up a wall, or along the ground. */
vec2 c3dDetailFlat(vec3 at, vec3 facing) {
  vec3 a = abs(facing);
  return a.y > 0.7 ? at.xz : (a.x > a.z ? at.zy : at.xy);
}`;

const vertex = /* glsl */`
uniform vec3 c3dDetailGlow;
uniform float c3dDetailTime;
varying vec3 c3dDetailAt;
varying vec3 c3dDetailFacing;`;

/** What paint adds: the edges of a pressed panel, turned over a radius (see `roundNormals`). */
const turned = {
  vertex: /* glsl */`
attribute vec3 c3dRound;
attribute vec3 c3dEdge;
attribute float c3dFinish;
varying vec3 c3dDetailRound;
varying vec3 c3dDetailEdge;
varying float c3dDetailFinish;`,
  project: /* glsl */`
        {
          vec3 c3dDetailTurn = c3dRound;
          #ifdef USE_INSTANCING
            c3dDetailTurn = mat3(instanceMatrix) * c3dDetailTurn;
          #endif
          c3dDetailRound = normalMatrix * c3dDetailTurn;
          c3dDetailEdge = c3dEdge;
          c3dDetailFinish = c3dFinish;
        }`,
  fragment: /* glsl */`
varying vec3 c3dDetailRound;
varying vec3 c3dDetailEdge;
varying float c3dDetailFinish;
// What a face of a car is made of, where its mesh says (\`finishes\`): 1 plated metal, 2 and 3 the lens of a lamp,
// 4 rubber, 5 moulded plastic, 6 paint whatever its colour, 7 a cast and machined alloy, 8 cast iron, 9 paint with
// flakes of metal in it, 10 paint under a deep polished coat, 11 paint with no shine to it.
float c3dDetailChrome = 0.0, c3dDetailLens = 0.0, c3dDetailRubber = 0.0, c3dDetailSatin = 0.0, c3dDetailCoat = 0.0, c3dDetailAlloy = 0.0, c3dDetailIron = 0.0, c3dDetailFlake = 0.0, c3dDetailGloss = 0.0, c3dDetailMatte = 0.0;`,
  normal: /* glsl */`
        // A mesh that was not given its edges has none to turn.
        if (dot(c3dDetailRound, c3dDetailRound) > 0.25) {
          // Within a finger's width of a sharp edge the panel turns over it, and the turn catches the light. Left
          // out once it is finer than a pixel.
          float pixel = max(length(dFdx(c3dDetailAt)), length(dFdy(c3dDetailAt)));
          float near = min(c3dDetailEdge.x, min(c3dDetailEdge.y, c3dDetailEdge.z));
          float turn = (1.0 - smoothstep(0.0, 0.028, near)) * (1.0 - smoothstep(0.02, 0.09, pixel));
          normal = normalize(mix(normal, normalize(c3dDetailRound), turn));
        }`,
};

/**
 * What a face of a building is made of, where its mesh says (`finishes`): 5 the oil paint of joinery, 6 bare sheet
 * metal, 7 masonry. The numbers a vehicle uses (1 to 4) mean nothing here.
 */
const made = {
  vertex: /* glsl */`
attribute float c3dFinish;
varying float c3dDetailFinish;` + streetGround.vertex.declarations,
  project: /* glsl */`
        c3dDetailFinish = c3dFinish;` + streetGround.vertex.project,
  fragment: /* glsl */`
varying float c3dDetailFinish;`,
};

/** Gives `material` the detail of a real surface, in place. Returns what takes it off again; doing it twice is harmless. */
export function surfaceDetail(material: Material, detail: SurfaceDetail = {}): () => void {
  const glass = detail.surface === 'glass', paint = detail.surface === 'paint', lawn = detail.surface === 'grass', plant = detail.surface === 'plant';
  if (glass && material instanceof MeshPhysicalMaterial) {
    material.roughness = Math.min(material.roughness, 0.06);
    material.metalness = 0;
  }
  const before = material instanceof MeshPhysicalMaterial ? { roughness: material.roughness, clearcoat: material.clearcoat, clearcoatRoughness: material.clearcoatRoughness } : undefined;
  if (paint && material instanceof MeshPhysicalMaterial) {
    // Paint under a clear coat: the coat mirrors, the colour under it does not.
    material.clearcoat = 1;
    material.clearcoatRoughness = 0.05;
  }
  // A car's coat and its plated parts mirror the street it stands in, not only the sky (see `glassStreet`).
  const street = paint ? glassStreet(material) : undefined;
  material.userData.constructive3dDetail = detail.surface ?? 'fine';
  const remove = patchMaterialShader(material, 'constructive-3d-detail-' + (detail.surface ?? 'fine'), shader => {
    Object.assign(shader.uniforms, { c3dDetailDark: windowFrame.night, c3dDetailGlow: lensGlowOf(material) ?? { value: new Color(0, 0, 0) }, c3dDetailTime: waterFrame.time, c3dDetailSun: waterFrame.sun, c3dDetailSunColor: waterFrame.sunColor, c3dDetailWet: waterFrame.wet, c3dDetailRain: waterFrame.rain }, paint || glass ? {} : pavementUniforms(detail.pavement), paint ? glassStreetUniforms : {});
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + vertex + (paint ? turned.vertex : glass ? '' : made.vertex))
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_COLOR
        {
          // Leaves move: a slow lean with the wind and a quicker shiver, more the higher up the plant they are.
          // A leaf is known by its green, so nothing moves that is known to be something else: a thing that
          // glows (the green lens of a signal), a face that says what it is made of, paint and glass.
          float c3dDetailGreen = smoothstep(0.02, 0.12, color.g - max(color.r * 1.06, color.b * 1.15));
          float c3dDetailStill = ${glass || paint ? '0.0' : 'step(c3dDetailGlow.r + c3dDetailGlow.g + c3dDetailGlow.b, 0.0) * step(c3dFinish, 0.5)'};
          float c3dDetailSway = c3dDetailGreen * min(max(position.y, 0.0), 12.0) * 0.012 * c3dDetailStill;
          transformed.x += (sin(c3dDetailTime * 0.9 + position.z * 0.31) + 0.35 * sin(c3dDetailTime * 3.7 + position.x * 2.1 + position.y * 1.7)) * c3dDetailSway;
          transformed.z += (cos(c3dDetailTime * 0.7 + position.x * 0.27) + 0.35 * sin(c3dDetailTime * 4.1 + position.z * 1.9)) * c3dDetailSway * 0.7;
        }
        #endif`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        {
          vec4 c3dDetailWorld = vec4(transformed, 1.0);
          vec3 c3dDetailNormal = objectNormal;
          #ifdef USE_INSTANCING
            c3dDetailWorld = instanceMatrix * c3dDetailWorld;
            c3dDetailNormal = mat3(instanceMatrix) * c3dDetailNormal;
          #endif
          c3dDetailAt = (modelMatrix * c3dDetailWorld).xyz;
          c3dDetailFacing = normalize(mat3(modelMatrix) * c3dDetailNormal);
        }` + (paint ? turned.project : glass ? '' : made.project));
    const color = paint ? /* glsl */`
        {
          // Paint is one colour, but not quite even: a little deeper here and there, as a polished panel is.
          diffuseColor.rgb *= 0.94 + 0.12 * c3dDetailNoise(c3dDetailAt.xz * 1.3 + c3dDetailAt.y);
          // Not all of a car is paint. A bumper is plated: a mirror, of no colour of its own. A lamp is a lens over a
          // reflector pressed in small facets, each of which throws back a different piece of the day. A tyre is rubber.
          c3dDetailChrome = step(0.5, c3dDetailFinish) * step(c3dDetailFinish, 1.5);
          c3dDetailLens = step(1.5, c3dDetailFinish) * step(c3dDetailFinish, 3.5);
          c3dDetailRubber = step(3.5, c3dDetailFinish) * step(c3dDetailFinish, 4.5);
          c3dDetailSatin = step(4.5, c3dDetailFinish) * step(c3dDetailFinish, 5.5);
          c3dDetailCoat = step(5.5, c3dDetailFinish) * step(c3dDetailFinish, 6.5);
          c3dDetailAlloy = step(6.5, c3dDetailFinish) * step(c3dDetailFinish, 7.5);
          c3dDetailIron = step(7.5, c3dDetailFinish) * step(c3dDetailFinish, 8.5);
          c3dDetailFlake = step(8.5, c3dDetailFinish) * step(c3dDetailFinish, 9.5);
          c3dDetailGloss = step(9.5, c3dDetailFinish) * step(c3dDetailFinish, 10.5);
          c3dDetailMatte = step(10.5, c3dDetailFinish) * step(c3dDetailFinish, 11.5);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.94, 0.96), c3dDetailChrome);
          float pixel = max(length(dFdx(c3dDetailAt)), length(dFdy(c3dDetailAt)));
          // A lens is pressed in rows of small cushions, each bright in its middle and dark where it meets the next:
          // an even pattern, with a little difference from one cushion to another.
          vec2 lens = c3dDetailFlat(c3dDetailAt, c3dDetailFacing) * 110.0, facet = floor(lens), within = fract(lens) - 0.5;
          float lit = mix(1.0, 0.7 + 0.6 * (1.0 - 3.2 * dot(within, within)) + 0.14 * (c3dDetailHash(facet) - 0.5), (1.0 - smoothstep(0.003, 0.012, pixel)));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * lit, c3dDetailLens);
          // The tread and the wall of a tyre are a duller black than the dust on them.
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * (0.8 + 0.5 * c3dDetailNoise(c3dDetailAt.xy * 9.0 + c3dDetailAt.z * 7.0)), c3dDetailRubber);
          // Metallic paint has flakes of aluminium under its clear coat, each lying its own way: seen near, it
          // sparkles, and from further off it is only brighter where the light comes off it.
          float flake = c3dDetailHash(floor(c3dDetailFlat(c3dDetailAt, c3dDetailFacing) * 2600.0) + floor(c3dDetailAt.y * 2600.0));
          diffuseColor.rgb *= 1.0 + c3dDetailFlake * (flake - 0.4) * 0.5 * (1.0 - smoothstep(0.0006, 0.004, pixel));
          // Cast iron is turned on a lathe, and keeps the fine rings of the tool.
          diffuseColor.rgb *= 1.0 - c3dDetailIron * 0.18 * c3dDetailNoise(vec2(length(c3dDetailAt.xy) * 900.0, 0.5));
        }` : glass ? /* glsl */`
        {
          // Glass is as dark as the room behind it, and rooms differ: curtains drawn in one, a pale wall in another.
          vec2 pane = floor(c3dDetailFlat(c3dDetailAt, c3dDetailFacing) / vec2(1.15, 1.7));
          float room = c3dDetailHash(pane + 3.0);
          diffuseColor.rgb *= mix(0.12, 0.5, room * room);
        }` : /* glsl */`
        {
          float pixel = max(length(dFdx(c3dDetailAt)), length(dFdy(c3dDetailAt)));
          vec2 flat2 = c3dDetailFlat(c3dDetailAt, c3dDetailFacing);
          float leaf = c3dDetailLeaf(diffuseColor.rgb), wall = 1.0 - smoothstep(0.5, 0.8, abs(c3dDetailFacing.y));
          {
            // Stucco, concrete and stone are sand and stones in a paste: darker and lighter grains a few millimetres
            // across, and clouds a step across where the mix or the weather differed.
            float stone = 1.0 - step(0.5, abs(c3dDetailFinish - 7.0));
            float grit = c3dDetailNoise(flat2 * 190.0) * (1.0 - smoothstep(0.002, 0.008, pixel));
            float cloud = c3dDetailNoise(flat2 * 1.7 + 31.0) * (1.0 - smoothstep(0.15, 0.6, pixel));
            diffuseColor.rgb *= 1.0 + stone * ((grit - 0.5) * 0.24 + (cloud - 0.5) * 0.26);
          }
          // Weathering in patches a few steps across, a mottle a hand across and a grain finer than that. Each is
          // left out before it is as small as a pixel: drawn smaller than that it is static, and it crawls.
          float patches = c3dDetailNoise(flat2 * 0.33 + 17.0) - 0.5, mottle = c3dDetailNoise(flat2 * 2.9) - 0.5, grain = c3dDetailNoise(flat2 * 23.0) - 0.5;
          float worn = patches * mix(0.34, 0.2, wall) * (1.0 - smoothstep(0.5, 2.0, pixel)) + mottle * 0.12 * (1.0 - smoothstep(0.05, 0.25, pixel)) + grain * 0.07 * (1.0 - smoothstep(0.004, 0.016, pixel));
          // Rain runs down a wall and leaves it streaked.
          float streak = smoothstep(0.55, 0.95, c3dDetailNoise(vec2(flat2.x * 2.3, flat2.y * 0.22 + 5.0))) * wall * (1.0 - smoothstep(0.03, 0.2, pixel));
          vec3 plain = diffuseColor.rgb * (1.0 + worn) * (1.0 - 0.13 * streak);
          // A road: stones paler than the tar that holds them, laid at different times so no two stretches are one
          // grey, polished where tyres run, and cracked where it has been left.
          c3dDetailTar = c3dDetailRoad(diffuseColor.rgb, c3dDetailFacing);
          if (c3dDetailTar > 0.0 && c3dDetailFinish < 11.5) {
            // Stones of two sizes, and the roughness they leave when they are too far off to tell apart.
            float small = c3dDetailHash(floor(flat2 * 70.0)), large = c3dDetailHash(floor(flat2 * 31.0) + 9.0);
            float stone = (small * small - 0.33) * 0.9 * (1.0 - smoothstep(0.004, 0.0143, pixel)) + (large * large - 0.33) * 0.6 * (1.0 - smoothstep(0.01, 0.032, pixel))
              + (c3dDetailNoise(flat2 * 9.0 + 4.0) - 0.5) * 0.3 * (1.0 - smoothstep(0.03, 0.1, pixel));
            float laid = c3dDetailNoise(flat2 * 0.11 + 31.0), age = smoothstep(0.35, 0.65, laid);
            c3dDetailWorn = smoothstep(0.3, 0.8, c3dDetailNoise(flat2 * 0.21 + 3.0) * 0.65 + c3dDetailNoise(flat2 * 0.8) * 0.35);
            // Cracks run from one weak place to the next, a step or two apart, and gather where the road is old.
            vec2 bent = flat2 + (vec2(c3dDetailNoise(flat2 * 1.7), c3dDetailNoise(flat2 * 1.7 + 8.0)) - 0.5) * 0.5;
            float crack = (1.0 - smoothstep(0.0, 0.016 + pixel * 0.6, c3dDetailCells(bent * 0.62))) * smoothstep(0.5, 0.8, c3dDetailNoise(flat2 * 0.13 + 60.0)) * (1.0 - smoothstep(0.08, 0.4, pixel));
            vec3 road = diffuseColor.rgb * mix(0.78, 1.45, age) * (1.0 + stone) * (1.0 + 0.22 * mottle) * (1.0 + 0.12 * c3dDetailWorn);
            road *= 1.0 - 0.6 * crack;
            plain = mix(plain, road, c3dDetailTar);
          }
          // The ground of a street, where the mesh says what it is made of (see \`streetGround\`).${streetGround.color}
          // After rain (\`world wet\`) what lies flat is wet: darker, with a sheen, and a mirror where water stands in
          // its hollows. The wetter it is, the more of it is under water. Grass does not show it.
          if (c3dDetailWet > 0.0) {
            float hollow = c3dDetailNoise(flat2 * 0.23 + 71.0) * 0.65 + c3dDetailNoise(flat2 * 0.9 + 12.0) * 0.35;
            // Ground does not dry all at once. Soaked, all of it is wet; as it dries, the wet draws back into
            // patches some metres across with dry ground between, and the last of it is a few dark places.
            float drying = c3dDetailNoise(flat2 * 0.07 + 5.0) * 0.6 + c3dDetailNoise(flat2 * 0.37 + 31.0) * 0.4;
            c3dDetailDamp = smoothstep(0.8, 0.97, c3dDetailFacing.y) * (1.0 - leaf) * smoothstep(0.0, 0.3, c3dDetailWet * 1.3 - drying);
            // Water stands in the hollows, and in the tracks that tyres have worn in a road.
            c3dDetailPool = c3dDetailDamp * smoothstep(0.66 - 0.28 * c3dDetailWet, 0.74 - 0.28 * c3dDetailWet, hollow + 0.1 * c3dDetailWorn);
            c3dDetailSheen = c3dDetailNoise(flat2 * 1.3 + 9.0);
            // What soaks water up goes dark with it: a road, concrete, bare wood, earth. What sheds it (paint, metal,
            // glazed tile) hardly changes colour, and only shines.
            plain *= 1.0 - mix(0.16, 0.56, smoothstep(0.3, 0.85, roughness)) * c3dDetailDamp;
          }
          // A leaf: dark in its clumps and light at their edges, lighter on top than underneath, and never one green.
          float clump = c3dDetailNoise(c3dDetailAt.xz * 1.9 + c3dDetailAt.y * 0.8) * 0.6 + c3dDetailNoise(c3dDetailAt.xy * 6.3 + c3dDetailAt.z * 2.1) * 0.4;
          vec3 leafy = diffuseColor.rgb * (0.62 + 0.76 * clump) * (0.84 + 0.3 * max(c3dDetailFacing.y, 0.0));
          leafy = mix(leafy, leafy * vec3(1.22, 1.08, 0.62), smoothstep(0.55, 0.95, c3dDetailNoise(c3dDetailAt.xz * 0.6 + 40.0)) * 0.5);
          diffuseColor.rgb = mix(plain, leafy, leaf * (1.0 - smoothstep(0.3, 1.5, pixel)));
          // Grass lying flat is a sward and not a leaf. It grows thicker and deeper green in one place and thin and
          // dry in another, a stride or a few apart; it stands in tufts a hand across; and close to, it is blades,
          // each a streak a finger long lying its own way. Each is left out before it is a pixel across.
          float sward = ${lawn ? '1.0' : 'leaf'} * smoothstep(0.8, 0.97, c3dDetailFacing.y);
          // (Ground of several kinds is a sward only where it is grass.)
          #ifdef C3D_GROUND_BLEND
            sward *= 1.0 - c3dBlendCover;
          #endif
          if (sward > 0.0) {
            vec2 g = c3dDetailAt.xz;
            float thick = c3dDetailNoise(g * 0.9 + 21.0), dry = smoothstep(0.6, 0.9, c3dDetailNoise(g * 0.27 + 55.0) * 0.7 + c3dDetailNoise(g * 1.3 + 8.0) * 0.3);
            float tufts = 1.0 - smoothstep(0.03, 0.1, pixel), tuft = c3dDetailTuft(g);
            float turn = c3dDetailHash(floor(g * 38.0)) * 6.2831853;
            vec2 lie = vec2(cos(turn), sin(turn));
            float blade = (c3dDetailNoise(vec2(dot(g, lie) * 34.0, dot(g, vec2(-lie.y, lie.x)) * 280.0)) - 0.5) * (1.0 - smoothstep(0.0012, 0.004, pixel));
            vec3 grass = diffuseColor.rgb * (0.76 + 0.5 * thick) * (1.0 + (tuft - 0.5) * 0.3 * tufts + blade * 0.7);
            grass = mix(grass, grass * vec3(1.38, 1.12, 0.55), dry * 0.5);
            // A low sun lights one side of every tuft and leaves the other in shade: that is what shows a lawn to be
            // grass and not paint. (The tufts are not built; the shade is how much higher the grass is toward the sun.)
            float low = 1.0 - smoothstep(0.1, 0.8, c3dDetailSun.y);
            vec2 sunward = c3dDetailSun.xz / max(length(c3dDetailSun.xz), 1e-4);
            grass *= 1.0 + clamp((tuft - c3dDetailTuft(g + sunward * 0.04)) * 1.5, -0.3, 0.3) * low * tufts * step(0.0, c3dDetailSun.y);
            // Seen aslant it is the sides of the blades one sees, with the light in them: paler and yellower than
            // looking down into it, at the dark between them.
            vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
            float aslant = 1.0 - abs(dot(normalize(vViewPosition), up));
            grass *= mix(vec3(0.86), vec3(1.2, 1.17, 0.98), aslant * aslant);
            diffuseColor.rgb = mix(diffuseColor.rgb, grass, sward * (1.0 - smoothstep(0.6, 3.0, pixel)));
          }
        }`;
    const normal = paint ? turned.normal : glass ? /* glsl */`
        {
          // No two panes sit quite in one plane, so each mirrors a different piece of the sky.
          vec2 pane = floor(c3dDetailFlat(c3dDetailAt, c3dDetailFacing) / vec2(1.15, 1.7));
          vec3 lean = vec3(c3dDetailHash(pane) - 0.5, c3dDetailHash(pane + 7.0) - 0.5, 0.0) * 0.05;
          normal = normalize(normal + lean);
        }` : /* glsl */`
        {
          // The grain as relief: light catches it unevenly.
          float pixel = max(length(dFdx(c3dDetailAt)), length(dFdy(c3dDetailAt)));
          vec2 flat2 = c3dDetailFlat(c3dDetailAt, c3dDetailFacing);
          // Each size of it is gone before it is a pixel across, or it would be static.
          float height = c3dDetailNoise(flat2 * 23.0) * 0.6 * (1.0 - smoothstep(0.004, 0.016, pixel)) + c3dDetailNoise(flat2 * 61.0) * 0.4 * (1.0 - smoothstep(0.0015, 0.006, pixel))
            + c3dDetailNoise(flat2 * 7.0 + 2.0) * 1.2 * (1.0 - smoothstep(0.02, 0.07, pixel));
          vec3 dpdx = dFdx(-vViewPosition), dpdy = dFdy(-vViewPosition);
          vec3 r1 = cross(dpdy, normal), r2 = cross(normal, dpdx);
          float det = dot(dpdx, r1);
          vec3 slope = sign(det) * (dFdx(height) * r1 + dFdy(height) * r2);
          // Standing water is flat, whatever is under it. A wet road is not: it rises and falls a little over a step
          // or two, which is what draws a lamp's light out along it.
          float lie = c3dDetailNoise(flat2 * 2.3 + 6.0) * (1.0 - smoothstep(0.08, 0.3, pixel)) * c3dDetailDamp * (1.0 - c3dDetailPool);
          // While it rains, the water that stands is ringed where the drops fall.
          if (c3dDetailRain > 0.0) lie += c3dDetailRain * c3dDetailPool * (c3dDetailRings(flat2 * 7.0, c3dDetailTime) + c3dDetailRings(flat2 * 4.6 + 0.37, c3dDetailTime + 0.5)) * 0.12 * (1.0 - smoothstep(0.012, 0.05, pixel));
          vec3 swell = sign(det) * (dFdx(lie) * r1 + dFdy(lie) * r2);
          // On a sliver of a triangle seen from far off the pixels beside this one are off its edge, and what they
          // say of the surface can come to nothing at all: a normal of no length is no number, and shows as a
          // white point that blooms. There the surface keeps the normal it had.
          vec3 bent = abs(det) * normal - slope * 0.004 * (1.0 - c3dDetailPool) * (1.0 - step(0.5, c3dPaveIsTar + c3dPaveIsConcrete + c3dPaveIsLine)) - swell * 0.03;
          float bentLength = dot(bent, bent);
          if (bentLength > 1e-20 && bentLength < 1e20) normal = bent * inversesqrt(bentLength);
        }${streetGround.normal}`;
    const emissive = paint ? /* glsl */`
        // A lens has the daylight in it: it is never as dark as paint of its colour in shade.
        totalEmissiveRadiance += diffuseColor.rgb * c3dDetailSunColor * 0.035 * c3dDetailLens;` : glass ? '' : /* glsl */`
        // A face that is lit from within (a mesh's \`finishes\`: ${LIT_FINISH}), as the name over a shop is: after dark it is its own colour, shining.
        totalEmissiveRadiance += diffuseColor.rgb * smoothstep(0.15, 0.5, c3dDetailDark.x) * (${LIT_SHINES.toFixed(1)} * (1.0 - step(0.5, abs(c3dDetailFinish - ${LIT_FINISH.toFixed(1)}))) + ${LIT_PANEL.toFixed(2)} * (1.0 - step(0.5, abs(c3dDetailFinish - ${(LIT_FINISH + 1).toFixed(1)}))));
        {
          // A leaf lets light through: about as much as it throws back, and yellower, the blue having been taken
          // up on the way. What it lets through is kept for where the lights are counted.
          c3dDetailLeafy = c3dDetailLeaf(diffuseColor.rgb);
          c3dDetailThin = diffuseColor.rgb * vec3(1.3, 1.12, 0.36) * c3dDetailLeafy;
          // (Of the sun and the sky it is the leaf's colour in the light that comes through: see \`LEAF_DAY\`.)
          c3dDetailThinDay = ${plant ? `c3dDetailLeafDay(diffuseColor.rgb, ${LEAF_DAY.toFixed(2)}) * vec3(1.3, 1.12, 0.36) * c3dDetailLeafy` : 'c3dDetailThin'};
          // (Patches about half a metre across, two sizes of them, spread even from 0 to 1.)
          if (c3dDetailLeafy > 0.0) c3dDetailPatch = clamp((c3dDetailNoise3(c3dDetailAt * 1.9) * 0.65 + c3dDetailNoise3(c3dDetailAt * 4.3 + 11.0) * 0.35 - 0.5) * 2.6 + 0.5, 0.0, 1.0);
          // (And dapples a hand across and less, for the leaves of one spray standing in each other's light: where
          // they are too small to be seen apart, the share of them that is lit.)
          float c3dDetailSeen = length(fwidth(c3dDetailAt));
          if (c3dDetailLeafy > 0.0) c3dDetailOpen = mix(${LEAF_AMONG.toFixed(2)}, smoothstep(-0.1, 0.1, clamp((c3dDetailNoise3(c3dDetailAt * 8.0 + 3.0) * 0.6 + c3dDetailNoise3(c3dDetailAt * 17.0 + 7.0) * 0.4 - 0.5) * 2.6 + 0.5, 0.0, 1.0) - ${(1 - LEAF_AMONG).toFixed(2)}), 1.0 - smoothstep(0.03, 0.12, c3dDetailSeen));
        }${streetGround.glow}`;
    // A road worn smooth is not as rough as one newly laid: it takes a sheen from a lamp or a low sky.
    const roughness = paint ? /* glsl */`
        roughnessFactor = mix(mix(mix(roughnessFactor, 0.07, c3dDetailChrome), 0.14, c3dDetailLens), 0.93, c3dDetailRubber);
        // Plastic trim has a sheen and no more; an alloy is bright but not a mirror; iron is duller; flakes scatter the light.
        roughnessFactor = mix(mix(mix(mix(roughnessFactor, 0.46, c3dDetailSatin), 0.27, c3dDetailAlloy), 0.48, c3dDetailIron), 0.34, c3dDetailFlake);
        roughnessFactor = mix(roughnessFactor, 0.62, c3dDetailMatte);` : glass ? '' : /* glsl */`
        roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 0.6), c3dDetailTar * (0.4 + 0.6 * c3dDetailWorn));${streetGround.roughness}
        // Wet, it has a film of water over it; under standing water it is a mirror.
        // (The film is thin in one place and full in the next, so a lamp's light is drawn out along a wet road in
        // streaks, not as one even glow.)
        roughnessFactor = mix(mix(roughnessFactor, min(roughnessFactor, mix(0.2, 0.46, c3dDetailSheen)), c3dDetailDamp), 0.08, c3dDetailPool);
        {
          // What the mesh says a face is made of. Joinery is painted in oil and takes a soft light from the sky;
          // sheet metal is smoother still; brick, stone and concrete have no sheen whatever the scene says.
          float c3dDetailOil = 1.0 - step(0.5, abs(c3dDetailFinish - 5.0)), c3dDetailSheet = 1.0 - step(0.5, abs(c3dDetailFinish - 6.0)), c3dDetailStone = 1.0 - step(0.5, abs(c3dDetailFinish - 7.0));
          // (Not a mirror's gloss: the sun in a face of it is a soft light, not a spark.)
          roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 0.45), c3dDetailOil);
          // The boards of a wall are painted flatter than the joinery round them: a sheen, where the trim has a gloss.
          roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 0.66), 1.0 - step(0.5, abs(c3dDetailFinish - 8.0)));
          roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 0.3), c3dDetailSheet);
          roughnessFactor = mix(roughnessFactor, max(roughnessFactor, 0.96), c3dDetailStone);
        }`;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + declarations + (paint ? turned.fragment : glass ? '' : made.fragment + streetGround.declarations))
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>' + roughness)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>' + (paint ? '\n        metalnessFactor = mix(mix(mix(mix(mix(metalnessFactor, 1.0, c3dDetailChrome), 0.5, c3dDetailLens), 0.92, c3dDetailAlloy), 0.85, c3dDetailIron), 0.55, c3dDetailFlake);' : glass ? '' : '\n        metalnessFactor = mix(metalnessFactor, max(metalnessFactor, 0.7), 1.0 - step(0.5, abs(c3dDetailFinish - 6.0)));'))
      .replace('#include <color_fragment>', '#include <color_fragment>' + color)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + normal)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>' + emissive);
    // Light through a leaf. A face turned from a light is still lit by it if it is thin: by what falls on its far
    // side, less what the leaf keeps. So the underside of a leaf in the sun is bright, and one in another's shadow
    // is not, the shadow being counted before the light is. The same holds for the light of the sky.
    if (!paint && !glass) shader.fragmentShader = shader.fragmentShader
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
        void c3dDetailDirect(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
          // A lamp that casts no shadow would light every leaf of a crown, the ones behind as bright as the ones in
          // front, and through them all: a tree beside a lamp would be a green lantern. Which leaves see the lamp is
          // not known without its shadow, but how many is: nearly all of those next the lamp, and fewer the deeper
          // in, down to the few that any lamp finds through the gaps. So that share of the crown is lit, in
          // patches, and the rest is not: lit sprays against dark ones.
          IncidentLight lit = directLight;
          if (c3dDetailBare > 0.0 && c3dDetailLeafy > 0.0) {
            float share = max(exp(-c3dDetailFar / ${LEAF_REACH.toFixed(2)}), ${LEAF_SEEN.toFixed(3)});
            lit.color *= mix(1.0, smoothstep(-0.12, 0.12, c3dDetailPatch - (1.0 - share)), c3dDetailBare * c3dDetailLeafy);
          }
          // (Of a plant, what is not leaf is wood, and is held to the same: see \`LEAF_NEAR\`.)
          float c3dDetailHeld = ${plant ? 'max(c3dDetailLeafy, 1.0 - smoothstep(0.0, 0.15, c3dDetailLeafy))' : 'c3dDetailLeafy'};
          if (c3dDetailLamp > 0.0 && c3dDetailHeld > 0.0) lit.color *= mix(1.0, min(1.0, c3dDetailFar * c3dDetailFar / ${(LEAF_NEAR * LEAF_NEAR).toFixed(4)}), c3dDetailHeld);
          // And a spray by a lamp is lit leaf by leaf (\`LEAF_AMONG\`): some of it straight, the rest through one
          // leaf; less shows on a leaf's far side than on its lit face; and its lit face is paler than its green.
          PhysicalMaterial seen = material;
          float back = 1.0;
          if (c3dDetailLamp > 0.0 && c3dDetailLeafy > 0.0) {
            lit.color *= mix(vec3(1.0), mix(vec3(${LEAF_THROUGH.map(part => part.toFixed(2)).join(', ')}), vec3(1.0), c3dDetailOpen), c3dDetailLeafy);
            back = mix(1.0, ${LEAF_BACK.toFixed(2)}, c3dDetailLeafy);
${plant ? `
            seen.diffuseContribution = mix(material.diffuseContribution, vec3(dot(material.diffuseContribution, vec3(0.2126, 0.7152, 0.0722))), ${LEAF_PALE.toFixed(2)} * c3dDetailLeafy);
          } else if (c3dDetailLeafy > 0.0) {
            // Under the sun a leaf is not as green as its green (\`LEAF_DAY\`).
            seen.diffuseContribution = c3dDetailLeafDay(material.diffuseContribution, ${LEAF_DAY.toFixed(2)});` : ''}
          }
          RE_Direct_Physical(lit, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, seen, reflectedLight);
          reflectedLight.directDiffuse += saturate(dot(-geometryNormal, lit.direction)) * lit.color * RECIPROCAL_PI * (c3dDetailLamp > 0.0 ? c3dDetailThin : c3dDetailThinDay) * back;${streetGround.beads}
        }
        #undef RE_Direct
        #define RE_Direct c3dDetailDirect`)
      .replace('#include <lights_fragment_end>', `${plant ? `
        // The sky's light on a leaf, as the sun's and more (\`LEAF_SKY\`).
        if (c3dDetailLeafy > 0.0) material.diffuseContribution = c3dDetailLeafDay(material.diffuseContribution, ${LEAF_SKY.toFixed(2)});` : ''}
        #include <lights_fragment_end>
        #if defined( USE_ENVMAP ) && defined( RE_IndirectDiffuse )
          reflectedLight.indirectDiffuse += getIBLIrradiance(-geometryNormal) * RECIPROCAL_PI * c3dDetailThinDay;
        #endif`);
    // Wet ground at the height a scene says mirrors what stands on it, not only the sky (see \`wetMirror\`).
    if (!paint && !glass) {
      Object.assign(shader.uniforms, { c3dWetMirror: wetMirrorUniforms.map, c3dWetMirrorMatrix: wetMirrorUniforms.matrix, c3dWetMirrorHow: wetMirrorUniforms.how });
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D c3dWetMirror;\nuniform mat4 c3dWetMirrorMatrix;\nuniform vec4 c3dWetMirrorHow;')
        .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        #if defined( RE_IndirectSpecular )
        if (c3dWetMirrorHow.x > 0.5 && c3dDetailDamp > 0.0) {
          // Where this place is in the picture of the scene mirrored, were the ground at the mirror's height here.
          vec4 c3dWetAt = c3dWetMirrorMatrix * vec4(c3dDetailAt.x, c3dWetMirrorHow.y, c3dDetailAt.z, 1.0);
          float c3dWetHere = c3dDetailDamp * (1.0 - smoothstep(${WET_MIRROR_NEAR.toFixed(3)}, ${(WET_MIRROR_NEAR * 2.5).toFixed(3)}, abs(c3dDetailAt.y - c3dWetMirrorHow.y)));
          if (c3dWetAt.w > 0.0 && c3dWetHere > 0.0) {
            // The slope of the film here swings what it mirrors: up or down by twice its lean toward the eye, and
            // across by twice its lean to the side times how steeply the ground is looked down on.
            vec3 c3dWetFacing = inverseTransformDirection(normal, viewMatrix);
            vec2 c3dWetLean = c3dWetFacing.xz / max(abs(c3dWetFacing.y), 0.3), c3dWetEye = cameraPosition.xz - c3dDetailAt.xz;
            c3dWetEye /= max(length(c3dWetEye), 1e-4);
            float c3dWetDown = clamp((cameraPosition.y - c3dDetailAt.y) / max(length(cameraPosition - c3dDetailAt), 1e-4), 0.0, 1.0);
            vec2 c3dWetSwing = clamp(vec2(dot(c3dWetLean, vec2(-c3dWetEye.y, c3dWetEye.x)) * c3dWetDown * c3dWetMirrorHow.z, -dot(c3dWetLean, c3dWetEye) * c3dWetMirrorHow.w), vec2(-0.03, -0.2), vec2(0.03, 0.2));
            vec2 c3dWetUv = c3dWetAt.xy / c3dWetAt.w;
            // Slopes too small to see draw the image out toward the eye. It is read nine times along that, each at a
            // place of its own from one pixel to the next, from a picture as blurred as the readings are far apart.
            float c3dWetReach = min(material.roughness * material.roughness * ${WET_DRAWN.toFixed(2)}, ${WET_DRAWN_MOST.toFixed(3)}) * c3dWetMirrorHow.w;
            float c3dWetLod = clamp(log2(1.0 + c3dWetReach * 0.18 * float(textureSize(c3dWetMirror, 0).y)), 0.0, 2.5);
            float c3dWetShift = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
            vec4 c3dWetSeen = vec4(0.0);
            float c3dWetAll = 0.0;
            for (int i = -4; i <= 4; i++) {
              float t = (float(i) + c3dWetShift) / 4.5, w = exp(-2.5 * t * t);
              vec4 c3dWetOne = textureLod(c3dWetMirror, clamp(c3dWetUv + c3dWetSwing + vec2(0.0, c3dWetReach * t), 0.002, 0.998), c3dWetLod);
              // What is brighter than white in the picture is a light, and a picture cannot hold how bright a light
              // is: each reading of one is given back some of that, before it is drawn out and lost among the rest.
              c3dWetOne.rgb *= 1.0 + ${WET_LIGHTS.toFixed(1)} * smoothstep(0.5, 2.0, max(c3dWetOne.r, max(c3dWetOne.g, c3dWetOne.b)));
              c3dWetSeen += w * c3dWetOne;
              c3dWetAll += w;
            }
            c3dWetSeen /= c3dWetAll;
            // The picture holds light over what it covered: where it is empty the sky shows, as it did.
            float c3dWetKept = c3dWetHere * (1.0 - smoothstep(0.985, 1.0, max(abs(c3dWetUv.x * 2.0 - 1.0), abs(c3dWetUv.y * 2.0 - 1.0))));
            radiance = mix(radiance, c3dWetSeen.rgb + radiance * (1.0 - c3dWetSeen.a), c3dWetKept);
          }
        }
        #endif`);
    }
    // (Each lamp says, as it is counted, whether it casts a shadow and how far off it is. The sun says it casts one.)
    if (!paint && !glass) shader.fragmentShader = lightsWrittenOut(shader.fragmentShader)
      .replace('getPointLightInfo( pointLight, geometryPosition, directLight );', 'getPointLightInfo( pointLight, geometryPosition, directLight );\n\t\tc3dDetailBare = 1.0; c3dDetailLamp = 1.0; c3dDetailFar = distance( pointLight.position, geometryPosition ); c3dPaveLamp = 1.0;')
      .replace('pointLightShadow = pointLightShadows[ i ];', 'pointLightShadow = pointLightShadows[ i ];\n\t\tc3dDetailBare = 1.0 - pointLightShadow.shadowIntensity;')
      .replace('getSpotLightInfo( spotLight, geometryPosition, directLight );', 'getSpotLightInfo( spotLight, geometryPosition, directLight );\n\t\tc3dDetailBare = 1.0; c3dDetailLamp = 1.0; c3dDetailFar = distance( spotLight.position, geometryPosition ); c3dPaveLamp = 1.0;')
      .replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n\t\tc3dPaveLamp = 0.0;')
      .replace('spotLightShadow = spotLightShadows[ i ];', 'spotLightShadow = spotLightShadows[ i ];\n\t\tc3dDetailBare = 1.0 - spotLightShadow.shadowIntensity;')
      .replace('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )', 'c3dDetailBare = 0.0; c3dDetailLamp = 0.0;\n#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )');
    // Tyres, trim and dark glass have no clear coat: only what is painted a colour does, or what says it is paint.
    if (paint) shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          material.clearcoat *= max(smoothstep(0.02, 0.09, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b))), c3dDetailCoat + c3dDetailFlake + c3dDetailGloss) * (1.0 - c3dDetailRubber) * (1.0 - c3dDetailSatin) * (1.0 - c3dDetailAlloy) * (1.0 - c3dDetailIron) * (1.0 - c3dDetailMatte);
          // A car's coat is not a mirror: it is thinner and a little soft, so a lamp shows in it as a glow and not a spark.
          material.clearcoat *= 1.0 - 0.45 * (c3dDetailCoat + c3dDetailFlake);
          material.clearcoatRoughness = max(material.clearcoatRoughness, 0.2 * (c3dDetailCoat + c3dDetailFlake));
        #endif`)
      .replace('#include <common>', '#include <common>\nuniform samplerCube c3dStreet;\nuniform float c3dStreetOn;')
      // What a car mirrors of the street. Its coat shows the houses and trees it passes, softly, as a coat that is not
      // a mirror does (the picture of the street is read where it is as blurred as the coat is rough), and as strongly
      // as a coat mirrors at the angle it is seen at; its plated parts show them sharp. Where the picture of the
      // street is empty it mirrors the sky, as before.
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        if (c3dStreetOn > 0.5) {
          #ifdef USE_CLEARCOAT
          {
            vec3 c3dStreetWay = inverseTransformDirection(reflect(-geometryViewDir, geometryClearcoatNormal), viewMatrix);
            vec4 c3dStreetSeen = textureLod(c3dStreet, c3dStreetWay, 1.0 + 9.0 * material.clearcoatRoughness);
            float c3dStreetShare = 0.04 + 0.96 * pow(1.0 - saturate(dot(geometryClearcoatNormal, geometryViewDir)), 5.0);
            clearcoatSpecularIndirect = mix(clearcoatSpecularIndirect, c3dStreetSeen.rgb * c3dStreetShare, saturate(c3dStreetSeen.a));
          }
          #endif
          {
            vec3 c3dStreetWay = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix);
            vec4 c3dStreetSeen = textureLod(c3dStreet, c3dStreetWay, 1.5);
            reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, c3dStreetSeen.rgb * 0.8, saturate(c3dStreetSeen.a) * c3dDetailChrome);
          }
        }`);
    // A coat or plate gives back of a lamp no more than a glint (LAMP_GLINT), whenever a lamp is lit.
    if (paint) shader.fragmentShader = lampGlintCapped(shader.fragmentShader, LAMP_GLINT);
    // A dry road gives back of the lamps a sheen (ROAD_GLINT). What is not road, and a wet road, are as they were.
    // (And whatever else lies flat gives back the glint of a dipped beam so too, each beam's on its own: the paint
    // of a crossing, a sidewalk, and all of a wet street, where the headlamp itself is in the image it mirrors.)
    else if (!glass) shader.fragmentShader = dippedGlintPressed(lampGlintPressed(shader.fragmentShader, ROAD_GLINT, 'c3dDetailTar * (1.0 - c3dDetailDamp)'), ROAD_GLINT, 'smoothstep(0.8, 0.97, c3dDetailFacing.y) * (1.0 - c3dDetailTar * (1.0 - c3dDetailDamp))');
  });
  // (Any of them drawn first draws the image: it is wanted before the first wet ground is.)
  const mirrored = !paint && !glass ? wetMirrored(material) : undefined;
  return () => {
    remove();
    mirrored?.();
    street?.();
    if (before && material instanceof MeshPhysicalMaterial) Object.assign(material, before);
    delete material.userData.constructive3dDetail;
  };
}
