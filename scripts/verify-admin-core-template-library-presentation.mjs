import ts from 'typescript';
import {createJiti} from 'jiti';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,symlinkSync} from 'node:fs';
import {join,resolve,dirname,basename} from 'node:path';
import {tmpdir} from 'node:os';
import {selectCoreLinkPreviewAction,assertCoreReadOnlyEditRequests} from './fixtures/admin-core-template-library-presentation-journeys.mjs';
import {registerHooks} from 'node:module';
import {PGlite} from '@electric-sql/pglite';
import {CORE_TEMPLATE_CARDS_SELECTION,assertCoreTemplateCardsSelectionReceipt,loadCoreTemplatePresentationPlan,assertCoreTemplatePresentationProjection,coreTemplateSearchCases,buildCoreTemplateSearchProjection,assertCoreTemplateSearchIds,assertCoreTemplateSearchObservation} from './fixtures/admin-core-template-library-presentation-plan.mjs';
import {createRemainingContentOwnerHarness} from './fixtures/remaining-content-owner-harness.mjs';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';

function searchReceipt(spec,nativeSearch,binding){return{mode:nativeSearch.mode,minLength:nativeSearch.minLength,sourceHashes:nativeSearch.sourceHashes,binding,posts:0,automaticCoverage:[],globalClosed:false,cases:nativeSearch.cases.map(item=>{const ids=item.groups.flat(),limit=Math.max(...spec.pageSizeOptions);return{...item,inputValue:item.query,queryParam:item.query||null,firstPageParam:null,limit,unrelatedParams:[],clearClicked:item.id==='clear',enterPressed:item.id!=='clear',pages:Array.from({length:Math.max(1,Math.ceil(ids.length/limit))},(_,index)=>ids.slice(index*limit,(index+1)*limit))};})};}
let controls=0;const positive=(body)=>{body();controls++;},negative=(body)=>{assert.throws(body);controls++;};

