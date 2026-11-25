import ts from "typescript";
import { normalizeVerificationText } from "./lib/verification-text.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { createJiti } from "jiti";
import { createRemainingContentOwnerHarness } from "./fixtures/remaining-content-owner-harness.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path: string) =>
  normalizeVerificationText(readFileSync(resolve(ROOT, path), "utf8"));
const jiti = createJiti(import.meta.url);

const {
  CONTENT_DISPLAY_FORM_FIELDS,
  COLLECTION_MODULE_DISPLAY_FORMATTING_CAPABILITY,
  DEFAULT_COLLECTION_DETAILS_ACTION,
  TOPICS_LISTING_ITEM_LIMITS,
  TOPICS_LISTING_ITEMS_PER_ROW,
  TOPICS_LISTING_PRESENTATIONS,
  asTopicsListingConfig,
  buildCollectionModuleDisplayFormattingFromFormData,
  buildCollectionDisplayTextFormattingFromFormData,
  isTopicsListingTemplate,
  resolveCollectionDisplayTextFormatting,
} = await jiti.import<typeof import("../src/lib/page-blocks/configs.ts")>(
  "../src/lib/page-blocks/configs.ts",
);
const { getContentModuleEditorKey, resolveContentModuleEditorConfig } =
  await jiti.import<
    typeof import("../src/lib/page-blocks/module-edit-registry.ts")
  >("../src/lib/page-blocks/module-edit-registry.ts");
const { getCategoryAndDescendantIds } = await jiti.import<
  typeof import("../src/lib/admin/content/category-hierarchy.ts")
>("../src/lib/admin/content/category-hierarchy.ts");

let passed = 0;
function check(label: string, condition: unknown) {
  assert.ok(condition, label);
  passed += 1;
  console.log(`PASS ${label}`);
}

const topicsEditorFile = "src/components/admin/page-blocks/editors/TopicsListingModuleEditor.tsx";
const collectionEditorFile = "src/components/admin/page-blocks/editors/CollectionModuleEditor.tsx";
const fieldStylesFile = "src/lib/admin/admin-ui-styles.ts";
const topicsEditor = read(topicsEditorFile);
const collectionEditor = read(collectionEditorFile);
const editorClient = read(
  "src/components/admin/page-blocks/ContentModuleEditClient.tsx",
);
const editorPage = read(
  "src/app/admin/pages-blocks/blocks/content/[id]/page.tsx",
);
const topicFilterOptionsOwner = read(
  "src/lib/feed-modules/load-topic-filter-options.ts",
);
const actions = read("src/app/admin/pages-blocks/blocks/content/actions.ts");
const configOwner = read("src/lib/page-blocks/configs.ts");
const presenter = read("src/components/topics/TopicsListingModule.tsx");
const topicCard = read("src/components/topics/TopicCard.tsx");
const sharedPresenter = read(
  "src/components/collection-modules/CollectionListingPresenter.tsx",
);
const listingShell = read("src/components/topics/TopicsListingContent.tsx");
const topicsPage = read("src/app/(site)/topics/page.tsx");
const genericPage = read("src/app/(site)/[...slug]/page.tsx");
const aboutPageContent = read("src/components/about/AboutPageContent.tsx");
const contactPageContent = read("src/components/contact/ContactPageContent.tsx");
const trackPageContent = read("src/components/track/TrackPageContent.tsx");
const publicTopicsAdapter = read("src/lib/topics/load-public-topics.ts");
const publicContentOwner = read("src/lib/content/public-content-read/owner.ts");
const slotNodes = read("src/components/page-composition/slot-module-nodes.tsx");
const slotLayout = read("src/components/page-composition/PageSlotLayout.tsx");
const intro = read("src/components/topics/TopicsIntroSection.tsx");
const featured = read("src/components/featured/FeaturedModuleSection.tsx");
const migration = read(
  "sql/migrations/20260828114621_topics_listing_presentation_phase_1.sql",
);

