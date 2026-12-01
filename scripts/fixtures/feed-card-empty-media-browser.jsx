import React from 'react';
import AdminFormSwitch from '../../src/components/admin/ui/AdminFormSwitch';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import Latest from '../../src/components/sidebar-feeds/SidebarLatestArticlesWidget';
import Popular from '../../src/components/sidebar-feeds/SidebarMostReadWidget';
import Categories from '../../src/components/sidebar-feeds/SidebarCategoriesWidget';
import Series from '../../src/components/sidebar-feeds/SidebarSeriesWidget';
import {SidebarFeedPanel} from '../../src/components/sidebar-feeds/SidebarFeedPanel';
import TopicCard from '../../src/components/topics/TopicCard';
import FeaturedCard from '../../src/components/featured/FeaturedContentCard';
import {FeaturedEditorialSecondaryCard} from '../../src/components/featured/FeaturedCarousel';
import {CollectionListItem,CollectionGridItem} from '../../src/components/media-center/MediaCenterCollectionItems';
import FeaturedCollection from '../../src/components/media-center/MediaCenterHubFeaturedCollection';
import FeaturedHub,{FeaturedPrimaryCard} from '../../src/components/media-center/MediaCenterHubFeatured';
import {MosaicItem} from '../../src/components/media-center/MediaCenterHubMosaic';
import Timeline from '../../src/components/media-center/MediaCenterHubTimeline';
import MediaCard from '../../src/components/media-center/MediaContentCard';
import {SidebarMediaItem} from '../../src/components/media-center/MediaSidebar';
import Related from '../../src/components/media-center/RelatedMediaRail';
import {SearchResultCard} from '../../src/components/search-platform/SearchPlatformModule';
import SearchPlatformModule,{SearchLauncher} from '../../src/components/search-platform/SearchPlatformModule';
import FeaturedModuleSection from '../../src/components/featured/FeaturedModuleSection';
import TopicsInsightCtaSection from '../../src/components/topics/TopicsInsightCtaSection';
import {mapTopicsInsightCtaBlock} from '../../src/components/topics/topics-cms-mappers';
import {asSearchPlatformConfig} from '../../src/lib/page-blocks/search-platform-config';
import CtaSection from '../../src/components/sections/CtaSection';
import {DEFAULT_FEED_ARTICLE_CARD_PRESENTATION} from '../../src/lib/feed-modules/types';
import {resolveCollectionModuleDisplayFormatting} from '../../src/lib/page-blocks/configs';
import {adaptPublicContentToMediaItem} from '../../src/lib/media-center/adapt-topic-row';
import {resolveMediaSidebarItems} from '../../src/lib/media-sidebar-modules/resolve-widget-items';

