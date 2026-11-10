"use client";

import {
  ModuleEditorField,
  ModuleEditorFieldGrid,
  ModuleEditorSection,
  ModuleEditorVisibilityAlignRow,
} from "../ModuleEditorPresentation";

import { useId, useState } from "react";

import AdminRichTextEditor from "../../AdminRichTextEditor";
import { ADMIN_FORM_STACK_CLASS_NAME,
  AdminFormGrid,
  AdminCard,
  AdminFormControlHeader,
  AdminFormField,
  AdminFormListboxSelect,
  AdminFormSwitch,
  AdminLinkField,
  AdminTextFormatControls,
} from "../../ui";
import { AdminModuleSectionHeader, AdminModuleTabIcon } from "../../ui/AdminModuleTabs";
import { linkDefaultFromContainer } from "../../../../lib/admin/links/link-defaults";
import { fieldClassName } from "../../../../lib/page-blocks/admin-utils";
import {
  ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME,
  ADMIN_PREMIUM_HEADER_CHARCOAL_SURFACE_CLASS_NAME,
  adminFormFieldClassName,
  adminFormHintClassName,
  adminFormLabelClassName,
} from "../../../../lib/admin/admin-ui-styles";
import {
  resolvePageBlockTextFormat,
  type HomeProjectsModuleConfig,
} from "../../../../lib/page-blocks/configs";

type HomeProjectsPlacementEditorProps = {
  config: HomeProjectsModuleConfig;
  section?: "all" | "text" | "projects" | "cta";
};

type ButtonAlignment = "right" | "center" | "left";

function VisibilityToggle({
  name,
  label,
  defaultChecked,
}: {
  name: string;
  label: string;
  defaultChecked: boolean;
}) {
  return (
    <AdminCard presentation="field" className="self-start">
      <AdminFormSwitch
        name={name}
        label={<AdminFormControlHeader presentation="compact-inline" title={label} icon={<AdminModuleTabIcon name="settings" />} />}
        value="true"
        defaultChecked={defaultChecked}
        embedded
        embeddedLayout="inline"
      />
    </AdminCard>
  );
}

function AlignmentChoice({
  name,
  label,
  defaultValue,
}: {
  name: string;
  label: string;
  defaultValue: ButtonAlignment;
}) {
  const [alignment, setAlignment] = useState<ButtonAlignment>(defaultValue);
  return (
    <AdminCard presentation="field" className="flex flex-wrap items-center justify-between gap-2 self-start">
      <AdminFormControlHeader presentation="compact-inline" title={label} icon={<AdminModuleTabIcon name="settings" />} />
      <input type="hidden" name={name} value={alignment} />
      <AdminTextFormatControls
        ariaLabel={label}
        alignmentAriaLabel={label}
        alignment={alignment}
        onAlignmentChange={(next) => setAlignment(next as ButtonAlignment)}
        embedded
        density="compact"
      />
    </AdminCard>
  );
}

