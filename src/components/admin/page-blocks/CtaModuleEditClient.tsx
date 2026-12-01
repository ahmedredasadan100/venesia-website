"use client";

import AdminFormRuntime from "../ui/AdminFormRuntime";

import AdminMediaImageField from "../media/AdminMediaImageField";
import { ADMIN_FORM_STACK_CLASS_NAME, AdminCard, AdminFormField, AdminFormGrid, AdminFormListboxSelect, AdminLinkField } from "../ui";
import { AdminModuleTabIcon } from "../ui/AdminModuleTabs";
import {
  ModuleEditorHeader,
  ModuleEditorIdentitySection,
  ModuleEditorPagesTab,
  ModuleEditorField,
  ModuleEditorFieldGrid,
  ModuleEditorSaveArea,
  ModuleEditorSection,
  ModuleEditorTabs,
  ModuleEditorVisibilityAlignRow,
} from "./ModuleEditorPresentation";
import { BlockEditorSaveFeedback } from "./BlockEditorContextHeader";
import { linkDefaultFromContainer } from "../../../lib/admin/links/link-defaults";
import { fieldClassName } from "../../../lib/page-blocks/admin-utils";
import { adminFormLabelClassName } from "../../../lib/admin/admin-ui-styles";
import {
  resolvePageBlockTextFormat,
  type CtaBlockConfig,
  type PageBlockFormattableTextField,
} from "../../../lib/page-blocks/configs";
import type { ModuleAssignmentContext } from "../../../lib/page-blocks/module-assignments-query";
import { MODULE_EDITOR_TERMINOLOGY } from "../../../lib/page-blocks/module-editor-presentation-contract";

type CtaModuleEditClientProps = {
  block: {
    id: number;
    name: string;
    slug: string;
    variant: string;
    style_preset: string | null;
    status: string;
    updated_at?: string;
  };
  config: CtaBlockConfig;
  assignmentContext: ModuleAssignmentContext;
  saved?: boolean;
  updateAction: (formData: FormData) => void | Promise<void>;
};

