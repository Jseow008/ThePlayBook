import { chromium } from 'playwright';
const b=await chromium.launch();
try {
for(const origin of ['https://www.netflux.blog','https://netflux-aklfk1cr6-jseow008s-projects.vercel.app']) {
 const ctx=await b.newContext();
 const page=await ctx.newPage();
 const errors=[];
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 await page.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin===origin?r.continue():r.abort());
 try {
  const res=await page.goto(origin+'/read/0a52c5c8-f330-4ada-a164-05047b852444',{waitUntil:'domcontentloaded'});
  const h=res.headers();
  console.log('BASELINE',origin,res.status(),h['content-security-policy']?.includes('upgrade-insecure-requests'),h['content-security-policy-report-only']?.includes('upgrade-insecure-requests'));
  for(const msg of new Set(errors))if(msg.includes('Content Security Policy'))console.log('PUBLIC_CSP',msg.slice(0,128).replace(/[^ a-zA-Z\x27.\-]/g,'_'));
 }catch{console.log('Public comparison unreachable')}
 await ctx.close();
}
}finally{await b.close()}