// Corrections on the same edition date supersede earlier copies, even if a
// duration was withdrawn. Undated captures cannot be assigned an edition.
export function tableRows(rows, year, editionsOnly) {
  let records = rows;
  if (editionsOnly) {
    const last = new Map();
    for (const row of rows) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(row.issued)) last.set(row.issued, row);
    }
    records = rows.filter(row => last.get(row.issued) === row);
  }
  return year ? records.filter(row => row.date.startsWith(year+'-')) : records;
}

// A scatter plot needs room above and below the points, including a constant series.
export function chartTicks(durations) {
  if (!durations.length) return [];
  const low = Math.min(...durations), high = Math.max(...durations);
  const distance = Math.max(4, high-low);
  const scale = 10 ** Math.floor(Math.log10(distance/4));
  const step = [1, 2, 2.5, 5, 10].map(n=>n*scale).find(n=>n*4>=distance && Number.isInteger(n));
  const start = Math.max(0,Math.floor(low / step) * step - (low===high ? 2*step : 0));
  const count = Math.max(4, Math.ceil((high-start) / step));
  return Array.from({length:count+1}, (_,i)=>start + i*step);
}

export function otherEstimates(names, program, data, provenance) {
  return names.filter(item => item.value !== program).map(({value,text}) => {
    if (data[value]?.length !== provenance.length) throw new Error('Incomplete program series.');
    return {program:value, name:text, label:data[value].at(-1) ?? 'No row in this capture',
      issued:provenance.at(-1).issued[value]};
  });
}
