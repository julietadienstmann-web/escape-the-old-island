import { WIDTH, HEIGHT, TILE, FERRY, BOARDING_TILES, POINT_GROUP_TITLES, trees, objects } from './world.mjs?v=48';
import { AVATARS } from './names.mjs';
import { makeLandscape, drawTide, drawTree } from './landscape.mjs?v=35';

const sprites=AVATARS.map(name=>{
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
const pointColors={beacon:'#41698d',cargo:'#805a31',trip:'#37695f'};
function polygon(g,color,points){
  g.beginPath();g.moveTo(...points[0]);
  for(const point of points.slice(1))g.lineTo(...point);
  g.closePath();g.fillStyle=color;g.fill();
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
  polygon(g,'#684938',[[x-33,y-25],[x-20,y-43],[x+19,y-43],[x+32,y-25],[x+29,y-20],[x-30,y-20]]);
  polygon(g,'#b16e51',[[x-29,y-25],[x-17,y-43],[x+17,y-43],[x+29,y-25]]);
  polygon(g,'#cc8b60',[[x-17,y-43],[x+17,y-43],[x+24,y-34],[x-22,y-34]]);
  for(let row=0;row<3;row++){
    const y0=y-41+row*5,left=x-16-row*3;
    for(let col=0;col<8+row;col++){
      const dx=left+col*4+(row%2?1:0);
      fill(g,'#98644f',dx,y0,3,1);fill(g,'#d69b68',dx+1,y0+1,2,1);
    }
  }
  fill(g,'#deb076',x-17,y-44,34,3);fill(g,'#dbc3a2',x+15,y-43,3,14);fill(g,'#dbc3a2',x+8,y-41,17,2);
  for(let i=0;i<5;i++)fill(g,'#784f42',x-22+i*9,y-35,1,5);
  fill(g,'#995e47',x-24,y+4,40,3);fill(g,'#c29872',x-22,y+5,35,1);
  fill(g,'#eac786',x-6,y-15,14,4);fill(g,'#6f5842',x-4,y-14,10,1);
}
function boat(g,x,y){
  g.save();g.translate(x,y);g.scale(1.26,1.25);
  polygon(g,'#a1d6c19b',[[-47,7],[-29,-13],[29,-14],[51,-6],[42,10],[28,17],[-27,17]]);
  polygon(g,'#294952',[[-43,-1],[-32,-13],[29,-15],[47,-5],[43,6],[35,13],[-30,13],[-43,6]]);
  polygon(g,'#f0d8ac',[[-40,-2],[-31,-12],[27,-13],[44,-5],[36,8],[-29,8],[-40,4]]);
  polygon(g,'#ba875d',[[-35,-2],[-29,-9],[26,-10],[39,-5],[34,5],[-29,5],[-36,2]]);
  polygon(g,'#bd7353',[[-36,6],[-25,9],[32,9],[40,6],[35,11],[-29,11]]);
  g.save();
  g.beginPath();g.moveTo(-32,-2);g.lineTo(-29,-8);g.lineTo(28,-9);g.lineTo(38,-5);
  g.lineTo(32,4);g.lineTo(-29,4);g.closePath();g.clip();
  for(let i=-30;i<36;i+=4){fill(g,'#916747',i,-10,1,17);fill(g,'#dab080',i+1,-10,1,17);}
  g.restore();
  polygon(g,'#365b5c',[[3,-19],[24,-20],[31,-15],[31,-4],[5,-3],[1,-8]]);
  polygon(g,'#527e76',[[1,-20],[23,-22],[30,-17],[9,-15]]);
  fill(g,'#91bcad',7,-13,17,5);fill(g,'#4a7976',12,-13,2,5);fill(g,'#4a7976',20,-13,2,5);
  fill(g,'#d0d1a3',7,-14,17,1);fill(g,'#f3d6a6',-28,-13,21,2);fill(g,'#f3d6a6',-30,-11,2,8);
  fill(g,'#a96547',-18,-5,10,8);fill(g,'#dd9c65',-18,-6,10,2);fill(g,'#e9d7a9',-14,-5,2,6);
  fill(g,'#efe6c2',-32,4,18,1);fill(g,'#ead4a2',29,-5,6,2);
  fill(g,'#faf0c6',-22,12,20,1);fill(g,'#a1d6c1',-14,17,23,1);
  g.restore();
}
function prop(g,obj){
  const x=obj.x*TILE+12,y=obj.y*TILE+13;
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
  const image=sprites[AVATARS.indexOf(p.avatar??AVATARS[p.id])];
  const frame=walkingFrame(p,t);
  if(image?.complete&&image.naturalWidth){
    g.imageSmoothingEnabled=false;
    g.drawImage(image,frame*16,(directionRows[p.direction]??0)*24,16,24,x-16,y-40,32,48);
  }else{
    fill(g,'#263037',x-5,y-7,10,13);
    fill(g,p.color,x-4,y-7,8,9);
    fill(g,'#ecc198',x-3,y-13,6,6);
  }
}
function avatarTag(g,p,active){
  if(!p.name)return;
  const x=p.x*TILE+12,y=p.y*TILE-25;
  const label=p.admin?'ADMIN':p.name;
  g.font='bold 11px monospace';g.textAlign='center';
  const width=g.measureText(label).width+8;
  fill(g,p.admin?'#f5dc8b':'#102529',x-width/2,y-10,width,14);
  fill(g,p.admin?'#fff1b5':p.color,x-width/2,y+3,width,2);
  g.fillStyle=p.admin?'#182622':active?'#fff0ad':p.online?'#fdf4d5':'#adc2c1';
  g.fillText(label,x,y);
}

const seaPadding=192;
const bg=makeLandscape(seaPadding);
const ferrySeats=[[-41,-1],[-21,2],[-1,5],[19,5],[39,1]];
const scenery=[
  ...trees.map(([x,y],i)=>({y,draw:g=>drawTree(g,x*TILE+12,y*TILE+16,i*7+Math.floor(x/2))})),
  {y:5.9,draw:g=>beacon(g,11*TILE+12,6*TILE+14)},
  {y:10.9,draw:g=>cabin(g,24*TILE+12,11*TILE+12)},
  ...objects.filter(o=>o.type!=='boat').map(o=>({y:o.y,draw:g=>prop(g,o)}))
];
export function drawMap(g,players=[],you=-1,near=null,t=0,solved=[],read=[],labels=true,departure=0,passengers=null,showBoarding=false){
  g.drawImage(bg,-seaPadding,-seaPadding);
  drawTide(g,t);
  const ashore=players.filter(player=>!player.boarded);
  const avatars=ashore.map(p=>({y:p.y+.2,draw:ctx=>avatar(ctx,p,t,p.id===you)}));
  const x=FERRY.x+280*departure*departure,y=FERRY.y+58*departure;
  if(departure>0){
    for(let i=0;i<5;i++)fill(g,'#b9efdfaa',x-43-i*9,y+(i%2===0?-3:3),7+2*i,2);
  }
  boat(g,x,y);
  if(showBoarding){
    const [access]=BOARDING_TILES;
    const left=access.x*TILE, top=access.y*TILE-9, width=BOARDING_TILES.length*TILE;
    fill(g,'#372b20',left-1,top-1,width+2,24);
    fill(g,'#ffd78b',left,top,width,22);
    for(const tile of BOARDING_TILES){
      const cx=(tile.x+.5)*TILE;
      polygon(g,'#4b3826',[[cx-7,top+5],[cx,top+11],[cx+7,top+5],[cx+7,top+10],[cx,top+17],[cx-7,top+10]]);
    }
  }
  [...scenery,...avatars].sort((a,b)=>a.y-b.y).forEach(item=>item.draw(g));
  const aboard=passengers??players.filter(player=>player.boarded);
  for(const player of aboard){
    const [dx,dy]=ferrySeats[player.id];
    g.save();g.translate(x+dx,y+dy);g.scale(.53,.53);
    avatar(g,{...player,x:-.5,y:-.5,direction:'down'},0,player.id===you);
    g.restore();
  }
  if(labels)for(const o of objects){
    if(departure>0&&o.type==='boat')continue;
    const isFerry=o.type==='boat';
    const x=isFerry?FERRY.x:o.x*TILE+12,y=isFerry?FERRY.y+39:o.y*TILE+28;
    const done=solved.includes(o.id)||read.includes(o.id);
    const label=o.title;
    const selected=near?.id===o.id;
    const category=o.group==='trip'?'':POINT_GROUP_TITLES[o.group];
    g.font='bold 10px monospace';
    const categoryWidth=category?Math.ceil(g.measureText(category).width)+10:0;
    g.font='bold 12px monospace';g.textAlign='center';
    const width=Math.ceil(g.measureText(label).width)+(isFerry?14:23);
    fill(g,'#12282c',x-width/2,y-12,width,17);
    if(selected)fill(g,'#f8dd98',x-width/2,y+4,width,2);
    if(isFerry){
      g.fillStyle='#fff0b7';g.fillText(label,x,y+1);
      continue;
    }
    const marker=x-width/2+8;
    fill(g,done?'#527454':pointColors[o.group],marker-5,y-9,11,11);
    g.font='bold 10px monospace';g.fillStyle='#fff2c9';
    g.fillText(done?'✓':o.challenge!==undefined?'!':'?',marker,y);
    g.font='bold 12px monospace';g.fillStyle=selected?'#fff0b7':'#f5f3df';g.fillText(label,x+7,y+1);
    if(category){
      fill(g,pointColors[o.group],x-categoryWidth/2,y+6,categoryWidth,14);
      g.font='bold 10px monospace';g.fillStyle='#fff5dc';g.fillText(category,x,y+16);
    }
  }
  if(labels)for(const p of ashore)avatarTag(g,p,p.id===you);
  if(near&&near.type!=='boat'){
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
    g.drawImage(source,186,24,478,562,0,0,canvas.width,canvas.height);
  };
  draw();
  Promise.allSettled(sprites.map(sprite=>sprite.decode())).then(draw);
}
