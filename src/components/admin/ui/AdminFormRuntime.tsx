"use client";

import { unstable_rethrow, useRouter } from "next/navigation";
import { flushSync, useFormStatus } from "react-dom";
import { QueryClientContext } from "@tanstack/react-query";
import {
  createContext,
  useActionState,
  useCallback,
  useContext,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type Ref,
  type MutableRefObject,
  type RefObject,
} from "react";

import type { AdminActionFeedback } from "../../../lib/admin/admin-action-feedback";
import { ADMIN_FORM_FIELD_CARD_PADDING_CLASS_NAMES } from "../../../lib/admin/admin-ui-styles";
import {
  captureAdminFormControls,
  reportInvalidAdminDateDraft,
  restoreAdminFormControls,
  serializeAdminForm,
  type AdminFormControlSnapshot,
} from "../../../lib/admin/form-dom-preservation";
import {
  createAdminFormInitialState,
  createAdminFormErrorState,
  resolveAdminFormNavigationDecision,
  shouldAcceptAdminFormSource,
  withAdminFormCacheWarning,
  type AdminFormAction,
  type AdminFormActionState,
  type AdminFormMode,
  type AdminFormNavigationContract,
} from "../../../lib/admin/form-runtime";
import { invalidateAdminEntityListCaches } from "../../../lib/admin/entity-list/data-engine/instant-mutation-cache";
import { resolveSafeInternalPath } from "../../../lib/security/safe-internal-path";
import { useAdminFeedback } from "../AdminFeedbackProvider";
import AdminConfirmDialog from "./AdminConfirmDialog";
import { AdminStickyFormBar } from "./AdminForm";
import { AdminModuleTabIcon } from "./AdminModuleTabs";

const LEAVE_WARNING = "لديك تعديلات غير محفوظة. هل تريد الإغلاق دون حفظها؟";

/** Field protection for the existing native-action and specialized form owners. */
export function AdminFormPendingFields({ children, pending: externalPending = false, className = "contents" }: {
  children: ReactNode;
  pending?: boolean;
  className?: string;
}) {
  const status = useFormStatus();
  const pending = externalPending || status.pending;
  const fieldsRef = useRef<HTMLFieldSetElement>(null);
  useLayoutEffect(() => {
    const form = fieldsRef.current?.form;
    if (!form || !pending) return;
    const blockDuplicate = (event: Event) => event.preventDefault();
    form.addEventListener("submit", blockDuplicate, true);
    return () => form.removeEventListener("submit", blockDuplicate, true);
  }, [pending]);
  return <fieldset ref={fieldsRef} disabled={pending} inert={pending} aria-busy={pending || undefined}
    data-admin-form-pending-fields="" className={className}>{children}</fieldset>;
}

function resolveForm(root: HTMLElement | null) {
  if (root instanceof HTMLFormElement) return root;
  return root?.closest("form") ?? null;
}

type PendingNavigation =
  | {
      kind: "href";
      href: string;
    }
  | {
      kind: "callback";
      callback: () => void;
    };

export type AdminUnsavedChangesGuardOptions<T extends HTMLElement> = {
  rootRef: RefObject<T | null>;
  pending?: boolean;
  resetKey?: unknown;
  projectionRevision?: number;
  onNavigate?: () => void;
  title?: string;
  description?: string;
  confirmLabel?: string;
};

export type AdminUnsavedChangesGuard = {
  isDirty: boolean;
  hasUnsavedChanges: () => boolean;
  markClean: (submittedBaseline?: string) => void;
  requestNavigation: (href: string) => void;
  requestCallback: (callback: () => void) => void;
  dialog: ReactNode;
};

