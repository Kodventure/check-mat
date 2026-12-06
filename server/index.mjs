import http from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {mkdirSync,readFileSync,readdirSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import worker from '../dist/server/index.js';
const root=fileURLToPath(new URL('..',import.meta.url));
const port=Number(process.env.PORT||3000),host=process.env.HOST||'0.0.0.0';
const dbPath=resolve(process.env.DATABASE_PATH||resolve(root,'data/game.sqlite'));
mkdirSync(dirname(dbPath),{recursive:true});
const sqlite=new DatabaseSync(dbPath);
sqlite.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;');
sqlite.exec('CREATE TABLE IF NOT EXISTS schema_migrations(name TEXT PRIMARY KEY,hash TEXT NOT NULL)');
for(const name of readdirSync(resolve(root,'drizzle')).filter(n=>n.endsWith('.sql')).sort()){
  const sql=readFileSync(resolve(root,'drizzle',name),'utf8'),hash=createHash('sha256').update(sql).digest('hex');
  const previous=sqlite.prepare('SELECT hash FROM schema_migrations WHERE name=?').get(name);
  if(previous){if(previous.hash!==hash)throw Error('Applied migration was changed: '+name);continue}
  sqlite.exec('BEGIN IMMEDIATE');try{sqlite.exec(sql);sqlite.prepare('INSERT INTO schema_migrations(name,hash) VALUES (?,?)').run(name,hash);sqlite.exec('COMMIT')}catch(e){sqlite.exec('ROLLBACK');throw e}
}
const DB={prepare(query){return{bind(...args){return{async run(){return{meta:{changes:sqlite.prepare(query).run(...args).changes}}},async first(){return sqlite.prepare(query).get(...args)||null}}}}}};
const configuredOrigin=process.env.PUBLIC_ORIGIN?new URL(process.env.PUBLIC_ORIGIN).origin:null;
const server=http.createServer(async(req,res)=>{
  try{
    if(req.url==='/healthz'){sqlite.prepare('SELECT 1').get();res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end('{"ok":true}');return}
    let length=0,chunks=[];for await(const chunk of req){length+=chunk.length;if(length>4096){res.writeHead(413);res.end('Request too large');return}chunks.push(chunk)}
    const body=Buffer.concat(chunks),origin=configuredOrigin||'http://'+req.headers.host;
    const request=new Request(new URL(req.url,origin),{method:req.method,headers:req.headers,...(body.length?{body}:{})});
    const response=await worker.fetch(request,{DB});res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
  }catch(e){console.error('Request failed:',e.message);if(!res.headersSent)res.writeHead(500,{'Content-Type':'application/json'});res.end('{"error":"Sunucuya ulaşılamadı. Tekrar dene."}')}
});
server.requestTimeout=10000;server.headersTimeout=10000;
server.listen(port,host,()=>console.log('Check Mat ready on '+host+':'+server.address().port));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{server.close(()=>{sqlite.close();process.exit(0)});setTimeout(()=>process.exit(1),10000).unref()});
