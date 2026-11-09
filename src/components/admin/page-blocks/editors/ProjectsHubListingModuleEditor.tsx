"use client";

import {
  ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME,
  adminFormFieldClassName,
  adminFormLabelClassName,
} from "../../../../lib/admin/admin-ui-styles";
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
import { AdminModuleSectionHeader, AdminModuleTabIcon } from "../../ui/AdminModuleTabs";

import { fieldClassName } from "../../../../lib/page-blocks/admin-utils";
import { resolvePageBlockTextFormat } from "../../../../lib/page-blocks/configs";
import {
  PROJECTS_HUB_FILTER_IDS,
  PROJECTS_HUB_VIEW_MODES,
  type ProjectsHubListingModuleConfig,
} from "../../../../lib/page-blocks/projects-hub-config";

type ProjectsHubListingModuleEditorProps = {
  config: ProjectsHubListingModuleConfig;
  section?: "all" | "content" | "filters" | "cards" | "presentation";
};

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

export default function ProjectsHubListingModuleEditor({
  config,
  section = "all",
}: ProjectsHubListingModuleEditorProps) {
  const eyebrowFormat = resolvePageBlockTextFormat(config, "eyebrow");
  const titleFormat = resolvePageBlockTextFormat(config, "title", {
    bold: true,
  });
  return (
    <div className={ADMIN_FORM_STACK_CLASS_NAME}>
      {section === "all" ? <input type="hidden" name="config_schema" value="projects-hub-listing" /> : null}
      {section === "all" || section === "presentation" ? (
      <input
        type="hidden"
        name="sort"
        value={config.sort || "homepage_order"}
      />
      ) : null}

      {section === "all" || section === "content" ? <>
        <ModuleEditorFieldGrid presentation="plain">
          <ModuleEditorField nature="short-text" span={6}>
            <ModuleEditorVisibilityAlignRow
              cardPresentation="field"
              label="النص التمهيدي"
              icon={<AdminModuleTabIcon name="content" />}
              showName="show_eyebrow"
              boldName="eyebrow_bold"
              alignmentName="eyebrow_alignment"
              showDefault={
                config.showEyebrow !== false && eyebrowFormat.visible
              }
              boldDefault={eyebrowFormat.bold}
              alignmentDefault={eyebrowFormat.alignment}
            >
              <input
                name="eyebrow"
                aria-label="النص التمهيدي"
                defaultValue={config.eyebrow}
                className={fieldClassName()}
                dir="ltr"
              />
            </ModuleEditorVisibilityAlignRow>
          </ModuleEditorField>
          <ModuleEditorField nature="short-text" span={6}>
            <ModuleEditorVisibilityAlignRow
              cardPresentation="field"
              label="عنوان القسم"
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
                aria-label="عنوان القسم"
                defaultValue={config.title}
                className={fieldClassName()}
              />
            </ModuleEditorVisibilityAlignRow>
          </ModuleEditorField>
        </ModuleEditorFieldGrid>
      </> : null}

      {section === "all" || section === "filters" ? (
        <>
          <ModuleEditorSection id="projects-listing-filters" presentation="panel" title="فلاتر المشروعات">
            <AdminFormGrid columns={3}>
              <VisibilityToggle
                name="show_filter_bar"
                label="إظهار شريط الفلاتر"
                defaultChecked={config.showFilterBar !== false}
              />
              <AdminCard presentation="field" className="self-start">
                <AdminFormListboxSelect
                  name="default_filter"
                  layout="inline"
                  sizing="full"
                  controlSize="compact"
                  labelClassName={adminFormLabelClassName()}
                  label={<AdminFormControlHeader title="الفلتر الافتراضي" presentation="compact-inline" icon={<AdminModuleTabIcon name="section" />} />}
                  defaultValue={config.defaultFilter}
                  options={PROJECTS_HUB_FILTER_IDS.map((filter) => ({
                    value: filter,
                    label:
                      filter === "all"
                        ? "كل المشروعات"
                        : filter === "residential"
                          ? "سكني"
                          : "تجاري",
                  }))}
                />
              </AdminCard>
            </AdminFormGrid>
          </ModuleEditorSection>
          <ModuleEditorSection
            id="projects-listing-visible-filters"
            presentation="panel"
            header={<AdminModuleSectionHeader id="projects-listing-visible-filters" sectionHeading="الفلاتر الظاهرة" icon="section" sectionHeaderPresentation="premium" />}
          >
            <AdminFormGrid columns={3}>
              {PROJECTS_HUB_FILTER_IDS.map((filter) => (
                <AdminCard key={filter} presentation="field" className="self-start">
                  <AdminFormSwitch
                    name="visible_filters"
                    label={<AdminFormControlHeader presentation="compact-inline" icon={<AdminModuleTabIcon name="section" />} title={
                      filter === "all"
                        ? "كل المشروعات"
                        : filter === "residential"
                          ? "سكني"
                          : "تجاري"
                    } />}
                    value={filter}
                    defaultChecked={config.visibleFilters.includes(filter)}
                    embedded
                    embeddedLayout="inline"
                  />
                </AdminCard>
              ))}
            </AdminFormGrid>
          </ModuleEditorSection>
        </>
      ) : null}

      {section === "all" || section === "cards" ? (
      <ModuleEditorSection presentation="panel" title="البيانات الظاهرة داخل بطاقة المشروع">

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
            label="إظهار زر استكشف المشروع"
            defaultChecked={config.showExploreButton !== false}
          />
        </AdminFormGrid>
      </ModuleEditorSection>
      ) : null}

      {section === "all" || section === "presentation" ? (
        <>
          <ModuleEditorSection id="projects-listing-presentation" presentation="panel" title="إعدادات عرض القائمة">
            <AdminFormGrid columns={3}>
              <AdminCard presentation="field" className="self-start">
                <AdminFormField
                  labelClassName={adminFormLabelClassName({ layout: "inline-compact-control" })}
                  label={<AdminFormControlHeader title="عدد المشروعات في الصفحة" presentation="compact-inline" icon={<AdminModuleTabIcon name="overview" />} />}
                >
                  <input
                    name="page_size"
                    type="number"
                    min={1}
                    max={48}
                    defaultValue={config.pageSize}
                    dir="ltr"
                    className={adminFormFieldClassName(ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME, "compact")}
                  />
                </AdminFormField>
              </AdminCard>
              <AdminCard presentation="field" className="self-start">
                <AdminFormListboxSelect
                  name="default_view"
                  layout="inline"
                  sizing="full"
                  controlSize="compact"
                  labelClassName={adminFormLabelClassName()}
                  label={<AdminFormControlHeader title="وضع العرض الافتراضي" presentation="compact-inline" icon={<AdminModuleTabIcon name="settings" />} />}
                  defaultValue={config.defaultView}
                  options={PROJECTS_HUB_VIEW_MODES.map((mode) => ({
                    value: mode,
                    label: mode === "list" ? "قائمة" : "بطاقات",
                  }))}
                />
              </AdminCard>
            </AdminFormGrid>
          </ModuleEditorSection>
          <ModuleEditorSection
            id="projects-listing-interface"
            presentation="panel"
            header={<AdminModuleSectionHeader id="projects-listing-interface" sectionHeading="خيارات واجهة القائمة" icon="settings" sectionHeaderPresentation="premium" />}
          >
            <AdminFormGrid columns={3}>
              <VisibilityToggle
                name="show_view_toggle"
                label="إظهار زر تغيير طريقة العرض"
                defaultChecked={config.showViewToggle !== false}
              />
              <VisibilityToggle
                name="show_pagination"
                label="إظهار ترقيم الصفحات"
                defaultChecked={config.showPagination !== false}
              />
              <VisibilityToggle
                name="show_project_count"
                label="إظهار عدد المشروعات"
                defaultChecked={config.showProjectCount !== false}
              />
            </AdminFormGrid>
          </ModuleEditorSection>
        </>
      ) : null}
    </div>
  );
}
