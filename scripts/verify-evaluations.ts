import { createHash } from "node:crypto";
import { lstat, readdir, readFile } from "node:fs/promises";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { resolveSnapshotInputPath } from "./evaluation-snapshot-inputs.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const evaluationsDirectory = join(root, "docs", "evaluations");
const statePath = join(root, "docs", "state.md");
const featureSlugs: Record<string, string> = {
  F01: "identity",
  F02: "events",
  F03: "ticketing",
  F04: "partner-api",
  F05: "operations",
};
const indexEntryPattern =
  /^\s*-\s+`(docs\/evaluations\/[^`]+)`\s+—\s+snapshot `([a-f0-9]{12})`;\s+SHA-256 `([a-f0-9]{64})`\s*$/gm;
const filenamePattern =
  /^(F0[1-5])-([a-z-]+)-(\d{4}-\d{2}-\d{2})-([a-f0-9]{12})\.md$/;
const snapshotLinePattern =
  /^\s*- Snapshot digest \(SHA-256\): `([a-f0-9]{64})`\s*$/m;
const snapshotManifestAlgorithm =
  "sha256(path + NUL + content + NUL), paths sorted by UTF-8 bytes";

function reportError(message: string): void {
  console.error(`Evaluation verification failed: ${message}`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCanonicalPathList(value: unknown): value is string[] {
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    !value.every((item) => typeof item === "string" && item.length > 0) ||
    new Set(value).size !== value.length
  ) {
    return false;
  }

  const paths = value as string[];
  const sorted = [...paths].sort((left, right) =>
    Buffer.compare(Buffer.from(left, "utf8"), Buffer.from(right, "utf8")),
  );
  return paths.every((item, index) => item === sorted[index]);
}

function isSafeSnapshotInput(inputPath: string): boolean {
  if (
    inputPath.startsWith("/") ||
    inputPath.includes("\\") ||
    inputPath.split("/").some((part) => part === "" || part === "." || part === "..") ||
    inputPath === "docs/state.md" ||
    inputPath.startsWith("docs/evaluations/")
  ) {
    return false;
  }

  const nativePath = inputPath.replaceAll("/", sep);
  return relative(root, resolve(root, nativePath)) === nativePath;
}

async function readSnapshotInput(inputPath: string): Promise<Buffer> {
  let currentPath = root;
  let lastStat: Awaited<ReturnType<typeof lstat>> | undefined;
  const parts = inputPath.split("/");

  for (const [index, part] of parts.entries()) {
    currentPath = join(currentPath, part);
    lastStat = await lstat(currentPath);
    if (lastStat.isSymbolicLink()) {
      throw new Error("symbolic links are not allowed");
    }
    if (index < parts.length - 1 && !lastStat.isDirectory()) {
      throw new Error("a parent path component is not a directory");
    }
  }

  if (!lastStat?.isFile()) {
    throw new Error("input is not a regular file");
  }
  return readFile(currentPath);
}

async function verifySnapshotManifest(
  content: Buffer,
  reportPath: string,
  expectedDigest: string,
  addError: (message: string) => void,
): Promise<void> {
  const reportText = content.toString("utf8");
  const markerCount = [...reportText.matchAll(/```snapshot-manifest/g)].length;
  if (markerCount === 0) return;
  if (markerCount !== 1) {
    addError(`snapshot manifest must appear exactly once: ${reportPath}`);
    return;
  }

  const block = reportText.match(
    /^```snapshot-manifest\r?\n([\s\S]*?)\r?\n```\s*$/m,
  );
  if (!block) {
    addError(`snapshot manifest block is malformed: ${reportPath}`);
    return;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(block[1]);
  } catch {
    addError(`snapshot manifest is not valid JSON: ${reportPath}`);
    return;
  }
  if (!isRecord(parsed)) {
    addError(`snapshot manifest must be a JSON object: ${reportPath}`);
    return;
  }

  const allowedKeys = new Set(["version", "algorithm", "inputs", "exclusions"]);
  const hasOnlyKnownKeys = Object.keys(parsed).every((key) => allowedKeys.has(key));
  if (
    !hasOnlyKnownKeys ||
    parsed.version !== 1 ||
    parsed.algorithm !== snapshotManifestAlgorithm ||
    !isCanonicalPathList(parsed.inputs) ||
    !isCanonicalPathList(parsed.exclusions)
  ) {
    addError(`snapshot manifest schema or canonical ordering is invalid: ${reportPath}`);
    return;
  }

  const inputs = parsed.inputs;
  const exclusions = parsed.exclusions;
  if (inputs.some((inputPath) => !isSafeSnapshotInput(inputPath))) {
    addError(`snapshot manifest contains an unsafe or self-referential input: ${reportPath}`);
    return;
  }
  if (inputs.some((inputPath) => exclusions.includes(inputPath))) {
    addError(`snapshot manifest input is also excluded: ${reportPath}`);
    return;
  }

  const hash = createHash("sha256");
  try {
    for (const inputPath of inputs) {
      const sourcePath = resolveSnapshotInputPath(inputPath, reportPath, expectedDigest);
      if (!isSafeSnapshotInput(sourcePath)) {
        throw new Error("resolved snapshot input is unsafe");
      }
      hash.update(inputPath, "utf8").update("\0");
      hash.update(await readSnapshotInput(sourcePath)).update("\0");
    }
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    addError(`cannot read a snapshot input for ${reportPath}: ${detail}`);
    return;
  }

  if (hash.digest("hex") !== expectedDigest) {
    addError(`snapshot input digest mismatch: ${reportPath}`);
  }
}

