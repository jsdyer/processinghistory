"""Build country comparisons from the same observed rows as the interactive archive."""
from collections import defaultdict
from datetime import date, timedelta
from html import escape
import re
from urllib.parse import urlencode
from xml.etree import ElementTree as ET

from collect import PROGRAMS
from search_metadata import add_search_metadata

CHECKER = 'https://www.canada.ca/en/immigration-refugees-citizenship/services/application/check-processing-times.html'
NUMERIC = re.compile(r'(\d+) (day|week)s?', re.IGNORECASE)
SHORT = {'visitor-outside-canada': 'Visitor visa', 'supervisa': 'Super visa',
         'study': 'Study permit', 'work': 'Work permit'}


def days(label):
    match = NUMERIC.fullmatch(label or '')
    if match:
        return int(match[1]) * (7 if match[2].lower() == 'week' else 1)
    return None


def link(url, label):
    return f'<a href="{escape(url, quote=True)}">{escape(label)}</a>'


def editions(rows):
    """Choose the last observation of each dated IRCC edition, including corrections."""
    by_date = {row['issued']: row for row in rows if row['issued']}
    return [by_date[key] for key in sorted(by_date)]


def four_weeks_before(latest, timeline):
    if not latest['issued']:
        return None
    target = date.fromisoformat(latest['issued']) - timedelta(weeks=4)
    earliest = target - timedelta(weeks=2)
    return next((row for row in reversed(timeline)
                 if earliest <= date.fromisoformat(row['issued']) <= target), None)


def difference(current_label, previous_label, *, compact=False):
    current, previous = days(current_label), days(previous_label)
    if current is None or previous is None:
        return None
    delta = current - previous
    if delta == 0:
        return 'Unchanged' if compact else 'The two editions give the same duration.'
    # Preserve IRCC's original units in the table and compare week-only series in weeks.
    unit = 'day'
    if 'week' in current_label.lower() and 'week' in previous_label.lower():
        delta //= 7
        unit = 'week'
    if abs(delta) != 1:
        unit += 's'
    amount = f'{abs(delta)} {unit} {"longer" if delta > 0 else "shorter"}'
    return amount if compact else f'The latest estimate is {amount}.'


def date_label(iso):
    when = date.fromisoformat(iso)
    return f'{when:%b} {when.day}, {when.year}'


def page(stage, tool, path, title, description, body, discoverable=True):
    dest = stage / path
    dest.mkdir(parents=True, exist_ok=True)
    base = '../' * len(path.rstrip('/').split('/'))
    view = dict(tool, url=tool['url'] + path, title=title, description=description)
    official_project = tool['source'].rstrip('/') == 'https://github.com/jsdyer/' + tool['id'] and tool['id'] != 'coolcode-tool-template'
    metrics = '<script defer src="/assets/tool-metrics.js" referrerpolicy="no-referrer"></script>' if official_project else ''
    report = link('https://coolcode.ca/report/?tool=' + tool['id'], 'Report an issue') if official_project else ''
    robots = '' if discoverable else '<meta name="robots" content="noindex,follow">'
    guide_assets = ''
    guide_marker = ''
    if path.startswith('records/'):
        guide_assets = f'<link rel="stylesheet" href="{base}guides.css?v=2">'
        guide_marker = ' data-no-coolcode-discovery'
        if path == 'records/':
            guide_assets += f'<script type="module" src="{base}directory.mjs?v=1"></script>'
    doc = f'''<!doctype html><html lang="en-CA"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{escape(title)} · CoolCode</title><meta name="description" content="{escape(description, quote=True)}">
{robots}<link rel="stylesheet" href="{base}style.css">{guide_assets}{metrics}
</head><body data-tool-id="{escape(tool['id'],quote=True)}"><a class="skip" href="#main">Skip to results</a>
<header>{link(base, 'IRCC Processing Time History')}{link('https://coolcode.ca/', 'CoolCode.ca')}</header>
<main id="main"{guide_marker}>{body}</main><footer>{link(base+'reading-the-estimates/', 'How to read an IRCC estimate') if path!='reading-the-estimates/' else ''}{link(CHECKER, 'IRCC’s current processing times')}
{link(base, 'Compare individual application histories')}{report}</footer></body></html>'''
    (dest / 'index.html').write_text(add_search_metadata(doc, view, category='ReferenceApplication'), encoding='utf-8')


def summary_item(program, latest, timeline):
    """Show changes only for published durations on both sides of the date window."""
    previous = four_weeks_before(latest, timeline)
    label = latest['label']
    duration = days(label)
    delta = difference(label, previous['label'], compact=True) if previous else None
    detail = 'No comparable edition' if duration is not None else 'See saved history'
    change = ''
    if delta:
        then = days(previous['label'])
        change = 'longer' if duration > then else 'shorter' if duration < then else 'same'
        detail = f'{delta} since {date_label(previous["issued"])}'
    estimate = label if duration is not None else 'Unavailable'
    return (f'<li><a href="#{escape(program)}" data-change="{change}"><span>{escape(SHORT[program])}</span>'
            f'<strong>{escape(estimate)}</strong><small>{escape(detail)}</small></a></li>')


