import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import * as path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import vm from "node:vm";
import ts from "typescript";
import { verifyPageAssignmentQueryRuntime } from "./fixtures/page-block-performance-harness.mjs";
import { createSharedAtomicActionHarness } from "./fixtures/shared-atomic-action-harness.mjs";
import {
  allocateEvidenceRun, allocateEvidenceScratch, assertFreshEvidenceDirectory,
  cleanupEvidenceScratch, captureEvidenceScreenshot, writeEvidenceArtifact, writeEvidenceFile,
} from "./lib/verification-evidence.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
assert.ok(args.length === 0 || (args.length === 1 && args[0].startsWith("--output-dir=")), "Unknown evidence safety arguments.");
const run = allocateEvidenceRun("verification-evidence", { root, requested: args[0]?.slice("--output-dir=".length) });
const cases = [];
let screenshotFormatProof;
const check = (name, proof) => { proof(); cases.push(name); };
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const ownerPath = join(root, "scripts/lib/verification-evidence.mjs");
const ownerSource = fs.readFileSync(ownerPath, "utf8");
const storyPath = join(root, "scripts/qa-home-story-presentation.mjs");
const storySource = fs.readFileSync(storyPath, "utf8");
const adoptionPath = join(root, "scripts/qa-admin-adoption-journeys.mjs");
const adoptionSource = fs.readFileSync(adoptionPath, "utf8");
const replayPath = join(root, "scripts/verify-admin-core-form-permission-replay.mjs");
const historic = join(root, ".tmp-qa/core-final-closure/form-permission-replay-controls.json");
const historicBefore = fs.existsSync(historic) ? hash(fs.readFileSync(historic)) : null;

// Both harnesses must reject an occupied output before loading browser/runtime
// ports. Keep this adoption proof at the existing evidence-safety owner.
for (const requested of [run.directory, join(root, ".tmp-qa")]) {
  const receipt = hash(fs.readFileSync(join(run.directory, "run.json")));
  const ports = globalThis.__sharedAtomicPorts;
  await assert.rejects(() => verifyPageAssignmentQueryRuntime(root, requested), /already exists|below repository/u);
  await assert.rejects(() => createSharedAtomicActionHarness(requested), /already exists|below repository/u);
  assert.equal(globalThis.__sharedAtomicPorts, ports);
  assert.equal(hash(fs.readFileSync(join(run.directory, "run.json"))), receipt);
  cases.push("fixture harnesses reject occupied or root evidence output before browser/action ports: " + path.basename(requested));
}

