import http from 'node:http';
import {readFileSync,existsSync,mkdirSync} from 'node:fs';
import {resolve,extname,dirname} from 'node:path';
import {Store} from './store.js';
import {fileURLToPath} from 'node:url';
export function handler(store){
 const attempts=new Map();
 return async(req,res)=>{
  const url=new URL(req.url,'http://local');
  if(url.pathname.includes('/api/')){
   res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store');
   if(req.method!=='POST'){res.writeHead(405);res.end(JSON.stringify({error:'Use POST.'}));return;}
   try{
    let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>20000)throw Error('Request too large.');}
    const action=url.pathname.split('/').pop();const body=JSON.parse(raw||'{}');
    if(action==='login'){const key=req.socket.remoteAddress;let a=attempts.get(key);if(!a||Date.now()-a.time>60000){a={time:Date.now(),count:0};attempts.set(key,a);}if(++a.count>20)throw Error('Too many attempts. Try again in a minute.');}
    res.end(JSON.stringify(store.handle(action,body)));
   }catch(e){res.writeHead(400);res.end(JSON.stringify({error:e.message||'Request failed.'}));}return;
  }
  const asset=url.pathname.includes('/assets/')?'assets/'+url.pathname.split('/assets/')[1]:url.pathname.endsWith('/city.svg')?'city.svg':'index.html';
  const root=resolve('dist');const path=resolve(root,asset);
  if(!path.startsWith(root+'/')||!existsSync(path)){res.writeHead(404);res.end('Not found');return;}
  res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'})[extname(path)]||'application/octet-stream');res.end(readFileSync(path));
 };
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const databasePath=resolve(process.env.DB_PATH||'vice-duty.sqlite');
 mkdirSync(dirname(databasePath),{recursive:true});
 const store=new Store(databasePath);
 http.createServer(handler(store)).listen(Number(process.env.PORT||3000),process.env.HOST||'0.0.0.0');
}
