"use client";

import { useSearchParams } from "next/navigation";
import AdminFormRuntime from "../ui/AdminFormRuntime";

import { ADMIN_FORM_STACK_CLASS_NAME, AdminFormListboxSelect, AdminLinkField } from "../ui";
import { AdminModuleTabIcon } from "../ui/AdminModuleTabs";
import {
  ModuleEditorField,
  ModuleEditorFieldGrid,
  ModuleEditorHeader,
  ModuleEditorIdentitySection,
  ModuleEditorPagesTab,
  ModuleEditorSaveArea,
  ModuleEditorTabs,
  ModuleEditorVisibilityAlignRow,
} from "./ModuleEditorPresentation";
import { BlockEditorSaveFeedback } from "./BlockEditorContextHeader";
import AdminCardsItemsField from "./editors/AdminCardsItemsField";
import { fieldClassName } from "../../../lib/page-blocks/admin-utils";
import { adminFormLabelClassName } from "../../../lib/admin/admin-ui-styles";
import { linkDefaultFromContainer } from "../../../lib/admin/links/link-defaults";
import {
  resolvePageBlockTextFormat,
  type CardsBlockConfig,
  type CardsBlockItem,
} from "../../../lib/page-blocks/configs";
import type { ModuleAssignmentContext } from "../../../lib/page-blocks/module-assignments-query";
import { MODULE_EDITOR_TERMINOLOGY } from "../../../lib/page-blocks/module-editor-presentation-contract";

type CardsModuleEditClientProps = {
  block: {
    id: number;
    name: string;
    slug: string;
    variant: string;
    style_preset: string | null;
    status: string;
    updated_at?: string;
  };
  config: CardsBlockConfig;
  assignmentContext: ModuleAssignmentContext;
  saved?: boolean;
  updateAction: (formData: FormData) => void | Promise<void>;
};

function renderCardHref(item: CardsBlockItem, index: number) {
  return (
    <AdminLinkField
      prefix={`item_${index}`}
      label="الرابط (اختياري)"
      defaultValue={linkDefaultFromContainer(item as Record<string, unknown>)}
      showAnchor
      presentation="inline"
      actionPresentation="bare"
      controlSize="compact"
      anchorLayout="inline"
    />
  );
}