export function useAdminUnsavedChangesGuard<T extends HTMLElement>({
  rootRef,
  pending = false,
  resetKey,
  projectionRevision = 0,
  onNavigate,
  title = "إغلاق دون حفظ؟",
  description = LEAVE_WARNING,
  confirmLabel = "إغلاق دون حفظ",
}: AdminUnsavedChangesGuardOptions<T>): AdminUnsavedChangesGuard {
  const router = useRouter();
  const baselineRef = useRef("");
  const dirtyRef = useRef(false);
  const allowNavigationRef = useRef(false);
  const pendingRef = useRef(pending);
  const wasPendingRef = useRef(false);
  const [isDirty, setIsDirty] = useState(false);
  const [pendingNavigation, setPendingNavigation] =
    useState<PendingNavigation | null>(null);

  const updateDirty = useCallback((nextDirty: boolean) => {
    dirtyRef.current = nextDirty;
    setIsDirty(nextDirty);
  }, []);

  const readForm = useCallback(() => resolveForm(rootRef.current), [rootRef]);

  const markClean = useCallback(
    (submittedBaseline?: string) => {
      const form = readForm();
      if (submittedBaseline !== undefined) {
        baselineRef.current = submittedBaseline;
      } else if (form) {
        baselineRef.current = serializeAdminForm(form);
      }
      allowNavigationRef.current = false;
      updateDirty(
        form ? serializeAdminForm(form) !== baselineRef.current : false,
      );
    },
    [readForm, updateDirty],
  );

  const navigate = useCallback(
    (href: string) => {
      const destination = new URL(href, window.location.href);
      if (destination.origin === window.location.origin) {
        router.push(
          `${destination.pathname}${destination.search}${destination.hash}`,
        );
        return;
      }
      window.location.assign(destination.href);
    },
    [router],
  );

  const leave = useCallback(
    (href: string) => {
      allowNavigationRef.current = true;
      updateDirty(false);
      setPendingNavigation(null);
      onNavigate?.();
      navigate(href);
    },
    [navigate, onNavigate, updateDirty],
  );

  const completeCallback = useCallback(
    (callback: () => void) => {
      allowNavigationRef.current = true;
      updateDirty(false);
      setPendingNavigation(null);
      onNavigate?.();
      callback();
    },
    [onNavigate, updateDirty],
  );

  const requestNavigation = useCallback(
    (href: string) => {
      const decision = resolveAdminFormNavigationDecision({
        pending: pendingRef.current,
        dirty: dirtyRef.current,
        navigationAllowed: allowNavigationRef.current,
      });
      if (decision === "blocked_pending") return;
      if (decision === "navigate") {
        leave(href);
        return;
      }
      setPendingNavigation({ kind: "href", href });
    },
    [leave],
  );

  const requestCallback = useCallback(
    (callback: () => void) => {
      const decision = resolveAdminFormNavigationDecision({
        pending: pendingRef.current,
        dirty: dirtyRef.current,
        navigationAllowed: allowNavigationRef.current,
      });
      if (decision === "blocked_pending") return;
      if (decision === "navigate") {
        completeCallback(callback);
        return;
      }
      setPendingNavigation({ kind: "callback", callback });
    },
    [completeCallback],
  );

  useLayoutEffect(() => {
    const form = readForm();
    if (form) baselineRef.current = serializeAdminForm(form);
    dirtyRef.current = false;
    allowNavigationRef.current = false;
  }, [readForm, resetKey, updateDirty]);

  useEffect(() => {
    const resolvedForm = readForm();
    if (!resolvedForm) return;
    const form: HTMLFormElement = resolvedForm;
    const ownerDocument = form.ownerDocument;

    function handleFormChange(event: Event) {
      const target = event.target;
      if (!(target instanceof Node) || !form.contains(target)) return;
      updateDirty(serializeAdminForm(form) !== baselineRef.current);
    }

    ownerDocument.addEventListener("input", handleFormChange);
    ownerDocument.addEventListener("change", handleFormChange);
    return () => {
      ownerDocument.removeEventListener("input", handleFormChange);
      ownerDocument.removeEventListener("change", handleFormChange);
    };
  }, [readForm, updateDirty]);

  useLayoutEffect(() => {
    if (projectionRevision === 0) return;
    const form = readForm();
    if (form) {
      updateDirty(serializeAdminForm(form) !== baselineRef.current);
    }
  }, [projectionRevision, readForm, updateDirty]);

  useLayoutEffect(() => {
    pendingRef.current = pending;
    if (pending) {
      wasPendingRef.current = true;
    }
  }, [pending]);

  useEffect(() => {
    if (pending) return;
    if (!wasPendingRef.current) return;

    wasPendingRef.current = false;
    allowNavigationRef.current = false;
    const form = readForm();
    if (form) {
      updateDirty(serializeAdminForm(form) !== baselineRef.current);
    }
  }, [pending, readForm, updateDirty]);

  useEffect(() => {
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      if (
        (!dirtyRef.current && !pendingRef.current) ||
        allowNavigationRef.current
      )
        return;
      event.preventDefault();
      event.returnValue = "";
    }

    function handleLinkNavigation(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target;
      const anchor =
        target instanceof Element
          ? target.closest<HTMLAnchorElement>("a[href]")
          : null;
      if (
        !anchor ||
        anchor.target === "_blank" ||
        anchor.hasAttribute("download")
      ) {
        return;
      }
      if (pendingRef.current) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      const destination = new URL(anchor.href, window.location.href);
      const current = new URL(window.location.href);
      if (
        destination.origin === current.origin &&
        destination.pathname === current.pathname &&
        destination.search === current.search
      ) {
        return;
      }
      if (!dirtyRef.current || allowNavigationRef.current) {
        onNavigate?.();
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      setPendingNavigation({ kind: "href", href: destination.href });
    }

    window.addEventListener("beforeunload", handleBeforeUnload);
    document.addEventListener("click", handleLinkNavigation, true);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      document.removeEventListener("click", handleLinkNavigation, true);
    };
  }, [onNavigate]);

  const dialog = pendingNavigation ? (
    <div data-admin-unsaved-dialog="" className="contents">
      <AdminConfirmDialog
        open
        title={title}
        description={description}
        confirmLabel={confirmLabel}
        onCancel={() => setPendingNavigation(null)}
        onConfirm={() => {
          if (pendingNavigation.kind === "href") {
            leave(pendingNavigation.href);
            return;
          }
          completeCallback(pendingNavigation.callback);
        }}
      />
    </div>
  ) : null;

  return {
    isDirty,
    hasUnsavedChanges: () => {
      const form = readForm();
      return form ? serializeAdminForm(form) !== baselineRef.current : dirtyRef.current;
    },
    markClean,
    requestNavigation,
    requestCallback,
    dialog,
  };
}

