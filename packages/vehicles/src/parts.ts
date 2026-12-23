import { type Part, type Props } from '@constructive-3d/kit';

import { cargoChoices, cargoColors, cargoKinds, cargoParts } from './cargo.js';
import { carChoices, carColors, carKinds, carParts, motorcycleChoices, motorcycleColors, motorcycleKinds, motorcycleMesh } from './cars.js';
import { lampChoices, lampColors, lampKinds, lampParts } from './lamps.js';
import { tramColors, tramKinds, tramMesh } from './trams.js';
import { wheelChoices, wheelColors, wheelKinds, wheelParts } from './wheels.js';

/** What each number of a vehicle is, by the node's type and the number's name. Lengths are in scene units. */
export const vehicleNotes: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  'c3d::car': {
    length: 'From bumper to bumper.', width: 'Across, without its mirrors.', height: 'To its roof.', wheelbase: 'From the front axle to the back one.', wheel: 'The radius of a wheel.',
    tyre: 'The width of a wheel.', clearance: 'How far its floor is above the road.', hood: 'The height of the bonnet.', belt: 'The height of the line where the body ends and the glass begins.',
    deck: 'The height of the boot, or of the floor of a pickup\'s bed.', cabinBack: 'Where the cabin begins, as a share of the length from the back bumper.',
    roofBack: 'Where the roof begins, likewise: the back window leans from `cabinBack` to here.', roofFront: 'Where the roof ends: the windscreen leans from here to `cabinFront`.',
    cabinFront: 'Where the cabin ends, at the foot of the windscreen.', nose: 'How wide the front is, as a share of the width: less than 1 and the body narrows to its nose.',
    tail: 'How wide the back is, likewise.', roof: 'How wide the roof is, as a share of the width at the belt.', ride: 'Raises the body on its wheels, or with less than 0 lowers it.',
    screenRake: 'Sculpted or not: how far the windscreen leans back from upright, in degrees. 0 leaves it where `cabinFront` and `roofFront` put it.',
    backRake: 'The same for the back window: 0 leaves it where `cabinBack` and `roofBack` put it.',
    wedge: 'Of a sculpted car: how steeply the line under its glass rises toward the back, in metres a metre. The bonnet falls and the boot rises with it; less than 0 slopes it the other way.',
    shoulder: 'Of a sculpted body: how much rounder the turn from its sides over to its top is than its `crown` makes it, in metres; less than 0 for a sharper edge.',
    bow: 'Of a sculpted body: how much more the middle of its bonnet and its boot stand above their edges.',
    track: 'How far apart the two wheels of an axle are, middle to middle. 0 fits them to the body\'s width.',
    frontOverhang: 'How far the front axle is behind the nose. 0 leaves it where the kind puts it; what is left of `length` behind the `wheelbase` is the overhang at the back.',
    roll: 'How far the wheels have rolled round, in degrees: animate it with the way the car has gone, divided by the wheel\'s radius.',
    rollFrontLeft: 'How much further than `roll` the front left wheel has rolled, in degrees. In a turn each wheel goes its own way round the point the car turns about, the outer ones further than the inner and the front further than the back: a film works out each wheel\'s own distance and gives the difference here.',
    rollFrontRight: 'The same for the front right wheel.', rollBackLeft: 'The same for the back left wheel, or wheels.', rollBackRight: 'The same for the back right wheel, or wheels.',
    stopArm: 'Of a school bus: how far the arm with the stop sign is swung out from its left side, from 0 (folded against the wall) to 1 (square to it, standing out into the road beside the bus).',
    warning: 'Of a school bus: which of the red lamps at its top corners are lit, front and back: 0 none, 1 the left pair, 2 the right. A film changes it about twice a second, and the lit faces are in `tailLights`.',
    door: 'Of a school bus: how far its way in stands open, from 0 (shut) to 1: each of its two leaves swings out about its own post until it stands square to the wall, and the way in shows dark between them.',
    steerLimit: 'The most its inner front wheel can turn, in degrees: about 38 for a car, 42 to 45 for a truck, 52 for a bus. A `steer` that asks for more is held to it. `limits` says what `steer` that is and how tight a turn it makes.',
    travel: 'How far its springs let a wheel move up or down from where it rides, in metres. It changes nothing in the car: `limits` carries it, for a drive to keep `ride` within.',
    paint: 'Of a sculpted car, what its paint is: `solid` a plain colour under a clear coat, `metallic` with flakes of metal in it that scatter the light, `gloss` polished deep so that the sky shows sharply in it, `matte` with no shine at all.',
    steer: 'How far the car is steered, in degrees, to the left with more than 0: the angle of a wheel at the middle of the front axle. Each front wheel is turned to roll about the one point the car turns round, on the line of the back axle, so the inner wheel is turned further than the outer.',
    lean: 'How far the body leans on its springs, in degrees, to its left with more than 0, about a line along the car at the height of its axles: the wheels stay on the road. A car leans away from the way it turns.',
    pitch: 'How far the body tips on its springs, in degrees, nose down with more than 0, about a line across the car midway between its axles: down in front under braking, down behind pulling away.',
    braking: 'From 0.5, its brake lamps are lit, as `brake on`: a number, so that a film can press and let go the pedal.',
    indicating: 'From 0.5 its left indicators are lit, to -0.5 its right: a number, so that a film can flash them. Between, `signal` says.',
    mark: 'From 0.5, a stripe of chalk on every tyre, to see how far the wheels have turned.', scoop: 'From 0.5, a scoop on the bonnet.', rearWheel: 'How much larger the back wheels are than the front.',
    rim: 'The radius of the rim of a wheel. 0: as its `wheels` have it.', noseLength: 'How long the nose is ahead of the bonnet. 0: 6% of the length; a bus has a short one for a flat front.',
    bed: 'From 0.5, the deck behind the cabin is an open bed.', board: 'From 0.5, an open car carries a surfboard in its other seat.',
    people: 'How many people are aboard, the driver first: up to 4, or 2 in an open car, a van or a pickup. They show in an open car, or with `glass clear`.', seed: 'Who they are: another number, other people.',
    crown: 'Of a sculpted body: how round it is across, from 0, a box with soft edges, to 1, round as a beetle. It turns the shoulders, the roof and the nose alike.',
    fall: 'Of a sculpted body: how far the bonnet falls from the foot of the windscreen to the nose.', drop: 'Of a sculpted body: how far the boot falls to the tail.',
    corner: 'Of a sculpted body: the radius its nose and tail are turned in by, seen from above.', flare: 'Of a sculpted body: how far the lip round each wheel arch stands out of the wall.',
    axles: 'Of a truck: how many axles it has behind, 1 or 2.', spare: 'Of a sculpted body: from 0.5, a spare wheel on its back.',
    loadHeight: 'Of a truck: how high the top of what it carries is above the road. 0: a little above its cab.',
    wheelSeed: 'Of a sculpted car: where each wheel has stopped round its axle. Another number, other places; the body is the same.',
    dome: 'Of a sculpted body: how much further its roof is turned over at its edges, as the roof of a bus is.', bays: 'Of a bus (`body coach`): how many bays of seats and windows it has. More than 0, and its length is what they make it; 0, and it is as long as `length`.',
    explode: 'Of a sculpted car: from 0 to 1, how far its parts are moved from where they are fitted, to show it as the assembly it is.',
  },
  'c3d::wheel': {
    radius: 'From the axle to the tread.', width: 'Across the tyre.', rim: 'The radius of the rim, where the tyre sits on it.', dish: 'How far in from the lip of the rim its face is set: more, and the lip is deep.',
    offset: 'How far the hub stands out of the face; less than 0, how far it is sunk into it.', sidewall: 'How round the wall of the tyre is: 0 upright, 1 a balloon.',
    spokes: 'How many spokes it has, or how many wires.', twist: 'How far a spoke leans from straight out, in degrees.', fork: 'How far a branch turns from the spoke it leaves, in degrees.',
    spokeWidth: 'How wide a spoke is at the hub, as a share of the radius of the rim.', branching: 'How many times `rule` is written in place of every `F` of `spoke`.', holes: 'Holes round a pressed disc.',
    cap: 'The radius of the cap over its middle, as a share of the radius of the rim. 0: none.', bolts: 'How many nuts hold it on. 0: one in the middle.', boltCircle: 'The radius of the circle the nuts stand on.',
    treadDepth: 'How deep the grooves of the tread are when it is new.', whitewall: 'A white band on the wall of the tyre, as a share of the wall.', rotor: 'The radius of the brake, as a share of the radius of the rim.',
    twin: 'From 0.5, a second wheel beside it, as on the back axle of a truck.', wear: 'How worn the tyre is: 0 new, 1 bald.', roll: 'How far it has rolled round, in degrees.', mark: 'From 0.5, a stripe of chalk across the tread and down the outer wall at one place, to see how far the wheel has turned.', squash: 'How much the weight on it flattens the tyre where it meets the road, from 0 (not at all) to 1 (a soft tyre): the walls bow out over the flat, and the axle rides that much lower.', explode: 'From 0 to 1, how far its pieces are moved apart along the axle, to show what it is put together of: the brake and its caliper, the tyre, the rim, the face, and the hub\'s nuts and cap.',
  },
  'c3d::cargoBody': { length: 'From its back to its front.', width: 'Across.', height: 'From the top of the frame it stands on to its top.', over: 'How far it reaches forward over the cab: the room of a house, the hood of a tipping body, the ladder of a fire engine.' },
  'c3d::carLamp': { width: 'Across its opening.', height: 'The height of its opening.', depth: 'How deep its housing is.' },
  'c3d::motorcycle': {
    wheelbase: 'From the front axle to the back one.', wheel: 'The radius of a wheel.', tyre: 'The width of a wheel.', rake: 'How far its fork leans back, in degrees.', seat: 'The height of its seat.',
    bars: 'How far its handlebars rise above the head of the fork.', steer: 'How far the front wheel is turned, in degrees: to the left with more than 0.',
  },
  'c3d::tram': {
    length: 'From end to end.', width: 'Across.', height: 'To the top of its roof.', floor: 'How high its floor is above the rails.',
    open: 'The share of its length, at the front, that has no walls: posts, benches that face the street, and a board to stand on.', windows: 'How many windows each side of its closed part has.',
    clerestory: 'From 0.5, a raised strip with small windows along its roof.', pole: 'What reaches the wire: 0 nothing, 1 a pole that trails behind, 2 an arm that folds.', taper: 'How far from each end it begins to narrow: a rounded end. 0: square.',
  },
};