/** Home projects section copy — project cards load from Supabase projects table. */
export default function HomeProjectsPlacementEditor({
  config,
  section = "all",
}: HomeProjectsPlacementEditorProps) {
  const limitHintId = useId();
  const buttonAlignment =
    config.footerCta?.alignment === "right" ||
    config.footerCta?.alignment === "left"
      ? config.footerCta.alignment
      : "center";
  const cardCtaAlignment =
    config.cardCtaAlignment === "center" || config.cardCtaAlignment === "left"
      ? config.cardCtaAlignment
      : "right";
  const eyebrowFormat = resolvePageBlockTextFormat(config, "eyebrow", {
    bold: true,
  });
  const titleFormat = resolvePageBlockTextFormat(config, "title", {
    bold: true,
  });
  const introFormat = resolvePageBlockTextFormat(config, "intro");

  return (
    <div className={ADMIN_FORM_STACK_CLASS_NAME}>
      {section === "all" || section === "projects" ? (
        <AdminFormGrid columns={2}>
          <AdminCard presentation="field" className="self-start space-y-2">
            <AdminFormField
              labelClassName={adminFormLabelClassName({ layout: "inline-compact-control" })}
              label={<AdminFormControlHeader presentation="compact-inline" title="عدد المشاريع المعروضة" icon={<AdminModuleTabIcon name="section" />} />}
            >
              <input
                name="projects_limit"
                type="number"
                min={1}
                defaultValue={config.projectsLimit ?? ""}
                aria-describedby={limitHintId}
                dir="ltr"
                className={adminFormFieldClassName(ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME, "compact")}
              />
            </AdminFormField>
            <p id={limitHintId} className={adminFormHintClassName()}>
              مثال: 1، 3، 4، 6، 10 — اتركه فارغًا لعرض كل المشاريع
            </p>
          </AdminCard>
          <VisibilityToggle
            name="show_project_location"
            label="إظهار موقع المشروع داخل البطاقات"
            defaultChecked={config.showProjectLocation !== false}
          />
          <AdminCard presentation="field" className="self-start">
            <AdminFormField
              labelClassName={adminFormLabelClassName()}
              className="flex-wrap justify-between data-[admin-form-field]:flex-row items-center gap-x-3"
              label={<AdminFormControlHeader presentation="compact-inline" title="نص زر الكارت" icon={<AdminModuleTabIcon name="publish" />} />}
            >
              <input
                name="card_cta_label"
                defaultValue={config.cardCtaLabel ?? "استكشف المشروع"}
                required
                className={adminFormFieldClassName("field-sizing-content min-w-20", "compact")}
              />
            </AdminFormField>
          </AdminCard>
          <AlignmentChoice
            name="card_cta_alignment"
            label="محاذاة زر الكارت"
            defaultValue={cardCtaAlignment}
          />
        </AdminFormGrid>
      ) : null}

      {section === "all" || section === "text" ? (
      <div className="space-y-4">
        <p className={adminFormHintClassName({ textInset: true })}>
          اترك أي حقل نصي فارغًا لاستخدام النص الافتراضي الحالي على الموقع.
        </p>

        <ModuleEditorFieldGrid presentation="plain">
          <ModuleEditorField nature="short-text" span={6}>
            <ModuleEditorVisibilityAlignRow
              cardPresentation="field"
              label="النص التمهيدي"
              icon={<AdminModuleTabIcon name="content" />}
              showName="show_eyebrow"
              boldName="eyebrow_bold"
              alignmentName="eyebrow_alignment"
              showDefault={eyebrowFormat.visible}
              boldDefault={eyebrowFormat.bold}
              alignmentDefault={eyebrowFormat.alignment}
            >
              <input
                name="eyebrow"
                aria-label="النص التمهيدي"
                defaultValue={config.eyebrow ?? ""}
                className={fieldClassName()}
              />
            </ModuleEditorVisibilityAlignRow>
          </ModuleEditorField>
          <ModuleEditorField nature="short-text" span={6}>
            <ModuleEditorVisibilityAlignRow
              cardPresentation="field"
              label="العنوان"
              icon={<AdminModuleTabIcon name="content" />}
              showName="show_title"
              boldName="title_bold"
              alignmentName="title_alignment"
              showDefault={titleFormat.visible}
              boldDefault={titleFormat.bold}
              alignmentDefault={titleFormat.alignment}
            >
              <input
                name="title"
                aria-label="العنوان"
                defaultValue={config.title ?? ""}
                className={fieldClassName()}
              />
            </ModuleEditorVisibilityAlignRow>
          </ModuleEditorField>
          <ModuleEditorField nature="long-content" span={12}>
            <ModuleEditorVisibilityAlignRow
              cardPresentation="field"
              label="النص التعريفي"
              icon={<AdminModuleTabIcon name="content" />}
              showName="show_intro"
              boldName="intro_bold"
              alignmentName="intro_alignment"
              showDefault={introFormat.visible}
              boldDefault={introFormat.bold}
              alignmentDefault={introFormat.alignment}
            >
              <AdminRichTextEditor
                name="intro"
                label="النص التعريفي"
                defaultValue={config.intro ?? ""}
                toolbarMode="none"
                minHeight={72}
              />
            </ModuleEditorVisibilityAlignRow>
          </ModuleEditorField>
        </ModuleEditorFieldGrid>

      </div>
      ) : null}

      {section === "all" || section === "cta" ? (
        <ModuleEditorFieldGrid presentation="plain" className="items-stretch">
          <ModuleEditorField nature="link" span={4}>
            <div data-premium-cta-panel="data" className="h-full">
              <ModuleEditorSection presentation="panel" header={<AdminModuleSectionHeader id="home-projects-cta-data" sectionHeading="بيانات الزر" sectionDescription="أدخل نص الزر ورابطه." icon="publish" sectionHeaderPresentation="premium" sectionHeaderClassName={ADMIN_PREMIUM_HEADER_CHARCOAL_SURFACE_CLASS_NAME} />} className="flex h-full flex-col gap-3">
                <AdminFormGrid columns={1}>
                  <AdminCard presentation="field">
                    <AdminFormField label="نص الزر">
                      <input
                        name="footer_cta_label"
                        defaultValue={config.footerCta?.label ?? ""}
                        className={fieldClassName()}
                      />
                    </AdminFormField>
                  </AdminCard>
                  <AdminCard presentation="premium" className="p-3">
                    <AdminLinkField
                      prefix="footer_cta"
                      label="رابط الزر"
                      chooseLinkLabel="اختيار الرابط"
                      clearLinkLabel="مسح الرابط"
                      presentation="inline"
                      actionPresentation="bare"
                      defaultValue={linkDefaultFromContainer(
                        config.footerCta as Record<string, unknown>,
                      )}
                    />
                  </AdminCard>
                </AdminFormGrid>
              </ModuleEditorSection>
            </div>
          </ModuleEditorField>
          <ModuleEditorField nature="standard" span={8}>
            <div data-premium-cta-panel="appearance" className="h-full">
              <ModuleEditorSection presentation="panel" header={<AdminModuleSectionHeader id="home-projects-cta-appearance" sectionHeading="مظهر وسلوك الزر" sectionDescription="خصص ظهور الزر وطريقة فتح رابطه ومحاذاته في الصفحة." icon="publish" sectionHeaderPresentation="premium" sectionHeaderClassName={ADMIN_PREMIUM_HEADER_CHARCOAL_SURFACE_CLASS_NAME} />} className="flex h-full flex-col gap-3">
                <AdminFormGrid columns={2}>
                  <div data-premium-cta-control="visibility" className="min-w-0">
                    <VisibilityToggle
                      name="show_footer_cta"
                      label="إظهار زر أسفل السكشن"
                      defaultChecked={config.showFooterCta !== false}
                    />
                  </div>
                  <div data-premium-cta-control="target" className="min-w-0">
                    <AdminCard presentation="field">
                      <AdminFormListboxSelect
                        name="footer_cta_open_target"
                        label={<AdminFormControlHeader presentation="compact-inline" title="فتح الرابط" description="حدد كيف يتم فتح الرابط." icon={<AdminModuleTabIcon name="publish" />} />}
                        layout="inline"
                        controlSize="compact"
                        labelClassName={adminFormLabelClassName()}
                        defaultValue={
                          config.footerCta?.target === "_blank" ? "_blank" : "_self"
                        }
                        options={[
                          { value: "_self", label: "نفس النافذة" },
                          { value: "_blank", label: "نافذة جديدة" },
                        ]}
                        sizing="full"
                      />
                    </AdminCard>
                  </div>
                  <div data-premium-cta-control="alignment" className="min-w-0">
                    <AlignmentChoice
                      name="footer_cta_alignment"
                      label="محاذاة الزر"
                      defaultValue={buttonAlignment}
                    />
                  </div>
                </AdminFormGrid>
              </ModuleEditorSection>
            </div>
          </ModuleEditorField>
        </ModuleEditorFieldGrid>
      ) : null}
    </div>
  );
}
