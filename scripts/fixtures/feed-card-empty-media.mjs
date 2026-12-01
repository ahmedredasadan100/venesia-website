import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {lstatSync,realpathSync,readFileSync,readdirSync} from 'node:fs';
import path from 'node:path';
import {chromium} from 'playwright';
import {allocateEvidenceRun,writeEvidenceArtifact,captureEvidenceScreenshot} from '../lib/verification-evidence.mjs';

/** Existing Feed verifier executes actual consumers and next/image. Only Link
 * navigation and uncalled server read ports are isolated; no DB or Storage writes. */
export function resolveFeedCardEmptyMediaOutput(root,requested){
  if(requested===undefined)return undefined;
  assert(typeof requested==='string'&&/^\.tmp-qa\/[A-Za-z0-9._/-]+$/u.test(requested),'Fresh Feed evidence must be a literal repository .tmp-qa descendant');
  const parts=requested.split('/');
  assert(parts.every(part=>part&&part!=='.'&&part!=='..'),'Fresh Feed evidence cannot contain empty or traversal segments');
  const resolvedRoot=path.resolve(root),rootState=lstatSync(resolvedRoot);
  assert(rootState.isDirectory()&&!rootState.isSymbolicLink(),'Fresh Feed evidence requires a real directory root');
  assert(path.relative(realpathSync(resolvedRoot),resolvedRoot)==='','Fresh Feed evidence root must be canonical');
  let ancestor=resolvedRoot;
  for(const part of parts.slice(0,-1)){
    ancestor=path.join(ancestor,part);const state=lstatSync(ancestor);
    assert(state.isDirectory()&&!state.isSymbolicLink(),'Fresh Feed evidence cannot traverse a symlink or junction');
  }
  const output=path.resolve(root,requested);
  try{lstatSync(output);assert.fail('Fresh Feed evidence output already exists');}catch(error){if(error.code!=='ENOENT')throw error;}
  return output;
}
export async function verifyFeedCardEmptyMedia({outputDirectory}={}){
  const root=process.cwd(),require=createRequire(import.meta.url);
  resolveFeedCardEmptyMediaOutput(root,outputDirectory);
  const evidence=allocateEvidenceRun('feed-card-empty-media',{root,requested:outputDirectory}),output=evidence.directory;
  const expose={
    'FeaturedCarousel.tsx':['FeaturedEditorialSecondaryCard'],
    'MediaCenterCollectionItems.tsx':['CollectionListItem','CollectionGridItem'],
    'MediaCenterHubFeatured.tsx':['FeaturedPrimaryCard'],
    'MediaCenterHubMosaic.tsx':['MosaicItem'],
    'MediaSidebar.tsx':['SidebarMediaItem'],
    'SearchPlatformModule.tsx':['SearchResultCard','SearchLauncher'],
  };
  const entry=path.join(root,'scripts/fixtures/feed-card-empty-media-browser.jsx');
  const entrySource=readFileSync(entry,'utf8');
  const covered=new Set([...entrySource.matchAll(/from ['"]\.\.\/\.\.\/(src\/components\/[^'"]+)['"]/gu)].map(m=>m[1]+'.tsx'));
  covered.add('src/components/topics/TopicImage.tsx'); // exercised by the real TopicCard, not replaced
  const sources={};
  for(const directory of ['sidebar-feeds','featured','media-center','search-platform','topics']){
    for(const file of readdirSync(path.join(root,'src/components',directory))){
      if(!file.endsWith('.tsx'))continue;
      const relative='src/components/'+directory+'/'+file,source=readFileSync(path.join(root,relative),'utf8');
      if(!source.includes('from "next/image"')&&!source.includes('from "../public/PublicMediaImage"'))continue;
      // Detail gallery uses the independent public-content-delivery gallery proof.
      if(relative==='src/components/media-center/MediaDetailArticle.tsx')continue;
      assert(covered.has(relative),'New image consumer requires behavior coverage: '+relative);
      sources[relative]=createHash('sha256').update(source).digest('hex');
    }
  }
  const linkPath=path.join(output,'link.jsx'),navigationPath=path.join(output,'navigation.js'),portsPath=path.join(output,'read-ports.js'),loaderPath=path.join(output,'source-loader.cjs');
  await Promise.all([
    writeEvidenceArtifact(evidence,'link.jsx',"import React from 'react';export default function Link({href,children,prefetch,scroll,onNavigate,...props}){return <a href={href} {...props}>{children}</a>}"),
    writeEvidenceArtifact(evidence,'navigation.js',"export const usePathname=()=>location.pathname;export const useSearchParams=()=>new URLSearchParams(location.search);export const useRouter=()=>({push(){throw Error('Unexpected navigation')},replace(){throw Error('Unexpected navigation')}});"),
    writeEvidenceArtifact(evidence,'read-ports.js',"export class PublicContentReadError extends Error{};export const loadPublicContentCollection=()=>{const fixture=globalThis.searchFixtureRead;if(!fixture)throw Error('Unexpected DB read');if(fixture.state==='error')throw new PublicContentReadError('Isolated Search read failure');return fixture.result;};export const loadPublicContentFilterOptions=()=>{throw Error('Unexpected filter DB read')};"),
    writeEvidenceArtifact(evidence,'source-loader.cjs','const path=require("node:path"),expose='+JSON.stringify(expose)+';module.exports=function(source){const names=expose[path.basename(this.resourcePath)];return names?source+"\\nexport {"+names.join(",")+"};":source};'),
  ]);
  const postcss=require('postcss'),tailwind=require('@tailwindcss/postcss');
  const css=(await postcss([tailwind()]).process('@import "tailwindcss" source(none);\n@source "'+path.join(root,'src/components').replaceAll('\\','/')+'";\n@source "'+path.join(root,'src/lib/page-blocks/configs.ts').replaceAll('\\','/')+'";\n@source "'+entry.replaceAll('\\','/')+'";\n',{from:path.join(root,'src/app/globals.css')})).css;
  await require('next/dist/build/swc').loadBindings();
  const webpack=require('next/dist/compiled/webpack/webpack').webpack;
  const compiler=webpack({mode:'development',target:'web',context:root,entry,output:{path:output,filename:'bundle.js'},devtool:false,optimization:{minimize:false},plugins:[new webpack.DefinePlugin({'process.env':JSON.stringify({})}),new webpack.NormalModuleReplacementPlugin(/public-content-read[\\/]owner$/u,portsPath)],resolve:{extensions:['.tsx','.ts','.jsx','.js'],modules:[path.join(root,'node_modules'),'node_modules'],alias:{'server-only':false,'next/navigation':navigationPath,'next/link':linkPath}},module:{rules:[{test:/\.[jt]sx?$/u,exclude:/node_modules/u,use:[{loader:require.resolve('next/dist/build/webpack/loaders/next-swc-loader'),options:{rootDir:root,isServer:false,compilerType:'client',hasReactRefresh:false,nextConfig:{},jsConfig:{},swcCacheDir:path.join(output,'swc-cache'),serverComponents:false,serverReferenceHashSalt:'feed-empty-media-proof',esm:false,transpilePackages:[]}},loaderPath]}]}});
  let bundle;
  compiler.hooks.shouldEmit.tap('FeedEvidenceMemory',()=>false);
  await new Promise((done,reject)=>compiler.run((error,stats)=>{if(!error&&stats&&!stats.hasErrors())bundle=Buffer.from(stats.compilation.assets['bundle.js'].source());compiler.close(closeError=>{if(error||closeError||stats?.hasErrors())reject(error||closeError||new Error(JSON.stringify(stats.toJson({all:false,errors:true}).errors)));else done();});}));
  await writeEvidenceArtifact(evidence,'bundle.js',bundle);
  const png=require('sharp');const pixel=await png({create:{width:16,height:16,channels:4,background:'#D8B87A'}}).png().toBuffer();
  const requests=[],errors=[],foreign=[];
  const server=createServer((req,res)=>{
    const url=new URL(req.url,'http://fixture');requests.push({method:req.method,path:url.pathname});
    if(req.method!=='GET'){res.writeHead(405);res.end();return;}
    if(url.pathname==='/bundle.js'){res.writeHead(200,{'content-type':'application/javascript; charset=utf-8'});res.end(bundle);return;}
    if(url.pathname==='/styles.css'){res.writeHead(200,{'content-type':'text/css'});res.end(css);return;}
    if(url.pathname==='/fixture.png'||url.pathname==='/_next/image'){res.writeHead(200,{'content-type':'image/png'});res.end(pixel);return;}
    res.writeHead(200,{'content-type':'text/html; charset=utf-8'});res.end('<!doctype html><html dir="rtl"><head><link rel="stylesheet" href="/styles.css"></head><body><div id="root"></div><script src="/bundle.js"></script></body></html>');
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const origin='http://127.0.0.1:'+server.address().port;
  let browser,receipt;
  const results=[];
  const geometryByWidth=new Map();
  try{
    browser=await chromium.launch({headless:true});
    const page=await browser.newPage({viewport:{width:1280,height:900}});
    page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.text().includes('empty string')||m.text().includes('missing required "src"'))errors.push(m.text());});
    await page.route('**/*',route=>{if(new URL(route.request().url()).origin!==origin){foreign.push(route.request().url());return route.abort();}return route.continue();});
    await page.goto(origin,{waitUntil:'load'});await page.waitForFunction(()=>window.imageFixtureReady);
    assert.equal(await page.evaluate(()=>document.compatMode),'CSS1Compat','Public fixture uses the same standards document mode as Next.js');
    for(const width of [1280,390]) {
    await page.setViewportSize({width,height:900});
    for(const spec of [{name:'valid',value:'/fixture.png',allowed:true},{name:'empty',value:'',allowed:true},{name:'null',value:null,allowed:true},{name:'undefined',value:undefined,allowed:true},{name:'whitespace',value:' \t\r\n ',allowed:true},{name:'deleted-public-projection',value:'',allowed:true},{name:'genuinely-absent',value:null,allowed:true},{name:'image-disabled',value:'/fixture.png',allowed:false}]){
      await page.evaluate(({value,allowed})=>window.renderImageCases(value,allowed),spec);
      const cards=await page.locator('[data-image-case]').evaluateAll(es=>es.map(el=>({name:el.getAttribute('data-image-case'),images:[...el.querySelectorAll('img')].map(i=>i.getAttribute('src')),text:el.textContent})));
      const policies=await page.evaluate(()=>window.imageCasePolicies);
      assert.equal(cards.length,policies.length);
      assert(policies.length>0);
      for(const card of cards){const expected=spec.name==='valid'||(spec.name==='image-disabled'&&policies.find(p=>p.name===card.name).policy==='always');assert.equal(card.images.length>0,expected,card.name+'/'+spec.name);assert(card.images.every(Boolean),card.name+' has an empty image element');assert(card.text.trim().length>0,card.name+' must preserve non-image content');}
      if(spec.name==='valid'||spec.name==='image-disabled'){for(const img of await page.locator('img').all()){await img.scrollIntoViewIfNeeded();await page.waitForFunction(i=>i.complete&&i.naturalWidth>0,await img.elementHandle());}await page.evaluate(()=>scrollTo(0,0));}
      if(spec.name==='valid'){
        const frames=await page.locator('[data-image-case]').evaluateAll(es=>es.filter(e=>!e.dataset.imageCase.startsWith('search-')).flatMap(e=>[...e.querySelectorAll('img')].map(img=>{
          const frame=img.parentElement;let node=frame;const chain=[];
          while(node!==e){chain.unshift(':scope > :nth-child('+([...node.parentElement.children].indexOf(node)+1)+')');node=node.parentElement;}
          const r=frame.getBoundingClientRect();return {name:e.dataset.imageCase,chain,width:r.width,height:r.height};
        })));
        geometryByWidth.set(width,frames);
      } else if(spec.allowed){
        for(const expected of geometryByWidth.get(width)){
          let frame=page.locator('[data-image-case="'+expected.name+'"]');
          for(const selector of expected.chain)frame=frame.locator(selector);
          const box=await frame.boundingBox();assert(box,expected.name+' keeps its requested frame');
          assert(Math.abs(box.width-expected.width)<1,expected.name+'/'+spec.name+' width');
          assert(Math.abs(box.height-expected.height)<1,expected.name+'/'+spec.name+' height');
        }
        assert(!cards.some(c=>c.text.includes('صورة اختبار')),'Absent image alt is not public text');
      }
      if(spec.name==='empty'){
        for(const name of ['search-full-list']){const cls=await page.locator('[data-image-case="'+name+'"]').innerHTML();assert(!cls.includes('grid-cols-[6.5rem_')&&!cls.includes('grid-cols-[7rem_')&&!cls.includes('md:grid-cols-[15rem_')&&!cls.includes('grid-cols-[minmax(0,1fr)_250px]'),name+' must drop the image column');}
        await captureEvidenceScreenshot(page,{path:path.join(evidence.directory,'reserved-empty-'+width+'.png'),fullPage:true});
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Reserved media slots must fit the viewport');
      }
      results.push({width,case:spec.name,consumers:cards.length,imageElements:cards.reduce((n,c)=>n+c.images.length,0),status:'PASS'});
    }
    }
    for(const value of ['/fixture.png','']){
      await page.evaluate(value=>window.renderImageCases(value,true),value);
      const on=await page.locator('[data-image-case="topic-card"] [data-collection-image-slot]').count();assert.equal(on,1);
      await page.getByRole('switch',{name:'Show image'}).click({force:true});
      assert.equal(await page.locator('[data-image-case="topic-card"] [data-collection-image-slot]').count(),0);
      await page.getByRole('switch',{name:'Show image'}).click({force:true});
      assert.equal(await page.locator('[data-image-case="topic-card"] [data-collection-image-slot]').count(),1);
    }
    const presentationResults=[];
    for(const width of [1440,390]){
      await page.setViewportSize({width,height:1000});
      await page.evaluate(()=>window.renderBatchPresentationCases());
      for(const family of ['latest','categories','popular']){
        const panel=page.locator('[data-batch-case="'+family+'"]');
        const intro=panel.locator('[data-sidebar-feed-introduction]'),body=panel.locator('[data-sidebar-feed-items]');
        assert.equal(await body.locator('[data-sidebar-feed-introduction]').count(),0,family+' introduction is outside item surface');
        const heading=await intro.locator('h3').boundingBox(),description=await intro.locator('p').boundingBox();
        assert(heading&&description&&heading.y+heading.height<=description.y,family+' preserves the current approved Title → Description → Content order');
        assert((await body.boundingBox()).y>=Math.max(description.y+description.height,heading.y+heading.height),family+' items follow introduction');
      }
      const latestCase=page.locator('[data-batch-case="latest"]');
      assert.equal(await latestCase.locator('[data-sidebar-feed-items]').evaluate(e=>parseFloat(getComputedStyle(e).borderTopWidth)),0,'Latest article cards remain independent without an outer card surface');
      assert.equal(await latestCase.locator('[data-feed-article-divider]').count(),3,'Latest visible title and excerpt retain the approved short gold rule');
      const latestCard=latestCase.locator('[data-feed-article-card]').first(),latestImage=await latestCard.locator('img').boundingBox(),latestText=await latestCard.locator('h4').boundingBox();
      assert(latestImage&&latestText&&latestImage.x>=latestText.x+latestText.width,'Latest list image stays on the physical right of its text');
      const imageRatio=latestImage.width/((await latestCard.boundingBox()).width-24);
      assert(imageRatio>0.30&&imageRatio<0.36,'Latest list image uses approximately one third of the row content');
      const category=page.locator('[data-batch-case="categories"] [data-feed-category-card]').first();
      const nameBox=await category.locator('[data-feed-category-name]').boundingBox(),countBox=await category.locator('[data-feed-category-count]').boundingBox();
      assert(nameBox&&countBox&&Math.abs(nameBox.y+nameBox.height/2-countBox.y-countBox.height/2)<2,'Category name and count align horizontally');
      const popularBorders=await page.locator('[data-batch-case="popular"] [data-feed-article-card]').evaluateAll(es=>es.map(e=>{
        const style=getComputedStyle(e),after=getComputedStyle(e,'::after'),canvas=document.createElement('canvas');canvas.width=canvas.height=1;const context=canvas.getContext('2d');
        const rgba=color=>{context.clearRect(0,0,1,1);context.fillStyle=color;context.fillRect(0,0,1,1);return [...context.getImageData(0,0,1,1).data];};
        return{bottom:parseFloat(style.borderBottomWidth),bottomColor:style.borderBottomColor,afterContent:after.content,afterHeight:parseFloat(after.height),afterRadius:after.borderRadius,afterRgba:rgba(after.backgroundColor)};
      }));
      const gold=rgba=>Math.abs(rgba[0]-216)<3&&Math.abs(rgba[1]-184)<3&&Math.abs(rgba[2]-122)<3&&rgba[3]>0;
      assert.equal(popularBorders.length,3);
      for(const separator of popularBorders.slice(0,-1))assert(separator.afterContent!=='none'&&separator.afterHeight===1&&separator.afterRadius==='0px'&&gold(separator.afterRgba),'Most Read uses a straight one-pixel gold rule independent of rounded hover cards: '+JSON.stringify(separator));
      assert.equal(popularBorders.at(-1).afterContent,'none','Most Read final visible item has no separator pseudo-element');
      assert(popularBorders.at(-1).bottom===0||popularBorders.at(-1).bottomColor==='rgba(0, 0, 0, 0)','Most Read has no visible separator after final item while retaining its transparent hover border');
      const search=page.locator('[data-batch-case="search"]');
      assert.equal(await search.locator('[data-search-module-tools] [data-search-interface-element="title"]').count(),0);
      assert.equal(await search.locator('[data-search-module-introduction] [data-search-interface-element="title"]').count(),1);
      const cta=page.locator('[data-batch-case="cta"] [data-topics-insight-cta]');
      assert.equal(await cta.locator('p').first().evaluate(e=>getComputedStyle(e).textAlign),'center');
      assert.equal(await cta.locator('h3').evaluate(e=>getComputedStyle(e).textAlign),'left');
      assert.equal(await cta.locator('h3').evaluate(e=>getComputedStyle(e).fontWeight),'400');
      assert.equal(await cta.locator('h3 span').evaluate(e=>getComputedStyle(e).textAlign),'right','Topics CTA highlight preserves its independently saved alignment');
      assert.equal(await page.locator('[data-batch-case="canonical-cta"] h2 span').evaluate(e=>getComputedStyle(e).textAlign),'right','Canonical CTA highlight preserves its independently saved alignment');
      assert.equal(await cta.locator('p').last().evaluate(e=>getComputedStyle(e).fontWeight),'700');
      assert.equal(await cta.locator('a').first().getAttribute('target'),'_blank');
      assert.equal(await cta.locator('a').count(),2);
      const defaultCta=page.locator('[data-batch-case="default-cta"]');
      assert.equal(await defaultCta.locator('[data-topics-insight-image]').count(),0,'Default CTA without a saved image adds no media layer');
      assert.equal(await defaultCta.locator('h3').evaluate(e=>getComputedStyle(e).fontWeight),'700');
      assert.equal(await defaultCta.locator('p').first().evaluate(e=>getComputedStyle(e).fontWeight),'700');
      assert.equal(await defaultCta.locator('p').last().evaluate(e=>getComputedStyle(e).fontWeight),'400');
      assert.match(await cta.locator('[data-topics-insight-image]').evaluate(e=>getComputedStyle(e).backgroundImage),/fixture\.png/u);
      const canonicalImage=page.locator('[data-batch-case="canonical-cta"] div[aria-hidden]');
      const canonicalBounds=await canonicalImage.evaluate(e=>{const image=e.getBoundingClientRect(),card=e.parentElement.getBoundingClientRect();return{image:{x:image.x,y:image.y,width:image.width,height:image.height},card:{x:card.x,y:card.y,width:card.width,height:card.height}};});
      assert(Math.abs(canonicalBounds.image.x-canonicalBounds.card.x)<2&&Math.abs(canonicalBounds.image.y-canonicalBounds.card.y)<2&&canonicalBounds.image.width<=canonicalBounds.card.width&&canonicalBounds.image.height<=canonicalBounds.card.height,'Canonical CTA image stays inside its existing card and cannot paint sibling surfaces');
      const featured=page.locator('[data-batch-case="featured"]');
      const firstSlide=await featured.locator('[aria-roledescription="slide"]').getAttribute('aria-label');
      const arrows=featured.locator('[data-featured-image-navigation] [data-feed-carousel-navigation]');
      const arrowBox=await arrows.boundingBox(),primaryBox=await arrows.evaluate(e=>{const r=e.closest('[data-featured-image-area]').getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height};});
      assert(arrowBox&&arrowBox.y>=primaryBox.y&&arrowBox.y+arrowBox.height<=primaryBox.y+primaryBox.height,'Featured arrows stay alongside the primary image card');
      assert.equal(await featured.locator('[data-featured-navigation] button').count(),2,'Dots remain separate from image-edge arrows');
      await featured.getByRole('button',{name:'المجموعة التالية',exact:true}).focus();
      await page.keyboard.press('Enter');
      assert.notEqual(await featured.locator('[aria-roledescription="slide"]').getAttribute('aria-label'),firstSlide,'Featured next arrow works with keyboard');
      await featured.getByRole('button',{name:'المجموعة التالية',exact:true}).click();
      assert.equal(await featured.locator('[aria-roledescription="slide"]').getAttribute('aria-label'),firstSlide,'Featured next wraps from final to first under existing carousel contract');
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Batch public presentation must fit viewport');
      await captureEvidenceScreenshot(page,{path:path.join(evidence.directory,'batch-public-'+width+'-rtl.png'),fullPage:true});
      for(const family of ['latest','categories','popular','search','cta','canonical-cta','default-cta','featured']){
        await captureEvidenceScreenshot(page.locator('[data-batch-case="'+family+'"]'),{path:path.join(evidence.directory,'batch-'+family+'-'+width+'-rtl.png')});
      }
      const featuredHeadingGeometry = [];
      for (const featuredVariant of ['editorial', 'three-cards']) {
        const layouts = {};
        for (const [name, featuredTitle, featuredDescription] of [
          ['titleAndDescription', true, true],
          ['titleOnly', true, false],
          ['descriptionOnly', false, true],
          ['noHeading', false, false],
        ]) {
          await page.evaluate((props) => window.renderBatchPresentationCases(props), {
            featuredVariant, featuredTitle, featuredDescription,
          });
          layouts[name] = await featured.locator('[data-featured-module]').evaluate((module) => {
            const carousel = module.querySelector('[data-featured-carousel]');
            const content = [...module.children].find((child) => child.contains(carousel));
            const header = content.previousElementSibling;
            const carouselBox = carousel.getBoundingClientRect();
            const copy = header && [...header.querySelectorAll('h2, p')];
            const relativeBox = (element) => {
              const { x, y, width, height } = element.getBoundingClientRect();
              return { x: x - carouselBox.x, y: y - carouselBox.y, width, height };
            };
            return {
              copy: copy && copy.map((element, index) => ({
                text: element.textContent,
                gapBefore: element.getBoundingClientRect().top - (index > 0
                  ? copy[index - 1].getBoundingClientRect().bottom
                  : header.getBoundingClientRect().top),
              })),
              separator: header && parseFloat(getComputedStyle(header).borderBottomWidth),
              headerOffset: content.getBoundingClientRect().top - module.getBoundingClientRect().top
                - parseFloat(getComputedStyle(module).paddingBlockStart),
              cards: [...carousel.querySelectorAll('article')].map(relativeBox),
              controls: [...carousel.querySelectorAll('button')].map(relativeBox),
            };
          });
        }
        const { titleAndDescription, titleOnly, descriptionOnly, noHeading } = layouts;
        assert.deepEqual(titleOnly.copy, [{ text: 'موضوعات مميزة', gapBefore: 0 }]);
        assert.deepEqual(descriptionOnly.copy, [{ text: 'مقدمة مستقلة عن البطاقات', gapBefore: 0 }]);
        assert.deepEqual(titleAndDescription.copy.map(({ text }) => text), ['موضوعات مميزة', 'مقدمة مستقلة عن البطاقات']);
        assert.equal(titleAndDescription.copy[0].gapBefore, 0);
        assert(titleAndDescription.copy[1].gapBefore > 0, 'Featured copy keeps spacing between visible siblings');
        assert(titleOnly.separator > 0 && titleOnly.headerOffset > 0, 'Visible Featured heading retains its separator and content spacing');
        assert.equal(noHeading.copy, null, 'Featured omits the entire heading wrapper when all copy is hidden');
        assert(Math.abs(noHeading.headerOffset) < 1, 'Hidden Featured heading leaves no reserved space before the carousel');
        assert(titleOnly.cards.length > 0 && titleOnly.controls.length === 4);
        assert.deepEqual(noHeading.cards, titleOnly.cards, 'Featured card geometry is independent of its heading');
        assert.deepEqual(noHeading.controls, titleOnly.controls, 'Featured arrows and dots keep their geometry without a heading');
        const slide = featured.locator('[aria-roledescription="slide"]');
        const initialSlide = await slide.getAttribute('aria-label');
        await featured.getByRole('button', { name: 'المجموعة التالية', exact: true }).press('Enter');
        assert.notEqual(await slide.getAttribute('aria-label'), initialSlide, 'Featured keyboard navigation works without a heading');
        await featured.getByRole('button', { name: 'المجموعة السابقة', exact: true }).click();
        assert.equal(await slide.getAttribute('aria-label'), initialSlide);
        featuredHeadingGeometry.push({ featuredVariant, layouts });
      }
      await page.evaluate(()=>window.renderBatchPresentationCases({showArrows:false,showDots:true,hideCtaCopy:true}));
      assert.equal(await page.locator('[data-featured-image-navigation]').count(),0);
      assert.equal(await page.locator('[data-featured-navigation] button').count(),2);
      assert.equal(await page.locator('[data-batch-case="cta"] h3,[data-batch-case="cta"] p,[data-batch-case="cta"] a').count(),0,'Saved CTA visibility controls all forwarded copy and actions');
      await page.evaluate(()=>window.renderBatchPresentationCases({highlightOnly:true}));
      for(const family of ['cta','canonical-cta']){
        const copy=await page.locator('[data-batch-case="'+family+'"] :is(h2,h3)').textContent();
        assert.equal(copy,'على الأرض','CTA highlight remains independently visible when title is hidden: '+family);
      }
      await page.evaluate(()=>window.renderBatchPresentationCases({showArrows:true,showDots:false}));
      assert.equal(await page.locator('[data-featured-image-navigation] button').count(),2);
      assert.equal(await page.locator('[data-featured-navigation]').count(),0);
      const featuredVariants=['hero','large-card','three-cards','carousel','single-carousel','group-carousel'];
      for(const featuredVariant of featuredVariants){
        await page.evaluate(featuredVariant=>window.renderBatchPresentationCases({featuredVariant,featuredDescription:false}),featuredVariant);
        const variantCase=page.locator('[data-batch-case="featured"]');
        assert.equal(await variantCase.locator('[data-featured-image-navigation] button').count(),2,featuredVariant+' retains arrows');
        const overlap=await variantCase.evaluate(e=>[...e.querySelectorAll('[data-featured-image-navigation] button')].some(button=>{const a=button.getBoundingClientRect();return [...e.querySelectorAll('h3')].some(title=>{const b=title.getBoundingClientRect();return a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;});}));
        assert.equal(overlap,false,featuredVariant+' shared image-edge arrows do not overlap card titles');
        assert(!(await variantCase.textContent()).includes('مقدمة مستقلة عن البطاقات'),featuredVariant+' preserves saved hidden description');
        const previous=await variantCase.locator('[aria-roledescription="slide"]').getAttribute('aria-label');
        await variantCase.getByRole('button',{name:'المجموعة التالية',exact:true}).click();
        assert.notEqual(await variantCase.locator('[aria-roledescription="slide"]').getAttribute('aria-label'),previous,featuredVariant+' advances');
        await variantCase.getByRole('button',{name:'المجموعة السابقة',exact:true}).click();
        assert.equal(await variantCase.locator('[aria-roledescription="slide"]').getAttribute('aria-label'),previous,featuredVariant+' returns');
        for(const button of await variantCase.locator('[data-featured-image-navigation] button').all()){
          const bounds=await button.boundingBox();assert(bounds&&bounds.x>=0&&bounds.x+bounds.width<=width,featuredVariant+' entire shared edge button fits within page padding');
        }
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),featuredVariant+' fits viewport');
        if(featuredVariant==='three-cards'){
          await captureEvidenceScreenshot(variantCase,{path:path.join(evidence.directory,'batch-featured-three-cards-'+width+'-rtl.png')});
          await variantCase.scrollIntoViewIfNeeded();
          await captureEvidenceScreenshot(page,{path:path.join(evidence.directory,'batch-featured-three-cards-context-'+width+'-rtl.png'),fullPage:false});
        }
      }
      await page.evaluate(()=>window.renderBatchPresentationCases({popularLayout:'grid'}));
      const gridBorders=await page.locator('[data-batch-case="popular"] [data-feed-article-card]').evaluateAll(es=>es.map(e=>({content:getComputedStyle(e,'::after').content,height:parseFloat(getComputedStyle(e,'::after').height),radius:getComputedStyle(e,'::after').borderRadius,color:getComputedStyle(e,'::after').backgroundColor,hoverBorder:getComputedStyle(e).borderBottomColor})));
      assert(gridBorders[0].content!=='none'&&gridBorders[0].height===1&&gridBorders[0].radius==='0px'&&gridBorders[0].color!=='rgba(0, 0, 0, 0)','Most Read Grid uses the same straight separator');
      assert.equal(gridBorders.at(-1).content,'none','Most Read Grid final card has no separator');
      assert.equal(gridBorders.at(-1).hoverBorder,'rgba(0, 0, 0, 0)','Most Read Grid preserves its transparent rounded hover border');
      presentationResults.push({width,rtl:true,status:'PASS',families:['latest','categories','popular','search','cta','featured'],featuredVariants:['editorial',...featuredVariants],featuredHeadingGeometry,popularListBorders:popularBorders,popularGridBorders:gridBorders,keyboardNavigation:true,independentArrowDotVisibility:true,ctaFormattingVisibilityMedia:true});
    }
    const introductionResults=[],searchToolsResults=[];
    for(const width of [1440,390]){
      await page.setViewportSize({width,height:1000});
      for(const slot of ['main','sidebar']){
        for(const alignment of ['right','center','left']){
          const bold=alignment==='center';
          await page.evaluate(props=>window.renderModuleIntroductionCases(props),{slot,alignment,bold});
          for(const family of ['latest','popular','categories','series','search','search-results']){
            const panel=page.locator('[data-introduction-case="'+family+'"]');
            const intro=panel.locator('[data-sidebar-feed-introduction],[data-search-module-introduction]');
            const body=panel.locator('[data-sidebar-feed-items],[data-search-module-tools]');
            const title=intro.locator('h2,h3'),description=intro.locator('p');
            assert.equal(await intro.count(),1,family+' has one introduction owner');
            assert.equal(await body.locator('header').count(),0,family+' copy is outside its content frame');
            const bounds=await panel.evaluate(e=>{const intro=e.querySelector('header'),title=intro.querySelector('h2,h3'),description=intro.querySelector('p'),body=e.querySelector('[data-sidebar-feed-items],[data-search-module-tools]'),rect=n=>{const r=n.getBoundingClientRect();return{left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width};};return{panel:rect(e),intro:rect(intro),title:rect(title),description:rect(description),body:rect(body),direction:getComputedStyle(e).direction};});
            assert.equal(bounds.direction,'rtl',family+' keeps RTL');
            assert(bounds.title.bottom<=bounds.description.top,family+' title precedes description in '+slot);
            assert.equal(bounds.description.top-bounds.title.bottom,8,family+' shares the approved 8px title-description spacing');
            assert.equal(bounds.body.top-bounds.intro.bottom,16,family+' shares the approved 16px introduction-content spacing');
            assert(Math.abs(bounds.intro.left-bounds.body.left)<1&&Math.abs(bounds.intro.right-bounds.body.right)<1,family+' introduction and content align with their slot edges');
            const visual=await title.evaluate(e=>{const s=getComputedStyle(e),text=e.querySelector('[data-sidebar-feed-title-text]'),r=text.getBoundingClientRect();return{fontSize:s.fontSize,lineHeight:s.lineHeight,color:s.color,borderStart:parseFloat(s.borderInlineStartWidth),borderRight:parseFloat(s.borderRightWidth),paddingStart:parseFloat(s.paddingInlineStart),gap:parseFloat(s.gap),display:s.display,text:{left:r.left,right:r.right},rules:[...e.querySelectorAll('[data-sidebar-feed-rule]')].map(rule=>{const r=rule.getBoundingClientRect(),s=getComputedStyle(rule);return{side:rule.getAttribute('data-sidebar-feed-rule'),left:r.left,right:r.right,width:r.width,height:r.height,grow:s.flexGrow,gradient:s.backgroundImage,hidden:rule.getAttribute('aria-hidden')};})};});
            assert.equal(visual.fontSize,'20px',family+' adopts Latest title typography');assert.equal(visual.lineHeight,'32px');assert.equal(visual.color,'rgb(255, 255, 255)');
            assert.equal(visual.display,'flex');assert.equal(visual.borderStart,2);assert.equal(visual.borderRight,2,family+' retains the RTL gold start bar');assert.equal(visual.paddingStart,12);assert.equal(visual.gap,12);
            assert.equal(visual.rules.length,alignment==='center'?2:1,family+' gold rules adapt to saved title alignment');
            for(const rule of visual.rules){assert.equal(rule.height,1);assert(rule.width>=16);assert.equal(rule.grow,'1',family+' rule extends through available container space');assert.equal(rule.hidden,'true');if(rule.side==='trailing'){assert(rule.right<=visual.text.left+1,family+' trailing gold rule extends physically left in RTL');assert(rule.gradient.includes('linear-gradient'));}else assert(rule.left>=visual.text.right-1,family+' leading rule preserves left/center title alignment');}
            const descriptionVisual=await description.evaluate(e=>{const s=getComputedStyle(e),canvas=document.createElement('canvas'),c=canvas.getContext('2d');canvas.width=canvas.height=1;c.fillStyle=s.color;c.fillRect(0,0,1,1);return{fontSize:s.fontSize,lineHeight:s.lineHeight,rgba:[...c.getImageData(0,0,1,1).data]};});
            assert.equal(descriptionVisual.fontSize,'16px');assert.equal(descriptionVisual.lineHeight,'28px');
            assert(descriptionVisual.rgba.every((value,index)=>Math.abs(value-[216,184,122,230][index])<=1),family+' description adopts the exact Latest gold color/opacity');
            for(const copy of [title,description]){
              assert.equal(await copy.evaluate(e=>getComputedStyle(e).textAlign),alignment,family+' preserves saved '+alignment+' alignment');
              const weight=await copy.evaluate(e=>Number(getComputedStyle(e).fontWeight));
              assert(bold?weight>=600:weight===400,family+' preserves saved bold='+bold);
            }
            if(family.startsWith('search')){
              assert.equal(await title.textContent(),'ابحث');assert.equal(await description.textContent(),'بداخل موضوعات تهمك');
              assert.equal(await title.evaluate(e=>e.tagName),'H2','Search preserves its heading level');
            }
            if(alignment==='right')await captureEvidenceScreenshot(panel,{path:path.join(evidence.directory,'introduction-'+family+'-'+slot+'-'+width+'-rtl.png')});
            introductionResults.push({width,slot,alignment,bold,family,order:['title','description','content'],titleDescriptionGap:8,introductionContentGap:16,referencePresentation:{titleFont:'20px/32px',descriptionFont:'16px/28px',descriptionGold:descriptionVisual.rgba,rtlStartBar:2,extendingGoldRules:visual.rules},status:'PASS'});
          }
          assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Module introductions fit '+slot+' '+width+' '+alignment);
          assert.equal(await page.locator('[data-introduction-default-panel] [data-sidebar-feed-presentation]').count(),0,'Unrequested Media Sidebar default panel contract stays unchanged');
          assert.equal(await page.locator('[data-introduction-default-panel] > section').evaluate(e=>getComputedStyle(e).paddingTop),'20px');
          if(alignment==='right')for(const family of ['search','search-full','search-results']){
            const panel=page.locator('[data-introduction-case="'+family+'"]'),tools=panel.locator('[data-search-module-tools]');
            assert.equal(await tools.locator('p').filter({hasText:/^\s*Search(?:\s+Platform)?\s*$/u}).count(),0,family+' removes only the internal Search kicker');
            const geometry=await tools.evaluate(e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect(),first=e.firstElementChild,firstRect=first.getBoundingClientRect(),field=e.querySelector('[data-public-content-search-field]').getBoundingClientRect();return{padding:[s.paddingTop,s.paddingRight,s.paddingBottom,s.paddingLeft].map(parseFloat),borderTop:parseFloat(s.borderTopWidth),borderBottom:parseFloat(s.borderBottomWidth),topGap:field.top-r.top,remainingHeight:r.height-firstRect.height-parseFloat(s.borderTopWidth)-parseFloat(s.borderBottomWidth),childCount:e.children.length,firstMarginTop:getComputedStyle(first).marginTop,minHeight:s.minHeight,inlineHeight:e.style.height,radius:s.borderTopRightRadius,shadow:s.boxShadow};});
            const padding=width>=640?16:12;assert.deepEqual(geometry.padding,[padding,padding,padding,padding],family+' uses the existing 12px/16px panel padding scale');
            assert.equal(geometry.topGap,padding+geometry.borderTop,family+' input begins at the panel padding without an orphan label gap');
            assert.equal(geometry.remainingHeight,padding*2,family+' idle panel height follows its input/help content without a spacer');assert.equal(geometry.childCount,1);assert.equal(geometry.firstMarginTop,'0px');assert.equal(geometry.minHeight,'0px');assert.equal(geometry.inlineHeight,'');
            assert.equal(geometry.radius,family==='search'?'24px':'32px','Existing compact/full radii remain');assert.equal(geometry.shadow==='none',family==='search-results','Only Launcher retains its existing shadow');
            assert.equal(await panel.locator('[data-search-module-introduction] [data-search-interface-element="title"]').count(),1);assert.equal(await panel.locator('[data-search-module-introduction] [data-search-interface-element="description"]').count(),1);assert.equal(await tools.locator('[data-public-content-search-help]').count(),1);
            await captureEvidenceScreenshot(panel,{path:path.join(evidence.directory,'search-tools-'+family+'-'+slot+'-'+width+'-rtl.png')});
            searchToolsResults.push({width,slot,family,removedInternalKicker:true,padding,geometry,status:'PASS'});
          }
        }
        await page.evaluate(props=>window.renderModuleIntroductionCases(props),{slot,alignment:'left',descriptionAlignment:'right',bold:true,descriptionBold:false});
        for(const family of ['latest','popular','categories','series','search','search-results']){
          const intro=page.locator('[data-introduction-case="'+family+'"] [data-sidebar-feed-introduction]');
          assert.equal(await intro.locator('h2,h3').evaluate(e=>getComputedStyle(e).textAlign),'left');assert.equal(await intro.locator('h2,h3').evaluate(e=>getComputedStyle(e).fontWeight),'700');
          assert.equal(await intro.locator('p').evaluate(e=>getComputedStyle(e).textAlign),'right');assert.equal(await intro.locator('p').evaluate(e=>getComputedStyle(e).fontWeight),'400',family+' description retains independent alignment and Bold');
        }
        introductionResults.push({width,slot,independentTitleDescriptionFormatting:true,families:6,status:'PASS'});
        for(const [titleVisible,descriptionVisible] of [[false,true],[true,false],[false,false]]){
          await page.evaluate(props=>window.renderModuleIntroductionCases(props),{slot,titleVisible,descriptionVisible});
          for(const family of ['latest','popular','categories','series','search','search-results']){
            const panel=page.locator('[data-introduction-case="'+family+'"]');
            const intro=panel.locator('[data-sidebar-feed-introduction],[data-search-module-introduction]');
            assert.equal(await intro.locator('h2,h3').count(),Number(titleVisible),family+' independently respects title visibility');
            assert.equal(await intro.locator('p').count(),Number(descriptionVisible),family+' independently respects description visibility');
            assert.equal(await intro.count(),Number(titleVisible||descriptionVisible),family+' omits empty introduction and spacing when both fields are hidden');
            assert.equal(await intro.locator('[data-sidebar-feed-rule]').count(),titleVisible?1:0,family+' hides gold decorations with the title');
            assert.equal(await panel.locator('[data-sidebar-feed-items],[data-search-module-tools]').count(),1,family+' hiding introduction preserves content');
          }
          introductionResults.push({width,slot,titleVisible,descriptionVisible,families:6,status:'PASS'});
        }
        for(const layout of ['grid','slider']){
          await page.evaluate(props=>window.renderModuleIntroductionCases(props),{slot,layout});
          for(const family of ['latest','popular','categories','series','search','search-results'])assert.equal(await page.locator('[data-introduction-case="'+family+'"] [data-sidebar-feed-rule="trailing"]').count(),1,family+' retains its complete reference introduction in '+layout+' composition');
          const series=page.locator('[data-introduction-case="series"]');
          assert.equal(await series.locator('[data-sidebar-feed-presentation="separated"]').count(),1,'Series '+layout+' adopts the same separated contract');
          assert.equal(await series.locator('[data-sidebar-feed-items] header').count(),0);
          const sequence=await series.locator('header').evaluate(e=>[...e.children].map(c=>c.tagName));assert.deepEqual(sequence,['H3','P'],'Series '+layout+' preserves Title → Description');
          await captureEvidenceScreenshot(series,{path:path.join(evidence.directory,'introduction-series-'+layout+'-'+slot+'-'+width+'-rtl.png')});
        }
        await page.evaluate(props=>window.renderModuleIntroductionCases(props),{slot,empty:true});
        for(const family of ['latest','popular','categories','series'])assert.equal(await page.locator('[data-introduction-case="'+family+'"] > *').count(),0,family+' keeps empty-feed hide behavior');
        for(const searchState of ['empty','error']){
          await page.evaluate(props=>window.renderModuleIntroductionCases(props),{slot,searchState});
          const search=page.locator('[data-introduction-case="search"]');
          assert.equal(await search.locator('[data-search-module-introduction] h2').textContent(),'ابحث');
          assert.equal(await search.locator('[data-search-interface-element="'+(searchState==='error'?'error-results':'preview-empty')+'"]').count(),1,'Search '+searchState+' keeps the actual failure/empty path');
          assert.equal(await search.locator('input[type="search"]').count(),1,'Search remains usable during '+searchState);
          const full=page.locator('[data-introduction-case="search-full"]');
          assert.equal(await full.locator('[data-search-module-introduction] h2').textContent(),'ابحث');assert.equal(await full.locator('[data-search-interface-element="'+(searchState==='error'?'error-results':'preview-empty')+'"]').count(),1,'Full-config Launcher preserves '+searchState);assert.equal(await full.locator('input[type="search"]').count(),1);
          const results=page.locator('[data-introduction-case="search-results"]');
          assert.equal(await results.locator('[data-search-module-introduction] h2').textContent(),'ابحث');
          assert.equal(await results.locator('[data-search-interface-element="'+(searchState==='error'?'error-results':'empty-results')+'"]').count(),1,'Canonical Search '+searchState+' keeps the actual failure/empty path');
          assert.equal(await results.locator('input[type="search"]').count(),1);
          for(const target of [search,full,results]){const input=target.locator('input[type="search"]');await input.focus();assert(await input.evaluate(e=>e===document.activeElement),'Search keyboard focus remains available during '+searchState);}
        }
        introductionResults.push({width,slot,seriesLayouts:['list','grid','slider'],emptyFeedHidden:true,searchStates:['idle','empty','error'],status:'PASS'});
      }
    }
    const introductionSources=Object.fromEntries(['src/components/sidebar-feeds/SidebarFeedPanel.tsx','src/components/sidebar-feeds/SidebarLatestArticlesWidget.tsx','src/components/sidebar-feeds/SidebarMostReadWidget.tsx','src/components/sidebar-feeds/SidebarCategoriesWidget.tsx','src/components/sidebar-feeds/SidebarSeriesWidget.tsx','src/components/search-platform/SearchPlatformModule.tsx','scripts/fixtures/feed-card-empty-media-browser.jsx','scripts/fixtures/feed-card-empty-media.mjs'].map(file=>[file,createHash('sha256').update(readFileSync(path.join(root,file))).digest('hex')]));
    assert.deepEqual(errors,[]);assert.deepEqual(foreign,[]);assert(requests.every(r=>r.method==='GET'));assert.equal(requests.filter(r=>r.path==='/').length,1,'Absent sources must not request the page again');
    receipt={status:'PASS',sources,introductionSources,results,presentationResults,introductionResults,searchToolsResults,errors,externalRequests:foreign,productionWrites:0,realNextImage:true,scope:'Actual consumers, actual shared display/media adapters, real next/image, isolated loopback image transport; server read ports throw if invoked. Deleted projection itself is verified by public-content-delivery owner. Batch presentation, Module Introduction and compact Search tools proof use synthetic payloads and actual owners in Main/Sidebar; live CMS persistence and Owner visual approval remain separate.'};
  }finally{
    const cleanup=await Promise.allSettled([browser?.close(),new Promise((done,reject)=>server.close(error=>error?reject(error):done()))]);
    const failures=cleanup.filter(result=>result.status==='rejected').map(result=>result.reason);
    if(failures.length)throw new AggregateError(failures,'Feed fixture cleanup failed; no success receipt published');
  }
  await writeEvidenceArtifact(evidence,'receipt.json',JSON.stringify(receipt,null,2));
  console.log('PASS Feed/Card empty media: '+results.length+' cases × '+results[0].consumers+' consumer variants; geometry retained; actual display switch ON/OFF; actual Next Image; zero empty sources/warnings or external requests.');
  return receipt;
}
