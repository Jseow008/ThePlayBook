import {createServerClient} from '@supabase/ssr';
import {chromium,webkit,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdirSync,writeFileSync} from 'node:fs';
export async function verify({admin,userId,origin,library,checked,email,password}) {
 assert.equal(origin,'https://127.0.0.1:3443');
 assert.equal(process.env.NEXT_PUBLIC_SUPABASE_URL,'http://127.0.0.1:54321');
 const cookies=(await library.context().storageState()).cookies;
 const key=cookies.find(x=>x.name.includes('auth-token')).name.replace(/\.\d+$/,'');
 const rows=[],issues=[];
 let secondId;
 const id=randomUUID(),media='/check-'+id+'.wav', stamp=()=>new Date().toISOString();
 const sizes=[[320,568],[375,667],[390,844],[844,390],[768,1024],[1024,768],[1440,900]];
 const dims=(width,height)=>({width,height});
 const wav=Buffer.alloc(44+120*8000*2);
 wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(wav.length-44,40);
 const shot=async(p,label)=>{await p.screenshot({path:'screens/'+label+'.png',timeout:6000}).catch(()=>{})};
 mkdirSync('screens',{recursive:true});
 checked(await admin.from('profiles').update({role:'admin',onboarding_state:{'app-tour':{version:'v1',status:'completed',updated_at:stamp()}}}).eq('id',userId).select('id').single());
 checked(await admin.from('content_item').insert({id,type:'book',status:'verified',title:'Device rehearsal '+id,category:'Productivity',author:'Netflux',audio_url:media,duration_seconds:120,narration_status:'ready',quick_mode_json:{hook:'Listen',big_idea:'Review this',key_takeaways:['Read a section']}}));
 try{
 checked(await admin.from('segment').insert([0,1].map(i=>({id:randomUUID(),item_id:id,order_index:i,title:'Chapter '+(i+1),start_time_sec:i*15,end_time_sec:i?120:15,markdown_body:'An original practice section for the reading experience. '.repeat(48)}))));
 const nextEmail='switch-'+randomUUID()+'@example.invalid';
 const nextPassword=randomUUID()+'Aa1!';
 secondId=checked(await admin.auth.admin.createUser({email:nextEmail,password:nextPassword,email_confirm:true})).user.id;
 const newCookies=new Map();
 const secondAuth=createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,{cookies:{
   getAll:()=>[...newCookies.values()],setAll:items=>items.forEach(({name,value})=>newCookies.set(name,{name,value,url:origin}))}});
 const nextSession=checked(await secondAuth.auth.signInWithPassword({email:nextEmail,password:nextPassword})).session;
 assert(nextSession.user.id===secondId&&userId!==secondId&&newCookies.size);
 const smoke=await chromium.launch();
 try{
   const c=await smoke.newContext({baseURL:origin,ignoreHTTPSErrors:true,extraHTTPHeaders:{'x-vercel-forwarded-for':'2001:db8::779'}});
   const p=await c.newPage();
   p.setDefaultTimeout(12000);
   await p.goto('/login');await p.locator('button:has-text("Google")').first().waitFor();
   await p.goto('/auth/callback');await expect(p).toHaveURL(/\/login\?error=AuthCodeError/);
   assert((await p.goto('/browse')).ok());await p.locator('main').first().waitFor();
   assert((await p.goto('/read/'+id)).ok());await p.locator('[data-reader-segment-id] button[aria-expanded]').first().waitFor();
   const denied=await p.goto('/admin');assert([401,403,404].includes(denied.status())||['/admin-login','/login'].includes(new URL(p.url()).pathname));
   await expect(p.getByRole('heading',{name:'Admin Dashboard',exact:true})).toHaveCount(0);
   await p.goto('/admin-login');await p.getByPlaceholder('Email address').fill(email);
   await p.getByPlaceholder('Password').fill(password);
   await p.getByRole('button',{name:/sign in/i}).click();
   await expect(p).toHaveURL(origin+'/admin',{timeout:15000});
   await p.getByRole('heading',{name:'Admin Dashboard',exact:true}).waitFor();
   const shallow=await p.request.get('/api/health');assert.equal((await shallow.json()).status,'ok');
   const full=await p.request.get('/api/health',{headers:{'x-health-check-secret':process.env.HEALTH_CHECK_SECRET}});
   const data=await full.json();console.log('Local detailed health',full.status(),data.database,data.issues);
   assert.equal(full.status(),200);assert.equal(data.status,'ok');assert.equal(data.database,'reachable');assert(data.readiness);
   console.log('PASS 7 loopback smoke checks including disposable Admin sign-in and detailed health');
 }catch(err){issues.push(['smoke','failure']);console.log('SMOKE FAILED',err.message.slice(0,190))}finally{await smoke.close()}
 for (const engine of [chromium,webkit]){
 const b=await engine.launch();
 try{
 for(const [w,h] of sizes){
 const label=engine.name()+'-'+w;
 const opts={baseURL:origin,ignoreHTTPSErrors:true,viewport:dims(w,h),screen:dims(w,h),hasTouch:w!==1440,isMobile:w!==1440,reducedMotion:'reduce',extraHTTPHeaders:{'x-vercel-forwarded-for':'2001:db8::'+w}};
 const ctx=await b.newContext(opts);
 if(engine===webkit)await ctx.addInitScript(()=>{
   // WebKit rejects the local HTTP API from an HTTPS origin. Pass Auth and
   // PostgREST through the same self-signed loopback proxy as the app.
   const network=window.fetch.bind(window);
   window.fetch=(input,init)=>{
    const u=new URL(input instanceof Request?input.url:input,location.href);
    if(u.origin!=='http://127.0.0.1:54321')return network(input,init);
    const dest=location.origin+'/__loopback'+u.pathname+u.search;
    if(input instanceof Request)return network(new Request(dest,input),{...init,credentials:'omit'});
    return network(dest,{...init,credentials:'omit'});
   };
 });
 await ctx.addCookies(cookies);
 const tab=await ctx.newPage();
 tab.on('requestfailed',r=>{const u=new URL(r.url());if(u.port==='54321'||u.pathname.startsWith('/__loopback/'))console.log('Local transport failure',label,u.pathname,r.failure()?.errorText?.slice(0,130))});
 const btn=(p,name)=>p.getByRole('button',{name,exact:true});
 const action=async(p,name)=>{if(w!==1440)await btn(p,name).tap();else await btn(p,name).click()};
 const hit=async l=>{
    await expect(l).toBeInViewport({ratio:1,timeout:4000});
    await expect.poll(()=>l.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}),{timeout:3000}).toBe(true);
 };
 const row={label,passed:[]};
 const check=async(p,test,fn)=>{
  p.setDefaultTimeout(7500);
  try{await fn();row.passed.push(test)}catch(e){issues.push([label,test]);console.log('CHECK FAILED',label,test,e.message.slice(0,330),e.stack.split('\n').filter(x=>x.includes('matrix.mjs')).slice(-2));await shot(p,label+'-'+test+'-failed')}
 };
 const chat=async(p,field,send,reader=false)=>{
   const input=p.getByRole('textbox',{name:field});
   await expect(input).toBeEditable();
   for(const lines of w===844?[2,9]:[2]){
    const text=Array(lines).fill('Practice question').join('\n');
    await input.fill(text);
    for(const y of w===844?[390,320,230]:[h]){
     await p.setViewportSize(dims(w,y));
     await expect(input).toHaveValue(text);
     await hit(input); await hit(send);
     if(!reader){const r=await send.boundingBox();assert(r.height>=44&&r.width>=44)}
     if(w===844 && y===230 && lines===9)await shot(p,label+'-'+(reader?'reader':send.toString().includes('notes')?'notes':'library'));
    }
   }
   await p.setViewportSize(dims(w,h));
 };
 for(const [name,path,field,send] of [['library','/ask','Ask a question about your library','Send message'],['notes','/ask?scope=notes','Ask a question about these notes','Send notes question']]){
  await check(tab,name,async()=>{await tab.setViewportSize(dims(w,h));await tab.goto(path);await chat(tab,field,btn(tab,send))});
 }
 await tab.setViewportSize(dims(w,h));
 await check(tab,'admin',async()=>{
   await tab.goto('/admin/content/'+id+'/edit');
   const nav=tab.getByRole('navigation',{name:'Admin',exact:true});
   for(const name of ['Dashboard','Content','Requests','Sections','Series','Insights'])await expect(nav.getByRole('link',{name,exact:true})).toBeVisible();
   await expect(btn(tab,'Logout')).toBeVisible();
   const field=tab.getByLabel('Big Idea',{exact:true});
   await field.click();await field.press('ControlOrMeta+a');await tab.keyboard.insertText('Keep '+label);
   await expect(field).toHaveValue('Keep '+label);
   checked(await admin.from('content_item').update({updated_at:stamp()}).eq('id',id).select('id').single());
   const resp=tab.waitForResponse(r=>r.url().endsWith('/api/admin/content/'+id)&&r.request().method()==='PUT');
   await btn(tab,'Save as Draft').click();
   const response=await resp;assert.equal(response.status(),409);
   const warning=tab.getByRole('alert').filter({hasText:'edits are still'});
   await expect(warning).toBeFocused();await expect(warning).toBeInViewport();await expect(field).toHaveValue('Keep '+label);
   await expect(btn(tab,'Publish')).toBeDisabled();
   await expect(btn(tab,'Copy edits')).toBeInViewport();
   if(w===390||w===768||w===1440)await shot(tab,label+'-conflict');
   const blocked=await tab.evaluate(()=>!window.dispatchEvent(new Event('beforeunload',{cancelable:true})));
   assert(blocked);await btn(tab,'Copy edits').click();
   await expect(tab.getByText('Edits copied.',{exact:true}).or(tab.getByLabel('Unsaved edits'))).toBeVisible();
 });
 await tab.close();
 const search=await ctx.newPage();
 await check(search,'search',async()=>{
   await search.goto('/search');
   const field=search.getByRole('searchbox').first();
   await expect(field).toBeVisible();await search.waitForTimeout(450);
   const other=await ctx.newPage();await other.goto('/window.svg');
   const seen=[];search.on('request',r=>{if(new URL(r.url()).searchParams.get('q')==='Old query')seen.push('stale')});
   await field.fill('Old query');
   await other.evaluate(key=>{const channel=new BroadcastChannel(key);channel.postMessage({event:'SIGNED_OUT',session:null});channel.close()},key);
   await expect(field).toHaveValue('',{timeout:3500});await search.waitForTimeout(700);
   assert.equal(seen.length,0);
   await field.press('Enter');assert(!await search.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('netflux_recent_searches')).some(k=>localStorage[k].includes('Old query'))));
 });
 if([390,768,1440].includes(w))await check(search,'account-change',async()=>{
    const other=await ctx.newPage();await other.goto('/window.svg');
    const broadcast=async(event,session)=>other.evaluate(({key,event,session})=>{const channel=new BroadcastChannel(key);channel.postMessage({event,session});channel.close()},{key,event,session});
    const field=search.getByRole('searchbox').first();
    for(const settled of [false,true]){
      await ctx.clearCookies();await ctx.addCookies(cookies);await search.goto(settled?'/search?q=Previous':'/search');
      await expect(field).toHaveValue(settled?'Previous':'');
      await search.waitForTimeout(650);
      let leaks=0;
      const listen=r=>{const q=new URL(r.url()).searchParams.get('q');if(q==='Previous'||q==='Private draft'){leaks++;let u=new URL(r.url());console.log('STALE SEARCH',label,settled,r.resourceType(),u.pathname,Array.from(u.searchParams.keys()),r.headers()['next-router-prefetch']??'n/a')}};
      if(!settled)await field.fill('Private draft');
      search.on('request',listen);
      await ctx.clearCookies();await ctx.addCookies([...newCookies.values()]);
      await broadcast('SIGNED_IN',nextSession);
      await expect(field).toHaveValue('');await expect.poll(()=>new URL(search.url()).searchParams.has('q')).toBe(false);
      await search.waitForTimeout(700);
      search.off('request',listen);assert.equal(leaks,0);
      await field.fill('Keep through refresh');await broadcast('TOKEN_REFRESHED',nextSession);
      await search.waitForTimeout(150);await expect(field).toHaveValue('Keep through refresh');await field.clear();
    }
    await other.close();
 });
 await ctx.close();
 const guest=await b.newContext(opts);
 await guest.addInitScript(()=>localStorage.setItem('netflux_guest_onboarding_v1',JSON.stringify({version:'v1',status:'completed',updated_at:new Date().toISOString()})));
 await guest.route('**'+media,r=>r.fulfill({contentType:'audio/wav',body:wav}));
 const p=await guest.newPage();
 await p.goto('/read/'+id);
 await check(p,'audio',async()=>{
    await p.getByRole('button',{name:/^Save .* to Library$/}).first().waitFor();
    await action(p,'Play');
    await expect.poll(()=>p.locator('audio').first().evaluate(a=>!a.paused)).toBe(true);
    // Wait for the auto-follow of section one, then move past the main controls.
    await p.waitForTimeout(900);
    await p.locator('[data-reader-segment-id]').last().evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    await expect(btn(p,'Pause')).not.toBeInViewport();
    const pause=btn(p,'Pause mini player');await pause.waitFor();
    if(w===1024)await p.mouse.move(1,10);
    await p.waitForTimeout(450);await hit(pause);await action(p,'Pause mini player');
    await expect.poll(()=>p.locator('audio').first().evaluate(a=>a.paused)).toBe(true);
 });
 await check(p,'author',async()=>{
   await action(p,'Discuss ideas');
   const dialog=p.getByTestId('author-chat-dialog');
   await dialog.waitFor();const input=dialog.getByRole('textbox');
   const field=await input.getAttribute('aria-label');await chat(p,field,btn(dialog,'Send message'),true);
   const nc=btn(dialog,'New chat');const height=await nc.evaluate(el=>Math.max(el.getBoundingClientRect().height,parseFloat(getComputedStyle(el,'::before').height)||0));
   if(w!==1440)assert(height>=44);
   await input.clear();await btn(dialog,'Close chat').click();
 });
 await check(p,'reflection',async()=>{
    if(await p.getByTestId('author-chat-dialog').isVisible())await btn(p,'Close chat').click();
    await p.setViewportSize(dims(w,h));
    const last=p.locator('[data-reader-segment-id] button[aria-expanded]').last();
    if(await last.getAttribute('aria-expanded')!=='true')await last.click();
    await btn(p,'Finish Reading').click();
    await btn(p,'Capture a reflection').click();
    const dialog=p.getByRole('dialog',{name:'Take a moment to reflect'});
    const close=btn(dialog,'Close reflection');
    await hit(close);assert((await close.boundingBox()).height>=44);
    if(w===844){
      await p.setViewportSize(dims(568,320));
      await expect.poll(()=>dialog.getByRole('textbox').evaluate(el=>{const r=el.getBoundingClientRect(),a=el.parentElement.getBoundingClientRect();return Math.min(r.bottom,a.bottom,innerHeight)-Math.max(0,r.top,a.top)})).toBeGreaterThanOrEqual(72);
      await shot(p,label+'-reflection');
    }
    await close.click();
 });
 await guest.close();rows.push(row);console.log('MATRIX',JSON.stringify(row));
 }
 }finally{await b.close()}
 }
 }finally{try{if(secondId)checked(await admin.auth.admin.deleteUser(secondId))}finally{checked(await admin.from('content_item').delete().eq('id',id))}}
 writeFileSync('screens/matrix.json',JSON.stringify({rows,issues}));
 console.log('MATRIX RESULT',rows.length,'configurations',rows.reduce((n,r)=>n+r.passed.length,0),'passes',JSON.stringify(issues));
 assert.equal(rows.length,14);assert.deepEqual(issues,[]);
}