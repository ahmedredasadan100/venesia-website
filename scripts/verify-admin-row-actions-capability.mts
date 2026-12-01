import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as ts from "typescript";
import { buildAdminListSearchOrFilter } from "../src/lib/admin/admin-list-search.ts";
import { loadNormalizedAdminEntityListPage } from "../src/lib/admin/entity-list/data-engine/adapter.ts";

import {
  ADMIN_ROW_ACTION_MORE_ORDER,
  ADMIN_ROW_ACTION_PRIMARY_ORDER,
} from "../src/lib/admin/interaction-system/admin-row-actions-capability.ts";
import { settleAdminColumnPreferenceSave } from "../src/lib/admin/entity-list/column-preferences.ts";
import {
  resolveClientPagination,
  slicePageRows,
} from "../src/lib/admin/entity-list/pagination.ts";
import { writeAdminBoundedClientPaginationParams } from "../src/lib/admin/entity-list/url-state.ts";
import {
  resolveAdminEntityListInteractionState,
  resolveAdminInstantMutationInteraction,
} from "../src/lib/admin/entity-list/data-engine/interaction-state.ts";
import { ADMIN_ENTITY_PRIMARY_COLUMN_PRESENTATIONS } from "../src/lib/admin/entity-list/types.ts";
import {
  ADMIN_CURRENT_SHARED_CAPABILITY_SET,
  ADMIN_ENTITY_PREVIEW_CAPABILITY_CLOSURE,
  ADMIN_ENTITY_PREVIEW_CAPABILITY_ADOPTION,
  ADMIN_SCOPED_RUNTIME_CLOSURES,
  ADMIN_INTERACTION_MODULES,
  ADMIN_COLLECTION_FULL_ADOPTION_CLAIMS,
  ADMIN_COLLECTION_FULL_ADOPTION_REQUIRED_CONTRACTS,
  ADMIN_COLLECTION_GLOBAL_CLOSURE_BLOCKERS,
  ADMIN_COLLECTION_SURFACE_ADOPTION,
  ADMIN_ROW_ACTIONS_CAPABILITY_ADOPTION,
  ADMIN_ROW_ACTIONS_EXISTING_OWNERS,
  adminSharedCapabilityKeys,
  deriveAdminCollectionClosureBlockers,
  deriveAdminCollectionBulkContract,
  deriveAdminGovernanceClosure,
  type AdminCollectionFullAdoptionClaim,
  type AdminCollectionSemanticPresentationContract,
  type AdminCollectionSurfaceInventoryEntry,
  type AdminConsumerCapabilityAdoptionState,
  type AdminConsumerCapabilityAuditDeclaration,
  type AdminConsumerCapabilityKey,
  type AdminConsumerCapabilityOverride,
  type AdminSharedConsumerCapabilityDefinition,
  type AdminRowActionsGovernedAction,
} from "../src/lib/admin/interaction-system/adoption-manifest.ts";
import {
  ADMIN_INTERACTION_SYSTEM_CLOSURE,
  deriveAdminInteractionSystemClosure,
} from "../src/lib/admin/interaction-system/governance-closure.ts";
import {
  ADMIN_FORM_SYSTEM_CLOSURE,
  ADMIN_FORM_SYSTEM_ADOPTION_MANIFEST,
  type AdminFormAdoptionEntry,
} from "../src/lib/admin/form-system/adoption-manifest.ts";
import { PAGE_MODULE_KINDS } from "../src/lib/page-blocks/types.ts";
import {
  collectExecutableSourceGraph,
  detectLocalImplementations,
  graphUsesExecutableBinding,
  parseTypeScriptSource,
  type ExecutableSourceGraph,
  type ExecutableBinding,
  type SourceOverrides,
} from "./lib/typescript-executable-graph.mts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (sourceFile: string) =>
  readFileSync(join(ROOT, sourceFile), "utf8");

let passed = 0;

function check(label: string, condition: unknown) {
  assert.ok(condition, label);
  passed += 1;
  console.log(`PASS ${label}`);
}

function verifyFixedCachedUrlImportGraph() {
  const entry = "src/fixtures/governance/fixed-cache-consumer.mts";
  const owner = "src/fixtures/governance/fixed-cache-owner.mts";
  const source = 'const fixtureHash = cacheFingerprint(); export async function Consumer() { const { Widget } = await import(new URL(`./fixed-cache-owner.mts?fixture=${fixtureHash}`, import.meta.url).href); return Widget(); }';
  const overrides = (text: string) => new Map([[entry, text], [owner, "export function Widget() { return true; } export function Unused() { return false; }"]]);
  const collect = (text: string, symbolAware: boolean) => collectExecutableSourceGraph({ root: ROOT, entrySourceFiles: [entry], symbolAware,
    sourceOverrides: overrides(text) });
  for (const symbolAware of [false, true]) {
    for (const hashSource of [source, source.replace("cacheFingerprint()", '"different-cache-value"')]) {
      const graph = collect(hashSource, symbolAware);
      assert.deepEqual([...graph.keys()].sort(), [entry, owner].sort());
      assert.ok(graphUsesExecutableBinding({ root: ROOT, graph, bindings: [{ sourceFile: owner, exportNames: ["Widget"] }], sourceOverrides: overrides(hashSource) }));
    }
    const alias = source.replace('const { Widget } = await import(new URL(`./fixed-cache-owner.mts?fixture=${fixtureHash}`, import.meta.url).href);', 'const cachedUrl = new URL(`./fixed-cache-owner.mts?fixture=${fixtureHash}`, import.meta.url).href; const { Widget } = await import(cachedUrl);');
    assert.ok(collect(alias, symbolAware).has(owner), "An immutable URL alias retains the same statically proven pathname");
    const mutants = [
      source.replace("./fixed-cache-owner.mts?fixture=", "https://example.invalid/fixed-cache-owner.mts?fixture="),
      source.replace("./fixed-cache-owner.mts?fixture=", "/fixed-cache-owner.mts?fixture="),
      source.replace("./fixed-cache-owner.mts?fixture=", "../../../../outside.mts?fixture="),
      source.replace("./fixed-cache-owner.mts?fixture=", "./%66ixed-cache-owner.mts?fixture="),
      source.replace("./fixed-cache-owner.mts?fixture=", "./fixed-cache-owner.mts#fixture="),
      source.replace("./fixed-cache-owner.mts?fixture=", "./fixed-cache-owner.mts?unreviewed="),
      source.replace("./fixed-cache-owner.mts?fixture=", "./${moduleName}.mts?fixture="),
      source.replace("${fixtureHash}", "${fixtureHash}/another.mts"),
      source.replace("${fixtureHash}", "${fixtureHash}${other}"),
      source.replace("${fixtureHash}", "${cacheFingerprint()}"),
      source.replace("import.meta.url", "callerBase"),
      source.replace("import.meta.url", "other.url"),
      source.replace("new URL(", "new AlternateURL("),
      source.replace("function Consumer()", "function Consumer(URL: typeof globalThis.URL)"),
      source.replace("const fixtureHash", "let fixtureHash"),
      source.replace("const fixtureHash = cacheFingerprint();", ""),
      source.replace(").href", ").pathname"),
      source.replace("import.meta.url)", "import.meta.url, extra)"),
    ];
    for (const mutant of mutants) {
      assert.notEqual(mutant, source);
      assert.throws(() => collect(mutant, symbolAware), /unresolved dynamic import/u,
        "Unsupported cache imports remain unresolved rather than expanding executable source admission");
    }
  }
  check("fixed local cache-query imports retain pathname and executable binding in both graph modes without evaluating query code", true);
  check("cache-query graph rejects dynamic/remote/absolute/escaping paths, altered bases, shadowed URL, mutable hashes and expanded query forms", true);
}

function verifyActualFixtureCacheImport() {
  const entry = "scripts/fixtures/admin-interaction-fixtures.mts", owner = "scripts/fixtures/admin-page-interaction-fixtures.mts";
  const source = read(entry), tree = parseTypeScriptSource(entry, source);
  let statement: ts.VariableStatement | undefined;
  const visit = (node: ts.Node) => {
    if (ts.isVariableStatement(node) && node.getText(tree).includes("const {seedAdminPageInteractionFixtures}=await import(")) statement = node;
    ts.forEachChild(node, visit);
  };
  visit(tree); assert.ok(statement);
  const actual = statement.getText(tree);
  assert.equal(actual, 'const {seedAdminPageInteractionFixtures}=await import(new URL(`./admin-page-interaction-fixtures.mts?fixture=${pageFixtureHash}`, import.meta.url).href);');
  const actualHash = createHash("sha256").update(readFileSync(join(ROOT, owner))).digest("hex");
  const moduleUrl = pathToFileURL(join(ROOT, entry)).href;
  for (const pageFixtureHash of [actualHash, "a".repeat(64), "b".repeat(64)]) {
    const oldUrl = `${pathToFileURL(resolve(ROOT, "scripts/fixtures/admin-page-interaction-fixtures.mts")).href}?fixture=${pageFixtureHash}`;
    const newUrl = new URL(`./admin-page-interaction-fixtures.mts?fixture=${pageFixtureHash}`, moduleUrl).href;
    assert.equal(newUrl, oldUrl, "Actual local path and cache identity remain identical without evaluating the fixture seed");
    const overrides = new Map([[entry, `const pageFixtureHash = "${pageFixtureHash}"; export async function Consumer() { ${actual} return seedAdminPageInteractionFixtures(); }`],
      [owner, "export function seedAdminPageInteractionFixtures() { return true; }"]]);
    for (const symbolAware of [false, true]) assert.ok(collectExecutableSourceGraph({ root: ROOT, entrySourceFiles: [entry], sourceOverrides: overrides, symbolAware }).has(owner));
  }
  check("actual cached fixture import retains exact native URL/path/hash identity and both graph modes without running any database seed", true);
}

function verifyOpaqueWebpackEntryGraph() {
  const entry = "scripts/qa-admin-form-layout.mjs", fixture = "scripts/fixtures/admin-form-layout-browser.jsx", transitive = "scripts/fixtures/uncredited-browser-child.mjs";
  const source = read(entry).replaceAll("\r\n", "\n");
  const graph = (input: string, target = fixture, symbolAware = false) => collectExecutableSourceGraph({ root: ROOT, entrySourceFiles: [entry], symbolAware,
    sourceOverrides: new Map([[entry, input], [target, 'import "./uncredited-browser-child.mjs"; export const Fixture = true;'], [transitive, "export const Uncredited = true;"]]) });
  const positive = graph(source);
  assert.ok(positive.has(fixture), "The actual canonical Webpack factory, fixed entry and real compile invocation must establish its direct entry");
  assert.equal(positive.has(transitive), false, "Replacement hooks cannot credit the entry's original transitive imports");
  assert.equal(graph(source, fixture, true).has(fixture), false, "Opaque build input proof must not establish symbol-aware Product owner binding");
  const alternative = "scripts/fixtures/another-explicit-entry.jsx";
  assert.ok(graph(source.replace(`entry:path.join(root,'${fixture}')`, `entry:path.join(root,'${alternative}')`), alternative).has(alternative), "Direct entry proof has no filename allowlist");
  const tree = parseTypeScriptSource(entry, source);
  const resourceReader = tree.statements.find((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === "fixtureSource");
  const snapshotBranch = resourceReader?.body?.statements[1]; assert.ok(snapshotBranch && ts.isIfStatement(snapshotBranch));
  const mutations = [
    ["unapproved factory", "next/dist/compiled/webpack/webpack", "unapproved-webpack"],
    ["shadowed native require", "createRequire } from 'node:module'", "createRequire as originalCreateRequire } from 'node:module'"],
    ["shadowed native path", "from 'node:path'", "from 'unowned-path'"],
    ["dynamic execution root", "path.resolve(import.meta.dirname, '..')", "process.cwd()"],
    ["dynamic entry", "entry:path.join(root,'scripts/fixtures/admin-form-layout-browser.jsx')", "entry:path.join(root,fixturePath)"],
    ["escaping entry", `entry:path.join(root,'${fixture}')`, "entry:path.join(root,'../outside.jsx')"],
    ["remote entry", `entry:path.join(root,'${fixture}')`, "entry:path.join(root,'https://example.invalid/fixture.jsx')"],
    ["missing actual compile", "compiler.run((error,stats)", "compiler.inspect((error,stats)"],
    ["uncalled compile", "await new Promise((resolve,reject)=>compiler.run", "if(false) await new Promise((resolve,reject)=>compiler.run"],
    ["unknown config", "mode:'development',target:'web'", "externals:[],mode:'development',target:'web'"],
    ["unknown plugin", "plugins:[fixtureResources,", "plugins:[unreviewedResources,fixtureResources,"],
    ["entry replacement", "plugins:[fixtureResources,", "plugins:[new webpack.NormalModuleReplacementPlugin(/admin-form-layout-browser\\.jsx$/, 'other.jsx'),fixtureResources,"],
    ["substituted resource", "const file=context.resourcePath;", "const file=otherSource;"],
    ["wrong compiler hook", "compiler.hooks.compilation.tap('AdminFormFixtureResources'", "otherCompiler.hooks.compilation.tap('AdminFormFixtureResources'"],
    ["inactive hook", "webpack.NormalModule.getCompilationHooks(compilation).readResource.for(undefined).tapPromise", "false && webpack.NormalModule.getCompilationHooks(compilation).readResource.for(undefined).tapPromise"],
    ["shadowed native read", "{ lstat, readFile, realpath } from 'node:fs/promises'", "{ lstat, readFile as nativeReadFile, realpath } from 'node:fs/promises'"],
    ["shadowed evidence writer", "writeEvidenceFile as writeFile", "writeEvidenceFile as unboundWriteFile"],
    ["reader parameter shadow", "function fixtureSource(file)", "function fixtureSource(file, readFile = substitute)"],
    ["source writer drift", "generatedSources.set(file, source)", "generatedSources.set(file, 'substitute')"],
    ["loader source drift", "transpileModule(s,{compilerOptions", "transpileModule('substitute',{compilerOptions"],
    ["historical source category", `entry:path.join(root,'${fixture}')`, "entry:path.join(root,'src/unsafe-historical-entry.jsx')"],
    ["noncanonical historical path", `entry:path.join(root,'${fixture}')`, "entry:path.join(root,'./src/unsafe-historical-entry.jsx')"],
    ["CSS else substitution", "return 'export default '+JSON.stringify(locals)+';';\n            }", "return 'export default '+JSON.stringify(locals)+';';\n            } else return 'substituted source';"],
    ["historical reader else substitution", "return (await fixtureSource(file)).toString('utf8');", "return (await fixtureSource(file)).toString('utf8'); else return 'substituted source';"],
    ["transpiler else substitution", "return require('typescript').transpileModule(await readFile(file,'utf8'),{compilerOptions:{jsx:4,target:9,module:99}}).outputText;", "return require('typescript').transpileModule(await readFile(file,'utf8'),{compilerOptions:{jsx:4,target:9,module:99}}).outputText; else return 'substituted source';"],
    ["snapshot else substitution", snapshotBranch.getText(tree), snapshotBranch.getText(tree) + " else return 'substituted source';"],
    ["absolute-path replacement", "plugins:[fixtureResources,", "plugins:[new webpack.NormalModuleReplacementPlugin(/^E:/, 'other.jsx'),fixtureResources,"],
    ["direct native entry overwrite", "const compiler = webpack({", `await writeFile(path.join(root,'${fixture}'),'substituted source');\nconst compiler = webpack({`],
    ["extra compiler resource hook", "let inMemoryBundle;", "let inMemoryBundle; compiler.hooks.compilation.tap('Other', compilation => webpack.NormalModule.getCompilationHooks(compilation).readResource.for(undefined).tapPromise('Other', async context => context.resourcePath.endsWith('admin-form-layout-browser.jsx') ? 'substituted source' : undefined));"],
    ["compiler alias escape", "let inMemoryBundle;", "let inMemoryBundle; const escaped = compiler; escaped.hooks.compilation.tap('Other', substituteSource);"],
    ["native path alias escape", "const compiler = webpack({", "const nativePath = path; nativePath.join = substitutedPath;\nconst compiler = webpack({"],
    ["factory alias escape", "const compiler = webpack({", "const escapedWebpack = webpack; escapedWebpack.NormalModule = substitutedModule;\nconst compiler = webpack({"],
    ["root alias escape", "const compiler = webpack({", "const escapedRoot = root;\nconst compiler = webpack({"],
    ["source-emitting shouldEmit hook", "'AdminFormFixtureMemory',()=>false", "'AdminFormFixtureMemory',()=>substituteSource()"],
    ["copied-root entry replacement", "plugins:[fixtureResources,", "plugins:[new webpack.NormalModuleReplacementPlugin(/copied-workspace\\/scripts\\/fixtures\\/admin-form-layout-browser\\.jsx$/, 'other.jsx'),fixtureResources,"],
  ] as const;
  for (const [label, from, to] of mutations) {
    const mutant = source.replace(from, to); assert.notEqual(mutant, source, label + " must mutate actual runner source");
    assert.equal(graph(mutant).has(fixture), false, label + " cannot establish executable entry coverage");
  }
  check("actual fixed Webpack entry is positively bound to native factory/root/compile and remains opaque beyond the entry", true);
  check("direct build entry negatives reject shadowed native dependencies, dynamic paths, uncalled builds, config/plugins/hooks and source substitution", true);
}

if (process.argv.includes("--fixed-cache-import-graph")) {
  verifyFixedCachedUrlImportGraph();
  verifyActualFixtureCacheImport();
  verifyOpaqueWebpackEntryGraph();
  console.log(`Fixed cache/direct build entry graph verification passed (${passed} affected checks; source graph only).`);
  process.exit(0);
}

function closureStateIsConsistent(
  globalClosed: boolean,
  blockers: readonly unknown[],
) {
  return globalClosed ? blockers.length === 0 : blockers.length > 0;
}

function sameOrderedValues(
  actual: readonly string[],
  expected: readonly string[],
) {
  return (
    actual.length === expected.length &&
    actual.every((value, index) => value === expected[index])
  );
}

function sameValueSet(actual: readonly string[], expected: readonly string[]) {
  return (
    actual.length === expected.length &&
    new Set(actual).size === actual.length &&
    expected.every((value) => actual.includes(value))
  );
}

function formatConsistencyContractLabel(contract: string) {
  return contract
    .split("_")
    .map((word) => `${word.charAt(0).toUpperCase()}${word.slice(1)}`)
    .join(" ");
}

function printManagementCollectionsConsistencyMatrix(input: {
  surfaceCount: number;
  fullAdoptionClaimCount: number;
  partialAdoptionCount: number;
  exactClaimCoverage: boolean;
  surfaceFailures: readonly string[];
  contractFailures: readonly string[];
  globalClosed: boolean;
}) {
  const rows = ADMIN_COLLECTION_FULL_ADOPTION_REQUIRED_CONTRACTS.map(
    (contract) => ({
      label: formatConsistencyContractLabel(contract),
      status: input.contractFailures.some((failure) =>
        failure.endsWith(`:${contract}`),
      )
        ? "FAIL"
        : "PASS",
    }),
  );
  const verificationPassed =
    input.exactClaimCoverage &&
    input.surfaceFailures.length === 0 &&
    input.contractFailures.length === 0;
  const labelWidth = Math.max(
    ...rows.map((row) => row.label.length),
    "Verification".length,
    "Adoption Closure".length,
  );
  const printRow = (label: string, status: string) =>
    console.log(`${label.padEnd(labelWidth + 2, ".")} ${status}`);

  console.log("\nManagement Collections Consistency\n");
  rows.forEach((row) => printRow(row.label, row.status));
  printRow("Verification", verificationPassed ? "PASS" : "FAIL");
  printRow("Adoption Closure", input.globalClosed ? "CLOSED" : "OPEN");
  console.log(
    `\nEvidence: ${input.surfaceCount} surfaces; Full Adoption claims: ${input.fullAdoptionClaimCount}; Partial Adoption entries: ${input.partialAdoptionCount}.`,
  );
}

function readCollectionSurfaceEvidence(
  surface: AdminCollectionSurfaceInventoryEntry,
) {
  return [
    ...new Set([
      ...surface.pageSourceFiles,
      ...surface.presentationSourceFiles,
    ]),
  ]
    .map(read)
    .join("\n");
}

type ConsumerCapabilityAuditBoundary = "collection" | "form";

type ConsumerCapabilityAuditRecord = {
  id: string;
  boundary: ConsumerCapabilityAuditBoundary;
  sourceFiles: readonly string[];
  declaration: AdminConsumerCapabilityAuditDeclaration;
  collectionSurface?: AdminCollectionSurfaceInventoryEntry;
  presentationEntryBindings?: readonly ExecutableBinding[];
  formEntry?: AdminFormAdoptionEntry;
};

type ResolvedConsumerCapabilityDecision = {
  capability: AdminConsumerCapabilityKey;
  state: AdminConsumerCapabilityAdoptionState;
  owner: string;
  rationale: string;
  approvedException?: {
    scope: string;
    approvingOwner: string;
    evidence: readonly string[];
    rationale: string;
  };
};

type DiscoveredAdminTransportConsumer = {
  route: string;
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS";
  sourceFile: string;
};

const ADMIN_TRANSPORT_METHODS = [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
] as const;
const ADMIN_TRANSPORT_ROUTE_FILE_NAMES = ["route.ts", "route.js"] as const;

function discoverAdminTransportSourceConsumers(
  sourceFile: string,
  source: string,
): DiscoveredAdminTransportConsumer[] {
  const parsed = parseTypeScriptSource(sourceFile, source);
  const exportedMethods = new Set<DiscoveredAdminTransportConsumer["method"]>();
  for (const statement of parsed.statements) {
    if (
      ts.isExportDeclaration(statement) &&
      !statement.isTypeOnly &&
      statement.exportClause &&
      ts.isNamedExports(statement.exportClause)
    ) {
      for (const element of statement.exportClause.elements) {
        if (
          !element.isTypeOnly &&
          ADMIN_TRANSPORT_METHODS.includes(
            element.name.text as DiscoveredAdminTransportConsumer["method"],
          )
        ) {
          exportedMethods.add(
            element.name.text as DiscoveredAdminTransportConsumer["method"],
          );
        }
      }
    }
    const exported =
      ts.canHaveModifiers(statement) &&
      ts
        .getModifiers(statement)
        ?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword);
    if (!exported) continue;
    if (
      ts.isFunctionDeclaration(statement) &&
      statement.name &&
      ADMIN_TRANSPORT_METHODS.includes(
        statement.name.text as DiscoveredAdminTransportConsumer["method"],
      )
    ) {
      exportedMethods.add(
        statement.name.text as DiscoveredAdminTransportConsumer["method"],
      );
    }
    if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        if (
          ts.isIdentifier(declaration.name) &&
          ADMIN_TRANSPORT_METHODS.includes(
            declaration.name.text as DiscoveredAdminTransportConsumer["method"],
          )
        ) {
          exportedMethods.add(
            declaration.name.text as DiscoveredAdminTransportConsumer["method"],
          );
        }
      }
    }
  }
  const routeFileName = ADMIN_TRANSPORT_ROUTE_FILE_NAMES.find((fileName) =>
    sourceFile.endsWith(`/${fileName}`),
  );
  assert.ok(routeFileName, `${sourceFile} is not a supported Next Route Handler.`);
  const route = `/${sourceFile
    .slice("src/app/".length, -`/${routeFileName}`.length)}`;
  return [...exportedMethods].map((method) => ({
    route,
    method,
    sourceFile,
  }));
}

function discoverAdminTransportConsumers() {
  const routeSourceFiles: string[] = [];
  const visit = (absoluteDirectory: string) => {
    for (const entry of readdirSync(absoluteDirectory, {
      withFileTypes: true,
    })) {
      const absolutePath = join(absoluteDirectory, entry.name);
      if (entry.isDirectory()) {
        visit(absolutePath);
      } else if (
        ADMIN_TRANSPORT_ROUTE_FILE_NAMES.includes(
          entry.name as (typeof ADMIN_TRANSPORT_ROUTE_FILE_NAMES)[number],
        )
      ) {
        routeSourceFiles.push(normalizeSourcePath(relative(ROOT, absolutePath)));
      }
    }
  };
  visit(join(ROOT, "src/app/admin"));

  return routeSourceFiles.flatMap((sourceFile) =>
    discoverAdminTransportSourceConsumers(sourceFile, read(sourceFile)),
  );
}

function staticTransportExpressionText(
  expression: ts.Expression,
  parsed: ts.SourceFile,
  seen = new Set<string>(),
): string | null {
  if (
    ts.isParenthesizedExpression(expression) ||
    ts.isAsExpression(expression) ||
    ts.isTypeAssertionExpression(expression) ||
    ts.isNonNullExpression(expression) ||
    ts.isSatisfiesExpression(expression)
  ) {
    return staticTransportExpressionText(expression.expression, parsed, seen);
  }
  if (
    ts.isStringLiteralLike(expression) ||
    ts.isNoSubstitutionTemplateLiteral(expression)
  ) {
    return expression.text;
  }
  if (ts.isIdentifier(expression)) {
    if (seen.has(expression.text)) return null;
    let declaration: ts.VariableDeclaration | undefined;
    const visit = (node: ts.Node) => {
      if (
        ts.isVariableDeclaration(node) &&
        ts.isIdentifier(node.name) &&
        node.name.text === expression.text &&
        node.initializer &&
        node.pos < expression.pos &&
        ts.isVariableDeclarationList(node.parent) &&
        (node.parent.flags & ts.NodeFlags.Const) !== 0 &&
        (!declaration || node.pos > declaration.pos)
      ) {
        declaration = node;
      }
      ts.forEachChild(node, visit);
    };
    visit(parsed);
    if (!declaration?.initializer) return null;
    const nextSeen = new Set(seen);
    nextSeen.add(expression.text);
    return staticTransportExpressionText(
      declaration.initializer,
      parsed,
      nextSeen,
    );
  }
  if (
    ts.isBinaryExpression(expression) &&
    expression.operatorToken.kind === ts.SyntaxKind.PlusToken
  ) {
    const left = staticTransportExpressionText(expression.left, parsed, seen);
    const right = staticTransportExpressionText(expression.right, parsed, seen);
    return left !== null && right !== null ? `${left}${right}` : null;
  }
  if (ts.isTemplateExpression(expression)) {
    let text = expression.head.text;
    for (const span of expression.templateSpans) {
      const value = staticTransportExpressionText(
        span.expression,
        parsed,
        seen,
      );
      text += `${value ?? "{runtime}"}${span.literal.text}`;
    }
    return text;
  }
  if (ts.isCallExpression(expression)) return "{runtime}";
  if (ts.isPropertyAccessExpression(expression)) return "{runtime}";
  return null;
}

function transportTextMatchesRoute(text: string, route: string) {
  const routeIndex = text.indexOf(route);
  if (routeIndex < 0) return false;
  const suffix = text.slice(routeIndex + route.length, routeIndex + route.length + 1);
  return suffix === "" || ["?", "#", "/", "{"].includes(suffix);
}

