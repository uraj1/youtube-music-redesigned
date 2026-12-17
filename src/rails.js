import {useLayoutEffect,useRef} from 'react';

const selector='ytmusic-carousel #items, #chips.scroller, .gm-filters, .gm-categories, .gm-library-rail';

export function useRails(content,revision) {
  const measure=useRef(null);
  useLayoutEffect(()=>{
    if(!content) return;
    const controller=new AbortController();
    const options={signal:controller.signal};
    let frame,drag,block;
    const pending=new Set(), rails=new Set();
    const update=node=>{
      pending.add(node);
      frame ||= requestAnimationFrame(()=>{
        frame=0;
        const sizes=[...pending].map(el=>[el,el.scrollLeft,el.scrollWidth-el.clientWidth]);
        pending.clear();
        for(const [el,x,max] of sizes){
          const edges=(x>1?'l':'')+(x<max-1?'r':'');
          if(el.dataset.gmEdges!==edges) el.dataset.gmEdges=edges;
        }
      });
    };
    const resize=new ResizeObserver(entries=>entries.forEach(e=>update(e.target)));
    measure.current=()=>{
      for(const node of rails) if(!content.contains(node)){
        resize.unobserve(node);
        delete node.dataset.gmEdges;
        rails.delete(node);
      }
      for(const node of content.querySelectorAll(selector)){
        if(!rails.has(node)){
          rails.add(node);
          resize.observe(node);
        }
        update(node);
      }
    };
    content.addEventListener('scroll',e=>{if(rails.has(e.target)) update(e.target)},{...options,capture:true});
    content.addEventListener('keydown',e=>{
      const rail=e.target.closest(selector);
      if(!rail?.dataset.gmEdges || e.altKey || e.metaKey || e.ctrlKey || !['ArrowLeft','ArrowRight'].includes(e.key)) return;
      const dir=e.key==='ArrowLeft'?-1:1;
      const items=[...rail.querySelectorAll('button:not(:disabled),a[href],[tabindex="0"]')].filter(el=>el.offsetWidth);
      const next=items[items.indexOf(e.target)+dir];
      if(!next) return;
      e.preventDefault();
      e.stopPropagation();
      next.focus({preventScroll:true});
      next.scrollIntoView({inline:'nearest',block:'nearest'});
    },options);
    content.addEventListener('wheel',e=>{
      if(!e.shiftKey || e.deltaX || e.ctrlKey || !e.deltaY) return;
      const node=e.target.closest(selector);
      if(!node?.dataset.gmEdges?.includes(e.deltaY>0?'r':'l')) return;
      e.preventDefault();
      node.scrollLeft+=e.deltaY*(e.deltaMode?32:1);
    },{...options,passive:false});
    content.addEventListener('pointerdown',e=>{
      block=null;
      const node=e.target.closest(selector);
      if(!node?.dataset.gmEdges || e.pointerType!=='mouse' || e.button!==0) return;
      drag={node,x:e.clientX,time:e.timeStamp,id:e.pointerId};
    },options);
    content.addEventListener('dragstart',e=>{if(drag)e.preventDefault()},options);
    content.addEventListener('pointermove',e=>{
      if(!drag || drag.id!==e.pointerId || !e.buttons) return;
      const dx=drag.x-e.clientX;
      if(!block && Math.abs(dx)<6) return;
      const {node}=drag;
      if(!block){
        block=node;
        node.setPointerCapture(e.pointerId);
        node.dataset.gmDrag='';
      }
      node.scrollLeft+=dx;
      drag.speed=dx/Math.max(8,e.timeStamp-drag.time);
      drag.x=e.clientX;
      drag.time=e.timeStamp;
    },options);
    const release=e=>{
      if(drag && block){
        delete block.dataset.gmDrag;
        if(e.type==='pointerup' && e.timeStamp-drag.time<80 && !matchMedia('(prefers-reduced-motion: reduce)').matches)
          block.scrollBy({left:Math.max(-300,Math.min(300,drag.speed*125)),behavior:'smooth'});
      }
      drag=null;
    };
    for(const type of ['pointerup','pointercancel','lostpointercapture']) window.addEventListener(type,release,options);
    content.addEventListener('click',e=>{
      if(block && e.detail && block.contains(e.target)){
        e.preventDefault();
        e.stopImmediatePropagation();
      }
      block=null;
    },{...options,capture:true});
    return ()=>{
      controller.abort();
      resize.disconnect();
      cancelAnimationFrame(frame);
      measure.current=null;
      for(const node of rails){
        delete node.dataset.gmEdges;
        delete node.dataset.gmDrag;
      }
    };
  },[content]);
  useLayoutEffect(()=>measure.current?.(),[content,revision]);
}
