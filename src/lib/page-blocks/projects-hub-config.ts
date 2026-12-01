/**
 * Typed config shared by Projects Hub Admin editors and the public `/projects` renderer.
 */

import { parseConfiguredCmsImageUrl } from "../admin/media-storage-adapter";

import type { Json } from "../database.types";
import {
  resolvePageBlockTextFormat,
  type PageBlockTextFormattingConfig,
} from "./configs";
import {
  normalizeHeroElementOrder,
  parseHeroContentControlsFormData,
  PROJECT_HERO_ACTION_KEYS,
  PROJECTS_HUB_HERO_ELEMENT_KEYS,
  resolveHeroContentControls,
  type HeroContentControls,
  type HeroElementKey,
} from "../hero/hero-content-controls";

export const PROJECTS_HUB_HERO_SELECTION_MODES = ["domain_projects"] as const;
export type ProjectsHubHeroSelectionMode = (typeof PROJECTS_HUB_HERO_SELECTION_MODES)[number];
export const PROJECTS_HUB_HERO_PROJECT_TYPES = ["residential", "commercial", "both"] as const;
export type ProjectsHubHeroProjectType = (typeof PROJECTS_HUB_HERO_PROJECT_TYPES)[number];
/** The module adopts the platform variant; visual selection is renderer-owned. */
export const PROJECTS_HUB_HERO_VARIANTS = ["projects-hub"] as const;
export type ProjectsHubHeroVariant = (typeof PROJECTS_HUB_HERO_VARIANTS)[number];
export { PROJECTS_HUB_HERO_ELEMENT_KEYS } from "../hero/hero-content-controls";

export function normalizeProjectsHubHeroElementOrder(raw: unknown): HeroElementKey[] {
  return normalizeHeroElementOrder(raw, PROJECTS_HUB_HERO_ELEMENT_KEYS);
}

export const PROJECTS_HUB_FEATURED_SELECTION_MODES = ["featured_flag"] as const;
export type ProjectsHubFeaturedSelectionMode = (typeof PROJECTS_HUB_FEATURED_SELECTION_MODES)[number];

export const PROJECTS_HUB_FILTER_IDS = ["all", "residential", "commercial"] as const;
export type ProjectsHubFilterId = (typeof PROJECTS_HUB_FILTER_IDS)[number];

export const PROJECTS_HUB_VIEW_MODES = ["list", "cards"] as const;
export type ProjectsHubViewMode = (typeof PROJECTS_HUB_VIEW_MODES)[number];

export const PROJECTS_HUB_SORT_MODES = ["homepage_order"] as const;
export type ProjectsHubSortMode = (typeof PROJECTS_HUB_SORT_MODES)[number];

export const PROJECTS_HUB_DEFAULT_MAP_IMAGE = "";

export type ProjectsHubMapPinConfig = {
  code: string;
  district: string;
  right: string;
  top: string;
};

export type ProjectsHubHeroModuleConfig = {
  selectionMode: ProjectsHubHeroSelectionMode;
  projectType: ProjectsHubHeroProjectType;
  variant: ProjectsHubHeroVariant;
  limit: number;
  autoplayMs: number;
  emptyState: string | null;
  primaryCtaLabel: string;
} & HeroContentControls;

export type ProjectsHubFeaturedModuleConfig = PageBlockTextFormattingConfig & {
  selectionMode: ProjectsHubFeaturedSelectionMode;
  title: string;
  subtitle: string;
  showTitle: boolean;
  showSubtitle: boolean;
  showProjectImage: boolean;
  showProjectCode: boolean;
  showProjectName: boolean;
  showProjectDescription: boolean;
  showProjectType: boolean;
  showProjectLocation: boolean;
  showExploreButton: boolean;
  showSliderDots: boolean;
  limit: number | null;
  autoplayMs: number;
};

export type ProjectsHubListingModuleConfig = PageBlockTextFormattingConfig & {
  eyebrow: string;
  title: string;
  showEyebrow: boolean;
  showTitle: boolean;
  /** Filters remain derived from loaded project types — not Admin-selected. */
  defaultFilter: ProjectsHubFilterId;
  visibleFilters: ProjectsHubFilterId[];
  showFilterBar: boolean;
  showProjectImage: boolean;
  showProjectCode: boolean;
  showProjectName: boolean;
  showProjectDescription: boolean;
  showProjectType: boolean;
  showProjectLocation: boolean;
  showExploreButton: boolean;
  defaultView: ProjectsHubViewMode;
  pageSize: number;
  sort: ProjectsHubSortMode;
  showViewToggle: boolean;
  showPagination: boolean;
  showProjectCount: boolean;
};

