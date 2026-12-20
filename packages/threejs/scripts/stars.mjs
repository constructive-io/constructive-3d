// Writes src/star-table.ts from the Bright Star Catalogue (5th revised edition, in the public domain):
//   node scripts/stars.mjs path/to/bsc5.dat
// Every star of magnitude 5 or brighter, six bytes each: right ascension (two bytes, a whole turn), declination
// (two bytes, pole to pole), visual magnitude (one byte, 1/39 of a magnitude from -1.5) and colour index B-V (one
// byte, hundredths from -0.4). Places are for the year 2000.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const LIMIT = 5;
const stars = [];
for (const raw of readFileSync(process.argv[2], 'latin1').split('\n')) {
  const line = raw.padEnd(120);
  const ra = (Number(line.slice(75, 77)) + Number(line.slice(77, 79)) / 60 + Number(line.slice(79, 83)) / 3600) * 15;
  const dec = (Number(line.slice(84, 86)) + Number(line.slice(86, 88)) / 60 + Number(line.slice(88, 90)) / 3600) * (line[83] === '-' ? -1 : 1);
  const magnitude = Number(line.slice(102, 107)), colour = line.slice(109, 114).trim() === '' ? 0.6 : Number(line.slice(109, 114));
  if (line.slice(75, 83).trim() === '' || !Number.isFinite(ra + dec + magnitude) || magnitude > LIMIT) continue;
  stars.push([magnitude, ra, dec, Number.isFinite(colour) ? colour : 0.6]);
}
stars.sort((a, b) => a[0] - b[0]);
const bytes = Buffer.alloc(stars.length * 6);
stars.forEach(([magnitude, ra, dec, colour], i) => {
  bytes.writeUInt16LE(Math.round(ra / 360 * 65536) % 65536, i * 6);
  bytes.writeUInt16LE(Math.round((dec + 90) / 180 * 65535), i * 6 + 2);
  bytes[i * 6 + 4] = Math.min(255, Math.max(0, Math.round((magnitude + 1.5) * 39)));
  bytes[i * 6 + 5] = Math.min(255, Math.max(0, Math.round((colour + 0.4) * 100)));
});
const text = bytes.toString('base64'), lines = text.match(/.{1,120}/g).map(line => "  '" + line + "'").join(',\n');
writeFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'star-table.ts'), `/**
 * The ${stars.length} stars of magnitude ${LIMIT} or brighter, from the Bright Star Catalogue (5th revised edition), brightest
 * first. Written by scripts/stars.mjs, which says how each is packed. Not to be edited by hand.
 */
export const STAR_COUNT = ${stars.length};
export const STAR_TABLE = [
${lines},
].join('');
`);
console.log(stars.length + ' stars, ' + text.length + ' characters');
