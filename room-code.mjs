const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function roomCode(size){
  return [...crypto.getRandomValues(new Uint8Array(size))]
    .map(byte=>alphabet[byte&31]).join('');
}
export function formatInvite(event,room){
  return event.length===8?event+'-'+room:room;
}
export function parseInvite(value){
  const code=value.toUpperCase().replace(/[\s-]/g,'');
  if(!/^[A-HJ-NP-Z2-9]{13}$/.test(code))throw Error('Digite o código de 13 caracteres da sua sala.');
  return {event:code.slice(0,8),room:code.slice(8)};
}
