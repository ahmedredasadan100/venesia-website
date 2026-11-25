/**
 * Verifies internal hero content-control parsing contracts.
 * Keep in sync with src/lib/hero/hero-content-controls.ts
 */

import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import strictAssert from "node:assert/strict";
import { resolve } from "node:path";
import { createJiti } from "jiti";
import { Children, Fragment, createElement, isValidElement, useCallback, useEffect, useMemo, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { getModuleEditorHeaderMetadata, getModuleEditorSectionMetadata, getModuleEditorSectionOrder, getModuleKindMetadata, getSlotModuleSlugMetadata, MODULE_EDITOR_TAB_LABELS } from "../src/lib/page-composition/module-registry-metadata.ts";
import { MODULE_EDITOR_TERMINOLOGY } from "../src/lib/page-blocks/module-editor-presentation-contract.ts";

function verifyMetadataTypeContracts() {
  const assert = strictAssert;
  const source = readFileSync(resolve("src/lib/page-composition/module-registry-metadata.ts"), "utf8");
  const compact = source.replace(/\s+/gu, "");
  // All three declarations deliberately permit absence of the authored helper.
  // Keep their exact type contracts distinct rather than matching a shared word.
  assert.ok(compact.includes("exporttypeModuleKindMetadata={kind:PageModuleKind;labelAr:string;descriptionAr?:string;"));
  assert.ok(compact.includes("exporttypeSlotModuleSlugMetadata={slug:string;labelAr:string;descriptionAr?:string;"));
  assert.ok(compact.includes("exporttypeResolvedModuleEditorHeaderMetadata={eyebrowAr:string|null;titleAr:string;descriptionAr?:string;}"));
  function verify(text, name) {
    const tree = ts.createSourceFile("metadata.ts", text, ts.ScriptTarget.Latest, true);
    const declaration = tree.statements.find(node => ts.isTypeAliasDeclaration(node) && node.name.text === name);
    strictAssert.ok(declaration && ts.isTypeLiteralNode(declaration.type));
    const member = declaration.type.members.find(node => ts.isPropertySignature(node) && node.name.getText(tree) === "descriptionAr");
    strictAssert.ok(member?.questionToken); strictAssert.equal(member.type.kind, ts.SyntaxKind.StringKeyword);
  }
  for (const name of ["ModuleKindMetadata", "SlotModuleSlugMetadata", "ResolvedModuleEditorHeaderMetadata"]) {
    verify(source, name);
    const tree = ts.createSourceFile("metadata.ts", source, ts.ScriptTarget.Latest, true);
    const declaration = tree.statements.find(node => ts.isTypeAliasDeclaration(node) && node.name.text === name);
    for (const change of ["descriptionAr: string;", "descriptionAr?: number;"]) {
      const mutant = source.slice(0, declaration.pos) + declaration.getFullText(tree).replace("descriptionAr?: string;", change) + source.slice(declaration.end);
      strictAssert.notEqual(mutant, source); strictAssert.throws(() => verify(mutant, name));
    }
  }
  strictAssert.equal(getModuleKindMetadata("hero").descriptionAr, undefined);
  strictAssert.equal(getSlotModuleSlugMetadata("projects-hub-hero").descriptionAr, "هيرو /projects — الشرائح من جدول projects.");
  strictAssert.equal(getModuleEditorHeaderMetadata("hero", null, "saved").descriptionAr, undefined);
}
if (process.argv.includes("--metadata-type-contracts")) {
  verifyMetadataTypeContracts();
  console.log("PASS metadata type contracts: 3 declarations, 6 stale-shape negatives, 3 actual optional-description results; offline only.");
  process.exit(0);
}

import {
  DEFAULT_HERO_ELEMENT_ORDER,
  HERO_MEDIA_GEOMETRY,
  HERO_VARIANTS,
  HERO_TEMPLATE_VARIANTS,
  HERO_TEMPLATE_VARIANT_OPTIONS_AR,
  heroFlexJustifyClass,
  normalizeHeroElementOrder,
  normalizeHeroTemplateProductConfig,
  parseOptionalBool,
  parseHeroTextAlignment,
  parseHeroContentControlsFormData,
  resolveDistinctHeroDescription,
  resolveHeroContentControls,
  resolveHeroContentControlsForVariant,
  resolveHeroFamily,
  resolveHeroImageCompositionPreset,
  resolveHeroMediaSlot,
} from "../src/lib/hero/hero-content-controls.ts";

if (process.argv.includes("--media-owner-capabilities")) {
  verifyMediaOwnerCapabilities();
  process.exit(0);
}

if (process.argv.includes("--specialized-owner-capabilities")) {
  await verifyHeroSpecializedOwnerCapabilities();
  process.exit(0);
}

function verifyMediaOwnerCapabilities(returnHarness = false) {
  const assert = strictAssert;
  const read = path => readFileSync(resolve(path), "utf8");
  const checks = [];
  const check = (name, verify) => { verify(); checks.push(name); console.log(`PASS ${name}`); };
  const gallerySource = read("src/components/admin/media/AdminMediaGalleryField.tsx");
  const heroSource = read("src/app/admin/pages-blocks/blocks/hero/[id]/HeroEditClient.tsx");
  const introSource = read("src/components/admin/page-blocks/editors/AboutIntroModuleEditor.tsx");
  const tree = (file, value) => ts.createSourceFile(file, value, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const allNodes = sourceFile => {
    const result = [];
    function visit(node) { result.push(node); ts.forEachChild(node, visit); }
    visit(sourceFile);
    return result;
  };
  const galleryTree = tree("Gallery.tsx", gallerySource);
  const declaration = (sourceFile, name) => {
    const matches = allNodes(sourceFile).filter(node => ts.isFunctionDeclaration(node) && node.name?.text === name);
    assert.equal(matches.length, 1, `Actual owner callback ${name}`);
    return matches[0].getText(sourceFile).replace(/^export\s+default\s+|^export\s+/u, "");
  };
  const enabled = (node, name, sourceFile) => {
    const value = node.attributes.properties.find(property => ts.isJsxAttribute(property) && property.name.getText(sourceFile) === name);
    return Boolean(value && (!value.initializer || ts.isJsxExpression(value.initializer) && value.initializer.expression?.kind === ts.SyntaxKind.TrueKeyword));
  };
  const heroCapabilities = source => {
    const sourceFile = tree("Hero.tsx", source);
    const galleries = allNodes(sourceFile).filter(node => ts.isJsxSelfClosingElement(node) && node.tagName.getText(sourceFile) === "AdminImagePathListField");
    return galleries.length === 2 && galleries.every(node => enabled(node, "enableDragDrop", sourceFile) && enabled(node, "dragFromImage", sourceFile));
  };
  check("Hero Desktop/Mobile adopt existing Gallery drag capabilities without replacing ordered native path bindings", () => {
    assert.equal(read("src/components/admin/page-blocks/AdminImagePathListField.tsx").trim(), 'export { default } from "../media/AdminMediaGalleryField";');
    assert.ok(heroCapabilities(heroSource));
    for (const port of ["enableDragDrop", "dragFromImage"]) {
      assert.ok(!heroCapabilities(heroSource.replace(`                          ${port}\r\n`, "").replace(`                          ${port}\n`, "")), `Omitted ${port} fails the same adoption check`);
      assert.ok(!heroCapabilities(heroSource.replace(port + "\r\n", port + "={false}\r\n").replace(port + "\n", port + "={false}\n")));
    }
    for (const binding of ['name="images"', 'defaultValue={imagesText}', 'name="mobile_images"', 'defaultValue={mobileImagesText}', 'resolveHeroMediaSlot(guidanceVariant, "desktop")', 'resolveHeroMediaSlot(guidanceVariant, "mobile")']) assert.ok(heroSource.includes(binding));
  });

  const introTree = tree("AboutIntro.tsx", introSource);
  check("Content Home Story preserves its applicable ordered image and Alt swap while fixed semantic slots stay fixed", () => {
    let state = { main: "/main.webp", secondary: "/secondary.webp", mainAlt: "Main Alt", secondaryAlt: "Secondary Alt" };
    const swap = new Function("setHomeStoryImages", ts.transpileModule(declaration(introTree, "swapHomeStoryImages"), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText + "\nreturn swapHomeStoryImages;")(update => { state = update(state); });
    swap(); assert.deepEqual(state, { main: "/secondary.webp", secondary: "/main.webp", mainAlt: "Secondary Alt", secondaryAlt: "Main Alt" });
    swap(); assert.deepEqual(state, { main: "/main.webp", secondary: "/secondary.webp", mainAlt: "Main Alt", secondaryAlt: "Secondary Alt" });
    assert.equal((introSource.match(/onClick=\{swapHomeStoryImages\}/gu) ?? []).length, 2);
    for (const field of ["image_main", "image_secondary", "image_main_alt", "image_secondary_alt"]) assert.ok(introSource.includes(`"${field}"`));
    for (const slot of ["main", "secondary", "accent"]) assert.ok(introSource.includes(`{ key: "${slot}", altKey: "${slot}Alt"`));
    assert.ok(!introSource.includes("AdminMediaGalleryField"), "Named Content slots are not converted into an unordered generic Gallery");
  });

  const compiledGallery = ts.transpileModule(["parsePaths", "normalizeItems", "resolveDefaultItems", "getDefaultKey", "AdminMediaGalleryField"].map(name => declaration(galleryTree, name)).join("\n"), { compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 } }).outputText;
  const handleTree = tree("AdminDataGrid.tsx", read("src/components/admin/ui/AdminDataGrid.tsx"));
  const Handle = new Function("React", ts.transpileModule(declaration(handleTree, "AdminDataGridReorderHandle"), { compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 } }).outputText + "\nreturn AdminDataGridReorderHandle;")({ createElement });
  const ImageField = () => null;
  const Picker = () => null;
  const Stub = () => null;
  const rows = ["a", "b", "c"].map(key => ({ key, url: `/${key}.webp`, alt: `Alt ${key}`, caption: `Caption ${key}` }));
  function fixture({ controlled = false, runtimePending = false, nativePending = false, fieldsetPending = false, fieldErrors = {}, ownerSource = gallerySource, ...ports } = {}) {
    let slots = [], cursor = 0, effects = [], rendered, controlledRows = rows.map(item => ({ ...item })), controlledCalls = 0, dirtySignals = 0;
    const flags = { runtimePending, nativePending, fieldsetPending };
    const state = initializer => {
      const index = cursor++;
      if (!(index in slots)) slots[index] = typeof initializer === "function" ? initializer() : initializer;
      return [slots[index], update => { slots[index] = typeof update === "function" ? update(slots[index]) : update; }];
    };
    const ref = initial => { const index = cursor++; if (!(index in slots)) slots[index] = { current: initial }; return slots[index]; };
    const effect = (callback, deps) => {
      const index = cursor++, previous = slots[index];
      if (!previous || deps.some((value, itemIndex) => value !== previous[itemIndex])) effects.push(callback);
      slots[index] = deps;
    };
    const Element = class {};
    const activeGallery = ownerSource === gallerySource ? compiledGallery : ts.transpileModule(["parsePaths", "normalizeItems", "resolveDefaultItems", "getDefaultKey", "AdminMediaGalleryField"].map(name => declaration(tree("Gallery.tsx", ownerSource), name)).join("\n"), { compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 } }).outputText;
    const Gallery = new Function("React", "useState", "useRef", "useLayoutEffect", "useFormStatus", "useOptionalAdminFormRuntime", "useAdminMediaReferenceState", "AdminDataGridReorderHandle", "AdminMediaImageField", "AdminMediaPickerModal", "AdminCard", "AdminModuleSectionHeader", "AdminMediaSlotGuidance", "AdminFormError", "ADMIN_PREMIUM_HEADER_CHARCOAL_SURFACE_CLASS_NAME", "Element", "Node", activeGallery + "\nreturn AdminMediaGalleryField;")(
      { createElement, Fragment }, state, ref, effect, () => ({ pending: flags.nativePending }), () => ({ pending: flags.runtimePending, fieldErrors }), () => ({ available: true, deleted: [], missing: [], originals: [] }), Handle, ImageField, Picker, Stub, Stub, Stub, Stub, "canonical-charcoal", Element, Element,
    );
    const nodes = () => {
      const result = [];
      const visit = value => {
        if (!isValidElement(value)) return;
        result.push(value);
        for (const child of Children.toArray(value.props.children)) visit(child);
        if (value.props.previewOverlay) visit(value.props.previewOverlay);
      };
      visit(rendered); return result;
    };
    const render = () => {
      cursor = 0; effects = [];
      const identity = (item, index) => createElement("input", { key: item.key, type: "hidden", name: "domain_identity", value: `id-${item.key}`, "data-native-index": index });
      rendered = Gallery({ label: "Gallery", name: "gallery_url", valueMode: "items", altName: "gallery_alt", captionName: "gallery_caption", focusTargetId: "gallery-focus", altFocusTargetId: "gallery-alt-focus", ...(controlled ? { controlledItems: controlledRows, onItemsChange: update => { controlledRows = update(controlledRows); controlledCalls++; }, renderItemProjection: identity } : { defaultItems: rows }), ...ports });
      for (const node of nodes()) {
        if (node.props.ref) node.props.ref.current = node.type === "input" ? { dispatchEvent: event => { assert.equal(event.type, "input"); assert.equal(event.bubbles, true); dirtySignals++; } } : { closest: selector => { assert.equal(selector, "fieldset:disabled"); return flags.fieldsetPending ? {} : null; } };
      }
      for (const callback of effects) callback();
      return rendered;
    };
    render();
    return { nodes, render, flags, images: () => nodes().filter(node => node.type === ImageField), handles: () => nodes().filter(node => node.type === Handle), cards: () => nodes().filter(node => node.props["data-admin-media-gallery-card"] === "image"), action: name => nodes().filter(node => node.props["data-admin-media-gallery-action"] === name), picker: () => nodes().find(node => node.type === Picker), read: () => ({ controlledRows, controlledCalls, dirtySignals }) };
  }
  const event = () => ({ prevented: 0, stopped: 0, dataTransfer: { effectAllowed: "", dropEffect: "", setData() {} }, preventDefault() { this.prevented++; }, stopPropagation() { this.stopped++; } });
  const tuples = test => test.images().map(node => ({ url: node.props.value, alt: node.props.altValue, caption: node.props.captionValue }));
  const expected = order => order.map(key => { const row = rows.find(item => item.key === key); return { url: row.url, alt: row.alt, caption: row.caption }; });
  const order = (test, value) => assert.deepEqual(tuples(test), expected(value));
  check("Gallery omitted functional defaults and ordered path projection remain unchanged; controlled identity permits repeated URLs", () => {
    const bindings = allNodes(galleryTree).filter(node => ts.isBindingElement(node));
    for (const [name, value] of [["enableDragDrop", "false"], ["dragFromImage", "false"], ["allowAdd", "true"], ["allowReplace", "true"], ["allowRemove", "true"], ["allowReorder", "true"], ["showAlt", "true"], ["showCaption", "true"], ["selectionMode", '"single"'], ["density", '"default"'], ["presentation", '"default"'], ["actionPresentation", '"default"']]) assert.equal(bindings.find(node => node.name.getText(galleryTree) === name)?.initializer?.getText(galleryTree), value, `Omitted ${name}`);
    const paths = fixture({ valueMode: "paths", defaultValue: "/first.webp\n/second.webp", defaultItems: undefined });
    const projection = () => paths.nodes().find(node => node.type === "input" && node.props.name === "gallery_url").props.value;
    assert.equal(projection(), "/first.webp\n/second.webp");
    paths.action("move-down")[0].props.onClick(); paths.render(); assert.equal(projection(), "/second.webp\n/first.webp");
    const duplicates = fixture({ controlledItems: [{ ...rows[0], key: "persisted-1" }, { ...rows[0], key: "persisted-2", alt: "Distinct Alt" }], onItemsChange: () => {}, controlled: false });
    assert.equal(duplicates.images().length, 2);
    assert.deepEqual(duplicates.cards().map(node => node.props["data-gallery-item-key"]), ["persisted-1", "persisted-2"]);
    assert.equal(duplicates.images()[1].props.altValue, "Distinct Alt");
  });
  check("Actual Gallery owned and controlled modes move full tuples through arrows, shared keyboard handle and native image drag", () => {
    for (const controlled of [false, true]) {
      const test = fixture({ controlled, enableDragDrop: true, dragFromImage: true });
      order(test, ["a", "b", "c"]);
      assert.equal(test.action("move-up")[0].props.disabled, true);
      assert.equal(test.action("move-down")[2].props.disabled, true);
      test.action("move-down")[0].props.onClick(); test.render(); order(test, ["b", "a", "c"]);
      assert.equal(test.read().dirtySignals, 1);
      const keyEvent = { key: "End", preventDefault() {} };
      Handle(test.handles()[1].props).props.onKeyDown(keyEvent); test.render(); order(test, ["b", "c", "a"]);
      const start = event(); test.images()[2].props.previewSurfaceProps.onDragStart(start);
      assert.equal(start.dataTransfer.effectAllowed, "move");
      const drop = event(); test.cards()[0].props.onDragOver(drop); test.cards()[0].props.onDrop(drop); test.render(); order(test, ["a", "b", "c"]);
      assert.equal(drop.prevented, 2); assert.equal(test.read().dirtySignals, 3);
      if (controlled) {
        assert.equal(test.read().controlledCalls, 3);
        assert.deepEqual(test.nodes().filter(node => node.type === "input" && node.props.name === "domain_identity").map(node => node.props.value), ["id-a", "id-b", "id-c"]);
      }
      const before = test.read().dirtySignals;
      test.action("move-up")[0].props.onClick(); test.action("move-down")[2].props.onClick();
      test.render(); order(test, ["a", "b", "c"]); assert.equal(test.read().dirtySignals, before);
      const external = event(); test.cards()[1].props.onDrop(external); test.render(); order(test, ["a", "b", "c"]); assert.equal(external.prevented, 0);
    }
  });
  check("Actual Gallery honors functional flags and locks native drag, keyboard, picker and tuple updates during every existing Pending owner", () => {
    for (const lock of ["runtimePending", "nativePending", "fieldsetPending", "disabled"]) {
      const test = fixture({ controlled: true, enableDragDrop: true, dragFromImage: true, [lock]: true });
      test.action("move-down")[0].props.onClick();
      Handle(test.handles()[0].props).props.onKeyDown({ key: "End", preventDefault() {} });
      const start = event(); test.images()[0].props.previewSurfaceProps.onDragStart(start); assert.equal(start.prevented, 1);
      test.cards()[2].props.onDrop(event());
      test.images()[0].props.onRemove(); test.images()[0].props.onReplace(); test.images()[0].props.onAltValueChange("Changed");
      test.action("add")[0].props.onClick(); test.picker().props.onSelect("/changed.webp");
      test.render(); order(test, ["a", "b", "c"]); assert.equal(test.read().controlledCalls, 0); assert.equal(test.read().dirtySignals, 0);
    }
    const omitted = fixture();
    assert.equal(omitted.handles().length, 0); assert.equal(omitted.images()[0].props.previewSurfaceProps, undefined);
    const blocked = fixture({ allowReorder: false, enableDragDrop: true, dragFromImage: true });
    assert.equal(blocked.handles().length, 0); assert.equal(blocked.action("move-up").length, 0);
    assert.equal(blocked.images()[0].props.previewSurfaceProps, undefined);
    const interrupted = fixture({ controlled: true, enableDragDrop: true, dragFromImage: true });
    interrupted.images()[0].props.previewSurfaceProps.onDragStart(event()); interrupted.flags.fieldsetPending = true;
    interrupted.cards()[2].props.onDrop(event()); interrupted.flags.fieldsetPending = false;
    interrupted.cards()[2].props.onDrop(event()); interrupted.render(); order(interrupted, ["a", "b", "c"]);
  });
  check("Controlled Gallery retains domain add/remove confirmation hooks and picker cancellation without owning a second ordered collection", () => {
    let requestedAdd = 0, requestedRemove = null;
    const test = fixture({ controlled: true, onRequestAdd: () => { requestedAdd++; }, onRequestRemove: key => { requestedRemove = key; } });
    test.action("add")[0].props.onClick(); test.images()[1].props.onRemove(); test.render();
    assert.equal(requestedAdd, 1); assert.equal(requestedRemove, "b"); order(test, ["a", "b", "c"]);
    assert.equal(test.read().controlledCalls, 0, "Domain confirms removal before the only item authority changes");
    test.images()[0].props.onReplace(); test.render(); assert.equal(test.picker().props.open, true);
    test.picker().props.onClose(); test.render(); assert.equal(test.picker().props.open, false); order(test, ["a", "b", "c"]);
    assert.equal(test.read().controlledCalls, 0);
    test.images()[0].props.onReplace(); test.render(); test.picker().props.onSelect("/replacement.webp"); test.render();
    assert.equal(test.read().controlledRows[0].key, "a"); assert.equal(test.read().controlledRows[0].url, "/replacement.webp"); assert.equal(test.read().controlledRows[0].alt, "Alt a");
    assert.equal(test.read().controlledCalls, 1);
  });
  check("Gallery default and domain error aliases retain native field names and the same actionable aggregate focus", () => {
    for (const custom of [false, true]) {
      const imageKey = custom ? "project_images" : "gallery_url", altKey = custom ? "project_image_alt" : "gallery_alt";
      const test = fixture({ controlled: custom, ...(custom ? { errorName: imageKey, altErrorName: altKey } : {}), fieldErrors: { [imageKey]: ["Image error"], [altKey]: ["Alt error"] } });
      assert.equal(test.nodes()[0].props["aria-describedby"], `${imageKey}-error ${altKey}-error`);
      assert.equal(test.images()[0].props.name, "gallery_url"); assert.equal(test.images()[0].props.altName, "gallery_alt");
      assert.equal(test.images()[0].props.ariaInvalid, true); assert.equal(test.images()[0].props.ariaDescribedBy, `${imageKey}-error`);
      assert.equal(test.images()[0].props.altDescribedBy, `${altKey}-error`);
      assert.equal(test.nodes().filter(node => node.type === Stub && node.props.name === imageKey).length, 1);
      assert.equal(test.nodes().filter(node => node.type === Stub && node.props.name === altKey).length, 1);
    }
  });
  console.log(JSON.stringify({ status: "pass", count: checks.length, checks, scope: "Actual shared Gallery function/callbacks, shared handle and bounded source contracts; authenticated browser/save/reload and named Content ID schema remain Pending.", globalClosed: false }));
  if (returnHarness) return { fixture, tree, allNodes, declaration, gallerySource, heroSource };
}