const root=createRoot(document.getElementById('root'));
const list={showDots:true,itemsPerGroup:3,intervalSeconds:8};
window.renderImageCases=(image,allowed=true)=>{
  window.fixtureImage=image;
  const display=resolveCollectionModuleDisplayFormatting({image:allowed});
  const item={id:1,slug:'fixture-article',href:'/topics/fixture-article',title:'مقال بلا صورة يدعم النص',excerpt:'النص الأصلي يظل ظاهرًا',image,imageAlt:'صورة اختبار',contentType:'news',category:'قسم',categorySlug:'category',series:'سلسلة',seriesSlug:'series',date:'11 أكتوبر',publishedAt:'2026-10-11',viewsCount:2,display:{title:true,image:allowed,excerpt:true,date:true,category:true,series:true},mediaKind:null,mediaProject:'',mediaDuration:'',isFeatured:false,isPopular:false};
  const media=adaptPublicContentToMediaItem(item);
  const presentation={title:'اختبار',eyebrow:null,description:'',ctaText:'المزيد',linkText:'المزيد',showTitle:true,showEyebrow:false,showDescription:false,showLink:true,collectionView:{layout:'grid',itemsPerRow:2},variant:'large-card'};
  const sidebar=resolveMediaSidebarItems([item],{limit:1,display,source:{kind:'media-center',contentType:'news'}})[0];
  const cases=[];const add=(name,node,policy='configurable')=>cases.push({name,node,policy});
  for(const layout of ['grid','list','slider']){
    add('latest-'+layout,<Latest title="Latest" items={[item]} showImage={allowed} presentationVariant={{layout,density:1,showDots:true,showArrows:true,list}}/>);
    add('series-'+layout,<Series title="Series" eyebrow="" linkText="المزيد" items={[{...item,subtitle:item.excerpt}]} showImage={allowed} presentationVariant={{layout,columns:1,showArrows:true,list}}/>);
  }
  for(const layout of ['grid','list'])add('popular-'+layout,<Popular title="Popular" items={[item]} showImage={allowed} presentationVariant={{layout,columns:1,list}}/>);
  add('topic-card',<TopicCard {...item} readingTime="" displayOverrides={display}/>);
  add('featured-card',<FeaturedCard item={item} display={display} displayFormatting={display} presentation={presentation}/>);
  add('featured-editorial',<FeaturedEditorialSecondaryCard item={item} display={display} displayFormatting={display}/>);
  for(const compact of [false,true]){
    add('media-list-'+compact,<CollectionListItem item={media} compact={compact} showDateWhenAvailable={false} displayOverrides={display}/>);
    add('media-grid-'+compact,<CollectionGridItem item={media} compact={compact} showDateWhenAvailable={false} displayOverrides={display}/>);
  }
  add('media-featured-collection',<FeaturedCollection items={[media]} presentation={presentation} display={display} href="/news"/>);
  add('media-featured-primary',<FeaturedPrimaryCard item={media} presentation={presentation} display={display} showDateWhenAvailable={false}/>);
  add('media-featured-secondary',<FeaturedHub items={[media,{...media,id:'2'}]} contentHierarchy={{mode:'featured',secondaryItemCount:1}} sliderEnabled presentation={presentation} display={display}/>);
  for(const primary of [true,false])add('media-mosaic-'+primary,<MosaicItem item={media} primary={primary} showDateWhenAvailable={false} display={display}/>);
  for(const layout of ['timeline','timeline-digest'])add('media-'+layout,<Timeline items={[media]} presentation={{...presentation,collectionView:{...presentation.collectionView,layout}}} display={display}/>);
  add('media-card',<MediaCard item={media} displayOverrides={display}/>);
  for(const layout of ['list','feature','compact'])add('media-sidebar-'+layout,<SidebarMediaItem item={sidebar} layout={layout}/>);
  add('related-media',<Related items={[media]} getHref={i=>'/news/'+i.slug}/>);
  for(const layout of ['full-list','full-grid'])add('search-'+layout,<SearchResultCard item={item} presentation={layout}/>,'always');
  window.imageCasePolicies=cases.map(({name,policy})=>({name,policy}));
  flushSync(()=>root.render(<main dir="rtl" className="space-y-6 bg-slate-950 p-5 text-white"><AdminFormSwitch label="Show image" checked={allowed} onChange={e=>window.renderImageCases(window.fixtureImage,e.currentTarget.checked)}/>{cases.map(c=><section key={c.name+'-'+String(image)+'-'+allowed} data-image-case={c.name} className="@container/slot-module mx-auto w-full max-w-3xl">{c.node}</section>)}</main>));
};
window.imageFixtureReady=true;

