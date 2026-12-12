# Drawing quality and pilot

This development targets editable nominal drawings of individual solid parts. Its main measure of success is how long a drafter spends correcting the proposed drawing. Implementation is local. The owner reserved all execution and testing for a separate approval.

## From a part to a proposal

1. The assistant reads the active part and the request. Drawing Document Properties can supply the authorized drawing number, revision, general tolerances, surface finish, treatment and governing specification. The material comes from the part. A fabrication request with missing required information stays open for clarification.
2. `cad.drawing.manufacturing.inspect.v1` returns a paginated inventory of final geometry, recognized features, facts, patterns and unresolved surfaces. Hole location and termination have separate requirements. A matching diameter alone cannot establish that holes on different faces share the same depth or entry.
3. `cad.drawing.plan.compare.v1` ranks projection alternatives. `cad.drawing.compose.v1` builds the selected plan with associative dimensions. The choice considers the printed size of features, internal geometry, projection convention, available paper and title block. A circular feature can need an end view for its diameter and position, and a section for its depth. A detail can enlarge a feature that would print too small.
4. `cad.drawing.plan.audit.v1` scopes findings to a drawing or sheet. Its collections expose coverage, issues, annotations and pages. Coverage uses measured projected witnesses and can accept an equivalent dimension chain. Print findings identify affected objects and physical regions. Page evidence includes the fingerprint of the exported PDF.
5. `cad.drawing.repair.v1` takes current issue IDs. It can add missing dimensions supported by the existing views and relocate affected annotations. The candidate is re-audited before the change is kept. Changing the view or obtaining a specification can still require a different action.
6. Before proposing Apply, the assistant checks the modified sheets. When the task shares project context and has a visual connection, it can inspect the current printed page and affected region. Remaining blockers or unavailable evidence leave a draft. Chat offers **Resume drawing draft** and **Discard draft**. The human reviews and applies the proposal.

## Scope and outstanding evidence

The first families are drilled plates, simple turned parts and prismatic parts with recognizable features. Circular openings with similar sizes still require appropriate witnesses. A native or imported solid can contain unfamiliar transitions, intersecting ports or an insufficiently defined surface. The inventory identifies unresolved geometry. STEP geometry alone supplies nominal measurements. Specified fits, functional datums and material requirements require an authorized source.

Each editable native drawing owns one sheet. When a composition exceeds the supported single-sheet layout, it reports which views need another sheet. Assembly drawings and bills of materials follow the separate assembly workflow.

## Integral evaluation after authorization

Start with Project D and the original plate drawing, then Socendpart and the original cylindrical drawing. Keep each original PDF, the exact model revision when available, a drawing corrected by a drafter and the case's required facts. The first reproduction should omit the plate's hole diameter and verify the assistant can restore a supported callout. The second should trace the eccentric opening to its measuring references and check for the previously overlapping dimensions on the exported PDF.

Add rotated and mirrored examples, equal-diameter holes with different depths or opposite entries, countersinks, steps, oblique faces and a STEP part without feature history. Compare paper formats and projection conventions. Exercise a layout repair, a missing specification, exhausted task budget, resuming a draft and preserving unrelated manual edits. Record which results come from the model, printed PDF, live assistant and human reviewers.

For the blind pilot, freeze the input and budget for each eligible order. Keep all variants of a part on the same side of the development/evaluation split. Randomize presentation to the reviewers and group results by part family, source and configuration. Collect review time, correction time, manual drawing time, latency and provider-reported usage separately. Include failed and abandoned orders. For a subset, ask a second technician to reconstruct or plan inspection using the proposed drawing alone.

The offline summary tool reads an array of order records, or an object containing an `orders` array. Run `node scripts/drawing-pilot-report.mjs <file.json>` during the pilot. Each record can carry `id`, `family`, `origin`, `configuration`, `outcome` (accepted, rejected, failed or abandoned), `untouched`, `correctionMinutes`, `manualMinutes`, `criticalErrors` and `reportedTokens`. Missing values stay unknown. Keep source records, including reviewers' notes, alongside the summary.

The proposed pilot covers 40–60 independent parts. Initial targets are zero critical errors in admitted cases, all required facts covered or derivable, at least 80% of eligible orders accepted untouched, a median correction time at most 20% of the paired manual time, and a 90th percentile correction time at most five minutes for simple to moderately complex parts. Results must be reported by family before making any production claim.