def recent_chart(program, code, timeline):
    """Show each of the last four editions, including missing or withdrawn cells."""
    sample = timeline[-4:]
    numeric = [r for r in sample if days(r['label']) is not None]
    if len(numeric) < 2:
        return ''
    maximum = max(1, *(days(r['label']) for r in numeric))
    query = urlencode(dict(program=program, country=code, start=numeric[0]['issued'], end=numeric[-1]['issued']))
    bars = []
    for row in sample:
        value = days(row['label'])
        width = 100 * value / maximum if value is not None else 0
        caption = escape(row['label']) if value is not None else 'Unavailable'
        bars.append(f'<li><time datetime="{row["issued"]}">{date_label(row["issued"])}</time>'
                    f'<span aria-hidden="true"><i style="width:{width:.3f}%"></i></span><b>{caption}</b></li>')
    return ('<figure class="profile-bars"><figcaption>Recent IRCC estimates</figcaption><ol>' +
            ''.join(bars) + '</ol><small>Each chart starts at zero. Seven days count as one week.</small>'
            f'<a href="../../?{escape(query)}#between">Compare these dates →</a></figure>')


def program_card(program, code, rows, timeline):
    latest = rows[-1]
    current = latest['label']
    label = current or ('No row in this capture' if current is None else 'No estimate supplied')
    previous = four_weeks_before(latest, timeline)
    body = [f'<section class="surface" id="{program}"><h2>{escape(PROGRAMS[program])}</h2>',
            f'<strong class="profile-estimate" data-numeric="{str(days(current) is not None).lower()}">{escape(label)}</strong>',
            f'<p class="record-dates">IRCC edition {escape(latest["issued"] or "unavailable")} · saved {escape(latest["observed"][:10])} UTC</p>']
    if previous:
        was = previous['label'] or 'No published estimate'
        summary = difference(current, was)
        body.append(f'<p>On {escape(previous["issued"])} the published value was <strong>{escape(was)}</strong>. '
                    + (escape(summary) if summary else 'A numerical change requires a duration in both editions.') + '</p>')
    elif days(current) is not None:
        body.append('<p>The archive has no dated edition four to six weeks earlier for this comparison.</p>')
    body.append(recent_chart(program, code, timeline))
    sample = {r['issued']: r for r in timeline[-4:]}
    if days(current) is None:
        numbered = next((r for r in reversed(timeline) if days(r['label']) is not None), None)
        if numbered:
            sample[numbered['issued']] = numbered
            body.append(f'<p>The last dated estimate retained for this application was {escape(numbered["label"])} '
                        f'in the {escape(numbered["issued"])} edition.</p>')
    if previous:
        sample[previous['issued']] = previous
    if sample:
        entries = ''.join(f'<tr><td>{escape(d)}</td><td>{escape(sample[d]["label"] or "No published estimate")}</td>'
                          f'<td>{link(sample[d]["evidence"], "Source copy observed " + sample[d]["observed"][:10])}</td></tr>'
                          for d in sorted(sample, reverse=True))
        body.append('<details><summary>Published editions and evidence</summary><div class="scroll"><table>'
                    '<thead><tr><th>IRCC edition</th><th>Published value</th><th>Evidence</th></tr></thead>'
                    f'<tbody>{entries}</tbody></table></div></details>')
    if program == 'work':
        body.append('<p>'+link('../../employer-fees/#'+code, 'Compare LMIA, employer compliance and group permit fees')+'</p>')
    url = '../../?' + urlencode({'program': program, 'country': code})
    body.append(f'<nav>{link(url, "Explore the full " + SHORT[program].lower() + " timeline")} '
                f'{link("../../series/" + program + "/" + code + ".csv", "Download observations (CSV)")}</nav></section>')
    return ''.join(body)


