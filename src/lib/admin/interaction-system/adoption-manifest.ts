/**
 * Admin Interaction System governance ledger.
 *
 * The system is a contracts/governance umbrella only. It does not own a
 * super-runtime: Form, Collection, Data, Feedback, and Confirmation keep
 * independent lifecycle owners, while cross-cutting UI remains a Shared
 * Capability.
 */

import type { AdminEntityListEntityKey } from "../entity-list/data-engine/registry";
import type { PageModuleKind } from "../../page-blocks/types.ts";
import type { AdminMetricCardArtwork } from "../../../components/admin/ui/AdminMetricCard";
import type { AdminHeaderVisualPreset } from "../../../components/admin/ui/AdminPageContextHeader";
import type {
  AdminRowActionMoreKind,
  AdminRowActionPrimaryKind,
} from "./admin-row-actions-capability";

export type AdminInteractionModuleId =
  | "form_runtime"
  | "collection_runtime"
  | "data_runtime"
  | "feedback_runtime"
  | "confirmation_runtime"
  | "shared_capabilities";

export type AdminInteractionModule = {
  id: AdminInteractionModuleId;
  classification: "independent_runtime" | "shared_capability_layer";
  sourceFiles: readonly string[];
  responsibility: string;
};

export const ADMIN_INTERACTION_SYSTEM = {
  name: "Admin Interaction System",
  role: "governance_contracts_umbrella",
  ownsRuntime: false,
  scope: "platform_governance",
} as const;

export type AdminGovernanceClosureBlocker = {
  id: string;
  owner: string;
  evidence: "source_confirmed" | "source_proven_only";
  rationale: string;
};

export function deriveAdminGovernanceClosure<
  const TBlockers extends readonly AdminGovernanceClosureBlocker[],
>(globalClosureBlockers: TBlockers) {
  return {
    globalClosureBlockers,
    globalClosed: globalClosureBlockers.length === 0,
  } as const;
}

/** Shared-owner proof, not an authenticated domain/save-parity claim. */
export const ADMIN_SCOPED_INTERACTION_BEHAVIOR_PROOF = {
  version: "shared-capability-completion-local-v1",
  baseline: "6ec44b8afbf153e02b194759cc88a90058086835",
  state: "behavior_verified",
  evidence: ["scripts/qa-shared-capability-completion.mjs", "scripts/verify-shared-atomic-adoption.mts", "scripts/verify-shared-atomic-persistence.mjs", "scripts/qa-shared-atomic-persistence.mjs", "docs/reports/SHARED_CORRECTIONS_PROOF.md"],
  scope: "Mounted canonical owners with isolated transport: Row Actions, Data optimism/rollback/retry, Confirmation pending/focus, Feedback and Entity Preview. Additional d60938a local delta: real authenticated Page/Menu batch Actions and isolated PostgreSQL rollback/retry. Mounted Instant Mutation receives the real Page result, reconciles the locked deletion set, and preserves commitment through cache/refetch failure.",
  limits: "No persistence equivalence across all registered consumers. Additional atomic evidence uses real Auth/Actions/RPC/database; Next transport/cache and Media side services are isolated. Full Pages/Menus screens have source adoption binding, with their shared mutation owner mounted once. Rerun affected evidence when an owner or contract changes.",
} as const;

// One complete ledger registration per existing runtime. Broad consumer/domain
// evidence remains explicitly open instead of being replaced by owner-only QA.
export const ADMIN_SCOPED_RUNTIME_CLOSURES = ([
  { moduleId: "data_runtime", remaining: "Authenticated consumer-specific transport, server reconciliation and domain permission outcomes across the registered Data consumers." },
  { moduleId: "feedback_runtime", remaining: "Consumer-specific server result/warning mappings across the full registered Feedback inventory." },
  { moduleId: "confirmation_runtime", remaining: "Authenticated domain command outcomes across every registered destructive/guarded consumer." },
] as const).map(({ moduleId, remaining }) => ({
  moduleId,
  closure: {
    behaviorProof: ADMIN_SCOPED_INTERACTION_BEHAVIOR_PROOF,
    ...deriveAdminGovernanceClosure([{
      id: `${moduleId}:registered-consumer-domain-proof`,
      owner: moduleId,
      evidence: "source_proven_only",
      rationale: `${remaining} Shared-owner behavior is verified separately in the scoped ledger.`,
    }]),
  },
}));

export const ADMIN_INTERACTION_MODULES = [
  {
    id: "form_runtime",
    classification: "independent_runtime",
    sourceFiles: [
      "src/components/admin/ui/AdminFormRuntime.tsx",
      "src/lib/admin/form-runtime.ts",
    ],
    responsibility:
      "Long-lived create/edit form ownership, Save/Close lifecycle, pending, validation, dirty state, and Create-to-Edit handoff.",
  },
  {
    id: "collection_runtime",
    classification: "independent_runtime",
    sourceFiles: [
      "src/components/admin/entity-list/AdminEntityList.tsx",
      "src/components/admin/entity-list/AdminEntityListSurface.tsx",
      "src/components/admin/ui/AdminBulkActionBar.tsx",
    ],
    responsibility:
      "Entity collection query state, filters, selection, row and Bulk presentation, Bulk intent and confirmation requests, pagination, and collection interaction ownership; it never owns mutation execution lifecycle.",
  },
  {
    id: "data_runtime",
    classification: "independent_runtime",
    sourceFiles: [
      "src/lib/admin/entity-list/data-engine/contracts.ts",
      "src/lib/admin/entity-list/data-engine/client-controller.ts",
      "src/lib/admin/entity-list/data-engine/instant-mutation.ts",
    ],
    responsibility:
      "Normalized entity data, request ownership, row and Bulk pending/blocking, optimistic mutation, snapshot, rollback, reconciliation, invalidation, and instrumentation.",
  },
  {
    id: "feedback_runtime",
    classification: "independent_runtime",
    sourceFiles: ["src/components/admin/AdminFeedbackProvider.tsx"],
    responsibility:
      "Global feedback channels, viewport publication, dismissal, and feedback lifecycle.",
  },
  {
    id: "confirmation_runtime",
    classification: "independent_runtime",
    sourceFiles: ["src/components/admin/ui/AdminConfirmDialog.tsx"],
    responsibility:
      "Accessible confirmation presentation, focus restoration, and explicit confirmation interaction.",
  },
  {
    id: "shared_capabilities",
    classification: "shared_capability_layer",
    sourceFiles: [
      "src/lib/admin/interaction-system/entity-preview-capability.ts",
      "src/components/admin/ui/AdminEntityPreviewActions.tsx",
      "src/lib/admin/interaction-system/admin-row-actions-capability.ts",
      "src/components/admin/ui/AdminDataGridRowActions.tsx",
    ],
    responsibility:
      "Portable interaction contracts and shared presentation for canonical Preview/Public View and Row Actions; mutation lifecycles remain delegated to their existing owners.",
  },
] as const satisfies readonly AdminInteractionModule[];

export type AdminSharedConsumerCapabilityDefinition = {
  owner: string;
  sourceFiles: readonly string[];
  executableBindings: readonly {
    sourceFile: string;
    exportNames: readonly string[];
  }[];
  applicabilityOwner:
    | "collection_contract"
    | "form_contract"
    | "registered_owner_contract"
    | "explicit_consumer_declaration";
  localImplementationKinds: readonly (
    | "native_form"
    | "native_table"
    | "native_search_input"
    | "native_select"
    | "native_switch"
    | "native_checkbox"
    | "native_date_input"
    | "native_file_input"
    | "native_dialog"
    | "window_confirm"
    | "window_alert"
    | "local_scrollbar_style"
  )[];
  ownerAvailability: "available" | "owner_extension_required";
  consumerBoundaries: readonly ("collection" | "form")[];
};

function defineAdminSharedCapabilitySet<
  const TCapabilitySet extends Readonly<
    Record<string, AdminSharedConsumerCapabilityDefinition>
  >,
>(capabilitySet: TCapabilitySet) {
  return capabilitySet;
}

/**
 * Current Shared Capability Set for Admin consumers.
 *
 * This declaration lives in the existing adoption manifest and is the only
 * source for audit axes, canonical owners, executable source bindings, and
 * applicability ownership. Adding a capability here automatically expands
 * every consumer audit and makes every typed decision profile incomplete
 * until it declares the new axis.
 */
export const ADMIN_CURRENT_SHARED_CAPABILITY_SET =
  defineAdminSharedCapabilitySet({
    form_runtime: {
      owner: "AdminFormRuntime",
      sourceFiles: [
        "src/components/admin/ui/AdminFormRuntime.tsx",
        "src/lib/admin/form-runtime.ts",
      ],
      executableBindings: [
        {
          sourceFile: "src/components/admin/ui/AdminFormRuntime.tsx",
          exportNames: ["default", "AdminFormRuntime"],
        },
      ],
      applicabilityOwner: "form_contract",
      localImplementationKinds: ["native_form"],
      ownerAvailability: "available",
      consumerBoundaries: ["form"],
    },
    collection: {
      owner: "AdminEntityList",
      sourceFiles: [
        "src/components/admin/entity-list/AdminEntityList.tsx",
        "src/components/admin/entity-list/AdminEntityListSurface.tsx",
        "src/components/admin/ui/AdminBulkActionBar.tsx",
        "src/lib/admin/entity-list/index.ts",
        "src/lib/admin/entity-list/data-engine/client-controller.ts",
        "src/lib/admin/entity-list/bounded-client-pagination.ts",
      ],
      executableBindings: [
        {
          sourceFile: "src/components/admin/entity-list/AdminEntityList.tsx",
          exportNames: ["default", "AdminEntityList"],
        },
        {
          sourceFile:
            "src/lib/admin/entity-list/data-engine/client-controller.ts",
          exportNames: ["useAdminEntityListController"],
        },
        {
          sourceFile: "src/components/admin/ui/AdminBulkActionBar.tsx",
          exportNames: ["default", "AdminBulkActionBar"],
        },
        {
          sourceFile: "src/lib/admin/entity-list/bounded-client-pagination.ts",
          exportNames: ["useAdminBoundedClientPagination"],
        },
      ],
      applicabilityOwner: "collection_contract",
      localImplementationKinds: [],
      ownerAvailability: "available",
      consumerBoundaries: ["collection"],
    },
    table: {
      owner: "AdminEntityListTable + AdminDataGrid",
      sourceFiles: [
        "src/components/admin/entity-list/AdminEntityListTable.tsx",
        "src/components/admin/ui/AdminDataGrid.tsx",
      ],
      executableBindings: [
        {
          sourceFile:
            "src/components/admin/entity-list/AdminEntityListTable.tsx",
          exportNames: ["default", "AdminEntityListTable"],
        },
        {
          sourceFile: "src/components/admin/ui/AdminDataGrid.tsx",
          exportNames: ["AdminDataGrid"],
        },
      ],
      applicabilityOwner: "collection_contract",
      localImplementationKinds: ["native_table"],
      ownerAvailability: "available",
      consumerBoundaries: ["collection"],
    },
    toolbar: {
      owner: "AdminEntityListFilters",
      sourceFiles: [
        "src/components/admin/entity-list/AdminEntityListFilters.tsx",
      ],
      executableBindings: [
        {
          sourceFile:
            "src/components/admin/entity-list/AdminEntityListFilters.tsx",
          exportNames: ["default", "AdminEntityListFilters"],
        },
      ],
      applicabilityOwner: "collection_contract",
      localImplementationKinds: [],
      ownerAvailability: "available",
      consumerBoundaries: ["collection"],
    },
    search: {
      owner:
        "AdminEntityListFilters + AdminSearchInput + searchable AdminListboxSelect + Collection query contract",
      sourceFiles: [
        "src/components/admin/entity-list/AdminEntityListFilters.tsx",
        "src/components/admin/ui/AdminSearchInput.tsx",
        "src/components/admin/ui/AdminListboxSelect.tsx",
        "src/lib/admin/entity-list/url-state.ts",
      ],
      executableBindings: [
        {
          sourceFile:
            "src/components/admin/entity-list/AdminEntityListFilters.tsx",
          exportNames: ["default", "AdminEntityListFilters"],
        },
      ],
      applicabilityOwner: "collection_contract",
      localImplementationKinds: ["native_search_input"],
      ownerAvailability: "available",
      consumerBoundaries: ["collection"],
    },
    pagination: {
      owner: "AdminTablePagination",
      sourceFiles: ["src/components/admin/ui/AdminTablePagination.tsx"],
      executableBindings: [
        {
          sourceFile: "src/components/admin/ui/AdminTablePagination.tsx",
          exportNames: ["default", "AdminTablePagination"],
        },
      ],
      applicabilityOwner: "collection_contract",
      localImplementationKinds: [],
      ownerAvailability: "available",
      consumerBoundaries: ["collection"],
    },
    column_visibility: {
      owner: "AdminEntityList column preferences",
      sourceFiles: [
        "src/components/admin/entity-list/AdminEntityList.tsx",
        "src/lib/admin/preferences/admin-column-preferences.ts",
      ],
      executableBindings: [
        {
          sourceFile: "src/components/admin/entity-list/AdminEntityList.tsx",
          exportNames: ["default", "AdminEntityList"],
        },
        {
          sourceFile: "src/lib/admin/preferences/admin-column-preferences.ts",
          exportNames: [
            "loadAdminColumnPreferences",
            "saveAdminColumnPreferences",
          ],
        },
      ],
      applicabilityOwner: "collection_contract",
      localImplementationKinds: [],
      ownerAvailability: "available",
      consumerBoundaries: ["collection"],
    },
    row_actions: {
      owner: "Shared Admin Row Actions",
      sourceFiles: [
        "src/lib/admin/interaction-system/admin-row-actions-capability.ts",
        "src/components/admin/ui/AdminDataGridRowActions.tsx",
      ],
      executableBindings: [
        {
          sourceFile: "src/components/admin/ui/AdminDataGridRowActions.tsx",
          exportNames: ["default", "AdminDataGridRowActions"],
        },
      ],
      applicabilityOwner: "collection_contract",
      localImplementationKinds: [],
      ownerAvailability: "available",
      consumerBoundaries: ["collection"],
    },
    visibility: {
      owner: "Shared Admin Row Actions visibility presentation",
      sourceFiles: [
        "src/lib/admin/interaction-system/admin-row-actions-capability.ts",
        "src/components/admin/ui/AdminDataGridRowActions.tsx",
      ],
      executableBindings: [
        {
          sourceFile: "src/components/admin/ui/AdminDataGridRowActions.tsx",
          exportNames: ["default", "AdminDataGridRowActions"],
        },
      ],
      applicabilityOwner: "collection_contract",
      localImplementationKinds: [],
      ownerAvailability: "available",
      consumerBoundaries: ["collection"],
    },
    switch: {
      owner: "AdminFormSwitch + AdminCheckbox",
      sourceFiles: [
        "src/components/admin/ui/AdminFormSwitch.tsx",
        "src/components/admin/ui/AdminCheckbox.tsx",
      ],
      executableBindings: [
        {
          sourceFile: "src/components/admin/ui/AdminFormSwitch.tsx",
          exportNames: ["default", "AdminFormSwitch"],
        },
        {
          sourceFile: "src/components/admin/ui/AdminCheckbox.tsx",
          exportNames: ["default", "AdminCheckbox"],
        },
      ],
      applicabilityOwner: "explicit_consumer_declaration",
      localImplementationKinds: ["native_switch", "native_checkbox"],
      ownerAvailability: "available",
      consumerBoundaries: ["collection", "form"],
    },
    listbox: {
      owner: "AdminListboxSelect + AdminFormListboxSelect",
      sourceFiles: [
        "src/components/admin/ui/AdminListboxSelect.tsx",
        "src/components/admin/ui/AdminFormListboxSelect.tsx",
      ],
      executableBindings: [
        {
          sourceFile: "src/components/admin/ui/AdminListboxSelect.tsx",
          exportNames: ["default", "AdminListboxSelect"],
        },
        {
          sourceFile: "src/components/admin/ui/AdminFormListboxSelect.tsx",
          exportNames: ["default", "AdminFormListboxSelect"],
        },
      ],
      applicabilityOwner: "explicit_consumer_declaration",
      localImplementationKinds: ["native_select"],
      ownerAvailability: "available",
      consumerBoundaries: ["collection", "form"],
    },
    date_picker: {
      owner: "Admin Form Date Picker",
      sourceFiles: ["src/components/admin/ui/AdminDatePicker.tsx"],
      executableBindings: [{ sourceFile: "src/components/admin/ui/AdminDatePicker.tsx", exportNames: ["default"] }],
      applicabilityOwner: "explicit_consumer_declaration",
      localImplementationKinds: ["native_date_input"],
      ownerAvailability: "available",
      consumerBoundaries: ["collection", "form"],
    },
    scrollbar: {
      owner: "Venesia scrollbar visual token",
      sourceFiles: ["src/components/venesia-scrollbar-styles.ts"],
      executableBindings: [
        {
          sourceFile: "src/components/venesia-scrollbar-styles.ts",
          exportNames: ["VENESIA_SCROLLBAR_VISUAL_CLASSES"],
        },
      ],
      applicabilityOwner: "registered_owner_contract",
      localImplementationKinds: ["local_scrollbar_style"],
      ownerAvailability: "available",
      consumerBoundaries: ["collection", "form"],
    },
    modal: {
      owner: "VenesiaModal",
      sourceFiles: ["src/components/admin/VenesiaModal.tsx"],
      executableBindings: [
        {
          sourceFile: "src/components/admin/VenesiaModal.tsx",
          exportNames: ["default", "VenesiaModal"],
        },
      ],
      applicabilityOwner: "explicit_consumer_declaration",
      localImplementationKinds: ["native_dialog"],
      ownerAvailability: "available",
      consumerBoundaries: ["collection", "form"],
    },
    confirmation: {
      owner: "AdminConfirmDialog",
      sourceFiles: ["src/components/admin/ui/AdminConfirmDialog.tsx"],
      executableBindings: [
        {
          sourceFile: "src/components/admin/ui/AdminConfirmDialog.tsx",
          exportNames: ["default", "AdminConfirmDialog"],
        },
      ],
      applicabilityOwner: "registered_owner_contract",
      localImplementationKinds: ["window_confirm"],
      ownerAvailability: "available",
      consumerBoundaries: ["collection", "form"],
    },
    media: {
      owner: "Existing Admin Media owner",
      sourceFiles: [
        "src/components/admin/media/AdminMediaSlotGuidance.tsx",
        "src/lib/media/media-slot-contract.ts",
        "src/components/admin/media/AdminMediaImageField.tsx",
        "src/components/admin/media/AdminMediaGalleryField.tsx",
        "src/components/admin/media/AdminMediaPickerModal.tsx",
        "src/components/admin/media/MediaLibraryCore.tsx",
      ],
      executableBindings: [
        {
          sourceFile: "src/components/admin/media/AdminMediaImageField.tsx",
          exportNames: ["default"],
        },
        {
          sourceFile: "src/components/admin/media/AdminMediaGalleryField.tsx",
          exportNames: ["default", "AdminMediaGalleryField"],
        },
        {
          sourceFile: "src/components/admin/media/AdminMediaPickerModal.tsx",
          exportNames: ["default", "AdminMediaPickerModal"],
        },
        {
          sourceFile: "src/components/admin/media/MediaLibraryCore.tsx",
          exportNames: ["default", "MediaLibraryCore"],
        },
      ],
      applicabilityOwner: "explicit_consumer_declaration",
      localImplementationKinds: ["native_file_input"],
      ownerAvailability: "available",
      consumerBoundaries: ["collection", "form"],
    },
    feedback: {
      owner: "AdminFeedbackProvider",
      sourceFiles: [
        "src/components/admin/AdminFeedbackProvider.tsx",
        "src/lib/admin/admin-action-feedback.ts",
      ],
      executableBindings: [
        {
          sourceFile: "src/components/admin/AdminFeedbackProvider.tsx",
          exportNames: [
            "default",
            "AdminFeedbackRegion",
            "useAdminFeedback",
          ],
        },
        {
          sourceFile: "src/lib/admin/admin-action-feedback.ts",
          exportNames: ["mapAdminActionResultToFeedback"],
        },
      ],
      applicabilityOwner: "registered_owner_contract",
      localImplementationKinds: ["window_alert"],
      ownerAvailability: "available",
      consumerBoundaries: ["collection", "form"],
    },
    busy_state: {
      owner: "Admin Form/Data interaction state",
      sourceFiles: [
        "src/lib/admin/entity-list/data-engine/interaction-state.ts",
        "src/lib/admin/entity-list/data-engine/instant-mutation.ts",
        "src/lib/admin/entity-list/data-engine/client-controller.ts",
        "src/components/admin/ui/AdminFormRuntime.tsx",
      ],
      executableBindings: [
        {
          sourceFile:
            "src/lib/admin/entity-list/data-engine/instant-mutation.ts",
          exportNames: [
            "useAdminEntityInstantMutation",
            "useAdminBoundedClientInstantMutation",
          ],
        },
        {
          sourceFile:
            "src/lib/admin/entity-list/data-engine/client-controller.ts",
          exportNames: ["useAdminEntityListController"],
        },
        {
          sourceFile: "src/components/admin/ui/AdminFormRuntime.tsx",
          exportNames: ["default", "AdminFormRuntime"],
        },
      ],
      applicabilityOwner: "registered_owner_contract",
      localImplementationKinds: [],
      ownerAvailability: "available",
      consumerBoundaries: ["collection", "form"],
    },
  });

export type AdminConsumerCapabilityKey =
  keyof typeof ADMIN_CURRENT_SHARED_CAPABILITY_SET;

export type AdminExplicitConsumerCapabilityKey = {
  [
    TCapability in AdminConsumerCapabilityKey
  ]: (typeof ADMIN_CURRENT_SHARED_CAPABILITY_SET)[TCapability]["applicabilityOwner"] extends "explicit_consumer_declaration"
    ? TCapability
    : never;
}[AdminConsumerCapabilityKey];

export function adminSharedCapabilityKeys<
  const TCapabilitySet extends Readonly<
    Record<string, AdminSharedConsumerCapabilityDefinition>
  >,
>(capabilitySet: TCapabilitySet) {
  return Object.keys(capabilitySet) as Array<keyof TCapabilitySet & string>;
}

export type AdminConsumerCapabilityAdoptionState =
  | "adopted"
  | "not_applicable"
  | "missing_adoption"
  | "owner_extension_required"
  | "approved_exception";

type AdminConsumerCapabilityStandardOverride = {
  state: Exclude<AdminConsumerCapabilityAdoptionState, "approved_exception">;
  rationale: string;
};

export type AdminConsumerCapabilityApprovedException = {
  state: "approved_exception";
  scope: string;
  approvingOwner: string;
  evidence: readonly string[];
  rationale: string;
};

export type AdminConsumerCapabilityOverride =
  | AdminConsumerCapabilityStandardOverride
  | AdminConsumerCapabilityApprovedException;

export type AdminConsumerCapabilityAuditDeclaration = {
  phase: "capability_applicability";
  decisions: Readonly<
    Record<AdminExplicitConsumerCapabilityKey, AdminConsumerCapabilityOverride>
  >;
  overrides: Partial<
    Readonly<
      Record<AdminConsumerCapabilityKey, AdminConsumerCapabilityOverride>
    >
  >;
};

export const ADMIN_NO_EXPLICIT_CONSUMER_CAPABILITIES = {
  listbox: {
    state: "not_applicable",
    rationale: "This registered consumer does not expose a Listbox control.",
  },
  switch: {
    state: "not_applicable",
    rationale:
      "This registered consumer does not expose a Boolean Switch control.",
  },
  date_picker: {
    state: "not_applicable",
    rationale: "This registered consumer does not expose a Date input.",
  },
  modal: {
    state: "not_applicable",
    rationale: "This registered consumer does not own a modal interaction.",
  },
  media: {
    state: "not_applicable",
    rationale:
      "This registered consumer does not expose Media selection or upload.",
  },
} as const satisfies Readonly<
  Record<AdminExplicitConsumerCapabilityKey, AdminConsumerCapabilityOverride>
>;

export const ADMIN_DATE_PICKER_OWNER_ADOPTION_DECISION = {
  state: "adopted",
  rationale:
    "The consumer reaches AdminDatePicker through Form fields or shared Collection filters. Date-only editing uses DD/MM/YYYY and submits the existing YYYY-MM-DD value; local date/time stays native.",
} as const satisfies AdminConsumerCapabilityOverride;

export const ADMIN_SCROLLBAR_OWNER_ADOPTION_DECISION = {
  state: "adopted",
  rationale:
    "The registered consumer reaches the existing Venesia scrollbar owner through its executable descendants.",
} as const satisfies AdminConsumerCapabilityOverride;

export const ADMIN_BUSY_STATE_OWNER_ADOPTION_DECISION = {
  state: "adopted",
  rationale:
    "The registered consumer reaches the existing Admin Form/Data interaction-state owner through its executable descendants.",
} as const satisfies AdminConsumerCapabilityOverride;

function adoptedThroughExecutableDescendant(
  capability: AdminConsumerCapabilityKey,
): AdminConsumerCapabilityOverride {
  return {
    state: "adopted",
    rationale: `The registered aggregate reaches ${ADMIN_CURRENT_SHARED_CAPABILITY_SET[capability].owner} through a non-owner executable descendant while the nested surface remains independently inventoried.`,
  };
}

export const ADMIN_SWITCH_CONSUMER_CAPABILITIES = {
  ...ADMIN_NO_EXPLICIT_CONSUMER_CAPABILITIES,
  switch: {
    state: "adopted",
    rationale:
      "The registered consumer binds Boolean intent to AdminFormSwitch.",
  },
} as const satisfies AdminConsumerCapabilityAuditDeclaration["decisions"];

export const ADMIN_LISTBOX_CONSUMER_CAPABILITIES = {
  ...ADMIN_NO_EXPLICIT_CONSUMER_CAPABILITIES,
  listbox: {
    state: "adopted",
    rationale:
      "The registered consumer binds selection intent to the shared Listbox owner.",
  },
} as const satisfies AdminConsumerCapabilityAuditDeclaration["decisions"];

export const ADMIN_SWITCH_LISTBOX_CONSUMER_CAPABILITIES = {
  ...ADMIN_SWITCH_CONSUMER_CAPABILITIES,
  listbox: ADMIN_LISTBOX_CONSUMER_CAPABILITIES.listbox,
} as const satisfies AdminConsumerCapabilityAuditDeclaration["decisions"];

export const ADMIN_MODAL_CONSUMER_CAPABILITIES = {
  ...ADMIN_NO_EXPLICIT_CONSUMER_CAPABILITIES,
  modal: {
    state: "adopted",
    rationale: "The registered consumer binds modal behavior to VenesiaModal.",
  },
} as const satisfies AdminConsumerCapabilityAuditDeclaration["decisions"];

export const ADMIN_MODAL_MEDIA_CONSUMER_CAPABILITIES = {
  ...ADMIN_MODAL_CONSUMER_CAPABILITIES,
  media: {
    state: "adopted",
    rationale:
      "The registered consumer binds Media behavior to the Admin Media owner.",
  },
} as const satisfies AdminConsumerCapabilityAuditDeclaration["decisions"];

export const ADMIN_MODAL_LISTBOX_CONSUMER_CAPABILITIES = {
  ...ADMIN_MODAL_CONSUMER_CAPABILITIES,
  listbox: ADMIN_LISTBOX_CONSUMER_CAPABILITIES.listbox,
} as const satisfies AdminConsumerCapabilityAuditDeclaration["decisions"];

export const ADMIN_MODAL_MEDIA_LISTBOX_CONSUMER_CAPABILITIES = {
  ...ADMIN_MODAL_MEDIA_CONSUMER_CAPABILITIES,
  listbox: ADMIN_LISTBOX_CONSUMER_CAPABILITIES.listbox,
} as const satisfies AdminConsumerCapabilityAuditDeclaration["decisions"];

export const ADMIN_MEDIA_CONSUMER_CAPABILITIES = {
  ...ADMIN_NO_EXPLICIT_CONSUMER_CAPABILITIES,
  media: {
    state: "adopted",
    rationale:
      "The registered consumer binds Media behavior to the Admin Media owner.",
  },
} as const satisfies AdminConsumerCapabilityAuditDeclaration["decisions"];

export const ADMIN_SWITCH_MODAL_CONSUMER_CAPABILITIES = {
  ...ADMIN_MODAL_CONSUMER_CAPABILITIES,
  switch: {
    state: "adopted",
    rationale:
      "The registered consumer binds Boolean intent to AdminFormSwitch.",
  },
} as const satisfies AdminConsumerCapabilityAuditDeclaration["decisions"];

export const ADMIN_MEDIA_LISTBOX_CONSUMER_CAPABILITIES = {
  ...ADMIN_MEDIA_CONSUMER_CAPABILITIES,
  listbox: ADMIN_LISTBOX_CONSUMER_CAPABILITIES.listbox,
} as const satisfies AdminConsumerCapabilityAuditDeclaration["decisions"];

export const ADMIN_SWITCH_MODAL_LISTBOX_CONSUMER_CAPABILITIES = {
  ...ADMIN_SWITCH_MODAL_CONSUMER_CAPABILITIES,
  listbox: ADMIN_LISTBOX_CONSUMER_CAPABILITIES.listbox,
} as const satisfies AdminConsumerCapabilityAuditDeclaration["decisions"];

export const ADMIN_SWITCH_MODAL_MEDIA_LISTBOX_CONSUMER_CAPABILITIES = {
  ...ADMIN_SWITCH_MODAL_LISTBOX_CONSUMER_CAPABILITIES,
  media: ADMIN_MEDIA_CONSUMER_CAPABILITIES.media,
} as const satisfies AdminConsumerCapabilityAuditDeclaration["decisions"];

export const ADMIN_SWITCH_MEDIA_CONSUMER_CAPABILITIES = {
  ...ADMIN_MEDIA_CONSUMER_CAPABILITIES,
  switch: {
    state: "adopted",
    rationale:
      "The registered consumer binds Boolean intent to AdminFormSwitch.",
  },
} as const satisfies AdminConsumerCapabilityAuditDeclaration["decisions"];

export const ADMIN_SWITCH_MEDIA_LISTBOX_CONSUMER_CAPABILITIES = {
  ...ADMIN_SWITCH_MEDIA_CONSUMER_CAPABILITIES,
  listbox: ADMIN_LISTBOX_CONSUMER_CAPABILITIES.listbox,
} as const satisfies AdminConsumerCapabilityAuditDeclaration["decisions"];

export const ADMIN_BLOCK_EDITOR_CAPABILITY_DECISION_PROFILES = {
  hero: ADMIN_SWITCH_MODAL_MEDIA_LISTBOX_CONSUMER_CAPABILITIES,
  content: ADMIN_SWITCH_MODAL_MEDIA_LISTBOX_CONSUMER_CAPABILITIES,
  cta: ADMIN_SWITCH_MODAL_MEDIA_LISTBOX_CONSUMER_CAPABILITIES,
  cards: ADMIN_SWITCH_MODAL_MEDIA_LISTBOX_CONSUMER_CAPABILITIES,
  breadcrumb: ADMIN_SWITCH_MODAL_MEDIA_LISTBOX_CONSUMER_CAPABILITIES,
  feed: ADMIN_SWITCH_LISTBOX_CONSUMER_CAPABILITIES,
  featured: ADMIN_SWITCH_LISTBOX_CONSUMER_CAPABILITIES,
  "media-sidebar": ADMIN_SWITCH_LISTBOX_CONSUMER_CAPABILITIES,
  "media-hub": ADMIN_SWITCH_LISTBOX_CONSUMER_CAPABILITIES,
} as const satisfies Readonly<
  Record<
    PageModuleKind,
    AdminConsumerCapabilityAuditDeclaration["decisions"]
  >
>;

