import { AVATARS, TEAM_LENGTH, safeName } from './names.mjs';
import { WIDTH, HEIGHT, TILE, FERRY, BOARDING_TILES, POINT_GROUP_TITLES, distance, objects, walkable } from './world.mjs?v=48';
import { drawMap } from './art.mjs?v=48';
import { rpc, subscribe, startSolo, stopSolo } from './network.mjs?v=47';
import { prepareMusic, playIntro, playTimeUp, playDeparture, stopMusic } from './intro-audio.mjs?v=45';
import { ROUND_MINUTES, OPENING_MS } from './round-timing.mjs?v=47';
import { formatInvite, parseInvite } from './room-code.mjs';
import { canOrganize } from './organizer-access.mjs';
import { clues as clueCopy, puzzles } from './puzzles.mjs?v=45';

const $=id=>document.getElementById(id);
const canvas=$('map'),g=canvas.getContext('2d'),clockLabel=$('clock-label');
const mapWidth=WIDTH*TILE,mapHeight=HEIGHT*TILE;
function resizeMap(){
  const box=canvas.getBoundingClientRect();
  if(!box.width||!box.height)return;
  const density=Math.min(window.devicePixelRatio||1,2);
  const width=Math.round(box.width*density),height=Math.round(box.height*density);
  if(canvas.width===width&&canvas.height===height)return;
  canvas.width=width;
  canvas.height=height;
}
new ResizeObserver(resizeMap).observe(canvas);
window.addEventListener('resize',resizeMap);
const dialog=$('panel'), reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const dock=objects.find(object=>object.type==='boat');
const seenAdminRounds=new Set();
const openingControls=document.querySelectorAll('.map-toolbar,.milestones,.landmark-panel,#edit-team,#start,#controls-help,#briefing-help,#open-ranking');
const keys={ArrowUp:[0,-1],w:[0,-1],ArrowLeft:[-1,0],a:[-1,0],ArrowDown:[0,1],s:[0,1],ArrowRight:[1,0],d:[1,0]};
const hops=[[0,-1],[-1,0],[0,1],[1,0]];
let departureAt=null, state, stream, near, selectedPoint, modalPuzzle, keyHeld, movement=false, nextMove=0, goal, lastDraw=0, skew=0, rendered='';
let eventView, eventCode, eventHash='', eventTimer, eventSequence=0, rankingRound, pendingBrief=null, chosenAvatar=AVATARS[0];
const briefings=[
  {
    title:'Acendam o farol',
    intro:'Para acender o farol, monte um código de quatro símbolos. Cada pista ajuda a descobrir a posição de um símbolo no código.',
    steps:['No menu Pontos do mapa, procure o Diário do faroleiro, a Placa do mirante e a Casa de rádio. Cada local dá uma instrução sobre a ordem dos símbolos.','Vá ao Painel do farol. Abra Pistas deste desafio e selecione os quatro símbolos na ordem do código.'],
    first:'Explorar a ilha'
  },{
    title:'Preparem a carga',
    intro:'A luz acendeu. A balsa só aceita dois volumes autorizados para a travessia.',
    steps:['Procure o Manifesto da balsa para saber o peso e o tipo de carga permitidos. Consulte o Posto de inspeção para saber quais caixas podem viajar.','Vá ao Galpão de carregamento. Abra Pistas deste desafio e selecione as duas caixas que cumprem todas as regras.'],
    first:'Procurar as pistas'
  },{
    title:'Carga aprovada!',
    intro:'Caminhem até a balsa, no cais à direita do mapa.',
    steps:[],
    first:'Voltar ao mapa'
  }
];
const query=new URL(location.href).searchParams;
let invitedRoom=query.get('ilha'), invitedEvent=query.get('evento');
let mode='home', entryVersion=0, welcomeSeen=false, introStarted=false, openingAt=null, updatePuzzle;
canOrganize().then(allowed=>{
  if(allowed)entry('organizer');
  else if(query.has('organizar')){
    $('lobby-error').textContent='Para criar salas, abra o arquivo de acesso reservado e clique em Abrir painel da organização.';
  }
});
if(invitedRoom&&invitedEvent)entry('group','Sala '+invitedRoom);
function entry(next,title=''){
  mode=next;entryVersion++;
  const choosingAvatar=next==='solo'||next==='group';
  $('lobby').dataset.entry=choosingAvatar?'profile':next;
  $('player-entry').hidden=next!=='home';
  $('room-entry').hidden=next!=='code';
  $('organizer-tools').hidden=next!=='organizer';
  document.querySelector('.entry-stage').scrollTop=0;
  $('guest-join').hidden=!choosingAvatar;
  $('invited-room').textContent=title;
  $('join').textContent=next==='solo'?'Iniciar partida':'Entrar na equipe';
  $('lobby-error').textContent='';
  if(choosingAvatar)$('avatar-picker').querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
}
$('enter-game').onclick=()=>{entry('code');$('room-entry-code').focus({preventScroll:true});};
$('play-solo').onclick=()=>entry('solo','Partida individual');
$('cancel-entry').onclick=$('cancel-profile').onclick=()=>entry('home');
$('room-entry').onsubmit=async event=>{
  event.preventDefault();
  const control=$('find-room'), version=entryVersion;
  control.disabled=true;control.textContent='Buscando sala…';
  $('lobby-error').textContent='';
  try{
    const invite=parseInvite($('room-entry-code').value);
    const preview=await rpc('/room/preview',{room:invite.room},invite.event);
    if(version!==entryVersion)return;
    invitedEvent=invite.event;invitedRoom=invite.room;
    entry('group',preview.name);
  }catch(error){if(version===entryVersion)$('lobby-error').textContent=error.message;}
  finally{control.disabled=false;control.textContent='Continuar';}
};
function message(text){$('game-status').textContent=text;}
function node(tag,text,klass){
  const el=document.createElement(tag);
  if(text!==undefined)el.textContent=text;
  if(klass)el.className=klass;
  return el;
}
function button(title,action,klass){
  const el=node('button',title,klass);
  el.onclick=action;
  return el;
}
const api=(path,data)=>rpc(path,data,invitedEvent);
const action=(name,data={})=>api(state.admin?'/admin/action':'/action',{action:name,room:state.code,...data});
const avatarNames=['Explorador','Arqueira','Fazendeiro','Mago','Princesa'];
function avatarIcon(avatar){
  const icon=node('span',undefined,'avatar-icon');
  const img=node('img');
  img.src='./avatars/'+(AVATARS.includes(avatar)?avatar:AVATARS[0])+'.png';
  img.alt='';
  icon.append(img);
  return icon;
}
for(const [index,avatar] of AVATARS.entries()){
  const picker=button(avatarNames[index],()=>{
    chosenAvatar=avatar;
    for(const control of $('avatar-picker').children)control.setAttribute('aria-pressed',String(control.dataset.avatar===avatar));
  },'avatar-choice');
  picker.dataset.avatar=avatar;
  picker.setAttribute('aria-pressed',String(avatar===chosenAvatar));
  picker.prepend(avatarIcon(avatar));
  $('avatar-picker').append(picker);
}
function profile(){
  const nick=$('nick').value.trim();
  return {avatar:chosenAvatar,nick:nick?safeName(nick,'nick'):''};
}
const formatMinutes=minutes=>minutes+(minutes===1?' minuto':' minutos');
function formatElapsed(elapsed){
  return elapsed==null?'—':Math.floor(elapsed/60000)+':'+String(Math.floor(elapsed/1000)%60).padStart(2,'0')+'.'+String(elapsed%1000).padStart(3,'0');
}
const roomPhases={waiting:'Aguardando',active:'Jogando',expired:'Tempo esgotado',won:'Embarcou',left:'Equipe desistiu'};
function receive(next){
  if(next.removed){
    stopEvent();
    closeGame();
    $('lobby').hidden=false;
    entry('home');
    $('lobby-error').textContent='A organização removeu você deste evento.';
    return;
  }
  const transferred=state&&state.code!==next.code;
  const last=transferred?null:state?.phase, lastStage=transferred?null:state?.solved.length;
  const extraMinutes=last==='active'&&next.phase==='active'?(next.deadline-state.deadline)/60000:0;
  if(transferred){
    stopEvent();
    $('game').hidden=false;
    goal=null;keyHeld=null;near=null;pendingBrief=null;
    showPoint();
    if(dialog.open)dialog.close();
    canvas.focus({preventScroll:true});
  }
  const justBoarded=next.phase==='active'&&next.players.find(player=>player.id===next.you)?.boarded
    &&!state?.players.find(player=>player.id===state.you)?.boarded;
  state=next;skew=Date.now()-next.serverTime;
  if(justBoarded){goal=null;keyHeld=null;}
  const canWalk=next.phase==='active'||next.admin;
  $('landmark-go').disabled=!canWalk;
  $('landmark-go').textContent=canWalk?'Ir até o local':next.phase==='waiting'?'Aguardando a largada':'Rodada encerrada';
  startOpening();
  updateBoatControls();
  const hash=JSON.stringify([next.code,next.phase,next.you,next.admin,next.teamName,next.notice,next.deadline,next.points,next.solved,next.notebook,next.hints,next.players.map(p=>[p.id,p.name,p.avatar,p.online,p.admin,p.boarded])]);
  if(hash!==rendered){
    rendered=hash;
    $('room-name').textContent=next.solo?'Partida individual':next.teamName;
    $('leave').textContent=next.admin?'Voltar ao painel':'Sair da sala';
    $('edit-team').hidden=Boolean(next.solo||next.admin)||!['waiting','active'].includes(next.phase);
    $('briefing-help').hidden=next.phase!=='active';
    $('room-points').textContent=(next.admin?'Admin · ':'')+next.points+' pontos';
    $('open-ranking').hidden=!next.eventCode||next.admin;
    $('objective').textContent=next.phase==='waiting'?'Aguardando a equipe':
      next.phase==='won'?'Chegada ao Poppers 2.0':next.phase==='expired'||next.phase==='left'?'Fim do turno':
      next.solved.length===0?'Reativem o farol':next.solved.length===1?'Preparem a carga':'Reúnam-se no cais';
    for(const control of document.querySelectorAll('[data-hints]')){
      const id=control.dataset.hints, count=hintCount(id);
      control.textContent='Dicas '+count+'/2';
      control.disabled=next.admin||(!count&&(next.phase!=='active'||next.solved.includes(id)||(id==='cargo'&&!next.solved.includes('beacon'))));
    }
    for(const control of $('landmarks').querySelectorAll('button')){
      const found=next.notebook.some(clue=>clue.id===control.dataset.point);
      control.classList.toggle('found',found);
      if(found)control.setAttribute('aria-description','Pista registrada');
      else control.removeAttribute('aria-description');
      control.querySelector('.point-check').hidden=!found;
    }
    dialog.querySelector('.hint-panel')?.refreshHints?.();
    if(justBoarded)message('Você está a bordo. Abra Partir em viagem para conferir o embarque.');
    else if(extraMinutes>0)message('A organização adicionou '+formatMinutes(extraMinutes)+' à rodada.');
    else if(!goal)message(transferred?'A organização moveu você para '+next.teamName+'.':next.notice);
    $('start').hidden=!(next.host&&next.phase==='waiting');
    const finished=['won','expired','left'].includes(next.phase);
    $('report').hidden=!finished||next.admin;
    const completed=[next.solved.includes('beacon'),next.solved.includes('cargo'),next.phase==='won'];
    const current=next.phase==='active'?completed.indexOf(false):-1;
    for(const [index,step] of [...$('milestone-list').children].entries()){
      step.classList.toggle('done',completed[index]);
      if(index===current)step.setAttribute('aria-current','step');
      else step.removeAttribute('aria-current');
      step.firstElementChild.textContent=completed[index]?'✓':String(index+1);
      step.querySelector('small').textContent=completed[index]?'Concluída':index===current?'Agora':'Pendente';
    }
    $('crew').replaceChildren(...next.players.map(p=>{
      const item=node('li',undefined,p.online?'crew-item':'crew-item offline');
      item.append(avatarIcon(p.avatar),node('span',p.name+(p.id===next.you?' (você)':'')));
      return item;
    }));
    if(!next.admin&&next.phase==='active'&&(last!=='active'||next.solved.length!==lastStage)){
      pendingBrief=next.solved.length;
      if(modalPuzzle&&next.solved.includes(modalPuzzle)&&dialog.open)dialog.close();
      else openPendingBrief();
    }
    if(dialog.open&&modalPuzzle&&next.phase==='active')updatePuzzle?.();
    if(finished&&next.phase!==last){
      pendingBrief=null;
      endOpening();
      if(!next.admin){
        if(!$('game').hidden){
          if(next.phase==='expired')playTimeUp();
          if(next.phase==='won')playDeparture();
        }
        if(next.phase==='won'&&!reduced&&!$('game').hidden){
          departureAt=performance.now();
          $('room-actions').inert=true;
          goal=null;keyHeld=null;
          if(dialog.open)dialog.close();
          message('A balsa está partindo rumo ao Poppers 2.0!');
        }else showReport();
      }
    }
  }
}
function startOpening(){
  if(state?.phase!=='active'||introStarted||$('game').hidden)return;
  introStarted=true;
  const remaining=state.started-state.serverTime;
  if(!(remaining>0))return;
  if(state.admin){
    const round=state.eventCode+':'+(state.round??1);
    if(seenAdminRounds.has(round))return;
    seenAdminRounds.add(round);
  }
  const start=performance.now()+remaining-OPENING_MS;
  openingAt=start;
  goal=null;keyHeld=null;near=null;
  if(dialog.open)dialog.close();
  for(const control of openingControls)control.inert=true;
  playIntro(()=>Math.max(0,(performance.now()-start)/1000));
}
function endOpening(){
  if(openingAt===null)return;
  openingAt=null;
  for(const control of openingControls)control.inert=false;
  stopMusic();
}
function listen(){
  stream?.close();
  stream=subscribe(receive,status=>{$('connection').textContent=status;});
}
async function join(){
  $('lobby-error').textContent='';
  const control=$('join'), back=$('cancel-profile'), label=control.textContent;
  control.disabled=true;back.disabled=true;control.textContent='Entrando…';
  prepareMusic();
  try{
    rendered='';
    if(mode==='solo'){showGame(startSolo(profile()));return;}
    const joined=await api('/room',{room:invitedRoom,...profile()});
    showGame(joined);
  }catch(error){$('lobby-error').textContent=error.message;}
  finally{control.disabled=false;back.disabled=false;control.textContent=label;}
}
function showGame(joined){
  rendered='';departureAt=null;
  stopEvent();$('lobby').hidden=true;$('game').hidden=false;
  pendingBrief=null;welcomeSeen=false;introStarted=false;
  showPoint();
  canvas.focus({preventScroll:true});receive(joined);listen();
}
$('join').onclick=join;
$('start').onclick=()=>action('start').catch(error=>message(error.message));
function closeGame(){
  departureAt=null;
  $('room-actions').inert=false;
  endOpening();
  stopMusic();
  stream?.close();stopSolo();state=null;goal=null;keyHeld=null;near=null;pendingBrief=null;
  if(dialog.open)dialog.close();
  $('game').hidden=true;$('connection').textContent='';
}
$('leave').onclick=async()=>{
  const leaving=state;
  if(!leaving)return;
  const control=$('leave');
  control.disabled=true;
  let warning='';
  try{
    if(leaving.admin)await api('/admin/leave');
    else if(!leaving.solo)await api('/room/leave',{room:leaving.code});
  }catch(error){warning=error.message;}
  finally{control.disabled=false;}
  closeGame();
  if(leaving.admin)openEvent(leaving.eventCode);
  else {$('lobby').hidden=false;entry('home');$('lobby-error').textContent=warning;}
};
$('edit-team').onclick=()=>{
  const content=node('div');
  const label=node('label','Nome da sala');label.htmlFor='team-name-field';
  const input=node('input');input.id='team-name-field';input.maxLength=TEAM_LENGTH;
  input.autocomplete='off';input.value=state.teamName;
  const feedback=node('p',undefined,'status');feedback.setAttribute('role','status');
  const save=button('Salvar nome',async()=>{
    save.disabled=true;
    try{const name=safeName(input.value,'team');await action('team-name',{name});dialog.close();}
    catch(error){feedback.textContent=error.message;input.focus();}
    finally{save.disabled=false;}
  },'primary');
  input.addEventListener('keydown',e=>{if(e.key==='Enter')save.click();});
  content.append(label,input,feedback,save);
  show('Equipe','Editar nome da sala','Use até 24 caracteres. Escolha um nome de jogo, sem dados pessoais.',content);
  input.focus();
};
function clueText(id,text){
  return id==='inspection'?clueCopy.inspection:text;
}
function clueList(clues){
  const list=node('ul',undefined,'clue-list');
  for(const clue of clues)list.append(node('li',clueText(clue.id,clue.text)));
  return list;
}
function link(key,value){
  const url=new URL(location.href);
  url.search='';
  url.hash='';
  url.searchParams.set(key,value);
  return url;
}
async function copyText(value,success){
  try{await navigator.clipboard.writeText(value);$('event-feedback').textContent=success;}
  catch{$('event-feedback').textContent=value;}
}
function stopEvent(){
  ++eventSequence;
  clearInterval(eventTimer);
  eventCode=null;eventHash='';
  $('event').hidden=true;
}
function managePlayer(room,player){
  const body=node('div');
  const error=node('p',undefined,'status');error.setAttribute('role','status');
  const controls=node('div',undefined,'row');
  let busy=false;
  async function apply(command,extra,feedback){
    if(busy)return;
    busy=true;
    for(const control of controls.children)control.disabled=true;
    try{
      board(await api(command,{room:room.code,player:player.id,...extra}));
      dialog.close();
      $('event-feedback').textContent=feedback;
    }catch(exception){
      error.textContent=exception.message;
      for(const control of controls.children)control.disabled=false;
    }finally{busy=false;}
  }
  const options=eventView.rooms.filter(candidate=>candidate.code!==room.code&&candidate.size<5&&['waiting','active'].includes(candidate.phase));
  if(player.online&&options.length){
    const label=node('label','Sala de destino');label.htmlFor='move-destination';
    const select=node('select');select.id='move-destination';
    for(const option of options){
      const choice=node('option',option.name+' · '+option.size+'/5');
      choice.value=option.code;
      select.append(choice);
    }
    body.append(label,select);
    controls.append(button('Mover participante',()=>{
      const target=options.find(option=>option.code===select.value);
      apply('/admin/transfer',{destination:target.code},player.name+' agora está em '+target.name+'.');
    },'primary'));
  }else{
    body.append(node('p',player.online?'Nenhuma outra sala tem vaga disponível.':'A pessoa precisa estar conectada para mudar de sala.'));
  }
  const remove=button('Remover do evento',()=>{
    if(remove.dataset.confirm!=='yes'){
      remove.dataset.confirm='yes';remove.textContent='Confirmar remoção';
      error.textContent='A pessoa voltará à tela inicial e a vaga será liberada.';
      return;
    }
    apply('/admin/remove',{},player.name+' foi removido do evento.');
  },'remove-player');
  controls.append(remove);
  body.append(controls,error);
  show('Organização','Gerenciar '+player.name,'Sala atual · '+room.name,body,'Cancelar');
}
function roomCard(eventCode,room,closed=false,opening=false){
  const invite=formatInvite(eventCode,room.code);
  const card=node('article',undefined,'invite-card');
  const header=node('div',undefined,'invite-header');
  const title=node('h4',room.name);
  const nameRow=node('div',undefined,'invite-name');
  nameRow.append(title);
  if(!closed)nameRow.append(node('span',room.size+'/5','invite-capacity'));
  const metadata=node('div',undefined,'invite-meta');
  const status=opening&&room.phase==='active'?'Abertura':roomPhases[room.phase];
  const phase=closed?'Rodada '+(room.round??1)+' · '+status:status;
  metadata.append(node('code',invite,'invite-code'),node('span',phase,'invite-phase'));
  const identity=node('div',undefined,'invite-identity');
  identity.append(nameRow,metadata);
  header.append(identity);
  if(!closed){
    const controls=node('div',undefined,'row invite-actions');
    const copy=button('Copiar código',()=>copyText(invite,'Código de '+room.name+' copiado.'),'quiet');
    copy.setAttribute('aria-label','Copiar código de '+room.name);
    const enter=button(room.hasAdmin?'Voltar à sala':'Entrar como Admin',async()=>{
      enter.disabled=true;
      prepareMusic();
      try{showGame(await api('/admin/enter',{room:room.code}));}
      catch(error){$('event-feedback').textContent=error.message;}
      finally{enter.disabled=false;}
    });
    enter.setAttribute('aria-label',enter.textContent+' em '+room.name);
    controls.append(copy,enter);
    header.append(controls);
  }else if(room.points!==undefined&&room.roster.length){
    const result=node('div',undefined,'invite-result');
    result.append(node('span',room.points+' pts'));
    if(room.phase==='won'&&room.elapsed!=null)result.append(node('span',formatElapsed(room.elapsed)));
    header.append(result);
  }
  card.append(header);
  if(!room.roster.length){
    card.append(node('p',closed?'Sem participantes':'Aguardando participantes','invite-empty'));
    return card;
  }
  const roster=node('ul',undefined,'invite-roster');
  roster.setAttribute('aria-label','Participantes de '+room.name);
  for(const player of room.roster){
    const item=node('li');
    const label=player.name+(!closed&&!player.online?' · offline':'');
    const member=closed?node('span',undefined,'invite-member'):
      button('',()=>managePlayer(room,player),'invite-member');
    member.append(avatarIcon(player.avatar),node('span',label));
    if(!closed){
      member.setAttribute('aria-label','Gerenciar '+label+' em '+room.name);
      member.title='Gerenciar '+player.name;
    }
    item.append(member);
    roster.append(item);
  }
  card.append(roster);
  return card;
}
function board(view){
  const previous=eventView;
  eventView=view;
  const hash=JSON.stringify(view);
  const activeRooms=view.rooms.filter(room=>['active','waiting'].includes(room.phase));
  const archivedRooms=view.rooms.filter(room=>!['active','waiting'].includes(room.phase));
  const title='Rodada '+(view.round??1);
  $('event-status').textContent=view.complete?(view.organizer?title+' encerrada. Próxima rodada: '+formatMinutes(view.nextDurationMinutes??ROUND_MINUTES)+'.':'Todas as salas desta rodada terminaram.'):
    view.opening?'Abertura em andamento. O relógio começa assim que a música terminar.':
    view.started?(view.organizer&&view.durationMinutes?'Rodada em andamento · '+formatMinutes(view.durationMinutes)+' de duração total.':'Rodada em andamento. Os pontos são atualizados durante o jogo.'):
    view.organizer?title+' · '+formatMinutes(view.durationMinutes??ROUND_MINUTES)+' na largada. Distribua os códigos e inicie quando os grupos estiverem prontos.':'A rodada ainda não começou.';
  if(eventHash===hash)return;
  eventHash=hash;
  $('event-title').textContent=view.organizer?'Painel da organização':view.complete?'Ranking final':'Ranking do evento';
  $('event-start').hidden=!view.organizer||view.started;
  $('extend-event').hidden=!view.organizer;
  $('add-room').hidden=!view.organizer;
  $('team-invites').hidden=!view.organizer;
  $('copy-codes').hidden=!view.organizer||!activeRooms.length;
  $('no-active-rooms').hidden=activeRooms.length>0;
  $('finished-games').hidden=!view.organizer;
  $('show-finished').hidden=!view.organizer;
  $('show-finished').textContent='Equipes encerradas ('+archivedRooms.length+')';
  $('no-finished-rooms').hidden=archivedRooms.length>0;
  if(!previous||previous.code!==view.code||previous.organizer!==view.organizer||previous.opening!==view.opening||JSON.stringify(previous.rooms)!==JSON.stringify(view.rooms)){
    $('event-rooms').replaceChildren(...(view.organizer?activeRooms.map(room=>roomCard(view.code,room,false,view.opening)):[]));
    $('finished-rooms').replaceChildren(...(view.organizer?archivedRooms.sort((a,b)=>(b.round??1)-(a.round??1)).map(room=>roomCard(view.code,room,true)):[]));
  }
  renderRanking();
}
function selectedRanking(){
  return rankingRound===undefined?eventView.ranking:
    eventView.rounds?.find(round=>round.number===rankingRound)?.ranking??eventView.ranking;
}
function renderRanking(){
  const rounds=eventView.rounds??[];
  const controls=$('ranking-rounds');
  const current=rankingRound??eventView.round??1;
  controls.hidden=rounds.length<2;
  if(controls.children.length!==rounds.length){
    controls.replaceChildren(...[...rounds].reverse().map(round=>{
      const select=button('Rodada '+round.number,()=>{
        rankingRound=round.number;
        renderRanking();
      },'quiet');
      select.dataset.round=round.number;
      return select;
    }));
  }
  for(const option of controls.children)option.setAttribute('aria-pressed',String(Number(option.dataset.round)===current));
  const ranking=selectedRanking();
  $('scores-copy').hidden=!ranking.length;
  $('no-ranking').hidden=ranking.length>0;
  $('no-ranking').textContent='Ainda não há equipes no ranking desta rodada.';
  $('event-ranking').replaceChildren(...ranking.map(row=>{
    const tr=node('tr');
    const elapsed=formatElapsed(row.elapsed);
    const team=node('th',undefined,'ranking-team');
    team.scope='row';
    team.append(node('span',row.name,'ranking-name'));
    const participants=row.participants??[];
    if(participants.length){
      const list=node('ul',undefined,'ranking-members');
      list.setAttribute('aria-label','Integrantes de '+row.name);
      for(const player of participants){
        const item=node('li',undefined,'ranking-player');
        item.append(avatarIcon(player.avatar),node('span',player.name));
        list.append(item);
      }
      team.append(list);
    }
    tr.append(node('td',row.rank+'º','ranking-position'),team,
      node('td',String(row.points),'ranking-points'),node('td',elapsed),node('td',roomPhases[row.phase]));
    return tr;
  }));
}
async function refreshEvent(sequence){
  const id=eventCode;
  if(!id)return;
  try{
    const data=await rpc('/ranking',{},id);
    if(sequence!==eventSequence)return;
    board(data);
  }catch(error){
    if(sequence===eventSequence)$('event-status').textContent=error.message;
  }
}
function openEvent(code,seed){
  stopEvent();
  const sequence=eventSequence;
  eventCode=code;
  rankingRound=state?.admin?undefined:state?.round;
  $('lobby').hidden=true;$('game').hidden=true;$('event').hidden=false;
  window.scrollTo(0,0);
  $('event-title').textContent=seed?.organizer?'Painel da organização':'Ranking do evento';
  $('event-status').textContent='Carregando ranking…';
  $('event-feedback').textContent='';
  $('event-start').hidden=true;$('extend-event').hidden=true;$('add-room').hidden=true;$('copy-codes').hidden=true;$('team-invites').hidden=true;$('finished-games').hidden=true;$('show-finished').hidden=true;$('ranking-rounds').hidden=true;$('ranking-rounds').replaceChildren();$('scores-copy').hidden=true;
  $('event-ranking').replaceChildren();$('no-ranking').hidden=true;
  if(seed)board(seed);
  else refreshEvent(sequence);
  eventTimer=setInterval(()=>refreshEvent(sequence),2500);
}
$('create-event').onclick=async()=>{
  const control=$('create-event');control.disabled=true;
  try{
    const event=await api('/event',{count:Number($('team-count').value)});
    openEvent(event.code,event);
  }catch(error){$('lobby-error').textContent=error.message;}
  finally{control.disabled=false;}
};
$('event-start').onclick=async()=>{
  const control=$('event-start');control.disabled=true;
  try{board(await api('/event/start',{event:eventCode}));}
  catch(error){$('event-feedback').textContent=error.message;}
  finally{control.disabled=false;}
};
$('extend-event').onclick=()=>{
  const {complete,started,round,durationMinutes,nextDurationMinutes}=eventView;
  const target=round+Number(complete);
  const body=node('div');
  const form=node('form');
  const label=node('label','Minutos adicionais');label.htmlFor='extra-minutes';
  const input=node('input');input.id='extra-minutes';input.type='number';input.min='1';input.step='1';input.value='5';input.required=true;
  const error=node('p',undefined,'status');error.setAttribute('role','status');
  const confirm=node('button','Adicionar tempo','primary');confirm.type='submit';
  form.append(label,input,error,confirm);body.append(form);
  form.onsubmit=async event=>{
    event.preventDefault();
    if(confirm.disabled)return;
    confirm.disabled=true;
    const minutes=input.valueAsNumber;
    try{
      const updated=await api('/event/extend',{minutes,round:target});
      board(updated);
      if(dialog.open)dialog.close();
      $('event-feedback').textContent=updated.complete?'A próxima rodada começará com '+formatMinutes(updated.nextDurationMinutes)+'.':
        updated.started?formatMinutes(minutes)+' a mais para todas as salas em andamento.':
        'A rodada começará com '+formatMinutes(updated.durationMinutes)+'.';
    }catch(exception){error.textContent=exception.message;}
    finally{confirm.disabled=false;}
  };
  const duration=complete?nextDurationMinutes:durationMinutes;
  const description=complete?'Ajuste a duração inicial da próxima rodada.':started?
    'Os minutos extras entram ao mesmo tempo em todas as salas ainda abertas.':'Ajuste a duração inicial de todas as salas desta rodada.';
  show('Organização','Estender tempo da rodada',description+' Duração atual: '+formatMinutes(duration??ROUND_MINUTES)+'.',body,'Cancelar');
  input.focus();
};
$('show-finished').onclick=()=>{
  const heading=$('finished-title');
  heading.focus({preventScroll:true});
  const toolbar=document.querySelector('.event-toolbar');
  window.scrollTo(0,window.scrollY+heading.getBoundingClientRect().top-toolbar.offsetHeight-12);
};
$('add-room').onclick=()=>{
  const body=node('form');
  const label=node('label','Quantidade de salas');label.htmlFor='new-room-count';
  const input=node('input');input.id='new-room-count';input.type='number';input.min='1';input.step='1';input.value='1';input.required=true;
  const feedback=node('p',undefined,'status');feedback.setAttribute('role','status');
  const create=node('button','Confirmar criação','primary');create.type='submit';
  body.append(label,input,feedback,create);
  body.onsubmit=async event=>{
    event.preventDefault();
    if(create.disabled)return;
    create.disabled=true;
    try{
      const count=input.valueAsNumber;
      const previousRound=eventView.round;
      const result=await api('/event/rooms',{count});
      rankingRound=undefined;
      board(result);
      dialog.close();
      $('event-feedback').textContent=(count===1?'1 sala criada.':count+' salas criadas.')+
        (result.round!==previousRound?' A nova rodada está pronta para receber os jogadores.':'');
    }catch(error){feedback.textContent=error.message;}
    finally{create.disabled=false;}
  };
  const copy=eventView.complete?'As salas ficam na próxima rodada e aguardam o seu início.':
    eventView.started?'As novas salas entram na rodada em andamento com o mesmo tempo restante.':'Adicione salas à rodada que ainda vai começar.';
  show('Organização','Criar salas',copy,body,'Cancelar');
  input.focus();
};
$('copy-codes').onclick=()=>copyText(eventView.rooms.filter(room=>['waiting','active'].includes(room.phase))
  .map(room=>room.name+' · '+formatInvite(eventView.code,room.code)).join('\n'),'Códigos da rodada copiados.');
