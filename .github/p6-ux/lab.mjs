import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {setTimeout as delay} from 'node:timers/promises';
export async function sample(origin) {
  assert.equal(origin,'https://127.0.0.1:3443');
  const browser=await chromium.launch();
  const options={baseURL:origin,ignoreHTTPSErrors:true,extraHTTPHeaders:{'x-vercel-forwarded-for':'2001:db8::742'}};
  const stats=values=>{
    const a=[...values].sort((x,y)=>x-y);
    return [a.length,...[0.5,0.95,0.99].map(q=>Math.round(a[Math.ceil(q*a.length)-1]))];
  };
  try {
    const ctx=await browser.newContext(options);
    for(const path of ['/api/health','/api/catalog/search?q=book']) {
      const ms=[];
      for(let i=0;i<=32;i++){
        const start=performance.now();
        const response=await ctx.request.get(path);
        assert.equal(response.status(),200,path+' HTTP '+response.status());
        await response.body();
        if(i)ms.push(performance.now()-start);
        await response.dispose();
        await delay(100);
      }
      console.log('LAB API',path,JSON.stringify(stats(ms)));
    }
    await ctx.close();
    for(const width of [390,1440])for(const route of ['/','/browse','/search?q=book','/read/11111111-1111-4111-8111-111111111111']){
      const rows=[];
      for(let i=0;i<5;i++){
        const context=await browser.newContext({...options,isMobile:width===390,hasTouch:width===390,viewport:{width,height:width===390?844:900}});
        const page=await context.newPage();
        await page.addInitScript(()=>{
          window.lab={lcp:0,cls:0,event:0};
          const watch=(type,record)=>new PerformanceObserver(list=>list.getEntries().forEach(record)).observe({type,buffered:true,durationThreshold:16});
          watch('largest-contentful-paint',e=>window.lab.lcp=e.startTime);
          watch('layout-shift',e=>{if(!e.hadRecentInput)window.lab.cls+=e.value});
          watch('event',e=>{if(e.interactionId)window.lab.event=Math.max(window.lab.event,e.duration)});
        });
        const response=await page.goto(route,{waitUntil:'load'});
        assert(response.ok(),route+' failed '+response.status());
        if(route.startsWith('/read/'))await page.locator('[data-reader-segment-id] button[aria-expanded]').first().waitFor();
        await delay(1100);
        await page.keyboard.press('Tab');
        await delay(200);
        const row=await page.evaluate(()=>{
          const n=performance.getEntriesByType('navigation')[0];
          const js=performance.getEntriesByType('resource').filter(e=>e.name.includes('/_next/static/')&&e.name.includes('.js')).reduce((a,b)=>a+b.encodedBodySize,0);
          return [Math.round(window.lab.lcp),Number(window.lab.cls.toFixed(4)),window.lab.event,Math.round(n.responseStart),js];
        });
        rows.push(row);
        await context.close();
      }
      console.log('LAB PAGE',width,route,JSON.stringify(rows));
    }
  } finally {await browser.close()}
}
