import { allocateEvidenceRun, writeEvidenceFile } from './lib/verification-evidence.mjs';
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";
import { PROJECT_FORM_JOURNEY_ENTRY, verifyProjectFormJourney } from "./fixtures/project-form-journey.mjs";

import { TRACKING_FORM_SETTLEMENT_ENTRY, verifyTrackingDateJourney, verifyTrackingFormSettlement } from "./fixtures/tracking-form-settlement.mjs";

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, "..");
const journeyOnly = process.argv.includes("--journey-only");
const trackingDateOnly = process.argv.includes("--tracking-date-only");
const out = allocateEvidenceRun(trackingDateOnly ? 'tracking-date' : journeyOnly ? 'projects-journey' : 'projects-browser', { root }).directory;
if (trackingDateOnly) console.log("Tracking date proof " + out);
const widthArgument = process.argv.find(argument => argument.startsWith("--width="));
const defaultWidths = trackingDateOnly ? [1440, 900, 390] : [1280, 390];
const widths = widthArgument ? [Number(widthArgument.slice("--width=".length))] : defaultWidths;
assert.ok(widths.every(width => defaultWidths.includes(width)), "Unsupported proof viewport");
await mkdir(out, { recursive: true });
await writeFile(path.join(out, "entry.tsx"), journeyOnly ? PROJECT_FORM_JOURNEY_ENTRY : String.raw`
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import AdminFeedbackProvider from '@src/components/admin/AdminFeedbackProvider';
import Location from '@src/app/admin/projects/locations/ProjectLocationFormModal';
import {TrackingItemFormModal, TrackingStageFormModal} from '@src/components/admin/projects/tracking/TrackingForms';
import Project from '@src/app/admin/projects/ProjectEditForm';
import {createEmptyProjectEntry} from '@src/lib/admin/projects/project-entry-contract';
import {QueryClient,QueryClientProvider,useQuery} from '@tanstack/react-query';
window.refetches=0; window.calls=0; window.saved=0; window.proofClosed=0; window.payloads=[];
const root=createRoot(document.getElementById('root'));
function Fixture({kind, stored}) {
  const [open,setOpen]=useState(true);
  useQuery({queryKey:['admin-entity-list','project_tracking_stages','query','fixture'],initialData:{rows:[]},staleTime:Infinity,enabled:kind==='tracking',queryFn:async()=>{window.saved++;return {rows:[]};}});
  const props={open,onClose:()=>{window.proofClosed++;setOpen(false);},onSaved:()=>{window.saved++;}};
  if(kind==='project') return <Project bundle={createEmptyProjectEntry('residential')}/>;
  if(kind==='location') return <Location {...props} mode="create" level="governorate" parentOptions={[]}/>;
  if(kind==='tracking-date-item') return <TrackingItemFormModal {...props} projectId={1} stageId={2} item={stored}/>;
  return <TrackingStageFormModal {...props} projectId={1} stage={stored}/>;
}
const client=new QueryClient();
let fixtureMount=0;
window.mount=(kind, stored)=>{
  window.refetches=0;window.calls=0;window.saved=0;window.proofClosed=0;window.payloads=[];window.proofNavigations=[];
  const settlement=kind.startsWith('tracking-settlement');
  window.action=async(previous,data)=>{
    window.calls++;window.payloads.push([...data.entries()]);
    return new Promise(resolve=>window.finish=()=>{
      const state={mode:stored||settlement?'edit':'create',revision:previous.revision+1};
      resolve(settlement?{...state,status:'success',title:'Saved',result:{id:3}}:{...state,status:'warning',title:'تم الحفظ — يلزم التحقق من النتيجة',message:'حدّث القائمة للتحقق ولا تعِد العملية.',code:'saved_requires_reconciliation_reload'});
    });
  };
  root.render(<QueryClientProvider client={client}><AdminFeedbackProvider>{settlement?<TrackingSettlementFixture client={client}/>:<Fixture key={++fixtureMount} kind={kind} stored={stored}/>}</AdminFeedbackProvider></QueryClientProvider>);
};
` + TRACKING_FORM_SETTLEMENT_ENTRY);
await writeFile(path.join(out, "navigation.ts"), `export { unstable_rethrow } from 'next/dist/client/components/unstable-rethrow.browser'; const router={push(href){window.proofNavigations.push(href);history.pushState({},'',href);},replace(href){window.proofNavigations.push(href);history.replaceState({},'',href);},refresh(){}};export const useRouter=()=>router;export const usePathname=()=>'/fixture';export const useSearchParams=()=>new URLSearchParams();`);
await writeFile(path.join(out, "link.tsx"), `import React from 'react';export default function Link({href,children,prefetch,...props}){return <a href={href} {...props}>{children}</a>;}`);
await writeFile(path.join(out, "image.tsx"), `import React from 'react';export default function Image({fill,priority,unoptimized,quality,loader,...props}){return <img {...props}/>;}`);
await writeFile(path.join(out, "actions.ts"), `const run=(...args)=>window.action(...args);export const saveProjectEntry=run,createProjectLocationAction=run,updateProjectLocationAction=run,createTrackingItemAction=run,createTrackingStageAction=run,createTrackingUpdateAction=run,saveTrackingProfileAction=run,updateTrackingItemAction=run,updateTrackingStageAction=run,updateTrackingUpdateAction=run;`);
await writeFile(path.join(out, "links.ts"), "export const browseAdminLinksAjax=async()=>[],browseMenusPickerAjax=async()=>[],browseMenuItemsPickerAjax=async()=>[],browseTopicCategoriesPickerAjax=async()=>[],resolveAdminLinkAjax=async()=>[];");
const { loadBindings } = require("next/dist/build/swc");
await loadBindings();
const webpack = require("next/dist/compiled/webpack/webpack").webpack;
const compiler = webpack({ mode: "development", target: "web", context: root, entry: path.join(out, "entry.tsx"), output: { path: out, filename: "fixture.js" }, devtool: false,
  plugins: [new webpack.NormalModuleReplacementPlugin(/(actions|tracking-actions|save-entry|\/ui)$/, resource => {
    const full = path.resolve(resource.context, resource.request).replaceAll("\\", "/");
    if (full.endsWith("/components/admin/ui")) resource.request = path.join(root, "src/components/admin/ui/index.ts");
    else if (full.endsWith("/lib/admin/links/actions")) resource.request = path.join(out, "links.ts");
    else if (/src\/app\/admin\/projects\/(locations\/actions|tracking-actions|project-actions\/save-entry)$/.test(full)) resource.request = path.join(out, "actions.ts");
  }), new webpack.DefinePlugin({ "process.env": JSON.stringify({ NODE_ENV: "development" }) })],
  resolve: { extensions: [".tsx", ".ts", ".jsx", ".js"], alias: { "@src": path.join(root, "src"), "next/navigation": path.join(out, "navigation.ts"), "next/link": path.join(out, "link.tsx"), "next/image": path.join(out, "image.tsx") } },
  module: { rules: [{ test: /\.[jt]sx?$/, exclude: /node_modules/, use: [{ loader: require.resolve("next/dist/build/webpack/loaders/next-swc-loader"), options: { rootDir: root, isServer: false, compilerType: "client", hasReactRefresh: false, nextConfig: {}, jsConfig: {}, swcCacheDir: path.join(out, "swc-cache"), serverComponents: false, serverReferenceHashSalt: "remaining-project-proof", esm: false, transpilePackages: [] } }] }] },
});
await new Promise((resolve, reject) => compiler.run((error, stats) => compiler.close(closeError => error || closeError || stats?.hasErrors() ? reject(error ?? closeError ?? new Error(JSON.stringify(stats.toJson({ all: false, errors: true }).errors))) : resolve())));
const bundle = await readFile(path.join(out, "fixture.js"));
const cssPath = path.join(root, "src/app/globals.css");
const css = trackingDateOnly ? (await require("postcss")([require("@tailwindcss/postcss")({ base: root })])
  .process(await readFile(cssPath, "utf8"), { from: cssPath })).css
  : "body{font-family:Arial;background:#111;color:white}input,button{margin:8px;padding:8px}[role=dialog]{position:fixed;inset:10%;background:#222;overflow:auto}";
