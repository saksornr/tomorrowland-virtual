// Festival carts and scooters that go about their rounds. The drivers brake
// for people, honk, and are not happy when somebody takes their vehicle.
import {sin,cos} from './model.js';
import {react,feel} from './ride-crowd.js';

const {abs,hypot,atan2,min,max}=Math;
// Closed rounds in hundredths of a unit: x,z,x,z,... Planned on the walk
// mesh with room for a cart on both sides, so nothing has to be avoided but
// people and other vehicles.
export const rounds={
  plaza:[1,192,-24,190,-49,191,-74,203,-95,217,-120,225,-145,226,-170,226,-195,228,-220,239,-240,254,-262,265,-287,268,-311,268,
    -336,270,-361,279,-386,287,-411,289,-436,289,-461,289,-486,290,-511,292,-536,293,-561,292,-586,288,-611,274,-636,263,-661,
    258,-686,256,-708,267,-710,293,-699,318,-683,339,-667,359,-653,384,-632,404,-607,417,-586,429,-561,438,-536,447,-516,461,
    -495,475,-474,488,-449,499,-424,512,-399,521,-374,531,-354,551,-342,572,-329,597,-324,622,-322,647,-314,672,-300,693,-287,
    714,-274,734,-259,755,-245,776,-231,797,-215,818,-201,839,-187,859,-169,880,-149,897,-128,913,-103,923,-79,919,-62,901,
    -50,876,-35,855,-16,834,3,814,17,793,32,772,47,751,60,726,64,701,67,676,81,655,100,638,114,613,129,589,140,564,143,539,
    146,514,155,489,169,468,186,447,194,422,185,397,172,372,163,347,159,322,154,297,141,276,122,255,101,237,80,224,59,211,39,
    198,14,192],
  east:[1,181,26,181,51,185,72,198,93,217,114,232,139,238,164,239,189,239,214,239,239,239,264,239,289,239,314,239,339,243,364,257,
    389,266,414,268,439,268,464,268,489,268,514,268,539,268,564,267,589,263,614,249,639,240,664,239,689,238,714,230,734,218,
    759,206,784,202,810,200,823,180,839,160,859,142,884,130,909,125,933,114,950,93,955,68,955,43,958,18,961,-7,957,-32,953,
    -57,952,-82,950,-107,939,-132,922,-153,906,-174,897,-199,894,-224,893,-249,892,-274,887,-299,879,-324,871,-349,868,-374,
    868,-399,868,-424,866,-449,862,-474,860,-499,860,-524,865,-549,879,-572,901,-585,925,-581,940,-562,930,-541,908,-529,898,
    -507,899,-482,895,-457,891,-432,884,-407,878,-382,880,-357,885,-332,888,-307,892,-282,893,-257,894,-232,904,-207,922,-186,
    943,-166,964,-145,984,-124,1000,-104,1014,-81,1023,-57,1019,-32,1006,-11,994,9,989,34,989,59,989,84,988,109,979,133,963,
    153,943,172,922,192,901,209,880,223,856,236,833,231,813,216,789,203,764,201,739,203,714,209,689,217,664,223,639,228,614,
    233,589,238,564,250,543,268,522,288,501,303,476,309,451,309,426,308,401,299,380,287,355,281,330,280,305,280,280,278,255,
    272,230,262,205,256,180,255,155,259,130,265,106,269,83,276,59,280,34,273,9,269,-16,275,-42,277,-46,254,-48,230,-48,204,
    -28,188,-3,181],
  south:[189,885,209,867,230,847,251,829,270,812,285,789,293,782,307,805,326,826,347,847,368,868,389,889,409,909,430,930,451,951,
    472,972,493,990,518,1003,543,1005,568,1005,593,1007,618,1013,643,1017,668,1018,693,1019,718,1028,739,1040,764,1046,789,
    1047,814,1045,839,1036,859,1023,880,1007,901,990,922,977,947,972,972,971,997,965,1017,950,1032,930,1043,905,1055,880,1063,
    855,1068,830,1075,805,1085,780,1099,759,1118,739,1139,723,1164,712,1189,707,1214,705,1239,705,1264,704,1289,699,1309,686,
    1328,667,1340,643,1341,618,1334,593,1320,572,1301,555,1276,545,1251,543,1226,544,1201,545,1177,538,1159,517,1154,493,1160,
    468,1175,443,1193,425,1214,410,1239,402,1264,401,1289,401,1314,401,1339,395,1364,383,1384,369,1405,351,1426,334,1451,323,
    1476,322,1501,321,1526,315,1550,307,1573,294,1597,283,1622,276,1647,268,1672,268,1694,280,1697,305,1683,324,1661,322,1645,
    302,1622,296,1597,294,1572,291,1547,300,1526,314,1501,324,1476,326,1451,326,1426,331,1405,344,1384,364,1365,384,1347,403,
    1322,409,1297,409,1272,409,1247,409,1222,411,1197,421,1178,439,1166,464,1165,489,1173,513,1189,531,1214,541,1239,543,1264,
    543,1289,549,1309,561,1328,580,1340,605,1342,630,1335,655,1320,675,1301,692,1276,703,1251,705,1226,705,1201,705,1176,711,
    1151,726,1130,743,1110,764,1091,784,1079,805,1071,830,1068,855,1068,880,1068,905,1067,930,1061,953,1038,966,1014,982,993,
    996,972,1011,947,1020,922,1022,897,1022,872,1024,847,1037,826,1055,805,1071,780,1079,755,1080,730,1079,705,1071,680,1057,
    655,1052,630,1051,605,1050,580,1039,559,1022,539,1001,518,981,497,964,472,956,447,955,422,951,398,941,379,924,368,901,359,
    876,345,856,326,839,301,832,276,835,251,847,230,864,209,884,189,905,169,926,152,945,136,964,116,985,93,997,68,1004,43,1009,
    18,1009,-7,1002,-27,987,-41,966,-36,943,-19,923,5,914,30,914,55,915,80,918,105,920,130,914,155,904,176,892],
  west:[-636,422,-611,423,-586,433,-563,448,-549,468,-550,493,-556,518,-557,543,-560,568,-570,593,-582,614,-594,639,-606,664,-619,
    684,-636,705,-649,726,-660,751,-675,772,-695,793,-716,814,-736,834,-757,855,-778,876,-799,897,-820,916,-841,929,-866,934,
    -891,934,-916,934,-941,934,-966,935,-991,936,-1016,938,-1041,938,-1066,931,-1086,917,-1107,902,-1132,894,-1157,893,-1182,
    893,-1207,893,-1232,892,-1257,886,-1278,871,-1299,851,-1320,830,-1341,809,-1361,789,-1380,768,-1396,747,-1410,726,-1422,
    701,-1427,676,-1430,651,-1430,626,-1424,601,-1413,580,-1407,555,-1411,530,-1421,509,-1444,502,-1462,522,-1466,546,-1458,
    570,-1444,589,-1438,614,-1442,638,-1450,661,-1445,685,-1435,709,-1423,730,-1410,751,-1400,776,-1398,801,-1390,826,-1369,
    844,-1345,851,-1320,856,-1299,869,-1278,888,-1257,903,-1232,909,-1207,909,-1182,909,-1157,909,-1132,909,-1107,909,-1082,
    911,-1057,921,-1036,939,-1016,958,-995,971,-970,969,-949,954,-928,934,-907,916,-882,903,-857,901,-832,901,-807,901,-782,
    901,-757,898,-732,892,-711,879,-691,859,-670,839,-649,818,-631,797,-618,772,-616,747,-615,722,-611,697,-597,672,-582,651,
    -570,630,-565,605,-561,580,-558,555,-557,530,-554,505,-548,480,-554,457,-574,441,-596,428,-620,412,-640,395,-652,372,-668,
    348,-686,329,-706,309,-724,291,-746,280,-743,260,-719,252,-695,258,-672,268,-657,289,-660,314,-658,339,-654,364,-648,389,
    -643,415]
};
const staff={shirt:0x1f8a86,trousers:0x2b3548,accent:0xf6b04a};
const crew=[
  {round:'plaza',kind:'cart',at:0,pace:.44,look:{face:7,hair:2,seed:3,height:.223,...staff},
    riders:[{face:12,hair:5,seed:5,height:.216,shirt:0xf2c14e,trousers:0x3a4a66,accent:0xe2574a},{face:21,hair:1,seed:8,height:.226,shirt:0xe9e4d6,trousers:0x54483c,accent:0x2f77c9}]},
  {round:'plaza',kind:'scooter',at:.55,pace:.56,look:{face:16,hair:4,seed:11,height:.219,shirt:0xff7a59,trousers:0x23313f,accent:0xffffff},riders:[]},
  {round:'east',kind:'cart',at:.3,pace:.46,look:{face:3,hair:6,seed:14,height:.221,...staff},
    riders:[null,{face:27,hair:3,seed:19,height:.218,shirt:0x8a6df0,trousers:0x2a2a32,accent:0xffe27a}]},
  {round:'south',kind:'cart',at:.6,pace:.45,look:{face:31,hair:1,seed:22,height:.225,...staff},riders:[]},
  {round:'west',kind:'scooter',at:.2,pace:.58,look:{face:9,hair:7,seed:27,height:.22,shirt:0x27c5a5,trousers:0x35302b,accent:0xf5c33b},riders:[]}
];
const colours=[[0xf4efe2,0x1f8a86],[0xf5c33b,0xffffff],[0xf4efe2,0xe2574a],[0xf4efe2,0x5b4f9e],[0xff7a59,0xffffff]];

