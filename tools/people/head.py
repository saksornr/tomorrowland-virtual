"""Eyelid boundaries, moving lash lines, facial muscle poses and teeth."""
import numpy as np
from geometry import (Piece, FACE, CAVITY, TEETH, LASH, TONGUE, EYE,
                      ease, unit, triangles, cavity, smooth)
from loops import Loops
from contours import contour_reduce


def expressions(s):
    expr = s.expression
    smile = (.891*expr('mouth-corner-puller') + .201*expr('mouth-upward-retraction') +
             .659*expr('mouth-elevation') + .073*expr('mouth-part-later'))
    speech = .442*expr('mouth-open') + .374*expr('mouth-part-later')
    blink = np.zeros_like(smile)
    for side in ('left','right'):
        blink += expr('eye-'+side+'-closure')*.87
        smile += .083*expr('eye-'+side+'-slit')
        speech += .58*expr('eyebrows-'+side+'-up')
    return np.stack((smile,speech,blink),1)


def eye(s, rim, side, delta, fine):
    # A curved patch stitched directly to the lid loops. Its surface
    # closes with the lids. The iris shader samples in eye space so that
    # the lid moves over the pupil and never compresses its texture.
    p = s.p[rim]
    d = delta[rim]
    center = (p[0]+p[15])*.5
    center[2] -= .00025
    dc = (d[0]+d[15])*.5
    rings = 4 if fine else 2
    span = len(rim)
    q,changes,uv,faces = [],[],[],[]
    for j in range(rings):
        t = 1-j/rings
        rows = center[None,:]*(1-t)+p*t
        rows[:,2] -= .00172*t*(1-t)
        q.extend(rows)
        changes.extend(dc[None,:,:]*(1-t)+d*t)
        uv.extend(np.tile(center[:2],(span,1)))
        for i in range(span):
            b = j*span+i
            c = j*span+(i+1)%span
            if j == rings-1:
                faces.append([b,c,rings*span])
            else:
                faces.extend([[b,c,b+span],[c,c+span,b+span]])
    q.append(center)
    changes.append(dc)
    uv.append(center[:2])
    tri = np.array(faces)
    if side<0:
        tri = tri[:,::-1]
    clear = np.repeat(np.linspace(.275,1,rings),span)
    yield Piece.create(np.array(q),tri,EYE,4,np.array(uv),np.r_[clear,1.],np.array(changes))
    # Wetline and lashes run along the upper lid all the way to the
    # temple. Put the lash roots on the skin side of the eye rim.
    arch = np.r_[22:28,0:10]
    a = p[arch].copy()
    a[:,2] -= .00047
    a[:,1] -= .00014
    start = a.copy()
    start[:,2] -= .00051
    u = np.linspace(0,1,len(a))
    width = (.00014 if fine else .00025)+(.00026+.00016*s.female)*np.sin(u*np.pi)
    end = start+np.column_stack((.0009*side*u**3,width,-width))
    ind = np.arange(len(a)-1)
    tri = np.column_stack((ind,ind+1,ind+len(a)+1,ind+len(a)))
    yield Piece.create(np.vstack([start,end]),triangles(tri),LASH,4,
                       delta=np.vstack([d[arch],d[arch]]))
    if fine:
        # Sparse tapered fans at the outer corners break the eye line.
        roots = np.linspace(3,13.94,19)
        q,change = [],[]
        for i,r in enumerate(roots):
            j = int(r)
            t = r-j
            v = start[j]*(1-t)+start[j+1]*t
            tip = v+np.array([side*(t*.00033+.0014*r/15),.00072+.0009*t,-.0012-.0014*t])*(.77+.46*s.female)
            q.extend([v+[-.00016,0,0],v+[.00016,0,0],tip])
            change.extend([d[arch[j]]*(1-t)+d[arch[j+1]]*t]*3)
        yield Piece.create(np.array(q),np.arange(len(q)).reshape(-1,3),LASH,4,delta=np.array(change))


