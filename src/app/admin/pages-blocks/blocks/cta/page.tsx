export const dynamic = "force-dynamic";

import { getSupabaseAdmin } from "../../../../../lib/supabase-admin";
import { readAdminColumnPreferences } from "../../../../../lib/admin/preferences/admin-column-preferences";
import { getPageCompositionColumnPreferenceConfig } from "../../../../../lib/page-blocks/admin-collection-columns";
import { resolveAdminEntityPreviewActions } from "../../../../../lib/admin/interaction-system/entity-preview-capability";
import BlockModuleManagerClient from "../../../../../components/admin/page-blocks/BlockModuleManagerClient";
import {
  bulkCtaBlocks,
  createCtaBlock,
  deleteCtaBlock,
  duplicateCtaBlock,
  toggleCtaBlockStatus,
} from "./actions";

type PageProps = { searchParams?: Promise<{ notice?: string }> | { notice?: string } };

export default async function CtaBlocksPage({ searchParams }: PageProps) {
  const query = searchParams ? await searchParams : {};
  const [templatesResult, preference] = await Promise.all([
    getSupabaseAdmin()
      .from("cta_block_templates")
      .select("id,name,slug,description,variant,status,updated_at,page_cta_block_assignments(is_visible,pages(id,path,status))")
      .order("sort_order", { ascending: true })
      .order("id", { ascending: true }),
    readAdminColumnPreferences(
      getPageCompositionColumnPreferenceConfig("ctaTemplates").viewKey,
    ),
  ]);
  const { data, error } = templatesResult;

  return (
    <BlockModuleManagerClient
      moduleKey="cta"
      moduleTitle="إدارة دعوات الإجراء"
      moduleDescription="قوالب الدعوة للإجراء — أزرار، عناوين، وخلفيات قابلة لإعادة الاستخدام."
      rows={(data ?? []).map((row) => ({
        ...row,
        description: row.description ?? null,
        previewHref: row.page_cta_block_assignments.flatMap((assignment) => {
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
      createAction={createCtaBlock}
      deleteAction={deleteCtaBlock}
      duplicateAction={duplicateCtaBlock}
      toggleAction={toggleCtaBlockStatus}
      bulkAction={bulkCtaBlocks}
      defaultVariant="band"
      variantOptions={[["band", "شريط"], ["split-image", "صورة منقسمة"], ["minimal", "مبسّط"]]}
      loadError={error ? `حدث خطأ أثناء قراءة بلوكات CTA: ${error.message}` : null}
      mediaSynchronizationWarning={query.notice === "saved_with_media_sync_warning"}
      initialVisibleColumns={preference.visibleColumns}
      preferenceError={preference.error}
    />
  );
}
