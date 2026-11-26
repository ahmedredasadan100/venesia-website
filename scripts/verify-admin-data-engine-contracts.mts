import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { fileURLToPath } from "node:url";
import { QueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { CONTENT_STATUS_VALUES } from "../src/lib/admin/content/content-status-metadata.ts";
import { isContentType } from "../src/lib/admin/content/content-types.ts";

import {
  AdminEntityListQueryValidationError,
  isSameAdminEntityListScope,
  normalizeAdminEntityListQuery,
  normalizeAdminEntityListQueryWithRouteParams,
  parseAdminEntityListRequestQuery,
  serializeAdminEntityListQuery,
  writeAdminEntityListQuery,
  type AdminEntityListQueryContract,
  type AdminEntityListResult,
} from "../src/lib/admin/entity-list/data-engine/contracts.ts";
import {
  AdminEntityListPageNormalizationError,
  loadNormalizedAdminEntityListPage,
} from "../src/lib/admin/entity-list/data-engine/adapter.ts";
import { adminEntityListQueryKeys } from "../src/lib/admin/entity-list/data-engine/query-keys.ts";
import {
  removeAdminEntityRows,
  replaceExistingAdminEntityRows,
  setAdminEntityListCachesInScope,
} from "../src/lib/admin/entity-list/data-engine/instant-mutation-cache.ts";
import { cacheNormalizedAdminEntityListResult } from "../src/lib/admin/entity-list/data-engine/normalized-result-cache.ts";
import { activityLogQueryContract } from "../src/lib/admin/audit/entity-list-contract.ts";
import { redirectsQueryContract } from "../src/lib/admin/redirects/entity-list-contract.ts";
import { topicsWithoutImageQueryContract } from "../src/lib/admin/media-catalog/topics-without-image-entity-list-contract.ts";
import {
  buildAdminListSearchOrFilter,
  escapeAdminListSearchTerm,
} from "../src/lib/admin/admin-list-search.ts";
import {
  ADMIN_COLLECTION_SURFACE_ADOPTION,
  type AdminCollectionSurfaceInventoryEntry,
} from "../src/lib/admin/interaction-system/adoption-manifest.ts";
import { collectAdminNavigationAdoptionFailures } from "./lib/admin-navigation-source-proof.mts";
import { withAdminActionSettledResult } from "../src/lib/admin/admin-action-result.ts";

type Filters = { status: "all" | "published"; category: number | null };
type SortField =
  | "title"
  | "status"
  | "content_type"
  | "category"
  | "series"
  | "featured"
  | "seo"
  | "created_at";

const contract: AdminEntityListQueryContract<Filters, SortField> = {
  mode: "server-page",
  filtersSchema: z.strictObject({
    status: z.enum(["all", "published"]),
    category: z.number().int().positive().nullable(),
  }),
  sortFields: [
    "title",
    "status",
    "content_type",
    "category",
    "series",
    "featured",
    "seo",
    "created_at",
  ],
  defaultSort: { field: "title", direction: "asc" },
  defaultPageSize: 10,
  pageSizeOptions: [10, 20, 50],
  maxPageSize: 50,
  searchMinLength: 2,
  rawFilterSchemas: {
    status: z.enum(["all", "published"]),
    category: z.string().regex(/^[1-9]\d{0,8}$/),
  },
  parseFilters(params) {
    const category = Number(params.get("category"));
    return {
      status: params.get("status") === "published" ? "published" : "all",
      category: Number.isInteger(category) && category > 0 ? category : null,
    };
  },
  writeFilters(filters, params) {
    params.delete("status");
    params.delete("category");
    if (filters.status !== "all") params.set("status", filters.status);
    if (filters.category) params.set("category", String(filters.category));
  },
};

const routeOwnedContract: AdminEntityListQueryContract<
  { projectId: number; visibility: "all" | "visible" | "hidden" },
  "sort_order"
> = {
  mode: "bounded-client",
  filtersSchema: z.strictObject({
    projectId: z.number().int().positive(),
    visibility: z.enum(["all", "visible", "hidden"]),
  }),
  sortFields: ["sort_order"],
  defaultSort: { field: "sort_order", direction: "asc" },
  defaultPageSize: 10,
  pageSizeOptions: [10],
  maxPageSize: 10,
  searchMinLength: 1,
  rawFilterSchemas: {},
  parseFilters(params) {
    return {
      projectId: Number(params.get("project_id")),
      visibility:
        params.get("visibility") === "visible" ||
        params.get("visibility") === "hidden"
          ? params.get("visibility") as "visible" | "hidden"
          : "all",
    };
  },
  writeFilters(filters, params) {
    params.set("project_id", String(filters.projectId));
    params.delete("visibility");
    if (filters.visibility !== "all") {
      params.set("visibility", filters.visibility);
    }
  },
};

const normalized = normalizeAdminEntityListQuery(
  contract,
  "z=preserved&status=invalid&category=-1&sort=unsafe_desc&page=-2&limit=999&q=%20+a%20",
);
assert.deepEqual(normalized, {
  search: "",
  filters: { status: "all", category: null },
  sort: { field: "title", direction: "asc" },
  page: 1,
  pageSize: 10,
  mode: "server-page",
});

const equivalent = normalizeAdminEntityListQuery(
  contract,
  "limit=10&page=1&sort=title_asc",
);
assert.equal(
  serializeAdminEntityListQuery(normalized),
  serializeAdminEntityListQuery(equivalent),
);
assert.deepEqual(
  adminEntityListQueryKeys.query("example", normalized),
  adminEntityListQueryKeys.query("example", equivalent),
);

const populated = normalizeAdminEntityListQuery(
  contract,
  "q=hello++world&status=published&category=4&sort=created_at_desc&page=3&limit=20",
);
const url = writeAdminEntityListQuery(
  contract,
  populated,
  new URLSearchParams("notice=saved"),
);
assert.equal(
  url.toString(),
  "category=4&limit=20&notice=saved&page=3&q=hello+world&sort=created_at_desc&status=published",
);
assert.deepEqual(normalizeAdminEntityListQuery(contract, url), populated);

// Strict request-boundary parsing: invalid raw input must be rejected,
// never silently defaulted.
function assertRejected(label: string, raw: string) {
  assert.throws(
    () => parseAdminEntityListRequestQuery(contract, raw),
    AdminEntityListQueryValidationError,
    `expected rejection for ${label}: ${raw}`,
  );
}

assertRejected("invalid page", "page=abc");
assertRejected("zero page", "page=0");
assertRejected("negative page", "page=-2");
assertRejected("invalid limit", "limit=abc");
assertRejected("unsupported limit", "limit=15");
assertRejected("oversized limit", "limit=9999");
assertRejected("invalid sort field", "sort=unsafe_desc");
assertRejected("invalid sort direction", "sort=title_up");
assertRejected("invalid status", "status=bogus");
assertRejected("malformed category id", "category=-1");
assertRejected("non-numeric category id", "category=abc");
assertRejected("unknown parameter", "table=admin_users");
assertRejected("repeated parameter", "page=1&page=2");

// Valid raw queries pass through to canonical normalization.
assert.deepEqual(
  parseAdminEntityListRequestQuery(contract, "page=2&limit=20&sort=created_at_desc&status=published&category=4&q=hello"),
  normalizeAdminEntityListQuery(contract, "page=2&limit=20&sort=created_at_desc&status=published&category=4&q=hello"),
);
// Omitted params fall back to canonical defaults.
assert.deepEqual(parseAdminEntityListRequestQuery(contract, ""), normalized);
// Canonical URL writer emits only strict-parseable output (round trip).
assert.deepEqual(
  parseAdminEntityListRequestQuery(contract, writeAdminEntityListQuery(contract, populated)),
  populated,
);
// Canonical defaults do not pollute the URL.
assert.equal(writeAdminEntityListQuery(contract, normalized).toString(), "");

const routeRestoredTrackingQuery = normalizeAdminEntityListQueryWithRouteParams(
  routeOwnedContract,
  "visibility=hidden",
  { project_id: "2" },
);
assert.deepEqual(routeRestoredTrackingQuery.filters, {
  projectId: 2,
  visibility: "hidden",
});
const routeOwnedTrackingQuery = normalizeAdminEntityListQueryWithRouteParams(
  routeOwnedContract,
  "project_id=999&visibility=visible",
  { project_id: "2" },
);
assert.deepEqual(routeOwnedTrackingQuery.filters, {
  projectId: 2,
  visibility: "visible",
});

for (const field of [
  "title",
  "status",
  "content_type",
  "category",
  "series",
  "featured",
  "seo",
] as const) {
  for (const direction of ["asc", "desc"] as const) {
    const parsed = parseAdminEntityListRequestQuery(
      contract,
      `sort=${field}_${direction}`,
    );
    assert.deepEqual(parsed.sort, { field, direction });
    assert.equal(
      writeAdminEntityListQuery(contract, parsed).get("sort"),
      field === "title" && direction === "asc"
        ? null
        : `${field}_${direction}`,
    );
  }
}

// Phase 1 adopters use the same strict boundary and canonical URL writer.
const redirectQuery = parseAdminEntityListRequestQuery(
  redirectsQueryContract,
  "q=%2Fold&type=301&status=active&page=2&limit=20",
);
assert.equal(redirectQuery.page, 2);
assert.equal(redirectQuery.pageSize, 20);
assert.deepEqual(redirectQuery.filters, {
  status: "active",
  redirectType: "301",
});
assert.equal(
  writeAdminEntityListQuery(redirectsQueryContract, redirectQuery).toString(),
  "limit=20&page=2&q=%2Fold&status=active&type=301",
);
assert.throws(
  () => parseAdminEntityListRequestQuery(redirectsQueryContract, "status=all"),
  AdminEntityListQueryValidationError,
);

assert.equal(buildAdminListSearchOrFilter(["title"], "   "), "");
assert.equal(
  buildAdminListSearchOrFilter(
    ["source_path", "destination_path"],
    "/foo&bar?x=1,(a).",
  ),
  'source_path.ilike."%/foo&bar?x=1,(a).%",destination_path.ilike."%/foo&bar?x=1,(a).%"',
);
assert.equal(escapeAdminListSearchTerm("50%_*"), "50\\%\\_\\*");
assert.equal(escapeAdminListSearchTerm('a"b\\c'), 'a\\"b\\\\c');
assert.throws(
  () => buildAdminListSearchOrFilter(["title,deleted_at"], "unsafe"),
  TypeError,
);
// The installed client transports the quoted operand unchanged. PostgreSQL
// pattern behavior is tested independently in the existing search-boundary gate.
const searchWireCases = [
  ['qa plain', 'ilike', '%qa plain%'],
  ['  عربية  ', 'ilike', '%عربية%'],
  ['50%', 'ilike', String.raw`%50\%%`],
  ['under_score', 'ilike', String.raw`%under\_score%`],
  ['quote"mark', 'ilike', String.raw`%quote\"mark%`],
  ['back\\slash', 'ilike', String.raw`%back\\slash%`],
  ['a*b', 'imatch', String.raw`a\*b`],
  ['*.[x]+?(a)|^$' + '{2}', 'imatch', String.raw`\*\.\[x\]\+\?\(a\)\|\^\$\{2\}`],
  ['a*"\\b_%', 'imatch', String.raw`a\*"\\b_%`],
] as const;
const searchWireRequests: URL[] = [];
const searchClient = createClient('https://abcdefghijklmnopqrst.supabase.co', 'controlled-public-key', {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  global: { fetch: async (input) => {
    searchWireRequests.push(new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url));
    return new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } });
  } },
});
for (const [term, operator, pattern] of searchWireCases) {
  const fields = ['title', 'slug'];
  const filter = buildAdminListSearchOrFilter(fields, term);
  assert.equal(filter, fields.map(field => field + '.' + operator + '.' + JSON.stringify(pattern)).join(','));
  const response = await searchClient.from('controlled_search_rows').select('id').or(filter);
  assert.equal(response.error, null);
  const request = searchWireRequests.at(-1)!;
  assert.equal(request.origin, 'https://abcdefghijklmnopqrst.supabase.co');
  assert.equal(request.pathname, '/rest/v1/controlled_search_rows');
  assert.equal(request.searchParams.get('or'), '(' + filter + ')');
  assert.equal(request.searchParams.get('select'), 'id');
  assert.deepEqual([...request.searchParams.keys()].sort(), ['or', 'select']);
}
assert.equal(searchWireRequests.length, searchWireCases.length);
for (const badField of ['title,deleted_at', 'title.ilike.x', 'title)', 'title\\', '1title']) {
  assert.throws(() => buildAdminListSearchOrFilter([badField], 'literal*'), TypeError);
}
console.log(JSON.stringify({ searchWireContract: 'pass', cases: searchWireCases.length, invalidFields: 5, actualNetwork: false }));


