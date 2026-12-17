export const sources = ['castudypermits'];
export const valid = (id, value) => id === 'processed' && Number.isSafeInteger(value);

export function breakdown(rows, a, b) {
  const value = (year, month) => rows[year+'-'+String(month).padStart(2,'0')]?.processed ?? null;
  const months = Array.from({length:12}, (_,i) => ({
    month:i+1, a:value(a,i+1), b:value(b,i+1)
  }));
  const common = months.filter(row => row.a !== null && row.b !== null);
  const sum = key => common.length ? common.reduce((total,row) => total + row[key],0) : null;
  const first = sum('a'), second = sum('b');
  return {months, common, first, second, change:second ? (first-second)/second : null};
}

export function drawerLink(a,b,month) {
  if(![a,b].every(y=>/^\d{4}$/.test(y)) || String(a)===String(b) || !Number.isInteger(month) || month<1 || month>12)
    throw Error('Choose a shared month and two different years.');
  const [from,to]=[a,b].sort().map(year=>year+'-'+String(month).padStart(2,'0'));
  return '/datadrawer/?'+new URLSearchParams({drawer:'castudypermits',id:'processed',from,to})+'#explore';
}
