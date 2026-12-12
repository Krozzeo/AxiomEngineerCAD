# E5.M5 Project E — AI drawing-to-model and Reference Bank

## Reconstruct in AI Assistant

1. Open **E5.M5 Project E — Drawing to Model** or a new blank part.
2. Open **AI Assistant** and keep **Share current CAD context with the configured provider** on. Add one or more PDF, SVG or image files through **Attach file**, Ctrl+V in the chat or drag and drop.
3. Ask for a parametric model from the attachments. Confirm the proposed geometry and dimensions, then review the isolated **Preview** before **Apply**. A source that is unclear should prompt for clarification.
4. The exact tagged SVG fixture remains available as **Download Project E SVG** under **Tools → Review proposals**. Use that SVG in the chat. It describes an 80 × 56 × 14 mm plate, a 28 × 20 mm notch and three circular through-holes.

The tagged Project E SVG is parsed with exact local tools. General PDF, image and SVG references use visual page readings with the configured image-capable model. PDF.js renders pages locally and preserves the actual page number and embedded text when present. The provider reads each page once and the chat carries the observations forward. Neither the untrusted file contents nor those observations grant tool authority.

The guided plate route checks each cited measurement against the page reading, requires explicit units and verifies native reprojection against the interpreted dimensions. Visual interpretation of general files still requires human verification against the original. Outside the guided plate profile, the assistant can use the available native CAD tools for an approved interpretation. Live-provider qualification over independent production drawings remains separate from the scripted-provider workflow test.

## Reference Bank

Open **Panels → Reference Bank** or the button inside **Config AI assistant**. Add PDF, SVG or images with **Add drawings**. **Analyze with AI** sends that reference's prepared pages to the configured provider. Edit **Reference notes**, optionally correct the part family and preferences, and click **Save notes**. The files' prepared page evidence and the lightweight notes index are stored locally with the project. New drawing tasks use enabled notes for the model's recognized family plus any general notes.

Notes influence drawing conventions such as view choice, annotation arrangement and section usage. Validated preference fields can also seed paper size, orientation, primary view and section choice. Explicit task choices take precedence. Existing manufacturing geometry and exact drawing checks remain authoritative. More info / AI history records the references and preferences applied.

The experimental version verifies the route from PDF and exact SVG through an isolated proposal, the persistence of editable reference notes, and their use in a new drawing. The existing local diagnostic path still works.
