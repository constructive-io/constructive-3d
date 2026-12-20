import type { PatternDefinition } from './pattern.js';

/**
 * The layer a kind of cloud makes, where the node's own settings are left as they come: how high it floats, how
 * deep it is base to top (a layer with depth is drawn as a volume: seen from the side it has sides, and it shades
 * itself), how heaped (1 is domes on a level base, 0 a layer as wide at its top as at its base), how much light it
 * stops against the common run of cloud, how much of it holds to the horizon (a sheet of cloud does, scattered cloud
 * thins away), and how many pixels across its image is.
 *
 * A layer with no depth can be of falling ice: `fall` is how far the ice falls from where it forms before it is
 * gone, `shear` how much faster the wind is for each unit higher (a second to the minus one), and `veer` how many
 * degrees the wind turns, clockwise from above, over that fall. The pattern is then where the ice forms, and what
 * is seen is its trails.
 *
 * \`fuzz\` is for a layer with depth: at 0 a cloud has a firm skin, as rising air pushing into clear air has; toward
 * 1 it thins away from its middle with no firm edge anywhere, as a thin patch of cloud mixing into the air round it
 * does.
 *
 * \`lens\` is for a layer with depth too: at 0 every cloud of it stands on the layer's base, from there up; toward 1
 * a cloud is a lens: thickest at its middle, thinning toward its edge from above and from below at once, so that
 * its thin parts float within the layer and a gap between two clouds is wide at the top and the bottom and narrow
 * between.
 *
 * \`roll\` is for a layer with depth as well: at 0 its top is level, and toward 1 it is a sea. It lies in long low
 * swells, kilometres across, with hollows as deep as two fifths of the layer; on them it billows, in masses two
 * or three hundred metres across with lesser ones on them, and between billows it is torn thin. It is the top of
 * a sheet or a fog seen from above, which a low sun lights along its billows and leaves dark in its hollows.
 *
 * \`mist\` is for a layer with depth too, in metres: at 0 the air over its top is clear at once, and otherwise the
 * layer thins upward into mist, which is less by e with each so many metres up. From high over the layer it is not
 * seen. From just over it, looking along it, the far cloud pales into the sky and a hill standing in it has no
 * waterline: its foot is lost by degrees.
 */
export interface CloudLayer {
  readonly height?: number;
  readonly depth?: number;
  readonly heap?: number;
  readonly density?: number;
  readonly horizon?: number;
  readonly resolution?: number;
  readonly fall?: number;
  readonly shear?: number;
  readonly veer?: number;
  readonly fuzz?: number;
  readonly lens?: number;
  readonly roll?: number;
  readonly mist?: number;
}
/** A kind of cloud: a pattern, and the layer it makes. The whole of a kind is here. */
export interface CloudDefinition extends PatternDefinition {
  readonly layer?: CloudLayer;
}
export type CloudKinds = Readonly<Record<string, CloudDefinition>>;
/** What a layer is where neither the node nor the kind says. */
export const cloudLayer: Required<CloudLayer> = { height: 1500, depth: 0, heap: 0.5, density: 1, horizon: 0, resolution: 256, fall: 0, shear: 0.004, veer: 0, fuzz: 0, lens: 0, roll: 0, mist: 0 };
/** The least and the most each of a layer's numbers can be. */
export const cloudLayerLimits: Readonly<Record<keyof CloudLayer, readonly [number, number]>> = {
  height: [1, 100000], depth: [0, 20000], heap: [0, 1], density: [0.05, 10], horizon: [0, 1], resolution: [4, 1024], fall: [0, 5000], shear: [0, 0.05], veer: [0, 90], fuzz: [0, 1], lens: [0, 1], roll: [0, 1], mist: [0, 2000],
};

/**
 * The clouds `clouds` knows by name. Each is a pattern, as a texture is: its `alpha` is where there is cloud,
 * and its colour how bright the cloud is there, seen from below (thick cloud is grey under its middle and white at
 * its edges). A tile is several kilometres across. Every one has the numbers `coverage` (how much of the sky it
 * fills) and `softness` (how far its edges fade), which the node sets. Its `layer` is the layer it makes: cirrus
 * is ice too thin to have depth, and stops a fifth of the light.
 */
