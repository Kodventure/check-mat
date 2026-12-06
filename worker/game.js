const TTL = 2 * 60 * 60 * 1000;
export class GameError extends Error { constructor(message,status=400){super(message);this.status=status} }
const fail=(message,status)=>{throw new GameError(message,status)};
const randomInt=n=>{let limit=Math.floor(4294967296/n)*n,v;do{v=crypto.getRandomValues(new Uint32Array(1))[0]}while(v>=limit);return v%n};
const uuid=()=>crypto.randomUUID();
export const cleanName=value=>String(value||'').trim().slice(0,20)||'Oyuncu';
export async function tokenHash(token){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)))).map(v=>v.toString(16).padStart(2,'0')).join('')}
export function freshRoom(name,hash,total,now){return {players:[{name:cleanName(name),hash,score:0}],phase:'waiting',round:0,normalRound:0,total:[10,20,30].includes(total)?total:20,asked:0,reviews:[],question:null,feedback:null,changeAt:0,createdAt:now,match:1}}
function makeQuestion(room,now){
  let i=room.reviews.findIndex(r=>r.due<=room.asked);
  if(i<0&&room.normalRound>=room.total&&room.reviews.length)i=0;
  if(room.normalRound>=room.total&&i<0){room.phase='finished';room.changeAt=0;return}
  let a,b,isReview=i>=0;
  if(isReview){({a,b}=room.reviews.splice(i,1)[0])}else{do{a=randomInt(10)+1;b=randomInt(10)+1}while(room.question?.a===a&&room.question?.b===b);room.normalRound++}
  const correct=a*b,set=new Set([correct]);
  while(set.size<3){let value=correct+(randomInt(2)?1:-1)*(randomInt(Math.max(4,a+1))+1);if(value>0&&value<=110)set.add(value)}
  const choices=[...set];for(let i=2;i>0;i--){let j=randomInt(i+1);[choices[i],choices[j]]=[choices[j],choices[i]]}
  room.question={id:uuid(),a,b,choices,isReview,shownAt:now};room.feedback=null;room.round++;room.asked++;room.phase='question';room.changeAt=0;
}
export function advance(room,now){if((room.phase==='countdown'||room.phase==='feedback')&&now>=room.changeAt){makeQuestion(room,now);return true}return false}
function playerIndex(room,hash){return room.players.findIndex(p=>p.hash===hash)}
export function apply(room,action,body,hash,now){
  let index=playerIndex(room,hash);
  if(action==='join'){
    if(index>=0)return false;
    if(room.players.length>=2)fail('Bu maçta iki oyuncu var. Yeni bir maç oluşturabilirsin.',409);
    if(room.phase!=='waiting')fail('Bu maç çoktan başladı.',409);
    room.players.push({name:cleanName(body.name),hash,score:0});room.phase='ready';return true;
  }
  if(action==='state')return false;
  if(index<0)fail('Oyuncu bağlantısı bulunamadı. Maça yeniden katıl.',403);
  if(action==='start'){
    if(index!==0)fail('Maçı ilk oyuncu başlatabilir.',403);
    if(room.phase!=='ready')return false;
    room.phase='countdown';room.changeAt=now+3000;return true;
  }
  if(action==='answer'){
    if(!Number.isInteger(body.choice)||body.choice<0||body.choice>2)fail('Bir cevap seç.');
    if(room.phase!=='question'||body.questionId!==room.question.id)return false;
    const correct=room.question.a*room.question.b,ok=room.question.choices[body.choice]===correct;
    room.players[index].score+=ok?2:-1;
    room.feedback={player:index,choice:body.choice,correct,ok};room.phase='feedback';room.changeAt=now+4500;
    if(!ok&&!room.reviews.some(r=>r.a===room.question.a&&r.b===room.question.b))room.reviews.push({a:room.question.a,b:room.question.b,due:room.asked+3});
    return true;
  }
  if(action==='again'){
    if(index!==0)fail('Yeni maçı ilk oyuncu başlatabilir.',403);
    if(room.phase!=='finished')return false;
    room.players.forEach(p=>p.score=0);room.round=0;room.normalRound=0;room.asked=0;room.reviews=[];room.question=null;room.feedback=null;room.match++;room.phase='countdown';room.changeAt=now+3000;return true;
  }
  fail('İşlem bulunamadı.',404);
}
export function publicRoom(code,room,hash,now,revision=0){return {code,revision,players:room.players.map(p=>({name:p.name,score:p.score})),you:playerIndex(room,hash),phase:room.phase,round:room.round,normalRound:room.normalRound,total:room.total,question:room.phase==='countdown'?null:room.question,feedback:room.feedback,changeAt:room.changeAt,serverNow:now,match:room.match,expiresAt:room.createdAt+TTL}}
export async function createRoom(db,body,token,now=Date.now()){
  let hash=await tokenHash(token),room=freshRoom(body.name,hash,Number(body.total),now);
  await db.prepare('DELETE FROM rooms WHERE expires_at < ?').bind(now).run();
  for(let attempt=0;attempt<20;attempt++){
    let code=String(1000+randomInt(9000));
    let r=await db.prepare('INSERT OR IGNORE INTO rooms (code,state,revision,expires_at) VALUES (?,?,0,?)').bind(code,JSON.stringify(room),now+TTL).run();
    if(r.meta.changes===1)return publicRoom(code,room,hash,now);
  }
  fail('Şu an çok sayıda maç var. Biraz sonra tekrar dene.',503);
}
export async function transact(db,code,action,body,hash,clock=Date.now){
  if(!/^\d{4}$/.test(code))fail('4 haneli maç kodunu gir.');
  for(let attempt=0;attempt<12;attempt++){
    let now=clock();let row=await db.prepare('SELECT state,revision,expires_at FROM rooms WHERE code=?').bind(code).first();
    if(!row||row.expires_at<=now)fail('Maç bulunamadı veya süresi doldu. Kodu kontrol et.',404);
    let room=JSON.parse(row.state);let changed=advance(room,now);
    changed=apply(room,action,body,hash,now)||changed;
    if(!changed)return publicRoom(code,room,hash,now,row.revision);
    const result=await db.prepare('UPDATE rooms SET state=?,revision=revision+1 WHERE code=? AND revision=? AND expires_at>?').bind(JSON.stringify(room),code,row.revision,now).run();
    if(result.meta.changes===1)return publicRoom(code,room,hash,now,row.revision+1);
  }
  fail('Maç güncelleniyor. Tekrar dene.',503);
}
