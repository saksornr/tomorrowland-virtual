// The rig batches all four satellite stages together. Keep the draw order
// and original colours. Update the shared buffers only at handover.
import {stages} from './data.js';

export function programmes(){
  const banks=new Map(stages.map(s=>[s.id,[]]));
  function add(mesh,ids,beams){
    const attrs=mesh.geometry.userData.programme??mesh.geometry.attributes;
    const color=beams?attrs.lamp:attrs.rgb,level=beams?attrs.params:attrs.settings;
    for(let i=0;i<ids.length;){
      const start=i,id=ids[i++];
      while(i<ids.length&&ids[i]===id)i++;
      const stage=stages[id-1];
      if(!stage)continue;
      const data=color.data,offset=start*data.stride;
      banks.get(stage.id).push({start,end:i,color,level,original:data.array.slice(offset,i*data.stride)});
    }
  }
  function change(id,control){
    for(const {start,end,color,level,original} of banks.get(id)??[]){
      const data=color.data;
      data.array.set(original,start*data.stride);
      // Every third head stays lit on the house circuit. Alternate
      // groups of three return to the artist at the first milestone.
      if(control!=='free')for(let i=start;i<end;i++){
        const slot=i-start;
        if(control==='contested'&&slot%6>=3)continue;
        color.setXYZ(i,.31,.59,1);
        level.setY(i,slot%3?0:level.getY(i)*.65);
        level.setZ(i,0);
      }
      data.needsUpdate=true;
    }
  }
  return {add,change};
}
