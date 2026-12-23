import { Material, ShaderChunk, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from 'three';

/**
 * A lit material's fragment shader with the part where each light is counted written out in place of its
 * `#include`, so that more than one patch may change what is done light by light. Written out already, it is
 * left as it is.
 */
export function lightsWrittenOut(fragment: string): string {
  return fragment.replace('#include <lights_fragment_begin>', ShaderChunk.lights_fragment_begin);
}

/** Where, as the lights are counted, the lamps (point and spot lights) are done and the sun comes next. */
const SUN_NEXT = '#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )';

/**
 * A lit material's fragment shader in which no lamp glints brighter than `most`. A lamp is a point to the
 * renderer, with all its light in it: its glint in a smooth face is a spark of many thousands, which blooms into a
 * blaze larger than the lantern and comes and goes whole as the eye or the face moves. What the lamps have given of
 * glint is cut to `most` when the last of them is counted and before the sun is, so the sun's glint is as it was,
 * and it is so at any hour that a lamp is lit: at dusk as at midnight. With `when`, a condition in the shader's
 * own words, it is cut only where that holds.
 */
export function lampGlintCapped(fragment: string, most: number, when?: string): string {
  const cap = most.toFixed(2);
  return lightsWrittenOut(fragment).replace(SUN_NEXT, `${when ? `if (${when}) {\n` : ''}reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(${cap}));
#ifdef USE_CLEARCOAT
  clearcoatSpecularDirect = min(clearcoatSpecularDirect, vec3(${cap}));
#endif
${when ? '}\n' : ''}${SUN_NEXT}`);
}

/**
 * A lit material's fragment shader in which the glint of the lamps is pressed, by `share` (0 to 1, in the shader's
 * own words: how much of a surface that scatters a lamp's glint this is). Where `lampGlintCapped` cuts a glint off
 * flat, this lets it grow ever more slowly: a glint of `most` is given back as seven tenths of that, ten times as
 * much as two and a half, a hundred times as four and a half, in the lamp's own colour. So a rough surface lit at a
 * glancing angle shows a sheen that is brighter toward the lamp and has no edge, where a smooth one would show a
 * patch of white. Counted when the last lamp is and before the sun, as that is.
 */
export function lampGlintPressed(fragment: string, most: number, share: string): string {
  return lightsWrittenOut(fragment).replace(SUN_NEXT, `{
  float c3dGlintIs = max(reflectedLight.directSpecular.r, max(reflectedLight.directSpecular.g, reflectedLight.directSpecular.b));
  if (c3dGlintIs > 0.0) reflectedLight.directSpecular *= mix(1.0, ${most.toFixed(3)} * log(1.0 + c3dGlintIs / ${most.toFixed(3)}) / c3dGlintIs, clamp(${share}, 0.0, 1.0));
}
${SUN_NEXT}`);
}

const SPOT_OWN = 'SpotLight spotLight;', SPOT_LIT = 'getSpotLightInfo( spotLight, geometryPosition, directLight );';
const LIT = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
/**
 * And one in which the glint of each dipped beam (a spot whose `decay` is below nothing: see `dippedBeamShader`) is
 * pressed on its own, as `lampGlintPressed` presses all the lamps' together, by `share`. A wet road is a mirror, and
 * what it gives back of a headlamp is drawn as the lamp's image in it. The beam of that lamp falls on the same
 * water at a glancing angle and would be given back a second time, as a blaze on the road larger and brighter than
 * the lamp. So of a dipped beam a wet road shows a sheen, as a dry one does, and the lamp's image beside it.
 */
export function dippedGlintPressed(fragment: string, most: number, share: string): string {
  const out = lightsWrittenOut(fragment), spot = out.indexOf(SPOT_LIT), lit = spot < 0 ? -1 : out.indexOf(LIT, spot);
  if (lit < 0 || !out.includes(SPOT_OWN) || out.includes('c3dBeamWas')) return out;
  const pressed = out.slice(0, spot) + 'c3dBeamWas = reflectedLight.directSpecular;\n\t\t' + out.slice(spot, lit + LIT.length) + `
		if ( spotLight.decay < 0.0 ) {
			vec3 c3dBeamOwn = reflectedLight.directSpecular - c3dBeamWas;
			float c3dBeamIs = max( c3dBeamOwn.r, max( c3dBeamOwn.g, c3dBeamOwn.b ) );
			if ( c3dBeamIs > 0.0 ) reflectedLight.directSpecular = c3dBeamWas + c3dBeamOwn * mix( 1.0, ${most.toFixed(3)} * log( 1.0 + c3dBeamIs / ${most.toFixed(3)} ) / c3dBeamIs, clamp( ${share}, 0.0, 1.0 ) );
		}` + out.slice(lit + LIT.length);
  return pressed.replace(SPOT_OWN, SPOT_OWN + '\n\tvec3 c3dBeamWas = vec3( 0.0 );');
}

/**
 * And one on which no lamps shine brighter than `most`, taken all together: the matt light of them, as
 * `lampGlintCapped` is the glint. A lamp's light is all in a point and grows as the square of how near it is, so a
 * face a hand's breadth from one is lit hundreds of times brighter than anything else in the picture. Cut where
 * `when` holds, when the last lamp is counted and before the sun is.
 */
export function lampLightCapped(fragment: string, most: number, when?: string): string {
  return lightsWrittenOut(fragment).replace(SUN_NEXT, `${when ? `if (${when}) ` : ''}reflectedLight.directDiffuse = min(reflectedLight.directDiffuse, vec3(${most.toFixed(2)}));
${SUN_NEXT}`);
}

export type MaterialShaderPatch = (shader: WebGLProgramParametersWithUniforms, renderer: WebGLRenderer) => void;

interface Installed {
  readonly baseCompile: Material['onBeforeCompile'];
  readonly baseCacheKey: Material['customProgramCacheKey'];
  readonly patches: Map<string, MaterialShaderPatch>;
  readonly removers: Map<string, () => void>;
  readonly uninstall: () => void;
}

const installed = new WeakMap<Material, Installed>();

function install(material: Material): Installed {
  const patches = new Map<string, MaterialShaderPatch>();
  const { onBeforeCompile, customProgramCacheKey } = material;
  const baseDefaultKey = customProgramCacheKey === Material.prototype.customProgramCacheKey
    ? customProgramCacheKey.call(material)
    : undefined;
  const compile: Material['onBeforeCompile'] = (shader, renderer) => {
    onBeforeCompile.call(material, shader, renderer);
    for (const patch of patches.values()) patch(shader, renderer);
  };
  const cacheKey = () => {
    const base = baseDefaultKey ?? customProgramCacheKey.call(material);
    return patches.size ? base + ':' + [...patches.keys()].join(':') : base;
  };
  material.onBeforeCompile = compile;
  material.customProgramCacheKey = cacheKey;
  const entry: Installed = {
    baseCompile: onBeforeCompile,
    baseCacheKey: customProgramCacheKey,
    patches,
    removers: new Map(),
    uninstall() {
      // If someone wrapped these hooks after us, leave ours in place: with no patches they are pass-throughs.
      if (material.onBeforeCompile !== compile || material.customProgramCacheKey !== cacheKey) return;
      material.onBeforeCompile = onBeforeCompile;
      material.customProgramCacheKey = customProgramCacheKey;
      installed.delete(material);
    },
  };
  installed.set(material, entry);
  return entry;
}

/**
 * Adds a shader patch to a material without clobbering what is already there: the material's own
 * `onBeforeCompile` runs first, then every patch in the order it was added, and the program cache key
 * gains each patch's `key`. Patching a material twice with one key is a no-op.
 * Returns a function that removes the patch; patches can be removed in any order.
 */
export function patchMaterialShader(material: Material, key: string, patch: MaterialShaderPatch): () => void {
  const entry = installed.get(material) ?? install(material);
  const existing = entry.removers.get(key);
  if (existing) return existing;
  entry.patches.set(key, patch);
  material.needsUpdate = true;
  const remove = () => {
    if (entry.removers.get(key) !== remove) return;
    entry.patches.delete(key);
    entry.removers.delete(key);
    material.needsUpdate = true;
    if (!entry.patches.size) entry.uninstall();
  };
  entry.removers.set(key, remove);
  return remove;
}

/**
 * Synchronizes `source`'s `onBeforeCompile`, `customProgramCacheKey`, and registered
 * `patchMaterialShader` patches onto a cloned `target` material, adding new keys and removing
 * keys that were removed from `source` while leaving `preserveKey` (if any) intact.
 */
export function syncMaterialShaderPatches(source: Material, target: Material, preserveKey?: string): void {
  const srcEntry = installed.get(source);
  const dstEntry = installed.get(target);
  if (!srcEntry) {
    if (dstEntry) {
      for (const [key, remove] of [...dstEntry.removers]) {
        if (key !== preserveKey) remove();
      }
    } else {
      if (target.onBeforeCompile !== source.onBeforeCompile) {
        target.onBeforeCompile = source.onBeforeCompile;
        target.needsUpdate = true;
      }
      if (target.customProgramCacheKey !== source.customProgramCacheKey) {
        target.customProgramCacheKey = source.customProgramCacheKey;
        target.needsUpdate = true;
      }
    }
    return;
  }
  if (!dstEntry) {
    target.onBeforeCompile = srcEntry.baseCompile;
    target.customProgramCacheKey = srcEntry.baseCacheKey;
  } else {
    for (const [key, remove] of [...dstEntry.removers]) {
      if (key !== preserveKey && !srcEntry.patches.has(key)) remove();
    }
  }
  for (const [key, patch] of srcEntry.patches) {
    if (key !== preserveKey) patchMaterialShader(target, key, patch);
  }
}
