// Models for jobs, mini-games, collectibles and shops. Everything here is
// drawn in metres around the point where it touches the ground, facing +z,
// and scaled to the island (8 m per unit) by model(). Geometry is built
// once, the first time something needs it, and shared by every copy.
import {T,Batch,PI,TAU,sides,sin,cos,clamp,random,paint,lit,alloy,timber,crystal,tint,gold,brass,black} from './model.js';
import {lightField,glints} from './lighting.js';
import {shadowLayer} from './sunlight.js';

export const metre=.125;
// Half the span between the hands, height of grip, and how far the
// palms turn up to support the underside. Zero span frees the left arm.
export const grips={
  cable:[.14,.22,.17],amp:[.25,.135,.34],bag:[.19,.18,.23],drum:[.19,.167,.27],
  speaker:[.32,.717,.12],projector:[.18,.143,.31],crate:[.38,.33,.23],
  bowl:[.104,.059,.79],flowers:[.12,.126,.26],flyers:[.065,.015,1],
  hat:[.153,.01,.94],record:[.177,.142,.13],garland:[.122,.117,.24],
  recorder:[0,.084,0],phone:[0,.02,.78],gem:[0,.021,1],umbrella:[0,.05,.5],
  cartridge:[0,.09,0],duck:[0,-.147,0],star:[0,-.138,0],lever:[0,.076,0],
  flag:[0,.453,0],generator:[.235,1.07,0]
};

const white=0xf6f1e4,ink=0x191a28,navy=0x18304a,teal=0x13857f,coral=0xe85c4a,sun=0xffb52e,
  plum=0x6a2f6e,leaf=0x2f7d4b,sky=0x3ea7d8,rubber=0x1b1b20;
const steel=alloy(0xaeb7bf),dark=alloy(0x3b4048),chrome=alloy(0xd6dde2);
const gloss=c=>paint(c,27);
const oak=timber(0x8d5a34),pale=timber(0xc79a63),deck=timber(0x9c6b42);

// A box with softened edges: a core and four chamfer strips on each side.
function slab(p,c,x,y,z,w,h,d,r=.02){
  p.box(c,x,y,z,w,h-2*r,d-2*r);
  p.box(c,x,y,z,w-2*r,h,d-2*r);
  p.box(c,x,y,z,w-2*r,h-2*r,d);
}
const post=(p,c,x,z,h,r=.03,y=0)=>p.cyl(c,x,y+h/2,z,r,r,h,10);
function wheel(p,x,y,z,r,w=.05){
  const q=p.at(x,y,z,0,PI/2);
  q.cyl(rubber,0,0,0,r,r,w,20);
  q.cyl(steel,0,0,0,r*.62,r*.62,w*1.08,14);
  q.cyl(dark,0,0,0,r*.16,r*.16,w*1.3,10);
}
function bulbs(p,a,b,n,colors,r=.035){
  for(let i=0;i<n;i++){
    const f=n>1?i/(n-1):.5;
    p.rock(lit(colors[i%colors.length],2.1,i%2?2:1),a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,a[2]+(b[2]-a[2])*f,r);
  }
}
// Scalloped canvas awning between two heights, in alternating stripes.
function awning(p,w,y0,z0,y1,z1,colors,n=10){
  for(let i=0;i<n;i++){
    const a=-w/2+w*i/n,b=a+w/n,c=colors[i%colors.length];
    p.patch(c,3,3,(u,v)=>[a+(b-a)*u,y0+(y1-y0)*v+.03*sin(PI*v),z0+(z1-z0)*v,.86+.14*sin(PI*u)]);
    p.patch(c,6,1,(u,v)=>[a+(b-a)*u,y1-v*(.1+.05*sin(PI*u)),z1+.004]);
  }
}
function canopy(p,w,d,h,colors){
  for(const s of sides)for(const t of sides)post(p,pale,s*w/2,t*d/2,h,.035);
  awning(p,w+.24,h+.42,0,h,d/2+.16,colors);
  awning(p.at(0,0,0,PI),w+.24,h+.42,0,h,d/2+.16,colors);
  for(const s of sides)p.poly(colors[0],[[-d/2-.14,h],[d/2+.14,h],[0,h+.42]].map(([a,b])=>[a,b]),0,0);
  p.rod(brass,[-w/2-.16,h+.43,0],[w/2+.16,h+.43,0],.02);
}

export const rampSize={length:4.4,width:2.2,height:1.05};