export type AdminFormRuntimeContextValue<TResult = unknown> = {
  state: AdminFormActionState<TResult>;
  mode: AdminFormMode;
  pending: boolean;
  fieldErrors: Record<string, string[]>;
  isDirty: boolean;
  notifyProjectionChange: () => void;
  clearFieldErrors: (names: readonly string[]) => void;
  requestInternalNavigation: (href: string) => void;
  requestClose: () => void;
};

const AdminFormRuntimeContext =
  createContext<AdminFormRuntimeContextValue | null>(null);

export function useAdminFormRuntime() {
  const context = useContext(AdminFormRuntimeContext);
  if (!context) {
    throw new Error(
      "useAdminFormRuntime must be used inside AdminFormRuntime.",
    );
  }
  return context;
}

export function useOptionalAdminFormRuntime() {
  return useContext(AdminFormRuntimeContext);
}

export type AdminFormRuntimeHandle = {
  requestClose: () => void;
};

export type AdminFormRuntimeProps<TResult = unknown> = {
  initialState?: AdminFormActionState<TResult>;
  mode: AdminFormMode;
  entityKey: string;
  /** Persisted revision for redirecting editors; the owner accepts it when safe. */
  savedRevision?: string;
  /** Opt-in field finalization before submitted values and controls are captured. */
  finalizeFieldsOnSubmit?: boolean;
  /** Preserve native constraint validation for redirecting editors that already use it. */
  noValidate?: boolean;
  closeHref?: string;
  onClose?: () => void;
  onSuccess?: (state: AdminFormActionState<TResult>) => void;
  /** Domain-declared list entities affected by a confirmed structured save. */
  invalidateEntities?: readonly string[];
  /** Modal editors can settle their active list before exposing its next action. */
  invalidationRefetchType?: "none" | "active";
  runtimeRef?: Ref<AdminFormRuntimeHandle>;
  navigation?: AdminFormNavigationContract;
  formId?: string;
  className?: string;
  children:
    ReactNode | ((context: AdminFormRuntimeContextValue<TResult>) => ReactNode);
} & (
  | { action: AdminFormAction<TResult>; redirectAction?: never }
  | { action?: never; redirectAction: (formData: FormData) => void | Promise<void> }
);

function firstFieldError(state: AdminFormActionState) {
  return Object.entries(state.fieldErrors ?? {}).find(
    ([, messages]) => messages.length > 0,
  )?.[0];
}

function focusTarget(targetIdOrName: string) {
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      const escapedName = CSS.escape(targetIdOrName);
      const field =
        document.getElementById(targetIdOrName) ??
        document.querySelector<HTMLElement>(`[name="${escapedName}"]`);
      const target = field?.matches("[data-admin-date-picker][type=date]")
        ? field.closest("[data-admin-date-control]")?.querySelector<HTMLElement>("[data-admin-date-editor]") ?? field
        : field;
      if (!target) return;
      const prefersReducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      target.scrollIntoView({
        behavior: prefersReducedMotion ? "auto" : "smooth",
        block: "center",
      });
      const focusableSelector =
        'input:not([type="hidden"]):not([disabled]), textarea:not([disabled]), select:not([disabled]), button:not([disabled]), [contenteditable="true"], [tabindex]:not([tabindex="-1"])';
      const focusable = target.matches(focusableSelector)
        ? target
        : target.querySelector<HTMLElement>(focusableSelector);
      focusable?.focus({ preventScroll: true });
    });
  });
}

function revealFormError(
  state: AdminFormActionState,
  navigation?: AdminFormNavigationContract,
) {
  const fieldName = state.focusTarget ?? firstFieldError(state);
  if (!fieldName) return;
  const target = navigation?.fields[fieldName];
  const targetId = target?.targetId ?? fieldName;
  const tabId = state.tabTarget ?? target?.tabId;

  if (tabId && navigation?.eventName) {
    window.dispatchEvent(
      new CustomEvent(navigation.eventName, {
        detail: { tabId, targetId },
      }),
    );
    return;
  }
  focusTarget(targetId);
}