// The same actual Feed consumers are projected into both existing page slots.
// These synthetic props exercise presentation only; no CMS read or mutation runs.
window.renderModuleIntroductionCases=async({slot='sidebar',alignment='right',descriptionAlignment=alignment,titleVisible=true,descriptionVisible=true,bold=false,descriptionBold=bold,layout='list',empty=false,searchState='idle'}={})=>{
  const items=empty?[]:[{id:1,slug:'intro',href:'/topics/intro',title:'موضوع للاختبار',excerpt:'وصف المحتوى',image:'/fixture.png',imageAlt:'صورة الموضوع',date:'06/11/2026',viewsCount:4}];
  const formatting={showTitle:titleVisible,showEyebrow:descriptionVisible,titleBold:bold,eyebrowBold:descriptionBold,titleAlignment:alignment,eyebrowAlignment:descriptionAlignment};
  const variant={layout,density:1,columns:1,showDots:false,showArrows:false,list:{...list,showDots:false}};
  const searchConfig=asSearchPlatformConfig({title:'ابحث',description:'بداخل موضوعات تهمك',presentation:'compact',interfaceDisplay:{title:{visible:titleVisible,bold,alignment},description:{visible:descriptionVisible,bold:descriptionBold,alignment:descriptionAlignment}}});
  window.searchFixtureRead={state:searchState,result:{featured:null,items:[],totalCount:0,page:1,pageSize:12,totalPages:1,startIndex:0,endIndex:0}};
  let searchResults;
  try{searchResults=await SearchPlatformModule({block:{template:{config:{...searchConfig,filters:[],presentation:'full-grid'}}},publicPath:'/search',searchParams:searchState==='idle'?{}:{q:'لا-توجد-نتيجة'}});}finally{delete window.searchFixtureRead;}
  const cases=[
    ['latest',<Latest key="latest" title="أحدث الموضوعات" eyebrow="وصف أحدث الموضوعات" items={items} formatting={formatting} presentationVariant={variant}/>],
    ['popular',<Popular key="popular" title="الأكثر قراءة" eyebrow="وصف الأكثر قراءة" items={items} formatting={formatting} presentationVariant={{...variant,layout:layout==='slider'?'list':layout}}/>],
    ['categories',<Categories key="categories" title="مواضيع تهمك" eyebrow="وصف مواضيع تهمك" items={empty?[]:[{name:'بيت الوطن',href:'/topics?category=one',count:4}]} formatting={formatting} presentationVariant={{...variant,layout:layout==='slider'?'list':layout}}/>],
    ['series',<Series key="series" title="سلاسل المحتوى" eyebrow="وصف سلاسل المحتوى" linkText="عرض كل الموضوعات" items={items.map(item=>({...item,subtitle:item.excerpt}))} formatting={formatting} presentationVariant={variant}/>],
    ['search',<SearchLauncher key="search" config={searchConfig} publicPath="/topics" query={searchState==='idle'?'':'لا-توجد-نتيجة'} suggestions={[]} resultCount={0} submitPersistentParams={{}} hasReadError={searchState==='error'}/>],
    ['search-full',<SearchLauncher key="search-full" config={{...searchConfig,presentation:'full-grid'}} publicPath="/topics" query={searchState==='idle'?'':'لا-توجد-نتيجة'} suggestions={[]} resultCount={0} submitPersistentParams={{}} hasReadError={searchState==='error'}/>],
    ['search-results',searchResults],
  ];
  flushSync(()=>root.render(<main dir="rtl" className="min-h-screen space-y-8 bg-slate-950 p-6 text-white"><div data-layout-slot={slot} className={'mx-auto w-full space-y-8 '+(slot==='sidebar'?'max-w-[340px]':'max-w-4xl')}>{cases.map(([name,node])=><section key={name+'-'+layout} data-introduction-case={name} className="@container/slot-module min-w-0">{node}</section>)}<section data-introduction-default-panel=""><SidebarFeedPanel title="Media default"><span>Default content</span></SidebarFeedPanel></section></div></main>));
};