// Real installed SDK transport parsing plus the actual shared normalizer.
// The controlled endpoint models retained r65 PGRST103; it is not a native API claim.
function rangeFixture(totals: number[]) {
  const requests: { offset: number; limit: number; status: number; search: string | null; order: string | null }[] = [];
  const client = createClient("http://127.0.0.1:54321", "controlled-range-only", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: async (input, init) => {
      assert.equal(init?.method, "GET");
      const url = new URL(String(input));
      assert.equal(url.origin, "http://127.0.0.1:54321");
      const offset = Number(url.searchParams.get("offset") ?? 0);
      const limit = Number(url.searchParams.get("limit"));
      const total = totals[Math.min(requests.length, totals.length - 1)];
      const status = offset > 0 && offset >= total ? 416 : total > limit ? 206 : 200;
      requests.push({ offset, limit, status, search: url.searchParams.get("or"), order: url.searchParams.get("order") });
      if (status === 416) return new Response(JSON.stringify({ code: "PGRST103", message: "Requested range not satisfiable", details: "The error prose is deliberately not a count contract", hint: null }), { status, headers: { "content-type": "application/json", "content-range": "*/" + total } });
      const rows = Array.from({ length: Math.min(limit, Math.max(0, total - offset)) }, (_, index) => ({ id: offset + index + 1, title: "Row " + (offset + index + 1), slug: "row-" + (offset + index + 1), status: "published", content_type: "article", category_slug: null, updated_at: "2026-01-01T00:00:00Z", actor_username: "qa", actor_admin_user_id: 1, action: "fixture_read", entity_type: null, entity_id: null, entity_label: null, metadata: {}, ip_address: null, user_agent: null, created_at: "2026-01-01T00:00:00Z" }));
      return new Response(JSON.stringify(rows), { status, headers: { "content-type": "application/json", "content-range": rows.length ? `${offset}-${offset + rows.length - 1}/${total}` : `*/${total}` } });
    } },
  });
  const loadPage = async (page: number) => {
    const result = await client.from("range_fixture").select("id", { count: "exact" }).order("id").range((page - 1) * 10, page * 10 - 1);
    if (result.error) {
      assert.equal(result.count, null, "The installed SDK does not return a count on HTTP416.");
      throw Object.assign(new Error(result.error.message), { code: result.error.code });
    }
    assert.notEqual(result.count, null);
    return { rows: result.data, totalRows: result.count! };
  };
  return { client, requests, loadPage };
}
let rangeContractControls = 0;
const overflowFixture = rangeFixture([23]);
const overflow = await loadNormalizedAdminEntityListPage({ requestedPage: 999999, pageSize: 10, loadPage: overflowFixture.loadPage });
assert.deepEqual(overflow.rows.map(row => row.id), [21, 22, 23]);
assert.deepEqual({ page: overflow.page, totalRows: overflow.totalRows, totalPages: overflow.totalPages }, { page: 3, totalRows: 23, totalPages: 3 });
assert.deepEqual(overflowFixture.requests.map(row => [row.offset, row.status]), [[9999980, 416], [0, 206], [20, 206]]);
rangeContractControls += 3;
const emptyRangeFixture = rangeFixture([0]);
const emptyRange = await loadNormalizedAdminEntityListPage({ requestedPage: 999999, pageSize: 10, loadPage: emptyRangeFixture.loadPage });
assert.deepEqual(emptyRange, { rows: [], page: 1, totalRows: 0, totalPages: 1 });
assert.deepEqual(emptyRangeFixture.requests.map(row => row.offset), [9999980, 0]);
rangeContractControls += 2;
const validRangeFixture = rangeFixture([23]);
const validRange = await loadNormalizedAdminEntityListPage({ requestedPage: 2, pageSize: 10, loadPage: validRangeFixture.loadPage });
assert.deepEqual(validRange.rows.map(row => row.id), Array.from({ length: 10 }, (_, index) => index + 11));
assert.deepEqual(validRangeFixture.requests.map(row => row.offset), [10]);
rangeContractControls += 2;
for (const maxReads of [1, 2]) {
  const fixture = rangeFixture([23]);
  await assert.rejects(loadNormalizedAdminEntityListPage({ requestedPage: 999999, pageSize: 10, loadPage: fixture.loadPage, maxReads }), AdminEntityListPageNormalizationError);
  assert.equal(fixture.requests.length, maxReads);
  rangeContractControls += 2;
}
const shrinkingRangeFixture = rangeFixture([23, 23, 9]);
await assert.rejects(loadNormalizedAdminEntityListPage({ requestedPage: 999999, pageSize: 10, loadPage: shrinkingRangeFixture.loadPage }), AdminEntityListPageNormalizationError);
assert.deepEqual(shrinkingRangeFixture.requests.map(row => [row.offset, row.status]), [[9999980, 416], [0, 206], [20, 416]]);
rangeContractControls += 2;
for (const error of [Object.assign(new Error("permission"), { code: "42501" }), Object.assign(new Error("parse"), { code: "PGRST100" }), Object.assign(new Error("timeout"), { code: "PGRST003" }), new Error("Requested range not satisfiable"), "PGRST103", null]) {
  let calls = 0;
  await assert.rejects(loadNormalizedAdminEntityListPage({ requestedPage: 999999, pageSize: 10, loadPage: async () => { calls++; throw error; } }), actual => actual === error);
  assert.equal(calls, 1, "Unrelated failures must not be retried or reclassified as empty data.");
  rangeContractControls += 2;
}
const firstPageError = Object.assign(new Error("invalid first range"), { code: "PGRST103" });
let firstPageCalls = 0;
await assert.rejects(loadNormalizedAdminEntityListPage({ requestedPage: 1, pageSize: 10, loadPage: async () => { firstPageCalls++; throw firstPageError; } }), error => error === firstPageError);
assert.equal(firstPageCalls, 1);
rangeContractControls += 2;

