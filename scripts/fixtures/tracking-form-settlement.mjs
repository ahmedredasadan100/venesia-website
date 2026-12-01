import assert from "node:assert/strict";
import path from "node:path";

function trackingDateField(form, name) {
  const input = form.locator(`input[name="${name}"]`);
  const control = input.locator("..");
  return { input, editor: control.locator("[data-admin-date-editor]"), trigger: control.locator("[data-admin-date-trigger]") };
}

async function assertDateValue({ input, editor }, display, storage) {
  assert.equal(await editor.inputValue(), display);
  assert.equal(await input.inputValue(), storage);
}

function storedTrackingRow(submitted) {
  return {
    ...submitted,
    id: 3,
    is_visible: submitted.is_visible === "on",
    start_date: submitted.start_date || null,
    completion_date: submitted.completion_date || null,
  };
}

async function captureTrackingDateWrite(page, form, fields) {
  await form.locator('button[type="submit"]').click();
  await page.waitForFunction(() => window.calls === 1);
  for (const { input, editor, trigger } of fields) {
    assert.equal(await input.isDisabled(), true);
    assert.equal(await editor.isDisabled(), true);
    assert.equal(await trigger.isDisabled(), true);
  }
  await form.locator('button[type="submit"]').evaluate(button => button.click());
  assert.equal(await page.evaluate(() => window.calls), 1, "Pending input must not allow a repeated submit");
  const submitted = await page.evaluate(() => Object.fromEntries(window.payloads[0]));
  await page.evaluate(() => window.finish());
  await page.waitForFunction(() => window.proofClosed === 1);
  assert.equal(await page.evaluate(() => window.calls), 1);
  return submitted;
}

