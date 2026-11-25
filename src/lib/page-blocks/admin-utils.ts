import type { PageBlockStatus, PageBlockType } from "./types";
import { getContentStatusMetadata } from "../admin/content/content-status-metadata";
import { resolveModuleProductKind } from "./module-edit-registry";
import { adminFormEditHref } from "../admin/form-runtime";
import { adminFormFieldClassName, type AdminFormControlSize } from "../admin/admin-ui-styles";

export const BLOCK_STATUSES: PageBlockStatus[] = ["published", "unpublished"];

export const PAGE_BLOCK_BULK_ACTIONS = ["publish", "hide", "delete"] as const;
export const PAGE_BLOCK_PUBLICATION_BULK_ACTIONS = ["publish", "hide"] as const;
export const HERO_BULK_ACTIONS = ["show", "hide", "delete"] as const;

export const MODULE_EDITOR_RETURN_PAGE_QUERY_PARAM = "returnPageId";
export const MODULE_EDITOR_RETURN_PAGE_FORM_FIELD = "return_page_id";
export const MODULE_EDITOR_TAB_FORM_FIELD = "module_editor_tab";

export function parseModuleEditorTabId(value: unknown) {
  return typeof value === "string" && /^[a-z][a-z0-9-]{0,47}$/u.test(value) ? value : null;
}

/** URL/form tokens never create a panel outside the current editor's actual tabs. */
export function resolveModuleEditorTabId(value: unknown, tabIds: readonly string[], fallback?: unknown) {
  const requested = parseModuleEditorTabId(value);
  if (requested && tabIds.includes(requested)) return requested;
  const defaultId = parseModuleEditorTabId(fallback);
  return defaultId && tabIds.includes(defaultId) ? defaultId : tabIds[0] ?? "";
}

export function cleanText(value: FormDataEntryValue | null) {
  return String(value ?? "").trim();
}

export function slugify(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function parseNumber(value: FormDataEntryValue | null, fallback = 0) {
  const parsed = Number(value ?? fallback);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function parsePageBlockBulkAction<const TAction extends string>(
  value: FormDataEntryValue | null,
  allowedActions: readonly TAction[],
): TAction {
  const action = cleanText(value);
  if (!action || !allowedActions.includes(action as TAction)) {
    throw new Error("Unsupported page block bulk action.");
  }
  return action as TAction;
}

export function parsePageBlockBulkIds(values: readonly FormDataEntryValue[]) {
  const tokens = values
    .flatMap((value) => String(value).split(","))
    .map((value) => value.trim());

  if (!tokens.length) {
    throw new Error("At least one page block id is required.");
  }

  const ids = tokens.map(Number);
  if (
    tokens.some((value) => !/^[1-9]\d*$/u.test(value)) ||
    ids.some((id) => !Number.isSafeInteger(id) || id <= 0)
  ) {
    throw new Error("Page block ids must be positive integers.");
  }

  return [...new Set(ids)];
}

/** Reads checkbox / boolean fields from FormData (hidden "true"/"false" or checkbox "on"). */
export function parseFormBoolean(formData: FormData, key: string, defaultWhenAbsent = false) {
  if (!formData.has(key)) return defaultWhenAbsent;
  const value = String(formData.getAll(key).at(-1)).trim().toLowerCase();
  if (value === "false" || value === "0" || value === "off" || value === "no" || value === "f") {
    return false;
  }
  return value === "on" || value === "true" || value === "1" || value === "yes" || value === "t";
}

/** Normalizes DB / API boolean values for UI and filters. */
export function normalizeBoolean(value: unknown, fallback = false) {
  if (typeof value === "boolean") return value;
  if (value === 1) return true;
  if (value === 0) return false;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "true" || normalized === "t" || normalized === "1" || normalized === "yes" || normalized === "on") {
      return true;
    }
    if (normalized === "false" || normalized === "f" || normalized === "0" || normalized === "no" || normalized === "off") {
      return false;
    }
  }
  return fallback;
}

export function getStatus(value: string): PageBlockStatus {
  return BLOCK_STATUSES.includes(value as PageBlockStatus) ? (value as PageBlockStatus) : "unpublished";
}

/** Reads the final value emitted by the shared status switch. */
export function parseFormStatus(formData: FormData, key = "status"): PageBlockStatus {
  const value = String(formData.getAll(key).at(-1) ?? "").trim();
  return getStatus(value || "unpublished");
}

/** Canonical public-read predicate for Page Block template publication. */
export function isPublishedPageBlockStatus(value: string | null | undefined) {
  return value === "published";
}

/**
 * Canonical public visibility contract for every Page Module kind.
 * Template publication and page-assignment visibility are independent inputs,
 * but public rendering is allowed only when both are true.
 */
export function isPageModulePubliclyVisible(
  assignmentValue: unknown,
  templateStatus: string | null | undefined,
) {
  return (
    normalizeBoolean(assignmentValue, true) &&
    isPublishedPageBlockStatus(templateStatus)
  );
}

/** Keeps assignment visibility and effective public visibility distinct. */
export function resolvePageModuleVisibilityFields(
  assignmentValue: unknown,
  templateStatus: string | null | undefined,
) {
  const assignmentVisible = normalizeBoolean(assignmentValue, true);
  return {
    is_visible: assignmentVisible,
    is_publicly_visible: isPageModulePubliclyVisible(
      assignmentVisible,
      templateStatus,
    ),
  };
}

