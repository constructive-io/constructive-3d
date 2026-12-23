import type { Material } from 'three';

import { gridNumberShader } from './grid-number.js';
import { patchMaterialShader } from './material-shader.js';

/**
 * Things that stand in the ground and are drawn only so far off sink into it before they go.
 *
 * Grass is drawn blade by blade out to some distance, and beyond that the ground's own image is the grass. Where
 * the blades stop there is a line across the lawn: rough on this side of it and smooth on that, and it follows
 * the eye. Nothing can be done at the line itself, since blades and an image of grass are not alike. So there is
 * no line: from `from` to `to` scene units off, each thing is drawn shorter, down to nothing, and the ground
 * comes up through it. Each has a number of its own from where it stands and is gone a little sooner or later
 * than its neighbour by it, so that no row of them goes together.
 *
 * It is the height of the thing as its mesh has it that shrinks (its own y), about the place it stands.
 */
export function sinkAway(material: Material, from: number, to: number): () => void {
  return patchMaterialShader(material, 'constructive-3d-sink-away', shader => {
    shader.uniforms.c3dSink = { value: [from, to] };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nuniform vec2 c3dSink;\n${gridNumberShader('c3dSink')}`)
      .replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
      #ifdef USE_INSTANCING
      {
        vec3 c3dSinkAt = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        // (Its own number, by the eighth of a unit it stands in: whole numbers, the same in any renderer.)
        highp ivec2 c3dSinkCell = ivec2(floor(c3dSinkAt.xz * 8.0));
        float c3dSinkOwn = c3dSinkUnit(uvec3(uvec2(c3dSinkCell), 0x165667b1u));
        float c3dSinkGone = (distance(c3dSinkAt, cameraPosition) - c3dSink.x) / max(c3dSink.y - c3dSink.x, 1e-4);
        transformed.y *= 1.0 - smoothstep(0.0, 1.0, c3dSinkGone * (1.0 + 0.6 * c3dSinkOwn));
      }
      #endif`);
  });
}