$('ranking-copy').onclick=()=>copyText(link('evento',eventCode).href,'Link do ranking copiado.');
$('scores-copy').onclick=()=>copyText(selectedRanking().map(row=>
  row.rank+'º · '+row.name+' · '+row.points+' pts').join('\n'),'Resultados copiados.');
$('event-back').onclick=()=>{
  stopEvent();
  if(state){$('game').hidden=false;startOpening();openPendingBrief();}
  else $('lobby').hidden=false;
};
$('open-ranking').onclick=()=>openEvent(state.eventCode);
if(invitedEvent&&!invitedRoom)openEvent(invitedEvent);
function show(label,title,copy,body,returnText='Voltar ao mapa',returnStyle='quiet',next){
  const section=$('panel-content');
  section.replaceChildren(node('div',label,'kicker'),node('h2',title),node('p',copy));
  section.children[1].id='dialog-title';
  section.children[2].id='dialog-copy';
  if(body)section.append(body);
  const proceed=button(returnText,typeof next==='function'?next:()=>dialog.close(),returnStyle);
  section.append(proceed);
  if(!dialog.open)dialog.showModal();
  proceed.focus({preventScroll:true});
  section.scrollTop=0;
  keyHeld=null;goal=null;
}
function listSteps(items){
  const list=node('ol');
  list.append(...items.map(text=>node('li',text)));
  return list;
}
function showControls(initial=false){
  const body=listSteps([
    'Ande com as setas, WASD ou os botões abaixo do mapa.',
    'Em Pontos do mapa, escolha um lugar e clique em Ir até o local.',
    'Perto de um objeto, aperte X ou clique no aviso sobre a ilha.',
    'Releia as pistas em Pistas deste desafio, dentro de cada enigma.'
  ]);
  show('Guia da ilha','Como jogar','Use Missão atual para ver qual é o próximo objetivo.',body,
    initial?'Explorar a ilha':'Voltar ao mapa',initial?'primary':'quiet');
}
function showWelcome(){
  const mission=node('p','Acendam o farol, aprovem duas caixas e embarquem na balsa antes de o tempo acabar.');
  show('Rumo ao Poppers 2.0','Boas-vindas à ilha',
    'Nesta ilha ficaram registros e ferramentas do jeito como trabalhamos até aqui. A balsa só tem espaço para duas caixas. O que faz sentido levar para o Poppers 2.0?',
    mission,'Como jogar','primary',()=>showControls(true));
}
function showBriefing(step){
  const phase=briefings[step];
  const intro=step===2&&state.solo?'Caminhe até a balsa, no cais à direita do mapa.':phase.intro;
  show('Missão '+(step+1)+' / '+briefings.length,phase.title,intro,phase.steps.length?listSteps(phase.steps):null,phase.first,'primary');
}
function openPendingBrief(){
  if(openingAt!==null||pendingBrief===null||dialog.open||!state||state.phase!=='active'||$('game').hidden)return;
  const step=pendingBrief;pendingBrief=null;
  if(step===0&&!welcomeSeen){welcomeSeen=true;showWelcome();}
  else showBriefing(step);
}
$('controls-help').onclick=()=>showControls();
$('briefing-help').onclick=()=>{if(state?.phase==='active')showBriefing(state.solved.length);};
$('close-panel').onclick=()=>dialog.close();
dialog.addEventListener('close',()=>{
  if(!dialog.open)dialog.classList.remove('opening-brief');
  modalPuzzle=null;updatePuzzle=null;keyHeld=null;
  if(state)canvas.focus({preventScroll:true});
  openPendingBrief();
});
function showReport(){
  const won=state.phase==='won', expired=state.phase==='expired';
  const body=node('div');
  body.append(node('p',state.points+(state.solo?' pontos na partida solo.':' pontos para a equipe.'),'finish-score'));
  body.append(node('p','O que do nosso jeito de trabalhar merece atravessar com a gente?'));
  if(state.solutions.length){
    const answers=node('details');
    answers.append(node('summary','Conferir as soluções'),listSteps(state.solutions));
    body.append(answers);
  }
  if(state.eventCode)body.append(button('Ver ranking do evento',()=>{
    dialog.close();openEvent(state.eventCode);
  }));
  const title=won?'Bem-vindos ao Poppers 2.0':expired?'O tempo acabou':'Travessia encerrada';
  const message=won?'O sinal chegou à balsa, a carga passou na inspeção e a equipe atravessou junta.':
    expired?'A balsa partiu e a rodada terminou. O tempo acabou só aqui no jogo. A gente tem o que precisa para seguir rumo ao Poppers 2.0.':state.notice;
  show('Diário da travessia',title,message,body);
}
$('report').onclick=showReport;

