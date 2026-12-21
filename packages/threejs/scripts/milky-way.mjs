// Writes src/milky-way-table.ts: the light of the stars too faint to be drawn one by one, by patch of sky.
//   node scripts/milky-way.mjs path/to/folder
//
// The folder holds five tables made from the Gaia catalogue (third data release) by its public query service,
// each the catalogue's stars summed by patch of sky. A patch is a HEALPix cell, nested, in equatorial coordinates;
// the catalogue's own star numbers begin with the cell, so `GAIA_HEALPIX_INDEX(level, source_id)` is the patch.
//
//   faint-0.csv to faint-3.csv: the stars fainter than magnitude 11, by level-7 patch (196,608 of them, 0.46
//   degrees across), a quarter of the sky in each file (the service gives 50,000 rows at most):
//     SELECT GAIA_HEALPIX_INDEX(7, source_id) AS hp, COUNT(*) AS n, SUM(phot_g_mean_flux) AS g,
//       SUM(phot_bp_mean_flux) AS bp, SUM(phot_rp_mean_flux) AS rp FROM gaiadr3.gaia_source
//     WHERE phot_g_mean_mag > 11 AND source_id >= K * 49152 * 35184372088832
//       AND source_id < (K + 1) * 49152 * 35184372088832 GROUP BY hp          -- K = 0, 1, 2, 3
//   bright.csv: the stars from magnitude 6.5 to 11, by level-4 patch (3,072 of them, 3.7 degrees across):
//     SELECT GAIA_HEALPIX_INDEX(4, source_id) AS hp, ... WHERE phot_g_mean_mag > 6.5 AND phot_g_mean_mag <= 11 GROUP BY hp
//
// (Two ranges, because a few stars of the eighth magnitude outshine everything else in a small patch away from the
// Milky Way: summed finely they are a speckle, which the sky does not have. Their light is spread smoothly
// instead. The stars brighter than 6.5 are left out altogether: those are drawn, each in its place.)
//
// What is written, a byte to the patch: the light, as a visual surface brightness, 30 steps to each doubling from
// 8 tenth-magnitude stars to the square degree; and for each level-5 patch (12,288) the colour index B-V of the
// summed light, hundredths from -0.4.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const folder = process.argv[2];
const read = name => readFileSync(join(folder, name), 'utf8').trim().split('\n').slice(1).map(line => line.split(',').map(Number));

/** The middle of a nested HEALPix cell, as a unit vector (x to right ascension 0, z to the north pole). */
function centre(nside, pixel) {
  const face = Math.floor(pixel / (nside * nside)), within = pixel % (nside * nside);
  let ix = 0, iy = 0;
  for (let bit = 0; bit < 16; bit++) { ix |= ((within >> (2 * bit)) & 1) << bit; iy |= ((within >> (2 * bit + 1)) & 1) << bit; }
  const jr = [2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4][face] * nside - ix - iy - 1;
  let nr, z, shift;
  if (jr < nside) { nr = jr; z = 1 - nr * nr / (3 * nside * nside); shift = 0; }
  else if (jr > 3 * nside) { nr = 4 * nside - jr; z = -1 + nr * nr / (3 * nside * nside); shift = 0; }
  else { nr = nside; z = (2 * nside - jr) * 2 / (3 * nside); shift = (jr - nside) & 1; }
  let jp = ([1, 3, 5, 7, 0, 2, 4, 6, 1, 3, 5, 7][face] * nr + ix - iy + 1 + shift) / 2;
  if (jp > 4 * nside) jp -= 4 * nside;
  if (jp < 1) jp += 4 * nside;
  const phi = (jp - (shift + 1) / 2) * (Math.PI / 2) / nr, flat = Math.sqrt(Math.max(0, 1 - z * z));
  return [flat * Math.cos(phi), flat * Math.sin(phi), z];
}

/** Summed fluxes as a colour (BP-RP) and a visual light, in tenth-magnitude stars. */
function seen([, , g, bp, rp]) {
  if (!(g > 0)) return { light: 0, colour: 0.8 };
  const colour = bp > 0 && rp > 0 ? Math.min(3, Math.max(-0.3, -2.5 * Math.log10(bp / rp) + 25.3385 - 24.7479)) : 0.8;
  const magnitude = -2.5 * Math.log10(g) + 25.6874 + 0.0176 + 0.00686 * colour + 0.1732 * colour * colour;
  return { light: 10 ** (-0.4 * (magnitude - 10)), colour };
}

const FINE = 128, COARSE = 16, MID = 32, cells = 12 * FINE * FINE, degrees = 41252.96 / cells;
const faint = new Float64Array(cells), tint = new Float64Array(12 * MID * MID), weight = new Float64Array(12 * MID * MID);
for (let part = 0; part < 4; part++) for (const row of read(`faint-${part}.csv`)) {
  const { light, colour } = seen(row);
  faint[row[0]] = light / degrees;
  tint[row[0] >> 4] += light * colour;
  weight[row[0] >> 4] += light;
}
// The brighter stars, spread: each fine patch takes them from the coarse patches round it, nearer ones more.
const coarse = new Float64Array(12 * COARSE * COARSE), at = [];
for (const row of read('bright.csv')) coarse[row[0]] = seen(row).light / (41252.96 / coarse.length);
for (let i = 0; i < coarse.length; i++) at.push(centre(COARSE, i));
const SPREAD = 4 * Math.PI / 180, bytes = Buffer.alloc(cells + tint.length);
let lightest = Infinity, most = 0, total = 0;
for (let i = 0; i < cells; i++) {
  const [x, y, z] = centre(FINE, i);
  let sum = 0, share = 0;
  for (let j = 0; j < coarse.length; j++) {
    const cosine = x * at[j][0] + y * at[j][1] + z * at[j][2];
    if (cosine < 0.95) continue;
    const w = Math.exp(-(2 - 2 * cosine) / (2 * SPREAD * SPREAD));
    sum += w * coarse[j];
    share += w;
  }
  const light = faint[i] + sum / share;
  lightest = Math.min(lightest, light); most = Math.max(most, light); total += light;
  bytes[i] = Math.min(255, Math.max(0, Math.round(30 * Math.log2(light / 8))));
}
for (let i = 0; i < tint.length; i++) bytes[cells + i] = Math.min(255, Math.max(0, Math.round((0.79 * tint[i] / Math.max(weight[i], 1e-9) + 0.4) * 100)));
const text = bytes.toString('base64'), lines = text.match(/.{1,120}/g).map(line => "  '" + line + "'").join(',\n');
writeFileSync(join(dirname(fileURLToPath(import.meta.url)), '../src/milky-way-table.ts'), `/**
 * The light of the stars too faint to be drawn one by one, by patch of sky: the Gaia catalogue's stars fainter
 * than magnitude 6.5 (1.8 thousand million of them), summed. Written by scripts/milky-way.mjs, which says how it
 * is made and packed. Not to be edited by hand.
 */
export const MILKY_WAY_SIDE = ${FINE};
export const MILKY_WAY_COLOUR_SIDE = ${MID};
export const MILKY_WAY_TABLE = [
${lines},
].join('');
`);
console.log(`${cells} patches: from ${lightest.toFixed(1)} to ${most.toFixed(0)} tenth-magnitude stars to the square degree, ${(total / cells).toFixed(1)} on average`);
