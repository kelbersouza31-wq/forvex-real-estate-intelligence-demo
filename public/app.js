const el=id=>document.getElementById(id);
const state={rows:[],mode:'sample'};
const money=n=>Number.isFinite(n)?new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL',maximumFractionDigits:0}).format(n):'—';
const fold=s=>String(s??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
function filtered(){return state.rows.filter(x=>(!el('city').value||x.city===el('city').value||state.mode==='candidate'&&x.city==='Unverified')&&(!el('type').value||x.type===el('type').value)&&fold([x.title,x.city,x.type,x.description].join(' ')).includes(fold(el('query').value.trim())))}
function render(){
 const rows=filtered(),ps=rows.map(r=>r.price).filter(n=>Number.isFinite(n)&&n>0).sort((a,b)=>a-b),mid=Math.floor(ps.length/2);
 el('count').textContent=rows.length;el('median').textContent=money(ps.length?(ps.length%2?ps[mid]:(ps[mid-1]+ps[mid])/2):null);el('coverage').textContent=rows.length?Math.round(ps.length/rows.length*100)+'%':'—';el('sources').textContent=new Set(rows.map(r=>r.source).filter(Boolean)).size;
 el('rows').replaceChildren();
 for(const r of rows){const tr=document.createElement('tr');const cells=[r.title,r.city,money(r.price),Number.isFinite(r.area)?r.area+' m²':'—',r.kind==='sample'?'Fictional sample':'Unverified'];cells.forEach((v,i)=>{const td=document.createElement('td');td.textContent=v;if(i===0){const small=document.createElement('small');small.textContent=r.type;td.append(small)}if(i===4&&r.source){try{const u=new URL(r.source);if(['https:','http:'].includes(u.protocol)){const a=document.createElement('a');a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';a.textContent='View source ↗';td.replaceChildren(a)}}catch{}}tr.append(td)});el('rows').append(tr)}
 el('empty').hidden=rows.length>0;el('export').disabled=!rows.length;el('mode').textContent=state.mode==='sample'?'SAMPLE DATA':'UNVERIFIED LIVE DATA';
}
async function request(url,options){const res=await fetch(url,options),data=await res.json();if(!res.ok)throw new Error(data.error||'Request failed.');return data}
async function demo(){try{const data=await request('/api/demo');state.rows=data.rows;state.mode=data.mode;el('status').textContent='Sample listings are fictional, not current offers.';render()}catch(e){el('status').textContent=e.message}}
for(const id of ['city','type','query'])el(id).addEventListener('input',render);
el('reset').onclick=()=>{for(const id of ['city','type','query'])el(id).value='';demo()};
el('export').onclick=()=>{const cols=['title','city','type','price','area','source','kind'];const cell=v=>{let s=String(v??'');if(/^[=+\-@]/.test(s.trimStart())||/^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};const csv=[cols.join(','),...filtered().map(r=>cols.map(k=>cell(r[k])).join(','))].join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='forvex-'+state.mode+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
el('live').onclick=async()=>{const city=el('city').value;if(!city){el('status').textContent='Select a specific market first.';return}if(!confirm('Run one Firecrawl search and up to 5 scrapes? This may consume API credits.'))return;el('live').disabled=true;el('status').textContent='Searching permitted source…';try{const data=await request('/api/live',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({city,domain:el('domain').value,limit:5,confirm:true})});state.rows=data.rows;state.mode=data.mode;el('status').textContent='Unverified search candidates. Check source pages before use.';render()}catch(e){el('status').textContent=e.message}finally{el('live').disabled=false}};
try{const config=await request('/api/config');if(config.live){for(const d of config.domains)el('domain').add(new Option(d,d));el('live-panel').hidden=false}}catch(e){el('status').textContent=e.message}
await demo();
