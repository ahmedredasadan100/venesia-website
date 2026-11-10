/** Verify Projects Hub adoption of the existing Hero and Projects owners. */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const root = resolve(process.cwd());
const failures = [];
const read = (relPath) => readFileSync(resolve(root, relPath), "utf8");
const assert = (condition, message) => {
  if (!condition) failures.push(message);
};

const planSrc = read("src/lib/projects/build-projects-hub-render-plan.ts");
const planLoaderSrc = read("src/lib/projects/load-and-build-projects-hub-plan.ts");
const pageSrc = read("src/app/(site)/projects/page.tsx");
const hubPageSrc = read("src/components/projects/ProjectsHubPage.tsx");
const hubRendererSrc = read("src/components/projects/ProjectsHubModulesRenderer.tsx");
const heroContractSrc = read("src/lib/hero/hero-content-controls.ts");
const heroConfigSrc = read("src/lib/page-blocks/projects-hub-config.ts");
const heroAdapterSrc = read("src/lib/projects/project-hero-adapter.ts");
const heroRendererSrc = read("src/components/sections/DynamicHeroSection.tsx");
const heroConsumerSrc = read("src/components/projects/ProjectsHubCanonicalHero.tsx");
const heroEditorSrc = read("src/components/admin/page-blocks/editors/ProjectsHubHeroModuleEditor.tsx");
const contentEditorSrc = read("src/components/admin/page-blocks/ContentModuleEditClient.tsx");
const contentEditRouteSrc = read("src/app/admin/pages-blocks/blocks/content/[id]/page.tsx");
const contentActionsSrc = read("src/app/admin/pages-blocks/blocks/content/actions.ts");
const genericHeroEditorSrc = read("src/app/admin/pages-blocks/blocks/hero/[id]/HeroEditClient.tsx");
const genericHeroRouteSrc = read("src/app/admin/pages-blocks/blocks/hero/[id]/page.tsx");
const heroOrderEditorSrc = read("src/app/admin/pages-blocks/blocks/hero/[id]/HeroElementOrderEditor.tsx");
const genericHeroActionsSrc = read("src/app/admin/pages-blocks/blocks/hero/actions.ts");
const moduleEditorPresentationSrc = read("src/components/admin/page-blocks/ModuleEditorPresentation.tsx");
const textFieldOwnerSrc = read("src/app/admin/pages-blocks/blocks/hero/[id]/HeroTextFieldRow.tsx");
const ctaOwnerSrc = read("src/app/admin/pages-blocks/blocks/hero/[id]/HeroCtaFields.tsx");
const moduleRegistrySrc = read("src/lib/page-blocks/module-edit-registry.ts");
const moduleMetadataSrc = read("src/lib/page-composition/module-registry-metadata.ts");
const assignmentRowSrc = read("src/app/admin/pages-blocks/pages/[id]/page-blocks/PageBlocksAssignmentRow.tsx");
const pageBlocksClientSrc = read("src/app/admin/pages-blocks/pages/[id]/PageBlocksClient.tsx");
const richTextEditorSrc = read("src/components/admin/AdminRichTextEditor.tsx");
const listingSrc = read("src/components/projects/ProjectsListSection.tsx");
const filtersSrc = read("src/components/projects/ProjectsHubFilters.tsx");

