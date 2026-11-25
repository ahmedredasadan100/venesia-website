import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import vm from "node:vm";
import ts from "typescript";

// Actual action, parser, domain-persistence and cache-retry modules execute.
// Only session, database transport, Media side-service and Next cache ports are
// isolated. No network, database, storage, or production settings are mutated.
const root = path.resolve(import.meta.dirname, "..");
const require = createRequire(import.meta.url);
const stubs = new Map<string, unknown>([["server-only", {}]]);
const modules = new Map<string, { exports: unknown }>();
const sourceOverrides = new Map<string, string>();
const stub = (file: string, value: unknown) => stubs.set(path.resolve(root, file), value);
function load<T>(file: string): T {
  const filename = path.resolve(root, file);
  if (stubs.has(filename)) return stubs.get(filename) as T;
  if (modules.has(filename)) return modules.get(filename)!.exports as T;
  const target = { exports: {} as unknown }; modules.set(filename, target);
  const source = ts.transpileModule(sourceOverrides.get(filename) ?? readFileSync(filename, "utf8"), { fileName: filename,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  const localRequire = (specifier: string): unknown => {
    if (stubs.has(specifier)) return stubs.get(specifier);
    if (specifier.startsWith(".")) {
      const base = path.resolve(path.dirname(filename), specifier);
      for (const candidate of [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")]) {
        if (stubs.has(candidate) || existsSync(candidate) && /\.tsx?$/.test(candidate)) return load(candidate);
      }
    }
    return createRequire(filename)(specifier);
  };
  new vm.Script(`(function(require,module,exports){${source}\n})`, { filename })
    .runInThisContext()(localRequire, target, target.exports);
  return target.exports as T;
}

const state = {
  reads: 0, writes: 0, audits: 0, cacheCalls: [] as string[], cacheFailures: 0,
  writeFailure: false, missingMenu: false, maintenance: false,
  menuListRead: false, menuListFailure: false, menuListColumns: "", menuItemReads: 0,
  menuMutation: false, mediaWarning: false,
  mutations: [] as Array<{ table: string; operation: string; payload: Record<string, unknown>; filters: Record<string, unknown> }>,
  settings: new Map<string, unknown>(),
};
function reset() {
  Object.assign(state, { reads: 0, writes: 0, audits: 0, cacheFailures: 0,
    writeFailure: false, missingMenu: false, maintenance: false,
    menuListRead: false, menuListFailure: false, menuListColumns: "", menuItemReads: 0,
    menuMutation: false, mediaWarning: false });
  state.cacheCalls.length = 0; state.mutations.length = 0; state.settings.clear();
}
type Result = { data: unknown; error: { message: string; code?: string } | null };
class Query {
  table: string; operation = "read"; payload: Record<string, unknown> = {};
  filters: Record<string, unknown> = {}; selected = false; singleRow = false;
  constructor(table: string) { this.table = table; }
  select(columns = "") { this.selected = true; if (state.menuListRead && this.table === "menus") state.menuListColumns = columns; return this; }
  order() { return this; }
  eq(key: string, value: unknown) { this.filters[key] = value; return this; }
  in(key: string, value: unknown) { this.filters[key] = value; return this; }
  neq() { return this; } maybeSingle() { this.singleRow = true; return this; } single() { this.singleRow = true; return this; }
  update(payload: Record<string, unknown>) { this.operation = "update"; this.payload = payload; return this; }
  upsert(payload: Record<string, unknown>) { this.operation = "upsert"; this.payload = payload; return this; }
  then<T, U>(fulfilled?: (result: Result) => T | PromiseLike<T>, rejected?: (reason: unknown) => U | PromiseLike<U>) {
    return Promise.resolve().then(() => {
      if (this.operation === "read") {
        state.reads++;
        if (state.menuListRead) {
          if (this.table === "menu_items") state.menuItemReads++;
          if (this.table === "menus" && state.menuListFailure) return { data: null, error: { message: "isolated list read failure" } };
          if (this.table === "menus") return { data: [
            { id: 11, name: "Main", slug: "main", location: "main", is_active: true, menu_items: [{ count: 3 }] },
            { id: 12, name: "Footer", slug: "footer", location: "footer", is_active: false, menu_items: [{ count: 0 }] },
          ], error: null };
        }
        if (state.menuMutation) {
          if (this.table === "menus") return { data: { id: 31, name: "Original" }, error: null };
          if (this.table === "menu_items") return { data: this.singleRow
            ? { id: 41, menu_id: 31, parent_id: null, href: "/about" }
            : [{ id: 41, parent_id: null, href: "/about" }, { id: 42, parent_id: 41, href: "#section" }], error: null };
        }
        return { data: this.table === "site_settings" ? { value: { enabled: state.maintenance } } : null, error: null };
      }
      if (state.writeFailure) return { data: null, error: { message: "isolated write rejection" } };
      if (this.table === "menus" && state.missingMenu) return { data: null, error: null };
      state.writes++;
      state.mutations.push({ table: this.table, operation: this.operation, payload: this.payload, filters: this.filters });
      if (this.table === "site_settings") {
        state.settings.set(String(this.payload.key), this.payload.value);
        if (this.payload.key === "maintenance_mode") state.maintenance = !!(this.payload.value as { enabled: boolean }).enabled;
      }
      return { data: this.selected ? { id: this.filters.id } : null, error: null };
    }).then(fulfilled, rejected);
  }
}
stub("src/lib/supabase-admin.ts", { getSupabaseAdmin: () => ({
  from: (table: string) => new Query(table),
  rpc: async (name: string, args: Record<string, unknown>) => {
    if (name === "mutate_menu_tree") {
      assert.equal(state.menuMutation, true);
      assert.equal(args.p_actor_admin_user_id, 17);
      assert.equal(args.p_actor_username, "isolated-proof");
      if (state.writeFailure) return { data: null, error: { message: "isolated menu rejection" } };
      state.writes++;
      state.mutations.push({ table: "menu_tree", operation: String(args.p_operation),
        payload: args.p_payload as Record<string, unknown>, filters: { menu_id: args.p_menu_id } });
      return { data: { menu_id: 91, item_id: 141, item_ids: [141, 142],
        deleted_menu_ids: [31], deleted_item_ids: [41, 42] }, error: null };
    }
    assert.equal(name, "save_footer_settings");
    if (state.writeFailure) return { data: null, error: { message: "isolated footer rejection" } };
    state.writes++;
    for (const setting of args.p_settings as { key: string; value: unknown }[]) state.settings.set(setting.key, setting.value);
    return { data: null, error: null };
  },
}) });
stub("src/lib/admin/auth/require-admin-session.ts", { requireAdminSession: async () => ({ id: 17, username: "isolated-proof" }) });
stub("src/lib/admin/preferences/admin-column-preferences.ts", { readAdminColumnPreferences: async () => ({ visibleColumns: null, error: null }) });
stub("src/lib/page-blocks/admin-collection-columns.ts", { getPageCompositionColumnPreferenceConfig: () => ({ viewKey: "menus" }) });
stub("src/app/admin/pages-blocks/menus/MenusTableClient.tsx", { default: () => null });
stub("src/lib/admin/audit-log.ts", { recordCmsAdminAudit: async () => { state.audits++; } });
stub("src/lib/logging.ts", { logError() {}, logWarn() {} });
stub("src/lib/maintenance/read-maintenance-mode.ts", { clearMaintenanceModeCache() {} });
stub("src/lib/admin/media-catalog/write-lease.ts", {
  MediaReferenceWriteLeaseError: class extends Error {}, getMediaReferenceWriteLeaseUserMessage: (x: string) => x,
  acquireMediaReferenceWriteLease: async () => null,
  completeMediaReferenceWriteLease: async () => {}, failMediaReferenceWriteLease: async () => {},
});
const synced = { status: "synced", code: "media_reference_sync_succeeded", domainKey: "site_settings",
  entityIdentity: "fixture", failureReason: null, requiresReconciliation: false,
  mediaSynchronizationState: "synced", uncertainties: [], explicitEmpty: true };
function synchronizationResult() {
  return state.mediaWarning ? { ...synced, status: "saved_with_media_sync_warning",
    code: "saved_with_media_sync_warning", failureReason: "isolated media warning",
    requiresReconciliation: true, mediaSynchronizationState: "uncertain", uncertainties: ["isolated media warning"] } : { ...synced };
}
stub("src/lib/admin/media-catalog/synchronization.ts", {
  markMediaCatalogRuntimeUncertain: async () => {},
  synchronizeMediaReferencesAfterDomainMutation: async () => synchronizationResult(),
  synchronizeMediaReferenceWriteScopesAfterDomainMutation: async () => synchronizationResult(),
});
function cache(kind: string, target: string) {
  state.cacheCalls.push(`${kind}:${target}`);
  if (state.cacheFailures > 0) { state.cacheFailures--; throw new Error("isolated cache failure"); }
}
stubs.set("next/cache", { revalidatePath: (target: string) => cache("path", target),
  revalidateTag: (target: string) => cache("tag", target), updateTag: (target: string) => cache("update", target),
  unstable_cache: (fn: unknown) => fn, unstable_noStore() {} });
stub("src/lib/cache/public-cache-generation.ts", {
  cachePublicRead: (fn: unknown) => fn,
  advancePublicCacheGeneration: async () => undefined,
});
class Redirect extends Error { href: string; constructor(href: string) { super("isolated redirect"); this.href = href; } }
stubs.set("next/navigation", { redirect: (href: string) => { throw new Redirect(href); } });
stubs.set("react", { ...require("react"), cache: (fn: unknown) => fn });

const footerSave = load<typeof import("../src/app/admin/pages-blocks/footer/footer-actions/save.ts")>("src/app/admin/pages-blocks/footer/footer-actions/save.ts");
const general = load<typeof import("../src/app/admin/settings/general/actions.ts")>("src/app/admin/settings/general/actions.ts");
const media = load<typeof import("../src/app/admin/settings/media/actions.ts")>("src/app/admin/settings/media/actions.ts");
const menus = load<typeof import("../src/app/admin/pages-blocks/menus/menu-actions/save.ts")>("src/app/admin/pages-blocks/menus/menu-actions/save.ts");
const menusPage = load<typeof import("../src/app/admin/pages-blocks/menus/page.tsx")>("src/app/admin/pages-blocks/menus/page.tsx");
const menuHelpers: typeof import("../src/app/admin/pages-blocks/menus/menu-actions/helpers.ts") = load("src/app/admin/pages-blocks/menus/menu-actions/helpers.ts");
for (const pending of [false, true]) {
  const payload = { id: 31, untouched: "preserved" };
  assert.equal(menuHelpers.menuInteractionSuccess(undefined, "saved", payload, pending).code,
    pending ? "committed_cache_revalidation_pending" : "saved");
  const result = menuHelpers.menuInteractionSuccess(undefined, "saved", payload, pending);
  assert.equal(result.ok, true);
  assert.equal(result.feedbackStatus, pending ? "warning" : "success");
  assert.equal(result.id, payload.id); assert.equal(result.untouched, payload.untouched);
  assert.deepEqual(payload, { id: 31, untouched: "preserved" });
}
const { DEFAULT_FOOTER_SLOTS } = load<typeof import("../src/lib/footer/defaults.ts")>("src/lib/footer/defaults.ts");
const footerInput = { slots: structuredClone(DEFAULT_FOOTER_SLOTS), contactItems: [{ label: "Call", value: "123" }],
  socialLinks: [{ platform: "facebook" as const, label: "Facebook", href: "https://example.com" }], legal: { copyright: "Proof", tagline: "Proof" } };
const previous = { status: "idle" as const, mode: "edit" as const, revision: 0, message: "" };
function mediaInput() {
  const data = new FormData();
  for (const [key, value] of [["maxImageMb", "2"], ["maxDocumentMb", "2"], ["allowedKinds", "image"],
    ["allowedImageExtensions", ".jpg"], ["mimeVerification", "on"]]) data.append(key, value);
  return data;
}
function menuInput(id: string) {
  const data = new FormData();
  for (const [key, value] of [["id", id], ["name", "Proof"], ["slug", "proof"], ["location", "main"]]) data.set(key, value);
  return data;
}
async function redirectOf(action: () => Promise<unknown>) {
  try { await action(); } catch (error) { if (error instanceof Redirect) return new URL(error.href, "https://fixture.example"); throw error; }
  throw new Error("Expected navigation result");
}
const failures: string[] = [];
async function check(name: string, action: () => Promise<void>) {
  reset();
  const originalError = console.error;
  const diagnostics: unknown[][] = [];
  console.error = (...args) => { diagnostics.push(args); };
  try { await action(); console.log(`PASS ${name}`); }
  catch (error) { failures.push(name); originalError(`FAIL ${name}: ${error instanceof Error ? error.message : error}`); }
  finally { console.error = originalError; }
}

for (const [label, invoke] of [
  ["footer-save", () => footerSave.saveFooterBuilderAction(structuredClone(footerInput))],
] as const) {
  await check(`${label}: cache exhaustion preserves committed result`, async () => {
    state.cacheFailures = 99;
    const result = await invoke();
    assert.equal(state.writes, 1); assert.equal(result.ok, true); assert.equal(result.status, "warning");
    assert.equal((result as { code?: string }).code, "committed_cache_revalidation_pending");
    assert.equal(state.cacheCalls.length, 2);
  });
  await check(`${label}: transient retry never repeats persistence`, async () => {
    state.cacheFailures = 1;
    const result = await invoke();
    assert.equal(state.writes, 1); assert.equal(result.status, "success");
    assert.equal(state.cacheCalls.filter((item) => item === "tag:footer").length, 2);
  });
  await check(`${label}: rejected write performs no cache follow-up`, async () => {
    state.writeFailure = true;
    await assert.rejects(invoke); assert.equal(state.writes, 0); assert.equal(state.cacheCalls.length, 0);
  });
}
await check("maintenance: cache exhaustion preserves persisted toggle", async () => {
  state.cacheFailures = 99;
  const result = await general.updateMaintenanceModeAction(true) as unknown as { ok: boolean; feedbackStatus: string; code: string };
  assert.equal(state.writes, 1); assert.equal(state.maintenance, true);
  assert.equal(result.ok, true); assert.equal(result.feedbackStatus, "warning");
  assert.equal(result.code, "committed_cache_revalidation_pending"); assert.equal(state.cacheCalls.length, 2);
});
await check("maintenance: invalid input remains non-mutating", async () => {
  await assert.rejects(() => general.updateMaintenanceModeAction("yes" as unknown as boolean));
  assert.equal(state.writes, 0); assert.equal(state.reads, 0); assert.equal(state.cacheCalls.length, 0);
});
await check("media settings: cache failure cannot report that nothing was saved", async () => {
  state.cacheFailures = 99;
  const result = await media.updateMediaSettingsAction(previous, mediaInput());
  assert.equal(state.writes, 1); assert.ok(state.settings.has("media.settings"));
  assert.equal(result.status, "warning"); assert.equal(result.code, "committed_cache_revalidation_pending");
  assert.ok(result.savedRevision); assert.equal(state.cacheCalls.length, 2);
});
await check("media settings: transient cache retry preserves one write", async () => {
  state.cacheFailures = 1;
  assert.equal((await media.updateMediaSettingsAction(previous, mediaInput())).status, "success");
  assert.equal(state.writes, 1); assert.equal(state.cacheCalls.length, 2);
});
for (const id of ["-1", "1.5", "9007199254740992"]) {
  await check(`menu update: invalid identity ${id} rejected before reads or writes`, async () => {
    const result = await redirectOf(() => menus.updateMenu(menuInput(id)));
    assert.notEqual(result.searchParams.get("message"), "تم تحديث القائمة.");
    assert.equal(state.reads, 0); assert.equal(state.writes, 0); assert.equal(state.audits, 0);
  });
}
await check("menu update: absent target cannot claim successful save", async () => {
  state.missingMenu = true;
  const result = await redirectOf(() => menus.updateMenu(menuInput("31")));
  assert.notEqual(result.searchParams.get("message"), "تم تحديث القائمة.");
  assert.equal(state.writes, 0); assert.equal(state.audits, 0); assert.equal(state.cacheCalls.length, 0);
});
await check("menu update: cache exhaustion preserves committed redirect and warning kind", async () => {
  state.cacheFailures = 99;
  const result = await redirectOf(() => menus.updateMenu(menuInput("31")));
  assert.equal(state.writes, 1); assert.equal(state.audits, 1); assert.equal(state.cacheCalls.length, 2);
  assert.equal(result.searchParams.get("notice"), "committed_cache_revalidation_pending");
  assert.ok(result.searchParams.get("message")?.startsWith("تم تحديث القائمة."));
  assert.equal(result.searchParams.get("message")?.includes("مزامنة ارتباطات الميديا"), false);
});
await check("menu update: transient cache retry never repeats persistence", async () => {
  state.cacheFailures = 1;
  const result = await redirectOf(() => menus.updateMenu(menuInput("31")));
  assert.equal(state.writes, 1); assert.equal(state.audits, 1);
  assert.equal(result.searchParams.get("message"), "تم تحديث القائمة.");
  assert.equal(state.cacheCalls.filter((item) => item === "tag:navigation").length, 2);
});
await check("menu update: duplicate identity cannot silently choose one target", async () => {
  const data = menuInput("31"); data.append("id", "32");
  await redirectOf(() => menus.updateMenu(data));
  assert.equal(state.reads, 0); assert.equal(state.writes, 0);
});
await check("menu list: embedded counts preserve rows with one bounded menu read", async () => {
  state.menuListRead = true;
  const result = await menusPage.default({ searchParams: Promise.resolve({}) });
  const rows = result.props.menus as Array<{ id: number; item_count: number }>;
  assert.deepEqual(rows.map(({ id, item_count }) => [id, item_count]), [[11, 3], [12, 0]]);
  assert.equal(state.menuListColumns.includes("menu_items(count)"), true);
  assert.equal(state.reads, 1);
  assert.equal(state.menuItemReads, 0);
});
await check("menu list: failed aggregate read reports failure without false counts", async () => {
  state.menuListRead = true;
  state.menuListFailure = true;
  const result = await menusPage.default({ searchParams: Promise.resolve({}) });
  assert.deepEqual(result.props.menus, []);
  assert.match(result.props.loadError, /isolated list read failure/);
  assert.equal(state.reads, 1);
  assert.equal(state.menuItemReads, 0);
});

// Every newly adopted Menu action executes its real input/domain/result path.
// RPC and transport completion here are isolated acknowledgements, not SQL/RLS proof.
const menuActionRoot = "src/app/admin/pages-blocks/menus/menu-actions";
const menuBulk = load<typeof import("../src/app/admin/pages-blocks/menus/menu-actions/bulk.ts")>(`${menuActionRoot}/bulk.ts`);
const menuDelete = load<typeof import("../src/app/admin/pages-blocks/menus/menu-actions/delete.ts")>(`${menuActionRoot}/delete.ts`);
const menuDuplicate = load<typeof import("../src/app/admin/pages-blocks/menus/menu-actions/duplicate.ts")>(`${menuActionRoot}/duplicate.ts`);
const menuImport = load<typeof import("../src/app/admin/pages-blocks/menus/menu-actions/import.ts")>(`${menuActionRoot}/import.ts`);
const menuItemDelete = load<typeof import("../src/app/admin/pages-blocks/menus/menu-actions/items-delete.ts")>(`${menuActionRoot}/items-delete.ts`);
const menuItemSave = load<typeof import("../src/app/admin/pages-blocks/menus/menu-actions/items-save.ts")>(`${menuActionRoot}/items-save.ts`);
const menuItemStatus = load<typeof import("../src/app/admin/pages-blocks/menus/menu-actions/items-status.ts")>(`${menuActionRoot}/items-status.ts`);
const menuStatus = load<typeof import("../src/app/admin/pages-blocks/menus/menu-actions/menu-status.ts")>(`${menuActionRoot}/menu-status.ts`);
function menuMutationInput(values: Record<string, string> = {}) {
  const input = new FormData();
  for (const [key, value] of Object.entries({ id: "31", menu_id: "31", label: "Proof item",
    menu_item_is_parent: "true", is_visible: "true", is_active: "true", ...values })) input.set(key, value);
  return input;
}
const importedMenuItems = [{ id: 1, parent_id: null, label: "Parent", href: "/about" },
  { id: 2, parent_id: 1, label: "Child", href: "#section" }];
type MenuProofResult = { ok: boolean; code: string; message: string; feedbackStatus?: string; menuId?: number };
type MenuMutationCase = { name: string; invoke: () => Promise<unknown>; message: string;
  table: string; operation: string; payload: Record<string, unknown>; filters: Record<string, unknown>;
  redirectPath?: string; media: boolean; menuId?: number };
const parentItemPayload = { parent_id: null, label: "Proof item", item_type: "parent", href: "#",
  linked_type: null, linked_id: null, anchor: null, target: "_self", css_class: null,
  style_preset: "default", is_visible: true, sort_order: 0 };
const menuMutationCases: MenuMutationCase[] = [
  ...(["show", "hide"] as const).map((action) => ({ name: `bulk ${action}`, invoke: () => {
    const input = menuMutationInput({ bulk_action: action }); input.append("menu_ids", "31"); input.append("menu_ids", "31");
    return menuBulk.bulkMenuAction(input);
  }, message: action === "show" ? "تم إظهار القوائم المحددة." : "تم إخفاء القوائم المحددة.", table: "menus",
  operation: "update", payload: { is_active: action === "show" }, filters: { id: [31] }, media: false })),
  { name: "clear", invoke: () => menuBulk.clearMenuItems(menuMutationInput()), message: "تم تفريغ عناصر القائمة.",
    table: "menu_tree", operation: "clear_menu", payload: {}, filters: { menu_id: 31 }, redirectPath: "/admin/pages-blocks/menus", media: true },
  { name: "delete", invoke: () => menuDelete.deleteMenu(menuMutationInput()), message: "تم حذف القائمة.",
    table: "menu_tree", operation: "delete_menu", payload: {}, filters: { menu_id: 31 }, media: true },
  { name: "duplicate", invoke: () => menuDuplicate.duplicateMenu(menuMutationInput()), message: "تم نسخ القائمة كمسودة مخفية.",
    table: "menu_tree", operation: "duplicate_menu", payload: {}, filters: { menu_id: 31 }, media: true, menuId: 91 },
  { name: "duplicate item", invoke: () => menuDuplicate.duplicateMenuItem(menuMutationInput({ id: "41" })),
    message: "تم نسخ العنصر كمسودة مخفية.", table: "menu_tree", operation: "duplicate_item", payload: { item_id: 41 },
    filters: { menu_id: 31 }, redirectPath: "/admin/pages-blocks/menus/31", media: true },
  { name: "import", invoke: () => { const input = menuMutationInput();
    input.set("json_file", new File([JSON.stringify(importedMenuItems)], "proof.json", { type: "application/json" }));
    return menuImport.importMenuJson(input);
  }, message: "تم استيراد عناصر القائمة كمسودات مخفية.", table: "menu_tree", operation: "import",
    payload: { items: importedMenuItems }, filters: { menu_id: 31 }, redirectPath: "/admin/pages-blocks/menus", media: true },
  { name: "delete item", invoke: () => menuItemDelete.deleteMenuItem(menuMutationInput({ id: "41" })),
    message: "تم حذف العنصر.", table: "menu_tree", operation: "delete_item", payload: { item_id: 41 }, filters: { menu_id: 31 }, media: true },
  { name: "create item", invoke: () => menuItemSave.createMenuItem(menuMutationInput()), message: "تم إضافة عنصر للقائمة.",
    table: "menu_tree", operation: "save_item", payload: { item: { menu_id: 31, ...parentItemPayload } },
    filters: { menu_id: 31 }, redirectPath: "/admin/pages-blocks/menus/31", media: true },
  { name: "update item", invoke: () => menuItemSave.updateMenuItem(menuMutationInput({ id: "41" })), message: "تم تحديث العنصر.",
    table: "menu_tree", operation: "save_item", payload: { item: { id: 41, ...parentItemPayload } },
    filters: { menu_id: 31 }, redirectPath: "/admin/pages-blocks/menus/31", media: true },
  { name: "menu visibility", invoke: () => menuStatus.toggleMenuVisibility(menuMutationInput()), message: "تم تغيير حالة القائمة.",
    table: "menus", operation: "update", payload: { is_active: true }, filters: { id: 31 }, media: false },
  { name: "item visibility", invoke: () => menuItemStatus.toggleMenuItemVisibility(menuMutationInput({ id: "41" })), message: "تم تغيير حالة العنصر.",
    table: "menu_items", operation: "update", payload: { is_visible: true }, filters: { id: 41 }, media: false },
];
function withoutTimestamp(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutTimestamp);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value)
    .filter(([key]) => key !== "updated_at").map(([key, item]) => [key, withoutTimestamp(item)]));
  return value;
}
let menuPostCommitCases = 0;
for (const candidate of menuMutationCases) {
  for (const scenario of ["success", "transient", "exhausted", ...(candidate.media ? ["media", "combined"] : [])]) {
    await check(`menu ${candidate.name}: ${scenario} preserves single commit and result`, async () => {
      state.menuMutation = true; state.mediaWarning = scenario === "media" || scenario === "combined";
      state.cacheFailures = scenario === "transient" ? 1 : scenario === "exhausted" || scenario === "combined" ? 99 : 0;
      const cachePending = state.cacheFailures === 99;
      const notice = cachePending ? "committed_cache_revalidation_pending" : state.mediaWarning ? "saved_with_media_sync_warning" : null;
      let message: string;
      if (candidate.redirectPath) {
        const result = await redirectOf(candidate.invoke);
        assert.equal(result.pathname, candidate.redirectPath);
        assert.equal(result.searchParams.get("notice"), notice);
        message = result.searchParams.get("message") ?? "";
      } else {
        const result = await candidate.invoke() as MenuProofResult;
        assert.equal(result.ok, true);
        assert.equal(result.code, notice ?? "saved");
        assert.equal(result.feedbackStatus, notice ? "warning" : "success");
        assert.equal(result.menuId, candidate.menuId);
        message = result.message;
      }
      assert.equal(state.writes, 1);
      assert.deepEqual(withoutTimestamp(state.mutations), [{ table: candidate.table, operation: candidate.operation,
        payload: candidate.payload, filters: candidate.filters }]);
      assert.equal(state.cacheCalls.filter((item) => item === "tag:navigation").length, scenario === "success" || scenario === "media" ? 1 : 2);
      if (cachePending) assert.equal(state.cacheCalls.length, 2);
      if (!notice) assert.equal(message, candidate.message);
      else assert.ok(message.startsWith(candidate.message));
      assert.equal(message.includes("تعذر تحديث العرض فورًا"), cachePending);
      assert.equal(message.includes("مزامنة ارتباطات الميديا"), state.mediaWarning);
      menuPostCommitCases++;
    });
  }
  await check(`menu ${candidate.name}: rejected persistence performs no cache work`, async () => {
    state.menuMutation = true; state.writeFailure = true;
    if (candidate.redirectPath) {
      const result = await redirectOf(candidate.invoke);
      assert.notEqual(result.searchParams.get("message"), candidate.message);
      assert.notEqual(result.searchParams.get("notice"), "committed_cache_revalidation_pending");
    } else assert.equal((await candidate.invoke() as MenuProofResult).ok, false);
    assert.equal(state.writes, 0); assert.equal(state.mutations.length, 0); assert.equal(state.cacheCalls.length, 0);
    menuPostCommitCases++;
  });
}
for (const candidate of [{ file: "menu-status.ts", exportName: "toggleMenuVisibility" },
  { file: "duplicate.ts", exportName: "duplicateMenu" }]) {
  await check(`menu negative control rejects unbounded ${candidate.exportName}`, async () => {
    state.menuMutation = true; state.cacheFailures = 99;
    const filename = path.resolve(root, menuActionRoot, candidate.file);
    const original = readFileSync(filename, "utf8");
    const mutated = original.replace(/await runBoundedPublicCacheRevalidation\(\(\) => revalidateNavigation\(([^)]*)\)\.then\(\(\) => undefined\)\)/,
      "await (async () => { await revalidateNavigation($1); return { ok: true }; })()");
    assert.notEqual(mutated, original);
    sourceOverrides.set(filename, mutated); modules.clear();
    try {
      const action = load<Record<string, (input: FormData) => Promise<MenuProofResult>>>(filename)[candidate.exportName];
      const result = await action(menuMutationInput()).catch(() => null);
      assert.equal(result?.ok ?? false, false);
      assert.equal(state.writes, 1); assert.equal(state.cacheCalls.length, 1);
    } finally { sourceOverrides.delete(filename); modules.clear(); }
  });
}
console.log(`Menu post-commit matrix: ${menuMutationCases.length} affected action paths, ${menuPostCommitCases} failure/success cases, 2 lost-boundary negative controls.`);

