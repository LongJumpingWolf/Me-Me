// Static server for tests. It applies the headers from vercel.json, so tests see what production serves,
// and it mimics the Supabase sync functions (supabase/sync.sql) in memory so sync can be tested end to end.
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const ROOT=path.resolve(__dirname,'..','..');
const cfg=JSON.parse(fs.readFileSync(path.join(ROOT,'vercel.json'),'utf8'));
const MIME={'.html':'text/html','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
const re=src=>new RegExp('^'+src.replace(/\(\.\*\)/g,'.*')+'$');

const vaults=new Map();
const sha=s=>crypto.createHash('sha256').update(String(s),'utf8').digest('hex');
const HEX64=/^[0-9a-f]{64}$/;
function rpc(name,a){
  if(name==='meandme_sync_pull'){
    const v=HEX64.test(a.p_id||'')&&vaults.get(a.p_id);
    return v?{found:true,rev:v.rev,blob:v.blob,updated_at:new Date().toISOString()}:{found:false};
  }
  if(name==='meandme_sync_push'){
    const{p_id,p_auth,p_base_rev,p_blob}=a;
    if(!HEX64.test(p_id||'')||typeof p_auth!=='string'||p_auth.length<32||typeof p_blob!=='string'||!p_blob||p_blob.length>1500000||!Number.isInteger(p_base_rev)||p_base_rev<0)return{ok:false,error:'invalid'};
    const v=vaults.get(p_id);
    if(!v){if(p_base_rev!==0)return{ok:false,error:'conflict',rev:0};vaults.set(p_id,{auth:sha(p_auth),blob:p_blob,rev:1});return{ok:true,rev:1}}
    if(sha(p_auth)!==v.auth)return{ok:false,error:'auth'};
    if(v.rev!==p_base_rev)return{ok:false,error:'conflict',rev:v.rev,blob:v.blob};
    v.blob=p_blob;v.rev++;return{ok:true,rev:v.rev};
  }
  if(name==='meandme_sync_delete'){
    const v=HEX64.test(a.p_id||'')&&vaults.get(a.p_id);
    if(v&&typeof a.p_auth==='string'&&a.p_auth.length>=32&&sha(a.p_auth)===v.auth){vaults.delete(a.p_id);return{ok:true}}
    return{ok:false};
  }
  return null;
}

exports.start=()=>new Promise(res=>{
  const srv=http.createServer((q,r)=>{
    const u=decodeURIComponent(q.url.split('?')[0]);
    if(q.method==='POST'&&u.startsWith('/rest/v1/rpc/')){
      let body='';q.on('data',d=>body+=d);
      q.on('end',()=>{
        let out=null;try{out=rpc(u.split('/').pop(),JSON.parse(body||'{}'))}catch(_){}
        r.writeHead(out?200:404,{'content-type':'application/json'});r.end(JSON.stringify(out||{code:'PGRST202',message:'Could not find the function'}));
      });
      return;
    }
    if(u==='/__vaults'){r.writeHead(200,{'content-type':'application/json'});return r.end(JSON.stringify([...vaults.entries()].map(([id,v])=>({id,rev:v.rev,blob:v.blob}))))}
    const p=u==='/'?'/index.html':u;
    const f=path.resolve(path.join(ROOT,p));
    const H={'content-type':MIME[path.extname(f)]||'application/octet-stream'};
    for(const h of cfg.headers)if(re(h.source).test(u))for(const k of h.headers)H[k.key.toLowerCase()]=k.value;
    if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404,H);return r.end('nf')}
    r.writeHead(200,H);fs.createReadStream(f).pipe(r);
  });
  srv.listen(0,'127.0.0.1',()=>{
    const port=srv.address().port;
    // two origins, same server: separate localStorage per origin = two "devices"
    res({srv,base:'http://127.0.0.1:'+port,baseB:'http://localhost:'+port,vaults});
  });
});