// Execute both real lower readers with controlled SDK transport so accidentally
// dropping code in their Error wrappers cannot silently disable normalization.
function compileRangeReader(relativePath: string, client: ReturnType<typeof rangeFixture>["client"]) {
  const source = readFileSync(new URL(relativePath, import.meta.url), "utf8");
  const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
  const ports: Record<string, unknown> = {
    "server-only": {},
    "../../supabase-admin": { getSupabaseAdmin: () => client },
    "../admin-list-search": { buildAdminListSearchOrFilter },
    "../entity-list/data-engine/adapter": { loadNormalizedAdminEntityListPage },
    "../content/content-status-metadata": { CONTENT_STATUS_VALUES },
    "../content/content-types": { isContentType },
  };
  const exports: Record<string, (...args: never[]) => Promise<unknown>> = {};
  new Function("require", "exports", compiled)((name: string) => { assert.ok(Object.hasOwn(ports, name), `Unexpected reader dependency ${name}`); return ports[name]; }, exports);
  return exports;
}
for (const kind of ["audit", "report"] as const) {
  const fixture = rangeFixture([23]);
  const result = kind === "audit"
    ? await compileRangeReader("../src/lib/admin/audit/list-admin-audit-logs.ts", fixture.client).listAdminAuditLogs({ query: "isolated", page: 999999, pageSize: 10 } as never)
    : await loadNormalizedAdminEntityListPage({ requestedPage: 999999, pageSize: 10, loadPage: page => compileRangeReader("../src/lib/admin/media-catalog/reports.ts", fixture.client).queryTopicsWithoutImagePage({ query: "isolated", status: "all", contentType: "all", page, pageSize: 10, sortDirection: "asc" } as never) as Promise<{ rows: { id: number }[]; totalRows: number }> });
  const pageResult = result as { rows?: { id: number }[]; items?: { id: number }[]; totalRows?: number; total?: number; page: number };
  assert.deepEqual((pageResult.rows ?? pageResult.items ?? []).map(row => row.id), [21, 22, 23]);
  assert.equal(pageResult.page, 3);
  assert.deepEqual(fixture.requests.map(row => row.offset), [9999980, 0, 20]);
  assert.equal(new Set(fixture.requests.map(row => row.search)).size, 1, "Same filters must survive normalization.");
  assert.equal(new Set(fixture.requests.map(row => row.order)).size, 1, "Same ordering must survive normalization.");
  rangeContractControls += 5;
}
console.log(JSON.stringify({ rangeContract: "pass", controls: rangeContractControls, installedSdk: true, nativeApi: false, maxReads: 3 }));

const stablePageReads: number[] = [];
const stablePage = await loadNormalizedAdminEntityListPage({
  requestedPage: 2,
  pageSize: 10,
  loadPage: async (page) => {
    stablePageReads.push(page);
    return { rows: ["stable"], totalRows: 15 };
  },
});
assert.deepEqual(stablePageReads, [2]);
assert.deepEqual(stablePage, {
  rows: ["stable"],
  totalRows: 15,
  page: 2,
  totalPages: 2,
});

