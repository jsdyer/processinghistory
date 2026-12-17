"""Validate and store observations of IRCC's country-based processing time feed."""
import argparse
from datetime import datetime, timezone
from hashlib import sha256
import json
from pathlib import Path
import re
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'web/data'
OFFICIAL = 'https://www.canada.ca/content/dam/ircc/documents/json/data-ptime-en.json'
COUNTRIES = 'https://www.canada.ca/content/dam/ircc/documents/json/data-country-name-en.json'
PROGRAMS = {'visitor-outside-canada':'Visitor visa from outside Canada', 'supervisa':'Super visa', 'study':'Study permit', 'work':'Work permit'}

def write_json(path, value):
    path.parent.mkdir(parents=True,exist_ok=True)
    tmp = path.with_suffix('.tmp')
    tmp.write_text(json.dumps(value,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
    tmp.replace(path)

def read_json(path, default):
    return json.loads(path.read_text(), object_pairs_hook=unique_keys) if path.exists() else default

def fetch(url):
    with urlopen(Request(url,headers={'User-Agent':'CoolCode-ProcessingHistory/1.0 (+https://coolcode.ca/processinghistory/)'}),timeout=35) as response:
        body=response.read(2_000_001)
        if len(body)>2_000_000: raise ValueError('Unexpectedly large IRCC source')
        return body

def source_date(value):
    return datetime.strptime(value.strip(),'%B %d, %Y').date().isoformat()

def unique_keys(pairs):
    data = dict(pairs)
    if len(data) != len(pairs):
        raise ValueError('Repeated JSON key in IRCC data')
    return data


def published_duration(label):
    return isinstance(label, str) and bool(re.fullmatch(r'[0-9]+ (?:week|day)s?', label, re.I))


def program_stats(snap):
    countries, labels = snap['countries'], snap['dictionary']
    if (not countries or countries != sorted(set(countries))
            or any(not re.fullmatch('[A-Z]{2}', code) for code in countries)
            or not labels or labels[0] is not None or len(labels) != len(set(labels))
            or any(not published_duration(v) and v != 'No processing time available' for v in labels[1:])):
        raise ValueError('Invalid IRCC country or duration dictionary')
    result = {}
    for program in PROGRAMS:
        row = snap['programs'][program]
        values = row['values']
        if (len(values) != len(countries)
                or any(type(i) is not int or not 0 <= i < len(labels) for i in values)):
            raise ValueError('IRCC series does not align with its country dictionary')
        if row['issued'] and (datetime.strptime(row['issued'], '%Y-%m-%d').date().isoformat()
                             > snap['observedAt'][:10]):
            raise ValueError('Source date later than observation')
        numbered = sum(published_duration(labels[i]) for i in values)
        present = sum(i != 0 for i in values)
        result[program] = dict(issued=row['issued'], rows=present,
                               numbered=numbered, unavailable=present-numbered)
    return result


def check_update(previous, snap, names):
    stats = program_stats(snap)
    if not all(isinstance(names.get(c), str) and names[c].strip() for c in snap['countries']):
        raise ValueError('Missing current country label')
    for program, info in stats.items():
        if not info['issued'] or info['numbered'] < 10:
            raise ValueError(f'Incomplete current estimates for {program}')
        if previous:
            past = previous['programs'][program]
            if past['issued'] and info['issued'] < past['issued']:
                raise ValueError(f'Older source edition for {program}')
            def included(capture):
                values = capture['programs'][program]['values']
                return {c for c, i in zip(capture['countries'], values, strict=True) if i}
            if included(previous) - included(snap):
                raise ValueError(f'Country rows disappeared from {program}. Review the source coverage.')
    return stats


def check_index(index, snapshots):
    if not snapshots or index['captureCount'] != len(snapshots):
        raise ValueError('Capture index disagrees with history')
    last = ''
    editions = {}
    for snap in snapshots:
        observed = snap['observedAt']
        # Ordering the archive by unvalidated timestamp strings can give a
        # private date lookup a later copy. All saved observations are UTC.
        parsed = datetime.strptime(observed, '%Y-%m-%dT%H:%M:%SZ')
        if parsed.strftime('%Y-%m-%dT%H:%M:%SZ') != observed:
            raise ValueError('Expected canonical UTC capture timestamp')
        if observed <= last or not re.fullmatch('[0-9a-f]{64}', snap['sha256']):
            raise ValueError('Invalid archive order or source fingerprint')
        last = observed
        stats = program_stats(snap)
        for name, record in stats.items():
            issued = record['issued']
            if issued is None:
                continue
            if (not re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}', issued)
                    or issued < editions.get(name, '')):
                raise ValueError(f'Invalid or older archived edition for {name}')
            editions[name] = issued
    if (index['latestObservedAt'] != last or index['checkedAt'] < last
            or index['latestHash'] != snapshots[-1]['sha256']
            or index['latestSourceDate'] != stats['visitor-outside-canada']['issued']
            or index['seriesCount'] != sum(v['rows'] for v in stats.values())):
        raise ValueError('Latest IRCC index does not match the saved capture')
    return stats


def pack(raw, captured, evidence):
    payload=json.loads(raw.decode('utf-8-sig'), object_pairs_hook=unique_keys)
    country_codes=sorted({c for key in PROGRAMS for c in payload[key] if re.fullmatch('[A-Z]{2}',c)})
    if len(country_codes)<100:raise ValueError('Unexpectedly sparse country coverage')
    dictionary=[None]
    value_ids={None:0}
    records={}
    for key in PROGRAMS:
        row=payload[key]
        if any(not re.fullmatch('[A-Z]{2}', c) and c != 'lastupdated' for c in row):
            raise ValueError(f'Unknown IRCC field for {key}')
        updated=source_date(row['lastupdated']) if row.get('lastupdated','').strip() else None
        if updated and updated>captured[:10]:raise ValueError('Source date later than observation')
        values=[]
        for code in country_codes:
            value=row.get(code)
            if code in row and not (published_duration(value) or value == 'No processing time available'): raise ValueError(f'Unexpected estimate in {key}/{code}')
            if value not in value_ids:
                value_ids[value]=len(dictionary)
                dictionary.append(value)
            values.append(value_ids[value])
        if sum(published_duration(v) for v in row.values())<10:raise ValueError(f'No usable estimates for {key}')
        records[key]={'issued':updated,'values':values}
    return {'observedAt':captured,'evidence':evidence,'sha256':sha256(raw).hexdigest(),'countries':country_codes,'dictionary':dictionary,'programs':records}

def retain(data, snap):
    day=snap['observedAt'][:10]
    path=data/'history'/(day[:7]+'.json')
    observations=read_json(path,[])
    # Store new editions and same-edition corrections. A fresh fetch is recorded
    # in index.json even when the normalized data has not changed.
    for old in observations:
        if old['observedAt'] == snap['observedAt']:
            if old['sha256'] == snap['sha256']:
                return False
            raise ValueError('Different source data for an existing capture timestamp')
    # A return to A after B is a new observation, even in the same month.
    previous = max((o for o in observations if o['observedAt'] < snap['observedAt']),
                   key=lambda o: o['observedAt'], default=None)
    if previous and previous['sha256'] == snap['sha256']:
        return False
    observations.append(snap)
    write_json(path,sorted(observations,key=lambda r:r['observedAt']))
    return True

def update(data=DATA):
    now=datetime.now(timezone.utc).isoformat(timespec='seconds').replace('+00:00','Z')
    raw=fetch(OFFICIAL)
    snap=pack(raw,now,OFFICIAL)
    names=json.loads(fetch(COUNTRIES).decode('utf-8-sig'), object_pairs_hook=unique_keys)['country-name']
    if not isinstance(names,dict) or not all(isinstance(n,str) for n in names.values()) or len(names)<100:raise ValueError('Incomplete country name lookup')
    # The feed includes Greenland (GL), absent from IRCC's separate label list.
    names.setdefault('GL','Greenland')
    snapshots = [s for path in sorted((data/'history').glob('*.json')) for s in read_json(path, [])]
    previous = snapshots[-1] if snapshots else None
    if previous and previous['observedAt'] >= now:
        raise ValueError('Source check must follow the newest archived observation')
    stats = check_update(previous, snap, names)
    changed = not previous or previous['sha256'] != snap['sha256']
    if changed:
        snapshots.append(snap)
    elif previous['programs'] != snap['programs'] or previous['countries'] != snap['countries'] or previous['dictionary'] != snap['dictionary']:
        raise ValueError('Saved rows disagree with a fresh copy of the same IRCC file')
    index = dict(checkedAt=now, latestObservedAt=snapshots[-1]['observedAt'],
                 latestSourceDate=snap['programs']['visitor-outside-canada']['issued'],
                 latestHash=snap['sha256'], captureCount=len(snapshots),
                 seriesCount=sum(info['rows'] for info in stats.values()), programs=PROGRAMS)
    check_index(index, snapshots)
    if changed:
        retain(data,snap)
    write_json(data/'countries.json',names)
    write_json(data/'index.json',index)
    return index

if __name__=='__main__':
    print(json.dumps(update(),indent=2))