export function traffic(world,api,{create}){
  const {journey}=world,lanes=[],walkers=[];
  let running=false,clock=0,crowd=null,heard=null;
  const at=(list,i,out={})=>{
    const n=list.length/2,k=((Math.floor(i)%n)+n)%n,j=(k+1)%n,f=i-Math.floor(i);
    out.x=(list[k*2]*(1-f)+list[j*2]*f)/100;out.z=(list[k*2+1]*(1-f)+list[j*2+1]*f)/100;
    return out;
  };
  const goal={x:0,z:0},next={x:0,z:0},found=[];

  function hire(slot,index){
    const list=rounds[slot.round],v=create(slot.kind,{plate:slot.kind==='cart'?'LINE '+(index+1):'',colors:colours[index]});
    const lane={slot,index,list,v,p:null,i:slot.at*list.length/2,wait:0,stop:0,honk:0,look:0,ahead:9,lost:0};
    v.driver=lane;v.ghost=true;v.slot=null;
    crewUp(lane);
    drift(lane,0);
    lanes.push(lane);
    return lane;
  }
  function crewUp(lane){
    const {slot,v}=lane;
    lane.p=api.board(v,world.puppets.spawn(slot.look));
    for(const [i,look] of slot.riders.entries())if(look)api.board(v,world.puppets.spawn(look),i+1);
  }
  // Out of sight a vehicle just follows its round.
  function drift(lane,dt){
    const {v,list,slot}=lane;
    at(list,lane.i,goal);at(list,lane.i+1,next);
    const span=hypot(next.x-goal.x,next.z-goal.z)||.3;
    lane.i=(lane.i+slot.pace*dt/span)%(list.length/2);
    at(list,lane.i,goal);at(list,lane.i+.6,next);
    v.x=goal.x;v.z=goal.z;v.y=world.field.floor(v.x,v.z)||v.y;
    v.heading=atan2(v.x-next.x,v.z-next.z);
    v.vx=-sin(v.heading)*slot.pace;v.vz=-cos(v.heading)*slot.pace;v.speed=slot.pace;
    v.placed=true;
  }
  function appear(lane){
    const {v}=lane,{x,z,heading}=v;
    if(v.blocked(x,z,heading,false))return false;
    for(const o of api.list())if(o!==v&&!o.ghost&&hypot(o.x-x,o.z-z)<.5)return false;
    v.place(x,z,heading);v.ghost=false;v.wake();
    v.vx=-sin(heading)*lane.slot.pace;v.vz=-cos(heading)*lane.slot.pace;
    lane.wait=lane.lost=0;
    return true;
  }
  // The free distance ahead, and what limits it.
  function survey(lane){
    const {v}=lane,s=sin(v.heading),c=cos(v.heading),[w,l]=v.spec.half,bend=v.steer*.7;
    let free=9,who=null;
    const see=(x,z,r,what)=>{
      const dx=x-v.x,dz=z-v.z,ahead=-s*dx-c*dz,right=c*dx-s*dz+bend*ahead;
      if(ahead>0&&abs(right)<w+r&&ahead-l<free){free=ahead-l-r*.6;who=what}
    };
    if(!journey.riding&&abs(journey.y-v.y)<.2)see(journey.x,journey.z,.07,'visitor');
    for(const o of api.list())if(o!==v&&!o.ghost&&hypot(o.x-v.x,o.z-v.z)<1.1&&abs(o.y-v.y)<.2)see(o.x,o.z,o.spec.half[0]+.05,o);
    for(const p of world.puppets.list)if(p.mode==='walk'&&hypot(p.x-v.x,p.z-v.z)<.8&&abs(p.y-v.y)<.2)see(p.x,p.z,.05,p);
    if(world.guests)for(const g of world.guests.around(v.x-s*(l+.3),v.z-c*(l+.3),.42,v.y,found))see(g.x,g.z,.035,'guest');
    lane.ahead=free;lane.who=who;
  }
  function pilot(lane,dt){
    const {v,list,slot}=lane,n=list.length/2;
    // Move the aim along the round until it is far enough in front.
    const reach=.24+abs(v.speed)*.42;
    for(let k=0;k<6;k++){
      at(list,lane.i,goal);
      if(hypot(goal.x-v.x,goal.z-v.z)>reach)break;
      lane.i=(lane.i+.25)%n;
    }
    const off=hypot(goal.x-v.x,goal.z-v.z);
    lane.lost=off>1.1||v.stuck>.4?lane.lost+dt:max(0,lane.lost-dt*2);
    if((lane.look-=dt)<0){lane.look=.12;survey(lane)}
    lane.stop=max(0,lane.stop-dt);lane.honk-=dt;
    const pace=min(slot.pace,max(0,(lane.ahead-.045)*1.7));
    if(lane.stop>0||pace<.03){
      v.drive({brake:1,steer:0});
      if(lane.stop<=0){
        lane.wait+=dt;
        const patience=lane.who==='visitor'?2.6:1.1;
        if(lane.wait>patience&&lane.honk<0){
          lane.honk=2.8+lane.index*.37;
          api.honk(v);
          if(lane.who==='visitor')react(lane.p,'wave',1.6);
          else crowd?.startle(v);
        }
      }
    }else{
      lane.wait=max(0,lane.wait-dt*2);
      v.towards(goal.x,goal.z,pace);
    }
    // Blocked for good, or pushed off the path: start again out of sight.
    if((lane.lost>5||lane.wait>14&&lane.who!=='visitor')&&world.distance(v)>2.5&&crowd?.unseen(v.x,v.z)){
      v.ghost=true;lane.i=(lane.i+n*.4)%n;lane.wait=lane.lost=0;drift(lane,0);
    }
  }
  function walkOff(p,kind,hand){
    walkers.push({p,t:0,wait:react(p,kind,2.6+walkers.length*.3,hand),goal:null});
  }
  return {
    lanes,walkers,
    enter(){
      if(running)return;
      running=true;
      heard??=world.on('horn',e=>{
        // A friendly answer to the visitor's horn.
        if(e.vehicle?.rider!=='visitor')return;
        for(const l of lanes)if(l.v&&!l.v.ghost&&world.distance(l.v,e)<1.6&&l.honk<0&&l.p){l.honk=2.2;react(l.p,'wave',1.8);break}
      });
      for(const [i,slot] of crew.entries())hire(slot,i);
    },
    leave(){
      running=false;
      for(const l of lanes.splice(0))if(l.v&&l.v.driver){
        const {v}=l;
        for(const p of [v.rider,...v.passengers])if(p&&p!=='visitor')world.puppets.remove(p);
        v.rider=null;v.passengers=[];v.driver=null;
        api.remove(v);
      }
      for(const w of walkers.splice(0))world.puppets.remove(w.p);
    },
    use(people){crowd=people},
    // Everybody out. The visitor is taking it.
    evict(v){
      const lane=v.driver;
      v.driver=null;v.ghost=false;v.temporary=true;
      const people=[v.rider,...v.passengers].filter(p=>p&&p!=='visitor');
      for(const [i,p] of people.entries()){
        api.alight(v,p);
        world.byId.brawl?.dismiss?.(p);
        walkOff(p,i?'laugh':'fist',i%2);
      }
      v.passengers=[];
      if(lane){lane.v=null;lane.p=null;lane.back=55}
    },
    rammed(v,hit){
      const lane=v.driver;
      if(!lane||hit<.22)return;
      lane.stop=1.6;lane.honk=1.2;
      react(lane.p,'fist',1.8);
      api.honk(v);
      if(hit>.5)world.emit('crime',{kind:'ramming',severity:1,x:v.x,z:v.z,victim:lane.p,vehicle:v});
    },
    update(dt){
      clock+=dt;
      if(!running)return;
      for(const lane of lanes){
        const {v,slot}=lane;
        if(!v){
          // A replacement comes along after a while, from out of sight.
          if((lane.back-=dt)<0){
            const list=lane.list;
            lane.i=((clock*7.31)%1)*list.length/2;at(list,lane.i,goal);
            if(hypot(goal.x-journey.x,goal.z-journey.z)<8){lane.back=3;continue}
            lane.v=create(slot.kind,{plate:slot.kind==='cart'?'LINE '+(lane.index+1):'',colors:colours[lane.index]});
            lane.v.driver=lane;lane.v.ghost=true;
            crewUp(lane);drift(lane,0);
          }
          continue;
        }
        for(const p of [v.rider,...v.passengers])if(p&&p!=='visitor')feel(p,dt);
        const d=world.distance(v);
        if(v.ghost){
          drift(lane,dt);
          if(d<8.5)appear(lane);
        }else if(d>10.5)v.ghost=true;
        else pilot(lane,dt);
      }
      for(let i=walkers.length-1;i>=0;i--){
        const w=walkers[i],{p}=w;
        w.t+=dt;
        if(p.down>0)continue;
        if(feel(p,dt)||w.t<w.wait){p.move(0,0,0,dt);p.face(journey,dt,6);continue}
        // Then on foot, to wherever the round of the plaza goes.
        if(!w.goal||hypot(w.goal.x-p.x,w.goal.z-p.z)<.12||w.stuck>1){
          let best=1e9;w.stuck=0;
          for(const list of Object.values(rounds))for(let k=0;k<list.length/2;k++){
            const x=list[k*2]/100,z=list[k*2+1]/100,d=hypot(x-p.x,z-p.z);
            const away=hypot(x-journey.x,z-journey.z);
            if(d>.3&&d-away*.4<best&&abs(world.field.floor(x,z)-p.y)<.2){best=d-away*.4;w.goal={x,z}}
          }
          if(!w.goal)w.goal={x:p.x,z:p.z};
        }
        const moved=p.move(w.goal.x-p.x,w.goal.z-p.z,.21,dt);
        w.stuck=moved<.04*dt?(w.stuck||0)+dt:0;
        if(w.t>8&&crowd?.unseen(p.x,p.z)||w.t>70){world.byId.brawl?.dismiss?.(p);world.puppets.remove(p);walkers.splice(i,1)}
      }
    }
  };
}