export type ProjectsHubMapModuleConfig = PageBlockTextFormattingConfig & {
  title: string;
  mapImage: string;
  exploreButtonLabel: string;
  mapPins: ProjectsHubMapPinConfig[];
};

export type ProjectsHubPublicConfigFailureReason =
  | "config_not_object"
  | "config_incomplete"
  | "config_invalid";

export type ProjectsHubPublicConfigParseResult<T> =
  | { ok: true; value: T }
  | { ok: false; reason: ProjectsHubPublicConfigFailureReason };

export const PROJECTS_HUB_HERO_KEYS = [
  "selectionMode",
  "projectType",
  "variant",
  "limit",
  "autoplayMs",
  "emptyState",
  "primaryCtaLabel",
  "showEyebrow",
  "eyebrowBold",
  "eyebrowAlignment",
  "showTitle",
  "titleBold",
  "titleAlignment",
  "showHighlight",
  "highlightBold",
  "highlightAlignment",
  "showSubtitle",
  "subtitleBold",
  "subtitleAlignment",
  "showDescription",
  "descriptionAlignment",
  "showCta",
  "ctaBold",
  "ctaAlignment",
  "heroElementOrder",
] as const;

/** Removed parallel Projects Hub Hero keys; purged when the canonical editor next saves. */
export const PROJECTS_HUB_HERO_LEGACY_KEYS = [
  "projectReferences",
  "exploreLabel",
  "exploreHref",
  "showExploreLink",
  "showExplore",
  "exploreAlignment",
  "project_references",
  "explore_label",
  "explore_href",
  "show_explore_link",
  "show_explore",
  "explore_alignment",
] as const;
export const PROJECTS_HUB_FEATURED_KEYS = [
  "selectionMode",
  "title",
  "subtitle",
  "showTitle",
  "showSubtitle",
  "showProjectImage",
  "showProjectCode",
  "showProjectName",
  "showProjectDescription",
  "showProjectType",
  "showProjectLocation",
  "showExploreButton",
  "showSliderDots",
  "limit",
  "autoplayMs",
  "titleBold",
  "titleAlignment",
  "subtitleBold",
  "subtitleAlignment",
] as const;
export const PROJECTS_HUB_LISTING_KEYS = [
  "eyebrow",
  "title",
  "showEyebrow",
  "showTitle",
  "defaultFilter",
  "visibleFilters",
  "showFilterBar",
  "showProjectImage",
  "showProjectCode",
  "showProjectName",
  "showProjectDescription",
  "showProjectType",
  "showProjectLocation",
  "showExploreButton",
  "defaultView",
  "pageSize",
  "sort",
  "showViewToggle",
  "showPagination",
  "showProjectCount",
  "eyebrowBold",
  "eyebrowAlignment",
  "titleBold",
  "titleAlignment",
] as const;
export const PROJECTS_HUB_MAP_KEYS = [
  "title",
  "mapImage",
  "exploreButtonLabel",
  "mapPins",
  "showTitle",
  "titleBold",
  "titleAlignment",
] as const;

export function isProjectsHubHeroTemplate(slug: string, variant?: string | null) {
  return slug === "projects-hub-hero" || variant === "projects-hub-hero";
}

export function isProjectsHubFeaturedTemplate(slug: string, variant?: string | null) {
  return slug === "projects-hub-featured" || variant === "projects-hub-featured";
}

export function isProjectsHubListingTemplate(slug: string, variant?: string | null) {
  return slug === "projects-hub-listing" || variant === "projects-hub-listing";
}

export function isProjectsHubMapTemplate(slug: string, variant?: string | null) {
  return slug === "projects-hub-map" || variant === "projects-hub-map";
}

export function isProjectsHubTemplate(slug: string, variant?: string | null) {
  return (
    isProjectsHubHeroTemplate(slug, variant) ||
    isProjectsHubFeaturedTemplate(slug, variant) ||
    isProjectsHubListingTemplate(slug, variant) ||
    isProjectsHubMapTemplate(slug, variant)
  );
}

function asRecord(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
}

function readText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function readPositiveInt(value: unknown, fallback: number) {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) return Math.floor(value);
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed) && parsed > 0) return Math.floor(parsed);
  }
  return fallback;
}

function readNullablePositiveInt(value: unknown): number | null {
  if (value == null || value === "") return null;
  if (typeof value === "number" && Number.isFinite(value) && value > 0) return Math.floor(value);
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed) && parsed > 0) return Math.floor(parsed);
  }
  return null;
}

function isFilterId(value: string): value is ProjectsHubFilterId {
  return (PROJECTS_HUB_FILTER_IDS as readonly string[]).includes(value);
}

