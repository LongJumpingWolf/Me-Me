// Tiny Chrome DevTools driver so the tests need no npm dependencies.
// Minimal CDP driver: node cdp.js <scenario.js>. Exposes launch(), page helpers.
const {spawn}=require('child_process'),fs=require('fs'),path=require('path'),os=require('os');
const CANDIDATES=[process.env.CHROME,'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser'].filter(Boolean);
const CHROME=CANDIDATES.find(p=>fs.existsSync(p));
exports.launch=async function(){
  if(!CHROME)throw new Error('No Chrome or Edge found. Set the CHROME environment variable to its path.');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cdp-'));
  const port=9300+Math.floor(Math.random()*500);
  const p=spawn(CHROME,['--headless=new','--remote-debugging-port='+port,'--user-data-dir='+dir,'--no-first-run','--disable-gpu','--hide-scrollbars','about:blank'],{stdio:'ignore'});
  let ver;for(let i=0;i<60;i++){try{ver=await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();break}catch(e){await new Promise(r=>setTimeout(r,250))}}
  if(!ver)throw new Error('Could not start Chrome. Install Chrome/Edge or set the CHROME environment variable to its path.');
  const tabs=await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
  await new Promise(r=>ws.onopen=r);
  let id=0;const pend=new Map(),ev=[];const logs=[];
  ws.onmessage=m=>{const d=JSON.parse(m.data);
    if(d.id&&pend.has(d.id)){const{res,rej}=pend.get(d.id);pend.delete(d.id);d.error?rej(new Error(d.error.message)):res(d.result)}
    else if(d.method){ev.forEach(f=>f(d));
      if(d.method==='Runtime.consoleAPICalled'&&['error','warning'].includes(d.params.type))logs.push(d.params.type+': '+d.params.args.map(a=>a.value??a.description).join(' '));
      if(d.method==='Runtime.exceptionThrown')logs.push('EXC: '+(d.params.exceptionDetails.exception?.description||d.params.exceptionDetails.text));
      if(d.method==='Log.entryAdded'&&d.params.entry.level==='error')logs.push('LOG: '+d.params.entry.text+' '+(d.params.entry.url||''))}};
  const send=(method,params={})=>new Promise((res,rej)=>{const i=++id;pend.set(i,{res,rej});ws.send(JSON.stringify({id:i,method,params}))});
  await send('Page.enable');await send('Runtime.enable');await send('Log.enable');
  const api={send,logs,
    async goto(url){await send('Page.navigate',{url});await new Promise(r=>setTimeout(r,1800))},
    async eval(expr){const r=await send('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true});
      if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value},
    async size(w,h,mobile=false){await send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile})},
    async shot(file){const r=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(file,Buffer.from(r.data,'base64'))},
    async shotFull(file){const m=await send('Page.getLayoutMetrics');const h=Math.min(Math.ceil(m.cssContentSize.height),6000);
      const r=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip:{x:0,y:0,width:m.cssContentSize.width,height:h,scale:1}});fs.writeFileSync(file,Buffer.from(r.data,'base64'))},
    async click(sel){return api.eval(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return 'NOEL';e.click();return 'ok'})()`)},
    wait:ms=>new Promise(r=>setTimeout(r,ms)),
    close(){try{ws.close()}catch(e){}p.kill();}};
  return api;
};
