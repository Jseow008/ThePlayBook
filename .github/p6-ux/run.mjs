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
    const checks=[
      ['responsive-surfaces-authenticated.spec.ts','--grep','notes drawer and audio mini-player','--repeat-each=2'],
      ['responsive-authenticated.spec.ts','--grep','empty-state CTA'],
      ['admin-revision.spec.ts','--project=desktop-chromium','--project=mobile-iphone']
    ];
    for (const args of checks){
      const child=spawn(process.execPath,['node_modules/@playwright/test/cli.js','test','--config=.github/p6-ux/proof.config.ts',...args],{
        stdio:'inherit',env:{...env,RESPONSIVE_LOCAL_AUTH:'1',PLAYWRIGHT_BASE_URL:origin}
      });
      const code=await new Promise(resolve=>child.on('exit',resolve));
      if(code!==0)process.exitCode=1;
      assert.equal((await db.query('SELECT count(*)::int AS n FROM auth.users')).rows[0].n,0);
    }
} finally {
    for(const child of servers)child.kill('SIGTERM');
    await db.end();
}