export function statusMeta(status?: string | null) {
  return getContentStatusMetadata(status);
}

/** Page Blocks scalar controls use Compact; compound editors opt into their own size. */
export function fieldClassName(extra = "", controlSize: AdminFormControlSize = "compact") {
  return adminFormFieldClassName(extra, controlSize);
}

export function splitLines(value: FormDataEntryValue | null) {
  return String(value ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

export function blockModuleHref(blockType: PageBlockType, templateId: number) {
  return `/admin/pages-blocks/blocks/${blockType}/${templateId}`;
}

export function blockModuleListHref(blockType: PageBlockType) {
  return `/admin/pages-blocks/blocks/${blockType}`;
}

export function heroModuleHref(templateId: number) {
  return `/admin/pages-blocks/blocks/hero/${templateId}`;
}

export function heroModuleListHref() {
  return "/admin/pages-blocks/blocks/hero";
}

export function moduleKindLabel(kind: string, slug?: string | null, variant?: string | null) {
  kind = resolveModuleProductKind(kind, slug, variant);
  if (kind === "hero") return "Hero";
  if (kind === "breadcrumb") return "Breadcrumb";
  if (kind === "content") return "Content";
  if (kind === "cta") return "CTA";
  if (kind === "cards") return "Cards";
  if (kind === "feed") return "Feed";
  if (kind === "featured") return "Featured";
  if (kind === "media-sidebar") return "Media Sidebar";
  if (kind === "media-hub") return "Media Hub";
  return kind;
}

export function mediaHubModuleHref(templateId: number) {
  return `/admin/pages-blocks/blocks/media-hub/${templateId}`;
}

export function mediaHubModuleListHref() {
  return "/admin/pages-blocks/blocks/media-hub";
}

export function mediaSidebarModuleHref(templateId: number) {
  return `/admin/pages-blocks/blocks/media-sidebar/${templateId}`;
}

export function mediaSidebarModuleListHref() {
  return "/admin/pages-blocks/blocks/media-sidebar";
}

export function parseModuleEditorReturnPageId(value: unknown) {
  const normalized = String(value ?? "").trim();
  if (!/^[1-9]\d*$/u.test(normalized)) return null;
  const pageId = Number(normalized);
  return Number.isSafeInteger(pageId) && pageId > 0 ? pageId : null;
}

export function resolveModuleEditorReturnNavigation(value: unknown, returnTo?: string | null) {
  const pageId = parseModuleEditorReturnPageId(value);
  return pageId
    ? {
        backHref: adminFormEditHref(
          `/admin/pages-blocks/pages/${pageId}?tab=modules`,
          returnTo ?? undefined,
          "/admin/pages-blocks/pages",
        ),
        backLabel: "الرجوع إلى موديولات الصفحة",
      }
    : null;
}

export function withModuleEditorReturnPageId(href: string, value: unknown, returnTo?: string | null) {
  const pageId = parseModuleEditorReturnPageId(value);
  if (!pageId) return href;
  const hashIndex = href.indexOf("#");
  const pathnameAndSearch = hashIndex < 0 ? href : href.slice(0, hashIndex);
  const hash = hashIndex < 0 ? "" : href.slice(hashIndex);
  const separator = pathnameAndSearch.includes("?") ? "&" : "?";
  const contextualHref = adminFormEditHref(
    `${pathnameAndSearch}${separator}${MODULE_EDITOR_RETURN_PAGE_QUERY_PARAM}=${pageId}`,
    returnTo ?? undefined,
    "/admin/pages-blocks/pages",
  );
  return contextualHref ? `${contextualHref}${hash}` : contextualHref;
}

export function withModuleEditorReturnContextFromForm(href: string, formData: FormData) {
  const contextualHref = withModuleEditorReturnPageId(
    href,
    formData.get(MODULE_EDITOR_RETURN_PAGE_FORM_FIELD),
    typeof formData.get("return_to") === "string" ? String(formData.get("return_to")) : undefined,
  );
  const tabId = parseModuleEditorTabId(formData.get(MODULE_EDITOR_TAB_FORM_FIELD));
  if (!tabId) return contextualHref;
  const destination = new URL(contextualHref, "http://internal.invalid");
  destination.searchParams.set("tab", tabId);
  return `${destination.pathname}${destination.search}${destination.hash}`;
}

export function moduleEditHref(
  kind: string,
  templateId: number,
  options: { returnPageId?: unknown; returnTo?: string } = {},
) {
  const href = kind === "hero"
    ? heroModuleHref(templateId)
    : kind === "media-sidebar"
      ? mediaSidebarModuleHref(templateId)
      : kind === "media-hub"
        ? mediaHubModuleHref(templateId)
        : blockModuleHref(kind as PageBlockType, templateId);
  return withModuleEditorReturnPageId(href, options.returnPageId, options.returnTo);
}

export function moduleListHref(kind: string) {
  if (kind === "hero") return heroModuleListHref();
  if (kind === "media-sidebar") return mediaSidebarModuleListHref();
  if (kind === "media-hub") return mediaHubModuleListHref();
  return blockModuleListHref(kind as PageBlockType);
}
