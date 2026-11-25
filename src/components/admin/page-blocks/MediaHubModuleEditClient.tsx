"use client";

import AdminFormRuntime from "../ui/AdminFormRuntime";
import { BlockEditorSaveFeedback } from "./BlockEditorContextHeader";

import { useState } from "react";

import { ADMIN_FORM_STACK_CLASS_NAME, AdminFormListboxSelect } from "../ui";
import { AdminModuleTabIcon } from "../ui/AdminModuleTabs";
import {
  ModuleEditorField,
  ModuleEditorFieldGrid,
  ModuleEditorHeader,
  ModuleEditorIdentitySection,
  ModuleEditorPagesTab,
  ModuleEditorSaveArea,
  ModuleEditorSection,
  ModuleEditorSectionHeading,
  ModuleEditorTabs,
  ModuleEditorVisibilityAlignRow,
} from "./ModuleEditorPresentation";
import {
  CollectionPresentationFields,
} from "./CollectionModuleFields";
import CollectionModuleEditor, {
  CollectionModuleDisplayFormattingFields,
} from "./editors/CollectionModuleEditor";
import { CONTENT_ITEM_FORMATTING_LABEL_AR } from "../../../lib/page-composition/module-registry-metadata";
import type { Json } from "../../../lib/database.types";
import { MEDIA_HUB_SECTION_LABELS } from "../../../lib/media-hub-modules/admin-present";
import {
  MEDIA_HUB_SECTION_DEFAULTS,
  parseMediaHubModuleConfig,
  parseMediaHubSectionKey,
  type MediaHubMediaType,
  type MediaListingPresentationConfig,
} from "../../../lib/media-hub-modules/parse-config";
import type { MediaHubSectionKey } from "../../../lib/media-hub-modules/types";
import { getMediaHubCollectionCapabilities } from "../../../lib/media-hub-modules/presentation-contract";
import { COLLECTION_LISTING_ITEMS_PER_ROW } from "../../../lib/collection-modules/collection-view";
import { COLLECTION_LISTING_ITEM_LIMITS } from "../../../lib/collection-modules/item-limit";
import { fieldClassName } from "../../../lib/page-blocks/admin-utils";
import type { ModuleAssignmentContext } from "../../../lib/page-blocks/module-assignments-query";
import {
  resolveCollectionModuleDisplayFormatting,
  resolvePageBlockTextFormat,
} from "../../../lib/page-blocks/configs";

type MediaHubModuleEditClientProps = {
  block: {
    id: number;
    name: string;
    slug: string;
    description: string | null;
    status: string;
    updated_at?: string;
    section_key: string;
    config: Json;
  };
  assignmentContext: ModuleAssignmentContext;
  saved?: boolean;
  updateAction: (formData: FormData) => void | Promise<void>;
};

const SECTION_KEYS = (Object.keys(MEDIA_HUB_SECTION_LABELS) as MediaHubSectionKey[])
  .filter((key) => key !== "featured");
const MEDIA_TYPE_LABELS: Record<MediaHubMediaType, string> = {
  news: "أخبار",
  video: "فيديوهات",
  gallery: "معرض الصور",
  press: "بيانات صحفية",
  site_update: "تحديثات الموقع",
};

function readInitialSectionKey(value: string): MediaHubSectionKey {
  try {
    return parseMediaHubSectionKey(value);
  } catch {
    return "site-updates";
  }
}

