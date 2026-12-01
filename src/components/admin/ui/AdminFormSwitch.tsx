import type { ChangeEventHandler, ReactNode } from "react";
import { ADMIN_FORM_FIELD_CARD_PADDING_CLASS_NAMES, ADMIN_FORM_INLINE_FIELD_COLUMN_GAP_CLASS_NAME, adminFormLabelClassName, type AdminFormControlSize } from "../../../lib/admin/admin-ui-styles";
import AdminCard from "./AdminCard";

export const ADMIN_FORM_SWITCH_SURFACE_CLASS_NAME =
  "min-h-11 rounded-xl border border-white/10 bg-black/16 px-4 py-2.5";
export const ADMIN_FORM_SWITCH_COMPACT_SURFACE_CLASS_NAME =
  "h-8 min-w-20 justify-between border border-white/10 bg-white/[0.035] px-2.5 py-1.5";

export type AdminFormSwitchProps = {
  id?: string;
  name?: string;
  label: ReactNode;
  /** Apply the shared inset to the visible field title. */
  labelTextInset?: boolean;
  /** Keep the accessible label when the parent already supplies the visible caption. */
  showLabel?: boolean;
  icon?: ReactNode;
  defaultChecked?: boolean;
  checked?: boolean;
  onChange?: ChangeEventHandler<HTMLInputElement>;
  disabled?: boolean;
  surface?: boolean;
  /** One shared Premium Card for an independent Boolean setting. */
  presentation?: "default" | "premium" | "premium-inline" | "field";
  /** The containing card owns the surface; keep the native label and control. */
  embedded?: boolean;
  /** Inline settings keep the same native checkbox and label participation. */
  embeddedLayout?: "stacked" | "inline";
  value?: string;
  /** Submitted before the checkbox so FormData.getAll(name).at(-1) is authoritative. */
  uncheckedValue?: string;
  className?: string;
  describedBy?: string;
  wrapLabel?: boolean;
  /** Size the standalone field surface; the native switch track keeps its geometry. */
  controlSize?: AdminFormControlSize;
};

export default function AdminFormSwitch({
  id,
  name,
  label,
  labelTextInset = false,
  showLabel = true,
  icon,
  defaultChecked = false,
  checked,
  onChange,
  disabled = false,
  surface = true,
  presentation = "default",
  embedded = false,
  embeddedLayout = "stacked",
  value,
  uncheckedValue,
  className = "",
  describedBy,
  wrapLabel = false,
  controlSize,
}: AdminFormSwitchProps) {
  const switchControl = (
    <span className="relative inline-flex h-5 w-9 shrink-0">
      {name && uncheckedValue !== undefined ? (
        <input type="hidden" name={name} value={uncheckedValue} />
      ) : null}
      <input
        type="checkbox"
        role="switch"
        name={name}
        defaultChecked={checked === undefined ? defaultChecked : undefined}
        checked={checked}
        onChange={onChange}
        disabled={disabled}
        value={value}
        aria-describedby={describedBy}
        className="peer sr-only"
      />
      <span className="absolute inset-0 rounded-full bg-white/10 transition peer-checked:bg-[#C9972F] peer-focus-visible:ring-2 peer-focus-visible:ring-[#E2B84F]" />
      <span className="absolute start-0.5 top-0.5 size-4 rounded-full bg-white/80 shadow transition peer-checked:translate-x-4 peer-checked:bg-white rtl:peer-checked:-translate-x-4" />
    </span>
  );
  const fieldCard = presentation === "field";
  const labelClassName = surface || presentation === "premium" || fieldCard ? "min-w-0 text-start leading-5" : undefined;
  const title = labelTextInset && showLabel ? (
    <span className={adminFormLabelClassName({ textInset: true })}>
      <span data-admin-form-label-text>{label}</span>
    </span>
  ) : label;
  const labelContent = (
    <span className={showLabel ? labelClassName : "sr-only"}>
      {title}
    </span>
  );

  if (presentation === "premium-inline") {
    return (
      <AdminCard presentation="premium" className="px-2.5 py-2.5">
        <label
          id={id}
          data-admin-form-switch-surface="premium-inline"
          className={`flex min-w-0 cursor-pointer items-center gap-1 text-xs leading-5 text-white/70 ${disabled ? "cursor-not-allowed opacity-55" : ""} ${className}`.trim()}
        >
          {icon ? (
            <span aria-hidden="true" className="inline-flex size-4 shrink-0 items-center justify-center text-[#D8B87A] [&>svg]:size-4">
              {icon}
            </span>
          ) : null}
          <span className={showLabel ? "min-w-0 flex-1 text-start leading-5" : "sr-only"}>{title}</span>
          {switchControl}
        </label>
      </AdminCard>
    );
  }

  if (presentation === "premium" || fieldCard) {
    return (
      <AdminCard presentation={fieldCard ? "field" : "premium"} className={fieldCard ? "h-full" : "h-full p-3"}>
        <label
          id={id}
          data-admin-form-switch-surface="premium"
          className={`flex h-full min-w-0 cursor-pointer items-center justify-between text-xs leading-5 text-white/70 ${fieldCard ? ADMIN_FORM_INLINE_FIELD_COLUMN_GAP_CLASS_NAME : "gap-2"} ${fieldCard && controlSize === "compact" ? "min-h-9" : ""} ${disabled ? "cursor-not-allowed opacity-55" : ""} ${className}`.trim()}
        >
          {labelContent}
          {switchControl}
        </label>
      </AdminCard>
    );
  }

  if (embedded) {
    return (
      <label
        id={id}
        data-admin-form-switch-surface="embedded"
        data-admin-form-switch-layout={embeddedLayout === "inline" ? embeddedLayout : undefined}
        className={`${embeddedLayout === "inline" ? `flex min-w-0 cursor-pointer items-center justify-between ${ADMIN_FORM_INLINE_FIELD_COLUMN_GAP_CLASS_NAME}` : "flex h-full min-w-0 cursor-pointer flex-col items-start justify-between gap-3"} ${disabled ? "cursor-not-allowed opacity-55" : ""} ${className}`.trim()}
      >
        {labelContent}
        <span className={embeddedLayout === "inline" ? `inline-flex ${showLabel ? "min-h-[var(--admin-inline-switch-row-min,0px)] " : ""}shrink-0 items-center` : "inline-flex min-h-11 items-center"}>{switchControl}</span>
      </label>
    );
  }

  return (
    <label
      id={id}
      data-admin-form-switch-surface={surface ? "card" : "compact"}
      data-admin-form-switch-control-size={controlSize}
      className={`${surface ? "grid grid-cols-[minmax(0,1fr)_auto] gap-3" : "inline-flex gap-2"} min-w-0 cursor-pointer items-center text-xs text-white/70 ${surface || wrapLabel ? "leading-5" : "lg:whitespace-nowrap"} ${
        surface
          ? controlSize === "compact"
            ? `min-h-9 rounded-xl border border-white/10 bg-black/16 ${ADMIN_FORM_FIELD_CARD_PADDING_CLASS_NAMES.self}`
            : ADMIN_FORM_SWITCH_SURFACE_CLASS_NAME
          : ADMIN_FORM_SWITCH_COMPACT_SURFACE_CLASS_NAME
      } ${disabled ? "cursor-not-allowed opacity-55" : ""} ${className}`.trim()}
    >
      {surface ? (
        <>
          {labelContent}
          {switchControl}
        </>
      ) : (
        <>
          {switchControl}
          {labelContent}
        </>
      )}
    </label>
  );
}
