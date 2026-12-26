const dc = require('node:diagnostics_channel')
const fs = require('node:fs')
const emit = (...args) => fs.appendFileSync('/tmp/reader-events.log', [Date.now(),...args].join(' ')+'\n')
dc.subscribe('http.server.request.start',({request:req,response:res})=>{
  const path=req.url.split('?')[0]
  if (!path.startsWith('/api/') && !path.startsWith('/flux/')) return
  const which=path.startsWith('/flux/')?'flux':path.replace(/[0-9a-f-]{16,}/gi,'ID').slice(0,70).replace(/[^a-zA-Z0-9\/-]/g,'')
  const start=Date.now()
  emit('in',req.method,which)
  res.on('close',()=>emit('out',req.method,which,res.statusCode,Date.now()-start))
})
const ids=new WeakMap()
dc.subscribe('undici:request:create',({request:r})=>{
 if (!r.origin?.toString().includes('127.0.0.1:54321'))return
 const name=r.path.split('?')[0]
 if (!/^\/(rest|auth)\/v1\/(rpc\/)?[a-z_]+$/.test(name)) return
 ids.set(r,{name,start:Date.now()})
 emit('db',r.method,name)
})
dc.subscribe('undici:request:headers',({request:r,response})=>{
 const t=ids.get(r)
 if(t)emit('db-end',r.method,t.name,response.statusCode,Date.now()-t.start)
})
