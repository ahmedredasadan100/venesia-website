import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";

const root = process.cwd();
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

const heroRenderer = read("src/components/sections/DynamicHeroSection.tsx");
const heroAdapter = read("src/lib/projects/project-hero-adapter.ts");
const heroConfig = read("src/lib/page-blocks/projects-hub-config.ts");
const heroConsumer = read(
  "src/components/projects/ProjectsHubCanonicalHero.tsx",
);
const projectRenderer = read(
  "src/components/projects/details/ResidentialProjectDetails.tsx",
);
const commercialProjectRenderer = read(
  "src/components/projects/details/CommercialProjectDetails.tsx",
);
const projectDetailsHero = read(
  "src/components/projects/details/ProjectDetailsHero.tsx",
);
const projectDetailsRoute = read("src/app/(site)/projects/[slug]/page.tsx");
const heroPresentationOwner = read("src/lib/hero/hero-content-controls.ts");
const heroLoader = read("src/lib/load-hero-section.ts");
const heroAdminEditor = read(
  "src/app/admin/pages-blocks/blocks/hero/[id]/HeroEditClient.tsx",
);
const heroAdminActions = read(
  "src/app/admin/pages-blocks/blocks/hero/actions.ts",
);
const projectDistrict = read(
  "src/components/projects/details/ProjectDistrictSection.tsx",
);
const plansRenderer = read(
  "src/components/projects/details/ProjectPlansAndAreasSection.tsx",
);
const deliveryRenderer = read(
  "src/components/projects/details/ProjectDeliverySpecsSection.tsx",
);
const galleries = read(
  "src/components/projects/details/ProjectImageGalleries.tsx",
);
const publicMediaImage = read("src/components/public/PublicMediaImage.tsx");
const publicLoader = read("src/lib/projects/load-published-projects.ts");
const publicMapper = read("src/lib/projects/map-public-project.ts");
const listRenderer = read("src/components/projects/ProjectsListSection.tsx");
const featuredRenderer = read(
  "src/components/projects/ProjectsFeaturedSection.tsx",
);
const mobileProjectOverlays = read(
  "src/components/projects/ProjectCardMobileOverlays.tsx",
);
const projectsTable = read("src/app/admin/projects/ProjectsTableClient.tsx");
const adminPagination = read(
  "src/components/admin/ui/AdminTablePagination.tsx",
);
const header = read(
  "src/components/admin/page-blocks/BlockEditorContextHeader.tsx",
);
const contentEditor = read(
  "src/components/admin/page-blocks/ContentModuleEditClient.tsx",
);
const homeProjectsConfig = read("src/lib/page-blocks/configs.ts");
const homeProjectsMapper = read("src/components/home/home-projects-mappers.ts");
const homeProjectsRenderer = read(
  "src/components/home/HomeProjectsSection.tsx",
);
const homeProjectsEditor = read(
  "src/components/admin/page-blocks/editors/HomeProjectsPlacementEditor.tsx",
);
const contentActions = read(
  "src/app/admin/pages-blocks/blocks/content/actions.ts",
);
const locationMigration = read(
  "sql/migrations/20260729150000_project_admin_schema_parity_forward_fix.sql",
);
const titleMigration = read(
  "sql/migrations/20260817100000_project_section_title_contract.sql",
);
const mediaMigration = read(
  "sql/migrations/20260817101000_media_ordinary_attachment_scope.sql",
);
const safeDeleteMigration = read(
  "sql/migrations/20260725180000_media_delete_reservation_saga.sql",
);
const projectDetailHeroMigration = read(
  "sql/migrations/20260823100000_project_detail_hero_configuration_adoption.sql",
);

