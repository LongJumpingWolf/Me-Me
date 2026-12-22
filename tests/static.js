// Fast checks that need no browser: files exist, the service worker caches what the page loads,
// the manifest is valid, and the inline script parses.
const fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(ROOT,f),'utf8');
let bad=0;const t=(n,c,d)=>{console.log((c?'ok   ':'FAIL ')+n+(d?'  '+d:''));if(!c)bad++};

const html=read('index.html');
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
t('inline script parses',(()=>{try{scripts.forEach(s=>new Function(s));return scripts.length>0}catch(e){console.log('   ',e.message);return false}})());
t('no third-party scripts (nothing unpinned or blockable)',!/<script[^>]+src="https?:/i.test(html));

// every local file the page references must exist
const refs=[...html.matchAll(/(?:src|href)="(?!https?:|#|data:)([^"]+)"/g)].map(m=>m[1]);
refs.forEach(r=>t('referenced file exists: '+r,fs.existsSync(path.join(ROOT,r.split('?')[0]))));

// service worker precache list must exist and cover the page's own files
const sw=read('sw.js');
const assets=[...sw.match(/const ASSETS = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map(m=>m[1]);
assets.forEach(a=>t('precached file exists: '+a,a==='./'||fs.existsSync(path.join(ROOT,a))));
refs.forEach(r=>t('service worker caches '+r,assets.includes(r.replace(/^\.\//,''))));

// manifest
const man=JSON.parse(read('manifest.webmanifest'));
t('manifest has name, start_url, standalone display',!!man.name&&!!man.start_url&&man.display==='standalone');
(man.icons||[]).forEach(i=>{
  const f=path.join(ROOT,i.src),ok=fs.existsSync(f);
  let dim='';if(ok){const b=fs.readFileSync(f);dim=b.readUInt32BE(16)+'x'+b.readUInt32BE(20)}
  t('manifest icon '+i.src+' is a real '+i.sizes+' PNG',ok&&dim===i.sizes,dim);
});
(man.shortcuts||[]).forEach(s=>{
  const v=new URL(s.url,'http://x/').searchParams.get('view');
  t('shortcut '+s.name+' maps to a real view',['today','upcoming','board','progress','settings','new'].includes(v),String(v));
});

// secrets must never be committed
const ignore=read('.gitignore');
t('.env files are git-ignored',/^\.env\*?$/m.test(ignore));
t('no service-role key in the repo',!/service_role/i.test(read('supabase-config.js')));

console.log(bad?'\nFAILURES: '+bad:'\nSTATIC CHECKS PASS');process.exit(bad?1:0);
