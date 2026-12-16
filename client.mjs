import { AVATARS, TEAM_LENGTH, safeName } from './names.mjs';
import { TILE, distance, objects, walkable } from './world.mjs';
import { drawMap } from './art.mjs?v=7';
import { rpc, subscribe, startSolo, stopSolo } from './network.mjs?v=11';
import { prepareIntro, playIntro, stopIntro } from './intro-audio.mjs?v=13';
import { formatInvite, parseInvite } from './room-code.mjs';
import { canOrganize } from './organizer-access.mjs';

const $=id=>document.getElementById(id);
const canvas=$('map'),g=canvas.getContext('2d');
const dialog=$('panel'), reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const keys={ArrowUp:[0,-1],w:[0,-1],ArrowLeft:[-1,0],a:[-1,0],ArrowDown:[0,1],s:[0,1],ArrowRight:[1,0],d:[1,0]};
const hops=[[0,-1],[-1,0],[0,1],[1,0]];
let state, stream, near, modalPuzzle, keyHeld, movement=false, nextMove=0, goal, lastDraw=0, skew=0, rendered='';
let eventView, eventCode, eventHash='', eventTimer, eventSequence=0, pendingBrief=null, chosenAvatar=AVATARS[0];
const briefings=[
  {
    title:'Acendam o farol',
    intro:'Para acender o farol, monte um código de quatro símbolos. Cada pista ajuda a descobrir a posição de um símbolo no código.',
    steps:['No menu Pontos do mapa, procure o Diário do faroleiro, a Placa do mirante e a Casa de rádio. Cada local dá uma instrução sobre a ordem dos símbolos.','Com as três pistas no Diário de bordo, vá ao Painel do farol. Clique no primeiro símbolo do código, depois no segundo, no terceiro e no quarto.'],
    first:'Explorar a ilha'
  },{
    title:'Preparem a carga',
    intro:'A luz acendeu. A balsa só aceita dois volumes autorizados para a travessia.',
    steps:['Procure o Manifesto da balsa para saber o peso e o tipo de carga permitidos. Consulte o Posto de inspeção para saber quais caixas podem viajar.','Vá ao Galpão de carregamento. Confira as duas pistas no Diário de bordo e selecione as duas caixas que cumprem todas as regras.'],
    first:'Procurar as pistas'
  },{
    title:'A balsa está pronta',
    intro:'O farol e a carga foram aprovados. A travessia para o Poppers 2.0 está liberada.',
    steps:['Sigam até a balsa no cais, ao leste do mapa.','Ao se aproximarem, abram a opção Embarcar para concluir a partida.'],
    first:'Seguir até a balsa'
  }
];
const query=new URL(location.href).searchParams;
let invitedRoom=query.get('ilha'), invitedEvent=query.get('evento');
let mode='home', welcomeSeen=false, introStarted=false;
canOrganize().then(allowed=>{
  if(allowed)entry('organizer');
  else if(query.has('organizar')){
    $('lobby-error').textContent='Para criar salas, abra o arquivo de acesso reservado e clique em Abrir painel da organização.';
  }
});
if(invitedRoom&&invitedEvent)entry('group','Sala '+invitedRoom);
function entry(next,title=''){
  mode=next;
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
  const control=$('find-room');
  control.disabled=true;
  $('lobby-error').textContent='';
  try{
    const invite=parseInvite($('room-entry-code').value);
    const preview=await rpc('/room/preview',{room:invite.room},invite.event);
    invitedEvent=invite.event;invitedRoom=invite.room;
    entry('group',preview.name);
  }catch(error){$('lobby-error').textContent=error.message;}
  finally{control.disabled=false;}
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
  if(transferred){
    stopEvent();
    $('game').hidden=false;
    goal=null;keyHeld=null;near=null;pendingBrief=null;
    if(dialog.open)dialog.close();
    canvas.focus({preventScroll:true});
  }
  state=next;skew=Date.now()-next.serverTime;
  if(next.phase==='active'&&!next.admin&&!introStarted){
    introStarted=true;
    playIntro();
  }
  const hash=JSON.stringify([next.code,next.phase,next.you,next.admin,next.teamName,next.notice,next.points,next.solved,next.notebook,next.players.map(p=>[p.id,p.name,p.avatar,p.online,p.admin])]);
  if(hash!==rendered){
    rendered=hash;
    $('room-code').textContent=next.solo?'Solo':formatInvite(next.eventCode,next.code);
    $('room-kind').textContent=next.solo?'Partida individual':next.admin?'Modo Admin · observação':'Sala online';
    $('leave').textContent=next.admin?'Voltar ao painel':'Sair da sala';
    $('invite').hidden=Boolean(next.solo||next.admin);
    $('edit-team').hidden=Boolean(next.solo||next.admin)||!['waiting','active'].includes(next.phase);
    $('briefing-help').hidden=next.phase!=='active';
    $('room-points').textContent=(next.team?next.teamName+' · ':'')+next.points+' pts';
    $('open-ranking').hidden=!next.eventCode||next.admin;
    $('objective').textContent=next.phase==='waiting'?'Aguardando a equipe':
      next.phase==='won'?'Chegada ao Poppers 2.0':next.phase==='expired'||next.phase==='left'?'Fim do turno':
      next.solved.length===0?'Reativem o farol':next.solved.length===1?'Preparem a carga':'Reúnam-se no cais';
    message(transferred?'A organização moveu você para '+next.teamName+'.':next.notice);
    $('start').hidden=!(next.host&&next.phase==='waiting');
    const finished=['won','expired','left'].includes(next.phase);
    $('report').hidden=!finished||next.admin;
    $('crew').replaceChildren(...next.players.map(p=>{
      const item=node('li',undefined,p.online?'crew-item':'crew-item offline');
      item.append(avatarIcon(p.avatar),node('span',p.name+(p.id===next.you?' (você)':'')));
      if(p.admin)item.append(node('span','Admin','admin-chip'));
      return item;
    }));
    const notebook=$('notebook');
    const open=new Set([...notebook.querySelectorAll('details[open]')].map(el=>el.dataset.clue));
    notebook.replaceChildren(...next.notebook.map(clue=>{
      const details=node('details');
      details.dataset.clue=clue.id;
      details.open=open.has(clue.id);
      details.append(node('summary',clue.title),node('p',clue.text));
      return details;
    }));
    $('empty').hidden=next.notebook.length>0;
    $('empty').textContent=next.solo?'As pistas que você ler serão registradas aqui.':'As pistas lidas pela equipe serão registradas aqui.';
    if(!next.admin&&next.phase==='active'&&(last!=='active'||next.solved.length!==lastStage)){
      pendingBrief=next.solved.length;
      if(modalPuzzle&&next.solved.includes(modalPuzzle)&&dialog.open)dialog.close();
      else openPendingBrief();
    }
    if(!next.admin&&finished&&next.phase!==last){pendingBrief=null;showReport();}
  }
}
function listen(){
  stream?.close();
  stream=subscribe(receive,status=>{$('connection').textContent=status;});
}
async function join(){
  $('lobby-error').textContent='';
  $('join').disabled=true;
  prepareIntro();
  try{
    rendered='';
    if(mode==='solo'){showGame(startSolo(profile()));return;}
    const joined=await api('/room',{room:invitedRoom,...profile()});
    showGame(joined);
  }catch(error){$('lobby-error').textContent=error.message;}
  finally{$('join').disabled=false;}
}
function showGame(joined){
  rendered='';
  stopEvent();$('lobby').hidden=true;$('game').hidden=false;
  pendingBrief=null;welcomeSeen=false;introStarted=false;
  canvas.focus({preventScroll:true});receive(joined);listen();
}
$('join').onclick=join;
$('start').onclick=()=>action('start').catch(error=>message(error.message));
function closeGame(){
  stopIntro();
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
  const label=node('label','Nome da equipe');label.htmlFor='team-name-field';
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
  show('Sala online','Editar nome da equipe','Use até 24 caracteres. Escolha um nome de jogo, sem dados pessoais.',content);
  input.focus();
};
$('invite').onclick=async()=>{
  const invite=formatInvite(state.eventCode,state.code);
  try{await navigator.clipboard.writeText(invite);$('copy-status').textContent='Código copiado.';}
  catch{$('copy-status').textContent=invite;}
};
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
function board(view){
  eventView=view;
  const hash=JSON.stringify(view);
  if(eventHash===hash)return;
  eventHash=hash;
  $('event-title').textContent=view.complete?'Ranking final':'Painel do evento';
  $('event-status').textContent=view.complete?'Todas as salas terminaram.':
    view.started?'Rodada em andamento. Os pontos são atualizados durante o jogo.':'Distribua os códigos das salas e inicie a rodada quando as equipes estiverem prontas.';
  $('event-start').hidden=!view.organizer||view.started;
  $('add-room').hidden=!view.organizer||view.complete;
  $('team-invites').hidden=!view.organizer;
  $('copy-codes').hidden=!view.organizer;
  $('scores-copy').hidden=!view.ranking.length;
  $('event-rooms').replaceChildren(...view.rooms.map(room=>{
    const invite=formatInvite(view.code,room.code);
    const card=node('div',undefined,'invite-card');
    const title=node('strong',room.name+' · '+room.size+'/5');
    const roster=node('ul',undefined,'crew');
    if(!room.roster.length)roster.append(node('li','Aguardando participantes','status'));
    for(const player of room.roster){
      const item=node('li',undefined,player.online?'crew-item':'crew-item offline');
      item.append(avatarIcon(player.avatar),node('span',player.name+(player.online?'':' · offline')));
      const manage=button('Gerenciar',()=>managePlayer(room,player),'roster-manage');
      manage.setAttribute('aria-label','Gerenciar '+player.name+' em '+room.name);
      item.append(manage);
      roster.append(item);
    }
    const adminButton=button(room.hasAdmin?'Voltar à sala como Admin':'Entrar como Admin',async()=>{
      adminButton.disabled=true;
      try{showGame(await api('/admin/enter',{room:room.code}));}
      catch(error){$('event-feedback').textContent=error.message;}
      finally{adminButton.disabled=false;}
    },'quiet');
    card.append(title,node('code',invite,'invite-code'),node('small',roomPhases[room.phase]),roster,button('Copiar código',()=>copyText(invite,'Código de '+room.name+' copiado.')),adminButton);
    return card;
  }));
  $('no-ranking').hidden=view.ranking.length>0;
  $('event-ranking').replaceChildren(...view.ranking.map(row=>{
    const tr=node('tr');
    const elapsed=row.elapsed===null?'—':Math.floor(row.elapsed/60000)+':'+String(Math.floor(row.elapsed/1000)%60).padStart(2,'0')+'.'+String(row.elapsed%1000).padStart(3,'0');
    for(const data of [row.rank+'º',row.name,row.points,elapsed,roomPhases[row.phase]])tr.append(node('td',String(data)));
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
    if(data.complete) clearInterval(eventTimer);
  }catch(error){
    if(sequence===eventSequence)$('event-status').textContent=error.message;
  }
}
function openEvent(code,seed){
  stopEvent();
  const sequence=eventSequence;
  eventCode=code;
  $('lobby').hidden=true;$('game').hidden=true;$('event').hidden=false;
  $('event-title').textContent='Painel do evento';
  $('event-status').textContent='Carregando ranking…';
  $('event-feedback').textContent='';
  $('event-start').hidden=true;$('add-room').hidden=true;$('copy-codes').hidden=true;$('team-invites').hidden=true;$('scores-copy').hidden=true;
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
$('add-room').onclick=async()=>{
  const control=$('add-room');control.disabled=true;
  try{
    const result=await api('/event/room',{event:eventCode});
    board(result);
    $('event-feedback').textContent='Equipe '+result.rooms.length+' criada. O código está na lista.';
  }catch(error){$('event-feedback').textContent=error.message;}
  finally{control.disabled=false;}
};
$('copy-codes').onclick=()=>copyText(eventView.rooms.map(room=>room.name+' · '+formatInvite(eventView.code,room.code)).join('\n'),'Códigos copiados.');
$('ranking-copy').onclick=()=>copyText(link('evento',eventCode).href,'Link do ranking copiado.');
$('scores-copy').onclick=()=>copyText(eventView.ranking.map(row=>
  row.rank+'º · '+row.name+' · '+row.points+' pts').join('\n'),'Resultados copiados.');
$('event-back').onclick=()=>{
  stopEvent();
  if(state){$('game').hidden=false;openPendingBrief();}
  else $('lobby').hidden=false;
};
$('open-ranking').onclick=()=>openEvent(state.eventCode);
if(invitedEvent&&!invitedRoom)openEvent(invitedEvent);
function show(label,title,copy,body,returnText='Voltar ao mapa',returnStyle='quiet',next){
  const section=$('panel-content');
  section.replaceChildren(node('div',label,'kicker'),node('h2',title),node('p',copy));
  section.children[1].id='dialog-title';
  if(body)section.append(body);
  section.append(button(returnText,typeof next==='function'?next:()=>dialog.close(),returnStyle));
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
  keyHeld=null;goal=null;
}
function listSteps(items){
  const list=node('ol');
  list.append(...items.map(text=>node('li',text)));
  return list;
}
function showControls(initial=false){
  const body=listSteps([
    'Ande com as setas ou WASD. Você também pode clicar no mapa ou escolher um destino em Pontos do mapa.',
    'Ao chegar perto de uma placa, um livro ou uma máquina, aperte X ou clique em Interagir.',
    'Comece pelo Aviso de embarque, perto de onde você aparece. Depois procure as três pistas do farol.',
    'As pistas ficam no Diário de bordo. Em equipe, basta uma pessoa ler para todos poderem consultar.'
  ]);
  show('Guia da ilha','Como jogar','O relógio corre durante a rodada. Use Ver a missão atual para consultar os próximos passos.',body,
    initial?'Explorar a ilha':'Voltar ao mapa',initial?'primary':'quiet');
}
function showWelcome(){
  show('Rumo ao Poppers 2.0','Boas-vindas à ilha',
    'A última balsa parte em 20 minutos. Para chegar ao Poppers 2.0, você precisa religar o farol, liberar duas caixas para a travessia e chegar ao cais a tempo.',
    null,'Como jogar','primary',()=>showControls(true));
}
function showBriefing(step){
  const phase=briefings[step];
  show('Missão '+(step+1)+' / '+briefings.length,phase.title,phase.intro,listSteps(phase.steps),phase.first,'primary');
}
function openPendingBrief(){
  if(pendingBrief===null||dialog.open||!state||state.phase!=='active'||$('game').hidden)return;
  const step=pendingBrief;pendingBrief=null;
  if(step===0&&!welcomeSeen){welcomeSeen=true;showWelcome();}
  else showBriefing(step);
}
$('controls-help').onclick=()=>showControls();
$('briefing-help').onclick=()=>{if(state?.phase==='active')showBriefing(state.solved.length);};
dialog.addEventListener('close',()=>{
  modalPuzzle=null;keyHeld=null;
  if(state)canvas.focus({preventScroll:true});
  openPendingBrief();
});
function showReport(){
  const won=state.phase==='won';
  const body=node('div');
  if(!won)for(const [i,answer] of state.solutions.entries()) body.append(node('p',(i+1)+'. '+answer));
  body.append(node('p',state.points+(state.solo?' pontos na partida solo.':' pontos para a equipe.')));
  body.append(node('p','O que do nosso jeito de trabalhar merece atravessar com a gente?'));
  if(state.eventCode)body.append(button('Ver ranking do evento',()=>{
    dialog.close();openEvent(state.eventCode);
  }));
  show('Diário da travessia',won?'Bem-vindos ao Poppers 2.0':'A maré virou',
    won?'O sinal chegou à balsa, a carga passou na inspeção e a equipe atravessou junta.':state.notice,body);
}
$('report').onclick=showReport;

async function inspect(target=near){
  if(!target||!state||dialog.open||(state.phase!=='active'&&!state.admin))return;
  const room=state.code;
  try{
    const view=await action('inspect',{object:target.id});
    if(state?.code!==room)return;
    if(view.view==='puzzle'){showPuzzle(view);return;}
    const body=node('div');
    if(view.view==='dock')body.append(button(state.solo?'Embarcar':'Embarcar com a equipe',async()=>{
      try{await action('board',{object:target.id});}
      catch(error){message(error.message);dialog.close();}
    },'primary'));
    show(view.view==='dock'?'Travessia':'Diário de bordo',view.title,view.text,body);
  }catch(error){message(error.message);}
}
function showPuzzle(view){
  const choices=[], body=node('div'), row=node('div',undefined,'choices row');
  const selection=node(view.ordered?'ol':'p',undefined,view.ordered?'signal-slots':'selection');
  if(view.ordered){
    selection.setAttribute('aria-label','Ordem dos símbolos no código');
    for(let index=0;index<view.count;index++)selection.append(node('li'));
  }
  const note=node('p',view.missing.length?'Ainda faltam pistas: '+view.missing.join(', ')+'. Abra Pontos do mapa para encontrar esses locais.':'Todas as pistas estão no Diário de bordo. Consulte o diário para montar a resposta.');
  const feedback=node('p',undefined,'status');feedback.setAttribute('role','status');
  const controls=node('div',undefined,'row');
  const undo=button('Limpar seleção',()=>{choices.length=0;update();});
  const submit=button(view.ordered?'Confirmar código':'Confirmar carga',async()=>{
    submit.disabled=true;
    try{
      const result=await action('solve',{object:view.id,choices});
      feedback.textContent=result.message;
      if(result.solved&&modalPuzzle===view.id&&dialog.open)dialog.close();
    }catch(error){feedback.textContent=error.message;}
    finally{update();}
  },'primary');
  const hint=button('Pedir dica',async()=>{
    hint.disabled=true;
    try{feedback.textContent=(await action('hint',{object:view.id})).message;}
    catch(error){feedback.textContent=error.message;}
    finally{hint.disabled=false;}
  });
  function update(){
    const chosen=choices.map(id=>view.options.find(([key])=>key===id)[1].split(' · ')[0]);
    if(view.ordered){
      for(const [index,slot] of [...selection.children].entries()){
        slot.replaceChildren(node('span',(index+1)+'º símbolo'),node('strong',chosen[index]??'Vazio'));
      }
    }else selection.textContent=chosen.join(' + ');
    for(const choice of row.children)choice.setAttribute('aria-pressed',String(choices.includes(choice.dataset.choice)));
    submit.disabled=choices.length!==view.count;
  }
  for(const [id,label,sign] of view.options){
    const choice=button(sign+' '+label,()=>{
      const index=choices.indexOf(id);
      if(index>=0)choices.splice(index,1);
      else if(choices.length<view.count)choices.push(id);
      update();
    });
    choice.dataset.choice=id;row.append(choice);
  }
  update();controls.append(submit,undo,hint);body.append(note,row,selection,controls,feedback);
  if(state.notebook.length){
    const reference=node('details',undefined,'puzzle-reference');
    reference.append(node('summary','Consultar pistas do Diário de bordo'));
    for(const clue of state.notebook)reference.append(node('strong',clue.title),node('p',clue.text));
    body.append(reference);
  }
  modalPuzzle=view.id;show('Desafio da ilha',view.title,view.text,body);
}

async function move(dx,dy){
  if(!state||(state.phase!=='active'&&!state.admin)||dialog.open||movement)return;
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
$('landmarks').replaceChildren(...objects.map(o=>button(
  o.title,()=>{
    if(state?.phase!=='active'&&!state?.admin)return;
    goal={x:o.x,y:o.y,radius:2,object:o};
    canvas.focus({preventScroll:true});
  },'quiet'
)));
canvas.onclick=event=>{
  if(state?.phase!=='active'&&!state?.admin)return;
  const box=canvas.getBoundingClientRect();
  const x=Math.floor((event.clientX-box.left)*canvas.width/box.width/TILE);
  const y=Math.floor((event.clientY-box.top)*canvas.height/box.height/TILE);
  const object=objects.find(o=>o.x===x&&o.y===y);
  if(object||walkable(x,y))goal={x,y,radius:object?2:0,object};
};
document.addEventListener('keydown',event=>{
  if(!state||dialog.open||event.target.matches('input,textarea,button,summary')||event.ctrlKey||event.metaKey||event.altKey)return;
  const key=event.key.length===1?event.key.toLowerCase():event.key;
  if(keys[key]){event.preventDefault();keyHeld=key;goal=null;}
  if(key==='x'&&!event.repeat){event.preventDefault();inspect();}
});
document.addEventListener('keyup',event=>{if(keyHeld===event.key||keyHeld===event.key.toLowerCase())keyHeld=null;});
window.addEventListener('blur',()=>{keyHeld=null;});
document.querySelectorAll('[data-move]').forEach(el=>{el.onclick=()=>{goal=null;move(...el.dataset.move.split(',').map(Number));};});
$('near').onclick=$('interact').onclick=()=>inspect();

function frame(t){
  requestAnimationFrame(frame);
  if(!state||t-lastDraw<36)return;
  lastDraw=t;
  const p=state.players.find(person=>person.id===state.you);
  if(!p)return;
  near=(state.phase==='active'||state.admin)?objects.filter(o=>distance(p,o)<=2).sort((a,b)=>distance(p,a)-distance(p,b))[0]:null;
  $('near').hidden=!near;$('interact').disabled=!near;
  if(near)$('near').textContent='X · '+near.title;
  if(!dialog.open&&t>=nextMove&&!movement){
    if(keyHeld)move(...keys[keyHeld]);
    else if(goal&&distance(p,goal)<=goal.radius){const target=goal.object;goal=null;if(target)inspect(target);}
    else if(goal){const step=route(p,goal);if(step)move(...step);else goal=null;}
  }
  if(state.phase==='active'||state.phase==='waiting'){
    const left=state.deadline?Math.max(0,Math.ceil((state.deadline-Date.now()+skew)/1000)):1200;
    $('clock').textContent=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
  }else if(state.phase==='expired'||state.phase==='left')$('clock').textContent='0:00';
  const avatars=state.players;
  drawMap(g,avatars,state.you,near,reduced?0:t,state.solved,state.notebook.map(clue=>clue.id));
}
requestAnimationFrame(frame);
