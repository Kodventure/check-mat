import { GameError,createRoom,transact,tokenHash } from './game.js';
export const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export async function api(request,env){
  try{
    if(!env.DB)return json({error:'Oyun sunucusu hazırlanıyor. Biraz sonra tekrar dene.'},503);
    const url=new URL(request.url),action=url.pathname.split('/').pop();
    if(!['create','join','state','start','answer','again'].includes(action))return json({error:'Sayfa bulunamadı.'},404);
    if((action==='state'&&request.method!=='GET')||(action!=='state'&&request.method!=='POST'))return json({error:'Geçersiz istek.'},405);
    if(request.method==='POST'&&request.headers.get('Origin')&&request.headers.get('Origin')!==url.origin)return json({error:'Geçersiz kaynak.'},403);
    let token=request.headers.get('X-Player-Token')||'';
    if(action!=='state'&&!/^[a-f0-9-]{36}$/.test(token))return json({error:'Oyuncu bağlantısını yenile.'},401);
    let body={};if(request.method==='POST'){if(Number(request.headers.get('Content-Length')||0)>2048)return json({error:'İstek çok büyük.'},413);const text=await request.text();if(text.length>2048)return json({error:'İstek çok büyük.'},413);try{body=JSON.parse(text)}catch{return json({error:'Geçersiz istek.'},400)}}
    const db=env.DB.withSession?env.DB.withSession('first-primary'):env.DB;
    if(action==='create')return json(await createRoom(db,body,token));
    const code=action==='state'?url.searchParams.get('code'):String(body.code||'');
    return json(await transact(db,code,action,body,token?await tokenHash(token):''));
  }catch(e){if(e instanceof GameError)return json({error:e.message},e.status);console.error('Game API failed',e.message);return json({error:'Sunucuya ulaşılamadı. Biraz sonra tekrar dene.'},500)}
}