def build_country(stage, tool, code, name, histories, checked):
    if not re.fullmatch('[A-Z]{2}', code):
        raise ValueError('Invalid country code for a profile')
    timelines = {k: editions(rows) for k, rows in histories.items()}
    # Once meaningful history exists, a temporary withdrawal keeps the URL usable.
    historic = sum(sum(days(r['label']) is not None for r in series) >= 2
                   for series in timelines.values())
    if historic < 2:
        return None
    current = {k: rows[-1] for k, rows in histories.items()}
    active = sum(days(row['label']) is not None for row in current.values())
    path = 'records/' + code.lower() + '/'
    title = 'Canada visa and permit processing times for applications from ' + name
    reported = [(SHORT[k], row['label']) for k, row in current.items() if days(row['label']) is not None]
    observed = max(row['observed'] for row in current.values())[:10]
    excerpt = '. '.join(f'{k} {v}' for k, v in reported[:2])
    description = (f'IRCC processing estimates for {name} observed {observed}. {excerpt}. Compare dated editions and source records.'
                   if reported else f'Historical IRCC visa and permit estimates for applications from {name}, with dated editions and source records.')
    edition_dates = {row['issued'] for row in current.values()}
    edition = next(iter(edition_dates)) if len(edition_dates) == 1 else None
    stamp = f'<strong>IRCC edition · {date_label(edition)}</strong>' if edition else '<strong>See edition dates below</strong>'
    summary = ''.join(summary_item(k, current[k], timelines[k]) for k in PROGRAMS)
    body = (f'<div class="guide-banner"><p>{link("../", "Browse by country or territory")}</p>'
            f'<h1>Visa and permit processing times from {escape(name)}</h1></div>'
            f'<p class="guide-date">{stamp}<span>Saved {date_label(observed)} UTC</span>'
            f'<span>Checked {date_label(checked[:10])} UTC</span></p>'
            f'<ul class="profile-summary">{summary}</ul>'
            '<p class="guide-note">These are IRCC estimates for applications from ' + escape(name) + '. '
            'Individual waits can differ. Check the '
            f'{link(CHECKER, "official IRCC tool for current estimates and special measures")} before making plans.</p>'
            '<h2>How the estimates changed</h2>'
            '<p class="guide-explanation">Each comparison uses the closest edition saved on or before four weeks earlier, '
            'going back up to six weeks. Select an application to see its full history.</p>'
            '<div class="guide-programs">'
            + ''.join(program_card(k, code, histories[k], timelines[k]) for k in PROGRAMS) + '</div>')
    page(stage, tool, path, title, description, body, discoverable=active >= 2)
    return {'code': code, 'name': name, 'path': path, 'active': active}


def directory(stage, tool, profiles, checked, extra_paths=()):
    listed = sorted((p for p in profiles if p['active'] >= 2), key=lambda p: p['name'].casefold())
    if not listed:
        raise ValueError('No comparable published country estimates')
    groups = defaultdict(list)
    for p in listed:
        groups[p['name'][0].upper()].append(p)
    jumps = ' '.join(link('#group-' + str(i), letter) for i, letter in enumerate(groups))
    sections = []
    for i, (letter, group) in enumerate(groups.items()):
        entries = ''.join(f'<li data-code="{escape(p["code"], quote=True)}">' +
                          link(p['code'].lower() + '/', p['name']) + '</li>' for p in group)
        sections.append(f'<section id="group-{i}"><h2>{escape(letter)}</h2><ul class="country-list">{entries}</ul></section>')
    title = 'Canada visa and permit processing times by country of application'
    description = ('Compare current published IRCC estimates with recent editions for visitor visas, super visas, '
                   'study permits and work permits. Select the country you are applying from.')
    body = ('<div class="guide-banner"><p>Canada · Visas and permits</p>'
            '<h1>Processing times by country of application</h1></div>'
            '<p class="lead">Choose where you’re applying from to compare IRCC estimates for visitor visas, super visas, '
            'study permits and work permits.</p>'
            '<section id="guide-finder" hidden aria-label="Filter the country directory">'
            '<label for="directory-search">Find a country or territory</label>'
            '<div><input id="directory-search" type="search" placeholder="Name or code, e.g. IN" '
            'autocomplete="off" spellcheck="false" aria-controls="directory-results directory-groups">'
            '<button type="button" id="directory-reset" disabled>Clear</button></div>'
            '<p id="directory-status" role="status"></p></section>'
            '<div id="directory-groups">'
            f'<nav aria-label="Jump to a letter">{jumps}</nav>'
            + ''.join(sections) + '</div>'
            '<ul id="directory-results" class="country-list" hidden></ul>'
            f'<p class="guide-note">{len(listed)} countries and territories have at least two application types with a published duration '
            f'in the latest capture. Source checked {escape(checked[:10])} UTC. For other locations or a single series, '
            f'{link("../", "search the full IRCC history archive")}.</p>'
            '<p>For Express Entry invitations to apply for permanent residence, '
            + link('https://coolcode.ca/drawledger/rounds/', 'look up invitation totals and cut-off scores by draw')
            + '. These rounds are Canada-wide.</p>')
    page(stage, tool, 'records/', title, description, body)
    if tool['source'].rstrip('/') != 'https://github.com/jsdyer/' + tool['id'] or tool['id'] == 'coolcode-tool-template':
        return
    ns = 'http://www.sitemaps.org/schemas/sitemap/0.9'
    urlset = ET.Element('urlset', xmlns=ns)
    for path in ['records/', *extra_paths, *(p['path'] for p in listed)]:
        ET.SubElement(ET.SubElement(urlset, 'url'), 'loc').text = 'https://coolcode.ca' + tool['url'] + path
    ET.ElementTree(urlset).write(stage / 'sitemap.xml', encoding='utf-8', xml_declaration=True)
