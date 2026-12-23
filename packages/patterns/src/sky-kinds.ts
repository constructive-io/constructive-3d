/** A layer of cloud in a sky: a kind of cloud, and any of `clouds`' settings to change. */
export interface SkyClouds {
  readonly kind: string;
  readonly coverage?: number;
  readonly softness?: number;
  readonly height?: number;
  readonly depth?: number;
  readonly density?: number;
  readonly heap?: number;
  readonly fuzz?: number;
  readonly roll?: number;
  readonly mist?: number;
  readonly scale?: number;
  readonly opacity?: number;
  readonly horizon?: number;
  readonly seed?: number;
  readonly colors?: Readonly<Record<string, string>>;
}

/**
 * A sky by name: the weather. How strong the sun and the light of the sky are, how thick the air is, and the cloud
 * in it. The time of day is the scene's own (`world datetime`), so every sky has its dawn, noon, dusk and night.
 */
export interface SkyDefinition {
  readonly about?: string;
  /** Multiplies the sun's light (and the moon's): 1 under a clear sky, near 0 under thick cloud. */
  readonly sun?: number;
  /** Multiplies the light that comes from the sky itself. */
  readonly light?: number;
  /** How much dust and haze is in the air the sky's colour is worked out from, as a multiple of a clear day's. More whitens the sky and widens the glow round the sun. */
  readonly dust?: number;
  /** The air: how much it scatters in each scene unit at the ground, the height over which that thins, its colour, how uneven it is over the ground (0, the same everywhere, to 1: \`world haze patches\`), how far it lies in banks some hundreds of metres across (\`world haze banks\`), and how far it goes by in wisps (\`world haze wisps\`). None: clear air. */
  readonly haze?: { readonly density: number; readonly height?: number; readonly color?: readonly [number, number, number]; readonly patches?: number; readonly banks?: number; readonly wisps?: number };
  /** How wet the ground is, 0 (dry, the default) to 1 (after rain, with water standing): \`world wet\`. */
  readonly wet?: number;
  /** How hard it is raining, 0 (not at all, the default) to 1 (a downpour): \`world rain\`. */
  readonly rain?: number;
  /** Its layers of cloud, lowest first. */
  readonly clouds?: readonly SkyClouds[];
}
export type SkyKinds = Readonly<Record<string, SkyDefinition>>;

