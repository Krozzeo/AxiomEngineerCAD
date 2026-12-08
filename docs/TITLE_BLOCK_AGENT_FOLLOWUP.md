# 0.5.5 focused owner follow-up

Owner scope: improve the agent's drawing process using current app capabilities; add editable/reusable Title Block templates and sheet-specific fields; filter presets by sheet; portable template files; constant-screen-size hatch warning. Owner explicitly requested focused automated checks only, excluding full Windows/Linux acceptance. No new milestone acceptance, stable promotion, remote publication or paid-model result is asserted.

## Agent

Shared drawing quality policy: compact inventory, coverage plan, independent sizing/location dimensions, separate presentation pass, exact audit plus visual critique/correction and recapture, honest residual limitations. Discourages blanket profile-edge dimensions and redundant geometry reads/compositions. Runtime inserts one budget checkpoint at65% of bounded requests/tokens. Existing revision-bound final capture is invalidated after each write and human Apply remains mandatory. This changes instructions/orchestration, not the geometry engine; a real model's improvement still requires owner evaluation.

## Title Block

Drawing → Title Block: choose a fitting template, edit per-sheet values, Apply. Current legacy blocks remain editable. Edit template, Copy template and New template work locally until Apply; Cancel preserves the document. The sheet background is gray and noninteractive. Template-only points/lines/rectangles/circles/arcs are drawn with editor tools; existing Drawing Dimensions and Notes are reused on a synthetic local view. Element list supports selection/deletion, field label/default/position/height and line/point coordinates. Finish template returns to instance fields. Native titleBlock owns geometry, annotations, field definitions and template library, never the source sheet's features or model geometry. Templates are available across the document's sheets; each sheet retains its own field values. Editing a template does not retroactively modify already instantiated copies on other sheets.

Original field-based ISO7200 and ASMEY14.1 metric layouts are supplied for the supported ISO A0–A4 sheets, filtered to current format/orientation. These are editable application layouts, not certified reproductions of the standards. References: https://www.iso.org/standard/35446.html and https://www.asme.org/codes-standards/find-codes-standards/drawing-sheet-size-and-format . Custom templates can target custom sheet dimensions. `.axiom-titleblock` is bounded versioned JSON, MIME application/vnd.axiom.titleblock+json; includes geometry/field defaults, excludes sheet-specific values. Import checks format/version/schema, sheet compatibility and template-local references. SVG and PDF use the same template vector renderer.

Hatch warnings repaint when navigation changes, using screen-derived dimensions and non-scaling strokes; moving the mouse is no longer necessary after zoom.

## Focused evidence

- `tests/title-block.test.mjs`: template portability, incompatible orientation/format, malformed/foreign references, native validation, independent instance values, source isolation and vector/PDF output; budget policy.
- `tests/assistant-platform.test.mjs`: policy reaches the provider and existing human-only Apply lifecycle passes (scripted provider, not real model).
- `tests/assistant-visual.test.mjs`, `tests/e5-m4-followup.test.mjs`, `tests/e5-m1-drawing.test.mjs`: affected reference/capture/layout compatibility checks.
- Registered browser `title-block`: actual editor selection/copy, drawing/notes/dimensions, field insertion, file download/reimport, Apply, Cancel, save/reload and source preservation. `.axiom/title-block-dimensions/browser-report.json`.
- Registered browser `drawing-followup`: existing focused annotation/settings workflow plus warning width/height across zoom without pointer movement. `.axiom/title-block-hatching/browser-report.json`.

Browser uses explicitly identified software rendering. No GPU, paid-model or full-product acceptance claim. Last public release remains0.5.4, with immutable historical packages preserved.