function hintCount(id){
  return (state?.hints??[]).find(([key])=>key===id)?.[1]??0;
}
function makeHints(id){
  const puzzle=puzzles.find(item=>item.id===id);
  const panel=node('div',undefined,'hint-panel');
  const list=node('ol');
  const feedback=node('p',undefined,'status');feedback.setAttribute('role','status');
  let requesting=false;
  const request=button('Abrir dica 1',async()=>{
    requesting=true;refresh();
    try{await action('team-hint',{object:id,number:hintCount(id)+1});}
    catch(error){feedback.textContent=error.message;}
    finally{requesting=false;refresh();}
  },'quiet');
  function refresh(){
    const opened=Math.min(hintCount(id),puzzle.hints.length);
    if(list.children.length!==opened)list.replaceChildren(...puzzle.hints.slice(0,opened).map(text=>node('li',text)));
    request.hidden=opened>=puzzle.hints.length||state?.phase!=='active'||state.solved.includes(id);
    request.textContent='Abrir dica '+(opened+1);
    request.disabled=requesting;
  }
  panel.refreshHints=refresh;
  panel.append(list,request,feedback);
  refresh();
  return panel;
}
for(const control of document.querySelectorAll('[data-hints]')){
  control.onclick=()=>{
    const id=control.dataset.hints;
    show('Etapas da travessia',id==='beacon'?'Dicas do farol':'Dicas da carga',
      'A equipe tem duas dicas neste desafio. As dicas abertas ficam disponíveis para todos.',makeHints(id));
  };
}

