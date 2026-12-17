import {useLayoutEffect, useRef, useState} from 'react';
import {ArrowRight, ChevronLeft, ChevronRight, Plus} from 'lucide-react';
import {motion, useReducedMotion} from 'motion/react';

const art = 'url("'+chrome.runtime.getURL('explore.png')+'")';
const labels = ['New releases','Charts','Moods & genres','Romance','Chill','Workout','Focus','Party','Sleep'];
const text = node => node?.textContent.trim().replace(/\s+/g,' ') || '';

// Animate the host surface without changing its transform or retaining inline styles.
export function useSectionMotion(node,key,position) {
  const previous=useRef(position);
  const reduce=useReducedMotion();
  useLayoutEffect(()=>{
    const direction=Math.sign(position-previous.current);
    previous.current=position;
    if(!node || reduce || position<0) return;
    const slide=node.animate([
      {opacity:.48,translate:direction?direction*16+'px 0':'0 8px'},
      {opacity:1,translate:'0 0'}
    ],{duration:240,easing:'cubic-bezier(.2,.78,.22,1)'});
    return ()=>slide.cancel();
  },[node,key,position,reduce]);
}

function Tile({index,button,images}) {
  return <button className="gm-tile" onClick={()=>button.click()}
    style={{'--photo':art,'--x':(index%3)*50+'%','--y':Math.floor(index/3)*50+'%',
      '--cover':images?.length ? 'url('+JSON.stringify(images[0])+')' : undefined}}>
    {images?.map(src=><img key={src} src={src} alt="" draggable={false}
      onLoad={e=>e.currentTarget.toggleAttribute('data-ready',true)}
      onError={e=>e.currentTarget.removeAttribute('data-ready')}/>)}
    {labels[index]}{index<3 && <ArrowRight/>}
  </button>
}

export function Explore({sections}) {
  const [rotation]=useState(Math.random);
  const grid=sections.querySelector(':scope > ytmusic-grid-renderer');
  const buttons=[...sections.querySelectorAll('ytmusic-navigation-button-renderer button')];
  const featured=labels.map(label=>buttons.find(el=>text(el).toLowerCase().replace(' and ',' & ')===label.toLowerCase()));
  const categories=featured.slice(0,3);
  const extras=buttons.filter(el=>grid?.contains(el) && !categories.includes(el));
  const complete=grid && categories.every(el=>el && grid.contains(el));
  const shelves=[...sections.querySelectorAll(':scope > ytmusic-carousel-shelf-renderer')];
  const trending=shelves.find(el=>
    /^trending\b/i.test(text(el.querySelector('.title'))) || el.querySelector('ytmusic-custom-index-column-renderer'));
  const releases=shelves.find(el=>el.querySelector('a[href*="/new_releases/albums"]') ||
    /^new (albums|releases)/i.test(text(el.querySelector('.title'))));
  // Reuse native thumbnails. Rotate once per visit, never on playback or resize.
  const [albums,videos]=[releases,trending].map(shelf=>{
    const photos=shelf?.querySelectorAll('ytmusic-thumbnail-renderer img[src^="https:"]') || [];
    const urls=[...new Set(Array.from(photos,img=>img.src))].slice(0,6);
    const start=Math.floor(rotation*urls.length);
    return urls.slice(start).concat(urls.slice(0,start));
  });
  const artwork=[albums.slice(0,2),videos.slice(0,2),albums.slice(2,4)];
  useLayoutEffect(()=>{
    if(complete) grid.setAttribute('data-gm-categories','');
    trending?.setAttribute('data-gm-trending','');
    return ()=>{
      grid?.removeAttribute('data-gm-categories');
      trending?.removeAttribute('data-gm-trending');
    };
  },[grid,complete,trending]);
  const moods=featured.slice(3);
  return <>
    <div className="gm gm-explore">
      <div className="gm-heading"><h2>Explore</h2>
        {complete && extras.map((el,i)=><button key={i} onClick={()=>el.click()}>{text(el)} <ChevronRight/></button>)}
      </div>
      {complete && <div className="gm-categories">
        {categories.map((button,index)=><Tile key={index} button={button} index={index} images={artwork[index]}/>)}
      </div>}
    </div>
    {moods.some(Boolean) && <section className="gm gm-moods">
      <h2>Explore by mood</h2>
      <div>{moods.map((button,i)=>button && <Tile key={i} button={button} index={i+3}/>)}</div>
    </section>}
  </>
}

