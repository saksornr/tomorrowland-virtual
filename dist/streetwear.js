// CJ's everyday clothes. Use bind space for the cotton ribs, denim warp
// and two rows of topstitching so the weave follows each leg separately.
export const streetShader=`
  float topstitch(float lineDistance,float phase){
    float d=abs(lineDistance);
    float width=max(.00031,fwidth(lineDistance)*.74);
    float run=1.-smoothstep(.00054-width,.00054+width,d);
    float pick=1.-smoothstep(.29,.49,abs(fract(phase)-.5));
    return run*mix(pick,.73,smoothstep(.29,.86,fwidth(phase)));
  }
  void cotton(vec3 p,float kind,vec2 edge,float grain,float pore,
              out vec3 color,out float bump){
    float hem=1.-smoothstep(.539,.702,p.y);
    float angle=atan(p.x,-p.z-.012);
    float twist=.00089*sin(p.y*117.+p.x*39.)+.0021*sin(31.*p.y+angle*6.);
    float valley=hem*(.71+.29*sin(angle*7.));
    float fold=p.y+.247*abs(p.x)+.013*sin(angle*2.27);
    float slack=noise(vec2(p.x*41.+p.z*63.,fold*123.+.711*grain));
    float crease=1.-smoothstep(.092,.561,slack);
    // Follow the curvature round the ribs and reduce the weave to its
    // average colour as it becomes smaller than a display pixel.
    float atShoulder=smoothstep(.748,.813,p.y);
    float pitch=mix(.0807*angle,p.x*1.08+sign(p.x)*.008,atShoulder);
    pitch=(pitch+twist*(.35+.65*valley))*586.;
    float lane=cos(6.283185*pitch)*(1.-smoothstep(.194,.531,fwidth(pitch)));
    float gather=.36+.64*valley;
    float roll=1.-smoothstep(.0051,.0068,edge.x);
    if(kind==9.)roll=1.;
    float hemThread=topstitch(edge.x-.006,pitch*.42+p.y*163.);
    float seam=roll*.036+.049*hemThread;
    if(kind==9.)lane*=.24;
    float yarn=.039*(grain-.5)+.032*(pore-.5)+.046*lane;
    color=vec3(.939,.942,.932)*(.989+yarn-.143*crease*gather-seam);
    bump=.000019*(grain-.5)+.000044*lane-.00029*crease*gather+.00016*roll-.000054*hemThread;
  }
  void jeans(vec3 p,float kind,vec2 uv,float pore,out vec3 color,out float bump){
    float hip=smoothstep(.409,.496,p.y);
    float cuff=1.-smoothstep(.072,.182,p.y);
    float knee=1.-smoothstep(.018,.103,abs(p.y-.299));
    float axis=.11745-.0312*clamp((p.y-.041)/.258,.0,1.)-.032*max(.0,(p.y-.299)/.18);
    float x=abs(p.x)-axis;
    float side=smoothstep(.012,.032,x);
    float seam=p.z+.011+.007*sin(p.y*17.)-.01*hip;
    float welt=1.-smoothstep(.002,.007,abs(seam));
    float fold=p.y+.201*x+.017*sin(x*61.);
    vec2 uv0=vec2(x+p.z*.27,p.y);
    float fleck=noise(uv0*vec2(396.,232.));
    float slub=noise(uv0*vec2(284.,79.));
    float fade=noise(uv0*vec2(41.,16.));
    float warp=(x+.62*p.z+.807*p.y)*851.;
    float grain=sin(6.283185*warp)*(1.-smoothstep(.24,.687,fwidth(warp)));
    float whisker=(1.-smoothstep(.06,.578,noise(vec2(x*19.,fold*117.+.34*fade))))*
      (.463*knee+.53*cuff+.386*hip);
    float back=smoothstep(.016,.051,p.z);
    float wear=(.186*knee+.195*(1.-smoothstep(.012,.068,abs(p.y-.396)))+.168*hip*back);
    vec3 dye=mix(vec3(.125,.204,.312),vec3(.504,.636,.735),.156+.269*fade+wear+.15*slub);
    dye*=.819+.164*pore+.209*fleck+.086*grain-.39*whisker;
    float thread=0.;
    if(kind==48.||kind==51.){
      vec2 size=kind==48.?vec2(.051,.067):vec2(.0067,.033);
      vec2 edge=min(uv,1.-uv)*size;
      float line=kind==48.?.0035:.0015;
      float along=dot(uv,size)*201.;
      thread=topstitch(min(edge.x,edge.y)-line,along);
      if(kind==48.){
        thread+=topstitch(min(edge.x,edge.y)-.0066,along);
        float dart=(uv.y-.69+.121*cos(6.283185*uv.x))*.067;
        thread+=.89*topstitch(abs(dart)-.0016,uv.x*10.);
        dye*=1.-.161*(1.-smoothstep(.003,.007,edge.y));
      }
      dye*=.904;
    }else{
      float fly=1.-smoothstep(.079,.152,abs(p.y-.548));
      float zip=abs(p.x-.009*fly*fly);
      float opening=mix(.132,.045,smoothstep(.384,.525,p.y));
      float pocket=abs(abs(p.x)-opening);
      float inset=smoothstep(.0,.022,-p.z);
      thread+=topstitch(abs(seam)-.002,p.y*192.)*side;
      thread+=topstitch(pocket-.003,132.*(abs(p.x)+p.y))*inset*hip;
      thread+=topstitch(zip-.004,p.y*171.)*fly;
      if(kind==10.)thread+=topstitch(uv.x-.0067,x*163.)*cuff;
      dye*=1.-.38*welt*side-.321*fly*(1.-smoothstep(.001,.003,zip));
    }
    color=mix(dye,vec3(.81,.587,.318),.737*min(thread,1.));
    bump=.000053*(fleck-.5)+.000041*grain-.000327*whisker+.000136*welt*side+.000054*thread;
  }
  void leatherPatch(vec2 uv,float grain,out vec3 color,out float bump){
    vec2 edge=min(uv,1.-uv)*vec2(.032,.016);
    float thread=topstitch(min(edge.x,edge.y)-.00142,(uv.x*2.+uv.y)*4.);
    float groove=1.-smoothstep(.039,.064,abs(length((uv-.5)*vec2(1.63,1.))-.257));
    color=vec3(.593,.31,.153)*(.876+.173*grain-.694*groove)+.22*thread;
    bump=.000049*(grain-.5)-.000141*groove+.000068*thread;
  }
`;
