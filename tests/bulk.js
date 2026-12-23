// "Schedule many": the date generator, the planner rules for future tickets, the dialog, undo, lapse and scale.
// Run: node tests/bulk.js
const {launch}=require('./lib/browser.js'),{start}=require('./lib/server.js');
let bad=0;const t=(n,c,d)=>{console.log((c?'ok   ':'FAIL ')+n+(d!==undefined&&d!==''?'  '+d:''));if(!c)bad++};

(async()=>{
  const {srv,base}=await start();const b=await launch();const ev=x=>b.eval(x);
  try{
    await b.send('Network.enable');await b.size(1280,800);await b.goto(base+'/');
    await b.click('[data-a=welcomestart]');await b.wait(100);

    /* ---- the generator is a pure function of its config ---- */
    const gen=c=>ev(`genDates(${JSON.stringify(c)})`);
    let r=await gen({mode:'daily',start:'2030-01-01',end:'2030-01-10',n:1});
    t('daily: every day in range',r.dates.length===10&&r.dates[0]==='2030-01-01'&&r.dates[9]==='2030-01-10');
    r=await gen({mode:'daily',start:'2030-01-01',end:'2030-01-31',n:3});
    t('daily every 3 days',r.dates.length===11&&r.dates[1]==='2030-01-04');
    r=await gen({mode:'daily',start:'2030-01-01',count:5,n:1});
    t('a count alone ends the series',r.dates.length===5&&!r.truncated);
    r=await gen({mode:'daily',start:'2030-01-01',end:'2030-01-14',n:1,noWeekends:true});
    t('skip weekends removes Sat and Sun',r.dates.length===10&&r.dates.every(d=>![0,6].includes(new Date(d+'T12:00:00').getDay())));
    r=await gen({mode:'weekly',start:'2030-01-01',end:'2030-01-31',n:1,days:[1,3]});
    t('weekly picks the chosen weekdays',r.dates.length===9&&r.dates.every(d=>[1,3].includes(new Date(d+'T12:00:00').getDay())),r.dates.join(' '));
    r=await gen({mode:'weekly',start:'2030-01-07',end:'2030-02-28',n:2,days:[1]});
    t('weekly every 2 weeks',r.dates.join(',')==='2030-01-07,2030-01-21,2030-02-04,2030-02-18',r.dates.join(','));
    r=await gen({mode:'monthly',start:'2030-01-31',count:4,n:1});
    t('monthly clamps month-ends without drifting',r.dates.join(',')==='2030-01-31,2030-02-28,2030-03-31,2030-04-30',r.dates.join(','));
    r=await gen({mode:'yearly',start:'2028-02-29',count:3,n:1});
    t('yearly handles 29 February',r.dates.join(',')==='2028-02-29,2029-02-28,2030-02-28',r.dates.join(','));
    r=await gen({mode:'dates',dates:['2030-03-05','2030-03-01','2030-03-01'].filter((x,i,a)=>a.indexOf(x)===i)});
    t('custom dates come back sorted',r.dates.join(',')==='2030-03-01,2030-03-05');
    r=await gen({mode:'daily',start:'2030-01-01',end:'2030-01-10',n:1,skip:['2030-01-05']});
    t('skip dates are honoured',r.dates.length===9&&!r.dates.includes('2030-01-05'));
    r=await gen({mode:'daily',start:'2000-01-01',end:'2000-01-10',n:1,min:'2000-01-06'});
    t('dates before the minimum are dropped',r.dates.length===5&&r.dates[0]==='2000-01-06');
    r=await gen({mode:'daily',start:'2030-01-01',end:'2099-12-31',n:1});
    t('a huge range is capped, and says so',r.dates.length===10000&&r.truncated===true);
    r=await gen({mode:'daily',start:'2030-01-01',n:1});
    t('no end and no count makes nothing',r.dates.length===0);
    t('parseLines reads |45, |1h30 and plain titles',await ev(`JSON.stringify(parseLines('A | 45\\nB|1h30\\n  \\nC',20))`)===JSON.stringify([{title:'A',est:45},{title:'B',est:90},{title:'C',est:20}]));

    /* ---- through the dialog ---- */
    const t0=await ev(`today()`);
    await b.size(1280,800);await ev(`view='board';render()`);
    await b.click('[data-a=bulk]');await b.wait(150);
    t('Schedule many opens from the Board',await ev(`!!document.querySelector('#bk_t')&&document.querySelector('#modal').classList.contains('on')`));
    t('with no titles the button is off and the preview explains',await ev(`document.querySelector('#bk_go').disabled&&/at least one/i.test(document.querySelector('#bk_prev').innerText)`));
    await ev(`(()=>{const q=document.querySelector('#bk_t');q.value='Anatomy revision | 45\\nPractice MCQs | 1h';q.dispatchEvent(new Event('input',{bubbles:true}))})()`);
    await b.click('[data-a=bkmode][data-v=daily]');await b.click('[data-a=bkrange][data-v="1M"]');await b.wait(80);
    const cnt=await ev(`bulkPlan().n`);
    t('preview counts titles x days',cnt===2*(await ev(`bulkPlan().dates.length`))&&cnt>=56,cnt);
    t('preview reads in plain words',/tickets on \d+ days/.test(await ev(`document.querySelector('#bk_prev').innerText`)),await ev(`document.querySelector('#bk_prev').innerText`));
    t('the button names the count',(await ev(`document.querySelector('#bk_go').innerText`)).includes(String(cnt)));
    const before=await ev(`S.tasks.length`);
    await b.click('[data-a=bkcreate]');await b.wait(300);
    t('creating adds every ticket in one step',await ev(`S.tasks.length`)===before+cnt);
    t('tickets carry series, due, and lapse',await ev(`(()=>{const x=S.tasks.filter(k=>k.series);return x.length===${cnt}&&new Set(x.map(k=>k.series)).size===1&&x.every(k=>k.due&&k.lapse===true)})()`));
    t('ids and ticket numbers are unique',await ev(`new Set(S.tasks.map(k=>k.id)).size===S.tasks.length&&new Set(S.tasks.map(k=>k.no)).size===S.tasks.length`));
    t('future tickets stay off today’s plan',await ev(`buildPlan().items.filter(i=>i.t&&i.t.series&&i.t.start>today()).length===0`));
    t('today shows only its own scheduled tickets',await ev(`(()=>{const p=buildPlan().items.filter(i=>i.t&&i.t.series);return p.length<=2&&p.every(i=>i.t.due<=today())})()`));
    const tomorrow=await ev(`addDays(today(),1)`);
    t('tomorrow in Upcoming carries its tickets',await ev(`projectDay(addDays(today(),1)).items.filter(o=>o.t.series).length===2&&projectDay(addDays(today(),1)).min===105`));
    t('a ticket exists for tomorrow with its own start',await ev(`S.tasks.some(k=>k.series&&k.due===addDays(today(),1)&&k.start===addDays(today(),1))`));
    t('no errors in the log',b.logs.length===0,JSON.stringify(b.logs));

    /* ---- undo, duplicates, series delete ---- */
    await ev(`undo()`);t('one undo removes the whole batch',await ev(`S.tasks.length`)===before);
    await ev(`redo()`);t('redo brings it back',await ev(`S.tasks.length`)===before+cnt);
    await ev(`openBulk()`);
    await ev(`(()=>{const q=document.querySelector('#bk_t');q.value='Anatomy revision | 45';q.dispatchEvent(new Event('input',{bubbles:true}))})()`);
    await b.click('[data-a=bkmode][data-v=daily]');await b.click('[data-a=bkrange][data-v="1M"]');await b.wait(80);
    t('running the same schedule again skips duplicates',await ev(`bulkPlan().n===0&&bulkPlan().dup>0`));
    await ev(`closeModal()`);
    const sid=await ev(`S.tasks.find(k=>k.series).id`);
    await ev(`openModal(${JSON.stringify(sid)})`);await b.wait(80);
    t('the editor offers to delete the whole series',await ev(`!!document.querySelector('[data-a=delseries]')`));
    await ev(`window.confirm=()=>true`);
    await b.click('[data-a=delseries]');await b.wait(150);
    t('delete series removes the rest',await ev(`S.tasks.filter(k=>k.series).length`)===0);
    await ev(`undo()`);t('and it can be undone',await ev(`S.tasks.filter(k=>k.series).length`)===cnt);

    /* ---- moving a scheduled ticket moves its start ---- */
    const far=await ev(`addDays(today(),30)`);
    const mv=await ev(`(()=>{const k=S.tasks.find(x=>x.series&&x.start);k.due='${far}';shiftStart(k);return k.start})()`);
    t('shiftStart follows the due date',mv===far);

    /* ---- lapse: a missed, scheduled ticket is dropped on rollover ---- */
    await ev(`(()=>{S.tasks=[];const k=addTask({title:'Missed',tier:'flex',due:addDays(today(),-1),start:addDays(today(),-1),lapse:true});const k2=addTask({title:'Keeps',tier:'flex',due:addDays(today(),-1),lapse:false});S.day.date=addDays(today(),-1);rollover();})()`);
    t('lapse drops missed tickets, keeps ordinary ones',await ev(`S.tasks.length===1&&S.tasks[0].title==='Keeps'&&S.lapsed===1`),await ev(`JSON.stringify(S.tasks.map(x=>x.title))`));
    t('and tells you once',await ev(`insights(buildPlan()).some(i=>/lapsed/.test(i.h))`));
    /* ---- safety: lapse never eats worked-on or deadline tickets ---- */
    await ev(`(()=>{S.tasks=[];const y=addDays(today(),-1);addTask({title:'Worked',tier:'flex',due:y,lapse:true,logged:20});addTask({title:'Deadline',tier:'deadline',due:y,lapse:true});addTask({title:'Gone',tier:'flex',due:y,lapse:true});S.day.date=y;rollover()})()`);
    t('lapse keeps tickets with logged time and deadlines',await ev(`S.tasks.map(x=>x.title).sort().join()==='Deadline,Worked'&&S.lapsedNames[0]==='Gone'`),await ev(`JSON.stringify(S.tasks.map(x=>x.title))`));
    /* ---- deadline lead time spreads work from its start, and survives a move ---- */
    t('deadline slice is divided from its start date',await ev(`(()=>{S.tasks=[];const k=addTask({title:'D',tier:'deadline',est:300,due:addDays(today(),10),start:addDays(today(),7),lead:3});const r=projectDay(addDays(today(),7));return r.min===75})()`));
    t('moving a deadline ticket keeps its lead',await ev(`(()=>{const k=S.tasks[0];k.due=addDays(today(),20);shiftStart(k);return k.start===addDays(today(),17)})()`));
    /* ---- Today never hides tickets that do not fit: they are listed, and tickets due today come first ---- */
    await ev(`(()=>{S.tasks=[];S.day.blockedUntil=1440;addTask({title:'Other',tier:'flex',est:30,created:'2020-01-01'});addTask({title:'DueToday',tier:'flex',est:20,due:today(),created:'2030-01-01'});view='today';render()})()`);
    t('tickets due today are cut last-in-line, first in the list',await ev(`buildPlan().cut[0].title==='DueToday'`));
    t('Today lists what did not fit, with actions',await ev(`(()=>{const h=document.querySelector('main').innerHTML;return /Didn’t fit today/.test(h)&&/Scheduled today/.test(h)&&!/Nothing to schedule/.test(h)&&document.querySelectorAll('.pr.cut [data-a=post]').length===2})()`));
    await ev(`S.day.blockedUntil=0`);
    /* ---- fingerprints do not depend on key order ---- */
    t('sync fingerprint ignores key order and u',await ev(`fpItem({a:1,b:{y:1,x:2},u:5})===fpItem({u:9,b:{x:2,y:1},a:1})`));

    /* ---- scale: ten thousand tickets ---- */
    await ev(`(()=>{S.tasks=[];localStorage.clear();})()`);
    await ev(`openBulk()`);
    await ev(`(()=>{const q=document.querySelector('#bk_t');q.value='Daily MCQs | 30';q.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#bk_end').value='2099-12-31';document.querySelector('[data-a=bkmode][data-v=daily]').click()})()`);
    await b.wait(100);
    t('a century of days is capped at 10,000 and warns',await ev(`bulkPlan().n===10000&&bulkPlan().truncated`)&&/run it again/i.test(await ev(`document.querySelector('#bk_prev').innerText`)));
    const ms=await ev(`(()=>{const a=performance.now();document.querySelector('#bk_go').click();return performance.now()-a})()`);
    await b.wait(500);
    t('10,000 tickets create',await ev(`S.tasks.length`)===10000,ms.toFixed(0)+'ms');
    t('creating 10,000 is not painfully slow',ms<4000,ms.toFixed(0)+'ms');
    const sv=await ev(`(()=>{const a=performance.now();save();return performance.now()-a})()`);
    t('saving with 10,000 tickets stays quick',sv<1500,sv.toFixed(0)+'ms');
    const rn=await ev(`(()=>{const a=performance.now();for(const v of ['today','upcoming','board','progress'])(view=v,render());return performance.now()-a})()`);
    t('every view renders with 10,000 tickets',rn<4000&&b.logs.length===0,rn.toFixed(0)+'ms '+JSON.stringify(b.logs));
    const z=await ev(`(async()=>{const u=new TextEncoder().encode(JSON.stringify(S));const r=await new Response(new Blob([u]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();return Math.ceil(r.byteLength*4/3)})()`);
    t('the synced copy fits the server limit (1.5M)',z<1.5e6,Math.round(z/1024)+' KB encoded');
    const un=await ev(`(()=>{UNDO.length=0;const n=S.tasks.length;snap('x');return UNDO.length})()`);
    t('undo history is size-capped',await ev(`(()=>{for(let i=0;i<30;i++)snap('y');return UNDO.reduce((a,e)=>a+e.s.length,0)<=48e6+2e6})()`)&&un===1);
    t('palette stays short with 10,000 tickets',await ev(`(()=>{pal={q:'',sel:0};return palItems().length<=25})()`));
  }catch(e){console.log('FAIL crash',e&&e.stack||e);bad++}
  finally{b.close();srv.close();console.log(bad?`\nBULK CHECKS FAILED: ${bad}`:'\nBULK CHECKS PASS');process.exit(bad?1:0)}
})();
