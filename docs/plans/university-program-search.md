# University and program search

## What we want

An applicant should be able to type the name of a university Launchpad has never seen, identify it by name and location, and find a degree to shortlist. Selecting the university should start gathering program options in the background while the applicant continues typing. The applicant reviews the source and edits the details before saving anything to their workspace.

For example, typing `MIT` should bring up Massachusetts Institute of Technology. Within MIT, typing `Aer` or `AeroAstro` should lead to Aeronautics and Astronautics. Selecting the SM should show the official degree title and link in an editable preview. MIT lists multiple degrees on the same page, so the department alone is insufficient to determine the degree. [MIT graduate program listing](https://oge.mit.edu/programs/aeronautics-and-astronautics/)

## First release — search

Start with live institution search in the existing **Add Program** dialog. Use the Research Organization Registry (ROR) as the initial source. Its organization query supports typeahead and returns names, locations, and website links. Coverage depends on the registry. Keep manual entry available for an unlisted college. [ROR query documentation](https://ror.readme.io/docs/api-query)

Program autocomplete needs its own source. Selecting a ROR result supplies an institution and its website. It does not supply a degree catalog. Build the interaction against sample catalog responses first. In this release, live program suggestions can use directly available structured listings or an official catalog link supplied by the applicant. If only the institution homepage is available, offer manual program entry. Automatic discovery of catalog pages across unfamiliar sites belongs to the next phase.

### Build checklist

- [ ] **Establish a baseline.** Try the registry with MIT, a university outside the US, and an unfamiliar college chosen after implementation. Record the input, returned institution, website, response time, and any ambiguity.
- [ ] **Add university autocomplete.** Search after a short typing pause. Show name, location, and official domain. Support keyboard and pointer selection. Distinguish loading, zero matches, and provider failure.
- [ ] **Carry the selection into the form.** Populate the university name and website. Keep the program field usable while any available catalog listing loads. Discard pending results when the institution changes or the form closes.
- [ ] **Add program suggestions.** Filter available titles and source-provided aliases locally. Show the number of matching options. Group degree choices under a department when the source lists multiple degrees. Use the official link to merge duplicate suggestions for the same degree.
- [ ] **Add editable review.** Prefill supported fields and show the source beside them. Leave missing funding and deadlines unset. Apply a deadline only when it belongs to the selected intake.
- [ ] **Save on confirmation.** Keep suggestions temporary. On **Add to shortlist**, save the reviewed selection in the active workspace. Preserve manual entry, prevent duplicate saves, and keep edits available after a failed save.
- [ ] **Verify through the normal shortlist UI.** Run the regression cases below. Record which program sources worked live and which cases used sample responses.

## Later — web discovery and filtering

When the registry misses an institution or a catalog is unavailable, query a web search provider for candidate pages. Start with the selected university's official site and follow catalog links it endorses. Fetch the relevant text from promising pages. Prefer catalog and admissions pages, then check the institution, degree level, campus, and intake. These checks matter even when a page is official. A seminar announcement and an expired admissions page can both match the search terms.

- [ ] Compare ordinary web search and Gemini with Google Search grounding on the same held-out institutions. Record correct official pages, false matches, latency, quota use, and cost. Check current provider terms and quotas when implementing. [Tavily pricing](https://docs.tavily.com/documentation/api-credits) · [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing)
- [ ] Try deterministic filters first. For ambiguous matches, pass candidate IDs, URLs, and relevant public excerpts to the selected model. Ask it to select or reject candidates and identify supporting passages. Accept only returned IDs from the candidate set. Leave unsupported facts blank and let the applicant resolve conflicting results.
- [ ] Support optional bring-your-own-key (BYOK) for search providers and filtering models. Document which capability each key enables. Keep credentials server-side during provider calls, exclude them from logs and exports, and send only the public lookup text needed. Handle invalid keys and exhausted quotas in the form.
- [ ] Extend the proven interaction to company lookup and open roles. Broader opportunity discovery is a subsequent feature.

## Regression checklist

Use fixed sample responses for repeatable UI and data checks. Run live lookups separately to catch changes in registry coverage and catalog formats. For each run, record the date, build, input, expected result, actual result, and source URL where relevant. Add a case for each confirmed issue.

| Phase | Case | Expected result |
| --- | --- | --- |
| Search | Enter an unfamiliar university with an empty workspace | A matching registry record is selectable without prior Launchpad setup. |
| Search | Enter an ambiguous acronym, then use arrow keys and Enter | Location and domain distinguish matches. The highlighted institution is selected. |
| Search | Look up an unlisted college, then simulate a timeout | Zero matches and lookup failure have distinct messages. Manual entry works in both cases. |
| Search | Select A, switch to B, then return A's slow response | Only B's suggestions appear. Closing and reopening starts a clean lookup. |
| Search | Use a catalog sample containing MIT degree titles and the AeroAstro alias | Prefix and nickname searches find the department. The SM and PhD are independently selectable and the count matches the results. |
| Search | Select a university with no usable program listing | Its name and website stay populated. The applicant can supply a catalog link or enter a program manually. |
| Search | Choose a degree with missing funding or a deadline from another intake | The preview includes the official source and leaves the unsupported fields blank. |
| Search | Edit the preview and cancel, retry a failed save, then double-click Save | Cancel writes nothing. A successful retry creates one record with the corrected fields in the selected workspace. |
| Web discovery | Choose a new college after development with an accessible official degree page | The generic lookup finds the degree and links to evidence without adding an institution-specific rule. |
| Filtering | Mix a current degree page, seminar page, and expired cycle | The correct degree is offered. Unsupported deadlines and degree titles stay out of the preview. |
| BYOK | Use an invalid key or exhaust the provider quota | The UI explains which lookup failed, retains form edits, and allows manual completion. |

### Site checks to carry forward

- [ ] **Status.** Move an application through draft, submitted, awaiting a decision, and final outcome. Only submitted applications with something pending appear. The badge equals the number of visible applications, including when a linked program is dropped.
- [ ] **SOP Studio.** Edit draft A and switch to B before autosave fires. Reopen both drafts and verify that each retains its own content, including A's last edit.
