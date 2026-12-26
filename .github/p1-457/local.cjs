const http=require('node:http')
http.createServer((req,res)=>{
 req.resume()
 const path=req.url.split('?')[0]
 const status=path==='/ready'?200:req.method==='GET'?404:path.startsWith('/flags')?401:200
 res.writeHead(status,{'Content-Type':'application/json'})
 res.end(status===200?'{"status":1}':'{}')
}).listen(3334,'127.0.0.1')