// Controlled failure ports exist only in this test. The actual helper has no
// bypass/fault option and no dependency on this loader or on a test runner.
function controlledOwner(overrides) {
  const code = ts.transpileModule(ownerSource.replaceAll("import.meta.url", "__ownerUrl"), {
    fileName: "verification-evidence.fixture.ts", compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const loadedModule = { exports: {} }, require = createRequire(import.meta.url);
  vm.runInNewContext(code, { module: loadedModule, exports: loadedModule.exports, Buffer,
    process: { argv: process.argv, pid: process.pid }, __ownerUrl: pathToFileURL(ownerPath).href,
    require(specifier) {
      assert.ok(["node:assert/strict", "node:crypto", "node:fs", "node:path", "node:url"].includes(specifier), "Unexpected evidence-owner dependency.");
      return specifier === "node:fs" ? { ...fs, ...overrides } : require(specifier);
    },
  }, { filename: ownerPath });
  return loadedModule.exports;
}

check("fresh run identity and immutable raw receipt schema", () => {
  const payload = '{"status":"PASS","checks":["unchanged"]}\n';
  const result = writeEvidenceArtifact(run.directory, "receipt-schema.json", payload);
  assert.equal(fs.readFileSync(result.path, "utf8"), payload);
  assert.equal(result.sha256, hash(Buffer.from(payload)));
  assert.equal(result.runId, run.runId);
  assert.equal(JSON.parse(fs.readFileSync(join(run.directory, "run.json"), "utf8")).runId, run.runId);
});

check("artifact, directory and explicit-file collisions preserve original bytes", () => {
  const file = join(run.directory, "collision.json");
  writeEvidenceFile(file, "original", "utf8");
  assert.throws(() => writeEvidenceFile(file, "replacement"), /already exists/u);
  assert.equal(fs.readFileSync(file, "utf8"), "original");
  assert.throws(() => allocateEvidenceRun("collision", { root, requested: run.directory }), /already exists/u);
  assert.throws(() => writeEvidenceFile(file, "replacement", { flag: "w" }), /exclusive/u);
  assert.throws(() => writeEvidenceArtifact(join(root, ".tmp-qa"), "foreign.json", "bad"), /not allocated/u);
});

check("read-only path preflight rejects traversal, aliases and foreign targets", () => {
  for (const name of ["../outside", "nested/../outside", "file.json:stream", "CON", "file. "]) {
    assert.throws(() => writeEvidenceArtifact(run, name, "bad"));
  }
  assert.throws(() => assertFreshEvidenceDirectory(join(root, "foreign-output"), { root }), /below repository/u);
  const future = join(run.directory, "new-parents", "new-run");
  assert.equal(assertFreshEvidenceDirectory(future, { root }), future);
  assert.equal(fs.existsSync(dirname(future)), false, "Preflight cannot allocate missing parents.");
  const nested = allocateEvidenceRun("nested", { root, requested: future });
  const result = writeEvidenceFile(join(nested.directory, "nested.json"), "nested");
  assert.equal(result.runId, nested.runId, "Full-path writer uses the most specific registered run.");
});

for (const fault of ["write", "zero-write", "fsync", "close", "link"]) {
  check(`${fault} failure cannot publish terminal PASS and retains the original failure`, () => {
    let armed = false;
    const injected = new Error(`injected-${fault}`);
    const owner = controlledOwner({
      writeSync(fd, buffer, offset, length) {
        if (armed && fault === "write") { fs.writeSync(fd, buffer, offset, Math.min(5, length)); throw injected; }
        if (armed && fault === "zero-write") return 0;
        return fs.writeSync(fd, buffer, offset, length);
      },
      fsyncSync(fd) { if (armed && fault === "fsync") throw injected; return fs.fsyncSync(fd); },
      closeSync(fd) { fs.closeSync(fd); if (armed && fault === "close") throw injected; },
      linkSync(from, to) { if (armed && fault === "link") throw injected; return fs.linkSync(from, to); },
    });
    const child = owner.allocateEvidenceRun(`fault-${fault}`, { root, requested: join(run.directory, `fault-${fault}`) });
    armed = true;
    assert.throws(() => owner.writeEvidenceArtifact(child, "result.json", '{"status":"PASS"}\n'),
      error => fault === "zero-write" ? /no progress/u.test(error.message) : error === injected);
    assert.equal(fs.existsSync(join(child.directory, "result.json")), false);
    assert.ok(fs.readdirSync(join(child.directory, ".evidence-staging")).length >= 2, "Metadata and failed stages remain inspectable.");
  });
}

check("publication race refuses a newly occupied name without truncation", () => {
  let armed = false;
  const owner = controlledOwner({ linkSync(from, to) {
    if (armed) fs.writeFileSync(to, "concurrent-owner", { flag: "wx" });
    return fs.linkSync(from, to);
  } });
  const child = owner.allocateEvidenceRun("publish-race", { root, requested: join(run.directory, "publish-race") });
  armed = true;
  assert.throws(() => owner.writeEvidenceArtifact(child, "result.json", '{"status":"PASS"}\n'), error => error.code === "EEXIST");
  assert.equal(fs.readFileSync(join(child.directory, "result.json"), "utf8"), "concurrent-owner");
});

check("cleanup requires exact scratch ownership and preserves evidence and siblings", () => {
  assert.throws(() => allocateEvidenceScratch({ directory: run.directory, runId: run.runId }), /not allocated/u);
  assert.throws(() => allocateEvidenceScratch(run, "../foreign"), /Invalid|match/u);
  const scratch = allocateEvidenceScratch(run);
  const sentinel = writeEvidenceArtifact(run, "cleanup-sentinel.txt", "keep");
  try {
    fs.writeFileSync(join(scratch.directory, "temporary.bin"), "temporary", { flag: "wx" });
    for (const directory of [scratch.directory, run.directory, dirname(run.directory), dirname(historic)]) {
      assert.throws(() => cleanupEvidenceScratch({ directory, runId: run.runId }), /exact current-process/u);
    }
    assert.equal(fs.readFileSync(sentinel.path, "utf8"), "keep");
  } finally { cleanupEvidenceScratch(scratch); }
  assert.equal(fs.existsSync(scratch.directory), false);
  assert.equal(fs.readFileSync(sentinel.path, "utf8"), "keep");
});

check("linked write paths and linked cleanup descendants are rejected", () => {
  const scratch = allocateEvidenceScratch(run, "link-case");
  const sibling = allocateEvidenceScratch(run, "link-target");
  const alias = join(scratch.directory, "escape");
  try {
    fs.writeFileSync(join(sibling.directory, "sentinel.txt"), "foreign-sentinel", { flag: "wx" });
    fs.symlinkSync(sibling.directory, alias, "junction");
    assert.throws(() => writeEvidenceArtifact(run, `${relativeToRun(scratch.directory)}/escape/new.txt`, "bad"), /links|alias/u);
    assert.throws(() => cleanupEvidenceScratch(scratch), /links/u);
    assert.equal(fs.readFileSync(join(sibling.directory, "sentinel.txt"), "utf8"), "foreign-sentinel");
  } finally {
    if (fs.existsSync(alias)) fs.unlinkSync(alias);
    cleanupEvidenceScratch(scratch); cleanupEvidenceScratch(sibling);
  }
});

function relativeToRun(path) { return path.slice(run.directory.length + 1).replaceAll("\\", "/"); }

check("cleanup failure and ownership-marker mismatch prevent terminal PASS", () => {
  let armed = null;
  const owner = controlledOwner({
    readFileSync(file, ...args) {
      if (armed === "marker" && String(file).endsWith(".scratch-owner.json")) return Buffer.from("foreign-marker");
      return fs.readFileSync(file, ...args);
    },
    rmSync(...args) { if (armed === "cleanup") throw new Error("injected-cleanup"); return fs.rmSync(...args); },
  });
  const child = owner.allocateEvidenceRun("cleanup-fault", { root, requested: join(run.directory, "cleanup-fault") });
  const scratch = owner.allocateEvidenceScratch(child);
  try {
    armed = "marker";
    assert.throws(() => owner.cleanupEvidenceScratch(scratch), /ownership marker/u);
    armed = "cleanup";
    assert.throws(() => {
      try { /* successful body */ } finally { owner.cleanupEvidenceScratch(scratch); }
      owner.writeEvidenceArtifact(child, "result.json", '{"status":"PASS"}\n');
    }, /injected-cleanup/u);
    assert.equal(fs.existsSync(join(child.directory, "result.json")), false);
    assert.equal(fs.existsSync(scratch.directory), true);
  } finally { armed = null; owner.cleanupEvidenceScratch(scratch); }
});

{
  const label = "screenshot adapter rejects collisions before capture and keeps failed writes unpublished";
  let calls = 0;
  const bytes = Buffer.from("controlled-image-bytes");
  const target = { async screenshot(options) { calls++; assert.deepEqual(options, { type: "png" }); return bytes; } };
  const file = join(run.directory, "image.png");
  assert.equal(await captureEvidenceScreenshot(target, { path: file, type: "png" }), bytes);
  assert.deepEqual(fs.readFileSync(file), bytes);
  await assert.rejects(() => captureEvidenceScreenshot(target, { path: file, type: "png" }), /already exists/u);
  assert.equal(calls, 1);
  let armed = false;
  const injected = new Error("injected-image-write");
  const owner = controlledOwner({ writeSync(fd, buffer, offset, length) {
    if (armed) { fs.writeSync(fd, buffer, offset, Math.min(3, length)); throw injected; }
    return fs.writeSync(fd, buffer, offset, length);
  } });
  const child = owner.allocateEvidenceRun("image-fault", { root, requested: join(run.directory, "image-fault") });
  armed = true;
  const failed = join(child.directory, "failed.png");
  await assert.rejects(() => owner.captureEvidenceScreenshot({ async screenshot() { return bytes; } }, { path: failed }), error => error === injected);
  assert.equal(fs.existsSync(failed), false);
  const rejected = join(run.directory, "capture-rejected.png");
  await assert.rejects(() => captureEvidenceScreenshot({ async screenshot() { throw new Error("capture-rejected"); } }, { path: rejected }), /capture-rejected/u);
  assert.equal(fs.existsSync(rejected), false);
  cases.push(label);
}

{
  const label = "screenshot format and explicit type preserve installed Playwright without browser or path writes";
  const providerPath = join(root, "node_modules/playwright-core/lib/coreBundle.js");
  const providerSource = fs.readFileSync(providerPath, "utf8");
  const declaration = name => {
    const start = providerSource.indexOf("function " + name + "(");
    assert.ok(start >= 0, "Installed screenshot contract declaration remains present: " + name);
    const end = providerSource.indexOf("\n}", start); assert.ok(end > start);
    return providerSource.slice(start, end + 2);
  };
  const mimeRows = [...providerSource.matchAll(/\["([^"\r\n]+)", "(image\/(?:png|jpeg))"\]/gu)].map(match => [match[1], match[2]]);
  const mime = new Function("types", declaration("getMimeTypeForPath") + "; return getMimeTypeForPath;")(new Map(mimeRows));
  const infer = new Function("getMimeTypeForPath", declaration("determineScreenshotType") + "; return determineScreenshotType;")(mime);
  const prefixes = [...providerSource.matchAll(/async screenshot\(options = \{\}\) \{\s*const mask = options\.mask;\s*const copy = \{[^\r\n]+\};\s*if \(!copy\.type\)\s*copy\.type = determineScreenshotType\(options\);/gu)].map(match => match[0].slice(match[0].indexOf("const mask")));
  assert.equal(prefixes.length, 2, "Both installed Page and ElementHandle screenshot prefixes retain explicit-type precedence");
  const expectedType = options => {
    const values = prefixes.map(prefix => new Function("determineScreenshotType", "options", prefix + " return copy.type;").call({ _frame: { _timeout: () => 1 }, _timeoutSettings: { timeout: () => 1 } }, infer, options));
    assert.equal(values[0], values[1]); return values[0];
  };
  const inputs = [
    { name: "inferred.png" }, { name: "inferred.jpg" }, { name: "inferred.jpeg" }, { name: "inferred.jpe" },
    { name: "explicit-png.jpg", type: "png" }, { name: "explicit-jpeg.png", type: "jpeg" },
    { name: "explicit.unrecognized", type: "png" }, { name: "empty-type.jpg", type: "" },
    { name: "unsupported.webp" }, { name: "unsupported.gif" }, { name: "unsupported.svg" },
    { name: "unsupported.txt" }, { name: "no-extension" }, { name: "upper.PNG" }, { name: "upper.JPG" },
  ];
  const results = [];
  for (const input of inputs) {
    const file = join(run.directory, input.name), original = { path: file, fullPage: true, timeout: 3000, ...(input.type === undefined ? {} : { type: input.type }) };
    let expected, unsupported = false; try { expected = expectedType(original); } catch { unsupported = true; }
    let calls = 0; const bytes = Buffer.from("format-contract:" + (expected ?? "rejected"));
    const target = { async screenshot(options) {
      calls++; assert.equal(Object.hasOwn(options, "path"), false, "The browser target cannot write the output path");
      assert.deepEqual(options, { fullPage: true, timeout: 3000, type: expected }); return bytes;
    } };
    if (unsupported) {
      await assert.rejects(() => captureEvidenceScreenshot(target, original), /Screenshot output extension/u);
      assert.equal(calls, 0); assert.equal(fs.existsSync(file), false);
    } else {
      assert.equal(await captureEvidenceScreenshot(target, original), bytes);
      assert.equal(calls, 1); assert.deepEqual(fs.readFileSync(file), bytes);
    }
    assert.equal(original.path, file); assert.equal(original.type, input.type, "Caller options remain unchanged");
    results.push({ ...input, expected: unsupported ? "rejected-before-capture" : expected, targetCalls: calls });
  }
  const invalidType = join(run.directory, "invalid-type.png"), invalidTypeError = new Error("controlled provider type rejection");
  await assert.rejects(() => captureEvidenceScreenshot({ async screenshot(options) {
    assert.equal(options.type, "webp", "Explicit invalid types remain the provider's validation responsibility"); throw invalidTypeError;
  } }, { path: invalidType, type: "webp" }), error => error === invalidTypeError);
  assert.equal(fs.existsSync(invalidType), false);
  const ownerTree = ts.createSourceFile(ownerPath, ownerSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const screenshot = ownerTree.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === "captureEvidenceScreenshot"); assert.ok(screenshot);
  const inference = screenshot.body.statements.find(node => ts.isIfStatement(node) && node.expression.getText(ownerTree) === "!options.type"); assert.ok(inference);
  const original = screenshot.getText(ownerTree), inferenceText = inference.getText(ownerTree);
  for (const [name, candidate, options] of [
    ["lost path inference", original.replace(inferenceText, ""), { path: "fixture.jpg" }],
    ["overridden explicit type", original.replace("if (!options.type)", "if (true)"), { path: "fixture.jpg", type: "png" }],
  ]) {
    assert.notEqual(candidate, original);
    const mutated = new Function("assert", "registeredFile", "writeEvidenceFile", candidate.replace(/^export /u, "") + "; return captureEvidenceScreenshot;")(assert, () => {}, () => {});
    await assert.rejects(() => mutated({ async screenshot(actual) { assert.equal(actual.type, expectedType(options), name); return Buffer.from("never published"); } }, options), { name: "AssertionError" });
  }
  screenshotFormatProof = { providerPath: path.relative(root, providerPath).replaceAll("\\", "/"), providerSha256: hash(Buffer.from(providerSource)), providerPrefixes: prefixes.length, formats: mimeRows, cases: results, invalidExplicitTypeDelegated: true, negativeMutations: 2, browserLaunched: false };
  cases.push(label);
}

{
  const tree = ts.createSourceFile(storyPath, storySource, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const names = ["writeStoryEvidence", "storyMessage", "publishStoryEvidence"];
  const declarations = names.map(name => {
    const matches = tree.statements.filter(node => ts.isFunctionDeclaration(node) && node.name?.text === name);
    assert.equal(matches.length, 1, "Home Story publisher declaration must remain explicit: " + name);
    return matches[0].getText(tree);
  });
  function publisher(failWrite = false) {
    const writes = [], messages = [];
    const ports = { assert, path, pendingStoryArtifacts: new Map(), storyMessages: [], storyArtifactVersions: new Map(),
      writeEvidenceFile(file, data, options) {
        if (failWrite) throw new Error("publisher-write-failure");
        assert.equal(writes.some(row => row.file === file), false, "Publisher cannot overwrite prior output.");
        writes.push({ file, data, options });
      },
      console: { log: (...values) => messages.push(values) },
    };
    const functions = Function(...Object.keys(ports), declarations.join("\n") + `\nreturn { ${names.join(",")} };`)(...Object.values(ports));
    return { ...functions, writes, messages };
  }
  const file = join(run.directory, "publisher-controlled.json");
  const payload = '{"status":"PASS","checks":["unchanged"]}';
  const staged = publisher();
  await staged.writeStoryEvidence(file, payload);
  staged.storyMessage("PASS body completed");
  assert.deepEqual(staged.writes, []); assert.deepEqual(staged.messages, []);
  await assert.rejects(() => staged.writeStoryEvidence(file, payload), /one publisher/u);
  await staged.publishStoryEvidence();
  assert.deepEqual(staged.writes, [{ file, data: payload, options: undefined }]);
  assert.deepEqual(staged.messages, [["PASS body completed"]]);
  const failed = publisher(true);
  await failed.writeStoryEvidence(file, payload); failed.storyMessage("PASS should stay buffered");
  await assert.rejects(() => failed.publishStoryEvidence(), /publisher-write-failure/u);
  assert.deepEqual(failed.messages, []);
  for (const stage of ["body", "cleanup"]) {
    const pending = publisher();
    await pending.writeStoryEvidence(file, payload); pending.storyMessage("PASS remains uncommitted");
    await assert.rejects(async () => {
      try { if (stage === "body") throw new Error("body-failure"); }
      finally { if (stage === "cleanup") throw new Error("cleanup-failure"); }
      await pending.publishStoryEvidence();
    }, new RegExp(stage + "-failure", "u"));
    assert.deepEqual(pending.writes, []); assert.deepEqual(pending.messages, []);
  }
  const progress = publisher();
  for (const value of [1, 2]) await progress.writeStoryEvidence(join(run.directory, "progress.json"), JSON.stringify({ status: "IN_PROGRESS", value }));
  assert.deepEqual(progress.writes.map(row => path.basename(row.file)), ["progress-0001.json", "progress-0002.json"]);
  assert.deepEqual(progress.writes.map(row => JSON.parse(row.data).value), [1, 2]);
  cases.push("actual Home Story terminal publisher preserves staging, failure, immutable progress and stdout boundaries (controlled ports; no Browser execution)");
}

check("actual inventory-only branch publishes the canonical raw receipt before stdout and exit (controlled ports; no qualification execution)", () => {
  const tree = ts.createSourceFile(adoptionPath, adoptionSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const matches = tree.statements.filter(node => ts.isIfStatement(node)
    && ts.isIdentifier(node.expression) && node.expression.text === "inventoryOnly");
  assert.equal(matches.length, 1, "Inventory-only branch must remain explicit and unique.");
  const branch = matches[0];
  assert.ok(ts.isBlock(branch.thenStatement), "Inventory-only branch must retain its explicit block.");
  const publications = branch.thenStatement.statements.filter(node => ts.isExpressionStatement(node)
    && ts.isCallExpression(node.expression) && ts.isIdentifier(node.expression.expression)
    && node.expression.expression.text === "writeEvidenceFile");
  assert.equal(publications.length, 1, "Inventory-only branch must publish one canonical receipt.");
  const text = branch.getText(tree);
  const output = join(run.directory, "inventory-controlled");
  const payload = { status: "pass", inventoryOnly: true, proofBoundary: "applicability inventory only; no browser execution",
    marker: { unchanged: ["required", "optional"] }, globalClosed: false };
  const expectedFile = join(output, "admin-adoption-browser.json");
  const expectedBytes = JSON.stringify(payload, null, 2) + "\n";
  function execute(source, inventoryOnly, failWrite = false) {
    const events = [], exit = new Error("controlled-exit"), failedWrite = new Error("inventory-publication-failure");
    const ports = { inventoryOnly, evidenceOutput: output, join, receipt: () => payload,
      inventory: [1, 2], axes: [1, 2, 3], requiredCases: [1, 2, 3, 4],
      writeEvidenceFile(file, bytes) {
        if (failWrite) throw failedWrite;
        events.push({ kind: "write", file, bytes });
      },
      console: { log(value) { events.push({ kind: "log", value }); } },
      process: { exit(code) { events.push({ kind: "exit", code }); throw exit; } },
    };
    try { Function(...Object.keys(ports), source)(...Object.values(ports)); }
    catch (error) {
      if (error === failedWrite) return { events, failedWrite: true };
      assert.equal(error, exit, "Only the controlled exit may terminate a successful inventory branch.");
    }
    return { events, failedWrite: false };
  }
  function provePublication(source) {
    const { events, failedWrite } = execute(source, true);
    assert.equal(failedWrite, false);
    assert.deepEqual(events.map(event => event.kind), ["write", "log", "exit"],
      "Canonical publication must precede stdout and successful exit.");
    assert.deepEqual(events[0], { kind: "write", file: expectedFile, bytes: expectedBytes });
    assert.deepEqual(JSON.parse(events[1].value), { inventoryOnly: true, consumers: 2, axes: 3, requiredCases: 4, globalClosed: false });
    assert.equal(events[2].code, 0);
  }
  provePublication(text);
  assert.deepEqual(execute(text, false), { events: [], failedWrite: false }, "Normal execution cannot publish inventory-only output.");
  assert.deepEqual(execute(text, true, true), { events: [], failedWrite: true }, "A failed publication cannot print PASS or exit successfully.");
  const start = publications[0].getStart(tree) - branch.getStart(tree);
  const end = publications[0].getEnd() - branch.getStart(tree);
  const omitted = text.slice(0, start) + "void 0;" + text.slice(end);
  assert.notEqual(omitted, text, "Omitted-publication mutation must affect the actual branch.");
  assert.throws(() => provePublication(omitted), /Canonical publication must precede/u);
});

check("actual permission replay runs twice with unchanged checks and preserved prior evidence", () => {
  const environment = { NODE_ENV: "test", GIT_OPTIONAL_LOCKS: "0" };
  for (const key of ["PATH", "Path", "SystemRoot", "WINDIR", "TEMP", "TMP", "ComSpec", "PATHEXT"])
    if (process.env[key] !== undefined) environment[key] = process.env[key];
  let first;
  for (const attempt of [1, 2]) {
    const directory = join(run.directory, `replay-${attempt}`);
    const child = spawnSync(process.execPath, [replayPath, `--output-dir=${directory}`], {
      cwd: root, env: environment, encoding: "utf8", timeout: 60_000, maxBuffer: 4_000_000, windowsHide: true,
    });
    writeEvidenceArtifact(run, `replay-${attempt}.stdout.log`, child.stdout ?? "");
    writeEvidenceArtifact(run, `replay-${attempt}.stderr.log`, child.stderr ?? "");
    assert.equal(child.error, undefined); assert.equal(child.status, 0);
    const terminal = JSON.parse(child.stdout.trim());
    assert.equal(terminal.status, "pass"); assert.equal(terminal.checks, 45);
    assert.equal(terminal.artifact, join(directory, "form-permission-replay-controls.json"));
    const identity = JSON.parse(fs.readFileSync(join(directory, "run.json"), "utf8"));
    const bytes = fs.readFileSync(terminal.artifact);
    if (!first) first = { identity, artifact: terminal.artifact, sha256: hash(bytes), bytes };
    else {
      assert.notEqual(identity.runId, first.identity.runId);
      assert.notEqual(identity.directory, first.identity.directory);
      assert.equal(hash(fs.readFileSync(first.artifact)), first.sha256);
      assert.deepEqual(bytes, first.bytes, "The 45-check receipt schema/payload remains unchanged across runs.");
    }
  }
  assert.equal(fs.existsSync(historic) ? hash(fs.readFileSync(historic)) : null, historicBefore);
  const denied = spawnSync(process.execPath, [replayPath, "--unrecognized"], { cwd: root, env: environment, encoding: "utf8", timeout: 10_000, windowsHide: true });
  assert.notEqual(denied.status, 0); assert.match(denied.stderr, /Unknown permission replay/u);
  assert.equal(denied.stdout.includes('"status":"pass"'), false);
});

const artifact = writeEvidenceArtifact(run, "result.json", JSON.stringify({ status: "PASS", runId: run.runId,
  checks: cases.length, cases, sourceHashes: { helper: hash(Buffer.from(ownerSource)), replay: hash(fs.readFileSync(replayPath)), storyPublisher: hash(Buffer.from(storySource)), adoptionInventoryBranch: hash(Buffer.from(adoptionSource)) },
  historicalFilePreserved: true, qualifiedOrchestrationExecuted: false, screenshotFormatProof,
  scope: "Existing evidence filesystem ownership, controlled publisher/inventory branches, and actual permission-replay runner; no Product, hosted service, DB or qualification execution.",
}, null, 2) + "\n");
console.log(JSON.stringify({ status: "PASS", checks: cases.length, runId: run.runId, artifact: artifact.path }));
