"""Check the same scale, picker draft and exact-date comparison shortcuts."""
from playwright.sync_api import expect


def check_compare_extra(page, base):
    link = '#compare?program=visitor-outside-canada&countries=IN,PH&from=2026-11-18&to=2026-12-09'
    page.goto(base + link)
    expect(page.locator('.pair-spread strong')).to_have_text('8 days → 19 days')
    for width in (1280, 390, 320):
        page.set_viewport_size({'width': width, 'height': 830})
        widths = page.locator('.pair-track span').evaluate_all(
            'bars => bars.map(el => el.getBoundingClientRect().width)')
        assert len(widths) == 4
        for pixels, days in zip(widths, (31, 36, 23, 17)):
            assert abs(pixels - widths[1] * days / 36) < 1
    page.click('#pair-edit')
    page.locator('.pair-selected button').first.click()
    expect(page.locator('.pair-edit-actions button').last).to_be_disabled()
    page.keyboard.press('Escape')
    expect(page.locator('#pair-rows article')).to_have_count(2)
    page.click('#pair-edit')
    page.fill('#pair-search', 'UK')
    page.press('#pair-search', 'Enter')
    page.fill('#pair-search', 'UAE')
    page.press('#pair-search', 'ArrowDown')
    page.keyboard.press('Enter')
    expect(page.locator('.pair-selected button')).to_have_count(4)
    page.locator('.pair-edit-actions button').last.click()
    expect(page.locator('#pair-rows article')).to_have_count(4)
    assert 'countries=IN%2CPH%2CGB%2CAE' in page.url
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.locator('#pair-rows select').last.select_option('KM')
    expect(page.locator('#pair-gap')).to_be_visible()
    expect(page.locator('.pair-spread')).to_be_hidden()
    page.select_option('#pair-to', '2026-12-02')
    page.click('#pair-latest')
    expect(page.locator('#pair-latest')).to_be_hidden()
    assert page.locator('#pair-to').evaluate('el => el.selectedIndex === 0')
    expect(page.locator('#pair-rows article')).to_have_count(4)
