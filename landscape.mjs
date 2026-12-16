import { WIDTH, HEIGHT, TILE, paths, ground } from './world.mjs';

const RES = 2;
const fill = (g,color,x,y,w,h) => { g.fillStyle=color; g.fillRect(x,y,w,h); };
function noise(x,y,seed){
  let n=Math.imul(x+seed,374761393)^Math.imul(y-seed,668265263);
  n=Math.imul(n^(n>>>13),1274126177);
  return ((n^(n>>>16))>>>0)/4294967296;
}
function shape(g, color, points){
  g.beginPath();
  g.moveTo(...points[0]);
  for(const point of points.slice(1))g.lineTo(...point);
  g.closePath();g.fillStyle=color;g.fill();
}
function ellipse(g,color,x,y,rx,ry,angle=0){
  g.beginPath();g.ellipse(x,y,rx,ry,angle,0,Math.PI*2);g.fillStyle=color;g.fill();
}

const shore={
  dry:[[210,178,125],[224,193,139],[235,207,155],[245,218,164]],
  wet:[[153,160,126],[174,172,133],[190,179,134]],
  deep:[[35,93,111],[38,101,118],[43,110,126]],
  reef:[[45,119,133],[53,133,144],[61,148,151],[75,163,158]],
  shallows:[[82,170,158],[100,183,165],[117,195,172],[133,203,175]]
};
const greens=[[57,104,75],[66,115,77],[73,126,81],[81,134,84],[92,142,88]];
const trail=[[141,126,85],[155,137,92],[176,151,103],[192,165,111],[202,175,121]];
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
const blend=(a,b,amount)=>a.map((v,i)=>v+(b[i]-v)*amount);
const sample=(colors,n)=>colors[clamp(Math.floor(n),0,colors.length-1)];

function coastline(x,y){
  const nx=(x-16.5)/13.8, ny=(y-11.8)/9.9;
  const inlet=.16*Math.exp(-((x-23)**2+(y-4.7)**2)/17);
  const headland=.19*Math.exp(-((x-5)**2+(y-13)**2)/28);
  return nx*nx+ny*ny-.17-headland+inlet+.065*Math.sin(x*.71+y*.42)
    +.05*Math.cos(x*.29-y*.95)+.025*Math.sin(x*1.71+y*.2);
}

function windingTrails(){
  return paths.flatMap(([x,y,endX,endY],i)=>{
    const count=Math.max(1,Math.ceil(Math.hypot(endX-x,endY-y)/1.3));
    const length=Math.hypot(endX-x,endY-y);
    const points=Array.from({length:count+1},(_,j)=>{
      const k=j/count, bend=.49*Math.sin(Math.PI*k)*Math.sin(k*4+i*1.8);
      return [x+(endX-x)*k+(y-endY)*bend/length,y+(endY-y)*k+(endX-x)*bend/length];
    });
    return points.slice(1).map(([bx,by],j)=>{
      const [ax,ay]=points[j],dx=bx-ax,dy=by-ay;
      return {ax,ay,dx,dy,span:dx*dx+dy*dy,minX:Math.min(ax,bx)-1,maxX:Math.max(ax,bx)+1,minY:Math.min(ay,by)-1,maxY:Math.max(ay,by)+1};
    });
  });
}
function distanceToTrail(x,y,segments){
  let d=Infinity;
  for(const s of segments){
    if(x<s.minX||x>s.maxX||y<s.minY||y>s.maxY)continue;
    const t=clamp(((x-s.ax)*s.dx+(y-s.ay)*s.dy)/s.span,0,1);
    d=Math.min(d,(x-s.ax-s.dx*t)**2+(y-s.ay-s.dy*t)**2);
  }
  return Math.sqrt(d);
}

function paintPier(g){
  const x=27*TILE, y=17*TILE;
  g.save();g.translate(x,y);
  shape(g,'#205d67aa',[[-5,8],[156,12],[173,26],[173,74],[157,84],[-8,78]]);
  shape(g,'#413f36',[[-7,4],[158,2],[170,15],[170,68],[160,77],[-8,74]]);
  shape(g,'#a47750',[[-5,5],[154,5],[165,15],[165,67],[154,72],[-7,70]]);
  for(let row=0;row<11;row++){
    const dy=6+row*6, start=row%2?0:-4, end=row===0||row===10?151:163;
    fill(g,row%3===0?'#b48959':'#9f764e',start,dy,end-start,5);
    fill(g,'#745642',start,dy+5,end-start,1);
    fill(g,'#c19260',start+1,dy,end-start-2,1);
    for(let x=20+(row%3)*17;x<end-6;x+=46){
      fill(g,'#75523d',x,dy+1,1,4);
      fill(g,'#b8865a',x+3,dy+3,8,1);
    }
  }
  for(const [dx,dy] of [[10,4],[47,4],[84,4],[121,4],[154,12],[154,64],[112,68],[67,68],[23,68]]){
    fill(g,'#523f34',dx-2,dy-4,7,9);fill(g,'#bd9865',dx-2,dy-5,7,4);
    fill(g,'#e2bd82',dx-1,dy-5,4,1);
  }
  g.restore();
}

