"use client";

import AdminDatePicker from "../ui/AdminDatePicker";

import { createPortal } from "react-dom";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { useClientMounted } from "../../../hooks/use-client-mounted";
import { formatAdminDateOnly } from "../../../lib/content-dates";
import {
  ADMIN_CINEMATIC_GOLD_V1, resolveAdminCollectionPresentation,
  type AdminCollectionPresentation,
} from "../../../lib/admin/admin-ui-styles";
import {
  adminCollectionSearchIncludes,
  buildAdminEntityListHref,
  type AdminEntityFilterDef,
  type AdminEntityFilterOption,
  type AdminEntityFilterValues,
  type AdminEntitySearchConfig,
  type AdminEntitySearchSuggestion,
} from "../../../lib/admin/entity-list";
import VenesiaModal, {
  AdminModalCancelButton,
  AdminModalPrimaryButton,
} from "../VenesiaModal";
import AdminSearchInput from "../ui/AdminSearchInput";
import { ADMIN_SCROLLBAR_VISUAL_CLASSES } from "../ui/admin-scrollbar-styles";
import { useAdminFloatingMenuPosition } from "../ui/useAdminFloatingMenuPosition";
import { useAdminFloatingLayer } from "./AdminFloatingLayerContext";

type HistoryBehavior = "push" | "replace";

export type AdminEntityListFiltersProps = {
  basePath: string;
  search: AdminEntitySearchConfig;
  filters: readonly AdminEntityFilterDef[];
  values: AdminEntityFilterValues;
  hash?: string;
  preserveParams?: readonly string[];
  clearableFilterKeys?: readonly string[];
  onClearFilters?: () => void;
  onQueryPatch?: (
    patch: Record<string, string | null>,
    behavior?: HistoryBehavior,
  ) => void;
  /** Collection-owned columns control, rendered at inline-end. */
  columnsControl?: ReactNode;
  /** Read-only recovery of an unresolved command, owned by the Data runtime. */
  recoveryAction?: {
    label: string;
    pending: boolean;
    onRecover: () => Promise<void>;
  };
  /** Bulk actions replace chips while selection is active. */
  contextOverride?: ReactNode;
  contextOverrideActive?: boolean;
  /** Standalone owns its card boundary; embedded delegates it to a parent surface. */
  surface?: "standalone" | "embedded";
  /** Presentation only; query, draft, and layer ownership stay shared. */
  presentation?: AdminCollectionPresentation;
  /** Opt-in layout and decoration only; filter values and selection contracts stay unchanged. */
  filterPanelPresentation?: {
    variant: "premium";
    fullWidthFilterIds?: readonly string[];
    fieldIcons?: Readonly<Record<string, ReactNode>>;
    optionIcons?: Readonly<Record<string, Readonly<Record<string, ReactNode>>>>;
  };
  /** Temporary compatibility slots removed from eligible adopters in this pass. */
  trailing?: ReactNode;
  searchSlot?: ReactNode;
  className?: string;
  rowClassName?: string;
};

function activeFilterValue(filter: AdminEntityFilterDef, values: AdminEntityFilterValues) {
  return values[filter.paramKey] ?? filter.defaultValue ?? filter.allValue ?? "all";
}

function isFilterActive(filter: AdminEntityFilterDef, value: string) {
  return value !== (filter.allValue ?? filter.defaultValue ?? "all") && value !== "";
}

function optionsForFilter(filter: AdminEntityFilterDef) {
  return [
    ...(filter.options ?? []),
    ...(filter.groups?.flatMap((group) => group.options) ?? []),
  ];
}

function isDateFilter(filter: AdminEntityFilterDef) {
  return filter.type === "date" || filter.type === "date_range";
}

function optionLabel(filter: AdminEntityFilterDef, value: string) {
  return (
    filter.getAppliedLabel?.(value) ??
    filter.getDisplayValue?.(value) ??
    optionsForFilter(filter).find((option) => option.value === value)?.label ??
    (isDateFilter(filter) ? formatAdminDateOnly(value) : value)
  );
}

function sameValues(left: AdminEntityFilterValues, right: AdminEntityFilterValues) {
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  return [...keys].every((key) => (left[key] ?? "") === (right[key] ?? ""));
}

function FilterIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth="1.7">
      <path d="M4 5h16l-6.2 7.1v5.1l-3.6 1.8v-6.9L4 5Z" />
    </svg>
  );
}

function renderHighlightedText(text: string, query: string) {
  const trimmed = query.trim();
  if (!trimmed) return text;
  const index = text.toLocaleLowerCase("ar").indexOf(trimmed.toLocaleLowerCase("ar"));
  if (index < 0) return text;
  return (
    <>
      {text.slice(0, index)}
      <mark className="rounded bg-[#D8B87A]/18 px-0.5 text-[#F4E7C5]">
        {text.slice(index, index + trimmed.length)}
      </mark>
      {text.slice(index + trimmed.length)}
    </>
  );
}

function AdminFilterOptionButton({
  option,
  selected,
  onSelect,
  premium = false,
  cinematic = false,
  icon,
}: {
  option: AdminEntityFilterOption;
  selected: boolean;
  onSelect: () => void;
  premium?: boolean;
  cinematic?: boolean;
  icon?: ReactNode;
}) {
  const optionText = (
    <>
      <span className={premium ? "block whitespace-normal break-words font-semibold" : "block truncate font-semibold"} style={{ paddingInlineStart: option.depth ? `${option.depth * 14}px` : undefined }}>
        {option.label}
      </span>
      {option.secondaryLabel ? (
        <span className="mt-1 block truncate text-xs text-white/38">{option.secondaryLabel}</span>
      ) : null}
    </>
  );

  return (
    <button
      type="button"
      role="option"
      aria-selected={selected}
      disabled={option.disabled}
      onClick={onSelect}
      className={`${premium ? "flex min-w-0 items-center justify-between gap-2 rounded-[11px] border px-3 py-2.5 text-right text-sm transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D8B87A]/70 disabled:cursor-not-allowed disabled:opacity-45" : "min-w-0 rounded-[11px] border px-3 py-2.5 text-right text-sm transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D8B87A]/70 disabled:cursor-not-allowed disabled:opacity-45"} ${
        cinematic
          ? selected ? ADMIN_CINEMATIC_GOLD_V1.collection.optionActive : ADMIN_CINEMATIC_GOLD_V1.collection.option
          : selected
          ? "border-[#D8B87A]/55 bg-[#D8B87A]/16 text-[#F4E7C5]"
          : "border-white/9 bg-black/18 text-white/64 hover:border-[#D8B87A]/28 hover:bg-white/[0.04] hover:text-white/85"
      }`}
    >
      {premium ? (
        <>
          <span className="min-w-0 flex-1">{optionText}</span>
          {icon ? <span aria-hidden="true" className="flex size-5 shrink-0 items-center justify-center">{icon}</span> : null}
        </>
      ) : optionText}
    </button>
  );
}