assert(planSrc.includes("incomplete_hub_modules"), "all-or-nothing incomplete reason missing");
assert(planSrc.includes("required_module_missing"), "required module missing markers absent");
assert(!planSrc.includes("unsupported_slot"), "Projects plan must not constrain Position to the current Theme layout");
assert(planSrc.includes("position: assignment.slot"), "Projects plan must preserve Assignment Position");
assert(
  hubRendererSrc.includes("modulesByPosition") && hubRendererSrc.includes("data-layout-slot={position}"),
  "Projects Theme must map Page Composition Regions without changing the CMS contract",
);
assert(pageSrc.includes("loadAndBuildProjectsHubPlan"), "projects page must load the canonical CMS plan");
const pageTree = ts.createSourceFile("ProjectsPage.tsx", pageSrc, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const pageFunction = pageTree.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === "ProjectsPage");
const loaderTree = ts.createSourceFile("ProjectsPlanLoader.ts", planLoaderSrc, ts.ScriptTarget.Latest, true);
const readErrorClass = loaderTree.statements.find(node => ts.isClassDeclaration(node) && node.name?.text === "ProjectsHubPublicReadError");
if (!pageFunction || !readErrorClass) throw new Error("The canonical Projects page and public read error owner must remain available");
const compiledPage = ts.transpileModule(
  `${readErrorClass.getText(loaderTree).replace(/^export /u, "")}\n${pageFunction.getText(pageTree).replace(/^export default /u, "")}`,
  { compilerOptions: { jsx: ts.JsxEmit.React, jsxFactory: "createElement", target: ts.ScriptTarget.ES2022 } },
).outputText;
let fixturePlan = { status: "unavailable", reason: "incomplete_hub_modules", modules: [] };
let publishedProjectReads = 0;
const fixtureProjects = [{ id: "isolated-read-only-project" }];
const pageOwner = runInNewContext(`${compiledPage}\n({ ProjectsPage, ProjectsHubPublicReadError });`, {
  loadAndBuildProjectsHubPlan: async () => fixturePlan,
  loadPublishedProjects: async () => { publishedProjectReads += 1; return fixtureProjects; },
  ProjectsHubUnavailableState: "canonical-unavailable-owner",
  ProjectsHubPage: "canonical-hub-owner",
  createElement: (type, props) => ({ type, props }),
  logWarn: () => {},
});
const unavailableResult = await pageOwner.ProjectsPage();
assert(
  unavailableResult.type === "canonical-unavailable-owner" && publishedProjectReads === 0 &&
    pageSrc.includes("ProjectsHubUnavailableState,") &&
    hubPageSrc.includes("export function ProjectsHubUnavailableState()") &&
    hubPageSrc.includes('data-projects-hub-state="unavailable"'),
  "incomplete composition must fail closed through the canonical unavailable owner before project data loads",
);
fixturePlan = { status: "error", reason: "composition_read_error", modules: [] };
let thrownReadError;
try { await pageOwner.ProjectsPage(); } catch (error) { thrownReadError = error; }
assert(
  thrownReadError instanceof pageOwner.ProjectsHubPublicReadError &&
    thrownReadError.reason === fixturePlan.reason && publishedProjectReads === 0,
  "Projects public read errors must throw through their canonical error owner without rendering or loading project data",
);
fixturePlan = { status: "ready", modules: [{ slug: "isolated-module" }] };
const readyResult = await pageOwner.ProjectsPage();
assert(
  readyResult.type === "canonical-hub-owner" && readyResult.props.projects === fixtureProjects &&
    readyResult.props.modulePlan === fixturePlan.modules && publishedProjectReads === 1,
  "ready composition must pass its actual modules and project read to the canonical Hub owner",
);
assert(!pageSrc.includes("isProjectsHubCmsEnabled"), "projects page must not have an environment adoption gate");
assert(!planLoaderSrc.includes("feature_flag_disabled"), "plan loader must not expose a feature-flag bypass");
assert(
  !existsSync(resolve(root, "src/lib/projects/projects-hub-cms-flag.ts")),
  "the Projects Hub Hero feature flag owner must be retired",
);
assert(!hubPageSrc.includes("useCmsPlan"), "Projects Hub must not keep a parallel static render branch");
assert(!hubPageSrc.includes("<ProjectsHubCanonicalHero"), "Hero rendering must occur only through the module plan");

assert(
  (listingSrc.match(/<ProjectListingEnglishName/g) ?? []).length === 2,
  "list and card views must share one English-name presentation owner",
);
assert(
  !filtersSrc.includes("إعادة تعيين الفلاتر") &&
    filtersSrc.includes("visibleFilters") &&
    filtersSrc.includes("options[0]?.id ?? \"all\""),
  "projects filters must consume configured visibility without a parallel reset action",
);

