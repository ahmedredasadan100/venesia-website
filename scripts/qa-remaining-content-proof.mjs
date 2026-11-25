import { captureEvidenceScreenshot, allocateEvidenceRun, writeEvidenceFile } from './lib/verification-evidence.mjs';
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile, stat } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";
import { createRemainingContentOwnerHarness } from "./fixtures/remaining-content-owner-harness.mjs";

const root = path.resolve(import.meta.dirname, "..");
const out = allocateEvidenceRun('remaining-content-proof', { root }).directory;
await mkdir(out, { recursive: true });
const only = process.argv.find(argument => argument.startsWith("--only="))?.slice(7).split(",");
const require = createRequire(import.meta.url);
const originalFetch = globalThis.fetch;
globalThis.fetch = async () => { throw new Error("Unexpected owner network request blocked before transport"); };
// Isolated configured Storage identity; the browser route serves the actual fixture bytes.
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://media-fixture.supabase.co";
const managedImageUrl = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/cms-images/images/map-proof.svg`;
const proofSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect width="300" height="200" fill="#888"/></svg>';
const owners = createRemainingContentOwnerHarness(root);
const form = entries => { const result = new FormData(); for (const [key, value] of entries) result.append(key, value); return result; };
const entry = String.raw`
import React,{useLayoutEffect} from 'react';
import {createRoot} from 'react-dom/client';
import AdminFeedbackProvider from '@src/components/admin/AdminFeedbackProvider';
import Content from '@src/components/admin/page-blocks/ContentModuleEditClient';
import Hero from '@src/app/admin/pages-blocks/blocks/hero/[id]/HeroEditClient';
import Media from '@src/components/admin/content/editors/media/MediaContentForm';
import ProjectHero from '@src/components/projects/details/ProjectDetailsHero';
import {resolveContentModuleEditorConfig} from '@src/lib/page-blocks/module-edit-registry';
import {resolveHeroContentControlsForVariant} from '@src/lib/hero/hero-content-controls';
const root=createRoot(document.getElementById('root'));
const assignmentContext={assignments:[],pages:[]};
const block={id:51,name:'Proof block',slug:'',description:null,style_preset:'premium-dark',status:'unpublished',updated_at:'2026-09-13T00:00:00.000Z'};
window.calls=0;window.payloads=[];window.mode='failure';window.holdMediaResult=false;window.__remainingContentProofMetaReadCalls=0;
window.__remainingContentProofNavigation={href:null,calls:[]};
window.__remainingContentProofNativeNavigation=window.navigation;
window.action=async(...args)=>{
 const data=args.find(value=>value instanceof FormData);window.calls++;window.payloads.push([...data.entries()].filter(([,value])=>typeof value==='string'));
 await new Promise(resolve=>window.release=resolve);
 if(window.kind.startsWith('media:')){
  const result=await window.ownerMedia(args[0],window.payloads.at(-1),window.mode);window.lastActionResult=result;
  if(window.holdMediaResult)await new Promise(resolve=>window.releaseMediaResult=resolve);
  return result;
 }
 if(window.mode==='failure')throw new Error('isolated_action_failure');
};
function Fixture({kind,config,values,onCommitted}){
 useLayoutEffect(onCommitted,[kind,config,values,onCommitted]);
 if(kind==='project-render')return <ProjectHero project={{id:'P101',slug:'proof-project',code:'P101',englishName:'Separate Project title',arabicName:'اسم المشروع',shortDescription:'Separate Project description',location:{label:'Separate Project location'},heroImage:{src:'/proof.svg',alt:'Project image'},heroBoxImage:{src:'/proof.svg',alt:'Project box'},brochureUrl:'/brochure.pdf',tracking:{}}} presentation={{...resolveHeroContentControlsForVariant(config,'project-detail'),imageComposition:config.imageComposition}}/>;
 if(kind==='hero')return <Hero hero={{...block,variant:'project-detail',slug:'project-detail'}} config={config} imagesText='' mobileImagesText='' variantOptions={[{value:'project-detail',label:'Project Detail'}]} assignmentContext={assignmentContext}/>;
 if(kind.startsWith('media:'))return <Media mode={values.id?'edit':'create'} values={values} contentType={kind.slice(6)} categories={[{id:1,name:'Proof category',slug:'proof-category',depth:0,is_active:true,status:'published'}]} series={[]}/>;
 const normalized=resolveContentModuleEditorConfig({slug:kind,variant:kind,config});
 return <Content block={{...block,slug:kind,variant:kind}} config={normalized} assignmentContext={assignmentContext} projectDetailHeroEditorLinks={{root:'/hero-proof',buttons:'/hero-proof?tab=buttons'}} topicCategoryOptions={[]} updateAction={window.action}/>;
}
let generation=0;
window.mount=(kind,config={},values={})=>new Promise(resolve=>{window.kind=kind;root.render(<AdminFeedbackProvider key={++generation}><Fixture kind={kind} config={config} values={values} onCommitted={resolve}/></AdminFeedbackProvider>);});
window.capture=()=>[...new FormData(document.querySelector('form[data-admin-form-runtime]')).entries()].filter(([,value])=>typeof value==='string');
`;
await writeFile(path.join(out, "entry.tsx"), entry);
await writeFile(path.join(out, "navigation.ts"), `
export {unstable_rethrow} from 'next/dist/client/components/unstable-rethrow.browser';
function recordNavigation(method,href,options){
 const record=window.__remainingContentProofNavigation;
 record.href=href;record.calls.push({method,href,options});
}
const router={push(href,options){recordNavigation('push',href,options)},replace(href,options){recordNavigation('replace',href,options)},refresh(){}};
export const useRouter=()=>router;export const usePathname=()=>'/proof';export const useSearchParams=()=>new URLSearchParams();
`);
await writeFile(path.join(out, "link.tsx"), `import React from 'react';export default function Link({href,children,prefetch,...props}){return <a href={href} {...props}>{children}</a>}`);
await writeFile(path.join(out, "image.tsx"), `import React from 'react';export default function Image({fill,priority,unoptimized,quality,loader,...props}){return <img {...props}/>}`);
await writeFile(path.join(out, "actions.ts"), `export const updateHeroTemplateDetails=(...args)=>window.action(...args);export const saveContentForm=(...args)=>window.action(...args);`);
await writeFile(path.join(out, "media-validation.ts"), `export async function readMediaVideoEmbed(payload){window.__remainingContentProofMetaReadCalls++;throw new Error("Unexpected Meta embed Server Function read outside remaining-content proof scope");}`);
await writeFile(path.join(out, "link-actions.ts"), `export const browseAdminLinksAjax=async()=>[];export const browseMenusPickerAjax=async()=>[];export const browseMenuItemsPickerAjax=async()=>[];export const browseTopicCategoriesPickerAjax=async()=>[];export const resolveAdminLinkAjax=async()=>[];`);
const { loadBindings } = require("next/dist/build/swc"); await loadBindings();
const webpack = require("next/dist/compiled/webpack/webpack").webpack;
function replaceRemainingMediaReadAction(resource) {
  const full = path.resolve(resource.context, resource.request).replaceAll("\\", "/");
  const canonical = path.join(root, "src/app/admin/content/topics/media-actions/validation").replaceAll("\\", "/");
  if (full === canonical) resource.request = path.join(out, "media-validation.ts");
}
const compiler = webpack({ mode: "development", target: "web", context: root, entry: path.join(out, "entry.tsx"), output: { path: out, filename: "fixture.js" }, devtool: false,
  plugins: [new webpack.NormalModuleReplacementPlugin(/(?:^|\/)media-actions\/validation$/, replaceRemainingMediaReadAction), new webpack.NormalModuleReplacementPlugin(/(actions|save|\/ui)$/, resource => {
    const full = path.resolve(resource.context, resource.request).replaceAll("\\", "/");
    if (full.endsWith("/components/admin/ui")) resource.request = path.join(root, "src/components/admin/ui/index.ts");
    else if (full.endsWith("/lib/admin/links/actions")) resource.request = path.join(out, "link-actions.ts");
    else if (full.endsWith("/pages-blocks/blocks/hero/actions") || full.endsWith("/topics/editor-actions/save")) resource.request = path.join(out, "actions.ts");
  }), new webpack.DefinePlugin({ "process.env": JSON.stringify({ NODE_ENV: "development" }) })],
  resolve: { extensions: [".tsx", ".ts", ".jsx", ".js"], alias: { "@src": path.join(root, "src"), "next/navigation": path.join(out, "navigation.ts"), "next/link": path.join(out, "link.tsx"), "next/image": path.join(out, "image.tsx") } },
  module: { rules: [{ test: /\.[jt]sx?$/, exclude: /node_modules/, use: [{ loader: require.resolve("next/dist/build/webpack/loaders/next-swc-loader"), options: { rootDir: root, isServer: false, compilerType: "client", hasReactRefresh: false, nextConfig: {}, jsConfig: {}, swcCacheDir: path.join(out, "swc-cache"), serverComponents: false, serverReferenceHashSalt: "remaining-content-proof", esm: false, transpilePackages: [] } }] }] },
});
let compiledFiles = [];
await new Promise((resolve, reject) => compiler.run((error, stats) => compiler.close(closeError => {
  if (error || closeError || stats?.hasErrors()) reject(error ?? closeError ?? new Error(JSON.stringify(stats.toJson({ all: false, errors: true }).errors)));
  else { compiledFiles = [...stats.compilation.fileDependencies].filter(file => file.startsWith(path.join(root, "src"))); resolve(); }
})));
const bundle = await readFile(path.join(out, "fixture.js"));
const server = createServer((request, response) => {
  if (request.url === "/fixture.js") { response.setHeader("content-type", "application/javascript"); response.end(bundle); }
  else if (request.url === "/proof.svg") { response.setHeader("content-type", "image/svg+xml"); response.end('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect width="300" height="200" fill="#888"/></svg>'); }
  else { response.setHeader("content-type", "text/html"); response.end('<!doctype html><html dir="rtl"><meta charset="utf-8"><style>body{font-family:Arial;background:#111;color:#fff}input,button,textarea{padding:8px;margin:4px}button{cursor:pointer}[hidden]{display:none!important}fieldset{border:0}</style><div id="root"></div><script src="/fixture.js"></script></html>'); }
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ headless: true });
const results = [], attempts = [];
async function check(name, run) {
  if (only && !only.some(prefix => name.startsWith(prefix))) return;
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const blocked = [];
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.href === managedImageUrl) return route.fulfill({ contentType: "image/svg+xml", body: proofSvg });
    if (url.origin === origin && ["/", "/fixture.js", "/proof.svg"].includes(url.pathname)) return route.continue();
    blocked.push(url.pathname); return route.abort();
  });
  const page = await context.newPage();
  const errors = []; page.on("pageerror", error => { errors.push(error.message); console.error(error.message); });
  await page.exposeFunction("ownerMedia", async (previous, entries, mode) => {
    owners.state.failWrite = mode === "failure";
    return owners.media.saveMediaContentAdapter(previous, form(entries));
  });
  try {
    await page.goto(origin); await page.waitForFunction(() => typeof window.mount === "function");
    const detail = await run(page);
    const metaReadActionCalls = await page.evaluate(() => window.__remainingContentProofMetaReadCalls);
    assert.equal(metaReadActionCalls, 0, "Current remaining-content cases do not invoke the isolated Meta read Server Function");
    assert.deepEqual(errors, []);
    results.push({ name, status: "PASS", ...detail, blockedRequests: blocked, metaReadActionCalls }); console.log(`PASS ${name}`);
  } catch (error) {
    attempts.push({ name, message: String(error), errors });
    await captureEvidenceScreenshot(page, { path: path.join(out, `${name}-failure.png`), fullPage: true });
    throw error;
  } finally {
    await context.close();
    const evidence = JSON.stringify({ results, attempts, boundary: "Real mounted editors, canonical parsers and typed Media Action with isolated in-memory Auth, DB, cache, audit and media ports. Block redirect transports do not acknowledge a saved redirect: their proof stops at rejection/input retention, second submission, parser output and explicitly mounted read-back. No authenticated session, database persistence, production, provider playback or whole composed page claim." }, null, 2);
    await writeEvidenceFile(path.join(out, `case-${name}.json`), evidence);

  }
}
const mount = (page, kind, config = {}, values = {}) => page.evaluate(([kind, config, values]) => Promise.race([window.mount(kind, config, values), new Promise((_, reject) => setTimeout(() => reject(new Error(`Mounted fixture did not commit: ${kind}`)), 10000))]), [kind, config, values]);
async function reveal(field) {
  const tabIds = await field.evaluate(element => { const ids = []; for (let parent = element.parentElement; parent; parent = parent.parentElement) if (parent.getAttribute("role") === "tabpanel" && parent.getAttribute("aria-labelledby")) ids.unshift(parent.getAttribute("aria-labelledby")); return ids; });
  for (const id of tabIds) await field.page().locator(`[id="${id}"]`).click();
}
async function fill(page, name, value) { const field = page.locator(`[name="${name}"]`).first(); await reveal(field); await field.fill(value); }
async function submit(page) {
  const before = await page.evaluate(() => window.calls);
  await page.locator('form[data-admin-form-runtime] button[type="submit"]').first().click();
  await page.waitForFunction(before => window.calls === before + 1, before);
}
async function release(page) { await page.evaluate(() => window.release()); await page.waitForFunction(() => !document.querySelector('form[data-admin-form-runtime][aria-busy="true"]')); }
const hasRecordedMediaCreateNavigation = expectedHref => window.__remainingContentProofNavigation.href === expectedHref;
const branches = [
  { key: "home-projects", fields: { projects_limit: "4", card_cta_label: "Scoped card action" }, config: {} },
  { key: "projects-hub-hero", fields: { limit: "3", autoplay_ms: "7500", empty_state: "Scoped empty projects" }, config: {} },
  { key: "projects-hub-featured", fields: { title: "Scoped featured title", autoplay_ms: "8500" }, config: {} },
  { key: "projects-hub-listing", fields: { title: "Scoped listing title" }, config: {} },
  { key: "projects-hub-map", fields: { title: "Scoped map title", pin_0_district: "Scoped district", pin_0_right: "35%" }, config: { mapImage: managedImageUrl, mapPins: [{ code: "P101", district: "Original", right: "50%", top: "50%" }] } },
];
try {
  for (const fixture of branches) await check(fixture.key, async page => {
    await mount(page, fixture.key, fixture.config);
    for (const [name, value] of Object.entries(fixture.fields)) await fill(page, name, value);
    await submit(page);
    const submitted = await page.evaluate(() => window.payloads.at(-1));
    const before = owners.state.writes;
    await release(page);
    for (const [name, value] of Object.entries(fixture.fields)) assert.equal(await page.locator(`[name="${name}"]`).inputValue(), value);
    assert.equal(owners.state.writes, before);
    await page.evaluate(() => window.mode = "success"); await submit(page); await release(page);
    const parsed = await owners.content.buildContentConfig(form(submitted), fixture.key, fixture.config);
    for (const value of Object.values(fixture.fields).filter(value => !/^\d+$/.test(value))) assert.ok(JSON.stringify(parsed).includes(value), `Current parser retains ${value}`);
    await mount(page, fixture.key, JSON.parse(JSON.stringify(parsed)));
    for (const [name, value] of Object.entries(fixture.fields)) assert.equal(await page.locator(`[name="${name}"]`).inputValue(), value, `${fixture.key} read-back ${name}`);
    if (fixture.key === "projects-hub-map") {
      assert.equal(parsed.mapImage, managedImageUrl);
      const missing = form(submitted); missing.set("map_image", "");
      await assert.rejects(() => owners.content.buildContentConfig(missing, fixture.key, parsed), /مطلوب/u);
      const foreign = form(submitted); foreign.set("map_image", managedImageUrl.replace("media-fixture.supabase.co", "foreign.invalid"));
      await assert.rejects(() => owners.content.buildContentConfig(foreign, fixture.key, parsed));
      const invalid = form(submitted); invalid.set("pin_0_right", "invalid"); await assert.rejects(() => owners.content.buildContentConfig(invalid, fixture.key, parsed)); }
    if (fixture.key === "projects-hub-listing") { const invalid = form(submitted); invalid.set("default_filter", "missing"); await assert.rejects(() => owners.content.buildContentConfig(invalid, fixture.key, parsed)); }
    return { fields: fixture.fields, mountedInputRetention: true, parserReadBack: true, redirectSaveAcknowledged: false, config: parsed };
  });
  await check("hero-project-detail", async page => {
    const config = { showTitle: false, showSubtitle: true, showProjectDownloadAction: false, showProjectTrackingAction: true, showProjectReservationAction: false, projectActionOrder: ["tracking", "reservation", "download"], heroElementOrder: ["description", "title", "subtitle", "eyebrow", "cta"], imageComposition: "cover-upper", descriptionBold: true };
    await mount(page, "hero", config);
    await fill(page, "name", "Scoped Project Detail presentation");
    const entries = await page.evaluate(() => window.capture());
    await submit(page); await release(page);
    assert.equal(await page.locator('[name="name"]').inputValue(), "Scoped Project Detail presentation");
    await page.evaluate(() => window.mode = "success"); await submit(page); await release(page);
    const data = form(entries); data.set("title", "Foreign template title"); data.set("description", "Foreign template description");
    const parsed = owners.hero.buildHeroConfig(data, "project-detail");
    assert.equal(Object.hasOwn(parsed, "title"), false); assert.equal(Object.hasOwn(parsed, "description"), false);
    for (const key of ["showTitle", "showProjectDownloadAction", "showProjectTrackingAction", "showProjectReservationAction", "projectActionOrder", "heroElementOrder", "imageComposition", "descriptionBold"]) assert.deepEqual(parsed[key], config[key]);
    await mount(page, "hero", parsed);
    const readBack = owners.hero.buildHeroConfig(form(await page.evaluate(() => window.capture())), "project-detail");
    assert.deepEqual(readBack, parsed);
    await mount(page, "project-render", parsed);
    assert.equal(await page.getByText("Separate Project title", { exact: true }).count(), 0);
    assert.equal(await page.getByText("Foreign template title", { exact: true }).count(), 0);
    assert.ok(await page.getByText("Separate Project description", { exact: true }).count() > 0);
    assert.equal(await page.locator('[data-hero-element-order]').getAttribute('data-hero-element-order'), parsed.heroElementOrder.join(','));
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await page.locator('[data-hero-variant="project-detail"]').count(), 1);
    return { canonicalPresentation: parsed, isolatedRenderer: true, mountedInputRetention: true, redirectSaveAcknowledged: false, viewportWidths: [1280, 390] };
  });
  for (const type of ["news", "press", "site_update", "gallery"]) await check(`media-create-${type}`, async page => {
    const values = { category_id: 1, image: "/proof.svg", image_alt: "Proof cover", slug: `remaining-${type}`, title: `Scoped ${type} creation`, excerpt: "Scoped excerpt", content: "Scoped body", ...(type === "gallery" ? { media_payload: { kind: "gallery", images: [{ url: "/proof.svg", alt: "First proof", caption: "First caption" }, { url: "/proof.svg?second", alt: "Second proof", caption: "Second caption" }] } } : {}) };
    await mount(page, `media:${type}`, {}, values);
    await fill(page, "title", `Preserved ${type} create input`);
    if (type === "news" || type === "site_update") await fill(page, "media_project", "P101");
    let galleryActions;
    if (type === "gallery") {
      const catalogReads = [];
      const replacement = { id: "qa-gallery-replacement", provider: "supabase", bucket: "cms-images", objectKey: "images/map-proof.svg", publicUrl: managedImageUrl, originalFilename: "map-proof.svg", displayName: "QA Gallery replacement", kind: "image", mimeType: "image/svg+xml", extension: "svg", sizeBytes: proofSvg.length, width: 300, height: 200, checksum: null, folderPath: "images", status: "active", uploadedBy: 7, defaultAltText: "Library default must not replace item Alt", defaultTitle: null, defaultCaption: "Library default must not replace item Caption", reconciliationState: "synced", missingObject: false, catalogRegistered: true, source: "catalog_storage", createdAt: "2026-10-22T00:00:00.000Z", updatedAt: "2026-10-22T00:00:00.000Z", referenceCount: 0 };
      // Existing browser port: serve a fixed read-only catalog; every write stays blocked.
      await page.route("**/api/admin/media-library?**", route => {
        assert.equal(route.request().method(), "GET");
        catalogReads.push(route.request().url());
        return route.fulfill({ json: { catalogState: "available", warning: null, assets: [replacement], folders: [], page: 1, pageSize: 10, total: 1, totalPages: 1, summary: { assetCount: 1, folderCount: 0, imageCount: 1, documentCount: 0, totalBytes: proofSvg.length, managedStorageAssetCount: 1, readOnlyAssetCount: 0, unknownSizeCount: 0, largestAsset: null, catalogRegisteredCount: 1, unreconciledAssetCount: 0, usageUnknownCount: 0, missingObjectCount: 0 }, readiness: { safeDeleteReady: false, usageResultsAuthoritative: false, reasons: [] } } });
      });
      const captureGallery = () => page.evaluate(() => {
        const data = new FormData(document.querySelector('form[data-admin-form-runtime]'));
        const urls = data.getAll("gallery_image_url"), alts = data.getAll("gallery_image_alt"), captions = data.getAll("gallery_image_caption");
        return urls.map((url, index) => ({ url, alt: alts[index], caption: captions[index] }));
      });
      const first = { url: "/proof.svg", alt: "First proof", caption: "First caption" };
      const second = { url: "/proof.svg?second", alt: "Second proof", caption: "Second caption" };
      const card = index => page.locator(`[data-admin-media-gallery-card="image"][data-admin-media-gallery-index="${index}"]`);
      await reveal(page.locator('[name="gallery_image_caption"]').first());
      assert.equal(await page.locator('[data-admin-media-gallery-card="image"] [data-admin-media-image-actions]').count(), 2);
      assert.deepEqual(await captureGallery(), [first, second]);
      assert.equal(await card(0).locator('[data-admin-media-gallery-action="move-up"]').isDisabled(), true);
      assert.equal(await card(1).locator('[data-admin-media-gallery-action="move-down"]').isDisabled(), true);
      await card(0).locator('[data-admin-media-gallery-action="move-down"]').click();
      assert.deepEqual(await captureGallery(), [second, first], "Moving an item preserves its ordered URL/Alt/Caption tuple");
      const replace = card(0).locator('[data-admin-media-gallery-action="replace"]');
      assert.equal(await replace.getAttribute("type"), "button");
      assert.equal(await replace.locator("svg").count(), 1, "Selected card Replace uses its canonical icon action");
      await replace.click();
      const picker = page.getByRole("dialog", { name: "اختيار صورة من المكتبة", exact: true });
      await picker.waitFor({ state: "visible" });
      await page.keyboard.press("Escape");
      await picker.waitFor({ state: "hidden" });
      await page.waitForFunction(() => document.activeElement === document.querySelector('[data-admin-media-gallery-index="0"] [data-admin-media-gallery-action="replace"]'));
      assert.deepEqual(await captureGallery(), [second, first], "Cancelling Replace preserves both item tuples");
      await replace.click();
      await picker.locator('article > button[aria-pressed]').filter({ hasText: "QA Gallery replacement" }).click();
      await picker.getByRole("button", { name: "تأكيد الاختيار", exact: true }).click();
      await picker.waitFor({ state: "hidden" });
      const replaced = { ...second, url: managedImageUrl };
      assert.deepEqual(await captureGallery(), [replaced, first], "Replacing changes only the selected URL, retaining item Alt/Caption");
      const remove = card(1).locator('[data-admin-media-image-actions] [data-admin-media-gallery-action="remove"]');
      assert.equal(await remove.getAttribute("type"), "button");
      assert.equal(await remove.locator("svg").count(), 1, "Selected card Remove uses its canonical icon action");
      await remove.click();
      assert.deepEqual(await captureGallery(), [replaced], "Remove deletes only the selected item and keeps the surviving tuple");
      assert.equal(await page.evaluate(() => window.calls), 0, "Gallery controls never submit the parent form");
      assert.ok(catalogReads.length > 0, "Replace selects through the real picker read-only catalog port");
      await fill(page, "gallery_image_caption", "Preserved gallery caption");
      galleryActions = { canonicalCardIcons: true, replaceCancelFocusReturn: true, replaceRetainsItemMetadata: true, reorderRetainsItemMetadata: true, removeRetainsSurvivorMetadata: true, zeroActionCallsBeforeSave: true, readOnlyCatalogRequests: catalogReads.length };
    }
    const before = owners.state.writes;
    await submit(page); await release(page);
    assert.equal(owners.state.writes, before); assert.equal(await page.locator('[name="title"]').inputValue(), `Preserved ${type} create input`);
    await page.evaluate(() => { window.mode = "success"; window.holdMediaResult = true; });
    await submit(page); await page.evaluate(() => window.release());
    // Hold the persisted result before React can run the create-to-edit effect.
    await page.waitForFunction(() => typeof window.releaseMediaResult === "function");
    assert.equal(owners.state.writes, before + 1, JSON.stringify(await page.evaluate(() => window.lastActionResult)));
    const row = structuredClone(owners.state.rows.at(-1));
    assert.equal(row.content_type, type); assert.equal(row.status, "unpublished"); assert.equal(row.created_by, 7); assert.equal(row.title, `Preserved ${type} create input`);
    const expectedHref = `/admin/content/topics/${row.id}`;
    assert.equal(await page.evaluate(() => window.lastActionResult.editHref), expectedHref);
    assert.equal(await page.evaluate(() => Boolean(window.navigation)), true, "Chromium exposes the native Navigation object before the handoff");
    assert.deepEqual(await page.evaluate(() => window.__remainingContentProofNavigation), { href: null, calls: [] });
    assert.equal(await page.evaluate(hasRecordedMediaCreateNavigation, expectedHref), false, "Native navigation and a persisted row cannot satisfy the exact handoff wait");
    await page.evaluate(() => window.releaseMediaResult());
    await page.waitForFunction(hasRecordedMediaCreateNavigation, expectedHref);
    assert.equal(await page.evaluate(() => window.__remainingContentProofNavigation.href), expectedHref);
    assert.deepEqual(await page.evaluate(() => window.__remainingContentProofNavigation.calls), [{ method: "replace", href: expectedHref, options: { scroll: false } }]);
    assert.equal(await page.evaluate(() => window.navigation === window.__remainingContentProofNativeNavigation), true, "The fixture must preserve the browser's native Navigation object");
    assert.equal(owners.state.writes, before + 1, "Delayed create handoff must not repeat persistence");
    assert.equal(await page.evaluate(() => window.calls), 2, "One rejected submission and one successful retry");
    if (type === "news" || type === "site_update") assert.equal(row.media_project, "P101");
    if (type === "gallery") { assert.equal(row.content, ""); assert.deepEqual(row.media_payload.images, [{ url: managedImageUrl, alt: "Second proof", caption: "Preserved gallery caption" }]); }
    await mount(page, `media:${type}`, {}, JSON.parse(JSON.stringify(row)));
    assert.equal(await page.locator('[name="title"]').inputValue(), row.title);
    const readBack = form(await page.evaluate(() => window.capture()));
    assert.equal(readBack.get("content_type"), type); assert.equal(readBack.get("id"), String(row.id));
    const duplicate = form(await page.evaluate(() => window.payloads.at(-1))); duplicate.delete("id");
    const duplicateResult = await owners.media.saveMediaContentAdapter({ status: "idle", mode: "create", revision: 0 }, duplicate);
    assert.equal(duplicateResult.status, "error"); assert.ok(duplicateResult.fieldErrors?.slug); assert.equal(owners.state.writes, before + 1);
    if (type === "gallery") assert.deepEqual({ urls: readBack.getAll("gallery_image_url"), alts: readBack.getAll("gallery_image_alt"), captions: readBack.getAll("gallery_image_caption") }, { urls: [managedImageUrl], alts: ["Second proof"], captions: ["Preserved gallery caption"] });
    return { isolatedCreateAction: true, mountedFailureRetry: true, createToEditResult: true, delayedHandoffVerified: true, nativeNavigationPreserved: true, exactNavigationCalls: 1, successfulWrites: 1, duplicateRejected: true, ...(galleryActions ? { galleryActions } : {}), row };
  });
} finally {
  await browser.close(); await new Promise(resolve => server.close(resolve)); globalThis.fetch = originalFetch;
  writeEvidenceFile(path.join(out, "results.json"), JSON.stringify({ results, attempts, boundary: "Real mounted editors, canonical parsers and typed Media Action with isolated in-memory Auth, DB, cache, audit and media ports. Block redirect transports do not acknowledge a saved redirect: their proof stops at rejection/input retention, second submission, parser output and explicitly mounted read-back. No authenticated session, database persistence, production, provider playback or whole composed page claim." }, null, 2));
  const candidates = [...new Set([...owners.files].map(file => path.join(root, file)).concat(compiledFiles))].sort();
  const sources = (await Promise.all(candidates.map(async file => (await stat(file)).isFile() ? file : null))).filter(Boolean);
  await writeEvidenceFile(path.join(out, "source-hashes.json"), JSON.stringify(await Promise.all(sources.map(async file => ({ file: path.relative(root, file).replaceAll("\\", "/"), sha256: createHash("sha256").update(await readFile(file)).digest("hex") }))), null, 2));
}
