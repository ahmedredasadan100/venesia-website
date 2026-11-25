import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import { lstatSync, readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import path, { dirname, extname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

import { createJiti } from "jiti";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import type { CtaBlockConfig } from "../src/lib/page-blocks/index.ts";
import type { TopicsInsightCtaContent } from "../src/components/topics/topics-cms-mappers.ts";

type CommonJsModule = { exports: Record<string, unknown> };
type CommonJsFactory = (
  require: (specifier: string) => unknown,
  targetModule: CommonJsModule,
  exports: Record<string, unknown>,
  filename: string,
  directory: string,
  fetchImplementation: typeof fetch,
) => void;

type QueryError = {
  code: string;
  message: string;
};

type QueryResult = {
  data: unknown;
  error: QueryError | null;
  count?: number | null;
};

type QueryOperation = {
  method: string;
  args: unknown[];
};

type QueryPlanStep = {
  label: string;
  table: string;
  result?: QueryResult;
  thrown?: Error;
  inspect?: (operations: readonly QueryOperation[]) => void;
};

type PublicCollectionResult = {
  featured: Record<string, unknown> | null;
  items: Array<Record<string, unknown>>;
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
};

type PublicFilterOptions = {
  categories: Array<{ slug: string; name: string }>;
  series: Array<{ slug: string; name: string }>;
};

type PublicFeedCategory = {
  id: number;
  name: string;
  slug: string;
  count: number;
};

type PublicFeedSeries = {
  id: number;
  name: string;
  slug: string;
  description: string;
  categoryId: number | null;
  representative: Record<string, unknown> | null;
};

const ROOT = realpathSync.native(resolve(dirname(fileURLToPath(import.meta.url)), ".."));
const nativeRequire = createRequire(import.meta.url);
const read = (filename: string) =>
  readFileSync(resolve(ROOT, filename), "utf8").replace(/^\uFEFF/u, "");

let passed = 0;
function check(label: string, condition: unknown) {
  assert.ok(condition, label);
  passed += 1;
  console.log(`PASS ${label}`);
}

function loadTranspiledModule(
  filename: string,
  overrides: Record<string, unknown> = {},
  { fetchImplementation = globalThis.fetch, requiredExport, requiredOverride }: {
    fetchImplementation?: typeof fetch;
    requiredExport?: string;
    requiredOverride?: { specifier: string; exports: CommonJsModule["exports"] };
  } = {},
) {
  if (requiredOverride) {
    const { specifier, exports } = requiredOverride;
    assert.ok(
      Object.hasOwn(overrides, specifier) && overrides[specifier] === exports,
      `Delivery fixture source ${filename} requires the exact dependency binding ${specifier}`,
    );
  }
  let absoluteFilename = resolve(ROOT, filename);
  if (requiredExport) {
    assert.ok(
      lstatSync(absoluteFilename, { throwIfNoEntry: false })?.isFile(),
      `Delivery fixture source is missing or is not a regular file: ${filename}`,
    );
    absoluteFilename = realpathSync.native(absoluteFilename);
    assert.equal(
      relative(ROOT, absoluteFilename).split(path.sep).join("/"),
      filename,
      `Delivery fixture source is not the physical worktree file: ${filename}`,
    );
  }
  const source = readFileSync(absoluteFilename, "utf8").replace(/^\uFEFF/u, "");
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      esModuleInterop: true,
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
    fileName: absoluteFilename,
  }).outputText;
  const targetModule: CommonJsModule = { exports: {} };
  const wrapper = new vm.Script(
    `(function (require, module, exports, __filename, __dirname, fetch) { ${compiled}\n})`,
    { filename: absoluteFilename },
  );
  const factory = wrapper.runInThisContext() as CommonJsFactory;
  factory(
    (specifier) =>
      Object.prototype.hasOwnProperty.call(overrides, specifier)
        ? overrides[specifier]
        : nativeRequire(specifier),
    targetModule,
    targetModule.exports,
    absoluteFilename,
    dirname(absoluteFilename),
    fetchImplementation,
  );
  if (requiredExport) {
    assert.ok(
      Object.hasOwn(targetModule.exports, requiredExport) &&
        typeof targetModule.exports[requiredExport] === "function",
      `Delivery fixture source ${filename} is missing required function export ${requiredExport}`,
    );
  }
  return targetModule.exports;
}

const queryPlan: QueryPlanStep[] = [];
const queryLog: Array<{
  label: string;
  table: string;
  operations: readonly QueryOperation[];
}> = [];

function replaceQueryPlan(steps: QueryPlanStep[]) {
  queryPlan.splice(0, queryPlan.length, ...steps);
}

function success(
  data: unknown,
  options: { count?: number | null } = {},
): QueryResult {
  return {
    data,
    error: null,
    ...(Object.prototype.hasOwnProperty.call(options, "count")
      ? { count: options.count }
      : {}),
  };
}

function failure(message: string): QueryResult {
  return {
    data: null,
    error: { code: "P1GHI", message },
    count: null,
  };
}

class SupabaseQueryMock implements PromiseLike<QueryResult> {
  readonly #operations: QueryOperation[] = [];
  readonly table: string;

  constructor(table: string, initialOperations: QueryOperation[] = []) {
    this.table = table;
    this.#operations.push(...initialOperations);
  }

