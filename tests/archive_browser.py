"""Exercise the chart, export, archive filters and application shortcuts together."""
from playwright.sync_api import expect


def check_archive(page, base):
    page.set_viewport_size({'width': 390, 'height': 844})
    page.goto(base + '?program=visitor-outside-canada&country=IN&baseline=2026-11-04')
    page.wait_for_selector('#plot svg')
    expect(page.locator('#other-programs button')).to_have_count(3)
    assert page.get_attribute('#full-profile', 'href').endswith('/records/in/')
    page.click('#windows [data-span="0"]')
    slider = page.locator('#inspect-date')
    slider.press('Home')
    slider.evaluate("""s => {
      const start = s.getAttribute('aria-valuetext').match(/Saved ([0-9-]+)/)[1];
      s.value = (Date.parse('2026-12-03')-Date.parse(start))/86400000;
      s.dispatchEvent(new Event('input'));
    }""")
    expect(page.locator('.plot-readout')).to_contain_text('34 days')
    page.click('.use-edition')
    expect(page.locator('#edition')).to_have_value('2026-12-02')
    expect(page.locator('#before')).to_contain_text('34 days')
    page.select_option('#table-year', '2025')
    page.check('#collapse-editions')
    assert all(date.startswith('2025-') for date in page.locator('#records td:first-child').all_text_contents())
    expect(page.locator('#records tr').first).to_be_visible()
    page.click('#show-record')
    expect(page.locator('#table-year')).to_have_value('')
    expect(page.locator('#collapse-editions')).not_to_be_checked()
    expect(page.locator('#selected-observation')).to_contain_text('2026-12-03')
    page.fill('#filing-date', '2026-11-20')
    page.evaluate("""() => {
      Object.defineProperty(navigator, 'clipboard', {configurable:true,
        value:{writeText:text=>{window.copied=text}}});
      window.print=()=>{};
    }""")
    page.click('#copy-report')
    link = page.evaluate('window.copied')
    assert 'baseline=2026-12-02' in link and '2026-11-20' not in link
    page.evaluate("() => {navigator.clipboard.writeText = () => {throw Error('denied')}}")
    page.click('#copy-report')
    expect(page.locator('#report-feedback input')).to_have_value(link)
    page.click('#print-report')
    page.emulate_media(media='print')
    expect(page.locator('#filing')).to_be_hidden()
    expect(page.locator('#print-address')).to_have_text(link)
    expect(page.locator('#print-address')).to_be_visible()
    expect(page.locator('#estimate')).to_be_visible()
    assert '2026-11-20' not in page.inner_text('body')
    page.evaluate("dispatchEvent(new Event('afterprint'))")
    page.emulate_media(media='screen')
    page.click('#other-programs button[data-application="study"]')
    expect(page.locator('#program')).to_have_value('study')
    expect(page.locator('#program-compact')).to_have_text('Study permit')
    expect(page.locator('#country')).to_have_value('IN')
    expect(page.locator('#filing-date')).to_have_value('2026-11-20')
    expect(page.locator('#other-programs button[data-application="visitor-outside-canada"]')).to_be_visible()
    expect(page.locator('#report-feedback')).to_be_empty()
    page.click('#other-programs button[data-application="visitor-outside-canada"]')
    page.wait_for_url('**/visitor-visa-india/')
    assert page.locator('.directory-link').evaluate('el => el.href') == base+'records/'
    page.reload()
    page.click('#other-programs button[data-application="study"]')
    expect(page.locator('#program-compact')).to_have_text('Study permit')
    assert page.locator('.directory-link').evaluate('el => el.href') == base+'records/'
