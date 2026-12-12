// Refresh only the local fallback used if Data Drawer is unreachable.
import {readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {series} from '../web/drawer.mjs';
import {sources, valid} from '../web/model-drawer.mjs';

if (!process.argv[2]) throw new Error('Supply the path to datadrawer/web/data');
for (const name of sources) {
  const read = async file => JSON.parse(await readFile(join(process.argv[2], name, file), 'utf8'));
  const data = await series(read, valid);
  await writeFile(new URL('../web/'+name+'.json',import.meta.url), JSON.stringify(data)+'\n');
}
