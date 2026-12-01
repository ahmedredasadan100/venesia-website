"use client";

import type { ComponentProps } from "react";
import { ModuleEditorVisibilityAlignRow } from "../../../../../../components/admin/page-blocks/ModuleEditorPresentation";

/** Hero inherits the canonical tools composition; the shared row owns rendering and state. */
export default function HeroVisibilityAlignRow(props: ComponentProps<typeof ModuleEditorVisibilityAlignRow>) {
  return <ModuleEditorVisibilityAlignRow {...props} visibilityPlacement={props.visibilityPlacement ?? "tools"} />;
}
