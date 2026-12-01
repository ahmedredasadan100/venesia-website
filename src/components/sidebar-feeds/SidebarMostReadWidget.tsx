import PublicMediaImage from "../public/PublicMediaImage";
import Link from "next/link";

import type { SidebarArticleItem } from "../../lib/content-feeds/types";
import {
  DEFAULT_FEED_ARTICLE_CARD_PRESENTATION,
  type FeedArticleCardPresentation,
  type FeedPopularPresentationVariant,
} from "../../lib/feed-modules/types";
import { pageBlockTextAlignClass, resolveContentImageVisibility } from "../../lib/page-blocks/configs";
import { SidebarFeedPanel } from "./SidebarFeedPanel";
import FeedGroupedList from "../feed-modules/FeedGroupedList";
import { feedGridColumnsClass } from "../feed-modules/feed-presentation-layout";

type SidebarMostReadWidgetProps = {
  items: SidebarArticleItem[];
  eyebrow?: string | null;
  title: string;
  showImage?: boolean;
  showDate?: boolean;
  showExcerpt?: boolean;
  cardFormatting?: FeedArticleCardPresentation;
  presentationVariant: FeedPopularPresentationVariant;
  formatting?: import("../../lib/page-blocks/configs").PageBlockTextFormattingConfig;
};

const POPULAR_SEPARATOR_CLASS_NAME = "[&>*]:relative [&>*:not(:last-child)]:after:absolute [&>*:not(:last-child)]:after:inset-x-0 [&>*:not(:last-child)]:after:bottom-0 [&>*:not(:last-child)]:after:h-px [&>*:not(:last-child)]:after:rounded-none [&>*:not(:last-child)]:after:bg-[#D8B87A]/25 [&>*:not(:last-child)]:after:content-['']";

export default function SidebarMostReadWidget({
  items,
  eyebrow,
  title,
  showImage: imageAllowed = true,
  showDate = true,
  showExcerpt = false,
  cardFormatting,
  presentationVariant,
  formatting,
}: SidebarMostReadWidgetProps) {
  if (!items.length) return null;

  const resolvedCardFormatting = cardFormatting ?? {
    ...DEFAULT_FEED_ARTICLE_CARD_PRESENTATION,
    showDate,
    showExcerpt,
  };
  const cards = items.map((item, index) => {
    const showImage = resolveContentImageVisibility(imageAllowed, item.image, "RESERVED");
    const hasDate =
      resolvedCardFormatting.showDate && Boolean(item.date?.trim());
    const hasExcerpt =
      resolvedCardFormatting.showExcerpt && Boolean(item.excerpt?.trim());
    const hasText = resolvedCardFormatting.showTitle || hasDate || hasExcerpt;

    return (
      <Link
        key={`${item.href}-${item.title}`}
        href={item.href}
        className="group flex h-full items-center gap-3 rounded-2xl border border-transparent p-2 transition hover:border-[#D8B87A]/25 hover:bg-[#D8B87A]/[0.04]"
        data-feed-article-card="popular"
        data-feed-article-views={item.viewsCount}
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#D8B87A]/70 text-sm text-[#D8B87A]">
          {index + 1}
        </span>
        {showImage ? (
          <div className="relative h-14 w-16 shrink-0 overflow-hidden rounded-xl">
            <PublicMediaImage
              src={item.image}
              alt={item.imageAlt}
              fill
              sizes="64px"
              className="object-cover transition-transform duration-700 group-hover:scale-105"
            />
          </div>
        ) : null}
        {hasText ? (
          <div className="min-w-0 flex-1 space-y-1">
            {resolvedCardFormatting.showTitle ? (
              <h4
                className={`line-clamp-3 text-base leading-6 text-white/90 transition group-hover:text-[#D8B87A] ${resolvedCardFormatting.titleBold ? "font-bold" : "font-normal"} ${pageBlockTextAlignClass(resolvedCardFormatting.titleAlignment)}`.trim()}
                data-feed-article-title=""
              >
                {item.title}
              </h4>
            ) : null}
            {hasDate ? (
              <p
                className={`text-xs text-white/35 ${resolvedCardFormatting.dateBold ? "font-bold" : "font-normal"} ${pageBlockTextAlignClass(resolvedCardFormatting.dateAlignment)}`.trim()}
                data-feed-article-date=""
              >
                {item.date}
              </p>
            ) : null}
            {hasExcerpt ? (
              <p
                className={`line-clamp-2 text-xs leading-6 text-white/45 ${resolvedCardFormatting.excerptBold ? "font-bold" : "font-normal"} ${pageBlockTextAlignClass(resolvedCardFormatting.excerptAlignment)}`.trim()}
                data-feed-article-excerpt=""
              >
                {item.excerpt}
              </p>
            ) : null}
          </div>
        ) : null}
      </Link>
    );
  });

  return (
    <SidebarFeedPanel eyebrow={eyebrow ?? undefined} title={title} formatting={formatting} presentation="separated">
      {presentationVariant.layout === "list" ? (
        <FeedGroupedList
          itemsPerGroup={presentationVariant.list.itemsPerGroup}
          showDots={presentationVariant.list.showDots}
          intervalSeconds={presentationVariant.list.intervalSeconds}
          itemLabel="الأكثر قراءة"
          className={`${POPULAR_SEPARATOR_CLASS_NAME} [&>*]:py-3 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0`}
        >
          {cards}
        </FeedGroupedList>
      ) : (
        <div
          className={`grid gap-4 ${POPULAR_SEPARATOR_CLASS_NAME} ${feedGridColumnsClass(presentationVariant.columns)}`}
          data-feed-presentation="grid"
          data-feed-grid-columns={presentationVariant.columns}
        >
          {cards}
        </div>
      )}
    </SidebarFeedPanel>
  );
}