check(
  "presentation contract is limited to Grid and List",
  JSON.stringify(TOPICS_LISTING_PRESENTATIONS) ===
    JSON.stringify(["grid", "list"]),
);
check(
  "items-per-row contract is limited to 2, 3, and 4",
  JSON.stringify(TOPICS_LISTING_ITEMS_PER_ROW) === JSON.stringify([2, 3, 4]),
);
check(
  "item-limit contract is limited to 6, 9, 12, and 24",
  JSON.stringify(TOPICS_LISTING_ITEM_LIMITS) === JSON.stringify([6, 9, 12, 24]),
);
const defaultCollectionTextFormatting = {
  titleBold: true,
  titleAlignment: "right",
  categoryBold: false,
  categoryAlignment: "right",
  seriesBold: false,
  seriesAlignment: "right",
  excerptBold: false,
  excerptAlignment: "right",
  dateBold: false,
  dateAlignment: "right",
} as const;
const customCollectionTextFormatting = {
  titleBold: false,
  titleAlignment: "left",
  categoryBold: true,
  categoryAlignment: "center",
  seriesBold: true,
  seriesAlignment: "left",
  excerptBold: true,
  excerptAlignment: "center",
  dateBold: true,
  dateAlignment: "left",
} as const;
check(
  "Listing text-format defaults preserve RTL presentation without a migration",
  JSON.stringify(resolveCollectionDisplayTextFormatting({})) ===
    JSON.stringify(defaultCollectionTextFormatting),
);
check(
  "Collection Details follows the shared visible, non-Bold, RTL default",
  JSON.stringify(DEFAULT_COLLECTION_DETAILS_ACTION) ===
    JSON.stringify({
      text: "اقرأ المزيد",
      visible: true,
      bold: false,
      alignment: "right",
    }),
);
const displayFormattingFormData = new FormData();
displayFormattingFormData.set("title_bold", "false");
displayFormattingFormData.set("title_alignment", "left");
displayFormattingFormData.set("category_bold", "true");
displayFormattingFormData.set("category_alignment", "center");
displayFormattingFormData.set("series_bold", "true");
displayFormattingFormData.set("series_alignment", "left");
displayFormattingFormData.set("excerpt_bold", "true");
displayFormattingFormData.set("excerpt_alignment", "center");
displayFormattingFormData.set("date_bold", "true");
displayFormattingFormData.set("date_alignment", "left");
check(
  "Listing Admin form fields build the persisted display-format payload",
  JSON.stringify(
    buildCollectionDisplayTextFormattingFromFormData(displayFormattingFormData),
  ) === JSON.stringify(customCollectionTextFormatting),
);
const capabilityFormData = displayFormattingFormData;
for (const name of Object.values(CONTENT_DISPLAY_FORM_FIELDS)) {
  capabilityFormData.set(name, "true");
}
capabilityFormData.set("details_text", "عرض التفاصيل");
capabilityFormData.set("show_details", "true");
capabilityFormData.set("details_bold", "false");
capabilityFormData.set("details_alignment", "left");
check(
  "Collection Modules capability builds all seven persisted display fields",
  COLLECTION_MODULE_DISPLAY_FORMATTING_CAPABILITY.id ===
    "collection-module-display-formatting" &&
    Object.keys(COLLECTION_MODULE_DISPLAY_FORMATTING_CAPABILITY.fields).length === 7 &&
    buildCollectionModuleDisplayFormattingFromFormData(capabilityFormData)
      .details.alignment === "left",
);
const hierarchyFixture = [
  {
    id: 1,
    name: "الأب",
    slug: "parent",
    parent_id: null,
    sort_order: 0,
    is_active: true,
  },
  {
    id: 2,
    name: "الابن الأول",
    slug: "child-a",
    parent_id: 1,
    sort_order: 0,
    is_active: true,
  },
  {
    id: 3,
    name: "الابن الثاني",
    slug: "child-b",
    parent_id: 1,
    sort_order: 1,
    is_active: true,
  },
];
check(
  "existing hierarchy owner resolves a parent to itself and every descendant",
  JSON.stringify(getCategoryAndDescendantIds(hierarchyFixture, 1).sort()) ===
    JSON.stringify([1, 2, 3]),
);
check(
  "existing hierarchy owner keeps a selected child scoped to itself",
  JSON.stringify(getCategoryAndDescendantIds(hierarchyFixture, 2)) ===
    JSON.stringify([2]),
);
check(
  "valid listing config is preserved",
  JSON.stringify(
    asTopicsListingConfig({
      presentation: "grid",
      itemsPerRow: 4,
      itemLimit: 24,
      display: {
        title: false,
        image: true,
        excerpt: false,
        date: true,
        category: false,
        series: true,
        ...customCollectionTextFormatting,
        details: {
          text: "تفاصيل الموضوع",
          visible: false,
          bold: false,
          alignment: "center",
        },
      },
    }),
  ) ===
    JSON.stringify({
      collection: { type: "all" },
      presentation: "grid",
      itemsPerRow: 4,
      itemLimit: 24,
      display: {
        title: false,
        image: true,
        excerpt: false,
        date: true,
        category: false,
        series: true,
        ...customCollectionTextFormatting,
        details: {
          text: "تفاصيل الموضوع",
          visible: false,
          bold: false,
          alignment: "center",
        },
      },
    }),
);
check(
  "invalid listing config resolves to safe Phase 1 defaults",
  JSON.stringify(
    asTopicsListingConfig({
      presentation: "carousel",
      itemsPerRow: 8,
      itemLimit: 99,
    }),
  ) ===
    JSON.stringify({
      collection: { type: "all" },
      presentation: "list",
      itemsPerRow: 3,
      itemLimit: 6,
      display: {
        title: true,
        image: true,
        excerpt: true,
        date: true,
        category: true,
        series: true,
        ...defaultCollectionTextFormatting,
        details: {
          text: "اقرأ المزيد",
          visible: true,
          bold: false,
          alignment: "right",
        },
      },
    }),
);
check(
  "category collection is normalized inside the existing Listing config contract",
  JSON.stringify(
    asTopicsListingConfig({
      collection: { type: "category", categorySlug: "topics" },
      presentation: "list",
      itemsPerRow: 3,
      itemLimit: 6,
    }),
  ) ===
    JSON.stringify({
      collection: { type: "category", categorySlug: "topics" },
      presentation: "list",
      itemsPerRow: 3,
      itemLimit: 6,
      display: {
        title: true,
        image: true,
        excerpt: true,
        date: true,
        category: true,
        series: true,
        ...defaultCollectionTextFormatting,
        details: {
          text: "اقرأ المزيد",
          visible: true,
          bold: false,
          alignment: "right",
        },
      },
    }),
);
check(
  "listing template identity resolves through the existing content-module registry",
  isTopicsListingTemplate("topics-listing", null) &&
    getContentModuleEditorKey("topics-listing", "") === "topics-listing",
);
check(
  "listing editor config resolves through the existing content-module contract",
  JSON.stringify(
    resolveContentModuleEditorConfig({
      slug: "topics-listing",
      variant: "topics-listing",
      config: { presentation: "grid", itemsPerRow: 2, itemLimit: 12 },
    }),
  ) ===
    JSON.stringify({
      collection: { type: "all" },
      presentation: "grid",
      itemsPerRow: 2,
      itemLimit: 12,
      display: {
        title: true,
        image: true,
        excerpt: true,
        date: true,
        category: true,
        series: true,
        ...defaultCollectionTextFormatting,
        details: {
          text: "اقرأ المزيد",
          visible: true,
          bold: false,
          alignment: "right",
        },
      },
    }),
);

