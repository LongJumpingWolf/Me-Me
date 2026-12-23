// WCAG contrast checks for every text/background pair the design system defines, in both themes.
const fs=require('fs'),path=require('path');
const css=fs.readFileSync(path.join(__dirname,'..','styles.css'),'utf8').replace(/\r\n/g,'\n');
const grab=sel=>{const i=css.indexOf(sel);if(i<0)throw new Error('token block not found: '+sel);const j=css.indexOf('}',i);const o={};for(const m of css.slice(i,j).matchAll(/--([\w-]+):\s*([^;]+);/g))o[m[1]]=m[2].trim();return o};
const themes={light:grab(':root{\n  color-scheme:light'),dark:grab(':root[data-theme=dark]{')};
const lum=h=>{h=h.replace('#','');const[r,g,b]=[0,2,4].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.03928?v/12.92:((v+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b};
const ratio=(a,b)=>{const[x,y]=[lum(a),lum(b)].sort((p,q)=>q-p);return(x+.05)/(y+.05)};
const pairs=[['ink','bg'],['ink','surface'],['ink-2','surface'],['ink-2','bg'],['ink-3','surface'],['ink-3','bg'],['ink-3','surface-2'],['acc-ink','acc'],
  ['red','red-bg'],['amb','amb-bg'],['blu','blu-bg'],['grn','grn-bg'],['red','surface'],['amb','surface'],['grn','surface'],['limet','surface'],['limet','bg'],['ring','surface']];
let bad=0;
for(const[name,t]of Object.entries(themes))for(const[f,b]of pairs){
  const r=ratio(t[f],t[b]),need=f==='ring'?3:4.5,ok=r>=need;
  console.log((ok?'ok   ':'FAIL ')+name.padEnd(5)+f.padEnd(8)+' on '+b.padEnd(10)+r.toFixed(2)+(ok?'':'  (needs '+need+')'));if(!ok)bad++;
}
console.log(bad?'\nFAILURES: '+bad:'\nCONTRAST CHECKS PASS');process.exit(bad?1:0);