/** Missing keys resolve to current public Listing defaults (visible = true). */
function readShowFlag(value: unknown, fallback = true) {
  if (typeof value === "boolean") return value;
  if (value === "false" || value === "0") return false;
  if (value === "true" || value === "1") return true;
  return fallback;
}

export function asProjectsHubHeroConfig(raw: unknown): ProjectsHubHeroModuleConfig {
  const config = asRecord(raw);
  const controls = resolveHeroContentControls(config);
  const selectionMode = readText(config.selectionMode);
  const projectTypeRaw = readText(config.projectType);
  return {
    selectionMode: PROJECTS_HUB_HERO_SELECTION_MODES.includes(selectionMode as ProjectsHubHeroSelectionMode)
      ? (selectionMode as ProjectsHubHeroSelectionMode)
      : "domain_projects",
    projectType: PROJECTS_HUB_HERO_PROJECT_TYPES.includes(projectTypeRaw as ProjectsHubHeroProjectType)
      ? (projectTypeRaw as ProjectsHubHeroProjectType)
      : "residential",
    variant: "projects-hub",
    limit: Math.min(12, readPositiveInt(config.limit, 6)),
    autoplayMs: readPositiveInt(config.autoplayMs, 6000),
    emptyState: config.emptyState == null || config.emptyState === "" ? null : readText(config.emptyState) || null,
    primaryCtaLabel:
      readText(config.primaryCtaLabel ?? config.primary_cta_label ?? config.exploreLabel ?? config.explore_label) ||
      "استكشف المشروع",
    ...controls,
    heroElementOrder: normalizeProjectsHubHeroElementOrder(
      config.heroElementOrder ?? config.hero_element_order,
    ),
  };
}

/** One submitted Projects-source contract for Content-backed and Hero Templates. */
export function parseProjectsHubHeroFormData(formData: FormData): ProjectsHubHeroModuleConfig {
  const text = (name: string) => String(formData.get(name) ?? "").trim();
  const selectionMode = text("selection_mode") as ProjectsHubHeroSelectionMode;
  if (!PROJECTS_HUB_HERO_SELECTION_MODES.includes(selectionMode)) {
    throw new Error("طريقة اختيار شرائح الهيرو غير مدعومة.");
  }
  const projectType = text("project_type");
  if (!(PROJECTS_HUB_HERO_PROJECT_TYPES as readonly string[]).includes(projectType)) {
    throw new Error("نوع مشروعات الهيرو غير مدعوم.");
  }
  const variant = text("hero_variant");
  if (!(PROJECTS_HUB_HERO_VARIANTS as readonly string[]).includes(variant)) {
    throw new Error("نسخة عرض الهيرو غير مدعومة.");
  }
  const limit = Number(text("limit") || 6);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 12) {
    throw new Error("عدد شرائح الهيرو يجب أن يكون بين 1 و12.");
  }
  const autoplayMs = assertAutoplayMs(Number(text("autoplay_ms") || 6000));
  const emptyRaw = text("empty_state");
  const emptyState = emptyRaw ? assertSafePlainText(emptyRaw, "نص الحالة الفارغة", 400) : null;
  const controls = parseHeroContentControlsFormData(formData, { allowedElementKeys: PROJECTS_HUB_HERO_ELEMENT_KEYS });
  return {
    selectionMode,
    projectType: projectType as ProjectsHubHeroModuleConfig["projectType"],
    variant: variant as ProjectsHubHeroModuleConfig["variant"],
    limit,
    autoplayMs,
    emptyState,
    primaryCtaLabel: assertSafePlainText(text("primary_cta_label") || "استكشف المشروع", "نص زر الإجراء", 100),
    ...controls,
  };
}