function namedCollectionFields(source: string) {
  const tree = ts.createSourceFile("collection.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const names: string[] = [];
  function visit(node: ts.Node) {
    if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) &&
        ["input", "select", "textarea", "AdminFormListboxSelect"].includes(node.tagName.getText(tree))) {
      const name = node.attributes.properties.find((prop): prop is ts.JsxAttribute =>
        ts.isJsxAttribute(prop) && prop.name.getText(tree) === "name");
      if (name?.initializer && ts.isStringLiteral(name.initializer)) names.push(name.initializer.text);
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
  return names;
}
assert.deepEqual(namedCollectionFields('<><AdminModuleTabIcon name="media"/><input name="unexpected_field"/><AdminFormListboxSelect name="presentation"/></>'), ["unexpected_field", "presentation"]);
const editorFieldNames = namedCollectionFields(collectionEditor);
check(
  "Collection is the first editor control before Presentation and Display",
  collectionEditor.indexOf("name={selection.name}") <
    collectionEditor.indexOf('name="presentation"') &&
    collectionEditor.indexOf('name="presentation"') <
      collectionEditor.indexOf('name="items_per_row"') &&
    !collectionEditor.includes("content-type") &&
    !topicsEditor.includes("contentType"),
);
check(
  "shared Admin editor declares only Collection, Presentation, and shared Display controls",
  JSON.stringify([...new Set(editorFieldNames)].sort()) ===
    JSON.stringify([
      "details_text",
      "item_limit",
      "items_per_row",
      "presentation",
    ]) && topicsEditor.includes('name: "collection"'),
);
check(
  "Collection uses the shared Listbox UI and participates in FormData",
  collectionEditor.includes("<AdminFormListboxSelect") &&
    collectionEditor.includes("name={selection.name}") &&
    topicsEditor.includes('name: "collection"') &&
    !collectionEditor.includes('aria-readonly="true"') &&
    topicsEditor.includes('value: "all-topics"') &&
    !collectionEditor.includes('name="content_type"') &&
    !topicsEditor.includes('value: "topics"'),
);
function createCollectionEditorHarness(
  sourceOverrides = new Map<string, string>(),
  pathname = "/admin/pages-blocks/blocks/content/174",
) {
  const additionalPorts = new Map<string, unknown>([
    ["next/navigation", {
      usePathname: () => pathname,
      useRouter: () => ({}),
      useSearchParams: () => new URLSearchParams(),
    }],
    ["next/link", {
      __esModule: true,
      default: ({ href, children }: { href: string; children: ReactNode }) => createElement("a", { href }, children),
    }],
    ["next/image", {
      __esModule: true,
      default: ({ src, alt }: { src: string; alt: string }) => createElement("img", { src, alt }),
    }],
  ]);
  return createRemainingContentOwnerHarness(ROOT, { sourceOverrides, additionalPorts });
}

function createTopicsRenderer(sourceOverrides = new Map<string, string>()) {
  const harness = createCollectionEditorHarness(sourceOverrides);
  const { default: Editor } = harness.load(resolve(ROOT, topicsEditorFile)) as typeof import("../src/components/admin/page-blocks/editors/TopicsListingModuleEditor");
  return (presentation: "grid" | "list", section: "all" | "configuration" | "display") => {
    const config = asTopicsListingConfig({
      presentation,
      itemsPerRow: 3,
      itemLimit: 9,
      collection: { type: "category", categorySlug: "retired-category" },
      display: { title: false, image: true, details: { visible: false, text: "نص محفوظ", bold: true, alignment: "left" } },
    });
    return renderToStaticMarkup(createElement(Editor, { config, categoryOptions: [], section }));
  };
}

const renderTopics = createTopicsRenderer();
const listingConfiguration = renderTopics("list", "configuration");
const gridConfiguration = renderTopics("grid", "configuration");
const listingFormatting = renderTopics("list", "display");
const completeListing = renderTopics("list", "all");
const namedSelects = (html: string) => [...html.matchAll(/<select\b([^>]*)>([\s\S]*?)<\/select>/gu)];
const renderedSelection = (html: string) => namedSelects(html).map(([, attributes, options]) => [
  attributes.match(/\bname="([^"]+)"/u)?.[1],
  options.match(/<option\b[^>]*\bvalue="([^"]*)"[^>]*\bselected=""[^>]*>/u)?.[1],
]);
check(
  "The shared full-width configuration grid renders three Topics List tracks and four Grid tracks with the same native values",
  !collectionEditor.includes("surfacePresentation") &&
    !topicsEditor.includes("surfacePresentation") &&
    collectionEditor.includes("<ModuleEditorSection") &&
    collectionEditor.includes("<AdminCard") &&
    collectionEditor.includes("<AdminModuleSectionHeader") &&
    collectionEditor.includes("className={ADMIN_FORM_STACK_CLASS_NAME}") &&
    !collectionEditor.includes("MODULE_EDITOR_CONTROL_CARD_CLASS_NAME") &&
    !collectionEditor.includes("ModuleEditorFieldGrid") &&
    !collectionEditor.includes("data-collection-editor-layer") &&
    !collectionEditor.includes("eyebrow=") &&
    /<div data-admin-form-grid="plain" class="[^"]*xl:grid-cols-3\b/u.test(listingConfiguration) &&
    /<div data-admin-form-grid="plain" class="[^"]*xl:grid-cols-4\b/u.test(gridConfiguration) &&
    listingConfiguration.includes('<input type="hidden" name="items_per_row" value="3"/>') &&
    !gridConfiguration.includes('<input type="hidden" name="items_per_row"') &&
    JSON.stringify(renderedSelection(listingConfiguration)) === JSON.stringify([["collection", "category:retired-category"], ["presentation", "list"], ["item_limit", "9"]]) &&
    JSON.stringify(renderedSelection(gridConfiguration)) === JSON.stringify([["collection", "category:retired-category"], ["presentation", "grid"], ["items_per_row", "3"], ["item_limit", "9"]]) &&
    [listingConfiguration, gridConfiguration].every(html => namedSelects(html).every(([, attributes]) =>
      attributes.includes('required=""') && attributes.includes('data-admin-form-listbox-source=""'))),
);
check(
  "Collection is presented as Category without redundant helper copy",
  collectionEditor.includes('label={fieldLabel(selection.label, "categories")}') &&
    listingConfiguration.includes(">التصنيف</span>") &&
    topicsEditor.includes('label: "التصنيف"') &&
    !collectionEditor.includes('label="المجموعة"') &&
    !topicsEditor.includes('label: "المجموعة"') &&
    !topicsEditor.includes(
      "اختر كل الموضوعات أو تصنيف الموضوعات الذي سيعرضه الموديول.",
    ) &&
    !collectionEditor.includes("hint={collection.hint}"),
);
const renderedFieldCards = (html: string) => html.match(/<section\b[^>]*class="[^"]*\bself-start px-3 py-1\.5\b[^"]*"/gu)?.length ?? 0;
function hasTopicsCompactConfiguration(html: string, count: number) {
  const listboxes = html.match(/<button\b[^>]*\brole="combobox"[^>]*>/gu) ?? [];
  return renderedFieldCards(html) === count &&
    (html.match(/data-admin-form-listbox-layout="inline"/gu)?.length ?? 0) === count &&
    listboxes.length === count &&
    listboxes.every(button => /class="[^"]*\bh-9\b[^"]*\bw-fit\b/u.test(button) && button.includes("focus-visible:outline-solid"));
}
function hasIntrinsicListboxRows(html: string, count: number) {
  const rows = html.match(/<div\b[^>]*\bdata-admin-form-listbox-layout="inline"[^>]*>/gu) ?? [];
  return rows.length === count && rows.every(row =>
    row.includes("flex-[var(--admin-inline-label-flex,1_1_5rem)]") &&
    row.includes("flex-[var(--admin-inline-control-flex,1_1_7rem)]") &&
    row.includes("[--admin-inline-label-flex:1_1_auto]") &&
    row.includes("[--admin-inline-control-flex:0_1_auto]"));
}
function hasTopicsCompactFormatting(html: string) {
  return renderedFieldCards(html) === 7 &&
    (html.match(/data-admin-form-switch-surface="embedded" data-admin-form-switch-layout="inline"/gu)?.length ?? 0) === 7 &&
    (html.match(/data-module-editor-control-mode="visibility-only"/gu)?.length ?? 0) === 1 &&
    html.includes('<input type="hidden" name="show_title_on_page" value="false"/>') &&
    html.includes('<input type="hidden" name="show_image_on_page" value="true"/>') &&
    html.includes('<input type="hidden" name="show_details" value="false"/>') &&
    /<input[^>]*\brequired=""[^>]*\bname="details_text" value="نص محفوظ"/u.test(html);
}
check("Topics inherits compact field cards, controls, and formatting from the shared Collection owners",
  hasTopicsCompactConfiguration(listingConfiguration, 3) &&
  hasTopicsCompactConfiguration(gridConfiguration, 4) &&
  hasTopicsCompactFormatting(listingFormatting) &&
  renderedFieldCards(completeListing) === 10 &&
  !listingConfiguration.includes('data-collection-display-settings=""') &&
  completeListing.includes('data-collection-display-settings=""'));
for (const mutant of [
  collectionEditor.replace('layout: "inline"', 'layout: "stack"'),
  collectionEditor.replace('controlSize: "compact"', 'controlSize: "default"'),
  collectionEditor.replace('sizing: "content"', 'sizing: "full"'),
]) {
  assert.notEqual(mutant, collectionEditor);
  assert.ok(!hasTopicsCompactConfiguration(createTopicsRenderer(new Map([[collectionEditorFile, mutant]]))("list", "configuration"), 3));
}
check(
  "Topics List and Grid render intrinsic label and control widths through the shared Listbox row",
  hasIntrinsicListboxRows(listingConfiguration, 3) &&
    hasIntrinsicListboxRows(gridConfiguration, 4),
);
const fieldStyles = read(fieldStylesFile);
for (const [file, original, mutant] of [
  [collectionEditorFile, collectionEditor, collectionEditor.replace(/^\s*inlineControlWidth: "intrinsic",\r?\n/mu, "")],
  [fieldStylesFile, fieldStyles, fieldStyles.replace("flex-[var(--admin-inline-label-flex,1_1_5rem)]", "flex-[1_1_5rem]")],
  [fieldStylesFile, fieldStyles, fieldStyles.replace("[--admin-inline-control-flex:0_1_auto]", "[--admin-inline-control-flex:1_1_7rem]")],
]) {
  assert.notEqual(mutant, original);
  assert.ok(!hasIntrinsicListboxRows(createTopicsRenderer(new Map([[file, mutant]]))("list", "configuration"), 3));
}
check("Topics rejects loss of intrinsic Listbox adoption or shared row width wiring", true);
const mediaHubHarness = createCollectionEditorHarness(undefined, "/admin/pages-blocks/blocks/media-hub/13");
const { default: Feedback } = mediaHubHarness.load(
  resolve(ROOT, "src/components/admin/AdminFeedbackProvider.tsx"),
) as typeof import("../src/components/admin/AdminFeedbackProvider");
const { default: MediaHubEditor } = mediaHubHarness.load(
  resolve(ROOT, "src/components/admin/page-blocks/MediaHubModuleEditClient.tsx"),
) as typeof import("../src/components/admin/page-blocks/MediaHubModuleEditClient");
const mediaGalleryListing = renderToStaticMarkup(createElement(Feedback, null, createElement(MediaHubEditor, {
  block: {
    id: 13,
    slug: "media-listing-presentation-gallery",
    section_key: "gallery",
    name: "معرض الصور",
    description: null,
    status: "unpublished",
    config: { placement: "listing", type: "gallery", listing: { presentation: "list", itemsPerRow: 3, itemLimit: 6 } },
  },
  assignmentContext: { pages: [], assignments: [] },
  updateAction: () => undefined,
})));
check(
  "Media Hub Gallery List inherits the same intrinsic Listbox rows with its existing four-track grid and native values",
  hasIntrinsicListboxRows(mediaGalleryListing, 3) &&
    /<div data-admin-form-grid="plain" class="[^"]*xl:grid-cols-4\b/u.test(mediaGalleryListing) &&
    mediaGalleryListing.includes('<input type="hidden" name="items_per_row" value="3"/>') &&
    JSON.stringify(renderedSelection(mediaGalleryListing).filter(([name]) =>
      name === "content_type" || name === "presentation" || name === "item_limit")) ===
    JSON.stringify([["content_type", "gallery"], ["presentation", "list"], ["item_limit", "6"]]),
);
check(
  "Topics and Media Listing inherit the canonical total item count label without changing their native selections",
  [listingConfiguration, gridConfiguration, mediaGalleryListing].every(html =>
    html.includes(">عدد العناصر</span>") && !html.includes("عدد العناصر التي يتم عرضها") && !html.includes(">العناصر المعروضة</span>")) &&
    collectionEditor.includes("display.itemLimit.label ?? MODULE_EDITOR_TERMINOLOGY.itemCount.labelAr") &&
    !topicsEditor.includes('label: "العناصر المعروضة"'),
);
const premiumFormatting = collectionEditor.replaceAll("<ModuleEditorVisibilityAlignRow", '<ModuleEditorVisibilityAlignRow cardPresentation="premium"');
assert.notEqual(premiumFormatting, collectionEditor);
assert.ok(!hasTopicsCompactFormatting(createTopicsRenderer(new Map([[collectionEditorFile, premiumFormatting]]))("list", "display")));
function hasTopicsCanonicalInlineListboxes(source: string) {
  const tree = ts.createSourceFile("collection.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const listboxes: ts.JsxOpeningLikeElement[] = [];
  function visit(node: ts.Node) {
    if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && node.tagName.getText(tree) === "AdminFormListboxSelect") listboxes.push(node);
    ts.forEachChild(node, visit);
  }
  visit(tree);
  const attribute = (node: ts.JsxOpeningLikeElement, name: string) => node.attributes.properties.find((property): property is ts.JsxAttribute => ts.isJsxAttribute(property) && property.name.getText(tree) === name);
  const itemLimit = listboxes.find(node => attribute(node, "name")?.initializer?.getText(tree) === '"item_limit"');
  if (!itemLimit) return false;
  const sharedProps = source.match(/const listboxPresentation = \{([\s\S]*?)\} as const;/u)?.[1] ?? "";
  return /\blayout: "inline"/u.test(sharedProps) && !/\b(?:className|inlineWrap):/u.test(sharedProps) &&
    listboxes.every(node => node.attributes.properties.some(property =>
      ts.isJsxSpreadAttribute(property) && property.expression.getText(tree) === "listboxPresentation") &&
      ["className", "labelClassName", "inlineWrap", "layout", "inlineControlWidth"].every(name => !attribute(node, name)));
}
assert.ok(hasTopicsCanonicalInlineListboxes(collectionEditor));
for (const mutant of [
  collectionEditor.replace('layout: "inline"', 'layout: "stack"'),
  collectionEditor.replace('name="item_limit"', 'name="item_limit" labelClassName="flex-1"'),
  collectionEditor.replace('name="presentation"', 'name="presentation" className="flex flex-col"'),
  collectionEditor.replace('name="item_limit"', 'name="item_limit" inlineControlWidth="intrinsic"'),
  collectionEditor.replace('layout: "inline",', 'layout: "inline", className: "flex flex-col",'),
]) {
  assert.notEqual(mutant, collectionEditor);
  assert.ok(!hasTopicsCanonicalInlineListboxes(mutant));
}
check("All Collection listboxes including the item limit delegate inline alignment and wrapping to the shared owner", true);
check(
  "Collection options adopt the shared Admin category-tree depth contract",
  collectionEditor.includes("depth?: number;"),
);
check(
  "Listing adopts seven uniform shared Module Editor display cards",
  collectionEditor.match(/<ModuleEditorVisibilityAlignRow/gu)?.length === 7 &&
    collectionEditor.includes('data-collection-display-settings=""') &&
    collectionEditor.includes("<AdminFormGrid columns={3}>") &&
    !collectionEditor.includes("ContentDisplaySettings") &&
    [
      "show_title_on_page",
      "show_image_on_page",
      "show_category_on_page",
      "show_series_on_page",
      "show_excerpt_on_page",
      "show_date_on_page",
      "show_details",
    ].every((name) => collectionEditor.includes(`showName="${name}"`)) &&
    collectionEditor.includes('label="الصورة"') &&
    collectionEditor.includes('controlMode="visibility-only"'),
);
check(
  "every Listing text card delegates Bold and alignment to the shared row",
  ["title", "category", "series", "excerpt", "date", "details"].every(
    (field) =>
      collectionEditor.includes(`boldName="${field}_bold"`) &&
      collectionEditor.includes(`alignmentName="${field}_alignment"`),
  ),
);
check(
  "Collection options reuse the existing published Topics hierarchy owner",
  editorPage.includes("loadTopicFilterOptionsForAdmin") &&
    editorPage.includes("topicCategoryOptions") &&
    editorClient.includes("categoryOptions={topicCategoryOptions}") &&
    topicsEditor.includes("categoryOptions.map") &&
    topicsEditor.includes("depth: category.depth") &&
    topicFilterOptionsOwner.includes('.from("topic_categories")') &&
    topicFilterOptionsOwner.includes("buildAdminCategoryTree") &&
    topicFilterOptionsOwner.includes("flattenAdminCategoryTree") &&
    topicFilterOptionsOwner.includes("parent_id") &&
    topicFilterOptionsOwner.includes('.eq("status", "published")') &&
    topicFilterOptionsOwner.includes('.is("deleted_at", null)'),
);
check(
  "items-per-row control is conditional on Grid and preserved as hidden in List",
  topicsEditor.includes('supportedPresentations: ["grid"]') &&
    collectionEditor.includes("supportsItemsPerRow") &&
    collectionEditor.includes('type="hidden"') &&
    collectionEditor.includes('name="items_per_row"'),
);
check(
  "existing Content editor adopts the dedicated Listing editor",
  editorClient.includes("TopicsListingModuleEditor") &&
    editorClient.includes('editorKey === "topics-listing"') &&
    editorClient.includes('value="topics-listing"'),
);

