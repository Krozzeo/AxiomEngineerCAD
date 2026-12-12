const MiB=1024*1024;

// Shared budgets for the current in-memory document and exchange formats.
export const NATIVE_DOCUMENT_BYTES=16*MiB;
export const NATIVE_RECOVERY_BYTES=2*NATIVE_DOCUMENT_BYTES+MiB;
export const STEP_IMPORT_BYTES=8*MiB;
export const STEP_EXPORT_BYTES=32*MiB;
export const CAD_IMPORT_REQUEST_BYTES=3*NATIVE_DOCUMENT_BYTES+65536;
export const DRAWING_UPLOAD_BYTES=64*MiB;
export const STEP_COORDINATE_MM=1e6;
export const STEP_TOPOLOGY={solids:1024,faces:65536,edges:131072};
export const REVIEW_DOCUMENT_BYTES=3*MiB;
export const REVIEW_RECORD_BYTES=8*MiB;
export const FEATURE_PATTERN_INSTANCES=1024;
export const MAX_SELECTION_ID=0xffffff;

