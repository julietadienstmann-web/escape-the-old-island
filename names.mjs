export const AVATARS=['adventurer','archer','farmer','mage','princess'];
export const NICK_LENGTH=12;
export const TEAM_LENGTH=24;
const blocked=new Set([
  'admin','administrador','administradora','moderador','moderadora','moderator','organizador','organizadora',
  'suporte','support','oficial','oficialrd','staff','puta','puto','putinha','putaria','merda','bosta',
  'caralho','kralho','krl','porra','foda','fodase','foder','fdp','filhodaputa','filhadaputa','vaidarfoda',
  'vaitomanocu','tmnc','vsf','vaitefoder','viado','veado','bicha','boiola','traveco','arrombado',
  'arrombada','piranha','vagabunda','vagabundo','corno','buceta','cuzinho','cuzao','otario','nazista','nazi','hitler','nigga','nigger','faggot',
  'fuck','fucking','shit','bitch','cunt','porn','porno'
]);
const swaps={'0':'o','1':'i','3':'e','4':'a','5':'s','7':'t','8':'b','9':'g'};
export function nameKey(value){
  return value.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase();
}
function isBlocked(value){
  const plain=nameKey(value).replace(/[01345789]/g,digit=>swaps[digit]);
  const words=plain.split(/[ -]+/);
  if(words.some(word=>blocked.has(word)))return true;
  const joined=words.join('');
  return blocked.has(joined)||/^(admin|moderador|staff)(?:rd|[a-z])*$/.test(joined)||
    /filh[oa]daputa|vaitomanocu|vai\s*te\s*foder|nigg[ae]r?|\bfuck(?:ing)?\b/.test(plain);
}

export function safeName(value,kind){
  if(typeof value!=='string')throw Error('Digite um nome válido.');
  const name=value.normalize('NFKC').trim().replace(/ +/g,' ');
  const nick=kind==='nick', limit=nick?NICK_LENGTH:TEAM_LENGTH;
  const format=nick?/^[\p{Script=Latin}]+$/u:/^[\p{Script=Latin}0-9]+(?:[ -][\p{Script=Latin}0-9]+)*$/u;
  if(name.length<2||name.length>limit||!format.test(name)){
    throw Error(nick?'Use um apelido de 2 a 12 letras, sem espaço.':'Use 2 a 24 caracteres, com letras, números, espaços ou hífen.');
  }
  if((name.match(/\d/g)?.length??0)>=8||isBlocked(name))throw Error('Esse nome não é permitido. Escolha outro.');
  return name;
}
