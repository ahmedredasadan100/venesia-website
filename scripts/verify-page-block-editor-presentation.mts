import { normalizeVerificationText } from "./lib/verification-text.mjs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";
import ts from "typescript";
import { Children, Fragment, createElement, isValidElement, useCallback, useState, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { verifyAdminFormSectionContract, type AdminFormSectionObservation } from "./fixtures/admin-form-section-contract.mts";
import { createRemainingContentOwnerHarness } from "./fixtures/remaining-content-owner-harness.mjs";
import { CONTENT_ITEM_FORMATTING_LABEL_AR, getModuleEditorHeaderMetadata, getModuleEditorSectionMetadata, resolveModuleEditorCompositionApplicability, SLOT_MODULE_SLUG_METADATA, MODULE_KIND_METADATA, MODULE_EDITOR_TAB_LABELS } from "../src/lib/page-composition/module-registry-metadata.ts";
import { collectExecutableSourceGraph, graphUsesExecutableBinding } from "./lib/typescript-executable-graph.mts";
import type { AdminFormAdoptionEntry, AdminFormPresentationRequirement } from "../src/lib/admin/form-system/adoption-manifest.ts";
import type { TopicsFeedType } from "../src/lib/feed-modules/types.ts";
import { MODULE_EDITOR_TERMINOLOGY } from "../src/lib/page-blocks/module-editor-presentation-contract.ts";
import { adminLinkHiddenInputNames } from "../src/lib/admin/links/form-fields.ts";
import { COLLECTION_ITEM_LIMIT_MAX } from "../src/lib/collection-modules/item-limit.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path: string) =>
  normalizeVerificationText(readFileSync(resolve(ROOT, path), "utf8"));
const jiti = createJiti(import.meta.url, { fsCache: false, jsx: { runtime: "automatic" } });
const { ADMIN_FORM_FIELD_CARD_PADDING_CLASS_NAMES, adminFormFieldClassName } = await jiti.import<
  typeof import("../src/lib/admin/admin-ui-styles.ts")
>("../src/lib/admin/admin-ui-styles.ts");
let passed = 0;
function check(label: string, condition: unknown) {
  assert.ok(condition, label);
  passed += 1;
  console.log(`PASS ${label}`);
}

function canonicalHeroVisibilityAdapter(source: string) {
  const path = "src/app/admin/pages-blocks/blocks/hero/[id]/HeroVisibilityAlignRow.tsx";
  const tree = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const imported = tree.statements.filter(ts.isImportDeclaration).flatMap(node => {
    if (!ts.isStringLiteral(node.moduleSpecifier) || !node.importClause?.namedBindings || !ts.isNamedImports(node.importClause.namedBindings)) return [];
    const target = resolve(ROOT, dirname(path), node.moduleSpecifier.text).replace(/\.[cm]?[jt]sx?$/u, "");
    if (target !== resolve(ROOT, "src/components/admin/page-blocks/ModuleEditorPresentation")) return [];
    return node.importClause.namedBindings.elements.filter(binding => (binding.propertyName ?? binding.name).text === "ModuleEditorVisibilityAlignRow").map(binding => binding.name.text);
  });
  const declarations = tree.statements.filter((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && Boolean(ts.getModifiers(node)?.some(modifier => modifier.kind === ts.SyntaxKind.DefaultKeyword)));
  const declaration = declarations[0], parameter = declaration?.parameters[0];
  if (imported.length !== 1 || declarations.length !== 1 || !declaration?.body || declaration.parameters.length !== 1 || !parameter || !ts.isIdentifier(parameter.name) || declaration.body.statements.length !== 1) return null;
  const statement = declaration.body.statements[0];
  if (!statement || !ts.isReturnStatement(statement) || !statement.expression) return null;
  let expression = statement.expression;
  while (ts.isParenthesizedExpression(expression)) expression = expression.expression;
  const opening = ts.isJsxSelfClosingElement(expression) ? expression : ts.isJsxElement(expression) && expression.children.every(child => ts.isJsxText(child) && !child.text.trim()) ? expression.openingElement : null;
  if (!opening || opening.tagName.getText(tree) !== imported[0] || opening.attributes.properties.length !== 2) return null;
  const [spread, placement] = opening.attributes.properties;
  if (!spread || !ts.isJsxSpreadAttribute(spread) || spread.expression.getText(tree) !== parameter.name.text || !placement || !ts.isJsxAttribute(placement) || placement.name.getText(tree) !== "visibilityPlacement") return null;
  let value = placement.initializer && ts.isJsxExpression(placement.initializer) ? placement.initializer.expression : placement.initializer;
  while (value && ts.isParenthesizedExpression(value)) value = value.expression;
  return value && ts.isBinaryExpression(value) && value.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken &&
    ts.isPropertyAccessExpression(value.left) && ts.isIdentifier(value.left.expression) && value.left.expression.text === parameter.name.text && value.left.name.text === "visibilityPlacement" &&
    ts.isStringLiteral(value.right) && value.right.text === "tools" ? { tree, declaration, ownerName: imported[0]! } : null;
}

async function verifyHeroVisibilityAdapter() {
  const path = "src/app/admin/pages-blocks/blocks/hero/[id]/HeroVisibilityAlignRow.tsx", source = read(path);
  const [card, headers, switches, formats] = await Promise.all([
    jiti.import<typeof import("../src/components/admin/ui/AdminCard.tsx")>("../src/components/admin/ui/AdminCard.tsx"),
    jiti.import<typeof import("../src/components/admin/ui/AdminModuleTabs.tsx")>("../src/components/admin/ui/AdminModuleTabs.tsx"),
    jiti.import<typeof import("../src/components/admin/ui/AdminFormSwitch.tsx")>("../src/components/admin/ui/AdminFormSwitch.tsx"),
    jiti.import<typeof import("../src/components/admin/ui/AdminTextFormatControls.tsx")>("../src/components/admin/ui/AdminTextFormatControls.tsx"),
  ]);
  type Row = typeof import("../src/components/admin/page-blocks/ModuleEditorPresentation.tsx").ModuleEditorVisibilityAlignRow;
  const ownerSource = read("src/components/admin/page-blocks/ModuleEditorPresentation.tsx"), ownerTree = ts.createSourceFile("owner.tsx", ownerSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const ownerDeclaration = ownerTree.statements.find((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === "ModuleEditorVisibilityAlignRow");
  assert.ok(ownerDeclaration);
  const ownerExports: { ModuleEditorVisibilityAlignRow?: Row } = {};
  new Function("exports", "React", "useState", "AdminCard", "AdminFormControlHeader", "AdminFormSwitch", "AdminTextFormatControls", "useOptionalAdminFormRuntime", ts.transpileModule(ownerDeclaration.getText(ownerTree), { compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(ownerExports, { createElement, Fragment }, useState, card.default, headers.AdminFormControlHeader, switches.default, formats.default, () => null);
  assert.ok(ownerExports.ModuleEditorVisibilityAlignRow);
  const Owner = ownerExports.ModuleEditorVisibilityAlignRow;
  const base = { label: "عنوان Hero", showName: "hero_show", alignmentName: "hero_alignment", boldName: "hero_bold", showDefault: true, alignmentDefault: "right", boldDefault: true, description: "وصف اختياري", icon: createElement("svg", { "data-original-icon": "" }), className: "original-class" } satisfies Parameters<Row>[0];
  const cases: Parameters<Row>[0][] = [base, { ...base, showDefault: false, boldDefault: false, alignmentDefault: "left" }, { ...base, cardPresentation: "premium" }, { ...base, preserveUnsetBold: true, boldDefault: undefined }, { ...base, enableVisibility: false }, { ...base, enableAlignment: false, enableBold: false }, { label: "الصورة", showName: "hero_image", controlMode: "visibility-only", showDefault: false }];
  const inspect = (candidate: string) => {
    const adapter = canonicalHeroVisibilityAdapter(candidate); assert.ok(adapter, "Hero must remain a thin canonical owner adapter");
    let observed: Parameters<Row>[0] | undefined;
    const probe: Row = props => { observed = props; return createElement(Owner, props); };
    const exported: { default?: Row } = {};
    new Function("exports", "React", adapter.ownerName, ts.transpileModule(adapter.declaration.getText(adapter.tree), { compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(exported, { createElement, Fragment }, probe);
    assert.ok(exported.default);
    for (const state of cases) for (const props of [state, { ...state, visibilityPlacement: undefined }, { ...state, visibilityPlacement: "tools" }, { ...state, visibilityPlacement: "title" }] satisfies Parameters<Row>[0][]) {
      const child = createElement("input", { name: "original_child", defaultValue: "نص محفوظ", required: true });
      const actual = renderToStaticMarkup(createElement(exported.default, props, child));
      const resolvedPlacement = props.visibilityPlacement ?? "tools";
      const expected = renderToStaticMarkup(createElement(Owner, { ...props, visibilityPlacement: resolvedPlacement }, child));
      assert.equal(actual, expected, "Actual adapter preserves canonical Card, tools and ordered native output"); assert.ok(observed);
      for (const [key, value] of Object.entries(props)) if (key !== "visibilityPlacement") assert.equal(Reflect.get(observed, key), value, `Forward ${key}`);
      assert.equal(observed.children, child); assert.equal(observed.visibilityPlacement, resolvedPlacement);
      assert.ok(actual.includes('name="original_child"') && actual.includes('value="نص محفوظ"'));
      const alternate = renderToStaticMarkup(createElement(Owner, { ...props, visibilityPlacement: resolvedPlacement === "tools" ? "title" : "tools" }, child));
      const namedInputs = (markup: string) => markup.match(/<input\b[^>]*\bname="[^"]+"[^>]*>/gu) ?? [];
      assert.deepEqual(namedInputs(actual), namedInputs(alternate), "Tools/title placement preserves every ordered named native value, child and unset-Bold state");
      if (props.visibilityPlacement === undefined) assert.equal(actual, renderToStaticMarkup(createElement(Owner, props, child)), "Hero inherits the unchanged generic tools default");
    }
  };
  inspect(source);
  const pairedJsx = source.replace('visibilityPlacement={props.visibilityPlacement ?? "tools"} />', 'visibilityPlacement={(props.visibilityPlacement ?? "tools")}></ModuleEditorVisibilityAlignRow>');
  assert.notEqual(pairedJsx, source);
  inspect(pairedJsx);
  for (const [from, to] of [
    ["{...props}", "{...{}}"], ["{...props}", "{...{...props, children: null}}"],
    ['props.visibilityPlacement ?? "tools"', 'props.visibilityPlacement ?? "title"'],
    ['props.visibilityPlacement ?? "tools"', '"tools"'],
    ['props.visibilityPlacement ?? "tools"', 'props.visibilityPlacement'],
    ['{...props} visibilityPlacement={props.visibilityPlacement ?? "tools"}', 'visibilityPlacement={props.visibilityPlacement ?? "tools"} {...props}'],
    ['visibilityPlacement={props.visibilityPlacement ?? "tools"}', 'showName="parallel_native" visibilityPlacement={props.visibilityPlacement ?? "tools"}'],
    ['return <ModuleEditorVisibilityAlignRow {...props} visibilityPlacement={props.visibilityPlacement ?? "tools"} />;', 'return <section><ModuleEditorVisibilityAlignRow {...props} visibilityPlacement={props.visibilityPlacement ?? "tools"} /></section>;'],
    ["/ModuleEditorPresentation\"", "/ParallelPresentation\""],
  ]) { const mutant = source.replace(from, to); assert.notEqual(mutant, source); assert.throws(() => inspect(mutant), `Reject broken Hero owner forwarding: ${from}`); }
  check("Actual Hero adapter centrally inherits tools for omitted/undefined placement, preserves explicit tools/title across seven native/tool states and rejects nine forwarding/policy/local-owner regressions", true);
}

function verifyHomeProjectsPresentationAdoption() {
  const source = read("src/components/admin/page-blocks/editors/HomeProjectsPlacementEditor.tsx");
  const removedHints = [
    "اترك أي حقل نصي فارغًا لاستخدام النص الافتراضي الحالي على الموقع.",
    "مثال: 1، 3، 4، 6، 10 — اتركه فارغًا لعرض كل المشاريع",
    "أدخل نص الزر ورابطه.",
    "خصص ظهور الزر وطريقة فتح رابطه ومحاذاته في الصفحة.",
    "حدد كيف يتم فتح الرابط.",
  ];
  const inspect = (text: string) => {
    const ast = pageCompositionAst(text), { attr, owned, inside } = ast;
    for (const name of ["AdminCard", "AdminFormControlHeader", "AdminFormField", "AdminFormGrid", "AdminFormListboxSelect", "AdminFormSwitch", "AdminTextFormatControls"]) assert.ok(ast.canonical(name, "/ui"));
    for (const name of ["ModuleEditorField", "ModuleEditorFieldGrid", "ModuleEditorSection", "ModuleEditorVisibilityAlignRow"]) assert.ok(ast.canonical(name, "/ModuleEditorPresentation"));
    assert.ok(ast.canonical("ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME", "/admin-ui-styles") && ast.canonical("adminFormFieldClassName", "/admin-ui-styles"));
    const has = (node: ts.JsxOpeningLikeElement, name: string) => node.attributes.properties.some(entry => ts.isJsxAttribute(entry) && entry.name.getText(ast.tree) === name);
    const named = (tag: string, name: string) => {
      const matches = owned(tag).filter(node => attr(node, "name") === JSON.stringify(name));
      assert.equal(matches.length, 1, name + " keeps one native binding");
      return matches[0]!;
    };
    const inFieldCard = (node: ts.Node) => owned("AdminCard").some(card => attr(card, "presentation") === '"field"' && inside(node, card.parent));
    const number = named("input", "projects_limit"), caption = named("input", "card_cta_label"), ctaLabel = named("input", "footer_cta_label");
    for (const [input, fieldProps] of [[number, { layout: '"inline-compact-control"', labelClassName: "{adminFormLabelClassName()}" }], [caption, { layout: '"inline"', labelClassName: "{adminFormLabelClassName()}" }], [ctaLabel, { layout: '"inline"', label: '"نص الزر"' }]] as const) {
      const field = owned("AdminFormField").find(node => inside(input, node.parent));
      assert.ok(field && inFieldCard(field) && has(field, "label"));
      for (const [key, expected] of Object.entries(fieldProps)) assert.equal(attr(field, key), expected);
      assert.ok(!owned("label").some(node => inside(input, node.parent)));
    }
    assert.deepEqual([attr(number, "type"), attr(number, "min"), attr(number, "dir"), attr(number, "defaultValue")], ['"number"', "{1}", '"ltr"', '{config.projectsLimit ?? ""}']);
    assert.equal(attr(caption, "defaultValue"), '{config.cardCtaLabel ?? "استكشف المشروع"}');
    assert.equal(attr(ctaLabel, "defaultValue"), '{config.footerCta?.label ?? ""}');
    assert.equal(attr(number, "className"), '{adminFormFieldClassName(ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME, "compact")}');
    assert.ok(!has(number, "placeholder") && !has(number, "aria-describedby"));
    assert.ok(removedHints.every(hint => !text.includes(hint)));
    assert.ok(has(caption, "required") && attr(caption, "className") === '{adminFormFieldClassName("field-sizing-content min-w-20", "compact")}');
    const [textGrid, ctaGrid, extraGrid] = owned("ModuleEditorFieldGrid");
    assert.ok(textGrid && ctaGrid && !extraGrid);
    for (const [grid, spans] of [[textGrid, ["{6}", "{6}", "{12}"]], [ctaGrid, ["{4}", "{8}"]]] as const) {
      assert.equal(attr(grid, "presentation"), '"plain"');
      assert.deepEqual(owned("ModuleEditorField").filter(node => inside(node, grid.parent)).map(node => attr(node, "span")), spans);
    }
    const textCards = owned("ModuleEditorVisibilityAlignRow");
    assert.deepEqual(textCards.map(node => attr(node, "showName")), ['"show_eyebrow"', '"show_title"', '"show_intro"']);
    assert.ok(textCards.every(node => inside(node, textGrid.parent) && attr(node, "cardPresentation") === undefined));
    const rich = named("AdminRichTextEditor", "intro");
    assert.ok(inside(rich, textCards[2]!.parent) && attr(rich, "toolbarMode") === '"none"' && attr(rich, "minHeight") === "{72}" && attr(rich, "defaultValue") === '{config.intro ?? ""}');
    const switchControl = owned("AdminFormSwitch")[0], alignment = owned("AdminTextFormatControls")[0];
    assert.ok(switchControl && inFieldCard(switchControl) && has(switchControl, "embedded") && attr(switchControl, "embeddedLayout") === '"inline"' && attr(switchControl, "value") === '"true"');
    assert.ok(alignment && inFieldCard(alignment) && has(alignment, "embedded") && attr(alignment, "density") === '"compact"');
    assert.deepEqual(owned("VisibilityToggle").map(node => [attr(node, "name"), attr(node, "defaultChecked")]), [['"show_project_location"', "{config.showProjectLocation !== false}"], ['"show_footer_cta"', "{config.showFooterCta !== false}"]]);
    assert.deepEqual(owned("AlignmentChoice").map(node => [attr(node, "name"), attr(node, "defaultValue")]), [['"card_cta_alignment"', "{cardCtaAlignment}"], ['"footer_cta_alignment"', "{buttonAlignment}"]]);
    const target = named("AdminFormListboxSelect", "footer_cta_open_target");
    assert.ok(inFieldCard(target) && inside(target, ctaGrid.parent) && attr(target, "layout") === '"inline"' && attr(target, "controlSize") === '"compact"');
    assert.match(attr(target, "defaultValue") ?? "", /config\.footerCta\?\.target === "_blank" \? "_blank" : "_self"/u);
    assert.match(attr(target, "options") ?? "", /\{ value: "_self", label: "نفس النافذة" \},\s*\{ value: "_blank", label: "نافذة جديدة" \}/u);
    const panels = owned("ModuleEditorSection").filter(node => inside(node, ctaGrid.parent));
    assert.equal(panels.length, 2);
    assert.ok(panels.every(node => attr(node, "presentation") === '"panel"'));
  };
  inspect(source);
  for (const [from, to] of [
    ["adminFormFieldClassName(ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME,", 'adminFormFieldClassName("",'],
    ...removedHints.map(hint => ['<ModuleEditorFieldGrid presentation="plain">', `<ModuleEditorFieldGrid presentation="plain"><p>${hint}</p>`] as const),
    ['presentation="plain"', 'presentation="aligned-fields"'],
    ['presentation="plain" className="items-stretch"', 'presentation="aligned-fields" className="items-stretch"'],
    ['<ModuleEditorVisibilityAlignRow', '<ModuleEditorVisibilityAlignRow cardPresentation="premium"'],
    ['embeddedLayout="inline"', 'embeddedLayout="stacked"'],
    ['controlSize="compact"', 'controlSize="default"'],
    ['<AdminFormField layout="inline" label="نص الزر">', '<AdminFormField layout="inline" label="">'],
  ] as const) {
    const changed = source.replace(from, to);
    assert.notEqual(changed, source);
    assert.throws(() => inspect(changed));
  }
  for (const [tab, title, icon] of [["content", "نصوص قسم المشاريع", "content"], ["projects", "إعدادات المشاريع", "settings"]] as const) {
    const metadata = getModuleEditorSectionMetadata("content", tab, "home-projects");
    assert.equal(metadata?.sectionHeadingAr, title);
    assert.equal(metadata?.icon, icon);
  }
  assert.equal(getModuleEditorSectionMetadata("content", "cta", "home-projects")?.sectionChrome, "implicit");
  check("Home Projects keeps native Fields, Text formatting, compact project and CTA controls and canonical headers; presentation regressions fail", true);
}

function hasProjectsFeaturedCompactControls(source: string) {
  const ast = pageCompositionAst(source);
  const choices = ast.owned("AdminFormListboxSelect");
  const selection = choices.find(choice => ast.attr(choice, "name") === '"selection_mode"');
  const inputs = ast.owned("input");
  const numbers = inputs.filter(input => ['"limit"', '"autoplay_ms"'].includes(ast.attr(input, "name") ?? ""));
  const usesCompactFieldClass = (input: ts.JsxOpeningLikeElement) => {
    const initializer = input.attributes.properties.find((attribute): attribute is ts.JsxAttribute =>
      ts.isJsxAttribute(attribute) && attribute.name.getText(ast.tree) === "className")?.initializer;
    const expression = initializer && ts.isJsxExpression(initializer) ? initializer.expression : undefined;
    if (!expression || !ts.isCallExpression(expression) || expression.expression.getText(ast.tree) !== "adminFormFieldClassName" || expression.arguments.length !== 2) return false;
    const size = expression.arguments[1];
    return size && ts.isStringLiteral(size) && size.text === "compact";
  };
  return Boolean(selection && ast.canonical("AdminFormListboxSelect", "/ui") && ast.attr(selection, "controlSize") === '"compact"' &&
    choices.filter(choice => ast.attr(choice, "controlSize") !== undefined).length === 1 && numbers.length === 2 &&
    new Set(numbers.map(input => ast.attr(input, "name"))).size === 2 && ast.canonical("adminFormFieldClassName", "/admin-ui-styles") &&
    numbers.every(input => ast.attr(input, "type") === '"number"' && usesCompactFieldClass(input)) &&
    numbers.some(input => ast.attr(input, "name") === '"limit"' && ast.attr(input, "placeholder") === undefined) &&
    inputs.filter(usesCompactFieldClass).length === 2 && ast.canonical("fieldClassName", "/page-blocks/admin-utils") &&
    ["title", "subtitle"].every(name => inputs.some(input => ast.attr(input, "name") === JSON.stringify(name) && ast.attr(input, "className") === '{fieldClassName("min-w-0")}')));
}

function hasProjectsListingAlignedPresentation(source: string) {
  const ast = pageCompositionAst(source);
  const [textGrid, ...otherTextGrids] = ast.owned("ModuleEditorFieldGrid");
  if (!["ModuleEditorSection", "ModuleEditorFieldGrid"].every(name => ast.canonical(name, "/ModuleEditorPresentation")) ||
      !["AdminCard", "AdminFormGrid", "AdminFormField", "AdminFormListboxSelect", "AdminFormSwitch"].every(name => ast.canonical(name, "/ui")) ||
      !["ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME", "adminFormFieldClassName", "adminFormLabelClassName"].every(name => ast.canonical(name, "/admin-ui-styles")) ||
      !["/AdminModuleTabs", "/ui"].some(suffix => ast.canonical("AdminModuleSectionHeader", suffix)) ||
      !textGrid || otherTextGrids.length !== 0 || ast.attr(textGrid, "presentation") !== '"plain"' || textGrid.attributes.properties.length !== 1 ||
      !["eyebrow", "title"].every(name => ast.owned("input").some(input => ast.attr(input, "name") === JSON.stringify(name) && ast.inside(input, textGrid.parent))) ||
      /إظهار أو إخفاء الحقول المعروضة حالياً داخل البطاقة فقط\./u.test(source) ||
      /يتحكّم في عنوان قسم القائمة فقط، وليس في بيانات المشروعات\./u.test(source.replace(/\s+/gu, " "))) return false;

  const names = [
    ["projects-listing-filters", "filters"],
    ["projects-listing-visible-filters", "filters"],
    ["projects-listing-presentation", "presentation"],
    ["projects-listing-interface", "presentation"],
  ] as const;
  const sections = ast.owned("ModuleEditorSection");
  const grids: ts.JsxOpeningLikeElement[] = [];
  for (const [id, tab] of names) {
    const matches = sections.filter(section => ast.attr(section, "id") === JSON.stringify(id));
    const [section] = matches;
    if (matches.length !== 1 || !section || ast.attr(section, "presentation") !== '"panel"' ||
        ["actions", "className", "description"].some(name => ast.attr(section, name) !== undefined) ||
        !ts.isJsxElement(section.parent) || !ts.isJsxFragment(section.parent.parent)) return false;
    let gate: ts.Node | undefined = section.parent;
    while (gate && !ts.isConditionalExpression(gate)) gate = gate.parent;
    if (!gate || !ts.isConditionalExpression(gate) || gate.condition.getText(ast.tree) !== `section === "all" || section === "${tab}"` ||
        !ast.inside(section, gate.whenTrue)) return false;

    const header = ast.owned("AdminModuleSectionHeader").find(candidate => ast.inside(candidate, section.attributes));
    if (id === "projects-listing-visible-filters" || id === "projects-listing-interface") {
      if (!header || ast.attr(header, "id") !== JSON.stringify(id) || !ast.attr(header, "sectionHeading") ||
          ast.attr(header, "icon") !== (tab === "filters" ? '"section"' : '"settings"') ||
          ast.attr(header, "sectionHeaderPresentation") !== '"premium"' ||
          ast.attr(section, "title") !== undefined) return false;
    } else if (!ast.attr(section, "title") && !header) return false;

    const sectionGrids = ast.owned("AdminFormGrid").filter(grid => ast.inside(grid, section.parent));
    const [grid] = sectionGrids;
    if (sectionGrids.length !== 1 || !grid || grid.parent.parent !== section.parent ||
        ast.attr(grid, "columns") !== "{3}" || grid.attributes.properties.length !== 1) return false;
    grids.push(grid);
  }

  const named = (tag: string, name: string, grid: ts.JsxOpeningLikeElement) =>
    ast.owned(tag).filter(node => ast.attr(node, "name") === JSON.stringify(name) && ast.inside(node, grid.parent));
  const [filters, visibleFilters, presentation, displayInterface] = grids as [ts.JsxOpeningLikeElement, ts.JsxOpeningLikeElement, ts.JsxOpeningLikeElement, ts.JsxOpeningLikeElement];
  const isFieldCard = (node: ts.JsxOpeningLikeElement) => {
    const card = ast.owned("AdminCard").find(candidate => ast.inside(node, candidate.parent));
    return card && ast.attr(card, "presentation") === '"field"' && ast.attr(card, "className") === '"self-start"';
  };
  const selectIn = (name: string, grid: ts.JsxOpeningLikeElement, defaultValue: string, options: string) => {
    const matches = named("AdminFormListboxSelect", name, grid), [choice] = matches;
    return matches.length === 1 && choice && isFieldCard(choice) && ast.attr(choice, "layout") === '"inline"' &&
      ast.attr(choice, "sizing") === '"full"' && ast.attr(choice, "controlSize") === '"compact"' &&
      ast.attr(choice, "labelClassName") === "{adminFormLabelClassName()}" && ast.attr(choice, "defaultValue") === defaultValue &&
      ast.attr(choice, "options")?.startsWith(options);
  };
  if (!selectIn("default_filter", filters, "{config.defaultFilter}", "{PROJECTS_HUB_FILTER_IDS.map(") ||
      !selectIn("default_view", presentation, "{config.defaultView}", "{PROJECTS_HUB_VIEW_MODES.map(")) return false;

  const [showFilterBar] = named("VisibilityToggle", "show_filter_bar", filters);
  const [defaultFilter] = named("AdminFormListboxSelect", "default_filter", filters);
  const [filterSwitch] = named("AdminFormSwitch", "visible_filters", visibleFilters);
  if (!showFilterBar || !defaultFilter || showFilterBar.pos >= defaultFilter.pos ||
      ast.attr(showFilterBar, "defaultChecked") !== "{config.showFilterBar !== false}" ||
      !filterSwitch || !isFieldCard(filterSwitch) || !visibleFilters.parent.getText(ast.tree).includes("PROJECTS_HUB_FILTER_IDS.map(") ||
      ast.attr(filterSwitch, "value") !== "{filter}" || ast.attr(filterSwitch, "defaultChecked") !== "{config.visibleFilters.includes(filter)}" ||
      ast.attr(filterSwitch, "embeddedLayout") !== '"inline"') return false;

  const [size] = named("input", "page_size", presentation);
  const [defaultView] = named("AdminFormListboxSelect", "default_view", presentation);
  const sizeField = size && ast.owned("AdminFormField").find(field => ast.inside(size, field.parent));
  if (!size || !defaultView || size.pos >= defaultView.pos || !sizeField || !isFieldCard(size) ||
      ast.attr(sizeField, "layout") !== '"inline-compact-control"' || ast.attr(sizeField, "labelClassName") !== "{adminFormLabelClassName()}" ||
      ast.attr(size, "type") !== '"number"' || ast.attr(size, "min") !== "{1}" || ast.attr(size, "max") !== "{48}" ||
      ast.attr(size, "defaultValue") !== "{config.pageSize}" || ast.attr(size, "dir") !== '"ltr"' ||
      ast.attr(size, "className") !== '{adminFormFieldClassName(ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME, "compact")}') return false;

  const switches = ast.owned("VisibilityToggle").filter(node => ast.inside(node, displayInterface.parent));
  return switches.length === 3 && [
    ["show_view_toggle", "{config.showViewToggle !== false}"],
    ["show_pagination", "{config.showPagination !== false}"],
    ["show_project_count", "{config.showProjectCount !== false}"],
  ].every(([name, value], index) => ast.attr(switches[index]!, "name") === JSON.stringify(name) && ast.attr(switches[index]!, "defaultChecked") === value);
}

async function verifyAdminModuleBatchControls() {
  const [form, runtime, card, headers, styles, switches, listbox, config, textConfig, utils, contract, textControls] = await Promise.all([
    jiti.import<typeof import("../src/components/admin/ui/AdminForm.tsx")>("../src/components/admin/ui/AdminForm.tsx"),
    jiti.import<typeof import("../src/components/admin/ui/AdminFormRuntime.tsx")>("../src/components/admin/ui/AdminFormRuntime.tsx"),
    jiti.import<typeof import("../src/components/admin/ui/AdminCard.tsx")>("../src/components/admin/ui/AdminCard.tsx"),
    jiti.import<typeof import("../src/components/admin/ui/AdminModuleTabs.tsx")>("../src/components/admin/ui/AdminModuleTabs.tsx"),
    jiti.import<typeof import("../src/lib/admin/admin-ui-styles.ts")>("../src/lib/admin/admin-ui-styles.ts"),
    jiti.import<typeof import("../src/components/admin/ui/AdminFormSwitch.tsx")>("../src/components/admin/ui/AdminFormSwitch.tsx"),
    jiti.import<typeof import("../src/components/admin/ui/AdminFormListboxSelect.tsx")>("../src/components/admin/ui/AdminFormListboxSelect.tsx"),
    jiti.import<typeof import("../src/lib/page-blocks/projects-hub-config.ts")>("../src/lib/page-blocks/projects-hub-config.ts"),
    jiti.import<typeof import("../src/lib/page-blocks/configs.ts")>("../src/lib/page-blocks/configs.ts"),
    jiti.import<typeof import("../src/lib/page-blocks/admin-utils.ts")>("../src/lib/page-blocks/admin-utils.ts"),
    jiti.import<typeof import("../src/lib/page-blocks/module-editor-presentation-contract.ts")>("../src/lib/page-blocks/module-editor-presentation-contract.ts"),
    jiti.import<typeof import("../src/components/admin/ui/AdminTextFormatControls.tsx")>("../src/components/admin/ui/AdminTextFormatControls.tsx"),
  ]);
  const compile = (source: string, dependencies: Record<string, unknown>) => {
    const tree = ts.createSourceFile("batch-editor.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    assert.equal(ts.transpileModule(source, { reportDiagnostics: true, compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 } }).diagnostics?.length ?? 0, 0);
    let executable = source;
    for (const node of tree.statements.filter(ts.isImportDeclaration).reverse()) executable = executable.slice(0, node.getStart(tree)) + executable.slice(node.end);
    const exported: Record<string, unknown> = {};
    const bindings = Object.entries(dependencies).filter(([name]) => name !== "default");
    new Function("exports", ...bindings.map(([name]) => name), ts.transpileModule(executable, { compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(exported, ...bindings.map(([, value]) => value));
    return exported;
  };
  const exportParameter = (source: string, exportName: string) => {
    const tree = ts.createSourceFile(`${exportName}.tsx`, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const declaration = tree.statements.find((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === exportName
      && Boolean(ts.getModifiers(node)?.some(modifier => modifier.kind === ts.SyntaxKind.ExportKeyword)));
    assert.ok(declaration?.parameters[0], `Missing exported parameter for ${exportName}`);
    return { tree, parameter: declaration.parameters[0] };
  };
  const sectionDefault = (source: string, exportName: string) => {
    const { tree, parameter } = exportParameter(source, exportName);
    assert.ok(ts.isObjectBindingPattern(parameter.name));
    const binding = parameter.name.elements.find(element => element.name.getText(tree) === "section");
    return binding?.getText(tree);
  };
  const owners: Record<string, unknown> = {
    React: { createElement, Fragment }, Children, useState, useCallback,
    ...form, ...runtime, ...styles, ...config, ...textConfig, ...utils, ...contract,
    AdminCard: card.default, AdminFormSwitch: switches.default, AdminFormListboxSelect: listbox.default,
    AdminModuleTabIcon: headers.AdminModuleTabIcon, AdminModuleSectionHeader: headers.AdminModuleSectionHeader,
    AdminFormControlHeader: headers.AdminFormControlHeader,
    AdminTextFormatControls: textControls.default,
  };
  const presentationSource = read("src/components/admin/page-blocks/ModuleEditorPresentation.tsx");
  const presentation = compile(presentationSource, owners);
  const VisibilityAlignRow = presentation.ModuleEditorVisibilityAlignRow as typeof import("../src/components/admin/page-blocks/ModuleEditorPresentation.tsx").ModuleEditorVisibilityAlignRow;
  const rowProps = {
    label: "نص الاختبار", className: "min-w-0", showName: "show_text", showDefault: true,
    boldName: "text_bold", boldDefault: true, alignmentName: "text_alignment", alignmentDefault: "right",
  } satisfies Parameters<typeof VisibilityAlignRow>[0];
  const rowInput = createElement("input", { name: "text", defaultValue: "قيمة محفوظة" });
  const defaultRow = renderToStaticMarkup(createElement(VisibilityAlignRow, rowProps, rowInput));
  const premiumRow = renderToStaticMarkup(createElement(VisibilityAlignRow, { ...rowProps, cardPresentation: "premium" }, rowInput));
  const fieldRow = renderToStaticMarkup(createElement(VisibilityAlignRow, { ...rowProps, cardPresentation: "field" }, rowInput));
  const openingCard = (presentation: "premium" | "field", className: string) => {
    const props = { presentation, className, children: null };
    return renderToStaticMarkup(createElement(card.default, props)).replace(/<\/section>$/u, "");
  };
  const premiumCard = openingCard("premium", "self-start p-3 min-w-0");
  const fieldCard = openingCard("field", "self-start min-w-0");
  assert.equal(defaultRow, fieldRow, "Omitted card presentation is exactly the explicit Field presentation");
  assert.ok(premiumRow.startsWith(premiumCard) && fieldRow.startsWith(fieldCard) && premiumCard !== fieldCard);
  const nativeInputs = (html: string) => {
    const rendered = pageCompositionAst(`<main>${html}</main>`);
    return rendered.owned("input").map(node => node.getText(rendered.tree));
  };
  assert.deepEqual(nativeInputs(fieldRow), nativeInputs(premiumRow), "Compact field geometry retains all native formatting, Switch and text inputs");
  assert.ok(premiumRow.includes('data-admin-form-switch-surface="compact"') && premiumRow.includes(">ظاهر</span>") && premiumRow.includes('class="space-y-2.5"'));
  assert.ok(fieldRow.includes('data-admin-form-switch-surface="embedded"') && fieldRow.includes('data-admin-form-switch-layout="inline"') && fieldRow.includes('class="space-y-2"'));
  assert.match(fieldRow, /<span class="sr-only">إظهار نص الاختبار<\/span>/u);
  const legacyDefault = presentationSource.replace('cardPresentation = "field"', 'cardPresentation = "premium"');
  assert.notEqual(legacyDefault, presentationSource);
  const LegacyRow = compile(legacyDefault, owners).ModuleEditorVisibilityAlignRow as typeof VisibilityAlignRow;
  assert.equal(renderToStaticMarkup(createElement(LegacyRow, rowProps, rowInput)), premiumRow);
  assert.notEqual(renderToStaticMarkup(createElement(LegacyRow, rowProps, rowInput)), defaultRow, "Restoring the former default changes the actual Field markup");
  for (const defaultChecked of [true, false]) {
    const switchProps = { name: "visibility", label: "اسم التبديل", embedded: true, embeddedLayout: "inline", defaultChecked, value: "true", uncheckedValue: "false" } as const;
    const visibleLabel = renderToStaticMarkup(createElement(switches.default, switchProps));
    const hiddenLabel = renderToStaticMarkup(createElement(switches.default, { ...switchProps, showLabel: false }));
    assert.equal(visibleLabel, renderToStaticMarkup(createElement(switches.default, { ...switchProps, showLabel: true })));
    assert.match(hiddenLabel, /<span class="sr-only">اسم التبديل<\/span>/u);
    assert.deepEqual(nativeInputs(hiddenLabel), nativeInputs(visibleLabel), "Hiding the label visually preserves the native checked/unchecked tuple");
  }
  check("Actual formatting row SSR defaults to Field, preserves the explicit Premium opt-out and keeps native payload parity", true);
  const RepeaterCard = presentation.ModuleEditorRepeaterCard as typeof import("../src/components/admin/page-blocks/ModuleEditorPresentation.tsx").ModuleEditorRepeaterCard;
  const repeaterProps = { title: "بطاقة الاختبار", children: createElement("input", { name: "original_card", defaultValue: "محفوظ" }) };
  const defaultCard = renderToStaticMarkup(createElement(RepeaterCard, repeaterProps));
  const stretchedCard = renderToStaticMarkup(createElement(RepeaterCard, { ...repeaterProps, stretch: true }));
  const naturalCard = renderToStaticMarkup(createElement(RepeaterCard, { ...repeaterProps, stretch: false }));
  const defaultOpeningEnd = defaultCard.indexOf(">"), naturalOpeningEnd = naturalCard.indexOf(">");
  assert.equal(defaultCard, stretchedCard, "Omitted RepeaterCard height retains the shared stretch default");
  assert.ok(defaultCard.slice(0, defaultOpeningEnd).includes("h-full p-3"));
  assert.ok(naturalCard.slice(0, naturalOpeningEnd).includes("self-start p-3"));
  assert.equal(defaultCard.slice(defaultOpeningEnd), naturalCard.slice(naturalOpeningEnd), "Natural height leaves the card content and native input unchanged");
  const cardsSource = read("src/components/admin/page-blocks/editors/AdminCardsItemsField.tsx");
  const universalNaturalHeight = cardsSource.replace('stretch={false}', 'stretch={true}');
  check("Cards uses natural height in its sole canonical Panel while shared RepeaterCard defaults and native content remain intact", hasCardsScopedNaturalHeight(cardsSource) && universalNaturalHeight !== cardsSource && !hasCardsScopedNaturalHeight(universalNaturalHeight));
  const fieldGrid = exportParameter(presentationSource, "ModuleEditorFieldGrid");
  assert.ok(fieldGrid.parameter.type && ts.isTypeLiteralNode(fieldGrid.parameter.type));
  const widthPort = fieldGrid.parameter.type.members.find(member => ts.isPropertySignature(member) && member.name.getText(fieldGrid.tree) === "columnWidths");
  assert.equal(widthPort?.getText(fieldGrid.tree), 'columnWidths?: React.ComponentProps<typeof AdminFormGrid>["columnWidths"];');
  const listingSource = read("src/components/admin/page-blocks/editors/ProjectsHubListingModuleEditor.tsx");
  assert.ok(hasProjectsListingAlignedPresentation(listingSource));
  for (const mutant of [
    listingSource.replace('id="projects-listing-visible-filters"', 'id="old-visible-filters"'),
    listingSource.replace('id="projects-listing-filters"', 'id="projects-listing-filters" actions={<span>Legacy summary</span>}'),
    listingSource.replace('sectionHeaderPresentation="premium"', 'sectionHeaderPresentation="default"'),
    listingSource.replace('<AdminFormGrid columns={3}>', '<AdminFormGrid columns={3} className="mt-4">'),
    listingSource.replace('controlSize="compact"', 'controlSize="default"'),
    listingSource.replace(/(<AdminCard presentation=)"field"(?= className="self-start">\s*<AdminFormListboxSelect)/u, '$1"premium"'),
    listingSource.replace('layout="inline-compact-control"', 'layout="stack"'),
    listingSource.replace('adminFormFieldClassName(ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME, "compact")', 'adminFormFieldClassName("", "compact")'),
    listingSource.replace('name="show_view_toggle"', 'name="show_pagination"'),
    listingSource.replace('name="visible_filters"', 'name="lost_visible_filters"'),
    listingSource.replace('id="projects-listing-interface"', 'id="projects-listing-interface" description="إظهار أو إخفاء الحقول المعروضة حالياً داخل البطاقة فقط."'),
    listingSource.replace('<ModuleEditorFieldGrid presentation="plain">', '<ModuleEditorFieldGrid>'),
    listingSource.replace('<ModuleEditorFieldGrid presentation="plain">', '<ModuleEditorFieldGrid presentation="plain"><p>يتحكّم في عنوان قسم القائمة فقط، وليس في بيانات المشروعات.</p>'),
  ]) {
    assert.notEqual(mutant, listingSource);
    assert.ok(!hasProjectsListingAlignedPresentation(mutant));
  }
  check("Projects Listing uses the shared plain Text grid and titled Filters/List Display sections with original native bindings; negatives reject header, grid, density, field and copy drift", true);
  const featuredSource = read("src/components/admin/page-blocks/editors/ProjectsHubFeaturedModuleEditor.tsx");
  for (const [source, names] of [[listingSource, ["show_eyebrow", "show_title"]], [featuredSource, ["show_title", "show_subtitle"]]] as const) {
    const usesTextFieldCards = (candidate: string) => {
      const ast = pageCompositionAst(candidate), rows = ast.owned("ModuleEditorVisibilityAlignRow");
      return ast.canonical("ModuleEditorVisibilityAlignRow", "/ModuleEditorPresentation") && rows.length === names.length &&
        rows.every((row, index) => ast.attr(row, "showName") === JSON.stringify(names[index]) && ast.attr(row, "cardPresentation") === undefined && ast.attr(row, "className") === undefined);
    };
    const legacy = source.replace("<ModuleEditorVisibilityAlignRow", '<ModuleEditorVisibilityAlignRow cardPresentation="premium"');
    assert.ok(usesTextFieldCards(source) && legacy !== source && !usesTextFieldCards(legacy));
  }
  check("Projects Listing and Featured Text use the shared compact card presentation without local geometry", true);
  check("Projects Featured presentation controls and ordinary text inherit canonical Compact while the labelled limit stays without a placeholder", hasProjectsFeaturedCompactControls(featuredSource));
  for (const mutant of [
    featuredSource.replace('controlSize="compact"', 'controlSize="default"'),
    featuredSource.replace('controlSize="compact"', ''),
    featuredSource.replace('name="limit"', 'name="limit" placeholder="فارغ = بدون حد"'),
    featuredSource.replace(/(adminFormFieldClassName\([^,\r\n]+), "compact"\)/u, '$1)'),
    featuredSource.replace('className={fieldClassName("min-w-0")}', 'className={fieldClassName("h-11 min-w-0")}'),
  ]) {
    assert.notEqual(mutant, featuredSource);
    assert.ok(!hasProjectsFeaturedCompactControls(mutant));
  }
  assert.equal(sectionDefault(listingSource, "ProjectsHubListingModuleEditor"), 'section = "all"');
  assert.equal(sectionDefault(featuredSource, "ProjectsHubFeaturedModuleEditor"), 'section = "all"');
  assert.ok(hasProjectsFeaturedPresentation(featuredSource));
  for (const mutant of [
    featuredSource.replace('title="إعدادات عرض المشروعات المميزة"', 'title="إعدادات عرض المشروعات المميزة" actions={<VisibilityToggle name="show_slider_dots" />}'),
    featuredSource.replace('layout="inline"', 'layout="stack"'),
    featuredSource.replace('name="selection_mode"', 'name="other_selection"'),
    featuredSource.replace('layout="inline-compact-control"', 'layout="inline"'),
    featuredSource.replace(/layout="inline-compact-control"(?![\s\S]*layout="inline-compact-control")/u, 'layout="inline"'),
    featuredSource.replace('presentation="plain"', 'presentation="aligned-fields"'),
    featuredSource.replace('adminFormFieldClassName(ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME, "compact")', 'adminFormFieldClassName("", "compact")'),
    featuredSource.replace('title="إعدادات عرض المشروعات المميزة">', 'title="إعدادات عرض المشروعات المميزة"><p>يتحكّم في عنوان قسم القائمة فقط، وليس في بيانات المشروعات.</p>'),
    featuredSource.replace(/(<ModuleEditorSection presentation="panel" title="إعدادات عرض المشروعات المميزة">\s*<AdminFormGrid columns=\{3\})>/u, '$1 fieldContainers>'),
    featuredSource.replace(/(<AdminCard presentation="field" className="self-start">\s*)(<AdminFormListboxSelect\b[\s\S]*?sizing="full"\s*\/>)\s*<\/AdminCard>/u, '$2'),
    featuredSource.replace('<AdminCard presentation="field"', '<AdminCard presentation="premium"'),
    featuredSource.replaceAll('className="self-start"', 'className="self-start p-3"'),
    featuredSource.replace('labelClassName={adminFormLabelClassName()}', 'labelClassName={adminFormLabelClassName({ textInset: true })}'),
    featuredSource.replace('embeddedLayout="inline"', 'embeddedLayout="stacked"'),
    featuredSource.replace(/(<VisibilityToggle\s+name="show_slider_dots"[\s\S]*?\/>)/u, '<div>$1</div>'),
  ]) {
    assert.notEqual(mutant, featuredSource);
    assert.ok(!hasProjectsFeaturedPresentation(mutant));
  }
  check("Projects Featured uses the shared Field Card and Project Data grid for all four settings with inline controls; negatives reject legacy density, local padding, missing card, inset, switch or layout drift", true);
  const sources = {
    listing: listingSource,
    featured: featuredSource,
  };
  const nativeValues = (html: string) => {
    const ast = pageCompositionAst("<main>" + html + "</main>");
    return ["input", "select", "textarea"].flatMap(name => ast.owned(name)).map(node => ({
      name: ast.attr(node, "name"), value: ast.attr(node, "value"), checked: ast.attr(node, "checked"),
      required: ast.attr(node, "required"), min: ast.attr(node, "min"), max: ast.attr(node, "max"), step: ast.attr(node, "step"),
      type: ast.attr(node, "type"), options: node.tagName.getText(ast.tree) === "select" ? node.parent.getText(ast.tree).match(/<option[^>]*>[\s\S]*?<\/option>/gu) : undefined,
    })).filter(node => node.name && node.name !== '"config_schema"').sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  };
  const collectionSource = read("src/components/admin/page-blocks/editors/CollectionModuleEditor.tsx");
  const collection = compile(collectionSource, { ...owners, ...presentation });
  const CollectionEditor = collection.default as React.ComponentType<import("../src/components/admin/page-blocks/editors/CollectionModuleEditor.tsx").CollectionModuleEditorProps<string, string, number, number>>;
  const CollectionFormatting = collection.CollectionModuleDisplayFormattingFields as typeof import("../src/components/admin/page-blocks/editors/CollectionModuleEditor.tsx").CollectionModuleDisplayFormattingFields;
  const display = textConfig.resolveCollectionModuleDisplayFormatting({ details: { visible: true, text: "النص المحفوظ", bold: true, alignment: "left" } });
  const collectionProps = {
    section: "configuration",
    selection: { name: "collection_type", label: "المجموعة", value: "news", options: [{ value: "news", label: "الأخبار" }, { value: "videos", label: "الفيديو" }] },
    presentation: { value: "list", options: [{ value: "list", label: "قائمة" }, { value: "grid", label: "شبكة" }] },
    display: {
      itemsPerRow: { value: 3, options: [{ value: 3, label: "3" }, { value: 4, label: "4" }], supportedPresentations: ["grid"] },
      itemLimit: { value: 12, options: [{ value: 6, label: "6" }, { value: 12, label: "12" }] },
      overrides: display,
    },
  } satisfies React.ComponentProps<typeof CollectionEditor>;
  const inspectCollection = (html: string, columns: 3 | 4, grid: boolean) => {
    const ast = pageCompositionAst("<main>" + html + "</main>");
    const grids = ast.owned("div").filter(node => ast.attr(node, "data-admin-form-grid") === '"plain"');
    assert.equal(grids.length, 1);
    assert.ok(ast.attr(grids[0]!, "class")?.includes(`xl:grid-cols-${columns}`));
    const names = ["collection_type", "presentation", ...(grid ? ["items_per_row"] : []), "item_limit"];
    const selects = ast.owned("select");
    assert.deepEqual(selects.map(node => ast.attr(node, "name")), names.map(name => JSON.stringify(name)));
    assert.deepEqual(selects.map(node => node.parent.getText(ast.tree).match(/<option value="([^"]+)" selected="">/u)?.[1]), ["news", grid ? "grid" : "list", ...(grid ? ["3"] : []), "12"]);
    const fallback = ast.owned("input").filter(node => ast.attr(node, "name") === '"items_per_row"');
    assert.equal(fallback.length, grid ? 0 : 1);
    if (!grid) assert.deepEqual([ast.attr(fallback[0]!, "type"), ast.attr(fallback[0]!, "value")], ['"hidden"', '"3"']);
    const triggers = ast.owned("button").filter(node => ast.attr(node, "role") === '"combobox"');
    assert.equal(triggers.length, names.length);
    assert.ok(triggers.every(node => ast.attr(node, "class")?.split(/\s+/u).includes(styles.ADMIN_FORM_CONTROL_HEIGHT_CLASS_NAMES.compact) && ast.attr(node, "aria-labelledby")));
    assert.equal(html.split(openingCard("field", "self-start")).length - 1, names.length);
    assert.equal(html.split('data-admin-form-listbox-layout="inline"').length - 1, names.length);
  };
  const list = renderToStaticMarkup(createElement(CollectionEditor, collectionProps));
  inspectCollection(list, 3, false);
  const mediaList = renderToStaticMarkup(createElement(CollectionEditor, { ...collectionProps, columnsWithoutItemsPerRow: 4 }));
  inspectCollection(mediaList, 4, false);
  assert.deepEqual(nativeValues(mediaList), nativeValues(list), "The consumer's retained tracks cannot change the native List payload");
  const gridProps = { ...collectionProps, presentation: { ...collectionProps.presentation, value: "grid" } };
  for (const columnsWithoutItemsPerRow of [undefined, 4] as const) {
    inspectCollection(renderToStaticMarkup(createElement(CollectionEditor, { ...gridProps, columnsWithoutItemsPerRow })), 4, true);
  }
  for (const mutant of [list.replace('xl:grid-cols-3', 'xl:grid-cols-4'), list.replace('data-admin-form-listbox-layout="inline"', 'data-admin-form-listbox-layout="stack"'), list.replace('name="items_per_row"', 'name="lost_row_count"')]) {
    assert.notEqual(mutant, list);
    assert.throws(() => inspectCollection(mutant, 3, false));
  }
  const formatting = renderToStaticMarkup(createElement(CollectionFormatting, { display }));
  assert.equal(formatting.split(openingCard("field", "self-start")).length - 1, 7);
  assert.equal(formatting.split('data-module-editor-control-mode="visibility-only"').length - 1, 1);
  assert.equal(formatting.split('data-admin-form-switch-layout="inline"').length - 1, 7);
  assert.deepEqual(nativeValues(formatting).filter(node => ['"details_text"', '"details_alignment"', '"details_bold"', '"show_details"'].includes(node.name ?? "")).map(node => [node.name, node.value]), [['"details_alignment"', '"left"'], ['"details_bold"', '"true"'], ['"details_text"', '"النص المحفوظ"'], ['"show_details"', '"true"']]);
  const formattingAst = pageCompositionAst(collectionSource);
  const imageRow = formattingAst.owned("ModuleEditorVisibilityAlignRow").filter(node => formattingAst.attr(node, "controlMode") === '"visibility-only"');
  assert.deepEqual(imageRow.map(node => formattingAst.attr(node, "showName")), ['"show_image_on_page"']);
  for (const [file, owner, tracks, formatterCount] of [
    ["src/components/admin/page-blocks/editors/TopicsListingModuleEditor.tsx", "/CollectionModuleEditor", undefined, 1],
    ["src/components/admin/page-blocks/MediaHubModuleEditClient.tsx", "/editors/CollectionModuleEditor", "{4}", 2],
  ] as const) {
    const source = read(file);
    const usesCollection = (candidate: string) => {
      const ast = pageCompositionAst(candidate);
      const editor = ast.owned("CollectionModuleEditor"), formatters = ast.owned("CollectionModuleDisplayFormattingFields");
      return ast.canonical("CollectionModuleEditor", owner) && ast.canonical("CollectionModuleDisplayFormattingFields", owner) &&
        editor.length === 1 && ast.attr(editor[0]!, "columnsWithoutItemsPerRow") === tracks && formatters.length === formatterCount &&
        [...editor, ...formatters].every(node => !node.attributes.properties.some(property => ts.isJsxAttribute(property) && property.name.getText(ast.tree) === "compact"));
    };
    assert.ok(usesCollection(source), `${file}: domain tracks are separate from the shared Compact presentation`);
    assert.ok(!usesCollection(source.replace("<CollectionModuleDisplayFormattingFields", "<CollectionModuleDisplayFormattingFields compact")));
    const wrongTracks = tracks ? source.replace("columnsWithoutItemsPerRow={4}", "") : source.replace("<CollectionModuleEditor", "<CollectionModuleEditor columnsWithoutItemsPerRow={4}");
    assert.ok(!usesCollection(wrongTracks));
  }
  check("Collection configuration and formatting render the canonical compact controls, preserve Topics/Media Grid and List tracks, and retain native selections and fallbacks", true);
  const client = read("src/components/admin/page-blocks/ContentModuleEditClient.tsx");
  const contentEditor = pageCompositionAst(client), genericMounts = contentEditor.owned("GenericContentModuleEditor");
  assert.ok(contentEditor.canonical("GenericContentModuleEditor", "/editors/GenericContentModuleEditor"));
  assert.equal(genericMounts.length, 1);
  assert.equal(contentEditor.attr(genericMounts[0]!, "compactTextCards"), '{block.slug === "track-intro"}');
  assert.equal(contentEditor.attr(genericMounts[0]!, "introPresentation"), "{isGenericIntro}");
  const genericSource = read("src/components/admin/page-blocks/editors/GenericContentModuleEditor.tsx");
  const genericAst = pageCompositionAst(genericSource);
  assert.ok(genericAst.canonical("adminFormTextareaClassName", "/admin-ui-styles"));
  assert.ok(genericAst.owned("ModuleEditorVisibilityAlignRow").every(node => genericAst.attr(node, "cardPresentation") === undefined));
  const GenericEditor = compile(genericSource, { ...owners, ...presentation }).default as typeof import("../src/components/admin/page-blocks/editors/GenericContentModuleEditor.tsx").default;
  const genericConfig = textConfig.asContentConfig({ eyebrow: "تمهيد", title: "عنوان", subtitle: "عنوان فرعي", body: "وصف محفوظ", showDescription: false, titleBold: false, subtitleAlignment: "left" });
  for (const introPresentation of [false, true]) {
    const props = { config: genericConfig, introPresentation };
    const standard = renderToStaticMarkup(createElement(GenericEditor, props));
    const compact = renderToStaticMarkup(createElement(GenericEditor, { ...props, compactTextCards: true }));
    assert.equal(standard, renderToStaticMarkup(createElement(GenericEditor, { ...props, compactTextCards: false })));
    assert.ok(standard.includes('data-admin-form-grid="aligned-fields"') && compact.includes('data-admin-form-grid="plain"'));
    assert.equal((standard.match(/self-start h-full/gu) ?? []).length, 4);
    assert.equal((standard.match(/data-admin-form-switch-surface="embedded"/gu) ?? []).length, 4);
    assert.equal((compact.match(/data-admin-form-switch-surface="embedded"/gu) ?? []).length, 4);
    assert.deepEqual(nativeValues(compact), nativeValues(standard));
    const bodyControl = introPresentation ? /<input\b[^>]*name="body"[^>]*\/>/u : /<textarea\b[^>]*name="body"[^>]*>[\s\S]*?<\/textarea>/u;
    const savedBody = standard.match(bodyControl)?.[0];
    const compactBody = compact.match(bodyControl)?.[0];
    assert.ok(savedBody && savedBody.includes("وصف محفوظ") && compactBody);
    if (introPresentation) {
      assert.equal(compactBody, savedBody, "The one-line Intro body keeps its exact native markup");
    } else {
      const classAttribute = / class="([^"]*)"/u;
      assert.equal(compactBody.replace(classAttribute, ""), savedBody.replace(classAttribute, ""), "Track preserves its native multiline value, accessible label and rows");
      assert.match(savedBody, /h-\[72px\] resize-none overflow-hidden leading-6/u);
      const compactClasses = compactBody.match(classAttribute)?.[1].split(/\s+/u) ?? [];
      const subtitleClasses = compact.match(/<input\b[^>]*name="subtitle"[^>]*\/>/u)?.[0].match(classAttribute)?.[1].split(/\s+/u) ?? [];
      const height = styles.ADMIN_FORM_CONTROL_HEIGHT_CLASS_NAMES.compact;
      assert.ok(subtitleClasses.includes(height) && [height, "field-sizing-fixed", "resize-y", "overflow-auto"].every(token => compactClasses.includes(token)));
      assert.ok(!compactClasses.includes("resize-none") && !compactClasses.includes("overflow-hidden"));
    }
  }
  check("Track Intro uses the subtitle height for its resizable multiline body while default and one-line Intro keep their native controls", true);
  for (const [family, source] of Object.entries(sources)) {
    const sections = family === "listing" ? ["content", "filters", "cards", "presentation"] : ["content", "cards", "presentation"];
    const cases = family === "listing"
      ? [config.asProjectsHubListingConfig({}), config.asProjectsHubListingConfig({ defaultView: "cards", defaultFilter: "residential", visibleFilters: ["residential"], pageSize: 48, showProjectImage: false, showPagination: false })]
      : [config.asProjectsHubFeaturedConfig({}), config.asProjectsHubFeaturedConfig({ title: "اسم عام مستقل", limit: 48, showProjectImage: false, showSliderDots: false, autoplayMs: 1000 })];
    const verifyEditor = (editorSource: string, value: unknown) => {
      const editor = compile(editorSource, { ...owners, ...presentation }).default as React.ComponentType<{ config: unknown; section?: string }>;
      const all = renderToStaticMarkup(createElement(editor, { config: value }));
      const bySection = sections.map(section => renderToStaticMarkup(createElement(editor, { config: value, section })));
      const split = bySection.join("");
      assert.deepEqual(nativeValues(split), nativeValues(all), family + " split tabs retain every native value/options/boundary exactly once");
      assert.ok(!split.includes('name="config_schema"'), "The existing parent remains the sole schema input owner");
      if (family === "listing") {
        assert.equal((split.match(/data-admin-form-listbox-layout="inline"/gu) ?? []).length, 2);
        for (const [tab, panelIds] of [
          ["filters", ["projects-listing-filters", "projects-listing-visible-filters"]],
          ["presentation", ["projects-listing-presentation", "projects-listing-interface"]],
        ] as const) {
          const html = bySection[sections.indexOf(tab)]!;
          assert.deepEqual(Array.from(html.matchAll(/data-admin-tab-section-heading="([^"]+)"/gu), match => match[1]), panelIds);
          assert.equal((html.match(/data-admin-tab-section-accent="premium"/gu) ?? []).length, panelIds.length);
        }
      } else {
        const settings = bySection[sections.indexOf("presentation")]!;
        assert.match(settings, /<option\b[^>]*value="featured_flag"[^>]*>Featured<\/option>/u);
        assert.equal((settings.match(/data-admin-form-listbox-layout="inline"/gu) ?? []).length, 1);
        assert.ok(settings.indexOf('name="autoplay_ms"') < settings.indexOf('name="show_slider_dots"'));
      }
      const fields = family === "listing" ? ["title", "default_filter", "show_project_image", "page_size"] : ["title", "show_project_image", "limit"];
      for (const [index, field] of fields.entries()) {
        const actual = bySection.map(html => nativeValues(html).some(input => input.name === JSON.stringify(field)));
        assert.deepEqual(actual, bySection.map((_, candidate) => candidate === index), `${family} preserves the native section for ${field}`);
      }
      if (family === "listing") {
        const text = bySection[sections.indexOf("content")]!;
        assert.equal((text.match(/data-admin-form-grid="plain"/gu) ?? []).length, 1, "Text renders one plain grid through the shared owner");
        assert.doesNotMatch(text, /يتحكّم في عنوان قسم القائمة فقط، وليس في بيانات المشروعات\./u);
      }
    };
    for (const value of cases) verifyEditor(source, value);
    for (const [before, after] of [
      ['section = "all"', 'section = "cards"'],
      ['section === "all" || section === "cards"', 'section === "all" || section === "content"'],
      ['name="show_project_image"', 'name="show_project_code"'],
    ]) {
      const mutant = source.replace(before, after);
      assert.notEqual(mutant, source);
      assert.throws(() => verifyEditor(mutant, cases[0]), /retain every native value|preserves the native section/u);
    }
    for (const section of sections) assert.ok(getModuleEditorSectionMetadata("content", section, `projects-hub-${family}`), family + ":" + section);
    assert.ok(client.includes(family === "listing" ? 'tabs={projectsListingTabs}' : 'tabs={projectsFeaturedTabs}'));
    assert.ok(client.includes(family === "listing" ? '["content", "filters", "cards", "presentation"] as const' : '["content", "cards", "presentation"] as const'));
    assert.equal((client.match(new RegExp(`<ProjectsHub${family === "listing" ? "Listing" : "Featured"}ModuleEditor`, "gu")) ?? []).length, 1, "One sectioned editor mount, without a parallel legacy branch");
  }
  check("Projects Listing and Featured use their distinct existing top-level Tabs; actual editor SSR preserves every native field, value, option and bound across default/persisted states", true);
  const single = read("src/components/admin/page-blocks/editors/AboutIntroSingleImageModuleEditor.tsx"), ast = pageCompositionAst(single);
  const image = ast.owned("AdminMediaImageField")[0], group = ast.owned("div").find(node => ast.attr(node, "role") === '"radiogroup"');
  assert.ok(image && group);
  const imagesCard = ast.owned("AdminCard").filter(node => ast.inside(image, node.parent) && ast.inside(group, node.parent));
  assert.equal(imagesCard.length, 1, "Image media and position controls belong to one actual Card");
  assert.ok(ast.owned("header").some(node => ast.inside(group, node.parent)), "Position controls remain in the image header");
  assert.ok(ast.owned("header").some(node => ast.inside(group, node.parent) && ast.attr(node, "className") === '"flex min-w-0 flex-wrap items-center gap-3"'), "Position controls stay beside image identity instead of the opposite Card edge");
  assert.ok(!single.includes("موضع الصورة (سطح المكتب)"));
  assert.ok(single.includes('name="image_position" value={imagePosition}') && single.includes('onClick={() => setImagePosition(option.value)}'));
  assert.ok(single.includes('name="image_main"') && single.includes('altName="image_main_alt"') && single.includes('browseFolder="images/about"'));
  check("The Single Image Card owns the original position radios and media fields together while preserving the native side, Alt and media bindings", true);
  const heroSource = read("src/components/admin/page-blocks/editors/ProjectsHubHeroModuleEditor.tsx");
  assert.ok(!heroSource.includes('title="مصدر الشرائح"'));
  assert.equal(getModuleEditorSectionMetadata("hero", "content", "projects-hub-hero")?.sectionHeadingAr, "مصدر شرائح المشروعات");
  assert.equal(getModuleEditorSectionMetadata("hero", "content", "projects-hub-hero")?.sectionDescriptionAr, null, "Approved Hero helper cleanup keeps the source heading without default description copy");
  for (const name of ["project_type", "limit", "autoplay_ms", "empty_state"]) assert.ok(heroSource.includes(`name="${name}"`));
  assert.ok(hasProjectsHeroSourceTab(client));
  const neutralHeroTab = client.replace(/(const heroPlatformTabs[\s\S]*?id: "content",)/u, '$1 contentSurface: "neutral" as const,');
  const widenedHeroTab = client.replace(/(const heroPlatformTabs[\s\S]*?id: "buttons",)/u, '$1 contentSurface: "neutral" as const,');
  assert.notEqual(neutralHeroTab, client);
  assert.notEqual(widenedHeroTab, client);
  assert.ok(!hasProjectsHeroSourceTab(neutralHeroTab));
  assert.ok(!hasProjectsHeroSourceTab(widenedHeroTab));
  assert.ok(hasProjectHeroFields(heroSource));
  for (const [original, replacement] of [
    ['presentation="plain"', 'presentation="aligned-fields"'],
    ['controlSize="compact"', 'controlSize="default"'],
    ['layout="inline"', 'layout="stack"'],
    ['inlineControlWidth="intrinsic"', ''],
    ['fieldSizing="content"', ''],
    ['fieldSizing="content"', 'fieldSizing="full"'],
    ['<HeroVisibilityAlignRow', '<HeroVisibilityAlignRow cardPresentation="premium"'],
    ['adminFormFieldClassName(ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME,', 'adminFormFieldClassName("",'],
  ] as const) {
    const mutant = heroSource.replace(original, replacement);
    assert.notEqual(mutant, heroSource);
    assert.ok(!hasProjectHeroFields(mutant));
  }
  const projectTypeCard = /<AdminCard presentation="field" className="self-start" sizing="content">\s*(<AdminFormListboxSelect\b[\s\S]*?\/>)\s*<\/AdminCard>/u;
  const unframedProjectType = heroSource.replace(projectTypeCard, "$1");
  const duplicatedProjectTypeCard = heroSource.replace(projectTypeCard, '<AdminCard presentation="field" className="self-start" sizing="content">$&</AdminCard>');
  const wrongProjectTypeCard = heroSource.replace('presentation="field"', 'presentation="premium"');
  const heroSourceAst = pageCompositionAst(heroSource);
  const sourceRow = heroSourceAst.owned("ModuleEditorFieldGrid")[0]!;
  const rowCards = heroSourceAst.owned("AdminCard").filter(node => heroSourceAst.inside(node, sourceRow.parent));
  assert.equal(rowCards.length, 3);
  const replaceRange = (node: ts.Node, text: string) => heroSource.slice(0, node.getStart(heroSourceAst.tree)) + text + heroSource.slice(node.end);
  const projectTypeCardSizingMutants = rowCards.map(card => {
    const sizing = card.attributes.properties.find((attribute): attribute is ts.JsxAttribute => ts.isJsxAttribute(attribute) && attribute.name.getText(heroSourceAst.tree) === "sizing");
    assert.ok(sizing);
    return replaceRange(sizing, "");
  });
  const emptyCard = heroSourceAst.owned("AdminCard").find(node => !heroSourceAst.inside(node, sourceRow.parent))!;
  projectTypeCardSizingMutants.push(replaceRange(emptyCard, emptyCard.getText(heroSourceAst.tree).replace(">", ' sizing="content">')));
  const rowFields = heroSourceAst.owned("ModuleEditorField").filter(node => heroSourceAst.inside(node, sourceRow.parent));
  assert.equal(rowFields.length, 3);
  const firstRowField = rowFields[0]!.parent, secondRowField = rowFields[1]!.parent;
  const swappedRowFields = heroSource.slice(0, firstRowField.getStart(heroSourceAst.tree)) + secondRowField.getText(heroSourceAst.tree) + heroSource.slice(firstRowField.end, secondRowField.getStart(heroSourceAst.tree)) + firstRowField.getText(heroSourceAst.tree) + heroSource.slice(secondRowField.end);
  const packedRowMutants = [
    heroSource.replace(' columnWidths={["content", "content", "content"]}', ""),
    replaceRange(emptyCard.parent, "").replace("</ModuleEditorFieldGrid>", `${emptyCard.parent.getText(heroSourceAst.tree)}</ModuleEditorFieldGrid>`),
    swappedRowFields,
  ];
  for (const mutant of [unframedProjectType, duplicatedProjectTypeCard, wrongProjectTypeCard, ...projectTypeCardSizingMutants, ...packedRowMutants]) {
    assert.notEqual(mutant, heroSource);
    assert.ok(!hasProjectHeroFields(mutant), "The project-type selector requires exactly one canonical Field Card despite retaining its inline/intrinsic ports");
  }
  const HeroRow = compile(read("src/app/admin/pages-blocks/blocks/hero/[id]/HeroVisibilityAlignRow.tsx"), { ...owners, ...presentation }).default;
  type ProjectHeroProps = { config: import("../src/lib/page-blocks/projects-hub-config.ts").ProjectsHubHeroModuleConfig };
  const renderProjectHero = (source: string, value: ProjectHeroProps["config"], Listbox = listbox.default, Card = card.default) => {
    const Editor = compile(source, { ...owners, ...presentation, HeroVisibilityAlignRow: HeroRow, AdminFormListboxSelect: Listbox, AdminCard: Card }).default as React.ComponentType<ProjectHeroProps>;
    return renderToStaticMarkup(createElement(Editor, { config: value }));
  };
  const projectTypeProjection = (html: string) => {
    const tree = pageCompositionAst(html);
    const select = tree.owned("select").find(node => tree.attr(node, "name") === '"project_type"');
    assert.ok(select, "The actual native project-type select must remain present");
    const field = tree.owned("div").find(node => tree.attr(node, "data-admin-form-listbox") !== undefined && tree.inside(select, node.parent));
    const slot = tree.owned("div").find(node => tree.attr(node, "data-admin-form-grid-item") !== undefined && tree.inside(select, node.parent));
    assert.ok(field && slot, "The actual canonical Listbox must remain in its original Grid slot");
    assert.equal(tree.attr(field, "data-admin-form-field-layout"), '"inline"');
    assert.equal(tree.attr(field, "data-admin-form-field-sizing"), '"content"', "The actual Listbox root must opt into natural packing independently of control sizing");
    const rootClasses = (tree.attr(field, "class") ?? "").replace(/^"|"$/gu, "").split(/\s+/u);
    assert.ok(rootClasses.includes("w-fit") && rootClasses.includes("max-w-full") && !rootClasses.includes("w-full"), "The shared field root must fit its caption/control contents and remain bounded by its unchanged Grid slot");
    assert.ok(field.parent.getText(tree.tree).includes("admin-inline-field:[--admin-inline-control-flex:0_1_auto]"), "The rendered Listbox must inherit its intrinsic control-width owner port");
    const cards = tree.owned("section").filter(node => tree.attr(node, "data-admin-form-card") !== undefined && tree.inside(select, node.parent) && tree.inside(node, slot.parent));
    assert.equal(cards.length, 1, "The project-type selector retains exactly one canonical Field Card in its original Grid slot");
    const card = cards[0]!;
    assert.equal(tree.attr(card, "data-admin-form-inline-frame"), '""', "The actual Card uses the shared field presentation");
    assert.equal(tree.attr(card, "data-admin-form-card-sizing"), '"content"', "The project-type Card independently opts into natural width at the shared Card owner");
    const cardClasses = (tree.attr(card, "class") ?? "").replace(/^"|"$/gu, "").split(/\s+/u);
    assert.ok(cardClasses.includes("self-start") && styles.ADMIN_FORM_FIELD_CARD_PADDING_CLASS_NAMES.self.split(/\s+/u).every(token => cardClasses.includes(token)), "The actual Card inherits its natural alignment and shared compact padding");
    assert.ok(cardClasses.includes("w-fit") && cardClasses.includes("max-w-full") && !cardClasses.includes("w-full"), "The actual Card packs its content without escaping the original Grid slot");
    const sourceGrid = tree.owned("div").find(node => tree.attr(node, "data-admin-form-grid") === '"plain"' && tree.attr(node, "style")?.includes("--admin-form-grid-column-1:max-content") && tree.inside(select, node.parent));
    assert.ok(sourceGrid, "The actual source row uses the shared content-track Grid capability");
    const gridClasses = (tree.attr(sourceGrid, "class") ?? "").replaceAll("&amp;", "&").replaceAll("&gt;", ">").replaceAll("&lt;", "<").replace(/^"|"$/gu, "").split(/\s+/u);
    for (const token of ["flex", "flex-wrap", "items-start", "justify-start", "gap-4", "[&>*]:flex-none", "[&>*]:max-w-full"]) assert.ok(gridClasses.includes(token), "The shared owner packs and bounds the three source tracks with its existing16px gap");
    assert.ok(!gridClasses.includes("grid") && !gridClasses.includes("xl:grid-cols-12") && !gridClasses.includes("w-full"));
    assert.equal(tree.attr(sourceGrid, "style"), JSON.stringify("--admin-form-grid-columns:max-content max-content max-content;--admin-form-grid-column-1:max-content;--admin-form-grid-column-2:max-content;--admin-form-grid-column-3:max-content"));
    const outerGrid = tree.owned("div").find(node => node !== sourceGrid && tree.attr(node, "data-admin-form-grid") === '"plain"' && tree.inside(sourceGrid, node.parent));
    assert.ok(outerGrid && ts.isJsxElement(outerGrid.parent));
    const outerClasses = (tree.attr(outerGrid, "class") ?? "").replace(/^"|"$/gu, "").split(/\s+/u);
    assert.ok(outerClasses.includes("grid-cols-1") && outerClasses.includes("gap-4"), "The multiline message retains its separate full-width outer row with the same shared16px rhythm");
    const outerChildren = tree.children(outerGrid.parent);
    assert.equal(outerChildren.length, 2);
    assert.equal(outerChildren[0], sourceGrid.parent);
    const sourceCards = tree.owned("section").filter(node => tree.attr(node, "data-admin-form-card") !== undefined && tree.inside(node, outerGrid.parent));
    assert.equal(sourceCards.length, 4);
    assert.deepEqual(sourceCards.map(node => tree.attr(node, "data-admin-form-card-sizing")), ['"content"', '"content"', '"content"', undefined], "All three ordinary source Cards pack naturally; the multiline Card retains its full-width contract");
    assert.ok(sourceCards.slice(0, 3).every(node => tree.inside(node, sourceGrid.parent) && ["w-fit", "max-w-full"].every(token => (tree.attr(node, "class") ?? "").replace(/^"|"$/gu, "").split(/\s+/u).includes(token))));
    const rowNames = [...tree.owned("select"), ...tree.owned("input")].filter(node => tree.attr(node, "name") && tree.inside(node, sourceGrid.parent)).sort((a, b) => a.pos - b.pos).map(node => tree.attr(node, "name"));
    assert.deepEqual(rowNames, ['"project_type"', '"limit"', '"autoplay_ms"']);
    const empty = tree.owned("textarea").find(node => tree.attr(node, "name") === '"empty_state"');
    assert.ok(empty && !tree.inside(empty, sourceGrid.parent) && tree.inside(empty, sourceCards[3]!.parent) && outerChildren[1] === sourceCards[3]!.parent);
    assert.ok(tree.owned("button").some(node => tree.inside(node, field.parent) && tree.attr(node, "role") === '"combobox"' && tree.attr(node, "class")?.includes(styles.ADMIN_FORM_CONTROL_HEIGHT_CLASS_NAMES.compact)), "The actual trigger retains the canonical compact 36px height token");
    const options = tree.owned("option").filter(node => tree.inside(node, select.parent));
    assert.deepEqual(options.map(node => tree.attr(node, "value")), ['""', '"residential"', '"commercial"', '"both"']);
  };
  const orderedProjectNative = (html: string) => {
    const ast = pageCompositionAst(html);
    return ["input", "select", "textarea"].flatMap(name => ast.owned(name)).filter(node => ast.attr(node, "name")).sort((a, b) => a.pos - b.pos).map(node => ({ name: ast.attr(node, "name"), value: ast.attr(node, "value"), type: ast.attr(node, "type"), checked: ast.attr(node, "checked"), required: ast.attr(node, "required"), min: ast.attr(node, "min"), max: ast.attr(node, "max"), step: ast.attr(node, "step"), options: node.tagName.getText(ast.tree) === "select" ? node.parent.getText(ast.tree) : undefined }));
  };
  for (const projectType of config.PROJECTS_HUB_HERO_PROJECT_TYPES) {
    const value = config.asProjectsHubHeroConfig({ projectType, limit: 11, autoplayMs: 6000, emptyState: "رسالة محفوظة" });
    const html = renderProjectHero(heroSource, value);
    projectTypeProjection(html);
    assert.deepEqual(orderedProjectNative(html), orderedProjectNative(renderProjectHero(unframedProjectType, value)), "The canonical Card preserves actual ordered native fields, all options and validation bounds");
  }
  const sampleHero = config.asProjectsHubHeroConfig({ projectType: "both" });
  const projectTypeSizingMutants = [heroSource.replace('fieldSizing="content"', ''), heroSource.replace('fieldSizing="content"', 'fieldSizing="full"')];
  const projectTypeConsumerMutants = [unframedProjectType, duplicatedProjectTypeCard, wrongProjectTypeCard, heroSource.replace('layout="inline"', 'layout="stack"'), heroSource.replace('inlineControlWidth="intrinsic"', ''), heroSource.replace('controlSize="compact"', 'controlSize="default"'), heroSource.replace('name="project_type"', 'name="lost_project_type"'), heroSource.replace('value: type,', 'value: "lost_option",'), ...projectTypeSizingMutants, ...projectTypeCardSizingMutants, ...packedRowMutants];
  for (const mutant of projectTypeConsumerMutants) {
    assert.notEqual(mutant, heroSource);
    const html = renderProjectHero(mutant, sampleHero);
    assert.throws(() => projectTypeProjection(html), "Actual rendered projection rejects frame, layout, root/control sizing, density, native-name and option regressions even when shared imports remain");
    if ([...projectTypeSizingMutants, ...projectTypeCardSizingMutants].includes(mutant)) assert.deepEqual(orderedProjectNative(html), orderedProjectNative(renderProjectHero(heroSource, sampleHero)), "Root-sizing regressions are rejected even while intrinsic control sizing and all native values remain unchanged");
  }
  assert.deepEqual(orderedProjectNative(renderProjectHero(heroSource, sampleHero)), orderedProjectNative(renderProjectHero(packedRowMutants[0]!, sampleHero)), "Packing the same three source fields preserves every ordered native value, option and validation bound");
  const cardOwnerSource = read("src/components/admin/ui/AdminCard.tsx");
  const compileProjectCardOwner = (source: string) => compile(source, owners).default as typeof card.default;
  const previousCardFixture = readFileSync(resolve(ROOT, "scripts/fixtures/admin-card-before-intrinsic-sizing.txt"));
  assert.equal(createHash("sha256").update(previousCardFixture).digest("hex"),
    "f71a3f90438a2e9aa84fc6ea72453ed970aed24cc631086f3bf78f8b45bdae96");
  const previousCard = compileProjectCardOwner(normalizeVerificationText(previousCardFixture.toString("utf8")));
  let unchangedCardOutputs = 0;
  for (const presentation of [undefined, "default", "premium", "field"] as const) for (const interactive of [undefined, false, true]) for (const contentAlignment of [undefined, "center"] as const) {
    const props = { id: "card-default-parity", className: "existing-consumer-class", children: createElement("input", { name: "card_native", defaultValue: "نص محفوظ", required: true }),
      ...(presentation === undefined ? {} : { presentation }), ...(interactive === undefined ? {} : { interactive }), ...(contentAlignment === undefined ? {} : { contentAlignment }) } satisfies Parameters<typeof card.default>[0];
    const before = renderToStaticMarkup(createElement(previousCard, props));
    for (const current of [props, { ...props, sizing: undefined }]) {
      const after = renderToStaticMarkup(createElement(card.default, current));
      assert.equal(after, before, "Omitted/undefined Card sizing preserves exact frozen default DOM, padding, interactivity, alignment and native child output");
      assert.ok(!after.includes("data-admin-form-card-sizing="));
      unchangedCardOutputs += 1;
    }
  }
  for (const replacement of ['sizing === "content" ? " w-full max-w-full" : ""', 'sizing === "content" ? " w-fit" : ""']) {
    const mutant = cardOwnerSource.replace('sizing === "content" ? " w-fit max-w-full" : ""', replacement);
    assert.notEqual(mutant, cardOwnerSource);
    const html = renderProjectHero(heroSource, sampleHero, listbox.default, compileProjectCardOwner(mutant));
    assert.deepEqual(orderedProjectNative(html), orderedProjectNative(renderProjectHero(heroSource, sampleHero)), "The actual Card owner sizing mutant preserves every native value and option");
    assert.throws(() => projectTypeProjection(html), "The actual Card owner cannot restore full-width sizing or remove its responsive bound");
  }
  const [reactHooks, primitiveListbox] = await Promise.all([import("react"), jiti.import<typeof import("../src/components/admin/ui/AdminListboxSelect.tsx")>("../src/components/admin/ui/AdminListboxSelect.tsx")]);
  const listboxOwnerSource = read("src/components/admin/ui/AdminFormListboxSelect.tsx");
  const compileProjectListboxOwner = (source: string, intrinsicToken = styles.ADMIN_FORM_INLINE_INTRINSIC_LISTBOX_CLASS_NAME) => compile(source, { ...owners, useEffect: reactHooks.useEffect, useId: reactHooks.useId, useRef: reactHooks.useRef, AdminListboxSelect: primitiveListbox.default, ADMIN_FORM_INLINE_INTRINSIC_LISTBOX_CLASS_NAME: intrinsicToken }).default as typeof listbox.default;
  for (const replacement of ['contentSizedField ? "w-full max-w-full" : ""', 'contentSizedField ? "w-fit" : ""']) {
    const mutant = listboxOwnerSource.replace('contentSizedField ? "w-fit max-w-full" : ""', replacement);
    assert.notEqual(mutant, listboxOwnerSource);
    const html = renderProjectHero(heroSource, sampleHero, compileProjectListboxOwner(mutant));
    assert.deepEqual(orderedProjectNative(html), orderedProjectNative(renderProjectHero(heroSource, sampleHero)), "The actual owner root-sizing mutation preserves native fields and options");
    assert.throws(() => projectTypeProjection(html), "The actual owner cannot restore a full-width field root or remove its responsive bound while preserving the intrinsic trigger token");
  }
  const propagatedIntrinsicToken = styles.ADMIN_FORM_INLINE_INTRINSIC_LISTBOX_CLASS_NAME.replace("0_1_auto", "0_1_9rem");
  assert.notEqual(propagatedIntrinsicToken, styles.ADMIN_FORM_INLINE_INTRINSIC_LISTBOX_CLASS_NAME);
  const PropagatedListbox = compileProjectListboxOwner(listboxOwnerSource, propagatedIntrinsicToken);
  const propagatedHero = renderProjectHero(heroSource, sampleHero, PropagatedListbox);
  assert.ok(propagatedHero.includes("admin-inline-field:[--admin-inline-control-flex:0_1_9rem]"));
  assert.deepEqual(orderedProjectNative(propagatedHero), orderedProjectNative(renderProjectHero(heroSource, sampleHero)), "One isolated owner-token change reaches the unmodified Hero consumer without changing its payload");
  const PropagatedCollection = compile(collectionSource, { ...owners, ...presentation, AdminFormListboxSelect: PropagatedListbox }).default as typeof CollectionEditor;
  const propagatedCollection = renderToStaticMarkup(createElement(PropagatedCollection, collectionProps));
  assert.ok(propagatedCollection.includes("admin-inline-field:[--admin-inline-control-flex:0_1_9rem]"), "The same intrinsic owner token reaches the existing Collection consumer without editing either consumer");
  assert.deepEqual(nativeValues(propagatedCollection), nativeValues(renderToStaticMarkup(createElement(CollectionEditor, collectionProps))));
  check(`Projects Hero packs its three natural compact Field Cards through the shared content-track Grid and keeps the multiline row separate; ${projectTypeConsumerMutants.length} consumer and four actual-owner output mutants are rejected, ${unchangedCardOutputs} frozen default Card outputs are unchanged, and one owner token propagates to Hero and Collection with native parity`, true);
  for (const [slug, metadata] of Object.entries(SLOT_MODULE_SLUG_METADATA)) {
    for (const name of ["  Saved Admin Name  ", "Updated Admin Name"]) assert.equal(getModuleEditorHeaderMetadata("content", slug, name)?.titleAr, name.trim());
    for (const name of ["", "  ", undefined, null]) assert.equal(getModuleEditorHeaderMetadata("content", slug, name)?.titleAr, metadata.labelAr);
    assert.equal(getModuleEditorHeaderMetadata("content", slug, "Saved")?.descriptionAr, metadata.descriptionAr);
  }
  for (const kind of Object.keys(MODULE_KIND_METADATA)) assert.equal(getModuleEditorHeaderMetadata(kind, undefined, "  Saved Name  ")?.titleAr, "Saved Name");
  assert.equal(getModuleEditorHeaderMetadata("unknown", undefined, "Name"), null);
  assert.ok(client.includes('entityName={block.name}') && client.includes('name={block.name}'));
  check("Every registered Module Header resolves saved and renamed administrative identity through the shared owner, retaining metadata fallback, descriptions and the public title contract", true);
  assert.deepEqual(styles.ADMIN_FORM_IDENTITY_COLUMN_WIDTHS, { nameStatus: [360, 160], nameSelectionStatus: [360, 180, 160] });
  // React's variadic child replaces this typed placeholder; the Product's required child contract stays intact.
  const wideItemProps = { span: 6, children: null } satisfies Parameters<typeof runtime.AdminFormGridItem>[0];
  const selectionItemProps = { span: 4, children: null } satisfies Parameters<typeof runtime.AdminFormGridItem>[0];
  const widthChildren = [
    createElement(runtime.AdminFormGridItem, { ...wideItemProps, key: "name" }, createElement("input", { name: "identity_name", defaultValue: "اسم محفوظ", required: true })),
    createElement(runtime.AdminFormGridItem, { ...selectionItemProps, key: "choice" }, createElement("select", { name: "identity_choice", defaultValue: "saved" }, createElement("option", { value: "saved" }, "محفوظ"))),
    createElement(runtime.AdminFormGridItem, { ...wideItemProps, key: "status" }, createElement("input", { name: "identity_status", type: "checkbox", defaultChecked: true, value: "published" })),
  ];
  type IdentityGrid = typeof runtime.AdminFormGrid;
  const assertWidthPort = (Grid: IdentityGrid) => {
    for (const widths of [styles.ADMIN_FORM_IDENTITY_COLUMN_WIDTHS.nameStatus, styles.ADMIN_FORM_IDENTITY_COLUMN_WIDTHS.nameSelectionStatus]) {
      const children = widths.length === 2 ? [widthChildren[0], widthChildren[2]] : widthChildren;
      const plain = renderToStaticMarkup(createElement(Grid, { columns: 12, presentation: "aligned-fields" } as Parameters<IdentityGrid>[0], children));
      const html = renderToStaticMarkup(createElement(Grid, { columns: 12, columnWidths: widths, presentation: "aligned-fields" } as Parameters<IdentityGrid>[0], children));
      const ast = pageCompositionAst("<main>" + html + "</main>"), grids = ast.owned("div").filter(node => ast.attr(node, "data-admin-form-grid") !== undefined);
      assert.equal(grids.length, 1);
      const grid = grids[0], classes = (ast.attr(grid, "class") ?? "").replaceAll("&amp;", "&").replaceAll("&gt;", ">").replaceAll("&lt;", "<");
      const classTokens = new Set(classes.replace(/^"|"$/gu, "").split(/\s+/u));
      assert.ok(html.startsWith('<div class="@container/admin-form-grid min-w-0">'), "Only the opt-in width path adds its actual query container");
      assert.equal(ast.attr(grid, "style"), JSON.stringify(["--admin-form-grid-columns:" + widths.map(width => `minmax(0,${width}px)`).join(" "), ...widths.map((width, index) => `--admin-form-grid-column-${index + 1}:${width}px`)].join(";")));
      assert.ok(classTokens.has("@min-[48rem]/admin-form-grid:grid-cols-[var(--admin-form-grid-columns)]") && classTokens.has("grid-cols-1") && classTokens.has("gap-4"));
      assert.ok(!classTokens.has("xl:grid-cols-12") && !classes.includes("1fr") && classTokens.has("[&>[data-admin-form-grid-item]]:col-span-1"), "Fixed rows cannot retain a competing equal-fill grid or multi-column item span");
      for (let index = 1; index <= widths.length; index++) assert.ok(classTokens.has(`[&>:nth-child(${index})]:w-full`) && classTokens.has(`[&>:nth-child(${index})]:max-w-[min(100%,var(--admin-form-grid-column-${index}))]`), "Each control is capped at the lesser of its approved width and actual container");
      assert.deepEqual(nativeValues(html), nativeValues(plain), "Width composition preserves every native name/value/required/selected/checked binding");
    }
    for (const [columns, expected] of [[2, "md:grid-cols-2"], [3, "md:grid-cols-3"], [4, "xl:grid-cols-4"], [12, "xl:grid-cols-12"]] as const) {
      const html = renderToStaticMarkup(createElement(Grid, { columns, presentation: "aligned-fields" } as Parameters<IdentityGrid>[0], widthChildren));
      assert.ok(html.startsWith('<div data-admin-form-grid="aligned-fields"') && html.includes(expected));
      assert.ok(!html.includes("@container/admin-form-grid") && !html.includes("--admin-form-grid-column") && !html.includes("[&amp;&gt;[data-admin-form-grid-item]]:col-span-1"), "Omitted width callers preserve their original root, responsive columns and item spans");
    }
    const ratio = renderToStaticMarkup(createElement(Grid, { columns: 2, columnRatio: "3:2", presentation: "equal-height-columns" } as Parameters<IdentityGrid>[0], widthChildren));
    assert.ok(ratio.includes("md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]") && !ratio.includes("@container/admin-form-grid"));
  };
  assertWidthPort(runtime.AdminFormGrid);
  const gridSource = read("src/components/admin/ui/AdminFormRuntime.tsx"), gridTree = ts.createSourceFile("AdminFormRuntime.tsx", gridSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const gridDeclaration = gridTree.statements.find((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === "AdminFormGrid"); assert.ok(gridDeclaration);
  const gridFunction = gridDeclaration.getText(gridTree).replace(/^export\s+/u, "");
  const compileGrid = (source: string) => new Function("React", "ADMIN_FORM_FIELD_CARD_PADDING_CLASS_NAMES", ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 } }).outputText + "\nreturn AdminFormGrid;")({ createElement, Fragment }, styles.ADMIN_FORM_FIELD_CARD_PADDING_CLASS_NAMES) as IdentityGrid;
  assertWidthPort(compileGrid(gridFunction));
  for (const [from, to] of [
    ['`minmax(0,${width}px)`', '"minmax(0,1fr)"'],
    ["@min-[48rem]/admin-form-grid", "@min-[80rem]/admin-form-grid"],
    ["@container/admin-form-grid min-w-0", "min-w-0"],
    ["[&>[data-admin-form-grid-item]]:col-span-1", "[&>[data-admin-form-grid-item]]:col-span-12"],
    ["max-w-[min(100%,var(--admin-form-grid-column-1))]", "max-w-[var(--admin-form-grid-column-1)]"],
    ["style={columnWidthStyle}", "style={undefined}"],
  ]) {
    const mutant = gridFunction.replace(from, to); assert.notEqual(mutant, gridFunction);
    assert.throws(() => assertWidthPort(compileGrid(mutant)), `Effective width regression must be rejected: ${from} -> ${to}`);
  }
  const Identity = presentation.ModuleEditorIdentitySection as typeof import("../src/components/admin/page-blocks/ModuleEditorPresentation.tsx").ModuleEditorIdentitySection;
  const assertFieldGridForwarding = (source: string) => {
    const FieldGrid = compile(source, owners).ModuleEditorFieldGrid as typeof import("../src/components/admin/page-blocks/ModuleEditorPresentation.tsx").ModuleEditorFieldGrid;
    const child = createElement("input", { name: "identity_port", defaultValue: "retained" });
    const fieldProps = { children: null } satisfies Parameters<typeof FieldGrid>[0];
    const defaultHtml = renderToStaticMarkup(createElement(FieldGrid, fieldProps, child));
    const plainHtml = renderToStaticMarkup(createElement(FieldGrid, { ...fieldProps, presentation: "plain" }, child));
    assert.ok(defaultHtml.includes('data-admin-form-grid="aligned-fields"'), "ModuleEditorFieldGrid keeps aligned fields as its default");
    assert.ok(plainHtml.includes('data-admin-form-grid="plain"'), "ModuleEditorFieldGrid must forward its plain presentation opt-in");
    assert.deepEqual(nativeValues(plainHtml), nativeValues(defaultHtml));
    for (const columnWidths of [styles.ADMIN_FORM_IDENTITY_COLUMN_WIDTHS.nameStatus, styles.ADMIN_FORM_IDENTITY_COLUMN_WIDTHS.nameSelectionStatus]) {
      const html = renderToStaticMarkup(createElement(FieldGrid, { ...fieldProps, columnWidths }, child));
      assert.ok(html.includes(columnWidths.map(width => `minmax(0,${width}px)`).join(" ")), "ModuleEditorFieldGrid must forward its width port to the actual Grid");
      assert.deepEqual(nativeValues(html), nativeValues(defaultHtml));
    }
    assert.ok(!defaultHtml.includes("--admin-form-grid-columns"), "ModuleEditorFieldGrid keeps the omitted port on the shared default");
  };
  assertFieldGridForwarding(presentationSource);
  const detachedWidths = presentationSource.replace("columnWidths={columnWidths}", "columnWidths={undefined}");
  assert.notEqual(detachedWidths, presentationSource);
  assert.throws(() => assertFieldGridForwarding(detachedWidths), /must forward its width port/u);
  const detachedPresentation = presentationSource.replace('presentation={presentation} columnWidths={columnWidths}', 'presentation="aligned-fields" columnWidths={columnWidths}');
  assert.notEqual(detachedPresentation, presentationSource);
  assert.throws(() => assertFieldGridForwarding(detachedPresentation), /must forward its plain presentation opt-in/u);
  for (const withSelection of [false, true]) {
    const html = renderToStaticMarkup(createElement(Identity, { name: "اسم الهوية المحفوظ", status: "published", inputClassName: "native-identity" }, withSelection ? createElement("select", { name: "identity_variant", defaultValue: "retained" }, createElement("option", { value: "retained" }, "نمط محفوظ")) : undefined));
    const ast = pageCompositionAst("<main>" + html + "</main>"), grid = ast.owned("div").find(node => ast.attr(node, "data-admin-form-grid") === '"aligned-fields"'); assert.ok(grid);
    const widths = withSelection ? styles.ADMIN_FORM_IDENTITY_COLUMN_WIDTHS.nameSelectionStatus : styles.ADMIN_FORM_IDENTITY_COLUMN_WIDTHS.nameStatus;
    assert.ok(ast.attr(grid, "style")?.includes(widths.map(width => `minmax(0,${width}px)`).join(" ")));
    const native = nativeValues(html); assert.ok(native.some(value => value.name === '"name"' && value.value === '"اسم الهوية المحفوظ"' && value.required !== undefined));
    assert.equal(native.filter(value => value.name === '"identity_variant"').length, withSelection ? 1 : 0);
    assert.ok(native.some(value => value.name === '"status"'), "Publication retains the original native switch owner");
  }
  check("Actual shared identity A/B SSR selects360/160 and360/180/160 through the bounded48rem Grid port, preserving generic defaults/native payloads and rejecting six effective layout regressions", true);
  await verifyFormAdoptionRows();
}

async function verifyFormAdoptionRows() {
  const [manifest, moduleTypes] = await Promise.all([
    jiti.import<typeof import("../src/lib/admin/form-system/adoption-manifest.ts")>("../src/lib/admin/form-system/adoption-manifest.ts"),
    jiti.import<typeof import("../src/lib/page-blocks/types.ts")>("../src/lib/page-blocks/types.ts"),
  ]);
  const sourceHeaderRequirement = (source: string) => {
    const tree = ts.createSourceFile("form-adoption-manifest.ts", source, ts.ScriptTarget.Latest, true);
    const moduleEntry = tree.statements.find((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === "blockEditorAdoptionEntry");
    assert.ok(moduleEntry?.body);
    let headerTarget: ts.PropertyAssignment | undefined;
    function visit(node: ts.Node) {
      if (ts.isPropertyAssignment(node) && node.name.getText(tree) === "target" && ts.isStringLiteral(node.initializer) && node.initializer.text === "moduleContextHeaderLayout") {
        assert.equal(headerTarget, undefined, "The generator has one Header layout requirement");
        headerTarget = node;
      }
      ts.forEachChild(node, visit);
    }
    visit(moduleEntry.body);
    return headerTarget?.getText(tree);
  };
  assert.equal(sourceHeaderRequirement(read("src/lib/admin/form-system/adoption-manifest.ts")), 'target: "moduleContextHeaderLayout"');

  const entries: readonly AdminFormAdoptionEntry[] = manifest.ADMIN_FORM_SYSTEM_ADOPTION_MANIFEST;
  const assertUniquePresentationTargets = (actual: readonly AdminFormAdoptionEntry[]) => {
    for (const { id, presentationContract } of actual) {
      if (!presentationContract) continue;
      const seen = new Set<string>();
      for (const { target } of presentationContract.requirements) {
        assert.ok(!seen.has(target), `${id}/${presentationContract.scope}: duplicate presentation target ${target}`);
        seen.add(target);
      }
    }
  };
  assertUniquePresentationTargets(entries);
  const contentEntry = entries.find(entry => entry.id === "block-template-content-editor");
  assert.ok(contentEntry?.presentationContract);
  const compactControls = contentEntry.presentationContract.requirements.find(row => row.target === "projectsFeaturedCompactControls");
  assert.ok(compactControls, "Content retains the approved compact controls requirement");
  const duplicate = {
    ...contentEntry,
    presentationContract: {
      ...contentEntry.presentationContract,
      requirements: [...contentEntry.presentationContract.requirements, { ...compactControls }],
    },
  };
  assert.throws(() => assertUniquePresentationTargets(entries.map(entry => entry === contentEntry ? duplicate : entry)),
    /block-template-content-editor\/[^:]+: duplicate presentation target projectsFeaturedCompactControls/u);
  const sharedTarget = "moduleIdentity";
  const independentContracts = entries.filter(entry => entry.presentationContract?.requirements.some(row => row.target === sharedTarget));
  assert.ok(independentContracts.length > 1, "Independent editor contracts legitimately reuse the moduleIdentity target");
  assert.doesNotThrow(() => assertUniquePresentationTargets(independentContracts));
  check("Form presentation targets are unique per contract; duplicate Content controls are rejected and independent reuse is accepted", true);

  const presentation = "src/components/admin/page-blocks/ModuleEditorPresentation.tsx";
  const grid = "src/components/admin/ui/AdminFormRuntime.tsx";
  const visibilityFieldTarget = "moduleVisibilityFieldCardDefault";
  const collectionControlsTarget = "collectionCanonicalCompactControls";
  const collectionOwner = "src/components/admin/page-blocks/editors/CollectionModuleEditor.tsx";
  const canonicalPropagation = "canonicalFieldOwnerPropagation";
  const compactGeometry = "compactCanonicalFieldGeometry";
  const assertRows = (actual: readonly AdminFormAdoptionEntry[]) => {
    const row = (id: string, target: string) => {
      const matches = actual.filter(entry => entry.id === id).flatMap(entry => entry.presentationContract?.requirements ?? []).filter(requirement => requirement.target === target);
      assert.equal(matches.length, 1, `${id}/${target} must resolve one manifest requirement`);
      return matches[0];
    };
    const required = (id: string, target: string, sourceFile: string, exportName: string) => {
      const actualRow = row(id, target);
      assert.equal(actualRow.requirement, "required", `${id}/${target} must remain required`);
      assert.deepEqual(actualRow.owner, { sourceFile, exportName }, `${id}/${target} must retain its canonical owner`);
      return actualRow;
    };
    for (const kind of moduleTypes.PAGE_MODULE_KINDS) {
      const id = `block-template-${kind}-editor`;
      required(id, "moduleContextHeaderLayout", presentation, "ModuleEditorHeader");
      required(id, "moduleIdentity", presentation, "ModuleEditorIdentitySection");
      required(id, "moduleTabsAndHeaders", presentation, "ModuleEditorTabs");
      required(id, "fieldRowAlignmentAndComposition", grid, "AdminFormGrid");
    }
    for (const [target, kinds] of [
      [visibilityFieldTarget, ["hero", "content", "cta", "cards", "feed", "featured", "media-hub"]],
      [collectionControlsTarget, ["content", "media-hub"]],
    ] as const) {
      const consumers = actual.filter(entry => entry.presentationContract?.requirements.some(requirement => requirement.target === target)).map(entry => entry.id).sort();
      const expected = kinds.map(kind => `block-template-${kind}-editor`).sort();
      assert.deepEqual(consumers, expected, `${target} must remain confined to its applicable manifest consumers`);
      for (const id of expected) {
        if (target === visibilityFieldTarget) {
          const fieldCard = required(id, target, presentation, "ModuleEditorVisibilityAlignRow");
          assert.deepEqual(fieldCard.presentation, { port: "cardPresentation", value: "field" }, `${id} must require the default Field port`);
        } else {
          const compact = required(id, target, collectionOwner, "default");
          assert.deepEqual(compact.conditions?.surfaces, ["content", id === "block-template-content-editor" ? "formatting" : "presentation"]);
        }
      }
    }
    for (const [kind, target, owner, name, surfaces] of [
      ["content", "aboutApproachCanonicalTextTab", presentation, "ModuleEditorTabs", ["content"]],
      ["media-hub", "mediaHubListingCanonicalTabs", presentation, "ModuleEditorTabs", ["content", "presentation", "pages"]],
      ["feed", "feedCanonicalInlinePresentationFields", "src/components/admin/page-blocks/FeedPresentationVariantFields.tsx", "default", ["presentation"]],
      ["featured", "featuredApplicableEditorPresentation", presentation, "ModuleEditorTabs", ["content", "text", "presentation", "pages"]],
      ["feed", "feedApplicableEditorPresentation", presentation, "ModuleEditorTabs", ["content", "text", "presentation", "formatting", "pages"]],
    ] as const) {
      const id = `block-template-${kind}-editor`;
      const adopted = required(id, target, owner, name);
      assert.deepEqual(adopted.conditions?.surfaces, surfaces);
      assert.deepEqual(actual.filter(entry => entry.presentationContract?.requirements.some(row => row.target === target)).map(entry => entry.id), [id]);
    }
    const propagationScope = [
      ["block-template-featured-editor", ["content", "text", "presentation"]],
      ["block-template-feed-editor", ["content", "text", "presentation", "formatting"]],
    ] as const;
    assert.deepEqual(
      actual.filter(entry => entry.presentationContract?.requirements.some(row => row.target === canonicalPropagation)).map(entry => entry.id).sort(),
      propagationScope.map(([id]) => id).sort(),
      "Central propagation remains scoped to the evidenced consumers",
    );
    for (const [id, surfaces] of propagationScope) {
      const adopted = required(id, canonicalPropagation, "src/components/admin/ui/AdminFormSwitch.tsx", "default");
      assert.deepEqual(adopted.conditions?.surfaces, surfaces);
    }
    const compactScope = moduleTypes.PAGE_MODULE_KINDS.map(kind => `block-template-${kind}-editor`);
    assert.deepEqual(
      actual.filter(entry => entry.presentationContract?.requirements.some(row => row.target === compactGeometry)).map(entry => entry.id).sort(),
      compactScope.sort(),
      "Compact geometry reaches every registered Page Blocks consumer",
    );
    for (const id of compactScope) {
      const adopted = required(id, compactGeometry, presentation, "ModuleEditorTabs");
      assert.deepEqual(adopted.presentation, { port: "fieldGeometry", value: "compact" }, `${id} must opt into compact field geometry`);
      assert.equal(adopted.conditions?.surfaces, undefined, `${id} must retain the canonical applicable-tab scope rather than a local fixed tab list`);
    }
    required("block-template-featured-editor", "featuredSelectedStyleSwitchComposition", grid, "AdminFormGrid");
    for (const [kind, optional, excluded] of [
      ["featured", "featuredManualSelectionPresentation", "featuredNavigationOnUnsupportedProfiles"],
      ["feed", "feedCategoryDependentSeriesPresentation", "feedInactiveLayoutOptions"],
    ] as const) {
      const id = `block-template-${kind}-editor`;
      assert.equal(row(id, optional).requirement, "optional");
      assert.equal(row(id, excluded).requirement, "not_applicable");
      assert.equal(row(id, excluded).owner, undefined);
    }
    for (const id of ["topic-category-create-edit", "topic-series-create-edit"]) {
      const edit = required(id, "headerIdentityFieldSizing", grid, "AdminFormGrid");
      assert.deepEqual(edit.presentation, { port: "columnWidths", value: "ADMIN_FORM_IDENTITY_COLUMN_WIDTHS.nameSelectionStatus" });
      assert.deepEqual(edit.conditions?.surfaces, ["edit"]);
      const create = row(id, "headerIdentityFieldSizingCreate");
      assert.equal(create.requirement, "not_applicable");
      assert.equal(create.owner, undefined);
      assert.deepEqual(create.conditions?.surfaces, ["create"]);
    }
    const tracking = required("project-tracking-create-edit", "trackingCreateDateFieldWidth", grid, "AdminFormGrid");
    assert.deepEqual(tracking.conditions?.surfaces, ["stage-create", "item-create"]);
    const map = required("page-composition-and-seo", "visualMap", "src/components/admin/page-blocks/PageVisualSlotMap.tsx", "default");
    assert.deepEqual(map.conditions?.surfaces, ["composition"]);
    required("block-template-create-modals", "createActions", "src/components/admin/ui/AdminForm.tsx", "AdminStickyFormBar");
  };
  assertRows(entries);
  const heroId = "block-template-hero-editor", header = "moduleContextHeaderLayout";
  for (const mutation of [
    { id: heroId, target: header, mutate: () => [], expected: /must resolve one manifest requirement/u },
    { id: heroId, target: header, mutate: (row: AdminFormPresentationRequirement) => [{ ...row, requirement: "not_applicable" as const }], expected: /must remain required/u },
    { id: "project-tracking-create-edit", target: "trackingCreateDateFieldWidth", mutate: (row: AdminFormPresentationRequirement) => [{ ...row, owner: { sourceFile: presentation, exportName: "ModuleEditorFieldGrid" } }], expected: /must retain its canonical owner/u },
    { id: heroId, target: visibilityFieldTarget, mutate: () => [], expected: /must remain confined to its applicable manifest consumers/u },
    { id: heroId, target: visibilityFieldTarget, mutate: (row: AdminFormPresentationRequirement) => [{ ...row, presentation: { port: "cardPresentation", value: "premium" } }], expected: /must require the default Field port/u },
    { id: "block-template-media-hub-editor", target: collectionControlsTarget, mutate: (row: AdminFormPresentationRequirement) => [{ ...row, owner: { sourceFile: collectionOwner, exportName: "CollectionModuleDisplayFormattingFields" } }], expected: /must retain its canonical owner/u },
    { id: "block-template-featured-editor", target: "featuredApplicableEditorPresentation", mutate: () => [], expected: /must resolve one manifest requirement/u },
    { id: "block-template-feed-editor", target: "feedApplicableEditorPresentation", mutate: (row: AdminFormPresentationRequirement) => [{ ...row, requirement: "optional" as const }], expected: /must remain required/u },
    { id: "block-template-feed-editor", target: canonicalPropagation, mutate: () => [], expected: /Central propagation remains scoped/u },
    { id: "block-template-featured-editor", target: canonicalPropagation, mutate: (row: AdminFormPresentationRequirement) => [{ ...row, owner: { sourceFile: presentation, exportName: "ModuleEditorVisibilityAlignRow" } }], expected: /must retain its canonical owner/u },
    { id: "block-template-feed-editor", target: compactGeometry, mutate: () => [], expected: /Compact geometry reaches every registered/u },
    { id: "block-template-breadcrumb-editor", target: compactGeometry, mutate: () => [], expected: /Compact geometry reaches every registered/u },
    { id: "block-template-feed-editor", target: compactGeometry, mutate: (row: AdminFormPresentationRequirement) => [{ ...row, conditions: { surfaces: ["content", "presentation", "formatting"] } }], expected: /must retain the canonical applicable-tab scope/u },
    { id: "block-template-featured-editor", target: compactGeometry, mutate: (row: AdminFormPresentationRequirement) => [{ ...row, presentation: { port: "fieldGeometry", value: "default" } }], expected: /must opt into compact field geometry/u },
  ]) {
    const altered = entries.map(entry => entry.id === mutation.id && entry.presentationContract ? {
      ...entry,
      presentationContract: { ...entry.presentationContract, requirements: entry.presentationContract.requirements.flatMap(row => row.target === mutation.target ? mutation.mutate(row) : [row]) },
    } : entry);
    assert.throws(() => assertRows(altered), mutation.expected);
  }
  check("Actual generated Header, Taxonomy, Tracking, Visual Map, Create and Compact Field/Collection adoption rows retain their scoped owners and reject missing, foreign and downgraded requirements", true);
}
function ctaNativeProjection(html: string) {
  const ast = pageCompositionAst(`<main>${html}</main>`);
  const text = (node: ts.JsxOpeningLikeElement, name: string) => {
    const property = node.attributes.properties.find((item): item is ts.JsxAttribute => ts.isJsxAttribute(item) && item.name.getText(ast.tree) === name);
    const value = property?.initializer;
    return value && ts.isStringLiteral(value) ? value.text.replaceAll("&quot;", '"').replaceAll("&#x27;", "'").replaceAll("&amp;", "&") : property ? "" : undefined;
  };
  return ast.nodes.filter(node => ["input", "select", "textarea"].includes(node.tagName.getText(ast.tree)) && text(node, "name")).map(node => {
    const tag = node.tagName.getText(ast.tree), type = text(node, "type") ?? (tag === "input" ? "text" : tag);
    let value = text(node, "value") ?? "";
    if (tag === "select") {
      const options = ast.owned("option").filter(option => ast.inside(option, node.parent));
      const selected = options.find(option => text(option, "selected") !== undefined) ?? options[0];
      value = selected ? text(selected, "value") ?? "" : "";
    }
    return { name: text(node, "name")!, type, value, required: text(node, "required") !== undefined, disabled: text(node, "disabled") !== undefined, checked: text(node, "checked") !== undefined, min: text(node, "min"), max: text(node, "max"), maxLength: text(node, "maxLength") ?? text(node, "maxlength") };
  });
}

function assertCanonicalCtaEditor(source: string) {
  const ast = pageCompositionAst(source);
  const has = (node: ts.JsxOpeningLikeElement, name: string) => node.attributes.properties.some(property => ts.isJsxAttribute(property) && property.name.getText(ast.tree) === name);
  assert.ok(hasBlockEditorPresentation(source) && hasCtaNestedPanelPresentation(source), "CTA retains its actual shared shell and both functional button sections");
  assert.equal(ast.owned("form").length, 0, "The generic CTA Edit lifecycle cannot fall back to a raw form");
  const runtime = ast.owned("AdminFormRuntime");
  assert.equal(runtime.length, 1);
  assert.ok(ast.canonical("AdminFormRuntime", "/ui/AdminFormRuntime"), "CTA uses the same Form Runtime owner as Hero");
  assert.equal(ast.attr(runtime[0]!, "mode"), '"edit"');
  assert.equal(ast.attr(runtime[0]!, "entityKey"), '{`block-template-cta:${block.id}`}');
  assert.equal(ast.attr(runtime[0]!, "savedRevision"), "{block.updated_at}");
  assert.equal(ast.attr(runtime[0]!, "redirectAction"), "{updateAction}");
  const feedback = ast.owned("BlockEditorSaveFeedback");
  assert.ok(ast.canonical("BlockEditorSaveFeedback", "/BlockEditorContextHeader") && feedback.length === 1, "CTA mounts the actual shared structured Feedback adapter");
  assert.equal(ast.attr(feedback[0]!, "entityKey"), ast.attr(runtime[0]!, "entityKey"));
  assert.equal(ast.attr(feedback[0]!, "savedRevision"), ast.attr(runtime[0]!, "savedRevision"));
  for (const name of ["action", "navigation", "className"]) assert.equal(has(runtime[0]!, name), false, "CTA does not override its Runtime/navigation owner");
  const identity = ast.owned("ModuleEditorIdentitySection");
  assert.equal(identity.length, 1);
  assert.equal(ast.attr(identity[0]!, "fieldRows"), '"inline"');
  for (const name of ["fieldContainers", "columnWidths", "className", "style"]) assert.equal(has(identity[0]!, name), false, "CTA identity inherits the canonical composition without local geometry");
  const rows = ast.owned("ModuleEditorVisibilityAlignRow");
  assert.equal(rows.length, 5);
  for (const row of rows) for (const name of ["cardPresentation", "visibilityPlacement", "className", "style"]) assert.equal(has(row, name), false, "Equivalent CTA rows inherit one Card/Toolbar policy");
  const ctaRow = rows.find(row => ast.attr(row, "showName") === '"show_cta"');
  assert.ok(ctaRow && has(ctaRow, "preserveUnsetBold"), "Unset CTA Bold must remain absent from the native payload");
  const textGrid = ast.owned("ModuleEditorFieldGrid").find(grid => ast.owned("input").some(field => ast.attr(field, "name") === '"eyebrow"' && ast.inside(field, grid.parent)));
  assert.ok(textGrid && ast.attr(textGrid, "presentation") === '"plain"', "Text rows keep their natural content height without Grid stretch");
  for (const prefix of ["primary_cta", "secondary_cta"]) {
    const input = ast.owned("input").find(node => ast.attr(node, "name") === `"${prefix}_label"`);
    const field = ast.owned("AdminFormField").find(node => input && ast.inside(input, node.parent));
    assert.ok(field && ast.attr(field, "layout") === '"inline"' && ast.attr(field, "inlineControlWidth") === '"fill"', "CTA button captions select the shared available-width Field port");
    assert.equal(ast.attr(field, "label"), "{null}", "Both authored text Fields reserve no visible caption slot");
    const term = prefix === "primary_cta" ? "primaryButtonText" : "secondaryButtonText";
    for (const name of ["aria-label", "placeholder"]) assert.equal(ast.attr(input!, name), `{MODULE_EDITOR_TERMINOLOGY.${term}.labelAr}`, "Both text inputs delegate accessibility and placeholder to the canonical term owner");
    const link = ast.owned("AdminLinkField").find(node => ast.attr(node, "prefix") === `"${prefix}"`);
    assert.ok(link && ast.attr(link, "controlSize") === '"compact"' && ast.attr(link, "anchorLayout") === '"inline"', "The specialized Link owner keeps its compact Anchor port and native tuple");
    assert.equal(ast.attr(link, "label"), `{MODULE_EDITOR_TERMINOLOGY.${prefix === "primary_cta" ? "primaryButtonLink" : "secondaryButtonLink"}.labelAr}`);
  }
  assert.ok(!/\b(?:style=|min-h-\[|h-\[|max-w-\[|!important|\.module\.css)/u.test(source), "CTA adds no local geometry or stylesheet override");
}

type ButtonTermKey = "primaryButtonText" | "secondaryButtonText" | "primaryButtonLink" | "secondaryButtonLink";
const canonicalButtonTerms = (): Record<ButtonTermKey, string> => ({
  primaryButtonText: MODULE_EDITOR_TERMINOLOGY.primaryButtonText.labelAr,
  secondaryButtonText: MODULE_EDITOR_TERMINOLOGY.secondaryButtonText.labelAr,
  primaryButtonLink: MODULE_EDITOR_TERMINOLOGY.primaryButtonLink.labelAr,
  secondaryButtonLink: MODULE_EDITOR_TERMINOLOGY.secondaryButtonLink.labelAr,
});

function assertCaptionlessButtonField(html: string, name: string, expectedLabel: string, placeholder = expectedLabel) {
  const dom = pageCompositionAst(`<main>${html}</main>`);
  const input = dom.owned("input").find(node => dom.attr(node, "name") === `"${name}"`);
  assert.ok(input);
  const findField = () => {
    let parent: ts.Node | undefined = input.parent;
    while (parent) {
      if (ts.isJsxElement(parent) && dom.attr(parent.openingElement, "data-admin-form-field") === '""') return { input, field: parent };
      parent = parent.parent;
    }
    assert.fail("The actual native caption input remains in its canonical Field");
  };
  const { field } = findField();
  assert.equal(dom.attr(input, "aria-label"), JSON.stringify(expectedLabel));
  assert.equal(dom.attr(input, "placeholder"), JSON.stringify(placeholder));
  assert.equal(dom.attr(field.openingElement, "data-admin-form-field-layout"), '"inline"');
  assert.equal(dom.attr(field.openingElement, "data-admin-form-field-control-width"), '"fill"');
  assert.equal(dom.nodes.filter(node => dom.inside(node, field) && dom.attr(node, "data-admin-form-field-label") === '""').length, 0, "A nullable button caption must not leave an empty label or reserved caption slot");
  const controls = dom.nodes.filter(node => dom.inside(node, field) && dom.attr(node, "data-admin-form-field-control") === '""');
  assert.equal(controls.length, 1);
  assert.ok(dom.inside(input, controls[0]!.parent) && dom.attr(input, "class")?.includes("w-full"), "The input fills the existing available-width control slot without a local width");
}

function assertManualButtonComposition(html: string, terms = canonicalButtonTerms()) {
  const dom = pageCompositionAst(`<main>${html}</main>`);
  for (const [prefix, textTerm, linkTerm] of [["primary_cta", "primaryButtonText", "primaryButtonLink"], ["secondary_cta", "secondaryButtonText", "secondaryButtonLink"]] as const) {
    assertCaptionlessButtonField(html, `${prefix}_label`, terms[textTerm]);
    const kind = dom.owned("input").find(node => dom.attr(node, "name") === JSON.stringify(adminLinkHiddenInputNames(prefix).linkKind));
    assert.ok(kind);
    const links = dom.owned("div").filter(node => dom.attr(node, "data-admin-link-field") === '"inline"' && dom.inside(kind, node.parent));
    assert.equal(links.length, 1, "Each manual button retains exactly one actual Link owner");
    const link = links[0]!.parent;
    assert.equal(dom.nodes.filter(node => dom.inside(node, link) && dom.attr(node, "data-admin-form-label-text") === '"true"' && node.parent.getText(dom.tree).includes(terms[linkTerm])).length, 1, "The destination identity label delegates its shared term");
    for (const name of Object.values(adminLinkHiddenInputNames(prefix))) assert.equal(dom.owned("input").filter(node => dom.inside(node, link) && dom.attr(node, "name") === JSON.stringify(name)).length, 1, "Every original Link tuple binding remains native and unique");
    const destination = dom.nodes.filter(node => dom.inside(node, link) && dom.attr(node, "data-admin-link-destination") === '""');
    const actions = dom.nodes.filter(node => dom.inside(node, link) && dom.attr(node, "data-admin-link-actions") === '""');
    assert.equal(destination.length, 1); assert.equal(actions.length, 1);
    assert.ok(dom.attr(destination[0]!, "class")?.includes("min-w-0 flex-1"));
    const buttons = dom.owned("button").filter(node => dom.inside(node, actions[0]!.parent));
    assert.equal(buttons.length, dom.attr(kind, "value") === '"none"' ? 1 : 2);
    assert.ok(buttons.every(button => dom.attr(button, "type") === '"button"' && dom.attr(button, "class")?.includes("size-11")), "Link actions retain canonical accessible hit areas and non-submit behavior");
    const anchors = dom.owned("input").filter(node => dom.inside(node, link) && dom.attr(node, "placeholder") === '"team"');
    const canAnchor = ['"internal"', '"static_route"'].includes(dom.attr(kind, "value") ?? "");
    assert.equal(anchors.length, Number(canAnchor), "Only page-capable destinations expose editable Anchors");
    if (anchors[0]) assert.equal(dom.attr(anchors[0], "class"), JSON.stringify(adminFormFieldClassName("text-left font-en", "compact")), "Anchor density/identity comes from the existing shared compact control owner");
  }
}

function assertDomainButtonComposition(html: string) {
  assertCaptionlessButtonField(html, "primary_cta_label", "نص زر فتح تفاصيل المشروع", "نص زر فتح التفاصيل");
  const dom = pageCompositionAst(`<main>${html}</main>`);
  const input = dom.owned("input").filter(node => dom.attr(node, "name") === '"primary_cta_label"');
  assert.equal(input.length, 1);
  assert.equal(dom.attr(input[0]!, "maxLength") ?? dom.attr(input[0]!, "maxlength"), '"100"');
  assert.equal(dom.owned("input").filter(node => dom.attr(node, "name") === '"secondary_cta_label"').length, 0);
  assert.equal(dom.owned("div").filter(node => dom.attr(node, "data-admin-link-field") !== undefined).length, 0, "Project-domain details text must not gain manual destinations or a secondary action");
}

function assertCtaPublicLoadContract(source: string) {
  const ast = pageCompositionAst(source), calls: ts.CallExpression[] = [];
  const visit = (node: ts.Node) => { if (ts.isCallExpression(node)) calls.push(node); ts.forEachChild(node, visit); }; visit(ast.tree);
  assert.ok(ast.canonical("asCtaConfig", "/configs") && ast.canonical("resolveCtaBlockConfigLinks", "/links/block-config-links"), "Public CTA normalization and link resolution retain their existing owners");
  const resolution = calls.find(call => call.expression.getText(ast.tree) === "resolveCtaBlockConfigLinks");
  assert.ok(resolution && resolution.arguments.length === 1);
  const config = resolution.arguments[0];
  assert.ok(config && ts.isCallExpression(config) && config.expression.getText(ast.tree) === "asCtaConfig");
  assert.deepEqual(config.arguments.map(argument => argument.getText(ast.tree)), ["template.config", "template"], "Public CTA passes its actual template context to the canonical default owner");
}

function assertCtaBoldSaveContract(source: string) {
  const ast = pageCompositionAst(source), metadata: ts.ObjectLiteralExpression[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isObjectLiteralExpression(node) && node.properties.some(property => ts.isPropertyAssignment(property) && property.name.getText(ast.tree) === "field" && ts.isStringLiteral(property.initializer) && property.initializer.text === "cta")) metadata.push(node);
    ts.forEachChild(node, visit);
  }; visit(ast.tree);
  assert.equal(metadata.length, 1, "The CTA save parser has one formatting contract for its CTA group");
  const property = (name: string) => metadata[0]!.properties.find((entry): entry is ts.PropertyAssignment => ts.isPropertyAssignment(entry) && entry.name.getText(ast.tree) === name)?.initializer;
  const bold = property("bold"); assert.ok(bold && ![ts.SyntaxKind.TrueKeyword, ts.SyntaxKind.FalseKeyword].includes(bold.kind));
  const hasNative = new Function("formData", `return (${bold.getText(ast.tree)});`) as (form: FormData) => unknown;
  for (const value of [undefined, "", "false", "true"]) {
    const form = new FormData(); if (value !== undefined) form.set("cta_bold", value);
    assert.equal(hasNative(form), value !== undefined, "Save preserves absent Bold separately from either submitted boolean value");
  }
  assert.ok(ast.canonical("getCtaBlockDefaultAlignment", "/page-blocks/configs"));
  const defaults = property("defaults"); assert.ok(defaults && ts.isObjectLiteralExpression(defaults));
  const alignment = defaults.properties.find((entry): entry is ts.PropertyAssignment => ts.isPropertyAssignment(entry) && entry.name.getText(ast.tree) === "alignment")?.initializer;
  assert.ok(alignment && ts.isCallExpression(alignment) && alignment.expression.getText(ast.tree) === "getCtaBlockDefaultAlignment");
  assert.deepEqual(alignment.arguments.map(argument => argument.getText(ast.tree)), ["template"], "CTA uses the existing owner with its actual template context");
}

async function verifyBlockLibraryPreview(kind: "cta" | "cards" | "featured" | "feed") {
  const assignmentTable = kind === "featured" || kind === "feed" ? `page_${kind}_module_assignments` : `page_${kind}_block_assignments`;
  const pageSource = read(`src/app/admin/pages-blocks/blocks/${kind}/page.tsx`), managerSource = read("src/components/admin/page-blocks/BlockModuleManagerClient.tsx");
  const owner = await jiti.import<typeof import("../src/lib/admin/interaction-system/entity-preview-capability.ts")>("../src/lib/admin/interaction-system/entity-preview-capability.ts");
  const inspect = (page: string, manager: string) => {
    const pageAst = pageCompositionAst(page), managerAst = pageCompositionAst(manager);
    for (const ast of [pageAst, managerAst]) assert.ok(ast.canonical("resolveAdminEntityPreviewActions", "/interaction-system/entity-preview-capability"), "Page and Collection adapters retain the same Preview policy owner");
    const nodes: ts.Node[] = [], collect = (node: ts.Node) => { nodes.push(node); ts.forEachChild(node, collect); }; collect(pageAst.tree);
    const selects = nodes.filter((node): node is ts.CallExpression => ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === "select");
    assert.equal(selects.filter(call => call.arguments[0] && ts.isStringLiteral(call.arguments[0]) && call.arguments[0].text.includes(`${assignmentTable}(is_visible,pages(id,path,status))`)).length, 1, "Preview context comes from the existing family assignment table joined to the library query");
    const root = pageAst.owned("BlockModuleManagerClient")[0]; assert.ok(root);
    const rows = root.attributes.properties.find((item): item is ts.JsxAttribute => ts.isJsxAttribute(item) && item.name.getText(pageAst.tree) === "rows")?.initializer;
    assert.ok(rows && ts.isJsxExpression(rows) && rows.expression);
    assert.ok(!rows.expression.getText(pageAst.tree).includes("getSupabaseAdmin"), "Preview projection must not add one query per template");
    const managerNodes: ts.Node[] = [], visit = (node: ts.Node) => { managerNodes.push(node); ts.forEachChild(node, visit); }; visit(managerAst.tree);
    const preview = managerNodes.find((node): node is ts.VariableDeclaration => ts.isVariableDeclaration(node) && node.name.getText(managerAst.tree) === "preview")?.initializer;
    assert.ok(preview && ts.isCallExpression(preview) && ts.isPropertyAccessExpression(preview.expression) && preview.expression.name.text === "find");
    const resolver = preview.expression.expression;
    assert.ok(ts.isCallExpression(resolver) && resolver.expression.getText(managerAst.tree) === "resolveAdminEntityPreviewActions" && resolver.arguments.length === 1);
    const policy = resolver.arguments[0]; assert.ok(policy && ts.isObjectLiteralExpression(policy));
    const prop = (name: string) => policy.properties.find((node): node is ts.PropertyAssignment => ts.isPropertyAssignment(node) && node.name.getText(managerAst.tree) === name)?.initializer;
    assert.equal(prop("entityId")?.getText(managerAst.tree), "row.id");
    assert.equal(prop("publicationStatus")?.getText(managerAst.tree), "row.status", "Current Template state is forwarded rather than locally assumed published");
    const routes = prop("routes"); assert.ok(routes && ts.isObjectLiteralExpression(routes));
    assert.ok(routes.properties.some(node => ts.isPropertyAssignment(node) && node.name.getText(managerAst.tree) === "publicView" && node.initializer.getText(managerAst.tree) === "row.previewHref"));
    const action = managerNodes.find((node): node is ts.PropertyAssignment => ts.isPropertyAssignment(node) && node.name.getText(managerAst.tree) === "preview" && ts.isConditionalExpression(node.initializer));
    assert.ok(action && ts.isConditionalExpression(action.initializer) && action.initializer.condition.getText(managerAst.tree) === "preview");
    return { rows: rows.expression.getText(pageAst.tree), manager: preview.getText(managerAst.tree) };
  };
  const expressions = inspect(pageSource, managerSource);
  const featuredConfig = kind === "featured" ? await jiti.import<typeof import("../src/lib/featured-modules/config.ts")>("../src/lib/featured-modules/config.ts") : null;
  const projectionExpression = ts.transpileModule(`const projection = ${expressions.rows};`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const renderProjection = new Function("data", "templatesResult", "resolveAdminEntityPreviewActions", "parseFeaturedModuleConfig", `${projectionExpression}; return projection;`) as (data: Record<string, unknown>[], result: { data: Record<string, unknown>[] }, resolver: typeof owner.resolveAdminEntityPreviewActions, parse: unknown) => { previewHref: string | null }[];
  const project = (data: Record<string, unknown>[], resolver: typeof owner.resolveAdminEntityPreviewActions) => renderProjection(data, { data }, resolver, featuredConfig?.parseFeaturedModuleConfig);
  const policy = new Function("row", "moduleKey", "resolveAdminEntityPreviewActions", `return (${expressions.manager});`) as (row: { id: number; status: string; previewHref?: string | null }, kind: string, resolver: typeof owner.resolveAdminEntityPreviewActions) => { href: string } | undefined;
  const assignment = (id: number, path: string, status = "published", visible = true) => ({ is_visible: visible, pages: { id, path, status } });
  const projected = project([{ id: 701, status: "published", [assignmentTable]: [assignment(36, "/hidden-assignment", "published", false), assignment(37, "/unpublished-page", "unpublished"), assignment(38, "https://example.com/unsafe"), assignment(39, "javascript:invalid"), assignment(40, "/safe-assigned-page")] }], owner.resolveAdminEntityPreviewActions);
  assert.equal(projected[0]!.previewHref, "/safe-assigned-page");
  assert.equal(policy({ id: 701, status: "published", previewHref: projected[0]!.previewHref }, kind, owner.resolveAdminEntityPreviewActions)?.href, "/safe-assigned-page");
  const noAssignments = project([{ id: 701, [assignmentTable]: [] }], owner.resolveAdminEntityPreviewActions);
  assert.equal(noAssignments[0]!.previewHref, null);
  for (const value of [assignment(0, "/bad-id"), assignment(36, "/hidden", "published", false), assignment(37, "/draft", "unpublished"), assignment(38, "//example.com/outside"), assignment(39, "javascript:invalid")]) assert.equal(project([{ id: 701, [assignmentTable]: [value] }], owner.resolveAdminEntityPreviewActions)[0]!.previewHref, null);
  for (const row of [{ id: 0, status: "published", previewHref: "/safe" }, { id: 701, status: "unpublished", previewHref: "/safe" }, { id: 701, status: "published", previewHref: null }, { id: 701, status: "published", previewHref: "https://example.com/outside" }]) assert.equal(policy(row, kind, owner.resolveAdminEntityPreviewActions), undefined);
  assert.equal(policy({ id: 701, status: "published" }, "cards", owner.resolveAdminEntityPreviewActions), undefined, "Other families without preview context keep their original disabled action");
  const mutants: [string, string][] = [
    [pageSource.replaceAll("resolveAdminEntityPreviewActions", "ParallelPreviewPolicy"), managerSource],
    [pageSource, managerSource.replaceAll("resolveAdminEntityPreviewActions", "ParallelPreviewPolicy")],
    [pageSource.replace(`${assignmentTable}(is_visible,pages(id,path,status))`, "id"), managerSource],
    [pageSource, managerSource.replace("publicationStatus: row.status", 'publicationStatus: "published"')],
    [pageSource, managerSource.replace("preview: preview", "preview: null")],
  ];
  for (const [page, manager] of mutants) { assert.ok(page !== pageSource || manager !== managerSource); assert.throws(() => inspect(page, manager)); }
  check(`${kind} joined Library preview and current Template action execute the existing safe/published policy; hidden/unpublished/unsafe/missing context and five owner-bypass regressions fail`, true);
}

function createBlockLifecycleHarness(kind: "cta" | "cards" | "featured" | "feed" | "breadcrumb" | "media-hub" | "media-sidebar", sourceOverrides = new Map<string, string>()) {
  type Row = Record<string, unknown>;
  const templateTable = kind.startsWith("media-") ? `${kind.replaceAll("-", "_")}_module_templates` : kind === "featured" || kind === "feed" ? `${kind}_module_templates` : `${kind}_block_templates`;
  const assignmentTable = kind.startsWith("media-") ? `page_${kind.replaceAll("-", "_")}_module_assignments` : kind === "featured" || kind === "feed" ? `page_${kind}_module_assignments` : `page_${kind}_block_assignments`;
  const clone = <T,>(value: T): T => structuredClone(value);
  const state = { rows: [] as Row[], assignments: [] as Row[], nextId: 901, writes: 0, denied: false, failInsert: false, failRead: false, failRpc: false, mediaWarning: false, noCategories: false, publicFailure: false, publicEmpty: false, publicQueries: [] as Row[], audits: [] as Row[], revalidations: [] as unknown[] };
  const pages = [{ id: 36, title: "صفحة أولى", slug: `isolated-${kind}-one`, path: `/isolated-${kind}-one` }, { id: 37, title: "صفحة ثانية", slug: `isolated-${kind}-two`, path: `/isolated-${kind}-two` }];
  const query = (table: string) => {
    assert.ok([templateTable, assignmentTable, "page_cta_block_assignments", "pages", "page_content_block_assignments", "page_cards_block_assignments", "page_breadcrumb_block_assignments", ...(kind === "feed" ? ["topic_categories", "topic_series"] : kind === "media-sidebar" ? ["topic_categories"] : [])].includes(table), `Undeclared ${kind} fixture table ${table}`);
    const filters: ((row: Row) => boolean)[] = []; let cap: number | undefined, selected = "*", insertion: Row | undefined, update: Row | undefined, remove = false;
    const result = (single: boolean) => {
      if (state.failRead && table.endsWith("assignments")) return { data: null, error: { message: "isolated assignment read failure" } };
      if (insertion) {
        if (state.failInsert) return { data: null, error: { message: "isolated insert failure" } };
        assert.equal(table, templateTable); const row = { ...clone(insertion), id: state.nextId++, updated_at: "isolated-created" }; state.rows.push(row); state.writes++;
        return { data: clone(single ? row : [row]), error: null };
      }
      const taxonomyRows = kind === "feed" && table === "topic_categories" ? [{ id: 1, name: "تصنيف معزول", slug: "fixture-category", parent_id: null, deleted_at: null, status: "published", is_active: true, sort_order: 0 }, { id: 2, name: "تصنيف آخر", slug: "other-category", parent_id: null, deleted_at: null, status: "published", is_active: true, sort_order: 1 }] : kind === "feed" && table === "topic_series" ? [{ id: 11, name: "سلسلة معزولة", slug: "fixture-series", category_id: 1, deleted_at: null, status: "published" }, { id: 12, name: "سلسلة أخرى", slug: "other-series", category_id: 2, deleted_at: null, status: "published" }] : [];
      let rows: Row[] = (table === templateTable ? state.rows : table === assignmentTable ? state.assignments : table === "pages" ? pages : taxonomyRows).filter(row => filters.every(filter => filter(row)));
      if (update) { rows.forEach(row => Object.assign(row, clone(update))); state.writes++; }
      if (remove) {
        const ids = rows.map(row => row.id); state.rows = state.rows.filter(row => !ids.includes(row.id)); state.assignments = state.assignments.filter(row => !ids.includes(row.template_id)); state.writes++;
      }
      if (table === assignmentTable && selected.includes(`${templateTable}(`)) rows = rows.map(row => ({ ...row, [templateTable]: state.rows.find(template => template.id === row.template_id) ?? null }));
      if (cap !== undefined) rows = rows.slice(0, cap);
      return { data: clone(single ? rows[0] ?? null : rows), error: null };
    };
    const chain = {
      select(value = "*") { selected = value; return chain; },
      eq(key: string, value: unknown) { filters.push(row => row[key] === value); return chain; },
      neq(key: string, value: unknown) { filters.push(row => row[key] !== value); return chain; },
      in(key: string, values: readonly unknown[]) { filters.push(row => values.includes(row[key])); return chain; },
      is(key: string, value: unknown) { filters.push(row => row[key] === value); return chain; },
      not(key: string, operator: string, value: unknown) { assert.equal(operator, "is"); filters.push(row => row[key] !== value); return chain; },
      order() { return chain; }, limit(value: number) { cap = value; return chain; },
      insert(value: Row) { insertion = value; return chain; }, update(value: Row) { update = value; return chain; }, delete() { remove = true; return chain; },
      async maybeSingle() { return result(true); }, async single() { return result(true); },
      then(accept: (value: ReturnType<typeof result>) => unknown, reject?: (error: unknown) => unknown) { return Promise.resolve(result(false)).then(accept, reject); },
    };
    return chain;
  };
  const client = { from: query, async rpc(name: string, args: { p_operation: string; p_payload: { kind: string; template_id: number; template: Row; page_ids: number[]; default_slot: string } }) {
    assert.equal(name, "mutate_page_composition"); assert.equal(args.p_operation, "save_template"); assert.equal(args.p_payload.kind, kind.replaceAll("-", "_"));
    if (state.failRpc) return { data: null, error: { message: "isolated atomic save failure" } };
    const payload = args.p_payload, row = state.rows.find(item => item.id === payload.template_id); assert.ok(row);
    Object.assign(row, clone(payload.template)); state.assignments = [...state.assignments.filter(item => item.template_id !== payload.template_id), ...payload.page_ids.map((pageId, index) => ({ id: 1200 + index, page_id: pageId, template_id: payload.template_id, slot: payload.default_slot, sort_order: index, is_visible: true }))]; state.writes++;
    return { data: { updated_at: "isolated-saved", affected_page_ids: payload.page_ids }, error: null };
  } };
  const infrastructure = new Map<string, unknown>([
    ["src/lib/supabase-admin", { getSupabaseAdmin: () => client }],
    ["src/lib/admin/auth/require-admin-session", { async requireAdminSession() { if (state.denied) throw new Error("Unauthorized"); return { id: 7, username: `isolated-${kind}-admin` }; } }],
    ["src/lib/admin/audit-log", { async recordCmsAdminAudit(value: Row) { state.audits.push(clone(value)); } }],
    ["src/lib/admin/media-catalog/domain-write-coordination", { async coordinateMediaReferenceEntityMutation(input: { mutate: () => Promise<unknown> }) { return { value: await input.mutate(), mediaSynchronization: { status: state.mediaWarning ? "saved_with_media_sync_warning" : "synced" } }; } }],
    ["src/lib/admin/media-catalog/synchronization", { async synchronizeMediaReferenceWriteScopesAfterDomainMutation() { return { status: state.mediaWarning ? "saved_with_media_sync_warning" : "synced" }; } }],
    ["src/lib/page-blocks/admin-revalidate", { async revalidateBlockModulePaths(...args: unknown[]) { state.revalidations.push(args); }, async revalidateCommittedPageBlockAction(result: unknown, settle: () => Promise<void>) { await settle(); return result; } }],
    ["src/lib/cache/public-cache-generation", { cachePublicRead(fn: (...args: unknown[]) => unknown) { return fn; } }],
    ["src/lib/admin/media-catalog/deleted-reference-state", { async readUnavailableManagedValues() { return []; } }],
    ["src/lib/pages/get-published-page-by-slug", { async getPublishedPageStateBySlug(slug: string) { return { page: pages.find(page => page.slug === slug) ?? null, sourceStatus: "ready" }; } }],
    ["next/navigation", { redirect(href: string) { throw Object.assign(new Error("Isolated original redirect"), { href }); }, notFound() { throw new Error("Isolated notFound"); }, usePathname: () => `/admin/pages-blocks/blocks/${kind}/901`, useSearchParams: () => new URLSearchParams(), useRouter: () => ({}) }],
    ["next/link", { __esModule: true, default: ({ href, children, ...props }: { href: string; children: ReactNode }) => createElement("a", { href, ...props }, children) }],
    ["next/image", { __esModule: true, default: ({ src, alt }: { src: string; alt: string }) => createElement("img", { src, alt }) }],
  ]);
  if (kind === "featured") {
    infrastructure.set("src/lib/feed-modules/load-topic-filter-options", { async loadTopicFilterOptionsForAdmin() { return { categories: state.noCategories ? [] : [{ id: 1, slug: "fixture-category", name: "تصنيف معزول", parentId: null, depth: 0 }], series: [], seriesByCategorySlug: {} }; } });
    infrastructure.set("src/lib/content/public-content-read/owner", { async loadPublicContentCollection(query: { contentTypes?: string[]; includeIds?: number[] }) {
      if (state.publicFailure) throw new Error("isolated public content read failure");
      const items = state.publicEmpty || !query.contentTypes?.includes("article") ? [] : [503, 701].filter(id => !query.includeIds || query.includeIds.includes(id)).map(id => ({ id, title: `موضوع ${id}`, slug: `topic-${id}`, href: `/topics/${id}`, contentType: "article", excerpt: "وصف محفوظ", image: "/images/fixture.webp", imageAlt: "صورة محفوظة", category: "تصنيف معزول", categorySlug: "fixture-category", series: "", seriesSlug: "", date: "2026-11-13", publishedAt: "2026-11-13T00:00:00Z", isFeatured: true, isPopular: true, mediaProject: "", mediaKind: null, mediaDuration: "" }));
      return { items, totalPages: 1 };
    } });
  }
  if (kind === "feed") {
    const errorTree = ts.createSourceFile("public-content-owner.ts", read("src/lib/content/public-content-read/owner.ts"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    const errorClass = errorTree.statements.find((node): node is ts.ClassDeclaration => ts.isClassDeclaration(node) && node.name?.text === "PublicContentReadError"); assert.ok(errorClass);
    const exported: Record<string, unknown> = {};
    Function("exports", ts.transpileModule(errorClass.getText(errorTree), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText)(exported);
    const PublicContentReadError = exported.PublicContentReadError as new (code: "query_failed", message: string) => Error;
    const readRows = (owner: string, query: Row) => { state.publicQueries.push({ owner, ...clone(query) }); if (state.publicFailure) throw new PublicContentReadError("query_failed", "isolated public content read failure"); return !state.publicEmpty; };
    infrastructure.set("src/lib/content/public-content-read/owner", {
      PublicContentReadError,
      async loadPublicContentCollection(query: Row) {
        const available = readRows("articles", query), excluded = query.excludeIds as number[] | undefined;
        const ids = query.sort === "most-viewed" ? [503, 701] : [701, 503];
        return { items: available ? ids.filter(id => !excluded?.includes(id)).map(id => ({ id, title: `موضوع ${id}`, href: `/topics/${id}`, excerpt: "محتوى محفوظ", date: "2026-11-14", image: "", imageAlt: "", category: "تصنيف معزول", series: "سلسلة معزولة", viewsCount: id === 503 ? 40 : 20 })) : [], totalPages: 1 };
      },
      async loadPublicContentFeedCategories(query: Row) { return readRows("categories", query) ? [{ name: "تصنيف معزول", slug: "fixture-category", count: 2 }] : []; },
      async loadPublicContentFeedSeries(query: Row) { return readRows("series", query) ? [{ name: "سلسلة معزولة", slug: "fixture-series", description: "وصف السلسلة", representative: null }] : []; },
    });
  }
  const harness = createRemainingContentOwnerHarness(ROOT, { additionalPorts: infrastructure, sourceOverrides });
  return { harness, state, pages };
}

async function verifyCtaLifecycle() {
  const { harness, state, pages } = createBlockLifecycleHarness("cta");
  const actions = harness.load(resolve(ROOT, "src/app/admin/pages-blocks/blocks/cta/actions.ts")) as typeof import("../src/app/admin/pages-blocks/blocks/cta/actions.ts");
  const route = harness.load(resolve(ROOT, "src/app/admin/pages-blocks/blocks/cta/[id]/page.tsx")) as typeof import("../src/app/admin/pages-blocks/blocks/cta/[id]/page.tsx");
  const loader = harness.load(resolve(ROOT, "src/lib/page-blocks/load-page-blocks.ts")) as typeof import("../src/lib/page-blocks/load-page-blocks.ts");
  const Section = harness.load(resolve(ROOT, "src/components/sections/CtaSection.tsx")).default as typeof import("../src/components/sections/CtaSection.tsx").default;
  let checks = 0;
  const prove = (condition: unknown, message: string) => { assert.ok(condition, message); checks++; };
  const form = (name = "دعوة اختبار") => {
    const data = new FormData();
    for (const [key, value] of Object.entries({ name, slug: "isolated-cta", variant: "minimal", style_preset: "premium-dark", status: "published", eyebrow: "تمهيد محفوظ", title: "عنوان محفوظ", highlight: "تمييز محفوظ", description: "وصف محفوظ", background_style: "gold", background_image: "/images/fixture.webp", show_eyebrow: "true", show_title: "true", title_bold: "true", title_alignment: "center", show_description: "true", show_highlight: "true", show_cta: "true", cta_alignment: "left", cta_bold: "true", primary_cta_label: "افتح المثال", primary_cta_link_kind: "external", primary_cta_link_href: "https://example.com/one", primary_cta_link_target: "_blank", secondary_cta_label: "من نحن", secondary_cta_link_kind: "static_route", secondary_cta_link_href: "/about", secondary_cta_link_route_key: "about", secondary_cta_link_target: "_self", secondary_cta_link_anchor: "team" })) data.set(key, value);
    return data;
  };
  const emptyState = { status: "idle", mode: "create", revision: 0, title: "", message: "" } as const;
  const submitted = form(), originalEntries = [...submitted.entries()], created = await actions.createCtaBlock(emptyState, submitted);
  prove(created.status === "success" && typeof created.entityId === "number", "Actual Create returns the existing structured success identity");
  const id = Number(created.entityId); prove(state.rows.length === 1 && state.writes === 1, "Actual Create performs one isolated insert");
  prove(created.editHref === `/admin/pages-blocks/blocks/cta/${id}`, "Create-to-Edit route retains its original ID");
  const readEditor = async () => {
    const element = await route.default({ params: Promise.resolve({ id: String(id) }), searchParams: { saved: "1" } });
    assert.ok(isValidElement(element));
    return element.props as React.ComponentProps<typeof import("../src/components/admin/page-blocks/CtaModuleEditClient.tsx").default>;
  };
  let props = await readEditor();
  prove(props.block.id === id && props.config.title === "عنوان محفوظ" && props.config.backgroundStyle === "gold", "Actual Edit route reads the saved typed CTA config");
  prove(props.config.primaryCta?.target === "_blank" && props.config.secondaryCta?.link?.anchor === "team", "Create/readback preserves both original link tuples");
  submitted.set("id", String(id)); submitted.set("title", "عنوان بعد الحفظ"); submitted.append("page_ids", "36"); submitted.append("page_ids", "37"); submitted.append("page_ids", "36");
  let redirect = "";
  try { await actions.updateCtaBlock(submitted); } catch (error) { assert.ok(error instanceof Error && "href" in error); redirect = String(error.href); }
  prove(redirect.includes(`/cta/${id}?saved=1`), "Actual Update retains its existing saved redirect");
  props = await readEditor();
  prove(props.config.title === "عنوان بعد الحفظ" && props.assignmentContext.assignments.length === 2, "Actual Save/Readback uses atomic assignments with duplicate Page IDs normalized");
  prove(props.assignmentContext.assignments.map(row => row.page_id).join(",") === "36,37", "One CTA Template remains reusable across two pages");
  const publicState = await loader.loadPageBlockStateBySlug(pages[0]!.slug);
  prove(publicState.blocks.length === 1 && publicState.blocks[0]!.templateId === id && publicState.blocks[0]!.assignmentId === 1200, "Actual public loader retains Template/Page Assignment identity");
  const publicBlock = publicState.blocks[0];
  assert.ok(publicBlock && publicBlock.blockType === "cta", "The actual assigned public block must retain its CTA discriminator");
  const html = renderToStaticMarkup(createElement(Section, { block: publicBlock }));
  prove(html.includes("عنوان بعد الحفظ") && html.includes('href="https://example.com/one"') && html.includes('target="_blank"'), "Actual generic CTA renderer receives the saved published copy and resolved links");
  prove(html.includes('href="/about#team"') && html.includes("text-center"), "Actual Link resolver and formatting owner preserve anchor and alignment");
  state.assignments[0]!.is_visible = false;
  const hidden = await loader.loadPageBlockStateBySlug(pages[0]!.slug); prove(hidden.blocks.length === 0 && hidden.hasAnyAssignmentRows && hidden.blockStates[0]?.publiclyVisible === false, "Hidden assignment does not become empty/static fallback");
  state.assignments[0]!.is_visible = true; state.rows[0]!.status = "unpublished";
  const unpublished = await loader.loadPageBlockStateBySlug(pages[0]!.slug); prove(unpublished.blocks.length === 0 && unpublished.hasAnyAssignmentRows, "Unpublished CTA remains managed and does not render");
  state.rows[0]!.status = "published";
  const absent = await loader.loadPageBlockStateBySlug("unassigned-fixture"); prove(absent.blocks.length === 0 && !absent.hasAnyAssignmentRows, "Empty page differs from a hidden assigned CTA");
  state.failRead = true;
  const failed = await loader.loadPageBlockStateBySlug(pages[0]!.slug); prove(failed.hasCompositionError && failed.blocks.length === 0, "Actual assignment read error remains an explicit composition error"); state.failRead = false;
  const duplicateForm = new FormData(); duplicateForm.set("id", String(id));
  const duplicated = await actions.duplicateCtaBlock(duplicateForm);
  prove(duplicated.completion === "committed" && state.rows.length === 2, "Actual Duplicate creates another CTA Template through the existing lifecycle");
  const duplicate = state.rows.find(row => row.id !== id)!;
  prove(duplicate.status === "unpublished" && JSON.stringify(duplicate.config) === JSON.stringify(state.rows[0]!.config), "Duplicate keeps every config value and starts unpublished");
  prove(state.assignments.every(row => row.template_id === id), "Duplicate does not steal or invent page assignments");
  const deleteForm = new FormData(); deleteForm.set("id", String(duplicate.id));
  const deleted = await actions.deleteCtaBlock(deleteForm); prove(deleted.completion === "committed" && state.rows.length === 1, "Actual Delete keeps the existing confirmed command result");
  const invalid = form(""); const beforeInvalid = state.writes;
  const invalidResult = await actions.createCtaBlock(emptyState, invalid); prove(invalidResult.status === "error" && invalidResult.focusTarget === "name" && state.writes === beforeInvalid, "Required name validation rejects before writing");
  const conflict = await actions.createCtaBlock(emptyState, form()); prove(conflict.status === "error" && conflict.focusTarget === "slug" && state.writes === beforeInvalid, "Duplicate slug validation retains its existing field error");
  state.denied = true; await assert.rejects(actions.createCtaBlock(emptyState, form()), /Unauthorized/u); prove(state.writes === beforeInvalid, "Unauthorized Create performs no domain write"); state.denied = false;
  state.failInsert = true; const broken = form("دعوة مختلفة"); broken.set("slug", "isolated-failed-create");
  const createError = await actions.createCtaBlock(emptyState, broken); prove(createError.status === "error" && state.writes === beforeInvalid, "Insert failure cannot claim a successful Create"); state.failInsert = false;
  state.failRpc = true; await assert.rejects(actions.updateCtaBlock(submitted), /isolated atomic save failure/u); prove(state.writes === beforeInvalid, "Atomic Save failure preserves the prior row and assignments"); state.failRpc = false;
  state.mediaWarning = true; const warningForm = form("تنبيه وسائط"); warningForm.set("slug", "isolated-media-warning");
  const warning = await actions.createCtaBlock(emptyState, warningForm); prove(warning.status === "warning" && typeof warning.entityId === "number", "Committed Media warning preserves the new identity and warning result"); state.mediaWarning = false;
  const bulk = new FormData(); bulk.set("bulk_action", "hide"); bulk.append("ids", String(id)); await actions.bulkCtaBlocks(bulk);
  prove(state.rows.find(row => row.id === id)?.status === "unpublished", "Bulk hide preserves the original publication command");
  prove(state.audits.length >= 6 && state.revalidations.length >= 6, "Actual lifecycle delegates Audit and bounded cache revalidation to their existing owners");
  prove(originalEntries.every(([key, value]) => key === "title" || submitted.get(key) === value), "The isolated lifecycle retains original native values apart from the explicit title edit");
  check(`Actual CTA Create/Read/Edit/Save/Assignments/Public/Duplicate/Delete/Validation/Failure/Warning/Bulk paths pass ${checks} isolated lifecycle assertions`, true);
  console.log(`EVIDENCE ${JSON.stringify({ scope: "cta-isolated-lifecycle", checks, actualOwners: ["CTA Actions", "saveModuleTemplateWithPageAssignments", "CtaBlockEditPage", "loadPageBlockStateBySlug", "resolveCtaBlockConfigLinks", "CtaSection"], isolatedTemplateId: id, assignedPageIds: [36, 37], infrastructure: "existing fail-closed in-memory owner harness; Supabase/Audit/Media infrastructure ports", sqlExecuted: false, hostedWrites: 0, realPermissionsOrPersistentCache: false })}`);
}

async function verifyCtaFamilyAdoption() {
  const editorFile = "src/components/admin/page-blocks/CtaModuleEditClient.tsx", originalSource = read(editorFile);
  assertCanonicalCtaEditor(originalSource);
  const sourceAst = pageCompositionAst(originalSource);
  const secondaryInput = sourceAst.owned("input").find(node => sourceAst.attr(node, "name") === '"secondary_cta_label"');
  const secondaryField = sourceAst.owned("AdminFormField").find(node => secondaryInput && sourceAst.inside(secondaryInput, node.parent));
  assert.ok(secondaryField && ts.isJsxElement(secondaryField.parent));
  const secondaryFieldSource = secondaryField.parent.getText(sourceAst.tree);
  const sourceMutants = [
    originalSource.replaceAll("AdminFormRuntime", "ParallelRuntime"),
    originalSource.replace('fieldRows="inline"', ""),
    originalSource.replace('presentation="plain"', 'presentation="default"'),
    originalSource.replace('inlineControlWidth="fill"', ""),
    originalSource.replace('controlSize="compact"', 'controlSize="default"'),
    originalSource.replace('anchorLayout="inline"', ""),
    originalSource.replace("<ModuleEditorVisibilityAlignRow", '<ModuleEditorVisibilityAlignRow visibilityPlacement="title"'),
    originalSource.replace("<ModuleEditorVisibilityAlignRow", '<ModuleEditorVisibilityAlignRow cardPresentation="premium"'),
    originalSource.replace("<ModuleEditorIdentitySection", '<ModuleEditorIdentitySection fieldContainers'),
    originalSource.replace('savedRevision={block.updated_at}', ""),
    originalSource.replaceAll("BlockEditorSaveFeedback", "ParallelFeedback"),
    originalSource.replace("preserveUnsetBold", ""),
    originalSource.replace("label={null}", 'label="نص زر الإجراء الأساسي"'),
    originalSource.replace("aria-label={MODULE_EDITOR_TERMINOLOGY.primaryButtonText.labelAr}", 'aria-label=""'),
    originalSource.replace("placeholder={MODULE_EDITOR_TERMINOLOGY.primaryButtonText.labelAr}", 'placeholder="نص زر الإجراء الأساسي"'),
    originalSource.replace(secondaryFieldSource, secondaryFieldSource.replace("label={null}", 'label="نص الزر الثانوي"')),
    originalSource.replace("aria-label={MODULE_EDITOR_TERMINOLOGY.secondaryButtonText.labelAr}", 'aria-label=""'),
    originalSource.replace("label={MODULE_EDITOR_TERMINOLOGY.primaryButtonLink.labelAr}", 'label="رابط محلي"'),
    originalSource.replace("label={MODULE_EDITOR_TERMINOLOGY.secondaryButtonLink.labelAr}", 'label="رابط محلي"'),
  ];
  for (const candidate of sourceMutants) { assert.notEqual(candidate, originalSource); assert.throws(() => assertCanonicalCtaEditor(candidate)); }
  check(`CTA actual composition delegates Runtime/Feedback, unframed inline Identity, natural Cards and compact Field/Link ports; ${sourceMutants.length} regressions are rejected`, true);
  const publicSource = read("src/lib/page-blocks/load-page-blocks.ts");
  assertCtaPublicLoadContract(publicSource);
  for (const replacement of ["asCtaConfig(template.config)", "asCtaConfig(template.config, {})"]) {
    const mutant = publicSource.replace("asCtaConfig(template.config, template)", replacement);
    assert.notEqual(mutant, publicSource); assert.throws(() => assertCtaPublicLoadContract(mutant));
  }
  check("Actual CTA public load delegates template-context defaults and resolved links; lost/empty context regressions are rejected", true);

  const createSource = read("src/components/admin/page-blocks/BlockModuleManagerClient.tsx"), createAst = pageCompositionAst(createSource);
  const choice = createAst.owned("AdminFormListboxSelect").find(node => createAst.attr(node, "name")?.includes('"feed_type"'));
  assert.ok(choice);
  const size = choice.attributes.properties.find((item): item is ts.JsxAttribute => ts.isJsxAttribute(item) && item.name.getText(createAst.tree) === "controlSize")?.initializer;
  assert.ok(size && ts.isJsxExpression(size) && size.expression);
  const selectSize = new Function("moduleKey", `return (${size.expression.getText(createAst.tree)});`) as (kind: string) => unknown;
  const registered = await jiti.import<typeof import("../src/lib/page-blocks/types.ts")>("../src/lib/page-blocks/types.ts");
  for (const kind of registered.PAGE_MODULE_KINDS) assert.equal(selectSize(kind), ["cta", "cards", "featured", "feed"].includes(kind) ? "compact" : undefined, "Quick Create changes only CTA, Cards, Featured and Feed existing control-density ports");
  check("Actual shared Quick Create density expression selects Compact for CTA/Cards/Featured and preserves every other registered module's original default", true);
  await verifyBlockLibraryPreview("cta");

  verifyBlockEditorSaveFeedback("cta");

  const createHarness = (overrides = new Map<string, string>()) => {
    const shared = createFeaturedAndFeedPresentationHarness(overrides), { harness } = shared;
    const Feedback = harness.load(resolve(ROOT, "src/components/admin/AdminFeedbackProvider.tsx")).default as typeof import("../src/components/admin/AdminFeedbackProvider.tsx").default;
    const Cta = harness.load(resolve(ROOT, editorFile)).default as typeof import("../src/components/admin/page-blocks/CtaModuleEditClient.tsx").default;
    const Hero = harness.load(resolve(ROOT, "src/app/admin/pages-blocks/blocks/hero/[id]/HeroEditClient.tsx")).default as typeof import("../src/app/admin/pages-blocks/blocks/hero/[id]/HeroEditClient.tsx").default;
    const Content = harness.load(resolve(ROOT, "src/components/admin/page-blocks/ContentModuleEditClient.tsx")).default as typeof import("../src/components/admin/page-blocks/ContentModuleEditClient.tsx").default;
    const HeroCta = harness.load(resolve(ROOT, "src/app/admin/pages-blocks/blocks/hero/[id]/HeroCtaFields.tsx")).default as typeof import("../src/app/admin/pages-blocks/blocks/hero/[id]/HeroCtaFields.tsx").default;
    const hub = harness.load(resolve(ROOT, "src/lib/page-blocks/projects-hub-config.ts")) as typeof import("../src/lib/page-blocks/projects-hub-config.ts");
    const configs = harness.load(resolve(ROOT, "src/lib/page-blocks/configs.ts")) as typeof import("../src/lib/page-blocks/configs.ts");
    const heroTypes = harness.load(resolve(ROOT, "src/lib/hero/hero-content-controls.ts")) as typeof import("../src/lib/hero/hero-content-controls.ts");
    const context = { pages: [{ id: 36, title: "صفحة معزولة", slug: "isolated", path: "/isolated" }], assignments: [] };
    const block = { id: 701, name: "دعوة محفوظة", slug: "isolated-cta", variant: "band", style_preset: "premium-dark", status: "published", updated_at: "isolated-revision" };
    const links = (mode: "mixed" | "none" | "pages" = "mixed") => {
      const external = { link_kind: "external" as const, href: "https://example.com/one", target: "_blank" as const };
      const page = { link_kind: "static_route" as const, href: "/about", target: "_self" as const, meta: { route_key: "about" }, anchor: "team" };
      const none = { link_kind: "none" as const };
      return mode === "none" ? [none, none] as const : mode === "pages" ? [page, page] as const : [external, page] as const;
    };
    return {
      harness,
      cta(variant = "band", flags = true, linkMode: "mixed" | "none" | "pages" = "mixed") {
        const [primary, secondary] = links(linkMode);
        const config = configs.asCtaConfig({ eyebrow: "نص تمهيدي", title: "عنوان محفوظ", highlight: "نص مميز", description: "وصف محفوظ", primaryCta: { label: "إجراء أول", link: primary }, secondaryCta: { label: "إجراء ثان", link: secondary }, backgroundImage: "/images/fixture.webp", backgroundStyle: "gradient", showTitle: flags, showCta: flags, ctaBold: flags, ctaAlignment: "center" });
        return renderToStaticMarkup(createElement(Feedback, null, createElement(Cta, { block: { ...block, variant }, config, assignmentContext: context, updateAction: () => { throw new Error("SSR cannot submit"); } })));
      },
      hero(variant: typeof heroTypes.HERO_TEMPLATE_VARIANTS[number] = "internal-page", linkMode: "mixed" | "none" | "pages" = "mixed") {
        const [primary, secondary] = links(linkMode);
        return renderToStaticMarkup(createElement(Feedback, null, createElement(Hero, { hero: { ...block, description: null, variant, status: "published" }, config: { title: "Hero محفوظ", primaryCtaLabel: "إجراء أول", secondaryCtaLabel: "إجراء ثان", primaryCtaLink: primary, secondaryCtaLink: secondary }, imagesText: "", mobileImagesText: "", variantOptions: heroTypes.HERO_TEMPLATE_VARIANT_OPTIONS_AR, assignmentContext: context })));
      },
      content107() {
        return renderToStaticMarkup(createElement(Feedback, null, createElement(Content, { block: { ...block, id: 107, slug: "projects-hub-hero", description: null, updated_at: "isolated-revision" }, config: hub.asProjectsHubHeroConfig({ primaryCtaLabel: "إجراء أول" }), assignmentContext: context, projectDetailHeroEditorLinks: null, topicCategoryOptions: [], updateAction: () => { throw new Error("SSR cannot submit"); } })));
      },
      hubCreate() {
        const manager = pageCompositionAst(read("src/app/admin/pages-blocks/blocks/hero/HeroManagerClient.tsx"));
        const mounts = manager.owned("HeroCtaFields"); assert.equal(mounts.length, 1);
        const mount = mounts[0]!;
        assert.equal(manager.attr(mount, "linkSource"), '"project-domain"');
        assert.equal(manager.attr(mount, "primaryLabel"), "{createProjectsHubConfig.primaryCtaLabel}");
        assert.ok(manager.canonical("HeroCtaFields", "/[id]/HeroCtaFields"));
        let branch: ts.Node | undefined = mount.parent;
        while (branch && !ts.isConditionalExpression(branch)) branch = branch.parent;
        assert.ok(branch && ts.isConditionalExpression(branch) && branch.condition.getText(manager.tree) === 'createVariant === "projects-hub"');
        const output = ts.transpileModule(`const value = (${mount.getText(manager.tree)});`, { compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 } }).outputText;
        const element = new Function("React", "HeroCtaFields", "createProjectsHubConfig", output + "\nreturn value;")({ createElement }, HeroCta, hub.asProjectsHubHeroConfig({}));
        return renderToStaticMarkup(createElement(Feedback, null, element));
      },
      featured: () => shared.featured("isolated-featured"),
      feed: () => shared.feed(),
    };
  };
  const library = pageCompositionAst(read("src/app/admin/pages-blocks/blocks/cta/page.tsx"));
  const options = library.owned("BlockModuleManagerClient")[0]!.attributes.properties.find((item): item is ts.JsxAttribute => ts.isJsxAttribute(item) && item.name.getText(library.tree) === "variantOptions")?.initializer;
  assert.ok(options && ts.isJsxExpression(options) && options.expression && ts.isArrayLiteralExpression(options.expression));
  const variants = options.expression.elements.map(row => { assert.ok(ts.isArrayLiteralExpression(row) && row.elements[0] && ts.isStringLiteral(row.elements[0])); return row.elements[0].text; });
  const baseline = createHarness();
  const assertTextPanelHeader = (html: string) => {
    const dom = pageCompositionAst(`<main>${html}</main>`);
    const panel = dom.owned("div").find(node => dom.attr(node, "role") === '"tabpanel"' && dom.attr(node, "id")?.endsWith('-panel-content"'));
    assert.ok(panel && ts.isJsxElement(panel.parent), "The actual CTA Text tab panel must exist");
    const within = (node: ts.Node) => dom.inside(node, panel.parent);
    const headers = dom.owned("header").filter(within);
    assert.equal(headers.length, 1, "The Text panel has exactly one functional Section Header, without a second heading Card");
    const header = headers[0]!;
    assert.equal(dom.attr(header, "data-admin-tab-section-heading"), '"content"');
    assert.equal(dom.attr(header, "data-admin-tab-section-presentation"), '"premium"');
    assert.ok(ts.isJsxElement(header.parent));
    const heading = dom.nodes.filter(node => within(node) && dom.attr(node, "role") === '"heading"' && dom.attr(node, "aria-level") === '"2"');
    assert.equal(heading.length, 1, "Field Cards must not repeat the functional Section heading");
    assert.ok(dom.inside(heading[0]!, header.parent));
    assert.ok(header.parent.getText(dom.tree).includes("نصوص الدعوة للإجراء"));
    assert.equal(dom.owned("svg").filter(node => dom.inside(node, header.parent)).length, 1, "The canonical Section Header retains its shared icon");
    assert.equal(dom.nodes.filter(node => dom.inside(node, header.parent) && dom.attr(node, "data-admin-tab-section-accent") === '"premium"').length, 1);
    assert.equal(dom.nodes.filter(node => within(node) && dom.attr(node, "data-module-editor-control-row") === '""').length, 4, "The original four formatting Cards remain inside the Text panel");
    return header.parent.getText(dom.tree);
  };
  let nativeStates = 0;
  for (const variant of variants) for (const flags of [true, false]) {
    const html = baseline.cta(variant, flags), dom = pageCompositionAst(`<main>${html}</main>`), native = ctaNativeProjection(html);
    assert.equal(dom.owned("form").length, 1, "Actual CTA owns one Runtime form");
    assert.equal(dom.owned("div").filter(node => dom.attr(node, "role") === '"tabpanel"').length, 5, "Inactive tabs remain mounted with their native values");
    for (const name of ["name", "id", "slug", "variant", "style_preset", "eyebrow", "title", "description", "highlight", "primary_cta_label", "secondary_cta_label", "background_image", "background_style"]) assert.equal(native.filter(row => row.name === name).length, 1, `${variant}: one original ${name} binding`);
    assert.equal(native.find(row => row.name === "variant")?.value, variant);
    assert.equal(native.find(row => row.name === "name")?.value, "دعوة محفوظة");
    assert.equal(native.find(row => row.name === "name")?.required, true);
    assert.equal(native.find(row => row.name === "show_title")?.value, String(flags));
    assert.equal(native.find(row => row.name === "cta_bold")?.value, String(flags));
    assert.equal(native.find(row => row.name === "primary_cta_link_target")?.value, "_blank");
    assert.equal(native.find(row => row.name === "secondary_cta_link_anchor")?.value, "team");
    assert.equal(native.filter(row => row.type === "number").length, 0, "CTA has no numeric-domain field to invent or resize");
    assert.equal(dom.owned("div").filter(node => dom.attr(node, "data-admin-field-geometry") === '"compact"').length, 5);
    assert.ok(html.includes('data-module-editor-header-actions=""') && !html.includes('data-module-editor-visibility-placement="title"'));
    assert.ok(!html.includes("admin-module-control-header-default"));
    assertManualButtonComposition(html);
    const textHeader = assertTextPanelHeader(html);
    if (nativeStates === 0) {
      assert.throws(() => assertTextPanelHeader(html.replace(textHeader, textHeader + textHeader)), /exactly one functional Section Header/);
      assert.throws(() => assertTextPanelHeader(html.replace(textHeader, "")), /exactly one functional Section Header/);
    }
    nativeStates++;
  }
  check("Actual CTA editor preserves all five mounted tabs, native controls, values, link tuples, unchecked formatting and required validation across three variants ×two states", true);

  const fieldOwnerFile = "src/components/admin/ui/AdminForm.tsx", fieldOwnerSource = read(fieldOwnerFile);
  assert.equal(fieldOwnerSource.split("label != null || required").length, 2);
  const emptyCaption = createHarness(new Map([[fieldOwnerFile, fieldOwnerSource.replace("label != null || required", "true")]]));
  const captionCases = [
    { name: "CTA", before: () => baseline.cta(), changed: () => emptyCaption.cta(), inspect: assertManualButtonComposition },
    ...(["home-cinematic", "internal-page"] as const).map(variant => ({ name: variant, before: () => baseline.hero(variant), changed: () => emptyCaption.hero(variant), inspect: assertManualButtonComposition })),
    { name: "projects-hub Edit", before: () => baseline.hero("projects-hub"), changed: () => emptyCaption.hero("projects-hub"), inspect: assertDomainButtonComposition },
    { name: "Content 107", before: () => baseline.content107(), changed: () => emptyCaption.content107(), inspect: assertDomainButtonComposition },
    { name: "projects-hub Create", before: () => baseline.hubCreate(), changed: () => emptyCaption.hubCreate(), inspect: assertDomainButtonComposition },
  ];
  for (const item of captionCases) {
    item.inspect(item.before());
    const changed = item.changed();
    assert.deepEqual(ctaNativeProjection(changed), ctaNativeProjection(item.before()));
    assert.throws(() => item.inspect(changed), /must not leave an empty label/, `${item.name}: a shared empty-caption regression must be rejected`);
  }
  let manualLinkStates = 0;
  for (const linkMode of ["mixed", "none", "pages"] as const) {
    for (const variant of variants) { assertManualButtonComposition(baseline.cta(variant, true, linkMode)); manualLinkStates++; }
    for (const variant of ["home-cinematic", "internal-page"] as const) { assertManualButtonComposition(baseline.hero(variant, linkMode)); manualLinkStates++; }
  }
  const detailDom = pageCompositionAst(`<main>${baseline.hero("project-detail")}</main>`);
  assert.equal(detailDom.owned("input").filter(node => ['"primary_cta_label"', '"secondary_cta_label"'].includes(detailDom.attr(node, "name") ?? "")).length, 0, "Project-detail keeps its derived action controls instead of authored button text");
  assert.equal(detailDom.owned("div").filter(node => detailDom.attr(node, "data-admin-link-field") !== undefined).length, 0);
  for (const managerFile of ["src/components/admin/page-blocks/BlockModuleManagerClient.tsx", "src/app/admin/pages-blocks/blocks/hero/HeroManagerClient.tsx"]) {
    const ast = pageCompositionAst(read(managerFile));
    assert.equal(ast.owned("input").filter(node => ['"primary_cta_label"', '"secondary_cta_label"'].includes(ast.attr(node, "name") ?? "")).length, 0, "Quick Create does not acquire invented authored text controls; its real domain mount is tested separately");
  }
  check("Both manual buttons/Links cover all three CTA variants and both manual Hero variants, while three actual domain mounts retain their single full-width details text and project-detail/Create exceptions remain functional", true);
  const termFile = "src/lib/page-blocks/module-editor-presentation-contract.ts", termSource = read(termFile);
  let terminologyPropagationComparisons = 0;
  for (const key of Object.keys(canonicalButtonTerms()) as ButtonTermKey[]) {
    const current = canonicalButtonTerms()[key], needle = `labelAr: ${JSON.stringify(current)}`;
    assert.equal(termSource.split(needle).length, 2);
    const mutatedTerm = `مصطلح معزول ${key}`, terms = { ...canonicalButtonTerms(), [key]: mutatedTerm };
    const termChanged = createHarness(new Map([[termFile, termSource.replace(needle, `labelAr: ${JSON.stringify(mutatedTerm)}`)]]));
    for (const variant of variants) {
      const html = termChanged.cta(variant); assertManualButtonComposition(html, terms);
      assert.deepEqual(ctaNativeProjection(html), ctaNativeProjection(baseline.cta(variant)), "A central term change preserves every ordered native value"); terminologyPropagationComparisons++;
    }
    for (const variant of ["home-cinematic", "internal-page"] as const) {
      const html = termChanged.hero(variant); assertManualButtonComposition(html, terms);
      assert.deepEqual(ctaNativeProjection(html), ctaNativeProjection(baseline.hero(variant))); terminologyPropagationComparisons++;
    }
  }
  const heroCtaSource = read("src/app/admin/pages-blocks/blocks/hero/[id]/HeroCtaFields.tsx");
  assertHeroCtaSectionComposition(heroCtaSource);
  for (const key of ["primaryButtonText", "secondaryButtonText", "primaryButtonLink", "secondaryButtonLink"] as const) {
    const attribute = key.endsWith("Text") ? "aria-label" : "label";
    const localHeroCaption = heroCtaSource.replace(`${attribute}={MODULE_EDITOR_TERMINOLOGY.${key}.labelAr}`, `${attribute}="Local override"`);
    assert.notEqual(localHeroCaption, heroCtaSource);
    assert.throws(() => assertHeroCtaSectionComposition(localHeroCaption), "A local caption literal cannot override the shared terminology owner");
  }
  check("Four canonical button/link terms propagate independently across all five manual compositions; shared nullable-caption regressions and four Hero literal overrides are rejected", true);

  const beforeHashes = [editorFile, "src/app/admin/pages-blocks/blocks/hero/[id]/HeroEditClient.tsx", "src/components/admin/page-blocks/FeaturedModuleEditClient.tsx", "src/components/admin/page-blocks/FeedModuleEditClient.tsx"].map(file => createHash("sha256").update(read(file)).digest("hex"));
  const representatives = ["cta", "hero", "featured", "feed"] as const;
  const originalMarkup = Object.fromEntries(representatives.map(name => [name, baseline[name]()]));
  let propagationComparisons = 0;
  const probes = [
    { file: "src/lib/admin/admin-ui-styles.ts", from: 'self: "px-3 py-1.5"', to: 'self: "px-3 py-2"', marker: "px-3 py-2" },
    { file: "src/components/admin/ui/AdminForm.tsx", from: 'ADMIN_FORM_STACK_CLASS_NAME = "space-y-5"', to: 'ADMIN_FORM_STACK_CLASS_NAME = "space-y-6"', marker: "space-y-6" },
    { file: "src/components/admin/ui/AdminFormSwitch.tsx", from: 'className="relative inline-flex h-5 w-9 shrink-0"', to: 'className="relative inline-flex h-5 w-10 shrink-0"', marker: "h-5 w-10" },
  ];
  for (const probe of probes) {
    const source = read(probe.file); assert.equal(source.split(probe.from).length, 2, "A central probe changes exactly one existing owner decision");
    const changed = createHarness(new Map([[probe.file, source.replace(probe.from, probe.to)]]));
    for (const name of representatives) {
      const html = changed[name]();
      assert.notEqual(html, originalMarkup[name]); assert.ok(html.includes(probe.marker), `${name} inherits ${probe.file}`);
      assert.deepEqual(ctaNativeProjection(html), ctaNativeProjection(originalMarkup[name]!), "Central Presentation changes no ordered native value or validation");
      propagationComparisons++;
    }
  }
  assert.deepEqual([editorFile, "src/app/admin/pages-blocks/blocks/hero/[id]/HeroEditClient.tsx", "src/components/admin/page-blocks/FeaturedModuleEditClient.tsx", "src/components/admin/page-blocks/FeedModuleEditClient.tsx"].map(file => createHash("sha256").update(read(file)).digest("hex")), beforeHashes);
  check("Three isolated existing owner decisions propagate to actual CTA/Hero/Featured/Feed consumers with ordered native/validation parity and zero consumer-file edits", true);
  await verifyCtaLifecycle();
  console.log(`EVIDENCE ${JSON.stringify({ scope: "cta-family-canonical-adoption", variants, nativeStates, manualLinkStates, domainMounts: 3, sourceNegatives: sourceMutants.length, publicContextNegatives: 2, textHeaderStates: nativeStates, textHeaderNegatives: 2, emptyCaptionNegatives: captionCases.length, heroTerminologyOverrideNegatives: 4, terminologyPropagationComparisons, centralOwnerProbes: probes.length, propagationComparisons, productSourceWrites: 0, hostedWrites: 0, browserProof: false })}`);
}

async function verifyCardsLifecycle() {
  const { harness, state, pages } = createBlockLifecycleHarness("cards");
  const actions = harness.load(resolve(ROOT, "src/app/admin/pages-blocks/blocks/cards/actions.ts")) as typeof import("../src/app/admin/pages-blocks/blocks/cards/actions.ts");
  const route = harness.load(resolve(ROOT, "src/app/admin/pages-blocks/blocks/cards/[id]/page.tsx")) as typeof import("../src/app/admin/pages-blocks/blocks/cards/[id]/page.tsx");
  const loader = harness.load(resolve(ROOT, "src/lib/page-blocks/load-page-blocks.ts")) as typeof import("../src/lib/page-blocks/load-page-blocks.ts");
  const Section = harness.load(resolve(ROOT, "src/components/sections/CardsSection.tsx")).default as typeof import("../src/components/sections/CardsSection.tsx").default;
  const form = (name = "بطاقات محفوظة") => {
    const data = new FormData();
    for (const [key, value] of Object.entries({ name, slug: "isolated-cards", variant: "glass", style_preset: "premium-dark", status: "unpublished", eyebrow: "تمهيد محفوظ", title: "عنوان محفوظ", description: "وصف محفوظ", columns: "4", show_title: "true", title_bold: "true", title_alignment: "center", item_0_icon: "01", item_0_title: "بطاقة أولى", item_0_body: "وصف أول\nسطر ثان", item_0_link_kind: "external", item_0_link_href: "https://example.com/cards", item_0_link_target: "_blank", item_1_title: "بطاقة ثانية", item_1_body: "وصف ثان", item_1_link_kind: "static_route", item_1_link_href: "/about", item_1_link_route_key: "about", item_1_link_target: "_self", item_1_link_anchor: "team" })) data.set(key, value);
    return data;
  };
  let checks = 0;
  const prove = (condition: unknown, message: string) => { assert.ok(condition, message); checks++; };
  const idle = { status: "idle", mode: "create", revision: 0, title: "", message: "" } as const;
  const submitted = form(), created = await actions.createCardsBlock(idle, submitted);
  prove(created.status === "success" && typeof created.entityId === "number", "Actual Cards Create returns its structured identity");
  const id = Number(created.entityId);
  prove(state.rows.length === 1 && state.writes === 1 && state.rows[0]!.status === "unpublished", "Quick Create preserves unpublished default and one original insert");
  prove(created.editHref === `/admin/pages-blocks/blocks/cards/${id}`, "Create-to-Edit retains its actual route and identity");
  const readEditor = async () => {
    const element = await route.default({ params: Promise.resolve({ id: String(id) }), searchParams: { saved: "1" } });
    assert.ok(isValidElement(element));
    return element.props as React.ComponentProps<typeof import("../src/components/admin/page-blocks/CardsModuleEditClient.tsx").default>;
  };
  let props = await readEditor();
  prove(props.config.columns === 4 && props.config.items?.length === 2 && props.config.items[0]!.body === "وصف أول\nسطر ثان", "Actual Edit normalizer reads preserved columns, ordered items and multiline values");
  prove(props.config.items?.[0]?.link?.target === "_blank" && props.config.items?.[1]?.link?.anchor === "team", "Create readback preserves the two canonical link tuples");
  submitted.set("id", String(id)); submitted.set("title", "عنوان بعد الحفظ"); submitted.set("status", "published");
  submitted.append("page_ids", "36"); submitted.append("page_ids", "37"); submitted.append("page_ids", "36");
  let redirect = "";
  try { await actions.updateCardsBlock(submitted); } catch (error) { assert.ok(error instanceof Error && "href" in error); redirect = String(error.href); }
  prove(redirect.includes(`/cards/${id}?saved=1`), "Actual Update preserves its saved redirect");
  props = await readEditor();
  prove(props.config.title === "عنوان بعد الحفظ" && props.assignmentContext.assignments.map(row => row.page_id).join(",") === "36,37", "Save/readback reaches the actual atomic composition owner with normalized page IDs");
  const publicState = await loader.loadPageBlockStateBySlug(pages[0]!.slug), publicBlock = publicState.blocks[0];
  prove(publicState.blocks.length === 1 && publicBlock?.templateId === id && publicBlock.assignmentId === 1200, "Actual public load preserves Template and Assignment identities");
  assert.ok(publicBlock && publicBlock.blockType === "cards");
  const html = renderToStaticMarkup(createElement(Section, { block: publicBlock }));
  prove(html.includes("عنوان بعد الحفظ") && html.includes('href="https://example.com/cards"') && html.includes('href="/about#team"'), "Actual Cards public renderer consumes saved text and resolved destinations");
  const assertPublicTargets = (ownerHarness: ReturnType<typeof createRemainingContentOwnerHarness>) => {
    const Generic = ownerHarness.load(resolve(ROOT, "src/components/sections/CardsSection.tsx")).default as typeof Section;
    const Contact = ownerHarness.load(resolve(ROOT, "src/components/contact/ContactFloatingTrustCards.tsx")).default as typeof import("../src/components/contact/ContactFloatingTrustCards.tsx").default;
    const mapper = ownerHarness.load(resolve(ROOT, "src/components/contact/contact-cms-mappers.ts")) as typeof import("../src/components/contact/contact-cms-mappers.ts");
    for (const rendered of [renderToStaticMarkup(createElement(Generic, { block: publicBlock })), renderToStaticMarkup(createElement(Contact, { cmsCards: mapper.mapContactTrustCardsBlock(publicBlock) }))]) {
      const ast = pageCompositionAst(`<main>${rendered}</main>`), anchors = ast.owned("a");
      const external = anchors.find(anchor => ast.attr(anchor, "href") === '"https://example.com/cards"');
      const internal = anchors.find(anchor => ast.attr(anchor, "href") === '"/about#team"');
      assert.ok(external && internal);
      assert.equal(ast.attr(external, "target"), '"_blank"'); assert.equal(ast.attr(external, "rel"), '"noreferrer"');
      assert.equal(ast.attr(internal, "target"), undefined); assert.equal(ast.attr(internal, "rel"), undefined);
    }
  };
  assertPublicTargets(harness);
  for (const [file, from, to] of [
    ["src/components/sections/CardsSection.tsx", 'target={item.target === "_blank" ? "_blank" : undefined}', "target={undefined}"],
    ["src/components/contact/ContactFloatingTrustCards.tsx", 'target={item.target === "_blank" ? "_blank" : undefined}', "target={undefined}"],
    ["src/components/contact/contact-cms-mappers.ts", "target: item.target,", "target: undefined,"],
  ]) {
    const original = read(file!), mutant = original.replace(from!, to!); assert.notEqual(mutant, original);
    assert.throws(() => assertPublicTargets(createBlockLifecycleHarness("cards", new Map([[file!, mutant]])).harness));
  }
  prove(true, "Saved Link targets reach actual Generic and Contact public presenters; absent/default target remains unchanged and three dropped-binding regressions fail");
  state.assignments[0]!.is_visible = false;
  const hidden = await loader.loadPageBlockStateBySlug(pages[0]!.slug);
  prove(hidden.blocks.length === 0 && hidden.hasAnyAssignmentRows && hidden.blockStates[0]?.publiclyVisible === false, "Hidden assignment stays managed without fallback content");
  state.assignments[0]!.is_visible = true; state.rows[0]!.status = "unpublished";
  const unpublished = await loader.loadPageBlockStateBySlug(pages[0]!.slug);
  prove(unpublished.blocks.length === 0 && unpublished.hasAnyAssignmentRows, "Unpublished Cards remain absent from public render");
  state.rows[0]!.status = "published";
  const empty = await loader.loadPageBlockStateBySlug("unassigned-fixture");
  prove(empty.blocks.length === 0 && !empty.hasAnyAssignmentRows, "Empty page differs from hidden assigned content");
  state.failRead = true; const failed = await loader.loadPageBlockStateBySlug(pages[0]!.slug); state.failRead = false;
  prove(failed.hasCompositionError && failed.blocks.length === 0, "Assignment read failure is explicit and fail closed");
  const command = new FormData(); command.set("id", String(id));
  const duplicated = await actions.duplicateCardsBlock(command), duplicate = state.rows.find(row => row.id !== id)!;
  prove(duplicated.completion === "committed" && state.rows.length === 2, "Actual Duplicate returns committed identity");
  prove(duplicate.status === "unpublished" && JSON.stringify(duplicate.config) === JSON.stringify(state.rows[0]!.config), "Duplicate retains all ordered Cards and link values and starts unpublished");
  prove(state.assignments.every(row => row.template_id === id), "Duplicate creates no page assignments");
  command.set("id", String(duplicate.id)); const deleted = await actions.deleteCardsBlock(command);
  prove(deleted.completion === "committed" && state.rows.length === 1, "Actual Delete retains the existing command lifecycle");
  const beforeInvalid = state.writes;
  const invalidName = await actions.createCardsBlock(idle, form(""));
  prove(invalidName.status === "error" && invalidName.focusTarget === "name" && state.writes === beforeInvalid, "Name validation rejects before writing");
  const conflict = await actions.createCardsBlock(idle, form());
  prove(conflict.status === "error" && conflict.focusTarget === "slug" && state.writes === beforeInvalid, "Duplicate slug returns its original field feedback");
  for (const key of ["item_0_title", "item_0_body"]) {
    const invalid = form(); invalid.set("slug", `invalid-${key}`); invalid.set(key, " ");
    const result = await actions.createCardsBlock(idle, invalid);
    assert.ok(typeof result.message === "string", "Invalid Cards must retain their explicit validation message");
    prove(result.status === "error" && result.message.includes("تحتاج عنوانًا ووصفًا مختصرًا") && state.writes === beforeInvalid, "Card title/body validation retains its message and does not write");
  }
  state.denied = true; await assert.rejects(actions.createCardsBlock(idle, form()), /Unauthorized/u); state.denied = false;
  prove(state.writes === beforeInvalid, "Denied Create performs no domain write");
  state.failInsert = true; const broken = form(); broken.set("slug", "failed-create");
  const createError = await actions.createCardsBlock(idle, broken); state.failInsert = false;
  prove(createError.status === "error" && state.writes === beforeInvalid, "Insert failure cannot become successful Create");
  const beforeFailure = JSON.stringify([state.rows, state.assignments]);
  state.failRpc = true; await assert.rejects(actions.updateCardsBlock(submitted), /isolated atomic save failure/u); state.failRpc = false;
  prove(state.writes === beforeInvalid && JSON.stringify([state.rows, state.assignments]) === beforeFailure, "Atomic save failure retains previous rows and assignments");
  state.mediaWarning = true; const warned = form(); warned.set("slug", "media-warning");
  const warning = await actions.createCardsBlock(idle, warned); state.mediaWarning = false;
  prove(warning.status === "warning" && typeof warning.entityId === "number", "Committed media synchronization warning retains created identity");
  const bulk = new FormData(); bulk.append("ids", String(id));
  for (const [action, status] of [["hide", "unpublished"], ["publish", "published"]]) {
    bulk.set("bulk_action", action!); await actions.bulkCardsBlocks(bulk);
    prove(state.rows.find(row => row.id === id)?.status === status, "Actual Bulk command retains publication transition");
  }
  const beforeUnsupportedBulk = state.writes;
  bulk.set("bulk_action", "show");
  await assert.rejects(actions.bulkCardsBlocks(bulk), /Unsupported page block bulk action/u);
  prove(state.writes === beforeUnsupportedBulk, "Cards rejects the separate Hero show token without changing publication");
  prove(state.audits.length >= 6 && state.revalidations.length >= 6, "Actual lifecycle delegates Audit and bounded invalidation to existing owners");
  check(`Actual Cards Create/Read/Edit/Save/Assignments/Public/Duplicate/Delete/Validation/Failure/Warning/Bulk pass ${checks} isolated assertions`, true);
  console.log(`EVIDENCE ${JSON.stringify({ scope: "cards-isolated-lifecycle", checks, actualOwners: ["Cards Actions", "saveModuleTemplateWithPageAssignments", "CardsBlockEditPage", "loadPageBlockStateBySlug", "resolveCardsBlockConfigLinks", "CardsSection"], sqlExecuted: false, hostedWrites: 0, realPermissionsOrPersistentCache: false })}`);
}

async function verifyCardsStructuralProjection() {
  const react = await jiti.import<typeof import("react")>("react");
  const file = "src/components/admin/page-blocks/editors/AdminCardsItemsField.tsx", original = read(file);
  const exercise = (source = original) => {
    let rows: unknown, notifications = 0;
    const harness = createRemainingContentOwnerHarness(ROOT, { sourceOverrides: new Map([[file, source]]), additionalPorts: new Map<string, unknown>([
      ["react", { ...react, useState(initial: () => unknown) { rows ??= initial(); return [rows, (update: unknown) => { rows = typeof update === "function" ? update(rows) : update; }]; } }],
      ["src/components/admin/ui/AdminFormRuntime", { useOptionalAdminFormRuntime: () => ({ notifyProjectionChange() { notifications++; } }) }],
      ["next/navigation", { usePathname: () => "/admin/pages-blocks/blocks/cards/701", useRouter: () => ({}), useSearchParams: () => new URLSearchParams() }],
      ["next/link", { __esModule: true, default: () => null }], ["next/image", { __esModule: true, default: () => null }],
    ]) });
    const Items = harness.load(resolve(ROOT, file)).default as typeof import("../src/components/admin/page-blocks/editors/AdminCardsItemsField.tsx").default;
    const props = { items: [{ title: "أولى", body: "وصف أول", link: { link_kind: "static_route" as const, href: "/about", anchor: "team" } }, { title: "ثانية", body: "وصف ثان" }], minItems: 1, maxItems: 3 };
    const nodes = () => {
      const result: Record<string, unknown>[] = [];
      const visit = (node: unknown) => {
        if (Array.isArray(node)) { node.forEach(visit); return; }
        if (!isValidElement<Record<string, unknown>>(node)) return;
        result.push(node.props); for (const value of Object.values(node.props)) if (typeof value !== "function") visit(value);
      };
      visit(Items(props)); return result;
    };
    const click = (label: string) => {
      const node = nodes().find(row => row["aria-label"] === label || Array.isArray(row.children) && row.children.includes(label));
      assert.ok(node && typeof node.onClick === "function", `Actual Cards action ${label} exists`); node.onClick();
    };
    const add = () => {
      const node = nodes().find(row => row.variant === "gold" && typeof row.onClick === "function");
      assert.ok(node && typeof node.onClick === "function"); node.onClick();
    };
    const native = () => nodes().filter(row => typeof row.name === "string").map(row => [row.name, row.value]);
    const initial = native();
    click("تحريك البطاقة 1 لأعلى"); assert.equal(notifications, 0, "Boundary movement does not claim a projection mutation"); assert.deepEqual(native(), initial);
    click("تحريك البطاقة 1 لأسفل"); assert.equal(notifications, 1); assert.notDeepEqual(native(), initial);
    assert.equal((rows as { link?: { anchor?: string } }[])[1]?.link?.anchor, "team", "Moving a row keeps its link tuple attached");
    click("تحريك البطاقة 2 لأعلى"); assert.equal(notifications, 2); assert.deepEqual(native(), initial, "Restoring order restores the original native projection");
    add(); assert.equal(notifications, 3); assert.notDeepEqual(native(), initial);
    add(); assert.equal(notifications, 3, "Max-row no-op produces no projection notification");
    click("حذف البطاقة 3"); assert.equal(notifications, 4); assert.deepEqual(native(), initial, "Add/remove restoration retains the original serialized fields");
    click("حذف البطاقة 2"); assert.equal(notifications, 5);
    const one = native(); click("حذف البطاقة 1"); assert.equal(notifications, 5); assert.deepEqual(native(), one, "Min-row no-op retains the projection");
  };
  exercise();
  assert.equal(original.split("formRuntime?.notifyProjectionChange();").length, 4);
  for (let index = 0; index < 3; index++) {
    let occurrence = 0;
    const mutant = original.replaceAll("formRuntime?.notifyProjectionChange();", match => occurrence++ === index ? "" : match);
    assert.throws(() => exercise(mutant), "Each successful structural mutation must notify the existing Form Runtime projection owner");
  }
  check("Actual Cards Add/Move/Delete notify canonical Form projection; restored projections, link tuples, min/max no-ops and three lost-notification regressions are protected", true);
}

async function verifyCardsLinkProjection() {
  const react = await jiti.import<typeof import("react")>("react");
  const file = "src/components/admin/ui/AdminLinkField.tsx", original = read(file);
  const exercise = (controlled: boolean, runtime: boolean, source = original) => {
    const cells: unknown[] = [], events: string[] = []; let cursor = 0;
    type Link = import("../src/lib/admin/links/types.ts").AdminLinkValue;
    let value: Link = { link_kind: "external", href: "https://example.com/original", target: "_blank" };
    const harness = createRemainingContentOwnerHarness(ROOT, { sourceOverrides: new Map([[file, source]]), additionalPorts: new Map<string, unknown>([
      ["react", { ...react, useMemo: (fn: () => unknown) => fn(), useEffect() {}, useState(initial: unknown) { const index = cursor++; if (!(index in cells)) cells[index] = typeof initial === "function" ? initial() : initial; return [cells[index], (update: unknown) => { cells[index] = typeof update === "function" ? update(cells[index]) : update; if (index === 0) events.push("state"); }]; } }],
      ["src/components/admin/ui/AdminFormRuntime", { useOptionalAdminFormRuntime: () => runtime ? { notifyProjectionChange() { events.push("notify"); } } : null }],
      ["next/navigation", { unstable_rethrow() {}, usePathname: () => "/admin/pages-blocks/blocks/cards/701", useRouter: () => ({}), useSearchParams: () => new URLSearchParams() }],
      ["next/link", { __esModule: true, default: () => null }], ["next/image", { __esModule: true, default: () => null }],
    ]) });
    const Field = harness.load(resolve(ROOT, file)).default as typeof import("../src/components/admin/ui/AdminLinkField.tsx").default;
    const nodes = () => {
      cursor = 0; const result: Record<string, unknown>[] = [];
      const visit = (node: unknown) => { if (Array.isArray(node)) return node.forEach(visit); if (!isValidElement<Record<string, unknown>>(node)) return; result.push(node.props); for (const child of Object.values(node.props)) if (typeof child !== "function") visit(child); };
      visit(Field({ prefix: "item_0", label: "رابط", showAnchor: true, defaultValue: value, ...(controlled ? { controlledValue: value, onControlledChange(next: Link) { value = next; events.push("controlled"); } } : {}) })); return result;
    };
    const native = () => nodes().filter(node => typeof node.name === "string").map(node => [node.name, node.value]);
    assert.equal(native().length, controlled ? 0 : 7, "Controlled links keep callback ownership; uncontrolled links retain their seven native tuple fields");
    const clear = nodes().find(node => node.variant === "danger"); assert.ok(clear && typeof clear.onClick === "function"); clear.onClick();
    assert.deepEqual(events, [controlled ? "controlled" : "state", ...(runtime ? ["notify"] : [])], "Link value commits before projection notification");
    if (!controlled) assert.equal(native().find(([name]) => name === "item_0_link_kind")?.[1], "none"); else assert.equal(value.link_kind, "none");
    const choose = nodes().find(node => node.variant === "gold"); assert.ok(choose && typeof choose.onClick === "function"); choose.onClick();
    const picker = nodes().find(node => typeof node.onSelect === "function"); assert.ok(picker && typeof picker.onSelect === "function");
    const before = events.length; picker.onSelect({ link_kind: "static_route", href: "/about", meta: { route_key: "about" }, target: "_self" });
    assert.deepEqual(events.slice(before), [controlled ? "controlled" : "state", ...(runtime ? ["notify"] : [])], "Picker selection commits through the same Link owner");
    const anchor = nodes().find(node => node.placeholder === "team"); assert.ok(anchor && typeof anchor.onChange === "function");
    const previous = events.length; anchor.onChange({ target: { value: " #team " } });
    assert.deepEqual(events.slice(previous), [controlled ? "controlled" : "state", ...(runtime ? ["notify"] : [])], "Anchor edits preserve callback order and notify the same projection owner");
    if (!controlled) assert.equal(native().find(([name]) => name === "item_0_link_anchor")?.[1], "team"); else assert.equal(value.anchor, "team");
  };
  for (const controlled of [false, true]) for (const runtime of [false, true]) exercise(controlled, runtime);
  const mutant = original.replace("formRuntime?.notifyProjectionChange();", ""); assert.notEqual(mutant, original);
  for (const controlled of [false, true]) assert.throws(() => exercise(controlled, true, mutant));
  for (const consumer of ["src/components/admin/page-blocks/CardsModuleEditClient.tsx", "src/components/admin/page-blocks/CtaModuleEditClient.tsx", "src/app/admin/pages-blocks/blocks/hero/[id]/HeroCtaFields.tsx"]) {
    const ast = pageCompositionAst(read(consumer)); assert.ok((ast.canonical("AdminLinkField", "/AdminLinkField") || ast.canonical("AdminLinkField", "/ui")) && ast.owned("AdminLinkField").length > 0, "Cards, CTA and Hero delegate their manual destinations to the one Link owner");
  }
  check("Actual shared Link clear/picker/anchor callbacks preserve controlled/uncontrolled and outside-Runtime contracts, notify after value commit, and reject lost-notification regressions for Cards/CTA/Hero", true);
}

async function verifyCardsFamilyAdoption() {
  const file = "src/components/admin/page-blocks/CardsModuleEditClient.tsx", source = read(file);
  const inspect = (input: string) => {
    const ast = pageCompositionAst(input), runtimes = ast.owned("AdminFormRuntime"), feedback = ast.owned("BlockEditorSaveFeedback");
    assert.ok(ast.canonical("AdminFormRuntime", "/ui/AdminFormRuntime") && ast.canonical("BlockEditorSaveFeedback", "/BlockEditorContextHeader"));
    assert.equal(ast.owned("form").length, 0); assert.equal(runtimes.length, 1); assert.equal(feedback.length, 1);
    for (const [name, value] of [["key", "{block.id}"], ["mode", '"edit"'], ["entityKey", '{`block-template-cards:${block.id}`}'], ["savedRevision", "{block.updated_at}"], ["redirectAction", "{updateAction}"]]) assert.equal(ast.attr(runtimes[0]!, name!), value);
    for (const name of ["entityKey", "savedRevision"]) assert.equal(ast.attr(feedback[0]!, name), ast.attr(runtimes[0]!, name));
    assert.equal(ast.attr(ast.owned("ModuleEditorIdentitySection")[0]!, "fieldRows"), '"inline"');
    const link = ast.owned("AdminLinkField")[0]!;
    assert.equal(ast.attr(link, "controlSize"), '"compact"'); assert.equal(ast.attr(link, "anchorLayout"), '"inline"');
    assert.ok(link.attributes.properties.some(prop => ts.isJsxAttribute(prop) && prop.name.getText(ast.tree) === "showAnchor"));
  };
  inspect(source);
  const mutants = [source.replaceAll("AdminFormRuntime", "ParallelRuntime"), source.replaceAll("BlockEditorSaveFeedback", "ParallelFeedback"), source.replace('fieldRows="inline"', ""), source.replace('savedRevision={block.updated_at}', ""), source.replace('controlSize="compact"', 'controlSize="default"'), source.replace('anchorLayout="inline"', "")];
  for (const mutant of mutants) { assert.notEqual(mutant, source); assert.throws(() => inspect(mutant)); }
  check(`Cards Runtime/Feedback/Identity/Link ownership rejects ${mutants.length} regressions`, true);
  const render = createBlockFamilyPresentationHarness;
  const baseline = render(), native = ctaNativeProjection(baseline.cards()), dom = pageCompositionAst(`<main>${baseline.cards()}</main>`);
  assert.equal(dom.owned("form").length, 1);
  assert.equal(dom.owned("div").filter(node => dom.attr(node, "role") === '"tabpanel"').length, 3);
  for (const name of ["id", "name", "slug", "variant", "style_preset", "columns", "title", "eyebrow", "description", "item_0_icon", "item_0_title", "item_0_body"]) assert.equal(native.filter(row => row.name === name).length, 1, `${name} remains a unique native binding`);
  assert.equal(native.find(row => row.name === "item_0_link_anchor")?.value, "team");
  const create = ctaNativeProjection(baseline.create());
  assert.equal(create.filter(row => row.name.startsWith("item_0_")).length, 3, "Actual Create repeater has its three original scalar fields and no invented link");
  assert.equal(create.filter(row => row.name.startsWith("item_1_")).length, 0, "Min one padded row is unchanged");
  for (const output of [baseline.cards(), baseline.create()]) assert.ok(output.includes('data-module-editor-repeater-card=""') && output.includes('data-admin-tab-section-presentation="premium"'), "Both consumers resolve the one canonical Panel owner");
  check("Actual Cards Edit and Create repeater retain mounted native fields, original min-row behavior and one canonical Panel", true);
  const repeaterFile = "src/components/admin/page-blocks/editors/AdminCardsItemsField.tsx", repeaterSource = read(repeaterFile);
  const inspectTextComposition = (candidate: string) => {
    const ast = pageCompositionAst(candidate), groups = ast.owned("AdminFormGrid");
    assert.ok(ast.canonical("AdminFormField", "/ui/AdminForm") && ast.canonical("AdminFormGrid", "/ui/AdminFormRuntime"));
    assert.equal(groups.length, 1, "Both scalar Fields must share one canonical Grid");
    const group = groups[0]!;
    assert.equal(ast.attr(group, "columns"), "{1}");
    assert.equal(ast.attr(group, "fieldRows"), '"aligned"');
    for (const name of ["className", "style", "fieldContainers", "columnWidths", "columnRatio", "presentation"]) assert.equal(ast.attr(group, name), undefined, "Cards adopts the bounded plain Grid contract without local geometry or a parallel surface");
    const fields = ["icon", "title"].map(suffix => {
      const input = ast.owned("input").find(node => ast.attr(node, "name") === '{`item_${index}_' + suffix + '`}');
      const field = ast.owned("AdminFormField").find(node => input && ast.inside(input, node.parent));
      assert.ok(field && ts.isJsxElement(field.parent));
      assert.equal(ast.attr(field, "layout"), undefined, "Independent inline rows cannot replace shared label tracks");
      assert.equal(ast.attr(field, "inlineControlWidth"), '"fill"');
      assert.ok(ast.inside(field, group.parent), "Both scalar Fields belong to the same group");
      let parent: ts.Node | undefined = field.parent.parent;
      while (parent && parent !== group.parent) { assert.ok(!ts.isJsxElement(parent), "A rendered wrapper cannot detach a Field from its shared tracks"); parent = parent.parent; }
      assert.ok(parent === group.parent, "The source Field must reach its own shared Grid");
      return field;
    });
    assert.equal(ast.owned("AdminFormField").filter(node => ast.inside(node, group.parent)).length, 2, "Body and specialized Link content remain outside the scalar group");
    assert.equal(ast.owned("textarea").filter(node => ast.inside(node, group.parent)).length, 0);
    return { ast, group, fields };
  };
  const alignedSelectors = [
    "grid-cols-[fit-content(40%)_minmax(0,1fr)]", "gap-y-3",
    "[&>[data-admin-form-field]]:col-span-full",
    "[&>[data-admin-form-field]:not([data-admin-form-field-layout=stack])]:grid",
    "[&>[data-admin-form-field]:not([data-admin-form-field-layout=stack])]:grid-cols-subgrid",
    "[&>[data-admin-form-field]:not([data-admin-form-field-layout=stack])>[data-admin-form-field-label]]:col-start-1",
    "[&>[data-admin-form-field]:not([data-admin-form-field-layout=stack])>[data-admin-form-field-label]]:row-start-1",
    "[&>[data-admin-form-field]:not([data-admin-form-field-layout=stack])>[data-admin-form-field-control]]:col-start-2",
    "[&>[data-admin-form-field]:not([data-admin-form-field-layout=stack])>[data-admin-form-field-control]]:row-start-1",
    "[&>[data-admin-form-field]:not([data-admin-form-field-layout=stack]):not(:has(>[data-admin-form-field-label]))>[data-admin-form-field-control]]:col-span-full",
    "[&>[data-admin-form-field]:not([data-admin-form-field-layout=stack])>[data-admin-form-field-support]]:col-span-full",
    "gap-x-[var(--admin-inline-field-gap)]",
    "[&>[data-admin-form-field]:not([data-admin-form-field-layout=stack])]:gap-x-[var(--admin-inline-field-gap)]",
  ];
  const assertTextWidths = (html: string) => {
    const output = pageCompositionAst('<main>' + html + '</main>');
    const groups = output.nodes.filter(node => output.attr(node, "data-admin-form-field-rows") === '"aligned"');
    assert.equal(groups.length, 1, "Both input edges require a single shared-track group");
    const group = groups[0]!, classes = (output.attr(group, "class") ?? "").replaceAll("&amp;", "&").replaceAll("&gt;", ">").replaceAll("&lt;", "<").replaceAll('"', "").split(/\s+/u);
    for (const token of alignedSelectors) assert.ok(classes.includes(token), "The actual Grid owner must retain " + token);
    assert.equal(output.attr(group, "data-admin-form-inline-frame"), undefined, "The aligned group cannot re-enable independent flex rows");
    assert.equal(output.attr(group, "data-admin-form-field-card-grid"), undefined);
    assert.equal(output.attr(group, "style"), undefined);
    for (const name of ["item_0_icon", "item_0_title"]) {
      const input = output.owned("input").find(node => output.attr(node, "name") === JSON.stringify(name));
      assert.ok(input, name + " remains an actual native input");
      const fields = output.nodes.filter(node => output.attr(node, "data-admin-form-field") === '""' && output.inside(input, node.parent));
      assert.equal(fields.length, 1);
      const field = fields[0]!;
      assert.ok(field.parent.parent === group.parent, "Each Field participates directly in the same two tracks");
      assert.equal(output.attr(field, "data-admin-form-field-layout"), '"auto"', "Shared track alignment owns the row instead of independent flex");
      assert.equal(output.attr(field, "data-admin-form-field-control-width"), '"fill"', name + " must fill the shared control track without a fixed width");
      const controls = output.nodes.filter(node => output.attr(node, "data-admin-form-field-control") === '""' && output.inside(input, node.parent) && output.inside(node, field.parent));
      assert.equal(controls.length, 1);
      assert.equal(output.attr(controls[0]!, "style"), undefined);
      assert.ok(output.attr(input, "class")?.includes("w-full"));
    }
    assert.equal(output.owned("textarea").filter(node => output.inside(node, group.parent)).length, 0);
    assert.equal(output.nodes.filter(node => output.attr(node, "data-admin-link-field") !== undefined && output.inside(node, group.parent)).length, 0);
  };
  const { ast: repeaterAst, group, fields } = inspectTextComposition(repeaterSource);
  const widthMutants: string[] = [];
  for (const field of fields) {
    const opening = field.getText(repeaterAst.tree);
    for (const replacement of ["", "inlineControlWidth={140}"]) {
      const mutant = repeaterSource.slice(0, field.getStart(repeaterAst.tree)) + opening.replace('inlineControlWidth="fill"', replacement) + repeaterSource.slice(field.end);
      assert.notEqual(mutant, repeaterSource);
      widthMutants.push(mutant);
    }
  }
  const groupOpening = group.getText(repeaterAst.tree), titleField = fields[1]!.parent.getText(repeaterAst.tree);
  const independentRows = repeaterSource.replace(groupOpening, "<>").replace("</AdminFormGrid>", "</>").replaceAll('inlineControlWidth="fill"', 'layout="inline" inlineControlWidth="fill"');
  const compositionMutants = [independentRows, repeaterSource.replace('fieldRows="aligned"', ""), repeaterSource.replace(titleField, '<div>' + titleField + '</div>'), repeaterSource.replaceAll('inlineControlWidth="fill"', 'layout="inline" inlineControlWidth="fill"')];
  const previousWidths = render(new Map([[repeaterFile, independentRows]]));
  for (const consumer of ["cards", "create"] as const) {
    assertTextWidths(baseline[consumer]());
    assert.deepEqual(ctaNativeProjection(baseline[consumer]()), ctaNativeProjection(previousWidths[consumer]()), consumer + " preserves every ordered native value/validation attribute after shared-track adoption");
  }
  for (const mutant of [...widthMutants, ...compositionMutants]) {
    assert.notEqual(mutant, repeaterSource);
    assert.throws(() => inspectTextComposition(mutant), assert.AssertionError);
    const changed = render(new Map([[repeaterFile, mutant]]));
    for (const consumer of ["cards", "create"] as const) {
      const html = changed[consumer]();
      assert.throws(() => assertTextWidths(html), assert.AssertionError);
      assert.deepEqual(ctaNativeProjection(html), ctaNativeProjection(baseline[consumer]()), "Presentation rejection remains independent of unchanged native serialization");
    }
  }
  const gridFile = "src/components/admin/ui/AdminFormRuntime.tsx", gridSource = read(gridFile);
  const gridHarness = createFeaturedAndFeedPresentationHarness().harness;
  const { AdminFormGrid: Grid } = gridHarness.load(resolve(ROOT, gridFile)) as typeof import("../src/components/admin/ui/AdminFormRuntime.tsx");
  const { AdminFormField: Field } = gridHarness.load(resolve(ROOT, "src/components/admin/ui/AdminForm.tsx")) as typeof import("../src/components/admin/ui/AdminForm.tsx");
  const nativeFieldCases: Parameters<typeof Field>[0][] = [
    { label: "تسمية طويلة", required: true, hint: "مساعدة", error: "تحقق", inlineControlWidth: "fill", children: createElement("input", { name: "labelled", defaultValue: "قيمة", required: true }) },
    { label: null, inlineControlWidth: "fill", children: createElement("input", { name: "captionless", defaultValue: "بلا تسمية" }) },
    { label: "متعدد الأسطر", layout: "stack", children: createElement("textarea", { name: "stack", defaultValue: "نص محفوظ", rows: 2 }) },
  ];
  const nativeChildren = nativeFieldCases.map((props, index) => createElement(Field, { ...props, key: index }));
  for (const density of ["default", "compact", "sections"] as const) {
    const props = { columns: 1 as const, density, children: nativeChildren }, aligned = Grid({ ...props, fieldRows: "aligned" });
    assert.equal(aligned.props.children, nativeChildren, "The opt-in preserves the exact direct Fields and native descendants");
    assert.equal(aligned.props["data-admin-form-field-rows"], "aligned");
    assert.equal(aligned.props["data-admin-form-inline-frame"], undefined);
    for (const token of ["gap-y-3", "gap-x-[var(--admin-inline-field-gap)]"]) assert.ok(aligned.props.className.split(/\s+/u).includes(token));
    assert.deepEqual(ctaNativeProjection(renderToStaticMarkup(aligned)), ctaNativeProjection(renderToStaticMarkup(Grid(props))), "Label-less, supporting-copy and explicit-stack Fields preserve native values and required markers");
  }
  const invalidGridProps: Partial<Parameters<typeof Grid>[0]>[] = [
    ...[undefined, 2, 3, 4, 5, 6, 12].map(columns => ({ columns } as Partial<Parameters<typeof Grid>[0]>)),
    ...["aligned-fields", "control-cards", "equal-height-columns"].map(presentation => ({ presentation } as Partial<Parameters<typeof Grid>[0]>)),
    { columnWidths: [160, 180] }, { columnWidths: ["content", 180] }, { columnRatio: "3:2" }, { fieldContainers: true }, { fieldContainers: "mixed" },
  ];
  for (const invalid of invalidGridProps) assert.throws(() => Grid({ columns: 1, fieldRows: "aligned", children: nativeChildren, ...invalid }), /Aligned field rows require one plain column/u, "Incompatible aligned composition must fail closed");
  const ownerMutants = [alignedSelectors[0]!, alignedSelectors[4]!, alignedSelectors[5]!, alignedSelectors[7]!, alignedSelectors[10]!, alignedSelectors[12]!].map(token => {
    assert.equal(gridSource.split(token).length, 2, "The alignment owner mutation targets exactly one canonical rule");
    return gridSource.replace(token, "");
  });
  const lostGroupGap = gridSource.replace('"gap-x-[var(--admin-inline-field-gap)] gap-y-3"', '"gap-y-3"');
  assert.notEqual(lostGroupGap, gridSource);
  ownerMutants.push(lostGroupGap);
  for (const mutant of ownerMutants) {
    const changed = render(new Map([[gridFile, mutant]]));
    for (const consumer of ["cards", "create"] as const) {
      const html = changed[consumer]();
      assert.throws(() => assertTextWidths(html), assert.AssertionError);
      assert.deepEqual(ctaNativeProjection(html), ctaNativeProjection(baseline[consumer]()));
    }
  }
  check("Cards Edit/Create share bounded label/control tracks through Grid, preserve native/support/stack contracts, and reject four width, four composition, seven owner-track/gap regressions plus 15 incompatible opt-ins", true);
  const representatives = ["cards", "hero", "cta", "content107", "featured", "feed"] as const;
  const before = Object.fromEntries(representatives.map(name => [name, baseline[name]()])) as Record<typeof representatives[number], string>;
  const inactiveGridSource = gridSource.replace('const alignedFieldRows = fieldRows === "aligned";', "const alignedFieldRows = false;");
  assert.notEqual(inactiveGridSource, gridSource);
  const inactiveOwner = render(new Map([[gridFile, inactiveGridSource]]));
  for (const name of ["hero", "cta", "content107", "featured", "feed"] as const) assert.equal(before[name], inactiveOwner[name](), `${name} retains exact HTML when the new opt-in is inactive`);
  const baselineGridIndex = process.argv.indexOf("--baseline-grid");
  if (baselineGridIndex !== -1) {
    const baselinePath = resolve(ROOT, process.argv[baselineGridIndex + 1] ?? "");
    assert.ok(baselinePath.replaceAll("\\", "/").startsWith(resolve(ROOT, ".tmp-qa").replaceAll("\\", "/") + "/"));
    const previousGridSource = readFileSync(baselinePath, "utf8"), previousOwner = render(new Map([[gridFile, previousGridSource]]));
    for (const name of ["hero", "cta", "content107", "featured", "feed"] as const) assert.equal(before[name], previousOwner[name](), `${name} retains byte-identical SSR against the actual saved Grid owner`);
    console.log(`EVIDENCE ${JSON.stringify({ scope: "cards-aligned-grid-existing-consumer-parity", representatives: ["Hero", "CTA", "Content107", "Featured", "Feed"], comparison: "exact HTML", baselineSha256: createHash("sha256").update(previousGridSource).digest("hex"), productSourceWrites: 0 })}`);
  }
  check("Shared Grid alignment remains opt-in with exact unchanged Hero/CTA/Content107/Featured/Feed HTML", true);
  let comparisons = 0;
  for (const probe of [{ file: "src/components/admin/ui/AdminForm.tsx", from: 'ADMIN_FORM_STACK_CLASS_NAME = "space-y-5"', to: 'ADMIN_FORM_STACK_CLASS_NAME = "space-y-6"', marker: "space-y-6" }, { file: "src/components/admin/ui/AdminFormSwitch.tsx", from: 'className="relative inline-flex h-5 w-9 shrink-0"', to: 'className="relative inline-flex h-5 w-10 shrink-0"', marker: "h-5 w-10" }]) {
    const original = read(probe.file); assert.equal(original.split(probe.from).length, 2);
    const changed = render(new Map([[probe.file, original.replace(probe.from, probe.to)]]));
    for (const name of representatives) { const html = changed[name](); assert.notEqual(html, before[name]); assert.ok(html.includes(probe.marker)); assert.deepEqual(ctaNativeProjection(html), ctaNativeProjection(before[name])); comparisons++; }
  }
  check(`Existing Form/Switch decisions propagate to Cards/Hero/CTA/Content107/Featured/Feed in ${comparisons} actual SSR comparisons with ordered native parity`, true);
  await verifyCardsStructuralProjection();
  await verifyCardsLinkProjection();
  await verifyBlockLibraryPreview("cards");
  await verifyCardsLifecycle();
}

function verifyBlockEditorSaveFeedback(kind: "cta" | "featured" | "feed" | "breadcrumb" | "media-hub" | "media-sidebar") {
  const feedbackTree = ts.createSourceFile("BlockEditorContextHeader.tsx", read("src/components/admin/page-blocks/BlockEditorContextHeader.tsx"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const feedbackOwner = feedbackTree.statements.find((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === "BlockEditorSaveFeedback");
  assert.ok(feedbackOwner);
  let search = new URLSearchParams();
  const feedbackExports: Partial<typeof import("../src/components/admin/page-blocks/BlockEditorContextHeader.tsx")> = {};
  const region = () => null;
  new Function("exports", "React", "useMemo", "useSearchParams", "AdminFeedbackRegion", ts.transpileModule(feedbackOwner.getText(feedbackTree), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React } }).outputText)(feedbackExports, { createElement, Fragment }, (factory: () => unknown) => factory(), () => search, region);
  assert.ok(feedbackExports.BlockEditorSaveFeedback);
  for (const state of [
    { saved: false, query: "", expected: null },
    { saved: true, query: "", expected: "success" },
    { saved: false, query: "cache_warning=1", expected: "warning" },
    { saved: false, query: "notice=saved_with_media_sync_warning", expected: "warning" },
    { saved: true, query: "cache_warning=1&notice=saved_with_media_sync_warning", expected: "warning" },
  ]) {
    search = new URLSearchParams(state.query);
    const element = feedbackExports.BlockEditorSaveFeedback({ backHref: `/admin/pages-blocks/blocks/${kind}`, entityKey: `block-template-${kind}:701`, savedRevision: "persisted-revision", saved: state.saved });
    assert.ok(isValidElement<{ channel: string; feedback: { variant: string; dismissSearchParams: string[] } | null }>(element));
    assert.equal(element.type, region); assert.equal(element.key, "persisted-revision"); assert.equal(element.props.channel, `form:block-template-${kind}:701`);
    assert.equal(element.props.feedback?.variant ?? null, state.expected);
    if (state.expected) assert.deepEqual(element.props.feedback?.dismissSearchParams, ["saved", "notice", "cache_warning"]);
  }
  check(`Actual shared ${kind} Feedback adapter preserves quiet/success/cache-warning/media-warning/combined states, entity channel, revision and dismissal contract`, true);
}

function createBlockFamilyPresentationHarness(overrides = new Map<string, string>()) {
  const file = "src/components/admin/page-blocks/CardsModuleEditClient.tsx";
    const shared = createFeaturedAndFeedPresentationHarness(overrides), { harness } = shared;
    const Feedback = harness.load(resolve(ROOT, "src/components/admin/AdminFeedbackProvider.tsx")).default as typeof import("../src/components/admin/AdminFeedbackProvider.tsx").default;
    const Cards = harness.load(resolve(ROOT, file)).default as typeof import("../src/components/admin/page-blocks/CardsModuleEditClient.tsx").default;
    const Items = harness.load(resolve(ROOT, "src/components/admin/page-blocks/editors/AdminCardsItemsField.tsx")).default as typeof import("../src/components/admin/page-blocks/editors/AdminCardsItemsField.tsx").default;
    const Hero = harness.load(resolve(ROOT, "src/app/admin/pages-blocks/blocks/hero/[id]/HeroEditClient.tsx")).default as typeof import("../src/app/admin/pages-blocks/blocks/hero/[id]/HeroEditClient.tsx").default;
    const Cta = harness.load(resolve(ROOT, "src/components/admin/page-blocks/CtaModuleEditClient.tsx")).default as typeof import("../src/components/admin/page-blocks/CtaModuleEditClient.tsx").default;
    const Content = harness.load(resolve(ROOT, "src/components/admin/page-blocks/ContentModuleEditClient.tsx")).default as typeof import("../src/components/admin/page-blocks/ContentModuleEditClient.tsx").default;
    const config = harness.load(resolve(ROOT, "src/lib/page-blocks/configs.ts")) as typeof import("../src/lib/page-blocks/configs.ts");
    const hero = harness.load(resolve(ROOT, "src/lib/hero/hero-content-controls.ts")) as typeof import("../src/lib/hero/hero-content-controls.ts");
    const hub = harness.load(resolve(ROOT, "src/lib/page-blocks/projects-hub-config.ts")) as typeof import("../src/lib/page-blocks/projects-hub-config.ts");
    const block = { id: 701, name: "بطاقات محفوظة", slug: "isolated-cards", variant: "glass", style_preset: "premium-dark", status: "published", updated_at: "revision" };
    const context = { pages: [], assignments: [] }, action = () => { throw new Error("SSR does not save"); };
    const wrap = (element: ReactNode) => renderToStaticMarkup(createElement(Feedback, null, element));
    return {
      cards: () => wrap(createElement(Cards, { block, config: config.asCardsConfig({ title: "عنوان محفوظ", columns: 4, items: [{ icon: "01", title: "بطاقة أولى", body: "وصف محفوظ", link: { link_kind: "static_route", href: "/about", meta: { route_key: "about" }, anchor: "team", target: "_self" } }] }), assignmentContext: context, updateAction: action })),
      create: () => wrap(createElement(Items, { items: [], minItems: 1 })),
      hero: () => wrap(createElement(Hero, { hero: { ...block, description: null, variant: "internal-page", status: "published" }, config: { title: "هيرو محفوظ" }, imagesText: "", mobileImagesText: "", variantOptions: hero.HERO_TEMPLATE_VARIANT_OPTIONS_AR, assignmentContext: context })),
      cta: () => wrap(createElement(Cta, { block: { ...block, variant: "band" }, config: config.asCtaConfig({ title: "دعوة محفوظة" }), assignmentContext: context, updateAction: action })),
      content107: () => wrap(createElement(Content, { block: { ...block, id: 107, slug: "projects-hub-hero", description: null }, config: hub.asProjectsHubHeroConfig({}), assignmentContext: context, projectDetailHeroEditorLinks: null, topicCategoryOptions: [], updateAction: action })),
      featured: () => shared.featured("isolated"), feed: () => shared.feed(),
    };
}

async function verifyFeaturedLifecycle() {
  const { harness, state, pages } = createBlockLifecycleHarness("featured");
  const actions = harness.load(resolve(ROOT, "src/app/admin/pages-blocks/blocks/featured/actions.ts")) as typeof import("../src/app/admin/pages-blocks/blocks/featured/actions.ts");
  const route = harness.load(resolve(ROOT, "src/app/admin/pages-blocks/blocks/featured/[id]/page.tsx")) as typeof import("../src/app/admin/pages-blocks/blocks/featured/[id]/page.tsx");
  const loader = harness.load(resolve(ROOT, "src/lib/featured-modules/load-featured-modules.ts")) as typeof import("../src/lib/featured-modules/load-featured-modules.ts");
  const Section = harness.load(resolve(ROOT, "src/components/featured/FeaturedModuleSection.tsx")).default as typeof import("../src/components/featured/FeaturedModuleSection.tsx").default;
  let checks = 0;
  const prove = (condition: unknown, message: string) => { assert.ok(condition, message); checks++; };
  const createData = (name = "Featured معزول", slug = "isolated-featured") => {
    const data = new FormData(); for (const [key, value] of Object.entries({ name, slug, description: "ملاحظة محفوظة", status: "published" })) data.set(key, value); return data;
  };
  const idle = { status: "idle", mode: "create", revision: 0, title: "", message: "" } as const;
  const created = await actions.createFeaturedModule(idle, createData());
  prove(created.status === "success" && typeof created.entityId === "number" && created.revision === 1, "Actual Featured Create retains its structured success and revision");
  const id = Number(created.entityId);
  prove(state.rows.length === 1 && state.rows[0]!.status === "unpublished" && state.writes === 1, "Quick Create preserves forced unpublished default and one insert");
  prove(created.editHref === `/admin/pages-blocks/blocks/featured/${id}` && created.savedRevision === `${id}:1`, "Create retains original Edit handoff and saved revision");
  const readEditor = async () => {
    const element = await route.default({ params: Promise.resolve({ id: String(id) }), searchParams: { saved: "1" } }); assert.ok(isValidElement(element));
    return element.props as React.ComponentProps<typeof import("../src/components/admin/page-blocks/FeaturedModuleEditClient.tsx").default>;
  };
  let editor = await readEditor();
  prove(editor.config.presentation.variant === "editorial" && editor.config.source.kind === "categories" && editor.config.source.categorySlug === "fixture-category", "Create/Edit uses the real editorial and first published category defaults");
  prove(editor.block.description === "ملاحظة محفوظة" && editor.saved === true && editor.editorOptions.items.length === 2, "Actual Edit route retains internal description, read options and saved context");
  const saved = createData();
  for (const [key, value] of Object.entries({ id: String(id), status: "published", source_kind: "categories", category_slug: "fixture-category", selection_mode: "manual", item_limit: "4", presentation_variant: "list", items_per_view: "2", title: "عنوان محفوظ بعد التعديل", eyebrow: "تمهيد", presentation_description: "وصف المجموعة", cta_text: "اقرأ المزيد", show_title: "true", show_description: "true", show_cta: "true", title_bold: "true", title_alignment: "center", return_page_id: "36", module_editor_tab: "text" })) saved.set(key, value);
  for (const selected of [701, 999001, 503, 999002]) saved.append("manual_topic_ids", String(selected));
  for (const page of [36, 37, 36]) saved.append("page_ids", String(page));
  let redirect = "";
  try { await actions.updateFeaturedModule(saved); } catch (error) { assert.ok(error instanceof Error && "href" in error); redirect = String(error.href); }
  prove(redirect.includes(`/featured/${id}?saved=1`) && redirect.includes("returnPageId=36") && redirect.includes("tab=text"), "Actual save preserves redirect, return page and active tab context");
  editor = await readEditor();
  prove(editor.config.presentation.title === "عنوان محفوظ بعد التعديل" && editor.config.selection.mode === "manual" && editor.config.selection.topicIds.join(",") === "701,999001,503,999002", "Save/readback preserves hidden formatting, authored manual order and unresolved IDs");
  prove(editor.assignmentContext.assignments.map(row => row.page_id).join(",") === "36,37", "Real atomic composition owner deduplicates page IDs while retaining both assignments");
  prove(state.rows[0]!.updated_at !== "isolated-created", "Actual Update advances its source revision for the Runtime adapter");
  const published = await loader.loadFeaturedModuleStateForPageSlug(pages[0]!.slug), featuredModule = published.modules[0];
  prove(!published.hasCompositionError && published.hasAnyAssignmentRows && featuredModule?.templateId === id && featuredModule.assignmentId === 1200, "Actual Featured public loader retains template and assignment identities");
  assert.ok(featuredModule);
  prove(featuredModule.items.map(item => item.id).join(",") === "701,503", "Actual resolver restores authored order and excludes unavailable manual items");
  const html = renderToStaticMarkup(createElement(Section, { module: featuredModule }));
  prove(html.includes("عنوان محفوظ بعد التعديل") && html.includes('href="/topics/701"') && html.includes('href="/topics/503"') && !html.includes("999001"), "Actual public presenter receives saved copy and resolved content destinations only");
  prove(html.indexOf('href="/topics/701"') < html.indexOf('href="/topics/503"'), "Public cards retain manual order");
  const firstOnly = renderToStaticMarkup(createElement(Section, { module: { ...featuredModule, itemsPerView: 1 } }));
  prove(firstOnly.includes('href="/topics/701"') && !firstOnly.includes('href="/topics/503"'), "List retains its actual items-per-view limit rather than exposing every resolved item");
  state.assignments[0]!.is_visible = false; const hidden = await loader.loadFeaturedModuleStateForPageSlug(pages[0]!.slug); state.assignments[0]!.is_visible = true;
  prove(hidden.modules.length === 0 && hidden.hasAnyAssignmentRows, "Hidden assignments remain managed without public content");
  state.rows[0]!.status = "unpublished"; const unpublished = await loader.loadFeaturedModuleStateForPageSlug(pages[0]!.slug); state.rows[0]!.status = "published";
  prove(unpublished.modules.length === 0 && unpublished.hasAnyAssignmentRows, "Unpublished templates remain absent publicly");
  const unassigned = await loader.loadFeaturedModuleStateForPageSlug("unassigned-fixture");
  prove(unassigned.modules.length === 0 && !unassigned.hasAnyAssignmentRows, "Unassigned page remains distinct from hidden assigned content");
  state.failRead = true; const failed = await loader.loadFeaturedModuleStateForPageSlug(pages[0]!.slug); state.failRead = false;
  prove(failed.hasCompositionError && failed.modules.length === 0, "Public assignment read error fails closed");
  state.publicFailure = true; const failedItems = await loader.loadFeaturedModuleStateForPageSlug(pages[0]!.slug); state.publicFailure = false;
  prove(failedItems.hasCompositionError && failedItems.modules.length === 0, "Public content failure is explicit instead of stale fallback");
  state.publicEmpty = true; const emptyItems = await loader.loadFeaturedModuleStateForPageSlug(pages[0]!.slug); state.publicEmpty = false;
  assert.ok(emptyItems.modules[0]);
  prove(renderToStaticMarkup(createElement(Section, { module: emptyItems.modules[0] })).includes("عنوان محفوظ بعد التعديل"), "Empty content preserves Featured's authored heading shell");
  prove(renderToStaticMarkup(createElement(Section, { module: { ...emptyItems.modules[0], presentation: { ...emptyItems.modules[0].presentation, title: "", eyebrow: "", description: "" } } })) === "", "Truly empty Featured output remains absent");
  const command = new FormData(); command.set("id", String(id));
  const duplicated = await actions.duplicateFeaturedModule(command), duplicate = state.rows.find(row => row.id !== id)!;
  prove(duplicated.completion === "committed" && duplicate.status === "unpublished" && JSON.stringify(duplicate.config) === JSON.stringify(state.rows[0]!.config), "Actual Duplicate preserves all config values and starts unpublished");
  prove(state.assignments.every(row => row.template_id === id), "Duplicate does not copy page assignment membership");
  command.set("id", String(duplicate.id)); const deleted = await actions.deleteFeaturedModule(command);
  prove(deleted.completion === "committed" && state.rows.length === 1, "Actual Delete completes through the existing domain command");
  const writesBeforeInvalid = state.writes;
  const invalidName = await actions.createFeaturedModule(idle, createData(""));
  prove(invalidName.status === "error" && invalidName.focusTarget === "name" && state.writes === writesBeforeInvalid, "Name validation focuses the existing field without writing");
  const duplicateSlug = await actions.createFeaturedModule(idle, createData());
  prove(duplicateSlug.status === "error" && duplicateSlug.focusTarget === "slug" && state.writes === writesBeforeInvalid, "Slug conflict preserves field feedback before writing");
  state.noCategories = true; const noCategory = await actions.createFeaturedModule(idle, createData("بدون مصدر", "no-category")); state.noCategories = false;
  prove(noCategory.status === "error" && noCategory.message?.includes("تصنيف منشور") && state.writes === writesBeforeInvalid, "Create preserves the no-published-category error instead of inventing defaults");
  for (const [field, value] of [["manual_topic_ids", ""], ["item_limit", "13"], ["item_limit", "1.5"]]) {
    const invalid = new FormData(); for (const [key, item] of saved) invalid.append(key, item); invalid.delete(field!); invalid.set(field!, value!);
    await assert.rejects(actions.updateFeaturedModule(invalid)); prove(state.writes === writesBeforeInvalid, "Existing manual/count validation rejects before the atomic owner");
  }
  state.denied = true; await assert.rejects(actions.createFeaturedModule(idle, createData()), /Unauthorized/u); state.denied = false;
  prove(state.writes === writesBeforeInvalid, "Isolated rejected authorization port cannot reach the write adapter");
  state.failInsert = true; const insertionError = await actions.createFeaturedModule(idle, createData("فشل", "failed-create")); state.failInsert = false;
  prove(insertionError.status === "error" && state.writes === writesBeforeInvalid, "Create cannot return success when insertion fails");
  const beforeFailure = JSON.stringify([state.rows, state.assignments]); state.failRpc = true; await assert.rejects(actions.updateFeaturedModule(saved), /isolated atomic save failure/u); state.failRpc = false;
  prove(JSON.stringify([state.rows, state.assignments]) === beforeFailure && state.writes === writesBeforeInvalid, "Failed atomic save preserves accepted template and assignments");
  state.mediaWarning = true; const warning = await actions.createFeaturedModule(idle, createData("تحذير", "media-warning")); state.mediaWarning = false;
  prove(warning.status === "warning" && typeof warning.entityId === "number", "Committed media warning preserves Create identity and structured feedback");
  const bulk = new FormData(); bulk.append("ids", String(id));
  for (const [action, status] of [["hide", "unpublished"], ["publish", "published"]]) { bulk.set("bulk_action", action!); const result = await actions.bulkFeaturedModules(bulk); prove(result.completion === "committed" && state.rows.find(row => row.id === id)?.status === status, "Actual Bulk preserves publication commands"); }
  bulk.set("bulk_action", "delete"); await actions.bulkFeaturedModules(bulk);
  prove(!state.rows.some(row => row.id === id) && state.assignments.length === 0, "Actual Bulk Delete retains existing removal semantics in isolated storage");
  prove(state.audits.length >= 6 && state.revalidations.length >= 6, "Actions retain Audit and cache delegation without executing hosted infrastructure");
  check(`Actual Featured Create/Read/Edit/Save/Assignments/Public/Duplicate/Delete/Validation/Failure/Warning/Bulk paths pass ${checks} isolated lifecycle assertions`, true);
  console.log(`EVIDENCE ${JSON.stringify({ scope: "featured-isolated-lifecycle", checks, actualOwners: ["Featured Actions", "saveModuleTemplateWithPageAssignments", "FeaturedModuleEditPage", "loadFeaturedModuleStateForPageSlug", "resolveFeaturedItems", "FeaturedModuleSection"], infrastructure: "existing fail-closed memory owner harness; canonical domain modules with isolated DB/Auth/Audit/cache/reference reads", sqlExecuted: false, hostedWrites: 0, realPermissionsOrPersistentCache: false })}`);
}

async function verifyFeaturedFamilyAdoption() {
  const file = "src/components/admin/page-blocks/FeaturedModuleEditClient.tsx", source = read(file);
  const inspect = (candidate: string) => {
    const ast = pageCompositionAst(candidate), runtimes = ast.owned("AdminFormRuntime"), feedback = ast.owned("BlockEditorSaveFeedback");
    assert.ok(ast.canonical("AdminFormRuntime", "/ui/AdminFormRuntime") && ast.canonical("BlockEditorSaveFeedback", "/BlockEditorContextHeader"));
    assert.equal(ast.owned("form").length, 0); assert.equal(ast.owned("AdminFormPendingFields").length, 0); assert.equal(runtimes.length, 1); assert.equal(feedback.length, 1);
    for (const [name, value] of [["key", "{block.id}"], ["mode", '"edit"'], ["entityKey", '{`block-template-featured:${block.id}`}'], ["savedRevision", "{block.updated_at}"], ["redirectAction", "{updateAction}"], ["noValidate", "{false}"]]) assert.equal(ast.attr(runtimes[0]!, name!), value);
    for (const name of ["entityKey", "savedRevision"]) assert.equal(ast.attr(feedback[0]!, name), ast.attr(runtimes[0]!, name));
    assert.equal(ast.attr(ast.owned("ModuleEditorIdentitySection")[0]!, "fieldRows"), '"inline"');
    const manual = ast.owned("ModuleEditorSection").filter(node => ast.attr(node, "id") === '"featured-manual-selection-panel"'); assert.equal(manual.length, 1);
    const header = ast.owned("AdminModuleSectionHeader").find(node => ast.inside(node, manual[0]!.parent) && ast.attr(node, "sectionHeading") === '"العناصر اليدوية"'); assert.ok(header); assert.equal(ast.attr(header, "standalone"), "{false}");
    const remove = ast.owned("AdminActionButton").filter(node => ast.attr(node, "data-featured-manual-remove") === "{entry.id}"); assert.equal(remove.length, 1);
    assert.equal(ast.attr(remove[0]!, "variant"), '"danger"'); assert.equal(ast.attr(remove[0]!, "type"), '"button"'); assert.ok(ast.inside(remove[0]!, manual[0]!.parent));
    assert.ok(ast.canonical("AdminActionButton", "/ui") && ast.canonical("ModuleEditorSection", "/ModuleEditorPresentation"));
    const nodes: ts.Node[] = []; const visit = (node: ts.Node) => { nodes.push(node); ts.forEachChild(node, visit); }; visit(ast.tree);
    const sourceFields = nodes.find((node): node is ts.VariableDeclaration => ts.isVariableDeclaration(node) && node.name.getText(ast.tree) === "sourceFields")?.initializer;
    assert.ok(sourceFields && ts.isArrowFunction(sourceFields)); assert.equal(sourceFields.parameters[0]?.name.getText(ast.tree), "notifyProjectionChange");
    const calls = nodes.filter((node): node is ts.CallExpression => ts.isCallExpression(node) && node.expression.getText(ast.tree) === "sourceFields");
    assert.equal(calls.length, 1); assert.equal(calls[0]!.arguments[0]?.getText(ast.tree), "notifyProjectionChange");
    const callback = remove[0]!.attributes.properties.find((node): node is ts.JsxAttribute => ts.isJsxAttribute(node) && node.name.getText(ast.tree) === "onClick")?.initializer;
    assert.ok(callback && ts.isJsxExpression(callback) && callback.expression && ts.isArrowFunction(callback.expression));
    return { ast, callback: callback.expression.getText(ast.tree), toggle: nodes.find((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === "toggleManualItem") };
  };
  inspect(source);
  const mutants = [source.replaceAll("AdminFormRuntime", "ParallelRuntime"), source.replaceAll("BlockEditorSaveFeedback", "ParallelFeedback"), source.replace("savedRevision={block.updated_at}", ""), source.replace('fieldRows="inline"', ""), source.replace(" noValidate={false}", ""), source.replace('id="featured-manual-selection-panel"', 'id="parallel-panel"'), source.replace('variant="danger"', 'variant="ghost"'), source.replace("sourceFields(notifyProjectionChange)", "sourceFields(() => {})")];
  for (const mutant of mutants) { assert.notEqual(mutant, source); assert.throws(() => inspect(mutant)); }
  check(`Featured actual Runtime/Feedback/revision/native-validation/Identity/manual Section and Action owners reject ${mutants.length} consumer bypasses`, true);
  const contract = await jiti.import<typeof import("../src/lib/featured-modules/contract.ts")>("../src/lib/featured-modules/contract.ts");
  const removeManual = (candidate: string) => {
    const { ast, callback, toggle } = inspect(candidate); assert.ok(toggle);
    let ids = [701, 999001, 503, 999002]; const committed: number[][] = [];
    const output = ts.transpileModule(`${toggle.getText(ast.tree)}\nconst remove = ${callback};`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
    const remove = Function("setManualIds", "updateFeaturedManualSelection", "entry", "notifyProjectionChange", `${output};return remove;`)((update: (current: number[]) => number[]) => { ids = update(ids); }, contract.updateFeaturedManualSelection, { id: 999002 }, () => committed.push([...ids])) as () => void;
    remove(); assert.deepEqual(ids, [701, 999001, 503]); assert.deepEqual(committed, [ids], "Actual remove commits hidden selection before its Runtime notification");
  };
  removeManual(source);
  const removeNotification = source.replace("                                notifyProjectionChange();", ""); assert.notEqual(removeNotification, source); assert.throws(() => removeManual(removeNotification));
  check("Actual manual remove preserves unresolved order and notifies Runtime after commit; lost callback notification fails", true);
  const createAst = pageCompositionAst(read("src/components/admin/page-blocks/BlockModuleManagerClient.tsx"));
  const createRuntime = createAst.owned("AdminFormRuntime").find(node => createAst.attr(node, "mode") === '"create"'); assert.ok(createRuntime); assert.equal(createAst.attr(createRuntime, "action"), "{createAction}");
  const choice = createAst.owned("AdminFormListboxSelect").find(node => createAst.attr(node, "name")?.includes('"feed_type"')); assert.ok(choice);
  const size = choice.attributes.properties.find((node): node is ts.JsxAttribute => ts.isJsxAttribute(node) && node.name.getText(createAst.tree) === "controlSize")?.initializer; assert.ok(size && ts.isJsxExpression(size) && size.expression);
  const selectSize = Function("moduleKey", `return ${size.expression.getText(createAst.tree)};`) as (kind: string) => unknown;
  const registered = await jiti.import<typeof import("../src/lib/page-blocks/types.ts")>("../src/lib/page-blocks/types.ts");
  for (const kind of registered.PAGE_MODULE_KINDS) assert.equal(selectSize(kind), ["cta", "cards", "featured", "feed"].includes(kind) ? "compact" : undefined);
  const inputs = ["name", "slug"].map(name => createAst.owned("input").find(node => createAst.attr(node, "name") === JSON.stringify(name))); assert.ok(inputs.every(Boolean));
  for (const input of inputs) assert.ok(createAst.attr(input!, "className")?.includes(size.expression.getText(createAst.tree)), "Actual scalar Create inputs and Listbox choose the same existing compact port");
  check("Featured Quick Create retains the existing Runtime and scalar bindings; Compact scope is explicit and other families retain defaults", true);
  verifyBlockFamilyCentralPropagation(["hero", "cta", "cards", "content107", "featured"]);
  verifyBlockEditorSaveFeedback("featured");
  const revision = await jiti.import<typeof import("../src/lib/admin/form-runtime.ts")>("../src/lib/admin/form-runtime.ts");
  for (const pending of [false, true]) for (const dirty of [false, true]) assert.equal(revision.shouldAcceptAdminFormSource({ pending, dirty }), !pending && !dirty);
  check("The adopted Runtime keeps its existing incoming-source guard against pending or dirty draft replacement", true);
  await verifyBlockLibraryPreview("featured");
  await verifyFeaturedLifecycle();
}

function verifyBlockFamilyCentralPropagation(names: readonly ("hero" | "cta" | "cards" | "content107" | "featured" | "feed")[]) {
  const baseline = createBlockFamilyPresentationHarness();
  const original = Object.fromEntries(names.map(name => [name, baseline[name]()])) as Record<typeof names[number], string>;
  const probes = [
    { file: "src/components/admin/ui/AdminForm.tsx", from: 'ADMIN_FORM_STACK_CLASS_NAME = "space-y-5"', to: 'ADMIN_FORM_STACK_CLASS_NAME = "space-y-6"', marker: "space-y-6" },
    { file: "src/lib/admin/admin-ui-styles.ts", from: '"rounded-2xl border border-white/14 bg-[linear-gradient', to: '"rounded-2xl border border-white/20 bg-[linear-gradient', marker: "rounded-2xl border border-white/20 bg-[linear-gradient" },
    { file: "src/lib/admin/admin-ui-styles.ts", from: 'const label = `${fieldLayout} text-right text-xs font-medium text-white/48`;', to: 'const label = `${fieldLayout} text-right text-xs font-medium text-white/50`;', marker: "text-right text-xs font-medium text-white/50" },
    { file: "src/lib/admin/admin-ui-styles.ts", from: '"flex min-w-0 flex-wrap items-center justify-between gap-3"', to: '"flex min-w-0 flex-wrap items-center justify-between gap-4"', marker: "justify-between gap-4" },
    { file: "src/components/admin/ui/AdminFormSwitch.tsx", from: 'className="relative inline-flex h-5 w-9 shrink-0"', to: 'className="relative inline-flex h-5 w-10 shrink-0"', marker: "h-5 w-10" },
  ];
  let comparisons = 0;
  for (const probe of probes) {
    const owner = read(probe.file); assert.equal(owner.split(probe.from).length, 2);
    const changed = createBlockFamilyPresentationHarness(new Map([[probe.file, owner.replace(probe.from, probe.to)]]));
    for (const name of names) { const html = changed[name](); assert.notEqual(html, original[name]); assert.ok(html.includes(probe.marker), `${name} receives its actual shared-owner change`); assert.deepEqual(ctaNativeProjection(html), ctaNativeProjection(original[name])); comparisons++; }
  }
  check(`Shared Stack/Card/Field/Header/Switch owners propagate through actual ${names.join("/")} consumers in ${comparisons} SSR comparisons while preserving ordered native values`, true);
}

function feedSuccessfulFormData(fields: ReturnType<typeof ctaNativeProjection>) {
  const data = new FormData();
  for (const field of fields) if (!field.disabled && (!["checkbox", "radio"].includes(field.type) || field.checked)) data.append(field.name, field.value);
  return data;
}

async function verifyFeedNativePreservation() {
  const argument = process.argv.find(value => value.startsWith("--baseline-file="));
  assert.ok(argument, "Feed ordered native proof requires the captured dirty task baseline");
  const capture = JSON.parse(readFileSync(resolve(ROOT, argument.slice(16)), "utf8")) as { entries: { path: string; hash: string; content: string }[] };
  const overrides = new Map<string, string>();
  for (const file of ["src/components/admin/page-blocks/FeedModuleEditClient.tsx", "src/components/admin/page-blocks/FeedModuleFilterFields.tsx"]) {
    const entry = capture.entries.find(item => item.path === file); assert.ok(entry);
    const bytes = Buffer.from(entry.content, "base64"); assert.equal(createHash("sha256").update(bytes).digest("hex"), entry.hash); overrides.set(file, bytes.toString("utf8"));
  }
  const before = createFeaturedAndFeedPresentationHarness(overrides), after = createFeaturedAndFeedPresentationHarness();
  const owner = after.harness.load(resolve(ROOT, "src/lib/feed-modules/parse-feed-config.ts")) as typeof import("../src/lib/feed-modules/parse-feed-config.ts");
  const contract = after.harness.load(resolve(ROOT, "src/lib/feed-modules/types.ts")) as typeof import("../src/lib/feed-modules/types.ts");
  const nativePolicy = (html: string) => { const dom = pageCompositionAst(`<main>${html}</main>`), forms = dom.owned("form"); assert.equal(forms.length, 1); return dom.attr(forms[0]!, "novalidate") ?? dom.attr(forms[0]!, "noValidate"); };
  let cases = 0;
  for (const kind of contract.TOPICS_FEED_TYPES) for (const layout of contract.FEED_PRESENTATION_LAYOUTS) for (const visible of [false, true]) for (const bold of [false, true]) {
    const variants = Object.fromEntries(contract.TOPICS_FEED_TYPES.map(type => [type, { ...contract.DEFAULT_FEED_PRESENTATION_VARIANTS[type], layout: type === kind ? layout : contract.DEFAULT_FEED_PRESENTATION_VARIANTS[type].layout, list: { itemsPerGroup: type === kind ? 2 : 3, showDots: !visible, intervalSeconds: 9 } }]));
    const config = owner.parseFeedModuleConfig({ query: { limit: 6, categorySlugs: ["fixture-category"], seriesSlugs: ["fixture-series"] }, presentation: { title: "عنوان محفوظ", eyebrow: "وصف محفوظ", linkText: "رابط السلسلة", showImage: visible, showTitle: visible, titleBold: bold, titleAlignment: "left", eyebrowBold: !bold, eyebrowAlignment: "center", variants } }, kind);
    if (config.presentation.variants[kind].layout !== layout) continue;
    const originalHtml = before.feed(kind, config), currentHtml = after.feed(kind, config), original = ctaNativeProjection(originalHtml), current = ctaNativeProjection(currentHtml);
    assert.deepEqual(current, original, `${kind}/${layout}/${visible}/${bold}: every ordered native name/value/type/required/bounds/enabled binding is preserved`);
    const saved = feedSuccessfulFormData(current), baseline = feedSuccessfulFormData(original);
    assert.deepEqual([...saved], [...baseline], "Ordered successful FormData preserves hidden inactive variants and repeated filter values");
    const expected = owner.buildFeedModuleConfig(baseline, kind), accepted = owner.buildFeedModuleConfig(saved, kind);
    assert.deepEqual(accepted, expected); assert.deepEqual(owner.buildFeedModuleConfig(feedSuccessfulFormData(ctaNativeProjection(after.feed(kind, accepted))), kind), accepted);
    for (const type of contract.TOPICS_FEED_TYPES) assert.ok(current.some(field => field.name === `${type}_layout` && !field.disabled), "Inactive variant storage remains mounted and submitted");
    assert.equal(nativePolicy(originalHtml), undefined); assert.equal(nativePolicy(currentHtml), undefined, "Feed retains its pre-adoption browser constraint validation policy");
    assert.ok(current.find(field => field.name === "widget_title")?.required);
    const limit = current.find(field => field.name === "limit"); assert.ok(limit && limit.min === "1" && limit.max === String(COLLECTION_ITEM_LIMIT_MAX));
    for (const [field, value] of [["widget_title", ""], ["limit", "0"], ["limit", String(COLLECTION_ITEM_LIMIT_MAX + 1)], ["limit", "1.5"]]) { const invalid = new FormData(); for (const [key, entry] of saved) invalid.append(key, entry); invalid.set(field!, value!); assert.throws(() => owner.buildFeedModuleConfig(invalid, kind)); }
    cases++;
  }
  assert.equal(cases, 40, "Four supported family branches retain their actual ten layouts across four independent presentation states");
  const file = "src/components/admin/page-blocks/FeedModuleEditClient.tsx", source = read(file), missingValidation = source.replace(" noValidate={false}", ""); assert.notEqual(missingValidation, source);
  assert.notEqual(nativePolicy(createFeaturedAndFeedPresentationHarness(new Map([[file, missingValidation]])).feed()), undefined, "Dropping Feed's native-validation port must be detected despite unchanged input attributes");
  check(`Feed retains captured ordered SSR native-binding projection to FormData/config/remount parity and validation policy in ${cases} actual editor states, with four invalid-domain drafts per state and lost-validation rejection; this is not browser FormData(form) evidence`, true);
}

async function verifyFeedLifecycle() {
  const types = await jiti.import<typeof import("../src/lib/feed-modules/types.ts")>("../src/lib/feed-modules/types.ts");
  let checks = 0; const prove = (condition: unknown, message: string) => { assert.ok(condition, message); checks++; };
  for (const kind of types.TOPICS_FEED_TYPES) {
    const { harness, state, pages } = createBlockLifecycleHarness("feed");
    const actions = harness.load(resolve(ROOT, "src/app/admin/pages-blocks/blocks/feed/actions.ts")) as typeof import("../src/app/admin/pages-blocks/blocks/feed/actions.ts");
    const route = harness.load(resolve(ROOT, "src/app/admin/pages-blocks/blocks/feed/[id]/page.tsx")) as typeof import("../src/app/admin/pages-blocks/blocks/feed/[id]/page.tsx");
    const loader = harness.load(resolve(ROOT, "src/lib/feed-modules/load-feed-modules.ts")) as typeof import("../src/lib/feed-modules/load-feed-modules.ts");
    const Section = harness.load(resolve(ROOT, "src/components/feed-modules/FeedModuleSection.tsx")).default as typeof import("../src/components/feed-modules/FeedModuleSection.tsx").default;
    const data = (slug = `isolated-feed-${kind}`) => { const form = new FormData(); for (const [key, value] of Object.entries({ name: "خلاصة معزولة", slug, description: "ملاحظة داخلية", status: "unpublished", feed_type: kind, widget_title: "عنوان محفوظ", eyebrow: "وصف محفوظ", limit: "6", latest_layout: "list", popular_layout: "list", categories_layout: "list", series_layout: "list", latest_list_items_per_group: "2", title_bold: "true", title_alignment: "left" })) form.set(key, value); form.append("category_slugs", "fixture-category"); for (const series of ["fixture-series", "other-series", "fixture-series"]) form.append("series_slugs", series); return form; };
    const idle = { status: "idle", mode: "create", revision: 0 } as const, created = await actions.createFeedModule(idle, data());
    prove(created.status === "success" && typeof created.entityId === "number" && created.revision === 1, `${kind}: actual Create returns structured identity/revision`);
    const id = Number(created.entityId);
    prove(created.editHref === `/admin/pages-blocks/blocks/feed/${id}` && created.savedRevision === `${id}:1` && state.rows[0]!.status === "unpublished", "Original quick-create draft status and Edit handoff remain unchanged");
    const readEditor = async () => { const element = await route.default({ params: Promise.resolve({ id: String(id) }), searchParams: { saved: "1" } }); assert.ok(isValidElement(element)); return element.props as React.ComponentProps<typeof import("../src/components/admin/page-blocks/FeedModuleEditClient.tsx").default>; };
    let editor = await readEditor();
    prove(editor.block.feed_type === kind && editor.saved === true && editor.block.description === "ملاحظة داخلية" && editor.filterOptions.categories.length === 2, "Actual Edit retains type, internal note, saved context and canonical category/series reads");
    prove(editor.config.query.seriesSlugs.join(",") === "fixture-series", "Actual category/series sanitation removes unrelated and duplicate selections");
    const saved = data(); saved.set("id", String(id)); saved.set("status", "published"); saved.set("widget_title", "عنوان بعد الحفظ"); saved.set("return_page_id", "36"); saved.set("module_editor_tab", "formatting"); for (const page of [36, 37, 36]) saved.append("page_ids", String(page));
    let redirect = ""; try { await actions.updateFeedModule(saved); } catch (error) { assert.ok(error instanceof Error && "href" in error); redirect = String(error.href); }
    prove(redirect.includes(`/feed/${id}?saved=1`) && redirect.includes("returnPageId=36") && redirect.includes("tab=formatting"), "Save retains original redirect, return context and active tab");
    editor = await readEditor(); prove(editor.config.presentation.title === "عنوان بعد الحفظ" && editor.config.presentation.titleAlignment === "left" && editor.config.query.seriesSlugs.join(",") === "fixture-series", "Actual readback retains copy, hidden formatting and valid filters");
    prove(editor.assignmentContext.assignments.map(row => row.page_id).join(",") === "36,37" && state.rows[0]!.updated_at !== "isolated-created", "Existing atomic owner retains assignment deduplication and incoming source revision");
    const publicState = await loader.loadFeedModuleStateForPageSlug(pages[0]!.slug), feedModule = publicState.modules[0]; assert.ok(feedModule);
    prove(!publicState.hasCompositionError && publicState.hasAnyAssignmentRows && feedModule.templateId === id && feedModule.assignmentId === 1200 && feedModule.feedType === kind, "Public resolver retains actual template/assignment identities and Feed kind");
    const html = renderToStaticMarkup(createElement(Section, { module: feedModule }));
    const href = kind === "categories" ? "/topics?category=fixture-category" : kind === "series" ? "/topics?series=fixture-series" : `/topics/${kind === "popular" ? 503 : 701}`;
    prove(html.includes("عنوان بعد الحفظ") && html.includes(`href="${href}"`) && !html.includes('<img src=""'), "Actual public presenter preserves copy, derived destination and absent-media behavior");
    if (kind === "latest" || kind === "popular") {
      prove(state.publicQueries.at(-1)?.sort === (kind === "popular" ? "most-viewed" : "newest"), "Popular preserves real view-order while Latest preserves newest-order");
      const excluded = await loader.loadFeedModuleStateForPageSlug(pages[0]!.slug, [701, 701, 0]); prove(excluded.modules[0]?.payload.items.length === 1 && JSON.stringify(state.publicQueries.at(-1)?.excludeIds) === "[701]", "Existing public exclusion contract deduplicates valid IDs");
    }
    state.assignments[0]!.is_visible = false; const hidden = await loader.loadFeedModuleStateForPageSlug(pages[0]!.slug); state.assignments[0]!.is_visible = true; prove(hidden.modules.length === 0 && hidden.hasAnyAssignmentRows, "Hidden assignment remains managed without public content");
    state.rows[0]!.status = "unpublished"; const unpublished = await loader.loadFeedModuleStateForPageSlug(pages[0]!.slug); state.rows[0]!.status = "published"; prove(unpublished.modules.length === 0 && unpublished.hasAnyAssignmentRows, "Unpublished template stays absent publicly");
    const missing = await loader.loadFeedModuleStateForPageSlug("missing-fixture"); prove(missing.modules.length === 0 && !missing.hasAnyAssignmentRows, "No assignment is distinct from hidden assignment");
    state.failRead = true; const failedRead = await loader.loadFeedModuleStateForPageSlug(pages[0]!.slug); state.failRead = false; prove(failedRead.hasCompositionError && failedRead.modules.length === 0, "Assignment query error fails closed");
    state.publicFailure = true; const failedContent = await loader.loadFeedModuleStateForPageSlug(pages[0]!.slug); state.publicFailure = false; prove(failedContent.hasCompositionError && failedContent.modules.length === 0, "Real PublicContentReadError class reaches existing Feed failure policy");
    state.publicEmpty = true; const empty = await loader.loadFeedModuleStateForPageSlug(pages[0]!.slug); state.publicEmpty = false; assert.ok(empty.modules[0]); prove(renderToStaticMarkup(createElement(Section, { module: empty.modules[0] })) === "", "Existing Feed empty behavior hides the authored shell");
    const writes = state.writes;
    for (const [field, value] of [["name", ""], ["feed_type", "invalid"], ["widget_title", ""], ["limit", "0"], ["limit", String(COLLECTION_ITEM_LIMIT_MAX + 1)]]) { const invalid = data(`invalid-${kind}`); invalid.set(field!, value!); const result = await actions.createFeedModule(idle, invalid); prove(result.status === "error" && result.focusTarget === field && state.writes === writes, "Actual invalid Create preserves field focus and performs no write"); }
    state.failRpc = true; const accepted = JSON.stringify([state.rows, state.assignments]); await assert.rejects(actions.updateFeedModule(saved), /isolated atomic save failure/u); state.failRpc = false; prove(JSON.stringify([state.rows, state.assignments]) === accepted && state.writes === writes, "Failed atomic save retains accepted data and assignment snapshot");
    state.denied = true; await assert.rejects(actions.createFeedModule(idle, data()), /Unauthorized/u); state.denied = false; prove(state.writes === writes, "Rejected isolated Auth port never reaches a write adapter");
    const command = new FormData(); command.set("id", String(id)); const duplicateResult = await actions.duplicateFeedModule(command), duplicate = state.rows.find(row => row.id !== id)!;
    prove(duplicateResult.completion === "committed" && duplicate.status === "unpublished" && JSON.stringify(duplicate.config) === JSON.stringify(state.rows[0]!.config) && state.assignments.every(row => row.template_id === id), "Duplicate preserves all config and unpublished status without copying assignments");
    command.set("id", String(duplicate.id)); const deleted = await actions.deleteFeedModule(command); prove(deleted.completion === "committed" && state.rows.length === 1, "Delete retains existing domain command");
    const bulk = new FormData(); bulk.append("ids", String(id)); for (const [action, status] of [["hide", "unpublished"], ["publish", "published"]]) { bulk.set("bulk_action", action!); const result = await actions.bulkFeedModules(bulk); prove(result.completion === "committed" && state.rows[0]!.status === status, "Bulk retains existing visibility commands"); }
    bulk.set("bulk_action", "delete"); await actions.bulkFeedModules(bulk); prove(state.rows.length === 0 && state.assignments.length === 0, "Bulk Delete removes fixture membership through existing domain command");
    state.mediaWarning = true; const warningData = data(`warning-${kind}`); warningData.set("status", "published"); const warning = await actions.createFeedModule(idle, warningData); prove(warning.status === "warning" && typeof warning.entityId === "number" && state.rows[0]!.status === "published", "Committed warning preserves identity and existing action status semantics; Create does not invent a forced draft rule");
    prove(state.audits.length > 0 && state.revalidations.length > 0, "Actual actions retain Audit/cache delegation with isolated infrastructure");
  }
  check(`Feed's four actual domain types preserve Create/Read/Edit/Save/Public/Assignments/Duplicate/Delete/Bulk/Validation/Failure behavior in ${checks} isolated assertions`, true);
  console.log(`EVIDENCE ${JSON.stringify({ scope: "feed-isolated-lifecycle", checks, variants: types.TOPICS_FEED_TYPES, actualOwners: ["Feed actions", "FeedModuleEditPage", "saveModuleTemplateWithPageAssignments", "loadTopicFilterOptionsForAdmin", "loadFeedModuleStateForPageSlug", "resolveTopicsFeedModule", "FeedModuleSection"], sqlExecuted: false, hostedWrites: 0, realPermissionsOrPersistentCache: false })}`);
}

function verifyFeaturedNativeValidation() {
  const file = "src/components/admin/page-blocks/FeaturedModuleEditClient.tsx", source = read(file);
  const baselineArgument = process.argv.find(value => value.startsWith("--baseline-file="));
  assert.ok(baselineArgument, "Featured native validation requires the captured working-tree baseline, never HEAD");
  const baseline = JSON.parse(readFileSync(resolve(ROOT, baselineArgument.slice(16)), "utf8")) as { entries: { path: string; hash: string; content: string }[] };
  const entry = baseline.entries.find(row => row.path === file); assert.ok(entry);
  const beforeSource = Buffer.from(entry.content, "base64").toString("utf8");
  assert.equal(createHash("sha256").update(beforeSource).digest("hex"), entry.hash.toLowerCase());
  const before = createFeaturedAndFeedPresentationHarness(new Map([[file, beforeSource]])).featured("native-validation", "group-carousel");
  const current = createFeaturedAndFeedPresentationHarness(), after = current.featured("native-validation", "group-carousel");
  const nativePolicy = (html: string) => { const ast = pageCompositionAst(`<main>${html}</main>`), forms = ast.owned("form"); assert.equal(forms.length, 1); return ast.attr(forms[0]!, "noValidate") ?? ast.attr(forms[0]!, "novalidate"); };
  assert.equal(nativePolicy(before), undefined, "Captured Featured form relies on browser constraint validation before dispatch");
  const fields = ctaNativeProjection(after), beforeFields = ctaNativeProjection(before);
  assert.deepEqual(fields, beforeFields, "Native required/min/max/value/order are retained before comparing submission policy");
  const count = fields.find(field => field.name === "items_per_view"); assert.ok(count && count.required && count.min && count.max && count.type === "number");
  const configOwner = current.harness.load(resolve(ROOT, "src/lib/featured-modules/config.ts")) as typeof import("../src/lib/featured-modules/config.ts");
  for (const value of ["", "0", "999"]) {
    const data = new FormData(); for (const field of fields) if (!field.disabled && (!["checkbox", "radio"].includes(field.type) || field.checked)) data.append(field.name, field.value);
    data.set("items_per_view", value);
    const normalized = configOwner.buildFeaturedModuleConfig(data);
    assert.ok(normalized.itemsPerView >= Number(count.min) && normalized.itemsPerView <= Number(count.max), "The unchanged parser clamps invalid drafts, so native validation cannot be silently disabled");
  }
  assert.equal(nativePolicy(after), undefined, "Featured Runtime adoption must preserve native invalid-submit blocking rather than dispatch clamped drafts");
  const ast = pageCompositionAst(source), runtime = ast.owned("AdminFormRuntime"); assert.equal(runtime.length, 1); assert.equal(ast.attr(runtime[0]!, "noValidate"), "{false}");
  const omitted = source.replace(" noValidate={false}", ""); assert.notEqual(omitted, source);
  const omittedHtml = createFeaturedAndFeedPresentationHarness(new Map([[file, omitted]])).featured("native-validation", "group-carousel");
  assert.notEqual(nativePolicy(omittedHtml), undefined, "Removing the explicit consumer opt-in restores the Runtime default and must be rejected");
  const defaults = createBlockFamilyPresentationHarness();
  for (const name of ["hero", "cta", "cards", "content107"] as const) assert.notEqual(nativePolicy(defaults[name]()), undefined, `${name} keeps the existing Runtime default`);
  check("Actual Featured form preserves pre-dispatch native required/min/max validation despite parser clamping, rejects lost opt-in and preserves other Runtime defaults", true);
}

async function verifyFeaturedFormattingProjection(family: "featured" | "feed" | "breadcrumb" = "featured") {
  const react = await jiti.import<typeof import("react")>("react");
  const formatting = await jiti.import<typeof import("../src/components/admin/ui/AdminTextFormatControls.tsx")>("../src/components/admin/ui/AdminTextFormatControls.tsx");
  const runtimeFile = "src/components/admin/ui/AdminFormRuntime.tsx", rowFile = "src/components/admin/page-blocks/ModuleEditorPresentation.tsx";
  const runtimeSource = read(runtimeFile), rowSource = read(rowFile), serializationSource = read("src/lib/admin/form-dom-preservation.ts");
  const declaration = (source: string, name: string) => {
    const tree = ts.createSourceFile("featured-projection.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const node = tree.statements.find((item): item is ts.FunctionDeclaration => ts.isFunctionDeclaration(item) && item.name?.text === name);
    assert.ok(node, `Actual projection owner ${name} exists`); return node.getText(tree);
  };
  const evaluate = (source: string, bindings: Record<string, unknown>) => {
    const output: Record<string, unknown> = {};
    Function("exports", ...Object.keys(bindings), ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React } }).outputText)(output, ...Object.values(bindings));
    return output;
  };
  const controlledHooks = (nativeEffects = false) => {
    const cells: { value: unknown; dependencies?: readonly unknown[] }[] = []; let cursor = 0; const layouts: (() => void)[] = [];
    const same = (before: readonly unknown[] | undefined, after: readonly unknown[] | undefined) => Boolean(before && after && before.length === after.length && before.every((value, index) => Object.is(value, after[index])));
    const hooks = {
      useState(initial: unknown) { const index = cursor++; cells[index] ??= { value: typeof initial === "function" ? initial() : initial }; return [cells[index]!.value, (update: unknown) => { cells[index]!.value = typeof update === "function" ? update(cells[index]!.value) : update; }]; },
      useRef(initial: unknown) { const index = cursor++; cells[index] ??= { value: { current: initial } }; return cells[index]!.value; },
      useCallback(callback: unknown, dependencies: readonly unknown[]) { const index = cursor++; if (!same(cells[index]?.dependencies, dependencies)) cells[index] = { value: callback, dependencies }; return cells[index]!.value; },
      useLayoutEffect(callback: () => void, dependencies: readonly unknown[]) { const index = cursor++; if (!same(cells[index]?.dependencies, dependencies)) { cells[index] = { value: callback, dependencies }; layouts.push(callback); } },
      useEffect(callback: () => void, dependencies: readonly unknown[]) { const index = cursor++; if (nativeEffects && !same(cells[index]?.dependencies, dependencies)) { cells[index] = { value: callback, dependencies }; layouts.push(callback); } },
    };
    return { hooks, render<T>(callback: () => T) { cursor = 0; return callback(); }, commit() { for (const effect of layouts.splice(0)) effect(); } };
  };
  class LocalInput {
    name: string; value: string;
    constructor(name: string, value: string) { this.name = name; this.value = value; }
    hasAttribute() { return false; }
    getAttribute(name: string) { return name === "name" ? this.name : null; }
  }
  class LocalForm {
    elements: LocalInput[] = [];
    listeners = new Map<string, (event: { target: LocalInput }) => void>();
    ownerDocument = { addEventListener: (name: string, callback: (event: { target: LocalInput }) => void) => this.listeners.set(name, callback), removeEventListener: (name: string) => this.listeners.delete(name) };
    contains(target: LocalInput) { return this.elements.includes(target); }
  }
  class LocalFormData {
    form: LocalForm;
    constructor(form: LocalForm) { this.form = form; }
    entries() { return this.form.elements.filter(field => field.name).map(field => [field.name, field.value] as const)[Symbol.iterator](); }
  }
  const serialize = evaluate(`${declaration(serializationSource, "invalidDateDrafts")}\n${declaration(serializationSource, "serializeAdminForm")}`, { FormData: LocalFormData, HTMLInputElement: LocalInput }).serializeAdminForm as (form: LocalForm) => string;
  const navigation = await jiti.import<typeof import("../src/lib/admin/form-runtime.ts")>("../src/lib/admin/form-runtime.ts");
  const runtimeTree = pageCompositionAst(runtimeSource), notify = descendantsForProjection(runtimeTree.tree).find(node => ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === "notifyProjectionChange") as ts.VariableDeclaration | undefined;
  assert.ok(notify?.initializer);
  function descendantsForProjection(node: ts.Node): ts.Node[] { const children: ts.Node[] = []; ts.forEachChild(node, child => { children.push(child, ...descendantsForProjection(child)); }); return children; }
  const exercise = (candidate = rowSource, provider = true) => {
    const rowHooks = controlledHooks(), guardHooks = controlledHooks(), form = new LocalForm(), rootRef = { current: form }, destinations: string[] = [];
    let projection = { revision: 0 };
    const notifyProjectionChange = evaluate(`export const notify = ${notify.initializer!.getText(runtimeTree.tree)};`, { useCallback: (callback: unknown) => callback, setProjection: (update: (value: typeof projection) => typeof projection) => { projection = update(projection); } }).notify as () => void;
    const Guard = evaluate(`${declaration(runtimeSource, "resolveForm")}\n${declaration(runtimeSource, "useAdminUnsavedChangesGuard")}`, { React: react, ...guardHooks.hooks, HTMLFormElement: LocalForm, serializeAdminForm: serialize, LEAVE_WARNING: "fixture", resolveAdminFormNavigationDecision: navigation.resolveAdminFormNavigationDecision, useRouter: () => ({ push: (href: string) => destinations.push(href) }), window: { location: new URL("http://fixture.invalid/admin/featured/3") }, AdminConfirmDialog: () => null }).useAdminUnsavedChangesGuard as (props: { rootRef: typeof rootRef; projectionRevision: number; pending?: boolean }) => { isDirty: boolean; hasUnsavedChanges(): boolean; requestNavigation(href: string): void; dialog: ReactNode };
    const Row = evaluate(declaration(candidate, "ModuleEditorVisibilityAlignRow"), { React: react, ...rowHooks.hooks, useOptionalAdminFormRuntime: () => provider ? { notifyProjectionChange } : null, AdminCard: "section", AdminFormControlHeader: "header", AdminFormSwitch: "switch-probe", AdminTextFormatControls: formatting.default }).ModuleEditorVisibilityAlignRow as (props: Record<string, unknown>) => ReactNode;
    const flatten = (value: ReactNode): React.ReactElement<Record<string, unknown>>[] => Array.isArray(value) ? value.flatMap(flatten) : isValidElement<Record<string, unknown>>(value) ? [value, ...flatten(value.props.children as ReactNode)] : [];
    let tree: ReactNode;
    const renderRow = () => {
      tree = rowHooks.render(() => Row({ label: "العنوان", showName: "show_title", alignmentName: "title_alignment", boldName: "title_bold", alignmentDefault: "right", boldDefault: false }));
      form.elements = flatten(tree).filter(node => node.type === "input").map(node => new LocalInput(String(node.props.name), String(node.props.value)));
    };
    const guard = (pending = false) => {
      guardHooks.render(() => Guard({ rootRef, projectionRevision: projection.revision, pending })); guardHooks.commit();
      const result = guardHooks.render(() => Guard({ rootRef, projectionRevision: projection.revision, pending })); guardHooks.commit(); return result;
    };
    const click = (attribute: string, value?: string) => {
      const controls = flatten(tree).find(node => node.type === formatting.default); assert.ok(controls);
      const native = formatting.default(controls.props as Parameters<typeof formatting.default>[0]);
      const button = flatten(native).find(node => attribute in node.props && (value === undefined || node.props[attribute] === value)); assert.ok(button && typeof button.props.onClick === "function");
      button.props.onClick(); renderRow();
    };
    renderRow(); const initial = serialize(form); assert.equal(guard().isDirty, false);
    click("data-admin-text-format-bold"); assert.notEqual(serialize(form), initial, "Actual formatting button changes the submitted hidden tuple");
    let current = guard(); assert.equal(current.hasUnsavedChanges(), true);
    if (!provider) { assert.equal(projection.revision, 0); return; }
    assert.equal(current.isDirty, true, "Formatting-only commits must notify the actual Runtime dirty projection without a native change event");
    current.requestNavigation("/admin/pages-blocks/blocks/featured"); current = guard(); assert.ok(current.dialog); assert.deepEqual(destinations, []);
    const dialog = flatten(current.dialog).find(node => typeof node.props.onCancel === "function"); assert.ok(dialog && typeof dialog.props.onCancel === "function"); dialog.props.onCancel();
    click("data-admin-text-format-bold"); assert.equal(serialize(form), initial); assert.equal(guard().isDirty, false, "Restoring formatting clears Dirty through the existing serializer");
    click("data-admin-text-alignment", "center"); assert.equal(guard().isDirty, true);
    current = guard(true); current.requestNavigation("/admin/pages-blocks/blocks/featured"); assert.equal(guard(true).dialog, null); assert.deepEqual(destinations, []);
    click("data-admin-text-alignment", "right"); assert.equal(serialize(form), initial); assert.equal(guard().isDirty, false);
  };
  exercise(); exercise(rowSource, false);
  const mutant = rowSource.replaceAll(/\b\w+\?\.notifyProjectionChange\(\);/gu, ""); assert.notEqual(mutant, rowSource);
  assert.throws(() => exercise(mutant), assert.AssertionError);
  check("Actual formatting Buttons and shared Runtime protect hidden tuple Dirty/restore/navigation/pending, preserve outside-provider behavior and reject lost projection notification", true);
  if (family === "breadcrumb") {
    const file = "src/components/admin/page-blocks/editors/BreadcrumbManualItemsField.tsx", source = read(file), actual = createFeaturedAndFeedPresentationHarness().harness;
    const ui = { AdminActionButton: actual.load(resolve(ROOT, "src/components/admin/ui/AdminActionButton.tsx")).default, ...actual.load(resolve(ROOT, "src/components/admin/ui/AdminForm.tsx")), AdminLinkField: actual.load(resolve(ROOT, "src/components/admin/ui/AdminLinkField.tsx")).default };
    const repeater = actual.load(resolve(ROOT, "src/components/admin/page-blocks/ModuleEditorPresentation.tsx"), ["ModuleEditorRepeaterCard", "ModuleEditorRepeaterGrid"]), links = actual.load(resolve(ROOT, "src/lib/admin/links/link-defaults.ts")), utils = actual.load(resolve(ROOT, "src/lib/page-blocks/admin-utils.ts")), icons = actual.load(resolve(ROOT, "src/components/admin/AdminRowActions.tsx"));
    const exerciseBreadcrumb = (candidate = source, provider = true) => {
      const rowHooks = controlledHooks(), guardHooks = controlledHooks(), form = new LocalForm(), rootRef = { current: form }, destinations: string[] = [];
      let projection = { revision: 0 };
      const notifyProjectionChange = evaluate(`export const notify = ${notify.initializer!.getText(runtimeTree.tree)};`, { useCallback: (callback: unknown) => callback, setProjection: (update: (value: typeof projection) => typeof projection) => { projection = update(projection); } }).notify as () => void;
      const Field = evaluate(declaration(candidate, "BreadcrumbManualItemsField"), { React: react, ...rowHooks.hooks, useOptionalAdminFormRuntime: () => provider ? { notifyProjectionChange } : null, linkDefaultFromContainer: links.linkDefaultFromContainer, fieldClassName: utils.fieldClassName, TrashIcon: icons.TrashIcon, AdminActionButton: ui.AdminActionButton, AdminFormControlHeader: ui.AdminFormControlHeader, AdminFormField: ui.AdminFormField, AdminLinkField: ui.AdminLinkField, ModuleEditorRepeaterCard: repeater.ModuleEditorRepeaterCard, ModuleEditorRepeaterGrid: repeater.ModuleEditorRepeaterGrid }).default as (props: Record<string, unknown>) => ReactNode;
      const Guard = evaluate(`${declaration(runtimeSource, "resolveForm")}\n${declaration(runtimeSource, "useAdminUnsavedChangesGuard")}`, { React: react, ...guardHooks.hooks, HTMLFormElement: LocalForm, serializeAdminForm: serialize, LEAVE_WARNING: "fixture", resolveAdminFormNavigationDecision: navigation.resolveAdminFormNavigationDecision, useRouter: () => ({ push: (href: string) => destinations.push(href) }), window: { location: new URL("http://fixture.invalid/admin/breadcrumb/3") }, AdminConfirmDialog: () => null }).useAdminUnsavedChangesGuard as (props: { rootRef: typeof rootRef; projectionRevision: number; pending?: boolean }) => { isDirty: boolean; hasUnsavedChanges(): boolean; requestNavigation(href: string): void; dialog: ReactNode };
      const props = { items: [{ label: "أول", href: "/about" }, { label: "ثان", href: "/contact" }], maxItems: 3 };
      let tree: ReactNode;
      const nodes = (): React.ReactElement<Record<string, unknown>>[] => { const result: React.ReactElement<Record<string, unknown>>[] = []; const visit = (value: unknown) => { if (Array.isArray(value)) { value.forEach(visit); return; } if (!isValidElement<Record<string, unknown>>(value)) return; result.push(value); for (const child of Object.values(value.props)) if (typeof child !== "function") visit(child); }; visit(tree); return result; };
      const render = () => { tree = rowHooks.render(() => Field(props)); form.elements = [...feedSuccessfulFormData(ctaNativeProjection(renderToStaticMarkup(tree)))].map(([name, value]) => new LocalInput(name, String(value))); };
      const guard = (pending = false) => { guardHooks.render(() => Guard({ rootRef, projectionRevision: projection.revision, pending })); guardHooks.commit(); const result = guardHooks.render(() => Guard({ rootRef, projectionRevision: projection.revision, pending })); guardHooks.commit(); return result; };
      const click = (label: string) => { const node = nodes().find(node => node.props["aria-label"] === label || node.props.children === label); assert.ok(node && typeof node.props.onClick === "function", label); node.props.onClick(); render(); };
      render(); const baseline = serialize(form); assert.equal(guard().isDirty, false);
      click("تحريك عنصر المسار 1 لأعلى"); assert.equal(projection.revision, 0); assert.equal(serialize(form), baseline);
      click("تحريك عنصر المسار 1 لأسفل"); assert.notEqual(serialize(form), baseline, "Actual Breadcrumb movement commits ordered native labels and Link tuples");
      if (!provider) { assert.equal(projection.revision, 0); return; }
      assert.equal(guard().isDirty, true, "Structural-only Breadcrumb movement must notify the actual Runtime dirty snapshot");
      let current = guard(); current.requestNavigation("/admin/pages-blocks/blocks/breadcrumb"); current = guard(); assert.ok(current.dialog); assert.deepEqual(destinations, []);
      const dialog = isValidElement<Record<string, unknown>>(current.dialog) ? current.dialog.props.children : null, cancel = isValidElement<Record<string, unknown>>(dialog) ? dialog : null; assert.ok(cancel && typeof cancel.props.onCancel === "function"); cancel.props.onCancel();
      click("تحريك عنصر المسار 2 لأعلى"); assert.equal(serialize(form), baseline); assert.equal(guard().isDirty, false);
      click("إضافة عنصر مسار"); assert.notEqual(serialize(form), baseline); assert.equal(guard().isDirty, true);
      const atLimit = projection.revision; click("إضافة عنصر مسار"); assert.equal(projection.revision, atLimit, "Maximum-row no-op cannot notify a mutation");
      click("حذف عنصر المسار 3"); assert.equal(serialize(form), baseline); assert.equal(guard().isDirty, false);
      click("حذف عنصر المسار 2"); assert.equal(guard().isDirty, true); click("حذف عنصر المسار 1"); assert.equal(form.elements.length, 0, "Breadcrumb retains its legitimate zero-row state");
      current = guard(true); current.requestNavigation("/admin/pages-blocks/blocks/breadcrumb"); assert.equal(guard(true).dialog, null); assert.deepEqual(destinations, []);
    };
    exerciseBreadcrumb(); exerciseBreadcrumb(source, false);
    const lost = source.replaceAll(/\b\w+\?\.notifyProjectionChange\(\);/gu, ""); assert.notEqual(lost, source); assert.throws(() => exerciseBreadcrumb(lost), assert.AssertionError);
    check("Actual Breadcrumb structural actions preserve ordered Link/native tuples, dirty/navigation/pending/restore, maximum no-op and zero-row state; lost notification and outside-provider behavior remain protected", true);
  }
  if (family === "feed") {
    const file = "src/components/admin/page-blocks/FeedModuleFilterFields.tsx", source = read(file), actual = createFeaturedAndFeedPresentationHarness().harness;
    const ui = { ADMIN_FORM_STACK_CLASS_NAME: actual.load(resolve(ROOT, "src/components/admin/ui/AdminForm.tsx")).ADMIN_FORM_STACK_CLASS_NAME, AdminCheckbox: actual.load(resolve(ROOT, "src/components/admin/ui/AdminCheckbox.tsx")).default, AdminFormGrid: actual.load(resolve(ROOT, "src/components/admin/ui/AdminFormRuntime.tsx")).AdminFormGrid, AdminFormSwitch: actual.load(resolve(ROOT, "src/components/admin/ui/AdminFormSwitch.tsx")).default }, sections = actual.load(resolve(ROOT, "src/components/admin/page-blocks/ModuleEditorPresentation.tsx"), ["ModuleEditorSection"]), headers = actual.load(resolve(ROOT, "src/components/admin/ui/AdminModuleTabs.tsx"), ["AdminModuleSectionHeader"]), styles = actual.load(resolve(ROOT, "src/lib/admin/admin-ui-styles.ts"));
    const inspectFilter = (candidate: string) => {
      const filterHooks = controlledHooks(), guardHooks = controlledHooks(true), form = new LocalForm(), rootRef = { current: form }, destinations: string[] = [];
      const sourceTree = pageCompositionAst(candidate).tree, functions = sourceTree.statements.filter((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && Boolean(node.name && ["getSeriesOptions", "getInitialSeriesSlugs", "FeedModuleFilterFields"].includes(node.name.text))); assert.equal(functions.length, 3);
      const Filter = evaluate(functions.map(node => node.getText(sourceTree)).join("\n"), { React: react, ...filterHooks.hooks, useMemo: (callback: () => unknown) => callback(), ADMIN_FORM_STACK_CLASS_NAME: ui.ADMIN_FORM_STACK_CLASS_NAME, AdminCheckbox: ui.AdminCheckbox, AdminFormGrid: ui.AdminFormGrid, AdminFormSwitch: ui.AdminFormSwitch, ModuleEditorSection: sections.ModuleEditorSection, AdminModuleSectionHeader: headers.AdminModuleSectionHeader, adminChoiceButtonClassName: styles.adminChoiceButtonClassName, adminFormHintClassName: styles.adminFormHintClassName }).default as (props: Record<string, unknown>) => ReactNode;
      const Guard = evaluate(`${declaration(runtimeSource, "resolveForm")}\n${declaration(runtimeSource, "useAdminUnsavedChangesGuard")}`, { React: react, ...guardHooks.hooks, HTMLFormElement: LocalForm, Node: LocalInput, serializeAdminForm: serialize, LEAVE_WARNING: "fixture", resolveAdminFormNavigationDecision: navigation.resolveAdminFormNavigationDecision, useRouter: () => ({ push: (href: string) => destinations.push(href) }), window: { location: new URL("http://fixture.invalid/admin/feed/1"), addEventListener() {}, removeEventListener() {} }, document: { addEventListener() {}, removeEventListener() {} }, AdminConfirmDialog: () => null }).useAdminUnsavedChangesGuard as (props: { rootRef: typeof rootRef; projectionRevision: number; pending?: boolean }) => { isDirty: boolean; hasUnsavedChanges(): boolean; requestNavigation(href: string): void; dialog: ReactNode };
      const categories = [{ id: 1, slug: "first", name: "أول" }, { id: 2, slug: "second", name: "ثان" }], series = [{ id: 11, slug: "first-series", name: "سلسلة أولى" }, { id: 12, slug: "second-series", name: "سلسلة ثانية" }];
      const props = { config: { query: { categorySlugs: ["first", "second"], seriesSlugs: ["first-series", "second-series"] } }, filterOptions: { categories, series, seriesByCategorySlug: { first: [series[0]], second: [series[1]] } } };
      const flatten = (value: ReactNode): React.ReactElement<Record<string, unknown>>[] => Array.isArray(value) ? value.flatMap(flatten) : isValidElement<Record<string, unknown>>(value) ? [value, ...flatten(value.props.children as ReactNode)] : [];
      let tree: ReactNode; const render = () => { tree = filterHooks.render(() => Filter(props)); form.elements = [...feedSuccessfulFormData(ctaNativeProjection(renderToStaticMarkup(tree)))].map(([name, value]) => new LocalInput(name, String(value))); form.elements.push(new LocalInput("", "")); };
      const guard = (pending = false) => { guardHooks.render(() => Guard({ rootRef, projectionRevision: 0, pending })); guardHooks.commit(); const result = guardHooks.render(() => Guard({ rootRef, projectionRevision: 0, pending })); guardHooks.commit(); return result; };
      const change = (name: string, value: string, checked = true) => { const control = flatten(tree).find(node => name === "all" ? "data-feed-series-all" in node.props : node.props.name === name && node.props.value === value); assert.ok(control && typeof control.props.onChange === "function"); control.props.onChange({ currentTarget: { checked, value }, target: { checked, value } }); render(); const listener = form.listeners.get("change"); assert.ok(listener, "Actual Runtime installs its document change listener"); listener({ target: form.elements.at(-1)! }); };
      render(); const initial = serialize(form); assert.equal(guard().isDirty, false);
      change("category_slugs", "second", false); assert.equal(guard().isDirty, true); assert.ok(!serialize(form).includes("second-series"), "Actual category callback prunes its dependent hidden/native series selection");
      change("category_slugs", "second"); assert.equal(guard().isDirty, true, "Restoring a category does not invent its cleared series selection"); change("series_slugs", "second-series"); assert.equal(serialize(form), initial); assert.equal(guard().isDirty, false);
      change("all", ""); let current = guard(); assert.equal(current.isDirty, true); assert.ok(!serialize(form).includes("series_slugs")); current.requestNavigation("/admin/pages-blocks/blocks/feed"); current = guard(); assert.ok(current.dialog); assert.deepEqual(destinations, []);
      const cancel = flatten(current.dialog).find(node => typeof node.props.onCancel === "function"); assert.ok(cancel && typeof cancel.props.onCancel === "function"); cancel.props.onCancel();
      change("series_slugs", "first-series"); change("series_slugs", "second-series"); assert.equal(serialize(form), initial); assert.equal(guard().isDirty, false);
      current = guard(true); current.requestNavigation("/admin/pages-blocks/blocks/feed"); assert.equal(guard(true).dialog, null); assert.deepEqual(destinations, []);
    };
    inspectFilter(source);
    const lostPrune = source.replace("seriesSlugs: current.seriesSlugs.filter((slug) => allowedSeriesSlugs.has(slug))", "seriesSlugs: current.seriesSlugs"); assert.notEqual(lostPrune, source); assert.throws(() => inspectFilter(lostPrune), assert.AssertionError);
    check("Actual Feed category pruning and All Series native callbacks drive Runtime Dirty/navigation/pending, restore exact serialized values and reject lost dependent pruning", true);
  }
}

async function verifyFeedFamilyAdoption() {
  const file = "src/components/admin/page-blocks/FeedModuleEditClient.tsx", source = read(file);
  const inspect = (candidate: string) => {
    const ast = pageCompositionAst(candidate), runtime = ast.owned("AdminFormRuntime"), feedback = ast.owned("BlockEditorSaveFeedback");
    assert.ok(ast.canonical("AdminFormRuntime", "/ui/AdminFormRuntime") && ast.canonical("BlockEditorSaveFeedback", "/BlockEditorContextHeader"));
    assert.equal(runtime.length, 1); assert.equal(feedback.length, 1);
    for (const legacy of ["form", "AdminFormPendingFields", "ModuleEditorFeedback"]) assert.equal(ast.owned(legacy).length, 0);
    for (const [name, value] of [["key", "{block.id}"], ["mode", '"edit"'], ["entityKey", '{`block-template-feed:${block.id}`}'], ["savedRevision", "{block.updated_at}"], ["redirectAction", "{updateAction}"], ["noValidate", "{false}"]]) assert.equal(ast.attr(runtime[0]!, name!), value);
    for (const name of ["entityKey", "savedRevision"]) assert.equal(ast.attr(feedback[0]!, name), ast.attr(runtime[0]!, name));
    assert.equal(ast.attr(ast.owned("ModuleEditorIdentitySection")[0]!, "fieldRows"), '"inline"');
    assert.equal(ast.owned("FeedModuleFilterFields").length, 1); assert.equal(ast.owned("FeedPresentationVariantFields").length, 1);
    const pages = ast.owned("ModuleEditorPagesTab"); assert.equal(pages.length, 1); assert.equal(ast.attr(pages[0]!, "assignmentContext"), "{assignmentContext}");
    const title = ast.owned("input").find(node => ast.attr(node, "name") === '"widget_title"'); assert.ok(title && title.attributes.properties.some(node => ts.isJsxAttribute(node) && node.name.getText(ast.tree) === "required"));
  };
  inspect(source);
  const mutants = [source.replaceAll("AdminFormRuntime", "ParallelRuntime"), source.replaceAll("BlockEditorSaveFeedback", "ParallelFeedback"), source.replace("savedRevision={block.updated_at}", ""), source.replace('fieldRows="inline"', ""), source.replace(" noValidate={false}", ""), source.replace("redirectAction={updateAction}", "action={updateAction}"), source.replace("assignmentContext={assignmentContext}", "assignmentContext={null}"), source.replace('name="widget_title"', 'name="lost_title"')];
  for (const mutant of mutants) { assert.notEqual(mutant, source); assert.throws(() => inspect(mutant), assert.AssertionError); }
  check(`Feed Runtime/Feedback/revision/native validation/Identity/Assignments source contracts reject ${mutants.length} actual consumer bypasses`, true);
  const filterFile = "src/components/admin/page-blocks/FeedModuleFilterFields.tsx", filterSource = read(filterFile);
  const assertHint = (candidate: string) => { const ast = pageCompositionAst(candidate); assert.ok(ast.canonical("adminFormHintClassName", "/admin/admin-ui-styles")); const empty = ast.owned("p"); assert.equal(empty.length, 1); assert.equal(ast.attr(empty[0]!, "className"), "{adminFormHintClassName()}"); };
  assertHint(filterSource); const lostHint = filterSource.replace("className={adminFormHintClassName()}", 'className="text-sm"'); assert.notEqual(lostHint, filterSource); assert.throws(() => assertHint(lostHint));
  check("Feed's real empty category hint uses the existing Hint owner and rejects a restored local visual path", true);
  const manager = pageCompositionAst(read("src/components/admin/page-blocks/BlockModuleManagerClient.tsx"));
  const createRuntime = manager.owned("AdminFormRuntime").find(node => manager.attr(node, "mode") === '"create"'); assert.ok(createRuntime); assert.equal(manager.attr(createRuntime, "action"), "{createAction}");
  const choice = manager.owned("AdminFormListboxSelect").find(node => manager.attr(node, "name")?.includes('"feed_type"')); assert.ok(choice);
  const size = choice.attributes.properties.find((node): node is ts.JsxAttribute => ts.isJsxAttribute(node) && node.name.getText(manager.tree) === "controlSize")?.initializer; assert.ok(size && ts.isJsxExpression(size) && size.expression);
  const controlSize = Function("moduleKey", `return ${size.expression.getText(manager.tree)};`) as (kind: string) => unknown;
  const registered = await jiti.import<typeof import("../src/lib/page-blocks/types.ts")>("../src/lib/page-blocks/types.ts"); for (const kind of registered.PAGE_MODULE_KINDS) assert.equal(controlSize(kind), ["cta", "cards", "featured", "feed"].includes(kind) ? "compact" : undefined);
  for (const name of ["name", "slug", "widget_title", "limit"]) {
    const input = manager.owned("input").find(node => manager.attr(node, "name") === JSON.stringify(name)); assert.ok(input);
    const attribute = input.attributes.properties.find((node): node is ts.JsxAttribute => ts.isJsxAttribute(node) && node.name.getText(manager.tree) === "className")?.initializer; assert.ok(attribute && ts.isJsxExpression(attribute) && attribute.expression && ts.isCallExpression(attribute.expression));
    const scale = attribute.expression.arguments[1]; assert.ok(scale); assert.equal(Function("moduleKey", `return ${scale.getText(manager.tree)};`)("feed"), "compact");
    assert.equal(manager.attr(input, "defaultValue"), name === "limit" ? "{3}" : undefined, "Quick Create keeps its original initial values");
  }
  check("Feed's five actual Create controls use canonical compact ports while preserving original Runtime binding, scalar names and initial limit3", true);
  verifyFeaturedAndFeedTabPresentation();
  await verifyFeaturedFormattingProjection("feed");
  verifyBlockFamilyCentralPropagation(["hero", "cta", "cards", "content107", "featured", "feed"]);
  verifyBlockEditorSaveFeedback("feed");
  const revision = await jiti.import<typeof import("../src/lib/admin/form-runtime.ts")>("../src/lib/admin/form-runtime.ts"); for (const pending of [false, true]) for (const dirty of [false, true]) assert.equal(revision.shouldAcceptAdminFormSource({ pending, dirty }), !pending && !dirty);
  check("Feed's adopted incoming-source policy rejects replacement of pending or dirty drafts", true);
  await verifyBlockLibraryPreview("feed");
  await verifyFeedLifecycle();
}

async function verifyRemainingBlockRuntimeAdoption() {
  type Kind = "breadcrumb" | "media-hub" | "media-sidebar";
  const files: Record<Kind, string> = { breadcrumb: "src/components/admin/page-blocks/BreadcrumbModuleEditClient.tsx", "media-hub": "src/components/admin/page-blocks/MediaHubModuleEditClient.tsx", "media-sidebar": "src/components/admin/page-blocks/MediaSidebarModuleEditClient.tsx" };
  const baselineArg = process.argv.find(value => value.startsWith("--baseline-dir=")); assert.ok(baselineArg, "Remaining Runtime proof requires the captured dirty baseline directory");
  const overrides = new Map(Object.values(files).map(file => [file, readFileSync(resolve(ROOT, baselineArg.slice(15), file), "utf8")]));
  const current = createFeaturedAndFeedPresentationHarness().harness, before = createFeaturedAndFeedPresentationHarness(overrides).harness;
  const hubConfig = current.load(resolve(ROOT, "src/lib/media-hub-modules/parse-config.ts")) as typeof import("../src/lib/media-hub-modules/parse-config.ts");
  const sidebarConfig = current.load(resolve(ROOT, "src/lib/media-sidebar-modules/parse-config.ts")) as typeof import("../src/lib/media-sidebar-modules/parse-config.ts");
  const labels = current.load(resolve(ROOT, "src/lib/media-hub-modules/admin-present.ts")) as typeof import("../src/lib/media-hub-modules/admin-present.ts");
  const sidebarLabels = current.load(resolve(ROOT, "src/lib/media-sidebar-modules/admin-present.ts")) as typeof import("../src/lib/media-sidebar-modules/admin-present.ts");
  const listing = current.load(resolve(ROOT, "src/lib/collection-modules/collection-view.ts")) as typeof import("../src/lib/collection-modules/collection-view.ts");
  const content = current.load(resolve(ROOT, "src/lib/admin/content/content-types.ts")) as typeof import("../src/lib/admin/content/content-types.ts");
  type Case = { kind: Kind; variant: string; status: string; config: import("../src/lib/database.types.ts").Json };
  const cases: Case[] = [];
  for (const status of ["published", "unpublished"]) {
    for (const source of ["navigation", "manual"]) cases.push({ kind: "breadcrumb", variant: source, status, config: { source, showHome: status === "published", currentLabelOverride: "عنوان محفوظ", manualItems: [{ label: "عنصر أول", href: "/about" }, { label: "عنصر ثان", href: "/contact" }] } });
    for (const key of Object.keys(labels.MEDIA_HUB_SECTION_LABELS).filter(key => key !== "featured") as import("../src/lib/media-hub-modules/types.ts").MediaHubSectionKey[]) cases.push({ kind: "media-hub", variant: key, status, config: JSON.parse(JSON.stringify(hubConfig.MEDIA_HUB_SECTION_DEFAULTS[key].config)) });
    for (const key of Object.keys(sidebarLabels.MEDIA_SIDEBAR_WIDGET_LABELS) as import("../src/lib/media-sidebar-modules/types.ts").MediaSidebarWidgetKey[]) cases.push({ kind: "media-sidebar", variant: key, status, config: JSON.parse(JSON.stringify(sidebarConfig.MEDIA_SIDEBAR_WIDGET_DEFAULTS[key].config)) });
  }
  for (const type of content.MEDIA_EDITABLE_CONTENT_TYPES) for (const presentation of listing.COLLECTION_LISTING_LAYOUTS) cases.push({ kind: "media-hub", variant: type === "video" ? "videos" : type === "site_update" ? "site-updates" : type === "news" ? "press" : type, status: "published", config: JSON.parse(JSON.stringify(hubConfig.parseMediaHubModuleConfig({ placement: "listing", type, listing: { presentation, itemLimit: 6, itemsPerRow: 3 } }, "press"))) });
  for (const key of ["latest", "popular"] as const) cases.push({ kind: "media-sidebar", variant: key, status: "published", config: JSON.parse(JSON.stringify(sidebarConfig.parseMediaSidebarModuleConfig({ source: { kind: "categories", categorySlug: "fixture-category" }, limit: 4, presentation: "group-carousel" }, key))) });
  const render = (harness: typeof current, row: Case) => {
    const Feedback = harness.load(resolve(ROOT, "src/components/admin/AdminFeedbackProvider.tsx")).default as typeof import("../src/components/admin/AdminFeedbackProvider.tsx").default;
    const identity = { id: 701, name: "اسم محفوظ", slug: "fixture", description: "وصف داخلي محفوظ", status: row.status, updated_at: "persisted-revision" };
    const common = { assignmentContext: { pages: [{ id: 36, title: "صفحة محفوظة", slug: "about", path: "/about" }], assignments: [] }, updateAction: () => { throw Error("SSR must not save"); }, saved: false };
    let element: ReactNode;
    if (row.kind === "breadcrumb") { const Editor = harness.load(resolve(ROOT, files.breadcrumb)).default as typeof import("../src/components/admin/page-blocks/BreadcrumbModuleEditClient.tsx").default; const config = harness.load(resolve(ROOT, "src/lib/page-blocks/configs.ts")) as typeof import("../src/lib/page-blocks/configs.ts"); element = createElement(Editor, { ...common, block: { ...identity, style_preset: "premium-dark" }, config: config.asBreadcrumbConfig(row.config) }); }
    else if (row.kind === "media-hub") { const Editor = harness.load(resolve(ROOT, files["media-hub"])).default as typeof import("../src/components/admin/page-blocks/MediaHubModuleEditClient.tsx").default; element = createElement(Editor, { ...common, block: { ...identity, section_key: row.variant, config: row.config } }); }
    else { const Editor = harness.load(resolve(ROOT, files["media-sidebar"])).default as typeof import("../src/components/admin/page-blocks/MediaSidebarModuleEditClient.tsx").default; element = createElement(Editor, { ...common, block: { ...identity, widget_key: row.variant, config: row.config }, categories: [{ slug: "fixture-category", name: "تصنيف", depth: 0 }] }); }
    return renderToStaticMarkup(createElement(Feedback, null, element));
  };
  const nativePolicy = (html: string) => { const ast = pageCompositionAst(`<main>${html}</main>`), forms = ast.owned("form"); assert.equal(forms.length, 1); return ast.attr(forms[0], "noValidate") ?? ast.attr(forms[0], "novalidate"); };
  const observations = [];
  for (const row of cases) { const previous = render(before, row), html = render(current, row), fields = ctaNativeProjection(html); assert.deepEqual(fields, ctaNativeProjection(previous), `${row.kind}/${row.variant}: every native name/value/order/required/bound remains unchanged`); assert.deepEqual([...feedSuccessfulFormData(fields)], [...feedSuccessfulFormData(ctaNativeProjection(previous))]); assert.equal(nativePolicy(previous), undefined); assert.equal(nativePolicy(html), undefined); observations.push({ kind: row.kind, variant: row.variant, status: row.status, fields: fields.length }); }
  check(`Three remaining Runtime adopters preserve ${cases.length} captured-baseline SSR native-binding/FormData projection states across actual Breadcrumb, MediaHub hub/listing and Sidebar source contracts, including native validation policy`, true);
  let negatives = 0;
  for (const kind of Object.keys(files) as Kind[]) {
    const source = read(files[kind]), inspect = (candidate: string) => {
      const ast = pageCompositionAst(candidate), runtime = ast.owned("AdminFormRuntime"), feedback = ast.owned("BlockEditorSaveFeedback"); assert.equal(runtime.length, 1); assert.equal(feedback.length, 1); assert.ok(ast.canonical("AdminFormRuntime", "/ui/AdminFormRuntime")); assert.ok(ast.canonical("BlockEditorSaveFeedback", "/BlockEditorContextHeader"));
      for (const [name, value] of Object.entries({ key: "{block.id}", savedRevision: "{block.updated_at}", mode: '"edit"', entityKey: "{`block-template-" + kind + ":${block.id}`}", redirectAction: "{updateAction}", noValidate: "{false}" })) assert.equal(ast.attr(runtime[0], name), value);
      for (const name of ["entityKey", "savedRevision"]) assert.equal(ast.attr(feedback[0], name), ast.attr(runtime[0], name));
      for (const legacy of ["form", "AdminFormPendingFields", "ModuleEditorFeedback"]) assert.equal(ast.owned(legacy).length, 0);
      const prior = pageCompositionAst(overrides.get(files[kind])!), normalizeNewlines = (text: string) => text.replace(/\r\n/g, "\n"); assert.equal(normalizeNewlines(ast.owned("ModuleEditorIdentitySection")[0].getText(ast.tree)), normalizeNewlines(prior.owned("ModuleEditorIdentitySection")[0].getText(prior.tree)), "Runtime adoption preserves the family's original identity presentation");
      const tabs = (value: ReturnType<typeof pageCompositionAst>) => normalizeNewlines(value.owned("ModuleEditorTabs")[0].attributes.properties.find(node => ts.isJsxAttribute(node) && node.name.getText(value.tree) === "tabs")?.getText(value.tree) ?? ""); assert.equal(tabs(ast), tabs(prior), "Runtime adoption preserves all original panels and field topology");
    };
    inspect(source);
    for (const mutant of [source.replaceAll("AdminFormRuntime", "ParallelRuntime"), source.replace("savedRevision={block.updated_at}", ""), source.replace("noValidate={false}", ""), source.replaceAll("BlockEditorSaveFeedback", "ParallelFeedback"), source.replace("redirectAction={updateAction}", "action={updateAction}")]) { assert.notEqual(mutant, source); assert.throws(() => inspect(mutant), assert.AssertionError); negatives++; }
    const omitted = source.replace(" noValidate={false}", ""), changed = createFeaturedAndFeedPresentationHarness(new Map([[files[kind], omitted]])).harness;
    assert.notEqual(nativePolicy(render(changed, cases.find(row => row.kind === kind)!)), undefined, "Actual Runtime default proves the consumer validation opt-in is necessary"); negatives++;
    verifyBlockEditorSaveFeedback(kind);
  }
  check(`Three remaining Runtime consumers retain source revision/entity identity, original panel topology and validation while rejecting ${negatives} source/SSR regressions`, true);
  const route = read("src/app/admin/pages-blocks/blocks/breadcrumb/[id]/page.tsx"); assert.ok(/\.select\("[^"]*updated_at/u.test(route), "Breadcrumb Edit reads the revision passed into Runtime");
  const runtime = await jiti.import<typeof import("../src/lib/admin/form-runtime.ts")>("../src/lib/admin/form-runtime.ts"); for (const pending of [false, true]) for (const dirty of [false, true]) assert.equal(runtime.shouldAcceptAdminFormSource({ pending, dirty }), !pending && !dirty);
  const stackFile = "src/components/admin/ui/AdminForm.tsx", originalStack = read(stackFile), changedStack = originalStack.replace('ADMIN_FORM_STACK_CLASS_NAME = "space-y-5"', 'ADMIN_FORM_STACK_CLASS_NAME = "space-y-6"'); assert.notEqual(changedStack, originalStack);
  const changed = createFeaturedAndFeedPresentationHarness(new Map([[stackFile, changedStack]])).harness;
  for (const kind of Object.keys(files) as Kind[]) { const row = cases.find(row => row.kind === kind)!, original = render(current, row), mutated = render(changed, row); assert.notEqual(mutated, original); assert.ok(mutated.includes("space-y-6")); assert.deepEqual(ctaNativeProjection(mutated), ctaNativeProjection(original)); }
  check("All three real editor consumers inherit the existing Stack owner and pending/dirty source-acceptance policy without changing native fields", true);
  await verifyFeaturedFormattingProjection("breadcrumb");
  console.log(`EVIDENCE ${JSON.stringify({ scope: "remaining-block-runtime-adoption", cases: observations, sourceNegatives: negatives, propagationComparisons: 3, infrastructure: "actual React/Runtime owners with controlled hook/native projection transports", hostedWrites: 0, browserFormData: false, sqlExecuted: false })}`);
}
if (process.argv.includes("--remaining-block-runtime-adoption")) {
  const previousFetch = globalThis.fetch; globalThis.fetch = async () => { throw Error("Remaining block Runtime fixtures forbid network"); };
  try { await verifyRemainingBlockRuntimeAdoption(); } finally { globalThis.fetch = previousFetch; }
  console.log(`Remaining Block Runtime Adoption passed (${passed} affected actual-owner groups; no hosted Browser/SQL/RLS proof).`); process.exit(0);
}
if (process.argv.includes("--breadcrumb-structural-projection")) {
  const previousFetch = globalThis.fetch; globalThis.fetch = async () => { throw Error("Breadcrumb projection proof forbids network"); };
  try { await verifyFeaturedFormattingProjection("breadcrumb"); } finally { globalThis.fetch = previousFetch; }
  console.log(`Breadcrumb structural projection passed (${passed} actual-owner groups; controlled hook/DOM transport only).`); process.exit(0);
}
if (process.argv.includes("--feed-family-adoption")) {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw Error("Feed adoption fixtures forbid network"); };
  try { await verifyFeedNativePreservation(); await verifyFeedFamilyAdoption(); }
  finally { globalThis.fetch = previousFetch; }
  console.log(`Feed Family Adoption passed (${passed} affected actual-owner groups; isolated infrastructure, not live Browser/SQL/RLS proof).`);
  process.exit(0);
}

if (process.argv.includes("--featured-family-adoption")) {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error("Featured isolated adoption forbids network"); };
  try {
    if (process.argv.includes("--validation-only")) verifyFeaturedNativeValidation();
    else {
      await verifyFeaturedFormattingProjection();
      if (!process.argv.includes("--formatting-only")) { verifyFeaturedNativeValidation(); await verifyFeaturedFamilyAdoption(); }
    }
  } finally { globalThis.fetch = previousFetch; }
  console.log(`Featured Family Adoption passed (${passed} affected actual-owner checks; isolated infrastructure, not Browser/SQL/RLS proof).`);
  process.exit(0);
}
if (!process.argv.includes("--cards-family-adoption")) {
if (process.argv.includes("--cta-family-adoption")) {
  await verifyCtaFamilyAdoption();
  console.log(`CTA Family Adoption passed (${passed} affected actual-owner checks; controlled infrastructure only, not Browser/SQL/RLS proof).`);
  process.exit(0);
}
if (process.argv.includes("--hero-navigation-feedback")) {
  await verifyHeroNavigationFeedback();
  console.log(`Hero Navigation/Feedback passed (${passed} affected executable-owner checks; controlled hook/state transport, not mounted Browser or DB/RLS proof).`);
  process.exit(0);
}
if (process.argv.includes("--premium-output-contract")) {
  check("Premium acceptance fresh output retains default behavior and rejects malformed, linked or existing boundaries without historical writes", verifyPremiumAcceptanceOutputContract());
  console.log(`Premium output contract passed (${passed} affected check; controlled filesystem only).`);
  process.exit(0);
}
if (process.argv.includes("--page-visual-map")) {
  await verifyPageVisualMap();
  console.log(`Page Visual Map verification passed (${passed} affected checks; actual component SSR and callback ports only).`);
  process.exit(0);
}
if (process.argv.includes("--admin-module-batch-controls")) {
  await verifyAdminModuleBatchControls();
  console.log(`Admin Module batch controls passed (${passed} affected source/SSR checks; Browser, persistence and Owner approval remain separate).`);
  process.exit(0);
}
if (process.argv.includes("--page-composition")) {
  verifyPageCompositionPresentation();
  console.log(`Page Composition Presentation verification passed (${passed} affected checks; no module-family, browser or native journey rerun).`);
  process.exit(0);
}
if (process.argv.includes("--block-family-presentation")) {
  await verifyBlockFamilyPresentation();
  console.log(`Block Family Presentation verification passed (${passed} affected source/SSR checks; no browser, save or DB proof).`);
  process.exit(0);
}
if (process.argv.includes("--block-review-nested-presentation")) {
  await verifyBlockReviewNestedPresentation();
  console.log(`Block Review nested presentation passed (${passed} affected source/SSR checks; Live and Owner review remain separate).`);
  process.exit(0);
}
if (process.argv.includes("--owner-review-final")) {
  await verifyOwnerReviewContentDescendants();
  await verifyOwnerReviewFinalAdoption();
  console.log(`Final Owner Review protection passed (${passed} affected source/contract checks; browser and Owner approval remain Pending).`);
  process.exit(0);
}
if (process.argv.includes("--owner-review-grid-footer")) {
  if (process.argv.includes("--footer-fields-only")) verifyOwnerReviewFooterFields();
  else await verifyOwnerReviewGridAndFooter();
  console.log(`Final Grid/Footer protection passed (${passed} affected checks; other successful checks were not rerun).`);
  process.exit(0);
}
if (process.argv.includes("--compact-inline-defaults")) {
  check("Unified Compact Inline defaults preserve actual native payload and supported controls with structural negatives", await verifyCompactInlineDefaults());
  console.log(`Unified Compact Inline verification passed (${passed} affected source/SSR check; no unrelated presentation rerun).`);
  process.exit(0);
}
if (process.argv.includes("--section-header-defaults")) {
  check("Unified Section Header defaults preserve structural geometry, canonical identity and native summaries; negative probes reject regression", await verifyUnifiedSectionHeaderDefaults());
  console.log(`Unified Section Header verification passed (${passed} affected source/SSR check; no unrelated presentation rerun).`);
  process.exit(0);
}
if (process.argv.includes("--panel-composition")) {
  await verifyBlockPanelComposition();
  console.log(`Block Panel composition passed (${passed} affected source/SSR checks; Live and Owner review remain separate).`);
  await new Promise<void>((done, reject) => process.stdout.write("", error => error ? reject(error) : done()));
  process.exit(0);
}
if (process.argv.includes("--batch-02-terminology-fields")) {
  verifyBatch01NeutralTabSurfaces();
  verifyBatch02TabTerminology();
  verifyBatch02FieldAdoption();
  console.log(`Page Blocks Batch 02 passed (${passed} affected source checks; Browser and Owner review remain separate).`);
  process.exit(0);
}
if (process.argv.includes("--batch-03-fields")) {
  verifyBatch03FieldAdoption();
  verifyBatch01NeutralTabSurfaces();
  verifyHomeProjectsPresentationAdoption();
  console.log(`Page Blocks Batch 03 passed (${passed} affected source checks; Browser and Owner review remain separate).`);
  process.exit(0);
}

if (process.argv.includes("--home-projects-presentation")) {
  verifyHomeProjectsPresentationAdoption();
  console.log(`Home Projects presentation passed (${passed} affected source checks; Browser and Owner review remain separate).`);
  process.exit(0);
}
if (process.argv.includes("--featured-switch-composition")) {
  await verifyFeaturedSwitchComposition();
  console.log(`Featured Switch composition passed (${passed} affected source/SSR checks; computed geometry and Owner review remain separate).`);
  process.exit(0);
}
if (process.argv.includes("--featured-feed-adoption")) {
  verifyFeaturedAndFeedTabPresentation();
  console.log(`Featured and Feed adoption passed (${passed} affected source/SSR checks).`);
  process.exit(0);
}
}

{
  const { resolveModuleEditorTabId } = await jiti.import<typeof import("../src/lib/page-blocks/admin-utils.ts")>("../src/lib/page-blocks/admin-utils.ts");
  const { PAGE_MODULE_KINDS } = await jiti.import<typeof import("../src/lib/page-blocks/types.ts")>("../src/lib/page-blocks/types.ts");
  const cardsEditor = read("src/components/admin/page-blocks/CardsModuleEditClient.tsx");
  const cardsRepeater = read("src/components/admin/page-blocks/editors/AdminCardsItemsField.tsx");
  const cardsActions = read("src/app/admin/pages-blocks/blocks/cards/actions.ts");
  const blockManager = read("src/components/admin/page-blocks/BlockModuleManagerClient.tsx");
  const presentation = read("src/components/admin/page-blocks/ModuleEditorPresentation.tsx");
  const crossPageUsageBanner = read("src/components/admin/page-blocks/ModuleCrossPageUsageBanner.tsx");
  const modalSize = (source: string) => {
    const ast = pageCompositionAst(source), modal = ast.owned("VenesiaModal").find(node => ast.attr(node, "open") === "{showCreateModal}");
    assert.ok(modal && ast.canonical("VenesiaModal", "/ui") && read("src/components/admin/ui/index.ts").includes('export { default as VenesiaModal } from "../VenesiaModal";'), "Create retains the canonical modal through its existing UI barrel");
    const size = modal.attributes.properties.find((node): node is ts.JsxAttribute => ts.isJsxAttribute(node) && node.name.getText(ast.tree) === "size")?.initializer;
    assert.ok(size && ts.isJsxExpression(size) && size.expression);
    const evaluate = new Function("moduleKey", `return (${size.expression.getText(ast.tree)});`) as (kind: string) => unknown;
    for (const kind of PAGE_MODULE_KINDS) assert.equal(evaluate(kind), kind === "cards" ? "lg" : "md", "Only Cards selects the existing wider Create modal port; every other family retains md");
    const runtime = ast.owned("AdminFormRuntime").find(node => ast.inside(node, modal.parent));
    assert.ok(runtime && ast.attr(runtime, "entityKey") === "{`${moduleKey}-block-quick-create`}" && ast.attr(runtime, "action") === "{createAction}", "Modal geometry retains the original Create Runtime and action");
    const status = ast.owned("input").find(node => ast.attr(node, "name") === '"status"' && ast.inside(node, runtime.parent));
    assert.ok(status && ast.attr(status, "type") === '"hidden"' && ast.attr(status, "value") === '"unpublished"', "The wider modal cannot invent publication controls or change native Create defaults");
    return size.expression.getText(ast.tree);
  };
  const modalExpression = modalSize(blockManager);
  for (const replacement of ['"lg"', 'moduleKey === "cards" ? "md" : "lg"', '"md"']) {
    const mutant = blockManager.replace(modalExpression, replacement); assert.notEqual(mutant, blockManager); assert.throws(() => modalSize(mutant));
  }
  check("Cards alone selects the existing lg Create modal while all other families retain md, original Runtime/native defaults, and three wrong-scope regressions are rejected", true);
check(
  "Cards family consolidates columns into the Cards Panel across three flat tabs without losing native fields or link ownership",
  (() => {
    const cards = pageCompositionAst(cardsEditor);
    assert.ok(["ModuleEditorTabs", "ModuleEditorFieldGrid", "ModuleEditorVisibilityAlignRow"].every(name => cards.canonical(name, "/ModuleEditorPresentation")));
    assert.ok(cards.canonical("AdminCardsItemsField", "/AdminCardsItemsField") && cards.canonical("AdminFormListboxSelect", "/ui"));
    const tree = ts.createSourceFile("CardsModuleEditClient.tsx", cardsEditor, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const elements: (ts.JsxOpeningElement | ts.JsxSelfClosingElement)[] = [];
    const visit = (node: ts.Node) => {
      if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) elements.push(node);
      ts.forEachChild(node, visit);
    };
    visit(tree);
    const tagged = (tag: string) => elements.filter(node => node.tagName.getText(tree) === tag);
    const attr = (node: ts.JsxOpeningElement | ts.JsxSelfClosingElement, name: string) => node.attributes.properties.find((prop): prop is ts.JsxAttribute => ts.isJsxAttribute(prop) && prop.name.getText(tree) === name);
    const tabs = tagged("ModuleEditorTabs");
    assert.equal(tabs.length, 1);
    assert.ok(cardsEditor.includes('import { useSearchParams } from "next/navigation"') && cardsEditor.includes("const searchParams = useSearchParams();"));
    assert.equal(attr(tabs[0], "initialTabId")?.initializer?.getText(tree), '{searchParams.get("tab") === "presentation" ? "cards" : undefined}');
    const initializer = attr(tabs[0], "tabs")?.initializer;
    assert.ok(initializer && ts.isJsxExpression(initializer) && initializer.expression && ts.isArrayLiteralExpression(initializer.expression));
    const tabRows = initializer.expression.elements.map(node => {
      assert.ok(ts.isObjectLiteralExpression(node));
      const id = node.properties.find((prop): prop is ts.PropertyAssignment => ts.isPropertyAssignment(prop) && prop.name.getText(tree) === "id");
      assert.ok(id && ts.isStringLiteral(id.initializer));
      return { id: id.initializer.text, source: node.getText(tree) };
    });
    assert.deepEqual(tabRows.map(row => row.id), ["content", "cards", "pages"]);
    const panel = (id: string) => tabRows.find(row => row.id === id)!.source;
    assert.ok(panel("content").includes('<ModuleEditorFieldGrid presentation="plain">'));
    assert.ok(panel("cards").includes('contentSurface: "neutral"'));
    for (const field of ["eyebrow", "title", "description"]) {
      assert.ok(panel("content").includes('name="' + field + '"'));
      assert.ok(panel("content").includes('showName="show_' + field + '"'));
      assert.ok(panel("content").includes('boldName="' + field + '_bold"'));
      assert.ok(panel("content").includes('alignmentName="' + field + '_alignment"'));
    }
    const textRows = tagged("ModuleEditorVisibilityAlignRow");
    assert.equal(textRows.length, 3);
    for (const row of textRows) {
      assert.equal(attr(row, "presentation"), undefined);
      assert.equal(attr(row, "cardPresentation"), undefined);
    }
    assert.equal(tagged("ModuleEditorField").filter(node => attr(node, "nature")?.initializer?.getText(tree) === '"short-text"' && attr(node, "span")?.initializer?.getText(tree) === "{6}").length, 2);
    assert.equal(tagged("ModuleEditorField").filter(node => attr(node, "nature")?.initializer?.getText(tree) === '"long-content"' && attr(node, "span")?.initializer?.getText(tree) === "{12}").length, 1);
    assert.equal(tagged("textarea").length, 1);
    assert.equal(attr(tagged("textarea")[0], "name")?.initializer?.getText(tree), '"description"');
    const repeaters = tagged("AdminCardsItemsField");
    assert.equal(repeaters.length, 1);
    assert.equal(attr(repeaters[0], "presentation"), undefined);
    assert.equal(attr(repeaters[0], "items")?.initializer?.getText(tree), "{config.items ?? []}");
    assert.equal(attr(repeaters[0], "minItems")?.initializer?.getText(tree), "{1}");
    assert.ok(attr(repeaters[0], "showIcon"));
    assert.equal(attr(repeaters[0], "renderHref")?.initializer?.getText(tree), "{renderCardHref}");
    assert.ok(panel("cards").includes("<AdminCardsItemsField") && !panel("content").includes("<AdminCardsItemsField"));
    const links = tagged("AdminLinkField");
    assert.equal(links.length, 1);
    assert.equal(attr(links[0], "prefix")?.initializer?.getText(tree), "{`item_${index}`}" );
    assert.ok(attr(links[0], "showAnchor"));
    assert.equal(attr(links[0], "presentation")?.initializer?.getText(tree), '"inline"');
    assert.equal(attr(links[0], "actionPresentation")?.initializer?.getText(tree), '"bare"');
    assert.ok(attr(links[0], "defaultValue")?.initializer?.getText(tree).includes("linkDefaultFromContainer(item"));
    const [columns] = tagged("AdminFormListboxSelect");
    assert.equal(tagged("AdminFormListboxSelect").length, 1);
    assert.ok(attr(repeaters[0], "toolbarActions")?.initializer?.getText(tree).includes(columns.getText(tree)));
    for (const [name, value] of Object.entries({ name: '"columns"', label: '"عدد الأعمدة"', layout: '"inline"', controlSize: '"compact"', sizing: '"content"', defaultValue: "{String(config.columns ?? 3)}" })) {
      assert.equal(attr(columns, name)?.initializer?.getText(tree), value);
    }
    const options = attr(columns, "options")?.initializer;
    assert.ok(options && ts.isJsxExpression(options) && options.expression && ts.isArrayLiteralExpression(options.expression));
    assert.deepEqual(options.expression.elements.map(option => {
      assert.ok(ts.isObjectLiteralExpression(option));
      return option.properties.map(property => {
        assert.ok(ts.isPropertyAssignment(property) && ts.isStringLiteral(property.initializer));
        return [property.name.getText(tree), property.initializer.text];
      });
    }), ["2", "3", "4"].map(value => [["value", value], ["label", value]]));
    assert.ok(panel("pages").includes('sectionHeaderPresentation: "control"'));
    const pages = tagged("ModuleEditorPagesTab");
    assert.equal(pages.length, 1);
    assert.equal(attr(pages[0], "presentation"), undefined);
    // Preserve the original Cards warning and placement details, which the assignment rows do not replace.
    assert.equal(attr(pages[0], "showUsageBanner"), undefined, "Cards must retain the existing shared usage banner default");
    assert.ok(presentation.includes("showUsageBanner = true") && presentation.includes("{showUsageBanner ? ("));
    assert.ok(presentation.includes("<ModuleCrossPageUsageBanner") && presentation.includes("assignments={assignmentContext.assignments}"));
    assert.ok(crossPageUsageBanner.includes("if (assignments.length <= 1) return null;"));
    assert.ok(crossPageUsageBanner.includes("تنبيه: موديول مشترك بين عدة صفحات") && crossPageUsageBanner.includes("أي تعديل على المحتوى سيظهر في"));
    assert.ok(crossPageUsageBanner.includes("resolveLayoutRegionAdminLabel(row.slot, row.region_admin_label)") && crossPageUsageBanner.includes("row.page_path"));
    assert.equal(attr(pages[0], "assignmentContext")?.initializer?.getText(tree), "{assignmentContext}");
    for (const [name, value] of [["id", "{block.id}"], ["slug", "{block.slug}"], ["variant", '{block.variant ?? "glass"}'], ["style_preset", '{block.style_preset ?? "premium-dark"}']]) {
      const input = tagged("input").filter(node => attr(node, "name")?.initializer?.getText(tree) === '"' + name + '"');
      assert.equal(input.length, 1);
      assert.equal(attr(input[0], "type")?.initializer?.getText(tree), '"hidden"');
      assert.equal(attr(input[0], "value")?.initializer?.getText(tree), value);
    }
    for (const tag of ["AdminFormRuntime", "ModuleEditorIdentitySection", "ModuleEditorSaveArea"]) assert.equal(tagged(tag).length, 1);
    assert.equal(tagged("form").length, 0);
    assert.equal(attr(tagged("AdminFormRuntime")[0], "redirectAction")?.initializer?.getText(tree), "{updateAction}");
    assert.ok(!cardsEditor.includes("AdminRichTextEditor") && !cardsEditor.includes("AdminMediaImageField"));
    assert.ok(!/block\.(?:id|slug)\s*={2,3}|\.module\.css/.test(cardsEditor));
    const tabsOwner = read("src/components/admin/ui/AdminModuleTabs.tsx");
    assert.ok(tabsOwner.includes("hidden={tab.id !== activeId}") && tabsOwner.includes("{tab.content}"));
    return true;
  })(),
);

check(
  "Cards metadata owns functional tab names and singular headers while preserving saved entity names",
  (() => {
    const metadata = MODULE_KIND_METADATA.cards.editorSections!;
    const tabIds = ["content", "cards", "pages"];
    for (const [id, label] of [["content", MODULE_EDITOR_TAB_LABELS.text], ["cards", MODULE_EDITOR_TAB_LABELS.cards], ["pages", MODULE_EDITOR_TAB_LABELS.visibility]]) {
      assert.equal(metadata[id].navigationLabelAr, label);
      assert.equal(resolveModuleEditorTabId(id, tabIds), id);
    }
    assert.equal(resolveModuleEditorTabId("presentation", tabIds, "cards"), "cards");
    assert.equal(getModuleEditorSectionMetadata("cards", "presentation"), null);
    assert.equal(metadata.content.sectionHeadingAr, "نصوص قسم البطاقات");
    assert.equal(metadata.content.sectionDescriptionAr, null);
    assert.equal(metadata.cards.sectionChrome, "implicit");
    assert.equal(metadata.cards.sectionHeadingAr, null);
    assert.equal(metadata.cards.sectionDescriptionAr, null);
    const header = cardsEditor.slice(cardsEditor.indexOf("<ModuleEditorHeader"), cardsEditor.indexOf("<AdminFormRuntime"));
    assert.ok(header.includes("entityName={block.name}") && !header.includes("moduleSlug="));
    for (const name of ["بطاقات محفوظة", "اسم محدث"]) assert.equal(getModuleEditorHeaderMetadata("cards", undefined, name)?.titleAr, name);
    assert.ok(!/navigationLabelAr=|sectionHeadingAr=|sectionDescriptionAr=/.test(cardsEditor));
    return true;
  })(),
);

check(
  "Cards one canonical panel reaches Create and Edit with stable rows, limits and canonical save owners",
  (() => {
    assert.ok(!cardsRepeater.includes('presentation?:') && !cardsRepeater.includes('presentation ==='), "Cards has no parallel default/panel presentation branch");
    const repeater = pageCompositionAst(cardsRepeater), sections = repeater.owned("ModuleEditorSection");
    assert.ok(repeater.canonical("ModuleEditorSection", "/ModuleEditorPresentation"));
    assert.equal(sections.length, 1);
    assert.equal(repeater.attr(sections[0]!, "presentation"), '"panel"');
    assert.equal(repeater.attr(sections[0]!, "title"), "{label}");
    assert.equal(repeater.attr(sections[0]!, "actions"), "{<>{toolbarActions}{addButton}</>}");
    assert.ok(sections[0]!.parent.getText(repeater.tree).includes("{grid}"));
    assert.ok(cardsRepeater.includes("<ModuleEditorRepeaterGrid columns={3}>"));
    assert.ok(hasCardsScopedNaturalHeight(cardsRepeater));
    assert.ok(!cardsRepeater.includes("<AdminFormControlHeader") && cardsRepeater.includes("<AdminActionButton"));
    for (const token of ["minItems = 1", "maxItems = 12", "showIcon = true", "padItems(items, minItems).slice(0, maxItems)", "key={item.clientKey}", "function updateItem(", "function moveItem(", "function removeItem(", "function addItem(", "if (nextIndex < 0 || nextIndex >= rows.length) return;", "[next[index], next[nextIndex]] = [next[nextIndex], next[index]];", "if (rows.length <= minItems) return;", "if (rows.length >= maxItems) return;", "renderHref(item, index)"]) assert.ok(cardsRepeater.includes(token), token);
    for (const field of ["icon", "title", "body"]) assert.ok(cardsRepeater.includes("item_${index}_" + field));
    for (const condition of ["disabled={index === 0}", "disabled={index === rows.length - 1}", "disabled={rows.length <= minItems}"]) assert.equal(cardsRepeater.split(condition).length - 1, 1);
    assert.ok(hasCardsRepeaterHeading(cardsRepeater));
    for (const [original, replacement] of [
      ['title={label}', 'title={null}'], ['<ModuleEditorSection presentation="panel"', '<ModuleEditorSection presentation="default"'],
      ['from "../ModuleEditorPresentation"', 'from "../ForeignPresentation"'],
    ]) {
      const mutant = cardsRepeater.replace(original, replacement);
      assert.notEqual(mutant, cardsRepeater);
      assert.equal(ts.transpileModule(mutant, { reportDiagnostics: true, compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).diagnostics?.length ?? 0, 0);
      assert.ok(!hasCardsRepeaterHeading(mutant), "The canonical Cards repeater preserves its accessible original native label");
    }
    assert.ok(cardsRepeater.includes("<AdminActionButton") && cardsRepeater.includes("onClick={addItem}"));
    assert.ok(blockManager.includes("<AdminCardsItemsField items={[]} minItems={1} />"));
    assert.ok(!/AdminRichTextEditor|AdminMediaImageField|duplicateItem/.test(cardsRepeater));
    assert.ok(cardsActions.includes("index < 12") && cardsActions.includes('formData.get("items_json")') && cardsActions.includes("assertValidCardsItems"));
    assert.ok(cardsActions.includes("requireAdminSession()") && cardsActions.includes("coordinateMediaReferenceEntityMutation"));
    assert.match(cardsActions, /saveModuleTemplateWithPageAssignments\(\s*"cards",\s*id,\s*nextRow,\s*parsePageIdsFromForm\(formData\),\s*actor\s*,?\s*\)/);
    assert.ok(cardsActions.includes("withModuleEditorReturnContextFromForm"));
    const loader = read("src/lib/page-blocks/load-page-blocks.ts");
    assert.ok(loader.includes("resolveCardsBlockConfigLinks") && loader.includes("asCardsConfig(template.config)"));
    return true;
  })(),
);

}
await verifyCardsFamilyAdoption();
if (process.argv.includes("--cards-family-adoption")) {
  console.log(`Cards Family Adoption passed (${passed} affected actual-owner checks; isolated infrastructure, not Browser/SQL/RLS proof).`);
  process.exit(0);
}
await verifyCtaFamilyAdoption();
await verifyFeaturedFormattingProjection();
await verifyFeaturedFamilyAdoption();
await verifyFeedFamilyAdoption();
check("Premium acceptance fresh output retains default behavior and rejects malformed, linked or existing boundaries without historical writes", verifyPremiumAcceptanceOutputContract());
await verifyAdminModuleBatchControls();
await verifyHeroNavigationFeedback();
await verifyFeaturedSwitchComposition();
verifyFeaturedAndFeedTabPresentation();
await verifyBlockPanelComposition();
verifyHomeProjectsPresentationAdoption();
verifyBatch02TabTerminology();
verifyBatch02FieldAdoption();
verifyBatch03FieldAdoption();
const {
  HERO_BULK_ACTIONS,
  MODULE_EDITOR_RETURN_PAGE_FORM_FIELD,
  MODULE_EDITOR_RETURN_PAGE_QUERY_PARAM,
  MODULE_EDITOR_TAB_FORM_FIELD,
  PAGE_BLOCK_BULK_ACTIONS,
  PAGE_BLOCK_PUBLICATION_BULK_ACTIONS,
  isPageModulePubliclyVisible,
  moduleEditHref,
  moduleKindLabel,
  parsePageBlockBulkAction,
  parsePageBlockBulkIds,
  parseModuleEditorTabId,
  resolveModuleEditorReturnNavigation,
  resolveModuleEditorTabId,
  resolvePageModuleVisibilityFields,
  withModuleEditorReturnContextFromForm,
  withModuleEditorReturnPageId,
} = await jiti.import<typeof import("../src/lib/page-blocks/admin-utils.ts")>(
  "../src/lib/page-blocks/admin-utils.ts",
);
const { PAGE_MODULE_KINDS } = await jiti.import<
  typeof import("../src/lib/page-blocks/types.ts")
>("../src/lib/page-blocks/types.ts");
const { ADMIN_FORM_SYSTEM_ADOPTION_MANIFEST } = await jiti.import<
  typeof import("../src/lib/admin/form-system/adoption-manifest.ts")
>("../src/lib/admin/form-system/adoption-manifest.ts");
const { getContentModuleEditorKey, resolveContentModuleEditorConfig } = await jiti.import<
  typeof import("../src/lib/page-blocks/module-edit-registry.ts")
>("../src/lib/page-blocks/module-edit-registry.ts");
const { asContentConfig } = await jiti.import<
  typeof import("../src/lib/page-blocks/configs.ts")
>("../src/lib/page-blocks/configs.ts");
const { parseHeroContentControlsFormData } = await jiti.import<
  typeof import("../src/lib/hero/hero-content-controls.ts")
>("../src/lib/hero/hero-content-controls.ts");
const { orderPageCompositionRowsForDisplay } = await jiti.import<
  typeof import("../src/app/admin/pages-blocks/pages/[id]/page-blocks/page-blocks-utils.ts")
>(
  "../src/app/admin/pages-blocks/pages/[id]/page-blocks/page-blocks-utils.ts",
);

const registeredModuleEditorEntries = ADMIN_FORM_SYSTEM_ADOPTION_MANIFEST.filter(
  (
    entry,
  ): entry is (typeof ADMIN_FORM_SYSTEM_ADOPTION_MANIFEST)[number] & {
    registryModuleKind: (typeof PAGE_MODULE_KINDS)[number];
  } => "registryModuleKind" in entry && entry.registryModuleKind !== undefined,
);
const moduleEditorExecutableGraph = collectExecutableSourceGraph({
  root: ROOT,
  entrySourceFiles: registeredModuleEditorEntries.flatMap(
    (entry) => entry.sourceFiles,
  ),
  symbolAware: true,
});
const executableModuleEditorSources = [...moduleEditorExecutableGraph].map(
  ([path, file]) => ({ path, source: file.getFullText() }),
);
const moduleEditorRootSources = executableModuleEditorSources.filter(
  ({ source }) =>
    source.includes("<ModuleEditorHeader") &&
    source.includes("<ModuleEditorTabs"),
);

function pageCompositionAst(source: string) {
  const tree=ts.createSourceFile("page-composition.tsx",source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX),nodes:ts.JsxOpeningLikeElement[]=[];
  const visit=(node:ts.Node)=>{if(ts.isJsxOpeningElement(node)||ts.isJsxSelfClosingElement(node))nodes.push(node);ts.forEachChild(node,visit);};visit(tree);
  const attr=(node:ts.JsxOpeningLikeElement,name:string)=>node.attributes.properties.find((entry):entry is ts.JsxAttribute=>ts.isJsxAttribute(entry)&&entry.name.getText(tree)===name)?.initializer?.getText(tree);
  const owned=(name:string)=>nodes.filter(node=>node.tagName.getText(tree)===name);
  const children=(node:ts.JsxElement)=>node.children.filter((child):child is ts.JsxElement|ts.JsxSelfClosingElement=>ts.isJsxElement(child)||ts.isJsxSelfClosingElement(child));
  const canonical=(name:string,suffix:string)=>tree.statements.some(node=>ts.isImportDeclaration(node)&&ts.isStringLiteral(node.moduleSpecifier)&&node.moduleSpecifier.text.endsWith(suffix)&&(node.importClause?.name?.text===name||(node.importClause?.namedBindings&&ts.isNamedImports(node.importClause.namedBindings)&&node.importClause.namedBindings.elements.some(binding=>binding.name.text===name&&!binding.propertyName))));
  const inside=(node:ts.Node,parent:ts.Node)=>{for(let current:ts.Node|undefined=node;current;current=current.parent)if(current===parent)return true;return false;};
  const inset=(name:string)=>{const calls:ts.CallExpression[]=[];const collect=(node:ts.Node)=>{if(ts.isCallExpression(node)&&node.expression.getText(tree)===name)calls.push(node);ts.forEachChild(node,collect);};collect(tree);return calls.length>0&&calls.every(call=>call.arguments[0]?.getText(tree).replace(/\s+/gu,"")==="{textInset:true}");};
  const marked=(node:ts.JsxOpeningLikeElement)=>node.attributes.properties.some(entry=>ts.isJsxAttribute(entry)&&entry.name.getText(tree)==="data-admin-form-label-text");
  const nestedLabels=()=>{const labels=nodes.filter(node=>attr(node,"className")?.includes("adminFormLabelClassName("));return labels.length>0&&labels.every(node=>!marked(node)&&ts.isJsxElement(node.parent)&&children(node.parent).some(child=>marked(ts.isJsxElement(child)?child.openingElement:child)));};
  return{tree,nodes,attr,owned,children,canonical,inside,inset,nestedLabels,normal:source.replace(/\s+/gu,"")};
}

async function verifyHeroProductClassification() {
  const [registry, hero, kinds, utilities, blockRegistry, sidebarRegistry, hubRegistry] = await Promise.all([
    jiti.import<typeof import("../src/lib/page-blocks/module-edit-registry.ts")>("../src/lib/page-blocks/module-edit-registry.ts"),
    jiti.import<typeof import("../src/lib/hero/hero-content-controls.ts")>("../src/lib/hero/hero-content-controls.ts"),
    jiti.import<typeof import("../src/lib/page-blocks/types.ts")>("../src/lib/page-blocks/types.ts"),
    jiti.import<typeof import("../src/lib/page-blocks/admin-utils.ts")>("../src/lib/page-blocks/admin-utils.ts"),
    jiti.import<typeof import("../src/lib/page-blocks/block-module-registry.ts")>("../src/lib/page-blocks/block-module-registry.ts"),
    jiti.import<typeof import("../src/lib/media-sidebar-modules/registry.ts")>("../src/lib/media-sidebar-modules/registry.ts"),
    jiti.import<typeof import("../src/lib/media-hub-modules/registry.ts")>("../src/lib/media-hub-modules/registry.ts"),
  ]);
  const source = read("src/lib/page-blocks/module-edit-registry.ts");
  const load = (candidate: string) => {
    const tree = ts.createSourceFile("module-edit-registry.ts", candidate, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    const owner = tree.statements.find((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === "resolveModuleProductKind");
    assert.ok(owner);
    const exported: { resolveModuleProductKind?: typeof registry.resolveModuleProductKind } = {};
    new Function("getContentModuleEditorKey", "exports", ts.transpileModule(owner.getText(tree), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText)(registry.getContentModuleEditorKey, exported);
    assert.ok(exported.resolveModuleProductKind); return exported.resolveModuleProductKind;
  };
  const queryTree = ts.createSourceFile("admin-queries.ts", read("src/lib/page-blocks/admin-queries.ts"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const query = queryTree.statements.find((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === "getPageModuleTemplateOptionsForAdmin");
  assert.ok(query);
  const queryNodes: ts.Node[] = []; const visit = (node: ts.Node) => { queryNodes.push(node); ts.forEachChild(node, visit); }; visit(query);
  const from = queryNodes.find((node): node is ts.CallExpression => ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === "from");
  assert.ok(from && from.arguments.length === 1 && ts.isIdentifier(from.arguments[0]));
  const table = queryNodes.find((node): node is ts.VariableDeclaration => ts.isVariableDeclaration(node) && node.name.getText(queryTree) === from.arguments[0].getText(queryTree));
  assert.ok(table?.initializer);
  const templateTable = new Function("kind", "BLOCK_MODULE_REGISTRY", "MEDIA_SIDEBAR_TEMPLATE_TABLE", "MEDIA_HUB_TEMPLATE_TABLE", `return (${table.initializer.getText(queryTree)});`) as (kind: string, blocks: typeof blockRegistry.BLOCK_MODULE_REGISTRY, sidebar: string, hub: string) => string;
  const cases = [
    ...hero.HERO_TEMPLATE_VARIANTS.map(variant => ({ kind: "hero", slug: `stored-${variant}`, variant, expected: "hero" })),
    { kind: "content", slug: "projects-hub-hero", variant: "default", expected: "hero" },
    { kind: "content", slug: "stored-project-hub", variant: "projects-hub-hero", expected: "hero" },
    ...registry.STRUCTURAL_CONTENT_TEMPLATE_SLUGS.filter(slug => slug !== "projects-hub-hero").map(slug => ({ kind: "content", slug, variant: slug, expected: "content" })),
    { kind: "content", slug: "ordinary-content", variant: "default", expected: "content" },
    ...kinds.PAGE_MODULE_KINDS.filter(kind => kind !== "hero" && kind !== "content").map(kind => ({ kind, slug: "ordinary-module", variant: "default", expected: kind })),
  ];
  const verify = (resolveKind: typeof registry.resolveModuleProductKind) => {
    for (const item of cases) {
      assert.equal(resolveKind(item.kind, item.slug, item.variant), item.expected, `${item.kind}/${item.slug}/${item.variant} retains its canonical product classification`);
      assert.equal(utilities.moduleEditHref(item.kind, 107), `/admin/pages-blocks/blocks/${item.kind}/107`, "Editor routing stays based on physical kind rather than the product label");
      if (item.kind === "hero" || item.kind === "content") assert.equal(templateTable(item.kind, blockRegistry.BLOCK_MODULE_REGISTRY, sidebarRegistry.MEDIA_SIDEBAR_TEMPLATE_TABLE, hubRegistry.MEDIA_HUB_TEMPLATE_TABLE), item.kind === "hero" ? "hero_templates" : "content_block_templates", "The actual read owner retains the original physical template table without executing a query");
    }
  };
  verify(registry.resolveModuleProductKind); verify(load(source));
  const mutations = [
    ['return "hero";', 'return "content";'],
    ['getContentModuleEditorKey(slug ?? "", variant ?? "") === "projects-hub-hero"', 'getContentModuleEditorKey(slug ?? "", variant ?? "") !== "projects-hub-hero"'],
    ['return moduleKind;', 'return "hero";'],
  ];
  for (const [from, to] of mutations) {
    const mutant = source.replace(from, to); assert.notEqual(mutant, source);
    assert.throws(() => verify(load(mutant)), "Classification negatives reject a detached Hub or promotion of ordinary modules to Hero");
  }
  console.log(`EVIDENCE ${JSON.stringify({ scope: "actual-hero-product-classification", physicalHeroVariants: hero.HERO_TEMPLATE_VARIANTS, cases: cases.length, nonHeroContent: cases.filter(item => item.kind === "content" && item.expected === "content").length, ownerMutations: mutations.length, physicalRoutesAndTables: "unchanged", execution: "actual canonical resolver and read-owner table expression; no query or registry mock" })}`);
  return true;
}

function hasCanonicalIdentityDefault(source: string, inline: boolean | "classified" = false) {
  const ast=pageCompositionAst(source),identities=ast.owned("ModuleEditorIdentitySection");
  if(!ast.canonical("ModuleEditorIdentitySection","/ModuleEditorPresentation")||identities.length!==1)return false;
  const identity=identities[0],has=(name:string)=>identity.attributes.properties.some(property=>ts.isJsxAttribute(property)&&property.name.getText(ast.tree)===name);
  if (inline === "classified") {
    const declarations: ts.VariableDeclaration[] = []; const visit = (node: ts.Node) => { if (ts.isVariableDeclaration(node)) declarations.push(node); ts.forEachChild(node, visit); }; visit(ast.tree);
    const productKind = declarations.find(node => node.name.getText(ast.tree) === "moduleProductKind")?.initializer;
    if (!ast.canonical("resolveModuleProductKind", "/module-edit-registry") || !productKind || !ts.isCallExpression(productKind) || productKind.expression.getText(ast.tree) !== "resolveModuleProductKind" || productKind.arguments.map(node => node.getText(ast.tree)).join(",") !== '"content",block.slug,block.variant') return false;
    if (!ts.isJsxElement(identity.parent) || identity.parent.openingElement.tagName.getText(ast.tree) !== "div" || ast.attr(identity.parent.openingElement, "className") !== "{ADMIN_FORM_STACK_CLASS_NAME}") return false;
  }
  return (!has("fieldContainers")||ast.attr(identity,"fieldContainers")==="{false}")&&
    ["columnWidths","columnRatio","className","style"].every(name=>!has(name))&&
    (inline === "classified" ? ast.attr(identity,"fieldRows") === '{moduleProductKind === "hero" ? "inline" : undefined}' : inline ? ast.attr(identity,"fieldRows")==='"inline"':!has("fieldRows"))&&
    ["name","status","inputClassName"].every(name=>ast.attr(identity,name)!==undefined);
}

function assertCanonicalControlHeaderOwnership(tabs: string, form: string) {
  const ast = pageCompositionAst(tabs), publicAst = pageCompositionAst(form);
  const functions = (tree: ts.SourceFile, name: string) => tree.statements.filter((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === name);
  const owners = functions(ast.tree, "AdminFormControlHeader");
  assert.equal(owners.length, 1, "Tabs owns exactly one local ControlHeader implementation");
  const owner = owners[0]!;
  assert.ok(ts.getModifiers(owner)?.some(modifier => modifier.kind === ts.SyntaxKind.ExportKeyword), "The canonical local ControlHeader remains public");
  const reexports = publicAst.tree.statements.filter((node): node is ts.ExportDeclaration => ts.isExportDeclaration(node) && !!node.exportClause && ts.isNamedExports(node.exportClause) && node.exportClause.elements.some(element => element.name.text === "AdminFormControlHeader"));
  assert.equal(reexports.length, 1, "AdminForm preserves one public compatibility export");
  const reexport = reexports[0]!;
  assert.ok(!reexport.isTypeOnly && reexport.moduleSpecifier && ts.isStringLiteral(reexport.moduleSpecifier) && reexport.moduleSpecifier.text === "./AdminModuleTabs");
  assert.ok(reexport.exportClause && ts.isNamedExports(reexport.exportClause));
  const alias = reexport.exportClause.elements.find(element => element.name.text === "AdminFormControlHeader")!;
  assert.ok(!alias.isTypeOnly && (!alias.propertyName || alias.propertyName.text === "AdminFormControlHeader"), "The public name resolves to the same implementation");
  assert.equal(functions(publicAst.tree, "AdminFormControlHeader").length, 0, "AdminForm does not copy the canonical implementation");
  const isNamedBinding = (node: ts.Node) => (ts.isImportSpecifier(node) || ts.isVariableDeclaration(node) || ts.isParameter(node) || ts.isBindingElement(node) || ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node) || ts.isImportClause(node) || ts.isNamespaceImport(node)) && node.name?.getText() === "AdminFormControlHeader";
  for (const [tree, allowed] of [[ast.tree, owner], [publicAst.tree, undefined]] as const) {
    const visit = (node: ts.Node) => {
      if (isNamedBinding(node)) {
        const canonicalFormImport = tree === publicAst.tree && ts.isImportSpecifier(node) && !node.propertyName && ts.isImportDeclaration(node.parent.parent.parent) && ts.isStringLiteral(node.parent.parent.parent.moduleSpecifier) && node.parent.parent.parent.moduleSpecifier.text === "./AdminModuleTabs";
        assert.ok(node === allowed || canonicalFormImport, "Local/imported/destructured bindings cannot replace the canonical ControlHeader");
      }
      ts.forEachChild(node, visit);
    };
    visit(tree);
  }
  const sections = functions(ast.tree, "AdminModuleSectionHeader");
  assert.equal(sections.length, 1);
  const section = sections[0]!;
  const returns = section.body?.statements.filter(ts.isReturnStatement) ?? [];
  assert.equal(returns.length, 1);
  const unwrap = (node: ts.Expression): ts.Expression => ts.isParenthesizedExpression(node) ? unwrap(node.expression) : node;
  const returned = returns[0]!.expression && unwrap(returns[0]!.expression);
  assert.ok(returned && ts.isConditionalExpression(returned) && returned.condition.getText(ast.tree) === "tab.sectionHeading");
  const header = unwrap(returned.whenTrue);
  assert.ok(ts.isJsxElement(header) && header.openingElement.tagName.getText(ast.tree) === "header");
  const identities = ast.owned("AdminFormControlHeader").filter(node => ast.inside(node, section));
  assert.equal(identities.length, 1, "The returned Section mounts one shared identity");
  const identity = identities[0]!;
  for (let parent = identity.parent; parent !== header; parent = parent.parent) assert.ok(ts.isJsxElement(parent), "The canonical identity is mounted directly in the returned Header, never hidden in an inactive expression");
  assert.equal(ast.attr(identity, "presentation"), '"leading-icon"');
  assert.equal(ast.attr(identity, "title"), '{<span role="heading" aria-level={2}>{tab.sectionHeading}</span>}');
  assert.equal(ast.attr(identity, "description"), "{tab.sectionDescription}");
  assert.equal(ast.attr(identity, "icon"), '{<AdminModuleTabIcon name={tab.icon ?? "section"} />}');
  assert.ok(!identity.attributes.properties.some(ts.isJsxSpreadAttribute), "A spread cannot override canonical identity payloads");
  assert.equal(identity.attributes.properties.length, 4, "Identity attributes are unique and retain native title, description and icon bindings");
  return true;
}

function premiumAcceptanceOutput(args: readonly string[]) {
  const option = "--content-premium-output-dir", selected = args.filter(arg => arg.startsWith(option));
  if (selected.length === 0) return ".tmp-qa/page-block-editor-presentation/current";
  assert.equal(selected.length, 1, "The fresh acceptance output selector must be unambiguous");
  const rootState = lstatSync(ROOT);
  assert.ok(rootState.isDirectory() && !rootState.isSymbolicLink() && realpathSync(ROOT) === resolve(ROOT), "Fresh acceptance output requires a canonical repository root without linked ancestors");
  const requested = selected[0]!.slice(option.length + 1);
  assert.ok(selected[0]!.startsWith(`${option}=`) && /^\.tmp-qa\/[A-Za-z0-9._/-]+$/u.test(requested), "Fresh acceptance output is a literal repository .tmp-qa descendant");
  const parts = requested.split("/");
  assert.ok(parts.every(part => part && part !== "." && part !== ".."), "Fresh acceptance output cannot contain empty or traversal segments");
  let ancestor = ROOT;
  for (const part of parts.slice(0, -1)) {
    ancestor = join(ancestor, part);
    try {
      const state = lstatSync(ancestor);
      assert.ok(state.isDirectory() && !state.isSymbolicLink(), "Fresh acceptance output cannot traverse a symlink or junction");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
  const output = resolve(ROOT, requested);
  mkdirSync(dirname(output), { recursive: true });
  mkdirSync(output); // Exclusive creation preserves every earlier receipt and rejects a linked target.
  return requested;
}

function verifyPremiumAcceptanceOutputContract() {
  const tree = ts.createSourceFile("verify-page-block-editor-presentation.mts", read("scripts/verify-page-block-editor-presentation.mts"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const declarations = tree.statements.filter((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === "premiumAcceptanceOutput");
  assert.equal(declarations.length, 1);
  const source = declarations[0]!.getText(tree), canonicalRoot = realpathSync(ROOT), nativeRoot = lstatSync(canonicalRoot);
  assert.ok(nativeRoot.isDirectory() && !nativeRoot.isSymbolicLink(), "The positive uses an actual native canonical repository root");
  const selected = ".tmp-qa/page-block-output-contract/fresh", target = resolve(canonicalRoot, selected);
  type Entry = "directory" | "file" | "link";
  const verify = (candidate: string) => {
    const compiled = ts.transpileModule(candidate, { reportDiagnostics: true, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } });
    assert.equal(compiled.diagnostics?.length ?? 0, 0, "Output contract mutations remain syntax-valid");
    const harness = (root = canonicalRoot, rootKind: Entry = "directory", actualRoot = root) => {
      const entries = new Map<string, Entry>([[root, rootKind], [join(root, ".tmp-qa"), "directory"]]);
      const calls: { kind: string; path: string; recursive?: boolean }[] = [];
      const stat = (file: string) => {
        calls.push({ kind: "stat", path: file });
        if (file === canonicalRoot && rootKind === "directory") return nativeRoot;
        const entry = entries.get(file);
        if (!entry) throw Object.assign(new Error("Controlled path is absent"), { code: "ENOENT" });
        return { isDirectory: () => entry !== "file", isSymbolicLink: () => entry === "link" };
      };
      const mkdir = (file: string, options?: { recursive?: boolean }) => {
        calls.push({ kind: "mkdir", path: file, recursive: options?.recursive ?? false });
        if (!options?.recursive && entries.has(file)) throw Object.assign(new Error("Controlled target already exists"), { code: "EEXIST" });
        entries.set(file, "directory");
      };
      const realpath = (file: string) => { calls.push({ kind: "realpath", path: file }); assert.equal(file, root); return actualRoot; };
      const output = new Function("assert", "ROOT", "lstatSync", "mkdirSync", "join", "resolve", "dirname", "realpathSync", `${compiled.outputText};return premiumAcceptanceOutput;`)(assert, root, stat, mkdir, join, resolve, dirname, realpath) as typeof premiumAcceptanceOutput;
      return { output, entries, calls };
    };
    const plain = harness();
    assert.equal(plain.output([]), ".tmp-qa/page-block-editor-presentation/current");
    assert.equal(plain.output(["--section-header-defaults"]), ".tmp-qa/page-block-editor-presentation/current");
    assert.equal(plain.calls.length, 0, "No-argument and unrelated selectors retain the default without filesystem work");
    const positive = harness();
    assert.equal(positive.output([`--content-premium-output-dir=${selected}`]), selected);
    assert.equal(positive.entries.get(target), "directory");
    assert.deepEqual(positive.calls.filter(call => call.kind === "mkdir"), [
      { kind: "mkdir", path: dirname(target), recursive: true },
      { kind: "mkdir", path: target, recursive: false },
    ], "Only the explicit fresh parent is recursive; the final allocation is exclusive");
    let rejected = 0;
    for (const args of [
      ["--content-premium-output-dir"], ["--content-premium-output-dir="],
      ["--content-premium-output-dir:wrong"], ["--content-premium-output-dir/wrong"], ["--content-premium-output-dirX"],
      ["--content-premium-output-dir=.tmp-qa"], ["--content-premium-output-dir=../outside"],
      ["--content-premium-output-dir=.tmp-qa/../outside"], ["--content-premium-output-dir=.tmp-qa/./ambiguous"],
      ["--content-premium-output-dir=.tmp-qa//ambiguous"], ["--content-premium-output-dir=.tmp-qa\\ambiguous"],
      ["--content-premium-output-dir=.tmp-qa/trailing/"], ["--content-premium-output-dir=C:/outside"],
      [`--content-premium-output-dir=${selected}`],
      [`--content-premium-output-dir=${selected}2`, `--content-premium-output-dir=${selected}3`],
    ]) { assert.throws(() => positive.output(args)); rejected++; }
    for (const [entry, path] of [["file", dirname(target)], ["link", dirname(target)], ["link", target]] as const) {
      const boundary = harness(); boundary.entries.set(path, entry);
      assert.throws(() => boundary.output([`--content-premium-output-dir=${selected}`])); rejected++;
    }
    const linkedRoot = harness(canonicalRoot, "link"), alias = `${canonicalRoot}-linked-ancestor`, linkedAncestor = harness(alias, "directory", canonicalRoot);
    for (const boundary of [linkedRoot, linkedAncestor]) {
      assert.equal(boundary.output([]), ".tmp-qa/page-block-editor-presentation/current", "Linked-root default behavior remains unchanged before the opt-in boundary");
      assert.equal(boundary.calls.length, 0);
      assert.throws(() => boundary.output([`--content-premium-output-dir=${selected}`])); rejected++;
    }
    assert.equal(rejected, 20, "All previously demonstrated boundary rejection controls are persisted in this guard");
    return rejected;
  };
  const rejected = verify(source);
  for (const [original, replacement] of [
    ['arg.startsWith(option)', 'arg === option || arg.startsWith(`${option}=`)'],
    ['realpathSync(ROOT) === resolve(ROOT)', 'true'],
    ['!rootState.isSymbolicLink()', 'true'],
    ['!state.isSymbolicLink()', 'true'],
    ['part && part !== "." && part !== ".."', 'Boolean(part)'],
    ['mkdirSync(output);', 'mkdirSync(output, { recursive: true });'],
  ]) {
    const mutant = source.replace(original, replacement);
    assert.notEqual(mutant, source);
    assert.equal(ts.transpileModule(mutant, { reportDiagnostics: true, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).diagnostics?.length ?? 0, 0, "Each rejection probe is independently syntax-valid before testing its contract failure");
    assert.throws(() => verify(mutant), "Persisted controls reject malformed-option fallback, noncanonical roots/ancestors, traversal and nonexclusive allocation");
  }
  console.log(`Premium fresh output: native canonical root, default and unrelated-option preservation, exclusive controlled allocation, ${rejected} boundary rejections and 6 effective source mutations; no output files allocated.`);
  return true;
}

function hasHeroCtaDescendants(source: string) {
  const ast = pageCompositionAst(source);
  return ast.canonical("ModuleEditorSection", "/ModuleEditorPresentation") && ["primary_cta", "secondary_cta"].every(prefix => ast.owned("ModuleEditorSection").some(section =>
    Boolean(ast.attr(section, "title")) && ast.owned("AdminLinkField").some(link => ast.attr(link, "prefix") === `"${prefix}"` && ast.inside(link, section.parent)) &&
    ast.owned("AdminFormField").some(field => Boolean(ast.attr(field, "label")) && ast.inside(field, section.parent) &&
      ast.owned("input").some(input => ast.attr(input, "name") === `"${prefix}_label"` && ast.inside(input, field.parent)))));
}

function assertHeroCtaSectionComposition(source: string) {
  assert.ok(hasHeroCtaDescendants(source), "Both real Hero CTA groups retain canonical Sections, visible Fields and contained native link/input owners");
  const ast = pageCompositionAst(source), sections = ast.owned("ModuleEditorSection");
  assert.ok(ast.canonical("MODULE_EDITOR_TERMINOLOGY", "/module-editor-presentation-contract"), "Hero primary caption delegates its existing shared terminology owner");
  assert.equal(sections.length, 2);
  assert.deepEqual(sections.map(section => ast.attr(section, "title")), ['"الزر الأساسي"', '"الزر الثانوي"']);
  for (const [index, prefix] of ["primary", "secondary"].entries()) {
    const section = sections[index]!, fields = ast.owned("AdminFormField").filter(field => ast.inside(field, section.parent));
    assert.equal(ast.attr(section, "className"), '"h-full"');
    assert.equal(fields.length, 1);
    assert.equal(ast.attr(fields[0]!, "label"), "{null}");
    assert.equal(ast.attr(fields[0]!, "layout"), '"inline"');
    assert.equal(ast.attr(fields[0]!, "inlineControlWidth"), '"fill"');
    const input = ast.owned("input").find(input => ast.attr(input, "name") === `"${prefix}_cta_label"` && ast.inside(input, fields[0]!.parent));
    assert.ok(input);
    const textTerm = index === 0 ? "primaryButtonText" : "secondaryButtonText";
    for (const attribute of ["aria-label", "placeholder"]) assert.equal(ast.attr(input, attribute), `{MODULE_EDITOR_TERMINOLOGY.${textTerm}.labelAr}`);
    const link = ast.owned("AdminLinkField").find(node => ast.attr(node, "prefix") === `"${prefix}_cta"` && ast.inside(node, section.parent));
    assert.ok(link);
    assert.equal(ast.attr(link, "label"), `{MODULE_EDITOR_TERMINOLOGY.${index === 0 ? "primaryButtonLink" : "secondaryButtonLink"}.labelAr}`);
    assert.equal(ast.attr(link, "controlSize"), '"compact"'); assert.equal(ast.attr(link, "anchorLayout"), '"inline"');
    assert.ok(ts.isJsxElement(section.parent.parent));
    assert.equal(ast.attr(section.parent.parent.openingElement, "data-hero-cta-row"), JSON.stringify(prefix));
  }
  return true;
}

function assertDefaultHeroElementOrder(source: string) {
  const ast = pageCompositionAst(source);
  for (const name of ["AdminCard", "AdminFormControlHeader", "AdminActionButton"]) assert.ok(ast.canonical(name, "/ui"));
  const owner = ast.tree.statements.find((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === "HeroElementOrderEditor");
  assert.ok(owner?.body);
  assert.ok(owner.getText(ast.tree).includes("normalizeHeroElementOrder"));
  const returned = owner.body.statements.filter(ts.isReturnStatement);
  assert.equal(returned.length, 1);
  const root = returned[0]!.expression;
  assert.ok(root && ts.isParenthesizedExpression(root) && ts.isJsxElement(root.expression));
  const cards = ast.owned("AdminCard").filter(node => ast.inside(node, root));
  assert.equal(cards.length, 1);
  const card = cards[0]!;
  assert.equal(ast.attr(card, "presentation"), '"field"');
  assert.equal(ast.attr(card, "className"), '"self-start"');
  assert.equal(ast.owned("ModuleEditorRepeaterCard").filter(node => ast.inside(node, root)).length, 0);
  const headers = ast.owned("header").filter(node => ast.inside(node, card.parent));
  assert.equal(headers.length, 1);
  const header = headers[0]!;
  assert.equal(ast.attr(header, "className"), '"flex min-w-0 flex-wrap items-center justify-between gap-2"');
  const captions = ast.owned("AdminFormControlHeader").filter(node => ast.inside(node, header.parent));
  assert.equal(captions.length, 1);
  assert.equal(ast.attr(captions[0]!, "presentation"), '"compact-inline"');
  assert.equal(ast.attr(captions[0]!, "title"), '{<span role="heading" aria-level={3}>{HERO_ELEMENT_LABELS_AR[key]}</span>}');
  const list = ast.owned("ul").filter(node => ast.inside(node, root));
  assert.equal(list.length, 1); assert.equal(ast.attr(list[0]!, "className"), '"space-y-3"');
  assert.ok(ast.inside(cards[0]!, list[0]!.parent));
  assert.equal(ast.owned("ModuleEditorRepeaterGrid").filter(node => ast.inside(node, root)).length, 0, "The ordinary Hero element list retains its current one-column native order; Project actions own the repeater Grid");
  const maps: ts.CallExpression[] = [];
  const visit = (node: ts.Node) => { if (ts.isCallExpression(node) && node.expression.getText(ast.tree) === "order.map") maps.push(node); ts.forEachChild(node, visit); };
  visit(root); assert.equal(maps.length, 1); assert.ok(ast.inside(cards[0]!, maps[0]!));
  const inputs = ast.owned("input").filter(node => ast.inside(node, root));
  assert.equal(inputs.length, 1); assert.equal(ast.attr(inputs[0]!, "type"), '"hidden"'); assert.equal(ast.attr(inputs[0]!, "name"), '"hero_element_order"'); assert.equal(ast.attr(inputs[0]!, "value"), "{JSON.stringify(order)}");
  const buttons = ast.owned("AdminActionButton").filter(node => ast.inside(node, cards[0]!.parent));
  assert.equal(buttons.length, 2);
  assert.equal(ast.owned("AdminFormSwitch").filter(node => ast.inside(node, root)).length, 0);
  assert.ok(ast.owned("div").some(node => ast.inside(node, header.parent) && ast.attr(node, "role") === '"group"' && ast.attr(node, "aria-label") === "{`ترتيب ${HERO_ELEMENT_LABELS_AR[key]}`}" && buttons.every(button => ast.inside(button, node.parent))));
  for (const [index, button] of buttons.entries()) {
    assert.ok(ast.inside(button, header.parent), "Ordinary Hero arrows remain in the actual card header");
    assert.equal(ast.attr(button, "size"), '"icon"');
    assert.equal(ast.attr(button, "type"), undefined);
    assert.equal(ast.attr(button, "href"), undefined);
    assert.ok(ast.attr(button, "aria-label")?.includes("HERO_ELEMENT_LABELS_AR[key]"));
    assert.ok(ast.attr(button, "title"));
    assert.equal(ast.attr(button, "onClick"), index === 0 ? "{() => move(index, -1)}" : "{() => move(index, 1)}");
    assert.equal(ast.attr(button, "disabled"), index === 0 ? "{index === 0}" : "{index === order.length - 1}");
  }
  return true;
}

function alignedBreadcrumb(source: string) {
  const ast = pageCompositionAst(source), grid = ast.owned("AdminFormGrid").find(node => ast.attr(node, "columns") === "{3}" && ast.attr(node, "presentation") === '"aligned-fields"');
  if (!grid || !grid.attributes.properties.some(property => ts.isJsxAttribute(property) && property.name.getText(ast.tree) === "fieldContainers" && (!property.initializer || property.initializer.getText(ast.tree) === "{true}"))) return false;
  const sourceField = ast.owned("AdminFormListboxSelect").find(node => ast.attr(node, "name") === '"source"' && ast.inside(node, grid.parent));
  if (!sourceField || !ast.canonical("AdminFormListboxSelect", "/ui") ||
    ast.attr(sourceField, "layout") !== '"inline"' || ast.attr(sourceField, "sizing") !== '"content"' ||
    ast.attr(sourceField, "inlineControlWidth") !== '"intrinsic"' || ast.attr(sourceField, "controlSize") !== '"compact"' ||
    ast.attr(sourceField, "labelClassName") !== "{adminFormLabelClassName()}" || !ast.canonical("adminFormLabelClassName", "/admin-ui-styles") ||
    ast.attr(sourceField, "defaultValue") !== '{config.source ?? "navigation"}') return false;
  const children = ast.children(grid.parent as ts.JsxElement);
  return children.map(node => (ts.isJsxElement(node) ? node.openingElement : node).tagName.getText(ast.tree)).join(",") === "AdminFormListboxSelect,AdminFormField,AdminFormSwitch" &&
    ast.owned("AdminFormSwitch").some(node => ast.attr(node, "name") === '"show_home"' && ast.inside(node, grid.parent) && !ast.attr(node, "label")?.includes("AdminFormControlHeader"));
}

function hasProjectsHeroSourceTab(source: string) {
  const ast = pageCompositionAst(source);
  const client = ast.tree.statements.find((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === "ContentModuleEditClient");
  const initializer = client?.body?.statements.flatMap(node => ts.isVariableStatement(node) ? [...node.declarationList.declarations] : [])
    .find(node => node.name.getText(ast.tree) === "heroPlatformTabs")?.initializer;
  if (!initializer || !ts.isConditionalExpression(initializer) || initializer.condition.getText(ast.tree) !== "isProjectsHubHero" || !ts.isArrayLiteralExpression(initializer.whenTrue)) return false;
  const prop = (node: ts.ObjectLiteralExpression, name: string) => node.properties.find((item): item is ts.PropertyAssignment => ts.isPropertyAssignment(item) && item.name.getText(ast.tree) === name)?.initializer;
  const tabs = initializer.whenTrue.elements.filter(ts.isObjectLiteralExpression);
  const sourceTab = tabs[0];
  const editor = sourceTab && prop(sourceTab, "content");
  return !!sourceTab && !!editor && ts.isJsxSelfClosingElement(editor) && editor.tagName.getText(ast.tree) === "ProjectsHubHeroModuleEditor" &&
    ast.canonical("ProjectsHubHeroModuleEditor", "/editors/ProjectsHubHeroModuleEditor") && ast.canonical("ModuleEditorTabs", "/ModuleEditorPresentation") &&
    ast.owned("ModuleEditorTabs").filter(node => ast.attr(node, "tabs") === "{heroPlatformTabs}").length === 1 &&
    tabs.map(node => prop(node, "id")?.getText(ast.tree)).join(",") === '"content","buttons","order","details","display"' &&
    tabs.every(node => !prop(node, "contentSurface"));
}

function hasProjectHeroFields(source: string) {
  const ast = pageCompositionAst(source), fields = ast.owned("ModuleEditorField");
  const group = ast.owned("ModuleEditorFieldGrid")[0];
  const widths = group?.attributes.properties.find((property): property is ts.JsxAttribute => ts.isJsxAttribute(property) && property.name.getText(ast.tree) === "columnWidths")?.initializer;
  const widthArray = widths && ts.isJsxExpression(widths) ? widths.expression : undefined;
  if (!group || !ast.canonical("ModuleEditorFieldGrid", "/ModuleEditorPresentation") || ast.attr(group, "presentation") !== '"plain"' ||
    !widthArray || !ts.isArrayLiteralExpression(widthArray) || widthArray.elements.length !== 3 || !widthArray.elements.every(value => ts.isStringLiteral(value) && value.text === "content") ||
    ["className", "style"].some(name => ast.attr(group, name) !== undefined)) return false;
  const outer = ast.owned("AdminFormGrid").find(node => ast.attr(node, "columns") === "{1}" && ast.inside(group, node.parent));
  if (!outer || !ast.canonical("AdminFormGrid", "/ui") || !ts.isJsxElement(outer.parent) || ["className", "style", "columnWidths", "columnRatio", "density", "presentation", "fieldContainers", "fieldRows"].some(name => ast.attr(outer, name) !== undefined)) return false;
  const outerChildren = ast.children(outer.parent);
  const emptyChild = outerChildren[1];
  if (outerChildren.length !== 2 || outerChildren[0] !== group.parent || !emptyChild || (ts.isJsxElement(emptyChild) ? emptyChild.openingElement : emptyChild).tagName.getText(ast.tree) !== "AdminCard") return false;
  const groupFields = fields.filter(node => ast.inside(node, group.parent));
  const sourceCards = ast.owned("AdminCard").filter(node => ast.inside(node, outer.parent));
  if (!ast.canonical("AdminCard", "/ui") || groupFields.map(node => ast.attr(node, "span")).join(",") !== "{4},{4},{4}" || sourceCards.length !== 4 ||
    sourceCards.some((node, index) => ast.attr(node, "presentation") !== '"field"' || ast.attr(node, "className") !== '"self-start"' || ast.attr(node, "sizing") !== (index < 3 ? '"content"' : undefined) || ast.inside(node, group.parent) !== (index < 3))) return false;
  const listbox = ast.owned("AdminFormListboxSelect").find(node => ast.attr(node, "name") === '"project_type"');
  const visibility = ast.owned("HeroVisibilityAlignRow");
  const empty = ast.owned("textarea").find(node => ast.attr(node, "name") === '"empty_state"');
  return !!listbox && ast.canonical("AdminFormListboxSelect", "/ui") && ast.inside(listbox, groupFields[0]!.parent) && ast.inside(listbox, sourceCards[0]!.parent) && sourceCards.filter(card => ast.inside(listbox, card.parent)).length === 1 && ast.attr(listbox, "layout") === '"inline"' &&
    ast.attr(listbox, "className") === undefined && ast.attr(listbox, "inlineControlWidth") === '"intrinsic"' && ast.attr(listbox, "fieldSizing") === '"content"' &&
    ast.attr(listbox, "sizing") === '"content"' && ast.attr(listbox, "controlSize") === '"compact"' && ast.attr(listbox, "defaultValue") === "{config.projectType}" &&
    [["limit", "{1}", "{12}", undefined, "{config.limit}"], ["autoplay_ms", "{1000}", "{60000}", "{500}", "{config.autoplayMs}"]].every(([name, min, max, step, value], index) => {
      const input = ast.owned("input").find(node => ast.attr(node, "name") === `"${name}"`);
      return Boolean(input && ast.inside(input, sourceCards[index + 1]!.parent) && ast.attr(input, "type") === '"number"' && ast.attr(input, "dir") === '"ltr"' &&
        ast.attr(input, "min") === min && ast.attr(input, "max") === max && ast.attr(input, "step") === step && ast.attr(input, "defaultValue") === value &&
        ast.attr(input, "className") === '{adminFormFieldClassName(ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME, "compact")}' &&
        ast.owned("AdminFormField").some(node => ast.inside(input, node.parent) && ast.attr(node, "layout") === '"inline-compact-control"' && ast.attr(node, "labelClassName") === "{adminFormLabelClassName()}"));
    }) && !!empty && ast.inside(empty, sourceCards[3]!.parent) && !ast.inside(empty, group.parent) && ast.attr(empty, "rows") === "{3}" && ast.attr(empty, "defaultValue") === '{config.emptyState ?? ""}' &&
    visibility.map(node => ast.attr(node, "showName")).join(",") === '"show_eyebrow","show_title","show_subtitle","show_description"' &&
    visibility.every(node => ast.attr(node, "cardPresentation") === undefined && ast.attr(node, "icon")) && !source.includes("col-span-2!");
}

function hasCardsRepeaterHeading(source: string) {
  const ast = pageCompositionAst(source), headers = ast.owned("ModuleEditorSection");
  return ast.canonical("ModuleEditorSection", "/ModuleEditorPresentation") && headers.length === 1 &&
    ast.attr(headers[0]!, "title") === "{label}" &&
    ast.attr(headers[0]!, "presentation") === '"panel"' &&
    ast.attr(headers[0]!, "actions") === "{<>{toolbarActions}{addButton}</>}";
}

function hasCardsScopedNaturalHeight(source: string) {
  const ast = pageCompositionAst(source), cards = ast.owned("ModuleEditorRepeaterCard");
  return ast.canonical("ModuleEditorRepeaterCard", "/ModuleEditorPresentation") && cards.length === 1 &&
    ast.attr(cards[0]!, "stretch") === "{false}";
}

function hasControlHeaderTitleScale(source: string) {
  const ast = pageCompositionAst(source), owner = ast.tree.statements.find((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === "AdminFormControlHeader");
  return !!owner && ast.owned("span").some(node => ast.inside(node, owner) && ts.isJsxElement(node.parent) && node.parent.children.some(child => ts.isJsxExpression(child) && child.expression?.getText(ast.tree) === "title") &&
    ast.attr(node, "className") === '{`${compact ? "break-words " : ""}text-sm font-semibold text-white`}');
}

function hasMediaPreviewEligibility(source: string) {
  const ast = pageCompositionAst(source), modals = ast.owned("VenesiaModal");
  return modals.length === 1 && ast.attr(modals[0]!, "open") === '{previewOpen && presentation === "active" && canPreviewValue}' &&
    ast.attr(modals[0]!, "onClose") === "{() => setPreviewOpen(false)}";
}

function hasPrinciplesRepeaterDefault(source: string, ownerSource: string) {
  const ast = pageCompositionAst(source), cards = ast.owned("ModuleEditorRepeaterCard");
  if (!ast.canonical("ModuleEditorRepeaterCard", "/ModuleEditorPresentation") || cards.length !== 1 || ast.attr(cards[0]!, "presentation") !== undefined || ast.attr(cards[0]!, "icon") !== '{isHomeTrust ? <AdminModuleTabIcon name="section" /> : undefined}') return false;
  const owner = pageCompositionAst(ownerSource), declaration = owner.tree.statements.find((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === "ModuleEditorRepeaterCard");
  if (!declaration?.body || !owner.canonical("AdminCard", "/ui") || !owner.canonical("AdminFormControlHeader", "/ui")) return false;
  const returned = declaration.body.statements.filter(ts.isReturnStatement);
  const expression = returned.length === 1 ? returned[0]!.expression : undefined;
  if (!expression || !ts.isParenthesizedExpression(expression) || !ts.isJsxElement(expression.expression)) return false;
  const root = expression.expression;
  if (root.openingElement.tagName.getText(owner.tree) !== "AdminCard" || owner.attr(root.openingElement, "presentation") !== '"premium"') return false;
  const identities = owner.owned("AdminFormControlHeader").filter(node => owner.inside(node, root));
  if (identities.length !== 1 || owner.attr(identities[0]!, "title") !== '{<span role="heading" aria-level={3}>{title}</span>}' || owner.attr(identities[0]!, "description") !== "{description}" || owner.attr(identities[0]!, "icon") !== "{icon}") return false;
  return owner.owned("div").some(node => owner.inside(node, root) && ts.isJsxElement(node.parent) && node.parent.children.some(child => ts.isJsxExpression(child) && child.expression?.getText(owner.tree) === "children"));
}

function hasAlignedFieldAndSwitchSlots(source: string) {
  return source.includes("[data-admin-form-grid-item]_[data-admin-form-field]") &&
    source.includes("[data-admin-form-grid-item]_[data-admin-form-switch-surface=embedded]:not([data-admin-form-switch-layout=inline])]:contents") &&
    source.includes("[data-admin-form-grid-item]_[data-admin-form-switch-surface]]:row-start-2");
}

function hasSelectedStyleComposition(source: string) {
  const ast = pageCompositionAst(source);
  const section = ast.owned("ModuleEditorSection").find(node => ast.attr(node, "id") === '"featured-variant-settings-panel"');
  const grid = ast.owned("AdminFormGrid").find(node => section && ast.inside(node, section.parent));
  const header = ast.owned("AdminModuleSectionHeader").find(node => ast.attr(node, "id") === '"featured-variant-settings"');
  let controls: ts.VariableDeclaration | undefined;
  const visit = (node: ts.Node) => { if (ts.isVariableDeclaration(node) && node.name.getText(ast.tree) === "variantControls") controls = node; ts.forEachChild(node, visit); };
  visit(ast.tree);
  if (!section || !grid || !header || !ast.inside(header, section.parent) || ast.attr(header, "standalone") !== "{false}" || !controls?.initializer ||
    ast.attr(grid, "columns") !== "{4}" || ast.attr(grid, "presentation") !== '"aligned-fields"' || ast.attr(grid, "density") !== '"sections"' ||
    !grid.attributes.properties.some(property => ts.isJsxAttribute(property) && property.name.getText(ast.tree) === "fieldContainers" && (!property.initializer || ast.attr(grid, "fieldContainers") === "{true}")) ||
    !ts.isJsxElement(grid.parent) || !grid.parent.children.some(child => ts.isJsxExpression(child) && child.expression?.getText(ast.tree) === "variantControls") ||
    ast.owned("p").some(node => ast.inside(node, section.parent))) return false;
  const inner = pageCompositionAst(`const controls = ${controls.initializer.getText(ast.tree)};`);
  const switches = inner.owned("AdminFormSwitch");
  const count = ast.owned("input").find(node => ast.attr(node, "name") === '"items_per_view"' && ast.attr(node, "type") === '"number"');
  const sourceChoices = ast.owned("AdminFormListboxSelect").filter(node => ["source_kind", "category_slug", "content_type", "selection_mode"].some(name => ast.attr(node, "name") === JSON.stringify(name)));
  if (sourceChoices.length !== 4 || !ast.canonical("adminFormLabelClassName", "/admin-ui-styles") || sourceChoices.some(node => ast.attr(node, "labelClassName") !== "{adminFormLabelClassName()}")) return false;
  const usesCanonicalSwitchCaption = (node: ts.JsxOpeningLikeElement) => ["embedded", "labelTextInset"].every(name =>
    node.attributes.properties.some(property => ts.isJsxAttribute(property) && property.name.getText(inner.tree) === name &&
      (!property.initializer || inner.attr(node, name) === "{true}")));
  return switches.length === 3 && switches.every(node => usesCanonicalSwitchCaption(node) && inner.attr(node, "embeddedLayout") === '"inline"' && inner.attr(node, "uncheckedValue") === '"false"') &&
    !inner.owned("span").length && !inner.owned("AdminCard").length && Boolean(count && ast.attr(count, "className") === '{adminFormFieldClassName(ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME, "compact")}' && ast.owned("AdminFormField").some(node => ast.inside(count, node.parent) && ast.attr(node, "layout") === '"inline-compact-control"' && ast.attr(node, "labelClassName") === "{adminFormLabelClassName()}")) &&
    ast.owned("output").some(node => ast.attr(node, "className") === '{adminFormFieldClassName("block", "compact")}') &&
    ast.owned("input").some(node => ast.attr(node, "name") === '"items_per_view"' && ast.attr(node, "type") === '"hidden"') && !source.includes("h-9") && !source.includes("w-14");
}

async function verifyFeaturedSwitchComposition() {
  const [contract, form, headers, styles, switches, card] = await Promise.all([
    jiti.import<typeof import("../src/lib/featured-modules/contract.ts")>("../src/lib/featured-modules/contract.ts"),
    jiti.import<typeof import("../src/components/admin/ui/AdminForm.tsx")>("../src/components/admin/ui/AdminForm.tsx"),
    jiti.import<typeof import("../src/components/admin/ui/AdminModuleTabs.tsx")>("../src/components/admin/ui/AdminModuleTabs.tsx"),
    jiti.import<typeof import("../src/lib/admin/admin-ui-styles.ts")>("../src/lib/admin/admin-ui-styles.ts"),
    jiti.import<typeof import("../src/components/admin/ui/AdminFormSwitch.tsx")>("../src/components/admin/ui/AdminFormSwitch.tsx"),
    jiti.import<typeof import("../src/components/admin/ui/AdminCard.tsx")>("../src/components/admin/ui/AdminCard.tsx"),
  ]);
  const compile = (source: string, dependencies: Record<string, unknown>) => {
    const result: Record<string, unknown> = {};
    new Function("exports", ...Object.keys(dependencies), ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText)(result, ...Object.values(dependencies));
    return result;
  };
  const declarations = (source: string, name: string) => {
    const ast = pageCompositionAst(source), node = ast.tree.statements.find((entry): entry is ts.FunctionDeclaration => ts.isFunctionDeclaration(entry) && entry.name?.text === name);
    assert.ok(node, `${name} remains the actual existing owner`); return node.getText(ast.tree);
  };
  const rejects = (probe: () => void) => { try { probe(); return false; } catch { return true; } };
  const runtimeSource = read("src/components/admin/ui/AdminFormRuntime.tsx");
  const track = "[&>[data-admin-form-switch-surface=embedded]:not([data-admin-form-switch-layout=inline])]:grid-cols-1";
  const verifyTrack = (source: string) => {
    const Grid = compile(declarations(source, "AdminFormGrid"), { React: { createElement, Fragment }, ...styles }).AdminFormGrid as typeof import("../src/components/admin/ui/AdminFormRuntime.tsx").AdminFormGrid;
    for (const presentation of ["plain", "aligned-fields", "control-cards", "equal-height-columns"] as const) for (const fieldContainers of [false, true]) {
      const grid = Grid({ children: null, columns: 4, presentation, fieldContainers });
      assert.equal(grid.props.className.split(/\s+/u).includes(track), presentation === "aligned-fields" && !fieldContainers);
      if (presentation === "aligned-fields" && !fieldContainers) {
        assert.ok(grid.props.className.includes("grid-rows-subgrid") && grid.props.className.includes("grid-cols-1 sm:grid-cols-2 xl:grid-cols-4"));
        assert.ok(hasAlignedFieldAndSwitchSlots(source), "Nested and inline-approved field contracts remain intact");
      }
    }
  };
  verifyTrack(runtimeSource);
  for (const mutant of [runtimeSource.replace(track, ""), runtimeSource.replace(track, track.replace("&>", "&_")), runtimeSource.replace(track, track.replace(":not([data-admin-form-switch-layout=inline])", ""))]) {
    assert.notEqual(mutant, runtimeSource); assert.ok(rejects(() => verifyTrack(mutant)), "Missing or broadened direct stacked-Switch track must fail");
  }
  check("Shared aligned Grid gives only direct stacked embedded Switches a full-width track, preserving nested/inline, responsive columns and other presentations; scope negatives fail", true);

  const source = read("src/components/admin/page-blocks/FeaturedModuleEditClient.tsx");
  const Grid = compile(declarations(runtimeSource, "AdminFormGrid"), { React: { createElement, Fragment }, ...styles }).AdminFormGrid as typeof import("../src/components/admin/ui/AdminFormRuntime.tsx").AdminFormGrid;
  const Section = compile(declarations(read("src/components/admin/page-blocks/ModuleEditorPresentation.tsx"), "ModuleEditorSection"), { React: { createElement, Fragment }, AdminFormSection: form.AdminFormSection }).ModuleEditorSection as typeof import("../src/components/admin/page-blocks/ModuleEditorPresentation.tsx").ModuleEditorSection;
  const verify = (candidate: string, transitions = false) => {
    assert.ok(hasSelectedStyleComposition(candidate));
    const ast = pageCompositionAst(candidate), variables = new Map<string, ts.VariableDeclaration>();
    const visit = (node: ts.Node) => { if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) variables.set(node.name.text, node); ts.forEachChild(node, visit); }; visit(ast.tree);
    const controls = variables.get("variantControls")?.initializer;
    const section = ast.owned("ModuleEditorSection").find(node => ast.attr(node, "id") === '"featured-variant-settings-panel"');
    assert.ok(controls && section && ts.isJsxElement(section.parent));
    const body = ast.owned("div").find(node => ast.attr(node, "data-featured-variant-settings") !== undefined);
    assert.ok(body && ast.attr(body, "key") === "{presentationVariant}" && ast.inside(body, section.parent));
    assert.equal(variables.get("usesPersistedPresentation")?.initializer?.getText(ast.tree).replace(/\s+/gu, ""), "presentationVariant===config.presentation.variant");
    assert.equal(variables.get("navigation")?.initializer?.getText(ast.tree).replace(/\s+/gu, ""), "usesPersistedPresentation?config.navigation:presentationProfile.defaultNavigation");
    const actualCount = ast.owned("FeaturedItemsPerViewControl"); assert.equal(actualCount.length, 1);
    for (const [name, value] of [["variant", "{presentationVariant}"], ["profile", "{presentationProfile}"], ["value", "{itemsPerView}"], ["itemLimit", "{Number(itemLimit)}"], ["onChange", "{setItemsPerView}"]]) assert.equal(ast.attr(actualCount[0]!, name), value);
    const dependencies = { React: { createElement, Fragment }, ...form, ...styles, ...contract, AdminFormGrid: Grid, AdminFormSwitch: switches.default, AdminCard: card.default, AdminModuleSectionHeader: headers.AdminModuleSectionHeader, ModuleEditorSection: Section };
    const code = `${declarations(candidate, "FeaturedItemsPerViewControl")}\nexport function renderSelected(presentationVariant, presentationProfile, itemsPerView, itemLimit, navigation, setItemsPerView) { const variantControls = ${controls.getText(ast.tree)}; return ${section.parent.getText(ast.tree)}; }\nexport { FeaturedItemsPerViewControl };`;
    const compiled = compile(code, dependencies);
    const render = compiled.renderSelected as (variant: string, profile: import("../src/lib/featured-modules/contract.ts").FeaturedPresentationProfile, count: string, limit: number, navigation: import("../src/lib/featured-modules/contract.ts").FeaturedNavigation, onChange: (value: string) => void) => ReactNode;
    const Count = compiled.FeaturedItemsPerViewControl as (props: { variant: import("../src/lib/featured-modules/contract.ts").FeaturedPresentationVariant; profile: import("../src/lib/featured-modules/contract.ts").FeaturedPresentationProfile; value: string; itemLimit: number; onChange: (value: string) => void }) => React.ReactElement<{ children: React.ReactElement<React.InputHTMLAttributes<HTMLInputElement>> }>;
    for (const variant of contract.FEATURED_PRESENTATION_VARIANTS) {
      const profile = contract.featuredPresentationProfile(variant);
      for (const limit of [1, 12]) for (const persisted of [false, true]) for (const pending of [false, true]) {
        const value = String(contract.resolveFeaturedItemsPerView(variant, undefined, limit));
        const navigation = persisted ? contract.resolveFeaturedNavigation(variant, { showArrows: false, showDots: true, autoplay: false }) : profile.defaultNavigation;
        const html = renderToStaticMarkup(createElement("form", { dir: "rtl" }, createElement("fieldset", { disabled: pending }, render(variant, profile, value, limit, navigation, () => undefined))));
        const dom = pageCompositionAst(`<main>${html}</main>`);
        assert.equal(dom.owned("section").length, 1, "Exactly one meaningful style Section with Grid-owned field surfaces");
        assert.equal(dom.owned("header").filter(node => dom.attr(node, "data-admin-tab-section-heading") === '"featured-variant-settings"').length, 1);
        const grid = dom.owned("div").find(node => dom.attr(node, "data-admin-form-grid") === '"aligned-fields"');
        assert.ok(grid && ts.isJsxElement(grid.parent));
        const gridClasses = (dom.attr(grid, "class") ?? "").replaceAll("&amp;", "&").replaceAll("&gt;", ">");
        for (const token of ["grid-cols-1 sm:grid-cols-2 xl:grid-cols-4", "gap-5", "items-stretch", "[&>*]:rounded-2xl", "[&>*]:px-3", "[&>*]:py-1.5"]) {
          assert.ok(gridClasses.includes(token), `Shared Grid retains the ${token} presentation contract`);
        }
        const visibleFields = dom.children(grid.parent).filter(node => !ts.isJsxSelfClosingElement(node) || dom.attr(node, "type") !== '"hidden"');
        assert.equal(visibleFields.length, profile.supportsNavigation ? 4 : 1, "Hidden values never create visible field slots");
        assert.ok(!html.includes(profile.summaryAr));
        assert.equal(dom.owned("fieldset")[0]!.attributes.properties.some(property => ts.isJsxAttribute(property) && property.name.getText(dom.tree) === "disabled"), pending);
        const fields = dom.owned("input").filter(node => dom.attr(node, "name") === '"items_per_view"');
        assert.equal(fields.length, 1); assert.equal(dom.attr(fields[0]!, "value"), `"${value}"`);
        if (profile.itemsPerView.mode === "configurable") {
          assert.equal(dom.attr(fields[0]!, "type"), '"number"');
          assert.equal(dom.attr(fields[0]!, "min"), `"${contract.resolveFeaturedItemsPerView(variant, profile.itemsPerView.min, limit)}"`);
          assert.equal(dom.attr(fields[0]!, "max"), `"${contract.resolveFeaturedItemsPerView(variant, profile.itemsPerView.max, limit)}"`);
          assert.ok(dom.attr(fields[0]!, "required") !== undefined); assert.equal(dom.owned("output").length, 0);
          const classes = dom.attr(fields[0]!, "class") ?? "";
          for (const token of ["h-9", "min-h-9", "appearance:textfield", "-webkit-inner-spin-button", "-webkit-outer-spin-button"]) assert.ok(classes.includes(token), "Editable count uses the canonical compact/no-spinner tokens");
          assert.equal(classes.includes("min-h-11"), false);
        } else {
          assert.equal(dom.attr(fields[0]!, "type"), '"hidden"'); assert.equal(dom.owned("output").length, 1); assert.ok(html.includes(`${value} عنصر`));
          assert.ok(dom.attr(dom.owned("output")[0]!, "class")?.includes("h-9 min-h-9"), "Read-only count retains compact geometry without becoming editable");
        }
        const embedded = dom.owned("label").filter(node => dom.attr(node, "data-admin-form-switch-surface") === '"embedded"');
        assert.equal(embedded.length, profile.supportsNavigation ? 3 : 0);
        for (const [name, checked] of [["show_navigation_arrows", navigation.showArrows], ["show_navigation_dots", navigation.showDots], ["navigation_autoplay", navigation.autoplay]] as const) {
          const native = dom.owned("input").filter(node => dom.attr(node, "name") === `"${name}"`);
          assert.equal(native.length, profile.supportsNavigation ? 2 : 1); assert.equal(dom.attr(native[0]!, "type"), '"hidden"'); assert.equal(dom.attr(native[0]!, "value"), '"false"');
          if (profile.supportsNavigation) { assert.equal(dom.attr(native[1]!, "type"), '"checkbox"'); assert.equal(dom.attr(native[1]!, "role"), '"switch"'); assert.equal(dom.attr(native[1]!, "value"), '"true"'); assert.equal(dom.attr(native[1]!, "checked") !== undefined, checked); }
        }
        for (const label of embedded) {
          assert.equal(dom.attr(label, "data-admin-form-switch-layout"), '"inline"');
          assert.match(dom.attr(label, "class") ?? "", /\bitems-center justify-between\b/u);
          const children = dom.children(label.parent as ts.JsxElement);
          assert.equal(children.length, 2); assert.ok(children[0]!.getText(dom.tree).includes("data-admin-form-label-text"));
          const switchSlot = children[1]!.getText(dom.tree);
          for (const token of ["inline-flex", "shrink-0", "items-center", "min-h-[var(--admin-inline-switch-row-min,0px)]"]) assert.ok(switchSlot.includes(token), "Switch row delegates its optional minimum to the shared owner");
          assert.equal(switchSlot.includes("min-h-11"), false);
          assert.ok(children[1]!.getText(dom.tree).includes("h-5 w-9"), "Actual Switch glyph retains its intrinsic20x36 geometry; only the layout track changes");
        }
      }
      if (transitions && profile.itemsPerView.mode === "configurable") {
        const changed: string[] = [], element = Count({ variant, profile, value: "2", itemLimit: 12, onChange: next => changed.push(next) });
        element.props.children.props.onChange?.({ currentTarget: { value: "3" } } as React.ChangeEvent<HTMLInputElement>); assert.deepEqual(changed, ["3"]);
      }
    }
  };
  verify(source, true);
  check("Actual Featured count and inline native Switches render every derived profile with fixed/configurable bounds, default/persisted navigation, pending and list false bindings preserved", true);
  const stacked = source.replace('embeddedLayout="inline"', 'embeddedLayout="stacked"');
  assert.notEqual(stacked, source); assert.ok(rejects(() => verify(stacked)), "Selected Style rejects restoring a stacked navigation switch");
  const noCaptionPort = source.replace("labelTextInset", "labelTextInset={false}");
  assert.notEqual(noCaptionPort, source); assert.ok(rejects(() => verify(noCaptionPort)), "Selected Style rejects losing the canonical caption inset");
  for (const [from, to] of [["{variantControls}", "{null}"], ['name="navigation_autoplay"', 'name="detached_autoplay"'], ['uncheckedValue="false"', 'uncheckedValue="true"'], ['key={presentationVariant}', 'key="detached"'], ['onChange={setItemsPerView}', 'onChange={() => undefined}'], ["presentationProfile.supportsNavigation ?", "true ?"], ['type="hidden" name="items_per_view" value={value}', 'type="hidden" name="items_per_view" value="0"'], ["{variantControls}", "<AdminCard>{variantControls}</AdminCard>"], ["{variantControls}", "<p>{presentationProfile.summaryAr}</p>{variantControls}"]]) {
    const mutant = source.replace(from, to); assert.notEqual(mutant, source); assert.ok(rejects(() => verify(mutant)), "Actual descendant negatives reject detached controls, native/key/default drift or decorative panel nesting");
  }
  check("Selected-style regression negatives reject detached descendants, native binding drift, lost profile navigation, redundant Panels and restored descriptive copy", true);
}

async function verifyBlockPanelComposition() {
  const cardsContract = read("src/components/admin/page-blocks/editors/AdminCardsItemsField.tsx");
  assert.ok(cardsContract.includes("toolbarActions,") &&
    cardsContract.includes("actions={<>{toolbarActions}{addButton}</>}"),
    "Cards forwards the optional toolbar actions beside its existing add action");
  const collectionContract = read("src/components/admin/page-blocks/editors/CollectionModuleEditor.tsx");
  assert.ok(collectionContract.includes("columnsWithoutItemsPerRow = 3,") &&
    collectionContract.includes("columns={supportsItemsPerRow ? 4 : columnsWithoutItemsPerRow}"),
    "Collection keeps three columns by default and uses the override only without an items-per-row field");
  const searchContract = read("src/components/admin/page-blocks/editors/SearchPlatformModuleEditor.tsx");
  assert.ok(searchContract.includes("placeholderControlSize,") &&
    searchContract.includes("controlSize={placeholderControlSize}"),
    "Search forwards the optional placeholder size to the placeholder field");
  const [form, card, headers, styles, metadata, utils] = await Promise.all([
    jiti.import<typeof import("../src/components/admin/ui/AdminForm.tsx")>("../src/components/admin/ui/AdminForm.tsx"),
    jiti.import<typeof import("../src/components/admin/ui/AdminCard.tsx")>("../src/components/admin/ui/AdminCard.tsx"),
    jiti.import<typeof import("../src/components/admin/ui/AdminModuleTabs.tsx")>("../src/components/admin/ui/AdminModuleTabs.tsx"),
    jiti.import<typeof import("../src/lib/admin/admin-ui-styles.ts")>("../src/lib/admin/admin-ui-styles.ts"),
    jiti.import<typeof import("../src/lib/page-composition/slot-module-registry.ts")>("../src/lib/page-composition/slot-module-registry.ts"),
    jiti.import<typeof import("../src/lib/page-blocks/admin-utils.ts")>("../src/lib/page-blocks/admin-utils.ts"),
  ]);
  const compile = (source: string, names: string[], dependencies: Record<string, unknown>) => {
    const ast = pageCompositionAst(source);
    const declarations = names.map(name => {
      const node = ast.tree.statements.find((entry): entry is ts.FunctionDeclaration => ts.isFunctionDeclaration(entry) && entry.name?.text === name);
      assert.ok(node, `${name} retains its existing executable owner`);
      return node.getText(ast.tree);
    });
    const result: Record<string, unknown> = {};
    new Function("exports", ...Object.keys(dependencies), ts.transpileModule(declarations.join("\n"), { compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText)(result, ...Object.values(dependencies));
    return result;
  };
  const rejects = (probe: () => unknown) => { try { probe(); return false; } catch { return true; } };
  const native = createElement("input", { name: "preserved", defaultValue: "original", required: true, disabled: true, onChange: () => undefined });
  const formSource = read("src/components/admin/ui/AdminForm.tsx");
  const observationEnabled = process.env.VENESIA_QA_ASSERTION_RELOCATION_RECEIPT === "1", nonce = process.env.VENESIA_QA_ASSERTION_RELOCATION_NONCE;
  if (observationEnabled && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu.test(nonce ?? "")) throw new Error("Current owner nonce is required for Section assertion observations");
  const observations: AdminFormSectionObservation[] = [];
  const loadSection = (source: string) => compile(source, ["AdminFormSection"], { React: { createElement, Fragment }, AdminCard: card.default, AdminModuleSectionHeader: headers.AdminModuleSectionHeader, adminFormHintClassName: styles.adminFormHintClassName }).AdminFormSection as typeof form.AdminFormSection;
  verifyAdminFormSectionContract(formSource, {
    loadSection,
    premiumSurfaceClassName: styles.ADMIN_CARD_PREMIUM_SURFACE_CLASS_NAME,
    observe: observationEnabled ? event => { observations.push(event); } : undefined,
  });
  check("Section surface port preserves omitted/default/legacy Panel identity and neutral semantics, original header/native children; structural negatives reject regressions", true);

  const presentation = read("src/components/admin/page-blocks/ModuleEditorPresentation.tsx");
  const verifyTabs = (source: string) => {
    const owners = compile(source, ["ModuleEditorTabs", "ModuleEditorSection"], {
      React: { createElement, Fragment }, ...metadata, ...utils, ...form,
      useSearchParams: () => new URLSearchParams("tab=content"),
      useState: (initial: unknown) => [typeof initial === "function" ? initial() : initial, () => undefined],
      useCallback: (callback: unknown) => callback,
      AdminModuleTabs: headers.default, AdminModuleSectionHeader: headers.AdminModuleSectionHeader,
      ADMIN_PREMIUM_HEADER_CHARCOAL_SURFACE_CLASS_NAME: styles.ADMIN_PREMIUM_HEADER_CHARCOAL_SURFACE_CLASS_NAME,
    });
    const Tabs = owners.ModuleEditorTabs as typeof import("../src/components/admin/page-blocks/ModuleEditorPresentation.tsx").ModuleEditorTabs;
    const Section = owners.ModuleEditorSection as typeof import("../src/components/admin/page-blocks/ModuleEditorPresentation.tsx").ModuleEditorSection;
    for (const surface of [undefined, "panel", "neutral"] as const) {
      const html = renderToStaticMarkup(createElement(Tabs, { moduleKind: "content", moduleSlug: "projects-hub-hero", tabs: [{ id: "content", contentSurface: surface, content: native }] }));
      const dom = pageCompositionAst(`<main>${html}</main>`), headings = dom.owned("header").filter(node => dom.attr(node, "data-admin-tab-section-heading") !== undefined);
      assert.equal(headings.length, 1); assert.ok(html.includes('role="tablist"') && html.includes('role="tabpanel"') && html.includes('aria-labelledby=') && html.includes('name="preserved"'));
      const parent = headings[0]!.parent.parent;
      assert.ok(ts.isJsxElement(parent));
      assert.equal(parent.openingElement.tagName.getText(dom.tree), "section");
      const classes = dom.attr(parent.openingElement, "class") ?? "";
      if (surface === "neutral") {
        assert.equal(dom.attr(parent.openingElement, "data-admin-form-section-surface"), '"neutral"');
        assert.equal(classes, '"min-w-0"');
        assert.ok(!dom.attr(headings[0]!, "class")?.includes("-mx-3"), "Neutral tab header uses canonical standalone geometry");
      } else assert.ok(classes.includes("p-3") && classes.includes("border"));
      const forwarded = Section({ surface, children: native });
      assert.equal(forwarded.type, form.AdminFormSection); assert.equal(forwarded.props.surface, surface); assert.equal(forwarded.props.children, native);
    }
  };
  verifyTabs(presentation);
  for (const [from, to] of [["surface={tab.contentSurface}", "surface=\"panel\""], ['standalone={tab.contentSurface === "neutral" ? true : undefined}', 'standalone={false}'], ['<AdminFormSection {...props} variant="module">', '<AdminFormSection variant="module">']]) {
    const mutant = presentation.replace(from, to); assert.notEqual(mutant, presentation); assert.ok(rejects(() => verifyTabs(mutant)));
  }
  check("Actual Module Tabs forward neutral composition with one canonical standalone Header and preserved tabs/native semantics; default Panel and wrapper forwarding stay intact", true);

  const content = read("src/components/admin/page-blocks/ContentModuleEditClient.tsx"), intro = read("src/components/admin/page-blocks/editors/AboutIntroModuleEditor.tsx"), cta = read("src/components/admin/page-blocks/editors/AboutCtaModuleEditor.tsx"), collection = read("src/components/admin/page-blocks/editors/CollectionModuleEditor.tsx"), breadcrumb = read("src/components/admin/page-blocks/BreadcrumbModuleEditClient.tsx");
  const conditionalSurface = (expression: string | undefined) => {
    assert.ok(expression?.startsWith("{"));
    const resolveSurface = new Function("section", `return (${expression!.slice(1, -1)});`);
    assert.equal(resolveSurface("all"), "panel");
    for (const split of ["text", "images", "cards", "configuration"]) assert.equal(resolveSurface(split), "neutral");
  };
  const verifyConsumers = (sources: { content: string; intro: string; cta: string; collection: string; breadcrumb: string }) => {
    const root = pageCompositionAst(sources.content);
    assert.ok(root.canonical("ModuleEditorTabs", "/ModuleEditorPresentation"));
    assert.ok(hasProjectsHeroSourceTab(sources.content), "Known107 keeps its consolidated source at the canonical Tab Section");
    for (const name of ["projectsListingTabs", "projectsFeaturedTabs"]) {
      const declaration = root.tree.statements.flatMap(statement => ts.isFunctionDeclaration(statement) && statement.name?.text === "ContentModuleEditClient" ? statement.body?.statements ?? [] : []).flatMap(statement => ts.isVariableStatement(statement) ? statement.declarationList.declarations : []).find(node => node.name.getText(root.tree) === name);
      assert.ok(declaration, name + " retains its actual composition declaration");
      const surfaces: ts.PropertyAssignment[] = [];
      const visitSurface = (node: ts.Node) => {
        if (ts.isPropertyAssignment(node) && node.name.getText(root.tree) === "contentSurface") surfaces.push(node);
        ts.forEachChild(node, visitSurface);
      };
      visitSurface(declaration!); assert.equal(surfaces.length, 1, name + " has one composition owner");
      const expression = surfaces[0]!.initializer.getText(root.tree).replace(/\s+as const\b/gu, "");
      const surfaceFor = new Function("section", `return (${expression});`);
      const sections = name === "projectsFeaturedTabs" ? ["content", "cards", "presentation"] : ["content", "filters", "cards", "presentation"];
      for (const section of sections) assert.equal(surfaceFor(section), name === "projectsFeaturedTabs" && section === "content" ? "panel" : "neutral", name + ":" + section + " retains the functional section owner without missing or repeated panels");
    }
    const wrappers = root.owned("ModuleEditorSection").filter(node => !root.attr(node, "title") && !root.attr(node, "header"));
    assert.equal(wrappers.length, 2); assert.ok(wrappers.every(node => root.attr(node, "surface") === '"neutral"'));
    for (const child of ["HeroCtaFields", "HeroElementOrderEditor"]) assert.ok(wrappers.some(node => node.parent.getText(root.tree).includes(`<${child}`)));
    const fallback = root.normal.match(/contentSurface:([^,]+),content:editorKey===/u)?.[1];
    assert.ok(fallback); const resolveSurface = new Function("editorKey", `return (${fallback});`);
    assert.equal(resolveSurface("projects-hub-map"), "neutral");
    for (const key of ["generic", "about-approach", "about-principles"]) assert.equal(resolveSurface(key), "panel");
    const about = pageCompositionAst(sources.intro), splitWrappers = about.owned("ModuleEditorSection").filter(node => !about.attr(node, "header"));
    assert.equal(splitWrappers.length, 3); splitWrappers.forEach(node => conditionalSurface(about.attr(node, "surface")));
    assert.ok(about.owned("ModuleEditorSection").some(node => about.attr(node, "header")?.includes("home-story-cta-${kind}")), "Independent CTA data/appearance sections stay functional panels");
    const contacts = pageCompositionAst(sources.cta);
    assert.equal(contacts.owned("ModuleEditorSection").length, 3); assert.ok(contacts.owned("ModuleEditorSection").every(node => contacts.attr(node, "surface") === '"neutral"'));
    for (const binding of ["AdminMediaImageField", "ModuleEditorRepeaterCard", "AdminLinkField"]) assert.ok(contacts.owned(binding).length > 0);
    for (const existing of ['onClick={() => moveRow(index, -1)}', 'onClick={() => moveRow(index, 1)}', 'name="image"', 'altName="image_alt"']) assert.ok(sources.cta.includes(existing));
    const listing = pageCompositionAst(sources.collection), configuration = listing.owned("ModuleEditorSection").find(node => listing.attr(node, "header")?.includes('section === "all"'));
    assert.ok(configuration); conditionalSurface(listing.attr(configuration!, "surface"));
    assert.ok(listing.attr(configuration!, "header")?.includes('id="collection-configuration"'));
    assert.ok(listing.owned("ModuleEditorSection").some(node => listing.attr(node, "header")?.includes('id="collection-display-formatting"') && listing.attr(node, "surface") === undefined));
    const crumbs = pageCompositionAst(sources.breadcrumb), crumbSection = crumbs.owned("ModuleEditorSection");
    assert.equal(crumbSection.length, 1); assert.equal(crumbs.attr(crumbSection[0]!, "surface"), '"neutral"');
    for (const name of ["source", "current_label_override", "show_home"]) assert.ok(crumbs.nodes.some(node => crumbs.attr(node, "name") === `"${name}"` && crumbs.inside(node, crumbSection[0]!.parent)));
  };
  const sources = { content, intro, cta, collection, breadcrumb }; verifyConsumers(sources);
  for (const key of Object.keys(sources) as Array<keyof typeof sources>) {
    const original = sources[key], mutant = key === "content" ? original.replace('contentSurface: "neutral" as const', 'contentSurface: "panel" as const') : original.replace(/surface=(?:"neutral"|\{section === "all" \? "panel" : "neutral"\})/u, 'surface="panel"');
    assert.notEqual(mutant, original); assert.ok(rejects(() => verifyConsumers({ ...sources, [key]: mutant })), `${key} rejects the proven repeated visual container pattern`);
  }
  for (const surface of ['"neutral" as const', '"panel" as const', 'section === "content" ? "neutral" as const : "panel" as const']) {
    const mutant = content.replace('section === "content" ? "panel" as const : "neutral" as const', surface);
    assert.notEqual(mutant, content); assert.ok(rejects(() => verifyConsumers({ ...sources, content: mutant })), "Featured rejects missing text panel and redundant settings-tab panels");
  }
  check("Registered same-owner consumers remove redundant Tab/inner surfaces while standalone, domain section, repeater, media, CTA, native bindings and reorder contracts remain intact", true);
  verifyBatch01NeutralTabSurfaces();
  const gridSource = read("src/components/admin/ui/AdminFormRuntime.tsx");
  check("Affected mixed-row source contract retains embedded Switch field slots and nonembedded row positioning; both lost-selector mutations fail", hasAlignedFieldAndSwitchSlots(gridSource) &&
    !hasAlignedFieldAndSwitchSlots(gridSource.replace("[data-admin-form-switch-surface=embedded]:not([data-admin-form-switch-layout=inline])]:contents", "[data-lost-embedded]]:contents")) &&
    !hasAlignedFieldAndSwitchSlots(gridSource.replace("[data-admin-form-switch-surface]]:row-start-2", "[data-lost-switch]]:row-start-2")) &&
    !hasAlignedFieldAndSwitchSlots(gridSource.replace(":not([data-admin-form-switch-layout=inline])]:contents", "]:contents")));
  if (observationEnabled) {
    const sha256 = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");
    const consumer = "scripts/verify-page-block-editor-presentation.mts", subjectFile = "src/components/admin/ui/AdminForm.tsx", calleeFile = "scripts/fixtures/admin-form-section-contract.mts";
    const runtimeFunction = (value: (...args: never[]) => unknown) => ({ runtimeSource: value.toString(), runtimeSha256: sha256(value.toString()) });
    console.log(JSON.stringify({ kind: "assertion-relocation-observations", schema: 1, nonce, consumer, scope: "verifyBlockPanelComposition", subjectFile, calleeFile,
      events: observations.filter(event => event.kind === "assertion"), loaders: observations.filter(event => event.kind === "loader"),
      vectors: observations.filter(event => event.kind === "vector"), mutants: observations.filter(event => event.kind === "mutant"),
      sourceBindings: { consumerRawSha256: sha256(readFileSync(resolve(ROOT, consumer))), calleeRawSha256: sha256(readFileSync(resolve(ROOT, calleeFile))),
        subjectRawSha256: sha256(readFileSync(resolve(ROOT, subjectFile))), subjectReadSha256: sha256(formSource), subjectReadMode: "normalizeVerificationText",
        canonicalSourcePath: resolve(ROOT, subjectFile), callee: { export: "verifyAdminFormSectionContract", ...runtimeFunction(verifyAdminFormSectionContract) },
        loaderCallback: runtimeFunction(loadSection), compiler: { binding: "compile", ...runtimeFunction(compile) },
        dependencyBindings: { AdminCard: runtimeFunction(card.default), AdminModuleSectionHeader: runtimeFunction(headers.AdminModuleSectionHeader),
          adminFormHintClassName: runtimeFunction(styles.adminFormHintClassName), premiumSurfaceClassName: styles.ADMIN_CARD_PREMIUM_SURFACE_CLASS_NAME,
          createElement: runtimeFunction(createElement), transpileModule: runtimeFunction(ts.transpileModule) } } }));
  }
}

function verifyBatch01NeutralTabSurfaces() {
  const sources = {
    content: read("src/components/admin/page-blocks/ContentModuleEditClient.tsx"),
    hub: read("src/components/admin/page-blocks/MediaHubModuleEditClient.tsx"),
    topics: read("src/components/admin/page-blocks/editors/TopicsListingModuleEditor.tsx"),
    collection: read("src/components/admin/page-blocks/editors/CollectionModuleEditor.tsx"),
    trust: read("src/components/admin/page-blocks/editors/AboutPrinciplesModuleEditor.tsx"),
    projects: read("src/components/admin/page-blocks/editors/HomeProjectsPlacementEditor.tsx"),
  };
  type Tab = { id: string; metadataId?: string; contentSurface?: string; content?: ReactNode };
  const components = {
    TopicsListingModuleEditor: () => null,
    AboutPrinciplesModuleEditor: () => null,
    HomeProjectsPlacementEditor: () => null,
    ModuleEditorPagesTab: () => null,
    CollectionModuleDisplayFormattingFields: () => null,
    CollectionPresentationFields: () => null,
  };
  const evaluate = <T,>(source: string, bindings: Record<string, unknown>): T => {
    const scope = { React: { createElement }, ...components, ...bindings };
    const { outputText } = ts.transpileModule(`(${source})`, { compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 } });
    return new Function(...Object.keys(scope), "return " + outputText)(...Object.values(scope)) as T;
  };
  const declaration = (ast: ReturnType<typeof pageCompositionAst>, owner: string, variable: string) => {
    const editor = ast.tree.statements.find((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === owner);
    const initializer = editor?.body?.statements.filter(ts.isVariableStatement).flatMap(node => [...node.declarationList.declarations])
      .find(node => node.name.getText(ast.tree) === variable)?.initializer;
    assert.ok(initializer, owner + " declares " + variable);
    return initializer.getText(ast.tree);
  };
  const contentCases = [
    { variable: "topicsListingTabs", condition: "editorKey", active: "topics-listing", ids: ["content", "formatting", "pages"], target: "formatting", child: "TopicsListingModuleEditor", section: "display" },
    { variable: "homeTrustTabs", condition: "isHomeTrust", active: true, ids: ["content", "cards", "pages"], target: "cards", child: "AboutPrinciplesModuleEditor", section: "cards" },
    { variable: "homeProjectsTabs", condition: "isHomeProjects", active: true, ids: ["content", "projects", "cta", "pages"], target: "cta", child: "HomeProjectsPlacementEditor", section: "cta" },
  ] as const;
  const verifyContent = (source: string) => {
    const ast = pageCompositionAst(source);
    assert.ok(ast.canonical("ModuleEditorTabs", "/ModuleEditorPresentation"));
    const bindings = { config: {}, topicCategoryOptions: [], pagesTab: { id: "pages" }, block: { name: "fixture" }, assignmentContext: {} };
    for (const item of contentCases) {
      assert.ok(ast.canonical(item.child, "/editors/" + item.child));
      assert.equal(ast.owned("ModuleEditorTabs").filter(node => ast.attr(node, "tabs") === `{${item.variable}}`).length, 1);
      const expression = declaration(ast, "ContentModuleEditClient", item.variable);
      const tabs = evaluate<Tab[]>(expression, { ...bindings, [item.condition]: item.active });
      assert.deepEqual(tabs.map(tab => [tab.id, tab.contentSurface]), item.ids.map(id => [id, id === item.target ? "neutral" : undefined]));
      const target = tabs.find(tab => tab.id === item.target)?.content;
      assert.ok(isValidElement<{ section: string; editorMode?: string }>(target) && target.type === components[item.child]);
      assert.equal(target.props.section, item.section);
      if (item.variable === "homeTrustTabs") assert.equal(target.props.editorMode, "home-trust");
      assert.deepEqual(evaluate(expression, { ...bindings, [item.condition]: item.condition === "editorKey" ? "generic" : false }), []);
    }
  };
  const verifyHub = (source: string) => {
    const ast = pageCompositionAst(source);
    assert.ok(ast.canonical("ModuleEditorTabs", "/ModuleEditorPresentation") && ast.canonical("CollectionModuleDisplayFormattingFields", "/editors/CollectionModuleEditor"));
    assert.ok(ast.canonical("CONTENT_ITEM_FORMATTING_LABEL_AR", "/module-registry-metadata"));
    const tabOwner = ast.owned("ModuleEditorTabs").find(node => ast.attr(node, "moduleKind") === '"media-hub"');
    const tabs = tabOwner?.attributes.properties.find((node): node is ts.JsxAttribute => ts.isJsxAttribute(node) && node.name.getText(ast.tree) === "tabs")?.initializer;
    assert.ok(tabs && ts.isJsxExpression(tabs) && tabs.expression && ts.isArrayLiteralExpression(tabs.expression));
    assert.equal(ast.attr(tabOwner!, "moduleSlug"), "{isListing ? block.slug : undefined}");
    const branches = tabs.expression.elements.filter(ts.isSpreadElement);
    assert.equal(branches.length, 1);
    assert.ok(tabs.expression.elements.filter(ts.isObjectLiteralExpression).every(node =>
      !node.properties.some(property => property.name?.getText(ast.tree) === "contentSurface")));
    const expression = branches[0]!.expression.getText(ast.tree);
    assert.match(tabs.expression.elements[0]!.getText(ast.tree), /metadataId: isListing \? "listing-settings" : undefined/u);
    const display = {};
    for (const [isListing, listing, expectedTabs] of [
      [true, { display }, [["presentation", "formatting", "neutral"]]],
      [true, undefined, []],
      [false, undefined, [["presentation", undefined, undefined]]],
    ] as const) {
      const result = evaluate<Tab[]>(expression, {
        isListing, parsedInitial: { listing }, CONTENT_ITEM_FORMATTING_LABEL_AR,
        sectionKey: "news", ADMIN_FORM_STACK_CLASS_NAME: "", MEDIA_HUB_SECTION_LABELS: { news: "fixture" },
        activeHierarchy: {}, activeCapabilities: { hierarchy: {}, view: {} }, activeCollectionView: {}, activeItemLimit: 3, activeDisplay: {},
      });
      assert.deepEqual(result.map(tab => [tab.id, tab.metadataId, tab.contentSurface]), expectedTabs);
      if (isListing && listing) {
        const content = result[0]?.content;
        assert.ok(isValidElement<{ display: unknown; heading: string }>(content) && content.type === components.CollectionModuleDisplayFormattingFields);
        assert.equal(content.props.display, display);
        assert.equal(content.props.heading, CONTENT_ITEM_FORMATTING_LABEL_AR);
      }
    }
  };
  const verifyPanel = (source: string, id: string, icon: string, grid: string, columns: string) => {
    const ast = pageCompositionAst(source);
    assert.ok(ast.canonical("ModuleEditorSection", "/ModuleEditorPresentation") && ast.canonical("AdminModuleSectionHeader", "/AdminModuleTabs"));
    const headers = ast.owned("AdminModuleSectionHeader").filter(node => ast.attr(node, "id") === `"${id}"`);
    assert.equal(headers.length, 1);
    assert.equal(ast.attr(headers[0]!, "icon"), `"${icon}"`);
    assert.equal(ast.attr(headers[0]!, "sectionHeaderPresentation"), '"premium"');
    const headerSlot = headers[0]!.parent.parent;
    assert.ok(ts.isJsxAttribute(headerSlot) && headerSlot.name.getText(ast.tree) === "header");
    const panel = headerSlot.parent.parent;
    assert.ok(panel.tagName.getText(ast.tree) === "ModuleEditorSection" && ast.attr(panel, "presentation") === '"panel"' && ast.attr(panel, "surface") === undefined);
    assert.ok(ast.canonical(grid, grid === "AdminFormGrid" ? "/ui" : "/ModuleEditorPresentation"));
    assert.ok(ast.owned(grid).some(node => ast.inside(node, panel.parent) && ast.attr(node, "columns") === columns));
  };

  verifyContent(sources.content);
  verifyHub(sources.hub);
  const topics = pageCompositionAst(sources.topics);
  assert.ok(topics.canonical("CollectionModuleDisplayFormattingFields", "/CollectionModuleEditor"));
  assert.ok(topics.canonical("CONTENT_ITEM_FORMATTING_LABEL_AR", "/module-registry-metadata"));
  assert.match(sources.topics, /if \(section === "display"\) \{\s*return <CollectionModuleDisplayFormattingFields display=\{config.display\} heading=\{CONTENT_ITEM_FORMATTING_LABEL_AR\} \/>;/u);
  verifyPanel(sources.collection, "collection-display-formatting", "settings", "AdminFormGrid", "{3}");
  verifyPanel(sources.trust, "content-principles", "section", "ModuleEditorRepeaterGrid", "{isHomeTrust ? 2 : 3}");
  verifyPanel(sources.projects, "home-projects-cta-data", "publish", "AdminFormGrid", "{1}");
  verifyPanel(sources.projects, "home-projects-cta-appearance", "publish", "AdminFormGrid", "{2}");
  for (const target of ["formatting", "cta"]) {
    const port = `contentSurface: section === "${target}" ? "neutral" as const : undefined,`;
    for (const replacement of ["", 'contentSurface: "neutral" as const,']) {
      const mutant = sources.content.replace(port, replacement);
      assert.notEqual(mutant, sources.content);
      assert.ok(rejects(() => verifyContent(mutant)), target + " rejects lost or widened neutral adoption");
    }
  }
  const trustPort = 'id: "cards",\n          contentSurface: "neutral" as const,';
  const trustMutant = sources.content.replace(trustPort, 'id: "cards",');
  const hubPort = 'contentSurface: "neutral" as const,';
  const hubMutant = sources.hub.replace(hubPort, "");
  const widenedHub = sources.hub.replace('id: "presentation",\n                        content:', `id: "presentation", ${hubPort}\n                        content:`);
  const staleHubHeading = sources.hub.replace('heading={CONTENT_ITEM_FORMATTING_LABEL_AR}', 'heading="إعدادات العرض"');
  for (const [original, mutant, verify] of [
    [sources.content, trustMutant, verifyContent],
    [sources.hub, hubMutant, verifyHub],
    [sources.hub, widenedHub, verifyHub],
    [sources.hub, staleHubHeading, verifyHub],
  ] as const) {
    assert.notEqual(mutant, original);
    assert.ok(rejects(() => verify(mutant)));
  }
  check("Neutral surfaces are confined to Topics formatting, Home Trust cards, Home Projects CTA and Media Listing formatting, with shared titled Panels and Grids intact", true);
}

function verifyBatch02TabTerminology() {
  assert.equal(CONTENT_ITEM_FORMATTING_LABEL_AR, "تنسيق عناصر المحتوى");
  const cases = [
    { kind: "content", id: "formatting", slug: "topics-listing", label: CONTENT_ITEM_FORMATTING_LABEL_AR, rejected: "تنسيق العرض" },
    { kind: "content", id: "content", slug: "topics-listing", label: "إعدادات القائمة", rejected: "العرض" },
    { kind: "media-hub", id: "presentation", slug: "media-listing-presentation-news", label: CONTENT_ITEM_FORMATTING_LABEL_AR, rejected: "إعدادات العرض" },
    { kind: "media-hub", id: "formatting", slug: "media-listing-presentation-videos", label: CONTENT_ITEM_FORMATTING_LABEL_AR, rejected: "العرض" },
    { kind: "featured", id: "content", slug: undefined, label: "المصدر والعرض", rejected: "مصدر المحتوى" },
    { kind: "featured", id: "content", slug: "media-featured-content-news", label: "المصدر والعرض", rejected: "مصدر المحتوى" },
    { kind: "feed", id: "content", slug: undefined, label: "مصدر المحتوى", rejected: "المصدر والعرض" },
  ] as const;
  const verify = (resolveSection: typeof getModuleEditorSectionMetadata) => {
    for (const { kind, id, slug, label } of cases) {
      const section = resolveSection(kind, id, slug);
      assert.equal(section?.navigationLabelAr, label, `${kind}:${slug ?? "default"}:${id}`);
      if (kind !== "feed") {
        const heading = kind === "content" && slug === "topics-listing" && id === "content" ? "إعدادات القائمة" : null;
        assert.equal(section?.sectionHeadingAr, heading, "The visual Section keeps its explicitly declared heading");
      }
    }
  };
  verify(getModuleEditorSectionMetadata);
  for (const entry of cases) {
    assert.throws(() => verify((kind, id, slug) => {
      const section = getModuleEditorSectionMetadata(kind, id, slug);
      return section && kind === entry.kind && id === entry.id && slug === entry.slug
        ? { ...section, navigationLabelAr: entry.rejected }
        : section;
    }), assert.AssertionError);
  }
  check("Batch 02 tab terminology rejects each stale label, protects ordinary Media and Feed copy, and keeps Section titles independent", true);
}

type NativeAdminFieldBinding = {
  tag: string;
  attrs: Readonly<Record<string, string>>;
  field?: Readonly<Record<string, string | undefined>>;
};

function hasNativeAdminFields(source: string, controls: readonly NativeAdminFieldBinding[]) {
  const ast = pageCompositionAst(source);
  return (ast.canonical("AdminFormField", "/ui") || ast.canonical("AdminFormField", "/ui/AdminForm")) && controls.every(({ tag, attrs, field: props }) => {
    const named = ast.owned(tag).filter(node => ast.attr(node, "name") === attrs.name && (attrs.name !== undefined || ast.attr(node, "value") === attrs.value));
    return named.length === 1 && Object.entries(attrs).every(([key, value]) => ast.attr(named[0]!, key) === value) &&
      ast.owned("AdminFormField").some(field => ts.isJsxOpeningElement(field) && ast.attr(field, "label") !== undefined && ast.inside(named[0]!, field.parent) &&
        Object.entries(props ?? {}).every(([key, value]) => ast.attr(field, key) === value)) &&
      !ast.owned("label").some(label => ts.isJsxOpeningElement(label) && ast.inside(named[0]!, label.parent));
  });
}

function hasProjectsFeaturedPresentation(source: string) {
  if (source.includes("يتحكّم في عنوان قسم القائمة فقط، وليس في بيانات المشروعات.")) return false;
  const ast = pageCompositionAst(source);
  const textGrids = ast.owned("ModuleEditorFieldGrid");
  const textGrid = textGrids[0];
  if (textGrids.length !== 1 || !textGrid || !ast.canonical("ModuleEditorFieldGrid", "/ModuleEditorPresentation") || ast.attr(textGrid, "presentation") !== '"plain"') return false;
  const textCards = ast.owned("ModuleEditorField").filter(node => ast.inside(node, textGrid.parent));
  if (textCards.length !== 2 || !textCards.every((node, index) => ast.attr(node, "span") === "{6}" &&
    ast.owned("input").some(input => ast.inside(input, node.parent) && ast.attr(input, "name") === JSON.stringify(["title", "subtitle"][index])))) return false;
  const settings = ast.owned("ModuleEditorSection").find(node => ast.attr(node, "title") === '"إعدادات عرض المشروعات المميزة"');
  if (!settings || !ast.canonical("ModuleEditorSection", "/ModuleEditorPresentation") || ast.attr(settings, "presentation") !== '"panel"' ||
      ast.attr(settings, "actions") !== undefined || ast.attr(settings, "header") !== undefined) return false;
  const projectData = ast.owned("ModuleEditorSection").find(node => ast.attr(node, "title") === '"البيانات الظاهرة داخل المشروع المميز"');
  const grids = ast.owned("AdminFormGrid").filter(node => ast.inside(node, settings.parent));
  const [grid] = grids;
  const referenceGrid = projectData && ast.owned("AdminFormGrid").find(node => ast.inside(node, projectData.parent));
  if (grids.length !== 1 || !grid || !referenceGrid || !ast.canonical("AdminFormGrid", "/ui") ||
      ast.attr(grid, "columns") !== "{3}" || grid.attributes.getText(ast.tree) !== referenceGrid.attributes.getText(ast.tree) ||
      grid.attributes.properties.length !== 1) return false;
  const isDirectChild = (child: ts.JsxOpeningElement | ts.JsxSelfClosingElement, parent: ts.JsxOpeningElement | ts.JsxSelfClosingElement) =>
    (ts.isJsxOpeningElement(child) ? child.parent.parent : child.parent) === parent.parent;
  const visibilityOwner = ast.tree.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === "VisibilityToggle");
  const referenceCard = visibilityOwner && ast.owned("AdminCard").find(node => ast.inside(node, visibilityOwner));
  const switchOwner = visibilityOwner && ast.owned("AdminFormSwitch").find(node => ast.inside(node, visibilityOwner));
  if (!referenceCard || !switchOwner || !ast.canonical("AdminCard", "/ui") || !ast.canonical("AdminFormSwitch", "/ui") ||
      ast.attr(referenceCard, "presentation") !== '"field"' || ast.attr(referenceCard, "className") !== '"self-start"' || referenceCard.attributes.properties.length !== 2 ||
      !isDirectChild(switchOwner, referenceCard) || ast.attr(switchOwner, "embeddedLayout") !== '"inline"' || ast.attr(switchOwner, "value") !== '"true"' ||
      ast.attr(switchOwner, "name") !== "{name}" || ast.attr(switchOwner, "defaultChecked") !== "{defaultChecked}" ||
      !switchOwner.attributes.properties.some(property => ts.isJsxAttribute(property) && property.name.getText(ast.tree) === "embedded" && !property.initializer)) return false;
  const cards = ast.owned("AdminCard").filter(node => isDirectChild(node, grid));
  if (cards.length !== 3 || cards.some(card => card.attributes.getText(ast.tree) !== referenceCard.attributes.getText(ast.tree))) return false;
  const listboxes = ast.owned("AdminFormListboxSelect").filter(node => ast.inside(node, grid.parent));
  const selection = listboxes[0];
  if (listboxes.length !== 1 || !selection || !isDirectChild(selection, cards[0]!) || !ast.canonical("AdminFormListboxSelect", "/ui") ||
      ast.attr(selection, "name") !== '"selection_mode"' || ast.attr(selection, "layout") !== '"inline"' || ast.attr(selection, "sizing") !== '"full"' ||
      ast.attr(selection, "hint") !== undefined || ast.attr(selection, "options") !== "{FEATURED_SELECTION_MODE_OPTIONS}" ||
      ast.attr(selection, "defaultValue") !== "{config.selectionMode}" || ast.attr(selection, "labelClassName") !== "{adminFormLabelClassName()}") return false;
  const toggles = ast.owned("VisibilityToggle").filter(node => ast.attr(node, "name") === '"show_slider_dots"');
  const toggle = toggles[0];
  if (toggles.length !== 1 || !toggle || !isDirectChild(toggle, grid) || !ts.isJsxOpeningElement(grid) ||
      ast.children(grid.parent).length !== 4 || ast.children(grid.parent).at(-1) !== toggle ||
      ast.attr(toggle, "defaultChecked") !== "{config.showSliderDots !== false}") return false;
  return hasProjectsFeaturedCompactControls(source) && ast.canonical("ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME", "/admin-ui-styles") &&
    ["limit", "autoplay_ms"].every((name, index) => ast.owned("input").some(node => ast.inside(node, grid.parent) && ast.attr(node, "name") === JSON.stringify(name) &&
      ast.attr(node, "className") === '{adminFormFieldClassName(ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME, "compact")}' &&
      ast.owned("AdminFormField").some(field => isDirectChild(field, cards[index + 1]!) && ast.inside(node, field.parent) && ast.attr(field, "layout") === '"inline-compact-control"' && ast.attr(field, "labelClassName") === "{adminFormLabelClassName()}")));
}

function hasCardsItemFields(source: string) {
  return hasNativeAdminFields(source, [
    { tag: "input", attrs: { name: '{`item_${index}_icon`}', value: '{item.icon ?? ""}' } },
    { tag: "input", attrs: { name: '{`item_${index}_title`}', value: '{item.title ?? ""}' } },
    { tag: "textarea", attrs: { name: '{`item_${index}_body`}', value: '{item.body ?? ""}', rows: "{2}" } },
  ]) && pageCompositionAst(source).owned("AdminFormField").every(field => !field.attributes.properties.some(property =>
    ts.isJsxAttribute(property) && property.name.getText() === "labelClassName"));
}

function verifyBatch02FieldAdoption() {
  const cards = read("src/components/admin/page-blocks/editors/AdminCardsItemsField.tsx");
  assert.ok(hasCardsItemFields(cards));
  const cardsBypass = cards.replace(/<(\/?)AdminFormField\b/gu, "<$1ParallelField");
  assert.notEqual(cardsBypass, cards);
  assert.ok(!hasCardsItemFields(cardsBypass));
  const cases: { file: string; controls: { tag: string; attrs: Readonly<Record<string, string>> }[] }[] = [
    { file: "ProjectsHubFeaturedModuleEditor", controls: [
      { tag: "input", attrs: { name: '"limit"', type: '"number"', min: "{1}", max: "{48}", defaultValue: '{config.limit ?? ""}' } },
      { tag: "input", attrs: { name: '"autoplay_ms"', type: '"number"', min: "{1000}", max: "{60000}", step: "{500}", defaultValue: "{config.autoplayMs}" } },
    ] },
    { file: "ProjectsHubListingModuleEditor", controls: [
      { tag: "input", attrs: { name: '"page_size"', type: '"number"', min: "{1}", max: "{48}", defaultValue: "{config.pageSize}" } },
    ] },
  ];
  for (const { file, controls } of cases) {
    const source = read(`src/components/admin/page-blocks/editors/${file}.tsx`);
    assert.ok(hasNativeAdminFields(source, controls), `${file} uses the canonical Field with the native controls and bounds`);
    const bypass = source.replace(/<(\/?)AdminFormField\b/gu, "<$1ParallelField");
    assert.notEqual(bypass, source);
    assert.ok(!hasNativeAdminFields(bypass, controls), `${file} rejects bypassing the canonical Field`);
  }
  check("Batch 02 Cards and Projects leaf Fields delegate to the shared owner while retaining their native values and numeric bounds", true);
}

function aboutIntroBeatFields(): NativeAdminFieldBinding[] {
  return [
    { tag: "input", attrs: { name: '{`beat_${index}_num`}', defaultValue: '{beat.num ?? ""}', placeholder: '{String(index + 1).padStart(2, "0")}' }, field: { label: '"الرقم / الشارة"', labelClassName: undefined } },
    { tag: "input", attrs: { name: '{`beat_${index}_title`}', defaultValue: '{beat.title ?? ""}' }, field: { label: '"العنوان"', labelClassName: undefined } },
    { tag: "textarea", attrs: { name: '{`beat_${index}_text`}', defaultValue: '{beat.text ?? ""}', rows: "{3}" }, field: { label: '"الوصف"', labelClassName: undefined } },
  ];
}

function verifyBatch03FieldAdoption() {
  const cases: { file: string; controls: NativeAdminFieldBinding[] }[] = [
    { file: "AboutIntroModuleEditor", controls: aboutIntroBeatFields() },
    { file: "AboutIntroSingleImageModuleEditor", controls: aboutIntroBeatFields() },
    { file: "AboutCtaModuleEditor", controls: [
      { tag: "input", attrs: { name: '"button_label"', defaultValue: '{config.button?.label ?? ""}' }, field: { label: "{fieldLabels.buttonLabel}" } },
      { tag: "input", attrs: { name: '"note"', defaultValue: '{config.note ?? ""}' }, field: { label: "{fieldLabels.note}" } },
      { tag: "input", attrs: { name: '{`contact_${index}_label`}', value: "{row.label}", onChange: "{(event) => updateRow(row.uid, { label: event.target.value })}" }, field: { label: "{fieldLabels.contactLabel}" } },
      { tag: "input", attrs: { name: '{`contact_${index}_value`}', value: "{row.value}", onChange: "{(event) => updateRow(row.uid, { value: event.target.value })}" }, field: { label: "{fieldLabels.contactValue}" } },
      { tag: "input", attrs: { name: '{`contact_${index}_secondary_value`}', value: "{row.secondaryValue}", onChange: "{(event) => updateRow(row.uid, { secondaryValue: event.target.value })}" }, field: { label: '"رقم واتساب الثاني — اختياري"' } },
    ] },
    { file: "VisionGoalsModuleEditor", controls: ["vision", "goals"].flatMap(section => [
      { tag: "input", attrs: { name: `"${section}_title"`, defaultValue: `{config.${section}?.title ?? ""}` }, field: { labelClassName: "{adminFormLabelClassName()}" } },
      { tag: "input", attrs: { name: `{\`${section}_item_\${index}_title\`}`, defaultValue: '{item.title ?? ""}' }, field: { label: '"العنوان"' } },
      { tag: "textarea", attrs: { name: `{\`${section}_item_\${index}_text\`}`, defaultValue: '{item.text ?? ""}', rows: "{3}" }, field: { label: '"الوصف المختصر"' } },
    ] as NativeAdminFieldBinding[]) },
    { file: "AboutPrinciplesModuleEditor", controls: [
      { tag: "input", attrs: { value: '{item.title ?? ""}', onChange: "{(event) => updateItem(index, { title: event.target.value })}" }, field: { label: '{isHomeTrust ? "عنوان البطاقة" : "عنوان العنصر"}' } },
      { tag: "textarea", attrs: { value: '{item.description ?? ""}', rows: "{3}", onChange: "{(event) => updateItem(index, { description: event.target.value })}" }, field: { label: '{isHomeTrust ? "وصف البطاقة" : "وصف العنصر"}' } },
    ] },
    { file: "HomeProjectsPlacementEditor", controls: [
      { tag: "input", attrs: { name: '"projects_limit"', type: '"number"', min: "{1}", defaultValue: '{config.projectsLimit ?? ""}', dir: '"ltr"' }, field: { layout: '"inline-compact-control"', labelClassName: "{adminFormLabelClassName()}" } },
      { tag: "input", attrs: { name: '"card_cta_label"', defaultValue: '{config.cardCtaLabel ?? "استكشف المشروع"}' }, field: { layout: '"inline"', labelClassName: "{adminFormLabelClassName()}" } },
      { tag: "input", attrs: { name: '"footer_cta_label"', defaultValue: '{config.footerCta?.label ?? ""}' }, field: { layout: '"inline"', label: '"نص الزر"' } },
    ] },
    { file: "ProjectsHubMapModuleEditor", controls: [
      { tag: "input", attrs: { name: '{`pin_${index}_code`}', value: "{pin.code}", dir: '"ltr"' }, field: { label: '"كود المشروع"' } },
      { tag: "input", attrs: { name: '{`pin_${index}_district`}', value: "{pin.district}" }, field: { label: '"المنطقة / الحي"' } },
      { tag: "input", attrs: { name: '{`pin_${index}_right`}', value: "{pin.right}", dir: '"ltr"', placeholder: '"20%"' }, field: { label: '"Right %"' } },
      { tag: "input", attrs: { name: '{`pin_${index}_top`}', value: "{pin.top}", dir: '"ltr"', placeholder: '"50%"' }, field: { label: '"Top %"' } },
    ] },
  ];
  for (const { file, controls } of cases) {
    const source = read(`src/components/admin/page-blocks/editors/${file}.tsx`);
    assert.ok(hasNativeAdminFields(source, controls), `${file} adopts the canonical Field around its existing native values`);
    const bypass = source.replace(/<(\/?)AdminFormField\b/gu, "<$1ParallelField");
    assert.notEqual(bypass, source);
    assert.ok(!hasNativeAdminFields(bypass, controls), `${file} rejects bypassing the canonical Field`);
  }
  const principles = read("src/components/admin/page-blocks/editors/AboutPrinciplesModuleEditor.tsx");
  for (const key of ["title", "description"]) {
    const ast = pageCompositionAst(principles);
    assert.equal(ast.owned("input").filter(input => ast.attr(input, "name") === `{\`principle_\${index}_${key}\`}` &&
      ast.attr(input, "type") === '"hidden"' && ast.attr(input, "value") === `{item.${key} ?? ""}`).length, 1);
  }
  check("Batch 03 adopts canonical Fields across seven editors while preserving controlled, default and hidden native values and rejecting parallel Fields", true);
}

function hasBlockEditorPresentation(source: string) {
  const ast = pageCompositionAst(source), { owned, attr, inside } = ast;
  const forms = [...owned("form"), ...owned("AdminFormRuntime")];
  const identities = owned("ModuleEditorIdentitySection"), tabs = owned("ModuleEditorTabs"), saves = owned("ModuleEditorSaveArea");
  if (forms.length !== 1 || !identities.length || !tabs.length || !saves.length ||
    ![...identities, ...tabs, ...saves].every(node => attr(node, "presentation") === undefined) ||
    !["ModuleEditorIdentitySection", "ModuleEditorTabs", "ModuleEditorSaveArea"].every(name => ast.canonical(name, "/ModuleEditorPresentation"))) return false;
  const mountedInside = (child: ts.Node, parent: ts.Node) => {
    if (inside(child, parent)) return true;
    let declaration: ts.VariableDeclaration | undefined;
    for (let node: ts.Node | undefined = child.parent; node; node = node.parent) if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) { declaration = node; break; }
    let value = declaration?.initializer;
    while (value && ts.isParenthesizedExpression(value)) value = value.expression;
    if (!value || ![ts.SyntaxKind.JsxElement, ts.SyntaxKind.JsxSelfClosingElement, ts.SyntaxKind.JsxFragment].includes(value.kind)) return false;
    let mounted = false;
    const visit = (node: ts.Node) => { if (ts.isJsxExpression(node) && node.expression?.getText(ast.tree) === declaration!.name.getText(ast.tree) && inside(node, parent)) mounted = true; ts.forEachChild(node, visit); };
    visit(parent); return mounted;
  };
  const stack = owned("div").find(node => attr(node, "className")?.includes("ADMIN_FORM_STACK_CLASS_NAME") &&
    inside(node, forms[0]!.parent) && [...identities, ...tabs, ...saves].every(child => mountedInside(child, node.parent)));
  return Boolean(stack) && saves.every(save => ![...owned("AdminCard"), ...owned("AdminFormSection"), ...owned("ModuleEditorSection")].some(panel => inside(save, panel.parent))) &&
    (owned("AdminFormRuntime").length === 1 || owned("AdminFormPendingFields").length === 1);
}

async function registeredBlockEditorConsumers() {
  const { PAGE_MODULE_KINDS } = await jiti.import<typeof import("../src/lib/page-blocks/types.ts")>("../src/lib/page-blocks/types.ts");
  return PAGE_MODULE_KINDS.map(kind => {
    const route = `src/app/admin/pages-blocks/blocks/${kind}/[id]/page.tsx`, ast = pageCompositionAst(read(route));
    const binding = ast.tree.statements.find((node): node is ts.ImportDeclaration => ts.isImportDeclaration(node) &&
      Boolean(node.importClause?.name && /(?:ModuleEditClient|HeroEditClient)$/u.test(node.importClause.name.text)));
    assert.ok(binding && ts.isStringLiteral(binding.moduleSpecifier), `Registered ${kind} route retains its actual editor owner`);
    return { kind, path: resolve(ROOT, dirname(route), binding.moduleSpecifier.text + ".tsx"), source: readFileSync(resolve(ROOT, dirname(route), binding.moduleSpecifier.text + ".tsx"), "utf8") };
  });
}

function hasNestedBlockFieldPresentation(source: string) {
  const ast = pageCompositionAst(source);
  const native = ast.nodes.filter(node => /^(?:input|select|textarea)$/u.test(node.tagName.getText(ast.tree)) && ast.attr(node, "type") !== '"hidden"');
  return native.every(node => {
    for (let parent: ts.Node | undefined = node.parent; parent; parent = parent.parent) {
      if (!ts.isJsxElement(parent)) continue;
      const name = parent.openingElement.tagName.getText(ast.tree);
      if (name === "label") return false;
      if (name === "AdminFormField") return ast.canonical(name, "/ui");
      if (name === "ModuleEditorVisibilityAlignRow") return ast.canonical(name, "/ModuleEditorPresentation");
    }
    return false;
  }) && ast.owned("AdminFormListboxSelect").every(node => ast.canonical("AdminFormListboxSelect", "/ui") &&
    Boolean(ast.attr(node, "label")) && !ast.attr(node, "label")!.includes("AdminFormControlHeader"));
}

function hasCtaNestedPanelPresentation(source: string) {
  const ast = pageCompositionAst(source);
  if (!hasNestedBlockFieldPresentation(source) || !ast.canonical("ModuleEditorSection", "/ModuleEditorPresentation")) return false;
  const backgroundStyle = ast.owned("AdminFormListboxSelect").find(node => ast.attr(node, "name") === '"background_style"');
  if (!backgroundStyle || !ast.canonical("AdminFormListboxSelect", "/ui") || ast.attr(backgroundStyle, "controlSize") !== '"compact"' ||
    ast.attr(backgroundStyle, "labelClassName") !== "{adminFormLabelClassName()}" || !ast.canonical("adminFormLabelClassName", "/admin-ui-styles")) return false;
  return ["primary_cta", "secondary_cta"].every(prefix => {
    const field = ast.owned("input").find(node => ast.attr(node, "name") === `"${prefix}_label"`);
    const link = ast.owned("AdminLinkField").find(node => ast.attr(node, "prefix") === `"${prefix}"`);
    if (!field || !link || ast.attr(link, "controlSize") !== '"compact"' || ast.attr(link, "anchorLayout") !== '"inline"') return false;
    const panel = ast.owned("ModuleEditorSection").find(node => ast.inside(field, node.parent) && ast.inside(link, node.parent));
    return Boolean(panel && ast.attr(panel, "title") && !ast.attr(panel, "header") &&
      ast.owned("AdminFormField").some(node => ast.inside(field, node.parent) && ast.inside(node, panel.parent) &&
        ast.attr(node, "label") === "{null}" && ast.attr(field, "aria-label") === `{MODULE_EDITOR_TERMINOLOGY.${prefix === "primary_cta" ? "primaryButtonText" : "secondaryButtonText"}.labelAr}`));
  });
}

async function verifyOwnerReviewContentDescendants() {
  const hasAttribute = (node: ts.JsxOpeningLikeElement, name: string) => node.attributes.properties.some(attribute => ts.isJsxAttribute(attribute) && attribute.name.getText() === name);
  const intro = read("src/components/admin/page-blocks/editors/AboutIntroModuleEditor.tsx");
  const hasNamedSlotMedia = (source: string) => {
    const ast = pageCompositionAst(source);
    const slots = ast.tree.statements.find(node => node.getText(ast.tree).includes("const aboutImageFields"));
    const fields = ast.owned("AdminMediaImageField").filter(node => slots && ast.inside(node, slots) && ast.attr(node, "name") === '{"image_" + slot.key}');
    return ast.canonical("AdminMediaImageField", "/media/AdminMediaImageField") && fields.length === 1 && fields.every(node => ast.attr(node, "altName") === '{"image_" + slot.key + "_alt"}' &&
      ast.attr(node, "defaultValue") === '{images[slot.key] ?? ""}' && ast.attr(node, "defaultAlt") === '{images[slot.altKey] ?? ""}' &&
      ast.attr(node, "variant") === '"card"' && ast.attr(node, "dimensionsPresentation") === '"disclosure"' &&
      ast.attr(node, "metadataPresentation") === '"panel"' && hasAttribute(node, "showAltCounter") &&
      ast.attr(node, "showGuidance") !== "{false}" && ast.attr(node, "enablePreview") !== "{false}" &&
      !ast.attr(node, "captionName")) && ["main", "secondary", "accent"].every(key => source.includes(`key: "${key}"`)) &&
      !ast.owned("AdminMediaGalleryField").length;
  };
  check("About Intro and its variant copies keep three named image/Alt slots with shared dimension disclosures/metadata and existing preview/actions; array-only ordering/caption is not invented", hasNamedSlotMedia(intro) &&
    !hasNamedSlotMedia(intro.replace('dimensionsPresentation="disclosure"', 'dimensionsPresentation="default"')) &&
    !hasNamedSlotMedia(intro.replace('altName={"image_" + slot.key + "_alt"}', 'altName="detached_alt"')) &&
    !hasNamedSlotMedia(intro.replace('metadataPresentation="panel"', 'metadataPresentation="default"')));

  const vision = read("src/components/admin/page-blocks/editors/VisionGoalsModuleEditor.tsx");
  const hasBoundedVisionComposition = (source: string) => {
    const ast = pageCompositionAst(source), editors = ast.owned("AdminRichTextEditor");
    const row = ast.owned("ModuleEditorVisibilityAlignRow").find(node => ast.attr(node, "showName") === '"show_intro"');
    return ast.canonical("AdminRichTextEditor", "/AdminRichTextEditor") && ast.canonical("ModuleEditorVisibilityAlignRow", "/ModuleEditorPresentation") && editors.length === 1 && row && ast.inside(editors[0]!, row.parent) &&
      ast.attr(editors[0]!, "name") === '"intro"' && ast.attr(editors[0]!, "maxHeight") === "{360}" &&
      !ast.attr(editors[0]!, "minHeight") && ast.attr(editors[0]!, "storageFormat") === '"markdown"' &&
      ast.attr(editors[0]!, "toolbarMode") === '"full"' && hasAttribute(editors[0]!, "enableArticleStructure") &&
      hasAttribute(editors[0]!, "enableTextAlign") && ast.attr(row, "boldName") === '"intro_bold"' &&
      ast.attr(row, "alignmentName") === '"intro_alignment"' && ast.attr(row, "boldDefault") === "{introFormat.bold}" &&
      ast.attr(row, "alignmentDefault") === "{introFormat.alignment}" && ast.attr(row, "showDefault") === "{introFormat.visible}" &&
      !ast.owned("AdminTextFormatControls").length && !ast.owned("input").some(node => ['"intro_bold"', '"intro_alignment"'].includes(ast.attr(node, "name") ?? ""));
  };
  check("Vision Goals uses the shared bounded editor viewport and a single canonical whole-module control row while retaining Markdown/selection formatting and native formatting defaults", hasBoundedVisionComposition(vision) &&
    !hasBoundedVisionComposition(vision.replace("maxHeight={360}", "minHeight={620}")) &&
    !hasBoundedVisionComposition(vision.replace('boldName="intro_bold"', 'boldName="detached_bold"')) &&
    !hasBoundedVisionComposition(vision.replace('alignmentName="intro_alignment"', 'alignmentName="detached_alignment"')));
  const [{ default: Card }, { AdminFormControlHeader: Header }, { default: Switch }, { default: Format }, { TrashIcon }, { default: Button }] = await Promise.all([
    jiti.import<typeof import("../src/components/admin/ui/AdminCard.tsx")>("../src/components/admin/ui/AdminCard.tsx"),
    jiti.import<typeof import("../src/components/admin/ui/AdminForm.tsx")>("../src/components/admin/ui/AdminForm.tsx"),
    jiti.import<typeof import("../src/components/admin/ui/AdminFormSwitch.tsx")>("../src/components/admin/ui/AdminFormSwitch.tsx"),
    jiti.import<typeof import("../src/components/admin/ui/AdminTextFormatControls.tsx")>("../src/components/admin/ui/AdminTextFormatControls.tsx"),
    jiti.import<typeof import("../src/components/admin/AdminRowActions.tsx")>("../src/components/admin/AdminRowActions.tsx"),
    jiti.import<typeof import("../src/components/admin/ui/AdminActionButton.tsx")>("../src/components/admin/ui/AdminActionButton.tsx"),
  ]);
  const ownerTree = pageCompositionAst(read("src/components/admin/page-blocks/ModuleEditorPresentation.tsx"));
  const ownerRow = ownerTree.tree.statements.find((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === "ModuleEditorVisibilityAlignRow");
  assert.ok(ownerRow);
  const rowExports: Partial<typeof import("../src/components/admin/page-blocks/ModuleEditorPresentation.tsx")> = {};
  new Function("React", "exports", "useState", "AdminCard", "AdminFormControlHeader", "AdminFormSwitch", "AdminTextFormatControls", "useOptionalAdminFormRuntime", ts.transpileModule(ownerRow.getText(ownerTree.tree), { compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText)({ createElement, Fragment }, rowExports, useState, Card, Header, Switch, Format, () => null);
  const ModuleEditorVisibilityAlignRow = rowExports.ModuleEditorVisibilityAlignRow;
  assert.ok(ModuleEditorVisibilityAlignRow);
  for (const visible of [true, false]) for (const bold of [true, false]) for (const alignment of ["right", "center", "left", "justify"] as const) {
    const html = renderToStaticMarkup(createElement(ModuleEditorVisibilityAlignRow, { label: "المحتوى الطويل", showName: "show_intro", showDefault: visible, boldName: "intro_bold", boldDefault: bold, alignmentName: "intro_alignment", alignmentDefault: alignment }, createElement("input", { type: "hidden", name: "intro", value: "المحتوى الأصلي" })));
    const dom = pageCompositionAst(`<main>${html}</main>`);
    for (const [name, value] of [["show_intro", String(visible)], ["intro_bold", String(bold)], ["intro_alignment", alignment], ["intro", "المحتوى الأصلي"]]) {
      const inputs = dom.owned("input").filter(node => dom.attr(node, "name") === `"${name}"`);
      assert.equal(inputs.length, 1, `${name} remains submitted once`);
      assert.equal(dom.attr(inputs[0]!, "value"), `"${value}"`);
    }
  }
  check("Actual shared whole-module row SSR preserves every existing visibility/bold/alignment value including legacy justify without duplicate native projections", true);

  for (const [file, handler, collection] of [
    ["src/components/admin/page-blocks/editors/AboutPrinciplesModuleEditor.tsx", "removeItem", "items"],
    ["src/components/admin/page-blocks/editors/ProjectsHubMapModuleEditor.tsx", "removePin", "pins"],
  ]) {
    const source = read(file);
    const hasCanonicalDelete = (candidate: string) => {
      const ast = pageCompositionAst(candidate);
      const button = ast.owned("AdminActionButton").find(node => ast.attr(node, "onClick") === `{() => ${handler}(index)}`);
      return ast.canonical("TrashIcon", "/AdminRowActions") && button && ast.attr(button, "type") === '"button"' && ast.attr(button, "variant") === '"danger"' && ast.attr(button, "size") === '"icon"' &&
        ast.attr(button, "disabled") === `{${collection}.length <= 1}` && ast.attr(button, "title") === ast.attr(button, "aria-label") &&
        Boolean(ast.attr(button, "aria-label")?.includes("index + 1")) && ast.owned("TrashIcon").some(node => ast.inside(node, button.parent));
    };
    assert.ok(hasCanonicalDelete(source) && !hasCanonicalDelete(source.replace('<TrashIcon className="size-5" />', 'حذف')) &&
      !hasCanonicalDelete(source.replace(`disabled={${collection}.length <= 1}`, "disabled={false}")));
    const ast = pageCompositionAst(source), opening = ast.owned("AdminActionButton").find(node => ast.attr(node, "onClick") === `{() => ${handler}(index)}`)!;
    const render = new Function("React", "AdminActionButton", "TrashIcon", collection, handler, "index", ts.transpileModule(`return ${opening.parent.getText(ast.tree)};`, { compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 } }).outputText) as (...args: unknown[]) => React.ReactElement<React.ComponentProps<typeof Button>>;
    const removed: number[] = [];
    for (const count of [1, 3]) {
      const element = render({ createElement }, Button, TrashIcon, Array.from({ length: count }), (index: number) => removed.push(index), 0);
      const html = renderToStaticMarkup(element);
      assert.equal(html.includes('disabled=""'), count === 1);
      assert.ok(html.includes('<svg') && html.includes('aria-label="حذف'));
      if (count > 1) element.props.onClick?.({} as React.MouseEvent<HTMLButtonElement>);
    }
    assert.deepEqual(removed, [0]);
    check(`${file} actual delete action delegates to canonical Trash/button with accessible identity, minimum-item boundary and unchanged removal callback`, true);
  }
}

async function verifyOwnerReviewGridAndFooter() {
  const files = [
    "src/app/admin/pages-blocks/blocks/BlockTemplateSummaryListClient.tsx",
    "src/app/admin/pages-blocks/blocks/content/ContentBlocksTableClient.tsx",
    "src/app/admin/pages-blocks/blocks/hero/HeroManagerClient.tsx",
    "src/components/admin/page-blocks/BlockModuleManagerClient.tsx",
    "src/app/admin/pages-blocks/menus/MenusTableClient.tsx",
    "src/app/admin/pages-blocks/footer/FooterLinksDataGrid.tsx",
    "src/app/admin/pages-blocks/footer/FooterMenuPreviewDataGrid.tsx",
  ];
  const usesFixedGridScroll = (source: string) => {
    const ast = pageCompositionAst(source);
    const rows = [...ast.owned("AdminDataGridHeader"), ...ast.owned("AdminDataGridRow")];
    return rows.length >= 2 && rows.every(node => node.attributes.properties.some(property => ts.isJsxAttribute(property) && property.name.getText(ast.tree) === "horizontalScroll" && (!property.initializer || property.initializer.getText(ast.tree) === "{true}"))) &&
      ast.owned("AdminDataGrid").length > 0;
  };
  check("Every affected fixed-track Page Blocks/Footer collection adopts the existing scroll geometry for both Header and Rows; header-only adoption fails", files.every(path => {
    const source = read(path);
    const ast = pageCompositionAst(source), row = ast.owned("AdminDataGridRow")[0]!;
    const port = row.attributes.properties.find(property => ts.isJsxAttribute(property) && property.name.getText(ast.tree) === "horizontalScroll");
    if (!port) return false;
    const headerOnly = source.slice(0, port.getStart(ast.tree)) + source.slice(port.end);
    return usesFixedGridScroll(source) && !usesFixedGridScroll(headerOnly);
  }));
  const grid = await jiti.import<typeof import("../src/components/admin/ui/AdminDataGrid.tsx")>("../src/components/admin/ui/AdminDataGrid.tsx");
  const renderGridProbe = new Function("React", "grid", ts.transpileModule(`return function GridProbe() {
    return <div dir="rtl"><grid.AdminDataGrid scrollLabel="جدول الاختبار">
      <grid.AdminDataGridHeader columns="320px 160px 96px 198px" horizontalScroll><grid.AdminDataGridPrimaryCell>العنوان</grid.AdminDataGridPrimaryCell></grid.AdminDataGridHeader>
      <grid.AdminDataGridRow columns="320px 160px 96px 198px" horizontalScroll><grid.AdminDataGridPrimaryCell>عنوان طويل</grid.AdminDataGridPrimaryCell></grid.AdminDataGridRow>
    </grid.AdminDataGrid></div>;
  }`, { compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 } }).outputText)({ createElement }, grid) as () => ReactNode;
  const markup = renderToStaticMarkup(createElement(renderGridProbe));
  const trackStyle = 'grid-template-columns:320px 160px 96px 198px';
  const preservesGrid = (value: string) => {
    const region = value.match(/<div[^>]*data-admin-data-grid-scroll=""[^>]*>/u)?.[0] ?? "";
    const fixedTracks = [...value.matchAll(/<(?:div|article)\b[^>]*data-admin-grid-(?:header|row)=""[^>]*>/gu)].map(match => match[0]);
    return ['dir="rtl"', 'role="region"', 'aria-label="جدول الاختبار"', 'tabindex="0"', 'overflow-x-auto'].every(attribute => region.includes(attribute)) &&
      fixedTracks.length === 2 && fixedTracks.every(track => track.includes(trackStyle) && track.includes("w-full min-w-min") && !track.includes("max-xl:hidden"));
  };
  check("Actual shared Grid renders accessible RTL scrolling and matching fixed Header/Row tracks", preservesGrid(markup) &&
    !preservesGrid(markup.replace(trackStyle, "grid-template-columns:10px")) &&
    !preservesGrid(markup.replace("w-full min-w-min", "max-xl:hidden")) &&
    !preservesGrid(markup.replace("overflow-x-auto", "overflow-x-hidden")));
  check("Footer manual and read-only menu tables retain canonical Primary/Center/Status/Actions cells", files.slice(-2).every(path => {
    const ast = pageCompositionAst(read(path));
    return ["AdminDataGridPrimaryCell", "AdminDataGridCenterCell", "AdminDataGridStatusCell", "AdminDataGridActionsCell", "AdminDataGridActionsHeaderCell"].every(name => ast.owned(name).length > 0);
  }));
  verifyOwnerReviewFooterFields();
}

function verifyOwnerReviewFooterFields() {
  const footerFiles = [
    "src/app/admin/pages-blocks/footer/FooterBuilderClient.tsx",
    "src/app/admin/pages-blocks/footer/FooterBuilderEditors.tsx",
    "src/app/admin/pages-blocks/footer/FooterSlotConfigFields.tsx",
    "src/app/admin/pages-blocks/footer/FooterSlotEditorCard.tsx",
  ];
  check("Footer actual descendant fields and existing semantic Sections use canonical owners without raw label or two-column CSS substitutes", footerFiles.every(file => {
    const source = read(file), ast = pageCompositionAst(source);
    const fields = ast.owned("AdminFormField"), controls = [...ast.owned("input"), ...ast.owned("textarea"), ...ast.owned("AdminListboxSelect")];
    return controls.every(control => fields.some(field => ast.inside(control, field.parent))) && ast.owned("label").length === 0 && !source.includes("ADMIN_FORM.gridTwoCol") &&
      ast.owned("AdminFormSection").length > 0 && (!file.endsWith("/FooterBuilderClient.tsx") || ast.owned("AdminModuleTabs").length > 0);
  }));
}

async function verifyOwnerReviewFinalAdoption() {
  const [{ fieldClassName }, { adminFormFieldClassName }] = await Promise.all([
    jiti.import<typeof import("../src/lib/page-blocks/admin-utils.ts")>("../src/lib/page-blocks/admin-utils.ts"),
    jiti.import<typeof import("../src/lib/admin/admin-ui-styles.ts")>("../src/lib/admin/admin-ui-styles.ts"),
  ]);
  const helper = read("src/lib/page-blocks/admin-utils.ts");
  const delegatesFieldGeometry = (source: string) => {
    const ast = pageCompositionAst(source);
    return ast.canonical("adminFormFieldClassName", "/admin/admin-ui-styles") && ast.tree.statements.some(node =>
      ts.isFunctionDeclaration(node) && node.name?.text === "fieldClassName" &&
      node.body?.statements.length === 1 && ts.isReturnStatement(node.body.statements[0]!) &&
      node.parameters.length === 2 && node.parameters[1]?.name.getText(ast.tree) === "controlSize" &&
      node.parameters[1]?.initializer?.getText(ast.tree) === '"compact"' &&
      node.body.statements[0].expression?.getText(ast.tree) === "adminFormFieldClassName(extra, controlSize)");
  };
  check("Page Blocks field helper delegates actual defaults and specialized extras to the canonical Form owner; duplicate geometry fails", delegatesFieldGeometry(helper) &&
    ["", "resize-y leading-7", "h-[72px] resize-none"].every(extra => fieldClassName(extra) === adminFormFieldClassName(extra, "compact") && fieldClassName(extra, "default") === adminFormFieldClassName(extra, "default")) &&
    !delegatesFieldGeometry(helper.replace('controlSize: AdminFormControlSize = "compact"', 'controlSize: AdminFormControlSize = "default"')) &&
    !delegatesFieldGeometry(helper.replace("adminFormFieldClassName(extra, controlSize)", 'adminFormFieldClassName(extra)')) &&
    !delegatesFieldGeometry(helper.replace("return adminFormFieldClassName(extra, controlSize);", 'return "local py-3 " + extra;')));
  await verifyPageBlocksScalarDefaults();

  const featured = read("src/components/admin/page-blocks/FeaturedModuleEditClient.tsx");
  const styleGrid = /(<AdminFormGrid\b[^>]*)(>\s*\{variantControls\})/u;
  const plainStyle = featured.replace(styleGrid, (_, props: string, children: string) => props.replace('presentation="aligned-fields"', 'presentation="plain"') + children);
  const unframedStyle = featured.replace(styleGrid, (_, props: string, children: string) => props.replace(/\sfieldContainers(?:=\{true\})?/u, "") + children);
  check("Featured style-dependent count and three native switches use shared framed fields in one Section; fixed count and false bindings survive", hasSelectedStyleComposition(featured) &&
    plainStyle !== featured && !hasSelectedStyleComposition(plainStyle) &&
    unframedStyle !== featured && !hasSelectedStyleComposition(unframedStyle) &&
    !hasSelectedStyleComposition(featured.replaceAll("embedded", "surface")) &&
    !hasSelectedStyleComposition(featured.replace('{adminFormFieldClassName(ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME, "compact")}', '{fieldClassName("h-9 w-14")}')) &&
    !hasSelectedStyleComposition(featured.replace('ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME, "compact"', 'ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME, "default"')) &&
    !hasSelectedStyleComposition(featured.replace('labelClassName={adminFormLabelClassName()}', '')));

  const projectHero = read("src/components/admin/page-blocks/editors/ProjectsHubHeroModuleEditor.tsx");
  check("Content Projects Hero actual Select and number row uses three packed canonical fields and a separate full-width empty-state", hasProjectHeroFields(projectHero) &&
    !hasProjectHeroFields(projectHero.replace('name="project_type"', 'name="detached_type"')) &&
    !hasProjectHeroFields(projectHero.replace("span={4}", "span={8}")));

  verifyGenericCollectionReferenceControls();

  const breadcrumb = read("src/components/admin/page-blocks/BreadcrumbModuleEditClient.tsx");
  check("Breadcrumb mixed Select/Input/Switch are actual direct aligned-grid fields; opaque per-field cards cannot masquerade as alignment", alignedBreadcrumb(breadcrumb) &&
    !alignedBreadcrumb(breadcrumb.replace('presentation="aligned-fields"', 'presentation="plain"')) &&
    !alignedBreadcrumb(breadcrumb.replace(/\sfieldContainers\b/u, '')) &&
    !alignedBreadcrumb(breadcrumb.replace('inlineControlWidth="intrinsic"', '')) &&
    !alignedBreadcrumb(breadcrumb.replace('sizing="content"', 'sizing="full"')) &&
    !alignedBreadcrumb(breadcrumb.replace('controlSize="compact"', 'controlSize="default"')) &&
    !alignedBreadcrumb(breadcrumb.replace('labelClassName={adminFormLabelClassName()}', '')) &&
    !alignedBreadcrumb(breadcrumb.replace('name="source"', 'name="detached_source"')));
  const feed = pageCompositionAst(read("src/components/admin/page-blocks/FeedModuleFilterFields.tsx"));
  check("Feed filter descendants use two canonical functional Sections while native category and series controls remain at their existing owners", feed.owned("ModuleEditorSection").length === 2 &&
    feed.owned("AdminModuleSectionHeader").length === 2 && feed.owned("AdminFormControlHeader").length === 0 &&
    feed.owned("AdminFormSwitch").some(node => feed.attr(node, "name") === '"category_slugs"') &&
    feed.owned("AdminCheckbox").some(node => feed.attr(node, "name") === '"series_slugs"'));
  const heroCta = read("src/app/admin/pages-blocks/blocks/hero/[id]/HeroCtaFields.tsx");
  check("Hero CTA actual descendant button groups require visible Fields and Section ownership; canonical Hero shell cannot hide the same CTA gap", hasHeroCtaDescendants(heroCta) &&
    !hasHeroCtaDescendants(heroCta.replaceAll("ModuleEditorSection", "UnadoptedSection")) &&
    !hasHeroCtaDescendants(heroCta.replaceAll("AdminFormField", "UnadoptedField")));
  await verifyOwnerReviewGridAndFooter();
}

async function verifyPageBlocksScalarDefaults() {
  const consumers = await registeredBlockEditorConsumers();
  const withinConsumer = (path: string) => /src\/(?:components\/admin\/page-blocks|app\/admin\/pages-blocks\/blocks)\//u.test(path.replaceAll("\\", "/"));
  const queue = consumers.map(consumer => consumer.path), visited = new Set<string>(), boundaries = new Set<string>();
  while (queue.length) {
    const file = queue.shift()!;
    if (visited.has(file)) continue;
    visited.add(file);
    const ast = pageCompositionAst(readFileSync(file, "utf8"));
    for (const declaration of ast.tree.statements.filter(ts.isImportDeclaration)) {
      if (declaration.importClause?.isTypeOnly || !ts.isStringLiteral(declaration.moduleSpecifier) || !declaration.moduleSpecifier.text.startsWith(".")) continue;
      const path = resolve(dirname(file), declaration.moduleSpecifier.text);
      const dependency = [path + ".tsx", path + ".ts", resolve(path, "index.tsx"), resolve(path, "index.ts")].find(existsSync);
      if (!dependency) continue;
      if (withinConsumer(dependency)) queue.push(dependency); else boundaries.add(relative(ROOT, dependency).replaceAll("\\", "/"));
    }
  }
  const graph = collectExecutableSourceGraph({ root: ROOT, entrySourceFiles: consumers.map(consumer => relative(ROOT, consumer.path).replaceAll("\\", "/")), traversalBoundarySourceFiles: [...boundaries], symbolAware: true });
  let scalarCount = 0, multilineCount = 0, consumerCount = 0;
  const inspect = (source: string) => {
    const ast = pageCompositionAst(source);
    if (!ast.canonical("fieldClassName", "/page-blocks/admin-utils")) return { scalar: 0, multiline: 0, first: undefined as ts.CallExpression | undefined };
    let scalar = 0, multiline = 0, first: ts.CallExpression | undefined;
    for (const control of [...ast.owned("input"), ...ast.owned("textarea")]) {
      if (ast.attr(control, "type") === '"hidden"') continue;
      const attr = control.attributes.properties.find((property): property is ts.JsxAttribute => ts.isJsxAttribute(property) && property.name.getText(ast.tree) === "className");
      if (!attr?.initializer) continue;
      const calls: ts.CallExpression[] = [];
      const visit = (node: ts.Node) => { if (ts.isCallExpression(node) && node.expression.getText(ast.tree) === "fieldClassName") calls.push(node); ts.forEachChild(node, visit); };
      visit(attr.initializer);
      for (const call of calls) {
        if (control.tagName.getText(ast.tree) === "textarea") {
          assert.equal(call.arguments[1]?.getText(ast.tree), '"default"', "True multiline controls retain their explicit functional size contract");
          multiline++;
        } else {
          assert.ok(call.arguments[1] === undefined, "Ordinary Page Blocks native inputs inherit the canonical compact adapter");
          assert.doesNotMatch(call.arguments[0]?.getText(ast.tree) ?? "", /(?:^|[\s"'])(?:min-)?h-(?:10|11|\[44px\])(?:[\s"']|$)/u, "Ordinary inputs cannot restore a local40/44px override");
          scalar++; first ??= call;
        }
      }
    }
    return { scalar, multiline, first };
  };
  let negativeCount = 0;
  for (const [file, tree] of graph) {
    if (!file.endsWith(".tsx") || !withinConsumer(file)) continue;
    const source = tree.getFullText(), result = inspect(source);
    if (!result.scalar && !result.multiline) continue;
    consumerCount++; scalarCount += result.scalar; multilineCount += result.multiline;
    if (result.first) {
      const call = result.first, before = source.slice(0, call.getStart()), after = source.slice(call.end);
      for (const replacement of ['fieldClassName("h-11")', 'fieldClassName("", "default")']) {
        assert.throws(() => inspect(before + replacement + after)); negativeCount++;
      }
    }
  }
  assert.ok(scalarCount > 0 && multilineCount > 0 && consumerCount > 0 && negativeCount > 0);
  check(`Derived Page Blocks owner graph: ${scalarCount} ordinary native inputs inherit36px across ${consumerCount} consumers; ${multilineCount} true multiline branches retain explicit default and ${negativeCount} local44/default regressions fail`, true);
}

function verifyGenericCollectionReferenceControls() {
  const file = "src/components/admin/page-blocks/CollectionModuleFields.tsx";
  const source = read(file);
  const numberClass = '{adminFormFieldClassName(`${ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME} [color-scheme:dark]`, "compact")}';
  function inspectSource(candidate: string) {
    const ast = pageCompositionAst(candidate);
    assert.ok(ast.canonical("AdminFormListboxSelect", "/ui") && ast.canonical("AdminFormField", "/ui"));
    for (const symbol of ["adminFormFieldClassName", "ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME"]) assert.ok(ast.canonical(symbol, "/admin-ui-styles"), "Generic unit controls delegate their geometry to the shared token owner");
    const choices = ast.owned("AdminFormListboxSelect");
    assert.deepEqual(choices.map(node => ast.attr(node, "name")), ['"collection_layout"', '"items_per_row"', '"collection_card_variant"']);
    for (const choice of choices) {
      assert.equal(ast.attr(choice, "controlSize"), '"compact"');
      assert.equal(ast.attr(choice, "layout"), '"inline"');
      assert.equal(ast.attr(choice, "sizing"), '"content"', "Non-Listing choices measure their actual options instead of cropping the selected caption");
      assert.equal(ast.attr(choice, "inlineControlWidth"), '"intrinsic"');
    }
    const numbers = ast.owned("input").filter(node => ast.attr(node, "type") === '"number"');
    assert.deepEqual(numbers.map(node => ast.attr(node, "name")), ['"item_limit"', '"secondary_item_count"']);
    for (const number of numbers) {
      assert.equal(ast.attr(number, "className"), numberClass, "Generic unit Number retains the shared36px and no-spinner tokens");
      assert.ok(ts.isJsxElement(number.parent) && number.parent.openingElement.tagName.getText(ast.tree) === "span");
      assert.ok(number.parent.getText(ast.tree).includes("<span>عنصر</span>"), "Keep the original unit next to its native Number");
      const field = ast.owned("AdminFormField").find(node => ast.inside(number, node.parent));
      assert.ok(field && ast.attr(field, "layout") === '"inline"', "Composite input+unit slots keep their own field composition without a forced80px scalar width");
      assert.equal(ast.attr(number, "min"), "{1}");
      assert.ok(number.attributes.properties.some(property => ts.isJsxAttribute(property) && property.name.getText(ast.tree) === "required"));
    }
    assert.equal(ast.attr(numbers[0], "max"), "{60}");
    assert.equal(ast.attr(numbers[0], "defaultValue"), "{value}");
    assert.equal(ast.attr(numbers[1], "max"), "{capabilities.maximumSecondaryItems ?? 24}");
    assert.equal(ast.attr(numbers[1], "defaultValue"), "{value.secondaryItemCount}");
  }
  inspectSource(source);
  for (const candidate of [
    source.replace('controlSize="compact"', 'controlSize="default"'),
    source.replace('controlSize="compact"', ''),
    source.replace('sizing="content"', 'sizing="full"'),
    source.replace('inlineControlWidth="intrinsic"', ''),
    source.replaceAll(' [color-scheme:dark]`, "compact")', ' [color-scheme:dark]`, "default")'),
    source.replaceAll('`${ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME} [color-scheme:dark]`', '"[color-scheme:dark]"'),
    source.replace('<span>عنصر</span>', '<span />'),
    source.replace('layout="inline"', 'layout="inline-compact-control"'),
  ]) {
    assert.notEqual(candidate, source);
    assert.throws(() => inspectSource(candidate), assert.AssertionError);
  }
  const { harness } = createFeaturedAndFeedPresentationHarness();
  const generic = harness.load(resolve(ROOT, file), undefined) as typeof import("../src/components/admin/page-blocks/CollectionModuleFields.tsx");
  const contract = harness.load(resolve(ROOT, "src/lib/media-hub-modules/presentation-contract.ts"), undefined) as typeof import("../src/lib/media-hub-modules/presentation-contract.ts");
  const inspectMarkup = (html: string) => {
    const dom = pageCompositionAst(`<main>${html}</main>`);
    const numbers = dom.owned("input").filter(node => dom.attr(node, "type") === '"number"');
    for (const number of numbers) {
      const classes = dom.attr(number, "class") ?? "";
      for (const token of ["h-9 min-h-9", "appearance:textfield", "-webkit-inner-spin-button", "-webkit-outer-spin-button"]) assert.ok(classes.includes(token), "Actual non-Listing unit Number renders compact/no-spinner presentation");
      assert.equal(classes.includes("min-h-11"), false);
      assert.ok(ts.isJsxElement(number.parent) && number.parent.getText(dom.tree).includes(">عنصر</span>"));
    }
    for (const listbox of dom.owned("div").filter(node => dom.attr(node, "data-admin-listbox-sizing") !== undefined)) {
      assert.equal(dom.attr(listbox, "data-admin-listbox-sizing"), '"content"');
      const field = dom.owned("div").find(node => dom.attr(node, "data-admin-form-field") !== undefined && dom.inside(listbox, node.parent));
      assert.ok(field && dom.attr(field, "class")?.includes("admin-inline-field:[--admin-inline-control-flex:0_1_auto]"), "Actual non-Listing choices retain the intrinsic option-width port");
      const trigger = dom.owned("button").find(node => dom.attr(node, "role") === '"combobox"' && dom.inside(node, listbox.parent));
      assert.ok(trigger && dom.attr(trigger, "class")?.includes("flex h-9 cursor-pointer"), "Actual non-Listing choice renders36px");
    }
    const fields = [...dom.owned("input"), ...dom.owned("select")].sort((left, right) => left.pos - right.pos);
    return fields.map(node => ({ tag: node.tagName.getText(dom.tree), bindings: Object.fromEntries(["name", "type", "value", "min", "max", "required", "disabled", "checked"].map(name => [name, dom.attr(node, name)])) }));
  };
  const limitHtml = renderToStaticMarkup(createElement(generic.CollectionItemLimitField, { value: 9 }));
  const limit = inspectMarkup(limitHtml);
  assert.equal(limit.length, 1);
  assert.deepEqual(limit[0].bindings, { name: '"item_limit"', type: '"number"', value: '"9"', min: '"1"', max: '"60"', required: '""', disabled: undefined, checked: undefined });
  const featured = contract.getMediaHubCollectionCapabilities("featured");
  const hierarchyHtml = renderToStaticMarkup(createElement(generic.CollectionContentHierarchyFields, { value: { ...featured.hierarchy.defaults, secondaryItemCount: 3 }, capabilities: featured.hierarchy, mode: "featured-first" }));
  const hierarchy = inspectMarkup(hierarchyHtml);
  assert.deepEqual(hierarchy.map(field => field.bindings.name), ['"content_hierarchy_mode"', '"secondary_item_count"']);
  let states = 0;
  for (const section of ["featured", "site-updates", "videos", "gallery", "press"] as const) {
    const capability = contract.getMediaHubCollectionCapabilities(section);
    for (const layout of capability.view.layouts) {
      const html = renderToStaticMarkup(createElement(generic.CollectionPresentationFields, { hierarchy: capability.hierarchy.defaults, hierarchyCapabilities: capability.hierarchy, view: { ...capability.view.defaults, layout }, viewCapabilities: capability.view, itemLimit: 9, contextLabel: "سياق معزول" }));
      const fields = inspectMarkup(html);
      for (const name of ["collection_layout", "item_limit", "content_hierarchy_mode", "items_per_row", "collection_card_variant", "secondary_item_count"]) assert.ok(fields.some(field => field.bindings.name === JSON.stringify(name)), "Keep every mounted or hidden generic Collection binding");
      states++;
    }
  }
  check(`Non-Listing Collection controls adopt36px with native unit/bounds and layout bindings preserved across ${states} existing capability states;44px, spinner, unit-loss and forced scalar-width regressions fail`, true);
}

function hasCanonicalLinkLabelOwnership(source: string) {
  const ast = pageCompositionAst(source);
  const labels = ast.owned("p").filter(node => ast.attr(node, "className")?.includes("adminFormLabelClassName("));
  const anchors = ast.owned("AdminFormField").filter(node => ast.attr(node, "label") === '"Anchor (اختياري)"');
  const component = ast.tree.statements.find((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === "AdminLinkField");
  const parameter = component?.parameters[0]?.name;
  const layout = parameter && ts.isObjectBindingPattern(parameter) ? parameter.elements.find(node => node.name.getText(ast.tree) === "anchorLayout") : undefined;
  return layout?.initializer?.getText(ast.tree) === '"stack"' && ast.inset("adminFormLabelClassName") && ast.inset("adminFormHintClassName") && labels.length === 1 &&
    ast.owned("span").some(node => node.attributes.properties.some(property => ts.isJsxAttribute(property) && property.name.getText(ast.tree) === "data-admin-form-label-text") && ast.inside(node, labels[0]!.parent)) &&
    ast.canonical("AdminFormField", "/AdminForm") && anchors.length === 1 && ast.attr(anchors[0]!, "layout") === "{anchorLayout}" &&
    ast.owned("input").some(node => ast.inside(node, anchors[0]!.parent) && ast.attr(node, "value") === '{value.anchor ?? ""}' && ast.attr(node, "onChange")?.includes("updateAnchor(event.target.value)"));
}

async function verifyBlockReviewNestedPresentation() {
  const consumers = await registeredBlockEditorConsumers();
  const cta = consumers.find(row => row.kind === "cta")!.source;
  const ctaShape = pageCompositionAst(cta), background = ctaShape.owned("AdminFormListboxSelect").find(node => ctaShape.attr(node, "name") === '"background_style"');
  assert.ok(background);
  const backgroundSource = background.getText(ctaShape.tree);
  check("Registered roots protect actual inner native fields and Listbox labels, including legitimate shared compact text controls", consumers.every(row => hasNestedBlockFieldPresentation(row.source)));
  const mutants = [
    cta.replaceAll("AdminFormField", "UnadoptedField"),
    cta.replaceAll("ModuleEditorSection", "UnadoptedSection"),
    cta.replace('<ModuleEditorSection title="الزر الأساسي"', '<ModuleEditorSection header={<AdminFormControlHeader title="الزر الأساسي" />} title="الزر الأساسي"'),
    cta.replace('controlSize="compact"', 'controlSize="default"'),
    cta.replace(backgroundSource, backgroundSource.replace('controlSize="compact"', 'controlSize="default"')),
    cta.replace('labelClassName={adminFormLabelClassName()}', ''),
  ];
  check("CTA completion requires both actual button Panels/Headers/Fields/links; canonical outer shell alone cannot pass", hasCtaNestedPanelPresentation(cta) &&
    mutants.every(source => source !== cta && hasBlockEditorPresentation(source) && !hasCtaNestedPanelPresentation(source)));
  const sidebar = pageCompositionAst(consumers.find(row => row.kind === "media-sidebar")!.source);
  assert.equal(sidebar.owned("ModuleEditorSection").length, 2, "The two semantic sidebar groups use the canonical Section owner");
  assert.ok(sidebar.owned("ModuleEditorSection").every(node => sidebar.attr(node, "title") && !sidebar.attr(node, "header")));
  const [{ AdminFormField, AdminFormSection }, { AdminFormGrid }, { default: Button }, styles, fields, serialize, defaults] = await Promise.all([
    jiti.import<typeof import("../src/components/admin/ui/AdminForm.tsx")>("../src/components/admin/ui/AdminForm.tsx"),
    jiti.import<typeof import("../src/components/admin/ui/AdminFormRuntime.tsx")>("../src/components/admin/ui/AdminFormRuntime.tsx"),
    jiti.import<typeof import("../src/components/admin/ui/AdminActionButton.tsx")>("../src/components/admin/ui/AdminActionButton.tsx"),
    jiti.import<typeof import("../src/lib/admin/admin-ui-styles.ts")>("../src/lib/admin/admin-ui-styles.ts"),
    jiti.import<typeof import("../src/lib/admin/links/form-fields.ts")>("../src/lib/admin/links/form-fields.ts"),
    jiti.import<typeof import("../src/lib/admin/links/serialize.ts")>("../src/lib/admin/links/serialize.ts"),
    jiti.import<typeof import("../src/lib/admin/links/link-defaults.ts")>("../src/lib/admin/links/link-defaults.ts"),
  ]);
  const compile = (source: string, dependencies: Record<string, unknown>) => {
    const ast = pageCompositionAst(source);
    let executable = source;
    for (const node of ast.tree.statements.filter(ts.isImportDeclaration).reverse()) executable = executable.slice(0, node.getStart(ast.tree)) + executable.slice(node.end);
    const exported: Record<string, unknown> = {};
    new Function("exports", ...Object.keys(dependencies), ts.transpileModule(executable, { compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(exported, ...Object.values(dependencies));
    return exported;
  };
  const linkSource = read("src/components/admin/ui/AdminLinkField.tsx");
  assert.ok(hasCanonicalLinkLabelOwnership(linkSource) && !hasCanonicalLinkLabelOwnership(linkSource.replace('className={adminFormLabelClassName({ textInset: true })}', 'className="unadopted-label"')) &&
    !hasCanonicalLinkLabelOwnership(linkSource.replace('className={adminFormHintClassName({ textInset: true })}', 'className="unadopted-hint"')) &&
    !hasCanonicalLinkLabelOwnership(linkSource.replaceAll("AdminFormField", "ParallelField")) &&
    !hasCanonicalLinkLabelOwnership(linkSource.replace('label="Anchor (اختياري)"', 'label=""')) &&
    !hasCanonicalLinkLabelOwnership(linkSource.replace('anchorLayout = "stack"', 'anchorLayout = "inline"')) &&
    !hasCanonicalLinkLabelOwnership(linkSource.replace('layout={anchorLayout}', 'layout="stack"')), "The actual Link owner delegates its title/hint inset and native Anchor to the canonical Field; title-only, foreign-owner, lost-label, changed default and disconnected optional layout adoption fail");
  const stateChanges: unknown[] = [], accepted: unknown[] = [];
  const dependencies = { React: { createElement, Fragment }, useMemo: (factory: () => unknown) => factory(), useEffect: () => {},
    useOptionalAdminFormRuntime: () => null,
    useState: (initial: unknown) => [initial, (value: unknown) => stateChanges.push(value)],
    unstable_rethrow: (error: unknown) => { throw error; }, resolveAdminLinkAjax: () => Promise.resolve({ ok: false }),
    ...fields, ...serialize, ...styles, AdminActionButton: Button, AdminFormField,
    AdminLinkPicker: () => null, AdminDataGridActionIcon: () => createElement("span", { "aria-hidden": true }) };
  const Link = compile(linkSource, dependencies).default as typeof import("../src/components/admin/ui/AdminLinkField.tsx").default;
  const sectionSource = read("src/components/admin/page-blocks/ModuleEditorPresentation.tsx"), sectionAst = pageCompositionAst(sectionSource);
  const section = sectionAst.tree.statements.find((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === "ModuleEditorSection")!;
  const Section = compile(section.getText(sectionAst.tree), { React: { createElement, Fragment }, AdminFormSection }).ModuleEditorSection as typeof import("../src/components/admin/page-blocks/ModuleEditorPresentation.tsx").ModuleEditorSection;
  const ctaAst = pageCompositionAst(cta), panels = ctaAst.owned("ModuleEditorSection").map(node => node.parent.getText(ctaAst.tree));
  const renderPanels = new Function("React", "ModuleEditorSection", "AdminFormGrid", "AdminFormField", "AdminLinkField", "fieldClassName", "linkDefaultFromContainer", "MODULE_EDITOR_TERMINOLOGY", ts.transpileModule(`return function render(config) { return <>${panels.join("")}</>; }`, { compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 } }).outputText)({ createElement, Fragment }, Section, AdminFormGrid, AdminFormField, Link, styles.adminFormFieldClassName, defaults.linkDefaultFromContainer, MODULE_EDITOR_TERMINOLOGY) as (config: unknown) => ReactNode;
  const html = renderToStaticMarkup(createElement("form", { dir: "rtl" }, renderPanels({ primaryCta: { label: "إجراء أول", href: "https://example.com/one" }, secondaryCta: { label: "إجراء ثان", href: "https://example.com/two" } })));
  const rendered = pageCompositionAst(`<main>${html}</main>`);
  assert.equal(rendered.owned("header").filter(node => rendered.attr(node, "data-admin-tab-section-presentation") === '"premium"').length, 2);
  for (const [prefix, label] of [["primary_cta", "إجراء أول"], ["secondary_cta", "إجراء ثان"]]) {
    const input = rendered.owned("input").find(node => rendered.attr(node, "name") === `"${prefix}_label"`)!;
    assert.equal(rendered.attr(input, "value"), `"${label}"`);
    assert.ok(rendered.owned("label").some(node => rendered.attr(node, "data-admin-form-field") !== undefined && rendered.inside(input, node.parent)));
    const names = fields.adminLinkHiddenInputNames(prefix);
    for (const name of Object.values(names)) assert.equal(rendered.owned("input").filter(node => rendered.attr(node, "name") === `"${name}"`).length, 1);
  }
  assertManualButtonComposition(html);
  assert.ok(html.includes("data-admin-form-label-text") && html.includes("ps-3") && !html.includes('class="sr-only">نص زر'));
  check("Actual CTA descendant JSX renders two canonical Charcoal Panels, accessible full-width primary text and visible secondary caption with unchanged native button/link tuples", true);
  const values = [serialize.emptyAdminLink(), { ...serialize.emptyAdminLink(), link_kind: "external", href: "https://example.com/video", target: "_blank" }, { ...serialize.emptyAdminLink(), link_kind: "static_route", href: "/about", anchor: "team", meta: { route_key: "about" } }] as Parameters<typeof Link>[0]["defaultValue"][];
  for (const value of values) for (const presentation of ["card", "inline"] as const) for (const actionPresentation of ["default", "bare"] as const) {
    const html = renderToStaticMarkup(createElement(Link, { prefix: "original_link", label: "الرابط", helperText: "إرشاد محفوظ", defaultValue: value, showAnchor: true, presentation, actionPresentation }));
    const dom = pageCompositionAst(`<main>${html}</main>`), names = fields.adminLinkHiddenInputNames("original_link"), serialized = serialize.serializeAdminLink(value!);
    const expected = [serialized?.link_kind ?? "none", serialized?.linked_type ?? "", serialized?.linked_id ?? "", serialized?.href ?? "", serialized?.anchor ?? "", serialized?.target ?? "_self", serialized?.meta?.route_key ?? ""];
    Object.values(names).forEach((name, index) => { const input = dom.owned("input").find(node => dom.attr(node, "name") === `"${name}"`)!; assert.ok(input); assert.equal(dom.attr(input, "value"), `"${String(expected[index])}"`); });
    assert.ok(html.includes(styles.adminFormHintClassName({ textInset: true })) && html.includes("data-admin-form-label-text"));
  }
  const controlledTree = Link({ prefix: "controlled_link", label: "رابط محكوم", controlledValue: values[2], showAnchor: true, onControlledChange: next => accepted.push(next) });
  const elements: React.ReactElement<{ children?: ReactNode; onChange?: unknown }>[] = [];
  const visit = (node: ReactNode) => { Children.forEach(node, child => { if (isValidElement<{ children?: ReactNode }>(child)) { elements.push(child); visit(child.props.children); } }); };
  visit(controlledTree);
  const buttons = elements.filter(node => node.type === Button) as React.ReactElement<React.ComponentProps<typeof Button>>[];
  buttons[0]!.props.onClick?.({} as React.MouseEvent<HTMLButtonElement>);
  buttons[1]!.props.onClick?.({} as React.MouseEvent<HTMLButtonElement>);
  assert.deepEqual(stateChanges.at(-1), true, "Choose opens the existing picker");
  assert.deepEqual(accepted.at(-1), serialize.emptyAdminLink(), "Clear stays at the existing controlled owner");
  const anchor = elements.find(node => node.type === "input" && "onChange" in node.props) as React.ReactElement<React.InputHTMLAttributes<HTMLInputElement>>;
  anchor.props.onChange?.({ target: { value: " #contact " } } as React.ChangeEvent<HTMLInputElement>);
  assert.deepEqual(accepted.at(-1), { ...values[2], anchor: "contact" }, "Anchor retains normalization and exact existing link state");
  check("Shared Link label/hint unification preserves card/inline/bare/default native serialization, picker, clear and controlled Anchor callbacks", true);
}

async function verifyBlockFamilyPresentation() {
  await verifyBlockReviewNestedPresentation();
  const [{ PAGE_MODULE_KINDS: kinds }, form, runtime, card, action, headers, styles, switches, metadata, utils, contract, formContract] = await Promise.all([
    jiti.import<typeof import("../src/lib/page-blocks/types.ts")>("../src/lib/page-blocks/types.ts"),
    jiti.import<typeof import("../src/components/admin/ui/AdminForm.tsx")>("../src/components/admin/ui/AdminForm.tsx"),
    jiti.import<typeof import("../src/components/admin/ui/AdminFormRuntime.tsx")>("../src/components/admin/ui/AdminFormRuntime.tsx"),
    jiti.import<typeof import("../src/components/admin/ui/AdminCard.tsx")>("../src/components/admin/ui/AdminCard.tsx"),
    jiti.import<typeof import("../src/components/admin/ui/AdminActionButton.tsx")>("../src/components/admin/ui/AdminActionButton.tsx"),
    jiti.import<typeof import("../src/components/admin/ui/AdminModuleTabs.tsx")>("../src/components/admin/ui/AdminModuleTabs.tsx"),
    jiti.import<typeof import("../src/lib/admin/admin-ui-styles.ts")>("../src/lib/admin/admin-ui-styles.ts"),
    jiti.import<typeof import("../src/components/admin/ui/AdminFormSwitch.tsx")>("../src/components/admin/ui/AdminFormSwitch.tsx"),
    jiti.import<typeof import("../src/lib/page-composition/slot-module-registry.ts")>("../src/lib/page-composition/slot-module-registry.ts"),
    jiti.import<typeof import("../src/lib/page-blocks/admin-utils.ts")>("../src/lib/page-blocks/admin-utils.ts"),
    jiti.import<typeof import("../src/lib/page-blocks/module-editor-presentation-contract.ts")>("../src/lib/page-blocks/module-editor-presentation-contract.ts"),
    jiti.import<typeof import("../src/lib/admin/form-runtime.ts")>("../src/lib/admin/form-runtime.ts"),
  ]);
  const consumers = kinds.map(kind => {
    const route = `src/app/admin/pages-blocks/blocks/${kind}/[id]/page.tsx`, ast = pageCompositionAst(read(route));
    const binding = ast.tree.statements.find((node): node is ts.ImportDeclaration => ts.isImportDeclaration(node) &&
      Boolean(node.importClause?.name && /(?:ModuleEditClient|HeroEditClient)$/u.test(node.importClause.name.text)));
    assert.ok(binding && ts.isStringLiteral(binding.moduleSpecifier), `Registered ${kind} route retains its actual editor owner`);
    const sourceFile=resolve(ROOT, dirname(route), binding.moduleSpecifier.text + ".tsx");
    return { kind, sourceFile, source: readFileSync(sourceFile, "utf8") };
  });
  assert.equal(form.ADMIN_FORM_STACK_CLASS_NAME, "space-y-5", "Visible stacks retain the canonical20px token");
  const missing = consumers.filter(row => !hasBlockEditorPresentation(row.source)).map(row => row.kind);
  check(`Every registered Block family uses unified-default Identity/Tabs/Save inside a real visible20px stack and its existing native form/Pending owner (${missing.join(",") || "all"})`, missing.length === 0);
  check("Family negatives reject ineffective form-only spacing, obsolete presentation overrides and nested actions", consumers.every(({ source }) =>
    !hasBlockEditorPresentation(source.replaceAll("ADMIN_FORM_STACK_CLASS_NAME", "lostStack")) &&
    !hasBlockEditorPresentation(source.replace(/(<ModuleEditorSaveArea\b)/u, '$1 presentation="default"')) &&
    !hasBlockEditorPresentation(source.replace(/(<ModuleEditorSaveArea\b[^>]*\/>)/u, '<AdminCard>$1</AdminCard>'))));
  check("The actual classification owner covers every Hero variant and keeps ordinary modules on their physical routes/tables", await verifyHeroProductClassification());
  for(const consumer of consumers.filter(item=>item.kind==="hero"||item.kind==="content"||item.kind==="cta"||item.kind==="cards"||item.kind==="featured"||item.kind==="feed")) {
    const inline=consumer.kind==="content" ? "classified" : true;
    assert.ok(hasCanonicalIdentityDefault(consumer.source,inline),`${consumer.kind} uses the canonical unframed identity contract and its approved optional captions`);
    for(const override of ["fieldContainers",'fieldContainers={true}','columnWidths={[360,180,160]}','columnRatio="3:2"','style={{width:360}}','className="local-identity"']) {
      const mutant=consumer.source.replace("<ModuleEditorIdentitySection",`<ModuleEditorIdentitySection ${override}`);
      assert.notEqual(mutant,consumer.source);assert.equal(hasCanonicalIdentityDefault(mutant,inline),false,"Physical and Content-backed Hero must reject reintroduced field cards or local sizing overrides");
    }
    const rowMutant=consumer.source.replace(consumer.kind !== "content" ? 'fieldRows="inline"' : 'fieldRows={moduleProductKind === "hero" ? "inline" : undefined}', 'fieldRows={undefined}');
    assert.notEqual(rowMutant,consumer.source);assert.equal(hasCanonicalIdentityDefault(rowMutant,inline),false,"Physical and classified Content-backed Hero must retain the existing optional inline profile");
    if (consumer.kind === "content") {
      for (const replacement of ['fieldRows="inline"', 'fieldRows={moduleProductKind === "content" ? "inline" : undefined}', 'fieldRows={isProjectsHubHero ? "inline" : undefined}', 'fieldRows={moduleProductKind === "hero" ? "inline" : "inline"}', '']) {
        const mutant = consumer.source.replace('fieldRows={moduleProductKind === "hero" ? "inline" : undefined}', replacement);
        assert.notEqual(mutant, consumer.source); assert.equal(hasCanonicalIdentityDefault(mutant, "classified"), false, "Content identity must derive its optional profile only from the canonical product classification without promoting other Content branches");
      }
      for (const wrapper of ["AdminCard", 'div className="local-identity-wrapper"']) {
        const tag = wrapper.split(" ")[0], mutant = consumer.source.replace(/<ModuleEditorIdentitySection\b[\s\S]*?\/>/u, `<${wrapper}>$&</${tag}>`);
        assert.notEqual(mutant, consumer.source); assert.equal(hasCanonicalIdentityDefault(mutant, "classified"), false, "Classified Hero identity cannot introduce a local card or sizing wrapper");
      }
      const registry = await jiti.import<typeof import("../src/lib/page-blocks/module-edit-registry.ts")>("../src/lib/page-blocks/module-edit-registry.ts");
      const ast = pageCompositionAst(consumer.source), attribute = ast.owned("ModuleEditorIdentitySection")[0].attributes.properties.find((node): node is ts.JsxAttribute => ts.isJsxAttribute(node) && node.name.getText(ast.tree) === "fieldRows")?.initializer;
      assert.ok(attribute && ts.isJsxExpression(attribute) && attribute.expression);
      const profile = new Function("moduleProductKind", `return (${attribute.expression.getText(ast.tree)});`) as (kind: string) => "inline" | undefined;
      for (const slug of [...registry.STRUCTURAL_CONTENT_TEMPLATE_SLUGS, "ordinary-content"]) {
        const kind = registry.resolveModuleProductKind("content", slug, slug);
        assert.equal(profile(kind), kind === "hero" ? "inline" : undefined, `${slug} consumes the canonical classified profile; ordinary Content retains omitted fieldRows`);
      }
    }
  }
  for (const consumer of consumers.filter(item => item.kind !== "hero" && item.kind !== "content" && item.kind !== "cta" && item.kind !== "cards" && item.kind !== "featured" && item.kind !== "feed")) assert.ok(hasCanonicalIdentityDefault(consumer.source), `${consumer.kind} retains its existing bounded identity default`);
  check("Hero, CTA, Cards, Featured and Feed adopt the same approved unframed inline profile; ordinary Content and other family defaults remain unchanged and local overrides fail",true);
  const source = read("src/components/admin/page-blocks/ModuleEditorPresentation.tsx"), ast = pageCompositionAst(source);
  let executable = source;
  for (const node of ast.tree.statements.filter(ts.isImportDeclaration).reverse()) executable = executable.slice(0, node.getStart(ast.tree)) + executable.slice(node.end);
  let pending = false;
  const params = new URLSearchParams("returnPageId=2&return_to=%2Fadmin%2Fpages-blocks%2Fpages&tab=content");
  const gridCalls: Parameters<typeof runtime.AdminFormGrid>[0][] = [];
  const observeGrid: typeof runtime.AdminFormGrid = props => {
    gridCalls.push(props);
    return createElement(runtime.AdminFormGrid, props);
  };
  const dependencies = { React: { createElement, Fragment }, Children, useState, useCallback, useOptionalAdminFormRuntime: () => null,
    useFormStatus: () => ({ pending }), useSearchParams: () => params,
    ...form, AdminFormGrid: observeGrid, AdminFormGridItem: runtime.AdminFormGridItem,
    AdminCard: card.default, AdminActionButton: action.default, AdminFormSwitch: switches.default,
    AdminModuleTabs: headers.default, AdminModuleSectionHeader: headers.AdminModuleSectionHeader, AdminModuleTabIcon: headers.AdminModuleTabIcon,
    ...metadata, ...utils, ...contract, resolveAdminFormReturnPath: formContract.resolveAdminFormReturnPath,
    ADMIN_PREMIUM_HEADER_CHARCOAL_SURFACE_CLASS_NAME: styles.ADMIN_PREMIUM_HEADER_CHARCOAL_SURFACE_CLASS_NAME,
    ADMIN_FORM_IDENTITY_COLUMN_WIDTHS: styles.ADMIN_FORM_IDENTITY_COLUMN_WIDTHS };
  const compilePresentation = (code: string, identityWidths: { nameStatus: readonly [number, number]; nameSelectionStatus: readonly [number, number, number] } = dependencies.ADMIN_FORM_IDENTITY_COLUMN_WIDTHS) => {
    const exported = {} as typeof import("../src/components/admin/page-blocks/ModuleEditorPresentation.tsx");
    const compiled = ts.transpileModule(code, { compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
    new Function("exports", ...Object.keys(dependencies), compiled)(exported, ...Object.values({ ...dependencies, ADMIN_FORM_IDENTITY_COLUMN_WIDTHS: identityWidths }));
    return exported;
  };
  const exported = compilePresentation(executable);
  const renderSave = () => renderToStaticMarkup(createElement("form", { id: "existing-owner" }, createElement(exported.ModuleEditorSaveArea, { saveLabel: "حفظ اختبار" })));
  const canonical = renderSave();
  const dom = pageCompositionAst("<main>" + canonical + "</main>"), save = dom.owned("button");
  assert.equal(dom.owned("form").length, 1); assert.equal(save.length, 1);
  assert.equal(dom.attr(save[0]!, "type"), '"submit"'); assert.ok(dom.inside(save[0]!, dom.owned("form")[0]!.parent));
  assert.ok(canonical.includes("إجراءات النموذج") && canonical.includes("data-admin-form-control-header") && canonical.includes("حفظ اختبار") && canonical.includes("data-admin-action-presentation"));
  assert.ok(!canonical.includes("حفظ الموديول") && !canonical.includes("mt-8"));
  for (const [name, value] of [[utils.MODULE_EDITOR_RETURN_PAGE_FORM_FIELD, "2"], ["return_to", "/admin/pages-blocks/pages"]]) assert.ok(canonical.includes(`name="${name}"`) && canonical.includes(`value="${value}"`));
  pending = true; const busy = renderSave(); assert.ok(/<button[^>]*disabled=""/u.test(busy) && busy.includes("جارٍ الحفظ...")); pending = false;
  check("Actual SaveArea defaults to canonical icon/title/actions and preserves native submit/form, return context and Pending", true);
  const panelIdentity = renderToStaticMarkup(createElement(exported.ModuleEditorIdentitySection, { name: "اسم محفوظ", status: "published", inputClassName: "native-control" }));
  assert.ok(panelIdentity.includes('name="name"') && panelIdentity.includes('value="اسم محفوظ"') && panelIdentity.includes("required=") && panelIdentity.includes("data-admin-form-label-text") && panelIdentity.includes("ps-3"));
  const panelTabs = renderToStaticMarkup(createElement(exported.ModuleEditorTabs, { moduleKind: "hero", tabs: [{ id: "content", sectionHeaderPresentation: "control", content: createElement("input", { name: "original_field", defaultValue: "original_value" }) }] }));
  assert.ok(panelTabs.includes('data-admin-tab-section-presentation="premium"') && panelTabs.includes("--admin-section-header-surface") && panelTabs.includes('name="original_field"') && panelTabs.includes('value="original_value"') && panelTabs.includes(`name="${utils.MODULE_EDITOR_TAB_FORM_FIELD}"`));
  const tabDom = pageCompositionAst("<main>" + panelTabs + "</main>");
  const tabHeaders = tabDom.owned("header").filter(node => tabDom.attr(node, "data-admin-tab-section-heading") !== undefined);
  assert.equal(tabHeaders.length, 1, "Premium tab has one actual heading, with no duplicate outer Header");
  const panel = tabHeaders[0]!.parent.parent;
  assert.ok(ts.isJsxElement(panel) && panel.openingElement.tagName.getText(tabDom.tree) === "section", "Premium Header belongs directly to its shared Panel");
  assert.ok(tabDom.owned("input").some(node => tabDom.attr(node, "name") === '"original_field"' && tabDom.inside(node, panel)), "Original tab body stays inside the same Panel");
  check("Actual Identity and Tabs default to canonical label/Charcoal DOM and preserve native values/required markers and tab context", true);
  const heroControls = await jiti.import<typeof import("../src/lib/hero/hero-content-controls.ts")>("../src/lib/hero/hero-content-controls.ts");
  const orderSource = read("src/app/admin/pages-blocks/blocks/hero/[id]/HeroElementOrderEditor.tsx"), orderAst = pageCompositionAst(orderSource);
  let orderExecutable = orderSource;
  for (const node of orderAst.tree.statements.filter(ts.isImportDeclaration).reverse()) orderExecutable = orderExecutable.slice(0, node.getStart(orderAst.tree)) + orderExecutable.slice(node.end);
  const orderDependencies = { ...dependencies, ...heroControls, ModuleEditorRepeaterCard: exported.ModuleEditorRepeaterCard, ModuleEditorRepeaterGrid: exported.ModuleEditorRepeaterGrid, adminFormHintClassName: styles.adminFormHintClassName };
  const orderExported = {} as typeof import("../src/app/admin/pages-blocks/blocks/hero/[id]/HeroElementOrderEditor.tsx");
  new Function("exports", ...Object.keys(orderDependencies), ts.transpileModule(orderExecutable, { compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(orderExported, ...Object.values(orderDependencies));
  const authoredOrder = [...heroControls.DEFAULT_HERO_ELEMENT_ORDER].reverse();
  const canonicalOrder = pageCompositionAst("<main>" + renderToStaticMarkup(createElement(orderExported.default, { defaultOrder: authoredOrder })) + "</main>");
  assert.equal(canonicalOrder.owned("input").length, 1);
  assert.equal(canonicalOrder.attr(canonicalOrder.owned("input")[0]!, "name"), '"hero_element_order"');
  assert.equal(canonicalOrder.attr(canonicalOrder.owned("input")[0]!, "value"), '"' + JSON.stringify(authoredOrder).replaceAll('"', "&quot;") + '"');
  const moves = canonicalOrder.owned("button");
  assert.equal(moves.length, heroControls.DEFAULT_HERO_ELEMENT_ORDER.length * 2);
  assert.ok(moves.every(node => canonicalOrder.attr(node, "type") === '"button"' && canonicalOrder.attr(node, "aria-label")));
  assert.equal(moves.filter(node => node.attributes.properties.some(prop => ts.isJsxAttribute(prop) && prop.name.getText(canonicalOrder.tree) === "disabled")).length, 2);
  check("Actual Hero order defaults to canonical presentation with the exact authored native payload, accessible non-submit actions and both boundary disables", true);
  const cardsSource = read("src/components/admin/page-blocks/editors/AdminCardsItemsField.tsx"), breadcrumbSource = read("src/components/admin/page-blocks/editors/BreadcrumbManualItemsField.tsx");
  const breadcrumbLabel = (text: string) => {
    const ast = pageCompositionAst(text), fields = ast.owned("AdminFormField");
    return ast.canonical("AdminFormField", "/ui") && fields.length === 1 &&
      ast.owned("input").some(input => ast.inside(input, fields[0]!.parent) && ast.attr(input, "name") === '{`manual_item_${index}_label`}' && ast.attr(input, "value") === '{item.label ?? ""}' && ast.attr(input, "onChange") === '{(event) => updateLabel(index, event.target.value)}');
  };
  const cardsLabelBypass = cardsSource.replace("<AdminFormField", '<AdminFormField labelClassName="no-inset"');
  assert.notEqual(cardsLabelBypass, cardsSource, "The negative Field mutation must change the actual Cards owner regardless of prop order");
  check("Registered Cards/Breadcrumb descendants keep native label bindings and unified inset/typography; negatives reject lost title-only adoption", hasCardsItemFields(cardsSource) && breadcrumbLabel(breadcrumbSource) &&
    !hasCardsItemFields(cardsLabelBypass) && !hasCardsItemFields(cardsSource.replace("item_${index}_title", "item_${index}_lost")) &&
    !breadcrumbLabel(breadcrumbSource.replace('AdminFormField', 'LostFormField')) && !breadcrumbLabel(breadcrumbSource.replace('manual_item_${index}_label', 'manual_item_${index}_lost')));
  const [{ default: Select }, { default: Checkbox }] = await Promise.all([
    jiti.import<typeof import("../src/components/admin/ui/AdminFormListboxSelect.tsx")>("../src/components/admin/ui/AdminFormListboxSelect.tsx"),
    jiti.import<typeof import("../src/components/admin/ui/AdminCheckbox.tsx")>("../src/components/admin/ui/AdminCheckbox.tsx"),
  ]);
  const input = createElement("input", { name: "row_title", defaultValue: "unchanged", required: true, className: styles.adminFormFieldClassName() });
  const fieldProps = { label: "عنوان الحقل", required: true, hint: "إرشاد الحقل", children: input };
  const field = renderToStaticMarkup(createElement(form.AdminFormField, fieldProps));
  for (const presentation of ["default", "panel"] as const) assert.equal(renderToStaticMarkup(createElement(form.AdminFormField, { ...fieldProps, presentation })), field);
  const selectProps = { id: "row-select", name: "row_select", label: "اختيار الحقل", hint: "إرشاد الاختيار", defaultValue: "saved", options: [{ value: "saved", label: "محفوظ" }], sizing: "full" as const, required: true };
  const select = renderToStaticMarkup(createElement(Select, selectProps));
  for (const presentation of ["default", "panel"] as const) assert.equal(renderToStaticMarkup(createElement(Select, { ...selectProps, presentation })), select);
  const choiceFieldProps = { key: "checkbox", label: "خيارات الحقل", children: createElement("span", { className: "flex min-h-11 items-center" }, createElement(Checkbox, { label: "خيار محفوظ", name: "row_choice", value: "saved-choice", defaultChecked: true })) };
  const mixedGridProps = { columns: 4 as const, presentation: "aligned-fields" as const, children: [
    createElement(form.AdminFormField, { ...fieldProps, key: "input" }),
    createElement(Select, { ...selectProps, key: "select" }),
    createElement(switches.default, { key: "switch", name: "row_visible", label: "الظهور", defaultChecked: true, value: "true", uncheckedValue: "false" }),
    createElement(form.AdminFormField, choiceFieldProps),
  ] };
  const mixed = renderToStaticMarkup(createElement("form", { dir: "rtl" }, createElement(runtime.AdminFormGrid, mixedGridProps)));
  assert.ok(mixed.includes('data-admin-form-grid="aligned-fields"') && mixed.includes("grid-rows-subgrid") && mixed.includes('dir="rtl"'));
  assert.equal((mixed.match(/data-admin-form-field-control=""/gu) ?? []).length, 3);
  assert.ok(mixed.includes('name="row_title"') && mixed.includes('value="unchanged"') && mixed.includes('required=""'));
  assert.ok(mixed.includes('name="row_select"') && mixed.includes('value="saved" selected=""') && mixed.includes('aria-labelledby="row-select-label"'));
  assert.ok(mixed.includes('data-admin-form-switch-surface="card"') && mixed.includes('role="switch"') && mixed.includes('name="row_visible" value="false"') && mixed.includes('name="row_visible"') && mixed.includes('checked=""'));
  assert.ok(mixed.includes('name="row_choice"') && mixed.includes('value="saved-choice"') && mixed.includes('aria-label="خيار محفوظ"'));
  assert.ok(styles.adminFormFieldClassName().includes("min-h-11") && styles.adminFormFieldClassName().includes("py-2.5") && !styles.adminFormFieldClassName().includes("py-3 "));
  const gridSource = read("src/components/admin/ui/AdminFormRuntime.tsx");
  assert.ok(hasAlignedFieldAndSwitchSlots(gridSource));
  check("Standard17 mixed Input/Select/Switch/Checkbox uses shared field/control slots,44px native cadence and RTL alignment while preserving names/values/required/unchecked payloads", true);

  const widthCases = { nameStatus: [360, 160], nameSelectionStatus: [360, 180, 160] } as const;
  assert.deepEqual(styles.ADMIN_FORM_IDENTITY_COLUMN_WIDTHS, widthCases);
  const verifyIdentity = (Identity: typeof exported.ModuleEditorIdentitySection) => {
    for (const selection of [undefined, "variant", "section_key"] as const) {
      const widths = selection ? widthCases.nameSelectionStatus : widthCases.nameStatus;
      for (const status of ["published", "unpublished"] as const) {
        const name = status === "published" ? "اسم الموديول المحفوظ" : "اسم إداري محدّث";
        const child = selection ? createElement("select", { name: selection, defaultValue: "saved" },
          createElement("option", { value: "other" }, "آخر"), createElement("option", { value: "saved" }, "محفوظ")) : undefined;
        gridCalls.length = 0;
        const html = renderToStaticMarkup(createElement(Identity, { name, status, inputClassName: "native-control" }, child));
        assert.equal(gridCalls.length, 1, "Identity renders one shared Grid owner");
        assert.equal(gridCalls[0].presentation, "aligned-fields", "Identity resolves the shared aligned-fields presentation");
        assert.deepEqual(gridCalls[0].columnWidths, widths, "Identity sends the bounded widths for its native fields");
        const identity = pageCompositionAst("<main>" + html + "</main>");
        const grids = identity.owned("div").filter(node => identity.attr(node, "data-admin-form-grid") !== undefined);
        assert.equal(grids.length, 1);
        const grid = grids[0];
        assert.equal(identity.attr(grid, "data-admin-form-grid"), '"aligned-fields"');
        assert.equal(identity.attr(grid, "style"), JSON.stringify([
          "--admin-form-grid-columns:" + widths.map(width => `minmax(0,${width}px)`).join(" "),
          ...widths.map((width, index) => `--admin-form-grid-column-${index + 1}:${width}px`),
        ].join(";")), "Identity renders the exact bounded tracks and field caps");
        const container = grid.parent.parent;
        assert.ok(ts.isJsxElement(container) && identity.attr(container.openingElement, "class")?.includes("@container/admin-form-grid"));
        const classes = identity.attr(grid, "class") ?? "";
        assert.ok(classes.includes("@min-[48rem]/admin-form-grid:grid-cols-[var(--admin-form-grid-columns)]") && classes.includes("grid-cols-1") && !classes.includes("1fr"));
        const fields = [...identity.owned("input"), ...identity.owned("select")].sort((left, right) => left.pos - right.pos);
        assert.deepEqual(fields.map(field => [
          field.tagName.getText(identity.tree), identity.attr(field, "name"), identity.attr(field, "type"),
          identity.attr(field, "value"), identity.attr(field, "required") !== undefined, identity.attr(field, "checked") !== undefined,
        ]), [
          ["input", '"name"', undefined, JSON.stringify(name), true, false],
          ...(selection ? [["select", JSON.stringify(selection), undefined, undefined, false, false]] : []),
          ["input", '"status"', '"hidden"', '"unpublished"', false, false],
          ["input", '"status"', '"checkbox"', '"published"', false, status === "published"],
        ], "Identity preserves the ordered native fields, saved name and both publication values");
        const statusSurface = identity.owned("label").find(label => identity.attr(label, "data-admin-form-switch-control-size") === '"compact"' && fields.some(field => identity.attr(field, "name") === '"status"' && identity.inside(field, label.parent)));
        assert.ok(statusSurface && identity.attr(statusSurface, "class")?.includes("min-h-9") && identity.attr(statusSurface, "class")?.includes("px-3 py-1.5"), "Identity explicitly adopts the compact shared status surface");
        assert.ok(!identity.attr(statusSurface, "class")?.includes("min-h-[46px]"), "Compact status cannot inherit the legacy taller surface override");
        assert.ok(fields.every(field => identity.inside(field, grid.parent)), "All native identity fields stay inside the shared Grid");
        assert.deepEqual(identity.owned("option").filter(option => identity.attr(option, "selected") !== undefined)
          .map(option => identity.attr(option, "value")), selection ? ['"saved"'] : [], "Identity preserves the native selected value");
      }
    }
  };
  verifyIdentity(exported.ModuleEditorIdentitySection);
  const verifyFieldIdentity = (Identity: typeof exported.ModuleEditorIdentitySection) => {
    for (const selection of [undefined, "variant", "section_key"] as const) for (const status of ["published", "unpublished"] as const) {
      const child = selection ? createElement("select", { name: selection, defaultValue: "saved" }, createElement("option", { value: "saved" }, "محفوظ")) : undefined;
      const props = { name: "هوية محفوظة", status, inputClassName: "native-control" };
      const bounded = renderToStaticMarkup(createElement(Identity, props, child));
      gridCalls.length = 0;
      const html = renderToStaticMarkup(createElement(Identity, { ...props, fieldContainers: true }, child));
      assert.equal(gridCalls.length, 1, "Field identity renders one shared Grid");
      assert.equal(gridCalls[0].fieldContainers, true, "Field identity forwards the existing Grid frame port");
      assert.equal(gridCalls[0].columns, selection ? 3 : 2, "Field identity retains its actual two/three control count");
      assert.equal(gridCalls[0].presentation, "aligned-fields");
      assert.equal(gridCalls[0].columnWidths, undefined, "Field identity does not leak bounded tracks into framed fields");
      const identity = pageCompositionAst("<main>" + html + "</main>"), original = pageCompositionAst("<main>" + bounded + "</main>");
      const native = (ast: ReturnType<typeof pageCompositionAst>) => [...ast.owned("input"), ...ast.owned("select"), ...ast.owned("option")].sort((a, b) => a.pos - b.pos).map(node => [node.tagName.getText(ast.tree), ...["name", "type", "value", "required", "checked", "selected"].map(name => ast.attr(node, name))]);
      assert.deepEqual(native(identity), native(original), "Field identity preserves the exact bounded branch's ordered native fields");
      const grid = identity.owned("div").find(node => identity.attr(node, "data-admin-form-field-card-grid") !== undefined);
      assert.ok(grid && identity.attr(grid, "data-admin-form-inline-frame") !== undefined);
      assert.ok(!html.includes("@container/admin-form-grid") && !html.includes("grid-rows-subgrid") && !html.includes("data-admin-form-grid-item"), "Field identity uses direct framed Fields without the bounded subgrid wrappers");
      const name = identity.owned("label").find(node => identity.attr(node, "data-admin-form-field-control-width") === '"fill"');
      assert.ok(name && identity.attr(name, "data-admin-form-field-layout") === '"inline"', "Field identity delegates balanced name allocation to the existing Field owner");
      const statusControl = identity.owned("input").find(node => identity.attr(node, "name") === '"status"' && identity.attr(node, "type") === '"checkbox"');
      const statusRow = identity.owned("label").find(node => statusControl && identity.inside(statusControl, node.parent));
      assert.ok(statusRow && identity.attr(statusRow, "class")?.includes("min-h-9"), "Field identity retains the compact Switch interaction row");
      assert.ok(identity.owned("section").some(node => statusControl && identity.inside(statusControl, node.parent) && identity.attr(node, "data-admin-form-inline-frame") !== undefined && identity.attr(node, "class")?.includes("px-3 py-1.5")), "Publication delegates its field Card inset to the canonical owner");
    }
  };
  verifyFieldIdentity(exported.ModuleEditorIdentitySection);
  const fieldIdentityMutations = [
    ['fieldContainers = false', 'fieldContainers = true'],
    ['columns={children ? 3 : 2} presentation="aligned-fields" fieldContainers', 'columns={2} presentation="aligned-fields" fieldContainers'],
    ['columns={children ? 3 : 2} presentation="aligned-fields" fieldContainers', 'columns={children ? 3 : 2} presentation="aligned-fields"'],
    ['{nameField}', '{null}'], ['{children}\n          {statusField}', '{null}\n          {statusField}'], ['{statusField}', '{null}'],
    ['inlineControlWidth={fieldRows === "inline" ? ADMIN_FORM_IDENTITY_COLUMN_WIDTHS.nameStatus[0] : fieldContainers ? "fill" : undefined}', 'inlineControlWidth={undefined}'],
    ['presentation={fieldContainers ? "field" : undefined}', 'presentation={undefined}'],
  ] as const;
  for (const [from, to] of fieldIdentityMutations) {
    const mutant = executable.replace(from, to); assert.notEqual(mutant, executable);
    assert.throws(() => { const Identity = compilePresentation(mutant).ModuleEditorIdentitySection; verifyIdentity(Identity); verifyFieldIdentity(Identity); }, `Reject broken opt-in field identity: ${from}`);
  }
  check(`Existing optional identity frames two/three direct Fields through the current Grid/Card owners, preserves six native states and rejects ${fieldIdentityMutations.length} contract regressions without changing bounded defaults`, true);
  const identityMutations = [
    ["columnWidths={columnWidths}", "columnWidths={undefined}", /sends the bounded widths/u],
    ["ADMIN_FORM_IDENTITY_COLUMN_WIDTHS.nameStatus}", "ADMIN_FORM_IDENTITY_COLUMN_WIDTHS.nameSelectionStatus}", /sends the bounded widths/u],
    ["ADMIN_FORM_IDENTITY_COLUMN_WIDTHS.nameSelectionStatus :", "ADMIN_FORM_IDENTITY_COLUMN_WIDTHS.nameStatus :", /sends the bounded widths/u],
    ["presentation={presentation} columnWidths={columnWidths}", 'presentation="plain" columnWidths={columnWidths}', /resolves the shared aligned-fields/u],
    ["name=\"name\" defaultValue={name}", 'name="name" defaultValue="عنوان عام"', /preserves the ordered native fields/u],
    ["{nameControl}", "{null}", /preserves the ordered native fields/u],
    [/(data-module-editor-identity-control=""\s+className="contents"\s*>\s*)\{children\}/u, "$1{null}", /preserves the ordered native fields/u],
    ['uncheckedValue="unpublished"', "uncheckedValue={undefined}", /preserves the ordered native fields/u],
    ['controlSize="compact"', 'controlSize="default"', /compact shared status surface/u],
    ['controlSize={controlSize}', 'controlSize={undefined}', /compact shared status surface/u],
    [/<ModuleEditorStatusSwitch\b[^>]*\/>/u, "null", /preserves the ordered native fields/u],
  ] as const;
  for (const [from, to, error] of identityMutations) {
    const mutant = executable.replace(from, to);
    assert.notEqual(mutant, executable, `Identity negative must mutate ${String(from)}`);
    assert.throws(() => verifyIdentity(compilePresentation(mutant).ModuleEditorIdentitySection), error);
  }
  check(`Actual Module Identity resolves the shared bounded Grid and preserves A/B native values (6 SSR cases, ${identityMutations.length} rejected mutations)`, true);
  const inlineNative=(html:string)=>{const dom=pageCompositionAst("<main>"+html+"</main>");return [...dom.owned("input"),...dom.owned("select"),...dom.owned("option")].sort((a,b)=>a.pos-b.pos).map(node=>[node.tagName.getText(dom.tree),...["name","type","value","required","disabled","checked","selected"].map(name=>dom.attr(node,name))]);};
  const verifyInlineIdentity=(Identity:typeof exported.ModuleEditorIdentitySection)=>{
    for(const selection of [undefined,"variant","section_key"] as const)for(const status of ["published","unpublished"] as const){
      const child=selection?createElement("select",{name:selection,defaultValue:"saved"},createElement("option",{value:"saved"},"محفوظ")):undefined;
      const props={name:"هوية محفوظة",status,inputClassName:"native-control"},before=renderToStaticMarkup(createElement(Identity,props,child));gridCalls.length=0;
      const html=renderToStaticMarkup(createElement(Identity,{...props,fieldRows:"inline"},child));
      assert.equal(gridCalls.length,1);assert.equal(gridCalls[0].presentation,"plain");assert.equal(gridCalls[0].fieldContainers,undefined);
      assert.deepEqual(gridCalls[0].columnWidths,selection?["content","content",styles.ADMIN_FORM_IDENTITY_COLUMN_WIDTHS.nameSelectionStatus[2]]:["content",styles.ADMIN_FORM_IDENTITY_COLUMN_WIDTHS.nameStatus[1]],"Inline identity packs natural captions/controls while retaining publication width");
      assert.deepEqual(inlineNative(html),inlineNative(before),"Inline captions preserve exact native order, values and validation");
      assert.ok(!html.includes("data-admin-form-field-card-grid")&&!html.includes("@container/admin-form-grid"),"Inline captions add neither individual field cards nor bounded grid wrapper");
      assert.ok(html.includes('data-admin-form-field-layout="inline"')&&html.includes('data-admin-form-field-control-width="360"')&&html.includes('style="inline-size:360px;max-inline-size:360px;flex-basis:360px"'),"The existing Name Field uses the canonical shared preferred width without changing its native input");
      const beforeDom=pageCompositionAst("<main>"+before+"</main>"),afterDom=pageCompositionAst("<main>"+html+"</main>");
      const panel=(dom:ReturnType<typeof pageCompositionAst>)=>dom.owned("section").find(node=>dom.attr(node,"data-admin-form-card")!==undefined);
      const beforePanel=panel(beforeDom),afterPanel=panel(afterDom);assert.ok(beforePanel&&afterPanel,"The same canonical outer Card remains present");
      assert.equal(afterDom.attr(afterPanel,"class"),beforeDom.attr(beforePanel,"class"),"Optional captions retain the same common outer Panel");
    }
  };
  verifyInlineIdentity(exported.ModuleEditorIdentitySection);
  const inlineMutations=[['  fieldRows,','  fieldRows = "inline",'],['layout={fieldRows ?? (fieldContainers ? "inline" : undefined)}','layout={fieldContainers ? "inline" : undefined}'],['fieldRows === "inline" ? "plain" : undefined','fieldRows === "inline" ? "aligned-fields" : undefined'],['["content", "content", ADMIN_FORM_IDENTITY_COLUMN_WIDTHS.nameSelectionStatus[2]]','[360, "content", ADMIN_FORM_IDENTITY_COLUMN_WIDTHS.nameSelectionStatus[2]]'],['fieldRows === "inline" ? ADMIN_FORM_IDENTITY_COLUMN_WIDTHS.nameStatus[0]','fieldRows === "inline" ? "fill"']] as const;
  for(const[from,to]of inlineMutations){const mutant=executable.replace(from,to);assert.notEqual(mutant,executable);assert.throws(()=>{const owner=compilePresentation(mutant).ModuleEditorIdentitySection;verifyIdentity(owner);verifyFieldIdentity(owner);verifyInlineIdentity(owner);},"Inline identity is optional, unframed and delegated through current Field/Grid ports");}
  check(`Optional inline identity retains six native states and the common outer Panel, packs mixed tracks and rejects ${inlineMutations.length} contract mutations`,true);
  const beforeTokens=dependencies.ADMIN_FORM_IDENTITY_COLUMN_WIDTHS,mutationWidth=320;
  const isolatedTokens={nameStatus:[mutationWidth,beforeTokens.nameStatus[1]],nameSelectionStatus:[mutationWidth,beforeTokens.nameSelectionStatus[1],beforeTokens.nameSelectionStatus[2]]} as const;
  const IsolatedIdentity=compilePresentation(executable,isolatedTokens).ModuleEditorIdentitySection;
  const consumerFiles=consumers.filter(item=>["hero","content","cta","cards","featured","media-hub"].includes(item.kind)).map(item=>item.sourceFile);
  const beforeHashes=consumerFiles.map(path=>createHash("sha256").update(readFileSync(path)).digest("hex"));
  const representatives=[{consumer:"Hero 1/31",selection:"variant",fieldRows:"inline"},{consumer:"Content 107",fieldRows:"inline"},{consumer:"CTA",fieldRows:"inline"},{consumer:"Cards",fieldRows:"inline"},{consumer:"Featured 4"},{consumer:"Media Hub 13",selection:"section_key"},{consumer:"Content 174"}] as const;
  const native=(html:string)=>{const tree=pageCompositionAst("<main>"+html+"</main>");return [...tree.owned("input"),...tree.owned("select"),...tree.owned("option")].sort((a,b)=>a.pos-b.pos).map(node=>[node.tagName.getText(tree.tree),...["name","type","value","required","disabled","checked","selected"].map(name=>tree.attr(node,name))]);};
  for(const representative of representatives){
    const selection="selection" in representative?representative.selection:undefined;
    const child=selection?createElement("select",{name:selection,defaultValue:"saved"},createElement("option",{value:"saved"},"محفوظ")):undefined;
    const props={name:"اسم محفوظ طويل دون تغيير",nameLabel:"اسم الموديول",status:"published" as const,inputClassName:"native-control",...("fieldRows"in representative?{fieldRows:representative.fieldRows}:{})};
    const before=renderToStaticMarkup(createElement(exported.ModuleEditorIdentitySection,props,child)),changed=renderToStaticMarkup(createElement(IsolatedIdentity,props,child));
    assert.notEqual(changed,before,`${representative.consumer} must inherit the single canonical token change`);
    assert.ok("fieldRows"in representative?before.includes(`inline-size:${beforeTokens.nameStatus[0]}px`)&&changed.includes(`inline-size:${mutationWidth}px`):before.includes(`minmax(0,${beforeTokens.nameStatus[0]}px)`)&&changed.includes(`minmax(0,${mutationWidth}px)`),`${representative.consumer} inherits its approved port from the same identity owner`);
    assert.deepEqual(native(changed),native(before),`${representative.consumer} preserves exact native order, values and validation`);
    assert.equal(changed.replaceAll(`${mutationWidth}px`,`${beforeTokens.nameStatus[0]}px`).replace('data-admin-form-field-control-width="320"','data-admin-form-field-control-width="360"'),before,`${representative.consumer} changes only the shared name allocation`);
  }
  assert.deepEqual(consumerFiles.map(path=>createHash("sha256").update(readFileSync(path)).digest("hex")),beforeHashes,"Central propagation edits no actual consumer file");
  console.log(`EVIDENCE ${JSON.stringify({scope:"identity-central-token-propagation",owner:"ADMIN_FORM_IDENTITY_COLUMN_WIDTHS",from:beforeTokens.nameStatus[0],to:mutationWidth,representatives:representatives.map(item=>item.consumer),nativeOrder:"identical",validation:"identical",consumerFileChanges:0,productSourceChanges:0,execution:"in-memory dependency override of existing canonical owner only"})}`);
  check("One isolated identity-token change reaches the approved profiles of the same unchanged owner with identical native/validation contracts",true);
}

function createFeaturedAndFeedPresentationHarness(sourceOverrides = new Map<string, string>()) {
  const harness = createRemainingContentOwnerHarness(ROOT, { sourceOverrides, additionalPorts: new Map<string, unknown>([
    ["next/navigation", { usePathname: () => "/admin/pages-blocks/blocks", useRouter: () => ({}), useSearchParams: () => new URLSearchParams() }],
    ["next/link", { __esModule: true, default: ({ href, children }: { href: string; children: ReactNode }) => createElement("a", { href }, children) }],
    ["next/image", { __esModule: true, default: ({ src, alt }: { src: string; alt: string }) => createElement("img", { src, alt }) }],
  ]) });
  const Feedback = harness.load(resolve(ROOT, "src/components/admin/AdminFeedbackProvider.tsx"), undefined).default as
    typeof import("../src/components/admin/AdminFeedbackProvider.tsx").default;
  const Featured = harness.load(resolve(ROOT, "src/components/admin/page-blocks/FeaturedModuleEditClient.tsx"), undefined).default as
    typeof import("../src/components/admin/page-blocks/FeaturedModuleEditClient.tsx").default;
  const Feed = harness.load(resolve(ROOT, "src/components/admin/page-blocks/FeedModuleEditClient.tsx"), undefined).default as
    typeof import("../src/components/admin/page-blocks/FeedModuleEditClient.tsx").default;
  const { parseFeaturedModuleConfig } = harness.load(resolve(ROOT, "src/lib/featured-modules/config.ts"), undefined) as
    typeof import("../src/lib/featured-modules/config.ts");
  const { parseFeedModuleConfig } = harness.load(resolve(ROOT, "src/lib/feed-modules/parse-feed-config.ts"), undefined) as
    typeof import("../src/lib/feed-modules/parse-feed-config.ts");
  const identity = { id: 1, name: "اسم محفوظ", slug: "fixture", description: null, status: "published" };
  const fixture = { assignmentContext: { pages: [{ id: 1, title: "صفحة", slug: "fixture-page", path: "/fixture-page" }], assignments: [] }, updateAction: () => { throw Error("SSR does not save"); } };
  const category = { id: 1, slug: "fixture-category", name: "تصنيف", parentId: null, depth: 0 };
  const series = { id: 2, name: "سلسلة", slug: "fixture-series", categoryId: 1 };
  return {
    harness,
    featured(slug: string, variant: import("../src/lib/featured-modules/contract.ts").FeaturedPresentationVariant = "carousel", sourceKind: "categories" | "media-center" = "categories") {
      const config = parseFeaturedModuleConfig({ source: sourceKind === "categories" ? { kind: sourceKind, categorySlug: category.slug } : { kind: sourceKind, contentType: "news" }, presentation: { variant } });
      return renderToStaticMarkup(createElement(Feedback, null, createElement(Featured, {
        ...fixture, block: { ...identity, slug }, config,
        editorOptions: { categories: [{ ...category, scopeSlugs: [category.slug] }], items: [] },
      })));
    },
    feed(feedType: TopicsFeedType = "latest", suppliedConfig?: import("../src/lib/feed-modules/types.ts").FeedModuleConfig) {
      const config = suppliedConfig ?? parseFeedModuleConfig({ presentation: { title: "عنوان الخلاصة" }, query: { categorySlugs: [category.slug], seriesSlugs: [series.slug] } }, feedType);
      return renderToStaticMarkup(createElement(Feedback, null, createElement(Feed, {
        ...fixture, block: { ...identity, feed_type: feedType }, config,
        filterOptions: { categories: [category], series: [series], seriesByCategorySlug: { [category.slug]: [series] } },
      })));
    },
  };
}

function verifyFeaturedAndFeedTabPresentation() {
  const editors = createFeaturedAndFeedPresentationHarness();
  const { harness } = editors;
  const Switch = harness.load(resolve(ROOT, "src/components/admin/ui/AdminFormSwitch.tsx"), undefined).default as
    typeof import("../src/components/admin/ui/AdminFormSwitch.tsx").default;
  const { ADMIN_FORM_FIELD_CARD_PADDING_CLASS_NAMES: cardPadding } = harness.load(resolve(ROOT, "src/lib/admin/admin-ui-styles.ts"), undefined) as
    typeof import("../src/lib/admin/admin-ui-styles.ts");
  for (const [presentation, expectedSurface] of [[undefined, "card"], ["premium", "premium"], ["field", "premium"]] as const) {
    const rendered = renderToStaticMarkup(createElement(Switch, { label: "تصنيف", presentation, name: "category_slugs", value: "fixture-category", defaultChecked: true }));
    const dom = pageCompositionAst(`<main>${rendered}</main>`);
    const labels = dom.owned("label"), cards = dom.owned("section"), inputs = dom.owned("input");
    assert.equal(labels.length, 1);
    assert.equal(dom.attr(labels[0], "data-admin-form-switch-surface"), JSON.stringify(expectedSurface));
    assert.equal(cards.length, presentation ? 1 : 0);
    if (presentation) {
      const classes = dom.attr(cards[0], "class")?.slice(1, -1).split(" ") ?? [];
      assert.equal(classes.includes("p-3"), presentation === "premium");
      for (const token of cardPadding.self.split(" ")) assert.equal(classes.includes(token), presentation === "field");
    }
    assert.equal(inputs.length, 1);
    assert.equal(dom.attr(inputs[0], "name"), '"category_slugs"');
    assert.equal(dom.attr(inputs[0], "value"), '"fixture-category"');
    assert.equal(dom.attr(inputs[0], "role"), '"switch"');
    assert.equal(dom.attr(inputs[0], "checked"), '""');
  }
  const inspect = (html: string, tabs: readonly { id: string; label: string; headings: readonly string[]; fields?: readonly string[]; otherFunctionalHeadings?: boolean }[]) => {
    const dom = pageCompositionAst(`<main>${html}</main>`);
    const nav = dom.owned("button").filter(node => dom.attr(node, "role") === '"tab"');
    assert.deepEqual(nav.map(node => dom.attr(node, "data-admin-tab-id")), tabs.map(tab => JSON.stringify(tab.id)));
    const panels = dom.owned("div").filter(node => dom.attr(node, "role") === '"tabpanel"');
    assert.equal(panels.length, tabs.length);
    let textHeading = "";
    for (const [index, tab] of tabs.entries()) {
      assert.ok(nav[index].parent.getText(dom.tree).includes(tab.label), `Retain the navigation label for ${tab.id}`);
      const panel = panels.find(node => dom.attr(node, "id")?.endsWith(`-panel-${tab.id}"`));
      assert.ok(panel && ts.isJsxElement(panel.parent), `Missing ${tab.id} panel`);
      const headers = dom.owned("header").filter(node => dom.inside(node, panel.parent) && dom.attr(node, "data-admin-tab-section-heading") !== undefined);
      const ids = headers.map(header => dom.attr(header, "data-admin-tab-section-heading"));
      assert.equal(new Set(ids).size, headers.length, `${tab.id} retains only distinct functional Headers`);
      if (!tab.otherFunctionalHeadings) assert.equal(headers.length, tab.headings.length, `${tab.id} retains only distinct functional Headers`);
      const titles = headers.map(header => {
        const title = dom.owned("span").filter(node => dom.inside(node, header.parent) && dom.attr(node, "role") === '"heading"' && dom.attr(node, "aria-level") === '"2"');
        assert.equal(title.length, 1, `${tab.id} Header has one level-two title`);
        assert.ok(ts.isJsxElement(title[0].parent));
        return title[0].parent.children.map(child => child.getText(dom.tree)).join("").trim();
      });
      for (const title of tab.headings) {
        assert.equal(titles.filter(actual => actual === title).length, 1, `${tab.id} retains one expected Header ${title}`);
      }
      headers.forEach(header => {
        assert.equal(dom.attr(header, "data-admin-tab-section-presentation"), '"premium"');
      });
      assert.ok(dom.owned("div").some(node => dom.inside(node, panel.parent) && dom.attr(node, "data-admin-form-grid") !== undefined), `${tab.id} retains its shared Grid`);
      if (tab.id === "text") textHeading = headers[0].parent.getText(dom.tree);
      const fields = [...dom.owned("input"), ...dom.owned("select"), ...dom.owned("textarea")]
        .filter(node => dom.inside(node, panel.parent)).sort((a, b) => a.pos - b.pos).map(node => dom.attr(node, "name"));
      if (tab.fields) {
        const required = new Set(tab.fields.map(name => JSON.stringify(name)));
        assert.deepEqual(fields.filter(name => name !== undefined && required.has(name)), tab.fields.map(name => JSON.stringify(name)));
      }
    }
    assert.equal(dom.owned("button").filter(node => dom.attr(node, "type") === '"submit"').length, 1);
    return textHeading;
  };
  const text = MODULE_EDITOR_TAB_LABELS.text, visibility = MODULE_EDITOR_TAB_LABELS.visibility;
  const pages = { id: "pages", label: visibility, headings: ["الظهور في الصفحات"] };
  const feedTabs = [
    { id: "content", label: "مصدر المحتوى", headings: ["مصدر المحتوى", "التصنيفات", "السلاسل"], fields: ["feed_type", "category_slugs", "series_slugs"] },
    { id: "text", label: text, headings: [text], fields: ["widget_title", "eyebrow"] },
    { id: "presentation", label: "إعدادات العرض", headings: ["إعدادات العرض"], fields: ["limit", "latest_layout"] },
    { id: "formatting", label: CONTENT_ITEM_FORMATTING_LABEL_AR, headings: [CONTENT_ITEM_FORMATTING_LABEL_AR] },
    pages,
  ];
  for (const slug of ["fixture-featured", "media-featured-content-news"]) {
    const contentMetadata = getModuleEditorSectionMetadata("featured", "content", slug);
    assert.ok(contentMetadata?.navigationLabelAr);
    const featuredTabs = [
      // The dedicated Featured and switch guards own the exact Source/Selected Style composition.
      { id: "content", label: contentMetadata.navigationLabelAr, headings: ["إعدادات النمط المختار"], otherFunctionalHeadings: true },
      { id: "text", label: text, headings: [text], fields: ["eyebrow", "title", "presentation_description"] },
      { id: "presentation", label: CONTENT_ITEM_FORMATTING_LABEL_AR, headings: [CONTENT_ITEM_FORMATTING_LABEL_AR] },
      pages,
    ];
    const html = editors.featured(slug);
    const heading = inspect(html, featuredTabs);
    assert.ok(heading);
    assert.throws(() => inspect(html.replace(heading, heading + heading), featuredTabs), /distinct functional Headers/u);
  }
  const html = editors.feed();
  const heading = inspect(html, feedTabs);
  assert.ok(heading);
  assert.throws(() => inspect(html.replace(heading, ""), feedTabs), /distinct functional Headers/u);
  assert.throws(() => inspect(html.replace('name="feed_type"', 'name="detached_feed_type"'), feedTabs));
  check("Actual Featured and Feed editors retain canonical tab Headers, Grids and native field order; missing and duplicate Headers or detached fields fail", true);
  verifyFeaturedAndFeedCentralSwitchGeometry(editors);
  verifyFeaturedAndFeedCentralSectionSpacing(editors);
  verifyFeedCentralChoiceGridSpacing(editors);
  verifyFeaturedAndFeedCentralInlineFields(editors);
  verifyFeaturedAndFeedCompactFieldGeometry(editors);
}

type FeaturedAndFeedPresentationHarness = ReturnType<typeof createFeaturedAndFeedPresentationHarness>;

function isolatedPresentationChange(owner: string, originalValue: string, changedValue: string) {
  const source = read(owner);
  assert.equal(source.split(originalValue).length, 2, `${owner} must expose exactly one presentation setting to override`);
  return createFeaturedAndFeedPresentationHarness(new Map([[owner, source.replace(originalValue, changedValue)]]));
}

function verifyFeaturedAndFeedCentralSwitchGeometry(original: FeaturedAndFeedPresentationHarness) {
  const track = "relative inline-flex h-5 w-9 shrink-0";
  const changedTrack = "relative inline-flex h-6 w-10 shrink-0";
  const changed = isolatedPresentationChange("src/components/admin/ui/AdminFormSwitch.tsx", track, changedTrack);

  function switchNames(html: string, expectedTrack: string) {
    const dom = pageCompositionAst(`<main>${html}</main>`);
    return dom.owned("input").filter(node => dom.attr(node, "role") === '"switch"').map(node => {
      assert.ok(ts.isJsxElement(node.parent) && node.parent.openingElement.tagName.getText(dom.tree) === "span");
      assert.equal(dom.attr(node.parent.openingElement, "class"), JSON.stringify(expectedTrack), "Every switch must resolve its geometry from the same owner");
      return dom.attr(node, "name");
    });
  }
  function compare(before: string, after: string, required: readonly string[], excluded: readonly string[] = []) {
    const beforeNames = switchNames(before, track);
    assert.deepEqual(switchNames(after, changedTrack), beforeNames);
    for (const name of required) assert.ok(beforeNames.includes(JSON.stringify(name)), `Fixture must exercise the shared ${name} switch`);
    for (const name of excluded) assert.ok(!beforeNames.includes(JSON.stringify(name)), `Fixture must retain the ${name} hidden fallback`);
    assert.equal(after.replaceAll(`class="${changedTrack}"`, `class="${track}"`), before, "The isolated geometry change must preserve the remaining rendered DOM and every native field, value, option and order");
    return beforeNames.length;
  }

  const navigation = ["show_navigation_arrows", "show_navigation_dots", "navigation_autoplay"];
  let switchCount = compare(original.featured("fixture-featured"), changed.featured("fixture-featured"), navigation);
  switchCount += compare(original.featured("media-featured-content-news", "list"), changed.featured("media-featured-content-news", "list"), [], navigation);
  for (const type of ["latest", "popular", "categories", "series"] as const) {
    switchCount += compare(original.feed(type), changed.feed(type), ["category_slugs", "latest_show_arrows", "latest_show_dots", "series_show_arrows"]);
  }
  check(`One isolated AdminFormSwitch track change reaches ${switchCount} rendered switches across Featured Carousel/List and all four Feed types; all other DOM and native form output is identical`, true);
}

function verifyFeaturedAndFeedCentralSectionSpacing(original: FeaturedAndFeedPresentationHarness) {
  const changed = isolatedPresentationChange(
    "src/components/admin/ui/AdminFormRuntime.tsx",
    'density === "sections" ? "gap-5"',
    'density === "sections" ? "gap-6"',
  );
  const grids = (html: string) => {
    const dom = pageCompositionAst(`<main>${html}</main>`);
    const panels = dom.owned("div").filter(node => dom.attr(node, "role") === '"tabpanel"');
    return dom.owned("div").filter(node => dom.attr(node, "data-admin-form-grid") !== undefined).map(node => {
      const panel = panels.find(panel => dom.inside(node, panel.parent));
      return { tab: panel && dom.attr(panel, "id")?.match(/-panel-([^"]+)"/u)?.[1], classes: dom.attr(node, "class") ?? "" };
    });
  };
  function compare(before: string, after: string, requiredGridsByTab: Record<string, number>) {
    const originalGrids = grids(before);
    const applicable = originalGrids.filter(grid => grid.classes.split(" ").includes("gap-5"));
    for (const { classes } of applicable) {
      assert.deepEqual(classes.split(" ").filter(token => /^!?gap(?:-[xy])?-/u.test(token)), ["gap-5"], "Section-density Grids cannot override their shared spacing locally");
    }
    for (const [tab, count] of Object.entries(requiredGridsByTab)) {
      assert.equal(applicable.filter(grid => grid.tab === tab).length, count, `${tab} must keep its section-density Grid consumers`);
    }
    assert.ok(originalGrids.some(grid => grid.tab === "pages"), "Assignment Grids remain present");
    assert.ok(!applicable.some(grid => grid.tab === "pages"), "The assignment Grid retains its independent spacing");
    const changedGrids = originalGrids.map(grid => ({ ...grid, classes: grid.classes.replace(/(?<= )gap-5(?= )/u, "gap-6") }));
    assert.deepEqual(grids(after), changedGrids);
    const normalized = changedGrids.reduce((html, grid, index) =>
      grid.classes === originalGrids[index].classes ? html : html.replace(`class=${grid.classes}`, `class=${originalGrids[index].classes}`), after);
    assert.equal(normalized, before, "Grid spacing alone changes, with all native fields and their DOM order preserved");
    return applicable.length;
  }
  const count =
    compare(original.featured("fixture-featured"), changed.featured("fixture-featured"), { presentation: 1 }) +
    compare(original.feed(), changed.feed(), { content: 0, text: 1, presentation: 1, formatting: 1 });
  check(`One isolated section-density gap change reaches ${count} Grids across Featured and Feed without changing other Grids, DOM or native form output`, true);
}

function verifyFeedCentralChoiceGridSpacing(editors: FeaturedAndFeedPresentationHarness) {
  const spacing = "gap-x-3 gap-y-2";
  const changedSpacing = "gap-x-4 gap-y-3";
  const changed = isolatedPresentationChange(
    "src/components/admin/ui/AdminFormRuntime.tsx",
    `density === "compact" ? "${spacing}"`,
    `density === "compact" ? "${changedSpacing}"`,
  );

  function inspect(html: string, expectedSpacing: string) {
    const dom = pageCompositionAst(`<main>${html}</main>`);
    const group = dom.owned("div").find(node => dom.attr(node, "data-feed-content-scope") !== undefined);
    assert.ok(group, "Feed retains the dependent category and series choice groups");
    const grids = dom.owned("div").filter(node => dom.inside(node, group.parent) && dom.attr(node, "data-admin-form-grid") !== undefined);
    assert.equal(grids.length, 2);
    for (const grid of grids) {
      const classes = (dom.attr(grid, "class") ?? "").slice(1, -1).split(" ");
      assert.deepEqual(classes.filter(token => /^!?gap(?:-[xy])?-/u.test(token)), expectedSpacing.split(" "), "Choice groups inherit compact Grid spacing");
      for (const token of ["grid-cols-1", "sm:grid-cols-2", "xl:grid-cols-4"]) assert.ok(classes.includes(token), "Retain the responsive four-column Grid");
    }
    const fields = dom.owned("input").filter(node => dom.inside(node, group.parent));
    assert.deepEqual(fields.map(node => [dom.attr(node, "name"), dom.attr(node, "type"), dom.attr(node, "role"), dom.attr(node, "checked")]), [
      ['"category_slugs"', '"checkbox"', '"switch"', '""'],
      [undefined, '"checkbox"', undefined, undefined],
      ['"series_slugs"', '"checkbox"', undefined, '""'],
    ], "Keep the native order, selected choices, and distinct Switch and Checkbox semantics");
    const [category, allSeries, series] = fields;
    assert.equal(dom.attr(category, "value"), '"fixture-category"');
    assert.ok(dom.inside(category, grids[0].parent));
    assert.ok(dom.owned("label").some(node => dom.inside(category, node.parent) && dom.attr(node, "data-admin-form-switch-surface") === '"card"'), "Category choices use the shared Switch surface for groups");
    assert.ok(dom.attr(allSeries, "data-feed-series-all") !== undefined && dom.inside(allSeries, grids[1].parent));
    assert.equal(dom.attr(series, "value"), '"fixture-series"');
    assert.equal(dom.attr(series, "data-admin-checkbox-presentation"), '"native"');
    assert.ok(dom.inside(series, grids[1].parent));
    return grids.map(node => dom.attr(node, "class") ?? "");
  }

  const before = editors.feed(), after = changed.feed();
  const originalClasses = inspect(before, spacing), changedClasses = inspect(after, changedSpacing);
  const restored = changedClasses.reduce((html, classes, index) => html.replace(`class=${classes}`, `class=${originalClasses[index]}`), after);
  assert.equal(restored, before, "One shared Grid spacing edit reaches both choice groups and leaves all other DOM and ordered native output unchanged");

  const filterSource = "src/components/admin/page-blocks/FeedModuleFilterFields.tsx";
  for (const [from, to, reason] of [
    ['density="compact"', 'density="sections"', /Choice groups inherit compact Grid spacing/u],
    ['name="category_slugs"', 'name="category_slugs" presentation="field"', /Category choices use the shared Switch surface for groups/u],
  ] as const) {
    const original = read(filterSource);
    const mutant = original.replace(from, to);
    assert.notEqual(mutant, original);
    const rejected = createFeaturedAndFeedPresentationHarness(new Map([[filterSource, mutant]]));
    assert.throws(() => inspect(rejected.feed(), spacing), reason);
  }
  check("Both Feed choice groups inherit one shared Grid spacing edit with ordered native parity, and reject section density or single-field Switch surface regressions", true);
}

function verifyFeaturedAndFeedCentralInlineFields(original: FeaturedAndFeedPresentationHarness) {
  const owner = "src/lib/admin/admin-ui-styles.ts";
  const gap = "admin-inline-field:gap-x-[var(--admin-inline-field-gap)]";
  const largerGap = "admin-inline-field:gap-x-[calc(var(--admin-inline-field-gap)+0.25rem)]";
  const changed = isolatedPresentationChange(owner, gap, largerGap);
  const feedNames = [
    "feed_type", "limit", "latest_layout", "latest_density", "popular_layout", "popular_columns",
    "categories_layout", "categories_columns", "series_layout", "series_columns",
  ];
  const featuredNames = ["source_kind", "category_slug", "selection_mode", "item_limit", "items_per_view"];
  const inspect = (html: string, token: string, names: readonly string[]) => {
    const dom = pageCompositionAst('<main>' + html + '</main>');
    const fields = [...dom.owned("div"), ...dom.owned("label")].filter(node =>
      dom.attr(node, "data-admin-form-field-layout") === '"inline"');
    const native = [...dom.owned("input"), ...dom.owned("select")];
    for (const name of names) {
      const controls = native.filter(node => dom.attr(node, "name") === JSON.stringify(name) && dom.attr(node, "type") !== '"hidden"');
      assert.equal(controls.length, 1, name + " retains one native control");
      const ownerField = fields.find(node => dom.inside(controls[0], node.parent));
      assert.ok(ownerField && dom.attr(ownerField, "class")?.includes(token), name + " resolves inline spacing from the shared field owner");
    }
    for (const field of fields) assert.ok(dom.attr(field, "class")?.includes(token), "Inline field uses shared row spacing");
    return fields.length;
  };
  const compare = (before: string, after: string, names: readonly string[]) => {
    const count = inspect(before, gap, names);
    assert.equal(inspect(after, largerGap, names), count);
    assert.equal(after.replaceAll(largerGap, gap), before, "Only the owner token changes; DOM and native form output remain identical");
    return count;
  };
  const featuredCount = compare(original.featured("fixture-featured", "list"), changed.featured("fixture-featured", "list"), featuredNames);
  const feedCount = compare(original.feed(), changed.feed(), feedNames);
  const featuredSource = "src/components/admin/page-blocks/FeaturedModuleEditClient.tsx";
  const source = read(featuredSource);
  const stacked = source.replace(/(<AdminFormListboxSelect\b(?=[^>]*\bname="source_kind")[^>]*\blayout=)"inline"/u, '$1"stack"');
  assert.notEqual(stacked, source);
  const detached = createFeaturedAndFeedPresentationHarness(new Map([[featuredSource, stacked]]));
  assert.throws(() => inspect(detached.featured("fixture-featured", "list"), gap, featuredNames), /source_kind resolves inline spacing/u);
  check('One isolated Field row gap change reaches ' + (featuredCount + feedCount) + ' Featured and Feed rows and preserves native form output', true);
}

function verifyFeaturedAndFeedCompactFieldGeometry(editors: FeaturedAndFeedPresentationHarness) {
  const presentation = "src/components/admin/page-blocks/ModuleEditorPresentation.tsx";
  const styles = read("src/app/globals.css");
  const rowMinimum = "min-h-[var(--admin-inline-switch-row-min,0px)]";
  const changedMinimum = "min-h-[var(--admin-inline-switch-row-min,1px)]";
  const changedSwitch = isolatedPresentationChange("src/components/admin/ui/AdminFormSwitch.tsx", rowMinimum, changedMinimum);
  const source = read(presentation), marker = 'data-admin-field-geometry="compact"';
  const inspectScopeOwner = (candidate: string) => {
    const ast = pageCompositionAst(candidate);
    const markers = ast.owned("div").filter(node => ast.attr(node, "data-admin-field-geometry") !== undefined);
    assert.equal(markers.length, 1, "The existing Page Blocks Tabs owner declares one canonical field scope");
    const scope = markers[0]!;
    assert.equal(ast.attr(scope, "data-admin-field-geometry"), '"compact"');
    assert.equal(ast.attr(scope, "className"), "{ADMIN_FORM_STACK_CLASS_NAME}");
    assert.ok(ts.isJsxElement(scope.parent) && scope.parent.children.some(child => ts.isJsxExpression(child) && child.expression?.getText(ast.tree) === "tab.content"));
    assert.ok(ts.isJsxElement(scope.parent.parent) && scope.parent.parent.openingElement.tagName.getText(ast.tree) === "AdminFormSection", "Only the actual tab content boundary owns the shared geometry scope");
  };
  inspectScopeOwner(source);
  for (const mutant of [source.replace(marker, ""), source.replace(marker, 'data-admin-field-geometry="default"'), source.replace("{tab.content}</div>", "{null}</div>"), source.replace(marker, 'data-local-field-geometry="compact"')]) {
    assert.notEqual(mutant, source);
    assert.throws(() => inspectScopeOwner(mutant));
  }
  assert.ok(!read("src/lib/page-composition/module-registry-metadata.ts").includes("fieldGeometry:"), "Registry metadata no longer duplicates the canonical Tabs geometry default");
  const ordinary = isolatedPresentationChange(presentation, marker, "");

  function inspectSharedStyles(css: string) {
    const rules = [...css.matchAll(/^\[data-admin-field-geometry="compact"\]([^{]*)\{([^{}]*)\}/gmu)];
    assert.equal(rules.length, 1, "Only the shared profile variables remain; control and row geometry stay at their owners");
    const profile = rules.find(([, selector]) => selector.trim() === "")?.[2] ?? "";
    assert.match(profile, /--admin-inline-label-flex:\s*1 1 auto;/u, "Use the caption's natural width before wrapping");
    assert.match(profile, /--admin-inline-switch-row-min:\s*calc\(var\(--spacing\)\s*\*\s*9\);/u, "Define the shared optional 36px switch row without enlarging its track");
    assert.doesNotMatch(profile, /--admin-inline-(?:number-basis|control-flex)\s*:/u, "Numeric and Listbox widths remain at the existing field ports");
    assert.ok(rules.every(([, selector, declarations]) => !selector.includes("data-admin-form-switch-surface") && !/(?:padding-block|align-self|block-size)\s*:/u.test(declarations)), "Preserve the owner inset, Grid row alignment and grouped Switch surfaces");
    assert.ok(rules.every(([, , declarations]) => !/inline-size\s*:/u.test(declarations)), "Listbox sizing remains at the existing control owner");
  }
  inspectSharedStyles(styles);
  for (const [from, to, reason] of [
    ["--admin-inline-label-flex: 1 1 auto;", "--admin-inline-label-flex: 1 1 5rem;", /caption's natural width/u],
    ['--admin-inline-switch-row-min: calc(var(--spacing) * 9);', '--admin-inline-switch-row-min: calc(var(--spacing) * 8);', /36px switch row/u],
    ['--admin-inline-switch-row-min: calc(var(--spacing) * 9);', '--admin-inline-switch-row-min: calc(var(--spacing) * 11);', /36px switch row/u],
  ] as const) {
    const mutant = styles.replace(from, to);
    assert.notEqual(mutant, styles);
    assert.throws(() => inspectSharedStyles(mutant), reason);
  }
  for (const [selector, declarations, reason] of [
    ['[data-admin-form-card]', 'padding-block: 0.25rem;', /Only the shared profile variables/u],
    ['[data-admin-form-card]', 'align-self: start; block-size: auto;', /Only the shared profile variables/u],
    ['[data-admin-form-switch-surface="premium"]', 'color: inherit;', /Only the shared profile variables/u],
    ['[data-admin-form-listbox] [role="combobox"]', 'inline-size: 100%;', /Only the shared profile variables/u],
    ['[data-admin-form-field-control]', 'max-inline-size: 7rem;', /Only the shared profile variables/u],
    ['[data-admin-form-listbox][data-admin-form-field-layout="inline"]', '--admin-inline-control-flex: 1 1 7rem;', /Only the shared profile variables/u],
  ] as const) {
    const mutant = styles + `\n[data-admin-field-geometry="compact"] ${selector} { ${declarations} }\n`;
    assert.throws(() => inspectSharedStyles(mutant), reason);
  }

  function inspect(html: string, expected: Readonly<Record<string, readonly string[]>>) {
    const dom = pageCompositionAst(`<main>${html}</main>`);
    const panels = dom.owned("div").filter(node => dom.attr(node, "role") === '"tabpanel"');
    const scopes = dom.nodes.filter(node => dom.attr(node, "data-admin-field-geometry") !== undefined);
    const controls = [...dom.owned("input"), ...dom.owned("select")];
    assert.equal(scopes.length, panels.length, "Every actual Page Blocks tab has one canonical compact field scope");
    for (const panel of panels) assert.equal(scopes.filter(node => dom.inside(node, panel.parent)).length, 1, "A compact scope cannot leak outside its tab content or be duplicated");
    for (const [tab, names] of Object.entries(expected)) {
      const panel = panels.find(node => dom.attr(node, "id")?.endsWith(`-panel-${tab}"`));
      assert.ok(panel, `${tab} tab remains mounted`);
      const ownScopes = scopes.filter(node => dom.inside(node, panel.parent));
      assert.equal(ownScopes.length, 1, `${tab} must have exactly one compact field scope`);
      const scope = ownScopes[0]!;
      assert.equal(dom.attr(scope, "data-admin-field-geometry"), '"compact"');
      for (const name of names) {
        const boundControls = controls.filter(node => dom.attr(node, "name") === JSON.stringify(name));
        assert.ok(boundControls.length && boundControls.every(node => dom.inside(node, scope.parent)), `${name} keeps its native binding within ${tab}`);
      }
    }
  }
  function inspectCompactReferenceControls(html: string) {
    const dom = pageCompositionAst(`<main>${html}</main>`);
    const scopes = dom.owned("div").filter(node => dom.attr(node, "data-admin-field-geometry") === '"compact"');
    const insideScope = (node: ts.Node) => scopes.some(scope => dom.inside(node, scope.parent));
    const numbers = dom.owned("input").filter(node => insideScope(node) && dom.attr(node, "type") === '"number"');
    const outputs = dom.owned("output").filter(insideScope);
    for (const control of [...numbers, ...outputs]) {
      const classes = dom.attr(control, "class") ?? "";
      assert.ok(classes.includes("h-9 min-h-9") && !classes.includes("min-h-11"), "The reference numeric controls render the shared 36px token");
      const field = [...dom.owned("label"), ...dom.owned("div")].find(node => dom.attr(node, "data-admin-form-field") !== undefined && dom.inside(control, node.parent));
      assert.ok(field && dom.attr(field, "class")?.includes("admin-inline-field:[--admin-inline-control-flex:0_1_5rem]"), "Numeric width uses the existing 80px field port rather than a scoped cap");
      if (control.tagName.getText(dom.tree) === "input") for (const token of ["appearance:textfield", "-webkit-inner-spin-button", "-webkit-outer-spin-button"]) assert.ok(classes.includes(token), "Native Numbers retain the shared no-spinner token");
    }
    const listboxes = dom.owned("div").filter(node => insideScope(node) && dom.attr(node, "data-admin-listbox-sizing") !== undefined);
    assert.ok(listboxes.length > 0);
    for (const listbox of listboxes) {
      const trigger = dom.owned("button").find(node => dom.inside(node, listbox.parent) && dom.attr(node, "role") === '"combobox"');
      assert.ok(trigger);
      assert.ok(dom.attr(trigger, "class")?.includes("flex h-9 cursor-pointer"), "Reference Listboxes render the shared 36px trigger token");
      assert.equal(dom.attr(trigger, "class")?.includes("flex h-11 cursor-pointer"), false);
    }
  }

  const featured = {
    content: ["presentation_variant", "source_kind", "category_slug", "selection_mode", "item_limit", "items_per_view", "show_navigation_arrows", "show_navigation_dots", "navigation_autoplay"],
  };
  const feed = {
    content: ["feed_type", "category_slugs", "series_slugs"],
    presentation: ["limit", "latest_layout", "popular_layout", "categories_layout", "series_layout"],
  };
  const cases = [
    [featured, (harness: FeaturedAndFeedPresentationHarness) => harness.featured("fixture-featured", "carousel")],
    [featured, (harness: FeaturedAndFeedPresentationHarness) => harness.featured("media-featured-content-news", "list")],
    [feed, (harness: FeaturedAndFeedPresentationHarness) => harness.feed()],
  ] as const;
  let labelledSwitchRows = 0;
  for (const [expected, render] of cases) {
    const active = render(editors), omitted = render(ordinary);
    inspect(active, expected);
    inspectCompactReferenceControls(active);
    assert.equal(active.replaceAll(' data-admin-field-geometry="compact"', ""), omitted, "Omitting the shared profile changes only the geometry scope and preserves ordered native controls");
    assert.throws(() => inspect(omitted, expected), /Every actual Page Blocks tab/u);
    const outside = '<div data-admin-field-geometry="compact"></div>' + active;
    assert.throws(() => inspect(outside, expected), /Every actual Page Blocks tab/u);
    const dom = pageCompositionAst(`<main>${active}</main>`);
    const inlineLabels = dom.owned("label").filter(node => dom.attr(node, "data-admin-form-switch-layout") === '"inline"');
    const labelled = inlineLabels.filter(node => ts.isJsxElement(node.parent) && dom.children(node.parent).some(child => {
      const opening = ts.isJsxElement(child) ? child.openingElement : child;
      return opening.tagName.getText(dom.tree) === "span" && dom.attr(opening, "class") !== '"sr-only"' && !dom.attr(opening, "class")?.includes("inline-flex");
    }));
    const inlineSwitches = labelled.length;
    labelledSwitchRows += inlineSwitches;
    assert.equal(active.split(rowMinimum).length - 1, inlineSwitches, "Only labelled embedded inline Switch rows use the optional owner minimum");
    const changed = render(changedSwitch);
    assert.equal(changed.split(changedMinimum).length - 1, inlineSwitches);
    assert.equal(changed.replaceAll(changedMinimum, rowMinimum), active, "The shared Switch row setting changes no native field or track");
  }
  assert.ok(labelledSwitchRows > 0, "The cases cover actual labelled rows as well as label-hidden toolbar controls");

  const { harness } = editors;
  const stylesModule = harness.load(resolve(ROOT, "src/lib/admin/admin-ui-styles.ts"), undefined) as typeof import("../src/lib/admin/admin-ui-styles.ts");
  assert.deepEqual(stylesModule.ADMIN_FORM_CONTROL_HEIGHT_CLASS_NAMES, { default: "h-11", compact: "h-9" }, "Reference adoption does not change shared control defaults");
  assert.ok(stylesModule.adminFormFieldClassName().includes("min-h-11"));
  const { default: ListboxField } = harness.load(resolve(ROOT, "src/components/admin/ui/AdminFormListboxSelect.tsx"), undefined) as typeof import("../src/components/admin/ui/AdminFormListboxSelect.tsx");
  const defaultListbox = renderToStaticMarkup(createElement(ListboxField, { name: "outside-profile", label: "تسمية مستقلة", options: [{ value: "saved", label: "محفوظ" }], defaultValue: "saved" }));
  assert.ok(defaultListbox.includes("flex h-11 cursor-pointer") && !defaultListbox.includes("flex h-9 cursor-pointer"), "An ordinary Listbox outside the profile retains44px when no compact port is selected");
  for (const [file, from, to, render, reason] of [
    ["src/components/admin/page-blocks/FeaturedModuleEditClient.tsx", 'controlSize="compact"', 'controlSize="default"', (probe: FeaturedAndFeedPresentationHarness) => probe.featured("fixture-featured"), /36px trigger token/u],
    ["src/components/admin/page-blocks/FeaturedModuleEditClient.tsx", 'ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME, "compact"', 'ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME, "default"', (probe: FeaturedAndFeedPresentationHarness) => probe.featured("fixture-featured", "list"), /36px token/u],
    ["src/components/admin/page-blocks/FeedPresentationVariantFields.tsx", 'ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME, "compact"', '"", "compact"', (probe: FeaturedAndFeedPresentationHarness) => probe.feed(), /no-spinner token/u],
  ] as const) {
    const source = read(file), mutant = source.replace(from, to);
    assert.notEqual(mutant, source);
    assert.throws(() => inspectCompactReferenceControls(render(createFeaturedAndFeedPresentationHarness(new Map([[file, mutant]])))), reason);
  }
  const { AdminFormGrid: Grid } = harness.load(resolve(ROOT, "src/components/admin/ui/AdminFormRuntime.tsx"), undefined) as
    typeof import("../src/components/admin/ui/AdminFormRuntime.tsx");
  const Card = harness.load(resolve(ROOT, "src/components/admin/ui/AdminCard.tsx"), undefined).default as
    typeof import("../src/components/admin/ui/AdminCard.tsx").default;
  const child = createElement("input", { name: "example", defaultValue: "same" });
  const baseProps = { children: null };
  assert.match(renderToStaticMarkup(createElement(Grid, { ...baseProps, fieldContainers: true }, child)), /data-admin-form-field-card-grid=""/u);
  assert.doesNotMatch(renderToStaticMarkup(createElement(Grid, { ...baseProps, fieldContainers: true, presentation: "control-cards" }, child)), /data-admin-form-field-card-grid=/u);
  assert.doesNotMatch(renderToStaticMarkup(createElement(Grid, baseProps, child)), /data-admin-form-field-card-grid=/u);
  for (const surface of ["field", "premium", undefined] as const) {
    const html = renderToStaticMarkup(createElement(Card, { ...baseProps, presentation: surface }, child));
    assert.match(html, /data-admin-form-card=""/u);
    assert.equal(html.includes('data-admin-form-inline-frame=""'), surface === "field", "Only the field surface opts in to the field frame");
    assert.doesNotMatch(html, /data-admin-form-card-content-alignment=|(?:^|\s)content-center(?:\s|$)/u, "Omitted content alignment preserves the Card default");
  }
  verifyFeaturedAndFeedGridCardAlignment(editors);
  verifyFeaturedSourceIntrinsicListboxes(editors);
  check("Canonical Page Blocks Tabs scope reaches every actual Featured/Feed tab, preserves specialized controls and outside Admin defaults, and rejects missing or leaked scope", true);
}

function verifyFeaturedSourceIntrinsicListboxes(editors: FeaturedAndFeedPresentationHarness) {
  const sourceFile = "src/components/admin/page-blocks/FeaturedModuleEditClient.tsx";
  const inspect = (html: string, sourceKind: "categories" | "media-center") => {
    const dom = pageCompositionAst(`<main>${html}</main>`);
    const names = ["source_kind", sourceKind === "categories" ? "category_slug" : "content_type", "selection_mode"];
    for (const name of names) {
      const native = dom.owned("select").filter(node => dom.attr(node, "name") === JSON.stringify(name));
      assert.equal(native.length, 1, `Featured retains the native ${name} Listbox`);
      const row = dom.owned("div").find(node => dom.attr(node, "data-admin-form-listbox") !== undefined && dom.inside(native[0], node.parent));
      assert.ok(row && dom.attr(row, "data-admin-form-field-layout") === '"inline"');
      const control = dom.owned("div").filter(node => dom.inside(node, row.parent) && dom.attr(node, "data-admin-listbox-sizing") !== undefined);
      assert.equal(control.length, 1);
      assert.equal(dom.attr(control[0], "data-admin-listbox-sizing"), '"content"', `${name} delegates content sizing to the existing Listbox owner`);
      const trigger = dom.owned("button").find(node => dom.inside(node, control[0].parent) && dom.attr(node, "role") === '"combobox"');
      assert.ok(trigger && dom.attr(trigger, "class")?.includes("flex h-9 cursor-pointer"), `${name} adopts the reference 36px Listbox token`);
      const className = dom.attr(row, "class") ?? "";
      for (const token of ["admin-inline-field:[--admin-inline-label-flex:1_1_auto]", "admin-inline-field:[--admin-inline-control-flex:0_1_auto]"]) assert.ok(className.includes(token), `${name} inherits the intrinsic Listbox row port`);
    }
    const style = dom.owned("select").find(node => dom.attr(node, "name") === '"presentation_variant"');
    assert.ok(style);
    const styleRow = dom.owned("div").find(node => dom.attr(node, "data-admin-form-listbox") !== undefined && dom.inside(style, node.parent));
    assert.ok(styleRow);
    const styleSizing = dom.owned("div").find(node => dom.inside(node, styleRow.parent) && dom.attr(node, "data-admin-listbox-sizing") !== undefined);
    assert.ok(styleSizing && dom.attr(styleSizing, "data-admin-listbox-sizing") === '"full"', "Featured style retains its independent full-width 224px field-card contract");
    const styleTrigger = dom.owned("button").find(node => dom.inside(node, styleSizing.parent) && dom.attr(node, "role") === '"combobox"');
    assert.ok(styleTrigger && dom.attr(styleTrigger, "class")?.includes("flex h-9 cursor-pointer"), "Featured's224px style field adopts36px without changing its width contract");
  };
  for (const sourceKind of ["categories", "media-center"] as const) inspect(editors.featured("fixture-featured", "carousel", sourceKind), sourceKind);
  const source = read(sourceFile);
  for (const [from, to, reason] of [
    ['inlineControlWidth="intrinsic"', '', /inherits the intrinsic Listbox row port/u],
    ['sizing="content"', 'sizing="full"', /delegates content sizing/u],
  ] as const) {
    const mutant = source.replace(from, to);
    assert.notEqual(mutant, source);
    const detached = createFeaturedAndFeedPresentationHarness(new Map([[sourceFile, mutant]]));
    assert.throws(() => inspect(detached.featured("fixture-featured"), "categories"), reason);
  }
}

function verifyFeaturedAndFeedGridCardAlignment(editors: FeaturedAndFeedPresentationHarness) {
  const gridOwner = "src/components/admin/ui/AdminFormRuntime.tsx";
  const cardOwner = "src/components/admin/ui/AdminCard.tsx";
  const changedGrid = isolatedPresentationChange(gridOwner, "items-stretch [&>*]:self-stretch", "items-center [&>*]:self-center");
  const changedCard = isolatedPresentationChange(cardOwner, "grid content-center", "grid content-start");
  const classTokens = (dom: ReturnType<typeof pageCompositionAst>, node: ts.JsxOpeningLikeElement) => (dom.attr(node, "class") ?? "").slice(1, -1).replaceAll("&amp;", "&").replaceAll("&gt;", ">").split(" ");
  const inspectFeed = (html: string, centered: string = "content-center", stretch: string = "items-stretch") => {
    const dom = pageCompositionAst(`<main>${html}</main>`);
    const root = dom.owned("div").find(node => dom.attr(node, "data-feed-presentation-controls") !== undefined);
    assert.ok(root, "Feed retains the existing presentation-controls root");
    const grids = dom.owned("div").filter(node => dom.inside(node, root.parent) && dom.attr(node, "data-admin-form-grid") !== undefined);
    assert.equal(grids.length, 1);
    assert.equal(dom.attr(grids[0], "data-admin-form-grid"), '"equal-height-columns"', "Feed rows delegate equal-height framing to the shared Grid");
    const gridClasses = classTokens(dom, grids[0]);
    assert.ok(gridClasses.includes(stretch));
    assert.ok(gridClasses.includes(stretch === "items-stretch" ? "[&>*]:self-stretch" : "[&>*]:self-center"));
    for (const token of ["grid-cols-1", "md:grid-cols-2", "xl:grid-cols-3", "gap-5"]) assert.ok(gridClasses.includes(token), "Preserve Feed's column and section spacing contracts");
    const cards = dom.owned("section").filter(node => dom.inside(node, root.parent) && dom.attr(node, "data-admin-form-card") !== undefined);
    assert.ok(cards.length > 0);
    for (const card of cards) {
      assert.equal(dom.attr(card, "data-admin-form-card-content-alignment"), '"center"', "Every setting Card delegates content alignment to its shared owner");
      const classes = classTokens(dom, card);
      assert.ok(classes.includes("grid") && classes.includes(centered));
      assert.equal(classes.includes("self-start"), false, "No setting Card overrides its shared Grid row alignment");
    }
    const fields = [...dom.owned("input"), ...dom.owned("select")].filter(node => dom.inside(node, root.parent));
    assert.ok(fields.length > 0);
    for (const field of fields) assert.ok(cards.some(card => dom.inside(field, card.parent)), "All original mounted settings remain inside the shared Cards");
    return cards.length;
  };
  const before = editors.feed();
  const count = inspectFeed(before);
  const cardAfter = changedCard.feed(), gridAfter = changedGrid.feed();
  assert.equal(inspectFeed(cardAfter, "content-start"), count);
  assert.equal(cardAfter.replaceAll("grid content-start", "grid content-center"), before, "One Card alignment edit propagates through every Feed setting without changing other markup or native fields");
  assert.equal(inspectFeed(gridAfter, "content-center", "items-center"), count);
  assert.equal(gridAfter.replaceAll("items-center [&amp;&gt;*]:self-center", "items-stretch [&amp;&gt;*]:self-stretch"), before, "One Grid alignment edit reaches the Feed row contract without changing other markup or native fields");

  const featured = pageCompositionAst(`<main>${editors.featured("fixture-featured", "carousel")}</main>`);
  const grids = featured.owned("div").filter(node => featured.attr(node, "data-admin-form-field-card-grid") !== undefined);
  const controls = featured.owned("input").filter(node => ["items_per_view", "show_navigation_arrows", "show_navigation_dots", "navigation_autoplay"].some(name => featured.attr(node, "name") === JSON.stringify(name)));
  assert.ok(controls.length > 0);
  for (const field of controls) {
    const grid = grids.find(candidate => featured.inside(field, candidate.parent));
    assert.ok(grid, "Featured style settings retain the shared field-container Grid");
    assert.equal(featured.attr(grid, "data-admin-form-grid"), '"aligned-fields"');
    assert.ok(classTokens(featured, grid).includes("items-stretch"), "Featured aligned field cards preserve the Grid-owned row alignment");
  }
  for (const [file, from, to, reason] of [
    ["src/components/admin/page-blocks/FeedPresentationVariantFields.tsx", 'presentation="equal-height-columns"', 'presentation="plain"', /Feed rows delegate/u],
    ["src/components/admin/page-blocks/FeedPresentationVariantFields.tsx", 'contentAlignment="center"', '', /Every setting Card/u],
    ["src/components/admin/page-blocks/FeedPresentationVariantFields.tsx", 'contentAlignment="center"', 'contentAlignment="center" className="self-start"', /No setting Card overrides/u],
  ] as const) {
    const source = read(file), mutant = source.replace(from, to);
    assert.notEqual(mutant, source);
    assert.throws(() => inspectFeed(createFeaturedAndFeedPresentationHarness(new Map([[file, mutant]])).feed()), reason);
  }
  check(`Shared Grid/Card alignment reaches ${count} Feed setting cards and Featured's aligned field cards, preserving defaults and rejecting local or global row overrides`, true);
}

function verifyAboutApproachTextTab() {
  const harness = createRemainingContentOwnerHarness(ROOT, { additionalPorts: new Map<string, unknown>([
    ["next/navigation", { usePathname: () => "/admin/pages-blocks/blocks/content/4", useRouter: () => ({}), useSearchParams: () => new URLSearchParams("tab=content") }],
    ["next/link", { __esModule: true, default: ({ href, children }: { href: string; children: ReactNode }) => createElement("a", { href }, children) }],
    ["next/image", { __esModule: true, default: ({ src, alt }: { src: string; alt: string }) => createElement("img", { src, alt }) }],
  ]) });
  const Editor = harness.load(resolve(ROOT, "src/components/admin/page-blocks/ContentModuleEditClient.tsx"), undefined).default as
    typeof import("../src/components/admin/page-blocks/ContentModuleEditClient.tsx").default;
  const Feedback = harness.load(resolve(ROOT, "src/components/admin/AdminFeedbackProvider.tsx"), undefined).default as
    typeof import("../src/components/admin/AdminFeedbackProvider.tsx").default;
  const { asAboutApproachConfig } = harness.load(resolve(ROOT, "src/lib/page-blocks/configs.ts"), undefined) as
    typeof import("../src/lib/page-blocks/configs.ts");
  const eyebrowValue = "نص تمهيدي محفوظ", titleValue = "منهج — عمل";
  const html = renderToStaticMarkup(createElement(Feedback, null, createElement(Editor, {
    block: { id: 4, name: "منهج العمل", slug: "about-approach", variant: "about-approach", style_preset: null, description: null, status: "published", updated_at: "2026-11-10T00:00:00Z" },
    config: asAboutApproachConfig({ title: titleValue, eyebrow: eyebrowValue }),
    assignmentContext: { pages: [], assignments: [] },
    projectDetailHeroEditorLinks: null,
    topicCategoryOptions: [],
    updateAction: () => { throw Error("SSR does not save"); },
  })));
  const inspect = (candidate: string) => {
    const dom = pageCompositionAst(`<main>${candidate}</main>`);
    const tab = dom.owned("button").find(node => dom.attr(node, "data-admin-tab-id") === '"content"');
    const panel = dom.owned("div").find(node => dom.attr(node, "role") === '"tabpanel"' && dom.attr(node, "id")?.endsWith('-panel-content"'));
    assert.ok(tab && tab.parent.getText(dom.tree).includes(MODULE_EDITOR_TAB_LABELS.text) && panel && ts.isJsxElement(panel.parent));
    const headers = dom.owned("header").filter(node => dom.inside(node, panel.parent));
    assert.equal(headers.length, 1, "About Approach text tab has exactly one Header");
    assert.equal(dom.attr(headers[0], "data-admin-tab-section-heading"), '"content"');
    assert.ok(headers[0].parent.getText(dom.tree).includes(MODULE_EDITOR_TAB_LABELS.text));
    const controls = [...dom.owned("input"), ...dom.owned("textarea")].filter(node => dom.inside(node, panel.parent));
    const unnamed = controls.filter(node => dom.attr(node, "name") === undefined);
    assert.equal(unnamed.length, 2);
    assert.ok(unnamed.every(node => dom.attr(node, "role") === '"switch"'), "Only the two visibility switches project separate named hidden values");
    const fields = controls.filter(node => dom.attr(node, "name") !== undefined);
    assert.deepEqual(fields.map(node => dom.attr(node, "name")).sort(), [
      '"eyebrow"', '"eyebrow_alignment"', '"eyebrow_bold"', '"show_eyebrow"', '"show_title"', '"title"', '"title_alignment"', '"title_bold"',
    ]);
    const eyebrow = fields.find(node => dom.attr(node, "name") === '"eyebrow"');
    const title = fields.find(node => dom.attr(node, "name") === '"title"');
    assert.ok(eyebrow && title && eyebrow.tagName.getText(dom.tree) === "input" && title.tagName.getText(dom.tree) === "textarea");
    assert.equal(dom.attr(eyebrow, "value"), JSON.stringify(eyebrowValue));
    assert.ok(title.parent.getText(dom.tree).includes(titleValue), "The original title separator and native value are retained");
    assert.ok(dom.attr(eyebrow, "class")?.includes("h-9 min-h-9"));
    for (const token of ["h-9", "field-sizing-fixed", "resize-y", "overflow-auto"]) {
      assert.ok((dom.attr(title, "class") ?? "").replace(/^"|"$/gu, "").split(/\s+/u).includes(token), `Title retains ${token}`);
    }
    assert.ok(!panel.parent.getText(dom.tree).includes("لفصل جزئي العنوان بصريًا"));
    return headers[0].parent.getText(dom.tree);
  };
  const header = inspect(html);
  for (const mutant of [html.replace(header, ""), html.replace(header, header + header), html.replace("resize-y", "resize-none"), html.replace('name="title"', 'name="lost_title"'), html.replaceAll("h-9", "h-11")]) {
    assert.notEqual(mutant, html);
    assert.throws(() => inspect(mutant));
  }
  check("Actual About Approach uses one titled Text tab, matched compact resizable title, and exact native bindings; five regressions are rejected", true);
}

async function verifyCompactInlineDefaults() {
    await verifyHeroVisibilityAdapter();
    verifyAboutApproachTextTab();
    const sourceFile = "src/components/admin/page-blocks/ModuleEditorPresentation.tsx";
    const tree = ts.createSourceFile(sourceFile, read(sourceFile), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const row = tree.statements.find((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === "ModuleEditorVisibilityAlignRow");
    assert.ok(row && !read(sourceFile).includes("MODULE_EDITOR_CONTROL_CARD_CLASS_NAME"));
    const referenceFile = resolveModuleEditorCompositionApplicability("about-approach", "content")!.reference.source.sourceFile;
    const graph = collectExecutableSourceGraph({ root: ROOT, entrySourceFiles: [referenceFile], symbolAware: true });
    for (const binding of [
      { sourceFile, exportNames: ["ModuleEditorVisibilityAlignRow"] },
      { sourceFile: "src/components/admin/ui/AdminCard.tsx", exportNames: ["default"] },
      { sourceFile: "src/components/admin/ui/AdminForm.tsx", exportNames: ["AdminFormControlHeader"] },
      { sourceFile: "src/components/admin/ui/AdminFormSwitch.tsx", exportNames: ["default"] },
      { sourceFile: "src/components/admin/ui/AdminTextFormatControls.tsx", exportNames: ["default"] },
    ]) assert.ok(graphUsesExecutableBinding({ root: ROOT, graph, bindings: [binding] }), `The actual reference resolves ${binding.sourceFile}`);
    const referenceTree = ts.createSourceFile(referenceFile, read(referenceFile), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const referenceRows: ts.JsxElement[] = [];
    const findReferenceRows = (node: ts.Node) => {
      if (ts.isJsxElement(node) && node.openingElement.tagName.getText(referenceTree) === "ModuleEditorVisibilityAlignRow") referenceRows.push(node);
      ts.forEachChild(node, findReferenceRows);
    };
    findReferenceRows(referenceTree);
    assert.equal(referenceRows.length, 2, "The reference is its two native short-text rows, not a whole-editor approval");
    const sourceAttribute = (node: ts.JsxOpeningElement | ts.JsxSelfClosingElement, name: string) => {
      const value = node.attributes.properties.find((property): property is ts.JsxAttribute => ts.isJsxAttribute(property) && property.name.getText(referenceTree) === name)?.initializer;
      return value && ts.isStringLiteral(value) ? value.text : undefined;
    };
    for (const [index, field] of ["eyebrow", "title"].entries()) {
      const element = referenceRows[index];
      assert.equal(sourceAttribute(element.openingElement, "presentation"), undefined);
      for (const [attribute, expected] of Object.entries({ showName: `show_${field}`, boldName: `${field}_bold`, alignmentName: `${field}_alignment` })) assert.equal(sourceAttribute(element.openingElement, attribute), expected);
      assert.ok(element.children.some(child => ts.isJsxSelfClosingElement(child) && ["input", "textarea"].includes(child.tagName.getText(referenceTree)) && sourceAttribute(child, "name") === field), "Native input remains directly owned by the reference row");
    }
    const textConsumerFiles = [
      "AboutCtaModuleEditor", "AboutPrinciplesModuleEditor", "ProjectsHubFeaturedModuleEditor", "ProjectsHubListingModuleEditor",
    ].map(name => `src/components/admin/page-blocks/editors/${name}.tsx`);
    const inspectTextSurfaces = (file: string, source: string) => {
      const consumer = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      const names = new Map<string, string>();
      for (const statement of consumer.statements.filter(ts.isImportDeclaration)) {
        if (!ts.isStringLiteral(statement.moduleSpecifier)) continue;
        const owner = resolve(ROOT, dirname(file), statement.moduleSpecifier.text);
        const shared = owner === resolve(ROOT, sourceFile.replace(/\.tsx$/u, ""));
        const ui = owner === resolve(ROOT, "src/components/admin/ui");
        const imports = statement.importClause?.namedBindings;
        if ((!shared && !ui) || !imports || !ts.isNamedImports(imports)) continue;
        for (const entry of imports.elements) names.set(entry.name.text, (entry.propertyName ?? entry.name).text);
      }
      const elements: ts.JsxElement[] = [];
      const collect = (node: ts.Node) => { if (ts.isJsxElement(node)) elements.push(node); ts.forEachChild(node, collect); };
      collect(consumer);
      const canonical = (node: ts.JsxElement) => names.get(node.openingElement.tagName.getText(consumer)) ?? node.openingElement.tagName.getText(consumer);
      const isSurface = (node: ts.Node): node is ts.JsxElement => ts.isJsxElement(node) && ["ModuleEditorSection", "AdminFormSection", "AdminCard"].includes(canonical(node));
      const inside = (outer: ts.Node, inner: ts.Node) => outer.pos <= inner.pos && inner.end <= outer.end;
      const isTextRow = (node: ts.JsxElement) => canonical(node) === "ModuleEditorVisibilityAlignRow" && !node.openingElement.attributes.properties.some(attribute =>
        ts.isJsxAttribute(attribute) && attribute.name.getText(consumer) === "presentation");
      const textRows = elements.filter(isTextRow);
      assert.ok(textRows.length, `${file}: actual shared text rows are present`);
      const ownsHeading = (surface: ts.JsxElement) => {
        const title = surface.openingElement.attributes.properties.find((attribute): attribute is ts.JsxAttribute => ts.isJsxAttribute(attribute) && attribute.name.getText(consumer) === "title");
        if (title?.initializer && ts.isStringLiteral(title.initializer) && title.initializer.text.trim()) return true;
        return elements.some(heading => {
          if (!inside(surface, heading) || !["ModuleEditorSectionHeading", "h2", "h3", "legend"].includes(canonical(heading))) return false;
          for (let ancestor = heading.parent; ancestor && ancestor !== surface; ancestor = ancestor.parent) {
            if (isSurface(ancestor) || (ts.isJsxElement(ancestor) && isTextRow(ancestor))) return false;
          }
          return true;
        }) || (() => {
          // AdminFormControlHeader is self-closing in the actual repeater group.
          let found = false;
          const visit = (node: ts.Node) => {
            if (node !== surface && (isSurface(node) || (ts.isJsxElement(node) && isTextRow(node)))) return;
            if (ts.isJsxSelfClosingElement(node) && names.get(node.tagName.getText(consumer)) === "AdminFormControlHeader") found = true;
            ts.forEachChild(node, visit);
          };
          visit(surface);
          return found;
        })();
      };
      for (const row of textRows) for (let ancestor = row.parent; ancestor; ancestor = ancestor.parent) {
        if (isSurface(ancestor)) assert.ok(ownsHeading(ancestor), `${file}: an unheaded enclosing surface cannot repeat the text cards' surface`);
      }
      const grid = elements.find(node => canonical(node) === "ModuleEditorFieldGrid" && textRows.some(row => inside(node, row)));
      assert.ok(grid);
      return { consumer, grid };
    };
    for (const file of textConsumerFiles) {
      const source = read(file), { consumer, grid } = inspectTextSurfaces(file, source);
      const text = grid.getText(consumer);
      const wrapped = source.slice(0, grid.getStart(consumer)) + `<__CompactRedundantSurface>${text}</__CompactRedundantSurface>` + source.slice(grid.end);
      const canonicalImport = 'import { ModuleEditorSection as __CompactRedundantSurface } from "../ModuleEditorPresentation";\n';
      assert.ok(rejects(() => inspectTextSurfaces(file, canonicalImport + wrapped)), `${file}: restoring the unheaded actual text wrapper fails while every field/tool and other heading remains`);
      inspectTextSurfaces(file, source.slice(0, grid.getStart(consumer)) + `<div>${text}</div>` + source.slice(grid.end));
    }
    const editors = "src/components/admin/page-blocks/editors";
    for (const [file, name, count] of [
      ["src/app/admin/pages-blocks/blocks/hero/[id]/HeroCtaFields.tsx", "HeroVisibilityAlignRow", 2],
      ["src/components/admin/page-blocks/CardsModuleEditClient.tsx", "ModuleEditorVisibilityAlignRow", 3],
      [`${editors}/ProjectsHubHeroModuleEditor.tsx`, "HeroVisibilityAlignRow", 4],
      [`${editors}/SearchPlatformModuleEditor.tsx`, "ModuleEditorVisibilityAlignRow", 5],
      [`${editors}/ProjectsHubListingModuleEditor.tsx`, "ModuleEditorVisibilityAlignRow", 2],
      [`${editors}/ProjectsHubFeaturedModuleEditor.tsx`, "ModuleEditorVisibilityAlignRow", 2],
      [`${editors}/HomeProjectsPlacementEditor.tsx`, "ModuleEditorVisibilityAlignRow", 3],
      [`${editors}/GenericContentModuleEditor.tsx`, "ModuleEditorVisibilityAlignRow", 2],
      [`${editors}/CollectionModuleEditor.tsx`, "ModuleEditorVisibilityAlignRow", 7],
    ] as const) {
      const source = read(file);
      const inheritsCard = (candidate: string) => {
        const ast = pageCompositionAst(candidate);
        const rows = ast.owned(name);
        const owner = name === "HeroVisibilityAlignRow" ? "/HeroVisibilityAlignRow" : "/ModuleEditorPresentation";
        return ast.canonical(name, owner) && rows.length === count && rows.every(node =>
          !node.attributes.properties.some(property => ts.isJsxSpreadAttribute(property) || property.name.getText(ast.tree) === "cardPresentation"));
      };
      assert.ok(inheritsCard(source), `${file}: equivalent settings inherit the Field default`);
      assert.ok(!inheritsCard(source.replace(`<${name}`, `<${name} cardPresentation="field"`)), `${file}: duplicated opt-in is rejected`);
      assert.ok(!inheritsCard(source.replace(`<${name}`, `<${name} cardPresentation="premium"`)), `${file}: accidental Premium opt-out is rejected`);
    }
    // Extract the actual function as the existing Header guard does. This avoids
    // loading unrelated server actions from the UI barrel, without reimplementing it.
    const [{ default: Card }, { AdminFormControlHeader: Header }, { default: Switch }, { default: Format }] = await Promise.all([
      jiti.import<typeof import("../src/components/admin/ui/AdminCard.tsx")>("../src/components/admin/ui/AdminCard.tsx"),
      jiti.import<typeof import("../src/components/admin/ui/AdminForm.tsx")>("../src/components/admin/ui/AdminForm.tsx"),
      jiti.import<typeof import("../src/components/admin/ui/AdminFormSwitch.tsx")>("../src/components/admin/ui/AdminFormSwitch.tsx"),
      jiti.import<typeof import("../src/components/admin/ui/AdminTextFormatControls.tsx")>("../src/components/admin/ui/AdminTextFormatControls.tsx"),
    ]);
    const compiled = ts.transpileModule(row.getText(tree), {
      compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
    }).outputText;
    const ownerExports: Partial<typeof import("../src/components/admin/page-blocks/ModuleEditorPresentation.tsx")> = {};
    new Function("React", "exports", "useState", "Children", "AdminCard", "AdminFormControlHeader", "AdminFormSwitch", "AdminTextFormatControls", "useOptionalAdminFormRuntime", compiled)(
      { createElement, Fragment }, ownerExports, useState, Children, Card, Header, Switch, Format, () => null,
    );
    const Row = ownerExports.ModuleEditorVisibilityAlignRow;
    assert.ok(Row);
    type Element = ts.JsxElement | ts.JsxSelfClosingElement;
    const parse = (html: string) => {
      const rendered = ts.createSourceFile("rendered.tsx", `<main>${html}</main>`, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      const elements: Element[] = [];
      const collect = (node: ts.Node) => { if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) elements.push(node); ts.forEachChild(node, collect); };
      collect(rendered);
      const opening = (node: Element) => ts.isJsxElement(node) ? node.openingElement : node;
      const attribute = (node: Element, name: string) => {
        const value = opening(node).attributes.properties.find((property): property is ts.JsxAttribute => ts.isJsxAttribute(property) && property.name.getText(rendered) === name)?.initializer;
        return value && ts.isStringLiteral(value) ? value.text : undefined;
      };
      const has = (node: Element, name: string) => attribute(node, name) !== undefined;
      const tag = (node: Element) => opening(node).tagName.getText(rendered);
      const within = (outer: ts.Node, inner: ts.Node) => outer.pos <= inner.pos && inner.end <= outer.end;
      return { rendered, elements, attribute, has, tag, within };
    };
    type Expected = { alignment: boolean; bold: boolean; visibility: boolean; child: "none" | "native" | "specialized" };
    const inspect = (html: string, expected: Expected) => {
      const dom = parse(html), { elements, attribute, has, tag, within } = dom;
      const one = (name: string) => { const found = elements.filter(node => has(node, name)); assert.equal(found.length, 1, name); return found[0]; };
      const composition = one("data-module-editor-settings-composition");
      assert.equal(attribute(composition, "data-module-editor-settings-composition"), "compact-inline");
      const header = one("data-module-editor-settings-header");
      assert.equal(header.parent, composition, "Header is a direct row child");
      const sharedHeader = one("data-admin-form-control-header");
      assert.ok(within(header, sharedHeader));
      assert.equal(attribute(sharedHeader, "data-admin-form-control-presentation"), "compact-inline");
      const formats = elements.filter(node => has(node, "data-admin-text-format-controls"));
      assert.equal(formats.length, expected.alignment || expected.bold ? 1 : 0);
      for (const format of formats) { assert.ok(within(header, format), "Formatting belongs in the same header"); assert.equal(attribute(format, "data-admin-text-format-density"), "compact"); }
      const alignments = elements.filter(node => has(node, "data-admin-text-alignment"));
      assert.deepEqual(alignments.map(node => attribute(node, "data-admin-text-alignment")), expected.alignment ? ["right", "center", "left"] : []);
      const bold = elements.filter(node => has(node, "data-admin-text-format-bold"));
      assert.equal(bold.length, expected.bold ? 1 : 0);
      for (const button of [...alignments, ...bold]) { assert.equal(tag(button), "button"); assert.equal(attribute(button, "type"), "button"); assert.ok(within(header, button)); }
      const switches = elements.filter(node => attribute(node, "role") === "switch");
      assert.equal(switches.length, expected.visibility ? 1 : 0);
      for (const control of switches) { assert.equal(tag(control), "input"); assert.equal(attribute(control, "type"), "checkbox"); assert.ok(within(header, control), "Visibility belongs in the same header"); }
      if (formats.length && switches.length) assert.ok(formats[0].pos < switches[0].pos, "Formatting precedes visibility in the RTL DOM");
      const bodies = elements.filter(node => has(node, "data-module-editor-settings-body"));
      assert.equal(bodies.length, expected.child === "none" ? 0 : 1);
      for (const body of bodies) {
        assert.equal(body.parent, composition, "Input body is a header sibling, without an icon column ancestor");
        assert.ok(header.end <= body.pos, "Input follows the complete header");
        if (expected.child === "native") {
          assert.ok(ts.isJsxElement(body));
          const children = body.children.filter((node): node is Element => ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node));
          assert.equal(children.length, 1, "A native input body has no reserved icon spacer or offset wrapper");
          assert.equal(attribute(children[0], "name"), "compact_text");
          assert.ok(["input", "textarea"].includes(tag(children[0])));
        } else assert.equal(elements.filter(node => has(node, "data-specialized-child") && within(body, node)).length, 1, "Specialized child composition remains owned by its existing editor");
      }
      return dom;
    };
    const props = { label: "عنوان الإعداد", showName: "show_compact", alignmentName: "compact_alignment", boldName: "compact_bold", alignmentDefault: "left", boldDefault: true, showDefault: false, description: "وصف محفوظ", icon: createElement("svg", { "data-compact-glyph": "" }) } as const;
    const native = (html: string) => { const dom = parse(html); return dom.elements.filter(node => dom.tag(node) === "input" && dom.attribute(node, "name")).map(node => ({ name: dom.attribute(node, "name"), value: dom.attribute(node, "value"), type: dom.attribute(node, "type") })); };
    const cases = [
      { changes: {}, expected: { alignment: true, bold: true, visibility: true, child: "none" } },
      { changes: {}, expected: { alignment: true, bold: true, visibility: true, child: "native" } },
      { changes: { enableAlignment: false }, expected: { alignment: false, bold: true, visibility: true, child: "native" } },
      { changes: { enableBold: false, enableVisibility: false }, expected: { alignment: true, bold: false, visibility: false, child: "none" } },
      { changes: { enableBold: false, enableAlignment: false }, expected: { alignment: false, bold: false, visibility: true, child: "specialized" } },
      { changes: { preserveUnsetBold: true, boldDefault: undefined }, expected: { alignment: true, bold: true, visibility: true, child: "native" } },
    ] satisfies Array<{ changes: Partial<Parameters<typeof Row>[0]>; expected: Expected }>;
    const outputs = cases.map(({ changes, expected }) => {
      const child = expected.child === "none" ? undefined : expected.child === "native" ? createElement("input", { name: "compact_text", defaultValue: "نص أصلي", "aria-label": "النص" }) : createElement("div", { "data-specialized-child": "" }, createElement("textarea", { name: "special_content", defaultValue: "نص متخصص" }));
      const actual = { ...props, ...changes, children: child };
      const html = renderToStaticMarkup(createElement(Row, actual));
      assert.equal(html, renderToStaticMarkup(createElement(Row, { ...actual, cardPresentation: "field" })));
      const premium = renderToStaticMarkup(createElement(Row, { ...actual, cardPresentation: "premium" }));
      assert.notEqual(html, premium);
      assert.deepEqual(native(html), native(premium), "The explicit Premium opt-out keeps the original native bindings");
      inspect(html, expected);
      assert.deepEqual(native(html), [
        { name: "show_compact", value: "false", type: "hidden" },
        { name: "compact_alignment", value: "left", type: "hidden" },
        ...("preserveUnsetBold" in changes && changes.preserveUnsetBold && "boldDefault" in changes && changes.boldDefault === undefined ? [] : [{ name: "compact_bold", value: "true", type: "hidden" }]),
        ...(expected.child === "none" ? [] : expected.child === "native" ? [{ name: "compact_text", value: "نص أصلي", type: undefined }] : []),
      ], "Unified presentation preserves the original named native payload, disabled-control fallbacks and unset Bold omission");
      assert.ok(html.includes("وصف محفوظ"));
      return { html, expected };
    });
    const visibilityProps = { label: "الصورة", showName: "show_image", showDefault: true, controlMode: "visibility-only" } as const;
    const visibilityHtml = renderToStaticMarkup(createElement(Row, visibilityProps));
    const visibilityExpected = { alignment: false, bold: false, visibility: true, child: "none" } as const;
    inspect(visibilityHtml, visibilityExpected);
    assert.deepEqual(native(visibilityHtml), [{ name: "show_image", value: "true", type: "hidden" }]);
    const { html, expected } = outputs[1], dom = parse(html);
    const format = dom.elements.find(node => dom.has(node, "data-admin-text-format-controls"))!.getText(dom.rendered);
    const header = dom.elements.find(node => dom.has(node, "data-module-editor-settings-header"))!.getText(dom.rendered);
    const body = dom.elements.find(node => dom.has(node, "data-module-editor-settings-body"))!.getText(dom.rendered);
    const bold = dom.elements.find(node => dom.has(node, "data-admin-text-format-bold"))!.getText(dom.rendered);
    const alignment = dom.elements.find(node => dom.has(node, "data-admin-text-alignment"))!.getText(dom.rendered);
    const mutations = [
      ["format outside header with every token retained", html.replace(format, "").replace("</section>", `${format}</section>`)],
      ["missing supported bold", html.replace(bold, "")],
      ["missing supported alignment", html.replace(alignment, "")],
      ["body nested under header", html.replace(body, "").replace(header, header.replace(/<\/div>$/u, `${body}</div>`))],
      ["reserved input spacer", html.replace(body, body.replace(/<div\b[^>]*>/u, '$&<span aria-hidden="true"></span>'))],
    ];
    for (const [label, changed] of mutations) {
      assert.notEqual(changed, html, label);
      assert.ok(rejects(() => inspect(changed, expected)), `Compact Inline rejects ${label}`);
    }
    const visibilityDom = parse(visibilityHtml);
    const visibilityHeader = visibilityDom.elements.find(node => visibilityDom.has(node, "data-module-editor-settings-header"))!.getText(visibilityDom.rendered);
    const unsupported = visibilityHtml.replace(visibilityHeader, visibilityHeader.replace(/<\/div>$/u, `${format}</div>`));
    assert.ok(rejects(() => inspect(unsupported, visibilityExpected)), "Visibility-only rejects unsupported format tools even when shared owners are present");
    for (const embedded of [false, true]) {
      const switchProps = { label: "إظهار", name: "default_switch", embedded, defaultChecked: true };
      assert.equal(renderToStaticMarkup(createElement(Switch, switchProps)), renderToStaticMarkup(createElement(Switch, { ...switchProps, embeddedLayout: "stacked" })), "Switch inline layout is explicit and its defaults remain stacked");
    }
    const formatProps = { ariaLabel: "تنسيق", alignment: "right", onAlignmentChange: () => {}, bold: false, onBoldChange: () => {} } as const;
    assert.equal(renderToStaticMarkup(createElement(Format, formatProps)), renderToStaticMarkup(createElement(Format, { ...formatProps, density: "default" })), "Compact tool geometry is explicit");
    console.log("Compact Inline scoped SSR: 7 capability states, Field default and explicit Premium native parity, 6 structural/tool negatives, 4 unheaded-surface probes, and 9 consumer inheritance checks. Physical geometry and Owner approval require current Browser evidence.");
    return true;
}

async function verifyUnifiedSectionHeaderDefaults() {
  const [styles, { AdminDataGridActionIcon }] = await Promise.all([
    jiti.import<typeof import("../src/lib/admin/admin-ui-styles.ts")>("../src/lib/admin/admin-ui-styles.ts"),
    jiti.import<typeof import("../src/components/admin/ui/AdminDataGrid.tsx")>("../src/components/admin/ui/AdminDataGrid.tsx"),
  ]);
  const source = read("src/components/admin/ui/AdminModuleTabs.tsx");
  const compile = (input: string, tokenOverrides: Record<string, string> = {}) => {
    const tree = ts.createSourceFile("AdminModuleTabs.tsx", input, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const names = ["AdminFormControlHeader", "AdminModuleTabIcon", "AdminModuleSectionHeader"];
    const declarations = names.map(name => {
      const node = tree.statements.find((entry): entry is ts.FunctionDeclaration => ts.isFunctionDeclaration(entry) && entry.name?.text === name);
      assert.ok(node, `${name} resolves to its existing canonical owner`);
      return node.getText(tree);
    });
    const headerNode = tree.statements.find((entry): entry is ts.FunctionDeclaration => ts.isFunctionDeclaration(entry) && entry.name?.text === "AdminModuleSectionHeader");
    assert.ok(headerNode?.getText(tree).includes("standalone?: boolean"), "Structural geometry stays an optional existing port");
    assert.ok(!headerNode?.body?.statements.some(node => ts.isIfStatement(node) && node.expression.getText(tree).includes("sectionHeaderPresentation")), "Aliases cannot choose a parallel visual Header branch");
    const dependencies = { React: { createElement, Fragment }, ...styles, ...tokenOverrides, AdminDataGridActionIcon };
    const exports = {} as typeof import("../src/components/admin/ui/AdminModuleTabs.tsx");
    new Function("exports", ...Object.keys(dependencies), ts.transpileModule(declarations.join("\n"), {
      compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
    }).outputText)(exports, ...Object.values(dependencies));
    return exports;
  };
  const summary = createElement("div", { "data-original-summary": "" },
    ...Array.from({ length: 6 }, (_, index) => createElement("span", { key: index, "data-original-counter": index }, String(index))),
    createElement("input", { name: "original-summary-field", defaultValue: "same-value" }),
    createElement("button", { type: "button", onClick: () => undefined }, "Original summary action"));
  const verify = (input: string, overrides: Record<string, string> = {}) => {
    const { AdminModuleSectionHeader: Header } = compile(input, overrides);
    for (const presentation of [undefined, "default", "control", "panel", "premium"] as const) {
      for (const standalone of [undefined, false, true]) for (const extra of [undefined, "existing-composition-class"]) {
        const props = { id: "original-section", sectionHeading: "Section title", sectionDescription: "Section description", sectionSummary: summary, sectionHeaderClassName: extra, sectionHeaderPresentation: presentation, icon: "content" as const, standalone };
        const result = Header(props);
        assert.ok(isValidElement<{ className: string; children?: ReactNode; dir?: string; "data-admin-tab-section-heading": string; "data-admin-tab-section-presentation": string }>(result));
        const isolated = standalone ?? !(presentation === "premium" || presentation === "panel");
        const expected = `${isolated ? `relative ${styles.ADMIN_PREMIUM_SECTION_HEADER_LAYOUT_CLASS_NAME} ${styles.ADMIN_PREMIUM_SECTION_HEADER_CHROME_CLASS_NAME}` : styles.ADMIN_PREMIUM_SECTION_HEADER_CLASS_NAME} ${extra ?? styles.ADMIN_PREMIUM_HEADER_CHARCOAL_SURFACE_CLASS_NAME}`.trim();
        assert.equal(result.type, "header"); assert.equal(result.props.className, expected);
        assert.equal(result.props.dir, "rtl"); assert.equal(result.props["data-admin-tab-section-heading"], props.id);
        assert.equal(result.props["data-admin-tab-section-presentation"], "premium");
        const children = Children.toArray(result.props.children);
        assert.equal(children.length, 3, "Exactly one decorative accent, identity and original summary are mounted");
        const accent = children[0], mountedSummary = children[2];
        assert.ok(isValidElement<{ className: string; "aria-hidden": string; "data-admin-tab-section-accent": string }>(accent));
        assert.equal(accent.type, "span"); assert.equal(accent.props.className, styles.ADMIN_PREMIUM_SECTION_HEADER_ACCENT_CLASS_NAME);
        assert.equal(accent.props["aria-hidden"], "true"); assert.equal(accent.props["data-admin-tab-section-accent"], "premium");
        assert.ok(isValidElement<{ children: ReactNode; className: string }>(mountedSummary));
        assert.equal(mountedSummary.props.children, summary, "The Header preserves the exact native summary children and callback-bearing button");
        assert.equal(mountedSummary.props.className, "flex w-full min-w-0 max-w-full flex-wrap items-center gap-2 sm:ms-auto sm:w-auto");
        const html = renderToStaticMarkup(result);
        assert.equal((html.match(/<header\b/gu) ?? []).length, 1); assert.equal((html.match(/data-admin-form-control-header=""/gu) ?? []).length, 1);
        assert.equal((html.match(/role="heading" aria-level="2"/gu) ?? []).length, 1);
        assert.equal((html.match(/<h[1-6]\b/gu) ?? []).length, 0);
        assert.ok(html.includes('data-admin-form-control-presentation="leading-icon"') && html.includes("size-10") && html.includes("size-5"));
        assert.ok(html.includes('class="text-sm font-semibold text-white"><span role="heading" aria-level="2">Section title</span></span>'));
        assert.ok(html.includes('class="text-xs leading-5 text-white/55">Section description</span>'));
        assert.ok(html.includes(renderToStaticMarkup(summary))); assert.equal((html.match(/data-original-counter=/gu) ?? []).length, 6);
        assert.equal((html.match(/<svg\b/gu) ?? []).length, 1);
        assert.equal(html.includes("sm:max-w-[46%]"), false); assert.equal(html.includes("flex-nowrap"), false);
      }
      for (const sectionHeading of [undefined, ""]) assert.equal(Header({ id: "empty", sectionHeading, sectionSummary: summary, sectionHeaderPresentation: presentation }), null);
    }
  };
  verify(source);
  const rejects = (probe: () => void) => { try { probe(); return false; } catch { return true; } };
  for (const [original, replacement] of [
    ['dir="rtl"', 'dir="ltr"'],
    ['aria-hidden="true" data-admin-tab-section-accent', 'aria-hidden="false" data-admin-tab-section-accent'],
    ["{tab.sectionSummary}", "{null}"],
    ["max-w-full flex-wrap items-center gap-2", "max-w-full flex-nowrap items-center gap-2"],
    ["standalone?: boolean", "standalone: boolean"],
    ['standalone = tab.standalone ?? !(tab.sectionHeaderPresentation === "premium" || tab.sectionHeaderPresentation === "panel")', 'standalone = false'],
    ['presentation="leading-icon"', 'presentation="default"'],
    ['title={<span role="heading" aria-level={2}>', 'title={<span role="heading" aria-level={3}>'],
    ["description={tab.sectionDescription}", "description={null}"],
    ['icon={<AdminModuleTabIcon name={tab.icon ?? "section"} />}', "icon={null}"],
  ]) {
    const mutant = source.replace(original, replacement);
    assert.notEqual(mutant, source, "Each negative probe changes its intended owner binding");
    assert.ok(rejects(() => verify(mutant)), "Unified defaults reject lost direction, accessibility, summary, responsive flow, geometry and identity");
  }
  for (const [name, original, replacement] of [
    ["ADMIN_PREMIUM_SECTION_HEADER_ACCENT_CLASS_NAME", styles.ADMIN_PREMIUM_SECTION_HEADER_ACCENT_CLASS_NAME, styles.ADMIN_PREMIUM_SECTION_HEADER_ACCENT_CLASS_NAME.replace("right-2", "left-2")],
    ["ADMIN_PREMIUM_SECTION_HEADER_CLASS_NAME", styles.ADMIN_PREMIUM_SECTION_HEADER_CLASS_NAME, styles.ADMIN_PREMIUM_SECTION_HEADER_CLASS_NAME.replace("-mx-3 -mt-3", "mx-0 mt-0")],
  ]) {
    assert.notEqual(original, replacement); assert.ok(rejects(() => verify(source, { [name]: replacement })), "Canonical token-owner regressions fail without parallel local Header classes");
  }
  assert.ok(read("src/components/admin/ui/AdminForm.tsx").includes('export { AdminFormControlHeader } from "./AdminModuleTabs";'), "Existing imports retain the public ControlHeader binding after cycle-free owner consolidation");
  return true;
}

function hasPageSeoComposition(source:string) {
  const ast=pageCompositionAst(source),{attr,owned,children,inside,normal}=ast,forms=owned("form"),pending=owned("AdminFormPendingFields"),panels=owned("AdminEntitySeoPanel"),bars=owned("AdminStickyFormBar");
  if(forms.length!==1||pending.length!==1||panels.length!==1||bars.length!==1||attr(forms[0]!,"action")!=="{savePageSeoAction}"||attr(panels[0]!,"presentation")!=='"panel"'||!ast.canonical("AdminEntitySeoPanel","/components/admin/seo/AdminEntitySeoPanel")||!ast.canonical("AdminStickyFormBar","/components/admin/ui/AdminForm")||source.includes("<AdminFormRuntime"))return false;
  const bar=bars[0]!,stack=bar.parent.parent;if(!ts.isJsxElement(stack)||stack.openingElement.tagName.getText(ast.tree)!=="div"||attr(stack.openingElement,"className")!=="{ADMIN_FORM_STACK_CLASS_NAME}"||!ts.isJsxOpeningElement(pending[0]!)||stack.parent!==pending[0]!.parent||pending[0]!.parent.parent!==forms[0]!.parent)return false;
  const body=children(stack);if(body.length!==2||body[0]!==panels[0]||body[1]!==bar.parent||attr(bar,"title")!=='"إجراءات النموذج"'||!attr(bar,"icon")?.includes('name="content"'))return false;
  const hidden=owned("input").filter(node=>attr(node,"type")==='"hidden"'),expected=new Map([["page_id","{props.pageId}"],["redirect_to",null],["page_title","{props.pageTitle}"],["page_description",'""'],["page_content","{props.content}"],["page_slug","{publicSlug}"],["page_image",'""'],["page_image_alt",'""']]);
  if(hidden.length!==expected.size||!hidden.every(node=>inside(node,pending[0]!.parent))||![...expected].every(([name,value])=>hidden.some(node=>attr(node,"name")===JSON.stringify(name)&&(value===null?attr(node,"value")?.includes("adminFormEditHref("):attr(node,"value")===value))))return false;
  const buttons=owned("AdminActionButton");return buttons.length===1&&inside(buttons[0]!,bar.parent)&&attr(buttons[0]!,"type")==='"submit"'&&normal.includes('navigationEventName="admin-page-blocks-navigation"')&&normal.includes('page-seo:')&&normal.includes('fieldNames={ENTITY_SEO_FIELD_NAMESsatisfiesAdminEntitySeoFieldNames}')&&normal.includes('fieldIds={PAGE_SEO_FIELD_IDS}');
}

function hasPageAssignmentComposition(source:string) {
  const ast=pageCompositionAst(source),{attr,owned,inside,normal}=ast,forms=owned("form"),pending=owned("AdminFormPendingFields"),primary=owned("AdminModalPrimaryButton"),cancel=owned("AdminModalCancelButton").filter(node=>attr(node,"onClick")==="{onClose}"),modals=owned("VenesiaModal");
  if(forms.length!==1||pending.length!==1||primary.length!==1||cancel.length!==1||modals.length!==1||attr(forms[0]!,"id")!=='"assign-page-block-form"'||attr(pending[0]!,"pending")!=="{assignPending}"||pending[0]!.parent.parent!==forms[0]!.parent||!ast.canonical("AdminFormPendingFields","/components/admin/ui/AdminFormRuntime")||source.includes("<AdminFormRuntime")||source.includes('presentation="leading-icon"'))return false;
  const action=attr(forms[0]!,"action")?.replace(/\s+/gu,"");if(action!=='{assignModuleKind==="hero"?assignHeroAction:assignModuleKind==="media-sidebar"?assignMediaSidebarAction:assignModuleKind==="media-hub"?assignMediaHubAction:assignBlockAction}'||attr(primary[0]!,"form")!=='"assign-page-block-form"'||attr(primary[0]!,"type")!=='"submit"'||attr(primary[0]!,"disabled")?.replace(/\s+/gu,"")!=="{templatesLoading||Boolean(templatesError)||!assignableTemplates.length||!slotOptions.length||assignPending}"||attr(cancel[0]!,"onClick")!=="{onClose}"||attr(modals[0]!,"onClose")!=="{onClose}")return false;
  const pendingBody=ast.children(pending[0]!.parent as ts.JsxElement);if(pendingBody.length!==1||!ts.isJsxElement(pendingBody[0]!)||pendingBody[0]!.openingElement.tagName.getText(ast.tree)!=="div"||attr(pendingBody[0]!.openingElement,"className")!=="{ADMIN_FORM_STACK_CLASS_NAME}"||!owned("AdminFormListboxSelect").every(node=>attr(node,"presentation")==='"panel"'&&inside(node,pending[0]!.parent))||!owned("input").every(node=>attr(node,"type")==='"hidden"'||inside(node,pending[0]!.parent)))return false;
  return ['name="page_id"value={pageId}','name="block_type"value={assignModuleKind}','name="is_visible"value={assignVisible?"true":"false"}','name="sort_order"value="0"','name="sort_order"type="number"min={0}step={10}','ariaLabelledBy="assign-module-kind-label"','onChange={(event)=>onAssignVisibleChange(event.target.checked)}'].every(value=>normal.includes(value))&&ast.inset("adminFormLabelClassName")&&ast.inset("adminFormHintClassName")&&ast.nestedLabels();
}

function hasPageLayoutComposition(source:string) {
  const ast=pageCompositionAst(source),{attr,owned,inside,normal}=ast,pending=owned("AdminFormPendingFields"),panels=owned("AdminFormSection"),bars=owned("AdminStickyFormBar");
  if(pending.length!==1||attr(pending[0]!,"pending")!=="{isPending}"||panels.length!==2||!panels.every(node=>attr(node,"presentation")==='"panel"'&&attr(node,"header")?.includes("<AdminModuleSectionHeader"))||bars.length!==1||source.includes("<AdminFormRuntime")||source.includes("<AdminFormActions"))return false;
  const headers=owned("AdminModuleSectionHeader");if(headers.length!==2||!["page-layout-selection","page-layout-editor"].every(id=>headers.some(node=>attr(node,"id")===JSON.stringify(id)&&attr(node,"sectionHeaderPresentation")==='"premium"'&&attr(node,"sectionHeaderClassName")==="{ADMIN_PREMIUM_HEADER_CHARCOAL_SURFACE_CLASS_NAME}")))return false;
  const stack=pending[0]!.parent; if(!ts.isJsxElement(stack)||!ast.children(stack).some(node=>ts.isJsxElement(node)&&node.openingElement.tagName.getText(ast.tree)==="div"&&attr(node.openingElement,"className")==="{ADMIN_FORM_STACK_CLASS_NAME}"))return false;
  const save=owned("AdminActionButton").filter(node=>attr(node,"onClick")==="{handleSaveLayout}"),select=owned("AdminActionButton").filter(node=>attr(node,"onClick")==="{handleSelectLayout}"),bar=bars[0]!;
  if(save.length!==1||select.length!==1||attr(save[0]!,"type")!=='"button"'||attr(select[0]!,"type")!=='"button"'||!inside(save[0]!,bar.parent)||panels.some(node=>inside(bar,node.parent))||!panels.some(node=>inside(select[0]!,node.parent))||!inside(bar,pending[0]!.parent)||attr(bar,"title")!=='"إجراءات النموذج"'||!attr(bar,"icon")?.includes('name="content"'))return false;
  return owned("AdminFormField").length===4&&owned("AdminFormField").every(node=>attr(node,"presentation")==='"panel"'&&!attr(node,"label")?.includes("<AdminFormControlHeader"))&&owned("AdminFormListboxSelect").length===2&&owned("AdminFormListboxSelect").every(node=>attr(node,"presentation")==='"panel"'&&!attr(node,"label")?.includes("<AdminFormControlHeader"))&&normal.includes('disabled={isPending||!layoutKey.trim()||!adminLabel.trim()||regions.length===0}')&&normal.includes('disabled={isPending||assignmentLayoutId===String(currentLayoutId)}')&&normal.includes('!legacyProtected?(')&&ast.inset("adminFormLabelClassName")&&ast.nestedLabels()&&normal.includes('selectPageLayout(pageId,layoutId)')&&normal.includes('savePageLayout({');
}

function hasPageVisualMapComposition(source: string) {
  const ast = pageCompositionAst(source);
  const grids = ast.owned("AdminFormGrid"), sections = ast.owned("AdminFormSection");
  const headers = ast.owned("AdminModuleSectionHeader"), layouts = ast.owned("AdminFormLayout");
  const calls: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node)) calls.push(node.expression.getText(ast.tree));
    ts.forEachChild(node, visit);
  };
  visit(ast.tree);
  const themeOwner = ast.canonical("resolveVenesiaThemeLayout", "/page-composition/venisia-theme-regions")
    && calls.includes("resolveVenesiaThemeLayout")
    || ast.canonical("VENISIA_THEME_CONTRACT", "/page-composition/venisia-theme-contract")
    && calls.includes("VENISIA_THEME_CONTRACT.resolveLayout");
  return themeOwner
    && grids.some(node => ast.attr(node, "columns") === "{1}" && ast.attr(node, "density") === '"sections"')
    && !grids.some(node => ast.attr(node, "columns") === "{5}")
    && layouts.length === 1 && ast.attr(layouts[0]!, "presentation") === '"panel"'
    && sections.length > 0 && sections.every(node => ast.attr(node, "presentation") === '"panel"')
    && headers.length === 1
    && ast.attr(headers[0]!, "sectionHeaderPresentation") === '"premium"'
    && ast.attr(headers[0]!, "sectionHeaderClassName") === "{ADMIN_PREMIUM_HEADER_CHARCOAL_SURFACE_CLASS_NAME}"
    && ast.attr(headers[0]!, "sectionSummary") === undefined
    && ast.owned("AdminCard").length > 0
    && ast.owned("AdminCard").every(node => ast.attr(node, "presentation") === '"premium"')
    && calls.includes("comparePageAssignmentOrder")
    && !calls.some(name => ["useState", "useReducer", "useTransition", "useAdminInstantMutation"].includes(name))
    && !ast.tree.statements.some(node => ts.isImportDeclaration(node)
      && ts.isStringLiteral(node.moduleSpecifier) && /(?:^|\/)actions(?:\/|$)/u.test(node.moduleSpecifier.text));
}

async function verifyPageVisualMap() {
  const source = read("src/components/admin/page-blocks/PageVisualSlotMap.tsx");
  const client = read("src/app/admin/pages-blocks/pages/[id]/PageBlocksClient.tsx");
  check("Map uses the existing Theme topology and Premium/Charcoal panel owners without region counters or a parallel state/mutation owner",
    hasPageVisualMapComposition(source));
  // Import each actual presentation owner directly. The production UI barrel also
  // exports unrelated server-action fields, which ordinary Node SSR cannot load.
  const [form, runtime, card, action, headers, styles, slots, adminUtils, registry, theme, nextLink] = await Promise.all([
    jiti.import<typeof import("../src/components/admin/ui/AdminForm.tsx")>("../src/components/admin/ui/AdminForm.tsx"),
    jiti.import<typeof import("../src/components/admin/ui/AdminFormRuntime.tsx")>("../src/components/admin/ui/AdminFormRuntime.tsx"),
    jiti.import<typeof import("../src/components/admin/ui/AdminCard.tsx")>("../src/components/admin/ui/AdminCard.tsx"),
    jiti.import<typeof import("../src/components/admin/ui/AdminActionButton.tsx")>("../src/components/admin/ui/AdminActionButton.tsx"),
    jiti.import<typeof import("../src/components/admin/ui/AdminModuleTabs.tsx")>("../src/components/admin/ui/AdminModuleTabs.tsx"),
    jiti.import<typeof import("../src/lib/admin/admin-ui-styles.ts")>("../src/lib/admin/admin-ui-styles.ts"),
    jiti.import<typeof import("../src/lib/page-blocks/layout-slots.ts")>("../src/lib/page-blocks/layout-slots.ts"),
    jiti.import<typeof import("../src/lib/page-blocks/admin-utils.ts")>("../src/lib/page-blocks/admin-utils.ts"),
    jiti.import<typeof import("../src/lib/page-composition/slot-module-registry.ts")>("../src/lib/page-composition/slot-module-registry.ts"),
    jiti.import<typeof import("../src/components/page-composition/venisia-theme-regions.ts")>("../src/components/page-composition/venisia-theme-regions.ts"),
    jiti.import<typeof import("next/link")>("next/link"),
  ]);
  const { comparePageAssignmentOrder: compare } = await jiti.import<typeof import("../src/lib/page-composition/page-assignment-contract.ts")>(
    "../src/lib/page-composition/page-assignment-contract.ts",
  );
  const dependencies = {
    React: { createElement, Fragment }, Link: nextLink.default,
    ADMIN_FORM_STACK_CLASS_NAME: form.ADMIN_FORM_STACK_CLASS_NAME,
    AdminFormLayout: form.AdminFormLayout, AdminFormSection: form.AdminFormSection,
    AdminFormGrid: runtime.AdminFormGrid, AdminCard: card.default, AdminActionButton: action.default,
    AdminModuleSectionHeader: headers.AdminModuleSectionHeader,
    ADMIN_PREMIUM_HEADER_CHARCOAL_SURFACE_CLASS_NAME: styles.ADMIN_PREMIUM_HEADER_CHARCOAL_SURFACE_CLASS_NAME,
    adminFormHintClassName: styles.adminFormHintClassName,
    normalizeLayoutSlot: slots.normalizeLayoutSlot,
    moduleEditHref: adminUtils.moduleEditHref, moduleKindLabel: adminUtils.moduleKindLabel, normalizeBoolean: adminUtils.normalizeBoolean,
    comparePageAssignmentOrder: compare, getSlotCompatibilityLabel: registry.getSlotCompatibilityLabel,
    resolveVenesiaThemeLayout: theme.resolveVenesiaThemeLayout,
  };
  const mapAst = pageCompositionAst(source), imports = mapAst.tree.statements.filter(ts.isImportDeclaration);
  let executable = source;
  for (const statement of [...imports].reverse()) executable = executable.slice(0, statement.getStart(mapAst.tree)) + executable.slice(statement.end);
  const compiled = ts.transpileModule(executable, { compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exported: { default?: typeof import("../src/components/admin/page-blocks/PageVisualSlotMap.tsx").default } = {};
  new Function("exports", ...Object.keys(dependencies), compiled)(exported, ...Object.values(dependencies));
  const MapComponent = exported.default!;
  assert.equal(typeof MapComponent, "function");
  type Row = import("../src/lib/page-blocks/types.ts").PageBlockAssignmentRow;
  type Props = Parameters<typeof MapComponent>[0];
  const region = (key: string, sortOrder: number) => ({ key, adminLabel: "منطقة " + key, sortOrder });
  const row = (id: number, slot: string, sortOrder: number, visible = true, moduleKind: Row["module_kind"] = "content"): Row => ({
    id, page_id: 42, template_id: id + 100, slot, sort_order: sortOrder,
    is_visible: visible, is_publicly_visible: visible, updated_at: "2026-10-25T00:00:00Z",
    module_kind: moduleKind, block_type: moduleKind === "hero" ? null : "content",
    template_name: "مقياس " + id, template_slug: "map-probe-" + id, template_status: "published",
    template_variant: "default", manages_assignment_on_page: true, assignment_note: null,
  });
  const moves: Array<{ rowId: number; target: number }> = [];
  const propsFor = (assignments: Row[], regions: Props["regions"], layoutKey: string, options: { disabled?: boolean; pendingId?: number } = {}): Props => ({
    assignments, regions, layoutKey, returnTo: "/admin/pages-blocks/pages",
    reorderDisabled: Boolean(options.disabled),
    getReorderPosition: current => {
      const siblings = current.module_kind === "hero" ? [current] : assignments.filter(candidate =>
        candidate.module_kind !== "hero" && candidate.slot === current.slot,
      ).sort((first, second) => compare(
        { sortOrder: first.sort_order, moduleKind: first.module_kind, assignmentId: first.id },
        { sortOrder: second.sort_order, moduleKind: second.module_kind, assignmentId: second.id },
      ));
      return { position: siblings.findIndex(candidate => candidate.id === current.id && candidate.module_kind === current.module_kind), count: siblings.length };
    },
    getRowInteraction: current => ({ isPending: current.id === options.pendingId, pendingAction: current.id === options.pendingId ? "reorder" : null }),
    onMoveTo: (current, target) => { moves.push({ rowId: current.id, target }); },
  });
  const render = (props: Props) => renderToStaticMarkup(createElement(MapComponent, props));
  const parse = (html: string) => {
    const ast = pageCompositionAst("<main>" + html + "</main>");
    const has = (node: ts.JsxOpeningLikeElement, name: string) => node.attributes.properties.some(property =>
      ts.isJsxAttribute(property) && property.name.getText(ast.tree) === name);
    const value = (node: ts.JsxOpeningLikeElement, name: string) => {
      const text = ast.attr(node, name);
      return text && /^"/u.test(text) ? JSON.parse(text) as string : text;
    };
    const within = (outer: ts.Node, inner: ts.Node) => outer.pos <= inner.pos && inner.end <= outer.end;
    return { ...ast, has, value, within };
  };
  const regionIds = (html: string) => {
    const dom = parse(html);
    return dom.nodes.flatMap(node => {
      const id = dom.attr(node, "data-admin-tab-section-heading");
      return id && /^"page-map-/u.test(id) ? [JSON.parse(id) as string] : [];
    });
  };
  const customRegions = [region("north-gallery", 10), region("details", 20)];
  const custom = render(propsFor([row(1, "north-gallery", 0), row(2, "details", 0)], customRegions, "custom-layout"));
  assert.deepEqual(regionIds(custom), ["page-map-north-gallery", "page-map-details"]);
  assert.ok(!custom.includes("data-admin-form-layout="), "A custom Region stack does not acquire legacy columns");
  assert.ok(!custom.includes("page-map-main") && !custom.includes("page-map-sidebar") && !custom.includes("page-map-hero"));
  check("Custom layouts retain actual Region names/order without invented legacy regions", true);
  const rows = [row(12, "main", 20), row(20, "sidebar", 0, false), row(21, "sidebar", 10), row(22, "bottom", 0), row(10, "main", 0), row(30, "hero", 50), row(11, "main", 10, false), row(99, "hero", 100, true, "hero")];
  const legacyRegions = [region("main", 10), region("sidebar", 20), region("bottom", 30), region("footer", 40), region("hero", 50)];
  const props = propsFor(rows, legacyRegions, "venisia-legacy");
  const legacy = render(props), dom = parse(legacy);
  assert.deepEqual(regionIds(legacy), ["page-map-hero", "page-map-main", "page-map-sidebar", "page-map-bottom", "page-map-footer"]);
  const body = dom.nodes.find(node => dom.value(node, "data-admin-form-layout") === "panel");
  assert.ok(body);
  for (const id of ["page-map-main", "page-map-sidebar"]) assert.ok(dom.nodes.some(node => dom.value(node, "data-admin-tab-section-heading") === id && dom.within(body.parent, node)));
  assert.ok(!dom.nodes.some(node => dom.value(node, "data-admin-tab-section-heading") === "page-map-hero" && dom.within(body.parent, node)));
  assert.ok(legacy.indexOf("مقياس 99") < legacy.indexOf("مقياس 30"), "The fixed Hero remains before its ordered peers");
  assert.ok(legacy.indexOf("مقياس 10") < legacy.indexOf("مقياس 11") && legacy.indexOf("مقياس 11") < legacy.indexOf("مقياس 12"));
  check("Legacy topology draws Hero, the real main/sidebar body relation, Bottom and pre-footer with canonical module order", true);
  for (const assignments of [rows.filter(current => current.slot !== "sidebar"), rows.map(current => current.slot === "sidebar" ? { ...current, is_visible: false, is_publicly_visible: false } : current)]) {
    const emptySidebar = render(propsFor(assignments, legacyRegions, "venisia-legacy"));
    assert.ok(emptySidebar.includes('data-page-map-topology="main-sidebar"'), "Configured legacy sidebar retains its Desktop column when empty or hidden");
    assert.ok(emptySidebar.includes("page-map-sidebar"), "Configured sidebar remains present in the map");
    if (!assignments.some(current => current.slot === "sidebar")) assert.ok(emptySidebar.includes("فتحة فارغة"), "Empty sidebar has an explicit empty state");
  }
  check("Configured legacy sidebar keeps its column and explicit empty/hidden state without changing custom Region stacks", true);
  for (const id of [11, 20]) {
    const item = dom.owned("li").find(node => node.parent.getText(dom.tree).includes("مقياس " + id));
    assert.ok(item);
    assert.ok(dom.nodes.some(node => dom.within(item.parent, node) && (dom.value(node, "className") ?? dom.value(node, "class") ?? "").includes("opacity-50")));
    assert.ok(item.parent.getText(dom.tree).includes("مخفي"), "Hidden assignments retain an explicit management label");
  }
  const visible = dom.owned("li").find(node => node.parent.getText(dom.tree).includes("مقياس 10"));
  assert.ok(visible);
  assert.ok(!dom.nodes.some(node => dom.within(visible.parent, node) && (dom.value(node, "class") ?? "").includes("opacity-50")));
  const renderedHeaders = dom.nodes.filter(node => /^page-map-/u.test(dom.value(node, "data-admin-tab-section-heading") ?? ""));
  assert.ok(renderedHeaders.every(node => !/>\s*\d+\s*</u.test(node.parent.getText(dom.tree))), "Region headings contain no numerical counter");
  assert.ok(!dom.nodes.some(node => dom.has(node, "data-admin-tab-section-summary")), "No Region summary counter survives actual rendering");
  check("Hidden assignments stay in the ordered map with faded cards and a visible label; visible cards and headings keep their correct state", true);
  type ButtonPort = { "aria-label"?: string; disabled?: boolean; onClick?: () => void };
  const buttons = (actual: Props) => {
    const found: ButtonPort[] = [];
    const walk = (node: unknown) => {
      if (Array.isArray(node)) { node.forEach(walk); return; }
      if (!isValidElement(node)) return;
      const properties = node.props as Record<string, unknown>;
      if (typeof properties.onClick === "function" && /أعلى|أسفل/u.test(String(properties["aria-label"]))) found.push(properties as ButtonPort);
      Object.values(properties).forEach(walk);
    };
    walk(MapComponent(actual));
    return found;
  };
  const controls = buttons(props);
  const control = (id: number, direction: "up" | "down", list = controls) => {
    const found = list.find(button => button["aria-label"]?.includes("مقياس " + id) && (direction === "up" ? /أعلى/u : /أسفل/u).test(button["aria-label"]));
    assert.ok(found, "Both reorder directions are present for each assignment");
    return found;
  };
  assert.equal(control(10, "up").disabled, true);
  assert.equal(Boolean(control(10, "down").disabled), false);
  assert.equal(Boolean(control(11, "up").disabled), false);
  assert.equal(Boolean(control(11, "down").disabled), false);
  assert.equal(control(12, "down").disabled, true);
  for (const id of [22, 99]) for (const direction of ["up", "down"] as const) assert.equal(control(id, direction).disabled, true);
  control(11, "up").onClick!(); control(11, "down").onClick!();
  assert.deepEqual(moves, [{ rowId: 11, target: 0 }, { rowId: 11, target: 2 }]);
  check("Actual map callback ports preserve first/last/singleton/Hero limits and include hidden assignments in same-Region moves", true);
  for (const direction of ["up", "down"] as const) assert.equal(control(11, direction, buttons(propsFor(rows, legacyRegions, "venisia-legacy", { pendingId: 11 }))).disabled, true);
  assert.ok(buttons(propsFor(rows, legacyRegions, "venisia-legacy", { disabled: true })).every(button => button.disabled));
  const unmanageableRows = rows.map(current => current.id === 11 ? { ...current, manages_assignment_on_page: false } : current);
  const unmanageable = buttons(propsFor(unmanageableRows, legacyRegions, "venisia-legacy"));
  for (const direction of ["up", "down"] as const) assert.equal(control(11, direction, unmanageable).disabled, true);
  const pending = parse(render(propsFor(rows, legacyRegions, "venisia-legacy", { pendingId: 11 })));
  assert.ok(pending.owned("button").filter(node => (pending.value(node, "aria-label") ?? "").includes("مقياس 11")).every(node => pending.has(node, "disabled")));
  check("Row Pending, assignment manageability and the owning global disabled port disable actual rendered commands", true);
  const removed = render({ ...props, assignments: rows.filter(candidate => candidate.id !== 11) });
  assert.ok(!removed.includes("مقياس 11") && legacy.includes("مقياس 11"));
  check("Assignment removal follows the shared assignment source without dropping hidden or pending rows early", true);
  const clientAst = pageCompositionAst(client), map = clientAst.owned("PageVisualSlotMap");
  assert.equal(map.length, 1);
  const attr = (name: string) => clientAst.attr(map[0]!, name)?.replace(/\s+/gu, "");
  assert.equal(attr("assignments"), "{instant.rows}");
  assert.equal(attr("getReorderPosition"), "{getReorderPosition}");
  assert.equal(attr("onMoveTo"), "{handleReorderAssignment}");
  assert.ok(attr("layoutKey") && attr("getRowInteraction") && attr("reorderDisabled"));
  assert.ok(client.includes("instant.getRowInteraction") && client.includes("reorderPageComposition(") && client.includes("reconcileSuccess:"));
  check("The dynamic page consumer wires map and table to the existing instant rows, reorder command, interaction and reconciliation owners", true);
  const utils = await jiti.import<typeof import("../src/app/admin/pages-blocks/pages/[id]/page-blocks/page-blocks-utils.ts")>(
    "../src/app/admin/pages-blocks/pages/[id]/page-blocks/page-blocks-utils.ts",
  );
  const handlerNames = ["getAssignmentSiblings", "getReorderPosition", "handleDetachAssignment", "handleReorderAssignment", "handleBulkExecute"] as const;
  const extracted = handlerNames.map(name => {
    const matches: ts.FunctionDeclaration[] = [];
    const visit = (node: ts.Node) => {
      if (ts.isFunctionDeclaration(node) && node.name?.text === name) matches.push(node);
      ts.forEachChild(node, visit);
    };
    visit(clientAst.tree);
    assert.equal(matches.length, 1, "Every callback probe must bind exactly one actual consumer function: " + name);
    return matches[0]!.getText(clientAst.tree);
  }).join("\n");
  type Result = import("../src/lib/admin/entity-list/data-engine/instant-mutation.ts").AdminEntityMutationResult;
  type Request = import("../src/lib/admin/entity-list/data-engine/instant-mutation.ts").AdminEntityMutationRequest<Row>;
  const makeHarness = (initial: Row[], response: () => Promise<Result>) => {
    const feedback: Array<{ ok: boolean; message: string }> = [];
    let mutationCalls = 0, cleared = 0;
    const commands: Array<{ slot: string; ids: number[] }> = [];
    // This is the callback's existing mutation/cache port under controlled
    // settlement, not an authenticated server or a replacement Data Engine.
    const instant = {
      rows: [...initial], bulkInteraction: { isBlocked: false },
      mutateAsync: async (request: Request) => {
        mutationCalls += 1;
        const snapshot = [...instant.rows];
        const cache = {
          patchRows: (update: (current: Row) => Row) => { instant.rows = instant.rows.map(update); },
          transformActiveRows: (update: (current: Row[]) => Row[]) => { instant.rows = update(instant.rows); },
          // Match the shared cache's numeric row.id contract so a regression to
          // composite IDs passed to removeRows cannot be masked by this probe.
          removeRows: (ids: ReadonlySet<string | number>) => { instant.rows = instant.rows.filter(current => !ids.has(current.id)); },
          upsertRows: () => { throw new Error("Unrelated cache insertion is outside this callback contract"); },
        };
        request.optimistic(cache);
        try {
          const result = await request.execute({ commandId: "map-callback-probe" });
          if (!result.ok) throw Object.assign(new Error(result.message), result);
          request.reconcileSuccess?.(result, {
            cache, restoreSnapshot: () => { instant.rows = [...snapshot]; },
            reconcileDeletedRows: ids => cache.removeRows(ids),
          });
          return result;
        } catch (error) {
          instant.rows = snapshot;
          throw error;
        }
      },
    };
    const bindings = {
      instant, page: { id: 42 }, manualReorderEnabled: true,
      assignmentRowId: utils.assignmentRowId, isManageableAssignment: utils.isManageableAssignment,
      normalizeLayoutSlot: slots.normalizeLayoutSlot, normalizeBoolean: adminUtils.normalizeBoolean,
      isPageModulePubliclyVisible: adminUtils.isPageModulePubliclyVisible, comparePageAssignmentOrder: compare,
      setActionFeedback: (value: { ok: boolean; message: string }) => feedback.push(value),
      detachPageBlockAssignment: response, bulkPageBlockAssignments: response,
      updatePageBlockAssignment: response,
      reorderPageComposition: async (_pageId: number, slot: string, values: Array<{ id: number }>) => {
        commands.push({ slot, ids: values.map(value => value.id) });
        return response();
      },
      selection: { clearSelection: () => { cleared += 1; } },
    };
    const compiledHandlers = ts.transpileModule(extracted, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
    const callbacks = new Function(...Object.keys(bindings), compiledHandlers + "\nreturn {" + handlerNames.join(",") + "};")(...Object.values(bindings)) as {
      getAssignmentSiblings: (current: Row) => Row[];
      getReorderPosition: (current: Row) => { position: number; count: number };
      handleDetachAssignment: (current: Row) => Promise<void>;
      handleReorderAssignment: (current: Row, target: number) => Promise<void>;
      handleBulkExecute: (action: string, ids: string[]) => Promise<void>;
    };
    return { instant, feedback, commands, callbacks, calls: () => mutationCalls, cleared: () => cleared };
  };
  const identities = (items: Row[]) => items.map(utils.assignmentRowId);
  const collisionRows = [row(7, "hero", 0, true, "hero"), row(7, "main", 0), row(8, "main", 10, false)];
  let settle!: (result: Result) => void;
  let harness = makeHarness(collisionRows, () => new Promise<Result>(resolve => { settle = resolve; }));
  let inFlight = harness.callbacks.handleDetachAssignment(collisionRows[1]!);
  assert.deepEqual(identities(harness.instant.rows), ["hero:7", "content:7", "content:8"]);
  assert.equal(harness.feedback.length, 0, "Pending detach has no fabricated success feedback");
  settle({ ok: true, message: "confirmed detach" }); await inFlight;
  assert.deepEqual(identities(harness.instant.rows), ["hero:7", "content:8"]);
  assert.equal(harness.feedback.at(-1)?.ok, true);
  harness = makeHarness(collisionRows, async () => ({ ok: false, code: "controlled_failure", message: "detach rejected" }));
  await harness.callbacks.handleDetachAssignment(collisionRows[1]!);
  assert.deepEqual(identities(harness.instant.rows), ["hero:7", "content:7", "content:8"]);
  assert.equal(harness.feedback.at(-1)?.ok, false);
  check("Actual detach callback retains pending assignments, removes only the confirmed kind/id, and preserves rows/error feedback after failure", true);
  harness = makeHarness(collisionRows, () => new Promise<Result>(resolve => { settle = resolve; }));
  inFlight = harness.callbacks.handleBulkExecute("detach", ["content:7", "content:8"]);
  assert.deepEqual(identities(harness.instant.rows), ["hero:7", "content:7", "content:8"]);
  assert.equal(harness.feedback.length, 0);
  settle({ ok: true, message: "confirmed bulk detach" }); await inFlight;
  assert.deepEqual(identities(harness.instant.rows), ["hero:7"]);
  assert.equal(harness.cleared(), 1);
  harness = makeHarness(collisionRows, async () => { throw new Error("bulk rejected"); });
  await assert.rejects(harness.callbacks.handleBulkExecute("detach", ["content:7", "content:8"]), /bulk rejected/u);
  assert.deepEqual(identities(harness.instant.rows), ["hero:7", "content:7", "content:8"]);
  assert.equal(harness.cleared(), 0);
  assert.equal(harness.feedback.at(-1)?.ok, false);
  check("Actual bulk detach callback removes confirmed assignments after settlement and retains source/selection on failure", true);
  harness = makeHarness(collisionRows, async () => ({ ok: true, message: "confirmed reorder" }));
  assert.deepEqual(identities(harness.callbacks.getAssignmentSiblings(collisionRows[1]!)), ["content:7", "content:8"]);
  assert.deepEqual(harness.callbacks.getReorderPosition(collisionRows[2]!), { position: 1, count: 2 });
  await harness.callbacks.handleReorderAssignment({ ...collisionRows[1]!, manages_assignment_on_page: false }, 1);
  harness.instant.bulkInteraction.isBlocked = true;
  await harness.callbacks.handleReorderAssignment(collisionRows[1]!, 1);
  harness.instant.bulkInteraction.isBlocked = false;
  await harness.callbacks.handleReorderAssignment(collisionRows[1]!, -1);
  await harness.callbacks.handleReorderAssignment(collisionRows[1]!, 2);
  await harness.callbacks.handleReorderAssignment(collisionRows[1]!, 0);
  await harness.callbacks.handleReorderAssignment(collisionRows[0]!, 1);
  assert.equal(harness.calls(), 0, "Unmanageable, blocked, Hero and unavailable target positions never mutate");
  await harness.callbacks.handleReorderAssignment(collisionRows[2]!, 0);
  assert.deepEqual(harness.commands, [{ slot: "main", ids: [8, 7] }]);
  assert.deepEqual(harness.instant.rows.map(current => [utils.assignmentRowId(current), current.sort_order]), [["hero:7", 0], ["content:7", 20], ["content:8", 10]]);
  harness = makeHarness(collisionRows, async () => ({ ok: false, code: "controlled_failure", message: "reorder rejected" }));
  await harness.callbacks.handleReorderAssignment(collisionRows[2]!, 0);
  assert.deepEqual(harness.instant.rows, collisionRows);
  assert.equal(harness.feedback.at(-1)?.ok, false);
  check("Actual reorder callback rejects permission/Pending/boundary/Hero cases, keeps hidden same-Region siblings and restores controlled failure state", true);
  check("Regression negatives reject lost topology, Region panels, Charcoal headers and revived counters",
    !hasPageVisualMapComposition(source.replace(/presentation="panel"/u, 'presentation="default"'))
      && !hasPageVisualMapComposition(source.replace(/sectionHeaderPresentation="premium"/u, 'sectionHeaderPresentation="default"'))
      && !hasPageVisualMapComposition(source.replace(/<AdminModuleSectionHeader/u, '<AdminModuleSectionHeader sectionSummary={rows.length}'))
      && !hasPageVisualMapComposition(source.replace(/resolveVenesiaThemeLayout\(/u, "lostThemeLayout(").replace(/VENISIA_THEME_CONTRACT\.resolveLayout\(/u, "lostThemeLayout(")));
}

function hasPageFamilyPresentation(client:string,map:string,header:string,route:string) {
  const ast=pageCompositionAst(client),tabs=ast.owned("AdminModuleTabs");if(tabs.length!==1||ast.owned("AdminPageExperience").some(node=>ast.attr(node,"as")!=='"div"')||ast.attr(tabs[0]!,"navigationEventName")!=='"admin-page-blocks-navigation"'||!header.includes('visualPreset="pages"')||pageCompositionAst(route).owned("AdminPageExperience").some(node=>pageCompositionAst(route).attr(node,"as")!=='"div"'))return false;
  const property=tabs[0]!.attributes.properties.find((node):node is ts.JsxAttribute=>ts.isJsxAttribute(node)&&node.name.getText(ast.tree)==="tabs")?.initializer;if(!property||!ts.isJsxExpression(property)||!property.expression||!ts.isArrayLiteralExpression(property.expression))return false;
  const ids:string[]=[];for(const item of property.expression.elements){if(!ts.isObjectLiteralExpression(item))return false;const value=(name:string)=>item.properties.find((node):node is ts.PropertyAssignment=>ts.isPropertyAssignment(node)&&node.name.getText(ast.tree)===name)?.initializer?.getText(ast.tree),id=value("id");if(!id)return false;ids.push(JSON.parse(id) as string);if(value("sectionHeaderPresentation")!=='"premium"'||value("sectionHeaderClassName")!=="ADMIN_PREMIUM_HEADER_CHARCOAL_SURFACE_CLASS_NAME")return false;}
  if(ids.join("|")!=="seo|layout|map|modules"||!ast.owned("AdminFormSection").some(node=>ast.attr(node,"presentation")==='"panel"'&&ast.inside(ast.owned("PageVisualSlotMap")[0]!,node.parent))||!client.includes('placement="global"'))return false;
  return hasPageVisualMapComposition(map);
}

function verifyPageCompositionPresentation() {
  const base="src/app/admin/pages-blocks/pages/[id]/",seo=read(base+"PageSeoPanel.tsx"),layout=read(base+"PageLayoutManager.tsx"),assign=read(base+"page-blocks/PageBlocksAssignModal.tsx"),client=read(base+"PageBlocksClient.tsx"),map=read("src/components/admin/page-blocks/PageVisualSlotMap.tsx"),header=read(base+"page-blocks/PageBlocksHeader.tsx"),route=read(base+"page.tsx");
  check("Page Composition keeps its actual four premium charcoal tabs, canonical map panels/Grid and existing Page header/feedback owners",hasPageFamilyPresentation(client,map,header,route));
  check("Page SEO uses the actual PendingFields inner20px stack with sibling panel and native Sticky submit, preserving all eight hidden payload bindings",hasPageSeoComposition(seo));
  check("Page Layout keeps panel/field owners and pending commands, with only its Save command in a standalone canonical Actions bar",hasPageLayoutComposition(layout));
  check("Page assignment preserves all four native dispatch branches, pending fieldset, footer form ownership, canonical labels/hints and existing close handler",hasPageAssignmentComposition(assign));
  const seoAst=pageCompositionAst(seo),bar=seoAst.owned("AdminStickyFormBar")[0]!,stack=bar.parent.parent;assert.ok(ts.isJsxElement(stack));const lostStack=seo.slice(0,stack.openingElement.getStart(seoAst.tree))+"<div>"+seo.slice(stack.openingElement.end);
  check("Page family negatives reject lost headers/map owner, ineffective or nested SEO actions, altered payload, detached layout save and lost assignment pending/dispatch",
    !hasPageFamilyPresentation(client.replace('sectionHeaderPresentation: "premium"','sectionHeaderPresentation: "panel"'),map,header,route)&&
    !hasPageFamilyPresentation(client,map.replace('presentation="panel"','presentation="default"'),header,route)&&
    !hasPageSeoComposition(lostStack)&&!hasPageSeoComposition(seo.replace('name="page_id"','name="lost_page_id"'))&&!hasPageSeoComposition(seo.replace('presentation="panel"','presentation="premium"'))&&!hasPageSeoComposition(seo.replace("<AdminStickyFormBar","<AdminFormSection><AdminStickyFormBar").replace("</AdminStickyFormBar>","</AdminStickyFormBar></AdminFormSection>"))&&
    !hasPageLayoutComposition(layout.replace('presentation="panel"','presentation="default"'))&&!hasPageLayoutComposition(layout.replace("onClick={handleSaveLayout}","onClick={handleSelectLayout}"))&&!hasPageLayoutComposition(layout.replace("<AdminStickyFormBar","<AdminFormSection><AdminStickyFormBar").replace("</AdminStickyFormBar>","</AdminStickyFormBar></AdminFormSection>"))&&
    !hasPageAssignmentComposition(assign.replace("pending={assignPending}","pending={false}"))&&!hasPageAssignmentComposition(assign.replace('form="assign-page-block-form"','form="other-form"'))&&!hasPageAssignmentComposition(assign.replace("? assignHeroAction","? assignBlockAction"))&&!hasPageAssignmentComposition(assign.replace('name="is_visible"','name="lost_visibility"'))&&!hasPageAssignmentComposition(assign.replace('presentation="panel"','presentation="default"'))&&!hasPageAssignmentComposition(assign.replace("textInset: true","textInset: false"))&&!hasPageAssignmentComposition(assign.replaceAll("data-admin-form-label-text","data-lost-label-marker"))&&!hasPageLayoutComposition(layout.replaceAll("data-admin-form-label-text","data-lost-label-marker")));
}

function rejects(run: () => unknown) {
  try {
    run();
    return false;
  } catch {
    return true;
  }
}

const tabsOwner = read("src/components/admin/ui/AdminModuleTabs.tsx");
const feedbackOwner = read("src/components/admin/AdminFeedbackProvider.tsx");
const pagesClient = read(
  "src/app/admin/pages-blocks/pages/[id]/PageBlocksClient.tsx",
);
const pagesHeader = read(
  "src/app/admin/pages-blocks/pages/[id]/page-blocks/PageBlocksHeader.tsx",
);
const presentation = read(
  "src/components/admin/page-blocks/ModuleEditorPresentation.tsx",
);
const presentationContract = read(
  "src/lib/page-blocks/module-editor-presentation-contract.ts",
);
const blockEditorHeader = read(
  "src/components/admin/page-blocks/BlockEditorContextHeader.tsx",
);
const heroCtaEditor = read(
  "src/app/admin/pages-blocks/blocks/hero/[id]/HeroCtaFields.tsx",
);
const heroContentControls = read("src/lib/hero/hero-content-controls.ts");
const dynamicHero = read("src/components/sections/DynamicHeroSection.tsx");
const projectDetailsHero = read(
  "src/components/projects/details/ProjectDetailsHero.tsx",
);
const assignmentField = read(
  "src/components/admin/page-blocks/ModulePageAssignmentsField.tsx",
);
const crossPageUsageBanner = read(
  "src/components/admin/page-blocks/ModuleCrossPageUsageBanner.tsx",
);
const blockStatusOwner = read("src/lib/page-blocks/admin-utils.ts");
const formSwitchOwner = read("src/components/admin/ui/AdminFormSwitch.tsx");
const blockTypes = read("src/lib/page-blocks/types.ts");
const mediaOwner = read("src/components/admin/media/AdminMediaImageField.tsx");
const routeSlotPolicy = read(
  "src/lib/page-composition/page-assignment-contract.ts",
);
const compatibilityPresentation = read(
  "src/lib/page-composition/module-registry-metadata.ts",
);
const slotMap = read("src/components/admin/page-blocks/PageVisualSlotMap.tsx");
const serverSlotGuard = read(
  "src/app/admin/pages-blocks/pages/page-actions/helpers.ts",
);
const homeProjectsActions = read(
  "src/app/admin/pages-blocks/blocks/content/actions.ts",
);
const cardsActions = read("src/app/admin/pages-blocks/blocks/cards/actions.ts");
const cardsRepeater = read(
  "src/components/admin/page-blocks/editors/AdminCardsItemsField.tsx",
);
const cardsEditor = read("src/components/admin/page-blocks/CardsModuleEditClient.tsx");
const breadcrumbRepeater = read(
  "src/components/admin/page-blocks/editors/BreadcrumbManualItemsField.tsx",
);
const breadcrumbActions = read(
  "src/app/admin/pages-blocks/blocks/breadcrumb/actions.ts",
);
const breadcrumbEditor = read(
  "src/components/admin/page-blocks/BreadcrumbModuleEditClient.tsx",
);
const breadcrumbEditRoute = read(
  "src/app/admin/pages-blocks/blocks/breadcrumb/[id]/page.tsx",
);
const breadcrumbListRoute = read(
  "src/app/admin/pages-blocks/blocks/breadcrumb/page.tsx",
);
const breadcrumbConfig = read("src/lib/page-blocks/configs.ts");
const sharedDataGrid = read("src/components/admin/ui/AdminDataGrid.tsx");
const heroPublicLoader = read("src/lib/load-hero-section.ts");
const pageBlockPublicLoader = read("src/lib/page-blocks/load-page-blocks.ts");
const feedPublicLoader = read("src/lib/feed-modules/load-feed-modules.ts");
const featuredPublicLoader = read(
  "src/lib/featured-modules/load-featured-modules.ts",
);
const mediaSidebarPublicLoader = read(
  "src/lib/media-sidebar-modules/load-media-sidebar-modules.ts",
);
const mediaHubPublicLoader = read(
  "src/lib/media-hub-modules/load-media-hub-modules.ts",
);
const pageCompositionLoader = read(
  "src/lib/page-blocks/load-page-composition.ts",
);
const mediaHubRenderPlan = read(
  "src/lib/media-hub-modules/build-media-hub-render-plan.ts",
);
const publicationClosureMigration = read(
  "sql/migrations/20260807120000_system_publication_summary_cards_closure.sql",
);
const pagesListClient = read(
  "src/app/admin/pages-blocks/pages/PagesTableClient.tsx",
);
const blocksHub = read("src/app/admin/pages-blocks/blocks/page.tsx");
const blockManager = read(
  "src/components/admin/page-blocks/BlockModuleManagerClient.tsx",
);
const contentManager = read(
  "src/app/admin/pages-blocks/blocks/content/ContentBlocksTableClient.tsx",
);
const summaryManager = read(
  "src/app/admin/pages-blocks/blocks/BlockTemplateSummaryListClient.tsx",
);
const mediaHubListRoute = read(
  "src/app/admin/pages-blocks/blocks/media-hub/page.tsx",
);
const mediaSidebarListRoute = read(
  "src/app/admin/pages-blocks/blocks/media-sidebar/page.tsx",
);
const mediaHubActions = read(
  "src/app/admin/pages-blocks/blocks/media-hub/actions.ts",
);
const mediaSidebarActions = read(
  "src/app/admin/pages-blocks/blocks/media-sidebar/actions.ts",
);
const moduleListManagers = [
  blockManager,
  contentManager,
  summaryManager,
  read("src/app/admin/pages-blocks/blocks/hero/HeroManagerClient.tsx"),
];
const pageCompositionRoute = read(
  "src/app/admin/pages-blocks/pages/[id]/page.tsx",
);
const assignmentColumns = read(
  "src/lib/page-blocks/admin-collection-columns.ts",
);
const assignmentGrid = read(
  "src/app/admin/pages-blocks/pages/[id]/page-blocks/PageBlocksAssignmentsGrid.tsx",
);
const assignmentRow = read(
  "src/app/admin/pages-blocks/pages/[id]/page-blocks/PageBlocksAssignmentRow.tsx",
);
const moduleEditRegistry = read("src/lib/page-blocks/module-edit-registry.ts");
const contentEditRoute = read(
  "src/app/admin/pages-blocks/blocks/content/[id]/page.tsx",
);
const contentEditClient = read(
  "src/components/admin/page-blocks/ContentModuleEditClient.tsx",
);
const contentClientAst = ts.createSourceFile("ContentModuleEditClient.tsx", contentEditClient, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const contentClientFunction = contentClientAst.statements.find((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === "ContentModuleEditClient");
assert.ok(contentClientFunction?.body);
const hubNavigationDeclarations = contentClientFunction.body.statements.filter((node) =>
  ts.isVariableStatement(node) && node.declarationList.declarations.some((declaration) =>
    ts.isIdentifier(declaration.name) && ["projectsHubPage", "usesProjectsHubPageNavigation", "projectsHubNavigation"].includes(declaration.name.text),
  ),
);
assert.equal(hubNavigationDeclarations.length, 3);
const resolveActualHubNavigation = new Function("assignmentContext", "editorKey", ts.transpileModule(
  `${hubNavigationDeclarations.map((node) => node.getText(contentClientAst)).join("\n")}\nreturn projectsHubNavigation;`,
  { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } },
).outputText) as (context: { pages: { id: number; slug: string; path: string }[] }, key: string) => { backHref: string; backLabel: string } | null;
const hubEditorKeys = ["projects-hub-hero", "projects-hub-featured", "projects-hub-map"];
check("Hub editors resolve arbitrary canonical Page identity from existing assignment context and safely fall back when absent", hubEditorKeys.every((key) =>
  resolveActualHubNavigation({ pages: [{ id: 36, slug: "other", path: "/other" }, { id: 813, slug: "projects", path: "/projects" }] }, key)?.backHref === "/admin/pages-blocks/pages/813" &&
  resolveActualHubNavigation({ pages: [] }, key)?.backHref === "/admin/pages-blocks/blocks/content" &&
  resolveActualHubNavigation({ pages: [{ id: 36, slug: "projects", path: "/other" }] }, key)?.backHref === "/admin/pages-blocks/blocks/content",
) && resolveActualHubNavigation({ pages: [{ id: 813, slug: "projects", path: "/projects" }] }, "projects-hub-listing")?.backHref === "/admin/pages-blocks/blocks/content");
check("Explicit Page return retains priority over the Hub default", resolveModuleEditorReturnNavigation("812", "/admin/pages-blocks/pages?q=QA")?.backHref === "/admin/pages-blocks/pages/812?tab=modules&return_to=%2Fadmin%2Fpages-blocks%2Fpages%3Fq%3DQA" && presentation.indexOf("if (returnNavigation)") < presentation.indexOf('return "backHref" in props'));
const genericContentEditor = read(
  "src/components/admin/page-blocks/editors/GenericContentModuleEditor.tsx",
);
const contentSection = read("src/components/sections/ContentSection.tsx");
const topicsIntroSection = read("src/components/topics/TopicsIntroSection.tsx");
const topicsCmsMappers = read("src/components/topics/topics-cms-mappers.ts");
const slotModuleNodes = read(
  "src/components/page-composition/slot-module-nodes.tsx",
);
const slotRenderPlan = read(
  "src/components/page-composition/build-slot-render-plan.ts",
);
const adminQueries = read("src/lib/page-blocks/admin-queries.ts");
const adminRevalidationOwner = read("src/lib/page-blocks/admin-revalidate.ts");
const assignmentModalOwner = read(
  "src/app/admin/pages-blocks/pages/[id]/page-blocks/use-page-blocks-assign-modal.ts",
);
const assignmentContextQuery = read(
  "src/lib/page-blocks/module-assignments-query.ts",
);
const heroDetailRoute = read(
  "src/app/admin/pages-blocks/blocks/hero/[id]/page.tsx",
);
const heroEditor = read(
  "src/app/admin/pages-blocks/blocks/hero/[id]/HeroEditClient.tsx",
);
const heroText = read(
  "src/app/admin/pages-blocks/blocks/hero/[id]/HeroTextFieldRow.tsx",
);
const heroOrderEditor = read(
  "src/app/admin/pages-blocks/blocks/hero/[id]/HeroElementOrderEditor.tsx",
);
const adoptionManifest = read(
  "src/lib/admin/interaction-system/adoption-manifest.ts",
);

check(
  "all shared module managers scope visibility pending to the active row",
  moduleListManagers.every(
    (source) =>
      source.includes("instant.getRowInteraction") &&
      source.includes('pendingAction === "visibility"') &&
      !source.includes("interaction.isBlocked") &&
      !source.includes("instant.rowPending?.rowId") &&
      !source.includes("instant.rowPending !== null"),
  ),
);
check(
  "module manager search and pagination exclude row mutation pending",
  !blockManager.includes("pending: collectionBusy") &&
    !blockManager.includes("pending={collectionBusy}") &&
    !contentManager.includes("pending: table.isPending") &&
    !contentManager.includes("pending={table.isPending}") &&
    !summaryManager.includes("pending={instant.bulkInteraction") &&
    moduleListManagers.every(
      (source) =>
        !source.includes("pending: isBusy") &&
        !source.includes("pending={isBusy}"),
    ),
);

check(
  "Page Composition feedback uses the global shared location without a reserved feedback viewport",
  pagesClient.includes("<AdminFeedbackRegion") &&
    pagesClient.includes('placement="global"') &&
    feedbackOwner.includes('return placement === "inline" ? (') &&
    !feedbackOwner.includes("stabilizeLayout") &&
    !feedbackOwner.includes("h-[72px]"),
);

check(
  "Page Modules summary is owned by the shared Section Hero",
  tabsOwner.includes("sectionSummary") &&
    pagesClient.includes("PageModuleKindsSummary") &&
    pagesClient.includes("sectionSummary:") &&
    pagesClient.includes("مرجع موديولات الصفحة ${page.title || page.slug}") &&
    !pagesClient.includes("PageModuleKindsBar") &&
    !pagesHeader.includes("{usedModuleKinds.length}"),
);

check(
  "Page Composition resolves product-facing Hero classification without changing the Content persistence route",
  await verifyHeroProductClassification() &&
    moduleKindLabel("content", "projects-hub-hero", "projects-hub-hero") ===
    "Hero" &&
    moduleKindLabel(
      "content",
      "projects-hub-listing",
      "projects-hub-listing",
    ) === "Content" &&
    moduleEditRegistry.includes("resolveModuleProductKind") &&
    pagesClient.includes("resolveModuleProductKind") &&
    pagesClient.includes("listKind: assignment.module_kind") &&
    assignmentRow.includes("row.template_slug") &&
    assignmentRow.includes("row.template_variant") &&
    assignmentRow.includes("moduleEditHref(row.module_kind"),
);

check(
  "field nature controls responsive spans and long content defaults to full width",
  presentation.includes("ModuleEditorFieldGrid") &&
    presentation.includes("ModuleEditorField") &&
    presentationContract.includes('"short-description": { defaultSpan: 6') &&
    presentationContract.includes('"long-content": { defaultSpan: 12') &&
    presentationContract.includes('canonical: "eyebrow"') &&
    presentationContract.includes('labelAr: "النص التمهيدي"'),
);

const fieldLayoutAdopters = executableModuleEditorSources.filter(
  ({ path, source }) =>
    path !== "src/components/admin/page-blocks/ModuleEditorPresentation.tsx" &&
    source.includes("<ModuleEditorField"),
);

check(
  "all eligible field-layout editors adopt the shared presentation contract",
  fieldLayoutAdopters.length > 0 &&
    fieldLayoutAdopters.every(({ path, source }) => {
      return (
        existsSync(resolve(ROOT, path)) &&
        source.includes("ModuleEditorFieldGrid")
      );
    }),
);

const ctaEditor = read(
  "src/components/admin/page-blocks/CtaModuleEditClient.tsx",
);
const heroDescriptionFormatForm = new FormData();
heroDescriptionFormatForm.set("description_bold", "true");
const heroDescriptionFormatControls = parseHeroContentControlsFormData(
  heroDescriptionFormatForm,
);
check(
  "CTA keeps introductory and short-description copy on the shared one-line field presentation",
  ctaEditor.includes('name="eyebrow"') &&
    ctaEditor.includes('name="description"') &&
    ctaEditor.includes('<ModuleEditorField nature="short-text" span={6}>') &&
    !ctaEditor.includes('<textarea\n                        name="description"') &&
    !ctaEditor.includes("h-[72px]"),
);

check(
  "CTA family adopts five flat functional tabs while preserving fixed fields and inactive native FormData",
  (() => {
    const tree = ts.createSourceFile("CtaModuleEditClient.tsx", ctaEditor, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const elements: (ts.JsxOpeningElement | ts.JsxSelfClosingElement)[] = [];
    const visit = (node: ts.Node) => {
      if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) elements.push(node);
      ts.forEachChild(node, visit);
    };
    visit(tree);
    const tagged = (tag: string) => elements.filter(node => node.tagName.getText(tree) === tag);
    const attr = (node: ts.JsxOpeningElement | ts.JsxSelfClosingElement, name: string) => node.attributes.properties.find((prop): prop is ts.JsxAttribute => ts.isJsxAttribute(prop) && prop.name.getText(tree) === name);
    const tabs = tagged("ModuleEditorTabs");
    assert.equal(tabs.length, 1);
    const initializer = attr(tabs[0], "tabs")?.initializer;
    assert.ok(initializer && ts.isJsxExpression(initializer) && initializer.expression && ts.isArrayLiteralExpression(initializer.expression));
    const tabRows = initializer.expression.elements.map(node => {
      assert.ok(ts.isObjectLiteralExpression(node));
      const id = node.properties.find((prop): prop is ts.PropertyAssignment => ts.isPropertyAssignment(prop) && prop.name.getText(tree) === "id");
      assert.ok(id && ts.isStringLiteral(id.initializer));
      return { id: id.initializer.text, source: node.getText(tree) };
    });
    assert.deepEqual(tabRows.map(row => row.id), ["content", "images", "cta", "presentation", "pages"]);
    const panel = (id: string) => tabRows.find(row => row.id === id)!.source;
    for (const field of ["eyebrow", "title", "description", "highlight"]) {
      assert.ok(panel("content").includes('name="' + field + '"'));
      assert.ok(panel("content").includes('showName="show_' + field + '"'));
      assert.ok(panel("content").includes('boldName="' + field + '_bold"'));
      assert.ok(panel("content").includes('alignmentName="' + field + '_alignment"'));
    }
    assert.equal(tagged("ModuleEditorField").filter(node => attr(node, "nature")?.initializer?.getText(tree) === '"short-text"' && attr(node, "span")?.initializer?.getText(tree) === "{6}").length, 4);
    assert.equal(tagged("ModuleEditorVisibilityAlignRow").length, 5);
    assert.ok(panel("cta").includes('showName="show_cta"') && panel("cta").includes('boldName="cta_bold"') && panel("cta").includes('alignmentName="cta_alignment"'));
    for (const id of ["images", "presentation", "pages"]) assert.ok(!panel(id).includes("sectionHeaderPresentation:"), "CTA delegates each applicable tab header to the canonical owner instead of selecting the compact control-header override");
    assert.ok(panel("presentation").includes('name="background_style"'));
    const backgroundChoice = tagged("AdminFormListboxSelect").find(node => attr(node, "name")?.initializer?.getText(tree) === '"background_style"');
    assert.ok(backgroundChoice && attr(backgroundChoice, "controlSize")?.initializer?.getText(tree) === '"compact"', "CTA background style adopts the shared36px choice port without changing its options");
    assert.equal(attr(backgroundChoice, "labelClassName")?.initializer?.getText(tree), "{adminFormLabelClassName()}", "CTA uses the reference shared label inset port");
    for (const style of ["dark", "gold", "gradient"]) assert.ok(panel("presentation").includes('value: "' + style + '"'));
    assert.equal(tagged("AdminMediaImageField").length, 1);
    const media = tagged("AdminMediaImageField")[0];
    assert.equal(attr(media, "name")?.initializer?.getText(tree), '"background_image"');
    assert.ok(attr(media, "defaultValue")?.initializer?.getText(tree).includes("config.backgroundImage"));
    assert.equal(attr(media, "altName"), undefined);
    assert.ok(panel("images").includes("<AdminMediaImageField"));
    assert.equal(tagged("AdminLinkField").length, 2);
    for (const prefix of ["primary_cta", "secondary_cta"]) {
      const field = tagged("AdminLinkField").find(node => attr(node, "prefix")?.initializer?.getText(tree) === '"' + prefix + '"');
      assert.ok(field && attr(field, "showAnchor"));
      assert.ok(panel("cta").includes('name="' + prefix + '_label"') && panel("cta").includes('prefix="' + prefix + '"'));
      assert.equal(attr(field, "presentation")?.initializer?.getText(tree), '"inline"');
    }
    const pages = tagged("ModuleEditorPagesTab");
    assert.equal(pages.length, 1);
    assert.equal(attr(pages[0], "presentation"), undefined);
    assert.equal(attr(pages[0], "showUsageBanner")?.initializer?.getText(tree), "{false}");
    assert.equal(attr(pages[0], "assignmentContext")?.initializer?.getText(tree), "{assignmentContext}");
    for (const [name, value] of [["id", "{block.id}"], ["slug", "{block.slug}"], ["variant", '{block.variant ?? "band"}'], ["style_preset", '{block.style_preset ?? "premium-dark"}']]) {
      const input = tagged("input").filter(node => attr(node, "name")?.initializer?.getText(tree) === '"' + name + '"');
      assert.equal(input.length, 1);
      assert.equal(attr(input[0], "type")?.initializer?.getText(tree), '"hidden"');
      assert.equal(attr(input[0], "value")?.initializer?.getText(tree), value);
    }
    assert.equal(tagged("AdminFormRuntime").length, 1);
    assert.equal(tagged("AdminFormPendingFields").length, 0, "The Form Runtime owns pending protection without a second fieldset adapter");
    assert.equal(tagged("ModuleEditorIdentitySection").length, 1);
    assert.equal(tagged("ModuleEditorSaveArea").length, 1);
    assert.equal(tagged("form").length, 0);
    assert.equal(attr(tagged("AdminFormRuntime")[0], "redirectAction")?.initializer?.getText(tree), "{updateAction}");
    assertCanonicalCtaEditor(ctaEditor);
    assert.ok(!ctaEditor.includes("AdminRichTextEditor") && !ctaEditor.includes("<textarea"));
    assert.ok(!/block\.(?:id|slug)\s*={2,3}|\.module\.css/.test(ctaEditor));
    const tabsOwner = read("src/components/admin/ui/AdminModuleTabs.tsx");
    assert.ok(tabsOwner.includes("hidden={tab.id !== activeId}") && tabsOwner.includes("{tab.content}"));
    return true;
  })(),
);

check(
  "CTA family uses existing premium headers and metadata without overriding saved entity names or other families",
  (() => {
    assert.ok(hasBlockEditorPresentation(ctaEditor), "CTA inherits the unified module owner defaults");
    assert.ok(hasCtaNestedPanelPresentation(ctaEditor) && ctaEditor.includes("<AdminFormGrid columns={2}"));
    const metadata = MODULE_KIND_METADATA.cta.editorSections!;
    for (const [id, label] of [["content", MODULE_EDITOR_TAB_LABELS.text], ["images", MODULE_EDITOR_TAB_LABELS.images], ["cta", MODULE_EDITOR_TAB_LABELS.cta], ["presentation", "إعدادات العرض"], ["pages", MODULE_EDITOR_TAB_LABELS.visibility]]) {
      assert.equal(metadata[id].navigationLabelAr, label);
      assert.equal(resolveModuleEditorTabId(id, ["content", "images", "cta", "presentation", "pages"]), id);
    }
    assert.equal(metadata.cta.sectionChrome, "implicit", "CTA format card retains its functional heading without a duplicate tab header");
    assert.equal(metadata.content.sectionHeadingAr, "نصوص الدعوة للإجراء");
    assert.equal(metadata.content.sectionChrome, undefined);
    for (const id of ["content", "images", "presentation"]) { assert.ok(metadata[id].sectionHeadingAr); assert.equal(metadata[id].sectionDescriptionAr, null); }
    assert.equal(metadata.pages.sectionHeadingAr, "الظهور في الصفحات");
    assert.equal(metadata.pages.sectionDescriptionAr, null);
    const header = pageCompositionAst(ctaEditor).owned("ModuleEditorHeader")[0]!.getText();
    assert.ok(header.includes("entityName={block.name}") && !header.includes("moduleSlug="));
    for (const name of ["دعوة محفوظة", "اسم محدث"]) assert.equal(getModuleEditorHeaderMetadata("cta", undefined, name)?.titleAr, name);
    assert.equal(getModuleEditorHeaderMetadata("cta", "topics-insight-cta", "اسم محفوظ")?.titleAr, "اسم محفوظ");
    assert.ok(!/navigationLabelAr=|sectionHeadingAr=|sectionDescriptionAr=/.test(ctaEditor));
    return true;
  })(),
);

check(
  "CTA save and public-read paths retain canonical assignment, permission, formatting and link owners",
  (() => {
    const action = read("src/app/admin/pages-blocks/blocks/cta/actions.ts");
    const loader = read("src/lib/page-blocks/load-page-blocks.ts");
    assert.ok(action.includes("requireAdminSession()") && action.includes("coordinateMediaReferenceEntityMutation"));
    assert.ok(action.includes('backgroundImage: cleanText(formData.get("background_image"))'));
    assert.ok(action.includes("buildPageBlockTextFormattingPatch") && action.includes("linkFieldFromFormData"));
    assert.match(action, /saveModuleTemplateWithPageAssignments\(\s*"cta",\s*id,\s*nextRow,\s*parsePageIdsFromForm\(formData\),\s*actor\s*,?\s*\)/);
    assert.ok(action.includes("withModuleEditorReturnContextFromForm"));
    assertCtaPublicLoadContract(loader);
    assert.ok(loader.includes("isPageModulePubliclyVisible(row.is_visible, template.status)"));
    return true;
  })(),
);

check(
  "Hero description uses the shared one-line field and persists Bold through the public Hero contract",
  heroEditor.includes("<HeroTextFieldRow") &&
    heroEditor.includes('name="description"') &&
    heroEditor.split('boldName="description_bold"').length - 1 === 2 &&
    heroEditor.includes("boldDefault={controls.descriptionBold}") &&
    !heroEditor.includes("AdminRichTextEditor") &&
    heroText.includes("<input") &&
    !heroText.includes("<textarea") &&
    heroContentControls.includes("descriptionBold: boolean") &&
    heroContentControls.includes('readBoolean(\n      "description_bold"') &&
    heroDescriptionFormatControls.descriptionBold === true &&
    dynamicHero.includes(
      'activeConfig.descriptionBold ? "font-bold" : "font-normal"',
    ) &&
    dynamicHero.includes(
      'config.descriptionBold ? "font-bold" : "font-normal"',
    ) &&
    projectDetailsHero.includes(
      'resolvedPresentation.descriptionBold ? "font-bold" : "font-normal"',
    ),
);

check(
  "shared content-field adoption distinguishes paired short copy from full-width long content",
  read(
    "src/components/admin/page-blocks/editors/GenericContentModuleEditor.tsx",
  ).includes('<ModuleEditorField nature="short-description" span={6}>') &&
    read(
      "src/components/admin/page-blocks/editors/AboutPrinciplesModuleEditor.tsx",
    ).includes('<ModuleEditorField nature="long-content" span={12}>') &&
    read(
      "src/components/admin/page-blocks/editors/VisionGoalsModuleEditor.tsx",
    ).includes('<ModuleEditorField nature="long-content" span={12}>'),
);

const normalizedIntro = asContentConfig({
  eyebrow: "Intro",
  title: "Title",
  subtitle: "Subtitle",
  body: "Description",
  showDescription: false,
  titleBold: false,
  subtitleAlignment: "left",
});

check(
  "generic Content contract owns reusable text-only Intro copy, formatting, and visibility",
  normalizedIntro.eyebrow === "Intro" &&
    normalizedIntro.title === "Title" &&
    normalizedIntro.subtitle === "Subtitle" &&
    normalizedIntro.body === "Description" &&
    normalizedIntro.showDescription === false &&
    normalizedIntro.titleBold === false &&
    normalizedIntro.subtitleAlignment === "left" &&
    !breadcrumbConfig.includes("CONTENT_INTRO_LAYOUTS") &&
    !breadcrumbConfig.includes("CONTENT_INTRO_SPACING_PRESETS") &&
    contentEditClient.includes('block.slug === "topics-intro"') &&
    contentEditClient.includes('block.variant === "intro"'),
);

const genericIntroAdminProof = {
  presentationClass: presentation.includes("className?: string"),
  equalHeight: genericContentEditor.includes('className={compactTextCards ? undefined : "h-full"}'),
  body: genericContentEditor.includes('name="body"'),
  oneLine: genericContentEditor.includes('className={fieldClassName()}'),
  adoption: contentEditClient.includes("introPresentation={isGenericIntro}"),
  textOnly:
    !genericContentEditor.includes("AdminMediaImageField") &&
    !genericContentEditor.includes('name="image"') &&
    !genericContentEditor.includes('name="intro_layout"') &&
    !genericContentEditor.includes('name="intro_spacing"'),
  saveBoundary:
    homeProjectsActions.includes('body: cleanText(formData.get("body"))') &&
    !homeProjectsActions.includes('formData.has("intro_layout")'),
};

check(
  "generic Intro Admin keeps four equal-height copy cards, a one-line description, and shared formatting controls",
  Object.values(genericIntroAdminProof).every(Boolean),
);

check(
  "public Intro rendering is shared and binds subtitle plus description without a Topics collection consumer",
  contentSection.includes("export function ContentIntroPresentation") &&
    contentSection.includes("config.subtitle?.trim()") &&
    contentSection.includes("config.body?.trim()") &&
    contentSection.includes('data-content-intro-presentation=""') &&
    !contentSection.includes("data-content-intro-media") &&
    !contentSection.includes('from "next/image"') &&
    topicsIntroSection.includes("ContentIntroPresentation") &&
    slotModuleNodes.includes("<ContentIntroPresentation") &&
    slotModuleNodes.includes("asContentConfig(block.template.config)") &&
    !topicsCmsMappers.includes("mapTopicsIntroBlock") &&
    !topicsIntroSection.includes("loadPublicTopicsListing") &&
    !contentSection.includes("loadPublicTopicsListing") &&
    !genericContentEditor.includes("collection_source") &&
    !genericContentEditor.includes("item_limit") &&
    !genericContentEditor.includes("pagination"),
);

check(
  "Breadcrumb adopts intrinsic source controls and embedded switches without a redundant manual-link hint",
  alignedBreadcrumb(breadcrumbEditor) &&
    !breadcrumbEditor.includes(
      'label="إظهار الرئيسية" value="true" defaultChecked={config.showHome !== false} surface',
    ) &&
    !breadcrumbRepeater.includes(
      "للعناصر اليدوية فقط: اختر الرابط من النظام بدل كتابة مسار داخلي.",
    ),
);

check(
  "module editor headers use the reference meta and action density without nested status pills or a local back arrow",
  blockEditorHeader.includes("meta ?? statusInfo?.label") &&
    !blockEditorHeader.includes("AdminStatusPill") &&
    !blockEditorHeader.includes('aria-hidden="true">→'),
);

check(
  "Hero CTA adopts the shared inline Visibility Bold Alignment toolbar and persists its existing CTA element formatting",
  presentation.indexOf('data-module-editor-settings-header=""') <
    presentation.indexOf('data-module-editor-settings-body=""') &&
    presentation.includes(
      'className="flex min-w-0 flex-wrap items-center gap-1"',
    ) &&
    !presentation.includes("تنسيق الزر</span>") &&
    heroCtaEditor.includes('boldName="cta_bold"') &&
    heroContentControls.includes("ctaBold: boolean") &&
    heroContentControls.includes('readBoolean("cta_bold", defaults.ctaBold)') &&
    dynamicHero.includes('config.ctaBold ? "font-bold" : "font-medium"') &&
    projectDetailsHero.includes("resolvedPresentation.ctaBold"),
);

check(
  "Hero identity keeps the approved name360, display180 and publication160 shared tracks with a full-width variant control",
  heroEditor.includes("<ModuleEditorIdentitySection") &&
    hasCanonicalIdentityDefault(heroEditor,true) &&
    heroEditor.includes('nameLabel="اسم الهيرو"') &&
    heroEditor.includes("status={hero.status}") &&
    (() => {
      const ast = pageCompositionAst(heroEditor);
      const identity=ast.owned("ModuleEditorIdentitySection")[0];
      const containsVariant = (candidate: string) => {
        const tree = pageCompositionAst(candidate), section = tree.owned("ModuleEditorIdentitySection")[0];
        const variants = tree.owned("AdminFormListboxSelect").filter(node => tree.attr(node, "name") === '"variant"');
        return variants.length === 1 && variants.every(node => section && tree.inside(node, section.parent) && tree.attr(node,"sizing")==='"full"'&&tree.attr(node,"layout")==='"inline"'&&tree.attr(node,"inlineControlWidth")==='{ADMIN_FORM_IDENTITY_COLUMN_WIDTHS.nameSelectionStatus[1]}'&&tree.attr(node,"controlSize")==='"compact"'&&tree.attr(node,"defaultValue")==="{hero.variant}"&&tree.attr(node,"onChange")==="{setGuidanceVariant}"&&tree.attr(node,"options")==="{variantOptions}");
      };
      const variant = ast.owned("AdminFormListboxSelect").find(node => ast.attr(node, "name") === '"variant"');
      if (!identity || !variant || !containsVariant(heroEditor)) return false;
      const original = variant.getText(ast.tree);
      const misplaced = heroEditor.replace(original, "").replace("</ModuleEditorIdentitySection>", `</ModuleEditorIdentitySection>${original}`);
      assert.notEqual(misplaced, heroEditor);
      assert.ok(!containsVariant(misplaced), "Identity guard rejects a canonical variant rendered outside its actual identity owner");
      return true;
    })() &&
    !heroEditor.includes(
      "xl:grid-cols-[minmax(16rem,20rem)_max-content_max-content]",
    ) &&
    !heroEditor.includes(
      '<input type="hidden" name="variant" value="project-detail"',
    ),
);

check(
  "Project Detail Hero adopts shared page assignment and three compact independently ordered action cards",
  heroEditor.includes(
    "<ModuleEditorPagesTab\n                  moduleName={hero.name}",
  ) &&
    !heroEditor.includes("...(!isProjectDetail") &&
    heroOrderEditor.includes('data-project-hero-action-cards=""') &&
    heroOrderEditor.includes("PROJECT_HERO_ACTION_VISIBILITY_FIELDS") &&
    heroOrderEditor.includes('name="project_action_order"') &&
    heroOrderEditor.includes("id={`project-hero-action-${key}`}") &&
    heroOrderEditor.includes("<ModuleEditorRepeaterGrid>") &&
    projectDetailsHero.includes("showProjectActions") &&
    projectDetailsHero.includes("gridColumnsClassName") &&
    projectDetailsHero.includes("order.map((key)"),
);

check(
  "Hero premium composition preserves flat legacy tabs, variant capabilities and native field ownership",
  (() => {
    const tree = ts.createSourceFile("HeroEditClient.tsx", heroEditor, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const nodes: ts.Node[] = [];
    const visit = (node: ts.Node) => { nodes.push(node); ts.forEachChild(node, visit); };
    visit(tree);
    const elements = nodes.filter((node): node is ts.JsxOpeningLikeElement => ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node));
    const tagged = (tag: string) => elements.filter(node => node.tagName.getText(tree) === tag);
    const attr = (node: ts.JsxOpeningLikeElement, name: string) => node.attributes.properties.find((prop): prop is ts.JsxAttribute => ts.isJsxAttribute(prop) && prop.name.getText(tree) === name);
    const value = (node: ts.JsxOpeningLikeElement, name: string) => attr(node, name)?.initializer?.getText(tree).replace(/\s+/gu, " ");
    const variable = (name: string) => nodes.find((node): node is ts.VariableDeclaration => ts.isVariableDeclaration(node) && node.name.getText(tree) === name)?.initializer;
    const tabs = tagged("ModuleEditorTabs");
    assert.equal(tabs.length, 1);
    const tabInput = attr(tabs[0], "tabs")?.initializer;
    assert.ok(tabInput && ts.isJsxExpression(tabInput) && tabInput.expression && ts.isArrayLiteralExpression(tabInput.expression));
    const tabRows = nodes.filter((node): node is ts.ObjectLiteralExpression => ts.isObjectLiteralExpression(node) && node.pos >= tabInput.pos && node.end <= tabInput.end).flatMap(node => {
      const id = node.properties.find((prop): prop is ts.PropertyAssignment => ts.isPropertyAssignment(prop) && prop.name.getText(tree) === "id");
      if (!id || !ts.isStringLiteral(id.initializer)) return [];
      const header = node.properties.find((prop): prop is ts.PropertyAssignment => ts.isPropertyAssignment(prop) && prop.name.getText(tree) === "sectionHeaderPresentation");
      assert.ok(header && header.initializer.getText(tree).startsWith('"control"'));
      return [{ id: id.initializer.text, source: node.getText(tree) }];
    });
    assert.deepEqual(tabRows.map(row => row.id), ["content", "buttons", "media", "order", "display"]);
    assert.ok(tabInput.getText(tree).includes("...(!isStandardInternal"));
    assert.equal(value(tabs[0], "initialTabId"), "{initialTabId}");
    assert.equal(tagged("ModuleEditorSection").length, 0, "Premium field owners must not retain a duplicate section surface");
    const content = variable("contentTab");
    assert.ok(content && ts.isConditionalExpression(content) && content.condition.getText(tree) === "isProjectsHub");
    const hubEditor = tagged("ProjectsHubHeroModuleEditor").filter(node => node.pos >= content.whenTrue.pos && node.end <= content.whenTrue.end);
    assert.equal(hubEditor.length, 1, "The fourth physical Template uses its existing Projects-source editor");
    assert.equal(value(hubEditor[0]!, "config"), "{projectsHubConfig}");
    assert.ok(pageCompositionAst(heroEditor).canonical("ProjectsHubHeroModuleEditor", "/editors/ProjectsHubHeroModuleEditor"));
    assert.ok(!content.whenTrue.getText(tree).includes("<HeroTextFieldRow"), "Projects-backed Hub does not acquire manual authored slide data");
    const authored = content.whenFalse;
    assert.ok(ts.isConditionalExpression(authored) && authored.condition.getText(tree) === "isProjectDetail");
    assert.ok(authored.whenTrue.getText(tree).includes('<AdminFormGrid columns={2}>'));
    assert.ok(authored.whenFalse.getText(tree).includes('<AdminFormGrid columns={2}>'));
    const textRows = tagged("HeroTextFieldRow");
    assert.deepEqual(textRows.map(node => value(node, "name")), ['"eyebrow"', '"title"', '"highlight"', '"subtitle"', '"description"']);
    for (const row of textRows) {
      const name = value(row, "name")!.slice(1, -1);
      const suffix = name[0].toUpperCase() + name.slice(1);
      assert.equal(value(row, "defaultValue"), `{String(config.${name} ?? "")}`);
      assert.equal(value(row, "showName"), `"show_${name}"`);
      assert.equal(value(row, "boldName"), `"${name}_bold"`);
      assert.equal(value(row, "alignmentName"), `"${name}_alignment"`);
      assert.equal(value(row, "showDefault"), `{controls.show${suffix}}`);
      assert.equal(value(row, "boldDefault"), `{controls.${name}Bold}`);
      assert.equal(value(row, "alignmentDefault"), `{controls.${name}Alignment}`);
    }
    assert.ok(attr(textRows[4], "preserveRichText"));
    const detailRows = tagged("HeroVisibilityAlignRow").filter(node => node.pos >= authored.whenTrue.pos && node.end <= authored.whenTrue.end);
    assert.deepEqual(detailRows.map(node => value(node, "boldName")), ['"eyebrow_bold"', '"title_bold"', '"subtitle_bold"', '"description_bold"']);
    assert.ok(detailRows.every(node => !attr(node, "presentation") && attr(node, "icon")));
    assert.ok(!authored.whenTrue.getText(tree).includes("<HeroTextFieldRow"));
    for (const [name, expected] of [["show_highlight", "false"], ["highlight_bold", "false"], ["highlight_alignment", "right"]]) {
      const input = tagged("input").find(node => value(node, "name") === `"${name}"`);
      assert.ok(input && value(input, "type") === '"hidden"' && value(input, "value") === `"${expected}"`);
    }
    const galleries = tagged("AdminImagePathListField");
    assert.deepEqual(galleries.map(node => value(node, "name")), ['"images"', '"mobile_images"']);
    for (const [index, gallery] of galleries.entries()) {
      const viewport = index === 0 ? "desktop" : "mobile";
      assert.equal(value(gallery, "mediaSlot"), `{resolveHeroMediaSlot(guidanceVariant, "${viewport}")}`);
      assert.equal(value(gallery, "defaultValue"), index === 0 ? "{imagesText}" : "{mobileImagesText}");
      assert.equal(value(gallery, "density"), '"compact"');
      assert.equal(value(gallery, "actionPresentation"), '"card"');
      assert.equal(value(gallery, "showGuidance"), "{false}");
      assert.equal(value(gallery, "showReferenceLabel"), "{false}");
      const boundary = nodes.filter((node): node is ts.ConditionalExpression => ts.isConditionalExpression(node) && gallery.pos >= node.whenTrue.pos && gallery.end <= node.whenTrue.end).sort((left, right) => (left.end - left.pos) - (right.end - right.pos))[0];
      assert.ok(boundary, "Manual galleries retain their actual capability boundary");
      const eligible = new Function("isProjectDetail", "isProjectsHub", `return (${boundary.condition.getText(tree)});`) as (detail: boolean, hub: boolean) => boolean;
      assert.deepEqual([[false, false], [true, false], [false, true], [true, true]].map(([detail, hub]) => eligible(detail!, hub!)), [true, false, false, false], "Manual galleries remain exclusive to authored Home/Internal variants");
    }
    const composition = tagged("AdminFormListboxSelect").find(node => value(node, "name") === '"image_composition"');
    assert.ok(composition && value(composition, "sizing") === '"full"' && value(composition, "options") === "{HERO_IMAGE_COMPOSITION_OPTIONS_AR}");
    assert.equal(value(composition, "label"), '"تكوين الصورة"');
    assert.equal(value(composition, "presentation"), '"panel"');
    assert.ok(heroEditor.includes("ref={surfaceRef}") && heroEditor.includes("ref={iframeRef}"));
    assert.ok(heroEditor.includes('<HeroRenderedAreaCard previewPath={previewPath} />'));
    const pages = tagged("ModuleEditorPagesTab");
    assert.equal(pages.length, 1);
    assert.equal(attr(pages[0], "presentation"), undefined);
    assert.equal(value(pages[0], "assignmentContext"), "{assignmentContext}");
    assert.equal(attr(pages[0], "showUsageBanner"), undefined, "Hero must retain the existing shared usage banner");
    assert.ok(tabRows.find(row => row.id === "display")!.source.includes("<ModuleEditorPagesTab"));
    const runtime = tagged("AdminFormRuntime");
    assert.equal(runtime.length, 1);
    assert.equal(value(runtime[0], "redirectAction"), "{updateHeroTemplateDetails}");
    assert.equal(tagged("ModuleEditorSaveArea").length, 1);
    assert.equal(MODULE_KIND_METADATA.hero.editorSections!.content.navigationLabelAr, MODULE_EDITOR_TAB_LABELS.text);
    assert.equal(MODULE_KIND_METADATA.hero.editorSections!.display.operationalRole, "visibility");
    assert.ok(!/\.module\.css|<AdminRichTextEditor|hero\.id\s*={2,3}/u.test(heroEditor));
    return true;
  })(),
);

check(
  "Hero premium children preserve raw description, both native CTA links and isolated project action ownership",
  (() => {
    const inspect = (source: string) => {
      const tree = ts.createSourceFile("HeroChild.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      const nodes: ts.Node[] = [];
      const visit = (node: ts.Node) => { nodes.push(node); ts.forEachChild(node, visit); };
      visit(tree);
      const tagged = (tag: string) => nodes.filter((node): node is ts.JsxOpeningLikeElement => (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && node.tagName.getText(tree) === tag);
      const attr = (node: ts.JsxOpeningLikeElement, name: string) => node.attributes.properties.find((prop): prop is ts.JsxAttribute => ts.isJsxAttribute(prop) && prop.name.getText(tree) === name);
      const value = (node: ts.JsxOpeningLikeElement, name: string) => attr(node, name)?.initializer?.getText(tree).replace(/\s+/gu, " ");
      return { tree, nodes, tagged, attr, value };
    };
    const text = inspect(heroText);
    const textFormat = text.tagged("HeroVisibilityAlignRow");
    assert.equal(textFormat.length, 1);
    assert.equal(text.attr(textFormat[0], "presentation"), undefined);
    for (const name of ["alignmentName", "showName", "boldName", "alignmentDefault", "showDefault", "enableAlignment", "enableBold", "boldDefault"]) assert.equal(text.value(textFormat[0], name), `{${name}}`);
    const textInputs = text.tagged("input");
    assert.equal(textInputs.length, 2);
    assert.equal(text.value(textInputs[0], "name"), "{name}");
    assert.equal(text.value(textInputs[0], "value"), "{text === initialText ? defaultValue : text}");
    assert.equal(text.value(textInputs[1], "name"), "{preserveRichText ? `${name}_editor` : name}");
    assert.equal(text.value(textInputs[1], "aria-label"), "{label}");
    assert.equal(text.value(textInputs[1], "onChange"), "{(event) => setText(event.target.value)}");
    const cta = inspect(heroCtaEditor);
    const domainBranch = cta.nodes.find((node): node is ts.IfStatement => ts.isIfStatement(node) && node.expression.getText(cta.tree) === 'linkSource === "project-domain"');
    assert.ok(domainBranch);
    const domain = inspect(domainBranch.thenStatement.getText(cta.tree));
    assert.equal(domain.tagged("AdminLinkField").length, 0);
    assert.equal(domain.tagged("AdminCard").length, 0);
    assert.ok(domainBranch.thenStatement.getText(cta.tree).includes("{projectActionLabelField}"));
    const domainLabel = cta.tagged("input").find(node => node.pos < domainBranch.pos && cta.value(node, "name") === '"primary_cta_label"');
    assert.ok(domainLabel);
    assert.equal(cta.value(domainLabel, "defaultValue"), "{primaryLabel}");
    assert.equal(domain.attr(domain.tagged("HeroVisibilityAlignRow")[0], "presentation"), undefined);
    assert.ok(domain.tagged("AdminFormField").some(node => domain.value(node, "presentation") === '"panel"'));
    const adminRows = cta.tagged("HeroVisibilityAlignRow").filter(node => node.pos > domainBranch.end);
    assert.equal(adminRows.length, 1);
    assert.equal(cta.attr(adminRows[0], "presentation"), undefined);
    for (const [name, expected] of [["alignmentName", '"cta_alignment"'], ["showName", '"show_cta"'], ["boldName", '"cta_bold"'], ["alignmentDefault", "{alignmentDefault}"], ["boldDefault", "{boldDefault}"], ["enableAlignment", "{enableAlignment}"], ["showDefault", "{showDefault}"]]) assert.equal(cta.value(adminRows[0], name), expected);
    assert.equal(cta.tagged("AdminCard").length, 0);
    assert.equal(cta.tagged("AdminFormControlHeader").length, 0);
    assertHeroCtaSectionComposition(heroCtaEditor);
    for (const [original, replacement] of [
      ["ModuleEditorSection", "UnadoptedSection"], ["AdminFormField", "UnadoptedField"],
      ['title="الزر الأساسي"', 'title="الزر الثانوي"'], ['aria-label={MODULE_EDITOR_TERMINOLOGY.primaryButtonText.labelAr}', 'aria-label="Hidden name"'],
      ['data-hero-cta-row="primary"', 'data-hero-cta-row="secondary"'], ['name="secondary_cta_label"', 'name="foreign_cta_label"'],
      ['className="h-full"', 'className="detached-height"'], ['prefix="primary_cta"', 'prefix="secondary_cta"'],
    ]) {
      const mutant = heroCtaEditor.replaceAll(original, replacement);
      assert.notEqual(mutant, heroCtaEditor);
      assert.equal(ts.transpileModule(mutant, { reportDiagnostics: true, compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).diagnostics?.length ?? 0, 0, "Hero CTA mutations are syntax-valid");
      assert.throws(() => assertHeroCtaSectionComposition(mutant), "Canonical Sections, visible native Fields, group order/context and payloads cannot be lost");
    }
    assert.deepEqual(cta.tagged("AdminFormGrid").map(node => cta.value(node, "columns")), ["{2}", "{1}", "{1}"]);
    assert.equal(cta.tagged("AdminLinkField").length, 2);
    for (const prefix of ["primary", "secondary"]) {
      const link = cta.tagged("AdminLinkField").find(node => cta.value(node, "prefix") === `"${prefix}_cta"`);
      assert.ok(link && cta.attr(link, "showAnchor"));
      assert.equal(cta.value(link, "defaultValue"), `{${prefix}Link}`);
      assert.equal(cta.value(link, "presentation"), '"inline"');
      assert.equal(cta.value(link, "actionPresentation"), '"bare"');
      const input: ts.JsxOpeningLikeElement[] = cta.tagged("input").filter(node => node.pos > domainBranch.end && cta.value(node, "name") === `"${prefix}_cta_label"`);
      assert.equal(input.length, 1);
      assert.equal(cta.value(input[0], "defaultValue"), `{${prefix}Label}`);
      assert.equal(cta.value(input[0], "maxLength"), "{100}");
      assert.ok(cta.attr(input[0], "aria-label"));
    }
    const assertProjectActionOrder = (source: string) => {
      const ast = pageCompositionAst(source);
      for (const name of ["AdminCard", "AdminFormControlHeader", "AdminFormSwitch", "AdminActionButton"]) assert.ok(ast.canonical(name, "/ui"));
      assert.ok(ast.canonical("ModuleEditorRepeaterGrid", "/ModuleEditorPresentation"));
      const owner = ast.tree.statements.find((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === "ProjectHeroActionOrderEditor");
      assert.ok(owner?.body && owner.getText(ast.tree).includes("normalizeProjectHeroActionOrder"));
      const within = (name: string) => ast.owned(name).filter(node => ast.inside(node, owner));
      const grids = within("ModuleEditorRepeaterGrid");
      assert.equal(grids.length, 1);
      assert.equal(ast.attr(grids[0]!, "columns"), undefined);
      assert.equal(ast.attr(grids[0]!, "presentation"), undefined);
      assert.equal(within("ModuleEditorRepeaterCard").length, 0);
      const cards = within("AdminCard");
      assert.equal(cards.length, 1);
      const card = cards[0]!;
      assert.ok(ast.inside(card, grids[0]!.parent));
      assert.equal(ast.attr(card, "presentation"), '"field"');
      assert.equal(ast.attr(card, "className"), '"self-start"');
      const articles = within("article");
      assert.equal(articles.length, 1);
      assert.equal(ast.attr(articles[0]!, "id"), "{`project-hero-action-${key}`}" );
      assert.equal(ast.attr(articles[0]!, "data-project-hero-action-card"), "{key}");
      assert.ok(ast.inside(card, articles[0]!.parent));
      const headers = within("header").filter(node => ast.inside(node, card.parent));
      assert.equal(headers.length, 1);
      const header = headers[0]!;
      assert.equal(ast.attr(header, "className"), '"flex min-w-0 items-center justify-between gap-2"');
      const captions = within("AdminFormControlHeader").filter(node => ast.inside(node, header.parent));
      assert.equal(captions.length, 1);
      assert.equal(ast.attr(captions[0]!, "presentation"), '"compact-inline"');
      assert.equal(ast.attr(captions[0]!, "title"), '{<span role="heading" aria-level={3}>{label}</span>}');
      const inputs = within("input");
      assert.equal(inputs.length, 1);
      for (const [name, expected] of [["type", '"hidden"'], ["name", '"project_action_order"'], ["value", "{JSON.stringify(order)}"]]) assert.equal(ast.attr(inputs[0]!, name), expected);
      const switches = within("AdminFormSwitch");
      assert.equal(switches.length, 1);
      const visibility = switches[0]!;
      for (const [name, expected] of [["name", "{PROJECT_HERO_ACTION_VISIBILITY_FIELDS[key]}"], ["value", '"true"'], ["uncheckedValue", '"false"'], ["defaultChecked", "{visibility[key]}"], ["label", "{`إظهار ${label}`}"], ["showLabel", "{false}"], ["embeddedLayout", '"inline"']]) assert.equal(ast.attr(visibility, name), expected);
      assert.ok(visibility.attributes.properties.some(property => ts.isJsxAttribute(property) && property.name.getText(ast.tree) === "embedded"));
      assert.equal(ast.attr(visibility, "surface"), undefined);
      assert.ok(ast.inside(visibility, header.parent));
      assert.ok(within("div").some(node => ast.inside(node, header.parent) && ast.attr(node, "className") === '"flex min-w-0 flex-1 items-center gap-2"' && ast.inside(captions[0]!, node.parent) && ast.inside(visibility, node.parent)), "The accessible visibility switch remains beside its actual title");
      const buttons = within("AdminActionButton");
      assert.equal(buttons.length, 2);
      assert.ok(within("div").some(node => ast.inside(node, header.parent) && ast.attr(node, "role") === '"group"' && ast.attr(node, "aria-label") === "{`ترتيب ${label}`}" && buttons.every(button => ast.inside(button, node.parent))));
      for (const [index, button] of buttons.entries()) {
        assert.ok(ast.inside(button, header.parent));
        assert.equal(ast.attr(button, "size"), '"icon"');
        assert.equal(ast.attr(button, "type"), undefined);
        assert.equal(ast.attr(button, "href"), undefined);
        assert.equal(ast.attr(button, "disabled"), index === 0 ? "{index === 0}" : "{index === order.length - 1}");
        assert.equal(ast.attr(button, "onClick"), index === 0 ? "{() => move(index, -1)}" : "{() => move(index, 1)}");
        assert.equal(ast.attr(button, "aria-label"), index === 0 ? "{`تحريك ${label} لأعلى`}" : "{`تحريك ${label} لأسفل`}");
      }
    };
    assertProjectActionOrder(heroOrderEditor);
    assert.ok(/export function ModuleEditorRepeaterGrid\(\{\s*children,\s*columns = 3,/u.test(presentation), "The adopted repeater retains its canonical three-column default");
    assert.ok(read("src/components/admin/ui/AdminActionButton.tsx").includes('type = "button"'), "Shared move actions remain native non-submit buttons");
    for (const [original, replacement] of [
      ['presentation="field"', 'presentation="premium"'], ['className="self-start"', 'className="h-32"'],
      ['name="project_action_order"', 'name="foreign_project_order"'], ['value={JSON.stringify(order)}', 'value="[]"'],
      ['name={PROJECT_HERO_ACTION_VISIBILITY_FIELDS[key]}', 'name="foreign_visibility"'],
      ['uncheckedValue="false"', 'uncheckedValue="true"'], ['showLabel={false}', 'showLabel={true}'],
      ['label={`إظهار ${label}`}', 'label=""'], ['embeddedLayout="inline"', 'embeddedLayout="stacked"'],
      ['disabled={index === 0}', 'disabled={false}'], ['disabled={index === order.length - 1}', 'disabled={false}'],
      ['onClick={() => move(index, -1)}', 'onClick={() => move(index, 1)}'],
    ]) {
      const mutant = heroOrderEditor.replace(original, replacement);
      assert.notEqual(mutant, heroOrderEditor);
      assert.equal(ts.transpileModule(mutant, { reportDiagnostics: true, compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).diagnostics?.length ?? 0, 0);
      assert.throws(() => assertProjectActionOrder(mutant), "Project action field surfaces, native order/visibility, accessible switch composition and first/last arrow boundaries cannot regress");
    }
    const defaultOrder = heroOrderEditor.slice(heroOrderEditor.indexOf("export default function HeroElementOrderEditor"));
    assert.ok(defaultOrder.includes('name="hero_element_order"') && defaultOrder.includes("normalizeHeroElementOrder"));
    const defaultOrderBranch = defaultOrder.slice(defaultOrder.lastIndexOf("\n  return ("));
    assert.ok(!defaultOrder.includes('presentation =') && !defaultOrder.includes('if (presentation ==='));
    assert.ok(defaultOrderBranch.includes("AdminCard") && assertDefaultHeroElementOrder(heroOrderEditor));
    for (const [original, replacement] of [
      ['<ul className="space-y-3">', '<ul className="grid grid-cols-3">'],
      ['{HERO_ELEMENT_LABELS_AR[key]}</span>', '{"Detached title"}</span>'],
      ['name="hero_element_order"', 'name="foreign_element_order"'],
      ['onClick={() => move(index, -1)}', 'onClick={() => move(index, 1)}'],
      ['presentation="field"', 'presentation="premium"'], ['className="self-start"', 'className="h-32"'],
    ]) {
      const mutant = heroOrderEditor.replaceAll(original, replacement);
      assert.notEqual(mutant, heroOrderEditor);
      assert.equal(ts.transpileModule(mutant, { reportDiagnostics: true, compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).diagnostics?.length ?? 0, 0);
      assert.throws(() => assertDefaultHeroElementOrder(mutant), "Current ordinary Hero list, canonical item identity and native reorder payload/callbacks remain required");
    }
    assert.ok(!heroText.includes("<textarea") && !heroCtaEditor.includes("useState"));
    return true;
  })(),
);

check(
  "Projects Hub and Project Detail Hero remain distinct editors with shared navigation between their owners",
  contentEditRoute.includes('.from("hero_templates")') &&
    contentEditRoute.includes('.eq("variant", "project-detail")') &&
    contentEditRoute.includes("withModuleEditorReturnPageId(") &&
    contentEditRoute.includes("?tab=buttons") &&
    contentEditClient.includes('id: "details"') &&
    contentEditClient.includes("moduleSlug={presentationSlug}") &&
    contentEditClient.includes("PROJECT_HERO_ACTION_KEYS.map") &&
    contentEditClient.includes("data-related-project-hero-action-card") &&
    contentEditClient.includes(
      "href={`${links.buttons}#project-hero-action-${key}`}",
    ) &&
    contentEditClient.indexOf("<ProjectDetailHeroEditorLinks") >
      contentEditClient.indexOf('id: "details"') &&
    compatibilityPresentation.includes('navigationLabelAr: "شرائح الهيرو"') &&
    compatibilityPresentation.includes('navigationLabelAr: "زر التفاصيل"') &&
    compatibilityPresentation.includes('navigationLabelAr: "Hero التفاصيل"') &&
    !contentEditClient.includes("show_project_download_action") &&
    heroDetailRoute.includes('resolvedSearch.tab === "buttons"') &&
    heroEditor.includes("initialTabId={initialTabId}"),
);

check(
  "module editors adopt the shared identity strip before tabs and preserve internal metadata without an empty Settings tab",
  presentation.includes("export function ModuleEditorIdentitySection") &&
    presentation.includes("data-module-editor-identity") &&
    moduleEditorRootSources.length === PAGE_MODULE_KINDS.length &&
    moduleEditorRootSources.every(({ source }) => {
      return (
        source.indexOf("<ModuleEditorIdentitySection") <
          source.indexOf("<ModuleEditorTabs") &&
        !source.includes("<ModuleEditorSettingsComposition") &&
        !source.includes('id: "settings"') &&
        !source.includes('id: "meta"')
      );
    }),
);

check(
  "Hero measurement control retains canonical geometry without verbose source/crop diagnostics",
  heroEditor.includes('querySelector<HTMLElement>("[data-hero-family]")') &&
    heroEditor.includes("Rendered Hero Area:") &&
    !heroEditor.includes("Visible Source Area (current viewport):") &&
    heroEditor.includes("visibleSourceWidth") &&
    !heroEditor.includes("commitMetrics(image.naturalWidth, image.naturalHeight)") &&
    heroEditor.includes("commitMetrics(sourceProbe.naturalWidth, sourceProbe.naturalHeight)") &&
    heroEditor.includes("frameWindow.getComputedStyle(image)") &&
    heroEditor.includes("hero.getBoundingClientRect()") &&
    heroEditor.includes("data-hero-rendered-area-state={state.status}") &&
    !heroEditor.includes('loading="lazy"') &&
    !heroEditor.includes("h-[min(62vh,580px)]"),
);

const fieldLayoutSources = fieldLayoutAdopters
  .map(({ source }) => source)
  .join("\n");
check(
  "Page Block editor sections use their full content width",
  !fieldLayoutSources.includes("max-w-") &&
    !presentation.replaceAll("max-w-full", "").includes("max-w-") &&
    presentationContract.includes('"long-content": { defaultSpan: 12'),
);

check(
  "semantic section headings are shared and generic editor headings stay suppressed",
  compatibilityPresentation.includes("eyebrowAr: null") &&
    compatibilityPresentation.includes("sectionHeadingAr: null") &&
    compatibilityPresentation.includes('sectionChrome: "implicit"') &&
    presentation.includes("ModuleEditorSectionHeading") &&
    presentation.includes("data-module-editor-section-heading") &&
    !fieldLayoutSources.includes("<h2") &&
    !compatibilityPresentation.includes('sectionHeadingAr: "محتوى الموديول"') &&
    blockEditorHeader.includes("eyebrow?: ReactNode"),
);

check(
  "assignment UI groups standalone and family pages in two shared cards with premium shared selection",
  !assignmentField.includes("helperText") &&
    !assignmentField.includes("اختر الصفحات التي تستخدم هذا الموديول") &&
    !assignmentField.includes("يظهر في الصفحات") &&
    assignmentField.includes('data-module-page-groups=""') &&
    assignmentField.includes('title: "الصفحات الرئيسية"') &&
    assignmentField.includes('title: "مجموعات الصفحات"') &&
    assignmentField.includes("familyRootSegments") &&
    assignmentField.includes('presentation="premium"') &&
    /sectionHeadingAr:\s*"الظهور في الصفحات",\s*sectionDescriptionAr:\s*null/.test(
      compatibilityPresentation,
    ) &&
    crossPageUsageBanner.includes("if (assignments.length <= 1) return null"),
);

const repeaterAdopters = executableModuleEditorSources.filter(
  ({ path, source }) =>
    path !== "src/components/admin/page-blocks/ModuleEditorPresentation.tsx" &&
    source.includes("<ModuleEditorRepeaterGrid"),
);
const heroOrderStatements = pageCompositionAst(heroOrderEditor).tree.statements.map(node => normalizeVerificationText(node.getText()));

check(
  "eligible repeaters use the shared responsive card presentation",
  presentation.includes("columns?: 2 | 3") &&
    presentation.includes('<AdminFormGrid columns={columns} className={className}>{children}</AdminFormGrid>') &&
    repeaterAdopters.length > 0 &&
    repeaterAdopters.every(({ source }) => {
      // The exact Hero source above has already passed the strict project-action
      // header/switch/order contract. Its ordinary order list must independently
      // retain the canonical Field Card contract, rather than restoring a
      // RepeaterCard around the approved combined title/action header.
      const heroFieldCards = JSON.stringify(pageCompositionAst(source).tree.statements.map(node => normalizeVerificationText(node.getText()))) === JSON.stringify(heroOrderStatements) &&
        pageCompositionAst(source).canonical("AdminCard", "/ui") &&
        assertDefaultHeroElementOrder(source);
      return (
        source.includes("ModuleEditorRepeaterGrid") &&
        (source.includes("ModuleEditorRepeaterCard") || heroFieldCards)
      );
    }),
);

check(
  "dynamic Card and Breadcrumb repeaters preserve add, remove, reorder, and structured save wiring",
  [cardsRepeater, breadcrumbRepeater].every(
    (source) => source.includes("moveItem") || source.includes("moveRow"),
  ) &&
    cardsRepeater.includes("addItem") &&
    cardsRepeater.includes("removeItem") &&
    cardsRepeater.includes("renderHref(item, index)") &&
    cardsEditor.includes("renderHref={renderCardHref}") &&
    cardsEditor.includes("prefix={`item_${index}`}") &&
    cardsActions.includes("index < 12") &&
    breadcrumbRepeater.includes("addItem") &&
    breadcrumbRepeater.includes("removeItem") &&
    breadcrumbRepeater.includes("prefix={`manual_item_${index}`}") &&
    breadcrumbActions.includes("index < 8"),
);

const resolvedAboutIntro = resolveContentModuleEditorConfig({
  slug: "about-intro",
  variant: "about-intro",
  config: {
    title: "من نحن",
    beats: [{ num: "01", title: "البداية من الأرض", text: "محتوى فعلي" }],
  },
});
const resolvedAboutIntroBeats = (
  resolvedAboutIntro as { beats?: Array<{ title?: string }> }
).beats;
check(
  "Content editors receive one canonical server read model and delegate revision acceptance to the shared form guard",
  moduleEditRegistry.includes(
    "export function resolveContentModuleEditorConfig",
  ) &&
    contentEditRoute.includes("resolveContentModuleEditorConfig({") &&
    contentEditRoute.includes("config={config}") &&
    !contentEditRoute.includes("block={block}") &&
    !contentEditClient.includes("block.config") &&
    contentEditClient.includes("config: unknown") &&
    contentEditClient.includes("key={block.id} savedRevision={block.updated_at}") &&
    resolvedAboutIntroBeats?.[0]?.title === "البداية من الأرض",
);

check(
  "Content composition cannot source editor-owned data from a Cards template",
  !slotRenderPlan.includes("about-intro-beats") &&
    !slotRenderPlan.includes("about-documentary-beats") &&
    !slotModuleNodes.includes('bySlug.get("about-documentary-beats")') &&
    !slotModuleNodes.includes("mapAboutDocumentaryBeatsBlock") &&
    slotModuleNodes.includes("mapAboutIntroBeatsFromBlock(block)"),
);

// Reuse the existing executable Identity owner contract rather than matching an
// obsolete JSX spelling of its optional fieldRows/default width expression.
await verifyBlockFamilyPresentation();
check(
  "shared identity composition selects the approved shared A/B widths through the canonical Field Grid while preserving native field spans",
  presentation.includes("data-module-editor-identity") &&
    presentation.includes('data-module-editor-name-field=""') &&
    presentation.includes('data-module-editor-identity-control=""') &&
    presentation.includes('presentation = "aligned-fields"') &&
    presentation.includes('<AdminFormGrid columns={12} presentation={presentation}') &&
    presentation.includes('columnWidths={columnWidths}') &&
    presentation.includes('span={children ? 4 : 6}') &&
    !presentation.includes('grid-cols-[max-content_minmax(0,1fr)]') &&
    !presentation.includes('minmax(20rem,26rem)') &&
    presentation.includes("<ModuleEditorStatusSwitch") && presentation.includes('className="contents"'),
);

check(
  "Breadcrumb editor keeps empty manual state, internal identity, and assignment-owned placement",
  breadcrumbRepeater.includes("return initial;") &&
    !breadcrumbRepeater.includes("empty-breadcrumb-0") &&
    breadcrumbRepeater.includes("{rows.length ? (") &&
    breadcrumbRepeater.includes("current.filter") &&
    breadcrumbEditor.includes('sizing="content"') && breadcrumbEditor.includes('inlineControlWidth="intrinsic"') &&
    breadcrumbEditor.includes('embedded') &&
    !breadcrumbEditor.includes('surface className="h-full"') &&
    alignedBreadcrumb(breadcrumbEditor) &&
    !alignedBreadcrumb(breadcrumbEditor.replace('presentation="aligned-fields"', 'presentation="plain"')) &&
    !alignedBreadcrumb(breadcrumbEditor.replace('name="show_home"', 'name="foreign_home"')) &&
    presentation.includes('data-module-editor-field-span={resolvedSpan}') && presentation.includes('className="contents"') &&
    !breadcrumbEditor.includes("ModuleEditorTechnicalIdentity") &&
    !breadcrumbEditor.includes(
      'name="variant"\n                      label="نمط العرض"',
    ) &&
    blockManager.includes('technicalIdentityMode?: "editable" | "internal"') &&
    blockManager.includes('variantFieldMode?: "editable" | "internal"') &&
    blockManager.includes("blockSearchPlaceholder(") &&
    blockManager.includes('technicalIdentityMode === "editable"') &&
    blockManager.includes('variantFieldMode === "editable"') &&
    !blockManager.includes(
      'placeholder: "ابحث باسم البلوك أو المعرّف أو النمط…"',
    ) &&
    blockManager.includes("slug?: string") &&
    blockManager.includes("variant?: string") &&
    breadcrumbListRoute.includes(
      '.select("id,name,description,status,updated_at,page_breadcrumb_block_assignments(is_visible,pages(id,path,status))")',
    ) &&
    !breadcrumbListRoute.includes('select("id,name,slug') &&
    breadcrumbEditRoute.includes(
      '.select("id,name,description,style_preset,status,config,updated_at")',
    ) &&
    !breadcrumbEditRoute.includes('.select("*")') &&
    pagesClient.includes(
      'placeholder: "ابحث باسم الموديول أو نوعه أو موضع العرض…"',
    ) &&
    !pagesClient.includes(
      "${LAYOUT_SLOT_LABELS_AR[normalizeLayoutSlot(row.slot)]} ${row.template_id}",
    ) &&
    getModuleEditorSectionMetadata("breadcrumb", "settings")
      ?.sectionDescriptionAr ===
      "أدر اسم الموديول ووصفه الداخلي وحالة النشر." &&
    breadcrumbActions.includes("resolveUniqueSlug") &&
    breadcrumbActions.includes('.select("slug,variant")') &&
    breadcrumbConfig.includes("deserializeAdminLink(row.link)"),
);

check(
  "Page Composition free ordering uses the shared grip with keyboard parity and atomic persistence",
  sharedDataGrid.includes("export function AdminDataGridReorderHandle") &&
    sharedDataGrid.includes('aria-keyshortcuts="ArrowUp ArrowDown Home End"') &&
    assignmentRow.includes("AdminDataGridReorderHandle") &&
    assignmentGrid.includes("onDragStart") &&
    assignmentGrid.includes("onDrop") &&
    pagesClient.includes("handleReorderAssignment") &&
    pagesClient.includes("reorderPageComposition("),
);

check(
  "Page Composition presents the page structure top-to-bottom without reversing persisted row order",
  orderPageCompositionRowsForDisplay([
    { module_kind: "content" },
    { module_kind: "feed" },
    { module_kind: "hero" },
    { module_kind: "breadcrumb" },
    { module_kind: "cards" },
  ])
    .map((row) => row.module_kind)
    .join(",") === "hero,breadcrumb,content,feed,cards" &&
    pagesClient.includes(
      "orderPageCompositionRowsForDisplay(instant.rows)",
    ) &&
    pagesClient.includes("initialRows: pageDisplayRows") &&
    pagesClient.includes("setRows(pageDisplayRows)"),
);

check(
  "Page Composition visual map keeps the fixed Hero above composable peers in the Hero region",
  slotMap.includes("function compareRowsInSlot(") &&
    slotMap.includes('if (slot === "hero")') &&
    slotMap.includes('first.module_kind === "hero"') &&
    slotMap.includes('second.module_kind === "hero"') &&
    slotMap.includes("return firstIsHero ? -1 : 1") &&
    slotMap.includes("comparePageAssignmentOrder(") &&
    slotMap.includes("compareRowsInSlot(slot, first, second)"),
);

const heroVisibility = read(
  "src/app/admin/pages-blocks/blocks/hero/[id]/HeroVisibilityAlignRow.tsx",
);
check(
  "binary Page Block state delegates to the shared switch",
  presentation.includes("AdminFormSwitch") &&
    Boolean(canonicalHeroVisibilityAdapter(heroVisibility)) &&
    heroText.includes("HeroVisibilityAlignRow") &&
    !heroText.includes("AdminFormSwitch") &&
    !heroVisibility.includes("aria-pressed={show}") &&
    !heroText.includes("aria-pressed={show}") &&
    presentation.includes("AdminTextFormatControls") &&
    !heroVisibility.includes("ALIGN_OPTIONS") &&
    !heroVisibility.includes("function toolClass") &&
    presentation.includes("name={boldName}") &&
    presentation.includes("value={String(submittedBold)}") &&
    presentation.includes("preserveUnsetBold = false") &&
    presentation.includes("preserveUnsetBold ? boldDefault : (boldDefault ?? false)") &&
    presentation.includes("const submittedBold = hasBoldControl") &&
    presentation.includes("boldName && submittedBold !== undefined"),
);

check(
  "CTA alone opts into absent Bold preservation while the shared formatter keeps existing boolean defaults",
  (() => {
    assert.ok(ctaEditor.includes("preserveUnsetBold") && ctaEditor.includes("boldDefault={config.ctaBold}"));
    assert.ok(presentation.includes("preserveUnsetBold?: boolean") && presentation.includes("preserveUnsetBold = false"));
    assert.ok(presentation.includes("useState<boolean | undefined>") && presentation.includes("boldName && submittedBold !== undefined"));
    assert.ok(presentation.includes("bold={hasBoldControl ? (bold ?? false) : undefined}"));
    assert.match(presentation, /onBoldChange=\{hasBoldControl \? \(value\) => \{\s*setBold\(value\);\s*runtime\?\.notifyProjectionChange\(\);\s*\} : undefined\}/u);
    const action = read("src/app/admin/pages-blocks/blocks/cta/actions.ts");
    assertCtaBoldSaveContract(action);
    for (const value of ["true", "false"]) {
      const mutant = action.replace('bold: formData.has("cta_bold")', `bold: ${value}`);
      assert.notEqual(mutant, action); assert.throws(() => assertCtaBoldSaveContract(mutant));
    }
    for (const { path, source } of moduleEditorRootSources) {
      if (path !== "src/components/admin/page-blocks/CtaModuleEditClient.tsx") assert.ok(!source.includes("preserveUnsetBold"));
    }
    return true;
  })(),
);

check(
  "shared formatting row owns a payload-clean visibility-only mode",
  presentation.includes('controlMode?: "text"') &&
    presentation.includes('controlMode: "visibility-only"') &&
    presentation.includes("alignmentName?: never") &&
    presentation.includes("data-module-editor-control-mode={controlMode}") &&
    presentation.includes("{alignmentName ? (") &&
    presentation.includes("hasAlignmentControl || hasBoldControl"),
);

const statusEditorSources = moduleEditorRootSources.map(({ source }) => source);
const statusActionAdopters = PAGE_MODULE_KINDS.map(
  (moduleKind) =>
    `src/app/admin/pages-blocks/blocks/${moduleKind}/actions.ts`,
);
const statusActionSources = statusActionAdopters.map(read);

function discoverBulkActionFunctions(sourceFile: string) {
  const source = read(sourceFile);
  return [...source.matchAll(/export async function ([A-Za-z0-9_]+)/gu)]
    .flatMap((match) => {
      const start = match.index;
      const nextExport = source.indexOf("\nexport ", start + 1);
      const body = source.slice(
        start,
        nextExport === -1 ? undefined : nextExport,
      );
      return body.includes("parsePageBlockBulkAction(")
        ? [{ sourceFile, functionName: match[1]!, body }]
        : [];
    });
}

const bulkActionAdopters = statusActionAdopters.flatMap(
  discoverBulkActionFunctions,
);
const heroManager = read(
  "src/app/admin/pages-blocks/blocks/hero/HeroManagerClient.tsx",
);
const lifecycleTables = [
  "content_block_templates",
  "cta_block_templates",
  "cards_block_templates",
  "breadcrumb_block_templates",
  "feed_module_templates",
  "media_sidebar_module_templates",
  "media_hub_module_templates",
] as const;
const allowedStatusConstraint =
  "check (status in ('published', 'unpublished'))";

check(
  "Page Block bulk input owner accepts only supported actions and positive safe-integer ids",
  parsePageBlockBulkAction("publish", PAGE_BLOCK_BULK_ACTIONS) === "publish" &&
    parsePageBlockBulkAction("show", HERO_BULK_ACTIONS) === "show" &&
    JSON.stringify(parsePageBlockBulkIds(["1", "2,3", "1"])) === "[1,2,3]" &&
    [null, "", "archive"].every((action) =>
      rejects(() => parsePageBlockBulkAction(action, PAGE_BLOCK_BULK_ACTIONS)),
    ) &&
    [
      [],
      [""],
      ["0"],
      ["-1"],
      ["1.5"],
      ["NaN"],
      ["1,,2"],
      ["1e2"],
      ["0x10"],
      ["+1"],
      ["9007199254740992"],
    ].every((ids) => rejects(() => parsePageBlockBulkIds(ids))),
);

check(
  "all Page Block bulk actions validate the shared strict contract before database or revalidation work",
  bulkActionAdopters.length === PAGE_MODULE_KINDS.length &&
    bulkActionAdopters.every(({ functionName, body }) => {
      const start = body.indexOf(`export async function ${functionName}`);
      const actionValidation = body.indexOf("parsePageBlockBulkAction(");
      const idValidation = body.indexOf("parsePageBlockBulkIds(");
      const databaseWork = body.indexOf("getSupabaseAdmin()");
      const revalidation = body.search(
        /revalidate(?:BlockModulePaths|HeroAdmin)\(/u,
      );
      return (
        start >= 0 &&
        actionValidation >= 0 &&
        idValidation >= 0 &&
        databaseWork > actionValidation &&
        databaseWork > idValidation &&
        revalidation > actionValidation &&
        revalidation > idValidation
      );
    }),
);

check(
  "persisted module lifecycle is binary across database and editor contracts",
  blockStatusOwner.includes(
    'BLOCK_STATUSES: PageBlockStatus[] = ["published", "unpublished"]',
  ) &&
    blockTypes.includes('PageBlockStatus = "published" | "unpublished"') &&
    lifecycleTables.every(
      (table) =>
        publicationClosureMigration.includes(
          `update public.${table} set status = 'unpublished' where status is distinct from 'published'`,
        ) &&
        publicationClosureMigration.includes(
          `constraint ${table}_status_check`,
        ) &&
        publicationClosureMigration.includes(allowedStatusConstraint),
    ) &&
    presentation.includes("export function ModuleEditorStatusSwitch") &&
    presentation.includes('name="status"') &&
    presentation.includes('value="published"') &&
    presentation.includes('uncheckedValue="unpublished"') &&
    formSwitchOwner.indexOf(
      '<input type="hidden" name={name} value={uncheckedValue}',
    ) < formSwitchOwner.indexOf('type="checkbox"') &&
    blockStatusOwner.includes("formData.getAll(key).at(-1)") &&
    statusEditorSources.length === PAGE_MODULE_KINDS.length &&
    statusEditorSources.every(
      (source) =>
        source.includes("ModuleEditorStatusSwitch") ||
        source.includes("ModuleEditorIdentitySection"),
    ) &&
    statusEditorSources.every(
      (source) =>
        !source.includes("MODULE_EDITOR_STATUS_OPTIONS") &&
        !/<AdminFormListboxSelect\b[^>]*\bname="status"/.test(source),
    ) &&
    statusActionSources.every((source) =>
      source.includes("parseFormStatus(formData)"),
    ) &&
    heroManager.includes("ModuleEditorStatusSwitch") &&
    !heroManager.includes('name="is_published"'),
);

check(
  "compact Block Editor content tabs do not repeat their tab title in a second heading card",
  ["breadcrumb", "cards", "cta"].every((moduleKind) => {
    const metadata = getModuleEditorSectionMetadata(moduleKind, "content");
    if (moduleKind === "cards") return Boolean(metadata?.sectionHeadingAr && metadata.sectionHeadingAr !== metadata.navigationLabelAr && metadata.sectionDescriptionAr === null && metadata.sectionChrome !== "implicit");
    if (moduleKind === "cta") return metadata?.sectionHeadingAr === "نصوص الدعوة للإجراء" && metadata.icon === "content" && metadata.sectionDescriptionAr === null && metadata.sectionChrome !== "implicit";
    return (
      metadata?.sectionChrome === "implicit" &&
      metadata.sectionHeadingAr === null &&
      metadata.sectionDescriptionAr === null
    );
  }),
);

const groupedContentEditors = [
  "src/components/admin/page-blocks/editors/AboutIntroModuleEditor.tsx",
  "src/components/admin/page-blocks/editors/AboutIntroSingleImageModuleEditor.tsx",
];
check(
  "Content editors distinguish short and long content through the shared formatting-card owner",
  presentation.includes("export function ModuleEditorVisibilityAlignRow") &&
    presentation.includes("data-module-editor-control-row") &&
    groupedContentEditors.every((path) => {
      const source = read(path);
      return (
        source.includes("ModuleEditorVisibilityAlignRow") &&
        source.includes('showName="show_description"') &&
        (path.endsWith("/AboutIntroModuleEditor.tsx")
          ? source.includes('minHeight={fullDescriptionEditor ? undefined : 72}') &&
            source.includes('toolbarMode={fullDescriptionEditor ? "full" : "none"}') &&
            source.includes('? { controlMode: "visibility-only" as const }') &&
            source.includes(': { boldName: "description_bold", alignmentName: "description_alignment", boldDefault: descriptionFormat.bold, alignmentDefault: descriptionFormat.alignment }') &&
            source.includes('legacyHtmlFormatting={fullDescriptionEditor ?')
          : source.includes('controlMode="visibility-only"') &&
            source.includes('toolbarMode="full"') &&
            source.includes('legacyHtmlFormatting={{ boldName: "description_bold", bold: descriptionFormat.bold, alignmentName: "description_alignment", alignment: descriptionFormat.alignment }}') &&
            source.includes('altLabel="النص البديل للصورة (Alt Text)"') &&
            source.includes("enableArticleStructure") &&
            source.includes("enableTextAlign"))
      );
    }) &&
    read(
      "src/components/admin/page-blocks/editors/GenericContentModuleEditor.tsx",
    ).includes("ModuleEditorVisibilityAlignRow"),
);

const unifiedFormattingEditors = executableModuleEditorSources.filter(
  ({ path, source }) =>
    path.endsWith(".tsx") &&
    path !== "src/components/admin/page-blocks/ModuleEditorPresentation.tsx" &&
    /(?:boldName|alignmentName|name="[a-z0-9_]+_(?:bold|alignment)")/u.test(
      source,
    ),
);
const formattingContract = read("src/lib/page-blocks/configs.ts");
check(
  "one additive Formatting Contract owns visibility, Bold, and all physical alignments across text templates",
  formattingContract.includes(
    'PAGE_BLOCK_TEXT_ALIGNMENTS = ["right", "center", "left"]',
  ) &&
    formattingContract.includes("PageBlockTextFormattingConfig") &&
    formattingContract.includes("resolvePageBlockTextFormat") &&
    formattingContract.includes("buildPageBlockTextFormattingPatch") &&
    unifiedFormattingEditors.length > 0 &&
    unifiedFormattingEditors.every(({ path }) => {
      const graph = collectExecutableSourceGraph({
        root: ROOT,
        entrySourceFiles: [path],
        symbolAware: true,
      });
      if (path === "src/components/admin/AdminRichTextEditor.tsx") {
        const editor = read(path);
        return [...graph.values()].some((file) => file.getFullText().includes("export default function AdminTextFormatControls")) &&
          editor.includes('<AdminTextFormatControls') &&
          editor.includes('storageFormat === "html" ? legacyHtmlFormatting : undefined') &&
          editor.includes('name={legacyFormatting.boldName} value={legacyBold ? "true" : "false"}') &&
          editor.includes('name={legacyFormatting.alignmentName} value={legacyFormatting.alignment}');
      }
      return [...graph.values()].some((file) =>
        file.getFullText().includes("ModuleEditorVisibilityAlignRow"),
      );
    }) &&
    [
      "src/app/admin/pages-blocks/blocks/content/actions.ts",
      "src/app/admin/pages-blocks/blocks/cta/actions.ts",
      "src/app/admin/pages-blocks/blocks/cards/actions.ts",
      "src/lib/featured-modules/config.ts",
      "src/app/admin/pages-blocks/blocks/media-hub/actions.ts",
      "src/lib/feed-modules/parse-feed-config.ts",
    ].every((path) =>
      read(path).includes("buildPageBlockTextFormattingPatch"),
    ) &&
    [
      "src/components/sections/ContentSection.tsx",
      "src/components/sections/CtaSection.tsx",
      "src/components/sections/CardsSection.tsx",
      "src/components/collection-modules/CollectionSectionHeader.tsx",
      "src/components/sidebar-feeds/SidebarFeedPanel.tsx",
    ].every(
      (path) =>
        read(path).includes("Alignment") ||
        read(path).includes("pageBlockTextAlignClass"),
    ),
);

const adminFormGridOwner = read("src/components/admin/ui/AdminFormRuntime.tsx");
const projectsHubHeroEditor = read(
  "src/components/admin/page-blocks/editors/ProjectsHubHeroModuleEditor.tsx",
);
const projectsHubFeaturedEditor = read(
  "src/components/admin/page-blocks/editors/ProjectsHubFeaturedModuleEditor.tsx",
);
const projectsHubListingEditor = read(
  "src/components/admin/page-blocks/editors/ProjectsHubListingModuleEditor.tsx",
);
const homeProjectsEditor = read(
  "src/components/admin/page-blocks/editors/HomeProjectsPlacementEditor.tsx",
);
const homeProjectsMapper = read("src/components/home/home-projects-mappers.ts");
const homeProjectsRenderer = read(
  "src/components/home/HomeProjectsSection.tsx",
);
const contentActions = read(
  "src/app/admin/pages-blocks/blocks/content/actions.ts",
);

check(
  "Projects Featured text tab retains the canonical panel while independently titled settings retain neutral composition",
  (() => {
    const client = read("src/components/admin/page-blocks/ContentModuleEditClient.tsx");
    const featuredTabs = client.slice(client.indexOf("const projectsFeaturedTabs ="), client.indexOf("const homeStoryTabs ="));
    return featuredTabs.includes('contentSurface: section === "content" ? "panel" as const : "neutral" as const') &&
      SLOT_MODULE_SLUG_METADATA["projects-hub-featured"].editorSections?.content.sectionHeadingAr === MODULE_EDITOR_TAB_LABELS.text &&
      !projectsHubFeaturedEditor.includes("يتحكّم في عنوان القسم فقط، وليس في بيانات المشروعات.") &&
      !projectsHubFeaturedEditor.includes("إظهار أو إخفاء الحقول المعروضة حالياً داخل البطاقة الرئيسية والبطاقات") &&
      projectsHubFeaturedEditor.includes('title="البيانات الظاهرة داخل المشروع المميز"') &&
      projectsHubFeaturedEditor.includes('title="إعدادات عرض المشروعات المميزة"') &&
      hasProjectsFeaturedPresentation(projectsHubFeaturedEditor);
  })(),
);

check(
  "Projects editors adopt shared Header and Grid owners without retaining product-noise hints or fixed card CTA copy",
  adminFormGridOwner.includes("columns?: 1 | 2 | 3 | 4 | 5 | 6 | 12") &&
    adminFormGridOwner.includes("xl:grid-cols-4") &&
    adminFormGridOwner.includes("xl:grid-cols-5") &&
    presentation.includes("actions?: ReactNode") &&
    presentation.includes('<AdminFormSection {...props}') &&
    hasProjectHeroFields(projectsHubHeroEditor) &&
    !hasProjectHeroFields(projectsHubHeroEditor.replace('name="project_type"', 'name="detached_type"')) &&
    !hasProjectHeroFields(projectsHubHeroEditor.replace("span={4}", "span={8}")) &&
    projectsHubHeroEditor.includes("<AdminFormGrid columns={2}") &&
    !projectsHubHeroEditor.includes(
      "النصوص والصور والروابط وترتيب المشروعات تُقرأ من Projects Domain",
    ) &&
    /<AdminFormGrid\s+columns=\{[1-6]\}/u.test(projectsHubFeaturedEditor) &&
    hasProjectsFeaturedPresentation(projectsHubFeaturedEditor) &&
    /<AdminFormGrid\s+columns=\{[1-6]\}/u.test(projectsHubListingEditor) &&
    projectsHubListingEditor.includes('name="show_filter_bar"') &&
    hasProjectsListingAlignedPresentation(projectsHubListingEditor) &&
    !projectsHubListingEditor.includes(
      "لا تظهر شريحة لنوع لا توجد له مشروعات منشورة",
    ) &&
    homeProjectsEditor.includes('name="card_cta_label"') &&
    !homeProjectsEditor.includes(
      "يُطبَّق على المشاريع حسب ترتيب الصفحة الرئيسية",
    ) &&
    !homeProjectsEditor.includes("موضع زر «استكشف المشروع»") &&
    [
      formattingContract,
      homeProjectsActions,
      homeProjectsMapper,
      homeProjectsRenderer,
    ].every((source) => source.includes("cardCtaLabel")) &&
    formattingContract.includes("[&_*]:!text-center"),
);

const mediaHubEditor = read(
  "src/components/admin/page-blocks/MediaHubModuleEditClient.tsx",
);
const mediaSidebarEditor = read(
  "src/components/admin/page-blocks/MediaSidebarModuleEditClient.tsx",
);
const scopedModuleEditors = [...statusEditorSources, heroManager].join("\n");

check(
  "module editor labels are Arabic, fixed sources stay hidden, and configurable content sources use the shared listbox",
  [
    'label="Variant"',
    'label="Source"',
    'label="Background Style"',
    "Primary CTA Label",
    "Secondary CTA Label",
    ">Limit<",
    "Image Position Class",
  ].every((staleLabel) => !scopedModuleEditors.includes(staleLabel)) &&
    /<input\s+type="hidden"\s+name="data_source"\s+value="topics"/u.test(
      mediaHubEditor,
    ) &&
    !mediaSidebarEditor.includes('name="data_source"') &&
    mediaSidebarEditor.includes('name="source_kind"') &&
    mediaSidebarEditor.includes('label="مصدر المحتوى"') &&
    !/<AdminFormListboxSelect\b[^>]*\bname="data_source"/u.test(
      mediaHubEditor,
    ) &&
    !/<AdminFormListboxSelect\b[^>]*\bname="data_source"/u.test(
      mediaSidebarEditor,
    ),
);

check(
  "one shared contract resolves public visibility for every Page Module kind",
  PAGE_MODULE_KINDS.every(
    () =>
      isPageModulePubliclyVisible(true, "published") &&
      !isPageModulePubliclyVisible(false, "published") &&
      !isPageModulePubliclyVisible(true, "unpublished") &&
      !isPageModulePubliclyVisible(false, "unpublished"),
  ) &&
    resolvePageModuleVisibilityFields(true, "unpublished").is_visible ===
      true &&
    resolvePageModuleVisibilityFields(true, "unpublished")
      .is_publicly_visible === false &&
    blockStatusOwner.includes("export function isPageModulePubliclyVisible") &&
    blockStatusOwner.includes("isPublishedPageBlockStatus(templateStatus)") &&
    [
      heroPublicLoader,
      pageBlockPublicLoader,
      feedPublicLoader,
      featuredPublicLoader,
      mediaSidebarPublicLoader,
      mediaHubPublicLoader,
    ].every((source) => source.includes("isPageModulePubliclyVisible")) &&
    (adminQueries.match(/\.\.\.resolvePageModuleVisibilityFields\(/g)?.length ??
      0) === PAGE_MODULE_KINDS.length,
);

check(
  "Page Composition rows expose effective public truth without overwriting assignment truth",
  blockTypes.includes("is_publicly_visible: boolean") &&
    pagesClient.includes("isPageModulePubliclyVisible") &&
    pagesClient.includes("row.is_publicly_visible") &&
    assignmentGrid.includes("row.is_publicly_visible") &&
    slotMap.includes("row.is_publicly_visible") &&
    assignmentRow.includes(
      "const templatePublished = isPublishedPageBlockStatus",
    ) &&
    assignmentRow.includes('disabledReason: "انشر الموديول أولًا') &&
    !pagesClient.includes("router.refresh") &&
    !pagesClient.includes("forceRerender"),
);

check(
  "Page Composition status cells keep the compact shared state contract",
  assignmentGrid.includes("ADMIN_DATA_GRID_COLUMNS.statusCompact") &&
    assignmentRow.includes('display="visibility"') &&
    !assignmentRow.includes('{isVisible ? "ظاهر" : "مخفي"}') &&
    !assignmentRow.includes('{isVisible ? "ظاهر للعامة" : "غير ظاهر للعامة"}'),
);

check(
  "Page Module editors preserve one validated Page Composition return contract",
  MODULE_EDITOR_RETURN_PAGE_QUERY_PARAM === "returnPageId" &&
    MODULE_EDITOR_RETURN_PAGE_FORM_FIELD === "return_page_id" &&
    moduleEditHref("media-hub", 15, { returnPageId: 17 }) ===
      "/admin/pages-blocks/blocks/media-hub/15?returnPageId=17" &&
    moduleEditHref("media-hub", 15) ===
      "/admin/pages-blocks/blocks/media-hub/15" &&
    resolveModuleEditorReturnNavigation("17")?.backHref ===
      "/admin/pages-blocks/pages/17?tab=modules" &&
    resolveModuleEditorReturnNavigation("../17") === null &&
    assignmentRow.includes("returnPageId: row.page_id") &&
    presentation.includes("resolveModuleEditorReturnNavigation") &&
    presentation.includes("MODULE_EDITOR_RETURN_PAGE_FORM_FIELD") &&
    statusActionSources.every((source) =>
      source.includes("withModuleEditorReturnContextFromForm"),
    ) &&
    read(
      "src/app/admin/pages-blocks/pages/page-actions/assignment-duplicate.ts",
    ).includes("withModuleEditorReturnPageId"),
);

const pagesReturnPath = "/admin/pages-blocks/pages?q=QA+Page&page=2&page_size=20&sort=title&direction=desc";
for (const kind of PAGE_MODULE_KINDS) {
  const edit = new URL(moduleEditHref(kind, 15, { returnPageId: 17, returnTo: pagesReturnPath }), "http://internal.invalid");
  assert.equal(edit.pathname, `/admin/pages-blocks/blocks/${kind}/15`);
  assert.equal(edit.searchParams.get("returnPageId"), "17");
  assert.equal(edit.searchParams.get("return_to"), pagesReturnPath);
  const submitted = new FormData();
  submitted.set(MODULE_EDITOR_RETURN_PAGE_FORM_FIELD, "17");
  submitted.set("return_to", edit.searchParams.get("return_to")!);
  const saved = new URL(withModuleEditorReturnContextFromForm(`${edit.pathname}?saved=1&tab=buttons`, submitted), edit.origin);
  assert.equal(saved.searchParams.get("saved"), "1");
  assert.equal(saved.searchParams.get("tab"), "buttons");
  assert.equal(saved.searchParams.get("returnPageId"), "17");
  assert.equal(saved.searchParams.get("return_to"), pagesReturnPath);
  const back = new URL(resolveModuleEditorReturnNavigation(saved.searchParams.get("returnPageId"), saved.searchParams.get("return_to"))!.backHref, edit.origin);
  assert.equal(back.pathname, "/admin/pages-blocks/pages/17");
  assert.equal(back.searchParams.get("tab"), "modules");
  assert.equal(back.searchParams.get("return_to"), pagesReturnPath);
  const selectedTab = kind === "hero" ? "display" : "pages";
  submitted.set(MODULE_EDITOR_TAB_FORM_FIELD, selectedTab);
  const savedPanel = new URL(withModuleEditorReturnContextFromForm(`${edit.pathname}?saved=1&notice=saved_with_media_sync_warning#saved-panel`, submitted), edit.origin);
  assert.equal(savedPanel.searchParams.get("tab"), selectedTab);
  assert.equal(savedPanel.searchParams.get("saved"), "1");
  assert.equal(savedPanel.searchParams.get("notice"), "saved_with_media_sync_warning");
  assert.equal(savedPanel.searchParams.get("returnPageId"), "17");
  assert.equal(savedPanel.searchParams.get("return_to"), pagesReturnPath);
  assert.equal(savedPanel.hash, "#saved-panel");
  assert.equal(resolveModuleEditorTabId(savedPanel.searchParams.get("tab"), ["content", selectedTab]), selectedTab);
}
for (const rejectedTab of ["", "../content", "Content", "pages&saved=0", "pages#content", "display\n", "a".repeat(49), ["pages"], null]) {
  assert.equal(parseModuleEditorTabId(rejectedTab), null);
  assert.equal(resolveModuleEditorTabId(rejectedTab, ["content", "pages"]), "content");
  const submitted = new FormData();
  if (typeof rejectedTab === "string") submitted.set(MODULE_EDITOR_TAB_FORM_FIELD, rejectedTab);
  assert.equal(withModuleEditorReturnContextFromForm("/admin/pages-blocks/blocks/content/15?saved=1&notice=kept", submitted), "/admin/pages-blocks/blocks/content/15?saved=1&notice=kept");
}
assert.equal(resolveModuleEditorTabId("retired-panel", ["content", "pages"]), "content");
assert.equal(resolveModuleEditorTabId("retired-panel", ["content", "buttons"], "buttons"), "buttons");
assert.equal(resolveModuleEditorTabId("pages", []), "");
assert.equal(resolveModuleEditorTabId("pages", ["content", "pages"], "content"), "pages");
const noPageContext = new FormData();
noPageContext.set(MODULE_EDITOR_TAB_FORM_FIELD, "display");
assert.equal(withModuleEditorReturnContextFromForm("/admin/pages-blocks/blocks/hero/15?saved=1&tab=content", noPageContext), "/admin/pages-blocks/blocks/hero/15?saved=1&tab=display");
assert.equal(withModuleEditorReturnContextFromForm("/admin/pages-blocks/blocks/hero/15?saved=1&notice=kept&tab=content#saved-panel", noPageContext), "/admin/pages-blocks/blocks/hero/15?saved=1&notice=kept&tab=display#saved-panel");
check(
  "Module editor save preserves only an actual selected panel through the existing tabs and redirect owners",
  presentation.includes('resolveModuleEditorTabId(searchParams.get("tab"), tabIds, initialTabId)') &&
    presentation.includes("controlledActiveTabId === undefined ? selectedTabId : controlledActiveTabId") &&
    presentation.includes("if (controlledActiveTabId === undefined) setSelectedTabId(tabId)") &&
    presentation.includes("onActiveTabChange?.(tabId)") &&
    presentation.includes("name={MODULE_EDITOR_TAB_FORM_FIELD} value={activeTabId}") &&
    presentation.includes("onActiveTabChange={handleActiveTabChange}"),
);
for (const rejectedTarget of [
  "https://example.test/admin/pages-blocks/pages?q=QA", "//example.test/admin/pages-blocks/pages",
  "/\\example.test/admin/pages-blocks/pages", "/admin/content/topics?q=QA", "/admin/pages-blocks/pages/18?q=QA",
  "/admin/pages-blocks/pages-extra?q=QA", "/admin/pages-blocks/pages\n?q=QA",
]) {
  assert.equal(resolveModuleEditorReturnNavigation("17", rejectedTarget)?.backHref, "/admin/pages-blocks/pages/17?tab=modules");
  const submitted = new FormData();
  submitted.set(MODULE_EDITOR_RETURN_PAGE_FORM_FIELD, "17");
  submitted.set("return_to", rejectedTarget);
  assert.equal(withModuleEditorReturnContextFromForm("/admin/pages-blocks/blocks/content/15?saved=1", submitted), "/admin/pages-blocks/blocks/content/15?saved=1&returnPageId=17");
}
assert.equal(withModuleEditorReturnPageId("/admin/pages-blocks/blocks/hero/15?tab=buttons", "17", pagesReturnPath), `/admin/pages-blocks/blocks/hero/15?tab=buttons&returnPageId=17&return_to=${encodeURIComponent(pagesReturnPath)}`);
assert.equal(withModuleEditorReturnPageId("/admin/pages-blocks/blocks/hero/15", "../17", pagesReturnPath), "/admin/pages-blocks/blocks/hero/15");
check(
  "Pages list query survives title/action open, SEO save, assignment/map edit, module save and contextual return through shared owners",
  pagesListClient.includes("writeAdminEntityListQuery(pagesQueryContract, controller.query)") &&
    (pagesListClient.match(/adminFormEditHref\(`/gu)?.length ?? 0) === 2 &&
    pagesListClient.includes("[currentListPath, instant.getRowInteraction, supportedSortFields]") &&
    read("src/app/admin/pages-blocks/pages/[id]/page.tsx").includes("resolveAdminFormReturnPath(resolvedSearchParams?.return_to") &&
    read("src/app/admin/pages-blocks/pages/[id]/page-blocks/PageBlocksHeader.tsx").includes("resolveAdminFormReturnPath(returnTo") &&
    read("src/app/admin/pages-blocks/pages/[id]/PageSeoPanel.tsx").includes("adminFormEditHref(`/admin/pages-blocks/pages/${props.pageId}?tab=seo`, props.returnTo") &&
    pagesClient.includes("adminFormEditHref(redirectTo, returnTo") &&
    assignmentGrid.includes("returnTo={returnTo}") && assignmentRow.includes("returnTo,") &&
    slotMap.includes("returnPageId: row.page_id, returnTo") &&
    presentation.includes('name="return_to"') &&
    presentation.includes('resolveAdminFormReturnPath(searchParams.get("return_to")'),
);

check(
  "Page Module mutations invalidate literal public and Admin paths with the Next 16 contract",
  adminRevalidationOwner.includes("revalidatePath(normalizedPath);") &&
    adminRevalidationOwner.includes(
      "revalidatePath(`/admin/pages-blocks/pages/${pageId}`);",
    ) &&
    !adminRevalidationOwner.includes(
      'revalidatePath(normalizedPath, "page")',
    ) &&
    !adminRevalidationOwner.includes(
      'revalidatePath(`/admin/pages-blocks/pages/${pageId}`, "page")',
    ),
);

check(
  "public rendering still requires both published template state and visible assignment state",
  blockStatusOwner.includes("export function isPublishedPageBlockStatus") &&
    blockStatusOwner.includes('return value === "published"') &&
    pageBlockPublicLoader.includes(
      "isPageModulePubliclyVisible(row.is_visible, template.status)",
    ) &&
    feedPublicLoader.includes(
      "isPageModulePubliclyVisible(row.is_visible, template.status)",
    ) &&
    mediaSidebarPublicLoader.includes(
      "isPageModulePubliclyVisible(row.is_visible, template.status)",
    ) &&
    pageCompositionLoader.includes("if (!widget.isVisible) continue;") &&
    mediaHubPublicLoader.includes(
      "isPageModulePubliclyVisible(row.is_visible, template.status)",
    ) &&
    mediaHubRenderPlan.includes(".filter((module) => module.isVisible)"),
);

const mediaAdopters = executableModuleEditorSources.filter(({ source }) =>
  source.includes("<AdminMediaImageField"),
);
const mediaAltAdopters = mediaAdopters.filter(({ source }) =>
  source.includes("altName="),
);
check(
  "all executable Page Block image fields delegate preview, replace, remove, and clear behavior to the shared owner while alt-enabled consumers preserve alt persistence",
  mediaOwner.includes("altName") &&
    mediaOwner.includes("allowRemove") &&
    mediaOwner.includes('data-admin-media-image-card="selected"') &&
    mediaOwner.includes('data-admin-media-image-card="add"') &&
    mediaOwner.includes("استبدال") &&
    mediaOwner.includes("إزالة") &&
    !mediaOwner.includes('justify-between" : "justify-end') &&
    mediaOwner.includes('updateValue("")') &&
    mediaOwner.includes('setAltValue("")') &&
    mediaAdopters.length > 0 &&
    mediaAdopters.every(({ source }) => !source.includes('type="file"')) &&
    mediaAltAdopters.length > 0 &&
    contentActions.includes('optionalImagePath(formData, "image_main")') &&
    contentActions.includes(
      'cleanText(formData.get("image_main_alt")) || undefined',
    ),
);

check(
  "Page Composition keeps Theme-agnostic Position as the Assignment decision and leaves Presentation module-derived",
  routeSlotPolicy.includes("MODULE_POSITION_CAPABILITIES") &&
    routeSlotPolicy.includes("getAssignablePositions") &&
    routeSlotPolicy.includes('mode: "page"') &&
    routeSlotPolicy.includes("Module Presentation remains module-derived") &&
    routeSlotPolicy.includes("getPageCompositionPositions") &&
    !routeSlotPolicy.includes("pageSlug") &&
    !routeSlotPolicy.includes("AssignmentPresentation") &&
    compatibilityPresentation.includes("getAssignablePositions") &&
    slotMap.includes("getSlotCompatibilityLabel") &&
    serverSlotGuard.includes("isAssignmentPositionAllowed"),
);

check(
  "Page Composition assignment feedback follows only the submitted module action",
  assignmentModalOwner.includes("const activeAssignState =") &&
    assignmentModalOwner.includes("if (activeAssignState.ok)") &&
    assignmentModalOwner.includes(
      "setActionMessage(activeAssignState.message)",
    ) &&
    !assignmentModalOwner.includes("assignState.ok || assignHeroState.ok"),
);

const assignmentFeedbackAst = ts.createSourceFile("assignment.ts", assignmentModalOwner, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
const assignmentFeedbackTransitions: ts.IfStatement[] = [];
const findAssignmentFeedbackTransition = (node: ts.Node): void => {
  if (ts.isIfStatement(node) && node.expression.getText(assignmentFeedbackAst) === "assignPending !== prevAssignPending") assignmentFeedbackTransitions.push(node);
  ts.forEachChild(node, findAssignmentFeedbackTransition);
};
findAssignmentFeedbackTransition(assignmentFeedbackAst);
assert.equal(assignmentFeedbackTransitions.length, 1);
const assignmentFeedbackTransition = new Function("state", "callbacks",   "with (state) { with (callbacks) { " + assignmentFeedbackTransitions[0].getText(assignmentFeedbackAst) + " } }");
for (const scenario of [
  { state: { ok: true, message: null, feedbackStatus: "success" }, expected: ["تم ربط الموديول بالصفحة.", "success"] },
  { state: { ok: true, message: "accepted", feedbackStatus: "success" }, expected: ["accepted", "success"] },
  { state: { ok: true, message: "cache warning", feedbackStatus: "warning" }, expected: ["cache warning", "warning"] },
  { state: { ok: false, message: "rejected" }, expected: ["rejected"] },
]) {
  const messages: unknown[][] = [], dismissals: number[] = [];
  assignmentFeedbackTransition({ assignPending: false, prevAssignPending: true, showAssignModal: true, activeAssignState: scenario.state, assignModalSession: 7, assignSubmitSession: 7 }, {
    setPrevAssignPending() {}, setAssignSubmitSession() {}, setAssignVisible() {},
    setAssignDismissSession(value: number) { dismissals.push(value); },
    setActionMessage(...args: unknown[]) { messages.push(args); },
  });
  assert.deepEqual(messages, [scenario.expected]);
  assert.deepEqual(dismissals, scenario.state.ok ? [7] : []);
}
check("Submitted assignment success survives modal dismissal; warning and rejection keep their outcomes", true);

const assignmentCreateActions = read("src/app/admin/pages-blocks/pages/page-actions/assignment-create.ts");
check(
  "Page assignment creation consumes the canonical revalidated Action render without an extra refresh roundtrip",
  !assignmentModalOwner.includes("router.refresh") &&
    !assignmentModalOwner.includes("assignRefreshNonce") &&
    assignmentModalOwner.includes("setAssignDismissSession(assignModalSession)") &&
    assignmentModalOwner.includes("templateOptions.filter((template) => !assignedTemplateIds.has(template.id))") &&
    ["assignPageBlock", "assignHeroModule", "assignMediaSidebarModule", "assignMediaHubModule"].every(
      (action) => assignmentModalOwner.replace(/\s+/gu, "").includes(`useActionState(${action},`) && assignmentCreateActions.includes(`export async function ${action}(`),
    ),
);


// Execute the current Actions and settlement owners; only Auth, persistence and
// cache delivery are controlled ports. Cache-only retries must never repeat a write.
function assignmentDeclarations(path: string, names: readonly string[]) {
  const source = ts.createSourceFile(path, read(path), ts.ScriptTarget.Latest, true);
  return names.map((name) => {
    const declaration = source.statements.find((node) =>
      (ts.isFunctionDeclaration(node) && node.name?.text === name) ||
      (ts.isVariableStatement(node) && node.declarationList.declarations.some((item) => ts.isIdentifier(item.name) && item.name.text === name)),
    );
    assert.ok(declaration, name + " remains owned by " + path);
    return declaration.getText(source).replace(/^export\s+/u, "");
  }).join("\n");
}
const assignmentActionNames = ["assignPageBlock", "assignHeroModule", "assignMediaSidebarModule", "assignMediaHubModule"] as const;
const assignmentBehaviorSource = [
  assignmentDeclarations("src/lib/admin/admin-action-result.ts", ["adminActionSuccess", "adminActionWarning", "withAdminActionCacheWarning"]),
  assignmentDeclarations("src/lib/cache/revalidate-public-cache-tags.ts", ["PUBLIC_CACHE_REVALIDATION_MAX_ATTEMPTS", "runBoundedPublicCacheRevalidation"]),
  assignmentDeclarations("src/lib/page-blocks/admin-revalidate.ts", ["revalidateCommittedPageBlockAction"]),
  assignmentDeclarations("src/app/admin/pages-blocks/pages/page-actions/helpers.ts", ["success", "failure", "databaseAssignmentKind", "revalidateCommittedPageBlockResult"]),
  assignmentDeclarations("src/app/admin/pages-blocks/pages/page-actions/assignment-create.ts", ["resolveRequestedSortOrder", "saveAssignment", ...assignmentActionNames]),
].join("\n");
const assignmentParsing = await jiti.import<typeof import("../src/lib/page-blocks/admin-utils.ts")>("../src/lib/page-blocks/admin-utils.ts");
type AssignmentObservedResult = { ok: boolean; feedbackStatus?: string; message?: string };
for (const actionName of assignmentActionNames) {
  for (const outcome of ["healthy", "cache-failed", "write-rejected", "policy-denied"] as const) {
    const events: string[] = [];
    const ports = {
      requireAdminSession: async () => ({ id: 77, username: "owned-assignment-control" }),
      pageExists: async () => true,
      positionPolicyFailure: async () => outcome === "policy-denied" ? { ok: false, message: "position denied" } : null,
      mutatePageComposition: async (pageId: number, operation: string, payload: { template_id?: number; hero_id?: number }) => {
        assert.equal(pageId, 813);
        assert.equal(operation, actionName === "assignHeroModule" ? "save_hero_assignment" : "save_assignment");
        assert.equal(payload.template_id ?? payload.hero_id, 421);
        events.push("write");
        if (outcome === "write-rejected") throw new Error("controlled write rejection");
        events.push("committed");
        return { id: 421 };
      },
      revalidatePageBlocksPath: async (pageId: number) => {
        assert.equal(pageId, 813);
        assert.ok(events.includes("committed"), "cache settlement requires an acknowledged write");
        events.push("cache");
        if (outcome === "cache-failed") throw new Error("controlled cache delivery failure");
      },
      nextPageCompositionSortOrder: async () => 4,
      getHeroAssignmentConflicts: async () => [],
      getDefaultAssignmentPosition: () => "body",
      BLOCK_MODULE_REGISTRY: { cards: {} },
      cleanText: assignmentParsing.cleanText,
      parseNumber: assignmentParsing.parseNumber,
      parseFormBoolean: assignmentParsing.parseFormBoolean,
      console: { error: () => events.push("cache-warning-recorded") },
    };
    const actual = new Function(...Object.keys(ports), ts.transpileModule(
      assignmentBehaviorSource + "\nreturn {" + assignmentActionNames.join(",") + "};",
      { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } },
    ).outputText)(...Object.values(ports)) as Record<typeof assignmentActionNames[number], (previous: { ok: false }, data: FormData) => Promise<AssignmentObservedResult>>;
    const data = new FormData();
    for (const [key, value] of Object.entries({ page_id: "813", template_id: "421", block_type: "cards", slot: "body", is_visible: "true" })) data.set(key, value);
    const result = await actual[actionName]({ ok: false }, data);
    const expectedEvents = outcome === "policy-denied" ? [] : outcome === "write-rejected" ? ["write"] : outcome === "cache-failed" ? ["write", "committed", "cache", "cache", "cache-warning-recorded"] : ["write", "committed", "cache"];
    assert.deepEqual(events, expectedEvents, actionName + ": " + outcome);
    assert.equal(result.ok, outcome === "healthy" || outcome === "cache-failed");
    if (result.ok) assert.equal(result.feedbackStatus, outcome === "cache-failed" ? "warning" : "success");
    if (outcome === "write-rejected") assert.equal(result.message, "controlled write rejection");
    if (outcome === "policy-denied") assert.equal(result.message, "position denied");
    check(actionName + " preserves " + outcome + " without replaying the domain command", true);
  }
}

const retiredHint = resolve(
  ROOT,
  "src/components/admin/page-blocks/ModuleDependencyHintsPanel.tsx",
);
const scopedPresentationSources = [
  ...fieldLayoutAdopters.map(({ source }) => source),
  ...repeaterAdopters.map(({ source }) => source),
  blockEditorHeader,
  crossPageUsageBanner,
].join("\n");

check(
  "permanent module hints and conflicting visible terminology remain retired",
  !existsSync(retiredHint) &&
    !scopedPresentationSources.includes("MODULE HINTS") &&
    !scopedPresentationSources.includes("الفتحة المفضلة") &&
    !/\b(?:Eyebrow|Kicker|Pre-title)\b/.test(scopedPresentationSources),
);


check(
  "Cards item requirements are enforced by validation instead of helper copy",
  cardsActions.includes("assertValidCardsItems") &&
    cardsActions.includes("تحتاج عنوانًا ووصفًا مختصرًا") &&
    !read(
      "src/components/admin/page-blocks/CardsModuleEditClient.tsx",
    ).includes("تحتاج عنوانًا ووصفًا مختصرًا"),
);

check(
  "Cards repeater keeps the shared three-column owner and a compact eyebrow-title-description field order",
  /export function ModuleEditorRepeaterGrid\(\{\s*children,\s*columns = 3,/u.test(presentation) &&
    presentation.includes('<AdminFormGrid columns={columns} className={className}>{children}</AdminFormGrid>') &&
    cardsRepeater.includes("ModuleEditorRepeaterGrid") &&
    cardsRepeater.indexOf("MODULE_EDITOR_TERMINOLOGY.eyebrow.labelAr") <
      cardsRepeater.indexOf("item_${index}_title") &&
    cardsRepeater.indexOf("item_${index}_title") <
      cardsRepeater.indexOf(
        "MODULE_EDITOR_TERMINOLOGY.shortDescription.labelAr",
      ) &&
    !cardsRepeater.includes("xl:grid-cols-1"),
);

const pageBlockCollectionHeaders = [
  pagesListClient,
  blocksHub,
  blockManager,
  contentManager,
  summaryManager,
  heroManager,
  pageCompositionRoute,
];
check(
  "Page Blocks collection and composition headers use the shared context owner with unified Arabic eyebrows",
  pageBlockCollectionHeaders.every(
    (source) =>
      source.includes("AdminPageContextHeader") &&
      !source.includes("AdminPageHeader"),
  ) &&
    !pageBlockCollectionHeaders.join("\n").includes("Admin Panel") &&
    !pageBlockCollectionHeaders.join("\n").includes("PAGES CONTROL") &&
    !pageBlockCollectionHeaders.join("\n").includes("HERO MODULE") &&
    !blocksHub.includes("Generic CMS Layer") &&
    adoptionManifest.includes('engineLabel: "إدارة الصفحات والموديولات"'),
);

check(
  "Page Composition exposes the mandatory shared display-position contract in columns, filters, sorting, and rows",
  assignmentColumns.includes(
    '{ key: "slot", label: "موضع العرض", defaultVisible: true, hideable: false }',
  ) &&
    assignmentGrid.includes('sortProps("slot")') &&
    assignmentGrid.includes(">موضع العرض</") &&
    assignmentRow.includes(
      "regionLabels[normalizeLayoutSlot(row.slot)]",
    ) &&
    assignmentRow.includes("AdminListboxSelect") &&
    pagesClient.includes("handleDisplayPositionChange") &&
    pagesClient.includes("updatePageBlockAssignment(") &&
    pageCompositionAst(pagesClient).owned("PageVisualSlotMap").some(node =>
      pageCompositionAst(pagesClient).attr(node, "assignments")?.replace(/\s+/gu, "") === "{instant.rows}",
    ) &&
    pagesClient.includes("reconcileSuccess:") &&
    pagesClient.includes('paramKey: "slot"') &&
    pagesClient.includes("options: regions.map((region) => ({") &&
    pagesClient.includes("slot: (row: PageBlockAssignmentRow)") &&
    pagesClient.includes(
      "values={{ module_type: moduleType, slot, visibility }}",
    ),
);

check(
  "specialized Page Block tables retain their declared shared grid, toolbar, pagination, and row-action owners",
  [blockManager, contentManager, summaryManager, heroManager].every(
    (source) =>
      source.includes("AdminDataGrid") &&
      source.includes("AdminEntityListFilters") &&
      source.includes("AdminTablePagination") &&
      source.includes("AdminDataGridRowActions"),
  ),
);

check(
  "Media Hub and Media Sidebar adopt the shared supported Management Collection lifecycle",
  summaryManager.includes("useAdminTable") &&
    summaryManager.includes("AdminDataGridSortLabel") &&
    summaryManager.includes("useAdminGridSelection") &&
    summaryManager.includes("AdminBulkActionBar") &&
    summaryManager.includes("AdminDataGridCheckboxCell") &&
    summaryManager.includes('paramKey: "status"') &&
    summaryManager.includes("AdminDataGridRowActions") &&
    mediaHubListRoute.includes("bulkMediaHubModuleStatuses") &&
    mediaSidebarListRoute.includes("bulkMediaSidebarModuleStatuses") &&
    [mediaHubActions, mediaSidebarActions].every(
      (source) =>
        source.includes("PAGE_BLOCK_PUBLICATION_BULK_ACTIONS") &&
        source.includes("parsePageBlockBulkIds") &&
        source.includes('.in("id", ids)'),
    ) &&
    parsePageBlockBulkAction("publish", PAGE_BLOCK_PUBLICATION_BULK_ACTIONS) ===
      "publish" &&
    rejects(() =>
      parsePageBlockBulkAction("delete", PAGE_BLOCK_PUBLICATION_BULK_ACTIONS),
    ) &&
    adoptionManifest.includes(
      "Create, duplicate, and delete are not supported by the current Media module domain action contract.",
    ),
);

check(
  "module collection mutations use the Server Action revalidation roundtrip without a parallel reload lifecycle",
  !blockManager.includes("reloadRowsAction") &&
    !blockManager.includes("hydrateRows") &&
    !blockManager.includes("router.refresh") &&
    !heroManager.includes("getHeroTemplateRows") &&
    !heroManager.includes("hydrateRows") &&
    !heroManager.includes("router.refresh") &&
    !contentManager.includes("getContentBlockRows") &&
    !contentManager.includes("hydrateRows") &&
    !contentManager.includes("router.refresh"),
);

check(
  "Page Blocks read owners join assigned metadata, preload the canonical Layout and default Content summaries, and keep other picker catalogs on demand",
  adminQueries.includes("content_block_templates(id,name,slug,status,variant,config)") &&
    adminQueries.includes("hero_templates(id,name,slug,status,variant,config)") &&
    adminQueries.includes("const template = row.content_block_templates;") &&
    adminQueries.includes("const template = row.hero_templates;") &&
    adminQueries.includes("getPageModuleTemplateOptionsForAdmin(kind: PageModuleKind)") &&
    adminQueries.includes('getPageModuleTemplateOptionsForAdmin("content").catch(() => null)') &&
    pageCompositionRoute.includes("initialContentTemplates={assignmentsData.initialContentTemplates}") &&
    !pageCompositionRoute.includes("templates={assignmentsData.templates}") &&
    assignmentContextQuery.includes("const pageById = new Map") &&
    !assignmentContextQuery.includes("pages(title,slug,path)") &&
    heroDetailRoute.includes("getHeroModuleAssignmentContext(heroId)") &&
    !heroDetailRoute.includes('.from("pages")') &&
    !heroDetailRoute.includes("hero_assignments(") &&
    pageCompositionRoute.includes(
      "const [pageResult, preference, assignmentsResult, globalSeo, layoutsResult] = await Promise.all",
    ) &&
    pageCompositionRoute.includes("loadPageCompositionLayouts()") &&
    pageCompositionRoute.includes("loadPageRegionsForPage(page.id)") &&
    !pageCompositionRoute.includes(
      "assignmentsData = await getPageModuleAssignmentsForAdmin",
    ),
);

check(
  "shared link presentation exposes resolved destination beside accessible icon actions and canonical Anchor with the unchanged stacked default",
  (() => {
    const owner = read("src/components/admin/ui/AdminLinkField.tsx");
    return owner.includes('data-admin-link-field={presentation}') &&
      owner.includes('data-admin-link-destination=""') &&
      owner.includes('previewDisplay?.title') && owner.includes('previewDisplay?.publicPath') &&
      !owner.includes('if (presentation === "inline")') &&
      owner.includes('data-admin-link-controls=""') &&
      owner.includes('className="flex min-w-0 items-center gap-2"') &&
      owner.includes('variant={actionPresentation === "bare" ? "gold-ghost" : "gold"} size="icon"') &&
      owner.includes('variant={actionPresentation === "bare" ? "danger-ghost" : "danger"} size="icon"') &&
      owner.includes('<span className="sr-only">{chooseLinkLabel}</span>') &&
      owner.includes('<span className="sr-only">{clearLinkLabel}</span>') &&
      owner.includes('onClick={() => setPickerOpen(true)}') &&
      owner.includes('onClick={() => setLink(emptyAdminLink())}') &&
      hasCanonicalLinkLabelOwnership(owner);
  })(),
);
check(
  "Content button composition preserves Story and Home Projects functional groups through shared owners while Header/Footer retain their defaults",
  adminFormGridOwner.includes('presentation?: "plain" | "control-cards"') &&
    (() => {
      const introPath = "src/components/admin/page-blocks/editors/AboutIntroModuleEditor.tsx";
      const intro = read(introPath);
      const graph = collectExecutableSourceGraph({ root: ROOT, entrySourceFiles: [introPath] });
      const bindings = [
        { sourceFile: "src/components/admin/ui/AdminCard.tsx", exportNames: ["default"] },
        { sourceFile: "src/components/admin/ui/AdminForm.tsx", exportNames: ["AdminFormControlHeader"] },
        { sourceFile: "src/components/admin/ui/AdminFormRuntime.tsx", exportNames: ["AdminFormGrid"] },
        { sourceFile: "src/components/admin/ui/AdminFormListboxSelect.tsx", exportNames: ["default"] },
        { sourceFile: "src/components/admin/ui/AdminLinkField.tsx", exportNames: ["default"] },
        { sourceFile: "src/lib/admin/admin-ui-styles.ts", exportNames: ["adminChoiceButtonClassName"] },
      ];
      const parsed = [intro, contentEditClient].map((text, index) =>
        ts.createSourceFile("content-presentation-" + index + ".tsx", text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX));
      const hasStylesheetImport = parsed.some((tree) => tree.statements.some((node) =>
        ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier) && node.moduleSpecifier.text.endsWith(".css")));
      let saveAreaOverridesDefault = false;
      const inspectSaveArea = (node: ts.Node) => {
        if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) &&
          ts.isIdentifier(node.tagName) && node.tagName.text === "ModuleEditorSaveArea") {
          saveAreaOverridesDefault ||= node.attributes.properties.some((attribute) =>
            ts.isJsxAttribute(attribute) && attribute.name.getText(parsed[1]) === "className");
        }
        ts.forEachChild(node, inspectSaveArea);
      };
      inspectSaveArea(parsed[1]);
      return bindings.every((binding) => graphUsesExecutableBinding({ root: ROOT, graph, bindings: [binding] })) &&
        intro.includes('<ModuleEditorField nature="link" span={4}>') &&
        intro.includes('<ModuleEditorField nature="standard" span={8}>') &&
        intro.includes('<AdminFormGrid columns={2}') &&
        intro.includes('data-home-story-button-panel="data"') &&
        intro.includes('data-home-story-button-panel="appearance"') &&
        intro.includes('data-home-story-button-card="target"') &&
        intro.includes('data-home-story-button-card={name}') &&
        intro.includes('<AdminCard presentation="premium"') &&
        intro.includes('<AdminFormControlHeader') &&
        intro.includes('className={ADMIN_FORM.choiceGroup}') &&
        intro.includes('className={adminChoiceButtonClassName(active, "", "compact")}') &&
        intro.includes('<ModuleEditorSectionHeading intent="cta">') &&
        intro.includes('icon === "arrow" ? (') &&
        intro.includes('<input type="hidden" name="button_icon_position" value={iconPosition} />') &&
        intro.includes('name="button_open_target"') &&
        intro.includes('defaultValue={config.button?.target === "_blank" ? "_blank" : "_self"}') &&
        !hasStylesheetImport && !saveAreaOverridesDefault &&
        !contentEditClient.includes('sectionHeaderClassName:');
    })() &&
    (() => {
      const file = "src/components/admin/page-blocks/editors/HomeProjectsPlacementEditor.tsx";
      const source = read(file);
      type Element = ts.JsxElement | ts.JsxSelfClosingElement;
      const opening = (node: Element) => ts.isJsxElement(node) ? node.openingElement : node;
      const tag = (node: Element) => opening(node).tagName.getText();
      const attribute = (node: Element, name: string) => opening(node).attributes.properties.find(
        (entry): entry is ts.JsxAttribute => ts.isJsxAttribute(entry) && entry.name.getText() === name,
      );
      const textAttribute = (node: Element, name: string) => {
        const value = attribute(node, name)?.initializer;
        return value && ts.isStringLiteral(value) ? value.text : undefined;
      };
      const elements = (root: ts.Node) => {
        const found: Element[] = [];
        const visit = (node: ts.Node) => { if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) found.push(node); ts.forEachChild(node, visit); };
        visit(root); return found;
      };
      const nearest = (node: ts.Node, predicate: (element: Element) => boolean): Element | undefined => {
        for (let parent = node.parent; parent; parent = parent.parent) {
          if ((ts.isJsxElement(parent) || ts.isJsxSelfClosingElement(parent)) && predicate(parent)) return parent;
        }
        return undefined;
      };
      function inspect(text: string) {
        const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
        const declaration = tree.statements.find((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === "HomeProjectsPlacementEditor");
        assert.ok(declaration?.body);
        const returned = declaration.body.statements.find(ts.isReturnStatement)?.expression;
        assert.ok(returned);
        const nodes = elements(returned);
        const one = (matches: Element[], label: string) => { assert.equal(matches.length, 1, label); return matches[0]; };
        const panels = nodes.filter(node => textAttribute(node, "data-premium-cta-panel") !== undefined);
        assert.equal(panels.length, 2, "Home Projects CTA has exactly two functional panels");
        const data = one(panels.filter(node => textAttribute(node, "data-premium-cta-panel") === "data"), "One CTA data panel");
        const appearance = one(panels.filter(node => textAttribute(node, "data-premium-cta-panel") === "appearance"), "One CTA appearance panel");
        const panelOf = (node: ts.Node) => nearest(node, element => textAttribute(element, "data-premium-cta-panel") !== undefined);
        for (const panel of panels) {
          const owned = nodes.filter(node => panelOf(node) === panel);
          const surfaces = owned.filter(node => tag(node) === "ModuleEditorSection" && textAttribute(node, "presentation") === "panel" &&
            !nearest(node, ancestor => tag(ancestor) === "ModuleEditorSection" && panelOf(ancestor) === panel));
          assert.equal(surfaces.length, 1, "Each functional CTA panel has one outer shared Premium surface");
          const heading = one(owned.filter(node => tag(node) === "AdminModuleSectionHeader" && textAttribute(node, "sectionHeaderPresentation") === "premium"), "Each CTA panel has one canonical Premium heading");
          assert.ok(nearest(heading, ancestor => ancestor === surfaces[0]), "Panel heading belongs to its shared surface");
          assert.equal(attribute(heading, "sectionHeaderClassName")?.initializer?.getText(tree), "{ADMIN_PREMIUM_HEADER_CHARCOAL_SURFACE_CLASS_NAME}");
          assert.ok(textAttribute(heading, "sectionHeading") && !attribute(heading, "sectionDescription"), "Each Home Projects CTA panel retains its semantic title without explanatory copy");
        }
        const label = one(nodes.filter(node => tag(node) === "input" && textAttribute(node, "name") === "footer_cta_label"), "One persisted CTA label");
        const link = one(nodes.filter(node => tag(node) === "AdminLinkField" && textAttribute(node, "prefix") === "footer_cta"), "One canonical CTA link field");
        assert.equal(panelOf(label), data, "CTA label belongs to data panel");
        assert.equal(panelOf(link), data, "CTA link belongs to data panel");
        const showAnchor = attribute(link, "showAnchor");
        assert.ok(!showAnchor || (showAnchor.initializer && ts.isJsxExpression(showAnchor.initializer) && showAnchor.initializer.expression?.kind === ts.SyntaxKind.FalseKeyword), "Home Projects does not acquire Story-only Anchor controls");
        assert.ok(!nodes.some(node => /^(?:footer_cta|button)_(?:icon|icon_position|anchor)$/u.test(textAttribute(node, "name") ?? "")), "Home Projects does not acquire unsupported Story presentation fields");
        const controls = nodes.filter(node => textAttribute(node, "data-premium-cta-control") !== undefined);
        assert.equal(controls.length, 3, "Appearance has exactly the existing visibility, target and alignment controls");
        const bindings = [
          ["visibility", "VisibilityToggle", "show_footer_cta"],
          ["target", "AdminFormListboxSelect", "footer_cta_open_target"],
          ["alignment", "AlignmentChoice", "footer_cta_alignment"],
        ] as const;
        const fields = new Map<string, Element>(), wrappers = new Map<string, Element>();
        for (const [kind, component, name] of bindings) {
          const wrapper = one(controls.filter(node => textAttribute(node, "data-premium-cta-control") === kind), `One ${kind} control group`);
          const field = one(nodes.filter(node => tag(node) === component && textAttribute(node, "name") === name), `One actual ${kind} field`);
          assert.equal(panelOf(wrapper), appearance, `${kind} group belongs to appearance panel`);
          assert.equal(panelOf(field), appearance, `${kind} field belongs to appearance panel`);
          assert.equal(nearest(field, node => textAttribute(node, "data-premium-cta-control") !== undefined), wrapper, `${kind} field is inside its own group`);
          fields.set(kind, field); wrappers.set(kind, wrapper);
        }
        return { tree, appearance, fields, wrappers };
      }
      const current = inspect(source);
      const graph = collectExecutableSourceGraph({ root: ROOT, entrySourceFiles: [file], symbolAware: true });
      for (const binding of [
        { sourceFile: "src/components/admin/ui/AdminCard.tsx", exportNames: ["default"] },
        { sourceFile: "src/components/admin/page-blocks/ModuleEditorPresentation.tsx", exportNames: ["ModuleEditorFieldGrid", "ModuleEditorField", "ModuleEditorSection"] },
        { sourceFile: "src/components/admin/ui/AdminModuleTabs.tsx", exportNames: ["AdminModuleSectionHeader"] },
        { sourceFile: "src/components/admin/ui/AdminLinkField.tsx", exportNames: ["default"] },
        { sourceFile: "src/components/admin/ui/AdminFormListboxSelect.tsx", exportNames: ["default"] },
        { sourceFile: "src/components/admin/ui/AdminFormSwitch.tsx", exportNames: ["default"] },
        { sourceFile: "src/components/admin/ui/AdminTextFormatControls.tsx", exportNames: ["default"] },
      ]) assert.ok(graphUsesExecutableBinding({ root: ROOT, graph, bindings: [binding] }), `${binding.sourceFile} remains the executable shared owner`);
      const edit = (changes: { node: ts.Node; text: string }[]) => changes.sort((a, b) => b.node.getStart(current.tree) - a.node.getStart(current.tree)).reduce(
        (result, change) => result.slice(0, change.node.getStart(current.tree)) + change.text + result.slice(change.node.end), source,
      );
      const flatten = (node: Element) => {
        assert.ok(ts.isJsxElement(node));
        return node.openingElement.getText(current.tree) + node.closingElement.getText(current.tree) + source.slice(node.openingElement.end, node.closingElement.getStart(current.tree));
      };
      const alignment = current.wrappers.get("alignment")!;
      const visibilityField = current.fields.get("visibility")!, targetField = current.fields.get("target")!;
      const probes = [
        ["flattened appearance cards", edit([{ node: current.appearance, text: flatten(current.appearance) }])],
        ["orphaned alignment", edit([{ node: alignment, text: flatten(alignment) }])],
        ["swapped group membership", edit([{ node: visibilityField, text: targetField.getText(current.tree) }, { node: targetField, text: visibilityField.getText(current.tree) }])],
      ] as const;
      const nativeInventory = (text: string) => elements(ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX))
        .map(node => `${tag(node)}:${textAttribute(node, "name") ?? ""}:${textAttribute(node, "prefix") ?? ""}`).sort();
      for (const [label, changed] of probes) {
        assert.deepEqual(nativeInventory(changed), nativeInventory(source), `${label} retains all component and field tokens`);
        assert.ok(rejects(() => inspect(changed)), `Composition guard rejects ${label} even when every token remains present`);
      }
      // These existing paired CTA modes share the same label/link grouping risk,
      // while their own visibility/formatting and project-domain contracts differ.
      for (const [pairedFile, functionName] of [
        ["src/app/admin/pages-blocks/blocks/hero/[id]/HeroCtaFields.tsx", "HeroCtaFields"],
        ["src/components/admin/page-blocks/CtaModuleEditClient.tsx", "CtaModuleEditClient"],
      ]) {
        const pairedSource = read(pairedFile);
        const inspectPair = (text: string) => {
          const ownership = pageCompositionAst(text);
          assert.ok(ownership.canonical("ModuleEditorSection", "/ModuleEditorPresentation") && ownership.canonical("AdminFormField", "/ui"), `${functionName} retains canonical Section and visible Field owners`);
          const tree = ts.createSourceFile(pairedFile, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
          const declaration = tree.statements.find((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === functionName);
          assert.ok(declaration?.body);
          // Hero's project-domain early return intentionally owns no link picker.
          const returned = declaration.body.statements.filter(ts.isReturnStatement).at(-1)?.expression;
          assert.ok(returned);
          const nodes = elements(returned), pairs: { card: Element; link: Element }[] = [];
          for (const prefix of ["primary_cta", "secondary_cta"]) {
            const labels = nodes.filter(node => tag(node) === "input" && textAttribute(node, "name") === `${prefix}_label`);
            const links = nodes.filter(node => tag(node) === "AdminLinkField" && textAttribute(node, "prefix") === prefix);
            assert.equal(labels.length, 1, `${functionName} has one ${prefix} label`);
            assert.equal(links.length, 1, `${functionName} has one ${prefix} link`);
            const card = nearest(labels[0], node => tag(node) === "ModuleEditorSection");
            assert.ok(card && textAttribute(card, "title"), `${functionName} ${prefix} label has a shared functional Section/Header`);
            const field = nearest(labels[0], node => tag(node) === "AdminFormField");
            const captionContract = field && ownership.canonical("MODULE_EDITOR_TERMINOLOGY", "/module-editor-presentation-contract") &&
              attribute(labels[0]!, "aria-label")?.initializer?.getText(tree) === `{MODULE_EDITOR_TERMINOLOGY.${prefix === "primary_cta" ? "primaryButtonText" : "secondaryButtonText"}.labelAr}` &&
              attribute(field, "label")?.initializer?.getText(tree) === "{null}";
            assert.ok(field && captionContract && nearest(field, node => tag(node) === "ModuleEditorSection") === card, `${functionName} ${prefix} native input retains its approved canonical Field caption/accessibility contract`);
            assert.equal(nearest(links[0], node => tag(node) === "ModuleEditorSection") === card, true, `${functionName} ${prefix} label and matching link share their closest functional Section`);
            pairs.push({ card, link: links[0] });
          }
          assert.equal(pairs[0].card !== pairs[1].card, true, `${functionName} keeps its two button data groups distinct`);
          return { tree, pairs };
        };
        const paired = inspectPair(pairedSource);
        const pairedGraph = collectExecutableSourceGraph({ root: ROOT, entrySourceFiles: [pairedFile], symbolAware: true });
        for (const binding of [
          { sourceFile: "src/components/admin/ui/AdminCard.tsx", exportNames: ["default"] },
          { sourceFile: "src/components/admin/page-blocks/ModuleEditorPresentation.tsx", exportNames: ["ModuleEditorSection"] },
          { sourceFile: "src/components/admin/ui/AdminForm.tsx", exportNames: ["AdminFormField"] },
          { sourceFile: "src/components/admin/ui/AdminLinkField.tsx", exportNames: ["default"] },
        ]) assert.ok(graphUsesExecutableBinding({ root: ROOT, graph: pairedGraph, bindings: [binding] }), `${functionName} retains ${binding.sourceFile}`);
        const replace = (changes: { node: ts.Node; text: string }[]) => changes.sort((a, b) => b.node.getStart(paired.tree) - a.node.getStart(paired.tree)).reduce(
          (result, change) => result.slice(0, change.node.getStart(paired.tree)) + change.text + result.slice(change.node.end), pairedSource,
        );
        const card = paired.pairs[0].card;
        assert.ok(ts.isJsxElement(card));
        const flattened = replace([{ node: card, text: card.openingElement.getText(paired.tree) + card.closingElement.getText(paired.tree) + pairedSource.slice(card.openingElement.end, card.closingElement.getStart(paired.tree)) }]);
        const swapped = replace([
          { node: paired.pairs[0].link, text: paired.pairs[1].link.getText(paired.tree) },
          { node: paired.pairs[1].link, text: paired.pairs[0].link.getText(paired.tree) },
        ]);
        for (const [label, changed] of [["flattened data card", flattened], ["swapped link membership", swapped]]) {
          assert.deepEqual(nativeInventory(changed), nativeInventory(pairedSource), `${functionName} ${label} retains every component and field token`);
          assert.ok(rejects(() => inspectPair(changed)), `${functionName} rejects ${label}`);
        }
      }
      return true;
    })() &&
    assertHeroCtaSectionComposition(heroCtaEditor) &&
    heroEditor.includes('<AdminFormGrid columns={2}') &&
    heroEditor.includes('<HeroRenderedAreaCard previewPath={previewPath} />'),
);
check(
  "shared Card has one canonical surface while compatibility aliases preserve functional defaults and shared control scale",
  (() => {
    const card = read("src/components/admin/ui/AdminCard.tsx");
    const defaultCard = card.slice(card.lastIndexOf("\n  return ("));
    const form = read("src/components/admin/ui/AdminModuleTabs.tsx");
    const styles = read("src/lib/admin/admin-ui-styles.ts");
    return card.includes('presentation?: "default" | "premium"') &&
      !card.includes('presentation = "default"') &&
      !card.includes('if (presentation === "premium")') &&
      card.includes('interactive = false') &&
      defaultCard.includes('relative ${ADMIN_CARD_PREMIUM_SURFACE_CLASS_NAME}') &&
      defaultCard.includes('hover:-translate-y-0.5 hover:border-[#D8B87A]/28 hover:bg-[#10131A]/82') &&
      !defaultCard.includes('pointer-events-none absolute inset-x-0 top-0 h-px') &&
      defaultCard.includes('ADMIN_CARD_PREMIUM_SURFACE_CLASS_NAME') &&
      form.includes('data-admin-form-control-header=""') &&
      hasControlHeaderTitleScale(form) && !hasControlHeaderTitleScale(form.replace("text-sm font-semibold text-white", "text-base font-semibold text-white")) &&
      form.includes('className="text-xs leading-5 text-white/55"') &&
      form.includes('size-10 shrink-0') && form.includes('[&>svg]:size-5') &&
      styles.includes('export function adminChoiceButtonClassName(active: boolean, extra = "", density: "default" | "compact" = "default")') &&
      styles.includes('choiceGroup: "flex min-w-0 flex-wrap gap-2"');
  })(),
);
check(
  "single-image previews stay bounded and open in the shared modal while compact and gallery densities remain explicit",
  (mediaOwner.match(/max-w-sm/g)?.length === 2) &&
    mediaOwner.includes(': "relative h-44"}') &&
    mediaOwner.includes('style={cardPresentation ? { aspectRatio, maxWidth:') &&
    mediaOwner.includes('min(100%, calc(min(40vh, 24rem) * ${aspectRatio}))') &&
    mediaOwner.includes('dimensions.width / dimensions.height : 16 / 9') &&
    mediaOwner.includes('loadedDimensions?.value === value') &&
    mediaOwner.includes('width: image.naturalWidth, height: image.naturalHeight') &&
    mediaOwner.includes('cardPresentation ? "aspect-video" : "h-44 max-w-sm"') &&
    mediaOwner.includes('variant = "default"') &&
    mediaOwner.includes('cardPresentation = variant === "card"') &&
    mediaOwner.includes('previewFit ?? (cardPresentation ? "contain" : "cover")') &&
    mediaOwner.includes(': `relative w-full max-w-sm overflow-hidden rounded-2xl border') &&
    mediaOwner.includes('data-admin-media-image-preview-trigger') &&
    mediaOwner.includes('<VenesiaModal') &&
    hasMediaPreviewEligibility(mediaOwner) &&
    ["presentation === \"active\" && canPreviewValue", "previewOpen && canPreviewValue", "previewOpen && presentation === \"active\"", "previewOpen && presentation === \"active\" && !canPreviewValue"].every(open =>
      !hasMediaPreviewEligibility(mediaOwner.replace('open={previewOpen && presentation === "active" && canPreviewValue}', `open={${open}}`))) &&
    mediaOwner.includes('aria-haspopup="dialog"') &&
    mediaOwner.includes('className="object-contain"') &&
    mediaOwner.includes('compactAspectClassName = "aspect-[4/3]"') &&
    !mediaOwner.split('if (variant === "compact")')[1].split('\n  const cardPresentation')[0].includes('max-w-sm') &&
    (() => { const gallery = read("src/components/admin/media/AdminMediaGalleryField.tsx");
      return gallery.includes('grid-cols-1 md:grid-cols-2') &&
        gallery.includes('grid-cols-1 md:grid-cols-3 xl:grid-cols-4') &&
        gallery.includes('previewAspectRatio={4 / 3}') && gallery.includes('<AdminMediaImageField') && mediaOwner.includes('AdminMediaOriginalDimensions');
    })(),
);

check(
  "CTA module uses the shared one-column form grid inside each CTA card without joined text/link columns",
  (() => {
    const cta = read("src/components/admin/page-blocks/CtaModuleEditClient.tsx"), ast = pageCompositionAst(cta);
    const format = ast.owned("ModuleEditorVisibilityAlignRow").find(node => ast.attr(node, "showName") === '"show_cta"'); assert.ok(format);
    const panels = ast.owned("ModuleEditorSection").filter(node => ast.inside(node, format.parent));
    assert.equal(panels.length, 2, "Both CTA button groups retain their own functional section");
    for (const panel of panels) {
      const grids = ast.owned("AdminFormGrid").filter(node => ast.inside(node, panel.parent)); assert.equal(grids.length, 1);
      assert.equal(ast.attr(grids[0]!, "columns"), "{1}"); assert.equal(ast.attr(grids[0]!, "presentation"), '"aligned-fields"');
      assert.ok(grids[0]!.attributes.properties.some(property => ts.isJsxAttribute(property) && property.name.getText(ast.tree) === "fieldContainers"), "The one-column layout retains the existing field-card owner");
      assert.ok([undefined, "{true}"].includes(ast.attr(grids[0]!, "fieldContainers")), "The canonical field-card port cannot be disabled by an explicit false value");
    }
    return hasCtaNestedPanelPresentation(cta) && !cta.includes("grid-cols-[minmax(0,1fr)_auto]") && !cta.includes("rounded-e-none");
  })(),
);

check(
  "Gallery delegates every image item to ImageField while shared actions retain default, bare and card contracts",
  await (async () => {
    const gallery = read("src/components/admin/media/AdminMediaGalleryField.tsx");
    const tree = ts.createSourceFile("AdminMediaGalleryField.tsx", gallery, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const nodes: ts.Node[] = [];
    const visit = (node: ts.Node) => { nodes.push(node); ts.forEachChild(node, visit); }; visit(tree);
    const owners = nodes.filter((node): node is ts.JsxSelfClosingElement => ts.isJsxSelfClosingElement(node) && node.tagName.getText(tree) === "AdminMediaImageField");
    assert.equal(owners.length, 1);
    const ownerText = owners[0]!.getText(tree);
    for (const binding of ['variant="gallery"', 'value={item.url}', 'altValue={item.alt}', 'captionValue={item.caption}', 'referenceState={referenceState}', 'onReplace={() => openReplace(index)}', 'onRemove={() => removeAt(index)}', 'actionPresentation={actionPresentation}', 'renderValueInput={itemsMode}']) assert.ok(ownerText.includes(binding), "Canonical Gallery item binding " + binding);
    assert.ok(gallery.includes('import AdminMediaImageField from "./AdminMediaImageField"'));
    for (const parallel of ["<AdminMediaImageActions", "<AdminMediaPreview", "<AdminMediaOriginalDimensions", "<AdminMediaReferenceLabel", "<Image "]) assert.ok(!gallery.includes(parallel), "Gallery must not retain parallel item presentation: " + parallel);
    assert.equal(read("src/components/admin/page-blocks/AdminImagePathListField.tsx").trim(), 'export { default } from "../media/AdminMediaGalleryField";');
    const [{ ADMIN_FORM, ADMIN_CINEMATIC_GOLD_V1, adminFormLabelClassName, adminFormFieldClassName, adminFormTextareaClassName }, { default: ActionButton }, { AdminDataGridActionIcon }, { AdminMediaPreview, AdminMediaReferenceLabel, AdminMediaOriginalDimensions }] = await Promise.all([
      jiti.import<typeof import("../src/lib/admin/admin-ui-styles.ts")>("../src/lib/admin/admin-ui-styles.ts"),
      jiti.import<typeof import("../src/components/admin/ui/AdminActionButton.tsx")>("../src/components/admin/ui/AdminActionButton.tsx"),
      jiti.import<typeof import("../src/components/admin/ui/AdminDataGrid.tsx")>("../src/components/admin/ui/AdminDataGrid.tsx"),
      jiti.import<typeof import("../src/components/admin/media/AdminDeletedMediaNotice.tsx")>("../src/components/admin/media/AdminDeletedMediaNotice.tsx"),
    ]);
    const imageTree = ts.createSourceFile("AdminMediaImageField.tsx", mediaOwner, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const mediaActionNode = imageTree.statements.find((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === "AdminMediaImageActions"); assert.ok(mediaActionNode);
    const exports: Partial<typeof import("../src/components/admin/media/AdminMediaImageField.tsx")> = {};
    new Function("React", "exports", "AdminActionButton", "AdminDataGridActionIcon", ts.transpileModule(mediaActionNode.getText(imageTree), { compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText)({ createElement }, exports, ActionButton, AdminDataGridActionIcon);
    const MediaActions = exports.AdminMediaImageActions; assert.ok(MediaActions);
    assert.ok(mediaOwner.includes('"children" | "size" | "variant" | "className" | "href" | "form" | "type"'));
    for (const glyph of ["restore", "delete"]) assert.ok(mediaActionNode.getText(imageTree).includes(`<AdminDataGridActionIcon action="${glyph}" size="md" />`));
    const galleryBranch: ts.IfStatement[] = [];
    const findGallery = (node: ts.Node) => { if (ts.isIfStatement(node) && node.expression.getText(imageTree) === 'variant === "gallery"') galleryBranch.push(node); ts.forEachChild(node, findGallery); }; findGallery(imageTree); assert.equal(galleryBranch.length, 1);
    const branchBody = galleryBranch[0]!.thenStatement; assert.ok(ts.isBlock(branchBody));
    const branchSource = branchBody.statements.map(node => node.getText(imageTree)).join("\n");
    const render = new Function("React", "AdminMediaImageActions", "AdminActionButton", "AdminDataGridActionIcon", "AdminMediaPreview", "AdminMediaReferenceLabel", "AdminMediaOriginalDimensions", "Image", "AdminMediaPickerModal", ts.transpileModule(`function render({ actionPresentation = "default", allowReplace = true, allowRemove = true, value = "/fixture.webp", altValue = "Alt", name = "gallery_url", renderValueInput = true, presentation = "active", referenceState, onReplace, onRemove, actionAttributes, pickerExpanded = false }) { const pickerOpen = false; const valueInputRef = { current: null }; const previewSurfaceProps = undefined, previewAspectRatio = undefined, previewFit = undefined, previewOverlay = null; const dimensionsPresentation = "default", dimensionDisclosures = null, showReferenceLabel = true, metadataFields = null; const updateValue = value => onRemove?.(value); const setPickerOpen = value => onReplace?.(value); const browseFolder = "images"; ${branchSource} }`, { compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 } }).outputText + "\nreturn render;")({ createElement, Fragment }, MediaActions, ActionButton, AdminDataGridActionIcon, AdminMediaPreview, AdminMediaReferenceLabel, AdminMediaOriginalDimensions, () => null, () => null) as (context: Record<string, unknown>) => ReactNode;
    for (const itemsMode of [false, true]) for (const state of ["active", "deleted", "missing", "unavailable"]) {
      const index = itemsMode ? 0 : 1, calls: [string, number][] = [];
      const attributes = { replace: { id: itemsMode ? "gallery-focus" : undefined, "aria-describedby": itemsMode ? "gallery_url-error" : undefined, "data-admin-media-gallery-action": "replace" }, remove: { "aria-label": `إزالة الصورة ${index + 1} من المعرض`, "data-admin-media-gallery-action": "remove" } };
      const context = { actionAttributes: attributes, pickerExpanded: itemsMode, presentation: state, referenceState: { deleted: state === "deleted" ? ["/fixture.webp"] : [], missing: state === "missing" ? ["/fixture.webp"] : [], available: state !== "unavailable", originals: [] }, onReplace: () => calls.push(["replace", index]), onRemove: () => calls.push(["remove", index]) };
      const node = (mode?: "default" | "bare" | "card", allowReplace = true, allowRemove = true) => render({ ...context, ...(mode ? { actionPresentation: mode } : {}), allowReplace, allowRemove });
      const html = (node: ReactNode) => renderToStaticMarkup(createElement("div", null, node));
      assert.equal(html(node()), html(node("default")), "Omitted Gallery actions retain default markup");
      for (const mode of ["default", "bare", "card"] as const) {
        const markup = html(node(mode)), buttons = [...markup.matchAll(/<button\b[^>]*>[\s\S]*?<\/button>/gu)].map(match => match[0]); assert.equal(buttons.length, 2);
        const replace = buttons.find(button => button.includes('data-admin-media-gallery-action="replace"'))!, remove = buttons.find(button => button.includes('data-admin-media-gallery-action="remove"'))!; assert.ok(replace && remove);
        const replaceLabel = state === "deleted" || state === "missing" ? "اختيار بديل" : "استبدال";
        assert.ok(replace.includes('aria-haspopup="dialog"') && replace.includes(`aria-expanded="${itemsMode}"`)); assert.equal(replace.includes('id="gallery-focus"'), itemsMode); assert.equal(replace.includes('aria-describedby="gallery_url-error"'), itemsMode); assert.ok(remove.includes(`aria-label="إزالة الصورة ${index + 1} من المعرض"`));
        if (mode === "default") { assert.ok(replace.includes(`>${replaceLabel}</button>`) && remove.includes('>×</button>')); assert.ok(markup.includes("absolute right-2 top-2") && !markup.includes("<svg")); }
        else {
          assert.ok(replace.includes(`aria-label="${replaceLabel}"`) && replace.includes(`title="${replaceLabel}"`));
          assert.ok(buttons.every(button => button.includes('type="button"') && button.includes("size-11 shrink-0 p-0") && button.includes("focus-visible:outline")));
          if (mode === "bare") { assert.ok(markup.includes('data-admin-media-gallery-actions="bare"')); assert.ok(buttons.every(button => button.includes('class="size-5.5 shrink-0"') && button.includes("border-transparent bg-transparent"))); assert.ok(replace.includes("text-[#D8B87A]") && remove.includes("text-red-400")); }
          else { assert.equal((markup.match(/data-admin-media-image-actions="true"/gu) ?? []).length, 1); assert.ok(markup.includes("absolute bottom-3 left-3 flex gap-2 rounded-2xl bg-[#080B10]/95 p-1")); assert.ok(buttons.every(button => button.includes('class="size-4.5 shrink-0"'))); assert.ok(replace.includes(ADMIN_CINEMATIC_GOLD_V1.action.secondary) && replace.includes('data-admin-action-presentation="cinematic"') && remove.includes("border-red-500/20 bg-red-500/10")); assert.ok(!replace.includes(ADMIN_CINEMATIC_GOLD_V1.action.primary), "Image replacement keeps the official secondary role rather than borrowing the primary submit role"); for (const [button, action] of [[replace, "restore"], [remove, "delete"]] as const) assert.ok(button.includes(renderToStaticMarkup(createElement(AdminDataGridActionIcon, { action, size: "md" })))); }
        }
      }
      const invoke = (value: ReactNode): void => {
        if (!isValidElement<Record<string, unknown>>(value)) return;
        if (value.type === MediaActions && isValidElement<Parameters<typeof MediaActions>[0]>(value)) { invoke(MediaActions(value.props)); return; }
        if (value.props["data-admin-media-gallery-action"] && typeof value.props.onClick === "function") value.props.onClick();
        for (const child of Children.toArray(value.props.children as ReactNode)) invoke(child);
      };
      for (const mode of ["default", "bare", "card"] as const) for (const allowReplace of [false, true]) for (const allowRemove of [false, true]) {
        calls.length = 0; const rendered = node(mode, allowReplace, allowRemove); invoke(rendered); assert.deepEqual(calls.sort(([a], [b]) => a.localeCompare(b)), [...(allowRemove ? [["remove", index]] : []), ...(allowReplace ? [["replace", index]] : [])]); assert.equal((html(rendered).match(/<button\b/gu) ?? []).length, Number(allowReplace) + Number(allowRemove));
      }
    }
    const metadataNodes: ts.FunctionDeclaration[] = [];
    const findMetadata = (node: ts.Node) => { if (ts.isFunctionDeclaration(node) && node.name?.text === "renderMetadataField") metadataNodes.push(node); ts.forEachChild(node, findMetadata); }; findMetadata(imageTree); assert.equal(metadataNodes.length, 1);
    const renderMetadata = new Function("React", "ADMIN_FORM", "adminFormLabelClassName", "adminFormFieldClassName", "adminFormTextareaClassName", ts.transpileModule(`function render({ metadataPresentation = "panel", showAlt = true, showCaption = true, rows = 2 }) { const altName = "gallery-alt", captionName = "gallery-caption", altValue = "A correct alt", captionValue = "A correct caption", altLabel = "Alt", captionLabel = "Caption", altId = "alt-focus", altPlaceholder = "", captionPlaceholder = "", altInvalid = false, altDescribedBy = undefined, metadataLabelClassName = undefined, altRows = rows, captionRows = rows, showAltCounter = true, showCaptionCounter = true; const altProjectionRef = { current: null }, captionProjectionRef = { current: null }; const setAltValue = () => {}, onAltValueChange = () => {}, onCaptionValueChange = () => {}; ${metadataNodes[0]!.getText(imageTree)} return <>{renderMetadataField("alt")}{renderMetadataField("caption")}</>; }`, { compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 } }).outputText + "\nreturn render;")({ createElement, Fragment }, ADMIN_FORM, adminFormLabelClassName, adminFormFieldClassName, adminFormTextareaClassName) as (context: Record<string, unknown>) => ReactNode;
    for (const metadataPresentation of ["panel", "gallery"] as const) for (const rows of [1, 2]) for (const showAlt of [false, true]) for (const showCaption of [false, true]) {
      const html = renderToStaticMarkup(createElement("div", null, renderMetadata({ metadataPresentation, showAlt, showCaption, rows })));
      for (const [name, value, visible] of [["gallery-alt", "A correct alt", showAlt], ["gallery-caption", "A correct caption", showCaption]] as const) { const controls = [...html.matchAll(/<input\b[^>]*>/gu), ...html.matchAll(/<textarea\b[^>]*>[\s\S]*?<\/textarea>/gu)].map(match => match[0]).filter(control => control.includes('name="' + name + '"')); assert.equal(controls.length, 1); assert.ok(controls[0]!.includes(value)); assert.equal(controls[0]!.includes('type="hidden"'), !visible); }
    }
    return true;
  })(),
);

check(
  "Gallery panel ports preserve hidden metadata, omitted defaults and atomic shared-handle reorder",
  (() => {
    const source = read("src/components/admin/media/AdminMediaGalleryField.tsx");
    const tree = ts.createSourceFile("AdminMediaGalleryField.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const nodes: ts.Node[] = [];
    function visit(node: ts.Node) { nodes.push(node); ts.forEachChild(node, visit); }
    visit(tree);
    const binding = (name: string) => nodes.find((node): node is ts.BindingElement => ts.isBindingElement(node) && node.name.getText(tree) === name);
    assert.equal(binding("presentation")?.initializer?.getText(tree), '"default"');
    assert.equal(binding("enableDragDrop")?.initializer?.getText(tree), "false");
    assert.equal(binding("desktopColumns")?.initializer?.getText(tree), 'density === "compact" ? 4 : 2',
      "Desktop density defaults stay two normal columns and four compact columns");
    const galleryGrid = nodes.find((node): node is ts.JsxOpeningElement => ts.isJsxOpeningElement(node)
      && node.tagName.getText(tree) === "div"
      && node.attributes.properties.some(property => ts.isJsxAttribute(property) && property.name.getText(tree) === "data-admin-media-gallery-density"));
    assert.ok(galleryGrid);
    const gridAttribute = galleryGrid.attributes.properties.find((node): node is ts.JsxAttribute => ts.isJsxAttribute(node) && node.name.getText(tree) === "className");
    assert.ok(gridAttribute?.initializer && ts.isJsxExpression(gridAttribute.initializer) && gridAttribute.initializer.expression);
    const renderGrid = new Function("return function ({ density = 'default', desktopColumns = density === 'compact' ? 4 : 2 } = {}) { return (" + gridAttribute.initializer.expression.getText(tree) + "); };")() as (options?: { density?: "default" | "compact"; desktopColumns?: 2 | 4 }) => string;
    const gridCases = [
      [{}, "grid gap-3 grid-cols-1 md:grid-cols-2"],
      [{ density: "default", desktopColumns: 4 }, "grid gap-3 grid-cols-1 md:grid-cols-2 xl:grid-cols-4"],
      [{ density: "compact" }, "grid gap-3 grid-cols-1 md:grid-cols-3 xl:grid-cols-4"],
      [{ density: "compact", desktopColumns: 2 }, "grid gap-3 grid-cols-1 md:grid-cols-3 xl:grid-cols-2"],
    ] as const;
    for (const [options, expected] of gridCases) assert.equal(renderGrid(options), expected,
      "Desktop-only Gallery column opt-in must preserve the selected Mobile and Tablet density");
    const mediaForm = ts.createSourceFile("MediaContentForm.tsx", read("src/components/admin/content/editors/media/MediaContentForm.tsx"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const formGalleries: ts.JsxSelfClosingElement[] = [];
    function findFormGalleries(node: ts.Node) {
      if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(mediaForm) === "AdminMediaGalleryField") formGalleries.push(node);
      ts.forEachChild(node, findFormGalleries);
    }
    findFormGalleries(mediaForm);
    assert.equal(formGalleries.length, 1);
    const adoptsDesktopFour = (node: ts.JsxSelfClosingElement, sourceFile: ts.SourceFile = mediaForm) => node.attributes.properties.some(property => ts.isJsxAttribute(property)
      && property.name.getText(sourceFile) === "desktopColumns" && property.initializer && ts.isJsxExpression(property.initializer)
      && property.initializer.expression?.getText(sourceFile) === "4");
    assert.ok(adoptsDesktopFour(formGalleries[0]!), "Only the existing Media Gallery consumer explicitly adopts four desktop columns");
    for (const wrong of ["2", "undefined"]) {
      const mutated = formGalleries[0]!.getText(mediaForm).replace("desktopColumns={4}", "desktopColumns={" + wrong + "}");
      const negative = ts.createSourceFile("MediaContentForm.tsx", mutated, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      const statement = negative.statements[0];
      assert.ok(statement && ts.isExpressionStatement(statement) && ts.isJsxSelfClosingElement(statement.expression));
      const wrongBinding = statement.expression.attributes.properties.find(property => ts.isJsxAttribute(property) && property.name.getText(negative) === "desktopColumns");
      assert.ok(wrongBinding && ts.isJsxAttribute(wrongBinding) && wrongBinding.initializer && ts.isJsxExpression(wrongBinding.initializer));
      assert.notEqual(wrongBinding.initializer.expression?.getText(negative), "4", "Desktop consumer adoption negatives cannot pass as four columns");
      assert.equal(adoptsDesktopFour(statement.expression, negative), false, "The same consumer adoption guard rejects an omitted or wrong desktop column binding");
    }
    for (const name of ["allowAdd", "allowReplace", "allowRemove", "allowReorder", "showAlt", "showCaption"]) {
      assert.equal(binding(name)?.initializer?.getText(tree), "true", name + " retains its omitted behavior");
    }
    const handles = nodes.filter((node): node is ts.JsxSelfClosingElement => ts.isJsxSelfClosingElement(node) && node.tagName.getText(tree) === "AdminDataGridReorderHandle");
    assert.equal(handles.length, 1);
    assert.ok(handles[0]!.getText(tree).includes("onMoveTo={(target) => moveItemTo(item.key, target)}"));
    assert.ok(source.includes('const reorderControls = allowReorder ? (') && source.includes('{enableDragDrop ? ('));
    assert.ok(!source.includes("fetch(") && !source.includes("saveContentForm") && !source.includes("onPointerMove"));
    assert.ok(source.includes('<AdminCard presentation="premium"') && !source.includes('<AdminFormGrid'));
    const item = nodes.find((node): node is ts.JsxSelfClosingElement => ts.isJsxSelfClosingElement(node) && node.tagName.getText(tree) === "AdminMediaImageField");
    assert.ok(item);
    for (const binding of ['showAlt={showAlt}', 'showCaption={showCaption}', 'altValue={item.alt}', 'captionValue={item.caption}', 'metadataPresentation={panel ? "panel" : "gallery"}', 'dimensionsPresentation={panel ? "disclosure" : "default"}']) assert.ok(item.getText(tree).includes(binding), "Gallery metadata/disclosure port " + binding);
    assert.equal(binding("dragFromImage")?.initializer?.getText(tree), "false");
    assert.ok(item.getText(tree).includes('previewSurfaceProps={allowReorder && enableDragDrop && dragFromImage ?'));
    assert.ok(source.includes('data-gallery-item-drop-target={dropTargetKey === item.key || undefined}'));
    const functions = ["isLocked", "moveItemTo", "moveItem", "startDrag", "dragOver", "dropOn", "endDrag"].map(name => {
      const node = nodes.find((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === name);
      assert.ok(node, name + " remains the Gallery state owner's actual callback");
      return node.getText(tree);
    }).join("\n");
    type Row = { key: string; url: string; alt: string; caption: string };
    type ReorderFixture = {
      moveItemTo: (key: string, target: number) => void;
      moveItem: (index: number, direction: -1 | 1) => void;
      startDrag: (event: unknown, key: string) => void;
      dragOver: (event: unknown) => void;
      dropOn: (event: unknown, key: string) => void;
      endDrag: () => void;
      read: () => { items: Row[]; signals: number; drag: string | null; visual: string | null };
    };
    const harness = [
      "function build({ items, allowReorder = true, enableDragDrop = false }) {",
      "const disabled = false; const galleryRef = { current: null };",
      "let signals = 0; const draggedItemKeyRef = { current: null }; let visual = null;",
      "const setDraggedItemKey = value => { visual = value; }; let dropTarget = null; const setDropTargetKey = value => { dropTarget = value; }; const Element = class {};",
      "const commitItems = update => { items = update(items); signals++; };",
      functions,
      "return { moveItemTo, moveItem, startDrag, dragOver, dropOn, endDrag,",
      "read: () => ({ items, signals, drag: draggedItemKeyRef.current, visual }) }; }",
    ].join("\n");
    const build = new Function(ts.transpileModule(harness, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText + "\nreturn build;")() as (context: Record<string, unknown>) => ReorderFixture;
    const original = ["a", "b", "c"].map(key => ({ key, url: "/" + key + ".webp", alt: "alt-" + key, caption: "caption-" + key }));
    const fixture = (options: Record<string, unknown> = {}) => build({ items: original.map(item => ({ ...item })), ...options });
    const event = () => ({
      prevented: 0, stopped: 0,
      dataTransfer: { effectAllowed: "", dropEffect: "", setData(type: string, value: string) { assert.equal(type, "text/plain"); assert.equal(value, "a"); } },
      preventDefault() { this.prevented++; }, stopPropagation() { this.stopped++; },
    });
    const tupleOrder = (value: ReorderFixture, keys: string[]) => assert.deepEqual(value.read().items, keys.map(key => original.find(item => item.key === key)), "URL, Alt, Caption and stable identity move together");
    const moved = fixture();
    moved.moveItemTo("a", 2); tupleOrder(moved, ["b", "c", "a"]); assert.equal(moved.read().signals, 1);
    moved.moveItemTo("a", 2); moved.moveItemTo("a", -1); moved.moveItemTo("missing", 1); moved.moveItemTo("a", 3);
    assert.equal(moved.read().signals, 1, "Bounds and unchanged order cannot emit structural dirty signals");
    moved.moveItem(2, -1); tupleOrder(moved, ["b", "a", "c"]); assert.equal(moved.read().signals, 2);
    const disabled = fixture({ allowReorder: false, enableDragDrop: true });
    disabled.moveItemTo("a", 2); disabled.moveItem(0, 1); const blocked = event(); disabled.startDrag(blocked, "a");
    disabled.dragOver(event()); disabled.dropOn(event(), "c"); tupleOrder(disabled, ["a", "b", "c"]);
    assert.equal(disabled.read().signals, 0); assert.equal(blocked.prevented, 1);
    const omitted = fixture(); const omittedStart = event(); omitted.startDrag(omittedStart, "a");
    assert.equal(omittedStart.prevented, 1); assert.equal(omitted.read().drag, null);
    const dragged = fixture({ enableDragDrop: true }); const start = event(); dragged.startDrag(start, "a");
    assert.equal(start.dataTransfer.effectAllowed, "move"); assert.equal(dragged.read().signals, 0);
    const over = event(); dragged.dragOver(over); assert.equal(over.prevented, 1); assert.equal(over.dataTransfer.dropEffect, "move");
    const drop = event(); dragged.dropOn(drop, "c"); tupleOrder(dragged, ["b", "c", "a"]);
    assert.equal(dragged.read().signals, 1); assert.equal(drop.stopped, 1); assert.equal(dragged.read().drag, null);
    const cancelled = fixture({ enableDragDrop: true }); cancelled.startDrag(event(), "a"); cancelled.endDrag();
    tupleOrder(cancelled, ["a", "b", "c"]); assert.equal(cancelled.read().signals, 0);
    const external = fixture({ enableDragDrop: true }); const externalDrop = event(); external.dragOver(externalDrop); external.dropOn(externalDrop, "c");
    tupleOrder(external, ["a", "b", "c"]); assert.equal(externalDrop.prevented, 0); assert.equal(external.read().signals, 0);
    return true;
  })(),
);

check(
  "image position, Gallery metadata and affected Intro textarea labels adopt current shared layout owners",
  (() => {
    const single = read("src/components/admin/page-blocks/editors/AboutIntroSingleImageModuleEditor.tsx");
    const intro = read("src/components/admin/page-blocks/editors/AboutIntroModuleEditor.tsx");
    const gallery = read("src/components/admin/media/AdminMediaGalleryField.tsx");
    return !single.includes('<AdminFormGrid columns={2}>') &&
      single.includes('<AdminCard presentation="premium"') &&
      single.includes('variant="card"') &&
      single.includes('adminChoiceButtonClassName(active, "", "compact")') &&
      !single.includes('presentation="control-cards"') &&
      single.includes('name="image_position" value={imagePosition}') &&
      hasNativeAdminFields(single, aboutIntroBeatFields()) &&
      !hasNativeAdminFields(single.replace("<AdminFormField label=", '<AdminFormField labelClassName="no-inset" label='), aboutIntroBeatFields()) &&
      !single.includes('className="block space-y-1.5"') &&
      !intro.includes('className="block space-y-1.5"') &&
      gallery.includes('altName={props.valueMode === "items" ? props.altName : undefined}') && gallery.includes('captionName={props.valueMode === "items" ? props.captionName : undefined}') && mediaOwner.includes('data-admin-media-image-metadata-field={kind}');
  })(),
);
check(
  "aligned field rows remain opt-in at AdminFormGrid and Featured preserves its existing inputs",
  (() => {
    const grid = read("src/components/admin/ui/AdminFormRuntime.tsx");
    const featured = read("src/components/admin/page-blocks/editors/ProjectsHubFeaturedModuleEditor.tsx");
    return grid.includes('presentation = "plain"') &&
      grid.includes('presentation === "aligned-fields"') &&
      grid.includes('[&>*]:grid-rows-subgrid') &&
      grid.includes('[&>*]:space-y-0') &&
      featured.includes('<AdminFormGrid columns={3}') &&
      !featured.includes('presentation="aligned-fields"') &&
      featured.includes('name="selection_mode"') &&
      featured.includes('name="limit"') && featured.includes('max={48}') &&
      featured.includes('name="autoplay_ms"') && featured.includes('step={500}') &&
      featured.includes('defaultValue={config.autoplayMs}');
  })(),
);


check(
  "Every Module Header uses its saved administrative name with the existing metadata fallback and public title bindings preserved",
  (() => {
    const registry = SLOT_MODULE_SLUG_METADATA["home-story"];
    for (const name of ["من نحن", "اسم جديد", "  اسم محفوظ  "]) {
      assert.equal(getModuleEditorHeaderMetadata("content", "home-story", name)?.titleAr, name.trim());
    }
    for (const name of ["", "  ", null, undefined]) {
      assert.equal(getModuleEditorHeaderMetadata("content", "home-story", name)?.titleAr, registry.labelAr);
    }
    assert.equal(getModuleEditorHeaderMetadata("content", "home-story", "من نحن")?.descriptionAr, registry.descriptionAr);
    for (const [slug, metadata] of Object.entries(SLOT_MODULE_SLUG_METADATA)) {
      for (const name of ["اسم خاص", "  اسم محفوظ  ", "اسم محدث"]) assert.equal(getModuleEditorHeaderMetadata("content", slug, name)?.titleAr, name.trim(), slug);
      for (const name of ["", "  ", null, undefined]) assert.equal(getModuleEditorHeaderMetadata("content", slug, name)?.titleAr, metadata.labelAr, slug);
    }
    const client = read("src/components/admin/page-blocks/ContentModuleEditClient.tsx");
    const page = read("src/app/admin/pages-blocks/blocks/content/[id]/page.tsx");
    const actions = read("src/app/admin/pages-blocks/blocks/content/actions.ts");
    return registry.editorTitleSource === "entity-name" && client.includes('entityName={block.name}') &&
      page.includes('from("content_block_templates")') && actions.includes('cleanText(formData.get("name"))');
  })(),
);
check(
  "Story description preserves inherited formatting inside the opt-in HTML editor and keeps short field controls",
  (() => {
    const intro = read("src/components/admin/page-blocks/editors/AboutIntroModuleEditor.tsx");
    const editor = read("src/components/admin/AdminRichTextEditor.tsx");
    return intro.includes('? { controlMode: "visibility-only" as const }') &&
      intro.includes('legacyHtmlFormatting={fullDescriptionEditor ?') &&
      intro.includes('boldName="eyebrow_bold" alignmentName="eyebrow_alignment"') &&
      intro.includes('boldName="title_bold" alignmentName="title_alignment"') &&
      editor.includes('storageFormat === "html" ? legacyHtmlFormatting : undefined') &&
      editor.includes('defaultAlignment: legacyAlignment ?? "right"') &&
      editor.includes('name={legacyFormatting.boldName} value={legacyBold ? "true" : "false"}') &&
      editor.includes('name={legacyFormatting.alignmentName} value={legacyFormatting.alignment}') &&
      editor.includes('if (!hasUserInteractedRef.current) return;') &&
      editor.includes('if (legacyFormatting) setAdoptedLegacySource(legacySource)');
  })(),
);
check(
  "Story image actions use standard accessible icon buttons and preserve the existing alt/reorder fields",
  (() => {
    const intro = read("src/components/admin/page-blocks/editors/AboutIntroModuleEditor.tsx");
    const action = read("src/components/admin/ui/AdminActionButton.tsx");
    return intro.includes('imageAlt: "النص البديل للصورة (Alt Text)"') &&
      intro.includes('title={fieldLabels.imageMain} icon={<StoryControlIcon icon="image" />}') && intro.includes('title={fieldLabels.imageSecondary} icon={<StoryControlIcon icon="image" />}') &&
      (intro.match(/onClick=\{swapHomeStoryImages\}/g)?.length === 2) &&
      intro.includes('altName="image_main_alt"') && intro.includes('altName="image_secondary_alt"') &&
      mediaOwner.includes('const selectedActions = cardPresentation ? (') &&
      mediaOwner.includes('<AdminActionButton {...remove} size="icon" variant="danger">') &&
      mediaOwner.includes('remove={allowRemove ? {') && mediaOwner.includes('onClick: removeValue') && mediaOwner.includes('else updateValue("");') &&
      mediaOwner.includes('"aria-label": focusTargetId ? label : replaceLabel') &&
      action.includes('...accessibleAttributes') && action.includes('size-11 shrink-0 p-0');
  })(),
);


check(
  "card Media actions share canonical glyphs, preserve default icon scale, and stay inside the preview as siblings",
  (() => {
    const grid = read("src/components/admin/ui/AdminDataGrid.tsx");
    return mediaOwner.includes('import { AdminDataGridActionIcon } from "../ui/AdminDataGrid"') &&
      mediaOwner.includes('<AdminDataGridActionIcon action="restore" size="md" />') &&
      mediaOwner.includes('<AdminDataGridActionIcon action="delete" size="md" />') &&
      !mediaOwner.includes("<svg") &&
      mediaOwner.includes('absolute bottom-3 left-3 flex gap-2 rounded-2xl bg-[#080B10]/95 p-1') &&
      mediaOwner.includes('data-admin-media-image-actions') &&
      mediaOwner.includes('min-h-20 min-w-[min(100%,8rem)] max-h-[min(40vh,24rem)]') &&
      (mediaOwner.match(/\{selectedActions\}/g)?.length === 1) &&
      mediaOwner.includes('</AdminMediaPreview>\n            {selectedActions}') &&
      grid.includes('size = "sm"') &&
      grid.includes('size === "md" ? "size-4.5 shrink-0" : ADMIN_DATA_GRID_RULES.actionIcon');
  })(),
);
check(
  "all existing action glyphs retain their default markup; the opt-in scale changes only the shared size class",
  (() => {
    const source = read("src/components/admin/ui/AdminDataGrid.tsx");
    const tree = ts.createSourceFile("AdminDataGrid.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const actionType = tree.statements.find((node): node is ts.TypeAliasDeclaration =>
      ts.isTypeAliasDeclaration(node) && node.name.text === "AdminDataGridAction");
    assert.ok(actionType && ts.isUnionTypeNode(actionType.type));
    const iconNode = tree.statements.find((node): node is ts.FunctionDeclaration =>
      ts.isFunctionDeclaration(node) && node.name?.text === "AdminDataGridActionIcon");
    const rules = tree.statements.flatMap(node => ts.isVariableStatement(node) ? [...node.declarationList.declarations] : [])
      .find(node => node.name.getText(tree) === "ADMIN_DATA_GRID_RULES");
    assert.ok(iconNode && rules?.initializer && ts.isAsExpression(rules.initializer) && ts.isObjectLiteralExpression(rules.initializer.expression));
    const iconRule = rules.initializer.expression.properties.find(node => ts.isPropertyAssignment(node) && node.name.getText(tree) === "actionIcon");
    assert.ok(iconRule && ts.isPropertyAssignment(iconRule) && ts.isStringLiteral(iconRule.initializer));
    // Execute the actual owner function with its real scale token; no JSX or paths are copied into QA.
    const compiled = ts.transpileModule(iconNode.getText(tree), {
      compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
    }).outputText;
    const ownerExports: Partial<typeof import("../src/components/admin/ui/AdminDataGrid.tsx")> = {};
    new Function("React", "exports", "ADMIN_DATA_GRID_RULES", compiled)({ createElement }, ownerExports, { actionIcon: iconRule.initializer.text });
    const AdminDataGridActionIcon = ownerExports.AdminDataGridActionIcon;
    assert.ok(AdminDataGridActionIcon);

    for (const member of actionType.type.types) {
      assert.ok(ts.isLiteralTypeNode(member) && ts.isStringLiteral(member.literal));
      const action: import("../src/components/admin/ui/AdminDataGrid.tsx").AdminDataGridAction =
        member.literal.text as import("../src/components/admin/ui/AdminDataGrid.tsx").AdminDataGridAction;
      for (const isCurrentlyHidden of [false, true]) for (const active of [false, true]) {
        const props = { action, isCurrentlyHidden, active };
        const normal = renderToStaticMarkup(createElement(AdminDataGridActionIcon, props));
        assert.ok(normal.includes('class="h-4 w-4 shrink-0"'));
        assert.equal(renderToStaticMarkup(createElement(AdminDataGridActionIcon, { ...props, size: "sm" })), normal);
        const medium = renderToStaticMarkup(createElement(AdminDataGridActionIcon, { ...props, size: "md" }));
        assert.equal(medium.replace('class="size-4.5 shrink-0"', 'class="h-4 w-4 shrink-0"'), normal);
        const large = renderToStaticMarkup(createElement(AdminDataGridActionIcon, { ...props, size: "lg" }));
        assert.equal(large.replace('class="size-5.5 shrink-0"', 'class="h-4 w-4 shrink-0"'), normal);
      }
    }
    return true;
  })(),
);

check(
  "Story CTA adopts compact shared choices and unframed link actions without changing headers, defaults or field ownership",
  (() => {
    const intro = read("src/components/admin/page-blocks/editors/AboutIntroModuleEditor.tsx");
    const field = read("src/components/admin/ui/AdminLinkField.tsx");
    const action = read("src/components/admin/ui/AdminActionButton.tsx");
    return intro.includes('const showCta = isHomeStory &&') &&
      intro.includes('actionPresentation={isHomeStory ? "bare" : "default"}') &&
      field.includes('actionPresentation = "default"') &&
      field.includes('import { AdminDataGridActionIcon } from "./AdminDataGrid"') &&
      field.includes('<AdminDataGridActionIcon action="copy-link" size="lg" />') &&
      field.includes('<AdminDataGridActionIcon action="delete" size="lg" />') &&
      field.includes('className="size-5"') &&
      action.includes('"gold-ghost": "border-transparent bg-transparent text-[#D8B87A] hover:bg-[#D8B87A]/10 hover:text-[#F2D99B]"') &&
      action.includes('"danger-ghost": "border-transparent bg-transparent text-red-400 hover:bg-red-500/10 hover:text-red-300"') &&
      action.includes('variant = "dark"') && action.includes('size = "default"') &&
      action.includes('"size-11 shrink-0 p-0"') &&
      intro.includes('<AdminFormControlHeader presentation="leading-icon" title={label} description={description} icon={<StoryControlIcon icon={illustration} />} />') &&
      intro.includes('label={<AdminFormControlHeader presentation="leading-icon" title="فتح الرابط" description="حدد كيف يتم فتح الرابط." icon={<StoryControlIcon icon="link" />} />}');
  })(),
);
check(
  "Story closure adopts shared control headers and 22px unframed link actions without changing registry-owned text or other defaults",
  (() => {
    const intro = read("src/components/admin/page-blocks/editors/AboutIntroModuleEditor.tsx");
    const link = read("src/components/admin/ui/AdminLinkField.tsx");
    const tabs = read("src/components/admin/ui/AdminModuleTabs.tsx");
    const clientTree = ts.createSourceFile("ContentModuleEditClient.tsx", contentEditClient, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    let storyTabs: ts.ConditionalExpression | undefined;
    let searchTabsSource = "";
    const existingTabSources = new Map<string, string>();
    const visit = (node: ts.Node) => {
      if (ts.isVariableDeclaration(node) && node.name.getText(clientTree) === "homeStoryTabs" && node.initializer && ts.isConditionalExpression(node.initializer)) storyTabs = node.initializer;
      if (ts.isVariableDeclaration(node) && node.name.getText(clientTree) === "searchPlatformTabs") searchTabsSource = node.getText(clientTree);
      if (ts.isVariableDeclaration(node) && ["aboutIntroTabs", "homeTrustTabs", "homeContactTabs"].includes(node.name.getText(clientTree))) existingTabSources.set(node.name.getText(clientTree), node.getText(clientTree));
      ts.forEachChild(node, visit);
    };
    visit(clientTree);
    assert.ok(storyTabs && ts.isArrayLiteralExpression(storyTabs.whenTrue));
    const adopted: string[] = [];
    for (const tab of storyTabs.whenTrue.elements) {
      if (!ts.isObjectLiteralExpression(tab)) continue;
      const fields = Object.fromEntries(tab.properties.filter(ts.isPropertyAssignment).map(p => [p.name.getText(clientTree), p.initializer]));
      if (!fields.sectionHeaderPresentation) continue;
      const value = ts.isAsExpression(fields.sectionHeaderPresentation) ? fields.sectionHeaderPresentation.expression : fields.sectionHeaderPresentation;
      assert.ok(ts.isStringLiteral(fields.id) && ts.isStringLiteral(value));
      assert.equal(value.text, "control");
      adopted.push(fields.id.text);
    }
    assert.deepEqual(adopted, ["images", "cta", "pages"]);
    // Search adds its own headers; the existing adopters retain their coverage.
    assert.ok(searchTabsSource, "Search adopts headers in its own tab composition");
    assert.equal((searchTabsSource.match(/sectionHeaderPresentation: "control"/g) ?? []).length, 2);
    for (const [name, expected] of [["aboutIntroTabs", 2], ["homeTrustTabs", 1], ["homeContactTabs", 3]] as const) {
      assert.equal((existingTabSources.get(name)?.match(/sectionHeaderPresentation: "control"/g) ?? []).length, expected, `${name} retains its existing header adoption independent of new Content families`);
    }
    for (const [id, title] of [["images", "صور قسم القصة"], ["cta", "زر قسم القصة"]]) assert.equal(getModuleEditorSectionMetadata("content", id, "home-story")?.sectionHeadingAr, title);
    assert.equal(getModuleEditorSectionMetadata("content", "text", "home-story")?.sectionHeadingAr, null);
    return intro.includes('imageMain: "الصورة الرئيسية"') && intro.includes('imageSecondary: "الصورة الثانوية"') &&
      !intro.includes('icon={1}') && !intro.includes('icon={2}') &&
      intro.includes('<AdminFormControlHeader presentation="leading-icon" title={fieldLabels.imageMain} icon={<StoryControlIcon icon="image" />} />') &&
      intro.includes('<AdminFormControlHeader presentation="leading-icon" title={fieldLabels.imageSecondary} icon={<StoryControlIcon icon="image" />} />') &&
      (intro.match(/onClick=\{swapHomeStoryImages\}/g) ?? []).length === 2 &&
      assertCanonicalControlHeaderOwnership(tabs, read("src/components/admin/ui/AdminForm.tsx")) &&
      tabs.includes('title={<span role="heading" aria-level={2}>{tab.sectionHeading}</span>}') &&
      tabs.includes('description={tab.sectionDescription}') && tabs.includes('icon={<AdminModuleTabIcon name={tab.icon ?? "section"} />}') &&
      tabs.includes('presentation="leading-icon"') && !tabs.includes('<h2 className=') &&
      link.includes('data-admin-link-actions="" className="inline-flex shrink-0 items-center gap-1"') &&
      link.includes(') : linkActions}') && link.includes('actionPresentation = "default"');
  })(),
);
check(
  "ControlHeader retains its canonical local owner, public reexport and native identity payload with effective source negatives",
  await (async () => {
    const tabs = read("src/components/admin/ui/AdminModuleTabs.tsx"), form = read("src/components/admin/ui/AdminForm.tsx");
    assertCanonicalControlHeaderOwnership(tabs, form);
    const owner = await jiti.import<typeof import("../src/components/admin/ui/AdminModuleTabs.tsx")>("../src/components/admin/ui/AdminModuleTabs.tsx");
    const publicTree = pageCompositionAst(form).tree;
    const publicExport = publicTree.statements.find((node): node is ts.ExportDeclaration => ts.isExportDeclaration(node) && !!node.exportClause && ts.isNamedExports(node.exportClause) && node.exportClause.elements.some(element => element.name.text === "AdminFormControlHeader"))!;
    const compatibility: Partial<typeof import("../src/components/admin/ui/AdminForm.tsx")> = {};
    new Function("require", "exports", ts.transpileModule(publicExport.getText(publicTree), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText)((specifier: string) => { assert.equal(specifier, "./AdminModuleTabs"); return owner; }, compatibility);
    assert.equal(compatibility.AdminFormControlHeader, owner.AdminFormControlHeader, "Existing consumers resolve the same runtime function through AdminForm");
    const native = createElement("input", { name: "original_control_header", defaultValue: "same-payload", onChange: () => undefined });
    for (const presentation of [undefined, "default", "leading-icon", "compact-inline"] as const) {
      const props = { title: native, description: "Original description", icon: createElement("svg", { "data-original-header-icon": "" }), presentation };
      const html = renderToStaticMarkup(createElement(owner.AdminFormControlHeader, props));
      assert.equal(renderToStaticMarkup(createElement(compatibility.AdminFormControlHeader, props)), html);
      assert.ok(html.includes(renderToStaticMarkup(native)) && html.includes("Original description"));
      assert.equal((html.match(/data-original-header-icon=""/gu) ?? []).length, 1);
    }
    const replace = (input: string, before: string, after: string) => { assert.equal(input.split(before).length, 2, "Each source mutation targets one actual owner binding"); return input.replace(before, after); };
    const identityAst = pageCompositionAst(tabs), identitySource = identityAst.owned("AdminFormControlHeader")[0]!.getText(identityAst.tree);
    const mutants: [string, string, string][] = [
      ["reverse import", replace(tabs, "export function AdminFormControlHeader", 'import { AdminFormControlHeader } from "./AdminForm";\nfunction DisconnectedControlHeader'), form],
      ["private local owner", replace(tabs, "export function AdminFormControlHeader", "function AdminFormControlHeader"), form],
      ["missing public reexport", tabs, replace(form, 'export { AdminFormControlHeader } from "./AdminModuleTabs";', "")],
      ["foreign public reexport", tabs, replace(form, 'export { AdminFormControlHeader } from "./AdminModuleTabs";', 'export { AdminFormControlHeader } from "./ForeignHeader";')],
      ["wrong public identity", tabs, replace(form, 'export { AdminFormControlHeader } from "./AdminModuleTabs";', 'export { AdminModuleSectionHeader as AdminFormControlHeader } from "./AdminModuleTabs";')],
      ["type-only reexport", tabs, replace(form, 'export { AdminFormControlHeader } from "./AdminModuleTabs";', 'export type { AdminFormControlHeader } from "./AdminModuleTabs";')],
      ["copied compatibility owner", tabs, `${form}\nfunction AdminFormControlHeader() { return null; }`],
      ["shadowed runtime owner", replace(tabs, "  const standalone = tab.standalone", "  const { AdminFormControlHeader } = substituteOwner;\n  const standalone = tab.standalone"), form],
      ["inactive identity", replace(tabs, identitySource, `{false && ${identitySource}}`), form],
      ["lost native title", replace(tabs, 'title={<span role="heading" aria-level={2}>{tab.sectionHeading}</span>}', 'title={<span role="heading" aria-level={2}>Substitute</span>}'), form],
      ["lost description", replace(tabs, 'description={tab.sectionDescription}', 'description={null}'), form],
      ["lost icon owner", replace(tabs, 'icon={<AdminModuleTabIcon name={tab.icon ?? "section"} />}', 'icon={null}'), form],
      ["lost identity presentation", replace(tabs, identitySource, identitySource.replace('presentation="leading-icon"', 'presentation="default"')), form],
      ["overriding payload spread", replace(tabs, identitySource, identitySource.replace("<AdminFormControlHeader", "<AdminFormControlHeader {...foreignPayload}")), form],
      ["duplicate native title", replace(tabs, 'description={tab.sectionDescription}', 'description={tab.sectionDescription} title="Foreign title"'), form],
    ];
    for (const [name, candidateTabs, candidateForm] of mutants) {
      for (const candidate of [candidateTabs, candidateForm]) assert.equal(ts.transpileModule(candidate, { reportDiagnostics: true, compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).diagnostics?.length ?? 0, 0, `${name} is a syntax-valid source mutation`);
      assert.throws(() => assertCanonicalControlHeaderOwnership(candidateTabs, candidateForm), `${name} must fail the canonical ownership contract`);
      check(`ControlHeader ownership rejects ${name}`, true);
    }
    return true;
  })(),
);
check(
  "the opt-in Accordion panel renders canonical section chrome while preserving native disclosure and mounted content",
  await (async () => {
    const [{ default: Accordion }, styles] = await Promise.all([
      jiti.import<typeof import("../src/components/admin/ui/AdminSingleOpenAccordion.tsx")>("../src/components/admin/ui/AdminSingleOpenAccordion.tsx"),
      jiti.import<typeof import("../src/lib/admin/admin-ui-styles.ts")>("../src/lib/admin/admin-ui-styles.ts"),
    ]);
    const items = ["search", "social", "analysis"].map((id, index) => ({
      id, label: `عنوان ${id}`, description: `وصف ${id}`, icon: index === 0 ? "seo" as const : index === 1 ? "media" as const : "statistics" as const,
      content: createElement("input", { name: `original_${id}`, defaultValue: `value_${id}` }),
    }));
    const props = { items, defaultOpenId: "social", ariaLabel: "المعاينات", className: "existing-composition" };
    type Element = ts.JsxElement | ts.JsxSelfClosingElement;
    const inspect = (html: string, openId: string, panel: boolean, expectedItems: readonly { id: string; description?: ReactNode }[] = items) => {
      const tree = ts.createSourceFile("accordion.tsx", html, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      const elements: Element[] = [];
      const visit = (node: ts.Node) => { if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) elements.push(node); ts.forEachChild(node, visit); };
      visit(tree);
      const opening = (node: Element) => ts.isJsxElement(node) ? node.openingElement : node;
      const tag = (node: Element) => opening(node).tagName.getText(tree);
      const value = (node: Element, name: string) => {
        const attr = opening(node).attributes.properties.find((entry): entry is ts.JsxAttribute => ts.isJsxAttribute(entry) && entry.name.getText(tree) === name)?.initializer;
        return attr && ts.isStringLiteral(attr) ? attr.text : undefined;
      };
      const within = (parent: ts.Node, child: ts.Node) => parent.pos <= child.pos && child.end <= parent.end;
      const root = elements.find(node => value(node, "data-admin-single-open-accordion") !== undefined);
      assert.ok(root);
      assert.equal(value(root, "dir"), "rtl");
      assert.equal(value(root, "data-admin-single-open-accordion-active"), openId);
      assert.equal(value(root, "data-admin-single-open-accordion-presentation"), panel ? "panel" : undefined);
      assert.equal(value(root, "class"), `${panel ? "space-y-4" : "overflow-hidden rounded-2xl border border-white/10 bg-black/20"} existing-composition`);
      const sections = elements.filter(node => value(node, "data-admin-accordion-item") !== undefined);
      assert.equal(sections.length, expectedItems.length);
      for (const [index, section] of sections.entries()) {
        const item = expectedItems[index];
        assert.equal(value(section, "class"), panel ? `relative ${styles.ADMIN_CARD_PREMIUM_SURFACE_CLASS_NAME} overflow-hidden` : index > 0 ? "border-t border-white/10" : undefined);
        const trigger = elements.find(node => within(section, node) && value(node, "aria-expanded") !== undefined);
        const body = elements.find(node => within(section, node) && value(node, "data-admin-accordion-panel") === item.id);
        assert.ok(trigger && body);
        assert.equal(tag(trigger), "button");
        assert.equal(tag(trigger.parent as Element), "h3");
        assert.equal(value(trigger, "type"), "button");
        assert.equal(value(trigger, "aria-expanded"), String(item.id === openId));
        assert.equal(value(trigger, "aria-controls"), value(body, "id"));
        assert.equal(value(body, "aria-labelledby"), value(trigger, "id"));
        assert.equal(value(body, "role"), "region");
        assert.equal(value(body, "hidden"), item.id === openId ? undefined : "");
        assert.equal(value(body, "class"), panel ? "p-3" : "border-t border-white/10 p-4");
        assert.ok(value(trigger, "class")?.includes("focus-visible:ring-[#D8B87A]/70"));
        assert.equal(elements.some(node => within(trigger, node) && tag(node) === "header"), false, "Native disclosure triggers cannot contain section Header elements");
        const accents = elements.filter(node => within(trigger, node) && value(node, "data-admin-tab-section-accent") !== undefined);
        const identities = elements.filter(node => within(trigger, node) && value(node, "data-admin-form-control-header") !== undefined);
        assert.equal(accents.length, panel ? 1 : 0);
        assert.equal(identities.length, panel ? 1 : 0);
        if (panel) {
          assert.equal(value(trigger, "class"), `relative flex w-full min-w-0 flex-nowrap items-center justify-between gap-3 ${styles.ADMIN_PREMIUM_SECTION_HEADER_CHROME_CLASS_NAME} ${styles.ADMIN_PREMIUM_HEADER_CHARCOAL_SURFACE_CLASS_NAME} cursor-pointer text-start transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#D8B87A]/70 hover:text-[#F2D99B]`, "The disclosure owns a flush natural-height row, without static Header margins or fixed height");
          assert.equal(value(accents[0], "class"), styles.ADMIN_PREMIUM_SECTION_HEADER_ACCENT_CLASS_NAME);
          assert.equal(value(accents[0], "aria-hidden"), "true");
          assert.equal(value(identities[0], "data-admin-form-control-presentation"), "leading-icon");
          assert.equal(value(identities[0].parent as Element, "class"), "min-w-0 flex-1", "The identity shrinks and wraps within the row while the arrow stays alongside it");
          assert.equal(elements.filter(node => within(identities[0], node) && value(node, "class") === "text-xs leading-5 text-white/55").length, item.description ? 1 : 0, "Missing descriptions reserve no empty line");
          const arrows = elements.filter(node => node.parent === trigger && tag(node) === "svg");
          assert.equal(arrows.length, 1, "One unchanged chevron remains a direct row sibling of the identity");
          assert.equal(value(arrows[0], "class"), `size-4 shrink-0 transition ${item.id === openId ? "rotate-180 text-[#D8B87A]" : "text-white/42"}`);
        }
        assert.equal(elements.filter(node => within(body, node) && value(node, "name") === `original_${item.id}`).length, 1, "Closed content remains mounted with its original native value");
      }
    };
    const normal = renderToStaticMarkup(createElement(Accordion, props));
    assert.equal(normal, renderToStaticMarkup(createElement(Accordion, { ...props, presentation: "default" })));
    const panel = renderToStaticMarkup(createElement(Accordion, { ...props, presentation: "panel" }));
    inspect(normal, "social", false);
    inspect(panel, "social", true);
    inspect(renderToStaticMarkup(createElement(Accordion, { ...props, presentation: "panel", defaultOpenId: "missing" })), "search", true);
    const mixedDescriptions = items.map(item => ({ ...item, description: item.id === "social" ? item.description : undefined }));
    inspect(renderToStaticMarkup(createElement(Accordion, { ...props, items: mixedDescriptions, presentation: "panel" })), "social", true, mixedDescriptions);
    assert.deepEqual(panel.match(/<input\b[^>]*>/gu), normal.match(/<input\b[^>]*>/gu), "Presentation retains every original named input and value");
    for (const changed of [
      panel.replace('data-admin-tab-section-accent="premium"', 'data-missing-accent="premium"'),
      panel.replace(styles.ADMIN_PREMIUM_SECTION_HEADER_CHROME_CLASS_NAME, "parallel-header"),
      panel.replace('aria-expanded="false"', 'aria-expanded="true"'),
      panel.replace(' hidden=""', ""),
      panel.replace("relative flex w-full", "relative mb-3 flex w-full"),
      panel.replace("flex-nowrap", "flex-wrap"),
      panel.replace('class="min-w-0 flex-1"', 'class="min-w-0 flex-auto"'),
      panel.replace("relative flex w-full", "relative h-24 flex w-full"),
      panel.replace(`${styles.ADMIN_CARD_PREMIUM_SURFACE_CLASS_NAME} overflow-hidden`, `${styles.ADMIN_CARD_PREMIUM_SURFACE_CLASS_NAME} p-3 overflow-hidden`),
    ]) assert.ok(changed !== panel && rejects(() => inspect(changed, "social", true)), "Accordion SSR rejects lost canonical chrome or disclosure semantics");
    return true;
  })(),
);

check(
  "compact choice density changes only geometry and preserves selection, focus, disabled states and default classes",
  (() => {
    const source = read("src/lib/admin/admin-ui-styles.ts");
    const tree = ts.createSourceFile("admin-ui-styles.ts", source, ts.ScriptTarget.Latest, true);
    const node = tree.statements.find((entry): entry is ts.FunctionDeclaration =>
      ts.isFunctionDeclaration(entry) && entry.name?.text === "adminChoiceButtonClassName");
    assert.ok(node);
    const compiled = ts.transpileModule(node.getText(tree), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
    const ownerExports: Partial<typeof import("../src/lib/admin/admin-ui-styles.ts")> = {};
    new Function("exports", compiled)(ownerExports);
    const choice = ownerExports.adminChoiceButtonClassName;
    assert.ok(choice);
    for (const selected of [false, true]) for (const extra of ["", "test-extra"]) {
      const normal = choice(selected, extra), compact = choice(selected, extra, "compact");
      assert.equal(choice(selected, extra, "default"), normal);
      assert.equal(compact.replace("min-h-9", "min-h-11").replace("rounded-[10px]", "rounded-2xl").replace("px-3 py-1.5", "px-4 py-2"), normal);
      assert.ok(normal.includes("min-h-11") && !normal.includes("min-h-9"));
      assert.ok(compact.includes("min-h-9") && !compact.includes("min-h-11"));
      for (const classes of [normal, compact]) {
        for (const token of ["text-sm", "focus-visible:outline-2", "disabled:cursor-not-allowed", "disabled:opacity-45"]) assert.ok(classes.includes(token));
        assert.ok(classes.includes(selected ? "border-[#D8B87A]" : "hover:border-[#D8B87A]/30"));
      }
    }
    return true;
  })(),
);

check(
  "all Section Header aliases inherit unified Charcoal chrome while structural geometry, native summaries and one shared identity remain intact",
  await verifyUnifiedSectionHeaderDefaults(),
);

check(
  "control headers opt into a single leading icon and gold divider while preserving default presentation and scale",
  (() => {
    const source = read("src/components/admin/ui/AdminModuleTabs.tsx");
    const tree = ts.createSourceFile("AdminModuleTabs.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const node = tree.statements.find((entry): entry is ts.FunctionDeclaration =>
      ts.isFunctionDeclaration(entry) && entry.name?.text === "AdminFormControlHeader");
    assert.ok(node);
    const compiled = ts.transpileModule(node.getText(tree), {
      compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
    }).outputText;
    const ownerExports: Partial<typeof import("../src/components/admin/ui/AdminForm.tsx")> = {};
    new Function("React", "exports", compiled)({ createElement }, ownerExports);
    const Header = ownerExports.AdminFormControlHeader;
    assert.ok(Header);
    for (const description of [undefined, "Header description"]) for (const icon of [undefined, createElement("svg", { "data-original-glyph": "" }), 1]) {
      const props = { title: "Header title", description, icon };
      const normal = renderToStaticMarkup(createElement(Header, props));
      assert.equal(renderToStaticMarkup(createElement(Header, { ...props, presentation: "default" })), normal);
      assert.ok(normal.startsWith('<span data-admin-form-control-header="" class="flex min-w-0 items-start justify-between gap-3">'));
      assert.ok(!normal.includes("data-admin-form-control-presentation") && !normal.includes("via-[#D8B87A]/45"));
      if (icon) {
        assert.ok(normal.indexOf("Header title") < normal.indexOf('aria-hidden="true"'));
        assert.ok(normal.includes('border-white/10 bg-white/[0.045] text-white/85 [&amp;&gt;svg]:size-5'));
      }
      const leading = renderToStaticMarkup(createElement(Header, { ...props, presentation: "leading-icon" }));
      assert.ok(leading.includes('data-admin-form-control-presentation="leading-icon"'));
      assert.equal((leading.match(/data-original-glyph/g) ?? []).length, typeof icon === "object" ? 1 : 0);
      assert.equal(leading.split("via-[#D8B87A]/45").length - 1, icon ? 1 : 0);
      if (icon) assert.ok(leading.indexOf('aria-hidden="true"') < leading.indexOf("via-[#D8B87A]/45") && leading.indexOf("via-[#D8B87A]/45") < leading.indexOf("Header title"));
      for (const markup of [normal, leading]) {
        assert.ok(markup.includes('class="text-sm font-semibold text-white">Header title'));
        if (description) assert.ok(markup.includes('class="text-xs leading-5 text-white/55">Header description'));
      }
    }
    return true;
  })(),
);

check(
  "premium setting groups compose the real shared surface, header and native control owners without duplicate chrome or field drift",
  await (async () => {
    const [{ default: Card }, { AdminFormControlHeader: Header }, { AdminFormGrid: Grid }, { default: Select }, { default: Checkbox }, { default: Switch }, styles] = await Promise.all([
      jiti.import<typeof import("../src/components/admin/ui/AdminCard.tsx")>("../src/components/admin/ui/AdminCard.tsx"),
      jiti.import<typeof import("../src/components/admin/ui/AdminForm.tsx")>("../src/components/admin/ui/AdminForm.tsx"),
      jiti.import<typeof import("../src/components/admin/ui/AdminFormRuntime.tsx")>("../src/components/admin/ui/AdminFormRuntime.tsx"),
      jiti.import<typeof import("../src/components/admin/ui/AdminFormListboxSelect.tsx")>("../src/components/admin/ui/AdminFormListboxSelect.tsx"),
      jiti.import<typeof import("../src/components/admin/ui/AdminCheckbox.tsx")>("../src/components/admin/ui/AdminCheckbox.tsx"),
      jiti.import<typeof import("../src/components/admin/ui/AdminFormSwitch.tsx")>("../src/components/admin/ui/AdminFormSwitch.tsx"),
      jiti.import<typeof import("../src/lib/admin/admin-ui-styles.ts")>("../src/lib/admin/admin-ui-styles.ts"),
    ]);
    const selectProps = {
      id: "composition-scope", name: "composition_scope", defaultValue: "all", sizing: "full" as const,
      options: [{ value: "all", label: "كل الخيارات" }, { value: "selected", label: "اختيارات محددة" }],
    };
    const checkboxProps = { name: "composition_choices", label: "الخيار الأول", value: "first", defaultChecked: true };
    const switchProps = { name: "composition_enabled", defaultChecked: true, uncheckedValue: "false", value: "true" };
    const selectHeader = createElement(Header, { title: "نطاق الإعداد", description: "اختر نطاقًا.", presentation: "leading-icon", icon: createElement("svg", { "data-composition-icon": "" }) });
    const choicesHeader = createElement(Header, { title: createElement("span", { id: "composition-choices-title" }, "خيارات المجموعة"), description: "يمكن تحديد أكثر من خيار.", presentation: "leading-icon" });
    const switchHeader = createElement(Header, { title: "إظهار المجموعة", description: createElement("span", { id: "composition-switch-description", "aria-hidden": true }, "تحكم في ظهور المجموعة."), presentation: "leading-icon" });
    const cardProps = { presentation: "premium", className: "h-full p-3", children: null } satisfies Parameters<typeof Card>[0];
    const gridProps = { columns: 3, children: null } satisfies Parameters<typeof Grid>[0];
    const groups = [
      createElement(Card, { ...cardProps, key: "scope" }, createElement(Select, { ...selectProps, label: selectHeader })),
      createElement(Card, { ...cardProps, key: "choices" }, createElement("fieldset", { "aria-labelledby": "composition-choices-title" }, choicesHeader, createElement(Grid, { ...gridProps, columns: 2 }, [
        createElement("label", { key: "first" }, createElement(Checkbox, checkboxProps), "الخيار الأول"),
        createElement("label", { key: "second" }, createElement(Checkbox, { ...checkboxProps, label: "الخيار الثاني", value: "second", defaultChecked: false }), "الخيار الثاني"),
      ]))),
      createElement(Card, { ...cardProps, key: "visibility" }, createElement(Switch, { ...switchProps, embedded: true, label: switchHeader, describedBy: "composition-switch-description" })),
    ];
    const html = renderToStaticMarkup(createElement("form", { dir: "rtl" }, createElement(Grid, gridProps, groups)));
    assert.equal((html.match(/<section\b/gu) ?? []).length, 3, "Each functional group has one premium surface, not a nested replacement surface");
    assert.equal(html.split(styles.ADMIN_CARD_PREMIUM_SURFACE_CLASS_NAME).length - 1, 3);
    assert.equal((html.match(/data-admin-form-control-header=""/gu) ?? []).length, 3, "Exactly one shared header labels each group");
    for (const title of ["نطاق الإعداد", "خيارات المجموعة", "إظهار المجموعة"]) assert.equal(html.split(title).length - 1, 1);
    assert.equal((html.match(/data-composition-icon=""/gu) ?? []).length, 1, "Optional decoration remains optional and is not duplicated");
    assert.equal((html.match(/data-admin-form-grid="plain"/gu) ?? []).length, 2, "A grouped choice may use the same nested grid owner");
    assert.ok(html.includes("grid-cols-1 md:grid-cols-2 xl:grid-cols-3") && html.includes('dir="rtl"'));
    assert.ok(html.includes('aria-labelledby="composition-scope-label"') && html.includes('id="composition-scope-label"'));
    assert.ok(html.includes('aria-labelledby="composition-choices-title"') && html.includes('id="composition-choices-title"'));
    assert.ok(html.includes('aria-describedby="composition-switch-description"') && html.includes('id="composition-switch-description"'));
    assert.ok(html.includes('data-admin-form-switch-surface="embedded"') && !html.includes('data-admin-form-switch-surface="compact"'));
    assert.equal((html.match(/<label\b/gu) ?? []).length, 3, "Only the two checkbox labels and the native switch label are rendered");
    const nativeSelect = html.match(/<select\b[^>]*>[\s\S]*?<\/select>/u)?.[0];
    assert.ok(nativeSelect?.includes('name="composition_scope"') && nativeSelect.includes('value="all" selected=""'));
    const selectAlone = renderToStaticMarkup(createElement(Select, { ...selectProps, label: "نطاق الإعداد" }));
    assert.equal(nativeSelect, selectAlone.match(/<select\b[^>]*>[\s\S]*?<\/select>/u)?.[0], "Premium headers cannot change the original native Select payload");
    const inputs = Array.from(html.matchAll(/<input\b[^>]*>/gu), match => match[0]);
    assert.equal(inputs.length, 4, "Two choices plus the original switch fallback/checkbox remain the complete input set");
    const standaloneCheckbox = renderToStaticMarkup(createElement(Checkbox, checkboxProps)).match(/<input\b[^>]*>/u)?.[0];
    assert.equal(inputs[0], standaloneCheckbox, "Grouping does not change Checkbox scale, name, selected value or semantics");
    assert.ok(inputs[1].includes('value="second"') && !inputs[1].includes('checked=""'));
    assert.ok(inputs[2].includes('type="hidden"') && inputs[2].includes('name="composition_enabled"') && inputs[2].includes('value="false"'));
    assert.ok(inputs[3].includes('role="switch"') && inputs[3].includes('name="composition_enabled"') && inputs[3].includes('value="true"') && inputs[3].includes('checked=""'));
    assert.equal(html.split('class="relative inline-flex h-5 w-9 shrink-0"').length - 1, 1, "The containing card never enlarges the shared switch track");
    assert.equal(html.includes('grid-cols-['), false, "The composition adds no private column geometry");
    return true;
  })(),
);

check(
  "Story and About text/image cards share one canonical presentation while specialized editor and media contracts remain intact",
  (() => {
    const intro = read("src/components/admin/page-blocks/editors/AboutIntroModuleEditor.tsx");
    const storyImages = intro.split('{isHomeStory ? (')[1]?.split(') : (')[0] ?? "";
    const editor = read("src/components/admin/AdminRichTextEditor.tsx");
    return !intro.includes('presentation?: "default" | "premium"') &&
      !intro.includes('presentation === "premium"') &&
      pageCompositionAst(intro).owned("ModuleEditorVisibilityAlignRow").length === 4 &&
      intro.includes('toolbarMode={fullDescriptionEditor ? "full" : "none"}') &&
      intro.includes('minHeight={fullDescriptionEditor ? undefined : 72}') &&
      intro.includes('enableArticleStructure={fullDescriptionEditor}') &&
      intro.includes('enableTextAlign={fullDescriptionEditor}') &&
      intro.includes('showLabel={!fullDescriptionEditor}') &&
      (storyImages.match(/variant="card"/g)?.length === 2) &&
      storyImages.includes('<AdminFormGrid columns={2}>') &&
      (storyImages.match(/<AdminCard presentation="premium"/g)?.length === 2) &&
      editor.includes('storageFormat = "html"') && editor.includes('showLabel = true') &&
      !presentation.includes('presentation = "card"') &&
      !presentation.includes('if (presentation === "premium")') &&
      presentation.includes('<AdminFormControlHeader title={label} description={description} icon={icon} presentation="compact-inline" />');
  })(),
);
check(
  "Story rich HTML adopts canonical heading semantics and paragraph alignment without altering renderer defaults",
  (() => {
    const story = read("src/components/home/HomeStorySection.tsx");
    const renderer = read("src/components/content/RichTextContent.tsx");
    return story.includes('mode="rich"') && story.includes('demoteHeadings') &&
      story.includes('pageBlockTextAlignClass(descriptionFormat.alignment, "container")') &&
      story.includes('article-rich-text') &&
      renderer.includes('demoteHeadings = false') &&
      renderer.includes('demoteHeadings ? demoteArticleHeadingHierarchy(html) : html') &&
      renderer.includes('const html = renderRichTextHtml(raw)');
  })(),
);

check(
  "Story page visibility and all registered consumers inherit the unified assignment/grid/header owners with one live selection",
  (() => {
    assert.ok(pageCompositionAst(contentEditClient).owned("ModuleEditorPagesTab").every(node => pageCompositionAst(contentEditClient).attr(node, "presentation") === undefined));
    assert.ok(!assignmentField.includes('presentation = "default"') && !assignmentField.includes('presentation?: "default" | "premium"'));
    for (const owner of ["AdminFormGrid", "AdminCard", "AdminFormControlHeader", "AdminToneBadge", "AdminCheckbox", "AdminModuleTabIcon"]) assert.ok(assignmentField.includes(owner));
    assert.ok(assignmentField.includes('<AdminFormGrid columns={2}>'));
    assert.ok(assignmentField.includes('group.pages.filter((page) => selectedSet.has(page.id)).length'));
    assert.equal((assignmentField.match(/useState</g) ?? []).length, 1, "Counts must derive from selection, not a second state");
    assert.ok(assignmentField.includes('checked={selectedSet.has(page.id)}'));
    assert.ok(!assignmentField.includes('defaultChecked='));
    assert.ok(assignmentField.includes('name="page_ids"') && assignmentField.includes('assignedSet.has(page.id) ? ('));
    assert.ok(assignmentField.includes('"/admin/pages-blocks/pages/" + page.id'));
    assert.ok(!assignmentField.includes("onClick=") && !assignmentField.includes('type="checkbox"'));
    assert.ok(assignmentField.includes('form?.addEventListener("reset", reset)'));
    assert.equal(getModuleEditorSectionMetadata("content", "pages", "home-story")?.sectionDescriptionAr, "حدد الصفحات التي يظهر بها الموديول.");
    for (const slug of ["home-projects", "vision-goals"]) {
      assert.equal(getModuleEditorSectionMetadata("content", "pages", slug)?.sectionDescriptionAr, null);
    }
    const tree = ts.createSourceFile("assignments.tsx", assignmentField, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const functions = tree.statements.filter((n): n is ts.FunctionDeclaration => ts.isFunctionDeclaration(n) && ["pagePathSegments", "groupPages"].includes(n.name?.text ?? ""));
    assert.equal(functions.length, 2);
    const group = new Function(ts.transpileModule(functions.map(n => n.getText(tree)).join("\n"), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText + "\nreturn groupPages;") as () => (pages: { id: number; title: string; path: string }[]) => { primaryPages: {id: number}[]; familyPages: {id: number}[] };
    const pages = ["/", "/about", "/media-center/news", "/media-center", "/media-center/gallery?sort=asc", "/projects"].map((path, i) => ({ id: i + 1, title: path, path }));
    const grouped = group()(pages);
    assert.deepEqual(grouped.primaryPages.map(p => p.id), [1, 2, 6]);
    assert.deepEqual(grouped.familyPages.map(p => p.id), [4, 3, 5]);
    assert.deepEqual(group()([]), { primaryPages: [], familyPages: [] });
    return true;
  })(),
);

check(
  "About Intro adopts four flat tabs with retained inactive fields, shared premium cards and fixed media roles",
  (() => {
    const intro = read("src/components/admin/page-blocks/editors/AboutIntroModuleEditor.tsx");
    const tabs = read("src/components/admin/ui/AdminModuleTabs.tsx");
    const tree = ts.createSourceFile("ContentModuleEditClient.tsx", contentEditClient, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    let aboutTabs: ts.ConditionalExpression | undefined;
    const visit = (node: ts.Node) => {
      if (ts.isVariableDeclaration(node) && node.name.getText(tree) === "aboutIntroTabs" && node.initializer && ts.isConditionalExpression(node.initializer)) aboutTabs = node.initializer;
      ts.forEachChild(node, visit);
    };
    visit(tree);
    assert.ok(aboutTabs && ts.isArrayLiteralExpression(aboutTabs.whenTrue));
    const value = aboutTabs.whenTrue.getText(tree);
    assert.ok(value.includes('["text", "images", "cards"] as const') && value.includes('id: "pages"'));
    assert.ok(value.includes('editorMode="about-intro" section={section}'));
    assert.ok(value.includes('<ModuleEditorPagesTab') && value.includes('assignmentContext={assignmentContext}'));
    assert.ok(contentEditClient.includes('nowrap tabs={aboutIntroTabs} activePanelContext={activePanelContext}'));
    assert.ok(contentEditClient.includes('{usesAboutIntroConfig ? <input type="hidden" name="config_schema" value="about-intro" /> : null}'));
    assert.ok(contentEditClient.includes('{isHomeStory ? <input type="hidden" name="include_story_cta" value="1" /> : null}'));
    assert.ok(tabs.includes('hidden={tab.id !== activeId}') && tabs.includes('{tab.content}'));
    for (const [id, label] of [["text", "النصوص"], ["images", "الصور"], ["cards", "البطاقات"], ["pages", "الظهور"]]) {
      assert.equal(getModuleEditorSectionMetadata("content", id, "about-intro")?.navigationLabelAr, label);
    }
    assert.equal(getModuleEditorSectionMetadata("content", "pages", "about-intro")?.sectionDescriptionAr, "حدد الصفحات التي يظهر بها الموديول.");
    assert.ok(!intro.includes('presentation = "default"') && !intro.includes('const premium ='));
    assert.ok(intro.includes('(section === "all" || section === "cards")'));
    assert.ok(intro.includes('<ModuleEditorRepeaterGrid>'));
    assert.ok(intro.includes('rows={3}') && intro.includes('name={`beat_${index}_text`}'));
    assert.ok(intro.includes('.slice(0, 3)') && intro.includes('while (rows.length < 3)'));
    assert.ok(intro.includes('toolbarMode={fullDescriptionEditor ? "full" : "none"}') && intro.includes('enableArticleStructure={fullDescriptionEditor}'));
    const mediaFields = intro.slice(intro.indexOf('const aboutImageFields'), intro.indexOf('  return (', intro.indexOf('const aboutImageFields')));
    for (const key of ["main", "secondary", "accent"]) assert.ok(mediaFields.includes('key: "' + key + '"'));
    assert.ok(mediaFields.includes('name={"image_" + slot.key}') && mediaFields.includes('altName={"image_" + slot.key + "_alt"}'));
    assert.ok(mediaFields.includes('variant="card"') && mediaFields.includes('browseFolder="images/about"'));
    assert.ok(!mediaFields.includes('onClick=') && !mediaFields.includes('useState') && !mediaFields.includes('AdminFormSwitch'));
    assert.ok(presentation.includes('<AdminFormGrid columns={columns} className={className}>{children}</AdminFormGrid>'));
    assert.ok(presentation.includes('<AdminCard presentation="premium" className={`${stretch ? "h-full" : "self-start"} p-3 ${className}`.trim()}>'));
    return true;
  })(),
);


check(
  "Functional tab names have one metadata source without renaming distinct functions or navigation IDs",
  (() => {
    assert.deepEqual(MODULE_EDITOR_TAB_LABELS, { text: "النصوص", images: "الصور", cards: "البطاقات", visibility: "الظهور", cta: "الزر والرابط" });
    const functions: Partial<Record<string, keyof typeof MODULE_EDITOR_TAB_LABELS>> = { text: "text", images: "images", image: "images", media: "images", cards: "cards", cta: "cta" };
    for (const owner of [...Object.values(MODULE_KIND_METADATA), ...Object.values(SLOT_MODULE_SLUG_METADATA)]) {
      for (const [id, section] of Object.entries(owner.editorSections ?? {})) {
        if (section.operationalRole === "visibility") assert.equal(section.navigationLabelAr, MODULE_EDITOR_TAB_LABELS.visibility);
        const functional = functions[id];
        const projectCards = id === "cards" && "slug" in owner
          ? owner.slug === "projects-hub-featured" ? "بيانات المشروعات" : owner.slug === "projects-hub-listing" ? "بيانات البطاقات" : undefined
          : undefined;
        if (functional) assert.equal(section.navigationLabelAr, projectCards ?? MODULE_EDITOR_TAB_LABELS[functional]);
      }
    }
    assert.equal(getModuleEditorSectionMetadata("hero", "buttons")?.navigationLabelAr, MODULE_EDITOR_TAB_LABELS.cta);
    assert.equal(getModuleEditorSectionMetadata("hero", "buttons", "projects-hub-hero")?.navigationLabelAr, "زر التفاصيل");
    assert.equal(getModuleEditorSectionMetadata("content", "content", "vision-goals")?.navigationLabelAr, MODULE_EDITOR_TAB_LABELS.text);
    assert.equal(getModuleEditorSectionMetadata("featured", "content")?.navigationLabelAr, "المصدر والعرض");
    for (const label of Object.values(MODULE_EDITOR_TAB_LABELS)) {
      assert.equal(compatibilityPresentation.split('"' + label + '"').length - 1, 1, label + " is declared once in metadata");
    }
    assert.ok(!/navigationLabelAr:\s*"(النص|الصورة|الصفحات|الأزرار)"/.test(compatibilityPresentation));
    for (const id of ["text", "images", "cards", "pages"]) {
      assert.equal(resolveModuleEditorTabId(id, ["text", "images", "cards", "pages"]), id);
    }
    return true;
  })(),
);

check(
  "About Intro opts into the shared full HTML editor and safe public hierarchy without changing storage or card descriptions",
  (() => {
    const intro = read("src/components/admin/page-blocks/editors/AboutIntroModuleEditor.tsx");
    const section = read("src/components/modules/WhoWeAreModuleSection.tsx");
    assert.ok(intro.includes('descriptionToolbar = "limited"') && intro.includes('const fullDescriptionEditor = isHomeStory || descriptionToolbar === "full"'));
    assert.equal((contentEditClient.match(/descriptionToolbar="full"/g) ?? []).length, 1);
    assert.ok(contentEditClient.includes('editorMode="about-intro" section={section} descriptionToolbar="full"'));
    assert.ok(intro.includes('legacyHtmlFormatting={fullDescriptionEditor ?') && intro.includes('enableTextAlign={fullDescriptionEditor}'));
    assert.equal((intro.match(/<AdminRichTextEditor/g) ?? []).length, 1);
    assert.ok(intro.includes('name={`beat_${index}_text`}') && intro.includes('rows={3}'));
    assert.ok(section.includes('mode="rich"') && section.includes("demoteHeadings") && section.includes("article-rich-text"));
    assert.ok(section.includes('pageBlockTextAlignClass(descriptionFormat.alignment, "container")'));
    assert.ok(!section.includes("dangerouslySetInnerHTML"));
    return true;
  })(),
);


check(
  "Shared grid preserves existing layouts and adds opt-in equal-height outer columns without changing inner flow",
  (() => {
    const tree = ts.createSourceFile("AdminFormRuntime.tsx", adminFormGridOwner, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const node = tree.statements.find((n): n is ts.FunctionDeclaration => ts.isFunctionDeclaration(n) && n.name?.text === "AdminFormGrid");
    assert.ok(node);
    const loadGrid = (source: string) => {
      const output = ts.transpileModule(source.replace(/^export /, ""), { compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 } }).outputText;
      return new Function("React", "ADMIN_FORM_FIELD_CARD_PADDING_CLASS_NAMES", output + "\nreturn AdminFormGrid;")({ createElement }, ADMIN_FORM_FIELD_CARD_PADDING_CLASS_NAMES) as (props: Record<string, unknown>) => { props: { className: string; children: unknown; "data-admin-form-grid": string } };
    };
    const grid = loadGrid(node.getText(tree));
    const columnContracts = [
      [1, "grid-cols-1"], [2, "grid-cols-1 md:grid-cols-2"], [3, "grid-cols-1 md:grid-cols-2 xl:grid-cols-3"],
      [4, "grid-cols-1 sm:grid-cols-2 xl:grid-cols-4"], [5, "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"],
      [6, "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"], [12, "grid-cols-1 xl:grid-cols-12"],
    ] as const;
    for (const [columns, classes] of columnContracts) {
      const result = grid({ columns, children: ["one", "two", "three", "four"] });
      assert.equal(result.props.className, "grid min-w-0 gap-4 [&>*]:min-w-0 " + classes);
      assert.deepEqual(result.props.children, ["one", "two", "three", "four"], "Layout must not pad or truncate cards");
    }
    for (const children of [["one"], ["one", "two", "three"]]) {
      assert.deepEqual(grid({ columns: 2, children }).props.children, children, "Odd field counts remain intact without placeholder cards or forced balancing");
    }
    assert.equal(grid({}).props.className, grid({ columns: 2 }).props.className);
    assert.ok(grid({ columns: 3, presentation: "aligned-fields" }).props.className.includes("grid-cols-1 md:grid-cols-3"));
    const verifyDensity = (source: string) => {
      const actualGrid = loadGrid(source);
      const naturalBody = createElement("div", { "data-original-density-body": "" }, "Natural inner content");
      const children = [naturalBody];
      for (const [columns] of columnContracts) for (const presentation of ["plain", "control-cards", "aligned-fields", "equal-height-columns"]) {
        const props = { columns, presentation, children, className: "existing-density-layout" };
        const normal = actualGrid(props);
        assert.ok(normal.props.className.startsWith("grid min-w-0 gap-4 [&>*]:min-w-0 "), "Omitted density preserves the existing 16px spacing for every column and presentation");
        assert.equal(actualGrid({ ...props, density: "default" }).props.className, normal.props.className);
        const compact = actualGrid({ ...props, density: "compact" });
        assert.equal(compact.props.className, normal.props.className.replace("grid min-w-0 gap-4 ", "grid min-w-0 gap-x-3 gap-y-2 "), "Compact density changes only the outer horizontal and vertical gap tokens");
        assert.equal(compact.props["data-admin-form-grid"], normal.props["data-admin-form-grid"]);
        assert.equal(compact.props.children, children, "Density must not clone, wrap, stretch or pad natural content");
      }
      for (const children of [[], [naturalBody], [naturalBody, "second", "third"]]) {
        assert.equal(actualGrid({ columns: 3, density: "compact", children }).props.children, children);
      }
    };
    verifyDensity(node.getText(tree));
    const densityMutants = [
      node.getText(tree).replace('density = "default"', 'density = "compact"'),
      node.getText(tree).replace('density === "compact"', 'density === "missing-compact"'),
      node.getText(tree).replace("gap-x-3 gap-y-2", "gap-3"),
      node.getText(tree).replace("gap-x-3 gap-y-2", "gap-x-3 gap-y-2 h-full items-stretch"),
      node.getText(tree).replace("{children}", "{null}"),
    ];
    assert.ok(densityMutants.every(source => source !== node.getText(tree) && rejects(() => verifyDensity(source))), "Reject compact defaults, missing opt-in, wrong gaps, height/stretch side effects and lost natural children");
    const equalHeightClasses = "items-stretch [&>*]:self-stretch";
    const verifyEqualHeightColumns = (source: string) => {
      const actualGrid = loadGrid(source);
      const body = createElement("div", { "data-natural-flow-body": "" }, "Natural content");
      const mainProps: { "data-natural-flow-main": string; children?: ReactNode } = { "data-natural-flow-main": "" };
      const asideProps: { "data-natural-flow-aside": string; children?: ReactNode } = { "data-natural-flow-aside": "" };
      const main = createElement("section", mainProps, body);
      const aside = createElement("aside", asideProps, "Short preview");
      const children = [main, aside];
      for (const [columns, classes] of columnContracts) {
        const baseClasses = `grid min-w-0 gap-4 [&>*]:min-w-0 ${classes}`;
        const plain = actualGrid({ columns, children });
        assert.equal(plain.props.className, baseClasses, "Existing defaults must not acquire equal-height presentation");
        assert.equal(plain.props["data-admin-form-grid"], "plain");
        assert.equal(actualGrid({ columns, presentation: "plain", children }).props.className, baseClasses);
        const equal = actualGrid({ columns, presentation: "equal-height-columns", children });
        assert.equal(equal.props["data-admin-form-grid"], "equal-height-columns");
        assert.equal(equal.props.className, `${baseClasses} ${equalHeightClasses}`, "The opt-in adds only outer alignment and direct-child self-stretch; no heights, nested flow, row sizing or surface rules");
        assert.equal(equal.props.children, children, "Outer layout must not clone, wrap, distribute or pad inner content");
        assert.equal(main.props.children, body);
        assert.equal(aside.props.children, "Short preview");
      }
      for (const children of [[], [main], [main, aside, body]]) {
        assert.equal(actualGrid({ columns: 2, presentation: "equal-height-columns", children }).props.children, children, "Natural and incomplete rows retain their actual content");
      }
      const custom = actualGrid({ columns: 1, presentation: "equal-height-columns", className: "existing-consumer-layout", children });
      assert.equal(custom.props.className, `grid min-w-0 gap-4 [&>*]:min-w-0 grid-cols-1 ${equalHeightClasses} existing-consumer-layout`, "The existing consumer layout remains an explicit composition input");
    };
    verifyEqualHeightColumns(node.getText(tree));
    const presentationConditions: ts.BinaryExpression[] = [];
    const findPresentation = (entry: ts.Node) => {
      if (ts.isVariableDeclaration(entry) && entry.name.getText(tree) === "presentationClassName" && entry.initializer) {
        const visit = (child: ts.Node) => { if (ts.isBinaryExpression(child) && child.getText(tree) === 'presentation === "equal-height-columns"') presentationConditions.push(child); ts.forEachChild(child, visit); };
        visit(entry.initializer);
      }
      ts.forEachChild(entry, findPresentation);
    };
    findPresentation(node); assert.equal(presentationConditions.length, 1, "The negative targets the actual presentation class selector, not the separate ratio/columns selector");
    const condition = presentationConditions[0]!, conditionStart = condition.getStart(tree) - node.getStart(tree), conditionEnd = condition.end - node.getStart(tree);
    const equalHeightMutants = [
      node.getText(tree).replace('presentation = "plain"', 'presentation = "equal-height-columns"'),
      node.getText(tree).slice(0, conditionStart) + 'presentation === "missing-equal-height-columns"' + node.getText(tree).slice(conditionEnd),
      node.getText(tree).replace(equalHeightClasses, "items-start [&>*]:self-start"),
      ...["h-full", "min-h-80", "flex flex-col", "justify-between", "auto-rows-fr", "[&>*]:h-full", "[&>*>*]:self-stretch", "[&>*]:grid [&>*]:grid-rows-subgrid"].map(classes => node.getText(tree).replace(equalHeightClasses, `${equalHeightClasses} ${classes}`)),
      node.getText(tree).replace("{children}", "{null}"),
    ];
    assert.ok(equalHeightMutants.every(source => source !== node.getText(tree) && rejects(() => verifyEqualHeightColumns(source))), "Reject default drift, missing stretch, forced heights, flex distribution, row equalization, nested changes and dropped content");
    const editor = read("src/components/admin/page-blocks/editors/AboutPrinciplesModuleEditor.tsx");
    assert.ok(editor.includes('<ModuleEditorRepeaterGrid columns={isHomeTrust ? 2 : 3}>'));
    assert.ok(editor.includes('.slice(0, 4)') && editor.includes('while (rows.length < 4)'));
    assert.ok(presentation.includes('<AdminFormGrid columns={columns} className={className}>{children}</AdminFormGrid>'));
    assert.ok(!editor.includes("grid-cols-") && !editor.includes('name="columns"'));
    return true;
  })(),
);


check(
  "Home Trust preserves flat tabs, full HTML, premium cards and assignments while Principles shares the approved presentation",
  (() => {
    const tree = ts.createSourceFile("ContentModuleEditClient.tsx", contentEditClient, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    let tabs: ts.ConditionalExpression | undefined;
    const visit = (node: ts.Node) => {
      if (ts.isVariableDeclaration(node) && node.name.getText(tree) === "homeTrustTabs" && node.initializer && ts.isConditionalExpression(node.initializer)) tabs = node.initializer;
      ts.forEachChild(node, visit);
    };
    visit(tree);
    assert.ok(tabs && ts.isArrayLiteralExpression(tabs.whenTrue));
    const entries = tabs.whenTrue.elements.map(node => {
      assert.ok(ts.isObjectLiteralExpression(node));
      return Object.fromEntries(node.properties.filter(ts.isPropertyAssignment).map(p => [p.name.getText(tree), p.initializer.getText(tree)]));
    });
    assert.deepEqual(entries.map(e => e.id), ['"content"', '"cards"', '"pages"'], "Retain content/pages IDs; no empty images tab");
    assert.ok(entries[0].content.includes('editorMode="home-trust" section="text"'));
    assert.ok(entries[1].content.includes('editorMode="home-trust" section="cards"'));
    assert.ok(entries[2].content.includes('ModuleEditorPagesTab') && !entries[2].content.includes('presentation="premium"'));
    assert.equal(entries[2].sectionHeaderPresentation, '"control" as const');
    assert.ok(contentEditClient.includes('tabs={homeTrustTabs} activePanelContext={activePanelContext}'));
    assert.equal((contentEditClient.match(/editorMode="home-trust"/g) ?? []).length, 2);
    for (const [id, label] of [["content", MODULE_EDITOR_TAB_LABELS.text], ["cards", MODULE_EDITOR_TAB_LABELS.cards], ["pages", MODULE_EDITOR_TAB_LABELS.visibility]]) {
      assert.equal(getModuleEditorSectionMetadata("content", id, "home-trust")?.navigationLabelAr, label);
      assert.equal(resolveModuleEditorTabId(id, ["content", "cards", "pages"]), id);
    }
    assert.equal(getModuleEditorSectionMetadata("content", "pages", "home-trust")?.sectionDescriptionAr, "حدد الصفحات التي يظهر بها الموديول.");
    const editor = read("src/components/admin/page-blocks/editors/AboutPrinciplesModuleEditor.tsx");
    assert.ok(editor.includes('section = "all"') && editor.includes('editorMode = "about-principles"'));
    assert.ok(editor.includes('isHomeTrust && showText ? <input type="hidden" name="include_home_trust_intro"'));
    assert.ok(editor.includes('{showCards ? <input type="hidden" name="principle_count"'));
    assert.equal((editor.match(/<AdminRichTextEditor/g) ?? []).length, 1);
    assert.ok(editor.includes('name="principles_intro"') && editor.includes('defaultValue={config.description ?? ""}'));
    assert.ok(editor.includes('toolbarMode="full"') && editor.includes('enableArticleStructure') && editor.includes('enableTextAlign'));
    assert.ok(editor.includes('controlMode="visibility-only"') && editor.includes('legacyHtmlFormatting={{ boldName: "description_bold"'));
    assert.ok(editor.includes('alignmentName: "description_alignment", alignment: descriptionFormat.alignment'));
    assert.ok(!editor.includes('storageFormat=') && !editor.includes('enableH1') && !editor.includes('dangerouslySetInnerHTML'));
    assert.ok(hasPrinciplesRepeaterDefault(editor, presentation));
    for (const [consumer, owner] of [
      [editor.replace("<ModuleEditorRepeaterCard", '<ModuleEditorRepeaterCard presentation="premium"'), presentation],
      [editor, presentation.replace('<AdminCard presentation="premium" className={`${stretch ? "h-full" : "self-start"} p-3 ${className}`.trim()}>', '<AdminCard presentation="default" className={`${stretch ? "h-full" : "self-start"} p-3 ${className}`.trim()}>')],
      [editor, presentation.replace('        {children}\n      </div>\n    </AdminCard>', '        {null}\n      </div>\n    </AdminCard>')],
    ]) {
      assert.ok(consumer !== editor || owner !== presentation);
      assert.ok(!hasPrinciplesRepeaterDefault(consumer, owner), "Omitted repeater composition still requires the canonical Premium owner and original native children");
    }
    assert.equal((editor.match(/<textarea/g) ?? []).length, 1);
    assert.ok(editor.includes('onChange={(event) => updateItem(index, { description: event.target.value })}') && editor.includes('rows={3}'));
    assert.ok(editor.includes('actions={!isHomeTrust ? (') && editor.includes('if (items.length >= 6) return;'));
    assert.ok(editor.includes('variant="card"') && editor.includes('contentModuleMediaSlot("home-trust")'));
    assert.ok(editor.includes('altName=') && editor.includes('_image_alt'));
    const section = read("src/components/home/HomeTrustSection.tsx");
    assert.ok(section.includes('mode="rich"') && section.includes("demoteHeadings") && section.includes("article-rich-text home-trust-intro"));
    assert.ok(section.includes("resolved.formatting.description?.visible") && !section.includes("dangerouslySetInnerHTML"));
    return true;
  })(),
);


check(
  "Home Contact opts into shared premium presentation while preserving fixed contact slots, flat tab IDs and plain text storage",
  (() => {
    const tree = ts.createSourceFile("ContentModuleEditClient.tsx", contentEditClient, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    let tabs: ts.ConditionalExpression | undefined;
    const visit = (node: ts.Node) => {
      if (ts.isVariableDeclaration(node) && node.name.getText(tree) === "homeContactTabs" && node.initializer && ts.isConditionalExpression(node.initializer)) tabs = node.initializer;
      ts.forEachChild(node, visit);
    };
    visit(tree);
    assert.ok(tabs && ts.isArrayLiteralExpression(tabs.whenTrue));
    const entries = tabs.whenTrue.elements.map(node => {
      assert.ok(ts.isObjectLiteralExpression(node));
      return Object.fromEntries(node.properties.filter(ts.isPropertyAssignment).map(p => [p.name.getText(tree), p.initializer.getText(tree)]));
    });
    assert.deepEqual(entries.map(e => e.id), ['"text"', '"image"', '"cta"', '"contacts"', '"pages"']);
    for (const [i, section] of ["text", "image", "cta", "contacts"].entries()) assert.ok(entries[i].content.includes('editorMode="home-contact" section="' + section + '"'));
    for (const i of [2,3,4]) assert.equal(entries[i].sectionHeaderPresentation, '"control" as const');
    assert.ok(entries[4].content.includes('ModuleEditorPagesTab') && !entries[4].content.includes('presentation="premium"'));
    for (const [id, key] of [["text","text"],["image","images"],["cta","cta"],["contacts","cards"],["pages","visibility"]] as const) assert.equal(getModuleEditorSectionMetadata("content", id, "home-contact")?.navigationLabelAr, MODULE_EDITOR_TAB_LABELS[key]);
    assert.equal(getModuleEditorSectionMetadata("content", "contacts", "about-cta")?.navigationLabelAr, "وسائل التواصل");
    assert.equal(getModuleEditorSectionMetadata("content", "pages", "home-contact")?.sectionDescriptionAr, "حدد الصفحات التي يظهر بها الموديول.");
    const editor = read("src/components/admin/page-blocks/editors/AboutCtaModuleEditor.tsx");
    assert.ok(editor.includes('editorMode = "about-cta"') && editor.includes('const CONTACT_SLOTS = 4'));
    assert.ok(editor.includes('Array.from({ length: CONTACT_SLOTS }') && editor.includes('key={row.uid}'));
    assert.equal((editor.match(/<textarea/g) ?? []).length, 2);
    assert.ok(editor.includes('name="description"') && !editor.includes("AdminRichTextEditor"));
    assert.ok(editor.includes('columns={isHomeContact ? 2 : 3}') && !/ModuleEditorRepeaterGrid[^>]*presentation=/u.test(editor));
    assert.ok(editor.includes('variant="card"') && editor.includes('altName="image_alt"'));
    assert.equal((editor.match(/actionPresentation="bare"/g) ?? []).length, 2);
    assert.ok(editor.includes('const ReorderButton = AdminActionButton'));
    assert.ok(editor.includes('onClick={() => moveRow(index, -1)}') && editor.includes('onClick={() => moveRow(index, 1)}'));
    assert.ok(editor.includes('row.icon === "whatsapp"') && editor.includes('_secondary_value'));
    assert.ok(!editor.includes("addRow") && !editor.includes("removeRow") && !editor.includes("grid-cols-"));
    const publicSection = read("src/components/home/HomeContactSection.tsx");
    assert.ok(publicSection.includes('{resolved.description}</p>') && !publicSection.includes("RichTextContent"));
    assert.ok(!publicSection.includes("dangerouslySetInnerHTML"));
    return true;
  })(),
);


check(
  "Media Hub modes and Topics listings inherit unified collection presentation while functional domain selection and retired exclusions remain stable",
  (() => {
    const collection = read("src/components/admin/page-blocks/editors/CollectionModuleEditor.tsx");
    const topics = read("src/components/admin/page-blocks/editors/TopicsListingModuleEditor.tsx");
    const listing = mediaHubEditor.slice(mediaHubEditor.indexOf("function ListingPresentationFields"), mediaHubEditor.indexOf("export default function"));
    assert.ok(!listing.includes('surfacePresentation='));
    assert.equal((mediaHubEditor.match(/sectionHeaderPresentation: isListing \|\| isActiveHub \? "control" : undefined/g) ?? []).length, 2);
    assert.ok(mediaHubEditor.includes('const isActiveHub = !isListing && sectionKey !== "featured"'));
    assert.ok(pageCompositionAst(mediaHubEditor).owned("ModuleEditorPagesTab").every(node => pageCompositionAst(mediaHubEditor).attr(node, "presentation") === undefined));
    assert.ok(!collection.includes('surfacePresentation'));
    assert.ok(!collection.includes('const premium =') && !collection.includes('const Section ='));
    assert.ok(collection.includes('<AdminFormGrid columns={3}>{cards}</AdminFormGrid>'));
    assert.ok(!collection.includes('const ControlCard ='));
    assert.ok(pageCompositionAst(collection).owned("ModuleEditorVisibilityAlignRow").every(node => pageCompositionAst(collection).attr(node, "presentation") === undefined));
    assert.equal((collection.match(/<ModuleEditorVisibilityAlignRow/g) ?? []).length, 7);
    assert.ok(collection.includes('controlMode="visibility-only"'));
    assert.ok(!topics.includes('surfacePresentation='));
    assert.ok(!mediaHubEditor.includes(".module.css") && !collection.includes(".module.css"));
    assert.ok(!mediaHubEditor.includes("AdminRichTextEditor") && !collection.includes("AdminRichTextEditor"));
    return true;
  })(),
);


check(
  "Every Media Listing placement separates display settings and item formatting through shared owners while preserving existing tab IDs",
  (() => {
    const slug = "media-listing-presentation-news";
    for (const [id, label] of [["content", "إعدادات العرض"], ["presentation", CONTENT_ITEM_FORMATTING_LABEL_AR], ["pages", "الظهور"]]) {
      assert.equal(getModuleEditorSectionMetadata("media-hub", id, slug)?.navigationLabelAr, label);
      assert.equal(resolveModuleEditorTabId(id, ["content", "presentation", "pages"]), id);
    }
    assert.equal(resolveModuleEditorTabId("unknown", ["content", "presentation", "pages"]), "content");
    const sections = SLOT_MODULE_SLUG_METADATA[slug].editorSections!;
    assert.deepEqual(sections.content, MODULE_KIND_METADATA["media-hub"].editorSections["listing-settings"]);
    assert.deepEqual(sections.presentation, MODULE_KIND_METADATA["media-hub"].editorSections.formatting);
    for (const otherSlug of ["media-listing-presentation-videos", "media-listing-presentation-gallery", "media-listing-presentation-press", "media-listing-presentation-site-updates"]) {
      assert.equal(SLOT_MODULE_SLUG_METADATA[otherSlug]?.editorSections, undefined);
      assert.equal(getModuleEditorSectionMetadata("media-hub", "content", otherSlug)?.navigationLabelAr, "المحتوى");
      assert.equal(getModuleEditorSectionMetadata("media-hub", "listing-settings", otherSlug)?.navigationLabelAr, "إعدادات العرض");
      assert.equal(getModuleEditorSectionMetadata("media-hub", "formatting", otherSlug)?.navigationLabelAr, CONTENT_ITEM_FORMATTING_LABEL_AR);
      assert.equal(getModuleEditorSectionMetadata("media-hub", "pages", otherSlug)?.navigationLabelAr, "الظهور");
    }
    const collection = read("src/components/admin/page-blocks/editors/CollectionModuleEditor.tsx");
    const topics = read("src/components/admin/page-blocks/editors/TopicsListingModuleEditor.tsx");
    assert.ok(collection.includes('section?: "all" | "configuration"'));
    assert.ok(collection.includes('section = "all"') && collection.includes('section === "all"'));
    assert.equal((collection.match(/<CollectionModuleDisplayFormattingFields/g) ?? []).length, 1);
    assert.ok(topics.includes('section={section}') && topics.includes('section = "all"'));
    assert.ok(topics.includes('<CollectionModuleDisplayFormattingFields display={config.display} heading={CONTENT_ITEM_FORMATTING_LABEL_AR} />'));
    assert.ok(!mediaHubEditor.includes('getSlotModuleSlugMetadata(block.slug)?.editorSections?.presentation'));
    assert.ok(mediaHubEditor.includes('moduleSlug={isListing ? block.slug : undefined}'));
    assert.ok(mediaHubEditor.includes('section="configuration"'));
    assert.ok(mediaHubEditor.includes('metadataId: isListing ? "listing-settings" : undefined'));
    assert.ok(mediaHubEditor.includes('metadataId: "formatting"'));
    assert.ok(mediaHubEditor.includes('display={parsedInitial.listing.display}'));
    assert.equal((mediaHubEditor.match(/<ModuleEditorTabs/g) ?? []).length, 1);
    // Split composition delegates the configuration header to ModuleEditorTabs.
    // The implicit display section adopts its existing full Section Header owner.
    const collectionAst = pageCompositionAst(collection);
    const configurationSection = collectionAst.owned("ModuleEditorSection").find(node => collectionAst.attr(node, "header")?.includes('id="collection-configuration"'));
    assert.ok(configurationSection);
    assert.equal(collectionAst.attr(configurationSection!, "surface"), '{section === "all" ? "panel" : "neutral"}');
    assert.ok(collectionAst.attr(configurationSection!, "header")?.startsWith('{section === "all" ? <AdminModuleSectionHeader'));
    assert.ok(collection.includes('heading = "إعدادات العرض"'));
    assert.ok(collectionAst.owned("AdminModuleSectionHeader").some(node => collectionAst.attr(node, "id") === '"collection-display-formatting"' && collectionAst.attr(node, "sectionHeading") === "{heading}" && collectionAst.attr(node, "icon") === '"settings"'));
    assert.equal(sections.content.sectionHeadingAr, "إعدادات العرض");
    assert.equal(sections.content.sectionDescriptionAr, null);
    assert.equal(sections.content.icon, "settings");
    assert.equal(sections.presentation.sectionHeadingAr, null);
    assert.equal(sections.presentation.sectionChrome, "implicit");
    return true;
  })(),
);

check(
  "Premium selected-pattern and Collection section groups use full default Headers outside their bodies without duplicate surfaces or spacing",
  (() => {
    const contracts = [
      { file: "src/components/admin/page-blocks/FeaturedModuleEditClient.tsx", groups: [
        { id: "featured-variant-settings", heading: '"إعدادات النمط المختار"', icon: "settings", body: "data-featured-variant-settings", root: "ModuleEditorSection", premium: false },
        { id: "featured-display-formatting", heading: "{CONTENT_ITEM_FORMATTING_LABEL_AR}", icon: "settings", body: "data-featured-display-settings", root: "ModuleEditorSection", premium: false },
      ] },
      { file: "src/components/admin/page-blocks/CollectionModuleFields.tsx", groups: [
        { id: "collection-variant-settings", heading: '"إعدادات النمط المختار"', icon: "settings", body: "data-collection-presentation-settings", root: "div", premium: false },
      ] },
      { file: "src/components/admin/page-blocks/editors/CollectionModuleEditor.tsx", groups: [
        { id: "collection-display-formatting", heading: "{heading}", icon: "settings", body: "data-collection-display-settings", root: "ModuleEditorSection", premium: true },
        { id: "collection-configuration", heading: '"إعدادات القائمة"', icon: "section", body: "configuration-grid", root: "ModuleEditorSection", premium: true },
      ] },
    ];
    const verify = (source: string, groups: typeof contracts[number]["groups"]) => {
      const tree = ts.createSourceFile("section-groups.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      const nodes: (ts.JsxElement | ts.JsxSelfClosingElement)[] = [];
      const visit = (node: ts.Node) => { if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) nodes.push(node); ts.forEachChild(node, visit); };
      visit(tree);
      const opening = (node: typeof nodes[number]) => ts.isJsxElement(node) ? node.openingElement : node;
      const tag = (node: typeof nodes[number]) => opening(node).tagName.getText(tree);
      const attribute = (node: typeof nodes[number], name: string) => opening(node).attributes.properties.find((value): value is ts.JsxAttribute => ts.isJsxAttribute(value) && value.name.getText(tree) === name);
      const value = (node: typeof nodes[number], name: string) => attribute(node, name)?.initializer?.getText(tree);
      const section = (node: ts.Node) => {
        for (let ancestor = node.parent; ancestor; ancestor = ancestor.parent) {
          if (ts.isJsxElement(ancestor)) {
            assert.notEqual(ancestor.openingElement.tagName.getText(tree), "AdminCard", "A full Section Header stays outside field Cards and their bodies");
            if (["section", "div", "ModuleEditorSection"].includes(ancestor.openingElement.tagName.getText(tree))) return ancestor;
          }
        }
        assert.fail("Missing functional section owner");
      };
      assert.ok(tree.statements.some(statement => ts.isImportDeclaration(statement) && ts.isStringLiteral(statement.moduleSpecifier) && statement.moduleSpecifier.text.endsWith("/AdminModuleTabs") && statement.importClause?.namedBindings && ts.isNamedImports(statement.importClause.namedBindings) && statement.importClause.namedBindings.elements.some(binding => binding.name.text === "AdminModuleSectionHeader" && !binding.propertyName)), "Header resolves to the existing canonical owner");
      return groups.map(group => {
        const matches = nodes.filter(node => tag(node) === "AdminModuleSectionHeader" && value(node, "id") === JSON.stringify(group.id));
        assert.equal(matches.length, 1, `${group.id} has one full Header`);
        const header = matches[0];
        assert.equal(value(header, "sectionHeading"), group.heading);
        assert.equal(value(header, "icon"), JSON.stringify(group.icon));
        assert.equal(value(header, "sectionHeaderPresentation"), group.premium ? '"premium"' : undefined, "Each current Header retains its canonical inherited or embedded presentation");
        const root = section(header);
        assert.equal(tag(root), group.root, "The current functional Section or neutral sibling group remains its actual owner");
        if (group.root === "ModuleEditorSection") {
          assert.ok(pageCompositionAst(source).canonical("ModuleEditorSection", "/ModuleEditorPresentation"));
          const slot = attribute(root, "header")?.initializer;
          assert.ok(slot && ts.isJsxExpression(slot));
          if (group.id === "collection-configuration") {
            assert.ok(slot.expression && ts.isConditionalExpression(slot.expression) && slot.expression.condition.getText(tree) === 'section === "all"' && slot.expression.whenTrue === header && slot.expression.whenFalse.getText(tree) === "undefined", "Configuration Header mounts only in the full Section context");
            assert.equal(value(root, "surface"), '{section === "all" ? "panel" : "neutral"}', "Already selected tab contexts retain neutral composition");
          } else assert.equal(slot.expression === header, true, "The canonical Header is the active shared Section slot");
        }
        assert.equal(attribute(root, "className") !== undefined, false, "The Header alone owns the Header-to-body gap");
        const body = nodes.find(node => group.body === "configuration-grid"
          ? tag(node) === "AdminFormGrid" && value(node, "columns") === "{supportsItemsPerRow ? 4 : columnsWithoutItemsPerRow}"
          : Boolean(attribute(node, group.body)));
        assert.ok(body && section(body) === root && header.end < body.pos, `${group.id}: the full Header precedes its sibling body`);
        return { id: group.id, header, body, root, tree };
      });
    };
    for (const contract of contracts) {
      const source = read(contract.file);
      const groups = verify(source, contract.groups);
      for (const { id, header, body, root, tree } of groups) {
        const headerSource = header.getText(tree);
        const rootOpening = root.openingElement.getText(tree);
        const mutants = [
          source.replace(headerSource, headerSource.replace("AdminModuleSectionHeader", "AdminFormControlHeader")),
          source.replace(headerSource, `<AdminCard presentation="premium">${headerSource}</AdminCard>`),
          source.replace(headerSource, /sectionHeaderPresentation="[^"]*"/u.test(headerSource) ? headerSource.replace(/sectionHeaderPresentation="[^"]*"/u, 'sectionHeaderPresentation="control"') : headerSource.replace(/\/>$/u, ' sectionHeaderPresentation="control" />')),
          source.slice(0, root.openingElement.getStart(tree)) + rootOpening.replace(/>$/u, ' className="space-y-4">') + source.slice(root.openingElement.end),
          (root.openingElement.tagName.getText(tree) === "ModuleEditorSection"
            ? source.replace(root.openingElement.attributes.properties.find(property => ts.isJsxAttribute(property) && property.name.getText(tree) === "header")!.getText(tree), "header={null}")
            : source.replace(headerSource, "")).replace(body.getText(tree), body.getText(tree) + headerSource),
        ];
        for (const [index, mutant] of mutants.entries()) {
          assert.equal(ts.transpileModule(mutant, { reportDiagnostics: true, compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).diagnostics?.length ?? 0, 0, "Each Section grouping mutation is syntax-valid");
          assert.ok(mutant !== source && rejects(() => verify(mutant, contract.groups)), `${id} probe ${index}: reject missing/internal/nested Headers, duplicate gap ownership and Headers placed after the body`);
        }
      }
    }
    return true;
  })(),
);

check(
  "Featured family adopts four functional tabs and canonical Premium controls across source slugs",
  (() => {
    const editor = read("src/components/admin/page-blocks/FeaturedModuleEditClient.tsx");
    for (const slug of [undefined, "media-featured-content-news", "media-featured-content-videos", "media-featured-content-press", "media-featured-content-gallery", "category-featured-fixture"]) {
      const sourceTab = getModuleEditorSectionMetadata("featured", "content", slug);
      assert.equal(sourceTab?.sectionHeadingAr, null);
      assert.equal(sourceTab?.sectionDescriptionAr, null);
      assert.equal(sourceTab?.sectionChrome, "implicit");
      for (const [id, label] of [["content", "المصدر والعرض"], ["text", MODULE_EDITOR_TAB_LABELS.text], ["presentation", "تنسيق عناصر المحتوى"], ["pages", MODULE_EDITOR_TAB_LABELS.visibility]]) {
        assert.equal(getModuleEditorSectionMetadata("featured", id, slug)?.navigationLabelAr, label);
        assert.equal(resolveModuleEditorTabId(id, ["content", "text", "presentation", "pages"]), id);
      }
    }
    assert.ok(editor.includes('moduleSlug={block.slug}'));
    assert.ok(!editor.includes("getSlotModuleSlugMetadata"), "Family adoption must not depend on a News-only slug gate");
    assert.equal((editor.match(/<ModuleEditorTabs/g) ?? []).length, 1);
    assert.equal((editor.match(/<ModuleEditorVisibilityAlignRow/g) ?? []).length, 10);
    assert.equal((editor.match(/controlMode="visibility-only"/g) ?? []).length, 1);
    assert.ok(editor.includes('<ModuleEditorPagesTab moduleName={block.name} assignmentContext={assignmentContext}'));
    assert.ok(!editor.includes("AdminRichTextEditor") && !editor.includes(".module.css"));
    return true;
  })(),
);

check(
  "Breadcrumb and Featured preserve functional containment rather than merely importing Premium components",
  (() => {
    const inspect = (source: string) => {
      const tree = ts.createSourceFile("composition.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      const elements: (ts.JsxElement | ts.JsxSelfClosingElement)[] = [];
      const variables = new Map<string, ts.Expression>();
      const tabs = new Map<string, ts.Expression>();
      const visit = (node: ts.Node) => {
        if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) elements.push(node);
        if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) variables.set(node.name.text, node.initializer);
        if (ts.isObjectLiteralExpression(node)) {
          const properties = node.properties.filter((n): n is ts.PropertyAssignment => ts.isPropertyAssignment(n));
          const id = properties.find(n => n.name.getText(tree) === "id")?.initializer;
          const content = properties.find(n => n.name.getText(tree) === "content")?.initializer;
          if (id && ts.isStringLiteral(id) && content) tabs.set(id.text, content);
        }
        ts.forEachChild(node, visit);
      };
      visit(tree);
      const tag = (node: typeof elements[number]) => (ts.isJsxElement(node) ? node.openingElement : node).tagName.getText(tree);
      const attribute = (node: typeof elements[number], name: string) => {
        const opening = ts.isJsxElement(node) ? node.openingElement : node;
        return opening.attributes.properties.find((p): p is ts.JsxAttribute => ts.isJsxAttribute(p) && p.name.getText(tree) === name)?.initializer;
      };
      const literal = (node: ts.Node | undefined, value: string) => !!node && ts.isStringLiteral(node) && node.text === value;
      const contains = (outer: ts.Node, inner: ts.Node) => inner.pos > outer.pos && inner.end < outer.end;
      const within = (outer: ts.Node, name: string) => elements.filter(n => contains(outer, n) && tag(n) === name);
      const named = (name: string) => elements.find(n => literal(attribute(n, "name"), name));
      return { tree, elements, variables, tabs, tag, attribute, literal, contains, within, named };
    };
    const breadcrumbComposition = (source: string) => {
      const x = inspect(source);
      const content = x.tabs.get("content");
      if (!content) return false;
      if (!alignedBreadcrumb(source) || x.within(content, "AdminCard").length !== 0) return false;
      const grids = x.within(content, "AdminFormGrid"), sections = x.within(content, "ModuleEditorSection");
      if (grids.length !== 1 || sections.length !== 1 || !x.literal(x.attribute(sections[0], "surface"), "neutral") || !x.contains(sections[0], grids[0])) return false;
      const controlOwners = ["source", "current_label_override", "show_home"].map(name => {
        const control = x.named(name);
        return control ? grids.filter(grid => x.contains(grid, control)) : [];
      });
      if (controlOwners.some(owners => owners.length !== 1)) return false;
      const manual = x.within(content, "BreadcrumbManualItemsField");
      return manual.length === 1 && !x.contains(sections[0], manual[0]) && sections[0].end < manual[0].pos;
    };
    assert.ok(breadcrumbComposition(breadcrumbEditor));
    assert.ok(!breadcrumbComposition(breadcrumbEditor.replaceAll("AdminFormField", "div")), "Imports or field presence without actual control groups must fail");
    assert.ok(!breadcrumbComposition(breadcrumbEditor.replace("<BreadcrumbManualItemsField items={config.manualItems ?? []} />", "")), "The subordinate manual group is required");
    const breadcrumbTree = inspect(breadcrumbEditor);
    const breadcrumbGrid = breadcrumbTree.elements.find(n => breadcrumbTree.tag(n) === "AdminFormGrid")!;
    const flattenedControls = ["source", "current_label_override", "show_home"].map(name => breadcrumbTree.named(name)!.getText(breadcrumbTree.tree)).join("\n");
    const flattenedBreadcrumb = breadcrumbEditor.replace(breadcrumbGrid.getText(breadcrumbTree.tree), `<AdminFormGrid columns={3} presentation="aligned-fields"><AdminCard presentation="premium">${flattenedControls}</AdminCard><AdminCard presentation="premium" /><AdminCard presentation="premium" /></AdminFormGrid>`);
    assert.ok(!breadcrumbComposition(flattenedBreadcrumb), "Three retained card tokens cannot conceal controls flattened into one card");
    const featuredComposition = (source: string) => {
      const x = inspect(source);
      const ast = pageCompositionAst(source);
      const content = x.tabs.get("content"), text = x.tabs.get("text"), display = x.tabs.get("presentation"), pages = x.tabs.get("pages");
      if (!content || !text || !display || !pages || x.tabs.size !== 4) return false;
      const tab = content.parent.parent;
      if (!ts.isObjectLiteralExpression(tab) || !tab.properties.some(property => ts.isPropertyAssignment(property) && property.name.getText(x.tree) === "contentSurface" && x.literal(property.initializer, "neutral"))) return false;
      const references = (node: ts.Node) => {
        const result: string[] = [];
        const visit = (n: ts.Node) => {
          if (ts.isJsxExpression(n) && !ts.isJsxAttribute(n.parent) && n.expression &&
              (ts.isIdentifier(n.expression) || ts.isCallExpression(n.expression))) result.push(n.expression.getText(x.tree));
          ts.forEachChild(n, visit);
        };
        visit(node); return result;
      };
      const unwrap = (node: ts.Expression | undefined) => node && ts.isParenthesizedExpression(node) ? node.expression : node;
      const tabBody = unwrap(content);
      if (!tabBody || !ts.isJsxElement(tabBody) || x.attribute(tabBody, "className")?.getText(x.tree) !== "{ADMIN_FORM_STACK_CLASS_NAME}" ||
        references(content).join(",") !== "styleField,sourceFields(notifyProjectionChange),variantFields" || text.getText(x.tree) !== "textFields" || display.getText(x.tree) !== "displayFields") return false;
      const sourceFields = x.variables.get("sourceFields");
      if (!sourceFields || !ts.isArrowFunction(sourceFields) || sourceFields.parameters.length !== 1 ||
          sourceFields.parameters[0].name.getText(x.tree) !== "notifyProjectionChange" || ts.isBlock(sourceFields.body)) return false;
      const style = unwrap(x.variables.get("styleField")), sourceGroup = unwrap(sourceFields.body), variantGroup = x.variables.get("variantFields");
      if (!style || !ts.isJsxElement(style) || x.tag(style) !== "ModuleEditorSection" ||
        !x.literal(x.attribute(style, "id"), "featured-style-selection-panel") || !sourceGroup || !ts.isJsxElement(sourceGroup) || x.tag(sourceGroup) !== "ModuleEditorSection" ||
        !ast.canonical("ModuleEditorSection", "/ModuleEditorPresentation") || !x.literal(x.attribute(sourceGroup, "id"), "featured-source-settings-panel") || !variantGroup) return false;
      const hasSectionHeader = (section: ts.JsxElement, id: string, heading: string, icon: string) => {
        const slot = x.attribute(section, "header");
        const header = slot && ts.isJsxExpression(slot) ? slot.expression : undefined;
        return header && ts.isJsxSelfClosingElement(header) && x.tag(header) === "AdminModuleSectionHeader" &&
          ast.canonical("AdminModuleSectionHeader", "/AdminModuleTabs") &&
          x.within(section, "AdminModuleSectionHeader").filter(candidate =>
            !x.within(section, "ModuleEditorSection").some(nested => x.contains(nested, candidate))).length === 1 &&
          x.literal(x.attribute(header, "id"), id) && x.literal(x.attribute(header, "sectionHeading"), heading) &&
          x.literal(x.attribute(header, "icon"), icon) && x.attribute(header, "standalone")?.getText(x.tree) === "{false}" && !x.attribute(header, "sectionDescription");
      };
      if (!hasSectionHeader(style, "featured-style-selection", "طريقة العرض", "layout-grid") ||
        !hasSectionHeader(sourceGroup, "content", "مصدر المحتوى المميز", "content")) return false;
      const hasFramedGrid = (grid: ts.JsxElement | ts.JsxSelfClosingElement | undefined, columns: number): grid is ts.JsxElement =>
        !!grid && ts.isJsxElement(grid) && ast.canonical("AdminFormGrid", "/ui") &&
        x.attribute(grid, "columns")?.getText(x.tree) === `{${columns}}` && x.literal(x.attribute(grid, "presentation"), "aligned-fields") &&
        x.literal(x.attribute(grid, "density"), "sections") && grid.openingElement.attributes.properties.some(property =>
          ts.isJsxAttribute(property) && property.name.getText(x.tree) === "fieldContainers" && (!property.initializer || property.initializer.getText(x.tree) === "{true}"));
      const [styleGrid, duplicateStyleGrid] = x.within(style, "AdminFormGrid");
      const variant = x.named("presentation_variant");
      if (!hasFramedGrid(styleGrid, 1) || duplicateStyleGrid || styleGrid.parent !== style ||
        !x.literal(x.attribute(styleGrid, "className"), "w-56 max-w-full") || x.within(style, "AdminCard").length ||
        !variant || variant.parent !== styleGrid || x.tag(variant) !== "AdminFormListboxSelect" || !ast.canonical("AdminFormListboxSelect", "/ui") ||
        !x.literal(x.attribute(variant, "presentation"), "panel") || !x.literal(x.attribute(variant, "label"), "طريقة العرض") ||
        !x.literal(x.attribute(variant, "labelClassName"), "sr-only") || !x.literal(x.attribute(variant, "sizing"), "full") ||
        x.attribute(variant, "hint") || x.within(style, "p").length) return false;
      const styleSlots = styleGrid.children.filter(child => !ts.isJsxText(child) || child.getText(x.tree).trim());
      if (styleSlots.length !== 1 || styleSlots[0] !== variant) return false;
      const displayGroup = x.variables.get("displayFields");
      if (!displayGroup || !references(variantGroup).includes("variantControls") || references(variantGroup).includes("displayControls") || !references(displayGroup).includes("displayControls") || references(displayGroup).includes("variantControls")) return false;
      const [sourceGrid, duplicateGrid] = x.within(sourceGroup, "AdminFormGrid");
      if (!hasFramedGrid(sourceGrid, 4) || duplicateGrid) return false;
      const slots = sourceGrid.children.filter(child => !ts.isJsxText(child) || child.getText(x.tree).trim());
      const choice = slots[1] && ts.isJsxExpression(slots[1]) ? slots[1].expression : undefined;
      const limit = x.named("item_limit"), limitSlot = slots[3];
      if (slots.length !== 4 || slots[0] !== x.named("source_kind") || slots[2] !== x.named("selection_mode") ||
        !choice || !ts.isConditionalExpression(choice) || choice.condition.getText(x.tree) !== 'sourceKind === "categories"' ||
        unwrap(choice.whenTrue) !== x.named("category_slug") || unwrap(choice.whenFalse) !== x.named("content_type") ||
        !limit || !ts.isJsxElement(limitSlot) || x.tag(limitSlot) !== "AdminFormField" || limit.parent !== limitSlot) return false;
      const [manual, duplicateManual] = x.within(sourceGroup, "fieldset");
      if (!manual || duplicateManual || x.contains(sourceGrid, manual)) return false;
      const [manualSection, duplicateManualSection] = x.within(manual, "ModuleEditorSection");
      if (!manualSection || duplicateManualSection || !x.literal(x.attribute(manualSection, "id"), "featured-manual-selection-panel") ||
          !x.within(manualSection, "AdminCard").some(card => x.literal(x.attribute(card, "presentation"), "field"))) return false;
      const assignments = x.within(pages, "ModuleEditorPagesTab");
      return assignments.length === 1 && ast.canonical("ModuleEditorPagesTab", "/ModuleEditorPresentation") && x.attribute(assignments[0], "presentation") === undefined &&
        x.attribute(assignments[0], "moduleName")?.getText(x.tree) === "{block.name}" && x.attribute(assignments[0], "assignmentContext")?.getText(x.tree) === "{assignmentContext}";
    };
    const featured = read("src/components/admin/page-blocks/FeaturedModuleEditClient.tsx");
    assert.ok(featuredComposition(featured));
    const contentOrder = "{styleField}{sourceFields(notifyProjectionChange)}{variantFields}";
    assert.ok(featured.includes(contentOrder));
    assert.ok(!featuredComposition(featured.replace(contentOrder, "{styleField}{sourceFields(notifyProjectionChange)}{textFields}{variantFields}")), "Mixing copy with source configuration must fail");
    assert.ok(!featuredComposition(featured.replaceAll("AdminCard", "div")), "Shared imports alone cannot prove actual grouping");
    assert.ok(!featuredComposition(featured.replace(contentOrder, "{sourceFields(notifyProjectionChange)}{styleField}{variantFields}")), "The Style Section must precede Source and Selected Style Settings");
    assert.ok(!featuredComposition(featured.replace("sourceFields(notifyProjectionChange)", "sourceFields()")), "Source controls must keep the runtime notification");
    const styleGroup = inspect(featured).variables.get("styleField")!.getText();
    const headedStyleMutants = [
      ["A headless Style card cannot replace the shared Section and its embedded Header", styleGroup.replace(/<ModuleEditorSection[\s\S]*?(?=<AdminFormGrid)/u, '<AdminCard id="featured-style-selection-panel">').replace("</ModuleEditorSection>", "</AdminCard>")],
      ["The shared Style Header must retain its embedded premium accent", styleGroup.replace("standalone={false}", "standalone={true}")],
      ["The Style Listbox must retain its accessible name", styleGroup.replace('label="طريقة العرض"', "")],
      ["The Style field must use the Grid-owned frame", styleGroup.replace(" fieldContainers", "")],
      ["The Style field card cannot stretch to the Section width", styleGroup.replace("w-56 max-w-full", "w-full max-w-full")],
      ["The Style Listbox fills the padded card instead of owning its width", styleGroup.replace('sizing="full"', "")],
    ];
    for (const [reason, style] of headedStyleMutants) {
      const mutant = featured.replace(styleGroup, style);
      assert.notEqual(mutant, featured, reason);
      assert.ok(!featuredComposition(mutant), reason);
    }
    assert.ok(!featuredComposition(featured.replace("{variantControls}", "{__swappedControls}").replace("{displayControls}", "{variantControls}").replace("{__swappedControls}", "{displayControls}")), "Counts/navigation and display formatting cannot swap their functional parents");
    assert.ok(!featuredComposition(featured.replace("<ModuleEditorPagesTab", '<ModuleEditorPagesTab presentation="premium"')), "Featured retains the canonical Pages owner default");
    assert.ok(!featuredComposition(featured.replace("assignmentContext={assignmentContext}", "assignmentContext={foreignContext}")), "The existing canonical assignment context cannot be disconnected");
    const sourceGroup = inspect(featured).variables.get("sourceFields")!.getText();
    const unframedSource = featured.replace(sourceGroup, sourceGroup.replace(/\sfieldContainers(?:=\{true\})?/u, ""));
    assert.notEqual(unframedSource, featured);
    assert.ok(!featuredComposition(unframedSource), "Source groups must retain the canonical Grid-owned field surfaces");
    return true;
  })(),
);

check(
  "Breadcrumb and Featured routes bind their actual editors, canonical serializers and assignment mutation owner",
  (() => {
    const assertBinding = (routeText: string, actionText: string, spec: { kind: string; editor: string; action: string; builder: string }) => {
      const route = ts.createSourceFile("route.tsx", routeText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      const imported = route.statements.filter(ts.isImportDeclaration).find(n => ts.isStringLiteral(n.moduleSpecifier) && n.moduleSpecifier.text === "../actions")?.importClause?.namedBindings;
      assert.ok(imported && ts.isNamedImports(imported) && imported.elements.some(n => n.name.text === spec.action && !n.propertyName), "The actual action import is required");
      let bound = false;
      const visit = (node: ts.Node) => {
        if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(route) === spec.editor) bound = node.attributes.properties.some(p => ts.isJsxAttribute(p) && p.name.getText(route) === "updateAction" && p.initializer && ts.isJsxExpression(p.initializer) && p.initializer.expression?.getText(route) === spec.action);
        ts.forEachChild(node, visit);
      };
      visit(route); assert.ok(bound, "Route must bind its actual client action");
      const tree = ts.createSourceFile("actions.ts", actionText, ts.ScriptTarget.Latest, true);
      const action = tree.statements.find((n): n is ts.FunctionDeclaration => ts.isFunctionDeclaration(n) && n.name?.text === spec.action);
      assert.ok(action?.body);
      let builds = false, saves = false;
      const calls = (node: ts.Node) => {
        if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
          if (node.expression.text === spec.builder) builds = node.arguments[0]?.getText(tree) === "formData";
          if (node.expression.text === "saveModuleTemplateWithPageAssignments") saves = ts.isStringLiteral(node.arguments[0]) && node.arguments[0].text === spec.kind && node.arguments[3]?.getText(tree) === "parsePageIdsFromForm(formData)";
        }
        ts.forEachChild(node, calls);
      };
      calls(action); assert.ok(builds, "Actual update must call its canonical config builder"); assert.ok(saves, "Actual update must use the correct family and canonical submitted assignments");
    };
    for (const spec of [
      { kind: "breadcrumb", editor: "BreadcrumbModuleEditClient", action: "updateBreadcrumbBlock", builder: "buildBreadcrumbConfig" },
      { kind: "featured", editor: "FeaturedModuleEditClient", action: "updateFeaturedModule", builder: "buildFeaturedModuleConfig" },
    ]) {
      const route = read(`src/app/admin/pages-blocks/blocks/${spec.kind}/[id]/page.tsx`), action = read(`src/app/admin/pages-blocks/blocks/${spec.kind}/actions.ts`);
      assertBinding(route, action, spec);
      assert.throws(() => assertBinding(route.replace(`updateAction={${spec.action}}`, "updateAction={unintendedAction}"), action, spec), /actual client action/);
      assert.throws(() => assertBinding(route, action.replaceAll(`${spec.builder}(formData)`, "unintendedGenericBuilder(formData)"), spec), /canonical config builder/);
      assert.throws(() => assertBinding(route, action.replaceAll(`"${spec.kind}", id, nextRow`, '"wrong-family", id, nextRow'), spec), /correct family/);
    }
    return true;
  })(),
);

check(
  "Premium reference applicability resolves existing metadata and rejects dangling or invented authority",
  (() => {
    const clientFile = "src/components/admin/page-blocks/ContentModuleEditClient.tsx";
    const clientTree = ts.createSourceFile(clientFile, read(clientFile), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const variables = new Map<string, ts.Expression>();
    const mounts: ts.JsxSelfClosingElement[] = [];
    const collect = (node: ts.Node) => {
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) variables.set(node.name.text, node.initializer);
      if (ts.isJsxSelfClosingElement(node)) mounts.push(node);
      ts.forEachChild(node, collect);
    };
    collect(clientTree);
    type Identity = NonNullable<ReturnType<typeof resolveModuleEditorCompositionApplicability>>["applicability"]["source"];
    type Reference = NonNullable<ReturnType<typeof resolveModuleEditorCompositionApplicability>>["reference"];
    const contains = (outer: ts.Node, inner: ts.Node) => inner.pos >= outer.pos && inner.end <= outer.end;
    const assertReferenceAsset = (declaration: Reference) => {
      if (declaration.functionalScope !== "compact-inline-settings") return;
      const asset = declaration.visualReference;
      assert.ok(asset.assetPath.startsWith("docs/references/admin/") && !asset.assetPath.includes("\\") && !asset.assetPath.split("/").includes(".."), "The supplied reference is a repository-local documentation asset");
      const path = resolve(ROOT, asset.assetPath);
      assert.ok(existsSync(path), "The supplied reference asset exists at its declared path");
      assert.equal(createHash("sha256").update(readFileSync(path)).digest("hex"), asset.sha256, "The durable reference is byte-identical to the supplied image");
    };
    // Bounded AST proof of the actual existing mount. Unsupported expressions fail
    // closed; this does not execute or recreate the editor-selection runtime.
    const assertActualMount = (slug: string, identity: Identity, implicitContentSection = false) => {
      const key = getContentModuleEditorKey(slug, "");
      const evaluate = (node: ts.Expression, visiting = new Set<string>()): string | boolean | null | undefined => {
        if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isTypeAssertionExpression(node)) return evaluate(node.expression, visiting);
        if (ts.isStringLiteral(node)) return node.text;
        if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
        if (node.kind === ts.SyntaxKind.FalseKeyword) return false;
        if (node.kind === ts.SyntaxKind.NullKeyword) return null;
        if (ts.isIdentifier(node)) {
          if (node.text === "editorKey") return key;
          if (node.text === "section") return identity.section;
          if (node.text === "config") return true; // Every tested contract provides a config object.
          const initializer = variables.get(node.text);
          if (!initializer || visiting.has(node.text)) return undefined;
          return evaluate(initializer, new Set([...visiting, node.text]));
        }
        if (ts.isConditionalExpression(node)) {
          const condition = evaluate(node.condition, visiting);
          return condition === undefined ? undefined : evaluate(condition ? node.whenTrue : node.whenFalse, visiting);
        }
        if (ts.isBinaryExpression(node)) {
          const left = evaluate(node.left, visiting), right = evaluate(node.right, visiting);
          if (left === undefined || right === undefined) return undefined;
          if (node.operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken) return left === right;
          if (node.operatorToken.kind === ts.SyntaxKind.BarBarToken) return left || right;
          if (node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) return left && right;
        }
        return undefined;
      };
      const imports = clientTree.statements.filter(ts.isImportDeclaration).filter(statement => {
        if (!ts.isStringLiteral(statement.moduleSpecifier)) return false;
        return resolve(ROOT, dirname(clientFile), statement.moduleSpecifier.text + ".tsx") === resolve(ROOT, identity.sourceFile);
      });
      const localNames = imports.flatMap(statement => {
        if (identity.exportName === "default") return statement.importClause?.name ? [statement.importClause.name.text] : [];
        const bindings = statement.importClause?.namedBindings;
        return bindings && ts.isNamedImports(bindings) ? bindings.elements.filter(entry => (entry.propertyName ?? entry.name).text === identity.exportName).map(entry => entry.name.text) : [];
      });
      const active = (mount: ts.Node) => {
        for (let ancestor = mount.parent; ancestor; ancestor = ancestor.parent) {
          if (ts.isConditionalExpression(ancestor)) {
            const condition = evaluate(ancestor.condition);
            if (condition === undefined || (contains(ancestor.whenTrue, mount) ? !condition : contains(ancestor.whenFalse, mount) ? !!condition : false)) return false;
          }
          if (ts.isArrowFunction(ancestor) && ancestor.parameters.some(parameter => parameter.name.getText(clientTree) === "section")) {
            const call = ancestor.parent;
            if (!ts.isCallExpression(call) || !ts.isPropertyAccessExpression(call.expression) || call.expression.name.text !== "map") return false;
            let list: ts.Expression = call.expression.expression;
            while (ts.isParenthesizedExpression(list) || ts.isAsExpression(list)) list = list.expression;
            if (!ts.isArrayLiteralExpression(list) || !list.elements.some(element => ts.isStringLiteral(element) && element.text === identity.section)) return false;
          }
        }
        return true;
      };
      const matching = mounts.filter(mount => {
        if (!localNames.includes(mount.tagName.getText(clientTree)) || !active(mount)) return false;
        const value = (name: string) => {
          const attribute = mount.attributes.properties.find((entry): entry is ts.JsxAttribute => ts.isJsxAttribute(entry) && entry.name.getText(clientTree) === name)?.initializer;
          return attribute && ts.isStringLiteral(attribute) ? attribute.text : attribute && ts.isJsxExpression(attribute) && attribute.expression ? evaluate(attribute.expression) : undefined;
        };
        let section = value("section");
        if (section === undefined && implicitContentSection) {
          for (let ancestor = mount.parent; ancestor; ancestor = ancestor.parent) {
            if (!ts.isObjectLiteralExpression(ancestor)) continue;
            const id = ancestor.properties.find((property): property is ts.PropertyAssignment => ts.isPropertyAssignment(property) && property.name.getText(clientTree) === "id");
            const content = ancestor.properties.find((property): property is ts.PropertyAssignment => ts.isPropertyAssignment(property) && property.name.getText(clientTree) === "content");
            if (id && ts.isStringLiteral(id.initializer) && content && contains(content.initializer, mount)) {
              section = id.initializer.text;
              break;
            }
          }
        }
        return section === identity.section && Object.entries(identity.mode).every(([name, expected]) => value(name) === expected);
      });
      assert.equal(matching.length, 1, `${slug}: metadata source/mode/section matches exactly one actual slug-specific editor mount`);
    };
    const declared = Object.entries(SLOT_MODULE_SLUG_METADATA).flatMap(([slug, metadata]) =>
      Object.entries(metadata.editorSections ?? {}).filter(([, section]) => section.composition)
        .map(([sectionId]) => ({ slug, sectionId })),
    );
    assert.ok(declared.length > 0, "The bounded approved reference is discoverable");
    for (const { slug, sectionId } of declared) {
      const resolved = resolveModuleEditorCompositionApplicability(slug, sectionId);
      assert.ok(resolved);
      assertActualMount(slug, resolved.applicability.source, resolved.applicability.functionalScope === "compact-inline-settings");
      assertReferenceAsset(resolved.reference);
      for (const declaration of [resolved.applicability, resolved.reference]) {
        const identity = declaration.source;
        const tree = ts.createSourceFile(identity.sourceFile, read(identity.sourceFile), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
        const exported = tree.statements.some(statement => {
          if (ts.isExportAssignment(statement)) return identity.exportName === "default";
          if (!ts.isFunctionDeclaration(statement)) return false;
          const modifiers = ts.getModifiers(statement) ?? [];
          return modifiers.some(modifier => modifier.kind === ts.SyntaxKind.ExportKeyword) &&
            (identity.exportName === "default"
              ? modifiers.some(modifier => modifier.kind === ts.SyntaxKind.DefaultKeyword)
              : statement.name?.text === identity.exportName);
        });
        assert.ok(exported, `${slug}: declared editor export exists`);
        assert.ok(graphUsesExecutableBinding({
          root: ROOT, graph: moduleEditorExecutableGraph,
          bindings: [{ sourceFile: identity.sourceFile, exportNames: [identity.exportName] }],
        }), `${slug}: reference/adopter is reachable through the existing executable consumer graph`);
        assert.equal(identity.section, sectionId, "The declaration identifies its actual section");
      }
    }
    assert.equal(resolveModuleEditorCompositionApplicability("unmapped-isolated-consumer", "cta"), null);
    assert.equal(resolveModuleEditorCompositionApplicability("home-story", "images"), null, "Approval is scoped to CTA rather than the entire editor");
    const copy = () => structuredClone(SLOT_MODULE_SLUG_METADATA);
    const dangling = copy();
    const adopter = dangling["home-projects"].editorSections!.cta.composition!;
    assert.equal(adopter.role, "adopter");
    if (adopter.role === "adopter") adopter.reference.moduleSlug = "unmapped-isolated-consumer";
    assert.throws(() => resolveModuleEditorCompositionApplicability("home-projects", "cta", dangling), /missing/u);
    const cycle = copy();
    cycle["home-story"].editorSections!.cta.composition = structuredClone(cycle["home-projects"].editorSections!.cta.composition!);
    assert.throws(() => resolveModuleEditorCompositionApplicability("home-projects", "cta", cycle), /reference in the same/u);
    const malformed = copy();
    malformed["home-projects"].editorSections!.cta.composition!.source.mode = { editorMode: "" };
    assert.throws(() => resolveModuleEditorCompositionApplicability("home-projects", "cta", malformed), /Invalid/u);
    const wrongScope = copy();
    Object.assign(wrongScope["home-story"].editorSections!.cta.composition!, { functionalScope: "invented-family" });
    assert.throws(() => resolveModuleEditorCompositionApplicability("home-projects", "cta", wrongScope), /Invalid/u);
    const storySource = resolveModuleEditorCompositionApplicability("home-story", "cta")!.applicability.source;
    assert.throws(() => assertActualMount("home-story", { ...storySource, mode: { editorMode: "about-intro" } }), /actual slug-specific/u);
    assert.throws(() => assertActualMount("home-projects", storySource), /actual slug-specific/u);
    const compact = resolveModuleEditorCompositionApplicability("about-approach", "content")!;
    assert.equal(compact.reference.functionalScope, "compact-inline-settings");
    assert.equal(resolveModuleEditorCompositionApplicability("about-approach", "pages"), null, "The compact reference does not approve the whole editor");
    assert.throws(() => assertActualMount("about-approach", { ...compact.applicability.source, section: "pages" }, true), /actual slug-specific/u);
    for (const change of [{ sha256: "not-a-source-hash" }, { inputPlacement: "icon-offset" }, { assetName: "" }, { assetPath: "" }]) {
      const invalid = copy();
      const declaration = invalid["about-approach"].editorSections!.content.composition!;
      assert.ok(declaration.functionalScope === "compact-inline-settings" && declaration.role === "reference");
      Object.assign(declaration.visualReference, change);
      assert.throws(() => resolveModuleEditorCompositionApplicability("about-approach", "content", invalid), /Invalid/u);
    }
    assert.ok(compact.reference.functionalScope === "compact-inline-settings");
    for (const change of [{ sha256: "0".repeat(64) }, { assetPath: "docs/references/admin/missing-reference.png" }, { assetPath: "../compact-inline-settings.png" }]) {
      const invalid = structuredClone(compact.reference);
      Object.assign(invalid.visualReference, change);
      assert.ok(rejects(() => assertReferenceAsset(invalid)), "A plausible but wrong reference path/hash cannot pass source identity acceptance");
    }
    return true;
  })(),
);

check(
  "Compact Inline uses actual shared owners, supported tools and full-width sibling input structure with negative acceptance probes",
  await verifyCompactInlineDefaults(),
);

check(
  "Premium acceptance executes actual rendered contract states, save-path integrity and evidence rejection probes",
  (() => {
    const output = execFileSync(process.execPath, [
      "scripts/qa-home-story-presentation.mjs", "--premium-adoption-acceptance-offline",
      `--content-premium-output-dir=${premiumAcceptanceOutput(process.argv.slice(2))}/run-${randomUUID()}`,
      ...process.argv.slice(2).filter(argument => argument.startsWith("--content-premium-baseline-output-dir")),
    ], { cwd: ROOT, encoding: "utf8", windowsHide: true, maxBuffer: 4_000_000, timeout: 120_000 });
    // The runner fails closed on any assertion; stdout is scoped technical proof,
    // never a substitute for observed Browser evidence or Owner visual approval.
    process.stdout.write(output);
    return true;
  })(),
);

verifyPageCompositionPresentation();

console.log(
  `Page Block Editor Presentation verification passed (${passed} checks).`,
);

async function verifyHeroNavigationFeedback() {
  // Execute actual consumer mounts and owner algorithms. Hook scheduling/state
  // transport is controlled here; mounted focus/modal behavior remains the
  // responsibility of the existing isolated Browser fixtures, not this proof.
  type RuntimeProps = Record<string, unknown>;
  type FeedbackProps = Parameters<typeof import("../src/components/admin/page-blocks/BlockEditorContextHeader.tsx").BlockEditorSaveFeedback>[0];
  type Region = typeof import("../src/components/admin/AdminFeedbackProvider.tsx").AdminFeedbackRegion;
  type FeedbackContext = ReturnType<typeof import("../src/components/admin/AdminFeedbackProvider.tsx").useAdminFeedback>;
  type FeedbackEntry = FeedbackContext["entries"][number];
  type Decision = typeof import("../src/lib/admin/form-runtime.ts").resolveAdminFormNavigationDecision;
  type NavigationState = Parameters<Decision>[0];
  type Profile = { variant: string; physical: boolean; id: number; entity: string; source: string };
  const physicalPath = "src/app/admin/pages-blocks/blocks/hero/[id]/HeroEditClient.tsx";
  const contentPath = "src/components/admin/page-blocks/ContentModuleEditClient.tsx";
  const runtimePath = "src/components/admin/ui/AdminFormRuntime.tsx";
  const blockFeedbackPath = "src/components/admin/page-blocks/BlockEditorContextHeader.tsx";
  const providerPath = "src/components/admin/AdminFeedbackProvider.tsx";
  const decisionPath = "src/lib/admin/form-runtime.ts";
  const sourcePaths = [physicalPath, contentPath, runtimePath, blockFeedbackPath, providerPath, decisionPath];
  const hashes = () => sourcePaths.map(path => createHash("sha256").update(readFileSync(resolve(ROOT, path))).digest("hex"));
  const before = hashes();
  const physicalSource = read(physicalPath), contentSource = read(contentPath), runtimeSource = read(runtimePath);
  const feedbackSource = read(blockFeedbackPath), providerSource = read(providerPath), decisionSource = read(decisionPath);
  const [feedbackOwners, navigationOwner, heroContract] = await Promise.all([
    jiti.import<typeof import("../src/components/admin/AdminFeedbackProvider.tsx")>("../src/components/admin/AdminFeedbackProvider.tsx"),
    jiti.import<typeof import("../src/lib/admin/form-runtime.ts")>("../src/lib/admin/form-runtime.ts"),
    jiti.import<typeof import("../src/lib/hero/hero-content-controls.ts")>("../src/lib/hero/hero-content-controls.ts"),
  ]);
  const profiles: Profile[] = [
    ...heroContract.HERO_TEMPLATE_VARIANTS.map((variant, index) => ({ variant, physical: true, id: index + 1, entity: "block-template-hero", source: physicalSource })),
    { variant: "projects-hub", physical: false, id: 107, entity: "block-template-content", source: contentSource },
  ];
  assert.equal(profiles.length, heroContract.HERO_TEMPLATE_VARIANTS.length + 1);
  const declaration = (source: string, name: string) => {
    const tree = ts.createSourceFile("hero-specialized-owner.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const node = tree.statements.find((item): item is ts.FunctionDeclaration => ts.isFunctionDeclaration(item) && item.name?.text === name);
    assert.ok(node, `Missing executable owner ${name}`); return { tree, node };
  };
  const expression = <T,>(source: string, bindings: Record<string, unknown>): T => {
    const code = ts.transpileModule(`const value = (${source});`, { compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.None, target: ts.ScriptTarget.ES2022 } }).outputText;
    return new Function("React", ...Object.keys(bindings), `${code}; return value;`)({ createElement, Fragment }, ...Object.values(bindings)) as T;
  };
  const owner = <T,>(source: string, name: string, bindings: Record<string, unknown>): T => {
    const fn = declaration(source, name), exports: Record<string, unknown> = {};
    new Function("exports", "React", ...Object.keys(bindings), ts.transpileModule(fn.node.getText(fn.tree), { compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(exports, { createElement, Fragment }, ...Object.values(bindings));
    assert.equal(typeof exports[name], "function", `Executable owner ${name}`); return exports[name] as T;
  };
  const binding = (source: string, functionName: string, variableName: string) => {
    const fn = declaration(source, functionName);
    const variable = fn.node.body?.statements.flatMap(statement => ts.isVariableStatement(statement) ? [...statement.declarationList.declarations] : []).find(node => node.name.getText(fn.tree).replace(/\s+/gu, "") === variableName.replace(/\s+/gu, ""));
    assert.ok(variable?.initializer, `Missing actual binding ${functionName}.${variableName}`); return variable.initializer.getText(fn.tree);
  };
  const forbiddenAction = () => { throw new Error("Navigation/Feedback proof must not submit or write"); };
  const inspectConsumer = (profile: Profile, candidate = profile.source) => {
    const ast = pageCompositionAst(candidate), runtime = ast.owned("AdminFormRuntime"), feedback = ast.owned("BlockEditorSaveFeedback");
    assert.ok(ast.canonical("AdminFormRuntime", "/AdminFormRuntime") && ast.canonical("BlockEditorSaveFeedback", "/BlockEditorContextHeader") && ast.canonical("ModuleEditorFeedbackSlot", "/ModuleEditorPresentation"));
    assert.equal(runtime.length, 1); assert.equal(feedback.length, 1);
    const attributes = (node: ts.JsxOpeningLikeElement) => node.attributes.properties.map(item => { assert.ok(ts.isJsxAttribute(item), "Consumer cannot spread hidden owner overrides"); return item.name.getText(ast.tree); }).sort();
    assert.deepEqual(attributes(runtime[0]!), ["entityKey", "key", "mode", "redirectAction", "savedRevision"]);
    assert.deepEqual(attributes(feedback[0]!), ["backHref", "entityKey", "mediaSynchronizationWarning", "saved", "savedRevision", ...(profile.physical ? [] : ["message"])].sort());
    const expectedAction = profile.physical ? "{updateHeroTemplateDetails}" : "{updateAction}";
    assert.equal(ast.attr(runtime[0]!, "redirectAction"), expectedAction);
    assert.ok(ast.owned("ModuleEditorFeedbackSlot").some(slot => ast.inside(feedback[0]!, slot.parent)));
    const data = { id: profile.id, updated_at: "isolated-original-revision", variant: profile.variant };
    const action = forbiddenAction;
    const bindings = { hero: data, block: data, saved: false, mediaSynchronizationWarning: false, savedMessage: "Domain saved message", updateHeroTemplateDetails: action, updateAction: action };
    const runtimeElement = expression<ReactNode>(runtime[0]!.getText(ast.tree).replace(/>$/u, " />"), { ...bindings, AdminFormRuntime: () => null });
    assert.ok(isValidElement<RuntimeProps>(runtimeElement));
    assert.equal(runtimeElement.props.entityKey, `${profile.entity}:${profile.id}`);
    assert.equal(runtimeElement.props.mode, "edit"); assert.equal(runtimeElement.props.savedRevision, data.updated_at);
    assert.equal(runtimeElement.props.redirectAction, action); assert.equal(runtimeElement.key, String(profile.id));
    const feedbackElement = expression<ReactNode>(feedback[0]!.getText(ast.tree), { ...bindings, BlockEditorSaveFeedback: () => null });
    assert.ok(isValidElement<FeedbackProps>(feedbackElement));
    assert.equal(feedbackElement.props.entityKey, `${profile.entity}:${profile.id}`);
    assert.equal(feedbackElement.props.savedRevision, data.updated_at);
    assert.equal(feedbackElement.props.backHref, `/admin/pages-blocks/blocks/${profile.physical ? "hero" : "content"}`);
    return { ast, feedbackNode: feedback[0]!, runtimeProps: runtimeElement.props, bindings };
  };
  for (const profile of profiles) inspectConsumer(profile);
  check("All applicable physical and Content-backed Hero consumers mount the same Form Runtime and Feedback owners with original entity/revision/action bindings and no local navigation/feedback overrides", true);

  const runtimeAst = pageCompositionAst(runtimeSource);
  assert.ok(runtimeAst.canonical("resolveAdminFormNavigationDecision", "/form-runtime"));
  const instanceMount = runtimeAst.owned("AdminFormRuntimeInstance"); assert.equal(instanceMount.length, 1);
  assert.equal(instanceMount[0]!.attributes.properties.filter(ts.isJsxSpreadAttribute).map(node => node.expression.getText(runtimeAst.tree)).join(","), "current", "Runtime wrapper forwards its accepted original props");
  const guardCall = binding(runtimeSource, "AdminFormRuntimeInstance", "{ isDirty, hasUnsavedChanges, markClean, requestNavigation, requestCallback, dialog }");
  assert.ok(guardCall.startsWith("useAdminUnsavedChangesGuard("));
  const guardTree = ts.createSourceFile("guard-call.tsx", `const value = ${guardCall}`, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const guardDeclaration = guardTree.statements[0]; assert.ok(guardDeclaration && ts.isVariableStatement(guardDeclaration));
  const guardExpression = guardDeclaration.declarationList.declarations[0]?.initializer; assert.ok(guardExpression && ts.isCallExpression(guardExpression));
  const guardOptions = guardExpression.arguments[0]; assert.ok(guardOptions && ts.isObjectLiteralExpression(guardOptions));
  assert.deepEqual(guardOptions.properties.map(node => { assert.ok(ts.isPropertyAssignment(node) || ts.isShorthandPropertyAssignment(node)); return node.name.getText(guardTree); }), ["rootRef", "pending", "projectionRevision", "onNavigate"]);
  const requestSource = binding(runtimeSource, "useAdminUnsavedChangesGuard", "requestNavigation");
  const runNavigation = (state: NavigationState, decision: Decision, source = requestSource) => {
    const events: string[] = [];
    const request = expression<(href: string) => void>(source, { useCallback: (callback: unknown) => callback, resolveAdminFormNavigationDecision: decision, pendingRef: { current: state.pending }, dirtyRef: { current: state.dirty }, allowNavigationRef: { current: state.navigationAllowed }, leave: (href: string) => events.push(`navigate:${href}`), setPendingNavigation: (next: { kind: string; href: string }) => events.push(`confirm:${next.href}`) });
    request("/admin/pages-blocks/pages?page=2"); return events;
  };
  const states = [false, true].flatMap(pending => [false, true].flatMap(dirty => [false, true].map(navigationAllowed => ({ pending, dirty, navigationAllowed }))));
  const assertNavigation = (decision: Decision, source = requestSource) => {
    for (const profile of profiles) { inspectConsumer(profile); for (const state of states) {
      const expected = state.pending ? [] : !state.dirty || state.navigationAllowed ? ["navigate:/admin/pages-blocks/pages?page=2"] : ["confirm:/admin/pages-blocks/pages?page=2"];
      assert.deepEqual(runNavigation(state, decision, source), expected, `${profile.variant}: actual pending/dirty/allowed callback contract`);
    } }
  };
  assertNavigation(navigationOwner.resolveAdminFormNavigationDecision);
  const navigationProbeSource = decisionSource.replace('if (!options.dirty || options.navigationAllowed) return "navigate";', 'if (!options.dirty || options.navigationAllowed) return "confirm_discard";');
  assert.notEqual(navigationProbeSource, decisionSource);
  const navigationProbe = owner<Decision>(navigationProbeSource, "resolveAdminFormNavigationDecision", {});
  for (const profile of profiles) {
    inspectConsumer(profile);
    assert.deepEqual(runNavigation({ pending: false, dirty: false }, navigationProbe), ["confirm:/admin/pages-blocks/pages?page=2"], `${profile.variant}: one decision-owner mutation propagates without consumer changes`);
  }
  for (const changed of [requestSource.replace('if (decision === "blocked_pending") return;', ""), requestSource.replace('if (decision === "navigate")', 'if (decision !== "blocked_pending")')]) {
    assert.notEqual(changed, requestSource); assert.throws(() => assertNavigation(navigationOwner.resolveAdminFormNavigationDecision, changed));
  }
  const bypassDecision = owner<Decision>(decisionSource.replace('if (options.pending) return "blocked_pending";', 'if (options.pending) return "navigate";'), "resolveAdminFormNavigationDecision", {});
  assert.throws(() => assertNavigation(bypassDecision));
  check("Actual shared navigation callback covers eight states across all applicable Hero mounts; one owner decision propagates and pending/dirty bypass regressions are rejected", true);

  const feedbackAst = pageCompositionAst(feedbackSource); assert.ok(feedbackAst.canonical("AdminFeedbackRegion", "/AdminFeedbackProvider"));
  const regionMount = feedbackAst.owned("AdminFeedbackRegion"); assert.equal(regionMount.length, 1); assert.equal(feedbackAst.attr(regionMount[0]!, "placement"), undefined);
  const publishSource = binding(providerSource, "AdminFeedbackProvider", "publishFeedback");
  const signature = owner<(feedback: FeedbackEntry["feedback"]) => string>(providerSource.replace("function feedbackSignature", "export function feedbackSignature"), "feedbackSignature", {});
  const renderFeedback = (profile: Profile, state: { saved: boolean; media: boolean; cache: boolean }, options: { regionSource?: string; blockSource?: string; consumerSource?: string } = {}) => {
    const frame = inspectConsumer(profile, options.consumerSource), entries: FeedbackEntry[] = [], cleared: string[] = [];
    let currentEntries = entries; let cleanup: (() => void) | undefined;
    const setEntries = (update: (current: FeedbackEntry[]) => FeedbackEntry[]) => { currentEntries = update(currentEntries); };
    const publish = expression<FeedbackContext["publishFeedback"]>(publishSource, { useCallback: (callback: unknown) => callback, sequenceRef: { current: 0 }, setEntries, feedbackSignature: signature });
    const clear = (channel?: string) => { cleared.push(channel ?? "*"); currentEntries = currentEntries.filter(entry => channel !== undefined && entry.channel !== channel); };
    const RegionOwner = owner<Region>(options.regionSource ?? providerSource, "AdminFeedbackRegion", { useAdminFeedback: () => ({ publishFeedback: publish, clearFeedback: clear }), useEffect: (effect: () => void | (() => void)) => { cleanup = effect() || undefined; }, AdminFeedbackChannelViewport: feedbackOwners.AdminFeedbackChannelViewport });
    const BlockOwner = owner<(props: FeedbackProps) => ReactNode>(options.blockSource ?? feedbackSource, "BlockEditorSaveFeedback", { useSearchParams: () => new URLSearchParams(state.cache ? "cache_warning=1" : ""), useMemo: (factory: () => unknown) => factory(), AdminFeedbackRegion: RegionOwner });
    const mount = expression<ReactNode>(frame.feedbackNode.getText(frame.ast.tree), { ...frame.bindings, saved: state.saved, mediaSynchronizationWarning: state.media, BlockEditorSaveFeedback: BlockOwner });
    assert.ok(isValidElement<FeedbackProps>(mount)); assert.equal(mount.type, BlockOwner);
    const region = BlockOwner(mount.props); assert.ok(isValidElement<Parameters<Region>[0]>(region)); assert.equal(region.type, RegionOwner);
    assert.equal(region.props.channel, `form:${profile.entity}:${profile.id}`); assert.equal(region.key, "isolated-original-revision");
    assert.equal(region.props.placement, undefined, "Consumer adapter cannot override the Region placement policy");
    const viewport = RegionOwner(region.props);
    const published = [...currentEntries];
    assert.equal(cleared[0], region.props.channel, "Shared region clears only its original channel before publication");
    assert.equal(typeof cleanup, "function", "Shared region owns channel cleanup"); cleanup?.(); assert.equal(currentEntries.length, 0);
    if (published.length && published[0]!.placement === "inline") { assert.ok(isValidElement(viewport)); assert.equal(viewport.type, feedbackOwners.AdminFeedbackChannelViewport); }
    return { feedback: region.props.feedback, published, nativeRuntimeProps: frame.runtimeProps, viewportIsNull: viewport === null };
  };
  const assertFeedback = (profile: Profile, options: Parameters<typeof renderFeedback>[2] = {}) => {
    for (const state of [{ saved: false, media: false, cache: false }, { saved: true, media: false, cache: false }, { saved: false, media: true, cache: false }, { saved: true, media: false, cache: true }, { saved: true, media: true, cache: true }]) {
      const frame = renderFeedback(profile, state, options), warning = state.media || state.cache;
      if (!state.saved && !warning) { assert.equal(frame.feedback, null); assert.equal(frame.published.length, 0); continue; }
      assert.equal(frame.published.length, 1); assert.equal(frame.feedback?.variant, warning ? "warning" : "success");
      assert.equal(frame.feedback?.layout, "inline"); assert.equal(frame.feedback?.lifecycle, "manual"); assert.equal(frame.feedback?.dismissible, true);
      assert.deepEqual(frame.feedback?.dismissSearchParams, ["saved", "notice", "cache_warning"]);
      assert.equal(frame.published[0]!.placement, "inline"); assert.equal(frame.published[0]!.channel, `form:${profile.entity}:${profile.id}`);
      if (state.media) assert.ok(frame.feedback?.message.includes("تعذرت مزامنة ارتباطات الميديا"));
      if (state.cache) assert.ok(frame.feedback?.message.includes("تعذر تحديث الكاش"));
      if (!warning) assert.equal(frame.feedback?.message, profile.physical ? "تم حفظ الموديول بنجاح." : "Domain saved message");
    }
  };
  for (const profile of profiles) assertFeedback(profile);
  check("Actual Hero Feedback mounts execute shared warning/cache/quiet/channel/revision/dismiss/cleanup contracts and the actual provider publication algorithm without submitting", true);
  const regionProbe = providerSource.replace('placement = "inline",', 'placement = "global",'); assert.notEqual(regionProbe, providerSource);
  for (const profile of profiles) {
    const beforeFrame = renderFeedback(profile, { saved: true, media: false, cache: false });
    const changed = renderFeedback(profile, { saved: true, media: false, cache: false }, { regionSource: regionProbe });
    assert.equal(changed.published[0]!.placement, "global"); assert.equal(changed.viewportIsNull, true);
    assert.deepEqual(changed.feedback, beforeFrame.feedback); assert.deepEqual(changed.nativeRuntimeProps, beforeFrame.nativeRuntimeProps);
  }
  check("One isolated Feedback Region policy mutation propagates to all applicable actual Hero consumers while preserving messages and native Runtime bindings", true);
  const feedbackMutations = [
    feedbackSource.replace('channel={entityKey ? `form:${entityKey}` : `block-editor:${backHref}`}', 'channel="parallel-channel"'),
    feedbackSource.replace('const warning = cacheWarning || mediaWarning;', 'const warning = false;'),
    feedbackSource.replace('dismissSearchParams: ["saved", "notice", "cache_warning"]', 'dismissSearchParams: ["saved"]'),
    feedbackSource.replace('<AdminFeedbackRegion\n', '<AdminFeedbackRegion placement="global"\n'),
  ];
  for (const changed of feedbackMutations) { assert.notEqual(changed, feedbackSource); assert.throws(() => assertFeedback(profiles[0]!, { blockSource: changed })); }
  const missingCleanup = providerSource.replace('return () => clearFeedback(channel);', 'return undefined;'); assert.notEqual(missingCleanup, providerSource);
  assert.throws(() => assertFeedback(profiles[0]!, { regionSource: missingCleanup }));
  let rejectedMounts = 0;
  for (const profile of profiles) for (const [from, to] of [["redirectAction=", "action="], ["mode=\"edit\"", "mode=\"create\""], ["<AdminFormRuntime ", '<AdminFormRuntime navigation={{}} '], ["entityKey={`", "entityKey={`parallel-"]]) {
    const changed = profile.source.replace(from!, to!); assert.notEqual(changed, profile.source); assert.throws(() => inspectConsumer(profile, changed)); rejectedMounts += 1;
  }
  check("Negative guards reject five Feedback owner regressions and every unauthorized Runtime/action/entity/mode/navigation override", rejectedMounts === profiles.length * 4);
  assert.deepEqual(hashes(), before, "All single-owner probes are in memory; no consumer or Product source changes remain");
  check("Specialized Navigation/Feedback probes preserve all six Product source hashes; no hosted action, request, database or permission operation was executed", true);
  console.log(`EVIDENCE ${JSON.stringify({ scope: "hero-navigation-feedback", variants: profiles.map(profile => profile.variant), consumers: profiles.map(profile => ({ variant: profile.variant, persistence: profile.physical ? "hero" : "content" })), navigationStates: states.length, feedbackStates: 5, centralOwnerProbes: 2, navigationNegatives: 3, feedbackNegatives: 5, consumerNegatives: rejectedMounts, sourceFilesUnchanged: sourcePaths.length, execution: "actual consumer JSX and actual owner algorithms with controlled hook/state transport", mountedBrowser: false, databaseExecuted: false, permissionRuntimeExecuted: false })}`);
}