export default function CtaModuleEditClient({
  block,
  config,
  assignmentContext,
  saved,
  updateAction,
}: CtaModuleEditClientProps) {
  const format = (field: PageBlockFormattableTextField, bold = false) =>
    resolvePageBlockTextFormat(config, field, { bold });
  return (
    <div className={`${ADMIN_FORM_STACK_CLASS_NAME} pb-10`} dir="rtl">
      <ModuleEditorHeader
        moduleKind="cta"
        entityName={block.name}
        backHref="/admin/pages-blocks/blocks/cta"
        backLabel="الرجوع لبلوكات الدعوة للإجراء"
        status={block.status}
        saved={saved}
      />

      <AdminFormRuntime key={block.id} savedRevision={block.updated_at} mode="edit" entityKey={`block-template-cta:${block.id}`} redirectAction={updateAction}>
          <input type="hidden" name="id" value={block.id} />
          <input type="hidden" name="slug" value={block.slug} />
          <input type="hidden" name="variant" value={block.variant ?? "band"} />
          <input type="hidden" name="style_preset" value={block.style_preset ?? "premium-dark"} />

          <div className={`min-w-0 ${ADMIN_FORM_STACK_CLASS_NAME}`}>
            <ModuleEditorIdentitySection
              name={block.name}
              status={block.status}
              inputClassName={fieldClassName()}
              fieldRows="inline"
            />

            <ModuleEditorTabs
              moduleKind="cta"
              activePanelContext={<BlockEditorSaveFeedback backHref="/admin/pages-blocks/blocks/cta" entityKey={`block-template-cta:${block.id}`} savedRevision={block.updated_at} saved={saved} />}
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
                          showDefault={format("eyebrow", true).visible}
                          boldDefault={format("eyebrow", true).bold}
                          alignmentDefault={format("eyebrow", true).alignment}
                        >
                          <input
                            name="eyebrow"
                            defaultValue={config.eyebrow ?? ""}
                            aria-label={MODULE_EDITOR_TERMINOLOGY.eyebrow.labelAr}
                            className={fieldClassName()}
                          />
                        </ModuleEditorVisibilityAlignRow>
                      </ModuleEditorField>
                      <ModuleEditorField nature="short-text" span={6}>
                        <ModuleEditorVisibilityAlignRow
                          icon={<AdminModuleTabIcon name="content" />}
                          label="العنوان"
                          showName="show_title"
                          boldName="title_bold"
                          alignmentName="title_alignment"
                          showDefault={format("title", true).visible}
                          boldDefault={format("title", true).bold}
                          alignmentDefault={format("title", true).alignment}
                        >
                          <input
                            name="title"
                            defaultValue={config.title ?? ""}
                            aria-label="العنوان"
                            className={fieldClassName()}
                          />
                        </ModuleEditorVisibilityAlignRow>
                      </ModuleEditorField>
                      <ModuleEditorField nature="short-text" span={6}>
                        <ModuleEditorVisibilityAlignRow
                          icon={<AdminModuleTabIcon name="content" />}
                          label={MODULE_EDITOR_TERMINOLOGY.shortDescription.labelAr}
                          showName="show_description"
                          boldName="description_bold"
                          alignmentName="description_alignment"
                          showDefault={format("description").visible}
                          boldDefault={format("description").bold}
                          alignmentDefault={format("description").alignment}
                        >
                          <input
                            name="description"
                            defaultValue={config.description ?? ""}
                            aria-label={MODULE_EDITOR_TERMINOLOGY.shortDescription.labelAr}
                            className={fieldClassName()}
                          />
                        </ModuleEditorVisibilityAlignRow>
                      </ModuleEditorField>
                      <ModuleEditorField nature="short-text" span={6}>
                        <ModuleEditorVisibilityAlignRow
                          icon={<AdminModuleTabIcon name="content" />}
                          label="النص المميز"
                          showName="show_highlight"
                          boldName="highlight_bold"
                          alignmentName="highlight_alignment"
                          showDefault={format("highlight", true).visible}
                          boldDefault={format("highlight", true).bold}
                          alignmentDefault={format("highlight", true).alignment}
                        >
                          <input
                            name="highlight"
                            defaultValue={config.highlight ?? ""}
                            aria-label="النص المميز"
                            className={fieldClassName()}
                          />
                        </ModuleEditorVisibilityAlignRow>
                      </ModuleEditorField>
                    </ModuleEditorFieldGrid>
                  ),
                },
                {
                  id: "images",
                  content: (
                    <AdminFormGrid columns={1}>
                      <AdminCard presentation="premium" className="p-3">
                        <AdminMediaImageField
                          name="background_image"
                          label="صورة الخلفية"
                          defaultValue={config.backgroundImage ?? ""}
                          variant="card"
                          showLabel={false}
                          showGuidance={false}
                        />
                      </AdminCard>
                    </AdminFormGrid>
                  ),
                },
                {
                  id: "cta",
                  content: (
                    <ModuleEditorVisibilityAlignRow
                      label="تنسيق الأزرار"
                      icon={<AdminModuleTabIcon name="section" />}
                      showName="show_cta"
                      boldName="cta_bold"
                      alignmentName="cta_alignment"
                      showDefault={format("cta").visible}
                      preserveUnsetBold
                      boldDefault={config.ctaBold}
                      alignmentDefault={format("cta").alignment}
                    >
                      <AdminFormGrid columns={2}>
                        <ModuleEditorSection title="الزر الأساسي" className="h-full">
                          <AdminFormGrid columns={1} presentation="aligned-fields" fieldContainers>
                            <AdminFormField layout="inline" inlineControlWidth="fill" label={null}>
                              <input
                                name="primary_cta_label"
                                defaultValue={config.primaryCta?.label ?? ""}
                                aria-label={MODULE_EDITOR_TERMINOLOGY.primaryButtonText.labelAr}
                                placeholder={MODULE_EDITOR_TERMINOLOGY.primaryButtonText.labelAr}
                                className={fieldClassName("min-w-0")}
                              />
                            </AdminFormField>
                            <AdminLinkField
                              prefix="primary_cta"
                              label={MODULE_EDITOR_TERMINOLOGY.primaryButtonLink.labelAr}
                              defaultValue={linkDefaultFromContainer(config.primaryCta as Record<string, unknown>)}
                              showAnchor
                              presentation="inline"
                              controlSize="compact"
                              anchorLayout="inline"
                              actionPresentation="bare"
                              clearLinkLabel="مسح"
                            />
                          </AdminFormGrid>
                          </ModuleEditorSection>
                          <ModuleEditorSection title="الزر الثانوي" className="h-full">
                            <AdminFormGrid columns={1} presentation="aligned-fields" fieldContainers>
                              <AdminFormField layout="inline" inlineControlWidth="fill" label={null}>
                                <input
                                  name="secondary_cta_label"
                                  defaultValue={config.secondaryCta?.label ?? ""}
                                  aria-label={MODULE_EDITOR_TERMINOLOGY.secondaryButtonText.labelAr}
                                  placeholder={MODULE_EDITOR_TERMINOLOGY.secondaryButtonText.labelAr}
                                  className={fieldClassName("min-w-0")}
                                />
                              </AdminFormField>
                              <AdminLinkField
                                prefix="secondary_cta"
                                label={MODULE_EDITOR_TERMINOLOGY.secondaryButtonLink.labelAr}
                                defaultValue={linkDefaultFromContainer(config.secondaryCta as Record<string, unknown>)}
                                showAnchor
                                presentation="inline"
                                controlSize="compact"
                                anchorLayout="inline"
                                actionPresentation="bare"
                                clearLinkLabel="مسح"
                              />
                            </AdminFormGrid>
                          </ModuleEditorSection>
                      </AdminFormGrid>
                    </ModuleEditorVisibilityAlignRow>
                  ),
                },
                {
                  id: "presentation",
                  content: (
                    <AdminFormGrid columns={2}>
                      <AdminCard presentation="field" sizing="content">
                        <AdminFormListboxSelect layout="inline" presentation="panel"
                          name="background_style"
                          label="نمط الخلفية"
                          labelClassName={adminFormLabelClassName()}
                          defaultValue={config.backgroundStyle ?? "dark"}
                          options={[
                            { value: "dark", label: "داكن" },
                            { value: "gold", label: "ذهبي" },
                            { value: "gradient", label: "متدرّج" },
                          ]}
                          sizing="content"
                          inlineControlWidth="intrinsic"
                          fieldSizing="content"
                          controlSize="compact"
                        />
                      </AdminCard>
                    </AdminFormGrid>
                  ),
                },
                {
                  id: "pages",
                  content: (
                    <ModuleEditorPagesTab
                      moduleName={block.name}
                      assignmentContext={assignmentContext}
                      showUsageBanner={false}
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
