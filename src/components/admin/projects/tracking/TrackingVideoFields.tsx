"use client";
import { TRACKING_MEDIA_SLOT } from "../../../../lib/projects/tracking/contract";

import { useId, useState } from "react";

import AdminMediaImageField from "../../media/AdminMediaImageField";
import {
  AdminActionButton,
  AdminCard,
  AdminFormControlHeader,
  AdminFormField,
  AdminFormGrid,
  AdminFormSection,
  adminFormFieldClassName,
} from "../../ui";
import type { TrackingMediaAdminRow } from "../../../../lib/admin/projects/tracking-contract";

type VideoDraft = {
  client_key: string;
  url: string;
  poster_url: string;
  title: string;
};

export default function TrackingVideoFields({ media }: { media: TrackingMediaAdminRow[] }) {
  const sectionId = useId();
  const [videos, setVideos] = useState<VideoDraft[]>(() => media.filter((item) => item.media_kind === "video").map((item) => ({ client_key: item.client_key, url: item.public_url, poster_url: item.poster_url ?? "", title: item.title ?? "" })));
  const update = (key: string, patch: Partial<VideoDraft>) => setVideos((current) => current.map((video) => video.client_key === key ? { ...video, ...patch } : video));

  return (
    <div data-project-tracking-video-fields>
      <input type="hidden" name="videos_json" value={JSON.stringify(videos)} />
      <AdminFormSection
        id={sectionId}
        title="الفيديوهات"
        surface="neutral"
        className="space-y-3"
        actions={
          <AdminActionButton
            type="button"
            variant="gold"
            onClick={() => setVideos((current) => [...current, { client_key: crypto.randomUUID(), url: "", poster_url: "", title: "" }])}
          >
            إضافة فيديو
          </AdminActionButton>
        }
      >
        {videos.map((video, index) => (
          <AdminCard key={video.client_key} className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <AdminFormControlHeader title={`فيديو ${index + 1}`} />
              <AdminActionButton
                type="button"
                variant="danger-ghost"
                onClick={() => setVideos((current) => current.filter((item) => item.client_key !== video.client_key))}
              >
                إزالة
              </AdminActionButton>
            </div>
            <AdminFormGrid columns={2} className="mt-3">
              <AdminFormField label="رابط الفيديو">
                <input
                  dir="ltr"
                  type="url"
                  required
                  value={video.url}
                  onChange={(event) => update(video.client_key, { url: event.target.value })}
                  className={adminFormFieldClassName("font-mono text-xs")}
                  placeholder="https://..."
                />
              </AdminFormField>
              <AdminFormField label="عنوان اختياري">
                <input
                  value={video.title}
                  onChange={(event) => update(video.client_key, { title: event.target.value })}
                  className={adminFormFieldClassName()}
                />
              </AdminFormField>
            </AdminFormGrid>
            <div className="mt-4 max-w-xs">
              <AdminMediaImageField
                mediaSlot={TRACKING_MEDIA_SLOT}
                name={`poster_${video.client_key}`}
                label="غلاف الفيديو"
                defaultValue={video.poster_url}
                variant="compact"
                onValueChange={(value) => update(video.client_key, { poster_url: value })}
              />
            </div>
          </AdminCard>
        ))}
        {!videos.length ? <p className="rounded-xl border border-dashed border-white/10 p-4 text-center text-xs text-white/40">لا توجد فيديوهات في هذا التحديث.</p> : null}
      </AdminFormSection>
    </div>
  );
}
