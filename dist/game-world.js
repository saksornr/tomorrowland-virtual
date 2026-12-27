// Collectibles (murals, sun tokens, vinyl records, rival posters), shops
// (merch, vehicle paint, tool bench upgrades) and buyable island properties
// with FOR SALE / SOLD signs and periodic festival earnings.
import {PI,sin,cos} from './model.js';
import {prop} from './props.js';
import {prints,muralNames} from './game-prints.js';
import {price} from './island-economy.js';
import {spin,hover} from './job-marker.js';

const {hypot}=Math;

export const murals=[
  {id:'mural-0',name:muralNames[0],x:-4.4,z:-3.8,angle:0},
  {id:'mural-1',name:muralNames[1],x:4.4,z:-3.8,angle:0},
  {id:'mural-2',name:muralNames[2],x:-6.6,z:4.6,angle:PI/2},
  {id:'mural-3',name:muralNames[3],x:6.22,z:4.18,angle:-PI/2},
  {id:'mural-4',name:muralNames[4],x:-10.6,z:9.2,angle:0},
  {id:'mural-5',name:muralNames[5],x:10.6,z:8.8,angle:0},
  {id:'mural-6',name:muralNames[6],x:-12.4,z:3.6,angle:PI/2},
  {id:'mural-7',name:muralNames[7],x:13.48,z:4.21,angle:PI-.22},
  {id:'mural-8',name:muralNames[8],x:-2.6,z:6.8,angle:PI/2},
  {id:'mural-9',name:muralNames[9],x:2.6,z:6.8,angle:-PI/2}
];

export const tokens=[
  {id:'tok-0',x:0.0,z:11.0},{id:'tok-1',x:2.2,z:11.6},{id:'tok-2',x:5.4,z:10.4},
  {id:'tok-3',x:9.2,z:9.4},{id:'tok-4',x:11.0,z:4.6},{id:'tok-5',x:7.8,z:2.3},
  {id:'tok-6',x:0.0,z:2.0},{id:'tok-7',x:-4.8,z:2.4},{id:'tok-8',x:-7.18,z:6.99},
  {id:'tok-9',x:-10.8,z:10.0},{id:'tok-10',x:-13.2,z:6.09},{id:'tok-11',x:-3.2,z:-3.6}
];

export const records=[
  {id:'rec-0',x:1.8,z:8.6},{id:'rec-1',x:6.2,z:9.8},{id:'rec-2',x:10.0,z:2.8},
  {id:'rec-3',x:4.4,z:-2.8},{id:'rec-4',x:-2.2,z:-2.8},{id:'rec-5',x:-8.64,z:3.24},
  {id:'rec-6',x:-12.6,z:7.2},{id:'rec-7',x:-5.6,z:10.8}
];

export const rivalPosters=[
  {id:'post-0',x:-1.8,z:9.8,angle:0},{id:'post-1',x:1.8,z:9.8,angle:0},
  {id:'post-2',x:-6.4,z:7.2,angle:PI/2},{id:'post-3',x:5.95,z:8.39,angle:-PI/2},
  {id:'post-4',x:-9.6,z:8.6,angle:0},{id:'post-5',x:9.97,z:8.26,angle:0}
];

export const properties=[
  {id:'prop-noodles',kind:'property',propModel:'snackcart',sign:7,title:"Noi's Noodles",
    detail:'Hot soup stand near the promenade. Adds 25 to the payment your spots make every 8 minutes.',x:2.8,z:9.6,angle:-PI/2,price:220,income:25},
  {id:'prop-merch',kind:'property',propModel:'merch',sign:9,title:'Festival Merch Stall',
    detail:'Shirts, caps and vinyl. Adds 35 to the payment your spots make every 8 minutes.',x:6.4,z:11.4,angle:PI,price:300,income:35},
  {id:'prop-club',kind:'property',propModel:'beachclub',sign:10,title:'Sunset Club',
    detail:'Thatched bar and loungers by the water. Adds 55 to the payment your spots make every 8 minutes.',x:10.6,z:9.6,angle:-PI*.75,price:450,income:55},
  {id:'prop-sponsor',kind:'property',propModel:'sponsor',sign:11,title:'MainStage Partner Board',
    detail:'Your name above the bowl. Adds 80 to the payment your spots make every 8 minutes.',x:-4.6,z:-4.0,angle:0,price:600,income:80}
];