function AdminFilterField({
  filter,
  value,
  onChange,
  presentation,
  collectionPresentation = "default",
}: {
  filter: AdminEntityFilterDef;
  value: string;
  onChange: (value: string) => void;
  presentation?: AdminEntityListFiltersProps["filterPanelPresentation"];
  collectionPresentation?: AdminCollectionPresentation;
}) {
  const [optionQuery, setOptionQuery] = useState("");
  const allValue = filter.allValue ?? filter.defaultValue ?? "all";
  const allOptions = optionsForFilter(filter);
  const searchable = filter.searchable || ["entity_select", "hierarchical_entity_select", "multi_select"].includes(filter.type ?? "");
  const visibleOptions = optionQuery.trim()
    ? allOptions.filter((option) =>
        adminCollectionSearchIncludes(
          `${option.label} ${option.secondaryLabel ?? ""} ${option.searchText ?? ""}`,
          optionQuery,
        ),
      )
    : allOptions;
  const isDate = isDateFilter(filter);
  const premium = presentation?.variant === "premium";
  const cinematic = collectionPresentation === "cinematic";
  const fullWidth = presentation?.fullWidthFilterIds?.includes(filter.id) ?? false;
  const fieldIcon = presentation?.fieldIcons?.[filter.id];
  const optionIcons = presentation?.optionIcons?.[filter.id];
  const premiumOptionColumns = allOptions.length + 1 === 2
    ? "grid-cols-2"
    : allOptions.length + 1 === 3
      ? fullWidth ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-3"
      : "grid-cols-2 sm:grid-cols-4";

  return (
    <fieldset
      disabled={filter.disabled}
      className={cinematic
        ? `min-w-0 rounded-[15px] border p-3 ${ADMIN_CINEMATIC_GOLD_V1.collection.filterField} ${premium ? fullWidth ? "md:col-span-2" : "" : searchable || isDate ? "md:col-span-2" : ""}`
        : premium
        ? `min-w-0 rounded-[15px] border border-white/10 bg-black/16 p-3 ${fullWidth ? "md:col-span-2" : ""}`
        : `min-w-0 rounded-[15px] border border-white/8 bg-black/16 p-3.5 ${searchable || isDate ? "md:col-span-2" : ""}`}
      data-admin-filter-field={filter.id}
      data-admin-filter-field-width={premium ? fullWidth ? "full" : "half" : undefined}
    >
      <legend className={premium ? "flex items-center gap-2 px-1 text-sm font-semibold text-white/88" : "px-1 text-sm font-semibold text-white/82"}>
        {premium && fieldIcon ? <span aria-hidden="true" className="flex size-5 shrink-0 items-center justify-center text-[#D8B87A]">{fieldIcon}</span> : null}
        {filter.label ?? filter.placeholder}
      </legend>

      {isDate ? (
        <AdminDatePicker
          aria-label={filter.label ?? filter.placeholder}
          type="date"
          value={value === allValue ? "" : value}
          onChange={(event) => onChange(event.currentTarget.value || allValue)}
          className={`mt-2 h-11 w-full rounded-[11px] border px-3 text-sm outline-none ${cinematic ? ADMIN_CINEMATIC_GOLD_V1.collection.searchInput : "border-white/10 bg-[#080B10] text-white focus:border-[#D8B87A]/45 focus:ring-2 focus:ring-[#D8B87A]/10"}`}
        />
      ) : (
        <>
          {searchable ? (
            <input
              type="search"
              value={optionQuery}
              onChange={(event) => setOptionQuery(event.currentTarget.value)}
              placeholder={filter.optionSearchPlaceholder ?? `ابحث داخل ${filter.label ?? filter.placeholder}...`}
              aria-label={premium ? filter.optionSearchPlaceholder ?? `ابحث داخل ${filter.label ?? filter.placeholder}...` : undefined}
              className={`mt-2 h-10 w-full rounded-[10px] border px-3 text-sm outline-none ${cinematic ? ADMIN_CINEMATIC_GOLD_V1.collection.searchInput : "border-white/10 bg-[#080B10] text-white placeholder:text-white/35 focus:border-[#D8B87A]/45"}`}
            />
          ) : null}

          <div
            role="listbox"
            aria-label={filter.label ?? filter.placeholder}
            className={`mt-2 grid gap-2 ${searchable ? `${premium ? "max-h-40" : "max-h-52"} overflow-y-auto pe-1 ${ADMIN_SCROLLBAR_VISUAL_CLASSES}` : premium ? premiumOptionColumns : "sm:grid-cols-2"}`}
          >
            <AdminFilterOptionButton
              option={{ value: allValue, label: "الكل" }}
              selected={value === allValue}
              onSelect={() => onChange(allValue)}
              premium={premium}
              cinematic={cinematic}
              icon={optionIcons?.[allValue]}
            />
            {visibleOptions.map((option) => (
              <AdminFilterOptionButton
                key={option.value}
                option={option}
                selected={value === option.value}
                onSelect={() => onChange(option.value)}
                premium={premium}
                cinematic={cinematic}
                icon={optionIcons?.[option.value]}
              />
            ))}
          </div>

          {searchable && optionQuery.trim() && visibleOptions.length === 0 ? (
            <p className="mt-2 text-xs text-white/42">لا توجد خيارات مطابقة.</p>
          ) : null}
        </>
      )}
    </fieldset>
  );
}