function formFeedback(state: AdminFormActionState): AdminActionFeedback | null {
  if (state.status === "idle") return null;
  const hasFieldErrors = Object.values(state.fieldErrors ?? {}).some(
    (messages) => messages.length > 0,
  );
  if (state.status === "error" && hasFieldErrors) return null;
  return {
    variant:
      state.status === "success"
        ? "success"
        : state.status === "warning"
          ? "warning"
          : "danger",
    title:
      state.title ??
      (state.status === "success"
        ? "تم الحفظ"
        : state.status === "warning"
          ? "تم الحفظ مع تنبيه"
          : "تعذر حفظ البيانات"),
    message:
      state.message ??
      (state.status === "success"
        ? "تم حفظ البيانات بنجاح."
        : state.status === "warning"
          ? "تم حفظ البيانات، لكن توجد خطوة تحتاج مراجعة."
          : "راجع البيانات وحاول مرة أخرى."),
    layout: "inline",
    dismissible: true,
    lifecycle: "manual",
  };
}

export default function AdminFormRuntime<TResult = unknown>(
  props: AdminFormRuntimeProps<TResult>,
) {
  const revisionGuardRef = useRef<(() => boolean) | null>(null);
  const [accepted, setAccepted] = useState(props);
  const [settled, notifySettled] = useState(0);
  const onSettled = useCallback(() => notifySettled((value) => value + 1), []);
  const changed = props.savedRevision !== undefined &&
    props.entityKey === accepted.entityKey &&
    props.savedRevision !== accepted.savedRevision;
  // Keep the mounted fields on their accepted revision until their dirty/pending
  // guard has inspected the live form after commit. A new RSC payload alone is
  // not permission to discard edits made since that read began.
  useLayoutEffect(() => {
    if (props.entityKey !== accepted.entityKey ||
      (changed && revisionGuardRef.current?.() !== false)) {
      setAccepted(props);
    }
  }, [accepted.entityKey, changed, props, settled]);
  const current = changed ? accepted : props;
  return (
    <AdminFormRuntimeInstance
      key={`${current.entityKey}:${current.savedRevision ?? ""}`}
      {...current}
      revisionGuardRef={revisionGuardRef}
      onSettled={onSettled}
    />
  );
}