function ListingPresentationFields({
  config,
  mediaType,
}: {
  config: MediaListingPresentationConfig;
  mediaType: MediaHubMediaType;
}) {
  return (
    <>
      <input type="hidden" name="placement" value="listing" />

      <CollectionModuleEditor
        section="configuration"
        columnsWithoutItemsPerRow={4}
        selection={{
          name: "content_type",
          label: "نوع المحتوى",
          value: mediaType,
          options: (Object.keys(MEDIA_TYPE_LABELS) as MediaHubMediaType[]).map((type) => ({
            value: type,
            label: MEDIA_TYPE_LABELS[type],
          })),
        }}
        presentation={{
          value: config.presentation,
          options: [
            { value: "grid", label: "شبكة" },
            { value: "list", label: "قائمة" },
          ],
        }}
        display={{
          itemsPerRow: {
            value: config.itemsPerRow,
            options: COLLECTION_LISTING_ITEMS_PER_ROW.map((value) => ({
              value,
              label: String(value),
            })),
            supportedPresentations: ["grid"],
          },
          itemLimit: {
            value: config.itemLimit,
            options: COLLECTION_LISTING_ITEM_LIMITS.map((value) => ({
              value,
              label: String(value),
            })),
          },
          overrides: config.display,
        }}
      />
    </>
  );
}

