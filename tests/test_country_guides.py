from pathlib import Path
import sys
import tempfile
import unittest
from xml.etree import ElementTree as ET

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from collect import PROGRAMS
from country_guides import program_card, build_country, directory, difference, editions, four_weeks_before

TOOL = {'id': 'processinghistory', 'url': '/processinghistory/', 'source': 'https://github.com/jsdyer/processinghistory'}


def row(issued, label):
    return {'issued': issued, 'label': label, 'observed': (issued or '2022-12-01') + 'T12:30:00Z',
            'evidence': 'https://example.ca/record'}


class CountryGuides(unittest.TestCase):
    def test_small_chart_compares_latest_saved_editions_and_keeps_gaps(self):
        rows = [row('2026-10-21', '1 week'), row('2026-10-28', '4 weeks'),
                row('2026-10-28', None), row('2026-11-04', '14 days')]
        result = program_card('study', 'AA', rows, editions(rows))
        self.assertIn('width:50.000%', result)
        self.assertIn('width:100.000%', result)
        self.assertIn('Unavailable', result)
        self.assertIn('start=2026-10-21&amp;end=2026-11-04#between', result)
        self.assertNotIn('profile-bars', program_card('study', 'AA', rows[:1], editions(rows[:1])))

    def test_nearest_earlier_edition_is_dated_and_bounded(self):
        rows = [row('2026-09-10', '5 weeks'), row('2026-10-22', '2 weeks'),
                row('2026-10-22', '3 weeks'), row('2026-11-01', '4 weeks'), row('2026-11-25', '30 days')]
        timeline = editions(rows)
        self.assertEqual(four_weeks_before(rows[-1], timeline)['label'], '3 weeks')
        self.assertIsNone(four_weeks_before(rows[-1], timeline[:1]))
        self.assertIsNone(four_weeks_before(row(None, '1 week'), timeline))
        self.assertIn('9 days longer', difference('30 days', '3 weeks'))
        self.assertIn('2 weeks shorter', difference('1 week', '3 weeks'))
        self.assertIsNone(difference('No processing time available', '3 days'))

    def test_last_duration_keeps_its_own_evidence_even_after_a_long_gap(self):
        rows = [dict(row('2022-02-01', '3 weeks'), evidence='https://example.ca/earlier')]
        rows.extend(row('2026-12-0'+str(i), None) for i in range(1, 6))
        result = program_card('study', 'AA', rows, editions(rows))
        self.assertIn('3 weeks', result)
        self.assertIn('https://example.ca/earlier', result)

    def test_keep_withdrawn_profiles_exclude_thin_series_and_only_index_active(self):
        with tempfile.TemporaryDirectory() as directory_name:
            stage = Path(directory_name)
            rows = [row('2026-10-21', '7 days'), row('2026-11-11', '4 days')]
            histories = {key: rows[:] for key in PROGRAMS}
            checked = '2026-11-27T11:23:00Z'
            active = build_country(stage, TOOL, 'AA', 'Example & District', histories, checked)
            inactive_histories = {k: v + [row('2026-11-25', None if k == 'work' else 'No processing time available')]
                                  for k, v in histories.items()}
            inactive = build_country(stage, TOOL, 'BB', 'Example County', inactive_histories, checked)
            thin = {k: [row('2026-11-11', 'No processing time available')] for k in PROGRAMS}
            self.assertIsNone(build_country(stage, TOOL, 'CC', 'Example Region', thin, checked))
            self.assertEqual(active['active'], 4)
            self.assertEqual(inactive['active'], 0)
            directory(stage, TOOL, [active, inactive], checked)
            retired_html = (stage / 'records/bb/index.html').read_text()
            self.assertIn('noindex,follow', retired_html)
            self.assertIn('No row in this capture', retired_html)
            self.assertIn('No processing time available', retired_html)
            self.assertIn('last dated estimate', retired_html)
            self.assertIn('<a href="../">', retired_html)
            urls = [tag.text for tag in ET.parse(stage / 'sitemap.xml').findall('.//{*}loc')]
            self.assertEqual(urls, ['https://coolcode.ca/processinghistory/records/',
                                    'https://coolcode.ca/processinghistory/records/aa/'])
            self.assertIn('Example &amp; District', (stage / 'records/index.html').read_text())

    def test_profile_summaries_distinguish_editions_from_checks_and_respect_withdrawals(self):
        with tempfile.TemporaryDirectory() as directory_name:
            stage = Path(directory_name)
            histories = {
                'visitor-outside-canada': [row('2026-11-04', '3 weeks'), row('2026-12-02', '30 days')],
                'supervisa': [row('2026-11-04', '30 days'), row('2026-12-02', '30 days')],
                'study': [row('2026-11-04', '4 weeks'), row('2026-12-02', '2 weeks')],
                'work': [row('2026-11-04', '5 days'), row('2026-12-02', '8 days'), row('2026-12-02', None)],
            }
            checked = '2026-12-06T12:00:00Z'
            profile = build_country(stage, TOOL, 'XY', 'Place & Region', histories, checked)
            directory(stage, TOOL, [profile], checked)
            guide = (stage / 'records/xy/index.html').read_text()
            self.assertIn('IRCC edition · Dec 2, 2026', guide)
            self.assertIn('Checked Dec 6, 2026 UTC', guide)
            self.assertIn('9 days longer since Nov 4, 2026', guide)
            self.assertIn('Unchanged since Nov 4, 2026', guide)
            self.assertIn('2 weeks shorter since Nov 4, 2026', guide)
            self.assertIn('Unavailable', guide)
            self.assertNotIn('3 days longer', guide)
            self.assertIn('href="../../series/work/XY.csv"', guide)
            self.assertIn('href="../../guides.css?', guide)
            self.assertNotIn('directory.mjs', guide)
            index = (stage / 'records/index.html').read_text()
            self.assertIn('src="../directory.mjs?', index)
            self.assertIn('id="guide-finder" hidden', index)
            self.assertIn('data-code="XY"><a href="xy/">Place &amp; Region</a>', index)