function AdminFormRuntimeInstance<TResult = unknown>({
  action,
  redirectAction,
  initialState,
  mode,
  entityKey,
  finalizeFieldsOnSubmit = false,
  noValidate = true,
  closeHref,
  onClose,
  onSuccess,
  invalidateEntities,
  invalidationRefetchType = "none",
  runtimeRef,
  navigation,
  formId,
  className = "",
  children,
  revisionGuardRef,
  onSettled,
}: AdminFormRuntimeProps<TResult> & {
  revisionGuardRef: MutableRefObject<(() => boolean) | null>;
  onSettled: () => void;
}) {
  const router = useRouter();
  // Generic forms need no Query provider unless they adopt list invalidation.
  const queryClient = useContext(QueryClientContext);
  const { publishFeedback, clearFeedback } = useAdminFeedback();
  const feedbackChannel = `form:${entityKey}`;
  const redirectingSubmission = useRef(false);
  const clearFormFeedback = useCallback(
    () => clearFeedback(feedbackChannel),
    [clearFeedback, feedbackChannel],
  );
  const [resolvedInitialState] = useState<AdminFormActionState<TResult>>(
    () => initialState ?? createAdminFormInitialState<TResult>(mode),
  );
  const [state, formAction, actionPending] = useActionState(
    async (previousState: AdminFormActionState<TResult>, formData: FormData) => {
      if (action) {
        const unconfirmed = () => ({
          ...createAdminFormErrorState(
            mode,
            "تعذر تأكيد الحفظ",
            "لم تتأكد نتيجة الكتابة. احتُفظ ببيانات النموذج؛ تحقّق من المصدر قبل إعادة الحفظ.",
          ),
          revision: previousState.revision + 1,
        } as AdminFormActionState<TResult>);
        let result: AdminFormActionState<TResult>;
        try {
          result = await action(previousState, formData);
        } catch (error) {
          unstable_rethrow(error);
          // A transport/command failure is not evidence of a committed write.
          return unconfirmed();
        }
        if (result?.status === "error") return result;
        if (result?.status !== "success" && result?.status !== "warning") {
          return unconfirmed();
        }
        if (!invalidateEntities?.length) return result;
        try {
          if (!queryClient) throw new Error("Admin list query provider is missing.");
          await invalidateAdminEntityListCaches(
            queryClient,
            invalidateEntities,
            invalidationRefetchType,
          );
          return result;
        } catch {
          // Only cache settlement is inside this catch. Never replay the action.
          return withAdminFormCacheWarning(result);
        }
      }
      // Existing schema-editor saves finish via Next's redirect contract. Only
      // application failures become form results; framework control flow stays intact.
      try {
        redirectingSubmission.current = true;
        await redirectAction(formData);
        redirectingSubmission.current = false;
        return { ...previousState, status: "error" as const, revision: previousState.revision + 1,
          title: "تعذر تأكيد الحفظ", message: "لم تصل نتيجة الحفظ. حدّث الصفحة للتحقق قبل إعادة المحاولة." };
      } catch (error) {
        unstable_rethrow(error);
        redirectingSubmission.current = false;
        return { ...previousState, status: "error" as const, revision: previousState.revision + 1,
          title: "تعذر حفظ البيانات", message: "تعذر إكمال الحفظ. احتُفظ ببيانات النموذج؛ راجعها وحاول مرة أخرى." };
      }
    },
    resolvedInitialState,
  );
  const handoffPending =
    (state.status === "success" || state.status === "warning") &&
    state.mode === "create" &&
    Boolean(state.editHref);
  const pending = actionPending || handoffPending;
  const formRef = useRef<HTMLFormElement>(null);
  const [projection, setProjection] = useState<{
    revision: number;
    dismissedErrors?: { state: AdminFormActionState<TResult>; fields: readonly string[] };
  }>({ revision: 0 });
  const submittedBaselineRef = useRef<string | null>(null);
  const submittedControlsRef = useRef<AdminFormControlSnapshot[] | null>(null);
  const handledResultRef = useRef<AdminFormActionState<TResult>>(
    createAdminFormInitialState<TResult>(mode),
  );
  const { isDirty, hasUnsavedChanges, markClean, requestNavigation, requestCallback, dialog } =
    useAdminUnsavedChangesGuard({
      rootRef: formRef,
      pending,
      // The instance follows accepted source revisions; only confirmed success
      // below marks the submitted baseline clean. A later failure must not reset it.
      projectionRevision: projection.revision,
      onNavigate: clearFormFeedback,
    });
  const notifyProjectionChange = useCallback(() => {
    setProjection((current) => ({ ...current, revision: current.revision + 1 }));
  }, []);
  const clearFieldErrors = useCallback((names: readonly string[]) => {
    if (pending || names.length === 0) return;
    setProjection((current) => ({
      revision: current.revision + 1,
      // A new action result restores its own errors, even for the same field.
      dismissedErrors: {
        state,
        fields: [...new Set([
          ...(current.dismissedErrors?.state === state ? current.dismissedErrors.fields : []),
          ...names.filter((name) => Boolean(state.fieldErrors?.[name]?.length)),
        ])],
      },
    }));
  }, [pending, state]);
  const requestInternalNavigation = useCallback(
    (href: string) => {
      const safeHref = resolveSafeInternalPath(href, "");
      if (!safeHref) return;
      requestNavigation(safeHref);
    },
    [requestNavigation],
  );
  const requestClose = useCallback(() => {
    if (onClose) {
      requestCallback(onClose);
      return;
    }
    if (closeHref) requestNavigation(closeHref);
  }, [closeHref, onClose, requestCallback, requestNavigation]);

  useImperativeHandle(runtimeRef, () => ({ requestClose }), [requestClose]);

  useLayoutEffect(() => {
    revisionGuardRef.current = () => {
      if (pending) return false;
      if (shouldAcceptAdminFormSource({ pending, dirty: hasUnsavedChanges() })) return true;
      const form = formRef.current;
      // A redirect result may replace its submitted baseline, never later edits.
      return Boolean(redirectingSubmission.current && form &&
        submittedBaselineRef.current === serializeAdminForm(form));
    };
    return () => { revisionGuardRef.current = null; };
  }, [hasUnsavedChanges, pending, revisionGuardRef]);
  useEffect(() => {
    if (!pending) onSettled();
  }, [onSettled, pending]);

  useLayoutEffect(() => {
    const form = formRef.current;
    const snapshot = submittedControlsRef.current;
    if (!form || !snapshot) return;

    restoreAdminFormControls(form, snapshot, {
      preserveServerOwned:
        state.status === "success" || state.status === "warning",
    });
  }, [actionPending, state]);

  useEffect(() => {
    if (state.status === "idle" || handledResultRef.current === state) return;
    handledResultRef.current = state;
    clearFeedback(feedbackChannel);

    const nextFeedback = formFeedback(state);
    if (nextFeedback) {
      publishFeedback(nextFeedback, {
        channel: feedbackChannel,
        critical: false,
      });
    }
    if (state.status === "error") {
      revealFormError(state, navigation);
      return;
    }

    formRef.current?.dispatchEvent(
      new CustomEvent("admin-form-saved", {
        detail: {
          entityId: state.entityId,
          savedRevision: state.savedRevision,
        },
      }),
    );

    if (state.mode === "create" && state.editHref) {
      const editHref = resolveSafeInternalPath(state.editHref, "");
      if (!editHref) {
        publishFeedback(
          {
            variant: "danger",
            title: "تعذر الانتقال إلى وضع التعديل",
            message:
              "تم رفض رابط تعديل غير آمن. حدّث الصفحة قبل الحفظ مرة أخرى.",
            layout: "inline",
            dismissible: true,
            lifecycle: "manual",
          },
          { channel: feedbackChannel, critical: true },
        );
        return;
      }
      const submittedBaseline = submittedBaselineRef.current ?? undefined;
      submittedBaselineRef.current = null;
      submittedControlsRef.current = null;
      markClean(submittedBaseline);
      onSuccess?.(state);
      router.replace(editHref, { scroll: false });
      return;
    }
    const submittedBaseline = submittedBaselineRef.current ?? undefined;
    submittedBaselineRef.current = null;
    submittedControlsRef.current = null;
    markClean(submittedBaseline);
    onSuccess?.(state);
  }, [
    clearFeedback,
    feedbackChannel,
    markClean,
    navigation,
    onSuccess,
    publishFeedback,
    router,
    state,
  ]);

  const context = useMemo<AdminFormRuntimeContextValue<TResult>>(
    () => {
      const dismissedFields = projection.dismissedErrors?.state === state
        ? projection.dismissedErrors.fields
        : [];
      const fieldErrors = state.fieldErrors ?? {};
      return {
        state,
        mode,
        pending,
        fieldErrors: dismissedFields.length
          ? Object.fromEntries(Object.entries(fieldErrors).filter(([name]) => !dismissedFields.includes(name)))
          : fieldErrors,
        isDirty,
        notifyProjectionChange,
        clearFieldErrors,
        requestInternalNavigation,
        requestClose,
      };
    },
    [
      clearFieldErrors,
      isDirty,
      mode,
      notifyProjectionChange,
      pending,
      projection,
      requestClose,
      requestInternalNavigation,
      state,
    ],
  );

  return (
    <AdminFormRuntimeContext.Provider value={context}>
      <form
        ref={formRef}
        id={formId}
        action={formAction}
        onSubmitCapture={(event) => {
          const form = event.currentTarget;
          if (reportInvalidAdminDateDraft(form)) {
            event.preventDefault();
            return;
          }
          if (finalizeFieldsOnSubmit) {
            // Field owners finish their drafts before native payload, baseline
            // and restoration snapshots are read, regardless of current focus.
            flushSync(() => {
              form.dispatchEvent(new Event("admin-form-before-submit"));
            });
          }
          submittedBaselineRef.current = serializeAdminForm(form);
          submittedControlsRef.current = captureAdminFormControls(form);
          clearFeedback(feedbackChannel);
        }}
        noValidate={noValidate}
        aria-busy={pending || undefined}
        data-admin-form-runtime=""
        data-admin-form-entity={entityKey}
        data-admin-form-mode={mode}
        data-admin-form-dirty={isDirty ? "true" : "false"}
        className={className}
      >
        <fieldset
          disabled={pending}
          data-admin-form-fields=""
          className="contents"
        >
          {typeof children === "function" ? children(context) : children}
        </fieldset>
      </form>
      {dialog}
    </AdminFormRuntimeContext.Provider>
  );
}

