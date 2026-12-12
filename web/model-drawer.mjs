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