const shrinkingPageReads: number[] = [];
const shrinkingTotals = [20, 9, 9];
const shrinkingPage = await loadNormalizedAdminEntityListPage({
  requestedPage: 3,
  pageSize: 10,
  loadPage: async (page) => {
    shrinkingPageReads.push(page);
    return {
      rows: page === 1 ? ["final"] : [],
      totalRows: shrinkingTotals[shrinkingPageReads.length - 1] ?? 9,
    };
  },
});
assert.deepEqual(shrinkingPageReads, [3, 2, 1]);
assert.deepEqual(shrinkingPage, {
  rows: ["final"],
  totalRows: 9,
  page: 1,
  totalPages: 1,
});
await assert.rejects(
  loadNormalizedAdminEntityListPage({
    requestedPage: 5,
    pageSize: 10,
    maxReads: 2,
    loadPage: async (page) => ({ rows: [], totalRows: (page - 1) * 10 }),
  }),
  AdminEntityListPageNormalizationError,
);
await assert.rejects(
  loadNormalizedAdminEntityListPage({
    requestedPage: 1,
    pageSize: 10,
    loadPage: async () => ({ rows: [], totalRows: -1 }),
  }),
  TypeError,
);

const activityQuery = parseAdminEntityListRequestQuery(
  activityLogQueryContract,
  "actor=admin&dateFrom=2026-07-01&dateTo=2026-07-31&limit=50&page=3",
);
assert.equal(activityQuery.page, 3);
assert.equal(activityQuery.pageSize, 50);
assert.equal(activityQuery.filters.actorUsername, "admin");
assert.throws(
  () =>
    parseAdminEntityListRequestQuery(
      activityLogQueryContract,
      "dateFrom=31-07-2026",
    ),
  AdminEntityListQueryValidationError,
);

const reportQuery = parseAdminEntityListRequestQuery(
  topicsWithoutImageQueryContract,
  "q=missing&type=video&status=published&page=4",
);
assert.equal(reportQuery.pageSize, 10);
assert.deepEqual(reportQuery.filters, {
  status: "published",
  contentType: "video",
});
assert.throws(
  () =>
    parseAdminEntityListRequestQuery(
      topicsWithoutImageQueryContract,
      "page=abc",
    ),
  AdminEntityListQueryValidationError,
);
assert.throws(
  () =>
    parseAdminEntityListRequestQuery(
      topicsWithoutImageQueryContract,
      "limit=24",
    ),
  AdminEntityListQueryValidationError,
);

const cachedPages = [
  {
    rows: [
      { id: 1, title: "One" },
      { id: 2, title: "Two" },
      { id: 3, title: "Three" },
    ],
    pagination: { page: 1, pageSize: 3, totalRows: 4, totalPages: 2 },
    meta: { generatedAt: "2026-07-20T00:00:00.000Z", mode: "server-page" as const },
  },
  {
    rows: [{ id: 4, title: "Four" }],
    pagination: { page: 2, pageSize: 3, totalRows: 4, totalPages: 2 },
    meta: { generatedAt: "2026-07-20T00:00:00.000Z", mode: "server-page" as const },
  },
];

const replacedPages = cachedPages.map((page) =>
  replaceExistingAdminEntityRows(
    page,
    [
      { id: 4, title: "Four updated" },
      { id: 99, title: "Must not be inserted" },
    ],
    (row) => row.id,
  ));
assert.deepEqual(replacedPages[0].rows, cachedPages[0].rows);
assert.deepEqual(replacedPages[1].rows, [{ id: 4, title: "Four updated" }]);
assert.ok(replacedPages.every((page) => !page.rows.some((row) => row.id === 99)));
assert.deepEqual(
  replacedPages.map((page) => page.pagination.totalRows),
  [4, 4],
);

const afterLastPageRowDelete = cachedPages.map((page) =>
  removeAdminEntityRows(page, new Set([4])));
assert.deepEqual(afterLastPageRowDelete[0].rows, cachedPages[0].rows);
assert.deepEqual(afterLastPageRowDelete[1].rows, []);
assert.deepEqual(
  afterLastPageRowDelete.map((page) => page.pagination.totalRows),
  [3, 3],
);
assert.deepEqual(
  afterLastPageRowDelete.map((page) => page.pagination.totalPages),
  [1, 1],
);

const pageOneQuery = { ...normalized, page: 1, pageSize: 3 };
const pageTwoQuery = { ...normalized, page: 2, pageSize: 3 };
const differentSortQuery = {
  ...normalized,
  page: 1,
  pageSize: 3,
  sort: { field: "created_at" as const, direction: "desc" as const },
};
const differentPageSizeQuery = {
  ...normalized,
  page: 1,
  pageSize: 2,
};
const unrelatedSearchQuery = {
  ...normalized,
  search: "other",
  page: 1,
  pageSize: 3,
};
const unrelatedFilterQuery = {
  ...normalized,
  page: 1,
  pageSize: 3,
  filters: { status: "published" as const, category: null },
};
const unrelatedModeQuery = {
  ...normalized,
  page: 1,
  pageSize: 3,
  mode: "bounded-client" as const,
};
assert.equal(isSameAdminEntityListScope(pageOneQuery, pageTwoQuery), true);
assert.equal(isSameAdminEntityListScope(pageOneQuery, differentSortQuery), true);
assert.equal(isSameAdminEntityListScope(pageOneQuery, differentPageSizeQuery), true);
assert.equal(isSameAdminEntityListScope(pageOneQuery, unrelatedSearchQuery), false);
assert.equal(isSameAdminEntityListScope(pageOneQuery, unrelatedFilterQuery), false);
assert.equal(isSameAdminEntityListScope(pageOneQuery, unrelatedModeQuery), false);

type ScopeRow = { id: number; title: string };
const scopeMeta = {
  generatedAt: "2026-07-20T00:00:00.000Z",
  mode: "server-page" as const,
};
const scopeClient = new QueryClient({
  defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
});
scopeClient.setQueryData(
  adminEntityListQueryKeys.query("pages", pageOneQuery),
  {
    rows: [
      { id: 1, title: "One" },
      { id: 2, title: "Two" },
      { id: 3, title: "Three" },
    ],
    pagination: { page: 1, pageSize: 3, totalRows: 4, totalPages: 2 },
    meta: scopeMeta,
  } satisfies AdminEntityListResult<ScopeRow>,
);
scopeClient.setQueryData(
  adminEntityListQueryKeys.query("pages", pageTwoQuery),
  {
    rows: [{ id: 4, title: "Four" }],
    pagination: { page: 2, pageSize: 3, totalRows: 4, totalPages: 2 },
    meta: scopeMeta,
  } satisfies AdminEntityListResult<ScopeRow>,
);
scopeClient.setQueryData(
  adminEntityListQueryKeys.query("pages", differentSortQuery),
  {
    rows: [
      { id: 4, title: "Four" },
      { id: 3, title: "Three" },
      { id: 2, title: "Two" },
    ],
    pagination: { page: 1, pageSize: 3, totalRows: 4, totalPages: 2 },
    meta: scopeMeta,
  } satisfies AdminEntityListResult<ScopeRow>,
);
scopeClient.setQueryData(
  adminEntityListQueryKeys.query("pages", differentPageSizeQuery),
  {
    rows: [
      { id: 1, title: "One" },
      { id: 2, title: "Two" },
    ],
    pagination: { page: 1, pageSize: 2, totalRows: 4, totalPages: 2 },
    meta: scopeMeta,
  } satisfies AdminEntityListResult<ScopeRow>,
);
scopeClient.setQueryData(
  adminEntityListQueryKeys.query("pages", unrelatedSearchQuery),
  {
    rows: [{ id: 4, title: "Four" }],
    pagination: { page: 1, pageSize: 3, totalRows: 1, totalPages: 1 },
    meta: scopeMeta,
  } satisfies AdminEntityListResult<ScopeRow>,
);
scopeClient.setQueryData(
  adminEntityListQueryKeys.query("pages", unrelatedFilterQuery),
  {
    rows: [{ id: 4, title: "Four" }],
    pagination: { page: 1, pageSize: 3, totalRows: 2, totalPages: 1 },
    meta: scopeMeta,
  } satisfies AdminEntityListResult<ScopeRow>,
);
const relatedSnapshot = scopeClient.getQueriesData<AdminEntityListResult<ScopeRow>>({
  queryKey: adminEntityListQueryKeys.queries("pages"),
  predicate: (query) =>
    isSameAdminEntityListScope(
      JSON.parse(String(query.queryKey[3])) as typeof pageOneQuery,
      pageOneQuery,
    ),
});
assert.equal(relatedSnapshot.length, 4);
setAdminEntityListCachesInScope<ScopeRow, unknown>(
  scopeClient,
  "pages",
  pageOneQuery,
  (data) => removeAdminEntityRows(data, new Set([4])),
);
const readScoped = (query: typeof pageOneQuery) =>
  scopeClient.getQueryData<AdminEntityListResult<ScopeRow>>(
    adminEntityListQueryKeys.query("pages", query),
  )?.pagination;