export function asProjectsHubFeaturedConfig(raw: unknown): ProjectsHubFeaturedModuleConfig {
  const config = asRecord(raw);
  const selectionMode = readText(config.selectionMode);
  const titleFormat = resolvePageBlockTextFormat(config, "title", { bold: true });
  const subtitleFormat = resolvePageBlockTextFormat(config, "subtitle");
  return {
    selectionMode: PROJECTS_HUB_FEATURED_SELECTION_MODES.includes(
      selectionMode as ProjectsHubFeaturedSelectionMode,
    )
      ? (selectionMode as ProjectsHubFeaturedSelectionMode)
      : "featured_flag",
    title: readText(config.title) || "مشروع مميز",
    subtitle: readText(config.subtitle) || "اختيار يعكس مسار التنفيذ على الأرض",
    showTitle: readShowFlag(config.showTitle ?? config.show_title),
    showSubtitle: readShowFlag(config.showSubtitle ?? config.show_subtitle),
    showProjectImage: readShowFlag(config.showProjectImage ?? config.show_project_image),
    showProjectCode: readShowFlag(config.showProjectCode ?? config.show_project_code),
    showProjectName: readShowFlag(config.showProjectName ?? config.show_project_name),
    showProjectDescription: readShowFlag(config.showProjectDescription ?? config.show_project_description),
    showProjectType: readShowFlag(config.showProjectType ?? config.show_project_type),
    showProjectLocation: readShowFlag(config.showProjectLocation ?? config.show_project_location),
    showExploreButton: readShowFlag(config.showExploreButton ?? config.show_explore_button),
    showSliderDots: readShowFlag(config.showSliderDots ?? config.show_slider_dots),
    limit: readNullablePositiveInt(config.limit),
    autoplayMs: readPositiveInt(config.autoplayMs, 6000),
    titleBold: titleFormat.bold,
    titleAlignment: titleFormat.alignment,
    subtitleBold: subtitleFormat.bold,
    subtitleAlignment: subtitleFormat.alignment,
  };
}

export function asProjectsHubListingConfig(raw: unknown): ProjectsHubListingModuleConfig {
  const config = asRecord(raw);
  const eyebrowFormat = resolvePageBlockTextFormat(config, "eyebrow");
  const titleFormat = resolvePageBlockTextFormat(config, "title", { bold: true });
  // Chips are derived from loaded project types on the public page; keep registry keys for compat.
  const visibleRaw = Array.isArray(config.visibleFilters) ? config.visibleFilters : ["all", "residential", "commercial"];
  const visibleFilters = visibleRaw
    .map((item) => readText(item))
    .filter(isFilterId);
  const filters = visibleFilters.length ? visibleFilters : (["all", "residential", "commercial"] as ProjectsHubFilterId[]);
  const defaultViewRaw = readText(config.defaultView);
  const sortRaw = readText(config.sort);

  return {
    eyebrow: readText(config.eyebrow) || "Projects Index",
    title: readText(config.title) || "جميع المشروعات",
    showEyebrow: readShowFlag(config.showEyebrow ?? config.show_eyebrow),
    showTitle: readShowFlag(config.showTitle ?? config.show_title),
    defaultFilter: isFilterId(readText(config.defaultFilter)) && filters.includes(readText(config.defaultFilter) as ProjectsHubFilterId)
      ? (readText(config.defaultFilter) as ProjectsHubFilterId)
      : filters[0],
    visibleFilters: filters.length ? filters : (["all", "residential", "commercial"] as ProjectsHubFilterId[]),
    showFilterBar: readShowFlag(config.showFilterBar ?? config.show_filter_bar),
    showProjectImage: readShowFlag(config.showProjectImage ?? config.show_project_image),
    showProjectCode: readShowFlag(config.showProjectCode ?? config.show_project_code),
    showProjectName: readShowFlag(config.showProjectName ?? config.show_project_name),
    showProjectDescription: readShowFlag(config.showProjectDescription ?? config.show_project_description),
    showProjectType: readShowFlag(config.showProjectType ?? config.show_project_type),
    showProjectLocation: readShowFlag(config.showProjectLocation ?? config.show_project_location),
    showExploreButton: readShowFlag(config.showExploreButton ?? config.show_explore_button),
    defaultView: PROJECTS_HUB_VIEW_MODES.includes(defaultViewRaw as ProjectsHubViewMode)
      ? (defaultViewRaw as ProjectsHubViewMode)
      : "list",
    pageSize: readPositiveInt(config.pageSize, 6),
    sort: PROJECTS_HUB_SORT_MODES.includes(sortRaw as ProjectsHubSortMode)
      ? (sortRaw as ProjectsHubSortMode)
      : "homepage_order",
    showViewToggle: readShowFlag(config.showViewToggle ?? config.show_view_toggle),
    showPagination: readShowFlag(config.showPagination ?? config.show_pagination),
    showProjectCount: readShowFlag(config.showProjectCount ?? config.show_project_count),
    eyebrowBold: eyebrowFormat.bold,
    eyebrowAlignment: eyebrowFormat.alignment,
    titleBold: titleFormat.bold,
    titleAlignment: titleFormat.alignment,
  };
}

