"use client";

import AdminFormRuntime from "../ui/AdminFormRuntime";

import { useMemo, useState } from "react";

import {
  AdminCheckbox,
  ADMIN_FORM_STACK_CLASS_NAME,
  AdminActionButton,
  AdminCard,
  AdminFormControlHeader,
  AdminFormField,
  AdminFormGrid,
  AdminFormListboxSelect,
  AdminFormSwitch,
  AdminStatusPill,
} from "../ui";
import { TrashIcon } from "../AdminRowActions";
import { AdminModuleSectionHeader, AdminModuleTabIcon } from "../ui/AdminModuleTabs";
import { VENESIA_SCROLLBAR_VISUAL_CLASSES } from "../../venesia-scrollbar-styles";
import {
  getContentTypeLabel,
  MEDIA_EDITABLE_CONTENT_TYPES,
} from "../../../lib/admin/content/content-types";
import type {
  FeaturedEditorOptions,
  FeaturedModuleConfig,
  FeaturedPresentationProfile,
  FeaturedPresentationVariant,
  FeaturedSelectionMode,
  FeaturedSourceKind,
} from "../../../lib/featured-modules/contract";
import {
  FEATURED_PRESENTATION_LABELS_AR,
  FEATURED_EDITOR_PRESENTATION_VARIANTS,
  FEATURED_SELECTION_LABELS_AR,
  FEATURED_SELECTION_MODES,
  featuredPresentationProfile,
  resolveFeaturedManualEditorSelection,
  resolveFeaturedItemsPerView,
  updateFeaturedManualSelection,
} from "../../../lib/featured-modules/contract";
import type { ModuleAssignmentContext } from "../../../lib/page-blocks/module-assignments-query";
import { fieldClassName } from "../../../lib/page-blocks/admin-utils";
import { ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME, adminFormFieldClassName, adminFormHintClassName, adminFormLabelClassName } from "../../../lib/admin/admin-ui-styles";
import { resolvePageBlockTextFormat } from "../../../lib/page-blocks/configs";
import { MODULE_EDITOR_TERMINOLOGY } from "../../../lib/page-blocks/module-editor-presentation-contract";
import { CONTENT_ITEM_FORMATTING_LABEL_AR } from "../../../lib/page-composition/module-registry-metadata";
import {
  ModuleEditorHeader,
  ModuleEditorIdentitySection,
  ModuleEditorPagesTab,
  ModuleEditorSaveArea,
  ModuleEditorSection,
  ModuleEditorTabs,
  ModuleEditorVisibilityAlignRow,
} from "./ModuleEditorPresentation";
import { BlockEditorSaveFeedback } from "./BlockEditorContextHeader";

type FeaturedModuleEditClientProps = {
  block: {
    id: number;
    name: string;
    slug: string;
    description: string | null;
    status: string;
    updated_at?: string;
  };
  config: FeaturedModuleConfig;
  editorOptions: FeaturedEditorOptions;
  assignmentContext: ModuleAssignmentContext;
  saved?: boolean;
  updateAction: (formData: FormData) => void | Promise<void>;
};

function FeaturedItemsPerViewControl({
  variant,
  profile,
  value,
  itemLimit,
  onChange,
}: {
  variant: FeaturedPresentationVariant;
  profile: FeaturedPresentationProfile;
  value: string;
  itemLimit: number;
  onChange: (value: string) => void;
}) {
  const policy = profile.itemsPerView;

  if (policy.mode === "configurable") {
    return (
      <AdminFormField label="العناصر الظاهرة" labelClassName={adminFormLabelClassName()} required layout="inline-compact-control">
        <input
          name="items_per_view"
          type="number"
          min={resolveFeaturedItemsPerView(variant, policy.min, itemLimit)}
          max={resolveFeaturedItemsPerView(variant, policy.max, itemLimit)}
          required
          value={value}
          onChange={(event) => onChange(event.currentTarget.value)}
          className={adminFormFieldClassName(ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME, "compact")}
          dir="ltr"
          aria-label="العناصر الظاهرة"
        />
      </AdminFormField>
    );
  }
  return (
    <>
      <input type="hidden" name="items_per_view" value={value} />
      <AdminFormField label="العناصر الظاهرة" labelClassName={adminFormLabelClassName()} layout="inline-compact-control">
        <output className={adminFormFieldClassName("block", "compact")}>
          {value} عنصر
        </output>
      </AdminFormField>
    </>
  );
}

