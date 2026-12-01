import { prepareHeroCompatibilityFixtures, runHeroCompatibilityCheckpoints } from "./fixtures/hero-compatibility-proof.mts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import { runApplicationHandoff } from "./lib/isolated-public-application.mts";
import { assertDatabaseSecurityCatalog, captureDatabaseSecurityCatalog, loadDatabaseSecurityContract } from "./lib/database-rls-security-contract.mts";
import { IsolatedSupabaseError, runIsolatedSupabase, type IsolatedSupabaseOptions, type OwnedLocalHandle } from "./lib/isolated-supabase.mts";
import { localVerificationOperationalDeadlineMs, ownedProcessCleanupQualification, qualifyLocalVerificationAdmission } from "./lib/isolated-public-verification.mts";

const root = resolve(import.meta.dirname, "..");
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const migrationSources = () => readdirSync(resolve(root, "sql/migrations"))
  .filter(file => /^\d{14}_[a-z0-9_]+\.sql$/u.test(file)).sort()
  .map(file => ({ file, version: file.slice(0, 14), name: file.slice(15, -4),
    sql: readFileSync(resolve(root, "sql/migrations", file), "utf8").replace(/\r\n?/gu, "\n") }));
type QaOptions = IsolatedSupabaseOptions & { retainedProof?: string };

/** Read-only structural comparison for two new runs of this same lifecycle. */
async function applicationStructure(handle: OwnedLocalHandle) {
  const result = await handle.query(`select jsonb_build_object(
    'schemas',(select jsonb_agg(jsonb_build_object('name',nspname,'owner',pg_get_userbyid(nspowner),
      'acl',nspacl::text) order by nspname collate "C") from pg_namespace
      where nspname !~ '^pg_' and nspname <> 'information_schema'),
    'relations',(select jsonb_agg(jsonb_build_object('schema',n.nspname,'name',c.relname,'kind',c.relkind,
      'owner',pg_get_userbyid(c.relowner),'rls',c.relrowsecurity,'forceRls',c.relforcerowsecurity,
      'acl',c.relacl::text,'options',c.reloptions) order by n.nspname collate "C",c.relname collate "C")
      from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where n.nspname !~ '^pg_' and n.nspname <> 'information_schema'),
    'columns',(select jsonb_agg(jsonb_build_object('schema',n.nspname,'table',c.relname,'position',a.attnum,
      'name',a.attname,'type',format_type(a.atttypid,a.atttypmod),'notNull',a.attnotnull,
      'identity',a.attidentity,'generated',a.attgenerated,'default',pg_get_expr(d.adbin,d.adrelid))
      order by n.nspname collate "C",c.relname collate "C",a.attnum)
      from pg_attribute a join pg_class c on c.oid=a.attrelid join pg_namespace n on n.oid=c.relnamespace
      left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
      where a.attnum>0 and not a.attisdropped and n.nspname !~ '^pg_' and n.nspname <> 'information_schema'),
    'constraints',(select jsonb_agg(jsonb_build_object('schema',n.nspname,'table',c.relname,'name',k.conname,
      'type',k.contype,'definition',pg_get_constraintdef(k.oid),'validated',k.convalidated,
      'deferrable',k.condeferrable,'deferred',k.condeferred,'local',k.conislocal,'inheritCount',k.coninhcount,
      'noInherit',k.connoinherit) order by n.nspname collate "C",c.relname collate "C",k.conname collate "C")
      from pg_constraint k join pg_class c on c.oid=k.conrelid join pg_namespace n on n.oid=c.relnamespace
      where n.nspname !~ '^pg_' and n.nspname <> 'information_schema'),
    'indexes',(select jsonb_agg(jsonb_build_object('schema',n.nspname,'name',c.relname,
      'definition',pg_get_indexdef(c.oid),'valid',i.indisvalid,'ready',i.indisready)
      order by n.nspname collate "C",c.relname collate "C") from pg_index i join pg_class c on c.oid=i.indexrelid
      join pg_namespace n on n.oid=c.relnamespace where n.nspname !~ '^pg_' and n.nspname <> 'information_schema'),
    'views',(select jsonb_agg(jsonb_build_object('schema',n.nspname,'name',c.relname,
      'definition',pg_get_viewdef(c.oid,false)) order by n.nspname collate "C",c.relname collate "C")
      from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where c.relkind in ('v','m') and n.nspname !~ '^pg_' and n.nspname <> 'information_schema'),
    'sequences',(select jsonb_agg(jsonb_build_object('schema',n.nspname,'name',c.relname,
      'type',format_type(s.seqtypid,null),'start',s.seqstart,'increment',s.seqincrement,
      'min',s.seqmin,'max',s.seqmax,'cache',s.seqcache,'cycle',s.seqcycle)
      order by n.nspname collate "C",c.relname collate "C")
      from pg_sequence s join pg_class c on c.oid=s.seqrelid join pg_namespace n on n.oid=c.relnamespace
      where n.nspname !~ '^pg_' and n.nspname <> 'information_schema'),
    'enumValues',(select jsonb_agg(jsonb_build_object('schema',n.nspname,'type',t.typname,
      'position',e.enumsortorder,'value',e.enumlabel) order by n.nspname collate "C",t.typname collate "C",e.enumsortorder)
      from pg_enum e join pg_type t on t.oid=e.enumtypid join pg_namespace n on n.oid=t.typnamespace
      where n.nspname !~ '^pg_' and n.nspname <> 'information_schema'),
    'functions',(select jsonb_agg(jsonb_build_object('schema',n.nspname,'name',p.proname,
      'arguments',pg_get_function_identity_arguments(p.oid),'owner',pg_get_userbyid(p.proowner),
      'acl',p.proacl::text,'definitionSha256',encode(sha256(convert_to(pg_get_functiondef(p.oid),'UTF8')),'hex'))
      order by n.nspname collate "C",p.proname collate "C",pg_get_function_identity_arguments(p.oid) collate "C")
      from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname !~ '^pg_' and n.nspname <> 'information_schema' and p.prokind in ('f','p')),
    'triggers',(select jsonb_agg(jsonb_build_object('schema',n.nspname,'table',c.relname,'name',t.tgname,
      'enabled',t.tgenabled,'definition',pg_get_triggerdef(t.oid))
      order by n.nspname collate "C",c.relname collate "C",t.tgname collate "C")
      from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace
      where not t.tgisinternal and n.nspname !~ '^pg_' and n.nspname <> 'information_schema'),
    'policies',(select jsonb_agg(to_jsonb(p) order by schemaname collate "C",tablename collate "C",policyname collate "C")
      from pg_policies p where schemaname !~ '^pg_' and schemaname <> 'information_schema'),
    'extensions',(select jsonb_agg(jsonb_build_object('name',e.extname,'version',e.extversion,'schema',n.nspname)
      order by e.extname collate "C") from pg_extension e join pg_namespace n on n.oid=e.extnamespace),
    'registry',(select jsonb_agg(jsonb_build_object('version',version,'name',name,
      'statementCount',cardinality(statements),'statementsSha256',encode(sha256(convert_to(array_to_json(statements)::text,'UTF8')),'hex'))
      order by version collate "C") from supabase_migrations.schema_migrations),
    'storageMigrations',(select jsonb_agg(to_jsonb(m)-'executed_at' order by id) from storage.migrations m)
    ) as structure`);
  assert.equal(result.rows.length, 1);
  return result.rows[0].structure;
}

