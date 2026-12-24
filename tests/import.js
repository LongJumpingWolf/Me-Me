// Import policy regression tests. Runs the production import functions in isolation.
const fs=require('fs'),path=require('path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const start=html.indexOf('function importDateOK(v){');
const end=html.indexOf('function exportData(){',start);
if(start<0||end<0)throw new Error('Import functions not found');
const source=html.slice(start,end);
const make=new Function('S','clone','uid','ymd','today',source+';return {validateBackup,importBackup};');
const assert=(ok,msg)=>{if(!ok)throw new Error(msg);console.log('ok   '+msg)};
const handlerStart=html.indexOf('async function handleBackupFile(file){');
const handlerEnd=html.indexOf('function exportData(){',handlerStart);
if(handlerStart<0||handlerEnd<0)throw new Error('Backup handler not found');
const handler=html.slice(handlerStart,handlerEnd);
assert(!handler.includes('stampInit()')&&handler.includes('save()'),'import preserves change stamps so new records survive sync merges');
const clone=x=>JSON.parse(JSON.stringify(x));
let next=0;const uid=()=> 'new'+(++next);
const ymd=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const subject={id:'bio',name:'Biology',color:'#00b894'};
const task={id:'t1',no:1,title:'Cell injury',subject:'bio',tier:'flex',status:'queue',est:60,logged:0,due:null,created:'2026-01-01',postponed:0,notes:'',skip:null,lastWorked:null,steps:[],repeat:null,sessions:[]};
const settings={name:'',dayStart:'09:00',dayEnd:'22:00',capacity:360,breakMin:10,remind:'20:00',notify:false,theme:'system'};
const backup={v:2,seq:2,settings,subjects:[subject],tasks:[task],log:{'2026-01-01':{min:30,done:0,bySubject:{bio:30}}}};
const state=()=>({seq:10,subjects:[{id:'local',name:'General',color:'#000'}],tasks:[],log:{},settings:{theme:'dark'},demo:false});
{
 const api=make(state(),clone,uid,ymd,()=> '2026-01-01');
 assert(api.validateBackup(backup),'accepts a valid Me&Me backup');
 for(const bad of [{tasks:[]},{...backup,v:99},{...backup,tasks:[{...task,id:''}]},{...backup,tasks:[task,task]},{...backup,log:{bad:{min:4}}},{...backup,tasks:[{...task,subject:'missing'}]}]){
   let threw=false;try{api.validateBackup(bad)}catch(_){threw=true}
   assert(threw,'rejects malformed backup before import');
 }
}
{
 const S=state(),api=make(S,clone,uid,ymd,()=> '2026-01-01'),r=api.importBackup(backup);
 assert(r.tasksAdded===1&&S.tasks.length===1,'imports new tickets');
 assert(r.subjectsAdded===1&&S.subjects.length===2,'adds missing subjects');
 assert(r.historyAdded===1&&S.log['2026-01-01'].min===30,'imports missing history days');
 assert(S.settings.theme==='dark','preserves local settings');
 const again=api.importBackup(backup);
 assert(again.tasksAdded===0&&again.tasksSkipped===1&&again.historyAdded===0,'skips duplicate tickets and existing history days');
}
{
 const S=state();S.tasks=[{...task,title:'A different local task'}];
 const incoming={...backup,tasks:[{...task,title:'Imported conflicting ticket'}]};
 const api=make(S,clone,uid,ymd,()=> '2026-01-01'),r=api.importBackup(incoming);
 assert(r.tasksAdded===1&&r.remapped===1&&S.tasks[1].id!=='t1','remaps conflicting ticket IDs without overwriting');
}
{
 const S=state();S.gone={bio:Date.now(),t1:Date.now()};
 const incoming={...backup,subjects:[subject],tasks:[task]};
 const api=make(S,clone,uid,ymd,()=> '2026-01-01'),r=api.importBackup(incoming);
 const importedSubject=S.subjects.find(x=>x.name==='Biology');
 const importedTask=S.tasks.find(x=>x.title==='Cell injury');
 assert(r.subjectsAdded===1&&importedSubject.id!=='bio','remaps an imported subject whose ID has a deletion tombstone');
 assert(importedTask&&importedTask.id!=='t1'&&importedTask.subject===importedSubject.id,'remaps tombstoned task IDs and keeps their imported subject link');
}
console.log('IMPORT RULE TESTS PASS');
