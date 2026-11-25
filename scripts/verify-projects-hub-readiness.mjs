/** Verify Projects Hub adoption of the existing Hero and Projects owners. */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";
import { createJiti } from "jiti";
import ts from "typescript";
import { isSingletonHeroTemplateVariant } from "../src/lib/hero/hero-content-controls.ts";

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
const heroStateTypeSource = read("src/lib/load-hero-section.ts");
const heroSlotTypeSource = read("src/lib/page-blocks/page-composition-types.ts");
assert(heroStateTypeSource.includes("domainSlides?: readonly HeroDomainSlide[];"), "HeroSectionState must preserve optional read-only runtime domain slides");
assert(heroSlotTypeSource.includes("domainSlides?: readonly HeroDomainSlide[];"), "HeroSlotEntry must preserve optional read-only runtime domain slides");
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
const heroVisibilityAdapterSrc = read("src/app/admin/pages-blocks/blocks/hero/[id]/HeroVisibilityAlignRow.tsx");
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
    heroConfigSrc.includes("parseHeroContentControlsFormData") &&
    contentActionsSrc.includes("return parseProjectsHubHeroFormData(formData)") &&
    genericHeroActionsSrc.includes("...parseProjectsHubHeroFormData(formData)") &&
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
function hasCanonicalHeroToolsPolicy(source) {
  const tree = ts.createSourceFile('HeroVisibilityAlignRow.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const owner = tree.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'HeroVisibilityAlignRow');
  const statement = owner?.body?.statements[0];
  if (owner?.body?.statements.length !== 1 || !statement || !ts.isReturnStatement(statement) || !statement.expression || !ts.isJsxSelfClosingElement(statement.expression)) return false;
  const row = statement.expression, properties = row.attributes.properties;
  const imported = tree.statements.some(node => ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier) && node.moduleSpecifier.text.endsWith('/ModuleEditorPresentation') && node.importClause?.namedBindings && ts.isNamedImports(node.importClause.namedBindings) && node.importClause.namedBindings.elements.some(binding => binding.name.text === 'ModuleEditorVisibilityAlignRow' && !binding.propertyName));
  const placement = properties.find(property => ts.isJsxAttribute(property) && property.name.getText(tree) === 'visibilityPlacement')?.initializer;
  const fallback = placement && ts.isJsxExpression(placement) ? placement.expression : undefined;
  return Boolean(imported && row.tagName.getText(tree) === 'ModuleEditorVisibilityAlignRow' && properties.length === 2 &&
    ts.isJsxSpreadAttribute(properties[0]) && properties[0].expression.getText(tree) === 'props' &&
    fallback && ts.isBinaryExpression(fallback) && fallback.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken &&
    ts.isPropertyAccessExpression(fallback.left) && fallback.left.expression.getText(tree) === 'props' && fallback.left.name.text === 'visibilityPlacement' && ts.isStringLiteral(fallback.right) && fallback.right.text === 'tools');
}
assert(hasCanonicalHeroToolsPolicy(heroVisibilityAdapterSrc), 'Hero owns one tools fallback in its existing thin adapter and preserves the explicit shared placement mechanism');
for (const [from, to] of [['props.visibilityPlacement ?? "tools"', 'props.visibilityPlacement ?? "title"'], ['props.visibilityPlacement ?? "tools"', '"tools"'], ['{...props}', '{...{}}']]) {
  const mutant = heroVisibilityAdapterSrc.replace(from, to);
  assert(mutant !== heroVisibilityAdapterSrc && !hasCanonicalHeroToolsPolicy(mutant), 'Hero central tools policy rejects title fallback, lost explicit mechanism or lost prop forwarding');
}
function hasProjectHubSourceLayout(source, cardDefault = visibilityCardDefault) {
  const tree = ts.createSourceFile('ProjectsHubHeroModuleEditor.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX), nodes = [];
  function visit(node) { if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) nodes.push(node); ts.forEachChild(node, visit); }
  visit(tree);
  const named = name => nodes.filter(node => node.tagName.getText(tree) === name);
  const attribute = (node, name) => node.attributes.properties.find(prop => ts.isJsxAttribute(prop) && prop.name.getText(tree) === name)?.initializer;
  const attr = (node, name) => attribute(node, name)?.getText(tree);
  const inside = (node, parent) => { for (let current = node.parent; current; current = current.parent) if (current === parent) return true; return false; };
  const canonical = (name, suffix) => tree.statements.some(statement => ts.isImportDeclaration(statement) &&
    ts.isStringLiteral(statement.moduleSpecifier) && statement.moduleSpecifier.text.endsWith(suffix) &&
    statement.importClause?.namedBindings && ts.isNamedImports(statement.importClause.namedBindings) &&
    statement.importClause.namedBindings.elements.some(binding => binding.name.text === name && (binding.propertyName ?? binding.name).text === name));
  const fields = named('ModuleEditorField'), grid = named('ModuleEditorFieldGrid');
  if (grid.length !== 1 || attr(grid[0], 'presentation') !== '"plain"' || attr(grid[0], 'className') !== undefined ||
    !canonical('ModuleEditorFieldGrid', '/ModuleEditorPresentation') || !canonical('ModuleEditorField', '/ModuleEditorPresentation') ||
    !canonical('AdminFormGrid', '/ui') || !canonical('AdminCard', '/ui') || !canonical('AdminFormListboxSelect', '/ui') ||
    !canonical('PROJECTS_HUB_HERO_PROJECT_TYPES', '/projects-hub-config')) return false;
  const widths = attribute(grid[0], 'columnWidths');
  if (!widths || !ts.isJsxExpression(widths) || !widths.expression || !ts.isArrayLiteralExpression(widths.expression) ||
    widths.expression.elements.length !== 3 || !widths.expression.elements.every(value => ts.isStringLiteral(value) && value.text === 'content')) return false;
  const row = grid[0].parent;
  const outer = row.parent;
  if (!ts.isJsxElement(row) || !ts.isJsxElement(outer) || outer.openingElement.tagName.getText(tree) !== 'AdminFormGrid' ||
    attr(outer.openingElement, 'columns') !== '{1}' || outer.openingElement.attributes.properties.length !== 1) return false;
  const directChildren = parent => parent.children.filter(child => ts.isJsxElement(child) || ts.isJsxSelfClosingElement(child));
  const outerChildren = directChildren(outer);
  const rowFields = fields.filter(field => inside(field, row));
  if (outerChildren.length !== 2 || outerChildren[0] !== row || !ts.isJsxElement(outerChildren[1]) || outerChildren[1].openingElement.tagName.getText(tree) !== 'AdminCard' ||
    fields.length !== 3 || rowFields.length !== 3 || directChildren(row).length !== 3 || directChildren(row).some((child, index) => !ts.isJsxElement(child) || child.openingElement !== rowFields[index])) return false;
  for (const [index, name] of ['project_type', 'limit', 'autoplay_ms'].entries()) {
    const controls = nodes.filter(node => attr(node, 'name') === '"' + name + '"');
    if (controls.length !== 1 || !inside(controls[0], rowFields[index].parent) || attr(rowFields[index], 'span') !== '{4}') return false;
  }
  const empty = named('textarea').find(node => attr(node, 'name') === '"empty_state"');
  const fieldCards = named('AdminCard').filter(card => inside(card, outer));
  const projectTypes = named('AdminFormListboxSelect').filter(node => attr(node, 'name') === '"project_type"');
  const projectType = projectTypes[0];
  const options = projectType && attribute(projectType, 'options');
  const map = options && ts.isJsxExpression(options) ? options.expression : undefined;
  const optionFactory = map && ts.isCallExpression(map) ? map.arguments[0] : undefined;
  const optionBody = optionFactory && ts.isArrowFunction(optionFactory) && ts.isParenthesizedExpression(optionFactory.body) ? optionFactory.body.expression : undefined;
  const optionProperty = name => optionBody && ts.isObjectLiteralExpression(optionBody)
    ? optionBody.properties.find(property => ts.isPropertyAssignment(property) && property.name.getText(tree) === name)?.initializer
    : undefined;
  const optionLabel = optionProperty('label');
  const hasCanonicalOptions = Boolean(map && ts.isCallExpression(map) && ts.isPropertyAccessExpression(map.expression) &&
    map.expression.expression.getText(tree) === 'PROJECTS_HUB_HERO_PROJECT_TYPES' && map.expression.name.text === 'map' &&
    map.arguments.length === 1 && optionFactory && ts.isArrowFunction(optionFactory) && optionFactory.parameters.length === 1 &&
    optionFactory.parameters[0].name.getText(tree) === 'type' && optionProperty('value')?.getText(tree) === 'type' &&
    optionLabel && ts.isConditionalExpression(optionLabel) && optionLabel.condition.getText(tree) === 'type === "residential"' &&
    optionLabel.whenTrue.getText(tree) === '"سكنية"' && ts.isConditionalExpression(optionLabel.whenFalse) &&
    optionLabel.whenFalse.condition.getText(tree) === 'type === "commercial"' &&
    optionLabel.whenFalse.whenTrue.getText(tree) === '"تجارية"' && optionLabel.whenFalse.whenFalse.getText(tree) === '"سكنية وتجارية"');
  const sourceControls = ['project_type', 'limit', 'autoplay_ms', 'empty_state'].map(name => nodes.find(node => attr(node, 'name') === '"' + name + '"'));
  const visibilityRows = named('HeroVisibilityAlignRow');
  const numberBindings = [[sourceControls[1], '{1}', '{12}', undefined, '{config.limit}'], [sourceControls[2], '{1000}', '{60000}', '{500}', '{config.autoplayMs}']];
  return Boolean(numberBindings.every(([input, min, max, step, value]) => input && attr(input, 'type') === '"number"' && attr(input, 'dir') === '"ltr"' &&
      attr(input, 'min') === min && attr(input, 'max') === max && attr(input, 'step') === step && attr(input, 'defaultValue') === value &&
      attr(input, 'className') === '{adminFormFieldClassName(ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME, "compact")}') &&
    empty && inside(empty, outerChildren[1]) && !inside(empty, row) && attr(empty, 'rows') === '{3}' && attr(empty, 'defaultValue') === '{config.emptyState ?? ""}' &&
    fieldCards.length === 4 && fieldCards.every((card, index) => attr(card, 'presentation') === '"field"' && attr(card, 'className') === '"self-start"' && attr(card, 'sizing') === (index < 3 ? '"content"' : undefined) && sourceControls[index] && inside(sourceControls[index], card.parent) &&
      (index < 3 ? inside(card, rowFields[index].parent) : card.parent === outerChildren[1])) &&
    projectTypes.length === 1 && projectType && fieldCards.filter(card => inside(projectType, card.parent)).length === 1 && inside(projectType, fieldCards[0].parent) &&
    attr(projectType, 'layout') === '"inline"' && attr(projectType, 'inlineControlWidth') === '"intrinsic"' && attr(projectType, 'fieldSizing') === '"content"' &&
    attr(projectType, 'controlSize') === '"compact"' && attr(projectType, 'sizing') === '"content"' &&
    attr(projectType, 'defaultValue') === '{config.projectType}' && hasCanonicalOptions &&
    visibilityRows.length === 4 && visibilityRows.every(row => (attr(row, 'cardPresentation') ?? cardDefault) === '"field"' && !attribute(row, 'visibilityPlacement')) &&
    named('AdminFormGrid').some(row => attr(row, 'columns') === '{2}' && visibilityRows.every(node => inside(node, row.parent))));
}
assert(hasProjectHubSourceLayout(heroEditorSrc), 'Projects Hub packs three naturally sized canonical Field Cards in original RTL/native order through shared content tracks, with a separate full-width empty-state Card and unchanged visibility rows');
for (const [from, to] of [['span={4}', 'span={8}'], ['columns={2}', 'columns={1}'], ['name="project_type"', 'name="unrelated_type"'], ['columnWidths={["content", "content", "content"]}', ''], ['columnWidths={["content", "content", "content"]}', 'columnWidths={[360, 360, 360]}'], ['<AdminFormGrid columns={1}>', '<AdminFormGrid columns={1} density="compact">'], ['presentation="plain"', 'presentation="aligned-fields"'], ['presentation="field"', 'presentation="premium"'], ['<HeroVisibilityAlignRow', '<HeroVisibilityAlignRow cardPresentation="premium"'], ['layout="inline"', 'layout="stack"'], ['inlineControlWidth="intrinsic"', ''], ['fieldSizing="content"', ''], ['fieldSizing="content"', 'fieldSizing="full"'], ['controlSize="compact"', 'controlSize="default"'], ['defaultValue={config.projectType}', 'defaultValue="commercial"'], ['value: type,', 'value: "residential",'], ['"سكنية وتجارية"', '"غير مرتبط"'], ['../../ui"', '../../local-ui"']]) {
  const mutant = heroEditorSrc.replace(from, to); assert(mutant !== heroEditorSrc && !hasProjectHubSourceLayout(mutant), 'Projects Hub layout rejects lost field/row ownership: ' + from);
}
const projectTypeCard = /<AdminCard presentation="field" className="self-start" sizing="content">\s*(<AdminFormListboxSelect\b[\s\S]*?\/>)\s*<\/AdminCard>/u;
for (const mutant of [
  heroEditorSrc.replace(projectTypeCard, '$1'),
  heroEditorSrc.replace(projectTypeCard, '<AdminCard presentation="field" className="self-start" sizing="content">$&</AdminCard>'),
  heroEditorSrc.replace('className="self-start" sizing="content"', 'className="self-start"'),
  heroEditorSrc.replace(/(<AdminCard presentation="field" className="self-start")(?=>\s*<AdminFormField label="رسالة عدم وجود مشروعات")/u, '$1 sizing="content"'),
  heroEditorSrc.replace(/(<AdminFormListboxSelect\b[\s\S]*?\s)sizing="content"/u, '$1sizing="full"'),
]) assert(mutant !== heroEditorSrc && !hasProjectHubSourceLayout(mutant), 'Projects Hub rejects missing/duplicated or incorrectly sized project-type Cards, compact sizing on the full-width empty-state Card and lost intrinsic control sizing');
const sourceLayoutTree = ts.createSourceFile('ProjectsHubHeroModuleEditor.tsx', heroEditorSrc, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const sourceLayoutElements = [];
function visitSourceLayout(node) { if (ts.isJsxElement(node)) sourceLayoutElements.push(node); ts.forEachChild(node, visitSourceLayout); }
visitSourceLayout(sourceLayoutTree);
const sourcePackedRow = sourceLayoutElements.find(node => node.openingElement.tagName.getText(sourceLayoutTree) === 'ModuleEditorFieldGrid');
const sourceRowFields = sourcePackedRow.children.filter(ts.isJsxElement);
const sourceOuterRows = sourcePackedRow.parent.children.filter(child => ts.isJsxElement(child) || ts.isJsxSelfClosingElement(child));
const sourceEmptyCard = sourceOuterRows[1];
for (const field of sourceRowFields) {
  const card = field.children.find(ts.isJsxElement);
  const sizing = card.openingElement.attributes.properties.find(property => ts.isJsxAttribute(property) && property.name.getText(sourceLayoutTree) === 'sizing');
  const mutant = heroEditorSrc.slice(0, sizing.getStart(sourceLayoutTree)) + heroEditorSrc.slice(sizing.end);
  assert(mutant !== heroEditorSrc && !hasProjectHubSourceLayout(mutant), 'Each packed source Card must retain its own canonical content sizing');
}
for (const changes of [
  [
    { start: sourceEmptyCard.getStart(sourceLayoutTree), end: sourceEmptyCard.end, text: '' },
    { start: sourcePackedRow.closingElement.getStart(sourceLayoutTree), end: sourcePackedRow.closingElement.getStart(sourceLayoutTree), text: sourceEmptyCard.getText(sourceLayoutTree) },
  ],
  ...[[0, 1], [1, 2]].map(([first, second]) => [
    { start: sourceRowFields[first].getStart(sourceLayoutTree), end: sourceRowFields[first].end, text: sourceRowFields[second].getText(sourceLayoutTree) },
    { start: sourceRowFields[second].getStart(sourceLayoutTree), end: sourceRowFields[second].end, text: sourceRowFields[first].getText(sourceLayoutTree) },
  ]),
]) {
  const mutant = changes.sort((first, second) => second.start - first.start).reduce((source, change) => source.slice(0, change.start) + change.text + source.slice(change.end), heroEditorSrc);
  assert(mutant !== heroEditorSrc && !hasProjectHubSourceLayout(mutant), 'Shared content tracks cannot absorb the empty-state row or change the original project-type/limit/autoplay order');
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
const ordinaryHeroContent = heroContent && ts.isConditionalExpression(heroContent) && heroContent.condition.getText(heroTree) === "isProjectsHub" ? heroContent.whenFalse : undefined;
const contentGrids = heroNodes.filter(node => ts.isJsxOpeningElement(node) && node.tagName.getText(heroTree) === "AdminFormGrid" && heroContent && node.pos >= heroContent.pos && node.end <= heroContent.end);
assert(
  ordinaryHeroContent && ts.isConditionalExpression(ordinaryHeroContent) && ordinaryHeroContent.condition.getText(heroTree) === "isProjectDetail" &&
    heroContent.whenTrue.getText(heroTree).includes("<ProjectsHubHeroModuleEditor config={projectsHubConfig}") &&
    contentGrids.length === 2 && contentGrids.every(node => heroAttribute(node, "columns")?.initializer?.getText(heroTree) === "{2}") &&
    JSON.stringify(heroFieldNodes.map(node => heroAttribute(node, "name")?.initializer?.getText(heroTree))) === JSON.stringify(['"eyebrow"', '"title"', '"highlight"', '"subtitle"', '"description"']) &&
    !ordinaryHeroContent.whenTrue.getText(heroTree).includes("<HeroTextFieldRow") &&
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
  const inside = (node, parent) => node.pos >= parent.pos && node.end <= parent.end;
  const rows = nodes.filter(node => ts.isJsxOpeningElement(node) && node.tagName.getText(tree) === 'HeroVisibilityAlignRow');
  const projectRow = rows.find(node => node.pos >= branch.thenStatement.pos && node.end <= branch.thenStatement.end);
  const adminRow = rows.find(node => node.pos >= branch.end);
  if (rows.length !== 2 || !projectRow || !adminRow || rows.some(row => (attr(row, 'cardPresentation') ?? cardDefault) !== '"field"')) return false;
  const fields = nodes.filter(node => ts.isJsxOpeningElement(node) && node.tagName.getText(tree) === 'AdminFormField' && inside(node, branch.thenStatement));
  const field = fields[0];
  const fieldBinding = field && nodes.filter(node => ts.isJsxExpression(node) && inside(node, field.parent) && node.expression?.getText(tree) === 'projectActionLabelField');
  const editableLinks = nodes.filter(node => (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && node.tagName.getText(tree) === 'AdminLinkField' && inside(node, branch.thenStatement));
  return hasCanonicalHeroToolsPolicy(heroVisibilityAdapterSrc) && attr(projectRow, 'label') === '"زر فتح تفاصيل المشروع"' && attr(projectRow, 'visibilityPlacement') === undefined && attr(adminRow, 'visibilityPlacement') === undefined &&
    attr(projectRow, 'alignmentName') === '"cta_alignment"' && attr(projectRow, 'showName') === '"show_cta"' && attr(projectRow, 'boldName') === '"cta_bold"' &&
    fields.length === 1 && fieldBinding?.length === 1 && attr(field, 'label') === '{null}' &&
    attr(field, 'layout') === '"inline"' && attr(field, 'inlineControlWidth') === '"fill"' && attr(field, 'presentation') === '"panel"' && editableLinks.length === 0 &&
    attr(labelField, 'name') === '"primary_cta_label"' && attr(labelField, 'aria-label') === '"نص زر فتح تفاصيل المشروع"' && attr(labelField, 'placeholder') === '"نص زر فتح التفاصيل"' && attr(labelField, 'maxLength') === '{100}' &&
    attr(labelField, 'defaultValue') === '{primaryLabel}' && attr(labelField, 'className') === '{fieldClassName("min-w-0")}';
}
assert(hasProjectDomainCtaOwnership(ctaOwnerSrc), 'Both CTA paths inherit the shared field card/tools; project-domain retains its captionless compact inline/fill text, specialized accessible name and no editable link owner');
assert(!hasProjectDomainCtaOwnership(ctaOwnerSrc, '"premium"'), 'Both CTA paths reject restoring the old default');
for (const [from, to] of [['linkSource === "project-domain"', 'linkSource === "admin"'], ['{projectActionLabelField}', '<AdminLinkField prefix="primary_cta" />'], ['name="primary_cta_label"', 'name="lost_cta"'], ['showName="show_cta"', 'showName="lost_visibility"'], ['label="زر فتح تفاصيل المشروع"', 'label="زر فتح تفاصيل المشروع" cardPresentation="premium"'], ['label="تنسيق الأزرار"', 'label="تنسيق الأزرار" cardPresentation="premium"'], ['label="زر فتح تفاصيل المشروع"', 'label="زر فتح تفاصيل المشروع" visibilityPlacement="title"'], ['label="زر فتح تفاصيل المشروع"', 'label="زر فتح تفاصيل المشروع" visibilityPlacement="tools"'], ['label="تنسيق الأزرار"', 'label="تنسيق الأزرار" visibilityPlacement="title"'], ['label="تنسيق الأزرار"', 'label="تنسيق الأزرار" visibilityPlacement="tools"'], ['layout="inline" inlineControlWidth="fill"', 'layout="stack" inlineControlWidth="fill"'], ['inlineControlWidth="fill"', ''], ['fieldClassName("min-w-0")', 'fieldClassName("h-11 min-w-0")'], ['defaultValue={primaryLabel}', 'defaultValue="lost"'], ['maxLength={100}', 'maxLength={99}']]) {
  const mutant = ctaOwnerSrc.replace(from, to); assert(mutant !== ctaOwnerSrc && !hasProjectDomainCtaOwnership(mutant), 'Project-domain CTA rejects lost domain/native ownership: ' + from);
}

const jiti = createJiti(import.meta.url, { fsCache: false, jsx: { runtime: "automatic" } });
for (const [from, to] of [
  ['label={null} presentation="panel"', 'label="نص زر فتح التفاصيل" presentation="panel"'],
  ['aria-label="نص زر فتح تفاصيل المشروع"', 'aria-label=""'],
  ['placeholder="نص زر فتح التفاصيل"', 'placeholder="نص زر عام"'],
]) {
  const mutant = ctaOwnerSrc.replace(from, to);
  assert(mutant !== ctaOwnerSrc && !hasProjectDomainCtaOwnership(mutant), 'Project-domain CTA rejects a duplicate caption or lost semantic accessible text: ' + from);
}
const [productRegistry, heroTypes, moduleTypes, adminUtilities, blockRegistry, sidebarRegistry, hubRegistry] = await Promise.all([
  jiti.import("../src/lib/page-blocks/module-edit-registry.ts"),
  jiti.import("../src/lib/hero/hero-content-controls.ts"),
  jiti.import("../src/lib/page-blocks/types.ts"),
  jiti.import("../src/lib/page-blocks/admin-utils.ts"),
  jiti.import("../src/lib/page-blocks/block-module-registry.ts"),
  jiti.import("../src/lib/media-sidebar-modules/registry.ts"),
  jiti.import("../src/lib/media-hub-modules/registry.ts"),
]);
function loadProductClassification(source) {
  const tree = ts.createSourceFile("module-edit-registry.ts", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const owner = tree.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === "resolveModuleProductKind");
  if (!owner) return null;
  const exported = {};
  new Function("getContentModuleEditorKey", "exports", ts.transpileModule(owner.getText(tree), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText)(productRegistry.getContentModuleEditorKey, exported);
  return exported.resolveModuleProductKind;
}
const queryTree = ts.createSourceFile("admin-queries.ts", read("src/lib/page-blocks/admin-queries.ts"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
const queryOwner = queryTree.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === "getPageModuleTemplateOptionsForAdmin");
const queryNodes = [];
if (queryOwner) { const visit = node => { queryNodes.push(node); ts.forEachChild(node, visit); }; visit(queryOwner); }
const templateFrom = queryNodes.find(node => ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === "from");
const tableBinding = templateFrom && queryNodes.find(node => ts.isVariableDeclaration(node) && node.name.getText(queryTree) === templateFrom.arguments[0]?.getText(queryTree));
const selectTemplateTable = tableBinding?.initializer ? new Function("kind", "BLOCK_MODULE_REGISTRY", "MEDIA_SIDEBAR_TEMPLATE_TABLE", "MEDIA_HUB_TEMPLATE_TABLE", `return (${tableBinding.initializer.getText(queryTree)});`) : null;
const classificationCases = [
  ...heroTypes.HERO_TEMPLATE_VARIANTS.map(variant => ({ kind: "hero", slug: `stored-${variant}`, variant, expected: "hero" })),
  { kind: "content", slug: "projects-hub-hero", variant: "default", expected: "hero" },
  { kind: "content", slug: "stored-project-hub", variant: "projects-hub-hero", expected: "hero" },
  ...productRegistry.STRUCTURAL_CONTENT_TEMPLATE_SLUGS.filter(slug => slug !== "projects-hub-hero").map(slug => ({ kind: "content", slug, variant: slug, expected: "content" })),
  { kind: "content", slug: "ordinary-content", variant: "default", expected: "content" },
  ...moduleTypes.PAGE_MODULE_KINDS.filter(kind => kind !== "hero" && kind !== "content").map(kind => ({ kind, slug: "ordinary-module", variant: "default", expected: kind })),
];
function hasActualProductClassification(resolveKind) {
  return typeof resolveKind === "function" && selectTemplateTable && classificationCases.every(item =>
    resolveKind(item.kind, item.slug, item.variant) === item.expected &&
    adminUtilities.moduleEditHref(item.kind, 107) === `/admin/pages-blocks/blocks/${item.kind}/107` &&
    (!(item.kind === "hero" || item.kind === "content") || selectTemplateTable(item.kind, blockRegistry.BLOCK_MODULE_REGISTRY, sidebarRegistry.MEDIA_SIDEBAR_TEMPLATE_TABLE, hubRegistry.MEDIA_HUB_TEMPLATE_TABLE) === (item.kind === "hero" ? "hero_templates" : "content_block_templates")));
}
assert(hasActualProductClassification(productRegistry.resolveModuleProductKind) && hasActualProductClassification(loadProductClassification(moduleRegistrySrc)), "The actual resolver classifies all physical Hero variants and Content-backed Hub without promoting ordinary modules or changing physical routes/tables");
for (const [from, to] of [['return "hero";', 'return "content";'], ['getContentModuleEditorKey(slug ?? "", variant ?? "") === "projects-hub-hero"', 'getContentModuleEditorKey(slug ?? "", variant ?? "") !== "projects-hub-hero"'], ['return moduleKind;', 'return "hero";']]) {
  const mutant = moduleRegistrySrc.replace(from, to);
  assert(mutant !== moduleRegistrySrc && !hasActualProductClassification(loadProductClassification(mutant)), "Classification rejects lost Hub ownership or ordinary modules incorrectly promoted to Hero: " + from);
}
function hasClassifiedContentIdentity(source) {
  const tree = ts.createSourceFile("ContentModuleEditClient.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX), nodes = [];
  const visit = node => { nodes.push(node); ts.forEachChild(node, visit); }; visit(tree);
  const canonical = (name, suffix) => tree.statements.some(node => ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier) && node.moduleSpecifier.text.endsWith(suffix) && node.importClause?.namedBindings && ts.isNamedImports(node.importClause.namedBindings) && node.importClause.namedBindings.elements.some(binding => binding.name.text === name && !binding.propertyName));
  const identities = nodes.filter(node => (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && node.tagName.getText(tree) === "ModuleEditorIdentitySection");
  if (!canonical("ModuleEditorIdentitySection", "/ModuleEditorPresentation") || !canonical("resolveModuleProductKind", "/module-edit-registry") || identities.length !== 1) return false;
  const identity = identities[0], attribute = (node, name) => node.attributes.properties.find(prop => ts.isJsxAttribute(prop) && prop.name.getText(tree) === name)?.initializer;
  const attr = (node, name) => attribute(node, name)?.getText(tree);
  const classification = nodes.find(node => ts.isVariableDeclaration(node) && node.name.getText(tree) === "moduleProductKind")?.initializer;
  if (!classification || !ts.isCallExpression(classification) || classification.expression.getText(tree) !== "resolveModuleProductKind" || classification.arguments.map(node => node.getText(tree)).join(",") !== '"content",block.slug,block.variant') return false;
  if (!ts.isJsxElement(identity.parent) || identity.parent.openingElement.tagName.getText(tree) !== "div" || attr(identity.parent.openingElement, "className") !== "{ADMIN_FORM_STACK_CLASS_NAME}") return false;
  if (["fieldContainers", "columnWidths", "columnRatio", "style", "className"].some(name => identity.attributes.properties.some(prop => ts.isJsxAttribute(prop) && prop.name.getText(tree) === name))) return false;
  const profile = attribute(identity, "fieldRows");
  if (!profile || !ts.isJsxExpression(profile) || !profile.expression || profile.expression.getText(tree) !== 'moduleProductKind === "hero" ? "inline" : undefined') return false;
  const selectProfile = new Function("moduleProductKind", `return (${profile.expression.getText(tree)});`);
  return attr(identity, "name") === "{block.name}" && attr(identity, "status") === "{block.status}" && attr(identity, "inputClassName") === "{fieldClassName()}" &&
    classificationCases.filter(item => item.kind === "content").every(item => selectProfile(productRegistry.resolveModuleProductKind(item.kind, item.slug, item.variant)) === (item.expected === "hero" ? "inline" : undefined));
}
assert(hasClassifiedContentIdentity(contentEditorSrc), "Content-backed Hero selects the canonical inline identity through product classification while all ordinary Content retains its existing default and native bindings");
for (const replacement of ['fieldRows="inline"', 'fieldRows={moduleProductKind === "content" ? "inline" : undefined}', 'fieldRows={isProjectsHubHero ? "inline" : undefined}', 'fieldRows={moduleProductKind === "hero" ? "inline" : "inline"}', '', 'fieldRows={undefined}']) {
  const mutant = contentEditorSrc.replace('fieldRows={moduleProductKind === "hero" ? "inline" : undefined}', replacement);
  assert(mutant !== contentEditorSrc && !hasClassifiedContentIdentity(mutant), "Classified identity rejects a missing or detached condition and blanket Content inline adoption: " + replacement);
}
for (const override of ['fieldContainers', 'columnWidths={[360,160]}', 'className="local-identity"', 'style={{width:360}}']) {
  const mutant = contentEditorSrc.replace("<ModuleEditorIdentitySection", `<ModuleEditorIdentitySection ${override}`);
  assert(mutant !== contentEditorSrc && !hasClassifiedContentIdentity(mutant), "Classified identity rejects local field frames or sizing overrides: " + override);
}
for (const wrapper of ["AdminCard", 'div className="local-identity-wrapper"']) {
  const tag = wrapper.split(" ")[0], mutant = contentEditorSrc.replace(/<ModuleEditorIdentitySection\b[\s\S]*?\/>/u, `<${wrapper}>$&</${tag}>`);
  assert(mutant !== contentEditorSrc && !hasClassifiedContentIdentity(mutant), "Classified identity rejects an additional local wrapper: " + wrapper);
}
console.log(`EVIDENCE ${JSON.stringify({ scope: "hero-classification-and-content-identity", physicalHeroVariants: heroTypes.HERO_TEMPLATE_VARIANTS, classificationCases: classificationCases.length, nonHeroContent: classificationCases.filter(item => item.kind === "content" && item.expected === "content").length, classificationMutants: 3, identityMutants: 12, persistence: "original physical kind/table/route", databaseQueries: 0 })}`);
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
    heroTypes.HERO_TEMPLATE_VARIANTS.includes("projects-hub") &&
    heroTypes.isDomainBackedHeroTemplateVariant("projects-hub") &&
    isSingletonHeroTemplateVariant("project-detail") &&
    !isSingletonHeroTemplateVariant("projects-hub") &&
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


// Final Hero evidence closure: execute the existing lifecycle owners with an
// explicit in-memory transport. No Supabase SDK, env file or network is loaded.
// This establishes action/adapter contracts, not PostgreSQL/RLS enforcement.
const lifecycleStrict = (await import("node:assert/strict")).default;
const lifecycleCrypto = await import("node:crypto");
const lifecycleFiles = ["src/app/admin/pages-blocks/blocks/hero/actions.ts", "src/app/admin/pages-blocks/blocks/content/actions.ts", "src/lib/admin/auth/require-admin-session.ts", "src/lib/admin/auth/admin-users.ts", "src/lib/page-blocks/sync-module-page-assignments.ts", "src/lib/page-blocks/module-assignments-query.ts", "src/app/admin/pages-blocks/pages/page-actions/helpers.ts", "src/components/admin/page-blocks/ModulePageAssignmentsField.tsx", "src/components/admin/ui/AdminCheckbox.tsx", "src/components/admin/page-blocks/ModuleEditorPresentation.tsx"];
const lifecycleHashes = () => lifecycleFiles.map(file => lifecycleCrypto.createHash("sha256").update(read(file)).digest("hex"));
const lifecycleBeforeHashes = lifecycleHashes();
const lifecycleProof = { checks: 0, updates: [], creates: [], permissionNegative: [], propagation: [], regressionsRejected: [], databaseQueries: 0, hostedWrites: 0 };
const lifecycleCheck = (condition, message) => { lifecycleProof.checks += 1; assert(condition, `Hero lifecycle: ${message}`); };
function lifecycleCompile(source, names, bindings) {
  const tree = ts.createSourceFile("actual-lifecycle-owner.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const declarations = names.map(name => {
    const node = tree.statements.find(item => (ts.isFunctionDeclaration(item) || ts.isClassDeclaration(item)) && item.name?.text === name);
    if (!node) throw new Error(`Missing actual lifecycle owner ${name}`);
    return node.getText(tree).replace(/^export\s+(?:default\s+)?/u, "");
  }).join("\n");
  const executable = ts.transpileModule(declarations, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React } }).outputText;
  return new Function(...Object.keys(bindings), `${executable}\nreturn {${names.join(",")}};`)(...Object.values(bindings));
}
const [lifecycleConfig, lifecycleHubConfig, lifecycleLinks, lifecycleLinkSerialization, lifecycleLinkValidation, lifecycleRichText, lifecycleSession, lifecyclePositions, lifecycleSlots, lifecycleActionResults] = await Promise.all([
  jiti.import("../src/lib/page-blocks/configs.ts"), jiti.import("../src/lib/page-blocks/projects-hub-config.ts"),
  jiti.import("../src/lib/admin/links/form-fields.ts"), jiti.import("../src/lib/admin/links/serialize.ts"),
  jiti.import("../src/lib/admin/links/validate.ts"), jiti.import("../src/lib/rich-text/html-utils.ts"),
  jiti.import("../src/lib/admin/auth/session.ts"), jiti.import("../src/lib/page-composition/page-assignment-contract.ts"), jiti.import("../src/lib/page-blocks/layout-slots.ts"), jiti.import("../src/lib/admin/admin-action-result.ts"),
]);
const lifecycleAssignmentSource = read("src/lib/page-blocks/module-assignments-query.ts");
const lifecycleRequireSource = read("src/lib/admin/auth/require-admin-session.ts");
function createHeroLifecycleFixture({ assignmentSource = lifecycleAssignmentSource, requireSource = lifecycleRequireSource, singletonPolicy = heroTypes.isSingletonHeroTemplateVariant } = {}) {
  const clone = value => structuredClone(value);
  const actor = { id: 9001, username: "isolated-hero-admin", is_active: true, session_version: 3 };
  const secret = "isolated-hero-proof-secret-not-a-real-credential";
  const state = { actor: clone(actor), token: lifecycleSession.createAdminSessionToken({ id: actor.id, username: actor.username, sessionVersion: actor.session_version }, secret), tables: new Map(), calls: [], rpcError: null, rpcResultOverride: undefined, insertError: null, insertEmpty: false, nextId: 501, audits: [], mediaScopes: [], invalidations: 0 };
  state.tables.set("admin_users", [state.actor]);
  state.tables.set("pages", [{ id: 36, title: "Synthetic Projects", slug: "isolated-projects", path: "/isolated-projects", page_composition_layouts: { page_composition_regions: [{ key: "hero", admin_label: "Synthetic Hero" }, { key: "main", admin_label: "Synthetic Main" }] } }, { id: 37, title: "Synthetic Alternate", slug: "isolated-alt", path: "/isolated-alt" }]);
  state.tables.set("hero_templates", []); state.tables.set("hero_assignments", []);
  state.tables.set("content_block_templates", [{ id: 107, name: "Synthetic Hub", slug: "projects-hub-hero", variant: "projects-hub-hero", config: { retainedLegacyNote: "preserve", selectionMode: "domain_projects", projectType: "residential", variant: "projects-hub", limit: 6, autoplayMs: 6000 } }]);
  state.tables.set("page_content_block_assignments", []);
  const query = table => {
    state.calls.push({ type: "table", table });
    const filters = []; let limit = null, inserting = null, updating = null, deleting = false, orderKey = null, selected = "*";
    const result = single => {
      if (inserting && state.insertError) return { data: null, error: { message: state.insertError } };
      if (inserting && state.insertEmpty) return { data: null, error: null };
      if (inserting) { const row = { ...clone(inserting), id: state.nextId++ }; state.tables.get(table).push(row); state.calls.push({ type: "insert", table, id: row.id }); return { data: clone(single ? row : [row]), error: null }; }
      let rows = (state.tables.get(table) ?? []).filter(row => filters.every(test => test(row)));
      if (deleting) { const ids = new Set(rows.map(row => row.id)); state.tables.set(table, (state.tables.get(table) ?? []).filter(row => !ids.has(row.id))); if (table === "hero_templates") state.tables.set("hero_assignments", state.tables.get("hero_assignments").filter(row => !ids.has(row.hero_id))); state.calls.push({ type: "delete", table, ids: [...ids] }); }
      if (updating) { for (const row of rows) Object.assign(row, clone(updating)); state.calls.push({ type: "update", table, ids: rows.map(row => row.id) }); }
      if (orderKey) rows = [...rows].sort((a, b) => (a[orderKey] ?? 0) - (b[orderKey] ?? 0));
      if (limit !== null) rows = rows.slice(0, limit);
      if (table === "hero_assignments" && selected.includes("hero_templates(")) rows = rows.map(row => ({ ...row, hero_templates: state.tables.get("hero_templates").find(template => template.id === row.hero_id) ?? null }));
      return { data: clone(single ? rows[0] ?? null : rows), error: null };
    };
    const chain = { select(value = "*") { selected = value; return chain; }, gt(key, value) { filters.push(row => row[key] > value); return chain; }, eq(key, value) { filters.push(row => row[key] === value); return chain; }, neq(key, value) { filters.push(row => row[key] !== value); return chain; }, in(key, values) { filters.push(row => values.includes(row[key])); return chain; }, order(key) { orderKey = key; return chain; }, limit(value) { limit = value; return chain; }, insert(value) { inserting = value; return chain; }, update(value) { updating = value; return chain; }, delete() { deleting = true; return chain; }, maybeSingle() { return Promise.resolve(result(true)); }, single() { return Promise.resolve(result(true)); }, then(resolve, reject) { return Promise.resolve(result(false)).then(resolve, reject); } };
    return chain;
  };
  const client = { from: query, async rpc(name, args) {
    state.calls.push({ type: "rpc", name, args: clone(args) });
    lifecycleStrict.equal(name, "mutate_page_composition");
    if (state.rpcError) return { data: null, error: { message: state.rpcError } };
    if (state.rpcResultOverride !== undefined) return { data: state.rpcResultOverride, error: null };
    const payload = args.p_payload;
    if (args.p_operation === "replace_hero_template") {
      state.tables.set("hero_templates", state.tables.get("hero_templates").map(row => row.id === payload.hero_id ? { ...row, ...clone(payload.template) } : row));
      state.tables.set("hero_assignments", [...state.tables.get("hero_assignments").filter(row => row.hero_id !== payload.hero_id), ...payload.page_ids.map((id, index) => ({ id: 700 + index, hero_id: payload.hero_id, target_type: "page", target_id: id, path: `/isolated-${id}`, is_active: true, priority: index }))]);
    } else if (args.p_operation === "save_template") {
      lifecycleStrict.equal(payload.kind, "content");
      state.tables.set("content_block_templates", state.tables.get("content_block_templates").map(row => row.id === payload.template_id ? { ...row, ...clone(payload.template) } : row));
      state.tables.set("page_content_block_assignments", payload.page_ids.map((id, index) => ({ id: 800 + index, page_id: id, template_id: payload.template_id, slot: payload.default_slot, sort_order: index, is_visible: true })));
    } else if (args.p_operation === "delete_hero_templates") { const ids = new Set(payload.hero_ids); state.tables.set("hero_templates", state.tables.get("hero_templates").filter(row => !ids.has(row.id))); state.tables.set("hero_assignments", state.tables.get("hero_assignments").filter(row => !ids.has(row.hero_id))); } else throw new Error("Unexpected isolated operation " + args.p_operation);
    return { data: { updated_at: "synthetic-revision", affected_page_ids: [...(payload.page_ids ?? [])] }, error: null };
  } };
  const users = lifecycleCompile(read("src/lib/admin/auth/admin-users.ts"), ["mapAdminSessionUser", "getAdminUserForSession", "resolveAdminSessionUser", "getCurrentAdminUserFromCookies"], {
    getSupabaseAdmin: () => client, ADMIN_USER_SESSION_COLUMNS: "id,username,is_active,session_version", toAdminAuthDependencyError: (_, error) => error,
    getAdminAuthConfig: () => ({ secret, configured: true }), ADMIN_SESSION_COOKIE: lifecycleSession.ADMIN_SESSION_COOKIE, verifyAdminSessionToken: lifecycleSession.verifyAdminSessionToken,
    cookies: async () => ({ get: () => ({ value: state.token }) }),
  });
  const auth = lifecycleCompile(requireSource, ["requireAdminSession"], { getCurrentAdminUserFromCookies: users.getCurrentAdminUserFromCookies, isolatedActor: actor });
  const common = { ...adminUtilities, ...heroTypes, ...lifecycleConfig, ...lifecycleHubConfig, ...lifecycleLinks, ...lifecycleLinkSerialization, ...lifecycleLinkValidation, ...lifecycleRichText, ...lifecycleActionResults,
    isSingletonHeroTemplateVariant: singletonPolicy,
    requireAdminSession: auth.requireAdminSession, getSupabaseAdmin: () => client,
    coordinateMediaReferenceEntityMutation: async input => { state.mediaScopes.push({ domainKey: input.domainKey, intendedRow: clone(input.intendedRow) }); return { value: await input.mutate(), mediaSynchronization: { status: "synced" } }; },
    synchronizeMediaReferenceWriteScopesAfterDomainMutation: async (_values, _actor, scopes) => { state.mediaScopes.push(...clone(scopes)); return { status: "synced" }; },
    recordCmsAdminAudit: async value => { state.audits.push(clone(value)); }, buildCmsAuditAction: (kind, action) => `${kind}:${action}`,
    runBoundedPublicCacheRevalidation: async fn => { await fn(); return { ok: true }; }, revalidatePath: () => {}, revalidateHeroAdmin: async () => { state.invalidations++; }, revalidateCommittedPageBlockAction: async (result, invalidate) => { await invalidate(); return result; }, revalidateBlockModulePaths: async () => {},
    redirect: href => { const error = new Error("Isolated redirect"); error.href = href; throw error; }, crypto: lifecycleCrypto,
    isStructuralContentTemplateSlug: productRegistry.isStructuralContentTemplateSlug,
    isRetiredContentBlockTemplateSlug: slug => slug === "historically-retired-synthetic-only",
    isSearchPlatformTemplate: () => false,
  };
  const assignment = lifecycleCompile(assignmentSource, ["storedRegionAdminLabel", "toPageSummary", "getHeroAssignmentConflicts", "loadModuleAssignmentContext", "getModuleAssignmentContext", "getHeroModuleAssignmentContext"], { getSupabaseAdmin: () => client, BLOCK_MODULE_REGISTRY: blockRegistry.BLOCK_MODULE_REGISTRY, normalizeLayoutSlot: lifecycleSlots.normalizeLayoutSlot, normalizeBoolean: adminUtilities.normalizeBoolean, getDefaultAssignmentPosition: lifecyclePositions.getDefaultAssignmentPosition });
  const atomicContent = lifecycleCompile(read("src/lib/page-blocks/sync-module-page-assignments.ts"), ["parsePageIdsFromForm", "saveModuleTemplateWithPageAssignments"], { getSupabaseAdmin: () => client, getDefaultAssignmentPosition: lifecyclePositions.getDefaultAssignmentPosition });
  const atomicHero = lifecycleCompile(read("src/app/admin/pages-blocks/pages/page-actions/helpers.ts"), ["mutatePageComposition"], { getSupabaseAdmin: () => client });
  const hero = lifecycleCompile(genericHeroActionsSrc, ["cleanText", "splitImages", "slugify", "parseNumber", "buildHeroConfig", "findDomainBackedVariantTemplate", "mediaSynchronizationNotice", "createHeroTemplateFailure", "createHeroTemplateSuccess", "createHeroTemplate", "updateHeroTemplateDetails", "duplicateHeroTemplate", "deleteHeroTemplate", "bulkHeroTemplates"], { ...common, ...assignment, ...atomicHero });
  const content = lifecycleCompile(contentActionsSrc, ["readTemplateInternalDescription", "buildProjectsHubHeroTypedConfig", "resolveStructuredVariant", "buildContentConfig", "ensureUniqueSlug", "updateContentBlock"], { ...common, ...atomicContent });
  return { state, client, hero, content, assignment, auth };
}
const lifecycleForm = (variant, id = 107) => {
  const form = new FormData();
  for (const [key, value] of Object.entries({ id, name: "Synthetic Hero saved", slug: variant === "projects-hub" ? "must-not-replace-structural-slug" : `isolated-${variant}`, variant: variant === "projects-hub" ? "projects-hub-hero" : variant, config_schema: "projects-hub-hero", hero_variant: "projects-hub", selection_mode: "domain_projects", project_type: "residential", limit: "11", autoplay_ms: "6000", title: "Synthetic persisted title", primary_cta_label: "Synthetic details", primary_cta_link_kind: "static_route", primary_cta_link_href: "/projects", primary_cta_link_target: "_blank", images: "/images/synthetic-desktop.jpg", mobile_images: "/images/synthetic-mobile.jpg", show_title: "true", hero_element_order: JSON.stringify(heroTypes.HERO_ELEMENT_KEYS), __module_editor_tab: "content" })) form.set(key, String(value));
  form.append("page_ids", "36"); form.append("page_ids", "37");
  return form;
};
const lifecycleUpdate = async (fixture, variant, form) => {
  try { await (variant === "projects-hub" ? fixture.content.updateContentBlock(form) : fixture.hero.updateHeroTemplateDetails(form)); throw new Error("Missing original redirect"); }
  catch (error) { if (!error.href) throw error; return error.href; }
};
async function lifecycleReadEditor(fixture, variant, id, physicalTemplate = false) {
  const React = await import("react");
  const notFound = () => { throw new Error("Isolated original notFound"); };
  if (variant !== "projects-hub" || physicalTemplate) {
    const owner = lifecycleCompile(genericHeroRouteSrc, ["imagesToTextarea", "mobileImagesToTextarea", "HeroDetailsPage"], { React, notFound, getStatus: adminUtilities.getStatus, getSupabaseAdmin: () => fixture.client, getHeroModuleAssignmentContext: fixture.assignment.getHeroModuleAssignmentContext, HeroEditClient: () => null, HERO_TEMPLATE_VARIANT_OPTIONS_AR: heroTypes.HERO_TEMPLATE_VARIANT_OPTIONS_AR });
    return (await owner.HeroDetailsPage({ params: Promise.resolve({ id: String(id) }), searchParams: { saved: "1" } })).props;
  }
  fixture.state.tables.get("hero_templates").push({ id: 31, variant: "project-detail", config: {} });
  const owner = lifecycleCompile(contentEditRouteSrc, ["ContentBlockEditPage"], { React, notFound, getSupabaseAdmin: () => fixture.client, getModuleAssignmentContext: fixture.assignment.getModuleAssignmentContext, ContentModuleEditClient: () => null, updateContentBlock: fixture.content.updateContentBlock, isRetiredContentBlockTemplateSlug: () => false, getContentModuleEditorKey: productRegistry.getContentModuleEditorKey, resolveContentModuleEditorConfig: productRegistry.resolveContentModuleEditorConfig, withModuleEditorReturnPageId: adminUtilities.withModuleEditorReturnPageId, loadTopicFilterOptionsForAdmin: () => { throw new Error("Unexpected unrelated topic read"); } });
  return (await owner.ContentBlockEditPage({ params: { id: String(id) }, searchParams: { saved: "1", returnPageId: "36" } })).props;
}
const lifecycleSeed = (fixture, variant) => { if (variant !== "projects-hub") fixture.state.tables.get("hero_templates").push({ id: 107, name: "Synthetic original", slug: `original-${variant}`, variant, config: {} }); };
for (const variant of heroTypes.HERO_VARIANTS) {
  const fixture = createHeroLifecycleFixture(); lifecycleSeed(fixture, variant);
  const form = lifecycleForm(variant), nativeBefore = [...form];
  const href = await lifecycleUpdate(fixture, variant, form);
  const table = variant === "projects-hub" ? "content_block_templates" : "hero_templates";
  const saved = (await fixture.client.from(table).select("*").eq("id", 107).single()).data;
  const context = variant === "projects-hub" ? await fixture.assignment.getModuleAssignmentContext("content", 107) : await fixture.assignment.getHeroModuleAssignmentContext(107);
  const rpc = fixture.state.calls.find(call => call.type === "rpc");
  lifecycleCheck(href.includes(`/blocks/${variant === "projects-hub" ? "content" : "hero"}/107?saved=1`), `${variant} retains its physical redirect/readback route`);
  lifecycleCheck(saved.name === form.get("name") && context.assignments.length === 2 && context.assignments.map(row => row.page_id).join() === "36,37", `${variant} actual action and read adapter round-trip name and assignments in isolated transport`);
  lifecycleCheck(rpc.args.p_actor_admin_user_id === 9001 && rpc.args.p_actor_username === "isolated-hero-admin" && JSON.stringify([...form]) === JSON.stringify(nativeBefore), `${variant} actor and ordered native request preserved`);
  lifecycleCheck(rpc.args.p_operation === (variant === "projects-hub" ? "save_template" : "replace_hero_template"), `${variant} retains its existing atomic operation adapter`);
  if (variant === "projects-hub") lifecycleCheck(saved.slug === "projects-hub-hero" && saved.variant === "projects-hub-hero" && saved.config.selectionMode === "domain_projects" && saved.config.limit === 11 && saved.config.retainedLegacyNote === "preserve", "Projects Hub keeps structural storage, project source selection and unknown retained config");
  else if (variant === "project-detail") lifecycleCheck(saved.source_type === "domain-backed" && !Object.hasOwn(saved.config, "images") && !Object.hasOwn(saved.config, "title"), "Project Detail excludes authored project content while saving presentation");
  else lifecycleCheck(saved.config.title === "Synthetic persisted title" && saved.config.images[0] === "/images/synthetic-desktop.jpg" && saved.config.primaryCtaLink.target === "_blank", `${variant} real config builder preserves text/media/link contracts`);
  const editorRead = await lifecycleReadEditor(fixture, variant, 107);
  lifecycleCheck((editorRead.hero ?? editorRead.block).name === saved.name && editorRead.saved === true && editorRead.assignmentContext.assignments.length === 2 && (variant !== "projects-hub" || editorRead.config.selectionMode === "domain_projects" && editorRead.projectDetailHeroEditorLinks.root.includes("/hero/31")), `${variant} actual edit route reads saved model/config/assignment context through unchanged physical adapters`);
  lifecycleProof.updates.push({ variant, operation: rpc.args.p_operation, table, assignmentIds: context.assignments.map(row => row.page_id), nativePreserved: true, actualEditReadOwner: variant === "projects-hub" ? "ContentBlockEditPage" : "HeroDetailsPage" });
  const snapshot = JSON.stringify([...fixture.state.tables]); fixture.state.rpcError = "isolated_atomic_rejected";
  let rejected = false; try { await lifecycleUpdate(fixture, variant, form); } catch (error) { rejected = error.message === "isolated_atomic_rejected"; }
  lifecycleCheck(rejected && JSON.stringify([...fixture.state.tables]) === snapshot, `${variant} actual atomic adapter propagates failure without isolated transport changes`);
  fixture.state.rpcError = null; fixture.state.rpcResultOverride = null;
  let emptyResultRejected = false; try { await lifecycleUpdate(fixture, variant, form); } catch (error) { emptyResultRejected = /invalid result|لم تصل نتيجة حفظ/u.test(error.message); }
  lifecycleCheck(emptyResultRejected && JSON.stringify([...fixture.state.tables]) === snapshot, `${variant} actual atomic adapter refuses false success on empty RPC result`);
  fixture.state.rpcResultOverride = undefined;
  const invalid = lifecycleForm(variant); invalid.set(variant === "projects-hub" ? "project_type" : "name", variant === "projects-hub" ? "invalid-product-type" : "");
  const beforeInvalidRpc = fixture.state.calls.filter(call => call.type === "rpc").length;
  let invalidRejected = false; try { await lifecycleUpdate(fixture, variant, invalid); } catch { invalidRejected = true; }
  lifecycleCheck(invalidRejected && fixture.state.calls.filter(call => call.type === "rpc").length === beforeInvalidRpc, `${variant} native/domain validation rejects before persistence transport`);
  for (const denied of ["missing-cookie", "invalid-signature", "inactive-user", "stale-session-version"]) {
    const blocked = createHeroLifecycleFixture(); lifecycleSeed(blocked, variant);
    if (denied === "missing-cookie") blocked.state.token = "";
    if (denied === "invalid-signature") blocked.state.token += "x";
    if (denied === "inactive-user") blocked.state.actor.is_active = false;
    if (denied === "stale-session-version") blocked.state.actor.session_version += 1;
    let unauthorized = false; try { await lifecycleUpdate(blocked, variant, lifecycleForm(variant)); } catch (error) { unauthorized = error.message === "Unauthorized"; }
    const coreCalls = blocked.state.calls.filter(call => call.type !== "table" || call.table !== "admin_users");
    lifecycleCheck(unauthorized && coreCalls.length === 0, `${variant}/${denied} actual auth owner rejects before any domain query or mutation`);
    lifecycleProof.permissionNegative.push({ variant, denied, domainCalls: coreCalls.length });
  }
}
const lifecycleTemplateForm = (variant, id = 107) => { const form = lifecycleForm(variant, id); form.set("variant", variant); form.set("slug", `isolated-${variant}`); return form; };
for (const variant of heroTypes.HERO_TEMPLATE_VARIANTS) {
  const fixture = createHeroLifecycleFixture(), form = lifecycleTemplateForm(variant);
  const result = await fixture.hero.createHeroTemplate({ revision: 2 }, form);
  lifecycleCheck(result.status === "success" && result.entityId === 501 && result.editHref === "/admin/pages-blocks/blocks/hero/501", `${variant} actual Create action uses existing result and physical edit route`);
  const stored = fixture.state.tables.get("hero_templates")[0];
  lifecycleCheck(stored.variant === variant && stored.source_type === (heroTypes.isDomainBackedHeroTemplateVariant(variant) ? "domain-backed" : "manual"), `${variant} actual Create preserves its domain/manual contract`);
  form.set("name", ""); const invalid = await fixture.hero.createHeroTemplate({ revision: 2 }, form);
  lifecycleCheck(invalid.status === "error" && invalid.focusTarget === "name" && fixture.state.tables.get("hero_templates").length === 1, `${variant} Create validation does not insert a second row`);
  fixture.state.token = ""; let denied = false; try { await fixture.hero.createHeroTemplate({ revision: 2 }, lifecycleTemplateForm(variant)); } catch (error) { denied = error.message === "Unauthorized"; }
  lifecycleCheck(denied && fixture.state.tables.get("hero_templates").length === 1, `${variant} Create denies missing authorization before insert`);
  fixture.state.token = lifecycleSession.createAdminSessionToken({ id: 9001, username: "isolated-hero-admin", sessionVersion: 3 }, "isolated-hero-proof-secret-not-a-real-credential");
  const createdEditor = await lifecycleReadEditor(fixture, variant, result.entityId, true);
  lifecycleCheck(createdEditor.hero.id === result.entityId && createdEditor.hero.variant === variant && createdEditor.saved, `${variant} actual Create result is read through the existing edit route`);
  const duplicate = await fixture.hero.createHeroTemplate({ revision: 2 }, lifecycleTemplateForm(variant));
  lifecycleCheck(duplicate.status === "error" && duplicate.focusTarget === "slug" && fixture.state.tables.get("hero_templates").length === 1, `${variant} Create duplicate slug uses original validation without insert`);
  for (const failure of ["insert-error", "empty-insert-result"]) {
    const failed = createHeroLifecycleFixture(); failed.state.insertError = failure === "insert-error" ? "synthetic_insert_rejected" : null; failed.state.insertEmpty = failure === "empty-insert-result";
    const failedResult = await failed.hero.createHeroTemplate({ revision: 2 }, lifecycleTemplateForm(variant));
    lifecycleCheck(failedResult.status === "error" && !failedResult.entityId && failed.state.tables.get("hero_templates").length === 0, `${variant} actual Create refuses false success for ${failure}`);
  }
  if (variant === "project-detail") {
    const otherSlug = lifecycleForm(variant); otherSlug.set("slug", "another-synthetic-detail");
    const domainDuplicate = await fixture.hero.createHeroTemplate({ revision: 2 }, otherSlug);
    lifecycleCheck(domainDuplicate.status === "error" && domainDuplicate.focusTarget === "variant" && fixture.state.tables.get("hero_templates").length === 1, "Project Detail Create preserves domain-backed singleton ownership");
  }
  lifecycleProof.creates.push({ variant, table: "hero_templates", isolatedId: 501, binding: "createHeroTemplate", actualEditReadOwner: "HeroDetailsPage", permissionDeniedWithoutWrite: true, failurePaths: ["validation", "duplicate slug", "insert error", "empty insert result"] });
}
// The approved fourth physical Template is a separate consumer from legacy Content107.
// Reuse the existing action/transport fixture; no new persistence implementation is loaded.
const templateReuseProof = { checks: 0, createdTemplateIds: [], reusedPageIds: [], conflictsRejected: 0, publicCases: [], cacheInvalidations: [], negatives: [] };
const templateCheck = (condition, label) => { templateReuseProof.checks++; lifecycleCheck(condition, `Projects Hub Template: ${label}`); };
const updatePhysicalTemplate = async (fixture, form) => {
  try { await fixture.hero.updateHeroTemplateDetails(form); throw new Error("Missing actual Hero redirect"); }
  catch (error) { if (!error.href) throw error; return error.href; }
};
const hubTemplateFixture = createHeroLifecycleFixture();
const legacyContentSnapshot = JSON.stringify(hubTemplateFixture.state.tables.get("content_block_templates"));
const firstHubForm = lifecycleTemplateForm("projects-hub"); firstHubForm.set("slug", "isolated-hub-one"); firstHubForm.set("project_type", "both"); firstHubForm.set("limit", "2"); firstHubForm.set("autoplay_ms", "7200"); firstHubForm.set("empty_state", "لا توجد مشروعات مطابقة");
const firstHub = await hubTemplateFixture.hero.createHeroTemplate({ revision: 3 }, firstHubForm);
const secondHubForm = lifecycleTemplateForm("projects-hub"); secondHubForm.set("slug", "isolated-hub-two"); secondHubForm.set("project_type", "commercial");
const secondHub = await hubTemplateFixture.hero.createHeroTemplate({ revision: 3 }, secondHubForm);
templateCheck(firstHub.status === "success" && secondHub.status === "success" && firstHub.entityId !== secondHub.entityId && hubTemplateFixture.state.tables.get("hero_templates").length === 2, "multiple independent domain-backed Templates can be created through the actual action");
templateReuseProof.createdTemplateIds = [firstHub.entityId, secondHub.entityId];
for (const [name, value] of [["selection_mode", "manual"], ["project_type", "invalid"], ["hero_variant", "internal-page"], ["limit", "0"], ["limit", "13"], ["limit", "1.5"], ["autoplay_ms", "999"], ["autoplay_ms", "60001"]]) {
  const form = lifecycleTemplateForm("projects-hub"); form.set("slug", "isolated-invalid"); form.set(name, value);
  const before = hubTemplateFixture.state.calls.filter(call => call.type === "insert").length;
  const result = await hubTemplateFixture.hero.createHeroTemplate({ revision: 4 }, form);
  templateCheck(result.status === "error" && hubTemplateFixture.state.calls.filter(call => call.type === "insert").length === before, `${name}=${value} preserves domain validation and refuses persistence`);
}
const oldSingletonFixture = createHeroLifecycleFixture({ singletonPolicy: heroTypes.isDomainBackedHeroTemplateVariant });
const oldSingletonOne = lifecycleTemplateForm("projects-hub"), oldSingletonTwo = lifecycleTemplateForm("projects-hub"); oldSingletonTwo.set("slug", "isolated-second-domain-template");
await oldSingletonFixture.hero.createHeroTemplate({ revision: 4 }, oldSingletonOne);
const oldSingletonResult = await oldSingletonFixture.hero.createHeroTemplate({ revision: 4 }, oldSingletonTwo);
templateCheck(oldSingletonResult.status === "error" && oldSingletonResult.focusTarget === "variant" && oldSingletonFixture.state.tables.get("hero_templates").length === 1, "multi-Template invariant detects restoring the old domain-backed-as-Singleton policy");
templateReuseProof.negatives.push("old domain-backed Singleton policy rejected");
const firstRead = await lifecycleReadEditor(hubTemplateFixture, "projects-hub", firstHub.entityId, true);
templateCheck(firstRead.config.projectType === "both" && firstRead.config.limit === 2 && firstRead.config.autoplayMs === 7200 && firstRead.config.emptyState === "لا توجد مشروعات مطابقة" && hubTemplateFixture.state.tables.get("hero_templates")[0].source_type === "domain-backed", "actual edit route reads every Projects setting without authored content");
firstHubForm.set("id", String(firstHub.entityId)); firstHubForm.set("status", "published");
await updatePhysicalTemplate(hubTemplateFixture, firstHubForm);
const assigned = await hubTemplateFixture.assignment.getHeroModuleAssignmentContext(firstHub.entityId);
templateCheck(assigned.assignments.map(row => row.page_id).join() === "36,37", "one physical Template is assigned to two different Pages by the existing owner");
templateReuseProof.reusedPageIds = assigned.assignments.map(row => row.page_id);
secondHubForm.set("id", String(secondHub.entityId)); secondHubForm.set("status", "published");
const beforeConflictCalls = hubTemplateFixture.state.calls.filter(call => call.type === "rpc").length;
let conflictRejected = false; try { await updatePhysicalTemplate(hubTemplateFixture, secondHubForm); } catch (error) { conflictRejected = error.message.includes("هيرو آخر"); }
templateCheck(conflictRejected && hubTemplateFixture.state.calls.filter(call => call.type === "rpc").length === beforeConflictCalls, "actual Update rejects a second Hero on the same Page before atomic persistence");
templateReuseProof.conflictsRejected++;
const duplicateForm = new FormData(); duplicateForm.set("id", String(firstHub.entityId));
const duplicateHub = await hubTemplateFixture.hero.duplicateHeroTemplate(duplicateForm);
const copiedHub = hubTemplateFixture.state.tables.get("hero_templates").find(row => row.id === duplicateHub.entityId);
const originalHub = hubTemplateFixture.state.tables.get("hero_templates").find(row => row.id === firstHub.entityId);
templateCheck(duplicateHub.ok && copiedHub.source_type === "domain-backed" && copiedHub.variant === "projects-hub" && copiedHub.config.projectType === "both" && copiedHub.config.limit === 2 && copiedHub.config.autoplayMs === 7200 && copiedHub.config.emptyState === originalHub.config.emptyState && copiedHub.status === "unpublished", "Duplicate preserves Projects source/config and original unpublished-copy lifecycle");
templateCheck(lifecycleHubConfig.parseProjectsHubHeroPublicConfig(copiedHub.config).ok && !Object.hasOwn(copiedHub.config, "images") && !Object.hasOwn(copiedHub.config, "title") && !copiedHub.config.heroElementOrder.includes("highlight"), "duplicated domain config remains strict-public-valid without manual fields or unsupported order keys");
templateCheck(hubTemplateFixture.state.audits.some(row => row.metadata?.sourceId === firstHub.entityId) && hubTemplateFixture.state.mediaScopes.some(row => row.domainKey === "hero_templates") && hubTemplateFixture.state.invalidations > 0, "existing Audit, media coordination and invalidation paths still run for the reusable Template");


// Exercise the public chain with actual owner algorithms and a tagged-memory cache.
// Mapping/media/Next cache transports are controlled; this is not a live SQL/Next-cache claim.
const assignedPublicSource = read("src/lib/load-hero-section.ts"), projectsReadSource = read("src/lib/projects/load-published-projects.ts");
const cacheSource = read("src/lib/cache/revalidate-public-cache-tags.ts");
const sourceConstant = (source, name) => {
  const tree = ts.createSourceFile("actual-owner-constant.ts", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const declaration = tree.statements.flatMap(node => ts.isVariableStatement(node) ? [...node.declarationList.declarations] : []).find(node => node.name.getText(tree) === name);
  if (!declaration?.initializer) throw Error("Missing canonical constant " + name);
  return new Function(ts.transpileModule(`return (${declaration.initializer.getText(tree)});`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText)();
};
const projectsAdapter = await jiti.import("../src/lib/projects/project-hero-adapter.ts");
const persistentCache = new Map(), publicCalls = { hero: 0, projects: 0, manual: 0, logged: 0 }, invalidatedTags = [];
const memoryCache = (reader, keys, options) => async () => {
  const key = JSON.stringify(keys); if (persistentCache.has(key)) return structuredClone(persistentCache.get(key).value);
  const value = await reader(); persistentCache.set(key, { value: structuredClone(value), tags: [...options.tags] }); return value;
};
const invalidateTag = tag => { invalidatedTags.push(tag); for (const [key, entry] of persistentCache) if (entry.tags.includes(tag)) persistentCache.delete(key); };
const cacheOwners = lifecycleCompile(cacheSource, ["updatePublicCacheTags", "revalidateProjectsCache", "revalidateHeroCache"], { advancePublicCacheGeneration: async () => {}, updateTag: invalidateTag, revalidatePath: () => {}, PUBLIC_CACHE_TAG_GROUPS: sourceConstant(cacheSource, "PUBLIC_CACHE_TAG_GROUPS") });
hubTemplateFixture.state.tables.set("projects", [
  { id: 11, publication_status: "published", updated_at: "2026-01-03", category: "residential", homepageOrder: 2, slug: "project-11", englishName: "Residential Two", arabicName: "مشروع اثنان", shortDescription: "Two", location: { label: "Location" }, heroImage: { src: "/images/project-11.jpg", alt: "Project eleven" } },
  { id: 12, publication_status: "published", updated_at: "2026-01-02", category: "commercial", homepageOrder: 1, slug: "project-12", englishName: "Commercial One", arabicName: "مشروع واحد", shortDescription: "One", location: { label: "Location" }, heroImage: { src: "/images/project-12.jpg", alt: "Project twelve" } },
  { id: 13, publication_status: "unpublished", updated_at: "2026-01-05", category: "residential", homepageOrder: 1, slug: "project-13", englishName: "Unpublished must never render", arabicName: "غير منشور", shortDescription: "No", location: { label: "Location" }, heroImage: { src: "/images/unpublished.jpg", alt: "Hidden" } },
  { id: 14, publication_status: "published", updated_at: "2026-01-04", category: "residential", homepageOrder: 0, slug: "project-14", englishName: "Unordered after ordered", arabicName: "غير مرتب", shortDescription: "Last", location: { label: "Location" }, heroImage: { src: "/images/project-14.jpg", alt: "Last" } },
]);
let projectReadFailure = false;
const publicProjects = lifecycleCompile(projectsReadSource, ["queryPublicProjects", "queryPublicProjectsCached", "loadPublishedProjects"], {
  getSupabaseAdmin: () => ({ from: table => { publicCalls.projects++; if (projectReadFailure) throw Error("isolated_projects_read_failed"); return hubTemplateFixture.client.from(table); } }),
  cachePublicRead: memoryCache, PUBLIC_PROJECT_COLUMNS: sourceConstant(projectsReadSource, "PUBLIC_PROJECT_COLUMNS"), PUBLIC_PROJECT_MODEL_CACHE_VERSION: sourceConstant(projectsReadSource, "PUBLIC_PROJECT_MODEL_CACHE_VERSION"),
  loadLocationRows: async () => ({}), mapProjectRowsToPublicProjects: rows => rows.map(row => ({ ...row, id: String(row.id) })), projectDeletedMedia: async rows => rows,
  throwReadError: (_label, error) => { throw error; }, logError: () => {}, PublicProjectReadError: Error,
});
const publicBindings = {
  ...heroTypes, ...lifecycleHubConfig, ...projectsAdapter, getDefaultAssignmentPosition: lifecyclePositions.getDefaultAssignmentPosition,
  getSupabaseAdmin: () => { publicCalls.hero++; return hubTemplateFixture.client; },
  getPublishedPageStateBySlug: async slug => ({ page: hubTemplateFixture.state.tables.get("pages").find(page => page.slug === slug) ?? null, sourceStatus: "ready" }),
  isPageModulePubliclyVisible: adminUtilities.isPageModulePubliclyVisible, cachePublicRead: memoryCache,
  loadPublishedProjects: publicProjects.loadPublishedProjects,
  resolveHeroConfigLinks: async config => { publicCalls.manual++; return config; }, omitDeletedManagedMedia: async () => ({}), logError: () => { publicCalls.logged++; },
};
const assignedPublic = lifecycleCompile(assignedPublicSource, ["HeroReadFailure", "isHeroTemplateStatus", "isJsonObject", "mapHeroTemplateSelection", "templateToHeroSection", "resolvePublicHeroConfig", "templateToHeroSectionResolved", "resolveAssignedHeroRow", "getAssignedHeroTemplate", "findHiddenHeroAssignment", "queryHeroSectionState", "resolveAssignedHeroDomainState"], publicBindings);
const assignedTree = ts.createSourceFile("assigned-public.ts", assignedPublicSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
const getAssignedDeclaration = assignedTree.statements.flatMap(node => ts.isVariableStatement(node) ? [...node.declarationList.declarations] : []).find(node => node.name.getText(assignedTree) === "getHeroSectionState");
lifecycleStrict.ok(getAssignedDeclaration && ts.isCallExpression(getAssignedDeclaration.initializer));
const getAssignedSource = getAssignedDeclaration.initializer.arguments[0].getText(assignedTree);
const assignedOwner = lifecycleCompile(getAssignedSource, ["getHeroSectionState"], { ...publicBindings, ...assignedPublic });
const publicOne = await assignedOwner.getHeroSectionState("isolated-projects"), publicTwo = await assignedOwner.getHeroSectionState("isolated-alt");
const lostDomainSource = getAssignedSource.replace("return await resolveAssignedHeroDomainState(state)", "return state");
const lostDomainOwner = lifecycleCompile(lostDomainSource, ["getHeroSectionState"], { ...publicBindings, ...assignedPublic });
const lostDomainState = await lostDomainOwner.getHeroSectionState("isolated-projects");
templateCheck(lostDomainSource !== getAssignedSource && lostDomainState.hero?.id === firstHub.entityId && lostDomainState.domainSlides === undefined, "public domain invariant rejects losing the actual assigned Projects enrichment without altering identity");
templateReuseProof.negatives.push("lost public domain enrichment rejected");
templateCheck(publicOne.hero.id === firstHub.entityId && publicOne.hero.page_id === 36 && publicOne.assignmentId === 700 && publicOne.hero.template.id === firstHub.entityId && publicTwo.hero.page_id === 37 && publicTwo.assignmentId === 701, "actual assigned resolver preserves real Template/Page/Assignment identities on both Pages");
templateCheck(publicOne.hero.source_type === "domain-backed" && publicOne.domainSlides.map(row => row.id).join() === "12,11" && publicOne.autoplayMs === 7200 && publicOne.emptyState === "لا توجد مشروعات مطابقة", "published Projects load, homepage ordering, type/limit and per-Template runtime settings reach actual resolver");
templateCheck(!publicOne.domainSlides.some(row => row.id === "13") && publicOne.domainSlides[0].primaryCtaHref.includes("project-12") && publicCalls.manual === 0, "unpublished Projects and manual link/image providers never enter Hub projection");
for (const type of lifecycleHubConfig.PROJECTS_HUB_HERO_PROJECT_TYPES) {
  const selected = await assignedPublic.resolveAssignedHeroDomainState({ ...publicOne, hero: { ...publicOne.hero, config: { ...originalHub.config, projectType: type, limit: 1 } } });
  templateCheck(selected.domainSlides.length === 1 && (type === "residential" ? selected.domainSlides[0].id === "11" : selected.domainSlides[0].id === "12"), `${type} uses canonical project type filtering and limit without a parallel ordering rule`);
}
for (const visibility of ["hidden", "none", "error"]) {
  const state = { ...publicOne, hero: null, visibility }, before = publicCalls.projects;
  templateCheck(await assignedPublic.resolveAssignedHeroDomainState(state) === state && publicCalls.projects === before, `${visibility} state never loads Projects or synthesizes manual content`);
}
const hiddenTemplate = { ...originalHub, status: "unpublished", is_visible: false };
templateCheck(assignedPublic.resolveAssignedHeroRow({ id: 700, hero_templates: hiddenTemplate }).status === "hidden", "actual assignment visibility owner rejects unpublished Template before domain loading");
const manualConfigState = { ...publicOne, hero: { ...publicOne.hero, config: { ...originalHub.config, images: ["/images/forbidden-manual.jpg"], title: "Forbidden manual title", primaryCtaHref: "/forbidden" } } };
const sanitizedPublic = await assignedPublic.resolveAssignedHeroDomainState(manualConfigState);
templateCheck(!Object.hasOwn(sanitizedPublic.hero.config, "images") && !Object.hasOwn(sanitizedPublic.hero.config, "title") && !Object.hasOwn(sanitizedPublic.hero.config, "primaryCtaHref") && sanitizedPublic.domainSlides.length === 2, "strict Projects projection strips stale authored media/text/link data without changing stored config");
const badConfig = await assignedPublic.resolveAssignedHeroDomainState({ ...publicOne, hero: { ...publicOne.hero, config: { projectType: "invalid" } } });
templateCheck(badConfig.visibility === "error" && badConfig.hero === null && badConfig.assignmentId === publicOne.assignmentId && badConfig.hasAnyAssignmentRows, "invalid per-Template config produces a source error with original assignment identity, not manual fallback");
const baseHeroReads = publicCalls.hero, beforeProjectReads = publicCalls.projects;
hubTemplateFixture.state.tables.get("projects")[1].publication_status = "unpublished";
hubTemplateFixture.state.tables.get("projects")[0].englishName = "Updated canonical project";
await cacheOwners.revalidateProjectsCache();
const afterProjectChange = await assignedOwner.getHeroSectionState("isolated-projects");
templateCheck(afterProjectChange.domainSlides.map(row => row.id).join() === "11,14" && afterProjectChange.domainSlides[0].title === "Updated canonical project" && publicCalls.projects > beforeProjectReads && publicCalls.hero === baseHeroReads && invalidatedTags.includes("projects"), "actual Projects invalidation refreshes publication/text while cached Hero identity stays independent");
originalHub.config = { ...originalHub.config, projectType: "commercial", limit: 1 }; await cacheOwners.revalidateHeroCache();
const afterHeroChange = await assignedOwner.getHeroSectionState("isolated-projects");
templateCheck(afterHeroChange.domainSlides.length === 0 && invalidatedTags.includes("hero") && invalidatedTags.includes("page-composition") && afterHeroChange.autoplayMs === 7200, "actual Hero invalidation reloads per-Template selection; empty domain slides remain explicit");
projectReadFailure = true; await cacheOwners.revalidateProjectsCache();
const failedPublic = await assignedOwner.getHeroSectionState("isolated-projects");
templateCheck(failedPublic.visibility === "error" && failedPublic.hero === null && failedPublic.assignmentId === 700 && failedPublic.hasAnyAssignmentRows, "Projects provider error preserves assignment truth and blocks authored fallback");
projectReadFailure = false; originalHub.config = { ...originalHub.config, projectType: "both", limit: 2 }; hubTemplateFixture.state.tables.get("projects")[1].publication_status = "published"; await cacheOwners.revalidateProjectsCache(); await cacheOwners.revalidateHeroCache();
const publicFinal = await assignedOwner.getHeroSectionState("isolated-projects");
const compositionSource = read("src/lib/page-blocks/load-page-composition.ts");
const emptyModules = () => ({ modules: [], widgets: [], blockStates: [], blocks: [], hasAnyAssignmentRows: false, hasRenderableModules: false, hasCompositionError: false, sourceStatus: "ready" });
const positions = await jiti.import("../src/lib/page-composition/positions.ts");
const compose = lifecycleCompile(compositionSource, ["emptySlots", "sortEntries", "pushBlock", "loadPageCompositionBySlug"], {
  ...lifecyclePositions, ...lifecycleSlots, PAGE_COMPOSITION_POSITIONS: positions.PAGE_COMPOSITION_POSITIONS,
  getHeroSectionState: assignedOwner.getHeroSectionState, getPublishedPageStateBySlug: publicBindings.getPublishedPageStateBySlug,
  loadPageBlockStateBySlug: async () => emptyModules(), loadFeedModuleStateForPageSlug: async () => emptyModules(), loadFeaturedModuleStateForPageSlug: async () => emptyModules(), queryMediaHubModules: async () => emptyModules(), queryMediaSidebarModules: async () => emptyModules(),
  loadPageRegionsForPage: async () => ({ key: "isolated-layout", regions: [{ key: "hero" }, { key: "main" }] }), toPublicPageIdentity: page => page,
  isHomeProjectsTemplate: () => false, loadHomepageProjects: () => { throw Error("Unrelated homepage project read"); },
});
const composition = await compose.loadPageCompositionBySlug("isolated-projects"), heroEntry = composition.slots.hero.find(entry => entry.kind === "hero");
templateCheck(heroEntry.assignmentId === publicFinal.assignmentId && heroEntry.hero.id === firstHub.entityId && JSON.stringify(heroEntry.domainSlides) === JSON.stringify(publicFinal.domainSlides) && heroEntry.autoplayMs === publicFinal.autoplayMs && heroEntry.emptyState === publicFinal.emptyState && !composition.hasCompositionError, "actual Page Composition forwards complete domain payload without a fake Content assignment");
const publicReact = await import("react"), publicSsr = await import("react-dom/server");
// Bind the real Next Image export explicitly: Node/Jiti wraps next/image's CJS
// barrel twice, whereas Next's compiler supplies its callable default directly.
const [nextImages, heroPageSections, responsiveHeroMedia, heroViewport, swipeSlider, pressFeedback, reducedMotion, richTextContent] = await Promise.all([
  import("next/image.js"), jiti.import("../src/lib/page-sections.ts"), jiti.import("../src/lib/hero/responsive-media.ts"), jiti.import("../src/lib/hero/use-hero-media-viewport.ts"),
  jiti.import("../src/hooks/use-swipe-slider.ts"), jiti.import("../src/hooks/use-press-feedback.ts"), jiti.import("../src/hooks/use-prefers-reduced-motion.ts"), jiti.import("../src/components/content/RichTextContent.tsx"),
]);
const mediaOwnerSource = read("src/components/public/PublicMediaImage.tsx");
const publicMediaOwner = lifecycleCompile(mediaOwnerSource, ["resolvePublicMediaComposition", "getCompositionStyle", "PublicMediaImage", "PublicArtDirectedMediaImage"], {
  React: publicReact, useState: publicReact.useState, Image: nextImages.default.default, getImageProps: nextImages.getImageProps,
  PUBLIC_MEDIA_COMPOSITIONS: sourceConstant(mediaOwnerSource, "PUBLIC_MEDIA_COMPOSITIONS"), PUBLIC_MEDIA_IMAGE_FALLBACK: null,
  TRANSPARENT_IMAGE_FALLBACK: sourceConstant(mediaOwnerSource, "TRANSPARENT_IMAGE_FALLBACK"),
});
const dynamicOwnerSource = read("src/components/sections/DynamicHeroSection.tsx");
const actualDynamic = lifecycleCompile(dynamicOwnerSource, ["heroPillAlignmentClass", "DynamicHeroSection", "HeroPressableLink", "useIntentPrefetch", "HeroArtDirectedImage", "buildHomeHeroSlides", "HomeDynamicHero", "HeroReservedSlot", "HeroCtaButtons", "InternalDynamicHero"], {
  React: publicReact, ...Object.fromEntries(Object.entries(publicReact).filter(([name]) => name !== "default" && /^[A-Za-z_$][\w$]*$/u.test(name))), ...heroTypes, ...heroPageSections, ...responsiveHeroMedia, ...heroViewport, ...swipeSlider, ...pressFeedback, ...reducedMotion,
  Link: (await import("next/link.js")).default, RichTextContent: richTextContent.default, PublicArtDirectedMediaImage: publicMediaOwner.PublicArtDirectedMediaImage,
}).DynamicHeroSection;
const rendererTree = ts.createSourceFile("current-theme.tsx", read("src/components/page-composition/PageSlotLayout.tsx"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const renderers = rendererTree.statements.flatMap(node => ts.isVariableStatement(node) ? [...node.declarationList.declarations] : []).find(node => node.name.getText(rendererTree) === "SLOT_RENDERER_REGISTRY");
const rendererObject = renderers.initializer.arguments[0];
const heroRenderer = rendererObject.properties.find(node => ts.isPropertyAssignment(node) && node.name.getText(rendererTree) === "hero").initializer;
const renderHero = new Function("React", "DynamicHeroSection", ts.transpileModule(`return (${heroRenderer.getText(rendererTree)});`, { compilerOptions: { target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React } }).outputText)(publicReact, actualDynamic);
const renderedHub = publicSsr.renderToStaticMarkup(renderHero({ hero: heroEntry }));
templateCheck(renderedHub.includes("Commercial One") && renderedHub.includes("project-12.jpg") && !renderedHub.includes("Forbidden manual title") && !renderedHub.includes("unpublished.jpg"), "actual Theme renderer and DynamicHeroSection render the published Projects slide through the shared engine");
const renderedEmpty = publicSsr.renderToStaticMarkup(renderHero({ hero: { ...heroEntry, domainSlides: [], emptyState: "Isolated empty state" } }));
templateCheck(renderedEmpty.includes("Isolated empty state") && !renderedEmpty.includes("project-12.jpg"), "actual shared engine renders configured Empty without resurrecting manual imagery");
templateReuseProof.publicCases = ["real assignment identities", "published only", "filter/order/limit", "typed Composition", "actual renderer", "empty", "hidden", "unpublished", "invalid config", "provider error", "manual override excluded"];
templateReuseProof.cacheInvalidations = [...new Set(invalidatedTags)];

// Preserve lifecycle policies after publication tests; these invoke existing Actions.
const bulkHide = new FormData(); bulkHide.set("bulk_action", "hide"); bulkHide.append("ids", String(firstHub.entityId)); bulkHide.append("ids", String(secondHub.entityId));
await hubTemplateFixture.hero.bulkHeroTemplates(bulkHide);
templateCheck(hubTemplateFixture.state.tables.get("hero_templates").filter(row => [firstHub.entityId, secondHub.entityId].includes(row.id)).every(row => row.status === "unpublished"), "Bulk Hide retains existing publication semantics for multiple Hub Templates");
const deleteCopy = new FormData(); deleteCopy.set("id", String(copiedHub.id)); await hubTemplateFixture.hero.deleteHeroTemplate(deleteCopy);
templateCheck(!hubTemplateFixture.state.tables.get("hero_templates").some(row => row.id === copiedHub.id), "individual Delete permits Hub Template while preserving canonical cleanup path");
const bulkDelete = new FormData(); bulkDelete.set("bulk_action", "delete"); bulkDelete.append("ids", String(firstHub.entityId)); bulkDelete.append("ids", String(secondHub.entityId)); await hubTemplateFixture.hero.bulkHeroTemplates(bulkDelete);
templateCheck(hubTemplateFixture.state.tables.get("hero_templates").length === 0 && hubTemplateFixture.state.tables.get("hero_assignments").length === 0 && JSON.stringify(hubTemplateFixture.state.tables.get("content_block_templates")) === legacyContentSnapshot, "Bulk Delete uses canonical atomic operation and preserves legacy Content107 storage/config");
for (const operation of ["duplicateHeroTemplate", "deleteHeroTemplate", "bulkHeroTemplates"]) {
  const detail = createHeroLifecycleFixture(); lifecycleSeed(detail, "project-detail"); const form = new FormData(); form.set("id", "107"); form.set("bulk_action", "delete"); form.append("ids", "107");
  let rejected = false; try { await detail.hero[operation](form); } catch { rejected = true; }
  templateCheck(rejected && detail.state.tables.get("hero_templates").length === 1 && !detail.state.calls.some(call => ["delete", "insert", "rpc"].includes(call.type)), `Project Detail retains Singleton protection for ${operation}`);
}
console.log(`EVIDENCE ${JSON.stringify({ scope: "projects-hub-physical-template-reuse", ...templateReuseProof, transport: "existing in-memory action/cache/provider fixture; real Actions, parsers, read routes, assignment/public/composition/renderer algorithms", realSql: false, nextPersistentCacheRuntime: false, hostedWrites: 0 })}`);

// One change to the actual page-summary mapper reaches both schema adapters.
const lifecycleAssignmentProbe = lifecycleAssignmentSource.replace('return { id: page.id, title: page.title, slug: page.slug, path: page.path };', 'return { id: page.id, title: "central-page-label-probe:" + page.title, slug: page.slug, path: page.path };');
lifecycleCheck(lifecycleAssignmentProbe !== lifecycleAssignmentSource, "central assignment-page label mutation changes the existing owner");
for (const variant of heroTypes.HERO_VARIANTS) {
  const fixture = createHeroLifecycleFixture({ assignmentSource: lifecycleAssignmentProbe }); lifecycleSeed(fixture, variant);
  await lifecycleUpdate(fixture, variant, lifecycleForm(variant));
  const context = variant === "projects-hub" ? await fixture.assignment.getModuleAssignmentContext("content", 107) : await fixture.assignment.getHeroModuleAssignmentContext(107);
  lifecycleCheck(context.pages.every(page => page.title.startsWith("central-page-label-probe:")) && context.assignments.length === 2, `${variant} inherits the central assignment-page summary policy with native ids unchanged`);
  lifecycleProof.propagation.push({ variant, owner: "module-assignments-query.toPageSummary", originalIds: context.pages.map(page => page.id), changedLabelPolicy: true });
}
// The new denial assertions must themselves fail if the central gate is bypassed.
const lifecycleBypassedAuth = lifecycleRequireSource.replace('throw new Error("Unauthorized");', 'return isolatedActor;');
lifecycleCheck(lifecycleBypassedAuth !== lifecycleRequireSource, "authorization-negative mutation changes the existing owner");
for (const variant of heroTypes.HERO_VARIANTS) {
  const fixture = createHeroLifecycleFixture({ requireSource: lifecycleBypassedAuth }); lifecycleSeed(fixture, variant); fixture.state.token = "";
  await lifecycleUpdate(fixture, variant, lifecycleForm(variant));
  lifecycleCheck(fixture.state.calls.some(call => call.type === "rpc"), `${variant} negative guard rejects central session-gate bypass before it can be classified as permission proof`);
  lifecycleProof.regressionsRejected.push({ variant, mutation: "central requireAdminSession Unauthorized branch bypass", denialInvariantFails: true });
}
// Render the actual assignment mount and descendants through their real owners.
// The only variant adapter here is the already executed schema-specific read.
const assignmentUiLoader = createJiti(import.meta.url, { fsCache: false, jsx: { runtime: "automatic" } });
const [assignmentReact, assignmentSsr, assignmentCard, assignmentChrome, assignmentBadge, assignmentCheckbox, assignmentStyles, assignmentNextLink] = await Promise.all([
  import("react"), import("react-dom/server"), assignmentUiLoader.import("../src/components/admin/ui/AdminCard.tsx"),
  assignmentUiLoader.import("../src/components/admin/ui/AdminModuleTabs.tsx"), assignmentUiLoader.import("../src/components/admin/ui/AdminToneBadge.tsx"),
  assignmentUiLoader.import("../src/components/admin/ui/AdminCheckbox.tsx"), assignmentUiLoader.import("../src/lib/admin/admin-ui-styles.ts"), import("next/link.js"),
]);
const assignmentFieldSource = read("src/components/admin/page-blocks/ModulePageAssignmentsField.tsx");
const assignmentCheckboxSource = read("src/components/admin/ui/AdminCheckbox.tsx");
const assignmentGridSource = read("src/components/admin/ui/AdminFormRuntime.tsx");
function actualAssignmentMount(source) {
  const tree = ts.createSourceFile("actual-assignment-consumer.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const matches = [];
  const visit = node => { if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(tree) === "ModuleEditorPagesTab") matches.push(node); ts.forEachChild(node, visit); }; visit(tree);
  if (!matches.length) throw new Error("Actual Hero assignment mount is missing");
  return matches[0].getText(tree);
}
const assignmentPhysicalMount = actualAssignmentMount(genericHeroEditorSrc), assignmentContentMount = actualAssignmentMount(contentEditorSrc);
const assignmentUiNative = markup => [...markup.matchAll(/<input\b([^>]*)>/gu)].map(match => {
  const attrs = Object.fromEntries([...match[1].matchAll(/([\w-]+)="([^"]*)"/gu)].map(item => [item[1], item[2]]));
  return { name: attrs.name, type: attrs.type, value: attrs.value, checked: Object.hasOwn(attrs, "checked"), label: attrs["aria-label"] };
});
function renderActualAssignments(variant, context, { fieldSource = assignmentFieldSource, checkboxSource = assignmentCheckboxSource, premiumToken = assignmentCheckbox.ADMIN_CHECKBOX_PREMIUM_CLASSES } = {}) {
  const React = assignmentReact;
  const checkbox = lifecycleCompile(checkboxSource, ["AdminCheckbox"], { React, ADMIN_CHECKBOX_PREMIUM_CLASSES: premiumToken, ADMIN_CHECKBOX_CLASSES: assignmentCheckbox.ADMIN_CHECKBOX_CLASSES }).AdminCheckbox;
  const grid = lifecycleCompile(assignmentGridSource, ["AdminFormGrid"], { React, ADMIN_FORM_FIELD_CARD_PADDING_CLASS_NAMES: assignmentStyles.ADMIN_FORM_FIELD_CARD_PADDING_CLASS_NAMES }).AdminFormGrid;
  const field = lifecycleCompile(fieldSource, ["pagePathSegments", "groupPages", "ModulePageAssignmentsField"], { React, useEffect: React.useEffect, useRef: React.useRef, useState: React.useState, Link: assignmentNextLink.default, AdminCard: assignmentCard.default, AdminCheckbox: checkbox, AdminFormControlHeader: assignmentChrome.AdminFormControlHeader, AdminFormGrid: grid, AdminToneBadge: assignmentBadge.default, AdminModuleTabIcon: assignmentChrome.AdminModuleTabIcon }).ModulePageAssignmentsField;
  const usage = lifecycleCompile(read("src/components/admin/page-blocks/ModuleCrossPageUsageBanner.tsx"), ["ModuleCrossPageUsageBanner"], { React, Link: assignmentNextLink.default, resolveLayoutRegionAdminLabel: lifecycleSlots.resolveLayoutRegionAdminLabel }).ModuleCrossPageUsageBanner;
  const pages = lifecycleCompile(moduleEditorPresentationSrc, ["ModuleEditorPagesTab"], { React, ModuleCrossPageUsageBanner: usage, ModulePageAssignmentsField: field }).ModuleEditorPagesTab;
  const actualMount = variant === "projects-hub" ? assignmentContentMount : assignmentPhysicalMount;
  const markup = ts.transpileModule(`const render = () => (${actualMount});`, { compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 } }).outputText;
  const render = new Function("React", "ModuleEditorPagesTab", "hero", "block", "assignmentContext", `${markup}\nreturn render;`)(React, pages, { name: "Synthetic Hero" }, { name: "Synthetic Hero" }, context);
  return assignmentSsr.renderToStaticMarkup(render());
}
const assignmentUiContexts = new Map();
const assignmentUiBaseline = new Map();
for (const variant of heroTypes.HERO_VARIANTS) {
  const fixture = createHeroLifecycleFixture(); lifecycleSeed(fixture, variant);
  fixture.state.tables.get("pages").push({ id: 38, title: "Synthetic unassigned", slug: "isolated-unassigned", path: "/isolated-unassigned" });
  await lifecycleUpdate(fixture, variant, lifecycleForm(variant));
  const context = variant === "projects-hub" ? await fixture.assignment.getModuleAssignmentContext("content", 107) : await fixture.assignment.getHeroModuleAssignmentContext(107);
  assignmentUiContexts.set(variant, context);
  const markup = renderActualAssignments(variant, context); assignmentUiBaseline.set(variant, markup);
  const native = assignmentUiNative(markup);
  lifecycleCheck(native.length === 3 && native.every(row => row.name === "page_ids" && row.type === "checkbox") && native.map(row => row.value).join() === "36,37,38" && native.map(row => row.checked).join() === "true,true,false", `${variant} actual assignment mount renders unchanged page_ids/native checked semantics through shared Checkbox`);
  lifecycleCheck(markup.includes('data-module-editor-pages=""') && markup.includes('data-module-page-groups=""') && markup.includes('data-admin-form-grid="plain"') && markup.includes('data-admin-checkbox-presentation="premium"') && markup.includes("مدير الصفحة"), `${variant} actual Pages Tab retains shared composition, functional group identity and navigation`);
  const probe = renderActualAssignments(variant, context, { premiumToken: assignmentCheckbox.ADMIN_CHECKBOX_PREMIUM_CLASSES + " central-assignment-checkbox-probe" });
  lifecycleCheck(probe.split("central-assignment-checkbox-probe").length - 1 === 3 && JSON.stringify(assignmentUiNative(probe)) === JSON.stringify(native), `${variant} one shared Checkbox policy change propagates through actual assignment consumer without changing native selection`);
}
for (const [regression, source] of [
  ["native page_ids removed", assignmentFieldSource.replace('name="page_ids"', 'name="wrong_page_ids"')],
  ["local Checkbox bypass", assignmentFieldSource.replace("<AdminCheckbox", "<input")],
]) {
  lifecycleCheck(source !== assignmentFieldSource, `assignment negative mutation must change actual owner: ${regression}`);
  for (const variant of heroTypes.HERO_VARIANTS) {
    const native = assignmentUiNative(renderActualAssignments(variant, assignmentUiContexts.get(variant), { fieldSource: source }));
    lifecycleCheck(native.some(row => row.name !== "page_ids" || row.type !== "checkbox"), `${variant} assignment guard rejects ${regression}`);
  }
}
const assignmentWrongType = assignmentCheckboxSource.replace('type="checkbox"', 'type="text"');
lifecycleCheck(assignmentWrongType !== assignmentCheckboxSource, "Checkbox type regression mutation changes actual owner");
for (const variant of heroTypes.HERO_VARIANTS) {
  const native = assignmentUiNative(renderActualAssignments(variant, assignmentUiContexts.get(variant), { checkboxSource: assignmentWrongType }));
  lifecycleCheck(native.some(row => row.type !== "checkbox"), `${variant} assignment guard rejects wrong shared native control type`);
}
lifecycleProof.assignmentUi = { actualVariants: [...assignmentUiContexts.keys()], nativePageIds: [36, 37, 38], checkedStates: [true, true, false], sharedOwner: "ModuleEditorPagesTab -> ModulePageAssignmentsField -> AdminCheckbox", centralPolicy: "AdminCheckbox premium presentation token", propagationComparisons: assignmentUiContexts.size, negativeMutations: 3, negativeVariantComparisons: 12, execution: "actual consumer mount JSX and actual descendant owners; SSR is not browser geometry" };
lifecycleCheck(JSON.stringify(lifecycleHashes()) === JSON.stringify(lifecycleBeforeHashes), "all isolated lifecycle mutations leave Product source bytes unchanged");
console.log(`EVIDENCE ${JSON.stringify({ scope: "hero-specialized-lifecycle-closure", ...lifecycleProof, transport: "explicit in-memory Supabase port; actual Actions/config builders/auth/assignment-read adapters", unverified: ["real database commit/rollback/readback", "database ACL/RLS enforcement", "real user/session revocation"], content107Create: "Not Applicable to physical Hero Create library; Option B storage/library unchanged" })}`);
if (failures.length) {
  console.error("verify-projects-hub-readiness FAILED:");
  for (const item of failures) console.error(` - ${item}`);
  process.exit(1);
}

console.log("verify-projects-hub-readiness OK");