export function AdminFormGrid({
  children,
  columns = 2,
  columnRatio,
  columnWidths,
  presentation = "plain",
  fieldContainers = false,
  fieldRows,
  density = "default",
  className = "",
}: {
  children: ReactNode;
  columns?: 1 | 2 | 3 | 4 | 5 | 6 | 12;
  /** Two-column layouts may opt into a 60/40 split from md; DOM order stays mobile-first. */
  columnRatio?: "3:2";
  /** Numeric tracks keep their stack; content entries compose plain rows with natural packing/wrapping. */
  columnWidths?: readonly [number | "content", number | "content"] | readonly [number | "content", number | "content", number | "content"];
  /** Equal-height columns stretch only the outer grid items; their content keeps normal flow. */
  presentation?: "plain" | "control-cards" | "aligned-fields" | "equal-height-columns";
  /** Frame field slots. Mixed grids compact native fields and preserve other slots' inset. */
  fieldContainers?: boolean | "mixed";
  /** Inline rows are independent; aligned direct Fields share bounded caption and filling control tracks. */
  fieldRows?: "inline" | "aligned";
  /** Sections retain the shared 20px rhythm; compact controls retain their existing row gaps. */
  density?: "default" | "compact" | "sections";
  className?: string;
}) {
  const alignedFieldRows = fieldRows === "aligned";
  if (alignedFieldRows && (columns !== 1 || presentation !== "plain" || columnWidths || columnRatio || fieldContainers)) {
    throw new Error("Aligned field rows require one plain column of direct Fields without track widths or field containers.");
  }
  const contentWidths = columnWidths?.includes("content") ?? false;
  const columnsClassName =
    alignedFieldRows
      ? "grid-cols-[fit-content(40%)_minmax(0,1fr)]"
      : contentWidths
      ? ""
      : columnWidths
      ? "grid-cols-1 @min-[48rem]/admin-form-grid:grid-cols-[var(--admin-form-grid-columns)]"
      : columns === 2 && columnRatio === "3:2"
      ? presentation === "equal-height-columns"
        ? "grid-cols-1 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"
        : "grid-cols-1 items-start md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"
      : columns === 3 && presentation === "aligned-fields"
      ? "grid-cols-1 md:grid-cols-3"
      : columns === 1
      ? "grid-cols-1"
      : columns === 12
        ? "grid-cols-1 xl:grid-cols-12"
        : columns === 6
          ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
          : columns === 5
            ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
            : columns === 4
              ? "grid-cols-1 sm:grid-cols-2 xl:grid-cols-4"
              : columns === 3
                ? "grid-cols-1 md:grid-cols-2 xl:grid-cols-3"
                : "grid-cols-1 md:grid-cols-2";
  const controlCardFrameClassName = "[&>*]:rounded-2xl [&>*]:border [&>*]:border-white/10";
  const controlCardPaddingClassName = "[&>*]:p-3";
  const controlCardSurfaceClassName = `${controlCardFrameClassName} [&>*]:bg-[#05070B] ${controlCardPaddingClassName}`;
  // Field rows align labels, controls and supporting copy; structural grids keep normal flow.
  const presentationClassName = alignedFieldRows
    ? "[&>[data-admin-form-field]]:col-span-full [&>[data-admin-form-field]:not([data-admin-form-field-layout=stack])]:grid [&>[data-admin-form-field]:not([data-admin-form-field-layout=stack])]:grid-cols-subgrid [&>[data-admin-form-field]:not([data-admin-form-field-layout=stack])]:items-center [&>[data-admin-form-field]:not([data-admin-form-field-layout=stack])]:space-y-0 [&>[data-admin-form-field]:not([data-admin-form-field-layout=stack])]:gap-y-2 [&>[data-admin-form-field]:not([data-admin-form-field-layout=stack])]:gap-x-[var(--admin-inline-field-gap)] [&>[data-admin-form-field]:not([data-admin-form-field-layout=stack])>[data-admin-form-field-label]]:col-start-1 [&>[data-admin-form-field]:not([data-admin-form-field-layout=stack])>[data-admin-form-field-label]]:row-start-1 [&>[data-admin-form-field]:not([data-admin-form-field-layout=stack])>[data-admin-form-field-label]]:[overflow-wrap:anywhere] [&>[data-admin-form-field]:not([data-admin-form-field-layout=stack])>[data-admin-form-field-control]]:col-start-2 [&>[data-admin-form-field]:not([data-admin-form-field-layout=stack])>[data-admin-form-field-control]]:row-start-1 [&>[data-admin-form-field]:not([data-admin-form-field-layout=stack]):not(:has(>[data-admin-form-field-label]))>[data-admin-form-field-control]]:col-span-full [&>[data-admin-form-field]:not([data-admin-form-field-layout=stack])>[data-admin-form-field-support]]:col-span-full"
    : presentation === "control-cards"
    ? `items-stretch ${controlCardSurfaceClassName}`
    : presentation === "aligned-fields"
      ? fieldContainers
        ? "items-stretch"
        : "items-start [&>*]:row-span-3 [&>*]:grid [&>*]:grid-rows-subgrid [&>*]:items-start [&>*]:gap-2 [&>*]:space-y-0 [&>*>*]:mt-0 [&>[data-admin-form-grid-item]_[data-admin-form-field]:not([data-admin-form-listbox-layout=inline])]:contents [&>[data-admin-form-grid-item]_[data-admin-form-field]>[data-admin-form-field-control]]:min-w-0 [&>[data-admin-form-grid-item]_[data-admin-form-switch-surface]]:row-start-2 [&>[data-admin-form-grid-item]_[data-admin-form-switch-surface=embedded]:not([data-admin-form-switch-layout=inline])]:contents [&>[data-admin-form-switch-surface=embedded]:not([data-admin-form-switch-layout=inline])]:grid-cols-1"
      : presentation === "equal-height-columns"
        ? "items-stretch [&>*]:self-stretch"
        : "";
  const spacingClassName = alignedFieldRows ? "gap-x-[var(--admin-inline-field-gap)] gap-y-3" : density === "compact" ? "gap-x-3 gap-y-2" : density === "sections" ? "gap-5" : "gap-4";
  const fieldContainerPadding = fieldContainers === "mixed"
    ? `${controlCardPaddingClassName} ${ADMIN_FORM_FIELD_CARD_PADDING_CLASS_NAMES.mixed}`
    : ADMIN_FORM_FIELD_CARD_PADDING_CLASS_NAMES.children;
  const fieldContainerClassName = fieldContainers && presentation !== "control-cards" ? ` ${controlCardFrameClassName} ${fieldContainerPadding}` : "";
  const columnWidthStyle = columnWidths ? Object.fromEntries([
    ["--admin-form-grid-columns", columnWidths.map((width) => width === "content" ? "max-content" : `minmax(0,${width}px)`).join(" ")],
    ...columnWidths.map((width, index) => [`--admin-form-grid-column-${index + 1}`, width === "content" ? "max-content" : `${width}px`]),
  ]) as CSSProperties : undefined;
  const fieldSizingClassName = columnWidths
    ? contentWidths
      ? " [&>*]:flex-none [&>*]:max-w-full [&>:nth-child(1)]:w-[var(--admin-form-grid-column-1)] [&>:nth-child(2)]:w-[var(--admin-form-grid-column-2)] [&>:nth-child(3)]:w-[var(--admin-form-grid-column-3)]"
      : " [&>[data-admin-form-grid-item]]:col-span-1 [&>:nth-child(1)]:w-full [&>:nth-child(1)]:max-w-[min(100%,var(--admin-form-grid-column-1))] [&>:nth-child(2)]:w-full [&>:nth-child(2)]:max-w-[min(100%,var(--admin-form-grid-column-2))] [&>:nth-child(3)]:w-full [&>:nth-child(3)]:max-w-[min(100%,var(--admin-form-grid-column-3))]"
    : "";
  const grid = (
    <div
      data-admin-form-grid={presentation}
      data-admin-form-field-rows={alignedFieldRows ? "aligned" : undefined}
      data-admin-form-field-card-grid={fieldContainers === true && presentation !== "control-cards" ? "" : undefined}
      data-admin-form-inline-frame={fieldRows === "inline" || fieldContainers === true || presentation === "control-cards" ? "" : undefined}
      style={columnWidthStyle}
      className={`${contentWidths ? "flex flex-wrap items-start justify-start" : "grid"} min-w-0 ${spacingClassName} [&>*]:min-w-0 ${columnsClassName} ${presentationClassName}${fieldContainerClassName}${fieldSizingClassName} ${className}`.trim()}
    >
      {children}
    </div>
  );
  return columnWidths && !contentWidths ? <div className="@container/admin-form-grid min-w-0">{grid}</div> : grid;
}

