export const WIDTH = 36, HEIGHT = 25, TILE = 24;
export const SPAWN = { x: 16, y: 19 };
export const DOCK = { x: 28, y: 18 };
export const MAX_PLAYERS = 5;
export const FERRY = { x: DOCK.x*TILE+44, y: DOCK.y*TILE+34 };
export const BOARDING_TILES=[{x:29,y:19},{x:30,y:19}];
export const isBoardingTile=(x,y)=>BOARDING_TILES.some(tile=>tile.x===x&&tile.y===y);
export const POINT_GROUP_TITLES={beacon:'Acender o farol',cargo:'Aprovar a carga',trip:'Orientação e embarque'};

export const objects = [
  { id:'notice', group:'trip', x:16, y:17, title:'Aviso de embarque', action:'Ler aviso', purpose:'Leia a mensagem inicial da travessia.', type:'board' },
  { id:'log', group:'beacon', x:7, y:10, title:'Diário do faroleiro', action:'Ler diário', purpose:'Procure uma pista sobre a ordem dos símbolos.', type:'book' },
  { id:'lookout', group:'beacon', x:21, y:5, title:'Placa do mirante', action:'Ler placa', purpose:'Leia outra pista sobre a ordem dos símbolos.', type:'board' },
  { id:'radio', group:'beacon', x:24, y:11, title:'Casa de rádio', action:'Ler mensagem', purpose:'Consulte a mensagem sobre um dos símbolos do farol.', type:'radio' },
  { id:'beacon', group:'beacon', x:11, y:6, title:'Painel do farol', action:'Abrir painel', purpose:'Use as três pistas para montar o código do farol.', type:'beacon', challenge:0 },
  { id:'manifest', group:'cargo', x:17, y:11, title:'Manifesto da balsa', action:'Ler manifesto', purpose:'Confira os tipos de carga e o limite de peso.', type:'book' },
  { id:'inspection', group:'cargo', x:9, y:17, title:'Posto de inspeção', action:'Ver inspeção', purpose:'Veja quais caixas estão autorizadas.', type:'board' },
  { id:'cargo', group:'cargo', x:24, y:16, title:'Galpão de carregamento', action:'Escolher carga', purpose:'Escolha as duas caixas que cumprem as regras.', type:'crate', challenge:1 },
  { id:'dock', group:'trip', ...DOCK, title:'Balsa', action:'Ver balsa', purpose:'Depois de aprovar a carga, siga a passarela iluminada para embarcar.', type:'boat' }
];

export const paths = [
  [16,19,16,11],[7,11,26,11],[11,6,11,11],[11,6,21,6],
  [9,16,16,16],[16,16,29,16],[28,16,28,19]
];

export const trees = [
  [8,8],[8,9],[6,12],[6,13],[8,14],[11,13],[12,14],[14,13],[14,15],
  [6,16],[7,18],[9,19],[10,19],[12,18],[13,20],[18,20],[19,19],[20,19],
  [18,15],[19,14],[20,14],[22,14],[25,14],[26,13],[27,12],[28,10],
  [25,9],[24,8],[26,8],[22,8],[20,9],[18,8],[17,7],[15,8],[14,7],
  [14,5],[16,3],[19,3],[20,4],[22,4],[23,5],[24,6],[10,4],[9,5],
  [27,14],[25,17],[26,18],[23,19],[21,20],[8,15],[12,9],[19,10]
];
const trunks = new Set(trees.map(([x,y])=>x+','+y));

export function ground(x,y) {
  if (x>=27&&x<=33&&y>=17&&y<=19) return 'dock';
  const shape = ((x-16.5)/13.8)**2+((y-11.8)/9.9)**2 + Math.sin(x*1.42+y)*.04;
  if(shape>1.32) return 'sea';
  if(shape>1.02) return 'shallows';
  if(shape>.77) return 'sand';
  if(paths.some(([x0,y0,x1,y1])=>x>=Math.min(x0,x1)&&x<=Math.max(x0,x1)&&y>=Math.min(y0,y1)&&y<=Math.max(y0,y1))) return 'path';
  return 'grass';
}
export function distance(a,b){ return Math.abs(a.x-b.x)+Math.abs(a.y-b.y); }
export function walkable(x,y){
  if(x<0||y<0||x>=WIDTH||y>=HEIGHT) return false;
  return !['sea','shallows'].includes(ground(x,y)) &&
    !trunks.has(x+','+y) && !objects.some(o=>o.x===x&&o.y===y) &&
    !(x>=10&&x<=12&&y>=3&&y<=5) &&
    !(x>=23&&x<=25&&y>=9&&y<=10);
}