export function Library({page,path}) {
  const [all,setAll]=useState(false);
  const rail=useRef(null);
  const reduce=useReducedMotion();
  const message=page.querySelector('ytmusic-message-renderer, ytmusic-background-promo-renderer');
  const chips=[...page.querySelectorAll('ytmusic-chip-cloud-chip-renderer,yt-chip-cloud-chip-renderer')];
  // The signed-in Library marks both the clear icon and the active label on nested anchors.
  const active=chips.filter(el=>el.matches('[selected],[aria-selected=true],[aria-pressed=true],:has([aria-selected=true],[aria-pressed=true])'));
  const selected=active.find(el=>text(el));
  const clear=selected && active.find(el=>!text(el));
  const filtered=selected && !/^(all|library)$/i.test(text(selected));
  const recent=[...page.querySelectorAll('ytmusic-carousel-shelf-renderer')].find(s=>/recently played|listen again|history/i.test(text(s.querySelector('.title'))));
  const list=page.querySelector('ytmusic-shelf-renderer,ytmusic-grid-renderer,ytmusic-library-shelf-renderer');
  const source=recent || list;
  const create=[...page.querySelectorAll('ytmusic-two-row-item-renderer,button'),...document.querySelectorAll('ytmusic-guide-renderer button')]
    .find(el=>!el.closest('.gm') && /^(new|create) playlist$/i.test(el.getAttribute('aria-label') || text(el)));
  const entries=[];
  if(recent && list && !recent.querySelector('ytmusic-menu-renderer,ytmusic-play-button-renderer') && !all && !filtered && !message){
    for(const card of source.querySelectorAll('ytmusic-two-row-item-renderer,ytmusic-responsive-list-item-renderer')){
      const label=card.querySelector('.title,#title');
      const link=label?.querySelector('a') || card.querySelector('a[href]');
      const image=card.querySelector('img[src^="https:"]')?.src;
      if(!link || !text(label) || !image || card===create) continue;
      entries.push({name:text(label),link,image:image.replace(/=w\d+-h\d+/,'=w400-h400')});
      if(entries.length===16) break;
    }
  }
  useSectionMotion(list,text(selected),all?chips.length+1:chips.indexOf(selected)+1);
  const overview=!all && !filtered && !message && !!source;
  const cloud=chips[0]?.closest('ytmusic-chip-cloud-renderer,yt-chip-cloud-renderer');
  const mirror=(overview || filtered) && cloud && chips.every(chip=>cloud.contains(chip) && (chip===clear || text(chip)));
  const nativeTitle=text(list?.querySelector('ytmusic-shelf-header-renderer .title, #header .title'));
  const sort=text(page.querySelector('ytmusic-sort-filter-button-renderer'));
  useLayoutEffect(()=>{
    if(message) message.style.setProperty('--gm-library-photo',art);
    if(mirror) cloud.setAttribute('data-gm-tabs','');
    if(overview && list && recent && entries.length) recent.setAttribute('data-gm-recent','');
    if(overview && nativeTitle && !recent?.querySelector('ytmusic-menu-renderer,ytmusic-play-button-renderer')) list.setAttribute('data-gm-overview','');
    return ()=>{
      message?.style.removeProperty('--gm-library-photo');
      list?.removeAttribute('data-gm-overview');
      cloud?.removeAttribute('data-gm-tabs');
      recent?.removeAttribute('data-gm-recent');
    };
  },[cloud,mirror,overview,list,recent,entries.length,message,nativeTitle]);
  useLayoutEffect(()=>{setAll(false)},[path]);
  return <div className="gm gm-library">
    <div className="gm-heading"><h2>Library</h2>
      {create && <button onClick={()=>create.click()}><Plus/>New playlist</button>}
    </div>
    {((!message && source) || filtered) && <div className="gm-filters">
      <button aria-pressed={overview} onClick={()=>{
        const reset=clear || selected;
        if(filtered) (reset.querySelector('button,a') || reset).click();
        setAll(false);
      }}>Overview</button>
      {mirror && chips.filter(el=>el!==clear).map((el,i)=><button key={i} aria-pressed={active.includes(el)} onClick={()=>{
        if(el===selected && source) (list || source).scrollIntoView({block:'center'});
        else (el.querySelector('button,a') || el).click();
      }}>{text(el)}</button>)}
      {all && !filtered && <button aria-pressed="true" onClick={()=>(list || source).scrollIntoView({block:'center'})}>All items</button>}
    </div>}
    {overview && entries.length>0 && <>
      <div className="gm-heading gm-subhead"><h3>Recently played</h3>
        {entries.length>2 && <div className="gm-paging" data-short={entries.length<=4?'':undefined}>
          {[-1,1].map(dir=><button key={dir} aria-label={dir<0?'Previous covers':'Next covers'}
            onClick={()=>rail.current.scrollBy({left:dir*rail.current.clientWidth,behavior:reduce?'instant':'smooth'})}>
            {dir<0?<ChevronLeft/>:<ChevronRight/>}
          </button>)}
        </div>}
      </div>
      <motion.div className="gm-library-rail" ref={rail} initial={{opacity:0,y:reduce?0:8}} animate={{opacity:1,y:0}}>
        {entries.map(({name,image,link},i)=><button key={i} title={name} onClick={()=>link.click()}>
          <img src={image} alt=""/><span>{name}</span>
        </button>)}
      </motion.div>
    </>}
    {overview && list && (!recent || entries.length>0) && <div className="gm-heading gm-subhead">
      <h3>{nativeTitle || (/recently added/i.test(sort)?'Recently added':'Saved music')}</h3>
      <button onClick={()=>setAll(true)}>View all <ChevronRight/></button>
    </div>}
  </div>
}
