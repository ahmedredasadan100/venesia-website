"use client";

import { AdminModuleTabIcon } from "../../../../../components/admin/ui/AdminModuleTabs";

import type { AdminActionResult } from "../../../../../lib/admin/admin-action-result";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { PlusIcon } from "../../../../../components/admin/AdminRowActions";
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
import {
  ADMIN_DATA_GRID_ACTION_COLUMNS,
  ADMIN_DATA_GRID_COLUMNS,
  ADMIN_FORM,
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
  AdminFormField,
  AdminStickyFormBar,
  AdminFormListboxSelect,
  AdminFormRuntime,
  AdminModalCancelButton,
  AdminModalPrimaryButton,
  AdminPageExperience,
  AdminPageContextHeader,
  AdminTablePagination,
  VenesiaModal,
  adminFormFieldClassName,
  type AdminRowActionsCapability,
  useAdminGridSelection,
} from "../../../../../components/admin/ui";
import type { AdminFormRuntimeHandle } from "../../../../../components/admin/ui/AdminFormRuntime";
import { useAdminTable } from "../../../../../components/admin/table-engine";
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
  getPageCompositionColumnPreferenceConfig,
  getPageCompositionDefaultColumnKeys,
  normalizePageCompositionVisibleColumnKeys,
} from "../../../../../lib/page-blocks/admin-collection-columns";
import { statusMeta } from "../../../../../lib/page-blocks/admin-utils";
import { formatAdminDateTime } from "../../../../../lib/content-dates";
import { AdminDataGridDateTimeCell } from "../../../../../components/admin/ui/AdminDataGrid";
import {
  restorePageCompositionColumnPreferences,
  savePageCompositionColumnPreferences,
} from "../../column-preferences";
import {
  bulkContentBlocks,
  createContentBlock,
  deleteContentBlock,
  duplicateContentBlock,
  toggleContentBlockStatus,
  type ContentBlockRow,
} from "./actions";

const MODULE_PATH = "/admin/pages-blocks/blocks/content";

const VARIANT_OPTIONS: Array<[string, string]> = [
  ["default", "افتراضي"],
  ["split-image-right", "صورة منقسمة يمينًا"],
  ["quote-emphasis", "اقتباس بارز"],
];

type ContentSortKey = "name" | "slug" | "variant" | "status" | "updated_at";

/**
 * RTL table: الاسم (1fr, يمين) → … → الإجراءات (ثابت، شمال).
 */
const PAGE_SIZE = Number(ADMIN_TABLE_PAGINATION_DEFAULT_PAGE_SIZE);

type ContentBlocksTableClientProps = {
  rows: ContentBlockRow[];
  loadError?: string | null;
  mediaSynchronizationWarning?: boolean;
  initialVisibleColumns?: readonly string[] | null;
  preferenceError?: string | null;
};

function variantLabel(variant: string) {
  return VARIANT_OPTIONS.find(([value]) => value === variant)?.[1] ?? variant;
}