const templates={
  // ---- things to pick up -------------------------------------------------
  token(p){
    // A sun-faced festival token, embossed on both sides.
    const q=p.at(0,0,0,0,0,PI/2);
    q.cyl(gold,0,0,0,.15,.15,.03,32);
    q.ring(alloy(0xffd98a,.3),0,.014,0,.142,.011,false,32);
    q.ring(alloy(0xffd98a,.3),0,-.014,0,.142,.011,false,32);
    for(const s of sides){
      q.cyl(lit(0xffcf63,1.5,2),0,s*.018,0,.058,.05,.012,18);
      for(let i=0;i<12;i++){
        const r=q.at(0,s*.017,0,i*TAU/12);
        r.box(lit(0xffb52e,1.1,2),0,0,.085,i%2?.012:.02,.008,i%2?.026:.04);
      }
    }
    p.flare(0,0,0,0xffc04c,.9,.75,2);
  },
  record(p){
    // The sleeve leans behind a slipped-out disc.
    const q=p.at(0,.17,0,0,0,-.16);
    q.box(0xefe3c8,-.03,0,-.012,.31,.31,.008);
    q.box(coral,-.03,0,-.006,.29,.29,.004);
    for(let i=0;i<5;i++)q.box(i%2?sun:0xf6d7a8,-.03,-.1+i*.05,-.0035,.29,.022,.002);
    const disc=q.at(.075,0,.004,0,0,PI/2);
    disc.cyl(gloss(0x121216),0,0,0,.15,.15,.004,36);
    for(const r of [.14,.12,.1,.08])disc.ring(gloss(0x26262c),0,.002,0,r,.0014,false,36,TAU,3);
    disc.cyl(sun,0,0,0,.05,.05,.006,20);
    disc.cyl(ink,0,0,0,.006,.006,.008,8);
    p.flare(0,.17,.05,0x7ee8ff,.6,.55,2);
  },
  crate(p){
    // A touring flight case with ball corners, latches and casters.
    const w=.76,h=.52,d=.52,y=.36;
    p.box(0x22242c,0,y,0,w,h,d);
    for(const sx of sides)for(const sz of sides){
      p.box(chrome,sx*w/2,y,sz*d/2,.024,h,.024);
      wheel(p,sx*(w/2-.09),.05,sz*(d/2-.09),.05,.035);
      p.box(steel,sx*(w/2-.09),.098,sz*(d/2-.09),.09,.012,.09);
      for(const sy of sides)p.orb(chrome,sx*w/2,y+sy*h/2,sz*d/2,.03);
    }
    for(const sy of sides)for(const s of sides){
      p.box(chrome,0,y+sy*h/2,s*d/2,w,.024,.024);
      p.box(chrome,s*w/2,y+sy*h/2,0,.024,.024,d);
    }
    p.box(chrome,0,y+.13,0,w+.006,.018,d+.006);
    for(const s of sides){
      p.box(dark,s*.2,y+.12,d/2+.008,.09,.1,.014);
      p.box(chrome,s*.2,y+.12,d/2+.018,.03,.05,.01);
      p.box(dark,s*(w/2+.008),y-.03,0,.014,.1,.16);
      p.path(steel,[[s*(w/2+.014),y-.03,-.055],[s*(w/2+.045),y-.03,0],[s*(w/2+.014),y-.03,.055]],.009,8);
    }
    p.box(sun,.0,y-.1,d/2+.003,.26,.12,.004);
    p.box(ink,.0,y-.1,d/2+.006,.2,.02,.002);
    p.box(ink,.0,y-.135,d/2+.006,.14,.012,.002);
  },
  drum(p){
    // Dre's snare: lacquered shell, two hoops and ten lugs.
    const y=.17;
    p.cyl(gloss(0xb42a36),0,y,0,.18,.18,.16,32);
    for(const s of sides){
      p.cyl(chrome,0,y+s*.078,0,.189,.189,.018,32);
      p.cyl(0xf4efe2,0,y+s*.084,0,.176,.176,.012,32);
    }
    for(let i=0;i<10;i++){
      const q=p.at(0,y,0,i*TAU/10);
      q.box(chrome,0,0,.187,.018,.07,.014);
      q.rod(chrome,[0,-.08,.192],[0,.08,.192],.004);
    }
    p.box(steel,0,y-.02,.2,.05,.09,.02);
    for(const s of sides)p.rod(pale,[s*.05,y+.1,-.16],[-s*.09,y+.105,.17],.008,.006);
  },
  cable(p){
    // A loose cable drum.
    for(const s of sides){
      const q=p.at(s*.13,.22,0,0,PI/2);
      q.cyl(0xd8472f,0,0,0,.22,.22,.022,28);
      q.cyl(dark,0,0,0,.05,.05,.03,14);
      q.cyl(chrome,0,0,0,.034,.034,.033,14);
      q.cyl(ink,0,0,0,.018,.018,.034,14);
      for(let i=0;i<8;i++){
        const a=PI*i/4;
        q.cyl(steel,.173*cos(a),0,.173*sin(a),.009,.009,.024,14);
        q.at(0,0,0,a).box(i%2?brass:sun,0,0,.216,.082,.023,.011);
      }
    }
    const q=p.at(0,.22,0,0,PI/2);
    q.cyl(dark,0,0,0,.08,.08,.26,16);
    for(let i=0;i<9;i++)q.ring(gloss(i===7?0xce862e:0x29272d),0,-.105+i*.026,0,.13+.012*(i%2),.015,false,24);
    // A webbing strap and clasp over the windings.
    p.box(0xdd662d,0,.376,0,.238,.011,.049);
    p.box(steel,-.033,.384,0,.038,.007,.06);
    p.box(ink,-.033,.389,0,.024,.004,.04);
    p.path(0x16161b,[[.06,.1,.13],[.1,.03,.3],[-.04,.016,.42],[-.18,.016,.33],[-.1,.016,.22]],.013,22);
    p.box(sun,-.02,.02,.42,.05,.035,.09);
  },
  bowl(p){
    // Noi's noodles, with a lid of steam.
    p.lathe(0xf3ead6,[[.0,.0],[.06,.0],[.065,.02],[.12,.075],[.135,.12],[.128,.12],[.112,.08],[0,.072]],26);
    p.lathe(teal,[[.121,.077],[.137,.118]],26);
    p.cyl(paint(0xc9752c,27),0,.097,0,.118,.118,.008,24);
    for(let i=0;i<12;i++)p.at(0,0,0,i*PI/6).box(coral,0,.119,.133,.024,.004,.009);
    for(let i=0;i<9;i++){
      const a=i*.49,x=.008*i-.045,z=.028*cos(i*2.12);
      const points=[];
      for(let k=0;k<=8;k++){
        const b=k*.61+a;
        points.push([x+.049*cos(b),.104+.004*sin(i+1.51*k),z+.052*sin(b)]);
      }
      p.path(i%2?0xf7d491:0xffdf98,points,.0036,16,5);
    }
    p.orb(0xf7f0e2,.04,.107,.03,.035,.016,.035,12);
    p.orb(lit(0xffa52a,.2),.04,.118,.03,.016,.01,.016,10);
    for(let i=0;i<12;i++){
      const a=i*2.4;
      p.at(.067*cos(a)-.011,.112,.061*sin(a),a).box(i%4?0x68a73c:coral,0,0,0,.012,.005,.005);
    }
    for(const s of sides)p.rod(oak,[.02*s+.03,.13,-.13],[.02*s-.02,.12,.17],.005,.004);
  },
  bag(p){
    // An insulated delivery box with straps.
    slab(p,0xe5572f,0,.2,0,.38,.36,.36,.025);
    p.box(0xf4e9d2,0,.2,.182,.3,.05,.004);
    p.box(ink,0,.31,.184,.36,.012,.006);
    p.box(lit(0xfff0c4,.5),0,.12,.183,.34,.018,.004);
    for(const s of sides)p.path(0x26262c,[[s*.1,.34,-.17],[s*.11,.3,-.23],[s*.11,.12,-.23],[s*.1,.05,-.17]],.018,10);
    p.path(0x26262c,[[-.08,.385,0],[0,.43,0],[.08,.385,0]],.012,8);
  },
  flowers(p){
    // A bucket of marigolds and lilac blossom.
    p.cyl(steel,0,.13,0,.1,.13,.26,22,1,true);
    p.cyl(dark,0,.02,0,.1,.1,.02,22);
    p.ring(chrome,0,.26,0,.13,.008,false,22);
    const rand=random(41);
    for(let i=0;i<26;i++){
      const a=i*2.4,r=.13*Math.sqrt(i/26),h=.36+rand(0,.1)-r*.3;
      const x=1.4*r*cos(a),z=1.4*r*sin(a);
      p.rod(leaf,[r*.5*cos(a),.22,r*.5*sin(a)],[x,h,z],.005);
      const c=[0xff9d1f,0xffc736,0xb78be0,0xf6f0e6][i%4];
      p.rock(c,x,h+.01,z,.036,.026,.036,1);
      p.rock(tint(c,.72),x,h+.022,z,.02,.014,.02,1);
    }
    for(let i=0;i<10;i++){
      const a=i*TAU/10;
      p.rock(leaf,.15*cos(a),.27+.02*(i%2),.15*sin(a),.045,.01,.022);
    }
  },
  garland(p){
    for(let i=0;i<22;i++){
      const a=i*TAU/22;
      p.rock([0xff9d1f,0xffc736,0xf6f0e6][i%3],.12*sin(a),.12+.12*cos(a),0,.026,.026,.026,1);
    }
    p.rock(0xb78be0,0,-.02,0,.035,.05,.035,1);
  },
  gem(p){
    p.rock(crystal(0xc7e6ff,.5),0,.09,0,.05,.075,.05);
    p.rock(lit(0x9ddcff,1.1,2),0,.09,0,.022,.036,.022);
    p.flare(0,.09,0,0xa8e4ff,.55,.8,2);
  },
  flyers(p){
    for(let i=0;i<8;i++)p.at(0,.006+i*.006,0,.06*sin(i*2.1)).box(i%2?0xf7eecf:0xf3dfb8,0,0,0,.15,.005,.21);
    const q=p.at(0,.056,0,.05);
    q.box(plum,0,0,0,.15,.004,.21);
    q.cyl(sun,0,.003,-.03,.04,.04,.003,16);
    for(let i=0;i<3;i++)q.box(0xf7eecf,0,.003,.03+i*.022,.1-.02*i,.003,.009);
  },
  parcel(p){
    slab(p,0xb78753,0,.13,0,.34,.24,.26,.012);
    p.box(0xd9bf92,0,.13,0,.05,.246,.266);
    p.box(white,.1,.18,.132,.09,.06,.003);
  },
  phone(p){
    const q=p.at(0,.02,0,.3,0,-1.3);
    slab(q,gloss(ink),0,0,0,.08,.16,.012,.004);
    q.box(lit(0x7fd3ff,1.2,2),0,0,.0065,.07,.145,.001);
    p.flare(0,.05,0,0x8fd8ff,.42,.7,2);
  },
  hat(p){
    // A woven sun hat with a ribbon.
    p.lathe(0xe6c98b,[[0,.1],[.05,.098],[.082,.075],[.09,.012],[.19,.002],[.195,.006],[.095,.02]],30);
    p.cyl(coral,0,.03,0,.093,.089,.026,28,1,true);
    p.at(0,.03,0,.8).poly(coral,[[-.01,0],[-.05,-.07],[-.02,-.065],[0,-.02],[.02,-.075],[.05,-.06],[.01,0]],.092,.004);
  },
  umbrella(p){
    const q=p.at(0,.05,0,.5,1.45);
    q.rod(oak,[0,-.36,0],[0,.34,0],.012);
    q.lathe(sky,[[.012,.34],[.05,.2],[.055,-.1],[.03,-.2],[.012,-.24]],12);
    q.path(oak,[[0,-.36,0],[0,-.42,0],[.04,-.45,0],[.08,-.42,0]],.013,10);
  },
  bear(p){
    // The mascot from the claw machine.
    p.orb(0xc98a4b,0,.1,0,.085,.1,.075,16);
    p.orb(0xc98a4b,0,.24,0,.07,.066,.064,16);
    p.orb(0xf0d3a4,0,.225,.05,.034,.026,.026,12);
    p.orb(ink,0,.236,.076,.011,.008,.008,8);
    for(const s of sides){
      p.orb(0xc98a4b,s*.055,.295,0,.027,.027,.018,10);
      p.orb(0xc98a4b,s*.085,.13,.03,.03,.058,.03,10);
      p.orb(0xc98a4b,s*.05,.03,.07,.036,.034,.055,10);
      p.orb(ink,s*.026,.255,.056,.008,.009,.006,8);
    }
    p.path(coral,[[-.06,.185,.03],[0,.175,.068],[.06,.185,.03]],.013,10);
  },
  projector(p){
    slab(p,gloss(0x2a2d36),0,.16,0,.36,.18,.42,.02);
    const q=p.at(.06,.17,.21,0,0,PI/2);
    q.cyl(dark,0,.05,0,.075,.075,.12,24);
    q.cyl(crystal(0xbfe4ff,.4),0,.108,0,.058,.058,.01,24);
    for(let i=0;i<6;i++)p.box(ink,-.1,.12+i*.017,.212,.1,.006,.004);
    p.path(dark,[[0,.25,-.12],[0,.31,-.08],[0,.31,.08],[0,.25,.12]],.014,12);
    for(const s of sides)p.cyl(rubber,s*.13,.035,.12,.025,.025,.07,10);
  },
  recorder(p){
    slab(p,gloss(0x32363d),0,.12,0,.09,.2,.04,.008);
    p.box(steel,0,.203,0,.088,.005,.039);
    p.box(ink,.026,.19,.021,.016,.011,.002);
    p.box(ink,0,.15,.021,.073,.05,.002);
    p.box(lit(0x9ff0c8,.86),0,.15,.023,.064,.039,.002);
    // Keep the three movable parts contiguous. By default the indicator
    // sits behind its bezel and the channels are at the noise floor.
    const display=p.batch.display={lamp:p.batch.count};
    p.box(lit(0xff4b34,2),.026,.19,.018,.014,.009,.003);
    display.left=p.batch.count;
    p.box(teal,-.026,.156,.024,.004,.007,.001);
    display.right=p.batch.count;
    p.box(teal,-.026,.144,.024,.004,.007,.001);
    display.end=p.batch.count;
    for(const s of sides)p.box(steel,s*.03,.105,.021,.014,.011,.003);
    p.at(0,.105,.022,0,0,PI/2).cyl(coral,0,0,0,.012,.012,.006,14);
    for(const s of sides){
      p.cyl(steel,s*.02,.235,0,.013,.013,.04,12);
      p.orb(dark,s*.02,.262,0,.018,.018,.018,12);
      for(let i=0;i<3;i++){
        const r=i===1?.019:.0174;
        p.cyl(steel,s*.02,.255+i*.007,0,r,r,.0026,12);
      }
    }
  },
  amp(p){
    slab(p,gloss(0x20222a),0,.17,0,.5,.3,.42,.012);
    p.box(steel,0,.17,.212,.48,.28,.008);
    for(let i=0;i<4;i++){
      const q=p.at(-.16+i*.107,.21,.218,0,0,PI/2);
      q.cyl(dark,0,.012,0,.028,.024,.03,18);
      q.box(white,0,.028,.012,.004,.002,.018);
    }
    for(let i=0;i<14;i++)p.box(ink,-.19+i*.029,.1,.217,.016,.05,.003);
    p.box(lit(0x5dffb0,1.4,1),.2,.27,.217,.016,.016,.004);
    for(const s of sides)p.path(chrome,[[s*.22,.09,.215],[s*.22,.1,.265],[s*.22,.24,.265],[s*.22,.25,.215]],.009,10);
  },
  // ---- toys and street things --------------------------------------------
  balloon(p){
    p.lathe(gloss(0xff5b7d),[[0,.62],[.06,.612],[.12,.57],[.145,.5],[.13,.42],[.08,.34],[.03,.29],[.012,.27],[.02,.255]],26);
    p.orb(paint(0xffffff,1),-.06,.55,.09,.016,.03,.008,8);
    p.path(white,[[0,.26,0],[.02,.17,.01],[-.015,.08,0],[0,0,0]],.003,14,4);
  },
  ball(p){
    p.light(.45,1.05,1.5,0xffedcb,3.6,1.7);
    p.light(-.45,-1.05,-1.5,0xffcd92,3.6,1.2);
    // A basketball with raised channels.
    p.orb(0xdd6a26,0,0,0,.12,.12,.12,24);
    p.ring(rubber,0,0,0,.1205,.003,true,40);
    p.ring(rubber,0,0,0,.1205,.003,false,40);
    for(const s of sides)p.at(0,0,0,0,0,0).ring(rubber,0,0,s*.052,.1085,.003,true,32);
  },
  baseball(p){
    p.light(.45,.55,.84,0xffedcb,2.4,1.2);
    p.light(-.45,-.55,-.84,0xffd7ae,2.4,.98);
    p.orb(0xf5efe2,0,0,0,.05,.05,.05,18);
    p.ring(coral,0,.022,0,.045,.002,false,24);
    p.ring(coral,0,-.022,0,.045,.002,false,24);
  },
  can(p){
    // These are separate moving pieces. Give them the same warm spill
    // as the counter under the front row of bulbs.
    p.light(0,.77,1.86,0xffcc93,3.9,2.8);
    p.cyl(alloy(0xe24b3d),0,.1,0,.06,.06,.17,22);
    p.cyl(chrome,0,.19,0,.058,.05,.014,22);
    p.cyl(chrome,0,.008,0,.05,.058,.014,22);
    p.cyl(white,0,.1,0,.0608,.0608,.05,22,1,true);
    p.cyl(sun,0,.1,0,.0612,.0612,.018,22,1,true);
  },
  cone(p){
    slab(p,rubber,0,.02,0,.36,.04,.36,.01);
    p.cyl(0xf2682a,0,.29,0,.14,.028,.52,20);
    p.cyl(paint(0xfaf6ea,1,.12),0,.3,0,.108,.077,.13,20,1,true);
  },
  flag(p){
    // A checkpoint pennant on a sprung pole.
    p.cyl(rubber,0,.05,0,.2,.16,.1,20);
    p.path(white,[[0,.05,0],[0,1.2,0],[.05,2.1,0],[.28,2.8,0]],.022,20);
    p.patch(0xffb52e,6,12,(u,v)=>{
      const y=.55+1.95*v,x=.02+.26*Math.max(0,(v-.45)/.55)**2;
      return [x+u*(.56-.2*v),y-.06*u,.03*sin(u*7+v*5),.9+.1*sin(u*9)];
    });
    p.bulb(.28,2.83,0,0xffd27a,.035,.9,.7,1);
  },
  arch(p){
    // Start and finish: a truss gantry with a chequered beam.
    for(const s of sides){
      const x=s*2.1;
      for(const a of sides)for(const b of sides)post(p,steel,x+a*.13,b*.13,3,.02);
      for(let i=0;i<9;i++)for(const b of sides)p.rod(steel,[x-.13,.1+i*.33,b*.13],[x+.13,.42+i*.33,b*.13],.01);
      slab(p,dark,x,.05,0,.6,.1,.6,.02);
      p.bulb(x,3.12,.1,0xffc864,.07,1.6,.9,1);
      p.light(x,2.4,.6,0xffc27a,3.6,1.1);
    }
    for(let i=0;i<22;i++)for(let j=0;j<4;j++)
      p.box((i+j)%2?gloss(0xf7f3e8):gloss(ink),-2.2+i*.2095,2.72+j*.14,.0,.2095,.14,.16);
    p.box(lit(0xffb52e,1.2,1),0,2.62,.085,4.6,.03,.02);
    p.box(lit(0xffb52e,1.2,1),0,3.24,.085,4.6,.03,.02);
  },
  ramp(p){
    // A plywood kicker with ribs, lit edges and chevrons. Vehicles climb the
    // same straight slope, see rampSize.
    const {length:L,width:W,height:H}=rampSize,n=14;
    const rise=u=>H*u;
    const board=timber(0xc48a4e);
    p.patch(board,1,n,(u,v)=>[(u-.5)*W,rise(v)+.012,L*(.5-v)],false);
    for(let i=0;i<n;i++){
      const v=(i+.5)/n,y=rise(v),k=(rise(v+.02)-rise(v-.02))/(.04*L);
      p.at(0,y-.018,L*(.5-v),0,0,Math.atan(k)).box(i%2?timber(0xb47c43):board,0,0,0,W,.034,L/n*1.03);
    }
    for(const s of sides){
      const side=Array.from({length:n+1},(_,i)=>[L*(.5-i/n),rise(i/n)]);
      p.at(s*(W/2-.03),0,0,-PI/2).poly(timber(0xa06a38),[[L/2,0],...side.map(([z,y])=>[z,y]),[-L/2,0]].map(([z,y])=>[z,y]),-.015,.03);
      for(let i=0;i<n;i++){
        const a=side[i],b=side[i+1];
        p.rod(lit(i%2?0xffb52e:0xff5b3c,.95),[s*W/2,a[1]+.02,a[0]],[s*W/2,b[1]+.02,b[0]],.022);
      }
    }
    for(let i=0;i<3;i++){
      const v=.34+i*.2,y=rise(v)+.02;
      const k=(rise(v+.02)-rise(v-.02))/(.04*L);
      const q=p.at(0,y,L*(.5-v),0,0,Math.atan(k));
      for(const s of sides)q.at(s*.27,0,0,s*.72).box(paint(0xffc23c,1,.7),0,.004,0,.76,.008,.13);
    }
    for(const s of sides)post(p,oak,s*(W/2-.12),-L/2+.06,H-.05,.05);
    p.rod(oak,[-W/2+.12,.18,-L/2+.06],[W/2-.12,H-.2,-L/2+.06],.035);
    p.rod(oak,[W/2-.12,.18,-L/2+.06],[-W/2+.12,H-.2,-L/2+.06],.035);
  },
  buoy(p){
    // A slalom marker. The two colours tell which side to pass.
    p.lathe(gloss(0xff5b3c),[[.0,-.3],[.2,-.28],[.34,-.05],[.34,.1],[.2,.28],[.1,1.02],[.07,1.1],[0,1.12]],28);
    p.cyl(0xfaf4e6,0,.6,0,.158,.13,.16,24,1,true);
    p.ring(rubber,0,.04,0,.34,.045,false,28);
    p.bulb(0,1.2,0,0xffc864,.06,1.6,.9,1);
  },
  trolley(p){
    // The snack trolley that loses its wheel in street events.
    slab(p,gloss(teal),0,.55,0,1.1,.56,.62,.03);
    p.box(pale,0,.85,0,1.2,.05,.72);
    for(const s of sides){
      wheel(p,s*.38,.17,.3,.17);wheel(p,s*.38,.17,-.3,.17);
      post(p,brass,s*.5,.3,.95,.018,.85);post(p,brass,s*.5,-.3,.95,.018,.85);
    }
    awning(p,1.36,2.1,0,1.82,.46,[coral,0xf6ead0],8);
    awning(p.at(0,0,0,PI),1.36,2.1,0,1.82,.46,[coral,0xf6ead0],8);
    p.path(steel,[[-.55,.72,.2],[-.8,.95,.2],[-.8,.95,-.2],[-.55,.72,-.2]],.018,14);
    for(let i=0;i<7;i++)p.cyl([sun,coral,leaf,sky][i%4],-.4+i*.13,.95,-.1,.035,.045,.15,12);
    for(let i=0;i<4;i++)p.orb([0xffa52a,0xf4d03c,0x7fb542,0xe4513e][i],-.3+i*.2,.93,.16,.07,.065,.07,12);
    p.box(0xf6ead0,0,.55,.314,.8,.26,.004);
    bulbs(p,[-.6,1.8,.47],[.6,1.8,.47],9,[0xffd27a,0xff9a5c],.022);
    p.light(0,1.5,.6,0xffc27a,3.2,.8);
  },
  // ---- stage and story pieces --------------------------------------------
  generator(p){
    slab(p,gloss(0xe0a324),0,.55,0,1.5,.74,.8,.04);
    slab(p,dark,0,.13,0,1.6,.14,.9,.02);
    for(const s of sides){
      for(const z of [-.31,.31])wheel(p,s*.785,.17,z,.17,.091);
      p.rod(steel,[s*.31,.88,.33],[s*.31,1.07,.66],.022,.022,10);
    }
    p.rod(rubber,[-.34,1.07,.66],[.34,1.07,.66],.026,.026,10);
    for(let i=0;i<9;i++)p.box(ink,-.45,.34+i*.05,.402,.44,.02,.006);
    p.box(steel,.38,.6,.404,.5,.4,.008);
    for(let i=0;i<3;i++){
      const q=p.at(.24+i*.14,.68,.41,0,0,PI/2);
      q.cyl(white,0,.004,0,.05,.05,.008,20);
      q.at(0,.01,0,.5-i*.6).box(coral,0,0,-.016,.006,.003,.034);
    }
    for(let i=0;i<3;i++)p.box(lit([0x5dffb0,0xffb52e,0xff4a3c][i],1.3,1),.24+i*.14,.5,.412,.05,.03,.01);
    p.cyl(dark,-.5,1.05,-.15,.05,.05,.3,14);
    p.cyl(steel,-.5,1.18,-.15,.055,.055,.03,14);
    p.cyl(ink,-.5,1.201,-.15,.04,.04,.007,14);
    p.box(steel,.025,.923,-.022,.66,.014,.44);
    for(let i=0;i<11;i++)p.box(ink,-.241+.053*i,.931,-.022,.033,.007,.36);
    p.cyl(ink,.516,.945,.131,.084,.084,.045,20);
    p.cyl(coral,.516,.967,.131,.068,.068,.011,20);
    p.box(steel,.516,.98,.131,.023,.02,.114);
    for(const s of sides){
      p.rod(dark,[s*.63,.916,-.336],[s*.63,1,-.336],.02,.02,10);
      p.rod(dark,[s*.63,1,-.336],[s*.63,1,.308],.02,.02,10);
      p.rod(dark,[s*.63,1,.308],[s*.63,.916,.308],.02,.02,10);
    }
    // Keep the cable on its side hooks while the cart is moving.
    const coil=[];
    for(let i=0;i<=36;i++){
      const t=i*PI/6;
      coil.push([.77+i*.0016,.555+.19*sin(t),.175*cos(t)]);
    }
    p.path(rubber,coil,.015,54);
    p.box(steel,.786,.743,0,.079,.034,.062);
  },
  cartridge(p){
    // The removable fuse from the distribution cabinet.
    p.cyl(0xf6e6c4,0,.09,0,.032,.032,.145,20);
    p.cyl(coral,0,.128,0,.033,.033,.012,20);
    for(const y of [.019,.161]){
      p.cyl(brass,0,y,0,.036,.036,.036,20);
      p.box(steel,0,y<.09?-.017:.197,0,.036,.04,.007);
    }
  },
  fuse(p){
    // A power distribution cabinet with one big lever.
    slab(p,gloss(0x39424c),0,.75,0,.7,1.1,.32,.03);
    slab(p,dark,0,.1,0,.8,.2,.42,.02);
    p.box(steel,0,.9,.164,.58,.62,.006);
    for(let i=0;i<8;i++)p.box(i%3?ink:lit(0xff5b3c,.9,1),-.2+(i%4)*.133,1.08-Math.floor(i/4)*.13,.17,.09,.09,.012);
    p.box(sun,0,.38,.166,.24,.2,.004);
    p.poly(ink,[[-.02,.44],[.03,.44],[.005,.39],[.04,.39],[-.03,.31],[-.005,.37],[-.04,.37]],.169,.003);
    p.cyl(dark,.0,.7,.19,.05,.05,.04,16);
  },
  lever(p){
    p.rod(chrome,[0,0,0],[0,.26,.04],.018);
    p.orb(coral,0,.28,.043,.045,.045,.045,14);
  },
  rack(p){
    // Mali's costume rail on casters.
    for(const s of sides){
      post(p,chrome,s*.8,0,1.7,.02);
      p.rod(chrome,[s*.8,.1,-.28],[s*.8,.1,.28],.02);
      for(const t of sides)wheel(p,s*.8,.05,t*.27,.05,.03);
    }
    p.rod(chrome,[-.82,1.7,0],[.82,1.7,0],.02);
    p.rod(chrome,[-.8,.22,0],[.8,.22,0],.014);
    const hues=[0xb298c4,0xffc736,0x2fa39a,0xe85c4a,0xf6f0e6,0x5d5fc0,0xffa8c8];
    for(let i=0;i<7;i++){
      const x=-.63+i*.21,q=p.at(x,1.62,0,PI/2+.16*sin(i*2.7));
      q.path(steel,[[0,.08,0],[.02,.11,0],[.03,.07,0],[0,.03,0]],.005,10,4);
      q.rod(oak,[-.19,-.05,0],[0,.03,0],.012);q.rod(oak,[.19,-.05,0],[0,.03,0],.012);
      const len=i%2?1.02:.74;
      for(const s of sides)q.patch(hues[i],8,8,(u,v)=>{
        const w=.17+.08*v*v+(i%2?.05*v:0);
        return [(u-.5)*2*w,-.03-len*v-(Math.abs(u-.5)*.09)*(1-v),s*(.035+.02*sin(u*17+i)*v),.82+.18*sin(u*17+i)];
      },s<0);
      for(let k=0;k<6;k++)q.rock(crystal(0xdff0ff,.6),-.09+.036*k,-.16-.02*sin(k*PI/5),.05,.012);
    }
  },
  speaker(p){
    slab(p,gloss(0x1c1d24),0,.55,0,.62,1.1,.54,.02);
    for(const [y,r] of [[.34,.22],[.82,.13]]){
      const q=p.at(0,y,.272,0,0,PI/2);
      q.cyl(dark,0,.006,0,r*1.1,r*1.1,.016,28);
      q.lathe(0x2b2c33,[[r,.014],[r*.9,.018],[r*.82,.004],[r*.3,-.03],[0,-.02]],28);
      q.orb(0x34353e,0,-.012,0,r*.3,r*.16,r*.3,16);
    }
    for(const s of sides){
      p.box(steel,s*.313,.717,0,.012,.153,.216);
      p.box(rubber,s*.32,.717,0,.005,.12,.178);
      p.box(dark,s*.325,.717,0,.012,.036,.186);
      for(const z of [-.234,.234]){
        p.box(steel,s*.277,1.099,z,.066,.014,.063);
        p.box(steel,s*.309,1.07,z,.011,.063,.063);
        p.box(steel,s*.277,1.07,z*1.15,.066,.063,.012);
      }
    }
    // A recessed top handle, cooling slots and an inventory stripe.
    p.box(steel,0,1.101,0,.312,.006,.161);
    p.box(ink,0,1.106,0,.286,.007,.137);
    p.box(dark,0,1.117,0,.288,.024,.043);
    for(let i=0;i<12;i++)p.box(ink,-.192+i*.035,1.102,-.173,.017,.009,.092);
    p.box(coral,-.121,1.101,.197,.173,.005,.06);
    for(let i=0;i<5;i++)p.box(white,-.187+i*.012,1.105,.197,i%2?.003:.008,.003,.042);
  },
  hoarding(p){
    // A freestanding poster panel. The printed sheet is a separate plane.
    for(const s of sides){
      post(p,oak,s*.62,0,1.9,.035);
      p.rod(oak,[s*.62,1.2,-.03],[s*.62,.02,-.52],.028);
      slab(p,dark,s*.62,.03,0,.2,.06,.3,.01);
    }
    p.box(timber(0x6b4a30),0,1.18,-.02,1.3,1.32,.03);
    for(const s of sides)p.box(oak,0,1.18+s*.66,0,1.34,.05,.05);
  },
  sandwich(p){
    // A folding board where side work is posted.
    for(const s of sides){
      const q=p.at(0,.5,s*.16,s<0?PI:0,0,-.24);
      slab(q,oak,0,0,0,.62,1,.03,.008);
      q.box(0x1f2b2a,0,.02,.017,.54,.86,.004);
    }
    for(const s of sides)p.rod(brass,[s*.29,.22,-.2],[s*.29,.22,.2],.007);
    p.bulb(0,1.05,0,0xffce7e,.04,.7,.7);
    p.light(0,1.1,.3,0xffc47c,2,.7);
  },
  signpost(p){
    // For sale, or proudly owned.
    post(p,oak,0,0,1.7,.045);
    slab(p,oak,0,.04,0,.34,.08,.34,.02);
    slab(p,oak,0,1.42,.02,1.04,.6,.05,.015);
    p.orb(brass,0,1.76,0,.06);
    p.light(0,1.6,.5,0xffc98a,2.4,.7);
  },
  mural(p){
    // Rendered wall with a coping. The painting is a separate plane.
    slab(p,paint(0xd9cbb2,7),0,1.35,-.16,4.3,2.7,.3,.03);
    slab(p,paint(0xb9a78a,7),0,2.74,-.16,4.46,.12,.42,.03);
    slab(p,paint(0x8f8069,7),0,.12,-.16,4.4,.24,.4,.03);
    for(const s of sides){
      p.path(dark,[[s*1.3,2.8,-.05],[s*1.3,3.02,.1],[s*1.3,3.02,.34]],.018,10);
      p.at(s*1.3,3,.36,0,0,.5).cyl(dark,0,0,0,.09,.05,.12,14);
      p.bulb(s*1.3,2.95,.38,0xffd89a,.035,1,.6);
      p.light(s*1.3,2.3,.7,0xffd09a,3.4,1.1);
    }
  },
  // ---- mini-game stands --------------------------------------------------
  hoop(p){
    // Backboard and rim, 3 m up. Nets are drawn as twelve strands.
    post(p,dark,0,-.55,3.1,.07);
    slab(p,rubber,0,.08,-.6,.9,.16,.8,.03);
    p.rod(dark,[0,2.7,-.55],[0,2.95,-.1],.045);
    slab(p,gloss(0xf7f4ea),0,3.35,-.06,1.5,.95,.05,.01);
    for(const [w,h,y] of [[1.4,.85,3.35],[.5,.36,3.25]]){
      for(const s of sides){
        p.box(coral,0,y+s*h/2,-.032,w,.035,.004);
        p.box(coral,s*w/2,y,-.032,.035,h+.035,.004);
      }
    }
    p.ring(paint(0xff5a26,27),0,3.05,.2,.23,.016,false,30);
    p.box(coral,0,3.05,-.02,.16,.05,.06);
    for(let i=0;i<12;i++){
      const a=i*TAU/12,b=a+TAU/24;
      p.path(white,[[.225*sin(a),3.04,.2+.225*cos(a)],[.18*sin(b),2.86,.2+.18*cos(b)],[.13*sin(a),2.66,.2+.13*cos(a)]],.005,6,3);
      p.path(white,[[.225*sin(a),3.04,.2+.225*cos(a)],[.18*sin(a-TAU/24),2.86,.2+.18*cos(a-TAU/24)],[.13*sin(a),2.66,.2+.13*cos(a)]],.005,6,3);
    }
    bulbs(p,[-.72,3.86,-.03],[.72,3.86,-.03],11,[0xffd27a,0xff7a4c],.028);
    p.light(0,3.5,1.1,0xffc98a,4,1.1);
  },
  booth(p){
    // A carnival stall with an open counter towards the player.
    const w=3.2,d=2.2;
    slab(p,deck,0,.05,0,w,.1,d,.02);
    canopy(p.at(0,.1,0),w-.1,d-.1,2.5,[teal,0xf7ecd2]);
    for(let i=0;i<8;i++)p.box(i%2?0x1d4b56:0x173c47,-1.4+i*.4,1.5,-d/2+.08,.4,2.3,.03);
    for(const s of sides)for(let i=0;i<5;i++)p.box(i%2?0x1d4b56:0x173c47,s*(w/2-.06),1.5,-.86+i*.4,.03,2.3,.4);
    slab(p,oak,0,.98,d/2-.12,w,.07,.42,.015);
    for(let i=0;i<16;i++)p.box(i%2?0xf2e3c2:teal,-1.5+i*.2,.53,d/2-.1,.198,.86,.05);
    bulbs(p,[-1.6,2.66,d/2+.16],[1.6,2.66,d/2+.16],19,[0xffd27a,0xff7a4c],.035);
    for(const s of sides)bulbs(p,[s*1.62,1.1,d/2],[s*1.62,2.5,d/2],7,[0xffd27a,0xff7a4c],.03);
    // A guide fixed to both sides above the counter.
    p.rod(brass,[-1.51,.976,-.55],[1.51,.976,-.55],.019,.019,8);
    // Prizes on a rail.
    p.rod(brass,[-1.35,2.42,.2],[1.35,2.42,.2],.015);
    for(let i=0;i<7;i++){
      const x=-1.2+i*.4,c=[0xc98a4b,0x7ec3e6,0xf2a0b8,0xf0d060][i%4];
      p.rod(white,[x,2.42,.2],[x,2.28,.2],.004);
      p.orb(c,x,2.12,.2,.085,.1,.075,12);p.orb(c,x,2.24,.2,.06,.055,.055,12);
      for(const s of sides)p.orb(c,x+s*.045,2.29,.2,.022,.022,.014,8);
    }
    p.light(0,2.3,.5,0xffc685,4.2,1.5);p.light(0,1.5,1.7,0xffb468,3.2,.8);
  },
  shelf(p){
    p.light(0,1.42,1.86,0xffcc93,4.2,1.5);
    slab(p,oak,0,.9,0,1.9,.06,.42,.012);
    for(const s of sides)slab(p,oak,s*.8,.45,0,.07,.86,.36,.01);
    p.box(oak,0,.34,0,1.6,.05,.1);
  },
  striker(p){
    // A six metre high striker with a bell. The puck is a separate model.
    slab(p,dark,0,.09,-.1,1.5,.18,1.3,.03);
    slab(p,gloss(coral),0,3.1,-.34,.62,5.9,.16,.02);
    p.box(0xf7ecd2,0,3.1,-.255,.42,5.6,.02);
    p.box(ink,0,3.1,-.243,.07,5.5,.012);
    for(let i=0;i<12;i++)p.box([leaf,sun,coral][Math.floor(i/4)],.15,.72+i*.44,-.242,.1,.05,.01);
    for(const s of sides){
      for(let i=0;i<14;i++)p.rock(lit(i%2?0xffd27a:0xff6a4a,2,i%2?2:1),s*.31,.5+i*.41,-.25,.035);
      p.rod(steel,[s*.24,.1,-.5],[s*.5,.14,-1.1],.03);
      p.rod(steel,[s*.24,3.4,-.42],[s*.5,.14,-1.1],.022);
    }
    p.lathe(gold,[[0,6.62],[.1,6.6],[.16,6.5],[.19,6.34],[.25,6.24],[.24,6.22],[0,6.28]],28);
    p.orb(brass,0,6.2,0,.045);p.rod(dark,[0,6.1,-.34],[0,6.62,-.02],.03);
    for(let i=0;i<8;i++){const a=i*TAU/8;p.at(0,6.45,-.3,0,a).box(lit(0xffc24c,1.4,2),0,.42,0,.05,.16,.03)}
    p.cyl(rubber,0,.23,.3,.2,.2,.1,24);
    p.cyl(coral,0,.285,.3,.17,.17,.02,24);
    p.light(0,1.4,.8,0xffc27a,4,1.2);p.light(0,5.9,.6,0xffc27a,3,1);
  },
  puck(p){
    slab(p,lit(0xfff2c8,1.1),0,0,0,.18,.12,.07,.02);
  },
  mallet(p){
    p.light(1.21,1.2,1.4,0xffedcb,4.2,1.8);
    p.rod(oak,[0,-.72,0],[0,.1,0],.02,.017);
    const q=p.at(0,.14,0,0,PI/2);
    q.cyl(0x9b3a2c,0,0,0,.09,.09,.27,22);
    for(const s of sides)q.cyl(dark,0,s*.12,0,.094,.094,.03,22);
  },
  duck(p){
    p.light(0,.51,1.92,0xffcc93,4.3,3.1);
    // A gallery target. Painted tin, with rings on the flank.
    const body=[[-.2,.02],[-.24,.12],[-.17,.1],[-.05,.13],[.03,.2],[.02,.27],[.07,.34],[.15,.33],[.19,.27],[.25,.25],[.19,.22],[.18,.14],[.13,.05],[.03,0],[-.12,-.01]];
    p.poly(gloss(0xffc83a),body,-.012,.024);
    p.at(.13,.28,.016,0,0,PI/2).cyl(ink,0,0,0,.014,.014,.006,10);
    p.poly(0xff8a2a,[[.185,.272],[.26,.252],[.19,.226]],.012,.006);
    const eye=p.at(-.02,.09,.014,0,0,PI/2);
    eye.cyl(white,0,0,0,.062,.062,.006,24);eye.cyl(coral,0,.002,0,.04,.04,.006,24);eye.cyl(white,0,.004,0,.018,.018,.006,16);
    p.rod(dark,[-.02,-.01,0],[-.02,-.3,0],.012);
  },
  star(p){
    const pts=Array.from({length:10},(_,i)=>{const r=i%2?.07:.16,a=i*PI/5;return [r*sin(a),.15+r*cos(a)]});
    p.poly(lit(0xffd24c,1,2),pts,-.012,.024);
    p.at(0,.15,.016,0,0,PI/2).cyl(coral,0,0,0,.035,.035,.006,18);
    p.rod(dark,[0,-.01,0],[0,-.3,0],.012);
  },
  blaster(p){
    // The gallery's refillable water pistol.
    p.light(.48,.76,1.5,0xffe0ba,4.1,1.49);
    p.rod(gloss(0x25a6c9),[0,0,.16],[0,0,-.24],.036,.028,16);
    p.rod(sun,[0,0,-.24],[0,0,-.34],.02,.013,14);
    for(const z of [-.27,-.31])p.rod(coral,[0,0,z],[0,0,z-.012],.021,.021,14);
    p.rod(ink,[0,0,-.339],[0,0,-.342],.009,.009,12);
    for(const z of [-.218,-.186,.11])p.rod(navy,[0,0,z],[0,0,z-.016],.037,.037,16);
    p.rod(coral,[0,0,.152],[0,0,.167],.036,.034,16);
    p.orb(crystal(0x8ee6ff,.3),0,.075,.02,.045,.05,.1,16);
    p.cyl(teal,0,.04,.02,.038,.039,.03,14);
    p.cyl(sun,0,.123,.05,.023,.023,.016,16);
    p.cyl(coral,0,.133,.05,.019,.021,.006,16);
    slab(p,gloss(0xff7a3c),0,-.07,.1,.035,.13,.055,.008);
    p.path(navy,[[0,-.074,.08],[0,-.074,.025],[0,-.025,.012]],.006,8);
    p.rod(coral,[0,-.025,.055],[0,-.054,.062],.008);
  },
  floor(p){
    // A sprung dance floor. Its light tiles are drawn by the game.
    slab(p,dark,0,.05,0,5.2,.1,4.2,.03);
    for(const s of sides){
      p.box(lit(0xff5fa8,1.3,1),0,.085,s*2.105,5.2,.03,.02);
      p.box(lit(0x57dbff,1.3,1),s*2.605,.085,0,.02,.03,4.2);
      const t=p.at(s*2.35,0,-2.3);
      for(const a of sides)for(const b of sides)post(t,steel,a*.12,b*.12,3.4,.018);
      for(let i=0;i<10;i++)t.rod(steel,[-.12,.1+i*.33,.12],[.12,.42+i*.33,.12],.009);
      t.at(0,3.35,.3,0,0,.7).cyl(dark,0,0,0,.11,.08,.26,16);
      t.bulb(0,3.25,.42,s<0?0xff5fa8:0x57dbff,.07,2.2,.9,1);
      t.light(0,3,1.2,s<0?0xff5fa8:0x57dbff,6,1.6);
    }
    slab(p,dark,0,2.05,-2.34,3.7,2.5,.12,.03);
    p.box(gloss(0x0c0d14),0,2.05,-2.274,3.5,2.3,.01);
    p.rod(steel,[-2.35,3.42,-2.3],[2.35,3.42,-2.3],.035);
    for(const s of sides){const q=p.at(s*2.35,0,-1.6,-s*.3);templates.speaker(q)}
  },
  // ---- businesses --------------------------------------------------------
  snackcart(p){
    slab(p,gloss(0xf4d7a0),0,.78,0,2.2,.98,1.05,.05);
    for(let i=0;i<11;i++)p.box(i%2?0xf7ecd2:coral,-1+i*.2,.72,.53,.2,.7,.012);
    slab(p,pale,0,1.3,.12,2.36,.07,1.42,.02);
    for(const s of sides){
      wheel(p,s*.75,.3,.55,.3,.07);wheel(p,s*.75,.3,-.55,.3,.07);
      for(const t of sides)post(p,brass,s*1.02,t*.44,1.1,.026,1.3);
    }
    awning(p,2.6,2.78,0,2.4,.78,[coral,0xf7ecd2],12);awning(p.at(0,0,0,PI),2.6,2.78,0,2.4,.78,[coral,0xf7ecd2],12);
    slab(p,steel,-.6,1.42,-.1,.7,.2,.55,.02);
    for(let i=0;i<5;i++)p.at(-.8+i*.1,1.55,-.1,0,0,PI/2).cyl(paint(0xa7512a,27),0,0,0,.025,.025,.34,12);
    for(let i=0;i<6;i++)p.cyl([coral,sun,leaf][i%3],.1+i*.14,1.47,.05,.05,.062,.26,14);
    for(let i=0;i<8;i++)p.orb([0xffa52a,0xf4d03c,0x7fb542][i%3],.12+(i%4)*.16,1.38+Math.floor(i/4)*.1,.46,.065,.06,.065,12);
    p.lathe(crystal(0xe7f6ff,.1),[[0,1.36],[.17,1.36],[.17,1.66],[.1,1.74],[0,1.76]],20);
    p.cyl(paint(0xff9a3a,27),0,1.45,0,.155,.155,.18,20);
    bulbs(p,[-1.2,2.36,.8],[1.2,2.36,.8],15,[0xffd27a,0xffa06a],.028);
    p.light(0,2.1,.9,0xffc27a,4,1.4);
  },
  merch(p){
    slab(p,deck,0,.05,0,3,.1,2,.02);
    canopy(p.at(0,.1,0),2.8,1.8,2.4,[plum,0xf7e6c4]);
    for(let i=0;i<7;i++)p.box(i%2?0x4d2352:0x3e1c43,-1.2+i*.4,1.35,-.86,.4,2.2,.03);
    slab(p,oak,0,.95,.72,2.8,.06,.46,.012);
    for(let i=0;i<14;i++)p.box(i%2?0xf2ddb0:plum,-1.3+i*.2,.52,.74,.198,.8,.05);
    // Shirts, caps and records.
    const hues=[0xffb52e,0x13857f,0xe85c4a,0xf6f1e4,0x5d5fc0];
    for(let i=0;i<5;i++){
      const q=p.at(-1.04+i*.52,1.95,-.82);
      q.poly(hues[i],[[-.07,.17],[-.14,.155],[-.25,.05],[-.18,0],[-.13,.03],[-.135,-.24],[.135,-.24],[.13,.03],[.18,0],[.25,.05],[.14,.155],[.07,.17],[0,.13]],0,.02);
      q.at(0,0,.024,0,0,PI/2).cyl(i===3?coral:0xf7ecd2,0,0,0,.055,.055,.004,18);
    }
    for(let i=0;i<4;i++)for(let k=0;k<3;k++)p.box(hues[(i+k)%5],-1.05+i*.34,1+k*.03,.72,.26,.028,.24);
    for(let i=0;i<3;i++){
      const q=p.at(.45+i*.32,.99,.72);
      q.lathe(hues[(i+2)%5],[[0,.12],[.06,.11],[.095,.06],[.1,0]],18);
      q.box(hues[(i+2)%5],0,.012,.12,.14,.014,.11);
    }
    bulbs(p,[-1.45,2.48,1.08],[1.45,2.48,1.08],17,[0xffd27a,0xd08cff],.03);
    p.light(0,2.2,.6,0xffd09a,4.4,1.5);p.light(0,1.4,1.7,0xffc07a,3,.7);
  },
  beachclub(p){
    // A thatched bar, two loungers and a low stage light.
    slab(p,deck,0,.07,0,5.4,.14,3.4,.02);
    for(let i=0;i<13;i++)p.box(timber(i%2?0x8a5d39:0xa87547),-2.5+i*.416,.145,0,.4,.012,3.36);
    const bar=p.at(-1.05,.14,-.5);
    for(const s of sides)for(const t of sides)post(bar,oak,s*1.15,t*.75,2.5,.06);
    for(let j=0;j<4;j++)bar.patch(tint(0xc89b52,1-.09*j),32,2,(u,v)=>{
      const a=u*TAU,k=1.02-.24*j,r=(k+.34*v)*(1+.03*sin(a*31+j));
      return [r*1.36*sin(a),3.5-.32*j-.36*v-.02*sin(a*19),r*cos(a),.7+.3*Math.abs(sin(a*23+j))];
    });
    slab(bar,pale,0,1.06,.75,2.5,.07,.5,.02);
    for(let i=0;i<12;i++)bar.box(timber(i%2?0xb98852:0x9f7040),-1.15+i*.21,.52,.74,.2,1.02,.06);
    for(let i=0;i<9;i++)bar.cyl(crystal([0xffb52e,0x44d0c0,0xff6d8a][i%3],.3),-.9+i*.22,1.75,-.6,.04,.05,.3,12);
    bar.box(oak,0,1.58,-.6,2.2,.04,.24);
    for(let i=0;i<3;i++){
      const q=bar.at(-.8+i*.8,0,1.35);
      q.cyl(oak,0,.72,0,.17,.17,.06,20);q.cyl(steel,0,.35,0,.03,.03,.7,10);q.cyl(dark,0,.02,0,.16,.16,.03,20);
    }
    for(const s of sides){
      const q=p.at(1.75,.14,s*.8,-.4*s);
      slab(q,pale,0,.24,0,.66,.06,1.7,.02);
      for(const a of sides)for(const b of sides)post(q,pale,a*.28,b*.7,.24,.03);
      slab(q,s>0?teal:coral,0,.33,.18,.6,.12,1.28,.04);
      q.at(0,.5,-.68,0,0,.86).box(s>0?teal:coral,0,0,0,.6,.1,.66);
      q.at(0,.62,-.74,0,0,.86).box(0xf6ead0,0,.03,0,.42,.1,.2);
    }
    post(p,pale,2.1,0,2.4,.035,.14);
    for(let i=0;i<8;i++)p.at(2.1,2.62,0,i*TAU/8).patch(i%2?0xf7ecd2:sun,3,3,(u,v)=>{
      const a=u*TAU/8,r=v*1.15;return [r*sin(a),-.38*v*v,r*cos(a),.85+.15*sin(PI*u)];
    });
    for(let i=0;i<13;i++){const f=i/12;p.rock(lit(i%2?0xffd27a:0xff9a5c,2,2),-2.2+4.3*f,2.55-.5*sin(PI*f),.95,.035)}
    p.light(-1,2.2,.6,0xffc07a,5,1.6);p.light(1.6,1.6,.4,0xffa860,4,1);
  },
  sponsor(p){
    // A stage-side billboard with your name on it.
    for(const s of sides){
      for(const a of sides)for(const b of sides)post(p,steel,s*1.5+a*.12,b*.12,3.6,.02);
      for(let i=0;i<10;i++)p.rod(steel,[s*1.5-.12,.1+i*.35,.12],[s*1.5+.12,.45+i*.35,.12],.01);
      slab(p,dark,s*1.5,.05,0,.6,.1,.7,.02);
    }
    slab(p,dark,0,2.7,.16,3.4,1.7,.08,.03);
    bulbs(p,[-1.7,3.6,.2],[1.7,3.6,.2],19,[0xffd27a,0xffb04c],.032);
    bulbs(p,[-1.7,1.8,.2],[1.7,1.8,.2],19,[0xffd27a,0xffb04c],.032);
    p.light(0,2.7,1.1,0xffd09a,4.2,1.3);
  },
  // ---- hologram of your best run -----------------------------------------
  ghost(p){
    // A rider's silhouette on two wheels, about 1.4 m long.
    wheel(p,0,.24,-.52,.23,.1);wheel(p,0,.24,.5,.23,.1);
    p.path(white,[[0,.9,-.44],[0,.5,-.4],[0,.32,-.05],[0,.42,.3],[0,.72,.42]],.09,18,8);
    slab(p,white,0,.74,.22,.26,.1,.6,.04);
    p.rod(white,[-.3,.98,-.42],[.3,.98,-.42],.028);
    p.orb(white,0,1.62,.04,.115,.13,.125,16);
    p.path(white,[[0,.82,.24],[0,1.14,.2],[0,1.42,.08]],.15,12,10);
    for(const s of sides){
      p.path(white,[[s*.17,1.36,.1],[s*.27,1.12,-.1],[s*.24,.99,-.4]],.05,12,8);
      p.path(white,[[s*.1,.84,.2],[s*.15,.78,-.14],[s*.13,.42,-.12]],.07,12,8);
    }
  }
};
// Small props keep the original material. Game targets are tagged on
// the stand itself so a carried star stays visible in a story mission.
const walls=new Set(['hoarding','signpost','sandwich','mural',
  'snackcart','merch','beachclub','sponsor']);