export function instantiateAdminBlockEditorCapabilityDecisions(
  moduleKind: PageModuleKind,
): AdminConsumerCapabilityAuditDeclaration["decisions"] {
  return Object.fromEntries(
    Object.entries(
      ADMIN_BLOCK_EDITOR_CAPABILITY_DECISION_PROFILES[moduleKind],
    ).map(([capability, decision]) => [
      capability,
      decision.state === "approved_exception"
        ? { ...decision, evidence: [...decision.evidence] }
        : { ...decision },
    ]),
  ) as AdminConsumerCapabilityAuditDeclaration["decisions"];
}

export function adminConsumerCapabilityAudit(
  decisions: AdminConsumerCapabilityAuditDeclaration["decisions"],
  overrides: AdminConsumerCapabilityAuditDeclaration["overrides"],
): AdminConsumerCapabilityAuditDeclaration {
  return {
    phase: "capability_applicability",
    decisions,
    overrides,
  };
}

export type AdminInteractionFormReferenceConsumer = {
  id: string;
  module: "form_runtime";
  sourceFiles: readonly string[];
  surfaces: readonly string[];
};

export const ADMIN_INTERACTION_FORM_REFERENCE_CONSUMERS = [
  {
    id: "topic-article-create-edit",
    module: "form_runtime",
    sourceFiles: [
      "src/components/admin/content/editors/ArticleCreateEditor.tsx",
      "src/components/admin/content/editors/ArticleEditor.tsx",
    ],
    surfaces: ["create", "edit"],
  },
  {
    id: "topic-category-create-edit",
    module: "form_runtime",
    sourceFiles: ["src/app/admin/content/categories/CategoryForm.tsx"],
    surfaces: ["create", "edit"],
  },
  {
    id: "topic-series-create-edit",
    module: "form_runtime",
    sourceFiles: ["src/app/admin/content/series/SeriesForm.tsx"],
    surfaces: ["create", "edit"],
  },
] as const satisfies readonly AdminInteractionFormReferenceConsumer[];

export type AdminEntityPreviewCapabilityAdoption = {
  id: string;
  capability: "entity_preview_public";
  status: "adopted" | "gap";
  capabilityOwner: "shared_capabilities";
  consumerBoundary:
    | "form_runtime_reference_consumer"
    | "collection_runtime"
    | "legacy_entity_page";
  sourceFiles: readonly string[];
  consumerSourceFile: string;
  rationale: string;
};

export const ADMIN_ENTITY_PREVIEW_CAPABILITY_ADOPTION = [
  {
    id: "cta-template-library-preview-public",
    consumerSourceFile: "src/components/admin/page-blocks/BlockModuleManagerClient.tsx",
    capability: "entity_preview_public",
    status: "adopted",
    capabilityOwner: "shared_capabilities",
    consumerBoundary: "collection_runtime",
    sourceFiles: [
      "src/app/admin/pages-blocks/blocks/cta/page.tsx",
      "src/components/admin/page-blocks/BlockModuleManagerClient.tsx",
      "src/lib/admin/interaction-system/entity-preview-capability.ts",
    ],
    rationale: "The CTA Library projects an existing visible assignment to a published page in one batched read, then delegates safe destination and current template publication eligibility to the existing Entity Preview owner. Shared Row Actions render the result; missing/hidden/unpublished/unsafe targets stay disabled, and other block libraries gain no preview data or behavior.",
  },
  {
    id: "topic-article-edit-preview-public",
    consumerSourceFile: "src/components/admin/content/editors/ArticleEditor.tsx",
    capability: "entity_preview_public",
    status: "adopted",
    capabilityOwner: "shared_capabilities",
    consumerBoundary: "form_runtime_reference_consumer",
    sourceFiles: [
      "src/components/admin/content/editors/ArticleEditor.tsx",
      "src/lib/admin/content/entity-preview-capabilities.ts",
    ],
    rationale:
      "Topic Article Edit delegates Preview/Public resolution and rendering to the shared capability outside AdminFormRuntime.",
  },
  {
    id: "topic-media-edit-preview",
    consumerSourceFile: "src/app/admin/content/topics/[id]/page.tsx",
    capability: "entity_preview_public",
    status: "adopted",
    capabilityOwner: "shared_capabilities",
    consumerBoundary: "form_runtime_reference_consumer",
    sourceFiles: [
      "src/app/admin/content/topics/[id]/page.tsx",
      "src/lib/admin/content/entity-preview-capabilities.ts",
      "src/components/admin/ui/AdminEntityPreviewActions.tsx",
    ],
    rationale:
      "Media Topic Edit delegates internal Preview and eligible published Public View resolution and rendering to the same shared capability as Article Edit; unsaved entities have no actions and saved drafts retain internal Preview only.",
  },
  {
    id: "topic-category-collection-preview",
    consumerSourceFile: "src/app/admin/content/categories/CategoryRowActions.tsx",
    capability: "entity_preview_public",
    status: "adopted",
    capabilityOwner: "shared_capabilities",
    consumerBoundary: "collection_runtime",
    sourceFiles: [
      "src/app/admin/content/categories/CategoryRowActions.tsx",
      "src/lib/admin/content/entity-preview-capabilities.ts",
      "src/components/admin/ui/AdminEntityPreviewActions.tsx",
    ],
    rationale:
      "The Category collection declares its existing public topics route through a thin content adapter and delegates rendering to the shared capability.",
  },
  {
    id: "topic-series-collection-preview",
    consumerSourceFile: "src/app/admin/content/series/series-columns.tsx",
    capability: "entity_preview_public",
    status: "adopted",
    capabilityOwner: "shared_capabilities",
    consumerBoundary: "collection_runtime",
    sourceFiles: [
      "src/app/admin/content/series/series-columns.tsx",
      "src/lib/admin/content/entity-preview-capabilities.ts",
      "src/components/admin/ui/AdminEntityPreviewActions.tsx",
    ],
    rationale:
      "The Series collection declares its existing filtered Admin topics route as an internal view through a thin content adapter; no unsupported public route is declared.",
  },
] as const satisfies readonly AdminEntityPreviewCapabilityAdoption[];

export function deriveAdminEntityPreviewCapabilityClosure(
  adoption: readonly AdminEntityPreviewCapabilityAdoption[],
) {
  const adoptionBlockers = adoption
    .filter((entry) => entry.status === "gap")
    .map(
      (entry): AdminGovernanceClosureBlocker => ({
        id: `entity-preview-adoption:${entry.id}`,
        owner: "shared_capabilities",
        evidence: "source_confirmed",
        rationale: entry.rationale,
      }),
    );
  return {
    capability: "entity_preview_public",
    proofBoundaries: {
      source: "source_and_executable_reachability",
      behavior: "source_proven_only",
    },
    sharedOwnerBehaviorProof: ADMIN_SCOPED_INTERACTION_BEHAVIOR_PROOF,
    ...deriveAdminGovernanceClosure([
      ...adoptionBlockers,
      {
        id: "entity-preview-behavior:registered-consumer-interaction-proof",
        owner: "shared_capabilities",
        evidence: "source_proven_only",
        rationale:
          "The scoped mounted owner proof covers eligibility, disabled state, keyboard focus and safe hrefs. Authenticated route/navigation outcomes for every registered consumer remain outside that isolated evidence.",
      },
    ]),
  } as const;
}

export const ADMIN_ENTITY_PREVIEW_CAPABILITY_CLOSURE =
  deriveAdminEntityPreviewCapabilityClosure(
    ADMIN_ENTITY_PREVIEW_CAPABILITY_ADOPTION,
  );

export type AdminRowActionsGovernedAction =
  Exclude<AdminRowActionPrimaryKind, "more"> | AdminRowActionMoreKind;

export type AdminRowActionsAdoptionActionState =
  "adopted" | "hidden" | "specialized_adapter";

export type AdminRowActionsExistingOwners = {
  presentation: "shared_capabilities";
  data: "data_runtime";
  feedback: "feedback_runtime";
  confirmation: "confirmation_runtime";
  audit: "cms_admin_audit";
};

export type AdminRowActionsAdoptionEntry = {
  entity: AdminEntityListEntityKey | "redirects";
  status: "adopted";
  consumerSourceFile: string;
  sourceFiles: readonly string[];
  manualOrder: false;
  actions: Readonly<
    Record<AdminRowActionsGovernedAction, AdminRowActionsAdoptionActionState>
  >;
  owners: AdminRowActionsExistingOwners;
  confirmationActions: readonly AdminRowActionsGovernedAction[];
  auditedActions: readonly AdminRowActionsGovernedAction[];
  rationale: string;
};

export type AdminStatusIconAdoptionEntry = {
  entity: string;
  consumerSourceFile: string;
  dataMode: "server-page" | "bounded-client";
  publicationField: "status" | "publication_status";
  featuredField?: "is_featured" | "featured";
};

export const ADMIN_ROW_ACTIONS_EXISTING_OWNERS = {
  presentation: "shared_capabilities",
  data: "data_runtime",
  feedback: "feedback_runtime",
  confirmation: "confirmation_runtime",
  audit: "cms_admin_audit",
} as const satisfies AdminRowActionsExistingOwners;

export const ADMIN_ROW_ACTIONS_GLOBAL_CLOSURE_BLOCKERS =
  [
    {
      id: "row-actions-behavior:authenticated-interaction-proof",
      owner: "shared_capabilities",
      evidence: "source_proven_only",
      rationale:
        "The scoped mounted ledger proves canonical Row Actions, pending, confirmation, rollback, feedback and focus with isolated transport. Authenticated domain outcomes across every adopted collection remain unverified by that proof.",
    },
  ] as const satisfies readonly AdminGovernanceClosureBlocker[];

/**
 * Every generic Admin Collection declares Row Actions through the shared
 * presentation capability while the existing Data Runtime owns pending,
 * optimistic reconciliation, rollback, and invalidation.
 */
export const ADMIN_ROW_ACTIONS_CAPABILITY_ADOPTION = {
  ...deriveAdminGovernanceClosure(
    ADMIN_ROW_ACTIONS_GLOBAL_CLOSURE_BLOCKERS,
  ),
  capability: "shared_admin_row_actions",
  sharedOwnerBehaviorProof: ADMIN_SCOPED_INTERACTION_BEHAVIOR_PROOF,
  scope: "generic_admin_collection_surfaces",
  proofBoundaries: {
    source: "source_and_executable_reachability",
    behavior: "source_proven_only",
  },
  canonicalOrders: {
    primary: ["edit", "preview", "more"],
    more: [
      "information",
      "copyPublicLink",
      "visibility",
      "featured",
      "duplicate",
      "archive",
      "delete",
    ],
  },
  instantMutationInteraction: {
    owner: "data_runtime",
    queryPending:
      "query-result transition only; Search, Filters, Toolbar, Sort, and Pagination remain interactive and never present busy",
    revalidating:
      "same-query post-success synchronization; never disables collection controls",
    rowPending:
      "the active row and target command only; unrelated rows remain interactive",
    bulkPending:
      "the only mutation scope allowed to block all row commands and bulk controls",
    layout:
      "pending presentation preserves the canonical DataGrid column and action geometry",
    directConsumers: [
      "src/components/admin/content/TopicsListClient.tsx",
      "src/app/admin/content/categories/CategoriesListClient.tsx",
      "src/app/admin/content/series/SeriesTableClient.tsx",
      "src/app/admin/pages-blocks/pages/PagesTableClient.tsx",
      "src/app/admin/projects/ProjectsTableClient.tsx",
      "src/app/admin/projects/locations/ProjectLocationsManagementClient.tsx",
      "src/app/admin/seo/redirects/RedirectsClient.tsx",
      "src/app/admin/users-roles/UsersManagementClient.tsx",
      "src/app/admin/pages-blocks/pages/[id]/PageBlocksClient.tsx",
      "src/components/admin/page-blocks/BlockModuleManagerClient.tsx",
      "src/app/admin/pages-blocks/blocks/content/ContentBlocksTableClient.tsx",
      "src/app/admin/pages-blocks/blocks/hero/HeroManagerClient.tsx",
      "src/app/admin/pages-blocks/blocks/BlockTemplateSummaryListClient.tsx",
      "src/app/admin/pages-blocks/menus/MenusTableClient.tsx",
      "src/app/admin/pages-blocks/menus/MenuItemsTableClient.tsx",
    ],
    domainOwnedRowLifecycleConsumers: [],
    genuineExceptions: [
      "Footer manual-link ordering is bounded form-session state persisted with the full Footer aggregate.",
    ],
  },
  inlineStatusExtension: {
    scope: "all_binary_publication_collections",
    owner: "shared_capabilities",
    runtime: "data_runtime",
    capability: "shared_admin_row_actions",
    adapter: "existing_domain_action_callbacks",
    inputContract: "AdminRowActionsCapability",
    outputContract: "inline_visibility_and_featured_action_state",
    sourceOfTruth: "domain_publication_and_featured_fields",
    icons: {
      published: "eye",
      unpublished: "eye_off",
      featured: "star_filled",
      notFeatured: "star_outline",
    },
    consumers: [
      {
        entity: "topics",
        consumerSourceFile:
          "src/components/admin/content/unified-content-columns.tsx",
        dataMode: "server-page",
        publicationField: "status",
        featuredField: "is_featured",
      },
      {
        entity: "topic_categories",
        consumerSourceFile:
          "src/app/admin/content/categories/categories-columns.tsx",
        dataMode: "server-page",
        publicationField: "status",
      },
      {
        entity: "topic_series",
        consumerSourceFile: "src/app/admin/content/series/series-columns.tsx",
        dataMode: "server-page",
        publicationField: "status",
      },
      {
        entity: "pages",
        consumerSourceFile:
          "src/app/admin/pages-blocks/pages/PagesTableClient.tsx",
        dataMode: "server-page",
        publicationField: "status",
      },
      {
        entity: "projects",
        consumerSourceFile:
          "src/app/admin/projects/projects-table/ReferenceProjectsTable.tsx",
        dataMode: "server-page",
        publicationField: "publication_status",
        featuredField: "featured",
      },
      ...[
        "breadcrumb_block_templates",
        "cards_block_templates",
        "cta_block_templates",
        "feed_module_templates",
        "featured_module_templates",
      ].map((entity) => ({
        entity,
        consumerSourceFile:
          "src/components/admin/page-blocks/BlockModuleManagerClient.tsx",
        dataMode: "bounded-client" as const,
        publicationField: "status" as const,
      })),
      {
        entity: "content_block_templates",
        consumerSourceFile:
          "src/app/admin/pages-blocks/blocks/content/ContentBlocksTableClient.tsx",
        dataMode: "bounded-client",
        publicationField: "status",
      },
      {
        entity: "hero_templates",
        consumerSourceFile:
          "src/app/admin/pages-blocks/blocks/hero/HeroManagerClient.tsx",
        dataMode: "bounded-client",
        publicationField: "status",
      },
      ...["media_hub_module_templates", "media_sidebar_module_templates"].map(
        (entity) => ({
          entity,
          consumerSourceFile:
            "src/app/admin/pages-blocks/blocks/BlockTemplateSummaryListClient.tsx",
          dataMode: "bounded-client" as const,
          publicationField: "status" as const,
        }),
      ),
    ],
  },
  ownerSourceFiles: {
    presentation: [
      "src/lib/admin/interaction-system/admin-row-actions-capability.ts",
      "src/components/admin/ui/AdminDataGridRowActions.tsx",
      "src/components/admin/ui/AdminDataGrid.tsx",
    ],
    data: [
      "src/lib/admin/entity-list/data-engine/instant-mutation.ts",
      "src/lib/admin/entity-list/data-engine/interaction-state.ts",
    ],
    feedback: ["src/components/admin/AdminFeedbackProvider.tsx"],
    confirmation: ["src/components/admin/ui/AdminConfirmDialog.tsx"],
    audit: [
      "src/lib/admin/audit-log.ts",
      "src/lib/admin/audit/cms-audit-actions.ts",
    ],
  },
  entities: [
    {
      entity: "topics",
      status: "adopted",
      consumerSourceFile:
        "src/components/admin/content/UnifiedContentRowActions.tsx",
      sourceFiles: [
        "src/components/admin/content/UnifiedContentRowActions.tsx",
        "src/components/admin/content/TopicsListClient.tsx",
        "src/app/admin/content/topics/actions.ts",
      ],
      manualOrder: false,
      actions: {
        edit: "adopted",
        preview: "adopted",
        information: "adopted",
        copyPublicLink: "hidden",
        visibility: "adopted",
        featured: "adopted",
        duplicate: "adopted",
        archive: "adopted",
        delete: "adopted",
      },
      owners: ADMIN_ROW_ACTIONS_EXISTING_OWNERS,
      confirmationActions: ["archive", "delete"],
      auditedActions: [
        "visibility",
        "featured",
        "duplicate",
        "archive",
        "delete",
      ],
      rationale:
        "Topic active and Trash row presentation is shared while instant mutations, feedback, confirmation, and audit remain with their existing owners. A10 real Article/Gallery command outcomes and six typed previews are scoped in docs/reports/A10_CONTENT_PROOF.md; this does not close other collections.",
    },
    {
      entity: "categories",
      status: "adopted",
      consumerSourceFile:
        "src/app/admin/content/categories/CategoryRowActions.tsx",
      sourceFiles: [
        "src/app/admin/content/categories/CategoryRowActions.tsx",
        "src/app/admin/content/categories/CategoriesListClient.tsx",
        "src/app/admin/content/categories/actions.ts",
      ],
      manualOrder: false,
      actions: {
        edit: "adopted",
        preview: "adopted",
        information: "adopted",
        copyPublicLink: "hidden",
        visibility: "adopted",
        featured: "hidden",
        duplicate: "adopted",
        archive: "adopted",
        delete: "adopted",
      },
      owners: ADMIN_ROW_ACTIONS_EXISTING_OWNERS,
      confirmationActions: ["archive", "delete"],
      auditedActions: ["visibility", "duplicate", "archive", "delete"],
      rationale:
        "Category active and Trash row presentation uses the shared capability while atomic lifecycle RPCs remain in the existing Content Taxonomy mutation owner. A10 authenticated information/preview, publication, relation rejection and duplicate/trash/restore/delete evidence is bound to Category in docs/reports/A10_CONTENT_PROOF.md.",
    },
    {
      entity: "series",
      status: "adopted",
      consumerSourceFile: "src/app/admin/content/series/series-columns.tsx",
      sourceFiles: [
        "src/app/admin/content/series/series-columns.tsx",
        "src/app/admin/content/series/SeriesTableClient.tsx",
        "src/app/admin/content/series/actions.ts",
      ],
      manualOrder: false,
      actions: {
        edit: "adopted",
        preview: "adopted",
        information: "adopted",
        copyPublicLink: "hidden",
        visibility: "adopted",
        featured: "hidden",
        duplicate: "adopted",
        archive: "adopted",
        delete: "adopted",
      },
      owners: ADMIN_ROW_ACTIONS_EXISTING_OWNERS,
      confirmationActions: ["archive", "delete"],
      auditedActions: ["visibility", "duplicate", "archive", "delete"],
      rationale:
        "Series active and Trash row presentation uses the shared capability while atomic lifecycle RPCs remain in the existing Content Taxonomy mutation owner. A10 authenticated commands and the filtered Admin Topics preview destination are scoped in docs/reports/A10_CONTENT_PROOF.md; no public Series route is inferred.",
    },
    {
      entity: "pages",
      status: "adopted",
      consumerSourceFile:
        "src/app/admin/pages-blocks/pages/PagesTableClient.tsx",
      sourceFiles: [
        "src/app/admin/pages-blocks/pages/PagesTableClient.tsx",
        "src/app/admin/pages-blocks/pages/page-actions/page-status.ts",
        "src/app/admin/pages-blocks/pages/page-actions/page-duplicate.ts",
        "src/app/admin/pages-blocks/pages/page-actions/page-delete.ts",
      ],
      manualOrder: false,
      actions: {
        edit: "adopted",
        preview: "adopted",
        information: "adopted",
        copyPublicLink: "adopted",
        visibility: "adopted",
        featured: "hidden",
        duplicate: "adopted",
        archive: "hidden",
        delete: "adopted",
      },
      owners: ADMIN_ROW_ACTIONS_EXISTING_OWNERS,
      confirmationActions: ["delete"],
      auditedActions: ["visibility", "duplicate", "delete"],
      rationale:
        "Pages exposes the authoritative public path for Preview and Copy Public Link, and routes immediate commands through the existing Data and Feedback owners.",
    },
    {
      entity: "projects",
      status: "adopted",
      consumerSourceFile:
        "src/app/admin/projects/projects-table/ReferenceProjectsTable.tsx",
      sourceFiles: [
        "src/app/admin/projects/projects-table/ReferenceProjectsTable.tsx",
        "src/app/admin/projects/ProjectsTableClient.tsx",
        "src/app/admin/projects/project-actions/delete.ts",
        "src/app/admin/projects/project-actions/duplicate.ts",
        "src/app/admin/projects/project-actions/featured.ts",
        "src/app/admin/projects/project-actions/publication.ts",
        "src/lib/admin/projects/project-publishing-capability.ts",
        "sql/migrations/20260731100000_project_row_actions_capability.sql",
        "sql/migrations/20260803120000_project_publishing_visibility_capability.sql",
      ],
      manualOrder: false,
      actions: {
        edit: "adopted",
        preview: "adopted",
        information: "adopted",
        copyPublicLink: "adopted",
        visibility: "adopted",
        featured: "adopted",
        duplicate: "adopted",
        archive: "hidden",
        delete: "adopted",
      },
      owners: ADMIN_ROW_ACTIONS_EXISTING_OWNERS,
      confirmationActions: ["delete"],
      auditedActions: ["visibility", "featured", "duplicate", "delete"],
      rationale:
        "Residential and Commercial share one Project action declaration; the Project Domain owns authoritative publication, featured writes, and atomic duplication while the shared renderer owns presentation.",
    },
    ...(
      [
        "project_locations_governorate",
        "project_locations_city",
        "project_locations_main_area",
        "project_locations_sub_area",
      ] as const
    ).map(
      (entity) =>
        ({
          entity,
          status: "adopted",
          consumerSourceFile:
            "src/app/admin/projects/locations/ProjectLocationsManagementClient.tsx",
          sourceFiles: [
            "src/app/admin/projects/locations/ProjectLocationsManagementClient.tsx",
            "src/app/admin/projects/locations/actions.ts",
            "src/lib/admin/projects/location-management-adapter.ts",
            "sql/migrations/20260814020750_location_management_foundation.sql",
          ],
          manualOrder: false,
          actions: {
            edit: "adopted",
            preview: "hidden",
            information: "adopted",
            copyPublicLink: "hidden",
            visibility: "adopted",
            featured: "hidden",
            duplicate: "hidden",
            archive: "hidden",
            delete: "adopted",
          },
          owners: ADMIN_ROW_ACTIONS_EXISTING_OWNERS,
          confirmationActions: ["delete"],
          auditedActions: ["visibility", "delete"],
          rationale:
            "All four Location levels share one Row Actions contract; the Location Domain owns guarded CRUD and hierarchy integrity while the shared renderer owns presentation.",
        }) as const,
    ),
    ...(
      [
        "project_tracking_stages",
        "project_tracking_items",
        "project_tracking_updates",
      ] as const
    ).map(
      (entity) =>
        ({
          entity,
          status: "adopted",
          consumerSourceFile:
            "src/components/admin/projects/tracking/TrackingCollections.tsx",
          sourceFiles: [
            "src/components/admin/projects/tracking/TrackingCollections.tsx",
            "src/app/admin/projects/tracking-actions.ts",
            "src/lib/admin/projects/tracking-adapter.ts",
            "sql/migrations/20260817170332_project_construction_tracking_detail.sql",
          ],
          manualOrder: false,
          actions: {
            edit: "adopted",
            preview: "adopted",
            information: "adopted",
            copyPublicLink: "hidden",
            visibility: "adopted",
            featured: "hidden",
            duplicate: "hidden",
            archive: "hidden",
            delete: "adopted",
          },
          owners: ADMIN_ROW_ACTIONS_EXISTING_OWNERS,
          confirmationActions: ["delete"],
          auditedActions: ["visibility", "delete"],
          rationale:
            "Tracking hierarchy rows delegate edit/navigation/information/delete and supported visibility presentation to Shared Row Actions; guarded Domain RPCs own child safety, audit, and mutation.",
        }) as const,
    ),
    {
      entity: "redirects",
      status: "adopted",
      consumerSourceFile: "src/app/admin/seo/redirects/RedirectsClient.tsx",
      sourceFiles: [
        "src/app/admin/seo/redirects/RedirectsClient.tsx",
        "src/app/admin/seo/redirects/actions.ts",
        "src/lib/admin/redirects/entity-list-adapter.ts",
      ],
      manualOrder: false,
      actions: {
        edit: "adopted",
        preview: "hidden",
        information: "adopted",
        copyPublicLink: "hidden",
        visibility: "adopted",
        featured: "hidden",
        duplicate: "hidden",
        archive: "hidden",
        delete: "adopted",
      },
      owners: ADMIN_ROW_ACTIONS_EXISTING_OWNERS,
      confirmationActions: ["delete"],
      auditedActions: ["visibility", "delete"],
      rationale:
        "Redirects uses shared presentation and confirmation while the Data Runtime owns pending and reconciliation around validated, audited domain commands.",
    },
    {
      entity: "admin_users",
      status: "adopted",
      consumerSourceFile: "src/app/admin/users-roles/UsersManagementClient.tsx",
      sourceFiles: [
        "src/app/admin/users-roles/UsersManagementClient.tsx",
        "src/app/admin/users-roles/actions.ts",
        "src/lib/admin/users/entity-list-adapter.ts",
      ],
      manualOrder: false,
      actions: {
        edit: "adopted",
        preview: "hidden",
        information: "adopted",
        copyPublicLink: "hidden",
        visibility: "adopted",
        featured: "hidden",
        duplicate: "hidden",
        archive: "hidden",
        delete: "adopted",
      },
      owners: ADMIN_ROW_ACTIONS_EXISTING_OWNERS,
      confirmationActions: ["delete"],
      auditedActions: ["visibility", "delete"],
      rationale:
        "Admin Users delegates collection commands and confirmation presentation to the shared capability while the existing Auth domain retains validation, session invalidation, self-protection, audit, and privileged writes.",
    },
    {
      entity: "topics_without_image",
      status: "adopted",
      consumerSourceFile:
        "src/app/admin/reports/topics-without-image/TopicsWithoutImageReportClient.tsx",
      sourceFiles: [
        "src/app/admin/reports/topics-without-image/TopicsWithoutImageReportClient.tsx",
      ],
      manualOrder: false,
      actions: {
        edit: "adopted",
        preview: "adopted",
        information: "adopted",
        copyPublicLink: "hidden",
        visibility: "hidden",
        featured: "hidden",
        duplicate: "hidden",
        archive: "hidden",
        delete: "hidden",
      },
      owners: ADMIN_ROW_ACTIONS_EXISTING_OWNERS,
      confirmationActions: [],
      auditedActions: [],
      rationale:
        "The quality report delegates topic edit navigation and read-only information presentation to Shared Row Actions; it declares no mutation capabilities. A10 real authenticated filters, pagination, reload, information and edit navigation are documented in docs/reports/A10_CONTENT_PROOF.md.",
    },
  ],
} as const satisfies {
  capability: "shared_admin_row_actions";
  sharedOwnerBehaviorProof: typeof ADMIN_SCOPED_INTERACTION_BEHAVIOR_PROOF;
  scope: "generic_admin_collection_surfaces";
  proofBoundaries: {
    source: "source_and_executable_reachability";
    behavior: "source_proven_only";
  };
  globalClosed: boolean;
  globalClosureBlockers: readonly AdminGovernanceClosureBlocker[];
  canonicalOrders: {
    primary: readonly AdminRowActionPrimaryKind[];
    more: readonly AdminRowActionMoreKind[];
  };
  instantMutationInteraction: {
    owner: "data_runtime";
    queryPending: string;
    revalidating: string;
    rowPending: string;
    bulkPending: string;
    layout: string;
    directConsumers: readonly string[];
    domainOwnedRowLifecycleConsumers: readonly string[];
    genuineExceptions: readonly string[];
  };
  inlineStatusExtension: {
    scope: "all_binary_publication_collections";
    owner: "shared_capabilities";
    runtime: "data_runtime";
    capability: "shared_admin_row_actions";
    adapter: "existing_domain_action_callbacks";
    inputContract: "AdminRowActionsCapability";
    outputContract: "inline_visibility_and_featured_action_state";
    sourceOfTruth: "domain_publication_and_featured_fields";
    icons: {
      published: "eye";
      unpublished: "eye_off";
      featured: "star_filled";
      notFeatured: "star_outline";
    };
    consumers: readonly AdminStatusIconAdoptionEntry[];
  };
  ownerSourceFiles: Readonly<
    Record<keyof AdminRowActionsExistingOwners, readonly string[]>
  >;
  entities: readonly AdminRowActionsAdoptionEntry[];
};

export type AdminCollectionSurfaceWorkflowClassification =
  | "full_collection_adoption"
  | "partial_collection_adoption"
  | "specialized_data_owner_shared_collection_presentation"
  | "page_system_only"
  | "fixed_structure_not_paginated"
  | "auth_out_of_scope";

/** Authenticated Collection surfaces cannot opt out of Shared Admin Chrome. */
export type AdminCollectionHeaderState = "adopted" | "auth_out_of_scope";

export type AdminCollectionRowActionsState =
  "adopted" | "read_only_no_row_commands" | "not_applicable";

export type AdminCollectionPaginationState = "adopted" | "not_required";

export type AdminCollectionQueryMode =
  "server-page" | "bounded-client" | "small-fixed" | "specialized";

export type AdminCollectionAdoptionState = "adopted" | "not_applicable";

export type AdminCollectionReorderOwner =
  "not_applicable" | "domain_owned_atomic_reorder";

export type AdminSemanticPresentationState =
  | "publication"
  | "visibility"
  | "progress"
  | "featured"
  | "archived"
  | "enabled";

export type AdminSemanticPresentationSurfaceContract = {
  state: AdminSemanticPresentationState;
  sourceFile: string;
  component: "AdminStatusPill";
  surface: "dedicated_status_column";
  rationale: string;
};

export type AdminCollectionSemanticPresentationContract = {
  owner:
    "shared_admin_row_actions" | "explicit_surface_contract" | "not_applicable";
  primaryCellContract: "identity_primary_content_only" | "not_applicable";
  governedStates: readonly AdminSemanticPresentationState[];
  sourceFiles: readonly string[];
  sourceObjectNames: readonly string[];
  sourceFieldNames: readonly string[];
  explicitSurfaceContracts: readonly AdminSemanticPresentationSurfaceContract[];
};

export type AdminCollectionConsumerAdoptionEvidence = {
  id: string;
  route: string;
  pageSourceFile: string;
  presentationOwner: string;
  applicability: AdminConsumerCapabilityAuditDeclaration;
  contracts: Readonly<
    Record<
      | "collection"
      | "table"
      | "toolbar"
      | "search"
      | "filters"
      | "header"
      | "columns"
      | "sort"
      | "row_actions"
      | "bulk"
      | "selection"
      | "pagination"
      | "runtime"
      | "data_registry",
      "adopted" | "not_required"
    >
  >;
  /** Runtime bindings must resolve from this consumer's own executable page graph. */
  executableBindings: readonly {
    sourceFile: string;
    exportNames: readonly string[];
  }[];
  dataRegistryEntities: readonly AdminEntityListEntityKey[];
  genuineExceptions: readonly string[];
  requiredAdoption: readonly string[];
  visualPresentation?: AdminConsumerVisualPresentationContract;
};

/** Consumer-specific visual requirements; these do not add a runtime or an audit axis.
 * Component/source adoption, behavior proof and Owner approval stay separate evidence. */
