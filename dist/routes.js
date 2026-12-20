// All distances are in scene units (8 m). Share the physical treads,
// boardwalks and coastlines with the walk mesh, navigation and radar.
import {PI,sin,cos} from './model.js';
import {stages} from './data.js';

export const stairs=[
  {x:0,z:-1.339,y:2.414,w:3.116,h:1.362,len:1.705,n:62,angle:0},
  {x:-11.52,z:.098,y:1.393,w:1.96,h:.345,len:.503,n:16,angle:0}
];

function port(name,x,z,angle,y,w,drop,len,planks){
  const d=drop?{x,z,angle,y,w,h:drop,len,n:Math.round(drop/.022)}:null;
  if(d)stairs.push(d);
  const offset=s=>[x+sin(angle)*s,z+cos(angle)*s];
  const end=len-.018+.164*(planks-1);
  const [bx,bz]=offset(end+.787);
  const [px,pz]=offset(end-.29);
  return {name,x:px,z:pz,bx,bz,angle,base:offset(len-.018),planks,w,end:offset(end)};
}
export const ports=[
  port('Sunrise Pier',0,12.987,0,1.054,1.764,.683,1.076,22),
  port('West Pier',-17.214,1.412,-1.38,1.057,1.122,.686,1.052,16),
  port('East Pier',18.163,2.408,1.28,1.057,1.133,.686,1.038,10),
  port('Beacon Key',19.57,-5.294,0,.712,1.144,.341,.536,10),
  port('Palm Retreat',-18.444,-12.81,-PI*.5,.378,.952,0,0,12)
];
// Face a clear stretch along the coast, keeping land in sight at launch.
export const headings=[1.231,.365,2.824,-1.951,.112];
export const shoreIslands=[
  {x:19.57,z:-6.76,r:1.76,y:.711,dock:3},
  {x:-17.51,z:-12.81,r:1.29,y:.377,dock:4}
];
export const plazaPath=s=>[
  [[0,10.28],[s*2.05,8.64],[s*3.42,5.51],[s*5.03,4.52],[s*7.57,3.15],[s*9.33,1.94],[s*9.79,-.704],[s*8.61,-3.69],[s*9.26,-6.74]],
  [[0,7.92],[s*1.212,6.055],[s*2.046,4.26],[s*1.277,2.329],[0,1.423]],
  [[0,1.392],[s*2.25,2.536],[s*4.98,2.824],[s*7.495,2.364],[s*9.691,1.406]]
];
export const paths=[
  [[0,.207],[0,1.23],[0,2.48]],
  [[0,6.391],[0,8.971],[0,12.99]],
  [[-17.26,1.436],[-13.21,.758],[-11.61,.473],[-8.58,1.893],[-6.88,3.671],[-5.872,6.41],[-7.383,8.713],[-10.03,9.536],[-13.927,7.87],[-14.326,4.84]],
  [[2.72,7.172],[4.231,9.334],[7.923,10.457],[10.388,9.373],[11.41,6.932],[11.62,4.249],[13.813,3.773],[18.184,2.416]],
  [[7.654,3.698],[10.811,4.402],[13.018,3.98]]
];
export const entrance={x:-.443,z:11.521,yaw:-.034};
export const wheel={x:11.462,y:4.816,z:-8.047,r:3.227,angle:-.34,axle:.572};

export const stops=[
  ...stages.map((stage,i)=>{
    const depth=i?3.642:4.964;
    return {id:stage.id,name:stage.name,type:'stage',stage:i,
      x:stage.x+sin(stage.angle)*depth,z:stage.z+cos(stage.angle)*depth,
      range:i?2.45:3.74,yaw:stage.angle,color:stage.hue,action:'Join the crowd'};
  }),
  {id:'fountain',name:'Sun Fountain',x:0,z:4.291,type:'fountain',range:2.29,action:'Start the water show'},
  {id:'wheel',name:'Sky Wheel',x:10.427,z:-5.939,type:'wheel',range:1.626,action:'Ride the wheel'},
  {id:'market',name:'Sunset Market',x:-4.914,z:9.104,type:'market',range:1.73,action:'Change outfit'},
  {id:'lanterns',name:'Lantern Row',x:4.778,z:4.011,type:'market',range:1.52,action:'Change outfit'},
  ...ports.map((p,i)=>({id:'port'+i,name:p.name,x:p.x,z:p.z,type:'boat',port:i,range:1.05,action:'Board the launch'})),
  {id:'light',name:'The Lighthouse',x:19.57,z:-6.76,type:'light',range:1.454,action:'Light the beacon'},
  {id:'sunset',name:'Hammock Beach',x:-17.23,z:-12.853,type:'beach',range:1.05,action:'Rest in the hammock'}
];
