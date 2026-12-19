import type { PatternKinds } from './pattern.js';

/**
 * The patterns `surfacePattern` knows by name. Each is a definition a scene could have written itself. Every one
 * repeats: its noises are given the number of units a tile holds, and its bricks, boards and tiles come a whole
 * number to a tile.
 */
export const patternKinds: PatternKinds = {
  brick: {
    about: 'A brick wall in running bond: courses of bricks, each half a brick along from the one below, no two bricks quite the same shade, with joints set back.',
    size: 1.2,
    params: { across: { default: 5, min: 1, max: 40 }, courses: { default: 16, min: 2, max: 80 }, mortar: { default: 0.012, min: 0, max: 0.05 }, vary: { default: 0.6, min: 0, max: 1 } },
    notes: { across: 'How many bricks a tile holds along a course.', courses: 'How many courses a tile holds (an even number).', mortar: 'The width of a joint.', vary: 'How much one brick differs from the next.' },
    colors: { dark: '#6e3324', brick: '#99472f', light: '#b8674a', mortar: '#b9b2a4' },
    let: {
      n: 'max(1, round(@across))', m: '2 * max(1, round(@courses / 2))', l: '@size / @n', h: '@size / @m',
      d: 'brick(@x, @y, @l, @h, @mortar)', face: 'smoothstep(0, 0.004, @d)',
      id: 'brickid(@x, @y, @l, @h, 0, @n, @m)', grain: 'fbm(@u * 40, @v * 40, 3, 0.5, 0, 40)',
    },
    color: { mix: ['@mortar', { ramp: '0.5 + (@id - 0.5) * @vary + @grain * 0.12', stops: [[0, '@dark'], [0.5, '@brick'], [1, '@light']] }], by: '@face' },
    height: '@face * 0.006 + @grain * 0.0008', roughness: '0.92 - 0.08 * @face',
  },
  stone: {
    about: 'Flagstones: irregular stones of several greys fitted together, large and small, with a dark joint between them, and weathered lighter in some places than in others.',
    size: 2,
    params: { stones: { default: 5, min: 1, max: 30 }, joint: { default: 0.06, min: 0, max: 0.3 }, vary: { default: 0.75, min: 0, max: 1.5 } },
    notes: { stones: 'How many stones a tile holds each way.', joint: 'The width of a joint, as a share of a stone.', vary: 'How much the stones differ in size: at 0 they are all much alike.' },
    colors: { dark: '#6b665e', stone: '#8f8a80', light: '#aaa598', joint: '#4a463f' },
    let: {
      n: 'max(1, round(@stones))',
      // The ground the stones are scattered on is pulled about, so that they crowd in one place and spread in another.
      px: '@u * @n + fbm(@u * 2, @v * 2, 2, 0.5, 11, 2) * @vary', py: '@v * @n + fbm(@u * 2, @v * 2, 2, 0.5, 12, 2) * @vary',
      edge: 'worley2(@px, @py, 0, @n)', face: 'smoothstep(@joint * 0.5, @joint, @edge)',
      id: 'cell(@px, @py, 0, @n)', grain: 'fbm(@u * 24, @v * 24, 4, 0.55, 5, 24)',
      // Weather: wide patches a little lighter or darker, which only an image of several tiles has room for.
      weather: 'fbm(@u, @v, 3, 0.5, 9, 1)',
    },
    color: { mix: ['@joint', { ramp: '0.5 + (@id - 0.5) * 0.75 + @grain * 0.25 + @weather * 0.45', stops: [[0, '@dark'], [0.5, '@stone'], [1, '@light']] }], by: '@face' },
    height: '@face * 0.012 + @grain * 0.002', roughness: '0.9 - 0.15 * @face',
  },
  concrete: {
    about: 'Poured concrete: pale grey in soft blotches, with fine speckle and a few pinholes.',
    size: 2,
    params: { blotch: { default: 0.5, min: 0, max: 1 } },
    notes: { blotch: 'How strong the blotches are.' },
    colors: { dark: '#8a8882', light: '#bcb9b0' },
    let: { a: 'fbm(@u * 3, @v * 3, 5, 0.5, 0, 3)', s: 'noise2(@u * 96, @v * 96, 1, 96)', pit: '(1 - smoothstep(0.02, 0.12, worley(@u * 30, @v * 30, 2, 30))) * step(0.9, cell(@u * 30, @v * 30, 2, 30))' },
    color: { ramp: '0.5 + @a * @blotch + @s * 0.08 - @pit * 0.4', stops: [[0, '@dark'], [1, '@light']] },
    height: '@s * 0.0005 - @pit * 0.002', roughness: '0.88',
  },
  plaster: {
    about: 'Rendered wall: one colour, thrown on rough, with soft swells of light and shade.',
    size: 1.5,
    params: { rough: { default: 0.6, min: 0, max: 1 } },
    notes: { rough: 'How rough the surface is thrown.' },
    colors: { shade: '#c9bfa8', wall: '#ded5bf' },
    let: { a: 'billow(@u * 12, @v * 12, 4, 0.6, 0, 12)', b: 'fbm(@u * 2, @v * 2, 3, 0.5, 4, 2)' },
    color: { ramp: '0.55 + @b * 0.35 - @a * 0.25 * @rough', stops: [[0, '@shade'], [1, '@wall']] },
    height: '@a * 0.004 * @rough', roughness: '0.95',
  },
  wood: {
    about: 'Boards laid side by side: each its own tone, with the grain running along it and a dark line between boards.',
    size: 1.2,
    params: { boards: { default: 6, min: 1, max: 40 }, grain: { default: 0.6, min: 0, max: 1 } },
    notes: { boards: 'How many boards a tile holds.', grain: 'How strong the grain is.' },
    colors: { dark: '#5c4129', wood: '#8a6540', light: '#a98253', gap: '#2e2117' },
    let: {
      n: 'max(1, round(@boards))', row: 'floor(@v * @n)', f: 'fract(@v * @n)', gap: 'smoothstep(0, 0.035, min(@f, 1 - @f))',
      wave: 'fbm(@u * 2, @v * @n * 3, 4, 0.55, @row * 13, 2, @n * 3)', ring: 'abs(fract(@f * 5 + @wave * 1.6 + rand(@row + 7)) - 0.5) * 2',
      tone: 'rand(@row * 3 + 1 + @seed)',
    },
    color: { mix: ['@gap', { ramp: '0.2 + @tone * 0.6 + (@ring - 0.5) * 0.5 * @grain', stops: [[0, '@dark'], [0.5, '@wood'], [1, '@light']] }], by: '@gap' },
    height: '@gap * 0.003 + @ring * 0.0004 * @grain', roughness: '0.6 + 0.15 * @ring',
  },
  marble: {
    about: 'Polished marble: pale, with dark veins that wander and fork, and a faint cloud between them.',
    size: 2,
    params: { veins: { default: 2, min: 1, max: 12 }, wander: { default: 1.1, min: 0, max: 4 } },
    notes: { veins: 'How many veins cross a tile.', wander: 'How far the veins wander from straight.' },
    colors: { vein: '#4c4b55', cloud: '#cdc8c0', marble: '#f1eee7' },
    let: {
      w: 'fbm(@u * 3, @v * 3, 5, 0.55, 0, 3)', fine: 'fbm(@u * 9, @v * 9, 4, 0.5, 2, 9)',
      line: 'abs(sin((@u * max(1, round(@veins)) + @v + @w * @wander) * $PI))', vein: 'pow(@line, 0.35) * (0.85 + 0.15 * @fine)',
    },
    color: { ramp: '@vein', stops: [[0, '@vein'], [0.55, '@cloud'], [1, '@marble']] },
    roughness: '0.12 + 0.25 * (1 - @vein)',
  },
  tiles: {
    about: 'Square tiles in two colours laid as a board, with grout between and a slight shine.',
    size: 1.2,
    params: { count: { default: 4, min: 2, max: 40 }, grout: { default: 0.03, min: 0, max: 0.2 } },
    notes: { count: 'How many tiles a tile of the pattern holds each way (an even number).', grout: 'The width of the grout, as a share of a tile.' },
    colors: { one: '#e9e4d8', two: '#3e5a66', grout: '#8f8b82' },
    let: {
      n: '2 * max(1, round(@count / 2))', fx: 'fract(@u * @n)', fy: 'fract(@v * @n)',
      face: 'smoothstep(@grout * 0.5, @grout, min(min(@fx, 1 - @fx), min(@fy, 1 - @fy)))', which: 'checker(@u * @n, @v * @n)',
      shade: 'rand(floor(@u * @n) * 31 + floor(@v * @n) * 17 + @seed) * 0.08',
    },
    color: { mix: ['@grout', { mix: ['@one', '@two'], by: '@which' }], by: '@face * (1 - @shade)' },
    height: '@face * 0.003', roughness: '0.75 - 0.5 * @face',
  },
  shingles: {
    about: 'Roof shingles: rows of tabs that overlap the row below, each darker under the row above and a little different from its neighbour.',
    size: 1.2,
    params: { across: { default: 6, min: 1, max: 40 }, rows: { default: 8, min: 2, max: 60 }, vary: { default: 0.5, min: 0, max: 1 } },
    notes: { across: 'How many tabs a tile holds along a row.', rows: 'How many rows a tile holds (an even number).', vary: 'How much one tab differs from the next.' },
    colors: { dark: '#3c3f45', shingle: '#5a5e66', light: '#787c84', gap: '#1f2023' },
    let: {
      n: 'max(1, round(@across))', m: '2 * max(1, round(@rows / 2))', l: '@size / @n', h: '@size / @m',
      slot: 'smoothstep(0, 0.006, brick(@x, @y, @l, @h, 0.012))', lap: 'fract(@y / @h)',
      id: 'brickid(@x, @y, @l, @h, 0, @n, @m)', grit: 'noise2(@u * 80, @v * 80, 3, 80)',
    },
    color: { mix: ['@gap', { ramp: '0.5 + (@id - 0.5) * @vary + @grit * 0.15 - smoothstep(0.75, 1, @lap) * 0.5', stops: [[0, '@dark'], [0.5, '@shingle'], [1, '@light']] }], by: '@slot' },
    height: '(1 - @lap) * 0.008 * @slot', roughness: '0.9',
  },
  asphalt: {
    about: 'Road surface: near black, made of small stones of slightly different greys, worn paler in patches.',
    size: 2,
    params: { wear: { default: 0.4, min: 0, max: 1 } },
    notes: { wear: 'How much of it is worn paler.' },
    colors: { tar: '#2b2b2d', stone: '#4a4a4c', worn: '#6a6965' },
    let: { id: 'cell(@u * 70, @v * 70, 0, 70)', d: 'worley(@u * 70, @v * 70, 0, 70)', patch: 'smoothstep(0.1, 0.5, 0.5 + fbm(@u * 3, @v * 3, 4, 0.5, 6, 3)) * @wear' },
    color: { ramp: '@id * 0.6 + @patch * 0.5 + (0.5 - @d) * 0.2', stops: [[0, '@tar'], [0.5, '@stone'], [1, '@worn']] },
    height: '(0.5 - @d) * 0.0015', roughness: '0.95',
  },
  sand: {
    about: 'Sand blown into ripples: pale, with long low ridges that wander, and darker in the hollows.',
    size: 3,
    params: { ripples: { default: 9, min: 1, max: 40 }, rippled: { default: 1, min: 0, max: 1 } },
    notes: { ripples: 'How many ripples cross a tile.', rippled: 'How strongly it is rippled: 1 is sand the wind has worked, 0 sand trodden or washed smooth.' },
    colors: { hollow: '#b79a6c', sand: '#d6bd8c', crest: '#e8d6ab' },
    let: {
      w: 'fbm(@u * 3, @v * 3, 4, 0.5, 0, 3)', r: '0.5 + 0.5 * sin((@v * max(1, round(@ripples)) + @w * 1.4) * $TAU)', s: 'noise2(@u * 120, @v * 120, 4, 120)',
      // Ripples do not cover sand evenly: they are sharp where the wind has had the sand to itself and fade out
      // between, and the sand under them is lighter and darker in drifts.
      a: '@rippled * (0.3 + 0.7 * smoothstep(0.35, 0.7, fbm(@u * 2, @v * 2, 3, 0.5, 5, 2)))',
    },
    color: { ramp: '0.5 + (@r - 0.5) * 0.8 * @a + (@w - 0.5) * 0.3 + @s * 0.08', stops: [[0, '@hollow'], [0.5, '@sand'], [1, '@crest']] },
    height: '@r * 0.02 * @a', roughness: '0.97',
  },
  grass: {
    about: 'A mown lawn seen from standing height: greens in soft patches, with fine blades of lighter and darker green.',
    size: 3,
    params: { patchy: { default: 0.5, min: 0, max: 1 }, dry: { default: 0, min: 0, max: 1 } },
    notes: { patchy: 'How uneven the lawn is.', dry: 'How parched the lawn is: 0 is watered, 0.5 has gone to straw in patches, 1 is straw nearly all over.' },
    colors: { dark: '#2f5a26', grass: '#4a7a34', light: '#6f9a45', sere: '#8a8a4a', straw: '#b5a268', pale: '#cdbb84' },
    let: {
      a: 'fbm(@u * 4, @v * 4, 4, 0.55, 0, 4)', blade: 'ridged(@u * 60, @v * 20, 3, 0.6, 2, 60, 20)', thin: 'smoothstep(0.55, 0.8, 0.5 + fbm(@u * 2, @v * 2, 3, 0.5, 9, 2)) * @patchy',
      // A lawn dries from where its soil is thinnest: in patches with ragged edges, which spread until they meet.
      parched: 'smoothstep(1.15 - @dry * 1.3, 1.45 - @dry * 1.3, 0.5 + 0.5 * fbm(@u * 3, @v * 3, 4, 0.55, 5, 3) + (@blade - 0.6) * 0.25)',
    },
    color: {
      mix: [
        { mix: [{ ramp: '0.5 + @a * 0.5 * @patchy + (@blade - 0.6) * 0.7', stops: [[0, '@dark'], [0.5, '@grass'], [1, '@light']] }, '@sere'], by: '@thin * 0.6' },
        { ramp: '0.5 + @a * 0.4 + (@blade - 0.6) * 0.9', stops: [[0, '@sere'], [0.5, '@straw'], [1, '@pale']] },
      ],
      by: '@parched * 0.94',
    },
    height: '@blade * 0.004', roughness: '0.95',
  },
  rust: {
    about: 'Painted steel going to rust: smooth paint, eaten through in patches that are rough, orange at the edges and dark in the middle.',
    size: 1.5,
    params: { eaten: { default: 0.45, min: 0, max: 1 } },
    notes: { eaten: 'How much of the paint has gone.' },
    colors: { paint: '#5f7d86', edge: '#b5622b', rust: '#6b3a1e', pit: '#3a241a' },
    let: {
      a: '0.5 + 0.5 * fbm(@u * 4, @v * 4, 5, 0.6, 0, 4)', gone: 'smoothstep(1 - @eaten - 0.05, 1 - @eaten + 0.05, @a)',
      deep: 'smoothstep(1 - @eaten, 1 - @eaten + 0.35, @a)', pit: 'billow(@u * 30, @v * 30, 3, 0.5, 3, 30)',
    },
    color: { mix: ['@paint', { ramp: '@deep + (@pit - 0.3) * 0.4', stops: [[0, '@edge'], [0.5, '@rust'], [1, '@pit']] }], by: '@gone' },
    height: '0 - @gone * (0.001 + @pit * 0.002)', roughness: '0.3 + 0.65 * @gone',
  },
  fabric: {
    about: 'Woven cloth: threads over and under each other, in two colours for warp and weft.',
    size: 0.3,
    params: { threads: { default: 24, min: 2, max: 120 } },
    notes: { threads: 'How many threads cross a tile each way.' },
    colors: { warp: '#7a8aa0', weft: '#c9c3b4', shade: '#3c4350' },
    let: {
      n: 'max(1, round(@threads / 2)) * 2', over: 'checker(@u * @n, @v * @n)', fx: 'fract(@u * @n)', fy: 'fract(@v * @n)',
      round: 'mix(sin(@fx * $PI), sin(@fy * $PI), @over)', fuzz: 'noise2(@u * @n * 4, @v * @n * 4, 1, @n * 4)',
    },
    color: { mix: ['@shade', { mix: ['@warp', '@weft'], by: '@over' }], by: '0.35 + 0.65 * @round + @fuzz * 0.1' },
    height: '@round * 0.0006', roughness: '0.98',
  },
  rock: {
    about: 'A face of rock: split by cracks into blocks, no two of one grey, rough all over, with lichen growing on it in patches.',
    size: 3,
    params: { blocks: { default: 4, min: 1, max: 20 }, growth: { default: 0.35, min: 0, max: 1 } },
    notes: { blocks: 'How many blocks the cracks split a tile into, each way.', growth: 'How much of it lichen has taken.' },
    colors: { dark: '#4d4a45', rock: '#7d7a72', light: '#a5a195', lichen: '#8d8f4e' },
    let: {
      n: 'max(1, round(@blocks))',
      // The blocks are pulled about, so that they are large in one place and small in another.
      px: '@u * @n + fbm(@u * 2, @v * 2, 2, 0.5, 21, 2) * 0.9', py: '@v * @n + fbm(@u * 2, @v * 2, 2, 0.5, 22, 2) * 0.9',
      crack: 'smoothstep(0, 0.07, worley2(@px, @py, 3, @n))', id: 'cell(@px, @py, 3, @n)',
      rough: 'ridged(@u * 8, @v * 8, 5, 0.55, 4, 8)', grain: 'fbm(@u * 32, @v * 32, 3, 0.5, 6, 32)',
      moss: 'smoothstep(0.55, 0.75, 0.5 + fbm(@u * 3, @v * 3, 4, 0.5, 15, 3)) * @growth',
    },
    color: { mix: [{ ramp: '0.45 + (@id - 0.5) * 0.5 + (@rough - 0.5) * 0.5 + @grain * 0.2 - (1 - @crack) * 0.6', stops: [[0, '@dark'], [0.5, '@rock'], [1, '@light']] }, '@lichen'], by: '@moss * 0.7' },
    height: '@crack * 0.03 + @rough * 0.04 + (@id - 0.5) * 0.03', roughness: '0.93',
  },
  bark: {
    about: 'The bark of a tree: ridges that run up the trunk, parting and joining, with deep furrows between them.',
    size: 0.8,
    params: { ridges: { default: 7, min: 1, max: 40 } },
    notes: { ridges: 'How many ridges a tile holds across.' },
    colors: { furrow: '#2a211a', bark: '#5a4636', light: '#857059' },
    let: {
      n: 'max(1, round(@ridges))', w: 'fbm(@u * 3, @v * 2, 3, 0.5, 2, 3, 2)',
      ridge: 'ridged(@u * @n + @w * 1.2, @v * 2, 4, 0.55, 5, @n, 2)', flake: 'fbm(@u * @n * 2, @v * 10, 3, 0.5, 8, @n * 2, 10)',
    },
    color: { ramp: '@ridge * 0.9 + @flake * 0.15', stops: [[0, '@furrow'], [0.5, '@bark'], [1, '@light']] },
    height: '@ridge * 0.012', roughness: '0.96',
  },
  gravel: {
    about: 'Loose gravel: small stones of many greys and browns lying on one another, dark in the gaps between them.',
    size: 1,
    params: { stones: { default: 28, min: 2, max: 120 } },
    notes: { stones: 'How many stones a tile holds each way.' },
    colors: { gap: '#3a352e', stone: '#8c857a', light: '#b9b2a4', warm: '#9a7a58' },
    let: {
      n: 'max(2, round(@stones))', d: 'worley(@u * @n, @v * @n, 1, @n)', id: 'cell(@u * @n, @v * @n, 1, @n)',
      top: '1 - smoothstep(0, 0.5, @d)',
    },
    color: { mix: [{ ramp: '@id * 0.75 + 0.15 - smoothstep(0.25, 0.55, @d) * 0.6', stops: [[0, '@gap'], [0.5, '@stone'], [1, '@light']] }, '@warm'], by: 'step(0.7, rand(@id * 91 + 3)) * 0.5 * @top' },
    height: '@top * 0.012', roughness: '0.9',
  },
  granite: {
    about: 'A path of decomposed granite, rolled: fine tan grit packed firm, with the coarser pieces of the same rock lying in it and on it, a few as big as a thumbnail.',
    size: 1.2,
    params: { loose: { default: 0.5, min: 0, max: 1 }, pieces: { default: 1, min: 0, max: 3 } },
    notes: { loose: 'How much loose grit lies on the packed surface: 0 is swept and rolled hard, 1 freshly laid.', pieces: 'How many of the coarser pieces show, as a share of what is usual.' },
    colors: { damp: '#9c8560', fines: '#c4aa80', pale: '#dcc8a0', stone: '#cfc3ad', quartz: '#e8e2d4', rust: '#b07c52' },
    let: {
      // A rolled path is mostly its fines, and the fines are not one colour: darker where it has held the wet, in
      // stretches a stride long, paler where it has dried to dust, and speckled at the size of its own grit.
      drift: 'fbm(@u * 2, @v * 2, 4, 0.5, 0, 2)', patch: 'fbm(@u * 7, @v * 7, 3, 0.5, 5, 7)',
      speck: 'noise2(@u * 128, @v * 128, 1, 128)', fine: 'noise2(@u * 53, @v * 53, 2, 53)',
      // Loose grit is not spread evenly on it: feet and rain gather it into patches.
      lying: '@loose * smoothstep(-0.2, 0.2, @patch + @drift * 0.4)',
      // The coarser pieces, of two sizes: many about a centimetre, more of them where the loose grit lies, and a few
      // two or three across. Most cells of each grid hold none.
      dm: 'worley(@u * 64, @v * 64, 3, 64)', im: 'cell(@u * 64, @v * 64, 3, 64)', rm: '0.18 + 0.2 * rand(@im * 13 + 2)',
      m: '(1 - smoothstep(@rm - 0.07, @rm + 0.03, @dm)) * step(1 - 0.42 * @pieces * (0.35 + 1.3 * @lying), @im)',
      dl: 'worley(@u * 22, @v * 22, 7, 22)', il: 'cell(@u * 22, @v * 22, 7, 22)', rl: '0.15 + 0.13 * rand(@il * 29 + 5)',
      l: '(1 - smoothstep(@rl - 0.05, @rl + 0.02, @dl)) * step(1 - 0.12 * @pieces, @il)',
      piece: 'max(@m, @l)', big: 'step(0.01, @l)', tone: 'rand(@im * 57 + 1) * (1 - @big) + rand(@il * 57 + 1) * @big',
    },
    // A piece is the rock the fines came from, and dusted with them: paler and greyer than the path, never dark.
    color: { mix: [
      { ramp: '0.47 + @drift * 0.55 + @speck * 0.09 + @fine * 0.07 + @lying * 0.16', stops: [[0, '@damp'], [0.5, '@fines'], [1, '@pale']] },
      { ramp: '@tone + @speck * 0.04', stops: [[0, '@rust'], [0.12, '@rust'], [0.2, '@stone'], [0.8, '@stone'], [0.9, '@quartz'], [1, '@quartz']] },
    ], by: '@piece * 0.72' },
    height: '@drift * 0.004 + @speck * 0.0004 + @lying * (0.5 + 0.5 * @fine) * 0.0012 + @m * 0.003 + @l * 0.007', roughness: '0.96 - 0.1 * @piece',
  },
  cobbles: {
    about: 'Setts: small squared stones laid in rows, rounded on top and worn smooth there, with sand in the joints.',
    size: 2.4,
    params: { across: { default: 16, min: 1, max: 80 }, rows: { default: 24, min: 2, max: 160 }, vary: { default: 0.45, min: 0, max: 1 } },
    notes: { across: 'How many setts a tile holds along a row.', rows: 'How many rows a tile holds (an even number).', vary: 'How much one sett differs from the next.' },
    colors: { dark: '#55524d', stone: '#7b7870', light: '#9c988c', sand: '#6a5d48' },
    let: {
      n: 'max(1, round(@across))', m: '2 * max(1, round(@rows / 2))', l: '@size / @n', h: '@size / @m',
      d: 'brick(@x, @y, @l, @h, 0.014)', face: 'smoothstep(0, 0.006, @d)', top: 'smoothstep(0, 0.035, @d)',
      id: 'rand(brickid(@x, @y, @l, @h, 0, @n, @m) * 91.7 + 3)', grain: 'fbm(@u * 96, @v * 96, 3, 0.5, 0, 96)',
      // Stone came from the quarry a cartload at a time, and a stretch of road is of one cartload: its tone drifts
      // over many setts as well as from one to the next.
      load: 'fbm(@u * 3, @v * 3, 2, 0.5, 9, 3)',
    },
    color: { mix: ['@sand', { ramp: '0.4 + (@id - 0.5) * @vary + (@load - 0.5) * 0.22 + @grain * 0.2 + @top * 0.15', stops: [[0, '@dark'], [0.5, '@stone'], [1, '@light']] }], by: '@face' },
    height: '@top * 0.014 + @grain * 0.0006', roughness: '0.88 - 0.28 * @top',
  },
  siding: {
    about: 'Painted weatherboard: boards lapped one over the next, each casting a line of shadow on the one below, the paint gone a little chalky and the grain showing through it.',
    size: 1.2,
    params: { boards: { default: 8, min: 1, max: 40 }, wear: { default: 0.3, min: 0, max: 1 } },
    notes: { boards: 'How many boards a tile holds, one above another.', wear: 'How much the grain shows through the paint.' },
    colors: { shade: '#8f8a7c', paint: '#d9d4c4', light: '#ece8da' },
    let: {
      n: 'max(1, round(@boards))', row: 'floor(@v * @n)', f: 'fract(@v * @n)',
      grain: 'fbm(@u * 2, @v * @n * 4, 3, 0.5, @row * 7, 2, @n * 4)', chalk: 'fbm(@u * 5, @v * 5, 3, 0.5, 3, 5)',
    },
    color: { ramp: '0.6 + @grain * 0.25 * @wear + @chalk * 0.2 - smoothstep(0.88, 1, @f) * 0.7 + rand(@row + @seed) * 0.08', stops: [[0, '@shade'], [0.6, '@paint'], [1, '@light']] },
    height: '(1 - @f) * 0.012 + @grain * 0.0004 * @wear', roughness: '0.7',
  },
  earth: {
    about: 'The floor of a wood: dark soil with last year\'s leaves lying on it, brown and ochre.',
    size: 2,
    params: { leaves: { default: 0.65, min: 0, max: 1 } },
    notes: { leaves: 'How much of the soil has a leaf on it.' },
    colors: { soil: '#2c241b', loam: '#4a3b2a', brown: '#6b4a26', leaf: '#a0763a', ochre: '#c2a05a' },
    let: {
      s: 'fbm(@u * 6, @v * 6, 5, 0.55, 1, 6)', d: 'worley(@u * 17, @v * 17, 4, 17)', id: 'cell(@u * 17, @v * 17, 4, 17)',
      // Leaves drift: they lie thick in one place and leave the soil bare in the next. No two are of a size, and
      // none is round: each has a ragged edge, and most are half under another or half rotted away.
      drift: 'fbm(@u * 3, @v * 3, 3, 0.5, 21, 3)', ragged: 'fbm(@u * 40, @v * 40, 3, 0.55, 13, 40)',
      r: '0.1 + 0.3 * rand(@id * 13 + 2)',
      lying: '(1 - smoothstep(@r - 0.05, @r + 0.05, @d + (@ragged - 0.5) * 0.3)) * step(1 - @leaves * (0.35 + 1.2 * @drift), @id)', tone: 'rand(@id * 57 + 1)',
    },
    color: { mix: [{ ramp: '0.5 + @s * 0.6', stops: [[0, '@soil'], [1, '@loam']] }, { ramp: '@tone * 0.8 + @ragged * 0.3 - 0.05', stops: [[0, '@loam'], [0.3, '@brown'], [0.7, '@leaf'], [1, '@ochre']] }], by: '@lying * (0.55 + 0.45 * @tone)' },
    height: '@lying * 0.004 + @s * 0.004', roughness: '0.95',
  },
  litter: {
    about: 'Fallen leaves lying thick, this year\'s over last year\'s: ochre and brown, curled and half rotted, with dark earth in the gaps.',
    size: 1.6,
    params: { cover: { default: 0.85, min: 0, max: 1 } },
    notes: { cover: 'How much of the ground has a leaf on it.' },
    colors: { soil: '#3a2e22', old: '#5d4526', brown: '#7d5a2e', leaf: '#a87c3e', ochre: '#c9a45c' },
    let: {
      s: 'fbm(@u * 6, @v * 6, 4, 0.55, 1, 6)', ragged: 'fbm(@u * 36, @v * 36, 3, 0.55, 13, 36)',
      // Two falls of leaves, one lying on the other, the lower ones darker. A leaf is a leaf: longer than it is
      // wide, come to a point at each end, lobed, with a midrib, and turned whichever way it fell. Each is drawn in
      // a cell of its own from where a place is in the cell (`cellx`, `celly`), along the leaf and across it.
      id1: 'cell(@u * 13, @v * 13, 4, 13)', id2: 'cell(@u * 19, @v * 19, 9, 19)',
      a1: 'rand(@id1 * 91 + 3) * $TAU', a2: 'rand(@id2 * 67 + 6) * $TAU',
      x1: 'cellx(@u * 13, @v * 13, 4, 13)', y1: 'celly(@u * 13, @v * 13, 4, 13)',
      x2: 'cellx(@u * 19, @v * 19, 9, 19)', y2: 'celly(@u * 19, @v * 19, 9, 19)',
      r1: '0.44 + 0.2 * rand(@id1 * 13 + 2)', r2: '0.4 + 0.2 * rand(@id2 * 7 + 5)',
      n1: '(@x1 * cos(@a1) + @y1 * sin(@a1)) / @r1', c1: 'abs(@y1 * cos(@a1) - @x1 * sin(@a1))',
      n2: '(@x2 * cos(@a2) + @y2 * sin(@a2)) / @r2', c2: 'abs(@y2 * cos(@a2) - @x2 * sin(@a2))',
      w1: '@r1 * 0.5 * pow(max(0, 1 - @n1 * @n1), 0.75) * (1 + 0.22 * sin(@n1 * 9 + @id1 * 40))',
      w2: '@r2 * 0.5 * pow(max(0, 1 - @n2 * @n2), 0.75) * (1 + 0.22 * sin(@n2 * 9 + @id2 * 40))',
      f1: '@c1 / max(0.001, @w1) + (@ragged - 0.5) * 0.4', f2: '@c2 / max(0.001, @w2) + (@ragged - 0.5) * 0.4',
      under: '(1 - smoothstep(0.85, 1.05, @f1)) * step(1 - @cover, rand(@id1 * 3 + 1))',
      over: '(1 - smoothstep(0.85, 1.05, @f2)) * step(1 - @cover * 0.8, rand(@id2 * 5 + 4))',
      rib1: '1 - smoothstep(0.012, 0.04, @c1)', rib2: '1 - smoothstep(0.012, 0.04, @c2)',
      t1: 'rand(@id1 * 57 + 1)', t2: 'rand(@id2 * 31 + 8)',
    },
    color: {
      mix: [
        { mix: [{ ramp: '0.5 + @s * 0.6', stops: [[0, '@soil'], [1, '@old']] }, { ramp: '@t1 * 0.7 + @ragged * 0.25 - @rib1 * 0.2 + min(1, @f1) * 0.08', stops: [[0, '@old'], [0.5, '@brown'], [1, '@leaf']] }], by: '@under' },
        { ramp: '@t2 * 0.8 + @ragged * 0.3 - @rib2 * 0.22 + min(1, @f2) * 0.08', stops: [[0, '@brown'], [0.5, '@leaf'], [1, '@ochre']] },
      ],
      by: '@over',
    },
    // A dry leaf is cupped: its edges stand higher than its midrib.
    height: '@under * 0.004 * (0.45 + 0.55 * min(1, @f1)) + @over * 0.007 * (0.45 + 0.55 * min(1, @f2)) + @s * 0.003', roughness: '0.93',
  },
  checker: {
    about: 'Squares of two colours: the plainest pattern there is, and the one to start a new pattern from.',
    size: 1,
    params: { count: { default: 4, min: 2, max: 64 } },
    notes: { count: 'How many squares a tile holds each way (an even number).' },
    colors: { one: '#e8e4da', two: '#2c2f36' },
    color: { mix: ['@one', '@two'], by: 'checker(@u * 2 * max(1, round(@count / 2)), @v * 2 * max(1, round(@count / 2)))' },
    roughness: '0.6',
  },
};