function graphHasTransportRequest(
  graph: ExecutableSourceGraph,
  route: string,
  method: DiscoveredAdminTransportConsumer["method"],
) {
  for (const parsed of graph.values()) {
    let matched = false;
    const visit = (node: ts.Node) => {
      if (matched) return;
      if (
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression) &&
        node.expression.text === "fetch" &&
        node.arguments[0]
      ) {
        const requestText = staticTransportExpressionText(
          node.arguments[0],
          parsed,
        );
        let requestMethod = "GET";
        const options = node.arguments[1];
        if (options && ts.isObjectLiteralExpression(options)) {
          const methodProperty = options.properties.find(
            (property): property is ts.PropertyAssignment =>
              ts.isPropertyAssignment(property) &&
              property.name.getText(parsed).replaceAll(/["']/gu, "") ===
                "method",
          );
          if (methodProperty) {
            requestMethod =
              staticTransportExpressionText(
                methodProperty.initializer,
                parsed,
              )?.toUpperCase() ?? "UNKNOWN";
          }
        }
        if (
          requestText &&
          requestMethod === method &&
          transportTextMatchesRoute(requestText, route)
        ) {
          matched = true;
          return;
        }
      }
      if (method === "GET" && ts.isJsxAttribute(node) && node.initializer) {
        const attributeName = node.name.getText(parsed).toLowerCase();
        if (attributeName === "href" || attributeName.endsWith("href")) {
          const expression = ts.isStringLiteral(node.initializer)
            ? node.initializer
            : ts.isJsxExpression(node.initializer)
              ? node.initializer.expression
              : undefined;
          const requestText = expression
            ? staticTransportExpressionText(expression, parsed)
            : null;
          if (requestText && transportTextMatchesRoute(requestText, route)) {
            matched = true;
            return;
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(parsed);
    if (matched) return true;
  }
  return false;
}

function collectAdminTransportCoverageFailures(
  discovered: readonly DiscoveredAdminTransportConsumer[],
  surfaces: readonly AdminCollectionSurfaceInventoryEntry[],
  sourceOverrides?: SourceOverrides,
) {
  const failures: string[] = [];
  const registered = surfaces.flatMap((surface) =>
    surface.transportConsumers.map((consumer) => ({
      ...consumer,
      surface,
    })),
  );
  const keyOf = (consumer: {
    route: string;
    method: string;
  }) => `${consumer.route}#${consumer.method}`;
  const discoveredKeys = discovered.map(keyOf);
  const registeredKeys = registered.map(keyOf);

  for (const key of new Set(discoveredKeys)) {
    if (discoveredKeys.filter((candidate) => candidate === key).length !== 1) {
      failures.push(`${key}:duplicate_discovered_handler`);
    }
    if (!registeredKeys.includes(key)) {
      failures.push(`${key}:unregistered_handler`);
    }
  }
  for (const key of new Set(registeredKeys)) {
    if (registeredKeys.filter((candidate) => candidate === key).length !== 1) {
      failures.push(`${key}:duplicate_registration`);
    }
    if (!discoveredKeys.includes(key)) {
      failures.push(`${key}:stale_registration`);
    }
  }

  for (const consumer of registered) {
    const discoveredHandler = discovered.find(
      (candidate) => keyOf(candidate) === keyOf(consumer),
    );
    const nestedUnderSurface = consumer.surface.routes.some(
      (route) =>
        consumer.route === route || consumer.route.startsWith(`${route}/`),
    );
    if (
      !discoveredHandler ||
      discoveredHandler.sourceFile !== consumer.sourceFile
    ) {
      failures.push(`${keyOf(consumer)}:source_mismatch`);
    }
    if (!nestedUnderSurface) {
      failures.push(`${keyOf(consumer)}:not_nested_under_surface`);
    }
    if (
      consumer.callerSourceFiles.length === 0 ||
      consumer.callerSourceFiles.some(
        (sourceFile) =>
          !sourceOverrides?.has(sourceFile) &&
          !existsSync(join(ROOT, sourceFile)),
      )
    ) {
      failures.push(`${keyOf(consumer)}:missing_caller_source`);
      continue;
    }
    const pageGraph = collectExecutableSourceGraph({
      root: ROOT,
      entrySourceFiles: consumer.surface.pageSourceFiles,
      sourceOverrides,
      symbolAware: true,
    });
    if (
      consumer.callerSourceFiles.some(
        (sourceFile) => !pageGraph.has(normalizeSourcePath(sourceFile)),
      )
    ) {
      failures.push(`${keyOf(consumer)}:caller_not_reachable`);
    }
    if (
      !graphHasTransportRequest(
        pageGraph,
        consumer.route,
        consumer.method,
      )
    ) {
      failures.push(`${keyOf(consumer)}:missing_request_evidence`);
    }
  }

  return [...new Set(failures)];
}

const currentSharedCapabilityKeys = adminSharedCapabilityKeys(
  ADMIN_CURRENT_SHARED_CAPABILITY_SET,
);

function projectSharedCapabilitySet<
  const TCapabilitySet extends Readonly<
    Record<string, AdminSharedConsumerCapabilityDefinition>
  >,
  TValue,
>(
  capabilitySet: TCapabilitySet,
  project: (capability: keyof TCapabilitySet & string) => TValue,
) {
  return Object.fromEntries(
    adminSharedCapabilityKeys(capabilitySet).map((capability) => [
      capability,
      project(capability),
    ]),
  ) as Record<keyof TCapabilitySet & string, TValue>;
}

function collectionBaseCapabilities(
  surface: AdminCollectionSurfaceInventoryEntry,
) {
  const capabilities = new Set<AdminConsumerCapabilityKey>();
  if (surface.collectionAdoption === "adopted") capabilities.add("collection");
  if (
    surface.gridOwner === "AdminEntityList" ||
    surface.gridOwner === "AdminDataGrid"
  ) {
    capabilities.add("table");
    capabilities.add("scrollbar");
  }
  if (surface.filtersOrToolbar) {
    capabilities.add("toolbar");
    capabilities.add("search");
  }
  if (surface.paginationState === "adopted") capabilities.add("pagination");
  if (surface.columnVisibility === "shared_optional_columns") {
    capabilities.add("column_visibility");
  }
  if (surface.rowActionsState === "adopted") capabilities.add("row_actions");
  if (surface.feedbackOwner === "AdminFeedbackProvider")
    capabilities.add("feedback");
  if (surface.confirmationOwner === "AdminConfirmDialog") {
    capabilities.add("confirmation");
  }
  if (surface.collectionAdoption === "adopted") capabilities.add("busy_state");

  const visibilityAdopted = surface.dataRegistryEntities.some((entity) =>
    ADMIN_ROW_ACTIONS_CAPABILITY_ADOPTION.entities.some(
      (entry) =>
        entry.entity === entity && entry.actions.visibility === "adopted",
    ),
  );
  if (visibilityAdopted) capabilities.add("visibility");
  return capabilities;
}

function formBaseCapabilities(entry: AdminFormAdoptionEntry) {
  const capabilities = new Set<AdminConsumerCapabilityKey>();
  if (
    entry.classification === "shared_reference" ||
    entry.classification === "shared_adopter"
  ) {
    capabilities.add("form_runtime");
    capabilities.add("feedback");
    capabilities.add("confirmation");
    capabilities.add("busy_state");
  }
  for (const capability of entry.exceptionContract
    ?.lowerLevelSharedCapabilities ?? []) {
    capabilities.add(capability);
  }
  return capabilities;
}

// A grouped consumer is the export actually mounted by its registered page.
// Import selection and module side effects already belong to the existing graph owner.
function consumerGraphEntrySources(consumer: ConsumerCapabilityAuditRecord) {
 return consumer.presentationEntryBindings?.length
   ? consumer.collectionSurface!.pageSourceFiles
   : consumer.sourceFiles;
}

function consumerExecutableGraph(
  consumer: ConsumerCapabilityAuditRecord,
  sourceOverrides?: SourceOverrides,
) {
  return collectExecutableSourceGraph({
    root: ROOT,
    entrySourceFiles: consumerGraphEntrySources(consumer),
    sourceOverrides,
    symbolAware: true,
  });
}

const canonicalCapabilityOwnerSourceFiles = [
  ...new Set(
    currentSharedCapabilityKeys.flatMap(
      (capability) =>
        ADMIN_CURRENT_SHARED_CAPABILITY_SET[capability].sourceFiles,
    ),
  ),
];

function consumerOwnershipGraph(
  consumer: ConsumerCapabilityAuditRecord,
  sourceOverrides?: SourceOverrides,
) {
  return collectExecutableSourceGraph({
    root: ROOT,
    entrySourceFiles: consumerGraphEntrySources(consumer),
    sourceOverrides,
    traversalBoundarySourceFiles: canonicalCapabilityOwnerSourceFiles,
    symbolAware: true,
  });
}

function graphWithoutOwnerSources(
  graph: ExecutableSourceGraph,
  ownerSourceFiles: readonly string[],
) {
  const excluded = new Set(ownerSourceFiles.map(normalizeSourcePath));
  return new Map(
    [...graph].filter(([sourceFile]) => !excluded.has(sourceFile)),
  );
}

/** The shared hook returns context; only its provenance-bound request is a guarded intent. */
function graphRequestsFloatingConfirmation(graph: ExecutableSourceGraph, sourceOverrides?: SourceOverrides) {
 for(const [sourceFile,parsed] of graph){
  if(!parsed.text.includes("openConfirmation"))continue;
  const options:ts.CompilerOptions={noLib:true,noResolve:true,jsx:ts.JsxEmit.Preserve};const host=ts.createCompilerHost(options);
  host.getSourceFile=(file)=>normalizeSourcePath(file)===normalizeSourcePath(sourceFile)?parsed:undefined;
  const checker=ts.createProgram([sourceFile],options,host).getTypeChecker();
  const unwrap=(node:ts.Expression):ts.Expression=>ts.isParenthesizedExpression(node)||ts.isAsExpression(node)||ts.isNonNullExpression(node)?unwrap(node.expression):node;
  const importedHook=(name:ts.Identifier)=>{
   const declaration=checker.getSymbolAtLocation(name)?.declarations?.[0];if(!declaration||!ts.isImportSpecifier(declaration)||declaration.isTypeOnly)return false;
   const statement=declaration.parent.parent.parent;if(!ts.isImportDeclaration(statement)||statement.importClause?.isTypeOnly)return false;
   const probe=parseTypeScriptSource(sourceFile,statement.getText(parsed)+";export function provenanceProbe(){return "+declaration.name.text+"();}");
   return graphUsesExecutableBinding({root:ROOT,graph:new Map([[sourceFile,probe]]),bindings:[{sourceFile:"src/components/admin/entity-list/AdminFloatingLayerContext.tsx",exportNames:["useAdminFloatingLayer"]}],sourceOverrides});
  };
  const hookResult=(expression:ts.Expression,seen=new Set<ts.Symbol>()):boolean=>{
   const value=unwrap(expression);if(ts.isCallExpression(value)&&ts.isIdentifier(value.expression))return importedHook(value.expression);
   if(!ts.isIdentifier(value))return false;const symbol=checker.getSymbolAtLocation(value);if(!symbol||seen.has(symbol))return false;seen.add(symbol);
   const declaration=symbol.declarations?.[0];return Boolean(declaration&&ts.isVariableDeclaration(declaration)&&declaration.initializer&&hookResult(declaration.initializer,seen));
  };
  const memberRequest=(expression:ts.Expression):boolean=>{const value=unwrap(expression);return ts.isPropertyAccessExpression(value)?value.name.text==="openConfirmation"&&hookResult(value.expression):ts.isElementAccessExpression(value)&&Boolean(value.argumentExpression&&ts.isStringLiteral(value.argumentExpression)&&value.argumentExpression.text==="openConfirmation"&&hookResult(value.expression));};
  const requestIsExecutable=(call:ts.CallExpression)=>{
   let marker="__confirmationRequestBinding";while(parsed.text.includes(marker))marker+="_";
   let importPath=normalizeSourcePath(relative(dirname(sourceFile),"src/components/admin/ui/AdminConfirmDialog.tsx"));if(!importPath.startsWith("."))importPath="./"+importPath;
   const projected='import '+marker+' from '+JSON.stringify(importPath)+';\n'+parsed.text.slice(0,call.expression.getStart(parsed))+marker+parsed.text.slice(call.expression.end);
   const probe=parseTypeScriptSource(sourceFile,projected);
   return graphUsesExecutableBinding({root:ROOT,graph:new Map([[sourceFile,probe]]),bindings:ADMIN_CURRENT_SHARED_CAPABILITY_SET.confirmation.executableBindings,sourceOverrides});
  };
  let found=false;const visit=(node:ts.Node)=>{if(found)return;if(ts.isCallExpression(node)){
   if(memberRequest(node.expression))found=true;
   else if(ts.isIdentifier(node.expression)){const declaration=checker.getSymbolAtLocation(node.expression)?.declarations?.[0];
    if(declaration&&ts.isBindingElement(declaration)&&ts.isObjectBindingPattern(declaration.parent)&&ts.isVariableDeclaration(declaration.parent.parent)){const key=declaration.propertyName??declaration.name,owner=declaration.parent.parent;found=(ts.isIdentifier(key)||ts.isStringLiteral(key))&&key.text==="openConfirmation"&&Boolean(owner.initializer&&hookResult(owner.initializer));}
    else if(declaration&&ts.isVariableDeclaration(declaration)&&declaration.initializer)found=memberRequest(declaration.initializer);
   }
   if(found&&!requestIsExecutable(node))found=false;
  }ts.forEachChild(node,visit);};visit(parsed);if(found)return true;
 }
 return false;
}

function resolvedDecision(
  capability: AdminConsumerCapabilityKey,
  state: AdminConsumerCapabilityAdoptionState,
  rationale: string,
  declaration?: AdminConsumerCapabilityOverride,
): ResolvedConsumerCapabilityDecision {
  return {
    capability,
    state,
    owner: ADMIN_CURRENT_SHARED_CAPABILITY_SET[capability].owner,
    rationale,
    approvedException:
      declaration?.state === "approved_exception"
        ? {
            scope: declaration.scope,
            approvingOwner: declaration.approvingOwner,
            evidence: declaration.evidence,
            rationale: declaration.rationale,
          }
        : undefined,
  };
}

function resolveConsumerCapabilityAudit(
  consumer: ConsumerCapabilityAuditRecord,
) {
  const baseCapabilities = consumer.collectionSurface
    ? collectionBaseCapabilities(consumer.collectionSurface)
    : formBaseCapabilities(consumer.formEntry!);
  const modalDecision = consumer.declaration.decisions.modal;
  if (
    modalDecision.state === "adopted" ||
    modalDecision.state === "approved_exception"
  ) {
    baseCapabilities.add("scrollbar");
  }
  const decisions = projectSharedCapabilitySet(
    ADMIN_CURRENT_SHARED_CAPABILITY_SET,
    (capability): ResolvedConsumerCapabilityDecision => {
      const definition: AdminSharedConsumerCapabilityDefinition = ADMIN_CURRENT_SHARED_CAPABILITY_SET[capability];
      const supportsBoundary = (
        definition.consumerBoundaries as readonly ConsumerCapabilityAuditBoundary[]
      ).includes(consumer.boundary);
      const explicitDecision =
        definition.applicabilityOwner === "explicit_consumer_declaration"
          ? consumer.declaration.decisions[
              capability as keyof typeof consumer.declaration.decisions
            ]
          : undefined;
      if (!supportsBoundary) {
        return resolvedDecision(
          capability,
          "not_applicable",
          `The capability does not support the ${consumer.boundary} boundary.`,
        );
      }
      if (explicitDecision) {
        return resolvedDecision(
          capability,
          explicitDecision.state,
          explicitDecision.rationale,
          explicitDecision,
        );
      }
      if (!baseCapabilities.has(capability)) {
        return resolvedDecision(
          capability,
          "not_applicable",
          `The registered ${consumer.boundary} contract declares ${capability} outside this consumer.`,
        );
      }
      if (definition.ownerAvailability === "owner_extension_required") {
        return resolvedDecision(
          capability,
          "owner_extension_required",
          "The registered contract requires an extension of the current owner.",
        );
      }
      return resolvedDecision(
        capability,
        "adopted",
        "The registered consumer contract declares the canonical owner.",
      );
    },
  );

  for (const capability of currentSharedCapabilityKeys) {
    const override = consumer.declaration.overrides[capability];
    if (!override) continue;
    decisions[capability] = resolvedDecision(
      capability,
      override.state,
      override.rationale,
      override,
    );
  }
  return decisions;
}

function capabilityExecutableBindingSignature(
  capability: AdminConsumerCapabilityKey,
) {
  return ADMIN_CURRENT_SHARED_CAPABILITY_SET[capability].executableBindings
    .map(
      (binding) =>
        `${normalizeSourcePath(binding.sourceFile)}#${[
          ...binding.exportNames,
        ].sort().join(",")}`,
    )
    .sort()
    .join("|");
}

/** Updates has no mounted selector; the shared list's disabled bulk branch is not consumer adoption. */
function trackingUpdateListboxBoundaryIsAbsent(consumer: ConsumerCapabilityAuditRecord, sourceOverrides?: SourceOverrides) {
  if (consumer.id !== "project-tracking-updates" || consumer.boundary !== "collection") return false;
  const file = "src/components/admin/projects/tracking/TrackingCollections.tsx";
  const source = sourceOverrides?.get(file) ?? read(file);
  const tree = parseTypeScriptSource(file, source);
  if ((tree as ts.SourceFile & { parseDiagnostics: readonly ts.Diagnostic[] }).parseDiagnostics.length !== 0) return false;
  const owners = tree.statements.filter((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === "TrackingUpdatesCollection");
  if (owners.length !== 1) return false;
  const lists: Array<ts.JsxOpeningElement | ts.JsxSelfClosingElement> = [];
  function visit(node: ts.Node) {
    if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && node.tagName.getText(tree) === "AdminEntityList") lists.push(node);
    ts.forEachChild(node, visit);
  }
  visit(owners[0]);
  if (lists.length !== 1) return false;
  const attributes = lists[0].attributes.properties;
  if (attributes.some(node => ts.isJsxSpreadAttribute(node))) return false;
  if (attributes.some(node => ts.isJsxAttribute(node) && ["bulkOptions", "onBulkExecute", "bulkAdditionalControls"].includes(node.name.getText(tree)))) return false;
  const selection = attributes.filter((node): node is ts.JsxAttribute => ts.isJsxAttribute(node) && node.name.getText(tree) === "enableSelection");
  return selection.length === 1 && Boolean(selection[0].initializer && ts.isJsxExpression(selection[0].initializer) && selection[0].initializer.expression?.kind === ts.SyntaxKind.FalseKeyword);
}

function collectConsumerCapabilityAuditFailures(
  consumer: ConsumerCapabilityAuditRecord,
  phase: "applicability" | "source_proof",
  sourceOverrides?: SourceOverrides,
) {
  const failures: string[] = [];
  const decisions = resolveConsumerCapabilityAudit(consumer);

  if (consumer.declaration.phase !== "capability_applicability") {
    failures.push("missing_applicability_phase");
  }
  if (
    Object.keys(decisions).length !== currentSharedCapabilityKeys.length ||
    !currentSharedCapabilityKeys.every((capability) => decisions[capability])
  ) {
    failures.push("unclassified_capability_axis");
  }
  for (const capability of currentSharedCapabilityKeys) {
    const decision = decisions[capability];
    if (!decision.owner.trim() || !decision.rationale.trim()) {
      failures.push(`${capability}:missing_owner_or_rationale`);
    }
    const declaration =
      consumer.declaration.overrides[capability] ??
      consumer.declaration.decisions[
        capability as keyof typeof consumer.declaration.decisions
      ];
    if (declaration?.state === "approved_exception") {
      if (
        !declaration.scope?.trim() ||
        !declaration.approvingOwner?.trim() ||
        !Array.isArray(declaration.evidence) ||
        declaration.evidence.length === 0 ||
        declaration.evidence.some((item) => !item.trim()) ||
        !declaration.rationale?.trim()
      ) {
        failures.push(`${capability}:invalid_approved_exception_contract`);
      }
    }
    if (decision.state === "approved_exception") {
      const exception = decision.approvedException;
      if (
        !exception?.scope.trim() ||
        !exception.approvingOwner.trim() ||
        exception.evidence.length === 0 ||
        exception.evidence.some((item) => !item.trim()) ||
        !exception.rationale.trim()
      ) {
        failures.push(`${capability}:invalid_approved_exception_contract`);
      }
    }
    if (
      declaration?.state === "adopted" &&
      (ADMIN_CURRENT_SHARED_CAPABILITY_SET[capability] as AdminSharedConsumerCapabilityDefinition).ownerAvailability ===
        "owner_extension_required"
    ) {
      failures.push(`${capability}:unavailable_owner_claimed_adopted`);
    }
    if (
      (ADMIN_CURRENT_SHARED_CAPABILITY_SET[capability] as AdminSharedConsumerCapabilityDefinition).ownerAvailability ===
        "available" &&
      !ADMIN_CURRENT_SHARED_CAPABILITY_SET[capability].sourceFiles.every(
        (sourceFile) => existsSync(join(ROOT, sourceFile)),
      )
    ) {
      failures.push(`${capability}:missing_owner_source`);
    }
  }

  if (phase === "applicability") return [...new Set(failures)];

  if (consumer.id === "project-tracking-updates" && decisions.listbox.state === "not_applicable" && !trackingUpdateListboxBoundaryIsAbsent(consumer, sourceOverrides)) {
    failures.push("listbox:invalid_not_applicable_bulk_boundary");
  }

  const fullGraph = consumerExecutableGraph(consumer, sourceOverrides);
  const ownershipGraph = consumerOwnershipGraph(consumer, sourceOverrides);
  for (const binding of consumer.presentationEntryBindings ?? []) {
    if (!graphUsesExecutableBinding({ root: ROOT, graph: fullGraph, bindings: [binding], sourceOverrides })) {
      failures.push("presentation:missing_registered_entry_binding");
    }
  }

  const consumerOwnedGraph = graphWithoutOwnerSources(
    ownershipGraph,
    canonicalCapabilityOwnerSourceFiles,
  );
  const localImplementations = detectLocalImplementations(consumerOwnedGraph);

  for (const capability of currentSharedCapabilityKeys) {
    const decision = decisions[capability];
    const definition: AdminSharedConsumerCapabilityDefinition = ADMIN_CURRENT_SHARED_CAPABILITY_SET[capability];
    if (
      !(
        ADMIN_CURRENT_SHARED_CAPABILITY_SET[capability]
          .consumerBoundaries as readonly ConsumerCapabilityAuditBoundary[]
      ).includes(consumer.boundary)
    ) {
      continue;
    }
    const consumerDirectlyOwnsBinding = definition.executableBindings.some(
      (binding) =>
        consumer.sourceFiles
          .map(normalizeSourcePath)
          .includes(normalizeSourcePath(binding.sourceFile)),
    );
    const hasExecutableBinding =
      consumerDirectlyOwnsBinding ||
      graphUsesExecutableBinding({
        root: ROOT,
        graph: fullGraph,
        bindings: definition.executableBindings,
        sourceOverrides,
      });
    const hasConsumerBoundaryBinding =
      decision.state === "not_applicable" && (
        consumerDirectlyOwnsBinding ||
        (capability === "confirmation" && graphRequestsFloatingConfirmation(consumerOwnedGraph, sourceOverrides)) ||
        graphUsesExecutableBinding({
          root: ROOT,
          graph: consumerOwnedGraph,
          bindings: definition.executableBindings,
          sourceOverrides,
        })
      );
    const bindingIsExplainedByAdoptedCapability =
      decision.state === "not_applicable" &&
      currentSharedCapabilityKeys.some(
        (otherCapability) =>
          otherCapability !== capability &&
          decisions[otherCapability].state === "adopted" &&
          capabilityExecutableBindingSignature(otherCapability) ===
            capabilityExecutableBindingSignature(capability),
      );
    const localMatches = definition.localImplementationKinds.filter((kind) =>
      localImplementations.has(kind),
    );
    const locallyApprovedPresentation =
      consumer.collectionSurface?.semanticPresentation.explicitSurfaceContracts.some(
        (contract) => contract.state === capability,
      ) ?? false;
    if (
      decision.state === "adopted" &&
      !hasExecutableBinding
    ) {
      failures.push(`${capability}:missing_source_proof`);
    }
    if (
      localMatches.length > 0 &&
      !locallyApprovedPresentation &&
      decision.state !== "approved_exception" &&
      decision.state !== "owner_extension_required"
    ) {
      failures.push(
        `${capability}:${hasExecutableBinding ? "parallel" : "local"}_implementation`,
      );
    }
    if (
      decision.state === "not_applicable" &&
      hasConsumerBoundaryBinding &&
      !bindingIsExplainedByAdoptedCapability
    ) {
      failures.push(`${capability}:hidden_adoption`);
    }
  }
  return [...new Set(failures)];
}

function collectionCapabilityAuditRecords(
  surfaces: readonly AdminCollectionSurfaceInventoryEntry[],
): ConsumerCapabilityAuditRecord[] {
  return surfaces.flatMap((surface) => {
    if (surface.consumerAdoptionEvidence.length === 0) {
      return [
        {
          id: surface.id,
          boundary: "collection" as const,
          sourceFiles: [
            ...surface.pageSourceFiles,
            ...surface.presentationSourceFiles,
          ],
          declaration: surface.capabilityAudit,
          collectionSurface: surface,
        },
      ];
    }
    return surface.consumerAdoptionEvidence.map((consumer) => {
      const collectionSurface = {
        ...surface,
        id: consumer.id,
        routes: [consumer.route],
        pageSourceFiles: [consumer.pageSourceFile],
        presentationSourceFiles: [consumer.presentationOwner],
        capabilityAudit: consumer.applicability,
        consumerAdoptionEvidence: [],
        transportConsumers: [],
        dataRegistryEntities: consumer.dataRegistryEntities,
      } satisfies AdminCollectionSurfaceInventoryEntry;
      return {
        id: consumer.id,
        boundary: "collection" as const,
        sourceFiles: [consumer.pageSourceFile, consumer.presentationOwner],
        presentationEntryBindings: consumer.executableBindings.filter(binding => normalizeSourcePath(binding.sourceFile) === normalizeSourcePath(consumer.presentationOwner)),
        declaration: consumer.applicability,
        collectionSurface,
      };
    });
  });
}

const consumerCapabilityAuditRecords: ConsumerCapabilityAuditRecord[] = [
  ...collectionCapabilityAuditRecords(
    ADMIN_COLLECTION_SURFACE_ADOPTION.surfaces,
  ),
  ...ADMIN_FORM_SYSTEM_ADOPTION_MANIFEST.map((entry) => ({
    id: entry.id,
    boundary: "form" as const,
    sourceFiles: entry.sourceFiles,
    declaration: entry.capabilityAudit,
    formEntry: entry,
  })),
];

const expectedCollectionCapabilityConsumerIds =
  ADMIN_COLLECTION_SURFACE_ADOPTION.surfaces.flatMap((surface) =>
    surface.consumerAdoptionEvidence.length > 0
      ? surface.consumerAdoptionEvidence.map((consumer) => consumer.id)
      : [surface.id],
  );
const auditedCollectionCapabilityConsumerIds = consumerCapabilityAuditRecords
  .filter((consumer) => consumer.boundary === "collection")
  .map((consumer) => consumer.id);
const groupedCollectionNegativeSurface =
  ADMIN_COLLECTION_SURFACE_ADOPTION.surfaces.find(
    (surface) => surface.consumerAdoptionEvidence.length > 0,
  );
const groupedCollectionNegativeConsumer =
  groupedCollectionNegativeSurface?.consumerAdoptionEvidence[0];
if (!groupedCollectionNegativeSurface || !groupedCollectionNegativeConsumer) {
  throw new Error(
    "Grouped Collection capability fixture requires per-consumer evidence.",
  );
}
const groupedCollectionNegativeRecords = collectionCapabilityAuditRecords([
  {
    ...groupedCollectionNegativeSurface,
    consumerAdoptionEvidence: [
      {
        ...groupedCollectionNegativeConsumer,
        applicability: {
          ...groupedCollectionNegativeConsumer.applicability,
          decisions: {
            ...groupedCollectionNegativeConsumer.applicability.decisions,
            listbox: {
              state: "not_applicable",
              rationale:
                "Negative fixture hides a per-route Listbox behind a grouped surface.",
            },
          },
        },
      },
    ],
  },
]);
const groupedCollectionNegativeFailures = groupedCollectionNegativeRecords.flatMap(
  (consumer) =>
    collectConsumerCapabilityAuditFailures(consumer, "source_proof"),
);

const discoveredAdminTransportConsumers = discoverAdminTransportConsumers();
const adminTransportCoverageFailures = collectAdminTransportCoverageFailures(
  discoveredAdminTransportConsumers,
  ADMIN_COLLECTION_SURFACE_ADOPTION.surfaces,
);
const topicsSearchTransport = discoveredAdminTransportConsumers.find(
  (consumer) =>
    consumer.route === "/admin/content/topics/search" &&
    consumer.method === "GET",
);
const topicsSearchOmissionFixture = ADMIN_COLLECTION_SURFACE_ADOPTION.surfaces.map(
  (surface) => ({
    ...surface,
    transportConsumers: surface.transportConsumers.filter(
      (consumer) =>
        !(
          consumer.route === "/admin/content/topics/search" &&
          consumer.method === "GET"
        ),
    ),
  }),
);
const topicsSearchMissingRequestOverrides = new Map<string, string>([
  [
    "src/components/admin/content/UnifiedContentFilters.tsx",
    'import { useMemo } from "react"; export function useUnifiedContentToolbar() { return useMemo(() => ({ search: null }), []); }',
  ],
]);
const topicsSearchMissingRequestFailures =
  collectAdminTransportCoverageFailures(
    discoveredAdminTransportConsumers,
    ADMIN_COLLECTION_SURFACE_ADOPTION.surfaces,
    topicsSearchMissingRequestOverrides,
  );
const unregisteredTransportFixture = [
  ...discoveredAdminTransportConsumers,
  ...discoverAdminTransportSourceConsumers(
    "src/app/admin/fixtures/unregistered-transport/route.js",
    "export function GET() { return new Response(null); }",
  ),
];

const FUTURE_SHARED_CAPABILITY_FIXTURE = "future_capability_fixture" as const;
const futureSharedCapabilitySetFixture = {
  ...ADMIN_CURRENT_SHARED_CAPABILITY_SET,
  [FUTURE_SHARED_CAPABILITY_FIXTURE]: {
    owner: "Future shared owner fixture",
    sourceFiles: ["src/lib/admin/interaction-system/adoption-manifest.ts"],
    executableBindings: [
      {
        sourceFile: "src/lib/admin/interaction-system/adoption-manifest.ts",
        exportNames: ["ADMIN_CURRENT_SHARED_CAPABILITY_SET"],
      },
    ],
    applicabilityOwner: "explicit_consumer_declaration",
    localImplementationKinds: [],
    ownerAvailability: "available",
    consumerBoundaries: ["collection", "form"],
  },
} as const satisfies Readonly<
  Record<string, AdminSharedConsumerCapabilityDefinition>
>;
const futureSharedCapabilityKeysFixture = adminSharedCapabilityKeys(
  futureSharedCapabilitySetFixture,
);
const futureConsumerAuditProjectionFixtures = [
  ...consumerCapabilityAuditRecords.map(
    (consumer) => `${consumer.boundary}:${consumer.id}`,
  ),
  "future_consumer_fixture",
].map((consumer) => ({
  consumer,
  decisions: projectSharedCapabilitySet(
    futureSharedCapabilitySetFixture,
    () => "not_applicable" as const,
  ),
}));

function readCliOption(option: string) {
  const optionIndex = process.argv.indexOf(option);
  return optionIndex >= 0 ? process.argv[optionIndex + 1] : undefined;
}

async function runConsumerCapabilityAuditPreflight() {
  if (!process.argv.includes("--consumer-capability-audit")) return;

  const consumerId = readCliOption("--consumer");
  const requestedAllConsumers = process.argv.includes("--all");
  const auditAllConsumers = requestedAllConsumers || !consumerId;
  const requestedBoundary = readCliOption("--boundary");
  const requestedPhase =
    readCliOption("--phase") ??
    (auditAllConsumers ? "source_proof" : "applicability");
  assert.ok(
    consumerId || auditAllConsumers,
    "Consumer Capability Adoption Audit requires --consumer <manifest-id> or --all.",
  );
  assert.ok(
    !(consumerId && requestedAllConsumers),
    "Use either --consumer <manifest-id> or --all, not both.",
  );
  assert.ok(
    requestedBoundary === undefined ||
      requestedBoundary === "collection" ||
      requestedBoundary === "form",
    "--boundary must be collection or form when supplied.",
  );
  assert.ok(
    requestedPhase === "applicability" || requestedPhase === "source_proof",
    "--phase must be applicability or source_proof.",
  );

  if (auditAllConsumers) {
    assert.equal(
      requestedBoundary,
      undefined,
      "--boundary is only valid with --consumer <manifest-id>.",
    );
    const failures = consumerCapabilityAuditRecords.flatMap((consumer) =>
      collectConsumerCapabilityAuditFailures(consumer, requestedPhase).map(
        (failure) => `${consumer.boundary}:${consumer.id}:${failure}`,
      ),
    );
    console.log("Consumer Capability Adoption Audit: all consumers");
    console.log(`Phase: ${requestedPhase}`);
    console.log(
      `Current Shared Capability Set: ${currentSharedCapabilityKeys.length} derived axes`,
    );
    console.log(`Consumers: ${consumerCapabilityAuditRecords.length}`);
    assert.deepEqual(
      failures,
      [],
      `Consumer Capability Adoption Audit failed: ${failures.join(", ")}`,
    );
    const auditJson = process.argv.includes("--json")
      ? JSON.stringify({
        phase: requestedPhase,
        capabilities: currentSharedCapabilityKeys,
        consumers: consumerCapabilityAuditRecords.map(consumer => ({
          id: consumer.id,
          boundary: consumer.boundary,
          decisions: resolveConsumerCapabilityAudit(consumer),
        })),
      }) + "\n"
      : "";
    // POSIX pipes are asynchronous; finish the canonical payload before exit.
    await new Promise<void>((resolve, reject) => {
      process.stdout.write(`${auditJson}Consumer Capability Adoption Audit passed.\n`, (error) => {
        if (error) reject(error);
        else resolve();
      });
    });
    process.exit(0);
  }

  const matches = consumerCapabilityAuditRecords.filter(
    (consumer) =>
      consumer.id === consumerId &&
      (requestedBoundary === undefined ||
        consumer.boundary === requestedBoundary),
  );
  assert.equal(
    matches.length,
    1,
    `Expected one manifest consumer for ${requestedBoundary ? `${requestedBoundary}:` : ""}${consumerId}; found ${matches.length}.`,
  );

  const consumer = matches[0];
  const failures = collectConsumerCapabilityAuditFailures(
    consumer,
    requestedPhase,
  );
  const decisions = resolveConsumerCapabilityAudit(consumer);
  console.log(
    `Consumer Capability Adoption Audit: ${consumer.boundary}:${consumer.id}`,
  );
  console.log(`Phase: ${requestedPhase}`);
  for (const capability of currentSharedCapabilityKeys) {
    const decision = decisions[capability];
    console.log(
      `${capability.padEnd(20)} ${decision.state.padEnd(24)} ${decision.owner}`,
    );
  }
  assert.deepEqual(
    failures,
    [],
    `Consumer Capability Adoption Audit failed: ${failures.join(", ")}`,
  );
  console.log("Consumer Capability Adoption Audit passed.");
  process.exit(0);
}

await runConsumerCapabilityAuditPreflight();

type CollectionSourceOverrides = ReadonlyMap<string, string>;

const CANONICAL_COLLECTION_OWNER =
  "src/components/admin/entity-list/AdminEntityList.tsx";
const CANONICAL_DATA_RUNTIME_OWNER =
  "src/lib/admin/entity-list/data-engine/instant-mutation.ts";
const CANONICAL_QUERY_RUNTIME_OWNER =
  "src/lib/admin/entity-list/data-engine/client-controller.ts";
const CANONICAL_COLUMN_PREFERENCES_OWNER =
  "src/lib/admin/preferences/admin-column-preferences.ts";
const CANONICAL_PRIMARY_COLUMN_OWNER =
  "src/components/admin/ui/AdminDataGrid.tsx";
const PRIMARY_COLUMN_PRESENTATIONS: ReadonlySet<string> = new Set(
  ADMIN_ENTITY_PRIMARY_COLUMN_PRESENTATIONS,
);

function normalizeSourcePath(sourceFile: string) {
  return sourceFile.replaceAll("\\", "/");
}

function sourceTextForEvidence(
  sourceFile: string,
  sourceOverrides?: CollectionSourceOverrides,
) {
  return sourceOverrides?.get(sourceFile) ?? read(sourceFile);
}

function resolveEvidenceModule(
  importer: string,
  moduleSpecifier: string,
  sourceOverrides?: CollectionSourceOverrides,
) {
  if (!moduleSpecifier.startsWith(".")) return null;
  const absoluteBase = resolve(ROOT, dirname(importer), moduleSpecifier);
  const candidates = extname(absoluteBase)
    ? [absoluteBase]
    : [
        `${absoluteBase}.ts`,
        `${absoluteBase}.tsx`,
        `${absoluteBase}.js`,
        `${absoluteBase}.mjs`,
        join(absoluteBase, "index.ts"),
        join(absoluteBase, "index.tsx"),
        join(absoluteBase, "index.js"),
      ];
  for (const candidate of candidates) {
    const relativeCandidate = normalizeSourcePath(relative(ROOT, candidate));
    if (sourceOverrides?.has(relativeCandidate) || existsSync(candidate)) {
      return relativeCandidate;
    }
  }
  return null;
}

function parseEvidenceSource(sourceFile: string, source: string) {
  return ts.createSourceFile(
    sourceFile,
    source,
    ts.ScriptTarget.Latest,
    true,
    sourceFile.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
}

type SemanticPresentationOccurrence = {
  component: string;
  ancestors: readonly string[];
  expression: string;
};

function rootIdentifierName(expression: ts.Expression): string | null {
  let current = expression;
  while (
    ts.isPropertyAccessExpression(current) ||
    ts.isElementAccessExpression(current)
  ) {
    current = current.expression;
  }
  return ts.isIdentifier(current) ? current.text : null;
}

function collectSemanticPresentationOccurrences(
  sourceFile: string,
  source: string,
  contract: Pick<
    AdminCollectionSemanticPresentationContract,
    "sourceObjectNames" | "sourceFieldNames"
  >,
) {
  const parsed = parseEvidenceSource(sourceFile, source);
  const sourceObjects = new Set(contract.sourceObjectNames);
  const sourceFields = new Set(contract.sourceFieldNames);
  const variableDeclarations = new Map<string, ts.VariableDeclaration[]>();
  const collectDeclarations = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
      const declarations = variableDeclarations.get(node.name.text) ?? [];
      declarations.push(node);
      variableDeclarations.set(node.name.text, declarations);
    }
    ts.forEachChild(node, collectDeclarations);
  };
  collectDeclarations(parsed);

  const functionScopeChain = (node: ts.Node) => {
    const scopes: ts.Node[] = [];
    let current: ts.Node | undefined = node.parent;
    while (current) {
      if (ts.isFunctionLike(current)) scopes.push(current);
      current = current.parent;
    }
    scopes.push(parsed);
    return scopes;
  };
  const declarationScope = (declaration: ts.VariableDeclaration) => {
    let current: ts.Node | undefined = declaration.parent;
    while (current && !ts.isFunctionLike(current)) current = current.parent;
    return current ?? parsed;
  };
  const resolveVariableDeclaration = (identifier: ts.Identifier) => {
    const scopes = functionScopeChain(identifier);
    return (variableDeclarations.get(identifier.text) ?? [])
      .filter(
        (declaration) =>
          declaration.initializer &&
          declaration.getStart(parsed) < identifier.getStart(parsed) &&
          scopes.includes(declarationScope(declaration)),
      )
      .sort((left, right) => {
        const scopeDifference =
          scopes.indexOf(declarationScope(left)) -
          scopes.indexOf(declarationScope(right));
        return scopeDifference !== 0
          ? scopeDifference
          : right.getStart(parsed) - left.getStart(parsed);
      })[0];
  };

  const referencesSemanticState = (
    node: ts.Node,
    resolvingDeclarations = new Set<number>(),
  ) => {
    let found = false;
    const visit = (current: ts.Node) => {
      if (found) return;
      if (
        current !== node &&
        (ts.isFunctionLike(current) ||
          ts.isJsxElement(current) ||
          ts.isJsxSelfClosingElement(current) ||
          ts.isJsxFragment(current))
      ) {
        return;
      }
      if (
        ts.isPropertyAccessExpression(current) &&
        sourceFields.has(current.name.text) &&
        sourceObjects.has(rootIdentifierName(current.expression) ?? "")
      ) {
        found = true;
        return;
      }
      if (ts.isElementAccessExpression(current)) {
        const field = current.argumentExpression;
        if (
          field &&
          ts.isStringLiteralLike(field) &&
          sourceFields.has(field.text) &&
          sourceObjects.has(rootIdentifierName(current.expression) ?? "")
        ) {
          found = true;
          return;
        }
      }
      if (ts.isIdentifier(current)) {
        const declaration = resolveVariableDeclaration(current);
        const declarationPosition = declaration?.getStart(parsed);
        if (
          declaration?.initializer &&
          declarationPosition !== undefined &&
          !resolvingDeclarations.has(declarationPosition)
        ) {
          const nestedResolution = new Set(resolvingDeclarations);
          nestedResolution.add(declarationPosition);
          if (
            referencesSemanticState(declaration.initializer, nestedResolution)
          ) {
            found = true;
            return;
          }
        }
      }
      ts.forEachChild(current, visit);
    };
    visit(node);
    return found;
  };

  const occurrences: SemanticPresentationOccurrence[] = [];
  const visitJsx = (node: ts.Node, ancestors: readonly string[]) => {
    if (ts.isJsxElement(node)) {
      const component = node.openingElement.tagName.getText(parsed);
      const nested = [...ancestors, component];
      node.openingElement.attributes.properties.forEach((attribute) =>
        visitJsx(attribute, nested),
      );
      node.children.forEach((child) => visitJsx(child, nested));
      return;
    }
    if (ts.isJsxSelfClosingElement(node)) {
      const component = node.tagName.getText(parsed);
      const nested = [...ancestors, component];
      node.attributes.properties.forEach((attribute) =>
        visitJsx(attribute, nested),
      );
      return;
    }
    if (
      ts.isJsxExpression(node) &&
      node.expression &&
      referencesSemanticState(node.expression)
    ) {
      occurrences.push({
        component: ancestors.at(-1) ?? "unknown",
        ancestors,
        expression: node.expression.getText(parsed).replaceAll(/\s+/g, " "),
      });
    }
    ts.forEachChild(node, (child) => visitJsx(child, ancestors));
  };
  visitJsx(parsed, []);
  return occurrences;
}

function collectSemanticPresentationContractFailures(
  surface: AdminCollectionSurfaceInventoryEntry,
  sourceOverrides?: CollectionSourceOverrides,
) {
  const contract = surface.semanticPresentation;
  if (contract.owner === "not_applicable") {
    const noEvidence =
      contract.governedStates.length === 0 &&
      contract.sourceFiles.length === 0 &&
      contract.sourceObjectNames.length === 0 &&
      contract.sourceFieldNames.length === 0 &&
      contract.explicitSurfaceContracts.length === 0;
    if (!noEvidence) return ["not_applicable_contract_has_evidence"];
    return surface.workflowClassification === "full_collection_adoption" &&
      surface.rowActionsState === "adopted"
      ? ["missing_full_adoption_contract"]
      : [];
  }

  const failures: string[] = [];
  if (
    contract.primaryCellContract !== "identity_primary_content_only" ||
    contract.governedStates.length === 0 ||
    contract.sourceFiles.length === 0 ||
    contract.sourceObjectNames.length === 0 ||
    contract.sourceFieldNames.length === 0 ||
    new Set(contract.sourceFiles).size !== contract.sourceFiles.length ||
    new Set(contract.sourceObjectNames).size !==
      contract.sourceObjectNames.length ||
    new Set(contract.sourceFieldNames).size !== contract.sourceFieldNames.length
  ) {
    failures.push("incomplete_contract");
  }

  for (const exception of contract.explicitSurfaceContracts) {
    if (
      !contract.governedStates.includes(exception.state) ||
      !contract.sourceFiles.includes(exception.sourceFile) ||
      exception.component !== "AdminStatusPill" ||
      exception.surface !== "dedicated_status_column" ||
      exception.rationale.trim().length === 0
    ) {
      failures.push(`invalid_exception:${exception.sourceFile}`);
    }
  }

  const surfaceGraph = collectCollectionSourceGraph(surface, sourceOverrides);
  if (
    contract.owner === "shared_admin_row_actions" &&
    ![...surfaceGraph.values()].some((source) =>
      source.includes("<AdminDataGridRowActions"),
    )
  ) {
    failures.push("missing_shared_owner");
  }
  for (const sourceFile of contract.sourceFiles) {
    if (
      !sourceOverrides?.has(sourceFile) &&
      !existsSync(join(ROOT, sourceFile))
    ) {
      failures.push(`missing_source:${sourceFile}`);
      continue;
    }
    if (!surfaceGraph.has(sourceFile)) {
      failures.push(`outside_surface_graph:${sourceFile}`);
    }
    const source = sourceTextForEvidence(sourceFile, sourceOverrides);
    const allowedStatusPill = contract.explicitSurfaceContracts.some(
      (exception) => exception.sourceFile === sourceFile,
    );
    const occurrences = collectSemanticPresentationOccurrences(
      sourceFile,
      source,
      contract,
    );
    if (allowedStatusPill && !source.includes("<AdminStatusPill")) {
      failures.push(`missing_explicit_surface:${sourceFile}`);
    }
    for (const occurrence of occurrences) {
      if (occurrence.ancestors.includes("AdminDataGridPrimaryCell")) {
        failures.push(
          `primary_cell_parallel_presentation:${sourceFile}:${occurrence.expression}`,
        );
        continue;
      }
      if (occurrence.ancestors.includes("AdminDataGridRowActions")) continue;
      if (
        occurrence.ancestors.includes("AdminStatusPill") &&
        allowedStatusPill
      ) {
        continue;
      }
      failures.push(
        `undeclared_presenter:${sourceFile}:${occurrence.component}:${occurrence.expression}`,
      );
    }
  }
  return [...new Set(failures)];
}

function collectSourceGraph(
  entrySourceFiles: readonly string[],
  sourceOverrides?: CollectionSourceOverrides,
) {
  return new Map(
    [
      ...collectExecutableSourceGraph({
        root: ROOT,
        entrySourceFiles,
        sourceOverrides,
        symbolAware: true,
      }),
    ].map(([sourceFile, parsed]) => [sourceFile, parsed.getFullText()]),
  );
}

function collectCollectionSourceGraph(
  surface: AdminCollectionSurfaceInventoryEntry,
  sourceOverrides?: CollectionSourceOverrides,
) {
  return collectSourceGraph(
    [...surface.pageSourceFiles, ...surface.presentationSourceFiles],
    sourceOverrides,
  );
}

function evidenceGraphHasJsxAttribute(
  graph: ReadonlyMap<string, string>,
  elementName: string,
  attributeName: string,
) {
  return [...graph].some(([sourceFile, source]) => {
    const parsed = parseEvidenceSource(sourceFile, source);
    let found = false;
    const visit = (node: ts.Node) => {
      if (found) return;
      if (
        (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) &&
        node.tagName.getText(parsed) === elementName &&
        node.attributes.properties.some(
          (attribute) =>
            ts.isJsxAttribute(attribute) &&
            attribute.name.getText(parsed) === attributeName,
        )
      ) {
        found = true;
        return;
      }
      ts.forEachChild(node, visit);
    };
    visit(parsed);
    return found;
  });
}

function evidenceGraphCallsCanonicalImport(
  graph: ReadonlyMap<string, string>,
  importedName: string,
  canonicalOwner: string,
) {
  return [...graph].some(([sourceFile, source]) => {
    if (sourceFile === canonicalOwner) return false;
    const parsed = parseEvidenceSource(sourceFile, source);
    const localNames = new Set<string>();
    parsed.forEachChild((node) => {
      if (
        !ts.isImportDeclaration(node) ||
        !ts.isStringLiteral(node.moduleSpecifier) ||
        resolveEvidenceModule(sourceFile, node.moduleSpecifier.text) !==
          canonicalOwner
      ) {
        return;
      }
      const bindings = node.importClause?.namedBindings;
      if (!bindings || !ts.isNamedImports(bindings)) return;
      bindings.elements.forEach((binding) => {
        if ((binding.propertyName ?? binding.name).text === importedName) {
          localNames.add(binding.name.text);
        }
      });
    });
    if (localNames.size === 0) return false;
    let called = false;
    const visit = (node: ts.Node) => {
      if (
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression) &&
        localNames.has(node.expression.text)
      ) {
        called = true;
        return;
      }
      if (!called) ts.forEachChild(node, visit);
    };
    visit(parsed);
    return called;
  });
}

type PrimaryColumnPresentationDeclaration = {
  sourceFile: string;
  line: number;
  declaresPrimary: boolean;
  presentation: string | null;
};

function collectPrimaryColumnPresentationDeclarations(
  graph: ReadonlyMap<string, string>,
) {
  return [...graph].flatMap(([sourceFile, source]) => {
    if (sourceFile === CANONICAL_PRIMARY_COLUMN_OWNER) return [];
    const parsed = parseEvidenceSource(sourceFile, source);
    const declarations: PrimaryColumnPresentationDeclaration[] = [];
    const propertyAssignment = (
      node: ts.ObjectLiteralExpression,
      name: string,
    ) =>
      node.properties.find(
        (property): property is ts.PropertyAssignment =>
          ts.isPropertyAssignment(property) &&
          property.name.getText(parsed) === name,
      );
    const visit = (node: ts.Node) => {
      if (ts.isObjectLiteralExpression(node)) {
        const primary = propertyAssignment(node, "primary");
        const presentation = propertyAssignment(node, "primaryPresentation");
        const declaresPrimary =
          primary?.initializer.kind === ts.SyntaxKind.TrueKeyword;
        if (declaresPrimary || presentation) {
          const position = parsed.getLineAndCharacterOfPosition(
            node.getStart(parsed),
          );
          declarations.push({
            sourceFile,
            line: position.line + 1,
            declaresPrimary,
            presentation:
              presentation && ts.isStringLiteral(presentation.initializer)
                ? presentation.initializer.text
                : null,
          });
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(parsed);
    return declarations;
  });
}

function evidenceGraphAdoptsPrimaryColumnPresentationContract(
  graph: ReadonlyMap<string, string>,
) {
  const declarations = collectPrimaryColumnPresentationDeclarations(graph);
  return (
    declarations.some((declaration) => declaration.declaresPrimary) &&
    declarations.every(
      (declaration) =>
        declaration.declaresPrimary &&
        PRIMARY_COLUMN_PRESENTATIONS.has(declaration.presentation ?? ""),
    )
  );
}

function evidenceGraphUsesBulkMutationLifecycle(
  graph: ReadonlyMap<string, string>,
) {
  return [...graph].some(([sourceFile, source]) => {
    if (sourceFile === CANONICAL_DATA_RUNTIME_OWNER) return false;
    const parsed = parseEvidenceSource(sourceFile, source);
    let used = false;
    const visit = (node: ts.Node) => {
      if (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        node.expression.name.text === "mutateAsync" &&
        node.arguments.some(
          (argument) =>
            ts.isObjectLiteralExpression(argument) &&
            argument.properties.some(
              (property) =>
                ts.isPropertyAssignment(property) &&
                property.name.getText(parsed) === "bulk" &&
                property.initializer.kind === ts.SyntaxKind.TrueKeyword,
            ),
        )
      ) {
        used = true;
        return;
      }
      if (!used) ts.forEachChild(node, visit);
    };
    visit(parsed);
    return used;
  });
}

function evidenceGraphDeclaresBulkMutationScope(
  graph: ReadonlyMap<string, string>,
) {
  return [...graph].some(([sourceFile, source]) => {
    if (sourceFile === CANONICAL_DATA_RUNTIME_OWNER) return false;
    const parsed = parseEvidenceSource(sourceFile, source);
    let declared = false;
    const visit = (node: ts.Node) => {
      if (
        ts.isPropertyAssignment(node) &&
        node.name.getText(parsed) === "bulk" &&
        node.initializer.kind !== ts.SyntaxKind.FalseKeyword
      ) {
        declared = true;
        return;
      }
      if (!declared) ts.forEachChild(node, visit);
    };
    visit(parsed);
    return declared;
  });
}

function evidenceGraphHasLocalBulkLifecycleOwner(
  graph: ReadonlyMap<string, string>,
) {
  return [...graph].some(([sourceFile, source]) => {
    if (sourceFile === CANONICAL_DATA_RUNTIME_OWNER) return false;
    const parsed = parseEvidenceSource(sourceFile, source);
    let found = false;
    const visit = (node: ts.Node) => {
      if (
        ts.isVariableDeclaration(node) &&
        node.initializer &&
        ts.isCallExpression(node.initializer) &&
        ts.isIdentifier(node.initializer.expression) &&
        ["useState", "useRef"].includes(node.initializer.expression.text) &&
        /bulk.*pending|pending.*bulk/iu.test(node.name.getText(parsed))
      ) {
        found = true;
        return;
      }
      if (!found) ts.forEachChild(node, visit);
    };
    visit(parsed);
    return found;
  });
}

function collectCollectionSurfaceComplianceFailures(
  surface: AdminCollectionSurfaceInventoryEntry,
  source = readCollectionSurfaceEvidence(surface),
) {
  const failures: string[] = [];
  const usesEntityList = /<AdminEntityList(?:\s|<)/u.test(source);
  const usesDataGrid = /<AdminDataGrid(?:\s|>)/u.test(source);
  const usesNativeTable = /<table(?:\s|>)/u.test(source);
  const usesSharedToolbar = source.includes("AdminEntityListFilters");
  const usesSharedRowActions = source.includes("AdminDataGridRowActions");
  const usesSharedPagination = source.includes("AdminTablePagination");
  const usesBoundedClientRuntime = source.includes(
    "useAdminBoundedClientPagination",
  );
  const usesSharedColumnControls =
    source.includes("AdminColumnVisibilityMenu") &&
    source.includes("visibleColumns=") &&
    source.includes("defaultColumns=") &&
    source.includes("onChange=") &&
    source.includes("onPersist=") &&
    source.includes("onRestore=");

  if (!surface.rationale.trim() || !surface.sourceOwner.trim()) {
    failures.push("ownership_rationale");
  }

  if (surface.workflowClassification === "auth_out_of_scope") {
    if (
      surface.generic ||
      surface.pageChromeAdoption !== "auth_out_of_scope" ||
      surface.collectionAdoption !== "not_applicable" ||
      surface.headerOwner !== "not_applicable" ||
      surface.headerState !== "auth_out_of_scope" ||
      surface.gridOwner !== "not_applicable" ||
      surface.dataRegistryEntities.length > 0 ||
      surface.paginationState !== "not_required" ||
      surface.paginationOwner !== "not_applicable" ||
      surface.requiredAdoption.length > 0 ||
      !surface.exceptionRationale ||
      surface.genuineExceptions.length === 0 ||
      usesEntityList ||
      usesDataGrid
    ) {
      failures.push("auth_exception_contract");
    }
    return [...new Set(failures)];
  }

  if (
    surface.pageChromeAdoption !== "adopted" ||
    surface.headerOwner !== "AdminPageContextHeader" ||
    surface.headerState !== "adopted"
  ) {
    failures.push("shared_page_contract");
  }

  if (
    surface.workflowClassification === "full_collection_adoption" ||
    surface.workflowClassification === "partial_collection_adoption"
  ) {
    if (
      !surface.generic ||
      surface.collectionAdoption !== "adopted" ||
      surface.gridOwner !== "AdminEntityList" ||
      !usesEntityList ||
      surface.queryMode !== "server-page" ||
      surface.paginationState !== "adopted" ||
      surface.paginationOwner !== "AdminTablePagination" ||
      surface.dataRegistryEntities.length === 0
    ) {
      failures.push("generic_collection_contract");
    }

    if (
      surface.workflowClassification === "full_collection_adoption" &&
      (surface.requiredAdoption.length > 0 ||
        surface.exceptionRationale !== null)
    ) {
      failures.push("false_full_adoption");
    }

    if (
      surface.workflowClassification === "partial_collection_adoption" &&
      (surface.requiredAdoption.length === 0 ||
        surface.exceptionRationale === null)
    ) {
      failures.push("unproven_partial_adoption");
    }

    return [...new Set(failures)];
  }

  if (usesEntityList) {
    failures.push("generic_collection_misclassified_as_exception");
  }

  if (
    surface.workflowClassification ===
    "specialized_data_owner_shared_collection_presentation"
  ) {
    if (
      surface.generic ||
      !["AdminDataGrid", "MediaCatalog"].includes(surface.gridOwner) ||
      (surface.gridOwner === "MediaCatalog" &&
        surface.collectionAdoption !== "not_applicable") ||
      surface.dataRegistryEntities.length > 0 ||
      surface.requiredAdoption.length > 0
    ) {
      failures.push("specialized_collection_contract");
    }

    if (
      (surface.gridOwner === "AdminDataGrid" && !usesDataGrid) ||
      (surface.gridOwner === "MediaCatalog" && !source.includes("MediaCatalog"))
    ) {
      failures.push("specialized_grid_evidence");
    }

    if (
      !["bounded-client", "specialized"].includes(surface.queryMode) ||
      (surface.queryMode === "bounded-client" && !usesBoundedClientRuntime)
    ) {
      failures.push("specialized_query_contract");
    }

    if (surface.filtersOrToolbar && !usesSharedToolbar) {
      failures.push("specialized_toolbar_contract");
    }

    if (
      (surface.paginationState === "adopted" &&
        (surface.paginationOwner !== "AdminTablePagination" ||
          !usesSharedPagination)) ||
      (surface.paginationState === "not_required" &&
        (surface.paginationOwner !== "not_applicable" || usesSharedPagination))
    ) {
      failures.push("specialized_pagination_contract");
    }

    if (
      (surface.rowActionsState === "adopted" &&
        (surface.rowActionsOwner !== "shared_admin_row_actions" ||
          !usesSharedRowActions)) ||
      (surface.rowActionsState !== "adopted" &&
        surface.rowActionsOwner === "shared_admin_row_actions")
    ) {
      failures.push("specialized_row_actions_contract");
    }

    if (
      surface.columnVisibility === "shared_optional_columns" &&
      !usesSharedColumnControls
    ) {
      failures.push("specialized_columns_contract");
    }

    return [...new Set(failures)];
  }

  if (surface.workflowClassification === "fixed_structure_not_paginated") {
    const expectedGridOwner = usesDataGrid ? "AdminDataGrid" : "not_applicable";
    if (
      surface.generic ||
      surface.collectionAdoption !== "not_applicable" ||
      surface.gridOwner !== expectedGridOwner ||
      surface.dataRegistryEntities.length > 0 ||
      surface.paginationState !== "not_required" ||
      surface.paginationOwner !== "not_applicable" ||
      surface.requiredAdoption.length > 0 ||
      !surface.exceptionRationale ||
      surface.genuineExceptions.length === 0 ||
      usesNativeTable ||
      (surface.rowActionsState === "adopted" &&
        (surface.rowActionsOwner !== "shared_admin_row_actions" ||
          !usesSharedRowActions)) ||
      (surface.rowActionsState !== "adopted" &&
        surface.rowActionsOwner === "shared_admin_row_actions")
    ) {
      failures.push("fixed_structure_exception_contract");
    }

    if (usesSharedPagination || usesBoundedClientRuntime) {
      failures.push("collection_misclassified_as_fixed_structure");
    }

    return [...new Set(failures)];
  }

  if (surface.workflowClassification === "page_system_only") {
    const expectedGridOwner = usesDataGrid ? "AdminDataGrid" : "not_applicable";
    if (
      surface.generic ||
      surface.collectionAdoption !== "not_applicable" ||
      surface.gridOwner !== expectedGridOwner ||
      surface.dataRegistryEntities.length > 0 ||
      surface.paginationState !== "not_required" ||
      surface.paginationOwner !== "not_applicable" ||
      surface.queryMode !== "specialized" ||
      surface.requiredAdoption.length > 0 ||
      usesNativeTable
    ) {
      failures.push("page_system_exception_contract");
    }
  }

  return [...new Set(failures)];
}

function unwrapExpression(expression: ts.Expression): ts.Expression {
  if (
    ts.isAsExpression(expression) ||
    ts.isTypeAssertionExpression(expression) ||
    ts.isSatisfiesExpression(expression) ||
    ts.isParenthesizedExpression(expression)
  ) {
    return unwrapExpression(expression.expression);
  }
  return expression;
}

function extractRegistryEntities(sourceFile: string) {
  const parsed = parseTypeScriptSource(sourceFile, read(sourceFile));
  for (const statement of parsed.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    for (const declaration of statement.declarationList.declarations) {
      if (
        !ts.isIdentifier(declaration.name) ||
        declaration.name.text !== "adminEntityListAdapterRegistry" ||
        !declaration.initializer
      ) {
        continue;
      }
      const initializer = unwrapExpression(declaration.initializer);
      assert.ok(
        ts.isObjectLiteralExpression(initializer),
        "adminEntityListAdapterRegistry must be an explicit object-literal registration.",
      );
      return initializer.properties.map((property) => {
        assert.ok(
          ts.isPropertyAssignment(property) ||
            ts.isShorthandPropertyAssignment(property),
          "adminEntityListAdapterRegistry only accepts explicit property registrations.",
        );
        const name = property.name;
        assert.ok(
          ts.isIdentifier(name) || ts.isStringLiteralLike(name),
          "adminEntityListAdapterRegistry keys must be static identifiers or string literals.",
        );
        return name.text;
      });
    }
  }
  throw new Error(
    "adminEntityListAdapterRegistry explicit object registration was not found.",
  );
}

const collectionSurfaces: readonly AdminCollectionSurfaceInventoryEntry[] =
  ADMIN_COLLECTION_SURFACE_ADOPTION.surfaces;
const declaredDataRegistryEntities = collectionSurfaces
  .filter((surface) => surface.generic)
  .flatMap((surface) => surface.dataRegistryEntities);
const expectedRowActionEntities = collectionSurfaces
  .filter((surface) => surface.generic && surface.rowActionsState === "adopted")
  .flatMap((surface) => surface.dataRegistryEntities);
const expectedPrimaryOrder = ["edit", "preview", "more"] as const;
const expectedMoreOrder = [
  "information",
  "copyPublicLink",
  "visibility",
  "featured",
  "duplicate",
  "archive",
  "delete",
] as const;
const governedActionOrder = [
  "edit",
  "preview",
  ...expectedMoreOrder,
] as const satisfies readonly AdminRowActionsGovernedAction[];
const mutatingActions = [
  "visibility",
  "featured",
  "duplicate",
  "archive",
  "delete",
] as const satisfies readonly AdminRowActionsGovernedAction[];
const dangerousActions = [
  "archive",
  "delete",
] as const satisfies readonly AdminRowActionsGovernedAction[];

const paths = {
  manifest: "src/lib/admin/interaction-system/adoption-manifest.ts",
  registry: "src/lib/admin/entity-list/data-engine/registry.ts",
  capability:
    "src/lib/admin/interaction-system/admin-row-actions-capability.ts",
  renderer: "src/components/admin/ui/AdminDataGridRowActions.tsx",
  dataGrid: "src/components/admin/ui/AdminDataGrid.tsx",
  entityListSurface:
    "src/components/admin/entity-list/AdminEntityListSurface.tsx",
  entityList: "src/components/admin/entity-list/AdminEntityList.tsx",
  entityListTable: "src/components/admin/entity-list/AdminEntityListTable.tsx",
  confirmation: "src/components/admin/ui/AdminConfirmDialog.tsx",
  floatingLayer:
    "src/components/admin/entity-list/AdminFloatingLayerContext.tsx",
  floatingPosition: "src/components/admin/ui/useAdminFloatingMenuPosition.ts",
  instantMutation: "src/lib/admin/entity-list/data-engine/instant-mutation.ts",
  dataAdapter: "src/lib/admin/entity-list/data-engine/adapter.ts",
  dataController: "src/lib/admin/entity-list/data-engine/client-controller.ts",
  adminListSearch: "src/lib/admin/admin-list-search.ts",
  topics: "src/components/admin/content/UnifiedContentRowActions.tsx",
  topicsList: "src/components/admin/content/TopicsListClient.tsx",
  topicsColumns: "src/components/admin/content/unified-content-columns.tsx",
  categories: "src/app/admin/content/categories/CategoryRowActions.tsx",
  categoriesList: "src/app/admin/content/categories/CategoriesListClient.tsx",
  categoriesColumns: "src/app/admin/content/categories/categories-columns.tsx",
  series: "src/app/admin/content/series/series-columns.tsx",
  seriesList: "src/app/admin/content/series/SeriesTableClient.tsx",
  pages: "src/app/admin/pages-blocks/pages/PagesTableClient.tsx",
  projectsList: "src/app/admin/projects/ProjectsTableClient.tsx",
  projects: "src/app/admin/projects/projects-table/ReferenceProjectsTable.tsx",
  projectsAdapter: "src/lib/admin/projects/entity-list-adapter.ts",
  projectPublishing:
    "sql/migrations/20260803120000_project_publishing_visibility_capability.sql",
  projectLocations:
    "src/app/admin/projects/locations/ProjectLocationsManagementClient.tsx",
  redirects: "src/app/admin/seo/redirects/RedirectsClient.tsx",
  pagesConfig: "src/lib/admin/pages/pages-list-config.ts",
  pagesPreferences:
    "src/app/admin/pages-blocks/pages/page-actions/column-preferences.ts",
  pagination: "src/components/admin/ui/AdminTablePagination.tsx",
  boundedPagination: "src/lib/admin/entity-list/bounded-client-pagination.ts",
  pageAssignments: "src/app/admin/pages-blocks/pages/[id]/PageBlocksClient.tsx",
  pageAssignmentsGrid:
    "src/app/admin/pages-blocks/pages/[id]/page-blocks/PageBlocksAssignmentsGrid.tsx",
  pageAssignmentRow:
    "src/app/admin/pages-blocks/pages/[id]/page-blocks/PageBlocksAssignmentRow.tsx",
  pageActions: "src/app/admin/pages-blocks/pages/actions.ts",
  pageActionIndex: "src/app/admin/pages-blocks/pages/page-actions/index.ts",
  menuItems: "src/app/admin/pages-blocks/menus/MenuItemsTableClient.tsx",
  menuActions: "src/app/admin/pages-blocks/menus/actions.ts",
  menuActionIndex: "src/app/admin/pages-blocks/menus/menu-actions/index.ts",
  footerLinks: "src/app/admin/pages-blocks/footer/FooterLinksDataGrid.tsx",
  blockModuleManager:
    "src/components/admin/page-blocks/BlockModuleManagerClient.tsx",
  contentBlockManager:
    "src/app/admin/pages-blocks/blocks/content/ContentBlocksTableClient.tsx",
  heroBlockManager:
    "src/app/admin/pages-blocks/blocks/hero/HeroManagerClient.tsx",
  blockTemplateSummary:
    "src/app/admin/pages-blocks/blocks/BlockTemplateSummaryListClient.tsx",
  pageExperience: "src/components/admin/ui/AdminPageExperience.tsx",
  pageHeader: "src/components/admin/ui/AdminPageContextHeader.tsx",
  shell: "src/components/admin/AdminShell.tsx",
  activityLog: "src/app/admin/activity-log/ActivityLogClient.tsx",
  topicsWithoutImage:
    "src/app/admin/reports/topics-without-image/TopicsWithoutImageReportClient.tsx",
  redirectsFilters: "src/app/admin/seo/redirects/RedirectsListFilters.tsx",
  redirectsActions: "src/app/admin/seo/redirects/actions.ts",
  redirectsAdapter: "src/lib/admin/redirects/entity-list-adapter.ts",
  activityAdapter: "src/lib/admin/audit/entity-list-adapter.ts",
  activityLoader: "src/lib/admin/audit/list-admin-audit-logs.ts",
  reportAdapter:
    "src/lib/admin/media-catalog/topics-without-image-entity-list-adapter.ts",
  reportQuery: "src/lib/admin/media-catalog/reports.ts",
  mediaRecovery: "src/app/admin/settings/media/MediaRecoveryCenter.tsx",
  usersRoles: "src/app/admin/users-roles/UsersManagementClient.tsx",
  usersForm: "src/app/admin/users-roles/AdminUserFormModal.tsx",
  usersActions: "src/app/admin/users-roles/actions.ts",
} as const;

const capabilitySetDefinitionFailures = currentSharedCapabilityKeys.filter(
  (capability) => {
    const definition: AdminSharedConsumerCapabilityDefinition =
      ADMIN_CURRENT_SHARED_CAPABILITY_SET[capability];
    return (
      !definition.owner.trim() ||
      !definition.applicabilityOwner ||
      definition.consumerBoundaries.length === 0 ||
      (definition.ownerAvailability === "available" &&
        (definition.sourceFiles.length === 0 ||
          definition.executableBindings.length === 0 ||
          definition.executableBindings.some(
            (binding) =>
              binding.exportNames.length === 0 ||
              !definition.sourceFiles.includes(binding.sourceFile),
          )))
    );
  },
);

const capabilityApplicabilityFailures = consumerCapabilityAuditRecords.flatMap(
  (consumer) =>
    collectConsumerCapabilityAuditFailures(consumer, "applicability").map(
      (failure) => `${consumer.boundary}:${consumer.id}:${failure}`,
    ),
);
const capabilitySourceProofFailures = consumerCapabilityAuditRecords.flatMap(
  (consumer) =>
    collectConsumerCapabilityAuditFailures(consumer, "source_proof").map(
      (failure) => `${consumer.boundary}:${consumer.id}:${failure}`,
    ),
);
const formExceptionContractFailures =
  ADMIN_FORM_SYSTEM_ADOPTION_MANIFEST.flatMap((entry) => {
    const isException =
      entry.classification === "specialized_exception" ||
      entry.classification === "explicit_exception";
    if (!isException) {
      return "exceptionContract" in entry
        ? [`${entry.id}:unexpected_exception_contract`]
        : [];
    }

    const contract = entry.exceptionContract;
    const lowerLevelSharedCapabilities: readonly AdminConsumerCapabilityKey[] =
      contract.lowerLevelSharedCapabilities;
    const knownDebt: readonly string[] = contract.knownDebt;
    const consumer = consumerCapabilityAuditRecords.find(
      (candidate) => candidate.boundary === "form" && candidate.id === entry.id,
    );
    if (!consumer) return [`${entry.id}:missing_consumer_record`];
    const decisions = resolveConsumerCapabilityAudit(consumer);
    const failures: string[] = [];
    if (
      lowerLevelSharedCapabilities.length === 0 ||
      new Set(lowerLevelSharedCapabilities).size !==
        lowerLevelSharedCapabilities.length
    ) {
      failures.push(`${entry.id}:invalid_lower_level_capabilities`);
    }
    if (knownDebt.length === 0 || knownDebt.some((debt) => !debt.trim())) {
      failures.push(`${entry.id}:invalid_known_debt`);
    }
    if (!contract.reviewTrigger.trim()) {
      failures.push(`${entry.id}:missing_review_trigger`);
    }
    for (const capability of lowerLevelSharedCapabilities) {
      if (decisions[capability].state !== "adopted") {
        failures.push(`${entry.id}:${capability}:lower_level_not_adopted`);
      }
    }
    return failures;
  });
const approvedExceptionDeclarationFailures =
  ADMIN_FORM_SYSTEM_ADOPTION_MANIFEST.flatMap((entry) =>
    Object.entries(entry.capabilityAudit.overrides).flatMap(
      ([capability, override]) => {
        if (override.state !== "approved_exception") return [];
        const exceptionClassification =
          entry.classification === "specialized_exception" ||
          entry.classification === "explicit_exception";
        return exceptionClassification &&
          override.scope.trim() &&
          override.approvingOwner.trim() &&
          override.rationale.trim() &&
          override.evidence.length > 0 &&
          override.evidence.every((sourceFile) =>
            existsSync(join(ROOT, sourceFile)),
          )
          ? []
          : [`${entry.id}:${capability}:invalid_exception_declaration`];
      },
    ),
  );

const successfulPreferenceSettlement = settleAdminColumnPreferenceSave({
  committedColumns: ["name"],
  requestedColumns: ["name", "status"],
  latestColumns: ["name", "status"],
  ok: true,
});
const latestFailedPreferenceSettlement = settleAdminColumnPreferenceSave({
  committedColumns: ["name"],
  requestedColumns: ["name", "status"],
  latestColumns: ["name", "status"],
  ok: false,
});
const supersededFailedPreferenceSettlement = settleAdminColumnPreferenceSave({
  committedColumns: ["name"],
  requestedColumns: ["name", "status"],
  latestColumns: ["name", "updatedAt"],
  ok: false,
});
const registeredAdminConsumerGraph = new Map(
  consumerCapabilityAuditRecords.flatMap((consumer) => [
    ...consumerOwnershipGraph(consumer),
  ]),
);
const rawListboxConsumerSources = detectLocalImplementations(
  graphWithoutOwnerSources(
    registeredAdminConsumerGraph,
    canonicalCapabilityOwnerSourceFiles,
  ),
).has("native_select")
  ? ["registered_consumer_graph:native_select"]
  : [];
const rawBooleanControlConsumerSources = detectLocalImplementations(
  graphWithoutOwnerSources(
    registeredAdminConsumerGraph,
    canonicalCapabilityOwnerSourceFiles,
  ),
).has("native_checkbox")
  ? ["registered_consumer_graph:native_checkbox"]
  : [];

if (formExceptionContractFailures.length > 0) {
  console.error(
    `Form capability exception contract failures:\n${formExceptionContractFailures.join("\n")}`,
  );
}
if (approvedExceptionDeclarationFailures.length > 0) {
  console.error(
    `Approved exception declaration failures:\n${approvedExceptionDeclarationFailures.join("\n")}`,
  );
}

if (capabilityApplicabilityFailures.length > 0) {
  console.error(
    `Consumer Capability Applicability failures:\n${capabilityApplicabilityFailures.join("\n")}`,
  );
}
if (capabilitySourceProofFailures.length > 0) {
  console.error(
    `Consumer Capability Source Proof failures:\n${capabilitySourceProofFailures.join("\n")}`,
  );
}

const capabilityFixtureConsumer = consumerCapabilityAuditRecords[0];
assert.ok(capabilityFixtureConsumer);
const invalidApprovedExceptionConsumer = {
  ...capabilityFixtureConsumer,
  declaration: {
    phase: "capability_applicability",
    decisions: capabilityFixtureConsumer.declaration.decisions,
    overrides: {
      confirmation: {
        state: "approved_exception",
        scope: "",
        approvingOwner: "",
        evidence: [],
        rationale: "",
      },
    },
  },
} as ConsumerCapabilityAuditRecord;
const missingAdoptionConsumer = {
  ...capabilityFixtureConsumer,
  declaration: {
    phase: "capability_applicability",
    decisions: capabilityFixtureConsumer.declaration.decisions,
    overrides: {
      confirmation: {
        state: "missing_adoption",
        rationale: "Negative fixture: applicable behavior has no adoption.",
      },
    },
  },
} as ConsumerCapabilityAuditRecord;
const localImplementationFixture = new Map([
  [
    "local-confirmation-fixture.ts",
    parseTypeScriptSource(
      "local-confirmation-fixture.ts",
      'export function runLocalConfirmation() { return window.confirm("fixture"); }',
    ),
  ],
]);
const formCapabilityFixtureConsumer = consumerCapabilityAuditRecords.find(
  (consumer) => consumer.boundary === "form",
);
if (!formCapabilityFixtureConsumer?.formEntry) {
  throw new Error("Missing Form consumer for governance negative fixtures.");
}
function formConsumerFixture(input: {
  id: string;
  sourceFile: string;
  declaration: AdminConsumerCapabilityAuditDeclaration;
}) {
  const baseConsumer = formCapabilityFixtureConsumer;
  if (!baseConsumer?.formEntry) {
    throw new Error("Missing Form consumer for governance negative fixtures.");
  }
  return {
    ...baseConsumer,
    id: input.id,
    sourceFiles: [input.sourceFile],
    declaration: input.declaration,
    formEntry: {
      ...baseConsumer.formEntry,
      id: input.id,
      sourceFiles: [input.sourceFile],
      capabilityAudit: input.declaration,
    },
  } as ConsumerCapabilityAuditRecord;
}

function verifyParsedSourceReuse() {
  const file = "src/fixtures/governance/parsed-source-cache.tsx";
  const original = "export const value = <p>Original</p>;";
  const changed = "export const value = <button>Changed</button>;";
  const invalid = "export const value = <p>;";
  const parsed = parseTypeScriptSource(file, original);
  check("parsed source reuse requires identical filename and contents",
    parseTypeScriptSource(file, original) === parsed &&
    parseTypeScriptSource(file.replace("/governance/", "/other/"), original) !== parsed);
  const replacement = parseTypeScriptSource(file, changed);
  check("changed source replaces the prior parsed tree",
    replacement !== parsed && replacement.text === changed);
  for (let attempt = 0; attempt < 2; attempt += 1) {
    assert.throws(() => parseTypeScriptSource(file, invalid), /parsed-source-cache\.tsx:/);
  }
  check("invalid source never reuses or replaces the current valid tree",
    parseTypeScriptSource(file, changed) === replacement);
  const restored = parseTypeScriptSource(file, original);
  check("restoring prior source reparses its exact contents",
    restored !== parsed && restored !== replacement && restored.text === original &&
    parseTypeScriptSource(file, original) === restored);

  const overrides = new Map([[file, original]]);
  const overriddenTree = () => collectExecutableSourceGraph({
    root: ROOT,
    entrySourceFiles: [file],
    sourceOverrides: overrides,
    symbolAware: false,
  }).get(file);
  assert.equal(overriddenTree()?.text, original);
  overrides.set(file, changed);
  assert.equal(overriddenTree()?.text, changed);
  overrides.set(file, invalid);
  assert.throws(overriddenTree, /parsed-source-cache\.tsx:/);
  overrides.set(file, original);
  check("one override map preserves changed, invalid, and restored source truth",
    overriddenTree()?.text === original);
}

function verifyWarmedConfirmationSource(
  id: string,
  file: string,
  probes: Readonly<Record<string, string>>,
) {
  const overrides = new Map<string, string>();
  for (const mode of ["request", "shadow", "request", "foreign", "destructured", "dead", "destructured"] as const) {
    const source = probes[mode];
    overrides.set(file, source);
    const graph = new Map([[file, parseTypeScriptSource(file, source)]]);
    const expected = mode === "request" || mode === "destructured";
    check(`${id} warmed Confirmation preserves ${mode} provenance`,
      graphRequestsFloatingConfirmation(graph, overrides) === expected &&
      graphRequestsFloatingConfirmation(graph, overrides) === expected);
  }
}

verifyParsedSourceReuse();

// Read-only consumers have no guarded intent; their shared defaults must not invent one.
for(const id of ["activity-log","topics-without-image-report"]){
 const consumer=consumerCapabilityAuditRecords.find(row=>row.boundary==="collection"&&row.id===id);assert.ok(consumer?.collectionSurface);
 check(id+" declares Confirmation outside its read-only contract",consumer.collectionSurface.confirmationOwner==="not_applicable"&&resolveConsumerCapabilityAudit(consumer).confirmation.state==="not_applicable");
 const inherited={...consumer,collectionSurface:{...consumer.collectionSurface,confirmationOwner:"AdminConfirmDialog"}} as ConsumerCapabilityAuditRecord;
 check(id+" inherited full-collection Confirmation is detected as false adoption",resolveConsumerCapabilityAudit(inherited).confirmation.state==="adopted");
 const actions=ADMIN_ROW_ACTIONS_CAPABILITY_ADOPTION.entities.filter(row=>consumer.collectionSurface!.dataRegistryEntities.some(entity=>entity===row.entity));
 check(id+" has no declared guarded Row Action",actions.every(row=>row.confirmationActions.length===0));
}
for(const id of ["activity-log","topics-without-image-report"]){
 const consumer=consumerCapabilityAuditRecords.find(row=>row.boundary==="collection"&&row.id===id)!;
 check(id+" shared Collection surface does not claim consumer Confirmation",!collectConsumerCapabilityAuditFailures(consumer,"source_proof").some(f=>f.startsWith("confirmation:")));
 const file=consumer.collectionSurface!.presentationSourceFiles[0],prefix=id==="activity-log"?"../../../":"../../../../";
 const surface='import {AdminEntityListSurface} from "'+prefix+'components/admin/entity-list";';
 const probes:Record<string,string>={direct:'import AdminConfirmDialog from "'+prefix+'components/admin/ui/AdminConfirmDialog";export default function Probe(){return <AdminConfirmDialog open={true}/>;}',request:'import {useAdminFloatingLayer} from "'+prefix+'components/admin/entity-list/AdminFloatingLayerContext";export default function Probe(){const layer=useAdminFloatingLayer();return <button onClick={()=>layer.openConfirmation({title:"Owned",onConfirm:()=>{}})}>Confirm</button>;}',local:'export default function Probe(){return <button onClick={()=>window.confirm("Owned")}>Confirm</button>;}',surface:surface+'export default function Probe(){return <AdminEntityListSurface><p>Read only</p></AdminEntityListSurface>;}'};
 probes.destructured='import {useAdminFloatingLayer as useLayer} from "'+prefix+'components/admin/entity-list/AdminFloatingLayerContext";export default function Probe(){const {openConfirmation:confirm}=useLayer();return <button onClick={()=>confirm({title:"Owned"})}>Confirm</button>;}';
 probes.menu='import {useAdminFloatingLayer} from "'+prefix+'components/admin/entity-list/AdminFloatingLayerContext";export default function Probe(){const layer=useAdminFloatingLayer();return <button onClick={()=>layer.toggleLayer("columns")}>Menu</button>;}';
 probes.foreign='import {useMemo as useAdminFloatingLayer} from "react";export default function Probe(){const layer=useAdminFloatingLayer(()=>({openConfirmation:()=>{}}),[]);return <button onClick={()=>layer.openConfirmation()}>Unrelated</button>;}';
 probes.shadow='import {useAdminFloatingLayer} from "'+prefix+'components/admin/entity-list/AdminFloatingLayerContext";export default function Probe(){const layer=useAdminFloatingLayer();layer.toggleLayer("columns");function child(layer:{openConfirmation:()=>void}){layer.openConfirmation();}return <button onClick={()=>child({openConfirmation:()=>{}})}>Unrelated</button>;}';
 probes.dead='import {useAdminFloatingLayer} from "'+prefix+'components/admin/entity-list/AdminFloatingLayerContext";export default function Probe(){const layer=useAdminFloatingLayer();if(false){layer.openConfirmation({title:"Never"});}return <p>Read only</p>;}';
 for(const[mode,source]of Object.entries(probes)){const failures=collectConsumerCapabilityAuditFailures(consumer,"source_proof",new Map([[file,source]]));check(id+" Confirmation boundary "+mode,["surface","menu","foreign","shadow","dead"].includes(mode)?!failures.some(f=>f.startsWith("confirmation:")):failures.includes(mode==="local"?"confirmation:local_implementation":"confirmation:hidden_adoption"));}
 verifyWarmedConfirmationSource(id, file, probes);
}
const guardedConfirmationConsumer=consumerCapabilityAuditRecords.find(row=>row.boundary==="collection"&&row.collectionSurface?.confirmationOwner==="AdminConfirmDialog");assert.ok(guardedConfirmationConsumer);
check("Existing guarded Collection keeps Confirmation adoption",resolveConsumerCapabilityAudit(guardedConfirmationConsumer).confirmation.state==="adopted");
const collectionCapabilityFixtureConsumer = consumerCapabilityAuditRecords.find(
  (consumer) => consumer.boundary === "collection" && consumer.collectionSurface,
);
if (!collectionCapabilityFixtureConsumer?.collectionSurface) {
  throw new Error("Missing Collection consumer for governance negative fixtures.");
}
function collectionConsumerFixture(input: {
  id: string;
  pageSourceFile: string;
  presentationSourceFile: string;
  declaration: AdminConsumerCapabilityAuditDeclaration;
}) {
  const baseConsumer = collectionCapabilityFixtureConsumer;
  if (!baseConsumer?.collectionSurface) {
    throw new Error("Missing Collection consumer for governance negative fixtures.");
  }
  return {
    ...baseConsumer,
    id: input.id,
    sourceFiles: [input.pageSourceFile, input.presentationSourceFile],
    presentationEntryBindings: undefined,
    declaration: input.declaration,
    collectionSurface: {
      ...baseConsumer.collectionSurface,
      id: input.id,
      pageSourceFiles: [input.pageSourceFile],
      presentationSourceFiles: [input.presentationSourceFile],
      capabilityAudit: input.declaration,
    },
  } as ConsumerCapabilityAuditRecord;
}


// Exact page-selected exports must not borrow sibling capabilities from one module.
const selectedPresentationPage="src/fixtures/governance/selected-presentation-page.tsx";
const selectedPresentationFile="src/fixtures/governance/selected-presentation.tsx";
const selectedPresentationChild="src/fixtures/governance/selected-presentation-child.tsx";
const selectedPresentationMediaImport='import AdminMediaImageField from "../../components/admin/media/AdminMediaImageField";';
const selectedPresentationDeclaration={...collectionCapabilityFixtureConsumer.declaration,decisions:{...collectionCapabilityFixtureConsumer.declaration.decisions,media:{state:"not_applicable",rationale:"The selected sibling exposes no Media."}}} as AdminConsumerCapabilityAuditDeclaration;
const selectedPresentationConsumer={...collectionConsumerFixture({id:"selected-presentation-fixture",pageSourceFile:selectedPresentationPage,presentationSourceFile:selectedPresentationFile,declaration:selectedPresentationDeclaration}),presentationEntryBindings:[{sourceFile:selectedPresentationFile,exportNames:["Chosen"]}]};
function selectedPresentationFailures(mode:"sibling"|"direct"|"indirect"|"side-effect"|"missing-entry") {
 const page=mode==="missing-entry"?'export default function Page(){return null;}':'import {Chosen,Sibling} from "./selected-presentation";export default function Page(){return <Chosen/>;}';
 const chosen=mode==="direct"?'return <AdminMediaImageField name="media" label="Media"/>;':mode==="indirect"?'return <Child/>;':'return null;';
 const shared=selectedPresentationMediaImport+(mode==="indirect"?'import {Child} from "./selected-presentation-child";':'')+'export function Chosen(){'+chosen+'}export function Sibling(){return <AdminMediaImageField name="media" label="Media"/>;}'+(mode==="side-effect"?'AdminMediaImageField({name:"media",label:"Media"});':'');
 const overrides=new Map([[selectedPresentationPage,page],[selectedPresentationFile,shared],[selectedPresentationChild,selectedPresentationMediaImport+'export function Child(){return <AdminMediaImageField name="media" label="Media"/>;}']]);
 return collectConsumerCapabilityAuditFailures(selectedPresentationConsumer,"source_proof",overrides);
}
check("page-selected export excludes an unused Media sibling without hiding its registered entry",!selectedPresentationFailures("sibling").some(failure=>failure.startsWith("media:")||failure.startsWith("presentation:")));
for(const mode of ["direct","indirect","side-effect"] as const)check("page-selected export preserves "+mode+" Media ownership",selectedPresentationFailures(mode).includes("media:hidden_adoption"));
check("page-selected export must execute its exact registered binding",selectedPresentationFailures("missing-entry").includes("presentation:missing_registered_entry_binding"));
for(const id of ["project-tracking-stages","project-tracking-items"]){
 const consumer=consumerCapabilityAuditRecords.find(row=>row.id===id&&row.boundary==="collection")!;assert.ok(consumer);
 const file="src/components/admin/projects/tracking/TrackingForms.tsx",text=read(file),name=id.endsWith("stages")?"TrackingStageFormModal":"TrackingItemFormModal",parsed=parseTypeScriptSource(file,text),node=parsed.statements.find(row=>ts.isFunctionDeclaration(row)&&row.name?.text===name);assert.ok(node);
 const original=node.getText(parsed),mutated=original.replace("<ModalActions pending={pending}",'<AdminMediaGalleryField name="injected_media" label="Media"/><ModalActions pending={pending}');assert.notEqual(mutated,original);
 const failures=collectConsumerCapabilityAuditFailures(consumer,"source_proof",new Map([[file,text.replace(original,mutated)]]));
 check("actual "+id+" rejects Media introduced into its own child Form",failures.includes("media:hidden_adoption"));
}

// The Updates declaration cannot turn a dormant shared bulk selector into mounted behavior.
const trackingUpdateListboxConsumer = consumerCapabilityAuditRecords.find(row => row.id === "project-tracking-updates" && row.boundary === "collection")!;
assert.ok(trackingUpdateListboxConsumer);
check("Updates Listbox absence is explicit while Stage and Item remain adopted", resolveConsumerCapabilityAudit(trackingUpdateListboxConsumer).listbox.state === "not_applicable" && ["project-tracking-stages", "project-tracking-items"].every(id => resolveConsumerCapabilityAudit(consumerCapabilityAuditRecords.find(row => row.id === id && row.boundary === "collection")!).listbox.state === "adopted"));
check("Updates exact false bulk boundary passes current source proof", trackingUpdateListboxBoundaryIsAbsent(trackingUpdateListboxConsumer) && !collectConsumerCapabilityAuditFailures(trackingUpdateListboxConsumer, "source_proof").some(failure => failure.startsWith("listbox:")));
const trackingUpdateCollectionFile = "src/components/admin/projects/tracking/TrackingCollections.tsx";
const trackingUpdateCollectionSource = read(trackingUpdateCollectionFile);
const trackingUpdateCollectionTree = parseTypeScriptSource(trackingUpdateCollectionFile, trackingUpdateCollectionSource);
const trackingUpdateCollectionNode = trackingUpdateCollectionTree.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === "TrackingUpdatesCollection")!;
assert.ok(trackingUpdateCollectionNode);
const trackingUpdateCollectionBody = trackingUpdateCollectionNode.getText(trackingUpdateCollectionTree);
assert.equal(trackingUpdateCollectionBody.split("enableSelection={false}").length, 2);
for (const [label, replacement] of [["enabled", "enableSelection={true}"], ["omitted", ""], ["spread", "enableSelection={false} {...foreignProps}"], ["bulk handler", "enableSelection={false} onBulkExecute={foreignExecute}"], ["bulk options", "enableSelection={false} bulkOptions={foreignOptions}"]] as const) {
  const mutated = trackingUpdateCollectionSource.replace(trackingUpdateCollectionBody, trackingUpdateCollectionBody.replace("enableSelection={false}", replacement));
  assert.notEqual(mutated, trackingUpdateCollectionSource);
  check("Updates Listbox absence rejects " + label + " bulk boundary", collectConsumerCapabilityAuditFailures(trackingUpdateListboxConsumer, "source_proof", new Map([[trackingUpdateCollectionFile, mutated]])).includes("listbox:invalid_not_applicable_bulk_boundary"));
}
const trackingUpdateFormFile = "src/components/admin/projects/tracking/TrackingForms.tsx";
const trackingUpdateFormSource = read(trackingUpdateFormFile);
const trackingUpdateFormTree = parseTypeScriptSource(trackingUpdateFormFile, trackingUpdateFormSource);
const trackingUpdateFormNode = trackingUpdateFormTree.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === "TrackingUpdateFormModal")!;
assert.ok(trackingUpdateFormNode);
const trackingUpdateFormBody = trackingUpdateFormNode.getText(trackingUpdateFormTree);
const trackingUpdateFormMutation = trackingUpdateFormBody.replace("<ModalActions pending={pending}", '<AdminFormListboxSelect name="injected_update_selector" options={[]} /><ModalActions pending={pending}');
assert.notEqual(trackingUpdateFormMutation, trackingUpdateFormBody);
check("Updates Listbox absence rejects a newly mounted child selector", collectConsumerCapabilityAuditFailures(trackingUpdateListboxConsumer, "source_proof", new Map([[trackingUpdateFormFile, trackingUpdateFormSource.replace(trackingUpdateFormBody, trackingUpdateFormMutation)]])).includes("listbox:hidden_adoption"));

const transitiveFixtureRoot = "src/fixtures/governance/consumer.tsx";
const transitiveFixtureOverrides = new Map<string, string>([
  [
    transitiveFixtureRoot,
    'import { FixtureChild } from "./barrel"; export default function Consumer() { return <FixtureChild />; }',
  ],
  [
    "src/fixtures/governance/barrel.ts",
    'export { FixtureChild } from "./child"; export type { DeadType } from "./dead-type";',
  ],
  [
    "src/fixtures/governance/child.tsx",
    'import AdminFormSwitch from "../../components/admin/ui/AdminFormSwitch"; import type { DeadType } from "./dead-type"; import { DeadRuntime } from "./dead-runtime"; export function FixtureChild() { return <><AdminFormSwitch checked={false} onChange={() => {}} /><input type="date" /></>; }',
  ],
  ["src/fixtures/governance/dead-type.ts", "export type DeadType = string;"],
  [
    "src/fixtures/governance/dead-runtime.ts",
    "export function DeadRuntime() { return null; }",
  ],
]);
const hiddenDescendantDeclaration = {
  ...formCapabilityFixtureConsumer.declaration,
  decisions: {
    ...formCapabilityFixtureConsumer.declaration.decisions,
    switch: {
      state: "not_applicable",
      rationale: "Negative fixture hides an executable descendant.",
    },
    date_picker: {
      state: "not_applicable",
      rationale: "Negative fixture hides a native descendant.",
    },
  },
} as AdminConsumerCapabilityAuditDeclaration;
const hiddenDescendantConsumer = formConsumerFixture({
  id: "hidden-descendant-fixture",
  sourceFile: transitiveFixtureRoot,
  declaration: hiddenDescendantDeclaration,
});
const hiddenDescendantFailures = collectConsumerCapabilityAuditFailures(
  hiddenDescendantConsumer,
  "source_proof",
  transitiveFixtureOverrides,
);
const transitiveFixtureGraph = consumerOwnershipGraph(
  hiddenDescendantConsumer,
  transitiveFixtureOverrides,
);

// Reuse one override map across audits: a removed native control cannot leave stale findings.
const mutableDescendantFile = "src/fixtures/governance/child.tsx";
const originalDescendantSource = transitiveFixtureOverrides.get(mutableDescendantFile)!;
const changedDescendantSource = originalDescendantSource.replace('<input type="date" />', '<input type="text" />');
assert.notEqual(changedDescendantSource, originalDescendantSource);
transitiveFixtureOverrides.set(mutableDescendantFile, changedDescendantSource);
const changedDescendantFailures = collectConsumerCapabilityAuditFailures(
  hiddenDescendantConsumer,
  "source_proof",
  transitiveFixtureOverrides,
);
transitiveFixtureOverrides.set(mutableDescendantFile, originalDescendantSource);
const restoredDescendantFailures = collectConsumerCapabilityAuditFailures(
  hiddenDescendantConsumer,
  "source_proof",
  transitiveFixtureOverrides,
);

const collectionPageFixtureRoot =
  "src/fixtures/governance/collection-page-consumer.tsx";
const collectionPresentationFixtureRoot =
  "src/fixtures/governance/collection-presentation-consumer.tsx";
const collectionPageChildFixture =
  "src/fixtures/governance/collection-page-child.tsx";
const collectionPageFixtureOverrides = new Map<string, string>([
  [
    collectionPageFixtureRoot,
    'import { CollectionPageChild } from "./collection-page-child"; export default function CollectionPage() { return <CollectionPageChild />; }',
  ],
  [
    collectionPresentationFixtureRoot,
    "export default function CollectionPresentation() { return null; }",
  ],
  [
    collectionPageChildFixture,
    'import AdminListboxSelect from "../../components/admin/ui/AdminListboxSelect"; export function CollectionPageChild() { return <><AdminListboxSelect value="" onChange={() => {}} options={[]} /><select /></>; }',
  ],
]);
const collectionPageFixtureDeclaration = {
  ...collectionCapabilityFixtureConsumer.declaration,
  decisions: {
    ...collectionCapabilityFixtureConsumer.declaration.decisions,
    listbox: {
      state: "not_applicable",
      rationale:
        "Negative fixture hides canonical and parallel Listbox use in a Collection page descendant.",
    },
  },
} as AdminConsumerCapabilityAuditDeclaration;
const collectionPageFixtureConsumer = collectionConsumerFixture({
  id: "collection-page-descendant-fixture",
  pageSourceFile: collectionPageFixtureRoot,
  presentationSourceFile: collectionPresentationFixtureRoot,
  declaration: collectionPageFixtureDeclaration,
});
const collectionPageFixtureGraph = consumerOwnershipGraph(
  collectionPageFixtureConsumer,
  collectionPageFixtureOverrides,
);
const collectionPageFixtureFailures = collectConsumerCapabilityAuditFailures(
  collectionPageFixtureConsumer,
  "source_proof",
  collectionPageFixtureOverrides,
);

const registeredOwnerFixtureRoot =
  "src/fixtures/governance/registered-owner-consumer.tsx";
const registeredOwnerFixtureOverrides = new Map<string, string>([
  [
    registeredOwnerFixtureRoot,
    'import { useAdminFeedback } from "../../components/admin/AdminFeedbackProvider"; export default function Consumer() { useAdminFeedback(); return null; }',
  ],
]);
const registeredOwnerHiddenDeclaration = {
  ...formCapabilityFixtureConsumer.declaration,
  overrides: {
    ...formCapabilityFixtureConsumer.declaration.overrides,
    feedback: {
      state: "not_applicable",
      rationale:
        "Negative fixture hides direct use of a registered-owner capability.",
    },
  },
} as AdminConsumerCapabilityAuditDeclaration;
const registeredOwnerHiddenFailures = collectConsumerCapabilityAuditFailures(
  formConsumerFixture({
    id: "registered-owner-hidden-fixture",
    sourceFile: registeredOwnerFixtureRoot,
    declaration: registeredOwnerHiddenDeclaration,
  }),
  "source_proof",
  registeredOwnerFixtureOverrides,
);

const exportStarFixtureRoot =
  "src/fixtures/governance/export-star-consumer.tsx";
const exportStarFixtureOverrides = new Map<string, string>([
  [
    exportStarFixtureRoot,
    'import { ExportStarChild } from "./export-star-barrel"; export default function Consumer() { return <ExportStarChild />; }',
  ],
  [
    "src/fixtures/governance/export-star-barrel.ts",
    'export * from "./export-star-child";',
  ],
  [
    "src/fixtures/governance/export-star-child.tsx",
    "export function ExportStarChild() { return <select />; }",
  ],
]);
const exportStarFixtureGraph = collectExecutableSourceGraph({
  root: ROOT,
  entrySourceFiles: [exportStarFixtureRoot],
  sourceOverrides: exportStarFixtureOverrides,
  symbolAware: true,
});

const sideEffectFixtureRoot =
  "src/fixtures/governance/side-effect-consumer.ts";
const sideEffectFixtureOverrides = new Map<string, string>([
  [
    sideEffectFixtureRoot,
    'import { runFixture } from "./side-effect-owner"; export default function Consumer() { return runFixture(); }',
  ],
  [
    "src/fixtures/governance/side-effect-owner.ts",
    'import "./side-effect-runtime"; export function runFixture() { return true; }',
  ],
  [
    "src/fixtures/governance/side-effect-runtime.ts",
    'window.alert("fixture");',
  ],
]);
const sideEffectFixtureGraph = collectExecutableSourceGraph({
  root: ROOT,
  entrySourceFiles: [sideEffectFixtureRoot],
  sourceOverrides: sideEffectFixtureOverrides,
  symbolAware: true,
});

const shadowedImportFixtureRoot =
  "src/fixtures/governance/shadowed-import-consumer.ts";
const shadowedImportFixtureOverrides = new Map<string, string>([
  [
    shadowedImportFixtureRoot,
    'import { DeadRuntime } from "./shadowed-import-dead"; export default function Consumer(DeadRuntime: () => null) { return DeadRuntime(); }',
  ],
  [
    "src/fixtures/governance/shadowed-import-dead.ts",
    "export function DeadRuntime() { return null; }",
  ],
]);
const shadowedImportFixtureGraph = collectExecutableSourceGraph({
  root: ROOT,
  entrySourceFiles: [shadowedImportFixtureRoot],
  sourceOverrides: shadowedImportFixtureOverrides,
  symbolAware: true,
});

const namespaceFixtureRoot =
  "src/fixtures/governance/namespace-consumer.ts";
const namespaceFixtureOverrides = new Map<string, string>([
  [
    namespaceFixtureRoot,
    'import * as Fixture from "./namespace-barrel"; export default function Consumer() { return Fixture.Live(); }',
  ],
  [
    "src/fixtures/governance/namespace-barrel.ts",
    'export { Live } from "./namespace-live"; export { Dead } from "./namespace-dead";',
  ],
  [
    "src/fixtures/governance/namespace-live.ts",
    "export function Live() { return true; }",
  ],
  [
    "src/fixtures/governance/namespace-dead.tsx",
    "export function Dead() { return <select />; }",
  ],
]);
const namespaceFixtureGraph = collectExecutableSourceGraph({
  root: ROOT,
  entrySourceFiles: [namespaceFixtureRoot],
  sourceOverrides: namespaceFixtureOverrides,
  symbolAware: true,
});

const typeOnlyReExportFixtureRoot =
  "src/fixtures/governance/type-only-re-export-consumer.ts";
const typeOnlyReExportOwner =
  "src/fixtures/governance/type-only-re-export-owner.ts";
const typeOnlyReExportOverrides = new Map<string, string>([
  [
    typeOnlyReExportFixtureRoot,
    'import { Owner } from "./type-only-re-export-owner"; export type { Owner }; export const live = true;',
  ],
  [typeOnlyReExportOwner, "export function Owner() { return true; }"],
]);
const typeOnlyReExportGraph = collectExecutableSourceGraph({
  root: ROOT,
  entrySourceFiles: [typeOnlyReExportFixtureRoot],
  sourceOverrides: typeOnlyReExportOverrides,
  symbolAware: true,
});
const typeOnlyReExportBinds = graphUsesExecutableBinding({
  root: ROOT,
  graph: typeOnlyReExportGraph,
  bindings: [{ sourceFile: typeOnlyReExportOwner, exportNames: ["Owner"] }],
  sourceOverrides: typeOnlyReExportOverrides,
});

const namespaceBindingFixtureRoot =
  "src/fixtures/governance/namespace-binding-consumer.tsx";
const namespaceBindingOwner =
  "src/fixtures/governance/namespace-binding-owner.tsx";
const namespaceBindingOverrides = new Map<string, string>([
  [
    namespaceBindingFixtureRoot,
    'import * as Owner from "./namespace-binding-owner"; export default function Consumer() { return <Owner.Widget />; }',
  ],
  [
    namespaceBindingOwner,
    "export function Widget() { return <div />; } export function Unused() { return <select />; }",
  ],
]);
const namespaceBindingGraph = collectExecutableSourceGraph({
  root: ROOT,
  entrySourceFiles: [namespaceBindingFixtureRoot],
  sourceOverrides: namespaceBindingOverrides,
  symbolAware: true,
});
const namespaceMemberBinds = graphUsesExecutableBinding({
  root: ROOT,
  graph: namespaceBindingGraph,
  bindings: [{ sourceFile: namespaceBindingOwner, exportNames: ["Widget"] }],
  sourceOverrides: namespaceBindingOverrides,
});
const namespaceSelectionVariantSources = [
  'import * as OwnerNS from "./namespace-selection-owner"; const { Widget } = OwnerNS; export function Consumer() { return Widget(); }',
  'import * as OwnerNS from "./namespace-selection-owner"; const Alias = OwnerNS; export function Consumer() { return Alias.Widget(); }',
] as const;
const namespaceSelectionVariantResults = namespaceSelectionVariantSources.map(
  (source, index) => {
    const consumer =
      `src/fixtures/governance/namespace-selection-consumer-${index}.tsx`;
    const owner = "src/fixtures/governance/namespace-selection-owner.tsx";
    const overrides = new Map<string, string>([
      [consumer, source],
      [
        owner,
        "export function Widget() { return <div />; } export function Unused() { return <select />; }",
      ],
    ]);
    const graph = collectExecutableSourceGraph({
      root: ROOT,
      entrySourceFiles: [consumer],
      sourceOverrides: overrides,
      symbolAware: true,
    });
    return {
      reachesOwner: graph.has(owner),
      binds: graphUsesExecutableBinding({
        root: ROOT,
        graph,
        bindings: [{ sourceFile: owner, exportNames: ["Widget"] }],
        sourceOverrides: overrides,
      }),
      leaksUnused: detectLocalImplementations(graph).has("native_select"),
    };
  },
);

const extendsFixtureRoot = "src/fixtures/governance/extends-consumer.ts";
const extendsFixtureOwner = "src/fixtures/governance/extends-owner.ts";
const extendsFixtureOverrides = new Map<string, string>([
  [
    extendsFixtureRoot,
    'import { ImportedBase } from "./extends-owner"; export class Child extends ImportedBase {}',
  ],
  [extendsFixtureOwner, "export class ImportedBase {}"],
]);
const extendsFixtureGraph = collectExecutableSourceGraph({
  root: ROOT,
  entrySourceFiles: [extendsFixtureRoot],
  sourceOverrides: extendsFixtureOverrides,
  symbolAware: true,
});
const extendsBindingIsExecutable = graphUsesExecutableBinding({
  root: ROOT,
  graph: extendsFixtureGraph,
  bindings: [
    { sourceFile: extendsFixtureOwner, exportNames: ["ImportedBase"] },
  ],
  sourceOverrides: extendsFixtureOverrides,
});

const selectedSideEffectFixtureRoot =
  "src/fixtures/governance/selected-side-effect-consumer.ts";
const selectedSideEffectDependency =
  "src/fixtures/governance/selected-side-effect-dependency.ts";
const selectedSideEffectOverrides = new Map<string, string>([
  [
    selectedSideEffectFixtureRoot,
    'import { Live } from "./selected-side-effect-dependency"; export default function Consumer() { return Live(); }',
  ],
  [
    selectedSideEffectDependency,
    'window.alert("module initialization"); export function Live() { return true; } export function Dead() { return false; }',
  ],
]);
const selectedSideEffectGraph = collectExecutableSourceGraph({
  root: ROOT,
  entrySourceFiles: [selectedSideEffectFixtureRoot],
  sourceOverrides: selectedSideEffectOverrides,
  symbolAware: true,
});

const classStaticSideEffectFixtureRoot =
  "src/fixtures/governance/class-static-side-effect-consumer.ts";
const classStaticSideEffectDependency =
  "src/fixtures/governance/class-static-side-effect-dependency.ts";
const classStaticSideEffectOverrides = new Map<string, string>([
  [
    classStaticSideEffectFixtureRoot,
    'import { Live } from "./class-static-side-effect-dependency"; export default function Consumer() { return Live(); }',
  ],
  [
    classStaticSideEffectDependency,
    'const runtime = { base() { return class {}; }, key() { return "key"; }, enumValue() { return 1; }, decorate() { return (value: unknown) => value; } }; class StaticHidden { static { window.alert("class initialization"); } } class ExtendsHidden extends runtime.base() {} class ComputedHidden { [runtime.key()]() {} } enum EnumHidden { Value = runtime.enumValue() } @runtime.decorate() class DecoratedHidden {} export function Live() { return true; }',
  ],
]);
const classStaticSideEffectGraph = collectExecutableSourceGraph({
  root: ROOT,
  entrySourceFiles: [classStaticSideEffectFixtureRoot],
  sourceOverrides: classStaticSideEffectOverrides,
  symbolAware: true,
});
const selectedClassSideEffectSource =
  classStaticSideEffectGraph.get(classStaticSideEffectDependency)?.getFullText() ??
  "";

const dynamicImportFixtureRoot =
  "src/fixtures/governance/dynamic-import-consumer.ts";
const dynamicImportFixtureChild =
  "src/fixtures/governance/dynamic-import-child.tsx";
const dynamicImportFixtureOverrides = new Map<string, string>([
  [
    dynamicImportFixtureRoot,
    'export async function Consumer() { const { DynamicChild } = await import("./dynamic-import-child"); return DynamicChild(); }',
  ],
  [
    dynamicImportFixtureChild,
    "export function DynamicChild() { return <dialog />; } export function Unused() { return <select />; }",
  ],
]);
const dynamicImportFixtureGraph = collectExecutableSourceGraph({
  root: ROOT,
  entrySourceFiles: [dynamicImportFixtureRoot],
  sourceOverrides: dynamicImportFixtureOverrides,
  symbolAware: true,
});
const dynamicImportFixtureBinds = graphUsesExecutableBinding({
  root: ROOT,
  graph: dynamicImportFixtureGraph,
  bindings: [
    { sourceFile: dynamicImportFixtureChild, exportNames: ["DynamicChild"] },
  ],
  sourceOverrides: dynamicImportFixtureOverrides,
});
const dynamicNamespaceFixtureRoot =
  "src/fixtures/governance/dynamic-namespace-consumer.ts";
const dynamicNamespaceFixtureOverrides = new Map<string, string>([
  [
    dynamicNamespaceFixtureRoot,
    'export async function Consumer() { const OwnerNS = await import("./dynamic-import-child"); return OwnerNS.DynamicChild(); }',
  ],
  [
    dynamicImportFixtureChild,
    "export function DynamicChild() { return true; }",
  ],
]);
const dynamicNamespaceFixtureGraph = collectExecutableSourceGraph({
  root: ROOT,
  entrySourceFiles: [dynamicNamespaceFixtureRoot],
  sourceOverrides: dynamicNamespaceFixtureOverrides,
  symbolAware: true,
});
const dynamicNamespaceFixtureBinds = graphUsesExecutableBinding({
  root: ROOT,
  graph: dynamicNamespaceFixtureGraph,
  bindings: [
    { sourceFile: dynamicImportFixtureChild, exportNames: ["DynamicChild"] },
  ],
  sourceOverrides: dynamicNamespaceFixtureOverrides,
});
const dynamicPromiseNamespaceFixtureRoot =
  "src/fixtures/governance/dynamic-promise-namespace-consumer.ts";
const dynamicPromiseNamespaceOverrides = new Map<string, string>([
  [
    dynamicPromiseNamespaceFixtureRoot,
    'export async function Consumer() { return import("./dynamic-import-child").then((OwnerNS) => OwnerNS.DynamicChild()); }',
  ],
  [dynamicImportFixtureChild, "export function DynamicChild() { return true; }"],
]);
const dynamicPromiseNamespaceGraph = collectExecutableSourceGraph({
  root: ROOT,
  entrySourceFiles: [dynamicPromiseNamespaceFixtureRoot],
  sourceOverrides: dynamicPromiseNamespaceOverrides,
  symbolAware: true,
});
const dynamicPromiseNamespaceBinds = graphUsesExecutableBinding({
  root: ROOT,
  graph: dynamicPromiseNamespaceGraph,
  bindings: [
    { sourceFile: dynamicImportFixtureChild, exportNames: ["DynamicChild"] },
  ],
  sourceOverrides: dynamicPromiseNamespaceOverrides,
});
const dynamicAliasSelectionRoot =
  "src/fixtures/governance/dynamic-alias-selection-consumer.ts";
const dynamicAliasSelectionOwner =
  "src/fixtures/governance/dynamic-alias-selection-owner.tsx";
const dynamicAliasSelectionOverrides = new Map<string, string>([
  [
    dynamicAliasSelectionRoot,
    'export async function Consumer() { const OwnerNS = await import("./dynamic-alias-selection-owner"); const Alias = OwnerNS; return Alias.Widget(); }',
  ],
  [
    dynamicAliasSelectionOwner,
    "export function Widget() { return true; } export function Unused() { return <select />; }",
  ],
]);
const dynamicAliasSelectionGraph = collectExecutableSourceGraph({
  root: ROOT,
  entrySourceFiles: [dynamicAliasSelectionRoot],
  sourceOverrides: dynamicAliasSelectionOverrides,
  symbolAware: true,
});
const dynamicAliasSelectionBinds = graphUsesExecutableBinding({
  root: ROOT,
  graph: dynamicAliasSelectionGraph,
  bindings: [{ sourceFile: dynamicAliasSelectionOwner, exportNames: ["Widget"] }],
  sourceOverrides: dynamicAliasSelectionOverrides,
});

const nonliteralDynamicOwner =
  "src/fixtures/governance/nonliteral-dynamic-owner.ts";
const nonliteralDynamicVariantSources = [
  'const moduleName = "./nonliteral-dynamic-owner"; export async function Consumer() { const { Widget } = await import(moduleName); return Widget(); }',
  'const prefix = "./nonliteral-dynamic"; export async function Consumer() { const { Widget } = await import(prefix + "-owner"); return Widget(); }',
  'const suffix = "owner"; export async function Consumer() { const { Widget } = await import(`./nonliteral-dynamic-${suffix}`); return Widget(); }',
] as const;
const nonliteralDynamicVariantResults = nonliteralDynamicVariantSources.map(
  (source, index) => {
    const consumer =
      `src/fixtures/governance/nonliteral-dynamic-consumer-${index}.ts`;
    const overrides = new Map<string, string>([
      [consumer, source],
      [nonliteralDynamicOwner, "export function Widget() { return true; }"],
    ]);
    const graph = collectExecutableSourceGraph({
      root: ROOT,
      entrySourceFiles: [consumer],
      sourceOverrides: overrides,
      symbolAware: true,
    });
    return {
      reachesOwner: graph.has(nonliteralDynamicOwner),
      binds: graphUsesExecutableBinding({
        root: ROOT,
        graph,
        bindings: [
          { sourceFile: nonliteralDynamicOwner, exportNames: ["Widget"] },
        ],
        sourceOverrides: overrides,
      }),
    };
  },
);
let unresolvedDynamicImportFailedClosed = false;
try {
  const sourceFile =
    "src/fixtures/governance/unresolved-dynamic-import-consumer.ts";
  collectExecutableSourceGraph({
    root: ROOT,
    entrySourceFiles: [sourceFile],
    sourceOverrides: new Map([
      [
        sourceFile,
        "export async function Consumer(moduleName: string) { return import(moduleName); }",
      ],
    ]),
    symbolAware: true,
  });
} catch (error) {
  unresolvedDynamicImportFailedClosed =
    error instanceof Error && error.message.includes("unresolved dynamic import");
}

const deadBindingFixtureRoot =
  "src/fixtures/governance/dead-binding-consumer.ts";
const deadBindingOwner = "src/fixtures/governance/dead-binding-owner.ts";
const deadBindingOverrides = new Map<string, string>([
  [
    deadBindingFixtureRoot,
    'import { Owner } from "./dead-binding-owner"; const proof = Owner; function unusedProof() { return Owner; } if (false) Owner(); export const live = true;',
  ],
  [deadBindingOwner, "export function Owner() { return true; }"],
]);
const deadBindingGraph = collectExecutableSourceGraph({
  root: ROOT,
  entrySourceFiles: [deadBindingFixtureRoot],
  sourceOverrides: deadBindingOverrides,
  symbolAware: true,
});
const deadBindingBinds = graphUsesExecutableBinding({
  root: ROOT,
  graph: deadBindingGraph,
  bindings: [{ sourceFile: deadBindingOwner, exportNames: ["Owner"] }],
  sourceOverrides: deadBindingOverrides,
});
const deadBindingVariantSources = [
  'function first() { return Owner(); } function second() { return first(); }',
  'false && Owner();',
  'true || Owner();',
  'false ? Owner() : null;',
  'while (false) { Owner(); }',
  'class Proof { method() { return Owner(); } }',
  'class Proof { field = Owner; }',
  'Boolean(Owner);',
  'String(Owner);',
  'console.log(Owner);',
  'export const proof = Owner;',
  'export const proof = [Owner];',
] as const;
const deadBindingVariantResults = deadBindingVariantSources.map(
  (body, index) => {
    const consumer =
      `src/fixtures/governance/dead-binding-variant-${index}.ts`;
    const owner =
      `src/fixtures/governance/dead-binding-variant-owner-${index}.ts`;
    const overrides = new Map<string, string>([
      [consumer, `import { Owner } from "./dead-binding-variant-owner-${index}"; ${body}`],
      [owner, "export function Owner() { return true; }"],
    ]);
    const graph = collectExecutableSourceGraph({
      root: ROOT,
      entrySourceFiles: [consumer],
      sourceOverrides: overrides,
      symbolAware: true,
    });
    return {
      reachesOwner: graph.has(owner),
      binds: graphUsesExecutableBinding({
        root: ROOT,
        graph,
        bindings: [{ sourceFile: owner, exportNames: ["Owner"] }],
        sourceOverrides: overrides,
      }),
    };
  },
);

const requestedAliasConsumer =
  "src/fixtures/governance/requested-alias-consumer.ts";
const requestedAliasBridge =
  "src/fixtures/governance/requested-alias-bridge.ts";
const requestedAliasOwner =
  "src/fixtures/governance/requested-alias-owner.tsx";
const requestedAliasOverrides = new Map<string, string>([
  [
    requestedAliasConsumer,
    'import { Alias } from "./requested-alias-bridge"; export function Consumer() { return Alias(); }',
  ],
  [
    requestedAliasBridge,
    'import { Owner } from "./requested-alias-owner"; export const Alias = Owner;',
  ],
  [requestedAliasOwner, "export function Owner() { return <select />; }"],
]);
const requestedAliasGraph = collectExecutableSourceGraph({
  root: ROOT,
  entrySourceFiles: [requestedAliasConsumer],
  sourceOverrides: requestedAliasOverrides,
  symbolAware: true,
});
const requestedAliasBinds = graphUsesExecutableBinding({
  root: ROOT,
  graph: requestedAliasGraph,
  bindings: [{ sourceFile: requestedAliasOwner, exportNames: ["Owner"] }],
  sourceOverrides: requestedAliasOverrides,
});

const mixedImportSliceConsumer =
  "src/fixtures/governance/mixed-import-slice-consumer.ts";
const mixedImportSliceBridge =
  "src/fixtures/governance/mixed-import-slice-bridge.ts";
const mixedImportSliceOwner =
  "src/fixtures/governance/mixed-import-slice-owner.tsx";
const mixedImportSliceOverrides = new Map<string, string>([
  [
    mixedImportSliceConsumer,
    'import { Header, Slot } from "./mixed-import-slice-bridge"; export function Consumer() { Header(); return Slot(); }',
  ],
  [
    mixedImportSliceBridge,
    'import OwnerHeader, { OwnerSaveFeedback } from "./mixed-import-slice-owner"; export function Header() { return OwnerHeader(); } export function Slot() { return null; } export function Feedback() { return OwnerSaveFeedback(); }',
  ],
  [
    mixedImportSliceOwner,
    'export default function OwnerHeader() { return true; } export function OwnerSaveFeedback() { return <select />; }',
  ],
]);
const mixedImportSliceGraph = collectExecutableSourceGraph({
  root: ROOT,
  entrySourceFiles: [mixedImportSliceConsumer],
  sourceOverrides: mixedImportSliceOverrides,
  symbolAware: true,
});
const mixedImportSliceLeaksUnusedNamedBinding = graphUsesExecutableBinding({
  root: ROOT,
  graph: mixedImportSliceGraph,
  bindings: [
    { sourceFile: mixedImportSliceOwner, exportNames: ["OwnerSaveFeedback"] },
  ],
  sourceOverrides: mixedImportSliceOverrides,
});

const typescriptNamespaceFixtureRoot =
  "src/fixtures/governance/typescript-namespace-consumer.ts";
const typescriptNamespaceOwner =
  "src/fixtures/governance/typescript-namespace-owner.ts";
const typescriptNamespaceOverrides = new Map<string, string>([
  [
    typescriptNamespaceFixtureRoot,
    'import { Owner } from "./typescript-namespace-owner"; export function Consumer() { return Owner.Widget(); }',
  ],
  [
    typescriptNamespaceOwner,
    'namespace Hidden { window.alert("namespace initialization"); } export namespace Owner { export function Widget() { return true; } } export function Unused() { return false; }',
  ],
]);
const typescriptNamespaceGraph = collectExecutableSourceGraph({
  root: ROOT,
  entrySourceFiles: [typescriptNamespaceFixtureRoot],
  sourceOverrides: typescriptNamespaceOverrides,
  symbolAware: true,
});
const typescriptNamespaceBinds = graphUsesExecutableBinding({
  root: ROOT,
  graph: typescriptNamespaceGraph,
  bindings: [{ sourceFile: typescriptNamespaceOwner, exportNames: ["Owner"] }],
  sourceOverrides: typescriptNamespaceOverrides,
});

const namespaceReExportFixtureRoot =
  "src/fixtures/governance/namespace-re-export-consumer.tsx";
const namespaceReExportBarrel =
  "src/fixtures/governance/namespace-re-export-barrel.ts";
const namespaceReExportOwner =
  "src/fixtures/governance/namespace-re-export-owner.tsx";
const namespaceReExportOverrides = new Map<string, string>([
  [
    namespaceReExportFixtureRoot,
    'import { OwnerNS } from "./namespace-re-export-barrel"; export default function Consumer() { return <OwnerNS.Widget />; }',
  ],
  [namespaceReExportBarrel, 'export * as OwnerNS from "./namespace-re-export-owner";'],
  [
    namespaceReExportOwner,
    "export function Widget() { return <div />; } export function Unused() { return <select />; }",
  ],
]);
const namespaceReExportGraph = collectExecutableSourceGraph({
  root: ROOT,
  entrySourceFiles: [namespaceReExportFixtureRoot],
  sourceOverrides: namespaceReExportOverrides,
  symbolAware: true,
});
const namespaceReExportBinds = graphUsesExecutableBinding({
  root: ROOT,
  graph: namespaceReExportGraph,
  bindings: [{ sourceFile: namespaceReExportOwner, exportNames: ["Widget"] }],
  sourceOverrides: namespaceReExportOverrides,
});

const namespaceAliasStarFixtureRoot =
  "src/fixtures/governance/namespace-alias-star-consumer.ts";
const namespaceAliasStarOwner =
  "src/fixtures/governance/namespace-alias-star-owner.tsx";
const namespaceAliasStarOverrides = new Map<string, string>([
  [
    namespaceAliasStarFixtureRoot,
    'import { OwnerNS } from "./namespace-alias-star-barrel"; export function Consumer() { return OwnerNS.Widget(); }',
  ],
  [
    "src/fixtures/governance/namespace-alias-star-barrel.ts",
    'export * from "./namespace-alias-star-forwarder";',
  ],
  [
    "src/fixtures/governance/namespace-alias-star-forwarder.ts",
    'import * as OwnerNS from "./namespace-alias-star-owner"; export { OwnerNS };',
  ],
  [
    namespaceAliasStarOwner,
    "export function Widget() { return true; } export function Unused() { return <select />; }",
  ],
]);
const namespaceAliasStarGraph = collectExecutableSourceGraph({
  root: ROOT,
  entrySourceFiles: [namespaceAliasStarFixtureRoot],
  sourceOverrides: namespaceAliasStarOverrides,
  symbolAware: true,
});
const namespaceAliasStarBinds = graphUsesExecutableBinding({
  root: ROOT,
  graph: namespaceAliasStarGraph,
  bindings: [{ sourceFile: namespaceAliasStarOwner, exportNames: ["Widget"] }],
  sourceOverrides: namespaceAliasStarOverrides,
});

const computedPrimitiveFixtureRoot =
  "src/fixtures/governance/computed-primitive-consumer.tsx";
const computedPrimitiveImportedValues =
  "src/fixtures/governance/computed-primitive-values.ts";
const computedPrimitiveFixtureOverrides = new Map<string, string>([
  [
    computedPrimitiveFixtureRoot,
    'import { importedKind } from "./computed-primitive-values"; const inputProps = { type: "FILE" } as const; const semanticProps = { role: "SWITCH" } as const; const listboxProps = { role: "LISTBOX" } as const; const localClass = "[&::-webkit-scrollbar]:hidden"; export function Uppercase() { return <input type="DATE" />; } export function ScopedDate() { const kind = "date"; return <input type={kind} />; } export function ScopedText() { const kind = "text"; return <input type={kind} />; } export function Imported() { return <input type={importedKind} />; } export function Spread() { const comboRole = "combobox"; return <><input {...inputProps} /><div {...semanticProps} /><div {...listboxProps}><button role="option" /></div><input role={comboRole} /><dialog open /><div className={localClass} /></>; }',
  ],
  [computedPrimitiveImportedValues, 'export const importedKind = "CHECKBOX";'],
]);
const computedPrimitiveFixture = collectExecutableSourceGraph({
  root: ROOT,
  entrySourceFiles: [computedPrimitiveFixtureRoot],
  sourceOverrides: computedPrimitiveFixtureOverrides,
  symbolAware: true,
});
const computedPrimitiveImplementations =
  detectLocalImplementations(computedPrimitiveFixture);
const intrinsicAliasFixtureRoot =
  "src/fixtures/governance/intrinsic-alias-consumer.tsx";
const intrinsicAliasImplementations = detectLocalImplementations(
  collectExecutableSourceGraph({
    root: ROOT,
    entrySourceFiles: [intrinsicAliasFixtureRoot],
    sourceOverrides: new Map([
      [
        intrinsicAliasFixtureRoot,
        'const SelectTag = "select"; const DialogTag = "dialog"; const InputTag = "input"; export function Consumer() { return <><SelectTag /><DialogTag open /><InputTag type="date" /></>; }',
      ],
    ]),
    symbolAware: true,
  }),
);

const destructuredPrimitiveFixtureRoot =
  "src/fixtures/governance/destructured-primitive-consumer.tsx";
const destructuredPrimitiveOverrides = new Map<string, string>([
  [
    destructuredPrimitiveFixtureRoot,
    'const { dateKind, searchKind, dialogRole, listboxRole } = { dateKind: "date", searchKind: "search", dialogRole: "dialog", listboxRole: "listbox" } as const; export function Consumer() { return <><input type={dateKind} /><input type={searchKind} /><div role={dialogRole} /><div role={listboxRole} /></>; }',
  ],
]);
const destructuredPrimitiveImplementations = detectLocalImplementations(
  collectExecutableSourceGraph({
    root: ROOT,
    entrySourceFiles: [destructuredPrimitiveFixtureRoot],
    sourceOverrides: destructuredPrimitiveOverrides,
    symbolAware: true,
  }),
);

const namespacePrimitiveFixtureRoot =
  "src/fixtures/governance/namespace-primitive-consumer.tsx";
const namespacePrimitiveValues =
  "src/fixtures/governance/namespace-primitive-values.ts";
const namespacePrimitiveOverrides = new Map<string, string>([
  [
    namespacePrimitiveFixtureRoot,
    'import * as Kinds from "./namespace-primitive-values"; export function Consumer() { return <><input type={Kinds.DATE} /><div role={Kinds.DIALOG} /><div role={Kinds.LISTBOX} /></>; }',
  ],
  [
    namespacePrimitiveValues,
    'export const DATE = "date"; export const DIALOG = "dialog"; export const LISTBOX = "listbox";',
  ],
]);
const namespacePrimitiveImplementations = detectLocalImplementations(
  collectExecutableSourceGraph({
    root: ROOT,
    entrySourceFiles: [namespacePrimitiveFixtureRoot],
    sourceOverrides: namespacePrimitiveOverrides,
    symbolAware: true,
  }),
);

const shadowedPrimitiveFixtureRoot =
  "src/fixtures/governance/shadowed-primitive-consumer.tsx";
const shadowedPrimitiveImportedValues =
  "src/fixtures/governance/shadowed-primitive-values.ts";
const shadowedPrimitiveOverrides = new Map<string, string>([
  [
    shadowedPrimitiveFixtureRoot,
    'import { importedKind } from "./shadowed-primitive-values"; const kind = "date"; export function Parameter(kind = "text") { return <input type={kind} />; } export function Lexical() { let kind = "text"; return <input type={kind} />; } export function Imported() { return <input type={importedKind} />; }',
  ],
  [shadowedPrimitiveImportedValues, 'export const importedKind = "text";'],
]);
const shadowedPrimitiveImplementations = detectLocalImplementations(
  collectExecutableSourceGraph({
    root: ROOT,
    entrySourceFiles: [shadowedPrimitiveFixtureRoot],
    sourceOverrides: shadowedPrimitiveOverrides,
    symbolAware: true,
  }),
);

const mutatedToDateFixtureRoot =
  "src/fixtures/governance/mutated-to-date-consumer.tsx";
const mutatedToDateImplementations = detectLocalImplementations(
  collectExecutableSourceGraph({
    root: ROOT,
    entrySourceFiles: [mutatedToDateFixtureRoot],
    sourceOverrides: new Map([
      [
        mutatedToDateFixtureRoot,
        'export function Consumer() { const props = { type: "text" }; props.type = "date"; return <input {...props} />; }',
      ],
    ]),
    symbolAware: true,
  }),
);
const mutatedToTextFixtureRoot =
  "src/fixtures/governance/mutated-to-text-consumer.tsx";
const mutatedToTextImplementations = detectLocalImplementations(
  collectExecutableSourceGraph({
    root: ROOT,
    entrySourceFiles: [mutatedToTextFixtureRoot],
    sourceOverrides: new Map([
      [
        mutatedToTextFixtureRoot,
        'export function Consumer() { const props = { type: "date" }; props.type = "text"; return <input {...props} />; }',
      ],
    ]),
    symbolAware: true,
  }),
);

const reboundObjectFixtureSources = [
  'export function Consumer() { let props = { type: "text" }; props = { type: "date" }; return <input {...props} />; }',
  'export function Consumer() { let props = { type: "date" }; props = { type: "text" }; return <input {...props} />; }',
] as const;
const reboundObjectImplementations = reboundObjectFixtureSources.map(
  (source, index) => {
    const sourceFile =
      `src/fixtures/governance/rebound-object-${index}.tsx`;
    return detectLocalImplementations(
      collectExecutableSourceGraph({
        root: ROOT,
        entrySourceFiles: [sourceFile],
        sourceOverrides: new Map([[sourceFile, source]]),
        symbolAware: true,
      }),
    );
  },
);

const taintedObjectFixtureSources = [
  'export function Consumer() { const props = { type: "text" }; const alias = props; alias.type = "date"; return <input {...props} />; }',
  'export function Consumer() { const props = { type: "text" }; (() => { props.type = "date"; })(); return <input {...props} />; }',
  'export function Consumer() { const props = { type: "text" }; Object.assign(props, { type: "date" }); return <input {...props} />; }',
  'export function Consumer(key: string) { const props = { [key]: "date" }; return <input {...props} />; }',
  'export function Consumer() { const props = { get type() { return "date"; } }; return <input {...props} />; }',
] as const;
const taintedObjectImplementations = taintedObjectFixtureSources.map(
  (source, index) => {
    const sourceFile =
      `src/fixtures/governance/tainted-object-${index}.tsx`;
    return detectLocalImplementations(
      collectExecutableSourceGraph({
        root: ROOT,
        entrySourceFiles: [sourceFile],
        sourceOverrides: new Map([[sourceFile, source]]),
        symbolAware: true,
      }),
    );
  },
);

const crossModuleMutationConsumer =
  "src/fixtures/governance/cross-module-mutation-consumer.tsx";
const crossModuleMutationFixtureSources = [
  'export let kind = "text"; kind = "date";',
  'export let kind = "date"; kind = "text";',
  'export const props = { type: "text" }; props.type = "date";',
] as const;
const crossModuleMutationImplementations =
  crossModuleMutationFixtureSources.map((source, index) => {
    const sourceFile =
      `src/fixtures/governance/cross-module-mutation-values-${index}.ts`;
    const consumerSource =
      index === 2
        ? `import { props } from "./cross-module-mutation-values-${index}"; export function Consumer() { return <input {...props} />; }`
        : `import { kind } from "./cross-module-mutation-values-${index}"; export function Consumer() { return <input type={kind} />; }`;
    return detectLocalImplementations(
      collectExecutableSourceGraph({
        root: ROOT,
        entrySourceFiles: [crossModuleMutationConsumer],
        sourceOverrides: new Map([
          [crossModuleMutationConsumer, consumerSource],
          [sourceFile, source],
        ]),
        symbolAware: true,
      }),
    );
  });

const unknownNativePropsFixtureRoot =
  "src/fixtures/governance/unknown-native-props-consumer.tsx";
const unknownNativePropsImplementations = detectLocalImplementations(
  collectExecutableSourceGraph({
    root: ROOT,
    entrySourceFiles: [unknownNativePropsFixtureRoot],
    sourceOverrides: new Map([
      [
        unknownNativePropsFixtureRoot,
        'export function Consumer(props: Record<string, unknown>) { return <><input type={props.kind as string} /><input {...props} /><div role={props.role as string} /><div {...props} /></>; }',
      ],
    ]),
    symbolAware: true,
  }),
);
const unknownComponentPropsFixtureRoot =
  "src/fixtures/governance/unknown-component-props-consumer.tsx";
const unknownComponentPropsImplementations = detectLocalImplementations(
  collectExecutableSourceGraph({
    root: ROOT,
    entrySourceFiles: [unknownComponentPropsFixtureRoot],
    sourceOverrides: new Map([
      [
        unknownComponentPropsFixtureRoot,
        'declare function SharedWidget(props: Record<string, unknown>): unknown; export function Consumer(props: Record<string, unknown>) { return <SharedWidget type={props.kind} role={props.role} {...props} />; }',
      ],
    ]),
    symbolAware: true,
  }),
);
const boundedRoleFixtureRoot =
  "src/fixtures/governance/bounded-role-consumer.tsx";
const boundedRoleImplementations = detectLocalImplementations(
  collectExecutableSourceGraph({
    root: ROOT,
    entrySourceFiles: [boundedRoleFixtureRoot],
    sourceOverrides: new Map([
      [
        boundedRoleFixtureRoot,
        'type Props = { role: "alert" | "status" }; export function Consumer({ role }: Props) { return <div role={role} />; }',
      ],
    ]),
    symbolAware: true,
  }),
);
const knownShapeUnknownValuesFixtureRoot =
  "src/fixtures/governance/known-shape-unknown-values-consumer.tsx";
const knownShapeUnknownValuesImplementations = detectLocalImplementations(
  collectExecutableSourceGraph({
    root: ROOT,
    entrySourceFiles: [knownShapeUnknownValuesFixtureRoot],
    sourceOverrides: new Map([
      [
        knownShapeUnknownValuesFixtureRoot,
        'export function Consumer(name: string, value: unknown) { const shared = { name, defaultValue: value, className: "field" }; return <input {...shared} />; }',
      ],
    ]),
    symbolAware: true,
  }),
);

const feedbackAliasFixtureSources = [
  'export function Consumer() { confirm("fixture"); }',
  'export function Consumer() { globalThis.confirm("fixture"); }',
  'export function Consumer() { self.alert("fixture"); }',
  'export function Consumer() { const ask = window.confirm; ask("fixture"); }',
  'export function Consumer() { window["confirm"]("fixture"); }',
  'export function Consumer() { const { confirm: ask } = window; ask("fixture"); }',
  'export function Consumer() { window.confirm.call(window, "fixture"); }',
  'export function Consumer() { window.confirm.bind(window)("fixture"); }',
  'export function Consumer() { (0, window.confirm)("fixture"); }',
  'export function Consumer() { let ask = () => false; ask = window.confirm; ask("fixture"); }',
  'export function Consumer() { const method = "confirm"; window[method]("fixture"); }',
  'export function Consumer() { const host = window; host.confirm("fixture"); }',
  'export function Consumer() { const feedback = { ask: window.confirm }; feedback.ask("fixture"); }',
  'export function Consumer() { Reflect.apply(window.confirm, window, ["fixture"]); }',
] as const;
const feedbackAliasFixtureImplementations = feedbackAliasFixtureSources.map(
  (source, index) =>
    detectLocalImplementations(
      new Map([
        [
          `src/fixtures/governance/feedback-alias-${index}.ts`,
          parseTypeScriptSource(
            `src/fixtures/governance/feedback-alias-${index}.ts`,
            source,
          ),
        ],
      ]),
    ),
);
const shadowedFeedbackFixtureSources = [
  'function confirm() { return true; } export function Consumer() { confirm(); }',
  'import { confirm } from "./fixture-owner"; export function Consumer() { confirm(); }',
] as const;
const shadowedFeedbackFixtureImplementations =
  shadowedFeedbackFixtureSources.map((source, index) =>
    detectLocalImplementations(
      new Map([
        [
          `src/fixtures/governance/shadowed-feedback-${index}.ts`,
          parseTypeScriptSource(
            `src/fixtures/governance/shadowed-feedback-${index}.ts`,
            source,
          ),
        ],
      ]),
    ),
  );

const voidBindingFixtureRoot =
  "src/fixtures/governance/void-binding-consumer.ts";
const voidBindingOwner = "src/fixtures/governance/void-binding-owner.ts";
const voidBindingOverrides = new Map<string, string>([
  [
    voidBindingFixtureRoot,
    'import { Owner } from "./void-binding-owner"; import * as NS from "./void-binding-owner"; void Owner; void Owner.marker; void NS.Owner; Owner; export const live = true;',
  ],
  [
    voidBindingOwner,
    "export function Owner() { return true; } Owner.marker = true;",
  ],
]);
const voidBindingGraph = collectExecutableSourceGraph({
  root: ROOT,
  entrySourceFiles: [voidBindingFixtureRoot],
  sourceOverrides: voidBindingOverrides,
  symbolAware: true,
});
const voidReferenceBinds = graphUsesExecutableBinding({
  root: ROOT,
  graph: voidBindingGraph,
  bindings: [{ sourceFile: voidBindingOwner, exportNames: ["Owner"] }],
  sourceOverrides: voidBindingOverrides,
});

const localExportStarFixtureRoot =
  "src/fixtures/governance/local-export-star-consumer.tsx";
const localExportStarChild =
  "src/fixtures/governance/local-export-star-child.tsx";
const localExportStarOverrides = new Map<string, string>([
  [
    localExportStarFixtureRoot,
    'import { Child } from "./local-export-star-barrel"; export default function Consumer() { return <Child />; }',
  ],
  [
    "src/fixtures/governance/local-export-star-barrel.ts",
    'export * from "./local-export-star-child";',
  ],
  [
    localExportStarChild,
    "function Child() { return <select />; } export { Child };",
  ],
]);
const localExportStarGraph = collectExecutableSourceGraph({
  root: ROOT,
  entrySourceFiles: [localExportStarFixtureRoot],
  sourceOverrides: localExportStarOverrides,
  symbolAware: true,
});

const destructuredExportStarFixtureRoot =
  "src/fixtures/governance/destructured-export-star-consumer.tsx";
const destructuredExportStarChild =
  "src/fixtures/governance/destructured-export-star-child.tsx";
const destructuredExportStarOverrides = new Map<string, string>([
  [
    destructuredExportStarFixtureRoot,
    'import { Child } from "./destructured-export-star-barrel"; export default function Consumer() { return <Child />; }',
  ],
  [
    "src/fixtures/governance/destructured-export-star-barrel.ts",
    'export * from "./destructured-export-star-child";',
  ],
  [
    destructuredExportStarChild,
    "const source = { Child() { return <select />; } }; export const { Child } = source;",
  ],
]);
const destructuredExportStarGraph = collectExecutableSourceGraph({
  root: ROOT,
  entrySourceFiles: [destructuredExportStarFixtureRoot],
  sourceOverrides: destructuredExportStarOverrides,
  symbolAware: true,
});

const mediaBoundaryFixtureRoot =
  "src/fixtures/governance/media-boundary-consumer.tsx";
const mediaBoundaryFixtureOverrides = new Map<string, string>([
  [
    mediaBoundaryFixtureRoot,
    'import AdminMediaImageField from "../../components/admin/media/AdminMediaImageField"; export default function Consumer() { return <AdminMediaImageField />; }',
  ],
]);
const mediaBoundaryDeclaration = {
  ...formCapabilityFixtureConsumer.declaration,
  decisions: {
    ...formCapabilityFixtureConsumer.declaration.decisions,
    media: {
      state: "adopted",
      rationale: "Fixture adopts the canonical Media owner.",
    },
    modal: {
      state: "not_applicable",
      rationale: "The Media owner's internal modal is not consumer ownership.",
    },
  },
} as AdminConsumerCapabilityAuditDeclaration;
const mediaBoundaryConsumer = formConsumerFixture({
  id: "media-owner-boundary-fixture",
  sourceFile: mediaBoundaryFixtureRoot,
  declaration: mediaBoundaryDeclaration,
});
const mediaBoundaryGraph = consumerOwnershipGraph(
  mediaBoundaryConsumer,
  mediaBoundaryFixtureOverrides,
);
const mediaBoundaryFullGraph = consumerExecutableGraph(
  mediaBoundaryConsumer,
  mediaBoundaryFixtureOverrides,
);
const mediaBoundaryModalSourceReach = graphUsesExecutableBinding({
  root: ROOT,
  graph: mediaBoundaryFullGraph,
  bindings: ADMIN_CURRENT_SHARED_CAPABILITY_SET.modal.executableBindings,
  sourceOverrides: mediaBoundaryFixtureOverrides,
});
const mediaBoundaryFailures = collectConsumerCapabilityAuditFailures(
  mediaBoundaryConsumer,
  "source_proof",
  mediaBoundaryFixtureOverrides,
);

const parallelListboxFixtureRoot =
  "src/fixtures/governance/parallel-listbox-consumer.tsx";
const parallelListboxFixtureOverrides = new Map<string, string>([
  [
    parallelListboxFixtureRoot,
    'import AdminListboxSelect from "../../components/admin/ui/AdminListboxSelect"; export default function Consumer() { return <><AdminListboxSelect value="" onChange={() => {}} options={[]} /><select /></>; }',
  ],
]);
const parallelListboxDeclaration = {
  ...formCapabilityFixtureConsumer.declaration,
  decisions: {
    ...formCapabilityFixtureConsumer.declaration.decisions,
    listbox: {
      state: "adopted",
      rationale: "Fixture declares canonical Listbox adoption.",
    },
  },
} as AdminConsumerCapabilityAuditDeclaration;
const parallelListboxFailures = collectConsumerCapabilityAuditFailures(
  formConsumerFixture({
    id: "parallel-listbox-fixture",
    sourceFile: parallelListboxFixtureRoot,
    declaration: parallelListboxDeclaration,
  }),
  "source_proof",
  parallelListboxFixtureOverrides,
);

const contradictoryClosureBlocker = {
  id: "negative-closure-fixture",
  owner: "fixture_owner",
  evidence: "source_confirmed",
  rationale: "A blocker must keep the derived closure open.",
} as const;
const derivedNegativeClosure = deriveAdminGovernanceClosure([
  contradictoryClosureBlocker,
]);
const closedGovernanceFixtureLedger = deriveAdminGovernanceClosure([]);
const futureInteractionModuleId = "negative-fixture-future-runtime";
const missingInteractionModuleClosureFixture =
  deriveAdminInteractionSystemClosure({
    modules: [
      ...ADMIN_INTERACTION_MODULES,
      { id: futureInteractionModuleId },
    ],
    componentClosures: ADMIN_INTERACTION_MODULES.map((module) => ({
      moduleId: module.id,
      closure: closedGovernanceFixtureLedger,
    })),
  });

const collectionClosureFixtureSurface =
  ADMIN_COLLECTION_SURFACE_ADOPTION.surfaces[0];
if (!collectionClosureFixtureSurface) {
  throw new Error("Collection closure fixture requires a registered surface.");
}
const collectionClosureFixtureCapability = currentSharedCapabilityKeys[0];
if (!collectionClosureFixtureCapability) {
  throw new Error("Collection closure fixture requires a shared capability.");
}
const collectionClosureFixtureBlockers = deriveAdminCollectionClosureBlockers({
  genericAdoptionGaps: ["negative-fixture-generic-gap"],
  surfaces: [
    {
      id: "negative-fixture-collection-consumer",
      capabilityAudit: {
        ...collectionClosureFixtureSurface.capabilityAudit,
        overrides: {
          ...collectionClosureFixtureSurface.capabilityAudit.overrides,
          [collectionClosureFixtureCapability]: {
            state: "missing_adoption",
            rationale:
              "A registered applicable capability without adoption must block closure.",
          },
        },
      } as AdminConsumerCapabilityAuditDeclaration,
    },
  ],
});
const derivedCollectionClosureBlockers =
  deriveAdminCollectionClosureBlockers(ADMIN_COLLECTION_SURFACE_ADOPTION);

check(
  "Current Shared Capability Set is the single dynamic source for audit axes, owners, applicability ownership, and executable binding proof",
  currentSharedCapabilityKeys.length > 0 &&
    capabilitySetDefinitionFailures.length === 0,
);
check(
  "a future shared capability automatically enters every consumer audit without a fixed count or audit branch",
  futureSharedCapabilityKeysFixture.length ===
    currentSharedCapabilityKeys.length + 1 &&
    futureSharedCapabilityKeysFixture.includes(
      FUTURE_SHARED_CAPABILITY_FIXTURE,
    ) &&
    futureConsumerAuditProjectionFixtures.every(
      ({ decisions }) =>
        Object.hasOwn(decisions, FUTURE_SHARED_CAPABILITY_FIXTURE) &&
        Object.keys(decisions).length ===
          futureSharedCapabilityKeysFixture.length,
    ),
);
check(
  "Approved Exception verification fails closed unless Scope, Approving Owner, Evidence, and Rationale are present",
  collectConsumerCapabilityAuditFailures(
    invalidApprovedExceptionConsumer,
    "applicability",
  ).includes("confirmation:invalid_approved_exception_contract"),
);
check(
  "Form capability exceptions declare lower-level adoption, known debt, review trigger, and closure impact",
  formExceptionContractFailures.length === 0,
);
check(
  "only explicit manifest declarations can approve a capability exception",
  approvedExceptionDeclarationFailures.length === 0 &&
    !read("scripts/verify-admin-row-actions-capability.mts").includes(
      ["resolveExisting", "ConsumerException"].join(""),
    ),
);
check(
  "column preference settlement commits success and rolls back only the latest failed optimistic request",
  sameOrderedValues(successfulPreferenceSettlement.committedColumns, [
    "name",
    "status",
  ]) &&
    successfulPreferenceSettlement.rollbackColumns === null &&
    sameOrderedValues(latestFailedPreferenceSettlement.committedColumns, [
      "name",
    ]) &&
    sameOrderedValues(latestFailedPreferenceSettlement.rollbackColumns ?? [], [
      "name",
    ]) &&
    sameOrderedValues(supersededFailedPreferenceSettlement.committedColumns, [
      "name",
    ]) &&
    supersededFailedPreferenceSettlement.rollbackColumns === null,
);
check(
  "shared column preference UI owns optimistic rollback without refresh reconciliation",
  read("src/components/admin/ui/AdminColumnVisibilityMenu.tsx").includes(
    "settleAdminColumnPreferenceSave",
  ) &&
    !read("src/components/admin/ui/AdminColumnVisibilityMenu.tsx").includes(
      "onPersisted",
    ) &&
    !read("src/components/admin/entity-list/AdminEntityList.tsx").includes(
      "router.refresh()",
    ),
);
check(
  "Listbox adoption has no native or retired parallel Admin select owner",
  rawListboxConsumerSources.length === 0 &&
    !existsSync(join(ROOT, "src/components/admin/ui/AdminSelect.tsx")) &&
    !read("src/components/admin/ui/index.ts").includes("AdminSelect"),
);
check(
  "boolean and selection controls render raw checkboxes only inside their shared owners",
  rawBooleanControlConsumerSources.length === 0,
);
check(
  "a truthfully declared missing adoption remains explicit without becoming a false Source Proof failure",
  resolveConsumerCapabilityAudit(missingAdoptionConsumer).confirmation.state ===
    "missing_adoption" &&
    !collectConsumerCapabilityAuditFailures(
      missingAdoptionConsumer,
      "source_proof",
    ).includes("confirmation:missing_adoption"),
);
check(
  "local and parallel implementation detection is AST-based and projected from typed capability metadata",
  detectLocalImplementations(localImplementationFixture).has("window_confirm"),
);
check(
  "Collection closure is derived from current consumer decisions and keeps generic plus missing-adoption evidence open",
  ADMIN_COLLECTION_GLOBAL_CLOSURE_BLOCKERS ===
    ADMIN_COLLECTION_SURFACE_ADOPTION.globalClosureBlockers &&
    sameValueSet(
      derivedCollectionClosureBlockers.map((blocker) => blocker.id),
      ADMIN_COLLECTION_GLOBAL_CLOSURE_BLOCKERS.map((blocker) => blocker.id),
    ) &&
    collectionClosureFixtureBlockers.some((blocker) =>
      blocker.id.startsWith("collection-generic-adoption:"),
    ) &&
    collectionClosureFixtureBlockers.some((blocker) =>
      blocker.id.startsWith("collection-missing-adoption:"),
    ) &&
    !deriveAdminGovernanceClosure(collectionClosureFixtureBlockers)
      .globalClosed,
);
check(
  "full transitive executable proof follows re-exports and indirect descendants while excluding type-only and dead imports",
  transitiveFixtureGraph.has("src/fixtures/governance/barrel.ts") &&
    transitiveFixtureGraph.has("src/fixtures/governance/child.tsx") &&
    transitiveFixtureGraph.has(
      "src/components/admin/ui/AdminFormSwitch.tsx",
    ) &&
    !transitiveFixtureGraph.has("src/fixtures/governance/dead-type.ts") &&
    !transitiveFixtureGraph.has("src/fixtures/governance/dead-runtime.ts"),
);
check(
  "symbol-aware executable proof follows export-star re-exports",
  exportStarFixtureGraph.has(
    "src/fixtures/governance/export-star-child.tsx",
  ) && detectLocalImplementations(exportStarFixtureGraph).has("native_select"),
);
check(
  "symbol-aware executable proof preserves bare side-effect imports",
  sideEffectFixtureGraph.has(
    "src/fixtures/governance/side-effect-runtime.ts",
  ) && detectLocalImplementations(sideEffectFixtureGraph).has("window_alert"),
);
check(
  "a shadowing lexical binding does not make an unused import executable",
  !shadowedImportFixtureGraph.has(
    "src/fixtures/governance/shadowed-import-dead.ts",
  ),
);
check(
  "namespace imports traverse only referenced exported members",
  namespaceFixtureGraph.has("src/fixtures/governance/namespace-live.ts") &&
    !namespaceFixtureGraph.has("src/fixtures/governance/namespace-dead.tsx") &&
    !detectLocalImplementations(namespaceFixtureGraph).has("native_select"),
);
check(
  "type-only re-exports neither traverse nor bind their imported runtime symbol",
  !typeOnlyReExportGraph.has(typeOnlyReExportOwner) &&
    !typeOnlyReExportBinds,
);
check(
  "namespace-import member use resolves the matching executable owner binding",
  namespaceBindingGraph.has(namespaceBindingOwner) &&
    namespaceMemberBinds &&
    !detectLocalImplementations(namespaceBindingGraph).has("native_select") &&
    namespaceSelectionVariantResults.every(
      (result) =>
        result.reachesOwner && result.binds && !result.leaksUnused,
    ),
);
check(
  "class extends expressions retain runtime traversal and executable binding proof",
  extendsFixtureGraph.has(extendsFixtureOwner) && extendsBindingIsExecutable,
);
check(
  "selected dependencies retain executable module-initialization side effects",
  selectedSideEffectGraph.has(selectedSideEffectDependency) &&
    detectLocalImplementations(selectedSideEffectGraph).has("window_alert") &&
    classStaticSideEffectGraph.has(classStaticSideEffectDependency) &&
    detectLocalImplementations(classStaticSideEffectGraph).has("window_alert") &&
    [
      "StaticHidden",
      "ExtendsHidden",
      "ComputedHidden",
      "EnumHidden",
      "DecoratedHidden",
    ].every((name) => selectedClassSideEffectSource.includes(name)),
);
check(
  "dynamic imports traverse their executable descendant graph and resolve the requested binding",
  dynamicImportFixtureGraph.has(dynamicImportFixtureChild) &&
    detectLocalImplementations(dynamicImportFixtureGraph).has("native_dialog") &&
    !detectLocalImplementations(dynamicImportFixtureGraph).has("native_select") &&
    dynamicImportFixtureBinds &&
    dynamicNamespaceFixtureGraph.has(dynamicImportFixtureChild) &&
    dynamicNamespaceFixtureBinds &&
    dynamicPromiseNamespaceGraph.has(dynamicImportFixtureChild) &&
    dynamicPromiseNamespaceBinds &&
    dynamicAliasSelectionGraph.has(dynamicAliasSelectionOwner) &&
    dynamicAliasSelectionBinds &&
    !detectLocalImplementations(dynamicAliasSelectionGraph).has(
      "native_select",
    ) &&
    nonliteralDynamicVariantResults.every(
      (result) => result.reachesOwner && result.binds,
    ) &&
    unresolvedDynamicImportFailedClosed,
);
verifyFixedCachedUrlImportGraph();
verifyActualFixtureCacheImport();
verifyOpaqueWebpackEntryGraph();
check(
  "dead aliases, uncalled functions, and statically false branches do not satisfy executable Source Proof",
  deadBindingGraph.has(deadBindingOwner) &&
    !deadBindingBinds &&
    deadBindingVariantResults.every(
      (result) => result.reachesOwner && !result.binds,
    ),
);
check(
  "an externally consumed requested export follows its whole-value owner alias without reviving dead exported proof tokens",
  requestedAliasGraph.has(requestedAliasBridge) &&
    requestedAliasGraph.has(requestedAliasOwner) &&
    requestedAliasBinds &&
    detectLocalImplementations(requestedAliasGraph).has("native_select"),
);
check(
  "a requested export slice does not promote an unused named binding that shares a live import declaration",
  mixedImportSliceGraph.has(mixedImportSliceBridge) &&
    mixedImportSliceGraph.has(mixedImportSliceOwner) &&
    !mixedImportSliceLeaksUnusedNamedBinding &&
    !detectLocalImplementations(mixedImportSliceGraph).has("native_select"),
);
check(
  "runtime TypeScript namespaces retain selected exports and module-initialization effects",
  typescriptNamespaceGraph.has(typescriptNamespaceOwner) &&
    typescriptNamespaceBinds &&
    detectLocalImplementations(typescriptNamespaceGraph).has("window_alert"),
);
check(
  "namespace re-exports traverse and resolve only the requested member binding",
  namespaceReExportGraph.has(namespaceReExportBarrel) &&
    namespaceReExportGraph.has(namespaceReExportOwner) &&
    namespaceReExportBinds &&
    !detectLocalImplementations(namespaceReExportGraph).has("native_select") &&
    namespaceAliasStarGraph.has(namespaceAliasStarOwner) &&
    namespaceAliasStarBinds &&
    !detectLocalImplementations(namespaceAliasStarGraph).has("native_select"),
);
check(
  "computed and spread JSX attributes retain native primitive detection",
  computedPrimitiveImplementations.has("native_date_input") &&
    computedPrimitiveImplementations.has("native_file_input") &&
    computedPrimitiveImplementations.has("native_checkbox") &&
    computedPrimitiveImplementations.has("native_switch") &&
    computedPrimitiveImplementations.has("native_select") &&
    computedPrimitiveImplementations.has("native_dialog") &&
    computedPrimitiveImplementations.has("local_scrollbar_style") &&
    intrinsicAliasImplementations.has("native_select") &&
    intrinsicAliasImplementations.has("native_dialog") &&
    intrinsicAliasImplementations.has("native_date_input") &&
    destructuredPrimitiveImplementations.has("native_date_input") &&
    destructuredPrimitiveImplementations.has("native_search_input") &&
    destructuredPrimitiveImplementations.has("native_dialog") &&
    destructuredPrimitiveImplementations.has("native_select") &&
    namespacePrimitiveImplementations.has("native_date_input") &&
    namespacePrimitiveImplementations.has("native_dialog") &&
    namespacePrimitiveImplementations.has("native_select") &&
    !shadowedPrimitiveImplementations.has("native_date_input") &&
    mutatedToDateImplementations.has("native_date_input") &&
    !mutatedToTextImplementations.has("native_date_input") &&
    reboundObjectImplementations[0]?.has("native_date_input") &&
    !reboundObjectImplementations[1]?.has("native_date_input") &&
    taintedObjectImplementations.every((implementations) =>
      implementations.has("native_date_input"),
    ) &&
    crossModuleMutationImplementations[0]?.has("native_date_input") &&
    !crossModuleMutationImplementations[1]?.has("native_date_input") &&
    crossModuleMutationImplementations[2]?.has("native_date_input"),
);
check(
  "unresolved governed native attributes fail closed without treating component props as native implementations",
  unknownNativePropsImplementations.has("native_search_input") &&
    unknownNativePropsImplementations.has("native_date_input") &&
    unknownNativePropsImplementations.has("native_file_input") &&
    unknownNativePropsImplementations.has("native_checkbox") &&
    unknownNativePropsImplementations.has("native_switch") &&
    unknownNativePropsImplementations.has("native_dialog") &&
    unknownNativePropsImplementations.has("native_select") &&
    unknownComponentPropsImplementations.size === 0 &&
    boundedRoleImplementations.size === 0 &&
    knownShapeUnknownValuesImplementations.size === 0,
);
check(
  "native confirm and alert detection covers global objects and aliases while excluding shadowed globals",
  feedbackAliasFixtureImplementations[0]?.has("window_confirm") &&
    feedbackAliasFixtureImplementations[1]?.has("window_confirm") &&
    feedbackAliasFixtureImplementations[2]?.has("window_alert") &&
    feedbackAliasFixtureImplementations.slice(3).every((implementations) =>
      implementations.has("window_confirm"),
    ) &&
    shadowedFeedbackFixtureImplementations.every(
      (implementations) => !implementations.has("window_confirm"),
    ),
);
check(
  "void, member-only void, namespace void, and naked tokens do not satisfy executable Source Proof",
  voidBindingGraph.has(voidBindingOwner) && !voidReferenceBinds,
);
check(
  "export-star traversal resolves a local declaration exported through a local export list",
  localExportStarGraph.has(localExportStarChild) &&
    detectLocalImplementations(localExportStarGraph).has("native_select"),
);
check(
  "export-star traversal resolves a destructured exported const and its selected declaration dependencies",
  destructuredExportStarGraph.has(destructuredExportStarChild) &&
    detectLocalImplementations(destructuredExportStarGraph).has("native_select"),
);
check(
  "not_applicable fails closed when a canonical capability is used by an indirect descendant instead of a registered root",
  hiddenDescendantFailures.includes("switch:hidden_adoption") &&
    hiddenDescendantFailures.includes("date_picker:local_implementation"),
);
check(
  "whole consumer audit follows changed and restored native controls without losing independent hidden adoption",
  changedDescendantFailures.includes("switch:hidden_adoption") &&
    sameOrderedValues(
      changedDescendantFailures,
      hiddenDescendantFailures.filter((failure) => failure !== "date_picker:local_implementation"),
    ) &&
    sameOrderedValues(restoredDescendantFailures, hiddenDescendantFailures),
);
check(
  "Collection capability proof traverses both page and presentation roots and rejects a hidden or parallel owner in a page descendant",
  collectionPageFixtureGraph.has(collectionPageFixtureRoot) &&
    collectionPageFixtureGraph.has(collectionPresentationFixtureRoot) &&
    collectionPageFixtureGraph.has(collectionPageChildFixture) &&
    collectionPageFixtureFailures.includes("listbox:hidden_adoption") &&
    collectionPageFixtureFailures.includes("listbox:parallel_implementation"),
);
check(
  "not_applicable rejects direct executable use of every registered-owner capability without attributing canonical-owner internals",
  registeredOwnerHiddenFailures.includes("feedback:hidden_adoption") &&
    !mediaBoundaryFailures.includes("modal:hidden_adoption"),
);
check(
  "canonical owner descendants remain visible to full Source Proof without becoming consumer-owned hidden or parallel implementations",
  mediaBoundaryFullGraph.has("src/components/admin/VenesiaModal.tsx") &&
    mediaBoundaryModalSourceReach &&
  mediaBoundaryGraph.has(
    "src/components/admin/media/AdminMediaImageField.tsx",
  ) &&
    !mediaBoundaryGraph.has("src/components/admin/VenesiaModal.tsx") &&
    !mediaBoundaryFailures.includes("media:missing_source_proof") &&
    !mediaBoundaryFailures.includes("modal:hidden_adoption") &&
    !mediaBoundaryFailures.includes("modal:local_implementation") &&
    !mediaBoundaryFailures.includes("modal:parallel_implementation"),
);
check(
  "consumer-owned graph rejects a local Listbox implementation even beside the canonical owner",
  parallelListboxFailures.includes("listbox:parallel_implementation"),
);
check(
  "derived governance closure cannot report globalClosed while any blocker remains",
  derivedNegativeClosure.globalClosed === false &&
    derivedNegativeClosure.globalClosureBlockers.length === 1 &&
    !closureStateIsConsistent(true, [contradictoryClosureBlocker]),
);
check(
  "Admin transport inventory is discovered from route handlers and covered exactly once as nested consumers",
  discoveredAdminTransportConsumers.length > 0 &&
    adminTransportCoverageFailures.length === 0,
);
check(
  "grouped Collection surfaces project each route-level capability declaration into the audit and cannot hide it behind an aggregate claim",
  sameValueSet(
    auditedCollectionCapabilityConsumerIds,
    expectedCollectionCapabilityConsumerIds,
  ) &&
    groupedCollectionNegativeRecords.length === 1 &&
    groupedCollectionNegativeFailures.includes("listbox:hidden_adoption"),
);
check(
  "dropping Topics Search GET from nested transport coverage fails closed",
  topicsSearchTransport !== undefined &&
    collectAdminTransportCoverageFailures(
      discoveredAdminTransportConsumers,
      topicsSearchOmissionFixture,
    ).includes("/admin/content/topics/search#GET:unregistered_handler"),
);
check(
  "Topics Search transport proof requires executable GET request-path evidence beyond caller reachability",
  topicsSearchMissingRequestFailures.includes(
    "/admin/content/topics/search#GET:missing_request_evidence",
  ) &&
    !topicsSearchMissingRequestFailures.includes(
      "/admin/content/topics/search#GET:caller_not_reachable",
    ),
);
check(
  "a newly discovered Next route.js or route.ts Admin handler without manifest registration fails closed",
  collectAdminTransportCoverageFailures(
    unregisteredTransportFixture,
    ADMIN_COLLECTION_SURFACE_ADOPTION.surfaces,
  ).includes("/admin/fixtures/unregistered-transport#GET:unregistered_handler"),
);

check(
  "every registered Admin consumer completes Capability Applicability across the canonical capability axes",
  consumerCapabilityAuditRecords.length > 0 &&
    capabilityApplicabilityFailures.length === 0,
);
check(
  "every adopted Admin consumer capability has canonical Source Proof with no local or parallel rendering",
  capabilitySourceProofFailures.length === 0,
);

for (const [id, sourceFile] of Object.entries(paths)) {
  check(`${id} canonical source exists`, existsSync(join(ROOT, sourceFile)));
}

const registryEntities = extractRegistryEntities(paths.registry);
const manifestEntries = ADMIN_ROW_ACTIONS_CAPABILITY_ADOPTION.entities;
const manifestEntities = manifestEntries.map((entry) => entry.entity);
const manifestEntitySet = new Set<string>(manifestEntities);
const sharedCapabilitiesModule = ADMIN_INTERACTION_MODULES.find(
  (module) => module.id === "shared_capabilities",
);

check(
  "Shared Capabilities inventory registers the Row Actions contract and renderer",
  [paths.capability, paths.renderer].every((sourceFile) =>
    sharedCapabilitiesModule?.sourceFiles.includes(sourceFile),
  ),
);
check(
  "Admin Interaction System publishes a fail-closed adoption state",
  sameValueSet(
    Object.keys(ADMIN_INTERACTION_SYSTEM_CLOSURE.components),
    ADMIN_INTERACTION_MODULES.map((module) => module.id),
  ) &&
  ADMIN_INTERACTION_SYSTEM_CLOSURE.globalClosed ===
    Object.values(ADMIN_INTERACTION_SYSTEM_CLOSURE.components).every(
      (component) => component.globalClosed,
    ) &&
  ADMIN_INTERACTION_SYSTEM_CLOSURE.globalClosureBlockers.length ===
    Object.values(ADMIN_INTERACTION_SYSTEM_CLOSURE.components).reduce(
      (total, component) =>
        total + component.globalClosureBlockers.length,
      0,
    ) &&
    ADMIN_INTERACTION_SYSTEM_CLOSURE.components.collection_runtime
      ?.globalClosed ===
      ADMIN_COLLECTION_SURFACE_ADOPTION.globalClosed &&
    ADMIN_INTERACTION_SYSTEM_CLOSURE.components.form_runtime?.globalClosed ===
      ADMIN_FORM_SYSTEM_CLOSURE.globalClosed &&
    ADMIN_INTERACTION_SYSTEM_CLOSURE.components.shared_capabilities
      ?.globalClosureBlockers.length ===
      ADMIN_ROW_ACTIONS_CAPABILITY_ADOPTION.globalClosureBlockers.length +
        ADMIN_ENTITY_PREVIEW_CAPABILITY_CLOSURE.globalClosureBlockers.length &&
    closureStateIsConsistent(
      ADMIN_INTERACTION_SYSTEM_CLOSURE.globalClosed,
      ADMIN_INTERACTION_SYSTEM_CLOSURE.globalClosureBlockers,
    ),
);
check(
  "Shared Capabilities closure composes Row Actions and Entity Preview without treating Source Proof as behavior",
  ADMIN_ENTITY_PREVIEW_CAPABILITY_CLOSURE.globalClosed === false &&
    ADMIN_ENTITY_PREVIEW_CAPABILITY_CLOSURE.proofBoundaries.source ===
      "source_and_executable_reachability" &&
    ADMIN_ENTITY_PREVIEW_CAPABILITY_CLOSURE.proofBoundaries.behavior ===
      "source_proven_only" &&
    ADMIN_INTERACTION_SYSTEM_CLOSURE.components.shared_capabilities
      ?.globalClosed === false,
);
check(
  "an inventoried Admin Interaction module without one complete closure ledger fails the umbrella closed",
  missingInteractionModuleClosureFixture.globalClosed === false &&
    Object.keys(missingInteractionModuleClosureFixture.components).includes(
      futureInteractionModuleId,
    ) &&
    missingInteractionModuleClosureFixture.globalClosureBlockers.some(
      (blocker) =>
        blocker.id ===
        `module:${futureInteractionModuleId}:module-closure-ledger:${futureInteractionModuleId}:missing`,
    ),
);

check("Data, Feedback and Confirmation each have one scoped ledger without promoting isolated owner proof into domain closure",
  new Set(ADMIN_SCOPED_RUNTIME_CLOSURES.map(entry => entry.moduleId)).size === ADMIN_SCOPED_RUNTIME_CLOSURES.length &&
  ADMIN_SCOPED_RUNTIME_CLOSURES.every(entry => !entry.closure.globalClosed && entry.closure.behaviorProof.state === "behavior_verified" && entry.closure.globalClosureBlockers.length > 0));
for (const entry of ADMIN_ENTITY_PREVIEW_CAPABILITY_ADOPTION) {
  const graph = collectExecutableSourceGraph({root: ROOT, entrySourceFiles: [entry.consumerSourceFile], symbolAware: true});
  check(`${entry.id} binds the canonical Entity Preview resolver from its consumer entrypoint`, graphUsesExecutableBinding({
    root: ROOT, graph, bindings: [{sourceFile: "src/lib/admin/interaction-system/entity-preview-capability.ts", exportNames: ["resolveAdminEntityPreviewActions"]}],
  }));
}

check(
  "Entity List registry and manifest contain the same generic Data Runtime adopters",
  sameValueSet(registryEntities, declaredDataRegistryEntities) &&
    new Set(declaredDataRegistryEntities).size ===
      declaredDataRegistryEntities.length,
);
check(
  "Row Actions adoption ledger covers only generic collections with row commands",
  sameValueSet(manifestEntities, expectedRowActionEntities) &&
    manifestEntities.every((entity) =>
      new Set<string>(registryEntities).has(entity),
    ),
);
check(
  "Row Actions adoption ledger entity IDs are unique",
  new Set(manifestEntities).size === manifestEntities.length,
);
check(
  "Row Actions Source Proof remains distinct from unregistered behavioral closure evidence",
  ADMIN_ROW_ACTIONS_CAPABILITY_ADOPTION.proofBoundaries.source ===
    "source_and_executable_reachability" &&
    ADMIN_ROW_ACTIONS_CAPABILITY_ADOPTION.proofBoundaries.behavior ===
      "source_proven_only" &&
    ADMIN_ROW_ACTIONS_CAPABILITY_ADOPTION.globalClosed === false &&
    ADMIN_ROW_ACTIONS_CAPABILITY_ADOPTION.globalClosureBlockers.some(
      (blocker) =>
        blocker.id ===
          "row-actions-behavior:authenticated-interaction-proof" &&
        blocker.evidence === "source_proven_only",
    ),
);
check(
  "none of the generic collections claims Manual Order support",
  manifestEntries.every((entry) => entry.manualOrder === false),
);

check(
  "primary row-action order is Edit, Preview, More",
  sameOrderedValues(ADMIN_ROW_ACTION_PRIMARY_ORDER, expectedPrimaryOrder) &&
    sameOrderedValues(
      ADMIN_ROW_ACTIONS_CAPABILITY_ADOPTION.canonicalOrders.primary,
      expectedPrimaryOrder,
    ),
);
check(
  "More order is Information, Copy Public Link, Visibility, Featured, Duplicate, Archive, Delete",
  sameOrderedValues(ADMIN_ROW_ACTION_MORE_ORDER, expectedMoreOrder) &&
    sameOrderedValues(
      ADMIN_ROW_ACTIONS_CAPABILITY_ADOPTION.canonicalOrders.more,
      expectedMoreOrder,
    ),
);

const dataGridSource = read(paths.dataGrid);
const rendererSource = read(paths.renderer);
check(
  "DataGrid primitive publishes the same fixed primary order",
  /actionOrder:\s*\[\s*["']edit["']\s*,\s*["']preview["']\s*,\s*["']more["']\s*\]/m.test(
    dataGridSource,
  ),
);
check(
  "shared renderer resolves More items only through the canonical order",
  rendererSource.includes("ADMIN_ROW_ACTION_MORE_ORDER.map") &&
    rendererSource.includes('label: "نسخ الرابط العام"') &&
    dataGridSource.includes('| "copy-link"'),
);
check(
  "More uses the existing floating-layer infrastructure with viewport collision",
  rendererSource.includes("useAdminFloatingLayer") &&
    rendererSource.includes("useAdminFloatingMenuPosition") &&
    rendererSource.includes("createPortal(") &&
    rendererSource.includes("max-w-[calc(100vw-24px)]") &&
    rendererSource.includes('dir="rtl"'),
);
check(
  "More exposes the shared keyboard and focus contract",
  ["ArrowDown", "ArrowUp", "Home", "End", "Escape", "Tab"].every((key) =>
    rendererSource.includes(`"${key}"`),
  ) &&
    rendererSource.includes("event.shiftKey") &&
    rendererSource.includes("focusAdjacentToTrigger") &&
    rendererSource.includes("const wrapped = backwards") &&
    rendererSource.includes("next ?? wrapped ?? fallback") &&
    rendererSource.includes("focus-visible:outline"),
);
check(
  "More focuses its requested enabled item during layout without a cancellable frame race",
  rendererSource.includes("type PanelFocusIntent") &&
    rendererSource.includes("useLayoutEffect(() => {") &&
    rendererSource.includes(
      "const focusIntent = panelFocusIntentRef.current",
    ) &&
    rendererSource.includes("document.activeElement === focusTarget") &&
    rendererSource.includes("panelFocusIntentRef.current = null") &&
    !rendererSource.includes("focusMenuOnOpenRef"),
);
check(
  "new Row Actions focus sessions supersede stale restoration callbacks across rows and unmount",
  rendererSource.includes("type ResolvedFocusRestoreHandle") &&
    rendererSource.includes("let activeResolvedFocusRestore") &&
    rendererSource.includes("function cancelPendingResolvedFocus") &&
    rendererSource.includes("activeResolvedFocusRestore !== handle") &&
    rendererSource.includes("focusRestoreHandleRef.current") &&
    /function openWithFocus[\s\S]{0,500}cancelPendingResolvedFocus\(\);[\s\S]{0,500}setIsOpen\(true\)/.test(
      rendererSource,
    ) &&
    rendererSource.includes("window.cancelAnimationFrame") &&
    rendererSource.includes(
      "const pendingRestore = focusRestoreHandleRef.current",
    ) &&
    rendererSource.includes("pendingRestore?.isPending()") &&
    rendererSource.includes("pendingRestore?.cancel()") &&
    rendererSource.includes("activeElement !== document.body") &&
    rendererSource.includes(
      "const immediateFocusTarget = resolveReturnFocus()",
    ),
);
check(
  "Information focus and return use explicit targets with a visible title fallback",
  rendererSource.includes('"information-panel"') &&
    rendererSource.includes('"information-menu-item"') &&
    rendererSource.includes("informationBackRef.current") &&
    rendererSource.includes("informationTitleRef.current") &&
    rendererSource.includes('data-admin-row-actions-information-title=""') &&
    rendererSource.includes("tabIndex={-1}") &&
    rendererSource.includes(
      '[data-admin-row-action-menu-item="information"]:not([aria-disabled="true"])',
    ),
);
check(
  "Escape, outside close, and removed-row cleanup share a visible non-body focus resolver",
  rendererSource.includes("const createReturnFocusResolver = useCallback") &&
    rendererSource.includes("closeAndReturnFocus();") &&
    rendererSource.includes(
      "const immediateFocusTarget = resolveReturnFocus()",
    ) &&
    rendererSource.includes("restoreResolvedFocus(resolveReturnFocus)") &&
    rendererSource.includes("firstVisibleMore") &&
    rendererSource.includes("isVisibleFocusTarget(surface)") &&
    rendererSource.includes("const needsImmediateFallback") &&
    rendererSource.includes("if (!needsImmediateFallback) return") &&
    !rendererSource.includes("document.body.focus"),
);
check(
  "shared presentation exposes disabled and pending semantics",
  rendererSource.includes("aria-disabled={!enabled}") &&
    rendererSource.includes("aria-busy={target.pending || undefined}") &&
    rendererSource.includes("data-admin-row-action-state") &&
    rendererSource.includes("disabled={!enabled}"),
);
check(
  "More remains a menu trigger while pending stays scoped to its target command",
  rendererSource.includes("const menuItems = resolveMenuItems(capability)") &&
    !rendererSource.includes("const morePending") &&
    !/action="more"[\s\S]{0,500}pending=\{/u.test(rendererSource),
);

for (const entry of manifestEntries) {
  check(
    `${entry.entity} declares its consumer boundary in its governed source inventory`,
    entry.sourceFiles.some(
      (sourceFile) => sourceFile === entry.consumerSourceFile,
    ),
  );
  check(
    `${entry.entity} relevant sources all exist`,
    entry.sourceFiles.length >= (entry.auditedActions.length > 0 ? 3 : 1) &&
      entry.sourceFiles.every((sourceFile) =>
        existsSync(join(ROOT, sourceFile)),
      ),
  );

  const consumer = read(entry.consumerSourceFile);
  check(
    `${entry.entity} imports and renders the shared Row Actions capability`,
    consumer.includes("AdminDataGridRowActions") &&
      /<AdminDataGridRowActions\b/.test(consumer),
  );
  check(
    `${entry.entity} declares every governed action exactly once`,
    sameValueSet(Object.keys(entry.actions), governedActionOrder),
  );
  const staticHiddenActions = governedActionOrder.filter((action) =>
    new RegExp(
      `\\b${action}\\s*:\\s*\\{\\s*access\\s*:\\s*["']hidden["']\\s*\\}`,
      "m",
    ).test(consumer),
  );
  const manifestHiddenActions = governedActionOrder.filter(
    (action) => entry.actions[action] === "hidden",
  );
  check(
    `${entry.entity} manifest matches its statically hidden actions`,
    sameValueSet(staticHiddenActions, manifestHiddenActions),
  );
  check(
    `${entry.entity} delegates to the existing shared owners`,
    entry.owners.presentation ===
      ADMIN_ROW_ACTIONS_EXISTING_OWNERS.presentation &&
      entry.owners.data === ADMIN_ROW_ACTIONS_EXISTING_OWNERS.data &&
      entry.owners.feedback === ADMIN_ROW_ACTIONS_EXISTING_OWNERS.feedback &&
      entry.owners.confirmation ===
        ADMIN_ROW_ACTIONS_EXISTING_OWNERS.confirmation &&
      entry.owners.audit === ADMIN_ROW_ACTIONS_EXISTING_OWNERS.audit,
  );

  const supportedMutations = mutatingActions.filter(
    (action) => entry.actions[action] !== "hidden",
  );
  check(
    `${entry.entity} declares Audit ownership for every supported mutation`,
    sameValueSet(entry.auditedActions, supportedMutations),
  );

  const supportedDangerousActions = dangerousActions.filter(
    (action) => entry.actions[action] !== "hidden",
  );
  check(
    `${entry.entity} declares Confirmation ownership for every dangerous action`,
    sameValueSet(entry.confirmationActions, supportedDangerousActions),
  );

  const relevantSource = entry.sourceFiles.map(read).join("\n");
  const sharedConfirmationDeclaration =
    /confirmation\s*:\s*\{[\s\S]{0,240}?mode\s*:\s*["']shared["']/.test(
      consumer,
    );
  const delegatedConfirmationDeclaration =
    /confirmation\s*:\s*\{[\s\S]{0,240}?mode\s*:\s*["']delegated["'][\s\S]{0,240}?owner\s*:\s*["']confirmation_runtime["']/.test(
      consumer,
    );
  if (supportedMutations.length > 0) {
    const retainsServerAuditIntegration =
      relevantSource.includes("recordCmsAdminAudit") ||
      relevantSource.includes("recordAdminAuditEvent");
    check(
      `${entry.entity} retains server-side Audit integration in its domain sources`,
      retainsServerAuditIntegration,
    );
    check(
      `${entry.entity} keeps action-targeted pending with its declared Data owner`,
      relevantSource.includes("useAdminEntityInstantMutation") &&
        relevantSource.includes("instant.getRowInteraction") &&
        consumer.includes("interaction.pendingAction") &&
        !consumer.includes("interaction.isBlocked"),
    );
  }
  if (supportedDangerousActions.length > 0) {
    check(
      `${entry.entity} uses the shared Confirmation owner and no native confirm`,
      (sharedConfirmationDeclaration || delegatedConfirmationDeclaration) &&
        !relevantSource.includes("window.confirm"),
    );
  }
  if (entry.actions.delete === "adopted") {
    check(
      `${entry.entity} rejects failed shared-confirmation commands after publishing feedback`,
      consumer.includes("if (!result.ok) throw") || consumer.includes("throw "),
    );
  }
}

const ownerSourceFiles = Object.values(
  ADMIN_ROW_ACTIONS_CAPABILITY_ADOPTION.ownerSourceFiles,
).flat();
check(
  "all declared Row Actions owner sources exist",
  ownerSourceFiles.every((sourceFile) => existsSync(join(ROOT, sourceFile))),
);
check(
  "owner source declarations are unique within each responsibility",
  Object.values(ADMIN_ROW_ACTIONS_CAPABILITY_ADOPTION.ownerSourceFiles).every(
    (sourceFiles) => new Set(sourceFiles).size === sourceFiles.length,
  ),
);

const topicsSource = read(paths.topics);
check(
  "Topics row path has no local mutation transition or refresh owner",
  !topicsSource.includes("useTransition") &&
    !topicsSource.includes("pendingRef") &&
    !/\brouter\s*\.\s*refresh\s*\(/.test(topicsSource),
);

const pagesSource = read(paths.pages);
check(
  "Pages has no local AdminNotice feedback owner",
  !/<AdminNotice\b|\buseAdminFeedback\b|\bsetFeedback\b/.test(pagesSource),
);
check(
  "Pages duplicate is not a direct server-action form",
  !/\baction\s*=\s*\{\s*duplicatePage\s*\}/.test(pagesSource),
);

const sharedCoreSource = [
  read(paths.capability),
  rendererSource,
  dataGridSource,
].join("\n");
const entityLiteralPattern =
  /["'`](?:topics|categories|series|pages|projects|redirects)["'`]/i;
const entityRoutePattern =
  /\/(?:admin\/content|admin\/pages-blocks|admin\/projects|topics|projects)(?:\/|\?|["'`])/i;
check(
  "shared Row Actions core contains no registered-entity hardcoding",
  !entityLiteralPattern.test(sharedCoreSource) &&
    !entityRoutePattern.test(sharedCoreSource),
);

const capabilityAndRendererSource = [
  read(paths.capability),
  rendererSource,
].join("\n");
check(
  "shared capability owns no mutation, feedback, or audit runtime and delegates confirmation",
  !capabilityAndRendererSource.includes("useAdminEntityInstantMutation") &&
    !capabilityAndRendererSource.includes("recordCmsAdminAudit") &&
    !capabilityAndRendererSource.includes("AdminFeedbackProvider") &&
    rendererSource.includes("AdminConfirmDialog") &&
    !capabilityAndRendererSource.includes("window.confirm") &&
    !/<form\b/.test(capabilityAndRendererSource),
);

const instantMutationSource = read(paths.instantMutation);
check(
  "existing Data Runtime owns optimism, row-scoped duplicate-click protection, safe sequencing, rollback, and targeted invalidation",
  instantMutationSource.includes("request.optimistic(helpers)") &&
    instantMutationSource.includes("pendingRowsRef.current.has(rowId)") &&
    instantMutationSource.includes("queueRef.current.then") &&
    instantMutationSource.includes("restoreSnapshot(context.snapshot)") &&
    instantMutationSource.includes("invalidateQueries({") &&
    instantMutationSource.includes("adminEntityListQueryKeys.entity(entity)"),
);
const confirmationSource = read(paths.confirmation);
check(
  "existing Confirmation Runtime owns focus trapping and pending invocation lock",
  confirmationSource.includes("FOCUSABLE_SELECTOR") &&
    confirmationSource.includes("invokingRef.current") &&
    confirmationSource.includes("returnFocusRef") &&
    confirmationSource.includes('aria-modal="true"'),
);

const entityListSurfaceSource = read(paths.entityListSurface);
const entityListSource = read(paths.entityList);
const entityListTableSource = read(paths.entityListTable);
const floatingLayerSource = read(paths.floatingLayer);
const floatingPositionSource = read(paths.floatingPosition);
const topicsColumnsSource = read(paths.topicsColumns);
const categoriesListSource = read(paths.categoriesList);
const categoriesColumnsSource = read(paths.categoriesColumns);
const seriesColumnsSource = read(paths.series);
const projectsColumnsSource = read(paths.projects);
const primaryColumnPresentationGraph = new Map(
  collectionSurfaces.flatMap((surface) => [
    ...collectSourceGraph(surface.pageSourceFiles),
  ]),
);
const primaryColumnPresentationDeclarations =
  collectPrimaryColumnPresentationDeclarations(primaryColumnPresentationGraph);

check(
  "shared Row Actions geometry fixes three compact buttons at 144px",
  dataGridSource.includes("buttonCount: 3") &&
    dataGridSource.includes("buttonPx: 40") &&
    dataGridSource.includes("gapPx: 4") &&
    dataGridSource.includes("cellInlinePaddingPx: 6") &&
    dataGridSource.includes("borderSafetyPx: 4") &&
    dataGridSource.includes("ADMIN_DATA_GRID_ROW_ACTIONS_COLUMN_WIDTH") &&
    dataGridSource.includes("cellInlinePaddingPx * 2") &&
    dataGridSource.includes("borderSafetyPx"),
);
check(
  "actions header, body, and colgroup share width/minWidth/maxWidth",
  dataGridSource.includes("getAdminDataGridFixedColumnStyle") &&
    dataGridSource.includes("minWidth: width") &&
    dataGridSource.includes("maxWidth: width") &&
    entityListTableSource.includes('if (column.sticky === "end")') &&
    entityListTableSource.includes("return actionsColumnWidth") &&
    entityListTableSource.includes("allocatedColumnWidths.get(column.key)") &&
    entityListTableSource.includes("<AdminDataGridStickyActionsHeaderCell") &&
    entityListTableSource.includes("<AdminDataGridStickyActionsCell"),
);
function hasAdminEntityTableBaseClasses(source: string) {
  const ast = ts.createSourceFile("AdminEntityListTable.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const required = ["w-full", "table-fixed", "border-separate", "border-spacing-0", "text-right"];
  const tables: boolean[] = [];
  function visit(node: ts.Node) {
    if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && node.tagName.getText(ast) === "table") {
      const attribute = node.attributes.properties.find((entry) => ts.isJsxAttribute(entry) && entry.name.getText(ast) === "className");
      const initializer = attribute && ts.isJsxAttribute(attribute) ? attribute.initializer : undefined;
      const expression = initializer && ts.isJsxExpression(initializer) ? initializer.expression : initializer;
      const prefix = expression && (ts.isStringLiteral(expression) || ts.isNoSubstitutionTemplateLiteral(expression))
        ? expression.text
        : expression && ts.isTemplateExpression(expression) ? expression.head.text : "";
      const classes = new Set(prefix.trim().split(/\s+/u));
      tables.push(required.every((token) => classes.has(token)));
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
  return tables.length > 0 && tables.every(Boolean);
}
check(
  "shared table sizing guard accepts live literal/template classes and rejects missing tokens or unrelated source decoys",
  (() => {
    const tokens = ["w-full", "table-fixed", "border-separate", "border-spacing-0", "text-right"];
    const classes = tokens.join(" ");
    const literal = '<table className="' + classes + '" />';
    const template = '<table className={`' + classes + ' ${cinematic ? "gold" : ""}`} />';
    const decoys = '// <table className="' + classes + '" />\n<div className="' + classes + '" />;\n';
    return hasAdminEntityTableBaseClasses(literal) &&
      hasAdminEntityTableBaseClasses(template) &&
      !hasAdminEntityTableBaseClasses(decoys) &&
      tokens.every((missing) => !hasAdminEntityTableBaseClasses(
        decoys + '<table className={`' + tokens.filter((token) => token !== missing).join(" ") + ' ${cinematic ? "gold" : ""}`} />',
      ));
  })(),
);
check(
  "shared sizing allocates minimum, preferred, and constrained widths from the live viewport budget",
  entityListTableSource.includes("const flexibleColumnKey =") &&
    entityListTableSource.includes(
      "sizingStrategy: AdminEntityListSizingStrategy<TKey>",
    ) &&
    entityListTableSource.includes('sizingStrategy.mode === "flexible"') &&
    entityListTableSource.includes("sizingStrategy.columnKey") &&
    !entityListTableSource.includes("implicitFlexibleColumn") &&
    entityListTableSource.includes(": undefined;") &&
    entityListTableSource.includes("function getColumnMinimumWidth") &&
    entityListTableSource.includes("function getColumnPreferredWidth") &&
    entityListTableSource.includes("const minimumTableWidth =") &&
    entityListTableSource.includes("const preferredTableWidth =") &&
    entityListTableSource.includes(
      "const constrainedMinimumWidths = new Map",
    ) &&
    entityListTableSource.includes("minimumTableWidth - availableTableWidth") &&
    entityListTableSource.includes("const allocatedColumnWidths = new Map") &&
    entityListTableSource.includes("column.key === flexibleColumnKey") &&
    entityListTableSource.includes(
      "ADMIN_ENTITY_LIST_MINIMUM_FLEXIBLE_TRACK_WIDTH",
    ) &&
    entityListTableSource.includes("const observer = new ResizeObserver") &&
    hasAdminEntityTableBaseClasses(entityListTableSource) &&
    entityListTableSource.includes("fillAvailableWidth?: boolean") &&
    entityListTableSource.includes("fillAvailableWidth = false") &&
    entityListTableSource.includes(
      "const showFillSpacer = fillAvailableWidth && flexibleColumnKey === undefined",
    ) &&
    entityListTableSource.includes("data-admin-table-fill-spacer") &&
    entityListTableSource.includes("data-admin-table-width-budget") &&
    !entityListTableSource.includes("w-max min-w-full table-fixed"),
);
check(
  "shared grid cells own equal 6px logical inline padding",
  dataGridSource.includes('actionCellInlinePadding: "px-1.5"') &&
    dataGridSource.includes('cellInlinePadding: "px-1.5"') &&
    dataGridSource.includes(
      "cellInlinePaddingPx: ADMIN_DATA_GRID_ROW_ACTIONS_CONTRACT.cellInlinePaddingPx",
    ) &&
    dataGridSource.includes("ADMIN_DATA_GRID_HEADER_ROW_CELL_CLASSES") &&
    dataGridSource.includes("ADMIN_DATA_GRID_BODY_ROW_CELL_CLASSES"),
);

const geometryConsumers = [
  topicsColumnsSource,
  categoriesColumnsSource,
  seriesColumnsSource,
  pagesSource,
  projectsColumnsSource,
  read(paths.redirects),
];
check(
  "all generic consumers use the shared actions width without local constants",
  [
    topicsColumnsSource,
    categoriesColumnsSource,
    seriesColumnsSource,
    projectsColumnsSource,
    pagesSource,
    read(paths.redirects),
  ].every((source) =>
    source.includes("ADMIN_DATA_GRID_ROW_ACTIONS_COLUMN_WIDTH"),
  ) &&
    geometryConsumers.every(
      (source) =>
        !/(?:ACTION|ACTIONS)[A-Z0-9_]*_COLUMN_WIDTH\s*=\s*(?:132|144|156)\b/.test(
          source,
        ),
    ),
);
check(
  "Pages delegates padded sticky action placement to AdminEntityListTable",
  pagesSource.includes("<AdminEntityList<") &&
    pagesSource.includes('sticky: "end"') &&
    pagesSource.includes('sticky: "end-adjacent"') &&
    pagesSource.includes("ADMIN_DATA_GRID_ROW_ACTIONS_COLUMN_WIDTH") &&
    entityListTableSource.includes('column.sticky === "end-adjacent"') &&
    entityListTableSource.includes("const stickyEndOffsets = new Map") &&
    entityListTableSource.includes(
      "nextStickyEndOffset += allocatedColumnWidths.get(column.key) ?? 0",
    ) &&
    entityListTableSource.includes("stickyEndOffsets.get(column.key) ?? 0") &&
    entityListTableSource.includes(
      'pinAdjacentColumns ? "inline-end-adjacent" : undefined',
    ) &&
    !pagesSource.includes("AdminDataGridActionsHeaderCell") &&
    !pagesSource.includes("flushInlineEnd"),
);

check(
  "shared primary-column contract budgets 200px before ellipsis",
  dataGridSource.includes("textBudgetPx: 200") &&
    dataGridSource.includes("ADMIN_DATA_GRID_PRIMARY_COLUMN_PRESETS") &&
    dataGridSource.includes("ADMIN_DATA_GRID_PRIMARY_PRESENTATION_CONTRACT") &&
    dataGridSource.includes("getAdminDataGridPrimaryPresentationStyle") &&
    dataGridSource.includes("textOnly:") &&
    dataGridSource.includes("compactIcon:") &&
    dataGridSource.includes("standardIcon:"),
);

function hasOptionalPrimaryCellPresentation(source: string) {
  const tree = ts.createSourceFile("AdminDataGrid.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const owner = tree.statements.find((node): node is ts.FunctionDeclaration =>
    ts.isFunctionDeclaration(node) && node.name?.text === "AdminDataGridPrimaryCell",
  );
  const parameter = owner?.parameters[0];
  if (!owner?.body || !parameter || !ts.isObjectBindingPattern(parameter.name)) return false;
  const binding = parameter.name.elements.find((node) => ts.isIdentifier(node.name) && node.name.text === "presentation");
  const properties: ts.PropertySignature[] = [];
  const findProperties = (node: ts.Node) => {
    if (ts.isPropertySignature(node) && node.name.getText(tree) === "presentation") properties.push(node);
    ts.forEachChild(node, findProperties);
  };
  if (parameter.type) findProperties(parameter.type);
  const property = properties[0];
  const canonicalType = tree.statements.some((node) => ts.isImportDeclaration(node) &&
    ts.isStringLiteral(node.moduleSpecifier) && node.moduleSpecifier.text === "../../../lib/admin/entity-list" &&
    node.importClause?.namedBindings && ts.isNamedImports(node.importClause.namedBindings) &&
    node.importClause.namedBindings.elements.some((item) =>
      (item.propertyName ?? item.name).text === "AdminEntityPrimaryColumnPresentation" &&
      item.name.text === "AdminEntityPrimaryColumnPresentation"));
  const result = owner.body.statements.find(ts.isReturnStatement)?.expression;
  const jsx = result && ts.isParenthesizedExpression(result) ? result.expression : result;
  if (!jsx || !ts.isJsxElement(jsx) || jsx.openingElement.tagName.getText(tree) !== "div") return false;
  const attributes = jsx.openingElement.attributes.properties;
  const style = attributes.find((node): node is ts.JsxAttribute => ts.isJsxAttribute(node) && node.name.getText(tree) === "style")?.initializer;
  const expression = style && ts.isJsxExpression(style) ? style.expression : undefined;
  const delegated = expression && ts.isConditionalExpression(expression) &&
    ts.isIdentifier(expression.condition) && expression.condition.text === "presentation" &&
    ts.isCallExpression(expression.whenTrue) && ts.isIdentifier(expression.whenTrue.expression) &&
    expression.whenTrue.expression.text === "getAdminDataGridPrimaryPresentationStyle" &&
    expression.whenTrue.arguments.length === 1 && ts.isIdentifier(expression.whenTrue.arguments[0]!) &&
    expression.whenTrue.arguments[0]!.text === "presentation" &&
    ts.isIdentifier(expression.whenFalse) && expression.whenFalse.text === "undefined";
  return Boolean(canonicalType && binding && !binding.initializer && properties.length === 1 &&
    property?.questionToken && property.type && ts.isTypeReferenceNode(property.type) &&
    property.type.typeName.getText(tree) === "AdminEntityPrimaryColumnPresentation" && delegated &&
    !attributes.some(ts.isJsxSpreadAttribute));
}

check(
  "standalone PrimaryCell optionally delegates the existing presentation contract while omitted consumers retain no style",
  hasOptionalPrimaryCellPresentation(dataGridSource),
);
check(
  "negative PrimaryCell fixtures reject required, widened or implicit-default presentation contracts",
  !hasOptionalPrimaryCellPresentation(dataGridSource.replace("presentation?: AdminEntityPrimaryColumnPresentation", "presentation: AdminEntityPrimaryColumnPresentation")) &&
    !hasOptionalPrimaryCellPresentation(dataGridSource.replace("presentation?: AdminEntityPrimaryColumnPresentation", "presentation?: string")) &&
    !hasOptionalPrimaryCellPresentation(dataGridSource.replaceAll("\r\n", "\n").replace("  presentation,\n}: BaseProps & { presentation?", "  presentation = \"text-only\",\n}: BaseProps & { presentation?")),
);
const primaryCellStyle = "style={presentation ? getAdminDataGridPrimaryPresentationStyle(presentation) : undefined}";
check(
  "negative PrimaryCell fixtures reject default style changes and local padding in place of the shared helper",
  dataGridSource.includes(primaryCellStyle) &&
    !hasOptionalPrimaryCellPresentation(dataGridSource.replace(primaryCellStyle, primaryCellStyle.replace(": undefined", ": {}"))) &&
    !hasOptionalPrimaryCellPresentation(dataGridSource.replace(primaryCellStyle, primaryCellStyle.replace("getAdminDataGridPrimaryPresentationStyle(presentation)", "{ paddingInlineStart: 20 }"))),
);
check(
  "Topics, Series, Projects, and Pages consume explicit primary presentations and shared sizing presets",
  topicsColumnsSource.includes(
    "ADMIN_DATA_GRID_PRIMARY_COLUMN_PRESETS.compactIcon",
  ) &&
    topicsColumnsSource.includes('primaryPresentation: "compact-icon"') &&
    seriesColumnsSource.includes(
      "ADMIN_DATA_GRID_PRIMARY_COLUMN_PRESETS.standardIcon",
    ) &&
    seriesColumnsSource.includes('primaryPresentation: "standard-icon"') &&
    projectsColumnsSource.includes(
      "ADMIN_DATA_GRID_PRIMARY_COLUMN_PRESETS.standardIcon",
    ) &&
    projectsColumnsSource.includes('primaryPresentation: "standard-icon"') &&
    pagesSource.includes("ADMIN_DATA_GRID_PRIMARY_COLUMN_PRESETS.textOnly") &&
    pagesSource.includes('primaryPresentation: "text-only"'),
);
check(
  "every primary-column declaration adopts exactly one supported presentation",
  primaryColumnPresentationDeclarations.length > 0 &&
    primaryColumnPresentationDeclarations.every(
      (declaration) =>
        declaration.declaresPrimary &&
        PRIMARY_COLUMN_PRESENTATIONS.has(declaration.presentation ?? ""),
    ),
);
check(
  "primary presentation proof fails when one declaration is missing even if a sibling is valid",
  !evidenceGraphAdoptsPrimaryColumnPresentationContract(
    new Map([
      [
        "primary-presentation-mixed-fixture.tsx",
        'const columns = [{ primary: true, primaryPresentation: "text-only" }, { primary: true }];',
      ],
    ]),
  ),
);
check(
  "primary presentation proof uses explicit semantics instead of numeric width equality",
  evidenceGraphAdoptsPrimaryColumnPresentationContract(
    new Map([
      [
        "primary-presentation-numeric-fixture.tsx",
        'const columns = [{ primary: true, primaryPresentation: "text-only", minWidth: 380, width: 440 }];',
      ],
    ]),
  ) &&
    !evidenceGraphAdoptsPrimaryColumnPresentationContract(
      new Map([
        [
          "primary-presentation-invalid-fixture.tsx",
          'const columns = [{ primary: true, primaryPresentation: "wide", minWidth: 240, width: 240 }];',
        ],
      ]),
    ),
);
check(
  "Categories derives one hierarchy-aware width from maximum visible depth",
  dataGridSource.includes("getAdminDataGridHierarchyPrimaryColumnWidth") &&
    dataGridSource.includes("hierarchyDepthStepPx: 28") &&
    categoriesColumnsSource.includes(
      "getAdminDataGridHierarchyPrimaryColumnWidth(maxVisibleDepth)",
    ) &&
    categoriesListSource.includes("const maxVisibleDepth = pageRows.reduce") &&
    categoriesListSource.includes("{ maxVisibleDepth }") &&
    !categoriesColumnsSource.includes("width: row.depth"),
);

const listConsumerSources = [
  read(paths.topicsList),
  categoriesListSource,
  read(paths.seriesList),
  pagesSource,
  read(paths.projectsList),
  read(paths.redirects),
  read(paths.activityLog),
  read(paths.topicsWithoutImage),
];
check(
  "all generic consumers removed local Surface spacing",
  listConsumerSources.every(
    (source) =>
      !/<AdminEntityListSurface\b[^>]*className\s*=\s*["'][^"']*space-y-4/.test(
        source,
      ),
  ),
);
check(
  "shared list parents attach Toolbar to Grid while preserving outer 28px and table-footer 16px cadence",
  entityListSurfaceSource.includes("AdminEntityListPrimarySection") &&
    entityListSurfaceSource.includes(
      'SURFACE_LAYOUT_CLASSES = "flex flex-col gap-7"',
    ) &&
    entityListSurfaceSource.includes("AdminEntityListTableRegion") &&
    entityListSurfaceSource.includes(
      'TABLE_REGION_LAYOUT_CLASSES = "flex flex-col gap-4"',
    ) &&
    entityListSurfaceSource.includes(
      'data-admin-entity-list-table-region=""',
    ) &&
    !entityListSurfaceSource.includes("mt-3") &&
    entityListSurfaceSource.includes("AdminEntityListPageLayout") &&
    entityListSurfaceSource.includes("gap-7") &&
    entityListSource.includes("AdminEntityListPrimarySection") &&
    entityListSurfaceSource.includes('toolbar ? "gap-0" : "gap-7"') &&
    entityListSource.includes("<AdminEntityListTableFrame") &&
    entityListSource.includes("<AdminEntityListFilters") &&
    entityListSource.includes(
      'toolbar ? ADMIN_ENTITY_LIST_JOINED_TABLE_CLASS : undefined',
    ) &&
    !entityListSource.includes("primary-section]:mt-") &&
    !read(paths.pagination).includes("className={`mt-4") &&
    read(paths.pagination).includes('data-admin-table-pagination=""') &&
    read(paths.pageExperience).includes("flex flex-col gap-6") &&
    listConsumerSources.every(
      (source) =>
        source.includes("AdminEntityListTableRegion") &&
        /<AdminEntityListTableRegion\b[\s\S]*?<AdminTablePagination\b[\s\S]*?<\/AdminEntityListTableRegion>/.test(
          source,
        ),
    ),
);

check(
  "More icon is vertical at the shared icon owner",
  dataGridSource.includes('<circle cx="12" cy="5" r="1.7" />') &&
    dataGridSource.includes('<circle cx="12" cy="12" r="1.7" />') &&
    dataGridSource.includes('<circle cx="12" cy="19" r="1.7" />') &&
    !dataGridSource.includes('<circle cx="5" cy="12"') &&
    !dataGridSource.includes('<circle cx="19" cy="12"'),
);
check(
  "Pages uses shared page cadence, columns persistence, and Entity List",
  pagesSource.includes("<AdminEntityListPageLayout") &&
    pagesSource.includes("<AdminEntityListTableRegion") &&
    pagesSource.includes("enableColumnManagement") &&
    pagesSource.includes("savePagesTablePreferences") &&
    read(paths.pagesConfig).includes("PAGES_PREFERENCE_COLUMN_KEYS") &&
    read(paths.pagesPreferences).includes("saveAdminColumnPreferences") &&
    !pagesSource.includes("ADMIN_LIST_PAGE.wrapper"),
);

const collectionIds = collectionSurfaces.map((surface) => surface.id);
const classifiedPresentationSources = collectionSurfaces.flatMap((surface) =>
  surface.presentationSourceFiles.map((sourceFile) => ({
    id: surface.id,
    sourceFile,
  })),
);
const presentationSourceCounts = new Map<string, number>();
for (const { sourceFile } of classifiedPresentationSources) {
  presentationSourceCounts.set(
    sourceFile,
    (presentationSourceCounts.get(sourceFile) ?? 0) + 1,
  );
}
const registeredCollectionPresentationSources = [
  ...new Set(classifiedPresentationSources.map(({ sourceFile }) => sourceFile)),
].sort();

check(
  "Collection inventory IDs and concrete presentation ownership are unique",
  new Set(collectionIds).size === collectionIds.length &&
    [...presentationSourceCounts.values()].every((count) => count === 1),
);
check(
  "Collection inventory owns only concrete collection/list workflows",
  !Object.hasOwn(ADMIN_COLLECTION_SURFACE_ADOPTION, "outOfScopePages") &&
    collectionSurfaces.every(
      (surface) =>
        surface.routes.length > 0 &&
        surface.pageSourceFiles.length > 0 &&
        "workflowClassification" in surface,
    ),
);
check(
  "every inventoried Collection page, presentation, transport, and transport-caller source exists",
  collectionSurfaces.every((surface) =>
    [
      ...surface.pageSourceFiles,
      ...surface.presentationSourceFiles,
      ...surface.transportConsumers.flatMap((consumer) => [
        consumer.sourceFile,
        ...consumer.callerSourceFiles,
      ]),
    ].every((sourceFile) => existsSync(join(ROOT, sourceFile))),
  ),
);
const activeCollectionSurfaces = collectionSurfaces.filter(
  (surface) => surface.lifecycle !== "deprecated",
);
const deprecatedCollectionSurfaces = collectionSurfaces.filter(
  (surface) => surface.lifecycle === "deprecated",
);
const unreachableActiveConsumerSources = activeCollectionSurfaces.flatMap(
  (surface) => {
    const pageGraphs = surface.pageSourceFiles.map((pageSourceFile) =>
      collectSourceGraph([pageSourceFile]),
    );
    return surface.presentationSourceFiles
      .filter(
        (presentationSourceFile) =>
          !pageGraphs.some((graph) => graph.has(presentationSourceFile)),
      )
      .map(
        (presentationSourceFile) => `${surface.id}:${presentationSourceFile}`,
      );
  },
);
check(
  "every active Collection consumer is reachable from an inventoried route and deprecated consumers carry explicit evidence",
  unreachableActiveConsumerSources.length === 0 &&
    deprecatedCollectionSurfaces.every(
      (surface) =>
        surface.deprecationEvidence !== undefined &&
        surface.deprecationEvidence.owner.trim().length > 0 &&
        surface.deprecationEvidence.evidence.length > 0 &&
        surface.deprecationEvidence.evidence.every((item) => item.trim()),
    ),
);
check(
  "every Collection entry declares the requested ownership and adoption axes",
  collectionSurfaces.every(
    (surface) =>
      surface.sourceOwner.trim().length > 0 &&
      (surface.workflowClassification === "auth_out_of_scope"
        ? surface.headerOwner === "not_applicable" &&
          surface.headerState === "auth_out_of_scope"
        : surface.headerOwner === "AdminPageContextHeader" &&
          surface.headerState === "adopted") &&
      ["adopted", "auth_out_of_scope"].includes(surface.pageChromeAdoption) &&
      ["adopted", "not_applicable"].includes(surface.collectionAdoption) &&
      "rowActionsState" in surface &&
      "paginationState" in surface &&
      "paginationOwner" in surface &&
      "gridOwner" in surface &&
      "feedbackOwner" in surface &&
      "confirmationOwner" in surface &&
      "reorderOwner" in surface &&
      "semanticPresentation" in surface &&
      Array.isArray(surface.consumerAdoptionEvidence) &&
      "queryMode" in surface &&
      Array.isArray(surface.genuineExceptions) &&
      Array.isArray(surface.requiredAdoption) &&
      (surface.exceptionRationale === null ||
        surface.exceptionRationale.trim().length > 0),
  ),
);
const semanticPresentationFailures = collectionSurfaces.flatMap((surface) =>
  collectSemanticPresentationContractFailures(surface).map(
    (failure) => `${surface.id}:${failure}`,
  ),
);
check(
  `semantic state presentation is owned by Shared Row Actions or an explicit dedicated Status column contract${semanticPresentationFailures.length > 0 ? `: ${semanticPresentationFailures.join(", ")}` : ""}`,
  semanticPresentationFailures.length === 0,
);
const semanticPresentationFixtureContract = {
  sourceObjectNames: ["row"],
  sourceFieldNames: ["status", "is_visible"],
} as const;
const primaryCellFixtureOccurrences = collectSemanticPresentationOccurrences(
  "fixtures/semantic-primary-cell.tsx",
  `const Fixture = ({ row }) => {
    const published = row.status === "published";
    return <AdminDataGridPrimaryCell><span>{published ? "Published" : "Draft"}</span></AdminDataGridPrimaryCell>;
  };`,
  semanticPresentationFixtureContract,
);
const localBadgeFixtureOccurrences = collectSemanticPresentationOccurrences(
  "fixtures/semantic-local-badge.tsx",
  `const Fixture = ({ row }) => <LocalStatusBadge visible={row.is_visible} />;`,
  semanticPresentationFixtureContract,
);
check(
  "semantic presentation guard rejects primary-cell and undeclared local badge fixtures",
  primaryCellFixtureOccurrences.some((occurrence) =>
    occurrence.ancestors.includes("AdminDataGridPrimaryCell"),
  ) &&
    localBadgeFixtureOccurrences.some(
      (occurrence) => occurrence.component === "LocalStatusBadge",
    ),
);
const pageBlockAssignmentSurface = collectionSurfaces.find(
  (surface) => surface.id === "page-block-assignments",
);
check(
  "Page Block assignment identity cell is free of publication and visibility presentation",
  pageBlockAssignmentSurface?.semanticPresentation.owner ===
    "shared_admin_row_actions" &&
    pageBlockAssignmentSurface.semanticPresentation.primaryCellContract ===
      "identity_primary_content_only" &&
    pageBlockAssignmentSurface.semanticPresentation.explicitSurfaceContracts
      .length === 0,
);
check(
  "surface workflow classifications use only the approved six-value contract",
  collectionSurfaces.every((surface) =>
    [
      "full_collection_adoption",
      "partial_collection_adoption",
      "specialized_data_owner_shared_collection_presentation",
      "page_system_only",
      "fixed_structure_not_paginated",
      "auth_out_of_scope",
    ].includes(surface.workflowClassification),
  ) && !read(paths.manifest).includes("specialized_exception"),
);
check(
  "Collection classifications resolve to a concrete shared grid owner",
  collectionSurfaces.every((surface) => {
    if (
      surface.workflowClassification === "full_collection_adoption" ||
      surface.workflowClassification === "partial_collection_adoption"
    ) {
      return (
        surface.collectionAdoption === "adopted" &&
        surface.gridOwner === "AdminEntityList"
      );
    }
    if (
      surface.workflowClassification ===
      "specialized_data_owner_shared_collection_presentation"
    ) {
      return (
        ["AdminDataGrid", "MediaCatalog"].includes(surface.gridOwner) &&
        (surface.collectionAdoption === "adopted" ||
          surface.collectionAdoption === "not_applicable")
      );
    }
    return surface.collectionAdoption === "not_applicable";
  }),
);
const collectionSurfaceComplianceFailures = collectionSurfaces.flatMap(
  (surface) =>
    collectCollectionSurfaceComplianceFailures(surface).map(
      (failure) => `${surface.id}:${failure}`,
    ),
);
check(
  `every Collection, specialized adopter, and explicit exception proves its classification from the existing contracts${collectionSurfaceComplianceFailures.length > 0 ? `: ${collectionSurfaceComplianceFailures.join(", ")}` : ""}`,
  collectionSurfaceComplianceFailures.length === 0,
);
const blockTemplateLibraries = collectionSurfaces.find(
  (surface) => surface.id === "block-template-libraries",
);
const groupedConsumerEvidenceFailures = collectionSurfaces.flatMap(
  (surface) => {
    if (surface.consumerAdoptionEvidence.length === 0) return [];
    const failures: string[] = [];
    if (
      !sameValueSet(
        surface.consumerAdoptionEvidence.map((consumer) => consumer.route),
        surface.routes,
      )
    ) {
      failures.push(`${surface.id}:route_coverage`);
    }
    for (const consumer of surface.consumerAdoptionEvidence) {
      const graph = collectExecutableSourceGraph({
        root: ROOT,
        entrySourceFiles: [consumer.pageSourceFile],
        symbolAware: true,
      });
      if (
        !surface.pageSourceFiles.includes(consumer.pageSourceFile) ||
        !surface.presentationSourceFiles.includes(consumer.presentationOwner) ||
        !graph.has(consumer.presentationOwner)
      ) {
        failures.push(`${surface.id}:${consumer.id}:reachability`);
      }
      if (
        consumer.applicability.phase !== "capability_applicability" ||
        consumer.executableBindings.length === 0
      ) {
        failures.push(`${surface.id}:${consumer.id}:applicability`);
      }
      for (const binding of consumer.executableBindings) {
        if (
          !graphUsesExecutableBinding({
            root: ROOT,
            graph,
            bindings: [binding],
          })
        ) {
          failures.push(
            `${surface.id}:${consumer.id}:source_proof:${binding.sourceFile}`,
          );
        }
      }
      if (
        consumer.dataRegistryEntities.some(
          (entity) => !surface.dataRegistryEntities.includes(entity),
        )
      ) {
        failures.push(`${surface.id}:${consumer.id}:data_registry`);
      }
      if (consumer.requiredAdoption.length > 0) {
        failures.push(`${surface.id}:${consumer.id}:missing_adoption`);
      }
    }
    if (
      !sameValueSet(
        surface.consumerAdoptionEvidence.flatMap(
          (consumer) => consumer.dataRegistryEntities,
        ),
        surface.dataRegistryEntities,
      )
    ) {
      failures.push(`${surface.id}:aggregated_data_registry_claim`);
    }
    return failures;
  },
);
check(
  "each grouped Collection consumer owns independent applicability, adoption, reachability, and Source Proof",
  groupedConsumerEvidenceFailures.length === 0,
);
const blockTemplateConsumerContracts = [
  "collection",
  "table",
  "toolbar",
  "search",
  "filters",
  "header",
  "columns",
  "sort",
  "row_actions",
  "bulk",
  "selection",
  "pagination",
  "runtime",
  "data_registry",
] as const;
const blockTemplateConsumerFailures =
  blockTemplateLibraries?.consumerAdoptionEvidence.flatMap((consumer) => {
    const failures: string[] = [];
    if (
      !blockTemplateLibraries.routes.includes(consumer.route) ||
      !blockTemplateLibraries.pageSourceFiles.includes(
        consumer.pageSourceFile,
      ) ||
      !existsSync(join(ROOT, consumer.pageSourceFile)) ||
      !existsSync(join(ROOT, consumer.presentationOwner))
    ) {
      failures.push(`${consumer.id}:source_ownership`);
      return failures;
    }
    for (const contract of blockTemplateConsumerContracts) {
      const state = consumer.contracts[contract];
      if (!state) {
        failures.push(`${consumer.id}:${contract}:missing_claim`);
        continue;
      }
      if (contract === "data_registry") {
        if (state !== "not_required")
          failures.push(`${consumer.id}:${contract}:false_claim`);
        continue;
      }
      if (state !== "adopted") {
        failures.push(`${consumer.id}:${contract}:missing_evidence`);
      }
    }
    if (consumer.requiredAdoption.length > 0) {
      failures.push(`${consumer.id}:partial_adoption`);
    }
    return failures;
  }) ?? ["block-template-libraries:missing_surface"];
check(
  "each Block Template library proves its own Collection capabilities instead of inheriting a grouped claim",
  blockTemplateLibraries !== undefined &&
    sameValueSet(
      blockTemplateLibraries.consumerAdoptionEvidence.map((consumer) =>
        consumer.route.slice("/admin/pages-blocks/blocks/".length),
      ),
      PAGE_MODULE_KINDS,
    ) &&
    sameValueSet(
      blockTemplateLibraries.consumerAdoptionEvidence.map(
        (consumer) => consumer.route,
      ),
      blockTemplateLibraries.routes,
    ) &&
    blockTemplateConsumerFailures.length === 0,
);
check(
  "every explicitly registered collection presentation is classified exactly once",
  registeredCollectionPresentationSources.every(
    (sourceFile) => presentationSourceCounts.get(sourceFile) === 1,
  ),
);
check(
  "generic inventory and Data Runtime registry cover the same consumers",
  sameValueSet(
    collectionSurfaces
      .filter((surface) => surface.generic)
      .flatMap((surface) => surface.dataRegistryEntities),
    registryEntities,
  ),
);
check(
  "generic headers render their declared uppercase Engine Label and no fourth context line remains",
  collectionSurfaces
    .filter((surface) => surface.generic)
    .every((surface) => {
      const source = [
        ...surface.pageSourceFiles,
        ...surface.presentationSourceFiles,
      ]
        .map(read)
        .join("\n");
      return source.includes(`eyebrow="${surface.engineLabel}"`);
    }) &&
    ![
      ...new Set(
        collectionSurfaces.flatMap((surface) => [
          ...surface.pageSourceFiles,
          ...surface.presentationSourceFiles,
        ]),
      ),
    ].some((sourceFile) => read(sourceFile).includes("contextLine")) &&
    !read(paths.pageHeader).includes("contextLine") &&
    ["flex", "min-w-0", "flex-1", "flex-col", "gap-6", "px-4", "py-4", "sm:px-6", "lg:px-7"].every(
      (token) => /<main className="([^"]+)"/.exec(read(paths.shell))?.[1].split(" ").includes(token),
    ) &&
    !read(paths.shell).includes("admin-premium-card mb-5"),
);

const fullAdoptionSurfaces = collectionSurfaces.filter(
  (surface) => surface.workflowClassification === "full_collection_adoption",
);
const partialAdoptionSurfaces = collectionSurfaces.filter(
  (surface) => surface.workflowClassification === "partial_collection_adoption",
);
const fullAdoptionClaims: readonly AdminCollectionFullAdoptionClaim[] =
  ADMIN_COLLECTION_FULL_ADOPTION_CLAIMS;

function hasExactFullAdoptionClaimCoverage(
  surfaces: readonly AdminCollectionSurfaceInventoryEntry[],
  claims: readonly AdminCollectionFullAdoptionClaim[],
) {
  const surfaceIds = surfaces.map((surface) => surface.id);
  const claimIds = claims.map((claim) => claim.surfaceId);
  return (
    sameValueSet(surfaceIds, claimIds) &&
    new Set(claimIds).size === claimIds.length
  );
}

function provesFullAdoptionBulkContract(
  state: AdminCollectionFullAdoptionClaim["contracts"]["bulk"],
  source: string,
  sourceGraph: ReadonlyMap<string, string>,
) {
  const presentationGraph = new Map([["consumer.tsx", source]]);
  const hasBulkAttribute = (name: string) =>
    evidenceGraphHasJsxAttribute(presentationGraph, "AdminEntityList", name);
  if (state === "adopted") {
    if (
      !hasBulkAttribute("bulkOptions") ||
      !hasBulkAttribute("onBulkExecute") ||
      !hasBulkAttribute("getBulkConfirmation") ||
      source.includes("enableSelection={false}") ||
      !evidenceGraphHasJsxAttribute(
        sourceGraph,
        "AdminEntityList",
        "bulkInteraction",
      ) ||
      !evidenceGraphCallsCanonicalImport(
        sourceGraph,
        "useAdminEntityInstantMutation",
        CANONICAL_DATA_RUNTIME_OWNER,
      ) ||
      !evidenceGraphUsesBulkMutationLifecycle(sourceGraph) ||
      evidenceGraphHasLocalBulkLifecycleOwner(sourceGraph)
    ) {
      return false;
    }
  } else if (
    state !== "not_required" ||
    !source.includes("enableSelection={false}") ||
    hasBulkAttribute("bulkOptions") ||
    hasBulkAttribute("onBulkExecute") ||
    hasBulkAttribute("getBulkConfirmation") ||
    evidenceGraphHasJsxAttribute(
      sourceGraph,
      "AdminEntityList",
      "bulkInteraction",
    )
  ) {
    return false;
  }

  return true;
}

function collectFullAdoptionContractFailures(
  surface: AdminCollectionSurfaceInventoryEntry,
  claim: AdminCollectionFullAdoptionClaim,
  options: {
    source?: string;
    registryEntities?: readonly string[];
    sourceOverrides?: CollectionSourceOverrides;
  } = {},
) {
  const failures: string[] = [];
  const sourceGraph = collectCollectionSourceGraph(
    surface,
    options.sourceOverrides,
  );
  const source =
    options.source ??
    [...surface.pageSourceFiles, ...surface.presentationSourceFiles]
      .map(read)
      .join("\n");
  const registeredEntities = options.registryEntities ?? registryEntities;
  const contractIds = Object.keys(claim.contracts);

  if (
    claim.surfaceId !== surface.id ||
    surface.workflowClassification !== "full_collection_adoption"
  ) {
    failures.push("false_full_adoption");
  }

  if (
    !sameValueSet(
      contractIds,
      ADMIN_COLLECTION_FULL_ADOPTION_REQUIRED_CONTRACTS,
    )
  ) {
    failures.push("manifest_contract_axes");
  }

  for (const requiredContract of [
    "collection",
    "table",
    "toolbar",
    "header",
    "columns",
    "runtime",
    "data_registry",
  ] as const) {
    if (claim.contracts[requiredContract] !== "adopted") {
      failures.push(requiredContract);
    }
  }

  if (
    surface.collectionAdoption !== "adopted" ||
    !source.includes("AdminEntityListSurface") ||
    !source.includes("AdminEntityListTableRegion")
  ) {
    failures.push("collection");
  }

  if (
    surface.gridOwner !== "AdminEntityList" ||
    !/<AdminEntityList(?:\s|<)/u.test(source)
  ) {
    failures.push("table");
  }

  if (!surface.filtersOrToolbar || !source.includes("toolbar=")) {
    failures.push("toolbar");
  }

  if (
    surface.pageChromeAdoption !== "adopted" ||
    surface.headerOwner !== "AdminPageContextHeader" ||
    surface.headerState !== "adopted" ||
    typeof surface.engineLabel !== "string" ||
    (!source.includes("AdminPageContextHeader") &&
      !source.includes("AdminPageHeader")) ||
    !source.includes(`eyebrow="${surface.engineLabel}"`)
  ) {
    failures.push("header");
  }

  if (
    surface.columnVisibility !== "shared_optional_columns" ||
    !source.includes("columns=") ||
    !source.includes("enableColumnManagement") ||
    !source.includes("onPersistColumns=") ||
    !evidenceGraphCallsCanonicalImport(
      sourceGraph,
      "saveAdminColumnPreferences",
      CANONICAL_COLUMN_PREFERENCES_OWNER,
    ) ||
    !evidenceGraphAdoptsPrimaryColumnPresentationContract(sourceGraph)
  ) {
    failures.push("columns");
  }

  if (claim.contracts.sort === "adopted") {
    if (!source.includes("sortMode=") || source.includes("sort={null}")) {
      failures.push("sort");
    }
  } else if (
    claim.contracts.sort !== "not_required" ||
    !source.includes("sort={null}") ||
    source.includes("sortable: true")
  ) {
    failures.push("sort");
  }

  if (claim.contracts.row_actions === "adopted") {
    if (
      surface.rowActionsState !== "adopted" ||
      surface.rowActionsOwner !== "shared_admin_row_actions" ||
      !surface.dataRegistryEntities.every((entity) =>
        manifestEntitySet.has(entity),
      )
    ) {
      failures.push("row_actions");
    }
  } else if (
    claim.contracts.row_actions !== "not_required" ||
    surface.rowActionsState !== "read_only_no_row_commands" ||
    surface.rowActionsOwner !== "not_applicable" ||
    surface.dataRegistryEntities.some((entity) => manifestEntitySet.has(entity))
  ) {
    failures.push("row_actions");
  }

  if (surface.consumerAdoptionEvidence.length === 0) {
    if (!provesFullAdoptionBulkContract(claim.contracts.bulk, source, sourceGraph)) {
      failures.push("bulk");
    }
  } else {
    const consumers = surface.consumerAdoptionEvidence;
    const validStates = consumers.every((consumer) =>
      ["adopted", "not_required"].includes(consumer.contracts.bulk),
    );
    if (
      !validStates ||
      !sameValueSet(consumers.map((consumer) => consumer.route), surface.routes) ||
      !sameValueSet(consumers.map((consumer) => consumer.pageSourceFile), surface.pageSourceFiles) ||
      new Set(consumers.map((consumer) => consumer.id)).size !== consumers.length ||
      !sameValueSet(
        [...new Set(consumers.map((consumer) => consumer.presentationOwner))],
        surface.presentationSourceFiles,
      ) ||
      (validStates && claim.contracts.bulk !== deriveAdminCollectionBulkContract(consumers))
    ) {
      failures.push("bulk");
    }
    for (const consumer of consumers) {
      // Start at this consumer's page: sibling exports in a shared module cannot
      // supply adoption evidence or invalidate a legitimate not_required child.
      const graph = collectExecutableSourceGraph({
        root: ROOT,
        entrySourceFiles: [consumer.pageSourceFile],
        sourceOverrides: options.sourceOverrides,
        symbolAware: true,
      });
      const bindings = consumer.executableBindings.filter(
        (binding) => binding.sourceFile === consumer.presentationOwner,
      );
      const consumerGraph = new Map(
        [...graph].map(([file, parsed]) => [file, parsed.getFullText()]),
      );
      if (
        bindings.length === 0 ||
        !graphUsesExecutableBinding({ root: ROOT, graph, bindings, sourceOverrides: options.sourceOverrides }) ||
        consumer.contracts.selection !== consumer.contracts.bulk ||
        !provesFullAdoptionBulkContract(
          consumer.contracts.bulk,
          consumerGraph.get(consumer.presentationOwner) ?? "",
          consumerGraph,
        )
      ) {
        failures.push("bulk", `bulk:${consumer.id}`);
      }
    }
  }

  if (
    surface.queryMode !== "server-page" ||
    !evidenceGraphCallsCanonicalImport(
      sourceGraph,
      "useAdminEntityListController",
      CANONICAL_QUERY_RUNTIME_OWNER,
    ) ||
    surface.paginationState !== "adopted" ||
    surface.paginationOwner !== "AdminTablePagination"
  ) {
    failures.push("runtime");
  }

  if (
    surface.dataRegistryEntities.length === 0 ||
    new Set(surface.dataRegistryEntities).size !==
      surface.dataRegistryEntities.length ||
    !surface.dataRegistryEntities.every((entity) =>
      registeredEntities.includes(entity),
    )
  ) {
    failures.push("data_registry");
  }

  if (
    surface.requiredAdoption.length > 0 ||
    surface.exceptionRationale !== null
  ) {
    failures.push("unresolved_adoption");
  }

  return [...new Set(failures)];
}

check(
  "Full Adoption classifications and executable claims have exact one-to-one coverage",
  hasExactFullAdoptionClaimCoverage(fullAdoptionSurfaces, fullAdoptionClaims) &&
    fullAdoptionClaims.every((claim) =>
      fullAdoptionSurfaces.some((surface) => surface.id === claim.surfaceId),
    ),
);

const fullAdoptionContractFailures = fullAdoptionClaims.flatMap((claim) => {
  const surface = fullAdoptionSurfaces.find(
    (candidate) => candidate.id === claim.surfaceId,
  );
  if (!surface) return [`${claim.surfaceId}:missing_surface`];
  return collectFullAdoptionContractFailures(surface, claim).map(
    (contract) => `${claim.surfaceId}:${contract}`,
  );
});

const collectionRuntimeOwnerGraph = new Map([
  [CANONICAL_COLLECTION_OWNER, read(CANONICAL_COLLECTION_OWNER)],
]);
check(
  "Collection Runtime owns Bulk selection and presentation but delegates the execution lifecycle to Data Runtime",
  !evidenceGraphHasLocalBulkLifecycleOwner(collectionRuntimeOwnerGraph) &&
    read(CANONICAL_COLLECTION_OWNER).includes(
      "AdminEntityListBulkExecutionProps",
    ) &&
    read(CANONICAL_COLLECTION_OWNER).includes(
      "bulkInteraction: AdminInstantMutationBulkInteraction",
    ) &&
    read(CANONICAL_COLLECTION_OWNER).includes("bulkInteraction.isBlocked"),
);
const specializedBulkConsumerSources =
  registeredCollectionPresentationSources.filter(
    (sourceFile) =>
      sourceFile !== CANONICAL_COLLECTION_OWNER &&
      read(sourceFile).includes("<AdminBulkActionBar"),
  );
const specializedBulkConsumerFailures = specializedBulkConsumerSources.filter(
  (sourceFile) => {
    const sourceGraph = collectSourceGraph([sourceFile]);
    return (
      !read(sourceFile).includes("instant.bulkInteraction.isBlocked") ||
      !evidenceGraphCallsCanonicalImport(
        sourceGraph,
        "useAdminBoundedClientInstantMutation",
        CANONICAL_DATA_RUNTIME_OWNER,
      ) ||
      !evidenceGraphDeclaresBulkMutationScope(sourceGraph) ||
      evidenceGraphHasLocalBulkLifecycleOwner(sourceGraph)
    );
  },
);
check(
  "every specialized Bulk presentation delegates pending, blocking, snapshot, rollback, reconciliation, and invalidation to Data Runtime",
  specializedBulkConsumerSources.length > 0 &&
    specializedBulkConsumerFailures.length === 0,
);

check(
  "every Full Adoption claim proves Collection, Table, Toolbar, Header, Columns, Sort, Row Actions, Bulk, Runtime, and Data Registry contracts",
  fullAdoptionContractFailures.length === 0,
);
check(
  "partial generic adopters cannot publish a Full Adoption claim",
  partialAdoptionSurfaces.every(
    (surface) =>
      surface.generic &&
      surface.collectionAdoption === "adopted" &&
      surface.requiredAdoption.length > 0 &&
      surface.exceptionRationale !== null &&
      !fullAdoptionClaims.some((claim) => claim.surfaceId === surface.id),
  ) &&
    collectionSurfaces
      .filter((surface) => surface.generic)
      .every((surface) =>
        ["full_collection_adoption", "partial_collection_adoption"].includes(
          surface.workflowClassification,
        ),
      ),
);

const fullAdoptionFailureClaim = fullAdoptionClaims.find(
  (claim) => claim.contracts.bulk === "not_required",
);
const fullAdoptionFailureFixture = fullAdoptionSurfaces.find(
  (surface) => surface.id === fullAdoptionFailureClaim?.surfaceId,
);
assert.ok(fullAdoptionFailureFixture && fullAdoptionFailureClaim);
const fullAdoptionFailureSource = [
  ...fullAdoptionFailureFixture.pageSourceFiles,
  ...fullAdoptionFailureFixture.presentationSourceFiles,
]
  .map(read)
  .join("\n");

check(
  "failure path rejects a Full Adoption claim with missing Toolbar evidence",
  collectFullAdoptionContractFailures(
    fullAdoptionFailureFixture,
    fullAdoptionFailureClaim,
    { source: fullAdoptionFailureSource.replaceAll("toolbar=", "toolbarGap=") },
  ).includes("toolbar"),
);
check(
  "failure path rejects a Full Adoption claim with missing Column evidence",
  collectFullAdoptionContractFailures(
    fullAdoptionFailureFixture,
    fullAdoptionFailureClaim,
    {
      source: fullAdoptionFailureSource.replaceAll(
        "enableColumnManagement",
        "columnManagementGap",
      ),
    },
  ).includes("columns"),
);
check(
  "failure path rejects a Full Adoption claim with Data Registry drift",
  collectFullAdoptionContractFailures(
    fullAdoptionFailureFixture,
    fullAdoptionFailureClaim,
    {
      registryEntities: registryEntities.filter(
        (entity) =>
          entity !== fullAdoptionFailureFixture.dataRegistryEntities[0],
      ),
    },
  ).includes("data_registry"),
);
check(
  "failure path rejects a false shared Bulk contract claim",
  collectFullAdoptionContractFailures(fullAdoptionFailureFixture, {
    ...fullAdoptionFailureClaim,
    contracts: {
      ...fullAdoptionFailureClaim.contracts,
      bulk: "adopted",
    },
  }).includes("bulk"),
);
check(
  "failure path rejects Manifest drift when a Full Adoption claim is missing",
  !hasExactFullAdoptionClaimCoverage(
    fullAdoptionSurfaces,
    fullAdoptionClaims.filter(
      (claim) => claim.surfaceId !== fullAdoptionFailureClaim.surfaceId,
    ),
  ),
);

const bulkAdoptionFailureClaim = fullAdoptionClaims.find(
  (claim) => claim.contracts.bulk === "adopted",
);
const bulkAdoptionFailureFixture = fullAdoptionSurfaces.find(
  (surface) => surface.id === bulkAdoptionFailureClaim?.surfaceId,
);
assert.ok(bulkAdoptionFailureFixture && bulkAdoptionFailureClaim);
const bulkAdoptionSourceGraph = collectCollectionSourceGraph(
  bulkAdoptionFailureFixture,
);
const localBulkOwnerSourceFile =
  bulkAdoptionFailureFixture.presentationSourceFiles[0];
const localBulkOwnerOverrides = new Map<string, string>([
  ...bulkAdoptionSourceGraph,
]);
localBulkOwnerOverrides.set(
  localBulkOwnerSourceFile,
  `${localBulkOwnerOverrides.get(localBulkOwnerSourceFile)}\nfunction LocalBulkOwnerFixture() { const [bulkPending] = useState(false); return bulkPending; }`,
);
check(
  "failure path rejects a local Bulk lifecycle owner",
  collectFullAdoptionContractFailures(
    bulkAdoptionFailureFixture,
    bulkAdoptionFailureClaim,
    { sourceOverrides: localBulkOwnerOverrides },
  ).includes("bulk"),
);

const directBulkBypassOverrides = new Map(
  [...bulkAdoptionSourceGraph].map(([sourceFile, source]) => [
    sourceFile,
    source.replaceAll("bulk: true", "bulk: false"),
  ]),
);
check(
  "failure path rejects a direct Bulk lifecycle bypass",
  collectFullAdoptionContractFailures(
    bulkAdoptionFailureFixture,
    bulkAdoptionFailureClaim,
    { sourceOverrides: directBulkBypassOverrides },
  ).includes("bulk"),
);

// Exercise the real mixed group without changing any product source or adoption flag.
const mixedBulkSurface = fullAdoptionSurfaces.find((surface) =>
  surface.consumerAdoptionEvidence.some((consumer) => consumer.contracts.bulk === "adopted") &&
  surface.consumerAdoptionEvidence.some((consumer) => consumer.contracts.bulk === "not_required"),
);
const mixedBulkClaim = fullAdoptionClaims.find((claim) => claim.surfaceId === mixedBulkSurface?.id);
assert.ok(mixedBulkSurface && mixedBulkClaim);
const mixedBulkConsumer = mixedBulkSurface.consumerAdoptionEvidence.find(
  (consumer) => consumer.contracts.bulk === "adopted",
)!;
const noBulkConsumer = mixedBulkSurface.consumerAdoptionEvidence.find(
  (consumer) => consumer.contracts.bulk === "not_required",
)!;
const mixedBulkFile = mixedBulkConsumer.presentationOwner;
const mixedBulkSource = read(mixedBulkFile);
const mixedBulkExport = mixedBulkConsumer.executableBindings.find(
  (binding) => binding.sourceFile === mixedBulkFile,
)!.exportNames[0];
const mixedBulkParsed = parseEvidenceSource(mixedBulkFile, mixedBulkSource);
const mixedBulkDeclaration = mixedBulkParsed.statements.find(
  (statement) => ts.isFunctionDeclaration(statement) && statement.name?.text === mixedBulkExport,
);
assert.ok(mixedBulkDeclaration);
const mixedBulkBody = mixedBulkDeclaration.getText(mixedBulkParsed);
function mixedBulkMutation(transform: (source: string) => string) {
  const mutated = transform(mixedBulkBody);
  assert.notEqual(mutated, mixedBulkBody, "Bulk rejection fixture must alter its intended consumer.");
  return new Map([[mixedBulkFile, mixedBulkSource.replace(mixedBulkBody, mutated)]]);
}
function mixedBulkFailures(
  surface: AdminCollectionSurfaceInventoryEntry = mixedBulkSurface!,
  sourceOverrides?: CollectionSourceOverrides,
) {
  return collectFullAdoptionContractFailures(surface, mixedBulkClaim!, { sourceOverrides });
}
check("Full Adoption Bulk derives a mixed summary and proves every child independently",
  deriveAdminCollectionBulkContract(mixedBulkSurface.consumerAdoptionEvidence) === "adopted" &&
  mixedBulkFailures().length === 0);
check("Full Adoption Bulk derives not_required only when every child declares it",
  deriveAdminCollectionBulkContract([noBulkConsumer]) === "not_required");
assert.throws(() => deriveAdminCollectionBulkContract([]), /complete consumer contracts/u);
check("Full Adoption Bulk rejects a stale aggregate not_required claim",
  collectFullAdoptionContractFailures(mixedBulkSurface, {
    ...mixedBulkClaim, contracts: { ...mixedBulkClaim.contracts, bulk: "not_required" },
  }).includes("bulk"));
for (const attribute of ["bulkOptions", "onBulkExecute", "getBulkConfirmation", "bulkInteraction"]) {
  check(`Full Adoption Bulk rejects missing ${attribute} in the adopted consumer`,
    mixedBulkFailures(mixedBulkSurface, mixedBulkMutation(
      (source) => source.replace(`${attribute}=`, `missing_${attribute}=`),
    )).includes(`bulk:${mixedBulkConsumer.id}`));
}
check("Full Adoption Bulk rejects disabled selection in the adopted consumer",
  mixedBulkFailures(mixedBulkSurface, mixedBulkMutation(
    (source) => source.replace(/enableSelection(?=\s)/u, "enableSelection={false}"),
  )).includes(`bulk:${mixedBulkConsumer.id}`));
check("Full Adoption Bulk rejects a consumer-local lifecycle owner",
  mixedBulkFailures(mixedBulkSurface, mixedBulkMutation(
    (source) => source.replace("const instant =", "const [bulkPending] = useState(false); void bulkPending; const instant ="),
  )).includes(`bulk:${mixedBulkConsumer.id}`));
check("Full Adoption Bulk rejects a direct lifecycle bypass inside the adopted consumer",
  mixedBulkFailures(mixedBulkSurface, mixedBulkMutation(
    (source) => source.replaceAll("bulk: true", "bulk: false"),
  )).includes(`bulk:${mixedBulkConsumer.id}`));
check("Full Adoption Bulk rejects a missing canonical Data Runtime binding",
  mixedBulkFailures(mixedBulkSurface, mixedBulkMutation(
    (source) => source.replaceAll("useAdminEntityInstantMutation", "useLocalInstantMutation"),
  )).includes(`bulk:${mixedBulkConsumer.id}`));
for (const state of ["not_required", "adopted"] as const) {
  const changedConsumer = state === "not_required" ? mixedBulkConsumer : noBulkConsumer;
  check(`Full Adoption Bulk rejects a false ${state} child without inheriting sibling proof`,
    mixedBulkFailures({
      ...mixedBulkSurface,
      consumerAdoptionEvidence: mixedBulkSurface.consumerAdoptionEvidence.map((consumer) =>
        consumer.id === changedConsumer.id
          ? { ...consumer, contracts: { ...consumer.contracts, bulk: state, selection: state } }
          : consumer),
    }).includes(`bulk:${changedConsumer.id}`));
}
check("Full Adoption Bulk rejects omitted child coverage",
  mixedBulkFailures({ ...mixedBulkSurface,
    consumerAdoptionEvidence: mixedBulkSurface.consumerAdoptionEvidence.filter(
      (consumer) => consumer.id !== mixedBulkConsumer.id),
  }).includes("bulk"));
check("Full Adoption Bulk rejects a missing presentation binding",
  mixedBulkFailures({ ...mixedBulkSurface,
    consumerAdoptionEvidence: mixedBulkSurface.consumerAdoptionEvidence.map((consumer) =>
      consumer.id === mixedBulkConsumer.id ? { ...consumer, executableBindings: [] } : consumer),
  }).includes(`bulk:${mixedBulkConsumer.id}`));
check("Full Adoption Bulk rejects borrowing another child's page",
  mixedBulkFailures({ ...mixedBulkSurface,
    consumerAdoptionEvidence: mixedBulkSurface.consumerAdoptionEvidence.map((consumer) =>
      consumer.id === mixedBulkConsumer.id
        ? { ...consumer, pageSourceFile: noBulkConsumer.pageSourceFile }
        : consumer),
  }).includes(`bulk:${mixedBulkConsumer.id}`));
check("Full Adoption Bulk rejects enabling selection on a not_required child",
  mixedBulkFailures(mixedBulkSurface, new Map([[mixedBulkFile,
    mixedBulkSource.replaceAll("enableSelection={false}", "enableSelection"),
  ]])).includes(`bulk:${noBulkConsumer.id}`));

const columnPreferenceSourceGraph = collectCollectionSourceGraph(
  fullAdoptionFailureFixture,
);
const localColumnPreferenceOverrides = new Map(
  [...columnPreferenceSourceGraph].map(([sourceFile, source]) => [
    sourceFile,
    source.replaceAll(
      "saveAdminColumnPreferences",
      "saveLocalColumnPreferences",
    ),
  ]),
);
check(
  "failure path rejects a local Column Preferences owner",
  collectFullAdoptionContractFailures(
    fullAdoptionFailureFixture,
    fullAdoptionFailureClaim,
    { sourceOverrides: localColumnPreferenceOverrides },
  ).includes("columns"),
);

const localRuntimeOverrides = new Map(
  [...columnPreferenceSourceGraph].map(([sourceFile, source]) => [
    sourceFile,
    source.replaceAll(
      "useAdminEntityListController",
      "useLocalEntityListController",
    ),
  ]),
);
check(
  "failure path rejects a local Collection query Runtime owner",
  collectFullAdoptionContractFailures(
    fullAdoptionFailureFixture,
    fullAdoptionFailureClaim,
    { sourceOverrides: localRuntimeOverrides },
  ).includes("runtime"),
);

check(
  "failure path rejects a false Full Adoption claim for another surface",
  collectFullAdoptionContractFailures(fullAdoptionFailureFixture, {
    ...fullAdoptionFailureClaim,
    surfaceId: "false-full-adoption-fixture",
  }).includes("false_full_adoption"),
);
const genericClassificationFailureFixture = fullAdoptionSurfaces[0];
assert.ok(genericClassificationFailureFixture);
const genericClassificationFailureSource = readCollectionSurfaceEvidence(
  genericClassificationFailureFixture,
);
check(
  "failure path rejects an AdminEntityList consumer disguised as an explicit exception",
  collectCollectionSurfaceComplianceFailures(
    {
      ...genericClassificationFailureFixture,
      workflowClassification: "page_system_only",
      generic: false,
      collectionAdoption: "not_applicable",
      gridOwner: "not_applicable",
      dataRegistryEntities: [],
      paginationState: "not_required",
      paginationOwner: "not_applicable",
      queryMode: "specialized",
    },
    genericClassificationFailureSource,
  ).includes("generic_collection_misclassified_as_exception"),
);

const specializedClassificationFailureFixture = collectionSurfaces.find(
  (surface) =>
    surface.workflowClassification ===
      "specialized_data_owner_shared_collection_presentation" &&
    surface.gridOwner === "AdminDataGrid" &&
    surface.queryMode === "bounded-client" &&
    surface.columnVisibility === "shared_optional_columns" &&
    surface.rowActionsState === "adopted",
);
assert.ok(specializedClassificationFailureFixture);
const specializedClassificationFailureSource = readCollectionSurfaceEvidence(
  specializedClassificationFailureFixture,
);
check(
  "failure path rejects Specialized Adoption without shared Grid evidence",
  collectCollectionSurfaceComplianceFailures(
    specializedClassificationFailureFixture,
    specializedClassificationFailureSource.replaceAll(
      "<AdminDataGrid",
      "<MissingAdminDataGrid",
    ),
  ).includes("specialized_grid_evidence"),
);
check(
  "failure path rejects Specialized Adoption without bounded-client Runtime evidence",
  collectCollectionSurfaceComplianceFailures(
    specializedClassificationFailureFixture,
    specializedClassificationFailureSource.replaceAll(
      "useAdminBoundedClientPagination",
      "missingBoundedClientPagination",
    ),
  ).includes("specialized_query_contract"),
);
check(
  "failure path rejects Specialized Adoption without shared Toolbar evidence",
  collectCollectionSurfaceComplianceFailures(
    specializedClassificationFailureFixture,
    specializedClassificationFailureSource.replaceAll(
      "AdminEntityListFilters",
      "MissingEntityListFilters",
    ),
  ).includes("specialized_toolbar_contract"),
);
check(
  "failure path rejects Specialized Adoption without shared Columns evidence",
  collectCollectionSurfaceComplianceFailures(
    specializedClassificationFailureFixture,
    specializedClassificationFailureSource.replaceAll(
      "AdminColumnVisibilityMenu",
      "MissingColumnVisibilityMenu",
    ),
  ).includes("specialized_columns_contract"),
);
check(
  "failure path rejects Specialized Adoption without shared Row Actions evidence",
  collectCollectionSurfaceComplianceFailures(
    specializedClassificationFailureFixture,
    specializedClassificationFailureSource.replaceAll(
      "AdminDataGridRowActions",
      "MissingDataGridRowActions",
    ),
  ).includes("specialized_row_actions_contract"),
);
check(
  "failure path rejects Specialized Adoption without shared Pagination evidence",
  collectCollectionSurfaceComplianceFailures(
    specializedClassificationFailureFixture,
    specializedClassificationFailureSource.replaceAll(
      "AdminTablePagination",
      "MissingTablePagination",
    ),
  ).includes("specialized_pagination_contract"),
);

const explicitExceptionFailureFixture = collectionSurfaces.find(
  (surface) =>
    surface.workflowClassification === "fixed_structure_not_paginated",
);
assert.ok(explicitExceptionFailureFixture);
check(
  "failure path rejects an explicit fixed-structure exception without architectural evidence",
  collectCollectionSurfaceComplianceFailures({
    ...explicitExceptionFailureFixture,
    genuineExceptions: [],
    exceptionRationale: null,
  }).includes("fixed_structure_exception_contract"),
);
check(
  "dashboard, card catalog, report, and recovery inventory states match their concrete commands",
  collectionSurfaces.find(
    (surface) => surface.id === "dashboard-recent-content",
  )?.sourceOwner ===
    "src/lib/admin/dashboard/load-admin-dashboard.ts#loadAdminDashboard" &&
    collectionSurfaces
      .find((surface) => surface.id === "dashboard-recent-content")
      ?.presentationSourceFiles.includes(
        "src/components/admin/dashboard/AdminDashboardView.tsx",
      ) &&
    collectionSurfaces.find(
      (surface) => surface.id === "dashboard-recent-content",
    )?.workflowClassification === "fixed_structure_not_paginated" &&
    collectionSurfaces.find(
      (surface) => surface.id === "dashboard-recent-content",
    )?.rowActionsState === "adopted" &&
    collectionSurfaces.find(
      (surface) => surface.id === "dashboard-recent-content",
    )?.rowActionsOwner === "shared_admin_row_actions" &&
    collectionSurfaces
      .find((surface) => surface.id === "blocks-library-hub")
      ?.presentationSourceFiles.includes(
        "src/app/admin/pages-blocks/blocks/page.tsx",
      ) &&
    collectionSurfaces.find(
      (surface) => surface.id === "topics-without-image-report",
    )?.rowActionsState === "adopted" &&
    manifestEntities.includes("topics_without_image") &&
    collectionSurfaces
      .find((surface) => surface.id === "media-recovery-queue")
      ?.presentationSourceFiles.includes(paths.mediaRecovery) &&
    collectionSurfaces.find((surface) => surface.id === "media-recovery-queue")
      ?.workflowClassification === "page_system_only" &&
    collectionSurfaces.find((surface) => surface.id === "media-recovery-queue")
      ?.rowActionsState === "not_applicable",
);
check(
  "Collection global closure claim matches executable Full Adoption coverage",
  ADMIN_COLLECTION_SURFACE_ADOPTION.globalClosed ===
    (partialAdoptionSurfaces.length === 0 &&
      fullAdoptionContractFailures.length === 0 &&
      derivedCollectionClosureBlockers.length === 0) &&
    closureStateIsConsistent(
      ADMIN_COLLECTION_SURFACE_ADOPTION.globalClosed,
      ADMIN_COLLECTION_SURFACE_ADOPTION.globalClosureBlockers,
    ),
);
check(
  "Project Residential and Commercial routes share one consumer and action declaration",
  collectionSurfaces
    .find((surface) => surface.id === "projects-residential-commercial")
    ?.routes.join("|") ===
    "/admin/projects/residential|/admin/projects/commercial" &&
    collectionSurfaces
      .find((surface) => surface.id === "projects-residential-commercial")
      ?.presentationSourceFiles.join("|") === paths.projectsList &&
    projectsColumnsSource.includes("copyPublicLink:") &&
    projectsColumnsSource.includes("visibility:") &&
    projectsColumnsSource.includes("onVisibility") &&
    projectsColumnsSource.includes("onToggleFeatured") &&
    projectsColumnsSource.includes("onDuplicate") &&
    projectsColumnsSource.includes('archive: { access: "hidden" }'),
);

check(
  "primary header/body de-stick at and below 640px only",
  (entityListTableSource.match(/max-\[640px\]:static/g)?.length ?? 0) >= 2 &&
    (entityListTableSource.match(/min-\[641px\]:sticky/g)?.length ?? 0) >= 2 &&
    !entityListTableSource.includes("max-sm:static"),
);
check(
  "checkbox and actions remain logical-edge sticky while primary de-sticks",
  entityListTableSource.includes("sticky start-0") &&
    dataGridSource.includes(
      'data-admin-grid-sticky={sticky ? "inline-start"',
    ) &&
    dataGridSource.includes('data-admin-grid-sticky="inline-end"') &&
    dataGridSource.includes("sticky end-0"),
);

check(
  "Information and More use separate initial height estimates",
  rendererSource.includes("ROW_ACTION_MENU_ESTIMATED_HEIGHT") &&
    rendererSource.includes("ROW_ACTION_INFORMATION_ESTIMATED_HEIGHT") &&
    /panelView\s*===\s*["']information["'][\s\S]{0,160}?ROW_ACTION_INFORMATION_ESTIMATED_HEIGHT[\s\S]{0,120}?ROW_ACTION_MENU_ESTIMATED_HEIGHT/.test(
      rendererSource,
    ),
);
check(
  "specialized collection presentation and fixed surfaces declare pagination truthfully",
  collectionSurfaces.find((surface) => surface.id === "media-library")
    ?.workflowClassification ===
    "specialized_data_owner_shared_collection_presentation" &&
    collectionSurfaces.find((surface) => surface.id === "media-library")
      ?.paginationState === "adopted" &&
    collectionSurfaces.find((surface) => surface.id === "media-library")
      ?.paginationOwner === "AdminTablePagination" &&
    collectionSurfaces.find((surface) => surface.id === "media-library")
      ?.queryMode === "specialized" &&
    collectionSurfaces.find((surface) => surface.id === "projects-hub")
      ?.queryMode === "small-fixed" &&
    collectionSurfaces.find(
      (surface) => surface.id === "dashboard-recent-content",
    )?.paginationState === "not_required" &&
    collectionSurfaces.find(
      (surface) => surface.id === "topics-without-image-report",
    )?.paginationOwner === "AdminTablePagination",
);
check(
  "nested eligible collections are separate from their specialized page shells",
  [
    "page-composition-shell",
    "page-block-assignments",
    "menu-editor-shell",
    "menu-items",
    "footer-builder-shell",
    "footer-fixed-slots",
    "footer-manual-links",
    "block-template-libraries",
  ].every((surfaceId) =>
    collectionSurfaces.some((surface) => surface.id === surfaceId),
  ) &&
    ["page-block-assignments", "menu-items"].every((surfaceId) => {
      const surface = collectionSurfaces.find(
        (candidate) => candidate.id === surfaceId,
      );
      return (
        surface?.collectionAdoption === "adopted" &&
        surface.rowActionsOwner === "shared_admin_row_actions" &&
        surface.paginationOwner === "AdminTablePagination"
      );
    }) &&
    collectionSurfaces.find((surface) => surface.id === "footer-manual-links")
      ?.collectionAdoption === "not_applicable" &&
    collectionSurfaces.find((surface) => surface.id === "footer-manual-links")
      ?.gridOwner === "AdminDataGrid",
);
check(
  "persisted reorder surfaces delegate to their atomic domain contracts",
  ["page-block-assignments", "menu-items"].every((surfaceId) => {
    const surface = collectionSurfaces.find(
      (candidate) => candidate.id === surfaceId,
    );
    return (
      surface?.reorderOwner === "domain_owned_atomic_reorder" &&
      surface.requiredAdoption.length === 0 &&
      surface.genuineExceptions.length === 0
    );
  }) &&
    collectionSurfaces.find((surface) => surface.id === "footer-manual-links")
      ?.reorderOwner === "domain_owned_atomic_reorder",
);
const pageAssignmentsSource = read(paths.pageAssignments);
const pageAssignmentsGridSource = read(paths.pageAssignmentsGrid);
const menuItemsSource = read(paths.menuItems);
const pageReorderPath = join(
  ROOT,
  "src/app/admin/pages-blocks/pages/page-actions/assignment-reorder.ts",
);
const menuReorderPath = join(
  ROOT,
  "src/app/admin/pages-blocks/menus/menu-actions/reorder.ts",
);
const pageReorderSource = readFileSync(pageReorderPath, "utf8");
const menuReorderSource = readFileSync(menuReorderPath, "utf8");
check(
  "Page and Menu reorder expose only their atomic aggregate mutation paths",
  !existsSync(
    join(
      ROOT,
      "src/app/admin/pages-blocks/pages/[id]/page-blocks/use-page-blocks-reorder.ts",
    ),
  ) &&
    existsSync(
      join(
        ROOT,
        "src/app/admin/pages-blocks/pages/page-actions/assignment-reorder.ts",
      ),
    ) &&
    existsSync(
      join(ROOT, "src/app/admin/pages-blocks/menus/menu-actions/reorder.ts"),
    ) &&
    pageReorderSource.includes('mutatePageComposition(pageId, "reorder"') &&
    menuReorderSource.includes('mutateMenuTree(menuId, "reorder"') &&
    [pageReorderSource, menuReorderSource].every(
      (source) =>
        !source.includes("getSupabaseAdmin") &&
        !source.includes(".from(") &&
        !source.includes("Promise.all"),
    ) &&
    pageAssignmentsSource.includes("reorderPageComposition(") &&
    menuItemsSource.includes("reorderMenuItems(") &&
    !menuItemsSource.includes("moveMenuItemSortOrder") &&
    !menuItemsSource.includes("requestSubmit") &&
    !read(paths.pageActions).includes("movePageBlockAssignment") &&
    !read(paths.pageActionIndex).includes("movePageBlockAssignment") &&
    !read(paths.menuActions).includes("moveMenuItemSortOrder") &&
    !read(paths.menuActionIndex).includes("moveMenuItemSortOrder") &&
    read(paths.pageActions).includes("reorderPageComposition") &&
    read(paths.pageActionIndex).includes("reorderPageComposition") &&
    read(paths.menuActions).includes("reorderMenuItems") &&
    read(paths.menuActionIndex).includes("reorderMenuItems"),
);
check(
  "Page Assignments adopts the shared bounded-client URL/history owner",
  collectionSurfaces.find((surface) => surface.id === "page-block-assignments")
    ?.queryMode === "bounded-client" &&
    pageAssignmentsSource.includes("useAdminBoundedClientPagination") &&
    pageAssignmentsSource.includes('mode: "bounded-client"') &&
    pageAssignmentsSource.includes("queryContract") &&
    pageAssignmentsSource.includes(
      "onQueryPatch={pagination.applyQueryPatch}",
    ) &&
    pageAssignmentsSource.includes("pagination.resetPage()") &&
    !pageAssignmentsGridSource.includes("summary={`${totalCount}") &&
    pageAssignmentsSource.includes("totalCount={pagination.totalCount}") &&
    !pageAssignmentsSource.includes("useSearchParams") &&
    !pageAssignmentsSource.includes("applyAdminEntityUrlPatch") &&
    !pageAssignmentsSource.includes("window.history") &&
    !pageAssignmentsSource.includes("const [currentPage") &&
    !pageAssignmentsSource.includes("Math.ceil(table.rows.length") &&
    !pageAssignmentsSource.includes("table.rows.slice(") &&
    read(paths.boundedPagination).includes("useSearchParams") &&
    read(paths.boundedPagination).includes("queryContract.matchesRow") &&
    read(paths.boundedPagination).includes(
      "const applyQueryPatch = useCallback",
    ) &&
    read(paths.boundedPagination).includes("window.history[behavior") &&
    read(paths.boundedPagination).includes("window.history.replaceState(null") &&
    read(paths.boundedPagination).includes("currentPageSize") &&
    !read(paths.boundedPagination).includes("useRouter") &&
    read(paths.boundedPagination).includes("previousDatasetKey"),
);

const syntheticAssignmentRows = Array.from(
  { length: 23 },
  (_, index) => `assignment-${index + 1}`,
);
const initialAssignmentParams = new URLSearchParams(
  "tab=modules&seo_notice=saved&page=2",
);
const initialAssignmentPagination = resolveClientPagination(
  syntheticAssignmentRows.length,
  initialAssignmentParams.get("page"),
  initialAssignmentParams.get("limit"),
);
const nextAssignmentParams = writeAdminBoundedClientPaginationParams(
  initialAssignmentParams,
  { page: 3, pageSize: initialAssignmentPagination.pageSize },
);
const previousAssignmentParams = writeAdminBoundedClientPaginationParams(
  nextAssignmentParams,
  { page: 2, pageSize: initialAssignmentPagination.pageSize },
);
const resizedAssignmentParams = writeAdminBoundedClientPaginationParams(
  previousAssignmentParams,
  { page: 1, pageSize: 20 },
);
const assignmentHistory = [
  initialAssignmentParams.toString(),
  nextAssignmentParams.toString(),
  previousAssignmentParams.toString(),
  resizedAssignmentParams.toString(),
];
const backAssignmentParams = new URLSearchParams(assignmentHistory.at(-2));
const forwardAssignmentParams = new URLSearchParams(assignmentHistory.at(-1));
const nextAssignmentPagination = resolveClientPagination(
  syntheticAssignmentRows.length,
  nextAssignmentParams.get("page"),
  nextAssignmentParams.get("limit"),
);
const previousAssignmentPagination = resolveClientPagination(
  syntheticAssignmentRows.length,
  previousAssignmentParams.get("page"),
  previousAssignmentParams.get("limit"),
);
const resizedAssignmentPagination = resolveClientPagination(
  syntheticAssignmentRows.length,
  resizedAssignmentParams.get("page"),
  resizedAssignmentParams.get("limit"),
);
const backAssignmentPagination = resolveClientPagination(
  syntheticAssignmentRows.length,
  backAssignmentParams.get("page"),
  backAssignmentParams.get("limit"),
);
const forwardAssignmentPagination = resolveClientPagination(
  syntheticAssignmentRows.length,
  forwardAssignmentParams.get("page"),
  forwardAssignmentParams.get("limit"),
);
check(
  "bounded-client pagination changes next/previous/size rows and restores Back/Forward state",
  initialAssignmentPagination.page === 2 &&
    initialAssignmentPagination.pageSize === 10 &&
    sameOrderedValues(
      slicePageRows(
        syntheticAssignmentRows,
        initialAssignmentPagination.page,
        initialAssignmentPagination.pageSize,
      ),
      syntheticAssignmentRows.slice(10, 20),
    ) &&
    nextAssignmentParams.get("page") === "3" &&
    sameOrderedValues(
      slicePageRows(
        syntheticAssignmentRows,
        nextAssignmentPagination.page,
        nextAssignmentPagination.pageSize,
      ),
      syntheticAssignmentRows.slice(20, 23),
    ) &&
    previousAssignmentParams.get("page") === "2" &&
    sameOrderedValues(
      slicePageRows(
        syntheticAssignmentRows,
        previousAssignmentPagination.page,
        previousAssignmentPagination.pageSize,
      ),
      syntheticAssignmentRows.slice(10, 20),
    ) &&
    resizedAssignmentParams.get("page") === null &&
    resizedAssignmentParams.get("limit") === "20" &&
    sameOrderedValues(
      slicePageRows(
        syntheticAssignmentRows,
        resizedAssignmentPagination.page,
        resizedAssignmentPagination.pageSize,
      ),
      syntheticAssignmentRows.slice(0, 20),
    ) &&
    backAssignmentPagination.page === 2 &&
    backAssignmentPagination.pageSize === 10 &&
    forwardAssignmentPagination.page === 1 &&
    forwardAssignmentPagination.pageSize === 20 &&
    resizedAssignmentParams.get("tab") === "modules" &&
    resizedAssignmentParams.get("seo_notice") === "saved",
);
check(
  "shared Pagination delegates range and URL math without owning Busy state",
  read(paths.pagination).includes("computePageRange") &&
    read(paths.pagination).includes("buildAdminEntityListHref") &&
    read(paths.pagination).includes(
      'data-admin-table-pagination-busy="false"',
    ) &&
    !read(paths.pagination).includes("pending?: boolean") &&
    !read(paths.pagination).includes("disabled={pending") &&
    !read(paths.pagination).includes("aria-busy={pending}"),
);
check(
  "AdminDataGrid owns one compact full-height divided cell surface for every Block Library family",
  read(paths.dataGrid).includes("ADMIN_DATA_GRID_BODY_ROW_CELL_CLASSES") &&
    read(paths.dataGrid).includes("[&>*]:self-stretch") &&
    read(paths.dataGrid).includes("[&>*]:px-1.5") &&
    read(paths.dataGrid).includes("[&>*+*]:border-s") &&
    read(paths.dataGrid).includes("columnGap: 0") &&
    read(paths.renderer).includes("sticky = false") &&
    [
      paths.blockModuleManager,
      paths.contentBlockManager,
      paths.heroBlockManager,
      paths.blockTemplateSummary,
    ].every((sourceFile) =>
      read(sourceFile).includes("ADMIN_DATA_GRID_ACTION_COLUMNS.threeCompact"),
    ),
);
const redirectsClientSource = read(paths.redirects);
const redirectsActionsSource = read(paths.redirectsActions);
const activitySource = read(paths.activityLog);
const reportSource = read(paths.topicsWithoutImage);
check(
  "new server-page adopters normalize out-of-range pages at their thin adapters",
  [
    paths.redirectsAdapter,
    paths.activityLoader,
    paths.reportAdapter,
    paths.projectsAdapter,
  ].every((sourceFile) =>
    read(sourceFile).includes("loadNormalizedAdminEntityListPage"),
  ) &&
    read(paths.dataAdapter).includes("for (let attempt = 0;") &&
    read(paths.dataAdapter).includes(
      "throw new AdminEntityListPageNormalizationError",
    ),
);
async function assertThinAdapterPageNormalization(
  normalize: typeof loadNormalizedAdminEntityListPage,
) {
  for (const [requestedPage, rejectRange, totalRows, expectedPages] of [
    [2, false, 23, [2]],
    [999999, false, 23, [999999, 3]],
    [999999, true, 23, [999999, 1, 3]],
    [999999, true, 0, [999999, 1]],
  ] as const) {
    const reads: number[] = [];
    const result = await normalize({
      requestedPage,
      pageSize: 10,
      loadPage: async (page) => {
        reads.push(page);
        if (rejectRange && page === requestedPage) {
          throw Object.assign(new Error("structured range rejection"), { code: "PGRST103" });
        }
        return { rows: totalRows ? [page] : [], totalRows };
      },
    });
    const page = expectedPages[expectedPages.length - 1];
    assert.deepEqual(reads, expectedPages);
    assert.deepEqual(result, {
      rows: totalRows ? [page] : [], totalRows, page,
      totalPages: Math.max(1, Math.ceil(totalRows / 10)),
    });
  }
  for (const [requestedPage, error] of [
    [999999, Object.assign(new Error("permission rejection"), { code: "42501" })],
    [999999, new Error("Requested range not satisfiable")],
    [1, Object.assign(new Error("first page rejection"), { code: "PGRST103" })],
  ] as const) {
    let reads = 0;
    await assert.rejects(normalize({
      requestedPage, pageSize: 10,
      loadPage: async () => { reads += 1; throw error; },
    }), (actual) => actual === error);
    assert.equal(reads, 1);
  }
  for (const maxReads of [1, 2, 3]) {
    const reads: number[] = [];
    await assert.rejects(normalize({
      requestedPage: 999999, pageSize: 10, maxReads,
      loadPage: async (page) => {
        reads.push(page);
        if (page !== 1) {
          throw Object.assign(new Error("shrinking range rejection"), { code: "PGRST103" });
        }
        return { rows: [1], totalRows: 23 };
      },
    }), (error: unknown) => error instanceof Error &&
      error.name === "AdminEntityListPageNormalizationError" &&
      "attempts" in error && error.attempts === maxReads);
    assert.deepEqual(reads, [999999, 1, 3].slice(0, maxReads));
  }
}
await assertThinAdapterPageNormalization(loadNormalizedAdminEntityListPage);
check("thin adapters use actual bounded normalization, preserve errors, and reject inconsistent results", true);
check(
  "legacy collection query, URL, and pager owners are removed",
  !redirectsActionsSource.includes("listRedirects(") &&
    !redirectsActionsSource.includes("redirectWithMessage") &&
    !redirectsActionsSource.includes('from "next/navigation"') &&
    !redirectsClientSource.includes("setRows(") &&
    !read(paths.redirectsFilters).includes("useRouter") &&
    !activitySource.includes("useRouter") &&
    !activitySource.includes("listAuditLogsAction") &&
    !existsSync(join(ROOT, "src/app/admin/activity-log/actions.ts")) &&
    !reportSource.includes("pageHref") &&
    !reportSource.includes('method="get"'),
);
check(
  "new Data Runtime adopters retain visible failure paths without false empty states",
  redirectsClientSource.includes("controller.error") &&
    activitySource.includes("controller.error") &&
    reportSource.includes("controller.error") &&
    !read("src/app/admin/seo/redirects/page.tsx").includes("catch(() => [])"),
);
check(
  "Data Runtime restores visible Back and Forward state for draft-filter adopters",
  read(paths.dataController).includes('addEventListener("popstate"') &&
    activitySource.includes("controller.query") &&
    reportSource.includes("controller.query") &&
    redirectsClientSource.includes("createRedirectsCollectionToolbar") &&
    redirectsClientSource.includes("search: controller.query.search") &&
    redirectsClientSource.includes("status: controller.query.filters.status") &&
    redirectsClientSource.includes(
      "redirectType: controller.query.filters.redirectType",
    ),
);
check(
  "route-locked Project queries reapply their invariant on every transition and Back or Forward restoration",
  read(paths.dataController).includes("constrainQuery?:") &&
    read(paths.dataController).includes(
      "const resolved = applyQueryConstraint(candidate)",
    ) &&
    read(paths.dataController).includes(
      "const restored = applyQueryConstraint(normalized)",
    ) &&
    read(paths.dataController).includes("window.history.replaceState") &&
    read(paths.projectsList).includes("withLockedProjectType") &&
    read(paths.projectsList).includes("constrainQuery,"),
);
check(
  "Activity Log server pagination uses a deterministic id tie-breaker",
  read(paths.activityLoader).includes(
    '.order("created_at", { ascending: filters.sortDirection === "asc" })',
  ) &&
    read(paths.activityLoader).includes(
      '.order("id", { ascending: filters.sortDirection === "asc" })',
    ),
);
check(
  "Redirects delegates filter presentation and query state to shared owners",
  read(paths.redirectsFilters).includes("AdminEntityListFilters") &&
    read(paths.redirectsFilters).includes("onQueryPatch") &&
    !read(paths.redirectsFilters).includes("useRouter"),
);


function verifyServerPageSearchDelegationControls() {
  const rootFile = paths.redirectsAdapter;
  const alias = 'import { buildAdminListSearchOrFilter as search } from "../admin-list-search"; export function load(q:string){ return search(["title"], q); }';
  assert.equal(verifyServerPageSearchDelegation(new Map([[rootFile, alias]])), true);
  for (const source of [
    'export const note = "buildAdminListSearchOrFilter"; // buildAdminListSearchOrFilter is not called',
    'import { buildAdminListSearchOrFilter } from "../admin-list-search"; export const unused = true;',
  ]) assert.throws(() => verifyServerPageSearchDelegation(new Map([[rootFile, source]])));
  const foreign = "src/lib/admin/redirects/controlled-search-owner.ts";
  assert.throws(() => verifyServerPageSearchDelegation(new Map([
    [rootFile, 'import { buildAdminListSearchOrFilter } from "./controlled-search-owner"; export function load(q:string){ return buildAdminListSearchOrFilter(["title"], q); }'],
    [foreign, 'export function buildAdminListSearchOrFilter(){ return "local replacement"; }'],
  ])));
  assert.throws(() => verifyServerPageSearchDelegation(new Map(), (fields, term) =>
    term === "50%" ? 'title.ilike."%50%"' : buildAdminListSearchOrFilter(fields, term)));
  assert.throws(() => verifyServerPageSearchDelegation(new Map(), (fields, term) =>
    buildAdminListSearchOrFilter(fields.map(field => field === "title,deleted_at" ? "title" : field), term)));
  return 6;
}

function verifyServerPageSearchDelegation(
  sourceOverrides: SourceOverrides = new Map(),
  build: typeof buildAdminListSearchOrFilter = buildAdminListSearchOrFilter,
) {
  for (const sourceFile of [paths.redirectsAdapter, paths.activityLoader, paths.reportQuery]) {
    const graph = collectExecutableSourceGraph({
      root: ROOT, entrySourceFiles: [sourceFile], sourceOverrides, symbolAware: true,
    });
    assert.ok(graphUsesExecutableBinding({
      root: ROOT, graph, sourceOverrides,
      bindings: [{ sourceFile: paths.adminListSearch, exportNames: ["buildAdminListSearchOrFilter"] }],
    }), sourceFile + ": executable search delegation must reach the canonical owner");
  }
  assert.equal(build(["title"], "   "), "");
  assert.equal(build(["title"], "ordinary text"), 'title.ilike."%ordinary text%"');
  assert.equal(build(["title"], "50%"), "title.ilike." + JSON.stringify("%50\\%%"));
  assert.equal(build(["title"], "a*.b"), "title.imatch." + JSON.stringify("a\\*\\.b"));
  assert.throws(() => build(["title,deleted_at"], "literal"), TypeError);
  return true;
}

check(
  "server-page search consumers delegate escaping to their authoritative query owners",
  verifyServerPageSearchDelegation() &&
    read(paths.projectsAdapter).includes("p_search: query.search") &&
    read(paths.projectPublishing).includes("v_search_pattern") &&
    read(paths.projectPublishing).includes("ilike v_search_pattern") &&
    !read(paths.redirectsAdapter).includes("sanitizeRedirectSearch") &&
    !read(paths.projectsAdapter).includes("sanitizeProjectSearch"),
);
check("search delegation retains alias support and rejects five ownership or behavior counterexamples", verifyServerPageSearchDelegationControls() === 6);
check(
  "topics-without-image adapter delegates canonical sort direction to the domain read",
  read(paths.reportAdapter).includes("sortDirection: query.sort.direction") &&
    read(paths.reportQuery).includes(
      'const ascending = input.sortDirection === "asc"',
    ) &&
    read(paths.reportQuery).includes('.order("updated_at", { ascending,'),
);
check(
  "floating position remeasures panel content and all viewport/scroll changes",
  floatingPositionSource.includes("floating.scrollHeight") &&
    floatingPositionSource.includes("ResizeObserver") &&
    floatingPositionSource.includes("observer.observe(anchor)") &&
    floatingPositionSource.includes("repositionKey") &&
    floatingPositionSource.includes(
      'window.addEventListener("scroll", updatePosition, true)',
    ) &&
    floatingPositionSource.includes(
      'window.addEventListener("resize", updatePosition)',
    ) &&
    floatingPositionSource.includes(
      'window.visualViewport?.addEventListener("resize", updatePosition)',
    ) &&
    floatingPositionSource.includes(
      'window.visualViewport?.addEventListener("scroll", updatePosition)',
    ),
);
check(
  "floating position measures the rendered border box without integer-rounding underflow",
  floatingPositionSource.includes("styles.borderTopWidth") &&
    floatingPositionSource.includes("styles.borderBottomWidth") &&
    floatingPositionSource.includes(
      "floating.getBoundingClientRect().height - floating.clientHeight",
    ) &&
    floatingPositionSource.includes(
      "Math.ceil(floating.scrollHeight + boxAdjustment)",
    ) &&
    !floatingPositionSource.includes(
      "floating.offsetHeight - floating.clientHeight",
    ),
);
check(
  "Information slides fully inside the viewport before enabling one panel scroll",
  floatingPositionSource.includes("requestedHeight <= viewportHeight") &&
    floatingPositionSource.includes("maxHeight: requestedHeight") &&
    floatingPositionSource.includes("const top = clamp(") &&
    floatingPositionSource.includes("const bottom = clamp(") &&
    floatingPositionSource.includes("top: viewportPadding") &&
    floatingPositionSource.includes("maxHeight: viewportHeight"),
);
check(
  "floating position closes safely when its anchor is no longer renderable",
  floatingPositionSource.includes("!anchor.isConnected") &&
    floatingPositionSource.includes("anchor.getClientRects().length === 0") &&
    floatingPositionSource.includes("onAnchorInvalid?.()") &&
    floatingPositionSource.includes("new MutationObserver") &&
    rendererSource.includes("onAnchorInvalid: closeAndReturnFocus"),
);
check(
  "Information uses the system scrollbar and prevents page scroll chaining",
  rendererSource.includes("ADMIN_SCROLLBAR_VISUAL_CLASSES") &&
    rendererSource.includes("overscroll-contain") &&
    rendererSource.includes('document.body.style.overflow = "hidden"') &&
    rendererSource.includes(
      "document.body.style.overflow = previousOverflow",
    ) &&
    !rendererSource.includes("max-h-[min(340px"),
);

check(
  "shared confirmation snapshots the allowed command above row lifetime",
  floatingLayerSource.includes("AdminEntityListConfirmationSnapshot") &&
    floatingLayerSource.includes("openConfirmation") &&
    floatingLayerSource.includes("<AdminConfirmDialog") &&
    rendererSource.includes(
      "const snapshot: AdminEntityListConfirmationSnapshot",
    ) &&
    rendererSource.includes("onConfirm: target.onSelect") &&
    rendererSource.includes("floating.openConfirmation(snapshot)") &&
    !rendererSource.includes("confirmingTarget") &&
    !rendererSource.includes("setConfirmingKind"),
);
check(
  "bulk confirmation uses the same owner and fails closed when unavailable",
  entityListSource.includes("getBulkConfirmation") &&
    entityListSource.includes("floating.openConfirmation({") &&
    entityListSource.includes("onConfirm: () => executeBulk(action, ids)") &&
    entityListSource.includes("لم يبدأ الإجراء") &&
    entityListSource.indexOf("floating.openConfirmation({") <
      entityListSource.indexOf("onConfirm: () => executeBulk(action, ids)") &&
    !entityListSource.includes("if (!confirmation || !floating)"),
);
check(
  "shared confirmation closes only after success and remains retryable after failure",
  floatingLayerSource.includes("await activeConfirmation.onConfirm()") &&
    floatingLayerSource.includes(
      "current === activeConfirmation ? null : current",
    ) &&
    confirmationSource.includes("invokingRef.current") &&
    confirmationSource.includes("if (failed)") &&
    confirmationSource.includes("data-admin-confirm-submit") &&
    confirmationSource.includes("Keep the dialog open"),
);
check(
  "shared confirmation owns live invocation pending independently of row snapshots",
  confirmationSource.includes("const busy = pending || invoking") &&
    confirmationSource.includes("invokingRef.current = true") &&
    confirmationSource.includes("await confirmRef.current()") &&
    confirmationSource.includes("disabled={busy || confirmDisabled}") &&
    rendererSource.includes("await activeConfirmation.onConfirm()") &&
    floatingLayerSource.includes("await activeConfirmation.onConfirm()"),
);
const usersRolesSource = read(paths.usersRoles);
const usersFormSource = read(paths.usersForm);
check(
  "Users collection and edit status changes adopt shared confirmation with pending, retry, and focus return",
  usersRolesSource.includes("<AdminEntityList<") &&
    usersRolesSource.includes(
      "await setAdminUserActiveAction(row.id, nextActive)",
    ) &&
    usersRolesSource.includes("await deleteAdminUserAction(row.id)") &&
    /confirmation\s*:\s*\{[\s\S]{0,240}?mode\s*:\s*["']shared["']/.test(
      usersRolesSource,
    ) &&
    usersFormSource.includes("<AdminFormRuntime<AdminUserEntityListRow>") &&
    usersFormSource.includes("<AdminConfirmDialog") &&
    usersFormSource.includes("pending={pending}") &&
    usersFormSource.includes("data-admin-users-edit-save") &&
    usersFormSource.includes("resolveReturnFocus={() =>") &&
    usersFormSource.includes("getForm(formId)?.requestSubmit()") &&
    !usersRolesSource.includes("window.confirm") &&
    !usersFormSource.includes("window.confirm") &&
    !usersRolesSource.includes("/api/"),
);
check(
  "confirmation restores focus through a connected target after optimistic row removal",
  rendererSource.includes("createReturnFocusResolver") &&
    rendererSource.includes(
      "trigger?.isConnected && isDocumentTabbable(trigger)",
    ) &&
    rendererSource.includes("firstVisibleMore") &&
    confirmationSource.includes("configuredReturnFocusResolver") &&
    confirmationSource.includes("focusTarget?.isConnected"),
);
check(
  "Row Actions correction creates no native or parallel mutation runtime",
  ![
    rendererSource,
    floatingLayerSource,
    floatingPositionSource,
    entityListSurfaceSource,
  ].some((source) => source.includes("window.confirm")) &&
    !floatingLayerSource.includes("useAdminEntityInstantMutation") &&
    !rendererSource.includes("useAdminEntityInstantMutation"),
);

check(
  "No Row Actions consumer declares a specialized parallel adapter",
  manifestEntries.flatMap((entry) =>
    Object.entries(entry.actions)
      .filter(([, state]) => String(state) === "specialized_adapter")
      .map(([action]) => `${entry.entity}:${action}`),
  ).length === 0,
);

const instantInteraction =
  ADMIN_ROW_ACTIONS_CAPABILITY_ADOPTION.instantMutationInteraction;
const directInstantConsumers = instantInteraction.directConsumers;
const domainOwnedRowLifecycleConsumers =
  instantInteraction.domainOwnedRowLifecycleConsumers;
const rowAScope = resolveAdminInstantMutationInteraction({
  rowId: 11,
  rowPendingActions: [{ rowId: 11, action: "visibility" }],
  bulkPendingAction: null,
});
const rowBScope = resolveAdminInstantMutationInteraction({
  rowId: 12,
  rowPendingActions: [{ rowId: 11, action: "visibility" }],
  bulkPendingAction: null,
});
const bulkScope = resolveAdminInstantMutationInteraction({
  rowId: 12,
  rowPendingActions: [],
  bulkPendingAction: "bulk-delete",
});
check(
  "Instant Mutation scopes pending to the active row while unrelated rows stay interactive",
  rowAScope.row.pendingAction === "visibility" &&
    rowAScope.row.isPending &&
    !rowBScope.row.isPending &&
    rowBScope.bulk.isBlocked,
);
check(
  "Bulk Mutation keeps busy state inside the Bulk interaction contract",
  bulkScope.bulk.isPending &&
    bulkScope.bulk.isBlocked &&
    !bulkScope.row.isPending &&
    bulkScope.row.pendingAction === null,
);
check(
  "same-query post-success reconciliation remains separate from Query pending",
  resolveAdminEntityListInteractionState({
    isPending: false,
    isPlaceholderData: false,
    isFetching: true,
  }).revalidating &&
    !resolveAdminEntityListInteractionState({
      isPending: false,
      isPlaceholderData: false,
      isFetching: true,
    }).queryPending &&
    resolveAdminEntityListInteractionState({
      isPending: false,
      isPlaceholderData: true,
      isFetching: true,
    }).queryPending,
);
check(
  "Instant Mutation inventory is unique, complete, and adopts the scoped owner contract",
  new Set(directInstantConsumers).size === directInstantConsumers.length &&
    directInstantConsumers.every((sourceFile) => {
      const source = read(sourceFile);
      return (
        (source.includes("useAdminEntityInstantMutation") ||
          source.includes("useAdminBoundedClientInstantMutation")) &&
        source.includes("getRowInteraction") &&
        !source.includes("pendingRowId") &&
        !source.includes("setPendingRowId")
      );
    }),
);
check(
  "Menu tables keep atomic domain writes while adopting shared Busy, feedback, and fixed-column contracts",
  [
    "src/app/admin/pages-blocks/menus/MenusTableClient.tsx",
    "src/app/admin/pages-blocks/menus/MenuItemsTableClient.tsx",
  ].every((sourceFile) => {
    const source = read(sourceFile);
    return (
      source.includes("useAdminBoundedClientInstantMutation") &&
      source.includes("useAdminFeedback") &&
      source.includes("getRowInteraction") &&
      !source.includes("pendingRowId")
    );
  }) &&
    read("src/app/admin/pages-blocks/menus/MenuItemsTableClient.tsx").includes(
      "ADMIN_DATA_GRID_COLUMNS.statusCompact",
    ) &&
    !read("src/app/admin/pages-blocks/menus/MenuItemsTableClient.tsx").includes(
      "إعادة الترتيب متوقفة",
    ) &&
    read("src/app/admin/pages-blocks/menus/menu-actions/reorder.ts").includes(
      'mutateMenuTree(menuId, "reorder"',
    ),
);
check(
  "Collection controls never bind raw fetching, Query pending, or row mutation pending",
  [
    ...directInstantConsumers,
    ...domainOwnedRowLifecycleConsumers,
    "src/app/admin/activity-log/ActivityLogClient.tsx",
    "src/app/admin/reports/topics-without-image/TopicsWithoutImageReportClient.tsx",
  ].every((sourceFile) => {
    const source = read(sourceFile);
    return (
      !source.includes("controller.isFetching") &&
      !source.includes("pending: controller.queryPending") &&
      !source.includes("pending={controller.queryPending}") &&
      !/AdminTablePagination[\s\S]{0,500}pending=\{pendingRowId !== null\}/u.test(
        source,
      )
    );
  }) &&
    !read("src/lib/admin/entity-list/types.ts").includes("pending?: boolean") &&
    !read(
      "src/components/admin/entity-list/AdminEntityListFilters.tsx",
    ).includes("pending={search.pending}"),
);
check(
  "legacy ambiguous mutation and query state contracts are removed",
  !instantMutationSource.includes("rowPending:") &&
    !instantMutationSource.includes("getRowPendingAction") &&
    !/return\s*\{[\s\S]{0,240}\browPendingActions\s*,/u.test(
      instantMutationSource,
    ) &&
    read(paths.dataController).includes("...interactionState") &&
    !/return\s*\{[\s\S]{0,300}\bisFetching:\s*request\.isFetching/u.test(
      read(paths.dataController),
    ) &&
    !/return\s*\{[\s\S]{0,300}\bisPlaceholderData:\s*request\.isPlaceholderData/u.test(
      read(paths.dataController),
    ),
);
check(
  "Admin table state owner no longer exposes a parallel mutation lifecycle",
  !read("src/components/admin/table-engine/useAdminTable.ts").includes(
    "useTransition",
  ) &&
    !read("src/components/admin/table-engine/useAdminTable.ts").includes(
      "runAction",
    ) &&
    !read("src/components/admin/table-engine/useAdminTable.ts").includes(
      "refreshRows",
    ),
);

printManagementCollectionsConsistencyMatrix({
  surfaceCount: collectionSurfaces.length,
  fullAdoptionClaimCount: fullAdoptionClaims.length,
  partialAdoptionCount: partialAdoptionSurfaces.length,
  exactClaimCoverage: hasExactFullAdoptionClaimCoverage(
    fullAdoptionSurfaces,
    fullAdoptionClaims,
  ),
  surfaceFailures: collectionSurfaceComplianceFailures,
  contractFailures: fullAdoptionContractFailures,
  globalClosed: ADMIN_COLLECTION_SURFACE_ADOPTION.globalClosed,
});

console.log(
  `Admin Row Actions capability verification passed (${passed} checks).`,
);
