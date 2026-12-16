// A chave do painel é entregue à organização fora do repositório.
const ORGANIZER_HASH='c8b25727a91ee024b35410a6078aefcf9f56a9a4f9321d02ae7a823651f7e10d';

export async function canOrganize(fragment=location.hash){
  const key=new URLSearchParams(fragment.slice(1)).get('admin');
  if(!key||!/^[A-Za-z0-9_-]{43}$/.test(key)||!globalThis.crypto?.subtle)return false;
  const bytes=new TextEncoder().encode(key);
  const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))]
    .map(byte=>byte.toString(16).padStart(2,'0')).join('');
  return hash===ORGANIZER_HASH;
}
