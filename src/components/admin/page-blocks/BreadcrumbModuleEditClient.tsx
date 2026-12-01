"use client";

import AdminFormRuntime from "../ui/AdminFormRuntime";
import { BlockEditorSaveFeedback } from "./BlockEditorContextHeader";

import { ADMIN_FORM_STACK_CLASS_NAME, AdminFormField, AdminFormGrid, AdminFormListboxSelect, AdminFormSwitch } from "../ui";
import {
  ModuleEditorHeader,
  ModuleEditorIdentitySection,
  ModuleEditorPagesTab,
  ModuleEditorSaveArea,
  ModuleEditorSection,
  ModuleEditorTabs,
} from "./ModuleEditorPresentation";
import BreadcrumbManualItemsField from "./editors/BreadcrumbManualItemsField";
import { fieldClassName } from "../../../lib/page-blocks/admin-utils";
import { adminFormLabelClassName } from "../../../lib/admin/admin-ui-styles";
import type { BreadcrumbBlockConfig } from "../../../lib/page-blocks/configs";
import type { ModuleAssignmentContext } from "../../../lib/page-blocks/module-assignments-query";

type BreadcrumbModuleEditClientProps = {
  block: {
    id: number;
    name: string;
    description: string | null;
    style_preset: string | null;
    status: string;
    updated_at?: string;
  };
  config: BreadcrumbBlockConfig;
  assignmentContext: ModuleAssignmentContext;
  saved?: boolean;
  updateAction: (formData: FormData) => void | Promise<void>;
};

export default function BreadcrumbModuleEditClient({
  block,
  config,
  assignmentContext,
  saved,
  updateAction,
}: BreadcrumbModuleEditClientProps) {
  return (
    <div className={`${ADMIN_FORM_STACK_CLASS_NAME} pb-10`} dir="rtl">
      <ModuleEditorHeader
        moduleKind="breadcrumb"
        entityName={block.name}
        backHref="/admin/pages-blocks/blocks/breadcrumb"
        backLabel="الرجوع لكل موديولات مسار التنقل"
        status={block.status}
        saved={saved}
      />

      <AdminFormRuntime key={block.id} savedRevision={block.updated_at} mode="edit" entityKey={`block-template-breadcrumb:${block.id}`} redirectAction={updateAction} noValidate={false}>
          <input type="hidden" name="id" value={block.id} />
          <input type="hidden" name="description" value={block.description ?? ""} />
          <input type="hidden" name="style_preset" value={block.style_preset ?? "premium-dark"} />

          <div className={`min-w-0 ${ADMIN_FORM_STACK_CLASS_NAME}`}>
            <ModuleEditorIdentitySection
              name={block.name}
              status={block.status}
              inputClassName={fieldClassName()}
            />

            <ModuleEditorTabs
              moduleKind="breadcrumb"
              activePanelContext={<BlockEditorSaveFeedback backHref="/admin/pages-blocks/blocks/breadcrumb" entityKey={`block-template-breadcrumb:${block.id}`} savedRevision={block.updated_at} saved={saved} />}
              tabs={[
                {
                  id: "content",
                  content: (
                    <div className={ADMIN_FORM_STACK_CLASS_NAME}>
                      <ModuleEditorSection surface="neutral">
                      <AdminFormGrid columns={3} presentation="aligned-fields" fieldContainers>
                          <AdminFormListboxSelect
                            layout="inline"
                            name="source"
                            label="مصدر الرابط"
                            labelClassName={adminFormLabelClassName()}
                            presentation="panel"
                            defaultValue={config.source ?? "navigation"}
                            options={[
                              { value: "navigation", label: "من قائمة التنقل (تلقائي)" },
                              { value: "manual", label: "يدوي" },
                            ]}
                            sizing="content"
                            inlineControlWidth="intrinsic"
                            controlSize="compact"
                          />
                          <AdminFormField layout="inline" presentation="panel" label="تسمية الرابط (اختياري)">
                            <input
                              name="current_label_override"
                              defaultValue={config.currentLabelOverride ?? ""}
                              placeholder="يستبدل آخر عنصر في المسار"
                              className={fieldClassName()}
                            />
                          </AdminFormField>
                            <AdminFormSwitch
                              embeddedLayout="inline"
                              name="show_home"
                              label="إظهار الرئيسية"
                              labelTextInset
                              value="true"
                              defaultChecked={config.showHome !== false}
                              embedded
                            />
                      </AdminFormGrid>
                      </ModuleEditorSection>
                      <BreadcrumbManualItemsField items={config.manualItems ?? []} />
                    </div>
                  ),
                },
                {
                  id: "pages",
                  sectionHeaderPresentation: "control",
                  content: <ModuleEditorPagesTab moduleName={block.name} assignmentContext={assignmentContext} />,
                },
              ]}
            />

            <ModuleEditorSaveArea />
          </div>
      </AdminFormRuntime>
    </div>
  );
}
