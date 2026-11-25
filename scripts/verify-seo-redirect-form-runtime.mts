import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import ts from "typescript";
import { z } from "zod";

import { ADMIN_FORM_SYSTEM_ADOPTION_MANIFEST } from "../src/lib/admin/form-system/adoption-manifest.ts";
import type { UrlRedirectRecord } from "../src/lib/redirects/redirect-types.ts";

const read = (path: string) =>
  readFile(new URL(`../${path}`, import.meta.url), "utf8");

function loadPureTypeScriptModule(
  path: string,
  dependencies: Record<string, unknown> = {},
) {
  const output = ts.transpileModule(
    readFileSync(new URL(`../${path}`, import.meta.url), "utf8"),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    },
  ).outputText;
  const commonJsModule: { exports: Record<string, unknown> } = { exports: {} };
  Function("exports", "module", "require", output)(
    commonJsModule.exports,
    commonJsModule,
    (specifier: string) => {
      if (specifier in dependencies) return dependencies[specifier];
      throw new Error(`Unsupported dependency ${specifier} while loading ${path}`);
    },
  );
  return commonJsModule.exports;
}

const protectedPaths = loadPureTypeScriptModule(
  "src/lib/redirects/protected-paths.ts",
);
const pathNormalization = loadPureTypeScriptModule(
  "src/lib/redirects/normalize-redirect-path.ts",
);
const { validateRedirectInput } = loadPureTypeScriptModule(
  "src/lib/redirects/validate-redirect.ts",
  {
    "./protected-paths": protectedPaths,
    "./normalize-redirect-path": pathNormalization,
  },
) as typeof import("../src/lib/redirects/validate-redirect.ts");

let assertions = 0;
function check(condition: unknown, label: string) {
  assert.ok(condition, label);
  assertions += 1;
}

function validate(
  input: Partial<{
    sourcePath: string;
    destinationPath: string;
    redirectType: string;
    status: string;
    excludeId: number;
  }> = {},
  existing: Array<
    Pick<
      UrlRedirectRecord,
      "id" | "source_path" | "destination_path" | "status"
    >
  > = [],
) {
  return validateRedirectInput(
    {
      sourcePath: input.sourcePath ?? "/old-path",
      destinationPath: input.destinationPath ?? "/new-path",
      redirectType: input.redirectType ?? "301",
      status: input.status ?? "active",
      ...(input.excludeId ? { excludeId: input.excludeId } : {}),
    },
    existing,
  );
}

const [runtime, formContract, formListbox, modal, client, actions] = await Promise.all([
  read("src/components/admin/ui/AdminFormRuntime.tsx"),
  read("src/lib/admin/form-runtime.ts"),
  read("src/components/admin/ui/AdminFormListboxSelect.tsx"),
  read("src/app/admin/seo/redirects/RedirectFormModal.tsx"),
  read("src/app/admin/seo/redirects/RedirectsClient.tsx"),
  read("src/app/admin/seo/redirects/actions.ts"),
]);

const createSection = actions.slice(
  actions.indexOf("export async function createRedirectAction"),
  actions.indexOf("export async function updateRedirectAction"),
);
const redirectMutationTypeSource = ts.createPrinter({ removeComments: true }).printFile(ts.createSourceFile("redirect-mutations.ts",
  await read("src/app/admin/seo/redirects/actions.ts"), ts.ScriptTarget.Latest, true)).replace(/\s+/gu, "");
