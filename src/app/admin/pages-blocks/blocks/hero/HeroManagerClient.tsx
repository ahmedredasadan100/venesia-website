"use client";

import type { AdminActionResult } from "../../../../../lib/admin/admin-action-result";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import AdminEntityListFilters from "../../../../../components/admin/entity-list/AdminEntityListFilters";
import {
  AdminEntityListTableFrame,
  AdminEntityListTableRegion,
} from "../../../../../components/admin/entity-list/AdminEntityListSurface";
import {
  AdminFeedbackRegion,
  useAdminFeedback,
} from "../../../../../components/admin/AdminFeedbackProvider";
import MediaSynchronizationWarningNotice from "../../../../../components/admin/media/MediaSynchronizationWarningNotice";
import { ModuleEditorSection, ModuleEditorStatusSwitch } from "../../../../../components/admin/page-blocks/ModuleEditorPresentation";
import ProjectsHubHeroModuleEditor from "../../../../../components/admin/page-blocks/editors/ProjectsHubHeroModuleEditor";
import {
  ADMIN_DATA_GRID_ACTION_COLUMNS,
  ADMIN_DATA_GRID_COLUMNS,
  ADMIN_FORM_STACK_CLASS_NAME,
  ADMIN_TABLE_PAGINATION_DEFAULT_PAGE_SIZE,
  AdminActionButton,
  AdminBulkActionBar,
  AdminColumnVisibilityMenu,
  AdminDataGrid,
  AdminDataGridCheckbox,
  AdminDataGridCheckboxCell,
  AdminDataGridCenterCell,
  AdminDataGridEmpty,
  AdminDataGridHeader,
  AdminDataGridPrimaryCell,
  AdminDataGridRow,
  AdminDataGridRowActions,
  AdminDataGridSortLabel,
  AdminDataGridStatusCell,
  AdminFormError,
  AdminFormActions,
  AdminFormField,
  AdminFormGrid,
  AdminFormSection,
  AdminFormListboxSelect,
  AdminFormRuntime,
  AdminPageExperience,
  AdminPageContextHeader,
  AdminTablePagination,
  VenesiaModal,
  type AdminRowActionsCapability,
  useAdminGridSelection,
} from "../../../../../components/admin/ui";
import { AdminModuleSectionHeader, AdminModuleTabIcon } from "../../../../../components/admin/ui/AdminModuleTabs";
import { ADMIN_PREMIUM_HEADER_CHARCOAL_SURFACE_CLASS_NAME } from "../../../../../lib/admin/admin-ui-styles";
import { useAdminTable } from "../../../../../components/admin/table-engine";
import type { AdminFormRuntimeHandle } from "../../../../../components/admin/ui/AdminFormRuntime";
import { PlusIcon } from "../../../../../components/admin/AdminRowActions";
import {
  adminCollectionSearchIncludes,
  useAdminBoundedClientPagination,
  type AdminBoundedClientQueryContract,
  type AdminEntityFilterDef,
} from "../../../../../lib/admin/entity-list";
import { ADMIN_BULK_ACTION_LABELS } from "../../../../../lib/admin/entity-list/bulk-action-labels";
import { resolveAdminEntityPreviewActions } from "../../../../../lib/admin/interaction-system/entity-preview-capability";
import { useAdminBoundedClientInstantMutation } from "../../../../../lib/admin/entity-list/data-engine/instant-mutation";
import {
  HERO_TEMPLATE_VARIANT_OPTIONS_AR,
  PROJECTS_HUB_HERO_ELEMENT_KEYS,
  isSingletonHeroTemplateVariant,
} from "../../../../../lib/hero/hero-content-controls";
import { asProjectsHubHeroConfig } from "../../../../../lib/page-blocks/projects-hub-config";
import HeroCtaFields from "./[id]/HeroCtaFields";
import HeroElementOrderEditor from "./[id]/HeroElementOrderEditor";
import { fieldClassName } from "../../../../../lib/page-blocks/admin-utils";
import {
  getPageCompositionColumnPreferenceConfig,
  getPageCompositionDefaultColumnKeys,
  normalizePageCompositionVisibleColumnKeys,
} from "../../../../../lib/page-blocks/admin-collection-columns";
import {
  restorePageCompositionColumnPreferences,
  savePageCompositionColumnPreferences,
} from "../../column-preferences";
import {
  bulkHeroTemplates,
  createHeroTemplate,
  deleteHeroTemplate,
  duplicateHeroTemplate,
  toggleHeroTemplate,
  type HeroTemplateRow,
} from "./actions";

