import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {fixtures,filterRows,summarize,firecrawlSearch} from './intelligence.mjs';
const assets={'/':['index.html','text/html; charset=utf-8'],'/app.js':['app.js','text/javascript; charset=utf-8'],'/style.css':['style.css','text/css; charset=utf-8']};
export function makeServer({env=process.env,fetcher=fetch}={}) {
 const domains=(env.FIRECRAWL_ALLOWED_DOMAINS||'').split(',').map(s=>s.trim().toLowerCase()).filter(s=>/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(s));
 const live=env.ENABLE_LIVE==='true'&&Boolean(env.FIRECRAWL_API_KEY)&&domains.length>0;
 let busy=false,lastRequest=0;
 return createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Security-Policy',"default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");res.setHeader('Referrer-Policy','no-referrer');
  const json=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
  try {
   const url=new URL(req.url,'http://localhost');
   if(req.method==='GET'&&assets[url.pathname]){const [file,mime]=assets[url.pathname];res.writeHead(200,{'Content-Type':mime});res.end(await readFile(new URL('./public/'+file,import.meta.url)));return}
   if(req.method==='GET'&&url.pathname==='/api/config'){json(200,{live,domains:live?domains:[]});return}
   if(req.method==='GET'&&url.pathname==='/api/demo'){const rows=filterRows(fixtures,Object.fromEntries(url.searchParams));json(200,{mode:'sample',rows,summary:summarize(rows)});return}
   if(req.method==='POST'&&url.pathname==='/api/live'){
    if(!live){json(403,{error:'Live mode is disabled.'});return}
    if(req.headers.origin&&!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.origin)){json(403,{error:'Local dashboard only.'});return}
    if(!String(req.headers['content-type']).startsWith('application/json')){json(415,{error:'Expected JSON.'});return}
    if(busy||Date.now()-lastRequest<10000){json(429,{error:'Wait 10 seconds between requests.'});return}
    let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>4096){json(413,{error:'Request too large.'});return}}
    let body;try{body=JSON.parse(raw)}catch{json(400,{error:'Invalid JSON.'});return}
    if(!body||typeof body!=='object'||body.confirm!==true){json(400,{error:'Confirm use of API credits.'});return}
    busy=true;lastRequest=Date.now();
    try{const rows=await firecrawlSearch({city:body.city,domain:body.domain,limit:body.limit??5,key:env.FIRECRAWL_API_KEY,domains,fetcher});json(200,{mode:'candidate',rows,summary:summarize(rows)});}
    catch(error){json(502,{error:error.message.startsWith('Firecrawl request failed')?error.message:'Live request failed. Verify domain and configuration.'})}finally{busy=false}
    return
   }
   json(404,{error:'Not found.'});
  } catch {if(!res.headersSent)json(500,{error:'Unexpected server error.'});else res.end()}
 });
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){const port=Number(process.env.PORT||3000);makeServer().listen(port,'127.0.0.1',()=>console.log('FORVEX demo: http://127.0.0.1:'+port));}
