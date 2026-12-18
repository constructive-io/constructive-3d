#!/usr/bin/env node
// Writes the catalogue of patterns, docs/patterns/README.md, from the built package.
// With --render it also renders every picture, through the built command line and a browser:
//
//   node packages/patterns/scripts/catalog.mts [--render [name-prefix]] [--browser <executable>]
//
// Pictures go to the documentation gallery. They are saved as JPEGs with `sips` (macOS) or ImageMagick's `magick`.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const { patternsCatalog, patternCatalogMarkdown } = createRequire(import.meta.url)('../dist/index.js');
const docs = resolve(here, '../../../docs/patterns');
const gallery = [process.env.CONSTRUCTIVE3D_GALLERY, resolve(here, '../../../docs/gallery')].find(dir => dir && existsSync(join(dir, 'catalog')));
const images = gallery && join(gallery, 'catalog/patterns');
const args = process.argv.slice(2), flag = name => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);

const catalog = patternsCatalog();
if (images) mkdirSync(images, { recursive: true });
writeFileSync(join(docs, 'README.md'), patternCatalogMarkdown(catalog));
// Each sky as the file a scene includes it by, to read or to copy.
mkdirSync(join(docs, 'skies'), { recursive: true });
for (const sky of catalog.skies) writeFileSync(join(docs, sky.file), sky.text);

const pictures = [...catalog.pictures, catalog.changed, catalog.ground, ...catalog.clouds.map(cloud => cloud.picture), ...catalog.cloudsByDay, ...catalog.waters.map(water => water.picture), ...catalog.waterWinds.map(one => one.picture), ...(catalog.shore ? [catalog.shore] : []), ...(catalog.rain ? [catalog.rain] : []), ...catalog.skies.map(sky => sky.picture), ...catalog.skiesByDay];
console.log(`docs/patterns/README.md: ${catalog.kinds.length} kinds, ${catalog.clouds.length} kinds of cloud, ${catalog.waters.length} kinds of water, ${catalog.skies.length} skies, ${pictures.length} pictures`);
if (images) for (const picture of pictures) writeFileSync(join(images, picture.name + '.c3d'), picture.scene);
else console.log('  gallery not found: pictures and scenes not written (set CONSTRUCTIVE3D_GALLERY)');

if (args.includes('--render')) {
  if (!images) throw new Error('--render needs the documentation gallery: set CONSTRUCTIVE3D_GALLERY');
  const only = flag('--render'), wanted = pictures.filter(picture => !only || only.startsWith('--') || picture.name.startsWith(only));
  const browser = flag('--browser') ?? (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome');
  const cli = resolve(here, '../../cli/dist/cli.js'), work = mkdtempSync(join(tmpdir(), 'constructive-3d-patterns-'));
  const magick = spawnSync('sips', ['--version']).status === 0 ? undefined : 'magick';
  try {
    for (const picture of wanted) {
      const scene = join(work, picture.name + '.c3d'), out = join(work, picture.name);
      writeFileSync(scene, picture.scene);
      execFileSync(process.execPath, [cli, 'render', scene, '--frames', '0-0', '--out', out, '--ao', '--shadow-map-size', '4096',
        '--size', picture.size.join('x'), '--browser', browser], { stdio: ['ignore', 'ignore', 'inherit'] });
      const png = join(out, readdirSync(out).find(file => file.endsWith('.png'))), jpeg = join(images, picture.name + '.jpg');
      if (magick) execFileSync(magick, [png, '-quality', '76', jpeg]);
      else execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '76', png, '--out', jpeg], { stdio: 'ignore' });
      console.log('  ' + picture.name + '.jpg');
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