for (const field of ["showEyebrow", "showTitle", "showSubtitle", "showDescription", "showCta", "ctaBold", "ctaAlignment"]) {
  assert(heroConfigSrc.includes(field), `Hero contract adoption missing ${field}`);
}
assert(heroContractSrc.includes('"cta"'), "shared Hero CTA element is missing");
assert(!heroContractSrc.includes('  "explore",'), "Explore must not remain a second Hero element contract");
assert(
  heroContractSrc.includes("parseHeroContentControlsFormData") &&
    contentActionsSrc.includes("parseHeroContentControlsFormData") &&
    genericHeroActionsSrc.includes("parseHeroContentControlsFormData"),
  "Generic and Projects Hub saves must use the same Hero presentation parser",
);

assert(heroEditorSrc.includes("HeroVisibilityAlignRow"), "Projects Hub must adopt shared visibility/alignment controls");
assert(!heroEditorSrc.includes("AdminFormSwitch"), "Projects Hub must not rebuild visibility controls locally");
assert(!heroEditorSrc.includes('name="project_order"'), "Hero must not own project ordering");
assert(!heroEditorSrc.includes('name="hidden_project_ids"'), "Hero must not own project visibility selection");
assert(!heroEditorSrc.includes('name="images"'), "Hero must not expose parallel project media controls");
assert(heroEditorSrc.includes('type="hidden" name="selection_mode"'), "single selection mode must be hidden");
for (const field of ["project_type", "limit", "autoplay_ms", "empty_state"]) {
  assert(heroEditorSrc.includes(`name="${field}"`), `Projects Hub editor missing ${field}`);
}
assert(!heroEditorSrc.includes('name="hero_variant"'), "Hero variant must not use a Projects Hub-local placement");
assert(
  contentEditorSrc.includes('type="hidden"') && contentEditorSrc.includes('name="hero_variant"'),
  "the single Projects Hub Hero variant must remain a hidden save contract",
);
assert(
  !contentEditorSrc.includes('label="نمط العرض"'),
  "a fixed one-option Projects Hub Hero variant must not remain a visible control",
);
assert(
  !contentEditorSrc.includes('id: "media-desktop"') && !contentEditorSrc.includes('id: "media-mobile"'),
  "Projects Hub must not expose read-only media tabs for Project Domain-owned images",
);
const topFieldIndexes = ["project_type", "limit", "autoplay_ms"].map((field) =>
  heroEditorSrc.indexOf(`name="${field}"`),
);
assert(topFieldIndexes.every((value) => value >= 0), "top-row fields must exist");
assert(topFieldIndexes.every((value, index) => index === 0 || value > topFieldIndexes[index - 1]), "top-row field order drifted");
assert(heroEditorSrc.indexOf('name="empty_state"') > topFieldIndexes.at(-1), "empty-state message must be a separate later row");
const presentationTree = ts.createSourceFile('ModuleEditorPresentation.tsx', moduleEditorPresentationSrc, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const visibilityOwner = presentationTree.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'ModuleEditorVisibilityAlignRow');
const visibilityProps = visibilityOwner?.parameters[0]?.name;
const visibilityCardDefault = visibilityProps && ts.isObjectBindingPattern(visibilityProps)
  ? visibilityProps.elements.find(binding => (binding.propertyName ?? binding.name).getText(presentationTree) === 'cardPresentation')?.initializer?.getText(presentationTree)
  : undefined;
