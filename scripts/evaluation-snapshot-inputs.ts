const historicalSnapshotDigests = new Map<string, string>([
  [
    "docs/evaluations/F01-identity-2026-12-22-0f26c1dc6793.md",
    "0f26c1dc6793f0de62b98238e0a868508be3c50b998c541a8ccf5210c81587c4",
  ],
  [
    "docs/evaluations/F02-events-2026-12-22-76c82c1e142a.md",
    "76c82c1e142ac2f163c03e8f02bffe375700aa345f77f8171ebd4f0814d4422d",
  ],
  [
    "docs/evaluations/F03-ticketing-2026-12-22-1f54a5c21807.md",
    "1f54a5c21807e1632802965fbcce476aab68ad8889e53a094e8e36e2ef481a09",
  ],
  [
    "docs/evaluations/F04-partner-api-2026-12-22-74809f008640.md",
    "74809f0086403f28c852585aa7554d6bac0d3cc1b28374b56ab9dde1219026ae",
  ],
  [
    "docs/evaluations/F05-operations-2026-12-22-1aee91c21fbe.md",
    "1aee91c21fbe71977aaa6f2bfe0c10ccd904dc71264015f7fa04d40c4782e7cf",
  ],
  [
    "docs/evaluations/F01-identity-2026-12-22-b00d72ee6228.md",
    "b00d72ee62285cfbbb6a51a0ce645e22e3b40f96dc39cc9a68f57235fa5f84ad",
  ],
]);

export const archivedSnapshotRoot = "docs/evaluation-snapshots/2026-12-22";
export const archivedPrdSnapshotPath =
  "docs/evaluation-snapshots/PRD-before-correction-2026-12-22.txt";

export function resolveSnapshotInputPath(
  inputPath: string,
  reportPath: string,
  expectedDigest: string,
): string {
  if (historicalSnapshotDigests.get(reportPath) === expectedDigest) {
    if (inputPath === "docs/PRD.md") return archivedPrdSnapshotPath;
    return `${archivedSnapshotRoot}/${inputPath}`;
  }

  return inputPath;
}
