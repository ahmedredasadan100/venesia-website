"use client";

import Link from "next/link";
import { ADMIN_FORM_STACK_CLASS_NAME } from "../../../../components/admin/ui/AdminForm";

import {
  adminFormFieldClassName,
  adminFormHintClassName,
} from "../../../../lib/admin/admin-ui-styles";
import { linkDefaultFromContainer } from "../../../../lib/admin/links/link-defaults";
import { serializeAdminLink } from "../../../../lib/admin/links/serialize";
import type { AdminLinkValue } from "../../../../lib/admin/links/types";
import { listFooterBlockTypes } from "../../../../lib/footer/footer-block-registry";
import type {
  FooterBlockType,
  FooterContactSlotConfig,
  FooterCustomLinksSlotConfig,
  FooterMediaSlotConfig,
  FooterMenuSlotConfig,
  FooterSlot,
  FooterTextSlotConfig,
} from "../../../../lib/footer/footer-slot-types";

import type { FooterMenuOption, FooterQuickLinkInput } from "./actions";
import {
  FOOTER_BLOCK_TYPE_LABELS,
  FOOTER_MEDIA_SOURCE_LABELS,
  FOOTER_MENU_LOCATION_LABELS,
} from "./footer-builder-labels";
import {
  ContactItemsField,
  ManualLinksField,
  QuickLinksField,
} from "./FooterBuilderEditors";
import {
  AdminFormField,
  AdminFormGrid,
  AdminFormSection,
  AdminFormSwitch,
  AdminLinkField,
  AdminListboxSelect,
} from "../../../../components/admin/ui";

type FooterSlotConfigFieldsProps = {
  slot: FooterSlot;
  onChange: (slot: FooterSlot) => void;
  footerMenuId: number | null;
  quickLinks: FooterQuickLinkInput[];
  menuOptions: FooterMenuOption[];
};

export default function FooterSlotConfigFields({
  slot,
  onChange,
  footerMenuId,
  quickLinks,
  menuOptions,
}: FooterSlotConfigFieldsProps) {
  switch (slot.type) {
    case "text":
      return (
        <TextSlotFields
          config={slot.config as FooterTextSlotConfig}
          onChange={(config) => onChange({ ...slot, type: "text", config })}
        />
      );
    case "menu":
      return (
        <MenuSlotFields
          config={slot.config as FooterMenuSlotConfig}
          onChange={(config) => onChange({ ...slot, type: "menu", config })}
          footerMenuId={footerMenuId}
          quickLinks={quickLinks}
          menuOptions={menuOptions}
        />
      );
    case "contact":
      return (
        <ContactSlotFields
          config={slot.config as FooterContactSlotConfig}
          onChange={(config) => onChange({ ...slot, type: "contact", config })}
        />
      );
    case "media":
      return (
        <MediaSlotFields
          config={slot.config as FooterMediaSlotConfig}
          onChange={(config) => onChange({ ...slot, type: "media", config })}
          menuOptions={menuOptions}
        />
      );
    case "custom_links":
      return (
        <CustomLinksSlotFields
          config={slot.config as FooterCustomLinksSlotConfig}
          onChange={(config) =>
            onChange({ ...slot, type: "custom_links", config })
          }
        />
      );
    default:
      return null;
  }
}

export function BlockTypeSelect({
  value,
  onChange,
}: {
  value: FooterBlockType;
  onChange: (type: FooterBlockType) => void;
}) {
  return (
    <AdminFormField layout="inline" label="نوع البلوك">
      <AdminListboxSelect
        value={value}
        onChange={(next) => onChange(next as FooterBlockType)}
        options={listFooterBlockTypes().map((type) => ({
          value: type,
          label: FOOTER_BLOCK_TYPE_LABELS[type],
        }))}
        ariaLabel="نوع البلوك"
      />
    </AdminFormField>
  );
}

function updateCtaLink(
  config: FooterTextSlotConfig,
  link: AdminLinkValue,
): FooterTextSlotConfig {
  return {
    ...config,
    cta: {
      ...config.cta,
      link: serializeAdminLink(link),
      href: "",
    },
  };
}

