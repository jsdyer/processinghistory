"""Reproduce a small, dated national program inventory from IRCC committee tables."""
from collections import defaultdict
from datetime import date
from hashlib import sha256
from html.parser import HTMLParser
import json
import re

from collect import DATA, PROGRAMS, fetch, source_date, write_json

BASE = 'https://www.canada.ca/en/immigration-refugees-citizenship/corporate/transparency/committees/'
# Explicit editions. Refresh only after reviewing the definitions of all five rows.
PACKAGES = {
    '2025-08-31': 'cimm-oct-30-2025/master-data-sheet.html',
    '2025-09-30': 'cimm-dec-04-2025/master-data.html',
    '2025-11-30': 'secd-feb-09-2026/master-data-sheet.html',
    '2026-01-31': 'cimm-mar-23-2026/comprehensive-data-package.html',
    '2026-02-28': 'cimm-apr-20-2026/comprehensive-data-package.html',
}
OUTPUT = 'program-inventory.json'
REVIEWED = '06ffcccc4b9403d43af4519471bf7befc401119ba84ace9189ae8982a50d1b2c'


class InventoryTable(HTMLParser):
    def __init__(self):
        super().__init__()
        self.section = False
        self.in_table = False
        self.lines = []
        self.rows = []

    def handle_starttag(self, tag, attrs):
        if tag == 'h2':
            self.section = True
            self.heading = []
        elif tag == 'table' and self.section:
            self.section = False
            heading = ' '.join(' '.join(self.heading).split())
            match = re.fullmatch(r'tr - intake, inventories, decisions\s*(?:- )?as of (.+)', heading, re.I)
            if match:
                self.lines.append(source_date(match[1]))
                self.in_table = True
        elif self.in_table:
            if tag == 'tr':
                self.rows.append([])
            if tag in ('td', 'th'):
                self.rows[-1].append([])

    def handle_data(self, text):
        if self.section:
            self.heading.append(text)
        if self.in_table and self.rows and self.rows[-1]:
            self.rows[-1][-1].append(text)

    def handle_endtag(self, tag):
        if tag == 'table':
            self.in_table = False


def extract(raw, expected):
    table = InventoryTable()
    table.feed(raw.decode('utf-8-sig'))
    table.close()
    if table.lines != [expected] or not table.rows:
        raise ValueError('Missing or ambiguous IRCC temporary residence inventory edition')
    rows = [[' '.join(' '.join(cell).split()) for cell in row] for row in table.rows]
    header, *records = rows
    if (header[0] != 'Temporary Resident Line of Business'
            or sum(h.startswith('Processing Inventory') for h in header) != 1
            or any(len(r) != len(header) for r in records)):
        raise ValueError('Unexpected IRCC inventory table layout')
    col = next(i for i, h in enumerate(header) if h.startswith('Processing Inventory'))
    values = defaultdict(list)
    for row in records:
        if not re.fullmatch(r'\d{1,3}(?:,\d{3})*', row[col]):
            raise ValueError('Malformed IRCC inventory count')
        # August 2025 capitalized 'Category' in exactly this heading.
        title = row[0].replace('Work Permit Total by Sub-Category', 'Work Permit Total by Sub-category')
        values[title].append(int(row[col].replace(',', '')))
    # The TRV heading is repeated. Reconcile its subtotal and regular-visa
    # component against the distinct Super Visa line instead of taking row one.
    total, regular = values['Temporary Resident Visa']
    super_visa, = values['Super Visa']
    work, = values['Work Permit Total by Sub-category']
    study, = values['Study Permit']
    if values['Work Permit Total by MYLP Target'] != [work] or total != regular + super_visa:
        raise ValueError('IRCC visa hierarchy or work permit totals disagree')
    return {'asOf': expected, 'source': BASE + PACKAGES[expected], 'trvTotal': total,
            'counts': {'work': work, 'study': study, 'supervisa': super_visa, 'visitor-outside-canada': regular}}


def reviewed(snapshots):
    if not isinstance(snapshots, list) or [r['asOf'] for r in snapshots] != sorted(PACKAGES):
        raise ValueError('Missing or repeated IRCC inventory snapshot')
    for item in snapshots:
        counts = item['counts']
        if (item['source'] != BASE + PACKAGES[item['asOf']] or set(counts) != set(PROGRAMS)
                or any(type(n) is not int or n <= 0 for n in counts.values())
                or counts['visitor-outside-canada'] + counts['supervisa'] != item['trvTotal']
                or date.fromisoformat(item['asOf']) > date.today()):
            raise ValueError('Invalid national IRCC inventory snapshot')
    digest = sha256((json.dumps(snapshots, separators=(',', ':')) + '\n').encode()).hexdigest()
    if digest != REVIEWED:
        raise ValueError('Review changed inventory figures before accepting digest ' + digest)
    return snapshots


if __name__ == '__main__':
    snapshots = [extract(fetch(BASE + path), stamp) for stamp, path in PACKAGES.items()]
    write_json(DATA / OUTPUT, reviewed(snapshots))