const listingActionStart = actions.indexOf("function buildTopicsListingConfig");
const listingActionEnd = actions.indexOf(
  "function buildSearchPlatformConfig",
  listingActionStart,
);
const listingAction = actions.slice(listingActionStart, listingActionEnd);
check(
  "save owner validates every Phase 1 option against the shared contract",
  !listingAction.includes('formData.get("content_type")') &&
    listingAction.includes('formData.get("collection")') &&
    listingAction.includes("loadTopicFilterOptionsForAdmin") &&
    listingAction.includes("filterOptions.categories.some") &&
    listingAction.includes("TOPICS_LISTING_PRESENTATIONS.includes") &&
    listingAction.includes("TOPICS_LISTING_ITEMS_PER_ROW.includes") &&
    listingAction.includes("TOPICS_LISTING_ITEM_LIMITS.includes"),
);
check(
  "save owner persists Collection, presentation, and shared module display overrides",
  /return\s*\{\s*collection,[\s\S]*presentation:[\s\S]*itemsPerRow:[\s\S]*itemLimit:[\s\S]*display:[\s\S]*\};/u.test(
    listingAction,
  ) &&
    listingAction.includes(
      "buildCollectionModuleDisplayFormattingFromFormData(formData)",
    ) &&
    Object.values(CONTENT_DISPLAY_FORM_FIELDS).every((name) =>
      collectionEditor.includes(`showName="${name}"`),
    ) &&
    !listingAction.includes("buildContentDisplayOptionsFromFormData(") &&
    !listingAction.includes("buildCollectionDetailsActionFromFormData(") &&
    !/(featured|latest|manual|search|pagination|carousel|masonry)/iu.test(
      listingAction,
    ),
);
check(
  "Listing formatting uses the shared config owner without duplicate visibility keys",
    configOwner.includes("COLLECTION_DISPLAY_TEXT_FORMAT_DEFAULTS") &&
    configOwner.includes("COLLECTION_MODULE_DISPLAY_FORMATTING_CAPABILITY") &&
    configOwner.includes("resolveCollectionModuleDisplayFormatting") &&
    configOwner.includes("resolveCollectionDisplayTextFormatting") &&
    configOwner.includes("buildCollectionDisplayTextFormattingFromFormData") &&
    configOwner.includes('field: "title"') &&
    configOwner.includes("visibility: false") &&
    !listingAction.includes("showTitle"),
);
check(
  "unsupported collection values cannot be persisted",
  listingAction.includes('collectionValue === "all-topics"') &&
    listingAction.includes('collectionValue.startsWith("category:")') &&
    listingAction.includes("مجموعة الموضوعات المختارة غير مدعومة"),
);