export function asProjectsHubMapConfig(raw: unknown): ProjectsHubMapModuleConfig {
  const config = asRecord(raw);
  const titleFormat = resolvePageBlockTextFormat(config, "title", { bold: true });
  const pinsRaw = Array.isArray(config.mapPins) ? config.mapPins : [];
  const mapPins = pinsRaw
    .map((item) => {
      const row = asRecord(item);
      const code = readText(row.code);
      const district = readText(row.district);
      const right = readText(row.right);
      const top = readText(row.top);
      if (!code && !district && !right && !top) return null;
      return { code, district, right, top };
    })
    .filter(Boolean) as ProjectsHubMapPinConfig[];

  return {
    title: readText(config.title) || "مشروعاتنا على الخريطة",
    mapImage: readText(config.mapImage) || PROJECTS_HUB_DEFAULT_MAP_IMAGE,
    exploreButtonLabel: readText(config.exploreButtonLabel) || "استكشف على الخريطة",
    mapPins,
    showTitle: titleFormat.visible,
    titleBold: titleFormat.bold,
    titleAlignment: titleFormat.alignment,
  };
}

const LEGACY_PROJECTS_HUB_HERO_SELECTION_MODE =
  "auto_residential_with_media";
const PUBLIC_TEXT_ALIGNMENTS = ["right", "center", "left"] as const;
const PUBLIC_DESCRIPTION_ALIGNMENTS = [
  ...PUBLIC_TEXT_ALIGNMENTS,
  "justify",
] as const;

function hasOwn(config: Record<string, unknown>, key: string) {
  return Object.prototype.hasOwnProperty.call(config, key);
}

function hasRequiredKeys(
  config: Record<string, unknown>,
  keys: readonly string[],
) {
  return keys.every((key) => hasOwn(config, key));
}

function publicConfigRecord(
  raw: unknown,
): ProjectsHubPublicConfigParseResult<Record<string, unknown>> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, reason: "config_not_object" };
  }
  return { ok: true, value: raw as Record<string, unknown> };
}

function isSafeRequiredText(value: unknown, label: string, maxLength: number) {
  if (typeof value !== "string" || !value.trim()) return false;
  try {
    assertSafePlainText(value, label, maxLength);
    return true;
  } catch {
    return false;
  }
}

function hasValidOptionalBooleans(
  config: Record<string, unknown>,
  keys: readonly string[],
) {
  return keys.every(
    (key) => !hasOwn(config, key) || typeof config[key] === "boolean",
  );
}

function hasValidOptionalAlignments(
  config: Record<string, unknown>,
  fields: ReadonlyArray<{
    key: string;
    values: readonly string[];
  }>,
) {
  return fields.every(({ key, values }) => {
    if (!hasOwn(config, key)) return true;
    const value = config[key];
    return typeof value === "string" && values.includes(value);
  });
}

function hasValidOptionalOrder(
  config: Record<string, unknown>,
  keys: readonly string[],
  allowedValues: readonly string[],
  aliases: Readonly<Record<string, string>> = {},
) {
  return keys.every((key) => {
    if (!hasOwn(config, key)) return true;
    const value = config[key];
    if (!Array.isArray(value) || value.length !== allowedValues.length) {
      return false;
    }
    const normalized = value.map((item) =>
      typeof item === "string" ? (aliases[item] ?? item) : "",
    );
    return (
      normalized.every((item) => allowedValues.includes(item)) &&
      new Set(normalized).size === allowedValues.length
    );
  });
}

function isValidAutoplay(value: unknown) {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1000 &&
    value <= 60000
  );
}

function isValidPageSize(value: unknown, max = 48) {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= max
  );
}

/**
 * Strict public decoder for the Projects Hub Hero.
 *
 * The original Projects Hub seed used `auto_residential_with_media` before
 * projectType/variant/limit became authored fields. That one known value is
 * decoded as the historical residential contract; arbitrary unknown values
 * are never promoted through the Admin editor's tolerant defaults.
 */
