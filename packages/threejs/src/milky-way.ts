/**
 * The faint light of the night sky that is not the air's: the stars too faint to be drawn one by one, which are
 * the Milky Way, its dark lanes and the two Clouds; and the few galaxies an eye can find. All of it has a place
 * among the stars and turns with them, and all of it is light in true measure, so nothing decides whether it is
 * seen but the sky in front of it: it is there by day and under a town, and is not seen.
 */
import { MILKY_WAY_COLOUR_SIDE, MILKY_WAY_SIDE, MILKY_WAY_TABLE } from './milky-way-table.js';

const DEG = Math.PI / 180;
/** One tenth-magnitude star to the square degree, in lux to the steradian. */
export const FAINT_STAR_LUX = 2.54e-6 * 1e-4 / (DEG * DEG);
/**
 * The faint stars there are everywhere, in tenth-magnitude stars to the square degree: what the sky has of them
 * far from the Milky Way. A dark sky's own glow is measured there and has them in it already, so only what is over
 * this is added to it.
 */
export const FAINT_STARS_EVERYWHERE = 27;
/**
 * The dust between the stars sends some of their light on toward us, from where the stars are thick: the Milky
 * Way is brighter than the sum of its stars by about a third (and a catalogue misses the faintest stars of its
 * most crowded fields besides). What is over the stars there are everywhere is drawn this many times over.
 */
export const DUST_LIGHT = 1.3;
/**
 * How many times over the colour of the summed light differs from the sky's usual, which is the colour index
 * `MILKY_WAY_COLOUR_USUAL`: the warm centre and the paler arms are a small difference, and are drawn half as
 * large again, as a camera's film has them.
 */
export const MILKY_WAY_COLOUR = 1.5, MILKY_WAY_COLOUR_USUAL = 0.85;

/**
 * Which patch of the sky a direction is in: the sky cut into twelve equal faces and each face into `side` by
 * `side` equal patches, numbered so that a patch's four quarters are together (HEALPix, nested). Right ascension
 * and declination in degrees.
 */
export function skyPatch(side: number, rightAscension: number, declination: number): number {
  const z = Math.sin(declination * DEG), za = Math.abs(z), tt = ((rightAscension / 90) % 4 + 4) % 4;
  let face: number, ix: number, iy: number;
  if (za <= 2 / 3) {
    const jp = Math.floor(side * (0.5 + tt) - side * z * 0.75), jm = Math.floor(side * (0.5 + tt) + side * z * 0.75);
    const ifp = Math.floor(jp / side), ifm = Math.floor(jm / side);
    face = ifp === ifm ? (ifp & 3) + 4 : ifp < ifm ? ifp & 3 : (ifm & 3) + 8;
    ix = jm & (side - 1);
    iy = side - (jp & (side - 1)) - 1;
  } else {
    const quarter = Math.min(3, Math.floor(tt)), within = tt - quarter, across = side * Math.sqrt(3 * (1 - za));
    const jp = Math.min(Math.floor(within * across), side - 1), jm = Math.min(Math.floor((1 - within) * across), side - 1);
    face = z >= 0 ? quarter : quarter + 8;
    ix = z >= 0 ? side - jm - 1 : jp;
    iy = z >= 0 ? side - jp - 1 : jm;
  }
  let within = 0;
  for (let bit = 0; bit < 16; bit++) within += (((ix >> bit) & 1) << (2 * bit)) + (((iy >> bit) & 1) * 2 ** (2 * bit + 1));
  return face * side * side + within;
}

/** The faint stars' light by patch (tenth-magnitude stars to the square degree) and its colour index by coarser patch. */
export interface FaintStars { readonly side: number; readonly light: Float32Array; readonly colourSide: number; readonly colour: Float32Array }
let table: FaintStars | undefined;
export function faintStarLight(): FaintStars {
  if (table) return table;
  const text = atob(MILKY_WAY_TABLE), cells = 12 * MILKY_WAY_SIDE * MILKY_WAY_SIDE, tints = 12 * MILKY_WAY_COLOUR_SIDE * MILKY_WAY_COLOUR_SIDE;
  const light = new Float32Array(cells), colour = new Float32Array(tints);
  for (let i = 0; i < cells; i++) light[i] = 8 * 2 ** (text.charCodeAt(i) / 30);
  for (let i = 0; i < tints; i++) colour[i] = text.charCodeAt(cells + i) / 100 - 0.4;
  return table = { side: MILKY_WAY_SIDE, light, colourSide: MILKY_WAY_COLOUR_SIDE, colour };
}

/**
 * A galaxy far enough off to have only a direction: where it is (degrees), all its light as a magnitude, the
 * length its light falls by 2.72 times over along its longer axis (degrees), how much narrower it is across,
 * which way the longer axis lies (degrees from north toward east) and its colour index.
 */
export interface Galaxy {
  readonly name: string; readonly rightAscension: number; readonly declination: number; readonly magnitude: number;
  readonly length: number; readonly ratio: number; readonly angle: number; readonly colour: number;
}
/** The galaxies an eye can find in a dark sky that the faint stars' light has not in it already (the two Clouds are in that). */
export const GALAXIES: readonly Galaxy[] = [
  { name: 'Andromeda', rightAscension: 10.6847, declination: 41.2687, magnitude: 3.44, length: 0.39, ratio: 0.32, angle: 38, colour: 0.9 },
  { name: 'Triangulum', rightAscension: 23.4621, declination: 30.6599, magnitude: 5.72, length: 0.16, ratio: 0.6, angle: 23, colour: 0.55 },
];
/** The light at the middle of a galaxy, in lux to the steradian: all its light is that, times 6.28 times its length squared times its ratio. */
export const galaxyLight = (galaxy: Galaxy): number =>
  2.54e-6 * 10 ** (-0.4 * galaxy.magnitude) / (2 * Math.PI * (galaxy.length * DEG) ** 2 * galaxy.ratio);

/**
 * The faint stars' light over what there is everywhere, as a picture of the whole sky to draw from: right
 * ascension across (0 to 360 degrees) and declination up (-90 to 90), two numbers to each place: the light in
 * ten-thousandths of a lux to the steradian, and its colour index. Each place is its patch and the patches round
 * it together, so that the patches do not show.
 */
export function faintSkyPicture(width = 1024): { width: number; height: number; data: Float32Array } {
  const { side, light, colourSide, colour } = faintStarLight(), height = width / 2, data = new Float32Array(width * height * 2);
  const ring = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]];
  for (let y = 0; y < height; y++) {
    const dec = ((y + 0.5) / height - 0.5) * 180, wide = 1 / Math.max(Math.cos(dec * DEG), 0.02);
    for (let x = 0; x < width; x++) {
      const ra = (x + 0.5) / width * 360;
      let sum = 0, tint = 0;
      for (const [dx, dy] of ring) {
        const up = Math.min(89.99, Math.max(-89.99, dec + dy * 0.3));
        sum += light[skyPatch(side, ra + dx * 0.3 * wide, up)];
        tint += colour[skyPatch(colourSide, ra + dx * wide, Math.min(89.99, Math.max(-89.99, dec + dy)))];
      }
      data[(y * width + x) * 2] = Math.max(sum / ring.length - FAINT_STARS_EVERYWHERE, 0) * DUST_LIGHT * FAINT_STAR_LUX * 1e4;
      data[(y * width + x) * 2 + 1] = MILKY_WAY_COLOUR_USUAL + (tint / ring.length - MILKY_WAY_COLOUR_USUAL) * MILKY_WAY_COLOUR;
    }
  }
  return { width, height, data };
}
