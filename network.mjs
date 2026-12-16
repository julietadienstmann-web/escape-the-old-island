import { createEvent } from './event.mjs?v=31';
import { roomCode } from './room-code.mjs';
import { canOrganize } from './organizer-access.mjs';

const eventID = /^(?:[A-HJ-NP-Z2-9]{8}|[a-f0-9]{32})$/;
const SOURCE = '0.peerjs.com';
let peer, link, connecting, host, currentEvent, watcher, ticker;
let soloEvent, soloTicker;
const pending = new Map();
const guests = new Map();
let requestId=0;

window.addEventListener('pagehide',()=>{
  if(host||!peer)return;
  const guest=peer;
  peer=null;
  guest.destroy();
});

function openPeer(id) {
  if(!globalThis.Peer) return Promise.reject(Error('O módulo multiplayer não carregou. Atualize a página.'));
  return new Promise((resolve,reject)=>{
    const conn=new Peer(id,{host:SOURCE,port:443,secure:true,debug:0});
    const timeout=setTimeout(()=>{conn.destroy();reject(Error('A conexão não abriu. Verifique sua rede e tente novamente.'));},10000);
    const failed=()=>{clearTimeout(timeout);conn.destroy();reject(Error('Não foi possível conectar ao serviço de salas.'));};
    conn.on('error',failed);
    conn.once('open',()=>{
      clearTimeout(timeout);conn.off('error',failed);
      conn.on('disconnected',()=>{if(!conn.destroyed)conn.reconnect();});
      conn.on('error',()=>{});
      resolve(conn);
    });
  });
}

function hostGuest(connection){
  const id=connection.peer;
  const previous=guests.get(id);
  if(!previous&&guests.size>=host.linkCapacity()){
    connection.on('open',()=>connection.close());return;
  }
  guests.set(id,connection);
  previous?.close();
  connection.on('data',data=>{
    if(!data||typeof data!=='object'||!Number.isSafeInteger(data.id)||typeof data.cmd!=='string')return;
    try{
      if(JSON.stringify(data).length>2048||!host.rate(id))throw Error('Aguarde um instante e tente novamente.');
      connection.send({id:data.id,result:host.run(id,data.cmd,data.body)});
    }catch(error){
      if(connection.open)connection.send({id:data.id,error:error.message||'Pedido inválido.'});
    }
  });
  connection.on('error',()=>connection.close());
  connection.on('close',()=>{
    if(guests.get(id)!==connection)return;
    guests.delete(id);host.disconnect(id);
  });
}

async function create(body){
  if(!await canOrganize())throw Error('Abra o link reservado da organização.');
  if(host)return host.run(null,'/event/rooms',body,true);
  if(peer)throw Error('Abra a página inicial em outra aba para organizar um novo evento.');
  if(!Number.isSafeInteger(body.count)||body.count<1)throw Error('Informe um número inteiro de salas, a partir de 1.');
  currentEvent=roomCode(8);
  peer=await openPeer('old-island-'+currentEvent);
  host=createEvent(currentEvent,body.count,(id,state)=>{
    if(id===null){watcher?.update(state);return;}
    const client=guests.get(id);
    if(client?.open)client.send({state});
  });
  ticker=setInterval(()=>host.tick(),750);
  peer.on('connection',hostGuest);
  window.addEventListener('pagehide',()=>{clearInterval(ticker);peer.destroy();},{once:true});
  return host.run(null,'/ranking',{},true);
}

function requestLink(code){
  if(!eventID.test(code??''))return Promise.reject(Error('Informe o código de sala ou abra o link do ranking.'));
  if(link?.open&&currentEvent===code)return Promise.resolve(link);
  if(connecting&&currentEvent===code)return connecting;
  if(connecting)return connecting.catch(()=>{}).then(()=>requestLink(code));
  if(link&&currentEvent!==code)link.close();
  currentEvent=code;
  connecting=(async()=>{
    peer??=await openPeer('old-island-player-'+crypto.randomUUID());
    return await new Promise((resolve,reject)=>{
      const channel=peer.connect('old-island-'+code,{reliable:true});
      const timeout=setTimeout(()=>{channel.close();reject(Error('A sala está indisponível. Confira se a organização está com o painel aberto.'));},10000);
      channel.on('error',()=>{clearTimeout(timeout);reject(Error('A organização precisa estar com o painel aberto.'));});
      channel.on('close',()=>{
        clearTimeout(timeout);
        reject(Error('A conexão com a sala foi encerrada.'));
        if(link!==channel)return;
        link=null;
        for(const callback of pending.values())callback({error:'Conexão interrompida. Volte à página inicial e digite o código novamente.'});
        pending.clear();
        watcher?.status('Conexão interrompida');
      });
      channel.on('data',message=>{
        if(message?.state)watcher?.update(message.state);
        else if(message&&pending.has(message.id)){
          const callback=pending.get(message.id);pending.delete(message.id);callback(message);
        }
      });
      channel.once('open',()=>{clearTimeout(timeout);link=channel;watcher?.status('Conectado');resolve(channel);});
    });
  })().finally(()=>{connecting=null;});
  return connecting;
}

const SOLO_ID='solo-player';
const soloView=(state,practice)=>({...state,solo:true,practice,eventCode:null,team:null});

export function startSolo(profile={},practice=false){
  stopSolo();
  soloEvent=createEvent('solo',1,(_id,state)=>watcher?.update(soloView(state,practice)),Date.now,{practice});
  const room=soloEvent.run(null,'/ranking',{},true).rooms[0].code;
  soloEvent.run(SOLO_ID,'/room',{room,...profile});
  soloEvent.run(null,'/event/start',{},true);
  soloTicker=setInterval(()=>soloEvent.tick(),750);
  return soloView(soloEvent.run(SOLO_ID,'/room',{room}),practice);
}
export function stopSolo(){
  clearInterval(soloTicker);
  soloEvent=null;
}

export async function rpc(cmd,body={},event){
  if(soloEvent&&cmd==='/action')return soloEvent.run(SOLO_ID,cmd,body);
  if(cmd==='/event')return create(body);
  if(host) {
    if(cmd==='/room')throw Error('Organize pela aba do painel. Para jogar também, abra o convite em uma nova aba.');
    return host.run(null,cmd,body,true);
  }
  const channel=await requestLink(event??currentEvent);
  return await new Promise((resolve,reject)=>{
    const id=++requestId;
    const timeout=setTimeout(()=>{pending.delete(id);reject(Error('A organização não respondeu. Tente novamente.'));},7000);
    pending.set(id,reply=>{clearTimeout(timeout);if(reply.error)reject(Error(reply.error));else resolve(reply.result);});
    try{channel.send({id,cmd,body});}
    catch(error){clearTimeout(timeout);pending.delete(id);reject(error);}
  });
}

export function subscribe(update,status){
  watcher={update,status};
  if(soloEvent)status('Modo solo');
  else if(host)status('Painel da organização');
  else if(link?.open)status('Conectado');
  return {close(){watcher=null;}};
}