export type AdminConsumerVisualPresentationContract = {
  moduleHeaders?: readonly (
    | {
        sourceFile: string;
        state: "required";
        semanticPresets: readonly [AdminHeaderVisualPreset, ...AdminHeaderVisualPreset[]];
        icon: "required";
        artwork: "required";
      }
    | {
        sourceFile: string;
        state: "not_applicable";
        rationale: string;
      }
  )[];
  metricCards?: readonly {
    sourceFile: string;
    items: readonly {
      label: string;
      icon: "required";
      artwork: AdminMetricCardArtwork;
    }[];
  }[];
};

export type AdminCollectionTransportConsumer = {
  id: string;
  route: string;
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS";
  sourceFile: string;
  callerSourceFiles: readonly string[];
};

/** Adoption evidence only; runtime options remain bound at the consumer. */
export type AdminCollectionNavigationPrefetch = {
  intent:
    | { state: "adopted" }
    | { state: "deferred"; reason: string };
  adjacent:
    | { state: "immediate_next" }
    | { state: "deferred"; reason: string };
};

export type AdminCollectionSurfaceInventoryEntry = {
  id: string;
  /** Normative visual elements for this consumer, never proof of visual approval. */
  visualPresentation?: AdminConsumerVisualPresentationContract;
  /** Omitted means active; deprecated entries require owner-backed evidence. */
  lifecycle?: "active" | "deprecated";
  deprecationEvidence?: {
    owner: string;
    evidence: readonly string[];
  };
  /** Collection lifecycle only; Admin Chrome is inherited structurally. */
  workflowClassification: AdminCollectionSurfaceWorkflowClassification;
  pageChromeAdoption: "adopted" | "auth_out_of_scope";
  collectionAdoption: AdminCollectionAdoptionState;
  generic: boolean;
  routes: readonly string[];
  pageSourceFiles: readonly string[];
  presentationSourceFiles: readonly string[];
  /** Non-page HTTP consumers nested under this registered surface. */
  transportConsumers: readonly AdminCollectionTransportConsumer[];
  sourceOwner: string;
  headerOwner: "AdminPageContextHeader" | "not_applicable";
  engineLabel: string | null;
  headerState: AdminCollectionHeaderState;
  rowActionsState: AdminCollectionRowActionsState;
  rowActionsOwner:
    "shared_admin_row_actions" | "specialized_surface" | "not_applicable";
  columnVisibility:
    "shared_optional_columns" | "fixed_no_optional_columns" | "not_applicable";
  summaryCards: boolean;
  filtersOrToolbar: boolean;
  paginationState: AdminCollectionPaginationState;
  paginationOwner:
    "AdminTablePagination" | "specialized_surface" | "not_applicable";
  queryMode: AdminCollectionQueryMode;
  /** Exact Data Runtime registry keys represented by this surface. */
  dataRegistryEntities: readonly AdminEntityListEntityKey[];
  /** Required by source proof for registered server-page surfaces. */
  navigationPrefetch?: AdminCollectionNavigationPrefetch;
  gridOwner:
    "AdminEntityList" | "AdminDataGrid" | "MediaCatalog" | "not_applicable";
  layoutOwner: string;
  feedbackOwner: "AdminFeedbackProvider" | "not_applicable";
  confirmationOwner: "AdminConfirmDialog" | "not_applicable";
  reorderOwner: AdminCollectionReorderOwner;
  semanticPresentation: AdminCollectionSemanticPresentationContract;
  /** Per-consumer proof for grouped surfaces whose routes have distinct adapters or capabilities. */
  consumerAdoptionEvidence: readonly AdminCollectionConsumerAdoptionEvidence[];
  /** Declaration-first applicability plus explicit conditional capability decisions. */
  capabilityAudit: AdminConsumerCapabilityAuditDeclaration;
  genuineExceptions: readonly string[];
  requiredAdoption: readonly string[];
  exceptionRationale: string | null;
  rationale: string;
};

const ADMIN_NO_SEMANTIC_PRESENTATION = {
  owner: "not_applicable",
  primaryCellContract: "not_applicable",
  governedStates: [],
  sourceFiles: [],
  sourceObjectNames: [],
  sourceFieldNames: [],
  explicitSurfaceContracts: [],
} as const satisfies AdminCollectionSemanticPresentationContract;

const ADMIN_SHARED_SEMANTIC_PRESENTATION_DEFAULTS = {
  owner: "shared_admin_row_actions",
  primaryCellContract: "identity_primary_content_only",
  explicitSurfaceContracts: [],
} as const;

const ADMIN_FULL_COLLECTION_SURFACE_DEFAULTS = {
  pageChromeAdoption: "adopted",
  collectionAdoption: "adopted",
  feedbackOwner: "AdminFeedbackProvider",
  confirmationOwner: "AdminConfirmDialog",
  gridOwner: "AdminEntityList",
  dataRegistryEntities: [],
  reorderOwner: "not_applicable",
  semanticPresentation: ADMIN_NO_SEMANTIC_PRESENTATION,
  consumerAdoptionEvidence: [],
  transportConsumers: [],
  genuineExceptions: [],
} as const;

const ADMIN_PAGE_SYSTEM_SURFACE_DEFAULTS = {
  pageChromeAdoption: "adopted",
  collectionAdoption: "not_applicable",
  feedbackOwner: "AdminFeedbackProvider",
  confirmationOwner: "AdminConfirmDialog",
  gridOwner: "not_applicable",
  dataRegistryEntities: [],
  reorderOwner: "not_applicable",
  semanticPresentation: ADMIN_NO_SEMANTIC_PRESENTATION,
  consumerAdoptionEvidence: [],
  transportConsumers: [],
  genuineExceptions: [],
} as const;

const ADMIN_FIXED_SURFACE_DEFAULTS = {
  pageChromeAdoption: "adopted",
  collectionAdoption: "not_applicable",
  feedbackOwner: "AdminFeedbackProvider",
  confirmationOwner: "not_applicable",
  gridOwner: "not_applicable",
  dataRegistryEntities: [],
  reorderOwner: "not_applicable",
  semanticPresentation: ADMIN_NO_SEMANTIC_PRESENTATION,
  consumerAdoptionEvidence: [],
  transportConsumers: [],
  genuineExceptions: [
    "The surface is a bounded structural or navigation composition, not a growing record collection.",
  ],
} as const;

const ADMIN_AUTH_SURFACE_DEFAULTS = {
  pageChromeAdoption: "auth_out_of_scope",
  collectionAdoption: "not_applicable",
  feedbackOwner: "not_applicable",
  confirmationOwner: "not_applicable",
  gridOwner: "not_applicable",
  dataRegistryEntities: [],
  reorderOwner: "not_applicable",
  semanticPresentation: ADMIN_NO_SEMANTIC_PRESENTATION,
  consumerAdoptionEvidence: [],
  transportConsumers: [],
  genuineExceptions: [
    "Authentication routes intentionally render outside authenticated Admin Chrome.",
  ],
} as const;

const ADMIN_BLOCK_TEMPLATE_LIBRARY_CONTRACTS = {
  collection: "adopted",
  table: "adopted",
  toolbar: "adopted",
  search: "adopted",
  filters: "adopted",
  header: "adopted",
  columns: "adopted",
  sort: "adopted",
  row_actions: "adopted",
  bulk: "adopted",
  selection: "adopted",
  pagination: "adopted",
  runtime: "adopted",
  data_registry: "not_required",
} as const;

const ADMIN_BLOCK_TEMPLATE_LIBRARY_EXECUTABLE_BINDINGS = [
  {
    sourceFile: "src/components/admin/ui/AdminDataGrid.tsx",
    exportNames: [
      "AdminDataGrid",
      "AdminDataGridHeader",
      "AdminDataGridSortLabel",
    ],
  },
  {
    sourceFile: "src/components/admin/entity-list/AdminEntityListFilters.tsx",
    exportNames: ["default", "AdminEntityListFilters"],
  },
  {
    sourceFile: "src/components/admin/ui/AdminPageContextHeader.tsx",
    exportNames: ["default", "AdminPageContextHeader"],
  },
  {
    sourceFile: "src/components/admin/ui/AdminColumnVisibilityMenu.tsx",
    exportNames: ["default", "AdminColumnVisibilityMenu"],
  },
  {
    sourceFile: "src/components/admin/ui/AdminDataGridRowActions.tsx",
    exportNames: ["default", "AdminDataGridRowActions"],
  },
  {
    sourceFile: "src/components/admin/ui/AdminBulkActionBar.tsx",
    exportNames: ["default", "AdminBulkActionBar"],
  },
  {
    sourceFile: "src/components/admin/ui/useAdminGridSelection.ts",
    exportNames: ["useAdminGridSelection"],
  },
  {
    sourceFile: "src/components/admin/ui/AdminTablePagination.tsx",
    exportNames: ["default", "AdminTablePagination"],
  },
  {
    sourceFile: "src/lib/admin/entity-list/data-engine/instant-mutation.ts",
    exportNames: ["useAdminBoundedClientInstantMutation"],
  },
] as const;

const ADMIN_TRACKING_COLLECTION_EXECUTABLE_BINDINGS = [
  {
    sourceFile: "src/lib/admin/entity-list/data-engine/client-controller.ts",
    exportNames: ["useAdminEntityListController"],
  },
  {
    sourceFile: "src/lib/admin/entity-list/data-engine/instant-mutation.ts",
    exportNames: ["useAdminEntityInstantMutation"],
  },
] as const;

const ADMIN_TRACKING_CONSUMER_CONTRACTS = {
  collection: "adopted",
  table: "adopted",
  toolbar: "adopted",
  search: "adopted",
  filters: "adopted",
  header: "adopted",
  columns: "adopted",
  sort: "adopted",
  row_actions: "adopted",
  bulk: "not_required",
  selection: "not_required",
  pagination: "adopted",
  runtime: "adopted",
  data_registry: "adopted",
} as const;

/**
 * Exhaustive ledger for concrete Admin collection/list presentation sources.
 * The verifier scans AdminEntityList, AdminDataGrid, and native table consumers
 * and requires every concrete surface source to appear exactly once here.
 */
export function deriveAdminCollectionClosureBlockers(input: {
  genericAdoptionGaps: readonly string[];
  surfaces: readonly {
    id: string;
    capabilityAudit: AdminConsumerCapabilityAuditDeclaration;
    consumerAdoptionEvidence?: readonly {
      id: string;
      applicability: AdminConsumerCapabilityAuditDeclaration;
    }[];
  }[];
}) {
  const genericAdoptionBlockers = input.genericAdoptionGaps.map(
    (gap): AdminGovernanceClosureBlocker => ({
      id: `collection-generic-adoption:${gap}`,
      owner: "collection_runtime",
      evidence: "source_confirmed",
      rationale: gap,
    }),
  );
  const capabilityBlockers = input.surfaces.flatMap((surface) =>
    [
      { id: surface.id, capabilityAudit: surface.capabilityAudit },
      ...(surface.consumerAdoptionEvidence ?? []).map((consumer) => ({
        id: consumer.id,
        capabilityAudit: consumer.applicability,
      })),
    ].flatMap(
      (consumer): AdminGovernanceClosureBlocker[] =>
      Object.entries({
        ...consumer.capabilityAudit.decisions,
        ...consumer.capabilityAudit.overrides,
      }).flatMap(([capability, decision]) => {
        if (
          decision.state !== "owner_extension_required" &&
          decision.state !== "missing_adoption"
        ) {
          return [];
        }
        const capabilityDefinition =
          ADMIN_CURRENT_SHARED_CAPABILITY_SET[
            capability as AdminConsumerCapabilityKey
          ];
        return [
          {
            id:
              decision.state === "owner_extension_required"
                ? `collection-capability-owner:${consumer.id}:${capability}`
                : `collection-missing-adoption:${consumer.id}:${capability}`,
            owner:
              decision.state === "owner_extension_required"
                ? capabilityDefinition?.owner ?? consumer.id
                : consumer.id,
            evidence: "source_confirmed" as const,
            rationale: decision.rationale,
          },
        ];
      }),
    ),
  );

  return [...genericAdoptionBlockers, ...capabilityBlockers];
}

function defineAdminCollectionSurfaceAdoption<
  const TAdoption extends {
    genericAdoptionGaps: readonly string[];
    surfaces: readonly {
      id: string;
      capabilityAudit: AdminConsumerCapabilityAuditDeclaration;
    }[];
  },
>(adoption: TAdoption) {
  return {
    ...adoption,
    ...deriveAdminGovernanceClosure(
      deriveAdminCollectionClosureBlockers(adoption),
    ),
  } as const;
}