export const cloudKinds: CloudKinds = {
  cumulus: {
    about: 'Fair-weather heaps: separate white clouds with firm edges and grey bases, with blue between them. They come in every size, a few broad ones where several have run together and many small ones round them, and gather over one stretch of country and leave the next clear.',
    size: 6000,
    layer: { height: 1500, depth: 1100, heap: 1 },
    params: { coverage: { default: 0.4, min: 0, max: 1 }, softness: { default: 0.07, min: 0.01, max: 1 } },
    colors: { lit: '#ffffff', base: '#9aa2b0' },
    let: {
      // A field of heaps is not one size of heap set out evenly. Thermals rise where the ground is warmest, so heaps
      // gather over one stretch and leave the next clear (\`mass\`, a few kilometres across); and where they gather
      // some have run together into one broad cloud while round them stand many small ones (\`few\`, \`many\`, and
      // \`sort\`, which says which a place has).
      big: '0.5 + 0.5 * fbm(@u * 3, @v * 3, 5, 0.55, 0, 3)', mass: 'fbm(@u * 1, @v * 1, 3, 0.5, 11, 1)',
      few: '1 - worley(@u * 3, @v * 3, 7, 3)', many: '1 - worley(@u * 10, @v * 10, 3, 10)',
      sort: 'smoothstep(0.02, 0.22, fbm(@u * 2, @v * 2, 2, 0.5, 13, 2))', puff: '@few + (@many - @few) * @sort',
      d: '@big * 0.7 + @puff * 0.3 + @mass * 0.16 + 0.08 * fbm(@u * 24, @v * 24, 3, 0.5, 5, 24)', edge: '0.86 - @coverage * 0.6',
      thick: 'smoothstep(@edge + 0.02, @edge + 0.2, @d)',
    },
    color: { mix: ['@lit', '@base'], by: '@thick * 0.85' },
    alpha: 'smoothstep(@edge - @softness, @edge + @softness * 0.3, @d)',
  },
  stratocumulus: {
    about: 'A low deck broken into pads a kilometre or two across, each a rounded pillow: thick and grey in its middle and thinning all the way to its edge, above and below. Between them are channels where the air sinks: cracks of light over most of the deck, opening in some stretches into lanes and breaks of clear sky.',
    size: 9000,
    layer: { height: 1800, depth: 450, heap: 0.45, density: 2, fuzz: 0.2, lens: 1 },
    params: { coverage: { default: 0.7, min: 0, max: 1 }, softness: { default: 0.2, min: 0.01, max: 1 } },
    colors: { lit: '#f4f5f7', base: '#8e96a3' },
    let: {
      // The deck is one sheet, turned over in cells: air rises in the middle of each and sinks round its edge. So the
      // cloud is pads that all but touch, and the gaps are the walls between cells: a net of channels, not holes.
      du: '@u + 0.035 * fbm(@u * 3, @v * 3, 3, 0.5, 31, 3) + 0.014 * fbm(@u * 16, @v * 16, 3, 0.55, 33, 16)', dv: '@v + 0.035 * fbm(@u * 3, @v * 3, 3, 0.5, 32, 3) + 0.014 * fbm(@u * 16, @v * 16, 3, 0.55, 34, 16)',
      between: 'worley2(@du * 7, @dv * 7, 1, 7)',
      // The channels are not one width: over one stretch of country the deck is all but closed, over the next it is
      // breaking up, and there the channels are lanes. And here and there a whole pad is missing.
      broken: '0.5 + 0.5 * fbm(@u * 2, @v * 2, 3, 0.5, 4, 2)', lanes: 'smoothstep(0.16 + @coverage * 0.4, 0.5 + @coverage * 0.4, @broken)',
      gone: 'step(cell(@du * 7, @dv * 7, 1, 7), @lanes * 0.6 + (0.7 - @coverage) * 0.5)',
      lump: '0.5 + 0.5 * fbm(@u * 14, @v * 14, 4, 0.55, 2, 14)', ragged: '0.5 + 0.5 * fbm(@u * 6, @v * 6, 2, 0.5, 12, 6)',
      width: 'lerp(0.03, 0.42, @lanes) + (0.7 - @coverage) * 0.3',
      // And a channel is not a ring right round its pad: it is a crack that begins and ends, and where it ends the two
      // pads are one.
      joined: '0.62 * smoothstep(0.38, 0.66, 0.5 + 0.5 * fbm(@u * 10, @v * 10, 2, 0.5, 17, 10)) * (1 - @lanes)',
      pad: 'smoothstep(@width - 0.1, @width + 0.26 + 0.3 * @ragged, @between + 0.16 * (@lump - 0.5))',
      d: 'max(@pad, @joined) * (1 - @gone) * (0.7 + 0.3 * @lump)',
      thick: 'smoothstep(0.35, 0.9, @d)',
    },
    color: { mix: ['@lit', '@base'], by: '@thick * 0.9' },
    alpha: 'smoothstep(0.02, 0.5 + 2.5 * @softness, @d)',
  },
  altocumulus: {
    about: 'A high field of small rounded cloudlets in banks: packed and all but touching in the middle of a bank, smaller and further apart toward its edge, ranked in rows in one stretch and scattered in the next, with clear sky between the banks. A mackerel sky.',
    size: 9000,
    layer: { height: 4500, depth: 300, heap: 0.75, density: 1.6, fuzz: 0.8 },
    params: { coverage: { default: 0.55, min: 0, max: 1 }, softness: { default: 0.18, min: 0.01, max: 1 } },
    colors: { lit: '#ffffff', base: '#c3c9d3' },
    let: {
      // It comes in banks a few kilometres across, with clear sky between them: \`in\` is how far into one a place is.
      bank: '0.5 + 0.5 * fbm(@u * 2, @v * 2, 3, 0.45, 1, 2)', deep: 'smoothstep(0.72 - @coverage * 0.6, 0.9 - @coverage * 0.6, @bank)',
      // A bank is cells of rising and sinking air side by side, each a few hundred across. They are not on a grid:
      // over a kilometre or two they drift further than their own spacing, so rows of them bend, close up and part.
      du: '@u + 0.03 * fbm(@u * 3, @v * 3, 3, 0.5, 21, 3)', dv: '@v + 0.03 * fbm(@u * 3, @v * 3, 3, 0.5, 22, 3)',
      near: 'worley(@du * 18, @dv * 18, 4, 18)', between: 'worley2(@du * 18, @dv * 18, 4, 18)',
      // Mostly the air rises in the middle of a cell and there is a cloudlet there, with clear lanes round it; in
      // some stretches it is the other way about, and the cloud is the walls of the cells round clear middles.
      middle: 'exp(-5 * @near * @near)', wall: 'exp(-26 * @between * @between)', open: 'smoothstep(0.66, 0.8, 0.5 + 0.5 * fbm(@u * 2, @v * 2, 2, 0.5, 9, 2))',
      // And where the air is in waves the cloudlets on the crests are full and those in the troughs thin: rows.
      wave: '0.5 + 0.5 * sin((@u * 9 + @v * 3 + 1.5 * fbm(@u * 2, @v * 2, 3, 0.5, 6, 2)) * $TAU)', ranked: 'smoothstep(0.4, 0.7, 0.5 + 0.5 * fbm(@u * 2, @v * 2, 2, 0.5, 14, 2))',
      // A cloudlet is as large as its place in the bank lets it be: at the edge of a bank only the middles of
      // cells have cloud, and they are small.
      d: 'lerp(@middle, @wall, @open) - 0.3 * @ranked * (1 - @wave) + lerp(-0.62, 0.34, @deep) + 0.05 * fbm(@u * 60, @v * 60, 2, 0.5, 5, 60)',
      thick: 'smoothstep(0.5, 0.95, @d)',
    },
    color: { mix: ['@lit', '@base'], by: '@thick * 0.25' },
    alpha: 'smoothstep(0.5 - @softness, 0.5 + @softness, @d) * 0.94',
  },
  cirrus: {
    // Cirrus is ice. It forms in small cells high up, falls out of them slowly, and as it falls into slower wind it
    // is left behind: each cell trails a strand, dense under the cell and drawn out finer and finer upwind of it
    // until the ice is gone. The pattern is only where the cells are; `fall`, `shear` and `veer` draw the strands.
    about: 'High thin streaks of ice. It forms in small tufts and falls from them into slower wind, which draws each one out into a strand: white tufts with long tails that all lie one way, gently hooked, in sheaves, with sky showing through and between them.',
    size: 14000,
    layer: { height: 9000, depth: 0, heap: 0, density: 0.7, resolution: 512, fall: 1800, shear: 0.004, veer: 18 },
    params: { coverage: { default: 0.5, min: 0, max: 1 }, softness: { default: 0.3, min: 0.01, max: 1 } },
    colors: { lit: '#ffffff', base: '#e6eaf0' },
    let: {
      // Where the air is moist enough for ice at all: broad stretches of sky, with clear sky between.
      moist: '0.5 + 0.5 * fbm(@u * 2, @v * 2, 4, 0.55, 7, 2)', patch: 'smoothstep(0.58 - @coverage / 3, 0.92 - @coverage / 3, @moist)',
      // In them the cells that make it stand in loose groups, a few hundred across each, some strong and most weak.
      group: '0.5 + 0.5 * fbm(@u * 6, @v * 6, 3, 0.5, 3, 6)', tuft: '1 - worley(@u * 56, @v * 56, 5, 56)', strong: 'cell(@u * 56, @v * 56, 5, 56)',
      d: '@tuft * (0.45 + 0.55 * @strong) * smoothstep(0.3, 0.7, @group) * @patch',
      // And between the cells a little ice forms everywhere the air is moistest: a veil, which the wind combs too.
      veil: 'smoothstep(0.5, 1, @patch) * smoothstep(0.35, 0.8, @group) * 0.2',
    },
    color: { mix: ['@lit', '@base'], by: '@d * 0.6' },
    alpha: 'max(smoothstep(0.36 - @softness * 0.3, 0.36 + @softness, @d), @veil)',
  },
  stratus: {
    about: 'A low even sheet: grey and featureless from beneath, thinning here and there to let a paler patch through. From above its top rolls in long swells, which a low sun lights along their crests.',
    size: 12000,
    layer: { height: 700, depth: 380, heap: 0.1, horizon: 1, roll: 0.6 },
    params: { coverage: { default: 0.9, min: 0, max: 1 }, softness: { default: 0.35, min: 0.01, max: 1 } },
    colors: { lit: '#dfe3e8', base: '#9aa1ac' },
    let: { d: '0.5 + 0.5 * fbm(@u * 3, @v * 3, 5, 0.5, 0, 3)', edge: '0.85 - @coverage * 0.7', thick: 'smoothstep(@edge, @edge + 0.4, @d)' },
    color: { mix: ['@lit', '@base'], by: '@thick' },
    alpha: 'smoothstep(@edge - @softness, @edge + @softness * 0.5, @d)',
  },
  overcast: {
    about: 'A whole sky of cloud with no breaks: darker and lighter greys in slow swells.',
    size: 12000,
    layer: { height: 1200, depth: 800, heap: 0.15, horizon: 1 },
    params: { coverage: { default: 1, min: 0, max: 1 }, softness: { default: 0.3, min: 0.01, max: 1 } },
    colors: { lit: '#c4c9d1', base: '#7e8591' },
    let: { d: '0.5 + 0.5 * fbm(@u * 4, @v * 4, 5, 0.55, 0, 4)', low: '0.5 + 0.5 * fbm(@u * 2, @v * 2, 3, 0.5, 8, 2)' },
    color: { mix: ['@lit', '@base'], by: 'smoothstep(0.25, 0.8, @d * 0.6 + @low * 0.4)' },
    alpha: 'mix(smoothstep(0.85 - @coverage * 0.7 - @softness, 0.85 - @coverage * 0.7, @d), 1, step(0.999, @coverage))',
  },
  towering: {
    about: 'Towering cumulus: great heaps several times as tall as a fair-weather cloud, each on a strong updraft with smaller ones round it for shoulders, some further grown than others, leaning as they climb. They stand in groups over the warmest, dampest country with clear sky between. Dazzling on the side the sun is on and dark beneath: the sky of an afternoon that will end in showers.',
    size: 15000,
    layer: { height: 1300, depth: 5200, heap: 1 },
    params: { coverage: { default: 0.3, min: 0, max: 1 }, softness: { default: 0.07, min: 0.01, max: 1 } },
    colors: { lit: '#ffffff', base: '#7f8794' },
    let: {
      // A tower stands on an updraft: one strong column of rising air, a kilometre or two across, where the ground
      // is warmest and the air dampest. Over such a stretch there are several, some stronger than others, and
      // between the stretches none.
      warm: '0.5 + 0.5 * fbm(@u * 2, @v * 2, 3, 0.5, 4, 2)', rising: 'smoothstep(0.78 - @coverage, 1.02 - @coverage, @warm)',
      core: '1 - worley(@u * 4, @v * 4, 7, 4)', strong: 'cell(@u * 4, @v * 4, 7, 4)', main: '@core * (0.55 + 0.45 * @strong)',
      // Round each are smaller ones, its shoulders: air drawn up beside the main column, which do not climb as far.
      child: '1 - worley(@u * 11, @v * 11, 9, 11)', beside: '@child * 0.92 * smoothstep(0.3, 0.55, @main)',
      d: 'max(@main, @beside) * (0.62 + 0.38 * @rising) * step(0.02, @rising) + 0.035 * fbm(@u * 24, @v * 24, 3, 0.5, 5, 24)',
      thick: 'smoothstep(0.5, 0.64, @d)',
    },
    color: { mix: ['@lit', '@base'], by: '@thick * 0.9' },
    alpha: 'smoothstep(0.47 - @softness, 0.47 + @softness * 0.3, @d)',
  },
  puffs: {
    about: 'Small fair-weather puffs, low and wider than they are tall. They stand in loose groups over the warmest ground, a few of some size among more that are small and some that are no more than shreds, with wide lanes of clear sky between the groups: the sky of a settled afternoon.',
    size: 7000,
    layer: { height: 1200, depth: 380, heap: 1 },
    params: { coverage: { default: 0.25, min: 0, max: 1 }, softness: { default: 0.06, min: 0.01, max: 1 } },
    colors: { lit: '#ffffff', base: '#a9b0bc' },
    let: {
      // Thermals come off the ground where it is warmest: stretches a kilometre or two across, and between them the
      // air is sinking and nothing forms. So puffs are not strewn evenly: they are in groups, with lanes between.
      warm: '0.5 + 0.5 * fbm(@u * 3, @v * 3, 3, 0.5, 2, 3)', rising: 'smoothstep(0.65 - @coverage * 0.6, 0.85 - @coverage * 0.6, @warm)',
      // In a group each thermal makes a puff, and most thermals are weak: a few puffs of some size, more that are
      // small, and many places where there is none at all.
      puff: '1 - worley(@u * 15, @v * 15, 5, 15)', strong: 'cell(@u * 15, @v * 15, 5, 15)', reach: '0.5 + 0.5 * @strong',
      d: '@puff * @reach * (0.55 + 0.45 * @rising) * step(0.02, @rising) + 0.05 * fbm(@u * 42, @v * 42, 3, 0.5, 7, 42)',
      // One puff in five is past its time, its thermal cut off under it: a shred, thinning away.
      old: 'step(cell(@u * 15, @v * 15, 23, 15), 0.2)',
      thick: 'smoothstep(0.49, 0.67, @d)',
    },
    color: { mix: ['@lit', '@base'], by: '@thick * 0.7' },
    alpha: 'smoothstep(0.47 - @softness, 0.47 + @softness * 0.3, @d) * (1 - 0.6 * @old)',
  },
  nimbus: {
    // What is seen of a rain cloud is its underside, and all the light there has come down through the cloud: it
    // is darker where the cloud over it is thicker, in masses some kilometres across, and darker again where
    // scud, ragged shreds of cloud in the wet air under the base, hangs below it.
    about: 'Rain cloud: a deep, dark layer, its underside lighter where it thins and darker in broad masses, with ragged scud under it.',
    size: 12000,
    layer: { height: 600, depth: 1800, heap: 0.3, horizon: 1 },
    params: { coverage: { default: 0.95, min: 0, max: 1 }, softness: { default: 0.3, min: 0.01, max: 1 } },
    colors: { lit: '#a9adb5', base: '#2b2e35' },
    let: {
      d: '0.5 + 0.5 * fbm(@u * 4, @v * 4, 5, 0.55, 3, 4)', edge: '0.85 - @coverage * 0.75',
      thick: 'smoothstep(0.34, 0.66, 0.5 + 0.5 * fbm(@u * 3, @v * 3, 4, 0.5, 12, 3))',
      scud: 'smoothstep(0.5, 0.78, 0.5 + 0.5 * fbm(@u * 7, @v * 7, 5, 0.6, 21, 7))',
    },
    color: { mix: ['@lit', '@base'], by: 'smoothstep(0, 1, 0.08 + @thick * 0.62 + @scud * 0.36)' },
    alpha: 'smoothstep(@edge - @softness * 0.5, @edge, @d)',
  },
};
