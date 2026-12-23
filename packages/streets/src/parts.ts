import { type Part, partColors, partNumbers } from '@constructive-3d/kit';
import { personParts } from '@constructive-3d/people';
import { vehicleParts } from '@constructive-3d/vehicles';

import {
  benchColors, benchKinds, benchMesh, bikeRackColors, bikeRackKinds, bikeRackMesh, binColors, binKinds, binMesh, bollardColors, bollardKinds, bollardMesh,
  hydrantColors, hydrantKinds, hydrantMesh, mailboxColors, mailboxKinds, mailboxMesh, meterColors, meterKinds, meterMesh, planterColors, planterKinds, planterParts, signColors, signKinds, signMesh, treeGrateColors, treeGrateKinds, treeGrateMesh,
} from './furniture.js';
import { curbColors, curbDefaults, curbMesh, curbPaints, pavingKinds, sidewalkColors, sidewalkDefaults, sidewalkParts } from './ground.js';
import type { Props } from './kit.js';
import { lampColors, lampKinds, lampParts, signalColors, signalKinds, signalParts } from './lights.js';
import { lineColors, lineKinds, lineMesh, markingColors, markingKinds, markingMesh, paints } from './paint.js';
import { pavementNotes, pavementParts } from './pavement.js';
import { laneTypes, roadChoices, roadColors, roadDefaults, roadKinds, roadMesh } from './road.js';
import {
  barrierColors, barrierKinds, barrierMesh, coneColors, coneKinds, coneMesh, newsboxColors, newsboxKinds, newsboxMesh, poleColors, poleKinds, poleParts,
  shelterColors, shelterKinds, shelterMesh,
} from './roadside.js';
import { coverColors, coverKinds, coverMesh, patchColors, patchKinds, patchMesh } from './wear.js';

/** A part of a street, as a node. Where it belongs in the catalogue is its `group`: `ground`, `paint` or `stands`. */
export type StreetPart = Part;

