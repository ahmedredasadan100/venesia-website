"use client";

import { useState } from "react";

import {
  ModuleEditorSection,
  ModuleEditorVisibilityAlignRow,
} from "../ModuleEditorPresentation";
import { ADMIN_FORM_STACK_CLASS_NAME, AdminCard, AdminFormControlHeader, AdminFormGrid, AdminFormListboxSelect } from "../../ui";
import { AdminModuleSectionHeader, AdminModuleTabIcon, type AdminModuleTabIconName } from "../../ui/AdminModuleTabs";
import { ADMIN_PREMIUM_HEADER_CHARCOAL_SURFACE_CLASS_NAME, adminFormLabelClassName } from "../../../../lib/admin/admin-ui-styles";
import { fieldClassName } from "../../../../lib/page-blocks/admin-utils";
import {
  resolveCollectionDisplayTextFormatting,
  type CollectionDisplayOverrides,
} from "../../../../lib/page-blocks/configs";

type CollectionEditorOption<Value extends string> = {
  value: Value;
  label: string;
  /** Shared Admin category-tree indentation contract. */
  depth?: number;
};

const COMPACT_LISTBOX_ROW_CLASS_NAME = "justify-between data-[admin-form-listbox-layout=inline]:flex";

type CollectionEditorNumberOption<Value extends number> = {
  value: Value;
  label: string;
};

type CollectionSelectionField<Value extends string> = {
  name: string;
  label: string;
  value: Value;
  options: readonly CollectionEditorOption<Value>[];
};

export type CollectionModuleEditorProps<
  Collection extends string,
  Presentation extends string,
  ItemsPerRow extends number,
  ItemLimit extends number,
> = {
  /** Configuration-only composition delegates its header to the parent tab and display fields to a sibling panel. */
  section?: "all" | "configuration";
  compact?: boolean;
  selection: CollectionSelectionField<Collection>;
  presentation: {
    value: Presentation;
    options: readonly CollectionEditorOption<Presentation>[];
  };
  display: {
    itemsPerRow: {
      value: ItemsPerRow;
      options: readonly CollectionEditorNumberOption<ItemsPerRow>[];
      supportedPresentations: readonly Presentation[];
    };
    itemLimit: {
      label?: string;
      value: ItemLimit;
      options: readonly CollectionEditorNumberOption<ItemLimit>[];
    };
    overrides: CollectionDisplayOverrides;
  };
};

export function CollectionModuleDisplayFormattingFields({
  display,
  heading = "إعدادات العرض",
  compact = false,
}: {
  display: CollectionDisplayOverrides;
  heading?: string;
  compact?: boolean;
}) {
  const textFormatting = resolveCollectionDisplayTextFormatting(display);
  const cardPresentation = compact ? "field" : undefined;

  const cards = (
    <>
      <ModuleEditorVisibilityAlignRow
        cardPresentation={cardPresentation}
        label="العنوان"
        icon={<AdminModuleTabIcon name="content" />}
        showName="show_title_on_page"
        boldName="title_bold"
        alignmentName="title_alignment"
        showDefault={display.title}
        boldDefault={textFormatting.titleBold}
        alignmentDefault={textFormatting.titleAlignment}
      />
      <ModuleEditorVisibilityAlignRow
        cardPresentation={cardPresentation}
        label="الصورة"
        icon={<AdminModuleTabIcon name="media" />}
        showName="show_image_on_page"
        showDefault={display.image}
        controlMode="visibility-only"
      />
      <ModuleEditorVisibilityAlignRow
        cardPresentation={cardPresentation}
        label="التصنيف"
        icon={<AdminModuleTabIcon name="section" />}
        showName="show_category_on_page"
        boldName="category_bold"
        alignmentName="category_alignment"
        showDefault={display.category}
        boldDefault={textFormatting.categoryBold}
        alignmentDefault={textFormatting.categoryAlignment}
      />
      <ModuleEditorVisibilityAlignRow
        cardPresentation={cardPresentation}
        label="السلسلة"
        icon={<AdminModuleTabIcon name="plans" />}
        showName="show_series_on_page"
        boldName="series_bold"
        alignmentName="series_alignment"
        showDefault={display.series}
        boldDefault={textFormatting.seriesBold}
        alignmentDefault={textFormatting.seriesAlignment}
      />
      <ModuleEditorVisibilityAlignRow
        cardPresentation={cardPresentation}
        label="المقتطف"
        icon={<AdminModuleTabIcon name="content" />}
        showName="show_excerpt_on_page"
        boldName="excerpt_bold"
        alignmentName="excerpt_alignment"
        showDefault={display.excerpt}
        boldDefault={textFormatting.excerptBold}
        alignmentDefault={textFormatting.excerptAlignment}
      />
      <ModuleEditorVisibilityAlignRow
        cardPresentation={cardPresentation}
        label="التاريخ"
        icon={<AdminModuleTabIcon name="overview" />}
        showName="show_date_on_page"
        boldName="date_bold"
        alignmentName="date_alignment"
        showDefault={display.date}
        boldDefault={textFormatting.dateBold}
        alignmentDefault={textFormatting.dateAlignment}
      />
      <ModuleEditorVisibilityAlignRow
        cardPresentation={cardPresentation}
        label="زر التفاصيل"
        icon={<AdminModuleTabIcon name="publish" />}
        showName="show_details"
        boldName="details_bold"
        alignmentName="details_alignment"
        showDefault={display.details.visible}
        boldDefault={display.details.bold}
        alignmentDefault={display.details.alignment}
      >
        <input
          name="details_text"
          aria-label="نص زر التفاصيل"
          defaultValue={display.details.text}
          placeholder="اقرأ المزيد"
          required
          className={fieldClassName("h-10")}
        />
      </ModuleEditorVisibilityAlignRow>
    </>
  );

  return (
    <ModuleEditorSection
      presentation="panel"
      data-collection-display-formatting-capability=""
      header={<AdminModuleSectionHeader id="collection-display-formatting" sectionHeading={heading} icon="settings" sectionHeaderPresentation="premium" sectionHeaderClassName={ADMIN_PREMIUM_HEADER_CHARCOAL_SURFACE_CLASS_NAME} />}
    >


      <div
        data-collection-display-settings=""
      >
        <AdminFormGrid columns={3}>{cards}</AdminFormGrid>
      </div>
    </ModuleEditorSection>
  );
}

