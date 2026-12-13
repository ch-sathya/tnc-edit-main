import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = process.argv[2] ?? 'dist';
const assets = join(root, 'assets');
const files = [join(root, 'index.html'), ...readdirSync(assets)
  .filter(file => /\.(js|css)$/.test(file)).map(file => join(assets, file))];

for (const file of files) {
  // The privacy notice must identify the processor while the backend uses it.
  const content = readFileSync(file, 'utf8').replace('the Lovable AI gateway to a model provider', '');
  if (/lovable|gptengineer/i.test(content)) throw new Error('Unexpected branding in ' + file);
}
console.log('Branding check passed. The AI processor disclosure is permitted.');