function updateBoatControls(){
  const panel=$('dock-boarding');
  if(!panel||!state)return;
  const crew=state.players.filter(player=>player.online&&!player.admin);
  const aboard=crew.filter(player=>player.boarded).length;
  const counter=$('dock-headcount');
  const count=aboard+' de '+crew.length+' a bordo';
  if(counter.textContent!==count)counter.textContent=count;
}
function boardingControls(dock){
  const body=node('div');body.id='dock-boarding';
  const counter=node('p',undefined,'dock-headcount');
  counter.id='dock-headcount';counter.setAttribute('role','status');
  const feedback=node('p',undefined,'status');feedback.setAttribute('role','status');
  const depart=button('Partir em viagem',async()=>{
    if(depart.disabled)return;
    depart.disabled=true;feedback.textContent='';
    try{await action('depart',{object:dock.id});}
    catch(error){feedback.textContent=error.message;}
    finally{depart.disabled=false;}
  },'primary');
  depart.id='depart-boat';
  body.append(counter,depart,feedback);
  return body;
}

async function inspect(target=near){
  if(openingAt!==null||!target||!state||dialog.open||(state.phase!=='active'&&!state.admin))return;
  const room=state.code;
  try{
    const view=await action('inspect',{object:target.id});
    if(dialog.open||state?.code!==room||(state.phase!=='active'&&!state.admin))return;
    const label=POINT_GROUP_TITLES[target.group];
    if(view.view==='puzzle'){showPuzzle(view,label);return;}
    const body=view.view==='dock'?boardingControls(target):null;
    const copy=view.view==='dock'&&state.solo
      ?'Você está a bordo. Quando quiser sair da Ilha Antiga, clique em Partir em viagem.'
      :view.text;
    show(label,view.title,clueText(target.id,copy),body);
    if(view.view==='dock')$('depart-boat')?.focus({preventScroll:true});
    updateBoatControls();
  }catch(error){message(error.message);}
}
function showPuzzle(view,label){
  const choices=view.ordered?Array(view.count).fill(null):[];
  const names=new Map(view.options.map(([id,label])=>[id,label.split(' · ')[0]]));
  const body=node('div'), row=node('div',undefined,view.ordered?'choices row draggable-choices':'choices row');
  const selection=node(view.ordered?'ol':'p',undefined,view.ordered?'signal-slots':'selection');
  const required=view.needs??objects.filter(object=>view.missing.includes(object.title)).map(object=>object.id);
  const answerArea=node('div');
  const warning=node('section',undefined,'missing-clues');
  const warningIntro=node('p');
  warningIntro.setAttribute('role','status');
  const destinations=node('ul');
  warning.append(node('h3','Ainda faltam pistas'),warningIntro,destinations);
  const feedback=node('p',undefined,'status');feedback.setAttribute('role','status');
  const controls=node('div',undefined,'row');
  const reference=node('details',undefined,'puzzle-reference');
  const clues=node('div');
  reference.append(node('summary','Pistas deste desafio'),clues);
  let submitting=false, lastClues='', lastMissing;
  const undo=button('Limpar seleção',()=>{
    if(view.ordered)choices.fill(null);
    else choices.length=0;
    changed();
  });
  const submit=button(view.ordered?'Confirmar código':'Confirmar carga',async()=>{
    submitting=true;update();
    try{
      const result=await action('solve',{object:view.id,choices:choices.filter(Boolean)});
      feedback.textContent=result.message;
      if(result.solved&&modalPuzzle===view.id&&dialog.open)dialog.close();
    }catch(error){feedback.textContent=error.message;}
    finally{submitting=false;update();}
  },'primary');
  function changed(){
    feedback.textContent='';
    update();
  }
  function placeSymbol(id,index){
    const origin=choices.indexOf(id);
    if(origin===index)return;
    if(origin!==-1)choices[origin]=choices[index];
    choices[index]=id;
    changed();
  }
  function bindDrag(control,readSymbol){
    let drag, ignoreClick=false;
    const badge=node('span',undefined,'signal-drag-preview');
    badge.setAttribute('aria-hidden','true');
    function targetAt(event){
      const slot=document.elementFromPoint(event.clientX,event.clientY)?.closest('.signal-slots li');
      return slot?.parentElement===selection?slot:null;
    }
    control.addEventListener('click',event=>{
      if(ignoreClick&&event.detail>0){
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },true);
    control.onpointerdown=event=>{
      const symbol=readSymbol();
      if(event.button!==0||!event.isPrimary||!symbol||submitting)return;
      ignoreClick=false;
      drag={symbol,pointer:event.pointerId,x:event.clientX,y:event.clientY,active:false};
      control.setPointerCapture(event.pointerId);
    };
    control.onpointermove=event=>{
      if(drag?.pointer!==event.pointerId)return;
      if(!drag.active){
        if(Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<6)return;
        drag.active=true;ignoreClick=true;
        badge.textContent=names.get(drag.symbol);
        body.append(badge);
        control.classList.add('dragging');
      }
      badge.style.transform='translate('+(event.clientX+12)+'px,'+(event.clientY+12)+'px)';
      const target=targetAt(event);
      for(const slot of selection.children)slot.classList.toggle('drag-over',slot===target);
    };
    function finish(event,drop){
      if(drag?.pointer!==event.pointerId)return;
      if(drag.active&&drop&&!submitting){
        const target=targetAt(event);
        if(target)placeSymbol(drag.symbol,Number(target.dataset.slot));
      }
      drag=null;
      badge.remove();
      control.classList.remove('dragging');
      selection.querySelector('.drag-over')?.classList.remove('drag-over');
    }
    control.onpointerup=event=>finish(event,true);
    control.onpointercancel=control.onlostpointercapture=event=>finish(event,false);
  }
  if(view.ordered){
    selection.setAttribute('aria-label','Ordem dos símbolos no código');
    for(let index=0;index<view.count;index++){
      const slot=node('li');
      slot.dataset.slot=index;
      const piece=button('Vazio',()=>{choices[index]=null;changed();},'signal-piece');
      slot.append(node('span',(index+1)+'º símbolo'),piece);
      bindDrag(piece,()=>choices[index]);
      selection.append(slot);
    }
  }
  function update(){
    const chosen=choices.filter(Boolean);
    if(view.ordered){
      for(const [index,slot] of [...selection.children].entries()){
        const piece=slot.querySelector('button'), chosenId=choices[index], name=names.get(chosenId);
        piece.textContent=name??'Vazio';
        piece.disabled=!chosenId||submitting;
        piece.setAttribute('aria-label',(index+1)+'º símbolo: '+(name?name+'. Clique para retirar.':'vazio'));
      }
    }else selection.textContent=chosen.length?chosen.map(id=>names.get(id)).join(' + '):'Nenhuma caixa selecionada';
    const notebook=state?.notebook??[];
    const missing=required.filter(id=>!notebook.some(clue=>clue.id===id));
    const found=notebook.filter(clue=>!view.needs||required.includes(clue.id));
    const listKey=found.map(clue=>clue.id).join(',');
    if(listKey!==lastClues){clues.replaceChildren(clueList(found));lastClues=listKey;}
    reference.hidden=found.length===0;
    const locked=missing.length>0;
    const restoreFocus=!locked&&warning.contains(document.activeElement);
    warning.hidden=!locked;
    answerArea.hidden=locked;
    const key=missing.join(',');
    if(key!==lastMissing){
      lastMissing=key;
      warningIntro.textContent=view.ordered
        ?'Antes de ativar o farol, abram as pistas nestes locais:'
        :'Antes de aprovar a carga, abram as pistas nestes locais:';
      destinations.replaceChildren(...missing.map(id=>{
        const point=objects.find(object=>object.id===id);
        const item=node('li');
        item.append(button(point.title,()=>{
          dialog.close();showPoint(point);visit(point);
        },'quiet'));
        return item;
      }));
    }
    if(restoreFocus)row.firstElementChild?.focus({preventScroll:true});
    for(const choice of row.children){
      choice.setAttribute('aria-pressed',String(choices.includes(choice.dataset.choice)));
      choice.disabled=submitting;
    }
    undo.disabled=submitting||!chosen.length;
    submit.disabled=submitting||chosen.length!==view.count||missing.length>0;
    hintsSummary.textContent='Dicas ('+hintCount(view.id)+'/2)';
  }
  for(const [id,label,sign] of view.options){
    const choice=button(sign+' '+label,()=>{
      const index=choices.indexOf(id);
      if(view.ordered){
        const slot=index===-1?choices.indexOf(null):index;
        if(slot!==-1)choices[slot]=index===-1?id:null;
      }else if(index>=0)choices.splice(index,1);
      else if(choices.length<view.count)choices.push(id);
      changed();
    });
    choice.dataset.choice=id;
    if(view.ordered)bindDrag(choice,()=>id);
    row.append(choice);
  }
  const hints=node('details',undefined,'puzzle-reference');
  const hintsSummary=node('summary');
  hints.append(hintsSummary,makeHints(view.id));
  controls.append(submit,undo);
  const instructions=view.ordered
    ?'Arraste os símbolos para as posições numeradas ou clique neles na ordem do código.'
    :view.text;
  body.append(warning,answerArea);
  answerArea.append(node('p',instructions),row,selection,controls,feedback,reference,hints);
  modalPuzzle=view.id;updatePuzzle=update;update();
  show(label,view.title,'',body);
}

async function move(dx,dy){
  if(openingAt!==null||!state||(state.phase!=='active'&&!state.admin)||dialog.open||movement)return;
  movement=true;nextMove=performance.now()+135;
  try{await action('move',{dx,dy});}
  catch(error){message(error.message);goal=null;}
  finally{movement=false;}
}
function route(start,target){
  const queue=[{x:start.x,y:start.y,first:null}],visited=new Set([start.x+','+start.y]);
  for(let i=0;i<queue.length;i++){
    const at=queue[i];
    if(distance(at,target)<=target.radius)return at.first;
    for(const [dx,dy] of hops){
      const x=at.x+dx,y=at.y+dy,key=x+','+y;
      if(!walkable(x,y)||visited.has(key))continue;
      visited.add(key);queue.push({x,y,first:at.first??[dx,dy]});
    }
  }
  return null;
}
function showPoint(object){
  selectedPoint=object;
  for(const control of $('landmarks').querySelectorAll('button')){
    control.setAttribute('aria-expanded',String(control.dataset.point===object?.id));
  }
  const detail=$('landmark-detail');
  detail.hidden=!object;
  $('landmark-go').hidden=object?.type==='boat';
  if(object)$('landmark-description').replaceChildren(
    node('span',POINT_GROUP_TITLES[object.group],'landmark-category'),node('strong',object.title),node('span',object.purpose));
}
function visit(object){
  if(!object||object.type==='boat'||openingAt!==null||(state?.phase!=='active'&&!state?.admin))return;
  message('Indo até '+(object.label??object.title)+'.');
  goal={x:object.x,y:object.y,radius:2,object};
  canvas.focus({preventScroll:true});
}
$('landmark-go').onclick=()=>visit(selectedPoint);
$('landmarks').replaceChildren(...Object.entries(POINT_GROUP_TITLES).map(([group,title])=>{
  const section=node('section',undefined,'point-group');
  section.dataset.group=group;
  section.append(node('h4',title));
  for(const object of objects.filter(point=>point.group===group)){
    const control=button(object.title,()=>{
      goal=null;keyHeld=null;showPoint(object);
      $('landmark-detail').scrollIntoView({block:'nearest',inline:'nearest'});
    },'quiet');
    const check=node('span',' ✓','point-check');
    check.hidden=true;check.setAttribute('aria-hidden','true');
    control.append(check);
    control.dataset.point=object.id;
    control.setAttribute('aria-expanded','false');
    control.setAttribute('aria-controls','landmark-detail');
    section.append(control);
  }
  return section;
}));
canvas.onclick=event=>{
  if(openingAt!==null||(state?.phase!=='active'&&!state?.admin))return;
  const box=canvas.getBoundingClientRect();
  const mapX=(event.clientX-box.left)*mapWidth/box.width;
  const mapY=(event.clientY-box.top)*mapHeight/box.height;
  const x=Math.floor(mapX/TILE),y=Math.floor(mapY/TILE);
  const p=state.players.find(player=>player.id===state.you);
  if(!p)return;
  const ferryClicked=Math.abs(mapX-FERRY.x)<=62&&mapY>=FERRY.y-27&&mapY<=FERRY.y+44;
  if(ferryClicked&&!state.admin&&state.solved.includes('cargo')){
    if(p.boarded)inspect(dock);
    else{
      const access=BOARDING_TILES.reduce((nearest,tile)=>distance(p,tile)<distance(p,nearest)?tile:nearest);
      keyHeld=null;goal={...access,radius:0};
    }
    return;
  }
  if(p.boarded)return;
  const object=objects.find(o=>o.x===x&&o.y===y);
  if(object){showPoint(object);visit(object);}
  else if(walkable(x,y))goal={x,y,radius:0};
};
document.addEventListener('keydown',event=>{
  if(openingAt!==null||!state||$('game').hidden||dialog.open||event.target.matches('input,textarea,select,[contenteditable]')||event.ctrlKey||event.metaKey||event.altKey)return;
  const key=event.key.length===1?event.key.toLowerCase():event.key;
  if(keys[key]){
    event.preventDefault();
    keyHeld=key;goal=null;
    if(!event.repeat&&performance.now()>=nextMove)move(...keys[key]);
  }
  if(key==='x'&&!event.repeat){event.preventDefault();inspect();}
});
document.addEventListener('keyup',event=>{if(keyHeld===event.key||keyHeld===event.key.toLowerCase())keyHeld=null;});
window.addEventListener('blur',()=>{keyHeld=null;});
document.querySelectorAll('[data-move]').forEach(control=>{
  control.onclick=()=>{
    goal=null;
    move(...control.dataset.move.split(',').map(Number));
    canvas.focus({preventScroll:true});
  };
});
$('near').onclick=()=>inspect();

function frame(t){
  requestAnimationFrame(frame);
  if(!state||$('game').hidden||t-lastDraw<(openingAt===null?36:16))return;
  lastDraw=t;
  const p=state.players.find(person=>person.id===state.you);
  if(!p)return;
  const readyToBoard=state.phase==='active'&&state.solved.includes('cargo')&&!state.admin;
  near=openingAt===null&&(state.phase==='active'||state.admin)
    ?p.boarded?dock:objects.filter(o=>!(readyToBoard&&o===dock)&&distance(p,o)<=2)
      .sort((a,b)=>distance(p,a)-distance(p,b))[0]
    :null;
  $('near').hidden=!near;
  if(near)$('near').textContent=p.boarded?'X · Partir em viagem':'X · '+near.action;
  if(openingAt===null&&!dialog.open&&t>=nextMove&&!movement){
    if(keyHeld)move(...keys[keyHeld]);
    else if(goal&&distance(p,goal)<=goal.radius){const target=goal.object;goal=null;if(target)inspect(target);}
    else if(goal){
      const step=route(p,goal);
      if(step)move(...step);
      else{message('Não encontrei um caminho até esse ponto. Tente andar com as setas.');goal=null;}
    }
  }
  const opening=openingAt!==null;
  const caption=opening?'Abertura':'Partida';
  if(clockLabel.textContent!==caption)clockLabel.textContent=caption;
  if(state.phase==='active'||state.phase==='waiting'){
    const elapsedThrough=Math.max(state.started??0,Date.now()-skew);
    const left=state.deadline?Math.max(0,Math.ceil((state.deadline-elapsedThrough)/1000)):(state.durationMinutes??ROUND_MINUTES)*60;
    $('clock').textContent=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
  }else if(state.phase==='expired'||state.phase==='left')$('clock').textContent='0:00';
  const progress=opening?Math.min(1,Math.max(0,(t-openingAt)/OPENING_MS)):1;
  const read=state.notebook.map(clue=>clue.id);
  g.setTransform(canvas.width/mapWidth,0,0,canvas.height/mapHeight,0,0);
  g.imageSmoothingEnabled=false;
  if(opening&&!reduced){
    const travel=Math.min(1,Math.max(0,(progress-.10)/.80));
    const ease=travel*travel*(3-2*travel);
    const zoom=.73+.27*ease;
    g.save();
    g.translate(mapWidth/2,mapHeight/2);
    g.scale(zoom,zoom);
    g.translate(-mapWidth/2-9*(1-ease),-mapHeight/2+21*(1-ease));
    drawMap(g,state.players,state.you,near,t,state.solved,read,progress>.88);
    g.restore();
  }else{
    const departure=state.phase==='won'&&!reduced
      ?departureAt===null?1:Math.min(1,(t-departureAt)/2450):0;
    drawMap(g,state.players,state.you,near,reduced?0:t,state.solved,read,true,departure,state.passengers,readyToBoard);
    if(departureAt!==null&&departure>=1){
      departureAt=null;$('room-actions').inert=false;showReport();
    }
  }
  if(opening&&progress===1){
    endOpening();
    dialog.classList.add('opening-brief');
    if(state.admin){
      show('Rumo ao Poppers 2.0','Boas-vindas à ilha',
        'Você entrou como Admin para acompanhar a equipe.',null,'Acompanhar sala','primary');
    }else openPendingBrief();
  }
}
requestAnimationFrame(frame);
