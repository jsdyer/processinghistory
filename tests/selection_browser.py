"""Check a published or locally built IRCC page against its own country-specific CSV and RSS."""
import csv
import io
import os
from urllib.parse import parse_qs, urlsplit
from xml.etree import ElementTree as ET

from playwright.sync_api import sync_playwright


def choose_country(page, query):
    field = page.get_by_role('combobox', name='Applying from')
    field.fill(query)
    field.press('Enter')


def check_selection(page, base, program, country, check_exports=False):
    name = page.locator('#country option:checked').inner_text()
    page.wait_for_function(
        """([program,country]) => document.querySelector('#result').getAttribute('aria-busy') === 'false' &&
        document.querySelector('#retry').hidden && document.querySelector('#csv').href.endsWith('/'+program+'/'+country+'.csv')""",
        arg=[program, country])
    assert page.input_value('#country-search') == name
    assert page.locator('.caution a').evaluate('a=>a.href')==base+'reading-the-estimates/'
    # The established U.S. landing title uses the short form of IRCC's country name.
    heading_name = 'United States' if country == 'US' else name
    assert heading_name in page.locator('h1').inner_text()
    assert page.locator('h1').inner_text() in page.title()
    assert name in page.locator('#lead').inner_text()
    assert name in page.locator('#context').inner_text()
    assert name in page.locator('#history-title').inner_text()
    assert name in page.locator('meta[name="description"]').get_attribute('content')
    assert page.locator('meta[property="og:title"]').get_attribute('content') == page.title()
    assert page.locator('#records tr').count() == 12
    if check_exports:
        expected_path = f'{base}series/{program}/{country}'
        for selector, suffix in [('csv','.csv'),('rss','.rss')]:
            assert page.locator('#' + selector).get_attribute('href') == expected_path + suffix
        file = page.request.get(expected_path + '.csv')
        assert file.ok
        exported = list(csv.DictReader(io.StringIO(file.text())))
        assert all(r['application'] == program and r['country_code'] == country for r in exported)
        for ix, expected in enumerate(reversed(exported[-3:])):
            cols = page.locator('#records tr').nth(ix).locator('td')
            assert cols.nth(0).inner_text() == expected['observed_at_utc'][:10]
            assert cols.nth(2).inner_text() == expected['published_value']
            assert cols.nth(3).locator('a').get_attribute('href') == expected['evidence_url']
        assert page.locator('#estimate').inner_text() == exported[-1]['published_value']
        if page.is_visible('#windows'):
            page.click('#windows [data-span="0"]')
        assert page.locator('svg circle').count() == sum(
            len(r['published_value'].split()) == 2 and r['published_value'].split()[0].isdigit()
            and r['published_value'].split()[1] in {'day','days','week','weeks'} for r in exported)
        feed = page.request.get(expected_path + '.rss')
        assert feed.ok
        channel = ET.fromstring(feed.body()).find('channel')
        assert name in channel.findtext('title')
        assert parse_qs(urlsplit(channel.findtext('link')).query) == {'program':[program], 'country':[country]}