const cache=new Map(),none=lightField([]);
// A carried object moves out of the baked lamp field. Catch warm light
// from the counter and a softer blue reflection on the reverse. Store
// this in the ordinary spill attribute once per model, as for scenery.
const reflected=lightField([
  [.118,.172,.126,1,.8,.59,.62,.41],
  [-.112,.105,-.16,.56,.76,1,.67,.34]
]);
// A switch and its lamp are wired independently. One combined mesh for
// each visible state, shared across all nine puzzles. Read either side
// of the post from the street, even while the travelling camera turns.
const switchFaces=[
  [[0,0,1,3,2,0],[.38,1,1.62,1]],
  [[0,0,0,3,1.35,3,2,2.3,1.35,1.55,0,1.55],[1.35,1.55,2,.79,1.35,0,0,0]],
  [[2,2.65,1.52,3,.55,3,0,2.4,0,.6,.55,0,1.52,0,2,.35]],
  [[0,0,0,3,1.18,3,2,2.28,2,.72,1.18,0,0,0]]
];
const housings=[],hinge=1.14,restAngle=-.76,travel=1.24;
export function switchHousing(index,on,thrown){
  const key=index*4+2*Number(on)+Number(thrown);
  if(housings[key])return housings[key];
  const b=new Batch(1700),p=b.root.scale(metre);
  slab(p,rubber,0,.04,0,.53,.08,.53,.018);
  p.box(dark,0,.37,0,.17,.68,.17);
  p.box(brass,0,.188,0,.18,.041,.18);
  slab(p,gloss(0x304853),0,.843,0,.414,.482,.414,.024);
  const light=on?lit(0xffce61,1.25):0x313344;
  p.box(light,0,1.046,0,.422,.034,.422);
  slab(p,steel,0,1.102,0,.437,.055,.437,.012);
  p.box(ink,0,1.133,0,.129,.022,.32);
  // A transverse pin and two cheeks support the handle above its slot.
  p.at(0,hinge,0,0,PI/2).cyl(brass,0,0,0,.029,.029,.188,12);
  for(const side of sides){
    p.box(dark,side*.076,1.148,0,.024,.052,.326);
    p.box(steel,side*.076,1.174,0,.016,.005,.286);
    for(const end of sides){
      p.cyl(dark,side*.168,1.132,end*.168,.016,.016,.007,6);
      p.cyl(steel,side*.194,.085,end*.194,.025,.025,.019,6);
    }
  }
  const first=b.count,arm=p.at(0,hinge,0,0,0,restAngle+(thrown?travel:0));
  templates.lever(arm);
  arm.rod(brass,[0,.198,.03],[0,.245,.038],.023);
  const end=b.count;
  for(let side=0;side<4;side++){
    const q=p.at(0,0,0,side*PI/2);
    q.box(ink,0,.839,.207,.314,.326,.012);
    // Strokes on the four enamel faces use the same warm white in both states.
    for(const label of switchFaces[index])for(let i=0;i<label.length-2;i+=2){
      const x=label[i],y=label[i+1],dx=label[i+2]-x,dy=label[i+3]-y;
      q.at((x+dx/2-1)*.073,.839+(y+dy/2-1.5)*.073,.216,0,Math.atan2(dy,dx))
        .box(lit(0xfff0ce,.54),0,0,0,Math.hypot(dx,dy)*.073+.021,.031,.009);
    }
    q.box(light,0,.642,.208,.223,.029,.014);
  }
  reflected.illuminate(b.finish());
  b.geometry.userData.lever={first,end};
  return housings[key]=b.geometry;
}

