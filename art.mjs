import { WIDTH, HEIGHT, TILE, ground, trees, objects } from './world.mjs';

const fill=(g,color,x,y,w,h)=>{g.fillStyle=color;g.fillRect(x,y,w,h);};
const terrain={
  sea:['#297785','#3e8f97','#287381'],shallows:['#56a9a8','#85c6b9','#4ea6a2'],sand:['#deb580','#f2ce98','#c3986b'],
  path:['#bb996e','#d0b282','#9f825c'],grass:['#59915c','#6ba069','#467a50'],dock:['#9a6349','#b57c56','#694735']
};
function variation(x,y,n){return ((x*73+y*41+n*17)%127+127)%127;}
function terrainTile(g,x,y){
  const kind=ground(x,y),c=terrain[kind],a=x*TILE,b=y*TILE;
  fill(g,c[0],a,b,TILE,TILE);
  for(let i=0;i<4;i++){
    const left=variation(x,y,i)%21,top=variation(y,x,i+7)%22;
    fill(g,i%2?c[1]:c[2],a+left,b+top,kind==='sea'||kind==='shallows'?4:2,1);
  }
  if(kind==='dock'){
    for(let i=0;i<24;i+=6){fill(g,c[2],a,b+i,24,1);fill(g,c[1],a,b+i+1,24,1);}
  }
  if(kind==='shallows'&&ground(x,y-1)==='sea')fill(g,'#6bb6ae',a,b+1,24,1);
  if(kind==='sand'&&ground(x,y-1)==='shallows')fill(g,'#b6ded0',a,b,24,2);
}
function palm(g,x,y,variant){
  const p=variant%2?['#244c41','#387256','#53945c','#70a765']:['#244e44','#3a7758','#579760','#82b96d'];
  fill(g,'#293f3566',x-12,y+2,30,8);
  fill(g,'#5b4536',x-3,y-15,8,24);fill(g,'#a87950',x-2,y-14,4,21);
  fill(g,p[0],x-19,y-18,37,10);fill(g,p[0],x-12,y-28,28,17);fill(g,p[0],x-4,y-33,14,14);
  fill(g,p[1],x-16,y-21,30,12);fill(g,p[1],x-9,y-29,22,11);
  fill(g,p[2],x-13,y-22,26,5);fill(g,p[2],x-5,y-28,16,6);
  fill(g,p[3],x-7,y-26,11,2);fill(g,p[3],x-12,y-20,9,2);
  fill(g,p[0],x-19,y-16,6,4);fill(g,p[0],x+12,y-14,7,5);
}
function beacon(g,x,y){
  fill(g,'#29433b7a',x-22,y+3,48,12);fill(g,'#514a49',x-16,y-53,32,61);
  fill(g,'#e3cdaf',x-13,y-45,26,49);
  for(let i=0;i<3;i++){fill(g,'#b76250',x-13,y-42+i*15,26,7);fill(g,'#dd8c62',x-12,y-42+i*15,17,2);}
  fill(g,'#725b51',x+8,y-44,4,48);fill(g,'#2e383a',x-7,y-61,14,13);
  fill(g,'#ffe5a1',x-4,y-57,8,8);fill(g,'#533f41',x-12,y-64,24,4);fill(g,'#765459',x-9,y-68,18,4);
  fill(g,'#503e38',x-5,y-7,10,11);
}
function cabin(g,x,y){
  fill(g,'#28444375',x-31,y+2,66,10);
  fill(g,'#584538',x-27,y-24,54,31);fill(g,'#bb8e60',x-24,y-21,48,27);
  for(let i=0;i<5;i++)fill(g,'#8c654a',x-24,y-16+i*5,48,1);
  fill(g,'#354447',x+6,y-10,10,15);fill(g,'#487c79',x-16,y-11,12,9);fill(g,'#9ed0b4',x-15,y-10,10,2);
  fill(g,'#644634',x-31,y-30,62,11);fill(g,'#9e6149',x-26,y-38,52,11);fill(g,'#cc8759',x-19,y-43,38,7);
  fill(g,'#deb076',x-17,y-44,34,3);fill(g,'#dbc3a2',x+15,y-43,3,14);fill(g,'#dbc3a2',x+8,y-41,17,2);
}
function boat(g,x,y){
  fill(g,'#86c8be',x-38,y+12,77,3);fill(g,'#30646a',x-37,y+1,75,11);
  fill(g,'#453c40',x-39,y-10,74,17);fill(g,'#f1d6a9',x-35,y-12,69,14);
  fill(g,'#bb8057',x-30,y-9,51,8);fill(g,'#e9b083',x-29,y-8,50,2);
  fill(g,'#2a474d',x-39,y-8,4,10);fill(g,'#794b42',x+11,y-18,19,13);fill(g,'#d7875c',x+11,y-18,19,5);
  fill(g,'#9fd8cc',x+17,y-12,9,4);fill(g,'#684739',x-15,y-12,2,12);
}
function prop(g,obj){
  const x=obj.x*TILE+12,y=obj.y*TILE+13;
  if(obj.type==='boat'){boat(g,x+32,y+22);return;}
  fill(g,'#27383857',x-9,y+2,19,6);
  if(obj.type==='book'){
    fill(g,'#674c3c',x-8,y-4,16,9);fill(g,'#dec78f',x-7,y-9,14,7);
    fill(g,'#8c744b',x-1,y-9,1,7);fill(g,'#aa8e64',x+1,y-6,4,1);
  }else if(obj.type==='crate'){
    fill(g,'#5f483b',x-11,y-11,22,16);fill(g,'#bb8252',x-9,y-9,18,12);
    fill(g,'#e6ab6f',x-8,y-8,15,2);fill(g,'#875b42',x-5,y-5,10,2);
  }else{
    fill(g,'#493b36',x-2,y-7,4,13);fill(g,obj.type==='beacon'?'#526669':'#7b523c',x-10,y-10,20,11);
    fill(g,'#ddad6e',x-8,y-8,16,4);fill(g,'#f2d5a0',x-6,y-7,11,1);
  }
}
function avatar(g,p,t,active){
  const x=p.x*TILE+12,y=p.y*TILE+12;
  fill(g,'#2a3c4470',x-7,y+5,14,5);
  if(active){fill(g,'#fff0bb',x-9,y+10,18,1);fill(g,'#fff0bb',x-10,y+7,1,4);fill(g,'#fff0bb',x+9,y+7,1,4);}
  const bob=p.online&&Math.sin(t/380+p.id)>0?1:0;
  fill(g,'#333342',x-4,y+4,3,4-bob);fill(g,'#29353a',x+1,y+4,3,4);
  fill(g,'#304349',x-6,y-2,12,7);fill(g,p.color,x-4,y-3,8,7);
  fill(g,'#5c4339',x-5,y-10,10,8);fill(g,'#e3aa7c',x-4,y-7,8,5);
  fill(g,p.color,x-6,y-12,12,4);fill(g,'#fff1c4',x-1,y-11,5,1);
  if(p.direction!=='up')fill(g,'#443e3e',x+(p.direction==='left'?-3:1),y-6,2,1);
  g.font='bold 11px monospace';g.textAlign='center';
  const label=p.name.slice(0,16)+(active?' · você':'');
  const w=g.measureText(label).width;
  fill(g,'#102529',x-w/2-3,y-27,w+6,12);
  g.fillStyle=p.online||active?'#fdf4d5':'#adc2c1';g.fillText(label,x,y-18);
}

