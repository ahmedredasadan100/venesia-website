"use client";

import { useState } from "react";
import {
  CONTENT_TYPES,
  getContentTypeLabel,
  type ContentType,
} from "../../../../lib/admin/content/content-types";
import {
  ADMIN_FORM,
  ADMIN_PREMIUM_HEADER_CHARCOAL_SURFACE_CLASS_NAME,
  adminFormFieldClassName,
  adminFormLabelClassName,
  type AdminFormControlSize,
} from "../../../../lib/admin/admin-ui-styles";
import {
  SEARCH_PLATFORM_FILTERS,
  SEARCH_PLATFORM_PRESENTATIONS,
  SEARCH_PLATFORM_RESULT_LIMITS,
  type SearchPlatformConfig,
  type SearchPlatformFilter,
  type SearchPlatformPresentation,
} from "../../../../lib/page-blocks/search-platform-config";
import { ADMIN_FORM_STACK_CLASS_NAME,
  AdminCard,
  AdminActionButton,
  AdminCheckbox,
  AdminFormControlHeader,
  AdminFormField,
  AdminFormGrid,
  AdminFormListboxSelect,
} from "../../ui";
import { AdminModuleSectionHeader, AdminModuleTabIcon } from "../../ui/AdminModuleTabs";
import { useOptionalAdminFormRuntime } from "../../ui/AdminFormRuntime";
import AdminNotice from "../../AdminNotice";
import {
  ModuleEditorSection,
  ModuleEditorSectionHeading,
  ModuleEditorVisibilityAlignRow,
} from "../ModuleEditorPresentation";

const PRESENTATION_LABELS: Record<SearchPlatformPresentation, string> = {
  compact: "حقل بحث مدمج",
  "full-list": "صفحة نتائج — قائمة",
  "full-grid": "صفحة نتائج — شبكة",
};

const FILTER_LABELS: Record<SearchPlatformFilter, string> = {
  "content-type": "نوع المحتوى",
  category: "التصنيف",
  series: "السلسلة",
};

const HORIZONTAL_FIELD_FLOW_CLASS_NAME = "flex-wrap justify-between";
const PRESENTATION_FIELD_LAYOUT_CLASS_NAME = `${HORIZONTAL_FIELD_FLOW_CLASS_NAME} data-[admin-form-listbox-layout=inline]:flex`;

function TextField({
  label,
  name,
  defaultValue,
  hideLabel = false,
  horizontal = false,
  controlSize,
}: {
  label: string;
  name: string;
  defaultValue: string;
  hideLabel?: boolean;
  horizontal?: boolean;
  controlSize?: AdminFormControlSize;
}) {
  const layout = horizontal ? "field-sizing-content min-w-20" : "";
  const defaultHeight = controlSize === "compact" ? "" : "h-11";
  const input = (
    <input
      name={name}
      defaultValue={defaultValue}
      aria-label={hideLabel ? label : undefined}
      required
      className={adminFormFieldClassName(`${defaultHeight} ${layout}`.trim(), controlSize)}
    />
  );

  if (hideLabel) return input;

  return (
    <AdminCard presentation="field" className={horizontal ? "self-start" : "h-full"}>
      <AdminFormField
        labelClassName={adminFormLabelClassName()}
        className={horizontal ? `${HORIZONTAL_FIELD_FLOW_CLASS_NAME} data-[admin-form-field]:flex-row items-center gap-x-3` : undefined}
        label={
          <AdminFormControlHeader
            title={label}
            icon={<AdminModuleTabIcon name="content" />}
            presentation={horizontal ? "compact-inline" : "leading-icon"}
          />
        }
      >
        {input}
      </AdminFormField>
    </AdminCard>
  );
}