  #record(method: string, args: unknown[]) {
    this.#operations.push({ method, args });
    return this;
  }

  select(...args: unknown[]) {
    return this.#record("select", args);
  }

  in(...args: unknown[]) {
    return this.#record("in", args);
  }

  eq(...args: unknown[]) {
    return this.#record("eq", args);
  }

  is(...args: unknown[]) {
    return this.#record("is", args);
  }

  not(...args: unknown[]) {
    return this.#record("not", args);
  }

  neq(...args: unknown[]) {
    return this.#record("neq", args);
  }

  or(...args: unknown[]) {
    return this.#record("or", args);
  }

  order(...args: unknown[]) {
    return this.#record("order", args);
  }

  range(...args: unknown[]) {
    return this.#record("range", args);
  }

  limit(...args: unknown[]) {
    return this.#record("limit", args);
  }

  maybeSingle(...args: unknown[]) {
    return this.#record("maybeSingle", args);
  }

  then<TResult1 = QueryResult, TResult2 = never>(
    onfulfilled?:
      | ((value: QueryResult) => TResult1 | PromiseLike<TResult1>)
      | null,
    onrejected?:
      | ((reason: unknown) => TResult2 | PromiseLike<TResult2>)
      | null,
  ): PromiseLike<TResult1 | TResult2> {
    return Promise.resolve()
      .then(() => {
        const step = queryPlan.shift();
        assert.ok(
          step,
          `Unexpected Supabase query for ${this.table}: ${JSON.stringify(this.#operations)}`,
        );
        assert.equal(
          this.table,
          step.table,
          `${step.label}: expected ${step.table}, received ${this.table}`,
        );
        step.inspect?.(this.#operations);
        queryLog.push({
          label: step.label,
          table: this.table,
          operations: [...this.#operations],
        });
        if (step.thrown) throw step.thrown;
        assert.ok(step.result, `${step.label}: missing mock query result`);
        return step.result;
      })
      .then(onfulfilled, onrejected);
  }
}

const cacheEntries = new Map<string, unknown>();
let cacheHits = 0;
let cacheWrites = 0;
let deletedMediaValues = new Set<string>();

function unstableCacheMock<Args extends unknown[], Result>(
  callback: (...args: Args) => Promise<Result> | Result,
  keyParts: readonly unknown[] = [],
) {
  return async (...args: Args): Promise<Result> => {
    const key = JSON.stringify([keyParts, args]);
    if (cacheEntries.has(key)) {
      cacheHits += 1;
      return cacheEntries.get(key) as Result;
    }

    // This is deliberately fulfilled-only: a rejected callback never writes.
    const result = await callback(...args);
    cacheEntries.set(key, result);
    cacheWrites += 1;
    return result;
  };
}

function resetScenario() {
  deletedMediaValues = new Set();
  replaceQueryPlan([]);
  queryLog.length = 0;
  cacheEntries.clear();
  cacheHits = 0;
  cacheWrites = 0;
}

async function verifyInstalledNextCacheRejectsWithoutWriting() {
  type IncrementalCacheGlobal = typeof globalThis & {
    AsyncLocalStorage?: typeof AsyncLocalStorage;
    __incrementalCache?: unknown;
  };

  const cacheGlobal = globalThis as IncrementalCacheGlobal;
  const hadIncrementalCache = Object.prototype.hasOwnProperty.call(
    cacheGlobal,
    "__incrementalCache",
  );
  const previousIncrementalCache = cacheGlobal.__incrementalCache;
  const hadAsyncLocalStorage = Object.prototype.hasOwnProperty.call(
    cacheGlobal,
    "AsyncLocalStorage",
  );
  const previousAsyncLocalStorage = cacheGlobal.AsyncLocalStorage;
  const stored = new Map<string, unknown>();
  let sourceAttempts = 0;
  let setCalls = 0;

  cacheGlobal.AsyncLocalStorage = AsyncLocalStorage;
  cacheGlobal.__incrementalCache = {
    isOnDemandRevalidate: false,
    generateSimpleCacheKey: async (key: string) => key,
    get: async (key: string) => stored.get(key) ?? null,
    set: async (key: string, value: unknown) => {
      setCalls += 1;
      stored.set(key, { value, isStale: false });
    },
  };

  try {
    const { unstable_cache: nextUnstableCache } = await import("next/cache.js");
    const cached = nextUnstableCache(
      async () => {
        sourceAttempts += 1;
        if (sourceAttempts === 1) {
          throw new Error("installed Next cache transient failure");
        }
        return { status: "recovered" as const };
      },
      ["p1-ghi-installed-next-cache"],
      { revalidate: 300, tags: ["p1-ghi-proof"] },
    );

    await assert.rejects(cached);
    check(
      "installed Next unstable_cache does not call set for a rejection",
      setCalls === 0 && stored.size === 0,
    );
    check(
      "installed Next unstable_cache retries the source after rejection",
      (await cached()).status === "recovered" &&
        sourceAttempts === 2 &&
        setCalls === 1,
    );
    check(
      "installed Next unstable_cache reuses only the fulfilled recovery",
      (await cached()).status === "recovered" &&
        sourceAttempts === 2 &&
        setCalls === 1,
    );
  } finally {
    if (hadIncrementalCache) {
      cacheGlobal.__incrementalCache = previousIncrementalCache;
    } else {
      delete cacheGlobal.__incrementalCache;
    }
    if (hadAsyncLocalStorage) {
      cacheGlobal.AsyncLocalStorage = previousAsyncLocalStorage;
    } else {
      Reflect.deleteProperty(cacheGlobal, "AsyncLocalStorage");
    }
  }
}

async function expectQueryFailure(
  label: string,
  operation: () => Promise<unknown>,
) {
  let caught: unknown;
  try {
    await operation();
  } catch (error) {
    caught = error;
  }

  check(`${label} rejects instead of resolving fallback data`, caught instanceof Error);
  const code = (caught as Error & { code?: unknown }).code;
  check(`${label} keeps semantic query-failure identity`, code === "query_failed");
  return caught;
}

async function expectContractFailure(
  label: string,
  operation: () => Promise<unknown>,
) {
  let caught: unknown;
  try {
    await operation();
  } catch (error) {
    caught = error;
  }

  check(`${label} rejects instead of resolving invalid Rich Media`, caught instanceof Error);
  const code = (caught as Error & { code?: unknown }).code;
  check(`${label} keeps semantic contract-failure identity`, code === "contract_failed");
  return caught;
}

async function captureFailure(operation: () => Promise<unknown>) {
  try {
    await operation();
    return null;
  } catch (error) {
    return error;
  }
}

function assertPlanConsumed(label: string) {
  check(`${label} consumes the exact Supabase plan`, queryPlan.length === 0);
}

const jiti = createJiti(import.meta.url);
const contentTypes = await jiti.import<Record<string, unknown>>(
  "../src/lib/admin/content/content-types.ts",
);
const categoryHierarchy = await jiti.import<Record<string, unknown>>(
  "../src/lib/admin/content/category-hierarchy.ts",
);
const mediaPayload = await jiti.import<Record<string, unknown>>(
  "../src/lib/admin/media-topic-payload.ts",
);
const contentDates = await jiti.import<Record<string, unknown>>(
  "../src/lib/content-dates.ts",
);
const readingTime = await jiti.import<Record<string, unknown>>(
  "../src/lib/content/reading-time.ts",
);
const publicContentPath = await jiti.import<Record<string, unknown>>(
  "../src/lib/content/public-content-path.ts",
);
const publicContract = await jiti.import<Record<string, unknown>>(
  "../src/lib/content/public-content-read/contract.ts",
);

const loggedFailures: Array<{ message: unknown; error: unknown }> = [];
let metaFetchImplementation: typeof fetch = async () => { throw new Error("Unplanned external request"); };
const owner = loadTranspiledModule(
  "src/lib/content/public-content-read/owner.ts",
  {
    "server-only": {},
    "../../cache/public-cache-generation": { cachePublicRead: unstableCacheMock },
    "../../admin/media-catalog/deleted-reference-state": { readUnavailableManagedValues: async () => [...deletedMediaValues] },
    react: {
      // React cache is render-pass/request memoization. Identity here models a
      // fresh request for the required transient-failure recovery proof.
      cache: <FunctionType extends (...args: never[]) => unknown>(
        callback: FunctionType,
      ) => callback,
    },
    "../../admin/content/content-types": contentTypes,
    "../../admin/content/category-hierarchy": categoryHierarchy,
    "../../admin/media-topic-payload": mediaPayload,
    "../../content-dates": contentDates,
    "../../logging": {
      logError: (message: unknown, error: unknown) => {
        loggedFailures.push({ message, error });
      },
    },
    "../../media/resolve-local-public-image": {
      resolveLocalPublicImage: (
        source: string | null | undefined,
        fallback: string,
      ) => source?.trim() || fallback,
    },
    "../../supabase-admin": {
      getSupabaseAdmin: () => ({
        from: (table: string) => new SupabaseQueryMock(table),
        rpc: (name: string, args: unknown) => new SupabaseQueryMock(`rpc:${name}`, [
          { method: "rpc", args: [args] },
        ]),
      }),
    },
    "../reading-time": readingTime,
    "../public-content-path": publicContentPath,
    "./contract": publicContract,
  },
  { fetchImplementation: (input, init) => metaFetchImplementation(input, init) },
);

const listingConfigs = await jiti.import<Record<string, unknown>>(
  "../src/lib/page-blocks/configs.ts",
);
const PaginationProbe = () => null;
const searchPlatformConfig = await jiti.import<Record<string, unknown>>(
  "../src/lib/page-blocks/search-platform-config.ts",
);
const sidebarFeedPanel: typeof import("../src/components/sidebar-feeds/SidebarFeedPanel.tsx") = loadTranspiledModule(
  "src/components/sidebar-feeds/SidebarFeedPanel.tsx",
  { "../../lib/page-blocks/configs": listingConfigs },
  { requiredExport: "SidebarFeedPanel" },
) as typeof import("../src/components/sidebar-feeds/SidebarFeedPanel.tsx");
const sidebarChild = createElement("span", { "data-delivery-fixture-item": "" }, "Scoped feed item");
assert.match(renderToStaticMarkup(sidebarFeedPanel.SidebarFeedPanel({
  title: "Scoped feed title", eyebrow: "Scoped feed description", children: sidebarChild,
})), /^<section[^>]*><p[^>]*>Scoped feed description<\/p><h3[^>]*>Scoped feed title<\/h3><div[^>]*><span data-delivery-fixture-item="">Scoped feed item<\/span>/u);
assert.match(renderToStaticMarkup(sidebarFeedPanel.SidebarFeedPanel({
  title: "Scoped feed title", eyebrow: "Scoped feed description", children: sidebarChild,
  presentation: "separated", contentPresentation: "independent", headingLevel: "h2",
})), /<header[^>]*data-sidebar-feed-introduction=""[^>]*><h2[^>]*>.*?Scoped feed title.*?<\/h2><p[^>]*>Scoped feed description<\/p><\/header><div[^>]*data-sidebar-feed-items=""[^>]*><span data-delivery-fixture-item="">Scoped feed item<\/span>/u);
assert.match(renderToStaticMarkup(sidebarFeedPanel.SidebarFeedPanel({
  title: "Hidden feed title", eyebrow: "Hidden feed description", children: sidebarChild,
  presentation: "separated", formatting: { showTitle: false, showEyebrow: false },
})), /^<section[^>]*><div[^>]*data-sidebar-feed-items=""[^>]*><span data-delivery-fixture-item="">Scoped feed item<\/span><\/div><\/section>$/u);
console.log("PASS SidebarFeedPanel actual owner preserves default, separated and hidden introduction branches");

const ctaMapperFile = "src/components/topics/topics-cms-mappers.ts";
const ctaTree = ts.createSourceFile(ctaMapperFile, read(ctaMapperFile), ts.ScriptTarget.Latest, true);
const ctaContract = ctaTree.statements.find((node): node is ts.TypeAliasDeclaration =>
  ts.isTypeAliasDeclaration(node) && node.name.text === "TopicsInsightCtaContent"
  && ts.getModifiers(node)?.some(modifier => modifier.kind === ts.SyntaxKind.ExportKeyword) === true);
assert.ok(ctaContract && ts.isIntersectionTypeNode(ctaContract.type));
const ctaBase = ctaContract.type.types[0];
assert.ok(ts.isTypeReferenceNode(ctaBase));
assert.equal(ctaBase.typeName.getText(ctaTree), "CtaBlockConfig");
assert.ok(ctaTree.statements.some(node => ts.isImportDeclaration(node)
  && ts.isStringLiteral(node.moduleSpecifier) && node.moduleSpecifier.text === "../../lib/page-blocks"
  && node.importClause?.isTypeOnly && node.importClause.namedBindings
  && ts.isNamedImports(node.importClause.namedBindings)
  && node.importClause.namedBindings.elements.some(binding => binding.name.text === "CtaBlockConfig" && !binding.propertyName)));

type InheritedCtaPorts = Omit<CtaBlockConfig, "eyebrow" | "title" | "description">;
function verifyInheritedCtaPorts(
  mapped: Pick<TopicsInsightCtaContent, keyof InheritedCtaPorts>,
  config: InheritedCtaPorts,
) {
  const retained: InheritedCtaPorts = mapped;
  const canonical: Pick<TopicsInsightCtaContent, keyof InheritedCtaPorts> = config;
  const keys = Object.keys(canonical) as Array<keyof InheritedCtaPorts>;
  assert.deepEqual(keys.map(key => retained[key]), keys.map(key => canonical[key]),
    "Mapped Topics CTA must preserve saved values for its inherited configuration ports");
}

const ctaMapper = loadTranspiledModule(
  ctaMapperFile, {}, { requiredExport: "mapTopicsInsightCtaBlock" },
) as typeof import("../src/components/topics/topics-cms-mappers.ts");
const savedCtaPorts = {
  showHighlight: false, highlightAlignment: "left", titleBold: false, ctaAlignment: "center",
  backgroundImage: "/images/scoped-feed-cta.png", backgroundStyle: "dark",
  primaryCta: { label: "Contact", href: "/contact", target: "_blank" },
  secondaryCta: { label: "Read more", href: "/about", target: "_self" },
} satisfies InheritedCtaPorts;
const mappedCta = ctaMapper.mapTopicsInsightCtaBlock({
  template: { config: savedCtaPorts },
} as Parameters<typeof ctaMapper.mapTopicsInsightCtaBlock>[0]);
verifyInheritedCtaPorts(mappedCta, savedCtaPorts);
assert.equal(mappedCta.buttonHref, savedCtaPorts.primaryCta.href);
console.log("PASS Topics CTA exact exported type preserves inherited configuration through its real mapper");

const searchRenderer = loadTranspiledModule(
  "src/components/search-platform/SearchPlatformModule.tsx",
  {
    "next/image": "img",
    "next/link": "a",
    "../../lib/admin/content/content-types": contentTypes,
    "../../lib/content/public-content-read": publicContract,
    "../../lib/content/public-content-read/owner": owner,
    "../../lib/page-blocks/search-platform-config": searchPlatformConfig,
    "../../lib/page-blocks/configs": listingConfigs,
    "../Pagination": PaginationProbe,
    "../public/PublicContentSearchInput": () => null,
    "../sidebar-feeds/SidebarFeedPanel": sidebarFeedPanel,
  },
  {
    requiredExport: "default",
    requiredOverride: {
      specifier: "../sidebar-feeds/SidebarFeedPanel",
      exports: sidebarFeedPanel,
    },
  },
).default as (props: Record<string, unknown>) => Promise<unknown>;
console.log("READY Public Content Delivery SearchPlatformModule and SidebarFeedPanel");

const loadPublicContentCollection = owner.loadPublicContentCollection as (
  input: Record<string, unknown>,
) => Promise<PublicCollectionResult>;
const loadPublicContentDetail = owner.loadPublicContentDetail as (
  contentType: string,
  slug: string,
) => Promise<Record<string, unknown> | null>;
const loadPublicContentFilterOptions = owner.loadPublicContentFilterOptions as () =>
  Promise<PublicFilterOptions>;
const loadPublicContentFeedCategories = owner.loadPublicContentFeedCategories as (
  input: Record<string, unknown>,
) => Promise<PublicFeedCategory[]>;
const loadPublicContentFeedSeries = owner.loadPublicContentFeedSeries as (
  input: Record<string, unknown>,
) => Promise<PublicFeedSeries[]>;

const readMetaVideoEmbed = owner.readMetaVideoEmbed as (
  payload: { provider: string; video_url: string },
) => Promise<Record<string, unknown>>;
const metaPayloads = [
  { provider: "facebook", video_url: "https://m.facebook.com/Meta/videos/10153231379946729/?tracking=1", sourceUrl: "https://www.facebook.com/watch?v=10153231379946729", path: "/v25.0/oembed_video" },
  { provider: "instagram", video_url: "https://www.instagram.com/reel/DGOSAUyC903/?igsh=tracking", sourceUrl: "https://www.instagram.com/reel/DGOSAUyC903/", path: "/v25.0/instagram_oembed" },
] as const;
function metaResponse(payload: typeof metaPayloads[number]) {
  return {
    version: "1.0", provider_name: payload.provider === "facebook" ? "Facebook" : "Instagram",
    provider_url: `https://www.${payload.provider}.com/`, type: payload.provider === "facebook" ? "video" : "rich",
    html: payload.provider === "facebook"
      ? `<div class="fb-video" data-href="${payload.sourceUrl}"></div>`
      : `<blockquote class="instagram-media" data-instgrm-permalink="${payload.sourceUrl}?utm_source=ig_embed&amp;utm_campaign=loading"></blockquote>`,
  };
}
const metaFetchCalls: Array<{ url: URL; init?: RequestInit }> = [];
for (const payload of metaPayloads) {
  metaFetchImplementation = async (input, init) => {
    const url = new URL(String(input));
    metaFetchCalls.push({ url, init });
    check(`Meta ${payload.provider} uses a fixed official HTTPS endpoint only`, url.origin === "https://graph.facebook.com" && url.pathname === payload.path && url.searchParams.get("url") === payload.sourceUrl && url.searchParams.get("omitscript") === "true" && url.searchParams.get("maxwidth") === "658");
    const headers = new Headers(init?.headers);
    check(`Meta ${payload.provider} forwards no auth, cookies, referrer, redirects or cache`, init?.method === "GET" && init.redirect === "error" && init.credentials === "omit" && init.referrerPolicy === "no-referrer" && init.cache === "no-store" && init.signal instanceof AbortSignal && [...headers.keys()].join(",") === "accept");
    return new Response(JSON.stringify(metaResponse(payload)), { headers: { "content-type": "text/javascript; charset=UTF-8" } });
  };
  check(`Meta ${payload.provider} official JSON MIME narrows to canonical identity without HTML or metadata`, JSON.stringify(await readMetaVideoEmbed(payload)) === JSON.stringify({ status: "ready", provider: payload.provider, sourceUrl: payload.sourceUrl }));
}
const beforeUnsupported = metaFetchCalls.length;
for (const payload of [
  { provider: "youtube", video_url: "https://www.youtube.com/watch?v=123" },
  { provider: "direct", video_url: "https://169.254.169.254/film.mp4" },
  { provider: "facebook", video_url: "https://www.facebook.com/share/v/short" },
  { provider: "facebook", video_url: "https://user:password@www.facebook.com/reel/123" },
  { provider: "facebook", video_url: "https://facebook.com.evil.test/reel/123" },
  { provider: "instagram", video_url: "https://www.instagram.com/p/DGOSAUyC903/" },
  { provider: "instagram", video_url: "http://127.0.0.1/reel/ABC123/" },
]) {
  check(`Meta unsupported or unsafe ${payload.provider} request is rejected before network`, (await readMetaVideoEmbed(payload)).reason === "unsupported");
}
check("Meta unsupported requests perform no fetch", metaFetchCalls.length === beforeUnsupported);
const metaPositive = metaPayloads[0];
for (const [label, response, reason] of [
  ["non-JSON login HTML", new Response("<html><body>Log in</body></html>"), "invalid_response"],
  ["JavaScript body", new Response("(()=>{throw new Error('must never execute')})()"), "invalid_response"],
  ["provider identity mismatch", new Response(JSON.stringify({ ...metaResponse(metaPositive), provider_name: "Other" })), "invalid_response"],
  ["source identity mismatch", new Response(JSON.stringify({ ...metaResponse(metaPositive), html: '<div class="fb-video" data-href="https://www.facebook.com/reel/456"></div>' })), "invalid_response"],
  ["not embeddable JSON", new Response(JSON.stringify({ error: { code: 24, message: "Not permitted" } })), "denied"],
  ["HTTP denied", new Response("Forbidden", { status: 403 }), "denied"],
  ["HTTP throttled", new Response("Try later", { status: 429 }), "network"],
  ["declared oversized body", new Response("{}", { headers: { "content-length": "65537" } }), "invalid_response"],
] as const) {
  metaFetchImplementation = async () => response;
  const result = await readMetaVideoEmbed(metaPositive);
  check(`Meta ${label} fails safely without returning external content`, result.status === "unavailable" && result.reason === reason && Object.keys(result).sort().join(",") === "reason,status");
}
let cancelledOversizedStream = false;
let oversizedChunksRead = 0;
metaFetchImplementation = async () => new Response(new ReadableStream<Uint8Array>({
  pull(controller) { oversizedChunksRead += 1; controller.enqueue(new Uint8Array(32_768)); },
  cancel() { cancelledOversizedStream = true; },
}));
check("Meta streamed body is bounded and cancelled even without Content-Length", (await readMetaVideoEmbed(metaPositive)).reason === "invalid_response" && cancelledOversizedStream && oversizedChunksRead <= 4);
const redirectedMetaResponse = new Response(JSON.stringify(metaResponse(metaPositive)));
Object.defineProperty(redirectedMetaResponse, "redirected", { value: true });
metaFetchImplementation = async () => redirectedMetaResponse;
check("Meta redirected response is rejected even if a transport returns it", (await readMetaVideoEmbed(metaPositive)).reason === "invalid_response");
metaFetchImplementation = async () => { throw new Error("Transport error; must not reflect URL, credentials or upstream HTML"); };
check("Meta transport failure remains a bounded source fallback result", JSON.stringify(await readMetaVideoEmbed(metaPositive)) === JSON.stringify({ status: "unavailable", reason: "network" }));
metaFetchImplementation = async (_input, init) => new Promise((_resolve, reject) => {
  init!.signal!.addEventListener("abort", () => reject(new DOMException("Timed out", "AbortError")), { once: true });
});
const metaTimeoutStarted = Date.now();
check("Meta request has a real five-second deadline and timeout fallback", (await readMetaVideoEmbed(metaPositive)).reason === "timeout" && Date.now() - metaTimeoutStarted < 6_500);

let metaAdminAllowed = false;
const metaActionOrder: string[] = [];
const mediaValidationActions = loadTranspiledModule("src/app/admin/content/topics/media-actions/validation.ts", {
  "../../../../../lib/admin/auth/require-admin-session": { requireAdminSession: async () => { metaActionOrder.push("auth"); if (!metaAdminAllowed) throw new Error("Unauthorized"); } },
  "../../../../../lib/content/public-content-read/owner": owner,
  "../../../../../lib/logging": { logError() {} },
  "../../../../../lib/supabase-admin": { getSupabaseAdmin() { throw new Error("Meta read must not access database"); } },
  "../../../../../lib/admin/content/content-types": contentTypes,
});
const readMediaVideoEmbed = mediaValidationActions.readMediaVideoEmbed as typeof readMetaVideoEmbed;
metaFetchImplementation = async () => { metaActionOrder.push("fetch"); return new Response(JSON.stringify(metaResponse(metaPositive))); };
await assert.rejects(() => readMediaVideoEmbed(metaPositive), /Unauthorized/);
check("Meta Admin action authenticates before any external request", metaActionOrder.join(",") === "auth");
metaAdminAllowed = true;
metaActionOrder.length = 0;
check("Meta Admin action delegates to the exact bounded public read owner after authentication", (await readMediaVideoEmbed(metaPositive)).status === "ready" && metaActionOrder.join(",") === "auth,fetch");
metaFetchImplementation = async () => { throw new Error("Unplanned external request"); };

const mediaTypes = await jiti.import<Record<string, unknown>>(
  "../src/lib/media-center/types.ts",
);
const mediaAdapter = loadTranspiledModule(
  "src/lib/media-center/adapt-topic-row.ts",
  {
    "../content/public-content-read/owner": owner,
    "../content/public-content-read/contract": publicContract,
    "./types": mediaTypes,
  },
);
const adaptPublicContentToMediaItem =
  mediaAdapter.adaptPublicContentToMediaItem as (
    item: Record<string, unknown>,
  ) => Record<string, unknown> | null;

const MARKDOWN_FIXTURE = [
  "## عنوان تمثيلي",
  "نص تمثيلي آمن.",
  "",
  "- عنصر أول",
  "- عنصر ثان",
  "",
  "[رابط داخلي](/topics/example)",
].join("\n");

const GALLERY_IMAGES = [
  {
    url: "https://cdn.example.test/gallery/second.jpg",
    alt: "الصورة الثانية أولًا",
    caption: "تعليق الترتيب الأول",
  },
  {
    url: "https://cdn.example.test/gallery/first.jpg",
    alt: "الصورة الأولى ثانيًا",
    caption: "تعليق الترتيب الثاني",
  },
  {
    url: "https://cdn.example.test/gallery/third.jpg",
    alt: "الصورة الثالثة",
    caption: null,
  },
] as const;

function topicRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 101,
    slug: "p1-ghi-fixture",
    title: "P1 GHI fixture",
    excerpt: "Representative excerpt",
    content: MARKDOWN_FIXTURE,
    image: "https://cdn.example.test/canonical-cover.jpg",
    image_alt: "Canonical cover alt",
    category: "Category",
    category_slug: "category",
    series: "Series",
    series_slug: "series",
    date_label: "10 سبتمبر 2026",
    published_at: "2026-09-10T12:00:00.000Z",
    updated_at: "2026-09-10T12:00:00.000Z",
    content_type: "article",
    is_featured: false,
    is_popular: false,
    views_count: 0,
    media_payload: null,
    media_kind: null,
    media_duration: null,
    media_thumbnail: null,
    media_gallery_cover: null,
    media_gallery_cover_alt: null,
    media_project: null,
    seo_title: "",
    seo_description: "",
    seo_keywords: [],
    focus_keyword: "",
    canonical_url: "",
    robots_index: true,
    robots_follow: true,
    og_image: "",
    og_image_alt: "",
    faq: [],
    show_title_on_page: true,
    show_image_on_page: true,
    show_excerpt_on_page: true,
    show_date_on_page: true,
    show_category_on_page: true,
    show_series_on_page: true,
    show_intro_card_on_page: true,
    show_faq_on_page: true,
    show_faq_title_on_page: true,
    ...overrides,
  };
}