check(
  "pure Listing presenter receives topics and config without a read owner import",
  presenter.includes("topics: Topic[]") &&
    presenter.includes("config: TopicsListingBlockConfig") &&
    presenter.includes("<CollectionListingPresentation") &&
    !/(loadPublicTopicsListing|supabase|searchParams|Pagination|FeaturedTopic)/u.test(
      presenter,
    ),
);
check(
  "pure Listing presenter implements only Grid or List and the item limit",
  presenter.includes("presentation={config.presentation}") &&
    presenter.includes("itemLimit={config.itemLimit}") &&
    presenter.includes("itemsPerRow={config.itemsPerRow}") &&
    sharedPresenter.includes("items.slice(0, itemLimit)") &&
    !/(carousel|masonry|editorial|infinite|loadMore|cardVariant)/iu.test(
      presenter,
    ),
);
check(
  "Listing passes its resolved display decision to every card",
  presenter.includes("displayOverrides={config.display}"),
);
check(
  "shared Details control owns text, visibility, Bold, and three alignments",
  collectionEditor.includes('label="زر التفاصيل"') &&
    collectionEditor.includes('name="details_text"') &&
    collectionEditor.includes('showName="show_details"') &&
    collectionEditor.includes('boldName="details_bold"') &&
    collectionEditor.includes('alignmentName="details_alignment"') &&
    sharedPresenter.includes("display.details.visible") &&
    sharedPresenter.includes("display.details.text") &&
    !sharedPresenter.includes("اقرأ المزيد"),
);
check(
  "Display cards keep the natural hierarchy and Details is last",
  collectionEditor.indexOf('showName="show_title_on_page"') <
    collectionEditor.indexOf('showName="show_image_on_page"') &&
    collectionEditor.indexOf('showName="show_image_on_page"') <
      collectionEditor.indexOf('showName="show_category_on_page"') &&
    collectionEditor.indexOf('showName="show_category_on_page"') <
      collectionEditor.indexOf('showName="show_series_on_page"') &&
    collectionEditor.indexOf('showName="show_series_on_page"') <
      collectionEditor.indexOf('showName="show_excerpt_on_page"') &&
    collectionEditor.indexOf('showName="show_excerpt_on_page"') <
      collectionEditor.indexOf('showName="show_date_on_page"') &&
    collectionEditor.indexOf('showName="show_date_on_page"') <
      collectionEditor.indexOf('showName="show_details"'),
);
check(
  "module display values override Topic defaults while non-Listing cards keep existing defaults",
  topicCard.includes("displayOverrides?.title ?? true") &&
    topicCard.includes("displayOverrides?.image ?? true") &&
    topicCard.includes("displayOverrides?.excerpt ?? true") &&
    topicCard.includes("displayOverrides?.date ?? showDateOnPage") &&
    topicCard.includes("displayOverrides?.category ?? showCategoryOnPage") &&
    topicCard.includes("displayOverrides?.series ?? showSeriesOnPage") &&
    topicCard.includes("resolveCollectionDisplayTextFormatting(") &&
    topicCard.includes("...textFormatting") &&
    topicCard.includes("DEFAULT_COLLECTION_DETAILS_ACTION") &&
    sharedPresenter.includes("display.title") &&
    sharedPresenter.includes("display.excerpt") &&
    sharedPresenter.includes("display.image"),
);
check(
  "CollectionListingCard resolves and applies every Listing text format",
  sharedPresenter.includes("resolveCollectionDisplayTextFormatting(display)") &&
    ["title", "category", "series", "excerpt", "date"].every(
      (field) =>
        sharedPresenter.includes(`textFormatting.${field}Bold`) &&
        sharedPresenter.includes(`textFormatting.${field}Alignment`),
    ) &&
    sharedPresenter.includes("pageBlockTextAlignClass"),
);
check(
  "every desktop items-per-row value maps directly to its requested column count",
  sharedPresenter.includes('2: "@2xl/slot-module:grid-cols-2"') &&
    sharedPresenter.includes('3: "@2xl/slot-module:grid-cols-3"') &&
    sharedPresenter.includes('4: "@2xl/slot-module:grid-cols-4"') &&
    !sharedPresenter.includes("@5xl/slot-module:grid-cols"),
);
check(
  "Grid cards stretch equally while title and excerpt lengths are clamped without reserved blank lines",
  sharedPresenter.includes("grid grid-cols-1 items-stretch gap-6") &&
    sharedPresenter.includes("grid h-full min-h-[390px]") &&
    sharedPresenter.includes("@2xl/collection-listing-card:min-h-0") &&
    sharedPresenter.includes("line-clamp-2 text-2xl") &&
    sharedPresenter.includes("line-clamp-3 leading-7") &&
    !sharedPresenter.includes("line-clamp-2 min-h-") &&
    !sharedPresenter.includes("line-clamp-3 min-h-"),
);
check(
  "card metadata and media keep stable visual positions",
  sharedPresenter.includes("mb-2 flex w-full flex-col gap-1 overflow-hidden") &&
    !sharedPresenter.includes("[&>*]:max-w-[48%]") &&
    sharedPresenter.includes("flex min-h-5 w-full items-center") &&
    sharedPresenter.includes('className="relative mt-auto block h-[170px]'),
);
check(
  "Details stays inside the existing metadata row without increasing card height",
  sharedPresenter.includes("showDate || showSupplementalMeta || showDetails") &&
    sharedPresenter.includes('data-collection-listing-details=""') &&
    !sharedPresenter.includes("mt-2 inline-flex min-h-10") &&
    sharedPresenter.includes('"mr-auto ml-0 text-left"') &&
    sharedPresenter.includes('"ml-auto mr-0 text-right"'),
);
check(
  "card copy uses compact natural spacing in both Grid and List",
  sharedPresenter.includes(
    'className="flex min-w-0 flex-1 flex-col gap-1.5"',
  ) &&
    sharedPresenter.includes(
      "grid h-full min-h-[390px] gap-4 px-3 py-2.5",
    ),
);
check(
  "existing page shell delegates topic-card mapping to the pure Listing presenter",
  listingShell.includes("<TopicsListingModule") &&
    !listingShell.includes("<TopicCard"),
);
check(
  "Pagination remains outside the pure Listing presenter and Featured is an independent Page Module",
  listingShell.includes('import PublicPagination from "../Pagination"') &&
    !listingShell.includes("FeaturedTopic") &&
    topicsPage.includes("composition.featuredModules") &&
    !presenter.includes("Pagination") &&
    !presenter.includes("FeaturedTopic"),
);

