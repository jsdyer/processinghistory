"""Dated examples for one employer. The daily check flags changes for human review."""
from datetime import date, datetime, timezone
from html import escape, unescape
from http.client import HTTPException
import json
from pathlib import Path
import re
from urllib.request import Request, urlopen

PATH = 'employer-fees/'
TITLE = 'What does a Canadian employer pay to hire temporary foreign workers?'
DESCRIPTION = ('Compare the $1,000 LMIA fee, the $230 employer compliance fee and two separate group caps for performing artists. See who pays and what happens after a refusal.')
CHECKED = '2026-12-06'
SOURCES = {
    'IRCC fee list': ('https://ircc.canada.ca/english/information/fees/fees.asp', [
        'employer compliance fee 230.00', 'group of entertainers (3 or more) 690.00',
        'per person 155.00', 'applying at the same time and place 465.00']),
    'ESDC low-wage stream': ('https://www.canada.ca/en/employment-social-development/services/foreign-workers/median-wage/low/requirements.html', [
        '$1,000 for each position requested', 'if your lmia is negative', 'recovered from temporary foreign workers']),
    'ESDC Agricultural Stream': ('https://www.canada.ca/en/employment-social-development/services/foreign-workers/agricultural/agricultural/requirements.html', [
        'doesn’t apply to occupations related to primary agriculture'])
}


def fetch(url):
    with urlopen(Request(url,headers={'User-Agent':'CoolCode Processing History (+https://coolcode.ca/processinghistory/)'}),timeout=25) as r:
        return r.read(3_000_000).decode('utf-8')


def check(download=fetch):
    result = {}
    for name,(url,markers) in SOURCES.items():
        try:
            text = ' '.join(unescape(re.sub('<[^>]+>', ' ', download(url))).lower().split())
            state = 'matched' if all(m in text for m in markers) else 'review'
        except (OSError, HTTPException, ValueError):
            state = 'unavailable'
        if state != 'matched':
            print(f'::warning::Check employer fee examples against {url}')
        result[name] = state
    return {'day':datetime.now(timezone.utc).date().isoformat(),'sources':result}


