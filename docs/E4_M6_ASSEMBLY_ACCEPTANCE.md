# Closure recorded 2026-11-30

Owner closed E4 and authorized E5.M1. E4.M6 / 0.4.7 exact source 46c184d02bd7270dca3a8354c1a07d6bf0a22cad passed Windows/Linux430 native tests each, complete browser/PDF/36 STEP/performance acceptance46428079721 and immutable publication46431944294. Actual public Platform0.1.13 install/activation/launch passed on Chrome158/NVIDIA GTX1650;619 packaged sources matched. Evidence remains outside frozen source at deliverables/Engineer-E4-M6-0.4.7-public-install/validation.json. Prior candidate text below is retained as the historical pre-freeze record; its pending statements are superseded by this closure.

## Original candidate report

# E4.M6 — Assembly acceptance, measurement and scale (0.4.7)

Implementation candidate. Full exact-head Windows/Linux acceptance, immutable publication and actual public physical-GPU installation are required before delivery. Main/stable0.3.13 remains unchanged. Owner request and ADR034 define the additional scope.

## Current editable demo

Load Demos → **E4.M6 Bracket Assembly**. Project includes editable Bracket and Pin, a Bracket Assembly with a nested Pin carrier, three reused Pins and Latest/Pinned bindings. Steel density makes mass/COM complete; intentional contact/interference remains diagnostic. **Scale study — 200 pins** is an additional project file with ten nested racks,200 reused pin solids and one base. Open it from Project; it is not a separate old-release demo. Historical fixtures are regression-only; user projects are never removed.

## Human review

1. Drag a movable pin, Save, then drag again without switching tabs. It must stay at release, and saving must not make the next drag bounce back. Motion sessions remain grouped for Undo.
2. Switch Components → Versions: old tree disappears immediately. Right-click a mate selects it; Disable/Enable shows actual icons. Insert tables put icons left and all Location modes have glyphs.
3. Right-click Pin in Model/Components/Mates → Version (current). Latest comes first, then retained versions. Choose one and compare Parameter Manager; both paths share the same update/repair transaction.
4. Select a component/group and Analysis → Analyze. Initial scope is seeded; clear it to analyze all. Check compact interference/clearance rows, hover and linked component selection. Toggle Display center of mass. Download evidence saves the exact current report; missing density explicitly suppresses an invented total/COM.
5. Analysis → Measure. Pick circle, line, point, planar/curved face or datum and inspect applicable properties. Select a second reference: choose Min/Max, Center to center (circles) or Angle (straight/planar). Two points always show total and XYZ distances. Compare world-frame annotated witnesses while rotating. Values display three decimals; native precision is retained in JSON. Infinite references report unbounded maximum. A bounded query failure is explicit, never a sampled approximate maximum presented as exact.
6. In Pin → Versions create a save point, edit Main's solid and return to Assembly. Latest follows only valid changes; Pinned stays retained. A lost face mate offers disable-or-repair; restoring its source repairs the same identity. Delete an in-use retained version only after its warning; each affected dependency selects its successor and warns once, not again after save/reopen.
7. Open Scale study. Select/hover and move components; compare with the small study. Exact validity remains CPU; independent mate islands and shared sources avoid unrelated recomputation. This200-part fixture is not a claim that every arbitrary dense assembly has identical timing.
8. Create a sketch on a created offset/rotated Reference Plane, reference model edges/circle centers/vertices, dimension or constrain to them. It must behave like principal-plane support. Try geometry far from origin within ±1,000,000 mm. Zoom down to0.0001 mm without clipping the model; zoom-out limit is1e10 mm.

## Automated evidence

Native e4-m6 tests cover exact geometry/properties, certified max including a trimmed sphere, stale/lost selectors,35-solid Analyze,200-part native verification and independent constrained group projection, created-plane external references and large-coordinate solids. Browser assembly-acceptance checks save/drag/menu/Analyze/Measure/downloads; assembly-lifecycle reuses the real version repair/delete/save-reopen oracle; assembly-scale measures presented-frame picking and no full mesh uploads for selection, including actual far-origin micron zoom picking. Focused tests are development evidence; full CI and physical installation remain distinct.

Development measurements on the same local shaft/flange/nested assembly workload: before verification449.54/422.74/418.81 ms; intermediate optimized163.60/18.46/19.87 ms (warm reuse). These are scoped local samples, not a broad benchmark guarantee or measured token savings. A software-GPU201-solid workflow measured100 pick queries median1.955 ms/max7.21 ms and12 selection changes with zero geometry uploads; physical GPU acceptance is still a separate gate. Reproduce current native timings with node scripts/measure-assembly.mjs. Detailed machine/source/run evidence belongs in acceptance artifacts.
