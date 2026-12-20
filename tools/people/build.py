"""Build the clothed festival cast from MakeHuman's CC0 core data."""
import argparse
import gzip
import json
import struct
from pathlib import Path
import numpy as np
from mesh import Studio
from geometry import joint_weights, FACE, SKIN
from contours import join_neck
from head import head
from scalp import measure
from tailor import clothes
from anatomy import anatomy
from phrases import capture
from rows import rows
from mali import couture, likeness
from cj import sculpt_cj, shoulder_weights, streetwear

# Cut, shape interpolation, build, mass. Each cut takes many different
# prints, grooms, heights, accessories, face maps and movement clips.
CAST = [
    (False,(.71,.18,.11), .40,.08),
    (False,(.12,.16,.72), .54,.01),
    (False,(.26,.61,.13), .13,.23),
    (False,(.50,.22,.28), .25,.40),
    (True,(.76,.15,.09), .16,.09),
    (True,(.14,.15,.71), .25,.17),
    (True,(.16,.68,.16), .07,.01),
    (True,(.51,.16,.33), .18,.35),
    (True,(.095,.815,.09), .18,.123),
    (False,(.079,.05,.871), .807,.075),
]


def joints(s):
    result = {'ear': s.p[12028].round(6).tolist()}
    for name, loc in s.joint.items():
        if name.startswith('r-') or 'toe' in name or 'lid' in name or 'tongue' in name:
            continue
        result[name.removeprefix('l-')] = loc.round(6).tolist()
    return result


def pack(pieces, chunks, weld=True):
    pos,tri = [],[]
    total = 0
    panels = [g for g in pieces if g.kind[0] in (FACE,SKIN)]
    joined = dict(zip(map(id,panels),join_neck(panels))) if weld else {}
    for piece in pieces:
        pos.append(piece.storage(joined.get(id(piece))))
        tri.append(piece.tri+total)
        total += len(piece.p)
    assert total < 65536
    index = np.concatenate(tri).astype('<u2')
    chunks.extend([np.concatenate(pos).tobytes(),index.tobytes()])
    return [total,index.size]


def build(root, count, mocap):
    s = Studio(root)
    chunks,people = [],[]
    base = joint_weights(s)
    for i, row in enumerate(CAST[:count]):
        weights = base
        s.shape(*row)
        s.female = row[0]
        s.cut = i
        if i == 8:
            likeness(s)
        elif i == 9:
            sculpt_cj(s)
            weights = shoulder_weights(s,base)
        s.head_mask = s.p[np.array(s.faces['body']),1].max(axis=1)>.856
        actor = dict(joints=joints(s),cut=i,female=row[0],scalp=measure(s),shapes=[])
        for fine in [True,False]:
            pieces = list(head(s,weights,fine))
            if i == 8:
                pieces.extend(couture(s,weights,fine))
            elif i == 9:
                pieces.extend(streetwear(s,weights,fine))
            else:
                pieces.extend(anatomy(s,weights,fine))
                pieces.extend(clothes(s,weights,fine))
            actor['shapes'].append(pack(pieces,chunks))
        actor['shapes'].append(pack(list(rows(pieces)),chunks,False))
        print(i,actor['shapes'],flush=True)
        people.append(actor)
    chunks.append(capture(mocap))
    meta = json.dumps({'version':3, 'people':people},separators=(',',':')).encode()
    meta += b' '*(-len(meta)%4)
    data = struct.pack('<I',len(meta))+meta+b''.join(chunks)
    return gzip.compress(data, compresslevel=7, mtime=0)


if __name__ == '__main__':
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('root',type=Path)
    args.add_argument('--mocap',type=Path,default=Path('moves/cmu.h5'))
    args.add_argument('--count',type=int,default=len(CAST))
    args.add_argument('--output',type=Path,default=Path(__file__).resolve().parents[2]/'dist/assets/people.bin')
    opts = args.parse_args()
    data = build(opts.root, opts.count, opts.mocap)
    opts.output.write_bytes(data)
    print(opts.output.name,len(data))