/**
 * Shared Admin presentation for domain-owned selection, Presentation, and Display.
 * The adopting domain supplies only the first control's name, label, and options.
 */
export default function CollectionModuleEditor<
  Collection extends string,
  Presentation extends string,
  ItemsPerRow extends number,
  ItemLimit extends number,
>({
  selection,
  presentation,
  display,
  section = "all",
  compact = false,
}: CollectionModuleEditorProps<
  Collection,
  Presentation,
  ItemsPerRow,
  ItemLimit
>) {
  const [activePresentation, setActivePresentation] =
    useState<Presentation>(presentation.value);
  const [itemsPerRow, setItemsPerRow] =
    useState<ItemsPerRow>(display.itemsPerRow.value);
  const supportsItemsPerRow =
    display.itemsPerRow.supportedPresentations.includes(activePresentation);
  const cardClassName = compact ? "self-start" : "h-full p-3";
  const listboxPresentation = compact
    ? {
        layout: "inline",
        controlSize: "compact",
        sizing: "content",
        className: `flex-wrap ${COMPACT_LISTBOX_ROW_CLASS_NAME}`,
        labelClassName: `${adminFormLabelClassName()} [&>[data-admin-form-label-text]]:flex [&>[data-admin-form-label-text]]:items-center [&>[data-admin-form-label-text]]:gap-1`,
      } as const
    : { sizing: "full" } as const;
  const fieldLabel = (label: string, icon: AdminModuleTabIconName) => compact ? (
    <AdminFormControlHeader title={label} icon={<AdminModuleTabIcon name={icon} />} presentation="compact-inline" />
  ) : label;

  return (
    <div className={ADMIN_FORM_STACK_CLASS_NAME} data-collection-module-editor="">
      <ModuleEditorSection surface={section === "all" ? "panel" : "neutral"} header={section === "all" ? <AdminModuleSectionHeader id="collection-configuration" sectionHeading="إعدادات القائمة" icon="section" sectionHeaderPresentation="premium" sectionHeaderClassName={ADMIN_PREMIUM_HEADER_CHARCOAL_SURFACE_CLASS_NAME} /> : undefined}>


        <AdminFormGrid columns={compact && !supportsItemsPerRow ? 3 : 4}>
          <AdminCard presentation={compact ? "field" : undefined} className={cardClassName}>
            <AdminFormListboxSelect
              presentation="panel"
              name={selection.name}
              label={fieldLabel(selection.label, "categories")}
              defaultValue={selection.value}
              options={selection.options}
              required
              {...listboxPresentation}
            />
          </AdminCard>

          <AdminCard presentation={compact ? "field" : undefined} className={cardClassName}>
            <AdminFormListboxSelect
              presentation="panel"
              name="presentation"
              label={fieldLabel("طريقة العرض", "overview")}
              value={activePresentation}
              onChange={(value) =>
                setActivePresentation(value as Presentation)
              }
              options={presentation.options}
              required
              {...listboxPresentation}
            />
          </AdminCard>

          {supportsItemsPerRow ? (
            <AdminCard presentation={compact ? "field" : undefined} className={cardClassName}>
              <AdminFormListboxSelect
              presentation="panel"
                name="items_per_row"
                label={fieldLabel("عدد العناصر في الصف", "section")}
                value={String(itemsPerRow)}
                onChange={(value) =>
                  setItemsPerRow(Number(value) as ItemsPerRow)
                }
                options={display.itemsPerRow.options.map((option) => ({
                  value: String(option.value),
                  label: option.label,
                }))}
                required
                {...listboxPresentation}
              />
            </AdminCard>
          ) : (
            <input type="hidden" name="items_per_row" value={itemsPerRow} />
          )}

          <AdminCard presentation={compact ? "field" : undefined} className={cardClassName}>
            <AdminFormListboxSelect
              presentation="panel"
              name="item_limit"
              label={fieldLabel(display.itemLimit.label ?? "عدد العناصر التي يتم عرضها", "specifications")}
              defaultValue={String(display.itemLimit.value)}
              options={display.itemLimit.options.map((option) => ({
                value: String(option.value),
                label: option.label,
              }))}
              required
              {...listboxPresentation}
              className={compact ? COMPACT_LISTBOX_ROW_CLASS_NAME : undefined}
              labelClassName={compact ? `flex-1 ${listboxPresentation.labelClassName}` : undefined}
            />
          </AdminCard>
        </AdminFormGrid>
      </ModuleEditorSection>

      {section === "all" ? (
        <CollectionModuleDisplayFormattingFields display={display.overrides} compact={compact} />
      ) : null}
    </div>
  );
}
