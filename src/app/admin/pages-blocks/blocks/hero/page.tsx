import { readAdminColumnPreferences } from "../../../../../lib/admin/preferences/admin-column-preferences";
import { getPageCompositionColumnPreferenceConfig } from "../../../../../lib/page-blocks/admin-collection-columns";
import HeroManagerClient from "./HeroManagerClient";
import { getHeroTemplateRows } from "./actions";

type PageProps = {
  searchParams?: Promise<{ notice?: string }> | { notice?: string };
};

export default async function HeroesManagerPage({ searchParams }: PageProps) {
  const resolvedSearch = searchParams ? await searchParams : {};
  const [heroesResult, preference] = await Promise.all([
    getHeroTemplateRows()
      .then((data) => ({ data, error: null }))
      .catch((error: unknown) => ({
        data: [],
        error: { message: error instanceof Error ? error.message : "Hero template read failed." },
      })),
    readAdminColumnPreferences(
      getPageCompositionColumnPreferenceConfig("heroTemplates").viewKey,
    ),
  ]);
  const { data, error } = heroesResult;

  return (
    <HeroManagerClient
      heroes={data ?? []}
      loadError={error ? `حدث خطأ أثناء قراءة الهيروهات: ${error.message}` : null}
      mediaSynchronizationWarning={
        resolvedSearch.notice === "saved_with_media_sync_warning"
      }
      initialVisibleColumns={preference.visibleColumns}
      preferenceError={preference.error}
    />
  );
}
