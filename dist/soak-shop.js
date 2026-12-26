// Soaker Shack (water toys and upgrades) and Fizz Bar (special waters).
// Both are registered as refill places so soak-props.js builds their stalls,
// lamps and signs and refills.enter() stamps their footprints onto the walk mesh.
import {T,cos,sin} from './model.js';
import {arsenal,model,order,upgrades,waters} from './arsenal.js';
import {toolMaterial} from './soak-material.js';
import {price as quote} from './island-economy.js';
import {crewShirt} from './island-crew.js';
import {Acting} from './soak-poses.js';

export const shackSpot={id:'shack',name:'Soaker Shack',kind:'shack',x:2.4,z:12.1,yaw:.35,color:'#ff8a3d'};
export const barSpot={id:'bar',name:'Fizz Bar',kind:'bar',x:-4.4,z:7.2,yaw:.9,color:'#b87aff'};
const toyIds=order.filter(id=>arsenal[id].price>0);
const waterIds=Object.keys(waters).filter(id=>waters[id].price>0);
const upgradeIds=Object.keys(upgrades);
const spoutOf={glow:0,foam:1,fizz:2};
const interact=.55;

const keeperLooks={
  shack:{face:8,hair:2,seed:14,height:.222,shades:true},
  bar:{face:19,hair:6,seed:29,height:.218,shades:false}
};

