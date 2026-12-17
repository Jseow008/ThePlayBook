// Time-limited Preview check for the provider modules in PR 448.
// No database, personal data, environment dump or incoming HTTP endpoint.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const crypto = require('node:crypto')
const log = (stage, data) => console.log('P1_VERIFY ' + stage + ' ' + JSON.stringify(data))
const offline = process.argv[2] === '--offline'
const { VERCEL_ENV, VERCEL_GIT_COMMIT_REF } = process.env
const expires = Date.parse('2026-12-17T16:36:00Z')
if (!offline && (VERCEL_ENV !== 'preview' || VERCEL_GIT_COMMIT_REF !== 'codex/phase4-provider-check-448' || Date.now() >= expires)) {
  log('SKIP', {reason:'outside authorised preview window'})
  process.exit(0)
}
const inputs = {
  'personal-evidence-selector':'f8fa5480f60166ac005cefa8183cae5a760b72dc',
  'personal-evidence-ranking':'e28877d0d8e51bcda5edda78e69b9ff9fb7deab0',
  'personal-evidence-indexer':'8d836a8b607e142dc7a31520794a5eea47f6ce8b',
  'interactive-ai':'4e41d6956d63b65351b39eb52acad704ee5683cf',
}
for (const [file, hash] of Object.entries(inputs)) {
  const source = fs.readFileSync('lib/server/'+file+'.ts')
  assert.equal(crypto.createHash('sha1').update('blob '+source.length+'\0').update(source).digest('hex'), hash)
}
const original = 'My lantern pause is to write a short question before answering.'
const revised = 'My lantern pause is to draw a violet triangle before replying.'
const highlight = 'A Reliable First Section'
const query = 'Quote my exact note about the lantern pause.'
const selection = {
  question: 'Which drawing helps me take a moment before responding to someone?',
  candidates: [
    { id:'highlight:test-a', type:'highlight', title:'Exercise', fields:[{name:'noteBody',text:'Take the long route home after an evening walk.'}] },
    { id:'highlight:test-b', type:'highlight', title:'Communication', fields:[{name:'noteBody',text:revised}] }
  ]
}
const nativeFetch = globalThis.fetch
let g = 0, o = 0
const statuses = []
globalThis.fetch = async (resource, opts = {}) => {
  const url = new URL(resource.url || resource)
  const body = opts.body || (resource.clone && await resource.clone().text())
  assert.equal(typeof body, 'string')
  assert.equal(opts.method || resource.method, 'POST')
  const request = JSON.parse(body)
  let service
  if (url.origin === 'https://generativelanguage.googleapis.com') {
    assert.equal(url.pathname,'/v1beta/models/gemini-embedding-001:batchEmbedContents')
    assert.ok(++g <= 3 && request.requests.length <= 2 && Buffer.byteLength(body) <= 1600)
    for (const item of request.requests) {
      assert.equal(item.outputDimensionality, 768)
      assert.equal(item.content.parts.length, 1)
      assert.ok([original, revised, highlight, query].includes(item.content.parts[0].text))
    }
    service = 'embedding'
  } else {
    assert.equal(url.origin+url.pathname,'https://api.openai.com/v1/responses')
    assert.equal(request.model,'gpt-6-luna')
    assert.equal(request.store,false)
    assert.ok(++o === 1 && request.max_output_tokens <= 1600 && Buffer.byteLength(body) < 40000)
    service = 'selection'
  }
  if (offline) {
    statuses.push([service,0])
    if (service === 'embedding') return Response.json({embeddings:request.requests.map(()=>({values:Array(768).fill(1)}))})
    return Response.json({error:{message:'offline transport check'}},{status:400})
  }
  const response = await nativeFetch(resource,{...opts,redirect:'error',signal:AbortSignal.any([opts.signal,AbortSignal.timeout(22000)].filter(Boolean))})
  statuses.push([service,response.status])
  log('HTTP',{service,status:response.status})
  return response
}
const { createIndexEmbedder } = require('../../lib/server/personal-evidence-indexer.ts')
const { createGooglePersonalEvidenceEmbedder } = require('../../lib/server/personal-evidence-ranking.ts')
const { selectPersonalEvidence,buildPersonalEvidenceSelectionRequest } = require('../../lib/server/personal-evidence-selector.ts')
const { INTERACTIVE_AI_MODEL } = require('../../lib/server/interactive-ai.ts')
assert.equal(INTERACTIVE_AI_MODEL,'gpt-6-luna')
const {request} = buildPersonalEvidenceSelectionRequest(selection)
assert.ok(Buffer.byteLength(request.system+request.prompt)<30000 && request.maxOutputTokens<=1600)
if (offline) {
  process.env.OPENAI_API_KEY='fixture'
  process.env.GEMINI_API_KEY='fixture'
}
const check = v => assert.ok(v?.length===768 && v.every(Number.isFinite) && Math.hypot(...v)>0)
const cosine = (a,b) => a.reduce((s,x,i)=>s+x*b[i],0)/Math.hypot(...a)/Math.hypot(...b)
let phase='start'
async function google() {
  phase='index'
  assert.ok(process.env.GEMINI_API_KEY)
  const embed=createIndexEmbedder(process.env.GEMINI_API_KEY)
  const [h1,before]=await embed([highlight,original],AbortSignal.timeout(22000))
  check(h1); check(before)
  phase='edit'
  const [h2,after]=await embed([highlight,revised],AbortSignal.timeout(22000))
  check(h2); check(after)
  phase='query'
  const [q]=await createGooglePersonalEvidenceEmbedder(process.env.GEMINI_API_KEY)([query],{signal:AbortSignal.timeout(22000)})
  check(q)
  assert.equal(g,3)
  if(offline)return
  const score=cosine(after,q)
  const changed=cosine(before,after)<0.999999
  log('GEMINI',{vectors:5,dimensions:q.length,changed,score:Number(score.toFixed(4)),threshold:0.55})
  assert.ok(changed && score>=0.55)
}
async function openai(){
  phase='selection'
  assert.ok(process.env.OPENAI_API_KEY)
  const result=await selectPersonalEvidence(selection)
  assert.equal(o,1)
  assert.ok(result.stats.modelCalled && result.provider==='openai')
  assert.deepEqual(result.ids,['highlight:test-b'])
  log('OPENAI',{matched:true,usage:result.usage})
}
async function run(){
  let failed=0
  for (const task of [google,openai]) {
    try { await task() } catch(e) {
      failed++
      log('CHECK_ERROR',{phase,code:['ERR_ASSERTION','UNAVAILABLE','NOT_CONFIGURED','TIMEOUT','INVALID_SELECTION'].includes(e.code)?e.code:'transport_or_validation'})
    }
  }
  if(offline) {
    assert.ok(g===3 && o===1 && failed===1 && statuses.length===4)
    log('OFFLINE',{g,o})
    return
  }
  const ok=failed===0 && statuses.length===4 && statuses.every(s=>s[1]===200)
  log('RESULT',{ok,g,o,failed})
  if(!ok)process.exitCode=1
}
run().catch(()=>{ log('ERROR',{phase});process.exitCode=1 })
