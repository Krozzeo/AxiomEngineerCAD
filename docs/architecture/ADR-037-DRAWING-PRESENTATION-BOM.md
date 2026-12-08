# ADR-037 — Associative paper interaction and effective BOM

Status: experimental implementation; owner-requested scope, not product acceptance.

Paper-only annotation fields are additive to the existing drawing schema. One shared transform maps model projection coordinates to paper and its inverse, including rotation. SVG, PDF, hit testing and editing use that transform. Dragging renders a temporary paper draft and commits once on release; exact section geometry is regenerated after the gesture. A missing or ambiguous reference is never replaced by a nearest geometric guess.

BOM aggregates resolved leaf occurrences from retained effective snapshots. Quantity, version and policy are derived; editable row presentation is stored separately by stable item identity. Balloons link to that identity, not a row number. Deleting a source item produces a visible lost reference. General tables and geometric annotations reuse native sheet mutation, authorization and atomic persistence.

Exact overlapping-solid processing is opt-in and uses B-Rep union before projection. View and annotation presentation does not change model geometry. Drawing startup waits for compatible in-flight Model work rather than concurrently dispatching incompatible proof jobs. Historical files retain old defaults; no kernel/provider pin changed.

Validation is recorded in the M3 milestone report and exact-commit artifacts; focused results do not replace complete acceptance or actual installation/GPU evidence. ISO/ASME compliance and manufacturing release are not inferred from the availability of drawing symbols.
