import type { BatchUploadProgress } from "../stores/vaultSession";
import type { UploadStatus } from "../../../shared/types";
const STEP_INDEX: Record<UploadStatus, number> = {
  idle: 0,
  reading: 1,
  hashing: 2,
  encrypting: 3,
  uploading: 4,
  done: 4,
  error: -1,
};
export function progress(uploadStatus: UploadStatus, batchUploadProgress: BatchUploadProgress | null) {
  const activeIndex = STEP_INDEX[uploadStatus];
  const isBatch = Boolean(batchUploadProgress && batchUploadProgress.total > 1);

  let progressPct = 0;
  if (uploadStatus === "done") {
    progressPct = 100;
  } else if (uploadStatus === "error") {
    progressPct = 100;
  } else if (isBatch && batchUploadProgress) {
    const currentIdx = Math.max(0, batchUploadProgress.current - 1);
    const phaseFraction = Math.max(0, activeIndex) / 4;
    progressPct = Math.min(99, Math.round(((currentIdx + phaseFraction) / batchUploadProgress.total) * 100));
  } else if (uploadStatus !== "idle") {
    progressPct = Math.min(100, Math.round((activeIndex / 4) * 100));
  }
  return { isBatch, progressPct };
}