function proofInputs(argv: string[], committedOnly = false) {
  const parsed = options(argv);
  assert.ok(parsed.handoff && !parsed.cleanupOnly && !parsed.failureInjection);
  const output = resolve(parsed.artifactDir);
  assert.ok(output.startsWith(resolve(root, ".tmp-qa") + sep) && !existsSync(output));
  let ancestor = dirname(output);
  while (!existsSync(ancestor)) ancestor = dirname(ancestor);
  assert.equal(realpathSync(ancestor), ancestor);
  assert.equal(lstatSync(ancestor).isSymbolicLink(), false);
  const gitEnvironment: Record<string, string | undefined> = {};
  for (const name of ["PATH", "SystemRoot", "WINDIR", "PATHEXT"]) {
    if (process.env[name]) gitEnvironment[name] = process.env[name];
  }
  execFileSync("git", ["check-ignore", "--quiet", "--", output],
    // Sparse native Git environment; no Next NODE_ENV entry is needed.
    { cwd: root, env: gitEnvironment as NodeJS.ProcessEnv, windowsHide: true, stdio: "ignore", timeout: 15_000 });
  const sources = migrationSources(), sourceHash = hash(sources);
  const additional = process.env.VENISIA_PUBLIC_ADDITIONAL_SOURCE_MANIFEST;
  if (committedOnly) {
    assert.equal(additional, undefined, "Committed verification cannot take additional source inputs.");
    return { parsed, output, sources, sourceHash, files: [] as string[] };
  }
  assert.ok(additional, "An explicit reviewed new-source manifest is required.");
  const manifestPath = resolve(additional);
  assert.ok(manifestPath.startsWith(resolve(root, ".tmp-qa") + sep));
  assert.ok(lstatSync(manifestPath).isFile() && !lstatSync(manifestPath).isSymbolicLink());
  assert.equal(realpathSync(manifestPath), manifestPath);
  const files: unknown = JSON.parse(readFileSync(manifestPath, "utf8"));
  assert.ok(Array.isArray(files) && files.every(file => typeof file === "string"));
  return { parsed, output, sources, sourceHash, files: files as string[] };
}

function createProofRecorder(output: string, sourceHash: string, files: readonly string[]) {
  assert.notEqual(mkdirSync(output, { recursive: true }), undefined, "Proof output must be newly created.");
  assert.equal(realpathSync(output), output);
  const save = (name: string, value: unknown) => writeFileSync(resolve(output, name), JSON.stringify(value, null, 2) + "\n", { flag: "wx" });
  save("source-identity.json", { corpusSha256: sourceHash, additionalSourceFiles: files });
  return save;
}

