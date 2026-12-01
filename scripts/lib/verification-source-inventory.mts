import assert from "node:assert/strict";

// Git supplies membership. This policy only excludes private and generated paths.
const EXCLUDED_PART = /^(?:\.git|\.tmp-qa|\.next|node_modules|\.codex|\.agents|\.vercel|\.supabase|protected|private)$/iu;
const PRIVATE_FILE = /(?:^\.env(?:\.|$)|^debug\.log$|\.private\.|\.(?:pem|key)$)/iu;
const REQUIRED_BUILD_INPUTS = ["package.json", "package-lock.json", "tsconfig.json"];

export function sourceIncluded(file: string) {
  if (!file || file.includes("\\") || file.startsWith("/") || file.includes("\0")) return false;
  // The tracked public template is verification input, never an environment override.
  if (file === ".env.example") return true;
  if (file === ".gitattributes") return true;
  const parts = file.split("/");
  if (parts.some(part => !part || part === "." || part === ".." || EXCLUDED_PART.test(part) || PRIVATE_FILE.test(part))) return false;
  // Hidden root files are opt-in because they may carry local credentials.
  if (parts[0].startsWith(".") && parts[0] !== ".github" && file !== ".gitignore") return false;
  return true;
}

export function selectSourceInventory(tracked: readonly string[], additional: readonly string[] = []) {
  assert.equal(new Set(tracked).size, tracked.length, "Git tracked inventory contains duplicate paths.");
  assert.equal(new Set(additional).size, additional.length, "Additional source inventory contains duplicate paths.");
  for (const file of additional) {
    assert.notEqual(file, ".env.example", "The public environment template must be Git tracked.");
    assert.notEqual(file, ".gitattributes", "The root Git attributes file must be Git tracked.");
    assert.ok(sourceIncluded(file), `Unsafe additional source: ${file}`);
  }
  const files = [...new Set([...tracked, ...additional])].filter(sourceIncluded).sort();
  for (const file of REQUIRED_BUILD_INPUTS) {
    assert.ok(tracked.includes(file), `Required tracked build input is missing: ${file}`);
  }
  return files;
}

/** Select candidate checks from the existing command owners. This is not release evidence. */
export function planVerificationEnvelope(changes: readonly { status: string; file: string }[], scripts: Readonly<Record<string, string>>,
  presentationOnly: ReadonlySet<string> = new Set()) {
  const safety = ["lint", "typecheck", "verify:executable-governance"];
  const requireCommands = (commands: readonly string[]) => {
    for (const check of commands) assert.ok(Object.hasOwn(scripts, check) && scripts[check]?.trim(), "Missing canonical verification command: " + check);
  };
  requireCommands([...safety, "ci:check"]);
  const consumers = "verify:page-block-editor-presentation";
  const surfaces = new Map([
    ["src/components/admin/ui/AdminCard.tsx", { owner: "AdminCard", capabilities: ["shared presentation"], checks: ["verify:admin-form-system", consumers, "verify:admin-core-closure"], broad: true }],
    ["src/components/admin/ui/AdminForm.tsx", { owner: "AdminForm", capabilities: ["form presentation", "native field composition"], checks: ["verify:admin-form-system", consumers, "verify:consumer-capability-adoption"], broad: true }],
    ["src/components/admin/page-blocks/FeaturedModuleEditClient.tsx", { owner: "Featured module", capabilities: ["editor presentation", "shared field adoption"], checks: ["verify:featured-module", consumers, "verify:specialized-editor-presentation"] }],
    ["src/components/admin/page-blocks/FeedModuleEditClient.tsx", { owner: "Feed module", capabilities: ["editor presentation", "shared field adoption"], checks: ["verify:feed-module-contract-integrity", consumers, "verify:specialized-editor-presentation"] }],
    ["src/app/admin/pages-blocks/blocks/hero/[id]/HeroEditClient.tsx", { owner: "Hero editor", capabilities: ["editor presentation", "shared field adoption"], checks: ["verify:internal-hero-config", consumers, "verify:specialized-editor-presentation"] }],
    ["src/components/page-composition/PageSlotLayout.tsx", { owner: "Page Composition", capabilities: ["slot presentation", "public composition"], checks: ["verify:page-composition-platform-contract", "verify:page-composition-position-adoption", "verify:route-slot-policy", consumers], broad: true }],
  ]);
  const bindings = changes.map(({ file, status }) => {
    const surface = surfaces.get(file);
    const risk = /^sql\//u.test(file) ? "database" : /\/(?:auth|permissions?)\//u.test(file) ? "authorization"
      : /^(?:scripts|tests|\.github)\//u.test(file) ? "verification" : /Runtime\.[cm]?[jt]sx?$/u.test(file) ? "shared_runtime" : undefined;
    return { file, status, risk, surface, presentationOnly: presentationOnly.has(file) };
  });
  const documentationOnly = changes.length > 0 && changes.every(change => change.status === "M" && change.file === "README.md");
  if (documentationOnly) return { profile: "bounded_documentation", commands: safety, bindings, reason: "reviewed README-only source envelope" };
  if (bindings.length && bindings.every(row => row.status === "M" && row.presentationOnly && row.surface && !row.surface.broad)) {
    const publicTail = ["build", "verify:product-surface-identity-build", "verify:platform-contracts", "test:e2e:public"];
    const commands = [...new Set([...safety, ...bindings.flatMap(row => row.surface!.checks), ...publicTail])];
    requireCommands(commands);
    return { profile: "bounded_product_candidate", commands, bindings, reason: "literal spacing/radius change with candidate owner and consumer checks" };
  }
  return { profile: "full", commands: ["ci:check"], bindings, reason: "material, shared or unbounded impact requires the full canonical gate" };
}
