import type { WorldSnapshot } from '@constructive-3d/core';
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

export class Constructive3DHaze {
  private readonly fog = new FogExp2(0xffffff, 0);
  private readonly density = { value: 0 };
  private readonly height = { value: 0 };

  apply(scene: Scene, world?: WorldSnapshot): void {
    const haze = world?.haze;
    this.density.value = haze?.density ?? 0;
    this.height.value = haze?.height ?? 0;
    if (haze && haze.density > 0) {
      this.fog.color.setRGB(...haze.color);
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
            constructive3dWorldPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;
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
