# E5.M4 — moderate-part drawing review candidate 0.5.3

The current Project D demo contains a native L bracket with three patterned through cuts, a fillet and a chamfer. AI inspects compact source operations/parameters and chooses a plan. `cad.drawing.compose.v1` builds selected views, a section through collinear circular centers and associative measured dimensions in one exact isolated command. It preserves the solid and reports unsupported/ambiguous requests. Verified composition finishes with a human-review proposal, never automatic Apply or manufacturing approval.

Lower-level sheets, exact previews, kernel-derived section cameras and short preview aliases remain available. Aliases are actor/session scoped, reject changed models/views and resolve to real stable edge IDs before persistence. Chat schemas are deduplicated; indexed public schemas retain the full validation contract and bounds.

Owner corrections include shared Cancel/no ribbon scrollbar, edge-to-edge sheet, valid Project previews, section inference/snap, Position pair, borders/margins, detail handles, selection/hide/reveal, live text, mandatory precision, cylindrical/angular/radial semantics, stacked text tolerances, empty-note deletion, stroke-only hatching, connected centerline editing, associative BOM and direct table editing. Document/type/local styles cover units, fractions/scientific/feet-inch/DMS, text, built-in PDF fonts, arrows/lines, dual dimensions, tolerances, supported type controls and named-style import/export. Display overrides never edit model measurements.

## Evidence

- Configured OpenAI gpt-5.6-luna, medium: actual approved plan and isolated proposal Preview on synthetic Project D. One A3 sheet, five views, one section, sixteen resolved dimensions. Provider reported 42,371 total tokens, including 29,545 cached input tokens, over eleven requests/eleven tools. Earlier failed development attempts remain separate; this is not the total development consumption.
- Independent pypdf/PDFium checked physical A3, vector/text resources, zero images and measured labels; rendered page inspected. Later chamfer metadata forwarding has a focused regression to keep parameter-linked angle precision.
- Scripted-provider UI separately proves real worker execution, isolated Preview, human Apply and preserved model; it is not claimed as live-model evidence.
- Native holdout changes hole span from 40 to 30 mm. A valid noncollinear three-hole source requests clarification and preserves source bytes.
- Full exact-head Windows/Linux and real Platform/physical-GPU installation remain delivery gates. Prior local M3 candidate/releases and user projects remain preserved. Main/stable is unchanged.

## Explicit remaining PDF-reference work

The reference is broader than the present typography/drafting subsystem. ISOCP/ISOCPEUR/custom-font loading, a general layer manager, ordinate-dimension tooling and the full automatic-placement/reattachment preference suite are not implemented in this candidate. Fit-class text is supported; numeric fit limits are explicit inputs, never invented ISO 286 table values. Standard presets are starting rules, not certification. These remain owner-batch work; this candidate is not a claim of complete implementation of every PDF option.

## Try it

Load E5.M4 Project D — AI Drawing. Ask AI Assistant for an A3 review drawing with sufficient views, a cut and dimensions for profile, thickness, circular diameters/locations/spacing, radius and chamfer. Approve the plan, review Preview, return to MAIN, then Apply if satisfied. Human save/export and review controls remain authoritative. Material, tolerances and missing title-block identities are not inferred.

Use Document properties → Material / Drawing for styles; test inherited settings, Custom dimension and style import/export. In Drawing select lines/annotations, use Hide/Reveal or Ctrl+B and edit table cells. Historical M3 BOM/table demos remain explicit acceptance fixtures, not advertised production demos.

## External-acceptance follow-up (2026-12-03)

The first PR35 run passed native checks on Windows/Linux but failed the full browser sequence: M3 had already enabled a dimension override that M4 blindly toggled off. The scenario now establishes the required state explicitly and observes persisted style/default/clear operations. A real refresh could also replace the style-name field during editing; the library now participates in the existing focused-field refresh protection without changing its layout.

Owner-reported native sheets are not displayed in Drawing during proposal Preview: the panel still reads MAIN while the native proposal drawing exists in viewport proof. The owner explicitly deferred this correction while the preceding acceptance/publication task is finished. This remains a known UI limitation, not a repaired or accepted path. The earlier scripted-provider proof validates proposal content and Apply, not visibility of native sheets in the Drawing panel before Apply.

A later full-suite run exposed a pre-existing Fixed-mate tree-pick race while motion confirmation invalidates the displayed manifest. Component-frame picks now await the current real native presentation, retire superseded/cancelled intents, and keep Apply disabled while resolving the replacement selection. The regression explicitly suspends the displayed proof and resolves the same component through a real native rebuild before Apply. No solver, geometry or Preview behavior is changed.

The same run also recorded a Windows version-commit wait. Its isolated scenario and the versioned-assembly → analysis sequence passed locally with all assertions retained; an additional viewport-request diagnostic is preserved for any recurrence. No separate version-domain correction is claimed from this evidence.

The section-selection acceptance now waits for the actual placement operation to close, in addition to native save/build readiness, before clicking the derived section in Manager. The full drawing-production → refinements → assistant sequence is retained; no assertion or operation is skipped.

The complete local browser acceptance passed with zero page errors after the legacy direct-editor close test explicitly awaited editor idleness. This covers the full existing construction and legacy integration/review sequence, not only the focused drawing paths. Complete exact-head external Windows/Linux acceptance and official installation delivery remain separate gates.
