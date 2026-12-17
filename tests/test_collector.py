import json
from pathlib import Path
import tempfile
import unittest
import sys

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from collect import pack, retain, read_json, check_index, check_update, program_stats

class CaptureTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.history=Path(__file__).resolve().parents[1]/'web/data/history'
        cls.sample=read_json(next(iter(sorted(cls.history.glob('*.json')))),[])[0]
    def source(self):
        s=self.sample
        return {k:{**{c:s['dictionary'][i] for c,i in zip(s['countries'],r['values']) if i},'lastupdated':'September 4, 2018'} for k,r in s['programs'].items()}
    def test_missing_edition_stays_missing(self):
        d=self.source();d['work']['lastupdated']=''
        s=pack(json.dumps(d).encode(),'2018-09-09T00:00:00Z','https://example.org/')
        self.assertIsNone(s['programs']['work']['issued'])
    def test_invalid_partial_source_rejected(self):
        d=self.source();d['work']={'lastupdated':'September 4, 2018'}
        with self.assertRaises(ValueError):pack(json.dumps(d).encode(),'2018-09-09T00:00:00Z','https://example.org/')
    def test_duplicate_and_source_correction(self):
        with tempfile.TemporaryDirectory() as temp:
            self.assertTrue(retain(Path(temp),self.sample))
            self.assertFalse(retain(Path(temp),self.sample))
            with self.assertRaises(ValueError):retain(Path(temp),dict(self.sample,sha256='different'))

    def capture(self, source):
        return pack(json.dumps(source).encode(),'2018-09-09T00:00:00Z','https://example.org/')

    def test_invalid_payload_must_not_be_silently_discarded(self):
        raw=json.dumps(self.source()).replace('"work":','"work": {}, "work":')
        with self.assertRaisesRegex(ValueError,'Repeated JSON key'):
            pack(raw.encode(),'2018-09-09T00:00:00Z','https://example.org/')
        for field,bad in [('IN',None),('IN','in 3 weeks'),('IN','seven days'),('in','7 days')]:
            source=self.source()
            source['study'][field]=bad
            with self.assertRaises(ValueError):
                self.capture(source)

    def test_coverage_is_per_program_even_when_totals_agree(self):
        data=self.source()
        data['work']['IN']='1 day'
        previous=self.capture(data)
        names={c:c for c in previous['countries']}
        original=program_stats(previous)['work']
        data['work']['IN']='No processing time available'
        now=check_update(previous,self.capture(data),names)['work']
        self.assertEqual(now['rows'],original['rows'])
        self.assertEqual(now['numbered'],original['numbered']-1)
        self.assertEqual(now['unavailable'],original['unavailable']+1)
        data['work']['lastupdated']='September 3, 2018'
        with self.assertRaisesRegex(ValueError,'Older source edition'):
            check_update(previous,self.capture(data),names)
        data['work']['lastupdated']='September 4, 2018'
        data['work']['ZZ']=data['work'].pop('IN')
        with self.assertRaisesRegex(ValueError,'disappeared from work'):
            check_update(previous,self.capture(data),dict(names,ZZ='Example'))

    def test_archive_shape_and_index_must_agree(self):
        snap=self.capture(self.source())
        info=program_stats(snap)
        index=dict(checkedAt=snap['observedAt'],latestObservedAt=snap['observedAt'],
                   latestSourceDate='2018-09-04',latestHash=snap['sha256'],
                   captureCount=1,seriesCount=sum(p['rows'] for p in info.values()))
        self.assertEqual(check_index(index,[snap]),info)
        with self.assertRaises(ValueError):
            check_index(dict(index,latestHash='a'*64),[snap])
        with self.assertRaises(ValueError):
            check_index(index,[dict(snap,countries=snap['countries'][::-1])])
        snap['programs']['work']['values'][-1]=-1
        with self.assertRaises(ValueError):
            check_index(index,[snap])

    def test_each_archived_program_respects_order_even_across_undated_copies(self):
        first=self.capture(self.source())
        middle=self.capture(self.source())
        middle['observedAt']='2018-09-10T00:00:00Z'
        middle['programs']['work']['issued']=None
        last=self.capture(self.source())
        last['observedAt']='2018-09-11T00:00:00Z'
        info=program_stats(last)
        index=dict(checkedAt=last['observedAt'],latestObservedAt=last['observedAt'],
                   latestSourceDate='2018-09-04',latestHash=last['sha256'],
                   captureCount=3,seriesCount=sum(p['rows'] for p in info.values()))
        self.assertEqual(check_index(index,[first,middle,last]),info)
        for date in ('2018-09-03','2018-9-04',''):
            last['programs']['work']['issued']=date
            with self.subTest(date=date), self.assertRaises(ValueError):
                check_index(index,[first,middle,last])
        last['programs']['work']['issued']='2018-09-04'
        for stamp in ('2018-09-10T0:00:00Z','2018-09-10T25:00:00Z','2018-09-10T11:00:00'):
            with self.subTest(stamp=stamp), self.assertRaises(ValueError):
                check_index(index,[first,dict(middle,observedAt=stamp),last])

    def test_same_edition_can_revert_to_an_earlier_value(self):
        data=self.source()
        data['work']['IN']='2 days'
        first=self.capture(data)
        data['work']['IN']='3 days'
        second=dict(self.capture(data),observedAt='2018-09-10T00:00:00Z')
        with tempfile.TemporaryDirectory() as temp:
            for item in (first,second,dict(first,observedAt='2018-09-11T00:00:00Z')):
                self.assertTrue(retain(Path(temp),item))
            self.assertFalse(retain(Path(temp),dict(first,observedAt='2018-09-12T00:00:00Z')))
            self.assertEqual(len(read_json(Path(temp)/'history/2018-09.json',[])),3)
