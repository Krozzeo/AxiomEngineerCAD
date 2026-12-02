# Architecture Decision Register — Axiom Engineer CAD

**Design baseline:** Master Design v0.2.0. **Implementation status:** E0 owner Go recorded2026-10-31; E1.M1/0.1.0 review candidate. **Authority:** Owner-approved design and reproducible milestone evidence. **Scope:** E0 proof and subsequent controlled redesign.

E0.M1 implementation proposal: [ADR-015 — Provisional shell and Platform pin](ADR-015-E0-M1-PROVISIONAL-SHELL.md). This does not accept or replace pending foundational ADR-001–014.

## Rules

An ADR records a real choice, never a speculative implementation claim. Each decision has an ID, author/owner, status (Proposed / Experimenting / Accepted / Rejected / Superseded), affected requirement IDs, exact repository/source versions, context, alternatives, consequences, security/license analysis, benchmark fixture IDs, numeric results, rollback/compatibility effect, downstream milestones and owner signoff. "Accepted" requires replicable evidence and owner approval. An experimental default is not a binding product contract. Architecture decisions may change through a new ADR; do not rewrite the old record to hide failed assumptions.

**Risk gate:** an unresolved or rejected P0 decision blocks dependent schema freeze/feature expansion. Evidence can justify a design change, but not silent downgrading of the approved MVP.

## Foundational decisions and later gates

| ID | Decision to make | Proof required | Gate | Status |
| --- | --- | --- | --- | --- |
| [ADR-001](ADR-001-KERNEL-PROBE.md) | Exact B-Rep kernel / Wasm vs native worker | Boolean, extrude, revolve, STEP, HLR, memory, cancellation, license/rebuild | E0.M2 | E0 measured baseline accepted by owner Go |
| [ADR-002](ADR-002-SKETCH-PROBE.md) | 2D solver and constraint algebra | DOF/rank, redundant vs inconsistent, drag, singular cases, license | E0.M2 | E0 measured baseline accepted by owner Go |
| [ADR-003](ADR-003-TOPOLOGY-PROBE.md) | Persistent geometric/topological identity | Feature lineage, split/merge, reorder, semantic selector and false-retarget tests | E0.M2 | E0 measured baseline accepted by owner Go |
| [ADR-004](ADR-004-NUMERIC-PROBE.md) | Units, tolerance and shape-scale profiles | Independent oracles, canonical units, precision and failure taxonomy | E0.M2/E0.M6 | E0 measured baseline accepted by owner Go |
| [ADR-005](ADR-005-SPATIAL-MATE-PROBE.md) | 3D mate solver and supported mate surfaces | Ground, spatial DOF, motion, singularity, conflict, license/runtime | E0.M3 | E0 measured baseline accepted by owner Go |
| [ADR-006](ADR-006-NATIVE-STORAGE.md) | Native container and cross-document graph | Stable identities, portable paths, snapshot/atomicity/crash/migration | E0.M4 | E0 measured baseline accepted by owner Go |
| [ADR-007](ADR-007-NATIVE-VERSION-RESOLVER.md) | Version publication and Latest compatibility resolver | Pinned/current/ambiguous, historical closure, safe update rollback | E0.M4; E4.M4 implementation | E0 measured baseline accepted by owner Go |
| [ADR-008](ADR-008-SEMANTIC-REVIEW.md) | Semantic tool schemas and proposal Apply | Shared authority, stale base, permission envelopes, replay/rollback | E0.M5 | E0 measured baseline accepted by owner Go |
| [ADR-009](ADR-009-WEBGPU-CAD-PROOF.md) | Browser/daemon/WebGPU CAD selection | Two launch modes, actual GPU, picking geometry correspondence, fallback | E0.M6 | E0 measured baseline accepted by owner Go |
| [ADR-010](ADR-010-EXACT-VECTOR-PROOF.md) | Vector drawings and exact HLR | Independent view/dimension/reference PDF output checks | E0.M6 | E0 measured baseline accepted by owner Go |
| [ADR-011](ADR-011-LOCAL-EXPOSURE-PROOF.md) | Engineering-data external exposure default | Local/restricted/full, audit, offline and permission-denial tests | E0.M5–M6 | E0 measured baseline accepted by owner Go |
| [ADR-012](ADR-012-INTEGRATED-E0-GATE.md) | E0 integrated foundation go/no-go | Entire authoritative sketch→model→mate→drawing→proposed-edit slice | E0.M7 | Owner Go recorded; broad remaining risks tracked |
| [ADR-013](ADR-013-STEP-INTEROPERABILITY.md) | STEP import/export bounded supported subset | Geometry/structure, units, invalid input, source preservation and licensing | E3.M5 | Experimenting / 0.3.11 owner review candidate |
| ADR-014 | Provider/model-supported AI cohorts | Independent vector/raster and hosted/local capability matrix | E2/E5 | Pending |

## Suggested record format

