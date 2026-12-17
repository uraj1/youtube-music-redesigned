import {chromium} from 'playwright-core';
import {resolve} from 'node:path';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';

const origin='https://music.youtube.com/';
const dest=process.env.GLASS_TEST_OUTPUT || 'test-results';
await mkdir(dest,{recursive:true});
const context=await chromium.launchPersistentContext('',{
  channel:'chrome',headless:false,viewport:null,ignoreDefaultArgs:['--disable-extensions'],
  args:['--enable-unsafe-extension-debugging','--mute-audio','--window-size=1550,990']
});
const cdp=await context.browser().newBrowserCDPSession();
const tab=context.pages()[0];
let page=tab, manifestId;
const failures=[];
context.on('weberror',event=>{
  if(event.error().stack?.includes('chrome-extension://')) failures.push(event.error().stack);
});
const snap=async name=>{
  await page.waitForTimeout(700);
  await page.screenshot({path:dest+'/'+name+'.png'});
  console.log(name,await page.title(),page.url());
};
const click=name=>page.locator('.gm button[aria-label="'+name+'"]').first().click({timeout:8000});
const status=()=>page.evaluate(()=>{
  const v=document.querySelector('ytmusic-player video');
  return {src:v.currentSrc,time:v.currentTime,paused:v.paused,
    queue:document.querySelectorAll('ytmusic-player-queue-item').length};
});
try{
  console.log(await cdp.send('Extensions.loadUnpacked',{path:resolve(process.env.GLASS_EXTENSION||'extension')}));
  const runtime=await context.newCDPSession(tab);
  runtime.on('Runtime.exceptionThrown',({exceptionDetails:d})=>{
    const error=d.exception?.description || d.text;
    if(d.url?.startsWith('chrome-extension://') || error.includes('chrome-extension://')) failures.push(error);
  });
  await runtime.send('Runtime.enable');
  context.on('console',msg=>{if(msg.type()==='error' && msg.location().url.includes('chrome-extension:')) console.error(msg.text().slice(0,360))});
  // Serve a local Library response only in this test profile. No account is needed.
  const fixture=origin+'library';
  await tab.route(fixture,route=>route.fulfill({contentType:'text/html',body:`
    <title>Library controls test</title>
    <ytmusic-nav-bar><div id="left-content"></div><div id="right-content"></div></ytmusic-nav-bar>
    <style>ytmusic-browse-response,ytmusic-carousel-shelf-renderer,ytmusic-shelf-renderer{display:block}body{background:#141216;color:white}</style>
    <ytmusic-browse-response><ytmusic-section-list-renderer><div id="contents">
      <ytmusic-chip-cloud-renderer><ytmusic-chip-cloud-chip-renderer><button>Songs</button></ytmusic-chip-cloud-chip-renderer></ytmusic-chip-cloud-renderer>
      <ytmusic-carousel-shelf-renderer><span class="title">Recently played</span>
        ${Array.from({length:7},(_,i)=>'<ytmusic-two-row-item-renderer><img src="https://music.youtube.com/favicon.ico"><span class="title"><a href="#mix'+i+'">Mix '+i+'</a></span></ytmusic-two-row-item-renderer>').join('')}
      </ytmusic-carousel-shelf-renderer>
      <ytmusic-shelf-renderer><div id="header"><span class="title">Recently added</span></div></ytmusic-shelf-renderer>
    </div></ytmusic-section-list-renderer></ytmusic-browse-response>`}));
  await tab.goto(fixture);
  assert.equal(await tab.title(),'Library controls test');
  await tab.waitForSelector('.gm-library-rail button');
  await tab.evaluate(()=>{
    for(const id of ['left-content','right-content']) document.getElementById(id).replaceChildren();
  });
  await tab.waitForSelector('.gm-toggle button',{timeout:3000});
  assert.equal(await tab.locator('.gm-nav').count(),1,'Header must recover after native content replacement');
  assert.equal(await tab.locator('.gm-library-rail button').count(),7);
  await tab.locator('.gm-library-rail button').first().click();
  await tab.waitForURL(url=>url.hash==='#mix0');
  await click('Next covers');
  await tab.waitForFunction(()=>document.querySelector('.gm-library-rail').scrollLeft>0);
  await tab.evaluate(()=>{
    const chip=document.querySelector('ytmusic-chip-cloud-chip-renderer');
    chip.querySelector('button').onclick=()=>chip.toggleAttribute('selected');
  });
  await tab.locator('.gm-filters button').filter({hasText:'Songs'}).click();
  await tab.waitForSelector('.gm-library-rail',{state:'detached'});
  await tab.evaluate(()=>{
    document.querySelector('ytmusic-shelf-renderer').remove();
    const recent=document.querySelector('ytmusic-carousel-shelf-renderer');
    recent.style.marginTop='120vh';
    window.scrollTo(0,0);
  });
  await tab.waitForTimeout(250);
  await tab.locator('.gm-filters button').filter({hasText:'Songs'}).click();
  await tab.waitForFunction(()=>document.querySelector('ytmusic-carousel-shelf-renderer').getBoundingClientRect().top<innerHeight,null,{timeout:3000});
  await tab.evaluate(()=>{
    document.querySelector('ytmusic-carousel-shelf-renderer').style.removeProperty('margin-top');
    document.getElementById('contents').append(document.createElement('ytmusic-shelf-renderer'));
  });
  await tab.locator('.gm-filters button').filter({hasText:'Overview'}).click();
  await tab.waitForSelector('.gm-library-rail');
  // Signed-in pages put selection on anchors, including a separate icon-only reset.
  await tab.evaluate(()=>{
    const cloud=document.querySelector('ytmusic-chip-cloud-renderer');
    const header=document.createElement('div');
    header.id='header';
    document.querySelector('ytmusic-section-list-renderer').prepend(header);
    header.append(cloud,document.createElement('ytmusic-sort-filter-button-renderer'));
    cloud.innerHTML=['','Artists','Subscriptions'].map((name,i)=>
      '<ytmusic-chip-cloud-chip-renderer><a aria-selected="'+(i<2)+'">'+name+'</a></ytmusic-chip-cloud-chip-renderer>').join('');
    const [reset,artists,subscriptions]=cloud.querySelectorAll('a');
    subscriptions.onclick=()=>subscriptions.setAttribute('aria-selected','true');
    reset.onclick=()=>{
      reset.parentElement.remove();
      for(const chip of [artists,subscriptions]) chip.setAttribute('aria-selected','false');
    };
  });
  await tab.waitForSelector('#gm-landing + #header [data-gm-tabs]',{state:'attached'});
  const filters=tab.locator('.gm-filters button');
  assert.deepEqual(await filters.allTextContents(),['Overview','Artists','Subscriptions']);
  assert.equal(await filters.nth(1).getAttribute('aria-pressed'),'true');
  assert.equal(await filters.first().getAttribute('aria-pressed'),'false');
  await filters.last().click();
  await tab.waitForSelector('.gm-filters button:last-child[aria-pressed=true]');
  await filters.first().click();
  await tab.waitForSelector('.gm-library-rail');
  assert.equal(await filters.first().getAttribute('aria-pressed'),'true');
  await tab.locator('.gm-subhead button').filter({hasText:'View all'}).click();
  await tab.waitForSelector('ytmusic-carousel-shelf-renderer',{state:'visible'});
  assert.equal(await tab.locator('.gm-library-rail').count(),0);
  await tab.unroute(fixture);
  console.log('Library fixture passed');
  await tab.goto(origin,{waitUntil:'domcontentloaded'});
  await tab.waitForSelector('html[data-gm] .gm-nav',{timeout:25000});
  await tab.waitForSelector('.gm-cover',{timeout:20000});
  await snap('home');
  assert.ok(await tab.evaluate(()=>{
    const stage=document.querySelector('.gm-stage').getBoundingClientRect();
    const active=document.querySelector('.gm-stage [tabindex="0"]').getBoundingClientRect();
    return active.width>0 && stage.height>=active.height && document.documentElement.scrollWidth<=innerWidth;
  }),'The active cover must fit inside its stage');
  const active=()=>tab.locator('.gm-stage button[tabindex="0"]').getAttribute('title');
  const first=await active();
  await tab.locator('.gm-stage button[tabindex="0"]').focus();
  await tab.keyboard.press('ArrowRight');
  await tab.waitForSelector('.gm-stage button[tabindex="0"]:focus',{timeout:3000});
  assert.notEqual(first,await active());
  assert.equal(await tab.evaluate(()=>document.activeElement.title),await active());
  await tab.keyboard.press('ArrowLeft');
  await tab.waitForFunction(title=>document.activeElement.title===title,first);
  await click('Next cover');
  assert.notEqual(first,await active());
  await click('Grid view');
  await tab.waitForSelector('.gm-grid');
  await snap('grid');
  await click('Original shelf and menus');
  assert.equal(await tab.locator('[data-gm-featured]').count(),0);
  await click('Cover view');
  await tab.locator('#guide-button').first().click();
  await tab.waitForSelector('#guide',{state:'visible',timeout:4000});
  await tab.locator('#guide-button').first().click();
  await tab.locator('.gm-nav a[href="/explore"]').click();
  await tab.waitForURL('**/explore',{timeout:6000});
  await tab.waitForSelector('.gm-categories .gm-tile');
  await tab.waitForSelector('[data-gm-trending] ytmusic-responsive-list-item-renderer');
  await tab.waitForSelector('.gm-moods .gm-tile');
  await snap('explore');
  await tab.locator('.gm-categories button').filter({hasText:'Charts'}).click();
  await tab.waitForURL('**/charts*',{timeout:10000});
  await tab.locator('.gm-nav a[href="/explore"]').click();
  await tab.locator('.gm-moods button').first().click();
  await tab.waitForFunction(()=>location.pathname!=='/explore');
  assert.equal(await tab.locator('.gm-nav').count(),1,'Native navigation must keep the extension mounted');
  await tab.goto(origin+'library',{waitUntil:'domcontentloaded'});
  await tab.waitForSelector('.gm-library');
  assert.equal(await tab.locator('.gm-library-rail').count(),0,'No fabricated signed-out collection');
  await snap('library');
  const manifest=await tab.evaluate(async()=>await (await fetch(document.querySelector('link[rel=manifest]').href)).json());
  manifestId=new URL(manifest.id||manifest.start_url,origin).href;
  await cdp.send('PWA.install',{manifestId,installUrlOrBundleUrl:origin});
  await cdp.send('PWA.changeAppUserSettings',{manifestId,displayMode:'standalone'});
  const pending=context.waitForEvent('page',{timeout:20000});
  await cdp.send('PWA.launch',{manifestId});
  page=await pending;
  await page.waitForLoadState('domcontentloaded');
  const display=await page.evaluate(()=>['standalone','minimal-ui'].find(m=>matchMedia('(display-mode: '+m+')').matches));
  assert.ok(display,'Expected the installed app window');
  console.log('Installed app',display);
  await page.goto(origin+'watch?v=i1o1p_DD6TU&list=RDAMVMi1o1p_DD6TU',{waitUntil:'domcontentloaded'});
  await page.bringToFront();
  await page.waitForFunction(()=>document.querySelector('ytmusic-player video')?.readyState>=2);
  // Only in the test profile, use YouTube's visible controls when an ad precedes the track.
  for(let attempt=0;attempt<40;attempt++){
    const skip=page.locator('.ad-showing button.ytp-skip-ad-button:visible,.ad-showing .ytp-ad-skip-button-modern:visible,.ad-showing button:visible').filter({hasText:/^\s*Skip( ad)?\s*$/i}).first();
    if(await skip.isVisible()) await skip.click({timeout:1500}).catch(()=>{});
    else if((await status()).paused) await page.locator('ytmusic-player-bar #play-pause-button button:visible,ytmusic-miniplayer button[aria-label="Play"]:visible').first().click({timeout:5000});
    else if(await page.locator('.gm-dock-host .gm-actions').count() && !await page.locator('.ad-showing').count()) break;
    await page.waitForTimeout(1100);
  }
  if(!await page.locator('ytmusic-player-bar,ytmusic-miniplayer').count()){
    console.log(await page.evaluate(()=>[...document.querySelectorAll('ytmusic-app-layout > *, button[aria-label="Pause"]')].map(el=>[el.localName,el.id,el.parentElement.localName])));
  }
  await page.waitForFunction(()=>{
    const v=document.querySelector('ytmusic-player video');
    return v?.currentTime>0 && !v.paused && !document.querySelector('.ad-showing') &&
      document.querySelector('.gm-actions') && document.querySelector('ytmusic-player-queue-item[selected]');
  },null,{timeout:75000});
  const before=await status();
  await page.locator('.gm-nav a[href="/"]').click();
  await page.waitForSelector('.gm-cover');
  await snap('dock');
  assert.ok(await page.evaluate(()=>{
    const layout=document.querySelector('ytmusic-app-layout');
    const native=layout.querySelector('ytmusic-player-page');
    return layout.getAttribute('player-ui-state')!=='MINIPLAYER' ||
      !native.querySelector('ytmusic-player[playback-mode="ATV_PREFERRED"]') ||
      getComputedStyle(native).opacity==='0';
  }),'Docked audio should have only one cover thumbnail');
  await click('Show now playing panel');
  await page.waitForSelector('.gm-panel');
  await snap('expanded');
  assert.equal(page.url(),origin,'Expanding should keep the browsing page');
  await click('Pause');
  await page.waitForFunction(()=>document.querySelector('video').paused);
  await page.locator('.gm-panel input[aria-label="Seek"]').fill('12');
  await page.waitForFunction(()=>Math.abs(document.querySelector('ytmusic-player video').currentTime-12)<1,null,{timeout:5000});
  await click('Play');
  await click('Minimize to player bar');
  await page.waitForSelector('.gm-panel',{state:'detached'});
  await click('Expand player');
  await page.waitForSelector('.gm-cinema');
  await page.waitForSelector('.gm-cinema img.gm-art,.gm-cinema img.gm-wide');
  await snap('cinema');
  console.log('Installed app visualizer',await page.evaluate(()=>{
    const video=document.querySelector('ytmusic-player video');
    return {active:!!document.querySelector('.gm-visualizer[data-live]'),muted:video.muted,
      protected:!!video.mediaKeys,reduced:matchMedia('(prefers-reduced-motion: reduce)').matches};
  }));
  // Screenshot capture can outlast the idle timeout on a busy desktop.
  await page.mouse.move(110,160);
  await page.waitForSelector('.gm-cinema:not([data-idle])');
  await page.locator('.gm-cinema [aria-label="Enter fullscreen"]').click();
  await page.waitForFunction(()=>document.fullscreenElement===document.documentElement);
  await page.mouse.move(80,150);
  await snap('fullscreen');
  await page.waitForSelector('.gm-cinema[data-idle]',{timeout:8000});
  await snap('idle');
  await page.mouse.move(104,150);
  await page.waitForSelector('.gm-cinema:not([data-idle])');
  for(const [name,file] of [['Up next','queue'],['Lyrics','lyrics']]){
    const button=page.locator('.gm-rail [aria-label="'+name+'"]');
    if(!await button.count()){console.log(name,'unavailable');continue}
    await button.click();
    await page.waitForSelector('.gm-drawer');
    if(name==='Lyrics') await page.waitForSelector('ytmusic-player-page ytmusic-description-shelf-renderer',{state:'attached',timeout:5000}).catch(()=>{});
    await snap(file);
    await click('Close drawer');
  }
  await page.locator('.gm-cinema [aria-label="Exit fullscreen"]').click();
  await page.waitForFunction(()=>!document.fullscreenElement && document.querySelector('.gm-cinema'));

  assert.ok(await page.locator('.gm-cinema').isVisible(),'Cinema must remain open after the transition');
  assert.equal(page.url(),origin);
  await page.locator('.gm-cinema input[aria-label="Volume"]').fill('0.4');
  await page.waitForFunction(()=>Math.abs(document.querySelector('ytmusic-player video').volume-.4)<.01,null,{timeout:5000});
  await page.keyboard.press('Escape');
  await page.waitForSelector('.gm-cinema',{state:'detached',timeout:4000});
  for(const [width,height] of [[540,620],[380,600],[1440,900]]){
    await page.setViewportSize({width,height});
    await page.waitForSelector('ytmusic-app-layout > :is(ytmusic-player-bar,ytmusic-miniplayer) .gm-actions:visible');
    await snap('dock-'+width);
    if(width<600 && await page.locator('ytmusic-app-layout > ytmusic-player-bar').count()) assert.ok(await page.evaluate(()=>{
      const bar=document.querySelector('ytmusic-app-layout > ytmusic-player-bar');
      return bar.offsetHeight<=112 && Math.abs(bar.querySelector('.middle-controls').getBoundingClientRect().y-
        bar.querySelector('#right-controls-mweb').getBoundingClientRect().y)<24;
    }),'Compact dock metadata must align with native mobile controls');
    assert.ok(await page.evaluate(()=>[...document.querySelectorAll('.gm-dock-host button')].every(button=>{
      const r=button.getBoundingClientRect();
      return button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    })), 'Dock actions must be reachable at '+width);
  }
  for(const selector of ['.thumbnail-image-wrapper','.toggle-player-page-button button','.ytmusicTrackInfoThumbnailWrapper']){
    const native=page.locator('ytmusic-app-layout > :is(ytmusic-player-bar,ytmusic-miniplayer) '+selector).first();
    if(!await native.isVisible()) continue;
    await native.click();
    await page.waitForSelector('.gm-cinema');
    assert.equal(page.url(),origin);
    await click('Close player');
    await page.waitForSelector('.gm-cinema',{state:'detached'});
  }
  await click('Use original YouTube Music');
  await tab.waitForSelector('html[data-gm]',{state:'detached',timeout:6000});
  await click('Enable Youtube Music : Redesigned');
  await tab.waitForSelector('html[data-gm]',{timeout:6000});
  const after=await status();
  assert.ok(after.time>before.time && !after.paused && after.src===before.src);
  assert.ok(after.queue===before.queue && after.queue>0);
  console.log('Playback preserved',before.time,after.time,'Queue',after.queue);
  await click('Expand player');
  await page.waitForSelector('.gm-cinema');
  if(await page.locator('.gm-rail [aria-label="Lyrics"]').count()){
    await click('Lyrics');
    await page.getByText('Native lyrics',{exact:true}).click();
    await page.waitForSelector('ytmusic-player-page tp-yt-paper-tab[aria-selected=true]:has-text("Lyrics")',{timeout:10000});
    await page.waitForFunction(time=>{
      const v=document.querySelector('ytmusic-player video');
      return v && !v.paused && v.currentTime>time;
    },after.time,{timeout:12000});
    await snap('native-lyrics');
  }else{
    await click('Close player');
    await page.waitForSelector('.gm-cinema',{state:'detached'});
    await click('Up next');
  }
  const nativeTabs=page.locator('ytmusic-player-page tp-yt-paper-tab');
  const related=nativeTabs.filter({hasText:/Related/i});
  if(await related.isVisible()){
    await related.click();
    const rail=page.locator('#side-panel ytmusic-carousel #items').first();
    await rail.waitFor({state:'visible'});
    assert.equal(await rail.evaluate(el=>getComputedStyle(el).scrollbarWidth),'none');
    await snap('native-related');
  }
  await nativeTabs.filter({hasText:/Up next/i}).click();
  await page.waitForSelector('ytmusic-player-queue-item[selected]',{timeout:8000});
  await snap('native-queue');
  await tab.bringToFront();
  page=tab;
  const search=tab.locator('ytmusic-search-box input').first();
  await search.fill('Arijit Singh');
  await search.press('Enter');
  await tab.waitForURL('**/search?*',{timeout:10000});
  await tab.waitForSelector('ytmusic-search-page ytmusic-responsive-list-item-renderer:visible');
  assert.ok(await tab.evaluate(()=>{
    const nav=document.querySelector('.gm-nav').getBoundingClientRect();
    return nav.right<=document.querySelector('ytmusic-search-box').getBoundingClientRect().left;
  }),'Search must clear navigation');
  await tab.locator('.gm-nav a[href="/"]').click();
  await tab.waitForSelector('.gm-cover');
  await tab.setViewportSize({width:860,height:690});
  await tab.emulateMedia({reducedMotion:'reduce'});
  await snap('compact');
  assert.deepEqual(failures,[]);
} catch(e) {
  console.log(await page.evaluate(()=>[innerWidth,document.documentElement.hasAttribute('data-gm'),
    ...['ytmusic-nav-bar #left-content','#gm-root','.gm-nav','.gm-cover','.gm-toggle','ytmusic-player-bar','.gm-actions'].map(s=>{
      const el=document.querySelector(s);
      return el && [s,el.offsetWidth,el.offsetHeight];
    })]).catch(()=>{}));
  console.error(failures.slice(0,2));
  await snap('failure').catch(()=>{});
  throw e;
} finally {
  if(manifestId) await cdp.send('PWA.uninstall',{manifestId}).catch(()=>{});
  await context.close();
}
