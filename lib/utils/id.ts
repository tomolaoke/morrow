/**
 * Identifier generation.
 *
 * Ids are generated on the client, so they must be collision-safe without a
 * central authority. crypto.randomUUID is used where available.
 */

export function createId(prefix: string): string {
  const unique =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : fallbackId();
  return `${prefix}_${unique}`;
}

/**
 * Used only where randomUUID is missing (older Safari, insecure contexts).
 * Timestamp prefix keeps ids roughly sortable and reduces collision odds.
 */
function fallbackId(): string {
  const random = Math.random().toString(36).slice(2, 10);
  return `${Date.now().toString(36)}${random}`;
}

export const newSourceId = () => createId("src");
export const newCommitmentId = () => createId("cmt");
export const newMessageId = () => createId("msg");
export const newWorkflowId = () => createId("wfl");