export function parseProjectsHubHeroPublicConfig(
  raw: unknown,
): ProjectsHubPublicConfigParseResult<ProjectsHubHeroModuleConfig> {
  const record = publicConfigRecord(raw);
  if (!record.ok) return record;
  const config = record.value;
  const selectionMode = readText(config.selectionMode);
  const isLegacy = selectionMode === LEGACY_PROJECTS_HUB_HERO_SELECTION_MODE;
  const requiredKeys = isLegacy
    ? (["selectionMode", "autoplayMs", "emptyState"] as const)
    : ([
        "selectionMode",
        "projectType",
        "variant",
        "limit",
        "autoplayMs",
        "emptyState",
      ] as const);
  const submittedCtaLabel =
    config.primaryCtaLabel ??
    config.primary_cta_label ??
    config.exploreLabel ??
    config.explore_label;

  if (
    !hasRequiredKeys(config, requiredKeys) ||
    (!isLegacy && submittedCtaLabel == null)
  ) {
    return { ok: false, reason: "config_incomplete" };
  }
  if (
    (!isLegacy &&
      !PROJECTS_HUB_HERO_SELECTION_MODES.includes(
        selectionMode as ProjectsHubHeroSelectionMode,
      )) ||
    (hasOwn(config, "projectType") &&
      !PROJECTS_HUB_HERO_PROJECT_TYPES.includes(
        readText(config.projectType) as ProjectsHubHeroProjectType,
      )) ||
    (isLegacy &&
      hasOwn(config, "projectType") &&
      readText(config.projectType) !== "residential") ||
    (hasOwn(config, "variant") &&
      !PROJECTS_HUB_HERO_VARIANTS.includes(
        readText(config.variant) as ProjectsHubHeroVariant,
      )) ||
    (hasOwn(config, "limit") && !isValidPageSize(config.limit, 12)) ||
    !isValidAutoplay(config.autoplayMs) ||
    (config.emptyState !== null &&
      config.emptyState !== "" &&
      !isSafeRequiredText(config.emptyState, "نص الحالة الفارغة", 400)) ||
    (submittedCtaLabel != null &&
      !isSafeRequiredText(submittedCtaLabel, "نص زر الإجراء", 100)) ||
    !hasValidOptionalBooleans(config, [
      "showEyebrow",
      "eyebrowBold",
      "showTitle",
      "titleBold",
      "showHighlight",
      "highlightBold",
      "showSubtitle",
      "subtitleBold",
      "showDescription",
      "descriptionBold",
      "description_bold",
      "showCta",
      "show_cta",
      "showExploreLink",
      "show_explore_link",
      "showExplore",
      "show_explore",
      "ctaBold",
      "cta_bold",
      "showProjectDownloadAction",
      "show_project_download_action",
      "showProjectTrackingAction",
      "show_project_tracking_action",
      "showProjectReservationAction",
      "show_project_reservation_action",
    ]) ||
    !hasValidOptionalAlignments(config, [
      { key: "eyebrowAlignment", values: PUBLIC_TEXT_ALIGNMENTS },
      { key: "titleAlignment", values: PUBLIC_TEXT_ALIGNMENTS },
      { key: "highlightAlignment", values: PUBLIC_TEXT_ALIGNMENTS },
      { key: "subtitleAlignment", values: PUBLIC_TEXT_ALIGNMENTS },
      { key: "descriptionAlignment", values: PUBLIC_DESCRIPTION_ALIGNMENTS },
      { key: "ctaAlignment", values: PUBLIC_TEXT_ALIGNMENTS },
      { key: "cta_alignment", values: PUBLIC_TEXT_ALIGNMENTS },
      { key: "exploreAlignment", values: PUBLIC_TEXT_ALIGNMENTS },
      { key: "explore_alignment", values: PUBLIC_TEXT_ALIGNMENTS },
    ]) ||
    !hasValidOptionalOrder(
      config,
      ["heroElementOrder", "hero_element_order"],
      PROJECTS_HUB_HERO_ELEMENT_KEYS,
      { explore: "cta" },
    ) ||
    !hasValidOptionalOrder(
      config,
      ["projectActionOrder", "project_action_order"],
      PROJECT_HERO_ACTION_KEYS,
    )
  ) {
    return { ok: false, reason: "config_invalid" };
  }

  return { ok: true, value: asProjectsHubHeroConfig(config) };
}

/**
 * Display switches and typography were added after the original seed and stay
 * optional for backwards compatibility. The original semantic fields remain
 * mandatory and are validated without fallback substitution.
 */
export function parseProjectsHubFeaturedPublicConfig(
  raw: unknown,
): ProjectsHubPublicConfigParseResult<ProjectsHubFeaturedModuleConfig> {
  const record = publicConfigRecord(raw);
  if (!record.ok) return record;
  const config = record.value;
  if (
    !hasRequiredKeys(config, [
      "selectionMode",
      "title",
      "subtitle",
      "limit",
      "autoplayMs",
    ])
  ) {
    return { ok: false, reason: "config_incomplete" };
  }
  const selectionMode = readText(config.selectionMode);
  if (
    !PROJECTS_HUB_FEATURED_SELECTION_MODES.includes(
      selectionMode as ProjectsHubFeaturedSelectionMode,
    ) ||
    !isSafeRequiredText(config.title, "العنوان", 120) ||
    !isSafeRequiredText(config.subtitle, "العنوان الفرعي", 240) ||
    (config.limit !== null && !isValidPageSize(config.limit)) ||
    !isValidAutoplay(config.autoplayMs) ||
    !hasValidOptionalBooleans(config, [
      "showTitle",
      "show_title",
      "showSubtitle",
      "show_subtitle",
      "showProjectImage",
      "show_project_image",
      "showProjectCode",
      "show_project_code",
      "showProjectName",
      "show_project_name",
      "showProjectDescription",
      "show_project_description",
      "showProjectType",
      "show_project_type",
      "showProjectLocation",
      "show_project_location",
      "showExploreButton",
      "show_explore_button",
      "showSliderDots",
      "show_slider_dots",
      "titleBold",
      "title_bold",
      "subtitleBold",
      "subtitle_bold",
    ]) ||
    !hasValidOptionalAlignments(config, [
      { key: "titleAlignment", values: PUBLIC_TEXT_ALIGNMENTS },
      { key: "title_alignment", values: PUBLIC_TEXT_ALIGNMENTS },
      { key: "subtitleAlignment", values: PUBLIC_TEXT_ALIGNMENTS },
      { key: "subtitle_alignment", values: PUBLIC_TEXT_ALIGNMENTS },
    ])
  ) {
    return { ok: false, reason: "config_invalid" };
  }
  return { ok: true, value: asProjectsHubFeaturedConfig(config) };
}

