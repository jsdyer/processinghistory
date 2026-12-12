// Read only the editions named by Data Drawer's manifest. A decade can include
// several versions of the same period. Never select by position in the file.
export async function series(read, validate, saved) {
  const index = await read('index.json');
  const periods = Object.keys(index.latest).sort();
  if (!periods.length || !Number.isFinite(Date.parse(index.checked)) ||
      (saved && index.checked < saved.checked)) throw new Error('Incomplete or older index');
  const names = {}, rows = {}, hashes = {}, files = new Map();
  for (const period of periods) {
    const {hash, file, count} = index.latest[period];
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period) || !/^[a-f0-9]{64}$/.test(hash) ||
        file !== period.slice(0, 3) + '0s.json' || !count) throw new Error('Invalid period');
    hashes[period] = hash;
    if (saved?.hashes[period] === hash) {
      rows[period] = saved.rows[period];
      for (const key in rows[period]) names[key] = saved.names[key];
      continue;
    }
    if (!files.has(file)) files.set(file, await read(file));
    const edition = files.get(file).find(r => r.period === period && r.hash === hash);
    if (edition?.rows.length !== count) throw new Error('Incomplete edition');
    const point = rows[period] = {};
    for (const {id, name, value} of edition.rows) {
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
    } catch { /* A partial publication must not mix incompatible releases. */ }
  }
  return {...local, origin:'Bundled Data Drawer copy'};
}