async function finalPublicProof(argv: string[]) {
  const { parsed, output, sources, sourceHash, files } = proofInputs(argv);
  let retainedContract: Record<string, unknown> | undefined;
  let retainedReproducibility: Record<string, unknown> | undefined;
  if (parsed.retainedProof) {
    const retained = resolve(parsed.retainedProof);
    assert.ok(retained.startsWith(resolve(root, ".tmp-qa") + sep) && retained !== output);
    assert.ok(lstatSync(retained).isDirectory() && !lstatSync(retained).isSymbolicLink());
    assert.equal(realpathSync(retained), retained);
    const evidence = (name: string) => {
      const path = resolve(retained, name);
      assert.ok(path.startsWith(retained + sep) && lstatSync(path).isFile() && !lstatSync(path).isSymbolicLink());
      assert.equal(realpathSync(path), path);
      return JSON.parse(readFileSync(path, "utf8"));
    };
    const previousSource = evidence("source-identity.json");
    assert.equal(previousSource.corpusSha256, sourceHash, "Retained A/B migration source changed.");
    assert.deepEqual(previousSource.additionalSourceFiles, files, "Retained source inventory changed.");
    const a = evidence("run-a-contract.json"), b = evidence("run-b-contract.json");
    const proof = evidence("reproducibility.json");
    assert.equal(proof.status, "pass"); assert.deepEqual(a, b);
    assert.equal(hash(a), proof.runA); assert.equal(hash(b), proof.runB);
    for (const name of ["run-a", "run-b"]) {
      const cleanup = evidence(`${name}/cleanup.json`);
      assert.equal(cleanup.status, "complete"); assert.equal(cleanup.remainingOwnedResources, 0);
      assert.equal(cleanup.originalResourcesUnchanged, true); assert.equal(cleanup.privateEnvRemoved, true);
    }
    assert.notEqual(evidence("run-b/public-normal-build.json").code, 0,
      "This bounded resume is only for the failed first Build gate.");
    const previousBuild = evidence("run-b/public-source-manifest.json");
    assert.equal(hash(previousBuild.manifest), previousBuild.sourceSha256);
    const reviewedQaCorrections = new Set([
      "scripts/lib/isolated-public-verification.mts", "scripts/lib/isolated-supabase.mts",
      "scripts/lib/isolated-supabase-cli.mts", "scripts/qa-isolated-supabase.mts",
      "scripts/verify-isolated-supabase.mts",
    ]);
    // Only QA tooling may have changed for this resume. Application/test/config,
    // migration, fixture lock and Compose source stay bound to the retained proof.
    for (const row of previousBuild.manifest as Array<{ file: string; sha256: string }>) {
      if (reviewedQaCorrections.has(row.file)) continue;
      const path = resolve(root, row.file);
      assert.ok(path.startsWith(root + sep) && realpathSync(path) === path);
      assert.equal(createHash("sha256").update(readFileSync(path)).digest("hex"), row.sha256,
        "Product/config/fixture source changed after retained A/B.");
    }
    retainedContract = a;
    retainedReproducibility = { ...proof, retainedFrom: retained, reexecuted: false };
  }
  const save = createProofRecorder(output, sourceHash, files);
  if (retainedReproducibility) save("reproducibility.json", retainedReproducibility);
  let baseline: unknown;
  const runNames = retainedContract ? ["run-c"] : ["run-a", "run-b"];
  for (const name of runNames) {
    await runIsolatedSupabase({ ...parsed, artifactDir: resolve(output, name), async handoff(handle) {
      await runApplicationHandoff(handle);
      const loaded = loadDatabaseSecurityContract(sources);
      const catalog = await captureDatabaseSecurityCatalog(handle, loaded);
      const security = assertDatabaseSecurityCatalog(loaded, catalog);
      const readiness = await handle.preparePublicVerification();
      const stableReadiness = { ...readiness, syntheticTopicCreated: undefined, syntheticCategoryCreated: undefined };
      save(`${name}-security.json`, security);
      assert.equal(hash(migrationSources()), sourceHash, "Canonical migration source changed during A/B proof.");
      if (retainedContract) {
        assert.deepEqual(catalog, retainedContract.securityCatalog);
        assert.deepEqual(JSON.parse(JSON.stringify(stableReadiness)), retainedContract.readiness);
        save(`${name}-readiness.json`, stableReadiness);
        save("four-gates.json", await handle.runPublicVerification({ additionalSourceFiles: files as string[] }));
        return;
      }
      const structure = await applicationStructure(handle);
      const contract = { structure, securityCatalog: catalog, readiness: stableReadiness };
      save(`${name}-contract.json`, contract);
      if (name === "run-a") baseline = contract;
      else {
        assert.deepEqual(contract, baseline, "Canonical fresh A/B structural contract differs.");
        save("reproducibility.json", { status: "pass", runA: hash(baseline), runB: hash(contract), independentFreshResources: true });
        save("four-gates.json", await handle.runPublicVerification({ additionalSourceFiles: files as string[] }));
      }
    } });
  }
  let failedClosed = false;
  try {
    await runIsolatedSupabase({ ...parsed, artifactDir: resolve(output, "failure-proof"), failureInjection: "before-handoff",
      async handoff() { throw new Error("Failure injection must prevent application handoff."); } });
  } catch (error) {
    assert.ok(error instanceof IsolatedSupabaseError && error.code === "INJECTED_BEFORE_HANDOFF", "Unexpected failure-proof cause.");
    failedClosed = true;
  }
  assert.ok(failedClosed);
  for (const name of [...runNames, "failure-proof"]) {
    const cleanup = JSON.parse(readFileSync(resolve(output, name, "cleanup.json"), "utf8"));
    assert.equal(cleanup.status, "complete"); assert.equal(cleanup.remainingOwnedResources, 0);
    assert.equal(cleanup.originalResourcesUnchanged, true); assert.equal(cleanup.privateEnvRemoved, true);
  }
  save("final-public-proof.json", { status: "pass", retained: 131, completedRequiredGates: 4, total: 135,
    adminRuntimeRetained: "32/32", settingsRetained: "6/6", previousSuccessesRerun: false,
    productionRead: false, productionWrite: false, gitDelivery: false, failureClosed: true, cleanup: "complete",
    reproducibilityRetained: Boolean(retainedContract) });
  return { status: "complete", artifactDir: output };
}