export function parseProjectsHubListingPublicConfig(
  raw: unknown,
): ProjectsHubPublicConfigParseResult<ProjectsHubListingModuleConfig> {
  const record = publicConfigRecord(raw);
  if (!record.ok) return record;
  const config = record.value;
  if (
    !hasRequiredKeys(config, [
      "eyebrow",
      "title",
      "defaultFilter",
      "visibleFilters",
      "defaultView",
      "pageSize",
      "sort",
    ])
  ) {
    return { ok: false, reason: "config_incomplete" };
  }

  const visibleFilters = Array.isArray(config.visibleFilters)
    ? config.visibleFilters
    : [];
  const defaultFilter = readText(config.defaultFilter);
  if (
    !isSafeRequiredText(config.eyebrow, "النص التمهيدي", 80) ||
    !isSafeRequiredText(config.title, "عنوان القسم", 120) ||
    visibleFilters.length === 0 ||
    visibleFilters.some(
      (filter) =>
        typeof filter !== "string" ||
        !isFilterId(filter),
    ) ||
    !isFilterId(defaultFilter) ||
    !visibleFilters.includes(defaultFilter) ||
    !PROJECTS_HUB_VIEW_MODES.includes(
      readText(config.defaultView) as ProjectsHubViewMode,
    ) ||
    !isValidPageSize(config.pageSize) ||
    !PROJECTS_HUB_SORT_MODES.includes(
      readText(config.sort) as ProjectsHubSortMode,
    ) ||
    !hasValidOptionalBooleans(config, [
      "showEyebrow",
      "show_eyebrow",
      "showTitle",
      "show_title",
      "showFilterBar",
      "show_filter_bar",
      "showProjectImage",
      "show_project_image",
      "showProjectCode",
      "show_project_code",
      "showProjectName",
      "show_project_name",
      "showProjectDescription",
      "show_project_description",
      "showProjectType",
      "show_project_type",
      "showProjectLocation",
      "show_project_location",
      "showExploreButton",
      "show_explore_button",
      "showViewToggle",
      "show_view_toggle",
      "showPagination",
      "show_pagination",
      "showProjectCount",
      "show_project_count",
      "eyebrowBold",
      "eyebrow_bold",
      "titleBold",
      "title_bold",
    ]) ||
    !hasValidOptionalAlignments(config, [
      { key: "eyebrowAlignment", values: PUBLIC_TEXT_ALIGNMENTS },
      { key: "eyebrow_alignment", values: PUBLIC_TEXT_ALIGNMENTS },
      { key: "titleAlignment", values: PUBLIC_TEXT_ALIGNMENTS },
      { key: "title_alignment", values: PUBLIC_TEXT_ALIGNMENTS },
    ])
  ) {
    return { ok: false, reason: "config_invalid" };
  }
  return { ok: true, value: asProjectsHubListingConfig(config) };
}

