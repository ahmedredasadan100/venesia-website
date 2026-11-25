import { verifyVerificationTextContract } from "./fixtures/verification-text-contract.mjs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { currentArchitectureBoundaryFiles, evaluateArchitectureBoundaries } from "./lib/architecture-boundary-guard.mts";
import { assertFreshMeasurementControl, createAdminMeasurementRestoreTransition, readCompletedRestoreReceipt } from "./fixtures/admin-measurement-restore-transition.mjs";
import { classifyVerificationImport, loadVerificationOwner } from "./lib/verification-module-loader.mjs";
import { selectSourceInventory, sourceIncluded } from "./lib/verification-source-inventory.mts";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const required = ["package.json", "package-lock.json", "tsconfig.json"];
assert.deepEqual(selectSourceInventory([...required, "new-root-config.mjs", "src/new-owner.ts"]),
  [...required, "new-root-config.mjs", "src/new-owner.ts"].sort(), "A valid new tracked source must enter the snapshot automatically.");
assert.throws(() => selectSourceInventory(required.slice(1)), /Required tracked build input is missing: package.json/u);
assert.equal(sourceIncluded(".env.example"), true, "The exact public template is eligible verification input.");
assert.deepEqual(selectSourceInventory([...required, ".env.example"]), [...required, ".env.example"].sort(),
  "Only the exact tracked template must enter the snapshot.");
assert.deepEqual(selectSourceInventory(required), required.slice().sort(), "The template must not be synthesized when absent from Git.");
assert.throws(() => selectSourceInventory(required, [".env.example"]), /must be Git tracked/u);
assert.throws(() => selectSourceInventory([...required, ".env.example"], [".env.example"]), /must be Git tracked/u);
for (const file of [".env", ".env.local", ".env.production", ".env.production.local", ".ENV.example", ".env.EXAMPLE",
  "nested/.env.example", "src/.env.example", ".env.example.local", ".env.example/child", "./.env.example", "../.env.example",
  "/.env.example", "C:/.env.example", "C:\\.env.example", ".env.example\0", "private/.env.example"]) {
  assert.equal(sourceIncluded(file), false, `Private or aliased template path must stay excluded: ${file}`);
  assert.equal(selectSourceInventory([...required, file]).includes(file), false);
  assert.throws(() => selectSourceInventory(required, [file]), /Unsafe additional source/u);
}
assert.equal(sourceIncluded(".env.local"), false);
assert.equal(sourceIncluded("scripts/private/secret.ts"), false);
assert.equal(sourceIncluded("docs/new-contract.md"), true);

const scratch = mkdtempSync(join(tmpdir(), "venisia-verification-loader-"));
try {
  mkdirSync(join(scratch, "src"));
  writeFileSync(join(scratch, "src", "helper.ts"), "export const answer = 42;\n");
  writeFileSync(join(scratch, "entry.ts"), `import { createHash } from "node:crypto";
import { answer } from "./src/helper";
import { answer as aliasAnswer } from "@/helper";
export const result = [createHash("sha256").update("x").digest("hex").length, answer, aliasAnswer];\n`);
  const entry = join(scratch, "entry.ts");
  assert.deepEqual(loadVerificationOwner(entry, scratch).result, [64, 42, 42],
    "A Node builtin, a local module and a source alias must resolve without treating the builtin as a file.");
  assert.equal(classifyVerificationImport("typescript", entry, scratch).kind, "package");
  assert.equal(classifyVerificationImport("node:fs", entry, scratch).kind, "builtin");
  assert.throws(() => classifyVerificationImport("../foreign", entry, scratch), /escapes the source root/u);
} finally {
  rmSync(scratch, { recursive: true });
}

