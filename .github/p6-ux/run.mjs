// Run the existing P1 assertions on the compiled checkout, in the disposable CI job only.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {spawn,execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,rmSync} from 'node:fs';
import {setTimeout as sleep} from 'node:timers/promises';
import pg from 'pg';

const env=process.env;
assert.equal(env.GITHUB_ACTIONS,'true');
assert.equal(env.GITHUB_REPOSITORY,'Jseow008/ThePlayBook');
assert.equal(env.NEXT_PUBLIC_SUPABASE_URL,'http://127.0.0.1:54321');
assert.equal(new URL(env.SNAPSHOT_WORKER_DATABASE_URL).hostname,'127.0.0.1');
const status=JSON.parse(execFileSync('npx',['supabase','status','-o','json'],{encoding:'utf8',stdio:['ignore','pipe','pipe']}));
assert(new URL(status.DB_URL).hostname==='127.0.0.1' && new URL(status.DB_URL).port==='54322');
assert(status.API_URL===env.NEXT_PUBLIC_SUPABASE_URL && status.SERVICE_ROLE_KEY===env.SUPABASE_SERVICE_KEY);
const db=new pg.Client({connectionString:status.DB_URL});
const key=()=>randomBytes(32).toString('hex');
const origin='https://127.0.0.1:3443';
const script='scripts/verification/.p1-loopback.mjs';
const source=readFileSync('scripts/verification/p1-release.mjs','utf8');
const proof=source
  .replace('baseURL: origin,',`baseURL: origin, ignoreHTTPSErrors: true,
        extraHTTPHeaders: { 'x-vercel-forwarded-for':'2001:db8::453' },`)
  .replace("const clients = [];", "const clients = []; let snapshotFailures=0; const sessions=new Set();")
  .replace("clients.push(client);",`const sessionId=JSON.parse(Buffer.from((await client.auth.getSession()).data.session.access_token.split('.')[1],'base64url')).session_id;
    assert(sessionId && !sessions.has(sessionId)); sessions.add(sessionId);
    clients.push(client);`)
  .replace("await route.fulfill({", "if (new URL(route.request().url()).pathname==='/api/account-data/snapshots') snapshotFailures++; await route.fulfill({")
  .replace("return { page: await context.newPage(), client };",`const page=await context.newPage();
    page.on('response', r=>{const path=new URL(r.url()).pathname; if(path.startsWith('/api/') && (r.status()>=400||r.request().method()!=='GET')) console.log('HTTP',r.request().method(),path.split('/').slice(0,4).join('/'),r.status())});
    return { page, client };`)
  .replace("await reader.getByRole('button', { name: 'Save '",`await reader.getByRole('button',{name:'Open notes drawer'}).waitFor();
    await reader.getByRole('button', { name: 'Save '`)
  .replace("await reader.getByRole('button', { name: 'Mark complete and continue'",`await first.locator('..').getByRole('button', { name: 'Mark complete and continue'`)
  .replace("const original =", "assert.equal(sessions.size,2); console.log('Snapshot 429 responses',snapshotFailures); const original =")
  .replace("await page.getByRole('button', { name: 'Ask',",`const stored=checked(await admin.from('user_highlights').select('note_body').eq('user_id',userId).single());
    assert.equal(stored.note_body,edited);
    console.log('PASS Note persisted and indexed after mobile Save during HTTP 429');
    await page.getByRole('button', { name: 'Ask',`)
  .replace("assert.equal(answer.status(), 200", "assert.equal(sessions.size,3); assert.equal(answer.status(), 200")
  .replace("if (userId) checked(await admin.auth.admin.deleteUser(userId));",`if(userId){ checked(await admin.auth.admin.deleteUser(userId)); console.log('PASS Disposable account removed'); }`);