check(
  "assignment-scoped Topics Listing keeps loadPublicTopicsListing as the public read owner",
  listingShell.includes(
    'import { loadPublicTopicsListing } from "../../lib/topics/load-public-topics"',
  ) &&
    listingShell.includes("await loadPublicTopicsListing({") &&
    !topicsPage.includes("loadPublicTopicsListing"),
);
check(
  "assignment-scoped adapter supplies resolved topics and configured limit without a route-owned read",
  listingShell.includes("itemsPerPage: listingConfig.itemLimit") &&
    listingShell.includes("topics={topics}") &&
    listingShell.includes("config={listingConfig}") &&
    listingShell.includes("const topics = listing.visibleTopics"),
);
check(
  "persisted Collection supplies the default category to the existing public read owner",
  listingShell.includes('listingConfig.collection.type === "category"') &&
    listingShell.includes(
      "const categorySlug = requestedCategorySlug ?? configuredCategorySlug",
    ) &&
    listingShell.includes("categorySlug: categorySlug || undefined"),
);
check(
  "Topics adapter delegates the selected category without owning a database read",
  publicTopicsAdapter.includes(
    "categorySlugs: params.categorySlug ? [params.categorySlug] : []",
  ) &&
    !publicTopicsAdapter.includes("getSupabaseAdmin") &&
    !publicTopicsAdapter.includes('.from("topic_categories")'),
);
check(
  "existing Public Content owner expands selected categories through the hierarchy owner",
  publicContentOwner.includes("expandPublicCategoryHierarchy") &&
    publicContentOwner.includes("getCategoryAndDescendantIds") &&
    publicContentOwner.includes('.from("topic_categories")') &&
    publicContentOwner.includes('.eq("status", "published")') &&
    publicContentOwner.includes('.is("deleted_at", null)') &&
    publicContentOwner.includes(
      "categorySlugs: await expandPublicCategoryHierarchy(",
    ),
);
check(
  "canonical Page Composition renderer resolves every assignment-owned Listing from positive request context",
  slotNodes.includes(
    "isTopicsListingTemplate(slug, block.template.variant)",
  ) &&
    slotNodes.includes("if (context.listingContext)") &&
    slotNodes.includes("<TopicsListingContent") &&
    slotNodes.includes("block={block}") &&
    slotNodes.includes("context={context.listingContext}") &&
    slotLayout.includes("listingContext?: ListingRenderContext") &&
    slotLayout.includes("listingContext: resolvedListingContext") &&
    topicsPage.includes("hasTopicsListingAssignmentRows") &&
    topicsPage.includes(
      "isTopicsListingTemplate(state.templateSlug, state.templateVariant)",
    ) &&
    topicsPage.includes(
      "listingContext={{ publicPath: PAGE_IDENTITY.href, searchParams: params }}",
    ) &&
    genericPage.includes("listingContext={{") &&
    genericPage.includes("publicPath: page.path") &&
    aboutPageContent.includes(
      "listingContext={{ publicPath: PAGE_IDENTITY.href, searchParams }}",
    ) &&
    contactPageContent.includes(
      "listingContext={{ publicPath: PAGE_IDENTITY.href, searchParams }}",
    ) &&
    trackPageContent.includes("listingContext={{") &&
    !slotNodes.includes('publicPath === "/topics"') &&
    !topicsPage.includes("findTopicsListingBlock") &&
    !topicsPage.includes("getTopicsListingBlocks"),
);
check(
  "Intro renderer has no Listing dependency",
  !/(TopicsListing|topics-listing)/u.test(intro),
);
check(
  "Featured renderer has no Listing dependency",
  !/(TopicsListing|topics-listing)/u.test(featured),
);

check(
  "seed registers the template and delegates Assignment writes to the existing owner",
  migration.includes("public.content_block_templates") &&
    migration.includes("public.mutate_page_composition(") &&
    migration.includes("'sync_template_pages'") &&
    !/insert\s+into\s+public\.page_content_block_assignments/iu.test(
      migration,
    ) &&
    !/(create\s+table|alter\s+table|create\s+type)/iu.test(migration),
);
check(
  "immutable seed keeps its original Phase 1 config and the parser supplies display defaults",
  migration.includes('"presentation": "list"') &&
    migration.includes('"itemsPerRow": 3') &&
    migration.includes('"itemLimit": 6') &&
    !migration.includes('"contentType"') &&
    !migration.includes('"collection"') &&
    !/(featured|latest|manual|search|pagination|carousel|masonry)/iu.test(
      migration,
    ),
);

console.log(
  `Topics Listing Presentation Phase 1 verification passed (${passed} checks).`,
);
