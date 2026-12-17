import {chromium} from 'playwright-core';
import {resolve} from 'node:path';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const out=(process.env.GLASS_TEST_OUTPUT||'test-results')+'/routes';
await mkdir(out,{recursive:true});
const origin='https://music.youtube.com/';
const ctx=await chromium.launchPersistentContext('',{channel:'chrome',headless:false,ignoreDefaultArgs:['--disable-extensions'],args:['--enable-unsafe-extension-debugging','--mute-audio'],viewport:{width:1440,height:900}});
const p=ctx.pages()[0],cdp=await ctx.browser().newBrowserCDPSession(),errors=[],results={};
try{
 const {id}=await cdp.send('Extensions.loadUnpacked',{path:resolve(process.env.GLASS_EXTENSION||'extension')});
 ctx.on('weberror',e=>{if(e.error().stack?.includes(id))errors.push(e.error().message)});
 const routes={home:'',explore:'explore',charts:'charts',releases:'new_releases/albums',moods:'moods_and_genres',podcasts:'podcasts',videos:'new_releases/videos',library:'library',history:'history',search:'search?q=Arijit+Singh',unusualQuery:'search?q=zzqqxx93456983noresults'};
 for(const [name,path] of Object.entries(routes).concat(['artist','album','playlist','podcast','episode','chart'].map(n=>[n,null]))){
  const href=path??routes[name];
  if(href==null){results[name]='No link';continue}
  try{
   await p.goto(new URL(href,origin).href,{waitUntil:'domcontentloaded',timeout:20000});
   await p.waitForSelector('html[data-gm] .gm-toggle',{timeout:9000});
   await p.waitForFunction(()=>document.body.innerText.trim().length>120||document.querySelector('ytmusic-message-renderer'),null,{timeout:6500}).catch(()=>{});
   await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(1100);
   const data=await p.evaluate(()=>{
    const links=[...document.querySelectorAll('a[href]')].filter(e=>e.href.startsWith(location.origin+'/')&&e.offsetWidth);
    const find=pattern=>links.find(e=>pattern.test(e.href))?.href;
    return {artist:find(/\/channel\/UC/),album:find(/\/browse\/MPRE/),playlist:find(/\/playlist\?list=/),podcast:find(/\/podcast\//),episode:find(/\/episode\//),mood:find(/\/moods_and_genres\//),w:document.documentElement.scrollWidth-innerWidth,route:location.pathname,classes:[...new Set([...document.querySelectorAll('ytmusic-browse-response *,ytmusic-search-page *')].filter(e=>/header-renderer|detail-header|shelf-renderer|description-shelf/.test(e.localName)).map(e=>e.localName))].slice(0,9),heading:document.querySelector('h1,.gm h2,ytmusic-detail-header-renderer .title')?.textContent.trim().slice(0,50)};
   });
   for(const k of ['artist','album','playlist','podcast','episode','mood'])if(!routes[k]&&data[k])routes[k]=data[k];
   results[name]={route:data.route,overflow:data.w,heading:data.heading,classes:data.classes};
   const clipped=await p.locator('ytmusic-carousel-shelf-basic-header-renderer .title:visible').evaluateAll(titles=>
     titles.filter(t=>getComputedStyle(t).overflowY!=='visible' && t.scrollHeight>t.clientHeight+1).map(t=>t.innerText));
   assert.deepEqual(clipped,[],name+' must leave room for heading descenders');
   if(name==='explore'){
     const tiles=p.locator('.gm-categories .gm-tile');
     await tiles.last().locator('img[data-ready]').first().waitFor({timeout:6000});
     const images=await tiles.evaluateAll(cards=>cards.map(card=>[...card.querySelectorAll('img[data-ready]')].map(img=>({
       src:img.src,fit:Math.abs(img.width-img.naturalWidth*img.height/img.naturalHeight)<2
     }))));
     assert.equal(images.length,3);
     assert.ok(images.every(group=>group.length && group.every(img=>img.fit)),'Preserve the native artwork ratios');
     assert.equal(new Set(images.flat().map(img=>img.src)).size,images.flat().length,'Avoid duplicate tile artwork');
   }
   if(name==='charts'){
     const highlights=p.locator('[data-gm-highlights] ytmusic-two-row-item-renderer');
     await highlights.first().waitFor({state:'visible'});
     assert.ok(await highlights.evaluateAll(cards=>cards.every(card=>{
       const art=card.querySelector('a'),title=card.querySelector('.title-group');
       return card.offsetWidth>innerWidth*.24 && art?.offsetWidth>100 && Math.abs(art.offsetWidth-art.offsetHeight)<2 &&
         title?.offsetWidth>100 && title.scrollHeight<=title.clientHeight+1;
     })),'Chart art and title must share each column');
   }
   await p.screenshot({path:out+'/'+name+'.png'});
   if(name==='charts'){
     await p.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
     await p.waitForTimeout(500);
     await p.screenshot({path:out+'/top-artists.png'});
   }
   if(name==='search'){
    const input=p.locator('ytmusic-search-box input').first();
    const list=p.locator('ytmusic-search-box #suggestion-list');
    await input.fill('Arijit');
    await list.locator('[role=option]').first().waitFor();
    for(const width of [931,1024,1280]){
      await p.setViewportSize({width,height:480});
      const controls=await p.locator('ytmusic-nav-bar #right-content').boundingBox();
      const field=await list.boundingBox();
      assert.ok(field.x+field.width<=controls.x,'Search must clear the account controls at '+width);
    }
    await p.waitForFunction(()=>{const e=document.querySelector('ytmusic-search-box #suggestion-list');return e.scrollHeight>e.clientHeight});
    const rect=await list.boundingBox();
    assert.ok(rect.y+rect.height<=480);
    assert.equal(await input.evaluate(el=>getComputedStyle(el).outlineStyle),'none');
    assert.equal(await list.evaluate(el=>getComputedStyle(el).scrollbarColor),'auto','Native scrollbar colors override the custom thumb');
    await list.hover({position:{x:60,y:80}});
    await p.waitForTimeout(300);
    const thumb=()=>list.evaluate(el=>getComputedStyle(el,'::-webkit-scrollbar-thumb').backgroundColor);
    const hovered=await thumb();
    await p.screenshot({path:out+'/suggestions.png'});
    const top=await p.evaluate(()=>scrollY);
    await p.mouse.wheel(0,650);
    await p.waitForFunction(()=>document.querySelector('ytmusic-search-box #suggestion-list').scrollTop>0);
    assert.equal(await p.evaluate(()=>scrollY),top);
    await p.mouse.move(16,160);
    await list.evaluate(el=>el.scrollTop-=24);
    await p.waitForFunction(()=>document.querySelector('#suggestion-list[data-gm-scrolling]'));
    assert.equal(await thumb(),hovered);
    await p.waitForTimeout(1000);
    assert.equal(await thumb(),'rgba(0, 0, 0, 0)');
    await input.press('ArrowDown');
    await p.waitForFunction(()=>{
      const list=document.querySelector('ytmusic-search-box #suggestion-list');
      const row=list.querySelector('.selected-suggestion')?.getBoundingClientRect();
      const box=list.getBoundingClientRect();
      return row && row.top>=box.top && row.bottom<=box.bottom;
    });
    await input.press('Escape');
    await list.waitFor({state:'hidden'});
    await p.setViewportSize({width:1440,height:900});
    const menu=p.locator('ytmusic-search-page ytmusic-responsive-list-item-renderer:visible').first();
    await menu.hover({timeout:8000});
    const button=menu.locator('ytmusic-menu-renderer button:visible').last();
    if(await button.count()){
      await button.click();
      await p.waitForSelector('ytmusic-menu-popup-renderer:visible',{timeout:6000});
      await p.screenshot({path:out+'/menu.png'});
      await p.keyboard.press('Escape');
    }
   }
   if(name==='charts') routes.chart=data.playlist;
   if(name==='explore'){
     const b=p.locator('.gm-moods .gm-tile').first();
     if(await b.count()){
       await b.click();
       await p.waitForFunction(()=>location.pathname!=='/explore',null,{timeout:9000});
       await p.waitForSelector('ytmusic-header-renderer h1:visible');
       await p.waitForTimeout(950);
       results.mood={route:new URL(p.url()).pathname,heading:await p.locator('h1:visible').first().innerText()};
       await p.screenshot({path:out+'/mood.png'});
     }
   }
   console.log(name,data.route,data.w);
  }catch(e){results[name]=e.message.slice(0,130);console.log(name,results[name])}
 }
 await writeFile(out+'/routes.json',JSON.stringify({results,errors,routes},null,2));
 assert.deepEqual(errors,[]);
 for(const [name,result] of Object.entries(results)){
   if(result==='No link') {console.log(name,'link unavailable');continue}
   assert.equal(typeof result,'object',name+' '+result);
   assert.ok(!(result.overflow>1),name+' horizontal overflow '+result.overflow);
 }
}finally{await ctx.close()}
