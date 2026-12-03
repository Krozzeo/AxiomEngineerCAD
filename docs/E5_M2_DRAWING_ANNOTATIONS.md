# E5.M2 — Sections, annotations and drawing interaction

Candidate **0.5.1**, branch `engineer/e5-m2-drawing-annotations`. Implementation and focused verification are complete; frozen-head CI/publication/public installation gates remain mandatory. No M2 owner acceptance or stable promotion is implied.

## Scope

Exact OCCT sections cut the retained part/assembly B-Rep; cut-face hatching preserves voids. Details crop projected vector paths within the declared0.005 mm curve tolerance. Shared letters identify cuts/details and source regions. Source-point anchors follow proven projection identities; missing anchors fail explicitly.

Smart/explicit horizontal, vertical, distance, radius, diameter, cylinder, arc-length, angle and proven native-chamfer dimensions use model units independently of paper scale. Smart placement reuses sketch dimension intent. A measured value cannot silently change geometry: choose its actual source parameter to edit a driver, or edit the source sketch. Linked labels flag a mismatch rather than falsely advertising a different measurement. Lost/ambiguous sources warn without nearest-edge remapping. Ordinary projected paths without proven source correspondence remain usable at the current geometry, but later edits can require repair.

Notes have editable text, position and optional leaders. Center marks support individual, linear and circular patterns; axis paths handle opposite edge directions and concentric arcs. Hatching/fill accepts closed vector boundaries or a closed projected region, including nested holes. Open/ambiguous boundaries require explicit boundary selection. All drawing output remains vector.

A view-owned sketch reuses the M5 entity schema, commands, constraints and solver plus the existing mirror/pattern/equation Inspectors. It supports the Sketch ribbon primitives, constrained drag, dimensions, split, freehand trim, mirror/patterns, equation curves and associative Convert Entities. Projection helpers remain hidden in exports. Local copies preserve links through native relations. Source edits refresh/solve a read-only copy; they never mutate the solid model or committed data during export. Equation curves reopen by double-click; interpolating spline spans share native continuity relations.

Owner corrections are retained in [the request](E5_M2_OWNER_CORRECTIONS_2026-12-01.txt): common Cancel/Escape/Inspector ownership, retained-version component Open, Version last, compact Analyze, draggable Measure labels, analytic axis-center measurement, Drawing navigation/selection/delete/empty-sheet/export/icons and document switching. Drawing-only saves send bounded sheet patches. Unchanged model verification and exact projection caches avoid unnecessary model regeneration; model/source/version changes invalidate reuse.

## Demo review

1. Load **E5.M2 Sections and Annotations**. Open the bracket assembly and Drawing. Existing Front/Top/Right/isometric views and seeded note/diameter/center mark provide source geometry. Wheel zooms around the pointer; middle drag pans. Blank click deselects. Drag a view near another for alignment; Ctrl disables snapping.
2. Start **Section view**, choose Front from Drawing Manager, click the cut position and place the exact preview. Change horizontal/vertical cut or scale in the Inspector before placement. Select the resulting view to change name/scale/hidden lines/cut position/direction. Verify material hatch and actual voids.
3. Start **Detail**, choose a source view, select circular/rectangular region, define its two points and place the preview. Cut/detail letters share one sequence. Region coordinates remain editable in the view Inspector.
4. Use **Smart Dimension** or a specific dimension mode. Pick actual edges/endpoints/centers, then click the label location; Ctrl adds another reference. Place horizontal/vertical labels above/beside a diagonal edge to exercise shared inference. Move labels by drag. Select a dimension to inspect/edit its actual driver or reference setting.
5. **Notes**: type text, click to place, or drag from a target for a leader. **Center line**: select circular or linear references, choose a mode, Apply. **Hatching**: select closed boundary edges or click an enclosed projected region, adjust angle/spacing/width or Solid fill, then Apply. Verify bore openings remain empty.
6. Double-click a view or use its context menu → **Edit sketch**. Use Sketch tools; lines/circles/rectangles reuse native constraints. Convert Entities selects projected geometry and Apply creates linked ordinary geometry. Splines accept multiple points and Enter/double-click/Finish spline. Mirror/pattern/equation use the established construction Inspectors. Exit restores Drawing. The solid feature tree must remain unchanged.
7. Select a view/feature/sheet and use Delete or context menu. Deleting a source removes its dependent annotations/views. New Sheet appears on blank Manager/sheet context only. Save/reopen, switch parts with Drawing focused, resize the paper and inspect content outside the page.
8. **Export SVG** exports the active sheet, below Download vector PDF. PDF prepares the current revision and exports physical sheet sizes, independent of viewport zoom. No manufacturing-release approval is inferred from export.
9. In Model/Components/Mates, component **Open** is second and opens its retained assembly version; Version is last. Measure cylinder/cone center mode uses analytic axes. Drag a Measure label: its leader follows without changing the document revision. Analyze rows are compact; Escape/common Cancel closes the operation.

## Verification and limits

Focused evidence includes18 M2 native cases; shared command/native/sketch/extrusion/Measure neighbors (85 tests); real Drawing navigation, cut/detail/annotations, Convert/spline, region hatch, SVG/PDF/save-reload and assembly operation paths. Exact final workflow and installation evidence are attached to the accepted candidate, not invented here.

M2 supports straight cutting planes, circular/rectangular details and analytic projected sketch references (points, lines, circles/arcs). Arbitrary exact projected splines can be dimension/annotation paths where meaningful; conversion does not approximate an unsupported analytic reference. Offset/aligned/stepped/broken sections, general broken views, GD&T and manufacturing release workflows are not claimed. Tables/BOM/balloons belong to M3. Exact topology/solving remains CPU double precision; WebGPU handles display and presentation.