assert.ok(redirectMutationTypeSource.includes('exporttypeRedirectStatusMutationResult=RedirectMutationFailure|{ok:true;feedbackStatus:"success"|"warning";'));
assert.ok(redirectMutationTypeSource.includes('exporttypeRedirectDeleteMutationResult=RedirectMutationFailure|{ok:true;feedbackStatus:"success"|"warning";'));
function assertRedirectFeedbackType(source: string, name: string) {
  const tree = ts.createSourceFile("redirect-types.ts", source, ts.ScriptTarget.Latest, true);
  const type = tree.statements.find(node => ts.isTypeAliasDeclaration(node) && node.name.text === name);
  assert.ok(type && ts.isTypeAliasDeclaration(type) && ts.isUnionTypeNode(type.type));
  const success = type.type.types.find(node => ts.isTypeLiteralNode(node)); assert.ok(success && ts.isTypeLiteralNode(success));
  const feedback = success.members.find(node => ts.isPropertySignature(node) && node.name.getText(tree) === "feedbackStatus");
  assert.ok(feedback && ts.isPropertySignature(feedback) && feedback.type);
  assert.equal(feedback.type.getText(tree).replace(/\s+/gu, ""), '"success"|"warning"');
}
for (const name of ["RedirectStatusMutationResult", "RedirectDeleteMutationResult"]) {
  assertRedirectFeedbackType(actions, name);
  const tree = ts.createSourceFile("redirect-types.ts", actions, ts.ScriptTarget.Latest, true);
  const type = tree.statements.find(node => ts.isTypeAliasDeclaration(node) && node.name.text === name)!;
  const mutant = actions.slice(0, type.pos) + type.getFullText(tree).replace('"success" | "warning"', '"success"') + actions.slice(type.end);
  assert.notEqual(mutant, actions); assert.throws(() => assertRedirectFeedbackType(mutant, name));
}
const updateSection = actions.slice(
  actions.indexOf("export async function updateRedirectAction"),
  actions.indexOf("export async function toggleRedirectStatusAction"),
);

check(
  [
    "requestCallback",
    "runtimeRef",
    "onClose",
    "onSuccess",
    "useImperativeHandle",
  ].every((marker) => runtime.includes(marker)) &&
    formContract.includes("AdminFormActionState<TResult") &&
    formContract.includes("result?: TResult"),
  "shared Form Runtime exposes a generic modal close and success-result contract",
);
check(
  !runtime.includes("UrlRedirect") && !formContract.includes("UrlRedirect"),
  "shared Form Runtime extension contains no Redirect-specific policy",
);
check(
  modal.includes("<AdminFormRuntime<UrlRedirectRecord>") &&
    !modal.includes("<form") &&
    !modal.includes("useTransition") &&
    !modal.includes("AdminNotice") &&
    modal.includes("onClose={requestClose}") &&
    modal.includes("runtimeRef={runtimeRef}") &&
    modal.includes("onSuccess={handleSuccess}"),
  "Redirect modal delegates its only create/edit form lifecycle to AdminFormRuntime",
);
check(
  ["source_path", "destination_path"].every(
    (field) =>
      modal.includes(`<AdminFormError name="${field}"`) &&
      modal.includes(`${field}-error`),
  ) &&
    ["redirect_type", "status"].every(
      (field) =>
        modal.includes(`focusTargetId="${field}"`) &&
        modal.includes(`error={fieldErrors.${field}?.[0] ?? null}`),
    ) &&
    formListbox.includes('role="alert"') &&
    formListbox.includes('triggerId={focusTargetId}'),
  "Redirect validation fields expose visible errors and focusable controls",
);
check(
  [createSection, updateSection].every(
    (section) =>
      section.includes("previousState: RedirectFormActionState") &&
      section.includes("Promise<RedirectFormActionState>") &&
      section.includes("buildRedirectValidationFailure") &&
      section.includes("buildRedirectFormSuccess") &&
      !section.includes("redirectWithMessage(") &&
      !section.includes("redirect("),
  ),
  "Redirect create/edit actions return structured state without navigation",
);
check(
  createSection.includes('.select("*")') &&
    updateSection.includes('.select("*")') &&
    actions.includes("result,") &&
    client.includes("invalidateAfterFormSave") &&
    client.includes("void controller.invalidate()") &&
    !client.includes("handleRedirectSaved") &&
    !client.includes("setRows(") &&
    !client.includes("router.refresh()"),
  "successful modal saves invalidate the authoritative Data Runtime without local row ownership",
);
check(
  createSection.indexOf("validateRedirectInput(") <
      createSection.indexOf('.insert({') &&
    createSection.indexOf('.insert({') <
      createSection.indexOf("await recordCmsAdminAudit(") &&
    updateSection.indexOf("validateRedirectInput(") <
      updateSection.indexOf('.update({') &&
    updateSection.indexOf('.update({') <
      updateSection.indexOf("await recordCmsAdminAudit("),
  "Redirect validation precedes mutations and audit follows successful mutations",
);
const redirectAdoption = ADMIN_FORM_SYSTEM_ADOPTION_MANIFEST.find(
  (entry) => entry.id === "redirects-create-edit",
);
check(
  redirectAdoption?.classification === "shared_adopter" &&
    redirectAdoption.sourceFiles.length === 1 &&
    redirectAdoption.sourceFiles[0] ===
      "src/app/admin/seo/redirects/RedirectFormModal.tsx",
  "adoption ledger records Redirect create/edit as a shared-runtime adopter",
);
check(
  !modal.includes("RedirectFormRuntime") &&
    !client.includes("RedirectFormRuntime"),
  "Redirect adoption creates no parallel entity runtime",
);

