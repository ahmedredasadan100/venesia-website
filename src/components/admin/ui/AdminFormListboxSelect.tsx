"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { adminFormHintClassName, adminFormLabelClassName } from "../../../lib/admin/admin-ui-styles";

import AdminListboxSelect, {
  type AdminListboxSelectOption,
  type AdminListboxSelectProps,
} from "./AdminListboxSelect";

export type AdminFormListboxSelectProps = {
  name: string;
  options: readonly AdminListboxSelectOption[];
  id?: string;
  focusTargetId?: string;
  /** Additional field descriptions are retained alongside the current status. */
  ariaDescribedBy?: string;
  label?: ReactNode;
  /** Optional canonical title-row styling; does not alter control geometry. */
  labelClassName?: string;
  /** Optional label/control row; native selection and the default stack are unchanged. */
  layout?: "stack" | "inline";
  /** Let an inline label and control wrap when the row is too narrow. */
  inlineWrap?: boolean;
  /** @deprecated Both values resolve to the canonical field presentation. */
  presentation?: "default" | "panel";
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  showPlaceholderForEmptyValue?: boolean;
  allowEmptySelection?: boolean;
  required?: boolean;
  disabled?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  loading?: boolean;
  loadingMessage?: string;
  emptyMessage?: string;
  error?: string | null;
  hint?: ReactNode;
  className?: string;
  inline?: boolean;
  inlineClassName?: AdminListboxSelectProps["inlineClassName"];
  inlineOptionsClassName?: AdminListboxSelectProps["inlineOptionsClassName"];
  inlineOptionClassName?: AdminListboxSelectProps["inlineOptionClassName"];
  dir?: "rtl" | "ltr";
  sizing?: AdminListboxSelectProps["sizing"];
  controlSize?: AdminListboxSelectProps["controlSize"];
};

export default function AdminFormListboxSelect({
  name,
  options,
  id,
  focusTargetId,
  ariaDescribedBy,
  label,
  labelClassName,
  layout = "stack",
  inlineWrap = false,
  value: controlledValue,
  defaultValue = "",
  onChange,
  placeholder = "اختر",
  showPlaceholderForEmptyValue = false,
  allowEmptySelection = false,
  required = false,
  disabled = false,
  searchable = false,
  searchPlaceholder = "ابحث في الخيارات",
  loading = false,
  loadingMessage = "جارٍ تحميل الخيارات…",
  emptyMessage = "لا توجد خيارات متاحة.",
  error = null,
  hint,
  className = "",
  inline = false,
  inlineClassName,
  inlineOptionsClassName,
  inlineOptionClassName,
  dir = "rtl",
  sizing = "content-relaxed",
  controlSize,
}: AdminFormListboxSelectProps) {
  const generatedId = useId();
  const controlId = id ?? `admin-form-listbox-${generatedId}`;
  const nativeSelectRef = useRef<HTMLSelectElement>(null);
  const [internalValue, setInternalValue] = useState(defaultValue);
  const selectedValue = controlledValue ?? internalValue;
  const previousValueRef = useRef(selectedValue);

  useEffect(() => {
    if (previousValueRef.current === selectedValue) return;
    previousValueRef.current = selectedValue;
    nativeSelectRef.current?.dispatchEvent(
      new Event("change", { bubbles: true }),
    );
  }, [selectedValue]);

  function updateValue(next: string) {
    if (next === selectedValue) return;
    if (controlledValue === undefined) setInternalValue(next);
    onChange?.(next);
  }

  const unavailable = options.length === 0;
  const statusId = `${controlId}-status`;
  const labelId = `${controlId}-label`;
  const describedBy = [
    ariaDescribedBy,
    loading || error || unavailable || hint ? statusId : undefined,
  ].filter(Boolean).join(" ") || undefined;
  const labelText = typeof label === "string" ? label : placeholder;
  const titleClassName = labelClassName ?? adminFormLabelClassName({ textInset: true });
  const INLINE_WRAP_CLASS_NAME = "flex-wrap justify-between data-[admin-form-listbox-layout=inline]:flex";
  const wrapClassName = layout === "inline" && inlineWrap ? INLINE_WRAP_CLASS_NAME : "";

  return (
    <div
      dir={dir}
      data-admin-form-field=""
      data-admin-form-listbox=""
      data-admin-form-listbox-layout={layout}
      data-admin-form-listbox-state={
        loading ? "loading" : error ? "error" : unavailable ? "empty" : "ready"
      }
      className={[`min-w-0 ${layout === "inline" ? "grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-x-3 gap-y-2" : "space-y-2"}`, wrapClassName, className].filter(Boolean).join(" ")}
    >
      {label ? (
        <span id={labelId} className={titleClassName}>
          <span data-admin-form-label-text>{label}{required ? <> <span className="text-red-400">*</span></> : null}</span>
        </span>
      ) : null}

      <select
        ref={nativeSelectRef}
        id={`${controlId}-source`}
        name={name}
        value={selectedValue}
        required={required}
        disabled={disabled}
        tabIndex={-1}
        aria-hidden="true"
        data-admin-form-listbox-source=""
        onChange={(event) => updateValue(event.currentTarget.value)}
        className="sr-only"
      >
        {options.some((option) => option.value === "") ? null : (
          <option value="">{placeholder}</option>
        )}
        {options.map((option) => (
          <option
            key={option.value}
            value={option.value}
            disabled={option.disabled}
          >
            {option.label}
          </option>
        ))}
      </select>

      <div data-admin-form-field-control="" className={`min-w-0 ${layout === "inline" && !label ? "col-span-2" : ""}`.trim()}>
      <AdminListboxSelect
        id={controlId}
        triggerId={focusTargetId}
        value={selectedValue}
        options={options}
        onChange={updateValue}
        disabled={disabled || loading}
        placeholder={placeholder}
        showPlaceholderForEmptyValue={showPlaceholderForEmptyValue}
        allowEmptySelection={allowEmptySelection}
        ariaLabel={label ? undefined : labelText}
        ariaLabelledBy={label ? labelId : undefined}
        ariaDescribedBy={describedBy}
        ariaInvalid={Boolean(error)}
        searchable={searchable}
        searchPlaceholder={searchPlaceholder}
        emptyMessage={emptyMessage}
        inline={inline}
        inlineClassName={inlineClassName}
        inlineOptionsClassName={inlineOptionsClassName}
        inlineOptionClassName={inlineOptionClassName}
        dir={dir}
        sizing={sizing}
        controlSize={controlSize}
        className={sizing === "full" ? "w-full" : "max-w-full"}
      />
      </div>

      {loading ? (
        <p id={statusId} role="status" className={`text-xs text-white/45 ${layout === "inline" ? "col-span-2" : ""}`.trim()}>
          {loadingMessage}
        </p>
      ) : error ? (
        <p
          id={statusId}
          role="alert"
          className={`text-xs font-semibold text-red-300 ${layout === "inline" ? "col-span-2" : ""}`.trim()}
        >
          {error}
        </p>
      ) : unavailable ? (
        <p id={statusId} role="status" className={`text-xs text-white/45 ${layout === "inline" ? "col-span-2" : ""}`.trim()}>
          {emptyMessage}
        </p>
      ) : hint ? (
        <p id={statusId} className={`${adminFormHintClassName({ textInset: true })} ${layout === "inline" ? "col-span-2" : ""}`.trim()}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}