assert.deepEqual(
  [
    readScoped(pageOneQuery)?.totalRows,
    readScoped(pageTwoQuery)?.totalRows,
    readScoped(differentSortQuery)?.totalRows,
    readScoped(differentPageSizeQuery)?.totalRows,
  ],
  [3, 3, 3, 3],
);
assert.deepEqual(
  [
    readScoped(pageOneQuery)?.totalPages,
    readScoped(pageTwoQuery)?.totalPages,
    readScoped(differentSortQuery)?.totalPages,
    readScoped(differentPageSizeQuery)?.totalPages,
  ],
  // pageSize 3 → ceil(3/3)=1; pageSize 2 → ceil(3/2)=2
  [1, 1, 1, 2],
);
assert.equal(readScoped(unrelatedSearchQuery)?.totalRows, 1);
assert.equal(readScoped(unrelatedFilterQuery)?.totalRows, 2);
relatedSnapshot.forEach(([key, value]) => scopeClient.setQueryData(key, value));
assert.deepEqual(
  [
    readScoped(pageOneQuery)?.totalRows,
    readScoped(pageTwoQuery)?.totalRows,
    readScoped(differentSortQuery)?.totalRows,
    readScoped(differentPageSizeQuery)?.totalRows,
  ],
  [4, 4, 4, 4],
);
assert.deepEqual(
  [
    readScoped(pageOneQuery)?.totalPages,
    readScoped(pageTwoQuery)?.totalPages,
    readScoped(differentSortQuery)?.totalPages,
    readScoped(differentPageSizeQuery)?.totalPages,
  ],
  [2, 2, 2, 2],
);
assert.equal(readScoped(unrelatedSearchQuery)?.totalRows, 1);
assert.equal(readScoped(unrelatedFilterQuery)?.totalRows, 2);
scopeClient.clear();

type FeaturedRow = { id: number; is_featured: boolean };
const featuredClient = new QueryClient({
  defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
});
const featuredQuery = pageOneQuery;
featuredClient.setQueryData(
  adminEntityListQueryKeys.query("topics", featuredQuery),
  {
    rows: [{ id: 1, is_featured: false }],
    pagination: { page: 1, pageSize: 3, totalRows: 1, totalPages: 1 },
    meta: scopeMeta,
  } satisfies AdminEntityListResult<FeaturedRow>,
);
const featuredSnapshot = featuredClient.getQueriesData<
  AdminEntityListResult<FeaturedRow>
>({ queryKey: adminEntityListQueryKeys.queries("topics") });
setAdminEntityListCachesInScope<FeaturedRow, unknown>(
  featuredClient,
  "topics",
  featuredQuery,
  (data) => ({
    ...data,
    rows: data.rows.map((row) => ({ ...row, is_featured: true })),
  }),
);
assert.equal(
  featuredClient.getQueryData<AdminEntityListResult<FeaturedRow>>(
    adminEntityListQueryKeys.query("topics", featuredQuery),
  )?.rows[0]?.is_featured,
  true,
  "featured success keeps the optimistic toggle",
);
featuredSnapshot.forEach(([key, value]) => featuredClient.setQueryData(key, value));
assert.equal(
  featuredClient.getQueryData<AdminEntityListResult<FeaturedRow>>(
    adminEntityListQueryKeys.query("topics", featuredQuery),
  )?.rows[0]?.is_featured,
  false,
  "featured failure restores the exact cache snapshot",
);
featuredClient.clear();

const controllerQueryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
});
const requestedOutOfRangeQuery = { ...normalized, page: 999 };
const normalizedResult = {
  rows: [{ id: 4, title: "Last page row" }],
  pagination: { page: 2, pageSize: 10, totalRows: 11, totalPages: 2 },
  meta: { generatedAt: "2026-07-20T00:00:00.000Z", mode: "server-page" as const },
};
let clientEndpointRequests = 0;
let reconciledPage: number | null = null;
await controllerQueryClient.fetchQuery({
  queryKey: adminEntityListQueryKeys.query("pages", requestedOutOfRangeQuery),
  queryFn: async () => {
    clientEndpointRequests += 1;
    const reconciledQuery = cacheNormalizedAdminEntityListResult(
      controllerQueryClient,
      "pages",
      requestedOutOfRangeQuery,
      normalizedResult,
    );
    reconciledPage = reconciledQuery?.page ?? null;
    return normalizedResult;
  },
});
assert.equal(reconciledPage, 2);
const normalizedCacheResult = await controllerQueryClient.fetchQuery({
  queryKey: adminEntityListQueryKeys.query("pages", {
    ...requestedOutOfRangeQuery,
    page: 2,
  }),
  queryFn: async () => {
    clientEndpointRequests += 1;
    throw new Error("Normalized query must reuse the transferred result.");
  },
});
assert.equal(clientEndpointRequests, 1);
assert.deepEqual(normalizedCacheResult, normalizedResult);
controllerQueryClient.clear();

// Execute the actual server bootstrap projection without loading its Auth/DB imports.
const topicsPageSource = ts.createSourceFile(
  "topics/page.tsx",
  readFileSync(new URL("../src/app/admin/content/topics/page.tsx", import.meta.url), "utf8"),
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);
let bootstrapProjection: ts.Expression | undefined;
function findBootstrapProjection(node: ts.Node) {
  if (
    ts.isVariableDeclaration(node) && node.name.getText(topicsPageSource) === "query" &&
    node.initializer && ts.isCallExpression(node.initializer) &&
    node.initializer.expression.getText(topicsPageSource) === "normalizeAdminEntityListQuery"
  ) bootstrapProjection = node.initializer.arguments[1];
  ts.forEachChild(node, findBootstrapProjection);
}
findBootstrapProjection(topicsPageSource);
assert.ok(bootstrapProjection, "Topics must seed its controller from the normalized server query.");
const projectTopicsParams = new Function("params", `return (${bootstrapProjection.getText(topicsPageSource)});`) as
  (params: Record<string, string | undefined>) => URLSearchParams;