export default function MediaHubModuleEditClient({
  block,
  assignmentContext,
  saved,
  updateAction,
}: MediaHubModuleEditClientProps) {
  const initialSectionKey = readInitialSectionKey(block.section_key);
  const parsedInitial = parseMediaHubModuleConfig(block.config ?? {}, initialSectionKey);
  const isListing = parsedInitial.placement === "listing" && Boolean(parsedInitial.listing && parsedInitial.type);

  const [sectionKey, setSectionKey] = useState<MediaHubSectionKey>(initialSectionKey);
  const isActiveHub = !isListing && sectionKey !== "featured";
  const HubTextSection = isActiveHub ? "div" : ModuleEditorSection;
  const [eyebrow, setEyebrow] = useState(parsedInitial.presentation.eyebrow);
  const [title, setTitle] = useState(parsedInitial.presentation.title);
  const [description, setDescription] = useState(parsedInitial.presentation.description);
  const [ctaText, setCtaText] = useState(parsedInitial.presentation.ctaText);
  const eyebrowFormat = resolvePageBlockTextFormat(parsedInitial.presentation, "eyebrow");
  const titleFormat = resolvePageBlockTextFormat(parsedInitial.presentation, "title", { bold: true });
  const descriptionFormat = resolvePageBlockTextFormat(parsedInitial.presentation, "description");
  const ctaFormat = resolvePageBlockTextFormat(parsedInitial.presentation, "cta");
  function handleSectionChange(nextSectionKey: MediaHubSectionKey) {
    setSectionKey(nextSectionKey);
    const nextPresentation = MEDIA_HUB_SECTION_DEFAULTS[nextSectionKey].config.presentation;
    setEyebrow(nextPresentation.eyebrow);
    setTitle(nextPresentation.title);
    setDescription(nextPresentation.description);
    setCtaText(nextPresentation.ctaText);

  }

  const activeConfig = sectionKey === initialSectionKey
    ? parsedInitial
    : MEDIA_HUB_SECTION_DEFAULTS[sectionKey].config;
  const activeCapabilities = getMediaHubCollectionCapabilities(sectionKey);
  const activeHierarchy = activeConfig.contentHierarchy ?? activeCapabilities.hierarchy.defaults;
  const activeCollectionView = activeConfig.presentation.collectionView;
  const activeItemLimit = activeConfig.itemLimit
    ?? MEDIA_HUB_SECTION_DEFAULTS[sectionKey].defaultLimit
    ?? 4;
  const activeDisplay = activeConfig.display
    ?? resolveCollectionModuleDisplayFormatting({});
  return (
    <div className={`${ADMIN_FORM_STACK_CLASS_NAME} pb-10`} dir="rtl">
      <ModuleEditorHeader
        moduleKind="media-hub"
        entityName={block.name}
        backHref="/admin/pages-blocks/blocks/media-hub"
        backLabel="الرجوع لكل موديولات المركز الإعلامي"
        status={block.status}
        saved={saved}
      />

      <AdminFormRuntime key={block.id} savedRevision={block.updated_at} mode="edit" entityKey={`block-template-media-hub:${block.id}`} redirectAction={updateAction} noValidate={false}>
          <input type="hidden" name="id" value={block.id} />
          <input type="hidden" name="description" value={block.description ?? ""} />
          <input type="hidden" name="data_source" value="topics" />
          {!isListing ? <input type="hidden" name="placement" value={parsedInitial.placement} /> : null}
          {isListing ? (
            <input type="hidden" name="section_key" value={initialSectionKey} />
          ) : null}

          {isListing ? (
            <>
              <input type="hidden" name="eyebrow" value={eyebrow} />
              <input type="hidden" name="title" value={title} />
              <input type="hidden" name="presentation_description" value={description} />
              <input type="hidden" name="cta_text" value={ctaText} />
              <input type="hidden" name="show_eyebrow" value={String(eyebrowFormat.visible)} />
              <input type="hidden" name="eyebrow_bold" value={String(eyebrowFormat.bold)} />
              <input type="hidden" name="eyebrow_alignment" value={eyebrowFormat.alignment} />
              <input type="hidden" name="show_section_title" value={String(titleFormat.visible)} />
              <input type="hidden" name="section_title_bold" value={String(titleFormat.bold)} />
              <input type="hidden" name="section_title_alignment" value={titleFormat.alignment} />
              <input type="hidden" name="show_description" value={String(descriptionFormat.visible)} />
              <input type="hidden" name="description_bold" value={String(descriptionFormat.bold)} />
              <input type="hidden" name="description_alignment" value={descriptionFormat.alignment} />
              <input type="hidden" name="show_cta" value={String(ctaFormat.visible)} />
              <input type="hidden" name="cta_bold" value={String(ctaFormat.bold)} />
              <input type="hidden" name="cta_alignment" value={ctaFormat.alignment} />
            </>
          ) : null}

          <div className={`min-w-0 ${ADMIN_FORM_STACK_CLASS_NAME}`}>
            <ModuleEditorIdentitySection
              name={block.name}
              status={block.status}
              inputClassName={fieldClassName()}
            >
              {isListing ? null : (
                <AdminFormListboxSelect
                  layout="inline"
                  name="section_key"
                  controlSize="compact"
                  label="نوع السكشن"
                  sizing="full"
                  value={sectionKey}
                  onChange={(value) => handleSectionChange(readInitialSectionKey(value))}
                  options={SECTION_KEYS.map((key) => ({
                    value: key,
                    label: MEDIA_HUB_SECTION_LABELS[key],
                  }))}
                />
              )}
            </ModuleEditorIdentitySection>

            <ModuleEditorTabs
              moduleKind="media-hub"
              moduleSlug={isListing ? block.slug : undefined}
              activePanelContext={
                <BlockEditorSaveFeedback backHref="/admin/pages-blocks/blocks/media-hub" entityKey={`block-template-media-hub:${block.id}`} savedRevision={block.updated_at} saved={saved} />
              }
              tabs={[
                {
                  id: "content",
                  metadataId: isListing ? "listing-settings" : undefined,
                  sectionHeaderPresentation: isListing || isActiveHub ? "control" : undefined,
                  content: (
                    isListing && parsedInitial.listing && parsedInitial.type ? (
                      <ListingPresentationFields
                        config={parsedInitial.listing}
                        mediaType={parsedInitial.type}
                      />
                    ) : (
                      <HubTextSection className={isActiveHub ? "space-y-4" : undefined}>
                        {!isActiveHub ? <ModuleEditorSectionHeading intent="domain">
                          محتوى السكشن
                        </ModuleEditorSectionHeading> : null}
                        <ModuleEditorFieldGrid className={isActiveHub ? undefined : "mt-4"}>
                          <ModuleEditorField nature="short-text" span={isActiveHub ? 6 : 4}>
                            <ModuleEditorVisibilityAlignRow icon={isActiveHub ? <AdminModuleTabIcon name="content" /> : undefined} label="النص التمهيدي" showName="show_eyebrow" boldName="eyebrow_bold" alignmentName="eyebrow_alignment" showDefault={eyebrowFormat.visible} boldDefault={eyebrowFormat.bold} alignmentDefault={eyebrowFormat.alignment}>
                              <input
                                name="eyebrow"
                                aria-label="النص التمهيدي"
                                value={eyebrow}
                                onChange={(event) => setEyebrow(event.target.value)}
                                className={fieldClassName()}
                              />
                            </ModuleEditorVisibilityAlignRow>
                          </ModuleEditorField>

                          <ModuleEditorField nature="short-text" span={isActiveHub ? 6 : 4}>
                            <ModuleEditorVisibilityAlignRow icon={isActiveHub ? <AdminModuleTabIcon name="content" /> : undefined} label="عنوان السكشن" showName="show_section_title" boldName="section_title_bold" alignmentName="section_title_alignment" showDefault={titleFormat.visible} boldDefault={titleFormat.bold} alignmentDefault={titleFormat.alignment}>
                              <input
                                name="title"
                                aria-label="عنوان السكشن"
                                value={title}
                                onChange={(event) => setTitle(event.target.value)}
                                className={fieldClassName()}
                              />
                            </ModuleEditorVisibilityAlignRow>
                          </ModuleEditorField>

                          <ModuleEditorField nature="short-description" span={isActiveHub ? 6 : 4}>
                            <ModuleEditorVisibilityAlignRow icon={isActiveHub ? <AdminModuleTabIcon name="content" /> : undefined} label="وصف السكشن" showName="show_description" boldName="description_bold" alignmentName="description_alignment" showDefault={descriptionFormat.visible} boldDefault={descriptionFormat.bold} alignmentDefault={descriptionFormat.alignment}>
                              <input
                                name="presentation_description"
                                aria-label="وصف السكشن"
                                value={description}
                                onChange={(event) => setDescription(event.target.value)}
                                className={fieldClassName("min-w-0")}
                              />
                            </ModuleEditorVisibilityAlignRow>
                          </ModuleEditorField>

                          <ModuleEditorField nature="short-text" span={isActiveHub ? 6 : 4}>
                            <ModuleEditorVisibilityAlignRow icon={isActiveHub ? <AdminModuleTabIcon name="publish" /> : undefined} label="نص زر الاستكشاف" showName="show_cta" boldName="cta_bold" alignmentName="cta_alignment" showDefault={ctaFormat.visible} boldDefault={ctaFormat.bold} alignmentDefault={ctaFormat.alignment}>
                              <input
                                name="cta_text"
                                aria-label="نص زر الاستكشاف"
                                value={ctaText}
                                onChange={(event) => setCtaText(event.target.value)}
                                className={fieldClassName()}
                              />
                            </ModuleEditorVisibilityAlignRow>
                          </ModuleEditorField>
                        </ModuleEditorFieldGrid>
                      </HubTextSection>
                    )
                  ),
                },
                ...(isListing && parsedInitial.listing
                  ? [{
                      id: "presentation",
                      metadataId: "formatting",
                      contentSurface: "neutral" as const,
                      content: (
                        <CollectionModuleDisplayFormattingFields
                          display={parsedInitial.listing.display}
                          heading={CONTENT_ITEM_FORMATTING_LABEL_AR}
                        />
                      ),
                    }]
                  : !isListing
                  ? [
                      {
                        id: "presentation",
                        content: (
                          <div
                            key={sectionKey}
                            className={ADMIN_FORM_STACK_CLASS_NAME}
                            data-media-hub-editor-presentation=""
                          >
                            <CollectionPresentationFields
                              hierarchy={activeHierarchy}
                              hierarchyCapabilities={activeCapabilities.hierarchy}
                              view={activeCollectionView}
                              viewCapabilities={activeCapabilities.view}
                              itemLimit={activeItemLimit}
                              contextLabel={MEDIA_HUB_SECTION_LABELS[sectionKey]}
                            />
                            <CollectionModuleDisplayFormattingFields
                              display={activeDisplay}
                              heading="تنسيق عناصر المحتوى"
                            />
                          </div>
                        ),
                      },
                    ]
                  : []),
                {
                  id: "pages",
                  sectionHeaderPresentation: isListing || isActiveHub ? "control" : undefined,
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