// The lamp changes on the input frame. The handle swings independently,
// using a private mesh buffer only between stops. Rotate the original
// vertices about the hinge so a quick reversal never shortens the shaft.
export class SwitchHandle{
  constructor(index){
    this.index=index;this.from=this.to=0;this.start=0;
  }
  position(now){
    const t=clamp((now-this.start)/.16);
    return t===1?this.to:this.from+(this.to-this.from)*t*t*(3-2*t);
  }
  flip(now=0,cut=false){
    this.from=this.position(now);this.start=now;this.to=1-this.to;
    if(cut)this.from=this.to;
  }
  geometry(on,now=0,cut=false){
    const t=cut?this.to:this.position(now);
    if(t===this.to){
      this.from=this.to;
      this.dispose();
      return switchHousing(this.index,on,!!this.to);
    }
    const source=switchHousing(this.index,on,false);
    if(this.source!==source){
      this.dispose();
      this.source=source;this.moving=source.clone();
      // The knob rises above both end positions as it crosses centre.
      this.moving.boundingSphere.radius+=.06*metre;
      for(const name of ['position','normal'])this.moving.attributes[name].setUsage(T.DynamicDrawUsage);
    }
    const {first,end}=source.userData.lever,c=cos(travel*t),s=sin(travel*t);
    for(const name of ['position','normal']){
      const a=source.attributes[name],b=this.moving.attributes[name];
      const pivot=name==='position'?hinge*metre:0;
      for(let i=first;i<end;i++){
        const y=a.getY(i)-pivot,z=a.getZ(i);
        b.setY(i,pivot+c*y-s*z);b.setZ(i,s*y+c*z);
      }
      b.clearUpdateRanges();b.addUpdateRange(first*3,(end-first)*3);b.needsUpdate=true;
    }
    return this.moving;
  }
  dispose(){
    this.moving?.dispose();
    this.moving=this.source=null;
  }
}