async function verifyHeroSpecializedOwnerCapabilities() {
  const assert = strictAssert;
  const { fixture: galleryFixture, tree, allNodes, declaration, gallerySource, heroSource } = verifyMediaOwnerCapabilities(true);
  const read = file => readFileSync(resolve(file), "utf8");
  const sourceFiles = ["src/app/admin/pages-blocks/blocks/hero/[id]/HeroEditClient.tsx", "src/app/admin/pages-blocks/blocks/hero/[id]/HeroCtaFields.tsx", "src/components/admin/page-blocks/ContentModuleEditClient.tsx", "src/components/admin/page-blocks/editors/ProjectsHubHeroModuleEditor.tsx", "src/components/admin/media/AdminMediaGalleryField.tsx", "src/components/admin/media/AdminMediaPickerModal.tsx", "src/components/admin/ui/AdminLinkField.tsx", "src/components/admin/ui/AdminLinkPicker.tsx", "src/components/admin/VenesiaModal.tsx", "src/lib/admin/admin-ui-styles.ts"];
  const hashes = () => sourceFiles.map(file => ({ file, hash: createHash("sha256").update(read(file)).digest("hex") }));
  const beforeHashes = hashes();
  const checks = [];
  const check = (name, verify) => { verify(); checks.push(name); console.log(`PASS ${name}`); };
  const loader = createJiti(import.meta.url, { fsCache: false });
  const [styles, linkValues, linkFields, menuBridge] = await Promise.all([
    loader.import("../src/lib/admin/admin-ui-styles.ts"), loader.import("../src/lib/admin/links/serialize.ts"),
    loader.import("../src/lib/admin/links/form-fields.ts"), loader.import("../src/lib/admin/links/menu-bridge.ts"),
  ]);
  const compile = (source, names, bindings) => {
    const sourceFile = tree("specialized-owner.tsx", source);
    const code = names.map(name => declaration(sourceFile, name)).join("\n");
    return new Function("React", ...Object.keys(bindings), `${ts.transpileModule(code, { compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 } }).outputText}\nreturn ${names.at(-1)};`)({ createElement, Fragment }, ...Object.values(bindings));
  };
  const walk = value => {
    const result = [];
    const visit = node => {
      if (!isValidElement(node)) return;
      result.push(node);
      for (const child of Children.toArray(node.props.children)) visit(child);
      if (node.props.footer) visit(node.props.footer);
    };
    visit(value); return result;
  };
  const text = value => typeof value === "string" ? value : isValidElement(value) ? Children.toArray(value.props.children).map(text).join("") : "";
  const Stub = () => null;
  const Gallery = () => null, Cta = () => null, Link = () => null;
  const heroTree = tree("Hero.tsx", heroSource);
  const property = (node, name) => node.properties.find(item => ts.isPropertyAssignment(item) && item.name.getText(heroTree) === name)?.initializer;
  const tabs = allNodes(heroTree).find(node => ts.isJsxAttribute(node) && node.name.getText(heroTree) === "tabs");
  assert.ok(tabs && ts.isJsxExpression(tabs.initializer) && ts.isArrayLiteralExpression(tabs.initializer.expression));
  const tabContent = id => property(tabs.initializer.expression.elements.find(node => ts.isObjectLiteralExpression(node) && property(node, "id")?.text === id), "content").getText(heroTree);
  const mediaMount = compile(`function ActualHeroMedia({variant}) { const isProjectDetail=variant==="project-detail",isProjectsHub=variant==="projects-hub",guidanceVariant=variant,imageComposition="single",imagesText="/first.webp\\n/second.webp",mobileImagesText="/mobile.webp",previewPath="/isolated";return (${tabContent("media")}); }`, ["ActualHeroMedia"], {
    AdminFormGrid: Stub, AdminCard: Stub, AdminFormListboxSelect: Stub, HeroRenderedAreaCard: Stub, AdminImagePathListField: Gallery,
    HERO_IMAGE_COMPOSITION_OPTIONS_AR: [], resolveHeroMediaSlot,
  });
  const ctaSource = read("src/app/admin/pages-blocks/blocks/hero/[id]/HeroCtaFields.tsx");
  check("Specialized owner imports resolve to canonical modules and reject same-name local implementation substitutions", () => {
    const canonicalImport = (source, localName, modulePath) => {
      const ownerTree = tree("owner-imports.tsx", source);
      return ownerTree.statements.some(node => ts.isImportDeclaration(node) && node.moduleSpecifier.text === modulePath &&
        (node.importClause?.name?.text === localName || node.importClause?.namedBindings && ts.isNamedImports(node.importClause.namedBindings) && node.importClause.namedBindings.elements.some(element => element.name.text === localName)));
    };
    const entries = [
      [heroSource, "AdminImagePathListField", "../../../../../../components/admin/page-blocks/AdminImagePathListField"],
      [gallerySource, "AdminMediaImageField", "./AdminMediaImageField"], [gallerySource, "AdminMediaPickerModal", "./AdminMediaPickerModal"],
      [read("src/components/admin/media/AdminMediaPickerModal.tsx"), "VenesiaModal", "../VenesiaModal"],
      [read("src/components/admin/media/AdminMediaPickerModal.tsx"), "MediaLibraryCore", "./MediaLibraryCore"],
      [ctaSource, "AdminLinkField", "../../../../../../components/admin/ui"],
      [read("src/components/admin/ui/AdminLinkField.tsx"), "AdminLinkPicker", "./AdminLinkPicker"],
      [read("src/components/admin/ui/AdminLinkPicker.tsx"), "VenesiaModal", "../VenesiaModal"],
    ];
    for (const [source, name, path] of entries) {
      assert.ok(canonicalImport(source, name, path), `${name} canonical owner import`);
      assert.ok(!canonicalImport(source.replaceAll(`"${path}"`, '"./LocalPresentationOwner"'), name, path), `${name} parallel owner path rejected`);
    }
    const barrelTree = tree("ui/index.ts", read("src/components/admin/ui/index.ts"));
    const canonicalBarrel = sourceFile => sourceFile.statements.some(node => ts.isExportDeclaration(node) && node.moduleSpecifier?.text === "./AdminLinkField" && node.exportClause && ts.isNamedExports(node.exportClause) && node.exportClause.elements.some(element => element.name.text === "AdminLinkField" && element.propertyName?.text === "default"));
    assert.ok(canonicalBarrel(barrelTree));
    assert.ok(!canonicalBarrel(tree("ui/index.ts", barrelTree.getFullText().replace('"./AdminLinkField"', '"./LocalLinkField"'))));
  });
  const ctaMount = compile(ctaSource, ["HeroCtaFields"], { AdminFormGrid: Stub, AdminFormField: Stub, AdminLinkField: Link, ModuleEditorSection: Stub, AdminModuleTabIcon: Stub, HeroVisibilityAlignRow: Stub, fieldClassName: () => "shared-field", MODULE_EDITOR_TERMINOLOGY });
  const initialLink = { link_kind: "internal", linked_type: "pages", linked_id: 42, href: "/projects", anchor: "existing", target: "_self" };
  const buttonMount = compile(`function ActualHeroButtons({variant}){const isProjectDetail=variant==="project-detail",isProjectsHub=variant==="projects-hub",config={primaryCtaLabel:"Primary",secondaryCtaLabel:"Secondary"},projectsHubConfig=config,controls=resolveHeroContentControls({}),primaryCtaLink=initialLink,secondaryCtaLink=initialLink;return (${tabContent("buttons")});}`, ["ActualHeroButtons"], {
    HeroCtaFields: Cta, HeroVisibilityAlignRow: Stub, AdminModuleTabIcon: Stub, HeroElementOrderEditor: Stub, resolveHeroContentControls, initialLink,
  });
  const hubSource = read("src/components/admin/page-blocks/ContentModuleEditClient.tsx");
  const hubTree = tree("Hub.tsx", hubSource);
  const hubCta = allNodes(hubTree).find(node => ts.isJsxSelfClosingElement(node) && node.tagName.getText(hubTree) === "HeroCtaFields");
  const hubMount = compile(`function ActualHubButtons(){const config={primaryCtaLabel:"Open",showCta:true,ctaBold:false,ctaAlignment:"right"};return (${hubCta.getText(hubTree)});}`, ["ActualHubButtons"], { HeroCtaFields: Cta });
  const mediaConsumers = ["home-cinematic", "internal-page"].flatMap(variant => walk(mediaMount({ variant })).filter(node => node.type === Gallery).map(node => ({ variant, props: node.props })));
  const linkConsumers = ["home-cinematic", "internal-page"].flatMap(variant => walk(buttonMount({ variant })).filter(node => node.type === Cta).flatMap(node => walk(ctaMount(node.props)).filter(child => child.type === Link).map(child => ({ variant, props: child.props }))));
  check("Actual Hero specialized mounts classify four image galleries and four manual Link Fields; domain-backed Detail/Hub do not gain manual Pickers", () => {
    assert.equal(mediaConsumers.length, 4); assert.equal(linkConsumers.length, 4);
    assert.equal(walk(mediaMount({ variant: "project-detail" })).filter(node => node.type === Gallery).length, 0);
    assert.equal(walk(buttonMount({ variant: "project-detail" })).filter(node => node.type === Cta).length, 0);
    assert.equal(walk(mediaMount({ variant: "projects-hub" })).filter(node => node.type === Gallery).length, 0);
    const physicalHub = walk(buttonMount({ variant: "projects-hub" })).find(node => node.type === Cta);
    assert.equal(physicalHub.props.linkSource, "project-domain");
    assert.equal(walk(ctaMount(physicalHub.props)).filter(node => node.type === Link).length, 0);
    const hub = walk(hubMount()).find(node => node.type === Cta);
    assert.equal(hub.props.linkSource, "project-domain"); assert.equal(walk(ctaMount(hub.props)).filter(node => node.type === Link).length, 0);
    const hubDomain = read("src/components/admin/page-blocks/editors/ProjectsHubHeroModuleEditor.tsx");
    assert.ok(!/Admin(?:Media|ImagePathList|LinkPicker|LinkField)/u.test(hubDomain));
    for (const { props } of mediaConsumers) {
      assert.ok(["images", "mobile_images"].includes(props.name)); assert.equal(props.density, "compact"); assert.equal(props.actionPresentation, "card");
      assert.equal(props.showGuidance, false); assert.equal(props.showReferenceLabel, false); assert.ok(props.mediaSlot);
    }
    for (const { props } of linkConsumers) { assert.equal(props.presentation, "inline"); assert.equal(props.actionPresentation, "bare"); assert.equal(props.controlSize, "compact"); assert.equal(props.anchorLayout, "inline"); }
  });
  const modalSource = read("src/components/admin/VenesiaModal.tsx");
  function renderModal(props, modalStyles = styles) {
    const Modal = compile(modalSource, ["VenesiaModal"], {
      useClientMounted: () => true, useId: () => "isolated-modal-id", useRef: value => ({ current: value }), useEffect: () => {}, useAdminFeedbackModalHost: () => ({ current: null }),
      createPortal: value => value, document: { body: {} }, ADMIN_MODAL: modalStyles.ADMIN_MODAL, ADMIN_MODAL_COMPACT: modalStyles.ADMIN_MODAL_COMPACT, ADMIN_MODAL_SIZES: modalStyles.ADMIN_MODAL_SIZES, VENESIA_SCROLLBAR_VISUAL_CLASSES: "shared-scrollbar",
    });
    return Modal(props);
  }
  const Modal = () => null, Library = () => null;
  const pickerSource = read("src/components/admin/media/AdminMediaPickerModal.tsx");
  const mediaPicker = compile(pickerSource, ["AdminMediaPickerModal"], { VenesiaModal: Modal, MediaLibraryCore: Library, VENESIA_SCROLLBAR_VISUAL_CLASSES: "shared-scrollbar" });
  const galleryProjection = test => test.nodes().filter(node => node.type === "input" && node.props.name).map(node => [node.props.name, node.props.value]);
  const modalProbe = { ...styles, ADMIN_MODAL: { ...styles.ADMIN_MODAL, panel: `${styles.ADMIN_MODAL.panel} hero-specialized-modal-probe` } };
  check("One existing Modal owner token reaches every actual Hero image-picker chain with original path order and owner-controlled add/replace/cancel", () => {
    for (const { props } of mediaConsumers) {
      const test = galleryFixture({ valueMode: "paths", defaultItems: undefined, altName: undefined, captionName: undefined, ...props });
      const original = galleryProjection(test);
      assert.equal(test.picker().props.open, false);
      test.action("add")[0].props.onClick(); test.render();
      const open = mediaPicker(test.picker().props), modal = walk(open).find(node => node.type === Modal), core = walk(open).find(node => node.type === Library);
      assert.equal(modal.props.closeOnEscape, true); assert.equal(modal.props.size, "xl"); assert.equal(core.props.mode, "select-one"); assert.equal(core.props.initialKind, "image");
      const base = walk(renderModal(modal.props)).find(node => node.props.role === "dialog");
      const changed = walk(renderModal(modal.props, modalProbe)).find(node => node.props.role === "dialog");
      assert.ok(changed.props.className.includes("hero-specialized-modal-probe")); assert.equal(changed.props.className.replace(" hero-specialized-modal-probe", ""), base.props.className);
      core.props.onCancelSelection(); test.render(); assert.deepEqual(galleryProjection(test), original); assert.equal(test.picker().props.open, false);
      test.action("add")[0].props.onClick(); test.render();
      walk(mediaPicker(test.picker().props)).find(node => node.type === Library).props.onConfirmSelection(["/added.webp"]); test.render();
      assert.equal(galleryProjection(test)[0][1], `${props.defaultValue}\n/added.webp`); assert.equal(test.picker().props.open, false);
      test.images()[0].props.onReplace(); test.render();
      walk(mediaPicker(test.picker().props)).find(node => node.type === Library).props.onConfirmSelection(["/replacement.webp"]); test.render();
      assert.equal(galleryProjection(test)[0][1], ["/replacement.webp", ...props.defaultValue.split("\n").slice(1), "/added.webp"].join("\n"));
    }
  });
  check("Gallery adoption negatives reject a lost shared re-export or local picker bypass without changing specialized defaults", () => {
    const galleryTree = tree("Gallery.tsx", gallerySource);
    const modalCalls = allNodes(galleryTree).filter(node => ts.isJsxSelfClosingElement(node) && node.tagName.getText(galleryTree) === "AdminMediaPickerModal");
    const usesPicker = source => allNodes(tree("Gallery.tsx", source)).some(node => ts.isJsxSelfClosingElement(node) && node.tagName.getText() === "AdminMediaPickerModal");
    assert.equal(modalCalls.length, 1); assert.ok(usesPicker(gallerySource)); assert.ok(!usesPicker(gallerySource.replaceAll("AdminMediaPickerModal", "LocalImagePicker")));
    const bridge = read("src/components/admin/page-blocks/AdminImagePathListField.tsx").trim();
    const adoptedBridge = source => source === 'export { default } from "../media/AdminMediaGalleryField";';
    assert.ok(adoptedBridge(bridge)); assert.ok(!adoptedBridge(bridge.replace("AdminMediaGalleryField", "LocalGallery")));
    assert.equal(mediaPicker({ open: false }), null);
  });
  const fieldSource = read("src/components/admin/ui/AdminLinkField.tsx");
  const linkPickerSource = read("src/components/admin/ui/AdminLinkPicker.tsx");
  const linkTree = tree("LinkField.tsx", fieldSource), pickerTree = tree("LinkPicker.tsx", linkPickerSource);
  const fieldDeclarations = linkTree.statements.filter(node => !ts.isImportDeclaration(node) && !ts.isExportDeclaration(node) && !ts.isTypeAliasDeclaration(node)).map(node => node.getText(linkTree).replace(/^export default /u, "")).join("\n");
  const pickerDeclarations = pickerTree.statements.filter(node => !ts.isImportDeclaration(node) && !ts.isExportDeclaration(node) && !ts.isTypeAliasDeclaration(node)).map(node => node.getText(pickerTree).replace(/^export default /u, "")).join("\n");
  function hookFixture(code, exportName, props, extra = {}) {
    let slots = [], cursor = 0, rendered;
    const state = initial => { const index = cursor++; if (!(index in slots)) slots[index] = typeof initial === "function" ? initial() : initial; return [slots[index], next => { slots[index] = typeof next === "function" ? next(slots[index]) : next; }]; };
    const ref = initial => { const index = cursor++; if (!(index in slots)) slots[index] = { current: initial }; return slots[index]; };
    const forbidden = () => { throw new Error("Specialized owner proof must not call a hosted provider"); };
    const bindings = { useState: state, useRef: ref, useMemo: fn => fn(), useCallback: fn => fn, useEffect: () => {}, unstable_rethrow: error => { throw error; }, ...linkValues, ...linkFields, ...menuBridge,
      useOptionalAdminFormRuntime: () => null,
      readRecentAdminLinks: () => [], pushRecentAdminLink: () => {}, resolveAdminLinkAjax: async value => ({ ok: true, display: { kind: value.link_kind, kindLabel: "Isolated", title: "Isolated", publicPath: value.href } }),
      browseAdminLinksAjax: forbidden, browseMenuItemsPickerAjax: forbidden, browseMenusPickerAjax: forbidden, browseTopicCategoriesPickerAjax: forbidden,
      AdminFormField: Stub, AdminActionButton: Stub, AdminLinkPicker: Modal, AdminDataGridActionIcon: Stub, adminFormFieldClassName: styles.adminFormFieldClassName, adminFormLabelClassName: styles.adminFormLabelClassName, adminFormHintClassName: styles.adminFormHintClassName,
      VenesiaModal: Modal, AdminFormSwitch: Stub, AdminModalCancelButton: Stub, AdminModalPrimaryButton: Stub, AdminMediaPickerModal: Stub, ...extra };
    const entries = Object.entries(bindings).filter(([name]) => name !== "default" && /^[A-Za-z_$][\w$]*$/u.test(name));
    const Owner = new Function("React", ...entries.map(([name]) => name), `${ts.transpileModule(code, { compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 } }).outputText}\nreturn ${exportName};`)({ createElement, Fragment }, ...entries.map(([, value]) => value));
    const render = () => { cursor = 0; rendered = Owner(props); return rendered; };
    render(); return { render, nodes: () => walk(rendered) };
  }
  const linkProjection = test => test.nodes().filter(node => node.type === "input" && node.props.name).map(node => [node.props.name, node.props.value]);
  check("One existing Modal token reaches every actual manual Hero Link Field/Picker chain; cancel/select/Anchor/clear preserve native identity", () => {
    for (const { props } of linkConsumers) {
      const field = hookFixture(fieldDeclarations, "AdminLinkField", props);
      const original = linkProjection(field);
      assert.equal(original.length, 7); assert.equal(original[0][0], `${props.prefix}_link_kind`);
      field.nodes().find(node => node.type === Stub && node.props.size === "icon").props.onClick(); field.render();
      const mount = field.nodes().find(node => node.type === Modal);
      assert.equal(mount.props.initialValue.linked_id, 42);
      const picker = hookFixture(pickerDeclarations, "AdminLinkPicker", mount.props);
      const modal = picker.nodes().find(node => node.type === Modal);
      assert.equal(modal.props.closeOnEscape, true); assert.equal(modal.props.size, "lg");
      const base = walk(renderModal(modal.props)).find(node => node.props.role === "dialog");
      const changed = walk(renderModal(modal.props, modalProbe)).find(node => node.props.role === "dialog");
      assert.ok(changed.props.className.includes("hero-specialized-modal-probe")); assert.equal(changed.props.className.replace(" hero-specialized-modal-probe", ""), base.props.className);
      modal.props.onClose(); field.render(); assert.deepEqual(linkProjection(field), original);
      field.nodes().find(node => node.type === Stub && node.props.size === "icon").props.onClick(); field.render();
      field.nodes().find(node => node.type === Modal).props.onSelect({ link_kind: "internal", linked_type: "pages", linked_id: 73, href: "/selected", anchor: "new", target: "_blank" }); field.render();
      const selected = new FormData(); for (const [name, value] of linkProjection(field)) selected.append(name, value);
      const parsed = linkFields.parseAdminLinkFromFormData(selected, props.prefix);
      assert.equal(parsed.linked_id, 73); assert.equal(parsed.anchor, "existing"); assert.equal(parsed.target, "_blank"); assert.equal(parsed.href, "/selected");
      field.nodes().find(node => node.type === Stub && node.props.variant === "danger-ghost").props.onClick(); field.render();
      const cleared = new FormData(); for (const [name, value] of linkProjection(field)) cleared.append(name, value);
      assert.equal(linkFields.parseAdminLinkFromFormData(cleared, props.prefix).link_kind, "none");
    }
  });
  check("Actual Link Picker rejects empty confirmation and commits valid external links without changing field bindings", () => {
    let selection, closes = 0;
    const picker = hookFixture(pickerDeclarations, "AdminLinkPicker", { open: true, initialValue: { link_kind: "anchor", href: "", anchor: "" }, onClose: () => closes++, onSelect: value => { selection = value; } });
    picker.nodes().find(node => node.type === Stub && text(node) === "اعتماد الرابط").props.onClick(); picker.render();
    assert.equal(selection, undefined); assert.equal(closes, 0); assert.ok(picker.nodes().some(node => text(node) === "اختر عنصرًا أو أكمل بيانات الرابط."));
    const valid = hookFixture(pickerDeclarations, "AdminLinkPicker", { open: true, initialValue: { link_kind: "external", href: "https://isolated.example/hero", target: "_blank" }, onClose: () => closes++, onSelect: value => { selection = value; } });
    valid.nodes().find(node => node.type === Stub && text(node) === "اعتماد الرابط").props.onClick(); valid.render();
    assert.deepEqual(selection, { link_kind: "external", href: "https://isolated.example/hero", target: "_blank" }); assert.equal(closes, 1);
  });
  check("Specialized owner negatives detect local picker/Modal bypasses and all single-owner probes leave Product source unchanged", () => {
    const delegates = (source, tag) => allNodes(tree("owner.tsx", source)).some(node => (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) && node.tagName.getText() === tag);
    assert.ok(delegates(fieldSource, "AdminLinkPicker")); assert.ok(!delegates(fieldSource.replaceAll("AdminLinkPicker", "LocalPicker"), "AdminLinkPicker"));
    for (const source of [pickerSource, linkPickerSource]) { assert.ok(delegates(source, "VenesiaModal")); assert.ok(!delegates(source.replaceAll("VenesiaModal", "LocalModal"), "VenesiaModal")); }
    assert.deepEqual(hashes(), beforeHashes);
  });
  console.log(JSON.stringify({ status: "PASS", specializedChecks: checks.length, checks, actualMediaMounts: mediaConsumers.map(({ variant, props }) => ({ variant, name: props.name })), actualManualLinkMounts: linkConsumers.map(({ variant, props }) => ({ variant, prefix: props.prefix })), modalPropagationComparisons: mediaConsumers.length + linkConsumers.length, productSourceHashesUnchanged: sourceFiles.length, scope: "Actual consumer JSX, actual Gallery/LinkField/Picker/Modal functions and callbacks; isolated provider responses, no hosted writes. DOM focus/Keyboard/Geometry and real permissions remain separate evidence.", globalClosed: false }));
}

await verifyHeroSpecializedOwnerCapabilities();

function assert(condition, message) {
  if (!condition) {
    console.error(`FAIL: ${message}`);
    process.exitCode = 1;
  } else {
    console.log(`PASS: ${message}`);
  }
}

// Legacy empty config defaults
const legacy = resolveHeroContentControls({});
assert(
  legacy.showEyebrow &&
    legacy.showTitle &&
    legacy.showHighlight &&
    legacy.showSubtitle,
  "legacy shows all elements",
);
assert(
  legacy.titleBold === true && legacy.eyebrowBold === false,
  "legacy bold defaults",
);
assert(
  legacy.highlightBold === false && legacy.subtitleBold === false,
  "highlight/subtitle bold defaults",
);
assert(
  legacy.eyebrowAlignment === "right" && legacy.titleAlignment === "right",
  "legacy alignment right",
);
assert(
  JSON.stringify(legacy.heroElementOrder) ===
    JSON.stringify(DEFAULT_HERO_ELEMENT_ORDER),
  "default element order",
);

// Independent highlight/subtitle — parsing keeps both fields (render tests elsewhere)
assert(
  typeof legacy.showHighlight === "boolean" &&
    typeof legacy.showSubtitle === "boolean",
  "highlight and subtitle have independent show flags",
);

// Bool parsing
assert(
  parseOptionalBool("true") === true && parseOptionalBool("false") === false,
  "bool string parsing",
);
assert(
  parseOptionalBool(undefined) === undefined,
  "bool missing stays undefined",
);

// Alignment parsing
assert(parseHeroTextAlignment("left") === "left", "alignment left");
assert(parseHeroTextAlignment("junk") === "right", "alignment fallback");

// Order validation
assert(
  JSON.stringify(
    normalizeHeroElementOrder(["cta", "title", "cta", "bogus"]),
  ) ===
    JSON.stringify([
      "cta",
      "title",
      "eyebrow",
      "highlight",
      "subtitle",
      "description",
    ]),
  "order dedupe + append missing",
);
assert(
  JSON.stringify(normalizeHeroElementOrder('["subtitle","highlight"]')) ===
    JSON.stringify([
      "subtitle",
      "highlight",
      "eyebrow",
      "title",
      "description",
      "cta",
    ]),
  "order from JSON string",
);

// Legacy Explore data is read into the one canonical CTA contract.
const withLegacyExplore = resolveHeroContentControls({
  showExploreLink: false,
  exploreAlignment: "center",
  descriptionAlignment: "justify",
});
assert(
  withLegacyExplore.showCta === false,
  "legacy Explore visibility maps to CTA",
);
assert(
  withLegacyExplore.ctaAlignment === "center",
  "legacy Explore alignment maps to CTA",
);
assert(
  withLegacyExplore.descriptionAlignment === "justify",
  "description justify alignment",
);
assert(
  JSON.stringify(normalizeHeroElementOrder(["explore", "title"])) ===
    JSON.stringify([
      "cta",
      "title",
      "eyebrow",
      "highlight",
      "subtitle",
      "description",
    ]),
  "legacy Explore order maps to canonical CTA",
);

// Hidden reserved-space contract markers (static source check)
const heroSource = readFileSync(
  resolve("src/components/sections/DynamicHeroSection.tsx"),
  "utf8",
);
const projectDetailsHeroSource = readFileSync(
  resolve("src/components/projects/details/ProjectDetailsHero.tsx"),
  "utf8",
);
const heroVisibilitySource = readFileSync(
  resolve("src/components/admin/page-blocks/ModuleEditorPresentation.tsx"),
  "utf8",
);
const heroVisibilityAdapterSource = readFileSync(
  resolve(
    "src/app/admin/pages-blocks/blocks/hero/[id]/HeroVisibilityAlignRow.tsx",
  ),
  "utf8",
);
const heroEditorSource = readFileSync(
  resolve("src/app/admin/pages-blocks/blocks/hero/[id]/HeroEditClient.tsx"),
  "utf8",
);
const heroManagerSource = readFileSync(resolve("src/app/admin/pages-blocks/blocks/hero/HeroManagerClient.tsx"), "utf8");
const heroCtaEditorSource = readFileSync(
  resolve("src/app/admin/pages-blocks/blocks/hero/[id]/HeroCtaFields.tsx"),
  "utf8",
);
const heroOrderEditorSource = readFileSync(
  resolve(
    "src/app/admin/pages-blocks/blocks/hero/[id]/HeroElementOrderEditor.tsx",
  ),
  "utf8",
);
const adminLinkFieldSource = readFileSync(
  resolve("src/components/admin/ui/AdminLinkField.tsx"),
  "utf8",
);
const adminFormSwitchSource = readFileSync(
  resolve("src/components/admin/ui/AdminFormSwitch.tsx"),
  "utf8",
);
const adminTextFormatControlsSource = readFileSync(
  resolve("src/components/admin/ui/AdminTextFormatControls.tsx"),
  "utf8",
);
const heroTextFieldSource = readFileSync(
  resolve("src/app/admin/pages-blocks/blocks/hero/[id]/HeroTextFieldRow.tsx"),
  "utf8",
);
const projectsHubEditorSource = readFileSync(
  resolve("src/components/admin/page-blocks/editors/ProjectsHubHeroModuleEditor.tsx"),
  "utf8",
);
const mediaGuidanceSource = readFileSync(
  resolve("src/components/admin/media/AdminMediaSlotGuidance.tsx"),
  "utf8",
);
const mediaGallerySource = readFileSync(
  resolve("src/components/admin/media/AdminMediaGalleryField.tsx"),
  "utf8",
);
const mediaImageFieldSource = readFileSync(
  resolve("src/components/admin/media/AdminMediaImageField.tsx"),
  "utf8",
);

