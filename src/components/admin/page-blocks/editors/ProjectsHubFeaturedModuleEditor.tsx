"use client";

import {
  ModuleEditorField,
  ModuleEditorFieldGrid,
  ModuleEditorSection,
  ModuleEditorVisibilityAlignRow,
} from "../ModuleEditorPresentation";

import { ADMIN_FORM_STACK_CLASS_NAME,
  AdminCard,
  AdminFormControlHeader,
  AdminFormField,
  AdminFormGrid,
  AdminFormListboxSelect,
  AdminFormSwitch,
} from "../../ui";
import { AdminModuleTabIcon } from "../../ui/AdminModuleTabs";
import {
  ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME,
  adminFormFieldClassName,
  adminFormLabelClassName,
} from "../../../../lib/admin/admin-ui-styles";
import { fieldClassName } from "../../../../lib/page-blocks/admin-utils";
import { resolvePageBlockTextFormat } from "../../../../lib/page-blocks/configs";
import {
  PROJECTS_HUB_FEATURED_SELECTION_MODES,
  type ProjectsHubFeaturedModuleConfig,
} from "../../../../lib/page-blocks/projects-hub-config";

type ProjectsHubFeaturedModuleEditorProps = {
  config: ProjectsHubFeaturedModuleConfig;
  section?: "all" | "content" | "cards" | "presentation";
};

const FEATURED_SELECTION_MODE_LABELS: Record<ProjectsHubFeaturedModuleConfig["selectionMode"], string> = {
  featured_flag: "Featured",
};

const FEATURED_SELECTION_MODE_OPTIONS = PROJECTS_HUB_FEATURED_SELECTION_MODES.map((value) => ({
  value,
  label: FEATURED_SELECTION_MODE_LABELS[value],
}));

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
      label={<AdminFormControlHeader title={label} presentation="compact-inline" icon={<AdminModuleTabIcon name="publish" />} />}
      value="true"
      defaultChecked={defaultChecked}
      embedded
      embeddedLayout="inline"
    />
    </AdminCard>
  );
}

export default function ProjectsHubFeaturedModuleEditor({
  config,
  section = "all",
}: ProjectsHubFeaturedModuleEditorProps) {
  const titleFormat = resolvePageBlockTextFormat(config, "title", {
    bold: true,
  });
  const subtitleFormat = resolvePageBlockTextFormat(config, "subtitle");
  return (
    <div className={ADMIN_FORM_STACK_CLASS_NAME}>
      {section === "all" ? <input type="hidden" name="config_schema" value="projects-hub-featured" /> : null}

      {section === "all" || section === "content" ? <>
        <ModuleEditorFieldGrid presentation="plain">
          <ModuleEditorField nature="short-text" span={6}>
            <ModuleEditorVisibilityAlignRow
              label="العنوان"
              icon={<AdminModuleTabIcon name="content" />}
              showName="show_title"
              boldName="title_bold"
              alignmentName="title_alignment"
              showDefault={config.showTitle !== false && titleFormat.visible}
              boldDefault={titleFormat.bold}
              alignmentDefault={titleFormat.alignment}
            >
              <input
                name="title"
                aria-label="العنوان"
                defaultValue={config.title}
                className={fieldClassName("min-w-0")}
              />
            </ModuleEditorVisibilityAlignRow>
          </ModuleEditorField>
          <ModuleEditorField nature="short-text" span={6}>
            <ModuleEditorVisibilityAlignRow
              label="العنوان الفرعي"
              icon={<AdminModuleTabIcon name="content" />}
              showName="show_subtitle"
              boldName="subtitle_bold"
              alignmentName="subtitle_alignment"
              showDefault={
                config.showSubtitle !== false && subtitleFormat.visible
              }
              boldDefault={subtitleFormat.bold}
              alignmentDefault={subtitleFormat.alignment}
            >
              <input
                name="subtitle"
                aria-label="العنوان الفرعي"
                defaultValue={config.subtitle}
                className={fieldClassName("min-w-0")}
              />
            </ModuleEditorVisibilityAlignRow>
          </ModuleEditorField>
        </ModuleEditorFieldGrid>
      </> : null}

      {section === "all" || section === "cards" ? (
      <ModuleEditorSection presentation="panel" title="البيانات الظاهرة داخل المشروع المميز">
        <AdminFormGrid columns={3}>
          <VisibilityToggle
            name="show_project_image"
            label="إظهار صورة المشروع"
            defaultChecked={config.showProjectImage !== false}
          />
          <VisibilityToggle
            name="show_project_code"
            label="إظهار كود المشروع"
            defaultChecked={config.showProjectCode !== false}
          />
          <VisibilityToggle
            name="show_project_name"
            label="إظهار اسم المشروع"
            defaultChecked={config.showProjectName !== false}
          />
          <VisibilityToggle
            name="show_project_description"
            label="إظهار وصف المشروع"
            defaultChecked={config.showProjectDescription !== false}
          />
          <VisibilityToggle
            name="show_project_type"
            label="إظهار نوع المشروع"
            defaultChecked={config.showProjectType !== false}
          />
          <VisibilityToggle
            name="show_project_location"
            label="إظهار الموقع"
            defaultChecked={config.showProjectLocation !== false}
          />
          <VisibilityToggle
            name="show_explore_button"
            label="إظهار زر استكشف التفاصيل"
            defaultChecked={config.showExploreButton !== false}
          />
        </AdminFormGrid>
      </ModuleEditorSection>
      ) : null}

      {section === "all" || section === "presentation" ? (
        <ModuleEditorSection presentation="panel" title="إعدادات عرض المشروعات المميزة">
          <AdminFormGrid columns={3}>
            <AdminCard presentation="field" className="self-start">
              <AdminFormListboxSelect
                name="selection_mode"
                controlSize="compact"
                label={<AdminFormControlHeader title="قاعدة الاختيار" presentation="compact-inline" icon={<AdminModuleTabIcon name="section" />} />}
                labelClassName={adminFormLabelClassName()}
                defaultValue={config.selectionMode}
                options={FEATURED_SELECTION_MODE_OPTIONS}
                layout="inline"
                sizing="full"
              />
            </AdminCard>
            <AdminCard presentation="field" className="self-start">
              <AdminFormField
                layout="inline-compact-control"
                labelClassName={adminFormLabelClassName()}
                label={<AdminFormControlHeader title="الحد الأقصى (اختياري)" presentation="compact-inline" icon={<AdminModuleTabIcon name="overview" />} />}
              >
                <input
                  name="limit"
                  type="number"
                  min={1}
                  max={48}
                  defaultValue={config.limit ?? ""}
                  dir="ltr"
                  className={adminFormFieldClassName(ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME, "compact")}
                />
              </AdminFormField>
            </AdminCard>
            <AdminCard presentation="field" className="self-start">
              <AdminFormField
                layout="inline-compact-control"
                labelClassName={adminFormLabelClassName()}
                label={<AdminFormControlHeader title="التشغيل التلقائي (مللي ثانية)" presentation="compact-inline" icon={<AdminModuleTabIcon name="settings" />} />}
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
            <VisibilityToggle
              name="show_slider_dots"
              label="إظهار مؤشر السلايد"
              defaultChecked={config.showSliderDots !== false}
            />
          </AdminFormGrid>
        </ModuleEditorSection>
      ) : null}
    </div>
  );
}
