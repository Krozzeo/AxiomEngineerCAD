# E5.M3 — Drawing production candidate 0.5.2

Owner requested M2 closure and the [retained corrections](E5_M3_OWNER_CORRECTIONS_2026-12-02.txt) together with M3. Implementation and focused evidence are complete; exact-head complete acceptance and actual public installation are separate delivery gates. Main/stable is unchanged.

## M2 closure

The published 0.5.1 package passed complete acceptance and its primary public M2 path, but a supplemental Drawing-focused reopen exposed competing Model/Sheet builds. The frontend now serializes dispatch and awaits the current compatible build before requesting its full drawing. A full drawing can serve a Model request. Startup/reopen is exercised in the M3 UI scenario; earlier immutable installations remain preserved.

## Added M3 functionality

Table creates an editable paper table with row/column count, widths, heights and cell text. BOM creates a regenerated table of actual effective leaf instances: item, editable code/name/material/notes, authoritative quantity, effective version and policy. Repeated occurrences share one item only for the same document, definition and effective version. Different policies are disclosed; historical assemblies use their retained snapshots. Balloons retain the table/item identity and display an explicit lost-reference warning if that source disappears. SVG/PDF share vector geometry and text; no screenshot substitutes for drawing export.

The current Load Demos entry is **E5.M3 Tables, BOM and Balloons**, containing a bracket assembly, repeated pins and a third spacer definition, BOM and inspection table. Existing user projects and historical regression fixtures are preserved.

## Retained owner corrections

Cancel is bounded and vertically centered. Drawing owns its complete panel, with mouse-centered navigation, F8/middle double-click fit and display-only minimum stroke visibility. Project parts expose exact drawing thumbnails and openable drawing children in both tree and tile views.

Sections infer the cut direction, preview the line, inherit scale, retain orientation and provide background/hatch/title/label/scale/length properties. Their parent markers carry arrowheads and endpoint/translation handles. Detail markers, borders and titles remain associated with the parent; circle borders remain circular and default to double-chain. Labels and annotations retain parent offsets while remaining independently draggable. View alignment uses temporary dashed guides; rotation and exact interference processing are optional.

Dimensions reuse sketch inference, accept one or two references, preview placement and update vector witnesses/leaders during drag. Display overrides, decimal places, pre/post text, symmetric/deviation/limit/basic tolerances and arrow direction change presentation, never source geometry. Notes provide live preview, remembered text and formatting. Center marks offer independent overlength handles and point display; dash phases meet at the center. Hatching properties remain editable.

Geometric annotation has tolerance-frame, datum-feature and datum-target modes with relevant controls and vector symbols. Reference sources: [SOLIDWORKS geometric tolerances](https://help.solidworks.com/2024/english/solidworks/sldworks/c_geometric_tolerance_symbols.htm), [datum features](https://help.solidworks.com/2024/english/SolidWorks/sldworks/t_insert_datum_feature_symbols.htm), [ISO 129-1 presentation principles](https://www.iso.org/standard/64007.html). These are editable drawing annotations; no automatic verification of an ISO GPS specification or manufacturing approval is claimed. Advanced composite GD&T, fit tables and complete standards libraries remain outside this delivery.

## Evidence and review

- Native M2/M3 regressions: quantities, effective versions, retained snapshots, broken balloon links, vector PDF, dimensional display, rotation, section background and strict optional schema.
- Real UI: table/BOM editing, balloons, geometric annotations, properties/toggles, live drag, section handles, Project drawing children, SVG/PDF and saved Drawing-focused close/reopen.
- Complete delivery: Windows/Linux acceptance, independent PDF reader/rasterizer, STEP/performance neighbors and actual public Platform/physical GPU installation on the same frozen source.

Use `npm run verify -- --area drawings` for focused development. Full acceptance is required before immutable experimental publication. Owner acceptance remains separate from technical delivery.

Local development evidence: complete native pass467 cases plus the added nested-effective-version regression; final frozen-head acceptance records the authoritative count. Real focused M2 and M3 paths and independent A3 PDF parsing/rasterization are retained under `.axiom/e5-m3-*`. These are not a replacement for CI or public installation.
