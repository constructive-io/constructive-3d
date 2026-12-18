import type { Vec3, WorldSnapshot } from '@constructive-3d/core';
import { FogExp2, type Material, type Scene } from 'three';

export const hazeOpticalDepth = /* glsl */ `
float hazeOpticalDepth(vec3 start, vec3 end, float density, float height) {
  float column = distance(start, end);
  if (height > 0.0) {
    float span = abs(end.y - start.y) / height;
    float falloff = span < 0.001 ? 1.0 : (1.0 - exp(-span)) / span;
    column *= exp(clamp(-min(start.y, end.y) / height, -40.0, 40.0)) * falloff;
  }
  return density * column;
}
`;

/** Clear air: how much it scatters in a metre at the ground (a hill pales by a third in ten kilometres), and the height over which it thins. */
export const AIR_DENSITY = 4e-5, AIR_HEIGHT = 1500;

export class Constructive3DHaze {
  private readonly fog = new FogExp2(0xffffff, 0);
  private readonly density = { value: 0 };
  private readonly height = { value: 0 };

  /**
   * `air`, where the sky is worked out, is that sky at the horizon and how much dust is in it. Then distance fades
   * into the sky's own colour: the scene's haze takes its brightness from the sky and keeps only its tint, and a
   * scene with no haze still has the air itself, which pales a hill a few kilometres off and hides one at fifty.
   */
  apply(scene: Scene, world?: WorldSnapshot, air?: { readonly horizon: Vec3; readonly dust: number }): void {
    const set = world?.haze && world.haze.density > 0 ? world.haze : undefined;
    const haze = set ?? (air && world ? { density: AIR_DENSITY * Math.max(air.dust, 0.05), height: AIR_HEIGHT, color: [1, 1, 1] as Vec3 } : undefined);
    this.density.value = haze?.density ?? 0;
    this.height.value = haze?.height ?? 0;
    if (haze && haze.density > 0) {
      if (air) {
        const peak = Math.max(...haze.color, 1e-6);
        this.fog.color.setRGB(air.horizon[0] * haze.color[0] / peak, air.horizon[1] * haze.color[1] / peak, air.horizon[2] * haze.color[2] / peak);
      } else this.fog.color.setRGB(...haze.color);
      this.fog.density = haze.density;
      scene.fog = this.fog;
    } else if (scene.fog === this.fog) {
      scene.fog = null;
    }
  }

  use<T extends Material>(material: T): T {
    const compile = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      compile.call(material, shader, renderer);
      shader.uniforms.constructive3dHazeDensity = this.density;
      shader.uniforms.constructive3dHazeHeight = this.height;
      shader.vertexShader = shader.vertexShader
        .replace('#include <fog_pars_vertex>', `#include <fog_pars_vertex>
          #ifdef USE_FOG
            varying vec3 constructive3dWorldPosition;
          #endif`)
        .replace('#include <fog_vertex>', `#include <fog_vertex>
          #ifdef USE_FOG
            // Where this is in the world. One of many copies stands where its own matrix puts it, not where the
            // one they are copies of was built: without it every copy was hazed as if it stood at the origin.
            vec4 constructive3dHazeAt = vec4(transformed, 1.0);
            #ifdef USE_BATCHING
              constructive3dHazeAt = batchingMatrix * constructive3dHazeAt;
            #endif
            #ifdef USE_INSTANCING
              constructive3dHazeAt = instanceMatrix * constructive3dHazeAt;
            #endif
            constructive3dWorldPosition = (modelMatrix * constructive3dHazeAt).xyz;
          #endif`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>
          #ifdef USE_FOG
            varying vec3 constructive3dWorldPosition;
            uniform float constructive3dHazeDensity;
            uniform float constructive3dHazeHeight;
            ${hazeOpticalDepth}
          #endif`)
        .replace('#include <fog_fragment>', `
          #ifdef USE_FOG
            if (constructive3dHazeDensity > 0.0) {
              float tau = hazeOpticalDepth(cameraPosition, constructive3dWorldPosition, constructive3dHazeDensity, constructive3dHazeHeight);
              gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, 1.0 - exp(-tau));
            } else {
              #include <fog_fragment>
            }
          #endif`);
    };
    return material;
  }
}