const projectDirectory=process.cwd();
const contentRowSource=readFileSync(resolve(projectDirectory,'src/app/admin/pages-blocks/blocks/content/actions.ts'),'utf8');
const heroRowSource=readFileSync(resolve(projectDirectory,'src/app/admin/pages-blocks/blocks/hero/actions.ts'),'utf8');
assert.ok(contentRowSource.includes('previewHref?: string | null'), 'Content readback permits no reachable public preview');
assert.ok(heroRowSource.includes('previewHref?: string | null'), 'Hero readback permits no published winning assignment');
function assertPreviewMember(source,name){
 const tree=ts.createSourceFile('rows.ts',source,ts.ScriptTarget.Latest,true);
 const declaration=tree.statements.find(node=>ts.isTypeAliasDeclaration(node)&&node.name.text===name);assert.ok(declaration);
 const members=[];const visit=node=>{if(ts.isPropertySignature(node)&&node.name.getText(tree)==='previewHref')members.push(node);ts.forEachChild(node,visit);};visit(declaration);
 assert.equal(members.length,1);assert.ok(members[0].questionToken);assert.equal(members[0].type.getText(tree).replace(/\s+/gu,''),'string|null');
}
for(const [source,name] of [[contentRowSource,'ContentBlockRow'],[heroRowSource,'HeroTemplateRow']]){
 positive(()=>assertPreviewMember(source,name));
 for(const replacement of ['previewHref: string | null','previewHref?: string','previewHref?: number | null'])negative(()=>assertPreviewMember(source.replace('previewHref?: string | null',replacement),name));
}
const previewOwner=await createJiti(resolve(projectDirectory,'package.json'),{fsCache:false,moduleCache:false}).import(resolve(projectDirectory,'src/lib/admin/interaction-system/entity-preview-capability.ts'));
function assertActualLibraryPreviewPolicy(source,kind){
 const rowName=kind==='hero'?'hero':'row';
 const file=ts.createSourceFile('library.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX),nodes=[];const visit=node=>{nodes.push(node);ts.forEachChild(node,visit);};visit(file);
 assert.ok(file.statements.some(node=>ts.isImportDeclaration(node)&&node.moduleSpecifier.text.endsWith('/interaction-system/entity-preview-capability')&&node.importClause?.namedBindings&&ts.isNamedImports(node.importClause.namedBindings)&&node.importClause.namedBindings.elements.some(binding=>binding.name.text==='resolveAdminEntityPreviewActions'&&!binding.propertyName)));
 const declarations=nodes.filter(node=>ts.isVariableDeclaration(node)&&node.name.getText(file)==='preview');assert.equal(declarations.length,1);const expression=declarations[0].initializer;
 assert.ok(ts.isCallExpression(expression)&&ts.isPropertyAccessExpression(expression.expression)&&expression.expression.name.text==='find');const resolver=expression.expression.expression;assert.ok(ts.isCallExpression(resolver)&&resolver.expression.getText(file)==='resolveAdminEntityPreviewActions');
 const policy=resolver.arguments[0];assert.ok(ts.isObjectLiteralExpression(policy));const property=name=>policy.properties.find(node=>ts.isPropertyAssignment(node)&&node.name.getText(file)===name)?.initializer;
 assert.equal(property('entityId')?.getText(file),rowName+'.id');assert.equal(property('publicationStatus')?.getText(file),rowName+'.status');
 const routes=property('routes');assert.ok(ts.isObjectLiteralExpression(routes)&&routes.properties.some(node=>ts.isPropertyAssignment(node)&&node.name.getText(file)==='publicView'&&node.initializer.getText(file)===rowName+'.previewHref'));
 const action=nodes.find(node=>ts.isPropertyAssignment(node)&&node.name.getText(file)==='preview'&&ts.isConditionalExpression(node.initializer));assert.ok(action&&action.initializer.condition.getText(file)==='preview');
 const access=branch=>{assert.ok(ts.isObjectLiteralExpression(branch));return branch.properties.find(node=>ts.isPropertyAssignment(node)&&node.name.getText(file)==='access')?.initializer?.getText(file);};assert.equal(access(action.initializer.whenTrue),'"allowed"');assert.equal(access(action.initializer.whenFalse),'"disabled"');
 if(kind==='hero')for(const [name,value]of [['target','"_blank"'],['rel','"noreferrer"']])assert.equal(action.initializer.whenTrue.properties.find(node=>ts.isPropertyAssignment(node)&&node.name.getText(file)===name)?.initializer?.getText(file),value);
 const evaluate=Function(rowName,'moduleKey','resolveAdminEntityPreviewActions',ts.transpileModule('const result = '+expression.getText(file),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText+';return result');
 for(const [row,href]of [[{id:901,status:'published',previewHref:'/about'},'/about'],[{id:901,status:'unpublished',previewHref:'/about'},undefined],[{id:0,status:'published',previewHref:'/about'},undefined],[{id:901,status:'published',previewHref:null},undefined],[{id:901,status:'published'},undefined],[{id:901,status:'published',previewHref:'//example.invalid'},undefined]])assert.equal(evaluate(row,kind,previewOwner.resolveAdminEntityPreviewActions)?.href,href);
}

function verifyLibraryPreviewPolicies(){
for(const [file,kinds]of [['src/components/admin/page-blocks/BlockModuleManagerClient.tsx',['breadcrumb']],['src/app/admin/pages-blocks/blocks/content/ContentBlocksTableClient.tsx',['content']],['src/app/admin/pages-blocks/blocks/BlockTemplateSummaryListClient.tsx',['media-hub','media-sidebar']],['src/app/admin/pages-blocks/blocks/hero/HeroManagerClient.tsx',['hero']]]){
 const source=readFileSync(file,'utf8');for(const kind of kinds)positive(()=>assertActualLibraryPreviewPolicy(source,kind));
 const rowName=kinds[0]==='hero'?'hero':'row';for(const [from,to]of [['publicationStatus: '+rowName+'.status','publicationStatus: "published"'],['publicView: '+rowName+'.previewHref','publicView: '+rowName+'.slug'],['preview: preview','preview: null']]){const mutant=source.replace(from,to);assert.notEqual(mutant,source);negative(()=>assertActualLibraryPreviewPolicy(mutant,kinds[0]));}
}
}
function verifyPagePreviewProjections(plan){
const sample={id:901,name:'ordinary',slug:'privateunique',description:null,status:'published',sort_order:1,variant:'rawvariant',feed_type:'latest',config:{presentation:{variant:'editorial'}},section_key:'detailunique',widget_key:'detailunique'};
for(const kind of ['cards','cta','breadcrumb','content','feed','featured','media-hub','media-sidebar']){
 const spec=plan.find(row=>row.kind===kind),key=spec.previewAssignmentKey;
 positive(()=>assert.equal(key,'page_'+kind.replaceAll('-','_')+(['feed','featured','media-hub','media-sidebar'].includes(kind)?'_module_assignments':'_block_assignments')));
 const published={id:7,path:'/about',status:'published'};
 const cases=[
  {assignments:[],expected:null},
  {assignments:[{is_visible:false,pages:published}],expected:null},
  {assignments:[{is_visible:true,pages:null}],expected:null},
  {assignments:[{is_visible:true,pages:{...published,status:'unpublished'}}],expected:null},
  {assignments:[{is_visible:true,pages:{...published,path:'//example.invalid/unsafe'}}],expected:null},
  {assignments:[{is_visible:true,pages:{...published,path:'javascript:invalid'}}],expected:null},
  {assignments:[{is_visible:true,pages:{...published,id:0}}],expected:null},
  {assignments:[{is_visible:true,pages:published}],expected:'/about'},
  {assignments:[{is_visible:false,pages:published},{is_visible:true,pages:{...published,path:'/topics'}}],expected:'/topics'},
  {assignments:[{is_visible:true,pages:{...published,path:'/topics'}},{is_visible:true,pages:published}],expected:'/topics'},
 ];
 for(const {assignments,expected}of cases)positive(()=>{
  const input={...sample,[key]:assignments},before=JSON.stringify(input),projected=spec.pageProjection([input]);
  assert.equal(projected.length,1);assert.equal(projected[0].previewHref,expected);
  assert.equal(projected[0].status,sample.status);assert.equal(JSON.stringify(input),before);
  assert.deepEqual(spec.searchProjection([input],'privateunique').flat(),kind==='breadcrumb'?[]:[sample.id]);
 });
 negative(()=>spec.pageProjection([sample]));
 negative(()=>spec.pageProjection([{...sample,[key]:null}]));
}
return sample;
}
const heroReadFile='src/app/admin/pages-blocks/blocks/hero/actions.ts',heroReadSource=readFileSync(heroReadFile,'utf8');
function heroPreviewHarness(source=heroReadSource){
 const state={templates:[],pages:[],assignments:[],reads:[],deny:false,fail:null,active:0,peak:0,winnerCalls:[],cacheCalls:[],projectReads:0};
 function from(table){
  assert.ok(['hero_templates','pages','hero_assignments'].includes(table),'Unexpected Hero Preview table '+table);
  const filters=[],orders=[];let limit,select;
  const query={select(value){select=value;return query;},eq(key,value){filters.push(['eq',key,value]);return query;},in(key,value){filters.push(['in',key,value]);return query;},order(key,options){orders.push([key,options.ascending]);return query;},limit(value){limit=value;return query;},async maybeSingle(){const result=await execute();return{...result,data:result.data?.[0]??null};},then(resolve,reject){return execute().then(resolve,reject);}};
  async function execute(){
   const evidence={table,select,filters:structuredClone(filters),orders:structuredClone(orders)};state.reads.push(evidence);
   if(state.fail?.(evidence))return{data:null,error:{message:'isolated_hero_read_failure'}};
   let rows=table==='pages'?state.pages:table==='hero_templates'?state.templates.map(row=>({...row,hero_assignments:state.assignments.filter(assignment=>assignment.hero_id===row.id)})):state.assignments.map(row=>({...row,hero_templates:state.templates.find(template=>template.id===row.hero_id)??null}));
   rows=rows.filter(row=>filters.every(([op,key,value])=>op==='in'?value.includes(row[key]):row[key]===value));
   for(const[key,ascending]of [...orders].reverse())rows=[...rows].sort((a,b)=>((a[key]>b[key])-(a[key]<b[key]))*(ascending?1:-1));
   return{data:structuredClone(limit===undefined?rows:rows.slice(0,limit)),error:null};
  }
  return query;
 }
 let publicOwner;
 const infrastructure=new Map([
  ['src/lib/supabase-admin',{getSupabaseAdmin:()=>({from})}],
  ['src/lib/admin/auth/require-admin-session',{async requireAdminSession(){if(state.deny)throw Error('isolated_hero_permission');return{id:7};}}],
  ['src/lib/cache/public-cache-generation',{cachePublicRead(callback,key){state.cacheCalls.push(key);return callback;},async advancePublicCacheGeneration(){}}],
  ['src/lib/admin/links/hero-config',{async resolveHeroConfigLinks(config){assert.deepEqual(config,{});return config;}}],
  ['src/lib/admin/media-catalog/deleted-reference-state',{async omitDeletedManagedMedia(value){assert.ok(Object.values(value).every(item=>item===undefined));return value;}}],
  ['src/lib/projects/load-published-projects',{async loadPublishedProjects(){state.projectReads++;assert.fail('No representative Project fallback belongs to Hero Library Preview');}}],
 ]);
 const publicHarness=createRemainingContentOwnerHarness(projectDirectory,{additionalPorts:infrastructure});
 publicOwner=publicHarness.load(resolve(projectDirectory,'src/lib/load-hero-section.ts'));
 const ports=new Map(infrastructure);ports.set('src/lib/load-hero-section',{async getHeroSectionState(slug){state.winnerCalls.push(slug);state.peak=Math.max(state.peak,++state.active);try{return await publicOwner.getHeroSectionState(slug);}finally{state.active--;}}});
 const harness=createRemainingContentOwnerHarness(projectDirectory,{sourceOverrides:new Map([[heroReadFile,source]]),additionalPorts:ports});
 const read=harness.load(resolve(projectDirectory,heroReadFile),['getHeroTemplateRows']).getHeroTemplateRows;
 return{state,read,publicOwner,files:()=>[...new Set([...harness.files,...publicHarness.files])]};
}
const heroTemplate=(id,patch={})=>({id,name:'Hero '+id,slug:'hero-'+id,description:null,variant:'internal-page',style_preset:'default',status:'published',is_visible:true,sort_order:id,config:{},...patch});
const heroPage=(id,patch={})=>({id,title:'Page '+id,slug:'page-'+id,path:'/qa-page-'+id,page_type:'content',status:'published',...patch});
const heroAssignment=(heroId,pageId,patch={})=>({id:heroId*100+pageId,hero_id:heroId,target_type:'page',target_id:pageId,path:'/qa-page-'+pageId,is_active:true,priority:0,...patch});
async function assertHeroWinnerScenarios(source=heroReadSource){
 const fixture=heroPreviewHarness(source),{state,read}=fixture;
 const run=async({templates=[heroTemplate(1)],pages=[heroPage(7)],assignments=[],expected})=>{
  Object.assign(state,{templates,pages,assignments,reads:[],winnerCalls:[],cacheCalls:[],peak:0});const before=JSON.stringify({templates,pages,assignments});const rows=await read();assert.deepEqual(rows.map(row=>[row.id,row.previewHref]),expected);assert.equal(JSON.stringify({templates:state.templates,pages:state.pages,assignments:state.assignments}),before);assert.equal(state.projectReads,0);return rows;
 };
 const cases=[
  {assignments:[],expected:[[1,null]]},
  {assignments:[heroAssignment(1,7,{is_active:false})],expected:[[1,null]]},
  {assignments:[heroAssignment(1,7,{target_type:'project'})],expected:[[1,null]]},
  {assignments:[heroAssignment(1,7,{target_id:null,path:null})],expected:[[1,null]]},
  {assignments:[heroAssignment(1,7)],expected:[[1,'/qa-page-7']]},
  {assignments:[heroAssignment(1,7,{path:'/obsolete-path'})],expected:[[1,'/qa-page-7']]},
  {assignments:[heroAssignment(1,7,{target_id:null})],expected:[[1,'/qa-page-7']]},
  {assignments:[heroAssignment(1,7,{target_id:null,path:'/missing-page'})],expected:[[1,null]]},
  {pages:[heroPage(7,{status:'unpublished'})],assignments:[heroAssignment(1,7)],expected:[[1,null]]},
  {pages:[heroPage(7,{path:'//example.invalid'})],assignments:[heroAssignment(1,7)],expected:[[1,null]]},
  {pages:[heroPage(7,{path:'javascript:invalid'})],assignments:[heroAssignment(1,7)],expected:[[1,null]]},
  {templates:[heroTemplate(1,{status:'unpublished'})],assignments:[heroAssignment(1,7)],expected:[[1,null]]},
  {templates:[heroTemplate(1,{is_visible:false})],assignments:[heroAssignment(1,7)],expected:[[1,null]]},
  {templates:[heroTemplate(1,{variant:'project-detail'})],assignments:[],expected:[[1,null]]},
  {templates:[heroTemplate(1),heroTemplate(2)],assignments:[heroAssignment(1,7,{priority:1}),heroAssignment(2,7,{priority:9})],expected:[[1,null],[2,'/qa-page-7']]},
  {templates:[heroTemplate(1),heroTemplate(2)],assignments:[heroAssignment(1,7,{priority:1}),heroAssignment(2,7,{target_id:null,priority:99})],expected:[[1,'/qa-page-7'],[2,null]]},
  {templates:[heroTemplate(1,{is_visible:false}),heroTemplate(2)],assignments:[heroAssignment(1,7,{priority:9}),heroAssignment(2,7,{priority:1})],expected:[[1,null],[2,null]]},
 ];
 for(const item of cases){await run(item);if(!item.assignments.some(row=>row.is_active&&row.target_type==='page'&&(row.target_id!==null||row.path)))assert.equal(state.reads.filter(row=>row.table==='pages').length,0);}
 await run({assignments:[heroAssignment(1,7),heroAssignment(1,7,{id:999})],expected:[[1,'/qa-page-7']]});assert.deepEqual(state.winnerCalls,['page-7'],'ID/path and duplicate candidates delegate once per page');
 await run({templates:[heroTemplate(1),heroTemplate(2)],assignments:[heroAssignment(1,7,{priority:5}),heroAssignment(2,7,{priority:5})],expected:[[1,'/qa-page-7'],[2,null]]});const actualWinner=await fixture.publicOwner.getHeroSectionState('page-7');assert.equal(actualWinner.hero.id,1,'Library follows the public owner for the controlled equal-priority query order');
 const pages=Array.from({length:9},(_,index)=>heroPage(index+1));await run({pages,assignments:pages.map(page=>heroAssignment(1,page.id)),expected:[[1,'/qa-page-1']]});assert.equal(state.winnerCalls.length,9);assert.equal(state.peak,4,'Public owner reads retain bounded batches of four');assert.equal(state.reads.filter(row=>row.table==='pages'&&row.filters.some(([op])=>op==='in')).length,2);
 state.templates[0].is_visible=false;assert.deepEqual((await read()).map(row=>row.previewHref),[null],'Readback recalculates from changed public visibility, without a fixture cache');state.templates[0].is_visible=true;
 for(const table of ['hero_templates','pages','hero_assignments']){state.fail=row=>row.table===table;await assert.rejects(read(),/isolated_hero_read_failure/);state.fail=null;}
 state.deny=true;const before=state.reads.length;await assert.rejects(read(),/isolated_hero_permission/);assert.equal(state.reads.length,before);state.deny=false;
 assert.ok(state.cacheCalls.some(key=>key[0]==='hero-section-state'));assert.ok(state.cacheCalls.some(key=>key[0]==='published-page-state-by-slug'));
 return{cases:cases.length+8,files:fixture.files(),peak:state.peak};
}

async function verifyHeroPreviewProof(){
const heroWinnerProof=await assertHeroWinnerScenarios();controls+=heroWinnerProof.cases;
for(const [from,to]of [['assignment.is_active && assignment.target_type === "page"','assignment.target_type === "page"'],['previewByHeroId.get(row.id) ?? null','[...previewByHeroId.values()][0] ?? null'],['if (state.visibility === "error")','if (false)'],['pages.slice(index, index + 4)','pages.slice(index, index + 5)']]){
 const mutant=heroReadSource.replace(from,to);assert.notEqual(mutant,heroReadSource);await assert.rejects(assertHeroWinnerScenarios(mutant));controls++;
}
// No template-status bypass is accepted even when a page destination exists.
assert.equal(heroWinnerProof.peak,4);console.log('PASS Hero Preview: actual public winner, ID/path precedence, priority/tie owner, hidden/unpublished/unsafe/empty/error, bounded concurrency and fresh readback; four rejected source mutations.');
return heroWinnerProof;
}

async function verifyRemainingLifecycle(){
 const file=ts.createSourceFile('presentation.mts',readFileSync('scripts/verify-page-block-editor-presentation.mts','utf8'),ts.ScriptTarget.Latest,true);
 const node=file.statements.find(node=>ts.isFunctionDeclaration(node)&&node.name?.text==='createBlockLifecycleHarness');assert.ok(node);
 const createHarness=Function('assert','createRemainingContentOwnerHarness','ROOT','read','createElement',ts.transpileModule(node.getText(file),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText+';return createBlockLifecycleHarness')(assert,createRemainingContentOwnerHarness,projectDirectory,path=>readFileSync(resolve(projectDirectory,path),'utf8'),createElement);
 const receipt=[];
 const form=fields=>{const result=new FormData();for(const[key,value]of Object.entries(fields))for(const item of Array.isArray(value)?value:[value])result.append(key,String(item));return result;};
 for(const kind of ['breadcrumb','media-hub','media-sidebar']){
  const {harness,state,pages}=createHarness(kind),stem=kind==='breadcrumb'?'BreadcrumbBlock':kind==='media-hub'?'MediaHubModule':'MediaSidebarModule';
  const names=['update'+stem,'toggle'+stem+'Status',kind==='breadcrumb'?'bulkBreadcrumbBlocks':'bulk'+stem+'Statuses',...(kind==='breadcrumb'?['createBreadcrumbBlock','duplicateBreadcrumbBlock','deleteBreadcrumbBlock']:[])];
  const actions=harness.load(resolve(projectDirectory,'src/app/admin/pages-blocks/blocks',kind,'actions.ts'),names),route=harness.load(resolve(projectDirectory,'src/app/admin/pages-blocks/blocks',kind,'[id]/page.tsx'));
  const fields={name:'Isolated '+kind,slug:'isolated-'+kind,status:'published',variant:'default',style_preset:'premium-dark',source:'manual',show_home:'true',manual_item_0_label:'First crumb',manual_item_0_link_kind:'external',manual_item_0_link_href:'https://example.invalid/crumb',manual_item_0_link_target:'_self',manual_item_1_label:'Current crumb',section_key:'press',data_source:'topics',placement:'hub',item_limit:'6',collection_layout:'list',items_per_row:'3',widget_key:'sections',source_kind:'media-center',content_type:'news',limit:'6',presentation:'list',details_text:'عرض التفاصيل'};
  let id=901,checks=0;const prove=(value,message)=>{assert.ok(value,kind+': '+message);checks++;};
  if(kind==='breadcrumb'){const result=await actions.createBreadcrumbBlock({status:'idle',mode:'create',revision:0},form(fields));prove(result.status==='success'&&result.entityId,'Create succeeds through actual owner');id=result.entityId;prove(result.editHref.endsWith('/'+id),'Create links to actual Edit identity');}
  else state.rows.push({id,slug:'isolated-'+kind,status:'unpublished',name:'Existing fixed template',section_key:'press',widget_key:'sections',config:{},updated_at:'isolated-before'});
  const read=()=>route.default({params:Promise.resolve({id:String(id)}),searchParams:{saved:'1'}});
  prove((await read()).props.block.id===id,'Actual Edit route reads existing template');
  const saved=form({...fields,id,name:'Saved '+kind,page_ids:[36,37,36]});await assert.rejects(actions['update'+stem](saved),error=>error.href?.includes('/'+kind+'/'+id+'?saved=1'));checks++;
  const after=(await read()).props;prove(after.block.name==='Saved '+kind&&after.block.updated_at!=='isolated-before','Actual Edit readback has saved values and revision');assert.deepEqual(after.assignmentContext.assignments.map(row=>row.page_id),[36,37]);checks++;
  const row=state.rows.find(row=>row.id===id);prove(row.status==='published'&&state.assignments.every(a=>a.template_id===id),'Publication and assignment identity persist in isolated RPC');
  let readPublic;
  if(kind==='breadcrumb'){
   const loader=harness.load(resolve(projectDirectory,'src/lib/page-blocks/load-page-blocks.ts'));readPublic=()=>loader.loadPageBlockStateBySlug(pages[0].slug);
   const publicState=await readPublic(),block=publicState.blocks[0];prove(publicState.blocks.length===1&&block.templateId===id,'Public loader resolves saved Breadcrumb');
   const Section=harness.load(resolve(projectDirectory,'src/components/modules/BreadcrumbModuleSection.tsx')).default;const html=renderToStaticMarkup(createElement(Section,{config:block.template.config}));prove(html.includes('First crumb')&&html.includes('https://example.invalid/crumb')&&html.includes('Current crumb'),'Actual Breadcrumb renderer receives saved labels and resolved href');
  }else if(kind==='media-hub'){
   const loader=harness.load(resolve(projectDirectory,'src/lib/media-hub-modules/load-media-hub-modules.ts'));readPublic=()=>loader.queryMediaHubModules(pages[0].slug,{enrich:false});const result=await readPublic();prove(result.modules.length===1&&result.modules[0].isVisible&&result.modules[0].sectionKey==='press','Actual Hub assignment/config public query resolves; content enrichment is outside this case');
  }else{
   const loader=harness.load(resolve(projectDirectory,'src/lib/media-sidebar-modules/load-media-sidebar-modules.ts'));readPublic=()=>loader.queryMediaSidebarModules(pages[0].slug);const result=await readPublic();prove(result.widgets.length===1&&result.widgets[0].isVisible&&result.widgets[0].config.source==='navigation','Actual Sidebar navigation source resolves through public owner');
  }
  const visible=result=>kind==='breadcrumb'?result.blocks.length>0:result.hasRenderableModules;
  state.assignments[0].is_visible=false;prove(!visible(await readPublic()),'Hidden assignment cannot render');state.assignments[0].is_visible=true;
  row.status='unpublished';prove(!visible(await readPublic()),'Unpublished template cannot render');row.status='published';
  const assignments=state.assignments;state.assignments=[];const empty=await readPublic();prove(!visible(empty)&&!empty.hasAnyAssignmentRows,'Empty composition has no fallback');state.assignments=assignments;
  state.failRead=true;const failed=await readPublic();prove(kind==='breadcrumb'?failed.hasCompositionError:failed.sourceStatus==='error','Read errors remain explicit');state.failRead=false;
  const toggle=next=>kind==='breadcrumb'?actions.toggleBreadcrumbBlockStatus(form({id,next_status:next})):actions['toggle'+stem+'Status'](id,next);
  prove((await toggle('unpublished')).completion==='committed'&&row.status==='unpublished','Actual hide command commits');prove((await toggle('published')).completion==='committed'&&row.status==='published','Actual publish command commits');
  const bulk=actions[kind==='breadcrumb'?'bulkBreadcrumbBlocks':'bulk'+stem+'Statuses'];for(const action of ['hide','publish']){const result=await bulk(form({bulk_action:action,ids:[id]}));prove(result.completion==='committed'&&row.status===(action==='hide'?'unpublished':'published'),'Bulk '+action+' uses actual status owner');}
  const before=JSON.stringify({rows:state.rows,assignments:state.assignments});await assert.rejects(actions['update'+stem](form({...fields,id,name:''})));prove(JSON.stringify({rows:state.rows,assignments:state.assignments})===before,'Invalid draft does not write');
  await assert.rejects(actions['update'+stem](form({...fields,id,page_ids:[0]})));prove(JSON.stringify({rows:state.rows,assignments:state.assignments})===before,'Invalid page ID rejected by canonical parser');
  state.failRpc=true;await assert.rejects(actions['update'+stem](saved),/isolated atomic save failure/);state.failRpc=false;prove(JSON.stringify({rows:state.rows,assignments:state.assignments})===before,'Atomic save failure preserves data and assignments');
  state.denied=true;await assert.rejects(toggle('unpublished'),/Unauthorized/);state.denied=false;prove(JSON.stringify({rows:state.rows,assignments:state.assignments})===before,'Denied isolated actor cannot mutate');
  if(kind==='breadcrumb'){
   const duplicate=await actions.duplicateBreadcrumbBlock(form({id}));prove(duplicate.completion==='committed','Duplicate command succeeds');const copy=state.rows.find(item=>item.id!==id);prove(copy.status==='unpublished'&&JSON.stringify(copy.config)===JSON.stringify(row.config),'Duplicate preserves config and resets publication');prove(state.assignments.every(item=>item.template_id===id),'Duplicate leaves source assignments intact');
   prove((await actions.deleteBreadcrumbBlock(form({id:copy.id}))).completion==='committed'&&state.rows.length===1,'Delete removes only duplicate');prove((await bulk(form({bulk_action:'delete',ids:[id]}))).completion==='committed'&&state.rows.length===0&&state.assignments.length===0,'Bulk delete removes source in isolated cascade model');
  }else{
   const beforeDelete=JSON.stringify(state.rows);await assert.rejects(bulk(form({bulk_action:'delete',ids:[id]})));prove(JSON.stringify(state.rows)===beforeDelete,'Unsupported Media delete remains rejected');
   for(const name of ['create'+stem,'duplicate'+stem,'delete'+stem])prove(!readFileSync(resolve(projectDirectory,'src/app/admin/pages-blocks/blocks',kind,'actions.ts'),'utf8').includes('function '+name+'('),'No generic '+name+' capability is invented');
  }
  receipt.push({kind,checks,publicBoundary:kind==='media-hub'?'Actual assignment/config query; content enrichment/rendering not exercised':kind==='media-sidebar'?'Actual navigation widget public query; content collections/rendering not exercised':'Actual public loader and Breadcrumb renderer',sqlExecuted:false,hostedWrites:0});controls+=checks;console.log('PASS '+kind+' actual lifecycle ('+checks+' assertions)');
 }
 console.log('PASS Remaining lifecycle '+JSON.stringify(receipt));return receipt;
}

async function verifyMediaPublicRendering(){
 const state={queries:[],items:[],failure:false};
 const harness=createRemainingContentOwnerHarness(projectDirectory,{additionalPorts:new Map([
  ['next/navigation',{usePathname:()=>'/media-center/gallery',useSearchParams:()=>new URLSearchParams(),useRouter:()=>({})}],
  ['next/link',{__esModule:true,default:props=>{const native={...props};delete native.scroll;delete native.prefetch;return createElement('a',native);}}],
  ['next/image',{__esModule:true,default:({src,alt,className,style})=>createElement('img',{src,alt,className,style}),getImageProps:props=>({props})}],
  ['src/lib/media-center',{async getMediaListingPage(query){state.queries.push(structuredClone(query));if(state.failure)throw Error('isolated_media_listing_failure');return{items:state.items,currentPage:1,totalPages:1,totalRegular:state.items.length};}}],
 ])});
 const config=harness.load(resolve(projectDirectory,'src/lib/media-hub-modules/parse-config.ts')),sidebarConfig=harness.load(resolve(projectDirectory,'src/lib/media-sidebar-modules/parse-config.ts'));
 const owner=harness.load(resolve(projectDirectory,'src/components/media-center/renderMediaHubSections.tsx')),Listing=harness.load(resolve(projectDirectory,'src/components/media-center/MediaListingModule.tsx')).default;
 const Sidebar=harness.load(resolve(projectDirectory,'src/components/media-center/MediaSidebar.tsx')).MediaSidebarWidget,Navigation=harness.load(resolve(projectDirectory,'src/components/PublicNavigationProvider.tsx')).PublicNavigationProvider;
 const item=type=>({id:'public-fixture',topicId:711,slug:'public-fixture',title:'Saved public '+type,excerpt:'Saved public excerpt',category:'Saved category',series:'',date:'2026-11-14',publishedAt:'2026-11-14T00:00:00Z',image:'',imageAlt:'',type,showTitleOnPage:true,showImageOnPage:true,showExcerptOnPage:true,showDateOnPage:true,showCategoryOnPage:true,showSeriesOnPage:false,showIntroCardOnPage:true});
 const gallery={sectionKey:'gallery',assignmentId:1201,slot:'main',sortOrder:0,isVisible:true,title:'Gallery fixture',config:config.parseMediaHubModuleConfig({presentation:{title:'Saved gallery heading',showTitle:true,showCta:true,ctaText:'All gallery',collectionView:{layout:'list',itemsPerRow:3}}},'gallery'),sectionData:{kind:'gallery',items:[item('gallery')]}};
 let cases=0;const prove=(value,message)=>{assert.ok(value,message);cases++;};
 const markup=element=>renderToStaticMarkup(element);
 const galleryHtml=markup(owner.renderMediaHubSection(gallery));prove(galleryHtml.includes('Saved gallery heading')&&galleryHtml.includes('Saved public gallery')&&galleryHtml.includes('/media-center/gallery/public-fixture'),'Existing Gallery Hub renders saved content and canonical Gallery route');
 prove(markup(owner.renderMediaHubSection({...gallery,isVisible:false}))==='','Hidden Hub assignment renders nothing');prove(markup(owner.renderMediaHubSection({...gallery,sectionData:undefined}))==='','Missing section data renders nothing');
 const emptyHtml=markup(owner.renderMediaHubSection({...gallery,sectionData:{kind:'gallery',items:[]}}));prove(emptyHtml.includes('data-module-empty-behavior="SHELL_RESERVED"')&&emptyHtml.includes('Saved gallery heading')&&!emptyHtml.includes('Saved public gallery'),'Empty Gallery preserves its canonical reserved shell');
 prove(markup(owner.renderMediaHubSections([gallery,{...gallery,assignmentId:1202,isVisible:false}])).match(/Saved gallery heading/g)?.length===1,'Actual multi-section renderer omits hidden assignment');
 for(const type of ['gallery','video'])for(const presentation of ['list','grid']){
  const listing={...gallery,sectionKey:type==='video'?'videos':'gallery',config:config.parseMediaHubModuleConfig({placement:'listing',type,listing:{presentation,itemLimit:6,itemsPerRow:3}},type==='video'?'videos':'gallery')};
  prove(owner.renderMediaHubSection(listing)===null,'Listing requires its actual composition context');
  const publicPath=type==='video'?'/media-center/videos':'/media-center/gallery';state.items=[item(type)];const node=owner.renderMediaHubSection(listing,{listingContext:{publicPath,searchParams:{page:'2',sort:'oldest'},excludeContentIds:[44]}});assert.ok(node&&node.type===Listing);const html=markup(await node.type(node.props));
  prove(html.includes('data-media-listing-content-type="'+type+'"')&&html.includes('Saved public '+type)&&html.includes(publicPath+'/public-fixture'),'Actual '+type+'/'+presentation+' listing renderer preserves item identity');
  assert.deepEqual(state.queries.at(-1),{type,page:2,sort:'oldest',pageSize:6,search:'',excludeIds:[44]});cases++;
 }
 const listingModule={...gallery,config:config.parseMediaHubModuleConfig({placement:'listing',type:'gallery',listing:{presentation:'list',itemLimit:6,itemsPerRow:3}},'gallery')};
 state.items=[];const emptyListing=markup(await Listing({module:listingModule,publicPath:'/media-center/gallery'}));prove(emptyListing.includes('لا توجد صور متاحة حاليًا')&&!emptyListing.includes('Saved public gallery'),'Gallery listing owns its actual empty state');
 state.failure=true;await assert.rejects(Listing({module:listingModule,publicPath:'/media-center/gallery'}),/isolated_media_listing_failure/);cases++;state.failure=false;
 const nav=[{label:'Media',href:sidebarConfig.MEDIA_SIDEBAR_DEFAULT_MENU_PARENT,submenu:[{label:'Gallery navigation',href:'/media-center/gallery'},{label:'Video navigation',href:'/media-center/videos'}]}],sections={widgetKey:'sections',assignmentId:1301,slot:'sidebar',sortOrder:0,isVisible:true,title:'Sections',config:sidebarConfig.parseMediaSidebarModuleConfig({},'sections')};
 const renderSidebar=(widget,items=nav)=>markup(createElement(Navigation,{items},createElement(Sidebar,{widget})));
 const sectionHtml=renderSidebar(sections);prove(sectionHtml.includes('Gallery navigation')&&sectionHtml.includes('Video navigation')&&sectionHtml.includes('aria-current="page"'),'Actual Sidebar navigation renders canonical links/current item');prove(renderSidebar(sections,[])==='','Empty Sidebar navigation yields no invented sections');
 for(const widgetKey of ['latest','popular']){
  const widget={...sections,widgetKey,config:sidebarConfig.parseMediaSidebarModuleConfig({source:{kind:'media-center',contentType:'gallery'},limit:6,presentation:'list'},widgetKey),items:[{id:711,href:'/media-center/gallery/public-fixture',title:'Saved sidebar item',excerpt:'Sidebar excerpt',image:'',imageAlt:'',category:'',series:'',date:'',display:{title:true,image:false,excerpt:true,category:false,series:false,date:false}}]};
  const html=renderSidebar(widget);prove(html.includes('Saved sidebar item')&&html.includes('/media-center/gallery/public-fixture'),'Actual '+widgetKey+' item presenter renders resolved content');const empty=renderSidebar({...widget,items:[]});prove(empty.includes(widgetKey==='latest'?'الأحدث':'الأكثر قراءة')&&!empty.includes('Saved sidebar item'),'Empty '+widgetKey+' preserves existing panel shell');
 }
 console.log(JSON.stringify({status:'pass',selector:'hub-public-rendering',cases,listingRequests:state.queries.length,actualOwners:['renderMediaHubSections','MediaCenterHubGallery','MediaListingModule','MediaListingContent','MediaSidebarWidget','PublicNavigationProvider'],boundary:'Actual React SSR; controlled content read and Next transport ports. Existing Gallery Hub/listing, not a standalone Gallery Page Block. Sidebar visibility is asserted at public loader/composition boundary in the lifecycle selector. No Browser, hosted writes, SQL/RLS or persistent cache proof.',globalClosed:false}));
}

async function verifyFullTemplateLibrary(){
const worker='app/admin/pages-blocks/blocks/cards/[id]/page',actionId='a'.repeat(40),origin='http://127.0.0.1:3000',pathname='/admin/pages-blocks/blocks/cards/52';
const actionManifest={node:{[actionId]:{filename:'src/lib/admin/links/actions.ts',exportedName:'resolveAdminLinkAjax',workers:{[worker]:{}}}}};
const buildMetadata={appDir:projectDirectory,relativeAppDir:'',config:{outputFileTracingRoot:projectDirectory,turbopack:{root:projectDirectory}}},context={buildMetadata,projectDirectory};
positive(()=>assert.equal(selectCoreLinkPreviewAction(actionManifest,worker,context),actionId));
for(const change of [v=>v.node={},v=>v.node['b'.repeat(40)]=v.node[actionId],v=>v.node[actionId].filename='src/foreign.ts',v=>v.node[actionId].exportedName='saveAdminLinkAjax',v=>v.node[actionId].workers={},v=>{v.node.bad=v.node[actionId];delete v.node[actionId]}]){const v=structuredClone(actionManifest);change(v);negative(()=>selectCoreLinkPreviewAction(v,worker,context));}
const root=mkdtempSync(join(tmpdir(),'core-resolver-owner-')),project=join(root,'owned','public-build-source'),owner='src/lib/admin/links/actions.ts';mkdirSync(join(project,'src/lib/admin/links'),{recursive:true});writeFileSync(join(project,owner),readFileSync(resolve(projectDirectory,owner)));
try{
 const metadata={appDir:project,relativeAppDir:'owned/public-build-source',config:{outputFileTracingRoot:root,turbopack:{root}}},ctx={buildMetadata:metadata,projectDirectory:project},nested=structuredClone(actionManifest);nested.node[actionId].filename='owned/public-build-source/'+owner;
 positive(()=>assert.equal(selectCoreLinkPreviewAction(nested,worker,ctx),actionId));positive(()=>assert.equal(selectCoreLinkPreviewAction(actionManifest,worker,ctx),actionId));
 positive(()=>{let projection;const invalid=structuredClone(nested);invalid.node[actionId].workers={foreign:{}};assert.throws(()=>selectCoreLinkPreviewAction(invalid,worker,{...ctx,recordProjection:v=>{projection=v;}}));assert.equal(projection.matches,0);assert.equal(projection.candidates.length,1);assert.equal(projection.candidates[0].workerPresent,false);assert.equal(Object.hasOwn(projection,'encryptionKey'),false);assert.equal(JSON.stringify(projection).includes(actionId),false);});
 for(const filename of ['foreign/public-build-source/'+owner,'owned/other/'+owner,'prefix/'+owner,'../'+owner,'owned/public-build-source/src/lib/admin/links/other.ts']){const invalid=structuredClone(nested);invalid.node[actionId].filename=filename;negative(()=>selectCoreLinkPreviewAction(invalid,worker,ctx));}
 for(const change of [m=>m.appDir=root,m=>m.relativeAppDir='other',m=>m.config.turbopack.root=project,m=>m.config.outputFileTracingRoot=project,m=>{m.config.outputFileTracingRoot=join(root,'owned');m.config.turbopack.root=join(root,'owned');}]){const invalid=structuredClone(metadata);change(invalid);negative(()=>selectCoreLinkPreviewAction(nested,worker,{...ctx,buildMetadata:invalid}));}
 negative(()=>selectCoreLinkPreviewAction(nested,'app/admin/foreign/[id]/page',ctx));
 const duplicate=structuredClone(nested);duplicate.node['b'.repeat(40)]=structuredClone(actionManifest.node[actionId]);negative(()=>selectCoreLinkPreviewAction(duplicate,worker,ctx));
 const foreign=join(root,'foreign');mkdirSync(join(foreign,'src/lib/admin/links'),{recursive:true});writeFileSync(join(foreign,owner),'foreign');const sibling={appDir:project,relativeAppDir:'../owned/public-build-source',config:{outputFileTracingRoot:foreign,turbopack:{root:foreign}}};negative(()=>selectCoreLinkPreviewAction(nested,worker,{...ctx,buildMetadata:sibling}));
 const linked=join(root,'linked');mkdirSync(join(linked,'src/lib/admin'),{recursive:true});symlinkSync(join(foreign,'src/lib/admin/links'),join(linked,'src/lib/admin/links'),'junction');negative(()=>selectCoreLinkPreviewAction(actionManifest,worker,{projectDirectory:linked,buildMetadata:{appDir:linked,relativeAppDir:'linked',config:{outputFileTracingRoot:root,turbopack:{root}}}}));
}finally{assert.equal(resolve(root),root);assert.equal(dirname(root),resolve(tmpdir()));assert.ok(basename(root).startsWith('core-resolver-owner-'));rmSync(root,{recursive:true,force:true});}
const expectedValues=[{link_kind:'internal',linked_type:'pages',linked_id:7,href:'/qa-admin-page-interaction',target:'_self'}],requestEvidence={method:'POST',url:origin+pathname,actionId,contentType:'text/plain;charset=UTF-8',body:JSON.stringify(expectedValues)};
const args={origin,pathname,actionId,expectedValues};
positive(()=>assert.equal(assertCoreReadOnlyEditRequests([requestEvidence],args).count,1));
positive(()=>assert.equal(assertCoreReadOnlyEditRequests([],{origin,pathname,actionId:null,expectedValues:[]}).count,0));
for(const change of [v=>v.method='GET',v=>v.url='https://example.com'+pathname,v=>v.url=origin+'/admin/other',v=>v.actionId='b'.repeat(40),v=>v.actionId='',v=>v.contentType='application/json',v=>v.body='{',v=>v.body=JSON.stringify([...expectedValues,'extra']),v=>v.body=JSON.stringify([{...expectedValues[0],linked_id:8}])]){const v=structuredClone(requestEvidence);change(v);negative(()=>assertCoreReadOnlyEditRequests([v],args));}
negative(()=>assertCoreReadOnlyEditRequests([],args));negative(()=>assertCoreReadOnlyEditRequests([requestEvidence,requestEvidence],args));negative(()=>assertCoreReadOnlyEditRequests([requestEvidence],{origin,pathname,actionId:null,expectedValues:[]}));

const plan=await loadCoreTemplatePresentationPlan();
positive(()=>assert.equal(new Set(plan.map(row=>row.consumer)).size,plan.length));
// Selected page projection and inherited options must remain exact; no generic
// name/slug substitute may mask retired rows or private Breadcrumb identity.
const sample=verifyPagePreviewProjections(plan);
positive(()=>assert.deepEqual(plan.find(spec=>spec.kind==='breadcrumb').searchProjection([sample],'privateunique'),[]));
for(const kind of ['cards','cta','feed','featured','content','hero','media-hub','media-sidebar'])positive(()=>assert.deepEqual(plan.find(spec=>spec.kind===kind).searchProjection([sample],'privateunique').flat(),[901]));
positive(()=>assert.deepEqual(plan.find(spec=>spec.kind==='content').searchProjection([{...sample,slug:'media-center-news-listing-shell'}],''),[]));
positive(()=>assert.deepEqual(plan.find(spec=>spec.kind==='feed').searchProjection([{...sample,feed_type:'unique_feed_value'}],'unique_feed_value').flat(),[901]));
for(const kind of ['media-hub','media-sidebar']){const spec=plan.find(row=>row.kind===kind);positive(()=>assert.deepEqual(spec.searchProjection([sample],'detailunique').flat(),[901]));const groups=spec.searchProjection([{...sample,id:901},{...sample,id:902},{...sample,id:903,sort_order:2}],'');positive(()=>assertCoreTemplateSearchIds(groups,[902,901,903]));negative(()=>assertCoreTemplateSearchIds(groups,[903,902,901]));negative(()=>assertCoreTemplateSearchIds(groups,[902,902,903]));positive(()=>assertCoreTemplateSearchIds(groups,[902],{offset:0,count:1}));}
for(const kind of ['cards','cta'])negative(()=>assertCoreTemplateSearchIds(plan.find(row=>row.kind===kind).searchProjection([{...sample,id:901},{...sample,id:902}],''),[902,901]));
negative(()=>coreTemplateSearchCases('foreign'));negative(()=>assertCoreTemplateSearchIds([[1],[1]],[1,1]));negative(()=>assertCoreTemplateSearchIds([[1]],[]));
const fixtures=new Map();
for(const spec of plan){
 const rows=Array.from({length:spec.rowCount},(_,index)=>({id:index+101,name:'Name '+(spec.rowCount-index),slug:'slug-'+((index*7)%spec.rowCount+1),status:index%2?'published':'unpublished',updated_at:new Date(Date.UTC(2026,0,1,0,0,(index*5)%spec.rowCount)).toISOString(),variant:spec.variants[index%spec.variants.length]?.[0],feed_type:spec.variants[index%spec.variants.length]?.[0],config:{presentation:{variant:spec.variants[index%spec.variants.length]?.[0]}},...(spec.detailField?{[spec.detailField]:spec.detailValues[index%spec.detailValues.length]}:{})}));fixtures.set(spec.kind,rows);
 const observation={pages:Array.from({length:Math.ceil(rows.length/spec.pageSize)},(_,index)=>rows.slice(index*spec.pageSize,(index+1)*spec.pageSize).map(row=>row.id)),sorts:spec.sorts.map(sort=>({key:sort.key,ascending:spec.expectedIds(rows,sort.key,'asc'),descending:spec.expectedIds(rows,sort.key,'desc'),reset:spec.expectedIds(rows)}))};
 positive(()=>assertCoreTemplatePresentationProjection(spec,rows,observation));
 for(const key of ['ascending','descending','reset'])for(const sort of spec.sorts){const bad=structuredClone(observation),item=bad.sorts.find(row=>row.key===sort.key);[item[key][0],item[key][1]]=[item[key][1],item[key][0]];negative(()=>assertCoreTemplatePresentationProjection(spec,rows,bad));}
 for(const modify of [bad=>bad.sorts.pop(),bad=>bad.sorts.push(bad.sorts[0]),bad=>bad.sorts[0].key='unregistered',bad=>bad.pages.pop(),bad=>bad.pages[1][0]=bad.pages[0][0],bad=>bad.pages.reverse()]){const bad=structuredClone(observation);modify(bad);negative(()=>assertCoreTemplatePresentationProjection(spec,rows,bad));}
 const namespace='qa-library-presentation-abcdef012345-'+spec.kind,searchRows=rows.map((row,index)=>({...row,name:namespace+' '+index,sort_order:index+1}));
 const searchNative=buildCoreTemplateSearchProjection(spec,searchRows,namespace),binding={beforeCheckpointId:randomUUID(),afterCheckpointId:randomUUID(),actorId:91,ownedRunId:'controlled-run',moduleKind:spec.kind,consumer:spec.consumer};const search=searchReceipt(spec,searchNative,binding);
 positive(()=>assertCoreTemplateSearchObservation(spec,searchNative,search,binding));positive(()=>assert.equal(searchNative.cases.at(-1).groups.flat().length,spec.rowCount));positive(()=>assert.deepEqual(searchNative.cases.slice(0,5).map(item=>item.groups.flat()),[[],[],[],[],[]]));positive(()=>assert.equal(searchNative.cases.find(item=>item.id==='one-character').groups.flat().length,spec.rowCount));
 for(const scenario of coreTemplateSearchCases(namespace).slice(0,5)){const punctuationRow={...searchRows[0],name:scenario.query};positive(()=>assert.deepEqual(spec.searchProjection([punctuationRow],scenario.query).flat(),[punctuationRow.id]));positive(()=>assert.deepEqual(spec.searchProjection([searchRows[0]],scenario.query),[]));}
 for(const change of [v=>v.cases.pop(),v=>v.cases.push(v.cases[0]),v=>v.cases.reverse(),v=>v.cases[0].query='foreign',v=>v.cases[0].queryParam='foreign',v=>v.cases[0].inputValue='foreign',v=>v.cases[0].pages=[[searchRows[0].id]],v=>v.cases.at(-1).pages[0].pop(),v=>v.cases.at(-1).pages[0].push(999),v=>v.cases.at(-1).pages[0].reverse(),v=>v.cases[6].clearClicked=false,v=>v.cases[0].enterPressed=false,v=>v.cases[0].firstPageParam='2',v=>v.cases[0].unrelatedParams=[['status','published']],v=>v.cases[0].limit=10,v=>v.sourceHashes.page='foreign',v=>v.binding.actorId=92,v=>v.binding.ownedRunId='foreign',v=>v.binding.beforeCheckpointId=randomUUID(),v=>v.binding.moduleKind='foreign',v=>v.minLength=2,v=>v.mode='server',v=>v.posts=1,v=>v.automaticCoverage=['invented'],v=>v.globalClosed=true]){const bad=structuredClone(search);change(bad);negative(()=>assertCoreTemplateSearchObservation(spec,searchNative,bad,binding));}
 const equalRows=rows.map(row=>({...row,status:'published'}));negative(()=>assertCoreTemplatePresentationProjection(spec,equalRows,observation));
 // Equal values must retain native sort_order, including descending. No new
 // ID tie-breaker can be substituted for the existing stable-sort contract.
 const status=observation.sorts.find(row=>row.key==='status'),groups=Map.groupBy(rows,row=>String(spec.sortValue(row,'status')));for(const group of groups.values())for(const direction of ['ascending','descending'])positive(()=>assert.deepEqual(status[direction].filter(id=>group.some(row=>row.id===id)),group.map(row=>row.id)));
}

// Exercise the real verifier SQL, request validation and exact finally cleanup
// against in-memory PostgreSQL-compatible SQL. This is explicitly not the owned
// native PostgreSQL or authenticated Product Browser proof.
const nativeUrl=new URL('./verify-admin-core-template-library-presentation-isolated.mts',import.meta.url).href;
const hooks=registerHooks({resolve(specifier,context,next){if(context.parentURL===nativeUrl&&specifier==='./lib/isolated-supabase.mts')return{url:'data:text/javascript,'+encodeURIComponent('import assert from "node:assert/strict"; export function assertOwnedLocalHandle(h){assert.equal(h.controlledVerifierPort,true)}'),shortCircuit:true};if(context.parentURL===nativeUrl&&specifier==='./verify-admin-core-domain-readback-isolated.mts')return{url:'data:text/javascript,'+encodeURIComponent('export async function readCoreFixedQaActor(connection){return Number((await connection.query("select 91::int id")).rows[0].id)}'),shortCircuit:true};return next(specifier,context);}});
const native=await import('./verify-admin-core-template-library-presentation-isolated.mts');hooks.deregister();
// Execute the actual Cards value producer and AdminLinkField effect. The Action
// receives value, not the separate serialized hidden-input representation.
const product=createJiti(import.meta.url,{fsCache:false,moduleCache:false});
const {linkDefaultFromContainer}=product('../src/lib/admin/links/link-defaults.ts');
const {serializeAdminLink,deserializeAdminLink}=product('../src/lib/admin/links/serialize.ts');
const parseTsx=file=>ts.createSourceFile(file,readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const cardsSource=parseTsx('src/components/admin/page-blocks/CardsModuleEditClient.tsx'),renderCard=cardsSource.statements.find(node=>ts.isFunctionDeclaration(node)&&node.name?.text==='renderCardHref');assert.ok(renderCard);
const renderJs=ts.transpileModule(renderCard.getText(cardsSource),{compilerOptions:{target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,jsxFactory:'jsx'}}).outputText;
const renderActual=new Function('jsx','AdminLinkField','linkDefaultFromContainer',renderJs+';return renderCardHref;')((type,props)=>({type,props}),Symbol.for('AdminLinkField'),linkDefaultFromContainer);
const fieldSource=parseTsx('src/components/admin/ui/AdminLinkField.tsx');let effect;
const visitEffect=node=>{if(ts.isCallExpression(node)&&ts.isIdentifier(node.expression)&&node.expression.text==='useEffect'){assert.equal(effect,undefined);effect=node.arguments[0];}ts.forEachChild(node,visitEffect);};visitEffect(fieldSource);assert.ok(effect);
const actualPreviewValues=item=>{const value=renderActual(item,0).props.defaultValue,calls=[];const callback=new Function('value','valueKey','display','resolveAdminLinkAjax','setDisplay','unstable_rethrow','return ('+effect.getText(fieldSource)+');')(value,JSON.stringify(serializeAdminLink(value)),null,next=>{calls.push(structuredClone(next));return Promise.resolve({ok:false});},()=>assert.fail('Unexpected display update'),error=>{throw error;});const cleanup=callback();cleanup?.();return calls;};
for(const item of [{title:'Legacy card',href:'/qa-admin-page-interaction'},{title:'Structured card',link:{link_kind:'internal',linked_type:'pages',linked_id:7,href:'/qa-admin-page-interaction',target:'_self'}},{title:'Unlinked card'}]){
 const actual=actualPreviewValues(item),expected=native.coreTemplateLinkPreviewValues('cards',{config:{items:[item]}}),context={origin,pathname,actionId:actual.length?actionId:null,expectedValues:expected};
 positive(()=>assert.deepEqual(expected,actual));positive(()=>assert.equal(assertCoreReadOnlyEditRequests(actual.map(value=>({...requestEvidence,body:JSON.stringify([value])})),context).count,actual.length));
}
const legacyItem={title:'Legacy card',href:'/qa-admin-page-interaction'},legacyValues=actualPreviewValues(legacyItem),legacyExpected=native.coreTemplateLinkPreviewValues('cards',{config:{items:[legacyItem]}}),legacyArgs={origin,pathname,actionId,expectedValues:legacyExpected},legacyRequest={...requestEvidence,body:JSON.stringify(legacyValues)};
positive(()=>assert.deepEqual(legacyExpected,[{link_kind:'legacy',href:'/qa-admin-page-interaction',target:'_self'}]));
negative(()=>assertCoreReadOnlyEditRequests([legacyRequest],{...legacyArgs,expectedValues:legacyExpected.map(deserializeAdminLink)}));
for(const change of [value=>value.href='/foreign',value=>value.target='_blank',value=>value.link_kind='external',value=>value.linked_id=7,value=>value.foreign=null,value=>value.linked_type=null,value=>value.anchor=null,value=>value.meta=null,value=>delete value.target]){const value=structuredClone(legacyValues[0]);change(value);negative(()=>assertCoreReadOnlyEditRequests([{...legacyRequest,body:JSON.stringify([value])}],legacyArgs));}
positive(()=>assert.deepEqual(native.coreTemplateLinkPreviewValues('hero',{config:{items:[legacyItem]}}),[]));

const request=(kind,phase)=>({id:randomUUID(),kind:'template-library-presentation-state',moduleKind:kind,phase});
positive(()=>native.validateCoreTemplatePresentationRequest(request(plan[0].kind,'before')));
for(const change of [row=>row.sql='delete',row=>row.id='bad',row=>row.kind='other',row=>row.phase='all',row=>row.actorId=1]){const row=request(plan[0].kind,'before');change(row);negative(()=>native.validateCoreTemplatePresentationRequest(row));}
const db=new PGlite();await db.exec('create table admin_user_preferences(admin_user_id bigint,view_key text,preferences jsonb,created_at timestamptz default now(),updated_at timestamptz default now(),primary key(admin_user_id,view_key)); create table admin_audit_logs(id bigint primary key,action text); create table hero_assignments(id bigint,hero_id bigint);');
const templates=[];
for(const spec of plan){await db.exec(`create table ${spec.table}(id bigserial primary key,name text,slug text unique,status text,config jsonb,variant text,feed_type text,section_key text,widget_key text,sort_order integer,created_at timestamptz,updated_at timestamptz);`);const source=await db.query(`insert into ${spec.table}(name,slug,status,config,variant,sort_order) values('Native source','native-source','published','{"presentation":{"variant":"editorial"}}','default',1),('Native source two','native-source-two','published','{"presentation":{"variant":"editorial"}}','default',2) returning id`);templates.push(...source.rows.map(row=>({kind:spec.kind,id:Number(row.id),assigned:false})));}
await db.query('update '+plan.find(row=>row.kind==='cards').table+' set config=$1::jsonb where id=2',[JSON.stringify({presentation:{variant:'editorial'},items:[{title:'Controlled card',link:{link_kind:'internal',linked_type:'pages',linked_id:7,href:'/qa-admin-page-interaction',target:'_self'}}]})]);
const original={visibleColumns:['slug'],special:'preserve exact original'};await db.query('insert into admin_user_preferences values(91,$1,$2::jsonb,\'2026-01-01T00:00:00.123456Z\',\'2026-01-02T00:00:00.654321Z\')',[plan[0].viewKey,JSON.stringify(original)]);
const handle={controlledVerifierPort:true,identity:{runId:'control-run-unique'},withDatabaseConnection:async callback=>callback({query:(sql,values=[])=>db.query(sql,values)})};
try{
 const seeded=await native.seedOwnedCoreTemplatePresentationFixture(handle,{pages:{templates}});positive(()=>assert.deepEqual(Object.keys(seeded.templateLibraryPresentation.contexts).sort(),plan.map(row=>row.kind).sort()));
 const evidence=[];
 for(const spec of plan){
  const before=await native.readCoreTemplatePresentationCheckpoint(handle,request(spec.kind,'before'));controls++;
  positive(()=>assert.equal(before.rows[0].linkPreviewValues.length,spec.kind==='cards'?1:0));
  await assert.rejects(()=>native.readCoreTemplatePresentationCheckpoint(handle,request(spec.kind,'after')));controls++;
  await db.query(`update ${spec.table} set name='Unexpected mutation' where id=$1`,[before.rows[0].id]);await assert.rejects(()=>native.readCoreTemplatePresentationCheckpoint(handle,request(spec.kind,'columns-hidden')));controls++;
  await db.query(`update ${spec.table} set name=$1 where id=$2`,[before.rows[0].name,before.rows[0].id]);
  await db.query("insert into admin_audit_logs values(1,'unexpected')");await assert.rejects(()=>native.readCoreTemplatePresentationCheckpoint(handle,request(spec.kind,'columns-hidden')));controls++;await db.query('delete from admin_audit_logs where id=1');
  await db.query('update admin_user_preferences set preferences=$1::jsonb where admin_user_id=91 and view_key=$2',[JSON.stringify({visibleColumns:spec.defaults.filter(key=>key!=='status')}),spec.viewKey]);
  const hidden=await native.readCoreTemplatePresentationCheckpoint(handle,request(spec.kind,'columns-hidden'));controls++;
  await db.query('update admin_user_preferences set preferences=$1::jsonb where admin_user_id=91 and view_key=$2',[JSON.stringify({visibleColumns:spec.defaults}),spec.viewKey]);
  const restored=await native.readCoreTemplatePresentationCheckpoint(handle,request(spec.kind,'columns-restored')),after=await native.readCoreTemplatePresentationCheckpoint(handle,request(spec.kind,'after'));controls+=2;
  evidence.push({id:'core-template-presentation-'+spec.kind,status:'pass',moduleKind:spec.kind,consumer:spec.consumer,nativeActorId:91,nativeCheckpointIds:[before,hidden,restored,after].map(row=>row.id),searchEvidence:searchReceipt(spec,before.search,{beforeCheckpointId:before.id,afterCheckpointId:after.id,actorId:91,ownedRunId:handle.identity.runId,moduleKind:spec.kind,consumer:spec.consumer}),pages:Array.from({length:Math.ceil(before.rows.length/spec.pageSize)},(_,index)=>before.orderedIds.slice(index*spec.pageSize,(index+1)*spec.pageSize)),sorts:before.sorts,preferencePosts:2,readOnlyEdit:assertCoreReadOnlyEditRequests(before.rows[0].linkPreviewValues.map(value=>({...requestEvidence,body:JSON.stringify([value])})),{origin,pathname,actionId:before.rows[0].linkPreviewValues.length?actionId:null,expectedValues:before.rows[0].linkPreviewValues}),backAndReload:true,pageSizeChanged:true,outOfRangeClamped:true,optionalHeaderAndCellsRestored:true,informationNativeFields:true,ownedEditNavigation:true,domainAndAuditUnchanged:true,copyPublicLink:'hidden-by-current-contract',automaticCoverage:[]});
 }
 const sourceSha256='a'.repeat(64),requiredCases=plan.map(spec=>({key:'collection:'+spec.consumer+':capability:scrollbar',boundary:'collection',consumer:spec.consumer,axis:'scrollbar',scenario:'complete_applicable_capability_behavior',declaration:'adopted'}));
 for(const row of evidence){const spec=plan.find(value=>value.kind===row.moduleKind);row.renderedAdoption=[{id:'template-library-'+spec.kind+'-scrollbar',status:'rendered-fragments-observed',receiptId:randomUUID(),sourceSha256,axis:'scrollbar',containment:'overscroll-contain',routePathname:spec.route,bindings:[{key:'collection:'+spec.consumer+':capability:scrollbar',boundary:'collection',consumer:spec.consumer,surface:spec.route}],automaticCoverage:[],globalClosed:false,observations:[{viewport:'desktop',width:1280,height:900},{viewport:'narrow',width:390,height:760}].map(view=>({...view,state:'overflow-observed',targetReachable:true,targetHitTestPassed:true,computedCanonicalThin:true,extent:900,client:300,actualWheelMoved:true,farBoundaryReached:true,backgroundPositionRetained:true}))}];}
 evidence.unshift({id:'existing-auth-login',status:'pass',authenticated:true});
 const receipt={sourceSha256,requiredCases,status:'pass',driverCompleted:true,inventoryOnly:false,cohort:'template-libraries',errors:[],evidence};negative(()=>native.verifyCoreTemplatePresentationCompletion(handle,receipt));
 const restored=await native.restoreOwnedCoreTemplatePresentationPreferences(handle);positive(()=>assert.equal(restored.exactOriginalPreferenceRowsOrAbsenceRestored,plan.length));positive(()=>assert.equal(native.verifyCoreTemplatePresentationCompletion(handle,receipt).nativeCheckpoints,plan.length*4));

 const preserved=await db.query('select preferences,created_at::text,updated_at::text from admin_user_preferences');positive(()=>assert.equal(preserved.rows.length,1));positive(()=>assert.deepEqual(preserved.rows[0].preferences,original));positive(()=>assert.match(preserved.rows[0].created_at,/123456/));positive(()=>assert.match(preserved.rows[0].updated_at,/654321/));
 for(const change of [row=>row.evidence.pop(),row=>row.evidence.push(row.evidence[1]),row=>row.evidence[1].nativeCheckpointIds.reverse(),row=>row.evidence[1].nativeCheckpointIds[0]=randomUUID(),row=>row.evidence[1].nativeActorId=92,row=>row.evidence[1].optionalHeaderAndCellsRestored=false,row=>row.evidence[1].sorts.pop(),row=>row.evidence[1].preferencePosts=3,row=>row.evidence[1].readOnlyEdit.count=99,row=>delete row.evidence[1].searchEvidence,row=>row.evidence[1].searchEvidence.binding.afterCheckpointId=randomUUID(),row=>row.evidence[1].searchEvidence.cases[6].pages[0].pop(),row=>row.evidence[1].searchEvidence.sourceHashes.page='foreign',row=>row.evidence[1].readOnlyEdit.owner='foreign',row=>row.evidence[1].readOnlyEdit.payloadSha256=['b'.repeat(64)],row=>delete row.evidence[1].readOnlyEdit,row=>row.evidence.find(v=>v.moduleKind==='cards').readOnlyEdit.actionIdSha256='bad',row=>row.evidence[1].automaticCoverage=['invented'],row=>row.status='running',row=>row.evidence[1].renderedAdoption=[],row=>delete row.evidence[1].renderedAdoption[0].containment,row=>row.evidence[1].renderedAdoption[0].containment='foreign',row=>row.evidence[1].renderedAdoption[0].sourceSha256='b'.repeat(64),row=>row.evidence[1].renderedAdoption[0].observations[0].targetHitTestPassed=false]){const bad=structuredClone(receipt);change(bad);negative(()=>native.verifyCoreTemplatePresentationCompletion(handle,bad));}
 await assert.rejects(()=>native.readCoreTemplatePresentationCheckpoint(handle,request(plan[0].kind,'before')));controls++;

 // The same owned completion must accept exactly four Cards phases only after
 // exact preferences restoration, and must still reject this as a full cohort.
 const selectedHandle={...handle,identity:{runId:'controlled-cards-selection'}};
 await native.seedOwnedCoreTemplatePresentationFixture(selectedHandle,{pages:{templates}});
 const cardsSpec=plan.find(row=>row.kind==='cards'),cardBefore=await native.readCoreTemplatePresentationCheckpoint(selectedHandle,request('cards','before'));
 await db.query('update admin_user_preferences set preferences=$1::jsonb where admin_user_id=91 and view_key=$2',[JSON.stringify({visibleColumns:cardsSpec.defaults.filter(key=>key!=='status')}),cardsSpec.viewKey]);
 const cardHidden=await native.readCoreTemplatePresentationCheckpoint(selectedHandle,request('cards','columns-hidden'));
 await db.query('update admin_user_preferences set preferences=$1::jsonb where admin_user_id=91 and view_key=$2',[JSON.stringify({visibleColumns:cardsSpec.defaults}),cardsSpec.viewKey]);
 const cardRestored=await native.readCoreTemplatePresentationCheckpoint(selectedHandle,request('cards','columns-restored')),cardAfter=await native.readCoreTemplatePresentationCheckpoint(selectedHandle,request('cards','after'));
 const selectedRow={...structuredClone(evidence.find(row=>row.moduleKind==='cards')),coverage:[],globalClosed:false,nativeCheckpointIds:[cardBefore,cardHidden,cardRestored,cardAfter].map(row=>row.id),searchEvidence:searchReceipt(cardsSpec,cardBefore.search,{beforeCheckpointId:cardBefore.id,afterCheckpointId:cardAfter.id,actorId:91,ownedRunId:selectedHandle.identity.runId,moduleKind:'cards',consumer:cardsSpec.consumer}),pages:Array.from({length:Math.ceil(cardBefore.rows.length/cardsSpec.pageSize)},(_,index)=>cardBefore.orderedIds.slice(index*cardsSpec.pageSize,(index+1)*cardsSpec.pageSize)),sorts:cardBefore.sorts};
 const selectedReceipt={...receipt,scope:'core-closure',journeySelection:CORE_TEMPLATE_CARDS_SELECTION,wholeCohortExecuted:false,globalClosed:false,selectedJourneyIds:[selectedRow.id],executedJourneyIds:[selectedRow.id],requiredCases:requiredCases.map(row=>({...row,status:'open',evidence:null})),databaseReadback:[],readOnlyReadback:[],menuIntegrityReadback:[],evidence:[{id:'existing-auth-login',status:'pass',coverage:[],authenticated:true,sessionArtifactWritten:false,dashboardState:'Dashboard جاهزة'},selectedRow]};
 positive(()=>assertCoreTemplateCardsSelectionReceipt(selectedReceipt,plan,requiredCases));negative(()=>native.verifyCoreTemplatePresentationCompletion(selectedHandle,selectedReceipt));
 const selectedRestore=await native.restoreOwnedCoreTemplatePresentationPreferences(selectedHandle);positive(()=>assert.equal(selectedRestore.exactOriginalPreferenceRowsOrAbsenceRestored,plan.length));
 positive(()=>{const result=native.verifyCoreTemplatePresentationCompletion(selectedHandle,selectedReceipt);assert.equal(result.libraries,1);assert.equal(result.nativeCheckpoints,4);assert.equal(result.exactPreferenceCleanup,true);assert.equal(result.globalClosed,false);});
 for(const change of [r=>r.journeySelection=null,r=>r.journeySelection='foreign',r=>r.evidence[1].nativeCheckpointIds.pop(),r=>r.evidence[1].nativeCheckpointIds.reverse(),r=>r.evidence[1].nativeCheckpointIds[0]=randomUUID(),r=>r.evidence[1].nativeActorId=92,r=>r.evidence[1].searchEvidence.binding.ownedRunId='foreign',r=>r.evidence[1].moduleKind='content',r=>r.evidence[1].readOnlyEdit.count=0,r=>r.evidence[1].ownedEditNavigation=false]){const bad=structuredClone(selectedReceipt);change(bad);negative(()=>native.verifyCoreTemplatePresentationCompletion(selectedHandle,bad));}
}finally{await db.close();}

// Block identity is the canonical persistence family plus its saved subtype,
// never the display name. These are actual Server Action bodies with the
// existing owner loader; every infrastructure operation is memory-only.
const moduleIdentity=await product('../src/lib/page-blocks/module-edit-registry.ts');
const canonicalKinds=await product('../src/lib/page-blocks/types.ts');
const physicalRegistry=await product('../src/lib/page-blocks/block-module-registry.ts');
const heroIdentity=await product('../src/lib/hero/hero-content-controls.ts');
positive(()=>assert.deepEqual(plan.map(spec=>spec.kind).sort(),[...canonicalKinds.PAGE_MODULE_KINDS].sort()));
for(const [kind,registration]of Object.entries(physicalRegistry.BLOCK_MODULE_REGISTRY))positive(()=>assert.equal(plan.find(spec=>spec.kind===kind).table,registration.templateTable));

function contentVariantOptions(source,rows){
 const file=ts.createSourceFile('ContentBlocksTableClient.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX),nodes=[];
 const visit=node=>{nodes.push(node);ts.forEachChild(node,visit);};visit(file);
 const declaration=name=>{const matches=nodes.filter(node=>ts.isVariableDeclaration(node)&&node.name.getText(file)===name);assert.equal(matches.length,1);return matches[0];};
 const variants=declaration('VARIANT_OPTIONS').initializer,filters=declaration('filters').initializer;
 assert.ok(ts.isCallExpression(filters));assert.ok(ts.isArrowFunction(filters.arguments[0]));
 const label=nodes.find(node=>ts.isFunctionDeclaration(node)&&node.name?.text==='variantLabel');assert.ok(label);
 const javascript=ts.transpileModule('const VARIANT_OPTIONS = '+variants.getText(file)+';\n'+label.getText(file)+'\nconst readFilters = '+filters.arguments[0].getText(file)+';', {compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None}}).outputText;
 return Function('rows','statusMeta',javascript+';return readFilters().find(filter=>filter.paramKey==="variant").options;')(rows,plan.find(spec=>spec.kind==='content').statusLabel);
}
const contentPath='src/app/admin/pages-blocks/blocks/content/ContentBlocksTableClient.tsx',contentSource=readFileSync(contentPath,'utf8');
const savedVariantRows=[...moduleIdentity.STRUCTURAL_CONTENT_TEMPLATE_SLUGS,'legacy-custom-pattern','default','default'].map((variant,index)=>({id:800+index,variant,status:index%2?'published':'unpublished'}));
// Keep the real shared predicate implementation rather than an includes stub.
const variantSearchOwner=await product('../src/lib/admin/entity-list/search-normalization.ts');
function verifySavedVariants(source){
 const options=contentVariantOptions(source,savedVariantRows),values=options.map(option=>option.value);
 assert.equal(new Set(values).size,values.length);
 for(const row of savedVariantRows)assert.ok(values.includes(row.variant),'Loaded subtype absent from actual filter: '+row.variant);
 assert.equal(options.find(option=>option.value==='default').label,'افتراضي');
 assert.equal(options.find(option=>option.value==='legacy-custom-pattern').label,'legacy-custom-pattern');
 const file=ts.createSourceFile(contentPath,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let predicate;
 const visit=node=>{if(ts.isPropertyAssignment(node)&&node.name.getText(file)==='matchesRow')predicate=node.initializer;ts.forEachChild(node,visit);};visit(file);assert.ok(predicate);
 const js=ts.transpileModule('const matches = '+predicate.getText(file),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None}}).outputText;
 const matches=Function('adminCollectionSearchIncludes',js+';return matches;')(variantSearchOwner.adminCollectionSearchIncludes);
 for(const value of values)assert.deepEqual(savedVariantRows.filter(row=>matches({...row,name:'misleading Hero CTA Feed',slug:'row-'+row.id},{search:'',filters:{status:'all',variant:value}})).map(row=>row.id),savedVariantRows.filter(row=>row.variant===value).map(row=>row.id));
}
positive(()=>verifySavedVariants(contentSource));
const oldOptionsSource=contentSource.replace(/options: \[\.\.\.new Set\(\[[\s\S]*?\]\)\]\.map\(\(value\) => \(\{ value, label: variantLabel\(value\) \}\)\),/u,'options: VARIANT_OPTIONS.map(([value, label]) => ({ value, label })),');
assert.notEqual(oldOptionsSource,contentSource,'The old-options regression mutation must apply.');negative(()=>verifySavedVariants(oldOptionsSource));
const wrongPredicate=contentSource.replace('return variant === "all" || row.variant === variant;','return variant === "all" || row.name === variant;');assert.notEqual(wrongPredicate,contentSource);negative(()=>verifySavedVariants(wrongPredicate));

const memory=new Map(plan.map(spec=>[spec.table,[]])),memoryState={failWrite:false,denyActor:false,writes:0};
const category={id:1,name:'Synthetic category',slug:'synthetic-category',status:'published',is_active:true,deleted_at:null,parent_id:null,sort_order:1};
function memoryFrom(table){
 assert.ok(memory.has(table)||physicalRegistry.ALL_ASSIGNMENT_TABLES.includes(table)||['pages','topics','topic_categories','topic_series','hero_assignments'].includes(table),'Undeclared isolated table '+table);
 let rows=memory.get(table)??(table==='pages'?[{id:1}]:table==='topic_categories'?[category]:[]),insert;
 const query={select(){return query;},order(){return query;},limit(n){rows=rows.slice(0,n);return query;},eq(key,value){rows=rows.filter(row=>row[key]===value);return query;},neq(key,value){rows=rows.filter(row=>row[key]!==value);return query;},is(key,value){rows=rows.filter(row=>(row[key]??null)===value);return query;},in(key,values){rows=rows.filter(row=>values.includes(row[key]));return query;},insert(value){assert.ok(memory.has(table));insert=structuredClone(value);return query;},async maybeSingle(){return{data:structuredClone(rows[0]??null),error:null};},async single(){assert.ok(insert);if(memoryState.failWrite)return{data:null,error:{message:'isolated_write_rejected'}};const stored={...insert,id:101+memory.get(table).length,sort_order:memory.get(table).length+1,updated_at:'2026-10-20T00:00:00Z',hero_assignments:[]};memory.get(table).push(stored);memoryState.writes++;return{data:structuredClone(stored),error:null};},then(resolve){return Promise.resolve({data:structuredClone(rows),error:null}).then(resolve);}};
 return query;
}
async function memoryRpc(name,args){
 assert.equal(name,'mutate_page_composition');assert.equal(args.p_actor_admin_user_id,7);
 if(memoryState.failWrite)return{data:null,error:{message:'isolated_write_rejected'}};
 const payload=args.p_payload;assert.deepEqual(payload.page_ids,[],'Classification tests never add public assignments.');
 const kind=args.p_operation==='replace_hero_template'?'hero':payload.kind.replaceAll('_','-'),spec=plan.find(row=>row.kind===kind);assert.ok(spec);
 assert.ok(['save_template','replace_hero_template'].includes(args.p_operation));
 const row=memory.get(spec.table).find(row=>row.id===(payload.template_id??payload.hero_id));assert.ok(row);Object.assign(row,structuredClone(payload.template));memoryState.writes++;
 return{data:{updated_at:row.updated_at,affected_page_ids:[]},error:null};
}
const ownerHarness=createRemainingContentOwnerHarness(projectDirectory,{additionalPorts:new Map([
 ['src/lib/supabase-admin',{getSupabaseAdmin:()=>({from:memoryFrom,rpc:memoryRpc})}],
 ['src/lib/cache/public-cache-generation',{async advancePublicCacheGeneration(){}}],
 ['src/lib/admin/auth/require-admin-session',{async requireAdminSession(){if(memoryState.denyActor)throw Error('isolated_permission_rejected');return{id:7,username:'synthetic'};}}],
 ['src/lib/admin/media-catalog/synchronization',{async synchronizeMediaReferenceWriteScopesAfterDomainMutation(){return{status:'synchronized'};}}],
])});
const createNames={content:'createContentBlock',hero:'createHeroTemplate',cards:'createCardsBlock',cta:'createCtaBlock',breadcrumb:'createBreadcrumbBlock',feed:'createFeedModule',featured:'createFeaturedModule'};
const updateNames={content:'updateContentBlock',hero:'updateHeroTemplateDetails',cards:'updateCardsBlock',cta:'updateCtaBlock',breadcrumb:'updateBreadcrumbBlock',feed:'updateFeedModule',featured:'updateFeaturedModule'};
const blockRoundTrips=[];
for(const spec of plan.filter(row=>Object.hasOwn(createNames,row.kind))){
 const actions=ownerHarness.load(resolve(projectDirectory,'src/app/admin/pages-blocks/blocks',spec.kind,'actions.ts'),[createNames[spec.kind],updateNames[spec.kind]]);
 const variants=spec.kind==='hero'?heroIdentity.HERO_TEMPLATE_VARIANT_OPTIONS_AR.map(option=>[option.value,option.label]):spec.variants.length?spec.variants:[['default','default']];
 let lastFields;
 for(const [variant]of variants){
  const projectsHub=spec.kind==='hero'&&variant==='projects-hub';
  const fields={name:'Hero CTA Featured misleading '+spec.kind+' '+variant,slug:'isolated-'+spec.kind+'-'+variant,variant,feed_type:variant,widget_title:'Synthetic Feed',title:'Authored title',limit:'6',item_limit:'6',source:'auto',category_slug:category.slug,source_kind:'categories',selection_mode:projectsHub?'domain_projects':'automatic',...(projectsHub?{project_type:'both',hero_variant:'projects-hub'}:{}),presentation_variant:variant,item_0_title:'Authored Card',item_0_body:'Authored Card body'};
  lastFields=fields;
  const form=()=>{const value=new FormData();for(const[key,item]of Object.entries(fields))value.set(key,String(item));return value;};
  if(projectsHub){
   for(const [name,value,message]of [['selection_mode','automatic',/طريقة اختيار شرائح الهيرو/],['selection_mode',null,/طريقة اختيار شرائح الهيرو/],['project_type','unsupported',/نوع مشروعات الهيرو/],['project_type',null,/نوع مشروعات الهيرو/],['hero_variant','internal-page',/نسخة عرض الهيرو/],['hero_variant',null,/نسخة عرض الهيرو/]]){
    const invalid=form(),before=JSON.stringify([...memory]),writes=memoryState.writes;
    if(value===null)invalid.delete(name);else invalid.set(name,value);
    const rejected=await actions[createNames[spec.kind]]({status:'idle',mode:'create',revision:0},invalid);
    assert.equal(rejected.status,'error','Projects Hub rejects invalid or omitted '+name);assert.match(rejected.message,message);
    assert.equal(JSON.stringify([...memory]),before,'Invalid Projects Hub '+name+' cannot mutate the library');assert.equal(memoryState.writes,writes);controls++;
   }
  }
  const created=await actions[createNames[spec.kind]]({status:'idle',mode:'create',revision:0},form());assert.equal(created.status,'success',spec.kind+': '+created.message);controls++;
  assert.equal(created.editHref,spec.route+'/'+created.entityId);const saved=memory.get(spec.table).find(row=>row.id===created.entityId);assert.ok(saved);assert.equal(saved.status,'unpublished');
  if(projectsHub){assert.equal(saved.config.selectionMode,'domain_projects');assert.equal(saved.config.projectType,'both');assert.equal(saved.config.variant,'projects-hub');controls++;}
  assert.equal(spec.project(JSON.parse(JSON.stringify(saved))).variant??'default',variant);
  assert.deepEqual(spec.searchProjection(JSON.parse(JSON.stringify(memory.get(spec.table))),fields.name).flat(),[saved.id]);
  const update=form();update.set('id',String(saved.id));update.set('name',fields.name+' edited');
  await assert.rejects(()=>actions[updateNames[spec.kind]](update),error=>error.href===spec.route+'/'+saved.id+'?saved=1');controls++;
  const reloaded=JSON.parse(JSON.stringify(memory.get(spec.table).find(row=>row.id===saved.id)));
  assert.equal(reloaded.name,fields.name+' edited');assert.equal(spec.project(reloaded).variant??'default',variant);assert.equal(moduleIdentity.resolveModuleProductKind(spec.kind,reloaded.slug,reloaded.variant),spec.kind);
  if(projectsHub){assert.equal(reloaded.config.selectionMode,'domain_projects');assert.equal(reloaded.config.projectType,'both');assert.equal(reloaded.config.variant,'projects-hub');controls++;}
  assert.deepEqual(spec.searchProjection([reloaded],reloaded.name).flat(),[saved.id]);
  blockRoundTrips.push({kind:spec.kind,variant,table:spec.table,id:saved.id,status:'pass'});
 }
 const invalid=new FormData();const before=JSON.stringify([...memory]);const rejected=await actions[createNames[spec.kind]]({status:'idle',mode:'create',revision:0},invalid);assert.equal(rejected.status,'error');assert.equal(JSON.stringify([...memory]),before);controls++;
 memoryState.denyActor=true;await assert.rejects(()=>actions[createNames[spec.kind]]({revision:0},invalid),/isolated_permission_rejected/);memoryState.denyActor=false;assert.equal(JSON.stringify([...memory]),before);controls++;
 const rejectedForm=new FormData();for(const[key,value]of Object.entries(lastFields))rejectedForm.set(key,String(value));rejectedForm.set('name','Rejected synthetic '+spec.kind);rejectedForm.set('slug','isolated-rejected-'+spec.kind);
 if(spec.kind==='hero')rejectedForm.set('variant','internal-page');
 memoryState.failWrite=true;
 const failedCreate=await actions[createNames[spec.kind]]({revision:0},rejectedForm);assert.equal(failedCreate.status,'error');assert.match(failedCreate.message,/isolated_write_rejected/);assert.equal(JSON.stringify([...memory]),before);controls++;
 const last=memory.get(spec.table).at(-1);rejectedForm.set('id',String(last.id));rejectedForm.set('slug',last.slug);
 rejectedForm.set('variant',lastFields.variant);
 await assert.rejects(()=>actions[updateNames[spec.kind]](rejectedForm),/isolated_write_rejected/);assert.equal(JSON.stringify([...memory]),before);controls++;
 memoryState.failWrite=false;
}
for(const slug of moduleIdentity.STRUCTURAL_CONTENT_TEMPLATE_SLUGS){const expected=slug==='projects-hub-hero'?'hero':'content';positive(()=>assert.equal(moduleIdentity.resolveModuleProductKind('content',slug,'default'),expected));positive(()=>assert.equal(moduleIdentity.resolveModuleProductKind('content','legacy-renamed-'+slug,slug),expected));}
const slotRegistry=await product('../src/lib/page-composition/slot-module-registry.ts');
for(const kind of ['gallery','faq','slider','__proto__'])positive(()=>assert.equal(slotRegistry.resolveSlotModuleRegistration(kind),null));
verifyLibraryPreviewPolicies();
const retired=await product('../src/lib/page-blocks/deprecated-block-modules.ts');
const contentActions=ownerHarness.load(resolve(projectDirectory,'src/app/admin/pages-blocks/blocks/content/actions.ts'),['createContentBlock']);
for(const slug of [...retired.RETIRED_MEDIA_CENTER_LISTING_SHELL_TEMPLATE_SLUGS,...retired.RETIRED_PROJECT_LOCATION_PRESENTATION_TEMPLATE_SLUGS]){
 const before=JSON.stringify([...memory]),form=new FormData();form.set('name','Retired identity');form.set('slug',slug);
 const result=await contentActions.createContentBlock({revision:0},form);assert.equal(result.status,'error');assert.equal(result.focusTarget,'slug');assert.equal(JSON.stringify([...memory]),before);controls++;
}
const contentRead=ownerHarness.load(resolve(projectDirectory,'src/app/admin/pages-blocks/blocks/content/actions.ts'),['getContentBlockRows']).getContentBlockRows;
const contentRows=memory.get('content_block_templates'),contentWrites=memoryState.writes,contentSpec=plan.find(spec=>spec.kind==='content');
try{
 for(const assignments of [[],[{is_visible:false,pages:{id:7,path:'/about',status:'published'}}],[{is_visible:true,pages:{id:7,path:'/about',status:'unpublished'}}],[{is_visible:true,pages:{id:7,path:'//example.invalid',status:'published'}}],[{is_visible:true,pages:null}],[{is_visible:true,pages:{id:7,path:'/about',status:'published'}}]]){
  const row={...sample,page_content_block_assignments:assignments};memory.set('content_block_templates',[row,{...row,id:902,slug:retired.RETIRED_MEDIA_CENTER_LISTING_SHELL_TEMPLATE_SLUGS[0]}]);const actual=await contentRead();assert.deepEqual(actual,contentSpec.pageProjection([row]));assert.equal(memoryState.writes,contentWrites);controls++;
 }
 memoryState.denyActor=true;await assert.rejects(contentRead(),/isolated_permission_rejected/);assert.equal(memoryState.writes,contentWrites);controls++;
}finally{memoryState.denyActor=false;memory.set('content_block_templates',contentRows);}
// Execute the current Library read adapter AND public winner owner. Only DB,
// cache, authorization and unrelated empty link/media hydration are isolated.
// No synthetic resolver decides assignment priority, ID/path precedence or visibility.
await verifyHeroPreviewProof();
console.log(JSON.stringify({status:'pass',controls,libraries:plan.length,declaredVisibleSortKeys:plan.reduce((sum,spec)=>sum+spec.sorts.length,0),searchCases:plan.length*coreTemplateSearchCases('qa-library-presentation-abcdef012345-controlled').length,blockRoundTrips,proofBoundary:'Canonical source-derived list projection and actual create/update Action owners on memory-only Supabase/RPC ports; verifier SQL on controlled PGlite. No real database writes, authenticated Browser or native PostgreSQL claim.',globalClosed:false}));

}

async function verifyHubReadiness(){
 const plan=await loadCoreTemplatePresentationPlan();
 verifyPagePreviewProjections(plan);verifyLibraryPreviewPolicies();
 const content=plan.find(spec=>spec.kind==='content'),state={rows:[],denied:false,failed:false,select:''};
 const owner=createRemainingContentOwnerHarness(projectDirectory,{additionalPorts:new Map([
  ['src/lib/admin/auth/require-admin-session',{async requireAdminSession(){if(state.denied)throw Error('isolated_content_read_denied');return{id:7};}}],
  ['src/lib/supabase-admin',{getSupabaseAdmin:()=>({from(table){assert.equal(table,'content_block_templates');const query={select(value){state.select=value;return query;},order(){return query;},then(accept,reject){return Promise.resolve(state.failed?{data:null,error:{message:'isolated_content_read_failed'}}:{data:structuredClone(state.rows),error:null}).then(accept,reject);}};return query;}})}],
 ])});
 const readContent=owner.load(resolve(projectDirectory,'src/app/admin/pages-blocks/blocks/content/actions.ts'),['getContentBlockRows']).getContentBlockRows;
 const sample={id:701,name:'Readback',slug:'readback',description:null,status:'published',variant:'default',config:{}};
 const page={id:7,path:'/about',status:'published'};
 for(const assignments of [[],[{is_visible:false,pages:page}],[{is_visible:true,pages:null}],[{is_visible:true,pages:{...page,status:'unpublished'}}],[{is_visible:true,pages:{...page,path:'//example.invalid'}}],[{is_visible:true,pages:page}]]){
  state.rows=[{...sample,page_content_block_assignments:assignments},{...sample,id:702,slug:'media-center-news-listing-shell',page_content_block_assignments:assignments}];const before=JSON.stringify(state.rows);assert.deepEqual(await readContent(),content.pageProjection(state.rows));assert.equal(JSON.stringify(state.rows),before);assert.ok(state.select.includes('page_content_block_assignments(is_visible,pages(id,path,status))'));controls++;
 }
 state.denied=true;await assert.rejects(readContent(),/isolated_content_read_denied/);state.denied=false;state.failed=true;await assert.rejects(readContent(),/isolated_content_read_failed/);controls+=2;
 console.log('PASS Content Preview actual refresh/readback (six projection states plus denied/error paths; no writes)');
 const hero=await verifyHeroPreviewProof();
 const lifecycle=await verifyRemainingLifecycle();
 console.log(JSON.stringify({status:'pass',selector:'hub-readiness',controls,heroWinnerCases:hero.cases,lifecycle,fullGuard:'not run by this selector; separate attempt1 failed at inherited Hero Create recipe',proofBoundary:'Actual source owners with isolated in-memory DB/auth/cache ports. No hosted writes, SQL/RLS, Browser or persistent-cache proof.',globalClosed:false}));
}
if(process.argv.includes('--hub-readiness')||process.argv.includes('--hub-public-rendering')){
 const originalFetch=globalThis.fetch;globalThis.fetch=async()=>{throw Error('Hub readiness fixture forbids network');};
 try{if(process.argv.includes('--hub-public-rendering'))await verifyMediaPublicRendering();else await verifyHubReadiness();}finally{globalThis.fetch=originalFetch;}
}else await verifyFullTemplateLibrary();