export const shopItems=[
  // Merch
  {id:'merch-tee',kind:'outfit',title:'Sunset Festival Tee',detail:'Limited cotton tee from the merch booth.',price:45},
  {id:'merch-hat',kind:'outfit',title:'Sunburst Bucket Hat',detail:'Shade for the bright afternoon sets.',price:60},
  {id:'merch-vinyl',kind:'outfit',title:'Island Anthology Vinyl',detail:'Double-LP pressing of Island Radio.',price:85},
  {id:'merch-vip',kind:'outfit',title:'Golden Lanyard',detail:'Shiny backstage pass look.',price:120},
  // Vehicle Paint
  {id:'paint-coral',kind:'paint',title:'Sunset Coral Respray',detail:'Fresh coat on your last ride.',price:35,color:0xe85c4a},
  {id:'paint-teal',kind:'paint',title:'Lagoon Teal Respray',detail:'Bright coastal finish for your ride.',price:35,color:0x1aa69c},
  {id:'paint-gold',kind:'paint',title:'Marigold Gold Respray',detail:'Warm metallic festival gold.',price:40,color:0xffb52e},
  {id:'paint-plum',kind:'paint',title:'Midnight Plum Respray',detail:'Deep violet lacquer.',price:40,color:0x6a2f6e},
  // Properties
  ...properties.map(({id,kind,title,detail,price,income})=>({id,kind,title,detail,price,income}))
];

const pickups={mural:murals,token:tokens,record:records,poster:rivalPosters};
const rewards={mural:9,token:6,record:10,poster:9};
const bonuses={mural:45,token:35,record:40,poster:30};

