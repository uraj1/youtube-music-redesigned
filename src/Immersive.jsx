import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {Disc3, ChevronRight, X} from 'lucide-react';
import {AnimatePresence,motion,useIsPresent,useReducedMotion,useSpring} from 'motion/react';

function Visualizer({media}){
  const canvas=useRef(null);
  const present=useIsPresent();
  useEffect(()=>{
    if(!present || !media.captureStream) return;
    const node=canvas.current;
    const ctx=node.getContext('2d');
    if(!ctx) return;
    const reduce=matchMedia('(prefers-reduced-motion: reduce)');
    const {width,height}=node;
    const color=ctx.createLinearGradient(0,0,width,0);
    color.addColorStop(0,'#ff536600');
    color.addColorStop(.28,'#ff718b');
    color.addColorStop(.48,'#ffcfac');
    color.addColorStop(.65,'#ff566e');
    color.addColorStop(1,'#f998bf');
    ctx.strokeStyle=color;
    let audio,stream,frame,last=0;
    const stop=()=>{
      cancelAnimationFrame(frame);
      node.removeAttribute('data-live');
      stream?.getTracks().forEach(track=>track.stop());
      stream=null;
      audio?.close();
      audio=null;
    };
    const sync=()=>{
      if(document.hidden || reduce.matches || media.paused || media.ended || media.seeking ||
        media.readyState<3 || media.mediaKeys || media.muted || !media.volume) return stop();
      if(audio) return;
      // Only analyse a copy. Connecting the original element to Web Audio
      // would permanently reroute YouTube's output, even after Glass closes.
      try{
        stream=media.captureStream();
        stream.getVideoTracks().forEach(track=>track.stop());
        const track=stream.getAudioTracks()[0];
        if(!track) return stop();
        track.onended=stop;
        audio=new AudioContext();
        const analyser=audio.createAnalyser();
        analyser.fftSize=2048;
        analyser.smoothingTimeConstant=.62;
        analyser.maxDecibels=-15;
        audio.createMediaStreamSource(stream).connect(analyser);
        const bins=new Uint8Array(analyser.frequencyBinCount);
        const low=Math.ceil(170*analyser.fftSize/audio.sampleRate);
        const high=Math.ceil(3200*analyser.fftSize/audio.sampleRate);
        let bass=0,voice=0,air=0,phase=0;
        const draw=now=>{
          frame=requestAnimationFrame(draw);
          if(now-last<30) return;
          last=now;
          analyser.getByteFrequencyData(bins);
          let kick=0,mid=0,top=0;
          for(let i=1;i<bins.length;i++){
            if(i<low) kick=Math.max(kick,bins[i]);
            else if(i<high) mid=Math.max(mid,bins[i]);
            else top=Math.max(top,bins[i]);
          }
          // Fast attack, slower release. Silence leaves no decorative loop.
          bass=Math.max((kick/255)**3,bass*.83);
          voice=voice*.6+.4*(mid/255)**2;
          air=air*.7+.3*(top/255)**2;
          const level=Math.max(bass,voice,air);
          node.toggleAttribute('data-live',level>.015);
          if(level<=.015) return;
          phase+=.06*level;
          ctx.clearRect(0,0,width,height);
          for(let line=0;line<18;line++){
            const t=line/17;
            ctx.beginPath();
            ctx.globalAlpha=(line===0 ? .86 : .32-.24*t)*Math.min(1,level*3);
            ctx.lineWidth=line===0?1.8:1;
            for(let x=0;x<=width;x+=8){
              const u=x/width;
              const swell=Math.sin(u*10+phase+t*1.7)*(.085+.13*bass);
              const overtone=Math.sin(u*19-phase*1.5-t)*(.035+.055*voice);
              const ripple=Math.cos(u*36+phase+t*3)*.025*air;
              ctx.lineTo(x,height*(.57+t*.11+swell+overtone+ripple));
            }
            ctx.stroke();
          }
        };
        frame=requestAnimationFrame(draw);
      }catch{stop()}
    };
    const abort=new AbortController();
    const options={signal:abort.signal};
    for(const name of ['playing','pause','ended','seeking','seeked','waiting','emptied','volumechange','encrypted'])
      media.addEventListener(name,sync,options);
    document.addEventListener('visibilitychange',sync,options);
    reduce.addEventListener('change',sync,options);
    sync();
    return ()=>{abort.abort();stop()};
  },[media,present]);
  return <canvas className="gm-visualizer" ref={canvas} width="1440" height="400" aria-hidden="true"/>;
}