export default function AdminEntityListFilters({
  basePath,
  search,
  filters,
  values,
  hash,
  preserveParams = [],
  clearableFilterKeys,
  onClearFilters,
  onQueryPatch,
  columnsControl,
  recoveryAction,
  contextOverride,
  contextOverrideActive = false,
  surface = "standalone",
  presentation: requestedPresentation = "default",
  filterPanelPresentation,
  className = "",
}: AdminEntityListFiltersProps) {
  const presentation = resolveAdminCollectionPresentation(requestedPresentation);
  const cinematic = presentation === "cinematic";
  const router = useRouter();
  const searchParams = useSearchParams();
  const mounted = useClientMounted();
  const floating = useAdminFloatingLayer();
  const searchAnchorRef = useRef<HTMLDivElement>(null);
  const suggestionsLayerRef = useRef<HTMLDivElement>(null);
  const filterTriggerRef = useRef<HTMLButtonElement>(null);
  const filterFieldsRef = useRef<HTMLDivElement>(null);
  const suggestionsListId = useId();
  const [draftSearch, setDraftSearch] = useState(search.value);
  const [lastExternalSearch, setLastExternalSearch] = useState(search.value);
  const [filterModalOpen, setFilterModalOpen] = useState(false);
  const [draftFilters, setDraftFilters] = useState<AdminEntityFilterValues>({ ...values });
  const [dateDraftRevision, setDateDraftRevision] = useState(0);
  const [suggestions, setSuggestions] = useState<readonly AdminEntitySearchSuggestion[]>([]);
  const [suggestionsQuery, setSuggestionsQuery] = useState("");
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [suggestionsError, setSuggestionsError] = useState<string | null>(null);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const [, startTransition] = useTransition();
  const suggestionConfig = search.suggestions?.enabled ? search.suggestions : null;
  const searchParamKey = search.paramKey ?? "q";
  const minLength = search.minLength ?? 0;
  const debounceMs = search.debounceMs ?? 350;
  const suggestionMinLength = suggestionConfig?.minLength ?? Math.max(2, minLength);
  const trimmedSearch = draftSearch.replace(/\s+/g, " ").trim();
  const canSuggest = Boolean(suggestionConfig && trimmedSearch.length >= suggestionMinLength);
  const visibleSuggestions = suggestionsQuery === trimmedSearch ? suggestions : [];
  const suggestionPosition = useAdminFloatingMenuPosition(
    suggestionsOpen && canSuggest,
    searchAnchorRef,
    { minWidth: 280, collisionPadding: 12, estimatedHeight: 360, zIndex: 10000 },
  );

  if (search.value !== lastExternalSearch) {
    setLastExternalSearch(search.value);
    setDraftSearch(search.value);
  }

  function navigate(
    patch: Record<string, string | null>,
    behavior: HistoryBehavior,
  ) {
    floating?.setOpenLayerId(null);
    if (onQueryPatch) {
      onQueryPatch(patch, behavior);
      return;
    }

    const current = new URLSearchParams(searchParams.toString());
    preserveParams.forEach((key) => {
      if (!(key in patch) && current.has(key)) patch[key] = current.get(key);
    });
    const href = buildAdminEntityListHref(basePath, current, patch, hash);
    startTransition(() => router[behavior](href, { scroll: false }));
  }

  function commitSearch(value: string) {
    const normalized = value.replace(/\s+/g, " ").trim();
    const next = normalized.length > 0 && normalized.length < minLength ? "" : normalized;
    navigate({ [searchParamKey]: next || null }, "replace");
  }

  useEffect(() => {
    if (trimmedSearch === search.value.trim()) return;
    const timer = window.setTimeout(() => commitSearch(trimmedSearch), debounceMs);
    return () => window.clearTimeout(timer);
    // URL/query state is intentionally compared through search.value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trimmedSearch, search.value, minLength, debounceMs]);

  useEffect(() => {
    if (!suggestionConfig || !canSuggest) return;

    const controller = new AbortController();
    const requestedQuery = trimmedSearch;
    const timer = window.setTimeout(async () => {
      setSuggestionsLoading(true);
      setSuggestionsError(null);
      try {
        const loaded = await suggestionConfig.load(requestedQuery, {
          signal: controller.signal,
        });
        if (controller.signal.aborted || requestedQuery !== trimmedSearch) return;
        setSuggestions(loaded.slice(0, suggestionConfig.maxResults ?? 8));
        setSuggestionsQuery(requestedQuery);
        setActiveSuggestion(-1);
        if (searchAnchorRef.current?.querySelector("input") === document.activeElement) {
          setSuggestionsOpen(true);
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        setSuggestions([]);
        setSuggestionsError(error instanceof Error ? error.message : "تعذر تحميل الاقتراحات.");
        setSuggestionsOpen(true);
      } finally {
        if (!controller.signal.aborted) setSuggestionsLoading(false);
      }
    }, debounceMs);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [canSuggest, debounceMs, suggestionConfig, trimmedSearch]);

  useEffect(() => {
    if (!suggestionsOpen) return;
    function handleOutsidePointer(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (
        searchAnchorRef.current?.contains(target) ||
        suggestionsLayerRef.current?.contains(target)
      ) return;
      setSuggestionsOpen(false);
      setActiveSuggestion(-1);
    }
    document.addEventListener("pointerdown", handleOutsidePointer, true);
    return () => document.removeEventListener("pointerdown", handleOutsidePointer, true);
  }, [suggestionsOpen]);

  function selectSuggestion(suggestion: AdminEntitySearchSuggestion) {
    const value = suggestion.searchValue ?? suggestion.primaryText;
    setDraftSearch(value);
    setSuggestionsOpen(false);
    setActiveSuggestion(-1);
    suggestionConfig?.onSelect?.(suggestion);
    if ((suggestionConfig?.selectionAction ?? "set_query") !== "navigate_to_entity") {
      commitSearch(value);
    }
  }

  const appliedFilters = useMemo(
    () => filters.map((filter) => ({ filter, value: activeFilterValue(filter, values) })).filter(({ filter, value }) => isFilterActive(filter, value)),
    [filters, values],
  );
  const activeCount = appliedFilters.reduce((count, { filter, value }) => {
    if (filter.activeCountBehavior === "value" && filter.selectionMode === "multi") {
      return count + Math.max(1, value.split(",").filter(Boolean).length);
    }
    return count + 1;
  }, 0);
  const registeredClearableKeys = clearableFilterKeys ?? filters.map((filter) => filter.paramKey);
  const normalizedAppliedValues = Object.fromEntries(
    filters.map((filter) => [filter.paramKey, activeFilterValue(filter, values)]),
  );
  const normalizedDraftValues = Object.fromEntries(
    filters.map((filter) => [filter.paramKey, activeFilterValue(filter, draftFilters)]),
  );
  const draftChanged = !sameValues(normalizedAppliedValues, normalizedDraftValues);
  const dateFrom = draftFilters.dateFrom ?? "";
  const dateTo = draftFilters.dateTo ?? "";
  const invalidDateRange = Boolean(dateFrom && dateTo && dateFrom > dateTo);

  function openFilters() {
    setDraftFilters({ ...values });
    floating?.setOpenLayerId(null);
    setSuggestionsOpen(false);
    setFilterModalOpen(true);
  }

  function cancelFilters() {
    setDraftFilters({ ...values });
    setFilterModalOpen(false);
  }

  function clearDraftFilters() {
    if (filters.some(isDateFilter)) setDateDraftRevision((revision) => revision + 1);
    setDraftFilters(
      Object.fromEntries(
        filters.map((filter) => [
          filter.paramKey,
          filter.defaultValue ?? filter.allValue ?? "all",
        ]),
      ),
    );
  }

  function applyDraftFilters() {
    if (invalidDateRange) return;
    const invalidDate = filterFieldsRef.current?.querySelector<HTMLInputElement>("[data-admin-date-editor]:invalid");
    if (invalidDate) {
      invalidDate.reportValidity();
      return;
    }
    const patch: Record<string, string | null> = {};
    filters.forEach((filter) => {
      const value = activeFilterValue(filter, draftFilters);
      patch[filter.paramKey] = isFilterActive(filter, value) ? value : null;
    });
    navigate(patch, "push");
    setFilterModalOpen(false);
  }

  function removeFilter(filter: AdminEntityFilterDef) {
    navigate({ [filter.paramKey]: null }, "push");
  }

  function clearAppliedFilters() {
    const patch: Record<string, string | null> = {};
    filters.forEach((filter) => {
      if (registeredClearableKeys.includes(filter.paramKey)) patch[filter.paramKey] = null;
    });
    navigate(patch, "push");
    onClearFilters?.();
  }

  const suggestionsLayer =
    mounted && suggestionsOpen && canSuggest && suggestionPosition
      ? createPortal(
          <div
            ref={suggestionsLayerRef}
            id={suggestionsListId}
            role="listbox"
            aria-label="اقتراحات البحث"
            dir="rtl"
            data-admin-search-suggestions=""
            data-admin-search-suggestions-presentation={presentation}
            data-placement={suggestionPosition.placement}
            style={suggestionPosition.style}
            className={`overflow-y-auto rounded-[14px] border p-1.5 backdrop-blur-xl ${cinematic ? ADMIN_CINEMATIC_GOLD_V1.collection.menu : "border-[#D8B87A]/22 bg-[#090C11]/98 shadow-[0_24px_70px_rgba(0,0,0,0.55)]"} ${ADMIN_SCROLLBAR_VISUAL_CLASSES}`}
          >
            {suggestionsLoading ? (
              <p role="status" className="px-3 py-3 text-sm text-white/48">جاري تحميل الاقتراحات...</p>
            ) : null}
            {!suggestionsLoading && suggestionsError ? (
              <p role="alert" className="px-3 py-3 text-sm text-red-200/80">{suggestionsError}</p>
            ) : null}
            {!suggestionsLoading && !suggestionsError && visibleSuggestions.length === 0 ? (
              <p className="px-3 py-3 text-sm text-white/48">لا توجد اقتراحات مطابقة.</p>
            ) : null}
            {visibleSuggestions.map((suggestion, index) => (
              <button
                key={String(suggestion.id)}
                id={`${suggestionsListId}-${index}`}
                type="button"
                role="option"
                aria-selected={index === activeSuggestion}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActiveSuggestion(index)}
                onClick={() => selectSuggestion(suggestion)}
                className={`block w-full rounded-[10px] px-3 py-2.5 text-right transition ${
                  cinematic ? index === activeSuggestion ? ADMIN_CINEMATIC_GOLD_V1.collection.optionActive : ADMIN_CINEMATIC_GOLD_V1.collection.option : index === activeSuggestion ? "bg-[#D8B87A]/14" : "hover:bg-white/[0.05]"
                }`}
              >
                <span className="block truncate text-sm font-semibold text-white">
                  {renderHighlightedText(suggestion.primaryText, trimmedSearch)}
                </span>
                {suggestion.secondaryText || suggestion.typeLabel ? (
                  <span className="mt-1 block truncate text-xs text-[#D8B87A]/68">
                    {[suggestion.secondaryText, suggestion.typeLabel].filter(Boolean).join(" · ")}
                  </span>
                ) : null}
              </button>
            ))}
          </div>,
          document.body,
        )
      : null;

  const showContextRow = contextOverrideActive || appliedFilters.length > 0;

  return (
    <>
      <section
        dir="rtl"
        data-admin-collection-toolbar-owner=""
        data-admin-collection-toolbar-surface={surface}
        data-admin-collection-toolbar-presentation={presentation}
        className={`${
          cinematic
            ? `${surface === "embedded" ? "overflow-visible border-b" : "overflow-visible rounded-t-[20px] border border-b-0"} ${ADMIN_CINEMATIC_GOLD_V1.collection.toolbarSurface}`
            : surface === "embedded"
            ? "overflow-visible border-b border-[#D8B87A]/14 bg-[#080B10]/90"
            : "overflow-visible rounded-t-[20px] border border-b-0 border-[#D8B87A]/14 bg-[#080B10]/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.035)]"
        } ${className}`.trim()}
      >
        <div data-admin-collection-toolbar-controls="" className={cinematic ? "flex min-w-0 flex-wrap items-center justify-between gap-2.5 px-3 py-2.5" : "flex min-w-0 flex-wrap items-center justify-between gap-3 p-3 sm:p-4"}>
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <AdminSearchInput
              presentation={presentation}
              ref={searchAnchorRef}
              value={draftSearch}
              placeholder={search.placeholder}
              disabled={search.disabled}
              expanded={suggestionConfig ? suggestionsOpen : undefined}
              controls={suggestionConfig ? suggestionsListId : undefined}
              activeDescendant={activeSuggestion >= 0 ? `${suggestionsListId}-${activeSuggestion}` : undefined}
              className={search.className ?? "min-w-[160px] flex-1 sm:max-w-[420px]"}
              onChange={(value) => {
                setDraftSearch(value);
                setActiveSuggestion(-1);
                setSuggestionsError(null);
                setSuggestionsLoading(
                  Boolean(suggestionConfig && value.trim().length >= suggestionMinLength),
                );
                if (value.trim().length < suggestionMinLength) setSuggestionsOpen(false);
              }}
              onEnter={() => {
                if (suggestionsOpen && activeSuggestion >= 0 && visibleSuggestions[activeSuggestion]) {
                  selectSuggestion(visibleSuggestions[activeSuggestion]);
                } else {
                  commitSearch(draftSearch);
                  setSuggestionsOpen(false);
                }
              }}
              onEscape={() => {
                if (suggestionsOpen) {
                  setSuggestionsOpen(false);
                  setActiveSuggestion(-1);
                } else {
                  setDraftSearch(search.value);
                }
              }}
              onFocus={() => {
                if (canSuggest && (visibleSuggestions.length || suggestionsLoading || suggestionsError)) setSuggestionsOpen(true);
              }}
              onClear={() => {
                setDraftSearch("");
                setSuggestions([]);
                setSuggestionsOpen(false);
                commitSearch("");
              }}
              onKeyDown={(event) => {
                if (!suggestionsOpen || visibleSuggestions.length === 0) {
                  if (event.key === "ArrowDown" && canSuggest) setSuggestionsOpen(true);
                  return;
                }
                if (event.key === "ArrowDown") {
                  event.preventDefault();
                  setActiveSuggestion((current) => (current + 1) % visibleSuggestions.length);
                } else if (event.key === "ArrowUp") {
                  event.preventDefault();
                  setActiveSuggestion((current) => (current <= 0 ? visibleSuggestions.length - 1 : current - 1));
                } else if (event.key === "Home") {
                  event.preventDefault();
                  setActiveSuggestion(0);
                } else if (event.key === "End") {
                  event.preventDefault();
                  setActiveSuggestion(visibleSuggestions.length - 1);
                } else if (event.key === "Tab") {
                  setSuggestionsOpen(false);
                }
              }}
            />

            <button
              ref={filterTriggerRef}
              type="button"
              data-admin-filter-trigger=""
              aria-haspopup="dialog"
              aria-expanded={filterModalOpen}
              aria-label={activeCount ? `الفلاتر، ${activeCount} نشطة` : "الفلاتر"}
              onClick={openFilters}
              disabled={filters.length === 0}
              className={`relative flex h-11 shrink-0 cursor-pointer items-center gap-2 ${cinematic ? "rounded-[10px]" : "rounded-[11px]"} border px-3.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${cinematic ? filterModalOpen ? ADMIN_CINEMATIC_GOLD_V1.collection.controlOpen : ADMIN_CINEMATIC_GOLD_V1.collection.control : "border-white/10 bg-black/24 text-white/72 hover:border-[#D8B87A]/35 hover:bg-[#D8B87A]/9 hover:text-[#F4E7C5] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D8B87A]/70"}`}
            >
              <FilterIcon className="h-4 w-4 text-[#D8B87A]/78" />
              <span className="hidden sm:inline">الفلاتر</span>
              {activeCount ? (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#D8B87A] px-1 text-[10px] font-bold text-[#080B10]">
                  {activeCount}
                </span>
              ) : null}
            </button>
          </div>

          {recoveryAction ? (
            <button
              type="button"
              data-admin-command-recovery=""
              disabled={recoveryAction.pending}
              aria-busy={recoveryAction.pending}
              onClick={() => void recoveryAction.onRecover()}
              className="rounded-[11px] border border-amber-300/25 bg-amber-400/10 px-3.5 py-2.5 text-sm font-semibold text-amber-100 transition hover:bg-amber-400/15 disabled:cursor-wait disabled:opacity-50"
            >
              {recoveryAction.label}
            </button>
          ) : null}
          <div className="ms-auto shrink-0" data-admin-toolbar-columns="">
            {columnsControl}
          </div>
        </div>

        {showContextRow ? (
          <div
            data-admin-collection-context-row=""
            data-admin-context-mode={contextOverrideActive ? "bulk" : "filters"}
            className="border-t border-white/8 px-3 py-2.5 sm:px-4"
          >
            {contextOverrideActive ? (
              contextOverride
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                {appliedFilters.map(({ filter, value }) => (
                  <span
                    key={filter.id}
                    className={`inline-flex min-w-0 items-center gap-2 rounded-[9px] border px-2.5 py-1.5 text-xs ${cinematic ? ADMIN_CINEMATIC_GOLD_V1.collection.chip : "border-[#D8B87A]/16 bg-[#D8B87A]/8 text-[#F4E7C5]/82"}`}
                  >
                    <span className="max-w-[230px] truncate">
                      <span className="text-white/48">{filter.label ?? filter.placeholder}: </span>
                      {optionLabel(filter, value)}
                    </span>
                    <button
                      type="button"
                      aria-label={`إزالة فلتر ${filter.label ?? filter.placeholder}`}
                      onClick={() => removeFilter(filter)}
                      className={`rounded px-1 transition ${cinematic ? ADMIN_CINEMATIC_GOLD_V1.collection.subtleAction : "text-white/45 hover:bg-white/8 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#D8B87A]/70"}`}
                    >
                      ×
                    </button>
                  </span>
                ))}
                <button
                  type="button"
                  onClick={clearAppliedFilters}
                  className={`ms-auto rounded-[9px] px-2.5 py-1.5 text-xs font-semibold transition ${cinematic ? ADMIN_CINEMATIC_GOLD_V1.collection.subtleAction : "text-[#D8B87A]/78 hover:bg-[#D8B87A]/8 hover:text-[#F4E7C5] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#D8B87A]/70"}`}
                >
                  مسح كل الفلاتر
                </button>
              </div>
            )}
          </div>
        ) : null}
      </section>

      {suggestionsLayer}

      <VenesiaModal
        closeOnEscape
        open={filterModalOpen}
        eyebrow="FILTERS"
        title="الفلاتر"
        description="خصّص النتائج التي تريد ظهورها في الجدول."
        size={filterPanelPresentation?.variant === "premium" && filters.length <= 2 ? "md" : "lg"}
        density={filterPanelPresentation?.variant === "premium" ? "compact" : undefined}
        headerIcon={filterPanelPresentation?.variant === "premium" ? <FilterIcon className="size-5" /> : undefined}
        onClose={cancelFilters}
        footer={
          <div className="flex w-full flex-wrap items-center gap-2">
            <AdminModalPrimaryButton disabled={!draftChanged || invalidDateRange} onClick={applyDraftFilters}>
              تطبيق الفلاتر
            </AdminModalPrimaryButton>
            <div className="ms-auto flex items-center gap-2">
              <AdminModalCancelButton onClick={cancelFilters}>إلغاء</AdminModalCancelButton>
              <button
                type="button"
                onClick={clearDraftFilters}
                className={`h-10 rounded-[10px] border px-4 text-sm font-semibold transition ${cinematic ? ADMIN_CINEMATIC_GOLD_V1.collection.control : "border-white/10 text-white/56 hover:border-[#D8B87A]/25 hover:bg-white/[0.04] hover:text-white/82 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D8B87A]/70"}`}
              >
                مسح الكل
              </button>
            </div>
          </div>
        }
      >
        <div ref={filterFieldsRef} className={filterPanelPresentation?.variant === "premium" ? "grid gap-2 md:grid-cols-2" : "grid gap-3 md:grid-cols-2"} data-admin-filter-modal-fields="" data-admin-filter-panel-presentation={filterPanelPresentation?.variant}>
          {filters.map((filter) => (
            <AdminFilterField
              key={isDateFilter(filter) ? `${filter.id}:${dateDraftRevision}` : filter.id}
              filter={filter}
              presentation={filterPanelPresentation}
              collectionPresentation={presentation}
              value={activeFilterValue(filter, draftFilters)}
              onChange={(value) =>
                setDraftFilters((current) => ({ ...current, [filter.paramKey]: value }))
              }
            />
          ))}
        </div>
        {invalidDateRange ? (
          <p role="alert" className="mt-3 rounded-[10px] border border-red-400/20 bg-red-500/8 px-3 py-2 text-sm text-red-200/80">
            تاريخ النهاية يجب ألا يسبق تاريخ البداية.
          </p>
        ) : null}
      </VenesiaModal>
    </>
  );
}
