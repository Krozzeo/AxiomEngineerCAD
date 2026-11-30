# E5.M1 — Sheets, views and presentation

Owner closed E4 and authorized E5.M1 on 2026-11-30. The owner confirmed that the existing milestone division remains: M1 sheets/views, M2 sections/details/dimensions/notes/hatching/centerlines and drawing-view sketches, M3 tables/BOM/balloons. Full original notes: [owner requirements](E5_OWNER_DRAWING_NOTES_2026-11-30.txt). Nothing in the remaining notes is cancelled.

## Current implementation, not delivery evidence

Independent native sheets live in the owning document graph and are retained with that specific Main/version snapshot. Legacy E2 layouts keep their original schema and emitter. The E5 profile adds A0–A4/landscape/custom sizes, editable title block, six orthographic orientations, isometric/custom cameras, per-view A:B scale, hidden lines, borders and projected-view provenance. Exact OCCT HLR runs on the placed B-Rep compound for both parts and assemblies. Curved HLR paths are adaptively vectorized with declared 0.005 mm model-space tolerance, never reconstructed from display triangles. Caches use full source geometry content and projection basis, excluding presentation-only layout. PDF pages preserve each sheet's dimensions and remain vector.

Drawing Manager, automatic Drawing/Model focus restoration, independent sheet navigation, hover/selection and Inspector properties share the existing tree/operation UI mechanics. Insert View has a real WebGPU model camera. Preview queries are ReadOnly worker jobs. Placing a view starts Project View; projected placement remains open. First-angle is the default; existing projected orientations remain fixed when the document preference changes.

## Required validation before delivery

Focused native tests must cover invalid/cyclic views, multiple sheets, version isolation, independent PDF page dimensions and projected/custom geometry. Real browser scenario must cover creation, Inspector edits, previews/placement, Manager linkage, custom navigation, save/reopen and part/assembly model-version association. Register impact rules and current E5 demo. Complete exact-head Windows/Linux CI, immutable experimental publication and actual public Platform install/launch with physical GPU remain mandatory. No accepted E5 release exists yet.

## Deferred by owner-confirmed milestone split

M2 owns sections/details, geometric picking and associated annotations, drawing-view sketch editing; M3 owns tables/BOM/balloons and production PDF maturity. M4/M5 retain the approved AI drawing/model workflows. These are not claimed implemented by this M1.

## Demo review route

Install the experimental0.5.0 when its release gates finish, then Load Demos → E5.M1 Drawing Sheets. Open Bracket Assembly and Panels → Drawing to inspect the seeded A3 sheet; Bracket has its own independent drawing. Hover/select views in canvas and Drawing Manager, edit A:B scale/hidden lines/borders/position in Inspector, and select Sheet 1 to edit ISO/custom format/title block. Create → New Drawing adds another independent sheet. Insert View chooses orientation/scale and follows the mouse; click starts Project View, whose Auto placement aligns to the base and respects the default first-angle convention. Custom uses a real model GPU camera with middle orbit, modified middle pan, wheel zoom, axis controls and F8/double-middle alignment before Set View. Escape cancels placement. Double-click Manager sheets or use the sheet tabs to switch; save/reload retains sheets. Document properties → Drawing changes the convention for future projections; existing projected orientations stay fixed. Download vector PDF exports all sheets with their individual sizes.

M1 contains views and presentation; it does not claim complete manufacturing dimensions or BOM. Those remain the explicitly confirmed M2/M3 deliveries.

Focused evidence currently includes eight native E5 tests, the real assembly UI scenario (including custom camera and save/reload), and independent pypdf/PDFium size/vector/raster checks. The full native development run passed436 tests before the added demo case; exact frozen CI must include the resulting438. Full local browser and delivery gates are still pending.

The complete local browser run reached the new E5 scenario successfully but later observed an intermittent held-acknowledgement extrusion-cancel status wait in the historical sketch navigation scenario. The same complete affected sketch-interaction scenario then passed in isolation. Final focused Drawing + legacy exact-PDF neighbor scenarios passed with no page errors. Do not relabel the failed wide run as a full acceptance pass; exact-head complete Windows/Linux acceptance remains the publication gate.

Candidate9b04ae9 exact-head CI passed438 native tests on both OSes. Linux's historical E4.M6 drag test failed its own visible-Pin precondition on the second drag: the positive first displacement buried the smaller retained pin in the deliberately overlapping root pin. The saved CI screenshot and stack identify this exact case. Move the fixture away instead of into the occluder, retaining both CPU/GPU hit agreement, two real pointer drags, staging/revision/Save assertions. The full affected assembly-acceptance UI scenario passes locally after this fixture correction. Superseded CI is not acceptance for the updated candidate.

Candidate24e6d52 still failed Linux's second visible-face lookup; changing drag direction alone was insufficient, and its screenshot shows the moved cylinder still visible. Replace the fixed interior-point assumption with actual displayed-triangle interior probes, require face-kind plus the same CPU/GPU occurrence agreement, and retain bounded hit/frame diagnostics. The focused harness can reproduce the complete-suite1440x960 viewport. All three boundary scenarios (assembly-acceptance, drawing-sheets, reconstruction) passed at that viewport locally. CI now runs this small boundary set before the unchanged complete browser corpus for faster platform-specific diagnosis.

The same candidate exposed a real Windows legacy-viewer regression: reconstructed E2 SVG-source documents have no retained layout record, so the new blank-sheet route did not build their historical automatic drawing. Preserve automatic viewing for explicit legacy workspaces or the recognized e2-m4-orthographic-svg source translator, alongside retained E2 layouts/proposals. Modern new documents still start without a sheet. The complete reconstruction UI, including its real PDF download, passes after this correction.
