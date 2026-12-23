// End-to-end tests in a real headless Chrome, against a local server that applies vercel.json headers.
// Run: node tests/e2e.js        (set CHROME=/path/to/chrome if it is not found automatically)
const {launch}=require('./lib/browser.js'),{start}=require('./lib/server.js');
let bad=0;const t=(n,c,d)=>{console.log((c?'ok   ':'FAIL ')+n+(d!==undefined&&d!==''?'  '+d:''));if(!c)bad++};

(async()=>{
  const {srv,base}=await start();const b=await launch();const ev=x=>b.eval(x);
  try{
    /* ---- boot, CSP, rendering ---- */
    await b.send('Network.enable');await b.size(1280,800);await b.goto(base+'/');
    t('app renders text, not source code',await ev(`(()=>{const x=document.querySelector('#root').innerText;return x.length>100&&!x.includes('function v')&&!x.includes('\${')})()`));
    t('no console errors or CSP violations on boot',b.logs.length===0,JSON.stringify(b.logs));
    t('boots to Today',await ev(`view`)==='today');

    /* ---- first run: a clear choice, never silent demo data ---- */
    t('first run shows the welcome choice and no tickets',await ev(`!!document.querySelector('.welcome')&&S.tasks.length===0`));
    await b.click('[data-a=welcomestart]');await b.wait(100);
    t('"clean slate" dismisses the welcome and stays empty',await ev(`!document.querySelector('.welcome')&&S.tasks.length===0&&S.welcome===false`));
    await ev(`localStorage.clear()`);await b.goto(base+'/');
    await b.click('[data-a=welcomesample]');await b.wait(150);
    t('"sample data" loads tickets, flagged as sample',await ev(`S.tasks.length>5&&S.demo===true&&S.tasks.every(t=>t.demo)`));


    /* ---- the plan's last row is work, and rows never poke out of the rounded card ---- */
    await ev("view='today';render()");
    t('the plan never ends on a break band',await ev("(()=>{const l=document.querySelector('.plan>li:last-child');return !!l&&!l.classList.contains('brk')})()"));
    t('plan rows are clipped to the card corners',await ev("(()=>{const p=document.querySelector('.plan'),cs=getComputedStyle(p);return cs.overflow==='hidden'&&parseFloat(cs.borderBottomLeftRadius)>0})()"));
    t('no plan row extends past the card edge',await ev("(()=>{const c=document.querySelector('.plan').closest('.card').getBoundingClientRect();return [...document.querySelector('.plan').children].every(r=>{const b=r.getBoundingClientRect();return b.left>=c.left-1&&b.right<=c.right+1&&b.bottom<=c.bottom+1})})()"));

    /* ---- every view renders cleanly at desktop and phone width ---- */
    for(const [w,h,m] of [[1280,800,false],[390,844,true],[360,740,true]]){
      await b.size(w,h,m);
      for(const v of ['today','upcoming','board','progress','settings']){
        await ev(`view='${v}';render()`);await b.wait(120);
        const o=await ev(`({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth,txt:document.querySelector('#root').innerText})`);
        t(`${v} @${w}px renders, no sideways scroll`,o.sw<=o.cw&&o.txt.length>50&&!o.txt.includes('${'),o.sw>o.cw?`${o.sw}>${o.cw}`:'');
      }
    }
    t('no errors while rendering views',b.logs.length===0,JSON.stringify(b.logs));
    /* phone: dialogs must rise above the bottom nav and the plan must not waste width */
    await b.size(390,844,true);await ev(`view='today';render()`);
    t('phone: dialog layer sits above the nav dock',await ev(`+getComputedStyle(document.querySelector('#modal')).zIndex>+getComputedStyle(document.querySelector('.rail')).zIndex`));
    t('phone: nav dock fills its width (5 items, no empty slot)',await ev(`(()=>{const r=document.querySelector('.rail').getBoundingClientRect(),n=[...document.querySelectorAll('.rail .nv')].map(e=>e.getBoundingClientRect());return n.length===5&&Math.abs(n[4].right-r.right)<12`+`})()`));
    t('phone: plan titles get most of the row',await ev(`(()=>{const e=document.querySelector('.pr .ti').getBoundingClientRect();return e.width>280})()`));
    await b.size(1280,800);

    /* ---- creating, undoing, completing, timing ---- */
    await ev(`view='today';render()`);
    const n0=await ev(`S.tasks.length`);
    await b.click('[data-a=new]');await b.wait(150);
    t('new-ticket modal opens',await ev(`document.querySelector('#modal').classList.contains('on')`));
    await ev(`document.querySelector('#m_t').value='Test ticket <b>x</b>';document.querySelector('#m_e').value='25'`);
    await b.click('[data-a=savetask]');await b.wait(150);
    t('saving a ticket works',await ev(`S.tasks.length`)===n0+1,b.logs.join(' '));
    t('ticket titles are escaped in the page',!(await ev(`document.body.innerHTML.includes('<b>x</b>')`)));
    await ev(`undo()`);t('undo removes the ticket',await ev(`S.tasks.length`)===n0);
    await ev(`redo()`);t('redo restores it',await ev(`S.tasks.length`)===n0+1);
    const id=await ev(`S.tasks.find(x=>x.title.startsWith('Test ticket')).id`);
    const st=()=>ev(`S.tasks.find(x=>x.id===${JSON.stringify(id)}).status`);
    await ev(`complete(${JSON.stringify(id)})`);t('finishing a ticket marks it done',await st()==='done');
    await ev(`undo()`);t('undo reopens it',await st()!=='done');
    await ev(`startTimer(${JSON.stringify(id)})`);t('timer starts',await ev(`!!S.timer`));
    await ev(`stopTimer()`);t('timer stops',await ev(`!S.timer`));
    await ev(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'k',ctrlKey:true}))`);await b.wait(150);
    t('command palette opens with Ctrl+K',await ev(`!!pal`));
    await ev(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))`);
    await b.click('button.i');await b.wait(150);
    t('info (i) popover opens',await ev(`document.querySelector('#pop').innerHTML.length>10`));

    /* ---- accessibility ---- */
    await b.goto(base+'/');await b.click('[data-a=welcomesample]');await b.wait(100);
    for(const [w,h,m] of [[1280,800,false],[390,844,true]]){
      await b.size(w,h,m);
      for(const v of ['today','board','upcoming','progress','settings']){
        await ev("view='"+v+"';render()");await b.wait(120);
        const n=await ev("[...document.querySelectorAll('button')].filter(x=>x.offsetParent!==null&&!(x.textContent.trim()||x.getAttribute('aria-label'))).length");
        t(v+' @'+w+'px: every button has an accessible name',n===0,n?n+' unnamed':'');
      }
    }
    const LABELLED="[...document.querySelectorAll('SCOPE .fld')].every(f=>{const l=f.querySelector(':scope>label'),c=f.querySelector('input:not([type=checkbox]),select,textarea');return !l||!c||(c.id&&l.htmlFor===c.id)})";
    await ev("view='settings';render()");await b.wait(150);
    t('settings fields are tied to their labels',await ev(LABELLED.replace('SCOPE ','')));
    await b.size(1280,800);await ev("view='today';render()");
    await b.click('[data-a=new]');await b.wait(250);
    t('dialog is labelled for screen readers',await ev("!!document.querySelector('.mbox[role=dialog][aria-label=\"New ticket\"]')"));
    t('ticket fields are tied to their labels',await ev(LABELLED.replace('SCOPE','#modal')));
    await ev("(()=>{const f=[...document.querySelectorAll('#modal button,#modal input,#modal select,#modal textarea')].filter(x=>!x.disabled&&x.offsetParent!==null);f[f.length-1].focus();document.dispatchEvent(new KeyboardEvent('keydown',{key:'Tab',bubbles:true,cancelable:true}))})()");
    t('Tab wraps inside an open dialog instead of leaving it',await ev("document.querySelector('#modal').contains(document.activeElement)"));
    await ev("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))");await b.wait(100);
    t('Escape closes the dialog',await ev("!document.querySelector('#modal').classList.contains('on')"));

    /* ---- phone: undo is reachable, touch targets are real ---- */
    await b.size(390,844,true);await ev("view='today';render()");await b.wait(150);
    t('phone: undo and redo are visible in the header',await ev("(()=>{const e=document.querySelector('.hd-undo .btn');return !!e&&e.offsetParent!==null&&e.getBoundingClientRect().width>=38})()"));
    const n1=await ev("S.tasks.length");
    await ev("snap('x');addTask({title:'to undo'});save();render()");
    await b.click('.hd-undo [data-a=undo]');await b.wait(200);
    t('phone: the header undo button undoes the last change',await ev("S.tasks.length")===n1);
    t('phone: plan action buttons are at least 40px tall',await ev("[...document.querySelectorAll('.pr .acts .btn')].every(e=>e.getBoundingClientRect().height>=40)"));
    t('phone: nav items are at least 48px tall',await ev("[...document.querySelectorAll('.rail .nv')].every(e=>e.getBoundingClientRect().height>=48)"));
    await b.size(1280,800);

    /* ---- Cockpit instruments ---- */
    await b.size(1280,800);await b.goto(base+'/');await b.click('[data-a=welcomesample]');await b.wait(150);
    await ev("S.settings.dayEnd='23:59';save();view='today';render()");
    t('Today shows a capacity readout and a 28-segment LED meter',await ev("document.querySelectorAll('.pan .read b').length>0&&document.querySelectorAll('.pan .led:not(.mini):not(.row) i').length===28"));
    t('the capacity readout matches the plan',await ev("document.querySelector('.pan .read b').textContent===hmm(buildPlan().planned)"));
    t('the day bar has one block per planned ticket',await ev("document.querySelectorAll('.dbar b').length===buildPlan().items.length"));
    t('every plan row carries its ticket id',await ev("[...document.querySelectorAll('.pr:not(.fin):not(.cut) .mt .id')].length===buildPlan().items.length"));
    await ev("view='board';render()");
    t('every board day shows a load meter',await ev("document.querySelectorAll('.day-col .led.mini').length===7"));
    await ev("view='upcoming';render()");
    t('every upcoming day shows a load meter',await ev("document.querySelectorAll('.upd .led.row').length===14"));
    await ev("view='progress';render()");
    t('progress leads with a big weekly readout',await ev("/^\\d+:\\d\\d$/.test(document.querySelector('.bigr b').textContent)"));
    await ev("view='settings';render()");
    t('settings offers System, Night and Day',await ev("[...document.querySelectorAll('[data-a=theme]')].map(b=>b.textContent).join()==='System,Night,Day'"));
    await ev("view='today';render();openModal()");await b.wait(100);
    t('new ticket shows a live preview',await ev("!!document.querySelector('#m_prev b')"));
    await ev("document.querySelector('#m_e').value='900';document.querySelector('#m_e').dispatchEvent(new Event('input',{bubbles:true}))");
    t('the preview warns when the effort will not fit today',await ev("/Over today/.test(document.querySelector('#m_prev').textContent)"));
    await ev("closeModal()");
    await ev("startTimer(S.tasks.find(x=>x.status!=='done').id);focusOpen=true;paintTimer()");await b.wait(100);
    t('focus mode shows an estimate ruler',await ev("!!document.querySelector('.focus-ruler i')"));
    await ev("stopTimer()");
    await ev("localStorage.clear()");await b.goto(base+'/');await b.click('[data-a=welcomestart]');
    await ev("S.settings.dayEnd='23:59';const t1=addTask({title:'Only one',tier:'flex',est:30});save();complete(t1.id,true);view='today';render()");
    t('finishing everything shows the all-clear state',await ev("!!document.querySelector('.okc')&&/all clear/i.test(document.body.innerText)"));

    /* ---- service worker, offline, installability ---- */
    await b.goto(base+'/');await b.wait(1800);
    t('service worker active',await ev(`navigator.serviceWorker.getRegistration().then(r=>!!(r&&r.active))`));
    t('app shell is precached',await ev(`caches.keys().then(async k=>(await (await caches.open(k[0])).keys()).length)`)>=8);
    await b.send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
    await b.goto(base+'/');await b.wait(700);
    t('loads fully offline',await ev(`document.querySelector('#root').innerText.length>100`));
    await b.send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
    await b.goto(base+'/?view=progress');t('?view= shortcut opens that view',await ev(`view`)==='progress');
    await b.goto(base+'/?view=new');await b.wait(250);t('?view=new opens the ticket modal',await ev(`document.querySelector('#modal').classList.contains('on')`));

    /* ---- data safety ---- */
    await ev(`localStorage.setItem('meandme_v1','{not json')`);await b.goto(base+'/');
    t('unreadable data is preserved, not overwritten',await ev(`localStorage.getItem('meandme_v1_unreadable')==='{not json'`));
    await ev(`localStorage.clear()`);await b.goto(base+'/');await b.click('[data-a=welcomesample]');await b.wait(100);
    await ev(`(()=>{const d=JSON.parse(localStorage.getItem('meandme_v1'));d.tasks.push({...d.tasks[0],id:'zz9',title:'From another tab',no:9999});dispatchEvent(new StorageEvent('storage',{key:'meandme_v1',newValue:JSON.stringify(d)}))})()`);
    t('edits from another tab are picked up',await ev(`S.tasks.some(x=>x.id==='zz9')`));

    /* ---- shared live view must never run payload as code ---- */
    await b.goto(base+'/');
    await ev(`window.shareRpc=async()=>({payload:{n:'<img src=x onerror=window.__xss=1>',subjects:[{id:'a',n:'<b>Sub</b>',color:'#f00'}],history:[{d:'2026-12-20',min:90,done:2,bySubject:{a:90}}],t:[{id:'1',k:'<script>window.__xss=2<\\/script>Task',s:'doing',p:'must',e:60,logged:30,d:'2026-12-25',subject:'a'}]},updated_at:new Date().toISOString()})`);
    await ev(`loadLiveShare('x')`);await b.wait(400);
    t('live view renders',await ev(`document.body.innerText.includes('progress')`));
    t('payload cannot execute script',await ev(`window.__xss===undefined`));
    t('payload is shown as plain text',await ev(`document.body.innerText.includes('<img src=x')`));

    /* ---- production headers ---- */
    const h=await (await fetch(base+'/')).headers,sw=await fetch(base+'/sw.js');
    t('CSP header present',/default-src 'self'/.test(h.get('content-security-policy')||''));
    t('service worker is never cached',/no-store|no-cache/.test(sw.headers.get('cache-control')||''));
    t('clickjacking blocked',h.get('x-frame-options')==='DENY');
  }catch(e){console.log('FAIL '+(e.stack||e.message));bad++}
  finally{console.log(bad?'\nFAILURES: '+bad:'\nE2E CHECKS PASS');b.close();srv.close();process.exit(bad?1:0)}
})();
