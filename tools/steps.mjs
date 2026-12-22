// Check the same skinned shoe vertices that a player sees. Cover the
// approaches and both landings as well as the middle of each flight.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {T,PI,cos,sin} from '../dist/model.js';
import {Journey} from '../dist/journey.js';
import {stairs} from '../dist/routes.js';
import {tread,stature} from '../dist/gait.js';
import {visitorRig} from '../dist/visitor.js';
import {fitTraveller} from '../dist/skeleton.js';
import {leads} from '../dist/leads.js';
import {decodePeople,participant} from '../dist/ensemble.js';
import {terrain} from '../dist/terrain.js';

const wearers=[{build:0,face:1,hair:3},...leads];
export function checkSteps(field,people,shard=0,shards=1){
  wearers.forEach((p,i)=>{if(i%shards===shard)checkFootwear(field,people,p.build,p.face,p.hair)});
}

function checkFootwear(field,people,build,face,hair){
  const person=people[build],guest=participant({});
  guest.select(person,face,0,hair,false);
  const bind=fitTraveller(person);
  const matrices=Array.from({length:16},()=>new T.Matrix4());
  const animate=visitorRig(matrices);
  const shoes=[[],[]],pose=new T.Matrix4(),map=new T.Matrix4(),point=new T.Vector3();
  const {chart,position}=guest.mesh.children[1].geometry.attributes;
  for(let i=0;i<position.count;i++){
    const kind=chart.getX(i);
    if(position.getY(i)>=.012||kind!==12&&kind!==13&&kind!==22)continue;
    const p=new T.Vector3().fromBufferAttribute(position,i);
    shoes[Number(p.x>0)].push(p);
  }
  assert(shoes.every(s=>s.length>=40));
  const size=new T.Vector3(stature,stature,stature);
  let placements=0,worst=0,cases=0;
  function cross(stair,angle,up,sprint){
    const {x,z,len,w}=stair,c=cos(stair.angle),s=sin(stair.angle);
    const along=up?len+.28:-.28;
    let left=(up?1:-1)*Math.tan(angle)*(len*.5-.06);
    // Approach beside the obstacle at the centre of the west landing.
    if(!angle&&!field.valid(x-s*.16,z-c*.16))left=w*.161;
    const j=new Journey(field,()=>{},{character:leads.find(p=>p.build===build)?.id??'visitor'});
    j.reset({x:x+s*along+c*left,z:z+c*along-s*left,yaw:stair.angle+angle+(up?0:PI)});
    j.move(0,1,sprint);
    let samples=0;
    for(let n=0;n<1940;n++){
      j.update(1/60,true);
      const v=(j.x-x)*s+(j.z-z)*c;
      if(n>60&&j.speed<.004||up&&v<-.28||!up&&v>len+.28)break;
      if(Math.abs((j.x-x)*c-(j.z-z)*s)>w*.5-.042||v<-.2||v>len+.2)continue;
      animate(j,1,true,0,people.curves);
      bind(guest.joints,matrices);
      pose.makeRotationY(j.heading).scale(size).setPosition(j.x,j.y,j.z);
      for(const [i,marks] of shoes.entries()){
        map.multiplyMatrices(pose,guest.joints[11+i*7]);
        for(const p of marks){
          point.copy(p).applyMatrix4(map);
          const depth=tread(field,point.x,point.z)-point.y;
          assert(depth<.0015,`Sole clipped a tread near ${x}, ${z} by ${depth*8} metres`);
          worst=Math.max(worst,depth);
        }
        samples++;
      }
    }
    assert(samples>100,'No traversal on stair at '+x+', '+z);
    cases++;placements+=samples;
  }
  for(const flight of stairs)for(const angle of [0,.246,-.514]){
    for(const up of [true,false])for(const sprint of [true,false])cross(flight,angle,up,sprint);
  }
  console.log('Stair approaches and skinned soles passed.',{build,cases,placements,maxDepthMM:Math.ceil(worst*8000)});
}

// Every wearer is independent. tools/test.mjs runs them as shards.
if(process.env.SHARD){
  const [shard,shards]=process.env.SHARD.split('/').map(Number);
  const unpack=key=>Uint8Array.from(gunzipSync(readFileSync(new URL('../dist/assets/'+key,import.meta.url)))).buffer;
  checkSteps(terrain(unpack('island.walk')),decodePeople(unpack('people.bin')),shard,shards);
}
