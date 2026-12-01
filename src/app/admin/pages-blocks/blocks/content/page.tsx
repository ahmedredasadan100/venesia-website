export const dynamic = "force-dynamic";

import { getSupabaseAdmin } from "../../../../../lib/supabase-admin";
import { readAdminColumnPreferences } from "../../../../../lib/admin/preferences/admin-column-preferences";
import { getPageCompositionColumnPreferenceConfig } from "../../../../../lib/page-blocks/admin-collection-columns";
import { resolveAdminEntityPreviewActions } from "../../../../../lib/admin/interaction-system/entity-preview-capability";
import ContentBlocksTableClient from "./ContentBlocksTableClient";
import type { ContentBlockRow } from "./actions";
import { isRetiredContentBlockTemplateSlug } from "../../../../../lib/page-blocks/deprecated-block-modules";

type PageProps = { searchParams?: Promise<{ notice?: string }> | { notice?: string } };

export default async function ContentBlocksPage({ searchParams }: PageProps) {
  const query = searchParams ? await searchParams : {};
  const [templatesResult, preference] = await Promise.all([
    getSupabaseAdmin()
      .from("content_block_templates")
      .select("id,name,slug,description,variant,status,updated_at,page_content_block_assignments(is_visible,pages(id,path,status))")
      .order("sort_order", { ascending: true })
      .order("id", { ascending: true }),
    readAdminColumnPreferences(
      getPageCompositionColumnPreferenceConfig("contentTemplates").viewKey,
    ),
  ]);
  const { data, error } = templatesResult;

  const rows: ContentBlockRow[] = (data ?? [])
    .filter((row) => !isRetiredContentBlockTemplateSlug(row.slug))
    .map((row) => ({
      ...row,
      description: row.description ?? null,
      previewHref: row.page_content_block_assignments.flatMap((assignment) => {
        if (!assignment.is_visible || !assignment.pages) return [];
        return resolveAdminEntityPreviewActions({
          entityType: "page",
          entityId: assignment.pages.id,
          publicationStatus: assignment.pages.status,
          routes: { publicView: assignment.pages.path },
          access: { "internal-preview": "hidden", "public-view": "allowed" },
        });
      }).find((action) => action.kind === "public-view" && !action.disabled)?.href ?? null,
    }));

  return (
    <ContentBlocksTableClient
      rows={rows}
      loadError={error ? `حدث خطأ أثناء قراءة بلوكات المحتوى: ${error.message}` : null}
      mediaSynchronizationWarning={query.notice === "saved_with_media_sync_warning"}
      initialVisibleColumns={preference.visibleColumns}
      preferenceError={preference.error}
    />
  );
}
