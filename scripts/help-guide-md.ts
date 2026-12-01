/**
 * Writes the portal guide as Markdown for the Google Docs, from the same
 * source as the portal's Help tab (src/config/help-guide.ts).
 *
 *   npx tsx scripts/help-guide-md.ts <out-dir> [names.json]
 *
 * names.json is optional and kept out of the repo: { "<role>": ["Name"] },
 * with roles as in WHO_DOES_WHAT, to fill names into "Who does what".
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { helpMarkdown, whoDoesWhatDoc } from '../src/config/help-guide';

const [outDir, namesFile] = process.argv.slice(2);
if (!outDir) {
  console.error('Usage: npx tsx scripts/help-guide-md.ts <out-dir> [names.json]');
  process.exit(1);
}
const names = namesFile ? JSON.parse(readFileSync(namesFile, 'utf8')) : {};
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'how-the-guild-runs.md'), helpMarkdown(names));
writeFileSync(join(outDir, 'who-does-what.md'), whoDoesWhatDoc(names));
console.log(`Wrote how-the-guild-runs.md and who-does-what.md to ${outDir}`);
