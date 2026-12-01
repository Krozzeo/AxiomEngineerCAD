# ADR036 — Version-owned drawing annotations and view sketches

Status: implementation; within the owner-approved E5.M2 scope. No new manufacturing
release authority, transmission permission or base native format is introduced.

Extend the optional sheet profile with section/detail view definitions and a typed
feature collection. Actual OCCT cuts and HLR produce sections. Detail crops operate
on exact projected vector paths with the declared projection tolerance. Cut-face
hatching uses even/odd vector clipping so holes remain empty. SVG/PDF use the same
geometry, paper units and annotation values.

Annotation references retain the source view and projected geometry identity;
unresolved, duplicate or incompatible references remain explicit warnings. An
array index is never a topology identity. Semantic reassociation requires proven
source correspondence; arbitrary nearest geometry is not an acceptable remap.
Driving parameter labels must distinguish source values from measured reference
dimensions and must not silently invent model constraints.

Drafting sketches are owned by one view and stored with its drawing/version.
They reuse the M5 sketch data, command validators and actual constraint solver
through a bounded, whitelisted drawing command adapter. This leaves solid-model
features untouched. Existing mirror/pattern/equation Inspectors accept a namespace
so both editing contexts can reuse them without duplicate live panel identities.

Viewport zoom/pan is presentation state. Native sheet bounds, model-space
measurements, export page dimensions and immutable snapshots remain independent.
Layout changes reuse the existing exact projection; new geometry still requires
the kernel and authoritative revision/context checks. PDF export rebuilds against
the current committed revision rather than exporting stale view geometry.

Verification: independent section/hole and PDF oracles, linked updates and explicit
orphan/ambiguity cases, real pointer/keyboard placement/edit/save-reload, preserved
model hashes, cross-platform complete acceptance and actual installed GPU runtime.
