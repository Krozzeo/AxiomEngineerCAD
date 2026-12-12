# E5.M4 — implementation in progress

This branch also addresses the owner batch in `E5_M4_OWNER_REQUEST.txt` and the supplied 15-page dimension-settings PDF. M3's local 0.5.2 candidate remains preserved; M4 is not accepted or published. Do not claim exact-head CI, public installation, live AI or full PDF-settings support without their evidence.

## Implemented, validation in progress

- Cancel is a shared structural ribbon column, not an absolute overlay. Ribbon content wraps without its own scrollbar.
- Sheet navigation retains the original sheet bounds for F8/middle reset, without the artificial paper margin.
- Project drawing previews use revocable blob images compatible with the existing CSP.
- Section line preview begins after anchoring; arbitrary directions with 15% axis snap and Ctrl bypass. Section camera axes are orthonormal for arbitrary cuts.
- Position pair, immediate selected border style and configurable non-detail border margin.
- Detail rectangle corner/edge handles, circular endpoint handle; persistent centerline dash origin and Shift/Ctrl extension behavior.
- Individual projected edges, multi-selection, persisted Hide/Reveal, Ctrl+B, hidden manager entries. Needs thorough multi-context and save/reopen checks.
- Different dimension-mode icons; editor-only selection colors.
- Fixed decimals, perimeter radial arrows, drawing angular sectors, linear cylindrical dimensions, stacked text/blank deviation tolerances, empty-note protection, live pre/post text.
- Document properties Material and Drawing pages; document/type/local style hierarchy, explicit Custom dimension toggle; core text/arrows/lines/units/dual/tolerance settings and real vector preview. Built-in PDF fonts expanded to Helvetica/Times/Courier variants. No invented proprietary font support or standards certification.
- Circular centerlines use radial axes and pitch circle through hole centers, dash origins anchored at holes; explicit center mode.
- BOM presentation uses logical version names when available (keeps content hash as identity), persists source version labels during real binding changes, selectable columns; direct editable drawing table cells.
- M4 semantic model inventory and conservative plan audit commands; assistant native-sheet/preview tool access and instructions. These are not yet live-model acceptance evidence.

## Remaining before delivery

- Finish every PDF-requested setting (advanced formatting, style library/template import/export, type-specific geometry and interaction preferences); expose no ineffective controls.
- Sketch angular sector creation now shares a pure geometry helper and explicit supplementary intent, validated against the actual solver; complete UI and existing-edit/binding holdouts are still required.
- Validate detail handles, circular-center picking, marker/label selection/visibility, multi-selection/reveal and Ctrl+B in all owner-specified contexts.
- Complete precise hit expansion while keeping hatching stroke-only and exported vector styles unchanged.
- Complete project-derived BOM freshness/rename/version-name propagation and original-column width mapping when columns are hidden.
- Finish E5.M4 Project D moderate-part demo, meaningful source/coverage holdouts, proposal review and actual gpt-5.6-luna medium proof when configured; distinguish tool/geometry/live-model evidence.
- Update release version, status, handoff and current-only demo catalog once final; freeze once after focused checks. Full exact-head Windows/Linux acceptance, vector PDF, public package/manifest, actual Platform installation and GPU proof remain required for official delivery.

## Focused evidence

- `.axiom/e5-m4-native-focused.log`: 23 native tests passed before later blocks.
- `.axiom/e5-m4-bom-native.log`: 16 native M3/M4 tests passed after style/BOM changes.
- `tests/e5-m4-drawing.test.mjs`: core numeric/geometry/persistence cases.
- `tests/browser-e5-m4.mjs`: current real UI regression scenario, registered as `drawing-refinements`; inspect latest evidence before repeating.
- `.axiom/e5-m4-browser-refinements-3/browser-report.json`: real UI refinements passed, pageErrors empty.
- `.axiom/e5-m4-angular-native.log`: 8 focused native tests passed, including real supplementary-angle solver behavior.
- `.axiom/e5-m4-dimension-styles-proof.json`: independent pypdf/PDFium accepted one physical A4 page, 12 real Base14 font resources, zero images; PNG visually inspected.
- `.axiom/e5-m4-browser-checkpoint-2/browser-report.json`: both drawing-refinements and complete drawing-production scenarios passed (7.1s + 15.9s), pageErrors empty. This includes loaded CSP-compatible thumbnails, current PDF/SVG export, save/reopen and delayed Inspector version-switch regression.
- `.axiom/e5-m4-affected-native-2.log`: 55/56 passed; the failing old malformed-empty-note guard exposed validation-before-filter ordering. Fixed without accepting malformed data; `.axiom/e5-m4-affected-native-3.log` then passed all 30 affected drawing cases. The other 26 cases were not repeated unnecessarily.
- Syntax checked 44 changed/new JavaScript modules with no failures.
- Updated the historical Material UI scenario to select the new Material settings page; that scenario has not been rerun yet.
- Ctrl+B in Drawing now toggles Reveal when all selected items are already hidden; explicit context Hide/Reveal is covered by the UI scenario.
- Earlier browser failures were test updates for moved style controls; last refinement reproducer exposed a real overlapping hidden/visible edge at the chosen point, so its target now explicitly uses the visible edge.

Do not package or claim the milestone complete from this progress report.

## Continuation checkpoint — 0.5.3 candidate

See E5_M4_DRAWING_COMPLETION.md. Advanced numeric formatting, more type controls, named styles/import/export and atomic inherited-style application are now implemented. M4 has an exact semantic composition command, compact actor-scoped aliases, kernel-derived section preview and a dedicated Project D demo. Full PDF-reference completion is still not claimed (font assets/layers/ordinate/complete placement preferences remain).

Real model completed: gpt-5.6-luna medium, 5 views, 1 section, 16 resolved dimensions, automatic proposal Preview. Provider total42,371, cached input29,545,11 requests/11 tools;34,871 before the last response. Earlier unsuccessful development attempts are preserved in separate histories. Do not conflate the final successful run with total development usage.

`.axiom/e5-m4-pre-freeze-ui/browser-report.json`: drawing-refinements, drawing-production and drawing-ai-review all passed, no page errors. Includes actual style-library persistence, document pages, clear-local command, loaded thumbnails, save/reopen and proposal Apply. The provider in drawing-ai-review is explicitly scripted; real-provider evidence is separate in `.axiom/e5-m4-live-model`.

Native composition/spacing and valid noncollinear holdouts are implemented. The actual isolated drawing-compose worker is registered and passed; no unknown-worker fallback remains. Centerline extension offsets now support every arm and Ctrl scales all connected arms proportionally in paper space, retaining legacy overlength presentation until edited. BOM text overrides are explicit and OFF for new rows, while old deliberate overrides remain recoverable.