assert.equal(
  existsSync(resolve(root, "src/components/projects/ProjectsHubHero.tsx")),
  false,
  "parallel ProjectsHubHero presentation must be retired",
);
assert.match(heroRenderer, /domainSlides/);
assert.match(heroAdapter, /adaptProjectsToHeroSlides/);
assert.match(heroAdapter, /project\.heroImage\.src/);
assert.doesNotMatch(
  heroConfig,
  /arabicName|englishName|heroImage|shortDescription/,
  "Hero config must not copy Project domain data",
);
for (const token of [
  "projectType",
  "limit",
  "heroElementOrder",
  "showCta",
  "ctaAlignment",
  "primaryCtaLabel",
  "projects-hub",
]) {
  assert.ok(heroConfig.includes(token), `Hero contract missing ${token}`);
}
assert.match(heroConsumer, /DynamicHeroSection/);
assert.doesNotMatch(heroConsumer, /BreadcrumbModuleSection/);
assert.doesNotMatch(heroRenderer, /belowTitle|breadcrumb/);
assert.match(
  heroAdapter,
  /sortProjectsByHomepageOrder\(projects\)/,
  "Projects Hero must consume the Projects Domain ordering owner",
);
assert.doesNotMatch(
  heroAdapter,
  /config\.projectReferences/,
  "Projects Hero must not apply parallel project ordering",
);
assert.match(
  heroAdapter,
  /primaryCtaLabel:/,
  "Projects Hero must adopt the shared CTA contract",
);
assert.match(
  heroAdapter,
  /primaryCtaHref:\s*config\.showCta\s*\?\s*getProjectHref\(project\)/,
  "Projects Hero CTA links must resolve from the Project domain",
);
assert.match(
  heroAdapter,
  /showEyebrow:\s*config\.showEyebrow/,
  "Projects Hub Hero must keep its independent location presentation decision in the shared Hero contract",
);
assert.match(
  heroPresentationOwner,
  /HERO_TEMPLATE_VARIANTS[\s\S]*"project-detail"/,
  "Project Detail must be authored by the existing Hero Template pipeline",
);
function assertDomainBackedHeroVariants(source: string) {
  const declarations = [...source.matchAll(/export const HERO_DOMAIN_BACKED_TEMPLATE_VARIANTS\s*=\s*\[([\s\S]*?)\]\s*as const/gu)];
  assert.equal(declarations.length, 1, "One canonical domain-backed Hero variant registry is required");
  const values = declarations[0][1].split(",").map(value => value.trim()).filter(Boolean);
  assert.deepEqual(values, ['"project-detail"', '"projects-hub"'], "Project Detail and Projects Hub retain domain-owned content without copied Project data or extra variants");
  const singleton = source.match(/export function isSingletonHeroTemplateVariant\([\s\S]*?\)\s*:\s*value is HeroSingletonTemplateVariant\s*\{([^}]+)\}/u);
  assert.ok(singleton, "The existing singleton policy remains separate from domain-backed classification");
  assert.equal(singleton[1].trim(), 'return value === "project-detail";', "Projects Hub must not inherit Project Detail singleton lifecycle restrictions");
}
assertDomainBackedHeroVariants(heroPresentationOwner);
const domainRegistry = heroPresentationOwner.match(/export const HERO_DOMAIN_BACKED_TEMPLATE_VARIANTS\s*=\s*\[([\s\S]*?)\]\s*as const/u);
assert.ok(domainRegistry);
for (const [name, body] of [
  ["missing Project Detail", '"projects-hub",'],
  ["missing Projects Hub", '"project-detail",'],
  ["duplicate Projects Hub", '"project-detail", "projects-hub", "projects-hub",'],
  ["unsupported domain variant", '"project-detail", "projects-hub", "internal-page",'],
] as const) {
  const mutant = heroPresentationOwner.replace(domainRegistry[0], domainRegistry[0].replace(domainRegistry[1], body));
  assert.notEqual(mutant, heroPresentationOwner, name + " mutation is effective");
  assert.throws(() => assertDomainBackedHeroVariants(mutant), { name: "AssertionError" }, name);
}
const singletonLeak = heroPresentationOwner.replace('return value === "project-detail";', 'return value === "project-detail" || value === "projects-hub";');
assert.notEqual(singletonLeak, heroPresentationOwner);
assert.throws(() => assertDomainBackedHeroVariants(singletonLeak), { name: "AssertionError" }, "Domain-backed source cannot silently change singleton policy");
assert.match(
  heroLoader,
  /getDomainBackedHeroTemplateState/,
  "the shared Hero loader must own Project Detail presentation reads",
);
assert.match(
  projectDetailsRoute,
  /getDomainBackedHeroTemplateState\("project-detail"\)/,
  "Project Detail route must load Hero Configuration before rendering its consumer",
);
assert.match(
  projectDetailsRoute,
  /getHeroConfig\(projectDetailHeroState\.hero\)/,
  "Project Detail route must resolve the existing shared Hero config contract",
);
for (const token of [
  "showEyebrow",
  "showTitle",
  "showSubtitle",
  "showDescription",
  "showProjectDownloadAction",
  "showProjectTrackingAction",
  "showProjectReservationAction",
  "projectActionOrder",
  "heroElementOrder",
  "imageComposition",
]) {
  assert.ok(
    projectDetailsHero.includes(token),
    `Project Detail Hero adoption missing ${token}`,
  );
}
assert.match(projectRenderer, /presentation=\{heroPresentation\}/);
assert.match(commercialProjectRenderer, /presentation=\{heroPresentation\}/);
assert.match(projectRenderer, /showProjectHero\s*\?/);
assert.match(commercialProjectRenderer, /showProjectHero\s*\?/);
assert.match(projectDetailsHero, /projectDetailsMainClassName/);
assert.match(projectDetailsHero, /showProjectHero \? "" : "pt-\[106px\]"/);
assert.match(projectRenderer, /projectDetailsMainClassName\(showProjectHero\)/);
assert.match(
  commercialProjectRenderer,
  /projectDetailsMainClassName\(showProjectHero\)/,
);
function assertProjectDetailEditorControls(source: string) {
  const tree = ts.createSourceFile("HeroEditClient.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const declarations: ts.VariableDeclaration[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node) && node.name.getText(tree) === "contentTab") declarations.push(node);
    node.forEachChild(visit);
  };
  visit(tree);
  assert.equal(declarations.length, 1, "The existing Hero Admin screen retains one contentTab owner");
  const unwrap = (node: ts.Expression): ts.Expression => ts.isParenthesizedExpression(node) ? unwrap(node.expression) : node;
  const contentTab = declarations[0].initializer && unwrap(declarations[0].initializer);
  assert.ok(contentTab && ts.isConditionalExpression(contentTab));
  assert.equal(contentTab.condition.getText(tree), "isProjectsHub");
  const hub = unwrap(contentTab.whenTrue), detail = unwrap(contentTab.whenFalse);
  const attribute = (node: ts.JsxSelfClosingElement, name: string) => {
    const value = node.attributes.properties.find((prop): prop is ts.JsxAttribute => ts.isJsxAttribute(prop) && prop.name.getText(tree) === name)?.initializer;
    return value && ts.isStringLiteral(value) ? value.text : value && ts.isJsxExpression(value) ? value.expression?.getText(tree) : undefined;
  };
  assert.ok(ts.isJsxSelfClosingElement(hub));
  assert.equal(hub.tagName.getText(tree), "ProjectsHubHeroModuleEditor");
  assert.equal(attribute(hub, "config"), "projectsHubConfig");
  assert.ok(ts.isConditionalExpression(detail), "Projects Hub delegation remains separate from Project Detail controls");
  assert.equal(detail.condition.getText(tree), "isProjectDetail");
  const rows: ts.JsxSelfClosingElement[] = [];
  const visitRows = (node: ts.Node) => {
    if (ts.isJsxSelfClosingElement(node)) {
      assert.notEqual(node.tagName.getText(tree), "HeroTextFieldRow", "Project Detail does not copy domain content into authored text fields");
      if (node.tagName.getText(tree) === "HeroVisibilityAlignRow") rows.push(node);
    }
    node.forEachChild(visitRows);
  };
  visitRows(detail.whenTrue);
  const controls = rows.map(node => ["showName", "alignmentName", "boldName", "showDefault"].map(name => attribute(node, name)));
  assert.deepEqual(controls, [
    ["show_eyebrow", "eyebrow_alignment", "eyebrow_bold", "controls.showEyebrow"],
    ["show_title", "title_alignment", "title_bold", "controls.showTitle"],
    ["show_subtitle", "subtitle_alignment", "subtitle_bold", "controls.showSubtitle"],
    ["show_description", "description_alignment", "description_bold", "controls.showDescription"],
  ], "Project Detail preserves all four domain presentation bindings, native fields, defaults, and order");
}
assertProjectDetailEditorControls(heroAdminEditor);
for (const [name, mutant] of [
  ["lost Project Detail branch", heroAdminEditor.replace(") : isProjectDetail ? (", ") : false ? (")],
  ["lost Projects Hub delegation", heroAdminEditor.replace("config={projectsHubConfig}", "config={config}")],
  ["lost Project Detail visibility binding", heroAdminEditor.replace('showName="show_eyebrow"', 'showName="missing_eyebrow"')],
  ["changed Project Detail visibility default", heroAdminEditor.replace("showDefault={controls.showEyebrow}", "showDefault={false}")],
  ["parallel authored Project Detail content", heroAdminEditor.replace("<HeroVisibilityAlignRow", "<HeroTextFieldRow")],
] as const) {
  assert.notEqual(mutant, heroAdminEditor, name + " mutation is effective");
  assert.throws(() => assertProjectDetailEditorControls(mutant), { name: "AssertionError" }, name);
}
assert.match(
  heroAdminActions,
  /isDomainBackedHeroTemplateVariant\(variant\)[\s\S]*imageComposition: base\.imageComposition/,
  "domain-backed Hero persistence must exclude copied Project content",
);
assert.match(
  heroAdminActions,
  /const status = parseFormStatus\(formData\);[\s\S]*is_visible: status === "published"/,
  "Hero publication must persist the visibility field consumed by the existing replacement RPC",
);
assert.match(
  projectDetailHeroMigration,
  /hero_templates_project_detail_singleton_idx/,
  "Project Detail Hero must have one canonical Hero Configuration",
);
assert.match(
  projectDetailHeroMigration,
  /source_type = 'domain-backed'/,
  "Project Detail Hero content ownership must stay explicit",
);
assert.match(
  projectDistrict,
  /\{location\.label\}/,
  "Project District must read the raw Project-owned detailed address",
);
assert.match(
  projectDistrict,
  /hierarchy\.map/,
  "Project District presenter must own rendering of the location hierarchy",
);
assert.doesNotMatch(
  projectRenderer,
  /showDistrictLocationLabel|showLocationLabel=/,
  "Project Detail must not retain an unmanaged parallel location decision",
);