const files = currentArchitectureBoundaryFiles(root);
assert.deepEqual(evaluateArchitectureBoundaries(root, files), [], "Current canonical owners must satisfy architecture direction.");
const readOwner = "src/lib/admin/projects/project-entry-data.ts";
const invalidReadOwner = evaluateArchitectureBoundaries(root, [readOwner], new Map([
  [readOwner, 'import { createSupabaseFetch } from "../../supabase-fetch"; export const read = createSupabaseFetch;'],
]));
assert.equal(invalidReadOwner.length, 1, "A read owner importing transport internals must fail.");
assert.match(invalidReadOwner[0].contract, /timing callbacks/u);
assert.deepEqual(evaluateArchitectureBoundaries(root, [readOwner], new Map([
  [readOwner, "export function read(onTiming: (stage: string) => void) { onTiming('read'); }"],
])), [], "Coordinator supplied callbacks must remain allowed.");
const shared = "src/components/admin/entity-list/AdminEntityList.tsx";
assert.equal(evaluateArchitectureBoundaries(root, [shared], new Map([
  [shared, 'import { getSupabaseAdmin } from "../../../lib/supabase-admin"; export { getSupabaseAdmin };'],
])).length, 1, "A shared component bypassing its data owner must fail.");
const publicConsumers = [
  ["src/app/(site)/topics/page.tsx", "../../../lib"],
  ["src/components/page-composition/PageSlotLayout.tsx", "../../lib"],
] as const;
for (const [source, lib] of publicConsumers) {
  assert.equal(evaluateArchitectureBoundaries(root, [source], new Map([
    [source, `import { getSupabaseAdmin } from "${lib}/supabase-admin"; export { getSupabaseAdmin };`],
  ])).length, 1, "A public template or presenter bypassing its public data owner must fail.");
  assert.equal(evaluateArchitectureBoundaries(root, [source], new Map([
    [source, 'import { createClient } from "@supabase/supabase-js"; export { createClient };'],
  ])).length, 1, "A public template or presenter creating a parallel Supabase client must fail.");
  assert.equal(evaluateArchitectureBoundaries(root, [source], new Map([
    [source, 'import { unstable_cache } from "next/cache"; export { unstable_cache };'],
  ])).length, 1, "A public template or presenter creating a parallel cache must fail.");
  assert.deepEqual(evaluateArchitectureBoundaries(root, [source], new Map([
    [source, `import { loadPublicContentCollection } from "${lib}/content/public-content-read/owner"; export { loadPublicContentCollection };`],
  ])), [], "A public consumer adopting the existing read owner must pass.");
}
const runtime = "src/lib/admin/entity-list/data-engine/fixture.ts";
assert.equal(evaluateArchitectureBoundaries(root, [runtime], new Map([
  [runtime, 'import { loadProjectEntry } from "../../projects/project-entry-data"; export { loadProjectEntry };'],
])).length, 1, "A generic runtime importing an entity owner must fail.");

const identity = { runId: "11111111-1111-4111-8111-111111111111", phase: "before",
  sourceSha256: "a".repeat(64), fixtureSha256: "b".repeat(64), baselineSha256: "c".repeat(64) };
const mutated = { id: "sample-1", stateEffect: "state-mutating", steps: [{ op: "click" }] };
const restore = { id: "restore-1", stateEffect: "restore", restoresJobId: "sample-1",
  steps: [{ op: "fill" }, { op: "assert" }] };