- **Title / status / date / author / owner**.
- **Requirements and milestone dependencies**.
- **Observed problem**, with real fixture/source links and known counterexamples.
- **Alternatives** (including defer or change architecture), measured comparison, license/security implications.
- **Decision and explicit non-goals**.
- **Behavioral and numerical contracts**, error/unsupported responses, operation budgets.
- **Migration/rollback/compatibility effects**, including old documents and external consumers.
- **Evidence:** exact commits, runtime, fixture hashes, commands, measured output, real vs Null/mock distinction.
- **Review outcome:** accept, revise or stop; owner signoff; follow-up changes to master, contracts and traceability.

## Decision precedence

Current explicit product-owner decision and accepted contract > accepted ADR scoped to that implementation choice > exact published upstream interface > proposed design experiments > code convenience. If an accepted ADR conflicts with the master, update the master and dependency/acceptance map in the same reviewed change. Requiring an ADR is **not** a license for coding agents to silently pick a kernel, solver, version-policy or security default.

References: [Master §21](../../MASTER_DESIGN.md#21-risks-experiments-and-architecture-decision-gates), [Axiom Platform product contract](https://github.com/Krozzeo/AxiomPlatform/blob/main/docs/architecture/PRODUCT_CONTRACT.md), [Platform ownership](https://github.com/Krozzeo/AxiomPlatform/blob/main/docs/architecture/OWNERSHIP_MATRIX.md).

[E0 owner Go](E0_OWNER_GO_2026_10_31.json) accepts the measured ADR001–012 baseline and authorizes E1; historical experiment records preserve their original candidate status/results. [ADR016](ADR-016-E1-WORKBENCH.md) is the E1.M1 workbench/navigation review candidate. ADR013/014 and full later capabilities remain pending.

- [ADR021 — Parametric sketch relations, integrated editing and working Undo/Redo](ADR-021-PARAMETRIC-SKETCH-EDITING.md): E1.M3 implementation in progress under the owner request; evidence/review gates pending.

- [ADR022 — Scoped equations and responsive sketch workbench](ADR-022-PARAMETERS-AND-SKETCH-WORKBENCH.md): E1.M4 implementation under the owner request; numerical, UI, hardware and exact install gates, owner acceptance separate.

- [ADR024 — Sketch edit rollback and recovery](ADR-024-SKETCH-EDIT-ROLLBACK-AND-RECOVERY.md): owner-requested E1.M5/0.1.7 corrections, implementation in progress.

- [ADR025 — Sketch interaction, repair and planar support](ADR-025-SKETCH-INTERACTION-AND-PLANAR-SUPPORT.md): owner-requested 0.1.8 work; exact geometry witnesses, atomic Snap and diagnostic/parameter UX; implementation and delivery gates pending.

- [ADR026 - Operation layers and sketch selection](ADR-026-OPERATION-LAYERS-AND-SKETCH-SELECTION.md): owner-requested 0.1.11 refinement, focused numerical/human UI verification; exact delivery and owner acceptance are separate.

- [ADR027 - Extrusion refinement and sketch references](ADR-027-EXTRUSION-REFINEMENT-AND-SKETCH-REFERENCES.md): E1.M5 consolidation, preserving legacy source identities and atomically binding operation depth.

- [ADR028 — Production acceptance and exchange](ADR-028-PRODUCTION-EXCHANGE.md): E3.M6 candidate; native copies, explicit STEP protocols and nominal material/mass.

- [ADR029 — Project workspace](ADR-029-PROJECT-WORKSPACE.md): owner-authorized independent native files, project tabs, branch/version history and component editing context.

- [ADR030 — Native spatial mates](ADR-030-NATIVE-SPATIAL-MATES.md): E4.M2 occurrence-bound analytic relations, DOF, constrained motion and atomic failure.

- [ADR031 — Responsive assembly motion](ADR-031-RESPONSIVE-ASSEMBLY-MOTION.md): E4.M3 constrained pointer projection, native mate preview and shared relation trees.

- [ADR032 — Grouped motion and published components](ADR-032-MOTION-SESSIONS-PUBLISHED-COMPONENTS.md): E4.M4 staged poses, GPU transforms and immutable Latest/Pinned updates.

- [ADR033 — Main series and assembly analysis](ADR-033-SIMPLE-VERSIONS-ASSEMBLY-ANALYSIS.md): owner-approved Main save points, deletion successors, explicit relation decisions and exact physical analysis.

- [ADR034 — Exact measurement and assembly scale](ADR-034-ASSEMBLY-MEASURE-AND-SCALE.md): E4.M6 native witnesses, created-plane support, measured caches/islands and GPU presentation.

- [ADR035 — Drawing sheets and projections](ADR-035-DRAWING-SHEETS-AND-PROJECTIONS.md): version-owned sheets, exact assembly HLR and shared drawing operation UI.

- [ADR036 — Associative drawing annotations](ADR-036-ASSOCIATIVE-DRAWING-ANNOTATIONS.md): exact cuts/details, proven projection references, shared native drafting sketches and vector output.

E5.M3: [ADR-037 — Paper interaction and effective BOM](ADR-037-DRAWING-PRESENTATION-BOM.md), experimental implementation; acceptance remains in exact-commit artifacts.