export default function ContentBlocksTableClient({
  rows,
  loadError = null,
  mediaSynchronizationWarning = false,
  initialVisibleColumns = null,
  preferenceError = null,
}: ContentBlocksTableClientProps) {
  const feedbackChannel = "block-manager:content";
  const { publishFeedback, clearFeedback } = useAdminFeedback();
  const [showCreateModal, setShowCreateModal] = useState(false);
  const createRuntimeRef = useRef<AdminFormRuntimeHandle>(null);
  const columnConfig =
    getPageCompositionColumnPreferenceConfig("contentTemplates");
  const defaultColumns =
    getPageCompositionDefaultColumnKeys("contentTemplates");
  const [visibleColumns, setVisibleColumns] = useState(() =>
    normalizePageCompositionVisibleColumnKeys(
      "contentTemplates",
      initialVisibleColumns,
    ),
  );
  const visibleColumnSet = useMemo(
    () => new Set(visibleColumns),
    [visibleColumns],
  );
  const columns = useMemo(
    () =>
      [
        ADMIN_DATA_GRID_COLUMNS.checkbox,
        ADMIN_DATA_GRID_COLUMNS.primaryCompact,
        visibleColumnSet.has("slug")
          ? ADMIN_DATA_GRID_COLUMNS.slugCompact
          : null,
        visibleColumnSet.has("variant") ? "96px" : null,
        visibleColumnSet.has("status")
          ? ADMIN_DATA_GRID_COLUMNS.statusStandard
          : null,
        visibleColumnSet.has("updatedAt") ? "120px" : null,
        ADMIN_DATA_GRID_ACTION_COLUMNS.threeCompact,
      ]
        .filter((column) => column !== null)
        .join(" "),
    [visibleColumnSet],
  );

  const sortAccessors = useMemo(
    () => ({
      name: (item: ContentBlockRow) => item.name,
      slug: (item: ContentBlockRow) => item.slug,
      variant: (item: ContentBlockRow) => variantLabel(item.variant),
      status: (item: ContentBlockRow) => statusMeta(item.status).label,
      updated_at: (item: ContentBlockRow) => item.updated_at,
    }),
    [],
  );

  const instant = useAdminBoundedClientInstantMutation<ContentBlockRow>({
    entity: "content-block-templates",
    initialRows: rows,
  });
  const table = useAdminTable<ContentBlockRow, ContentSortKey>({
    initialRows: instant.rows,
    getRowId: (item) => item.id,
    sortAccessors,
  });
  const setTableRows = table.setRows;
  useEffect(() => {
    setTableRows(instant.rows);
  }, [instant.rows, setTableRows]);
  const filters = useMemo<readonly AdminEntityFilterDef[]>(
    () => [
      {
        id: "content-blocks-status",
        paramKey: "status",
        label: "الحالة",
        type: "status",
        allValue: "all",
        placeholder: "الحالة",
        options: [...new Set(rows.map((row) => row.status))].map((value) => ({
          value,
          label: statusMeta(value).label,
        })),
      },
      {
        id: "content-blocks-variant",
        paramKey: "variant",
        label: "النمط",
        type: "single_select",
        allValue: "all",
        placeholder: "النمط",
        options: [...new Set([
          ...VARIANT_OPTIONS.map(([value]) => value),
          ...rows.map((row) => row.variant),
        ])].map((value) => ({ value, label: variantLabel(value) })),
      },
    ],
    [rows],
  );
  const queryContract = useMemo<
    AdminBoundedClientQueryContract<ContentBlockRow>
  >(
    () => ({
      mode: "bounded-client",
      search: { minLength: 1 },
      filters,
      matchesRow: (row, query) => {
        const status = query.filters.status;
        const variant = query.filters.variant;
        if (
          query.search &&
          !adminCollectionSearchIncludes(
            `${row.name} ${row.slug} ${row.description ?? ""}`,
            query.search,
          )
        )
          return false;
        if (status !== "all" && row.status !== status) return false;
        return variant === "all" || row.variant === variant;
      },
      getRowId: (row) => row.id,
    }),
    [filters],
  );
  const pagination = useAdminBoundedClientPagination({
    rows: table.rows,
    datasetKey: "content-block-templates",
    queryContract,
    defaultPageSize: PAGE_SIZE,
  });
  const search = pagination.search;
  const status = pagination.filterValues.status;
  const variant = pagination.filterValues.variant;
  const paginatedRows = pagination.rows;
  const visibleIds = useMemo(
    () => paginatedRows.map((row) => row.id),
    [paginatedRows],
  );
  const selection = useAdminGridSelection<number>(visibleIds);
  const loadFeedback = useMemo(
    () =>
      loadError
        ? {
            variant: "danger" as const,
            title: "تعذر تحميل مكتبة بلوكات المحتوى",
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

  async function runRowMutation(
    row: ContentBlockRow,
    mutationAction: "duplicate" | "delete",
    action: () => Promise<void | AdminActionResult>,
    successMessage: string,
  ) {
    clearFeedback(feedbackChannel);
    try {
      const settled = await instant.mutateAsync({
        rowId: row.id,
        action: mutationAction,
        optimistic: (cache) => {
          if (mutationAction === "delete") cache.removeRows(new Set([row.id]));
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

  async function runVisibilityMutation(
    row: ContentBlockRow,
    nextStatus: "published" | "unpublished",
  ) {
    const successMessage =
      nextStatus === "published" ? "تم نشر البلوك." : "تم إخفاء البلوك.";
    clearFeedback(feedbackChannel);
    try {
      const settled = await instant.mutateAsync({
        rowId: row.id,
        action: "visibility",
        optimistic: (cache) =>
          cache.patchRows((candidate) =>
            candidate.id === row.id
              ? { ...candidate, status: nextStatus }
              : candidate,
          ),
        execute: async () => {
          const formData = new FormData();
          formData.set("id", String(row.id));
          formData.set("next_status", nextStatus);
          const response = await toggleContentBlockStatus(formData);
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

  function sortProps(key: ContentSortKey) {
    return {
      active: table.sort.key === key,
      direction: table.sort.direction,
      onClick: () => table.toggleSort(key),
    } as const;
  }

  function requestCreateClose() {
    createRuntimeRef.current?.requestClose();
  }

  return (
    <AdminPageExperience dir="rtl">
      <AdminPageContextHeader
        visualPreset="blocks"
        eyebrow="إدارة الموديولات"
        title="إدارة بلوكات المحتوى"
        description="قوالب المحتوى النصي القابلة لإعادة الاستخدام والربط بالصفحات."
        actions={
          <AdminActionButton
            type="button"
            onClick={() => setShowCreateModal(true)}
            disabled={Boolean(loadError)}
            variant="primary"
          >
            <PlusIcon />
            إضافة بلوك
          </AdminActionButton>
        }
      />

      <div className="space-y-4">
        <AdminFeedbackRegion
          channel={feedbackChannel}
          label="نتائج إجراءات بلوكات المحتوى"
          placement="global"
          feedback={loadFeedback}
        />

        <AdminFeedbackRegion
          channel={`${feedbackChannel}:columns`}
          label="حالة تفضيلات أعمدة بلوكات المحتوى"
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

        {mediaWarningNotice}

        <AdminEntityListTableRegion>
          <AdminEntityListTableFrame toolbar={
        <AdminEntityListFilters
          basePath={MODULE_PATH}
          search={{
            value: search,
            placeholder: "ابحث باسم البلوك أو المعرّف الداخلي…",
            minLength: 1,
          }}
          filters={filters}
          values={{ status, variant }}
          columnsControl={
            <AdminColumnVisibilityMenu
              columns={columnConfig.columns}
              visibleColumns={visibleColumns}
              defaultColumns={defaultColumns}
              onChange={setVisibleColumns}
              onPersist={(next) =>
                savePageCompositionColumnPreferences("contentTemplates", next)
              }
              onRestore={() =>
                restorePageCompositionColumnPreferences("contentTemplates")
              }
            />
          }
          contextOverrideActive={selection.selectedIds.length > 0}
          contextOverride={
            <AdminBulkActionBar
              selectedIds={selection.selectedIds}
              entityLabel="بلوك"
              options={[
                {
                  value: "publish",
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
                clearFeedback(feedbackChannel);
                try {
                  const idSet = new Set(ids.map(Number));
                  const settled = await instant.mutateAsync({
                    action: `bulk-${action}`,
                    bulk: true,
                    optimistic: (cache) => {
                      if (action === "delete") {
                        cache.removeRows(idSet);
                        return;
                      }
                      cache.patchRows((candidate) =>
                        idSet.has(candidate.id)
                          ? {
                              ...candidate,
                              status:
                                action === "publish"
                                  ? "published"
                                  : "unpublished",
                            }
                          : candidate,
                      );
                    },
                    execute: async () => {
                      const formData = new FormData();
                      formData.set("bulk_action", action);
                      ids.forEach((id) => formData.append("ids", String(id)));
                      const response = await bulkContentBlocks(formData);
          if (response && !response.ok) throw Object.assign(new Error(response.message), response);
          return { ok: true as const, message: response?.message ?? "تم تنفيذ العملية الجماعية بنجاح.", feedbackStatus: response?.feedbackStatus === "warning" ? "warning" as const : "success" as const };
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
                  selection.clearSelection();
                } catch (error) {
                  publishFeedback(
                    {
                      variant: "danger",
                      title: "تعذر تنفيذ الإجراء",
                      message:
                        error instanceof Error
                          ? error.message
                          : "تعذر تنفيذ العملية.",
                      layout: "inline",
                      dismissible: true,
                      lifecycle: "manual",
                    },
                    {
                      channel: feedbackChannel,
                      placement: "global",
                      reveal: true,
                    },
                  );
                  if (action === "delete") throw error;
                }
              }}
            />
          }
          onQueryPatch={pagination.applyQueryPatch}
        />
          }>

        <AdminDataGrid className="!rounded-t-none !border-t-0">
          <AdminDataGridHeader columns={columns} horizontalScroll>
            <AdminDataGridCheckboxCell>
              <AdminDataGridCheckbox
                inputRef={selection.selectAllRef}
                checked={selection.allSelected}
                onChange={(event) =>
                  selection.toggleAll(event.currentTarget.checked)
                }
                label="تحديد الكل"
              />
            </AdminDataGridCheckboxCell>
            <AdminDataGridPrimaryCell presentation="text-only">
              <AdminDataGridSortLabel
                {...sortProps("name")}
                className="justify-start"
              >
                الاسم
              </AdminDataGridSortLabel>
            </AdminDataGridPrimaryCell>
            {visibleColumnSet.has("slug") ? (
              <AdminDataGridCenterCell>
                <AdminDataGridSortLabel
                  {...sortProps("slug")}
                  className="justify-center"
                >
                  المعرّف
                </AdminDataGridSortLabel>
              </AdminDataGridCenterCell>
            ) : null}
            {visibleColumnSet.has("variant") ? (
              <AdminDataGridCenterCell>
                <AdminDataGridSortLabel
                  {...sortProps("variant")}
                  className="justify-center"
                >
                  النمط
                </AdminDataGridSortLabel>
              </AdminDataGridCenterCell>
            ) : null}
            {visibleColumnSet.has("status") ? (
              <AdminDataGridCenterCell>
                <AdminDataGridSortLabel
                  {...sortProps("status")}
                  className="justify-center"
                >
                  الحالة
                </AdminDataGridSortLabel>
              </AdminDataGridCenterCell>
            ) : null}
            {visibleColumnSet.has("updatedAt") ? (
              <AdminDataGridCenterCell>
                <AdminDataGridSortLabel
                  {...sortProps("updated_at")}
                  className="justify-center"
                >
                  التحديث
                </AdminDataGridSortLabel>
              </AdminDataGridCenterCell>
            ) : null}
            <div className="text-center">الإجراءات</div>
          </AdminDataGridHeader>

          {paginatedRows.length ? (
            paginatedRows.map((row) => {
              const status = statusMeta(row.status);
              const nextStatus =
                row.status === "published" ? "unpublished" : "published";
              const isPublished = row.status === "published";
              const hidden = { access: "hidden" as const };
              const interaction = instant.getRowInteraction(row.id);
              const pendingAction = interaction.pendingAction;
              const visibilityPending = pendingAction === "visibility";
              const preview = resolveAdminEntityPreviewActions({
                entityType: "content_block_template",
                entityId: row.id,
                publicationStatus: row.status,
                routes: { publicView: row.previewHref },
                access: { "internal-preview": "hidden", "public-view": "allowed" },
              }).find((action) => action.kind === "public-view" && !action.disabled);
              const capability: AdminRowActionsCapability = {
                entityType: "content_block_template",
                entityId: row.id,
                entityLabel: row.name,
                actions: {
                  edit: { access: "allowed", href: `${MODULE_PATH}/${row.id}` },
                  preview: preview
                    ? { access: "allowed", href: preview.href }
                    : {
                        access: "disabled",
                        disabledReason:
                          "المعاينة العامة تتطلب قالبًا منشورًا وتعيينًا ظاهرًا لصفحة منشورة.",
                      },
                  information: {
                    access: "allowed",
                    title: `معلومات ${row.name}`,
                    items: [
                      { label: "المعرّف", value: row.slug },
                      { label: "النمط", value: variantLabel(row.variant) },
                      { label: "الحالة", value: status.label },
                      {
                        label: "آخر تحديث",
                        value: formatAdminDateTime(row.updated_at),
                      },
                    ],
                  },
                  copyPublicLink: hidden,
                  visibility: visibilityPending
                    ? {
                        access: "disabled",
                        disabledReason: "انتظر انتهاء الإجراء الحالي.",
                        pending: true,
                        isVisible: isPublished,
                      }
                    : {
                        access: "allowed",
                        isVisible: isPublished,
                        onSelect: () => runVisibilityMutation(row, nextStatus),
                      },
                  featured: hidden,
                  duplicate: {
                    access: "allowed",
                    pending: pendingAction === "duplicate",
                    onSelect: () =>
                      runRowMutation(
                        row,
                        "duplicate",
                        async () => {
                          const formData = new FormData();
                          formData.set("id", String(row.id));
                          return duplicateContentBlock(formData);
                        },
                        "تم إنشاء نسخة من البلوك.",
                      ),
                  },
                  archive: hidden,
                  delete: {
                    access: "allowed",
                    pending: pendingAction === "delete",
                    onSelect: () =>
                      runRowMutation(
                        row,
                        "delete",
                        async () => {
                          const formData = new FormData();
                          formData.set("id", String(row.id));
                          return deleteContentBlock(formData);
                        },
                        "تم حذف البلوك.",
                      ),
                    confirmation: {
                      mode: "shared",
                      title: "تأكيد حذف البلوك",
                      description: `حذف البلوك «${row.name}» نهائيًا؟`,
                      confirmLabel: "حذف البلوك",
                    },
                  },
                },
              };

              return (
                <AdminDataGridRow key={row.id} columns={columns} horizontalScroll>
                  <AdminDataGridCheckboxCell>
                    <AdminDataGridCheckbox
                      checked={selection.selectedSet.has(row.id)}
                      onChange={(event) =>
                        selection.toggleOne(row.id, event.currentTarget.checked)
                      }
                      label={`تحديد ${row.name}`}
                    />
                  </AdminDataGridCheckboxCell>

                  <AdminDataGridPrimaryCell>
                    <Link
                      href={`${MODULE_PATH}/${row.id}`}
                      className="block truncate font-semibold text-white transition hover:text-[#D8B87A]"
                    >
                      {row.name}
                    </Link>
                    {row.description ? (
                      <p className="mt-1 truncate text-xs text-white/36">
                        {row.description}
                      </p>
                    ) : null}
                  </AdminDataGridPrimaryCell>

                  {visibleColumnSet.has("slug") ? (
                    <AdminDataGridCenterCell>
                      <span className="font-en block truncate text-xs text-white/42">
                        {row.slug}
                      </span>
                    </AdminDataGridCenterCell>
                  ) : null}

                  {visibleColumnSet.has("variant") ? (
                    <AdminDataGridCenterCell className="truncate text-sm text-white/55">
                      {variantLabel(row.variant)}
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

                  {visibleColumnSet.has("updatedAt") ? (
                    <AdminDataGridCenterCell className="font-en text-xs tabular-nums text-white/55">
                      <AdminDataGridDateTimeCell value={row.updated_at} />
                    </AdminDataGridCenterCell>
                  ) : null}

                  <AdminDataGridRowActions
                    capability={capability}
                    size="compact"
                  />
                </AdminDataGridRow>
              );
            })
          ) : (
            <AdminDataGridEmpty>لا توجد بلوكات بعد.</AdminDataGridEmpty>
          )}
        </AdminDataGrid>
          </AdminEntityListTableFrame>
        </AdminEntityListTableRegion>

        <AdminTablePagination
          basePath={MODULE_PATH}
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
        title="إضافة بلوك جديد"
        description="أنشئ القالب ثم عدّل المحتوى واربطه بالصفحات. البلوكات الجديدة تُنشأ كغير منشورة."
        size="md"
        onClose={requestCreateClose}
      >
        <AdminFormRuntime
          action={createContentBlock}
          mode="create"
          entityKey="content-block-quick-create"
          onClose={() => setShowCreateModal(false)}
          onSuccess={() => setShowCreateModal(false)}
          runtimeRef={createRuntimeRef}
          formId="create-content-block-form"
          className={ADMIN_FORM.grid}
        >
          {({ fieldErrors, pending, requestClose }) => (
            <>
              <AdminFormError />
              <AdminFormField layout="inline" presentation="panel" label="الاسم" required>
                <input
                  name="name"
                  required
                  className={adminFormFieldClassName(
                    fieldErrors.name?.length ? "border-red-400/40" : "",
                  )}
                  aria-invalid={Boolean(fieldErrors.name?.length)}
                  aria-describedby={
                    fieldErrors.name?.length ? "name-error" : undefined
                  }
                />
                <AdminFormError name="name" />
              </AdminFormField>
              <AdminFormField layout="inline" presentation="panel" label="المعرّف التقني">
                <input
                  name="slug"
                  dir="ltr"
                  placeholder="content-example"
                  className={adminFormFieldClassName(
                    `text-left font-en ${fieldErrors.slug?.length ? "border-red-400/40" : ""}`,
                  )}
                  aria-invalid={Boolean(fieldErrors.slug?.length)}
                  aria-describedby={
                    fieldErrors.slug?.length ? "slug-error" : undefined
                  }
                />
                <AdminFormError name="slug" />
              </AdminFormField>
              <AdminFormListboxSelect
                  layout="inline"
                  presentation="panel"
                name="variant"
                label="النمط"
                defaultValue="default"
                options={VARIANT_OPTIONS.map(([value, label]) => ({
                  value,
                  label,
                }))}
              />
              <input type="hidden" name="status" value="unpublished" />
              <input type="hidden" name="style_preset" value="premium-dark" />
              <AdminStickyFormBar title="إجراءات النموذج" icon={<AdminModuleTabIcon name="content" />}>
                <AdminModalCancelButton
                  onClick={requestClose}
                  disabled={pending}
                >
                  إلغاء
                </AdminModalCancelButton>
                <AdminModalPrimaryButton type="submit" disabled={pending}>
                  {pending ? "جار الإنشاء..." : "إنشاء وفتح"}
                </AdminModalPrimaryButton>
              </AdminStickyFormBar>
            </>
          )}
        </AdminFormRuntime>
      </VenesiaModal>
    </AdminPageExperience>
  );
}