// Follow actual JSX ownership rather than the pre-adoption spelling of cards.
// These predicates also run against deliberate regressions below.
function heroCompositionAst(source) {
  const tree = ts.createSourceFile("HeroComposition.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const tags = [];
  const visit = node => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) tags.push(node);
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return {
    tree,
    tags: name => tags.filter(node => node.tagName.getText(tree) === name),
    attr: (node, name) => node.attributes.properties.find(attr => ts.isJsxAttribute(attr) && attr.name.getText(tree) === name)?.initializer?.getText(tree),
    has: (node, name) => node.attributes.properties.some(attr => ts.isJsxAttribute(attr) && attr.name.getText(tree) === name),
    inside: (node, parent) => node.pos > parent.pos && node.end < (ts.isJsxOpeningElement(parent) ? parent.parent.end : parent.end),
    canonical: (name, suffix) => tree.statements.some(node => ts.isImportDeclaration(node) &&
      ts.isStringLiteral(node.moduleSpecifier) && node.moduleSpecifier.text.endsWith(suffix) &&
      node.importClause?.namedBindings && ts.isNamedImports(node.importClause.namedBindings) &&
      node.importClause.namedBindings.elements.some(binding => binding.name.text === name && !binding.propertyName)),
  };
}

function hasCompactHeroSettings(source) {
  const row = source.slice(source.indexOf("export function ModuleEditorVisibilityAlignRow("), source.indexOf("export function ModuleEditorIdentitySection("));
  const ast = heroCompositionAst(row);
  const header = ast.tags("div").find(node => ast.attr(node, "data-module-editor-settings-header") === '""');
  const body = ast.tags("div").find(node => ast.attr(node, "data-module-editor-settings-body") === '""');
  const root = ast.tags("AdminCard").find(node => header && body && ast.inside(header, node) && ast.inside(body, node));
  const visibilityCalls = [];
  const visit = node => {
    if (ts.isCallExpression(node) && node.expression.getText(ast.tree) === "renderControls" && node.arguments[1]?.getText(ast.tree) === '"visibility"') visibilityCalls.push(node);
    ts.forEachChild(node, visit);
  };
  visit(ast.tree);
  const branch = call => {
    for (let parent = call.parent; parent; parent = parent.parent) if (ts.isConditionalExpression(parent)) return parent.condition.getText(ast.tree);
  };
  return Boolean(heroCompositionAst(source).canonical("AdminCard", "/ui") && root && header.end < body.pos &&
    ast.tags("AdminFormControlHeader").some(node => ast.inside(node, header) && ast.attr(node, "presentation") === '"compact-inline"') &&
    ast.attr(header, "className") === '"flex min-w-0 flex-wrap items-center gap-1"' &&
    row.includes('data-module-editor-settings-composition="compact-inline"') &&
    row.includes('renderControls(`تنسيق ${label}`, "format", "compact")') &&
    visibilityCalls.length === 2 && visibilityCalls.every(call => ast.inside(call, header)) &&
    visibilityCalls.some(call => branch(call) === "titleVisibility && enableVisibility") && visibilityCalls.some(call => branch(call) === "!titleVisibility && enableVisibility") &&
    row.includes("{submittedValues}") && !row.includes("controlsPlacement"));
}

function hasHeroVisibilityAdapterOwnership(source) {
  const ast = heroCompositionAst(source);
  const owner = ast.tree.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === "HeroVisibilityAlignRow");
  const row = ast.tags("ModuleEditorVisibilityAlignRow");
  const placement = row[0]?.attributes.properties.find(attribute => ts.isJsxAttribute(attribute) && attribute.name.getText(ast.tree) === "visibilityPlacement")?.initializer;
  const fallback = placement && ts.isJsxExpression(placement) ? placement.expression : undefined;
  return Boolean(ast.canonical("ModuleEditorVisibilityAlignRow", "/ModuleEditorPresentation") && owner?.body?.statements.length === 1 &&
    ts.isReturnStatement(owner.body.statements[0]) && row.length === 1 && ast.has(row[0], "visibilityPlacement") &&
    row[0].attributes.properties.length === 2 && row[0].attributes.properties.some(attribute => ts.isJsxSpreadAttribute(attribute) && attribute.expression.getText(ast.tree) === "props") &&
    fallback && ts.isBinaryExpression(fallback) && fallback.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken &&
    ts.isPropertyAccessExpression(fallback.left) && fallback.left.expression.getText(ast.tree) === "props" && fallback.left.name.text === "visibilityPlacement" &&
    ts.isStringLiteral(fallback.right) && fallback.right.text === "tools" &&
    owner.parameters[0]?.name.getText(ast.tree) === "props");
}

function hasHeroCtaSections(source) {
  const ast = heroCompositionAst(source);
  const row = ast.tags("HeroVisibilityAlignRow").find(node => ast.attr(node, "label") === '"تنسيق الأزرار"');
  const grid = ast.tags("AdminFormGrid").find(node => ast.attr(node, "columns") === "{2}" && row && ast.inside(node, row));
  const domainRow = ast.tags("HeroVisibilityAlignRow").find(node => ast.attr(node, "label") === '"زر فتح تفاصيل المشروع"');
  const domainField = ast.tags("AdminFormField").find(node => domainRow && ast.inside(node, domainRow) && ast.attr(node, "label") === "{null}");
  const placementOverrides = ast.tags("HeroVisibilityAlignRow").filter(node => ast.has(node, "visibilityPlacement"));
  return Boolean(ast.canonical("ModuleEditorSection", "/ModuleEditorPresentation") &&
    ["AdminFormGrid", "AdminFormField", "AdminLinkField"].every(name => ast.canonical(name, "/ui")) &&
    ast.canonical("MODULE_EDITOR_TERMINOLOGY", "/module-editor-presentation-contract") && grid && domainField &&
    placementOverrides.length === 0 &&
    ast.attr(domainField, "layout") === '"inline"' && ast.attr(domainField, "inlineControlWidth") === '"fill"' &&
    [row, domainRow].every(ctaRow => ast.attr(ctaRow, "showName") === '"show_cta"' && ast.attr(ctaRow, "alignmentName") === '"cta_alignment"' && ast.attr(ctaRow, "boldName") === '"cta_bold"') &&
    ["primary", "secondary"].every((kind, index) => {
      const title = index === 0 ? "الزر الأساسي" : "الزر الثانوي";
      const section = ast.tags("ModuleEditorSection").find(node => ast.attr(node, "title") === JSON.stringify(title) && ast.inside(node, grid));
      const field = ast.tags("AdminFormField").find(node => section && ast.inside(node, section) && ast.attr(node, "label") === "{null}");
      const textTerm = `{MODULE_EDITOR_TERMINOLOGY.${kind}ButtonText.labelAr}`;
      return section && ast.attr(section, "className") === '"h-full"' && field &&
        ast.attr(field, "layout") === '"inline"' && ast.attr(field, "inlineControlWidth") === '"fill"' &&
        ast.tags("AdminFormGrid").some(node => ast.inside(node, section) && ast.attr(node, "columns") === "{1}" && ast.attr(node, "presentation") === '"aligned-fields"' && ast.has(node, "fieldContainers")) &&
        ast.tags("input").some(node => ast.inside(node, field) && ast.attr(node, "name") === `"${kind}_cta_label"` &&
          ast.attr(node, "defaultValue") === `{${kind}Label}` && ast.attr(node, "maxLength") === "{100}" && ast.attr(node, "aria-label") === textTerm && ast.attr(node, "placeholder") === textTerm) &&
        ast.tags("AdminLinkField").some(node => ast.inside(node, section) && ast.attr(node, "prefix") === `"${kind}_cta"` &&
          ast.attr(node, "defaultValue") === `{${kind}Link}` && ast.attr(node, "label") === `{MODULE_EDITOR_TERMINOLOGY.${kind}ButtonLink.labelAr}` && ast.attr(node, "presentation") === '"inline"' &&
          ast.attr(node, "controlSize") === '"compact"' && ast.attr(node, "anchorLayout") === '"inline"' &&
          ast.attr(node, "actionPresentation") === '"bare"' && ast.attr(node, "chooseLinkLabel") === '"اختيار الرابط"' && ast.attr(node, "clearLinkLabel") === '"مسح"');
    }));
}

function hasHeroImageComposition(source) {
  const ast = heroCompositionAst(source);
  const container = ast.tags("div").find(node => ast.attr(node, "data-hero-image-composition") === '""');
  const card = ast.tags("AdminCard").find(node => container && ast.inside(node, container) && ast.attr(node, "presentation") === '"field"' && ast.attr(node, "className") === '"self-start"');
  return Boolean(card && ast.tags("AdminFormListboxSelect").some(node => ast.inside(node, card) &&
    ast.attr(node, "name") === '"image_composition"' && ast.attr(node, "label") === '"تكوين الصورة"' &&
    ast.attr(node, "sizing") === '"full"' && ast.attr(node, "presentation") === '"panel"' &&
    ast.attr(node, "controlSize") === '"compact"' &&
    ast.attr(node, "defaultValue") === "{imageComposition}" && ast.attr(node, "options") === "{HERO_IMAGE_COMPOSITION_OPTIONS_AR}") &&
    source.indexOf('data-hero-image-composition=""') < source.indexOf('data-hero-media-section="desktop"'));
}

function hasHeroCompactSingleControls(textSource, ctaSource, editorSource) {
  const text = heroCompositionAst(textSource), cta = heroCompositionAst(ctaSource), editor = heroCompositionAst(editorSource);
  if (![text, cta, editor].every(ast => ast.canonical("fieldClassName", "/admin-utils"))) return false;
  const textInputs = text.tags("input").filter(node => text.attr(node, "type") !== '"hidden"');
  const ctaInputs = cta.tags("input").filter(node => cta.attr(node, "type") !== '"hidden"');
  if (textInputs.length !== 1 || ctaInputs.length !== 3 ||
    !textInputs.every(node => text.attr(node, "className") === '{fieldClassName("min-w-0")}') ||
    !ctaInputs.every(node => cta.attr(node, "className") === '{fieldClassName("min-w-0")}')) return false;
  const identity = editor.tags("ModuleEditorIdentitySection")[0];
  if (!identity || !editor.canonical("ModuleEditorIdentitySection", "/ModuleEditorPresentation") || !editor.canonical("ADMIN_FORM_IDENTITY_COLUMN_WIDTHS","/admin-ui-styles") || editor.attr(identity, "fieldRows") !== '"inline"' || editor.attr(identity, "inputClassName") !== "{fieldClassName()}" ||
    (editor.has(identity, "fieldContainers") && editor.attr(identity, "fieldContainers") !== "{false}") || ["columnWidths", "columnRatio", "style", "className"].some(name => editor.has(identity,name))) return false;
  const identityVariant = editor.tags("AdminFormListboxSelect").find(node => editor.attr(node, "name") === '"variant"' && editor.inside(node, identity));
  if (!identityVariant || editor.attr(identityVariant, "layout") !== '"inline"' || editor.attr(identityVariant, "sizing") !== '"full"' || editor.attr(identityVariant,"inlineControlWidth") !== '{ADMIN_FORM_IDENTITY_COLUMN_WIDTHS.nameSelectionStatus[1]}' ||
    editor.attr(identityVariant, "defaultValue") !== "{hero.variant}" || editor.attr(identityVariant, "onChange") !== "{setGuidanceVariant}" || editor.attr(identityVariant, "options") !== "{variantOptions}") return false;
  const choices = editor.tags("AdminFormListboxSelect");
  return choices.length === 2 && choices.every(node => editor.attr(node, "controlSize") === '"compact"') &&
    textSource.includes('value={text === initialText ? defaultValue : text}') &&
    ctaInputs.every(node => cta.attr(node, "maxLength") === "{100}");
}

function hasHeroCreateCompactAdoption(source) {
  const ast = heroCompositionAst(source);
  const grid = ast.tags("AdminFormGrid").find(node => ast.attr(node, "columns") === "{2}" && ast.attr(node, "presentation") === '"aligned-fields"' && ast.has(node, "fieldContainers"));
  if (!grid || !ast.canonical("fieldClassName", "/admin-utils")) return false;
  const inputs = ast.tags("input").filter(node => ast.inside(node, grid) && ast.attr(node, "type") !== '"hidden"');
  if (inputs.length !== 3 || !["name", "slug", "template_description"].every(name => inputs.some(node => ast.attr(node, "name") === JSON.stringify(name) &&
    /^\{fieldClassName\(/u.test(ast.attr(node, "className") ?? "") && !/h-11|min-h-11/u.test(ast.attr(node, "className") ?? "")))) return false;
  if (!inputs.every(input => ast.tags("AdminFormField").some(field => ast.inside(input, field) && ast.attr(field, "inlineControlWidth") === '"fill"'))) return false;
  const choice = ast.tags("AdminFormListboxSelect").find(node => ast.inside(node, grid) && ast.attr(node, "name") === '"variant"');
  const status = ast.tags("ModuleEditorStatusSwitch").find(node => ast.inside(node, grid));
  return choice && ast.attr(choice, "controlSize") === '"compact"' && ast.attr(choice, "defaultValue") === '"internal-page"' &&
    ast.attr(choice, "options") === "{HERO_TEMPLATE_VARIANT_OPTIONS_AR}" && status && ast.attr(status, "controlSize") === '"compact"' &&
    ast.attr(status, "presentation") === '"field"' && ast.attr(status, "status") === '"unpublished"' &&
    ast.tags("input").some(node => ast.inside(node, grid) && ast.attr(node, "type") === '"hidden"' && ast.attr(node, "name") === '"style_preset"' && ast.attr(node, "value") === '"cinematic-gold"');
}

function hasHeroCompactOrderCards(source) {
  const ast = heroCompositionAst(source), cards = ast.tags("AdminCard");
  const projectOwner = ast.tree.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === "ProjectHeroActionOrderEditor");
  const restoredHelper = ast.tags("p").some(node => node.parent.getText(ast.tree).includes("حرّك العناصر بالأسهم. العنصر المخفي يحتفظ بمكانه في الترتيب."));
  if (!ast.canonical("AdminCard", "/ui") || !ast.canonical("AdminFormControlHeader", "/ui") || !projectOwner || cards.length !== 2 ||
    restoredHelper) return false;
  return cards.every(card => {
    const header = ast.tags("header").find(node => ast.inside(node, card));
    const buttons = ast.tags("AdminActionButton").filter(node => header && ast.inside(node, header));
    const action = ast.tags("AdminFormSwitch").filter(node => ast.inside(node, card));
    return ast.attr(card, "presentation") === '"field"' && ast.attr(card, "className") === '"self-start"' && header &&
      ast.attr(header, "className") === (ast.inside(card, projectOwner) ? '"flex min-w-0 items-center justify-between gap-2"' : '"flex min-w-0 flex-wrap items-center justify-between gap-2"') &&
      ast.tags("AdminFormControlHeader").some(node => ast.inside(node, header) && ast.attr(node, "presentation") === '"compact-inline"') &&
      buttons.length === 2 && buttons.every(node => ast.attr(node, "size") === '"icon"') &&
      buttons.some(node => ast.attr(node, "onClick")?.replace(/\s/gu, "") === "{()=>move(index,-1)}" && ast.attr(node, "disabled") === "{index === 0}") &&
      buttons.some(node => ast.attr(node, "onClick")?.replace(/\s/gu, "") === "{()=>move(index,1)}" && ast.attr(node, "disabled") === "{index === order.length - 1}") &&
      action.length === (ast.inside(card, projectOwner) ? 1 : 0) && action.every(node => ast.inside(node, header) && ast.attr(node, "showLabel") === "{false}" && ast.has(node, "embedded") && ast.attr(node, "embeddedLayout") === '"inline"' &&
        ast.attr(node, "name") === "{PROJECT_HERO_ACTION_VISIBILITY_FIELDS[key]}" && ast.attr(node, "uncheckedValue") === '"false"' && ast.attr(node, "value") === '"true"' && ast.attr(node, "defaultChecked") === "{visibility[key]}");
  });
}

function hasGalleryDimensionDelegation(gallerySource, imageSource, guidanceSource) {
  const gallery = heroCompositionAst(gallerySource);
  const image = heroCompositionAst(imageSource);
  return gallery.tags("AdminMediaImageField").some(node => gallery.attr(node, "mediaSlot") === "{mediaSlot}" &&
    gallery.attr(node, "value") === "{item.url}" && gallery.attr(node, "showGuidance") === "{panel && showGuidance}" &&
    gallery.attr(node, "dimensionsPresentation") === '{panel ? "disclosure" : "default"}') &&
    image.tags("AdminMediaOriginalDimensions").some(node => image.attr(node, "value") === "{value}" && image.attr(node, "state") === "{referenceState}") &&
    image.tags("AdminMediaSlotGuidance").some(node => image.attr(node, "slot") === "{mediaSlot}" && image.attr(node, "presentation") === '"disclosure"') &&
    guidanceSource.includes('slot.design?.kind !== "recommended"') && guidanceSource.includes("slot.design.width") && guidanceSource.includes("slot.design.height") &&
    !guidanceSource.includes("slot.display") && !guidanceSource.includes("slot.note");
}
const moduleRegistryMetadataSource = readFileSync(
  resolve("src/lib/page-composition/module-registry-metadata.ts"),
  "utf8",
);
const publicMediaImageSource = readFileSync(
  resolve("src/components/public/PublicMediaImage.tsx"),
  "utf8",
);
const globalStylesSource = readFileSync(resolve("src/app/globals.css"), "utf8");
function hasStaticHeroImageCentering(source) {
  const declarations = source.match(/\.hero-slide-ken-burns-image\s*\{([^}]*)\}/u)?.[1] ?? "";
  return /left:\s*50%\s*!important/u.test(declarations) &&
    /top:\s*50%\s*!important/u.test(declarations) &&
    /transform:\s*translate\(\s*-50%,\s*-50%\s*\)/u.test(declarations);
}
assert(
  hasStaticHeroImageCentering(globalStylesSource) &&
    !hasStaticHeroImageCentering(globalStylesSource.replace("transform: translate(-50%, -50%);", "transform: none;")) &&
    !hasStaticHeroImageCentering(globalStylesSource.replace("left: 50% !important;", "left: 0 !important;")),
  "Shared Hero images retain their base center when reduced motion disables animation; lost static transform or anchor fails",
);
const heroContractSource = readFileSync(
  resolve("src/lib/hero/hero-content-controls.ts"),
  "utf8",
);
const genericHeroActionSource = readFileSync(
  resolve("src/app/admin/pages-blocks/blocks/hero/actions.ts"),
  "utf8",
);
const projectsHeroActionSource = readFileSync(
  resolve("src/app/admin/pages-blocks/blocks/content/actions.ts"),
  "utf8",
);
const internalPageLayoutSource = readFileSync(
  resolve("src/components/InternalPageLayout.tsx"),
  "utf8",
);
const mediaCenterConfigSource = readFileSync(
  resolve("src/lib/media-center-page-config.ts"),
  "utf8",
);
const heroClosureMigration = readFileSync(
  resolve(
    "sql/migrations/20260822090000_hero_platform_product_preset_closure.sql",
  ),
  "utf8",
);
assert(
  heroSource.includes("data-hero-slot-visible"),
  "reserved-space attribute present",
);
assert(
  heroSource.includes('visibility: "hidden"') ||
    heroSource.includes("visibility: 'hidden'"),
  "uses visibility hidden",
);
assert(
  heroSource.includes("inert: true") || heroSource.includes("inert:true"),
  "uses boolean inert true",
);
assert(
  !/inert:\s*""/.test(heroSource) && !/inert:\s*''/.test(heroSource),
  "does not pass empty-string inert",
);
assert(
  heroSource.includes("Fragment"),
  "empty slots use Fragment to avoid flex gap wrappers",
);
assert(
  heroVisibilitySource.includes(
    "value={String(enableVisibility ? show : showDefault)}",
  ) &&
    heroVisibilitySource.includes(
      "onChange={(event) => setShow(event.target.checked)}",
    ) &&
    hasHeroVisibilityAdapterOwnership(heroVisibilityAdapterSource),
  "Hero visibility controls persist explicit false state",
);
assert(
  heroVisibilitySource.includes("AdminTextFormatControls") &&
    adminTextFormatControlsSource.includes('data-admin-text-format-bold=""') &&
    adminTextFormatControlsSource.includes("aria-pressed={bold}") &&
    adminTextFormatControlsSource.includes(
      "onClick={() => onBoldChange(!bold)}",
    ) &&
    heroVisibilitySource.includes(
      "value={String(submittedBold)}",
    ) &&
    heroVisibilitySource.includes("preserveUnsetBold = false") &&
    heroVisibilitySource.includes("boldName && submittedBold !== undefined"),
  "Hero text weight uses one shared toolbar button and preserves the canonical submitted field",
);
assert(
  adminTextFormatControlsSource.includes(
    "data-admin-text-alignment={option.value}",
  ) &&
    adminTextFormatControlsSource.includes("<svg") &&
    adminTextFormatControlsSource.includes("<path d={option.path} />") &&
    !adminTextFormatControlsSource.includes('label: "يمين"') &&
    !adminTextFormatControlsSource.includes('label: "وسط"') &&
    !adminTextFormatControlsSource.includes('label: "يسار"'),
  "Hero text alignment uses icon-only segmented controls with accessible labels",
);
const heroPresentationControlBindings = [
  ["show_eyebrow", "showEyebrow"],
  ["eyebrow_bold", "eyebrowBold"],
  ["eyebrow_alignment", "eyebrowAlignment"],
  ["show_title", "showTitle"],
  ["title_bold", "titleBold"],
  ["title_alignment", "titleAlignment"],
  ["show_highlight", "showHighlight"],
  ["highlight_bold", "highlightBold"],
  ["highlight_alignment", "highlightAlignment"],
  ["show_subtitle", "showSubtitle"],
  ["subtitle_bold", "subtitleBold"],
  ["subtitle_alignment", "subtitleAlignment"],
  ["show_description", "showDescription"],
  ["description_alignment", "descriptionAlignment"],
  ["show_cta", "showCta"],
  ["cta_alignment", "ctaAlignment"],
  ["show_project_download_action", "showProjectDownloadAction"],
  ["show_project_tracking_action", "showProjectTrackingAction"],
  ["show_project_reservation_action", "showProjectReservationAction"],
  ["project_action_order", "projectActionOrder"],
];
const heroPresentationEditorSources = `${heroEditorSource}\n${heroCtaEditorSource}\n${heroOrderEditorSource}`;
const heroPresentationRendererSources = `${heroSource}\n${projectDetailsHeroSource}`;
assert(
  heroPresentationControlBindings.every(
    ([fieldName, propertyName]) =>
      heroPresentationEditorSources.includes(fieldName) &&
      heroContractSource.includes(fieldName) &&
      heroPresentationRendererSources.includes(propertyName),
  ),
  "Every visible Hero presentation control maps through the canonical parser into the shared renderer",
);
assert(
  hasCompactHeroSettings(heroVisibilitySource) &&
    !hasCompactHeroSettings(heroVisibilitySource.replace('data-module-editor-settings-header=""', 'data-unowned-header=""')) &&
    !hasCompactHeroSettings(heroVisibilitySource.replace('renderControls(`تنسيق ${label}`, "format", "compact")', "null")) &&
    !hasCompactHeroSettings(heroVisibilitySource.replace('renderControls(`إظهار ${label}`, "visibility", "compact")', "null")),
  "Hero controls retain the actual compact inline shared header, formatting, visibility and content body; missing owners fail",
);
assert(
  /<input\s+type="hidden"\s+name="template_description"/.test(heroEditorSource) &&
    heroEditorSource.includes("<ModuleEditorIdentitySection") &&
    heroEditorSource.includes('nameLabel="اسم الهيرو"') &&
    heroEditorSource.includes('name="variant"') &&
    heroEditorSource.includes('label="نمط العرض"') &&
    heroVisibilitySource.includes('data-module-editor-identity=""') &&
    heroVisibilitySource.includes('name="name"') &&
    heroVisibilitySource.includes("<ModuleEditorStatusSwitch") &&
    heroVisibilitySource.includes("surface={false}") &&
    adminFormSwitchSource.includes("ADMIN_FORM_SWITCH_COMPACT_SURFACE_CLASS_NAME"),
  "Hero identity delegates name, variant and status to the shared identity owner while preserving internal metadata",
);
assert(
  /<HeroTextFieldRow\s+label="الوصف"\s+name="description"[\s\S]*?preserveRichText/.test(heroEditorSource) &&
    heroEditorSource.includes('defaultValue={String(config.description ?? "")}') &&
    heroEditorSource.includes('boldName="description_bold"') &&
    !heroEditorSource.includes("<AdminRichTextEditor") &&
    heroTextFieldSource.includes('name={preserveRichText ? `${name}_editor` : name}') &&
    heroTextFieldSource.includes("value={text === initialText ? defaultValue : text}") &&
    heroTextFieldSource.includes("onChange={(event) => setText(event.target.value)}") &&
    heroTextFieldSource.includes("<HeroVisibilityAlignRow"),
  "Hero compact description retains original rich value until authored text changes and uses the shared Bold control",
);
assert(
  hasHeroCompactSingleControls(heroTextFieldSource, heroCtaEditorSource, heroEditorSource) &&
    !hasHeroCompactSingleControls(heroTextFieldSource.replace('fieldClassName("min-w-0")', 'fieldClassName("h-11 min-w-0")'), heroCtaEditorSource, heroEditorSource) &&
    !hasHeroCompactSingleControls(heroTextFieldSource, heroCtaEditorSource.replace('fieldClassName("min-w-0")', 'fieldClassName("h-11 min-w-0")'), heroEditorSource) &&
    !hasHeroCompactSingleControls(heroTextFieldSource, heroCtaEditorSource, heroEditorSource.replace('inputClassName={fieldClassName()}', 'inputClassName={fieldClassName("h-11")}')) &&
    !hasHeroCompactSingleControls(heroTextFieldSource, heroCtaEditorSource, heroEditorSource.replace('controlSize="compact"', 'controlSize="default"')),
  "Hero ordinary text, CTA labels, identity name and scalar choices inherit the Page Blocks compact contract;44px overrides fail without losing rich hidden values or native callbacks",
);
assert(!hasHeroCompactSingleControls(heroTextFieldSource, heroCtaEditorSource,
  heroEditorSource.replace('sizing="full"', 'sizing="content"')) &&
  !hasHeroCompactSingleControls(heroTextFieldSource, heroCtaEditorSource, heroEditorSource.replace('<ModuleEditorIdentitySection', '<ModuleEditorIdentitySection fieldContainers')),
  "Hero identity follows the shared unframed inline-caption port while retaining the existing compact Variant width");