export type AdminFormGridSpan = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 12;

const ADMIN_FORM_GRID_SPAN_CLASSES: Record<AdminFormGridSpan, string> = {
  2: "xl:col-span-2",
  3: "xl:col-span-3",
  4: "xl:col-span-4",
  5: "xl:col-span-5",
  6: "xl:col-span-6",
  7: "xl:col-span-7",
  8: "xl:col-span-8",
  9: "xl:col-span-9",
  12: "xl:col-span-12",
};

export function AdminFormGridItem({
  children,
  span = 12,
  className = "",
}: {
  children: ReactNode;
  span?: AdminFormGridSpan;
  className?: string;
}) {
  return (
    <div
      data-admin-form-grid-item=""
      className={`${ADMIN_FORM_GRID_SPAN_CLASSES[span]} ${className}`.trim()}
    >
      {children}
    </div>
  );
}

export function AdminFormError({
  name,
  children,
  className = "",
}: {
  name?: string;
  children?: ReactNode;
  className?: string;
}) {
  const context = useOptionalAdminFormRuntime();
  if (!context) return null;
  const { state, fieldErrors } = context;
  const messages = name ? (fieldErrors[name] ?? []) : [];
  const content =
    children ??
    (messages.length ? messages.join(" ") : name ? null : state.message);
  if (!content || state.status !== "error") return null;

  return (
    <p
      id={name ? `${name}-error` : undefined}
      data-admin-form-field-support=""
      role="alert"
      className={`text-sm font-semibold leading-6 text-red-300 ${className}`.trim()}
    >
      {content}
    </p>
  );
}

