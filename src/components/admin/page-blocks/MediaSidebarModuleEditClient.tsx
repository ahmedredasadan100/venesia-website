"use client";

import AdminFormRuntime from "../ui/AdminFormRuntime";
import { BlockEditorSaveFeedback } from "./BlockEditorContextHeader";

import { useState } from "react";

import {
  getContentTypeLabel,
  MEDIA_EDITABLE_CONTENT_TYPES,
} from "../../../lib/admin/content/content-types";
import type { PublicContentSourceKind } from "../../../lib/content/public-content-read/contract";
import type { Json } from "../../../lib/database.types";
import {
  MEDIA_SIDEBAR_PRESENTATION_LABELS,
  MEDIA_SIDEBAR_WIDGET_LABELS,
} from "../../../lib/media-sidebar-modules/admin-present";
import {
  MEDIA_SIDEBAR_ALL_MEDIA_CONTENT_TYPE,
  MEDIA_SIDEBAR_PRESENTATIONS,
  MEDIA_SIDEBAR_WIDGET_DEFAULTS,
  parseMediaSidebarModuleConfig,
  type MediaSidebarContentSource,
  type MediaSidebarMediaContentType,
  type MediaSidebarModuleConfig,
  type MediaSidebarPresentation,
} from "../../../lib/media-sidebar-modules/parse-config";
import type { MediaSidebarWidgetKey } from "../../../lib/media-sidebar-modules/types";
import { fieldClassName } from "../../../lib/page-blocks/admin-utils";
import { ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME, adminFormFieldClassName, adminFormLabelClassName } from "../../../lib/admin/admin-ui-styles";
import type { ModuleAssignmentContext } from "../../../lib/page-blocks/module-assignments-query";
import ContentDisplaySettings from "../content/editors/ContentDisplaySettings";
import {
  ADMIN_FORM_STACK_CLASS_NAME,
  AdminFormField,
  AdminFormGrid,
  AdminFormListboxSelect,
} from "../ui";
import {
  ModuleEditorHeader,
  ModuleEditorIdentitySection,
  ModuleEditorPagesTab,
  ModuleEditorSaveArea,
  ModuleEditorSection,
  ModuleEditorTabs,
} from "./ModuleEditorPresentation";

type MediaSidebarEditorCategory = {
  slug: string;
  name: string;
  depth: number;
};

type MediaSidebarModuleEditClientProps = {
  block: {
    id: number;
    name: string;
    slug: string;
    description: string | null;
    status: string;
    updated_at?: string;
    widget_key: string;
    config: Json;
  };
  categories: readonly MediaSidebarEditorCategory[];
  assignmentContext: ModuleAssignmentContext;
  saved?: boolean;
  updateAction: (formData: FormData) => void | Promise<void>;
};

const WIDGET_KEYS = Object.keys(
  MEDIA_SIDEBAR_WIDGET_LABELS,
) as MediaSidebarWidgetKey[];

function readInitialWidgetKey(value: string): MediaSidebarWidgetKey {
  return value === "sections" || value === "latest" || value === "popular"
    ? value
    : "latest";
}

type MediaSidebarContentConfig = Extract<
  MediaSidebarModuleConfig,
  { source: MediaSidebarContentSource }
>;

function contentConfig(
  config: MediaSidebarModuleConfig,
): MediaSidebarContentConfig {
  if (typeof config.source === "object") return config;
  return MEDIA_SIDEBAR_WIDGET_DEFAULTS.latest
    .config as MediaSidebarContentConfig;
}

