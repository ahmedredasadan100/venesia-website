import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import {
  closeSync, existsSync, fsyncSync, linkSync, lstatSync, mkdirSync, mkdtempSync,
  openSync, readFileSync, readdirSync, realpathSync, rmSync, writeSync,
} from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

// Filesystem support for existing verification owners, not an execution or
// qualification API. Native qualified orchestration keeps its own lifecycle.
const REPOSITORY_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const runs = new Map();
const handles = new WeakMap();
const scratches = new WeakMap();
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const inside = (parent, child) => child !== parent && !isAbsolute(relative(parent, child))
  && relative(parent, child) !== ".." && !relative(parent, child).startsWith(`..${sep}`);

function safeSegments(value) {
  assert.equal(typeof value, "string", "Evidence path must be a string.");
  assert.ok(value.length > 0 && !/[\x00-\x1f]/u.test(value), "Invalid evidence path.");
  for (const part of value.split(/[\\/]/u).filter(Boolean)) {
    assert.ok(part !== "." && part !== "..", "Evidence path traversal is forbidden.");
    assert.ok(!/[. ]$/u.test(part), "Evidence path aliases are forbidden.");
    assert.ok(!/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/iu.test(part), "Reserved evidence path.");
  }
}

function repository(root = REPOSITORY_ROOT) {
  const directory = resolve(root);
  assert.equal(realpathSync(directory), directory, "Repository root cannot traverse links.");
  assert.ok(lstatSync(directory).isDirectory() && !lstatSync(directory).isSymbolicLink());
  return { directory, evidenceRoot: join(directory, ".tmp-qa") };
}

function inspectDirectories(base, target, create = false) {
  assert.ok(target === base || inside(base, target), "Evidence path escapes its owner.");
  const parts = relative(base, target).split(sep).filter(Boolean);
  let current = base;
  for (const part of [null, ...parts]) {
    if (part !== null) current = join(current, part);
    if (!existsSync(current)) {
      // lstat also detects dangling links that existsSync intentionally ignores.
      try { lstatSync(current); assert.fail("Evidence path is a dangling link."); }
      catch (error) { if (error.code !== "ENOENT") throw error; }
      if (!create) continue;
      mkdirSync(current, { mode: 0o700 });
    }
    const stat = lstatSync(current);
    assert.ok(stat.isDirectory() && !stat.isSymbolicLink(), "Evidence directories cannot be links or files.");
    assert.equal(realpathSync(current), current, "Evidence directory alias is forbidden.");
  }
}

/** Read-only preflight; allocation must still perform the exclusive mkdir. */
export function assertFreshEvidenceDirectory(requested, { root } = {}) {
  const owner = repository(root);
  safeSegments(requested);
  const directory = resolve(owner.directory, requested);
  assert.ok(inside(owner.evidenceRoot, directory), "Run output must be below repository .tmp-qa.");
  const suffix = relative(owner.evidenceRoot, directory);
  assert.ok(!suffix.includes(":"), "Evidence alternate streams are forbidden.");
  inspectDirectories(owner.directory, dirname(directory));
  let exists = false;
  try { lstatSync(directory); exists = true; }
  catch (error) { if (error.code !== "ENOENT") throw error; }
  assert.equal(exists, false, "Evidence output already exists; choose a fresh run directory.");
  return directory;
}

/** root is a repository root; requested is absolute or repository-relative. */
export function allocateEvidenceRun(name, { root, requested } = {}) {
  assert.match(name, /^[a-z][a-z0-9-]{0,95}$/u, "Invalid evidence run name.");
  const owner = repository(root);
  const target = requested === undefined ? null : assertFreshEvidenceDirectory(requested, { root: owner.directory });
  inspectDirectories(owner.directory, target ? dirname(target) : owner.evidenceRoot, true);
  const directory = target ?? mkdtempSync(join(owner.evidenceRoot, `${name}-`));
  if (target) mkdirSync(directory, { mode: 0o700 }); // EEXIST is never adopted.
  inspectDirectories(owner.directory, directory);
  const handle = Object.freeze({ directory, runId: randomUUID(), name, startedAt: new Date().toISOString() });
  const state = { handle, repository: owner.directory, identity: lstatSync(directory) };
  handles.set(handle, state); runs.set(directory, state);
  try {
    writeEvidenceArtifact(handle, "run.json", JSON.stringify({ ...handle,
      entry: process.argv[1] ? relative(owner.directory, resolve(process.argv[1])).replaceAll("\\", "/") : null,
      pid: process.pid,
    }, null, 2) + "\n");
  } catch (error) {
    handles.delete(handle); runs.delete(directory);
    throw error; // Retain any partial allocation; never remove evidence.
  }
  return handle;
}

function ownedRun(runOrDir) {
  const state = typeof runOrDir === "string" ? runs.get(resolve(runOrDir)) : handles.get(runOrDir);
  assert.ok(state, "Evidence output is not allocated by this process.");
  inspectDirectories(state.repository, state.handle.directory);
  const current = lstatSync(state.handle.directory);
  assert.equal(current.dev, state.identity.dev, "Evidence directory identity changed.");
  assert.equal(current.ino, state.identity.ino, "Evidence directory identity changed.");
  return state;
}