const foam=[];
const tide=[];
export function makeLandscape(padding=0){
  const map=document.createElement('canvas');
  const width=WIDTH*TILE,height=HEIGHT*TILE;
  map.width=width+2*padding;map.height=height+2*padding;
  const small=document.createElement('canvas');
  small.width=map.width/RES;small.height=map.height/RES;
  const g=small.getContext('2d');
  const pixels=g.createImageData(small.width,small.height), trails=windingTrails();
  for(let row=0;row<small.height;row++)for(let col=0;col<small.width;col++){
    const ix=col-padding/RES,iy=row-padding/RES;
    const x=(ix*RES+.5)/TILE-.5, y=(iy*RES+.5)/TILE-.5;
    const d=coastline(x,y);
    const detail=noise(ix,iy,11), light=.55*Math.sin(x*.38-y*.44)+.45*Math.cos(x*.81+y*.2);
    const mottling=noise(Math.floor(ix/8),Math.floor(iy/7),8);
    let rgb;
    if(d>1){
      const ripple=Math.sin(x*4.7+y*7.5+Math.sin(x*3)*.7);
      if(d<1.17)rgb=sample(shore.shallows,3.4-(d-1)*15+detail*.9+ripple*.4);
      else if(d<1.55)rgb=sample(shore.reef,3.5-(d-1.17)*8+detail*.7+light*.3);
      else rgb=sample(shore.deep,2.2-(d-1.55)*.8+light*.65+detail*.55);
      if(d<1.1&&ix%2===0&&detail>.52&&Math.sin(y*9+x*1.2)>.26) foam.push({x:ix*2,y:iy*2,phase:detail*6});
      if(d>1.17&&ix%7===0&&iy%3===0&&detail>.92)tide.push({x:ix*2,y:iy*2,phase:detail*67,width:3+(detail-.92)*100});
    }else{
      const line=.74+Math.sin(x*.54-y*.35)*.027+mottling*.028;
      const path=distanceToTrail(x,y,trails);
      if(d>.965)rgb=sample(shore.wet,2.4-(d-.965)*40+detail*.45);
      else if(d>line)rgb=sample(shore.dry,2.7-mottling*.9+light*.6+detail*1.0-(d-line)*1.5);
      else{
        const leafDensity=1.6+light*1.4+mottling*.65+detail*.95;
        rgb=sample(greens,leafDensity);
        if(line-d<.036)rgb=blend(rgb,shore.dry[1],.12+detail*.23);
      }
      const pathEdge=.5+.07*Math.cos(x*8-y*5)+mottling*.08;
      if(path<pathEdge&&d<.93)rgb=blend(rgb,sample(trail,3.1+light*.8+detail*.7-mottling*.85),path>.45?.63:1);
      if(detail>.975&&path>.5&&d<.91)rgb=blend(rgb,d>line?shore.dry[3]:greens[0],.66);
    }
    const i=(row*small.width+col)*4;
    pixels.data[i]=rgb[0];pixels.data[i+1]=rgb[1];pixels.data[i+2]=rgb[2];pixels.data[i+3]=255;
  }
  g.putImageData(pixels,0,0);
  const ctx=map.getContext('2d');
  ctx.imageSmoothingEnabled=false;ctx.drawImage(small,0,0,map.width,map.height);
  ctx.translate(padding,padding);
  for(let i=0;i<240;i++){
    const x=noise(i,i*4,19)*width,y=noise(i*6,i,10)*height;
    const d=coastline(x/TILE-.5,y/TILE-.5);
    if(d>.82&&d<.94&&i%3===0){
      const color=i%2?'#f4dfb3':'#b5936e';
      fill(ctx,color,Math.round(x),Math.round(y),i%5===0?4:2,2);
    }
  }
  paintPier(ctx);
  return map;
}

export function drawTide(g,t){
  for(const f of foam){
    if(ground(Math.floor(f.x/TILE),Math.floor(f.y/TILE))==='dock')continue;
    const cycle=Math.sin(t/610+f.phase);
    if(cycle>.27)fill(g,cycle>.73?'#d4efd1bb':'#a8dbc2bb',f.x,f.y,cycle>.73?4:2,2);
  }
  for(const f of tide){
    const cycle=Math.sin(t/800+f.phase);
    if(cycle>.45)fill(g,'#91d0ca6b',f.x+Math.round(cycle*3),f.y,Math.round(f.width),1);
  }
}