function TextSlotFields({
  config,
  onChange,
}: {
  config: FooterTextSlotConfig;
  onChange: (config: FooterTextSlotConfig) => void;
}) {
  return (
    <div className={ADMIN_FORM_STACK_CLASS_NAME}>
      <AdminFormField layout="inline" label="العنوان الرئيسي (Title) — اختياري">
        <input
          value={config.title}
          onChange={(event) =>
            onChange({ ...config, title: event.target.value })
          }
          className={adminFormFieldClassName()}
          dir="rtl"
          placeholder="يُترك فارغًا لإخفاء العنوان الرئيسي"
        />
      </AdminFormField>
      <AdminFormField label="النص / Tagline">
        <textarea
          value={config.body}
          onChange={(event) =>
            onChange({ ...config, body: event.target.value })
          }
          className={`${adminFormFieldClassName()} min-h-24`}
          dir="rtl"
        />
      </AdminFormField>
      <AdminFormSwitch
        label="إظهار أيقونة البراند"
        checked={config.showBrandIcon}
        onChange={(event) =>
          onChange({ ...config, showBrandIcon: event.target.checked })
        }
        surface
      />
      <AdminFormSection title="زر CTA (اختياري)">
        <AdminFormSwitch
          label="تفعيل الزر"
          checked={config.cta.enabled}
          onChange={(event) =>
            onChange({
              ...config,
              cta: { ...config.cta, enabled: event.target.checked },
            })
          }
          surface
          className="mb-3"
        />
        {config.cta.enabled ? (
          <AdminFormGrid columns={2}>
            <AdminFormField layout="inline" label="تسمية الزر">
              <input
                value={config.cta.label}
                onChange={(event) =>
                  onChange({
                    ...config,
                    cta: { ...config.cta, label: event.target.value },
                  })
                }
                className={adminFormFieldClassName()}
                dir="rtl"
              />
            </AdminFormField>
            <div className="md:col-span-2">
              <AdminLinkField
                prefix="footer_text_cta"
                label="الرابط"
                controlledValue={linkDefaultFromContainer(
                  config.cta as Record<string, unknown>,
                )}
                onControlledChange={(link) =>
                  onChange(updateCtaLink(config, link))
                }
              />
            </div>
            <AdminFormField layout="inline" label="الفتح في">
              <AdminListboxSelect
                value={config.cta.target}
                onChange={(value) =>
                  onChange({
                    ...config,
                    cta: { ...config.cta, target: value as "_self" | "_blank" },
                  })
                }
                options={[
                  { value: "_self", label: "نفس النافذة" },
                  { value: "_blank", label: "نافذة جديدة" },
                ]}
                ariaLabel="الفتح في"
              />
            </AdminFormField>
          </AdminFormGrid>
        ) : null}
      </AdminFormSection>
    </div>
  );
}

