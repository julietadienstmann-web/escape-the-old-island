const preference='escape-island.music-muted';
const AudioEngine=window.AudioContext??window.webkitAudioContext;
const buttons=[...document.querySelectorAll('[data-music-toggle]')];
let muted=false, context, volume, recording, playing, request=null;

try{muted=localStorage.getItem(preference)==='yes';}catch{}

function updateButtons(){
  for(const button of buttons){
    button.hidden=!AudioEngine;
    button.setAttribute('aria-pressed',String(muted));
    button.textContent=muted?'Música desligada':'Música ligada';
  }
}

export function prepareIntro(){
  if(!AudioEngine)return;
  try{
    if(!context){
      context=new AudioEngine();
      volume=context.createGain();
      volume.gain.value=muted?0:.68;
      volume.connect(context.destination);
    }
    context.resume().catch(()=>{});
  }catch{}
}

export async function playIntro(){
  if(!context||request)return;
  const token=Symbol();
  request=token;
  const load=recording??=fetch(new URL('./poppers-abertura.wav',import.meta.url))
    .then(response=>{
      if(!response.ok)throw Error('A música de abertura está indisponível.');
      return response.arrayBuffer();
    }).then(bytes=>context.decodeAudioData(bytes));

  try{
    const audio=await load;
    if(request!==token||context.state!=='running'||playing)return;
    const source=context.createBufferSource();
    source.buffer=audio;source.connect(volume);
    source.onended=()=>{if(playing===source)playing=null;source.disconnect();};
    playing=source;source.start();
  }catch{
    if(recording===load)recording=null;
  }
}

export function stopIntro(){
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
window.addEventListener('pagehide',stopIntro);