window.renderBatchPresentationCases=({showArrows=true,showDots=true,hideCtaCopy=false,highlightOnly=false,featuredVariant='editorial',featuredTitle=true,featuredDescription=true,popularLayout='list'}={})=>{
  const items=Array.from({length:6},(_,index)=>({id:index+1,slug:'fixture-'+index,href:'/topics/fixture-'+index,title:'موضوع عقاري '+(index+1),excerpt:'وصف الموضوع ضمن نطاق الموديول',image:'/fixture.png',imageAlt:'صورة الموضوع',contentType:'article',category:'التصنيف',categorySlug:'category',series:'السلسلة',seriesSlug:'series',date:'06/11/2026',publishedAt:'2026-11-06',viewsCount:10-index,display:{title:true,image:true,excerpt:true,date:true,category:true,series:true},mediaKind:null,mediaProject:'',mediaDuration:'',isFeatured:true,isPopular:false}));
  const presentation={title:'موضوعات مميزة',eyebrow:'Featured',description:'مقدمة مستقلة عن البطاقات',ctaText:'اقرأ المزيد',showTitle:featuredTitle,showEyebrow:false,showDescription:featuredDescription,variant:featuredVariant};
  const itemsPerView=featuredVariant==='editorial'||featuredVariant==='three-cards'||featuredVariant==='group-carousel'?3:featuredVariant==='list'?6:1;
  const display=resolveCollectionModuleDisplayFormatting({image:true,title:true,excerpt:true,date:true,category:true,series:true});
  const ctaConfig={eyebrow:'Venesia Insight',title:'محتوى موثوق من مطور عقاري',highlight:'على الأرض',description:'وصف الدعوة للإجراء',showEyebrow:!hideCtaCopy,showTitle:!hideCtaCopy&&!highlightOnly,showHighlight:!hideCtaCopy,showDescription:!hideCtaCopy,showCta:!hideCtaCopy,eyebrowBold:false,eyebrowAlignment:'center',titleBold:false,titleAlignment:'left',highlightBold:true,highlightAlignment:'right',descriptionBold:true,descriptionAlignment:'center',ctaAlignment:'center',ctaBold:true,backgroundImage:'/fixture.png',primaryCta:{label:'تواصل معنا',href:'/contact',target:'_blank'},secondaryCta:{label:'اعرف المزيد',href:'/about'}};
  const cta=mapTopicsInsightCtaBlock({template:{config:ctaConfig}});
  const cases=[
    ['latest',<Latest key="latest" title="أحدث الموضوعات" eyebrow="وصف أحدث الموضوعات" items={items.slice(0,3)} showImage showDate={false} showExcerpt cardFormatting={{...DEFAULT_FEED_ARTICLE_CARD_PRESENTATION,titleBold:true,showDate:false,showExcerpt:true}} presentationVariant={{layout:'list',density:1,showDots:false,showArrows:false,list}}/>],
    ['categories',<Categories key="categories" title="مواضيع تهمك" eyebrow="Categories" items={[{name:'بيت الوطن',href:'/topics?category=one',count:4},{name:'التطوير العقاري',href:'/topics?category=two',count:2}]} presentationVariant={{layout:'list',columns:1,list}}/>],
    ['popular',<Popular key="popular" title="الأكثر قراءة" eyebrow="وصف الأكثر قراءة" items={items.slice(0,3)} presentationVariant={{layout:popularLayout,columns:2,list}}/>],
    ['search',<SearchLauncher key="search" config={asSearchPlatformConfig({title:'ابحث في الموضوعات',description:'عنوان البحث ووصفه خارج أدواته',presentation:'compact'})} publicPath="/topics" query="" suggestions={[]} resultCount={0} submitPersistentParams={{}} hasReadError={false}/>],
    ['cta',<TopicsInsightCtaSection key="cta" cmsContent={cta}/>],
    ['canonical-cta',<CtaSection key="canonical-cta" block={{template:{config:ctaConfig,variant:'band'}}}/>],
    ['default-cta',<TopicsInsightCtaSection key="default-cta" cmsContent={mapTopicsInsightCtaBlock({template:{config:{eyebrow:'Default eyebrow',title:'Default title',description:'Default description',primaryCta:{label:'Default action',href:'/contact'}}}})}/>],
    ['featured',<FeaturedModuleSection key="featured" module={{items,source:{kind:'categories',categorySlug:'category'},itemLimit:6,itemsPerView,presentation,display,displayFormatting:display,navigation:{showArrows,showDots,autoplay:false}}}/>],
  ];
  flushSync(()=>root.render(<main dir="rtl" className="min-h-screen space-y-8 bg-slate-950 p-6 text-white">{cases.map(([name,node])=><section key={name+'-'+showArrows+'-'+showDots+'-'+hideCtaCopy} data-batch-case={name} className={'@container/slot-module mx-auto w-full '+(['latest','categories','popular','search','cta','default-cta'].includes(name)?'max-w-[340px]':'max-w-4xl')}>{node}</section>)}</main>));
};
