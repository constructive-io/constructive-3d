import { compileScene, evaluateFrame, type Result } from '@constructive-3d/core';
import { ShaderChunk, SpotLight } from 'three';

import { Constructive3DThreeScene, WIDE_DEPTHS, WIDE_MOST, WIDE_REACH, WIDE_SEEKS, WIDE_TAPS, wideEdge, wideShadowShader } from '../dist/index.js';

function value<T>(result: Result<T>): T {
  if ('diagnostics' in result) throw new Error(JSON.stringify(result.diagnostics));
  return result.value;
}

test('a shadow under a lantern is sharp where it touches what casts it, and softer the further it falls', () => {
  // A lantern 0.4 across. A car's roof 4 units from it shades the road 6 from it: the edge is 0.2 wide.
  expect(wideEdge(0.4, 4, 6)).toBeCloseTo(0.2, 9);
  // A leaf 3 units from it shades the road 15 off: a patch 1.6 across, which is no leaf shape at all.
  expect(wideEdge(0.4, 3, 15)).toBeCloseTo(1.6, 9);
  // Where a thing touches the ground, an edge. And what is right under the lantern is taken no closer than a fifth of the way.
  expect(wideEdge(0.4, 5, 5)).toBe(0);
  expect(wideEdge(0.4, 0.1, 5)).toBeCloseTo(0.4 * WIDE_MOST, 9);
  expect(wideEdge(0, 3, 15)).toBe(0);
  expect([WIDE_MOST, WIDE_SEEKS, WIDE_TAPS, WIDE_REACH]).toEqual([4, 12, 32, 0.06]);
  // What is in the way is looked for at five depths, the last the lit place's own.
  expect(WIDE_DEPTHS).toEqual([0.25, 0.45, 0.65, 0.85, 1]);
});

test('the shader looks for what is in the way, then looks the shadow up over a patch of that size', () => {
  expect(wideShadowShader).toContain('float c3dWideShadow( sampler2DShadow map,');
  // Every depth is looked at, at every place round about; and the last is the surface's own depth there.
  expect(wideShadowShader.match(/texture\( map, vec3\( at\.xy \+ off, a - b \/ \( 0\.\d\d \* there \) \) \)/g)).toHaveLength(WIDE_DEPTHS.length - 1);
  expect(wideShadowShader).toContain('texture( map, vec3( at.xy + off, here ) )');
  expect(wideShadowShader).toContain(`for ( int k = 0; k < ${WIDE_SEEKS}; k ++ )`);
  expect(wideShadowShader).toContain(`for ( int k = 0; k < ${WIDE_TAPS}; k ++ )`);
  // Nothing in the way: lit, and no more is looked up.
  expect(wideShadowShader).toContain('if ( found < 1.0e-3 ) return 1.0;');
  // It is for the shadow maps three compares in the card, and not where depth runs the other way.
  expect(wideShadowShader).toContain('#if defined( SHADOWMAP_TYPE_PCF ) && ! defined( USE_REVERSED_DEPTH_BUFFER )');
  // It is written into three's own working once, where a spot's shadow is looked up: a spot whose softness is less
  // than nothing is a wide one, and every other light's shadow is three's own.
  expect(ShaderChunk.shadowmap_pars_fragment.split('float c3dWideShadow(')).toHaveLength(2);
  expect(ShaderChunk.shadowmap_pars_fragment.indexOf('float c3dWideShadow(')).toBeLessThan(ShaderChunk.shadowmap_pars_fragment.indexOf('float getPointShadow('));
  const lights = ShaderChunk.lights_fragment_begin;
  expect(lights).toContain('directLight.color *= spotLightShadow.shadowRadius < 0.0');
  expect(lights).toContain('? c3dWideShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowIntensity, spotLightShadow.shadowBias, - spotLightShadow.shadowRadius, vSpotLightCoord[ i ], c3dWideAcross, c3dWideDown, spotLight.distance, spotLight.coneCos )');
  expect(lights.split('getShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowIntensity, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotLightCoord[ i ] )')).toHaveLength(3);
  // How the surface's depth changes across the picture is worked out before anything is decided by where the light falls.
  expect(lights.indexOf('dFdx( c3dWideAt )')).toBeLessThan(lights.indexOf('if ( directLight.visible && receiveShadow ) directLight.color *= spotLightShadow.shadowRadius'));
  expect(lights.split('spotLightShadow = spotLightShadows[ i ];')).toHaveLength(2);
});

test('a lamp at a place that says wide has its shadow softened so, and one that does not has three\'s own', () => {
  const scene = value(compileScene({ path: 'wide.c3d', text: ['add light', 'name pools', 'light spot 0 -1 0', 'light cone 88', 'light intensity 20', 'light range 32', 'light shadow on',
    'add /geo/lamps attributeSet', 'set points [{"position":[0,5,0],"wide":0.35},{"position":[20,5,0]},{"position":[40,5,0],"wide":0.6,"shadow":0}]', 'set attributes []',
    'connect /geo/lamps/points /obj/pools/points',
    'add geo', 'name ground', 'add /geo/floor box', 'set width 400', 'set height 0.2', 'set depth 400', 'connect /geo/floor/geometry /obj/ground/geometry',
    'add cube', 'position 2 0.5 0'].join('\n') }));
  const adapter = new Constructive3DThreeScene();
  adapter.configureAuthoredShadows(true, 2048);
  adapter.applyFrameSnapshot(value(evaluateFrame(scene, 0)));
  adapter.refitShadows();
  const [wide, pin, dark] = adapter.getObject('/obj/pools').children as SpotLight[];
  for (const lamp of [wide, pin, dark]) expect(lamp).toBeInstanceOf(SpotLight);
  expect(wide.shadow.radius).toBe(-0.35);
  expect(pin.shadow.radius).toBeGreaterThanOrEqual(0);
  // One that casts no shadow has none to soften.
  expect(dark.castShadow).toBe(false);
  expect(dark.shadow.radius).toBeGreaterThanOrEqual(0);
  // The same again at the next frame: it is set each time the shadows are fitted.
  adapter.applyFrameSnapshot(value(evaluateFrame(scene, 1)));
  adapter.refitShadows();
  expect((adapter.getObject('/obj/pools').children[0] as SpotLight).shadow.radius).toBe(-0.35);
  adapter.dispose();
});
