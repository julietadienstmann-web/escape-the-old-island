import { WIDTH, HEIGHT, TILE, ground, trees, objects } from './world.mjs';

const spriteNames=['adventurer','archer','farmer','mage','princess'];
const sprites=spriteNames.map(name=>{
  const image=new Image();
  image.src=new URL('./avatars/'+name+'.png',import.meta.url).href;
  return image;
});
const directionRows={down:0,left:1,right:2,up:3};
const motion=new Map();

function walkingFrame(p,t){
  if(!t)return 0;
  const last=motion.get(p.id);
  if(!last||last.x!==p.x||last.y!==p.y){
    const keep=last&&t-last.step<240;
    motion.set(p.id,{x:p.x,y:p.y,step:t,start:keep?last.start:t});
  }
  const current=motion.get(p.id);
  return last&&t-current.step<220?Math.floor((t-current.start)/90)%4:0;
}

const fill=(g,color,x,y,w,h)=>{g.fillStyle=color;g.fillRect(x,y,w,h);};
const terrain={
  sea:['#297785','#3e8f97','#287381'],shallows:['#56a9a8','#85c6b9','#4ea6a2'],sand:['#deb580','#f2ce98','#c3986b'],
  path:['#bb996e','#d0b282','#9f825c'],grass:['#59915c','#6ba069','#467a50'],dock:['#9a6349','#b57c56','#694735']
};
function variation(x,y,n){return ((x*73+y*41+n*17)%127+127)%127;}
const mapLabels={
  notice:'Aviso', log:'Diário', lookout:'Mirante', radio:'Rádio', beacon:'Farol',
  manifest:'Manifesto', inspection:'Inspeção', cargo:'Galpão', dock:'Balsa'
};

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
  if(kind==='sand'){
    const wet='#bdb288', foam='#bcdfce';
    if(ground(x,y-1)==='shallows'){fill(g,wet,a,b,24,4);fill(g,foam,a+3,b,17,2);}
    if(ground(x,y+1)==='shallows'){fill(g,wet,a,b+20,24,4);fill(g,foam,a+2,b+22,18,2);}
    if(ground(x-1,y)==='shallows'){fill(g,wet,a,b,4,24);fill(g,foam,a,b+3,2,17);}
    if(ground(x+1,y)==='shallows'){fill(g,wet,a+20,b,4,24);fill(g,foam,a+22,b+2,2,18);}
    if(variation(x,y,6)%4===0){
      fill(g,'#a98565',a+13,b+14,5,2);fill(g,'#f5d6a8',a+14,b+13,3,2);
    }
  }
  if(kind==='path'){
    fill(g,c[1],a+4,b+7,3,2);fill(g,c[2],a+14,b+15,4,1);
  }
  if(kind==='grass'&&variation(x,y,1)%7===0){
    fill(g,'#3f7450',a+4,b+16,7,3);fill(g,'#80ad66',a+5,b+15,5,2);
    if(variation(x,y,3)%3===0)fill(g,'#f8cd88',a+6,b+13,2,2);
  }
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
  fill(g,p[2],x-18,y-17,8,2);fill(g,p[3],x+9,y-23,6,2);
  fill(g,'#cb9660',x-2,y-1,3,2);fill(g,'#cb9660',x-1,y+5,2,1);
  if(variant%4===0){fill(g,'#644632',x+3,y-16,5,3);fill(g,'#a88252',x+4,y-17,3,2);}
}
function beacon(g,x,y){
  fill(g,'#29433b7a',x-22,y+3,48,12);fill(g,'#514a49',x-16,y-53,32,61);
  fill(g,'#e3cdaf',x-13,y-45,26,49);
  for(let i=0;i<3;i++){fill(g,'#b76250',x-13,y-42+i*15,26,7);fill(g,'#dd8c62',x-12,y-42+i*15,17,2);}
  fill(g,'#725b51',x+8,y-44,4,48);fill(g,'#2e383a',x-7,y-61,14,13);
  fill(g,'#ffe5a1',x-4,y-57,8,8);fill(g,'#533f41',x-12,y-64,24,4);fill(g,'#765459',x-9,y-68,18,4);
  fill(g,'#503e38',x-5,y-7,10,11);
  fill(g,'#86614a',x-3,y-6,6,9);fill(g,'#edc987',x+1,y-2,2,2);
  fill(g,'#74928b',x-6,y-32,7,8);fill(g,'#b5d5bf',x-5,y-31,5,2);
  fill(g,'#e8b877',x-3,y-53,6,2);fill(g,'#fff1c6',x-3,y-57,2,6);
  fill(g,'#cb9c78',x-17,y+4,34,4);fill(g,'#a37562',x-14,y+8,28,2);
}
function cabin(g,x,y){
  fill(g,'#28444375',x-31,y+2,66,10);
  fill(g,'#584538',x-27,y-24,54,31);fill(g,'#bb8e60',x-24,y-21,48,27);
  for(let i=0;i<5;i++)fill(g,'#8c654a',x-24,y-16+i*5,48,1);
  fill(g,'#354447',x+6,y-10,10,15);fill(g,'#487c79',x-16,y-11,12,9);fill(g,'#9ed0b4',x-15,y-10,10,2);
  fill(g,'#644634',x-31,y-30,62,11);fill(g,'#9e6149',x-26,y-38,52,11);fill(g,'#cc8759',x-19,y-43,38,7);
  fill(g,'#deb076',x-17,y-44,34,3);fill(g,'#dbc3a2',x+15,y-43,3,14);fill(g,'#dbc3a2',x+8,y-41,17,2);
  for(let i=0;i<5;i++)fill(g,'#784f42',x-22+i*9,y-35,1,5);
  fill(g,'#995e47',x-24,y+4,40,3);fill(g,'#c29872',x-22,y+5,35,1);
  fill(g,'#eac786',x-6,y-15,14,4);fill(g,'#6f5842',x-4,y-14,10,1);
}
function boat(g,x,y){
  fill(g,'#86c8be',x-38,y+12,77,3);fill(g,'#30646a',x-37,y+1,75,11);
  fill(g,'#453c40',x-39,y-10,74,17);fill(g,'#f1d6a9',x-35,y-12,69,14);
  fill(g,'#bb8057',x-30,y-9,51,8);fill(g,'#e9b083',x-29,y-8,50,2);
  fill(g,'#2a474d',x-39,y-8,4,10);fill(g,'#794b42',x+11,y-18,19,13);fill(g,'#d7875c',x+11,y-18,19,5);
  fill(g,'#9fd8cc',x+17,y-12,9,4);fill(g,'#684739',x-15,y-12,2,12);
  fill(g,'#f5e6c2',x-31,y+2,61,3);fill(g,'#cc8061',x-27,y+5,55,2);
  for(let i=0;i<6;i++)fill(g,'#946445',x-27+i*6,y-8,1,6);
  fill(g,'#e6ba83',x+13,y-20,15,2);fill(g,'#543d38',x+20,y-13,2,6);
  fill(g,'#d2b998',x-24,y-14,2,11);fill(g,'#d2b998',x-5,y-14,2,11);
  fill(g,'#fff0d6',x-24,y-13,20,2);fill(g,'#d88858',x+3,y-10,6,6);
  fill(g,'#f7e8c6',x+5,y-8,2,2);
}
function prop(g,obj){
  const x=obj.x*TILE+12,y=obj.y*TILE+13;
  if(obj.type==='boat'){boat(g,x+32,y+22);return;}
  fill(g,'#27383868',x-11,y+2,24,6);
  if(obj.type==='book'){
    fill(g,'#63483c',x-11,y-8,22,14);
    fill(g,obj.id==='manifest'?'#4f8c78':'#a15d4b',x-10,y-10,20,14);
    fill(g,'#f5db9f',x-8,y-10,16,11);fill(g,'#9e7950',x-1,y-10,2,11);
    for(let i=0;i<3;i++){fill(g,'#b99968',x-6,y-7+i*2,4,1);fill(g,'#b99968',x+2,y-7+i*2,4,1);}
  }else if(obj.type==='crate'){
    fill(g,'#534139',x-14,y-10,28,16);fill(g,'#ad784f',x-12,y-9,24,13);
    fill(g,'#e6b47b',x-11,y-9,22,3);fill(g,'#83543b',x-10,y-5,20,1);
    fill(g,'#83543b',x-10,y,20,1);fill(g,'#d9a16a',x-7,y-6,2,9);fill(g,'#d9a16a',x+6,y-6,2,9);
    fill(g,'#6b533e',x-8,y-16,16,7);fill(g,'#c39462',x-7,y-16,14,5);fill(g,'#f9e4b3',x+1,y-15,4,3);
  }else if(obj.type==='radio'||obj.type==='beacon'){
    fill(g,'#233435',x-10,y-11,20,17);fill(g,'#507078',x-8,y-10,16,13);
    fill(g,'#263c42',x-6,y-8,10,6);fill(g,'#a9e2be',x-5,y-6,8,2);
    fill(g,'#f3b76c',x+5,y-8,2,2);fill(g,'#24373a',x-5,y,3,2);fill(g,'#24373a',x+3,y,3,2);
    if(obj.type==='radio'){fill(g,'#ced3bd',x+6,y-18,2,9);fill(g,'#f5e2ac',x+4,y-18,5,1);}
  }else{
    const wood=obj.id==='inspection'?'#527d68':'#9c694b';
    fill(g,'#523e34',x-8,y-8,3,14);fill(g,'#523e34',x+5,y-8,3,14);
    fill(g,'#523e34',x-13,y-13,26,13);fill(g,wood,x-11,y-12,22,10);
    fill(g,'#e9c28e',x-9,y-11,18,7);fill(g,'#93704d',x-6,y-9,12,1);fill(g,'#93704d',x-6,y-7,8,1);
  }
}
function avatar(g,p,t,active){
  const x=p.x*TILE+12,y=p.y*TILE+12;
  fill(g,'#2a3c4470',x-7,y+5,14,5);
  if(active){fill(g,'#fff0bb',x-9,y+10,18,1);fill(g,'#fff0bb',x-10,y+7,1,4);fill(g,'#fff0bb',x+9,y+7,1,4);}
  const image=sprites[p.id];
  const frame=walkingFrame(p,t);
  if(image?.complete&&image.naturalWidth){
    g.imageSmoothingEnabled=false;
    g.drawImage(image,frame*16,(directionRows[p.direction]??0)*24,16,24,x-16,y-40,32,48);
  }else{
    fill(g,'#263037',x-5,y-7,10,13);
    fill(g,p.color,x-4,y-7,8,9);
    fill(g,'#ecc198',x-3,y-13,6,6);
  }
  g.font='bold 11px monospace';g.textAlign='center';
  const label=p.name.slice(0,16)+(active?' · você':'');
  if(!label)return;
  const w=g.measureText(label).width;
  fill(g,'#102529',x-w/2-4,y-47,w+8,13);
  fill(g,p.color,x-w/2-4,y-47,2,13);
  g.fillStyle=p.online||active?'#fdf4d5':'#adc2c1';g.fillText(label,x,y-37);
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
export function drawMap(g,players=[],you=-1,near=null,t=0,solved=[],read=[],labels=true){
  g.drawImage(bg,0,0);
  const seaPhase=Math.floor(t/550)%4;
  for(let i=0;i<36;i++){
    const x=variation(i,0,9)%WIDTH,y=variation(0,i,11)%HEIGHT;
    if(ground(x,y)!=='sea')continue;
    fill(g,seaPhase%2?'#4c929b':'#45919a',x*TILE+seaPhase*2,y*TILE+9,7,1);
  }
  const avatars=players.map(p=>({y:p.y+.2,draw:ctx=>avatar(ctx,p,t,p.id===you)}));
  [...scenery,...avatars].sort((a,b)=>a.y-b.y).forEach(item=>item.draw(g));
  if(labels)for(const o of objects){
    const x=o.x*TILE+12,y=o.y*TILE+28,done=solved.includes(o.id)||read.includes(o.id);
    const label=mapLabels[o.id];
    const selected=near?.id===o.id;
    g.font='bold 13px monospace';g.textAlign='center';
    const width=Math.ceil(g.measureText(label).width)+23;
    fill(g,'#12282c',x-width/2,y-12,width,17);
    if(selected)fill(g,'#f8dd98',x-width/2,y+4,width,2);
    const marker=x-width/2+8;
    fill(g,done?'#527454':o.challenge!==undefined?'#af803e':'#446c66',marker-5,y-9,11,11);
    g.font='bold 10px monospace';g.fillStyle='#fff2c9';
    g.fillText(done?'✓':o.challenge!==undefined?'!':o.type==='boat'?'→':'?',marker,y);
    g.font='bold 13px monospace';g.fillStyle=selected?'#fff0b7':'#f5f3df';g.fillText(label,x+7,y+1);
  }
  if(near){
    g.strokeStyle='#fff1bc';g.lineWidth=2;g.strokeRect(near.x*TILE+2,near.y*TILE+2,20,20);
  }
}

export function drawCover(canvas){
  const source=document.createElement('canvas');
  source.width=WIDTH*TILE;source.height=HEIGHT*TILE;
  const draw=()=>{
    drawMap(source.getContext('2d'),[
      {id:0,name:'',color:'#f1b74c',x:16,y:16,online:true,direction:'up'},
      {id:1,name:'',color:'#6bdab9',x:18,y:16,online:true,direction:'right'},
      {id:2,name:'',color:'#ff887e',x:21,y:15,online:true,direction:'down'}
    ],-1,null,0,[],[],false);
    const g=canvas.getContext('2d');
    g.imageSmoothingEnabled=false;
    g.drawImage(source,130,75,610,515,0,0,canvas.width,canvas.height);
  };
  draw();
  Promise.allSettled(sprites.map(sprite=>sprite.decode())).then(draw);
}
