"""Small skinned figures beyond the first few rows of a crowd."""
import numpy as np
from mali import BODICE, SHORTS
from geometry import Piece, FACE, SKIN, TOP, LEG


def portrait(g):
    # The eyes and mouth are smaller than a few pixels at this distance.
    # Cover their openings so the original portrait can supply both. Keep
    # the neck open where the upper body will meet it.
    edges = np.vstack([g.tri[:,[0,1]],g.tri[:,[1,2]],g.tri[:,[2,0]]])
    _,idx,counts = np.unique(np.sort(edges,axis=1),axis=0,return_index=True,return_counts=True)
    boundary = edges[idx[counts==1]]
    p,uv,ao,tri = g.p,g.uv,g.ao,g.tri
    x,y = p[boundary[:,0],:2].T
    for mask in [y>.918,(y>.863)&(y<.918)]:
        for side in ([-1,1] if np.all(y[mask]>.918) else [0]):
            loop = boundary[mask & ((side*x)>=0)]
            a = loop[:,0]
            assert len(a)>15
            tri = np.vstack((tri,np.column_stack((loop[:,1],a,np.full(len(a),len(p))))))
            p = np.vstack((p,p[a].mean(axis=0)))
            uv = np.vstack((uv,uv[a].mean(axis=0)))
            ao = np.r_[ao,.947]
    head = Piece.create(p,tri,FACE,4,uv,np.maximum(.69,ao))
    return head.reduce(438)


def rows(pieces):
    for g in pieces:
        kind = g.kind[0]
        if kind==FACE:
            yield portrait(g)
        elif kind==SKIN:
            p = g.p+.327*g.deltas[:,0]+.88*g.deltas[:,1]
            p[p[:,1]>.842,1] += .012
            yield Piece.create(p,g.tri,SKIN,g.rig,g.uv,g.ao).reduce(711)
        elif kind in (TOP,BODICE):
            yield g.reduce(437)
        elif kind in (LEG,SHORTS):
            yield g.reduce(276)
