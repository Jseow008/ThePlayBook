// Only loaded in the isolated CI process. No hosted keys or production database.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

const local = 'http://127.0.0.1:54321';
assert.equal(process.env.NEXT_PUBLIC_SUPABASE_URL, local);
assert.equal(process.env.GEMINI_API_KEY, 'offline-only');
assert.equal(process.env.OPENAI_API_KEY, 'offline-only');
assert.equal(process.env.UPSTASH_REDIS_REST_URL, 'https://redis.invalid');
const network = globalThis.fetch;
const encoded = x => typeof x === 'string' ? Buffer.from(x).toString('base64') : Array.isArray(x) ? x.map(encoded) : x;
function redis(command) {
    const [verb, ...args] = command;
    // Same Redis scripts and counters as the deployed limiter, via a local CLI transport.
    assert(['evalsha', 'eval', 'script', 'hincrby', 'expire', 'pexpire', 'zadd', 'hset', 'zincrby', 'zremrangebyscore', 'get', 'set'].includes(verb.toLowerCase()));
    const raw = execFileSync('docker', ['exec','p1-redis','redis-cli','--json',verb,...args.map(String)], {encoding:'utf8'}).trim();
    if (raw.includes('NOSCRIPT')) return {error: 'NOSCRIPT No matching script. Please use EVAL.'};
    const result = JSON.parse(raw);
    if (result?.error) throw new Error('Local Redis command failed');
    return {result:encoded(result)};
}
globalThis.fetch = async (input, init) => {
    const url = new URL(input.url ?? input);
    if (['127.0.0.1','localhost','[::1]'].includes(url.hostname)) {
        const r=await network(input,init);
        if (url.pathname==='/rest/v1/user_highlights' && !r.ok) {
           const body=await r.clone().json().catch(()=>null);
           console.log('STORE_ERROR',r.status,/^[A-Z0-9]{5,10}$/.test(body?.code)?body.code:'other');
        }
        return r;
    }
    if (url.hostname === 'redis.invalid') {
        const body = await new Request(input,init).json();
        return Response.json(Array.isArray(body[0]) ? body.map(redis) : redis(body));
    }
    if (url.hostname === 'generativelanguage.googleapis.com' && /\/gemini-embedding-001:(batchEmbedContents|embedContent)$/.test(url.pathname)) {
        const body = await new Request(input,init).json();
        // Single-note fixture. No note content, ID, selection or answer is supplied by this double.
        const vector = {values: [1,...Array(767).fill(0)]};
        console.log('Offline 768-dimensional embedding batch',body.requests?.length ?? 1);
        return Response.json(body.requests ? {embeddings: body.requests.map(()=>vector)} : {embedding:vector});
    }
    throw new Error('External request not allowed in this test');
};