function rangeIs(from: number, to: number) {
  return (operations: readonly QueryOperation[]) => {
    const range = operations.findLast(
      (operation) => operation.method === "range",
    );
    assert.deepEqual(range?.args, [from, to]);
  };
}

await verifyInstalledNextCacheRejectsWithoutWriting();

// The cache double itself must never write a rejected value and must retain a
// successful value. Every owner recovery scenario below then proves it uses
// this fulfilled-only boundary correctly.
resetScenario();
let directCacheAttempts = 0;
const directlyCached = unstableCacheMock(async () => {
  directCacheAttempts += 1;
  if (directCacheAttempts === 1) throw new Error("transient direct failure");
  return "recovered";
}, ["fulfilled-only-contract"]);
await assert.rejects(directlyCached);
check("rejected cache callback writes no entry", cacheWrites === 0);
check("second cache attempt reaches its source", (await directlyCached()) === "recovered");
check("fulfilled cache callback writes exactly once", cacheWrites === 1);
check("valid cached data remains reusable", (await directlyCached()) === "recovered");
check("valid cache hit avoids a third source call", directCacheAttempts === 2 && cacheHits === 1);

// Exercise the actual server read owner: provider syntax is private, while the
// client-safe intent normalization and every query operation remain unchanged.
const searchColumns = [
  "title", "excerpt", "seo_description", "slug", "category", "category_slug",
  "series", "series_slug", "date_label", "media_project",
];
const providerSearchCases = [
  { label: "undefined", search: undefined, escaped: "" },
  { label: "null", search: null, escaped: "" },
  { label: "empty", search: "", escaped: "" },
  { label: "invisible-only", search: " \t\u200B\u200C\u200D\uFEFF\n ", escaped: "" },
  { label: "Arabic whitespace", search: "  فينيسيا \n الجديدة  ", escaped: "فينيسيا الجديدة" },
  { label: "compatibility normalization", search: "ＡＢＣ １２３", escaped: "ABC 123" },
  { label: "combining normalization", search: "e\u0301", escaped: "é" },
  { label: "quotes and backslash", search: 'a"b\\c', escaped: 'a\\"b\\\\c' },
  { label: "literal wildcards", search: "100%_*", escaped: "100\\%\\_\\*" },
  { label: "quoted predicate punctuation", search: "a,b.(c)", escaped: "a,b.(c)" },
  { label: "maximum normalized length", search: "س".repeat(125), escaped: "س".repeat(120) },
];
for (const { label, search, escaped } of providerSearchCases) {
  resetScenario();
  const expectedOperations: QueryOperation[] = [
    { method: "select", args: [owner.PUBLIC_CONTENT_COLLECTION_SELECT, { count: "exact" }] },
    { method: "in", args: ["content_type", ["article", "news"]] },
    { method: "eq", args: ["status", "published"] },
    { method: "is", args: ["deleted_at", null] },
    { method: "not", args: ["slug", "like", "e2e-test%"] },
    { method: "in", args: ["id", [101, 102]] },
    { method: "eq", args: ["series_slug", "series-a"] },
    { method: "in", args: ["series_slug", ["series-a", "series-b"]] },
    { method: "eq", args: ["is_popular", true] },
    { method: "neq", args: ["id", 202] },
    { method: "or", args: ["category_slug.eq.category-a,series_slug.eq.series-a"] },
    ...(escaped ? [{ method: "or", args: [searchColumns.map(column => `${column}.ilike."%${escaped}%"`).join(",")] }] : []),
    { method: "order", args: ["published_at", { ascending: true }] },
    { method: "order", args: ["id", { ascending: true }] },
    { method: "range", args: [0, 5] },
  ];
  replaceQueryPlan([{
    label: `private provider search ${label}`,
    table: "topics",
    result: success([], { count: 0 }),
    inspect: operations => assert.deepEqual(operations, expectedOperations, `Actual query preserves eligibility, filters, search grammar, sort and range for ${label}`),
  }]);
  const result = await loadPublicContentCollection({
    contentTypes: ["article", "news"], search, includeIds: [101, 102],
    seriesSlug: "series-a", seriesSlugs: ["series-a", "series-b"],
    popularOnly: true, excludeIds: [202], sort: "oldest", pageSize: 6,
    relatedTo: { categorySlug: "category-a", seriesSlug: "series-a" },
  });
  assert.deepEqual(result, { featured: null, items: [], totalCount: 0, page: 1, pageSize: 6, totalPages: 1, startIndex: 0, endIndex: 0 });
  assertPlanConsumed(`private provider search ${label}`);
  check(`private provider search ${label} preserves actual query and empty output`, queryLog.length === 1 && cacheWrites === (escaped ? 0 : 1));
}
for (const privateName of ["PUBLIC_CONTENT_SEARCH_FIELDS", "escapePublicContentSearchTerm", "buildPublicContentSearchOrFilter", "applyPublicContentTextSearch"]) {
  check(`${privateName} is absent from public intent and server API exports`, !Object.hasOwn(publicContract, privateName) && !Object.hasOwn(owner, privateName));
}

resetScenario();
replaceQueryPlan([
  {
    label: "collection data",
    table: "topics",
    result: success([topicRow()], { count: 1 }),
  },
]);
const collectionData = await loadPublicContentCollection({
  contentTypes: ["article"],
  page: 1,
  pageSize: 12,
});
check(
  "collection Data is distinct and complete",
  collectionData.items.length === 1 &&
    collectionData.items[0]?.slug === "p1-ghi-fixture" &&
    collectionData.totalCount === 1,
);
check("collection preserves authored legacy date labels", collectionData.items[0]?.date === "10 سبتمبر 2026");
assertPlanConsumed("collection Data");
const collectionReadsAfterData = queryLog.length;
await loadPublicContentCollection({
  contentTypes: ["article"],
  page: 1,
  pageSize: 12,
});
check(
  "valid collection result retains current cache behavior",
  queryLog.length === collectionReadsAfterData && cacheHits === 1,
);

resetScenario();
replaceQueryPlan([
  {
    label: "most-viewed collection",
    table: "topics",
    inspect: (operations) => {
      const orderOperations = operations.filter(
        (operation) => operation.method === "order",
      );
      assert.deepEqual(orderOperations.map((operation) => operation.args), [
        ["views_count", { ascending: false }],
        ["published_at", { ascending: false }],
        ["id", { ascending: false }],
      ]);
      assert.equal(
        operations.some(
          (operation) =>
            operation.method === "eq" &&
            operation.args[0] === "is_popular",
        ),
        false,
      );
    },
    result: success(
      [
        topicRow({
          id: 201,
          slug: "most-viewed-editorial-false",
          views_count: 900,
          is_popular: false,
        }),
        topicRow({
          id: 202,
          slug: "second-most-viewed-editorial-true",
          views_count: 450,
          is_popular: true,
        }),
      ],
      { count: 2 },
    ),
  },
]);
const mostViewedCollection = await loadPublicContentCollection({
  contentTypes: ["article"],
  page: 1,
  pageSize: 2,
  sort: "most-viewed",
});
check(
  "Most Read uses views_count order without filtering editorial is_popular",
  mostViewedCollection.items[0]?.id === 201 &&
    mostViewedCollection.items[0]?.viewsCount === 900 &&
    mostViewedCollection.items[0]?.isPopular === false &&
    mostViewedCollection.items[1]?.id === 202 &&
    mostViewedCollection.items[1]?.isPopular === true,
);
assertPlanConsumed("most-viewed collection");

const COLLECTION_GALLERY_COVER =
  "https://cdn.example.test/gallery/projected-cover.jpg";
