// The production CSP upgrades insecure requests. Give the compiled browser
// suite an HTTPS origin without changing Next's build or production headers.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { request } from 'node:http';
import { createServer } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

function temporaryCertificate() {
    const dir = mkdtempSync(join(tmpdir(), 'netflux-e2e-'));
    try {
        const key = join(dir, 'key.pem');
        const cert = join(dir, 'cert.pem');
        execFileSync('openssl', [
            'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
            '-subj', '/CN=127.0.0.1', '-addext', 'subjectAltName=IP:127.0.0.1',
            '-keyout', key, '-out', cert,
        ], { stdio: 'pipe' });
        return { key: readFileSync(key), cert: readFileSync(cert) };
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
}

let simulate=false;
process.on('SIGUSR2',()=>{simulate=true;console.log('Loopback ingress simulation running')});
createServer(temporaryCertificate(), (req, res) => {
    if (req.headers.host !== '127.0.0.1:3443') {
        res.writeHead(400).end();
        return;
    }
    const url = new URL(req.url,'https://127.0.0.1:3443');
  const simulation = simulate;
  if (simulation && ['/_vercel/insights/script.js','/_vercel/speed-insights/script.js'].includes(url.pathname)) {
    res.writeHead(200,{'Content-Type':'application/javascript'}).end('');
    return;
  }
  if(simulation) req.headers['x-vercel-forwarded-for']='2001:db8::457';
  res.on('finish',()=>{
    if(res.statusCode>=400) console.log('LOOPBACK_HTTP',simulation?'sim':'control',res.statusCode,
      url.pathname.startsWith('/_vercel/')?'telemetry':url.pathname.startsWith('/api/')?url.pathname.split('/').slice(0,3).join('/'):'page');
  });
  const upstream = request({
        hostname: '127.0.0.1',
        port: 3100,
        method: req.method,
        path: req.url,
        headers: { ...req.headers, 'x-forwarded-proto': 'https', 'x-forwarded-port': '3443' },
    }, response => {
        res.writeHead(response.statusCode, response.headers);
        response.on('error', () => res.destroy());
        response.pipe(res);
    });
    upstream.on('error', () => {
        if (res.headersSent) res.destroy();
        else res.writeHead(502).end();
    });
    res.on('close', () => upstream.destroy());
    req.pipe(upstream);
}).listen(3443, '127.0.0.1');