function MenuSlotFields({
  config,
  onChange,
  footerMenuId,
  quickLinks,
  menuOptions,
}: {
  config: FooterMenuSlotConfig;
  onChange: (config: FooterMenuSlotConfig) => void;
  footerMenuId: number | null;
  quickLinks: FooterQuickLinkInput[];
  menuOptions: FooterMenuOption[];
}) {
  return (
    <div className={ADMIN_FORM_STACK_CLASS_NAME}>
      <p className={adminFormHintClassName()}>
        يعرض قائمة موجودة مسبقًا فقط — إنشاء وتعديل العناصر من{" "}
        <Link
          href="/admin/pages-blocks/menus"
          className="text-[#D8B87A] underline"
        >
          Menus Admin
        </Link>
        .
      </p>
      <AdminFormField layout="inline" label="مصدر القائمة">
        <AdminListboxSelect
          value={config.source}
          onChange={(value) =>
            onChange({
              ...config,
              source: value as FooterMenuSlotConfig["source"],
            })
          }
          options={[
            { value: "location", label: "حسب موقع القائمة" },
            { value: "menu_id", label: "قائمة محددة بالمعرّف" },
          ]}
          ariaLabel="مصدر القائمة"
        />
      </AdminFormField>

      {config.source === "location" ? (
        <>
          <AdminFormField layout="inline" label="موقع القائمة">
            <AdminListboxSelect
              value={config.location}
              onChange={(value) =>
                onChange({
                  ...config,
                  location: value as FooterMenuSlotConfig["location"],
                })
              }
              options={Object.entries(FOOTER_MENU_LOCATION_LABELS).map(
                ([value, label]) => ({ value, label }),
              )}
              ariaLabel="موقع القائمة"
            />
          </AdminFormField>
          <AdminFormField layout="inline" label="قائمة احتياطية">
            <AdminListboxSelect
              value={config.fallbackLocation ?? ""}
              onChange={(value) =>
                onChange({
                  ...config,
                  fallbackLocation: value
                    ? (value as FooterMenuSlotConfig["fallbackLocation"])
                    : null,
                })
              }
              options={[
                { value: "", label: "بدون" },
                ...Object.entries(FOOTER_MENU_LOCATION_LABELS).map(
                  ([value, label]) => ({ value, label }),
                ),
              ]}
              ariaLabel="قائمة احتياطية"
            />
          </AdminFormField>
          {config.location === "footer" ? (
            <QuickLinksField footerMenuId={footerMenuId} links={quickLinks} />
          ) : null}
        </>
      ) : (
        <>
          <AdminFormField layout="inline" label="القائمة">
            <AdminListboxSelect
              value={String(config.menuId ?? "")}
              onChange={(value) =>
                onChange({
                  ...config,
                  menuId: value ? Number(value) : null,
                })
              }
              options={[
                { value: "", label: "اختر قائمة" },
                ...menuOptions.map((menu) => ({
                  value: String(menu.id),
                  label: `${menu.name} (${menu.location})`,
                })),
              ]}
              ariaLabel="القائمة"
            />
          </AdminFormField>
          {config.menuId && config.menuId === footerMenuId ? (
            <QuickLinksField footerMenuId={footerMenuId} links={quickLinks} />
          ) : config.menuId ? (
            <p className={adminFormHintClassName()}>
              لتحرير عناصر هذه القائمة افتح{" "}
              <Link
                href={`/admin/pages-blocks/menus/${config.menuId}`}
                className="text-[#D8B87A] underline"
              >
                محرر القائمة #{config.menuId}
              </Link>
              .
            </p>
          ) : null}
        </>
      )}

      <AdminFormGrid columns={2} presentation="aligned-fields">
        <AdminFormField layout="inline" label="الحد الأقصى للعناصر">
          <input
            type="number"
            min={1}
            value={config.maxItems ?? ""}
            onChange={(event) =>
              onChange({
                ...config,
                maxItems: event.target.value
                  ? Number(event.target.value)
                  : null,
              })
            }
            className={adminFormFieldClassName()}
            placeholder="بدون حد"
          />
        </AdminFormField>
        <AdminFormSwitch
          label="المستوى الأول فقط"
          checked={config.showOnlyTopLevel}
          onChange={(event) =>
            onChange({ ...config, showOnlyTopLevel: event.target.checked })
          }
          embedded
        />
      </AdminFormGrid>
    </div>
  );
}

function ContactSlotFields({
  config,
  onChange,
}: {
  config: FooterContactSlotConfig;
  onChange: (config: FooterContactSlotConfig) => void;
}) {
  return (
    <div className={ADMIN_FORM_STACK_CLASS_NAME}>
      <AdminFormField layout="inline" label="مصدر بيانات التواصل">
        <AdminListboxSelect
          value={config.source}
          onChange={(value) =>
            onChange({
              ...config,
              source: value as FooterContactSlotConfig["source"],
            })
          }
          options={[
            { value: "global", label: "المجموعة العامة (مشتركة)" },
            { value: "custom", label: "مخصص لهذا العمود" },
          ]}
          ariaLabel="مصدر بيانات التواصل"
        />
      </AdminFormField>

      {config.source === "global" ? (
        <div className="rounded-[22px] border border-white/10 bg-white/[0.02] p-4 text-sm leading-7 text-white/62">
          <p>هذا العمود يستخدم المجموعة العامة لبيانات التواصل.</p>
          <p className="mt-2 text-white/45">
            عدّل العناصر من تبويب «بيانات التواصل» في منشئ الفوتر.
          </p>
        </div>
      ) : (
        <ContactItemsField
          items={config.items}
          onChange={(items) => onChange({ ...config, items })}
          hint="عناصر تواصل خاصة بهذا العمود فقط."
        />
      )}
    </div>
  );
}

