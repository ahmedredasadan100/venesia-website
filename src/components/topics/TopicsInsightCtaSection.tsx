import Link from "next/link";
import {
  pageBlockCtaFontWeightClass,
  pageBlockTextAlignClass,
  pageBlockTextPlacementClass,
  resolvePageBlockTextFormat,
} from "../../lib/page-blocks/configs";

import type { TopicsInsightCtaContent } from "./topics-cms-mappers";

const DEFAULT_CTA: TopicsInsightCtaContent = {
  eyebrow: "Venesia Insight",
  title: "محتوى موثوق من مطور عقاري يعمل على الأرض.",
  description: "اسأل، افهم، وقارن قبل أي قرار.",
  buttonLabel: "تواصل معنا",
  buttonHref: "/contact",
};

type TopicsInsightCtaSectionProps = {
  cmsContent?: TopicsInsightCtaContent;
};

export default function TopicsInsightCtaSection({ cmsContent }: TopicsInsightCtaSectionProps = {}) {
  const cta = cmsContent ?? DEFAULT_CTA;
  const eyebrowFormat = resolvePageBlockTextFormat(cta, "eyebrow", { bold: true });
  const titleFormat = resolvePageBlockTextFormat(cta, "title", { bold: true });
  const highlightFormat = resolvePageBlockTextFormat(cta, "highlight", { bold: true });
  const descriptionFormat = resolvePageBlockTextFormat(cta, "description");
  const ctaFormat = resolvePageBlockTextFormat(cta, "cta");
  const backgroundClass = cta.backgroundStyle === "dark"
    ? "border-white/10 bg-[#080B10]/86"
    : cta.backgroundStyle === "gradient"
      ? "border-white/10 bg-[radial-gradient(circle_at_top,rgba(216,184,122,0.12),rgba(5,7,11,0.95)_55%)]"
      : "border-[#D8B87A]/20 bg-[#D8B87A]/[0.08]";

  return (
    <section className={`relative isolate overflow-hidden rounded-[1.6rem] border p-6 ${backgroundClass}`} dir="rtl" data-topics-insight-cta="">
      {cta.backgroundImage ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-cover bg-center opacity-20"
          style={{ backgroundImage: `url(${cta.backgroundImage})` }}
          data-topics-insight-image=""
        />
      ) : null}
      {eyebrowFormat.visible && cta.eyebrow ? (
        <p className={`text-xs uppercase tracking-[0.25em] text-[#D8B87A]/80 ${pageBlockTextAlignClass(eyebrowFormat.alignment)} ${eyebrowFormat.bold ? "font-bold" : "font-normal"}`}>{cta.eyebrow}</p>
      ) : null}

      {(titleFormat.visible && cta.title) || (highlightFormat.visible && cta.highlight) ? (
        <h3 className={`mt-3 text-xl leading-8 text-white ${pageBlockTextAlignClass(titleFormat.alignment, "container")} ${titleFormat.bold ? "font-bold" : "font-normal"}`}>
          {titleFormat.visible ? cta.title : null}
          {highlightFormat.visible && cta.highlight ? (
            <span className={`mt-2 block text-[#D8B87A] ${pageBlockTextAlignClass(highlightFormat.alignment)} ${highlightFormat.bold ? "font-bold" : "font-normal"}`}>{cta.highlight}</span>
          ) : null}
        </h3>
      ) : null}

      {descriptionFormat.visible && cta.description ? (
        <p className={`mt-3 text-sm leading-7 text-white/55 ${pageBlockTextAlignClass(descriptionFormat.alignment)} ${pageBlockTextPlacementClass(descriptionFormat.alignment)} ${descriptionFormat.bold ? "font-bold" : "font-normal"}`}>{cta.description}</p>
      ) : null}

      {ctaFormat.visible && (cta.buttonLabel || cta.secondaryCta?.label) ? (
        <div className={`mt-5 flex flex-wrap gap-3 ${ctaFormat.alignment === "center" ? "justify-center" : ctaFormat.alignment === "left" ? "justify-end" : "justify-start"}`}>
        {cta.buttonLabel ? (
        <Link
          href={cta.buttonHref}
          target={cta.primaryCta?.target === "_blank" ? "_blank" : undefined}
          rel={cta.primaryCta?.target === "_blank" ? "noreferrer" : undefined}
          className={`inline-flex rounded-full bg-[#D8B87A] px-5 py-3 text-sm ${pageBlockCtaFontWeightClass(cta.ctaBold, "font-medium")} text-[#06101C] transition hover:bg-[#c9a762]`}
        >
          {cta.buttonLabel}
        </Link>
        ) : null}
        {cta.secondaryCta?.label && cta.secondaryCta.href ? (
          <Link
            href={cta.secondaryCta.href}
            target={cta.secondaryCta.target === "_blank" ? "_blank" : undefined}
            rel={cta.secondaryCta.target === "_blank" ? "noreferrer" : undefined}
            className={`inline-flex rounded-full border border-[#D8B87A]/30 px-5 py-3 text-sm text-[#D8B87A] ${pageBlockCtaFontWeightClass(cta.ctaBold, "font-medium")} transition hover:border-[#D8B87A] hover:text-white`}
          >
            {cta.secondaryCta.label}
          </Link>
        ) : null}
        </div>
      ) : null}
    </section>
  );
}