export const ADMIN_COLLECTION_SURFACE_ADOPTION =
  defineAdminCollectionSurfaceAdoption({
    scope: "all_admin_collection_and_list_surfaces",
    proofBoundary: "source_and_executable_reachability",
    visualPresentation: {
      moduleHeaderPresentation: {
        name: "06 Refined — Floating Gold",
        ownerSourceFile: "src/components/admin/ui/AdminPageContextHeader.tsx",
        styleOwnerSourceFile: "src/lib/admin/admin-ui-styles.ts",
        decorativeBackgroundLinesHook: "data-admin-header-background-lines",
        defaultAdoption: "shared_default_source_adopted",
        consumerEvidence: ".tmp-qa/admin-development-batch-01/floating-gold-20261024/adoption-evidence.json",
        proofBoundary: "individual_consumer_browser_or_source_evidence",
        ownerFunctionalVisualReview: "pending",
        globalClosed: false,
      },
      metricCardPresentation: {
        name: "19 Refined A — Premium Hybrid 60%",
        ownerSourceFiles: [
          "src/components/admin/ui/AdminMetricCard.tsx",
          "src/components/admin/ui/AdminMetricCardsGrid.tsx",
        ],
        styleOwnerSourceFile: "src/lib/admin/admin-ui-styles.ts",
        semanticColorVariable: "--admin-metric-color",
        defaultAdoption: "shared_default_source_adopted",
        consumerEvidence: ".tmp-qa/admin-development-batch-01/kpi-datagrid-refined-20261024/adoption-evidence.json",
        proofBoundary: "individual_consumer_browser_or_source_evidence",
        preservedContract: "Existing semantic tones, values, icons, artwork, geometry, hover, focus and active/filter commands retain their current owners.",
        ownerFunctionalVisualReview: "pending",
        globalClosed: false,
      },
      dataGridPresentation: {
        name: "02 Balanced Refined",
        ownerSourceFiles: [
          "src/components/admin/ui/AdminDataGrid.tsx",
          "src/components/admin/entity-list/AdminEntityListSurface.tsx",
          "src/components/admin/entity-list/AdminEntityListFilters.tsx",
        ],
        styleOwnerSourceFile: "src/lib/admin/admin-ui-styles.ts",
        outerFrameOwner: "ADMIN_CINEMATIC_GOLD_V1.collection.frame",
        toolbarOwner: "AdminEntityListFilters",
        defaultAdoption: "shared_default_source_adopted",
        consumerEvidence: ".tmp-qa/admin-development-batch-01/kpi-datagrid-refined-20261024/adoption-evidence.json",
        proofBoundary: "individual_consumer_browser_or_source_evidence",
        preservedContract: "Embedded parent surfaces and joined-toolbar geometry remain intentional. Existing row colors, selection, hover, focus and consumer-specific bulk/state contracts are preserved; Topics selection is not generalized to other tables.",
        ownerFunctionalVisualReview: "pending",
        globalClosed: false,
      },
      sharedOwnerBoundaries: [
        { sourceFile: "src/components/admin/ui/AdminPageHeader.tsx", state: "delegated", rationale: "The canonical Page wrapper forwards the caller's explicit semantic preset, icon and artwork; it does not infer module identity." },
        { sourceFile: "src/components/admin/page-blocks/BlockEditorContextHeader.tsx", state: "delegated", rationale: "The existing contextual wrapper forwards semantic identity while preserving Save, status and return navigation." },
        { sourceFile: "src/components/admin/page-blocks/ModuleEditorPresentation.tsx", state: "delegated", rationale: "The existing Module Editor header resolves its explicit moduleKind or caller override, then forwards icon/artwork through both direct and contextual return paths." },
        { sourceFile: "src/components/admin/AdminPlaceholderPage.tsx", state: "delegated", rationale: "The existing placeholder forwards its caller's explicit semantic preset; Theme/Appearance remain Settings function placeholders." },
        { sourceFile: "src/app/admin/error.tsx", state: "not_applicable", rationale: "Global route error has no single module identity; icon/artwork decoration is not applicable. Its one title still inherits shared shimmer, the current static module frame and geometry." },
        { sourceFile: "src/app/admin/loading.tsx", state: "not_applicable", rationale: "Global route loading has no resolved module identity; icon/artwork decoration is not applicable. Its one title still inherits shared shimmer, the current static module frame and geometry." },
        { sourceFile: "src/app/admin/not-found.tsx", state: "not_applicable", rationale: "The global missing-route boundary has no valid module identity; icon/artwork decoration is not applicable. Its one title still inherits shared shimmer, the current static module frame and geometry." },
        { sourceFile: "src/components/admin/AdminShell.tsx", state: "not_applicable", rationale: "The minimal pending/fallback identity is navigation-owned and transient; module icon/artwork decoration is not applicable. Its title still inherits shared shimmer, the current static module frame and geometry; the independent System Header is unchanged." },
      ],
    },
    genericAdoptionGaps: [],
    canonicalSectionGap: "gap-7",
    canonicalTableFooterGap: "gap-4",
    ownerSourceFiles: {
      // Shared tokens define the current default; this ledger records ownership, not a second style configuration.
      presentation: "src/lib/admin/admin-ui-styles.ts",
      table: "src/components/admin/ui/AdminDataGrid.tsx",
      metrics: [
        "src/components/admin/ui/AdminMetricCard.tsx",
        "src/components/admin/ui/AdminMetricCardsGrid.tsx",
      ],
      header: "src/components/admin/ui/AdminPageContextHeader.tsx",
      rowActions: "src/components/admin/ui/AdminDataGridRowActions.tsx",
      columns: "src/components/admin/entity-list/AdminEntityList.tsx",
      layout: "src/components/admin/entity-list/AdminEntityListSurface.tsx",
      pagination: "src/components/admin/ui/AdminTablePagination.tsx",
      query: [
        "src/lib/admin/entity-list/data-engine/client-controller.ts",
        "src/lib/admin/entity-list/bounded-client-pagination.ts",
      ],
    },
    surfaces: [
    {
      ...ADMIN_FULL_COLLECTION_SURFACE_DEFAULTS,
      id: "content-topics",
      visualPresentation: {
        moduleHeaders: [
          {
            sourceFile: "src/app/admin/content/topics/page.tsx",
            state: "required",
            semanticPresets: [
              "topics"
            ],
            icon: "required",
            artwork: "required"
          }
        ],
        metricCards: [
          {
            sourceFile: "src/components/admin/content/TopicsListClient.tsx",
            items: [
              {
                label: "الموضوعات",
                icon: "required",
                artwork: "content"
              },
              {
                label: "منشور",
                icon: "required",
                artwork: "published"
              },
              {
                label: "غير منشور",
                icon: "required",
                artwork: "unpublished"
              },
              {
                label: "مرتبطة بسلسلة",
                icon: "required",
                artwork: "series"
              },
              {
                label: "مميزة",
                icon: "required",
                artwork: "featured"
              },
              {
                label: "متوسط SEO",
                icon: "required",
                artwork: "seo"
              }
            ]
          }
        ]
      },
      capabilityAudit: adminConsumerCapabilityAudit(
        ADMIN_LISTBOX_CONSUMER_CAPABILITIES,
        {},
      ),
      workflowClassification: "full_collection_adoption",
      generic: true,
      routes: ["/admin/content/topics"],
      pageSourceFiles: ["src/app/admin/content/topics/page.tsx"],
      presentationSourceFiles: [
        "src/components/admin/content/TopicsListClient.tsx",
        "src/components/admin/content/UnifiedContentList.tsx",
      ],
      transportConsumers: [
        {
          id: "content-topics-search",
          route: "/admin/content/topics/search",
          method: "GET",
          sourceFile: "src/app/admin/content/topics/search/route.ts",
          callerSourceFiles: [
            "src/components/admin/content/UnifiedContentFilters.tsx",
          ],
        },
      ],
      sourceOwner:
        "src/lib/admin/content/entity-list-adapters/topics.ts#topicsEntityListAdapter",
      headerOwner: "AdminPageContextHeader",
      engineLabel: "UNIFIED CONTENT ENGINE",
      headerState: "adopted",
      rowActionsState: "adopted",
      rowActionsOwner: "shared_admin_row_actions",
      semanticPresentation: {
        ...ADMIN_SHARED_SEMANTIC_PRESENTATION_DEFAULTS,
        governedStates: ["publication", "featured", "archived"],
        sourceFiles: [
          "src/components/admin/content/unified-content-columns.tsx",
          "src/components/admin/content/UnifiedContentRowActions.tsx",
        ],
        sourceObjectNames: ["row"],
        sourceFieldNames: ["status", "is_featured", "deleted_at"],
        explicitSurfaceContracts: [
          {
            state: "archived",
            sourceFile:
              "src/components/admin/content/unified-content-columns.tsx",
            component: "AdminStatusPill",
            surface: "dedicated_status_column",
            rationale:
              "Trash rows use the declared Status column to distinguish archived membership; publication and featured presentation remain with Shared Row Actions.",
          },
        ],
      },
      columnVisibility: "shared_optional_columns",
      summaryCards: true,
      filtersOrToolbar: true,
      paginationState: "adopted",
      paginationOwner: "AdminTablePagination",
      queryMode: "server-page",
      dataRegistryEntities: ["topics"],
      navigationPrefetch: {
        intent: { state: "adopted" },
        adjacent: { state: "immediate_next" },
      },
      layoutOwner: "AdminPageExperience + AdminEntityListSurface",
      requiredAdoption: [],
      exceptionRationale: null,
      rationale:
        "Generic content collection with shared metrics, filters, configurable columns, pagination, and Row Actions. Current system-wide presentation adoption uses the official shared Module Header and Collection/DataGrid default through the existing presentation resolver and current owners, including legacy grid-row consumers where their existing structure supports it. Historical Cinematic v1.0/v1.1 Topics-only opt-in boundaries remain historical evidence in the Admin System Registry; they are not the current default-adoption limit. Topics preserves its declared reading minimum through the existing sizing strategy, while other tables retain their applicable responsive width contract. Selection remains visible-page scoped; no new Project selection or bulk commands are adopted. Existing query, column preferences, row/bulk actions, permissions, confirmation and failure behavior remain authoritative. KPI metric binding and current filters, including image filters outside the six-card row, are preserved. Source reachability, representative browser evidence and Owner Functional/Visual Review remain separate.",
    },
    {
      ...ADMIN_FULL_COLLECTION_SURFACE_DEFAULTS,
      id: "content-categories",
      visualPresentation: {
        moduleHeaders: [
          {
            sourceFile: "src/app/admin/content/categories/page.tsx",
            state: "required",
            semanticPresets: [
              "categories"
            ],
            icon: "required",
            artwork: "required"
          }
        ],
        metricCards: [
          {
            sourceFile: "src/app/admin/content/categories/CategoriesListClient.tsx",
            items: [
              {
                label: "إجمالي التصنيفات",
                icon: "required",
                artwork: "taxonomy"
              },
              {
                label: "إجمالي الموضوعات",
                icon: "required",
                artwork: "content"
              },
              {
                label: "إجمالي السلاسل",
                icon: "required",
                artwork: "series"
              },
              {
                label: "منشور",
                icon: "required",
                artwork: "published"
              },
              {
                label: "غير منشور",
                icon: "required",
                artwork: "unpublished"
              }
            ]
          }
        ]
      },
      capabilityAudit: adminConsumerCapabilityAudit(
        ADMIN_NO_EXPLICIT_CONSUMER_CAPABILITIES,
        {},
      ),
      workflowClassification: "full_collection_adoption",
      generic: true,
      routes: ["/admin/content/categories"],
      pageSourceFiles: ["src/app/admin/content/categories/page.tsx"],
      presentationSourceFiles: [
        "src/app/admin/content/categories/CategoriesListClient.tsx",
      ],
      sourceOwner:
        "src/lib/admin/content/entity-list-adapters/categories.ts#categoriesEntityListAdapter",
      headerOwner: "AdminPageContextHeader",
      engineLabel: "CATEGORIES CONTROL",
      headerState: "adopted",
      rowActionsState: "adopted",
      rowActionsOwner: "shared_admin_row_actions",
      semanticPresentation: {
        ...ADMIN_SHARED_SEMANTIC_PRESENTATION_DEFAULTS,
        governedStates: ["publication", "archived"],
        sourceFiles: [
          "src/app/admin/content/categories/categories-columns.tsx",
        ],
        sourceObjectNames: ["row"],
        sourceFieldNames: ["status", "deleted_at"],
      },
      columnVisibility: "shared_optional_columns",
      summaryCards: true,
      filtersOrToolbar: true,
      paginationState: "adopted",
      paginationOwner: "AdminTablePagination",
      queryMode: "server-page",
      dataRegistryEntities: ["categories"],
      navigationPrefetch: {
        intent: { state: "adopted" },
        adjacent: { state: "immediate_next" },
      },
      layoutOwner: "AdminPageExperience + AdminEntityListSurface",
      requiredAdoption: [],
      exceptionRationale: null,
      rationale:
        "Generic taxonomy collection; relation-aware delete remains a domain adapter behind shared presentation. Categories metrics consume the canonical Metric Card/Grid official default, preserving the existing five values, supplied icons and static versus filter-action contracts. Historical omitted-presentation legacy chrome is not current adoption; consumer presentation completeness is verified separately from executable owner reachability.",
    },
    {
      ...ADMIN_FULL_COLLECTION_SURFACE_DEFAULTS,
      id: "content-series",
      visualPresentation: {
        moduleHeaders: [
          {
            sourceFile: "src/app/admin/content/series/page.tsx",
            state: "required",
            semanticPresets: [
              "series"
            ],
            icon: "required",
            artwork: "required"
          }
        ],
        metricCards: [
          {
            sourceFile: "src/app/admin/content/series/SeriesTableClient.tsx",
            items: [
              {
                label: "إجمالي السلاسل",
                icon: "required",
                artwork: "series"
              },
              {
                label: "إجمالي الموضوعات",
                icon: "required",
                artwork: "content"
              },
              {
                label: "متوسط الموضوعات لكل سلسلة",
                icon: "required",
                artwork: "series"
              },
              {
                label: "منشور",
                icon: "required",
                artwork: "published"
              },
              {
                label: "غير منشور",
                icon: "required",
                artwork: "unpublished"
              }
            ]
          }
        ]
      },
      capabilityAudit: adminConsumerCapabilityAudit(
        ADMIN_NO_EXPLICIT_CONSUMER_CAPABILITIES,
        {},
      ),
      workflowClassification: "full_collection_adoption",
      generic: true,
      routes: ["/admin/content/series"],
      pageSourceFiles: ["src/app/admin/content/series/page.tsx"],
      presentationSourceFiles: [
        "src/app/admin/content/series/SeriesTableClient.tsx",
      ],
      sourceOwner:
        "src/lib/admin/content/entity-list-adapters/series.ts#seriesEntityListAdapter",
      headerOwner: "AdminPageContextHeader",
      engineLabel: "SERIES CONTROL",
      headerState: "adopted",
      rowActionsState: "adopted",
      rowActionsOwner: "shared_admin_row_actions",
      semanticPresentation: {
        ...ADMIN_SHARED_SEMANTIC_PRESENTATION_DEFAULTS,
        governedStates: ["publication", "archived"],
        sourceFiles: ["src/app/admin/content/series/series-columns.tsx"],
        sourceObjectNames: ["row"],
        sourceFieldNames: ["status", "deleted_at"],
      },
      columnVisibility: "shared_optional_columns",
      summaryCards: true,
      filtersOrToolbar: true,
      paginationState: "adopted",
      paginationOwner: "AdminTablePagination",
      queryMode: "server-page",
      dataRegistryEntities: ["series"],
      navigationPrefetch: {
        intent: { state: "adopted" },
        adjacent: { state: "immediate_next" },
      },
      layoutOwner: "AdminPageExperience + AdminEntityListSurface",
      requiredAdoption: [],
      exceptionRationale: null,
      rationale:
        "Generic taxonomy collection using the same list, columns, pagination, and Row Actions owners. Its existing five metrics inherit the canonical Metric Card/Grid official default; counts, supplied icons and filter-action behavior remain owned by this consumer. Presentation adoption and Owner Visual Review remain separate evidence boundaries.",
    },
    {
      ...ADMIN_FULL_COLLECTION_SURFACE_DEFAULTS,
      id: "pages",
      visualPresentation: {
        moduleHeaders: [
          {
            sourceFile: "src/app/admin/pages-blocks/pages/PagesTableClient.tsx",
            state: "required",
            semanticPresets: [
              "pages"
            ],
            icon: "required",
            artwork: "required"
          }
        ]
      },
      capabilityAudit: adminConsumerCapabilityAudit(
        ADMIN_MODAL_CONSUMER_CAPABILITIES,
        {},
      ),
      workflowClassification: "full_collection_adoption",
      generic: true,
      routes: ["/admin/pages-blocks/pages"],
      pageSourceFiles: ["src/app/admin/pages-blocks/pages/page.tsx"],
      presentationSourceFiles: [
        "src/app/admin/pages-blocks/pages/PagesTableClient.tsx",
      ],
      sourceOwner:
        "src/lib/admin/pages/entity-list-adapter.ts#pagesEntityListAdapter",
      headerOwner: "AdminPageContextHeader",
      engineLabel: "إدارة الصفحات والموديولات",
      headerState: "adopted",
      rowActionsState: "adopted",
      rowActionsOwner: "shared_admin_row_actions",
      semanticPresentation: {
        ...ADMIN_SHARED_SEMANTIC_PRESENTATION_DEFAULTS,
        governedStates: ["publication"],
        sourceFiles: ["src/app/admin/pages-blocks/pages/PagesTableClient.tsx"],
        sourceObjectNames: ["row"],
        sourceFieldNames: ["status"],
      },
      columnVisibility: "shared_optional_columns",
      summaryCards: false,
      filtersOrToolbar: true,
      paginationState: "adopted",
      paginationOwner: "AdminTablePagination",
      queryMode: "server-page",
      dataRegistryEntities: ["pages"],
      navigationPrefetch: {
        intent: { state: "deferred", reason: "Pages SEO-sort/full-read contract requires a separate decision before navigation prefetch adoption." },
        adjacent: { state: "deferred", reason: "Pages SEO-sort/full-read contract requires a separate decision before navigation prefetch adoption." },
      },
      layoutOwner: "AdminEntityListPageLayout + AdminEntityListSurface",
      requiredAdoption: [],
      exceptionRationale: null,
      rationale:
        "Generic page collection delegates presentation and interaction to shared owners. Batch delete adopts Composition delete_pages and reconciles the exact locked deletion set via Instant Mutation; real Action/PostgreSQL and mounted owner evidence is scoped in SHARED_CORRECTIONS_PROOF.md, not generalized to other Page commands.",
    },
    {
      ...ADMIN_FULL_COLLECTION_SURFACE_DEFAULTS,
      id: "projects-residential-commercial",
      visualPresentation: {
        moduleHeaders: [
          {
            sourceFile: "src/app/admin/projects/commercial/page.tsx",
            state: "required",
            semanticPresets: [
              "projects"
            ],
            icon: "required",
            artwork: "required"
          },
          {
            sourceFile: "src/app/admin/projects/residential/page.tsx",
            state: "required",
            semanticPresets: [
              "projects"
            ],
            icon: "required",
            artwork: "required"
          }
        ]
      },
      capabilityAudit: adminConsumerCapabilityAudit(
        ADMIN_NO_EXPLICIT_CONSUMER_CAPABILITIES,
        {},
      ),
      genuineExceptions: [],
      workflowClassification: "full_collection_adoption",
      generic: true,
      routes: ["/admin/projects/residential", "/admin/projects/commercial"],
      pageSourceFiles: [
        "src/app/admin/projects/residential/page.tsx",
        "src/app/admin/projects/commercial/page.tsx",
      ],
      presentationSourceFiles: [
        "src/app/admin/projects/ProjectsTableClient.tsx",
      ],
      sourceOwner:
        "src/lib/admin/projects/entity-list-adapter.ts#projectsEntityListAdapter",
      headerOwner: "AdminPageContextHeader",
      engineLabel: "PROJECTS CONTROL",
      headerState: "adopted",
      rowActionsState: "adopted",
      rowActionsOwner: "shared_admin_row_actions",
      semanticPresentation: {
        ...ADMIN_SHARED_SEMANTIC_PRESENTATION_DEFAULTS,
        governedStates: ["publication", "featured"],
        sourceFiles: [
          "src/app/admin/projects/projects-table/ReferenceProjectsTable.tsx",
        ],
        sourceObjectNames: ["row"],
        sourceFieldNames: ["publication_status", "featured"],
      },
      columnVisibility: "shared_optional_columns",
      // Route + client expose result pagination, not a top-level KPI card row.
      summaryCards: false,
      filtersOrToolbar: true,
      paginationState: "adopted",
      paginationOwner: "AdminTablePagination",
      queryMode: "server-page",
      dataRegistryEntities: ["projects"],
      navigationPrefetch: {
        intent: { state: "adopted" },
        adjacent: { state: "immediate_next" },
      },
      layoutOwner: "AdminEntityListPageLayout + AdminEntityListSurface",
      requiredAdoption: [],
      exceptionRationale: null,
      rationale:
        "Residential and Commercial are locked Project query configurations over the same shared collection, publication-aware read model, columns, and action declaration. Current route and client JSX expose no top-level KPI cards; summaryCards is corrected to false rather than inventing metrics or inferring their presence from collection result counts. Selection and Project bulk capabilities remain unadopted.",
    },
    {
      ...ADMIN_FULL_COLLECTION_SURFACE_DEFAULTS,
      id: "project-locations",
      visualPresentation: {
        moduleHeaders: [
          {
            sourceFile: "src/app/admin/projects/locations/ProjectLocationManagementPage.tsx",
            state: "required",
            semanticPresets: [
              "locations"
            ],
            icon: "required",
            artwork: "required"
          },
          {
            sourceFile: "src/app/admin/projects/locations/ProjectLocationsManagementClient.tsx",
            state: "required",
            semanticPresets: [
              "locations"
            ],
            icon: "required",
            artwork: "required"
          }
        ]
      },
      capabilityAudit: adminConsumerCapabilityAudit(
        ADMIN_SWITCH_MODAL_LISTBOX_CONSUMER_CAPABILITIES,
        {},
      ),
      workflowClassification: "full_collection_adoption",
      generic: true,
      routes: [
        "/admin/projects/locations/governorates",
        "/admin/projects/locations/cities",
        "/admin/projects/locations/districts",
        "/admin/projects/locations/sub-districts",
      ],
      pageSourceFiles: [
        "src/app/admin/projects/locations/governorates/page.tsx",
        "src/app/admin/projects/locations/cities/page.tsx",
        "src/app/admin/projects/locations/districts/page.tsx",
        "src/app/admin/projects/locations/sub-districts/page.tsx",
        "src/app/admin/projects/locations/ProjectLocationManagementPage.tsx",
      ],
      presentationSourceFiles: [
        "src/app/admin/projects/locations/ProjectLocationsManagementClient.tsx",
      ],
      sourceOwner:
        "src/lib/admin/projects/location-management-adapter.ts#projectLocationManagementResult",
      headerOwner: "AdminPageContextHeader",
      engineLabel: "PROJECT LOCATION DOMAIN",
      headerState: "adopted",
      rowActionsState: "adopted",
      rowActionsOwner: "shared_admin_row_actions",
      semanticPresentation: {
        ...ADMIN_SHARED_SEMANTIC_PRESENTATION_DEFAULTS,
        governedStates: ["enabled"],
        sourceFiles: [
          "src/app/admin/projects/locations/ProjectLocationsManagementClient.tsx",
        ],
        sourceObjectNames: ["row"],
        sourceFieldNames: ["is_active"],
      },
      columnVisibility: "shared_optional_columns",
      summaryCards: false,
      filtersOrToolbar: true,
      paginationState: "adopted",
      paginationOwner: "AdminTablePagination",
      queryMode: "server-page",
      dataRegistryEntities: [
        "project_locations_governorate",
        "project_locations_city",
        "project_locations_main_area",
        "project_locations_sub_area",
      ],
      navigationPrefetch: {
        intent: { state: "adopted" },
        adjacent: { state: "immediate_next" },
      },
      layoutOwner: "AdminEntityListPageLayout + AdminEntityListSurface",
      requiredAdoption: [],
      exceptionRationale: null,
      rationale:
        "Governorates, cities, districts, and sub-districts share one Location consumer that adopts the existing Collection/Data owners, optional-column persistence, shared sorting, Row Actions, and explicit no-bulk contract.",
    },
    {
      ...ADMIN_FULL_COLLECTION_SURFACE_DEFAULTS,
      id: "seo-redirects",
      visualPresentation: {
        moduleHeaders: [
          {
            sourceFile: "src/app/admin/seo/redirects/RedirectsClient.tsx",
            state: "required",
            semanticPresets: [
              "seo"
            ],
            icon: "required",
            artwork: "required"
          }
        ]
      },
      capabilityAudit: adminConsumerCapabilityAudit(
        ADMIN_MODAL_LISTBOX_CONSUMER_CAPABILITIES,
        {},
      ),
      workflowClassification: "full_collection_adoption",
      generic: true,
      routes: ["/admin/seo/redirects"],
      pageSourceFiles: ["src/app/admin/seo/redirects/page.tsx"],
      presentationSourceFiles: [
        "src/app/admin/seo/redirects/RedirectsClient.tsx",
      ],
      sourceOwner:
        "src/lib/admin/redirects/entity-list-adapter.ts#redirectsEntityListAdapter",
      headerOwner: "AdminPageContextHeader",
      engineLabel: "SEO REDIRECTS",
      headerState: "adopted",
      rowActionsState: "adopted",
      rowActionsOwner: "shared_admin_row_actions",
      semanticPresentation: {
        ...ADMIN_SHARED_SEMANTIC_PRESENTATION_DEFAULTS,
        governedStates: ["enabled"],
        sourceFiles: ["src/app/admin/seo/redirects/RedirectsClient.tsx"],
        sourceObjectNames: ["row"],
        sourceFieldNames: ["status"],
        explicitSurfaceContracts: [
          {
            state: "enabled",
            sourceFile: "src/app/admin/seo/redirects/RedirectsClient.tsx",
            component: "AdminStatusPill",
            surface: "dedicated_status_column",
            rationale:
              "The declared Redirect Status column remains a compact read contract; the shared capability still owns visibility action presentation and Information.",
          },
        ],
      },
      columnVisibility: "shared_optional_columns",
      summaryCards: false,
      filtersOrToolbar: true,
      paginationState: "adopted",
      paginationOwner: "AdminTablePagination",
      queryMode: "server-page",
      dataRegistryEntities: ["redirects"],
      navigationPrefetch: {
        intent: { state: "adopted" },
        adjacent: { state: "immediate_next" },
      },
      layoutOwner: "AdminEntityListPageLayout + AdminEntityListSurface",
      requiredAdoption: [],
      exceptionRationale: null,
      rationale:
        "Generic Redirect collection adopts shared placement and Row Actions; its compact domain schema intentionally exposes a fixed column set.",
    },
    {
      ...ADMIN_FIXED_SURFACE_DEFAULTS,
      id: "project-locations-hub",
      visualPresentation: {
        moduleHeaders: [
          {
            sourceFile: "src/app/admin/projects/locations/page.tsx",
            state: "required",
            semanticPresets: [
              "locations"
            ],
            icon: "required",
            artwork: "required"
          }
        ]
      },
      feedbackOwner: "not_applicable",
      capabilityAudit: adminConsumerCapabilityAudit(
        ADMIN_NO_EXPLICIT_CONSUMER_CAPABILITIES,
        { scrollbar: ADMIN_SCROLLBAR_OWNER_ADOPTION_DECISION },
      ),
      workflowClassification: "fixed_structure_not_paginated",
      generic: false,
      routes: ["/admin/projects/locations"],
      pageSourceFiles: ["src/app/admin/projects/locations/page.tsx"],
      presentationSourceFiles: ["src/app/admin/projects/locations/page.tsx"],
      sourceOwner:
        "src/lib/admin/projects/location-management-contract.ts#PROJECT_LOCATION_LEVEL_CONFIG",
      headerOwner: "AdminPageContextHeader",
      engineLabel: "PROJECT LOCATION DOMAIN",
      headerState: "adopted",
      rowActionsState: "read_only_no_row_commands",
      rowActionsOwner: "not_applicable",
      columnVisibility: "not_applicable",
      summaryCards: true,
      filtersOrToolbar: false,
      paginationState: "not_required",
      paginationOwner: "not_applicable",
      queryMode: "small-fixed",
      layoutOwner: "AdminPageExperience",
      requiredAdoption: [],
      exceptionRationale:
        "The hub is a fixed four-level Domain navigation catalog, not a growing record collection.",
      rationale:
        "The fixed hub links the four canonical Location levels without owning their collection or mutation lifecycles.",
    },
    {
      ...ADMIN_FIXED_SURFACE_DEFAULTS,
      id: "projects-hub",
      visualPresentation: {
        moduleHeaders: [
          {
            sourceFile: "src/app/admin/projects/page.tsx",
            state: "required",
            semanticPresets: [
              "projects"
            ],
            icon: "required",
            artwork: "required"
          }
        ]
      },
      feedbackOwner: "not_applicable",
      capabilityAudit: adminConsumerCapabilityAudit(
        ADMIN_NO_EXPLICIT_CONSUMER_CAPABILITIES,
        { scrollbar: ADMIN_SCROLLBAR_OWNER_ADOPTION_DECISION },
      ),
      workflowClassification: "fixed_structure_not_paginated",
      generic: false,
      routes: ["/admin/projects"],
      pageSourceFiles: ["src/app/admin/projects/page.tsx"],
      presentationSourceFiles: [
        "src/app/admin/projects/projects-table/ProjectsHubCard.tsx",
      ],
      sourceOwner: "src/lib/projects/queries.ts#countProjectsByType",
      headerOwner: "AdminPageContextHeader",
      engineLabel: "PROJECTS CONTROL",
      headerState: "adopted",
      rowActionsState: "read_only_no_row_commands",
      rowActionsOwner: "not_applicable",
      columnVisibility: "not_applicable",
      summaryCards: true,
      filtersOrToolbar: false,
      paginationState: "not_required",
      paginationOwner: "not_applicable",
      queryMode: "small-fixed",
      layoutOwner: "Projects hub composition",
      requiredAdoption: [],
      exceptionRationale:
        "Two fixed navigation cards form a chooser, not an entity collection lifecycle.",
      rationale:
        "The Project hub keeps the canonical collection header while its fixed chooser requires neither Row Actions nor pagination.",
    },
    {
      ...ADMIN_FIXED_SURFACE_DEFAULTS,
      id: "blocks-library-hub",
      visualPresentation: {
        moduleHeaders: [
          {
            sourceFile: "src/app/admin/pages-blocks/blocks/page.tsx",
            state: "required",
            semanticPresets: [
              "blocks"
            ],
            icon: "required",
            artwork: "required"
          }
        ]
      },
      feedbackOwner: "not_applicable",
      capabilityAudit: adminConsumerCapabilityAudit(
        ADMIN_NO_EXPLICIT_CONSUMER_CAPABILITIES,
        { scrollbar: ADMIN_SCROLLBAR_OWNER_ADOPTION_DECISION },
      ),
      workflowClassification: "fixed_structure_not_paginated",
      generic: false,
      routes: ["/admin/pages-blocks/blocks"],
      pageSourceFiles: ["src/app/admin/pages-blocks/blocks/page.tsx"],
      presentationSourceFiles: ["src/app/admin/pages-blocks/blocks/page.tsx"],
      sourceOwner: "src/app/admin/pages-blocks/blocks/page.tsx#modules",
      headerOwner: "AdminPageContextHeader",
      engineLabel: null,
      headerState: "adopted",
      rowActionsState: "not_applicable",
      rowActionsOwner: "not_applicable",
      columnVisibility: "not_applicable",
      summaryCards: true,
      filtersOrToolbar: false,
      paginationState: "not_required",
      paginationOwner: "not_applicable",
      queryMode: "small-fixed",
      layoutOwner: "Page Composition module catalog",
      requiredAdoption: [],
      exceptionRationale:
        "Fixed module-definition cards navigate into specialized builders; they are not an entity collection lifecycle.",
      rationale:
        "The Page Composition catalog remains a bounded navigation chooser, not a Collection or Form lifecycle. Its active cards derive membership and order from the existing REGISTERED_SLOT_MODULE_KINDS; typed local metadata supplies only copy and examples. All nine registered families are reachable, including the previously omitted Media Hub and Media Sidebar. Planned Gallery and FAQ remain non-links because no corresponding Page Module contract is registered; this is blocked activation pending a Product/domain decision, not an inferred retirement. Only Slider is intentionally deprecated by its existing catalog owner. The original Header/Card/status surfaces and native links remain unchanged; source readiness, actual navigation, functional proof and Owner approval are separate.",
    },
    {
      ...ADMIN_FIXED_SURFACE_DEFAULTS,
      id: "dashboard-recent-content",
      visualPresentation: {
        moduleHeaders: [
          {
            sourceFile: "src/components/admin/dashboard/AdminDashboardView.tsx",
            state: "required",
            semanticPresets: [
              "dashboard"
            ],
            icon: "required",
            artwork: "required"
          }
        ],
        metricCards: [
          {
            sourceFile: "src/components/admin/dashboard/AdminDashboardView.tsx",
            items: [
              {
                label: "المحتوى النشط",
                icon: "required",
                artwork: "content"
              },
              {
                label: "المحتوى المنشور",
                icon: "required",
                artwork: "published"
              },
              {
                label: "إجمالي المشاريع",
                icon: "required",
                artwork: "projects"
              },
              {
                label: "الصفحات",
                icon: "required",
                artwork: "pages"
              },
              {
                label: "الميديا المدارة",
                icon: "required",
                artwork: "media"
              },
              {
                label: "التصنيفات المنشورة",
                icon: "required",
                artwork: "taxonomy"
              }
            ]
          }
        ]
      },
      capabilityAudit: adminConsumerCapabilityAudit(
        {
          ...ADMIN_NO_EXPLICIT_CONSUMER_CAPABILITIES,
          media: {
            state: "not_applicable",
            rationale:
              "Dashboard thumbnails are read-only projections through the existing Media Catalog and PublicMediaImage renderer; this consumer does not expose the Media selection/upload capability.",
          },
        },
        {},
      ),
      feedbackOwner: "not_applicable",
      gridOwner: "AdminDataGrid",
      workflowClassification: "fixed_structure_not_paginated",
      generic: false,
      routes: ["/admin"],
      pageSourceFiles: ["src/app/admin/page.tsx"],
      presentationSourceFiles: [
        "src/components/admin/dashboard/AdminDashboardView.tsx",
      ],
      sourceOwner:
        "src/lib/admin/dashboard/load-admin-dashboard.ts#loadAdminDashboard",
      headerOwner: "AdminPageContextHeader",
      engineLabel: null,
      headerState: "adopted",
      rowActionsState: "adopted",
      rowActionsOwner: "shared_admin_row_actions",
      columnVisibility: "not_applicable",
      summaryCards: true,
      filtersOrToolbar: false,
      paginationState: "not_required",
      paginationOwner: "not_applicable",
      queryMode: "small-fixed",
      layoutOwner: "AdminDashboardView",
      requiredAdoption: [],
      exceptionRationale:
        "The Dashboard view exposes bounded edit navigation but is not a standalone collection lifecycle.",
      rationale:
        "Recent content and projects are bounded read-model snapshots; the recent-content table and edit/information actions adopt the shared Data Grid and Row Actions presentation owners. This Dashboard snapshot explicitly groups type, category, publication label, and update time below its wrapping title and uses the shared two-action width calculation. Optional topics.image/projects.image references use the existing Media Catalog availability projection and shared PublicMediaImage renderer, with a reserved decorative fallback and no per-row reads. Four-item content/activity excerpts link to the existing full lists; query limits and collection lifecycles remain unchanged. Cinematic Admin UI v1.0 and v1.1 refinements are registered as bounded opt-in presentation through the existing shared metric owners, including shared gold-border/hover motion, optional semantic artwork and scoped typography; the six KPI values remain projections of loadAdminDashboard and admin_dashboard_truth_v1, with no invented trend or comparison. Dashboard Module Header now inherits the official shared cinematic default, including its existing statistics artwork/icon and current action destinations. Historical actions-only adoption and the former default outer header remain historical evidence; current header/action presentation follows the same existing owners as other applicable modules. The inherited AdminShell System Header keeps its existing identity, permissions, and actions; reduced-motion, keyboard behavior and source proof do not grant Owner Functional/Visual Approval.",
    },
    {
      ...ADMIN_FULL_COLLECTION_SURFACE_DEFAULTS,
      id: "activity-log",
      visualPresentation: {
        moduleHeaders: [
          {
            sourceFile: "src/app/admin/activity-log/ActivityLogClient.tsx",
            state: "required",
            semanticPresets: [
              "activity"
            ],
            icon: "required",
            artwork: "required"
          }
        ]
      },
      capabilityAudit: adminConsumerCapabilityAudit(
        {
          ...ADMIN_NO_EXPLICIT_CONSUMER_CAPABILITIES,
          date_picker: ADMIN_DATE_PICKER_OWNER_ADOPTION_DECISION,
        },
        {
          feedback: {
            state: "not_applicable",
            rationale: "Immutable activity rows expose query/retry and local column preferences, without domain mutation or result publication. The canonical AdminEntityList query notice and preference error remain local to their existing owners.",
          },
        },
      ),
      feedbackOwner: "not_applicable",
      confirmationOwner: "not_applicable",
      workflowClassification: "full_collection_adoption",
      generic: true,
      routes: ["/admin/activity-log"],
      pageSourceFiles: ["src/app/admin/activity-log/page.tsx"],
      presentationSourceFiles: [
        "src/app/admin/activity-log/ActivityLogClient.tsx",
      ],
      sourceOwner:
        "src/lib/admin/audit/entity-list-adapter.ts#activityLogEntityListAdapter",
      headerOwner: "AdminPageContextHeader",
      engineLabel: "ACTIVITY LOG",
      headerState: "adopted",
      rowActionsState: "read_only_no_row_commands",
      rowActionsOwner: "not_applicable",
      columnVisibility: "shared_optional_columns",
      summaryCards: false,
      filtersOrToolbar: true,
      paginationState: "adopted",
      paginationOwner: "AdminTablePagination",
      queryMode: "server-page",
      dataRegistryEntities: ["activity_log"],
      navigationPrefetch: {
        intent: { state: "adopted" },
        adjacent: { state: "immediate_next" },
      },
      layoutOwner: "AdminEntityListPageLayout + AdminEntityListSurface",
      requiredAdoption: [],
      exceptionRationale: null,
      rationale:
        "Immutable audit rows have no commands, while query state and pagination use the existing Collection and Data owners. A10 proves real authenticated actor/entity/date filtering, next/previous pagination and reload in docs/reports/A10_CONTENT_PROOF.md; no write or confirmation command is added.",
    },
    {
      ...ADMIN_FULL_COLLECTION_SURFACE_DEFAULTS,
      id: "media-library",
      visualPresentation: {
        moduleHeaders: [
          {
            sourceFile: "src/app/admin/media-library/page.tsx",
            state: "required",
            semanticPresets: [
              "media"
            ],
            icon: "required",
            artwork: "required"
          }
        ]
      },
      capabilityAudit: adminConsumerCapabilityAudit(
        ADMIN_MEDIA_CONSUMER_CAPABILITIES,
        { scrollbar: ADMIN_SCROLLBAR_OWNER_ADOPTION_DECISION },
      ),
      collectionAdoption: "not_applicable",
      gridOwner: "MediaCatalog",
      genuineExceptions: [
        "Folder, upload, usage, picker, and safe-delete presentation remains the specialized Media Catalog rather than a tabular EntityList.",
      ],
      workflowClassification:
        "specialized_data_owner_shared_collection_presentation",
      generic: false,
      routes: ["/admin/media-library"],
      pageSourceFiles: ["src/app/admin/media-library/page.tsx"],
      presentationSourceFiles: [
        "src/components/admin/media/MediaLibraryCore.tsx",
      ],
      sourceOwner:
        "src/components/admin/media/MediaLibraryCore.tsx + src/app/api/admin/media-library/route.ts",
      headerOwner: "AdminPageContextHeader",
      engineLabel: null,
      headerState: "adopted",
      rowActionsState: "not_applicable",
      rowActionsOwner: "specialized_surface",
      columnVisibility: "not_applicable",
      summaryCards: true,
      filtersOrToolbar: true,
      paginationState: "adopted",
      paginationOwner: "AdminTablePagination",
      queryMode: "specialized",
      layoutOwner: "Media Library catalog",
      requiredAdoption: [],
      exceptionRationale:
        "Folder, upload, usage, and safe-delete data remain with Media Catalog while shared Page, Pagination, Feedback, Confirmation, and Scrollbar owners provide presentation.",
      rationale:
        "Folder, upload, usage, recovery, and safe-delete catalog lifecycle is materially different from a tabular entity collection.",
    },
    {
      ...ADMIN_PAGE_SYSTEM_SURFACE_DEFAULTS,
      id: "media-recovery-queue",
      visualPresentation: {
        metricCards: [{
          sourceFile: "src/app/admin/settings/media/MediaRecoveryCenter.tsx",
          items: [
            { label: "عمليات حذف متوقفة", icon: "required", artwork: "unpublished" },
            { label: "أصول مفقودة أو غير مؤكدة", icon: "required", artwork: "media" },
            { label: "عمليات حفظ غير محلولة", icon: "required", artwork: "content" },
          ],
        }],
        moduleHeaders: [
          {
            sourceFile: "src/app/admin/settings/media/page.tsx",
            state: "required",
            semanticPresets: [
              "media"
            ],
            icon: "required",
            artwork: "required"
          }
        ]
      },
      capabilityAudit: adminConsumerCapabilityAudit(
        ADMIN_SWITCH_CONSUMER_CAPABILITIES,
        {
          scrollbar: ADMIN_SCROLLBAR_OWNER_ADOPTION_DECISION,
          busy_state: ADMIN_BUSY_STATE_OWNER_ADOPTION_DECISION,
        },
      ),
      workflowClassification: "page_system_only",
      generic: false,
      routes: ["/admin/settings/media"],
      pageSourceFiles: ["src/app/admin/settings/media/page.tsx"],
      presentationSourceFiles: [
        "src/app/admin/settings/media/MediaRecoveryCenter.tsx",
      ],
      sourceOwner:
        "src/lib/admin/media-catalog/recovery.ts#listMediaRecoveryQueue+executeMediaRecoveryAction",
      headerOwner: "AdminPageContextHeader",
      engineLabel: null,
      headerState: "adopted",
      rowActionsState: "not_applicable",
      rowActionsOwner: "specialized_surface",
      columnVisibility: "not_applicable",
      summaryCards: true,
      filtersOrToolbar: false,
      paginationState: "not_required",
      paginationOwner: "not_applicable",
      queryMode: "specialized",
      layoutOwner: "Media Settings recovery queue",
      requiredAdoption: [],
      exceptionRationale:
        "Recovery commands operate on guarded Storage and coordination states through the existing Media Catalog recovery owner, not a generic entity-row lifecycle.",
      rationale:
        "The bounded recovery queue retains its specialized confirmation, audit, verification, and fail-closed command lifecycle.",
    },
    {
      ...ADMIN_PAGE_SYSTEM_SURFACE_DEFAULTS,
      id: "construction-updates-hub",
      visualPresentation: {
        moduleHeaders: [
          {
            sourceFile: "src/app/admin/projects/construction-updates/page.tsx",
            state: "required",
            semanticPresets: [
              "construction"
            ],
            icon: "required",
            artwork: "required"
          }
        ],
        metricCards: [
          {
            sourceFile: "src/app/admin/projects/construction-updates/page.tsx",
            items: [
              {
                label: "المشروعات المتاحة",
                icon: "required",
                artwork: "projects"
              },
              {
                label: "مراحل المتابعة",
                icon: "required",
                artwork: "series"
              },
              {
                label: "التحديثات التاريخية",
                icon: "required",
                artwork: "content"
              }
            ]
          }
        ]
      },
      feedbackOwner: "not_applicable",
      confirmationOwner: "not_applicable",
      capabilityAudit: adminConsumerCapabilityAudit(
        ADMIN_NO_EXPLICIT_CONSUMER_CAPABILITIES,
        { scrollbar: ADMIN_SCROLLBAR_OWNER_ADOPTION_DECISION },
      ),
      workflowClassification: "page_system_only",
      generic: false,
      routes: ["/admin/projects/construction-updates"],
      pageSourceFiles: ["src/app/admin/projects/construction-updates/page.tsx"],
      presentationSourceFiles: [
        "src/app/admin/projects/construction-updates/page.tsx",
      ],
      sourceOwner:
        "src/lib/admin/projects/tracking-hub.ts#loadProjectTrackingHub",
      headerOwner: "AdminPageContextHeader",
      engineLabel: null,
      headerState: "adopted",
      rowActionsState: "read_only_no_row_commands",
      rowActionsOwner: "not_applicable",
      columnVisibility: "not_applicable",
      summaryCards: true,
      filtersOrToolbar: false,
      paginationState: "not_required",
      paginationOwner: "not_applicable",
      queryMode: "specialized",
      layoutOwner:
        "AdminPageExperience with shared navigation and summary presentation",
      requiredAdoption: [],
      exceptionRationale:
        "This is a dynamic project-selection and aggregate-summary hub, not a record Collection and not a fixed structural catalog.",
      rationale:
        "The project tracking destination hub composes the existing shared Page Experience and presentation owners without claiming Collection adoption. Its three existing static summary metrics inherit the canonical Metric Card/Grid official default; they do not become clickable or add collection capabilities. This KPI presentation adoption does not create a Project selection or bulk domain contract.",
    },
    {
      ...ADMIN_FULL_COLLECTION_SURFACE_DEFAULTS,
      id: "project-construction-tracking",
      visualPresentation: {
        moduleHeaders: [
          {
            sourceFile: "src/components/admin/projects/tracking/TrackingCollections.tsx",
            state: "required",
            semanticPresets: [
              "construction"
            ],
            icon: "required",
            artwork: "required"
          },
          {
            sourceFile: "src/components/admin/projects/tracking/TrackingSchemaUnavailable.tsx",
            state: "required",
            semanticPresets: [
              "construction"
            ],
            icon: "required",
            artwork: "required"
          }
        ]
      },
      capabilityAudit: adminConsumerCapabilityAudit(
        {
          ...ADMIN_SWITCH_MODAL_MEDIA_LISTBOX_CONSUMER_CAPABILITIES,
          date_picker: ADMIN_DATE_PICKER_OWNER_ADOPTION_DECISION,
        },
        {
          visibility: {
            state: "adopted",
            rationale:
              "Stage, Item, and Update visibility commands use the shared Row Actions Eye presentation.",
          },
        },
      ),
      workflowClassification: "full_collection_adoption",
      generic: true,
      routes: [
        "/admin/projects/[id]/tracking",
        "/admin/projects/[id]/tracking/stages/[stageId]",
        "/admin/projects/[id]/tracking/items/[itemId]",
      ],
      pageSourceFiles: [
        "src/app/admin/projects/[id]/tracking/page.tsx",
        "src/app/admin/projects/[id]/tracking/stages/[stageId]/page.tsx",
        "src/app/admin/projects/[id]/tracking/items/[itemId]/page.tsx",
      ],
      presentationSourceFiles: [
        "src/components/admin/projects/tracking/TrackingCollections.tsx",
      ],
      sourceOwner:
        "src/lib/admin/projects/tracking-adapter.ts#trackingStagesEntityListAdapter+trackingItemsEntityListAdapter+trackingUpdatesEntityListAdapter",
      headerOwner: "AdminPageContextHeader",
      engineLabel: "PROJECT TRACKING DOMAIN",
      headerState: "adopted",
      rowActionsState: "adopted",
      rowActionsOwner: "shared_admin_row_actions",
      semanticPresentation: {
        ...ADMIN_SHARED_SEMANTIC_PRESENTATION_DEFAULTS,
        governedStates: ["progress"],
        sourceFiles: [
          "src/components/admin/projects/tracking/TrackingCollections.tsx",
        ],
        sourceObjectNames: ["row"],
        sourceFieldNames: ["status", "derived_status"],
        explicitSurfaceContracts: [
          {
            state: "progress",
            sourceFile:
              "src/components/admin/projects/tracking/TrackingCollections.tsx",
            component: "AdminStatusPill",
            surface: "dedicated_status_column",
            rationale:
              "Stage-derived and Item-owned progress are explicit read columns; no percentage or parallel mutation owner is introduced.",
          },
        ],
      },
      columnVisibility: "shared_optional_columns",
      summaryCards: true,
      filtersOrToolbar: true,
      paginationState: "adopted",
      paginationOwner: "AdminTablePagination",
      queryMode: "server-page",
      dataRegistryEntities: [
        "project_tracking_stages",
        "project_tracking_items",
        "project_tracking_updates",
      ],
      navigationPrefetch: {
        intent: { state: "adopted" },
        adjacent: { state: "immediate_next" },
      },
      reorderOwner: "domain_owned_atomic_reorder",
      layoutOwner: "AdminEntityListPageLayout + AdminEntityListSurface",
      consumerAdoptionEvidence: [
        {
          id: "project-tracking-stages",
          route: "/admin/projects/[id]/tracking",
          pageSourceFile: "src/app/admin/projects/[id]/tracking/page.tsx",
          presentationOwner:
            "src/components/admin/projects/tracking/TrackingCollections.tsx",
          applicability: adminConsumerCapabilityAudit(
            {
              ...ADMIN_SWITCH_MODAL_LISTBOX_CONSUMER_CAPABILITIES,
              media: {
                state: "not_applicable",
                rationale: "This exact child collection mounts only its scalar Tracking Profile/Stage Forms. Gallery and video belong to TrackingUpdateFormModal on the separate Updates route; no Update Media proof is inherited.",
              },
              date_picker: ADMIN_DATE_PICKER_OWNER_ADOPTION_DECISION,
            },
            {
              visibility: {
                state: "adopted",
                rationale: "Stage visibility adopts Shared Admin Row Actions.",
              },
            },
          ),
          contracts: ADMIN_TRACKING_CONSUMER_CONTRACTS,
          executableBindings: [
            {
              sourceFile:
                "src/components/admin/projects/tracking/TrackingCollections.tsx",
              exportNames: ["TrackingStagesCollection"],
            },
            ...ADMIN_TRACKING_COLLECTION_EXECUTABLE_BINDINGS,
          ],
          dataRegistryEntities: ["project_tracking_stages"],
          genuineExceptions: [],
          requiredAdoption: [],
        },
        {
          id: "project-tracking-items",
          route: "/admin/projects/[id]/tracking/stages/[stageId]",
          pageSourceFile:
            "src/app/admin/projects/[id]/tracking/stages/[stageId]/page.tsx",
          presentationOwner:
            "src/components/admin/projects/tracking/TrackingCollections.tsx",
          applicability: adminConsumerCapabilityAudit(
            {
              ...ADMIN_SWITCH_MODAL_LISTBOX_CONSUMER_CAPABILITIES,
              media: {
                state: "not_applicable",
                rationale: "This exact child collection mounts only its scalar Tracking Item Forms. Gallery and video belong to TrackingUpdateFormModal on the separate Updates route; no Update Media proof is inherited.",
              },
              date_picker: ADMIN_DATE_PICKER_OWNER_ADOPTION_DECISION,
            },
            {
              visibility: {
                state: "adopted",
                rationale: "Item visibility adopts Shared Admin Row Actions. Copy/Move adopts AdminEntityList page selection, shared bulk confirmation/Listbox, and Instant Mutation command recovery.",
              },
            },
          ),
          contracts: { ...ADMIN_TRACKING_CONSUMER_CONTRACTS, bulk: "adopted", selection: "adopted" },
          executableBindings: [
            {
              sourceFile:
                "src/components/admin/projects/tracking/TrackingCollections.tsx",
              exportNames: ["TrackingItemsCollection"],
            },
            ...ADMIN_TRACKING_COLLECTION_EXECUTABLE_BINDINGS,
          ],
          dataRegistryEntities: ["project_tracking_items"],
          genuineExceptions: [],
          requiredAdoption: [],
        },
        {
          id: "project-tracking-updates",
          route: "/admin/projects/[id]/tracking/items/[itemId]",
          pageSourceFile:
            "src/app/admin/projects/[id]/tracking/items/[itemId]/page.tsx",
          presentationOwner:
            "src/components/admin/projects/tracking/TrackingCollections.tsx",
          applicability: adminConsumerCapabilityAudit(
            {
              ...ADMIN_SWITCH_MODAL_MEDIA_LISTBOX_CONSUMER_CAPABILITIES,
              listbox: {
                state: "not_applicable",
                rationale:
                  "The Updates page mounts TrackingUpdateFormModal without a Listbox; collection bulk and selection are not required and enableSelection is false. Stage/Item selectors are separate mounted routes.",
              },
              date_picker: ADMIN_DATE_PICKER_OWNER_ADOPTION_DECISION,
            },
            {
              visibility: {
                state: "adopted",
                rationale:
                  "Update publication visibility adopts Shared Admin Row Actions.",
              },
            },
          ),
          contracts: ADMIN_TRACKING_CONSUMER_CONTRACTS,
          executableBindings: [
            {
              sourceFile:
                "src/components/admin/projects/tracking/TrackingCollections.tsx",
              exportNames: ["TrackingUpdatesCollection"],
            },
            ...ADMIN_TRACKING_COLLECTION_EXECUTABLE_BINDINGS,
          ],
          dataRegistryEntities: ["project_tracking_updates"],
          genuineExceptions: [],
          requiredAdoption: [],
        },
      ],
      requiredAdoption: [],
      exceptionRationale: null,
      rationale:
        "The Project-scoped Stage, Item, and Update hierarchy exposes one shared Collection/Data owner per route while profile facts remain a singleton Form Runtime adopter and Media associations retain the existing Media Catalog coordination owner.",
    },
    {
      ...ADMIN_FULL_COLLECTION_SURFACE_DEFAULTS,
      id: "block-template-libraries",
      visualPresentation: {
        moduleHeaders: [
          {
            sourceFile: "src/app/admin/pages-blocks/blocks/BlockTemplateSummaryListClient.tsx",
            state: "required",
            semanticPresets: [
              "media"
            ],
            icon: "required",
            artwork: "required"
          },
          {
            sourceFile: "src/app/admin/pages-blocks/blocks/content/ContentBlocksTableClient.tsx",
            state: "required",
            semanticPresets: [
              "blocks"
            ],
            icon: "required",
            artwork: "required"
          },
          {
            sourceFile: "src/app/admin/pages-blocks/blocks/hero/HeroManagerClient.tsx",
            state: "required",
            semanticPresets: [
              "blocks"
            ],
            icon: "required",
            artwork: "required"
          },
          {
            sourceFile: "src/components/admin/page-blocks/BlockModuleManagerClient.tsx",
            state: "required",
            semanticPresets: [
              "navigation",
              "blocks"
            ],
            icon: "required",
            artwork: "required"
          }
        ]
      },
      capabilityAudit: adminConsumerCapabilityAudit(
        ADMIN_SWITCH_MODAL_LISTBOX_CONSUMER_CAPABILITIES,
        {},
      ),
      gridOwner: "AdminDataGrid",
      workflowClassification:
        "specialized_data_owner_shared_collection_presentation",
      generic: false,
      routes: [
        "/admin/pages-blocks/blocks/content",
        "/admin/pages-blocks/blocks/hero",
        "/admin/pages-blocks/blocks/breadcrumb",
        "/admin/pages-blocks/blocks/cards",
        "/admin/pages-blocks/blocks/cta",
        "/admin/pages-blocks/blocks/feed",
        "/admin/pages-blocks/blocks/featured",
        "/admin/pages-blocks/blocks/media-hub",
        "/admin/pages-blocks/blocks/media-sidebar",
      ],
      pageSourceFiles: [
        "src/app/admin/pages-blocks/blocks/content/page.tsx",
        "src/app/admin/pages-blocks/blocks/hero/page.tsx",
        "src/app/admin/pages-blocks/blocks/breadcrumb/page.tsx",
        "src/app/admin/pages-blocks/blocks/cards/page.tsx",
        "src/app/admin/pages-blocks/blocks/cta/page.tsx",
        "src/app/admin/pages-blocks/blocks/feed/page.tsx",
        "src/app/admin/pages-blocks/blocks/featured/page.tsx",
        "src/app/admin/pages-blocks/blocks/media-hub/page.tsx",
        "src/app/admin/pages-blocks/blocks/media-sidebar/page.tsx",
      ],
      presentationSourceFiles: [
        "src/app/admin/pages-blocks/blocks/content/ContentBlocksTableClient.tsx",
        "src/app/admin/pages-blocks/blocks/hero/HeroManagerClient.tsx",
        "src/components/admin/page-blocks/BlockModuleManagerClient.tsx",
        "src/app/admin/pages-blocks/blocks/BlockTemplateSummaryListClient.tsx",
      ],
      sourceOwner: "Page Composition template list loaders and domain actions",
      headerOwner: "AdminPageContextHeader",
      engineLabel: null,
      headerState: "adopted",
      rowActionsState: "adopted",
      rowActionsOwner: "shared_admin_row_actions",
      columnVisibility: "shared_optional_columns",
      summaryCards: false,
      filtersOrToolbar: true,
      paginationState: "adopted",
      paginationOwner: "AdminTablePagination",
      queryMode: "bounded-client",
      layoutOwner: "AdminPageExperience + AdminDataGrid Contract",
      consumerAdoptionEvidence: [
        {
          id: "content-template-library",
          route: "/admin/pages-blocks/blocks/content",
          pageSourceFile: "src/app/admin/pages-blocks/blocks/content/page.tsx",
          presentationOwner:
            "src/app/admin/pages-blocks/blocks/content/ContentBlocksTableClient.tsx",
          applicability: adminConsumerCapabilityAudit(
            ADMIN_SWITCH_MODAL_LISTBOX_CONSUMER_CAPABILITIES,
            {},
          ),
          contracts: ADMIN_BLOCK_TEMPLATE_LIBRARY_CONTRACTS,
          executableBindings: [
            ...ADMIN_BLOCK_TEMPLATE_LIBRARY_EXECUTABLE_BINDINGS,
            { sourceFile: "src/lib/admin/interaction-system/entity-preview-capability.ts", exportNames: ["resolveAdminEntityPreviewActions"] },
          ],
          dataRegistryEntities: [],
          genuineExceptions: [],
          requiredAdoption: [],
        },
        {
          id: "hero-template-library",
          route: "/admin/pages-blocks/blocks/hero",
          pageSourceFile: "src/app/admin/pages-blocks/blocks/hero/page.tsx",
          presentationOwner:
            "src/app/admin/pages-blocks/blocks/hero/HeroManagerClient.tsx",
          applicability: adminConsumerCapabilityAudit(
            ADMIN_SWITCH_MODAL_LISTBOX_CONSUMER_CAPABILITIES,
            {
              media: {
                state: "adopted",
                rationale: "The Hero create modal reuses HeroCtaFields, whose manual link branch delegates to AdminLinkField and its canonical Media owner. This records the reachable shared dependency; projects-hub selects project-domain and mounts neither a manual link nor a Media picker. The library table itself gains no Media action, and rendered branch applicability is verified separately.",
              },
            },
          ),
          contracts: ADMIN_BLOCK_TEMPLATE_LIBRARY_CONTRACTS,
          executableBindings: [
            ...ADMIN_BLOCK_TEMPLATE_LIBRARY_EXECUTABLE_BINDINGS,
            { sourceFile: "src/app/admin/pages-blocks/blocks/hero/actions.ts", exportNames: ["getHeroTemplateRows"] },
            { sourceFile: "src/lib/load-hero-section.ts", exportNames: ["getHeroSectionState"] },
            { sourceFile: "src/lib/admin/interaction-system/entity-preview-capability.ts", exportNames: ["resolveAdminEntityPreviewActions"] },
          ],
          dataRegistryEntities: [],
          genuineExceptions: [],
          requiredAdoption: [],
        },
        ...(["breadcrumb", "cards", "cta", "feed", "featured"] as const).map(
          (moduleKind) => ({
            id: `${moduleKind}-template-library`,
            route: `/admin/pages-blocks/blocks/${moduleKind}`,
            pageSourceFile: `src/app/admin/pages-blocks/blocks/${moduleKind}/page.tsx`,
            presentationOwner:
              "src/components/admin/page-blocks/BlockModuleManagerClient.tsx",
            applicability: adminConsumerCapabilityAudit(
              ADMIN_SWITCH_MODAL_LISTBOX_CONSUMER_CAPABILITIES,
              {},
            ),
            contracts: ADMIN_BLOCK_TEMPLATE_LIBRARY_CONTRACTS,
            executableBindings: [
              ...ADMIN_BLOCK_TEMPLATE_LIBRARY_EXECUTABLE_BINDINGS,
              ...((moduleKind === "featured" || moduleKind === "feed" || moduleKind === "breadcrumb") ? [{
                sourceFile: "src/lib/admin/interaction-system/entity-preview-capability.ts",
                exportNames: ["resolveAdminEntityPreviewActions"],
              }] : []),
            ],
            dataRegistryEntities: [],
            genuineExceptions: [],
            requiredAdoption: [],
          }),
        ),
        ...(["media-hub", "media-sidebar"] as const).map((moduleKind) => ({
          id: `${moduleKind}-template-library`,
          route: `/admin/pages-blocks/blocks/${moduleKind}`,
          pageSourceFile: `src/app/admin/pages-blocks/blocks/${moduleKind}/page.tsx`,
          presentationOwner:
            "src/app/admin/pages-blocks/blocks/BlockTemplateSummaryListClient.tsx",
          applicability: adminConsumerCapabilityAudit(
            ADMIN_SWITCH_CONSUMER_CAPABILITIES,
            {
              confirmation: {
                state: "not_applicable",
                rationale: "The current Media summary consumers declare no confirmation intent: visibility and bulk publication are immediate, and duplicate/archive/delete are hidden. Canonical RowActions and Bulk owners retain their internal confirmation infrastructure, which is outside this consumer-owned boundary.",
              },
            },
          ),
          contracts: ADMIN_BLOCK_TEMPLATE_LIBRARY_CONTRACTS,
          executableBindings: [
            ...ADMIN_BLOCK_TEMPLATE_LIBRARY_EXECUTABLE_BINDINGS,
            { sourceFile: "src/lib/admin/interaction-system/entity-preview-capability.ts", exportNames: ["resolveAdminEntityPreviewActions"] },
          ],
          dataRegistryEntities: [],
          genuineExceptions: [
            "Create, duplicate, and delete are not supported by the current Media module domain action contract.",
          ],
          requiredAdoption: [],
        })),
      ],
      genuineExceptions: [],
      requiredAdoption: [],
      exceptionRationale:
        "Each template-library consumer proves search, filtering, sorting, selection, publication bulk actions, optional columns, pagination, Row Actions, and shared Runtime adoption independently. Unsupported Media lifecycle commands remain explicit at their two consumers.",
      rationale:
        "Every registry-derived template library uses bounded-client query contracts, while per-consumer evidence prevents one grouped surface from hiding adoption drift between distinct presentation adapters. The final Owner Review corrects fixed-track presentation at the four existing adapters: both Header and Rows select the canonical horizontalScroll port inside AdminDataGrid's existing accessible scroll container. The subsequent Cards access correction makes that existing opt-in fill the viewport while retaining the declared column minima, removing max-content fractional-track inflation without shrinking tracks, hiding columns or replacing sticky actions; omitted consumers and native semantic tables keep their existing sizing. The Pages-reference Header correction removes conflicting body padding from the canonical Header cell token, so existing Grid and native-table headers share 12px block padding without changing typography, native structure or body defaults. Hero and Cards, followed by the separately requested CTA, Featured, Content and Feed Library adoptions, explicitly use the existing text-only primary Header inset and logical-start sort alignment; Breadcrumb retains its primary-cell ports. Content adopts the existing joined TableRegion and TableFrame toolbar slot around its original DataGrid while Feedback and Pagination retain their outer ownership. Featured and Feed project the existing public Preview capability from each canonical template/assignment/page read: the joined visible assignment supplies a published page route, and resolveAdminEntityPreviewActions at the page and shared Manager boundaries allows the public action only when the page and template are published. The subsequent Hub readiness audit brings Content, Breadcrumb, Media Hub and Media Sidebar onto that same visible-assignment/published-page projection through their existing Library read adapters. Content refresh/readback selects and maps the joined preview data too, preventing a local list refresh from dropping the destination. The Summary and Content clients apply the same template publication policy as the generic Manager; Media lifecycle restrictions remain unchanged. Hero separately removes its local active-path/fallback-to-any selector: its existing getHeroTemplateRows read/readback adapter gathers published page candidates from active page assignments, then delegates the actual visible winning template to the unchanged public getHeroSectionState owner before applying canonical page and template Preview safety. ID/path precedence, assignment priority and Hero visibility remain at that owner. Candidate pages are deduplicated; up to two candidate-page queries and owner reads with concurrency four add bounded request work, not a new cache or persistence layer. Read errors remain visible, and the existing new-tab/noreferrer behavior is preserved. A representative Project Detail route remains unsupported because its specialized domain context is absent from this Library contract. No editor Preview, new route or assignment write is introduced. Their Create modals independently adopt the existing compact input/Listbox ports while retaining their current native fields and domain defaults; Feed includes all five name, slug, feed_type, widget_title and limit controls, with unchanged hidden status/style_preset, bounds and required fields. Columns, query/sort/pagination, visibility preferences, selection, action capabilities and empty states retain their current owners. Shared component reachability alone does not establish responsive geometry, functional parity or Owner visual approval; those remain separately scoped evidence.",
    },
    {
      ...ADMIN_FULL_COLLECTION_SURFACE_DEFAULTS,
      id: "menus-list",
      visualPresentation: {
        moduleHeaders: [
          {
            sourceFile: "src/app/admin/pages-blocks/menus/MenusTableClient.tsx",
            state: "required",
            semanticPresets: [
              "navigation"
            ],
            icon: "required",
            artwork: "required"
          }
        ]
      },
      capabilityAudit: adminConsumerCapabilityAudit(
        ADMIN_SWITCH_MODAL_LISTBOX_CONSUMER_CAPABILITIES,
        {},
      ),
      gridOwner: "AdminDataGrid",
      workflowClassification:
        "specialized_data_owner_shared_collection_presentation",
      generic: false,
      routes: ["/admin/pages-blocks/menus"],
      pageSourceFiles: ["src/app/admin/pages-blocks/menus/page.tsx"],
      presentationSourceFiles: [
        "src/app/admin/pages-blocks/menus/MenusTableClient.tsx",
      ],
      sourceOwner: "Menu list loader and menu domain actions",
      headerOwner: "AdminPageContextHeader",
      engineLabel: null,
      headerState: "adopted",
      rowActionsState: "adopted",
      rowActionsOwner: "shared_admin_row_actions",
      semanticPresentation: {
        ...ADMIN_SHARED_SEMANTIC_PRESENTATION_DEFAULTS,
        governedStates: ["visibility"],
        sourceFiles: ["src/app/admin/pages-blocks/menus/MenusTableClient.tsx"],
        sourceObjectNames: ["menu"],
        sourceFieldNames: ["is_active"],
        explicitSurfaceContracts: [
          {
            state: "visibility",
            sourceFile: "src/app/admin/pages-blocks/menus/MenusTableClient.tsx",
            component: "AdminStatusPill",
            surface: "dedicated_status_column",
            rationale:
              "The declared menu Status column is an explicit list-reading contract; Shared Row Actions remains the mutation and Information presentation owner.",
          },
        ],
      },
      columnVisibility: "shared_optional_columns",
      summaryCards: false,
      filtersOrToolbar: true,
      paginationState: "adopted",
      paginationOwner: "AdminTablePagination",
      queryMode: "bounded-client",
      layoutOwner: "AdminPageExperience + AdminDataGrid Contract",
      requiredAdoption: [],
      exceptionRationale: null,
      rationale:
        "The menu records declare one bounded-client query contract owned by shared Collection. Batch delete adopts the existing Menu owner's delete_menus transaction and post-commit Media/cache warning contract. Actual Auth/Action/PostgreSQL rollback/retry is scoped in SHARED_CORRECTIONS_PROOF.md; other Menu commands retain their evidence boundaries.",
    },
    {
      ...ADMIN_PAGE_SYSTEM_SURFACE_DEFAULTS,
      id: "menu-editor-shell",
      visualPresentation: {
        moduleHeaders: [
          {
            sourceFile: "src/app/admin/pages-blocks/menus/[id]/page.tsx",
            state: "required",
            semanticPresets: [
              "navigation"
            ],
            icon: "required",
            artwork: "required"
          }
        ]
      },
      capabilityAudit: adminConsumerCapabilityAudit(
        ADMIN_SWITCH_MODAL_MEDIA_LISTBOX_CONSUMER_CAPABILITIES,
        {
          collection: adoptedThroughExecutableDescendant("collection"),
          table: adoptedThroughExecutableDescendant("table"),
          pagination: adoptedThroughExecutableDescendant("pagination"),
          column_visibility: adoptedThroughExecutableDescendant(
            "column_visibility",
          ),
          row_actions: adoptedThroughExecutableDescendant("row_actions"),
          visibility: adoptedThroughExecutableDescendant("visibility"),
          busy_state: adoptedThroughExecutableDescendant("busy_state"),
        },
      ),
      workflowClassification: "page_system_only",
      generic: false,
      routes: ["/admin/pages-blocks/menus/[id]"],
      pageSourceFiles: ["src/app/admin/pages-blocks/menus/[id]/page.tsx"],
      presentationSourceFiles: [
        "src/app/admin/pages-blocks/menus/MenuBuilderClient.tsx",
      ],
      sourceOwner: "Hierarchical Menu Builder aggregate",
      headerOwner: "AdminPageContextHeader",
      engineLabel: null,
      headerState: "adopted",
      rowActionsState: "not_applicable",
      rowActionsOwner: "not_applicable",
      columnVisibility: "not_applicable",
      summaryCards: false,
      filtersOrToolbar: true,
      paginationState: "not_required",
      paginationOwner: "not_applicable",
      queryMode: "specialized",
      layoutOwner: "AdminShell + AdminPageExperience",
      requiredAdoption: [],
      exceptionRationale: null,
      rationale:
        "The builder workflow remains specialized while its executable route aggregate adopts the nested Menu Items collection owners; the nested surface remains inventoried independently.",
    },
    {
      ...ADMIN_FULL_COLLECTION_SURFACE_DEFAULTS,
      reorderOwner: "domain_owned_atomic_reorder",
      genuineExceptions: [],
      id: "menu-items",
      capabilityAudit: adminConsumerCapabilityAudit(
        ADMIN_SWITCH_MODAL_MEDIA_LISTBOX_CONSUMER_CAPABILITIES,
        {},
      ),
      gridOwner: "AdminDataGrid",
      workflowClassification:
        "specialized_data_owner_shared_collection_presentation",
      generic: false,
      routes: ["/admin/pages-blocks/menus/[id]"],
      pageSourceFiles: ["src/app/admin/pages-blocks/menus/[id]/page.tsx"],
      presentationSourceFiles: [
        "src/app/admin/pages-blocks/menus/MenuItemsTableClient.tsx",
      ],
      sourceOwner: "Hierarchical Menu Item loader and domain actions",
      headerOwner: "AdminPageContextHeader",
      engineLabel: null,
      headerState: "adopted",
      rowActionsState: "adopted",
      rowActionsOwner: "shared_admin_row_actions",
      semanticPresentation: {
        ...ADMIN_SHARED_SEMANTIC_PRESENTATION_DEFAULTS,
        governedStates: ["visibility"],
        sourceFiles: [
          "src/app/admin/pages-blocks/menus/MenuItemsTableClient.tsx",
        ],
        sourceObjectNames: ["item"],
        sourceFieldNames: ["is_visible"],
        explicitSurfaceContracts: [],
      },
      columnVisibility: "shared_optional_columns",
      summaryCards: false,
      filtersOrToolbar: true,
      paginationState: "adopted",
      paginationOwner: "AdminTablePagination",
      queryMode: "bounded-client",
      layoutOwner: "AdminDataGrid Contract",
      requiredAdoption: [],
      exceptionRationale: null,
      rationale:
        "Nested items delegate query normalization, filtering, membership, URL history, and pagination to the shared bounded-client Collection owner; the Menu domain owns one hierarchy-aware atomic reorder mutation.",
    },
    {
      ...ADMIN_PAGE_SYSTEM_SURFACE_DEFAULTS,
      id: "page-composition-shell",
      visualPresentation: {
        moduleHeaders: [
          {
            sourceFile: "src/app/admin/pages-blocks/pages/[id]/page-blocks/PageBlocksHeader.tsx",
            state: "required",
            semanticPresets: [
              "pages"
            ],
            icon: "required",
            artwork: "required"
          },
          {
            sourceFile: "src/app/admin/pages-blocks/pages/[id]/page.tsx",
            state: "required",
            semanticPresets: [
              "pages"
            ],
            icon: "required",
            artwork: "required"
          }
        ]
      },
      capabilityAudit: adminConsumerCapabilityAudit(
        ADMIN_SWITCH_MODAL_MEDIA_LISTBOX_CONSUMER_CAPABILITIES,
        {
          collection: adoptedThroughExecutableDescendant("collection"),
          table: adoptedThroughExecutableDescendant("table"),
          toolbar: adoptedThroughExecutableDescendant("toolbar"),
          search: adoptedThroughExecutableDescendant("search"),
          pagination: adoptedThroughExecutableDescendant("pagination"),
          column_visibility: adoptedThroughExecutableDescendant(
            "column_visibility",
          ),
          row_actions: adoptedThroughExecutableDescendant("row_actions"),
          visibility: adoptedThroughExecutableDescendant("visibility"),
          confirmation: adoptedThroughExecutableDescendant("confirmation"),
          feedback: adoptedThroughExecutableDescendant("feedback"),
          busy_state: adoptedThroughExecutableDescendant("busy_state"),
        },
      ),
      workflowClassification: "page_system_only",
      generic: false,
      routes: ["/admin/pages-blocks/pages/[id]"],
      pageSourceFiles: ["src/app/admin/pages-blocks/pages/[id]/page.tsx"],
      presentationSourceFiles: [
        "src/app/admin/pages-blocks/pages/[id]/page-blocks/PageBlocksHeader.tsx",
      ],
      sourceOwner: "Page Composition aggregate",
      headerOwner: "AdminPageContextHeader",
      engineLabel: null,
      headerState: "adopted",
      rowActionsState: "not_applicable",
      rowActionsOwner: "not_applicable",
      feedbackOwner: "not_applicable",
      confirmationOwner: "not_applicable",
      columnVisibility: "not_applicable",
      summaryCards: false,
      filtersOrToolbar: false,
      paginationState: "not_required",
      paginationOwner: "not_applicable",
      queryMode: "specialized",
      layoutOwner: "AdminShell + AdminPageExperience",
      requiredAdoption: [],
      exceptionRationale: null,
      rationale:
        "Page editing is a specialized aggregate whose executable route adopts the nested module-assignment collection, feedback, and confirmation owners; the assignment surface remains inventoried independently.",
    },
    {
      ...ADMIN_FULL_COLLECTION_SURFACE_DEFAULTS,
      reorderOwner: "domain_owned_atomic_reorder",
      genuineExceptions: [],
      id: "page-block-assignments",
      capabilityAudit: adminConsumerCapabilityAudit(
        ADMIN_SWITCH_MODAL_MEDIA_LISTBOX_CONSUMER_CAPABILITIES,
        {},
      ),
      gridOwner: "AdminDataGrid",
      workflowClassification:
        "specialized_data_owner_shared_collection_presentation",
      generic: false,
      routes: ["/admin/pages-blocks/pages/[id]"],
      pageSourceFiles: ["src/app/admin/pages-blocks/pages/[id]/page.tsx"],
      presentationSourceFiles: [
        "src/app/admin/pages-blocks/pages/[id]/PageBlocksClient.tsx",
        "src/app/admin/pages-blocks/pages/[id]/page-blocks/PageCompositionTableSurface.tsx",
        "src/app/admin/pages-blocks/pages/[id]/page-blocks/PageBlocksAssignmentsGrid.tsx",
        "src/app/admin/pages-blocks/pages/[id]/page-blocks/PageBlocksAssignmentRow.tsx",
      ],
      sourceOwner: "Page composition assignment loader and actions",
      headerOwner: "AdminPageContextHeader",
      engineLabel: null,
      headerState: "adopted",
      rowActionsState: "adopted",
      rowActionsOwner: "shared_admin_row_actions",
      semanticPresentation: {
        ...ADMIN_SHARED_SEMANTIC_PRESENTATION_DEFAULTS,
        governedStates: ["publication", "visibility"],
        sourceFiles: [
          "src/app/admin/pages-blocks/pages/[id]/page-blocks/PageBlocksAssignmentRow.tsx",
        ],
        sourceObjectNames: ["row"],
        sourceFieldNames: [
          "template_status",
          "is_visible",
          "is_publicly_visible",
        ],
      },
      columnVisibility: "shared_optional_columns",
      summaryCards: false,
      filtersOrToolbar: true,
      paginationState: "adopted",
      paginationOwner: "AdminTablePagination",
      queryMode: "bounded-client",
      layoutOwner: "AdminPageExperience + Page composition assignment content",
      requiredAdoption: [],
      exceptionRationale: null,
      rationale:
        "The complete assignment dataset declares one shared bounded-client query lifecycle through the Collection owner; display-position selection adopts the shared Listbox owner, while Page Composition owns one cross-table atomic reorder mutation.",
    },
    {
      ...ADMIN_PAGE_SYSTEM_SURFACE_DEFAULTS,
      id: "footer-builder-shell",
      visualPresentation: {
        moduleHeaders: [
          {
            sourceFile: "src/app/admin/pages-blocks/footer/FooterBuilderClient.tsx",
            state: "required",
            semanticPresets: [
              "footer"
            ],
            icon: "required",
            artwork: "required"
          }
        ]
      },
      capabilityAudit: adminConsumerCapabilityAudit(
        ADMIN_SWITCH_MODAL_MEDIA_LISTBOX_CONSUMER_CAPABILITIES,
        {
          table: adoptedThroughExecutableDescendant("table"),
          pagination: adoptedThroughExecutableDescendant("pagination"),
          row_actions: adoptedThroughExecutableDescendant("row_actions"),
          visibility: adoptedThroughExecutableDescendant("visibility"),
          confirmation: adoptedThroughExecutableDescendant("confirmation"),
          feedback: adoptedThroughExecutableDescendant("feedback"),
        },
      ),
      workflowClassification: "page_system_only",
      generic: false,
      routes: ["/admin/pages-blocks/footer"],
      pageSourceFiles: ["src/app/admin/pages-blocks/footer/page.tsx"],
      presentationSourceFiles: [
        "src/app/admin/pages-blocks/footer/FooterBuilderClient.tsx",
      ],
      sourceOwner: "Footer Builder form-session state",
      headerOwner: "AdminPageContextHeader",
      engineLabel: null,
      headerState: "adopted",
      rowActionsState: "not_applicable",
      rowActionsOwner: "not_applicable",
      feedbackOwner: "not_applicable",
      confirmationOwner: "not_applicable",
      columnVisibility: "not_applicable",
      summaryCards: false,
      filtersOrToolbar: false,
      paginationState: "not_required",
      paginationOwner: "not_applicable",
      queryMode: "specialized",
      layoutOwner: "AdminShell + AdminPageExperience",
      requiredAdoption: [],
      exceptionRationale: null,
      rationale:
        "The Footer aggregate inherits Shared Admin Page, Feedback, and Confirmation owners and reaches its nested Data Grid, pagination, and Row Actions consumers without claiming generic Collection ownership.",
    },
    {
      ...ADMIN_FIXED_SURFACE_DEFAULTS,
      id: "footer-fixed-slots",
      capabilityAudit: adminConsumerCapabilityAudit(
        ADMIN_SWITCH_MODAL_MEDIA_LISTBOX_CONSUMER_CAPABILITIES,
        {
          pagination: adoptedThroughExecutableDescendant("pagination"),
          row_actions: adoptedThroughExecutableDescendant("row_actions"),
          visibility: adoptedThroughExecutableDescendant("visibility"),
          confirmation: adoptedThroughExecutableDescendant("confirmation"),
        },
      ),
      workflowClassification: "fixed_structure_not_paginated",
      generic: false,
      gridOwner: "AdminDataGrid",
      routes: ["/admin/pages-blocks/footer"],
      pageSourceFiles: ["src/app/admin/pages-blocks/footer/page.tsx"],
      presentationSourceFiles: [
        "src/app/admin/pages-blocks/footer/FooterBuilderEditors.tsx",
        "src/app/admin/pages-blocks/footer/FooterMenuPreviewDataGrid.tsx",
      ],
      sourceOwner: "Footer four-slot schema",
      headerOwner: "AdminPageContextHeader",
      engineLabel: null,
      headerState: "adopted",
      rowActionsState: "not_applicable",
      rowActionsOwner: "not_applicable",
      columnVisibility: "not_applicable",
      summaryCards: false,
      filtersOrToolbar: false,
      paginationState: "not_required",
      paginationOwner: "not_applicable",
      queryMode: "small-fixed",
      layoutOwner: "Footer fixed four-slot editor",
      requiredAdoption: [],
      exceptionRationale:
        "Exactly four structural Footer slots are edited as one schema, not as growing records.",
      rationale:
        "The fixed slots retain their schema editor and are not forced into pagination or Entity List semantics.",
    },
    {
      ...ADMIN_FULL_COLLECTION_SURFACE_DEFAULTS,
      reorderOwner: "domain_owned_atomic_reorder",
      genuineExceptions: [
        "Manual-link order is bounded Footer form-session state and is persisted with the full Footer aggregate, not through a shared adjacent-row mutation.",
      ],
      id: "footer-manual-links",
      capabilityAudit: adminConsumerCapabilityAudit(
        ADMIN_SWITCH_MODAL_MEDIA_LISTBOX_CONSUMER_CAPABILITIES,
        {},
      ),
      collectionAdoption: "not_applicable",
      gridOwner: "AdminDataGrid",
      workflowClassification:
        "specialized_data_owner_shared_collection_presentation",
      generic: false,
      routes: ["/admin/pages-blocks/footer"],
      pageSourceFiles: ["src/app/admin/pages-blocks/footer/page.tsx"],
      presentationSourceFiles: [
        "src/app/admin/pages-blocks/footer/FooterLinksDataGrid.tsx",
      ],
      sourceOwner: "Footer Builder form-session state",
      headerOwner: "AdminPageContextHeader",
      engineLabel: null,
      headerState: "adopted",
      rowActionsState: "adopted",
      rowActionsOwner: "shared_admin_row_actions",
      semanticPresentation: {
        ...ADMIN_SHARED_SEMANTIC_PRESENTATION_DEFAULTS,
        governedStates: ["visibility"],
        sourceFiles: [
          "src/app/admin/pages-blocks/footer/FooterLinksDataGrid.tsx",
        ],
        sourceObjectNames: ["item"],
        sourceFieldNames: ["visible"],
        explicitSurfaceContracts: [
          {
            state: "visibility",
            sourceFile:
              "src/app/admin/pages-blocks/footer/FooterLinksDataGrid.tsx",
            component: "AdminStatusPill",
            surface: "dedicated_status_column",
            rationale:
              "The declared manual-link Status column is an explicit Footer form-reading contract; Shared Row Actions remains the visibility action and Information presentation owner.",
          },
        ],
      },
      columnVisibility: "fixed_no_optional_columns",
      summaryCards: false,
      filtersOrToolbar: false,
      paginationState: "adopted",
      paginationOwner: "AdminTablePagination",
      queryMode: "specialized",
      layoutOwner: "AdminPageExperience + Multi-slot Footer Builder content",
      requiredAdoption: [],
      exceptionRationale: null,
      rationale:
        "In-memory nested link editing, ordering, and menu preview belong to one aggregate footer form session.",
    },
    {
      ...ADMIN_FULL_COLLECTION_SURFACE_DEFAULTS,
      genuineExceptions: [
        "Identity mutations, role validation, session invalidation, and self-protection remain with Auth and Permissions owners.",
      ],
      id: "users-and-roles",
      visualPresentation: {
        moduleHeaders: [
          {
            sourceFile: "src/app/admin/users-roles/UsersManagementClient.tsx",
            state: "required",
            semanticPresets: [
              "users"
            ],
            icon: "required",
            artwork: "required"
          }
        ]
      },
      capabilityAudit: adminConsumerCapabilityAudit(
        ADMIN_SWITCH_MODAL_CONSUMER_CAPABILITIES,
        {},
      ),
      workflowClassification: "full_collection_adoption",
      generic: true,
      routes: ["/admin/users-roles"],
      pageSourceFiles: ["src/app/admin/users-roles/page.tsx"],
      presentationSourceFiles: [
        "src/app/admin/users-roles/UsersManagementClient.tsx",
      ],
      sourceOwner:
        "src/lib/admin/users/entity-list-adapter.ts#adminUsersEntityListAdapter",
      headerOwner: "AdminPageContextHeader",
      engineLabel: "ADMIN USERS DATA ENGINE",
      headerState: "adopted",
      rowActionsState: "adopted",
      rowActionsOwner: "shared_admin_row_actions",
      semanticPresentation: {
        ...ADMIN_SHARED_SEMANTIC_PRESENTATION_DEFAULTS,
        governedStates: ["enabled"],
        sourceFiles: ["src/app/admin/users-roles/UsersManagementClient.tsx"],
        sourceObjectNames: ["row"],
        sourceFieldNames: ["is_active"],
        explicitSurfaceContracts: [
          {
            state: "enabled",
            sourceFile: "src/app/admin/users-roles/UsersManagementClient.tsx",
            component: "AdminStatusPill",
            surface: "dedicated_status_column",
            rationale:
              "The declared account Status column remains an identity-management read contract; the shared capability owns enable/disable action presentation and Information.",
          },
        ],
      },
      columnVisibility: "shared_optional_columns",
      summaryCards: false,
      filtersOrToolbar: true,
      paginationState: "adopted",
      paginationOwner: "AdminTablePagination",
      queryMode: "server-page",
      dataRegistryEntities: ["admin_users"],
      navigationPrefetch: {
        intent: { state: "adopted" },
        adjacent: { state: "immediate_next" },
      },
      layoutOwner: "AdminEntityListPageLayout + AdminEntityListSurface",
      requiredAdoption: [],
      exceptionRationale: null,
      rationale:
        "The collection adopts the shared Data, Collection, columns, feedback, confirmation, and row-action owners while privileged identity mutations remain with the existing Auth domain.",
    },
    {
      ...ADMIN_PAGE_SYSTEM_SURFACE_DEFAULTS,
      id: "sitemap-monitor",
      visualPresentation: {
        moduleHeaders: [
          {
            sourceFile: "src/app/admin/seo/sitemap/SitemapMonitorClient.tsx",
            state: "required",
            semanticPresets: [
              "seo"
            ],
            icon: "required",
            artwork: "required"
          }
        ]
      },
      feedbackOwner: "not_applicable",
      confirmationOwner: "not_applicable",
      capabilityAudit: adminConsumerCapabilityAudit(
        ADMIN_NO_EXPLICIT_CONSUMER_CAPABILITIES,
        {},
      ),
      gridOwner: "AdminDataGrid",
      workflowClassification: "page_system_only",
      generic: false,
      routes: ["/admin/seo/sitemap"],
      pageSourceFiles: ["src/app/admin/seo/sitemap/page.tsx"],
      presentationSourceFiles: [
        "src/app/admin/seo/sitemap/SitemapMonitorClient.tsx",
      ],
      sourceOwner: "Sitemap diagnostics loader",
      headerOwner: "AdminPageContextHeader",
      engineLabel: null,
      headerState: "adopted",
      rowActionsState: "read_only_no_row_commands",
      rowActionsOwner: "not_applicable",
      columnVisibility: "not_applicable",
      summaryCards: true,
      filtersOrToolbar: false,
      paginationState: "not_required",
      paginationOwner: "not_applicable",
      queryMode: "specialized",
      layoutOwner: "Sitemap diagnostics surface",
      requiredAdoption: [],
      exceptionRationale:
        "Diagnostics and global refresh do not expose a row-level collection lifecycle.",
      rationale:
        "Read-only diagnostics and refresh commands do not expose a generic entity collection lifecycle; the bounded Effective Source table adopts the shared Data Grid presentation owner.",
    },
    {
      ...ADMIN_PAGE_SYSTEM_SURFACE_DEFAULTS,
      id: "content-editor-pages",
      visualPresentation: {
        moduleHeaders: [
          {
            sourceFile: "src/app/admin/content/categories/new/page.tsx",
            state: "required",
            semanticPresets: [
              "categories"
            ],
            icon: "required",
            artwork: "required"
          },
          {
            sourceFile: "src/app/admin/content/categories/[id]/page.tsx",
            state: "required",
            semanticPresets: [
              "categories"
            ],
            icon: "required",
            artwork: "required"
          },
          {
            sourceFile: "src/app/admin/content/series/new/page.tsx",
            state: "required",
            semanticPresets: [
              "series"
            ],
            icon: "required",
            artwork: "required"
          },
          {
            sourceFile: "src/app/admin/content/series/[id]/page.tsx",
            state: "required",
            semanticPresets: [
              "series"
            ],
            icon: "required",
            artwork: "required"
          },
          {
            sourceFile: "src/app/admin/content/topics/new/page.tsx",
            state: "required",
            semanticPresets: [
              "topics"
            ],
            icon: "required",
            artwork: "required"
          },
          {
            sourceFile: "src/app/admin/content/topics/[id]/page.tsx",
            state: "required",
            semanticPresets: [
              "topics"
            ],
            icon: "required",
            artwork: "required"
          },
          {
            sourceFile: "src/app/admin/content/topics/[id]/preview/page.tsx",
            state: "required",
            semanticPresets: [
              "topics"
            ],
            icon: "required",
            artwork: "required"
          },
          {
            sourceFile: "src/components/admin/content/editors/ArticleCreateEditor.tsx",
            state: "required",
            semanticPresets: [
              "topics"
            ],
            icon: "required",
            artwork: "required"
          },
          {
            sourceFile: "src/components/admin/content/editors/ArticleEditor.tsx",
            state: "required",
            semanticPresets: [
              "topics"
            ],
            icon: "required",
            artwork: "required"
          }
        ]
      },
      capabilityAudit: adminConsumerCapabilityAudit(
        {
          ...ADMIN_SWITCH_MEDIA_LISTBOX_CONSUMER_CAPABILITIES,
          date_picker: ADMIN_DATE_PICKER_OWNER_ADOPTION_DECISION,
        },
        {
          scrollbar: ADMIN_SCROLLBAR_OWNER_ADOPTION_DECISION,
          busy_state: ADMIN_BUSY_STATE_OWNER_ADOPTION_DECISION,
        },
      ),
      workflowClassification: "page_system_only",
      generic: false,
      routes: [
        "/admin/content/topics/new",
        "/admin/content/topics/[id]",
        "/admin/content/topics/[id]/preview",
        "/admin/content/categories/new",
        "/admin/content/categories/[id]",
        "/admin/content/series/new",
        "/admin/content/series/[id]",
      ],
      pageSourceFiles: [
        "src/app/admin/content/topics/new/page.tsx",
        "src/app/admin/content/topics/[id]/page.tsx",
        "src/app/admin/content/topics/[id]/preview/page.tsx",
        "src/app/admin/content/categories/new/page.tsx",
        "src/app/admin/content/categories/[id]/page.tsx",
        "src/app/admin/content/series/new/page.tsx",
        "src/app/admin/content/series/[id]/page.tsx",
      ],
      presentationSourceFiles: [
        "src/components/admin/content/editors/ArticleCreateEditor.tsx",
        "src/components/admin/content/editors/ArticleEditor.tsx",
        "src/app/admin/content/categories/CategoryForm.tsx",
        "src/app/admin/content/series/SeriesForm.tsx",
      ],
      sourceOwner: "Admin Form Runtime and Content domain actions",
      headerOwner: "AdminPageContextHeader",
      engineLabel: null,
      headerState: "adopted",
      rowActionsState: "not_applicable",
      rowActionsOwner: "not_applicable",
      columnVisibility: "not_applicable",
      summaryCards: false,
      filtersOrToolbar: false,
      paginationState: "not_required",
      paginationOwner: "not_applicable",
      queryMode: "specialized",
      layoutOwner: "AdminShell + AdminPageExperience + Admin Form Runtime",
      requiredAdoption: [],
      exceptionRationale: null,
      rationale:
        "Content editors reuse the Page System while their form lifecycle remains with the existing Form Runtime.",
    },
    {
      ...ADMIN_PAGE_SYSTEM_SURFACE_DEFAULTS,
      id: "project-editor-pages",
      visualPresentation: {
        moduleHeaders: [
          {
            sourceFile: "src/app/admin/projects/new/page.tsx",
            state: "required",
            semanticPresets: [
              "projects"
            ],
            icon: "required",
            artwork: "required"
          },
          {
            sourceFile: "src/app/admin/projects/[id]/page.tsx",
            state: "required",
            semanticPresets: [
              "projects"
            ],
            icon: "required",
            artwork: "required"
          },
          {
            sourceFile: "src/app/admin/projects/[id]/preview/page.tsx",
            state: "required",
            semanticPresets: [
              "projects"
            ],
            icon: "required",
            artwork: "required"
          }
        ]
      },
      capabilityAudit: adminConsumerCapabilityAudit(
        ADMIN_SWITCH_MEDIA_LISTBOX_CONSUMER_CAPABILITIES,
        {
          scrollbar: ADMIN_SCROLLBAR_OWNER_ADOPTION_DECISION,
          busy_state: ADMIN_BUSY_STATE_OWNER_ADOPTION_DECISION,
        },
      ),
      workflowClassification: "page_system_only",
      generic: false,
      routes: [
        "/admin/projects/new",
        "/admin/projects/[id]",
        "/admin/projects/[id]/preview",
      ],
      pageSourceFiles: [
        "src/app/admin/projects/new/page.tsx",
        "src/app/admin/projects/[id]/page.tsx",
        "src/app/admin/projects/[id]/preview/page.tsx",
      ],
      presentationSourceFiles: [
        "src/app/admin/projects/ProjectEditForm.tsx",
        "src/app/admin/projects/[id]/preview/page.tsx",
      ],
      sourceOwner: "Project form, preview, and domain actions",
      headerOwner: "AdminPageContextHeader",
      engineLabel: null,
      headerState: "adopted",
      rowActionsState: "not_applicable",
      rowActionsOwner: "not_applicable",
      columnVisibility: "not_applicable",
      summaryCards: false,
      filtersOrToolbar: false,
      paginationState: "not_required",
      paginationOwner: "not_applicable",
      queryMode: "specialized",
      layoutOwner: "AdminShell + AdminPageExperience",
      requiredAdoption: [],
      exceptionRationale: null,
      rationale:
        "Project create and edit stay form surfaces inside Shared Admin Chrome.",
    },
    {
      ...ADMIN_PAGE_SYSTEM_SURFACE_DEFAULTS,
      id: "settings-pages",
      visualPresentation: {
        metricCards: [{
          sourceFile: "src/components/admin/integrations/AdminIntegrationsPlatform.tsx",
          items: [
            { label: "إجمالي التكاملات", icon: "required", artwork: "series" },
            { label: "المتصل", icon: "required", artwork: "series" },
            { label: "يحتاج انتباه", icon: "required", artwork: "series" },
            { label: "غير المتصل", icon: "required", artwork: "series" },
            { label: "حالة الأمان", icon: "required", artwork: "series" },
            { label: "آخر مزامنة", icon: "required", artwork: "series" },
          ],
        }],
        moduleHeaders: [
          { sourceFile: "src/app/admin/settings/appearance/page.tsx", state: "required", semanticPresets: ["settings"], icon: "required", artwork: "required" },
          { sourceFile: "src/app/admin/settings/theme/page.tsx", state: "required", semanticPresets: ["settings"], icon: "required", artwork: "required" },
          {
            sourceFile: "src/app/admin/settings/general/page.tsx",
            state: "required",
            semanticPresets: [
              "settings"
            ],
            icon: "required",
            artwork: "required"
          },
          {
            sourceFile: "src/app/admin/settings/security/SecuritySettingsClient.tsx",
            state: "required",
            semanticPresets: [
              "security"
            ],
            icon: "required",
            artwork: "required"
          },
          {
            sourceFile: "src/components/admin/integrations/AdminIntegrationsPlatform.tsx",
            state: "required",
            semanticPresets: [
              "integrations"
            ],
            icon: "required",
            artwork: "required"
          },
          {
            sourceFile: "src/components/admin/integrations/IntegrationsServerConfiguration.tsx",
            state: "required",
            semanticPresets: [
              "integrations"
            ],
            icon: "required",
            artwork: "required"
          }
        ]
      },
      capabilityAudit: adminConsumerCapabilityAudit(
        ADMIN_SWITCH_MEDIA_LISTBOX_CONSUMER_CAPABILITIES,
        {
          scrollbar: ADMIN_SCROLLBAR_OWNER_ADOPTION_DECISION,
          busy_state: ADMIN_BUSY_STATE_OWNER_ADOPTION_DECISION,
          search: {
            state: "approved_exception",
            scope: "settings-pages:integrations-fixed-provider-search",
            approvingOwner: "Admin Collection adoption manifest",
            evidence: [
              "src/components/admin/integrations/AdminIntegrationsPlatform.tsx",
            ],
            rationale:
              "The Integrations platform is a fixed nine-provider catalog with bounded local search and is not a growing Collection consumer.",
          },
        },
      ),
      workflowClassification: "page_system_only",
      generic: false,
      routes: [
        "/admin/settings/general",
        "/admin/settings/security",
        "/admin/settings/theme",
        "/admin/settings/appearance",
        "/admin/settings/integrations",
        "/admin/settings/integrations/[integration]",
        "/admin/settings/integrations/server-configuration",
        "/admin/settings/media",
      ],
      pageSourceFiles: [
        "src/app/admin/settings/general/page.tsx",
        "src/app/admin/settings/security/page.tsx",
        "src/app/admin/settings/theme/page.tsx",
        "src/app/admin/settings/appearance/page.tsx",
        "src/app/admin/settings/integrations/page.tsx",
        "src/app/admin/settings/integrations/[integration]/page.tsx",
        "src/app/admin/settings/integrations/server-configuration/page.tsx",
        "src/app/admin/settings/media/page.tsx",
      ],
      presentationSourceFiles: [
        "src/app/admin/settings/security/SecuritySettingsClient.tsx",
        "src/app/admin/settings/general/CompanyIdentityPanel.tsx",
        "src/app/admin/settings/general/MaintenanceModePanel.tsx",
        "src/app/admin/settings/media/MediaSettingsPanel.tsx",
        "src/components/admin/integrations/AdminIntegrationsPlatform.tsx",
        "src/components/admin/integrations/IntegrationConnectionWizard.tsx",
        "src/components/admin/integrations/IntegrationsServerConfiguration.tsx",
        "src/components/admin/AdminPlaceholderPage.tsx",
      ],
      sourceOwner: "Settings domain panels and actions",
      headerOwner: "AdminPageContextHeader",
      engineLabel: null,
      headerState: "adopted",
      rowActionsState: "not_applicable",
      rowActionsOwner: "not_applicable",
      columnVisibility: "not_applicable",
      summaryCards: true,
      filtersOrToolbar: true,
      paginationState: "not_required",
      paginationOwner: "not_applicable",
      queryMode: "specialized",
      layoutOwner: "AdminShell + AdminPageExperience",
      requiredAdoption: [],
      genuineExceptions: [
        "The Integrations platform is a fixed nine-provider catalog with local non-URL search/filter state; it is not a growing entity collection.",
      ],
      exceptionRationale:
        "The Integrations catalog retains its fixed specialized interaction state; the remaining Settings routes are form or placeholder surfaces.",
      rationale:
        "Settings forms and placeholders share Page, Feedback, and Confirmation owners without forced Collection semantics; the fixed Integrations catalog is explicitly inventoried as a specialized exception.",
    },
    {
      ...ADMIN_FIXED_SURFACE_DEFAULTS,
      id: "reports-hub",
      visualPresentation: {
        moduleHeaders: [
          {
            sourceFile: "src/components/admin/reports/AdminReportDetailView.tsx",
            state: "required",
            semanticPresets: [
              "reports"
            ],
            icon: "required",
            artwork: "required"
          },
          {
            sourceFile: "src/components/admin/reports/AdminReportsView.tsx",
            state: "required",
            semanticPresets: [
              "reports"
            ],
            icon: "required",
            artwork: "required"
          }
        ]
      },
      feedbackOwner: "not_applicable",
      capabilityAudit: adminConsumerCapabilityAudit(
        ADMIN_NO_EXPLICIT_CONSUMER_CAPABILITIES,
        { scrollbar: ADMIN_SCROLLBAR_OWNER_ADOPTION_DECISION },
      ),
      workflowClassification: "fixed_structure_not_paginated",
      generic: false,
      routes: [
        "/admin/reports",
        "/admin/reports/[report]",
        "/admin/reports/content",
        "/admin/reports/projects",
        "/admin/reports/analytics",
        "/admin/reports/seo",
        "/admin/reports/media",
        "/admin/reports/publishing",
        "/admin/reports/audit",
        "/admin/reports/system",
        "/admin/reports/business",
      ],
      pageSourceFiles: [
        "src/app/admin/reports/page.tsx",
        "src/app/admin/reports/[report]/page.tsx",
      ],
      presentationSourceFiles: [
        "src/components/admin/reports/AdminReportsView.tsx",
        "src/components/admin/reports/AdminReportDetailView.tsx",
        "src/components/admin/reports/AdminReportActions.tsx",
      ],
      transportConsumers: [
        {
          id: "reports-export",
          route: "/admin/reports/export",
          method: "GET",
          sourceFile: "src/app/admin/reports/export/route.ts",
          callerSourceFiles: [
            "src/components/admin/reports/AdminReportActions.tsx",
          ],
        },
      ],
      sourceOwner:
        "src/lib/admin/reports/load-admin-reports.ts#loadAdminReports",
      headerOwner: "AdminPageContextHeader",
      engineLabel: null,
      headerState: "adopted",
      rowActionsState: "not_applicable",
      rowActionsOwner: "not_applicable",
      columnVisibility: "not_applicable",
      summaryCards: true,
      filtersOrToolbar: false,
      paginationState: "not_required",
      paginationOwner: "not_applicable",
      queryMode: "specialized",
      layoutOwner: "AdminPageExperience + Reports Information Architecture",
      requiredAdoption: [],
      exceptionRationale:
        "Reports compose aggregate read models and existing domain diagnostics; they are not a pageable entity collection.",
      rationale:
        "The Reports Capability owns composition, Information Architecture, URL filters, export, and failure semantics while Dashboard, Audit, SEO, Media, Content Review, and Analytics adapters retain their source ownership.",
    },
    {
      ...ADMIN_PAGE_SYSTEM_SURFACE_DEFAULTS,
      id: "seo-meta-manager",
      visualPresentation: {
        moduleHeaders: [
          {
            sourceFile: "src/app/admin/seo/meta-manager/page.tsx",
            state: "required",
            semanticPresets: [
              "seo"
            ],
            icon: "required",
            artwork: "required"
          }
        ]
      },
      capabilityAudit: adminConsumerCapabilityAudit(
        ADMIN_MEDIA_LISTBOX_CONSUMER_CAPABILITIES,
        {
          scrollbar: ADMIN_SCROLLBAR_OWNER_ADOPTION_DECISION,
          busy_state: ADMIN_BUSY_STATE_OWNER_ADOPTION_DECISION,
        },
      ),
      workflowClassification: "page_system_only",
      generic: false,
      routes: ["/admin/seo/meta-manager"],
      pageSourceFiles: ["src/app/admin/seo/meta-manager/page.tsx"],
      presentationSourceFiles: [
        "src/app/admin/seo/meta-manager/MetaManagerClient.tsx",
      ],
      sourceOwner: "SEO metadata aggregate",
      headerOwner: "AdminPageContextHeader",
      engineLabel: null,
      headerState: "adopted",
      rowActionsState: "not_applicable",
      rowActionsOwner: "not_applicable",
      columnVisibility: "not_applicable",
      summaryCards: false,
      filtersOrToolbar: false,
      paginationState: "not_required",
      paginationOwner: "not_applicable",
      queryMode: "specialized",
      layoutOwner: "AdminShell + AdminPageExperience",
      requiredAdoption: [],
      exceptionRationale: null,
      rationale:
        "SEO metadata editing remains an aggregate page workflow within Shared Admin Chrome.",
    },
    {
      ...ADMIN_AUTH_SURFACE_DEFAULTS,
      id: "admin-auth-pages",
      capabilityAudit: adminConsumerCapabilityAudit(
        ADMIN_SWITCH_CONSUMER_CAPABILITIES,
        {},
      ),
      workflowClassification: "auth_out_of_scope",
      generic: false,
      routes: ["/admin/login", "/admin/forgot-password"],
      pageSourceFiles: [
        "src/app/admin/(auth)/login/page.tsx",
        "src/app/admin/(auth)/forgot-password/page.tsx",
      ],
      presentationSourceFiles: [
        "src/app/admin/(auth)/login/page.tsx",
        "src/app/admin/(auth)/forgot-password/page.tsx",
      ],
      sourceOwner: "Authentication entry flow",
      headerOwner: "not_applicable",
      engineLabel: null,
      headerState: "auth_out_of_scope",
      rowActionsState: "not_applicable",
      rowActionsOwner: "not_applicable",
      columnVisibility: "not_applicable",
      summaryCards: false,
      filtersOrToolbar: false,
      paginationState: "not_required",
      paginationOwner: "not_applicable",
      queryMode: "specialized",
      layoutOwner: "Authentication layout",
      requiredAdoption: [],
      exceptionRationale:
        "Authentication pages intentionally precede authenticated Admin Chrome.",
      rationale:
        "Login and recovery remain explicitly outside the authenticated shell boundary.",
    },
    {
      ...ADMIN_FULL_COLLECTION_SURFACE_DEFAULTS,
      id: "topics-without-image-report",
      visualPresentation: {
        moduleHeaders: [
          {
            sourceFile: "src/app/admin/reports/topics-without-image/page.tsx",
            state: "required",
            semanticPresets: [
              "reports"
            ],
            icon: "required",
            artwork: "required"
          }
        ]
      },
      capabilityAudit: adminConsumerCapabilityAudit(
        ADMIN_NO_EXPLICIT_CONSUMER_CAPABILITIES,
        {
          feedback: {
            state: "not_applicable",
            rationale: "This report exposes read-only topic queries and edit navigation, without domain mutation or result publication. The canonical AdminEntityList query notice and preference error remain local to their existing owners.",
          },
        },
      ),
      feedbackOwner: "not_applicable",
      confirmationOwner: "not_applicable",
      workflowClassification: "full_collection_adoption",
      generic: true,
      routes: ["/admin/reports/topics-without-image"],
      pageSourceFiles: ["src/app/admin/reports/topics-without-image/page.tsx"],
      presentationSourceFiles: [
        "src/app/admin/reports/topics-without-image/TopicsWithoutImageReportClient.tsx",
      ],
      sourceOwner:
        "src/lib/admin/media-catalog/topics-without-image-entity-list-adapter.ts#topicsWithoutImageEntityListAdapter",
      headerOwner: "AdminPageContextHeader",
      engineLabel: "MEDIA QUALITY REPORT",
      headerState: "adopted",
      rowActionsState: "adopted",
      rowActionsOwner: "shared_admin_row_actions",
      semanticPresentation: {
        owner: "explicit_surface_contract",
        primaryCellContract: "identity_primary_content_only",
        governedStates: ["publication"],
        sourceFiles: [
          "src/app/admin/reports/topics-without-image/TopicsWithoutImageReportClient.tsx",
        ],
        sourceObjectNames: ["row"],
        sourceFieldNames: ["status"],
        explicitSurfaceContracts: [
          {
            state: "publication",
            sourceFile:
              "src/app/admin/reports/topics-without-image/TopicsWithoutImageReportClient.tsx",
            component: "AdminStatusPill",
            surface: "dedicated_status_column",
            rationale:
              "The read-only report declares publication as a Status column and exposes no publication mutation capability.",
          },
        ],
      },
      columnVisibility: "shared_optional_columns",
      summaryCards: false,
      filtersOrToolbar: true,
      paginationState: "adopted",
      paginationOwner: "AdminTablePagination",
      queryMode: "server-page",
      dataRegistryEntities: ["topics_without_image"],
      navigationPrefetch: {
        intent: { state: "adopted" },
        adjacent: { state: "immediate_next" },
      },
      layoutOwner: "AdminPageExperience + AdminEntityListSurface",
      requiredAdoption: [],
      exceptionRationale: null,
      rationale:
        "Read-only report rows expose only shared navigation and information commands, while query state and pagination use the existing Collection and Data owners.",
    },
  ],
} as const) satisfies {
  scope: "all_admin_collection_and_list_surfaces";
  proofBoundary: "source_and_executable_reachability";
  visualPresentation: {
    sharedOwnerBoundaries: readonly {
      sourceFile: string;
      state: "delegated" | "not_applicable";
      rationale: string;
    }[];
  };
  globalClosed: boolean;
  globalClosureBlockers: readonly AdminGovernanceClosureBlocker[];
  genericAdoptionGaps: readonly string[];
  canonicalSectionGap: "gap-7";
  canonicalTableFooterGap: "gap-4";
  ownerSourceFiles: Readonly<
    Record<
      "header" | "rowActions" | "columns" | "layout" | "pagination",
      string
    > & { query: readonly string[] }
  >;
  surfaces: readonly AdminCollectionSurfaceInventoryEntry[];
};

