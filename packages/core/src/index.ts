export const name = '@constructive-3d/core';
export { architecturalPositions } from './architectural-geometry.js';
export { arithmetic, type Formula, formula } from './arithmetic.js';
export { lightsShown } from './attributes.js';
export { aimForClearance, type AimForClearanceOptions, type AimForClearanceResult, type BeamFootprint, beamHeight,
  inspectBeam, type InspectBeamOptions, type InspectBeamResult, minimumTerrainClearance, targetBeamAngle } from './beam-queries.js';
export { compileScene } from './compile.js';
export { isRecord } from './contexts.js';
export { deferGeometry, type DeferredGeometry, deferringGeometry, isDeferredGeometry, resolveDeferredGeometry, settledGeometry, withDeferredGeometry } from './deferred.js';
export { type DrapeFeature, drapeFeature, type DrapeOptions, ribbonMesh, type RibbonSection } from './drape.js';
export { applySceneCommand, type SceneEdit } from './edit.js';
export { evaluateFrame } from './evaluate.js';
export type { BinaryOperator, Expression, MathFunction, ReferenceFunction, UnaryOperator, Variable } from './expression.js';
export { compileExpression, type ExpressionCompileOptions, parseExpression } from './expression.js';
export { Heightfield, type HeightGrid } from './heightfield.js';
export { lsystem, seededRandom } from './lsystem.js';
export { type GroundMark, groundMarks, isGroundMark, placeMarks } from './marks.js';
export * as vector from './math.js';
export type { DisplacedNoiseMesh, NoiseAlgorithm, NoiseDisplacementAxis, NoiseDisplacementOptions, NoiseMesh, NoiseOptions } from './noise.js';
export { displaceMeshWithNoise, perlin2D, sampleNoise2D, simplex2D } from './noise.js';
export { CORE_LIBRARY, CORE_NAMESPACE, fromLibrary, installLibraries, libraryManifest, normalizeNodeType, type OperatorBindings, type OperatorDefinition, operatorId, OperatorIndex, operatorLibrary, operatorNamed, operatorShortName, readUses, releaseSatisfies, type SceneUses } from './operators.js';
export { bias, billow, brick, brickid, cell, cellx, celly, checker, fbm, gain, noise2, ridged, worley, worley2 } from './pattern-noise.js';
export { isOrient, type Orient, placement } from './place.js';
export { DIPPED_CUT } from './point-cloud.js';
export { plainerGeometry } from './plainer.js';
export { frameProjectors, inspectProjector, type InspectProjectorOptions, type MediaSample,
  type ProjectorMesh, projectorRay, type ProjectorRayHit, type ProjectorSnapshot } from './projector.js';
export { type CameraOptics, usedSensorHeight, verticalFov } from './optics.js';
export type { ContextDefinition, ContextRegistry, ContextStage } from './registry.js';
export { BUILTIN_CONTEXTS, createContextRegistry } from './registry.js';
export { type SceneMediaAsset, sceneMediaAssets, sceneTextureAssets } from './scene-assets.js';
export { type Bounds, measureGeometry, sceneValue, type Showcase, showcase, type Shown as ShowcaseItem,type ShowcaseOptions } from './showcase.js';
export type { StorageGraph } from './storage.js';
export { fromStorageGraph, hashStorageGraph, serializeStorageGraph, toStorageGraph } from './storage.js';
export {
  applyTerrainEdit, applyTerrainEditInPlace, applyTerrainEdits, applyTerrainEditsWithBounds, applyTerrainEditWithBounds,
  type TerrainBrushFalloff, type TerrainBrushShape, type TerrainDirtyBounds, type TerrainEdit, type TerrainEditOp,
  type TerrainEditResult, type TerrainGridMeta,
} from './terraform.js';
export type {
  AmbientOcclusionSettings,   AudioFrameData, BeamSnapshot, CameraSnapshot, ChannelSnapshot, CompiledScene, CompileOptions, ContextNodeSnapshot, ContextValue,
  ContextValues, Diagnostic, DisplayTransform,   EnvironmentSettings, EvaluateFrameOptions, EvaluateOptions, EvaluationGraph, ExtensionContextDefinition,
  ExtensionContextStage, ExtensionNodeEvalContext, ExtensionNodeType, ExtensionPropDefinition, FrameSnapshot,
  GeometrySnapshot,   GeoOrigin, GraphEdge, GraphEndpoint, GraphNode, GraphPort, GraphPortType, GraphProp, HazeSettings,   LibraryRelease, LightKind,
  LightShadowSnapshot, LightSnapshot, LiveChannelInput, LiveChannelSample, MaterialSnapshot, Matrix4, MoonSnapshot, ObjectKind, ObjectSnapshot,
  OperatorCompletion, OperatorIdentity, OperatorLibrary, ParameterRange, PathTracingSettings, Result, SceneSource, SourceLocation, SunSnapshot, TextureSnapshot, Vec3,
  WorldSettings, WorldSnapshot,
} from './types.js';
export { fail, freeze, isNumberList } from './types.js';
export {
  type ColorGrade, DISPLAY_LOOKS, type DisplayLook, type GlareSettings, gradeColor, GRADE_RANGES, LOOK_GRADES, NEUTRAL_GRADE,
  RENDER_PASSES, type RenderPass, resolveGrade, whiteBalance,
} from './grade.js';
export { celestialToScene, daylight, geodeticToScene, LAMP_APART, lampChance, LAMPS_ON, LAMPS_WARM, lampsOn, lampVaried, lunarPosition, sceneToGeodetic, siderealTime, solarPosition } from './world.js';
export { formatTypeReference, parseTypeReference, parseUse, type TypeReference, type UseDirective } from '@constructive-3d/parser';
