import json
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'scripts'))
import inventory


def example():
    rows = [('Temporary Resident Line of Business','Processing Inventory'),
            ('Temporary Resident Visa','1,100'), ('Temporary Resident Visa','900'), ('Super Visa','200'),
            ('Work Permit Total by MYLP Target','400'), ('Work Permit Total by Sub-category','400'),
            ('Study Permit','350'), ('Study Permit - Extension','500')]
    heading = '<h2>TR - Intake, Inventories, Decisions</h2><p>As of February 28, 2026</p>'
    body = ''.join(f'<tr><th>{name}</th><td>10</td><td>{value}</td></tr>' for name,value in rows)
    return (heading+'<table>'+body+'</table>').encode()


class InventoryTests(unittest.TestCase):
    def test_distinguish_subtotals_extensions_and_lookalike_rows(self):
        row = inventory.extract(example(),'2026-02-28')
        self.assertEqual(row['counts'],{'visitor-outside-canada':900,'supervisa':200,'study':350,'work':400})
        self.assertEqual(row['trvTotal'],1100)
        alternative=example().replace(b'Sub-category',b'Sub-Category')
        self.assertEqual(inventory.extract(alternative,'2026-02-28'),row)
        with self.assertRaises(ValueError):
            inventory.extract(alternative.replace(b'Sub-Category',b'Sub-Category estimate'),'2026-02-28')

    def test_reject_wrong_date_missing_header_bad_width_and_inconsistent_totals(self):
        for key,value in [(b'February',b'March'),(b'Processing Inventory',b'Decisions'),
                          (b'<td>10</td>',b''),(b'900',b'901'),(b'400',b'410'),(b'350',b'--')]:
            with self.subTest(key=key), self.assertRaises(ValueError):
                inventory.extract(example().replace(key,value,1),'2026-02-28')

    def test_published_inventory_is_program_specific_and_explicitly_dated(self):
        snapshots=json.loads((inventory.DATA/inventory.OUTPUT).read_text())
        inventory.reviewed(snapshots)
        by_date={row['asOf']:row['counts'] for row in snapshots}
        self.assertEqual(by_date['2025-08-31'],{'work':29900,'study':28200,'supervisa':30600,'visitor-outside-canada':329000})
        self.assertEqual(by_date['2025-11-30'],{'work':27800,'study':26500,'supervisa':33700,'visitor-outside-canada':278100})
        self.assertEqual(snapshots[-1]['counts']['study'],18200)
        self.assertEqual(snapshots[-1]['counts']['visitor-outside-canada'],263000)
        with self.assertRaises(ValueError):
            inventory.reviewed(snapshots+snapshots[:1])
        snapshots[-1]['counts']['work']+=1
        with self.assertRaisesRegex(ValueError,'digest'):
            inventory.reviewed(snapshots)
        snapshots[-1]['counts']['work']-=1
        snapshots[-1]['counts']['supervisa']+=1
        with self.assertRaises(ValueError):
            inventory.reviewed(snapshots)
