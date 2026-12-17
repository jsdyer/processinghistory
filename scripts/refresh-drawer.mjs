// Refresh only the local fallback used if Data Drawer is unreachable.
import {readFile, writeFile, rename} from 'node:fs/promises';
import {join} from 'node:path';
import {series} from '../web/drawer.mjs';
import {sources, valid} from '../web/model-drawer.mjs';

if (!process.argv[2]) throw new Error('Supply the path to datadrawer/web/data');
for (const name of sources) {
  const read = async file => JSON.parse(await readFile(join(process.argv[2], name, file), 'utf8'));
  const file = new URL('../web/'+name+'.json',import.meta.url);
  const previous = JSON.parse(await readFile(file,'utf8'));
  const data = await series(read, valid, previous, false);
  const pending = new URL(file+'.tmp');
  await writeFile(pending, JSON.stringify(data)+'\n');
  await rename(pending, file);
}
