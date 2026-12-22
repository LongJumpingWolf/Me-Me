// Static server that applies vercel.json headers, so tests see what production serves.
// static server that applies vercel.json headers, for realistic testing
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'..','..');
const cfg=JSON.parse(fs.readFileSync(path.join(ROOT,'vercel.json'),'utf8'));
const MIME={'.html':'text/html','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
const re=src=>new RegExp('^'+src.replace(/\(\.\*\)/g,'.*')+'$');
exports.start=()=>new Promise(res=>{const srv=http.createServer((q,r)=>{
  const u=decodeURIComponent(q.url.split('?')[0]);let p=u==='/'?'/index.html':u;
  const f=path.resolve(path.join(ROOT,p));
  const H={'content-type':MIME[path.extname(f)]||'application/octet-stream'};
  for(const h of cfg.headers)if(re(h.source).test(u))for(const k of h.headers)H[k.key.toLowerCase()]=k.value;
  if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404,H);return r.end('nf')}
  r.writeHead(200,H);fs.createReadStream(f).pipe(r)});
  srv.listen(0,'127.0.0.1',()=>res({srv,base:'http://127.0.0.1:'+srv.address().port}))});