for (const override of ['columnWidths={[360,180,160]}','columnRatio="3:2"','style={{width:360}}']) {
  const mutant=heroEditorSource.replace('<ModuleEditorIdentitySection',`<ModuleEditorIdentitySection ${override}`);
  assert(mutant!==heroEditorSource&&!hasHeroCompactSingleControls(heroTextFieldSource,heroCtaEditorSource,mutant),"Hero rejects local identity sizing rather than sharing the canonical default contract");
}
for (const [from,to] of [['layout="inline"','layout="stack"'],['inlineControlWidth={ADMIN_FORM_IDENTITY_COLUMN_WIDTHS.nameSelectionStatus[1]}','inlineControlWidth="intrinsic"'],['fieldRows="inline"','fieldRows={undefined}'],['inlineControlWidth={ADMIN_FORM_IDENTITY_COLUMN_WIDTHS.nameSelectionStatus[1]}','inlineControlWidth={360}']]) {
  const mutant=heroEditorSource.replace(from,to);
  assert(mutant!==heroEditorSource&&!hasHeroCompactSingleControls(heroTextFieldSource,heroCtaEditorSource,mutant),"Hero identity rejects lost inline captions, foreign preferred widths or intrinsic resizing without changing native bindings");
}
assert(hasHeroCreateCompactAdoption(heroManagerSource),
  "Hero Create adopts the shared compact Field/Card Grid for its five original fields while retaining style preset and unpublished defaults");
for (const mutant of [
  heroManagerSource.replace('presentation="aligned-fields" fieldContainers', 'presentation="plain"'),
  heroManagerSource.replace('controlSize="compact"', 'controlSize="default"'),
  heroManagerSource.replace('presentation="field"', 'presentation="default"'),
  heroManagerSource.replace('inlineControlWidth="fill"', 'inlineControlWidth={undefined}'),
  heroManagerSource.replace('name="template_description"', 'name="foreign_description"'),
  heroManagerSource.replace('status="unpublished"', 'status="published"'),
  heroManagerSource.replace('name="style_preset" value="cinematic-gold"', 'name="foreign_preset" value="cinematic-gold"'),
]) assert(mutant !== heroManagerSource && !hasHeroCreateCompactAdoption(mutant),
  "Hero Create rejects missing compact/card adoption, original native fields or authored defaults");
assert(
  hasHeroCtaSections(heroCtaEditorSource) &&
    !hasHeroCtaSections(heroCtaEditorSource.replaceAll("ModuleEditorSection", "UnownedSection")) &&
    !hasHeroCtaSections(heroCtaEditorSource.replaceAll("AdminFormField", "UnownedField")) &&
    !hasHeroCtaSections(heroCtaEditorSource.replace('columns={2}', 'columns={1}')) &&
    !hasHeroCtaSections(heroCtaEditorSource.replace('prefix="secondary_cta"', 'prefix="primary_cta"')) &&
    !hasHeroCtaSections(heroCtaEditorSource.replace('inlineControlWidth="fill"', 'inlineControlWidth={undefined}')) &&
    !hasHeroCtaSections(heroCtaEditorSource.replace('presentation="aligned-fields" fieldContainers', 'presentation="plain"')) &&
    !hasHeroCtaSections(heroCtaEditorSource.replace('controlSize="compact"', 'controlSize="default"')) &&
    !hasHeroCtaSections(heroCtaEditorSource.replace('anchorLayout="inline"', 'anchorLayout="stack"')) &&
    heroVisibilitySource.includes(
      "value={String(enableVisibility ? show : showDefault)}",
    ) &&
    adminLinkFieldSource.includes('data-admin-link-field={presentation}') &&
    adminLinkFieldSource.includes('data-admin-link-destination=""'),
  "Hero CTA retains the canonical formatting row and two balanced Section/Field link groups; unowned fields, collapsed columns and duplicated link tuples fail",
);
for (const [from, to] of [
  ['label={null} presentation="panel"', 'label="نص زر فتح التفاصيل" presentation="panel"'],
  ['label={null}>', 'label="نص زر مكرر">'],
  ["MODULE_EDITOR_TERMINOLOGY.secondaryButtonText.labelAr", "MODULE_EDITOR_TERMINOLOGY.primaryButtonText.labelAr"],
  ["MODULE_EDITOR_TERMINOLOGY.primaryButtonLink.labelAr", "MODULE_EDITOR_TERMINOLOGY.secondaryButtonLink.labelAr"],
  ["/module-editor-presentation-contract\"", "/local-button-terms\""],
]) {
  const mutant = heroCtaEditorSource.replace(from, to);
  assert(mutant !== heroCtaEditorSource && !hasHeroCtaSections(mutant), "Hero CTA rejects duplicate captions or a lost canonical semantic term: " + from);
}
function mutateHeroCtaPlacement(source, label, placement) {
  const ast = heroCompositionAst(source);
  const row = ast.tags("HeroVisibilityAlignRow").find(node => ast.attr(node, "label") === JSON.stringify(label));
  if (!row) return source;
  return source.slice(0, row.attributes.end) + ` visibilityPlacement=${JSON.stringify(placement)}` + source.slice(row.attributes.end);
}
const heroCtaPlacementMutants = ["تنسيق الأزرار", "زر فتح تفاصيل المشروع"].flatMap(label => ["tools", "title"].map(placement => ({
  label,
  placement,
  source: mutateHeroCtaPlacement(heroCtaEditorSource, label, placement),
})));
for (const mutant of heroCtaPlacementMutants) {
  assert(mutant.source !== heroCtaEditorSource && !hasHeroCtaSections(mutant.source),
    `Both CTA paths inherit canonical tools placement; ${mutant.label} rejects a local ${mutant.placement} override`);
}
for (const [consumer, source] of [["HeroTextFieldRow", heroTextFieldSource], ["HeroEditClient", heroEditorSource], ["ProjectsHubHeroModuleEditor", projectsHubEditorSource], ["HeroCtaFields", heroCtaEditorSource]]) {
  const inherits = candidate => {
    const ast = heroCompositionAst(candidate), rows = ast.tags("HeroVisibilityAlignRow");
    return rows.length > 0 && rows.every(row => !ast.has(row, "visibilityPlacement"));
  };
  assert(inherits(source), `${consumer} inherits the one Hero placement policy without local choices`);
  for (const placement of ["title", "tools"]) {
    const mutant = source.replace("<HeroVisibilityAlignRow", `<HeroVisibilityAlignRow visibilityPlacement="${placement}"`);
    assert(mutant !== source && !inherits(mutant), `${consumer} rejects a duplicated local ${placement} placement decision`);
  }
}
assert(
  heroOrderEditorSource.includes('data-project-hero-action-cards=""') &&
    heroOrderEditorSource.includes("PROJECT_HERO_ACTION_VISIBILITY_FIELDS") &&
    heroOrderEditorSource.includes('name="project_action_order"') &&
    heroOrderEditorSource.includes("normalizeProjectHeroActionOrder") &&
    projectDetailsHeroSource.includes("showProjectActions") &&
    projectDetailsHeroSource.includes(
      "showDownload={resolvedPresentation.showProjectDownloadAction}",
    ) &&
    projectDetailsHeroSource.includes(
      "showTracking={resolvedPresentation.showProjectTrackingAction}",
    ) &&
    projectDetailsHeroSource.includes(
      "showReservation={resolvedPresentation.showProjectReservationAction}",
    ) &&
    projectDetailsHeroSource.includes(
      "order={resolvedPresentation.projectActionOrder}",
    ),
  "Project Detail adopts three compact independently ordered action cards through the shared Hero control contract",
);
assert(hasHeroCompactOrderCards(heroOrderEditorSource),
  "Both Hero order modes use natural shared Field Cards and one title/action header; Project switches stay36x20 beside their title with exact native bindings and arrow boundaries");
for (const mutant of [
  heroOrderEditorSource.replace('presentation="field"', 'presentation="premium"'),
  heroOrderEditorSource.replace('className="self-start"', 'className="h-32"'),
  heroOrderEditorSource.replace('showLabel={false}', 'showLabel={true}'),
  heroOrderEditorSource.replace('uncheckedValue="false"', 'uncheckedValue="true"'),
  heroOrderEditorSource.replace(/<AdminFormSwitch[\s\S]*?\/>/u, ""),
  heroOrderEditorSource.replace('onClick={() => move(index, -1)}', 'onClick={() => move(index, 1)}'),
  heroOrderEditorSource.replace('<ul className="space-y-3">', '<p>حرّك العناصر بالأسهم. العنصر المخفي يحتفظ بمكانه في الترتيب.</p><ul className="space-y-3">'),
]) assert(mutant !== heroOrderEditorSource && !hasHeroCompactOrderCards(mutant),
  "Hero order presentation rejects restored padding/height, status captions, native/arrow regressions or the removed helper");
