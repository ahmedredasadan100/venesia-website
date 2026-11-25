export const dynamic = "force-dynamic";

import { getSupabaseAdmin } from "../../../../../lib/supabase-admin";
import { readAdminColumnPreferences } from "../../../../../lib/admin/preferences/admin-column-preferences";
import { resolveAdminEntityPreviewActions } from "../../../../../lib/admin/interaction-system/entity-preview-capability";
import { getPageCompositionColumnPreferenceConfig } from "../../../../../lib/page-blocks/admin-collection-columns";
import BlockModuleManagerClient from "../../../../../components/admin/page-blocks/BlockModuleManagerClient";
import {
  TOPICS_FEED_TYPE_LABELS_AR,
  TOPICS_FEED_TYPES,
} from "../../../../../lib/feed-modules/types";
import {
  bulkFeedModules,
  createFeedModule,
  deleteFeedModule,
  duplicateFeedModule,
  toggleFeedModuleStatus,
} from "./actions";

type PageProps = { searchParams?: Promise<{ notice?: string }> | { notice?: string } };

export default async function FeedModulesPage({ searchParams }: PageProps) {
  const query = searchParams ? await searchParams : {};
  const [templatesResult, preference] = await Promise.all([
    getSupabaseAdmin()
      .from("feed_module_templates")
      .select("id,name,slug,description,feed_type,status,updated_at,page_feed_module_assignments(is_visible,pages(id,path,status))")
      .order("sort_order", { ascending: true })
      .order("id", { ascending: true }),
    readAdminColumnPreferences(
      getPageCompositionColumnPreferenceConfig("feedTemplates").viewKey,
    ),
  ]);
  const { data, error } = templatesResult;

  return (
    <BlockModuleManagerClient
      moduleKey="feed"
      moduleTitle="إدارة موديولات الخلاصة"
      moduleDescription="قوالب خلاصة المحتوى وإعدادات الاستعلام والعرض القابلة للربط بالصفحات."
      rows={(data ?? []).map((row) => ({
        id: row.id,
        name: row.name,
        slug: row.slug,
        description: row.description ?? row.feed_type,
        variant: row.feed_type,
        status: row.status,
        previewHref: row.page_feed_module_assignments.flatMap((assignment) => {
          if (!assignment.is_visible || !assignment.pages) return [];
          return resolveAdminEntityPreviewActions({
            entityType: "page",
            entityId: assignment.pages.id,
            publicationStatus: assignment.pages.status,
            routes: { publicView: assignment.pages.path },
            access: { "internal-preview": "hidden", "public-view": "allowed" },
          });
        }).find((action) => action.kind === "public-view" && !action.disabled)?.href ?? null,
      }))}
      createAction={createFeedModule}
      deleteAction={deleteFeedModule}
      duplicateAction={duplicateFeedModule}
      toggleAction={toggleFeedModuleStatus}
      bulkAction={bulkFeedModules}
      defaultVariant="latest"
      variantOptions={TOPICS_FEED_TYPES.map(
        (feedType): [string, string] => [feedType, TOPICS_FEED_TYPE_LABELS_AR[feedType]],
      )}
      loadError={error ? `حدث خطأ أثناء قراءة Feed Modules: ${error.message}` : null}
      mediaSynchronizationWarning={query.notice === "saved_with_media_sync_warning"}
      initialVisibleColumns={preference.visibleColumns}
      preferenceError={preference.error}
    />
  );
}