const imageBootstrap = projectTopicsParams({ image: "without", page: "3", limit: "20", status: "published", q: "عنوان" });
assert.equal(imageBootstrap.get("image"), "without", "A direct/reloaded image=without URL must reach the Topics server read.");
assert.equal(imageBootstrap.get("page"), "3");
assert.equal(imageBootstrap.get("limit"), "20");
assert.equal(imageBootstrap.get("status"), "published");
assert.equal(imageBootstrap.get("q"), "عنوان");
assert.equal(projectTopicsParams({}).has("image"), false);

// Adoption is derived from the existing ledger and actual Admin route graph.
// Runtime behavior/latency still requires the separate mounted/browser proof.
const navigationRoot = fileURLToPath(new URL("../", import.meta.url));
const navigationSurfaces: readonly AdminCollectionSurfaceInventoryEntry[] = ADMIN_COLLECTION_SURFACE_ADOPTION.surfaces;
assert.deepEqual(collectAdminNavigationAdoptionFailures({
  root: navigationRoot,
  surfaces: navigationSurfaces,
}), [], "Every registered server-page consumer must prove its declared navigation bindings.");

const navigationFixturePage = "src/app/admin/navigation-fixture/page.tsx";
const navigationFixtureController = "src/lib/admin/entity-list/data-engine/client-controller.ts";
const navigationFixturePagination = "src/components/admin/ui/AdminTablePagination.tsx";
const navigationFixtureRegistry = "src/lib/admin/entity-list/data-engine/registry.ts";
const navigationReference = navigationSurfaces.find((surface) => surface.navigationPrefetch?.adjacent.state === "immediate_next");
assert.ok(navigationReference, "An adopted navigation reference must exist.");
const navigationFixtureSurface: AdminCollectionSurfaceInventoryEntry = {
  ...navigationReference,
  id: "navigation-fixture",
  routes: ["/admin/navigation-fixture"],
  pageSourceFiles: [navigationFixturePage],
  presentationSourceFiles: [navigationFixturePage],
  consumerAdoptionEvidence: [],
  dataRegistryEntities: ["topics"],
  navigationPrefetch: { intent: { state: "adopted" }, adjacent: { state: "immediate_next" } },
};
const navigationFixtureSource = `
import { useAdminEntityListController as useCollection } from "../../../lib/admin/entity-list/data-engine/client-controller";
import Pagination from "../../../components/admin/ui/AdminTablePagination";
export default function Collection() {
  const data = useCollection({ entity: "topics", adjacentPrefetch: true });
  return <Pagination onPageChange={data.setPage} onPageSizeChange={data.setPageSize} onPageIntent={data.prefetchPage} />;
}`;
function navigationFixtureFailures(source: string, surfaces: readonly AdminCollectionSurfaceInventoryEntry[] = [navigationFixtureSurface]) {
  return collectAdminNavigationAdoptionFailures({
    root: navigationRoot, surfaces, pageSourceFiles: [navigationFixturePage],
    sourceOverrides: new Map([
      [navigationFixturePage, source],
      [navigationFixtureController, "export function useAdminEntityListController() {}"],
      [navigationFixturePagination, "export default function AdminTablePagination() {}"],
      [navigationFixtureRegistry, "export const adminEntityListAdapterRegistry = { topics: {} } as const;"],
      ["src/lib/admin/navigation-fixture-keys.ts", "export const ENTITY_KEYS = { stages: 'topics', items: 'pages' } as const;"],
    ]),
  });
}
assert.deepEqual(navigationFixtureFailures(navigationFixtureSource), [], "Aliased direct owner bindings must pass.");
const navigationNamespaceFixture = navigationFixtureSource.replace(
  'import { useAdminEntityListController as useCollection } from "../../../lib/admin/entity-list/data-engine/client-controller";',
  'import * as DataOwner from "../../../lib/admin/entity-list/data-engine/client-controller";',
).replace("useCollection({", "DataOwner.useAdminEntityListController({");
assert.deepEqual(navigationFixtureFailures(navigationNamespaceFixture), [], "A live namespace owner binding must retain its original context.");
const navigationMemberFixture = `import { ENTITY_KEYS } from "../../../lib/admin/navigation-fixture-keys";\n` +
  navigationFixtureSource.replace('entity: "topics"', "entity: ENTITY_KEYS.stages");
assert.deepEqual(navigationFixtureFailures(navigationMemberFixture), [], "An imported entity map must resolve the selected member exactly.");
assert.ok(navigationFixtureFailures(navigationMemberFixture.replace("ENTITY_KEYS.stages", "ENTITY_KEYS.items"))
  .some((failure) => failure.endsWith("controller_entity_scope")), "Selecting the sibling Tracking-style entity must fail instead of proving the map's union.");
const navigationParameterShadow = navigationFixtureSource.replace("function Collection()", "function Collection({ useCollection })");
const navigationPagerShadow = navigationFixtureSource.replace("function Collection()", "function Collection({ Pagination })");
const navigationDeadReturn = navigationFixtureSource.replace("return <Pagination", "if (false) return <Pagination").replace("/>;\n}", "/>;\n  return null;\n}");
for (const [label, source, suffix] of [
  ["missing intent", navigationFixtureSource.replace("onPageIntent={data.prefetchPage}", ""), "pagination_intent_binding"],
  ["no-op intent", navigationFixtureSource.replace("{data.prefetchPage}", "{() => undefined}"), "pagination_intent_binding"],
  ["wrong controller", navigationFixtureSource.replace("{data.prefetchPage}", "{other.prefetchPage}"), "pagination_intent_binding"],
  ["missing adjacent option", navigationFixtureSource.replace(", adjacentPrefetch: true", ""), "adjacent_owner_option"],
  ["local prediction", navigationFixtureSource.replace("return <Pagination", "data.prefetchPage(2); return <Pagination"), "consumer_prediction_owner"],
  ["parallel client", navigationFixtureSource.replace("return <Pagination", "new QueryClient(); return <Pagination"), "consumer_query_client"],
  ["local hook lookalike", navigationFixtureSource.replace("import { useAdminEntityListController as useCollection } from \"../../../lib/admin/entity-list/data-engine/client-controller\";", "function useCollection() { return {}; }"), "controller_unreachable"],
  ["type-only owner", navigationFixtureSource.replace("import { useAdminEntityListController", "import type { useAdminEntityListController"), "controller_unreachable"],
  ["hook parameter shadow", navigationParameterShadow, "controller_unreachable"],
  ["hook local shadow", navigationFixtureSource.replace("const data = useCollection", "const useCollection = () => ({}); const data = useCollection"), "controller_unreachable"],
  ["pager parameter shadow", navigationPagerShadow, "canonical_pagination_count"],
  ["dead pagination return", navigationDeadReturn, "controller_unreachable"],
  ["sibling hook cannot supply proof", navigationParameterShadow + "\nexport function registerCanonical(register) { register(useCollection); }", "controller_unreachable"],
  ["sibling pager cannot supply proof", navigationPagerShadow + "\nexport function CanonicalPager(props) { return <Pagination {...props} />; }", "canonical_pagination_count"],
] as const) {
  assert.ok(navigationFixtureFailures(source).some((failure) => failure.endsWith(suffix)), `${label} must fail source proof.`);
}
assert.ok(navigationFixtureFailures(navigationFixtureSource, [{ ...navigationFixtureSurface, navigationPrefetch: undefined }])
  .some((failure) => failure.endsWith("navigation_declaration_missing")));
