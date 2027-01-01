import { existsSync } from 'node:fs';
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

createServer(temporaryCertificate(), (req, res) => {
    if (req.headers.host !== '127.0.0.1:3443') {
        res.writeHead(400).end();
        return;
    }
    const path=new URL(req.url,'https://127.0.0.1:3443').pathname;
    if(req.method==='GET' && (path==='/_vercel/insights/script.js'||path==='/_vercel/speed-insights/script.js')){
        if(existsSync('.github/p6-ux/telemetry-local')){
            res.writeHead(200,{'Content-Type':'application/javascript','Cache-Control':'no-store'});
            return res.end('// Offline Vercel telemetry stand-in');
        }
        res.on('finish',()=>console.log('TELEMETRY preflight HTTP',path,res.statusCode,String(res.getHeader('content-type')||'')));
    }
    if(path.startsWith('/flux/')){
        const js=path.endsWith('.js');
        res.writeHead(200,{'Content-Type':js?'application/javascript':'application/json','Cache-Control':'no-store'});
        return res.end(js?'// Offline telemetry':'{"status":1}');
    }
    const proxyApi=path.startsWith('/__loopback/auth/v1/')||path.startsWith('/__loopback/rest/v1/');
    const upstream = request({
        hostname: '127.0.0.1',
        port: proxyApi?54321:3100,
        method: req.method,
        path: proxyApi?req.url.slice('/__loopback'.length):req.url,
        headers: proxyApi?{...req.headers,host:'127.0.0.1:54321',cookie:''}:{ ...req.headers,'x-forwarded-for': '127.0.0.1', 'x-forwarded-proto': 'https', 'x-forwarded-port': '3443' },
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
