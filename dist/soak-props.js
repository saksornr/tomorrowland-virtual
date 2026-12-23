// Everything built out of pipes and planks: water stations, pier pumps,
// beach showers, the splash tower and the two stalls. Drawn in metres with
// the open side towards -z, and lit where they stand.
import {T,Batch,PI,TAU,alloy,brass,cos,crystal,lit,mix,paint,sides,sin,timber} from './model.js';
import {glints,lightField} from './lighting.js';
import {contactShade} from './puppet.js';
import {index} from './terrain.js';
import {Boards,signs} from './soak-material.js';

const gloss=c=>paint(c,27),matte=c=>paint(c),steel=alloy(0xb9c4cb),dark=alloy(0x4a525b),rubber=matte(0x20242b);
const water=paint(0x3fa6c4,9),cream=0xfff3dc,teal=0x0f8e9e,navy=0x15385a,coral=0xff5a45,sun=0xffb52b;
const plank=timber(0xa9764c),board=timber(0x8a5a38),bleached=timber(0xc2a27c);
export const labels=[
  {text:'Free water',ground:'#0c8797'},{text:'Fill it up',ground:'#15385a'},{text:'Sea water',ground:'#0b5f8c'},
  {text:'Rinse off',ground:'#c98a3c'},{text:'Splash tower',ground:'#d8402f'},{text:'Soaker Shack',ground:'#ef6a1c'},
  {text:'Fizz Bar',ground:'#7a3bc4'},{text:'Splash Zone',ground:'#e63f6d'},{text:'Blue crew',ground:'#1c6fd6'},
  {text:'Coral crew',ground:'#e8503c'},{text:'Dip here',ground:'#0f8e9e'},{text:'Upgrades',ground:'#15385a'},
  {text:'Glow water',ground:'#0a7a55'},{text:'Foam party',ground:'#6f7e97'},{text:'Super fizz',ground:'#d64a86'},
  {text:'First splash is free',ground:'#ef6a1c',mark:false}
];
export const label=Object.fromEntries(labels.map((l,i)=>[l.text,i]));

// Striped canvas between two edges, with a scalloped hem.
function awning(q,a,b,{w,back,front,top,low,stripes=11,drop=.16}){
  for(const side of [0,1])for(let i=0;i<stripes;i++){
    q.patch(matte(i%2?a:b),2,7,(u,v)=>{
      const x=mix(-w,w,(i+u)/stripes);
      return [x,mix(top,low,v)+.07*sin(PI*v)+(side?-.012:0),mix(back,front,v)];
    },!side);
    q.patch(matte(i%2?a:b),6,2,(u,v)=>[mix(-w,w,(i+u)/stripes),low-v*drop*(.55+.45*sin(PI*u)),front-.004-.03*v+(side?.008:0)],!!side);
  }
  q.rod(steel,[-w,low,front],[w,low,front],.022,.022,8);
  q.rod(steel,[-w,top,back],[w,top,back],.022,.022,8);
}
const garland=(q,x0,x1,y,z,n,colors,sag=.12)=>{
  const at=u=>[mix(x0,x1,u),y-sag*4*u*(1-u),z];
  q.path(rubber,Array.from({length:9},(_,i)=>at(i/8)),.008,20,5);
  for(let i=0;i<n;i++){const [x,Y,Z]=at((i+.5)/n);q.cyl(rubber,x,Y-.02,Z,.016,.016,.04,8);q.bulb(x,Y-.065,Z,colors[i%colors.length],.03,.13,.5,2)}
};
// A brass tap over a basin. Returns where the water leaves it.
function tap(q,x,y,z,out,colour){
  q.rod(brass,[x,y,z],[x,y,z-out],.026,.026,14);
  q.ring(brass,x,y,z-.02,.042,.014,true,16);
  q.path(brass,[[x,y,z-out+.03],[x,y,z-out-.03],[x,y-.035,z-out-.055],[x,y-.09,z-out-.058]],.025,14,12);
  q.rod(brass,[x,y-.085,z-out-.058],[x,y-.115,z-out-.058],.033,.03,14);
  q.rod(brass,[x,y+.015,z-out*.62],[x,y+.085,z-out*.62],.017,.014,12);
  for(let i=0;i<4;i++){
    const a=i*PI/2+.4,c=cos(a)*.062,s=sin(a)*.062;
    q.rod(gloss(colour),[x,y+.09,z-out*.62],[x+c,y+.09,z-out*.62+s],.011,.011,8);
    q.orb(gloss(colour),x+c,y+.09,z-out*.62+s,.017,.017,.017,10);
  }
  q.orb(brass,x,y+.094,z-out*.62,.02,.014,.02,10);
  return [x,y-.115,z-out-.058];
}
function hoseReel(q,x,y,z,colour){
  for(let i=0;i<5;i++)q.ring(gloss(colour),x,y,z-.02-.012*(i%2),.2-.034*Math.floor(i/2)*1.1,.018,true,34,TAU,8);
  q.rod(dark,[x,y+.12,z+.05],[x,y+.12,z-.08],.03,.03,12);
  q.path(gloss(colour),[[x+.19,y,z-.03],[x+.24,y-.24,z-.05],[x+.19,y-.42,z-.06],[x+.16,y-.3,z-.07]],.018,20,8);
  q.rod(brass,[x+.16,y-.3,z-.07],[x+.155,y-.14,z-.08],.024,.014,12);
}
// A glass drop full of water, the badge of every filling point.
function drop(q,x,y,z,s){
  const k=q.at(x,y,z),profile=[];
  for(let i=0;i<=26;i++){
    const u=i/26,a=PI*u;
    profile.push([Math.max(.002,s*.5*sin(a)*(u>.5?1-.42*((u-.5)*2)**1.5:1)),s*(.5-.5*cos(a)+(u>.72?.42*((u-.72)/.28)**1.6:0))]);
  }
  k.lathe(crystal(0x62dcff,.62),profile,32);
  k.cyl(brass,0,-.01,0,s*.24,s*.2,.05,20);
  k.flare(0,s*.5,0,0x66dcff,.34,.5,2);
}

