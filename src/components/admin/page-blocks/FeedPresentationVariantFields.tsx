"use client";

import { useState, type ReactNode } from "react";

import type {
  FeedPresentationDensity,
  FeedPresentationLayout,
  FeedPresentationVariants,
  TopicsFeedType,
} from "../../../lib/feed-modules/types";
import { ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME, adminFormFieldClassName, adminFormLabelClassName } from "../../../lib/admin/admin-ui-styles";
import { MODULE_EDITOR_TERMINOLOGY } from "../../../lib/page-blocks/module-editor-presentation-contract";
import { AdminCard, AdminFormControlHeader, AdminFormField, AdminFormGrid, AdminFormListboxSelect } from "../ui";
import { AdminModuleTabIcon } from "../ui/AdminModuleTabs";
import AdminFormSwitch from "../ui/AdminFormSwitch";

const ALL_LAYOUT_OPTIONS = [
  { value: "slider", label: "Slider" },
  { value: "grid", label: "Grid" },
  { value: "list", label: "List" },
];
const STATIC_LAYOUT_OPTIONS = ALL_LAYOUT_OPTIONS.filter(
  ({ value }) => value !== "slider",
);
const DENSITY_OPTIONS = [1, 2, 3].map((value) => ({
  value: String(value),
  label: String(value),
}));

function VariantPanel({
  feedType,
  activeFeedType,
  children,
}: {
  feedType: TopicsFeedType;
  activeFeedType: TopicsFeedType;
  children: ReactNode;
}) {
  const active = feedType === activeFeedType;
  return (
    <div
      className={active ? "contents" : "hidden"}
      data-feed-presentation-controls-for={feedType}
      data-feed-presentation-controls-active={active ? "true" : "false"}
    >
      {children}
    </div>
  );
}

function NumberField({
  name,
  label,
  defaultValue,
  min = 1,
  max,
}: {
  name: string;
  label: string;
  defaultValue: number;
  min?: number;
  max?: number;
}) {
  return (
    <AdminCard presentation="field" contentAlignment="center">
      <AdminFormField
        layout="inline-compact-control"
        labelClassName={adminFormLabelClassName()}
        label={
          <AdminFormControlHeader
            title={label}
            icon={<AdminModuleTabIcon name="specifications" />}
            presentation="compact-inline"
          />
        }
      >
        <input
          name={name}
          aria-label={label}
          type="number"
          min={min}
          max={max}
          defaultValue={defaultValue}
          className={adminFormFieldClassName(ADMIN_FORM_NUMBER_INPUT_NO_SPINNERS_CLASS_NAME, "compact")}
        />
      </AdminFormField>
    </AdminCard>
  );
}

function DensityField({
  name,
  label,
  value,
}: {
  name: string;
  label: string;
  value: FeedPresentationDensity;
}) {
  return (
    <AdminCard presentation="field" contentAlignment="center">
      <AdminFormListboxSelect
        sizing="content"
        inlineControlWidth="intrinsic"
        controlSize="compact"
        labelClassName={adminFormLabelClassName()}
        layout="inline"
        name={name}
        label={<AdminFormControlHeader title={label} icon={<AdminModuleTabIcon name="overview" />} presentation="compact-inline" />}
        defaultValue={String(value)}
        options={DENSITY_OPTIONS}
      />
    </AdminCard>
  );
}

function SwitchField({
  name,
  label,
  defaultChecked,
}: {
  name: string;
  label: string;
  defaultChecked: boolean;
}) {
  return (
    <AdminCard presentation="field" contentAlignment="center">
      <AdminFormSwitch
        embedded
        embeddedLayout="inline"
        name={name}
        label={
          <AdminFormControlHeader
            presentation="compact-inline"
            icon={<AdminModuleTabIcon name="settings" />}
            title={label}
          />
        }
        defaultChecked={defaultChecked}
        uncheckedValue="false"
        value="true"
      />
    </AdminCard>
  );
}

function ListSettings({
  feedType,
  list,
  visible,
}: {
  feedType: TopicsFeedType;
  list: FeedPresentationVariants[TopicsFeedType]["list"];
  visible: boolean;
}) {
  return (
    <div className={visible ? "contents" : "hidden"} data-feed-list-settings-for={feedType}>
      <>
        <NumberField
          name={`${feedType}_list_items_per_group`}
          label="عدد العناصر في المجموعة"
          defaultValue={list.itemsPerGroup}
        />
        <SwitchField
          name={`${feedType}_list_show_dots`}
          label="إظهار مؤشرات التنقل"
          defaultChecked={list.showDots}
        />
        <NumberField
          name={`${feedType}_list_interval_seconds`}
          label="مدة الانتقال بالثواني"
          defaultValue={list.intervalSeconds}
          min={3}
          max={60}
        />
      </>
    </div>
  );
}