function MediaSlotFields({
  config,
  onChange,
  menuOptions,
}: {
  config: FooterMediaSlotConfig;
  onChange: (config: FooterMediaSlotConfig) => void;
  menuOptions: FooterMenuOption[];
}) {
  return (
    <div className={ADMIN_FORM_STACK_CLASS_NAME}>
      <AdminFormField layout="inline" label="مصدر الروابط">
        <AdminListboxSelect
          value={config.source}
          onChange={(value) =>
            onChange({
              ...config,
              source: value as FooterMediaSlotConfig["source"],
            })
          }
          options={Object.entries(FOOTER_MEDIA_SOURCE_LABELS).map(
            ([value, label]) => ({ value, label }),
          )}
          ariaLabel="مصدر الروابط"
        />
      </AdminFormField>

      {config.source === "main_submenu" ? (
        <>
          <AdminLinkField
            prefix="footer_media_parent"
            label="عنصر القائمة الأب"
            helperText="يُستخدم لجلب submenu من القائمة الرئيسية تحت هذا المسار."
            controlledValue={linkDefaultFromContainer(
              config as Record<string, unknown>,
              "parentLink",
              "parentHref",
            )}
            onControlledChange={(link) =>
              onChange({
                ...config,
                parentLink: serializeAdminLink(link),
                parentHref: "",
              })
            }
          />
          <p className={adminFormHintClassName()}>
            يقرأ الروابط من submenu تحت هذا المسار في القائمة الرئيسية.{" "}
            <Link
              href="/admin/pages-blocks/menus"
              className="text-[#D8B87A] underline"
            >
              تعديل القوائم
            </Link>
          </p>
        </>
      ) : null}

      {config.source === "menu_id" ? (
        <AdminFormField layout="inline" label="القائمة">
          <AdminListboxSelect
            value={String(config.menuId ?? "")}
            onChange={(value) =>
              onChange({
                ...config,
                menuId: value ? Number(value) : null,
              })
            }
            options={[
              { value: "", label: "اختر قائمة" },
              ...menuOptions.map((menu) => ({
                value: String(menu.id),
                label: `${menu.name} (${menu.location})`,
              })),
            ]}
            ariaLabel="القائمة"
          />
        </AdminFormField>
      ) : null}

      {config.source === "manual" ? (
        <ManualLinksField
          links={config.manualLinks}
          onChange={(manualLinks) => onChange({ ...config, manualLinks })}
        />
      ) : null}

      <AdminFormField layout="inline" label="الحد الأقصى للعناصر">
        <input
          type="number"
          min={1}
          value={config.maxItems ?? ""}
          onChange={(event) =>
            onChange({
              ...config,
              maxItems: event.target.value ? Number(event.target.value) : null,
            })
          }
          className={adminFormFieldClassName()}
          placeholder="بدون حد"
        />
      </AdminFormField>
    </div>
  );
}

function CustomLinksSlotFields({
  config,
  onChange,
}: {
  config: FooterCustomLinksSlotConfig;
  onChange: (config: FooterCustomLinksSlotConfig) => void;
}) {
  return (
    <div className={ADMIN_FORM_STACK_CLASS_NAME}>
      <p className={adminFormHintClassName()}>
        روابط يدوية (Label + URL) تُحفظ داخل إعدادات الفوتر فقط — لا تُكتب في
        القوائم أو menu_items.
      </p>
      <ManualLinksField
        links={config.links}
        onChange={(links) => onChange({ ...config, links })}
      />
    </div>
  );
}
