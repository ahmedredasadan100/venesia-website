import { getSupabaseAdmin } from "../../../../../lib/supabase-admin";
import { readAdminColumnPreferences } from "../../../../../lib/admin/preferences/admin-column-preferences";
import { getPageCompositionColumnPreferenceConfig } from "../../../../../lib/page-blocks/admin-collection-columns";
import { resolveAdminEntityPreviewActions } from "../../../../../lib/admin/interaction-system/entity-preview-capability";
import BlockTemplateSummaryListClient from "../BlockTemplateSummaryListClient";
import {
  bulkMediaHubModuleStatuses,
  toggleMediaHubModuleStatus,
} from "./actions";

export const dynamic = "force-dynamic";

type PageProps = { searchParams?: Promise<{ notice?: string }> | { notice?: string } };

export default async function MediaHubModulesPage({ searchParams }: PageProps) {
  const query = searchParams ? await searchParams : {};
  const [templatesResult, preference] = await Promise.all([
    getSupabaseAdmin()
      .from("media_hub_module_templates")
      .select("id,name,slug,section_key,status,sort_order,page_media_hub_module_assignments(is_visible,pages(id,path,status))")
      .order("sort_order"),
    readAdminColumnPreferences(
      getPageCompositionColumnPreferenceConfig("mediaHubTemplates").viewKey,
    ),
  ]);
  const { data: templates, error } = templatesResult;

  return (
    <BlockTemplateSummaryListClient
      moduleKey="media-hub"
      title="إدارة موديولات المركز الإعلامي"
      description="قوالب سكاشن Hub في /media-center — الظهور والترتيب يُدار من ربط الصفحة."
      detailLabel="القسم"
      toggleAction={toggleMediaHubModuleStatus}
      bulkAction={bulkMediaHubModuleStatuses}
      rows={(templates ?? []).map((template) => ({
        id: Number(template.id),
        name: String(template.name),
        slug: String(template.slug),
        detail: String(template.section_key),
        status: String(template.status),
        previewHref: template.page_media_hub_module_assignments.flatMap((assignment) => {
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
      errorMessage={error?.message}
      mediaSynchronizationWarning={query.notice === "saved_with_media_sync_warning"}
      initialVisibleColumns={preference.visibleColumns}
      preferenceError={preference.error}
    />
  );
}
