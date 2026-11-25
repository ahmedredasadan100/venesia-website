import { normalizeVerificationText } from "./lib/verification-text.mjs";
import { createJiti } from "jiti";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import {
  LAYOUT_SLOT_LABELS,
  LAYOUT_SLOT_LABELS_AR,
  PAGE_COMPOSITION_POSITIONS,
  PAGE_LAYOUT_SLOTS,
} from "../src/lib/page-blocks/layout-slots.ts";
import {
  MODULE_POSITION_CAPABILITIES,
  comparePageAssignmentOrder,
  getAssignablePositions,
  getPageCompositionPositions,
  getUnsupportedAssignmentPositionMessage,
  isAssignmentPositionAllowed,
} from "../src/lib/page-composition/page-assignment-contract.ts";
import {
  buildVenesiaThemeMainLayoutGroups,
  buildVenesiaThemeMainLayoutRows,
} from "../src/components/page-composition/venisia-theme-main-layout-plan.ts";

const root = resolve(process.cwd());
const read = (path) => normalizeVerificationText(readFileSync(resolve(root, path), "utf8"), { loneCR: true });
const withoutComments = (source) =>
  source
    .replace(/\/\*[\s\S]*?\*\//gu, "")
    .replace(/^\s*\/\/.*$/gmu, "");
const constitution = read("AI_ARCHITECTURE_PRINCIPLES.md");
const ownershipMap = read("docs/SYSTEMS_RUNTIMES_CAPABILITIES.md");

const orderingJiti = createJiti(import.meta.url, { fsCache: false, moduleCache: false });
const { sortPageBlocks, getPageBlocksForSlot } = await orderingJiti.import("../src/lib/page-blocks/page-block-layout.ts");
const { buildProjectsHubRenderPlan } = await orderingJiti.import("../src/lib/projects/build-projects-hub-render-plan.ts");
const projectsHubConfig = await orderingJiti.import("../src/lib/page-blocks/projects-hub-config.ts");
const assignmentOrder = block => ({ sortOrder: block.sortOrder, moduleKind: block.blockType, assignmentId: block.assignmentId });
const identity = block => `${block.blockType}:${block.assignmentId}`;
function permutations(values) {
  if (!values.length) return [[]];
  return values.flatMap((value, index) => permutations(values.filter((_, position) => position !== index)).map(tail => [value, ...tail]));
}
const samePositionBlocks = [
  { blockType: "content", assignmentId: 2, sortOrder: 10, slot: "main" },
  { blockType: "cta", assignmentId: 1, sortOrder: 10, slot: "main" },
  { blockType: "cards", assignmentId: 2, sortOrder: 10, slot: "main" },
  { blockType: "breadcrumb", assignmentId: 3, sortOrder: 10, slot: "main" },
  { blockType: "content", assignmentId: 1, sortOrder: 10, slot: "main" },
];
const expectedMainIdentities = ["breadcrumb:3", "cards:2", "content:1", "content:2", "cta:1"];
let assignmentOrderPermutations = 0;
for (const main of permutations(samePositionBlocks)) {
  const input = [
    { blockType: "content", assignmentId: 8, sortOrder: 0, slot: "footer" },
    ...main,
    { blockType: "cards", assignmentId: 9, sortOrder: 0, slot: "sidebar" },
  ];
  const before = structuredClone(input);
  assert.deepEqual(getPageBlocksForSlot(input, "main").map(identity), expectedMainIdentities, "Assignment IDs are local to each module family; same-Position ties must use the canonical family discriminator");
  const sorted = sortPageBlocks(input);
  assert.deepEqual(sorted.map(identity), [...expectedMainIdentities, "cards:9", "content:8"], "Existing semantic Region order must remain intact");
  assert.deepEqual(input, before, "Read-model ordering must not mutate caller-owned assignments");
  // The live Composition owner re-sorts every populated Position using this
  // canonical comparator. Its output was already independent of the old raw
  // loader's numeric-id tie order; preserve that final public contract.
  const previousRaw = [...main].sort((a, b) => a.sortOrder - b.sortOrder || a.assignmentId - b.assignmentId);
  const finalOrder = values => [...values].sort((a, b) => comparePageAssignmentOrder(assignmentOrder(a), assignmentOrder(b))).map(identity);
  assert.deepEqual(finalOrder(previousRaw), finalOrder(getPageBlocksForSlot(input, "main")), "Raw loader consolidation must preserve the final canonical Public order");
  assignmentOrderPermutations += 1;
}
for (const sourcePath of ["src/lib/page-blocks/page-block-layout.ts", "src/lib/projects/build-projects-hub-render-plan.ts"]) {
  assert.match(read(sourcePath), /import\s*\{\s*comparePageAssignmentOrder\s*\}\s*from\s*["'][^"']*page-assignment-contract["']/u, `${sourcePath} must bind the existing assignment-order owner`);
  assert.ok(read(sourcePath).includes("comparePageAssignmentOrder("), `${sourcePath} must execute the shared ordering contract`);
}
const compositionOrderingSource = read("src/lib/page-blocks/load-page-composition.ts");
assert.ok(compositionOrderingSource.includes("comparePageAssignmentOrder(") && compositionOrderingSource.includes("slots[key] = sortEntries(slots[key])"), "Final Public Position ordering must retain the canonical comparator binding");

const numericOrderingCases = [0, 1, 10, Number.MAX_SAFE_INTEGER].flatMap(sortOrder => [1, 2, Number.MAX_SAFE_INTEGER].map(assignmentId => ({ sortOrder, assignmentId })));
for (const first of numericOrderingCases) for (const second of numericOrderingCases) {
  assert.equal(comparePageAssignmentOrder({ ...first, moduleKind: "content" }, { ...second, moduleKind: "content" }), first.sortOrder - second.sortOrder || first.assignmentId - second.assignmentId, "Projects Hub contains only Content assignments, so delegation must preserve its exact comparator result");
}
const projectModules = [
  ["projects-hub-hero", projectsHubConfig.asProjectsHubHeroConfig({})],
  ["projects-hub-featured", projectsHubConfig.asProjectsHubFeaturedConfig({})],
  ["projects-hub-listing", projectsHubConfig.asProjectsHubListingConfig({})],
  ["projects-hub-map", projectsHubConfig.asProjectsHubMapConfig({ mapImage: "/images/projects/beit-elwatan-map1.webp", mapPins: [{ code: "P101", district: "حي", right: "34%", top: "52%" }] })],
].map(([templateSlug, config], index) => ({ assignmentId: index + 1, templateId: index + 1, slot: "main", sortOrder: 10, isVisible: true, templateSlug, templateVariant: templateSlug, templateStatus: "published", config }));
const filteredProjectRecords = [
  { ...projectModules[0], assignmentId: 11, isVisible: false },
  { ...projectModules[1], assignmentId: 12, templateStatus: "unpublished" },
  { ...projectModules[2], assignmentId: 13, templateSlug: "unknown", templateVariant: "unknown" },
  { ...projectModules[3], assignmentId: 14, sortOrder: 0, config: null },
  { ...projectModules[0], assignmentId: 15 },
];
for (const modules of permutations(projectModules)) {
  const assignments = [...filteredProjectRecords, ...modules];
  const before = structuredClone(assignments);
  const plan = buildProjectsHubRenderPlan({ assignments });
  assert.equal(plan.status, "ready");
  assert.deepEqual(plan.modules.map(module => module.assignmentId), [1, 2, 3, 4], "Projects Hub tie order and duplicate winner must remain unchanged");
  assert.deepEqual(plan.skipped.map(item => [item.assignmentId, item.reason]), [[14, "config_not_object"], [11, "hidden"], [12, "template_unpublished"], [13, "unsupported_slug"], [15, "duplicate_supported_slug"]], "Ordering delegation must preserve filtering and diagnostic order");
  assert.deepEqual(assignments, before, "Projects Hub planning must not mutate its source composition");
}
console.log(`PASS Assignment ordering: ${assignmentOrderPermutations} mixed-family permutations, 144 Content-only comparator pairs, 24 Projects Hub tie/filter permutations; final Public ordering and input ownership preserved.`);

assert.ok(
  constitution.includes("## 12.7 Page Composition Space and Module Presentation Ownership"),
  "architecture constitution must own the Page Composition/Module Presentation boundary",
);
assert.ok(
  constitution.includes(
    "## ADR-027 — Page Composition Owns Semantic Regions and Assignments; Theme Owns Outer Layout; Modules Own Presentation",
  ),
  "accepted Module Presentation ownership ADR missing",
);
assert.ok(
  constitution.includes("The responsive contract MUST be bidirectional: `Wide ↔ Editorial ↔ Stack`"),
  "architecture constitution must require bidirectional Presentation restoration",
);
assert.ok(
  ownershipMap.includes("### Public rendering ownership"),
  "operational ownership map must expose the public rendering boundary",
);

for (const slot of PAGE_LAYOUT_SLOTS) {
  assert.ok(LAYOUT_SLOT_LABELS[slot], `missing English label for ${slot}`);
  assert.ok(LAYOUT_SLOT_LABELS_AR[slot], `missing Arabic label for ${slot}`);
}

const platformPositions = getPageCompositionPositions();
assert.deepEqual(
  platformPositions,
  PAGE_COMPOSITION_POSITIONS,
  "Page Composition must be the only Position inventory owner",
);

for (const [kind, positionCapability] of Object.entries(MODULE_POSITION_CAPABILITIES)) {
  if (positionCapability.mode === "fixed") {
    assert.ok(positionCapability.reasonAr, `${kind} fixed Position needs a Product reason`);
    assert.ok(positionCapability.positions.length > 0, `${kind} has no fixed Position`);
    for (const position of positionCapability.positions) {
      assert.ok(PAGE_LAYOUT_SLOTS.includes(position), `${kind} declares unknown Position ${position}`);
    }
  }

  const assignable = getAssignablePositions(kind);
  assert.equal(new Set(assignable).size, assignable.length, `${kind} repeats a Position`);
  if (positionCapability.mode === "page") {
    assert.deepEqual(
      assignable,
      platformPositions,
      `${kind} must inherit the Theme-agnostic Page Composition Positions`,
    );
  }
  for (const slot of PAGE_LAYOUT_SLOTS) {
    assert.equal(
      isAssignmentPositionAllowed(kind, slot),
      assignable.includes(slot),
      `${kind}/${slot} assignment and validation drifted`,
    );
  }
}

assert.deepEqual(getAssignablePositions("content"), [
  "main",
  "sidebar",
  "bottom",
  "footer",
  "hero",
]);
assert.deepEqual(getAssignablePositions("breadcrumb"), platformPositions);
assert.deepEqual(getAssignablePositions("feed"), platformPositions);
assert.deepEqual(getAssignablePositions("hero"), ["hero"]);
assert.deepEqual(getAssignablePositions("media-sidebar"), platformPositions);
assert.deepEqual(getAssignablePositions("media-hub"), platformPositions);

assert.deepEqual(
  getAssignablePositions("unsupported-module-kind"),
  [],
  "unknown module kinds must fail closed",
);
assert.equal(
  isAssignmentPositionAllowed("unsupported-module-kind", "main"),
  false,
  "unknown module assignment must be rejected centrally",
);
assert.equal(
  isAssignmentPositionAllowed("content", "not-a-position"),
  false,
  "unknown position values must fail closed instead of normalizing to main",
);
assert.match(
  getUnsupportedAssignmentPositionMessage("unsupported-module-kind", "main"),
  /Page Composition Contract/,
);

const positionContract = read("src/lib/page-composition/page-assignment-contract.ts");
assert.doesNotMatch(
  positionContract,
  /pageSlug|routeAllows|freeformSlotsForRoute|getPageLayoutModeForRoute|templateSlug|templateVariant|className=/,
  "Position Contract must not depend on Slug, route, Template, Layout, CSS, or current Theme rendering",
);

const assignmentAdmin = read("src/app/admin/pages-blocks/pages/[id]/PageBlocksClient.tsx");
const assignmentRow = read("src/app/admin/pages-blocks/pages/[id]/page-blocks/PageBlocksAssignmentRow.tsx");
const assignmentActions = read("src/app/admin/pages-blocks/pages/page-actions/assignment-update.ts");
assert.ok(assignmentAdmin.includes("handleDisplayPositionChange"));
assert.ok(assignmentRow.includes("displayPositionOptions"));
assert.ok(assignmentActions.includes("slot,"));
assert.ok(!assignmentAdmin.includes("handlePresentationChange"));
assert.ok(!assignmentRow.includes("presentationOptions"));
assert.ok(!assignmentActions.includes('formData.get("presentation")'));
assert.ok(
  !existsSync(resolve(root, "sql/migrations/20260827120000_page_composition_assignment_decisions.sql")),
  "unproven Assignment Presentation migration must stay absent",
);

const layout = read("src/components/page-composition/PageSlotLayout.tsx");
const plan = read("src/components/page-composition/build-slot-render-plan.ts");
const nodes = read("src/components/page-composition/slot-module-nodes.tsx");
const loader = read("src/lib/page-blocks/load-page-composition.ts");
const registry = read("src/lib/page-composition/slot-module-registry.ts");
const moduleMetadata = read("src/lib/page-composition/module-registry-metadata.ts");
const internalLayout = read("src/components/InternalPageLayout.tsx");
const topics = read("src/app/(site)/topics/page.tsx");
const topicDetail = read("src/app/(site)/topics/[slug]/page.tsx");
const mediaRoot = read("src/app/(site)/media-center/page.tsx");
const mediaShell = read("src/components/media-center/MediaCenterShellLayout.tsx");
const mediaDetail = read("src/components/media-center/MediaDetailPage.tsx");
const home = read("src/components/home/HomeMainSlotContent.tsx");
const homeRoute = read("src/app/(site)/page.tsx");
const dynamicCmsRoute = read("src/app/(site)/[...slug]/page.tsx");
const aboutPage = read("src/components/about/AboutPageContent.tsx");
const contactPage = read("src/components/contact/ContactPageContent.tsx");
const trackPage = read("src/components/track/TrackPageContent.tsx");
const projectsPlan = read("src/lib/projects/build-projects-hub-render-plan.ts");
const projectsRenderer = read("src/components/projects/ProjectsHubModulesRenderer.tsx");

assert.ok(layout.includes("export function PageSlotContent"), "shared slot renderer export missing");
assert.ok(
  layout.includes('data-page-layout-contract="theme-owned"'),
  "Venisia Theme-owned outer layout marker missing",
);
assert.ok(layout.includes("data-page-layout-body"), "shared body container missing");
assert.ok(layout.includes("xl:grid-cols-[minmax(0,1fr)_340px]"), "main/sidebar grid contract missing");
assert.ok(layout.includes("@container/slot-module"), "every slot entry must expose the shared container-responsive contract");
assert.ok(layout.includes("data-slot-module-container"), "slot module container evidence marker missing");
assert.ok(!layout.includes("page-layout-slot--main min-w-0 space-y-10"), "main slot must not add a second section-spacing owner");
assert.ok(
  plan.includes('const composableEntries = entries.filter((entry) => entry.kind !== "hero")') &&
    !plan.includes("heroItems.push") &&
    !plan.includes("...heroItems"),
  "Fixed singleton Hero must stay outside the composable Position/order plan",
);
assert.ok(
  layout.includes('const heroEntry = composition.slots.hero.find((entry) => entry.kind === "hero")') &&
    layout.includes('data-page-fixed-hero={heroEntry ? "singleton" : undefined}') &&
    layout.includes("compositionFooter={compositionFooter}") &&
    layout.includes('heroEntry?.hero.variant === "home-cinematic"') &&
    layout.includes('heroEntry?.hero.variant === "projects-hub"') &&
    layout.includes("heroEntry && !usesStandaloneHeroPresentation") &&
    layout.includes("compositionFooter: renderPeersInHeroFooter ? peerContent : undefined") &&
    layout.includes("!renderPeersInHeroFooter && peerNodes.length > 0") &&
    layout.includes('data-hero-composition-peers="ordered-below-fixed-hero"') &&
    layout.indexOf("{heroNode}") < layout.indexOf("{renderPeersAfterHero ? (") &&
    !layout.includes("function renderHeroSlotPlan("),
  "Hero must stay fixed while each Hero family renders ordered peers exactly once in its supported region",
);
assert.ok(
  layout.includes("resolveSlotModuleRegistration(item.moduleKind)") &&
    layout.includes("SLOT_RENDERER_REGISTRY[rendererKey]"),
  "Composable peer modules must dispatch through the canonical Slot Module Registry",
);
assert.ok(!layout.includes('block.blockType === "breadcrumb"'), "Hero renderer must not special-case Breadcrumb");
assert.ok(!layout.includes("SlotModuleWidthFrame"), "layout must not use module-owned width decisions");
assert.ok(!nodes.includes("widthContract"), "module nodes must not own slot width");
assert.ok(!plan.includes("widthContract"), "render plan must not carry module geometry");
assert.ok(!nodes.includes("displayPosition"), "module nodes must not receive Display Position as a presentation switch");
assert.ok(!plan.includes("displayPosition"), "render plan must not carry Display Position into module presentation");
assert.ok(!layout.includes("data-assignment-presentation"), "Page Composition must not carry derived Presentation as Assignment state");
assert.ok(!layout.includes("composition.layoutMode"), "CMS composition must not carry a Theme layout decision");

const assertSpaceOnlyPageComposition = (source) => {
  assert.doesNotMatch(
    source,
    /slot-editorial-|data-module-presentation|aspect-(?:square|video|\[)|object-(?:cover|contain)/,
    "Page Composition must not own internal module presentation",
  );
};
assertSpaceOnlyPageComposition(layout);
assert.throws(
  () => assertSpaceOnlyPageComposition(`${layout}\n<div className="slot-editorial-flow aspect-square object-cover" />`),
  /Page Composition must not own internal module presentation/,
  "presentation leakage into Page Composition must fail closed",
);

assert.ok(loader.includes("isAssignmentPositionAllowed"), "loader must reject Positions outside the platform/Product contract");
assert.ok(!loader.includes("layoutMode") && !loader.includes("getPageLayoutModeForRoute"), "CMS loader must not derive Theme layout from a Slug");
assert.ok(
  loader.includes('isAssignmentPositionAllowed("media-sidebar", widget.slot, regionKeys)') &&
    loader.includes("slots[widget.slot].push") &&
    loader.includes('isAssignmentPositionAllowed("media-hub", hubModule.slot, regionKeys)') &&
    loader.includes("slots[hubModule.slot].push") &&
    !loader.includes("if (!isMediaCenterPage)"),
  "Media assignments must carry their persisted Position into the canonical slot plan",
);
assert.ok(registry.includes("PAGE_COMPOSITION_POSITIONS as PAGE_COMPOSITION_SLOTS"), "registry must alias the canonical Page Composition Position list");
assert.ok(!registry.includes('["hero", "main", "sidebar", "bottom", "footer"]'), "registry must not copy positions");
assert.ok(!moduleMetadata.includes("preferredSlot"), "Template metadata must not own or recommend Assignment Position");

for (const [label, source] of [
  ["Topics", topics],
  ["Media Center", `${mediaRoot}\n${mediaShell}`],
  ["Media listing", mediaShell],
  ["Home", home],
]) {
  assert.ok(source.includes("PageSlotLayout") || source.includes("PageSlotContent"), `${label} has not adopted the shared renderer`);
}
for (const [label, source] of [
  ["Topics", topics],
  ["Media Center", `${mediaRoot}\n${mediaShell}`],
  ["Media listing", mediaShell],
  ["Home main", home],
  ["Home remaining regions", homeRoute],
  ["Dynamic CMS", dynamicCmsRoute],
  ["About", aboutPage],
  ["Contact", contactPage],
  ["Track", trackPage],
]) {
  assert.ok(
    source.includes("listingContext="),
    `${label} must pass positive request context to route-neutral Listing assignments`,
  );
}
assert.ok(
  mediaDetail.includes("<InternalPageLayout") &&
    mediaDetail.includes("<MediaDetailArticle") &&
    !/loadPageCompositionBySlug|PageSlotLayout|PageSlotContent|getHeroSlotPeerEntries|listingContext=|searchParams/u.test(
      mediaDetail,
    ),
  "Media detail must remain an entity-owned surface with no inherited Listing composition",
);
assert.ok(!topics.includes("findHeroSlotBreadcrumb") && !mediaRoot.includes("findHeroSlotBreadcrumb"));
assert.ok(!mediaShell.includes("getSlotBlocks") && !mediaShell.includes("SlotModulesRenderer"));
assert.ok(internalLayout.includes("heroSlotContent") && !internalLayout.includes("heroBreadcrumb"));
assert.ok(!existsSync(resolve(root, "src/components/page-composition/SlotModulesRenderer.tsx")), "parallel slot renderer still exists");
assert.ok(!existsSync(resolve(root, "src/components/home/build-home-main-render-plan.ts")), "parallel Home render plan still exists");
assert.ok(
  homeRoute.includes("<PageSlotLayout") &&
    homeRoute.includes("composition={composition}") &&
    homeRoute.includes('skipSlots={["hero", "main"]}'),
  "Venesia Home Theme must render every remaining platform Region",
);
assert.ok(!projectsPlan.includes("unsupported_slot"), "Projects Theme must preserve Assignment Position instead of rejecting non-main Regions");
assert.ok(projectsPlan.includes("position: assignment.slot"), "Projects render plan must carry the Assignment Position unchanged");
assert.ok(projectsRenderer.includes("modulesByPosition") && projectsRenderer.includes("data-layout-slot={position}"), "Projects Theme must map platform Regions without rewriting the CMS contract");

const mediaPageShell = read("src/components/media-center/MediaPageShell.tsx");
const mediaSidebar = read("src/components/media-center/MediaSidebar.tsx");
const mediaListing = read("src/components/media-center/MediaListingPage.tsx");
const slotModuleNodes = read("src/components/page-composition/slot-module-nodes.tsx");
const globalStyles = read("src/app/globals.css");
assert.ok(!mediaPageShell.includes("MediaSidebar") && !mediaPageShell.includes("grid-cols-[320px_1fr]"), "MediaPageShell must not own a parallel sidebar layout");
assert.ok(mediaSidebar.includes("export function MediaSidebarWidget") && !mediaSidebar.includes("MediaSidebarSearch"), "Media sidebar presentation must expose only its thin widget slot consumer");
assert.ok(!mediaListing.includes("MediaSidebarSearch") && slotModuleNodes.includes("<SearchPlatformModule"), "Media search must compose through the assigned Search Platform module");
assert.ok(
  mediaSidebar.includes("if (!mediaItems.length) return null;"),
  "Sections must render nothing when its navigation parent has no submenu",
);
assert.ok(
  layout.includes("page-layout-main-sidebar-grid") &&
    globalStyles.includes(".page-layout-slot--sidebar:not(") &&
    globalStyles.includes(":has(> [data-slot-module-container]:not(:empty))") &&
    globalStyles.includes(".page-layout-main-sidebar-grid:not(") &&
    globalStyles.includes("grid-template-columns: minmax(0, 1fr)"),
  "an empty client-rendered Sections widget must collapse both the Sidebar Region and its Theme column",
);
const leadingInsetRule = globalStyles.match(
  /[^{}]+> \[data-slot-module-leading-inset\] \{[^{}]+\}/u,
)?.[0] ?? "";
assert.ok(
  leadingInsetRule.includes(".page-layout--main-sidebar > [data-page-layout-body] > .page-layout-main-sidebar-grid:has(") &&
    leadingInsetRule.includes("> .page-layout-slot--sidebar > [data-slot-module-container]:not(:empty)") &&
    leadingInsetRule.includes('> :is([data-layout-slot="main"], [data-layout-slot="sidebar"])') &&
    leadingInsetRule.includes("> :nth-child(1 of [data-slot-module-container]:not(:empty))") &&
    leadingInsetRule.includes("padding-block-start: 0;"),
  "the Theme body must align opted-in leading modules in populated columns while preserving later modules and single-column layouts",
);
assert.ok(
  topicDetail.includes('className="page-layout-main-sidebar-grid grid gap-8') &&
    topicDetail.includes('className="page-layout-slot--sidebar space-y-6 text-right"'),
  "Topic detail must adopt the shared empty-Sidebar Theme geometry contract",
);

assert.ok(!layout.includes("slot-editorial-flow"), "Page layout must not decide a module's visual composition");
assert.ok(globalStyles.includes(".slot-editorial-flow"), "shared editorial-flow presentation contract missing");
assert.ok(globalStyles.includes("@container slot-module (36rem <= width < 64rem)"), "editorial-flow medium-container contract missing");
assert.ok(globalStyles.includes("float: inline-start") && globalStyles.includes("float: inline-end"), "editorial media must preserve its logical side while copy wraps");
assert.ok(globalStyles.includes("@container slot-module (width >= 64rem)"), "editorial-flow wide composition contract missing");
assert.ok(globalStyles.includes("grid-template-columns: var(--slot-editorial-columns)"), "wide editorial composition must remain module-configurable");

const wideEditorialStart = globalStyles.indexOf("@container slot-module (width >= 64rem)");
const wideEditorialEnd = globalStyles.indexOf("/*\n  Home Story title", wideEditorialStart);
assert.ok(wideEditorialStart >= 0 && wideEditorialEnd > wideEditorialStart, "wide editorial contract boundary missing");
const wideEditorialStyles = globalStyles.slice(wideEditorialStart, wideEditorialEnd);
const assertBidirectionalWideRestoration = (source) => {
  for (const token of [
    "float: none",
    "inline-size: 100%",
    "min-block-size: var(--slot-editorial-wide-media-min-block-size)",
    "aspect-ratio: var(--slot-editorial-wide-media-aspect)",
    "margin-block-start: var(--slot-editorial-wide-media-margin-block-start)",
    "margin-block-end: 0",
    "margin-inline: 0",
    "gap: var(--slot-editorial-wide-gap)",
    "clear: none",
  ]) {
    assert.ok(source.includes(token), `wide Presentation does not restore ${token}`);
  }
};
assertBidirectionalWideRestoration(wideEditorialStyles);
assert.throws(
  () => assertBidirectionalWideRestoration(wideEditorialStyles.replace("aspect-ratio: var(--slot-editorial-wide-media-aspect)", "")),
  /wide Presentation does not restore aspect-ratio/,
  "missing reverse-state restoration must fail closed",
);

const { EDITORIAL_IMAGE_GEOMETRY, contentModuleMediaSlot } = await createJiti(import.meta.url, { fsCache: false, moduleCache: false }).import("../src/lib/page-blocks/configs.ts");
assert.equal(EDITORIAL_IMAGE_GEOMETRY.frameClass, `aspect-[${EDITORIAL_IMAGE_GEOMETRY.ratio.join("/")}]`);
for (const moduleKey of ["vision-goals", "about-intro-single-image"]) {
  assert.deepEqual(contentModuleMediaSlot(moduleKey).display, { kind: "ratio", ratio: EDITORIAL_IMAGE_GEOMETRY.ratio });
}
function adoptsEditorialMediaGeometry(input) {
  const source = withoutComments(input);
  return source.includes('import { EDITORIAL_IMAGE_GEOMETRY } from "../../lib/page-blocks/configs"') && source.includes('${EDITORIAL_IMAGE_GEOMETRY.frameClass}');
}
const adoptedSource = read("src/components/modules/AboutIntroSingleImageModuleSection.tsx");
assert.ok(adoptsEditorialMediaGeometry(adoptedSource));
assert.equal(adoptsEditorialMediaGeometry(adoptedSource.replace('import { EDITORIAL_IMAGE_GEOMETRY }', 'import { UNRELATED }')), false);
assert.equal(adoptsEditorialMediaGeometry(adoptedSource.replace('EDITORIAL_IMAGE_GEOMETRY.frameClass', 'UNRELATED.frameClass')), false);
const editorialModuleSources = [
  "src/components/modules/WhoWeAreModuleSection.tsx",
  "src/components/modules/AboutIntroSingleImageModuleSection.tsx",
  "src/components/modules/VisionGoalsModuleSection.tsx",
];
for (const path of editorialModuleSources) {
  const source = read(path);
  assert.ok(source.includes('data-module-presentation={'), `${path} must declare editorial presentation adoption`);
  assert.ok(source.includes("slot-editorial-media"), `${path} must preserve media through the shared editorial contract`);
  assert.ok(source.includes("slot-editorial-copy"), `${path} must preserve copy flow through the shared editorial contract`);
  assert.ok(source.includes("slot-editorial-clear"), `${path} must return structured content to the full line width`);
  assert.ok(
    source.includes("aspect-") || source.includes("slot-editorial-flow--media-compact") || adoptsEditorialMediaGeometry(source),
    `${path} must keep an explicit media aspect owner`,
  );
}

const whoWeAre = read("src/components/modules/WhoWeAreModuleSection.tsx");
assert.ok(globalStyles.includes("--slot-editorial-stack-media-aspect: 1 / 1"), "compact media must declare its Stack/Editorial aspect");
assert.ok(globalStyles.includes("--slot-editorial-wide-media-aspect: auto"), "Wide must restore the compact media's original free aspect");
assert.ok(globalStyles.includes("--slot-editorial-wide-media-min-block-size: 32.5rem"), "Wide compact media minimum geometry missing");
assert.ok(globalStyles.includes("--slot-editorial-wide-media-margin-block-start: 3.75rem"), "Wide compact media position missing");
assert.ok(!whoWeAre.includes("aspect-square") && !whoWeAre.includes("@5xl/slot-module:mt-15"), "module-local state classes must not bypass the reversible shared contract");

const aboutCta = read("src/components/modules/AboutCtaModuleSection.tsx");
assert.ok(aboutCta.includes("@3xl/slot-module:grid-cols-[0.68fr_1fr_1.32fr]"), "About CTA must rebalance its triptych before replacing the composition");
assert.ok(!aboutCta.includes("@5xl/slot-module:grid-cols-[0.68fr_1fr_1.32fr]"), "About CTA must not stack solely because Main shares the page with Sidebar");

const venisiaMainLayout = read("src/components/page-composition/VenesiaThemeMainLayout.tsx");
const venisiaMainLayoutPlan = read("src/components/page-composition/venisia-theme-main-layout-plan.ts");
const venisiaMediaHubLayout = read("src/components/page-composition/VenesiaThemeMediaHubLayout.tsx");
const mediaHubNodePresenter = read("src/components/media-center/renderMediaHubSections.tsx");
const mediaHubDataResolver = read("src/lib/media-hub-modules/resolve-hub-section-data.ts");
const collectionItemLimitOwner = read("src/lib/collection-modules/item-limit.ts");
const slotRenderPlan = read("src/components/page-composition/build-slot-render-plan.ts");
const themeLayoutItems = [
  { key: "first", value: "first" },
  { key: "second", value: "second" },
  { key: "third", value: "third" },
];

assert.deepEqual(
  buildVenesiaThemeMainLayoutRows(themeLayoutItems.slice(0, 1), "two-content-columns").map((row) => [row.variant, row.items.length]),
  [["single-column", 1]],
  "one Main item must occupy the full row even when the Theme requests two content columns",
);
assert.deepEqual(
  buildVenesiaThemeMainLayoutRows(themeLayoutItems.slice(0, 2), "two-content-columns").map((row) => [row.variant, row.items.length]),
  [["two-content-columns", 2]],
  "two Main items must resolve to one two-column Theme row",
);
assert.deepEqual(
  buildVenesiaThemeMainLayoutRows(themeLayoutItems, "two-content-columns").map((row) => [row.variant, row.items.length]),
  [["two-content-columns", 2], ["single-column", 1]],
  "an unpaired Main item must fall back to a full-width row",
);
assert.deepEqual(
  buildVenesiaThemeMainLayoutGroups(
    themeLayoutItems,
    ["single-column", "two-content-columns"],
  ).map((group) => [group.variant, group.items.length]),
  [["single-column", 1], ["two-content-columns", 2]],
  "Theme layout patterns must group opaque ordered Nodes without content semantics",
);
assert.ok(venisiaMainLayout.includes("@3xl/slot-module:grid-cols-[0.95fr_1.05fr]"), "Venesia Main two-column layout must fit beside the unchanged Sidebar");
assert.ok(venisiaMainLayout.includes("@container/slot-module"), "each Theme column must expose its real width to the Module presenter");
assert.ok(venisiaMainLayout.includes("data-theme-main-layout-row"), "Theme Main layout must expose runtime proof markers");
assert.doesNotMatch(withoutComments(venisiaMainLayoutPlan), /PageComposition|Assignment|slot|Supabase|Database/iu, "Theme Main layout plan must not depend on CMS or persistence contracts");
assert.ok(venisiaMediaHubLayout.includes("VenesiaThemeMainLayout"), "Venisia Theme must own Media Hub Main layout adoption");
assert.ok(venisiaMediaHubLayout.includes('"two-content-columns"'), "Venisia Theme must select its two-column variant");
assert.doesNotMatch(
  withoutComments(venisiaMediaHubLayout),
  /MediaHubModuleState|sectionKey|config\.|limit|featured|cardVariant|buildMediaHubRenderPlan|renderMediaHubSection/iu,
  "Theme renderer must receive opaque Nodes without Module Presentation or content decisions",
);
assert.ok(layout.includes("renderMediaHubSections") && layout.includes("renderVenesiaThemeMediaHubNodes"), "Theme boundary must receive already-rendered Module Nodes");
assert.ok(mediaHubNodePresenter.includes("buildMediaHubRenderPlan"), "Module Presentation must own visible ordered Node production");
assert.ok(mediaHubNodePresenter.includes("module.config.presentation"), "Module Presentation configuration must reach every Module presenter");
assert.ok(mediaHubNodePresenter.includes("if (node == null) return []"), "Module Presentation must remove empty content before Theme layout");
assert.ok(collectionItemLimitOwner.includes("parseCollectionItemLimit"), "Collection Modules must share one item-limit owner");
assert.ok(mediaHubDataResolver.includes("const itemLimit = config.itemLimit"), "Module Data Selection must receive the semantic item limit");
assert.ok(mediaHubDataResolver.includes("items.slice(0, itemLimit)"), "Module Data Selection must retain item-count ownership");
assert.doesNotMatch(mediaHubNodePresenter, /VenesiaTheme|two-content-columns|shouldRenderHubGridPair|grid-cols/iu, "Module presenter must return Nodes without Theme layout knowledge");
assert.doesNotMatch(slotRenderPlan, /VenesiaTheme|two-content-columns/iu, "shared ordered render plan must remain Theme-neutral");
assert.ok(!venisiaMediaHubLayout.includes("@5xl/slot-module:grid-cols-[0.95fr_1.05fr]"), "Venisia Theme must not retain the old viewport-sized pair grid");

const portableResponsiveSources = [
  "src/components/sections/ContentSection.tsx",
  "src/components/sections/CtaSection.tsx",
  "src/components/sections/CardsSection.tsx",
  "src/components/modules/AboutIntroSingleImageModuleSection.tsx",
  "src/components/modules/AboutApproachModuleSection.tsx",
  "src/components/modules/AboutPrinciplesModuleSection.tsx",
  "src/components/modules/AboutCtaModuleSection.tsx",
  "src/components/modules/WhoWeAreModuleSection.tsx",
  "src/components/modules/VisionGoalsModuleSection.tsx",
  "src/components/home/HomeContactSection.tsx",
  "src/components/home/HomeProjectsSection.tsx",
  "src/components/home/HomeStorySection.tsx",
  "src/components/home/HomeTrustSection.tsx",
  "src/components/contact/ContactCTASection.tsx",
  "src/components/contact/ContactDepartmentsSection.tsx",
  "src/components/contact/ContactFAQSection.tsx",
  "src/components/contact/ContactFloatingTrustCards.tsx",
  "src/components/contact/ContactFormSection.tsx",
  "src/components/contact/ContactMapSection.tsx",
  "src/components/contact/ContactReasonsSection.tsx",
  "src/components/topics/TopicsIntroSection.tsx",
  "src/components/media-center/MediaPageShell.tsx",
  "src/components/media-center/MediaListingContent.tsx",
  "src/components/media-center/renderMediaHubSections.tsx",
  "src/components/media-center/MediaCenterHubPress.tsx",
  "src/components/media-center/MediaCenterHubTimeline.tsx",
  "src/components/media-center/MediaCenterHubGallery.tsx",
  "src/components/media-center/MediaCenterHubSectionHeader.tsx",
  "src/components/media-center/MediaCenterHubFeatured.tsx",
  "src/components/media-center/MediaCenterHubFeaturedCollection.tsx",
  "src/components/media-center/MediaCenterHubMosaic.tsx",
  "src/components/media-center/RelatedMediaRail.tsx",
  "src/components/media-center/MediaDetailArticle.tsx",
];
const viewportResponsiveLayout = /(^|[\s"'`])(?:sm|md|lg|xl|2xl):(?:grid-cols|flex-row|order-|p[trblxy]?-|m[trblxy]?-|min-h|max-w|w-|text-|leading-|hidden|block|flex|grid|sticky|top-)/m;
for (const path of portableResponsiveSources) {
  const source = read(path);
  assert.doesNotMatch(source, viewportResponsiveLayout, `${path} still responds to viewport instead of its assigned slot container`);
}

console.log("PASS Page Composition Position: Layout-owned Region identity, Assignment-owned placement, flexible-module inheritance, explicit Product-fixed exceptions, Theme adoption, and fail-closed validation.");