export const ADMIN_COLLECTION_GLOBAL_CLOSURE_BLOCKERS =
  ADMIN_COLLECTION_SURFACE_ADOPTION.globalClosureBlockers;

/**
 * A Full Adoption claim is a Quality Gate input, not descriptive prose.
 * Every required contract must be declared here and proven from the concrete
 * surface sources, shared owners, and Data Runtime registry by the governance
 * guard. A missing claim, missing axis, or unproven axis fails closed.
 */
export const ADMIN_COLLECTION_FULL_ADOPTION_REQUIRED_CONTRACTS = [
  "collection",
  "table",
  "toolbar",
  "header",
  "columns",
  "sort",
  "row_actions",
  "bulk",
  "runtime",
  "data_registry",
] as const;

export type AdminCollectionFullAdoptionContract =
  (typeof ADMIN_COLLECTION_FULL_ADOPTION_REQUIRED_CONTRACTS)[number];

export type AdminCollectionFullAdoptionContractState =
  "adopted" | "not_required";

/** Group summaries describe child requirements; they never replace child proof. */
export function deriveAdminCollectionBulkContract(
  consumers: readonly AdminCollectionConsumerAdoptionEvidence[],
): AdminCollectionFullAdoptionContractState {
  if (
    consumers.length === 0 ||
    consumers.some((consumer) =>
      !["adopted", "not_required"].includes(consumer.contracts.bulk),
    )
  ) {
    throw new Error("Bulk aggregation requires complete consumer contracts.");
  }
  return consumers.some((consumer) => consumer.contracts.bulk === "adopted")
    ? "adopted"
    : "not_required";
}

