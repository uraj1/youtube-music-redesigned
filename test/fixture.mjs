import {chromium} from 'playwright-core';
import {resolve} from 'node:path';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

const out=(process.env.GLASS_TEST_OUTPUT||'test-results')+'/fixture';
const extension=resolve(process.env.GLASS_EXTENSION||'extension');
await mkdir(out,{recursive:true});
const ctx=await chromium.launchPersistentContext('',{channel:'chrome',headless:false,ignoreDefaultArgs:['--disable-extensions'],
  args:['--enable-unsafe-extension-debugging','--mute-audio','--autoplay-policy=no-user-gesture-required'],viewport:{width:1440,height:900}});
const cdp=await ctx.browser().newBrowserCDPSession(),p=ctx.pages()[0],dev=await ctx.newCDPSession(p);
const errors=[],report={sizes:[],memory:[],zoom:[]};
const snap=name=>p.screenshot({path:out+'/'+name+'.png'});
const button=name=>p.locator('.gm button[aria-label="'+name+'"]:visible').first();
const wait=selector=>p.waitForSelector(selector,{state:'visible'});
const closed=()=>p.waitForSelector('.gm-cinema,.gm-panel',{state:'detached'});
p.setDefaultTimeout(6500);
try{
  const {id}=await cdp.send('Extensions.loadUnpacked',{path:extension});
  let world;
  dev.on('Runtime.executionContextCreated',({context:c})=>{if(c.origin.includes(id)||c.name.includes(id))world=c.id});
  dev.on('Runtime.exceptionThrown',({exceptionDetails:d})=>errors.push(d.exception?.description||d.text));
  await dev.send('Runtime.enable');
  await dev.send('Performance.enable');
  const origin='https://music.youtube.com/';
  const photo=await readFile(resolve(extension,'explore.png'));
  await p.route('**/*',route=>route.request().resourceType()==='document'?route.fulfill({contentType:'text/html',body:`
    <!doctype html><title>Glass regression fixture</title><style>
    body{margin:0;color:white;font:16px sans-serif}ytmusic-app,ytmusic-app-layout,ytmusic-browse-response,ytmusic-nav-bar,ytmusic-carousel-shelf-renderer,ytmusic-player-bar{display:block}
    ytmusic-nav-bar{display:flex;justify-content:space-between;padding:0 16px}
    ytmusic-player-bar{display:grid;position:fixed}ytmusic-player-page{display:none}
    #content{min-height:140vh} .thumbnail-image-wrapper{width:48px;height:48px}
    ytmusic-two-row-item-renderer img{width:72px}ytmusic-two-row-item-renderer{display:inline-block}
    </style><ytmusic-app is-guide-persistent><ytmusic-app-layout player-ui-state="MINIPLAYER">
    <ytmusic-nav-bar><div id="left-content"></div><div id="right-content"></div></ytmusic-nav-bar>
    <div id="content" class="ytmusic-app"><ytmusic-browse-response><ytmusic-section-list-renderer><div id="contents"></div></ytmusic-section-list-renderer></ytmusic-browse-response></div>
    <ytmusic-player-page><ytmusic-player-bar id="top-player-bar"></ytmusic-player-bar><ytmusic-player playback-mode="ATV_PREFERRED"><div class="html5-video-player"><video></video></div>
    <div id="song-image"><img src="/photo"></div><button class="fullscreen-button">Fullscreen</button></ytmusic-player>
    <ytmusic-av-toggle><button class="song-button" aria-pressed="true">Song</button><button class="video-button">Video</button></ytmusic-av-toggle>
    <div id="side-panel"><div id="tab-renderer"></div></div>
    <tp-yt-paper-tab>Up next</tp-yt-paper-tab><tp-yt-paper-tab>Lyrics</tp-yt-paper-tab>
    <tp-yt-paper-tab>Comments</tp-yt-paper-tab><tp-yt-paper-tab>Related</tp-yt-paper-tab>
    <ytmusic-description-shelf-renderer><span data-lyric-line active>First line</span><span data-lyric-line>Next line</span></ytmusic-description-shelf-renderer>
    <ytmusic-player-queue>${[0,1,2].map(i=>'<ytmusic-player-queue-item '+(i?'':'selected')+'><div class="song-info"><span class="song-title">Track '+i+'</span></div></ytmusic-player-queue-item>').join('')}</ytmusic-player-queue>
    </ytmusic-player-page>
    <ytmusic-player-bar><div class="middle-controls"><button class="thumbnail-image-wrapper">Art</button><span class="title">Track 0</span><span class="subtitle">Artist</span></div>
    <div id="left-controls"><div id="play-pause-button"><button>Play</button></div>
    <div class="previous-button"><button>Previous</button></div><div class="next-button"><button>Next</button></div></div>
    <div id="right-controls"><div class="toggle-player-page-button"><button>Open</button></div>
    <ytmusic-like-button-renderer><button aria-pressed="false">Like</button><button aria-pressed="false">Dislike</button></ytmusic-like-button-renderer>
    <div class="repeat"><button aria-label="Repeat off">Repeat</button></div><div class="shuffle"><button aria-pressed="false">Shuffle</button></div>
    <div class="volume"><button>Mute</button></div><ytmusic-menu-renderer><button>Menu</button></ytmusic-menu-renderer></div>
    </ytmusic-player-bar></ytmusic-app-layout></ytmusic-app>`}):route.fulfill({body:photo,contentType:'image/png'}));
  await p.goto(origin);
  await wait('.gm-toggle');
  await p.evaluate(async()=>{
    const v=document.querySelector('video');
    // A real PCM track with a pulsed bass tone in a muted test browser keeps media properties shared with the isolated content script.
    const wav=new ArrayBuffer(44+120*8000);
    const data=new DataView(wav);
    for(const [i,word] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']]) new Uint8Array(wav,i,word.length).set(new TextEncoder().encode(word));
    for(const [i,n] of [[4,wav.byteLength-8],[16,16],[24,8000],[28,8000],[40,wav.byteLength-44]])data.setUint32(i,n,true);
    for(const [i,n] of [[20,1],[22,1],[32,1],[34,8]])data.setUint16(i,n,true);
    const samples=new Uint8Array(wav,44);
    for(let i=0;i<samples.length;i++) samples[i]=128+(i%4000<1600?86:16)*Math.sin(i*Math.PI/50);
    v.src=URL.createObjectURL(new Blob([wav],{type:'audio/wav'}));
    await v.play();
    const rows=[...document.querySelectorAll('ytmusic-player-queue-item')];
    let current=0;
    document.addEventListener('click',e=>{
      const b=e.target.closest('button,.song-info');
      if(!b || b.closest('.gm')) return;
      if(b.closest('.previous-button,.next-button,.song-info')){
        current=b.matches('.song-info')?rows.indexOf(b.parentNode):(current+(b.closest('.previous-button')?2:1))%3;
        rows.forEach((row,i)=>row.toggleAttribute('selected',current===i));
        document.querySelector('ytmusic-app-layout > ytmusic-player-bar .title').textContent='Track '+current;
      }else if(b.closest('#play-pause-button')){
        if(v.paused) v.play();else v.pause();
      }else if(b.closest('.volume')) v.muted=!v.muted;
      else if(b.closest('.repeat')) b.ariaLabel='Repeat one';
      else if(b.closest('ytmusic-menu-renderer')) document.body.dataset.menu='open';
      else if(b.matches('.video-button')) document.querySelector('ytmusic-player').setAttribute('playback-mode','OMV_PREFERRED');
      else if(b.hasAttribute('aria-pressed')) b.ariaPressed=String(b.ariaPressed!=='true');
    });

    document.querySelector('#contents').innerHTML='<ytmusic-carousel-shelf-renderer>'+Array.from({length:8},(_,i)=>'<ytmusic-two-row-item-renderer><img src="https://music.youtube.com/photo?'+i+'"><span class="title"><a href="/browse/'+i+'">Long cover title '+i+'</a></span></ytmusic-two-row-item-renderer>').join('')+'</ytmusic-carousel-shelf-renderer>';
  });
  await wait('.gm-stage');
  await wait('.gm-dock-host button');
  await p.emulateMedia({reducedMotion:'no-preference'});
  await p.evaluate(()=>{
    document.querySelector('ytmusic-app-layout').setAttribute('player-ui-state','PLAYER_PAGE_OPEN');
    document.querySelectorAll('tp-yt-paper-tab')[1].ariaSelected='true';
  });
  await p.waitForFunction(()=>document.querySelector('#tab-renderer').getAnimations().length>0);
  await p.evaluate(()=>{
    document.querySelector('ytmusic-app-layout').setAttribute('player-ui-state','MINIPLAYER');
    document.querySelectorAll('tp-yt-paper-tab')[1].removeAttribute('aria-selected');
  });
  await button('Expand player').click();
  await wait('.gm-visualizer[data-live]');
  await p.waitForTimeout(700);
  await snap('visualizer');
  const lyricTab=p.locator('tp-yt-paper-tab').nth(1);
  const lyrics=button('Lyrics');
  await lyricTab.evaluate(el=>el.setAttribute('aria-disabled','true'));
  await wait('.gm-rail [aria-label="Lyrics"][aria-disabled=true]');
  await lyrics.hover();
  await p.waitForFunction(()=>getComputedStyle(document.querySelector('.gm-rail [aria-label="Lyrics"]'),'::after').opacity==='1');
  assert.deepEqual(await lyrics.evaluate(el=>[getComputedStyle(el).cursor,el.getAttribute('aria-description')]),
    ['not-allowed','Lyrics are unavailable for this song']);
  await snap('lyrics-disabled');
  await lyrics.evaluate(el=>el.click());
  await lyrics.focus();
  await p.keyboard.press('Enter');
  assert.equal(await p.locator('.gm-drawer').count(),0);
  await lyricTab.evaluate(el=>el.removeAttribute('aria-disabled'));
  await wait('.gm-rail [aria-label="Lyrics"][aria-disabled=false]');
  assert.equal(await lyricTab.getAttribute('data-gm-no-lyrics'),null);
  const waves=await p.locator('.gm-visualizer').evaluate(async canvas=>{
    const first=canvas.toDataURL();
    await new Promise(r=>setTimeout(r,180));
    return first!==canvas.toDataURL();
  });
  assert.ok(waves,'Playback must drive changing visualizer frames');
  await button('Pause').click();
  await wait('.gm-visualizer:not([data-live])');
  await button('Play').click();
  await wait('.gm-visualizer[data-live]');
  await p.emulateMedia({reducedMotion:'reduce'});
  await wait('.gm-visualizer:not([data-live])');
  await button('Close player').click();
  await closed();
  console.log('Native tab motion, audio analysis, pause, resume and reduced motion passed');
  await p.locator('.thumbnail-image-wrapper').click();
  await wait('.gm-cinema');
  await button('Pause').click();
  await p.mouse.move(150,150);
  await p.waitForTimeout(5300);
  assert.equal(await p.locator('[data-idle]').count(),0);
  await button('Play').click();
  await p.mouse.move(160,160);
  await p.waitForSelector('.gm-cinema[data-orb-idle]:not([data-idle])',{timeout:2000});
  assert.equal(await button('Pause').evaluate(b=>getComputedStyle(b).opacity),'0');
  await p.mouse.move(180,160);
  await p.waitForSelector('.gm-cinema:not([data-orb-idle])');
  await button('Pause').hover();
  await p.waitForTimeout(5300);
  assert.equal(await p.locator('[data-idle]').count(),0);
  await p.mouse.move(150,150);
  await p.waitForSelector('.gm-cinema[data-idle]');
  await p.keyboard.press('Tab');
  await wait('.gm-cinema:not([data-idle])');
  await p.waitForTimeout(5100);
  assert.equal(await p.locator('[data-idle]').count(),0);
  await button('Next').click();
  await wait('.gm-credits h2:has-text("Track 1")');
  await button('Previous').click();
  await wait('.gm-credits h2:has-text("Track 0")');
  await button('Shuffle').click();
  await wait('.gm-rail [aria-pressed="true"]');
  await button('Repeat off').click();
  await wait('.gm-rail [aria-label="Repeat one"]');
  await button('Mute').click();
  await button('Unmute').click();
  await button('Up next').click();
  await p.locator('.gm-scroll button').last().click();
  await wait('.gm-credits h2:has-text("Track 2")');
  await button('Lyrics').click();
  await p.waitForSelector('.gm-lyrics');
  await p.evaluate(()=>document.querySelectorAll('[data-lyric-line]').forEach(n=>n.toggleAttribute('active')));
  await wait('.gm-scroll [aria-current=true]:has-text("Next line")');
  await lyricTab.evaluate(el=>el.setAttribute('disabled',''));
  await p.waitForSelector('.gm-drawer',{state:'detached'});
  assert.ok(await lyrics.isDisabled());
  await lyricTab.evaluate(el=>el.removeAttribute('disabled'));
  await lyrics.click();
  await wait('.gm-lyrics');
  await p.locator('.gm-scroll').dispatchEvent('wheel');
  await p.getByText('Current lyric').click();
  await p.keyboard.press('Escape');
  await button('Close player').click();
  await closed();
  console.log('media, queue, lyrics and inactivity passed');
  await p.evaluate(()=>{
    const title=document.querySelector('ytmusic-app-layout > ytmusic-player-bar .title');
    title.textContent='Rog (Extended recording with a very long song title) featuring a second artist and a live string orchestra';
    const layout=document.querySelector('ytmusic-app-layout');
    document.querySelector('.toggle-player-page-button button').addEventListener('click',()=>{
      if(document.querySelector('ytmusic-app').inert) return;
      setTimeout(()=>{
        const lyrics=document.querySelectorAll('tp-yt-paper-tab')[1];
        const fresh=lyrics.cloneNode(true);
        fresh.onclick=()=>fresh.setAttribute('aria-selected','true');
        lyrics.replaceWith(fresh);
        layout.setAttribute('player-ui-state','PLAYER_PAGE_OPEN');
      },100);
    },{once:true});
  });
  await button('Expand player').click();
  await wait('.gm-info h2[data-long=very]');
  assert.ok(await p.locator('.gm-info h2').evaluate(h=>h.scrollHeight<=h.clientHeight+1 && h.scrollWidth<=h.clientWidth+1));
  await button('Lyrics').click();
  await p.getByText('Native lyrics',{exact:true}).click();
  await closed();
  await p.waitForSelector('tp-yt-paper-tab[aria-selected=true]',{state:'attached'});
  await p.evaluate(()=>{
    document.querySelector('ytmusic-app-layout').setAttribute('player-ui-state','MINIPLAYER');
    document.querySelector('ytmusic-app-layout > ytmusic-player-bar .title').textContent='Track 2';
  });
  for(const name of ['Like','Dislike','More options']){
    await p.locator('.toggle-player-page-button button').click();
    await button(name).click();
    await closed();
  }
  assert.equal(await p.locator('ytmusic-like-button-renderer [aria-pressed=true]').count(),2);
  assert.equal(await p.locator('body[data-menu]').count(),1);
  await button('Show now playing panel').click();
  await p.locator('.gm-track button').click();
  await wait('.gm-cinema');
  await p.locator('.gm-switch button:visible').filter({hasText:'Video'}).click();
  await closed();
  await p.waitForSelector('.gm-dock-host button',{state:'detached'});
  await p.evaluate(()=>document.querySelector('ytmusic-player').setAttribute('playback-mode','ATV_PREFERRED'));
  await button('Expand player').click();
  await p.evaluate(()=>document.querySelector('.html5-video-player').classList.add('ad-showing'));
  await closed();
  await p.evaluate(()=>{
    document.querySelector('.html5-video-player').classList.remove('ad-showing');
    document.querySelector('#song-image img').remove();
    const bar=document.querySelector('ytmusic-app-layout > ytmusic-player-bar'),clone=bar.cloneNode(true);
    clone.querySelector('.gm-dock-host').remove();
    bar.replaceWith(clone);
  });
  await button('Expand player').click();
  await wait('.gm-record');
  await p.waitForFunction(()=>getComputedStyle(document.querySelector('.gm-cinema')).opacity==='1');
  await snap('missing-art');
  await button('Close player').click();
  await closed();
  assert.ok(world);
  await dev.send('Runtime.evaluate',{contextId:world,expression:'(()=>{'+await readFile(resolve(extension,'theme.js'),'utf8')+'\n})()'});
  await wait('.gm-stage');
  await wait('.gm-dock-host button');
  assert.equal(await p.locator('#gm-root').count(),1);
  await p.evaluate(()=>window.scrollTo(0,110));
  const originalScroll=await p.evaluate(()=>scrollY);
  await button('Enter fullscreen').click();
  await p.waitForFunction(()=>!!document.fullscreenElement);
  await p.locator('.gm-cinema [aria-label="Exit fullscreen"]').click();
  await p.waitForFunction(()=>!document.fullscreenElement);
  await button('Close player').click();
  await closed();
  assert.equal(await p.evaluate(()=>scrollY),originalScroll);
  await p.evaluate(()=>{
    const bar=document.querySelector('ytmusic-app-layout > ytmusic-player-bar');
    const mini=document.createElement('ytmusic-miniplayer');
    mini.innerHTML='<ytmusic-track-info><button class="ytmusicTrackInfoThumbnailWrapper">Cover</button><span class="ytmusicTrackInfoTitle">Mini track</span></ytmusic-track-info><ytmusic-wiz-player-controls><button aria-label="Pause">Pause</button></ytmusic-wiz-player-controls>';
    bar.replaceWith(mini);
    window.restoreBar=()=>mini.replaceWith(bar);
  });
  await wait('ytmusic-miniplayer .gm-actions');
  await p.locator('.ytmusicTrackInfoThumbnailWrapper').click();
  await wait('.gm-cinema h2:has-text("Mini track")');
  await button('Close player').click();
  await closed();
  await p.evaluate(()=>window.restoreBar());
  await wait('ytmusic-app-layout > ytmusic-player-bar .gm-actions');
  console.log('original entry, votes, menu, video, ad, DOM replacement, reinjection and fullscreen passed');
  const paths=['/','/explore','/library','/history','/search?q=abc','/playlist?list=1','/channel/artist','/new_releases/albums','/charts','/podcasts'];
  const sample=async()=>{
    await dev.send('HeapProfiler.collectGarbage');
    const metrics=Object.fromEntries((await dev.send('Performance.getMetrics')).metrics.map(({name,value})=>[name,value]));
    const {result:prototype}=await dev.send('Runtime.evaluate',{expression:'MutationObserver.prototype',contextId:world,objectGroup:'sample'});
    const {objects}=await dev.send('Runtime.queryObjects',{prototypeObjectId:prototype.objectId,objectGroup:'sample'});
    const {result}=await dev.send('Runtime.callFunctionOn',{objectId:objects.objectId,functionDeclaration:'function(){return this.length}'});
    await dev.send('Runtime.releaseObjectGroup',{objectGroup:'sample'});
    report.memory.push({observers:result.value,bytes:metrics.JSHeapUsedSize,nodes:metrics.Nodes,listeners:metrics.JSEventListeners});
  };
  await sample();
  for(let n=0;n<55;n++){
    await p.evaluate(path=>{history.pushState({},'',path);window.dispatchEvent(new Event('yt-navigate-finish'))},paths[n%paths.length]);
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
    if(n%2===0){
      await button('Expand player').click();
      await button('Close player').click();
    }else{
      await button('Show now playing panel').click();
      await button('Minimize to player bar').click();
    }
    await closed();
    assert.equal(await p.locator('.gm-dock-host').count(),1);
    assert.equal(await p.locator('.gm-nav').count(),1);
    if(n%10===4) await sample();
  }
  await p.goBack();
  await p.waitForURL('**/history');
  await p.goForward();
  await p.waitForURL('**/search?q=abc');
  console.log('55 transitions, 55 open/close and Back/Forward passed',report.memory);
  await button('Expand player').click();
  for(const [width,height] of [[1920,1080],[1728,1117],[1600,900],[1536,864],[1440,900],[1366,768],[1280,720],[1024,768],[900,700],[768,600],[540,620],[380,600],[800,450]]){
    await p.setViewportSize({width,height});
    const failures=await p.evaluate(()=>[...document.querySelectorAll('.gm-cinema button,.gm-cinema input')].filter(el=>{
      const r=el.getBoundingClientRect();
      return !el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)) || r.left<0 || r.right>innerWidth || r.bottom>innerHeight;
    }).map(el=>el.ariaLabel||el.innerText));
    report.sizes.push({width,height,failures});
    if(failures.length || width===380) await snap('player-'+width);
  }
  console.log('sizes',report.sizes.filter(s=>s.failures.length));
  await p.setViewportSize({width:1440,height:900});
  const worker=ctx.serviceWorkers().find(w=>w.url().includes(id));
  if(worker) for(const factor of [.8,.9,1.1,1.25,1.5,1]){
    const zoom=await worker.evaluate(async z=>{
      const [t]=await chrome.tabs.query({active:true,currentWindow:true});
      await chrome.tabs.setZoom(t.id,z);return chrome.tabs.getZoom(t.id);
    },factor);
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
    report.zoom.push([zoom,await p.evaluate(()=>[innerWidth,document.documentElement.scrollWidth])]);
  }
  console.log('zoom',report.zoom);
  await dev.send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:2,mobile:false});
  assert.ok(Math.abs(await p.evaluate(()=>devicePixelRatio)-2)<.001);
  await snap('hidpi');
  assert.deepEqual(errors,[]);
  assert.ok(report.zoom.every(([, [viewport,scroll]])=>scroll<=viewport+1));
  assert.ok(report.memory.at(-1).observers<=report.memory[2].observers);
  assert.ok(report.memory.at(-1).listeners<=report.memory[2].listeners+5);
  assert.ok(report.sizes.every(s=>!s.failures.length));
} catch(e) {
  console.error(errors.slice(-2));
  await snap('failure');
  throw e;
} finally {
  await writeFile(out+'/report.json',JSON.stringify({...report,errors},null,2));
  await ctx.close();
}
