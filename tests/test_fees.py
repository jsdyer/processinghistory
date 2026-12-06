from pathlib import Path
import sys
import unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from employer_fees import check, SOURCES


class Checks(unittest.TestCase):
    def test_source_drift_and_outage(self):
        pages={url:'<p>'+'</p><p>'.join(terms)+'</p>' for url,terms in SOURCES.values()}
        def fetch(url):
            if url==SOURCES['ESDC Agricultural Stream'][0]:
                raise TimeoutError()
            return pages[url].replace('690.00','700.00')
        states=check(fetch)['sources']
        self.assertEqual(states,{'IRCC fee list':'review','ESDC low-wage stream':'matched','ESDC Agricultural Stream':'unavailable'})
