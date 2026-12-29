"""Exercise the built starter at a project subpath in Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import csv
import json
import os
import shutil
import tempfile
import threading
from playwright.sync_api import sync_playwright, expect
from selection_browser import verify, verify_opening, choose_country
from compare_extra import check_compare_extra
from archive_browser import check_archive

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check_historical(page, base):
    series=ROOT/'dist/series'
    archive=json.loads((series/'provenance.json').read_text())
    for file in sorted(series.glob('??.json')):
        values=json.loads(file.read_text())['visitor-outside-canada']
        issued={a['issued']['visitor-outside-canada']:i for i,a in enumerate(archive) if a['issued']['visitor-outside-canada']}
        dated=[(date,i) for date,i in issued.items() if (values[i] or '')[:1].isdigit()]
        if not dated or (values[-1] or '')[:1].isdigit():
            continue
        date,ix=max(dated)
        if ix<len(values)-12:
            break
    else:
        raise AssertionError('No long historical gap left in visitor records. Review the fixture.')
    page.goto(base+'?program=visitor-outside-canada&country='+file.stem)
    page.wait_for_selector('#result[aria-busy=false] #before')
    assert 'Historical estimate only' in page.inner_text('#archive-note')
    assert page.locator('#movement').is_hidden()
    assert page.locator('#records tr').count()==12
    assert not page.inner_text('#estimate')[0].isdigit()
    page.click('#before')
    saved=page.locator('#records tr:focus')
    assert saved.locator('td').nth(1).inner_text()==date
    assert saved.locator('td').nth(2).inner_text()==values[ix]
    assert saved.locator('a').get_attribute('href')==archive[ix]['evidence']
    choose_country(page,'IN')
    page.wait_for_selector('#result[aria-busy=false] #movement')
    assert page.locator('#archive-note').is_hidden()
    assert page.locator('#before').get_attribute('href')=='#insights'


def check_filing(page, base):
    page.goto(base+'?program=visitor-outside-canada&country=IN')
    page.wait_for_selector('#filing-jump')
    page.click('#filing-jump')
    assert page.locator('#filing-date').evaluate('el=>el===document.activeElement')
    requests=[]
    def record(request):
        requests.append(request.url)
    page.on('request',record)
    url=page.url
    links=page.locator('a').evaluate_all('links=>links.map(a=>a.href)')
    page.click('#filing-example')
    assert page.input_value('#filing-date') and page.is_visible('#filing-trail')
    assert page.is_hidden('#filing-example')
    page.click('#filing-clear')
    assert page.is_visible('#filing-example')
    page.fill('#filing-date','2026-11-20')
    assert '31 days' in page.inner_text('#filing-output')
    assert 'Copy saved 1 day earlier' in page.inner_text('#filing-output')
    assert 'Edition dated 2 days earlier' in page.inner_text('#filing-output')
    assert url==page.url and links==page.locator('a').evaluate_all('links=>links.map(a=>a.href)')
    assert not any('2026-11-20' in value for value in requests)
    assert not page.evaluate("JSON.stringify([localStorage, sessionStorage]).includes('2026-11-20')")
    source=ROOT/'dist/series/visitor-outside-canada/IN.csv'
    with source.open(newline='',encoding='utf8') as file:
        header,*copies=csv.reader(file)
    first=next(i for i,row in enumerate(copies) if row[3].startswith('2026-11-19'))
    assert page.locator('#trail-list li').count()==len(copies)-first
    assert page.locator('#trail-list strong').all_text_contents()[:4]==['31 days','33 days','34 days','36 days']
    assert '2 days longer' in page.inner_text('#trail-list')
    with page.expect_download() as download:
        page.click('#trail-csv')
    assert download.value.suggested_filename=='ircc-visitor-outside-canada-IN.csv'
    with download.value.path().open(newline='',encoding='utf8') as file:
        assert list(csv.reader(file))==[header,*copies[first:]]
    assert not page.is_visible('#filing-same')
    page.fill('#filing-date','2026-11-26')
    assert '06:45:21 UTC' in page.inner_text('#filing-time')
    assert page.locator('.filing-pair strong').first.inner_text()=='33 days'
    page.check('#filing-before')
    assert page.locator('.filing-pair strong').first.inner_text()=='31 days'
    assert page.locator('#trail-list li').count()==len(copies)-first
    page.fill('#filing-date','2018-09-09')
    assert not page.is_checked('#filing-before')
    assert '878 days between saved copies' in page.inner_text('#trail-list')
    assert 'No edition date' in page.inner_text('#trail-list')
    page.check('#filing-before')
    assert 'No capture before that date' in page.inner_text('#filing-output')
    assert page.is_hidden('#filing-trail') and page.locator('#trail-list li').count()==0
    page.fill('#filing-date','2024-07-13')
    assert 'dated duration is missing' in page.inner_text('#filing-output')
    assert page.locator('#trail-list li').first.inner_text().endswith('No edition date')
    page.fill('#filing-date','2026-11-20')
    assert url==page.url and links==page.locator('a').evaluate_all('links=>links.map(a=>a.href)')
    page.click('#filing-output button')
    assert '2026-11-19' in page.locator('#records tr:focus').inner_text()
    assert page.url==url
    page.locator('#inventory summary').click()
    for expected in ('329,000','278,100','263,000'):
        assert expected in page.inner_text('#inventory-list')
    for width in (320,390,1280):
        page.set_viewport_size({'width':width,'height':820})
        assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth')
    page.select_option('#program','study')
    page.wait_for_function("document.querySelector('#filing-context').textContent.includes('Study permit')")
    assert '18,200' in page.inner_text('#inventory-list')
    assert '2026-11-20' not in page.url and page.input_value('#filing-date')=='2026-11-20'
    page.fill('#filing-date','2016-02-01')
    assert 'No capture on or before' in page.inner_text('#filing-output')
    page.fill('#filing-date','2099-01-01')
    assert 'up to today' in page.inner_text('#filing-output')
    page.click('#filing-clear')
    assert not page.inner_text('#filing-output') and page.input_value('#filing-date')==''
    assert page.is_hidden('#filing-trail') and not page.inner_text('#trail-list')
    assert page.locator('#trail-csv').evaluate('el=>el.onclick===null')
    page.fill('#filing-date','2026-11-20')
    page.reload()
    page.wait_for_selector('#filing-date')
    assert page.input_value('#filing-date')==''
    assert not any('2026-11-20' in value for value in requests)
    page.remove_listener('request',record)
    page.goto(base+'?program=visitor-outside-canada&country=IN#filing')
    page.wait_for_function('Math.abs(document.getElementById("filing").getBoundingClientRect().top)<40')
    assert page.input_value('#filing-date')==''


def check_comparison(page, base):
    link = '#compare?program=visitor-outside-canada&countries=IN,PH&from=2026-11-18&to=2026-12-09'
    page.goto(base + link)
    page.wait_for_selector('#pair-rows article')
    assert page.is_hidden('#timeline')
    assert page.locator('#pair-rows h3').all_text_contents() == ['5 days longer','6 days shorter']
    assert page.locator('#pair-rows .pair-value').all_text_contents() == ['31 days','36 days','23 days','17 days']
    for width in (320, 390, 1280):
        page.set_viewport_size({'width':width,'height':820})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.locator('#pair-rows .pair-value').first.click()
    assert '2026-11-19' in page.inner_text('#pair-record')
    assert page.locator('#pair-record a').first.get_attribute('href').endswith('/visitor-outside-canada/IN.csv')
    assert 'web.archive.org' in page.locator('#pair-record a').last.get_attribute('href')
    page.click('#pair-record button')
    assert page.locator('#pair-rows .pair-value').first.evaluate('e=>document.activeElement===e')
    page.click('#pair-dates summary')
    page.locator('#pair-archive .pair-value').first.click()
    assert '33 days' in page.inner_text('#pair-record')
    assert '2026-11-26' in page.inner_text('#pair-record')
    assert 'canada.ca/' in page.locator('#pair-record a').last.get_attribute('href')
    page.click('#pair-record button')
    page.select_option('#pair-add','US')
    page.select_option('#pair-add','GB')
    page.wait_for_selector('#pair-rows article:nth-child(4)')
    assert page.is_hidden('#pair-add')
    url=page.get_attribute('#pair-share','href')
    assert url==page.url and 'from=2026-11-18&to=2026-12-09' in url
    page.reload()
    page.wait_for_selector('#pair-rows article:nth-child(4)')
    assert page.locator('#pair-rows select').evaluate_all('els=>els.map(e=>e.value)')==['IN','PH','US','GB']
    page.click('button[aria-label="Remove United Kingdom"]')
    page.wait_for_selector('#pair-add')
    page.locator('#pair-rows select').last.select_option('KM')
    page.wait_for_selector('#pair-gap')
    assert page.locator('#pair-rows h3').last.inner_text()=='No comparison'
    page.set_viewport_size({'width':320,'height':820})
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.click('#pair-quarter')
    assert page.input_value('#pair-from')=='2026-09-09'
    page.click('#pair-previous')
    assert page.input_value('#pair-from')=='2026-12-02'
    assert page.is_hidden('#pair-dates')
    page.select_option('#pair-program','study')
    page.select_option('#pair-from','2026-11-18')
    page.wait_for_selector('#pair-rows article')
    assert page.locator('#pair-rows h3').first.inner_text()=='1 week shorter'
    page.click('#countries-link')
    page.wait_for_selector('#plot svg')
    page.click('#first')
    expected=page.input_value('#edition')
    page.click('#extend-comparison')
    page.wait_for_selector('#pair-rows article')
    assert page.input_value('#pair-from')==expected
    assert 'baseline='+expected in page.locator('#pair-rows article a').first.get_attribute('href')
    assert page.locator('#pair-rows select').first.input_value()==page.input_value('#country')
    page.goto(base+link.replace('IN,PH','GB,GB').replace('2026-11-18','2036-11-18'))
    page.wait_for_selector('#pair-rows article')
    assert 'unavailable' in page.inner_text('#pair-notice')
    page.route('**/series/PH.json',lambda route:route.abort())
    page.goto(base+'?country=IN'+link)
    page.wait_for_selector('#pair-retry')
    assert not page.is_visible('#pair-results')
    page.unroute('**/series/PH.json')
    page.click('#pair-retry')
    page.wait_for_selector('#pair-rows article')
    assert page.locator('#pair-rows h3').first.inner_text()=='5 days longer'


def check_between(page, base):
    page.set_viewport_size({'width':320,'height':844})
    page.goto(base)
    bars=page.locator('#between-bars b')
    expect(bars).to_have_text(['99 days','117 days','99 days'])
    assert page.locator('#between-bars').bounding_box()['y']<620
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.locator('#between-next').press("Enter")
    expect(bars).to_have_text(['64 days','109 days','64 days'])
    assert page.input_value('#country')=='PH'
    assert page.input_value('#program')=='supervisa'
    expected=base+'?program=supervisa&country=PH&start=2026-09-09&end=2026-12-02#between'
    assert page.url==expected
    page.locator('#between-bars button').nth(1).click()
    row=page.locator('#records tr:focus')
    assert row.locator('td').nth(1).inner_text()=='2026-11-04'
    assert 'web.archive.org' in row.locator('a').get_attribute('href')
    page.locator('#between summary').click()
    page.select_option('#between-start','2026-11-04')
    page.select_option('#between-end','2026-12-09')
    shared=page.get_attribute('#between-share','href')
    assert shared.endswith('&start=2026-11-04&end=2026-12-09#between')
    page.goto(shared)
    page.reload()
    expect(bars.first).to_have_text('109 days')
    expect(bars.last).to_have_text('54 days')
    page.goto(base+'?program=work&country=US&start=2038-12-01&end=2038-12-09#between')
    page.wait_for_selector('#between-warning')
    page.goto(base+'records/ph/#supervisa')
    page.locator('#supervisa .profile-bars a').click()
    page.wait_for_selector('#between')
    assert page.input_value('#country')=='PH'
    assert page.input_value('#program')=='supervisa'
    assert page.is_hidden('#between-warning')


def main():
    screenshots = ROOT / "browser-checks"
    screenshots.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as temporary:
        shutil.copytree(ROOT / "dist", Path(temporary) / "example-tool")
        server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=temporary))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(executable_path=os.environ.get("CHROME_BIN"))
                page = browser.new_page(viewport={"width": 1280, "height": 1000})
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                page.goto(f"http://127.0.0.1:{server.server_port}/example-tool/")
                assert page.get_by_role("link", name="Find Express Entry cut-off scores and invitation counts").get_attribute("href") == "https://coolcode.ca/drawledger/rounds/"
                page.locator("#records tr:nth-child(10)").wait_for()
                page.locator('#edition').wait_for()
                assert page.is_visible('#movement') and page.is_visible('#before')
                assert page.get_attribute('#windows [data-span="90"]','aria-pressed') == 'true'
                recent=page.locator('#plot circle').count()
                page.click('#windows [data-span="365"]')
                year=page.locator('#plot circle').count()
                assert recent < year
                page.click('#windows [data-span="90"]')
                assert page.locator('#plot circle').count()==recent
                # Different Linux font defaults can force an extra row in the
                # navigation, estimate or plot controls. Exercise both layouts.
                for font in ('', '"DejaVu Sans", sans-serif'):
                    page.evaluate('font=>document.body.style.fontFamily=font', font)
                    for width in (320,369,390,1280):
                        page.set_viewport_size({'width':width,'height':844})
                        page.wait_for_selector('#plot svg')
                        page.evaluate('window.scrollTo(0,0)')
                        y=page.locator('#plot').bounding_box()['y']
                        assert y < 520, (font or 'system', width, y)
                        assert y < page.locator('#insights').bounding_box()['y']
                        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
                page.evaluate("document.body.style.removeProperty('font-family')")
                page.set_viewport_size({'width':1280,'height':1000})
                page.click('#first')
                assert page.get_attribute('#windows [data-span="0"]','aria-pressed') == 'true'
                assert page.locator('#plot circle').count()>year
                baseline=page.input_value('#edition')
                page.click('#before')
                assert page.url.endswith('#insights') and page.input_value('#edition')==baseline
                chart=page.locator('#plot svg')
                chart.scroll_into_view_if_needed()
                box=chart.bounding_box()
                first_date=page.locator('#plot circle').evaluate_all('nodes=>nodes.map(n=>n.dataset.date).sort()[0]')
                point=page.locator('#plot circle[data-date="'+first_date+'"]').bounding_box()
                page.mouse.move(point['x']+point['width']/2,box['y']+40)
                assert first_date in page.inner_text('.plot-tip')
                assert first_date in page.inner_text('.plot-readout')
                page.mouse.click(point['x']+point['width']/2,box['y']+40)
                page.mouse.move(1,1)
                assert page.locator('.plot-tip').is_hidden()
                assert first_date in page.inner_text('.plot-readout')
                earlier=page.get_by_role('button',name='Earlier saved copy')
                later=page.get_by_role('button',name='Later saved copy')
                assert earlier.is_disabled()==(page.input_value('#inspect-date')=='0')
                assert later.is_enabled()
                later.click()
                assert first_date not in page.inner_text('.plot-readout')
                assert page.locator('.copy-announcement[role=status]').inner_text()
                earlier.click()
                assert first_date in page.inner_text('.plot-readout')
                assert page.input_value('#edition')==baseline
                # Check actual thumb geometry through gaps, including after a resize.
                slider=page.locator('#inspect-date')
                def aligned():
                    return page.evaluate("""() => {
                      const s=document.querySelector('#inspect-date'), b=s.getBoundingClientRect();
                      const thumb=parseFloat(getComputedStyle(s).getPropertyValue('--thumb'));
                      const cx=b.left+thumb/2+(b.width-thumb)*s.valueAsNumber/Number(s.max);
                      const x=document.querySelector('[data-cursor]').getBoundingClientRect().left;
                      return Math.abs(cx-x)<1.1;
                    }""")
                assert aligned()
                slider.press('ArrowRight')
                pinned=page.inner_text('.plot-readout')
                assert first_date not in pinned and aligned()
                for w in (390,1280):
                    page.set_viewport_size({'width':w,'height':900})
                    page.wait_for_function("document.querySelector('#plot svg').viewBox.baseVal.width===document.querySelector('#plot').clientWidth")
                    assert page.inner_text('.plot-readout')==pinned and aligned()
                box=slider.bounding_box()
                for f in (.22,.5,.8):
                    page.mouse.click(box['x']+box['width']*f,box['y']+box['height']/2)
                    assert aligned()
                slider.press('End')
                assert later.is_disabled() and earlier.is_enabled()
                assert aligned()
                assert page.locator('.plot-readout a').get_attribute('href')==page.locator('#records tr a').first.get_attribute('href')
                assert page.input_value('#edition')==baseline
                assert page.input_value('#edition') in page.inner_text('#plot')
                assert page.locator('#range a').count()==2
                first=page.input_value('#edition')
                page.click('#show-record')
                assert first in page.inner_text('#selected-observation')
                assert page.locator('#selected-observation').evaluate('e=>document.activeElement===e')
                page.goto(page.locator('#compare-link').get_attribute('href'))
                page.locator('#edition').wait_for()
                assert page.input_value('#edition')==first
                page.goto(f"http://127.0.0.1:{server.server_port}/example-tool/")
                page.locator('#edition').wait_for()
                page.click('#previous')
                assert page.input_value('#edition') in page.inner_text('#change')
                assert page.locator('#plot circle[r="6"]').count()==1
                guide=browser.new_page(viewport={'width':320,'height':840})
                guide.goto(page.locator('a[href*="reading-the-estimates"]').first.evaluate('a=>a.href'))
                guide.locator('#slow').press('End')
                assert '42.5 days' in guide.inner_text('#mean')
                assert '40 days' in guide.inner_text('#threshold')
                assert guide.locator('#bars li').count()==10
                assert guide.locator('.profile-summary a').count()>=3
                assert guide.evaluate('document.documentElement.scrollWidth<=innerWidth')
                guide.close()
                field = page.get_by_role('combobox', name='Applying from')
                previous = field.input_value()
                previous_url = page.url
                field.fill('not a country')
                assert 'No matches' in page.inner_text('#country-search-status')
                field.press('Escape')
                assert field.input_value() == previous and page.url == previous_url
                field.fill('congo')
                assert page.locator('[role=option]').count()==2
                field.press('ArrowDown')
                field.press('ArrowDown')
                assert field.get_attribute('aria-activedescendant').endswith('-1')
                field.press('Enter')
                assert page.input_value('#country') == 'CG'
                choose_country(page, 'U.S.A.')
                page.locator("#program").select_option("work")
                assert page.locator('#standard-link').get_attribute('href')=='https://coolcode.ca/servicepromise/#service=cic.SRV03051&standard=STAN00005611'
                page.wait_for_function("document.getElementById('csv').href.includes('/series/work/US.csv')")
                assert "United States" in page.locator("#context").inner_text()
                page.locator("#more").click()
                assert page.locator("#records tr").count() > 12
                page.get_by_role("link",name="Canada Study Permit Processing Time from the Philippines").click()
                assert page.locator("#program").input_value() == "study"
                assert page.locator("#country").input_value() == "PH"
                assert page.locator('#standard-link').get_attribute('href')=='https://coolcode.ca/servicepromise/#service=cic.1428&standard=1714'
                for level in ('Undergraduate','Graduate'):
                    target=page.get_by_role('link',name=level+' tuition →',exact=True).get_attribute('href')
                    assert target=='https://coolcode.ca/tuitiontrail/records/international/?place=Canada&level='+level
                page.screenshot(path=str(screenshots / "desktop.png"), full_page=True)
                page.set_viewport_size({"width": 390, "height": 844})
                assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
                page.screenshot(path=str(screenshots / "mobile.png"), full_page=True)
                verify(page, f"http://127.0.0.1:{server.server_port}/example-tool/")
                assert page.locator('#country-profile').get_attribute('href').endswith('/records/in/')
                page.locator('#country-profile').click()
                assert 'India' in page.locator('h1').inner_text()
                assert page.locator('.profile-summary li').count() == 4
                assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
                page.locator('#study').get_by_role('link',name='Explore the full study permit timeline').click()
                assert page.locator('#program').input_value() == 'study' and page.locator('#country').input_value() == 'IN'
                page.click('#fees')
                page.wait_for_selector('#receipt')
                assert page.input_value('#origin') == 'IN'
                assert '$690 employer total' in page.inner_text('#receipt')
                page.uncheck('#applications')
                assert '$1,550 for all applicants' in page.inner_text('#receipt')
                page.fill('#people','0')
                assert page.is_hidden('#receipt')
                page.click('[data-size="10"]')
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
                page.click('button[type=submit]')
                page.wait_for_selector('#records tr')
                assert page.input_value('#program') == 'work' and page.input_value('#country') == 'IN'
                mobile = browser.new_page(viewport={'width':320,'height':700},has_touch=True,is_mobile=True)
                mobile.goto(f'http://127.0.0.1:{server.server_port}/example-tool/employer-fees/#IN')
                origin=mobile.locator('#origin-search')
                assert origin.input_value()=='India'
                origin.tap()
                origin.fill('cote')
                mobile.get_by_role('option',name='Côte d’Ivoire CI').tap()
                assert mobile.input_value('#origin')=='CI'
                assert mobile.evaluate('document.documentElement.scrollWidth <= innerWidth')
                mobile.locator('#history-form button[type=submit]').tap()
                mobile.locator('#country-search').wait_for()
                assert mobile.input_value('#country')=='CI' and mobile.input_value('#program')=='work'
                mobile.close()
                delayed = browser.new_page(viewport={"width":320,"height":800})
                verify_opening(delayed, f"http://127.0.0.1:{server.server_port}/example-tool/")
                delayed.close()
                static = browser.new_page(java_script_enabled=False, viewport={'width': 320, 'height': 640})
                static.goto(f"http://127.0.0.1:{server.server_port}/example-tool/records/")
                static.get_by_role('link', name='India', exact=True).click()
                assert static.locator('.profile-estimate').count() == 4
                assert static.evaluate("document.documentElement.scrollWidth <= innerWidth")
                static.goto(f"http://127.0.0.1:{server.server_port}/example-tool/?program=work&country=IN")
                assert 'Static example' in static.inner_text('#main')
                assert static.locator('#search').is_hidden()
                assert static.locator('#estimate').is_visible()
                static.get_by_role('link',name='Find your country and application type in the directory').click()
                assert static.locator('.country-list').first.is_visible()
                static.goto(f"http://127.0.0.1:{server.server_port}/example-tool/work-permit-united-states/")
                assert 'United States' in static.inner_text('#context')
                assert static.locator('#records tr').count()>0
                static.close()
                page.goto(f"http://127.0.0.1:{server.server_port}/example-tool/work-permit-united-states/")
                page.click('#volume-link')
                page.wait_for_selector('#volume-bars svg')
                assert page.locator('#search').is_hidden()
                assert 'United States' in page.inner_text('#study-country')
                assert 'country=US' in page.locator('#study-country').get_attribute('href')
                page.select_option('#volume-first','2025')
                page.select_option('#volume-second','2023')
                assert page.locator('#volume-bars svg').count()==24
                page.select_option('#detail-month','3')
                assert page.get_attribute('#detail-link','href')=='/datadrawer/?drawer=castudypermits&id=processed&from=2023-03&to=2025-03#explore'
                shared=page.locator('#volume-share').get_attribute('href')
                assert 'a=2025&b=2023&month=3' in shared and 'month=3' in page.url
                linked=browser.new_page()
                linked.goto(shared)
                linked.wait_for_selector('#volume-bars svg')
                assert linked.input_value('#detail-month')=='3'
                assert linked.get_attribute('#detail-link','href')==page.get_attribute('#detail-link','href')
                linked.goto(shared.replace('month=3','month=17'))
                linked.wait_for_function("document.querySelector('#volume-status').innerText.includes('linked month is unavailable')")
                linked.close()
                for width in (320,390,1280):
                    page.set_viewport_size({'width':width,'height':844})
                    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
                    assert page.evaluate("Array.from(document.querySelectorAll('#volume-bars td')).every(cell=>cell.scrollWidth<=cell.clientWidth+1)")
                page.click('#volume-link')
                page.wait_for_selector('#plot svg')
                assert page.input_value('#country')=='US'
                assert page.input_value('#program')=='work'
                page.goto(f"http://127.0.0.1:{server.server_port}/example-tool/#permit-volume?a=2024&b=2025")
                page.wait_for_selector('#volume-bars svg')
                assert page.input_value('#volume-first')=='2024'
                assert page.input_value('#volume-second')=='2025'
                check_historical(page, f'http://127.0.0.1:{server.server_port}/example-tool/')
                check_filing(page, f"http://127.0.0.1:{server.server_port}/example-tool/")
                check_comparison(page, f"http://127.0.0.1:{server.server_port}/example-tool/")
                check_compare_extra(page, f"http://127.0.0.1:{server.server_port}/example-tool/")
                check_archive(page, f"http://127.0.0.1:{server.server_port}/example-tool/")
                check_between(page, f"http://127.0.0.1:{server.server_port}/example-tool/")
                assert not errors, errors
                browser.close()
            print("Browser checks passed for root, preset and mobile layout")
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
