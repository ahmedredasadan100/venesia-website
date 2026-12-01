import {
  pageBlockTextAlignClass,
} from "../../lib/page-blocks/configs";

type IntroductionDataAttributes = Record<`data-${string}`, string>;

export function SidebarFeedPanel({
  eyebrow,
  title,
  formatting,
  presentation = "panel",
  contentPresentation = "panel",
  contentClassName,
  headingLevel = "h3",
  introductionDataAttributes,
  titleDataAttributes,
  descriptionDataAttributes,
  contentDataAttributes,
  children,
}: {
  eyebrow?: string;
  title: string;
  formatting?: import("../../lib/page-blocks/configs").PageBlockTextFormattingConfig;
  presentation?: "panel" | "separated";
  contentPresentation?: "panel" | "independent";
  contentClassName?: string;
  headingLevel?: "h2" | "h3";
  introductionDataAttributes?: IntroductionDataAttributes;
  titleDataAttributes?: IntroductionDataAttributes;
  descriptionDataAttributes?: IntroductionDataAttributes;
  contentDataAttributes?: IntroductionDataAttributes;
  children: React.ReactNode;
}) {
  const eyebrowVisible = formatting?.showEyebrow !== false;
  const titleVisible = formatting?.showTitle !== false;
  const eyebrowAlignment = formatting?.eyebrowAlignment ?? "right";
  const titleAlignment = formatting?.titleAlignment ?? "right";
  const Heading = headingLevel;
  if (presentation === "separated") {
    return (
      <section className="min-w-0 space-y-4" data-sidebar-feed-presentation="separated">
        {(titleVisible || (eyebrowVisible && eyebrow)) ? (
          <header {...introductionDataAttributes} className="space-y-2" data-sidebar-feed-introduction="">
            {titleVisible ? (
              <Heading {...titleDataAttributes} className={`flex items-center gap-3 border-s-2 border-[#D8B87A]/90 ps-3 text-xl leading-8 text-white ${pageBlockTextAlignClass(titleAlignment)} ${formatting?.titleBold === false ? "font-normal" : "font-bold"}`} data-sidebar-feed-title="">
                {titleAlignment !== "right" ? (
                  <span aria-hidden="true" className="h-px min-w-4 flex-1 bg-[#D8B87A]/65" data-sidebar-feed-rule="leading" />
                ) : null}
                <span className="min-w-0" data-sidebar-feed-title-text="">{title}</span>
                {titleAlignment !== "left" ? (
                  <span aria-hidden="true" className="h-px min-w-4 flex-1 bg-gradient-to-l from-[#D8B87A]/90 to-[#D8B87A]/20" data-sidebar-feed-rule="trailing" />
                ) : null}
              </Heading>
            ) : null}
            {eyebrowVisible && eyebrow ? (
              <p {...descriptionDataAttributes} className={`text-base leading-7 text-[#D8B87A]/90 ${pageBlockTextAlignClass(eyebrowAlignment)} ${formatting?.eyebrowBold ? "font-bold" : "font-normal"}`} data-sidebar-feed-description="">
                {eyebrow}
              </p>
            ) : null}
          </header>
        ) : null}
        <div {...contentDataAttributes} className={contentClassName ?? (contentPresentation === "independent" ? "min-w-0" : "rounded-[1.6rem] border border-white/10 bg-white/[0.03] p-3 backdrop-blur-sm sm:p-4")} data-sidebar-feed-items="">
          {children}
        </div>
      </section>
    );
  }
  return (
    <section className="rounded-[1.6rem] border border-white/10 bg-white/[0.03] p-5 backdrop-blur-sm">
      {eyebrowVisible && eyebrow ? (
        <p className={`text-xs uppercase tracking-[0.25em] text-[#D8B87A]/70 ${eyebrowAlignment === "center" ? "text-center" : eyebrowAlignment === "left" ? "text-left" : "text-right"} ${formatting?.eyebrowBold ? "font-bold" : "font-normal"}`}>{eyebrow}</p>
      ) : null}

      {titleVisible ? <h3
        className={
          `${eyebrowVisible && eyebrow ? "mt-3 " : ""}text-lg text-white ${titleAlignment === "center" ? "text-center" : titleAlignment === "left" ? "text-left" : "text-right"} ${formatting?.titleBold === false ? "font-normal" : "font-bold"}`
        }
      >
        {title}
      </h3> : null}

      <div className="mt-5">{children}</div>
    </section>
  );
}