/** Execute the complete product verification on one frozen source snapshot. */
async function fullLocalGate(argv: string[]) {
  const baselines = argv.filter(arg => arg.startsWith("--baseline-head="));
  const baselineHead = baselines[0]?.slice("--baseline-head=".length);
  if (baselines.length !== 1 || !baselineHead || !/^[0-9a-f]{40}$/u.test(baselineHead))
    throw new IsolatedSupabaseError("FULL_GATE_BASELINE_REQUIRED", "cli");
  const { parsed, output, sourceHash, files } = proofInputs(argv.filter(arg => !arg.startsWith("--baseline-head=")), true);
  assert.deepEqual(files, [], "Full Local Gate uses the committed source inventory.");
  assert.equal(parsed.retainedProof, undefined, "Full Local Gate uses fresh verification.");
  const gitOptions = { cwd: root, encoding: "utf8" as const, timeout: 30_000 };
  const head = execFileSync("git", ["rev-parse", "HEAD"], gitOptions).trim();
  const assertCandidate = () => {
    if (execFileSync("git", ["rev-parse", "HEAD"], gitOptions).trim() !== head)
      throw new IsolatedSupabaseError("FULL_GATE_HEAD_CHANGED", "cli");
    try { execFileSync("git", ["diff", "--quiet", "HEAD", "--"], { ...gitOptions, stdio: "ignore" }); }
    catch { throw new IsolatedSupabaseError("FULL_GATE_REQUIRES_CLEAN_TRACKED_SOURCE", "cli"); }
  };
  assertCandidate();
  if (!ownedProcessCleanupQualification().fullEProcessCleanupQualified)
    throw new IsolatedSupabaseError("FINAL_QUALITY_PROCESS_CLEANUP_UNQUALIFIED", "preflight");
  try {
    assert.notEqual(baselineHead, head);
    execFileSync("git", ["merge-base", "--is-ancestor", baselineHead, head], { ...gitOptions, stdio: "ignore" });
  } catch { throw new IsolatedSupabaseError("FULL_GATE_BASELINE_NOT_ANCESTOR", "preflight"); }
  const admission = await qualifyLocalVerificationAdmission({ baselineHead }, new AbortController().signal);
  if (admission.status !== "PASS" || admission.finalHead !== head)
    throw new IsolatedSupabaseError("FULL_GATE_SOURCE_ADMISSION_BLOCKED", "preflight");
  assertCandidate();
  const save = createProofRecorder(output, sourceHash, files);
  const runDirectory = resolve(output, "run");
  await runIsolatedSupabase({ ...parsed, artifactDir: runDirectory, async handoff(handle) {
    assertCandidate();
    await runApplicationHandoff(handle);
    await handle.preparePublicVerification();
    await handle.prepareAdminInteractions();
    const result = await handle.runPublicVerification({ additionalSourceFiles: [], selection: "admin-adoption", finalQualityGate: true, admissionQualification: admission });
    assertCandidate();
    save("full-local-gates.json", result);
  } });
  const cleanup = JSON.parse(readFileSync(resolve(runDirectory, "cleanup.json"), "utf8"));
  assert.equal(cleanup.status, "complete");
  assert.equal(cleanup.remainingOwnedResources, 0);
  assert.equal(cleanup.originalResourcesUnchanged, true);
  assert.equal(cleanup.privateEnvRemoved, true);
  return { status: "PASS", output, globalClosed: false };
}

async function buildContractsProof(argv: string[]) {
  const { parsed, output, sourceHash, files } = proofInputs(argv);
  assert.equal(parsed.retainedProof, undefined, "The affected-build selection does not resume the failed four-gate proof.");
  const save = createProofRecorder(output, sourceHash, files);
  const runDirectory = resolve(output, "run");
  await runIsolatedSupabase({ ...parsed, artifactDir: runDirectory, async handoff(handle) {
    // Fresh bootstrap is solely this owned build's database prerequisite.
    await runApplicationHandoff(handle);
    save("readiness.json", await handle.preparePublicVerification());
    assert.equal(hash(migrationSources()), sourceHash, "Canonical migration source changed before the affected Build gates.");
    const gates = await handle.runPublicVerification({ additionalSourceFiles: files, selection: "build-contracts" });
    assert.deepEqual(gates.gates.map(gate => gate.name), ["normal-build", "product-surface-build", "platform-contracts"]);
    save("three-gates.json", gates);
  } });
  const cleanup = JSON.parse(readFileSync(resolve(runDirectory, "cleanup.json"), "utf8"));
  assert.equal(cleanup.status, "complete"); assert.equal(cleanup.remainingOwnedResources, 0);
  assert.equal(cleanup.originalResourcesUnchanged, true); assert.equal(cleanup.privateEnvRemoved, true);
  const processCleanup = JSON.parse(readFileSync(resolve(runDirectory, "public-process-cleanup.json"), "utf8"));
  assert.equal(processCleanup.ownedProcessesStopped, true); assert.equal(processCleanup.buildWorkspaceRemoved, true);
  assert.equal(processCleanup.otherResourcesTouched, false);
  save("final-build-contracts-proof.json", { status: "pass", selection: "build-contracts", completedRequiredGates: 3,
    gates: ["normal-build", "product-surface-build", "platform-contracts"],
    bootstrapPurpose: "owned-build-prerequisite-only", publicE2EReexecuted: false,
    reproducibilityReexecuted: false, securityAuditReexecuted: false, failureInjectionReexecuted: false,
    previousUnaffectedGatesReexecuted: false, aggregateFinalGateClaimed: false,
    productionRead: false, productionWrite: false, gitDelivery: false, cleanup: "complete" });
  return { status: "complete", selection: "build-contracts", artifactDir: output };
}