function LatestFields({
  activeFeedType,
  config,
}: {
  activeFeedType: TopicsFeedType;
  config: FeedPresentationVariants["latest"];
}) {
  const [layout, setLayout] = useState<FeedPresentationLayout>(config.layout);
  return (
    <VariantPanel feedType="latest" activeFeedType={activeFeedType}>
      <>
        <AdminCard presentation="field" contentAlignment="center">
          <AdminFormListboxSelect
            sizing="content"
            inlineControlWidth="intrinsic"
            controlSize="compact"
            labelClassName={adminFormLabelClassName()}
            layout="inline"
            name="latest_layout"
            label={<AdminFormControlHeader title={MODULE_EDITOR_TERMINOLOGY.displayLayout.labelAr} icon={<AdminModuleTabIcon name="section" />} presentation="compact-inline" />}
            value={layout}
            onChange={(value) => setLayout(value as FeedPresentationLayout)}
            options={ALL_LAYOUT_OPTIONS}
          />
        </AdminCard>
        <div className={layout !== "list" ? "contents" : "hidden"}>
          <DensityField
            name="latest_density"
            label={layout === "slider" ? "عدد الكروت الظاهرة" : "عدد أعمدة الشبكة"}
            value={config.density}
          />
        </div>
        <div className={layout === "slider" ? "contents" : "hidden"}>
          <SwitchField name="latest_show_arrows" label="إظهار الأسهم" defaultChecked={config.showArrows} />
          <SwitchField name="latest_show_dots" label="إظهار النقاط" defaultChecked={config.showDots} />
        </div>
      </>
      <ListSettings feedType="latest" list={config.list} visible={layout === "list"} />
    </VariantPanel>
  );
}

function StaticFields({
  feedType,
  activeFeedType,
  config,
}: {
  feedType: "popular" | "categories";
  activeFeedType: TopicsFeedType;
  config: FeedPresentationVariants["popular"] | FeedPresentationVariants["categories"];
}) {
  const [layout, setLayout] = useState<"list" | "grid">(config.layout);
  return (
    <VariantPanel feedType={feedType} activeFeedType={activeFeedType}>
      <>
        <AdminCard presentation="field" contentAlignment="center">
          <AdminFormListboxSelect
            sizing="content"
            inlineControlWidth="intrinsic"
            controlSize="compact"
            labelClassName={adminFormLabelClassName()}
            layout="inline"
            name={`${feedType}_layout`}
            label={<AdminFormControlHeader title={MODULE_EDITOR_TERMINOLOGY.displayLayout.labelAr} icon={<AdminModuleTabIcon name="section" />} presentation="compact-inline" />}
            value={layout}
            onChange={(value) => setLayout(value as "list" | "grid")}
            options={STATIC_LAYOUT_OPTIONS}
          />
        </AdminCard>
        <div className={layout === "grid" ? "contents" : "hidden"}>
          <DensityField
            name={`${feedType}_columns`}
            label="عدد أعمدة الشبكة"
            value={config.columns}
          />
        </div>
      </>
      <ListSettings feedType={feedType} list={config.list} visible={layout === "list"} />
    </VariantPanel>
  );
}

function SeriesFields({
  activeFeedType,
  config,
}: {
  activeFeedType: TopicsFeedType;
  config: FeedPresentationVariants["series"];
}) {
  const [layout, setLayout] = useState<FeedPresentationLayout>(config.layout);
  return (
    <VariantPanel feedType="series" activeFeedType={activeFeedType}>
      <>
        <AdminCard presentation="field" contentAlignment="center">
          <AdminFormListboxSelect
            sizing="content"
            inlineControlWidth="intrinsic"
            controlSize="compact"
            labelClassName={adminFormLabelClassName()}
            layout="inline"
            name="series_layout"
            label={<AdminFormControlHeader title={MODULE_EDITOR_TERMINOLOGY.displayLayout.labelAr} icon={<AdminModuleTabIcon name="section" />} presentation="compact-inline" />}
            value={layout}
            onChange={(value) => setLayout(value as FeedPresentationLayout)}
            options={ALL_LAYOUT_OPTIONS}
          />
        </AdminCard>
        <div className={layout === "grid" ? "contents" : "hidden"}>
          <DensityField name="series_columns" label="عدد أعمدة الشبكة" value={config.columns} />
        </div>
        <div className={layout === "slider" ? "contents" : "hidden"}>
          <SwitchField name="series_show_arrows" label="إظهار الأسهم" defaultChecked={config.showArrows} />
        </div>
      </>
      <ListSettings feedType="series" list={config.list} visible={layout === "list"} />
    </VariantPanel>
  );
}

export default function FeedPresentationVariantFields({
  activeFeedType,
  variants,
  limit,
  maxLimit,
}: {
  activeFeedType: TopicsFeedType;
  variants: FeedPresentationVariants;
  limit: number;
  maxLimit: number;
}) {
  return (
    <div
      data-feed-presentation-controls=""
      data-feed-presentation-active-type={activeFeedType}
    >
      <AdminFormGrid columns={3} presentation="equal-height-columns" density="sections">
        <NumberField
          name="limit"
          label={MODULE_EDITOR_TERMINOLOGY.itemCount.labelAr}
          defaultValue={limit}
          max={maxLimit}
        />
        <LatestFields activeFeedType={activeFeedType} config={variants.latest} />
        <StaticFields feedType="popular" activeFeedType={activeFeedType} config={variants.popular} />
        <StaticFields feedType="categories" activeFeedType={activeFeedType} config={variants.categories} />
        <SeriesFields activeFeedType={activeFeedType} config={variants.series} />
      </AdminFormGrid>
    </div>
  );
}
