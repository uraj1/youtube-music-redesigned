// Adapted from DavidHDev/react-bits, Components/Carousel (see REACT-BITS-LICENSE.md).
// Keep its circular offsets and tilt poses. Chrome interpolates each move.
import {useLayoutEffect, useRef, useState} from 'react';
import {AnimatePresence,motion,useReducedMotion} from 'motion/react';
import {ChevronLeft, ChevronRight, GalleryHorizontalEnd, LayoutGrid, List, Play} from 'lucide-react';


const wrap = (value, count) => ((value % count) + count) % count;
const nearest = (offset, count) => wrap(offset + count / 2, count) - count / 2;


export default function Carousel({items, heading, source}) {
  const count = items.length;
  const [index, setIndex] = useState(0);
  const [grid, setGrid] = useState(false);
  const [original,setOriginal] = useState(false);
  const stage = useRef(null);
  const start = useRef(null);

  const active = wrap(index, count);
  const reduce=useReducedMotion();

  useLayoutEffect(() => {
    source.toggleAttribute('data-gm-featured',!original);
    if(original) source.scrollIntoView({block:'nearest'});
    return ()=>source.removeAttribute('data-gm-featured');
  },[source,original]);
  useLayoutEffect(()=>{
    if(!grid && stage.current?.contains(document.activeElement))
      stage.current.querySelector('[tabindex="0"]')?.focus({preventScroll:true});
  },[active,grid]);

  return <section className="gm-feature gm" aria-label={heading}>
    {!original && <img className="gm-glow" alt="" src={items[active].image}/>}

    <div className="gm-heading"><h2>{heading}</h2>
      <div className="gm-switch">
        <motion.i className="gm-selection" initial={false}
          animate={{transform:'translateX('+(original?0:grid?100:200)+'%)'}}
          transition={{duration:reduce?0:.24,ease:[.2,.78,.22,1]}}/>
        {['Original shelf and menus','Grid view','Cover view'].map((label,i)=>{
          const Icon=[List,LayoutGrid,GalleryHorizontalEnd][i];
          const selected=i===(original?0:grid?1:2);
          return <button key={label} aria-label={label} title={label} aria-pressed={selected}
            onClick={()=>{setOriginal(i===0);if(i) setGrid(i===1)}}>
            <Icon/>
          </button>
        })}
      </div>
    </div>
    <AnimatePresence mode="wait" initial={false}>
    {!original && <motion.div className="gm-deck" key={String(grid)}
      initial={{opacity:0,y:reduce?0:8}} animate={{opacity:1,y:0}}
      exit={{opacity:0,y:reduce?0:-6,transition:{duration:reduce?0:.12}}}
      transition={{duration:reduce?0:.24,ease:[.2,.78,.22,1]}} onKeyDown={e=>{
      if (!grid && ['ArrowLeft','ArrowRight'].includes(e.key)) {
        e.preventDefault();
        e.stopPropagation();
        setIndex(index+(e.key==='ArrowLeft'?-1:1));
      }
    }}>
      {!grid && <button className="gm-arrow" aria-label="Previous cover" onClick={()=>setIndex(index-1)}><ChevronLeft/></button>}
      <div ref={stage} className={grid?'gm-grid':'gm-stage'}
        onPointerCancel={()=>{start.current=null}}
        onPointerDown={e=>{start.current=e.clientX}}
        onWheel={e=>{
          const delta=e.deltaX || (e.shiftKey && e.deltaY);
          if(grid || !delta) return;
          const last=Number(e.currentTarget.dataset.wheel || 0);
          if(!last || e.timeStamp-last>220) {
            e.currentTarget.dataset.wheel=e.timeStamp;
            setIndex(n=>n+Math.sign(delta));
          }
        }}
        onPointerUp={e=>{
          if (!grid && start.current!=null && Math.abs(e.clientX-start.current)>40) {
            setIndex(index+(e.clientX<start.current?1:-1));
            start.current=null;
          }
        }}>
        {items.map(({image, title, link, play}, i)=>{
          const focused = grid || i===active;
          const offset=nearest(i-active,count);
          // Depth 3 keeps offstage covers out of layout without invalidating the native feed.
          const depth=Math.min(Math.abs(offset),3);
          return <button key={image} data-depth={depth} data-right={offset>0?'':undefined} className="gm-cover" tabIndex={focused?0:-1}
            title={title} onClick={e=>{
              if (e.detail && start.current===null) return;
              if (focused) (play || link).click();
              else setIndex(i);
            }}>
            <img src={image} draggable="false" alt=""/>
            <span>{title.replace(/\s+[\[(](?:from |feat\.|film version).*$/i,'')}</span><i><Play fill="currentColor"/></i>
          </button>
        })}
      </div>
      {!grid && <button className="gm-arrow" aria-label="Next cover" onClick={()=>setIndex(index+1)}><ChevronRight/></button>}
    </motion.div>}
    </AnimatePresence>
  </section>
}