export default function SearchPlatformModuleEditor({
  config,
  section = "all",
  placeholderControlSize,
}: {
  config: SearchPlatformConfig;
  section?: "all" | "text" | "search" | "presentation";
  placeholderControlSize?: AdminFormControlSize;
}) {
  const formRuntime = useOptionalAdminFormRuntime();
  const [selectedContentTypes, setSelectedContentTypes] = useState<ContentType[]>(() => [...config.contentTypes]);
  const allContentTypesSelected = CONTENT_TYPES.every((contentType) => selectedContentTypes.includes(contentType));
  const hasContentTypes = selectedContentTypes.length > 0;

  function updateContentTypes(contentTypes: ContentType[]) {
    setSelectedContentTypes(contentTypes);
    formRuntime?.notifyProjectionChange();
  }

  return (
    <div className={ADMIN_FORM_STACK_CLASS_NAME}>
      {section === "all" || section === "text" ? (
        <div className={ADMIN_FORM_STACK_CLASS_NAME} data-search-interface-display-formatting="">
          {section === "all" ? (
            <ModuleEditorSectionHeading intent="domain">
              محتوى واجهة البحث
            </ModuleEditorSectionHeading>
          ) : null}
          <AdminFormGrid columns={3}>
            <ModuleEditorVisibilityAlignRow
              label="العنوان"
              icon={<AdminModuleTabIcon name="content" />}
              showName="show_search_title"
              boldName="search_title_bold"
              alignmentName="search_title_alignment"
              showDefault={config.interfaceDisplay.title.visible}
              boldDefault={config.interfaceDisplay.title.bold}
              alignmentDefault={config.interfaceDisplay.title.alignment}
              cardPresentation="field"
            >
              <TextField
                label="نص العنوان"
                name="title"
                defaultValue={config.title}
                hideLabel
              />
            </ModuleEditorVisibilityAlignRow>
            <ModuleEditorVisibilityAlignRow
              label="الوصف"
              icon={<AdminModuleTabIcon name="content" />}
              showName="show_search_description"
              boldName="search_description_bold"
              alignmentName="search_description_alignment"
              showDefault={config.interfaceDisplay.description.visible}
              boldDefault={config.interfaceDisplay.description.bold}
              alignmentDefault={config.interfaceDisplay.description.alignment}
              cardPresentation="field"
            >
              <TextField
                label="نص الوصف"
                name="description"
                defaultValue={config.description}
                hideLabel
              />
            </ModuleEditorVisibilityAlignRow>
            <ModuleEditorVisibilityAlignRow
              label="النص المساعد"
              icon={<AdminModuleTabIcon name="content" />}
              showName="show_search_help_text"
              boldName="search_help_text_bold"
              alignmentName="search_help_text_alignment"
              showDefault={config.interfaceDisplay.helpText.visible}
              boldDefault={config.interfaceDisplay.helpText.bold}
              alignmentDefault={config.interfaceDisplay.helpText.alignment}
              cardPresentation="field"
            >
              <TextField
                label="نص المساعدة"
                name="help_text"
                defaultValue={config.helpText}
                hideLabel
              />
            </ModuleEditorVisibilityAlignRow>
            <TextField
              label="النص داخل حقل البحث"
              name="placeholder"
              defaultValue={config.placeholder}
              horizontal
              controlSize={placeholderControlSize}
            />
            <ModuleEditorVisibilityAlignRow
              cardPresentation="field"
              label="أيقونة البحث"
              icon={<AdminModuleTabIcon name="seo" />}
              showName="show_search_action"
              controlMode="visibility-only"
              showDefault={config.interfaceDisplay.searchAction.visible}
            />
            <ModuleEditorVisibilityAlignRow
              cardPresentation="field"
              label="عنوان النتائج"
              icon={<AdminModuleTabIcon name="overview" />}
              showName="show_search_results_title"
              boldName="search_results_title_bold"
              alignmentName="search_results_title_alignment"
              showDefault={config.interfaceDisplay.resultsTitle.visible}
              boldDefault={config.interfaceDisplay.resultsTitle.bold}
              alignmentDefault={config.interfaceDisplay.resultsTitle.alignment}
            />
            <TextField
              label="عنوان حالة عدم وجود نتائج"
              name="empty_results_title"
              defaultValue={config.interfaceDisplay.emptyResults.title}
            />
            <TextField
              label="وصف حالة عدم وجود نتائج"
              name="empty_results_description"
              defaultValue={config.interfaceDisplay.emptyResults.description}
            />
          </AdminFormGrid>
        </div>
      ) : null}

      {section === "all" || section === "search" ? (
        <div className={ADMIN_FORM_STACK_CLASS_NAME}>
          {section === "all" ? (
            <ModuleEditorSectionHeading intent="settings">
              إعدادات البحث
            </ModuleEditorSectionHeading>
          ) : null}
          <input type="hidden" name="search_scope" value={allContentTypesSelected ? "all" : "selected"} />
            <fieldset className="min-w-0" aria-invalid={!hasContentTypes || undefined} aria-describedby={!hasContentTypes ? "search-content-types-error" : undefined}>
              <legend className="sr-only">أنواع المحتوى المشمولة في البحث</legend>
              <ModuleEditorSection presentation="panel" header={
                <AdminModuleSectionHeader
                  id="search-content-types"
                  sectionHeading="أنواع المحتوى المشمولة في البحث"
                  icon="content"
                  sectionHeaderPresentation="premium"
                  sectionHeaderClassName={ADMIN_PREMIUM_HEADER_CHARCOAL_SURFACE_CLASS_NAME}
                  sectionSummary={<>
                    <AdminActionButton onClick={() => updateContentTypes([...CONTENT_TYPES])} disabled={allContentTypesSelected}>
                      تحديد الكل
                    </AdminActionButton>
                    <AdminActionButton onClick={() => updateContentTypes([])} disabled={!hasContentTypes}>
                      إلغاء تحديد الكل
                    </AdminActionButton>
                  </>}
                />
              }>
                <div data-search-platform-option-group="content-types" className="space-y-3">
                  <AdminFormGrid columns={3}>
                    {CONTENT_TYPES.map((contentType) => (
                      <label key={contentType} className={ADMIN_FORM.checkboxRow}>
                        <AdminCheckbox
                          name="content_types"
                          value={contentType}
                          checked={selectedContentTypes.includes(contentType)}
                          onChange={(event) => updateContentTypes(event.target.checked
                            ? [...selectedContentTypes, contentType]
                            : selectedContentTypes.filter((selected) => selected !== contentType))}
                          label={getContentTypeLabel(contentType)}
                        />
                        <span className="min-w-0 flex-1">{getContentTypeLabel(contentType)}</span>
                      </label>
                    ))}
                  </AdminFormGrid>
                  {!hasContentTypes ? <div id="search-content-types-error">
                    <AdminNotice variant="danger" dismissible={false} message="اختر نوع محتوى واحدًا على الأقل للنطاق المحدد." />
                  </div> : null}
                </div>
              </ModuleEditorSection>
            </fieldset>
            <fieldset className="min-w-0">
              <legend className="sr-only">الفلاتر المتاحة للزائر</legend>
              <ModuleEditorSection presentation="panel" header={
                <AdminModuleSectionHeader
                  id="search-filters"
                  sectionHeading="الفلاتر المتاحة للزائر"
                  icon="settings"
                  sectionHeaderPresentation="premium"
                  sectionHeaderClassName={ADMIN_PREMIUM_HEADER_CHARCOAL_SURFACE_CLASS_NAME}
                />
              }>
                <div data-search-platform-option-group="filters" className="space-y-3">
                  <AdminFormGrid columns={3}>
                    {SEARCH_PLATFORM_FILTERS.map((filter) => (
                      <label key={filter} className={ADMIN_FORM.checkboxRow}>
                        <AdminCheckbox
                          name="search_filters"
                          value={filter}
                          defaultChecked={config.filters.includes(filter)}
                          label={FILTER_LABELS[filter]}
                        />
                        <span className="min-w-0 flex-1">{FILTER_LABELS[filter]}</span>
                      </label>
                    ))}
                  </AdminFormGrid>
                </div>
              </ModuleEditorSection>
            </fieldset>
        </div>
      ) : null}

      {section === "all" || section === "presentation" ? (
        <div className={ADMIN_FORM_STACK_CLASS_NAME}>
          {section === "all" ? (
            <ModuleEditorSectionHeading intent="settings">
              إعدادات العرض
            </ModuleEditorSectionHeading>
          ) : null}
          <AdminFormGrid columns={3}>
            <AdminCard presentation="field" className="self-start">
              <AdminFormListboxSelect
                name="result_limit"
                layout="inline"
                className={PRESENTATION_FIELD_LAYOUT_CLASS_NAME}
                controlSize="compact"
                labelClassName={adminFormLabelClassName()}
                label={
                  <AdminFormControlHeader
                    title="عدد النتائج في الصفحة"
                    icon={<AdminModuleTabIcon name="specifications" />}
                    presentation="compact-inline"
                  />
                }
                defaultValue={String(config.resultLimit)}
                options={SEARCH_PLATFORM_RESULT_LIMITS.map((limit) => ({
                  value: String(limit),
                  label: String(limit),
                }))}
                sizing="content"
              />
            </AdminCard>
            <AdminCard presentation="field" className="self-start">
              <AdminFormListboxSelect
                name="search_presentation"
                layout="inline"
                className={PRESENTATION_FIELD_LAYOUT_CLASS_NAME}
                controlSize="compact"
                labelClassName={adminFormLabelClassName()}
                label={
                  <AdminFormControlHeader
                    title="طريقة العرض"
                    icon={<AdminModuleTabIcon name="overview" />}
                    presentation="compact-inline"
                  />
                }
                defaultValue={config.presentation}
                options={SEARCH_PLATFORM_PRESENTATIONS.map((presentation) => ({
                  value: presentation,
                  label: PRESENTATION_LABELS[presentation],
                }))}
                sizing="content"
              />
            </AdminCard>
            <AdminCard presentation="field" className="self-start">
              <AdminFormListboxSelect
                name="default_sort"
                layout="inline"
                className={PRESENTATION_FIELD_LAYOUT_CLASS_NAME}
                controlSize="compact"
                labelClassName={adminFormLabelClassName()}
                label={
                  <AdminFormControlHeader
                    title="الترتيب الافتراضي"
                    icon={<AdminModuleTabIcon name="settings" />}
                    presentation="compact-inline"
                  />
                }
                defaultValue={config.defaultSort}
                options={[
                  { value: "newest", label: "الأحدث" },
                  { value: "oldest", label: "الأقدم" },
                ]}
                sizing="content"
              />
            </AdminCard>
          </AdminFormGrid>
        </div>
      ) : null}
    </div>
  );
}