const COLLECTION_GALLERY_COVER_ALT = "وصف الغلاف المحفوظ في المعرض";
let observedRichMediaCollectionProjection = false;
resetScenario();
replaceQueryPlan([
  {
    label: "collection Gallery projection aliases",
    table: "topics",
    inspect: (operations) => {
      const select = operations.find(
        (operation) => operation.method === "select",
      );
      const projection = select?.args[0];
      if (typeof projection !== "string") {
        throw new TypeError("Collection select projection must be a string.");
      }
      assert.ok(
        projection.includes("media_kind:media_payload->>kind") &&
          projection.includes(
            "media_gallery_cover:media_payload->images->0->>url",
          ) &&
          projection.includes(
            "media_gallery_cover_alt:media_payload->images->0->>alt",
          ) &&
          projection.includes("media_thumbnail:media_payload->>thumbnail"),
      );
      observedRichMediaCollectionProjection = true;
    },
    result: success(
      [
        topicRow({
          id: 108,
          slug: "collection-gallery-projection",
          content_type: "gallery",
          image: "https://cdn.example.test/gallery/legacy-explicit-cover.jpg",
          image_alt: "Legacy explicit cover alt",
          media_kind: "gallery",
          media_gallery_cover: COLLECTION_GALLERY_COVER,
          media_gallery_cover_alt: COLLECTION_GALLERY_COVER_ALT,
        }),
      ],
      { count: 1 },
    ),
  },
]);
const galleryCollection = await loadPublicContentCollection({
  contentTypes: ["gallery"],
  page: 1,
  pageSize: 17,
});
const galleryCollectionItem = galleryCollection.items[0];
check(
  "Collection query dynamically requests every Rich Media projection alias",
  observedRichMediaCollectionProjection,
);
check(
  "Collection Gallery gives the persisted payload cover priority over the legacy image field",
  galleryCollectionItem?.image === COLLECTION_GALLERY_COVER,
);
check(
  "Collection Gallery preserves the projected payload cover Alt",
  galleryCollectionItem?.imageAlt === COLLECTION_GALLERY_COVER_ALT &&
    galleryCollectionItem.mediaKind === "gallery",
);
assertPlanConsumed("Collection Gallery projection aliases");

const COLLECTION_VIDEO_THUMBNAIL =
  "https://cdn.example.test/video/projected-thumbnail.jpg";
resetScenario();
replaceQueryPlan([
  {
    label: "collection Video projection aliases",
    table: "topics",
    result: success(
      [
        topicRow({
          id: 109,
          slug: "collection-video-projection",
          content_type: "video",
          image: "https://cdn.example.test/video/legacy-explicit-cover.jpg",
          image_alt: "وصف الصورة المصغرة المنشورة",
          media_kind: "video",
          media_thumbnail: COLLECTION_VIDEO_THUMBNAIL,
          media_duration: "8:04",
        }),
      ],
      { count: 1 },
    ),
  },
]);
const videoCollection = await loadPublicContentCollection({
  contentTypes: ["video"],
  page: 1,
  pageSize: 18,
});
const videoCollectionItem = videoCollection.items[0];
const adaptedCollectionVideo = videoCollectionItem
  ? adaptPublicContentToMediaItem(videoCollectionItem)
  : null;
check(
  "Collection Video gives media_payload thumbnail priority over the legacy image field",
  videoCollectionItem?.image === COLLECTION_VIDEO_THUMBNAIL,
);
check(
  "Collection Video adapter preserves projected thumbnail, type, duration, and Alt",
  adaptedCollectionVideo?.image === COLLECTION_VIDEO_THUMBNAIL &&
    adaptedCollectionVideo.type === "video" &&
    adaptedCollectionVideo.duration === "8:04" &&
    adaptedCollectionVideo.imageAlt === "وصف الصورة المصغرة المنشورة",
);
assertPlanConsumed("Collection Video projection aliases");

resetScenario();
const mismatchedCollectionInput = {
  contentTypes: ["gallery"],
  page: 1,
  pageSize: 19,
};
replaceQueryPlan([
  {
    label: "mismatched collection Rich Media kind",
    table: "topics",
    result: success(
      [
        topicRow({
          id: 110,
          slug: "mismatched-collection-rich-media",
          content_type: "gallery",
          image: "",
          media_kind: "video",
          media_thumbnail: COLLECTION_VIDEO_THUMBNAIL,
        }),
      ],
      { count: 1 },
    ),
  },
]);
await expectContractFailure("Collection mismatched Rich Media kind", () =>
  loadPublicContentCollection(mismatchedCollectionInput),
);
check(
  "Collection Rich Media contract failure writes no false collection cache entry",
  cacheWrites === 0,
);
replaceQueryPlan([
  {
    label: "collection Rich Media recovery",
    table: "topics",
    result: success(
      [
        topicRow({
          id: 111,
          slug: "collection-rich-media-recovered",
          content_type: "gallery",
          image: "",
          media_kind: "gallery",
          media_gallery_cover: COLLECTION_GALLERY_COVER,
          media_gallery_cover_alt: COLLECTION_GALLERY_COVER_ALT,
        }),
      ],
      { count: 1 },
    ),
  },
]);
const recoveredRichMediaCollection = await loadPublicContentCollection(
  mismatchedCollectionInput,
);
check(
  "Collection request after Rich Media contract failure reaches source and succeeds",
  recoveredRichMediaCollection.items[0]?.slug ===
    "collection-rich-media-recovered" && queryLog.length === 2,
);
check(
  "Collection cache stores only the valid Rich Media recovery",
  cacheWrites === 1,
);
assertPlanConsumed("Collection Rich Media contract recovery");

resetScenario();
replaceQueryPlan([
  {
    label: "genuine empty collection",
    table: "topics",
    result: success([], { count: 0 }),
  },
]);
const genuineEmpty = await loadPublicContentCollection({
  contentTypes: ["article"],
  page: 1,
  pageSize: 7,
});
check(
  "genuine Empty remains a successful zero-result collection",
  genuineEmpty.items.length === 0 &&
    genuineEmpty.totalCount === 0 &&
    genuineEmpty.page === 1 &&
    genuineEmpty.totalPages === 1,
);
assertPlanConsumed("genuine Empty");

resetScenario();
const collectionRecoveryInput = {
  contentTypes: ["article"],
  page: 1,
  pageSize: 9,
};
replaceQueryPlan([
  {
    label: "collection query failure",
    table: "topics",
    result: failure("collection source unavailable"),
  },
]);
await expectQueryFailure("collection Query Failure", () =>
  loadPublicContentCollection(collectionRecoveryInput),
);
check("collection Query Failure is not cached", cacheWrites === 0);
replaceQueryPlan([
  {
    label: "collection recovery",
    table: "topics",
    result: success([topicRow({ id: 102, slug: "collection-recovered" })], {
      count: 1,
    }),
  },
]);
const recoveredCollection = await loadPublicContentCollection(
  collectionRecoveryInput,
);
check(
  "request after collection failure reaches source and succeeds",
  recoveredCollection.items[0]?.slug === "collection-recovered" &&
    queryLog.length === 2,
);
check("recovered collection success is cached", cacheWrites === 1);
await loadPublicContentCollection(collectionRecoveryInput);
check(
  "recovered collection cache serves only valid data",
  queryLog.length === 2 && cacheHits === 1,
);
assertPlanConsumed("collection recovery");

resetScenario();
replaceQueryPlan([
  {
    label: "collection null exact count",
    table: "topics",
    result: success([], { count: null }),
  },
]);
const nullCollectionCountFailure = await captureFailure(() =>
  loadPublicContentCollection({
    contentTypes: ["article"],
    page: 1,
    pageSize: 16,
  }),
);
check(
  "collection count:null is contract_failed and is never cached",
  (nullCollectionCountFailure as { code?: unknown } | null)?.code ===
    "contract_failed" && cacheWrites === 0,
);
assertPlanConsumed("collection null exact count");

const outOfRangeResult: QueryResult = {
  data: null,
  error: { code: "PGRST103", message: "Requested range not satisfiable" },
  count: null,
};
const outOfRangeInput = {
  contentTypes: ["article"],
  page: 9999,
  pageSize: 6,
  search: "فينيسيا",
  seriesSlug: "inspection-series",
  excludeIds: [501],
};
resetScenario();
replaceQueryPlan([
  {
    label: "out-of-range rejection",
    table: "topics",
    result: outOfRangeResult,
    inspect: rangeIs(59988, 59993),
  },
  {
    label: "out-of-range filtered exact count",
    table: "topics",
    result: success(null, { count: 9 }),
    inspect: (operations) => {
      assert.deepEqual(
        operations.find((operation) => operation.method === "select")?.args,
        ["id", { count: "exact", head: true }],
      );
      const filters = (items: readonly QueryOperation[]) => items.filter(
        (operation) => !["select", "range", "order"].includes(operation.method),
      );
      assert.deepEqual(filters(operations), filters(queryLog[0]!.operations));
    },
  },
  {
    label: "out-of-range final page",
    table: "topics",
    result: success([
      topicRow({ id: 507 }), topicRow({ id: 508 }), topicRow({ id: 509 }),
    ]),
    inspect: rangeIs(6, 11),
  },
]);
const normalizedRange = await loadPublicContentCollection(outOfRangeInput);
check(
  "PostgREST out-of-range resolves the same filtered final page with bounded recovery",
  normalizedRange.page === 2 && normalizedRange.totalPages === 2 &&
    normalizedRange.totalCount === 9 && normalizedRange.items.length === 3 &&
    normalizedRange.startIndex === 6 && normalizedRange.endIndex === 9 &&
    queryLog.length === 3 && cacheWrites === 0,
);
assertPlanConsumed("out-of-range filtered final page");

resetScenario();
replaceQueryPlan([
  { label: "empty out-of-range rejection", table: "topics", result: outOfRangeResult },
  { label: "empty out-of-range count", table: "topics", result: success(null, { count: 0 }) },
]);
const emptyRange = await loadPublicContentCollection(outOfRangeInput);
check(
  "out-of-range zero count resolves genuine Empty without another row request",
  emptyRange.page === 1 && emptyRange.totalPages === 1 &&
    emptyRange.totalCount === 0 && emptyRange.items.length === 0 &&
    queryLog.length === 2,
);
assertPlanConsumed("out-of-range Empty");

resetScenario();
replaceQueryPlan([
  { label: "out-of-range before count failure", table: "topics", result: outOfRangeResult },
  { label: "out-of-range count failure", table: "topics", result: failure("count source unavailable") },
]);
await expectQueryFailure("out-of-range count Query Failure", () =>
  loadPublicContentCollection(outOfRangeInput),
);
check("failed out-of-range count is never cached", cacheWrites === 0);
assertPlanConsumed("out-of-range count Query Failure");

resetScenario();
replaceQueryPlan([
  { label: "out-of-range before invalid count", table: "topics", result: outOfRangeResult },
  { label: "out-of-range invalid count", table: "topics", result: success(null, { count: null }) },
]);
const invalidRangeCount = await captureFailure(() =>
  loadPublicContentCollection(outOfRangeInput),
);
check(
  "out-of-range invalid exact count remains a contract failure",
  (invalidRangeCount as { code?: unknown } | null)?.code === "contract_failed" && cacheWrites === 0,
);
assertPlanConsumed("out-of-range invalid count");

resetScenario();
replaceQueryPlan([
  { label: "first-page invalid range", table: "topics", result: outOfRangeResult },
]);
await expectQueryFailure("first-page invalid range", () =>
  loadPublicContentCollection({ ...outOfRangeInput, page: 1 }),
);
check("first-page range errors do not start an out-of-range recovery loop", queryLog.length === 1);
assertPlanConsumed("first-page invalid range");

resetScenario();
const thrownRecoveryInput = {
  contentTypes: ["article"],
  page: 1,
  pageSize: 10,
};
replaceQueryPlan([
  {
    label: "collection thrown exception",
    table: "topics",
    thrown: new Error("transport exception"),
  },
]);
await assert.rejects(() => loadPublicContentCollection(thrownRecoveryInput));
check("thrown query exception is not cached", cacheWrites === 0);
replaceQueryPlan([
  {
    label: "collection recovery after exception",
    table: "topics",
    result: success([topicRow({ id: 103, slug: "exception-recovered" })], {
      count: 1,
    }),
  },
]);
const exceptionRecovery = await loadPublicContentCollection(
  thrownRecoveryInput,
);
check(
  "request after thrown query exception can succeed",
  exceptionRecovery.items[0]?.slug === "exception-recovered" &&
    queryLog.length === 2,
);
assertPlanConsumed("thrown exception recovery");

resetScenario();
const searchInput = {
  contentTypes: ["article"],
  page: 1,
  pageSize: 11,
  search: "فينيسيا",
};
replaceQueryPlan([
  {
    label: "uncached search failure",
    table: "topics",
    result: failure("search query failed"),
  },
]);
await expectQueryFailure("search Query Failure", () =>
  loadPublicContentCollection(searchInput),
);
replaceQueryPlan([
  {
    label: "uncached search recovery",
    table: "topics",
    result: success([topicRow({ id: 104, slug: "search-recovered" })], {
      count: 1,
    }),
  },
]);
const recoveredSearch = await loadPublicContentCollection(searchInput);
check(
  "search failure is not Empty and the next request succeeds",
  recoveredSearch.items[0]?.slug === "search-recovered" &&
    queryLog.length === 2 &&
    cacheWrites === 0,
);
assertPlanConsumed("search recovery");

resetScenario();
replaceQueryPlan([
  {
    label: "genuine detail not found",
    table: "topics",
    result: success(null),
  },
]);
const genuineNotFound = await loadPublicContentDetail(
  "article",
  "genuine-not-found",
);
check("genuine Not Found remains distinct as null", genuineNotFound === null);
assertPlanConsumed("genuine Not Found");
await loadPublicContentDetail("article", "genuine-not-found");
check(
  "genuine Not Found retains current valid cache behavior",
  queryLog.length === 1 && cacheHits === 1,
);