def enamel(s, delta, fine):
    # Fit a row of rounded, individually tapered incisors and canines to
    # each dental guide. The lower arch follows the jaw while singing.
    for top in (True,False):
        ids = s.groups['helper-'+('upper' if top else 'lower')+'-teeth']
        sign = 1 if top else -1
        p = s.p[ids]
        tip = p[9]
        front = p[1,2]+(.00067 if top else .00201)
        level = tip[1]+(-.00084 if top else -.00241)
        q,uv,d,tri = [],[],[],[]
        for side in (-1,1):
            outer = 0
            for k,width in enumerate([.0048,.00393,.00362,.00334,.00321]):
                width *= (.91+.063*top)*abs(p[2,0])/.00973
                # Retain the measured arch with small differences in
                # tooth height, tilt and spacing within each quadrant.
                seed = 1.343*s.cut+.987*side+2.385*k+top
                width *= 1.+.026*np.sin(seed)
                high = (.00048 if k==1 else .000071*k)+.000149*np.cos(seed)
                tilt = .000239*np.sin(seed+1.197)
                root = len(q)
                n = 8 if fine else 4
                for j,(height,w,z) in enumerate([(.0,.816,.00017),(.00054,1.043,0),(.0046,1.046,0),(.007,.87,.00052)]):
                    for i in range(n):
                        u = i*2*np.pi/n
                        offset = np.sign(np.sin(u))*abs(np.sin(u))**.62
                        x = outer+width*(.5+.5*w*offset)
                        curve = (.00043 if k==2 else .00022)*offset**2
                        y = level + sign*(height+high+tilt*offset+curve)
                        arch = .021
                        depth = front+arch-np.sqrt(max(1e-5,arch**2-x**2))
                        depth += z+.00113*(1+np.cos(u))+.000091*np.cos(seed)
                        q.append([x*side,y,depth])
                        uv.append([.5*np.sin(u),height*160])
                        d.append(delta[ids[9]])
                        if j:
                            a = root+(j-1)*n+i
                            b = root+(j-1)*n+(i+1)%n
                            r = [a,b,b+n,a+n]
                            tri.append(r if side*sign<0 else r[::-1])
                outer += width
        shade = np.clip(1.09-np.abs(np.array(q)[:,0])*29,.3,1)*(.84 if top else .471)
        yield Piece.create(np.array(q),triangles(np.array(tri)),TEETH,4,np.array(uv),shade,np.array(d))
    if fine:
        t = np.array(s.faces['helper-tongue'])
        ids, local = remap(t)
        # The base follows the throat. Lower the tip with the jaw, a
        # little behind the bottom incisors as a vowel opens.
        p = s.p[ids]+[0,-.0019,.0027]
        lead = 1.-ease((p[:,2]-p[:,2].min())/.031)
        movement = delta[ids].copy()
        jaw = s.groups['helper-lower-teeth'][9]
        movement[:,1] += (.64*lead[:,None])*delta[jaw,1]
        yield Piece.create(p,local,TONGUE,4,delta=movement).reduce(108)


def remap(q):
    index, local = np.unique(q,return_inverse=True)
    return index,triangles(local.reshape(-1,4))


def face_chart(s):
    # Project the neutral pose once. Identify the corners anatomically,
    # making it possible to share the same 32 portraits across physiques.
    p = s.p
    x,y,z = p.T
    rim = p[[13352,13370]].mean(axis=0)
    h = np.interp(y,[p[5162,1]-.027,p[5162,1],p[523,1],p[307,1],rim[1],p[237,1],1.01],
                    [-1.16,-.43,0.,.38,1.,1.42,3.2])
    w = rim[0]
    f = ease((h-.02)/.62)
    width = (p[7195,0]*1.07)*(1-f)+w*f
    # Map over the cheeks, reserving the medial area for nose and lips.
    u = x/width
    u -= np.sign(x)*np.maximum(0,np.abs(u)-1.06)*(.18+.18*(1-f))
    uv = np.column_stack((u,h))
    return uv


def head(s, weights, fine):
    b = Loops(s.faces['body'])
    delta = expressions(s)
    sockets = set()
    for side,a,c,i in ((1,13352,13353,7761),(-1,6756,6757,1069)):
        rim = b.walk(a,c)
        assert len(rim)==28
        sockets.update(b.region(i,rim))
        yield from eye(s,rim,side,delta,fine)
    lip = b.walk(523,7264)
    inner = b.region(540,lip)
    assert len(inner)==418
    quads = np.array(s.faces['body'])
    front = quads[s.head_mask]
    front = front[~np.isin(front,list(sockets)).any(axis=1)]
    oral = np.isin(front,inner).any(axis=1)
    inside,t = remap(front[oral])
    cavity_piece = Piece.create(s.p[inside],t,CAVITY,4,delta=delta[inside])
    yield cavity_piece
    ids,t = remap(front[~oral])
    p = s.p[ids]
    uv = face_chart(s)[ids]
    occ = cavity(p,t,.019,.841)
    k = smooth(t,len(ids))
    occ = .56*occ+.44*(k@occ)
    skin = Piece.create(p,t,FACE,weights[ids],uv,occ,delta[ids])
    x,y = np.abs(uv[:,0]),uv[:,1]
    articulate = ((x<1.13)&(np.abs(y)<.096))|((np.abs(x-1.)<.49)&(np.abs(y-1.)<.085))
    yield skin if fine else contour_reduce(skin,2000,articulate)
    yield from enamel(s,delta,fine)
