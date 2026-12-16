import { clues, puzzles, validate } from './puzzles.mjs';
import { MAX_PLAYERS, SPAWN, distance, objects, walkable } from './world.mjs';

const MINUTE=60_000, ROUND=20*MINUTE;
const SCORED_CLUES=new Set(puzzles.flatMap(puzzle=>puzzle.needs));
const COLORS=['#f1b74c','#6bdab9','#ff887e','#9eb6ff','#eeb1f1'];
function fail(text){return new Error(text);}

export function createEvent(code,count,publish,now=Date.now){
  const rooms=new Map(), memberships=new Map();
  const calls=new Map();
  function makeRoom(eventCode=null,team=null){
    let code;
    do{code=crypto.randomUUID().replaceAll('-','').slice(0,12).toUpperCase();}while(rooms.has(code));
    const room={code,eventCode,team,phase:'waiting',deadline:null,started:null,ended:null,lastScoreAt:null,host:0,
      created:now(),members:new Map(),read:new Set(),solved:new Set(),hints:new Map(),
      notice:eventCode?'A organização iniciará todas as ilhas ao mesmo tempo.':'Compartilhe o código e espere sua equipe chegar.'};
    rooms.set(code,room);
    return room;
  }
  function startRoom(room,start){
    room.phase='active';room.started=start;room.deadline=start+ROUND;
    room.notice='Sinal aberto. Procurem o aviso de embarque e dividam a busca.';
  }
  function points(room){
    const evidence=[...room.read].filter(id=>SCORED_CLUES.has(id)).length;
    return evidence*10+room.solved.size*100+(room.phase==='won'?50:0);
  }
  function eventState(event,id){
    const entries=event.codes.map(code=>rooms.get(code));
    for(const room of entries)if(advance(room))broadcast(room);
    const order=entries.filter(room=>room.members.size>0).map(room=>({
      code:room.code,team:room.team,size:room.members.size,phase:room.phase,points:points(room),
      elapsed:room.lastScoreAt===null?null:room.lastScoreAt-room.started
    })).sort((a,b)=>b.points-a.points||(a.elapsed??Infinity)-(b.elapsed??Infinity)||a.team-b.team);
    let rank=0,previous=null;
    const ranking=order.map((row,i)=>{
      if(!previous||row.points!==previous.points||row.elapsed!==previous.elapsed)rank=i+1;
      previous=row;
      return {...row,rank};
    });
    return {code:event.code,organizer:event.owner===id,started:Boolean(event.started),
      complete:Boolean(event.started)&&entries.every(room=>room.phase==='expired'||room.phase==='won'),
      rooms:entries.map(room=>({code:room.code,team:room.team,size:room.members.size})),ranking};
  }
  function advance(room,time=now()){
    if(room.phase==='active'&&time>=room.deadline){
      room.phase='expired';room.ended=time;
      room.notice='A balsa saiu na hora prevista. Abram o relatório para rever as soluções e encerrar a missão.';
      return true;
    }
    return false;
  }
  function state(room,player){
    return {
      you:player.slot, code:room.code, host:!room.eventCode&&room.host===player.slot,
      eventCode:room.eventCode, team:room.team, points:points(room),
      phase:room.phase, deadline:room.deadline, serverTime:now(), notice:room.notice,
      solved:[...room.solved],
      players:[...room.members.values()].map(p=>({id:p.slot,name:p.name,x:p.x,y:p.y,color:p.color,direction:p.direction,online:p.online})),
      notebook:[...room.read].map(id=>({id,title:objects.find(o=>o.id===id).title,text:clues[id]})),
      hints:[...room.hints.entries()],
      solutions:room.phase==='expired'?puzzles.map(p=>p.hints[1]):[]
    };
  }
  function broadcast(room){
    for(const player of room.members.values())if(player.online)publish(player.id,state(room,player));
  }

  function roomAction(body,room,p){
    if(advance(room))broadcast(room);
    if(body.action==='start'){
      if(room.eventCode)throw fail('A organização inicia todas as equipes no painel do evento.',403);
      if(room.host!==p.slot||room.phase!=='waiting') throw fail('Apenas quem criou a sala pode iniciar.',403);
      startRoom(room,now());
      return {};
    }
    if(room.phase!=='active') throw fail('A partida precisa estar em andamento.',409);
    if(body.action==='move'){
      const {dx,dy}=body;
      if(!Number.isInteger(dx)||!Number.isInteger(dy)||Math.abs(dx)+Math.abs(dy)!==1) throw fail('Movimento inválido.');
      if(now()-p.lastStep<95) return {};
      p.lastStep=now();
      p.direction=dx<0?'left':dx>0?'right':dy<0?'up':'down';
      if(walkable(p.x+dx,p.y+dy)){p.x+=dx;p.y+=dy;}
      return {};
    }
    const obj=objects.find(candidate=>candidate.id===body.object);
    if(!obj||distance(p,obj)>2) throw fail('Aproxime seu avatar do objeto para interagir.',409);
    const puzzle=puzzles[obj.challenge];
    if(body.action==='inspect'){
      if(Object.hasOwn(clues,obj.id)){
        if(!room.read.has(obj.id)&&SCORED_CLUES.has(obj.id)){
          room.lastScoreAt=now();
          room.notice=p.name+' registrou uma pista: '+obj.title+'. (+10 pts)';
        }
        room.read.add(obj.id);
        return {view:'clue',title:obj.title,text:clues[obj.id]};
      }
      if(obj.id==='dock'){
        if(room.solved.size<2) return {view:'clue',title:obj.title,text:'O cais aguarda o sinal do farol e o manifesto da carga.'};
        return {view:'dock',title:obj.title,text:'A travessia está liberada. Embarcar encerra a partida para toda a equipe.'};
      }
      if(room.solved.has(obj.id)) return {view:'clue',title:obj.title,text:puzzle.success};
      if(obj.challenge===1&&!room.solved.has('beacon')) return {view:'clue',title:obj.title,text:'A balsa só recebe carga depois que o farol confirma a partida.'};
      const missing=puzzle.needs.filter(id=>!room.read.has(id)).map(id=>objects.find(o=>o.id===id).title);
      return {view:'puzzle',id:obj.id,title:puzzle.title,text:puzzle.prompt,options:puzzle.options,count:puzzle.count,
        ordered:puzzle.ordered,missing};
    }
    if(body.action==='board'&&obj.id==='dock'){
      if(room.solved.size!==puzzles.length) throw fail('Concluam os desafios antes de embarcar.',409);
      room.phase='won';room.ended=now();room.lastScoreAt=room.ended;room.notice='A equipe chegou ao Poppers 2.0.';
      return {};
    }
    if(!puzzle||room.solved.has(obj.id)||(obj.challenge===1&&!room.solved.has('beacon'))) throw fail('O desafio não está aberto.',409);
    if(body.action==='hint'){
      const count=room.hints.get(obj.id)??0;
      const index=Math.min(count,puzzle.hints.length-1);
      room.hints.set(obj.id,index+1);
      return {message:puzzle.hints[index]};
    }
    if(body.action==='solve'){
      const message=validate(puzzle,body.choices);
      if(message) return {message};
      if(!puzzle.needs.every(id=>room.read.has(id))) return {message:'A equipe precisa registrar todas as pistas do desafio no diário.'};
      room.solved.add(obj.id);room.lastScoreAt=now();room.notice=puzzle.success;
      return {solved:true,message:puzzle.success};
    }
    throw fail('Ação desconhecida.');
  }
  const event={code,owner:null,started:null,codes:Array.from({length:count},(_,i)=>makeRoom(code,i+1).code)};

  function join(id,roomCode){
    const room=rooms.get(roomCode);
    if(!room)throw fail('Abra o convite da sua equipe.');
    const existing=room.members.get(id);
    if(existing){
      existing.online=true;
      broadcast(room);
      return state(room,existing);
    }
    if(memberships.has(id))throw fail('Você já entrou por outra sala.');
    if(advance(room)||['expired','won'].includes(room.phase))throw fail('A partida desta equipe já terminou.');
    if(room.members.size>=MAX_PLAYERS)throw fail('A sala já tem cinco pessoas.');
    const slots=new Set([...room.members.values()].map(p=>p.slot));
    const slot=COLORS.findIndex((_,i)=>!slots.has(i));
    const p={id,slot,name:'Pessoa '+(slot+1),...SPAWN,color:COLORS[slot],direction:'down',lastStep:-Infinity,online:true};
    room.members.set(id,p);memberships.set(id,roomCode);broadcast(room);
    return state(room,p);
  }
  function run(id,cmd,body,owner=false){
    if(cmd==='/ranking')return eventState(event,owner?null:'guest');
    if(cmd==='/event/room'&&owner){
      const snapshot=eventState(event,null);
      if(snapshot.complete)throw fail('Este evento já terminou. Crie outro para abrir mais salas.');
      const room=makeRoom(event.code,event.codes.length+1);
      event.codes.push(room.code);
      if(event.started)startRoom(room,event.started);
      return eventState(event,null);
    }
    if(cmd==='/event/start'&&owner){
      if(!event.started){
        if(![...rooms.values()].some(r=>r.members.size))throw fail('Aguarde pelo menos uma equipe entrar.');
        event.started=now();
        for(const room of rooms.values()){startRoom(room,event.started);broadcast(room);}
      }
      return eventState(event,null);
    }
    if(!body||typeof body!=='object'||Array.isArray(body))throw fail('Pedido inválido.');
    if(cmd==='/room'&&!owner)return join(id,body.room);
    if(cmd==='/action'&&!owner){
      const room=rooms.get(body.room),player=room?.members.get(id);
      if(!player)throw fail('Abra o convite da sua equipe.');
      const result=roomAction(body,room,player);
      broadcast(room);
      return result;
    }
    throw fail('Ação indisponível.');
  }
  function disconnect(id){
    calls.delete(id);
    const room=rooms.get(memberships.get(id)), player=room?.members.get(id);
    if(!player)return;
    if(room.phase==='waiting'){
      room.members.delete(id);memberships.delete(id);
    }else player.online=false;
    broadcast(room);
  }
  function rate(id){
    const second=Math.floor(now()/1000),prior=calls.get(id);
    const count=prior?.second===second?prior.count+1:1;
    calls.set(id,{second,count});
    return count<=22;
  }
  function tick(){for(const room of rooms.values())if(advance(room))broadcast(room);}
  return {run,disconnect,rate,tick,linkCapacity:()=>event.codes.length*MAX_PLAYERS+32};
}