/** Complete bytes are published under a new name; partial stages are retained. */
export function writeEvidenceArtifact(runOrDir, name, data) {
  const state = ownedRun(runOrDir);
  safeSegments(name);
  assert.ok(!isAbsolute(name) && !name.includes(":"), "Artifact name must be relative.");
  const path = resolve(state.handle.directory, name);
  assert.ok(inside(state.handle.directory, path), "Artifact escapes its run.");
  assert.ok(typeof data === "string" || Buffer.isBuffer(data) || data instanceof Uint8Array,
    "Evidence data must be text or bytes; serialize the existing receipt explicitly.");
  const bytes = Buffer.from(data), sha256 = digest(bytes);
  inspectDirectories(state.handle.directory, dirname(path), true);
  let exists = false;
  try { lstatSync(path); exists = true; } catch (error) { if (error.code !== "ENOENT") throw error; }
  assert.equal(exists, false, "Evidence artifact already exists; replacement is forbidden.");
  const staging = join(state.handle.directory, ".evidence-staging");
  inspectDirectories(state.handle.directory, staging, true);
  const stage = join(staging, `${randomUUID()}.partial`);
  const fd = openSync(stage, "wx", 0o600);
  let closed = false;
  try {
    for (let offset = 0; offset < bytes.length;) {
      const written = writeSync(fd, bytes, offset, bytes.length - offset);
      assert.ok(written > 0, "Evidence write made no progress.");
      offset += written;
    }
    fsyncSync(fd);
    closeSync(fd); closed = true;
  } catch (error) {
    if (!closed) { try { closeSync(fd); } catch { /* Preserve the original write/close failure. */ } }
    throw error;
  }
  // Do not replace with rename: rename may overwrite a destination. Retaining
  // the staging hardlink avoids a fallible cleanup step after publication.
  linkSync(stage, path);
  return { path, bytes: bytes.length, sha256, runId: state.handle.runId };
}

function registeredFile(file) {
  safeSegments(file);
  const path = resolve(file);
  const state = [...runs.values()].sort((left, right) => right.handle.directory.length - left.handle.directory.length)
    .find(candidate => inside(candidate.handle.directory, path));
  assert.ok(state, "Evidence file has no allocated run ancestor.");
  ownedRun(state.handle);
  inspectDirectories(state.handle.directory, dirname(path));
  let exists = false;
  try { lstatSync(path); exists = true; } catch (error) { if (error.code !== "ENOENT") throw error; }
  assert.equal(exists, false, "Evidence artifact already exists; replacement is forbidden.");
  return { path, state };
}

/** Convenience for existing write-file callers; it cannot adopt arbitrary paths. */
export function writeEvidenceFile(file, data, options) {
  if (options !== undefined) {
    const config = typeof options === "string" ? { encoding: options } : options;
    assert.ok(config && typeof config === "object");
    assert.ok(Object.keys(config).every(key => ["encoding", "flag", "mode"].includes(key)), "Unsupported evidence write option.");
    assert.ok(config.encoding === undefined || ["utf8", "utf-8"].includes(config.encoding));
    assert.ok(config.flag === undefined || config.flag === "wx", "Evidence writes are exclusive.");
    assert.ok(config.mode === undefined || config.mode === 0o600, "Evidence file mode is private.");
  }
  const { path, state } = registeredFile(file);
  return writeEvidenceArtifact(state.handle, relative(state.handle.directory, path), data);
}

/** Preserve the screenshot byte-return contract without delegating file writes. */
export async function captureEvidenceScreenshot(target, { path, ...options }) {
  registeredFile(path); // Fail before capture when its destination is unsafe.
  // Playwright infers type from the path only when no explicit type is given.
  // Preserve that contract while keeping all filesystem writes in this owner.
  if (!options.type) {
    const extension = path.slice(path.lastIndexOf(".") + 1);
    const type = extension === "png" ? "png" : ["jpg", "jpeg", "jpe"].includes(extension) ? "jpeg" : null;
    assert.ok(type, "Screenshot output extension must be png, jpg, jpeg or jpe when type is omitted.");
    options.type = type;
  }
  const bytes = await target.screenshot(options);
  writeEvidenceFile(path, bytes);
  return bytes;
}

/** Scratch is separate from retained evidence and removable only by its handle. */
export function allocateEvidenceScratch(runOrDir, name = "scratch") {
  const state = ownedRun(runOrDir);
  assert.match(name, /^[a-z][a-z0-9-]{0,95}$/u);
  const directory = mkdtempSync(join(state.handle.directory, `${name}-`));
  const marker = Buffer.from(JSON.stringify({ runId: state.handle.runId, scratchId: randomUUID() }) + "\n");
  const handle = Object.freeze({ directory, runId: state.handle.runId });
  writeEvidenceArtifact(state.handle, relative(state.handle.directory, join(directory, ".scratch-owner.json")), marker);
  scratches.set(handle, { state, marker, identity: lstatSync(directory) });
  return handle;
}

export function cleanupEvidenceScratch(handle) {
  const scratch = scratches.get(handle);
  assert.ok(scratch, "Scratch cleanup requires the exact current-process ownership handle.");
  const state = ownedRun(scratch.state.handle);
  assert.ok(inside(state.handle.directory, handle.directory), "Scratch cleanup cannot target evidence or its parent.");
  inspectDirectories(state.handle.directory, handle.directory);
  const current = lstatSync(handle.directory);
  assert.equal(current.dev, scratch.identity.dev); assert.equal(current.ino, scratch.identity.ino);
  assert.deepEqual(readFileSync(join(handle.directory, ".scratch-owner.json")), scratch.marker, "Scratch ownership marker changed.");
  const inspect = directory => {
    for (const entry of readdirSync(directory)) {
      const file = join(directory, entry), stat = lstatSync(file);
      assert.equal(stat.isSymbolicLink(), false, "Scratch cleanup refuses links.");
      assert.equal(realpathSync(file), file, "Scratch cleanup refuses aliases.");
      if (stat.isDirectory()) inspect(file);
    }
  };
  inspect(handle.directory);
  rmSync(handle.directory, { recursive: true, force: false });
  scratches.delete(handle);
  return { status: "PASS", runId: handle.runId, directory: handle.directory };
}