const normalized = validate({
  sourcePath: "old//path/",
  destinationPath: "/new/path/",
});
check(
  normalized.ok &&
    normalized.sourcePath === "/old/path" &&
    normalized.destinationPath === "/new/path",
  "source and internal destination normalization remain intact",
);

const external = validate({
  destinationPath: "https://example.com/new-path?from=old#details",
  redirectType: "302",
  status: "inactive",
});
check(
  external.ok &&
    external.destinationPath ===
      "https://example.com/new-path?from=old#details" &&
    external.redirectType === "302" &&
    external.status === "inactive",
  "external HTTP(S), query, fragment, type, and status policy remain intact",
);
check(
  !validate({ destinationPath: "/new-path?from=old" }).ok &&
    !validate({ sourcePath: "/old-path#fragment" }).ok,
  "internal source and destination query or fragment policy remains restrictive",
);

const duplicateRows = [
  {
    id: 7,
    source_path: "/old-path",
    destination_path: "/existing-target",
    status: "active" as const,
  },
];
const duplicate = validate({}, duplicateRows);
check(
  !duplicate.ok && duplicate.field === "sourcePath",
  "duplicate source validation retains a source-field error",
);
check(
  validate({ excludeId: 7 }, duplicateRows).ok,
  "edit duplicate validation excludes the current Redirect ID",
);
const selfRedirect = validate({ destinationPath: "/old-path" });
check(
  !selfRedirect.ok && selfRedirect.field === "destinationPath",
  "self redirects remain rejected at the destination field",
);
const protectedPath = validate({ sourcePath: "/admin/seo" });
check(
  !protectedPath.ok && protectedPath.field === "sourcePath",
  "protected Admin/system sources remain rejected",
);
const loopRows = [
  {
    id: 9,
    source_path: "/new-path",
    destination_path: "/old-path",
    status: "active" as const,
  },
];
const activeLoop = validate({}, loopRows);
check(
  !activeLoop.ok && activeLoop.field === "destinationPath",
  "active Redirect loop prevention remains enabled",
);
check(
  validate({ status: "inactive" }, loopRows).ok,
  "inactive Redirects retain the existing no-loop-block behavior",
);
const invalidType = validate({ redirectType: "307" });
const invalidStatus = validate({ status: "draft" });
check(
  !invalidType.ok &&
    invalidType.field === "redirectType" &&
    !invalidStatus.ok &&
    invalidStatus.field === "status",
  "only 301/302 and active/inactive remain valid",
);

// Execute the current actions and cache/warning owners with memory-only transport
// ports. No SDK, credentials, HTTP server, browser or database is loaded here.
const safePaths = loadPureTypeScriptModule("src/lib/security/safe-internal-path.ts");
const formStates = loadPureTypeScriptModule("src/lib/admin/form-runtime.ts", {
  "../security/safe-internal-path.ts": safePaths,
});
const actionStates = loadPureTypeScriptModule("src/lib/admin/admin-action-result.ts");
const auditActions = loadPureTypeScriptModule("src/lib/admin/audit/cms-audit-actions.ts");
const redirectTypes = loadPureTypeScriptModule("src/lib/redirects/redirect-types.ts");
const redirectAdapterSource = ts.createSourceFile("redirect-adapter.ts", await read("src/lib/admin/redirects/entity-list-adapter.ts"), ts.ScriptTarget.Latest, true);
const rowSchemaDeclarations = redirectAdapterSource.statements.filter((node) =>
  ts.isVariableStatement(node) && node.declarationList.declarations.some((declaration) =>
    ts.isIdentifier(declaration.name) && declaration.name.text === "redirectEntityListRowSchema"));
