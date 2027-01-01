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
  .replace("const original =", "assert.equal(sessions.size,2); console.log('Application snapshot 429 responses',snapshotFailures); const checkLimit=await library.evaluate(async()=> (await fetch('/api/account-data/snapshots',{method:'POST'})).status); assert.equal(checkLimit,429); console.log('PASS Explicit snapshot availability probe returned 429'); const original =")
  .replace("await page.getByRole('button', { name: 'Ask',",`const stored=checked(await admin.from('user_highlights').select('note_body').eq('user_id',userId).single());
    assert.equal(stored.note_body,edited);
    console.log('PASS Note persisted and indexed after mobile Save during HTTP 429');
    await page.getByRole('button', { name: 'Ask',`)
  .replace("assert.equal(answer.status(), 200", "assert.equal(sessions.size,3); assert.equal(answer.status(), 200")
  .replace("if (userId) checked(await admin.auth.admin.deleteUser(userId));",`if(userId){ checked(await admin.auth.admin.deleteUser(userId)); console.log('PASS Disposable account removed'); }`);
assert(proof.includes("console.log('PASS Ask quoted the edited note and its citation opened the same text.');"));
const timed=proof.replace('const [save] =','const startedSave=performance.now();const [save] =')
.replace("assert(save.ok()", "console.log('LAB NoteSaveMs',Math.round(performance.now()-startedSave));assert(save.ok()")
.replace("const [answer] =", "const startedAsk=performance.now();const [answer] =")
.replace("const [citation] =", "console.log('LAB AskToVisibleCitationMs',Math.round(performance.now()-startedAsk));const [citation] =");
const withFinish=timed.replace("console.log('PASS Ask quoted the edited note and its citation opened the same text.');", "console.log('PASS Ask quoted the edited note and its citation opened the same text.');await citation.close();const {verify}=await import('../../.github/p6-ux/matrix.mjs');await verify({admin,userId,origin,library,checked,email,password});");
const servers=[];
await db.connect();
try {
    assert.equal((await db.query('SELECT count(*)::int AS n FROM auth.users')).rows[0].n,0);
    // Fixture for the local spend ledger. No valid provider credentials in the job.
    const changed=await db.query('UPDATE private.ai_spend_policy SET enabled=true,daily_limit_microusd=1000000 WHERE singleton AND NOT enabled AND daily_limit_microusd=0');
    assert.equal(changed.rowCount,1);
    env.HEALTH_CHECK_SECRET=key();
    const serverEnv={...env,NEXT_PUBLIC_SENTRY_DSN:'https://offline@127.0.0.1/1',ADMIN_ALLOWED_IPS:'127.0.0.1',NODE_ENV:'production',VERCEL:'1',PLAYWRIGHT_TEST:'0',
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
    console.log('PASS All three P1 assertions with offline embeddings. AI configuration unchanged.');

    assert.equal((await db.query("SELECT count(*)::int AS n FROM public.user_ai_insights")).rows[0].n,0);
    console.log("PASS No disposable users or saved replies remain");
    await (await import("./lab.mjs")).sample(origin);
} finally {
    for(const child of servers)child.kill('SIGTERM');
    rmSync(script,{force:true});
    await db.end();
}
