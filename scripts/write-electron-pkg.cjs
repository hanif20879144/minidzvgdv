'use strict';

const fs = require('node:fs');
const path = require('node:path');

const targetDir = path.resolve(__dirname, '..', 'dist-electron');
fs.mkdirSync(targetDir, { recursive: true });
fs.writeFileSync(
  path.join(targetDir, 'package.json'),
  JSON.stringify({ type: 'commonjs' }, null, 2) + '\n',
  'utf8',
);
console.log('Wrote dist-electron/package.json (type: commonjs)');