export function parseProjectsHubMapPublicConfig(
  raw: unknown,
): ProjectsHubPublicConfigParseResult<ProjectsHubMapModuleConfig> {
  const record = publicConfigRecord(raw);
  if (!record.ok) return record;
  const config = record.value;
  if (
    !hasRequiredKeys(config, [
      "title",
      "mapImage",
      "exploreButtonLabel",
      "mapPins",
    ])
  ) {
    return { ok: false, reason: "config_incomplete" };
  }
  if (!Array.isArray(config.mapPins) || config.mapPins.length === 0) {
    return { ok: false, reason: "config_invalid" };
  }

  try {
    if (
      !isSafeRequiredText(config.title, "العنوان", 120) ||
      typeof config.mapImage !== "string" ||
      typeof config.exploreButtonLabel !== "string" ||
      !isSafeRequiredText(
        config.exploreButtonLabel,
        "نص زر الاستكشاف",
        80,
      ) ||
      !hasValidOptionalBooleans(config, [
        "showTitle",
        "show_title",
        "titleBold",
        "title_bold",
      ]) ||
      !hasValidOptionalAlignments(config, [
        { key: "titleAlignment", values: PUBLIC_TEXT_ALIGNMENTS },
        { key: "title_alignment", values: PUBLIC_TEXT_ALIGNMENTS },
      ])
    ) {
      return { ok: false, reason: "config_invalid" };
    }
    assertSafeCmsMediaPath(config.mapImage, "صورة الخريطة");
    for (const pin of config.mapPins) {
      if (!pin || typeof pin !== "object" || Array.isArray(pin)) {
        return { ok: false, reason: "config_invalid" };
      }
      const row = pin as Record<string, unknown>;
      if (
        typeof row.code !== "string" ||
        typeof row.district !== "string" ||
        typeof row.right !== "string" ||
        typeof row.top !== "string" ||
        !isSafeRequiredText(row.district, "المنطقة", 80)
      ) {
        return { ok: false, reason: "config_invalid" };
      }
      assertProjectCode(row.code);
      assertMapPercent(row.right, "Right %");
      assertMapPercent(row.top, "Top %");
    }
  } catch {
    return { ok: false, reason: "config_invalid" };
  }

  return { ok: true, value: asProjectsHubMapConfig(config) };
}

/** Merge typed fields onto existing config without dropping unknown top-level keys. */
export function mergeProjectsHubConfig<
  T extends { [Key in keyof T]: Json | undefined },
>(
  existing: Json | undefined,
  typedPatch: T,
  knownKeys: readonly (keyof T & string)[],
  removedKeys: readonly string[] = [],
): { [key: string]: Json | undefined } {
  const base: { [key: string]: Json | undefined } =
    existing && typeof existing === "object" && !Array.isArray(existing)
      ? { ...existing }
      : {};
  for (const key of knownKeys) {
    base[key] = typedPatch[key];
  }
  for (const key of removedKeys) {
    delete base[key];
  }
  return base;
}

const UNSAFE_MEDIA_PATTERN = /[<>`]|javascript:|data:|\s/i;

export function assertSafeCmsMediaPath(path: string, fieldLabel: string) {
  const trimmed = path.trim();
  if (!trimmed) {
    throw new Error(`${fieldLabel} مطلوب.`);
  }
  if (parseConfiguredCmsImageUrl(trimmed)) return trimmed;
  if (UNSAFE_MEDIA_PATTERN.test(trimmed) || trimmed.includes("://")) {
    throw new Error(`${fieldLabel} غير صالح.`);
  }
  if (!trimmed.startsWith("/images/") && !trimmed.startsWith("/files/")) {
    throw new Error(`${fieldLabel} يجب أن يبدأ بـ /images/ أو /files/.`);
  }
  return trimmed;
}

export function assertAutoplayMs(value: number) {
  if (!Number.isFinite(value) || value < 1000 || value > 60000) {
    throw new Error("مدة التشغيل التلقائي يجب أن تكون بين 1000 و 60000 مللي ثانية.");
  }
  return Math.floor(value);
}

export function assertPageSize(value: number) {
  if (!Number.isFinite(value) || value < 1 || value > 48) {
    throw new Error("حجم الصفحة يجب أن يكون بين 1 و 48.");
  }
  return Math.floor(value);
}

const PERCENT_PATTERN = /^\d+(\.\d+)?%$/;

export function assertMapPercent(value: string, fieldLabel: string) {
  const trimmed = value.trim();
  if (!PERCENT_PATTERN.test(trimmed)) {
    throw new Error(`${fieldLabel} يجب أن يكون نسبة مئوية مثل 20%.`);
  }
  return trimmed;
}

export function assertProjectCode(value: string) {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error("كود المشروع مطلوب لكل دبوس.");
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/.test(trimmed)) {
    throw new Error(`كود المشروع غير صالح: ${trimmed}`);
  }
  return trimmed;
}

export function assertSafePlainText(value: string, fieldLabel: string, maxLength = 500) {
  const trimmed = value.trim();
  if (/[<>`]|javascript:/i.test(trimmed)) {
    throw new Error(`${fieldLabel} يحتوي على محتوى غير مسموح.`);
  }
  if (trimmed.length > maxLength) {
    throw new Error(`${fieldLabel} طويل جدًا.`);
  }
  return trimmed;
}