export type AdminCollectionFullAdoptionClaim = {
  surfaceId: string;
  contracts: Readonly<
    Record<
      AdminCollectionFullAdoptionContract,
      AdminCollectionFullAdoptionContractState
    >
  >;
};

const ADMIN_COLLECTION_FULL_ADOPTION_BASE_CONTRACTS = {
  collection: "adopted",
  table: "adopted",
  toolbar: "adopted",
  header: "adopted",
  columns: "adopted",
  sort: "adopted",
  row_actions: "adopted",
  bulk: "not_required",
  runtime: "adopted",
  data_registry: "adopted",
} as const satisfies Readonly<
  Record<
    AdminCollectionFullAdoptionContract,
    AdminCollectionFullAdoptionContractState
  >
>;

export const ADMIN_COLLECTION_FULL_ADOPTION_CLAIMS = ([
  {
    surfaceId: "content-topics",
    contracts: {
      ...ADMIN_COLLECTION_FULL_ADOPTION_BASE_CONTRACTS,
      bulk: "adopted",
    },
  },
  {
    surfaceId: "content-categories",
    contracts: {
      ...ADMIN_COLLECTION_FULL_ADOPTION_BASE_CONTRACTS,
      bulk: "adopted",
    },
  },
  {
    surfaceId: "content-series",
    contracts: {
      ...ADMIN_COLLECTION_FULL_ADOPTION_BASE_CONTRACTS,
      bulk: "adopted",
    },
  },
  {
    surfaceId: "pages",
    contracts: {
      ...ADMIN_COLLECTION_FULL_ADOPTION_BASE_CONTRACTS,
      bulk: "adopted",
    },
  },
  {
    surfaceId: "projects-residential-commercial",
    contracts: ADMIN_COLLECTION_FULL_ADOPTION_BASE_CONTRACTS,
  },
  {
    surfaceId: "project-locations",
    contracts: ADMIN_COLLECTION_FULL_ADOPTION_BASE_CONTRACTS,
  },
  {
    surfaceId: "project-construction-tracking",
    contracts: ADMIN_COLLECTION_FULL_ADOPTION_BASE_CONTRACTS,
  },
  {
    surfaceId: "seo-redirects",
    contracts: {
      ...ADMIN_COLLECTION_FULL_ADOPTION_BASE_CONTRACTS,
      sort: "not_required",
    },
  },
  {
    surfaceId: "activity-log",
    contracts: {
      ...ADMIN_COLLECTION_FULL_ADOPTION_BASE_CONTRACTS,
      row_actions: "not_required",
    },
  },
  {
    surfaceId: "users-and-roles",
    contracts: {
      ...ADMIN_COLLECTION_FULL_ADOPTION_BASE_CONTRACTS,
      sort: "not_required",
    },
  },
  {
    surfaceId: "topics-without-image-report",
    contracts: ADMIN_COLLECTION_FULL_ADOPTION_BASE_CONTRACTS,
  },
] as const satisfies readonly AdminCollectionFullAdoptionClaim[]).map(
  (claim): AdminCollectionFullAdoptionClaim => {
    const surface = ADMIN_COLLECTION_SURFACE_ADOPTION.surfaces.find(
      (candidate) => candidate.id === claim.surfaceId,
    );
    if (!surface) throw new Error(`Missing Full Adoption surface: ${claim.surfaceId}`);
    return {
      ...claim,
      contracts: {
        ...claim.contracts,
        bulk: surface.consumerAdoptionEvidence.length > 0
          ? deriveAdminCollectionBulkContract(surface.consumerAdoptionEvidence)
          : claim.contracts.bulk,
      },
    };
  },
);

