import {T,random,cos,sin,TAU,clamp} from './model.js';

// One shared atlas for all the locks. Each fibre follows a bundle with a
// slight independent bend, a taper and a different end point. Keep
// coverage, dye and highlight offset together through mip filtering.
let atlas;
export function fibres(){
  if(atlas)return atlas;
  const w=96,h=192,styles=4;
  const field=new Uint8Array(w*styles*h*4);
  const r=random(5737);
  for(let tile=0;tile<styles;tile++){
    for(let i=0;i<17;i++){
      const center=(i+r(.18,.82))/17;
      const start=r(.038,.182),end=r(.53,1.);
      const wave=r(0,TAU),bow=r(-.115,.115);
      const sway=r(.024,.067),frequency=r(2.,6.);
      const tone=r(.34,.76),offset=r(.28,.687);
      const count=3+Math.round(6*sin(center*Math.PI));
      for(let k=0;k<count;k++){
        const x0=center+r(-.069,.069);
        const y0=Math.floor(h*(.082-start*r(.06,1.)));
        const y1=Math.min(h,Math.floor(h*(end+r(-.057,.34))));
        const shift=r(-.062,.062),phase=r(-1.,1.);
        const melanin=clamp(tone+r(-.217,.227));
        const shine=clamp(offset+r(-.148,.148));
        const width=r(.586,.949);
        for(let y=Math.max(0,y0);y<y1;y++){
          const t=y/h;
          const bend=t*(1.-t);
          const line=x0+shift*t+bow*bend+sway*bend*sin(wave+t*frequency+phase);
          const x=(line-.5)*w*(.921+.048*cos(wave+3*t))+.5*w;
          const feather=clamp(Math.min(y-y0,y1-y)/13);
          const radius=width*feather;
          for(let p=Math.floor(x);p<=Math.ceil(x);p++){
            if(p<1||p>=w-1)continue;
            const mix=clamp(radius+.428-Math.abs(p-x));
            const index=4*(w*(y*styles+tile)+p);
            const a=(1.-mix)*field[index];
            field[index]=a+mix*255;
            field[index+1]=(1.-mix)*field[index+1]+mix*255*melanin;
            field[index+2]=(1.-mix)*field[index+2]+mix*255*shine;
            field[index+3]=255;
          }
        }
      }
    }
  }
  atlas=new T.DataTexture(field,w*styles,h,T.RGBAFormat);
  atlas.generateMipmaps=true;
  atlas.magFilter=T.LinearFilter;
  atlas.minFilter=T.LinearMipMapLinearFilter;
  atlas.anisotropy=4;
  atlas.needsUpdate=true;
  return atlas;
}