/** What each number of a part is, by the part's type and the number's name. Lengths are in scene units. */
export const partNotes: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  ...pavementNotes,
  'c3d::road': {
    length: 'How long it is, along x.', width: 'From curb to curb. With a section, the lanes of traffic are widened or narrowed to make it up.',
    lanes: 'With no section: how many lanes of traffic, shared between the two ways. An odd count is one-way and has no middle line.',
    parking: 'With no section: the width of the lane for standing cars along each curb. 0: none.', line: 'How wide a painted line is. 0: no paint.',
    dash: 'How long each dash of a dashed line is.', gap: 'The gap between dashes.', stall: 'How long each parking space is, from tick to tick.', crosswalk: 'How wide a crossing is, along the road.',
    symbols: 'How far apart the bicycles of a bike lane are painted, and the arrows of a turning lane; a bus lane is lettered two thirds as often. 0: none.',
    covers: 'How far apart manholes are, each in a lane of traffic, some with a valve cap or a lid beside them. 0: none.', drains: 'How far apart the storm drains in each gutter are. 0: none.',
    wear: 'From 0, a new road, to 1, an old one: mends, sealed cracks, stains and potholes.', seed: 'Another scattering of covers and wear.',
  },
  'c3d::roadLine': { length: 'How long it is, along x, where it has no `path`.', width: 'How wide one stripe of it is.', dash: 'How long each dash is.', gap: 'The gap between dashes.' },
  'c3d::roadMarking': { length: 'From its foot to its head, the way traffic travels.', width: 'How wide it is, across the lane.' },
  'c3d::utilityCover': { length: 'How long it is.', width: 'How wide it is. A round one is this across.', bars: 'How many bars a grate has, rings a manhole has, or squares a lid has along it.' },
  'c3d::roadPatch': { length: 'How long it is, along x.', width: 'How wide it is.', seed: 'Another shape of it.' },
  'c3d::curb': { length: 'How long it is, along x.', height: 'How high its top is above the road.', width: 'How wide its top is.', gutter: 'The width of the gutter at its foot. 0: none.' },
  'c3d::sidewalk': {
    length: 'How long it is, along x.', width: 'From the face of the curb to the back of the paving.', curb: 'How high the curb is.', curbWidth: 'How wide the top of the curb is.',
    gutter: 'The width of the gutter. 0: none.', slab: 'How large each piece of paving is, along the walk. 0: the size the paving comes in.', joint: 'The width of the joints between pieces. -1: the width the paving comes with.',
    strip: 'The width of a planted strip between the curb and the paving. 0: none.', pits: 'How far apart tree pits are. 0: none.', pit: 'How large each tree pit is.',
    drive: 'How wide each driveway is.', ramp: 'How far back a driveway slopes up to the paving.', settle: 'How far a slab of poured concrete may have sunk from where it was laid, each its own way, in metres. 0: all level.', seed: 'Another shading of the slabs.',
  },
  'c3d::bench': { length: 'How long it is.', height: 'How high the seat is.', depth: 'From front to back.', back: 'How high the back rises above the seat. 0: no back.', slats: 'How many boards make the seat.' },
  'c3d::streetLamp': { height: 'How tall it is, to its top.', arm: 'How far an arm reaches from the post.', arms: 'How many arms or lanterns it has, from 1 to 4, set evenly round the post.', base: 'The radius of its foot.', bounce: 'How much of its pool of light the pavement gives back to the walls, the road and what is parked by it, from 0 to 1.', vary: 'How far each lamp is unlike the next in how bright and how warm it is, from 0 (all alike) to 1.', wide: 'How wide the lit part of its lantern is. A shadow under the lamp is sharp where it touches what casts it and softer the further it falls from it, by this; 0 is the hard shadow of a pinpoint.' },
  'c3d::trafficSignal': {
    height: 'How tall its post is.', arm: 'How far the arm of a mast reaches over the road.', heads: 'How many sets of lights it carries.',
    cycle: 'How many seconds its crossing\'s signals take to go round: green, amber, red. 0: the light that is on is `lit`, and stays.',
    time: 'How many seconds have gone by, for a signal that goes round. An expression drives it: `expr /geo/signal/time "$T"`.',
    phase: 'Which street of its crossing it stands on: 0 has green first, 1 is the street across. Two signals that face each other say the same.',
  },
  'c3d::bollard': { height: 'How tall it is.', radius: 'How thick it is: its radius, or half its width.' },
  'c3d::litterBin': { height: 'How tall it is.', radius: 'Its radius, or half its width.' },
  'c3d::hydrant': { height: 'How tall it is.', radius: 'The radius of its barrel.' },
  'c3d::bikeRack': { width: 'How wide one hoop, bend or ring is.', height: 'How tall it is.', tube: 'The radius of its tube.', count: 'How many hoops or rings stand one behind another, or how many bends a wave has.', spacing: 'How far apart the hoops or rings stand.' },
  'c3d::planter': { length: 'How long it is, or its width across if it is round.', width: 'From front to back.', height: 'How tall it is.' },
  'c3d::parkingMeter': { height: 'How tall it is.', heads: 'One head or two.' },
  'c3d::streetSign': { height: 'How high its lower edge is above the ground.', size: 'How wide it is.' },
  'c3d::mailbox': { height: 'How tall it is.', width: 'How wide it is.', depth: 'From front to back.' },
  'c3d::treeGrate': { size: 'How large it is, each way.', hole: 'The width of the hole for the trunk.', bars: 'How many bars it has.' },
  'c3d::busShelter': {
    length: 'How long it is, along x.', depth: 'From its back wall to the front of its roof.', height: 'To the underside of its roof.', bench: 'From 0.5, a bench inside.',
    panel: 'From 0.5, one end is closed by a lit panel for a poster.', back: 'Its back and ends: 0 open, 1 glass, 2 solid.',
  },
  'c3d::utilityPole': {
    height: 'How tall it is.', arms: 'How many cross arms it has, one under another.', arm: 'The length of a cross arm.', wires: 'How many wires each arm carries.',
    lines: 'How many thicker cables hang lower down.', transformer: 'From 0.5, a transformer hangs under its arms.', span: 'How far it is to the next pole: its wires reach half that far each way. 0: no wires.', ahead: 'The span toward +x, where it is not `span`. -1: as `span`.', back: 'The span toward -x. -1: as `span`.',
    sag: 'How far a wire hangs at the middle between two poles.', light: 'From 0.5, a street light on an arm toward +z.',
  },
  'c3d::trafficCone': { height: 'How tall it is.', radius: 'Its radius at its foot.', bands: 'How many bands go round it.' },
  'c3d::barrier': { length: 'How long it is.', height: 'How tall it is.', depth: 'How far its feet reach, front to back.' },
  'c3d::newsbox': { height: 'How tall it is.', width: 'How wide one box is.', depth: 'From front to back.', count: 'How many boxes stand side by side.' },
};

