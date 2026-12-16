import { clues, puzzles, validate } from './puzzles.mjs?v=45';
import { AVATARS, nameKey, safeName } from './names.mjs';
import { roomCode } from './room-code.mjs';
import { MAX_PLAYERS, SPAWN, distance, isBoardingTile, objects, walkable } from './world.mjs?v=43';
import { MINUTE_MS, ROUND_MINUTES, OPENING_MS } from './round-timing.mjs?v=45';

const ROUND=ROUND_MINUTES*MINUTE_MS;
const SCORED_CLUES=new Set(puzzles.flatMap(puzzle=>puzzle.needs));
const COLORS=['#f1b74c','#6bdab9','#ff887e','#9eb6ff','#eeb1f1'];
function fail(text){return new Error(text);}

export function createEvent(code,count,publish,now=Date.now){
  const rooms=new Map(), memberships=new Map();
  const calls=new Map(), removed=new Set();
  let adminRoom=null, anonymousSerial=0;
  const ADMIN_ID=Symbol('organizer');
  function makeRoom(eventCode,team,round){
    let code;
    do{code=roomCode(5);}while(rooms.has(code));
    const room={code,eventCode,team,round,teamName:'Sala '+team,played:false,admin:null,passengers:null,phase:'waiting',deadline:null,started:null,ended:null,lastScoreAt:null,host:0,
      created:now(),members:new Map(),participants:new Map(),read:new Set(),solved:new Set(),hints:new Map(),
      notice:eventCode?'Você já entrou. Aguarde a organização iniciar a rodada.':'Compartilhe o código e espere sua equipe chegar.'};
    rooms.set(code,room);
    return room;
  }
  function remember(room,player){
    room.participants.set(nameKey(player.name),{id:player.id,name:player.name,avatar:player.avatar});
    room.played=true;
  }
  function startRoom(room,start,deadline=start+ROUND){
    room.played=room.members.size>0;room.phase='active';room.started=start;room.deadline=deadline;
    room.notice='';
    for(const player of room.members.values())remember(room,player);
  }
  function points(room){
    const evidence=[...room.read].filter(id=>SCORED_CLUES.has(id)).length;
    return evidence*10+room.solved.size*100+(room.phase==='won'?50:0);
  }
  const scoreTime=room=>room.lastScoreAt===null?null:room.lastScoreAt-room.started;
  function rankRooms(entries){
    const order=entries.filter(room=>room.played||room.members.size>0).map(room=>({
      team:room.team,name:room.teamName,size:room.members.size,phase:room.phase,points:points(room),
      elapsed:scoreTime(room),
      participants:[...(room.phase==='waiting'?room.members:room.participants).values()]
        .map(({name,avatar})=>({name,avatar}))
    })).sort((a,b)=>b.points-a.points||(a.elapsed??Infinity)-(b.elapsed??Infinity)||a.team-b.team);
    let rank=0,previous=null;
    const ranking=order.map((row,i)=>{
      if(!previous||row.points!==previous.points||row.elapsed!==previous.elapsed)rank=i+1;
      previous=row;
      return {...row,rank};
    });
    return ranking;
  }
  const finishedPhase=phase=>['expired','won','left'].includes(phase);
  function eventState(event,id){
    const rounds=new Map();
    for(const room of rooms.values()){
      if(advance(room))broadcast(room);
      if(!rounds.has(room.round))rounds.set(room.round,[]);
      rounds.get(room.round).push(room);
    }
    const current=rounds.get(event.round)??[];
    const rankings=[...rounds].map(([number,entries])=>({number,ranking:rankRooms(entries)}));
    return {code:event.code,organizer:event.owner===id,started:event.started!==null,round:event.round,
      opening:event.started!==null&&now()<event.started,
      durationMinutes:(event.deadline===null?event.plannedDuration:event.deadline-event.started)/MINUTE_MS,
      nextDurationMinutes:event.owner===id?event.plannedDuration/MINUTE_MS:undefined,
      complete:event.started!==null&&current.every(room=>finishedPhase(room.phase)),
      rooms:event.owner===id?[...rooms.values()].map(room=>({
        code:room.code,team:room.team,round:room.round,name:room.teamName,size:room.members.size,phase:room.phase,
        roster:finishedPhase(room.phase)
          ?[...room.participants.values()].map(({name,avatar})=>({name,avatar}))
          :[...room.members.values()].map(({id,name,avatar,online})=>({id,name,avatar,online})),
        hasAdmin:Boolean(room.admin),
        ...(finishedPhase(room.phase)?{points:points(room),elapsed:scoreTime(room)}:{})})):[],
      ranking:rankings.at(-1)?.ranking??[],rounds:rankings};
  }
  function advance(room,time=now()){
    if(room.phase==='active'&&time>=room.deadline){
      room.phase='expired';room.ended=time;
      room.notice='O tempo acabou. A balsa partiu e os pontos foram mantidos.';
      return true;
    }
    return false;
  }
  function state(room,player){
    return {
      you:player.slot, code:room.code, host:!room.eventCode&&room.host===player.slot,
      eventCode:room.eventCode, round:room.round, team:room.team, teamName:room.teamName, points:points(room), admin:player.admin===true,
      phase:room.phase, started:room.started, deadline:room.deadline, serverTime:now(), notice:room.notice,
      durationMinutes:room.phase==='waiting'?event.plannedDuration/MINUTE_MS:undefined,
      solved:[...room.solved],
      players:[...room.members.values(),...(room.admin?[room.admin]:[])].map(p=>({id:p.slot,name:p.name,avatar:p.avatar,admin:p.admin===true,x:p.x,y:p.y,color:p.color,direction:p.direction,online:p.online,boarded:Boolean(p.boarded)})),
      passengers:room.passengers?.map(({slot,name,avatar,color})=>({id:slot,name,avatar,color}))??null,
      notebook:[...room.read].filter(id=>SCORED_CLUES.has(id)).map(id=>({id,title:objects.find(o=>o.id===id).title,text:clues[id]})),
      hints:[...room.hints.entries()],
      solutions:room.phase==='expired'?puzzles.map(p=>p.solution):[]
    };
  }
  function broadcast(room){
    for(const player of room.members.values())if(player.online)publish(player.id,state(room,player));
    if(room.admin)publish(null,state(room,room.admin));
  }

  function roomAction(body,room,p){
    if(advance(room))broadcast(room);
    if(body.action==='start'){
      if(room.eventCode)throw fail('A organização inicia todas as equipes no painel do evento.',403);
      if(room.host!==p.slot||room.phase!=='waiting') throw fail('Apenas quem criou a sala pode iniciar.',403);
      startRoom(room,now()+OPENING_MS);
      return {};
    }
    if(body.action==='team-name'&&!p.admin){
      if(!['waiting','active'].includes(room.phase))throw fail('A partida já terminou.');
      const name=safeName(body.name,'team');
      if([...rooms.values()].some(other=>other!==room&&other.round===room.round&&nameKey(other.teamName)===nameKey(name)))throw fail('Outra equipe já usa esse nome.');
      room.teamName=name;
      return {};
    }
    if(room.phase!=='active'&&!p.admin) throw fail('A partida precisa estar em andamento.',409);
    if(room.phase==='active'&&now()<room.started)throw fail('Aguarde a abertura terminar para jogar.');
    if(body.action==='team-hint'&&!p.admin){
      const puzzle=puzzles.find(item=>item.id===body.object);
      if(!puzzle||(puzzle.id==='cargo'&&!room.solved.has('beacon')))throw fail('Essa etapa ainda não está disponível.');
      const opened=room.hints.get(puzzle.id)??0;
      if(!Number.isInteger(body.number)||body.number<1||body.number>puzzle.hints.length||body.number>opened+1){
        throw fail('Abra as dicas em ordem.');
      }
      if(body.number>opened){
        if(room.solved.has(puzzle.id))throw fail('A equipe já concluiu este desafio.');
        room.hints.set(puzzle.id,body.number);
      }
      return {opened:room.hints.get(puzzle.id)};
    }
    if(body.action==='move'){
      const {dx,dy}=body;
      if(!Number.isInteger(dx)||!Number.isInteger(dy)||Math.abs(dx)+Math.abs(dy)!==1) throw fail('Movimento inválido.');
      if(p.boarded&&dy!==-1)return {};
      if(now()-p.lastStep<95)return {};
      p.lastStep=now();
      p.direction=dx<0?'left':dx>0?'right':dy<0?'up':'down';
      if(walkable(p.x+dx,p.y+dy)){
        p.x+=dx;p.y+=dy;
        if(!p.admin)p.boarded=room.solved.size===puzzles.length&&isBoardingTile(p.x,p.y);
      }
      return {};
    }
    const obj=objects.find(candidate=>candidate.id===body.object);
    if(!obj||(!(obj.id==='dock'&&p.boarded)&&distance(p,obj)>2)) throw fail('Aproxime seu avatar do objeto para interagir.',409);
    const puzzle=puzzles[obj.challenge];
    if(p.admin){
      if(body.action!=='inspect')throw fail('O Admin acompanha a sala sem interferir no jogo.');
      return {view:'clue',title:obj.title,text:clues[obj.id]??puzzle?.prompt??'Cais de embarque da equipe.'};
    }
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
        if(room.solved.size<2) return {view:'clue',title:obj.title,text:room.solved.has('beacon')?'As luzes já estão acesas. Falta aprovar as duas caixas no galpão.':'Para embarcar, acenda o farol e aprove duas caixas no galpão.'};
        if(!p.boarded)return {view:'clue',title:obj.title,text:'Caminhe até o convés para subir na balsa.'};
        return {view:'dock',title:obj.title,text:'Quando todos estiverem na balsa, clique em Partir em viagem.'};
      }
      if(room.solved.has(obj.id)) return {view:'clue',title:obj.title,text:puzzle.success};
      if(obj.challenge===1&&!room.solved.has('beacon')) return {view:'clue',title:obj.title,text:'Primeiro, resolva o código no Painel do farol. Depois, volte aqui para escolher as duas caixas.'};
      const missing=puzzle.needs.filter(id=>!room.read.has(id)).map(id=>objects.find(o=>o.id===id).title);
      return {view:'puzzle',id:obj.id,title:puzzle.title,text:puzzle.prompt,options:puzzle.options,count:puzzle.count,
        ordered:puzzle.ordered,needs:puzzle.needs,missing};
    }
    if(obj.id==='dock'&&body.action==='depart'){
      if(room.solved.size!==puzzles.length)throw fail('Concluam os desafios antes de embarcar.');
      if(!p.boarded)throw fail('Caminhe até o convés para subir na balsa.');
      const aboard=[...room.members.values()].filter(player=>player.online);
      const missing=aboard.filter(player=>!player.boarded);
      if(missing.length){
        const names=new Intl.ListFormat('pt-BR').format(missing.map(player=>player.name));
        throw fail(names+(missing.length===1?' ainda precisa subir na balsa.':' ainda precisam subir na balsa.'));
      }
      room.passengers=aboard.map(player=>({slot:player.slot,name:player.name,avatar:player.avatar,color:player.color}));
      room.phase='won';room.ended=now();room.lastScoreAt=room.ended;room.notice='A equipe chegou ao Poppers 2.0.';
      return {};
    }
    if(!puzzle||room.solved.has(obj.id)||(obj.challenge===1&&!room.solved.has('beacon'))) throw fail('O desafio não está aberto.',409);
    if(body.action==='hint'){
      const count=room.hints.get(obj.id)??0;
      const next=Math.min(count+1,puzzle.hints.length);
      room.hints.set(obj.id,next);
      return {message:puzzle.hints[next-1]};
    }
    if(body.action==='solve'){
      if(!puzzle.needs.every(id=>room.read.has(id)))return {message:'Leiam as pistas que faltam antes de confirmar.'};
      const message=validate(puzzle,body.choices);
      if(message)return {message};
      room.solved.add(obj.id);room.lastScoreAt=now();room.notice=puzzle.success;
      if(obj.id==='cargo'){
        for(const player of room.members.values())player.boarded=isBoardingTile(player.x,player.y);
      }
      return {solved:true,message:puzzle.success};
    }
    throw fail('Ação desconhecida.');
  }
  const event={code,owner:null,round:1,started:null,deadline:null,plannedDuration:ROUND};
  function addRooms(count){
    for(let i=0;i<count;i++){
      const room=makeRoom(code,rooms.size+1,event.round);
      if(event.started!==null)startRoom(room,event.started,event.deadline);
    }
  }
  addRooms(count);

  function join(id,roomCode,profile){
    if(removed.has(id))throw fail('A organização removeu você deste evento.');
    const room=rooms.get(roomCode);
    if(!room)throw fail('Abra o convite da sua equipe.');
    const existing=room.members.get(id);
    const prior=rooms.get(memberships.get(id));
    if(prior&&prior!==room&&advance(prior))broadcast(prior);
    if(existing){
      existing.online=true;
      broadcast(room);
      return state(room,existing);
    }
    if(prior&&!finishedPhase(prior.phase))throw fail('Você já entrou por outra sala.');
    if(advance(room)||['expired','won','left'].includes(room.phase))throw fail('A partida desta equipe já terminou.');
    if(room.members.size>=MAX_PLAYERS)throw fail('A sala já tem cinco pessoas.');
    const slots=new Set([...room.members.values()].map(p=>p.slot));
    const slot=COLORS.findIndex((_,i)=>!slots.has(i));
    if(profile.avatar!==undefined&&!AVATARS.includes(profile.avatar))throw fail('Escolha um dos avatares disponíveis.');
    const name=profile.nick?safeName(profile.nick,'nick'):'Pessoa '+(++anonymousSerial);
    if([...room.members.values()].some(other=>nameKey(other.name)===nameKey(name)))throw fail('Esse apelido está em uso nesta sala. Se você já entrou em outra aba, volte para ela ou feche a outra aba e tente de novo.');
    const p={id,slot,name,avatar:profile.avatar??AVATARS[slot],...SPAWN,color:COLORS[slot],direction:'down',lastStep:-Infinity,online:true};
    if(prior&&prior!==room)leave(id,prior);
    room.members.set(id,p);memberships.set(id,roomCode);
    if(room.phase==='active')remember(room,p);
    broadcast(room);
    return state(room,p);
  }
  function adminExit(){
    if(!adminRoom)return;
    const room=adminRoom;adminRoom=null;room.admin=null;
    broadcast(room);
  }
  function adminEnter(roomCode){
    const room=rooms.get(roomCode);
    if(!room)throw fail('Esta sala não está disponível.');
    if(adminRoom!==room){
      adminExit();
      adminRoom=room;
      room.admin={id:ADMIN_ID,slot:MAX_PLAYERS,admin:true,name:'Admin',avatar:'mage',
        ...SPAWN,color:'#f8e38f',direction:'down',lastStep:-Infinity,online:true};
      broadcast(room);
    }
    return state(room,room.admin);
  }
  function leave(id,room,deliberate=true){
    room.members.delete(id);memberships.delete(id);
    if(deliberate&&room.phase==='active'&&!room.members.size){
      room.phase='left';room.ended=now();room.notice='A equipe encerrou a partida. Os pontos foram mantidos.';
    }
    broadcast(room);
    return {};
  }
  function managePlayer(body,remove){
    const source=rooms.get(body.room);
    const player=source?.members.get(body.player);
    if(!player)throw fail('Essa pessoa já saiu ou mudou de sala.');
    if(remove){
      removed.add(player.id);
      const key=nameKey(player.name);
      for(const room of rooms.values()){
        if(room.participants.get(key)?.id===player.id)room.participants.delete(key);
      }
      leave(player.id,source);
      if(player.online)publish(player.id,{removed:true});
      return eventState(event,null);
    }
    if(!player.online)throw fail('A pessoa precisa estar conectada para mudar de sala.');
    const target=rooms.get(body.destination);
    if(!target||target===source)throw fail('Escolha outra sala.');
    if(advance(target))broadcast(target);
    if(!['waiting','active'].includes(target.phase))throw fail('A sala de destino já terminou a partida.');
    if(target.members.size>=MAX_PLAYERS)throw fail('A sala de destino já tem cinco pessoas.');
    if([...target.members.values()].some(other=>nameKey(other.name)===nameKey(player.name))){
      throw fail('Já há uma pessoa com esse apelido na sala de destino.');
    }
    const used=new Set([...target.members.values()].map(other=>other.slot));
    const slot=COLORS.findIndex((_,index)=>!used.has(index));
    leave(player.id,source);
    const transferred={...player,boarded:false,slot,...SPAWN,color:COLORS[slot],direction:'down',lastStep:-Infinity};
    target.members.set(player.id,transferred);
    memberships.set(player.id,target.code);
    if(target.phase==='active')remember(target,transferred);
    broadcast(target);
    return eventState(event,null);
  }
  function run(id,cmd,body,owner=false){
    if(cmd==='/ranking')return eventState(event,owner?null:'guest');
    if(cmd==='/event/start'&&owner){
      if(event.started===null){
        const current=[...rooms.values()].filter(room=>room.round===event.round);
        if(!current.some(room=>room.members.size))throw fail('Aguarde pelo menos uma equipe da rodada atual entrar.');
        event.started=now()+OPENING_MS;event.deadline=event.started+event.plannedDuration;
        event.plannedDuration=ROUND;
        for(const room of current){startRoom(room,event.started,event.deadline);broadcast(room);}
      }
      return eventState(event,null);
    }
    if(!body||typeof body!=='object'||Array.isArray(body))throw fail('Pedido inválido.');
    if((cmd==='/event/room'||cmd==='/event/rooms')&&owner){
      const count=cmd==='/event/room'?1:body.count;
      if(!Number.isSafeInteger(count)||count<1)throw fail('Informe um número inteiro de salas, a partir de 1.');
      if(eventState(event,null).complete){
        event.round++;
        event.started=null;event.deadline=null;
      }
      addRooms(count);
      return eventState(event,null);
    }
    if(cmd==='/event/extend'&&owner){
      if(!Number.isSafeInteger(body.minutes)||body.minutes<=0)throw fail('Informe um número inteiro de minutos, a partir de 1.');
      const time=now();
      const active=[];
      for(const room of rooms.values()){
        if(advance(room,time))broadcast(room);
        if(room.phase==='active'&&room.round===event.round)active.push(room);
      }
      const forNextRound=event.started!==null&&!active.length;
      if(body.round!==undefined&&body.round!==event.round+Number(forNextRound)){
        throw fail('A rodada mudou. Feche a janela e abra Estender tempo novamente.');
      }
      const extra=body.minutes*MINUTE_MS;
      if(!active.length){
        const duration=event.plannedDuration+extra;
        if(!Number.isSafeInteger(time+OPENING_MS+duration))throw fail('Informe um número menor de minutos.');
        event.plannedDuration=duration;
        for(const room of rooms.values())if(room.phase==='waiting')broadcast(room);
        return eventState(event,null);
      }
      const deadline=event.deadline+extra;
      if(!Number.isSafeInteger(deadline))throw fail('Informe um número menor de minutos.');
      event.deadline=deadline;
      for(const room of active){room.deadline=deadline;broadcast(room);}
      return eventState(event,null);
    }
    if(cmd==='/admin/remove'&&owner)return managePlayer(body,true);
    if(cmd==='/admin/transfer'&&owner)return managePlayer(body,false);
    if(cmd==='/admin/enter'&&owner)return adminEnter(body.room);
    if(cmd==='/admin/leave'&&owner){adminExit();return {};}
    if(cmd==='/admin/action'&&owner){
      if(!adminRoom||adminRoom.code!==body.room)throw fail('Abra a sala no painel do evento.');
      const result=roomAction(body,adminRoom,adminRoom.admin);
      broadcast(adminRoom);
      return result;
    }
    if(cmd==='/room/preview'&&!owner){
      if(removed.has(id))throw fail('A organização removeu você deste evento.');
      const room=rooms.get(body.room);
      if(!room)throw fail('Código de sala não encontrado.');
      if(advance(room)||['expired','won','left'].includes(room.phase))throw fail('A partida desta sala já terminou.');
      if(room.members.size>=MAX_PLAYERS&&!room.members.has(id))throw fail('A sala já tem cinco pessoas.');
      return {name:room.teamName, size:room.members.size};
    }
    if(cmd==='/room'&&!owner)return join(id,body.room,body);
    if(cmd==='/room/leave'&&!owner){
      const room=rooms.get(body.room);
      if(!room?.members.has(id))throw fail('Seu avatar já saiu desta sala.');
      return leave(id,room);
    }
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
    const room=rooms.get(memberships.get(id));
    if(room)leave(id,room,false);
  }
  function rate(id){
    const second=Math.floor(now()/1000),prior=calls.get(id);
    const count=prior?.second===second?prior.count+1:1;
    calls.set(id,{second,count});
    return count<=22;
  }
  function tick(){for(const room of rooms.values())if(advance(room))broadcast(room);}
  return {run,disconnect,rate,tick,linkCapacity:()=>rooms.size*MAX_PLAYERS+32};
}