// solid: half width, half depth, height and offset of what you cannot walk
// through. dock: where a tank is held while it fills. All in metres.
export const facts={
  station:{solid:[1.02,.42,2.4,0,-.02],dock:[0,1.1,-.75]},
  pump:{solid:[.26,.26,1.3,0,.05],dock:[-.1,.98,-.7]},
  shower:{solid:[.2,.1,2.4,0,.55],dock:[-.1,.9,-.05]},
  tower:{solid:[1.02,1.02,3.4,0,0],dock:[-.05,1.02,-1.6]},
  tub:{solid:[.46,.46,.6,0,0],dock:[-.1,.86,-.75]},
  post:{solid:[.08,.08,1,0,0],dock:[0,.7,-.6]},
  shack:{solid:[2.45,.86,2.5,0,.06],dock:[0,1,-1.35]},
  bar:{solid:[1.5,.74,2.4,0,.06],dock:[0,1.12,-1.3]}
};
// Local metres to the world.
export function reachOf({x,z,yaw,kind},[a,,b]=facts[kind].dock){
  const c=cos(yaw)/8,s=sin(yaw)/8;
  return [x+a*c+b*s,z-a*s+b*c];
}

const kinds={
  // Three taps over a steel trough, under a striped roof.
  station(q,signs){
    for(let i=0;i<8;i++)q.box(i%2?plank:bleached,0,.045,-.72+i*.17,2.3,.05,.155);
    for(const z of [-.66,.4])q.box(board,0,.015,z,2.2,.05,.08);
    for(const s of sides){
      q.rod(gloss(teal),[s*1.02,.04,.36],[s*1.02,2.62,.36],.052,.046,14);
      q.rod(gloss(teal),[s*1.02,2.46,.36],[s*1.02,2.27,-.68],.028,.028,10);
      q.rod(brass,[s*1.02,.05,.36],[s*1.02,.16,.36],.075,.062,16);
      q.orb(brass,s*1.02,2.65,.36,.06,.06,.06,14);
      q.rod(steel,[s*.72,.07,-.36],[s*.72,.82,-.36],.026,.026,10);
      q.rod(steel,[s*.72,.07,.12],[s*.72,.82,.12],.026,.026,10);
      q.rod(steel,[s*.72,.3,-.36],[s*.72,.3,.12],.016,.016,8);
    }
    q.rod(steel,[-.72,.3,.12],[.72,.3,.12],.016,.016,8);
    // Splash back with a wave cut into the top edge.
    const wave=[[-1,.98]];
    for(let i=0;i<=30;i++)wave.push([-1+i/15,1.9+.075*sin(i*.84)]);
    wave.push([1,.98]);
    q.at(0,0,.3).poly(gloss(cream),wave,0,.05,.01);
    for(let j=0;j<2;j++)q.at(0,0,.285).poly(gloss(j?teal:0x43c6d8),[[-.99,1],...Array.from({length:31},(_,i)=>[-.99+i*.066,1.18-j*.09+.035*sin(i*.7+j*1.9)]),[.99,1]],-.012*(j+1),.012);
    // The trough: folded steel with a soft rolled lip and a grille.
    for(const s of sides){
      q.box(steel,s*.86,.9,-.12,.03,.2,.62);
      q.rod(steel,[s*.86,1,-.43],[s*.86,1,.19],.018,.018,10);
    }
    q.box(steel,0,.9,-.43,1.74,.2,.03);q.box(steel,0,.9,.19,1.74,.2,.03);q.box(steel,0,.81,-.12,1.74,.03,.62);
    q.rod(steel,[-.87,1,-.43],[.87,1,-.43],.018,.018,10);
    q.box(water,0,.905,-.12,1.68,.004,.56);
    for(let i=0;i<19;i++)q.rod(steel,[-.78+i*.0866,.945,-.4],[-.78+i*.0866,.945,.16],.0065,.0065,6);
    q.rod(dark,[.2,.8,-.1],[.2,.1,-.1],.035,.035,12);q.path(dark,[[.2,.14,-.1],[.2,.06,-.02],[.2,.05,.3]],.035,12,10);
    const spouts=[-.52,0,.52].map((x,i)=>[...tap(q,x,1.3,.3,.34,[0x2a7fff,0xff4f3d,0x2a7fff][i]),x,.95,-.13]);
    q.rod(brass,[-.86,1.3,.34],[.86,1.3,.34],.022,.022,12);
    hoseReel(q,.8,1.56,.28,0x27b06a);
    // Buckets on a hook, for anyone without a toy.
    for(const [x,c] of [[-.86,coral],[-.69,sun]]){
      const k=q.at(x,1.44,.2);
      k.cyl(gloss(c),0,0,0,.062,.085,.16,20,1,true);k.cyl(gloss(c),0,-.078,0,.062,.062,.008,20);
      k.ring(gloss(cream),0,.08,0,.085,.008,false,22);
      k.path(steel,[[-.085,.08,0],[-.06,.17,.02],[0,.2,.05],[.06,.17,.02],[.085,.08,0]],.005,14,6);
    }
    awning(q,teal,cream,{w:1.16,back:.46,front:-.78,top:2.6,low:2.26});
    garland(q,-1.12,1.12,2.3,-.82,9,[0xffd27a,0x7fe9ff]);
    drop(q,0,2.72,.02,.52);
    for(const s of sides)q.rod(brass,[s*.12,2.72,.04],[s*.3,2.52,.1],.012,.012,8);
    signs.add(q.at(0,0,0,PI),label['Free water'],1.5,.1875,0,2.03,.27);
    signs.add(q.at(0,0,0,PI),label['Fill it up'],.8,.1,.12,1.62,-.28);
    q.light(0,2.1,-.3,0xffd9a0,.52,.9);
    return {spouts,shade:[1.35,.95],basin:[0,.92,-.12]};
  },
  // A cast-iron hand pump that lifts sea water into a pail.
  pump(q,signs){
    const iron=gloss(0x1f8fb5),trim=gloss(sun);
    q.box(board,0,.03,0,.78,.06,.78);
    for(const s of sides)for(const e of sides)q.cyl(dark,s*.33,.066,e*.33,.018,.018,.02,8);
    const k=q.at(0,.06,.08);
    k.lathe(iron,[[.19,0],[.19,.03],[.12,.06],[.085,.12],[.08,.5],[.1,.54],[.1,.58],[.085,.6],[.085,.98],[.12,1.02],[.135,1.06],[.135,1.12],[.1,1.16],[.07,1.24],[.055,1.26],[.01,1.27]],32);
    for(const y of [.57,1.08])k.ring(trim,0,y,0,y>1?.137:.103,.012,false,30);
    for(let i=0;i<6;i++){const a=i*TAU/6;k.cyl(dark,.15*cos(a),.045,.15*sin(a),.014,.014,.03,6)}
    // Spout with a drip lip and a pail hook.
    k.path(iron,[[0,.86,-.06],[0,.87,-.2],[0,.85,-.3],[0,.77,-.35]],.044,18,14);
    k.rod(iron,[0,.79,-.345],[0,.735,-.362],.052,.048,16);
    k.rod(trim,[0,.9,-.24],[0,.94,-.27],.012,.008,8);
    // The rising main dives between the planks into the sea.
    k.rod(dark,[0,0,0],[0,-.55,0],.05,.05,12);
    k.box(iron,0,1.3,.05,.05,.16,.09);k.rod(brass,[-.05,1.34,.06],[.05,1.34,.06],.016,.016,10);
    const pail=q.at(0,.06,-.27);
    pail.cyl(alloy(0x9fb0b8),0,.14,0,.12,.165,.28,26,1,true);pail.ring(alloy(0x9fb0b8),0,.28,0,.166,.01,false,28);
    pail.cyl(alloy(0x9fb0b8),0,.006,0,.12,.12,.012,24);pail.cyl(water,0,.2,0,.142,.142,.005,24);
    pail.path(steel,[[-.165,.27,0],[-.17,.18,.09],[0,.11,.175],[.17,.18,.09],[.165,.27,0]],.006,20,6);
    q.path(timber(0xc9b183),[[.3,.09,.26],[.36,.1,.1],[.24,.1,.02],[.16,.1,.18],[.3,.12,.3],[.36,.12,.16],[.27,.13,.08]],.022,44,7);
    // Sign and lifebelt on a tarred post.
    q.rod(board,[.32,0,.33],[.32,1.86,.33],.055,.045,10);
    q.ring(gloss(0xf6f1e6),.32,1.12,.25,.17,.045,true,34,TAU,10);
    for(let i=0;i<4;i++)q.at(.32,1.12,.25,0,i*PI/2+.4).ring(gloss(coral),0,0,0,.17,.0475,true,8,.55,10);
    signs.add(q.at(.02,1.62,.27,PI),label['Sea water'],.82,.1025);
    q.box(board,.02,1.62,.285,.86,.135,.025);
    q.bulb(.32,1.92,.33,0xffd27a,.045,.22,.6,2);q.cyl(dark,.32,1.875,.33,.05,.03,.04,12);
    q.light(.3,1.8,.1,0xffd9a0,.34,.7);
    return {spouts:[[0,.8,-.282,0,.26,-.27]],shade:[.46,.46],
      handle:{at:[0,1.4,.14],from:.62,to:-.34},pail:[0,.26,-.27]};
  },
  // Outdoor shower with a slatted deck and dry towels.
  shower(q,signs){
    for(let i=0;i<9;i++)q.box(i%3?plank:bleached,0,.05,-.62+i*.145,1.3,.045,.128);
    for(const x of [-.55,.55])q.box(board,x,.018,-.04,.07,.036,1.2);
    q.box(plank,0,1.24,.55,.36,2.44,.07);q.box(bleached,0,1.24,.508,.27,2.36,.02);
    for(const y of [.2,1.24,2.3])for(const s of sides)q.rod(brass,[s*.15,y,.5],[s*.15,y,.49],.014,.014,8);
    q.path(steel,[[0,.24,.47],[0,1.9,.47],[0,2.3,.45],[0,2.47,.3],[0,2.48,.05]],.021,44,12);
    q.rod(steel,[0,2.48,.05],[0,2.4,.03],.02,.02,12);
    q.cyl(steel,0,2.375,.03,.17,.05,.05,34);q.cyl(dark,0,2.348,.03,.16,.16,.006,34);
    for(let r=0;r<3;r++)for(let i=0;i<6+r*5;i++){const a=i*TAU/(6+r*5);q.cyl(steel,cos(a)*(.045+r*.045),2.343,.03+sin(a)*(.045+r*.045),.006,.005,.008,6)}
    q.rod(brass,[0,1.12,.47],[0,1.12,.4],.045,.045,18);q.at(0,1.12,.39,0,.5).box(gloss(0xf6f1e6),0,0,0,.17,.028,.022);
    // Foot rinse near the ground.
    const foot=tap(q,-.1,.52,.49,.13,0x2a7fff);
    // Rail with towels in festival stripes.
    for(const s of sides)q.rod(board,[.62+s*.36,.04,.5],[.62+s*.36,1.18,.5],.028,.024,10);
    q.rod(bleached,[.2,1.16,.5],[1.04,1.16,.5],.022,.022,10);
    for(const [x,a,c] of [[.44,coral,cream],[.82,teal,cream]])for(const s of sides)for(let i=0;i<7;i++)
      q.patch(matte(i%2?a:c),2,8,(u,v)=>[x-.15+.3*(i+u)/7,1.182-.66*v*(s>0?1:.8),.5+s*(.026+.03*v+.012*sin(v*4+i+x*9))],s<0);
    signs.add(q.at(0,2.02,.49,PI),label['Rinse off'],.78,.0975);
    q.box(board,0,2.02,.51,.82,.13,.02);
    q.bulb(.26,2.5,.55,0xffd27a,.04,.2,.55,2);
    q.light(.1,2.3,.2,0xffd9a0,.32,.7);
    return {spouts:[[...foot,-.1,.07,.29]],shade:[.8,.75],rain:[0,2.33,.03,.15]};
  },
  // Four legs, a stave tank and a fat red valve. Seen from far away.
  tower(q,signs){
    const h=3.5;
    for(const sx of sides)for(const sz of sides){
      q.rod(gloss(coral),[sx*1.02,0,sz*1.02],[sx*.76,h,sz*.76],.075,.065,12);
      q.cyl(matte(0xb7b2a6),sx*1.03,.06,sz*1.03,.19,.16,.12,20);
      q.cyl(steel,sx*1.02,.13,sz*1.02,.11,.11,.02,16);
    }
    const leg=y=>mix(1.02,.76,y/h);
    for(const [y0,y1] of [[.3,1.8],[1.8,3.3]])for(let i=0;i<4;i++){
      const a=i*PI/2,p=(s,y)=>{const r=leg(y),x=s*r,z=-r;return [x*cos(a)+z*sin(a),y,-x*sin(a)+z*cos(a)]};
      q.rod(steel,p(-1,y0),p(1,y1),.019,.019,8);q.rod(steel,p(1,y0),p(-1,y1),.019,.019,8);
      q.rod(gloss(coral),p(-1,y1),p(1,y1),.034,.034,10);
    }
    // Deck, tank of bent staves and a shingled cone.
    q.cyl(board,0,h+.04,0,1.22,1.22,.09,40);q.ring(brass,0,h+.08,0,1.22,.022,false,48);
    for(let i=0;i<40;i++){
      const a=i*TAU/40;
      q.at(0,0,0,a).patch(i%3?timber(0xb57f4d):timber(0x9b6a40),2,6,(u,v)=>{
        const r=1.06+.05*sin(PI*v),d=(u-.5)*TAU/40;
        return [r*sin(d)*.985,h+.09+1.62*v,-r*cos(d)-.004*sin(PI*u)];
      });
    }
    for(const y of [.24,.64,1.06,1.46])q.ring(steel,0,h+.09+y,0,1.075+.05*sin(PI*y/1.62),.018,false,56);
    for(let j=0;j<7;j++)q.cyl(j%2?gloss(teal):gloss(0x16a5b5),0,h+1.77+j*.115,0,1.26-j*.175,1.26-(j+1)*.175+.03,.125,40);
    q.cyl(brass,0,h+2.6,0,.05,.02,.18,14);
    drop(q,0,h+2.68,0,.4);
    // Ladder on one side, a fat pipe and a filling arm in front.
    for(const s of sides)q.rod(steel,[1.16,.1,s*.2],[1.12,h+1.6,s*.2],.018,.018,8);
    for(let i=0;i<17;i++)q.rod(steel,[1.158-i*.0023,.35+i*.29,-.2],[1.158-i*.0023,.35+i*.29,.2],.012,.012,6);
    q.rod(gloss(teal),[0,h,0],[0,1.5,0],.13,.13,22);
    for(const y of [1.62,2.5,3.36]){q.ring(brass,0,y,0,.135,.022,false,26);for(let i=0;i<6;i++)q.cyl(dark,.165*cos(i*TAU/6),y,.165*sin(i*TAU/6),.015,.015,.05,6)}
    q.path(gloss(teal),[[0,1.56,0],[0,1.3,-.06],[0,1.24,-.4],[0,1.24,-.9]],.095,28,16);
    q.rod(brass,[0,1.24,-.86],[0,1.24,-.98],.12,.12,22);
    q.path(rubber,[[0,1.24,-.96],[0,1.22,-1.14],[0,1.08,-1.26],[0,.98,-1.27]],.062,18,12);
    q.rod(brass,[0,1.02,-1.27],[0,.9,-1.27],.07,.055,18);
    const wheel=q.at(0,1.52,-.62,0,0,PI/2);
    wheel.ring(gloss(0xd8281e),0,0,0,.18,.024,true,30,TAU,8);for(let i=0;i<4;i++)wheel.at(0,0,0,0,i*PI/4).box(gloss(0xd8281e),0,0,0,.024,.34,.02);
    q.rod(brass,[0,1.3,-.62],[0,1.54,-.62],.026,.022,12);
    // Two stiff legs under the arm and a drain.
    q.rod(steel,[-.2,0,-.86],[0,1.2,-.88],.02,.02,8);q.rod(steel,[.2,0,-.86],[0,1.2,-.88],.02,.02,8);
    q.cyl(dark,0,.012,-1.27,.28,.28,.024,32);for(let i=0;i<7;i++)q.box(steel,-.21+i*.07,.026,-1.27,.018,.008,.44-.06*Math.abs(i-3));
    for(let i=0;i<4;i++)signs.add(q.at(0,h+.92,0,i*PI/2).at(0,0,1.135),label['Splash tower'],1.7,.2125);
    for(let i=0;i<20;i++){const a=i*TAU/20;q.bulb(1.25*cos(a),h+.02,1.25*sin(a),i%2?0xffd27a:0x7fe9ff,.034,.14,.5,2)}
    q.light(0,h-.3,0,0xffe0ae,.9,1.1);q.light(0,1.9,-1.2,0xbfeaff,.45,.8);
    return {spouts:[[0,.9,-1.27,0,.03,-1.27]],shade:[1.4,1.4]};
  },
  // Half a barrel of water in each corner of the Splash Zone.
  tub(q,signs,{side=0}={}){
    const crew=side?coral:0x2277dd;
    for(let i=0;i<24;i++){
      const a=i*TAU/24;
      q.at(0,0,0,a).patch(i%2?timber(0xa87447):timber(0x94643c),2,5,(u,v)=>{const r=.5+.09*v,d=(u-.5)*TAU/24;return [r*sin(d),.02+.62*v,-r*cos(d)]});
      q.at(0,0,0,a).patch(board,2,3,(u,v)=>{const r=.55+.02*v,d=(u-.5)*TAU/24;return [r*sin(d),.64-.2*v,-r*cos(d)]},true);
    }
    for(const y of [.14,.44])q.ring(steel,0,y,0,.525+.09*y/.62,.016,false,44);
    q.ring(gloss(crew),0,.64,0,.583,.026,false,48,TAU,8);
    q.cyl(water,0,.52,0,.555,.555,.006,40);
    for(let i=0;i<5;i++)q.orb(gloss([0xff4a57,0xffc52e,0x3aa3ff,0x59d86b,0xff7ac4][i]),.33*cos(i*2.2),.545,.33*sin(i*2.2),.075,.07,.075,14);
    const foot=tap(q,-.1,1,.62,.3,crew);
    q.rod(steel,[-.1,0,.62],[-.1,1.04,.62],.028,.028,12);
    q.rod(gloss(crew),[.42,0,.62],[.42,2.35,.62],.032,.026,12);
    q.patch(matte(crew),8,5,(u,v)=>[.42+.62*u,2.3-.42*v,.62+.05*sin(u*7)*u]);q.patch(matte(crew),8,5,(u,v)=>[.42+.62*u,2.3-.42*v,.626+.05*sin(u*7)*u],true);
    signs.add(q.at(0,1.32,.6,PI),label[side?'Coral crew':'Blue crew'],.84,.105);q.box(board,0,1.32,.615,.88,.14,.02);
    q.rod(board,[-.36,0,.63],[-.36,1.38,.63],.026,.026,8);
    return {spouts:[[...foot,-.1,.53,.27]],shade:[.7,.7]};
  },
  // Marks a pool that was here already.
  post(q,signs){
    q.lathe(gloss(teal),[[.13,0],[.13,.04],[.07,.08],[.055,.14],[.05,.84],[.07,.88],[.07,.92],[.01,.94]],24);
    q.ring(brass,0,.86,0,.062,.01,false,22);
    const k=q.at(0,1.14,0);
    k.rod(gloss(cream),[0,0,-.018],[0,0,.018],.23,.23,40);k.ring(brass,0,0,0,.232,.02,true,44);
    for(const s of sides){
      const points=Array.from({length:22},(_,i)=>{const a=i*TAU/22,c=cos(a);return [.105*sin(a)*(c>0?1-.75*c:1),.115*c+(c>0?.055*c:0)-.02]});
      k.at(0,0,s*.019,s>0?0:PI).poly(gloss(0x1fa6d8),points,0,.008,.002);
      signs.add(k.at(0,-.29,s*.02,s>0?0:PI),label['Dip here'],.46,.0575);
    }
    q.box(gloss(teal),0,.85,0,.5,.085,.03);
    return {spouts:[],shade:[.22,.22]};
  },
  // The stall that sells the toys. The goods lie on the counter.
  shack(q,signs){
    const w=2.45;
    for(let i=0;i<10;i++)q.box(i%2?plank:bleached,0,.04,-.98+i*.215,2*w+.24,.05,.2);
    for(const s of sides){
      for(const z of [-.78,.92]){q.rod(gloss(0xf0721d),[s*w,.04,z],[s*w,z>0?2.86:2.52,z],.056,.05,14);q.cyl(brass,s*w,.1,z,.08,.066,.1,16)}
      q.box(board,s*w,.62,.07,.05,1.1,1.6);
      for(let i=0;i<6;i++)q.box(i%2?gloss(cream):gloss(0xf0721d),s*(w+.03),.62,-.64+i*.284,.018,1.08,.272);
    }
    // Back wall with a pegboard, shelves and spare nozzles.
    q.box(gloss(0x174a63),0,1.42,.94,2*w,2.7,.05);
    for(let j=0;j<11;j++)for(let i=0;i<34;i++)q.box(matte(0x0d2c3d),-2.31+i*.14,1.32+j*.13,.912,.022,.022,.006);
    for(const y of [1.14])q.box(plank,0,y,.78,2*w-.1,.04,.3);
    for(let i=0;i<13;i++){
      const x=-2.2+i*.366,c=[coral,sun,teal,0x8f5bd6,0x59c86b][i%5];
      if(i%3===0){q.at(x,1.16,.78).lathe(crystal(c,.2),[[.01,0],[.085,.005],[.095,.05],[.095,.26],[.06,.32],[.04,.33],[.04,.38],[.01,.385]],24)}
      else if(i%3===1)for(let k=0;k<3;k++)q.orb(gloss([0xff4a57,0xffc52e,0x3aa3ff][k]),x-.07+k*.07,1.2,.76+.03*(k%2),.042,.042,.042,12);
      else{q.box(gloss(c),x,1.26,.8,.2,.2,.14);q.box(gloss(cream),x,1.28,.727,.13,.08,.004)}
    }
    // Counter: planks, a brass foot rail and rubber mats to lay toys on.
    for(let i=0;i<4;i++)q.box(plank,0,.94+(i?0:.001),-.86+i*.125,2*w+.1,.05,.12);
    q.box(gloss(0xf0721d),0,.48,-.72,2*w-.1,.9,.04);
    for(let i=0;i<16;i++)q.box(i%2?gloss(cream):gloss(0xf0721d),-2.26+i*.301,.48,-.745,.286,.86,.012);
    q.rod(brass,[-w+.1,.2,-.93],[w-.1,.2,-.93],.022,.022,12);
    for(let i=0;i<5;i++)q.rod(brass,[-w+.3+i*1.07,.2,-.93],[-w+.3+i*1.07,.24,-.74],.014,.014,8);
    for(let i=0;i<8;i++)q.box(rubber,-2.09+i*.597,.97,-.67,.5,.012,.36);
    // The upgrades: a valve, a bottle and a set of nozzles.
    const [tank,valve,nozzle]=[5,6,7].map(i=>q.at(-2.09+i*.597,.976,-.67));
    tank.lathe(crystal(0x37bfe6,.24),[[.01,0],[.1,.005],[.115,.04],[.115,.27],[.08,.33],[.045,.35],[.045,.39],[.01,.395]],28);
    tank.cyl(gloss(coral),0,.41,0,.055,.05,.05,20);for(const y of [.09,.2])tank.ring(steel,0,y,0,.117,.008,false,28);
    valve.rod(brass,[-.13,.1,0],[.13,.1,0],.045,.045,18);for(const s of sides)valve.rod(steel,[s*.13,.1,0],[s*.17,.1,0],.06,.06,6);
    valve.rod(brass,[0,.1,0],[0,.2,0],.022,.018,12);valve.ring(gloss(0xd8281e),0,.21,0,.075,.013,false,26);valve.box(gloss(0xd8281e),0,.21,0,.14,.016,.016);valve.box(gloss(0xd8281e),0,.21,0,.016,.016,.14);
    for(let i=0;i<3;i++)nozzle.at(-.13+i*.13,0,0).lathe(i===1?steel:brass,[[.045,0],[.05,.02],[.05,.06],[.03,.09],[.022,.16+i*.02],[.03,.18+i*.02],[.03,.2+i*.02],[.012,.205+i*.02]],20);
    awning(q,0xf0721d,cream,{w:w+.22,back:1,front:-1.12,top:2.86,low:2.4,stripes:17,drop:.2});
    garland(q,-w-.1,w+.1,2.44,-1.16,16,[0xffd27a,0xff9a5a,0x7fe9ff]);
    signs.add(q.at(0,0,0,PI),label['Soaker Shack'],2.3,.2875,0,3.06,.62);
    q.box(gloss(0xf0721d),0,3.06,-.585,2.4,.36,.05);for(const s of sides)q.rod(steel,[s*1.05,2.6,-.56],[s*1.05,2.95,-.57],.018,.018,8);
    signs.add(q.at(1.49,.74,0,PI),label.Upgrades,1.3,.1625,0,0,.757);
    signs.add(q.at(-.89,.74,0,PI),label['First splash is free'],1.9,.2375,0,0,.757);
    for(const x of [-1.6,0,1.6]){
      q.rod(rubber,[x,2.62,-.2],[x,2.32,-.2],.008,.008,6);q.cyl(gloss(teal),x,2.28,-.2,.13,.035,.12,22,1,true);
      q.bulb(x,2.235,-.2,0xffdca0,.045,.26,.6);q.light(x,2.1,-.3,0xffd9a0,.48,1.2);
    }
    return {spouts:[],shade:[2.9,1.35],
      goods:Array.from({length:8},(_,i)=>[-2.09+i*.597,.985,-.67]),keeper:[.35,.3]};
  },
  // Three glowing columns of special water.
  bar(q,signs){
    const w=1.5;
    for(let i=0;i<8;i++)q.box(i%2?bleached:plank,0,.04,-.86+i*.22,2*w+.3,.05,.205);
    for(const s of sides){
      q.path(gloss(0x7a3bc4),[[s*w,.04,.78],[s*w,2.1,.78],[s*w,2.72,.42],[s*w,2.66,-.4],[s*w,2.3,-.86]],.05,40,12);
      q.rod(gloss(0x7a3bc4),[s*w,.04,-.62],[s*w,1,-.62],.05,.05,12);
      q.box(gloss(0x4b2488),s*w,.56,.08,.05,.9,1.36);
    }
    // A curved front in ribbed purple with a pale worktop.
    q.patch(gloss(0x7a3bc4),64,4,(u,v)=>{const x=mix(-w,w,u),k=.012*Math.abs(sin(u*PI*32));return [x,.08+.86*v,-.64-.16*sin(PI*u)-k]});
    const top=[];for(let i=0;i<=24;i++)top.push([mix(-w-.06,w+.06,i/24),.72+.17*sin(PI*i/24)]);
    q.at(0,.94,0,0,0,-PI/2).poly(gloss(0xf6ecff),[...top,[w+.06,.32],[-w-.06,.32]],0,.05,.008);
    q.box(gloss(0x34206b),0,1.3,.8,2*w,2.5,.05);
    // Columns of water with rising bubbles, a tap on each.
    const fills=[['Glow water',0x2dffb4,.95],['Foam party',0xf3f0ff,.55],['Super fizz',0xff6fae,.75]],spouts=[];
    fills.forEach(([name,c,g],i)=>{
      const x=(i-1)*.92,k=q.at(x,.99,-.5);
      k.lathe(steel,[[.2,0],[.2,.05],[.165,.08],[.165,.12]],30);
      k.lathe(crystal(c,g),[[.15,.12],[.152,.2],[.152,1],[.15,1.06]],36);
      for(let n=0;n<14;n++)k.orb(lit(c,.9,n),.1*sin(n*2.4),.18+n*.06,-.1*cos(n*2.4)-.045,.013+.007*(n%3),.013+.007*(n%3),.013,8);
      k.lathe(steel,[[.165,1.04],[.165,1.09],[.19,1.12],[.12,1.19],[.05,1.24],[.01,1.245]],30);
      k.ring(brass,0,.13,0,.168,.012,false,30);k.ring(brass,0,1.05,0,.168,.012,false,30);
      const p=tap(q,x,1.16,-.62,.12,[0x18c98a,0xf6f6ff,0xff5c9c][i]);
      spouts.push([...p,x,1,-.79]);
      signs.add(q.at(x,.64,-.8-.03*(i===1?1:0),PI),label[name],.8,.1,0,0,.03);
      q.light(x,1.6,-.7,c,.36,.9);k.flare(0,.6,-.1,c,.3,.35,2);
    });
    for(let i=0;i<9;i++)q.at(-1.2+i*.3,1.62,.66).lathe(crystal([0x2dffb4,0xd9c8ff,0xff8fc0][i%3],.3),[[.01,0],[.05,.004],[.06,.03],[.06,.17],[.025,.22],[.02,.26],[.026,.27]],18);
    q.box(gloss(0xf6ecff),0,1.6,.66,2.8,.03,.2);
    // Quilted canopy between the arches.
    for(const side of [0,1])for(let i=0;i<9;i++)q.patch(matte(i%2?0x7a3bc4:0xf3e6ff),3,12,(u,v)=>{
      const a=mix(0,1,v),x=mix(-w-.05,w+.05,(i+u)/9);
      const pts=[[2.1,.8],[2.68,.52],[2.78,-.06],[2.62,-.56],[2.3,-.92]],f=a*4,n=Math.min(3,Math.floor(f)),t=f-n;
      const s=t*t*(3-2*t);
      return [x,mix(pts[n][0],pts[n+1][0],s)+.04+(side?-.014:0)+.02*sin(PI*u),mix(pts[n][1],pts[n+1][1],t)];
    },!side);
    garland(q,-w,w,2.34,-.95,11,[0x2dffb4,0xffffff,0xff7ab8]);
    signs.add(q.at(0,0,0,PI),label['Fizz Bar'],1.6,.2,0,2.96,.42);q.box(gloss(0x4b2488),0,2.96,-.39,1.68,.26,.05);
    for(const s of sides)q.rod(steel,[s*.7,2.66,-.36],[s*.7,2.9,-.38],.016,.016,8);
    return {spouts,shade:[1.9,1.15],keeper:[.46,.36]};
  }
};
// The moving handle of a pier pump, around its hinge.
function lever(b){
  const q=b.root.scale(1/8),iron=gloss(0x1f8fb5);
  q.path(iron,[[0,0,-.12],[0,.02,0],[0,.03,.16],[0,-.05,.4],[0,-.2,.56]],.02,28,10);
  q.rod(gloss(coral),[0,-.16,.52],[0,-.3,.64],.03,.028,14);
  q.rod(dark,[-.04,0,0],[.04,0,0],.02,.02,10);q.rod(steel,[0,0,-.11],[0,-.22,-.12],.012,.012,8);
}