const bg=document.createElement('canvas');
bg.width=WIDTH*TILE;bg.height=HEIGHT*TILE;
const groundLayer=bg.getContext('2d');
for(let y=0;y<HEIGHT;y++)for(let x=0;x<WIDTH;x++)terrainTile(groundLayer,x,y);
const scenery=[
  ...trees.map(([x,y],i)=>({y,draw:g=>palm(g,x*TILE+12,y*TILE+13,i)})),
  {y:5.9,draw:g=>beacon(g,11*TILE+12,6*TILE+14)},
  {y:10.9,draw:g=>cabin(g,24*TILE+12,11*TILE+12)},
  ...objects.map(o=>({y:o.y,draw:g=>prop(g,o)}))
];
export function drawMap(g,players=[],you=-1,near=null,t=0,solved=[]){
  g.drawImage(bg,0,0);
  const seaPhase=Math.floor(t/550)%4;
  for(let i=0;i<36;i++){
    const x=variation(i,0,9)%WIDTH,y=variation(0,i,11)%HEIGHT;
    if(ground(x,y)!=='sea')continue;
    fill(g,seaPhase%2?'#4c929b':'#45919a',x*TILE+seaPhase*2,y*TILE+9,7,1);
  }
  const avatars=players.map(p=>({y:p.y+.2,draw:ctx=>avatar(ctx,p,t,p.id===you)}));
  [...scenery,...avatars].sort((a,b)=>a.y-b.y).forEach(item=>item.draw(g));
  for(const o of objects){
    if(o.type==='boat')continue;
    const x=o.x*TILE+12,y=o.y*TILE-9,s=solved.includes(o.id);
    fill(g,'#213738',x-7,y-6,14,13);
    g.fillStyle=s?'#a7efa8':o.challenge!==undefined?'#ffd88c':'#d8f2c4';
    g.font='bold 11px monospace';g.textAlign='center';g.fillText(s?'✓':o.challenge!==undefined?'!':'?',x,y+4);
  }
  if(near){
    g.strokeStyle='#fff1bc';g.lineWidth=2;g.strokeRect(near.x*TILE+2,near.y*TILE+2,20,20);
  }
}

export function drawCover(canvas){
  const source=document.createElement('canvas');
  source.width=WIDTH*TILE;source.height=HEIGHT*TILE;
  drawMap(source.getContext('2d'),[
    {id:0,name:'',color:'#f1b74c',x:16,y:16,online:true,direction:'up'},
    {id:1,name:'',color:'#6bdab9',x:18,y:16,online:true,direction:'right'},
    {id:2,name:'',color:'#ff887e',x:21,y:15,online:true,direction:'down'}
  ]);
  const g=canvas.getContext('2d');
  g.imageSmoothingEnabled=false;
  g.drawImage(source,130,75,610,515,0,0,canvas.width,canvas.height);
}
