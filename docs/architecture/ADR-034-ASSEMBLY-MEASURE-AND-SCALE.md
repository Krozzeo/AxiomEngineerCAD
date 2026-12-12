# ADR034 — Exact measurement, reference support and scalable assembly presentation

Status: owner-authorized implementation candidate for E4.M6 /0.4.7. Existing kernel/solver/Platform pins retained.

## Decision

Measure resolves semantic selectors against the current verified native source closure. Actual native B-Rep computes area, centroid, distance and witnesses; rigid occurrence poses express results in assembly coordinates. Infinite reference geometry has analytic minimum/angle semantics and explicitly unbounded maximum. Generic maximum uses native conservative curve/UV bounds, native witness membership and branch-and-bound until the certificate gap is at most0.0002 mm; query deadlines can return an explicit failure instead of an approximate answer. The obsolete native DistShapeShape MAX flag is not used as a maximum-distance oracle. SVG overlays use the GPU's actually presented frame, not a stale camera snapshot. ReadOnly cad.measure.v1 exposes the same result without edits.

Analyze retains exact interference/properties and accepts selected occurrence paths, expanding groups and deduplicating leaves; no 32-solid cap. Results page separately from full totals. Missing density remains explicit. Downloaded JSON includes current source/revision evidence.

## Root causes and targeted performance work

Verification previously reran unchanged content closures; occurrence proof rebuilt shared sources; principal datum mates generated unnecessary B-Rep proofs; a grounded component joined otherwise independent numerical systems. Exact immutable content/closure caches, shared proof templates, direct principal frames, indexed references and free-variable islands remove that repeated work while retaining final global relation validation. Workspace workers are warm/serialized, cancellation resets them, and stale revision/sequence rejection remains authoritative. Caches are bounded and keyed by exact content, including dependencies and source context.

Project thumbnails previously performed edge/triangle occlusion on the product event loop. Thumbnail computation now runs on a separate warm worker with async revision-aware polling and at most two UI requests. Spatial broad-phase pruning preserves small vector thumbnails; large previews rasterize tessellated faces only for navigation imagery. These thumbnails never verify CAD geometry.

GPU buffers update rigid poses and selection flags rather than reuploading all meshes. Camera-relative vertices/matrices preserve local precision far from the origin, and orthographic depth coverage uses actual scene extent independently of zoom. CPU picking uses cached per-mesh BVHs and presented-frame occurrence bounds. The exact kernel/constraint solve remains CPU double precision; no GPU solver or universal performance parity is claimed.

## Domain and compatibility

Modern sketches accept finite coordinates/radii/extents within ±1,000,000 mm. Operation/support inputs expand consistently. External-reference validation preserves the created support-plane producer in its reduced closure; principal/created planes use the same resolution path. Legacy documents and immutable snapshots remain readable. Worker RSS is measured but the experimental768 MiB postcondition and forced192 MiB JS old-space setting no longer reject otherwise-valid work. Typed graph/query bounds, deadlines, authorization, atomic persistence and failure rollback remain.

Large modern solver profiles allow1024 movable bodies (+world) and4096 relations; schema/hierarchy bounds expand correspondingly. This is a tested scale envelope, not an unlimited-memory promise. One coupled dense island can still require substantial CPU. Native 200-part reused-component tests and actual 201-solid renderer/picking workflows cover the common independent-datum case; wider workloads remain empirical.

Preview control status reads are deliberately independent of shared background polling: a held poll must not strand cancellation. In-flight document reads still share work and expire at mutation/context boundaries. A regression test holds the background response and requires fresh control status before it is released; cancellation diagnostics record retirement phase separately from outstanding preview acknowledgements.