export function createWorld(world){
  const found={mural:new Set(),token:new Set(),record:new Set(),poster:new Set()};
  const owned=new Set();
  let incomeClock=0,shown=false,near=null;
  let tokenMeshes=[],recordMeshes=[],posterMeshes=[],muralMeshes=[],propMeshes=[],signMesh=null,muralArt=null,posterArt=null;
  const forSaleSigns=new Map();

  function ensureMeshes(){
    if(muralMeshes.length||tokenMeshes.length)return;
    const wallPrints=[],flatPrints=[];
    murals.forEach((m,i)=>{
      const y=world.field?.floor?.(m.x,m.z)??0;
      const mesh=prop(world,'mural');
      mesh.position.set(m.x,y,m.z);mesh.rotation.y=m.angle;
      world.parent?.add(mesh);muralMeshes.push(mesh);
      wallPrints.push({kind:'mural',i,x:m.x,y,z:m.z,angle:m.angle,w:3.9,h:2.3,up:1.36,out:.01});
    });
    for(const t of tokens){
      const y=world.field?.floor?.(t.x,t.z)??0;
      const m=prop(world,'token');
      m.position.set(t.x,y+.14,t.z);
      m.userData={id:t.id,baseY:y+.14};
      world.parent?.add(m);tokenMeshes.push(m);
    }
    for(const r of records){
      const y=world.field?.floor?.(r.x,r.z)??0;
      const m=prop(world,'record');
      m.position.set(r.x,y+.08,r.z);
      m.userData={id:r.id,baseY:y+.08};
      world.parent?.add(m);recordMeshes.push(m);
    }
    rivalPosters.forEach(p=>{
      const y=world.field?.floor?.(p.x,p.z)??0;
      const m=prop(world,'hoarding');
      m.position.set(p.x,y,p.z);m.rotation.y=p.angle;
      m.userData={id:p.id};
      world.parent?.add(m);posterMeshes.push(m);
      flatPrints.push({kind:'poster',i:'nimbus',x:p.x,y,z:p.z,angle:p.angle,w:1.18,h:1.18,up:1.18,out:.02});
    });
    for(const p of properties){
      const y=world.field?.floor?.(p.x,p.z)??0;
      const m=prop(world,p.propModel);
      m.position.set(p.x,y,p.z);m.rotation.y=p.angle;
      world.parent?.add(m);propMeshes.push(m);
      const sx=p.x+sin(p.angle)*.45,sz=p.z+cos(p.angle)*.45;
      const post=prop(world,'signpost');
      post.position.set(sx,y,sz);post.rotation.y=p.angle;
      const sale=prints(world,[{kind:'sign',i:5,x:0,y:0,z:0,angle:0,w:.96,h:.26,up:1.42,out:.055}]);
      const sold=prints(world,[{kind:'sign',i:6,x:0,y:0,z:0,angle:0,w:.96,h:.26,up:1.42,out:.055}]);
      if(sale)post.add(sale);
      if(sold)post.add(sold);
      post.userData={id:p.id,sale,sold};
      world.parent?.add(post);forSaleSigns.set(p.id,post);
      flatPrints.push({kind:'sign',i:p.sign,x:p.x,y,z:p.z,angle:p.angle,w:1.9,h:.48,up:2.85,out:.8});
    }
    muralArt=prints(world,wallPrints,true);
    if(muralArt)world.parent?.add(muralArt);
    posterArt=prints(world,flatPrints,false);
    if(posterArt)world.parent?.add(posterArt);
    syncVisibility();
  }
  function syncVisibility(){
    for(const m of muralMeshes)m.visible=shown;
    for(const m of propMeshes)m.visible=shown;
    for(const m of forSaleSigns.values()){
      m.visible=shown;
      const isOwned=owned.has(m.userData.id);
      if(m.userData.sale)m.userData.sale.visible=!isOwned;
      if(m.userData.sold)m.userData.sold.visible=isOwned;
    }
    for(const m of tokenMeshes)m.visible=shown&&!found.token.has(m.userData.id);
    for(const m of recordMeshes)m.visible=shown&&!found.record.has(m.userData.id);
    for(const m of posterMeshes)m.visible=shown&&!found.poster.has(m.userData.id);
    if(muralArt)muralArt.visible=shown;
    if(posterArt)posterArt.visible=shown;
    if(signMesh)signMesh.visible=shown;
  }
  function collect(kind,id){
    const set=found[kind];
    if(!Object.hasOwn(found,kind)||set.has(id)||!pickups[kind].some(p=>p.id===id))return false;
    set.add(id);
    const count=set.size,total=pickups[kind].length;
    world.pay(rewards[kind],`Found ${kind}`);
    world.emit('collect',{id,kind,count,total});
    if(count===total){
      world.pay(bonuses[kind],`All ${kind}s found`);
      world.toast(`All ${total} ${kind}s found! Bonus +${bonuses[kind]}`);
    }
    syncVisibility();
    world.save();
    return true;
  }
  function shop(){
    return shopItems.map(item=>({
      ...item,price:price(world,item.price),
      owned:item.kind!=='paint'&&owned.has(item.id),
      affordable:world.cash>=price(world,item.price)
    }));
  }
  function buy(id){
    const item=shop().find(i=>i.id===id);
    if(!item)return false;
    if(item.kind!=='paint'&&owned.has(id))return false;
    if(item.kind==='paint'&&(!world.byId.vehicles?.paint||world.byId.vehicles.paintWaiting)){
      world.toast('Take a ride before the next respray');return false;
    }
    if(!world.spend(item.price,item.title))return false;
    if(item.kind!=='paint')owned.add(id);
    if(item.kind==='paint')world.byId.vehicles?.paint?.(item.color);
    world.emit('buy',{id:item.id,kind:item.kind,title:item.title,price:item.price});
    world.toast(item.kind==='paint'&&world.byId.vehicles.paintWaiting?'Paint ready for your next ride':`Bought ${item.title}`);
    world.save();
    return true;
  }
  function collection(){
    return [
      {id:'murals',kind:'mural',title:'Island Murals',detail:'Painted walls around every garden.',count:found.mural.size,total:murals.length},
      {id:'tokens',kind:'token',title:'Sun Tokens',detail:'Golden festival tokens tucked along the paths.',count:found.token.size,total:tokens.length},
      {id:'records',kind:'record',title:'Vinyl Records',detail:'Rare pressings scattered across the island.',count:found.record.size,total:records.length},
      {id:'posters',kind:'poster',title:'Nimbus Posters',detail:'Take down the rival promoter’s boards.',count:found.poster.size,total:rivalPosters.length}
    ];
  }
  function offer(j){
    // Keep the same target through a small sway. Negative priority lets
    // people and vehicles win, even when they have no explicit priority.
    let best=null,dist=Infinity;
    const check=(item,label,use,property=false)=>{
      const d=hypot(j.x-item.x,j.z-item.z),score=d-(item===near?.045:0);
      if(d>=(property?.9:item===near?.4:.35)||score>=dist)return;
      dist=score;best={label,distance:d,priority:property?.14:-.1,item,use};
    };
    for(const m of murals)if(!found.mural.has(m.id))check(m,`Admire "${m.name}"`,()=>collect('mural',m.id));
    for(const p of rivalPosters)if(!found.poster.has(p.id))check(p,'Take down Nimbus poster',()=>collect('poster',p.id));
    for(const t of tokens)if(!found.token.has(t.id))check(t,'Collect Sun Token',()=>collect('token',t.id));
    for(const r of records)if(!found.record.has(r.id))check(r,'Pick up Vinyl Record',()=>collect('record',r.id));
    for(const p of properties)if(!owned.has(p.id))check(p,`Buy ${p.title} (${price(world,p.price)})`,()=>buy(p.id),true);
    near=best?.item;
    return best;
  }
  function update(dt,j){
    // Auto-collect tokens and records on close pass.
    for(const t of tokens)if(!found.token.has(t.id)&&hypot(j.x-t.x,j.z-t.z)<.28)collect('token',t.id);
    for(const r of records)if(!found.record.has(r.id)&&hypot(j.x-r.x,j.z-r.z)<.28)collect('record',r.id);
    // Gentle spin & hover animation on collectibles.
    const now=world.time;
    if(!world.reduced){
      for(const m of tokenMeshes)if(m.visible){spin(m,now,1.8);m.position.y=m.userData.baseY+hover(now,m.position.x)}
      for(const m of recordMeshes)if(m.visible){spin(m,now,1.1);m.position.y=m.userData.baseY+hover(now,m.position.z)}
    }
    // Periodic passive income from owned properties.
    const totalIncome=properties.reduce((sum,p)=>sum+(owned.has(p.id)?p.income:0),0);
    if(totalIncome>0){
      incomeClock+=dt;
      if(incomeClock>=60){
        incomeClock-=480;
        world.pay(totalIncome,'Property earnings');
        world.toast(`Your island spots earned +${totalIncome}`);
      }
    }
  }
  function blips(){
    const out=[];
    for(const p of properties)out.push({x:p.x,z:p.z,color:owned.has(p.id)?'#8fe5a8':'#ff9fbf',size:.9,label:p.title,layer:'games'});
    for(const m of murals)if(!found.mural.has(m.id))out.push({x:m.x,z:m.z,color:'#ffd6a0',size:.5,label:m.name,layer:'games'});
    for(const t of tokens)if(!found.token.has(t.id))out.push({x:t.x,z:t.z,color:'#ffcf63',size:.42,label:'Sun Token',layer:'games'});
    for(const r of records)if(!found.record.has(r.id))out.push({x:r.x,z:r.z,color:'#7ee8ff',size:.42,label:'Vinyl Record',layer:'games'});
    for(const p of rivalPosters)if(!found.poster.has(p.id))out.push({x:p.x,z:p.z,color:'#cfd6ff',size:.42,label:'Nimbus Poster',layer:'games'});
    return out;
  }
  return {
    get found(){return found},
    get owned(){return owned},
    enter(){shown=true;ensureMeshes();syncVisibility()},
    leave(){shown=false;syncVisibility()},
    collect,shop,buy,collection,offer,update,blips,
    save(){
      const f={};
      for(const k of Object.keys(found))if(found[k].size)f[k]=[...found[k]];
      if(!Object.keys(f).length&&!owned.size)return undefined;
      return {found:f,owned:[...owned],incomeClock};
    },
    load(data){
      if(!data||typeof data!=='object')return;
      if(Number.isFinite(data.incomeClock)&&data.incomeClock>=-420&&data.incomeClock<60)incomeClock=data.incomeClock;
      const validIds={
        mural:new Set(murals.map(m=>m.id)),
        token:new Set(tokens.map(t=>t.id)),
        record:new Set(records.map(r=>r.id)),
        poster:new Set(rivalPosters.map(p=>p.id))
      };
      if(data.found&&typeof data.found==='object'){
        for(const k of Object.keys(found)){
          if(!Array.isArray(data.found[k]))continue;
          for(const id of data.found[k])if(validIds[k].has(id))found[k].add(id);
        }
      }
      if(Array.isArray(data.owned)){
        const shopIds=new Set(shopItems.filter(i=>i.kind!=='paint').map(i=>i.id));
        for(const id of data.owned)if(shopIds.has(id))owned.add(id);
      }
      syncVisibility();
    }
  };
}