def verify(page, base):
    visitor = 'visitor-outside-canada'
    india = base + 'visitor-visa-india/'
    page.goto(india)
    check_selection(page, base, visitor, 'IN', True)
    assert page.locator('link[rel="canonical"]').get_attribute('href') == 'https://coolcode.ca/processinghistory/visitor-visa-india/'
    assert page.url == india
    choose_country(page, 'BR')
    check_selection(page, base, visitor, 'BR', True)
    brazil = page.locator('#share').get_attribute('href')
    assert brazil == page.url and 'India' not in page.title()
    assert parse_qs(urlsplit(brazil).query) == {'program':[visitor], 'country':['BR']}
    assert page.locator('link[rel="canonical"]').get_attribute('href') == 'https://coolcode.ca/processinghistory/'
    page.locator('#program').select_option('supervisa')
    check_selection(page, base, 'supervisa', 'BR', True)
    page.go_back()
    check_selection(page, base, visitor, 'BR')
    page.go_back()
    check_selection(page, base, visitor, 'IN')
    page.go_forward()
    check_selection(page, base, visitor, 'BR')
    page.reload()
    check_selection(page, base, visitor, 'BR', True)
    page.locator('#program').select_option('study')
    choose_country(page, 'PH')
    check_selection(page, base, 'study', 'PH', True)
    assert page.url == base + 'study-permit-philippines/'
    assert page.locator('link[rel="canonical"]').get_attribute('href').endswith('/study-permit-philippines/')
    choose_country(page, 'US')
    page.locator('#program').select_option('work')
    check_selection(page, base, 'work', 'US', True)
    assert page.url == base + 'work-permit-united-states/'
    assert page.get_by_role('link', name='Canada Visitor Visa Processing Time from India').get_attribute('href') == india
    page.goto(india + '?country=AU')
    check_selection(page, base, visitor, 'AU')
    # A temporarily unavailable country file must never leave another country's data on screen.
    page.route('**/series/JP.json', lambda route: route.fulfill(status=503,body='Unavailable'))
    choose_country(page, 'JP')
    page.get_by_role('button',name='Retry this selection').wait_for()
    assert page.locator('#estimate').inner_text() == 'History unavailable'
    assert page.locator('#records tr, #plot circle').count() == 0
    assert page.locator('#insights').is_hidden()
    assert 'Japan' in page.locator('h1').inner_text()
    page.unroute('**/series/JP.json')
    page.get_by_role('button',name='Retry this selection').click()
    check_selection(page, base, visitor, 'JP', True)
    # A valid response for the wrong country has identical keys and length.
    # Its content digest must fail before any value can be displayed as Japan's.
    alternate=page.request.get(base+'series/US.json')
    page.route('**/series/JP.json',lambda route:route.fulfill(response=alternate))
    page.goto(base+'?country=JP&program=work')
    page.wait_for_selector('#retry')
    assert page.inner_text('#estimate')=='History unavailable'
    assert page.locator('#records tr, #plot circle').count()==0 and page.is_hidden('#movement')
    page.unroute('**/series/JP.json')
    page.click('#retry')
    check_selection(page,base,'work','JP')
    page.goto(base+'?country=ZZ&program=unknown')
    page.wait_for_selector('#selection-warning')
    page.goto(base)
    page.locator('#records tr:nth-child(10)').wait_for()
    assert page.locator('h1').inner_text() == 'IRCC Processing Time History'
    print('Verified country/program switching, table and chart against CSV, RSS, preset links, browser history, reload and recovery.')


if __name__ == '__main__':
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
        verify(browser.new_page(), 'https://coolcode.ca/processinghistory/')
        browser.close()


def verify_opening(page, base):
    """Pause the module and the data separately so neither race can hide a stale result."""
    module, data = [], []
    def release(pending):
        for _ in range(500):
            if pending:
                pending.pop().continue_()
                return
            page.wait_for_timeout(20)
        raise AssertionError('Expected a paused timeline request')
    module_pattern = '**/app.mjs*'
    series_pattern = '**/series/IN.json'
    page.route(module_pattern, lambda route: module.append(route))
    page.route(series_pattern, lambda route: data.append(route))
    page.goto(base+'?program=work&country=IN', wait_until='commit')
    page.locator('#opening-status').wait_for()
    page.wait_for_function("document.readyState !== 'loading'")
    assert 'Loading' in page.inner_text('#opening-status')
    assert page.locator('#opening a').is_visible()
    for selector in ['#heading','#estimate','#search','#csv','#records']:
        assert page.locator(selector).is_hidden(),selector
    release(module)
    page.locator('#result[aria-busy=true]').wait_for()
    assert page.locator('#opening').is_hidden()
    assert page.locator('#program').input_value()=='work'
    assert page.locator('#estimate').inner_text()=='Loading…'
    assert page.locator('#records tr').count()==0
    assert page.locator('#csv').get_attribute('href').endswith('/work/IN.csv')
    release(data)
    check_selection(page,base,'work','IN')
    page.unroute(module_pattern)
    page.unroute(series_pattern)
    page.route(module_pattern,lambda route:route.abort())
    page.goto(base+'visitor-visa-india/?program=work&country=IN')
    assert page.locator('#opening a').is_visible()
    assert page.locator('#estimate').is_hidden()
    assert 'not loaded' in page.inner_text('#opening-status')
    page.locator('#opening a').click()
    assert page.locator('.country-list').first.is_visible()
    page.unroute(module_pattern)