export async function verifyTrackingDateJourney(page, { kind, width, out }) {
  const item = kind === "tracking-date-item";
  const dialog = page.getByRole("dialog");
  const form = dialog.locator("form");
  await form.waitFor();
  assert.equal(await form.getAttribute("id"), item ? "tracking-item-create" : "tracking-stage-create");
  const entity = item ? "item" : "stage";
  const names = item ? ["start_date", "completion_date"] : ["start_date"];
  const fields = names.map(name => trackingDateField(form, name));
  await fields[0].editor.fill("26/02/202");
  await page.waitForFunction(() => document.querySelector("form").dataset.adminFormDirty === "true");
  await fields[0].editor.clear();
  await page.waitForFunction(() => document.querySelector("form").dataset.adminFormDirty === "false");
  await assertDateValue(fields[0], "", "");
  await form.locator('input[name="name"]').fill("Tracking date proof");
  const dates = [];
  for (const [index, name] of names.entries()) {
    const { input, editor, trigger } = fields[index];
    assert.equal(await input.getAttribute("data-admin-date-picker"), "");
    assert.equal(await input.getAttribute("type"), "date");
    assert.equal(await editor.getAttribute("name"), null, "Display date must not be submitted in FormData");
    await assertDateValue(fields[index], "", "");
    const measured = await editor.evaluate(element => {
      const box = element.getBoundingClientRect(), style = getComputedStyle(element);
      const field = element.closest("[data-admin-form-field]");
      const label = field.querySelector("[data-admin-form-label-text]").getBoundingClientRect();
      const grid = getComputedStyle(element.closest("[data-admin-form-grid]")), gap = grid.columnGap;
      const trigger = field.querySelector("[data-admin-date-trigger]").getBoundingClientRect();
      return { x: box.x, y: box.y, gridDirection: grid.direction, labelled: element.labels.length === 1,
        trigger: { width: trigger.width, height: trigger.height },
        presentation: { width: Math.round(box.width), height: Math.round(box.height), labelGap: Math.round(box.top - label.bottom),
          type: element.type, direction: style.direction, padding: [style.paddingInlineStart, style.paddingInlineEnd],
          borderRadius: style.borderRadius, appearance: style.appearance, colorScheme: style.colorScheme, gap } };
    });
    assert.equal(measured.presentation.type, "text");
    assert.equal(measured.gridDirection, "rtl");
    assert.equal(measured.labelled, true);
    assert.equal(measured.presentation.height, 44);
    assert.ok(measured.trigger.width > 0 && measured.trigger.height > 0, "Calendar button must be rendered");
    await editor.pressSequentially("26/02/2026");
    await assertDateValue(fields[index], "26/02/2026", "2026-02-26");
    for (const invalid of ["29/02/2026", "31/04/2026", "26/02/202"]) {
      await editor.fill(invalid);
      await form.locator('button[type="submit"]').click();
      assert.equal(await editor.evaluate(element => element.validity.valid), false, `Must reject ${invalid}`);
      assert.equal(await editor.evaluate(element => document.activeElement === element), true, "Rejected date returns focus to the visible editor");
      assert.equal(await page.evaluate(() => window.calls), 0, "Invalid date must not reach the Action");
    }
    await editor.fill("29/02/2024");
    await assertDateValue(fields[index], "29/02/2024", "2024-02-29");
    await editor.fill("30/04/2026");
    await assertDateValue(fields[index], "30/04/2026", "2026-04-30");
    await editor.clear();
    await assertDateValue(fields[index], "", "");
    assert.equal(await editor.evaluate(element => element.validity.valid), true);
    await page.evaluate(() => { window.openNativePicker = false; });
    await editor.press("Alt+ArrowDown");
    assert.equal(await input.evaluate(node => window.pickerCalls.filter(target => target === node).length), 1, "Keyboard shortcut must target the native calendar");
    await page.evaluate(() => { window.openNativePicker = true; });
    await trigger.click();
    const pickerCalls = await input.evaluate(node => window.pickerCalls.filter(target => target === node).length);
    assert.equal(pickerCalls, 2, "Visible calendar trigger must call showPicker on its own native date input");
    assert.equal(await input.evaluate(node => window.nativePickerReturns.filter(target => target === node).length), 1, "Browser calendar API must complete without fallback");
    await page.keyboard.press("Escape");
    await input.evaluate(node => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(node, "2026-11-08");
      node.dispatchEvent(new Event("input", { bubbles: true }));
      node.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await assertDateValue(fields[index], "08/11/2026", "2026-11-08");
    await editor.clear();
    await assertDateValue(fields[index], "", "");
    dates.push({ name, pickerCalls, ...measured });
  }
  await fields[0].editor.pressSequentially("26/02/2026");
  await dialog.screenshot({ path: path.join(out, kind + "-" + width + ".png") });
  const submitted = await captureTrackingDateWrite(page, form, fields);
  assert.equal(submitted.start_date, "2026-02-26");
  assert.equal(submitted.project_id, "1");
  assert.equal(submitted.name, "Tracking date proof");
  if (item) {
    assert.equal(submitted.stage_id, "2");
    assert.equal(submitted.status, "not_started");
    assert.equal(submitted.completion_date, "");
  }
  await page.evaluate(({ kind, row }) => window.mount(kind, row), { kind, row: storedTrackingRow(submitted) });
  await form.waitFor();
  assert.equal(await form.getAttribute("id"), `tracking-${entity}-edit`);
  await assertDateValue(fields[0], "26/02/2026", "2026-02-26");
  if (item) await assertDateValue(fields[1], "", "");
  await fields[0].editor.fill("08/11/2026");
  await assertDateValue(fields[0], "08/11/2026", "2026-11-08");
  await form.evaluate(node => node.reset());
  await assertDateValue(fields[0], "26/02/2026", "2026-02-26");
  await fields[0].editor.fill("08/11/2026");
  await assertDateValue(fields[0], "08/11/2026", "2026-11-08");
  if (item) {
    await form.getByRole("combobox", { name: "الحالة" }).click();
    await page.getByRole("option", { name: "مكتمل", exact: true }).click();
    await fields[1].editor.fill("30/11/2026");
  }
  await dialog.screenshot({ path: path.join(out, kind + "-edit-" + width + ".png") });
  const edited = await captureTrackingDateWrite(page, form, fields);
  assert.equal(edited.start_date, "2026-11-08");
  assert.equal(edited[`${entity}_id`], "3");
  if (item) {
    assert.equal(edited.status, "completed");
    assert.equal(edited.completion_date, "2026-11-30");
  }
  await page.evaluate(({ kind, row }) => window.mount(kind, row), { kind, row: storedTrackingRow(edited) });
  await form.waitFor();
  await assertDateValue(fields[0], "08/11/2026", "2026-11-08");
  if (item) await assertDateValue(fields[1], "30/11/2026", "2026-11-30");
  return { dates, submitted, edited, reloaded: await fields[0].editor.inputValue() };
}

// The Action and list transport are isolated; the Form, cache helper, modal,
// QueryClient and active query observer are the production owners.
export const TRACKING_FORM_SETTLEMENT_ENTRY = String.raw`
import { useQuery as useSettlementQuery } from '@tanstack/react-query';
import { TrackingUpdateFormModal } from '@src/components/admin/projects/tracking/TrackingForms';
import { PROJECT_TRACKING_ENTITY_KEYS, trackingUpdatesQueryContract } from '@src/lib/admin/projects/tracking-contract';
import { normalizeAdminEntityListQuery } from '@src/lib/admin/entity-list/data-engine/contracts';
import { adminEntityListQueryKeys } from '@src/lib/admin/entity-list/data-engine/query-keys';
import { invalidateAdminEntityListCaches } from '@src/lib/admin/entity-list/data-engine/instant-mutation-cache';
const settlementKey = adminEntityListQueryKeys.query(PROJECT_TRACKING_ENTITY_KEYS.updates,
  normalizeAdminEntityListQuery(trackingUpdatesQueryContract, new URLSearchParams('project_id=1&item_id=2')));
const oldUpdate = {id:3,item_id:2,title:'Old title',body:'Old body',occurred_at:'2026-09-17T00:00:00Z',publication_status:'draft',published_at:null,created_at:'2026-09-17',updated_at:'2026-09-17',media:[]};
const freshUpdate = {...oldUpdate,title:'Saved title',body:'Saved body',occurred_at:'2026-09-05T00:00:00Z',media:[
  {id:4,client_key:'00000000-0000-4000-8000-000000000004',update_id:3,media_kind:'image',public_url:'/images/venesia-5.png',poster_url:null,title:null,sort_order:0},
  {id:5,client_key:'00000000-0000-4000-8000-000000000005',update_id:3,media_kind:'video',public_url:'https://www.youtube.com/watch?v=QA-saved',poster_url:'/images/venesia-5.png',title:'Saved video',sort_order:1}
]};
function TrackingSettlementFixture({client}) {
  const [editing,setEditing] = useState(oldUpdate);
  const request = useSettlementQuery({queryKey:settlementKey,initialData:{rows:[oldUpdate]},staleTime:Infinity,retry:false,
    queryFn:()=>{window.refetches++;return new Promise((resolve,reject)=>{window.finishRefetch=()=>resolve({rows:[freshUpdate]});window.failRefetch=()=>reject(new Error('Isolated list transport failure'));});}});
  window.markStaleOnly=()=>invalidateAdminEntityListCaches(client,[PROJECT_TRACKING_ENTITY_KEYS.updates]);
  window.activeObservers=()=>client.getQueryCache().find({queryKey:settlementKey,exact:true}).getObserversCount();
  window.cacheRow=()=>client.getQueryData(settlementKey).rows[0];
  return <><button data-settlement-edit disabled={Boolean(editing)} onClick={()=>setEditing(request.data.rows[0])}>Edit latest update</button>
    <TrackingUpdateFormModal open={Boolean(editing)} update={editing??undefined} projectId={1} itemId={2}
      onClose={()=>{window.proofClosed++;window.rowAtClose=client.getQueryData(settlementKey).rows[0];setEditing(null);}}/>
  </>;
}
`;

export async function verifyTrackingFormSettlement(page, { rejectRefetch }) {
  await page.locator('input[name="title"]').waitFor();
  assert.equal(await page.evaluate(() => window.activeObservers()), 1);
  await page.evaluate(() => window.markStaleOnly());
  assert.equal(await page.evaluate(() => window.refetches), 0, "Default invalidation marks stale without refetching active queries");
  await page.locator('input[name="title"]').fill("Saved title");
  await page.locator('textarea[name="body"]').fill("Saved body");
  await page.locator('button[type="submit"]').click();
  await page.waitForFunction(() => window.calls === 1);
  await page.evaluate(() => window.finish());
  await page.waitForFunction(() => window.refetches === 1);
  assert.equal(await page.getByRole("dialog").count(), 1, "Committed write must keep its modal while active list is stale");
  assert.equal(await page.evaluate(() => window.proofClosed), 0);
  assert.equal(await page.locator('input[name="title"]').isDisabled(), true);
  assert.equal(await page.locator('button[type="submit"]').isDisabled(), true);
  assert.equal(await page.locator('[data-settlement-edit]').isDisabled(), true);
  await page.locator('button[type="submit"]').evaluate(element => element.click());
  assert.equal(await page.evaluate(() => window.calls), 1, "Settlement cannot replay a committed Action");
  if (rejectRefetch) {
    await page.evaluate(() => window.failRefetch());
    await page.waitForFunction(() => window.proofClosed === 1);
    assert.equal(await page.getByRole("dialog").count(), 0);
    assert.equal(await page.locator('[data-admin-feedback-entry]').count(), 1);
    assert.ok((await page.locator('[data-admin-feedback-entry]').innerText()).includes("لا يلزم تكرار الحفظ"));
    assert.equal(await page.evaluate(() => window.rowAtClose.title), "Old title");
  } else {
    await page.evaluate(() => window.finishRefetch());
    await page.locator('[data-settlement-edit]').click();
    await page.locator('input[name="title"]').waitFor();
    assert.equal(await page.locator('input[name="update_id"]').inputValue(), "3");
    assert.equal(await page.locator('input[name="title"]').inputValue(), "Saved title");
    assert.equal(await page.locator('textarea[name="body"]').inputValue(), "Saved body");
    const occurredOn = trackingDateField(page.locator("form"), "occurred_on");
    assert.equal(await occurredOn.input.inputValue(), "2026-09-05");
    assert.equal(await occurredOn.editor.inputValue(), "05/09/2026");
    assert.equal(await page.locator('input[name="image_urls"]').inputValue(), "/images/venesia-5.png");
    const videos = JSON.parse(await page.locator('input[name="videos_json"]').inputValue());
    assert.equal(videos.length, 1);
    assert.equal(videos[0].url, "https://www.youtube.com/watch?v=QA-saved");
    assert.equal(videos[0].poster_url, "/images/venesia-5.png");
    assert.equal(await page.evaluate(() => window.rowAtClose.title), "Saved title");
  }
  assert.equal(await page.evaluate(() => window.calls), 1);
  assert.equal(await page.evaluate(() => window.refetches), 1);
  assert.equal(await page.evaluate(() => window.proofClosed), 1);
  return { claims: ["actual active QueryClient observer and shared Form invalidation", "default none leaves active query unfetched", "active mode blocks close/edit/duplicate submit until list settles", rejectRefetch ? "failed refetch preserves committed warning without Action replay" : "immediate reopen uses same ID with current body/date/image/video"], refetches: 1, actionCalls: 1 };
}
