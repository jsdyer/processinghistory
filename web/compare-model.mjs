import {days} from './model.mjs?v=4';

// All country arrays share the same chronological provenance index. Keep the last
// copy of an edition, even if a correction removed a country or withdrew a value.
export function editions(provenance, program) {
  const latest = new Map();
  provenance.forEach((source, index) => {
    const date = source.issued[program];
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) latest.set(date, {date, index, source});
  });
  return [...latest.values()].sort((a,b) => a.date.localeCompare(b.date));
}

// A shortcut chooses a real publication within one week of the requested lookback.
// A tie favours the more recent edition, and a long archive gap gets no shortcut.
export function earlierDate(dates, end, span) {
  let winner=null, distance=Infinity;
  for (const date of dates) {
    if (date >= end) continue;
    const gap = (Date.parse(end)-Date.parse(date))/86400000;
    const error = Math.abs(gap-span);
    if (error <= 7 && (error < distance || (error === distance && date>winner))) {
      winner=date;
      distance=error;
    }
  }
  return winner;
}

export function windowDates(dates, start, end) {
  if (dates.length < 2) return null;
  if (dates.includes(start) && dates.includes(end) && start < end)
    return {start, end, changed:false};
  const last = dates.at(-1);
  const first = earlierDate(dates,last,28);
  return {start:first || dates.at(-2), end:last, changed:start != null || end != null};
}

export function changeLabel(before, after) {
  const a=days(before), b=days(after);
  if (a === null || b === null) return 'No comparison';
  if (a === b) return 'Unchanged';
  const weeks = [before,after].every(value => /weeks?$/i.test(value));
  const amount=Math.abs(b-a)/(weeks?7:1);
  return amount+' '+(weeks?'week':'day')+(amount===1?'':'s')+(b>a?' longer':' shorter');
}

export function comparison(archive, program, values, start, end) {
  const range = editions(archive, program).filter(row => start <= row.date && row.date <= end);
  if (range[0]?.date !== start || range.at(-1)?.date !== end || start >= end)
    throw new Error('Choose two different dates in order.');
  const lines = values.map(series => {
    const labels=series[program];
    if (!Array.isArray(labels) || labels.length !== archive.length)
      throw new Error('Country file and archive index differ.');
    const cells = range.map(row => ({...row, label:labels[row.index] ?? 'No entry'}));
    return {cells, change:changeLabel(cells[0].label,cells.at(-1).label)};
  });
  return {range, lines};
}

export function selectedCodes(request, options, defaults) {
  if (request != null) {
    const codes=request.split(',');
    if (codes.length >= 2 && codes.length <= 4 && new Set(codes).size === codes.length &&
        codes.every(code=>options.has(code))) return codes;
  }
  return [...new Set([...defaults, ...options.keys()])].filter(c=>options.has(c)).slice(0,2);
}

// A single zero-based axis for every endpoint, even when IRCC switches units.
// Only compare spreads for the same full selection of countries on both dates.
export function endpointScale(lines) {
  const pairs=lines.map(({cells})=>[cells[0].label,cells.at(-1).label]);
  const values=pairs.map(pair=>pair.map(days));
  const maximum=Math.max(0,...values.flat().filter(Number.isFinite));
  const bars=values.map(pair=>pair.map(value=>
    value===null ? null : maximum===0 ? 0 : 100*value/maximum));
  const complete=values.length>=2 && values.flat().every(Number.isFinite);
  const weeks=pairs.flat().every(label=>/weeks?$/i.test(label));
  const spreads=complete ? [0,1].map(column=>{
    const durations=values.map(row=>row[column]);
    const gap=(Math.max(...durations)-Math.min(...durations))/(weeks?7:1);
    return gap+' '+(weeks?'week':'day')+(gap===1?'':'s');
  }) : null;
  return {bars,spreads};
}
