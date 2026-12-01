import type { ReactNode } from "react";
import {
  ADMIN_CARD_PREMIUM_SURFACE_CLASS_NAME,
  ADMIN_FORM_FIELD_CARD_PADDING_CLASS_NAMES,
} from "../../../lib/admin/admin-ui-styles";

type AdminCardProps = {
  id?: string;
  children: ReactNode;
  className?: string;
  interactive?: boolean;
  /** Ordinary field cards use the canonical field inset; section cards own their layout. */
  presentation?: "default" | "premium" | "field";
  /** Center natural field content when an explicit Grid contract stretches the card. */
  contentAlignment?: "center";
  /** Opt into a natural-width card bounded by its existing layout slot. */
  sizing?: "content";
};

export default function AdminCard({
  id,
  children,
  className = "",
  interactive = false,
  presentation,
  contentAlignment,
  sizing,
}: AdminCardProps) {
  return (
    <section
      id={id}
      data-admin-form-card=""
      data-admin-form-inline-frame={presentation === "field" ? "" : undefined}
      data-admin-form-card-content-alignment={contentAlignment}
      data-admin-form-card-sizing={sizing === "content" ? "content" : undefined}
      className={`relative ${ADMIN_CARD_PREMIUM_SURFACE_CLASS_NAME} ${
        interactive
          ? "transition duration-300 hover:-translate-y-0.5 hover:border-[#D8B87A]/28 hover:bg-[#10131A]/82 hover:shadow-[0_24px_90px_rgba(0,0,0,0.3)]"
          : ""
      } ${className}${presentation === "field" ? ` ${ADMIN_FORM_FIELD_CARD_PADDING_CLASS_NAMES.self}` : ""}${contentAlignment === "center" ? " grid content-center" : ""}${sizing === "content" ? " w-fit max-w-full" : ""}`}
    >
      {children}
    </section>
  );
}