function hasProjectHubSourceLayout(source, cardDefault = visibilityCardDefault) {
  const tree = ts.createSourceFile('ProjectsHubHeroModuleEditor.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX), nodes = [];
  function visit(node) { if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) nodes.push(node); ts.forEachChild(node, visit); }
  visit(tree);
  const named = name => nodes.filter(node => node.tagName.getText(tree) === name);
  const attr = (node, name) => node.attributes.properties.find(prop => ts.isJsxAttribute(prop) && prop.name.getText(tree) === name)?.initializer?.getText(tree);
  const inside = (node, parent) => { for (let current = node.parent; current; current = current.parent) if (current === parent) return true; return false; };
  const fields = named('ModuleEditorField'), grid = named('ModuleEditorFieldGrid');
  if (grid.length !== 1 || attr(grid[0], 'presentation') !== '"plain"') return false;
  for (const name of ['project_type', 'limit', 'autoplay_ms']) {
    const input = nodes.find(node => attr(node, 'name') === '"' + name + '"');
    if (!input || !inside(input, grid[0].parent) || !fields.some(field => inside(input, field.parent) && attr(field, 'span') === '{4}')) return false;
  }
  const empty = named('textarea').find(node => attr(node, 'name') === '"empty_state"');
  const fieldCards = named('AdminCard').filter(card => inside(card, grid[0].parent));
  const visibilityRows = named('HeroVisibilityAlignRow');
  return Boolean(empty && fields.some(field => inside(empty, field.parent) && attr(field, 'span') === '{12}') &&
    fieldCards.length === 4 && fieldCards.every(card => attr(card, 'presentation') === '"field"') &&
    visibilityRows.length === 4 && visibilityRows.every(row => (attr(row, 'cardPresentation') ?? cardDefault) === '"field"') &&
    named('AdminFormGrid').some(row => attr(row, 'columns') === '{2}' && visibilityRows.every(node => inside(node, row.parent))));
}
assert(hasProjectHubSourceLayout(heroEditorSrc), 'Projects Hub source controls retain three canonical four-column tracks, full-width empty-state and two-card visibility rows');
for (const [from, to] of [['span={4}', 'span={8}'], ['columns={2}', 'columns={1}'], ['name="project_type"', 'name="unrelated_type"'], ['span={12}', 'span={4}'], ['presentation="plain"', 'presentation="aligned-fields"'], ['presentation="field"', 'presentation="premium"'], ['<HeroVisibilityAlignRow', '<HeroVisibilityAlignRow cardPresentation="premium"']]) {
  const mutant = heroEditorSrc.replace(from, to); assert(mutant !== heroEditorSrc && !hasProjectHubSourceLayout(mutant), 'Projects Hub layout rejects lost field/row ownership: ' + from);
}
assert(!hasProjectHubSourceLayout(heroEditorSrc, '"premium"'), 'Projects Hub source rejects restoring the old default');