export default function CardsModuleEditClient({
  block,
  config,
  assignmentContext,
  saved,
  updateAction,
}: CardsModuleEditClientProps) {
  const searchParams = useSearchParams();
  const eyebrowFormat = resolvePageBlockTextFormat(config, "eyebrow");
  const titleFormat = resolvePageBlockTextFormat(config, "title", { bold: true });
  const descriptionFormat = resolvePageBlockTextFormat(config, "description");
  return (
    <div className={`${ADMIN_FORM_STACK_CLASS_NAME} pb-10`} dir="rtl">
      <ModuleEditorHeader
        moduleKind="cards"
        entityName={block.name}
        backHref="/admin/pages-blocks/blocks/cards"
        backLabel="الرجوع لبلوكات الكروت"
        status={block.status}
        saved={saved}
      />

      <AdminFormRuntime key={block.id} savedRevision={block.updated_at} mode="edit" entityKey={`block-template-cards:${block.id}`} redirectAction={updateAction}>
          <input type="hidden" name="id" value={block.id} />
          <input type="hidden" name="slug" value={block.slug} />
          <input type="hidden" name="variant" value={block.variant ?? "glass"} />
          <input type="hidden" name="style_preset" value={block.style_preset ?? "premium-dark"} />

          <div className={`min-w-0 ${ADMIN_FORM_STACK_CLASS_NAME}`}>
            <ModuleEditorIdentitySection
              name={block.name}
              status={block.status}
              inputClassName={fieldClassName()}
              fieldRows="inline"
            />

            <ModuleEditorTabs
              moduleKind="cards"
              initialTabId={searchParams.get("tab") === "presentation" ? "cards" : undefined}
              activePanelContext={<BlockEditorSaveFeedback backHref="/admin/pages-blocks/blocks/cards" entityKey={`block-template-cards:${block.id}`} savedRevision={block.updated_at} saved={saved} />}
              tabs={[
                {
                  id: "content",
                  content: (
                    <ModuleEditorFieldGrid presentation="plain">
                      <ModuleEditorField nature="short-text" span={6}>
                        <ModuleEditorVisibilityAlignRow
                          icon={<AdminModuleTabIcon name="content" />}
                          label={MODULE_EDITOR_TERMINOLOGY.eyebrow.labelAr}
                          showName="show_eyebrow"
                          boldName="eyebrow_bold"
                          alignmentName="eyebrow_alignment"
                          showDefault={eyebrowFormat.visible}
                          boldDefault={eyebrowFormat.bold}
                          alignmentDefault={eyebrowFormat.alignment}
                        >
                          <input aria-label={MODULE_EDITOR_TERMINOLOGY.eyebrow.labelAr} name="eyebrow" defaultValue={config.eyebrow ?? ""} className={fieldClassName()} />
                        </ModuleEditorVisibilityAlignRow>
                      </ModuleEditorField>
                      <ModuleEditorField nature="short-text" span={6}>
                        <ModuleEditorVisibilityAlignRow
                          icon={<AdminModuleTabIcon name="content" />}
                          label={MODULE_EDITOR_TERMINOLOGY.sectionTitle.labelAr}
                          showName="show_title"
                          boldName="title_bold"
                          alignmentName="title_alignment"
                          showDefault={titleFormat.visible}
                          boldDefault={titleFormat.bold}
                          alignmentDefault={titleFormat.alignment}
                        >
                          <input aria-label={MODULE_EDITOR_TERMINOLOGY.sectionTitle.labelAr} name="title" defaultValue={config.title ?? ""} className={fieldClassName()} />
                        </ModuleEditorVisibilityAlignRow>
                      </ModuleEditorField>
                      <ModuleEditorField nature="long-content" span={12}>
                        <ModuleEditorVisibilityAlignRow
                          icon={<AdminModuleTabIcon name="content" />}
                          label={MODULE_EDITOR_TERMINOLOGY.shortDescription.labelAr}
                          showName="show_description"
                          boldName="description_bold"
                          alignmentName="description_alignment"
                          showDefault={descriptionFormat.visible}
                          boldDefault={descriptionFormat.bold}
                          alignmentDefault={descriptionFormat.alignment}
                        >
                          <textarea
                            name="description"
                            aria-label={MODULE_EDITOR_TERMINOLOGY.shortDescription.labelAr}
                            defaultValue={config.description ?? ""}
                            rows={2}
                            className={fieldClassName("h-[72px] resize-none overflow-hidden leading-6", "default")}
                          />
                        </ModuleEditorVisibilityAlignRow>
                      </ModuleEditorField>
                    </ModuleEditorFieldGrid>
                  ),
                },
                {
                  id: "cards",
                  contentSurface: "neutral",
                  content: (
                    <AdminCardsItemsField
                      items={config.items ?? []}
                      minItems={1}
                      showIcon
                      renderHref={renderCardHref}
                      toolbarActions={
                        <AdminFormListboxSelect
                          name="columns"
                          label="عدد الأعمدة"
                          labelClassName={adminFormLabelClassName()}
                          layout="inline"
                          controlSize="compact"
                          inlineControlWidth="intrinsic"
                          defaultValue={String(config.columns ?? 3)}
                          options={[
                            { value: "2", label: "2" },
                            { value: "3", label: "3" },
                            { value: "4", label: "4" },
                          ]}
                          sizing="content"
                        />
                      }
                    />
                  ),
                },
                {
                  id: "pages",
                  sectionHeaderPresentation: "control",
                  content: (
                    <ModuleEditorPagesTab
                      moduleName={block.name}
                      assignmentContext={assignmentContext}
                    />
                  ),
                },
              ]}
            />

            <ModuleEditorSaveArea />
          </div>
      </AdminFormRuntime>
    </div>
  );
}