export type AdminInteractionCollectionRuntimeGap = {
  id: string;
  runtime: "collection_runtime";
  sourceFiles: readonly string[];
  gaps: readonly string[];
  nextReferenceContract: readonly string[];
  rationale: string;
};

export const ADMIN_INTERACTION_COLLECTION_RUNTIME_GAPS =
  [] as const satisfies readonly AdminInteractionCollectionRuntimeGap[];

/**
 * Product Surface Identity is an independent governance axis.
 *
 * It answers what lifecycle the user entered the surface to perform. It does
 * not infer identity from Collection/Form adoption, capability applicability,
 * or `workflowClassification`. Those ledgers remain independently governed;
 * Product Identity does not carry their declarations or registration ids.
 */
export const PRODUCT_SURFACE_TYPE_DEFINITIONS = {
  management_collection: {
    productIntent: "Manage a growing set of domain records.",
    userLifecycle: [
      "discover records",
      "query and refine",
      "inspect or select",
      "execute row or bulk intent",
      "observe reconciliation",
    ],
  },
  navigation_hub: {
    productIntent:
      "Understand available destinations and enter a downstream workflow.",
    userLifecycle: [
      "enter context",
      "scan destinations and status",
      "choose a destination",
    ],
  },
  dashboard: {
    productIntent:
      "Understand current platform state through bounded metrics and summaries.",
    userLifecycle: [
      "enter dashboard",
      "scan metrics and summaries",
      "identify attention",
      "navigate to an owning workflow",
    ],
  },
  analytical_report: {
    productIntent: "Answer a defined analytical or audit question.",
    userLifecycle: [
      "open report",
      "set report query",
      "inspect or drill down",
      "export or navigate to remediation",
    ],
  },
  form: {
    productIntent:
      "Create or edit one bounded record or singleton configuration.",
    userLifecycle: [
      "load values or defaults",
      "edit and validate",
      "submit",
      "observe feedback",
      "close or continue",
    ],
  },
  editor: {
    productIntent: "Author and review one rich domain aggregate.",
    userLifecycle: [
      "load draft",
      "edit aggregate concerns",
      "preview or review",
      "save or publish",
    ],
  },
  builder: {
    productIntent: "Compose and order a structured multi-node aggregate.",
    userLifecycle: [
      "load structure",
      "add remove or reorder nodes",
      "configure subresources",
      "validate and persist aggregate",
    ],
  },
  workspace: {
    productIntent:
      "Coordinate multiple independently owned workflows around one context.",
    userLifecycle: [
      "enter context",
      "choose a nested workflow",
      "complete the nested lifecycle",
      "return to context",
    ],
  },
  operational_console: {
    productIntent: "Inspect operational state and execute guarded commands.",
    userLifecycle: [
      "inspect state",
      "diagnose",
      "confirm guarded command",
      "observe result or retry",
    ],
  },
  asset_library: {
    productIntent:
      "Browse, select, upload, organize, and safely mutate media assets.",
    userLifecycle: [
      "browse or search assets",
      "select or manage",
      "upload edit move replace or delete",
      "return selection or persist result",
    ],
  },
  preview: {
    productIntent:
      "Inspect a read-only draft or effective representation before publication.",
    userLifecycle: ["render representation", "inspect", "return to editor"],
  },
  authentication_flow: {
    productIntent:
      "Establish an authenticated session and continue to the protected context.",
    userLifecycle: [
      "enter credentials",
      "authenticate",
      "establish session",
      "redirect or display error",
    ],
  },
  placeholder: {
    productIntent:
      "Explain that a product surface is intentionally unavailable.",
    userLifecycle: ["understand unavailable state", "navigate away"],
  },
  public_content_page: {
    productIntent: "Consume a composed public informational or marketing page.",
    userLifecycle: [
      "arrive",
      "consume composed content",
      "follow a public call to action",
    ],
  },
  public_discovery: {
    productIntent: "Discover and refine public content or domain records.",
    userLifecycle: [
      "enter public listing",
      "search filter sort or page",
      "select a public item",
    ],
  },
  public_detail: {
    productIntent:
      "Consume the canonical public representation of one published entity.",
    userLifecycle: [
      "resolve published entity",
      "consume detail",
      "continue discovery",
    ],
  },
  customer_self_service: {
    productIntent:
      "Let a customer inspect a domain workflow without Admin mutation authority.",
    userLifecycle: [
      "enter customer context",
      "resolve permitted domain data",
      "inspect progress and history",
      "navigate within the customer workflow",
    ],
  },
  system_gateway: {
    productIntent:
      "Represent a system-wide availability boundary and controlled access path.",
    userLifecycle: [
      "observe system state",
      "wait or authenticate through the allowed gateway",
      "continue when available",
    ],
  },
} as const satisfies Readonly<
  Record<
    string,
    {
      productIntent: string;
      userLifecycle: readonly [string, ...string[]];
    }
  >
>;

export type ProductSurfaceKind = keyof typeof PRODUCT_SURFACE_TYPE_DEFINITIONS;

export type ProductSurfaceScope =
  "admin_route" | "public_route" | "nested_surface";

export type ProductSurfaceRuntimeOwner =
  Exclude<AdminInteractionModuleId, "shared_capabilities"> | "not_applicable";

export type ProductSurfaceWorkflowOwner =
  | "audit_domain"
  | "authentication_domain"
  | "block_template_domain"
  | "content_domain"
  | "dashboard_domain"
  | "footer_domain"
  | "identity_access_domain"
  | "integrations_domain"
  | "maintenance_access_domain"
  | "media_catalog_domain"
  | "media_recovery_domain"
  | "menu_domain"
  | "page_composition_domain"
  | "page_definition_domain"
  | "project_domain"
  | "project_location_domain"
  | "project_tracking_domain"
  | "public_content_domain"
  | "public_media_center_domain"
  | "public_page_composition_domain"
  | "public_project_tracking_domain"
  | "public_projects_domain"
  | "reports_domain"
  | "security_domain"
  | "seo_diagnostics_domain"
  | "seo_metadata_domain"
  | "seo_redirect_domain"
  | "settings_domain"
  | "taxonomy_domain";

export type ProductSurfaceIdentity = {
  id: string;
  /** Shared visual applicability is independent of the Product lifecycle classification. */
  visualPresentation?: AdminConsumerVisualPresentationContract;
  scope: ProductSurfaceScope;
  route: string | null;
  sourceFiles: readonly [string, ...string[]];
  productSurfaceKind: ProductSurfaceKind;
  productIntent: string;
  userLifecycle: readonly [string, ...string[]];
  workflowOwner: ProductSurfaceWorkflowOwner;
  runtimeOwners: readonly [
    ProductSurfaceRuntimeOwner,
    ...ProductSurfaceRuntimeOwner[],
  ];
  nestedParent: string | null;
  nestedChildren: readonly string[];
};

type ProductSurfaceIdentityDeclaration = Omit<
  ProductSurfaceIdentity,
  "productIntent" | "userLifecycle"
>;

function defineProductSurfaceIdentity<
  const TDeclaration extends ProductSurfaceIdentityDeclaration,
>(declaration: TDeclaration): ProductSurfaceIdentity {
  const definition =
    PRODUCT_SURFACE_TYPE_DEFINITIONS[declaration.productSurfaceKind];
  return {
    ...declaration,
    productIntent: definition.productIntent,
    userLifecycle: definition.userLifecycle,
  };
}