for (const source of [
  homeProjectsConfig,
  homeProjectsMapper,
  homeProjectsRenderer,
]) {
  assert.match(
    source,
    /showProjectLocation/,
    "Home Project Cards must carry their existing module presentation decision end-to-end",
  );
}
assert.match(
  homeProjectsConfig,
  /readShowFlag\(\s*"showProjectLocation",\s*"show_project_location",?\s*\)/,
  "Home Project Cards must preserve legacy visible defaults while reading the persisted presentation flag",
);
assert.match(
  homeProjectsEditor,
  /name="show_project_location"/,
  "Home Project Cards must expose their location presentation decision in the existing editor",
);
assert.match(
  contentActions,
  /showProjectLocation:\s*parseFormBoolean\(\s*formData,\s*"show_project_location",\s*false,?\s*\)/,
  "Home Project Cards must persist the presentation decision through the existing module config owner",
);
assert.match(
  homeProjectsRenderer,
  /showProjectLocation\s*\?\s*project\.location\.label\s*:\s*null/,
  "Home Project Cards must apply their own presentation decision to Project-owned data",
);
for (const source of [listRenderer, featuredRenderer, mobileProjectOverlays]) {
  assert.match(
    source,
    /show(Project)?Location/,
    "Projects listing and featured cards must keep their existing consumer-owned location decision",
  );
}
assert.match(
  heroRenderer,
  /PublicArtDirectedMediaImage/,
  "art-directed Hero images must adopt the shared public image owner",
);
assert.match(
  publicMediaImage,
  /onError=\{\(\) => setFailedSourceKey\(sourceKey\)\}/,
  "the shared public image owner must fall back after an art-directed source fails",
);
assert.match(
  heroRenderer,
  /setPreparedSlideIndexes\(new Set\(\[safeIndex, nextIndex\]\)\)/,
  "Hero image preparation must replace its bounded window instead of accumulating slides",
);
assert.match(publicMediaImage, /PUBLIC_MEDIA_IMAGE_FALLBACK/);

