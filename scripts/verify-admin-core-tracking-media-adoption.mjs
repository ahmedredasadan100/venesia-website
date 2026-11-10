import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createJiti} from 'jiti';
import ts from 'typescript';
import {assertCoreTrackingMediaCompletion,coreTrackingMediaExpected,assertCoreTrackingPreservedFields,readCoreTrackingPreservedFields} from './fixtures/admin-core-tracking-media-adoption.mjs';
import {PRESENTATION_CONTROL_ASSETS} from './fixtures/admin-core-presentation-controls-contract.mjs';
const jiti=createJiti(import.meta.url,{fsCache:false,moduleCache:false});
const {ADMIN_FORM_SYSTEM_ADOPTION_MANIFEST:formManifest}=await jiti.import('../src/lib/admin/form-system/adoption-manifest.ts');
const {ADMIN_COLLECTION_SURFACE_ADOPTION:collectionManifest}=await jiti.import('../src/lib/admin/interaction-system/adoption-manifest.ts');
const sourceSha256='a'.repeat(64),ownedRunId='controlled-owned-run',actorId=7,videoKey=randomUUID(),imageKeys=[randomUUID(),randomUUID(),randomUUID()];
function fixture(){
 const consumer='project-tracking-create-edit',routePathname='/admin/projects/30/tracking/items/41',ids=[101,102],children=[];
 const mediaEvidence=['create','edit'].map((phase,index)=>{const expectedMedia=coreTrackingMediaExpected(phase,videoKey),rows=expectedMedia.map((row,i)=>({...row,id:i===1?(index===0?112:114):i===0?111:113,update_id:51,client_key:i===2?videoKey:imageKeys[index===1&&i===1?2:i]}));children.push(rows);const indices=phase==='create'?[0,0,1,2,2,0,0,0,1,2,2]:[2,0,0,1,2,0];return{receiptId:randomUUID(),sourceSha256,phase,surface:'update-'+phase,routePathname,videoClientKey:videoKey,expectedMedia,catalogAssets:indices.map(i=>({id:randomUUID(),objectKey:PRESENTATION_CONTROL_ASSETS[i],publicUrl:'/'+PRESENTATION_CONTROL_ASSETS[i],displayName:'Owned image '+i})),operations:phase==='create'?['gallery-cancel-original','gallery-add-two','gallery-reorder','gallery-cancel-replace','gallery-replace-restore','video-create','poster-cancel-select-replace-cancel-remove-select','video-remove-unsaved']:['gallery-remove-persisted','gallery-add-replacement','video-edit-retains-client-key','poster-cancel-select-replace-cancel-remove-select','video-remove-unsaved'],unrelatedFieldsPreserved:true,actualCatalogApi:true,exactTriggerReturn:true,reloaded:true,requiresNativeSaveAndReload:true,automaticCoverage:[],globalClosed:false};});
 const permissionEvidence=['create','edit'].map((phase,i)=>({caseId:'core-operational-update-update-'+phase,status:'pass',formConsumer:consumer,surface:'update-'+phase,sourceSha256,ownedRunId,originalUiSuccessVerified:true,originalNativeSaveVerified:true,originalProjectionCount:1,originalNativeSaveReceipt:ids[i]}));
 const records=['create','edit'].map((phase,i)=>({id:ids[i],caseId:permissionEvidence[i].caseId,kind:'form-save-native',status:'partial-not-global-pass',formConsumer:consumer,surface:'update-'+phase,writes:[{table:'project_tracking_updates',id:51,deleted:false,expectedActorId:actorId,actual:{title:'Authored '+phase,item_id:41,publication_status:'draft'},audit:[{action:'project_children.'+(i===0?'create':'update'),entity_type:'project_tracking_update',entity_id:51,actor_admin_user_id:actorId,entity_label:'Authored '+phase}],trackingMedia:{rows:children[i],priorAssociationIds:i===0?[]:[111,112,113],removedAssociationIds:i===0?[]:[112],referenceRows:0,catalogIdentityCount:3}}]}));
 return{browser:{status:'pass',driverCompleted:true,inventoryOnly:false,scope:'core-closure',cohort:'domain-forms',sourceSha256,errors:[],requiredCases:['form:'+consumer+':capability:media','collection:project-tracking-updates:capability:media'].map(key=>({key,axis:'media'})),evidence:[{id:'core-operational-update-form-roundtrip',status:'pass',consumer,surfaces:['update-create','update-edit'],ids:[51],mediaEvidence,permissionEvidence}]},native:{status:'pass',ownedRunId,records},sourceSha256,ownedRunId,actorId,formManifest,collectionManifest,fixtures:{commandClosure:{tracking:{projectId:30,item:{id:41}}}}};
}
const checks=[];function test(name,fn){fn();checks.push(name);}
function assertTrackingVideoPresentation(source) {
  const tree = ts.createSourceFile('TrackingVideoFields.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const owner = tree.statements.find(node => ts.isImportDeclaration(node) && node.moduleSpecifier.getText(tree) === '"../../ui"');
  assert.ok(owner && owner.importClause?.namedBindings && ts.isNamedImports(owner.importClause.namedBindings));
  const owners = owner.importClause.namedBindings.elements.map(node => node.name.text);
  const elements = [];
  function visit(node) {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) elements.push(node);
    ts.forEachChild(node, visit);
  }
  visit(tree);
  const tags = (name) => elements.filter(node => node.tagName.getText(tree) === name);
  const attr = (node, name) => node.attributes.properties.find(item => ts.isJsxAttribute(item) && item.name.getText(tree) === name);
  const value = (node, name) => attr(node, name)?.initializer?.getText(tree);
  for (const [name, count] of [['AdminFormSection', 1], ['AdminActionButton', 2], ['AdminCard', 1], ['AdminFormGrid', 1], ['AdminFormField', 2]]) {
    assert.ok(owners.includes(name));
    assert.equal(tags(name).length, count);
  }
  assert.equal(value(tags('AdminFormSection')[0], 'surface'), '"neutral"');
  assert.ok(attr(tags('AdminFormSection')[0], 'actions'));
  assert.deepEqual(tags('AdminActionButton').map(node => value(node, 'type')), ['"button"', '"button"']);
  assert.equal(value(tags('AdminFormGrid')[0], 'columns'), '{2}');
  assert.deepEqual(tags('AdminFormField').map(node => value(node, 'label')), ['"رابط الفيديو"', '"عنوان اختياري"']);
  assert.ok(['h3', 'button', 'label'].every(name => tags(name).length === 0));
  assert.ok(tags('div').some(node => attr(node, 'data-project-tracking-video-fields')));
  const inputs = tags('input');
  assert.deepEqual(inputs.map(node => value(node, 'name')), ['"videos_json"', undefined, undefined]);
  assert.equal(value(inputs[0], 'type'), '"hidden"');
  assert.equal(value(inputs[0], 'value'), '{JSON.stringify(videos)}');
  assert.equal(value(inputs[1], 'type'), '"url"');
  assert.equal(value(inputs[1], 'dir'), '"ltr"');
  assert.ok(attr(inputs[1], 'required'));
  assert.equal(value(tags('AdminMediaImageField')[0], 'name'), '{`poster_${video.client_key}`}');
}