resetScenario();
replaceQueryPlan([
  {
    label: "detail query failure",
    table: "topics",
    result: failure("detail source unavailable"),
  },
]);
await expectQueryFailure("detail Query Failure", () =>
  loadPublicContentDetail("article", "detail-recovery"),
);
check("detail Query Failure is not cached as Not Found", cacheWrites === 0);
replaceQueryPlan([
  {
    label: "detail recovery",
    table: "topics",
    result: success(topicRow({ id: 105, slug: "detail-recovery", date_label: "2026-11-08" })),
  },
]);
const recoveredDetail = await loadPublicContentDetail(
  "article",
  "detail-recovery",
);
check(
  "request after detail failure reaches source and succeeds",
  recoveredDetail?.slug === "detail-recovery" && queryLog.length === 2,
);
check(
  "public detail formats a date-only label and preserves the publication timestamp",
  recoveredDetail?.date === "08/11/2026" && recoveredDetail.publishedAt === "2026-09-10T12:00:00.000Z",
);
check("recovered detail success is cached", cacheWrites === 1);
await loadPublicContentDetail("article", "detail-recovery");
check(
  "recovered detail cache cannot replay the earlier failure",
  queryLog.length === 2 && cacheHits === 1,
);
assertPlanConsumed("detail recovery");

resetScenario();
replaceQueryPlan([{
  label: "detail invalid ISO-shaped authored date label",
  table: "topics",
  result: success(topicRow({ id: 106, slug: "invalid-date-label", date_label: "2026-02-29" })),
}]);
const invalidDateLabelDetail = await loadPublicContentDetail("article", "invalid-date-label");
check("public detail preserves ISO-shaped authored text when the calendar date is invalid",
  invalidDateLabelDetail?.date === "2026-02-29" && invalidDateLabelDetail.publishedAt === "2026-09-10T12:00:00.000Z");
assertPlanConsumed("detail invalid ISO-shaped authored date label");

async function verifyFilterOptionFailure(
  failedTable: "topic_categories" | "topic_series",
) {
  resetScenario();
  replaceQueryPlan([
    {
      label: `${failedTable} filter options`,
      table: "topic_categories",
      result:
        failedTable === "topic_categories"
          ? failure("category options failed")
          : success([{ slug: "category", name: "Category" }]),
    },
    {
      label: `${failedTable} filter options`,
      table: "topic_series",
      result:
        failedTable === "topic_series"
          ? failure("series options failed")
          : success([{ slug: "series", name: "Series" }]),
    },
  ]);
  await expectQueryFailure(`${failedTable} filter-options failure`, () =>
    loadPublicContentFilterOptions(),
  );
  check(`${failedTable} filter-options failure is not cached`, cacheWrites === 0);
  replaceQueryPlan([
    {
      label: `${failedTable} filter options recovery`,
      table: "topic_categories",
      result: success([{ slug: "category", name: "Category" }]),
    },
    {
      label: `${failedTable} filter options recovery`,
      table: "topic_series",
      result: success([{ slug: "series", name: "Series" }]),
    },
  ]);
  const recovered = await loadPublicContentFilterOptions();
  check(
    `${failedTable} filter-options next request succeeds without partial truth`,
    recovered.categories.length === 1 &&
      recovered.series.length === 1 &&
      queryLog.length === 4,
  );
  check(`${failedTable} recovered filter options are cached`, cacheWrites === 1);
  await loadPublicContentFilterOptions();
  check(
    `${failedTable} filter-options cache contains only recovered data`,
    queryLog.length === 4 && cacheHits === 1,
  );
  assertPlanConsumed(`${failedTable} filter-options recovery`);
}

await verifyFilterOptionFailure("topic_categories");
await verifyFilterOptionFailure("topic_series");

resetScenario();
replaceQueryPlan([
  {
    label: "category filter options null data",
    table: "topic_categories",
    result: success(null),
  },
  {
    label: "series filter options paired success",
    table: "topic_series",
    result: success([]),
  },
]);
const nullFilterOptionsFailure = await captureFailure(() =>
  loadPublicContentFilterOptions(),
);
check(
  "filter-options data:null/error:null is contract_failed and is never cached",
  (nullFilterOptionsFailure as { code?: unknown } | null)?.code ===
    "contract_failed" && cacheWrites === 0,
);
assertPlanConsumed("filter-options null data");

resetScenario();
const hierarchyInput = {
  contentTypes: ["article"],
  page: 1,
  pageSize: 13,
  categorySlugs: ["parent"],
};
replaceQueryPlan([
  {
    label: "category hierarchy failure",
    table: "topic_categories",
    result: failure("hierarchy unavailable"),
  },
  {
    // A fallback implementation will consume this and falsely resolve Data;
    // the correct implementation throws before issuing this collection read.
    label: "forbidden collection fallback after hierarchy failure",
    table: "topics",
    result: success([topicRow()], { count: 1 }),
  },
]);
await expectQueryFailure("category-hierarchy Query Failure", () =>
  loadPublicContentCollection(hierarchyInput),
);
check(
  "category-hierarchy failure stops before a narrowed collection fallback",
  queryLog.length === 1 && cacheWrites === 0,
);
replaceQueryPlan([
  {
    label: "category hierarchy recovery",
    table: "topic_categories",
    result: success([
      {
        id: 1,
        name: "Parent",
        slug: "parent",
        parent_id: null,
        sort_order: 1,
        is_active: true,
        status: "published",
      },
      {
        id: 2,
        name: "Child",
        slug: "child",
        parent_id: 1,
        sort_order: 2,
        is_active: true,
        status: "published",
      },
    ]),
  },
  {
    label: "collection after hierarchy recovery",
    table: "topics",
    inspect: (operations) => {
      const categoryFilter = operations.find(
        (operation) =>
          operation.method === "in" &&
          operation.args[0] === "category_slug",
      );
      assert.deepEqual(categoryFilter?.args[1], ["parent", "child"]);
    },
    result: success([topicRow({ id: 106, slug: "hierarchy-recovered" })], {
      count: 1,
    }),
  },
]);
const recoveredHierarchy = await loadPublicContentCollection(hierarchyInput);
check(
  "category-hierarchy next request reaches full source scope and succeeds",
  recoveredHierarchy.items[0]?.slug === "hierarchy-recovered" &&
    queryLog.length === 3,
);
assertPlanConsumed("category-hierarchy recovery");

resetScenario();
replaceQueryPlan([
  {
    label: "Feed category hierarchy",
    table: "topic_categories",
    result: success([
      {
        id: 301,
        name: "Parent",
        slug: "feed-parent",
        parent_id: null,
        sort_order: 1,
        is_active: true,
        status: "published",
      },
      {
        id: 302,
        name: "Child",
        slug: "feed-child",
        parent_id: 301,
        sort_order: 1,
        is_active: true,
        status: "published",
      },
    ]),
  },
  {
    label: "Feed category selected Series scope",
    table: "topic_series",
    inspect: (operations) => {
      const seriesFilter = operations.find(
        (operation) => operation.method === "in" && operation.args[0] === "slug",
      );
      assert.deepEqual(seriesFilter?.args[1], ["series-a"]);
    },
    result: success([{ category_id: 302 }]),
  },
  {
    label: "Feed parent grouped exact count",
    table: "rpc:public_feed_category_counts",
    inspect: (operations) => {
      assert.deepEqual(operations[0]?.args[0], {
        p_categories: [{ id: 301, slugs: ["feed-parent", "feed-child"] }],
        p_series_slugs: ["series-a"],
      });
    },
    result: success([{ category_id: 301, article_count: 260 }]),
  },
]);
const feedCategories = await loadPublicContentFeedCategories({
  limit: 20,
  categorySlugs: ["feed-parent"],
  seriesSlugs: ["series-a"],
});
check(
  "Feed category count is the true parent-plus-descendants total, not item limit",
  feedCategories.length === 1 && feedCategories[0]?.count === 260,
);
assertPlanConsumed("Feed parent grouped exact count");

for (const allEmpty of [false, true]) {
  resetScenario();
  replaceQueryPlan([
    {
      label: "Feed visible taxonomy before result limit",
      table: "topic_categories",
      result: success([
        { id: 311, name: "Empty", slug: "feed-empty", parent_id: null, sort_order: 1, is_active: true, status: "published" },
        { id: 312, name: "Visible", slug: "feed-visible", parent_id: null, sort_order: 2, is_active: true, status: "published" },
        { id: 313, name: "Later", slug: "feed-later", parent_id: null, sort_order: 3, is_active: true, status: "published" },
      ]),
    },
    {
      label: "Feed visible taxonomy selected Series",
      table: "topic_series",
      result: success([{ category_id: 311 }, { category_id: 312 }, { category_id: 313 }]),
    },
    {
      label: "Feed exact scoped counts include categories beyond display limit",
      table: "rpc:public_feed_category_counts",
      inspect: (operations) => {
        assert.deepEqual(operations[0]?.args[0], {
          p_categories: [
            { id: 311, slugs: ["feed-empty"] },
            { id: 312, slugs: ["feed-visible"] },
            { id: 313, slugs: ["feed-later"] },
          ],
          p_series_slugs: ["series-a"],
        });
      },
      result: success([
        { category_id: 311, article_count: 0 },
        { category_id: 312, article_count: allEmpty ? 0 : 4 },
        { category_id: 313, article_count: allEmpty ? 0 : 2 },
      ]),
    },
  ]);
  const visibleFeedCategories = await loadPublicContentFeedCategories({
    limit: 1,
    categorySlugs: ["feed-empty", "feed-visible", "feed-later"],
    seriesSlugs: ["series-a"],
  });
  assert.deepEqual(visibleFeedCategories.map((category) => [category.slug, category.count]),
    allEmpty ? [] : [["feed-visible", 4]],
    "Category Feed hides scoped zero counts before the display limit without changing taxonomy data");
  assertPlanConsumed(`Feed visible taxonomy allEmpty=${allEmpty}`);
}

for (const { size, positiveIndex, batchSizes } of [
  { size: 60, positiveIndex: 59, batchSizes: [60] },
  { size: 61, positiveIndex: 60, batchSizes: [60, 1] },
  { size: 121, positiveIndex: 60, batchSizes: [60, 60] },
  { size: 121, positiveIndex: 120, batchSizes: [60, 60, 1] },
]) {
  resetScenario();
  const categoryRows = Array.from({ length: size }, (_, index) => ({
    id: 1000 + index, name: `Category ${index + 1}`, slug: `feed-boundary-${index + 1}`,
    parent_id: null, sort_order: index, is_active: true, status: "published",
  }));
  const steps: QueryPlanStep[] = [{
    label: `Feed category boundary hierarchy ${size}`,
    table: "topic_categories", result: success(categoryRows),
  }];
  for (const [batchIndex, batchSize] of batchSizes.entries()) {
    const offset = batchIndex * 60;
    const batch = categoryRows.slice(offset, offset + batchSize);
    steps.push({
      label: `Feed bounded exact count ${size}:${offset}`,
      table: "rpc:public_feed_category_counts",
      inspect: (operations) => {
        assert.deepEqual(operations[0]?.args[0], {
          p_categories: batch.map((category) => ({ id: category.id, slugs: [category.slug] })),
          p_series_slugs: [],
        });
        assert.ok(batch.length <= 60, "Existing grouped-count RPC bound is preserved");
      },
      result: success(batch.map((category) => ({
        category_id: category.id, article_count: category.id === 1000 + positiveIndex ? 3 : 0,
      }))),
    });
  }
  replaceQueryPlan(steps);
  const visible = await loadPublicContentFeedCategories({ limit: 1, categorySlugs: [], seriesSlugs: [] });
  assert.deepEqual(visible.map((category) => [category.id, category.count]), [[1000 + positiveIndex, 3]]);
  assertPlanConsumed(`Feed categories ${size} preserve RPC60 with ${batchSizes.join("+")} and stop after sufficient eligible results`);
}

for (const invalidSecondBatch of [false, true]) {
  resetScenario();
  const categoryRows = Array.from({ length: 61 }, (_, index) => ({
    id: 2000 + index, name: `Category ${index + 1}`, slug: `feed-failure-${index + 1}`,
    parent_id: null, sort_order: index, is_active: true, status: "published",
  }));
  replaceQueryPlan([
    { label: "Feed multi-batch failure hierarchy", table: "topic_categories", result: success(categoryRows) },
    { label: "Feed successful empty first count batch", table: "rpc:public_feed_category_counts",
      result: success(categoryRows.slice(0, 60).map((category) => ({ category_id: category.id, article_count: 0 }))) },
    { label: "Feed failing second count batch", table: "rpc:public_feed_category_counts",
      result: invalidSecondBatch ? success([{ category_id: 999999, article_count: 3 }]) : failure("Second grouped count unavailable") },
  ]);
  const readCategories = () => loadPublicContentFeedCategories({ limit: 1, categorySlugs: [], seriesSlugs: [] });
  if (invalidSecondBatch) await expectContractFailure("Feed later count batch rejects an unrequested category identity", readCategories);
  else await expectQueryFailure("Feed later count batch failure", readCategories);
  check("Feed later count batch never caches partial results or false Empty", cacheWrites === 1);
  assertPlanConsumed(`Feed later count batch invalid=${invalidSecondBatch}`);
}