/** The skies a scene can include by name. Each is a definition a scene could have written out itself. */
export const skyKinds: SkyKinds = {
  clear: {
    about: 'Not a cloud: a strong sun, hard shadows and clear air to the horizon.',
    sun: 1, light: 1,
  },
  fair: {
    about: 'A fine day: scattered cumulus under a few wisps of cirrus, and a sun that is seldom covered.',
    sun: 1, light: 1,
    clouds: [{ kind: 'cumulus', coverage: 0.3 }, { kind: 'cirrus', coverage: 0.26, opacity: 0.7 }],
  },
  hazy: {
    about: 'Warm, still air: the distance pales into haze, the sun is softened and the sky is milky with high cloud.',
    sun: 0.75, light: 1.1, dust: 5, haze: { density: 0.0012, height: 400, color: [0.86, 0.87, 0.88] },
    clouds: [{ kind: 'cirrus', coverage: 0.55, opacity: 0.8 }],
  },
  mackerel: {
    about: 'A mackerel sky: rows of small high cloud from one side to the other, with the sun coming through them.',
    sun: 0.85, light: 1,
    clouds: [{ kind: 'altocumulus', coverage: 0.6 }],
  },
  broken: {
    about: 'More cloud than sky: lumpy stratocumulus with gaps of blue, and a sun that is in and out.',
    sun: 0.55, light: 0.95, dust: 1.5,
    clouds: [{ kind: 'stratocumulus', coverage: 0.7 }],
  },
  overcast: {
    about: 'Grey from edge to edge: flat, even light with barely a shadow.',
    sun: 0.12, light: 0.85, dust: 3, haze: { density: 0.0004, height: 600, color: [0.38, 0.4, 0.42] },
    clouds: [{ kind: 'overcast' }],
  },
  fog: {
    about: 'A low fog lying on the ground under a clear sky, thick in one place and thin in the next: the street is in it, and roofs and towers stand out of it into the sun.',
    sun: 1, light: 1, haze: { density: 0.05, height: 9, color: [1, 1, 1], patches: 0.5 },
    clouds: [{ kind: 'cirrus', coverage: 0.3, opacity: 0.6 }],
  },
  marine: {
    about: 'A marine layer: fog come in off the sea, three hundred metres deep, under broken sheets of middle cloud and wisps of ice. Under it the day is grey. From a hill or a tower that stands out of it, it is a floor of cloud billowing away to the horizon like a sea, rose where a low sun reaches it and lavender in its hollows, with the sun itself a soft light in the haze over it.',
    sun: 1, light: 1, haze: { density: 0.00006, height: 1500 },
    clouds: [{ kind: 'stratus', height: 170, depth: 300, density: 1.5, roll: 0.6, mist: 40 }, { kind: 'stratus', height: 2700, depth: 0, coverage: 0.22, softness: 0.35, scale: 2.5, seed: 5 }, { kind: 'cirrus', coverage: 0.55, opacity: 0.7 }],
  },
  mist: {
    about: 'Low cloud down to the rooftops and mist under it: things a street away are pale, and further off are gone.',
    sun: 0.18, light: 0.8, dust: 8, haze: { density: 0.012, height: 60, color: [0.36, 0.38, 0.4] },
    clouds: [{ kind: 'stratus', coverage: 0.9 }],
  },
  damp: {
    about: 'Damp fog: fog in the streets under a low overcast, thick in one block and thin in the next, and the ground wet. By day a grey murk with no shadows. At night the fog is lit by the town: near lamps have halos, each row of houses is paler than the one before it, and the end of the street is gone into the glow.',
    sun: 1, light: 1, wet: 0.85, haze: { density: 0.02, height: 80, patches: 0.8 },
    clouds: [{ kind: 'overcast', height: 1200, depth: 500 }],
  },
  storm: {
    about: 'Before the rain: a low, dark ceiling of cloud, and the day turned almost to dusk.',
    sun: 0.05, light: 0.5, dust: 3, haze: { density: 0.0008, height: 150, color: [0.1, 0.11, 0.13] },
    clouds: [{ kind: 'nimbus', height: 1100 }, { kind: 'stratocumulus', coverage: 0.6, height: 700, horizon: 1, colors: { lit: '#5f646d', base: '#2c3037' } }],
  },
  rain: {
    about: 'After the rain: the cloud breaking up, the air washed clear, and the ground still wet. What is drawn at `realism fine` shows it: roads and pavements darker, with a sheen, and water standing in them.',
    sun: 0.6, light: 0.95, dust: 0.6, wet: 1,
    clouds: [{ kind: 'stratocumulus', coverage: 0.62, colors: { lit: '#e6e8ec', base: '#6f7580' } }],
  },
  rainfall: {
    about: 'Rain falling: a low grey ceiling from edge to edge, the air thick with rain, and the ground wet and ringed with it. At night it is seen where a lamp or a headlight shines through it.',
    sun: 0.08, light: 0.7, dust: 3, haze: { density: 0.0006, height: 300, color: [0.3, 0.32, 0.35] }, rain: 0.7,
    clouds: [{ kind: 'nimbus', height: 900 }],
  },
  clearing: {
    about: 'Just after the rain: the ceiling gone and what is left of it in pieces of every size, at three heights. Ragged shreds hang low, thin enough to see through; a broken deck over them is thick in one place and thin in the next; and high over both is a field of small cloud. The ground is still wet. Over a town at night every piece is lit from beneath.',
    sun: 0.7, light: 0.95, dust: 0.6, wet: 0.9,
    clouds: [
      { kind: 'cumulus', coverage: 0.26, height: 650, depth: 320, heap: 0.3, density: 0.55, fuzz: 0.9, softness: 0.5, scale: 0.6, seed: 11, colors: { lit: '#dfe2e7', base: '#7a808a' } },
      { kind: 'stratocumulus', coverage: 0.46, softness: 0.5, fuzz: 0.65, density: 1.1, scale: 1.5, seed: 3, colors: { lit: '#e6e8ec', base: '#6f7580' } },
      { kind: 'altocumulus', coverage: 0.38, softness: 0.45, opacity: 0.45, seed: 5 },
    ],
  },
};
