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
        extraHTTPHeaders: { 'x-vercel-forwarded-for':'2001:db8::456' },`)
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
  .replace("await library.goto('/library/my-list');",`// Prove the same fresh browser has an active 429 route. The app normally reads
    // a consistent library directly and only requests snapshots across mixed pages.
    await library.goto('/window.svg');
    const snapshotProbe=await library.evaluate(async()=>{const r=await fetch('/api/account-data/snapshots',{method:'POST',body:'{}',headers:{'content-type':'application/json'}});return [r.status,(await r.json()).error?.code];});
    assert.deepEqual(snapshotProbe,[429,'RATE_LIMITED']); assert.equal(snapshotFailures,1);
    console.log('PASS Explicit browser probe confirmed snapshot creation returns HTTP 429');
    const liveRead=library.waitForResponse(r=>new URL(r.url()).pathname==='/api/account-data/user_library' && r.request().method()==='GET');
    await library.goto('/library/my-list');
    assert.equal((await liveRead).status(),200);
    console.log('PASS Fresh browser loaded the real Library endpoint while snapshots were rate limited');`)
  .replace("const original =", "assert.equal(sessions.size,2); assert(snapshotFailures>0); console.log('App snapshot 429s excluding the separate probe',snapshotFailures-1); const original =")
  .replace("await page.getByRole('button', { name: 'Ask',",`const stored=checked(await admin.from('user_highlights').select('note_body').eq('user_id',userId).single());
    assert.equal(stored.note_body,edited);
    console.log('PASS Note persisted and indexed after mobile Save during HTTP 429');
    await page.getByRole('button', { name: 'Ask',`)
  .replace("assert.equal(answer.status(), 200", "assert.equal(sessions.size,3); assert.equal(answer.status(), 200")
  .replace("if (userId) checked(await admin.auth.admin.deleteUser(userId));",`if(userId){ checked(await admin.auth.admin.deleteUser(userId)); console.log('PASS Disposable account removed'); }`);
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
    for (const args of [['--import','./.github/p1-456/services.mjs','node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port','3100'],['scripts/compiled-test-https.mjs']]) {
        servers.push(spawn(process.execPath,args,{env:serverEnv,stdio:['ignore','inherit','inherit']}));
    }
    for(let i=0;i<60;i++){
       if(servers.some(s=>s.exitCode!==null))throw new Error('Loopback server failed');
       const probe=await fetch('http://127.0.0.1:3100/window.svg').catch(()=>null);
       if(probe?.ok)break;
       await sleep(500);
    }
    assert(proof.includes('Explicit browser probe') && proof.includes('assert(snapshotFailures>0)') && proof.includes('assert.equal(sessions.size,3)') && proof.includes('assert.equal(stored.note_body,edited)'));
    writeFileSync(script,proof,{flag:'wx',mode:0o600});
    env.P1_APP_URL=origin;env.P1_CONTENT_ID='11111111-1111-4111-8111-111111111111';
    await import('../../'+script);
    assert.equal((await db.query('SELECT count(*)::int AS n FROM auth.users')).rows[0].n,0);
    console.log('PASS All three P1 assertions with offline embeddings. Live provider checks pending.');
} finally {
    for(const child of servers)child.kill('SIGTERM');
    rmSync(script,{force:true});
    await db.end();
}