assert(proof.includes("console.log('PASS Ask quoted the edited note and its citation opened the same text.');"));
const withFinish=proof.replace("console.log('PASS Ask quoted the edited note and its citation opened the same text.');","console.log('PASS Ask quoted the edited note and its citation opened the same text.');\n    await citation.close();\n    const {mkdirSync,writeFileSync}=await import('node:fs');\n    mkdirSync('screens', {recursive:true});\n    const results=[];\n    const scan=async (tab,device,name)=>{\n        await tab.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))});\n        const info=await tab.evaluate(async ()=>{\n            const width=document.documentElement.clientWidth;\n            const overflow=document.documentElement.scrollWidth-width;\n            const links=[...document.querySelectorAll('button,a[href],input:not([type=hidden]),textarea,select,[role=button]')].filter(t=>t.checkVisibility()&&t.offsetWidth>0&&!t.closest('[aria-hidden=true],[inert]'));\n            const short=links.flatMap(t=>{\n                const r=t.getBoundingClientRect(), p=getComputedStyle(t,'::before');\n                const height=Math.max(r.height,p.content==='none'?0:parseFloat(p.height)||0);\n                const w=Math.max(r.width,p.content==='none'?0:parseFloat(p.width)||0);\n                if(Math.min(height,w)>=43.99||t.disabled)return [];\n                return [String(t.getAttribute('aria-label')||t.textContent.trim()||t.tagName).slice(0,26).replace(/[^\\w ?-]/g,'')+':'+Math.round(w)+'x'+Math.round(height)];\n            });\n            const a=await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']},resultTypes:['violations']});\n            const violations=a.violations.map(v=>({id:v.id,i:v.impact,n:v.nodes.length,items:v.nodes.slice(0,12).map(node=>[node.target.join(' ').slice(-125),node.failureSummary?.slice(0,225)])}));\n            return {overflow,short:[...new Set(short)],violations,links:links.length,live:document.querySelectorAll('[role=status],[role=alert],[aria-live]').length,motion:document.getAnimations().filter(a=>a.playState==='running'&&a.effect.getTiming().duration>1).length};\n        });\n        const summary={device,name,...info};\n        results.push(summary);\n        console.log('AUDIT',device,name,'overflow',info.overflow,'running',info.motion,'violations',info.violations.map(v=>v.id+'='+v.n).join(','),'small',info.short.slice(0,16).join('|'));\n        for(const v of info.violations)console.log('ISSUE',device,name,v.id,JSON.stringify(v.items.slice(0,5)));\n        await tab.screenshot({path:'screens/'+device+'-'+name+'.png',animations:'disabled',timeout:15000});\n        writeFileSync('screens/report.json',JSON.stringify(results,null,2));\n    };\n    const paths=[['browse','/browse'],['preview','/preview/'+item.id],['reader','/read/'+item.id],['library','/library/my-list'],['notes','/notes'],['ask','/ask'],['asknotes','/ask?scope=notes'],['settings','/settings']];\n    const guests=await browser.newContext({baseURL: origin,ignoreHTTPSErrors:true});\n    const guest=await guests.newPage();\n    const problems=[];\n    const fixture=async (tab,device,name,path)=>{\n        try{\n            const response=await tab.goto(path,{waitUntil:'load'});\n            assert.equal(response.status(),200);\n            if(name==='ask')await tab.getByRole('textbox',{name:'Ask a question about your library'}).waitFor();\n            if(name==='reader')await tab.getByRole('button',{name:'Open notes drawer'}).first().waitFor();\n            await tab.waitForTimeout(600);\n            if(name==='admin'||name==='content')assert.equal(new URL(tab.url()).pathname,path);\n            await scan(tab,device,name);\n            if(name==='browse'){\n                const skip=tab.getByRole(\"button\",{name:\"Skip tour\"});\n                if(await skip.isVisible()){await skip.click();await skip.waitFor({state:'hidden'});await tab.waitForTimeout(800);}\n                await scan(tab,device,'catalogue');\n            }\n            if(name==='ask'||name==='asknotes'){\n                const field=tab.getByRole('textbox',{name:name==='ask'?'Ask a question about your library':'Ask a question about these notes'}).first();\n                await field.fill('How can I apply this to practice?',{timeout:7000});\n                let sent=0;\n                const url=name==='ask'?'**/api/chat':'**/api/chat/notes';\n                const fail=async r=>{sent++;await r.fulfill({status:503,json:{error:'Offline fixture'}})};\n                await tab.route(url,fail);\n                await tab.getByRole('button',{name:name==='ask'?'Send message':'Send notes question',exact:true}).first().click({timeout:8000});\n                await tab.getByRole('button',{name:'Try again',exact:true}).first().waitFor({timeout:8000});\n                await scan(tab,device,name+'-failure');\n                console.log('RETRY',device,name,'requests',sent,'announced',await tab.locator('[role=status],[role=alert],[aria-live]').evaluateAll(es=>es.some(e=>/failed|try again|went wrong|error|could not|unavailable/i.test(e.textContent))));\n                assert.equal(sent,1);\n                await tab.unroute(url,fail);\n            }\n            if(name==='reader'){\n                const section=tab.locator('[data-reader-segment-id=\"'+sections[1].id+'\"] > button');\n                if((await section.getAttribute('aria-expanded'))==='false')await section.click();\n                const passageText=tab.locator('[data-segment-id=\"'+sections[1].id+'\"] p').filter({hasText:'The Continue action'}).first();\n                await passageText.click({position:{x:24,y:14}});\n                await tab.getByRole('group',{name:'Passage actions'}).getByRole('button',{name:'Ask AI',exact:true}).click();\n                const field=tab.getByRole('textbox',{name:'Ask about this passage'});\n                await field.fill('Is this the right way to practice?');\n                await scan(tab,device,'passage');\n                await tab.keyboard.press('Escape');\n                await expect(field).toHaveCount(0);\n                await tab.waitForTimeout(400);console.log('RESTORE',device,await tab.evaluate(()=>document.activeElement.tagName));\n            }\n        }catch(e){console.log('PROBE ERROR',device,name,e.message.slice(0,260));problems.push([device,name]);}\n    };\n    for (const tab of [guest,reader,library]) {\n        await tab.addInitScript({path:'node_modules/axe-core/axe.min.js'});\n        await tab.emulateMedia({reducedMotion:'reduce'});\n    }\n    for(const [device,tab] of [['phone',reader],['desktop',library]]){\n        await guest.setViewportSize(tab.viewportSize());\n        await fixture(guest,device,'landing','/');\n        for(const [name,path] of paths)await fixture(tab,device,name,path);\n    }\n    await guests.close();\n    checked(await admin.from('profiles').update({role:'admin'}).eq('id',userId).select('id').single());\n    for(const [device,tab] of [['phone',reader],['desktop',library]]){\n        await fixture(tab,device,'admin','/admin');\n        await fixture(tab,device,'content','/admin/content');\n    }\n    console.log('SCAN SUMMARY',results.length,JSON.stringify(problems),results.reduce((n,r)=>n+r.violations.filter(v=>v.i==='critical').length,0),'critical');\n    assert.deepEqual(problems,[]);\n");
const servers=[];
await db.connect();
try {
    assert.equal((await db.query('SELECT count(*)::int AS n FROM auth.users')).rows[0].n,0);
    // Fixture for the local spend ledger. No valid provider credentials in the job.
    const changed=await db.query('UPDATE private.ai_spend_policy SET enabled=true,daily_limit_microusd=1000000 WHERE singleton AND NOT enabled AND daily_limit_microusd=0');
    assert.equal(changed.rowCount,1);
    const serverEnv={...env,ADMIN_ALLOWED_IPS:'127.0.0.1',NODE_ENV:'production',VERCEL:'1',PLAYWRIGHT_TEST:'0',
      NEXT_PUBLIC_SITE_URL:origin,NEXT_PUBLIC_APP_URL:origin,
      NOTES_REPLAY_KEYS:JSON.stringify({encryptionCurrent:'ci',fingerprintCurrent:'ci',encryption:{ci:key()},fingerprint:{ci:key()}}),
      ANONYMOUS_ACTIVITY_SECRET:key(),UPSTASH_REDIS_REST_URL:'https://redis.invalid',UPSTASH_REDIS_REST_TOKEN:'offline-only',
      OPENAI_API_KEY:'offline-only',GEMINI_API_KEY:'offline-only'};
    for (const args of [['--import','./.github/p6-ux/services.mjs','node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port','3100'],['.github/p6-ux/loopback.mjs']]) {
        servers.push(spawn(process.execPath,args,{env:serverEnv,stdio:['ignore','inherit','inherit']}));
    }
    for(let i=0;i<60;i++){
       if(servers.some(s=>s.exitCode!==null))throw new Error('Loopback server failed');
       const probe=await fetch('http://127.0.0.1:3100/window.svg').catch(()=>null);
       if(probe?.ok)break;
       await sleep(500);
    }
    writeFileSync('.github/p6-ux/telemetry-local','1',{flag:'wx'});
    writeFileSync(script,withFinish,{flag:'wx',mode:0o600});
    env.P1_APP_URL=origin;env.P1_CONTENT_ID='11111111-1111-4111-8111-111111111111';
    await import('../../'+script);
    assert.equal((await db.query('SELECT count(*)::int AS n FROM auth.users')).rows[0].n,0);
    console.log('PASS All three P1 assertions with offline embeddings. Live provider checks pending.');

    assert.equal((await db.query("SELECT count(*)::int AS n FROM public.user_ai_insights")).rows[0].n,0);
    console.log("PASS No disposable users or saved replies remain");
} finally {
    for(const child of servers)child.kill('SIGTERM');
    rmSync(script,{force:true});
    await db.end();
}
