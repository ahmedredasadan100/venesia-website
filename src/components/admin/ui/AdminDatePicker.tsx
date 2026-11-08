"use client";

import { useCallback, useLayoutEffect, useRef, type ComponentPropsWithRef } from "react";
import { ADMIN_DATE_ONLY_PATTERN, formatAdminDateOnly, isDateOnlyValue, parseDateOnlyInput } from "../../../lib/content-dates";

/**
 * Date-only controls edit a fixed presentation while the native calendar owns
 * ISO form submission and constraints. Local date/time remains entirely native.
 */
export type AdminDatePickerProps = Omit<ComponentPropsWithRef<"input">, "type"> & {
  type?: "date" | "datetime-local";
  calendarTrigger?: "external";
};

export function openAdminDatePicker(input: HTMLInputElement | null) {
  if (!input || input.matches(":disabled") || input.readOnly) return;
  const editor = input.closest("[data-admin-date-control]")?.querySelector<HTMLInputElement>("[data-admin-date-editor]");
  (editor ?? input).focus({ preventScroll: true });
  try {
    if (typeof input.showPicker === "function") {
      input.showPicker();
      return;
    }
  } catch {
    // Keep keyboard editing available when the browser cannot open a calendar.
  }
  input.click();
}

function editorValue(value: unknown) {
  return typeof value === "string" && isDateOnlyValue(value) ? formatAdminDateOnly(value) : "";
}

function validateEditor(editor: HTMLInputElement, calendar: HTMLInputElement) {
  const iso = parseDateOnlyInput(editor.value);
  const validity = calendar.validity;
  editor.setCustomValidity(iso === null
    ? `أدخل تاريخًا صالحًا بالصيغة ${ADMIN_DATE_ONLY_PATTERN}.`
    : validity.rangeUnderflow || validity.rangeOverflow || validity.stepMismatch
      ? "اختر تاريخًا ضمن النطاق المسموح."
      : "");
}

function DateOnlyPicker({
  ref, id, className, value, defaultValue, disabled, readOnly, required, form, autoFocus, tabIndex,
  min, max, step,
  calendarTrigger, onChange, onInvalid, "aria-label": ariaLabel, "aria-labelledby": labelledBy,
  "aria-describedby": describedBy, "aria-invalid": invalid, ...props
}: Omit<AdminDatePickerProps, "type">) {
  const editorRef = useRef<HTMLInputElement>(null);
  const calendarRef = useRef<HTMLInputElement>(null);
  const attachCalendar = useCallback((element: HTMLInputElement | null) => {
    calendarRef.current = element;
    if (typeof ref === "function") return ref(element);
    if (ref) ref.current = element;
  }, [ref]);

  useLayoutEffect(() => {
    const editor = editorRef.current;
    const calendar = calendarRef.current;
    if (value !== undefined && editor && calendar) editor.value = editorValue(calendar.value);
  }, [value]);

  useLayoutEffect(() => {
    const editor = editorRef.current;
    const calendar = calendarRef.current;
    if (editor && calendar) validateEditor(editor, calendar);
  }, [value, min, max, step]);

  useLayoutEffect(() => {
    const editor = editorRef.current;
    const calendar = calendarRef.current;
    const owner = calendar?.form;
    if (!editor || !calendar || !owner) return;

    function guardSubmit(event: SubmitEvent) {
      if (event.defaultPrevented || !editor || !calendar || calendar.matches(":disabled") || calendar.readOnly) return;
      validateEditor(editor, calendar);
      if (!editor.validity.customError) return;
      // AdminFormRuntime deliberately lets server validation own required/empty fields.
      event.preventDefault();
      editor.reportValidity();
    }

    function resetValidation() {
      queueMicrotask(() => {
        if (editor && calendar) validateEditor(editor, calendar);
      });
    }

    owner.addEventListener("submit", guardSubmit, true);
    owner.addEventListener("reset", resetValidation);
    return () => {
      owner.removeEventListener("submit", guardSubmit, true);
      owner.removeEventListener("reset", resetValidation);
    };
  }, [form]);

  const ownTrigger = calendarTrigger !== "external";
  return (
    <div data-admin-date-control="" className="relative min-w-0 flex-1">
      <input
        ref={editorRef}
        id={id}
        type="text"
        dir="ltr"
        form={form}
        autoFocus={autoFocus}
        tabIndex={tabIndex}
        disabled={disabled}
        readOnly={readOnly}
        required={required}
        aria-label={ariaLabel}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        aria-invalid={invalid}
        autoComplete="off"
        spellCheck={false}
        placeholder={ADMIN_DATE_ONLY_PATTERN}
        defaultValue={editorValue(value ?? defaultValue)}
        data-admin-date-editor=""
        className={`${className ?? ""} w-full cursor-text text-left ${ownTrigger ? "pl-9!" : ""}`.trim()}
        onInput={(event) => {
          const editor = event.currentTarget;
          const calendar = calendarRef.current;
          if (!calendar) return;
          const iso = parseDateOnlyInput(editor.value);
          if (iso !== null && iso !== calendar.value) {
            // Use the native setter so React observes the same input transition as a calendar selection.
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(calendar, iso);
            validateEditor(editor, calendar);
            calendar.dispatchEvent(new Event("input", { bubbles: true }));
          } else {
            validateEditor(editor, calendar);
          }
        }}
        onKeyDown={(event) => {
          if (event.altKey && event.key === "ArrowDown") {
            event.preventDefault();
            openAdminDatePicker(calendarRef.current);
          }
        }}
      />
      <input
        {...props}
        ref={attachCalendar}
        id={id ? `${id}-native` : undefined}
        type="date"
        form={form}
        value={value}
        defaultValue={defaultValue}
        disabled={disabled}
        readOnly={readOnly}
        required={required}
        min={min}
        max={max}
        step={step}
        tabIndex={-1}
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-11 w-full opacity-0"
        data-admin-date-picker=""
        onChange={(event) => {
          const editor = editorRef.current;
          if (editor) {
            editor.value = editorValue(event.currentTarget.value);
            validateEditor(editor, event.currentTarget);
          }
          onChange?.(event);
        }}
        onInvalid={(event) => {
          onInvalid?.(event);
          if (editorRef.current) {
            validateEditor(editorRef.current, event.currentTarget);
            event.preventDefault();
            editorRef.current.reportValidity();
          }
        }}
      />
      {ownTrigger ? (
        <button
          type="button"
          data-admin-date-trigger=""
          aria-label="فتح التقويم"
          disabled={disabled || readOnly}
          className="absolute bottom-0 left-0 flex h-11 w-9 items-center justify-center rounded text-[#D8B87A] focus-visible:outline focus-visible:outline-[#D8B87A] disabled:opacity-45"
          onClick={() => openAdminDatePicker(calendarRef.current)}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-4">
            <path d="M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z" />
          </svg>
        </button>
      ) : null}
    </div>
  );
}

export default function AdminDatePicker({ type = "date", calendarTrigger, ...props }: AdminDatePickerProps) {
  return type === "date"
    ? <DateOnlyPicker {...props} calendarTrigger={calendarTrigger} />
    : <input {...props} type={type} data-admin-date-picker="" />;
}
