# ADR035 — Version-owned drawing sheets and exact projections

Status: implementing owner-authorized E5.M1; milestone division confirmed 2026-11-30.

E4.M6 delivery passed exact-head acceptance and physical-GPU public installation; the owner closed E4. The E2 automatic A4/single-extrusion layout cannot represent independent views or assembly sheets. Add an optional E5 drawing profile alongside the legacy profile. Each sheet is a native graph item, so existing immutable version snapshots preserve its contents independently; do not create a global shared drawing outside the owning document/version.

Use exact OCCT HLR over placed source B-Reps. Layout edits and preview queries reuse a bounded content-addressed projection cache. Custom cameras persist orthonormal world axes, projected views persist their parent and convention. HLR curve output is vector with an explicit adaptive model-space tolerance. Existing authorization, revisions, worker cancellation, verified command persistence and human AI Apply remain authoritative.

Full owner notes are retained in docs/E5_OWNER_DRAWING_NOTES_2026-11-30.txt. M1 establishes sheets/views, M2 adds associated drawing geometry/annotations/sketches, M3 adds tables/BOM/balloons. No scope expansion or reduction beyond the owner's confirmed staging is inferred.

Model and Inspector reuse the same GPU renderer, CAD orbit/pan/zoom math and extracted camera triad (including generous arrow/letter hit targets). Mini-camera keyboard handling is isolated from Model. View layout origins are paper centers; projected vector geometry retains its model-space projection origin, so models far from the absolute origin still place under the pointer. Preview query receipts carry artifact identity/hash; geometry is retrieved through bounded authenticated byte pages rather than increasing global AI response budgets. Source/hash/proposal checks reject stale page reads.