assert(contentEditorSrc.includes("HeroCtaFields"), "Projects Hub must adopt the shared CTA editor");
assert(contentEditorSrc.includes("HeroElementOrderEditor"), "Projects Hub must adopt the shared element-order editor");
assert(contentEditorSrc.includes("PROJECTS_HUB_HERO_ELEMENT_KEYS"), "Projects Hub order applicability must be explicit");
assert(!contentEditorSrc.includes("ProjectsHubHeroActionsEditor"), "parallel Projects Hub CTA editor must be removed");
assert(!contentEditorSrc.includes("ProjectsHubHeroOrderEditor"), "parallel Projects Hub order editor must be removed");
assert(
  contentEditRouteSrc.includes('.from("hero_templates")') &&
    contentEditRouteSrc.includes('.eq("variant", "project-detail")') &&
    contentEditRouteSrc.includes("withModuleEditorReturnPageId(") &&
    contentEditRouteSrc.includes("?tab=buttons") &&
    contentEditorSrc.includes('id: "details"') &&
    contentEditorSrc.includes('moduleSlug={presentationSlug}') &&
    contentEditorSrc.includes("PROJECT_HERO_ACTION_KEYS.map") &&
    contentEditorSrc.includes("data-related-project-hero-action-card") &&
    contentEditorSrc.indexOf("<ProjectDetailHeroEditorLinks") >
      contentEditorSrc.indexOf('id: "details"') &&
    moduleMetadataSrc.includes('navigationLabelAr: "شرائح الهيرو"') &&
    moduleMetadataSrc.includes('navigationLabelAr: "زر التفاصيل"') &&
    moduleMetadataSrc.includes('navigationLabelAr: "Hero التفاصيل"') &&
    !contentEditorSrc.includes("show_project_download_action") &&
    genericHeroRouteSrc.includes('resolvedSearch.tab === "buttons"') &&
    genericHeroEditorSrc.includes("initialTabId={initialTabId}") &&
    heroOrderEditorSrc.includes('id={`project-hero-action-${key}`}'),
  "Projects Hub and Project Detail Hero must remain distinct editors with shared navigation between their owners",
);
assert(textFieldOwnerSrc.includes("HeroVisibilityAlignRow"), "Generic text controls must compose the same visibility owner");
assert(!textFieldOwnerSrc.includes("function toolClass"), "Generic text fields must not duplicate the alignment toolbar");
assert(
  moduleEditorPresentationSrc.includes("boldName") &&
    moduleEditorPresentationSrc.includes("name={boldName}") &&
    moduleEditorPresentationSrc.includes("preserveUnsetBold = false") &&
    moduleEditorPresentationSrc.includes('controlMode === "text" && enableBold && Boolean(boldName)') &&
    /const submittedBold = hasBoldControl\s*\? bold\s*: preserveUnsetBold \? boldDefault : \(boldDefault \?\? false\);/u.test(moduleEditorPresentationSrc) &&
    moduleEditorPresentationSrc.includes("boldName && submittedBold !== undefined") &&
    moduleEditorPresentationSrc.includes("value={String(submittedBold)}"),
  "saved bold values must stay in the shared formatting owner",
);
assert(moduleEditorPresentationSrc.includes("AdminTextFormatControls"), "typographic weight must remain a shared Hero CMS product control");
assert(moduleEditorPresentationSrc.includes('data-module-editor-control-row=""'), "all Hero fields must use one visual control row");
assert(
  moduleEditorPresentationSrc.includes("flex-nowrap") && moduleEditorPresentationSrc.includes("justify-between"),
  "shared Hero toolbars must keep one stable responsive layout",
);
assert(genericHeroEditorSrc.includes("HeroCtaFields"), "Generic Hero must consume the shared CTA editor");
const heroTree = ts.createSourceFile("HeroEditClient.tsx", genericHeroEditorSrc, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const heroNodes = [];
function visitHero(node) { heroNodes.push(node); ts.forEachChild(node, visitHero); }
visitHero(heroTree);
const heroAttribute = (node, name) => node.attributes.properties.find(prop => ts.isJsxAttribute(prop) && prop.name.getText(heroTree) === name);
const heroFieldNodes = heroNodes.filter(node => ts.isJsxSelfClosingElement(node) && node.tagName.getText(heroTree) === "HeroTextFieldRow");
const heroDescription = heroFieldNodes.find(node => heroAttribute(node, "name")?.initializer?.getText(heroTree) === '"description"');
assert(
  genericHeroEditorSrc.includes("HeroVisibilityAlignRow") && heroDescription &&
    heroAttribute(heroDescription, "preserveRichText") &&
    heroAttribute(heroDescription, "boldName")?.initializer?.getText(heroTree) === '"description_bold"' &&
    textFieldOwnerSrc.includes("HeroVisibilityAlignRow") &&
    textFieldOwnerSrc.includes('type="hidden"') && textFieldOwnerSrc.includes("name={name}") &&
    textFieldOwnerSrc.includes("value={text === initialText ? defaultValue : text}") &&
    textFieldOwnerSrc.includes('name={preserveRichText ? `${name}_editor` : name}') &&
    textFieldOwnerSrc.includes("onChange={(event) => setText(event.target.value)}") &&
    !textFieldOwnerSrc.includes("<textarea") && !genericHeroEditorSrc.includes("AdminRichTextEditor") &&
    !genericHeroEditorSrc.includes("visibilityName=") &&
    !genericHeroEditorSrc.includes("enableTextAlign"),
  "Generic Hero description must retain its original rich value until edited through the single-line field and shared Hero toolbar",
);
const heroContent = heroNodes.find(node => ts.isVariableDeclaration(node) && node.name.getText(heroTree) === "contentTab")?.initializer;
const contentGrids = heroNodes.filter(node => ts.isJsxOpeningElement(node) && node.tagName.getText(heroTree) === "AdminFormGrid" && heroContent && node.pos >= heroContent.pos && node.end <= heroContent.end);
assert(
  heroContent && ts.isConditionalExpression(heroContent) && heroContent.condition.getText(heroTree) === "isProjectDetail" &&
    contentGrids.length === 2 && contentGrids.every(node => heroAttribute(node, "columns")?.initializer?.getText(heroTree) === "{2}") &&
    JSON.stringify(heroFieldNodes.map(node => heroAttribute(node, "name")?.initializer?.getText(heroTree))) === JSON.stringify(['"eyebrow"', '"title"', '"highlight"', '"subtitle"', '"description"']) &&
    !heroContent.whenTrue.getText(heroTree).includes("<HeroTextFieldRow") &&
    !heroContent.getText(heroTree).includes("<ModuleEditorSection") &&
    richTextEditorSrc.includes('label && toolbarMode !== "none"') &&
    !richTextEditorSrc.includes("toolbarPlacement") &&
    !richTextEditorSrc.includes("visibilityName"),
  "Generic Hero must keep a balanced responsive grid without duplicate or dead rich-text presentation controls",
);
assert(!genericHeroEditorSrc.includes("show_cta_element"), "CTA visibility must have one canonical form key");
assert(!genericHeroEditorSrc.includes("show_explore"), "Generic Hero must not expose a parallel Explore control");
assert(ctaOwnerSrc.includes('linkSource?: "admin" | "project-domain"'), "shared CTA editor must declare link ownership");
assert(
  ctaOwnerSrc.includes("HeroVisibilityAlignRow") &&
    ctaOwnerSrc.includes('alignmentName="cta_alignment"') &&
    ctaOwnerSrc.includes('showName="show_cta"') &&
    ctaOwnerSrc.includes('boldName="cta_bold"'),
  "shared CTA editor must own text/link/visibility/bold/alignment UX",
);
assert(!contentEditorSrc.includes("الأزرار والإجراءات"), "Projects Hub must not duplicate the shared Hero CTA tab heading");
function hasProjectDomainCtaOwnership(source, cardDefault = visibilityCardDefault) {
  const tree = ts.createSourceFile('HeroCtaFields.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX), nodes = [];
  function visit(node) { nodes.push(node); ts.forEachChild(node, visit); } visit(tree);
  const branch = nodes.find(node => ts.isIfStatement(node) && node.expression.getText(tree) === 'linkSource === "project-domain"');
  if (!branch) return false;
  const label = nodes.find(node => ts.isVariableDeclaration(node) && node.name.getText(tree) === 'projectActionLabelField')?.initializer;
  if (!label || !ts.isParenthesizedExpression(label) || !ts.isJsxSelfClosingElement(label.expression)) return false;
  const labelField = label.expression;
  const attr = (element, name) => element.attributes.properties.find(prop => ts.isJsxAttribute(prop) && prop.name.getText(tree) === name)?.initializer?.getText(tree);
  const rows = nodes.filter(node => ts.isJsxOpeningElement(node) && node.tagName.getText(tree) === 'HeroVisibilityAlignRow');
  const projectRow = rows.find(node => node.pos >= branch.thenStatement.pos && node.end <= branch.thenStatement.end);
  const adminRow = rows.find(node => node.pos >= branch.end);
  if (rows.length !== 2 || !projectRow || !adminRow || rows.some(row => (attr(row, 'cardPresentation') ?? cardDefault) !== '"field"')) return false;
  const returned = branch.thenStatement.getText(tree);
  return returned.includes('<HeroVisibilityAlignRow') && returned.includes('label="زر فتح تفاصيل المشروع"') &&
    returned.includes('alignmentName="cta_alignment"') && returned.includes('showName="show_cta"') && returned.includes('boldName="cta_bold"') &&
    returned.includes('{projectActionLabelField}') && returned.includes('<AdminFormField label="نص زر فتح التفاصيل"') && !returned.includes('<AdminLinkField') &&
    attr(labelField, 'name') === '"primary_cta_label"' && attr(labelField, 'aria-label') === '"نص زر فتح تفاصيل المشروع"' && attr(labelField, 'maxLength') === '{100}' &&
    attr(labelField, 'defaultValue') === '{primaryLabel}' && attr(labelField, 'className') === '{fieldClassName("h-11 min-w-0")}';
}
assert(hasProjectDomainCtaOwnership(ctaOwnerSrc), 'Both CTA paths inherit the shared field card; project-domain retains its native label and no editable link owner');
assert(!hasProjectDomainCtaOwnership(ctaOwnerSrc, '"premium"'), 'Both CTA paths reject restoring the old default');
for (const [from, to] of [['linkSource === "project-domain"', 'linkSource === "admin"'], ['{projectActionLabelField}', '<AdminLinkField prefix="primary_cta" />'], ['name="primary_cta_label"', 'name="lost_cta"'], ['showName="show_cta"', 'showName="lost_visibility"'], ['label="زر فتح تفاصيل المشروع"', 'label="زر فتح تفاصيل المشروع" cardPresentation="premium"'], ['label="تنسيق الأزرار"', 'label="تنسيق الأزرار" cardPresentation="premium"']]) {
  const mutant = ctaOwnerSrc.replace(from, to); assert(mutant !== ctaOwnerSrc && !hasProjectDomainCtaOwnership(mutant), 'Project-domain CTA rejects lost domain/native ownership: ' + from);
}

assert(
  moduleRegistrySrc.includes("resolveModuleProductKind") &&
    moduleRegistrySrc.includes('return "hero"') &&
    contentEditorSrc.includes('moduleKind={moduleProductKind}') &&
    assignmentRowSrc.includes("row.template_slug") &&
    assignmentRowSrc.includes("row.template_variant") &&
    pageBlocksClientSrc.includes("resolveModuleProductKind"),
  "Projects Hub Hero product classification must resolve once while persistence remains Content",
);

assert(
  heroContractSrc.includes("HERO_TEMPLATE_VARIANTS = [") &&
    heroContractSrc.includes('"project-detail",') &&
    /HERO_DOMAIN_BACKED_TEMPLATE_VARIANTS\s*=\s*\[\s*"project-detail",?\s*\]/.test(
      heroContractSrc,
    ) &&
    heroContractSrc.includes("HERO_TEMPLATE_VARIANT_OPTIONS_AR") &&
    heroContractSrc.includes("parseHeroTemplateVariant") &&
    read("src/app/admin/pages-blocks/blocks/hero/[id]/page.tsx").includes("HERO_TEMPLATE_VARIANT_OPTIONS_AR") &&
    read("src/app/admin/pages-blocks/blocks/hero/HeroManagerClient.tsx").includes("HERO_TEMPLATE_VARIANT_OPTIONS_AR") &&
    genericHeroActionsSrc.match(/parseHeroTemplateVariant\(formData\.get\("variant"\)\)/g)?.length === 2,
  "Hero Template variants must author presentation while domain-backed content ownership remains explicit",
);

assert(heroAdapterSrc.includes("sortProjectsByHomepageOrder(projects)"), "Hero must consume Projects Domain ordering");
assert(!heroAdapterSrc.includes("config.projectReferences"), "Hero adapter must not apply parallel project ordering");
assert(heroAdapterSrc.includes("project.heroImage.src"), "Hero images must come from Projects Domain");
assert(heroAdapterSrc.includes("primaryCtaLabel") && heroAdapterSrc.includes("primaryCtaHref"), "Projects Hub must adapt into the shared CTA contract");
assert(!heroAdapterSrc.includes("exploreLabel") && !heroAdapterSrc.includes("exploreHref"), "parallel Explore CTA adapter must be removed");
assert(!heroRendererSrc.includes("HeroExploreLink"), "parallel Explore renderer must be removed");
assert(heroRendererSrc.includes("HeroCtaButtons"), "shared Hero CTA renderer must remain canonical");
assert(heroConsumerSrc.includes("DynamicHeroSection"), "Projects Hub must render through the shared Hero facade");
assert(!heroConsumerSrc.includes("FALLBACK_MODULE"), "Projects Hub must not keep a local Hero fallback module");

assert(
  heroRendererSrc.includes('variant === "home-cinematic" || variant === "projects-hub"') &&
    heroRendererSrc.includes("const config = getHeroConfig(hero)") &&
    heroRendererSrc.includes("InternalDynamicHero"),
  "Home, Projects Hub, and Internal Hero must resolve the same presentation contract",
);

if (failures.length) {
  console.error("verify-projects-hub-readiness FAILED:");
  for (const item of failures) console.error(` - ${item}`);
  process.exit(1);
}

console.log("verify-projects-hub-readiness OK");
