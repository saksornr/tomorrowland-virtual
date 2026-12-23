import {create,globals} from 'webgpu';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {deflateSync,crc32} from 'node:zlib';
Object.assign(globalThis,globals);
const gpu=create([]);
Object.defineProperty(globalThis.navigator,'gpu',{value:gpu,configurable:true});
export const W=process.env.WT||'/home/user/tomorrowland-virtual/.claude/worktrees/agent-a37e069e2739f86a7/';
const {readAsset}=await import(W+'tools/gpu/island.js');
const S='/tmp/claude-0/s/539883421122/scratchpad/dawn/';
export const host={
  read:async n=>{const d=await readAsset(n);return new Uint8Array(d)},
  pixels:async n=>{const f=S+n+'.raw';
    if(!existsSync(f))execFileSync('python3',['-c',`from PIL import Image
im=Image.open('${W}dist/assets/${n}.webp').convert('RGBA').transpose(Image.FLIP_TOP_BOTTOM)
open('${f}','wb').write(im.size[0].to_bytes(4,'little')+im.size[1].to_bytes(4,'little')+im.tobytes())`]);
    const b=readFileSync(f);return {width:b.readUInt32LE(0),height:b.readUInt32LE(4),data:new Uint8Array(b.subarray(8))}}
};
export function png(file,{width,height,data}){
  const raw=Buffer.alloc((4*width+1)*height);for(let y=0;y<height;y++)Buffer.from(data.buffer,4*y*width,4*width).copy(raw,y*(4*width+1)+1);
  const chunk=(t,d)=>{const b=Buffer.concat([Buffer.from(t),d]),o=Buffer.alloc(b.length+8);o.writeUInt32BE(d.length);b.copy(o,4);o.writeUInt32BE(crc32(b)>>>0,b.length+4);return o};
  const h=Buffer.alloc(13);h.writeUInt32BE(width);h.writeUInt32BE(height,4);h.set([8,6,0,0,0],8);
  writeFileSync(file,Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',h),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]));
}
export const {start}=await import(W+'tools/gpu/rays-page.js');