export function Artwork({media,cover,thumbnail,poster,next,title}){
  const [image,setImage]=useState(null);
  const reduce=useReducedMotion();
  const x=useSpring(0,{stiffness:65,damping:18});
  const y=useSpring(0,{stiffness:65,damping:18});
  useEffect(()=>{
    if(reduce){x.jump(0);y.jump(0);return}
    const follow=e=>{
      if(e.pointerType!=='mouse') return;
      x.set((e.clientX/innerWidth-.5)*18);
      y.set((e.clientY/innerHeight-.5)*14);
    };
    window.addEventListener('pointermove',follow,{passive:true});
    return ()=>window.removeEventListener('pointermove',follow);
  },[reduce,x,y]);
  useEffect(()=>{
    let stale=false;
    const decode=async()=>{
      const choices=[];
      for(const src of new Set([cover,thumbnail,poster])){
        if(!src || stale) continue;
        const img=new Image();
        img.src=src;
        try{await img.decode()}catch{continue}
        const w=img.naturalWidth,h=img.naturalHeight;
        const wide=w>=1280 && h>=720 && w/h>=1.45 && w/h<=2.3;
        choices.push({src,w,h,wide});
        if(wide) break;
      }
      choices.sort((a,b)=>Number(b.wide)-Number(a.wide) || Math.min(b.w,b.h)-Math.min(a.w,a.h));
      if(!stale) setImage(choices[0]||null);
    };
    decode();
    return ()=>{stale=true};
  },[cover,thumbnail,poster]);
  useEffect(()=>{
    if(!next) return;
    const img=new Image();
    img.src=next;
    img.decode().catch(()=>{});
  },[next]);
  return <AnimatePresence initial={false}>
    {image?<motion.div className="gm-composition" key={image.src} initial={{opacity:0}} animate={{opacity:1}}
      exit={{opacity:0}} transition={{duration:reduce?0:.44}}>
      <img className="gm-ambient" alt="" src={image.src}/>
      {!image.wide && <Visualizer media={media}/>}
      <motion.img className={image.wide?'gm-wide':'gm-art'} alt={title} src={image.src}
        initial={{scale:reduce?1:1.065}} animate={{scale:image.wide&&!reduce?1.025:1}}
        transition={{duration:reduce?0:1.2,ease:[.2,.78,.22,1]}}
        style={{x,y,'--natural':image.w+'px','--height':image.h+'px'}}/>
      {image.wide && <Visualizer media={media}/>}
    </motion.div>:<div className="gm-art gm-record" key="empty"><Disc3/></div>}
  </AnimatePresence>
}

export function useChromeVisibility(panel,full,media,drawer){
  useLayoutEffect(()=>{
    const node=panel.current;
    if(!full || !node) return;
    const abort=new AbortController();
    let timer,orbTimer,down=false,playing=!media.paused && media.readyState>=3;
    const reveal=event=>{
      clearTimeout(timer);
      clearTimeout(orbTimer);
      node.removeAttribute('data-idle');
      node.removeAttribute('data-orb-idle');
      if(event?.type==='pointerdown') down=true;
      if(event?.type==='pointerup'||event?.type==='pointercancel') down=false;
      if(event?.type==='playing' || (event?.type==='seeked' && media.readyState>=3)) playing=true;
      if(['pause','waiting','ended','emptied'].includes(event?.type)) playing=false;
      if(!event || event.target===media) node.toggleAttribute('data-paused',media.paused);
      if(!playing || down || media.paused || media.seeking) return;
      orbTimer=setTimeout(()=>{
        if(!media.paused && !node.querySelector('.gm-orb:focus-visible')) node.setAttribute('data-orb-idle','');
      },1000);
      if(drawer) return;
      timer=setTimeout(()=>{
        if(!media.paused && !media.seeking && !node.querySelector('button:hover,input:hover,button:focus-visible,input:focus-visible,[aria-expanded=true]'))
          node.setAttribute('data-idle','');
      },5000);
    };
    const options={signal:abort.signal,capture:true,passive:true};
    for(const name of ['pointermove','pointerdown','pointerup','pointercancel','pointerout','touchstart','keydown','focusin','focusout','fullscreenchange'])
      document.addEventListener(name,reveal,options);
    for(const name of ['playing','waiting','pause','ended','seeking','seeked','emptied','volumechange'])
      media.addEventListener(name,reveal,options);
    reveal();
    return ()=>{
      abort.abort();
      clearTimeout(timer);
      clearTimeout(orbTimer);
      node.removeAttribute('data-orb-idle');
      node.removeAttribute('data-idle');
    };
  },[panel,full,media,drawer]);
}

