import assert from "node:assert/strict";
import test from "node:test";
import {
  archivedPrdSnapshotPath,
  resolveSnapshotInputPath,
} from "../../scripts/evaluation-snapshot-inputs.js";

const historicalReports = [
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
] as const;

test("only the six known historical PRD inputs resolve to the archived bytes", () => {
  for (const [reportPath, digest] of historicalReports) {
    assert.equal(
      resolveSnapshotInputPath("docs/PRD.md", reportPath, digest),
      archivedPrdSnapshotPath,
    );
    assert.equal(
      resolveSnapshotInputPath("tests/integration/platform.test.ts", reportPath, digest),
      "tests/integration/platform.test.ts",
    );
  }
});

test("new reports, other inputs, and altered historical digests use the checkout", () => {
  const [historicalReport, historicalDigest] = historicalReports[0];

  assert.equal(
    resolveSnapshotInputPath(
      "docs/PRD.md",
      "docs/evaluations/F01-identity-2026-12-23-0123456789ab.md",
      historicalDigest,
    ),
    "docs/PRD.md",
  );
  assert.equal(
    resolveSnapshotInputPath(
      "docs/PRD.md",
      historicalReport,
      `${historicalDigest.slice(0, -1)}0`,
    ),
    "docs/PRD.md",
  );
});
