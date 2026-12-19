import { CustomBlending, DstColorFactor, OneFactor, ShaderMaterial, ZeroFactor } from 'three';

/**
 * A mesh that is shade and not a thing: what is behind it is drawn darker by it.
 *
 * A small thing lying on the ground keeps the sky off the ground about it, and it is by that ring of shade under
 * it that the eye takes it to be lying there and not hanging over the place. A shadow drawn over a whole scene has
 * no room for it: a stone is smaller than one of its squares. So what lies on the ground brings its own: a mesh
 * marked `shade: true`, flat on the ground under the thing, whose colours are what the ground is to be multiplied
 * by at each corner: 1 where it is to be left as it is, less where it is to be darker.
 *
 * It is drawn after what is solid, over it, and hides nothing: it writes no depth, so two of them overlapping
 * darken the ground twice, as two things close together do.
 */
let made: ShaderMaterial | undefined;
export function contactShade(): ShaderMaterial {
  return made ??= new ShaderMaterial({
    name: 'constructive-3d-contact-shade',
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    // What is there already, times this: nothing added.
    blending: CustomBlending, blendSrc: DstColorFactor, blendDst: ZeroFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
    // It lies in the ground's own plane, and is drawn as if a little nearer.
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    toneMapped: false,
    fog: false,
    vertexShader: /* glsl */`
      varying vec3 c3dShade;
      void main() {
        c3dShade = color;
        vec4 at = vec4(position, 1.0);
        #ifdef USE_INSTANCING
        at = instanceMatrix * at;
        #endif
        gl_Position = projectionMatrix * modelViewMatrix * at;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 c3dShade;
      void main() {
        gl_FragColor = vec4(clamp(c3dShade, 0.0, 1.0), 1.0);
      }`,
  });
}