const next = { id: "sample-2", stateEffect: "state-mutating", steps: [{ op: "click" }] };
const readOnly = { id: "read-1", stateEffect: "read-only", steps: [{ op: "goto" }, { op: "assert" }] };
const scenarioSha = "d".repeat(64);
const pass = (job: { id: string }) => ({ id: job.id, status: "pass", scenarioSha256: scenarioSha, finishedAt: 1000 });
const restoreArtifact = JSON.stringify(pass(restore));
const resultSha = createHash("sha256").update(restoreArtifact).digest("hex");
const pendingRestore = (bound = identity) => {
  const transition = createAdminMeasurementRestoreTransition(bound);
  transition.authorize(mutated);
  transition.complete(mutated, pass(mutated), scenarioSha, resultSha);
  assert.equal(transition.state, "RESTORE_REQUIRED");
  transition.authorize(restore);
  return transition;
};
const completeRestore = (bound = identity) => {
  const transition = pendingRestore(bound);
  const receipt = transition.complete(restore, pass(restore), scenarioSha, resultSha);
  assert.equal(transition.state, "RESTORE_SUCCEEDED");
  return { transition, receipt };
};
{
  const { transition, receipt } = completeRestore();
  transition.authorize(next, receipt);
  assert.equal(transition.state, "BASELINE_READY");
  transition.complete(next, pass(next), scenarioSha, resultSha);
  assert.equal(transition.state, "RESTORE_REQUIRED");
}
{
  const transition = createAdminMeasurementRestoreTransition(identity);
  transition.authorize(mutated);
  transition.complete(mutated, pass(mutated), scenarioSha, resultSha);
  assert.throws(() => transition.authorize(next), /Restore is required/u);
  assert.throws(() => transition.finish(), /successful restore is required/u);
}
{
  const transition = pendingRestore();
  assert.throws(() => transition.complete(restore, { ...pass(restore), status: "fail" }, scenarioSha, resultSha), /abort this run/u);
  assert.throws(() => transition.authorize(next), /no longer clean/u);
}
{
  const previousRun = completeRestore().receipt;
  const differentRun = completeRestore({ ...identity, runId: "22222222-2222-4222-8222-222222222222" });
  assert.throws(() => differentRun.transition.authorize(next, previousRun), /does not match this run/u);
  const differentBaseline = completeRestore({ ...identity, baselineSha256: "e".repeat(64) });
  assert.throws(() => differentBaseline.transition.authorize(next, previousRun), /does not match this run/u);
  const differentFixture = completeRestore({ ...identity, fixtureSha256: "f".repeat(64) });
  assert.throws(() => differentFixture.transition.authorize(next, previousRun), /does not match this run/u);
}
{
  const { transition, receipt } = completeRestore();
  assert.throws(() => transition.authorize(next), /receipt is missing/u);
  assert.throws(() => transition.authorize(next, { ...receipt, success: false }), /does not match this run/u);
  transition.authorize(next, receipt);
}
{
  const directory = mkdtempSync(join(tmpdir(), "venisia-restore-receipt-"));
  try {
    const control = join(directory, "control"), output = join(directory, "output");
    mkdirSync(control); mkdirSync(output);
    const { transition, receipt } = completeRestore();
    const artifact = join(output, "job-restore-1.json");
    writeFileSync(artifact, restoreArtifact);
    writeFileSync(join(control, "before-result-restore-1.json"), JSON.stringify({ status: "pass", path: artifact }));
    const receiptFile = join(control, "before-restore-receipt-restore-1.json");
    writeFileSync(receiptFile, JSON.stringify(receipt));
    assert.deepEqual(readCompletedRestoreReceipt(control, output, "before", "restore-1"), receipt);
    transition.authorize(next, readCompletedRestoreReceipt(control, output, "before", "restore-1"));
    writeFileSync(artifact, "corrupted result");
    assert.throws(() => readCompletedRestoreReceipt(control, output, "before", "restore-1"), /no longer matches/u);
    writeFileSync(artifact, restoreArtifact);
    writeFileSync(join(control, "before-result-restore-1.json"), JSON.stringify({ status: "pass", path: join(directory, "foreign.json") }));
    assert.throws(() => readCompletedRestoreReceipt(control, output, "before", "restore-1"), /must identify this run/u);
  } finally {
    rmSync(directory, { recursive: true });
  }
}
{
  const transition = createAdminMeasurementRestoreTransition(identity);
  transition.authorize(readOnly);
  transition.complete(readOnly, pass(readOnly), scenarioSha, resultSha);
  transition.finish();
  assert.throws(() => createAdminMeasurementRestoreTransition(identity).authorize({ ...readOnly, steps: [{ op: "click" }] }), /can change fixture state/u);
  assert.throws(() => createAdminMeasurementRestoreTransition(identity).authorize({ ...readOnly, stateEffect: undefined }), /requires explicit stateEffect/u);
}
assertFreshMeasurementControl(["before-job-sample-1.json", "after-result-old.json"], "before");
for (const stale of ["before-current-job.json", "before-ready.json", "before-result-sample-1.json", "before-restore-receipt-restore-1.json"])
  assert.throws(() => assertFreshMeasurementControl([stale], "before"), /cannot resume/u);

