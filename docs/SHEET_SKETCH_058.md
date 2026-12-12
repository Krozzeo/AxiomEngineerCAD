# Sheet sketch and drawing-assistant recovery

Title block and frame editing mount the existing Model sketch editor on the Drawing viewport. They share the ribbon, Inspector, Sketch Manager, picking, snap, dragging, constraints, dimension placement, and operation implementation. The paper adapter supplies coordinates, origin and perimeter references, navigation, and draft persistence. Notes and input fields belong to the paper template. Sketch dimensions stay in edit mode, while Sheet Apply commits the template. Undo and Redo in this context edit the template draft.

The assistant records the exact tool diagnosis when work fails. It reconciles rejected repairs against the latest audit of the same sheet after an alternate edit. Resuming a saved repair first checks the current findings locally. The audited PDF remains the printed evidence, and failures of supplemental editor capture are recorded independently.

Template dimensions can use a named parameter or expression when editing. Saved template geometry is used for printing. Inline pattern expressions are evaluated in the draft. Their resolved values are saved with the template geometry. The ordinary Drawing sketch attached to a projected view has its own existing editing path.

Focused checks cover the alternate repair and obsolete-resume sequence, template creation and dimensions, local Undo, export/import and the existing Model sketch tools. Public acceptance requires the exact-commit release workflow and actual Platform discovery and installation.