const solid = (mesh: (props: Props, node: string) => unknown) => (props: Props, node: string) => ({ geometry: mesh(props, node) });

/** The vehicles, as nodes. The nodes and the catalogue are both made from these. */
export const vehicleParts: readonly Part[] = [
  {
    type: 'c3d::car', group: 'road', about: 'A vehicle, standing on the road with its front toward +x: a car, a van, a truck or a bus. The first kinds are of flat faces and light; those from `coupe` on are sculpted in curved surfaces, and `shape` makes any kind either. A street parks them along its curbs and drives them in its lanes.', kinds: carKinds, choices: carChoices, colors: carColors,
    gives: {
      glass: 'With `glass clear`: its windows, as a mesh of their own, for a scene to draw so that the seats show through.',
      wheelPlaces: 'Of a sculpted car: where each wheel stands, as places for `copy`: where it touches the road, the way it rolls (`tangent`), the way its face looks (`side`), and its `radius` and `width`.',
      loadPlace: 'Of a truck: the middle of the top of its frame behind the cab, with the `length`, `width` and `height` there is room for.',
      headlights: 'With `lights on`: the lit faces of its headlamps, as a mesh of their own, for a scene to make glow with `emission`. A car of flat faces has them too: the faces of its body that are its headlamps.',
      tailLights: 'The same for its tail lamps, which are on with its lights and with `brake on`.',
      brakeLights: 'With `brake on`: the part of each tail lamp that burns brighter then, and a third lamp high on its tail, as a mesh of their own. Give it three or four times the `emission` of `tailLights`, so that braking is seen at night among lamps that are only on.',
      limits: 'What it can do, for whoever plans its way: one place at its middle on the road that carries its `wheelbase`, `track`, `length` and `width`, its `frontOverhang` and `rearOverhang`, its `steerLimit` (the most its inner front wheel turns) and `steerMost` (the `steer` that is), `turnRadius` (the circle its outer front tyre goes round then) and `sweepRadius` (the circle the outer corner of its nose goes round), its `travel` and its `clearance` over the road.',
      indicators: 'The same for the lamps that `signal` a turn.',
      beams: 'Its lights, whole, as places for one `light`: two dipped beams ahead, each a spot through the pattern `dipped` (nothing above a level line, strongest just under it, wide and soft at the sides, lying over that of the other lamp in the road), which cast shadows and dip and rise with the body; the red behind, thrown back and level so that a dry road shows a little of it a pace or two behind the car (stronger with the brakes on); and amber at the corners that signal. A car of flat faces has a beam for the lamps of each side, ahead and behind. Each place says its own kind, aim, cone, strength and reach, and a car that is copied takes them with it.',
      contact: 'Of a sculpted car: where it meets the road, as a mesh of its own for a scene to draw nearly clear (`diffuse 0 0 0 0.22`): a dark patch under each tyre and a wider one under the body, each of layers that darken toward the middle. They lie flat, a few millimetres over the ground the car stands on, and turn with a steered wheel.',
      lampPlaces: 'Of a sculpted car: the middle of the opening of each headlamp, with its `width` and half its height (`radius`).',
    },
    takes: {
      load: 'Of a truck: what it carries, made by another node (a `cargoBody`, or anything that stands on the ground about its middle with its front toward +x). The truck leaves out its own and sets this one on its frame, as it is: `loadPlace` says how much room there is.',
      lamp: 'Of a sculpted car: a headlamp made by another node (a `carLamp`, or anything that stands on the ground with its face toward +x). The car leaves out its own and stands this one in each opening, as tall as the opening.',
      wheel: 'Of a sculpted car: a wheel made by another node (a `wheel`, or anything that stands on the ground with its face toward +z). The car leaves out its own, stands this one at each of its `wheelPlaces`, and makes it the size of the place.',
    },
    // What moves as it is driven: an expression may drive each of these in place of its setting.
    driven: ['roll', 'rollFrontLeft', 'rollFrontRight', 'rollBackLeft', 'rollBackRight', 'steer', 'ride', 'lean', 'pitch', 'braking', 'indicating', 'stopArm', 'warning', 'door'],
    make: carParts,
  },
  {
    type: 'c3d::wheel', group: 'parts', about: 'A wheel, standing on the ground with its outer face toward +z: a tyre, a rim, a face of spokes, pressed steel, a cover or wires, a hub with its nuts, and a brake behind. A `car` is fitted with these, and takes one of yours in their place.',
    kinds: wheelKinds, choices: wheelChoices, colors: wheelColors, words: { spoke: 'F', rule: 'F' }, driven: ['roll'], make: wheelParts,
    tables: [{ title: 'The path of a spoke', about: '`spoke` is drawn from the hub to the rim, and repeated round the wheel `spokes` times.', rows: { F: 'A step outward. Every way out is the same number of steps, so all of them end on the rim.', '+ -': 'A turn by `fork` degrees, one way or the other.', '[ ]': 'A branch: what is between them is drawn, and the path goes on from where it parted.' } }],
  },
  {
    type: 'c3d::cargoBody', group: 'parts', about: 'What a truck carries on its frame, standing on the ground about its middle with its front toward +x. It knows nothing of the truck but its own size, so one chassis takes any of them: a `car` that is a truck is fitted with one, and takes one of yours in its place.',
    kinds: cargoKinds, choices: cargoChoices, colors: cargoColors, make: cargoParts,
  },
  {
    type: 'c3d::carLamp', group: 'parts', about: 'A lamp of a car, standing with its face toward +x: a housing, a reflector, a bulb or a lens, and a clear cover. Built of those, it looks like a lamp when it is off. A `car` is fitted with these, and takes one of yours in place of its headlamps.',
    kinds: lampKinds, choices: lampChoices, colors: lampColors, gives: { glass: 'The clear cover over its front, as a mesh of its own, for a scene to draw so that the reflector shows through.' }, make: lampParts,
  },
  {
    type: 'c3d::motorcycle', group: 'road', about: 'A motorcycle, standing on its wheels with its front toward +x. A street parks one in a space now and then.',
    kinds: motorcycleKinds, choices: motorcycleChoices, colors: motorcycleColors, make: solid(motorcycleMesh),
  },
  {
    type: 'c3d::tram', group: 'rails', about: 'A car that runs on rails in the street, its front toward +x. A street runs them in its lanes that have `tracks` or a `cable`.', kinds: tramKinds, colors: tramColors,
    words: { text: '' }, make: solid(tramMesh),
  },
];