resetScenario();
replaceQueryPlan([
  {
    label: "Feed category RPC failure hierarchy",
    table: "topic_categories",
    result: success([{ id: 301, name: "Parent", slug: "feed-parent", parent_id: null,
      sort_order: 1, is_active: true, status: "published" }]),
  },
  {
    label: "Feed category RPC failure",
    table: "rpc:public_feed_category_counts",
    result: failure("Grouped category count unavailable"),
  },
]);
await expectQueryFailure("Feed grouped Category RPC Query Failure", () =>
  loadPublicContentFeedCategories({ limit: 1, categorySlugs: ["feed-parent"], seriesSlugs: [] }),
);
check("Feed grouped Category RPC failure is not cached as Empty", cacheWrites === 1);
assertPlanConsumed("Feed grouped Category RPC failure");
replaceQueryPlan([{
  label: "Feed category RPC recovery",
  table: "rpc:public_feed_category_counts",
  result: success([{ category_id: 301, article_count: 2 }]),
}]);
const recoveredGroupedCategories = await loadPublicContentFeedCategories({
  limit: 1, categorySlugs: ["feed-parent"], seriesSlugs: [],
});
check("Feed grouped Category RPC recovery reaches source and returns count",
  recoveredGroupedCategories[0]?.count === 2 && queryLog.length === 3);
assertPlanConsumed("Feed grouped Category RPC recovery");

resetScenario();
const feedCategoryRecoveryInput = {
  limit: 1,
  categorySlugs: ["feed-recovery"],
  seriesSlugs: [],
};
replaceQueryPlan([
  {
    label: "Feed category hierarchy failure",
    table: "topic_categories",
    result: failure("Feed category source unavailable"),
  },
]);
await expectQueryFailure("Feed category Query Failure", () =>
  loadPublicContentFeedCategories(feedCategoryRecoveryInput),
);
check(
  "Feed category failure cannot be cached as Empty",
  cacheWrites === 0,
);
replaceQueryPlan([
  {
    label: "Feed category hierarchy recovery",
    table: "topic_categories",
    result: success([
      {
        id: 303,
        name: "Recovered category",
        slug: "feed-recovery",
        parent_id: null,
        sort_order: 1,
        is_active: true,
        status: "published",
      },
    ]),
  },
  {
    label: "Feed category count recovery",
    table: "rpc:public_feed_category_counts",
    result: success([{ category_id: 303, article_count: 12 }]),
  },
]);
const recoveredFeedCategories = await loadPublicContentFeedCategories(
  feedCategoryRecoveryInput,
);
check(
  "Feed category next request reaches source and caches only recovered Data",
  recoveredFeedCategories[0]?.count === 12 &&
    queryLog.length === 3 &&
    cacheWrites === 2,
);
await loadPublicContentFeedCategories(feedCategoryRecoveryInput);
check(
  "Feed category recovered cache cannot replay the earlier failure",
  queryLog.length === 3 && cacheHits === 1,
);
assertPlanConsumed("Feed category recovery");

resetScenario();
replaceQueryPlan([
  {
    label: "Feed Series hierarchy",
    table: "topic_categories",
    result: success([
      {
        id: 401,
        name: "Series parent",
        slug: "series-parent",
        parent_id: null,
        sort_order: 1,
        is_active: true,
        status: "published",
      },
      {
        id: 402,
        name: "Series child",
        slug: "series-child",
        parent_id: 401,
        sort_order: 1,
        is_active: true,
        status: "published",
      },
    ]),
  },
  {
    label: "Feed Series rows",
    table: "topic_series",
    inspect: (operations) => {
      const categoryFilter = operations.find(
        (operation) =>
          operation.method === "in" && operation.args[0] === "category_id",
      );
      assert.deepEqual(categoryFilter?.args[1], [401, 402]);
      assert.deepEqual(
        operations.find((operation) => operation.method === "limit")?.args,
        [2],
      );
    },
    result: success([
      {
        id: 461,
        name: "Series 61",
        slug: "series-61",
        description: "Representative after sixty",
        category_id: 401,
      },
      {
        id: 462,
        name: "Series 62",
        slug: "series-62",
        description: "Second representative after sixty",
        category_id: 402,
      },
    ]),
  },
  {
    label: "Grouped Series representatives",
    table: "rpc:public_feed_series_representatives",
    inspect: (operations) => {
      assert.deepEqual(
        operations[0]?.args[0],
        { p_series_slugs: ["series-61", "series-62"] },
      );
    },
    result: success([
      { series_slug: "series-61", representative: topicRow({
        id: 4611, slug: "series-61-representative", image: "/series-61.jpg",
        image_alt: "Authored Series 61 alt", series_slug: "series-61",
      }) },
      { series_slug: "series-62", representative: topicRow({
        id: 4621, slug: "series-62-representative", image: "/series-62.jpg",
        image_alt: "Authored Series 62 alt", series_slug: "series-62",
      }) },
    ]),
  },
]);
const feedSeries = await loadPublicContentFeedSeries({
  limit: 2,
  categorySlugs: ["series-parent"],
  seriesSlugs: ["series-61", "series-62"],
});
check(
  "each Series beyond a global sixty-item window keeps its own representative and imageAlt",
  feedSeries[0]?.representative?.imageAlt === "Authored Series 61 alt" &&
    feedSeries[1]?.representative?.imageAlt === "Authored Series 62 alt",
);
assertPlanConsumed("Feed Series representatives");

resetScenario();
replaceQueryPlan([
  {
    label: "Feed empty Series hierarchy",
    table: "topic_categories",
    result: success([]),
  },
  {
    label: "Feed empty Series rows",
    table: "topic_series",
    result: success([{ id: 463, name: "Empty", slug: "series-empty",
      description: null, category_id: null }]),
  },
  {
    label: "Feed empty Series grouped read",
    table: "rpc:public_feed_series_representatives",
    result: success([]),
  },
]);
const emptyFeedSeries = await loadPublicContentFeedSeries({ limit: 1 });
check("Feed Series without a published Article keeps a null representative",
  emptyFeedSeries.length === 1 && emptyFeedSeries[0]?.representative === null);
assertPlanConsumed("Feed empty Series");

resetScenario();
replaceQueryPlan([
  { label: "Feed Series RPC failure hierarchy", table: "topic_categories", result: success([]) },
  { label: "Feed Series RPC failure selection", table: "topic_series",
    result: success([{ id: 463, name: "Empty", slug: "series-empty",
      description: null, category_id: null }]) },
  { label: "Feed Series RPC failure", table: "rpc:public_feed_series_representatives",
    result: failure("Grouped Series read unavailable") },
]);
await expectQueryFailure("Feed grouped Series RPC Query Failure", () =>
  loadPublicContentFeedSeries({ limit: 1 }),
);
check("Feed grouped Series RPC failure is not cached as Empty", cacheWrites === 1);
assertPlanConsumed("Feed grouped Series RPC failure");

resetScenario();
replaceQueryPlan([
  {
    label: "Featured exclusion refill",
    table: "topics",
    inspect: (operations) => {
      const exclusionIndex = operations.findIndex(
        (operation) =>
          operation.method === "neq" &&
          operation.args[0] === "id" &&
          operation.args[1] === 901,
      );
      const rangeIndex = operations.findIndex(
        (operation) => operation.method === "range",
      );
      assert.ok(exclusionIndex >= 0 && exclusionIndex < rangeIndex);
      assert.deepEqual(operations[rangeIndex]?.args, [0, 2]);
    },
    result: success([
      topicRow({ id: 902, slug: "refill-1" }),
      topicRow({ id: 903, slug: "refill-2" }),
      topicRow({ id: 904, slug: "refill-3" }),
    ], { count: 9 }),
  },
]);
const exclusionRefill = await loadPublicContentCollection({
  contentTypes: ["article"],
  page: 1,
  pageSize: 3,
  excludeIds: [901],
});
check(
  "Featured exclusion occurs before limit and refills the requested page",
  exclusionRefill.items.length === 3 &&
    exclusionRefill.items.every((item) => item.id !== 901),
);
assertPlanConsumed("Featured exclusion refill");

async function verifyFeaturedFailure(mode: "manual" | "automatic") {
  resetScenario();
  const input = {
    contentTypes: ["article"],
    page: 1,
    pageSize: mode === "manual" ? 14 : 15,
    featuredSelection:
      mode === "manual"
        ? { mode: "manual", topicId: 901 }
        : { mode: "automatic" },
  };
  replaceQueryPlan([
    {
      label: `${mode} featured failure`,
      table: "topics",
      result: failure(`${mode} featured unavailable`),
    },
    {
      // A `return null` implementation will continue here and resolve a list.
      label: `forbidden list fallback after ${mode} featured failure`,
      table: "topics",
      result: success([topicRow()], { count: 1 }),
    },
  ]);
  await expectQueryFailure(`${mode} featured Query Failure`, () =>
    loadPublicContentCollection(input),
  );
  check(
    `${mode} featured failure cannot degrade to an unfeatured cached list`,
    queryLog.length === 1 && cacheWrites === 0,
  );

  const featuredId = mode === "manual" ? 901 : 902;
  replaceQueryPlan([
    {
      label: `${mode} featured recovery`,
      table: "topics",
      result: success([
        topicRow({
          id: featuredId,
          slug: `${mode}-featured-item`,
          is_featured: true,
        }),
      ]),
    },
    {
      label: `${mode} featured list recovery`,
      table: "topics",
      result: success(
        [topicRow({ id: featuredId + 10, slug: `${mode}-regular-item` })],
        { count: 1 },
      ),
    },
  ]);
  const recovered = await loadPublicContentCollection(input);
  check(
    `${mode} featured next request recovers featured and regular Data`,
    recovered.featured?.id === featuredId &&
      recovered.items[0]?.slug === `${mode}-regular-item` &&
      queryLog.length === 3,
  );
  check(`${mode} featured recovered Data is cached`, cacheWrites === 1);
  await loadPublicContentCollection(input);
  check(
    `${mode} featured cache reuses only valid recovered Data`,
    queryLog.length === 3 && cacheHits === 1,
  );
  assertPlanConsumed(`${mode} featured recovery`);
}

await verifyFeaturedFailure("manual");
await verifyFeaturedFailure("automatic");

resetScenario();
const normalizedPageInput = {
  contentTypes: ["article"],
  page: 3,
  pageSize: 2,
};
replaceQueryPlan([
  {
    label: "out-of-range page count",
    table: "topics",
    inspect: rangeIs(4, 5),
    result: success([], { count: 1 }),
  },
  {
    label: "normalized-page query failure",
    table: "topics",
    inspect: rangeIs(0, 1),
    result: failure("normalized page failed"),
  },
]);
await expectQueryFailure("normalized-page Query Failure", () =>
  loadPublicContentCollection(normalizedPageInput),
);
check("normalized-page failure is not cached as Empty", cacheWrites === 0);
replaceQueryPlan([
  {
    label: "out-of-range page count recovery",
    table: "topics",
    inspect: rangeIs(4, 5),
    result: success([], { count: 1 }),
  },
  {
    label: "normalized-page recovery",
    table: "topics",
    inspect: rangeIs(0, 1),
    result: success([topicRow({ id: 107, slug: "normalized-recovered" })]),
  },
]);
const normalizedRecovery = await loadPublicContentCollection(
  normalizedPageInput,
);
check(
  "normalized-page next request reaches source and returns Data",
  normalizedRecovery.items[0]?.slug === "normalized-recovered" &&
    normalizedRecovery.page === 1 &&
    normalizedRecovery.totalCount === 1 &&
    queryLog.length === 4,
);
check("normalized-page recovered Data is cached", cacheWrites === 1);
assertPlanConsumed("normalized-page recovery");

function findGalleryImages(value: unknown): unknown[] | null {
  if (!value || typeof value !== "object") return null;
  if (Array.isArray(value)) {
    if (
      value.length > 0 &&
      value.every(
        (item) =>
          item &&
          typeof item === "object" &&
          typeof (item as { url?: unknown }).url === "string",
      )
    ) {
      return value;
    }
    for (const item of value) {
      const nested = findGalleryImages(item);
      if (nested) return nested;
    }
    return null;
  }

  for (const nestedValue of Object.values(value)) {
    const nested = findGalleryImages(nestedValue);
    if (nested) return nested;
  }
  return null;
}

resetScenario();
replaceQueryPlan([
  {
    label: "gallery detail Rich Media",
    table: "topics",
    result: success(
      topicRow({
        id: 201,
        slug: "gallery-rich-media",
        content_type: "gallery",
        image: "",
        image_alt: "Gallery cover alt",
        media_payload: {
          kind: "gallery",
          images: GALLERY_IMAGES,
        },
      }),
    ),
  },
]);
const galleryDetail = await loadPublicContentDetail(
  "gallery",
  "gallery-rich-media",
);
check("gallery detail resolves as Data", Boolean(galleryDetail));
check(
  "Public Content Read preserves Gallery order, URL identity, Alt, and Caption",
  JSON.stringify(findGalleryImages(galleryDetail)) ===
    JSON.stringify(GALLERY_IMAGES),
);
check(
  "Gallery legal cover is the first persisted Gallery identity when no explicit cover exists",
  galleryDetail?.image === GALLERY_IMAGES[0].url &&
    galleryDetail.imageAlt === GALLERY_IMAGES[0].alt,
);
const adaptedGallery = galleryDetail
  ? adaptPublicContentToMediaItem(galleryDetail)
  : null;
check("Gallery adapter produces a public Media item", Boolean(adaptedGallery));
check(
  "Gallery adapter preserves the complete ordered Rich Media contract",
  JSON.stringify(findGalleryImages(adaptedGallery)) ===
    JSON.stringify(GALLERY_IMAGES),
);
check(
  "Gallery captions never replace published Markdown body",
  adaptedGallery?.content === MARKDOWN_FIXTURE,
);
assertPlanConsumed("Gallery Rich Media");

resetScenario();
deletedMediaValues.add(GALLERY_IMAGES[0].url);
const retainedGallerySource = topicRow({ id: 203, slug: "deleted-gallery-asset", content_type: "gallery", image: GALLERY_IMAGES[0].url,
  media_payload: { kind: "gallery", images: GALLERY_IMAGES } });
