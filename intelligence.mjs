const cities = ['Águas Lindas de Goiás','Brasília'];
export const fixtures = [
  {id:'demo-01',title:'Casa térrea com 2 quartos',city:cities[0],area:62,price:185000,type:'House',source:'',description:'Garden, two bedrooms and parking.'},
  {id:'demo-02',title:'Casa com suíte e garagem',city:cities[0],area:84,price:249000,type:'House',source:'',description:'Three bedrooms and a covered garage.'},
  {id:'demo-03',title:'Lote residencial',city:cities[0],area:250,price:89000,type:'Land',source:'',description:'Residential plot, fictional asking price.'},
  {id:'demo-04',title:'Apartamento de 2 quartos',city:cities[1],area:56,price:295000,type:'Apartment',source:'',description:'Two bedrooms, near transit.'},
  {id:'demo-05',title:'Apartamento compacto',city:cities[1],area:39,price:219000,type:'Apartment',source:'',description:'One bedroom, compact layout.'},
  {id:'demo-06',title:'Casa com quintal',city:cities[1],area:110,price:490000,type:'House',source:'',description:'Three bedrooms and outdoor space.'},
].map(item=>({...item,kind:'sample'}));
export const fold = (s='')=>String(s).normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
export function normalizeUrl(raw) {
  try { const u=new URL(raw); if(!['http:','https:'].includes(u.protocol)||u.username||u.password) return null;u.hash='';for(const k of [...u.searchParams.keys()])if(/^utm_|^(fbclid|gclid)$/i.test(k))u.searchParams.delete(k);u.searchParams.sort();return u.href.replace(/\/$/,''); } catch{return null}
}
export function allowedUrl(raw,domains) {
  const normalized=normalizeUrl(raw);if(!normalized)return false;
  const host=new URL(normalized).hostname.toLowerCase();
  return domains.some(d=>host===d||host.endsWith('.'+d));
}
export function priceCandidate(s) {
  const hits=[...String(s).matchAll(/R\$\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{2})?(?!\d)/gi)].map(m=>Number(m[1].replace(/\./g,'')));
  const unique=[...new Set(hits.filter(n=>n>=10000&&n<=100000000))];
  return unique.length===1?unique[0]:null;
}
export function areaCandidate(s) {
  const values=[...new Set([...String(s).matchAll(/\b(\d{1,5})(?:,\d+)?\s*m[²2](?!\w)/gi)].map(m=>Number(m[1])).filter(n=>n>=10&&n<=100000))];
  return values.length===1?values[0]:null;
}
export function typeCandidate(s) {
  const t=fold(s); if(/\b(apartamento|apartment)\b/.test(t))return 'Apartment';
  if(/\b(casa|house|sobrado)\b/.test(t))return 'House';
  if(/\b(lote|terreno|land)\b/.test(t))return 'Land'; return 'Unknown';
}
export function extractRows(results,city,domains) {
  const seen=new Set(), rows=[];
  for (const item of results) {
    const url=normalizeUrl(item.url||item.metadata?.sourceURL);
    if(!url||!allowedUrl(url,domains)||seen.has(url))continue;
    seen.add(url);
    const title=String(item.title||item.metadata?.title||'Untitled candidate').slice(0,160);
    // Do not persist markdown or contact details. Values are only candidate signals.
    const text=[title,item.description||'',item.markdown||''].join('\n').slice(0,100000);
    const price=priceCandidate(text), area=areaCandidate(text);
    rows.push({id:'web-'+rows.length,title,city:fold(text).includes(fold(city))?city:'Unverified',type:typeCandidate(title),price,area,source:url,kind:'candidate',description:'Unverified search result. Confirm details at the source.'});
  }
  return rows;
}
export function filterRows(rows,{city='',q='',type=''}={}) {
  const query=fold(q).trim();
  return rows.filter(x=>(!city||x.city===city)&&(!type||x.type===type)&&(!query||fold([x.title,x.city,x.type,x.description].join(' ')).includes(query)));
}
export function summarize(rows) {
  const prices=rows.map(x=>x.price).filter(x=>Number.isFinite(x)&&x>0).sort((a,b)=>a-b);
  const mid=Math.floor(prices.length/2);
  return {count:rows.length,priced:prices.length,median:prices.length?(prices.length%2?prices[mid]:(prices[mid-1]+prices[mid])/2):null,uniqueSources:new Set(rows.map(x=>x.source).filter(Boolean)).size};
}
export async function firecrawlSearch({city,domain,limit=5,key,domains,fetcher=fetch}) {
  if(!cities.includes(city)||!domains.includes(domain))throw new Error('Choose a supported city and an approved domain.');
  if(!key)throw new Error('Live mode requires FIRECRAWL_API_KEY.');
  if(!Number.isInteger(limit)||limit<1||limit>5)throw new Error('Limit must be 1–5.');
  async function call(endpoint,body) {
    const response=await fetcher('https://api.firecrawl.dev/v2/'+endpoint,{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(25000)});
    if(!response.ok)throw new Error('Firecrawl request failed (HTTP '+response.status+').');
    const payload=await response.json();
    if(payload.success===false)throw new Error('Firecrawl returned an unsuccessful response.');
    return payload.data;
  }
  const data=await call('search',{query:'site:'+domain+' imóvel à venda '+city,limit,sources:['web']});
  const hits=Array.isArray(data)?data:data?.web;
  if(!Array.isArray(hits))throw new Error('Unexpected Firecrawl response.');
  // Evaluate search URLs before requesting their Markdown.
  const urls=new Set(), documents=[];
  for (const hit of hits) {
    if(urls.size>=limit)break;
    const url=normalizeUrl(hit.url||hit.metadata?.sourceURL);
    if(!url||!allowedUrl(url,[domain])||urls.has(url))continue;
    urls.add(url);
    const scraped=await call('scrape',{url,formats:['markdown'],onlyMainContent:true});
    if(!scraped||typeof scraped!=='object')throw new Error('Unexpected scrape response.');
    const finalUrl=normalizeUrl(scraped.metadata?.sourceURL||url);
    if(!finalUrl||!allowedUrl(finalUrl,[domain]))continue;
    documents.push({...scraped,url:finalUrl});
  }
  return extractRows(documents,city,[domain]);
}
export function csv(rows) {
  const columns=['title','city','type','price','area','source','kind'];
  const cell=v=>{let s=String(v??'');if(/^[=+\-@\t\r\n]/.test(s.trimStart())||/^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
  return [columns.join(','),...rows.map(row=>columns.map(k=>cell(row[k])).join(','))].join('\r\n');
}