/** Protect the existing CI integration; this is not another runner or release profile. */
function assertDirectQualityWorkflow(source: string, scripts: Readonly<Record<string, string>>) {
  const yaml = createRequire(import.meta.url)("js-yaml") as { load(value: string): unknown };
  const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);
  const workflow = yaml.load(source);
  assert.ok(record(workflow) && record(workflow.jobs));
  assert.deepEqual(workflow.on, { pull_request: { branches: ["main"] }, push: { branches: ["main"] } }, "Keep the existing event boundary; never use pull_request_target for candidate source.");
  const names: Readonly<Record<string, string>> = {
    "quality-gate": "Lint · Typecheck · Verify · Build",
    "topic-view-postgres": "Metrics and Publishing Integrity · PostgreSQL 17",
    "media-coordination-postgres": "Media Coordination · PostgreSQL 17",
    "topics-bulk-publish-postgres": "Topics Bulk Publish · PostgreSQL 17",
    "taxonomy-consistency-postgres": "Taxonomy Consistency · PostgreSQL 17 · PostgREST",
    "dashboard-truth-postgres": "Dashboard Truth · PostgreSQL 17",
    "reports-analytics-postgres": "Reports Analytics · PostgreSQL 17",
    "audit-root-cause-postgres": "Command Recovery and Public Read Integrity · Full Supabase",
  };
  assert.deepEqual(Object.keys(workflow.jobs).sort(), Object.keys(names).sort(), "Preserve existing job identities without a parallel QA job.");
  const active = (value: Record<string, unknown>) => !Object.hasOwn(value, "if") && (!Object.hasOwn(value, "continue-on-error") || value["continue-on-error"] === false);
  for (const [id, job] of Object.entries(workflow.jobs)) {
    assert.ok(record(job) && active(job), `${id}: existing job must propagate failure without a new condition`);
    assert.equal(job.name, names[id], `${id}: preserve its existing check identity`);
    if (id !== "quality-gate" && id !== "audit-root-cause-postgres") {
      assert.ok(record(job.services) && record(job.services.postgres), `${id}: retain isolated PostgreSQL service`);
      assert.equal(job.services.postgres.image, "postgres:17-alpine", `${id}: PostgreSQL 17 remains distinct from PGlite`);
      if (id === "taxonomy-consistency-postgres") {
        assert.ok(record(job.services.postgrest));
        assert.equal(job.services.postgrest.image, "postgrest/postgrest:v16.2");
      }
    }
  }
  const job = workflow.jobs["quality-gate"];
  assert.ok(record(job) && Array.isArray(job.steps));
  assert.ok(job.steps.every(record));
  const steps = job.steps as Record<string, unknown>[];
  const exactly = (predicate: (step: Record<string, unknown>) => boolean, label: string) => {
    const matches = steps.filter(predicate); assert.equal(matches.length, 1, label); return matches[0]!;
  };
  const checkout = exactly(step => step.uses === "actions/checkout@v5", "Use the existing full-history checkout once");
  assert.ok(active(checkout) && record(checkout.with));
  assert.equal(checkout.with["fetch-depth"], 0, "Event baselines require full history");
  assert.equal(checkout.with["persist-credentials"], false, "Source consistency uses local Git history without retaining checkout credentials");
  const setup = exactly(step => typeof step.uses === "string" && step.uses.startsWith("actions/setup-node@"), "Use one explicit primary-job Node setup");
  assert.equal(setup.uses, "actions/setup-node@v5", "Keep the existing Node setup action");
  assert.ok(active(setup) && record(setup.with), "Primary Node setup must run unconditionally and propagate failure");
  assert.deepEqual(setup.with, { "node-version": "22.23.4", cache: "npm" }, "Primary CI requires its pinned Node release without alternate version, architecture or download inputs");
  assert.equal(Object.hasOwn(setup, "env"), false, "Primary Node setup cannot override its runtime or PATH environment");
  const install = exactly(step => step.run === "npm ci", "Keep canonical dependency installation once");
  assert.ok(steps.indexOf(setup) < steps.indexOf(install), "Set the pinned primary runtime before installing or inspecting dependencies");
  assert.ok(active(install));
  assert.equal(steps.some(step => step.id === "qa-change-impact" || typeof step.run === "string" && /--(?:ci-change-impact|admission-qualification-only|execute-qualified-impact)\b/u.test(step.run)), false, "Required CI runs the direct gates without a recursive admission step");
  assert.equal(scripts["verify:executable-governance"], "node --experimental-strip-types scripts/verify-executable-governance.mts && node --experimental-strip-types scripts/verify-verification-infrastructure.mts");
  assert.deepEqual(scripts["ci:check"].split(" && ").slice(0, 3), ["npm run lint", "npm run typecheck", "npm run verify:executable-governance"]);
  const browser = exactly(step => step.run === "npx playwright install --with-deps chromium", "Preserve the existing browser installation");
  const gate = exactly(step => step.run === "npm run ci:check", "Preserve the complete canonical required gate once");
  assert.ok(active(browser) && active(gate));
  assert.ok(steps.indexOf(browser) > steps.indexOf(install) && steps.indexOf(gate) > steps.indexOf(browser), "Run the direct gate once after dependency and browser setup");
}

