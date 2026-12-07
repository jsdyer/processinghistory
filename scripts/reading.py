"""Explain a historical duration with a fictional cohort and real, dated contrasts."""
from html import escape
from collect import PROGRAMS
from country_guides import CHECKER, difference, editions, four_weeks_before, link

PATH = 'reading-the-estimates/'
TITLE = 'Is an IRCC processing time a deadline or an average?'
DESCRIPTION = 'Move ten fictional decisions later and see why the average can change while the 80th decision stays put. Compare real Canadian visa and permit estimates.'

def body(examples, catalog, countries):
    cards = []
    for example in examples:
        program, code = example['program'], example['country']
        rows = catalog[program][code]
        latest = rows[-1]
        earlier = four_weeks_before(latest, editions(rows))
        if not earlier:
            continue
        delta = difference(latest['label'], earlier['label'])
        if not delta:
            continue
        values = ' → '.join(link(row['evidence'], row['label'] + ' on ' + row['issued'])
                            for row in (earlier, latest))
        title = PROGRAMS[program] + ' · ' + countries[code]
        cards.append(f'<li><strong>{link("../" + example["slug"] + "/", title)}</strong>'
                     f'<span>{values}</span><span>{escape(delta)}</span></li>')
    comparisons = ('''<h2>Have the published numbers moved?</h2>
      <p>These examples compare the last capture with the closest saved edition at least four and at most six weeks earlier.
      Each date opens the source we checked. A live source can change. Open the application history for its dated CSV.
      A difference tells you how the published figure moved. The archive cannot explain the cause.</p>
      <ul class="profile-summary">''' + ''.join(cards) + '</ul>') if cards else ''
    return f'''<article class="reading"><h1>{TITLE}</h1>
    <p class="lead">Suppose you see 40 days and you applied 25 days ago. Can you count on a decision in 15 days? No. You need to know how IRCC produced that number.</p>
    <p>For its historical measure, IRCC looks back at recent decisions and reports how long it took to finish 80% of applications of that type. For temporary residence, IRCC describes a lookback of 8 to 16 weeks. Some people waited longer. The figure says nothing about how many were approved.</p>
    <section class="surface"><h2>Imagine 100 applications</h2>
    <p>Sort 100 fictional cases by the time each took. Ten finish in 5 days, ten in 10 days, and so on through 50 days. The 80th case takes 40 days. The average is 27.5 days.</p>
    <div id="demo" hidden><label for="slow">Time taken by the slowest ten cases · <output id="last" for="slow"></output></label>
    <input id="slow" type="range" min="50" max="200" step="1" value="50">
    <div class="grid measures" aria-live="polite"><p>80th decision<strong id="threshold"></strong></p><p>Average of all 100<strong id="mean"></strong></p></div>
    <p>Each bar represents ten cases, ordered from quickest to slowest. The eighth group contains case 80.</p><ol id="bars" aria-label="Illustrative processing times by case number"></ol></div>
    <p>If the last ten take 200 days instead, the average rises to 42.5 days. Case 80 still finishes on day 40. The published threshold alone cannot tell you the longest wait.</p>
    <small>This example illustrates one statistic. It uses invented cases and cannot predict an application.</small></section>
    <h2>Which clock am I looking at?</h2>
    <p><strong>Time in processing.</strong> IRCC generally counts from receiving a complete application to making a decision. A mailed application reaches the mailroom after you send it. Check the official instructions for your application type.</p>
    <p><strong>A projection.</strong> Some programs use a forward-looking estimate based on the queue and expected processing capacity. A service standard is another figure again, a target for the department. The archive preserves published labels and cannot identify the method for every old edition.</p>
    <p><strong>Time in this archive.</strong> An edition date belongs to IRCC. The observation date records when someone saved the file. Several captures may show the same edition. A gap only means we have no saved copy there.</p>
    <p>{link(CHECKER,"Check IRCC’s current estimate and calculation notes")} · {link("../records/","Compare visa and permit histories by country")}</p>
    <aside class="field-note"><h2>Can two estimates move in opposite directions?</h2>
    <p>For applications from India, the visitor visa figure rose from 32 to 34 days while the study permit figure fell from eight to seven weeks. Both comparisons use the November 4 and December 2, 2026 editions.</p>
    <p><a href="https://coolcode.ca/field-notes/ircc-processing-times-by-country/">Choose a country and compare all four changes in Field Notes</a>.</p></aside>
    {comparisons}</article><script type="module" src="../illustration.mjs"></script>'''
