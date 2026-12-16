const preference='escape-island.music-muted';
const AudioEngine=window.AudioContext??window.webkitAudioContext;
const buttons=[...document.querySelectorAll('[data-music-toggle]')];
const tracks={intro:'./poppers-abertura.wav?v=16',timeUp:'./poppers-tempo-esgotado.wav',departure:'./poppers-partida-da-balsa.wav'};
const recordings=new Map();
let muted=false, context, volume, playing, request=null;

try{muted=localStorage.getItem(preference)==='yes';}catch{}

function updateButtons(){
  for(const button of buttons){
    button.hidden=!AudioEngine;
    button.setAttribute('aria-pressed',String(muted));
    button.title=muted?'Ativar música':'Silenciar música';
  }
}

export function prepareMusic(){
  if(!AudioEngine)return;
  try{
    if(!context){
      context=new AudioEngine();
      volume=context.createGain();
      volume.gain.value=muted?0:.68;
      volume.connect(context.destination);
    }
    context.resume().catch(()=>{});
    for(const track of Object.keys(tracks))getRecording(track);
  }catch{}
}

function getRecording(track){
  if(!recordings.has(track)){
    const load=fetch(new URL(tracks[track],import.meta.url)).then(response=>{
      if(!response.ok)throw Error('Não foi possível carregar a música.');
      return response.arrayBuffer();
    }).then(bytes=>context.decodeAudioData(bytes));
    recordings.set(track,load);
    load.catch(()=>{if(recordings.get(track)===load)recordings.delete(track);});
  }
  return recordings.get(track);
}

async function playMusic(track,offset=()=>0){
  if(!context||request)return;
  const token=Symbol();
  request=token;

  try{
    const audio=await getRecording(track);
    if(request!==token||context.state!=='running'||playing)return;
    const skip=offset();
    if(skip>=audio.duration)return;
    const source=context.createBufferSource();
    source.buffer=audio;source.connect(volume);
    source.onended=()=>{if(playing===source)playing=null;source.disconnect();};
    playing=source;source.start(0,skip);
  }catch{
    if(request===token)request=null;
  }
}

export function playIntro(offset){return playMusic('intro',offset);}
export function playTimeUp(){
  stopMusic();
  return playMusic('timeUp');
}

export function playDeparture(){
  stopMusic();
  return playMusic('departure');
}

export function stopMusic(){
  request=null;
  if(playing){playing.stop();playing=null;}
}

for(const button of buttons){
  button.onclick=()=>{
    muted=!muted;
    try{localStorage.setItem(preference,muted?'yes':'no');}catch{}
    if(volume)volume.gain.setTargetAtTime(muted?0:.68,context.currentTime,.015);
    updateButtons();
  };
}
updateButtons();
window.addEventListener('pagehide',stopMusic);