export default function MediaSidebarModuleEditClient({
  block,
  categories,
  assignmentContext,
  saved,
  updateAction,
}: MediaSidebarModuleEditClientProps) {
  const initialWidgetKey = readInitialWidgetKey(block.widget_key);
  const initialConfig = parseMediaSidebarModuleConfig(
    block.config ?? {},
    initialWidgetKey,
  );
  const initialContentConfig = contentConfig(initialConfig);

  const [widgetKey, setWidgetKey] =
    useState<MediaSidebarWidgetKey>(initialWidgetKey);
  const [sourceKind, setSourceKind] = useState<PublicContentSourceKind>(
    initialContentConfig.source.kind,
  );
  const [categorySlug, setCategorySlug] = useState(
    initialContentConfig.source.kind === "categories"
      ? initialContentConfig.source.categorySlug
      : (categories[0]?.slug ?? ""),
  );
  const [contentType, setContentType] =
    useState<MediaSidebarMediaContentType>(
      initialContentConfig.source.kind === "media-center"
        ? initialContentConfig.source.contentType
        : "news",
    );
  const [limit, setLimit] = useState<number>(initialContentConfig.limit);
  const [presentation, setPresentation] =
    useState<MediaSidebarPresentation>(initialContentConfig.presentation);

  function handleWidgetChange(nextWidgetKey: MediaSidebarWidgetKey) {
    setWidgetKey(nextWidgetKey);
    if (nextWidgetKey === "sections") return;
    setLimit(
      MEDIA_SIDEBAR_WIDGET_DEFAULTS[nextWidgetKey].defaultLimit ?? limit,
    );
  }
  return (
    <div className={`${ADMIN_FORM_STACK_CLASS_NAME} pb-10`} dir="rtl">
      <ModuleEditorHeader
        moduleKind="media-sidebar"
        entityName={block.name}
        backHref="/admin/pages-blocks/blocks/media-sidebar"
        backLabel="الرجوع لكل موديولات الشريط الإعلامي الجانبي"
        status={block.status}
        saved={saved}
      />

      <AdminFormRuntime key={block.id} savedRevision={block.updated_at} mode="edit" entityKey={`block-template-media-sidebar:${block.id}`} redirectAction={updateAction} noValidate={false}>
          <input type="hidden" name="id" value={block.id} />
          <input
            type="hidden"
            name="description"
            value={block.description ?? ""}
          />

          <div className={`min-w-0 ${ADMIN_FORM_STACK_CLASS_NAME}`}>
            <ModuleEditorIdentitySection
              name={block.name}
              status={block.status}
              inputClassName={fieldClassName()}
            />

            <ModuleEditorTabs
              moduleKind="media-sidebar"
              activePanelContext={
                <BlockEditorSaveFeedback
                  backHref="/admin/pages-blocks/blocks/media-sidebar"
                  entityKey={`block-template-media-sidebar:${block.id}`}
                  savedRevision={block.updated_at}
                  saved={saved}
                />
              }
              tabs={[
                {
                  id: "content",
                  sectionHeaderPresentation: "control",
                  content: (
                    <div className={ADMIN_FORM_STACK_CLASS_NAME}>
                      <ModuleEditorSection title="اختيار المحتوى">
                        <AdminFormGrid columns={2} fieldContainers>
                          {widgetKey !== "sections" ? (
                            <>
                              <AdminFormListboxSelect
                                layout="inline"
                                presentation="panel"
                                name="source_kind"
                                label="مصدر المحتوى"
                                labelClassName={adminFormLabelClassName()}
                                value={sourceKind}
                                onChange={(value) =>
                                  setSourceKind(value as PublicContentSourceKind)
                                }
                                options={[
                                  { value: "categories", label: "التصنيفات" },
                                  {
                                    value: "media-center",
                                    label: "المركز الإعلامي",
                                  },
                                ]}
                                sizing="content"
                                inlineControlWidth="intrinsic"
                                controlSize="compact"
                              />
                              {sourceKind === "categories" ? (
                                <AdminFormListboxSelect
                                  layout="inline"
                                  presentation="panel"
                                  name="category_slug"
                                  label="التصنيف"
                                  labelClassName={adminFormLabelClassName()}
                                  value={categorySlug}
                                  onChange={setCategorySlug}
                                  searchable
                                  required
                                  options={categories.map((category) => ({
                                    value: category.slug,
                                    label: `${"— ".repeat(category.depth)}${category.name}`,
                                  }))}
                                  sizing="content"
                                  inlineControlWidth="intrinsic"
                                  controlSize="compact"
                                />
                              ) : (
                                <AdminFormListboxSelect
                                  layout="inline"
                                  presentation="panel"
                                  name="content_type"
                                  label="نوع محتوى المركز الإعلامي"
                                  labelClassName={adminFormLabelClassName()}
                                  value={contentType}
                                  onChange={(value) =>
                                    setContentType(
                                      value as MediaSidebarMediaContentType,
                                    )
                                  }
                                  options={[
                                    {
                                      value:
                                        MEDIA_SIDEBAR_ALL_MEDIA_CONTENT_TYPE,
                                      label: "كل محتوى المركز الإعلامي",
                                    },
                                    ...MEDIA_EDITABLE_CONTENT_TYPES.map(
                                      (value) => ({
                                        value,
                                        label: getContentTypeLabel(value),
                                      }),
                                    ),
                                  ]}
                                  sizing="content"
                                  inlineControlWidth="intrinsic"
                                  controlSize="compact"
                                />
                              )}
                            </>
                          ) : null}

                          <AdminFormListboxSelect
                            layout="inline"
                            presentation="panel"
                            name="widget_key"
                            label="طريقة الاختيار"
                            labelClassName={adminFormLabelClassName()}
                            value={widgetKey}
                            onChange={(value) =>
                              handleWidgetChange(
                                readInitialWidgetKey(value),
                              )
                            }
                            options={WIDGET_KEYS.map((key) => ({
                              value: key,
                              label: MEDIA_SIDEBAR_WIDGET_LABELS[key],
                            }))}
                            sizing="content"
                            inlineControlWidth="intrinsic"
                            controlSize="compact"
                          />

                          {widgetKey !== "sections" ? (
                            <AdminFormField layout="inline-compact-control" presentation="panel" label="عدد العناصر" labelClassName={adminFormLabelClassName()} required>
                              <input
                                name="limit"
                                type="number"
                                min={1}
                                max={60}
                                value={limit}
                                onChange={(event) => {
                                  const next = Number(event.target.value);
                                  setLimit(
                                    Number.isFinite(next) && next > 0
                                      ? Math.min(60, next)
                                      : 1,
                                  );
                                }}
                                required
                                className={adminFormFieldClassName(ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME, "compact")}
                                dir="ltr"
                              />
                            </AdminFormField>
                          ) : null}
                        </AdminFormGrid>
                      </ModuleEditorSection>

                      <fieldset
                        hidden={widgetKey === "sections"}
                        disabled={widgetKey === "sections"}
                        className="min-w-0"
                      >
                        <ModuleEditorSection title="إعدادات العرض">
                          <div className={ADMIN_FORM_STACK_CLASS_NAME}>
                            <AdminFormGrid columns={3} fieldContainers>
                              <AdminFormListboxSelect
                                layout="inline"
                                presentation="panel"
                                name="presentation"
                                label="شكل العرض"
                                labelClassName={adminFormLabelClassName()}
                                value={presentation}
                                onChange={(value) =>
                                  setPresentation(value as MediaSidebarPresentation)
                                }
                                options={MEDIA_SIDEBAR_PRESENTATIONS.map(
                                  (value) => ({
                                    value,
                                    label: MEDIA_SIDEBAR_PRESENTATION_LABELS[value],
                                  }),
                                )}
                                sizing="full"
                                controlSize="compact"
                              />
                            </AdminFormGrid>
                            <ContentDisplaySettings
                              columns={3}
                              presentation="field"
                              showTitle={initialContentConfig.display.title}
                              showImage={initialContentConfig.display.image}
                              showCategory={initialContentConfig.display.category}
                              showSeries={initialContentConfig.display.series}
                              showExcerpt={initialContentConfig.display.excerpt}
                              showDate={initialContentConfig.display.date}
                              includeIntroCard={false}
                            />
                          </div>
                        </ModuleEditorSection>
                      </fieldset>
                    </div>
                  ),
                },
                {
                  id: "pages",
                  sectionHeaderPresentation: "control",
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