type HeroManagerClientProps = {
  heroes: HeroTemplateRow[];
  mediaSynchronizationWarning?: boolean;
  loadError?: string | null;
  initialVisibleColumns?: readonly string[] | null;
  preferenceError?: string | null;
};

type HeroTemplateSortKey = "name" | "slug" | "status";

/**
 * RTL table: اسم الهيرو (1fr, يمين) → … → الإجراءات (ثابت، شمال).
 */
const PAGE_SIZE = Number(ADMIN_TABLE_PAGINATION_DEFAULT_PAGE_SIZE);
const HERO_FILTERS: readonly AdminEntityFilterDef[] = [
  {
    id: "hero-status",
    paramKey: "status",
    label: "حالة النشر",
    type: "status",
    allValue: "all",
    placeholder: "حالة النشر",
    options: [
      { value: "published", label: "منشور" },
      { value: "unpublished", label: "غير منشور" },
    ],
  },
];

function mutationFormData(fields: Record<string, string | number | boolean>) {
  const formData = new FormData();
  for (const [key, value] of Object.entries(fields))
    formData.set(key, String(value));
  return formData;
}

export default function HeroManagerClient({
  heroes,
  mediaSynchronizationWarning = false,
  loadError = null,
  initialVisibleColumns = null,
  preferenceError = null,
}: HeroManagerClientProps) {
  const feedbackChannel = "block-manager:hero";
  const { publishFeedback, clearFeedback } = useAdminFeedback();
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createVariant, setCreateVariant] = useState("internal-page");
  const createProjectsHubConfig = asProjectsHubHeroConfig({});
  const createRuntimeRef = useRef<AdminFormRuntimeHandle>(null);
  const columnConfig =
    getPageCompositionColumnPreferenceConfig("heroTemplates");
  const defaultColumns = getPageCompositionDefaultColumnKeys("heroTemplates");
  const [visibleColumns, setVisibleColumns] = useState(() =>
    normalizePageCompositionVisibleColumnKeys(
      "heroTemplates",
      initialVisibleColumns,
    ),
  );
  const visibleColumnSet = useMemo(
    () => new Set(visibleColumns),
    [visibleColumns],
  );
  const gridColumns = useMemo(
    () =>
      [
        ADMIN_DATA_GRID_COLUMNS.checkbox,
        ADMIN_DATA_GRID_COLUMNS.primaryCompact,
        visibleColumnSet.has("slug")
          ? ADMIN_DATA_GRID_COLUMNS.slugCompact
          : null,
        visibleColumnSet.has("status")
          ? ADMIN_DATA_GRID_COLUMNS.statusStandard
          : null,
        ADMIN_DATA_GRID_ACTION_COLUMNS.threeCompact,
      ]
        .filter((column) => column !== null)
        .join(" "),
    [visibleColumnSet],
  );
  const instant = useAdminBoundedClientInstantMutation<HeroTemplateRow>({
    entity: "hero-templates",
    initialRows: heroes,
  });
  const sortAccessors = useMemo(
    () => ({
      name: (hero: HeroTemplateRow) => hero.name,
      slug: (hero: HeroTemplateRow) => hero.slug,
      status: (hero: HeroTemplateRow) => hero.status,
    }),
    [],
  );
  const table = useAdminTable<HeroTemplateRow, HeroTemplateSortKey>({
    initialRows: instant.rows,
    getRowId: (hero) => hero.id,
    sortAccessors,
  });
  const setTableRows = table.setRows;
  useEffect(() => {
    setTableRows(instant.rows);
  }, [instant.rows, setTableRows]);
  const queryContract = useMemo<
    AdminBoundedClientQueryContract<HeroTemplateRow>
  >(
    () => ({
      mode: "bounded-client",
      search: { minLength: 1 },
      filters: HERO_FILTERS,
      matchesRow: (hero, query) => {
        if (
          query.search &&
          !adminCollectionSearchIncludes(
            `${hero.name} ${hero.slug} ${hero.description ?? ""}`,
            query.search,
          )
        )
          return false;
        return (
          query.filters.status === "all" || hero.status === query.filters.status
        );
      },
      getRowId: (hero) => hero.id,
    }),
    [],
  );
  const pagination = useAdminBoundedClientPagination({
    rows: table.rows,
    datasetKey: "hero-templates",
    queryContract,
    defaultPageSize: PAGE_SIZE,
  });
  const search = pagination.search;
  const status = pagination.filterValues.status;
  const paginatedHeroes = pagination.rows;
  const visibleIds = useMemo(
    () => paginatedHeroes.map((hero) => hero.id),
    [paginatedHeroes],
  );
  const selection = useAdminGridSelection<number>(visibleIds);
  const loadFeedback = useMemo(
    () =>
      loadError
        ? {
            variant: "danger" as const,
            title: "تعذر تحميل مكتبة الهيرو",
            message: loadError,
            layout: "inline" as const,
            dismissible: true,
            lifecycle: "persistent" as const,
          }
        : null,
    [loadError],
  );
  const mediaWarningNotice = useMemo(
    () => (
      <MediaSynchronizationWarningNotice
        visible={mediaSynchronizationWarning}
      />
    ),
    [mediaSynchronizationWarning],
  );

  async function runMutation(
    rowId: number | null,
    mutationAction: "duplicate" | "delete" | "bulk",
    action: () => Promise<void | AdminActionResult>,
    successMessage: string,
  ): Promise<boolean> {
    clearFeedback(feedbackChannel);
    try {
      const settled = await instant.mutateAsync({
        rowId: rowId ?? undefined,
        action: mutationAction,
        bulk: rowId === null,
        optimistic: (cache) => {
          if (mutationAction === "delete" && rowId !== null) {
            cache.removeRows(new Set([rowId]));
          }
        },
        execute: async () => {
          const response = await action();
          if (response && !response.ok) throw Object.assign(new Error(response.message), response);
          return { ok: true as const, message: response?.message ?? successMessage, feedbackStatus: response?.feedbackStatus === "warning" ? "warning" as const : "success" as const };
        },
      });
      publishFeedback(
        {
          variant: settled.feedbackStatus === "warning" ? "warning" : "success",
          title: settled.feedbackStatus === "warning" ? "تم الحفظ مع تنبيه" : "تم تنفيذ الإجراء",
          message: settled.message,
          layout: "inline",
          dismissible: true,
          lifecycle: "manual",
        },
        { channel: feedbackChannel, placement: "global" },
      );
      return true;
    } catch (error) {
      publishFeedback(
        {
          variant: "danger",
          title: "تعذر تنفيذ الإجراء",
          message:
            error instanceof Error
              ? error.message
              : "تعذر تنفيذ العملية. حاول مرة أخرى.",
          layout: "inline",
          dismissible: true,
          lifecycle: "manual",
        },
        { channel: feedbackChannel, placement: "global", reveal: true },
      );
      return false;
    }
  }

  async function runVisibilityMutation(
    hero: HeroTemplateRow,
    nextStatus: "published" | "unpublished",
  ) {
    const successMessage =
      nextStatus === "published" ? "تم نشر الهيرو." : "أصبح الهيرو غير منشور.";
    clearFeedback(feedbackChannel);
    try {
      const settled = await instant.mutateAsync({
        rowId: hero.id,
        action: "visibility",
        optimistic: (cache) =>
          cache.patchRows((candidate) =>
            candidate.id === hero.id
              ? { ...candidate, status: nextStatus }
              : candidate,
          ),
        execute: async () => {
          const response = await toggleHeroTemplate(
            mutationFormData({ id: hero.id, next_status: nextStatus }),
          );
          if (response && !response.ok) throw Object.assign(new Error(response.message), response);
          return { ok: true as const, message: response?.message ?? successMessage, feedbackStatus: response?.feedbackStatus === "warning" ? "warning" as const : "success" as const };
        },
      });
      publishFeedback(
        {
          variant: settled.feedbackStatus === "warning" ? "warning" : "success",
          title: settled.feedbackStatus === "warning" ? "تم الحفظ مع تنبيه" : "تم تنفيذ الإجراء",
          message: settled.message,
          layout: "inline",
          dismissible: true,
          lifecycle: "manual",
        },
        { channel: feedbackChannel, placement: "global" },
      );
    } catch (error) {
      publishFeedback(
        {
          variant: "danger",
          title: "تعذر تنفيذ الإجراء",
          message:
            error instanceof Error
              ? error.message
              : "تعذر تنفيذ العملية. حاول مرة أخرى.",
          layout: "inline",
          dismissible: true,
          lifecycle: "manual",
        },
        { channel: feedbackChannel, placement: "global", reveal: true },
      );
    }
  }

  function requestCreateClose() {
    createRuntimeRef.current?.requestClose();
  }

  return (
    <AdminPageExperience dir="rtl">
      <AdminPageContextHeader
        visualPreset="blocks"
        eyebrow="إدارة الموديولات"
        title="إدارة الهيرو"
        actions={
          <AdminActionButton
            type="button"
            onClick={() => {
              setCreateVariant("internal-page");
              setShowCreateModal(true);
            }}
            disabled={Boolean(loadError)}
            variant="primary"
          >
            <PlusIcon />
            إضافة هيرو
          </AdminActionButton>
        }
      />

      {mediaWarningNotice}

      <AdminFeedbackRegion
        channel={feedbackChannel}
        label="نتائج إجراءات مكتبة الهيرو"
        placement="global"
        feedback={loadFeedback}
      />

      <AdminFeedbackRegion
        channel={`${feedbackChannel}:columns`}
        label="حالة تفضيلات أعمدة مكتبة الهيرو"
        feedback={
          preferenceError
            ? {
                variant: "warning",
                title: "تعذر تحميل تفضيلات الأعمدة",
                message: preferenceError,
                layout: "inline",
                dismissible: true,
                lifecycle: "persistent",
              }
            : null
        }
      />

      <div className="space-y-4">
        <AdminEntityListTableRegion>
          <AdminEntityListTableFrame toolbar={
        <AdminEntityListFilters
          basePath="/admin/pages-blocks/blocks/hero"
          search={{
            value: search,
            placeholder: "ابحث باسم الهيرو أو المعرّف الداخلي…",
            minLength: 1,
          }}
          filters={HERO_FILTERS}
          values={{ status }}
          columnsControl={
            <AdminColumnVisibilityMenu
              columns={columnConfig.columns}
              visibleColumns={visibleColumns}
              defaultColumns={defaultColumns}
              onChange={setVisibleColumns}
              onPersist={(next) =>
                savePageCompositionColumnPreferences("heroTemplates", next)
              }
              onRestore={() =>
                restorePageCompositionColumnPreferences("heroTemplates")
              }
            />
          }
          contextOverrideActive={selection.selectedIds.length > 0}
          contextOverride={
            <AdminBulkActionBar
              selectedIds={selection.selectedIds}
              entityLabel="هيرو"
              options={[
                {
                  value: "show",
                  label: ADMIN_BULK_ACTION_LABELS.showSelected,
                },
                {
                  value: "hide",
                  label: ADMIN_BULK_ACTION_LABELS.hideSelected,
                },
                {
                  value: "delete",
                  label: ADMIN_BULK_ACTION_LABELS.deleteSelected,
                },
              ]}
              onClearSelection={selection.clearSelection}
              isBusy={instant.bulkInteraction.isBlocked}
              onExecute={async (action, ids) => {
                const formData = new FormData();
                formData.set("bulk_action", action);
                ids.forEach((id) => formData.append("ids", String(id)));
                const succeeded = await runMutation(
                  null,
                  "bulk",
                  () => bulkHeroTemplates(formData),
                  "تم تنفيذ الإجراء الجماعي على الهيروهات المحددة.",
                );
                if (!succeeded) {
                  if (action === "delete")
                    throw new Error("bulk hero delete failed");
                  return;
                }
                selection.clearSelection();
              }}
            />
          }
          onQueryPatch={pagination.applyQueryPatch}
        />
          }>

        <AdminDataGrid className="!rounded-t-none !border-t-0">
          <AdminDataGridHeader columns={gridColumns} horizontalScroll>
            <AdminDataGridCheckboxCell>
              <AdminDataGridCheckbox
                inputRef={selection.selectAllRef}
                checked={selection.allSelected}
                onChange={(event) =>
                  selection.toggleAll(event.currentTarget.checked)
                }
                label="تحديد كل الهيروهات"
              />
            </AdminDataGridCheckboxCell>
            <AdminDataGridPrimaryCell presentation="text-only">
              <AdminDataGridSortLabel
                active={table.sort.key === "name"}
                direction={table.sort.direction}
                onClick={() => {
                  pagination.resetPage();
                  table.toggleSort("name");
                }}
                className="justify-start"
              >
                اسم الهيرو
              </AdminDataGridSortLabel>
            </AdminDataGridPrimaryCell>
            {visibleColumnSet.has("slug") ? (
              <AdminDataGridCenterCell>
                <AdminDataGridSortLabel
                  active={table.sort.key === "slug"}
                  direction={table.sort.direction}
                  onClick={() => {
                    pagination.resetPage();
                    table.toggleSort("slug");
                  }}
                >
                  المعرّف
                </AdminDataGridSortLabel>
              </AdminDataGridCenterCell>
            ) : null}
            {visibleColumnSet.has("status") ? (
              <AdminDataGridCenterCell>
                <AdminDataGridSortLabel
                  active={table.sort.key === "status"}
                  direction={table.sort.direction}
                  onClick={() => {
                    pagination.resetPage();
                    table.toggleSort("status");
                  }}
                >
                  الحالة
                </AdminDataGridSortLabel>
              </AdminDataGridCenterCell>
            ) : null}
            <div className="text-center">الإجراءات</div>
          </AdminDataGridHeader>

          {paginatedHeroes.map((hero) => {
            const preview = resolveAdminEntityPreviewActions({
              entityType: "hero_template",
              entityId: hero.id,
              publicationStatus: hero.status,
              routes: { publicView: hero.previewHref },
              access: { "internal-preview": "hidden", "public-view": "allowed" },
            }).find((action) => action.kind === "public-view" && !action.disabled);
            const hidden = { access: "hidden" as const };
            const isRequiredVariantConfiguration = isSingletonHeroTemplateVariant(hero.variant);
            const interaction = instant.getRowInteraction(hero.id);
            const pendingAction = interaction.pendingAction;
            const visibilityPending = pendingAction === "visibility";
            const capability: AdminRowActionsCapability = {
              entityType: "hero_template",
              entityId: hero.id,
              entityLabel: hero.name,
              actions: {
                edit: {
                  access: "allowed",
                  href: `/admin/pages-blocks/blocks/hero/${hero.id}`,
                },
                preview: preview
                  ? {
                      access: "allowed",
                      href: preview.href,
                      target: "_blank",
                      rel: "noreferrer",
                    }
                  : {
                      access: "disabled",
                      disabledReason: "المعاينة العامة تتطلب ظهور الهيرو المنشور في صفحة منشورة مرتبطة به.",
                    },
                information: {
                  access: "allowed",
                  title: `معلومات ${hero.name}`,
                  items: [
                    { label: "المعرّف", value: hero.slug },
                    {
                      label: "الحالة",
                      value:
                        hero.status === "published" ? "منشور" : "غير منشور",
                    },
                    {
                      label: "الصفحات المربوطة",
                      value: String(hero.hero_assignments.length),
                    },
                  ],
                },
                copyPublicLink: hidden,
                visibility: visibilityPending
                  ? {
                      access: "disabled",
                      disabledReason: "انتظر انتهاء الإجراء الحالي.",
                      pending: true,
                      isVisible: hero.status === "published",
                    }
                  : {
                      access: "allowed",
                      isVisible: hero.status === "published",
                      onSelect: () =>
                        runVisibilityMutation(
                          hero,
                          hero.status === "published"
                            ? "unpublished"
                            : "published",
                        ),
                    },
                featured: hidden,
                duplicate: isRequiredVariantConfiguration
                  ? {
                      access: "disabled",
                      disabledReason: "هذا هو Configuration المعتمدة للـvariant ولا يقبل مصدرًا موازيًا.",
                    }
                  : {
                      access: "allowed",
                      pending: pendingAction === "duplicate",
                      onSelect: async () => {
                        await runMutation(
                          hero.id,
                          "duplicate",
                          () =>
                            duplicateHeroTemplate(
                              mutationFormData({ id: hero.id }),
                            ),
                          "تم إنشاء نسخة من الهيرو.",
                        );
                      },
                    },
                archive: hidden,
                delete: isRequiredVariantConfiguration
                  ? {
                      access: "disabled",
                      disabledReason: "هذا Configuration معتمدة لكل Routes هذا الـvariant؛ استخدم حالة النشر لإخفائه.",
                    }
                  : {
                      access: "allowed",
                      pending: pendingAction === "delete",
                      onSelect: async () => {
                        const succeeded = await runMutation(
                          hero.id,
                          "delete",
                          () =>
                            deleteHeroTemplate(mutationFormData({ id: hero.id })),
                          "تم حذف الهيرو.",
                        );
                        if (!succeeded) throw new Error("hero delete failed");
                      },
                      confirmation: {
                        mode: "shared",
                        title: "تأكيد حذف الهيرو",
                        description: `حذف الهيرو «${hero.name}» نهائيًا؟`,
                        confirmLabel: "حذف الهيرو",
                      },
                    },
              },
            };

            return (
              <AdminDataGridRow
                key={hero.id}
                columns={gridColumns}
                horizontalScroll
                className="border-b border-white/8 last:border-b-0"
              >
                <AdminDataGridCheckboxCell>
                  <AdminDataGridCheckbox
                    checked={selection.selectedSet.has(hero.id)}
                    onChange={(event) =>
                      selection.toggleOne(hero.id, event.currentTarget.checked)
                    }
                    label={`تحديد ${hero.name}`}
                  />
                </AdminDataGridCheckboxCell>

                <AdminDataGridPrimaryCell>
                  <Link
                    href={`/admin/pages-blocks/blocks/hero/${hero.id}`}
                    className="block truncate font-semibold text-white transition hover:text-[#D8B87A]"
                  >
                    {hero.name}
                  </Link>
                  {hero.description ? (
                    <p className="mt-1 line-clamp-1 text-xs text-white/36">
                      {hero.description}
                    </p>
                  ) : null}
                </AdminDataGridPrimaryCell>

                {visibleColumnSet.has("slug") ? (
                  <AdminDataGridCenterCell>
                    <Link
                      href={`/admin/pages-blocks/blocks/hero/${hero.id}`}
                      className="font-en block truncate text-xs text-[#D8B87A]/78 transition hover:text-[#D8B87A]"
                    >
                      {hero.slug}
                    </Link>
                  </AdminDataGridCenterCell>
                ) : null}

                {visibleColumnSet.has("status") ? (
                  <AdminDataGridStatusCell>
                    <AdminDataGridRowActions
                      capability={capability}
                      display="visibility"
                      size="compact"
                    />
                  </AdminDataGridStatusCell>
                ) : null}

                <AdminDataGridRowActions
                  capability={capability}
                  size="compact"
                />
              </AdminDataGridRow>
            );
          })}

          {!pagination.totalCount ? (
            <AdminDataGridEmpty>لا توجد هيروهات مطابقة.</AdminDataGridEmpty>
          ) : null}
        </AdminDataGrid>
          </AdminEntityListTableFrame>
        </AdminEntityListTableRegion>

        <AdminTablePagination
          basePath="/admin/pages-blocks/blocks/hero"
          currentPage={pagination.page}
          totalPages={pagination.totalPages}
          totalCount={pagination.totalCount}
          pageSize={String(pagination.pageSize)}
          onPageChange={pagination.setPage}
          onPageSizeChange={pagination.setPageSize}
        />
      </div>

      <VenesiaModal
        closeOnEscape
        open={showCreateModal}
        title="إضافة هيرو جديد"
        size="lg"
        onClose={requestCreateClose}
      >
        <AdminFormRuntime
          action={createHeroTemplate}
          mode="create"
          entityKey="hero-template-quick-create"
          onClose={() => setShowCreateModal(false)}
          onSuccess={() => setShowCreateModal(false)}
          runtimeRef={createRuntimeRef}
          formId="create-hero-template-form"
        >
          {({ fieldErrors }) => (
            <div className={ADMIN_FORM_STACK_CLASS_NAME}>
              <AdminFormError />
              <AdminFormSection presentation="panel" header={<AdminModuleSectionHeader id="hero-create-identity" sectionHeading="بيانات الهيرو" icon="overview" sectionHeaderPresentation="premium" sectionHeaderClassName={ADMIN_PREMIUM_HEADER_CHARCOAL_SURFACE_CLASS_NAME} />}>
              <AdminFormGrid columns={2} presentation="aligned-fields" fieldContainers>
              <AdminFormField layout="inline" inlineControlWidth="fill" label="اسم الهيرو" required presentation="panel">
                <input
                  name="name"
                  required
                  placeholder="Hero - من نحن"
                  className={fieldClassName(
                    fieldErrors.name?.length ? "border-red-400/40" : "",
                  )}
                  aria-invalid={Boolean(fieldErrors.name?.length)}
                  aria-describedby={
                    fieldErrors.name?.length ? "name-error" : undefined
                  }
                />
                <AdminFormError name="name" />
              </AdminFormField>
              <AdminFormField layout="inline" inlineControlWidth="fill" label="المعرّف التقني" presentation="panel">
                <input
                  name="slug"
                  placeholder="hero-about"
                  dir="ltr"
                  className={fieldClassName(
                    `text-left font-en ${fieldErrors.slug?.length ? "border-red-400/40" : ""}`,
                  )}
                  aria-invalid={Boolean(fieldErrors.slug?.length)}
                  aria-describedby={
                    fieldErrors.slug?.length ? "slug-error" : undefined
                  }
                />
                <AdminFormError name="slug" />
              </AdminFormField>
              <AdminFormField layout="inline" inlineControlWidth="fill" label="وصف داخلي" presentation="panel" className="md:col-span-2">
                <input
                  name="template_description"
                  placeholder="وصف مختصر يظهر في جدول الإدارة"
                  className={fieldClassName()}
                />
              </AdminFormField>
              <AdminFormListboxSelect
                layout="inline"
                name="variant"
                label="نمط العرض"
                presentation="panel"
                controlSize="compact"
                defaultValue="internal-page"
                onChange={setCreateVariant}
                options={HERO_TEMPLATE_VARIANT_OPTIONS_AR}
              />
              <ModuleEditorStatusSwitch
                status="unpublished"
                controlSize="compact"
                presentation="field"
                className="md:col-span-2"
              />
              <input type="hidden" name="style_preset" value="cinematic-gold" />
              </AdminFormGrid>
              </AdminFormSection>
              {createVariant === "projects-hub" ? (
                <>
                  <input type="hidden" name="hero_variant" value="projects-hub" />
                  <ModuleEditorSection title="مصدر شرائح المشروعات">
                    <ProjectsHubHeroModuleEditor config={createProjectsHubConfig} />
                  </ModuleEditorSection>
                  <ModuleEditorSection title="زر التفاصيل">
                    <HeroCtaFields
                      linkSource="project-domain"
                      primaryLabel={createProjectsHubConfig.primaryCtaLabel}
                      showDefault={createProjectsHubConfig.showCta}
                      boldDefault={createProjectsHubConfig.ctaBold}
                      alignmentDefault={createProjectsHubConfig.ctaAlignment}
                    />
                  </ModuleEditorSection>
                  <ModuleEditorSection title="ترتيب محتوى الهيرو">
                    <HeroElementOrderEditor
                      defaultOrder={createProjectsHubConfig.heroElementOrder}
                      allowedKeys={PROJECTS_HUB_HERO_ELEMENT_KEYS}
                    />
                  </ModuleEditorSection>
                </>
              ) : null}
              <AdminFormActions submitLabel="إنشاء وفتح" pendingLabel="جار الإنشاء..." closeLabel="إلغاء" description={null} icon={<AdminModuleTabIcon name="settings" />} />
            </div>
          )}
        </AdminFormRuntime>
      </VenesiaModal>
    </AdminPageExperience>
  );
}