for (const field of [
  "location_title",
  "overview_title",
  "plans_title",
  "delivery_title",
  "gallery_title",
]) {
  assert.ok(titleMigration.includes(field), `Migration missing ${field}`);
}
assert.match(titleMigration, /alter column overview_title drop not null/);
assert.match(titleMigration, /alter column delivery_title drop not null/);
assert.match(titleMigration, /NULL\/blank renders no heading/);
for (const hardCodedCopy of [
  "اختيارات واضحة لمساحات مدروسة",
  "كل مساحة هنا لها توزيع عملي",
  "مواصفات التنفيذ والتسليم",
]) {
  assert.equal(
    [projectRenderer, plansRenderer, deliveryRenderer].some((source) =>
      source.includes(hardCodedCopy),
    ),
    false,
    `Residential renderer still contains hard-coded copy: ${hardCodedCopy}`,
  );
}
assert.match(projectRenderer, /project\.overview\.title \?/);
assert.match(projectRenderer, /project\.gallery\.title \?/);
assert.match(
  galleries,
  /slice\(safeGroupIndex \* 4, safeGroupIndex \* 4 \+ 4\)/,
);
assert.match(
  galleries,
  /slice\(safeGroupIndex \* 3, safeGroupIndex \* 3 \+ 3\)/,
);