const solid = (mesh: (props: Props, node: string) => unknown) => (props: Props, node: string) => ({ geometry: mesh(props, node) });

export const streetParts: readonly StreetPart[] = [
  ...pavementParts,
  {
    type: 'c3d::road', fixed: true, group: 'ground', about: 'A road along x: asphalt from curb to curb about z = 0, with its paint. It is a `kind`, or a `section` of your own: its lanes from the left curb to the right.',
    kinds: roadKinds, numbers: roadDefaults, choices: roadChoices, colors: roadColors,
    lists: { section: 'Its lanes from the left curb (z below 0) to the right, each a few words: what it is, then its width, its direction (`forward` along +x, `back`, `both`) or its kind, as wanted. A line can be named between two lanes: its paint, then its kind.' },
    tables: [
      { title: 'Lane', about: 'What a lane of a `section` can be. The words after its name can be a width, a direction, and one of its kinds.', rows: Object.fromEntries(Object.entries(laneTypes).map(([name, lane]) => [name, `${lane.about} ${lane.width} wide unless told.`])) },
    ],
    words: { asphalt: 'residential', paint: 'weathered' },
    takes: { asphalt: 'What its asphalt is made of: the `pavement` of an `asphalt` node. Without it, `asphalt` names a kind of asphalt.', paint: 'What its paint is like: the `pavement` of a `roadPaint` node. Without it, `paint` names a kind of road paint.' },
    make: (props, node, taken) => ({ geometry: roadMesh(props, node, taken) }),
  },
  {
    type: 'c3d::curb', group: 'ground', about: 'A curb along x, its face to the road at z = 0, with a gutter at its foot.', numbers: curbDefaults, choices: { paint: curbPaints }, colors: curbColors, words: { concrete: 'sidewalk' },
    takes: { concrete: 'What it is made of: the `pavement` of a `concrete` node. Without it, `concrete` names a kind of concrete.' },
    make: (props, node, taken) => ({ geometry: curbMesh(props, node, taken) }),
  },
  {
    type: 'c3d::sidewalk', group: 'ground', about: 'A sidewalk along x: a curb with its face at z = 0 and paving behind it, with a planted strip, tree pits, driveways and painted curbs as asked.',
    numbers: sidewalkDefaults, choices: { paving: Object.keys(pavingKinds) }, colors: sidewalkColors,
    lists: {
      drives: 'Where along it each driveway crosses: numbers, each a place along x. Each is `drive` wide.',
      zones: `Lengths of curb that are painted, each \`[from, to, paint]\`: the paint is one of ${Object.keys(paints).join(', ')}, or any colour.`,
    },
    tables: [{ title: 'Paving', about: 'What `paving` can be. A paving that has colours of its own keeps them unless `color` or `jointColor` is set.', rows: Object.fromEntries(Object.entries(pavingKinds).map(([name, paving]) => [name, paving.about])) }],
    words: { concrete: 'sidewalk' },
    takes: { concrete: 'What it is made of: the `pavement` of a `concrete` node. Without it, `concrete` names a kind of concrete.' },
    gives: { trees: 'A place for a tree in each pit, or along the planted strip.' }, make: sidewalkParts,
  },
  {
    type: 'c3d::roadLine', fixed: true, group: 'paint', about: 'A painted line along x, or along a `path` of places, in any paint.', kinds: lineKinds, colors: lineColors,
    lists: { path: 'Places for it to run through in place of a straight length, each `[x, z]`. It keeps its width round corners; a path that ends where it began goes all the way round.' }, make: solid(lineMesh),
  },
  {
    type: 'c3d::roadMarking', fixed: true, group: 'paint', about: 'A sign painted on a road, its middle at the origin, drawn to be read by traffic that travels along +x.', kinds: markingKinds, colors: markingColors,
    words: { text: 'STOP' }, make: solid(markingMesh),
  },
  { type: 'c3d::utilityCover', group: 'paint', about: 'An iron cover lying in a road or a sidewalk, its length along x.', kinds: coverKinds, colors: coverColors, make: solid(coverMesh) },
  { type: 'c3d::roadPatch', group: 'paint', about: 'Wear on a road, lying at the origin with its length along x.', kinds: patchKinds, colors: patchColors, make: solid(patchMesh) },
  { type: 'c3d::bench', group: 'stands', about: 'A bench along x, its front toward +z.', kinds: benchKinds, colors: benchColors, make: solid(benchMesh) },
  {
    type: 'c3d::streetLamp', group: 'stands', about: 'A street lamp. An arm, where it has one, reaches toward +z; `arms` sets more of them round the post.', kinds: lampKinds, colors: lampColors,
    gives: { lantern: 'The part of it that is lit, as a mesh of its own, for a scene to make glow.', points: 'Where its lights are: places for lights of the scene.', fittings: 'Its lights, whole: at each lantern a pool cast down and a spill all round, each place saying its own kind, aim, cone, strength, reach and shadow. Join them to one `light` and the lamp is lit; copy them as the lamp is copied and each copy is.' }, make: lampParts,
  },
  {
    type: 'c3d::trafficSignal', group: 'stands', about: 'A traffic signal. Its lights face +x; the arm of a mast reaches toward +z, over the road.', kinds: signalKinds, choices: { lit: ['green', 'amber', 'red', 'none'] },
    colors: signalColors, gives: { lantern: 'The light that is on, as a mesh of its own, for a scene to make glow.', points: 'Where the lit lights are.', fittings: 'Its light, whole: at each lit lens a light of the lens\'s colour, thrown the way it faces. A signal is lit all day.' }, driven: ['time'], make: signalParts,
  },
  { type: 'c3d::bollard', group: 'stands', about: 'A bollard: a post that keeps wheels off a pavement.', kinds: bollardKinds, colors: bollardColors, make: solid(bollardMesh) },
  { type: 'c3d::litterBin', group: 'stands', about: 'A litter bin for a sidewalk or a park.', kinds: binKinds, colors: binColors, make: solid(binMesh) },
  { type: 'c3d::hydrant', group: 'stands', about: 'A fire hydrant. Its large outlet faces +z.', kinds: hydrantKinds, colors: hydrantColors, make: solid(hydrantMesh) },
  { type: 'c3d::bikeRack', group: 'stands', about: 'A bike rack across x, to lock a frame to.', kinds: bikeRackKinds, colors: bikeRackColors, make: solid(bikeRackMesh) },
  {
    type: 'c3d::planter', group: 'stands', about: 'A planter with soil in it, and places for what grows there.', kinds: planterKinds, colors: planterColors,
    gives: { points: 'Places on its soil for plants.' }, make: planterParts,
  },
  { type: 'c3d::parkingMeter', group: 'stands', about: 'A parking meter. Its face is toward +z.', kinds: meterKinds, colors: meterColors, make: solid(meterMesh) },
  {
    type: 'c3d::streetSign', group: 'stands', about: 'A sign on a post, facing +z, with what it says written on it.', kinds: signKinds, colors: signColors,
    words: { text: '', cross: '' }, make: solid(signMesh),
  },
  { type: 'c3d::mailbox', group: 'stands', about: 'A post box. Its flap is toward +z.', kinds: mailboxKinds, colors: mailboxColors, make: solid(mailboxMesh) },
  { type: 'c3d::treeGrate', group: 'stands', about: 'A grate that lies round the foot of a street tree.', kinds: treeGrateKinds, colors: treeGrateColors, make: solid(treeGrateMesh) },
  { type: 'c3d::busShelter', group: 'stands', about: 'A bus shelter. Its back wall is along x at z = 0 and it is open toward +z.', kinds: shelterKinds, colors: shelterColors, make: solid(shelterMesh) },
  {
    type: 'c3d::utilityPole', group: 'stands', about: 'A utility pole. Its wires run along x, half a `span` each way, so that poles a `span` apart are joined by them.', kinds: poleKinds, colors: poleColors,
    gives: { lantern: 'The lit part of its street light, where it has one.', points: 'Where its light is: a place for a light of the scene.' }, strung: true, make: poleParts,
  },
  { type: 'c3d::trafficCone', group: 'stands', about: 'A cone, a barrel or a post stood in a road to keep traffic off part of it.', kinds: coneKinds, colors: coneColors, make: solid(coneMesh) },
  { type: 'c3d::barrier', group: 'stands', about: 'A barrier, its length along x.', kinds: barrierKinds, colors: barrierColors, make: solid(barrierMesh) },
  { type: 'c3d::newsbox', group: 'stands', about: 'Newspaper boxes, their doors toward +z.', kinds: newsboxKinds, colors: newsboxColors, words: { text: 'NEWS' }, make: solid(newsboxMesh) },
];

/** Everything a street can stand along itself: its own parts, the vehicles it parks and drives, and the people on its sidewalks. */
export const standingParts: readonly StreetPart[] = [...streetParts, ...vehicleParts, ...personParts];

export { partColors, partNumbers };