export const PRODUCT_SURFACE_IDENTITIES = [
  // Admin route surfaces: authentication, dashboard, content, and media.
  defineProductSurfaceIdentity({
    id: "admin-forgot-password-placeholder",
    scope: "admin_route",
    route: "/admin/forgot-password",
    sourceFiles: ["src/app/admin/(auth)/forgot-password/page.tsx"],
    productSurfaceKind: "placeholder",
    workflowOwner: "authentication_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: null,
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-login-authentication",
    scope: "admin_route",
    route: "/admin/login",
    sourceFiles: ["src/app/admin/(auth)/login/page.tsx"],
    productSurfaceKind: "authentication_flow",
    workflowOwner: "authentication_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: null,
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-dashboard",
    scope: "admin_route",
    route: "/admin",
    sourceFiles: ["src/app/admin/page.tsx"],
    productSurfaceKind: "dashboard",
    workflowOwner: "dashboard_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: null,
    nestedChildren: ["admin-dashboard-recent-content"],
  }),
  defineProductSurfaceIdentity({
    id: "admin-activity-log-report",
    scope: "admin_route",
    route: "/admin/activity-log",
    sourceFiles: ["src/app/admin/activity-log/page.tsx"],
    productSurfaceKind: "analytical_report",
    workflowOwner: "audit_domain",
    runtimeOwners: ["collection_runtime", "data_runtime"],
    nestedParent: null,
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-content-categories-collection",
    scope: "admin_route",
    route: "/admin/content/categories",
    sourceFiles: ["src/app/admin/content/categories/page.tsx"],
    productSurfaceKind: "management_collection",
    workflowOwner: "taxonomy_domain",
    runtimeOwners: [
      "collection_runtime",
      "data_runtime",
      "feedback_runtime",
      "confirmation_runtime",
    ],
    nestedParent: null,
    nestedChildren: [
      "admin-content-category-create-form",
      "admin-content-category-edit-form",
    ],
  }),
  defineProductSurfaceIdentity({
    id: "admin-content-category-create-form",
    scope: "admin_route",
    route: "/admin/content/categories/new",
    sourceFiles: ["src/app/admin/content/categories/new/page.tsx"],
    productSurfaceKind: "form",
    workflowOwner: "taxonomy_domain",
    runtimeOwners: ["form_runtime", "feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-content-categories-collection",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-content-category-edit-form",
    scope: "admin_route",
    route: "/admin/content/categories/[id]",
    sourceFiles: ["src/app/admin/content/categories/[id]/page.tsx"],
    productSurfaceKind: "form",
    workflowOwner: "taxonomy_domain",
    runtimeOwners: ["form_runtime", "feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-content-categories-collection",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-content-series-collection",
    scope: "admin_route",
    route: "/admin/content/series",
    sourceFiles: ["src/app/admin/content/series/page.tsx"],
    productSurfaceKind: "management_collection",
    workflowOwner: "taxonomy_domain",
    runtimeOwners: [
      "collection_runtime",
      "data_runtime",
      "feedback_runtime",
      "confirmation_runtime",
    ],
    nestedParent: null,
    nestedChildren: [
      "admin-content-series-create-form",
      "admin-content-series-edit-form",
    ],
  }),
  defineProductSurfaceIdentity({
    id: "admin-content-series-create-form",
    scope: "admin_route",
    route: "/admin/content/series/new",
    sourceFiles: ["src/app/admin/content/series/new/page.tsx"],
    productSurfaceKind: "form",
    workflowOwner: "taxonomy_domain",
    runtimeOwners: ["form_runtime", "feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-content-series-collection",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-content-series-edit-form",
    scope: "admin_route",
    route: "/admin/content/series/[id]",
    sourceFiles: ["src/app/admin/content/series/[id]/page.tsx"],
    productSurfaceKind: "form",
    workflowOwner: "taxonomy_domain",
    runtimeOwners: ["form_runtime", "feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-content-series-collection",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-content-topics-collection",
    scope: "admin_route",
    route: "/admin/content/topics",
    sourceFiles: ["src/app/admin/content/topics/page.tsx"],
    productSurfaceKind: "management_collection",
    workflowOwner: "content_domain",
    runtimeOwners: [
      "collection_runtime",
      "data_runtime",
      "feedback_runtime",
      "confirmation_runtime",
    ],
    nestedParent: null,
    nestedChildren: [
      "admin-content-topic-create-editor",
      "admin-content-topic-edit-editor",
    ],
  }),
  defineProductSurfaceIdentity({
    id: "admin-content-topic-create-editor",
    scope: "admin_route",
    route: "/admin/content/topics/new",
    sourceFiles: ["src/app/admin/content/topics/new/page.tsx"],
    productSurfaceKind: "editor",
    workflowOwner: "content_domain",
    runtimeOwners: ["form_runtime", "feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-content-topics-collection",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-content-topic-edit-editor",
    scope: "admin_route",
    route: "/admin/content/topics/[id]",
    sourceFiles: ["src/app/admin/content/topics/[id]/page.tsx"],
    productSurfaceKind: "editor",
    workflowOwner: "content_domain",
    runtimeOwners: ["form_runtime", "feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-content-topics-collection",
    nestedChildren: ["admin-content-topic-preview"],
  }),
  defineProductSurfaceIdentity({
    id: "admin-content-topic-preview",
    scope: "admin_route",
    route: "/admin/content/topics/[id]/preview",
    sourceFiles: ["src/app/admin/content/topics/[id]/preview/page.tsx"],
    productSurfaceKind: "preview",
    workflowOwner: "content_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: "admin-content-topic-edit-editor",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-media-library",
    scope: "admin_route",
    route: "/admin/media-library",
    sourceFiles: ["src/app/admin/media-library/page.tsx"],
    productSurfaceKind: "asset_library",
    workflowOwner: "media_catalog_domain",
    runtimeOwners: ["feedback_runtime", "confirmation_runtime"],
    nestedParent: null,
    nestedChildren: ["admin-media-usage-panel"],
  }),
  // Admin route surfaces: page definitions, block templates, menus, and footer.
  defineProductSurfaceIdentity({
    id: "admin-blocks-library-hub",
    scope: "admin_route",
    route: "/admin/pages-blocks/blocks",
    sourceFiles: ["src/app/admin/pages-blocks/blocks/page.tsx"],
    productSurfaceKind: "navigation_hub",
    workflowOwner: "block_template_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: null,
    nestedChildren: [
      "admin-breadcrumb-blocks-collection",
      "admin-cards-blocks-collection",
      "admin-content-blocks-collection",
      "admin-cta-blocks-collection",
      "admin-feed-blocks-collection",
      "admin-featured-blocks-collection",
      "admin-hero-blocks-collection",
      "admin-media-hub-blocks-collection",
      "admin-media-sidebar-blocks-collection",
    ],
  }),
  defineProductSurfaceIdentity({
    id: "admin-breadcrumb-blocks-collection",
    scope: "admin_route",
    route: "/admin/pages-blocks/blocks/breadcrumb",
    sourceFiles: ["src/app/admin/pages-blocks/blocks/breadcrumb/page.tsx"],
    productSurfaceKind: "management_collection",
    workflowOwner: "block_template_domain",
    runtimeOwners: [
      "collection_runtime",
      "feedback_runtime",
      "confirmation_runtime",
    ],
    nestedParent: "admin-blocks-library-hub",
    nestedChildren: [
      "admin-breadcrumb-block-builder",
      "admin-breadcrumb-block-create-form",
    ],
  }),
  defineProductSurfaceIdentity({
    id: "admin-breadcrumb-block-builder",
    visualPresentation: {
      moduleHeaders: [
        {
          sourceFile: "src/components/admin/page-blocks/BreadcrumbModuleEditClient.tsx",
          state: "required",
          semanticPresets: [
            "navigation"
          ],
          icon: "required",
          artwork: "required"
        }
      ]
    },
    scope: "admin_route",
    route: "/admin/pages-blocks/blocks/breadcrumb/[id]",
    sourceFiles: ["src/app/admin/pages-blocks/blocks/breadcrumb/[id]/page.tsx"],
    productSurfaceKind: "builder",
    workflowOwner: "block_template_domain",
    runtimeOwners: ["form_runtime", "feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-breadcrumb-blocks-collection",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-cards-blocks-collection",
    scope: "admin_route",
    route: "/admin/pages-blocks/blocks/cards",
    sourceFiles: ["src/app/admin/pages-blocks/blocks/cards/page.tsx"],
    productSurfaceKind: "management_collection",
    workflowOwner: "block_template_domain",
    runtimeOwners: [
      "collection_runtime",
      "feedback_runtime",
      "confirmation_runtime",
    ],
    nestedParent: "admin-blocks-library-hub",
    nestedChildren: [
      "admin-cards-block-builder",
      "admin-cards-block-create-form",
    ],
  }),
  defineProductSurfaceIdentity({
    id: "admin-cards-block-builder",
    visualPresentation: {
      moduleHeaders: [
        {
          sourceFile: "src/components/admin/page-blocks/CardsModuleEditClient.tsx",
          state: "required",
          semanticPresets: [
            "blocks"
          ],
          icon: "required",
          artwork: "required"
        }
      ]
    },
    scope: "admin_route",
    route: "/admin/pages-blocks/blocks/cards/[id]",
    sourceFiles: ["src/app/admin/pages-blocks/blocks/cards/[id]/page.tsx"],
    productSurfaceKind: "builder",
    workflowOwner: "block_template_domain",
    runtimeOwners: ["form_runtime", "feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-cards-blocks-collection",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-content-blocks-collection",
    scope: "admin_route",
    route: "/admin/pages-blocks/blocks/content",
    sourceFiles: ["src/app/admin/pages-blocks/blocks/content/page.tsx"],
    productSurfaceKind: "management_collection",
    workflowOwner: "block_template_domain",
    runtimeOwners: [
      "collection_runtime",
      "feedback_runtime",
      "confirmation_runtime",
    ],
    nestedParent: "admin-blocks-library-hub",
    nestedChildren: [
      "admin-content-block-builder",
      "admin-content-block-create-form",
    ],
  }),
  defineProductSurfaceIdentity({
    id: "admin-content-block-builder",
    visualPresentation: {
      moduleHeaders: [
        {
          sourceFile: "src/components/admin/page-blocks/ContentModuleEditClient.tsx",
          state: "required",
          semanticPresets: [
            "content",
            "blocks"
          ],
          icon: "required",
          artwork: "required"
        }
      ]
    },
    scope: "admin_route",
    route: "/admin/pages-blocks/blocks/content/[id]",
    sourceFiles: ["src/app/admin/pages-blocks/blocks/content/[id]/page.tsx"],
    productSurfaceKind: "builder",
    workflowOwner: "block_template_domain",
    runtimeOwners: ["form_runtime", "feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-content-blocks-collection",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-cta-blocks-collection",
    scope: "admin_route",
    route: "/admin/pages-blocks/blocks/cta",
    sourceFiles: ["src/app/admin/pages-blocks/blocks/cta/page.tsx"],
    productSurfaceKind: "management_collection",
    workflowOwner: "block_template_domain",
    runtimeOwners: [
      "collection_runtime",
      "feedback_runtime",
      "confirmation_runtime",
    ],
    nestedParent: "admin-blocks-library-hub",
    nestedChildren: ["admin-cta-block-builder", "admin-cta-block-create-form"],
  }),
  defineProductSurfaceIdentity({
    id: "admin-cta-block-builder",
    visualPresentation: {
      moduleHeaders: [
        {
          sourceFile: "src/components/admin/page-blocks/CtaModuleEditClient.tsx",
          state: "required",
          semanticPresets: [
            "navigation"
          ],
          icon: "required",
          artwork: "required"
        }
      ]
    },
    scope: "admin_route",
    route: "/admin/pages-blocks/blocks/cta/[id]",
    sourceFiles: ["src/app/admin/pages-blocks/blocks/cta/[id]/page.tsx"],
    productSurfaceKind: "builder",
    workflowOwner: "block_template_domain",
    runtimeOwners: ["form_runtime", "feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-cta-blocks-collection",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-feed-blocks-collection",
    scope: "admin_route",
    route: "/admin/pages-blocks/blocks/feed",
    sourceFiles: ["src/app/admin/pages-blocks/blocks/feed/page.tsx"],
    productSurfaceKind: "management_collection",
    workflowOwner: "block_template_domain",
    runtimeOwners: [
      "collection_runtime",
      "feedback_runtime",
      "confirmation_runtime",
    ],
    nestedParent: "admin-blocks-library-hub",
    nestedChildren: [
      "admin-feed-block-builder",
      "admin-feed-block-create-form",
    ],
  }),
  defineProductSurfaceIdentity({
    id: "admin-feed-block-builder",
    visualPresentation: {
      moduleHeaders: [
        {
          sourceFile: "src/components/admin/page-blocks/FeedModuleEditClient.tsx",
          state: "required",
          semanticPresets: [
            "blocks"
          ],
          icon: "required",
          artwork: "required"
        }
      ]
    },
    scope: "admin_route",
    route: "/admin/pages-blocks/blocks/feed/[id]",
    sourceFiles: ["src/app/admin/pages-blocks/blocks/feed/[id]/page.tsx"],
    productSurfaceKind: "builder",
    workflowOwner: "block_template_domain",
    runtimeOwners: ["form_runtime", "feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-feed-blocks-collection",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-featured-blocks-collection",
    scope: "admin_route",
    route: "/admin/pages-blocks/blocks/featured",
    sourceFiles: ["src/app/admin/pages-blocks/blocks/featured/page.tsx"],
    productSurfaceKind: "management_collection",
    workflowOwner: "block_template_domain",
    runtimeOwners: [
      "collection_runtime",
      "feedback_runtime",
      "confirmation_runtime",
    ],
    nestedParent: "admin-blocks-library-hub",
    nestedChildren: [
      "admin-featured-block-builder",
      "admin-featured-block-create-form",
    ],
  }),
  defineProductSurfaceIdentity({
    id: "admin-featured-block-builder",
    visualPresentation: {
      moduleHeaders: [
        {
          sourceFile: "src/components/admin/page-blocks/FeaturedModuleEditClient.tsx",
          state: "required",
          semanticPresets: [
            "blocks"
          ],
          icon: "required",
          artwork: "required"
        }
      ]
    },
    scope: "admin_route",
    route: "/admin/pages-blocks/blocks/featured/[id]",
    sourceFiles: ["src/app/admin/pages-blocks/blocks/featured/[id]/page.tsx"],
    productSurfaceKind: "builder",
    workflowOwner: "block_template_domain",
    runtimeOwners: ["form_runtime", "feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-featured-blocks-collection",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-hero-blocks-collection",
    scope: "admin_route",
    route: "/admin/pages-blocks/blocks/hero",
    sourceFiles: ["src/app/admin/pages-blocks/blocks/hero/page.tsx"],
    productSurfaceKind: "management_collection",
    workflowOwner: "block_template_domain",
    runtimeOwners: [
      "collection_runtime",
      "feedback_runtime",
      "confirmation_runtime",
    ],
    nestedParent: "admin-blocks-library-hub",
    nestedChildren: [
      "admin-hero-block-builder",
      "admin-hero-block-create-form",
    ],
  }),
  defineProductSurfaceIdentity({
    id: "admin-hero-block-builder",
    visualPresentation: {
      moduleHeaders: [
        {
          sourceFile: "src/app/admin/pages-blocks/blocks/hero/[id]/HeroEditClient.tsx",
          state: "required",
          semanticPresets: [
            "blocks"
          ],
          icon: "required",
          artwork: "required"
        }
      ]
    },
    scope: "admin_route",
    route: "/admin/pages-blocks/blocks/hero/[id]",
    sourceFiles: ["src/app/admin/pages-blocks/blocks/hero/[id]/page.tsx"],
    productSurfaceKind: "builder",
    workflowOwner: "block_template_domain",
    runtimeOwners: ["form_runtime", "feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-hero-blocks-collection",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-media-hub-blocks-collection",
    scope: "admin_route",
    route: "/admin/pages-blocks/blocks/media-hub",
    sourceFiles: ["src/app/admin/pages-blocks/blocks/media-hub/page.tsx"],
    productSurfaceKind: "management_collection",
    workflowOwner: "block_template_domain",
    runtimeOwners: [
      "collection_runtime",
      "feedback_runtime",
      "confirmation_runtime",
    ],
    nestedParent: "admin-blocks-library-hub",
    nestedChildren: ["admin-media-hub-block-builder"],
  }),
  defineProductSurfaceIdentity({
    id: "admin-media-hub-block-builder",
    visualPresentation: {
      moduleHeaders: [
        {
          sourceFile: "src/components/admin/page-blocks/MediaHubModuleEditClient.tsx",
          state: "required",
          semanticPresets: [
            "media"
          ],
          icon: "required",
          artwork: "required"
        }
      ]
    },
    scope: "admin_route",
    route: "/admin/pages-blocks/blocks/media-hub/[id]",
    sourceFiles: ["src/app/admin/pages-blocks/blocks/media-hub/[id]/page.tsx"],
    productSurfaceKind: "builder",
    workflowOwner: "block_template_domain",
    runtimeOwners: ["form_runtime", "feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-media-hub-blocks-collection",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-media-sidebar-blocks-collection",
    scope: "admin_route",
    route: "/admin/pages-blocks/blocks/media-sidebar",
    sourceFiles: ["src/app/admin/pages-blocks/blocks/media-sidebar/page.tsx"],
    productSurfaceKind: "management_collection",
    workflowOwner: "block_template_domain",
    runtimeOwners: [
      "collection_runtime",
      "feedback_runtime",
      "confirmation_runtime",
    ],
    nestedParent: "admin-blocks-library-hub",
    nestedChildren: ["admin-media-sidebar-block-builder"],
  }),
  defineProductSurfaceIdentity({
    id: "admin-media-sidebar-block-builder",
    visualPresentation: {
      moduleHeaders: [
        {
          sourceFile: "src/components/admin/page-blocks/MediaSidebarModuleEditClient.tsx",
          state: "required",
          semanticPresets: [
            "media"
          ],
          icon: "required",
          artwork: "required"
        }
      ]
    },
    scope: "admin_route",
    route: "/admin/pages-blocks/blocks/media-sidebar/[id]",
    sourceFiles: [
      "src/app/admin/pages-blocks/blocks/media-sidebar/[id]/page.tsx",
    ],
    productSurfaceKind: "builder",
    workflowOwner: "block_template_domain",
    runtimeOwners: ["form_runtime", "feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-media-sidebar-blocks-collection",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-menus-collection",
    scope: "admin_route",
    route: "/admin/pages-blocks/menus",
    sourceFiles: ["src/app/admin/pages-blocks/menus/page.tsx"],
    productSurfaceKind: "management_collection",
    workflowOwner: "menu_domain",
    runtimeOwners: [
      "collection_runtime",
      "feedback_runtime",
      "confirmation_runtime",
    ],
    nestedParent: null,
    nestedChildren: ["admin-menu-builder", "admin-menu-quick-create-form"],
  }),
  defineProductSurfaceIdentity({
    id: "admin-menu-builder",
    scope: "admin_route",
    route: "/admin/pages-blocks/menus/[id]",
    sourceFiles: ["src/app/admin/pages-blocks/menus/[id]/page.tsx"],
    productSurfaceKind: "builder",
    workflowOwner: "menu_domain",
    runtimeOwners: ["feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-menus-collection",
    nestedChildren: ["admin-menu-items-collection", "admin-menu-item-form"],
  }),
  defineProductSurfaceIdentity({
    id: "admin-page-definitions-collection",
    scope: "admin_route",
    route: "/admin/pages-blocks/pages",
    sourceFiles: ["src/app/admin/pages-blocks/pages/page.tsx"],
    productSurfaceKind: "management_collection",
    workflowOwner: "page_definition_domain",
    runtimeOwners: [
      "collection_runtime",
      "data_runtime",
      "feedback_runtime",
      "confirmation_runtime",
    ],
    nestedParent: null,
    nestedChildren: [
      "admin-page-composition-workspace",
      "admin-page-quick-create-form",
    ],
  }),
  defineProductSurfaceIdentity({
    id: "admin-page-composition-workspace",
    scope: "admin_route",
    route: "/admin/pages-blocks/pages/[id]",
    sourceFiles: ["src/app/admin/pages-blocks/pages/[id]/page.tsx"],
    productSurfaceKind: "workspace",
    workflowOwner: "page_composition_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: "admin-page-definitions-collection",
    nestedChildren: [
      "admin-page-composition-builder",
      "admin-page-block-assignments-collection",
      "admin-page-block-assignment-form",
      "admin-page-seo-form",
    ],
  }),
  defineProductSurfaceIdentity({
    id: "admin-footer-builder",
    scope: "admin_route",
    route: "/admin/pages-blocks/footer",
    sourceFiles: ["src/app/admin/pages-blocks/footer/page.tsx"],
    productSurfaceKind: "builder",
    workflowOwner: "footer_domain",
    runtimeOwners: ["feedback_runtime", "confirmation_runtime"],
    nestedParent: null,
    nestedChildren: [
      "admin-footer-fixed-slots-builder",
      "admin-footer-manual-links-collection",
      "admin-footer-link-form",
    ],
  }),
  // Admin route surfaces: projects and construction tracking.
  defineProductSurfaceIdentity({
    id: "admin-projects-hub",
    scope: "admin_route",
    route: "/admin/projects",
    sourceFiles: ["src/app/admin/projects/page.tsx"],
    productSurfaceKind: "navigation_hub",
    workflowOwner: "project_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: null,
    nestedChildren: [
      "admin-residential-projects-collection",
      "admin-commercial-projects-collection",
      "admin-construction-updates-hub",
      "admin-project-locations-hub",
      "admin-project-create-editor",
      "admin-project-edit-editor",
    ],
  }),
  defineProductSurfaceIdentity({
    id: "admin-residential-projects-collection",
    scope: "admin_route",
    route: "/admin/projects/residential",
    sourceFiles: ["src/app/admin/projects/residential/page.tsx"],
    productSurfaceKind: "management_collection",
    workflowOwner: "project_domain",
    runtimeOwners: [
      "collection_runtime",
      "data_runtime",
      "feedback_runtime",
      "confirmation_runtime",
    ],
    nestedParent: "admin-projects-hub",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-commercial-projects-collection",
    scope: "admin_route",
    route: "/admin/projects/commercial",
    sourceFiles: ["src/app/admin/projects/commercial/page.tsx"],
    productSurfaceKind: "management_collection",
    workflowOwner: "project_domain",
    runtimeOwners: [
      "collection_runtime",
      "data_runtime",
      "feedback_runtime",
      "confirmation_runtime",
    ],
    nestedParent: "admin-projects-hub",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-construction-updates-hub",
    scope: "admin_route",
    route: "/admin/projects/construction-updates",
    sourceFiles: ["src/app/admin/projects/construction-updates/page.tsx"],
    productSurfaceKind: "navigation_hub",
    workflowOwner: "project_tracking_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: "admin-projects-hub",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-project-locations-hub",
    scope: "admin_route",
    route: "/admin/projects/locations",
    sourceFiles: ["src/app/admin/projects/locations/page.tsx"],
    productSurfaceKind: "navigation_hub",
    workflowOwner: "project_location_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: "admin-projects-hub",
    nestedChildren: [
      "admin-governorates-collection",
      "admin-cities-collection",
      "admin-districts-collection",
      "admin-sub-districts-collection",
    ],
  }),
  defineProductSurfaceIdentity({
    id: "admin-governorates-collection",
    scope: "admin_route",
    route: "/admin/projects/locations/governorates",
    sourceFiles: ["src/app/admin/projects/locations/governorates/page.tsx"],
    productSurfaceKind: "management_collection",
    workflowOwner: "project_location_domain",
    runtimeOwners: [
      "collection_runtime",
      "data_runtime",
      "feedback_runtime",
      "confirmation_runtime",
    ],
    nestedParent: "admin-project-locations-hub",
    nestedChildren: ["admin-governorate-form"],
  }),
  defineProductSurfaceIdentity({
    id: "admin-cities-collection",
    scope: "admin_route",
    route: "/admin/projects/locations/cities",
    sourceFiles: ["src/app/admin/projects/locations/cities/page.tsx"],
    productSurfaceKind: "management_collection",
    workflowOwner: "project_location_domain",
    runtimeOwners: [
      "collection_runtime",
      "data_runtime",
      "feedback_runtime",
      "confirmation_runtime",
    ],
    nestedParent: "admin-project-locations-hub",
    nestedChildren: ["admin-city-form"],
  }),
  defineProductSurfaceIdentity({
    id: "admin-districts-collection",
    scope: "admin_route",
    route: "/admin/projects/locations/districts",
    sourceFiles: ["src/app/admin/projects/locations/districts/page.tsx"],
    productSurfaceKind: "management_collection",
    workflowOwner: "project_location_domain",
    runtimeOwners: [
      "collection_runtime",
      "data_runtime",
      "feedback_runtime",
      "confirmation_runtime",
    ],
    nestedParent: "admin-project-locations-hub",
    nestedChildren: ["admin-district-form"],
  }),
  defineProductSurfaceIdentity({
    id: "admin-sub-districts-collection",
    scope: "admin_route",
    route: "/admin/projects/locations/sub-districts",
    sourceFiles: ["src/app/admin/projects/locations/sub-districts/page.tsx"],
    productSurfaceKind: "management_collection",
    workflowOwner: "project_location_domain",
    runtimeOwners: [
      "collection_runtime",
      "data_runtime",
      "feedback_runtime",
      "confirmation_runtime",
    ],
    nestedParent: "admin-project-locations-hub",
    nestedChildren: ["admin-sub-district-form"],
  }),
  defineProductSurfaceIdentity({
    id: "admin-project-create-editor",
    scope: "admin_route",
    route: "/admin/projects/new",
    sourceFiles: ["src/app/admin/projects/new/page.tsx"],
    productSurfaceKind: "editor",
    workflowOwner: "project_domain",
    runtimeOwners: ["form_runtime", "feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-projects-hub",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-project-edit-editor",
    scope: "admin_route",
    route: "/admin/projects/[id]",
    sourceFiles: ["src/app/admin/projects/[id]/page.tsx"],
    productSurfaceKind: "editor",
    workflowOwner: "project_domain",
    runtimeOwners: ["form_runtime", "feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-projects-hub",
    nestedChildren: [
      "admin-project-preview",
      "admin-project-tracking-workspace",
    ],
  }),
  defineProductSurfaceIdentity({
    id: "admin-project-preview",
    scope: "admin_route",
    route: "/admin/projects/[id]/preview",
    sourceFiles: ["src/app/admin/projects/[id]/preview/page.tsx"],
    productSurfaceKind: "preview",
    workflowOwner: "project_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: "admin-project-edit-editor",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-project-tracking-workspace",
    scope: "admin_route",
    route: "/admin/projects/[id]/tracking",
    sourceFiles: ["src/app/admin/projects/[id]/tracking/page.tsx"],
    productSurfaceKind: "workspace",
    workflowOwner: "project_tracking_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: "admin-project-edit-editor",
    nestedChildren: [
      "admin-project-tracking-stage-workspace",
      "admin-project-tracking-stages-collection",
      "admin-project-tracking-profile-form",
      "admin-project-tracking-stage-form",
    ],
  }),
  defineProductSurfaceIdentity({
    id: "admin-project-tracking-stage-workspace",
    scope: "admin_route",
    route: "/admin/projects/[id]/tracking/stages/[stageId]",
    sourceFiles: [
      "src/app/admin/projects/[id]/tracking/stages/[stageId]/page.tsx",
    ],
    productSurfaceKind: "workspace",
    workflowOwner: "project_tracking_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: "admin-project-tracking-workspace",
    nestedChildren: [
      "admin-project-tracking-item-workspace",
      "admin-project-tracking-items-collection",
      "admin-project-tracking-item-form",
    ],
  }),
  defineProductSurfaceIdentity({
    id: "admin-project-tracking-item-workspace",
    scope: "admin_route",
    route: "/admin/projects/[id]/tracking/items/[itemId]",
    sourceFiles: [
      "src/app/admin/projects/[id]/tracking/items/[itemId]/page.tsx",
    ],
    productSurfaceKind: "workspace",
    workflowOwner: "project_tracking_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: "admin-project-tracking-stage-workspace",
    nestedChildren: [
      "admin-project-tracking-updates-collection",
      "admin-project-tracking-update-form",
    ],
  }),
  // Admin route surfaces: reports, SEO, settings, integrations, and identity.
  defineProductSurfaceIdentity({
    id: "admin-reports-hub",
    scope: "admin_route",
    route: "/admin/reports",
    sourceFiles: ["src/app/admin/reports/page.tsx"],
    productSurfaceKind: "navigation_hub",
    workflowOwner: "reports_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: null,
    nestedChildren: [
      "admin-report-detail",
      "admin-topics-without-image-report",
    ],
  }),
  defineProductSurfaceIdentity({
    id: "admin-report-detail",
    scope: "admin_route",
    route: "/admin/reports/[report]",
    sourceFiles: ["src/app/admin/reports/[report]/page.tsx"],
    productSurfaceKind: "analytical_report",
    workflowOwner: "reports_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: "admin-reports-hub",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-topics-without-image-report",
    scope: "admin_route",
    route: "/admin/reports/topics-without-image",
    sourceFiles: ["src/app/admin/reports/topics-without-image/page.tsx"],
    productSurfaceKind: "analytical_report",
    workflowOwner: "media_catalog_domain",
    runtimeOwners: ["collection_runtime", "data_runtime"],
    nestedParent: "admin-reports-hub",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-seo-meta-form",
    scope: "admin_route",
    route: "/admin/seo/meta-manager",
    sourceFiles: ["src/app/admin/seo/meta-manager/page.tsx"],
    productSurfaceKind: "form",
    workflowOwner: "seo_metadata_domain",
    runtimeOwners: ["form_runtime", "feedback_runtime", "confirmation_runtime"],
    nestedParent: null,
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-seo-redirects-collection",
    scope: "admin_route",
    route: "/admin/seo/redirects",
    sourceFiles: ["src/app/admin/seo/redirects/page.tsx"],
    productSurfaceKind: "management_collection",
    workflowOwner: "seo_redirect_domain",
    runtimeOwners: [
      "collection_runtime",
      "data_runtime",
      "feedback_runtime",
      "confirmation_runtime",
    ],
    nestedParent: null,
    nestedChildren: ["admin-seo-redirect-form"],
  }),
  defineProductSurfaceIdentity({
    id: "admin-sitemap-console",
    scope: "admin_route",
    route: "/admin/seo/sitemap",
    sourceFiles: ["src/app/admin/seo/sitemap/page.tsx"],
    productSurfaceKind: "operational_console",
    workflowOwner: "seo_diagnostics_domain",
    runtimeOwners: ["feedback_runtime", "confirmation_runtime"],
    nestedParent: null,
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-appearance-placeholder",
    scope: "admin_route",
    route: "/admin/settings/appearance",
    sourceFiles: ["src/app/admin/settings/appearance/page.tsx"],
    productSurfaceKind: "placeholder",
    workflowOwner: "settings_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: null,
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-general-settings-workspace",
    scope: "admin_route",
    route: "/admin/settings/general",
    sourceFiles: ["src/app/admin/settings/general/page.tsx"],
    productSurfaceKind: "workspace",
    workflowOwner: "settings_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: null,
    nestedChildren: [
      "admin-company-identity-form",
      "admin-maintenance-mode-console",
    ],
  }),
  defineProductSurfaceIdentity({
    id: "admin-integrations-hub",
    scope: "admin_route",
    route: "/admin/settings/integrations",
    sourceFiles: ["src/app/admin/settings/integrations/page.tsx"],
    productSurfaceKind: "navigation_hub",
    workflowOwner: "integrations_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: null,
    nestedChildren: [
      "admin-integration-console",
      "admin-integrations-server-console",
    ],
  }),
  defineProductSurfaceIdentity({
    id: "admin-integration-console",
    scope: "admin_route",
    route: "/admin/settings/integrations/[integration]",
    sourceFiles: ["src/app/admin/settings/integrations/[integration]/page.tsx"],
    productSurfaceKind: "operational_console",
    workflowOwner: "integrations_domain",
    runtimeOwners: ["feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-integrations-hub",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-integrations-server-console",
    scope: "admin_route",
    route: "/admin/settings/integrations/server-configuration",
    sourceFiles: [
      "src/app/admin/settings/integrations/server-configuration/page.tsx",
    ],
    productSurfaceKind: "operational_console",
    workflowOwner: "integrations_domain",
    runtimeOwners: ["feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-integrations-hub",
    nestedChildren: ["admin-integrations-server-credentials-form"],
  }),
  defineProductSurfaceIdentity({
    id: "admin-media-settings-workspace",
    scope: "admin_route",
    route: "/admin/settings/media",
    sourceFiles: ["src/app/admin/settings/media/page.tsx"],
    productSurfaceKind: "workspace",
    workflowOwner: "settings_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: null,
    nestedChildren: [
      "admin-media-settings-form",
      "admin-media-recovery-console",
    ],
  }),
  defineProductSurfaceIdentity({
    id: "admin-security-console",
    scope: "admin_route",
    route: "/admin/settings/security",
    sourceFiles: ["src/app/admin/settings/security/page.tsx"],
    productSurfaceKind: "operational_console",
    workflowOwner: "security_domain",
    runtimeOwners: ["feedback_runtime", "confirmation_runtime"],
    nestedParent: null,
    nestedChildren: [
      "admin-security-password-form",
      "admin-security-account-form",
      "admin-security-sessions-console",
    ],
  }),
  defineProductSurfaceIdentity({
    id: "admin-theme-placeholder",
    scope: "admin_route",
    route: "/admin/settings/theme",
    sourceFiles: ["src/app/admin/settings/theme/page.tsx"],
    productSurfaceKind: "placeholder",
    workflowOwner: "settings_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: null,
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-users-roles-collection",
    scope: "admin_route",
    route: "/admin/users-roles",
    sourceFiles: ["src/app/admin/users-roles/page.tsx"],
    productSurfaceKind: "management_collection",
    workflowOwner: "identity_access_domain",
    runtimeOwners: [
      "collection_runtime",
      "data_runtime",
      "feedback_runtime",
      "confirmation_runtime",
    ],
    nestedParent: null,
    nestedChildren: ["admin-user-form"],
  }),
  // Public route surfaces.
  defineProductSurfaceIdentity({
    id: "public-home-content",
    scope: "public_route",
    route: "/",
    sourceFiles: ["src/app/(site)/page.tsx"],
    productSurfaceKind: "public_content_page",
    workflowOwner: "public_page_composition_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: null,
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "public-about-content",
    scope: "public_route",
    route: "/about",
    sourceFiles: ["src/app/(site)/about/page.tsx"],
    productSurfaceKind: "public_content_page",
    workflowOwner: "public_page_composition_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: null,
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "public-contact-content",
    scope: "public_route",
    route: "/contact",
    sourceFiles: ["src/app/(site)/contact/page.tsx"],
    productSurfaceKind: "public_content_page",
    workflowOwner: "public_page_composition_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: null,
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "public-dynamic-cms-content",
    scope: "public_route",
    route: "/[...slug]",
    sourceFiles: ["src/app/(site)/[...slug]/page.tsx"],
    productSurfaceKind: "public_content_page",
    workflowOwner: "public_page_composition_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: null,
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "public-media-center-hub",
    scope: "public_route",
    route: "/media-center",
    sourceFiles: ["src/app/(site)/media-center/page.tsx"],
    productSurfaceKind: "navigation_hub",
    workflowOwner: "public_media_center_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: null,
    nestedChildren: [
      "public-gallery-discovery",
      "public-news-discovery",
      "public-press-discovery",
      "public-site-updates-discovery",
      "public-videos-discovery",
    ],
  }),
  defineProductSurfaceIdentity({
    id: "public-gallery-discovery",
    scope: "public_route",
    route: "/media-center/gallery",
    sourceFiles: ["src/app/(site)/media-center/gallery/page.tsx"],
    productSurfaceKind: "public_discovery",
    workflowOwner: "public_media_center_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: "public-media-center-hub",
    nestedChildren: ["public-gallery-detail"],
  }),
  defineProductSurfaceIdentity({
    id: "public-gallery-detail",
    scope: "public_route",
    route: "/media-center/gallery/[slug]",
    sourceFiles: ["src/app/(site)/media-center/gallery/[slug]/page.tsx"],
    productSurfaceKind: "public_detail",
    workflowOwner: "public_media_center_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: "public-gallery-discovery",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "public-news-discovery",
    scope: "public_route",
    route: "/media-center/news",
    sourceFiles: ["src/app/(site)/media-center/news/page.tsx"],
    productSurfaceKind: "public_discovery",
    workflowOwner: "public_media_center_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: "public-media-center-hub",
    nestedChildren: ["public-news-detail"],
  }),
  defineProductSurfaceIdentity({
    id: "public-news-detail",
    scope: "public_route",
    route: "/media-center/news/[slug]",
    sourceFiles: ["src/app/(site)/media-center/news/[slug]/page.tsx"],
    productSurfaceKind: "public_detail",
    workflowOwner: "public_media_center_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: "public-news-discovery",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "public-press-discovery",
    scope: "public_route",
    route: "/media-center/press",
    sourceFiles: ["src/app/(site)/media-center/press/page.tsx"],
    productSurfaceKind: "public_discovery",
    workflowOwner: "public_media_center_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: "public-media-center-hub",
    nestedChildren: ["public-press-detail"],
  }),
  defineProductSurfaceIdentity({
    id: "public-press-detail",
    scope: "public_route",
    route: "/media-center/press/[slug]",
    sourceFiles: ["src/app/(site)/media-center/press/[slug]/page.tsx"],
    productSurfaceKind: "public_detail",
    workflowOwner: "public_media_center_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: "public-press-discovery",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "public-site-updates-discovery",
    scope: "public_route",
    route: "/media-center/site-updates",
    sourceFiles: ["src/app/(site)/media-center/site-updates/page.tsx"],
    productSurfaceKind: "public_discovery",
    workflowOwner: "public_media_center_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: "public-media-center-hub",
    nestedChildren: ["public-site-updates-detail"],
  }),
  defineProductSurfaceIdentity({
    id: "public-site-updates-detail",
    scope: "public_route",
    route: "/media-center/site-updates/[slug]",
    sourceFiles: ["src/app/(site)/media-center/site-updates/[slug]/page.tsx"],
    productSurfaceKind: "public_detail",
    workflowOwner: "public_media_center_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: "public-site-updates-discovery",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "public-videos-discovery",
    scope: "public_route",
    route: "/media-center/videos",
    sourceFiles: ["src/app/(site)/media-center/videos/page.tsx"],
    productSurfaceKind: "public_discovery",
    workflowOwner: "public_media_center_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: "public-media-center-hub",
    nestedChildren: ["public-videos-detail"],
  }),
  defineProductSurfaceIdentity({
    id: "public-videos-detail",
    scope: "public_route",
    route: "/media-center/videos/[slug]",
    sourceFiles: ["src/app/(site)/media-center/videos/[slug]/page.tsx"],
    productSurfaceKind: "public_detail",
    workflowOwner: "public_media_center_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: "public-videos-discovery",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "public-projects-discovery",
    scope: "public_route",
    route: "/projects",
    sourceFiles: ["src/app/(site)/projects/page.tsx"],
    productSurfaceKind: "public_discovery",
    workflowOwner: "public_projects_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: null,
    nestedChildren: ["public-project-detail"],
  }),
  defineProductSurfaceIdentity({
    id: "public-project-detail",
    scope: "public_route",
    route: "/projects/[slug]",
    sourceFiles: ["src/app/(site)/projects/[slug]/page.tsx"],
    productSurfaceKind: "public_detail",
    workflowOwner: "public_projects_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: "public-projects-discovery",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "public-topics-discovery",
    scope: "public_route",
    route: "/topics",
    sourceFiles: ["src/app/(site)/topics/page.tsx"],
    productSurfaceKind: "public_discovery",
    workflowOwner: "public_content_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: null,
    nestedChildren: ["public-topic-detail"],
  }),
  defineProductSurfaceIdentity({
    id: "public-topic-detail",
    scope: "public_route",
    route: "/topics/[slug]",
    sourceFiles: ["src/app/(site)/topics/[slug]/page.tsx"],
    productSurfaceKind: "public_detail",
    workflowOwner: "public_content_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: "public-topics-discovery",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "public-project-tracking-entry",
    scope: "public_route",
    route: "/track-your-project",
    sourceFiles: ["src/app/(site)/track-your-project/page.tsx"],
    productSurfaceKind: "customer_self_service",
    workflowOwner: "public_project_tracking_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: null,
    nestedChildren: ["public-project-tracking-detail"],
  }),
  defineProductSurfaceIdentity({
    id: "public-project-tracking-detail",
    scope: "public_route",
    route: "/track-your-project/[slug]",
    sourceFiles: ["src/app/(site)/track-your-project/[slug]/page.tsx"],
    productSurfaceKind: "customer_self_service",
    workflowOwner: "public_project_tracking_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: "public-project-tracking-entry",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "public-maintenance-gateway",
    scope: "public_route",
    route: "/maintenance",
    sourceFiles: ["src/app/maintenance/page.tsx"],
    productSurfaceKind: "system_gateway",
    workflowOwner: "maintenance_access_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: null,
    nestedChildren: ["public-maintenance-authentication"],
  }),
  // Nested product surfaces owned by existing route surfaces.
  defineProductSurfaceIdentity({
    id: "admin-dashboard-recent-content",
    scope: "nested_surface",
    route: null,
    sourceFiles: ["src/components/admin/dashboard/AdminDashboardView.tsx"],
    productSurfaceKind: "dashboard",
    workflowOwner: "dashboard_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: "admin-dashboard",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-media-usage-panel",
    scope: "nested_surface",
    route: null,
    sourceFiles: [
      "src/components/admin/media-intelligence/MediaUsagePanel.tsx",
    ],
    productSurfaceKind: "asset_library",
    workflowOwner: "media_catalog_domain",
    runtimeOwners: ["feedback_runtime"],
    nestedParent: "admin-media-library",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-breadcrumb-block-create-form",
    scope: "nested_surface",
    route: null,
    sourceFiles: [
      "src/components/admin/page-blocks/BlockModuleManagerClient.tsx",
    ],
    productSurfaceKind: "form",
    workflowOwner: "block_template_domain",
    runtimeOwners: ["form_runtime", "feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-breadcrumb-blocks-collection",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-cards-block-create-form",
    scope: "nested_surface",
    route: null,
    sourceFiles: [
      "src/components/admin/page-blocks/BlockModuleManagerClient.tsx",
    ],
    productSurfaceKind: "form",
    workflowOwner: "block_template_domain",
    runtimeOwners: ["form_runtime", "feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-cards-blocks-collection",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-content-block-create-form",
    scope: "nested_surface",
    route: null,
    sourceFiles: [
      "src/app/admin/pages-blocks/blocks/content/ContentBlocksTableClient.tsx",
    ],
    productSurfaceKind: "form",
    workflowOwner: "block_template_domain",
    runtimeOwners: ["form_runtime", "feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-content-blocks-collection",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-cta-block-create-form",
    scope: "nested_surface",
    route: null,
    sourceFiles: [
      "src/components/admin/page-blocks/BlockModuleManagerClient.tsx",
    ],
    productSurfaceKind: "form",
    workflowOwner: "block_template_domain",
    runtimeOwners: ["form_runtime", "feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-cta-blocks-collection",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-feed-block-create-form",
    scope: "nested_surface",
    route: null,
    sourceFiles: [
      "src/components/admin/page-blocks/BlockModuleManagerClient.tsx",
    ],
    productSurfaceKind: "form",
    workflowOwner: "block_template_domain",
    runtimeOwners: ["form_runtime", "feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-feed-blocks-collection",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-featured-block-create-form",
    scope: "nested_surface",
    route: null,
    sourceFiles: [
      "src/components/admin/page-blocks/BlockModuleManagerClient.tsx",
    ],
    productSurfaceKind: "form",
    workflowOwner: "block_template_domain",
    runtimeOwners: ["form_runtime", "feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-featured-blocks-collection",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-hero-block-create-form",
    scope: "nested_surface",
    route: null,
    sourceFiles: [
      "src/app/admin/pages-blocks/blocks/hero/HeroManagerClient.tsx",
    ],
    productSurfaceKind: "form",
    workflowOwner: "block_template_domain",
    runtimeOwners: ["form_runtime", "feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-hero-blocks-collection",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-menu-quick-create-form",
    scope: "nested_surface",
    route: null,
    sourceFiles: ["src/app/admin/pages-blocks/menus/AddMenuPanelClient.tsx"],
    productSurfaceKind: "form",
    workflowOwner: "menu_domain",
    runtimeOwners: ["form_runtime", "feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-menus-collection",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-menu-items-collection",
    scope: "nested_surface",
    route: null,
    sourceFiles: ["src/app/admin/pages-blocks/menus/MenuItemsTableClient.tsx"],
    productSurfaceKind: "management_collection",
    workflowOwner: "menu_domain",
    runtimeOwners: [
      "collection_runtime",
      "feedback_runtime",
      "confirmation_runtime",
    ],
    nestedParent: "admin-menu-builder",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-menu-item-form",
    scope: "nested_surface",
    route: null,
    sourceFiles: ["src/app/admin/pages-blocks/menus/MenuItemForm.tsx"],
    productSurfaceKind: "form",
    workflowOwner: "menu_domain",
    runtimeOwners: ["feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-menu-builder",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-page-quick-create-form",
    scope: "nested_surface",
    route: null,
    sourceFiles: ["src/app/admin/pages-blocks/pages/CreatePageModal.tsx"],
    productSurfaceKind: "form",
    workflowOwner: "page_definition_domain",
    runtimeOwners: ["form_runtime", "feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-page-definitions-collection",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-page-composition-builder",
    scope: "nested_surface",
    route: null,
    sourceFiles: [
      "src/app/admin/pages-blocks/pages/[id]/PageBlocksClient.tsx",
      "src/app/admin/pages-blocks/pages/[id]/PageLayoutManager.tsx",
    ],
    productSurfaceKind: "builder",
    workflowOwner: "page_composition_domain",
    runtimeOwners: ["feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-page-composition-workspace",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-page-block-assignments-collection",
    scope: "nested_surface",
    route: null,
    sourceFiles: [
      "src/app/admin/pages-blocks/pages/[id]/page-blocks/PageBlocksAssignmentsGrid.tsx",
    ],
    productSurfaceKind: "management_collection",
    workflowOwner: "page_composition_domain",
    runtimeOwners: [
      "collection_runtime",
      "feedback_runtime",
      "confirmation_runtime",
    ],
    nestedParent: "admin-page-composition-workspace",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-page-block-assignment-form",
    scope: "nested_surface",
    route: null,
    sourceFiles: [
      "src/app/admin/pages-blocks/pages/[id]/page-blocks/PageBlocksAssignModal.tsx",
    ],
    productSurfaceKind: "form",
    workflowOwner: "page_composition_domain",
    runtimeOwners: ["feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-page-composition-workspace",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-page-seo-form",
    scope: "nested_surface",
    route: null,
    sourceFiles: ["src/app/admin/pages-blocks/pages/[id]/PageSeoPanel.tsx"],
    productSurfaceKind: "form",
    workflowOwner: "seo_metadata_domain",
    runtimeOwners: ["feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-page-composition-workspace",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-footer-fixed-slots-builder",
    scope: "nested_surface",
    route: null,
    sourceFiles: ["src/app/admin/pages-blocks/footer/FooterBuilderEditors.tsx"],
    productSurfaceKind: "builder",
    workflowOwner: "footer_domain",
    runtimeOwners: ["feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-footer-builder",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-footer-manual-links-collection",
    scope: "nested_surface",
    route: null,
    sourceFiles: ["src/app/admin/pages-blocks/footer/FooterLinksDataGrid.tsx"],
    productSurfaceKind: "management_collection",
    workflowOwner: "footer_domain",
    runtimeOwners: ["feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-footer-builder",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-footer-link-form",
    scope: "nested_surface",
    route: null,
    sourceFiles: ["src/app/admin/pages-blocks/footer/FooterBuilderEditors.tsx"],
    productSurfaceKind: "form",
    workflowOwner: "footer_domain",
    runtimeOwners: ["feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-footer-builder",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-governorate-form",
    scope: "nested_surface",
    route: null,
    sourceFiles: [
      "src/app/admin/projects/locations/ProjectLocationFormModal.tsx",
    ],
    productSurfaceKind: "form",
    workflowOwner: "project_location_domain",
    runtimeOwners: ["form_runtime", "feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-governorates-collection",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-city-form",
    scope: "nested_surface",
    route: null,
    sourceFiles: [
      "src/app/admin/projects/locations/ProjectLocationFormModal.tsx",
    ],
    productSurfaceKind: "form",
    workflowOwner: "project_location_domain",
    runtimeOwners: ["form_runtime", "feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-cities-collection",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-district-form",
    scope: "nested_surface",
    route: null,
    sourceFiles: [
      "src/app/admin/projects/locations/ProjectLocationFormModal.tsx",
    ],
    productSurfaceKind: "form",
    workflowOwner: "project_location_domain",
    runtimeOwners: ["form_runtime", "feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-districts-collection",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-sub-district-form",
    scope: "nested_surface",
    route: null,
    sourceFiles: [
      "src/app/admin/projects/locations/ProjectLocationFormModal.tsx",
    ],
    productSurfaceKind: "form",
    workflowOwner: "project_location_domain",
    runtimeOwners: ["form_runtime", "feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-sub-districts-collection",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-project-tracking-stages-collection",
    scope: "nested_surface",
    route: null,
    sourceFiles: [
      "src/components/admin/projects/tracking/TrackingCollections.tsx",
    ],
    productSurfaceKind: "management_collection",
    workflowOwner: "project_tracking_domain",
    runtimeOwners: ["collection_runtime", "data_runtime", "feedback_runtime"],
    nestedParent: "admin-project-tracking-workspace",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-project-tracking-profile-form",
    scope: "nested_surface",
    route: null,
    sourceFiles: ["src/components/admin/projects/tracking/TrackingForms.tsx"],
    productSurfaceKind: "form",
    workflowOwner: "project_tracking_domain",
    runtimeOwners: ["form_runtime", "feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-project-tracking-workspace",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-project-tracking-stage-form",
    scope: "nested_surface",
    route: null,
    sourceFiles: ["src/components/admin/projects/tracking/TrackingForms.tsx"],
    productSurfaceKind: "form",
    workflowOwner: "project_tracking_domain",
    runtimeOwners: ["form_runtime", "feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-project-tracking-workspace",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-project-tracking-items-collection",
    scope: "nested_surface",
    route: null,
    sourceFiles: [
      "src/components/admin/projects/tracking/TrackingCollections.tsx",
    ],
    productSurfaceKind: "management_collection",
    workflowOwner: "project_tracking_domain",
    runtimeOwners: ["collection_runtime", "data_runtime", "feedback_runtime"],
    nestedParent: "admin-project-tracking-stage-workspace",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-project-tracking-item-form",
    scope: "nested_surface",
    route: null,
    sourceFiles: ["src/components/admin/projects/tracking/TrackingForms.tsx"],
    productSurfaceKind: "form",
    workflowOwner: "project_tracking_domain",
    runtimeOwners: ["form_runtime", "feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-project-tracking-stage-workspace",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-project-tracking-updates-collection",
    scope: "nested_surface",
    route: null,
    sourceFiles: [
      "src/components/admin/projects/tracking/TrackingCollections.tsx",
    ],
    productSurfaceKind: "management_collection",
    workflowOwner: "project_tracking_domain",
    runtimeOwners: ["collection_runtime", "data_runtime", "feedback_runtime"],
    nestedParent: "admin-project-tracking-item-workspace",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-project-tracking-update-form",
    scope: "nested_surface",
    route: null,
    sourceFiles: [
      "src/components/admin/projects/tracking/TrackingForms.tsx",
      "src/components/admin/projects/tracking/TrackingVideoFields.tsx",
    ],
    productSurfaceKind: "form",
    workflowOwner: "project_tracking_domain",
    runtimeOwners: ["form_runtime", "feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-project-tracking-item-workspace",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-seo-redirect-form",
    scope: "nested_surface",
    route: null,
    sourceFiles: ["src/app/admin/seo/redirects/RedirectFormModal.tsx"],
    productSurfaceKind: "form",
    workflowOwner: "seo_redirect_domain",
    runtimeOwners: ["form_runtime", "feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-seo-redirects-collection",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-company-identity-form",
    scope: "nested_surface",
    route: null,
    sourceFiles: ["src/app/admin/settings/general/CompanyIdentityPanel.tsx"],
    productSurfaceKind: "form",
    workflowOwner: "settings_domain",
    runtimeOwners: ["form_runtime", "feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-general-settings-workspace",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-maintenance-mode-console",
    scope: "nested_surface",
    route: null,
    sourceFiles: ["src/app/admin/settings/general/MaintenanceModePanel.tsx"],
    productSurfaceKind: "operational_console",
    workflowOwner: "maintenance_access_domain",
    runtimeOwners: ["feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-general-settings-workspace",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-integrations-server-credentials-form",
    scope: "nested_surface",
    route: null,
    sourceFiles: [
      "src/components/admin/integrations/IntegrationsServerConfiguration.tsx",
    ],
    productSurfaceKind: "form",
    workflowOwner: "integrations_domain",
    runtimeOwners: ["feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-integrations-server-console",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-media-settings-form",
    scope: "nested_surface",
    route: null,
    sourceFiles: ["src/app/admin/settings/media/MediaSettingsPanel.tsx"],
    productSurfaceKind: "form",
    workflowOwner: "settings_domain",
    runtimeOwners: ["feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-media-settings-workspace",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-media-recovery-console",
    scope: "nested_surface",
    route: null,
    sourceFiles: ["src/app/admin/settings/media/MediaRecoveryCenter.tsx"],
    productSurfaceKind: "operational_console",
    workflowOwner: "media_recovery_domain",
    runtimeOwners: ["feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-media-settings-workspace",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-security-password-form",
    scope: "nested_surface",
    route: null,
    sourceFiles: ["src/app/admin/settings/security/SecuritySettingsClient.tsx"],
    productSurfaceKind: "form",
    workflowOwner: "security_domain",
    runtimeOwners: ["feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-security-console",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-security-account-form",
    scope: "nested_surface",
    route: null,
    sourceFiles: ["src/app/admin/settings/security/SecuritySettingsClient.tsx"],
    productSurfaceKind: "form",
    workflowOwner: "security_domain",
    runtimeOwners: ["feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-security-console",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-security-sessions-console",
    scope: "nested_surface",
    route: null,
    sourceFiles: ["src/app/admin/settings/security/SecuritySettingsClient.tsx"],
    productSurfaceKind: "operational_console",
    workflowOwner: "security_domain",
    runtimeOwners: ["feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-security-console",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "admin-user-form",
    scope: "nested_surface",
    route: null,
    sourceFiles: ["src/app/admin/users-roles/AdminUserFormModal.tsx"],
    productSurfaceKind: "form",
    workflowOwner: "identity_access_domain",
    runtimeOwners: ["form_runtime", "feedback_runtime", "confirmation_runtime"],
    nestedParent: "admin-users-roles-collection",
    nestedChildren: [],
  }),
  defineProductSurfaceIdentity({
    id: "public-maintenance-authentication",
    scope: "nested_surface",
    route: null,
    sourceFiles: ["src/app/maintenance/MaintenanceLoginForm.tsx"],
    productSurfaceKind: "authentication_flow",
    workflowOwner: "maintenance_access_domain",
    runtimeOwners: ["not_applicable"],
    nestedParent: "public-maintenance-gateway",
    nestedChildren: [],
  }),
] as const satisfies readonly ProductSurfaceIdentity[];
