# IRCC Processing Time History

[Explore published estimates](https://coolcode.ca/processinghistory/) for visitor visas, super visas, study permits and work permits by country.

<!-- coolcode:guide -->
Choose the application and where you are applying from. The latest saved estimate sits directly above its chart. Move across the chart to see the saved date, duration and IRCC edition. Click or tap to keep a reading and open its source. The slider follows the same calendar scale as the chart. It snaps to the nearest saved date, and the arrow keys skip gaps one observation at a time. Pick an earlier edition below the graph to highlight its observation in orange, see the difference and open the original source. Lines join consecutive days only. The table, downloads, country comparisons and hiring costs follow the chart. Open Study permit volume to compare the same months in two years across Canada. Follow the selected application into Service Promise to compare national performance with the matching IRCC standard. Only the service and standard identifiers travel with the link.
<!-- /coolcode:guide -->

## Reading the history

Each point represents a published estimate. Gaps have no numeric observation. A week counts as seven days for plotting. The comparison highlights the last saved copy of the chosen edition. The table preserves observations without a numeric estimate. The CSV and RSS links follow the selected application and country.



In **Applying from**, type part of a name, a country code or a familiar alternative such as UK or Turkey. Tap a match, or use the arrow keys and Enter. Escape restores the selected country. The arrow beside the field opens the full list. The same control appears on the employer fees page. Filtering runs locally against the published choices. Only a selected country code is used to open its history.

Country labels display punctuation supplied as HTML entities in the IRCC feed. Source captures and country codes stay unchanged.

The [reading guide](https://coolcode.ca/processinghistory/reading-the-estimates/) illustrates a historical statistic with ten equal-sized fictional groups. IRCC explains historical and projected measures in its processing-time form. The example makes no claim about which method applied to an old record. Update the fictional groups in `web/model.mjs`, the matching explanation in `scripts/reading.py` and the illustration tests together. The guide rebuilds its real comparisons from `web/examples.json`.

For the edition picker and range, keep the final observation for each dated edition, including corrections, then retain durations only. The default baseline uses the same 28–42 day rule as the country pages and falls back to the previous numbered edition when needed. The comparison link stores the earlier edition in the baseline parameter. The latest side updates as new captures arrive. Show its saved row opens the exact earlier observation in the table. The archive can miss extremes. Ties show the most recent matching edition. The chart uses observation dates and includes all saved numerical points, even earlier copies of the same edition. An undated or non-numerical latest result never silently falls back to an older value.

The linked [November to December 2026 Field Note](https://coolcode.ca/field-notes/ircc-processing-times-by-country/) deliberately compares two fixed editions. Keep its dates explicit when updating the example in `web/index.html` and `scripts/reading.py`.

## Sources and coverage

IRCC's [processing-time form](https://www.canada.ca/en/immigration-refugees-citizenship/services/application/check-processing-times.html) loads the [official country estimate feed](https://www.canada.ca/content/dam/ircc/documents/json/data-ptime-en.json) and separate files for other services. The archive here covers the four temporary resident country series from the first file. Source edition dates are preserved per program. Collection dates, source hashes, and provenance accompany every observation. A missing source date, absent series and the publisher's own unavailable status are distinct. The trend displays observed points with gaps. Weeks count as seven days for the chart and duration comparisons.

The collector runs daily at 13:43 UTC. Last-good data stays published if validation or build fails. Identical data need no additional snapshot. `web/data/index.json` gives collection time, edition, number of retained captures and series count; `web/data/history/YYYY-MM.json` contains normalized captures with exact source strings in each snapshot's dictionary. The latest direct capture links to the mutable upstream URL; see its SHA-256 in the CSV and the retained version in this repository.

Older observations come from two sources: original files from the [Wayback CDX](https://web.archive.org/cdx/search/cdx?url=www.canada.ca/content/dam/ircc/documents/json/data-ptime-en.json&output=json&filter=statuscode:200&collapse=digest) index and the independently preserved [IRCC JSON copies](https://github.com/suhaibmujahid/cic-processing-times/blob/main/.github/workflows/flat.yml) that link to individual commits. For the latter, the collector commit time serves as the observed time. These points are distinct from CoolCode’s own direct fetches. Missing observations are never inferred.

The [country directory](https://coolcode.ca/processinghistory/records/) is rebuilt from the same validated history as the interactive timelines. A country qualifies after two programs each have numbered estimates in at least two dated editions. The result sitemap and directory feature countries with at least two numbered estimates in the latest capture. A later gap retains the country page at its stable country-code URL. The comparison window is 28–42 days before the latest IRCC edition. Missing estimates and observations stay visible. The [India comparison](https://coolcode.ca/processinghistory/records/in/) links to each program’s complete evidence table, chart and CSV.

Shared query links hide the landing example until the selected timeline and download links are ready to display. If the module cannot start, the visitor can still open the static country directory. With JavaScript disabled, each landing page explicitly labels its fixed example and links to that directory.

## Expand or customize

[Study permit volume](https://coolcode.ca/processinghistory/#permit-volume) compares two years in IRCC’s [national monthly series](https://open.canada.ca/data/en/dataset/9b34e712-513f-44e9-babf-9df4f7256550) under the [Open Government Licence – Canada](https://open.canada.ca/en/open-government-licence-canada). The totals sum IRCC’s rounded counts of people covered by processed new study permit applications. They exclude extensions. The comparison includes only months present in both years, even when one year is still in progress. National volumes cannot predict a country’s processing estimate or a person’s approval.

The switch reads the latest Data Drawer index and any changed decades on CoolCode. Country and year selections are unnecessary for those requests. Data Drawer checks the IRCC workbook through the Canadian open data catalogue every 30 days. Available years follow the source automatically, with the most recent two initially selected. To replace the dated offline fallback for previews and outages, run `node scripts/refresh-drawer.mjs ../datadrawer/web/data` alongside an updated Data Drawer checkout. Review `web/castudypermits.json`, then test, build and publish to main using the steps below.

[Employer fee examples](https://coolcode.ca/processinghistory/employer-fees/) use a separate dated review. Edit the list of example headcounts (whole numbers from 1 to 10,000) in `web/fee-examples.json`. The first opens automatically. Visitors can also enter other counts. Country links carry only the country code into this comparison.

After each successful scheduled or manual collection, `python scripts/employer_fees.py` looks for selected amounts and wording on the linked federal pages. A mismatch or outage flags the example for review in the build and on the page, leaving the reviewed figures in place. This cannot establish eligibility or catch every policy change. At least every six months and after warnings, review the linked guidance and regulations. Update rates and assumptions in `web/fee-model.mjs`, `web/employer-fees.mjs`, `scripts/employer_fees.py` and tests. Only then change `CHECKED`, run the check to refresh `web/data/employer-fee-check.json` and use the build and publication steps below.

Add a named scenario in `web/examples.json` using a supported program slug and country code. It will have its own static, preselected result and canonical URL. Every retained country is selectable from every preset. Changing a selection updates the heading, current estimate, chart, evidence table, downloads and share link together. The three named presets keep their published URLs, and other combinations can be bookmarked with the program and country in the URL. For new programs verify source schema, methodology and country coverage before adding them to `PROGRAMS` in the collector. To import older supported records, download timestamped original Wayback JSON files named with their 14-digit capture timestamps and clone the cited mirror. Run `python3 scripts/backfill.py MIRROR_CHECKOUT WAYBACK_DIR` followed by `python3 scripts/collect.py`.

Run `node --test tests/*.test.mjs`, `python3 -m unittest discover -s tests`, `python3 scripts/build.py` and, with Playwright Chromium installed, `python3 tests/browser_smoke.py`. Push to main to deploy. Scheduled or manual Actions runs add dated observations. No key, case number or login is used. The shared CoolCode counter receives only the tool ID.
