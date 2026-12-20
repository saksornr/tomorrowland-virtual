import {T} from './model.js';

// Mirror either hand into one frame measured from the wrist to the
// central knuckles. Work in the rest pose so each fold follows its joint.
export function handFrame(person){
  if(person.palm)return person.palm;
  const joint=name=>new T.Vector3(...person.joints[name]);
  const wrist=joint('hand');
  const across=joint('finger-2-1').sub(joint('finger-5-1'));
  const along=joint('finger-3-1').lerp(joint('finger-4-1'),.5).sub(wrist);
  const unit=1/along.length();
  along.normalize();
  const normal=along.clone().cross(across).normalize();
  across.crossVectors(normal,along);
  const frame=new T.Matrix4().makeBasis(across,along,normal).setPosition(wrist);
  return person.palm=frame.invert().premultiply(new T.Matrix4().makeScale(unit,unit,unit));
}

export const handShader=`
  uniform mat4 palmFrame;
  float channel(float axis,float width){
    return 1.-smoothstep(.0,width,abs(axis));
  }
  // Long extensor tendons emerge from under the wristbands. Vary the
  // position of smaller veins on the left and right, even on one guest.
  void reliefHand(vec3 bind,float nail,float grain,float pore,inout vec3 color,inout float height){
    vec3 p=(palmFrame*vec4(abs(bind.x),bind.yz,1.)).xyz;
    float x=p.x,y=p.y;
    float pixels=1.-smoothstep(.047,.213,length(fwidth(p)));
    float dorsal=smoothstep(-.056,.035,p.z+.419*max(.0,y-.962)+.279*max(.0,y-1.457));
    float side=sign(bind.x);
    float flow=noise(p.xy*vec2(8.3,5.6)+side*16.31)-.5;
    float fine=noise(p.xy*vec2(28.65,67.)+flow*1.41)-.5;
    float sinew=.0,warm=.0,fold=.0,veins=.0,plate=.0;
    float metacarpal=smoothstep(-.415,.368,y)*(1.-smoothstep(.694,1.021,y));
    if(y<1.073){
      float bend=.067*sin(6.72*y+side*.456)+.019*flow;
      float margin=channel(y-.458,.702);
      float line=x+.127-.094*y+bend;
      float branch=x-.131-.224*y+.051*cos(7.*y-side*.436);
      float split=x+.205-.56*y+.017*flow;
      veins=max(channel(line,.038),channel(branch,.032))*.93;
      veins=max(veins,channel(split,.026)*channel(y-.397,.359))*margin*dorsal;
      float taper=.45+.577*clamp(y,.0,1.);
      float fan=(x-.018+.016*flow)/taper;
      float axis=min(min(abs(fan-.349),abs(fan-.099)),min(abs(fan+.099),abs(fan+.296)));
      sinew=(channel(axis,.054)-.398*channel(axis-.073,.061))*metacarpal*dorsal;
      // Palmar creases follow the base of the thumb and the transverse
      // arch of the palm, with a pair of shorter creases at the wrist.
      float inset=.014*flow+.006*fine;
      float lines=channel(x-.317+.254*sin(y*4.59)+inset,.021)*channel(y-.342,.426);
      lines+=channel(y-.632+x*.28-.46*x*x+inset,.023)*channel(x-.086,.386);
      lines+=channel(y-.747+.15*x+.41*x*x+inset,.017)*channel(x+.119,.331);
      lines+=channel(abs(y+.085-.127*x+.014*flow)-.033,.017);
      fold+=lines*(1.-dorsal);
    }
    if(y>.677){
      // Locations of the metacarpal, proximal and distal joints on the
      // four fingers. Vary the arc and the rim for the shorter digits.
      vec4 b=x<-.253?vec4(-.293,.903,1.087,1.218):
        x<-.011?vec4(-.1,.979,1.258,1.48):
        x<.235?vec4(.099,1.021,1.338,1.585):vec4(.36,1.002,1.244,1.445);
      bool thumb=x>.34&&p.z<-.29;
      if(thumb)b=vec4(.722,.439,.669,1.62);
      float tilt=thumb?.61:x<-.253?-.331:x<-.011?-.191:x<.235?-.014:.216;
      float along=y-b.y;
      float away=x-b.x-tilt*max(0.,along);
      float radial=channel(away,.111);
      float peak=along-.029+.034*radial;
      float joint=abs(y-b.z)<abs(y-b.w)?y-b.z:y-b.w;
      joint+=.016*flow+.013*(1.-radial)+.004*fine;
      float back=(.67+.33*dorsal)*radial;
      float creases=channel(joint,.014)+.67*channel(abs(joint)-.027,.011);
      creases+=.246*channel(abs(joint)-.047,.008);
      float roll=(peak+.011*flow+.003*fine);
      float pleat=.693*channel(roll,.018)+.376*channel(abs(roll)-.036,.016);
      float vivid=channel(joint,.134)+channel(peak,.188);
      warm=vivid*(.439+.551*radial)*smoothstep(.684,.823,y);
      fold+=back*(creases+.813*pleat);
      plate=nail*smoothstep(.107,.173,y-b.w);
      sinew+=.82*radial*dorsal*channel(peak,.127);
    }
    float tint=pixels*(1.-nail);
    color*=1.+tint*(.033*grain+.037*flow+.039*fine+.051*pore-.049);
    color*=1.+tint*(.052*sinew-.132*fold);
    color*=vec3(1.)-vec3(.079,.023,.002)*veins*tint;
    color*=vec3(1.)+vec3(.027,-.096,-.074)*warm*tint;
    color=mix(color,vec3(.955,.831,.747),.222*plate*pixels);
    height+=tint*(.000069*sinew+.000033*veins-.000036*fold+.000011*fine+.000048*warm);
  }
`;
