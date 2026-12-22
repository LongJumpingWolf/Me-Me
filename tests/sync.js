// End-to-end sync tests: two browser origins act as two devices talking to an in-memory Supabase stand-in.
// Run: node tests/sync.js
const {launch}=require('./lib/browser.js'),{start}=require('./lib/server.js');
let bad=0;const t=(n,c,d)=>{console.log((c?'ok   ':'FAIL ')+n+(d!==undefined&&d!==''?'  '+d:''));if(!c)bad++};

(async()=>{
  const {srv,base,baseB,vaults}=await start();const b=await launch();const ev=x=>b.eval(x);
  const A=base+'/',B=baseB+'/';
  const device=async(url)=>{await b.goto(url)};
  const settle=async(ms=1200)=>{for(let i=0;i<12;i++){await b.wait(ms/6);if(!(await ev(`SYNC.busy||!!SYNC.timer&&SYNC.dirty`)))break}};
  const syncNow=async()=>{await ev(`SYNC.dirty=true;syncNow()`);await b.wait(700);await ev(`(async()=>{for(let i=0;i<30&&SYNC.busy;i++)await new Promise(r=>setTimeout(r,100))})()`)};
  const titles=()=>ev(`S.tasks.map(t=>t.title).sort().join('|')`);
  try{
    await b.size(1100,800);
    /* never touch the real backend: every page in this run talks to the local stand-in */
    await b.send('Page.addScriptToEvaluateOnNewDocument',{source:"Object.defineProperty(window,'MEME_SUPABASE',{get:()=>({url:location.origin,anonKey:'test'}),set(){}})"});

    /* ---- code format and key derivation ---- */
    await device(A);
    t('sync codes are 8 groups of 4 and validate',await ev(`(()=>{const c=newSyncCode();return /^([0-9A-HJKMNP-TV-Z]{4}-){7}[0-9A-HJKMNP-TV-Z]{4}$/.test(c)&&validCode(c)})()`));
    t('typing mistakes are forgiven (case, spaces, O/0, I/1)',await ev(`validCode('abcd efgh jkmn pqrs tvwx yz01 2345 6789')&&normCode('O-I-L')==='011'`));
    t('different codes derive different vault ids',await ev(`(async()=>{const a=await deriveKeys(newSyncCode()),c=await deriveKeys(newSyncCode());return a.id!==c.id&&a.id!==a.auth&&/^[0-9a-f]{64}$/.test(a.id)})()`));

    /* ---- device A: create data, turn sync on ---- */
    await b.click('[data-a=welcomestart]');
    await ev(`addTask({title:'Written on A',tier:'flex',est:30});save()`);
    await b.eval(`document.querySelector('[data-a=go][data-v=settings]').click()`);await b.wait(150);
    t('settings offers to turn sync on',await ev(`!!document.querySelector('[data-a=syncon]')`));
    await b.click('[data-a=syncon]');await b.wait(300);
    t('turning sync on shows the code to save',await ev(`document.querySelector('#modal').classList.contains('on')&&/^([0-9A-Z]{4}-){7}[0-9A-Z]{4}$/.test(document.querySelector('#sync_code_show').textContent)`));
    const code=await ev(`syncCfg().code`);
    await ev(`closeModal()`);await settle(2500);await syncNow();
    t('device A uploaded to the server',vaults.size===1);
    t('A reports it is in sync',await ev(`SYNC.state==='ok'`));

    /* ---- the server must never see plaintext ---- */
    const vs=await (await fetch(base+'/__vaults')).json();
    t('server holds only ciphertext (no ticket text)',vs.length===1&&!vs[0].blob.includes('Written on A')&&!Buffer.from(vs[0].blob,'base64').toString('latin1').includes('Written on A'));
    t('vault id is not the code',!vs[0].id.includes(code.replace(/-/g,'').toLowerCase().slice(0,8)));

    /* ---- device B: join with the code ---- */
    await device(B);
    t('device B starts empty with the welcome choice',await ev(`S.tasks.length===0&&S.welcome===true`));
    await ev(`openJoin()`);await ev(`document.querySelector('#sync_code').value=${JSON.stringify(code.toLowerCase())}`);
    await b.click('[data-a=syncconnect]');await b.wait(900);await syncNow();
    t('B received A\'s ticket after connecting',(await titles())==='Written on A');
    t('B kept a pre-sync backup of its own data',await ev(`localStorage.getItem('meandme_v1_presync')!==null`));

    /* ---- edits on both sides merge instead of overwriting ---- */
    await ev(`addTask({title:'Written on B',tier:'must',est:45});const a=S.tasks.find(t=>t.title==='Written on A');a.notes='B was here';save()`);
    await syncNow();
    await device(A);await syncNow();
    t('A received B\'s new ticket',(await titles())==='Written on A|Written on B');
    t('A received B\'s edit to the shared ticket',await ev(`S.tasks.find(t=>t.title==='Written on A').notes==='B was here'`));

    /* ---- the most recent edit to the same ticket wins ---- */
    await ev(`S.tasks.find(t=>t.title==='Written on B').est=99;save()`);await syncNow();
    await device(B);await ev(`S.tasks.find(t=>t.title==='Written on B').est=111;save()`);await syncNow();
    await device(A);await syncNow();
    t('later edit wins on a conflict',await ev(`S.tasks.find(t=>t.title==='Written on B').est`)===111);

    /* ---- deletions propagate and do not come back ---- */
    await ev(`S.tasks=S.tasks.filter(t=>t.title!=='Written on B');save()`);await syncNow();
    await device(B);await syncNow();
    t('a deletion on A removes the ticket on B',(await titles())==='Written on A');
    await ev(`addTask({title:'B only'});save()`);await syncNow();
    await device(A);await syncNow();
    t('deleted tickets do not reappear after later syncs',(await titles())==='B only|Written on A');

    /* ---- undo re-creates, and survives sync ---- */
    await ev(`snap('delete');S.tasks=S.tasks.filter(t=>t.title!=='B only');save()`);await syncNow();
    await ev(`undo()`);await syncNow();
    await device(B);await syncNow();
    t('undoing a delete restores it everywhere',(await titles())==='B only|Written on A');

    /* ---- wrong code, locked out, offline ---- */
    await device(A);
    await ev(`localStorage.removeItem('meandme_v1');localStorage.removeItem('${'meandme_sync_v1'}')`);
    await device(A);
    await ev(`setSyncCfg({code:newSyncCode(),rev:0,joining:true});SYNC.keys=null;syncNow()`);await b.wait(900);
    t('joining with an unknown code is refused, not silently created',await ev(`syncCfg()===null&&SYNC.state==='err'`)&&vaults.size===1);
    await ev(`(async()=>{const k=await deriveKeys('${code}');const r=await shareRpc('meandme_sync_push',{p_id:k.id,p_auth:'x'.repeat(64),p_base_rev:99,p_blob:'zz'});window.__r=r})()`);await b.wait(300);
    t('writing with the wrong auth secret is rejected',(await ev(`window.__r.ok===false&&window.__r.error==='auth'`)));
    await device(A);
    await ev(`setSyncCfg({code:'${code}',rev:0});SYNC.keys=null`);
    await ev(`window.__f=window.fetch;window.fetch=()=>Promise.reject(new TypeError('Failed to fetch'));SYNC.dirty=true;syncNow()`);await b.wait(500);
    t('offline: shows an offline state and keeps working',await ev(`SYNC.state==='offline'`)&&await ev(`S.tasks.length>=0`));
    await ev(`window.fetch=window.__f`);

    /* ---- turning sync off keeps local data; deleting removes the server copy ---- */
    await ev(`addTask({title:'Still here'});save()`);
    await ev(`setSyncCfg({code:'${code}',rev:0});SYNC.keys=null;window.confirm=()=>true;syncDeleteRemote()`);await b.wait(700);
    t('deleting the synced copy empties the server',vaults.size===0);
    t('local data survives deleting the server copy',await ev(`S.tasks.length>0&&syncCfg()===null`));

    const real=b.logs.filter(l=>/supabase.co/.test(l));
    t('no request ever reached the real Supabase project',real.length===0,real.join(' '));
  }catch(e){console.log('FAIL '+(e.stack||e.message));bad++}
  finally{console.log(bad?'\nFAILURES: '+bad:'\nSYNC CHECKS PASS');b.close();srv.close();process.exit(bad?1:0)}
})();
