// Read only the editions named by Data Drawer's manifest. A decade can include
// several versions of the same period. Never select by position in the file.
// The publisher hashes compact JSON for [rows, source]. This series uses
// integers only. Check the actual contents of each newly loaded edition.
async function fingerprint(edition) {
  const data=new TextEncoder().encode(JSON.stringify([edition.rows,edition.source]));
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',data));
  return Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
}

export async function series(read, validate, saved, reuse=true) {
  const index = await read('index.json');
  const periods = Object.keys(index.latest).sort();
  if (!periods.length || !Number.isFinite(Date.parse(index.checked)) ||
      (saved && (!Number.isFinite(Date.parse(saved.checked)) ||
        Date.parse(index.checked) < Date.parse(saved.checked) ||
        Object.keys(saved.rows).some(period=>!Object.hasOwn(index.latest,period))))) throw new Error('Incomplete or older index');
  const names = {}, rows = {}, hashes = {}, files = new Map();
  for (const period of periods) {
    const {hash, file, count} = index.latest[period];
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period) || !/^[a-f0-9]{64}$/.test(hash) ||
        file !== period.slice(0, 3) + '0s.json' || !Number.isSafeInteger(count) || count<1) throw new Error('Invalid period');
    hashes[period] = hash;
    let records;
    if (reuse && saved?.hashes[period] === hash) {
      records = Object.entries(saved.rows[period]).map(([id,value])=>({id,value,name:saved.names[id]}));
    } else {
      if (!files.has(file)) files.set(file, await read(file));
      const edition = files.get(file).findLast(r => r.period === period && r.hash === hash);
      if (!edition || !Array.isArray(edition.rows) || !edition.source || await fingerprint(edition)!==hash)
        throw new Error('Invalid edition contents');
      records = edition.rows;
    }
    if (records.length !== count) throw new Error('Incomplete edition');
    const point = rows[period] = {};
    for (const {id, name, value} of records) {
      if (!validate(id, value, period) || !Number.isFinite(value) || value < 0 ||
          typeof name !== 'string' || !name || id in point) throw new Error('Invalid row');
      names[id] = name;
      point[id] = value;
    }
  }
  return {checked:index.checked, hashes, names, rows};
}

async function json(url, signal) {
  const response = await fetch(url, {signal, credentials:'omit', referrerPolicy:'no-referrer'});
  if (!response.ok) throw new Error('Unavailable snapshot');
  return response.json();
}

export async function drawer(name, validate) {
  const local = await json(new URL('./' + name + '.json', import.meta.url));
  if (location.hostname === 'coolcode.ca') {
    try {
      const signal = AbortSignal.timeout(5000);
      const current = await series(file => json('/datadrawer/data/' + name + '/' + file, signal), validate, local);
      return {...current, origin:'Data Drawer'};
    } catch {
      return {...local, origin:'Latest Data Drawer release could not be verified. Showing the saved copy'};
    }
  }
  return {...local, origin:'Bundled Data Drawer copy'};
}