export function Drawer({name,queue,tabs,onClose,openTab}){
  const lyrics=name==='Lyrics';
  const present=useIsPresent();
  const [manual,setManual]=useState(false);
  const body=useRef(null);
  const current=useRef(null);
  const reduce=useReducedMotion();
  const sheet=lyrics && document.querySelector('ytmusic-player-page ytmusic-description-shelf-renderer:not([hidden])');
  const words=sheet && (sheet.querySelector('.description')||sheet).textContent.trim();
  const lines=sheet?[...sheet.querySelectorAll('[data-lyric-line],ytmusic-lyric-line-renderer')]:[];
  const active=lines.findIndex(line=>line.matches('[active],[aria-current=true],[selected]'));
  const selected=queue.findIndex(row=>row.hasAttribute('selected'));
  useLayoutEffect(()=>{
    if(present) body.current.focus({preventScroll:true});
  },[present]);
  useEffect(()=>{
    if(!manual) current.current?.scrollIntoView({block:'center',behavior:reduce?'instant':'smooth'});
  },[active,selected,manual,reduce,lines.length]);
  return <motion.aside inert={!present} className="gm-drawer gm-glass" aria-label={name}
    initial={{opacity:0,x:reduce?0:24}} animate={{opacity:1,x:0}} exit={{opacity:0,x:reduce?0:16,transition:{duration:reduce?0:.15}}}
    transition={{duration:reduce?0:.24,ease:[.2,.78,.22,1]}}>
    <div className="gm-heading"><h3>{name}</h3><button aria-label="Close drawer" onClick={onClose}><X/></button></div>
    <div ref={body} tabIndex={0} className={lyrics?'gm-scroll gm-lyrics':'gm-scroll'} onWheel={()=>setManual(true)} onPointerDown={()=>setManual(true)}
      onKeyDown={e=>{if(['PageDown','PageUp','ArrowUp','ArrowDown','Home','End'].includes(e.key))setManual(true)}}>
      {lyrics ? (lines.length?lines.map((line,i)=><p key={i} aria-current={i===active} ref={i===active?current:null}>{line.textContent.trim()}</p>):
        words?words.split(/\n\s*\n/).map((verse,i)=><p key={i} dir="auto">{verse}</p>):
        <p role="status">Open lyrics in YouTube Music to check availability.</p>):
        queue.map((row,i)=>{
          const title=row.querySelector('.song-title')?.textContent.trim();
          const art=row.querySelector('img')?.src;
          return title && <button key={i} aria-current={selected===i} ref={selected===i?current:null}
            onClick={()=>{setManual(false);if(selected!==i)(row.querySelector('ytmusic-play-button-renderer #button, .song-info')||row).click()}}>
            {art && <img alt="" loading="lazy" src={art}/>}
            <span>{title}<small>{row.querySelector('.byline')?.textContent.trim()}</small></span>
          </button>
        })}
    </div>
    <div className="gm-actions">
      {manual && active>=0 && <button onClick={()=>setManual(false)}>Current lyric</button>}
      {tabs[lyrics?1:0] && <button onClick={()=>openTab(lyrics?1:0)}>{lyrics?'Native lyrics':'Edit queue'}<ChevronRight/></button>}
      {!lyrics && tabs[3] && <button onClick={()=>openTab(3)}>Related</button>}
    </div>
  </motion.aside>
}
