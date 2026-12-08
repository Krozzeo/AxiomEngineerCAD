# E5.M5 Project E — orthographic vector tranche

Project E extends the existing drawing evidence and isolated proposal workflow. With an empty part, it reads the dimensions and both projected views of a rectangular or L-shaped plate with circular through-holes. It compares the two views and the dimensional labels before proposing anything. An unspecified coordinate, notch dimension or unverifiable hole depth produces a clarification. The original SVG stays attached by checksum.

The proposed part has a dimension-driven sketch and native extrusion. Exact reprojection matches the top outline, each bore diameter and center, the front outline and hidden lines against the source. The report is available in proposal review. Applying is a human action. Editing the result is ordinary CAD editing.

Load **E5.M5 Project E — Drawing to Model** in Platform. In **Tools → Review proposals**, download **Project E SVG** and select it as **Orthographic SVG**. Run **Propose model from drawing**, validate and open review before applying. Expect 80 × 56 × 14 mm, a 28 × 20 mm notch, and bore diameters of 8, 10 and 6 mm. In a clean copy, remove one hole-position label from the provided SVG and verify that reconstruction requests it without producing a model. The same drawing can be attached in AI Assistant, using the same exact tools.

The supported input is the tagged Project E SVG profile, illustrated by the shipped example. Older tagged plate SVGs still work. General vector PDF, raster evidence extraction, an independent production drawing corpus and live-provider qualification are outstanding milestone work. The 0.5.10 candidate is the vector tranche of E5.M5, not milestone acceptance.

Sheet remains active when moving between rendered fields. Newly created title-block fields start with their label hidden, and existing templates retain their recorded labels. All field switches reflect their committed state.
