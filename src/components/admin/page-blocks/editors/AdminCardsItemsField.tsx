"use client";

import { useState, type ReactNode } from "react";

import { PlusIcon, TrashIcon } from "../../AdminRowActions";
import AdminActionButton from "../../ui/AdminActionButton";
import { AdminFormField } from "../../ui/AdminForm";
import { AdminFormGrid, useOptionalAdminFormRuntime } from "../../ui/AdminFormRuntime";
import { AdminModuleTabIcon } from "../../ui/AdminModuleTabs";

import { fieldClassName } from "../../../../lib/page-blocks/admin-utils";
import type { CardsBlockItem } from "../../../../lib/page-blocks/configs";
import {
  ModuleEditorRepeaterCard,
  ModuleEditorRepeaterGrid,
  ModuleEditorSection,
} from "../ModuleEditorPresentation";
import { MODULE_EDITOR_TERMINOLOGY } from "../../../../lib/page-blocks/module-editor-presentation-contract";

type AdminCardsItemsFieldProps = {
  items: CardsBlockItem[];
  label?: string;
  toolbarActions?: ReactNode;

  minItems?: number;
  maxItems?: number;
  showIcon?: boolean;
  renderHref?: (item: CardsBlockItem, index: number) => ReactNode;
};

type CardsEditorItem = CardsBlockItem & { clientKey: string };

function padItems(items: CardsBlockItem[], minItems: number): CardsEditorItem[] {
  const padded = items.map((item, index) => ({ ...item, clientKey: `saved-card-${index}` }));
  while (padded.length < minItems) {
    padded.push({ clientKey: `empty-card-${padded.length}` });
  }
  return padded;
}

export default function AdminCardsItemsField({
  items,
  label = "البطاقات",
  toolbarActions,

  minItems = 1,
  maxItems = 12,
  showIcon = true,
  renderHref,
}: AdminCardsItemsFieldProps) {
  const formRuntime = useOptionalAdminFormRuntime();
  const [rows, setRows] = useState<CardsEditorItem[]>(() =>
    padItems(items, minItems).slice(0, maxItems),
  );

  function updateItem(index: number, patch: Partial<CardsBlockItem>) {
    setRows((current) => current.map((item, itemIndex) =>
      itemIndex === index ? { ...item, ...patch } : item,
    ));
  }

  function moveItem(index: number, direction: -1 | 1) {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= rows.length) return;
    setRows((current) => {
      const next = [...current];
      [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
      return next;
    });
    formRuntime?.notifyProjectionChange();
  }

  function removeItem(index: number) {
    if (rows.length <= minItems) return;
    setRows((current) => current.filter((_, itemIndex) => itemIndex !== index));
    formRuntime?.notifyProjectionChange();
  }

  function addItem() {
    if (rows.length >= maxItems) return;
    setRows((current) => [
      ...current,
      { clientKey: `new-card-${Date.now()}-${current.length}` },
    ]);
    formRuntime?.notifyProjectionChange();
  }
  const addButton = (
    <AdminActionButton variant="gold" onClick={addItem} disabled={rows.length >= maxItems}>
      <PlusIcon className="size-5" />
      إضافة بطاقة
    </AdminActionButton>
  );
  const grid = (
      <ModuleEditorRepeaterGrid columns={3}>
        {rows.map((item, index) => (
          <ModuleEditorRepeaterCard
            key={item.clientKey}
            stretch={false}
            icon={<AdminModuleTabIcon name="section" />}
            title={`بطاقة ${index + 1}`}
            actions={(
              <>
                <AdminActionButton size="icon" onClick={() => moveItem(index, -1)} disabled={index === 0} aria-label={`تحريك البطاقة ${index + 1} لأعلى`}>↑</AdminActionButton>
                <AdminActionButton size="icon" onClick={() => moveItem(index, 1)} disabled={index === rows.length - 1} aria-label={`تحريك البطاقة ${index + 1} لأسفل`}>↓</AdminActionButton>
                <AdminActionButton size="icon" variant="danger" onClick={() => removeItem(index)} disabled={rows.length <= minItems} aria-label={`حذف البطاقة ${index + 1}`}><TrashIcon className="size-5" /></AdminActionButton>
              </>
            )}
          >
            <div className="space-y-3">
              <AdminFormGrid columns={1} fieldRows="aligned">
              {showIcon ? (
                <AdminFormField presentation="panel" inlineControlWidth="fill" label={MODULE_EDITOR_TERMINOLOGY.eyebrow.labelAr}>
                  <input name={`item_${index}_icon`} value={item.icon ?? ""} onChange={(event) => updateItem(index, { icon: event.target.value })} className={fieldClassName()} />
                </AdminFormField>
              ) : null}
              <AdminFormField presentation="panel" inlineControlWidth="fill" label="العنوان">
                <input name={`item_${index}_title`} value={item.title ?? ""} onChange={(event) => updateItem(index, { title: event.target.value })} className={fieldClassName()} />
              </AdminFormField>
              </AdminFormGrid>
              <AdminFormField presentation="panel" label={MODULE_EDITOR_TERMINOLOGY.shortDescription.labelAr}>
                <textarea name={`item_${index}_body`} value={item.body ?? ""} onChange={(event) => updateItem(index, { body: event.target.value })} rows={2} className={fieldClassName("resize-y leading-7", "default")} />
              </AdminFormField>
              {renderHref ? (
                <div>{renderHref(item, index)}</div>
              ) : null}
            </div>
          </ModuleEditorRepeaterCard>
        ))}
      </ModuleEditorRepeaterGrid>
  );

  return (
    <ModuleEditorSection presentation="panel" title={label} actions={<>{toolbarActions}{addButton}</>}>
      {grid}
    </ModuleEditorSection>
  );
}