const retainedSourceBefore = JSON.stringify(retainedGallerySource);
replaceQueryPlan([{ label: "retained deleted gallery source", table: "topics", result: success(retainedGallerySource) }]);
const deletedGallery = await loadPublicContentDetail("gallery", "deleted-gallery-asset");
check("Public Gallery hides deleted cover and media while preserving stored row/body/metadata", deletedGallery?.image === "" &&
  JSON.stringify(findGalleryImages(deletedGallery)) === JSON.stringify(GALLERY_IMAGES.slice(1)) &&
  deletedGallery?.content === MARKDOWN_FIXTURE && JSON.stringify(retainedGallerySource) === retainedSourceBefore);
assertPlanConsumed("Retained deleted Gallery");

resetScenario();
const deletedArticleImage = "https://fixture.supabase.co/storage/v1/object/public/images/deleted-article.jpg";
deletedMediaValues.add(deletedArticleImage);
const retainedArticleSource = topicRow({ id: 204, slug: "deleted-article-image", image: deletedArticleImage });
const retainedArticleBefore = JSON.stringify(retainedArticleSource);
replaceQueryPlan([{ label: "retained deleted article source", table: "topics", result: success([retainedArticleSource], { count: 1 }) }]);
const deletedArticleCollection = await loadPublicContentCollection({ contentTypes: ["article"], page: 1, pageSize: 12 });
check("Deleted Article collection projects image absence without changing stored content", deletedArticleCollection.items[0]?.image === "" && JSON.stringify(retainedArticleSource) === retainedArticleBefore);
assertPlanConsumed("Retained deleted Article collection");


const VIDEO_THUMBNAIL = "https://cdn.example.test/video/thumbnail.jpg";
resetScenario();
replaceQueryPlan([
  {
    label: "video thumbnail detail",
    table: "topics",
    result: success(
      topicRow({
        id: 202,
        slug: "video-thumbnail",
        content_type: "video",
        image: "",
        image_alt: "Video thumbnail alt",
        media_payload: {
          kind: "video",
          provider: "youtube",
          video_url: "https://youtu.be/dQw4w9WgXcQ",
          thumbnail: VIDEO_THUMBNAIL,
          duration: "3:32",
        },
      }),
    ),
  },
]);
const videoDetail = await loadPublicContentDetail("video", "video-thumbnail");
const adaptedVideo = videoDetail
  ? adaptPublicContentToMediaItem(videoDetail)
  : null;
check("Video detail and adapter produce Data", Boolean(videoDetail && adaptedVideo));
check(
  "legal Video thumbnail reaches the public Media contract without arbitrary fallback",
  videoDetail?.image === VIDEO_THUMBNAIL &&
    adaptedVideo?.image === VIDEO_THUMBNAIL &&
    adaptedVideo?.imageAlt === "Video thumbnail alt",
);
assertPlanConsumed("Video thumbnail");

for (const [form, videoUrl] of [
  ["watch", "https://www.youtube.com/watch?v=dQw4w9WgXcQ"],
  ["embed", "https://www.youtube.com/embed/dQw4w9WgXcQ"],
  ["shorts", "https://www.youtube.com/shorts/dQw4w9WgXcQ"],
] as const) {
  resetScenario();
  replaceQueryPlan([{
    label: `Video Detail supported ${form} URL`,
    table: "topics",
    result: success(topicRow({
      id: 203,
      slug: `video-supported-${form}`,
      content_type: "video",
      image: "",
      media_payload: {
        kind: "video", provider: "youtube", video_url: videoUrl,
        thumbnail: VIDEO_THUMBNAIL, duration: "legacy-duration",
      },
    })),
  }]);
  const supportedVideoDetail = await loadPublicContentDetail("video", `video-supported-${form}`);
  check(`Video Detail ${form} URL reaches the canonical playable contract`,
    supportedVideoDetail?.videoUrl === "https://www.youtube.com/watch?v=dQw4w9WgXcQ" &&
    supportedVideoDetail.videoDuration === "legacy-duration" &&
    supportedVideoDetail.image === VIDEO_THUMBNAIL);
  assertPlanConsumed(`Video supported ${form}`);
}

for (const [provider, videoUrl, startSeconds] of [
  ["youtube", "https://youtu.be/dQw4w9WgXcQ", 75],
  ["vimeo", "https://vimeo.com/123456789", 75],
  ["facebook", "https://www.facebook.com/watch/?v=123456789", 0],
  ["tiktok", "https://www.tiktok.com/@venesia/video/1234567890123456789", 0],
  ["instagram", "https://www.instagram.com/reel/ABCdef123_-", 0],
  ["direct", "https://cdn.example.com/movie.mp4", 75],
] as const) {
  resetScenario();
  const authoredVideoRow = topicRow({
    id: 203,
    slug: `video-provider-${provider}`,
    content_type: "video",
    image: "https://cdn.example.test/main-video-image.jpg",
    og_image: "https://cdn.example.test/explicit-open-graph.jpg",
    media_payload: {
      kind: "video", provider, video_url: videoUrl, start_seconds: startSeconds,
      thumbnail: VIDEO_THUMBNAIL, duration: "legacy-duration",
    },
  });
  const authoredBefore = JSON.stringify(authoredVideoRow);
  replaceQueryPlan([{
    label: `Video Detail provider ${provider}`,
    table: "topics",
    result: success(authoredVideoRow),
  }]);
  const providerDetail = await loadPublicContentDetail("video", `video-provider-${provider}`);
  const providerItem = providerDetail ? adaptPublicContentToMediaItem(providerDetail) : null;
  check(`Video ${provider} payload provider and start time reach the public playback adapter`,
    providerDetail?.videoProvider === provider && providerDetail.videoStartSeconds === startSeconds &&
    providerItem?.videoProvider === provider && providerItem.videoStartSeconds === startSeconds &&
    Boolean(providerItem.videoUrl));
  check(`Video ${provider} manual thumbnail is preferred while explicit Open Graph and duration remain independent`,
    providerDetail?.image === VIDEO_THUMBNAIL && providerItem?.image === VIDEO_THUMBNAIL &&
    providerDetail.ogImage === "https://cdn.example.test/explicit-open-graph.jpg" &&
    providerDetail.videoDuration === "legacy-duration" && providerItem.duration === "legacy-duration" &&
    JSON.stringify(authoredVideoRow) === authoredBefore);
  assertPlanConsumed(`Video provider ${provider}`);
}

for (const [label, thumbnail, image, expectedImage] of [
  ["main image fallback", null, "https://cdn.example.test/main-video-image.jpg", "https://cdn.example.test/main-video-image.jpg"],
  ["absent images", null, "", ""],
] as const) {
  resetScenario();
  replaceQueryPlan([{
    label: `Video ${label}`,
    table: "topics",
    result: success(topicRow({
      id: 203, slug: `video-${label}`, content_type: "video", image,
      media_payload: { kind: "video", provider: "youtube", video_url: "https://youtu.be/dQw4w9WgXcQ", thumbnail },
    })),
  }]);
  const detail = await loadPublicContentDetail("video", `video-${label}`);
  check(`Video ${label} does not invent a provider thumbnail or alter the existing fallback`, detail?.image === expectedImage);
  assertPlanConsumed(`Video ${label}`);
}

resetScenario();
deletedMediaValues.add(VIDEO_THUMBNAIL);
const retainedVideoSource = topicRow({
  id: 203, slug: "video-deleted-thumbnail", content_type: "video",
  image: "https://cdn.example.test/main-video-image.jpg",
  media_payload: {
    kind: "video", provider: "youtube", video_url: "https://youtu.be/dQw4w9WgXcQ",
    thumbnail: VIDEO_THUMBNAIL, duration: "legacy-duration",
  },
});
const retainedVideoBefore = JSON.stringify(retainedVideoSource);
replaceQueryPlan([{ label: "Video unavailable manual thumbnail", table: "topics", result: success(retainedVideoSource) }]);
const unavailableThumbnailVideo = await loadPublicContentDetail("video", "video-deleted-thumbnail");
check("Video unavailable managed thumbnail preserves catalog absence, playback and stored values without inventing a provider cover",
  unavailableThumbnailVideo?.image === "" && unavailableThumbnailVideo.videoUrl === "https://www.youtube.com/watch?v=dQw4w9WgXcQ" &&
  unavailableThumbnailVideo.videoDuration === "legacy-duration" && JSON.stringify(retainedVideoSource) === retainedVideoBefore);
assertPlanConsumed("Video unavailable manual thumbnail");

async function verifyInvalidRichMediaDetail(
  label: string,
  contentType: "gallery" | "video",
  slug: string,
  overrides: Record<string, unknown>,
) {
  resetScenario();
  replaceQueryPlan([
    {
      label,
      table: "topics",
      result: success(
        topicRow({
          id: contentType === "gallery" ? 301 : 302,
          slug,
          content_type: contentType,
          image: "",
          ...overrides,
        }),
      ),
    },
  ]);
  await expectContractFailure(label, () =>
    loadPublicContentDetail(contentType, slug),
  );
  check(`${label} writes no false Detail cache entry`, cacheWrites === 0);
  assertPlanConsumed(label);
}

await verifyInvalidRichMediaDetail(
  "Gallery Detail with zero images",
  "gallery",
  "gallery-zero-images",
  {
    media_payload: { kind: "gallery", images: [] },
  },
);
await verifyInvalidRichMediaDetail(
  "Gallery Detail with a blank image URL",
  "gallery",
  "gallery-blank-image-url",
  {
    media_payload: {
      kind: "gallery",
      images: [
        {
          url: "https://cdn.example.test/gallery/valid-first.jpg",
          alt: "صورة أولى صالحة",
          caption: null,
        },
        { url: "   ", alt: "صورة بلا رابط", caption: "تعليق" },
      ],
    },
  },
);
await verifyInvalidRichMediaDetail(
  "Gallery Detail with mismatched Video payload",
  "gallery",
  "gallery-video-payload-mismatch",
  {
    media_payload: {
      kind: "video",
      provider: "youtube",
      video_url: "https://youtu.be/dQw4w9WgXcQ",
      thumbnail: VIDEO_THUMBNAIL,
      duration: null,
    },
  },
);
await verifyInvalidRichMediaDetail(
  "Gallery Detail with malformed payload",
  "gallery",
  "gallery-malformed-payload",
  {
    media_payload: {
      kind: "gallery",
      images: [{ url: 42, alt: "نوع رابط غير صالح", caption: null }],
    },
  },
);
await verifyInvalidRichMediaDetail(
  "Video Detail with invalid YouTube URL",
  "video",
  "video-invalid-youtube",
  {
    media_payload: {
      kind: "video",
      provider: "youtube",
      video_url: "https://example.test/not-youtube",
      thumbnail: VIDEO_THUMBNAIL,
      duration: "1:23",
    },
  },
);
for (const [label, slug, videoUrl] of [
  ["Video Detail with a lookalike YouTube host", "video-lookalike-host", "https://notyoutube.com/watch?v=dQw4w9WgXcQ"],
  ["Video Detail with a YouTube channel URL", "video-channel-url", "https://www.youtube.com/channel/dQw4w9WgXcQ"],
] as const) {
  await verifyInvalidRichMediaDetail(label, "video", slug, {
    media_payload: {
      kind: "video", provider: "youtube", video_url: videoUrl,
      thumbnail: VIDEO_THUMBNAIL, duration: "1:23",
    },
  });
}
for (const [provider, videoUrl, startSeconds] of [
  ["vimeo", "https://vimeo.com.example.test/123456789", 0],
  ["facebook", "https://www.facebook.com/some-page", 0],
  ["tiktok", "https://www.tiktok.com/@venesia", 0],
  ["instagram", "https://www.instagram.com/venesia", 0],
  ["direct", "http://cdn.example.com/movie.mp4", 0],
  ["tiktok", "https://www.tiktok.com/@venesia/video/1234567890123456789", 75],
] as const) {
  await verifyInvalidRichMediaDetail(`Video ${provider} invalid source or unsupported start time`, "video", `video-${provider}-invalid`, {
    media_payload: {
      kind: "video", provider, video_url: videoUrl, start_seconds: startSeconds,
      thumbnail: VIDEO_THUMBNAIL, duration: "legacy-duration",
    },
  });
}
await verifyInvalidRichMediaDetail(
  "Video Detail with mismatched Gallery payload",
  "video",
  "video-gallery-payload-mismatch",
  {
    media_payload: {
      kind: "gallery",
      images: [
        {
          url: "https://cdn.example.test/gallery/not-a-video.jpg",
          alt: "بيانات معرض لا فيديو",
          caption: null,
        },
      ],
    },
  },
);
await verifyInvalidRichMediaDetail(
  "Video Detail with unsupported provider payload",
  "video",
  "video-malformed-payload",
  {
    media_payload: {
      kind: "video",
      provider: "unsupported-provider",
      video_url: "https://vimeo.com/123",
      thumbnail: VIDEO_THUMBNAIL,
      duration: null,
    },
  },
);