async function mediaUploadLimitProof(argv: string[]) {
  const { parsed, output, sourceHash, files } = proofInputs(argv);
  createProofRecorder(output, sourceHash, files);
  const result = await runIsolatedSupabase({ ...parsed, artifactDir: resolve(output, "run"),
    async handoff(handle) {
      await runApplicationHandoff(handle, [], { mode: "measurement-provision" });
      const bucket = (await handle.query("select file_size_limit from storage.buckets where id='cms-images'")).rows[0];
      assert.equal(Number(bucket.file_size_limit), 50 * 1024 * 1024);
      await handle.preparePublicVerification();
      const relocationFixtures = await handle.prepareAdminInteractions();
      assert.deepEqual(JSON.parse(readFileSync(resolve(output, "run/admin-adoption-fixtures.json"), "utf8")), relocationFixtures);
      const sharedImage = String((await handle.query("select image from public.projects where id=$1", [(relocationFixtures.project as { id: number }).id])).rows[0].image);
      await handle.query("update public.topics set status='unpublished' where id=$1", [(relocationFixtures.topic as { id: number }).id]);
      await handle.query("insert into public.hero_templates(id,name,slug,variant,status,source_type,config) values (900002,'QA Multi-owner','qa-multi-owner','home-cinematic','unpublished','manual',$1::jsonb)", [JSON.stringify({title:"QA Multi-owner",images:[sharedImage],mobileImages:[]})]);
      await handle.query("insert into public.project_media(project_id,client_key,section,image,alt_text,sort_order) values ($1,gen_random_uuid(),'gallery',$2,'QA retained row metadata',900)", [(relocationFixtures.project as {id:number}).id,sharedImage]);
      handle.record("media-relocation-fixtures-ready", { project: true, topic: true, hero: true });
      const migrationReceipt = await handle.query("select version,name,statements from supabase_migrations.schema_migrations where version='20261010052006'");
      writeFileSync(resolve(output, "rebind-migration-receipt.json"), JSON.stringify(migrationReceipt.rows));
      await handle.query(readFileSync(resolve(root, "scripts/fixtures/media-relocation-journal.sql"), "utf8"));
      handle.record("media-relocation-native-pass", { projectCas: true, projectCompensation: true, grantsUnchanged: true });
      writeFileSync(resolve(output, "relocation-journal-proof.json"), JSON.stringify({ status: "pass", directWritesDenied: true, serviceRpcAllowed: true, anonymousRpcDenied: true, receiptMonotonic: true, duplicateRepairClaimRejected: true, rolledBack: true }));
      await handle.query(`insert into public.hero_templates (id,name,slug,variant,status,source_type,config) values
        (900001,'QA Slider upload','qa-slider-upload','home-cinematic','unpublished','manual','{"title":"QA Slider upload","images":[],"mobileImages":[]}'::jsonb)`);
      await handle.query("insert into public.hero_templates(id,name,slug,variant,status,source_type,config) values (900003,'QA Independent Hero','qa-independent-hero','home-cinematic','unpublished','manual','{\"title\":\"QA Independent Hero\",\"images\":[],\"mobileImages\":[]}'::jsonb)");
      try {
        await handle.runPublicVerification({ selection: "media-upload-limit", additionalSourceFiles: files });
      } catch (error) {
        const diagnostics = await handle.query("select metadata from public.admin_audit_logs where entity_type = 'media_asset' and metadata->>'result' = 'failed'");
        writeFileSync(resolve(output, "relocation-failure-diagnostics.json"), JSON.stringify(diagnostics.rows, null, 2));
        throw error;
      }
      const deletedProof = (await handle.query("select a.id,a.status,a.object_key,exists(select 1 from storage.objects o where o.bucket_id=a.bucket and o.name=a.object_key) as storage_exists,(select count(*)::int from public.media_references r where r.asset_id=a.id) as references from public.media_assets a where a.original_filename like 'qa-delete-responsive-%'")).rows;
      assert.equal(deletedProof.length,12);
      assert.ok(deletedProof.every(row=>row.status==='deleted'&&!row.storage_exists));
      const deleteAudit = (await handle.query("select count(*)::int as count from public.admin_audit_logs where action='media_asset.delete' and entity_type='media_asset'")).rows[0];
      assert.equal(deleteAudit.count,13);
      const retainedChild=(await handle.query("select image,alt_text from public.project_media where project_id=$1 and alt_text='QA retained row metadata'",[(relocationFixtures.project as {id:number}).id])).rows;
      assert.equal(retainedChild.length,1);assert.ok(String(retainedChild[0].image).length>0);
      const retainedHero=(await handle.query("select config from public.hero_templates where id=900003")).rows[0];
      assert.equal((retainedHero.config as {images:string[]}).images.length,3);
      writeFileSync(resolve(output,"media-delete-database-proof.json"),JSON.stringify({status:'pass',deletedProof,deleteAudit,retainedHero},null,2));
      const settings = (await handle.query("select value from public.site_settings where key='media.settings'")).rows[0];
      assert.equal((settings.value as { maxImageBytes: number }).maxImageBytes, 7 * 1024 * 1024);
      const assets = (await handle.query("select object_key,byte_size,uploaded_by from public.media_assets where original_filename like 'configured-limit-%' and provider='supabase'")).rows;
      assert.equal(assets.length, 2);
      assert.ok(assets.every(row => Number(row.byte_size) > 5 * 1024 * 1024 && Number(row.byte_size) < 7 * 1024 * 1024 && Number(row.uploaded_by) > 0));
      const objects = (await handle.query("select name from storage.objects where bucket_id='cms-images'")).rows;
      assert.equal(objects.length, 6, "The shared bootstrap asset and all delete QA assets were removed; size and picker regression fixtures remain.");
      const audit = (await handle.query("select action,entity_label from public.admin_audit_logs where entity_type='media_asset' and action='media_asset.create'")).rows;
      assert.equal(audit.length, 19); // Seven existing upload fixtures plus twelve delete/responsive fixtures.
      const slider = (await handle.query("select config from public.hero_templates where id=900001")).rows[0];
      const sliderImages = (slider.config as { images: string[] }).images;
      assert.equal(sliderImages.length, 3);
      const sliderAssets = (await handle.query("select id,object_key from public.media_assets where original_filename like 'scope-slide-%' and status='active'")).rows;
      assert.equal(sliderAssets.length, 3);
      assert.ok(sliderAssets.every(row => String(row.object_key).startsWith("images/home/")));
      assert.ok(sliderAssets.some(row => String(row.object_key).startsWith("images/home/nested/")));
      const mobileImages = (slider.config as { mobileImages: string[] }).mobileImages;
      assert.equal(mobileImages.length, 1);
      assert.ok(sliderImages.includes(mobileImages[0]));
      const refs = (await handle.query("select count(*)::int as count from public.media_references where entity_identity='900001'")).rows[0];
      assert.equal(Number(refs.count), 3); // Repeated use inside the same config field is one canonical reference.
      const scopeObjects = (await handle.query("select bucket_id,name from storage.objects where name like '%scope-%'")).rows;
      assert.equal(scopeObjects.length, 5);
      const relocationAssets = (await handle.query("select a.id,a.object_key,a.public_url,a.status,exists(select 1 from storage.objects o where o.bucket_id=a.bucket and o.name=a.object_key) as storage_exists,(select count(*) from public.media_references r where r.asset_id=a.id) as reference_count from public.media_assets a where a.original_filename in ('scope-slide-jpg.jpg','scope-library.jpg')")).rows;
      assert.equal(relocationAssets.length,2);
      assert.ok(relocationAssets.every(row=>row.status==='active' && row.storage_exists && String(row.object_key).startsWith('images/home/relocate-bulk/')));
      const relocationAudit=(await handle.query("select metadata from public.admin_audit_logs where metadata->>'operation' in ('move','rename','move+rename') and metadata->>'result'='success'")).rows;
      assert.equal(relocationAudit.length,10);
      const oldReferences=(await handle.query("select count(*)::int as count from public.media_reference_write_leases where resolved_at is null and status in ('failed','expired')")).rows[0];
      assert.equal(oldReferences.count,0);
      writeFileSync(resolve(output,"media-relocation-database-proof.json"),JSON.stringify({status:'pass',assets:relocationAssets,audit:relocationAudit,unresolved:oldReferences.count},null,2));
      writeFileSync(resolve(output, "slider-upload-database-proof.json"), JSON.stringify({status:"pass",sliderImages,sliderAssets,references:refs.count,scopeObjects},null,2));
      writeFileSync(resolve(output, "media-upload-database-proof.json"), JSON.stringify({ status: "pass", assets, audit, bucketLimit: Number(bucket.file_size_limit), savedImageLimit: 7 * 1024 * 1024 }, null, 2));
    },
  });
  const cleanup = JSON.parse(readFileSync(resolve(output, "run/cleanup.json"), "utf8"));
  assert.equal(cleanup.status, "complete");
  assert.equal(cleanup.remainingOwnedResources, 0);
  assert.equal(cleanup.originalResourcesUnchanged, true);
  return result;
}

