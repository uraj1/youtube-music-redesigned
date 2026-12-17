import {chromium} from 'playwright-core';
import {resolve} from 'node:path';
import {writeFile,stat,mkdir} from 'node:fs/promises';
const dest=process.env.GLASS_TEST_OUTPUT||'test-results';
await mkdir(dest,{recursive:true});
const ctx=await chromium.launchPersistentContext('',{channel:'chrome',headless:false,ignoreDefaultArgs:['--disable-extensions'],args:['--enable-unsafe-extension-debugging','--mute-audio'],viewport:{width:1440,height:900}});
try{
 const cdp=await ctx.browser().newBrowserCDPSession();
 const {id}=await cdp.send('Extensions.loadUnpacked',{path:resolve(process.env.GLASS_EXTENSION||'extension')});
 const p=ctx.pages()[0], dev=await ctx.newCDPSession(p);
 let world;
 dev.on('Runtime.executionContextCreated',({context:c})=>{if(c.origin?.includes(id)||c.name?.includes(id))world=c.id});
 await dev.send('Runtime.enable');await dev.send('Performance.enable');
 await p.goto('https://music.youtube.com/',{waitUntil:'domcontentloaded'});
 await p.waitForSelector('.gm-stage');
 await p.evaluate(()=>document.fonts.ready);
 const metrics=async()=>Object.fromEntries((await dev.send('Performance.getMetrics')).metrics.map(({name,value})=>[name,value]));
 const data={bytes:(await stat(resolve(process.env.GLASS_EXTENSION||'extension','theme.js'))).size};
 const probe=async expression=>world?(await dev.send('Runtime.evaluate',{contextId:world,expression,returnByValue:true})).result?.value:null;
 for(const enabled of [false,true]){
  await p.bringToFront();
  await p.waitForFunction(()=>document.visibilityState==='visible');
  await p.locator('.gm-toggle button').click();
  await p.waitForFunction(x=>document.documentElement.hasAttribute('data-gm')===x,enabled);
  await p.waitForTimeout(850);
  await dev.send('HeapProfiler.collectGarbage');
  const idle=await metrics();await p.waitForTimeout(2000);const begin=await metrics();
  await probe(`(()=>{window.glassScans=0;window.glassReads=0;for(const key of ["querySelector","querySelectorAll"]){const raw=Document.prototype[key];document[key]=function(sel){glassReads++;if(sel==="ytmusic-nav-bar #left-content")glassScans++;return raw.call(this,sel)}}})()`);
  const events=[];
  const chunks=e=>events.push(...e.value);dev.on('Tracing.dataCollected',chunks);
  await dev.send('Tracing.start',{categories:'devtools.timeline,blink.user_timing,v8,disabled-by-default-devtools.timeline.frame',transferMode:'ReportEvents'});
  const sample=await p.evaluate(async active=>{
    let mutations=0;const frames=[],long=[];
    const mo=new MutationObserver(records=>mutations+=records.length);
    mo.observe(document.body,{childList:true,attributes:true,subtree:true});
    const po=new PerformanceObserver(list=>long.push(...list.getEntries().map(e=>Math.round(e.duration))));
    po.observe({type:'longtask'});
    const noise=document.createElement('div');noise.hidden=true;document.body.append(noise);
    let last=performance.now(),start=last,step=-1;
    await new Promise(done=>requestAnimationFrame(function run(now){
      if(now>last)frames.push(now-last);last=now;
      const i=Math.floor((now-start)/160);
      if(i!==step){step=i;noise.replaceChildren(String(i));if(active&&i%3===0)document.querySelector('.gm-arrow:last-child')?.click()}
      if(now-start<4000)requestAnimationFrame(run);else done();
    }));
    noise.remove();mo.disconnect();po.disconnect();
    frames.sort((a,b)=>a-b);
    return {frames:frames.length,p95:+frames[Math.floor(.95*frames.length)].toFixed(1),over25ms:frames.filter(n=>n>25).length,mutations,long};
  },enabled);
  const end=await metrics();
  const finish=new Promise(r=>dev.once('Tracing.tracingComplete',r));await dev.send('Tracing.end');await finish;dev.off('Tracing.dataCollected',chunks);
  const scans=await probe('({reads:glassReads,headerScans:glassScans})');
  await probe('delete document.querySelector;delete document.querySelectorAll');
  const ext=events.filter(e=>e.args?.data?.url?.includes(id)&&e.dur);
  const ms=key=>+((end[key]-begin[key])*1000).toFixed(2);
  data[enabled?'on':'off']={...sample,...scans,scriptMs:ms('ScriptDuration'),layoutMs:ms('LayoutDuration'),styleMs:ms('RecalcStyleDuration'),tasksMs:ms('TaskDuration'),idleTaskPct:+((begin.TaskDuration-idle.TaskDuration)*50).toFixed(2),heapMB:+(end.JSHeapUsedSize/1048576).toFixed(1),paintMs:+(events.filter(e=>e.name==='Paint').reduce((n,e)=>n+(e.dur||0),0)/1000).toFixed(2),extMaxMs:ext.length?Math.max(...ext.map(e=>e.dur))/1000:null,droppedTraceEvents:events.filter(e=>e.name==='DroppedFrame').length};
  await writeFile(dest+'/'+(enabled?'on':'off')+'.trace.json',JSON.stringify({traceEvents:events}));
 }
 console.log(JSON.stringify(data));await writeFile(dest+'/performance.json',JSON.stringify(data,null,2));
}finally{await ctx.close()}