const videoSource = readFileSync(new URL('../src/components/admin/projects/tracking/TrackingVideoFields.tsx', import.meta.url), 'utf8');
test('Tracking Video uses canonical nested presentation and preserves native media binding', () => assertTrackingVideoPresentation(videoSource));
for (const [name, original, replacement] of [
  ['double panel', 'surface="neutral"', 'surface="panel"'],
  ['local field', /<AdminFormField label="رابط الفيديو">([\s\S]*?)<\/AdminFormField>/u, '<label>رابط الفيديو$1</label>'],
  ['submitting repeater action', 'type="button"', 'type="submit"'],
  ['extra native field', 'type="url"', 'type="url" name="video_url"'],
  ['missing URL validation', /\brequired\b(?=\r?\n)/u, ''],
]) test('Tracking Video rejects ' + name, () => {
  const mutant = videoSource.replace(original, replacement);
  assert.notEqual(mutant, videoSource);
  assert.throws(() => assertTrackingVideoPresentation(mutant));
});
const proof=x=>x.browser.evidence[0].mediaEvidence[1],write=x=>x.native.records[1].writes[0];
test('Exact two accepted Tracking saves bind original native child identities, order, removals, catalog and actor audit',()=>{const result=assertCoreTrackingMediaCompletion(fixture());assert.equal(result.exactWrites,2);assert.equal(result.candidateRequiredCases.length,2);assert.deepEqual(result.automaticCoverage,[]);assert.equal(result.globalClosed,false);});
test('Tracking media fixed-six selector retains exact original native joins',()=>{const value=fixture();value.browser.journeySelection='domain-forms-final-six-followup';const result=assertCoreTrackingMediaCompletion(value);assert.equal(result.exactWrites,2);assert.deepEqual(result.automaticCoverage,[]);assert.equal(result.globalClosed,false);});
test('Tracking media update-only preserves both exact writes and all child joins',()=>{const value=fixture();value.browser.journeySelection='domain-forms-update-followup';const result=assertCoreTrackingMediaCompletion(value);assert.equal(result.exactWrites,2);assert.deepEqual(result.automaticCoverage,[]);assert.equal(result.globalClosed,false);});
for(const selection of ['text-topic-forms','tracking-permissions','foreign'])test('reject unrelated Tracking media selector '+selection,()=>{const value=fixture();value.browser.journeySelection=selection;assert.throws(()=>assertCoreTrackingMediaCompletion(value));});
for(const[name,mutate]of[
 ['failedBrowser',x=>x.browser.status='fail'],['unfinishedBrowser',x=>x.browser.driverCompleted=false],['wrongSource',x=>proof(x).sourceSha256='b'.repeat(64)],['wrongRoute',x=>proof(x).routePathname='/admin/projects/31/tracking/items/41'],['noReload',x=>proof(x).reloaded=false],['noGalleryRemoval',x=>proof(x).operations.shift()],['noNestedPicker',x=>proof(x).actualCatalogApi=false],['lostFocus',x=>proof(x).exactTriggerReturn=false],['lostUnrelatedFields',x=>proof(x).unrelatedFieldsPreserved=false],['forgedSelection',x=>proof(x).catalogAssets[0].publicUrl='/images/wrong.jpg'],['noVideoKey',x=>proof(x).videoClientKey=''],['duplicateReceipt',x=>proof(x).receiptId=x.browser.evidence[0].mediaEvidence[0].receiptId],['borrowedSave',x=>x.browser.evidence[0].permissionEvidence[1].originalNativeSaveReceipt=101],['wrongActor',x=>write(x).audit[0].actor_admin_user_id=8],['missingAudit',x=>write(x).audit=[]],['wrongAuditParent',x=>write(x).audit[0].entity_id=52],['wrongChildParent',x=>write(x).trackingMedia.rows[0].update_id=52],['wrongOrder',x=>write(x).trackingMedia.rows[0].sort_order=1],['oldImage',x=>write(x).trackingMedia.rows[1].public_url='/images/projects/c35/hero.jpg'],['retainedRemovedIdentity',x=>write(x).trackingMedia.rows[1].id=112],['changedRetainedIdentity',x=>write(x).trackingMedia.rows[0].id=999],['changedRetainedKey',x=>write(x).trackingMedia.rows[0].client_key=randomUUID()],['missingRemoval',x=>write(x).trackingMedia.removedAssociationIds=[]],['missingPriorIdentity',x=>write(x).trackingMedia.priorAssociationIds=[111,113]],['fabricatedManagedReference',x=>write(x).trackingMedia.referenceRows=1],['missingCatalogIdentity',x=>write(x).trackingMedia.catalogIdentityCount=2],['extraChild',x=>write(x).trackingMedia.rows.push({...write(x).trackingMedia.rows[0]})],['publishedInsteadOfDraft',x=>write(x).actual.publication_status='published'],['missingApplicability',x=>x.browser.requiredCases.pop()],['autoPromotion',x=>proof(x).automaticCoverage=['media']],['globalPromotion',x=>proof(x).globalClosed=true],
])for(const selection of [null,'domain-forms-update-followup'])test('reject '+name+' '+selection,()=>{const value=fixture();value.browser.journeySelection=selection;mutate(value);assert.throws(()=>assertCoreTrackingMediaCompletion(value));});
function preservedFixture(checked=false){return{entries:[['title',['Owned title']],['body',['Owned body']],['occurred_on',['2026-01-04']],['publication_status',checked?['draft','published']:['draft']]],publicationControls:[{tag:'INPUT',type:'hidden',value:'draft',role:null,checked:null,disabled:false},{tag:'INPUT',type:'checkbox',value:'published',role:'switch',checked,disabled:false}]};}
for(const checked of[false,true])test('preservation joins canonical hidden fallback and switch '+checked,()=>{const value=preservedFixture(checked);assert.equal(assertCoreTrackingPreservedFields(value),value);});
for(const[name,mutate]of[
 ['missing fallback',x=>x.publicationControls.shift()],['extra named control',x=>x.publicationControls.push({...x.publicationControls[0]})],['wrong fallback',x=>x.publicationControls[0].value='unpublished'],['wrong checkbox value',x=>x.publicationControls[1].value='draft'],['missing switch role',x=>x.publicationControls[1].role=null],['disabled switch',x=>x.publicationControls[1].disabled=true],['disabled hidden fallback',x=>x.publicationControls[0].disabled=true],['unchecked value mismatch',x=>x.entries[3][1]=['published']],['checked state mismatch',x=>x.publicationControls[1].checked=true],['duplicate scalar',x=>x.entries[0][1].push('extra')],['wrong field',x=>x.entries[0][0]='foreign'],['missing field',x=>x.entries.pop()],
])test('preservation rejects '+name,()=>{const value=preservedFixture();mutate(value);assert.throws(()=>assertCoreTrackingPreservedFields(value));});
for(const index of[0,1,2])test('preservation detects unrelated field '+index,()=>{const before=preservedFixture(),after=structuredClone(before);after.entries[index][1][0]+=' changed';assert.throws(()=>assert.deepEqual(assertCoreTrackingPreservedFields(after),assertCoreTrackingPreservedFields(before)));});
test('preservation detects successful publication change',()=>assert.throws(()=>assert.deepEqual(assertCoreTrackingPreservedFields(preservedFixture(true)),assertCoreTrackingPreservedFields(preservedFixture(false)))));
const observed=preservedFixture();assert.equal(await readCoreTrackingPreservedFields({evaluate:async callback=>{assert.ok(callback.toString().includes('data.getAll(name)'));assert.ok(callback.toString().includes('control.checked'));return observed;}}),observed);checks.push('actual preservation reader returns guarded full successful-control snapshot');
console.log(JSON.stringify({status:'pass',count:checks.length,checks,scope:'Controlled strict joins over actual current manifests only; actual Browser/native execution remains pending.',automaticCoverage:[],globalClosed:false}));
