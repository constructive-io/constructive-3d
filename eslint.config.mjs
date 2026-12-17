import base from '@constructive-io/eslint-config';

export default [
  ...base,
  { ignores: ['packages/parser/src/command-table.ts'] },
];