let atlas=null,pumpArm=null;
function signage(world){return atlas??=signs(world.U,labels)}
// Build one prop for the world. Everything is static except the handle.
export function build(world,kind,x,y,z,yaw,options){
  const batch=new Batch(kind==='tower'||kind==='shack'?30000:14000),group=new T.Group();
  const q=batch.root.at(x,y,z,yaw).scale(1/8),atlas=signage(world),flat=new Boards(atlas);
  const info=kinds[kind](q,flat,options);
  batch.finish();
  light(world,batch);
  const mesh=new T.Mesh(batch.geometry,world.material);
  mesh.matrixAutoUpdate=false;
  group.add(mesh);
  if(flat.p.length){
    const m=new T.Mesh(flat.finish(),atlas.material);
    m.matrixAutoUpdate=false;
    group.add(m);
  }
  if(batch.flashes.length)group.add(glints(batch.flashes,world.U));
  const shade=contactShade(info.shade[0]/8,info.shade[1]/8,.5);
  shade.position.set(x,y+.0022,z);shade.rotation.y=yaw;
  group.add(shade);
  const at=([a,b,c])=>q.point(a,b,c);
  const placed={group,kind,dock:at(facts[kind].dock),spouts:info.spouts.map(s=>[...at(s),...at(s.slice(3))]),
    goods:info.goods?.map(at)??null,keeper:info.keeper?at([info.keeper[0],0,info.keeper[1]]):null,
    rain:info.rain?[...at(info.rain),info.rain[3]/8]:null,basin:info.basin?at(info.basin):info.pail?at(info.pail):null};
  if(info.handle){
    pumpArm??=(()=>{const b=new Batch(2048);lever(b);b.finish();return b})();
    const b={geometry:pumpArm.geometry.clone(),count:pumpArm.geometry.attributes.position.count};
    const c=world.lights.at(x,y+.15,z),fill=new Uint8Array(b.count*3);
    for(let i=0;i<fill.length;i++)fill[i]=Math.min(255,(c[i%3]+.35)*118);
    b.geometry.setAttribute('spill',new T.BufferAttribute(fill,3,true));
    b.geometry.setAttribute('access',new T.BufferAttribute(new Uint8Array(b.count*2).fill(255),2,true));
    b.geometry.setAttribute('transfer',new T.BufferAttribute(new Uint8Array(b.count*4),4,true));
    const arm=placed.arm=new T.Mesh(b.geometry,world.material);
    arm.position.set(...at(info.handle.at));arm.rotation.order='YXZ';arm.rotation.y=yaw;arm.rotation.x=info.handle.to;
    placed.swing=info.handle;
    group.add(arm);
  }
  return placed;
}
// Lamps of the festival plus the lamps on the prop itself.
function light(world,batch){
  world.lights.illuminate(batch);
  if(!batch.lights.length)return;
  const a=batch.geometry.attributes.spill.array;
  lightField(batch.lights).illuminate(batch);
  const b=batch.geometry.attributes.spill.array;
  for(let i=0;i<b.length;i++)b[i]=Math.min(255,Math.hypot(a[i],b[i]));
}
// Marks solid things on the walk mesh and takes them off again.
export class Stamps{
  constructor(field){this.field=field;this.kept=new Map()}
  add(x,z,yaw,[hw,hd,h,ox,oz]){
    const c=cos(yaw),s=sin(yaw),{grid}=this.field,u=1/8,step=1/96;
    const X=x+(ox*c+oz*s)*u,Z=z+(-ox*s+oz*c)*u,w=hw*u,d=hd*u,r=Math.hypot(w,d)+.02;
    for(let k=-r;k<=r;k+=step)for(let i=-r;i<=r;i+=step){
      const a=i*c-k*s,b=i*s+k*c;
      if(Math.abs(a)>w||Math.abs(b)>d)continue;
      const n=index(X+i,Z+k),v=grid[n];
      if(!v||this.kept.has(n))continue;
      this.kept.set(n,v);
      const tall=Math.min(7,Math.max((v>>11)&7,Math.round(h*u*8+.2)));
      grid[n]=v&~(7<<11)|1024|tall<<11;
    }
  }
  lift(){
    for(const [n,v] of this.kept)this.field.grid[n]=v;
    this.kept.clear();
  }
}