assert.equal(rowSchemaDeclarations.length, 1, "use the single actual Redirect row schema");
const rowSchemaExports: Record<string, unknown> = {};
Function("exports", "z", "REDIRECT_TYPES", "REDIRECT_STATUSES", ts.transpileModule(rowSchemaDeclarations[0].getText(redirectAdapterSource), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText)(rowSchemaExports, z, redirectTypes.REDIRECT_TYPES, redirectTypes.REDIRECT_STATUSES);
const seoTypes = loadPureTypeScriptModule("src/lib/seo/global-seo-types.ts");
const seoParser = loadPureTypeScriptModule("src/lib/seo/parse-global-seo.ts", {
  "../../config/seo/seo-rules": loadPureTypeScriptModule("src/config/seo/seo-rules.ts"),
  "./global-seo-types": seoTypes,
});

type FixtureRow = Record<string, unknown>;
type FixtureResult = { data: FixtureRow | FixtureRow[] | null; error: { code: string; message: string } | null };
function createActionFixture(options: { cacheFailure?: "always" | "once"; rejectWrite?: boolean; mediaWarning?: boolean } = {}) {
  const rows = new Map<string, FixtureRow[]>([["url_redirects", []], ["site_settings", []]]);
  const events: string[] = [];
  let cacheAttempts = 0;
  let cachePortCalls = 0;
  let writes = 0;
  let nextId = 7;
  const cachePort = () => {
    events.push("cache");
    cachePortCalls += 1;
    if (options.cacheFailure === "always" || (options.cacheFailure === "once" && cachePortCalls === 1)) throw new Error("isolated cache failure");
  };
  class MemoryQuery {
    table: string;
    operation: "read" | "insert" | "update" | "delete" | "upsert" = "read";
    payload: FixtureRow = {};
    id: unknown;
    constructor(table: string) { assert.ok(rows.has(table), `unexpected table ${table}`); this.table = table; }
    select() { return this; }
    eq(field: string, value: unknown) { assert.equal(field, "id"); this.id = value; return this; }
    insert(payload: FixtureRow) { this.operation = "insert"; this.payload = payload; return this; }
    update(payload: FixtureRow) { this.operation = "update"; this.payload = payload; return this; }
    delete() { this.operation = "delete"; return this; }
    upsert(payload: FixtureRow) { this.operation = "upsert"; this.payload = payload; return this; }
    async execute(single = false): Promise<FixtureResult> {
      const table = rows.get(this.table)!;
      if (this.operation !== "read") {
        events.push("write-attempt");
        if (options.rejectWrite) return { data: null, error: { code: "23505", message: "isolated rejected write" } };
        writes += 1;
        if (this.operation === "insert") table.push({ id: nextId++, ...this.payload });
        if (this.operation === "upsert") { table.splice(0, table.length, { ...this.payload }); }
        if (this.operation === "update") Object.assign(table.find((row) => row.id === this.id)!, this.payload);
        if (this.operation === "delete") {
          const index = table.findIndex((row) => row.id === this.id);
          const removed = table.splice(index, 1);
          events.push("commit");
          return { data: removed[0] ?? null, error: null };
        }
        events.push("commit");
      }
      const selected = this.id === undefined ? table : table.filter((row) => row.id === this.id);
      return { data: single ? selected[0] ?? null : selected.map((row) => ({ ...row })), error: null };
    }
    single() { return this.execute(true); }
    maybeSingle() { return this.execute(true); }
    then(resolve: (result: FixtureResult) => unknown, reject: (error: unknown) => unknown) { return this.execute().then(resolve, reject); }
  }
  const cacheOwners = loadPureTypeScriptModule("src/lib/cache/revalidate-public-cache-tags.ts", {
    "server-only": {},
    "next/cache": { revalidatePath: cachePort, revalidateTag: cachePort, updateTag: cachePort },
    "./public-cache-generation": { advancePublicCacheGeneration: async () => { throw new Error("unexpected generation mutation"); } },
  });
  const boundedRevalidation = cacheOwners.runBoundedPublicCacheRevalidation as typeof import("../src/lib/cache/revalidate-public-cache-tags.ts").runBoundedPublicCacheRevalidation;
  const observedCacheOwners = {
    ...cacheOwners,
    runBoundedPublicCacheRevalidation: (revalidate: () => void | Promise<void>) => boundedRevalidation(async () => {
      cacheAttempts += 1;
      await revalidate();
    }),
  };
  const shared = {
    "../../../../lib/admin/auth/require-admin-session": { requireAdminSession: async () => ({ id: 1, username: "isolated-actor" }) },
    "../../../../lib/admin/audit/cms-audit-actions": auditActions,
    "../../../../lib/admin/audit-log": { recordCmsAdminAudit: async () => { events.push("audit"); } },
    "../../../../lib/admin/form-runtime": formStates,
    "../../../../lib/admin/admin-action-result": actionStates,
    "../../../../lib/cache/revalidate-public-cache-tags": observedCacheOwners,
    "../../../../lib/supabase-admin": { getSupabaseAdmin: () => ({ from: (table: string) => new MemoryQuery(table) }) },
  };
  const redirectActions = loadPureTypeScriptModule("src/app/admin/seo/redirects/actions.ts", {
    ...shared,
    "next/cache": { revalidatePath: cachePort },
    "../../../../lib/admin/preferences/admin-column-preferences": {},
    "../../../../lib/admin/redirects/list-config": {},
    "../../../../lib/admin/redirects/entity-list-adapter": rowSchemaExports,
    "../../../../lib/redirects/validate-redirect": { validateRedirectInput },
  }) as typeof import("../src/app/admin/seo/redirects/actions.ts");
  const globalSeoActions = loadPureTypeScriptModule("src/app/admin/seo/meta-manager/actions.ts", {
    ...shared,
    "../../../../lib/admin/media-catalog/domain-write-coordination": {
      coordinateMediaReferenceEntityMutation: async (input: { mutate: () => Promise<unknown> }) => ({
        value: await input.mutate(),
        mediaSynchronization: { status: options.mediaWarning ? "saved_with_media_sync_warning" : "synchronized" },
      }),
    },
    "../../../../lib/admin/media-catalog/write-lease": { MediaReferenceWriteLeaseError: class extends Error {} },
    "../../../../lib/seo/parse-global-seo": seoParser,
    "../../../../lib/seo/global-seo-types": seoTypes,
  }) as typeof import("../src/app/admin/seo/meta-manager/actions.ts");
  return { rows, events, redirectActions, globalSeoActions, counts: () => ({ writes, cacheAttempts }) };
}

function redirectForm(id?: number) {
  const form = new FormData();
  for (const [key, value] of Object.entries({ source_path: "/old-path", destination_path: "/new-path", redirect_type: "301", status: "active", note: "preserved note" })) form.set(key, value);
  if (id !== undefined) form.set("id", String(id));
  return form;
}
const savedRedirect: UrlRedirectRecord = {
  id: 3, source_path: "/old-path", destination_path: "/previous-path", redirect_type: "301", status: "inactive", note: "original note",
  created_at: "2026-11-14T00:00:00.000Z", updated_at: "2026-11-14T00:00:00.000Z",
};
const originalFetch = globalThis.fetch;
globalThis.fetch = async () => { throw new Error("Network access denied in isolated SEO action verification"); };
try {
  for (const operation of ["create", "update"] as const) {
    for (const cacheFailure of ["always", "once", undefined] as const) {
      const fixture = createActionFixture({ cacheFailure });
      if (operation === "update") fixture.rows.get("url_redirects")!.push({ ...savedRedirect });
      const form = redirectForm(operation === "update" ? 3 : undefined);
      const entries = [...form.entries()];
      const previous = { status: "idle" as const, mode: operation === "create" ? "create" as const : "edit" as const, revision: 4 };
      const result = await (operation === "create" ? fixture.redirectActions.createRedirectAction : fixture.redirectActions.updateRedirectAction)(previous, form);
      assert.equal(result.status, cacheFailure === "always" ? "warning" : "success");
      assert.equal(fixture.counts().writes, 1, "cache delivery never repeats a domain write");
      assert.equal(fixture.counts().cacheAttempts, cacheFailure ? 2 : 1);
      assert.equal(result.revision, 5);
      assert.equal(result.entityId, operation === "create" ? 7 : 3);
      assert.equal(result.savedRevision, `${result.entityId}:${result.result?.updated_at}`);
      assert.equal(result.result?.note, "preserved note");
      assert.deepEqual([...form.entries()], entries, "ordered native FormData remains unchanged");
      assert.ok(fixture.events.indexOf("commit") < fixture.events.indexOf("cache"));
      if (cacheFailure === "always") assert.match(result.message!, /لا يلزم تكرار الحفظ/u);
      check(true, `Redirect ${operation}: ${cacheFailure ?? "successful"} cache settlement preserves committed native result`);
    }
  }
  for (const operation of ["status", "delete"] as const) {
    for (const cacheFailure of ["always", "once", undefined] as const) {
    const fixture = createActionFixture({ cacheFailure });
    fixture.rows.get("url_redirects")!.push({ ...savedRedirect });
    const result = await (operation === "status" ? async (id: number) => {
      const statusResult: import("../src/app/admin/seo/redirects/actions.ts").RedirectStatusMutationResult = await fixture.redirectActions.toggleRedirectStatusAction(id);
      assert.ok(statusResult.ok);
      assert.equal(statusResult.feedbackStatus, cacheFailure === "always" ? "warning" : "success");
      return statusResult;
    } : async (id: number) => {
      const deleteResult: import("../src/app/admin/seo/redirects/actions.ts").RedirectDeleteMutationResult = await fixture.redirectActions.deleteRedirectAction(id);
      assert.ok(deleteResult.ok);
      assert.equal(deleteResult.feedbackStatus, cacheFailure === "always" ? "warning" : "success");
      return deleteResult;
    })(3);
    assert.equal(result.ok, true);
    assert.equal(result.feedbackStatus, cacheFailure === "always" ? "warning" : "success");
    assert.equal(fixture.counts().writes, 1);
    assert.equal(fixture.counts().cacheAttempts, cacheFailure ? 2 : 1);
    assert.equal(fixture.rows.get("url_redirects")!.length, operation === "delete" ? 0 : 1);
    if (operation === "status") assert.equal(fixture.rows.get("url_redirects")![0].status, "active");
    check(true, `Redirect ${operation}: acknowledged mutation survives ${cacheFailure ?? "successful"} cache delivery`);
    }
  }
  for (const mediaWarning of [false, true]) {
    for (const cacheFailure of ["always", "once", undefined] as const) {
    const fixture = createActionFixture({ cacheFailure, mediaWarning });
    const form = new FormData(); form.set("site_name", "preserved brand");
    const result = await fixture.globalSeoActions.saveGlobalSeoSettingsAction({ status: "idle", mode: "edit", revision: 8 }, form);
    assert.equal(result.status, mediaWarning || cacheFailure === "always" ? "warning" : "success");
    assert.equal(result.revision, 9);
    assert.equal(result.result?.siteName, "preserved brand");
    assert.equal(fixture.counts().writes, 1);
    assert.equal(fixture.counts().cacheAttempts, cacheFailure ? 2 : 1);
    assert.ok(result.savedRevision);
    if (cacheFailure === "always") {
      assert.match(result.message!, /لا يلزم تكرار الحفظ/u);
      assert.equal(result.message!.includes("وإبطال كل المستهلكات"), false, "cache failure cannot claim all public caches invalidated");
    }
    if (mediaWarning) assert.match(result.message!, /مراجع الميديا/u);
    check(true, `Global SEO committed settings retain ${cacheFailure ?? "successful"} cache result and media warning=${mediaWarning}`);
    }
  }
  for (const operation of ["create", "update"] as const) {
  for (const rejectWrite of [false, true]) {
    const fixture = createActionFixture({ cacheFailure: "always", rejectWrite });
    if (operation === "update") fixture.rows.get("url_redirects")!.push({ ...savedRedirect });
    const form = redirectForm(operation === "update" ? 3 : undefined);
    if (!rejectWrite) form.set("source_path", "/admin/blocked");
    const result = await (operation === "create" ? fixture.redirectActions.createRedirectAction : fixture.redirectActions.updateRedirectAction)({ status: "idle", mode: operation === "create" ? "create" : "edit", revision: 0 }, form);
    assert.equal(result.status, "error");
    assert.equal(fixture.counts().writes, 0);
    assert.equal(fixture.counts().cacheAttempts, 0);
    assert.equal(result.result, undefined);
    check(true, `Redirect ${operation} ${rejectWrite ? "write rejection" : "validation"} never becomes a committed cache warning`);
  }
  }
  for (const rejectWrite of [false, true]) {
    const fixture = createActionFixture({ cacheFailure: "always", rejectWrite });
    const form = new FormData(); form.set("site_url", rejectWrite ? "https://example.invalid" : "javascript:invalid");
    const result = await fixture.globalSeoActions.saveGlobalSeoSettingsAction({ status: "idle", mode: "edit", revision: 0 }, form);
    assert.equal(result.status, "error");
    assert.equal(result.result, undefined);
    assert.equal(fixture.counts().writes, 0);
    assert.equal(fixture.counts().cacheAttempts, 0);
    check(true, `Global SEO ${rejectWrite ? "write rejection" : "validation"} cannot claim a committed cache warning`);
  }
} finally { globalThis.fetch = originalFetch; }

console.log(
  `verify:seo-redirect-form-runtime passed (${assertions} structural/domain assertions)`,
);
