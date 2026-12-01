"use client";

import {
  ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME,
  adminFormFieldClassName,
  adminFormLabelClassName,
  adminFormTextareaClassName,
} from "../../../../lib/admin/admin-ui-styles";
import HeroVisibilityAlignRow from "../../../../app/admin/pages-blocks/blocks/hero/[id]/HeroVisibilityAlignRow";
import {
  PROJECTS_HUB_HERO_PROJECT_TYPES,
  type ProjectsHubHeroModuleConfig,
} from "../../../../lib/page-blocks/projects-hub-config";
import { ADMIN_FORM_STACK_CLASS_NAME, AdminCard, AdminFormControlHeader, AdminFormField, AdminFormGrid, AdminFormListboxSelect } from "../../ui";
import { AdminModuleTabIcon } from "../../ui/AdminModuleTabs";
import {
  ModuleEditorField,
  ModuleEditorFieldGrid,
  ModuleEditorSection,
} from "../ModuleEditorPresentation";

export default function ProjectsHubHeroModuleEditor({
  config,
}: {
  config: ProjectsHubHeroModuleConfig;
}) {
  return (
    <div className={ADMIN_FORM_STACK_CLASS_NAME}>
      <input type="hidden" name="selection_mode" value="domain_projects" />

      <AdminFormGrid columns={1}>
        <ModuleEditorFieldGrid presentation="plain" columnWidths={["content", "content", "content"]}>
          <ModuleEditorField nature="standard" span={4}>
            <AdminCard presentation="field" className="self-start" sizing="content">
              <AdminFormListboxSelect
                presentation="panel"
                name="project_type"
                label={<AdminFormControlHeader title="نوع المشروعات" icon={<AdminModuleTabIcon name="section" />} presentation="compact-inline" />}
                labelClassName={adminFormLabelClassName()}
                defaultValue={config.projectType}
                layout="inline"
                inlineControlWidth="intrinsic"
                fieldSizing="content"
                controlSize="compact"
                sizing="content"
                options={PROJECTS_HUB_HERO_PROJECT_TYPES.map((type) => ({
                  value: type,
                  label:
                    type === "residential"
                      ? "سكنية"
                      : type === "commercial"
                        ? "تجارية"
                        : "سكنية وتجارية",
                }))}
              />
            </AdminCard>
          </ModuleEditorField>

          <ModuleEditorField
            nature="technical"
            span={4}
          >
            <AdminCard presentation="field" className="self-start" sizing="content">
              <AdminFormField
                layout="inline-compact-control"
                label={<AdminFormControlHeader title="الحد الأقصى للشرائح" icon={<AdminModuleTabIcon name="overview" />} presentation="compact-inline" />}
                labelClassName={adminFormLabelClassName()}
              >
                <input
                  name="limit"
                  type="number"
                  min={1}
                  max={12}
                  defaultValue={config.limit}
                  dir="ltr"
                  className={adminFormFieldClassName(ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME, "compact")}
                />
              </AdminFormField>
            </AdminCard>
          </ModuleEditorField>

          <ModuleEditorField
            nature="technical"
            span={4}
          >
            <AdminCard presentation="field" className="self-start" sizing="content">
              <AdminFormField
                layout="inline-compact-control"
                label={<AdminFormControlHeader title="التشغيل التلقائي (مللي ثانية)" icon={<AdminModuleTabIcon name="settings" />} presentation="compact-inline" />}
                labelClassName={adminFormLabelClassName()}
              >
                <input
                  name="autoplay_ms"
                  type="number"
                  min={1000}
                  max={60000}
                  step={500}
                  defaultValue={config.autoplayMs}
                  dir="ltr"
                  className={adminFormFieldClassName(ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME, "compact")}
                />
              </AdminFormField>
            </AdminCard>
          </ModuleEditorField>
        </ModuleEditorFieldGrid>
        <AdminCard presentation="field" className="self-start">
          <AdminFormField label="رسالة عدم وجود مشروعات">
            <textarea
              name="empty_state"
              defaultValue={config.emptyState ?? ""}
              rows={3}
              placeholder="اتركه فارغًا لعدم عرض رسالة"
              className={adminFormTextareaClassName("resize-y leading-7")}
            />
          </AdminFormField>
        </AdminCard>
      </AdminFormGrid>

      <ModuleEditorSection presentation="panel" title="ظهور محتوى الهيرو">

        <AdminFormGrid columns={2}>
          <HeroVisibilityAlignRow
            icon={<AdminModuleTabIcon name="content" />}
            label="موقع المشروع"
            alignmentName="eyebrow_alignment"
            showName="show_eyebrow"
            boldName="eyebrow_bold"
            alignmentDefault={config.eyebrowAlignment}
            showDefault={config.showEyebrow}
            boldDefault={config.eyebrowBold}
          />
          <HeroVisibilityAlignRow
            icon={<AdminModuleTabIcon name="content" />}
            label="الاسم الإنجليزي"
            alignmentName="title_alignment"
            showName="show_title"
            boldName="title_bold"
            alignmentDefault={config.titleAlignment}
            showDefault={config.showTitle}
            boldDefault={config.titleBold}
          />
          <HeroVisibilityAlignRow
            icon={<AdminModuleTabIcon name="content" />}
            label="الاسم العربي"
            alignmentName="subtitle_alignment"
            showName="show_subtitle"
            boldName="subtitle_bold"
            alignmentDefault={config.subtitleAlignment}
            showDefault={config.showSubtitle}
            boldDefault={config.subtitleBold}
          />
          <HeroVisibilityAlignRow
            icon={<AdminModuleTabIcon name="content" />}
            label="وصف المشروع"
            alignmentName="description_alignment"
            showName="show_description"
            alignmentDefault={config.descriptionAlignment}
            showDefault={config.showDescription}
          />
        </AdminFormGrid>

        <input type="hidden" name="show_highlight" value="false" />
        <input type="hidden" name="highlight_bold" value="false" />
        <input type="hidden" name="highlight_alignment" value="right" />
      </ModuleEditorSection>
    </div>
  );
}
