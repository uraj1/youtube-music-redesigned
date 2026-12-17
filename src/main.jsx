import {useEffect, useLayoutEffect, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {createPortal} from 'react-dom';
import {AnimatePresence,MotionConfig,motion,useReducedMotion} from 'motion/react';
import {animate} from 'motion/mini';
import {Layers} from 'lucide-react';
import Carousel from './Carousel';
import {useRails} from './rails';
import Player from './Player';
import {Explore, Library, useSectionMotion} from './Browse';

const html = document.documentElement;
const enableLabel = 'Enable '+chrome.runtime.getManifest().name;
document.getElementById('gm-root')?.dispatchEvent(new Event('gm-dispose'));
const root = document.createElement('div');
root.id = 'gm-root';
document.body.append(root);
const app = createRoot(root);
// Native navigation can clear its own children without replacing the container.
// Portal into stable hosts so React always owns the nodes it reconciles.
const navHost=document.createElement('div');
const toggleHost=document.createElement('div');
navHost.style.display=toggleHost.style.display='contents';
const slot = document.createElement('div');
slot.id = 'gm-shelf';
const columns = document.createElement('div');
columns.className='gm gm-columns';
const landing = document.createElement('div');
landing.id='gm-landing';
const text = el => el?.textContent.trim() || '';
const routes = [['Home','/'],['Explore','/explore'],['Library','/library']];

function Glass({enabled}) {
  const [revision, refresh] = useState(0);
  const [loading,setLoading]=useState(false);
  const reduce=useReducedMotion();
  const nav = enabled && document.querySelector('ytmusic-nav-bar #left-content');
  const right = document.querySelector('ytmusic-nav-bar #right-content');
  // Compact windows also mount #top-player-bar inside the hidden watch page.
  const bar = enabled && (document.querySelector('ytmusic-app-layout > :is(ytmusic-player-bar,ytmusic-miniplayer)') ||
    document.querySelector('ytmusic-player-bar:not(#top-player-bar)'));
  const path = location.pathname;
  const route=path+location.search;
  const content = enabled && document.querySelector('#content.ytmusic-app,ytmusic-browse-response,ytmusic-search-page');
  useRails(content,revision);
  const search=enabled && document.querySelector('ytmusic-search-box');
  useEffect(()=>{
    if(!search) return;
    let frame,timer,scroller;
    const scroll=({target})=>{
      if(target.id!=='suggestion-list') return;
      clearTimeout(timer);
      scroller=target;
      target.toggleAttribute('data-gm-scrolling',true);
      timer=setTimeout(()=>target.removeAttribute('data-gm-scrolling'),650);
    };
    const follow=e=>{
      if(e.type==='keydown' && !['ArrowUp','ArrowDown','Escape'].includes(e.key)) return;
      cancelAnimationFrame(frame);
      frame=requestAnimationFrame(()=>{
        const list=search.querySelector('#suggestion-list');
        if(!list) return;
        const selected=list.querySelector('.selected-suggestion');
        if(!selected || e.type==='input' || e.key==='Escape'){list.scrollTop=0;return}
        const box=list.getBoundingClientRect(),row=selected.getBoundingClientRect();
        if(row.top<box.top+8) list.scrollTop+=row.top-box.top-8;
        else if(row.bottom>box.bottom-8) list.scrollTop+=row.bottom-box.bottom+8;
      });
    };
    search.addEventListener('scroll',scroll,true);
    search.addEventListener('keydown',follow,true);
    search.addEventListener('input',follow,true);
    return ()=>{
      search.removeEventListener('scroll',scroll,true);
      search.removeEventListener('keydown',follow,true);
      search.removeEventListener('input',follow,true);
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      scroller?.removeAttribute('data-gm-scrolling');
    };
  },[search]);
  useEffect(()=>{
    if(!enabled) return;
    // One press animation for pointer and keyboard activation. Keep the stable
    // dock buttons free of per-focus gesture handlers across player closures.
    const press=e=>{
      const button=e.target.closest?.('.gm button:not(.gm-cover),.gm-nav a,yt-icon-button button,ytmusic-chip-cloud-chip-renderer,yt-chip-cloud-chip-renderer,#side-panel tp-yt-paper-tab');
      if(!button || button.disabled || button.getAttribute('aria-disabled')==='true') return;
      animate(button,{scale:['1','.94','1']},{duration:.2,ease:'easeOut'});
    };
    if(!reduce) document.addEventListener('click',press,true);
    let delay,limit;
    const finish=()=>{
      clearTimeout(delay);
      clearTimeout(limit);
      setLoading(false);
    };
    const start=()=>{
      finish();
      delay=setTimeout(()=>setLoading(true),140);
      limit=setTimeout(finish,10000);
    };
    window.addEventListener('yt-navigate-start',start,true);
    window.addEventListener('yt-navigate-finish',finish,true);
    return ()=>{
      finish();
      document.removeEventListener('click',press,true);
      window.removeEventListener('yt-navigate-start',start,true);
      window.removeEventListener('yt-navigate-finish',finish,true);
    };
  },[enabled,reduce]);

  useLayoutEffect(()=>{
    let frame;
    const update=()=>{
      frame ||= requestAnimationFrame(()=>{frame=0;refresh(n=>n+1)});
    };
    const observer=new MutationObserver(records=>{
      if(records.some(({target,addedNodes,removedNodes,type})=>{
        if(target.closest?.('.gm,#gm-root,#gm-shelf,#gm-landing,.gm-dock-host')) return false;
        if(type==='attributes') return true;
        return [...addedNodes,...removedNodes].some(node=>
          node===root || node===navHost || node===toggleHost || node===slot || node===landing ||
          node.matches?.('ytmusic-app,ytmusic-app-layout,ytmusic-nav-bar,#left-content,#right-content') ||
          (enabled && (target===content || content?.contains(target) || node.matches?.('#content,ytmusic-browse-response,ytmusic-player-bar,ytmusic-miniplayer,ytmusic-player-page'))));
      })) update();
    });
    for(const node of [document.body,...document.querySelectorAll('ytmusic-app,ytmusic-app-layout,ytmusic-nav-bar'),nav,right,content]){
      if(!node) continue;
      observer.observe(node,node===content ? {childList:true,subtree:true,
        attributeFilter:['hidden','selected','aria-pressed','aria-selected','src','href']} :
        node.localName==='ytmusic-app-layout'?{childList:true,attributeFilter:['player-ui-state']}:{childList:true});
    }
    const events=['yt-navigate-finish','popstate','pageshow','resize','yt-page-data-updated'];
    if(enabled) for(const name of events) window.addEventListener(name,update,true);
    if(!root.isConnected) document.body.append(root);
    return ()=>{
      observer.disconnect();
      cancelAnimationFrame(frame);
      for(const name of events) window.removeEventListener(name,update,true);
    };
  },[enabled,nav,right,content,bar,revision]);
  useEffect(()=>{
    if(!enabled) return;
    const toggleGuide=e=>{
      if(innerWidth<1050 || !e.target.closest?.('ytmusic-app[is-guide-persistent] #guide-button')) return;
      e.preventDefault();
      e.stopPropagation();
      html.toggleAttribute('data-gm-guide');
    };
    document.addEventListener('click',toggleGuide,true);
    return ()=>{
      document.removeEventListener('click',toggleGuide,true);
      delete html.dataset.gmGuide;
    };
  },[enabled,path]);
  const home = enabled && path==='/';
  const library = path.startsWith('/library') || path.startsWith('/browse/FEmusic_library');
  const explore = path==='/explore';
  const charts = path==='/charts';
  const exploring=/^\/(explore|charts|new_releases|moods_and_genres|podcasts)(\/|$)/.test(path);
  const section=library || path==='/history'?2:exploring?1:home?0:3;
  useSectionMotion(path==='/watch'?null:content,route,section);
  const page = enabled && (library || explore || charts) && [...document.querySelectorAll('ytmusic-browse-response')].find(e=>e.offsetWidth);
  const sections=page && page.querySelector('ytmusic-section-list-renderer > #contents');
  const chartShelf=charts && sections && sections.querySelector(':scope > ytmusic-carousel-shelf-renderer');
  useLayoutEffect(()=>{
    if(!chartShelf) return;
    page.setAttribute('data-gm-charts','');
    chartShelf.setAttribute('data-gm-highlights','');
    return ()=>{
      page.removeAttribute('data-gm-charts');
      chartShelf.removeAttribute('data-gm-highlights');
    };
  },[page,chartShelf]);
  const shelves = home ? [...document.querySelectorAll('ytmusic-carousel-shelf-renderer')].filter(e=>e.offsetWidth || (e.hasAttribute('data-gm-featured') && e.parentElement.offsetWidth)) : [];
  const items = [];
  let source;
  // Prefer an album or mix rail so quick picks remain playable as a list.
  const albums=shelves.filter(shelf=>shelf.querySelector('ytmusic-two-row-item-renderer'));
  for(const shelf of [...albums,...shelves.filter(s=>!albums.includes(s))]){
    const cards = shelf.querySelectorAll('ytmusic-two-row-item-renderer,ytmusic-responsive-list-item-renderer');
    for(const card of cards){
      const label = card.querySelector('.title, #title');
      const link = label?.querySelector('a') || card.querySelector('a[href*="watch?"],a[href*="playlist?"],a[href*="/browse/"]');
      const title = text(label) || text(link) || link?.getAttribute('title');
      const image = card.querySelector('img[src^="https:"]')?.src;
      const play = card.querySelector('ytmusic-play-button-renderer');
      if (!title || !(link || play) || !image || items.some(i=>i.image===image)) continue;
      items.push({title,link,image:image.replace(/=w\d+-h\d+/, '=w544-h544'),
        play:play?.querySelector('button,[role=button]') || (!link && play)});
      if(items.length===10) break;
    }
    if(items.length>=5) {source=shelf; break}
    items.length=0;
  }
  useLayoutEffect(()=>{
    if(!enabled || !nav) navHost.remove();
    else if(navHost.parentNode!==nav) nav.append(navHost);
    if(!right) toggleHost.remove();
    else if(toggleHost.parentNode!==right) right.append(toggleHost);
    html.toggleAttribute('data-gm',enabled);
    html.toggleAttribute('data-gm-home',!!home);
    html.toggleAttribute('data-gm-library',enabled && library);
    const header=library && sections?.previousElementSibling;
    if(!sections || charts) landing.remove();
    else if(header?.id==='header' && header.querySelector('ytmusic-sort-filter-button-renderer')){
      if(landing.nextElementSibling!==header) header.before(landing);
    }else if(sections.firstElementChild!==landing) sections.prepend(landing);
    const first = shelves[0];
    if(!source) slot.remove();
    else if(slot.nextElementSibling!==first) first.before(slot);
    // Only label columns that the current Library actually supplies.
    const row=library && page && page.querySelector('ytmusic-shelf-renderer #contents > ytmusic-responsive-list-item-renderer');
    const album=row && row.querySelector('a[href*="browse/MPRE"],a[href*="album/"]');
    const time=row && row.querySelector('.fixed-columns .fixed-column,.fixed-columns yt-formatted-string');
    if(!row || !album?.offsetWidth || !time?.offsetWidth || row.offsetWidth<590) {
      columns.remove();
    } else {
      if(columns.nextElementSibling!==row) row.before(columns);
      const left=columns.getBoundingClientRect().left;
      for(const [name,node] of [['song',row.querySelector('.left-items img')||row],['album',album],['time',time]])
        columns.style.setProperty('--'+name,node.getBoundingClientRect().left-left+'px');
    }
  },[enabled,home,library,charts,source,shelves[0],sections,revision,nav,right,page]);

  const guide = enabled ? [...document.querySelectorAll('ytmusic-guide-entry-renderer[is-primary]')] : [];
  return <>
    <AnimatePresence>{enabled && loading && <motion.div role="progressbar" aria-label="Loading music" className="gm-loading"
      initial={{scaleX:reduce?1:.08}} animate={{scaleX:reduce?1:.9}} exit={{scaleX:1,opacity:0,transition:{duration:reduce?0:.18}}}
      transition={{duration:reduce?0:2.8,ease:'easeOut'}}/>}</AnimatePresence>
    {right && createPortal(<div className="gm gm-toggle">
      <button aria-label={enabled?'Use original YouTube Music':enableLabel} title={enabled?'Use original YouTube Music':enableLabel}
        aria-pressed={enabled} onClick={()=>chrome.storage.local.set({enabled:!enabled})}><Layers/></button>
    </div>,toggleHost)}
    {enabled && nav && createPortal(<nav className="gm gm-nav" aria-label="Music">
      {routes.map(([name,url],i)=>{
        const selected = section===i;
        const entry = guide.find(el=>el.querySelector('a')?.pathname===url || text(el)===name) || (guide.length===3 && guide[i]);
        return <a key={url} href={url} aria-current={selected?'page':undefined} onClick={e=>{
          if(!entry || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
          e.preventDefault();
          (entry.querySelector('#item') || entry).click();
        }}>{name}{selected && <motion.i layoutId="gm-tab" transition={{type:'spring',stiffness:440,damping:38}}/>}</a>
      })}
    </nav>,navHost)}
    {source && createPortal(<Carousel source={source} items={items} heading={source.querySelector('ytmusic-two-row-item-renderer')?'Made for you':'In rotation'}/>,slot)}
    {enabled && library && createPortal(<><span>Song</span><span>Album</span><span>Time</span></>,columns)}
    {sections && !charts && createPortal(explore?<Explore sections={sections}/>:<Library page={page} path={path}/>,landing)}
    {enabled && bar && <Player bar={bar} path={path} library={!!(library && sections && !page.querySelector('ytmusic-message-renderer'))}/>}
  </>
}

function render(enabled=true) {
  app.render(<MotionConfig reducedMotion="user"><Glass enabled={enabled}/></MotionConfig>);
}
let disposed=false;
const onStorage=(changes,area)=>{
  if(area==='local' && changes.enabled) render(changes.enabled.newValue);
};
chrome.storage.onChanged.addListener(onStorage);
chrome.storage.local.get({enabled:true}).then(({enabled})=>{if(!disposed) render(enabled)});
root.addEventListener('gm-dispose',()=>{
  disposed=true;
  if(chrome.runtime.id) chrome.storage.onChanged.removeListener(onStorage);
  app.unmount();
  for(const node of [root,navHost,toggleHost,slot,landing,columns]) node.remove();
  for(const attr of ['data-gm','data-gm-library','data-gm-home']) html.removeAttribute(attr);
},{once:true});