const leafPalettes=[
  ['#23483f','#2d5a45','#3a704d','#4c8654','#669b5d','#89ac68'],
  ['#214741','#285a4e','#336d54','#437e5d','#57895d','#78a36b'],
  ['#304e3b','#3b6245','#4d774a','#68894d','#80a25a','#a0b36d'],
  ['#28443c','#365748','#47694c','#567f50','#6f9257','#8aa765']
];

function canopy(g,p,seed,x,y,rx,ry){
  g.save();
  g.beginPath();g.ellipse(x,y,rx,ry,0,0,Math.PI*2);g.clip();
  fill(g,p[0],x-rx,y-ry,rx*2,ry*2);
  ellipse(g,p[1],x,y-ry*.22,rx*.99,ry*.92);
  ellipse(g,p[2],x-rx*.14,y-ry*.19,rx*.82,ry*.75);
  ellipse(g,p[3],x-rx*.27,y-ry*.32,rx*.68,ry*.57);
  for(let dy=-ry;dy<ry;dy++)for(let dx=-rx;dx<rx;dx++){
    const value=noise(Math.round(dx+x),Math.round(dy+y),seed);
    if(value<.73)continue;
    const light=dx/rx*.37+dy/ry*.70;
    const shade=value>.89?light<-.36?p[5]:light<.3?p[4]:p[1]:light<.1?p[3]:p[2];
    fill(g,shade,Math.floor(x+dx),Math.floor(y+dy),value>.91?2:1,1);
  }
  g.restore();
}

function roundTree(g,seed){
  const p=leafPalettes[seed%4], x=20, y=38;
  ellipse(g,'#183e3265',x+6,y-3,15,6,-.16);
  shape(g,'#5b4539',[[17,38],[19,32],[19,24],[24,24],[23,33],[26,38],[23,40],[20,38]]);
  fill(g,'#ad8259',20,28,2,10);fill(g,'#c59d69',19,37,2,1);
  const clusters=[[13,24,8,7],[25,24,9,8],[10,18,8,8],[29,17,9,8],[19,24,10,8],[13,13,9,8],[25,12,10,9],[19,13,10,9]];
  for(const [i,[cx,cy,rx,ry]] of clusters.entries()){
    const wobble=noise(seed,i,9);
    canopy(g,p,seed+i*3,cx+Math.round(wobble*3)-1,cy+Math.round(wobble*3)-1,rx,ry);
  }
}
function palm(g,seed){
  const p=leafPalettes[seed%4];
  ellipse(g,'#183e3266',25,37,13,5,-.26);
  shape(g,'#624c38',[[18,39],[19,31],[19,24],[17,17],[19,10],[22,13],[22,22],[22,31],[23,39]]);
  shape(g,'#ad8357',[[19,38],[20,28],[20,22],[18,17],[19,13],[21,16],[21,28],[22,37]]);
  for(let k=0;k<6;k++)fill(g,'#cf9e66',19+(k%3===0?-1:0),17+k*3,3,1);
  const fronds=[[-17,1],[-15,-7],[-5,-11],[5,-11],[15,-7],[18,0],[11,7],[-9,9]];
  fronds.forEach(([dx,dy],i)=>{
    const tipX=20+dx,tipY=13+dy+(noise(seed,i,7)-.5)*3;
    const midX=20+dx*.56,midY=10+dy*.54;
    const edge=dx<0?-1:1;
    shape(g,p[i>4?0:1],[[20,13],[midX-3,midY-2],[midX+edge*3,midY-1],[tipX,tipY],[tipX-edge*3,tipY+4],[midX,midY+5],[20,15]]);
    shape(g,p[i>4?2:3],[[20,13],[midX-2,midY-1],[tipX,tipY],[midX+1,midY+2],[20,14]]);
    for(let j=1;j<=3;j++){
      const a=j/4;
      const lx=Math.floor(20+dx*a),ly=Math.floor(12+dy*a);
      fill(g,p[4],lx,ly,2,1);
      if(i%2===0)fill(g,p[2],lx+edge,ly+2,2,1);
    }
  });
  ellipse(g,'#78573d',21,15,3,2);
  fill(g,p[4],19,11,3,2);
}

const treeSprites=Array.from({length:16},(_,seed)=>{
  const cache=document.createElement('canvas');
  cache.width=40;cache.height=44;
  const g=cache.getContext('2d');
  if(seed%3===0)palm(g,seed);else roundTree(g,seed);
  return cache;
});
export function drawTree(g,x,y,seed){
  const image=treeSprites[seed%treeSprites.length];
  const width=(seed%4===0?56:51)+(seed%3)*2, height=width*1.10;
  g.imageSmoothingEnabled=false;
  g.drawImage(image,Math.round(x-width/2),Math.round(y-height+5),width,Math.round(height));
}
