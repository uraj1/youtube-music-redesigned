import {memo,useEffect, useLayoutEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {AnimatePresence, motion, useReducedMotion} from 'motion/react';
import {ChevronDown, ChevronUp, ChevronRight, ListMusic, Maximize, Minimize, MoreHorizontal,
  Pause, Play, PanelRight, Repeat, Repeat1, Disc3, ThumbsDown, Shuffle, SkipBack, SkipForward, ThumbsUp, Volume2, VolumeX, Captions} from 'lucide-react';

import {useSectionMotion} from './Browse';
import {Artwork,Drawer,useChromeVisibility} from './Immersive';

const value = node => node?.textContent.trim() || '';
const noLyrics='Lyrics are unavailable for this song';
const clock = t => Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
const transition = {type:'spring',stiffness:325,damping:32};
const playSelector='#play-pause-button button,ytmusic-wiz-player-controls button:is([aria-label="Play"],[aria-label="Pause"])';
const pageSelector='.toggle-player-page-button button,.ytmusicTrackInfoThumbnailWrapper';

function Action({name, icon:Icon, onClick, children, ...props}) {
  return <button type="button" title={name} aria-label={name} onClick={onClick} {...props}>
    <Icon key={name}/>{children}
  </button>;
}

function Timeline({media}) {
  const [time,setTime] = useState(media.currentTime);
  useEffect(()=>{
    const update = ()=>setTime(media.currentTime);
    update();
    const events=['timeupdate','seeked','loadedmetadata','emptied'];
    events.forEach(name=>media.addEventListener(name,update));
    return ()=>events.forEach(name=>media.removeEventListener(name,update));
  },[media]);
  const duration = media.duration;
  if (!Number.isFinite(duration) || !duration) return null;
  return <div className="gm-time">{clock(time)}
    <input aria-label="Seek" type="range" min={0} max={duration} step=".1" value={time}
      style={{'--fill':100*time/duration+'%'}} aria-valuetext={clock(time)}
      onChange={e=>{media.currentTime=e.target.valueAsNumber;setTime(media.currentTime)}}/>
    {clock(duration)}
  </div>;
}

function Transport({media,bar,full,close,showDrawer,drawer,tabs,queue,menu}) {
  const [,update]=useState(0);
  useEffect(()=>{
    const sync=()=>update(n=>n+1);
    const events=['play','pause','volumechange','durationchange','loadedmetadata','emptied'];
    events.forEach(event=>media.addEventListener(event,sync));
    return ()=>events.forEach(event=>media.removeEventListener(event,sync));
  },[media]);
  const play=<Action className={full?'gm-orb':'gm-play'} name={media.paused?'Play':'Pause'}
    icon={media.paused?Play:Pause} onClick={()=>bar.querySelector(playSelector)?.click()}/>;
  const action=(selector,icon,label)=>{
    const button=bar.querySelector(selector+' button,ytmusic-wiz-player-controls button[aria-label^="'+label+'"]');
    if(!button || button.closest('[hidden]')) return null;
    const name=button.ariaLabel || label;
    return <Action icon={/repeat (one|1)/i.test(name)?Repeat1:icon} name={name}
      aria-pressed={button.ariaPressed ?? (selector==='.repeat' && /repeat (all|one|off)/i.test(name)?! /off/i.test(name):undefined)}
      disabled={button.disabled || button.ariaDisabled==='true'} onClick={()=>button.click()}/>;
  };
  const volume=media.muted?0:media.volume;
  return <>
    {full && play}
    {!full && <Timeline media={media}/>}
    <div className={'gm-transports'+(full?' gm-rail gm-glass':'')}>
      {action('.shuffle',Shuffle,'Shuffle')}
      {action('.previous-button',SkipBack,'Previous')}
      {full?<Timeline media={media}/>:play}
      {action('.next-button',SkipForward,'Next')}
      {action('.repeat',Repeat,'Repeat')}
      <div className="gm-volume">
        <Action icon={volume?Volume2:VolumeX} name={volume?'Mute':'Unmute'} onClick={()=>{
          const native=bar.querySelector('.volume button,.ytMusicMiniPlayerMuteButton button');
          if(native) native.click();
          else media.muted=!media.muted;
        }}/>
        <input aria-label="Volume" type="range" min="0" max="1" step=".01" value={volume}
          aria-valuetext={Math.round(volume*100)+'%'} style={{'--fill':volume*100+'%'}}
          onChange={e=>{media.muted=false;media.volume=e.target.valueAsNumber}}/>
      </div>
      {full?<>
        <Action icon={Captions} name="Lyrics" aria-expanded={drawer==='Lyrics'} aria-disabled={!tabs[1]}
          aria-description={!tabs[1]?noLyrics:undefined} title={tabs[1]?'Lyrics':undefined}
          onClick={tabs[1]?()=>showDrawer('Lyrics'):undefined}>Lyrics</Action>
        {(tabs[0] || queue.length>0) && <Action icon={ListMusic} name="Up next" aria-expanded={drawer==='Up next'} onClick={()=>showDrawer('Up next')}>Up next</Action>}
      </>:menu && <Action icon={MoreHorizontal} name="More options" onClick={()=>close(menu)}/>}
    </div>
  </>
}

export default memo(function Player({bar,path,library}) {
  const [mode,setMode]=useState('dock');
  const [drawer,setDrawer]=useState(null);
  const [,refresh]=useState(0);
  const reduce=useReducedMotion();
  const trigger=useRef(null);
  const side=useRef(null);
  const cinema=useRef(null);
  const panel=mode==='panel'?side:cinema;
  const ownsScreen=useRef(false);
  const minimized=useRef(false);
  const autoPanel=useRef(false);
  const nativeAction=useRef(null);
  const [pendingTab,setPendingTab]=useState(null);
  const [host]=useState(()=>document.createElement('div'));
  const layout=document.querySelector('ytmusic-app-layout');
  const page=document.querySelector('ytmusic-player-page');
  const player=document.querySelector('ytmusic-player');
  const media=player?.querySelector('video');
  const movie=media?.closest('.html5-video-player');
  const full=mode==='immersive';
  const fullscreen=document.fullscreenElement===document.documentElement;
  const watch=layout?.getAttribute('player-ui-state')==='PLAYER_PAGE_OPEN';
  const title=value(bar.querySelector('.title,.ytmusicTrackInfoTitle'));
  const byline=value(bar.querySelector('.subtitle,.ytmusicTrackInfoBylineItem')).split(' • ')[0];
  const cover=player?.querySelector('#song-image img')?.src;
  const thumbnail=bar.querySelector('img.image,ytmusic-track-info img')?.src;
  const ad=!!movie?.matches('.ad-showing,.ad-interrupting') || !!player?.querySelector('.ad-showing,.ad-interrupting');
  const video=player?.getAttribute('playback-mode')==='OMV_PREFERRED';
  const available=!!(title && media && !media.error && !ad && !video && !bar.hidden && bar.querySelector(playSelector) &&
    (mode!=='dock' || (media.readyState && !media.ended)));
  const nativeTabs=[...(page?.querySelectorAll('tp-yt-paper-tab')||[])];
  const tabs=nativeTabs.map(t=>t.matches('[disabled],[hidden],[aria-disabled=true]')?null:t);
  const disabledLyrics=tabs[1]?null:nativeTabs[1];
  useLayoutEffect(()=>{
    if(!tabs[1] && drawer==='Lyrics') setDrawer(null);
  },[tabs[1],drawer]);
  useLayoutEffect(()=>{
    if(!disabledLyrics) return;
    const description=disabledLyrics.getAttribute('aria-description');
    disabledLyrics.setAttribute('aria-description',noLyrics);
    disabledLyrics.setAttribute('data-gm-no-lyrics','');
    const block=e=>{e.preventDefault();e.stopImmediatePropagation()};
    for(const event of ['click','tap']) disabledLyrics.addEventListener(event,block,true);
    return ()=>{
      for(const event of ['click','tap']) disabledLyrics.removeEventListener(event,block,true);
      disabledLyrics.removeAttribute('data-gm-no-lyrics');
      if(description===null) disabledLyrics.removeAttribute('aria-description');
      else disabledLyrics.setAttribute('aria-description',description);
    };
  },[disabledLyrics]);
  const selectedTab=tabs.findIndex(tab=>tab?.matches('[aria-selected=true],.iron-selected'));
  useSectionMotion(watch && mode==='dock' && page?.querySelector('#side-panel #tab-renderer'),selectedTab,selectedTab);
  const queue=mode==='dock'?[]:[...(page?.querySelectorAll('ytmusic-player-queue-item')||[])];
  const current=queue.findIndex(row=>row.hasAttribute('selected'));
  const next=current<0?[]:queue.slice(current+1,current+7);
  const av=page?.querySelector('ytmusic-av-toggle:not([toggle-disabled])');
  const votes=bar.querySelectorAll('ytmusic-like-button-renderer button,.ytMusicMiniPlayerRightSection button:is([aria-label^="like " i],[aria-label^="dislike " i])');
  const menu=bar.querySelector('ytmusic-menu-renderer button,.ytMusicMiniPlayerMenuButton button');
  useLayoutEffect(()=>{
    if(host.parentNode!==bar) bar.append(host);
    host.className='gm-dock-host';
    const stop=e=>e.stopPropagation();
    host.addEventListener('tap',stop);
    return ()=>{
      host.removeEventListener('tap',stop);
      host.remove();
    };
  },[bar,host]);

  useLayoutEffect(()=>{
    let frame;
    const abort=new AbortController();
    const options={signal:abort.signal};
    const update=()=>{
      if(!host.isConnected && bar.isConnected) bar.append(host);
      if(movie && ad!==movie.matches('.ad-showing,.ad-interrupting')){
        refresh(n=>n+1);
        return;
      }
      frame ||= requestAnimationFrame(()=>{frame=0;refresh(n=>n+1)});
    };
    const observer=new MutationObserver(records=>{
      if(records.some(({target})=>!host.contains(target) &&
        !(target.parentElement?.closest('.time-info,.ytp-chrome-bottom,.ytp-caption-window-container') || target.matches?.('.time-info')))) update();
    });
    const attrs=['src','hidden','disabled','aria-label','aria-disabled','aria-pressed','aria-selected','selected','active','playback-mode','toggle-disabled'];
    observer.observe(bar,{subtree:true,childList:true,characterData:true,attributeFilter:attrs});
    if(layout) observer.observe(layout,{childList:true,attributeFilter:['player-ui-state']});
    if(page) observer.observe(page,{childList:true,subtree:true,characterData:drawer==='Lyrics',attributeFilter:mode==='dock'?['disabled','aria-disabled','aria-selected','playback-mode']:attrs});
    if(player) observer.observe(player,{childList:true,subtree:true,attributeFilter:['src','playback-mode']});
    if(movie) observer.observe(movie,{attributeFilter:['class']});
    for(const name of ['loadedmetadata','loadeddata','emptied','ended','play','error'])
      media?.addEventListener(name,update,options);
    document.addEventListener('fullscreenchange',update,options);
    matchMedia('(min-width:1050px)').addEventListener('change',update,options);
    return ()=>{
      abort.abort();
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  },[bar,layout,page,player,media,movie,mode,host,ad,drawer]);

  const close=action=>{
    if(action?.click) nativeAction.current=action;
    minimized.current=library;
    autoPanel.current=false;
    setDrawer(null);
    setMode('dock');
  };
  useLayoutEffect(()=>{
    if(!available || (autoPanel.current && (!library || innerWidth<1050))){
      autoPanel.current=false;
      setDrawer(null);
      setMode('dock');
    }else if(library && !watch && mode==='dock' && !minimized.current && innerWidth>=1050){
      autoPanel.current=true;
      setMode('panel');
    }
    if(!library) minimized.current=false;
  },[library,available,watch,mode,innerWidth>=1050]);
  useLayoutEffect(()=>{
    if(mode!=='dock' || !nativeAction.current) return;
    const button=nativeAction.current;
    nativeAction.current=null;
    button.click();
  },[mode]);
  useEffect(()=>{if(full) close()},[path]);
  // Wait for React to release inert and for the native page to finish opening.
  // YouTube can replace its tabs as it switches from the dock to the watch page.
  useEffect(()=>{
    if(pendingTab===null || mode!=='dock' || fullscreen) return;
    if(watch && tabs[pendingTab]){
      tabs[pendingTab].click();
      tabs[pendingTab].focus({preventScroll:true});
      setPendingTab(null);
    }
  },[pendingTab,mode,fullscreen,watch,tabs[pendingTab]]);
  useEffect(()=>{
    if(pendingTab===null) return;
    const timer=setTimeout(()=>setPendingTab(null),4000);
    return ()=>clearTimeout(timer);
  },[pendingTab]);
  const openTab=tab=>{
    const opener=!watch && bar.querySelector(pageSelector);
    if(tab!=null) setPendingTab(tab);
    if(mode==='dock') opener?.click?.();
    else close(opener);
  };
  const showDrawer=name=>{
    if(drawer===name){
      setDrawer(null);
      panel.current?.querySelector('.gm-rail [aria-label="'+name+'"]')?.focus({preventScroll:true});
      return;
    }
    if(name==='Lyrics') tabs[1]?.click();
    else tabs[0]?.click();
    setDrawer(name);
  };
  const toggleScreen=()=>{
    if(fullscreen){
      document.exitFullscreen().catch(()=>{});
    }else if(!document.fullscreenElement && document.fullscreenEnabled){
      ownsScreen.current=true;
      document.documentElement.requestFullscreen().then(()=>{
        if(!ownsScreen.current && document.fullscreenElement===document.documentElement)
          document.exitFullscreen().catch(()=>{});
      }).catch(()=>{ownsScreen.current=false});
    }
  };
  const show=(e,view,screen=false)=>{
    if(mode==='dock') trigger.current=e.currentTarget;
    autoPanel.current=false;
    if(screen) toggleScreen();
    if(view==='panel' && watch) bar.querySelector(pageSelector)?.click();
    setMode(view);
  };
  useLayoutEffect(()=>{
    if(!available || mode!=='dock') return;
    const open=e=>{
      if(!e.isTrusted || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.button) return;
      const button=e.target.closest?.('ytmusic-player-bar .thumbnail-image-wrapper,ytmusic-miniplayer .ytmusicTrackInfoThumbnailWrapper,ytmusic-player-bar .toggle-player-page-button,ytmusic-player .fullscreen-button,ytmusic-player-page .expand-player');
      if(!button || (watch && button.matches('.toggle-player-page-button'))) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      trigger.current=button.querySelector('button') || button;
      if(button.matches('.fullscreen-button')) toggleScreen();
      setMode('immersive');
    };
    document.addEventListener('click',open,true);
    return ()=>document.removeEventListener('click',open,true);
  },[available,mode,watch,fullscreen]);

  useChromeVisibility(panel,full,media,drawer);
  useLayoutEffect(()=>{
    if(mode==='dock'||!available) return;
    const html=document.documentElement;
    html.dataset.gmPlayer=mode;
    const app=document.querySelector('ytmusic-app');
    const previousInert=app?.inert;
    if(full && app) app.inert=true;
    const onKey=e=>{
      if(!full && !panel.current?.contains(e.target)) return;
      if(e.key==='Escape'){
        e.preventDefault();
        e.stopImmediatePropagation();
        if(document.fullscreenElement===html) document.exitFullscreen().catch(()=>{});
        else if(panel.current?.querySelector('.gm-drawer:not([inert])')) panel.current.querySelector('.gm-drawer:not([inert]) [aria-label="Close drawer"]').click();
        else close();
      }
      if(e.key==='Tab' && full){
        const nodes=[...panel.current.querySelectorAll('button:enabled,input:enabled,[tabindex="0"]')].filter(n=>n.offsetWidth && !n.closest('[inert]'));
        const edge=e.shiftKey?nodes[0]:nodes.at(-1);
        if(document.activeElement===edge || document.activeElement===panel.current){
          e.preventDefault();
          (e.shiftKey?nodes.at(-1):nodes[0])?.focus();
        }
      }
      if(full && e.code==='Space' && e.target===panel.current){
        e.stopImmediatePropagation();
        e.preventDefault();
        if(!e.repeat) bar.querySelector(playSelector)?.click();
      }
    };
    document.addEventListener('keydown',onKey,true);
    if(full || !autoPanel.current) panel.current.focus({preventScroll:true});
    return ()=>{
      document.removeEventListener('keydown',onKey,true);
      delete html.dataset.gmPlayer;
      if(full && app) app.inert=previousInert;
      if(full && ownsScreen.current){
        ownsScreen.current=false;
        if(document.fullscreenElement===html) document.exitFullscreen().catch(()=>{});
      }
      if(full || trigger.current) trigger.current?.focus({preventScroll:true});
    };
  },[mode,available,bar,library]);
  const controls=available && mode!=='dock' && <Transport media={media} bar={bar} full={full} tabs={tabs} queue={queue} drawer={drawer} menu={menu} showDrawer={showDrawer} close={close}/>;
  const credits=<motion.div className="gm-credits" key={title} aria-live="polite"
    initial={{opacity:0,y:reduce?0:10}} animate={{opacity:1,y:0}} transition={{duration:reduce?0:.32}}>
    <h2 title={title} data-long={title.length>68?'very':title.length>32?'long':undefined}>{title}</h2><p>{byline}</p>
  </motion.div>;
  const expand=<Action icon={ChevronUp} name="Expand player" onClick={e=>show(e,'immersive')}/>;
  const maximize=document.fullscreenEnabled && <Action icon={fullscreen?Minimize:Maximize} name={fullscreen?'Exit fullscreen':'Enter fullscreen'}
    onClick={e=>full?toggleScreen():show(e,'immersive',true)}/>;
  return <>
    {available && createPortal(<div className="gm gm-actions" onPointerDown={e=>e.stopPropagation()}
      onMouseDown={e=>e.stopPropagation()} onClick={e=>e.stopPropagation()}>
      {tabs[0] && <Action icon={ListMusic} name="Up next" onClick={()=>openTab(0)}/>}
      <Action icon={PanelRight} name="Show now playing panel" onClick={e=>show(e,'panel')}/>
      {maximize}
      {expand}
    </div>,host)}
    {available && <AnimatePresence>
      {available && mode==='panel' && <motion.aside key="panel" ref={panel} aria-label="Now playing" tabIndex={-1}
        className="gm gm-panel gm-glass" transition={reduce?{duration:0}:transition}
        initial={{opacity:0,y:32,scale:.96}} animate={{opacity:1,y:0,scale:1}} exit={{opacity:0,y:24,scale:.97,transition:{duration:reduce?0:.2,ease:'easeIn'}}}>
        {cover && <img className="gm-glow" alt="" src={cover}/>}
        <div className="gm-heading"><h3>Now playing</h3>
          <div className="gm-actions">{maximize}
          <Action name="Minimize to player bar" icon={ChevronDown} onClick={close}/></div></div>
        <div className="gm-track"><button aria-label="Expand player" onClick={e=>show(e,'immersive')}>
          {cover||thumbnail?<img key={title} alt={title} src={cover||thumbnail}/>:<Disc3/>}</button>{credits}</div>
        {controls}
        {(tabs[0] || next.length>0) && <div className="gm-heading gm-up"><h3>Up next</h3>
          {tabs[0] && <button onClick={()=>openTab(0)}>Open queue <ChevronRight/></button>}</div>}
        <div className="gm-queue" key={title}>
          {next.map((row,i)=>{
            const song=value(row.querySelector('.song-title'));
            const artist=value(row.querySelector('.byline'));
            const image=row.querySelector('img')?.src;
            return <button key={i} title={song} aria-label={'Play '+song} onClick={()=>
              (row.querySelector('ytmusic-play-button-renderer #button, .song-info')||row).click()}>
              {image?<img src={image.replace(/=w\d+-h\d+/,'=w220-h220')} alt=""/>:<ListMusic/>}
              {i<2 && <><span><b>{song}</b><small>{artist}</small></span>{value(row.querySelector('.duration'))}</>}
            </button>
          })}
        </div>
      </motion.aside>}
      {available && full && <motion.section key="cinema" ref={panel} className="gm gm-cinema" tabIndex={-1} data-drawer={drawer||undefined}
        role="dialog" aria-modal="true" aria-label="Now playing"
        initial={{opacity:0,y:reduce?0:36,scale:reduce?1:.975}} animate={{opacity:1,y:0,scale:1}}
        exit={{opacity:0,y:reduce?0:24,scale:reduce?1:.985,transition:{duration:reduce?0:.2}}}
        transition={{duration:reduce?0:.46,ease:[.2,.78,.22,1]}}>
        <Artwork media={media} cover={cover} thumbnail={thumbnail} poster={media.poster} title={title} next={next[0]?.querySelector('img')?.src}/>
        <div className="gm-heading"><div className="gm-brand"><i><Play fill="white"/></i>YouTube Music <span>Now playing</span></div>
          <div className="gm-actions">{maximize}<Action name="Close player" icon={ChevronDown} onClick={close}/></div></div>
        <div className="gm-info">
          {av?.querySelector('.video-button') && av.querySelector('.song-button') && <div className="gm-switch">
            {['Song','Video'].map(label=>{
              const native=av.querySelector('.'+label.toLowerCase()+'-button');
              const selected=native.ariaPressed==='true' || (native.ariaPressed==null && label==='Song' && !video);
              return <button key={label} aria-pressed={selected} onClick={()=>{
                if(label==='Video') openTab();
                native.click();
              }}>{selected && <motion.i className="gm-selection" layoutId="gm-av"/>}{label}</button>
            })}
          </div>}
          {credits}
          <div className="gm-actions">
            {[ThumbsUp,ThumbsDown].map((icon,i)=>votes[i] && <Action key={i} icon={icon} name={i?'Dislike':'Like'}
              aria-pressed={votes[i].ariaPressed} disabled={votes[i].disabled} onClick={()=>close(votes[i])}/>)}
            {menu && <Action icon={MoreHorizontal} name="More options" onClick={()=>close(menu)}/>}
          </div>
        </div>
        {controls}
        <AnimatePresence>{drawer && <Drawer key={drawer} name={drawer} tabs={tabs} queue={queue} onClose={()=>showDrawer(drawer)} openTab={openTab}/>}</AnimatePresence>
      </motion.section>}
    </AnimatePresence>}
  </>
})
