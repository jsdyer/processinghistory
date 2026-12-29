import json
from hashlib import sha256
from base64 import b64encode
from pathlib import Path
import shutil
import sys
import tempfile
import unittest
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from build import ROOT, build, metadata


class BuildTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        shutil.copytree(ROOT / "web", self.root / "web")
        shutil.copyfile(ROOT / "tool.json", self.root / "tool.json")
        shutil.copyfile(ROOT / "README.md", self.root / "README.md")

    def edit(self, **changes):
        tool = json.loads((self.root / "tool.json").read_text())
        tool.update(changes)
        (self.root / "tool.json").write_text(json.dumps(tool))

    def test_reject_unsaved_comparison_dates(self):
        (self.root / "web/between.json").write_text('[["study","CN","2038-09-01","2038-12-09"]]')
        with self.assertRaisesRegex(ValueError, "saved IRCC edition dates"):
            build(self.root)

    def test_build_is_scoped_to_web_and_escapes_metadata(self):
        windows=self.root / "web/between.json"
        windows.write_text(json.dumps([*json.loads(windows.read_text()), ["study","CN","2026-10-01","2026-12-09"]]))
        (self.root / "private.txt").write_text("must not publish")
        self.edit(title='<img src=x onerror="bad()">')
        build(self.root)
        page = (self.root / "dist/index.html").read_text()
        self.assertIn('&quot;study&quot;,&quot;CN&quot;,&quot;2026-10-01&quot;,&quot;2026-12-09&quot;', page)
        self.assertIn('&lt;img', page)
        self.assertNotIn('<img', page)
        self.assertNotIn('{{', page)
        self.assertIn('reading-the-estimates/', page)
        self.assertIn('reading-the-estimates/', (self.root / 'dist/sitemap.xml').read_text())
        guide=(self.root / 'dist/reading-the-estimates/index.html').read_text()
        for document in (page,guide):
            self.assertIn('href="https://coolcode.ca/field-notes/ircc-processing-times-by-country/"',document)
        self.assertIn('100 applications',guide)
        self.assertIn('../illustration.mjs',guide)
        self.assertIn('Côte d’Ivoire', page)
        self.assertIn('China (People’s Republic of)', page)
        self.assertNotIn('&amp;rsquo;', page)
        self.assertIn('href="./style.css?v=6"', page)
        self.assertFalse((self.root / "dist/private.txt").exists())
        self.assertTrue((self.root / "dist/.nojekyll").exists())
        site=self.root/"dist"
        index=json.loads((site/'data/index.json').read_text())
        stats=index['programStats']
        self.assertEqual(set(stats),set(index['programs']))
        self.assertEqual(index['seriesCount'],sum(p['rows'] for p in stats.values()))
        for group in stats.values():
            self.assertEqual(group['rows'],group['numbered']+group['unavailable'])
        for path in (site/'series').glob('*.json'):
            digest=b64encode(sha256(path.read_bytes()).digest()).decode()
            self.assertIn(f'{path.name}&quot;:&quot;sha256-{digest}',page)

    def test_reporting_is_scoped_to_initialized_coolcode_tools(self):
        for owner, slug, enabled in [
            ("jsdyer", "coolcode-tool-template", False),
            ("another-owner", "my-tool", False),
            ("jsdyer", "my-tool", True),
        ]:
            with self.subTest(owner=owner, slug=slug):
                self.edit(id=slug, url=f"/{slug}/", source=f"https://github.com/{owner}/{slug}")
                build(self.root)
                page = (self.root / "dist/index.html").read_text()
                self.assertEqual('/assets/tool-metrics.js' in page, enabled)
                self.assertEqual(f'https://coolcode.ca/report/?tool={slug}' in page, enabled)
                self.assertNotIn("{{", page)

    def test_add_employer_preset_and_publish_guide(self):
        (self.root/'web/fee-examples.json').write_text('[9,17]')
        build(self.root)
        site = self.root/'dist'
        guide = (site/'employer-fees/index.html').read_text()
        self.assertIn('data-size="17"',guide)
        self.assertIn('value="9"',guide)
        self.assertIn('$690',guide)
        self.assertIn('employer-fees/',(site/'sitemap.xml').read_text())
        self.assertIn('../../employer-fees/#IN',(site/'records/in/index.html').read_text())

    def test_url_matches_tool_id(self):
        self.edit(url="/different/")
        with self.assertRaises(ValueError): metadata(self.root)

    def test_requires_a_source_sentence_and_a_guide_note(self):
        (self.root / "README.md").write_text("# A tool")
        with self.assertRaisesRegex(ValueError, "README note"):
            metadata(self.root)
        self.edit(data_info={"mode": "local", "detail": ""})
        with self.assertRaisesRegex(ValueError, "homepage card"):
            metadata(self.root)

    def test_browser_access_is_explicit(self):
        self.edit(access="install")
        with self.assertRaisesRegex(ValueError, "immediately usable"):
            metadata(self.root)

    def test_failed_build_keeps_existing_output(self):
        build(self.root)
        existing = (self.root / "dist/index.html").read_bytes()
        self.edit(source="javascript:bad()")
        with self.assertRaises(ValueError): build(self.root)
        self.assertEqual((self.root / "dist/index.html").read_bytes(), existing)


if __name__ == "__main__": unittest.main()