export class Stalls{
  constructor(kit){
    this.kit=kit;
    this.shack=kit.refills.add({...shackSpot});
    this.bar=kit.refills.add({...barSpot});
    this.keepers=new Map();
    this.display=null;
    this.displayBuilt=false;
    this.waterPick=0;
  }
  enter(){
    this.shift=null;
    this.staff();
  }
  leave(){
    for(const k of this.keepers.values())this.kit.world.puppets.remove(k.puppet);
    this.keepers.clear();
    if(this.display)this.display.visible=false;
  }
  // Relief staff take over before the evening rush. Offers remain live
  // independently of the counter model or an absent character atlas.
  staff(){
    const {world}=this.kit;
    const shift=world.U.nightfall.value>.5?'late':world.U.night.value>.5?'evening':'day';
    if(shift===this.shift)return;
    this.shift=shift;
    for(const k of this.keepers.values())world.puppets.remove(k.puppet);
    this.keepers.clear();
    this.spawnKeeper('shack',this.shack);
    this.spawnKeeper('bar',this.bar);
    if(shift==='evening'){
      const spot=world.field.nearest(this.bar.dx+.48,this.bar.dz,.42);
      if(spot){
        const p=world.puppets.spawn({...keeperLooks.bar,...crewShirt,face:6}).place(spot.x,spot.z,this.bar.yaw+Math.PI);
        p.staff=true;
        this.keepers.set('runner',{puppet:p,place:this.bar});
      }
    }
  }
  spawnKeeper(key,place){
    if(this.keepers.has(key))return;
    const {world}=this.kit;
    const c=cos(place.yaw)/8,s=sin(place.yaw)/8;
    // Behind the counter in local metres: shack (.35, .3), bar (.46, .36).
    const lx=key==='shack'?.35:.46,lz=key==='shack'?.3:.36;
    const x=place.x+lx*c+lz*s,z=place.z-lx*s+lz*c;
    const look={...keeperLooks[key],...crewShirt};
    if(this.shift!=='day'){
      look.face=(look.face+(this.shift==='evening'?7:14))%37;
      look.shades=false;look.hair=this.shift==='evening'?3:1;
      look.shirt=this.shift==='evening'?0xc44024:0x9a3424;
    }
    const puppet=world.puppets.spawn(look);
    puppet.staff=true;
    puppet.place(x,z,place.yaw+Math.PI);
    puppet.y=place.y;
    const acting=new Acting();
    acting.set('serve');
    acting.w=1;
    puppet.act=(m,pivot,b)=>acting.apply(m,pivot,b);
    this.keepers.set(key,{puppet,acting,place});
  }
  near(place,body){
    if(Math.abs(place.y-body.y)>.2)return Infinity;
    return Math.hypot(body.x-place.dx,body.z-place.dz);
  }
  // Best toy or upgrade to surface on the E prompt at the Soaker Shack.
  nextShackItem(){
    const {owned,upgrades:levels}=this.kit;
    const unowned=toyIds.filter(id=>!owned.has(id));
    if(unowned.length){
      const affordable=unowned.filter(id=>this.kit.world.cash>=quote(this.kit.world,arsenal[id].price));
      const id=(affordable.length?affordable:unowned).reduce((a,b)=>arsenal[a].price<=arsenal[b].price?a:b);
      return {id,name:arsenal[id].name,price:quote(this.kit.world,arsenal[id].price)};
    }
    const open=upgradeIds.filter(k=>levels[k]<upgrades[k].levels);
    if(open.length){
      const ranked=open.map(k=>({id:'upgrade:'+k,name:upgrades[k].name,price:quote(this.kit.world,upgrades[k].price[levels[k]])}));
      const affordable=ranked.filter(o=>this.kit.world.cash>=o.price);
      return (affordable.length?affordable:ranked).reduce((a,b)=>a.price<=b.price?a:b);
    }
    return null;
  }
  targetTool(){
    const {gun,owned,thirst}=this.kit;
    if(typeof thirst==='function')return thirst();
    return gun.wanted!=='hands'&&owned.has(gun.wanted)?gun.wanted:[...owned].find(x=>x!=='hands')??null;
  }
  nextWater(){
    const target=this.targetTool()??'pistol';
    const tank=this.kit.gun.tank(target);
    const current=tank.water;
    for(let i=0;i<waterIds.length;i++){
      const id=waterIds[(this.waterPick+i)%waterIds.length];
      if(id!==current||tank.level<.95)return id;
    }
    return waterIds[this.waterPick%waterIds.length];
  }
  offer(body){
    const dShack=this.near(this.shack,body);
    if(dShack<interact){
      const item=this.nextShackItem();
      if(!item)return {label:'Soaker Shack (all owned)',distance:dShack,priority:.35,use:()=>{
        this.kit.world.toast('You own every toy and upgrade at the Soaker Shack');
      }};
      return {label:'Buy '+item.name+' ('+item.price+')',distance:dShack,priority:.5,use:()=>{
        if(!this.buy(item.id))this.kit.world.toast(item.name+' costs '+item.price+' coins. Check Phone → Shop');
      }};
    }
    const dBar=this.near(this.bar,body);
    if(dBar<interact){
      const id=this.nextWater(),w=waters[id];
      return {label:'Fill with '+w.name+' ('+quote(this.kit.world,w.price)+')',distance:dBar,priority:.5,use:()=>{
        if(this.buy(id))this.waterPick=(this.waterPick+1)%waterIds.length;
      }};
    }
    return null;
  }
  list(){
    const {owned,upgrades:levels,world}=this.kit,cash=world.cash,out=[];
    for(const id of toyIds){
      const t=arsenal[id],have=owned.has(id),price=quote(world,t.price);
      out.push({id,name:t.name,title:t.name,kind:'toy',shop:'shack',note:t.note??'',detail:t.note??'',
        price,owned:have,affordable:have||cash>=price});
    }
    for(const k of upgradeIds){
      const u=upgrades[k],lvl=levels[k],maxed=lvl>=u.levels;
      const price=maxed?0:quote(world,u.price[lvl]);
      const pct=Math.round(u.step*100);
      const detail=maxed?'Max level ('+u.levels+'/'+u.levels+')':'Level '+lvl+'/'+u.levels+' · +'+pct+'% per level';
      out.push({id:'upgrade:'+k,name:u.name,title:u.name,kind:'upgrade',shop:'shack',level:lvl,maxLevel:u.levels,
        note:detail,detail,price,owned:maxed,affordable:maxed||cash>=price});
    }
    for(const id of waterIds){
      const w=waters[id],price=quote(world,w.price);
      out.push({id,name:w.name,title:w.name,kind:'water',shop:'bar',note:w.note??'',detail:w.note??'',
        price,owned:false,affordable:cash>=price});
    }
    return out;
  }
  buy(id){
    const {world,owned,upgrades:levels,gun}=this.kit;
    if(typeof id!=='string')return false;
    // Water toy.
    if(Object.hasOwn(arsenal,id)&&arsenal[id].price>0){
      if(owned.has(id))return false;
      const t=arsenal[id],price=quote(world,t.price);
      if(!world.spend(price,'Bought '+t.name)){
        world.toast('Need '+price+' coins for '+t.name);
        return false;
      }
      owned.add(id);
      const tank=gun.tank(id);
      tank.level=1;
      if(t.pressure)tank.pressure=.8;
      this.kit.equip(id);
      world.emit('buy',{id,kind:'toy',title:t.name,price});
      world.save();
      return true;
    }
    // Upgrade ('upgrade:tank' or bare 'tank').
    const key=id.startsWith('upgrade:')?id.slice(8):id;
    if(Object.hasOwn(upgrades,key)){
      const u=upgrades[key],lvl=levels[key];
      if(lvl>=u.levels)return false;
      const price=quote(world,u.price[lvl]);
      if(!world.spend(price,u.name)){
        world.toast('Need '+price+' coins for '+u.name);
        return false;
      }
      levels[key]=lvl+1;
      world.emit('buy',{id:'upgrade:'+key,kind:'upgrade',title:u.name+' Lv '+(lvl+1),level:lvl+1,price});
      world.save();
      return true;
    }
    // Special water from the Fizz Bar.
    if(Object.hasOwn(waters,id)&&waters[id].price>0){
      const targetId=this.targetTool();
      if(!targetId){
        world.toast('Equip a water toy first');
        return false;
      }
      const w=waters[id],price=quote(world,w.price);
      if(!world.spend(price,w.name)){
        world.toast('Need '+price+' coins for '+w.name);
        return false;
      }
      const atBar=this.near(this.bar,world.journey)<interact+.18;
      // Pour live from the Fizz Bar column when standing right there, or fill directly from the phone.
      const poured=atBar&&typeof this.kit.treat==='function'&&this.kit.treat(this.bar,id,null,spoutOf[id],targetId);
      if(poured)gun.tank(targetId).water=id;
      else gun.pour(1,id,targetId);
      world.emit('buy',{id,kind:'water',title:w.name,price,weapon:targetId});
      world.save();
      return true;
    }
    return false;
  }
  update(dt){
    this.staff();
    const j=this.kit.world.journey;
    for(const k of this.keepers.values()){
      k.acting?.update(dt);
      const close=Math.hypot(j.x-k.place.dx,j.z-k.place.dz)<.9;
      k.puppet.wave=close?Math.max(0,sin(this.kit.world.time*2.2)):0;
      k.puppet.time+=dt;
    }
  }
  // Put miniature water toys on the five empty counter mats of the Soaker Shack.
  buildDisplay(){
    if(this.displayBuilt||!this.shack.built?.goods)return;
    this.displayBuilt=true;
    const {world}=this.kit,group=new T.Group();
    const goods=this.shack.built.goods;
    const c=world.lights.at(this.shack.x,this.shack.y+.15,this.shack.z);
    toyIds.forEach((id,i)=>{
      const slot=goods[i];
      if(!slot)return;
      const shape=model(id);
      if(!shape?.body)return;
      const mat=toolMaterial(world.U,shape.tank);
      mat.uniforms.lamps.value.set(c[0],c[1],c[2]);
      mat.uniforms.level.value=1;
      const mesh=new T.Mesh(shape.body,mat);
      mesh.position.set(slot[0],slot[1]+.012,slot[2]);
      mesh.rotation.y=this.shack.yaw+Math.PI/2;
      mesh.scale.setScalar(.2);
      group.add(mesh);
    });
    this.display=group;
    world.parent.add(group);
  }
  frame(camera,quality,time){
    if(this.shack.built&&!this.displayBuilt)this.buildDisplay();
    if(this.display)this.display.visible=!!this.shack.built?.group.visible;
    for(const k of this.keepers.values()){
      const vis=!!k.place.built?.group.visible;
      k.puppet.visible=vis;
    }
  }
}