def body(stage, countries):
    receipt = stage/'data/employer-fee-check.json'
    record = json.loads(receipt.read_text()) if receipt.exists() else None
    message = 'No automated comparison is available.'
    if record:
        day = date.fromisoformat(record['day'])
        issues = [name for name in SOURCES if record['sources'].get(name)!='matched']
        message = (f'Selected amounts and phrases matched on {day}. This check cannot verify every condition.'
                   if not issues else f'Source review needed after the check on {day} for '+', '.join(issues)+'. Use these as dated examples.')
    if (date.today()-date.fromisoformat(CHECKED)).days >= 180:
        print('::warning::Review the dated employer fee assumptions')
        message += ' The next manual review is due.'
    sources = ' · '.join(f'<a href="{url}">{name}</a>' for name,(url,_) in SOURCES.items())
    config = json.loads((stage/'fee-examples.json').read_text())
    if not config or any(type(n) is not int or not 1<=n<=10000 for n in config):
        raise ValueError('Provide whole-number team sizes from 1 to 10,000')
    choices = ''.join(f'<button type="button" data-size="{n}">{n:,}</button>' for n in config)
    options = ''.join(f'<option value="{escape(code)}">{escape(name)}</option>'
                      for code,name in sorted(countries.items(),key=lambda pair:pair[1].casefold()))
    return f'''<p class="fee-tag">Temporary hiring · Federal fees in Canadian dollars</p>
<h1>{TITLE}</h1>
<p class="lead">Ten positions can mean $10,000 in assessment fees. A different employer hiring ten eligible touring musicians can pay just $690 in compliance fees. Change the headcount and see why making the offers together matters.</p>
<section class="surface fee-lab" hidden aria-label="Compare separate hiring examples">
<label for="people">How many people? Count one position per person.</label>
<div class="fee-controls"><input id="people" type="number" min="1" max="10000" inputmode="numeric" step="1" value="{config[0]}"><div role="group" aria-label="Example headcounts">{choices}</div></div>
<p>Compare four separate situations. Eligibility determines which rules apply. Never add these four employer charges together.</p>
<div id="fee-rows" aria-live="polite" aria-atomic="true"></div>
<div id="group-case"><h2>What if the musicians apply separately?</h2>
<p>Assume one employer, one performing group and a fee-paying, employer-specific work permit for each person. Change one condition at a time. An unchecked box means everyone acts individually.</p>
<label><input id="offers" type="checkbox" checked> The employer makes all offers together</label>
<label><input id="applications" type="checkbox" checked> The group applies together at the same place</label>
<div id="receipt" class="result" aria-live="polite" aria-atomic="true"></div></div></section>
<section><h2>Who pays the $1,000 LMIA fee if the application fails?</h2>
<p>For a fee-paying low-wage application, the employer pays $1,000 for each position requested in a Labour Market Impact Assessment (LMIA). The employer cannot charge workers or recover this fee from them. A negative decision, withdrawal or cancellation normally leaves the fee with the government. ESDC allows refunds for fees collected in error.</p>
<p>Some primary agriculture positions qualify for an exemption. Check the occupation and stream. A zero assessment fee can still leave the employer responsible for costs such as transportation.</p>
<h2>Does the employer get the $230 compliance fee back?</h2>
<p>Under the International Mobility Program, an employer offering an eligible LMIA-exempt job usually pays $230 before the worker applies for an employer-specific permit. Section 303.1(6) requires repayment of that compliance fee if the permit is refused. The employer can also withdraw the offer and request repayment before the permit is issued.</p>
<h2>Why can a group of ten cost the same as three?</h2>
<p>For one qualifying group of at least three performing artists and staff, simultaneous offers cost $690 in total. Ten separate offers at the regular rate would cost $2,300.</p>
<p>The applicants have a different rule. IRCC’s fee list gives $155 per work permit and a group maximum of $465 for qualifying performers and staff applying together at the same time and place. Ten separate applications at the ordinary rate would cost $1,550. If the offers qualify but the ten applications are separate, the employer can still pay $690 while the applicants collectively pay $1,550.</p>
<p>Some short-term performers can work without a permit. The examples assume permits and fees apply. They omit biometrics, provincial charges, recruitment, travel, wages and other costs. Check eligibility with the government before applying.</p></section>
<section class="surface"><h2>How long might the permit take?</h2>
<p>Check IRCC’s history by country of application. An LMIA assessment has a separate timeline. Visa and permit fees follow the program rules. Changing the country below only changes the timeline. These fee examples cannot predict an approval or processing date.</p>
<noscript><style>#history-form{{display:none}}</style><p><a href="../records/">Browse country estimates without JavaScript</a></p></noscript>
<form id="history-form" action="../" method="get"><input type="hidden" name="program" value="work"><label for="origin">Applying from</label>
<select id="origin" name="country">{options}</select><button type="submit">See work permit history</button></form>
<p><a href="https://coolcode.ca/lmiatrail/">Explore positive LMIA decisions by employer</a>. Counts of approved positions alone cannot establish what a particular business paid. Applications can fail and exemptions vary.</p></section>
<section><h2>Official fees and exceptions</h2><p>Reviewed {CHECKED}. {message}</p>
<p>{sources}</p><p><a href="https://www.canada.ca/en/immigration-refugees-citizenship/services/work-canada/hire-temporary-foreign/international-mobility-program.html">International Mobility Program</a> ·
<a href="https://www.canada.ca/en/immigration-refugees-citizenship/services/work-canada/work-without-permit.html">Permit exemptions</a> ·
<a href="https://laws-lois.justice.gc.ca/eng/regulations/sor-2002-227/section-303.1.html">Employer fee regulation, s. 303.1</a> ·
<a href="https://laws-lois.justice.gc.ca/eng/regulations/SOR-2002-227/section-299.html">Permit fee regulation, s. 299</a></p>
<p>Calculations stay in your browser. Opening a timeline includes the selected country code and work permit program in its link.</p></section>
<script type="module" src="../employer-fees.mjs?v=2"></script>'''


if __name__=='__main__':
    path = Path(__file__).resolve().parents[1]/'web/data/employer-fee-check.json'
    path.write_text(json.dumps(check(),indent=2)+'\n')