const richText = await jiti.import<Record<string, unknown>>(
  "../src/lib/rich-text/html-utils.ts",
);
const renderArticleMarkdownHtml = richText.renderArticleMarkdownHtml as (
  value: string,
) => string;
const renderedMarkdown = renderArticleMarkdownHtml(MARKDOWN_FIXTURE);
const renderedUnsafeMarkdown = renderArticleMarkdownHtml(
  "[خطر](javascript:alert(1)) <script>alert(1)</script>",
);
check(
  "representative Markdown renders semantic heading, text, list, and link",
  renderedMarkdown.includes("<h2>عنوان تمثيلي</h2>") &&
    renderedMarkdown.includes("<p>نص تمثيلي آمن.</p>") &&
    renderedMarkdown.includes("<ul><li>عنصر أول</li><li>عنصر ثان</li></ul>") &&
    renderedMarkdown.includes('href="/topics/example"'),
);
check(
  "representative Markdown retains shared link safety and strips executable HTML",
  renderedMarkdown.includes('rel="noopener noreferrer"') &&
    renderedMarkdown.includes('target="_blank"') &&
    !renderedUnsafeMarkdown.includes('href="javascript:') &&
    !renderedUnsafeMarkdown.includes("<script"),
);

function walk(directory: string): string[] {
  return readdirSync(directory).flatMap((entry) => {
    const absolute = path.join(directory, entry);
    return statSync(absolute).isDirectory() ? walk(absolute) : [absolute];
  });
}

function catchClauses(sourceText: string, filename: string) {
  const sourceFile = ts.createSourceFile(
    filename,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    extname(filename) === ".tsx" ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const clauses: string[] = [];
  function visit(node: ts.Node) {
    if (ts.isCatchClause(node)) clauses.push(node.block.getText(sourceFile));
    ts.forEachChild(node, visit);
  }
  visit(sourceFile);
  return clauses;
}

function inspectMediaDetailArticleGallery(sourceText: string, filename: string) {
  const sourceFile = ts.createSourceFile(
    filename,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const directGalleryMaps: string[] = [];
  const forbiddenGalleryTransforms: string[] = [];
  const publicMediaImageSources: string[] = [];
  const forbiddenMethods = new Set([
    "filter",
    "reverse",
    "slice",
    "sort",
    "splice",
    "toReversed",
    "toSorted",
  ]);

  function visit(node: ts.Node) {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression)
    ) {
      const receiver = node.expression.expression;
      const method = node.expression.name.text;
      if (
        method === "map" &&
        ts.isPropertyAccessExpression(receiver) &&
        ts.isIdentifier(receiver.expression) &&
        receiver.expression.text === "item" &&
        receiver.name.text === "galleryImages"
      ) {
        directGalleryMaps.push(node.getText(sourceFile));
      }
      if (
        forbiddenMethods.has(method) &&
        receiver.getText(sourceFile).includes("galleryImages")
      ) {
        forbiddenGalleryTransforms.push(node.getText(sourceFile));
      }
    }

    if (
      ts.isJsxSelfClosingElement(node) &&
      node.tagName.getText(sourceFile) === "PublicMediaImage"
    ) {
      const sourceAttribute = node.attributes.properties.find(
        (attribute): attribute is ts.JsxAttribute =>
          ts.isJsxAttribute(attribute) && attribute.name.getText(sourceFile) === "src",
      );
      if (
        sourceAttribute?.initializer &&
        ts.isJsxExpression(sourceAttribute.initializer) &&
        sourceAttribute.initializer.expression
      ) {
        publicMediaImageSources.push(
          sourceAttribute.initializer.expression.getText(sourceFile),
        );
      }
    }

    ts.forEachChild(node, visit);
  }
  visit(sourceFile);

  return {
    directGalleryMaps,
    forbiddenGalleryTransforms,
    publicMediaImageSources,
  };
}

const ownerSource = read("src/lib/content/public-content-read/owner.ts");
const productionSources = walk(resolve(ROOT, "src"))
  .filter((filename) => [".ts", ".tsx"].includes(extname(filename)))
  .map((filename) => ({
    filename,
    relativePath: relative(ROOT, filename).replaceAll("\\", "/"),
    source: readFileSync(filename, "utf8"),
  }));
const catchFallbackPattern =
  /\breturn\s+(?:null|\[\]|emptyCollection\b|EMPTY_RESULT\b)|(?:items|entries)\s*:\s*\[\]/u;
const ownerCatchFallbacks = catchClauses(
  ownerSource,
  "src/lib/content/public-content-read/owner.ts",
).filter((clause) => catchFallbackPattern.test(clause));
check(
  "Public Content Read owner has no catch-clause conversion to Empty or Not Found",
  ownerCatchFallbacks.length === 0,
);

const directConsumerSources = productionSources.filter(
  ({ relativePath, source }) =>
    relativePath !== "src/lib/content/public-content-read/owner.ts" &&
    (source.includes("public-content-read/owner") ||
      source.includes("public-content-read\"")),
);
const consumerCatchFallbacks = directConsumerSources.flatMap(
  ({ relativePath, source }) =>
    catchClauses(source, relativePath)
      .filter((clause) => catchFallbackPattern.test(clause))
      .map((clause) => ({ relativePath, clause })),
);
const isAllowedSitemapPartialSourceFallback = (fallback: {
  relativePath: string;
  clause: string;
}) =>
  fallback.relativePath === "src/lib/seo/generate-sitemap-entries.ts" &&
  fallback.clause.includes("source failed") &&
  fallback.clause.includes("continuing without it") &&
  fallback.clause.includes("entries: []") &&
  fallback.clause.includes("error:");
const allowedConsumerCatchFallbacks = consumerCatchFallbacks.filter(
  isAllowedSitemapPartialSourceFallback,
);
const unapprovedConsumerCatchFallbacks = consumerCatchFallbacks.filter(
  (fallback) => !isAllowedSitemapPartialSourceFallback(fallback),
);
check(
  "direct consumers contain no unapproved catch fallback that collapses Public Content failure",
  unapprovedConsumerCatchFallbacks.length === 0,
);
check(
  "the only allowed consumer fallback is the observable sitemap partial-source contract",
  allowedConsumerCatchFallbacks.length === 1 &&
    consumerCatchFallbacks.length === allowedConsumerCatchFallbacks.length,
);
check(
  "legacy query-error branches cannot return cached Empty or Not Found sentinels",
  !ownerSource.includes("return emptyCollection(input, featured)") &&
    !/if\s*\([^)]*\.error[^)]*\)\s*\{[\s\S]{0,500}?return\s+null/u.test(
      ownerSource,
    ),
);

const mediaAdapterSource = read("src/lib/media-center/adapt-topic-row.ts");
const mediaTypesSource = read("src/lib/media-center/types.ts");
const mediaDetailArticleSource = read(
  "src/components/media-center/MediaDetailArticle.tsx",
);
const mediaDetailArticleGallery = inspectMediaDetailArticleGallery(
  mediaDetailArticleSource,
  "src/components/media-center/MediaDetailArticle.tsx",
);
check(
  "Public Detail projection keeps media_payload at the Public Content Read owner",
  ownerSource.includes("PUBLIC_CONTENT_DETAIL_SELECT") &&
    ownerSource.includes("media_payload") &&
    ownerSource.includes("parseMediaTopicPayload(row.media_payload)"),
);
check(
  "Media adapter exposes Gallery data instead of converting captions into body paragraphs",
  mediaTypesSource.includes("galleryImages") &&
    mediaAdapterSource.includes("galleryImages") &&
    !mediaAdapterSource.includes("galleryCaptions") &&
    !mediaAdapterSource.includes("splitMarkdownParagraphs"),
);
check(
  "MediaDetailArticle directly maps the persisted Gallery array without an intermediate projection",
  mediaDetailArticleGallery.directGalleryMaps.length === 1,
);
const directGalleryMap = mediaDetailArticleGallery.directGalleryMaps[0] ?? "";
check(
  "MediaDetailArticle preserves Gallery order and cardinality without sort/filter/reverse/slice",
  mediaDetailArticleGallery.forbiddenGalleryTransforms.length === 0,
);
check(
  "MediaDetailArticle binds each persisted Gallery URL directly with no URL substitution",
  mediaDetailArticleGallery.publicMediaImageSources.length === 1 &&
    mediaDetailArticleGallery.publicMediaImageSources[0] === "image.url",
);
check(
  "MediaDetailArticle consumes Gallery Alt and Caption from the same direct map item",
  directGalleryMap.includes("image.alt") &&
    directGalleryMap.includes("image.caption") &&
    directGalleryMap.includes("<figcaption"),
);
check(
  "public Media Markdown adopts the existing sanitized RichTextContent owner",
  mediaDetailArticleSource.includes("RichTextContent") &&
    mediaDetailArticleSource.includes('mode="markdown"') &&
    !mediaDetailArticleSource.includes("content.map((paragraph)") &&
    !mediaDetailArticleSource.includes("function renderMarkdown") &&
    !mediaDetailArticleSource.includes("renderArticleMarkdownHtml("),
);

const paginationModel = await jiti.import<
  typeof import("../src/components/pagination-model.ts")
>("../src/components/pagination-model.ts");
const listingReadInputs: Array<Record<string, unknown>> = [];
const listingRenderer = loadTranspiledModule(
  "src/components/topics/TopicsListingContent.tsx",
  {
    "next/link": "a",
    "../Pagination": PaginationProbe,
    "./TopicsListingModule": () => null,
    "../../lib/page-blocks/configs": listingConfigs,
    "../../lib/content/public-content-read": publicContract,
    "../../lib/topics/load-public-topics": {
      loadPublicTopicsListing: async (input: Record<string, unknown>) => {
        listingReadInputs.push(input);
        const secondPage = input.page === 2;
        const empty = input.search === "no-matches";
        return {
          visibleTopics: Array.from({ length: empty ? 0 : secondPage ? 3 : 6 }, (_, index) => ({ id: index + 1 })),
          totalRegularTopics: empty ? 0 : 9,
          currentPage: empty ? 1 : secondPage ? 2 : 1,
          totalPages: empty ? 1 : 2,
          startIndex: empty ? 0 : secondPage ? 6 : 0,
          endIndex: empty ? 0 : secondPage ? 9 : 6,
        };
      },
    },
  },
).default as (props: Record<string, unknown>) => Promise<unknown>;

function collectRenderedElements(node: unknown, type: unknown): Array<{ props: Record<string, unknown> }> {
  if (Array.isArray(node)) return node.flatMap((child) => collectRenderedElements(child, type));
  if (!node || typeof node !== "object" || !("props" in node)) return [];
  const element = node as { type: unknown; props: Record<string, unknown> };
  return [
    ...(element.type === type ? [element] : []),
    ...collectRenderedElements(element.props.children, type),
  ];
}

for (const page of [1, 2]) {
  const rendered = await listingRenderer({
    block: null,
    context: {
      publicPath: "/topics",
      searchParams: { q: "فينيسيا", page: String(page), category: "investment", series: "guide" },
    },
  });
  const paginations = collectRenderedElements(rendered, PaginationProbe);
  check(
    `Topics search page ${page} exposes the shared pagination with resolved page truth`,
    paginations.length === 1 && paginations[0]?.props.currentPage === page &&
      paginations[0]?.props.totalPages === 2,
  );
  const pagination = paginations[0]!.props;
  const destination = new URL(paginationModel.buildPublicPaginationHref(
    String(pagination.basePath),
    page === 1 ? 2 : 1,
    pagination.query as Parameters<typeof paginationModel.buildPublicPaginationHref>[2],
  ), "https://example.test");
  check(
    `Topics search page ${page} preserves query and taxonomy in the next navigation`,
    destination.pathname === "/topics" && destination.searchParams.get("q") === "فينيسيا" &&
      destination.searchParams.get("category") === "investment" &&
      destination.searchParams.get("series") === "guide" &&
      destination.searchParams.get("page") === (page === 1 ? "2" : null),
  );
}
check(
  "Topics search delegates each requested page and configured page size to the existing read adapter",
  listingReadInputs.length === 2 && listingReadInputs[0]?.page === 1 &&
    listingReadInputs[1]?.page === 2 && listingReadInputs.every(
      (input) => input.search === "فينيسيا" && input.itemsPerPage === 6,
    ),
);
const emptyListing = await listingRenderer({
  block: null,
  context: { publicPath: "/topics", searchParams: { q: "no-matches", page: "9999" } },
});
const emptyListingPagination = collectRenderedElements(emptyListing, PaginationProbe);
check(
  "Topics genuine Empty retains the shared pagination owner to reconcile its resolved first page",
  emptyListingPagination.length === 1 && emptyListingPagination[0]?.props.currentPage === 1 &&
    emptyListingPagination[0]?.props.totalPages === 1,
);

for (const hasReadError of [false, true]) {
  resetScenario();
  replaceQueryPlan([{
    label: hasReadError ? "Search module read error" : "Search module genuine Empty",
    table: "topics",
    result: hasReadError ? failure("Search source unavailable") : success([], { count: 0 }),
  }]);
  const renderedSearch = await searchRenderer({
    block: { template: { config: {} } },
    publicPath: "/search",
    searchParams: { q: "no-matches", page: "9999" },
  });
  const paginations = collectRenderedElements(renderedSearch, PaginationProbe);
  check(
    hasReadError
      ? "Search read errors do not mount a pagination owner with invented first-page truth"
      : "Search genuine Empty mounts the shared pagination owner with resolved first-page truth",
    hasReadError ? paginations.length === 0 :
      paginations.length === 1 && paginations[0]?.props.currentPage === 1 &&
        paginations[0]?.props.totalPages === 1,
  );
  assertPlanConsumed(hasReadError ? "Search module read error" : "Search module genuine Empty");
}

check(
  "failure diagnostics remain observable at the owner boundary",
  loggedFailures.length >= 8,
);

console.log(
  `verify:public-content-delivery passed (${passed} assertions; Data/Empty/Not Found/Query Failure/cache recovery/Rich Media/Markdown).`,
);