const server = createServer((request, response) => { if (request.url === "/fixture.js") { response.setHeader("content-type", "application/javascript"); response.end(bundle); return; } response.setHeader("content-type", "text/html"); response.end('<!doctype html><html dir="rtl"' + (trackingDateOnly ? ' lang="ar"' : '') + '><meta charset="utf-8"><style>' + css + '</style><div id="root"></div><script src="/fixture.js"></script></html>'); });
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
let browser;
const results = [];
try {
  browser = await chromium.launch({ headless: true });
  const kinds = trackingDateOnly ? ["tracking-date-stage", "tracking-date-item", "tracking-settlement", "tracking-settlement-reject"]
    : journeyOnly ? ["project-journey-residential", "project-journey-commercial"] : ["location", "tracking", "project", "tracking-settlement", "tracking-settlement-reject"];
  for (const { width, kind } of widths.flatMap(width => kinds.map(kind => ({ width, kind })))) {
    const viewport = { width, height: 900 };
    const locale = trackingDateOnly ? { 1440: "en-US", 900: "de-DE", 390: "ar-EG" }[width] : undefined;
    const context = await browser.newContext({ viewport, locale });
    await context.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(origin);
    await page.waitForFunction(() => typeof window.mount === "function").catch(error => { throw new Error(`${error.message}; browser errors: ${JSON.stringify(errors)}`); });
    await page.evaluate(kind => window.mount(kind), kind);
    if (kind.startsWith("tracking-date-")) {
      await page.evaluate(() => {
        window.pickerCalls = [];
        window.nativePickerReturns = [];
        const showPicker = HTMLInputElement.prototype.showPicker;
        HTMLInputElement.prototype.showPicker = function () {
          window.pickerCalls.push(this);
          if (window.openNativePicker) {
            showPicker.call(this);
            window.nativePickerReturns.push(this);
          }
        };
      });
      const proof = await verifyTrackingDateJourney(page, { kind, width, out });
      assert.deepEqual(
        [proof.submitted.start_date, proof.edited.start_date, proof.reloaded],
        ["2026-02-26", "2026-11-08", "08/11/2026"],
        "The Tracking journey receipt must preserve native Create/Edit payloads and the reopened display date",
      );
      assert.deepEqual(errors, []);
      results.push({ kind, viewport, locale, status: "PASS", ...proof });
      console.log(`PASS ${kind} (${width}px, ${locale}, RTL): Create and Edit date-only display, validation, submission and readback`);
      await context.close();
      continue;
    }
    if (kind.startsWith("tracking-settlement")) {
      const proof = await verifyTrackingFormSettlement(page, { rejectRefetch: kind.endsWith("-reject") });
      assert.deepEqual(errors, []);
      results.push({ kind, viewport, status: "PASS", ...proof });
      console.log(`PASS ${kind} (${width}px): active-list settlement and committed-result truth`);
      await context.close();
      continue;
    }
    if (kind.startsWith("project-journey-")) {
      const proof = await verifyProjectFormJourney(page, {projectType:kind.endsWith("commercial") ? "commercial" : "residential"});
      assert.deepEqual(errors, []);
      results.push({ kind, viewport, status: "PASS", ...proof });
      console.log(`PASS project edit journey (${width}px): selected panel, aggregate and clean Close query retained`);
      await context.close();
      continue;
    }
    if (kind === "project") {
      await page.locator("form").waitFor();
      await page.locator("form").evaluate(element => { element.noValidate = true; element.requestSubmit(); });
      await page.waitForFunction(() => window.calls === 1);
      await page.evaluate(() => window.finish());
      await page.waitForFunction(() => window.proofNavigations.length === 1);
      assert.deepEqual(await page.evaluate(() => window.proofNavigations), ["/admin/projects/residential"]);
      assert.equal(await page.getByRole("alertdialog").count(), 0);
      assert.equal(await page.evaluate(() => window.calls), 1);
      assert.deepEqual(errors, []);
      results.push({ kind, viewport, status: "PASS", claims: ["actual Project form and Form Runtime", "committed warning without identity invokes existing close owner to known list", "no discard prompt or guessed edit link"] });
      console.log(`PASS project (${width}px): unknown saved identity closes through existing Form navigation owner`);
      await context.close();
      continue;
    }
    const input = page.locator(kind === "location" ? 'input[name="name_ar"]' : 'input[name="name"]');
    await input.fill("Submitted preserved draft");
    await page.locator('button[type="submit"]').click();
    await page.waitForFunction(() => window.calls === 1);
    assert.equal(await input.isDisabled(), true);
    await page.locator('button[type="submit"]').evaluate(element => element.click());
    assert.equal(await page.evaluate(() => window.calls), 1);
    assert.ok(JSON.stringify(await page.evaluate(() => window.payloads)).includes("Submitted preserved draft"));
    await page.evaluate(() => window.finish());
    await page.waitForFunction(() => window.saved === 1 && window.proofClosed === 1).catch(async error => { throw new Error(`${error.message}; facts=${JSON.stringify(await page.evaluate(()=>({calls:window.calls,saved:window.saved,closed:window.proofClosed,body:document.body.innerText})))}, errors=${JSON.stringify(errors)}`); });
    assert.equal(await page.getByRole("dialog").count(), 0);
    assert.equal(await page.evaluate(() => window.calls), 1);
    assert.equal(await page.locator("[data-admin-feedback-entry]").count(), 1);
    assert.deepEqual(errors, []);
    results.push({ kind, viewport, status: "PASS", claims: ["actual modal and Form/Feedback owners", "pending preserves submitted values and blocks duplicate button submit", kind === "tracking" ? "warning without result awaits canonical active invalidation once before closing" : "warning without result closes once and triggers existing list invalidation callback once", "one warning"] });
    console.log(`PASS ${kind} (${width}px): committed warning without result completes once through existing Form owner`);
    await context.close();
  }
  if (trackingDateOnly) for (const width of widths) {
    const [stage, item] = results.filter(row => row.viewport.width === width && row.kind.startsWith("tracking-date-"));
    assert.deepEqual(stage.dates[0].presentation, item.dates[0].presentation, "Create Start Date presentation must match at " + width);
    assert.deepEqual(item.dates[0].presentation, item.dates[1].presentation, "Item date controls must match at " + width);
  }
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
  await writeEvidenceFile(path.join(out, widthArgument ? `results-${widths[0]}.json` : "results.json"), JSON.stringify({ results, limits: "Mounted real components; deferred Action and Next navigation ports isolated. Calendar trigger invokes the browser API; calendar selection is delivered through native input/change events. Separate verifier proves actual Actions/SQL. No authenticated HTTP, full page, live DB or production claim." }, null, 2));
}