assert(
  !heroSource.includes("HeroExploreLink"),
  "parallel Explore renderer removed",
);
assert(
  heroSource.includes(
    "inline-flex w-fit max-w-full whitespace-normal rounded-full",
  ) && heroSource.includes("heroPillAlignmentClass"),
  "Home Hero badges hug their content without losing responsive wrapping or alignment",
);
assert(
  heroSource.includes("usesHomeCinematicTypography") &&
    heroSource.includes(
      'activeConfig.highlightBold ? "font-semibold" : "font-normal"',
    ) &&
    heroSource.includes("sm:text-5xl md:text-6xl lg:text-7xl"),
  "Home Hero highlight retains the cinematic hierarchy while consuming its Bold field",
);
assert(
  heroSource.includes('activeConfig.titleBold ? "font-bold" : "font-normal"') &&
    heroSource.includes(
      'activeConfig.subtitleBold ? "font-bold" : "font-normal"',
    ) &&
    heroSource.includes("heroTextAlignClass(activeConfig.titleAlignment)") &&
    heroSource.includes("heroTextAlignClass(activeConfig.subtitleAlignment)"),
  "Special Hero title and subtitle consume their canonical Bold and alignment fields",
);
assert(
  globalStylesSource.includes("@layer base {") &&
    /@layer base \{[\s\S]*h1,[\s\S]*font-weight: 600;[\s\S]*p \{[\s\S]*font-weight: 400;[\s\S]*\}/u.test(
      globalStylesSource,
    ),
  "Base typography remains a fallback layer so Hero font-weight utilities win in computed CSS",
);
assert(
  heroSource.includes('config.titleAlignment === "center"') &&
    heroSource.includes('? "mx-auto"') &&
    heroSource.includes('config.titleAlignment === "left"') &&
    heroSource.includes('? "mr-auto"'),
  "Standard Internal title alignment moves the bounded title block as well as its text",
);
assert(
  (heroEditorSource.match(/id: "media"/g) ?? []).length === 1 &&
    !heroEditorSource.includes('id: "media-desktop"') &&
    !heroEditorSource.includes('id: "media-mobile"') &&
    heroEditorSource.includes('data-hero-media-section="desktop"') &&
    heroEditorSource.includes('data-hero-media-section="mobile"') &&
    heroEditorSource.includes('name="images"') &&
    heroEditorSource.includes('name="mobile_images"') &&
    getModuleEditorSectionMetadata("hero", "media")?.navigationLabelAr === MODULE_EDITOR_TAB_LABELS.images &&
    MODULE_EDITOR_TAB_LABELS.images === "الصور" &&
    !moduleRegistryMetadataSource.includes('navigationLabelAr: "ديسكتوب"') &&
    !moduleRegistryMetadataSource.includes('navigationLabelAr: "موبايل"'),
  "Hero desktop and mobile galleries share one Images tab without changing their submitted fields",
);
assert(
  mediaGallerySource.includes('data-admin-media-gallery-card="image"') &&
    mediaGallerySource.includes('data-admin-media-gallery-card="add"') &&
    mediaGallerySource.includes("galleryCardHeightClass") &&
    mediaGallerySource.includes("إضافة صورة") &&
    !mediaGallerySource.includes("تصفح وإضافة") &&
    !mediaGallerySource.includes("لا توجد صور —") &&
    hasHeroImageComposition(heroEditorSource) &&
    !hasHeroImageComposition(heroEditorSource.replace('<AdminCard presentation="field" className="self-start">', '<AdminCard presentation="premium" className="h-full p-3">')) &&
    !hasHeroImageComposition(heroEditorSource.replace(/(name="image_composition"[\s\S]*?controlSize=)"compact"/u, '$1"default"')) &&
    !hasHeroImageComposition(heroEditorSource.replace('name="image_composition"', 'name="unsubmitted_composition"')) &&
    !hasHeroImageComposition(heroEditorSource.replace('label="تكوين الصورة"', 'aria-label="تكوين الصورة"')) &&
    !hasHeroImageComposition(heroEditorSource.replace('options={HERO_IMAGE_COMPOSITION_OPTIONS_AR}', 'options={[]}')),
  "Hero galleries use one equal-size add card and image composition is an independent text-style card",
);
assert(
  heroEditorSource.includes('mediaSlot={resolveHeroMediaSlot(guidanceVariant, "desktop")}') &&
    heroEditorSource.includes('mediaSlot={resolveHeroMediaSlot(guidanceVariant, "mobile")}') &&
    (heroEditorSource.match(/density="compact"/g) ?? []).length === 2 &&
    HERO_VARIANTS.every((variant) => {
      const desktop = resolveHeroMediaSlot(variant, "desktop");
      const mobile = resolveHeroMediaSlot(variant, "mobile");
      return desktop.owner === `hero/${variant}` &&
        mobile.owner === desktop.owner &&
        desktop.device === "desktop" && mobile.device === "mobile" &&
        desktop.slot !== mobile.slot && desktop.fit === "cover" && mobile.fit === "cover";
    }),
  "Hero compact galleries retain distinct desktop and mobile contracts in the shared presentation owner",
);
assert(
  hasGalleryDimensionDelegation(mediaGallerySource, mediaImageFieldSource, mediaGuidanceSource) &&
    !hasGalleryDimensionDelegation(mediaGallerySource.replace('mediaSlot={mediaSlot}', 'mediaSlot={undefined}'), mediaImageFieldSource, mediaGuidanceSource) &&
    !hasGalleryDimensionDelegation(mediaGallerySource, mediaImageFieldSource.replaceAll('AdminMediaOriginalDimensions', 'UnownedDimensions'), mediaGuidanceSource) &&
    !hasGalleryDimensionDelegation(mediaGallerySource, mediaImageFieldSource.replaceAll('AdminMediaSlotGuidance', 'UnownedGuidance'), mediaGuidanceSource) &&
    !hasGalleryDimensionDelegation(mediaGallerySource, mediaImageFieldSource, `${mediaGuidanceSource}\nslot.note`),
  "Media cards retain original dimensions and practical recommended sizes while technical guidance stays out of Admin",
);
assert(
  mediaGallerySource.includes("الصورة في أول الترتيب ولا يمكن تحريكها لأعلى") &&
    mediaGallerySource.includes(
      "الصورة في آخر الترتيب ولا يمكن تحريكها لأسفل",
    ) &&
    heroOrderEditorSource.includes("في أول الترتيب ولا يمكن تحريكه لأعلى") &&
    heroOrderEditorSource.includes("في آخر الترتيب ولا يمكن تحريكه لأسفل"),
  "Hero boundary controls explain every intentional disabled state",
);
assert(
  publicMediaImageSource.includes('loading={priority ? "eager" : undefined}') &&
    publicMediaImageSource.includes(
      'fetchPriority={priority ? "high" : undefined}',
    ) &&
    !publicMediaImageSource.includes("priority={priority}"),
  "Hero LCP images map the shared priority intent to Next 16 loading attributes",
);
assert(
  heroEditorSource.includes("AdminFormListboxSelect") &&
    heroEditorSource.includes('name="image_composition"') &&
    heroEditorSource.includes("HERO_IMAGE_COMPOSITION_OPTIONS_AR") &&
    !heroEditorSource.includes('name="image_position_class"'),
  "Hero image composition is persisted through a labelled Product preset",
);
assert(
  resolveHeroImageCompositionPreset("cover-upper") === "cover-upper" &&
    resolveHeroImageCompositionPreset("object-[42%_36%]") === "cover-upper" &&
    resolveHeroImageCompositionPreset("object-center") === "cover-center" &&
    resolveHeroImageCompositionPreset("object-[99%_1%]") === "cover-center",
  "Hero image composition resolver outputs Product presets and only reads legacy CSS",
);
assert(
  genericHeroActionSource.includes("resolveHeroImageCompositionPreset") &&
    genericHeroActionSource.includes("imageComposition:") &&
    !genericHeroActionSource.includes('formData.get("image_position_class")'),
  "Hero save persists semantic composition without a CSS-valued form field",
);
const normalizedLegacyConfig = normalizeHeroTemplateProductConfig(
  {
    imagePositionClassName: "object-[42%_36%]",
    heroLayout: "compact",
    eyebrowAlignment: "center",
    titleAlignment: "left",
    heroElementOrder: ["title", "eyebrow"],
  },
  "internal-page",
);
assert(
  normalizedLegacyConfig.imageComposition === "cover-upper" &&
    !("imagePositionClassName" in normalizedLegacyConfig) &&
    !("heroLayout" in normalizedLegacyConfig),
  "Hero persistence normalization removes legacy CSS and per-page height fields",
);
const standardizedInternalControls = resolveHeroContentControlsForVariant(
  {
    eyebrowAlignment: "center",
    eyebrowBold: true,
    titleAlignment: "left",
    titleBold: false,
    ctaAlignment: "center",
    heroElementOrder: ["cta", "title", "eyebrow"],
  },
  "internal-page",
);
assert(
  standardizedInternalControls.eyebrowAlignment === "center" &&
    standardizedInternalControls.eyebrowBold === true &&
    standardizedInternalControls.titleAlignment === "left" &&
    standardizedInternalControls.titleBold === false &&
    standardizedInternalControls.ctaAlignment === "center" &&
    JSON.stringify(standardizedInternalControls.heroElementOrder) ===
      JSON.stringify(DEFAULT_HERO_ELEMENT_ORDER),
  "Standard Internal Hero preserves canonical typography fields while keeping one element order",
);
assert(
  resolveHeroFamily("home-cinematic") === "special" &&
    resolveHeroFamily("projects-hub") === "special" &&
    resolveHeroFamily("project-detail") === "special" &&
    resolveHeroFamily("internal-page") === "standard-internal",
  "Hero variants resolve into the two Product families",
);
assert(
  heroSource.includes('data-hero-family="standard-internal"') &&
    heroSource.includes('data-hero-height-preset="standard-internal"') &&
    heroSource.includes(
      "data-hero-composition-baseline={STANDARD_INTERNAL_HERO_COMPOSITION_BASELINE}",
    ) &&
    heroSource.includes('data-hero-composition-root="standard-internal"') &&
    heroSource.includes("HERO_MEDIA_GEOMETRY.internal.containerClass") &&
    HERO_MEDIA_GEOMETRY.internal.containerClass === "min-h-[max(440px,min(62vh,580px))]" &&
    !heroSource.includes("h-[min(46vh,500px)]") &&
    !heroSource.includes("config.heroLayout"),
  "Family B owns one minimum-height baseline and one composition anchor while allowing content and Breadcrumb growth",
);
assert(
  heroSource.includes("STANDARD_INTERNAL_HERO_ELEMENT_ORDER.map") &&
    heroSource.includes(
      "flex-col px-6 pb-10 pt-20 sm:pb-12 sm:pt-24 md:pb-14 md:pt-28 lg:px-6 lg:pb-16",
    ) &&
    !heroSource.includes("flex-col justify-end px-6") &&
    heroContractSource.includes(
      'STANDARD_INTERNAL_HERO_COMPOSITION_BASELINE = "topics"',
    ),
  "Standard composition fixes the Topics start baseline and Product order across the Family",
);
assert(
  !internalPageLayoutSource.includes("heroHeightClassName") &&
    !internalPageLayoutSource.includes("PublicMediaImage") &&
    internalPageLayoutSource.includes("shouldRenderHero") &&
    internalPageLayoutSource.includes("<DynamicHeroSection") &&
    internalPageLayoutSource.includes(
      "compositionFooter={resolvedHeroSlotContent}",
    ) &&
    heroSource.includes('data-hero-composition-footer="page-composition"'),
  "Static internal fallbacks delegate to the same shared Hero presentation owner",
);
assert(
  heroEditorSource.includes("isStandardInternal") &&
    !heroEditorSource.includes("enableAlignment={!isStandardInternal}") &&
    !heroEditorSource.includes("enableBold={!isStandardInternal}") &&
    heroVisibilitySource.includes(
      "alignment={hasAlignmentControl ? alignment : undefined}",
    ) &&
    heroVisibilitySource.includes(
      "bold={hasBoldControl ? (bold ?? false) : undefined}",
    ) &&
    heroEditorSource.includes("...(!isStandardInternal"),
  "Standard Internal CMS exposes supported typography tools while keeping ordering fixed",
);

// Exercise the actual shared row: the CTA-only unset opt-in must not alter
// Hero's default explicit boolean submission or its native Bold control.
const heroUiLoader = createJiti(import.meta.url, {
  fsCache: false,
  jsx: { runtime: "automatic" },
});
const [{ default: AdminCard }, { AdminFormControlHeader }, { default: AdminFormSwitch }, { default: AdminTextFormatControls }] = await Promise.all([
  heroUiLoader.import("../src/components/admin/ui/AdminCard.tsx"),
  heroUiLoader.import("../src/components/admin/ui/AdminForm.tsx"),
  heroUiLoader.import("../src/components/admin/ui/AdminFormSwitch.tsx"),
  heroUiLoader.import("../src/components/admin/ui/AdminTextFormatControls.tsx"),
]);

// Hero removes authored helper defaults, not the shared optional description
// capability. Exercise the real section/context owners, including a future
// supplied description, rather than accepting a CSS-hidden helper or blank row.
const [{ AdminModuleSectionHeader, AdminModuleTabIcon }, { default: AdminPageContextHeader }] = await Promise.all([
  heroUiLoader.import("../src/components/admin/ui/AdminModuleTabs.tsx"),
  heroUiLoader.import("../src/components/admin/ui/AdminPageContextHeader.tsx"),
]);
const heroMetadata = getModuleKindMetadata("hero");
const heroTabIds = Object.keys(heroMetadata.editorSections);
const omittedHeroHelpers = [
  "أدر النصوص والعناصر الأساسية الظاهرة داخل الهيرو.",
  "أدر نصوص أزرار الإجراء ووجهاتها.",
  "أدر صور سطح المكتب والهاتف المحمول وتكوين عرضها من مكان واحد.",
  "راجع الصفحات المرتبطة بالهيرو وحدّث التعيينات عند الحاجة.",
  "شريحة علوية سينمائية — صور، عنوان، وCTA رئيسي للصفحة.",
];
function hasHeroHelperOmission(metadata) {
  return metadata && !metadata.descriptionAr && heroTabIds.every(id =>
    metadata.editorSections[id] && !metadata.editorSections[id].sectionDescriptionAr);
}
assert(hasHeroHelperOmission(heroMetadata) &&
  heroTabIds.length > 0 &&
  !getModuleEditorHeaderMetadata("hero", null, "هيرو محفوظ").descriptionAr &&
  getModuleEditorHeaderMetadata("hero", null, "هيرو محفوظ").titleAr === "هيرو محفوظ" &&
  !omittedHeroHelpers.some(text => JSON.stringify(heroMetadata).includes(text)),
"Hero metadata omits all redundant helpers while retaining its title, tabs and optional description path");
for (const id of heroTabIds) {
  const mutant = { ...heroMetadata, editorSections: { ...heroMetadata.editorSections,
    [id]: { ...heroMetadata.editorSections[id], sectionDescriptionAr: omittedHeroHelpers[0] } } };
  assert(!hasHeroHelperOmission(mutant), `Hero helper omission rejects a restored ${id} description default`);
}
assert(!hasHeroHelperOmission({ ...heroMetadata, descriptionAr: omittedHeroHelpers.at(-1) }),
  "Hero helper omission rejects restoring the redundant module description");

const futureHeroDescription = "وصف اختياري جديد للهيرو";
const helperSpan = text => `<span class="text-xs leading-5 text-white/55">${text}</span>`;
function hasOptionalControlDescription(Header) {
  const props = { title: "عنوان الهيرو", presentation: "leading-icon", icon: createElement("svg", { "data-hero-description-probe-icon": "" }) };
  const absent = renderToStaticMarkup(createElement(Header, props));
  const empty = renderToStaticMarkup(createElement(Header, { ...props, description: "" }));
  const supplied = renderToStaticMarkup(createElement(Header, { ...props, description: futureHeroDescription }));
  return absent === empty && !absent.includes('class="text-xs leading-5 text-white/55"') &&
    supplied.includes(helperSpan(futureHeroDescription)) &&
    supplied.replace(helperSpan(futureHeroDescription), "") === absent;
}
assert(hasOptionalControlDescription(AdminFormControlHeader),
  "Actual shared Control Header renders a supplied description, omits its node when absent, and preserves the exact title/icon/divider frame");
const moduleHeaderTree = ts.createSourceFile("AdminModuleTabs.tsx", readFileSync(resolve("src/components/admin/ui/AdminModuleTabs.tsx"), "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const controlHeaderSource = moduleHeaderTree.statements.find(node =>
  ts.isFunctionDeclaration(node) && node.name?.text === "AdminFormControlHeader").getText(moduleHeaderTree);
function compileControlDescriptionHeader(source) {
  const compiled = ts.transpileModule(source.replace(/^export /u, ""), {
    compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return new Function("React", `${compiled}\nreturn AdminFormControlHeader;`)({ createElement });
}
for (const [mutation, message] of [
  [controlHeaderSource.replace("{description ? (", "{true ? ("), "an empty helper node that would reserve a second-row gap"],
  [controlHeaderSource.replace("{description}</span>", "{null}</span>"), "a removed future description capability"],
]) {
  assert(mutation !== controlHeaderSource && !hasOptionalControlDescription(compileControlDescriptionHeader(mutation)),
    `Optional Hero description contract rejects ${message}`);
}
for (const id of heroTabIds) {
  const metadata = getModuleEditorSectionMetadata("hero", id);
  const props = { id, sectionHeading: metadata.sectionHeadingAr, icon: metadata.icon, sectionHeaderPresentation: "premium" };
  const absent = renderToStaticMarkup(createElement(AdminModuleSectionHeader, props));
  const authored = renderToStaticMarkup(createElement(AdminModuleSectionHeader, { ...props, sectionDescription: futureHeroDescription }));
  assert(absent === renderToStaticMarkup(createElement(AdminModuleSectionHeader, { ...props, sectionDescription: metadata.sectionDescriptionAr })) &&
    authored.includes(helperSpan(futureHeroDescription)) && authored.replace(helperSpan(futureHeroDescription), "") === absent &&
    absent.includes(`data-admin-tab-section-heading="${id}"`) && absent.includes('data-admin-tab-section-accent="premium"') && absent.includes('role="heading"'),
    `Actual Hero ${id} Section Header keeps title/icon/gold divider without a helper node and accepts a future description`);
}
const contextHeaderProps = { title: "هيرو محفوظ", composition: "editor", visualPreset: "blocks" };
const contextHeaderAbsent = renderToStaticMarkup(createElement(AdminPageContextHeader, contextHeaderProps));
const contextHeaderSupplied = renderToStaticMarkup(createElement(AdminPageContextHeader, { ...contextHeaderProps, description: futureHeroDescription }));
assert(!/<p\b/u.test(contextHeaderAbsent) && contextHeaderSupplied.includes(futureHeroDescription) &&
  contextHeaderSupplied.replace(/<p\b[^>]*>وصف اختياري جديد للهيرو<\/p>/u, "") === contextHeaderAbsent,
  "Actual Hero context Header omits the absent description node and retains the supplied-description capability without changing its chrome");

const heroRowTree = ts.createSourceFile("ModuleEditorPresentation.tsx", heroVisibilitySource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const heroTabsSource = heroRowTree.statements.find(node =>
  ts.isFunctionDeclaration(node) && node.name?.text === "ModuleEditorTabs").getText(heroRowTree);
const [{ default: AdminModuleTabs }, { AdminFormSection, ADMIN_FORM_STACK_CLASS_NAME }, heroSharedStyles, heroAdminUtilities] = await Promise.all([
  heroUiLoader.import("../src/components/admin/ui/AdminModuleTabs.tsx"),
  heroUiLoader.import("../src/components/admin/ui/AdminForm.tsx"),
  heroUiLoader.import("../src/lib/admin/admin-ui-styles.ts"),
  heroUiLoader.import("../src/lib/page-blocks/admin-utils.ts"),
]);
function renderHeroTabsDescription(source, description, scope = { kind: "hero", slug: undefined, tabIds: heroTabIds }) {
  const compiled = ts.transpileModule(source.replace(/^export /u, ""), {
    compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const Tabs = new Function(
    "React", "useSearchParams", "getModuleEditorSectionMetadata", "getModuleEditorSectionOrder", "AdminFormSection", "AdminModuleSectionHeader",
    "ADMIN_PREMIUM_HEADER_CHARCOAL_SURFACE_CLASS_NAME", "ADMIN_FORM_STACK_CLASS_NAME", "useState", "useCallback", "resolveModuleEditorTabId", "MODULE_EDITOR_TAB_FORM_FIELD", "AdminModuleTabs",
    `${compiled}\nreturn ModuleEditorTabs;`,
  )({ createElement, Fragment }, () => new URLSearchParams(), (kind, id, slug) => ({
    ...getModuleEditorSectionMetadata(kind, id, slug), sectionDescriptionAr: description,
  }), getModuleEditorSectionOrder, AdminFormSection, AdminModuleSectionHeader,
  heroSharedStyles.ADMIN_PREMIUM_HEADER_CHARCOAL_SURFACE_CLASS_NAME, ADMIN_FORM_STACK_CLASS_NAME, useState, useCallback,
  heroAdminUtilities.resolveModuleEditorTabId, heroAdminUtilities.MODULE_EDITOR_TAB_FORM_FIELD, AdminModuleTabs);
  return renderToStaticMarkup(createElement(Tabs, {
    moduleKind: scope.kind, moduleSlug: scope.slug, initialTabId: scope.tabIds[0],
    tabs: scope.tabIds.map(id => ({ id, content: createElement("input", { name: `description_probe_${id}`, defaultValue: "قيمة محفوظة" }) })),
  }));
}
function hasHeroTabsOptionalDescriptionFlow(source, scope = { kind: "hero", slug: undefined, tabIds: heroTabIds }) {
  const absent = renderHeroTabsDescription(source, undefined, scope);
  const authored = renderHeroTabsDescription(source, futureHeroDescription, scope);
  return !absent.includes('class="text-xs leading-5 text-white/55"') &&
    authored.split(helperSpan(futureHeroDescription)).length - 1 === scope.tabIds.length &&
    authored.replaceAll(helperSpan(futureHeroDescription), "") === absent &&
    scope.tabIds.every(id => absent.includes(`name="description_probe_${id}"`) && absent.includes(`data-admin-tab-section-heading="${id}"`));
}
assert(hasHeroTabsOptionalDescriptionFlow(heroTabsSource),
  "Actual Hero Tabs forwards optional metadata descriptions through the existing Section Header; absent helpers reserve no node and future helpers preserve every native child");
const lostHeroTabDescription = heroTabsSource.replace("sectionDescription: metadata.sectionDescriptionAr", "sectionDescription: undefined");
assert(lostHeroTabDescription !== heroTabsSource && !hasHeroTabsOptionalDescriptionFlow(lostHeroTabDescription),
  "Hero optional-description contract rejects losing the metadata-to-Tab-to-Section Header forwarding path");
const projectsHeroMetadata = getSlotModuleSlugMetadata("projects-hub-hero");
const projectsHeroTabs = Object.keys(projectsHeroMetadata.editorSections);
const projectsHeroScope = { kind: "content", slug: "projects-hub-hero", tabIds: projectsHeroTabs };
assert(projectsHeroTabs.length > 0 && projectsHeroTabs.every(id => !getModuleEditorSectionMetadata("content", id, projectsHeroScope.slug).sectionDescriptionAr) &&
  hasHeroTabsOptionalDescriptionFlow(heroTabsSource, projectsHeroScope) && !hasHeroTabsOptionalDescriptionFlow(lostHeroTabDescription, projectsHeroScope),
  "Projects Hub Hero retains all specialized tab headings/native children, omits redundant helpers, and preserves optional descriptions through the same shared Tabs owner");
const heroRowNode = heroRowTree.statements.find(node =>
  ts.isFunctionDeclaration(node) && node.name?.text === "ModuleEditorVisibilityAlignRow");
if (!heroRowNode || !heroRowNode.getText(heroRowTree).includes("<AdminCard")) {
  throw new Error("The actual shared Hero row must delegate its canonical surface to AdminCard.");
}
const heroRowSource = heroRowNode.getText(heroRowTree);
function compileHeroVisibilityRow(source, Card) {
  const compiled = ts.transpileModule(source.replace(/^export /u, ""), {
    compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return new Function(
    "React", "useState", "AdminCard", "AdminFormControlHeader", "AdminFormSwitch", "AdminTextFormatControls", "useOptionalAdminFormRuntime",
    `${compiled}\nreturn ModuleEditorVisibilityAlignRow;`,
  )({ createElement, Fragment }, useState, Card, AdminFormControlHeader, AdminFormSwitch, AdminTextFormatControls, () => null);
}
const ModuleVisibilityAlignRow = compileHeroVisibilityRow(heroRowSource, AdminCard);
function compileHeroFamilyAdapter(source, Row) {
  const tree = ts.createSourceFile("HeroVisibilityAlignRow.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const owner = tree.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === "HeroVisibilityAlignRow");
  if (!owner) throw new Error("Hero adapter must retain its actual declarative shared-row delegation");
  const compiled = ts.transpileModule(owner.getText(tree).replace(/^export default /u, ""), { compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 } }).outputText;
  return new Function("React", "ModuleEditorVisibilityAlignRow", `${compiled}\nreturn HeroVisibilityAlignRow;`)({ createElement }, Row);
}
const HeroVisibilityAlignRow = compileHeroFamilyAdapter(heroVisibilityAdapterSource, ModuleVisibilityAlignRow);
assert(hasHeroVisibilityAdapterOwnership(heroVisibilityAdapterSource),
  "Hero's existing adapter selects tools once by default and delegates the optional explicit port plus all field/state/rendering decisions to the canonical row");

const compactHeroProps = {
  label: "عنوان الاختبار",
  showName: "show_title",
  alignmentName: "title_alignment",
  boldName: "title_bold",
  showDefault: true,
  alignmentDefault: "center",
};
function hasHeroToolsVisibilityContract(adapterSource, rowSource) {
  const Row = compileHeroVisibilityRow(rowSource, AdminCard);
  const Adapter = compileHeroFamilyAdapter(adapterSource, Row);
  for (const cardPresentation of ["field", "premium"]) for (const showDefault of [false, true]) for (const enableVisibility of [false, true]) for (const controlMode of ["text", "visibility-only"]) {
    const props = { label: "عنوان الاختبار", showName: "show_title", showDefault, enableVisibility, cardPresentation, controlMode,
      ...(controlMode === "text" ? { alignmentName: "title_alignment", boldName: "title_bold", alignmentDefault: "center", boldDefault: true } : {}) };
    const normal = renderToStaticMarkup(createElement(Row, props));
    const tools = renderToStaticMarkup(createElement(Row, { ...props, visibilityPlacement: "tools" }));
    const actual = renderToStaticMarkup(createElement(Adapter, props));
    const explicitTitle = renderToStaticMarkup(createElement(Row, { ...props, visibilityPlacement: "title" }));
    const adapterTitle=renderToStaticMarkup(createElement(Adapter,{...props,visibilityPlacement:"title"}));
    const adapterTools=renderToStaticMarkup(createElement(Adapter,{...props,visibilityPlacement:"tools"}));
    const adapterUndefined=renderToStaticMarkup(createElement(Adapter,{...props,visibilityPlacement:undefined}));
    if (normal !== tools || actual !== tools || normal.includes('data-module-editor-visibility-placement="title"') ||
      adapterTitle!==explicitTitle||adapterUndefined!==tools||adapterTools!==tools||
      !explicitTitle.includes('data-module-editor-visibility-placement="title"') || explicitTitle.includes("ظاهر") || explicitTitle.includes("مخفي") ||
      JSON.stringify(normal.match(/<input\b[^>]*>/gu)) !== JSON.stringify(explicitTitle.match(/<input\b[^>]*>/gu))) return false;
    const visibleSwitches = (actual.match(/role="switch"/gu) ?? []).length;
    if (visibleSwitches !== (enableVisibility ? 1 : 0)) return false;
    if (enableVisibility && (!explicitTitle.includes('data-admin-form-switch-surface="embedded"') || !actual.includes("relative inline-flex h-5 w-9 shrink-0") || (cardPresentation === "field" && !actual.includes('data-admin-form-switch-surface="embedded"')))) return false;
    if (controlMode === "text") {
      if (!actual.includes('data-admin-text-format-bold=""') || !actual.includes('data-admin-text-alignment="center"')) return false;
      if (enableVisibility && explicitTitle.indexOf('aria-label="إظهار عنوان الاختبار"') > explicitTitle.indexOf('data-admin-text-format-bold=""')) return false;
    } else if (actual.includes('data-admin-text-format-bold=""') || actual.includes('data-admin-text-alignment="')) return false;
    if (controlMode === "visibility-only" && !enableVisibility && actual.includes('role="toolbar"')) return false;
    if (cardPresentation === "premium" && enableVisibility && !normal.includes(showDefault ? "ظاهر" : "مخفي")) return false;
  }
  return true;
}
assert(hasHeroToolsVisibilityContract(heroVisibilityAdapterSource, heroRowSource),
  "Actual Hero adapter inherits canonical tools for omitted/undefined/tools, preserves explicit title mechanism across16 Field/Premium/visibility states and retains exact shared output and ordered native values");
for (const mutant of [
  heroVisibilityAdapterSource.replace('props.visibilityPlacement ?? "tools"', 'props.visibilityPlacement ?? "title"'),
  heroVisibilityAdapterSource.replace('props.visibilityPlacement ?? "tools"', 'props.visibilityPlacement'),
  heroVisibilityAdapterSource.replace('props.visibilityPlacement ?? "tools"', '"tools"'),
  heroVisibilityAdapterSource.replace("{...props}", '{...props} showName="foreign_name"'),
]) assert(mutant !== heroVisibilityAdapterSource && (!hasHeroVisibilityAdapterOwnership(mutant) || !hasHeroToolsVisibilityContract(mutant, heroRowSource)),
  "Hero adapter rejects lost family composition, foreign native fields or local rendering overrides");
for (const mutant of [
  heroRowSource.replace('visibilityPlacement = "tools"', 'visibilityPlacement = "title"'),
  heroRowSource.replace('titleVisibility && enableVisibility ? renderControls(`إظهار ${label}`, "visibility", "compact")', 'false ? renderControls(`إظهار ${label}`, "visibility", "compact")'),
  heroRowSource.replace("compactCard || titleVisibility", "compactCard"),
  heroRowSource.replace("{!titleVisibility && enableVisibility ?", "{enableVisibility ?"),
]) assert(mutant !== heroRowSource && !hasHeroToolsVisibilityContract(heroVisibilityAdapterSource, mutant),
  "Shared visibility placement rejects a changed generic default, missing/duplicated title Switch or framed Premium title status");
// Preserve the exact historical comparison input across Git checkout platforms.
const beforeActionFrameBytes = readFileSync(new URL("./fixtures/internal-hero-before-action-frame.txt", import.meta.url));
strictAssert.equal(createHash("sha256").update(beforeActionFrameBytes).digest("hex"),
  "a067d8f3f99eab42288387e759f0c4406869290effe9b80dbec228feccfecb75",
  "Internal Hero comparison must use the preserved before-action-frame reference");
const beforeActionFrameTree = heroCompositionAst(beforeActionFrameBytes.toString("utf8")).tree;
const beforeActionFrameSource = beforeActionFrameTree.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === "ModuleEditorVisibilityAlignRow").getText(beforeActionFrameTree);
function hasHeroHeaderActionsFrameContract(source) {
  const Row = compileHeroVisibilityRow(source, AdminCard);
  const Before = compileHeroVisibilityRow(beforeActionFrameSource, AdminCard);
  for (const cardPresentation of [undefined, "field", "premium"]) for (const withIcon of [false, true]) for (const enableVisibility of [false, true]) for (const formatting of [false, true]) for (const visibilityPlacement of ["tools", "title"]) {
    const props = { label: "عنصر محفوظ", showName: "frame_show", showDefault: true, enableVisibility, visibilityPlacement,
      ...(cardPresentation === undefined ? {} : { cardPresentation }), ...(withIcon ? { icon: createElement("svg", { "data-frame-icon": "" }) } : {}),
      ...(formatting ? { alignmentName: "frame_alignment", boldName: "frame_bold", alignmentDefault: "center", boldDefault: true } : {}) };
    const actual = renderToStaticMarkup(createElement(Row, props));
    const prior = renderToStaticMarkup(createElement(Before, props));
    const ast = heroCompositionAst(actual);
    const groups = ast.tags("div").filter(node => ast.has(node, "data-module-editor-header-actions"));
    const expectedGroup = visibilityPlacement === "tools" || formatting;
    if (groups.length !== (expectedGroup ? 1 : 0)) return false;
    if (expectedGroup) {
      const classes = (ast.attr(groups[0], "class") ?? "").replace(/^"|"$/gu, "").split(/\s+/u);
      const heightClasses = classes.filter(token => /^(?:min-h-|max-h-|h-)/u.test(token));
      const expectedMinimum = withIcon && cardPresentation !== "premium";
      if (JSON.stringify(heightClasses) !== JSON.stringify(expectedMinimum ? ["min-h-8"] : [])) return false;
    }
    if (actual.replaceAll(' data-module-editor-header-actions=""', "").replaceAll(" min-h-8", "") !== prior ||
      JSON.stringify(actual.match(/<input\b[^>]*>/gu)) !== JSON.stringify(prior.match(/<input\b[^>]*>/gu))) return false;
  }
  return true;
}
assert(hasHeroHeaderActionsFrameContract(heroRowSource),
  "Actual shared Header Actions use a natural32px minimum only for compact icon rows across48 states; Premium/iconless boundaries, controls and ordered native output preserve frozen-before parity");
for (const [from, to] of [
  ['compactCard && icon ? " min-h-8" : ""', 'false ? " min-h-8" : ""'],
  ['compactCard && icon ? " min-h-8" : ""', 'true ? " min-h-8" : ""'],
  ['" min-h-8"', '" h-8"'],
  ['" min-h-8"', '" min-h-8 max-h-8"'],
  ['data-module-editor-header-actions=""', 'data-unowned-header-actions=""'],
]) {
  const mutant = heroRowSource.replace(from, to);
  assert(mutant !== heroRowSource && !hasHeroHeaderActionsFrameContract(mutant),
    "Shared Header Actions reject lost minimum, leakage to other variants, fixed/capped height or a detached action group");
}
const heroStatusSource = heroRowTree.statements.find(node =>
  ts.isFunctionDeclaration(node) && node.name?.text === "ModuleEditorStatusSwitch").getText(heroRowTree);
function hasHeroStatusPortContract(source) {
  const received = [];
  const compiled = ts.transpileModule(source.replace(/^export /u, ""), {
    compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const Status = new Function("React", "AdminFormSwitch", `${compiled}\nreturn ModuleEditorStatusSwitch;`)({ createElement }, props => {
    received.push(props); return createElement(AdminFormSwitch, props);
  });
  return ["published", "unpublished"].every(status => [{}, { controlSize: "compact", presentation: "field" }, { controlSize: "compact", surface: false }].every(ports => {
    received.length = 0;
    const markup = renderToStaticMarkup(createElement(Status, { status, ...ports }));
    const props = received[0];
    return received.length === 1 && props.name === "status" && props.defaultChecked === (status === "published") && props.uncheckedValue === "unpublished" && props.value === "published" &&
      props.controlSize === ports.controlSize && props.presentation === ports.presentation && props.surface === (ports.surface ?? true) &&
      (markup.match(/name="status"/gu) ?? []).length === 2 && markup.includes("relative inline-flex h-5 w-9 shrink-0");
  }));
}
assert(hasHeroStatusPortContract(heroStatusSource),
  "Actual Module Status forwards only explicitly selected Compact/Field ports and preserves both published/unpublished native states and the36x20 track");
for (const mutant of [
  heroStatusSource.replace("presentation={presentation}", "presentation={undefined}"),
  heroStatusSource.replace("presentation={presentation}", 'presentation="field"'),
  heroStatusSource.replace("controlSize={controlSize}", "controlSize={undefined}"),
  heroStatusSource.replace('uncheckedValue="unpublished"', 'uncheckedValue="published"'),
]) assert(mutant !== heroStatusSource && !hasHeroStatusPortContract(mutant),
  "Module Status rejects lost/leaked presentation ports or a changed unchecked native value");
const compactHeroMarkup = renderToStaticMarkup(createElement(HeroVisibilityAlignRow, compactHeroProps,
  createElement("input", { name: "authored_title", defaultValue: "نص محفوظ" })));

function hasHeroCardPresentationContract(source) {
  const received = [];
  const Row = compileHeroVisibilityRow(source, props => {
    received.push(props.presentation);
    return createElement(AdminCard, props);
  });
  return [[{}, "field"], [{ cardPresentation: "premium" }, "premium"], [{ cardPresentation: "field" }, "field"]]
    .every(([ports, expected]) => {
      received.length = 0;
      renderToStaticMarkup(createElement(Row, { ...compactHeroProps, ...ports }));
      return received.length === 1 && received[0] === expected;
    });
}
assert(hasHeroCardPresentationContract(heroRowSource),
  "Actual Hero row defaults to field and forwards both explicit cardPresentation variants to AdminCard");
const oldHeroDefault = heroRowSource.replace('cardPresentation = "field"', 'cardPresentation = "premium"');
assert(oldHeroDefault !== heroRowSource && !hasHeroCardPresentationContract(oldHeroDefault),
  "Hero card presentation contract rejects restoring the old premium default");

// Mutate the delegated prop, not the expected observations or product files.
const heroCardOpening = heroCompositionAst(heroRowSource).tags("AdminCard")[0];
const cardPresentationAttribute = heroCardOpening.attributes.properties.find(node =>
  ts.isJsxAttribute(node) && node.name.getText() === "presentation");
const propStart = cardPresentationAttribute?.getStart() ?? heroCardOpening.attributes.end;
const propEnd = cardPresentationAttribute?.end ?? propStart;
for (const [value, regression] of [
  ["{undefined}", "drops the presentation"],
  ['"premium"', "hard-codes premium and ignores the field opt-in"],
  ['"field"', "ignores the explicit premium override"],
]) {
  const mutant = `${heroRowSource.slice(0, propStart)} presentation=${value}${heroRowSource.slice(propEnd)}`;
  assert(mutant !== heroRowSource && !hasHeroCardPresentationContract(mutant),
    `Hero card presentation contract rejects a row that ${regression}`);
}
assert(
  compactHeroMarkup.includes('data-module-editor-settings-composition="compact-inline"') &&
    compactHeroMarkup.includes('aria-label="تنسيق عنوان الاختبار"') &&
    compactHeroMarkup.includes('aria-label="إظهار عنوان الاختبار"') &&
    compactHeroMarkup.indexOf('data-module-editor-settings-header=""') < compactHeroMarkup.indexOf('data-admin-text-format-bold=""') &&
    compactHeroMarkup.indexOf('data-admin-text-format-bold=""') < compactHeroMarkup.indexOf('data-module-editor-settings-body=""') &&
    compactHeroMarkup.indexOf('data-module-editor-settings-body=""') < compactHeroMarkup.indexOf('name="authored_title"') &&
    (compactHeroMarkup.match(/name="(?:show_title|title_alignment|title_bold|authored_title)"/gu) ?? []).length === 4,
  "Actual compact Hero row SSR keeps separate native visibility/format toolbars in the header, authored body and exactly one submitted field per value",
);

  for (const preserveUnsetBold of [false, true]) {
    for (const boldDefault of [undefined, false, true]) {
      for (const enableBold of [false, true]) {
        const markup = renderToStaticMarkup(createElement(HeroVisibilityAlignRow, {
          label: "عنوان الاختبار",
          showName: "show_title",
          alignmentName: "title_alignment",
          boldName: "title_bold",
          showDefault: false,
          alignmentDefault: "center",
          enableBold,
          ...(preserveUnsetBold ? { preserveUnsetBold } : {}),
          ...(boldDefault === undefined ? {} : { boldDefault }),
        }));
        const hiddenFields = [...markup.matchAll(/<input\b[^>]*>/gu)]
          .map(([tag]) => tag)
          .filter(tag => /\btype="hidden"/u.test(tag))
          .map(tag => [
            /\bname="([^"]+)"/u.exec(tag)?.[1],
            /\bvalue="([^"]*)"/u.exec(tag)?.[1],
          ]);
        const expectedBold = preserveUnsetBold ? boldDefault : (boldDefault ?? false);
        const boldInputs = hiddenFields.filter(([name]) => name === "title_bold");
        const boldButtons = [...markup.matchAll(/<button\b[^>]*>/gu)]
          .map(([tag]) => tag)
          .filter(tag => tag.includes('data-admin-text-format-bold=""'));
        const fieldsArePreserved =
          JSON.stringify(hiddenFields) === JSON.stringify([
            ["show_title", "false"],
            ["title_alignment", "center"],
            ...(expectedBold === undefined ? [] : [["title_bold", String(expectedBold)]]),
          ]) &&
          boldInputs.length === (expectedBold === undefined ? 0 : 1) &&
          boldButtons.length === (enableBold ? 1 : 0) &&
          boldButtons.every(tag =>
            tag.includes(`aria-pressed="${String(boldDefault ?? false)}"`) &&
            tag.includes('type="button"') &&
            !/\bdisabled(?:=|\s|>)/u.test(tag)) &&
          !markup.includes('name="undefined"');
        const submitted = new FormData();
        for (const [name, value] of hiddenFields) submitted.append(name, value);
        const heroRoundtrip = preserveUnsetBold ||
          ["home-cinematic", "internal-page", "project-detail"].every(variant => {
            const parsed = parseHeroContentControlsFormData(submitted);
            const saved = normalizeHeroTemplateProductConfig(parsed, variant);
            const reloaded = resolveHeroContentControlsForVariant(JSON.parse(JSON.stringify(saved)), variant);
            return reloaded.titleBold === expectedBold &&
              reloaded.showTitle === false && reloaded.titleAlignment === "center";
          });
        assert(
          fieldsArePreserved && heroRoundtrip,
          `Actual unified Hero row: Bold ${String(boldDefault)}, control ${enableBold ? "enabled" : "hidden"}, unset opt-in ${preserveUnsetBold} retains native submission and parser roundtrip`,
        );
      }
    }
  }

function findSharedBoldButton(node) {
  if (!isValidElement(node)) return undefined;
  if (node.type === "button" && node.props["data-admin-text-format-bold"] === "") return node;
  for (const child of Children.toArray(node.props.children)) {
    const found = findSharedBoldButton(child);
    if (found) return found;
  }
  return undefined;
}
for (const bold of [false, true]) {
  let changedValue;
  const button = findSharedBoldButton(AdminTextFormatControls({
    bold,
    onBoldChange: next => { changedValue = next; },
  }));
  button?.props.onClick();
  assert(
    button?.props["aria-pressed"] === bold && changedValue === !bold,
    `Actual shared Bold button toggles ${bold} to ${!bold} through its existing callback`,
  );
}

// Resolve the actual Hero link/read chain. Only the registered pages provider
// uses in-memory fixture data; no database client or production data is called.
const heroLinkLoader = createJiti(import.meta.url, {
  fsCache: false,
  alias: { "server-only": resolve("node_modules/next/dist/compiled/server-only/empty.js") },
});
const { resolveHeroConfigLinks } = await heroLinkLoader.import("../src/lib/admin/links/hero-config.ts");
const { getHeroConfig, readHeroLinkTarget } = await heroLinkLoader.import("../src/lib/page-sections.ts");
// A dependency-only token probe exercises the actual consumer JSX and Field/
// Link functions. It is SSR propagation proof, not computed browser geometry;
// no consumer, token source or Product file is modified by this experiment.
const [{ AdminFormGrid, AdminFormGridItem, AdminFormError }, { default: AdminFormListboxSelect }, { default: AdminActionButton }, { AdminDataGridActionIcon }, heroLinkForms, heroLinkValues] = await Promise.all([
  heroUiLoader.import("../src/components/admin/ui/AdminFormRuntime.tsx"),
  heroUiLoader.import("../src/components/admin/ui/AdminFormListboxSelect.tsx"),
  heroUiLoader.import("../src/components/admin/ui/AdminActionButton.tsx"),
  heroUiLoader.import("../src/components/admin/ui/AdminDataGrid.tsx"),
  heroUiLoader.import("../src/lib/admin/links/form-fields.ts"),
  heroUiLoader.import("../src/lib/admin/links/serialize.ts"),
]);
const fieldOwnerTree = ts.createSourceFile("AdminForm.tsx", readFileSync(resolve("src/components/admin/ui/AdminForm.tsx"), "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const fieldOwnerSource = fieldOwnerTree.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === "AdminFormField").getText(fieldOwnerTree);
const linkOwnerTree = ts.createSourceFile("AdminLinkField.tsx", readFileSync(resolve("src/components/admin/ui/AdminLinkField.tsx"), "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const linkOwnerStatements = linkOwnerTree.statements.filter(node => ts.isFunctionDeclaration(node) && ["supportsPageAnchor", "AdminLinkField"].includes(node.name?.text) ||
  ts.isVariableStatement(node) && node.declarationList.declarations.some(declaration => declaration.name.getText(linkOwnerTree) === "KIND_LABELS"));
strictAssert.equal(linkOwnerStatements.length, 3);
const managerCreateAst = heroCompositionAst(heroManagerSource);
const managerCreateGrid = managerCreateAst.tags("AdminFormGrid").find(node => managerCreateAst.has(node, "fieldContainers"));
const transpileOwner = source => ts.transpileModule(source.replace(/^export default /u, "").replace(/^export /u, ""), { compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 } }).outputText;
function compileHeroCtaFillConsumer(token, source = heroCtaEditorSource, VisibilityRow = HeroVisibilityAlignRow, overrides = {}) {
  const styles = overrides.styles ?? heroSharedStyles;
  const Grid = overrides.Grid ?? AdminFormGrid;
  const FieldClass = overrides.fieldClassName ?? heroAdminUtilities.fieldClassName;
  const Field = new Function("React", "adminFormLabelClassName", "adminFormHintClassName", "ADMIN_FORM_INLINE_FIELD_LAYOUT_CLASS_NAME", "ADMIN_FORM_INLINE_COMPACT_FIELD_CLASS_NAME", "ADMIN_FORM_INLINE_FILL_CONTROL_CLASS_NAME", "adminFormInlineControlWidthStyle",
    `${transpileOwner(fieldOwnerSource)}\nreturn AdminFormField;`)({ createElement, Fragment }, styles.adminFormLabelClassName, styles.adminFormHintClassName,
    styles.ADMIN_FORM_INLINE_FIELD_LAYOUT_CLASS_NAME, styles.ADMIN_FORM_INLINE_COMPACT_FIELD_CLASS_NAME, token, styles.adminFormInlineControlWidthStyle);
  const forbidden = () => { throw new Error("SSR propagation must not open a Picker or read a provider"); };
  const linkCode = linkOwnerStatements.map(node => transpileOwner(node.getText(linkOwnerTree))).join("\n");
  const Link = new Function("React", "useMemo", "useState", "useEffect", "emptyAdminLink", "serializeAdminLink", "adminLinkHiddenInputNames", "resolveAdminLinkAjax", "unstable_rethrow", "AdminFormField", "AdminActionButton", "AdminLinkPicker", "AdminDataGridActionIcon", "adminFormFieldClassName", "adminFormLabelClassName", "adminFormHintClassName", "useOptionalAdminFormRuntime",
    `${linkCode}\nreturn AdminLinkField;`)({ createElement, Fragment }, useMemo, useState, useEffect, heroLinkValues.emptyAdminLink, heroLinkValues.serializeAdminLink, heroLinkForms.adminLinkHiddenInputNames,
    forbidden, forbidden, Field, AdminActionButton, forbidden, AdminDataGridActionIcon, styles.adminFormFieldClassName, styles.adminFormLabelClassName, styles.adminFormHintClassName, () => null);
  const sectionSource = heroRowTree.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === "ModuleEditorSection").getText(heroRowTree);
  const Section = new Function("React", "AdminFormSection", `${transpileOwner(sectionSource)}\nreturn ModuleEditorSection;`)({ createElement }, overrides.SectionOwner ?? AdminFormSection);
  const ctaOwnerTree = ts.createSourceFile("HeroCtaFields.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const ctaOwnerSource = ctaOwnerTree.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === "HeroCtaFields").getText(ctaOwnerTree);
  const Cta = new Function("React", "AdminFormGrid", "AdminFormField", "AdminLinkField", "ModuleEditorSection", "AdminModuleTabIcon", "fieldClassName", "HeroVisibilityAlignRow", "MODULE_EDITOR_TERMINOLOGY",
    `${transpileOwner(ctaOwnerSource)}\nreturn HeroCtaFields;`)({ createElement }, Grid, Field, Link, Section, AdminModuleTabIcon, FieldClass, VisibilityRow, MODULE_EDITOR_TERMINOLOGY);
  return { Cta, Field, Section };
}
function renderHeroFillConsumers(token) {
  const { Cta, Field } = compileHeroCtaFillConsumer(token);
  const Status = new Function("React", "AdminFormSwitch", `${transpileOwner(heroStatusSource)}\nreturn ModuleEditorStatusSwitch;`)({ createElement }, AdminFormSwitch);
  const CreateFields = new Function("React", "AdminFormGrid", "AdminFormField", "AdminFormError", "AdminFormListboxSelect", "ModuleEditorStatusSwitch", "fieldClassName", "HERO_TEMPLATE_VARIANT_OPTIONS_AR",
    `${transpileOwner(`function HeroCreateFields() { const fieldErrors = {}, setCreateVariant=()=>{}; return (${managerCreateGrid.parent.getText()}); }`)}\nreturn HeroCreateFields;`)({ createElement }, AdminFormGrid, Field, AdminFormError, AdminFormListboxSelect, Status, heroAdminUtilities.fieldClassName,
    HERO_TEMPLATE_VARIANT_OPTIONS_AR);
  const link = { link_kind: "internal", linked_type: "pages", linked_id: 2, href: "/about", anchor: "team", target: "_self" };
  return [
    { consumer: "HeroCtaFields/admin", markup: renderToStaticMarkup(createElement(Cta, { primaryLabel: "زر أساسي", secondaryLabel: "زر ثانوي", primaryLink: link, secondaryLink: link })) },
    { consumer: "HeroCtaFields/project-domain", markup: renderToStaticMarkup(createElement(Cta, { linkSource: "project-domain", primaryLabel: "فتح المشروع" })) },
    { consumer: "HeroManagerClient/actual-create-grid", markup: renderToStaticMarkup(createElement(CreateFields)) },
  ];
}
const fillProbeToken = "canonical-field-fill-propagation-probe";
const actualHeroFillFrames = renderHeroFillConsumers(heroSharedStyles.ADMIN_FORM_INLINE_FILL_CONTROL_CLASS_NAME);
const probedHeroFillFrames = renderHeroFillConsumers(fillProbeToken);
assert(actualHeroFillFrames.every((frame, index) => {
  const probed = probedHeroFillFrames[index];
  return frame.consumer === probed.consumer && frame.markup.includes(heroSharedStyles.ADMIN_FORM_INLINE_FILL_CONTROL_CLASS_NAME) &&
    probed.markup.includes(fillProbeToken) && probed.markup.replaceAll(fillProbeToken, heroSharedStyles.ADMIN_FORM_INLINE_FILL_CONTROL_CLASS_NAME) === frame.markup;
}), "One isolated Field fill token change reaches actual physical Hero CTA text/Anchors, Project-domain CTA and Create fields without consumer edits or native/output changes");
console.log(`Hero Field fill SSR propagation: ${JSON.stringify(probedHeroFillFrames.map(frame => ({ consumer: frame.consumer, fields: frame.markup.split(fillProbeToken).length - 1 })))}; computed geometry remains Browser evidence.`);
// Exercise each actual CTA branch, not just the row/adapter in isolation. The
// same compiled consumer supplies the children to the canonical tools/title
// rows, so placement equality cannot hide a native field or value change.
function hasHeroCtaToolsContract(source, VisibilityRow = HeroVisibilityAlignRow) {
  const { Cta } = compileHeroCtaFillConsumer(heroSharedStyles.ADMIN_FORM_INLINE_FILL_CONTROL_CLASS_NAME, source, VisibilityRow);
  const namedInputs = markup => markup.match(/<input\b[^>]*\bname="[^"]+"[^>]*>/gu) ?? [];
  for (const linkSource of ["admin", "project-domain"]) for (const showDefault of [false, true]) for (const boldDefault of [false, true]) for (const alignmentDefault of ["left", "center", "right"]) for (const enableAlignment of [false, true]) {
    const props = { linkSource, showDefault, boldDefault, alignmentDefault, enableAlignment, primaryLabel: "فتح المشروع", secondaryLabel: "زر ثانوي" };
    const row = Cta(props);
    if (!isValidElement(row) || row.type !== VisibilityRow) return false;
    const actual = renderToStaticMarkup(createElement(Cta, props));
    const tools = renderToStaticMarkup(createElement(ModuleVisibilityAlignRow, { ...row.props, visibilityPlacement: "tools" }));
    const title = renderToStaticMarkup(createElement(ModuleVisibilityAlignRow, { ...row.props, visibilityPlacement: "title" }));
    const actualInputs = namedInputs(actual);
    const names = actualInputs.map(input => /\bname="([^"]+)"/u.exec(input)?.[1]);
    if (actual !== tools || actual === title || actual.includes('data-module-editor-visibility-placement="title"') ||
      !actual.includes('data-module-editor-settings-header=""') || (actual.match(/role="switch"/gu) ?? []).length !== 1 ||
      !actual.includes('data-admin-form-switch-surface="embedded"') || !actual.includes("relative inline-flex h-5 w-9 shrink-0") ||
      JSON.stringify(actualInputs) !== JSON.stringify(namedInputs(title)) ||
      JSON.stringify(names.slice(0, 3)) !== JSON.stringify(["show_cta", "cta_alignment", "cta_bold"]) ||
      !names.includes("primary_cta_label")) return false;
    if (linkSource === "project-domain" && (JSON.stringify(names) !== JSON.stringify(["show_cta", "cta_alignment", "cta_bold", "primary_cta_label"]) || actual.includes("data-admin-link-field="))) return false;
    if (linkSource === "admin" && !names.includes("secondary_cta_label")) return false;
  }
  return true;
}
assert(hasHeroCtaToolsContract(heroCtaEditorSource),
  "Both actual CTA branches render the canonical tools header across48 visibility/Bold/alignment states, preserving title-placement ordered native inputs and project-domain link ownership");
for (const mutant of heroCtaPlacementMutants) {
  assert(mutant.source !== heroCtaEditorSource && !hasHeroCtaSections(mutant.source),
    `CTA source adoption rejects a local ${mutant.placement} override for ${mutant.label}`);
  assert(hasHeroCtaToolsContract(mutant.source) === (mutant.placement === "tools"),
    `Actual CTA SSR distinguishes duplicate tools output from a title regression for ${mutant.label} while the explicit shared mechanism remains available`);
}
// Change only the injected family policy. Compile the actual text/CTA/source
// owners and the actual Project Detail row JSX, including its real order child;
// unrelated media and server actions are not part of this SSR boundary.
const [heroPresentationContract, heroConfigOwner, heroControlOwner, { stripHtml }] = await Promise.all([
  heroUiLoader.import("../src/lib/page-blocks/module-editor-presentation-contract.ts"),
  heroUiLoader.import("../src/lib/page-blocks/projects-hub-config.ts"),
  heroUiLoader.import("../src/lib/hero/hero-content-controls.ts"),
  heroUiLoader.import("../src/lib/rich-text/html-utils.ts"),
]);
function renderActualHeroToolbarConsumers(VisibilityRow, overrides = {}) {
  const styles = overrides.styles ?? heroSharedStyles;
  const Grid = overrides.Grid ?? AdminFormGrid, Card = overrides.Card ?? AdminCard;
  const stack = overrides.stack ?? ADMIN_FORM_STACK_CLASS_NAME;
  const FieldClass = overrides.fieldClassName ?? heroAdminUtilities.fieldClassName;
  const { Cta, Field, Section } = compileHeroCtaFillConsumer(styles.ADMIN_FORM_INLINE_FILL_CONTROL_CLASS_NAME, heroCtaEditorSource, VisibilityRow, overrides);
  const ownerFunction = (tree, name) => tree.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name).getText(tree);
  const FieldGrid = new Function("React", "AdminFormGrid", `${transpileOwner(ownerFunction(heroRowTree, "ModuleEditorFieldGrid"))}\nreturn ModuleEditorFieldGrid;`)({ createElement }, Grid);
  const GridField = new Function("React", "AdminFormGridItem", "getModuleEditorFieldSpan", `${transpileOwner(ownerFunction(heroRowTree, "ModuleEditorField"))}\nreturn ModuleEditorField;`)({ createElement }, AdminFormGridItem, heroPresentationContract.getModuleEditorFieldSpan);
  const Text = new Function("React", "useState", "stripHtml", "fieldClassName", "HeroVisibilityAlignRow", "AdminModuleTabIcon",
    `${transpileOwner(ownerFunction(heroCompositionAst(heroTextFieldSource).tree, "HeroTextFieldRow"))}\nreturn HeroTextFieldRow;`)({ createElement }, useState, stripHtml, FieldClass, VisibilityRow, AdminModuleTabIcon);
  const projectHubTree = heroCompositionAst(projectsHubEditorSource).tree;
  const ProjectHub = new Function("React", "ADMIN_FORM_STACK_CLASS_NAME", "AdminCard", "AdminFormControlHeader", "AdminFormField", "AdminFormGrid", "AdminFormListboxSelect", "AdminModuleTabIcon", "ModuleEditorFieldGrid", "ModuleEditorField", "ModuleEditorSection", "HeroVisibilityAlignRow", "ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME", "adminFormFieldClassName", "adminFormLabelClassName", "adminFormTextareaClassName", "PROJECTS_HUB_HERO_PROJECT_TYPES",
    `${transpileOwner(ownerFunction(projectHubTree, "ProjectsHubHeroModuleEditor"))}\nreturn ProjectsHubHeroModuleEditor;`)({ createElement }, stack, Card, AdminFormControlHeader, Field, Grid, overrides.Listbox ?? AdminFormListboxSelect, AdminModuleTabIcon, FieldGrid, GridField, Section, VisibilityRow, styles.ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME, styles.adminFormFieldClassName, styles.adminFormLabelClassName, styles.adminFormTextareaClassName, heroConfigOwner.PROJECTS_HUB_HERO_PROJECT_TYPES);
  const RepeaterGrid = new Function("React", "AdminFormGrid", `${transpileOwner(ownerFunction(heroRowTree, "ModuleEditorRepeaterGrid"))}\nreturn ModuleEditorRepeaterGrid;`)({ createElement }, Grid);
  const orderTree = heroCompositionAst(heroOrderEditorSource).tree;
  const orderDeclarations = orderTree.statements.filter(node => ts.isFunctionDeclaration(node) && ["ProjectHeroActionOrderEditor", "HeroElementOrderEditor"].includes(node.name?.text) ||
    ts.isVariableStatement(node) && node.declarationList.declarations.some(declaration => declaration.name.getText(orderTree) === "PROJECT_HERO_ACTION_VISIBILITY_FIELDS"));
  strictAssert.equal(orderDeclarations.length, 3);
  const Order = new Function("React", "useState", "ModuleEditorRepeaterGrid", "AdminActionButton", "AdminCard", "AdminFormControlHeader", "AdminFormSwitch", "AdminModuleTabIcon", "DEFAULT_HERO_ELEMENT_ORDER", "HERO_ELEMENT_LABELS_AR", "PROJECT_HERO_ACTION_LABELS_AR", "normalizeProjectHeroActionOrder", "normalizeHeroElementOrder",
    `${orderDeclarations.map(node => transpileOwner(node.getText(orderTree))).join("\n")}\nreturn HeroElementOrderEditor;`)({ createElement }, useState, RepeaterGrid, AdminActionButton, Card, AdminFormControlHeader, AdminFormSwitch, AdminModuleTabIcon, heroControlOwner.DEFAULT_HERO_ELEMENT_ORDER, heroControlOwner.HERO_ELEMENT_LABELS_AR, heroControlOwner.PROJECT_HERO_ACTION_LABELS_AR, heroControlOwner.normalizeProjectHeroActionOrder, heroControlOwner.normalizeHeroElementOrder);
  const detailAst = heroCompositionAst(heroEditorSource);
  const jsx = node => (ts.isJsxOpeningElement(node) ? node.parent : node).getText(detailAst.tree);
  const textRows = detailAst.tags("HeroTextFieldRow");
  const detailRows = detailAst.tags("HeroVisibilityAlignRow");
  strictAssert.equal(textRows.length, 5);
  strictAssert.equal(detailRows.length, 5);
  const TextRows = new Function("React", "HeroTextFieldRow", `${transpileOwner(`function HeroTextRows({config, controls}) { return (<>${textRows.map(jsx).join("\n")}</>); }`)}\nreturn HeroTextRows;`)({ createElement, Fragment }, Text);
  const DetailRows = new Function("React", "HeroVisibilityAlignRow", "AdminModuleTabIcon", "HeroElementOrderEditor", `${transpileOwner(`function HeroDetailRows({controls}) { return (<>${detailRows.map(jsx).join("\n")}</>); }`)}\nreturn HeroDetailRows;`)({ createElement, Fragment }, VisibilityRow, AdminModuleTabIcon, Order);
  if (overrides.capture) {
    overrides.capture({ Cta, Field, Section, Text, TextRows, DetailRows, ProjectHub, Order, FieldGrid, GridField });
    return [];
  }
  const frames = [];
  for (const shown of [false, true]) {
    const raw = { eyebrow: "تمهيد محفوظ", title: "عنوان محفوظ", highlight: "مميز محفوظ", subtitle: "فرعي محفوظ", description: "<p>وصف <strong>محفوظ</strong></p>", showEyebrow: shown, showTitle: shown, showHighlight: shown, showSubtitle: shown, showDescription: shown, showCta: shown, titleBold: shown, descriptionBold: shown, projectType: "both" };
    for (const variant of ["home-cinematic", "internal-page"]) {
      const controls = resolveHeroContentControlsForVariant(raw, variant);
      frames.push({ consumer: `${variant}/actual-text`, rows: 5, headerSwitches: [1, 1, 1, 1, 1], markup: renderToStaticMarkup(createElement(TextRows, { config: raw, controls })) });
      frames.push({ consumer: `${variant}/actual-cta`, rows: 1, headerSwitches: [1], markup: renderToStaticMarkup(createElement(Cta, { primaryLabel: "زر أساسي", secondaryLabel: "زر ثانوي", showDefault: controls.showCta, alignmentDefault: controls.ctaAlignment, boldDefault: controls.ctaBold })) });
    }
    const projectConfig = heroConfigOwner.asProjectsHubHeroConfig(raw);
    frames.push({ consumer: "projects-hub/actual-source", rows: 4, headerSwitches: [1, 1, 1, 1], markup: renderToStaticMarkup(createElement(ProjectHub, { config: projectConfig })) });
    frames.push({ consumer: "projects-hub/actual-domain-cta", rows: 1, headerSwitches: [1], markup: renderToStaticMarkup(createElement(Cta, { linkSource: "project-domain", primaryLabel: "فتح المشروع", showDefault: projectConfig.showCta, alignmentDefault: projectConfig.ctaAlignment, boldDefault: projectConfig.ctaBold })) });
    frames.push({ consumer: "project-detail/actual-text-actions", rows: 5, headerSwitches: [1, 1, 1, 1, 0], markup: renderToStaticMarkup(createElement(DetailRows, { controls: resolveHeroContentControlsForVariant(raw, "project-detail") })) });
  }
  return frames;
}
const actualHeroToolbarFrames = renderActualHeroToolbarConsumers(HeroVisibilityAlignRow);
const oldHeroFamilyPolicy = heroVisibilityAdapterSource.replace('props.visibilityPlacement ?? "tools"', 'props.visibilityPlacement ?? "title"');
assert(oldHeroFamilyPolicy !== heroVisibilityAdapterSource, "The isolated central family policy mutation must actually change the current source");
const oldHeroToolbarFrames = renderActualHeroToolbarConsumers(compileHeroFamilyAdapter(oldHeroFamilyPolicy, ModuleVisibilityAlignRow));
const orderedToolbarNative = markup => markup.match(/<(?:select|textarea)\b[^>]*\bname="[^"]+"[^>]*>[\s\S]*?<\/(?:select|textarea)>|<input\b[^>]*\bname="[^"]+"[^>]*>/gu) ?? [];
function hasCanonicalHeroToolbarFrame(frame) {
  const ast = heroCompositionAst(frame.markup);
  const rows = ast.tags("div").filter(node => ast.attr(node, "data-module-editor-control-row") !== undefined);
  const headers = ast.tags("div").filter(node => ast.attr(node, "data-module-editor-settings-header") !== undefined);
  const switches = headers.map(header => ast.tags("input").filter(node => ast.inside(node, header) && ast.attr(node, "role") === '"switch"').length);
  return rows.length === frame.rows && headers.length === frame.rows && rows.every(row => !ast.has(row, "data-module-editor-visibility-placement")) &&
    JSON.stringify(switches) === JSON.stringify(frame.headerSwitches);
}
for (const [index, frame] of actualHeroToolbarFrames.entries()) {
  const prior = oldHeroToolbarFrames[index];
  assert(prior.consumer === frame.consumer && hasCanonicalHeroToolbarFrame(frame) && !hasCanonicalHeroToolbarFrame(prior),
    `${frame.consumer}: one isolated Hero adapter policy change reaches every actual toolbar without consumer edits`);
  assert(JSON.stringify(orderedToolbarNative(frame.markup)) === JSON.stringify(orderedToolbarNative(prior.markup)),
    `${frame.consumer}: central tools placement preserves ordered native values, rich text, project actions and disabled/required bindings`);
}
assert(!hasHeroCtaToolsContract(heroCtaEditorSource, compileHeroFamilyAdapter(oldHeroFamilyPolicy, ModuleVisibilityAlignRow)),
  "Actual CTA branches reject restoring the old central title fallback after redundant consumer overrides are removed");
console.log(`Hero central toolbar policy SSR: ${actualHeroToolbarFrames.length} actual consumer/state frames; ${actualHeroToolbarFrames.reduce((count, frame) => count + frame.rows, 0)} Header instances; exact ordered native parity; title-policy mutation rejected across all frames. Browser geometry and keyboard proof remain separate.`);
// Changing the variant in Edit changes the order capability profile. The
// existing order owner must remount only when that profile actually changes.
function heroOrderProfiles(source) {
  const ast = heroCompositionAst(source);
  const node = ast.tags("HeroElementOrderEditor").find(item => ast.has(item, "allowedKeys"));
  if (!node) return [];
  const jsx = ts.isJsxOpeningElement(node) ? node.parent : node;
  const Owner = () => null;
  const mount = new Function("React", "HeroElementOrderEditor", "PROJECTS_HUB_HERO_ELEMENT_KEYS", "PROJECT_DETAIL_HERO_ELEMENT_KEYS", `${transpileOwner(`function ActualHeroOrderProfile({variant}) {const isProjectsHub=variant==="projects-hub",isProjectDetail=variant==="project-detail",controls={heroElementOrder:[]};return (${jsx.getText(ast.tree)});}`)}\nreturn ActualHeroOrderProfile;`)({ createElement }, Owner, heroControlOwner.PROJECTS_HUB_HERO_ELEMENT_KEYS, heroControlOwner.PROJECT_DETAIL_HERO_ELEMENT_KEYS);
  return HERO_TEMPLATE_VARIANTS.map(variant => ({ variant, element: mount({ variant }) }));
}
const actualOrderProfiles = heroOrderProfiles(heroEditorSource);
const hasCanonicalOrderProfiles = profiles => profiles.length === HERO_TEMPLATE_VARIANTS.length && profiles.every(({ variant, element }) => element.key === (variant === "projects-hub" ? "projects-hub" : variant === "project-detail" ? "project-detail" : "manual") && JSON.stringify(element.props.allowedKeys) === JSON.stringify(variant === "projects-hub" ? heroControlOwner.PROJECTS_HUB_HERO_ELEMENT_KEYS : variant === "project-detail" ? heroControlOwner.PROJECT_DETAIL_HERO_ELEMENT_KEYS : undefined));
assert(hasCanonicalOrderProfiles(actualOrderProfiles), "Actual Hero Edit keys the existing order owner by capability profile, remounting Hub/Detail while keeping both manual variants in their original shared profile");
const orderProfileTree = heroCompositionAst(heroEditorSource);
const orderProfileNode = orderProfileTree.tags("HeroElementOrderEditor").find(node => orderProfileTree.has(node, "allowedKeys"));
const orderProfileKey = orderProfileNode.attributes.properties.find(node => ts.isJsxAttribute(node) && node.name.getText(orderProfileTree.tree) === "key");
const lostOrderProfileSource = heroEditorSource.slice(0, orderProfileKey.getStart(orderProfileTree.tree)) + heroEditorSource.slice(orderProfileKey.end);
assert(lostOrderProfileSource !== heroEditorSource && !hasCanonicalOrderProfiles(heroOrderProfiles(lostOrderProfileSource)), "Order capability guard rejects losing the profile key that would retain stale six-element manual state when selecting Projects Hub");
let actualCreateOwners;
renderActualHeroToolbarConsumers(HeroVisibilityAlignRow, { capture: owners => { actualCreateOwners = owners; } });
const actualOrderOwner = actualCreateOwners.Order;
for (const { variant, element } of actualOrderProfiles) {
  const markup = renderToStaticMarkup(createElement(actualOrderOwner, { ...element.props, defaultOrder: DEFAULT_HERO_ELEMENT_ORDER }));
  const ast = heroCompositionAst(markup), input = ast.tags("input").find(node => ast.attr(node, "name") === '"hero_element_order"');
  const order = JSON.parse(ast.attr(input, "value").slice(1, -1).replaceAll("&quot;", '"'));
  assert(JSON.stringify(order) === JSON.stringify(element.props.allowedKeys ?? DEFAULT_HERO_ELEMENT_ORDER), `${variant}: actual shared order owner normalizes newly mounted state to its current native allowed-key contract`);
}
function actualHubCreateMarkup(source) {
  const tree = heroCompositionAst(source).tree;
  let conditional;
  const visit = node => { if (ts.isConditionalExpression(node) && node.condition.getText(tree) === 'createVariant === "projects-hub"') conditional = node; ts.forEachChild(node, visit); }; visit(tree);
  if (!conditional) throw new Error("Missing actual conditional Hub Create capability composition");
  const Create = new Function("React", "ProjectsHubHeroModuleEditor", "ModuleEditorSection", "HeroCtaFields", "HeroElementOrderEditor", "PROJECTS_HUB_HERO_ELEMENT_KEYS", `${transpileOwner(`function ActualHubCreate({createVariant,createProjectsHubConfig}) {return (${conditional.getText(tree)});}`)}\nreturn ActualHubCreate;`)({ createElement, Fragment }, actualCreateOwners.ProjectHub, actualCreateOwners.Section, actualCreateOwners.Cta, actualOrderOwner, heroControlOwner.PROJECTS_HUB_HERO_ELEMENT_KEYS);
  return renderToStaticMarkup(createElement(Create, { createVariant: "projects-hub", createProjectsHubConfig: heroConfigOwner.asProjectsHubHeroConfig({}) }));
}
const hasDomainOnlyHubCreate = markup => {
  const ast = heroCompositionAst(markup), inputs = ["input", "textarea", "select"].flatMap(tag => ast.tags(tag));
  const names = inputs.map(node => ast.attr(node, "name"));
  return ["hero_variant", "selection_mode", "project_type", "limit", "autoplay_ms", "empty_state", "primary_cta_label", "hero_element_order"].every(name => names.filter(value => value === JSON.stringify(name)).length === 1) &&
    !names.some(name => ['"images"', '"mobile_images"', '"title"', '"secondary_cta_label"'].includes(name) || /primary_cta_(?:link_kind|linked_type|linked_id|href)/u.test(name ?? "")) && !markup.includes("data-admin-link-field=");
};
assert(hasDomainOnlyHubCreate(actualHubCreateMarkup(heroManagerSource)), "Actual Hub Create branch composes the shared Projects source, domain CTA and five-key order owners, with each scalar native once and no manual Media or Link controls");
const manualHubCreateCta = heroManagerSource.replace('linkSource="project-domain"', 'linkSource="admin"');
assert(manualHubCreateCta !== heroManagerSource && !hasDomainOnlyHubCreate(actualHubCreateMarkup(manualHubCreateCta)), "Actual Hub Create guard rejects an Adapter regression that exposes manual Link fields instead of Projects-owned destinations");
// Option B keeps the four existing product variants and storage adapters. These
// probes compile actual applicable Identity/Tab/Save JSX, not labels attached to
// fixture props. Specialized media, assignments and cross-editor navigation are
// outside this scalar-presentation SSR boundary; their source remains intact.
const [canonicalReact, canonicalReactDom, canonicalTabs, canonicalFilterStyles, canonicalFloating, canonicalMounted, canonicalFormContract, canonicalEditRegistry] = await Promise.all([
  import("react"), import("react-dom"),
  heroUiLoader.import("../src/components/admin/ui/AdminModuleTabs.tsx"), heroUiLoader.import("../src/components/admin/ui/admin-filter-styles.ts"),
  heroUiLoader.import("../src/components/admin/ui/useAdminFloatingMenuPosition.ts"), heroUiLoader.import("../src/hooks/use-client-mounted.ts"),
  heroUiLoader.import("../src/lib/admin/form-runtime.ts"), heroUiLoader.import("../src/lib/page-blocks/module-edit-registry.ts"),
]);
const canonicalContentSource = readFileSync(resolve("src/components/admin/page-blocks/ContentModuleEditClient.tsx"), "utf8");
const canonicalStylesSource = readFileSync(resolve("src/lib/admin/admin-ui-styles.ts"), "utf8");
const canonicalRuntimeSource = readFileSync(resolve("src/components/admin/ui/AdminFormRuntime.tsx"), "utf8");
const canonicalCardSource = readFileSync(resolve("src/components/admin/ui/AdminCard.tsx"), "utf8");
const canonicalPrimitiveSource = readFileSync(resolve("src/components/admin/ui/AdminListboxSelect.tsx"), "utf8");
const canonicalListboxSource = readFileSync(resolve("src/components/admin/ui/AdminFormListboxSelect.tsx"), "utf8");
const canonicalFunction = (source, name) => {
  const tree = ts.createSourceFile("canonical-owner.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const node = tree.statements.find(item => ts.isFunctionDeclaration(item) && item.name?.text === name);
  if (!node) throw new Error(`Missing canonical executable owner ${name}`);
  return node.getText(tree);
};
const canonicalCompileFunction = (source, name, bindings) => new Function("React", ...Object.keys(bindings), `${transpileOwner(source)}\nreturn ${name};`)({ createElement, Fragment }, ...Object.values(bindings));
const canonicalCompileModule = (source, bindings) => {
  const tree = ts.createSourceFile("canonical-owner-module.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const executable = tree.statements.filter(node => !ts.isImportDeclaration(node)).map(node => node.getFullText(tree)).join("\n");
  const exported = {};
  const entries = Object.entries(bindings).filter(([name]) => name !== "default" && /^[A-Za-z_$][\w$]*$/u.test(name));
  new Function("exports", "React", ...entries.map(([name]) => name), ts.transpileModule(executable, { compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(exported, { createElement, Fragment }, ...entries.map(([, value]) => value));
  return exported;
};
function renderCanonicalHeroScopes(probe = {}) {
  const styles = { ...heroSharedStyles, ...probe.styles };
  const fieldOwner = canonicalFunction(canonicalStylesSource, "adminFormFieldClassName");
  styles.adminFormFieldClassName = canonicalCompileFunction(fieldOwner, "adminFormFieldClassName", { ADMIN_FORM_CONTROL_HEIGHT_CLASS_NAMES: styles.ADMIN_FORM_CONTROL_HEIGHT_CLASS_NAMES });
  const fieldClassName = canonicalCompileFunction(canonicalFunction(readFileSync(resolve("src/lib/page-blocks/admin-utils.ts"), "utf8"), "fieldClassName"), "fieldClassName", { adminFormFieldClassName: styles.adminFormFieldClassName });
  const Card = canonicalCompileFunction(canonicalFunction(canonicalCardSource, "AdminCard"), "AdminCard", { ADMIN_CARD_PREMIUM_SURFACE_CLASS_NAME: styles.ADMIN_CARD_PREMIUM_SURFACE_CLASS_NAME, ADMIN_FORM_FIELD_CARD_PADDING_CLASS_NAMES: styles.ADMIN_FORM_FIELD_CARD_PADDING_CLASS_NAMES });
  const SectionOwner = canonicalCompileFunction(canonicalFunction(fieldOwnerTree.getFullText(), "AdminFormSection"), "AdminFormSection", { AdminCard: Card, AdminModuleSectionHeader, adminFormHintClassName: styles.adminFormHintClassName });
  const Grid = canonicalCompileFunction(probe.gridSource ?? canonicalFunction(canonicalRuntimeSource, "AdminFormGrid"), "AdminFormGrid", { ADMIN_FORM_FIELD_CARD_PADDING_CLASS_NAMES: styles.ADMIN_FORM_FIELD_CARD_PADDING_CLASS_NAMES });
  const primitive = canonicalCompileModule(canonicalPrimitiveSource, { ...canonicalReact, ...canonicalFilterStyles, ...canonicalFloating, ...canonicalMounted, createPortal: canonicalReactDom.createPortal, ADMIN_CINEMATIC_GOLD_V1: styles.ADMIN_CINEMATIC_GOLD_V1, ADMIN_FORM_CONTROL_HEIGHT_CLASS_NAMES: styles.ADMIN_FORM_CONTROL_HEIGHT_CLASS_NAMES }).default;
  const Listbox = canonicalCompileModule(canonicalListboxSource, { ...canonicalReact, ...styles, AdminListboxSelect: primitive }).default;
  const row = compileHeroVisibilityRow(heroRowSource, Card);
  const adapter = compileHeroFamilyAdapter(heroVisibilityAdapterSource, row);
  let owners;
  renderActualHeroToolbarConsumers(adapter, { styles, Grid, Card, SectionOwner, Listbox, fieldClassName, stack: probe.stack ?? ADMIN_FORM_STACK_CLASS_NAME, capture: value => { owners = value; } });
  const Status = canonicalCompileFunction(heroStatusSource, "ModuleEditorStatusSwitch", { AdminFormSwitch });
  const identitySource = probe.identitySource ?? canonicalFunction(heroVisibilitySource, "ModuleEditorIdentitySection");
  const Identity = canonicalCompileFunction(identitySource, "ModuleEditorIdentitySection", { AdminFormField: owners.Field, ModuleEditorStatusSwitch: Status, ModuleEditorSection: owners.Section, AdminFormGrid: Grid, ModuleEditorFieldGrid: owners.FieldGrid, ModuleEditorField: owners.GridField, ADMIN_FORM_IDENTITY_COLUMN_WIDTHS: probe.identityWidths ?? styles.ADMIN_FORM_IDENTITY_COLUMN_WIDTHS });
  const Tabs = canonicalCompileFunction(heroTabsSource, "ModuleEditorTabs", { useSearchParams: () => new URLSearchParams(), getModuleEditorSectionMetadata, getModuleEditorSectionOrder, AdminFormSection: SectionOwner, AdminModuleSectionHeader, ADMIN_PREMIUM_HEADER_CHARCOAL_SURFACE_CLASS_NAME: styles.ADMIN_PREMIUM_HEADER_CHARCOAL_SURFACE_CLASS_NAME, ADMIN_FORM_STACK_CLASS_NAME: probe.stack ?? ADMIN_FORM_STACK_CLASS_NAME, useState, useCallback, resolveModuleEditorTabId: heroAdminUtilities.resolveModuleEditorTabId, MODULE_EDITOR_TAB_FORM_FIELD: heroAdminUtilities.MODULE_EDITOR_TAB_FORM_FIELD, AdminModuleTabs: canonicalTabs.default });
  const Sticky = canonicalCompileFunction(canonicalFunction(fieldOwnerTree.getFullText(), "AdminStickyFormBar"), "AdminStickyFormBar", { AdminFormControlHeader, AdminModuleTabIcon });
  const Save = canonicalCompileFunction(canonicalFunction(heroVisibilitySource, "ModuleEditorSaveArea"), "ModuleEditorSaveArea", { useFormStatus: canonicalReactDom.useFormStatus, useSearchParams: () => new URLSearchParams(), parseModuleEditorReturnPageId: heroAdminUtilities.parseModuleEditorReturnPageId, MODULE_EDITOR_RETURN_PAGE_QUERY_PARAM: heroAdminUtilities.MODULE_EDITOR_RETURN_PAGE_QUERY_PARAM, MODULE_EDITOR_RETURN_PAGE_FORM_FIELD: heroAdminUtilities.MODULE_EDITOR_RETURN_PAGE_FORM_FIELD, resolveAdminFormReturnPath: canonicalFormContract.resolveAdminFormReturnPath, AdminStickyFormBar: Sticky, AdminModuleTabIcon, AdminActionButton });
  const physical = heroCompositionAst(heroEditorSource), content = heroCompositionAst(canonicalContentSource);
  const physicalOwner = physical.tree.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === "HeroEditClient");
  const local = name => physicalOwner.body.statements.flatMap(node => ts.isVariableStatement(node) ? [...node.declarationList.declarations] : []).find(node => node.name.getText(physical.tree) === name)?.initializer;
  const identityJsx = physical.tags("ModuleEditorIdentitySection")[0].parent.getText(physical.tree);
  const physicalTabs = physical.tags("ModuleEditorTabs")[0];
  const tabsAttribute = physicalTabs.attributes.properties.find(node => ts.isJsxAttribute(node) && node.name.getText(physical.tree) === "tabs");
  const tabArray = tabsAttribute?.initializer && ts.isJsxExpression(tabsAttribute.initializer) ? tabsAttribute.initializer.expression : undefined;
  if (!tabArray || !ts.isArrayLiteralExpression(tabArray)) throw new Error("Actual physical Hero Tabs must retain their declared capability composition");
  const tabId = node => ts.isObjectLiteralExpression(node) ? node.properties.find(property => ts.isPropertyAssignment(property) && property.name.getText() === "id")?.initializer : undefined;
  const physicalEntries = tabArray.elements.filter(node => ["content", "buttons"].includes(tabId(node)?.text) || ts.isSpreadElement(node) && node.getText(physical.tree).includes('id: "order"'));
  strictAssert.equal(physicalEntries.length, 3);
  const physicalSave = physical.tags("ModuleEditorSaveArea")[0].getText(physical.tree);
  const contentOwner = content.tree.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === "ContentModuleEditClient");
  const hubTabs = contentOwner.body.statements.flatMap(node => ts.isVariableStatement(node) ? [...node.declarationList.declarations] : []).find(node => node.name.getText(content.tree) === "heroPlatformTabs")?.initializer;
  if (!hubTabs || !ts.isConditionalExpression(hubTabs) || !ts.isArrayLiteralExpression(hubTabs.whenTrue)) throw new Error("Actual Projects Hub Tabs composition is missing");
  const hubEntries = hubTabs.whenTrue.elements.filter(node => ["content", "buttons", "order"].includes(tabId(node)?.text));
  strictAssert.equal(hubEntries.length, 3);
  const hubIdentity = content.tags("ModuleEditorIdentitySection")[0].getText(content.tree);
  const hubSave = content.tags("ModuleEditorSaveArea").find(node => node.attributes.properties.length === 0).getText(content.tree);
  const tabMount = (ast, node, entries) => {
    const start = node.getStart(ast.tree);
    const changes = node.attributes.properties.filter(property => ts.isJsxAttribute(property) && ["tabs", "activePanelContext"].includes(property.name.getText(ast.tree))).map(property => ({
      start: property.getStart(ast.tree) - start, end: property.end - start,
      text: property.name.getText(ast.tree) === "tabs" ? `tabs={[${entries.map(entry => entry.getText(ast.tree)).join(",")}]}` : "",
    }));
    return changes.sort((a, b) => b.start - a.start).reduce((text, change) => text.slice(0, change.start) + change.text + text.slice(change.end), node.getText(ast.tree));
  };
  const physicalTabJsx = tabMount(physical, physicalTabs, physicalEntries);
  const hubTabNode = content.tags("ModuleEditorTabs").find(node => content.attr(node, "tabs") === "{heroPlatformTabs}");
  const hubTabJsx = tabMount(content, hubTabNode, hubEntries);
  const bindings = { ModuleEditorIdentitySection: Identity, ModuleEditorTabs: Tabs, ModuleEditorSaveArea: Save, AdminFormListboxSelect: Listbox, AdminFormGrid: Grid, AdminModuleTabIcon, HeroVisibilityAlignRow: adapter, HeroCtaFields: owners.Cta, HeroElementOrderEditor: owners.Order, HeroTextFieldRow: owners.Text, ProjectsHubHeroModuleEditor: owners.ProjectHub, asProjectsHubHeroConfig: heroConfigOwner.asProjectsHubHeroConfig, ModuleEditorSection: owners.Section, ADMIN_FORM_STACK_CLASS_NAME: probe.stack ?? ADMIN_FORM_STACK_CLASS_NAME, ADMIN_FORM_IDENTITY_COLUMN_WIDTHS: probe.identityWidths ?? styles.ADMIN_FORM_IDENTITY_COLUMN_WIDTHS, fieldClassName, PROJECT_DETAIL_HERO_ELEMENT_KEYS: heroControlOwner.PROJECT_DETAIL_HERO_ELEMENT_KEYS, PROJECTS_HUB_HERO_ELEMENT_KEYS: heroConfigOwner.PROJECTS_HUB_HERO_ELEMENT_KEYS };
  const physicalScopeCode = `function PhysicalHeroScope({hero,config,controls,variantOptions}) { const guidanceVariant=hero.variant,isProjectsHub=hero.variant==="projects-hub",projectsHubConfig=asProjectsHubHeroConfig(config),isProjectDetail=hero.variant==="project-detail",isStandardInternal=hero.variant==="internal-page",setGuidanceVariant=()=>{},initialTabId=undefined; const primaryCtaLink=undefined,secondaryCtaLink=undefined; const contentTab=${local("contentTab").getText(physical.tree)};const orderTab=${local("orderTab").getText(physical.tree)};return (<div className={ADMIN_FORM_STACK_CLASS_NAME}>${identityJsx}${physicalTabJsx}${physicalSave}</div>);}`;
  const hubScopeCode = `function ProjectsHubHeroScope({block,config,moduleProductKind}) {const presentationSlug="projects-hub-hero";return (<div className={ADMIN_FORM_STACK_CLASS_NAME}>${hubIdentity}${hubTabJsx}${hubSave}</div>);}`;
  const Physical = canonicalCompileFunction(physicalScopeCode, "PhysicalHeroScope", bindings);
  const Hub = canonicalCompileFunction(hubScopeCode, "ProjectsHubHeroScope", bindings);
  const raw = { eyebrow: "تمهيد", title: "عنوان", subtitle: "فرعي", description: "<p>وصف محفوظ</p>", highlight: "مميز", primaryCtaLabel: "استكشف", secondaryCtaLabel: "ثانوي", projectType: "both" };
  const frames = HERO_TEMPLATE_VARIANTS.map(variant => ({ variant: `${variant}/hero-template`, markup: renderToStaticMarkup(createElement(Physical, { hero: { name: "اسم هيرو محفوظ طويل", status: "published", variant }, config: raw, controls: resolveHeroContentControlsForVariant(raw, variant), variantOptions: HERO_TEMPLATE_VARIANT_OPTIONS_AR })) }));
  const moduleProductKind = canonicalEditRegistry.resolveModuleProductKind("content", "projects-hub-hero", "projects-hub-hero");
  strictAssert.equal(moduleProductKind, "hero");
  frames.push({ variant: "projects-hub/content107", markup: renderToStaticMarkup(createElement(Hub, { block: { name: "هيرو صفحة المشروعات", status: "published" }, config: heroConfigOwner.asProjectsHubHeroConfig(raw), moduleProductKind })) });
  return frames;
}
const canonicalSourceFiles = ["src/components/admin/page-blocks/ContentModuleEditClient.tsx", "src/app/admin/pages-blocks/blocks/hero/[id]/HeroEditClient.tsx", "src/app/admin/pages-blocks/blocks/hero/[id]/HeroTextFieldRow.tsx", "src/app/admin/pages-blocks/blocks/hero/[id]/HeroCtaFields.tsx", "src/components/admin/page-blocks/editors/ProjectsHubHeroModuleEditor.tsx", "src/components/admin/page-blocks/ModuleEditorPresentation.tsx", "src/components/admin/ui/AdminCard.tsx", "src/components/admin/ui/AdminForm.tsx", "src/components/admin/ui/AdminFormRuntime.tsx", "src/lib/admin/admin-ui-styles.ts"];
const canonicalHashes = () => canonicalSourceFiles.map(file => createHash("sha256").update(readFileSync(resolve(file))).digest("hex"));
const canonicalBeforeHashes = canonicalHashes();
const canonicalNative = markup => {
  const ast = heroCompositionAst(markup);
  return ["input", "select", "textarea", "button"].flatMap(tag => ast.tags(tag)).filter(node => ast.has(node, "name") || ast.attr(node, "type") === '"submit"').sort((a, b) => a.pos - b.pos).map(node => ({ tag: node.tagName.getText(ast.tree), attributes: ["name", "type", "value", "checked", "disabled", "required", "min", "max", "step", "aria-label"].map(name => ast.attr(node, name)), content: ["select", "textarea", "button"].includes(node.tagName.getText(ast.tree)) ? node.parent.getText(ast.tree).replace(/\sclass="[^"]*"/gu, "") : undefined }));
};
const canonicalBase = renderCanonicalHeroScopes();
for (const frame of canonicalBase) {
  const ast = heroCompositionAst(frame.markup);
  const name = ast.tags("input").find(node => ast.attr(node, "name") === '"name"');
  const identity = name && ast.tags("section").find(node => ast.inside(name, node));
  assert(identity && ["label", "div"].flatMap(tag => ast.tags(tag)).some(node => ast.attr(node, "data-admin-form-field-layout") === '"inline"' && ast.inside(name, node)), `${frame.variant}: actual Identity JSX reaches the canonical inline owner`);
  assert(ast.tags("div").some(node => ast.has(node, "data-admin-field-geometry")) && ast.tags("button").some(node => ast.attr(node, "type") === '"submit"'), `${frame.variant}: actual applicable Tab/Section and Save action composition is rendered`);
}
const widthProbe = { nameStatus: [320, heroSharedStyles.ADMIN_FORM_IDENTITY_COLUMN_WIDTHS.nameStatus[1]], nameSelectionStatus: [320, ...heroSharedStyles.ADMIN_FORM_IDENTITY_COLUMN_WIDTHS.nameSelectionStatus.slice(1)] };
const surfaceProbe = `${heroSharedStyles.ADMIN_CARD_PREMIUM_SURFACE_CLASS_NAME} ring-1`;
const gridFunctionSource = canonicalFunction(canonicalRuntimeSource, "AdminFormGrid");
const canonicalProbes = [
  { axis: "identity-width", overrides: { identityWidths: widthProbe }, witness: 'inline-size:320px' },
  { axis: "compact-control-height", overrides: { styles: { ADMIN_FORM_CONTROL_HEIGHT_CLASS_NAMES: { ...heroSharedStyles.ADMIN_FORM_CONTROL_HEIGHT_CLASS_NAMES, compact: "h-10" } } }, witness: "h-10" },
  { axis: "field-card-padding", overrides: { styles: { ADMIN_FORM_FIELD_CARD_PADDING_CLASS_NAMES: { ...heroSharedStyles.ADMIN_FORM_FIELD_CARD_PADDING_CLASS_NAMES, self: "px-3 py-2" } } }, witness: "px-3 py-2" },
  { axis: "card-panel-surface", overrides: { styles: { ADMIN_CARD_PREMIUM_SURFACE_CLASS_NAME: surfaceProbe } }, witness: surfaceProbe },
  { axis: "grid-spacing", overrides: { gridSource: gridFunctionSource.replace(': "gap-4"', ': "gap-5"') }, witness: "gap-5" },
  { axis: "stack-spacing", overrides: { stack: "space-y-6" }, witness: "space-y-6" },
  { axis: "responsive-grid-branch", overrides: { gridSource: gridFunctionSource.replaceAll("md:grid-cols-2", "lg:grid-cols-2") }, witness: "lg:grid-cols-2" },
];
for (const probe of canonicalProbes) {
  const changed = renderCanonicalHeroScopes(probe.overrides);
  for (const [index, frame] of changed.entries()) {
    assert(frame.variant === canonicalBase[index].variant && frame.markup !== canonicalBase[index].markup && frame.markup.includes(probe.witness), `${probe.axis}: one isolated owner change reaches actual ${frame.variant} Identity/Tabs/Sections/Actions composition`);
    assert(JSON.stringify(canonicalNative(frame.markup)) === JSON.stringify(canonicalNative(canonicalBase[index].markup)), `${probe.axis}/${frame.variant}: ordered native values, validation, options, rich text and submit contracts are unchanged`);
  }
}
const lostIdentityComposition = canonicalFunction(heroVisibilitySource, "ModuleEditorIdentitySection").replace('layout={fieldRows ?? (fieldContainers ? "inline" : undefined)}', 'layout={"stack"}');
assert(lostIdentityComposition !== canonicalFunction(heroVisibilitySource, "ModuleEditorIdentitySection"), "Identity composition mutation must change the executable owner");
const badIdentityFrames = renderCanonicalHeroScopes({ identitySource: lostIdentityComposition });
for (const [index, frame] of badIdentityFrames.entries()) {
  const ast = heroCompositionAst(frame.markup), name = ast.tags("input").find(node => ast.attr(node, "name") === '"name"');
  assert(name && !["label", "div"].flatMap(tag => ast.tags(tag)).some(node => ast.attr(node, "data-admin-form-field-layout") === '"inline"' && ast.inside(name, node)) && frame.markup !== canonicalBase[index].markup && JSON.stringify(canonicalNative(frame.markup)) === JSON.stringify(canonicalNative(canonicalBase[index].markup)), `${frame.variant}: actual consumers detect lost central inline Identity composition without losing native data`);
}
assert(JSON.stringify(canonicalHashes()) === JSON.stringify(canonicalBeforeHashes), "All in-memory five-axis owner probes restore bindings without changing any consumer or Product source file");
console.log(`Hero Option B actual canonical propagation: ${canonicalProbes.length} single-owner probes ×${canonicalBase.length} product variants, actual Identity/applicable Tabs/Sections/Save actions, one Identity composition regression and exact ordered native/validation parity; specialized media/assignment/navigation capabilities retain their existing separate evidence; browser layout is not inferred from SSR.`);
const { ensureAdminLinkProvidersRegistered } = await heroLinkLoader.import("../src/lib/admin/links/providers/index.ts");
const { registerAdminLinkProvider } = await heroLinkLoader.import("../src/lib/admin/links/registry.ts");
ensureAdminLinkProvidersRegistered();
let heroTargetProviderReads = 0;
registerAdminLinkProvider({
  type: "pages",
  label: "صفحة اختبار",
  labelPlural: "صفحات اختبار",
  search: async () => { throw new Error("Hero target verification cannot search live providers."); },
  resolveMany: async ids => {
    if (JSON.stringify(ids) !== "[901]") throw new Error("Unexpected Hero target fixture resource.");
    heroTargetProviderReads += 1;
    return new Map([[901, "/about"]]);
  },
});
const heroTargetCases = [];
for (const target of [undefined, "_self", "_blank", null, "_top"]) {
  for (const [kind, link, href] of [
    ["internal", { link_kind: "internal", linked_type: "pages", linked_id: 901, href: "/stale", anchor: "team" }, "/about#team"],
    ["external", { link_kind: "external", href: "https://example.test/hero#team" }, "https://example.test/hero#team"],
    ["anchor", { link_kind: "anchor", href: "#team", anchor: "team" }, "#team"],
  ]) {
    const value = { ...link, ...(target === undefined ? {} : { target }) };
    heroTargetCases.push({
      label: `${kind} ${String(target)}`,
      config: { primaryCtaLink: value, secondaryCtaLink: { ...value } },
      href,
      target: target === "_blank" ? "_blank" : "_self",
      explicitTarget: target === "_blank" || target === "_self" ? target : undefined,
    });
  }
}
for (const [label, config] of [
  ["legacy href", { primaryCtaHref: "https://example.test/legacy", secondaryCtaHref: "https://example.test/legacy" }],
  ["legacy string link", { primaryCtaLink: "https://example.test/legacy", secondaryCtaLink: "https://example.test/legacy" }],
  ["legacy object without kind", { primaryCtaLink: { href: "https://example.test/legacy" }, secondaryCtaLink: { href: "https://example.test/legacy" } }],
]) heroTargetCases.push({ label, config, href: "https://example.test/legacy", target: "_self" });

const resolvedHeroTargetCases = [];
for (const value of [undefined, null, "https://example.test", [], { target: "_top" }, { link_kind: "none", target: "_blank" }]) {
  assert(readHeroLinkTarget(value) === undefined, `Hero target reader rejects unsupported or unauthored target metadata: ${JSON.stringify(value)}`);
}
for (const target of ["_self", "_blank"]) {
  assert(readHeroLinkTarget({ link_kind: "external", target }) === target, `Hero target reader retains explicit ${target}`);
}
for (const fixture of heroTargetCases) {
  const stored = { title: "عنوان محفوظ", primaryCtaLabel: "الزر الأساسي", secondaryCtaLabel: "الزر الثانوي", ...fixture.config };
  const before = JSON.stringify(stored);
  const resolved = await resolveHeroConfigLinks(stored);
  for (const variant of ["home-cinematic", "internal-page"]) {
    const parsed = getHeroConfig({ variant, config: resolved });
    const targetsPreserved = ["primary", "secondary"].every(prefix =>
      parsed[`${prefix}CtaHref`] === fixture.href &&
      (parsed[`${prefix}CtaLink`]?.target === "_blank" ? "_blank" : "_self") === fixture.target);
    assert(
      targetsPreserved && parsed.title === stored.title && JSON.stringify(stored) === before,
      `${variant}: actual Hero link resolver and reader preserve ${fixture.label} without changing stored data or href resolution`,
    );
    resolvedHeroTargetCases.push({ ...fixture, variant, config: parsed });
  }
}
assert(heroTargetProviderReads === 10, "Hero internal targets resolve both buttons through the isolated canonical pages provider");

// Render the exact public CTA functions with real Next Link and shared hooks;
// extraction avoids loading unrelated Hero media/domain resources in this test.
const heroCtaTree = ts.createSourceFile("DynamicHeroSection.tsx", heroSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const heroCtaFunctionNames = ["HeroPressableLink", "useIntentPrefetch", "HeroReservedSlot", "HeroCtaButtons"];
const heroCtaNodes = heroCtaFunctionNames.map(name => heroCtaTree.statements.find(node =>
  ts.isFunctionDeclaration(node) && node.name?.text === name));
if (heroCtaNodes.some(node => !node)) throw new Error("The public Hero CTA owners must be available to the rendering guard.");
const compiledHeroCta = ts.transpileModule(heroCtaNodes.map(node => node.getText(heroCtaTree)).join("\n"), {
  compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 },
}).outputText;
const [{ default: HeroNextLink }, { usePressFeedback }] = await Promise.all([
  heroUiLoader.import("next/link"),
  heroUiLoader.import("../src/hooks/use-press-feedback.ts"),
]);
const HeroCtaButtons = new Function(
  "React", "Link", "usePressFeedback", "useState", "heroFlexJustifyClass", "readHeroLinkTarget",
  `${compiledHeroCta}\nreturn HeroCtaButtons;`,
)({ createElement, Fragment }, HeroNextLink, usePressFeedback, useState, heroFlexJustifyClass, readHeroLinkTarget);
for (const fixture of resolvedHeroTargetCases) {
  const markup = renderToStaticMarkup(createElement(HeroCtaButtons, { config: fixture.config }));
  const anchors = [...markup.matchAll(/<a\b[^>]*>/gu)].map(([tag]) => tag);
  assert(
    anchors.length === 2 && anchors.every(tag => {
      const href = /\bhref="([^"]*)"/u.exec(tag)?.[1];
      const target = /\btarget="([^"]*)"/u.exec(tag)?.[1];
      const rel = /\brel="([^"]*)"/u.exec(tag)?.[1];
      return href === fixture.href && target === fixture.explicitTarget &&
        (target === "_blank"
          ? rel?.split(/\s+/u).includes("noopener") && rel.split(/\s+/u).includes("noreferrer")
          : rel === undefined);
    }),
    `${fixture.variant}: actual public Hero CTA anchors retain ${fixture.label} target, canonical href and safe new-window rel`,
  );
}
const heroWithoutLinks = getHeroConfig({ variant: "internal-page", config: await resolveHeroConfigLinks({}) });
assert(
  renderToStaticMarkup(createElement(HeroCtaButtons, { config: heroWithoutLinks })) === "",
  "Hero target adoption does not create buttons for absent links",
);

// Execute the two production composition expressions, including partial domain
// slides. A slide-owned href must not inherit unrelated manual link metadata.
function heroCompositionInitializer(functionName, variableName) {
  const owner = heroCtaTree.statements.find(node =>
    ts.isFunctionDeclaration(node) && node.name?.text === functionName);
  const declaration = owner?.body?.statements.filter(ts.isVariableStatement)
    .flatMap(node => node.declarationList.declarations)
    .find(node => ts.isIdentifier(node.name) && node.name.text === variableName);
  if (!declaration?.initializer) throw new Error(`Missing production Hero composition: ${functionName}.${variableName}`);
  return declaration.initializer.getText(heroCtaTree);
}
const composeHomeHero = new Function(
  "config", "activeSlide", "title", "highlight", "subtitle", "description",
  `return (${heroCompositionInitializer("HomeDynamicHero", "activeConfig")});`,
);
const composeInternalHero = new Function(
  "hero", "domainSlide",
  `return (${heroCompositionInitializer("DynamicHeroSection", "resolvedHero")});`,
);
const authoredHeroConfig = getHeroConfig({ variant: "home-cinematic", config: {
  title: "عنوان محفوظ",
  primaryCtaLabel: "أساسي", primaryCtaHref: "/manual-primary",
  primaryCtaLink: { link_kind: "internal", target: "_blank" },
  secondaryCtaLabel: "ثانوي", secondaryCtaHref: "/manual-secondary",
  secondaryCtaLink: { link_kind: "internal", target: "_self" },
} });
for (const [label, slide] of [
  ["no domain override", undefined],
  ["media-only slide", { desktopImage: "/fixture.webp" }],
  ["primary override", { primaryCtaLabel: "أساسي مستقل", primaryCtaHref: "/domain-primary" }],
  ["secondary override", { secondaryCtaLabel: "ثانوي مستقل", secondaryCtaHref: "/domain-secondary" }],
  ["both overrides", { primaryCtaLabel: "أساسي مستقل", primaryCtaHref: "/domain-primary", secondaryCtaLabel: "ثانوي مستقل", secondaryCtaHref: "/domain-secondary" }],
]) {
  const sourceHero = { variant: "internal-page", config: authoredHeroConfig };
  const before = JSON.stringify(sourceHero);
  const home = composeHomeHero(authoredHeroConfig, slide, "عنوان محفوظ", "", "", "");
  const internal = composeInternalHero(sourceHero, slide);
  for (const [variant, composed] of [["home/projects-hub", home], ["standard internal", internal.config]]) {
    assert(
      ["primary", "secondary"].every(prefix => {
        const hrefKey = `${prefix}CtaHref`;
        const linkKey = `${prefix}CtaLink`;
        const overridden = typeof slide?.[hrefKey] === "string";
        const expectedHref = variant === "standard internal" && slide
          ? slide[hrefKey] : (slide?.[hrefKey] ?? authoredHeroConfig[hrefKey]);
        return composed[hrefKey] === expectedHref &&
          composed[linkKey] === (overridden ? undefined : authoredHeroConfig[linkKey]);
      }) && JSON.stringify(sourceHero) === before &&
      (slide !== undefined || internal === sourceHero),
      `${variant}: actual ${label} composition clears only the target of a slide-owned href and retains existing fallback behavior`,
    );
  }
}
assert(
  !mediaCenterConfigSource.includes("heroImagePositionClassName") &&
    !internalPageLayoutSource.includes("heroImagePositionClassName"),
  "unused Media Center static fallback cannot create a parallel object-position path",
);
assert(
  heroClosureMigration.includes(
    "hero_image = '/images/projects/i87/hero.jpg'",
  ) &&
    heroClosureMigration.includes(
      "and hero_image = '/images/projects/b84/progress-04 - copy (6).jpg'",
    ) &&
    heroClosureMigration.includes("I87 does not use its canonical Hero asset"),
  "Hero closure migration repairs and asserts the canonical I87 Hero asset",
);
assert(
  !heroContractSource.includes('  "explore",'),
  "parallel Explore element removed from contract",
);
const hubParserForm = new FormData();
hubParserForm.set("selection_mode", "domain_projects"); hubParserForm.set("hero_variant", "projects-hub");
hubParserForm.set("project_type", "both"); hubParserForm.set("limit", "7"); hubParserForm.set("autoplay_ms", "6200");
hubParserForm.set("show_title", "false"); hubParserForm.set("title_bold", "true"); hubParserForm.set("title_alignment", "left");
const hubParserExpected = heroConfigOwner.parseProjectsHubHeroFormData(hubParserForm);
const hubParserBindings = { parseProjectsHubHeroFormData: heroConfigOwner.parseProjectsHubHeroFormData, resolveHeroImageCompositionPreset };
const legacyHubBuilder = canonicalCompileFunction(canonicalFunction(projectsHeroActionSource, "buildProjectsHubHeroTypedConfig"), "buildProjectsHubHeroTypedConfig", hubParserBindings);
const templateHubBuilder = canonicalCompileFunction(canonicalFunction(genericHeroActionSource, "buildHeroConfig"), "buildHeroConfig", hubParserBindings);
assert(
  genericHeroActionSource.includes("parseHeroContentControlsFormData") &&
    canonicalFunction(readFileSync(resolve("src/lib/page-blocks/projects-hub-config.ts"), "utf8"), "parseProjectsHubHeroFormData").includes("parseHeroContentControlsFormData") &&
    JSON.stringify(legacyHubBuilder(hubParserForm)) === JSON.stringify(hubParserExpected) &&
    JSON.stringify(templateHubBuilder(hubParserForm, "projects-hub")) === JSON.stringify({ ...hubParserExpected, imageComposition: resolveHeroImageCompositionPreset(null) }),
  "Generic and both Projects Hub persistence adapters execute the canonical Hero presentation parser without changing native presentation values",
);

const visibilityFields = {
  show_eyebrow: "showEyebrow",
  show_title: "showTitle",
  show_highlight: "showHighlight",
  show_subtitle: "showSubtitle",
  show_description: "showDescription",
  show_cta: "showCta",
  show_project_download_action: "showProjectDownloadAction",
  show_project_tracking_action: "showProjectTrackingAction",
  show_project_reservation_action: "showProjectReservationAction",
};
const visibleFormData = new FormData();
const hiddenFormData = new FormData();
for (const field of Object.keys(visibilityFields)) {
  // AdminFormSwitch submits its hidden fallback first and checked value last.
  visibleFormData.append(field, "false");
  visibleFormData.append(field, "true");
  hiddenFormData.append(field, "false");
}
const visibleControls = parseHeroContentControlsFormData(visibleFormData);
const hiddenControls = parseHeroContentControlsFormData(hiddenFormData);
assert(
  Object.values(visibilityFields).every(
    (field) => visibleControls[field] === true,
  ),
  "all Hero visibility switches persist the authoritative final FormData value",
);
assert(
  Object.values(visibilityFields).every(
    (field) => hiddenControls[field] === false,
  ),
  "all Hero visibility switches persist the explicit hidden fallback",
);
const formattingFormData = new FormData();
formattingFormData.set("eyebrow_alignment", "center");
formattingFormData.set("eyebrow_bold", "true");
formattingFormData.set("title_alignment", "left");
formattingFormData.set("title_bold", "false");
formattingFormData.set("highlight_alignment", "center");
formattingFormData.set("highlight_bold", "true");
formattingFormData.set("subtitle_alignment", "left");
formattingFormData.set("subtitle_bold", "true");
const formattingControls = parseHeroContentControlsFormData(formattingFormData);
assert(
  formattingControls.eyebrowAlignment === "center" &&
    formattingControls.eyebrowBold === true &&
    formattingControls.titleAlignment === "left" &&
    formattingControls.titleBold === false &&
    formattingControls.highlightAlignment === "center" &&
    formattingControls.highlightBold === true &&
    formattingControls.subtitleAlignment === "left" &&
    formattingControls.subtitleBold === true,
  "Hero formatting FormData preserves every supported alignment and Bold value",
);
assert(!heroSource.includes("goldAccent"), "About goldAccent merge removed");
assert(heroSource.includes("HomeDynamicHero"), "Home hero path still present");
assert(
  /function HomeDynamicHero[\s\S]*function InternalDynamicHero/.test(
    heroSource,
  ) ||
    /function InternalDynamicHero[\s\S]*function HomeDynamicHero/.test(
      heroSource,
    ) ||
    heroSource.includes('variant === "home-cinematic"'),
  "Home hero router gate preserved",
);

// Canonical content resolution keeps independently authored text and removes only duplicate description.
const independent = resolveHeroContentControls({ showHighlight: false, showSubtitle: true });
assert(
  independent.showHighlight === false && independent.showSubtitle === true &&
    resolveDistinctHeroDescription("Description", "Subtitle") === "Description" &&
    resolveDistinctHeroDescription("Subtitle", "Subtitle") === "",
  "actual Hero content owner preserves independent visibility and distinct description",
);

// Compatibility regressions execute the production parser/resolver, not local models.
assert(
  !/descriptionAlignment\s*===\s*"justify"\s*\?\s*"right"/u.test(
    `${heroEditorSource}\n${projectsHubEditorSource}`,
  ) &&
    (heroEditorSource.match(/alignmentDefault=\{controls.descriptionAlignment\}/gu) ?? []).length === 2 &&
    projectsHubEditorSource.includes("alignmentDefault={config.descriptionAlignment}") &&
    heroVisibilitySource.includes("useState<AdminTextAlignment>(alignmentDefault)") &&
    heroVisibilitySource.includes("value={hasAlignmentControl ? alignment : alignmentDefault}"),
  "Generic, Detail and Projects Hub editors pass supported description alignment unchanged into the shared submitted field",
);
for (const variant of HERO_VARIANTS) {
  for (const alignment of ["right", "center", "left", "justify"]) {
    const formData = new FormData();
    formData.set("description_alignment", alignment);
    const saved = normalizeHeroTemplateProductConfig(
      parseHeroContentControlsFormData(formData),
      variant,
    );
    const reloaded = resolveHeroContentControlsForVariant(
      JSON.parse(JSON.stringify(saved)),
      variant,
    );
    assert(
      reloaded.descriptionAlignment === alignment,
      `${variant}: authored ${alignment} description alignment survives parser, persistence normalization and reload`,
    );
  }
}
const invalidAlignmentForm = new FormData();
invalidAlignmentForm.set("description_alignment", "unsupported");
assert(
  parseHeroContentControlsFormData(invalidAlignmentForm).descriptionAlignment === "right",
  "invalid description alignment retains the canonical fallback",
);

const actionFields = [
  ["showProjectDownloadAction", "show_project_download_action"],
  ["showProjectTrackingAction", "show_project_tracking_action"],
  ["showProjectReservationAction", "show_project_reservation_action"],
];
const detailActionCases = [
  ["empty legacy config", {}, [true, true, true]],
  ["legacy collective false", { showCta: false }, [false, false, false]],
  ["legacy collective true", { showCta: true }, [true, true, true]],
  ["legacy snake string false", { show_cta: "false" }, [false, false, false]],
  ["legacy snake numeric false", { show_cta: 0 }, [false, false, false]],
  ["partial modern true", { showCta: false, showProjectDownloadAction: true }, [true, false, false]],
  ["partial modern false", { showCta: true, showProjectTrackingAction: false }, [true, false, true]],
  ["partial snake modern true", { show_cta: false, show_project_reservation_action: "true" }, [false, false, true]],
  ["partial snake modern false", { showCta: true, show_project_download_action: "false" }, [false, true, true]],
  ["explicit camel flags win", { showCta: false, showProjectDownloadAction: true, showProjectTrackingAction: false, showProjectReservationAction: true }, [true, false, true]],
  ["explicit snake flags win", { showCta: false, show_project_download_action: true, show_project_tracking_action: true, show_project_reservation_action: false }, [true, true, false]],
  ["explicit camel false wins over snake true", { showCta: true, showProjectDownloadAction: false, show_project_download_action: true }, [false, true, true]],
];
for (const [label, raw, expected] of detailActionCases) {
  const stored = { ...raw, projectActionOrder: ["reservation", "download", "tracking"], ctaAlignment: "left" };
  const before = JSON.stringify(stored);
  const resolved = resolveHeroContentControlsForVariant(stored, "project-detail");
  const formData = new FormData();
  for (const [key, field] of actionFields) formData.set(field, String(resolved[key]));
  formData.set("project_action_order", JSON.stringify(resolved.projectActionOrder));
  formData.set("cta_alignment", resolved.ctaAlignment);
  const saved = normalizeHeroTemplateProductConfig(parseHeroContentControlsFormData(formData), "project-detail");
  const reloaded = resolveHeroContentControlsForVariant(JSON.parse(JSON.stringify(saved)), "project-detail");
  assert(
    actionFields.every(([key], index) => resolved[key] === expected[index] && reloaded[key] === expected[index]) &&
      JSON.stringify(reloaded.projectActionOrder) === JSON.stringify(stored.projectActionOrder) &&
      reloaded.ctaAlignment === "left" && before === JSON.stringify(stored),
    `Project Detail ${label}: independent action visibility survives save/reload without changing order, alignment or input data`,
  );
}
assert(
  HERO_VARIANTS.filter((variant) => variant !== "project-detail").every((variant) => {
    const resolved = resolveHeroContentControlsForVariant({ showCta: false }, variant);
    return resolved.showCta === false && actionFields.every(([key]) => resolved[key] === true);
  }),
  "legacy Detail CTA compatibility leaves every other Hero variant unchanged",
);

if (process.exitCode) {
  console.error("\nInternal hero config verification failed.");
  process.exit(1);
}

console.log("\nInternal hero config verification passed.");
