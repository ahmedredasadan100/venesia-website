"use client";

import {
  ADMIN_FORM_CONTROL_HEIGHT_CLASS_NAMES,
  adminFormTextareaClassName,
} from "../../../../lib/admin/admin-ui-styles";
import {
  ModuleEditorField,
  ModuleEditorFieldGrid,
  ModuleEditorVisibilityAlignRow,
} from "../ModuleEditorPresentation";
import { AdminModuleTabIcon } from "../../ui/AdminModuleTabs";

import { fieldClassName } from "../../../../lib/page-blocks/admin-utils";
import {
  resolvePageBlockTextFormat,
  type AboutApproachModuleConfig,
} from "../../../../lib/page-blocks/configs";

type AboutApproachModuleEditorProps = {
  config: AboutApproachModuleConfig;
};

export default function AboutApproachModuleEditor({ config }: AboutApproachModuleEditorProps) {
  const eyebrowFormat = resolvePageBlockTextFormat(config, "eyebrow");
  const titleFormat = resolvePageBlockTextFormat(config, "title", { bold: true });
  return (
    <ModuleEditorFieldGrid presentation="plain">
      <ModuleEditorField nature="short-text" span={6}>
        <ModuleEditorVisibilityAlignRow label="النص التمهيدي" icon={<AdminModuleTabIcon name="content" />} showName="show_eyebrow" boldName="eyebrow_bold" alignmentName="eyebrow_alignment" showDefault={eyebrowFormat.visible} boldDefault={eyebrowFormat.bold} alignmentDefault={eyebrowFormat.alignment}>
          <input name="eyebrow" aria-label="النص التمهيدي" defaultValue={config.eyebrow ?? ""} className={fieldClassName()} />
        </ModuleEditorVisibilityAlignRow>
      </ModuleEditorField>
      <ModuleEditorField nature="short-description" span={6}>
        <ModuleEditorVisibilityAlignRow label="العنوان — النص الكامل" icon={<AdminModuleTabIcon name="content" />} showName="show_title" boldName="title_bold" alignmentName="title_alignment" showDefault={titleFormat.visible} boldDefault={titleFormat.bold} alignmentDefault={titleFormat.alignment}>
          <textarea
            name="title"
            aria-label="العنوان — النص الكامل"
            defaultValue={config.title ?? ""}
            rows={2}
            className={adminFormTextareaClassName(`block ${ADMIN_FORM_CONTROL_HEIGHT_CLASS_NAMES.default} field-sizing-fixed resize-y overflow-auto`)}
          />
        </ModuleEditorVisibilityAlignRow>
      </ModuleEditorField>
    </ModuleEditorFieldGrid>
  );
}