const deferredNavigation: AdminCollectionSurfaceInventoryEntry = {
  ...navigationFixtureSurface,
  navigationPrefetch: { intent: { state: "deferred", reason: "Measured budget pending." }, adjacent: { state: "deferred", reason: "Measured budget pending." } },
};
assert.ok(navigationFixtureFailures(navigationFixtureSource, [deferredNavigation]).some((failure) => failure.endsWith("adjacent_owner_option")), "An undeclared opt-in must fail.");
assert.ok(navigationFixtureFailures(navigationFixtureSource, [{ ...deferredNavigation,
  navigationPrefetch: { intent: { state: "deferred", reason: " " }, adjacent: { state: "immediate_next" } },
}]).some((failure) => failure.endsWith("intent_deferred_reason")));
assert.ok(navigationFixtureFailures(navigationFixtureSource, [{ ...deferredNavigation,
  navigationPrefetch: { intent: { state: "deferred", reason: "Pending." }, adjacent: { state: "immediate_next" } },
}]).some((failure) => failure.endsWith("adjacent_requires_intent")));
assert.ok(navigationFixtureFailures(navigationFixtureSource, [{ ...navigationFixtureSurface, pageSourceFiles: ["src/app/admin/elsewhere/page.tsx"] }])
  .some((failure) => failure.endsWith("unregistered_navigation_consumer")), "A new route using an existing entity must not escape registration.");

const navigationWrapperSource = navigationFixtureSource.replace(
  "<Pagination onPageChange={data.setPage} onPageSizeChange={data.setPageSize} onPageIntent={data.prefetchPage} />",
  "<TrackingPagination onPage={data.setPage} onSize={data.setPageSize} onIntent={data.prefetchPage} />",
) + `
function TrackingPagination({ onPage, onSize, onIntent }) {
  return <Pagination onPageChange={onPage} onPageSizeChange={onSize} onPageIntent={onIntent} />;
}`;
assert.deepEqual(navigationFixtureFailures(navigationWrapperSource), [], "The existing thin Tracking-style wrapper must prove both forwarding edges.");
assert.ok(navigationFixtureFailures(navigationWrapperSource.replace("onPageIntent={onIntent}", "")).some((failure) => failure.endsWith("pagination_intent_binding")),
  "Mentioning intent at the caller cannot hide missing wrapper forwarding.");
const navigationGroupedReference = navigationSurfaces.flatMap((surface) => surface.consumerAdoptionEvidence)
  .find((consumer) => consumer.dataRegistryEntities.length > 0);
assert.ok(navigationGroupedReference, "Grouped server-page adoption must remain represented.");
const navigationGroupedFixture: AdminCollectionSurfaceInventoryEntry = {
  ...navigationFixtureSurface,
  consumerAdoptionEvidence: [{
    ...navigationGroupedReference,
    route: "/admin/navigation-fixture",
    pageSourceFile: navigationFixturePage,
    presentationOwner: navigationFixturePage,
    executableBindings: [{ sourceFile: navigationFixturePage, exportNames: ["Collection"] }],
    dataRegistryEntities: ["topics"],
  }],
};
assert.deepEqual(navigationFixtureFailures(navigationWrapperSource, [navigationGroupedFixture]), [], "Grouped proof binds the consumer's own function and its wrapper.");
assert.ok(navigationFixtureFailures(navigationWrapperSource, [{ ...navigationGroupedFixture,
  consumerAdoptionEvidence: navigationGroupedFixture.consumerAdoptionEvidence.map((consumer) => ({ ...consumer,
    executableBindings: [{ sourceFile: navigationFixturePage, exportNames: ["DifferentCollection"] }],
  })),
}]).some((failure) => failure.endsWith("grouped_consumer_binding")), "Another grouped export cannot supply this consumer's proof.");
assert.deepEqual(navigationFixtureFailures(navigationFixtureSource, [navigationFixtureSurface, {
  ...navigationFixtureSurface, id: "bounded-fixture", queryMode: "bounded-client", dataRegistryEntities: [],
  pageSourceFiles: [], navigationPrefetch: undefined,
}]), [], "Complete bounded-client collections do not claim an adjacent-page adoption.");

// Execute the actual Series adapters with committed-warning action results.
// Server actions and the mutation transport are isolated; no writes are issued.
const seriesClientSource = ts.createSourceFile(
  "SeriesTableClient.tsx",
  readFileSync(new URL("../src/app/admin/content/series/SeriesTableClient.tsx", import.meta.url), "utf8"),
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);
const committedWarning = { ok: true, feedbackStatus: "warning", message: "تم الحفظ؛ تعذر تحديث العرض.", entityId: 73 };
let adapterWriteCalls = 0;
const confirmedAction = async () => { adapterWriteCalls += 1; return committedWarning; };
const adapterBindings = {
  withAdminActionSettledResult,
  instant: { mutateAsync: async (options: { execute: () => Promise<unknown> }) => options.execute() },
  controller: { query: { filters: { status: "all" } } },
  toggleSeriesStatusAjax: confirmedAction,
  duplicateSeriesAjax: confirmedAction,
  bulkSeriesActionAjax: confirmedAction,
};
for (const [name, args] of [
  ["toggleSeries", [{ id: 7, status: "published" }]],
  ["duplicateSeries", [{ id: 7 }]],
  ["executeBulkMutation", ["publish", [7]]],
] as const) {
  let callback: ts.Expression | undefined;
  function findAdapter(node: ts.Node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(seriesClientSource) === name &&
      node.initializer && ts.isCallExpression(node.initializer)) callback = node.initializer.arguments[0];
    ts.forEachChild(node, findAdapter);
  }
  findAdapter(seriesClientSource);
  assert.ok(callback, `${name} must remain an executable shared mutation adapter.`);
  const executable = ts.transpileModule(`const adapter = ${callback.getText(seriesClientSource)};`, {
    compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.None },
  }).outputText;
  const adapter = new Function(...Object.keys(adapterBindings), `${executable}; return adapter;`)(...Object.values(adapterBindings)) as
    (...values: unknown[]) => Promise<{ ok: boolean; feedbackStatus?: string; message?: string }>;
  const actionResult = await adapter(...args);
  assert.equal(actionResult.ok, true, `${name}: a confirmed commit cannot become a failed write.`);
  assert.equal(actionResult.feedbackStatus, "warning", `${name}: do not erase the post-commit warning.`);
  assert.equal(actionResult.message, committedWarning.message);
}
assert.equal(adapterWriteCalls, 3, "Each adapter must issue exactly one explicit action call.");