async function listMarkdownFiles(
  directory: string,
  errors: string[],
): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await listMarkdownFiles(path, errors)));
    } else if (entry.isFile() && entry.name.endsWith(".md")) {
      files.push(path);
    } else if (entry.isSymbolicLink()) {
      errors.push(`symlink is not allowed in docs/evaluations: ${relative(root, path)}`);
    }
  }

  return files;
}

async function verify(): Promise<void> {
  const errors: string[] = [];
  const addError = (message: string): void => {
    errors.push(message);
  };
  let state: string;
  try {
    state = await readFile(statePath, "utf8");
  } catch {
    reportError("cannot read docs/state.md");
    process.exitCode = 1;
    return;
  }

  const indexed = new Map<string, { snapshot: string; contentHash: string }>();
  for (const match of state.matchAll(indexEntryPattern)) {
    const [, reportPath, snapshot, contentHash] = match;
    if (indexed.has(reportPath)) {
      addError(`duplicate index path: ${reportPath}`);
      continue;
    }

    const relativePath = reportPath.replaceAll("/", sep);
    if (
      !reportPath.startsWith("docs/evaluations/") ||
      relative(root, resolve(root, relativePath)) !== relativePath
    ) {
      addError(`path escapes docs/evaluations: ${reportPath}`);
      continue;
    }

    const filename = reportPath.slice("docs/evaluations/".length);
    const filenameMatch = filenamePattern.exec(filename);
    if (!filenameMatch) {
      addError(`invalid report filename: ${reportPath}`);
      continue;
    }

    const [, featureId, slug, date, filenameSnapshot] = filenameMatch;
    if (featureSlugs[featureId] !== slug) {
      addError(`unexpected feature slug in report filename: ${reportPath}`);
      continue;
    }
    const parsedDate = new Date(`${date}T00:00:00.000Z`);
    if (
      Number.isNaN(parsedDate.valueOf()) ||
      parsedDate.toISOString().slice(0, 10) !== date
    ) {
      addError(`invalid report date in filename: ${reportPath}`);
      continue;
    }
    if (filenameSnapshot !== snapshot) {
      addError(`snapshot digest does not match filename: ${reportPath}`);
      continue;
    }

    indexed.set(reportPath, { snapshot, contentHash });
  }

  let reportPaths: string[];
  try {
    reportPaths = await listMarkdownFiles(evaluationsDirectory, errors);
  } catch {
    reportError("docs/evaluations does not exist or cannot be read");
    process.exitCode = 1;
    return;
  }

  const indexedFeatureIds = new Set<string>();
  for (const [reportPath, entry] of indexed) {
    const absolutePath = resolve(root, reportPath.replaceAll("/", sep));
    let content: Buffer;
    try {
      content = await readFile(absolutePath);
    } catch {
      addError(`indexed report does not exist or cannot be read: ${reportPath}`);
      continue;
    }

    const actualHash = createHash("sha256").update(content).digest("hex");
    if (actualHash !== entry.contentHash) {
      addError(`content SHA-256 mismatch: ${reportPath}`);
    }

    const snapshotLine = content.toString("utf8").match(snapshotLinePattern);
    if (!snapshotLine || snapshotLine[1].slice(0, 12) !== entry.snapshot) {
      addError(`snapshot digest is missing or mismatched in report: ${reportPath}`);
      continue;
    }
    await verifySnapshotManifest(content, reportPath, snapshotLine[1], addError);

    const feature = filenamePattern.exec(reportPath.slice("docs/evaluations/".length));
    if (feature) indexedFeatureIds.add(feature[1]);
  }

  const indexedPaths = new Set(indexed.keys());
  for (const absolutePath of reportPaths) {
    const reportPath = relative(root, absolutePath).split(sep).join("/");
    if (!indexedPaths.has(reportPath)) {
      addError(`Markdown report is not indexed in docs/state.md: ${reportPath}`);
    }
  }

  for (const featureId of Object.keys(featureSlugs)) {
    if (!indexedFeatureIds.has(featureId)) {
      addError(`no indexed evaluation report for ${featureId}`);
    }
  }

  if (errors.length > 0) {
    for (const error of errors) reportError(error);
    process.exitCode = 1;
    return;
  }

  console.log(`Verified ${indexed.size} indexed evaluation report(s) and their SHA-256 hashes.`);
}

void verify().catch((error: unknown) => {
  reportError(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