// Shared geometry for copies that move, spin or get carried.
export function model(id){
  if(cache.has(id))return cache.get(id);
  if(!templates[id])throw Error('Unknown prop '+id);
  const b=new Batch(3000);
  templates[id](b.root.scale(metre));
  for(const l of b.lights)l[6]*=metre;
  for(const f of b.flashes)f[6]*=metre;
  const field=b.lights.length?lightField(b.lights):grips[id]?reflected:none;
  field.illuminate(b.finish());
  if(walls.has(id))b.geometry.userData.cameraObstacle=true;
  cache.set(id,b);
  return b;
}
export const known=id=>id in templates;
export function prop(world,id,glow=true){
  const b=model(id),mesh=new T.Mesh(b.geometry,world.material);
  if(glow&&b.flashes.length){
    const shine=glints(b.flashes,world.U);
    mesh.add(shine);
  }
  return mesh;
}
// Fixed scenery, baked in place so that the island's lamps fall on it and
// the sun casts its shadow. list: [{id,x,z,angle}]
export function scenery(world,list){
  const b=new Batch(9000);
  for(const {id,x,z,angle=0,y=world.field.floor(x,z)} of list){
    const lights=b.lights.length,flashes=b.flashes.length;
    templates[id](b.root.at(x,y,z,angle).scale(metre));
    for(let i=lights;i<b.lights.length;i++)b.lights[i][6]*=metre;
    for(let i=flashes;i<b.flashes.length;i++)b.flashes[i][6]*=metre;
  }
  const own=lightField(b.lights),P=[0,0,0];
  // Sum the island's field with the lamps on the stand itself.
  const field={at(x,y,z,a,c,d){
    const p=own.at(x,y,z,a,c,d);P[0]=p[0];P[1]=p[1];P[2]=p[2];
    const q=world.lights.at(x,y,z,a,c,d);
    for(let i=0;i<3;i++)P[i]=Math.hypot(P[i],q[i]);
    return P;
  }};
  own.illuminate(b.finish());
  const {position,normal,spill}=b.geometry.attributes,p=position.array,n=normal.array,out=spill.array;
  for(let i=0;i<p.length;i+=3){
    const c=field.at(p[i],p[i+1],p[i+2],n[i],n[i+1],n[i+2]);
    for(let k=0;k<3;k++)out[i+k]=Math.min(255,c[k]*118);
  }
  const mesh=new T.Mesh(b.geometry,world.material);
  mesh.layers.enable(shadowLayer);
  if(b.flashes.length)mesh.add(glints(b.flashes,world.U));
  world.parent.add(mesh);
  return mesh;
}