/** Actual fixture resource tail, native loopback socket, controlled Browser startup ports. */
async function verifyControllerStartupCleanupContracts() {
  const { spawnSync } = await import("node:child_process");
  const controllerPath = new URL("./qa-admin-data-engine-controller.mjs", import.meta.url);
  const source = readFileSync(controllerPath, "utf8").replace(/\r\n?/gu, "\n");
  const parse = (input: string) => ts.createSourceFile("controller.mjs", input, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const functionFrom = (tree: ts.SourceFile) => {
    const owners = tree.statements.filter((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === "isolatedFailureContracts");
    assert.equal(owners.length, 1); assert.ok(owners[0]!.body); return owners[0]!;
  };
  const tailFrom = (input: string) => {
    const tree = parse(input), owner = functionFrom(tree);
    const statements = owner.body!.statements;
    const server = statements.filter((node): node is ts.VariableStatement => ts.isVariableStatement(node) && node.declarationList.declarations.some(row => ts.isIdentifier(row.name) && row.name.text === "server"));
    assert.equal(server.length, 1);
    const declaration = server[0]!.declarationList.declarations[0]!;
    assert.ok(declaration.initializer && ts.isCallExpression(declaration.initializer) && declaration.initializer.expression.getText(tree) === "createServer");
    const actualImport = (name: string, module: string) => tree.statements.some(node => ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier) && node.moduleSpecifier.text === module && node.importClause?.namedBindings && ts.isNamedImports(node.importClause.namedBindings) && node.importClause.namedBindings.elements.some(row => row.name.text === name && !row.propertyName && !row.isTypeOnly));
    assert.ok(actualImport("createServer", "node:http") && actualImport("chromium", "playwright"));
    return { tree, owner, tail: input.slice(server[0]!.getStart(tree), owner.body!.end - 1) };
  };
  const run = (input: string, mode: "launch" | "context-and-close" | "launch-and-server-close" | "launch-and-evidence-write") => {
    const selected = tailFrom(input);
    const program = [
      'import assert from "node:assert/strict"; import {createServer as nativeCreateServer} from "node:http"; import path from "node:path";',
      'let server, port, listened=0, closed=0, launchCalls=0, closeCalls=0; const written=[];',
      'const expected=new Error("controlled-controller-'+mode+'-failure"), cleanupError=new Error("controlled-browser-close-failure");',
      'const createServer=handler=>{server=nativeCreateServer(handler);server.once("listening",()=>{listened++;port=server.address().port});server.once("close",()=>closed++);'+(mode === "launch-and-server-close" ? "const close=server.close.bind(server);server.close=callback=>close(error=>callback(error??cleanupError));" : "")+'return server;};',
      'const chromium={launch:async()=>{launchCalls++;assert.equal(listened,1,"Browser starts only after native listen");'+(mode !== "context-and-close" ? 'throw expected;' : 'return {newContext:async()=>{throw expected},close:async()=>{closeCalls++;throw cleanupError}};')+'}};',
      'const writeEvidenceFile=async(file,text)=>{assert.equal(path.basename(file),"evidence.json");written.push(JSON.parse(text));'+(mode === "launch-and-evidence-write" ? "throw cleanupError;" : "")+'};',
      'async function actualTail(){const navigation=null,eligibilityOnly=false,intentPrefetch=false,adjacentPrefetch=false,bundle=Buffer.alloc(0),output="/controlled-no-write",passed=0,failed=0; const requests=[],blocked=[],observations=[],errors=[],responsePlans=[],delayedResponses=[],requestWaiters=new Set(),failures=new Map(),held=new Map();let fixtureOptions={};'+selected.tail+'}',
      'try { let error;try{await actualTail()}catch(value){error=value};assert.equal(error,expected,"Original startup/body error identity preserved");assert.equal(launchCalls,1);assert.equal(listened,1);assert.equal(server.listening,false,"Actual resource tail closes native listening server");assert.equal(closed,1);assert.equal(written.length,1);assert.deepEqual(written[0].requests,[]);assert.deepEqual(written[0].observations.filter(row=>row.label==="controller fixture cleanup failed").map(row=>row.stage),'+JSON.stringify(mode === "context-and-close" ? ["browser-close"] : mode === "launch-and-server-close" ? ["server-close"] : [])+');assert.equal(closeCalls,'+(mode !== "context-and-close" ? '0' : '1')+');const probe=nativeCreateServer();try{await new Promise((resolve,reject)=>{probe.once("error",reject);probe.listen(port,"127.0.0.1",resolve)});}finally{if(probe.listening)await new Promise(resolve=>probe.close(resolve));}console.log("PASS native controller resource tail '+mode+'"); } finally { if(server?.listening){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));} }',
    ].join("\n");
    return spawnSync(process.execPath, ["--input-type=module", "--eval", program], { encoding: "utf8", timeout: 5_000, windowsHide: true, maxBuffer: 1_000_000 });
  };
  for (const mode of ["launch", "context-and-close", "launch-and-server-close", "launch-and-evidence-write"] as const) {
    const result = run(source, mode);
    assert.equal(result.error === undefined, true, "Native controlled child completes within deadline: " + mode);
    assert.equal(result.status, 0, result.stderr);
    assert.ok(result.stdout.includes("PASS native controller resource tail " + mode));
    if (mode === "launch-and-evidence-write") assert.ok(result.stderr.includes("Controller fixture cleanup failed while writing evidence."), "Evidence-write cleanup failure is explicitly observable without exposing error details");
  }
  const selected = tailFrom(source), ownTry = selected.owner.body!.statements.filter(ts.isTryStatement);
  assert.equal(ownTry.length, 1); const startupTry = ownTry[0]!;
  const startup = startupTry.tryBlock.statements.slice(0, 3);
  assert.equal(startup.length, 3); assert.ok(startup[0]!.getText(selected.tree).includes('server.listen(0, "127.0.0.1"'));
  assert.ok(startup[2]!.getText(selected.tree).includes("browser = await chromium.launch"));
  const moved = source.slice(0, startupTry.getStart(selected.tree)) + startup.map(node => node.getText(selected.tree)).join("\n") + "\n" +
    source.slice(startupTry.getStart(selected.tree), startup[0]!.getStart(selected.tree)) + source.slice(startup[2]!.end);
  const replaceOne = (before: string, after: string) => { assert.equal(source.split(before).length, 2); return source.replace(before, after); };
  const mutants = [
    { label: "startup moved outside owned try", source: moved, mode: "launch" as const },
    { label: "server close removed", source: replaceOne('await new Promise((resolve, reject) => server.close(error => {\n        if (error && error.code !== "ERR_SERVER_NOT_RUNNING") reject(error); else resolve();\n      }));', ''), mode: "launch" as const },
    { label: "primary failure flag removed", source: replaceOne('primaryFailed = true;', ''), mode: "context-and-close" as const },
    { label: "Browser close prevents independent server teardown", source: replaceOne('try { await browser?.close(); } catch (error) { recordCleanupFailure("browser-close", error); }', 'await browser?.close();'), mode: "context-and-close" as const },
  ];
  for (const mutant of mutants) {
    assert.notEqual(mutant.source, source, "Effective controller lifecycle mutation: " + mutant.label);
    assert.equal((parse(mutant.source) as ts.SourceFile & { parseDiagnostics: readonly ts.Diagnostic[] }).parseDiagnostics.length, 0, "Parse-valid controller lifecycle mutation: " + mutant.label);
    const result = run(mutant.source, mutant.mode);
    assert.equal(result.error === undefined, true, "Negative child cleans its own controlled socket: " + mutant.label);
    assert.notEqual(result.status, 0, "Actual native tail rejects " + mutant.label);
  }
  console.log("PASS Controller startup cleanup: 4 native resource cases and 4 effective parsed negatives");
}

await verifyControllerStartupCleanupContracts();

console.log("verify-admin-data-engine-contracts passed (shared query/sort and instant rollback contracts).");
console.log(`out-of-range client endpoint request count: ${clientEndpointRequests}`);
