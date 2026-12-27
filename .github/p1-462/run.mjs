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
const withFinish=proof.replace("console.log('PASS Ask quoted the edited note and its citation opened the same text.');", "console.log('PASS Ask quoted the edited note and its citation opened the same text.');\n    await citation.close();\n    const p5draft = '  Verify the draft.\\nKeep line two.  ';\n    const p5answers = [];\n    for (const [device,tab] of [['phone',reader], ['desktop',library]]) {\n        console.log('Phase 5', device, 'starting');\n        tab.on('request', req=>{\n            if (new URL(req.url()).pathname.startsWith('/api/chat') && req.method()==='POST') p5answers.push(device);\n        });\n        await tab.goto('/ask');\n        const libraryField = tab.getByRole('textbox',{name:'Ask a question about your library'});\n        await expect(libraryField).toBeVisible({timeout:30000});\n        await libraryField.fill(p5draft);\n        await tab.reload();\n        await expect(libraryField).toHaveValue(p5draft,{timeout:30000});\n        assert.equal(p5answers.length,0);\n        console.log('PASS',device,'Library reload retained exact question without sending');\n        const headers={'x-insight-owner':userId};\n        const post = await tab.request.post('/api/library/insights',{headers,data:{\n            reply_key: JSON.stringify([randomUUID(),randomUUID()]),\n            question:'How do I keep an idea?',answer:'Give it a name.',citations:[],source:{kind:'library'}\n        }});\n        assert.equal(post.status(),201);\n        const {data:reply} = await post.json();\n        const url='/notes?type=insight&insightId='+reply.id;\n        let badRead=false, writes=0;\n        const interception=async route=>{\n            const req=route.request();\n            if (req.method()==='PATCH') {\n                writes++;\n                assert.equal(req.postDataJSON().version,reply.version);\n                assert.equal(req.postDataJSON().id,reply.id);\n                if(writes===1) return route.fulfill({status:503,json:{error:'Fixture save outage'}});\n            }\n            if (badRead && req.method()==='GET') return route.fulfill({status:503,json:{error:'Fixture read outage'}});\n            return route.continue();\n        };\n        await tab.route('**/api/library/insights**',interception);\n        await tab.goto(url);\n        const card = tab.getByRole('article').filter({hasText:reply.question});\n        await card.getByRole('button',{name:'Add note',exact:true}).click();\n        const note = card.getByRole(\"textbox\");\n        const diagnostics = async stage=>{\n            console.log('Editor check',device,stage,JSON.stringify({\n                articles:await card.count(),textareas:await card.locator('textarea').count(),\n                role:await note.count(),label:await card.getByLabel(\"Your note\",{exact:true}).count(),\n                exact:await card.locator('textarea').evaluateAll((els,text)=>els.length===1 && els[0].value===text,p5draft),\n                scopedDraft:await tab.evaluate(()=>Object.keys(sessionStorage).filter(k=>k.startsWith('netflux-insight-draft-v1:')).length),\n                focus: new URL(tab.url()).searchParams.get('insightId')===reply.id\n            }));\n        };\n        await expect(note).toHaveAccessibleName(\"Your note\");\n        await note.fill(p5draft);\n        await diagnostics('before outage');\n        await expect(note).toHaveValue(p5draft);\n        badRead=true;\n        await tab.evaluate(()=>window.dispatchEvent(new Event('focus')));\n        const readError=tab.getByText(/Couldn’t load AI insights/);\n        await expect(readError).toBeVisible();\n        await diagnostics('after focus outage');\n        await expect(note).toHaveValue(p5draft);\n        await expect(tab.getByText('No AI insights found',{exact:true})).toHaveCount(0);\n        badRead=false;\n        await readError.getByRole('button',{name:'Try again'}).click();\n        await expect(readError).toHaveCount(0);\n        await card.getByRole('button',{name:'Save note',exact:true}).click();\n        await expect(card.getByText(/Change not saved/)).toBeVisible();\n        await diagnostics('after failed save');\n        await expect(note).toHaveValue(p5draft);\n        await tab.reload();\n        await expect(note).toHaveValue(p5draft,{timeout:30000});\n        assert.equal(writes,1);\n        assert.equal(new URL(tab.url()).searchParams.get('insightId'),reply.id);\n        await card.getByRole('button',{name:'Save note',exact:true}).click();\n        await expect(card.getByRole('button',{name:'Edit note',exact:true})).toBeEnabled({timeout:15000});\n        assert.equal(writes,2);\n        const found = checked(await client.from('user_ai_insights').select('version,personal_note').eq('id',reply.id).single());\n        assert.equal(found.version,reply.version+1);\n        assert.equal(found.personal_note,p5draft.trim());\n        const ownRead=await tab.request.get('/api/library/insights?id='+reply.id,{headers});\n        assert.equal(ownRead.status(),200);\n        const privateRow=(await ownRead.json()).data;\n        assert.equal(privateRow.length,1);\n        assert.equal(privateRow[0].id,reply.id);\n        assert.equal(privateRow[0].personal_note,p5draft.trim());\n        assert.equal(privateRow[0].version,found.version);\n        console.log('PASS',device,'independent signed-in owner session and application read confirm one edit');\n        await tab.unroute('**/api/library/insights**',interception);\n        const stale = await tab.request.patch('/api/library/insights',{headers,data:{id:reply.id,version:reply.version,note:'Stale write'}});\n        assert.equal(stale.status(),409);\n        await tab.reload();\n        await expect(card.getByRole('button',{name:'Edit note',exact:true})).toBeEnabled({timeout:30000});\n        await expect(note).toHaveCount(0);\n        await expect(card.locator(\"p.whitespace-pre-wrap\").filter({hasText:'Verify the draft.'})).toHaveText(p5draft.trim());\n        console.log('PASS',device,'saved-reply GET 503, PATCH 503, reload, one explicit save, version check, stale PATCH 409 and draft cleanup');\n        await tab.goto('/read/'+item.id);\n        await tab.getByRole('button',{name:'Open notes drawer'}).first().waitFor();\n        const section = tab.locator('[data-reader-segment-id=\"'+sections[1].id+'\"] > button');\n        if ((await section.getAttribute('aria-expanded'))==='false') await section.click();\n        await expect(section).toHaveAttribute('aria-expanded','true');\n        const bodyText = tab.locator('[data-segment-id=\"'+sections[1].id+'\"] p').filter({hasText:'The Continue action'}).first();\n        await bodyText.click({position:{x:24,y:14}});\n        await tab.getByRole('group',{name:'Passage actions'}).getByRole('button',{name:'Ask AI',exact:true}).click();\n        const passageField = tab.getByRole('textbox',{name:'Ask about this passage'});\n        await expect(passageField).toBeVisible({timeout:15000});\n        await passageField.fill(p5draft);\n        const suggestion = tab.getByRole('button',{name:/^Explain this/});\n        const dialogs=[];\n        const dismiss=async dialog=>{dialogs.push(dialog.type());await dialog.dismiss();};\n        tab.on('dialog',dismiss);\n        await suggestion.click();\n        await expect(passageField).toHaveValue(p5draft);\n        await tab.getByRole('button',{name:'New chat',exact:true}).click();\n        await expect(passageField).toHaveValue(p5draft);\n        tab.off('dialog',dismiss);\n        assert.deepEqual(dialogs,['confirm','confirm']);\n        tab.once('dialog', d=>d.accept());\n        await suggestion.click();\n        await expect(passageField).toHaveValue('Explain this passage in simple terms.');\n        assert.equal(p5answers.length,0);\n        console.log('PASS',device,'passage suggestion and New chat cancellation, deliberate replacement, zero automatic AI sends');\n    }\n    assert.equal(checked(await client.from('user_ai_insights').select('id')).length,2);\n    console.log('PASS All Phase 5 desktop and phone checks');\n");
const servers=[];
await db.connect();
try {
    assert.equal((await db.query('SELECT count(*)::int AS n FROM auth.users')).rows[0].n,0);
    // Fixture for the local spend ledger. No valid provider credentials in the job.
    const changed=await db.query('UPDATE private.ai_spend_policy SET enabled=true,daily_limit_microusd=1000000 WHERE singleton AND NOT enabled AND daily_limit_microusd=0');
    assert.equal(changed.rowCount,1);
    const serverEnv={...env,NODE_ENV:'production',VERCEL:'1',PLAYWRIGHT_TEST:'0',
      NEXT_PUBLIC_SITE_URL:origin,NEXT_PUBLIC_APP_URL:origin,
      NOTES_REPLAY_KEYS:JSON.stringify({encryptionCurrent:'ci',fingerprintCurrent:'ci',encryption:{ci:key()},fingerprint:{ci:key()}}),
      ANONYMOUS_ACTIVITY_SECRET:key(),UPSTASH_REDIS_REST_URL:'https://redis.invalid',UPSTASH_REDIS_REST_TOKEN:'offline-only',
      OPENAI_API_KEY:'offline-only',GEMINI_API_KEY:'offline-only'};
    for (const args of [['--import','./.github/p1-462/services.mjs','node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port','3100'],['.github/p1-462/loopback.mjs']]) {
        servers.push(spawn(process.execPath,args,{env:serverEnv,stdio:['ignore','inherit','inherit']}));
    }
    for(let i=0;i<60;i++){
       if(servers.some(s=>s.exitCode!==null))throw new Error('Loopback server failed');
       const probe=await fetch('http://127.0.0.1:3100/window.svg').catch(()=>null);
       if(probe?.ok)break;
       await sleep(500);
    }
    writeFileSync('.github/p1-462/telemetry-local','1',{flag:'wx'});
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