{
  const yaml = createRequire(import.meta.url)("js-yaml") as { load(value: string): unknown; dump(value: unknown, options?: { lineWidth: number }): string };
  const source = readFileSync(join(root, ".github/workflows/quality-gate.yml"), "utf8");
  const scripts = (JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { scripts: Record<string, string> }).scripts;
  type Workflow = { on: Record<string, unknown>; jobs: Record<string, { name: string; steps: Array<Record<string, unknown>>; services?: Record<string, unknown>; [key: string]: unknown }> };
  const current = yaml.load(source) as Workflow;
  assertDirectQualityWorkflow(source, scripts);
  assertDirectQualityWorkflow(yaml.dump(current, { lineWidth: -1 }), scripts);
  const primary = (value: Workflow) => value.jobs["quality-gate"]!;
  const setup = (value: Workflow) => primary(value).steps.find(step => step.uses === "actions/setup-node@v5")!;
  const gate = (value: Workflow) => primary(value).steps.find(step => step.run === "npm run ci:check")!;
  const negatives: Array<[string, (value: Workflow) => void]> = [
    ["floating primary Node major", value => { (setup(value).with as Record<string, unknown>)["node-version"] = "22"; }],
    ["floating primary Node range", value => { (setup(value).with as Record<string, unknown>)["node-version"] = "22.x"; }],
    ["unreviewed primary Node patch", value => { (setup(value).with as Record<string, unknown>)["node-version"] = "22.23.3"; }],
    ["dynamic primary Node version", value => { (setup(value).with as Record<string, unknown>)["node-version"] = "${{ vars.NODE_VERSION }}"; }],
    ["missing primary Node version", value => { delete (setup(value).with as Record<string, unknown>)["node-version"]; }],
    ["alternate primary Node version file", value => { (setup(value).with as Record<string, unknown>)["node-version-file"] = ".nvmrc"; }],
    ["latest primary Node override", value => { (setup(value).with as Record<string, unknown>)["check-latest"] = true; }],
    ["alternate primary Node architecture", value => { (setup(value).with as Record<string, unknown>).architecture = "arm64"; }],
    ["alternate primary Node download", value => { (setup(value).with as Record<string, unknown>).mirror = "https://runtime.invalid"; }],
    ["primary Node PATH override", value => { setup(value).env = { PATH: "/unreviewed/runtime" }; }],
    ["missing primary Node setup", value => { primary(value).steps = primary(value).steps.filter(step => step.uses !== "actions/setup-node@v5"); }],
    ["duplicate primary Node setup", value => { primary(value).steps.push(structuredClone(setup(value))); }],
    ["another Node setup action version", value => { primary(value).steps.push({ ...structuredClone(setup(value)), uses: "actions/setup-node@v4" }); }],
    ["changed primary Node setup action", value => { setup(value).uses = "actions/setup-node@v4"; }],
    ["conditional primary Node setup", value => { setup(value).if = false; }],
    ["ignored primary Node setup failure", value => { setup(value)["continue-on-error"] = true; }],
    ["late primary Node setup", value => { const selected = setup(value); primary(value).steps = primary(value).steps.filter(step => step !== selected); primary(value).steps.push(selected); }],
    ["shallow checkout", value => { (primary(value).steps.find(step => step.uses === "actions/checkout@v5")!.with as Record<string, unknown>)["fetch-depth"] = 1; }],
    ["retained checkout credential", value => { (primary(value).steps.find(step => step.uses === "actions/checkout@v5")!.with as Record<string, unknown>)["persist-credentials"] = true; }],
    ["restored recursive admission", value => { primary(value).steps.push({ run: "npm run verify:isolated-supabase -- --ci-change-impact" }); }],
    ["missing full gate", value => { primary(value).steps = primary(value).steps.filter(step => step.run !== "npm run ci:check"); }],
    ["ignored full gate failure", value => { gate(value)["continue-on-error"] = true; }],
    ["conditional full gate", value => { gate(value).if = false; }],
    ["duplicate full gate", value => { primary(value).steps.push({ run: "npm run ci:check" }); }],
    ["missing specialized job", value => { delete value.jobs["topic-view-postgres"]; }],
    ["renamed required check", value => { value.jobs["reports-analytics-postgres"]!.name = "Different Reports Check"; }],
    ["parallel QA job", value => { value.jobs["parallel-qa"] = { name: "Parallel QA", steps: [] }; }],
    ["conditional specialized job", value => { value.jobs["reports-analytics-postgres"]!.if = false; }],
    ["missing isolated service", value => { delete value.jobs["topic-view-postgres"]!.services; }],
    ["privileged PR event", value => { value.on.pull_request_target = {}; }],
  ];
  for (const [label, mutate] of negatives) {
    const changed = structuredClone(current); mutate(changed);
    assert.throws(() => assertDirectQualityWorkflow(yaml.dump(changed, { lineWidth: -1 }), scripts), label);
  }
  assert.throws(() => assertDirectQualityWorkflow(source, { ...scripts, "verify:executable-governance": "node scripts/parallel-qa.mjs" }), "Canonical contract owners cannot be redirected");
  assert.throws(() => assertDirectQualityWorkflow("jobs: [", scripts), "Malformed workflow must fail closed");
  console.log(`PASS direct Quality Gate workflow: 2 positive forms and ${negatives.length + 2} rejection controls; no workflow or integration runtime is executed.`);
}

console.log("PASS verification infrastructure: source, loader, owner boundaries and restore transition positive/negative controls.");

await verifyVerificationTextContract(root);