export default function FeaturedModuleEditClient({
  block,
  config,
  editorOptions,
  assignmentContext,
  saved,
  updateAction,
}: FeaturedModuleEditClientProps) {
  const [sourceKind, setSourceKind] = useState<FeaturedSourceKind>(
    config.source.kind,
  );
  const [categorySlug, setCategorySlug] = useState(
    config.source.kind === "categories"
      ? config.source.categorySlug
      : (editorOptions.categories[0]?.slug ?? ""),
  );
  const [contentType, setContentType] = useState(
    config.source.kind === "media-center" ? config.source.contentType : "news",
  );
  const [selectionMode, setSelectionMode] = useState<FeaturedSelectionMode>(
    config.selection.mode,
  );
  const [manualIds, setManualIds] = useState<number[]>(
    config.selection.mode === "manual" ? config.selection.topicIds : [],
  );
  const [presentationVariant, setPresentationVariant] =
    useState<FeaturedPresentationVariant>(config.presentation.variant);
  const [itemLimit, setItemLimit] = useState(String(config.itemLimit));
  const [itemsPerView, setItemsPerView] = useState(String(config.itemsPerView));
  const presentationOptions = useMemo(
    () =>
      config.presentation.variant === "carousel"
        ? ([
          "carousel",
          ...FEATURED_EDITOR_PRESENTATION_VARIANTS,
        ] as const)
        : FEATURED_EDITOR_PRESENTATION_VARIANTS,
    [config.presentation.variant],
  );
  const category = editorOptions.categories.find(
    (item) => item.slug === categorySlug,
  );
  const manualOptions = useMemo(
    () =>
      editorOptions.items.filter((item) =>
        sourceKind === "categories"
          ? item.contentType === "article" &&
          Boolean(category?.scopeSlugs.includes(item.categorySlug))
          : item.contentType === contentType,
      ),
    [category?.scopeSlugs, contentType, editorOptions.items, sourceKind],
  );
  const manualSelectionEntries = useMemo(() => {
    return resolveFeaturedManualEditorSelection(manualIds, manualOptions);
  }, [manualIds, manualOptions]);
  const eyebrowFormat = resolvePageBlockTextFormat(
    config.presentation,
    "eyebrow",
  );
  const titleFormat = resolvePageBlockTextFormat(config.presentation, "title", {
    bold: true,
  });
  const descriptionFormat = resolvePageBlockTextFormat(
    config.presentation,
    "description",
  );
  const ctaFormat = resolvePageBlockTextFormat(config.presentation, "cta");
  const presentationProfile = featuredPresentationProfile(presentationVariant);
  const usesPersistedPresentation =
    presentationVariant === config.presentation.variant;
  const navigation = usesPersistedPresentation
    ? config.navigation
    : presentationProfile.defaultNavigation;

  function toggleManualItem(id: number, checked: boolean) {
    setManualIds((current) =>
      updateFeaturedManualSelection(current, id, checked),
    );
  }


  const variantControls = (<>
      <FeaturedItemsPerViewControl
        variant={presentationVariant}
        profile={presentationProfile}
        value={itemsPerView}
        itemLimit={Number(itemLimit)}
        onChange={setItemsPerView}
      />
    {presentationProfile.supportsNavigation ? (
      <>
        <AdminFormSwitch
          name="show_navigation_arrows"
          label="إظهار أسهم التنقل"
          labelTextInset
          value="true"
          uncheckedValue="false"
          defaultChecked={navigation.showArrows}
          embedded
          embeddedLayout="inline"
        />
        <AdminFormSwitch
          name="show_navigation_dots"
          label="إظهار نقاط التنقل"
          labelTextInset
          value="true"
          uncheckedValue="false"
          defaultChecked={navigation.showDots}
          embedded
          embeddedLayout="inline"
        />
        <AdminFormSwitch
          name="navigation_autoplay"
          label="تشغيل التنقل تلقائيًا"
          labelTextInset
          value="true"
          uncheckedValue="false"
          defaultChecked={navigation.autoplay}
          embedded
          embeddedLayout="inline"
        />
      </>
    ) : (
      <>
        <input
          type="hidden"
          name="show_navigation_arrows"
          value="false"
        />
        <input
          type="hidden"
          name="show_navigation_dots"
          value="false"
        />
        <input
          type="hidden"
          name="navigation_autoplay"
          value="false"
        />
      </>
    )}
  </>);
  const displayControls = (<>
    <ModuleEditorVisibilityAlignRow
      icon={<AdminModuleTabIcon name="content" />}
      label="عنوان العنصر"
      showName="show_title_on_page"
      boldName="display_title_bold"
      alignmentName="display_title_alignment"
      showDefault={config.display.title}
      boldDefault={config.displayFormatting.titleBold}
      alignmentDefault={
        config.displayFormatting.titleAlignment
      }
    />
    <ModuleEditorVisibilityAlignRow
      icon={<AdminModuleTabIcon name="media" />}
      label="الصورة"
      showName="show_image_on_page"
      showDefault={config.display.image}
      controlMode="visibility-only"
    />
    <ModuleEditorVisibilityAlignRow
      icon={<AdminModuleTabIcon name="section" />}
      label="التصنيف"
      showName="show_category_on_page"
      boldName="display_category_bold"
      alignmentName="display_category_alignment"
      showDefault={config.display.category}
      boldDefault={config.displayFormatting.categoryBold}
      alignmentDefault={
        config.displayFormatting.categoryAlignment
      }
    />
    <ModuleEditorVisibilityAlignRow
      icon={<AdminModuleTabIcon name="plans" />}
      label="السلسلة"
      showName="show_series_on_page"
      boldName="display_series_bold"
      alignmentName="display_series_alignment"
      showDefault={config.display.series}
      boldDefault={config.displayFormatting.seriesBold}
      alignmentDefault={
        config.displayFormatting.seriesAlignment
      }
    />
    <ModuleEditorVisibilityAlignRow
      icon={<AdminModuleTabIcon name="content" />}
      label="المقتطف"
      showName="show_excerpt_on_page"
      boldName="display_excerpt_bold"
      alignmentName="display_excerpt_alignment"
      showDefault={config.display.excerpt}
      boldDefault={config.displayFormatting.excerptBold}
      alignmentDefault={
        config.displayFormatting.excerptAlignment
      }
    />
    <ModuleEditorVisibilityAlignRow
      icon={<AdminModuleTabIcon name="overview" />}
      label="التاريخ"
      showName="show_date_on_page"
      boldName="display_date_bold"
      alignmentName="display_date_alignment"
      showDefault={config.display.date}
      boldDefault={config.displayFormatting.dateBold}
      alignmentDefault={
        config.displayFormatting.dateAlignment
      }
    />
    <ModuleEditorVisibilityAlignRow
      icon={<AdminModuleTabIcon name="publish" />}
      label="نص الإجراء"
      showName="show_cta"
      boldName="cta_bold"
      alignmentName="cta_alignment"
      showDefault={ctaFormat.visible}
      boldDefault={ctaFormat.bold}
      alignmentDefault={ctaFormat.alignment}
    >
      <input
        name="cta_text"
        aria-label="نص الإجراء"
        defaultValue={config.presentation.ctaText}
        className={fieldClassName()}
      />
    </ModuleEditorVisibilityAlignRow>
  </>);
  const sourceFields = (notifyProjectionChange: () => void) => (
    <ModuleEditorSection
      id="featured-source-settings-panel"
      header={<AdminModuleSectionHeader id="content" standalone={false} sectionHeading="مصدر المحتوى المميز" icon="content" />}
    >
      <div className={ADMIN_FORM_STACK_CLASS_NAME}>
        <AdminFormGrid columns={4} presentation="aligned-fields" fieldContainers density="sections">
          <AdminFormListboxSelect
            name="source_kind"
            layout="inline"
            label="مصدر المحتوى"
            labelClassName={adminFormLabelClassName()}
            value={sourceKind}
            onChange={(value) =>
              setSourceKind(value as FeaturedSourceKind)
            }
            options={[
              { value: "categories", label: "التصنيفات" },
              { value: "media-center", label: "المركز الإعلامي" },
            ]}
            sizing="content"
            inlineControlWidth="intrinsic"
            controlSize="compact"
          />
          {sourceKind === "categories" ? (
            <AdminFormListboxSelect
              name="category_slug"
              layout="inline"
              label="التصنيف"
              labelClassName={adminFormLabelClassName()}
              value={categorySlug}
              onChange={setCategorySlug}
              searchable
              options={editorOptions.categories.map((item) => ({
                value: item.slug,
                label: `${"— ".repeat(item.depth)}${item.name}`,
              }))}
              sizing="content"
              inlineControlWidth="intrinsic"
              controlSize="compact"
            />
          ) : (
            <AdminFormListboxSelect
              name="content_type"
              layout="inline"
              label="نوع المحتوى"
              labelClassName={adminFormLabelClassName()}
              value={contentType}
              onChange={(value) =>
                setContentType(value as typeof contentType)
              }
              options={MEDIA_EDITABLE_CONTENT_TYPES.map(
                (value) => ({
                  value,
                  label: getContentTypeLabel(value),
                }),
              )}
              sizing="content"
              inlineControlWidth="intrinsic"
              controlSize="compact"
            />
          )}
          <AdminFormListboxSelect
            name="selection_mode"
            layout="inline"
            label="النوع"
            labelClassName={adminFormLabelClassName()}
            value={selectionMode}
            onChange={(value) =>
              setSelectionMode(value as FeaturedSelectionMode)
            }
            options={FEATURED_SELECTION_MODES.map((value) => ({
              value,
              label: FEATURED_SELECTION_LABELS_AR[value],
            }))}
            sizing="content"
            inlineControlWidth="intrinsic"
            controlSize="compact"
          />
          <AdminFormField label="العدد المسموح به" labelClassName={adminFormLabelClassName()} required layout="inline-compact-control">
            <input
              name="item_limit"
              type="number"
              min={1}
              max={12}
              required
              value={itemLimit}
              onChange={(event) => {
                const input = event.currentTarget;
                setItemLimit(input.value);
                if (input.validity.valid) {
                  const limit = input.valueAsNumber;
                  setItemsPerView((current) => String(
                    resolveFeaturedItemsPerView(presentationVariant, current, limit),
                  ));
                }
              }}
              className={adminFormFieldClassName(`${ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME} [color-scheme:dark]`, "compact")}
              dir="ltr"
            />
          </AdminFormField>
        </AdminFormGrid>

        {selectionMode === "manual" ? (
          <fieldset className="min-w-0">
            <legend className="sr-only">
              العناصر اليدوية
            </legend>
            <ModuleEditorSection
              id="featured-manual-selection-panel"
              header={(
                <div data-featured-manual-heading="">
                  <AdminModuleSectionHeader
                    id="featured-manual-selection"
                    standalone={false}
                    sectionHeading="العناصر اليدوية"
                    icon="section"
                  />
                </div>
              )}
            >
              {manualIds.map((id) => (
                <input
                  key={id}
                  type="hidden"
                  name="manual_topic_ids"
                  value={id}
                />
              ))}
              {manualSelectionEntries.length ? (
                <div className="mb-4 space-y-2">
                  <AdminFormControlHeader
                    title="ترتيب الاختيار المحفوظ"
                    presentation="compact-inline"
                  />
                  <ol
                    data-featured-manual-selection-order=""
                    className="space-y-2"
                  >
                    {manualSelectionEntries.map((entry, index) => (
                      <li
                        key={entry.id}
                        data-featured-manual-selection-item=""
                        data-featured-manual-item=""
                        data-featured-item-id={entry.id}
                        data-featured-resolution={entry.state}
                        className="min-w-0"
                      >
                        <AdminCard presentation="field">
                          <div className="flex flex-wrap items-center gap-3">
                            <span
                              className="shrink-0 font-en"
                              aria-label={`الترتيب ${index + 1}`}
                            >
                              <AdminStatusPill>{index + 1}</AdminStatusPill>
                            </span>
                            <span className="min-w-0 flex-1">
                              {entry.state === "resolved" ? (
                                <AdminFormControlHeader
                                  title={entry.item.title}
                                  description={<span className="font-en">ID {entry.id}</span>}
                                  presentation="compact-inline"
                                />
                              ) : (
                                <span
                                  data-featured-manual-tombstone=""
                                  className="block"
                                >
                                  <AdminFormControlHeader
                                    title="عنصر محفوظ غير متاح حاليًا"
                                    description={<span className="font-en">ID {entry.id}</span>}
                                    presentation="compact-inline"
                                  />
                                </span>
                              )}
                            </span>
                            {entry.state === "unresolved" ? (
                              <AdminStatusPill tone="gold">
                                غير متاح
                              </AdminStatusPill>
                            ) : null}
                            <AdminActionButton
                              type="button"
                              variant="danger"
                              data-featured-manual-remove={entry.id}
                              onClick={() => {
                                toggleManualItem(entry.id, false);
                                notifyProjectionChange();
                              }}
                              aria-label={`إزالة ${entry.state === "resolved" ? entry.item.title : `المعرّف ${entry.id}`}`}
                            >
                              <TrashIcon className="size-5" />
                              إزالة
                            </AdminActionButton>
                          </div>
                        </AdminCard>
                      </li>
                    ))}
                  </ol>
                </div>
              ) : (
                <p
                  data-featured-manual-selection-empty=""
                  className={`mb-4 ${adminFormHintClassName()}`}
                >
                  لم يتم اختيار عناصر بعد.
                </p>
              )}
              {manualOptions.length ? (
                <>
                  <div className="mb-2">
                    <AdminFormControlHeader
                      title="العناصر المتاحة"
                      presentation="compact-inline"
                    />
                  </div>
                  <div
                    data-featured-manual-items-scroll=""
                    className={`grid max-h-[28rem] gap-2 overflow-y-auto md:grid-cols-2 ${VENESIA_SCROLLBAR_VISUAL_CLASSES}`}
                  >
                    {manualOptions.map((item) => {
                      const checked = manualIds.includes(item.id);
                      return (
                        <AdminCard
                          key={item.id}
                          presentation="field"
                        >
                          <label className="flex cursor-pointer items-start gap-3">
                            <AdminCheckbox
                              label={`اختيار ${item.title}`}
                              checked={checked}
                              onChange={(event) =>
                                toggleManualItem(
                                  item.id,
                                  event.currentTarget.checked,
                                )
                              }
                            />
                            <AdminFormControlHeader
                              title={item.title}
                              presentation="compact-inline"
                            />
                          </label>
                        </AdminCard>
                      );
                    })}
                  </div>
                </>
              ) : (
                <p className={adminFormHintClassName()}>
                  لا توجد عناصر منشورة مطابقة لهذا المصدر.
                </p>
              )}
            </ModuleEditorSection>
          </fieldset>
        ) : null}
      </div>
    </ModuleEditorSection>
  );
  const styleField = (
    <ModuleEditorSection
      id="featured-style-selection-panel"
      header={<AdminModuleSectionHeader id="featured-style-selection" standalone={false} sectionHeading="طريقة العرض" icon="layout-grid" />}
    >
      <AdminFormGrid columns={1} presentation="aligned-fields" fieldContainers density="sections" className="w-56 max-w-full">
        <AdminFormListboxSelect
          presentation="panel"
          name="presentation_variant"
          label="طريقة العرض"
          labelClassName="sr-only"
          value={presentationVariant}
          onChange={(value) => {
            const variant = value as FeaturedPresentationVariant;
            if (variant === presentationVariant) return;
            setPresentationVariant(variant);
            setItemsPerView(String(resolveFeaturedItemsPerView(
              variant,
              variant === config.presentation.variant ? config.itemsPerView : undefined,
              Number(itemLimit),
            )));
          }}
          options={presentationOptions.map(
            (value) => ({
              value,
              label: FEATURED_PRESENTATION_LABELS_AR[value],
            }),
          )}
          sizing="full"
          controlSize="compact"
        />
      </AdminFormGrid>
    </ModuleEditorSection>
  );
  const variantFields = (
    <ModuleEditorSection
      id="featured-variant-settings-panel"
      header={<AdminModuleSectionHeader id="featured-variant-settings" standalone={false} sectionHeading="إعدادات النمط المختار" icon="settings" />}
    >
      <div
        key={presentationVariant}
        data-featured-variant-settings={presentationVariant}
        data-featured-items-per-view-control={presentationProfile.itemsPerView.mode}
      >
        <AdminFormGrid columns={4} presentation="aligned-fields" fieldContainers density="sections">{variantControls}</AdminFormGrid>
      </div>
    </ModuleEditorSection>
  );
  const textFields = (
    <AdminFormGrid columns={3} density="sections">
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
        <input
          name="eyebrow"
          aria-label={MODULE_EDITOR_TERMINOLOGY.eyebrow.labelAr}
          defaultValue={config.presentation.eyebrow ?? ""}
          className={fieldClassName()}
        />
      </ModuleEditorVisibilityAlignRow>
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
        <input
          name="title"
          aria-label={
            MODULE_EDITOR_TERMINOLOGY.sectionTitle.labelAr
          }
          defaultValue={config.presentation.title}
          className={fieldClassName()}
        />
      </ModuleEditorVisibilityAlignRow>
      <ModuleEditorVisibilityAlignRow
        icon={<AdminModuleTabIcon name="content" />}
        label="الوصف"
        showName="show_description"
        boldName="description_bold"
        alignmentName="description_alignment"
        showDefault={descriptionFormat.visible}
        boldDefault={descriptionFormat.bold}
        alignmentDefault={descriptionFormat.alignment}
      >
        <input
          name="presentation_description"
          aria-label="الوصف"
          defaultValue={config.presentation.description}
          className={fieldClassName()}
        />
      </ModuleEditorVisibilityAlignRow>
    </AdminFormGrid>
  );
  const displayFields = (
    <ModuleEditorSection
      id="featured-display-formatting-panel"
      header={<AdminModuleSectionHeader id="featured-display-formatting" standalone={false} sectionHeading={CONTENT_ITEM_FORMATTING_LABEL_AR} icon="settings" />}
    >
      <div data-featured-display-settings="" data-featured-editor-presentation="">
        <AdminFormGrid columns={3} density="sections">{displayControls}</AdminFormGrid>
      </div>
    </ModuleEditorSection>
  );
  return (
    <div className={`${ADMIN_FORM_STACK_CLASS_NAME} pb-10`} dir="rtl">
      <ModuleEditorHeader
        moduleKind="featured"
        entityName={block.name}
        backHref="/admin/pages-blocks/blocks/featured"
        backLabel="الرجوع إلى Featured"
        status={block.status}
        saved={saved}
      />

      <AdminFormRuntime key={block.id} savedRevision={block.updated_at} mode="edit" entityKey={`block-template-featured:${block.id}`} redirectAction={updateAction} noValidate={false}>
        {({ notifyProjectionChange }) => (<>
          <input type="hidden" name="id" value={block.id} />
          <input type="hidden" name="slug" value={block.slug} />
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
              fieldRows="inline"
            />

            <ModuleEditorTabs
              moduleKind="featured"
              moduleSlug={block.slug}
              activePanelContext={
                <BlockEditorSaveFeedback
                  backHref="/admin/pages-blocks/blocks/featured"
                  entityKey={`block-template-featured:${block.id}`}
                  savedRevision={block.updated_at}
                  saved={saved}
                />
              }
              tabs={[
                {
                  id: "content",
                  contentSurface: "neutral",
                  content: (<div className={ADMIN_FORM_STACK_CLASS_NAME}>{styleField}{sourceFields(notifyProjectionChange)}{variantFields}</div>),
                },
                { id: "text", content: textFields },
                {
                  id: "presentation",
                  contentSurface: "neutral",
                  content: displayFields,
                },
                {
                  id: "pages",
                  sectionHeaderPresentation: "control",
                  content: (<ModuleEditorPagesTab moduleName={block.name} assignmentContext={assignmentContext} />),
                },
              ]}
            />
            <ModuleEditorSaveArea />
          </div>
        </>)}
      </AdminFormRuntime>
    </div>
  );
}
