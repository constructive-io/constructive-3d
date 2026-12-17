# @constructive-3d/parser

A Peggy-based parser for [Constructive3D](https://github.com/constructive-io/constructive-3d) scene files. It splits lines into words, expands directives like `include`, `repeat`, and `define`, and checks command syntax without loading geometry or rendering.

```ts
import { check, expand, formatCheck } from '@constructive-3d/parser';

const files = new Map([
  ['main.c3d', new TextEncoder().encode('include part.c3d\n')],
  ['part.c3d', new TextEncoder().encode('add cube\nname box\n')],
]);
const options = { readFile: (path: string) => files.get(path) ?? null, expandDirectives: true };

const { lines, problems } = expand('main.c3d', options);
const { stdout, stderr, exitCode } = formatCheck('main.c3d', check('main.c3d', options));
```

`words(line)` lexes one line. `expand(path, options)` returns words and diagnostics with their original file and line numbers. Words are byte strings (one code unit per byte), not decoded UTF-8. `check(path, options)` adds syntax diagnostics; it does not execute commands, including `load`, or check names, assets, or the current object. `formatExpand(result)` and `formatCheck(path, problems)` return stdout, stderr, and the exit code. `commandTable` and `findCommand(word)` expose the command names, aliases, signatures, and current-object requirements.

The main entry has no filesystem dependency. Preload files in the browser, then pass a synchronous `readFile` that returns bytes or `null` for a missing file. Paths, like words, are byte strings; for non-ASCII Node.js paths, use `Buffer.from(path, 'utf8').toString('latin1')`. For local files in Node.js, import `expand` or `check` from `@constructive-3d/parser/node` to use the filesystem reader by default.

The build generates typed CommonJS and ES module parsers from [`src/grammar/constructive-3d.peggy`](src/grammar/constructive-3d.peggy). Peggy is a build-time dependency only. From the repository root, run `pnpm --filter @constructive-3d/parser build` followed by `pnpm --filter @constructive-3d/parser test` to run the parser's conformance tests. To regenerate command metadata from the command table snapshot, run `pnpm --filter @constructive-3d/parser commands`.