const actionButtonClassName =
  "inline-flex min-h-11 min-w-[8.5rem] items-center justify-center rounded-full px-4 py-2.5 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D8B87A]/70 disabled:cursor-not-allowed disabled:opacity-45";

export function AdminFormActions({
  submitLabel = "حفظ",
  pendingLabel = "جارٍ الحفظ…",
  closeLabel = "إغلاق",
  showClose = true,
  pending: externalPending,
  title = "إجراءات النموذج",
  description = null,
  icon = <AdminModuleTabIcon name="content" />,
  className = "",
}: {
  submitLabel?: string;
  pendingLabel?: string;
  closeLabel?: string;
  /** Save-only settings retain their existing contract without a new Close action. */
  showClose?: boolean;
  /** Specialized native forms provide pending state while retaining their own save owner. */
  pending?: boolean;
  title?: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  className?: string;
}) {
  const runtime = useOptionalAdminFormRuntime();
  if (!runtime && (externalPending === undefined || showClose)) {
    throw new Error("Native domain forms must provide pending state and retain their save-only contract.");
  }
  const pending = runtime?.pending ?? externalPending ?? false;
  const requestClose = runtime?.requestClose;
  return (
    <AdminStickyFormBar
      title={title}
      description={description}
      icon={icon}
      className={className}
    >
      <button
        type="submit"
        disabled={pending}
        data-admin-form-action="save"
        className={`${actionButtonClassName} flex-1 bg-[#D8B87A] text-[#06101C] hover:bg-[#e5c98d] sm:flex-none`}
      >
        {pending ? pendingLabel : submitLabel}
      </button>
      {showClose ? (
        <button
          type="button"
          disabled={pending}
          onClick={requestClose}
          data-admin-form-action="close"
          className={`${actionButtonClassName} flex-1 border border-white/15 text-white/65 hover:border-white/30 hover:text-white sm:flex-none`}
        >
          {closeLabel}
        </button>
      ) : null}
      <span className="sr-only" role="status" aria-live="polite">
        {pending ? pendingLabel : ""}
      </span>
    </AdminStickyFormBar>
  );
}