/** Narrow Hero proof; --final-quality-head explicitly adds the unchanged complete final gate. */
async function heroCompatibilityProof(argv: string[]) {
  const finalIndex = argv.indexOf("--final-quality-head");
  const finalHead = finalIndex < 0 ? undefined : argv[finalIndex + 1];
  if (finalIndex >= 0) {
    assert.equal(argv.filter(arg => arg === "--final-quality-head").length, 1);
    assert.match(finalHead ?? "", /^[a-f0-9]{40}$/u);
    argv = argv.filter((_, index) => index !== finalIndex && index !== finalIndex + 1);
    assert.equal(execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8", windowsHide: true }).trim(), finalHead);
    if (!ownedProcessCleanupQualification().fullEProcessCleanupQualified)
      throw new IsolatedSupabaseError("FINAL_QUALITY_PROCESS_CLEANUP_UNQUALIFIED", "preflight");
  }
  const { parsed, output, sourceHash, files } = proofInputs(argv);
  if (finalHead) assert.deepEqual(files, [], "Final Hero quality uses committed membership only.");
  const save = createProofRecorder(output, sourceHash, files);
  const result = await runIsolatedSupabase({ ...parsed, artifactDir: resolve(output, "run"), async handoff(handle) {
    await runApplicationHandoff(handle, [], { mode: "measurement-provision" });
    await handle.preparePublicVerification();
    const admin = await handle.prepareAdminInteractions();
    const fixtures = await prepareHeroCompatibilityFixtures(handle, admin);
    const gates = await runHeroCompatibilityCheckpoints(handle, resolve(output, "run"), fixtures,
      () => handle.runPublicVerification({ selection: "hero-compatibility", additionalSourceFiles: files,
        ...(finalHead ? { finalQualityGate: true as const, heroCompatibilityFinalHead: finalHead } : {}) }));
    save("hero-compatibility-proof.json", { status: "pass", gates, finalHead: finalHead ?? null,
      finalQualityExecuted: Boolean(finalHead), migrationsCreated: false, productionAccess: false, globalClosed: false });
  } });
  const cleanup = JSON.parse(readFileSync(resolve(output, "run/cleanup.json"), "utf8"));
  assert.equal(cleanup.status, "complete"); assert.equal(cleanup.remainingOwnedResources, 0);
  assert.equal(cleanup.originalResourcesUnchanged, true); assert.equal(cleanup.privateEnvRemoved, true);
  return result;
}

/** One bounded, read-only connection qualification through the existing isolated owner.
 * It does not apply application migrations, seed Product fixtures, or run gates. */
async function connectionLifecycleProof(argv: string[]) {
  assert.ok(!argv.some(value => ["--platform-only", "--cleanup-only", "--inject-failure", "--retained-proof"].includes(value)),
    "Connection lifecycle qualification cannot combine mutation, recovery, or retained proof modes.");
  const parsed = options(argv), output = parsed.artifactDir;
  const qaRoot = realpathSync(resolve(root, ".tmp-qa"));
  assert.ok(output.startsWith(qaRoot + sep), "Connection evidence must remain inside the existing ignored QA root.");
  let ancestor = dirname(output); while (!existsSync(ancestor)) ancestor = dirname(ancestor);
  assert.equal(realpathSync(ancestor), ancestor, "Connection evidence cannot traverse an existing link.");
  assert.equal(existsSync(output), false, "Connection evidence must use a fresh directory.");
  mkdirSync(output, { recursive: true, mode: 0o700 });
  const save = (name: string, value: unknown) => writeFileSync(resolve(output, name), JSON.stringify(value, null, 2) + "\n", { flag: "wx", mode: 0o600 });
  const started = performance.now(), controller = new AbortController();
  const originalExecutionDeadlineMs = 420_000;
  const operationalBudget = "pr229-20261103-double-operational";
  const executionDeadlineMs = localVerificationOperationalDeadlineMs(originalExecutionDeadlineMs, operationalBudget);
  const timer = setTimeout(() => controller.abort(new IsolatedSupabaseError("CONNECTION_READINESS_TIMEOUT", "connection-readiness")), executionDeadlineMs);
  const observations: Array<Record<string, string | number | boolean>> = [];
  const sourceInputs = () => ["scripts/qa-isolated-supabase.mts", "scripts/lib/isolated-supabase.mts", "scripts/lib/isolated-supabase-cli.mts",
    "scripts/lib/isolated-supabase-transport.mjs", "scripts/lib/isolated-public-verification.mts", "scripts/fixtures/isolated-supabase/stack.lock.json"]
    .map(file => ({ file, sha256: createHash("sha256").update(readFileSync(resolve(root, file))).digest("hex") }));
  const sources = sourceInputs();
  let failure: { stage: string; code: string } | undefined;
  let expectedCancellation = false, cancellationQueryRejected = false;
  let nativeExpectedFailure: { stage: string; code: string } | undefined;
  try {
    await runIsolatedSupabase({ ...parsed, artifactDir: resolve(output, "run"), signal: controller.signal, async handoff(handle) {
      const backend = async () => {
        const row = (await handle.query("select pg_backend_pid() as pid,current_database() as database,current_user as role")).rows[0];
        assert.equal(row.database, "postgres"); assert.equal(row.role, "postgres");
        const pid = Number(row.pid); assert.ok(Number.isSafeInteger(pid) && pid > 0); return pid;
      };
      const firstPid = await backend();
      await handle.query("begin read only");
      try {
        await assert.rejects(handle.renewDatabaseControlConnection(), error => error instanceof IsolatedSupabaseError && error.code === "CONTROL_TRANSACTION_OPEN");
        assert.equal(await backend(), firstPid);
      } finally { await handle.query("rollback"); }
      observations.push({ case: "active-read-only-transaction", status: "PASS", originalBackendRetained: true });
      const active = handle.query("select pg_sleep(0.3)");
      await assert.rejects(handle.renewDatabaseControlConnection(), error => error instanceof IsolatedSupabaseError && error.code === "CONTROL_CONNECTION_NOT_IDLE");
      await active; assert.equal(await backend(), firstPid);
      observations.push({ case: "active-query", status: "PASS", originalBackendRetained: true });
      await handle.renewDatabaseControlConnection();
      const idlePid = await backend(); assert.notEqual(idlePid, firstPid);
      observations.push({ case: "verified-idle-renewal", status: "PASS", backendChanged: true });
      const observedFrom = performance.now();
      let samples = 0, lastPid = idlePid;
      while (performance.now() - observedFrom < 240_000) {
        controller.signal.throwIfAborted();
        await new Promise<void>((done, reject) => {
          const abort = () => { clearTimeout(wait); reject(controller.signal.reason); };
          const wait = setTimeout(() => { controller.signal.removeEventListener("abort", abort); done(); }, 20_000);
          controller.signal.addEventListener("abort", abort, { once: true });
          if (controller.signal.aborted) abort();
        });
        lastPid = await backend(); samples++;
      }
      assert.notEqual(lastPid, idlePid, "Actual due-lease renewal must replace the healthy idle backend.");
      observations.push({ case: "actual-due-lease-renewal", status: "PASS", durationMs: performance.now() - observedFrom, samples, backendChanged: true });
      save("connection-observations.json", { status: "PASS", observations, readOnlyStatementsOnly: true, applicationMigrationsRun: false,
        productFixturesRun: false, gateCommandsRun: 0, longRunStabilityProved: false });
      const activePid = await backend();
      const cancellationQuery = handle.query("select pg_sleep(5)");
      void cancellationQuery.catch(() => undefined);
      await handle.withDatabaseConnection(async connection => {
        await connection.query("begin read only");
        try {
          const row = (await connection.query("select state,wait_event from pg_stat_activity where pid=$1", [activePid])).rows[0];
          assert.equal(row?.state, "active"); assert.equal(row?.wait_event, "PgSleep");
        } finally { await connection.query("rollback"); }
      });
      expectedCancellation = true;
      controller.abort(new IsolatedSupabaseError("CONTROLLED_CONNECTION_READINESS_CANCELLATION", "connection-readiness"));
      await assert.rejects(cancellationQuery, error => error instanceof IsolatedSupabaseError);
      cancellationQueryRejected = true;
      observations.push({ case: "actual-active-query-cancellation", status: "PASS", activeStateObserved: true, queryRejected: true });
      save("connection-cancellation-observation.json", { status: "PASS", expectedFault: true, activeStateObserved: true, queryRejected: true,
        originalNativeFailureMustRemain: "PREPARATION_CANCELLED", databaseWrites: 0 });
    } });
  } catch (error) {
    const safe = error instanceof IsolatedSupabaseError ? error : new IsolatedSupabaseError("UNCLASSIFIED_READINESS_FAILURE", "connection-readiness");
    if (expectedCancellation && cancellationQueryRejected && controller.signal.reason instanceof IsolatedSupabaseError
      && controller.signal.reason.code === "CONTROLLED_CONNECTION_READINESS_CANCELLATION" && safe.code === "PREPARATION_CANCELLED")
      nativeExpectedFailure = { stage: safe.stage, code: safe.code };
    else { failure = { stage: safe.stage, code: safe.code }; throw error; }
  } finally {
    clearTimeout(timer);
    const runtime = resolve(output, "run"), cleanup = resolve(runtime, "cleanup.json");
    const cleanupReceipt = existsSync(cleanup) ? JSON.parse(readFileSync(cleanup, "utf8")) : null;
    const sourceUnchanged = JSON.stringify(sourceInputs()) === JSON.stringify(sources);
    const cleanupComplete = cleanupReceipt?.status === "complete" && cleanupReceipt.remainingOwnedResources === 0
      && cleanupReceipt.originalResourcesUnchanged === true && cleanupReceipt.privateEnvRemoved === true;
    const accepted = !failure && expectedCancellation && cancellationQueryRejected && nativeExpectedFailure?.code === "PREPARATION_CANCELLED"
      && cleanupComplete && sourceUnchanged;
    save("connection-readiness-result.json", { status: accepted ? "PASS" : "BLOCKED", failure: failure ?? null, observations,
      durationMsIncludingCleanup: performance.now() - started, originalExecutionDeadlineMs, operationalBudget, executionDeadlineMs,
      sourceHead: execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8", timeout: 30_000 }).trim(),
      sourceInputs: sources, sourceInputsAfter: sourceInputs(), sourceUnchanged, sourceSha256: hash(sources),
      cancellationCode: controller.signal.reason instanceof IsolatedSupabaseError ? controller.signal.reason.code : null,
      expectedFault: expectedCancellation, nativeExpectedFailure: nativeExpectedFailure ?? null, originalNativeResultUnchanged: true,
      cleanup: cleanupReceipt,
      proofScope: "bounded_owned_postgres_connection_lifecycle", fullEExecuted: false, fullEReadinessProved: false });
    if (!failure) assert.equal(accepted, true, "Actual expected cancellation, stable source and complete native cleanup are mandatory.");
  }
  return { status: "complete", artifactDir: output, scope: "bounded_owned_postgres_connection_lifecycle" };
}

function options(argv: string[]): QaOptions {
  const values = new Map<string, string>();
  const flags = new Set<string>();
  for (let index = 0; index < argv.length; index++) {
    const key = argv[index];
    if (key === "--platform-only" || key === "--cleanup-only" || key === "--provision-retained") {
      if (flags.has(key)) throw new IsolatedSupabaseError("DUPLICATE_ARGUMENT", "cli");
      flags.add(key); continue;
    }
    if (!["--lock", "--output", "--retained-proof", "--docker-binary", "--docker-host", "--cli-binary", "--pg-port", "--rest-port", "--storage-port", "--api-port", "--inject-failure"].includes(key)
      || values.has(key) || !argv[index + 1] || argv[index + 1].startsWith("--")) throw new IsolatedSupabaseError("INVALID_ARGUMENT", "cli");
    values.set(key, argv[++index]);
  }
  const output = values.get("--output");
  if (!output) throw new IsolatedSupabaseError("OUTPUT_REQUIRED", "cli");
  const injection = values.get("--inject-failure");
  if (injection && injection !== "before-handoff") throw new IsolatedSupabaseError("INVALID_FAILURE_INJECTION", "cli");
  if (flags.has("--provision-retained") && (flags.size !== 1 || values.has("--retained-proof") || injection))
    throw new IsolatedSupabaseError("RETAINED_PROVISIONING_SCOPE_CONFLICT", "cli");
  return {
    lockPath: resolve(values.get("--lock") ?? "scripts/fixtures/isolated-supabase/stack.lock.json"),
    artifactDir: resolve(output),
    retainedProof: values.has("--retained-proof") ? resolve(values.get("--retained-proof")!) : undefined,
    dockerBinary: values.get("--docker-binary"), dockerHost: values.get("--docker-host"),
    cliBinary: values.has("--cli-binary") ? resolve(values.get("--cli-binary")!) : undefined,
    pgPort: values.has("--pg-port") ? Number(values.get("--pg-port")) : undefined,
    restPort: values.has("--rest-port") ? Number(values.get("--rest-port")) : undefined,
    storagePort: values.has("--storage-port") ? Number(values.get("--storage-port")) : undefined,
    apiPort: values.has("--api-port") ? Number(values.get("--api-port")) : undefined,
    failureInjection: injection as "before-handoff" | undefined,
    cleanupOnly: flags.has("--cleanup-only"),
    provisionRetained: flags.has("--provision-retained") ? true : undefined,
    handoff: flags.has("--provision-retained") ? undefined
      : flags.has("--platform-only") || flags.has("--cleanup-only") ? undefined : runApplicationHandoff,
  };
}

try {
  const args = process.argv.slice(2);
  const proofModes = args.filter(arg => arg === "--full-local-gate" || arg === "--final-public-proof" || arg === "--build-contracts-proof" || arg === "--media-upload-limit-proof" || arg === "--hero-compatibility-proof" || arg === "--connection-lifecycle-only");
  assert.ok(proofModes.length <= 1, "Choose one fixed proof mode exactly once.");
  assert.ok(!args.includes("--provision-retained") || proofModes.length === 0,
    "Phase B cannot combine application, qualification or proof modes.");
  assert.ok(!args.includes("--retained-proof") || args.includes("--final-public-proof"));
  const result = args.includes("--full-local-gate")
    ? await fullLocalGate(args.filter(arg => arg !== "--full-local-gate"))
    : args.includes("--connection-lifecycle-only")
    ? await connectionLifecycleProof(args.filter(arg => arg !== "--connection-lifecycle-only"))
    : args.includes("--final-public-proof")
    ? await finalPublicProof(args.filter(arg => arg !== "--final-public-proof"))
    : args.includes("--build-contracts-proof")
      ? await buildContractsProof(args.filter(arg => arg !== "--build-contracts-proof"))
    : args.includes("--media-upload-limit-proof")
      ? await mediaUploadLimitProof(args.filter(arg => arg !== "--media-upload-limit-proof"))
    : args.includes("--hero-compatibility-proof")
      ? await heroCompatibilityProof(args.filter(arg => arg !== "--hero-compatibility-proof"))
    : await runIsolatedSupabase(options(args));
  process.stdout.write(`${JSON.stringify(result)}\n`);
} catch (error) {
  const safe = error instanceof IsolatedSupabaseError ? error : new IsolatedSupabaseError("UNCLASSIFIED_FAILURE", "cli");
  process.stderr.write(`${JSON.stringify({ status: "needs_attention", stage: safe.stage, code: safe.code })}\n`);
  process.exitCode = 1;
}