// Actual existing Menu/Link bridge round-trips. No new download inference or
// registry: the persisted Menu target is separate from inferred link kind.
const menuBridge = load<typeof import("../src/lib/admin/links/menu-bridge")>("src/lib/admin/links/menu-bridge.ts");
const linkSerialize = load<typeof import("../src/lib/admin/links/serialize")>("src/lib/admin/links/serialize.ts");
const linkTypes = load<typeof import("../src/lib/admin/links/types")>("src/lib/admin/links/types.ts");
const asRow = (c: ReturnType<typeof menuBridge.adminLinkToMenuItemColumns>) => ({
  item_type:c.itemType,href:c.href,linked_type:c.linkedType,linked_id:c.linkedId,anchor:c.anchor,target:c.target,
});
await check("menu link: PDF target survives actual unchanged reopen and resave without inferred Download kind",async()=>{
  const href="/files/projects/document-1782017403551.pdf";
  const saved=menuBridge.adminLinkToMenuItemColumns({link_kind:"download",href,target:"_blank"},href);
  const reopened=menuBridge.menuItemToAdminLink(asRow(saved));
  assert.equal(saved.itemType,"custom");assert.equal(reopened.link_kind,"legacy");
  assert.equal(reopened.href,href);assert.equal(reopened.target,"_blank");
  assert.deepEqual(menuBridge.adminLinkToMenuItemColumns(reopened,href),saved);
  assert.equal(state.writes,0);assert.equal(state.audits,0);
});
for(const item_type of ["page","custom"])for(const href of ["/files/projects/document-1782017403551.pdf","/unknown-custom","/about","#section","mailto:test@example.invalid","tel:123","https://example.invalid/path"])for(const target of ["_blank","_self"]){
  await check("menu fallback preserves stored target and existing inference: "+[item_type,href,target].join("/"),async()=>{
    const row={item_type,href,linked_type:null,linked_id:null,anchor:null,target};
    const inferred=linkSerialize.deserializeAdminLink({href,target,anchor:null}),actual=menuBridge.menuItemToAdminLink(row);
    assert.deepEqual(actual,{...inferred,target});
    const resaved=menuBridge.adminLinkToMenuItemColumns(actual,href);
    // Explicit Anchor normalization is still canonical; all other kinds retain the target.
    assert.equal(resaved.target,actual.link_kind==="anchor"?"_self":target);
    assert.equal(actual.href,inferred.href);assert.equal(actual.link_kind,inferred.link_kind);
  });
}
for(const target of ["unexpected","",null,undefined])await check("menu fallback normalizes unsupported target "+String(target),async()=>{
 const row={item_type:"custom",href:"/owned-local",linked_type:null,linked_id:null,anchor:null,target} as unknown as Parameters<typeof menuBridge.menuItemToAdminLink>[0];
 assert.equal(menuBridge.menuItemToAdminLink(row).target,"_self");
});
for(const item_type of ["page","custom","parent"])for(const href of [null,"","   "])await check("menu empty/parent keeps canonical none "+item_type+"/"+String(href),async()=>{
 assert.deepEqual(menuBridge.menuItemToAdminLink({item_type,href,linked_type:null,linked_id:null,anchor:null,target:"_blank"}),linkSerialize.emptyAdminLink());
});
const kindFixtures:Record<(typeof linkTypes.ADMIN_LINK_KINDS)[number],import("../src/lib/admin/links/types").AdminLinkValue>={
 internal:{link_kind:"internal",linked_type:"topics",linked_id:17,href:"/topics/example",anchor:"section",target:"_blank"},
 static_route:{link_kind:"static_route",linked_type:"static_routes",href:"/about",meta:{route_key:"about"},target:"_blank"},
 external:{link_kind:"external",href:"https://example.invalid",target:"_self"},
 email:{link_kind:"email",href:"mailto:test@example.invalid",target:"_blank"},
 phone:{link_kind:"phone",href:"tel:123",target:"_blank"},
 anchor:{link_kind:"anchor",href:"#section",anchor:"section",target:"_self"},
 download:{link_kind:"download",href:"/files/example.pdf",target:"_blank"},
 legacy:{link_kind:"legacy",href:"/unregistered",target:"_self"},
 none:linkSerialize.emptyAdminLink(),
};
await check("menu regression fixtures derive all existing link kinds",async()=>assert.deepEqual(Object.keys(kindFixtures).sort(),[...linkTypes.ADMIN_LINK_KINDS].sort()));
for(const kind of linkTypes.ADMIN_LINK_KINDS)await check("menu existing link kind retains current column semantics: "+kind,async()=>{
 const value=kindFixtures[kind],href=value.href??"",columns=menuBridge.adminLinkToMenuItemColumns(value,href),row=asRow(columns);
 const reopened=menuBridge.menuItemToAdminLink(row);
 if(kind==="none"){assert.deepEqual(menuBridge.menuItemToAdminLink({...row,item_type:"parent"}),linkSerialize.emptyAdminLink());return;}
 assert.equal(reopened.target,kind==="anchor"?"_self":value.target);
 assert.equal(reopened.href,value.href);if(kind==="internal")assert.deepEqual([reopened.linked_type,reopened.linked_id,reopened.anchor],["topics",17,"section"]);
 if(kind==="external")assert.equal(reopened.link_kind,"external");if(kind==="anchor")assert.equal(reopened.link_kind,"anchor");
});
for(const linked_type of linkTypes.LINKED_RESOURCE_TYPES)await check("menu typed resource projection unaffected: "+linked_type,async()=>{
 const value={link_kind:"internal" as const,linked_type,linked_id:19,href:"/owned-resource",target:"_blank" as const},row=asRow(menuBridge.adminLinkToMenuItemColumns(value,"/owned-resource"));
 const reopened=menuBridge.menuItemToAdminLink(row);assert.equal(reopened.link_kind,"internal");assert.equal(reopened.linked_type,linked_type);assert.equal(reopened.linked_id,19);assert.equal(reopened.target,"_blank");
});
await check("menu explicit Anchor ignores unsupported saved blank target as before",async()=>{
 assert.equal(menuBridge.menuItemToAdminLink({item_type:"anchor",href:"#section",linked_type:null,linked_id:null,anchor:"section",target:"_blank"}).target,"_self");
});

if (failures.length) throw new Error(`${failures.length} remaining settings/menu proof failures: ${failures.join(", ")}`);
console.log("Remaining settings/menu proof: actual action input, persistence, output and bounded-cache failure boundaries passed; no live mutations.");