assert.match(
  publicLoader,
  /\.eq\("slug", slug\)\s*\.eq\("publication_status", "published"\)/,
);
assert.match(
  publicLoader,
  /PUBLIC_PROJECT_MODEL_CACHE_VERSION/,
  "public Project caches must version the mapped section-title contract",
);
assert.match(publicMapper, /RETIRED_DELIVERY_PRESENTATION_COPY/);
assert.match(
  publicMapper,
  /plainText === RETIRED_DELIVERY_PRESENTATION_COPY \? "" : body/,
);
assert.doesNotMatch(
  projectsTable,
  /pageSizeOptions=\{\["10", "20", "30", "50"\]\}/,
);
assert.match(projectsTable, /pageSizeOptions=\{\["10", "20", "30"\]\}/);
assert.match(
  adminPagination,
  /const pageSizeOptions = requestedPageSizeOptions;/,
  "shared pagination must honor each consumer's declared page-size contract",
);
assert.match(listRenderer, /display\.showProjectName/);
assert.match(listRenderer, /display\.showProjectCode/);

assert.match(header, /AdminActionButton href=\{backHref\}/);
assert.doesNotMatch(contentEditor, /href="\/admin\/projects"/);
assert.match(locationMigration, /v_parent_level <> v_expected_parent_level/);
assert.match(
  locationMigration,
  /message = 'The selected location hierarchy is invalid\.'/,
);

const leaseBody = mediaMigration.slice(
  mediaMigration.indexOf(
    "create or replace function public.acquire_media_reference_write_lease",
  ),
);
assert.doesNotMatch(leaseBody, /assert_media_catalog_coordination_ready/);
assert.doesNotMatch(leaseBody, /reconciliation_state <> 'synced'/);
assert.match(leaseBody, /asset\.status <> 'active'/);
assert.match(leaseBody, /asset\.missing_object/);
assert.match(leaseBody, /media_write_lease_delete_reserved/);
assert.match(leaseBody, /media_write_lease_conflict/);
assert.match(
  safeDeleteMigration,
  /assert_media_catalog_coordination_ready/,
  "safe-delete global readiness guard must remain intact",
);

console.log("verify-projects-vertical-slice OK");
