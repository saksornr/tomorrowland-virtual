"""Visible anatomy only. Curl the fingers before collapsing the arm rig."""
import numpy as np
from scipy.spatial.transform import Rotation
from geometry import SKIN, Piece, ease, cavity, unit
from contours import contour_reduce
from tailor import cuts
from head import remap

# Fingertip goals around the right edge of a portrait-oriented handset,
# measured in the local wrist frame, millimetres per metre of height.
HOLD = [
    [(-15,30,34),(-23,49,39),(-29,62,31)],
    [(-15,79,11),(-31,80,10),(-44,73,13)],
    [(-19,73,3),(-36,69,6),(-47,60,11)],
    [(-18,65,-9),(-31,58,-6),(-43,45,4)],
    [(-13,52,-19),(-22,46,-12),(-36,37,-3)]
]


def grasp(s,j,axes,bones,finger,delta):
    base = j('hand')
    tip = bones[0][0]
    for k,(location,influence) in enumerate(bones):
        toward = base+np.array(HOLD[finger-1][k])@axes*.001
        bone = j(f'finger-{finger}-{k+2}')-location
        direction = unit(toward-tip)
        axis = np.cross(unit(bone),direction)
        angle = np.arccos(np.clip(unit(bone)@direction,-1,1))
        rotate = Rotation.from_rotvec(unit(axis)*angle).as_matrix()
        ids = np.nonzero(influence)[0]
        point = (s.p[ids]-location)@rotate.T+tip
        delta[ids,2] += influence[ids,None]*(point-s.p[ids])
        tip = tip+direction*np.linalg.norm(bone)


def hands(s):
    delta = np.zeros((len(s.p),3,3))
    chart = np.zeros((len(s.p),2))
    chart[:,1] = -.25
    for side,letter in [(-1,'R'),(1,'L')]:
        j = lambda key:s.joint[letter.lower()+'-'+key]
        across = unit(j('finger-2-1')-j('finger-5-1'))
        down = unit(.5*(j('finger-3-1')+j('finger-4-1'))-j('hand'))
        normal = unit(np.cross(down,across))
        direction = unit(np.cross(normal,down))
        # Keep the distance from the wrist on the skin. Both the textile
        # band's contact shadow and the knuckles then follow its movement.
        fore = unit(j('elbow')-j('hand'))
        rel = s.p-j('hand')
        region = (np.linalg.norm(rel,axis=1)<.154)&(side*s.p[:,0]>.139)
        chart[region,1] = -rel[region]@fore
        for finger in range(1,6):
            axis = direction*side if finger!=1 else unit(-side*normal-.118*down)
            bones = []
            for k in range(1,4):
                location = j(f'finger-{finger}-{k}')
                influence = s.weights[f'finger{finger}-{k}.{letter}']
                bones.append((location,influence))
            # A soft signed contour over the dorsal tip. Project the plate
            # using the last phalanx, independently of all finger poses.
            base,influence = bones[-1]
            final = j(f'finger-{finger}-4')-base
            length = np.linalg.norm(final)
            distal = final/length
            dorsal = side*normal if finger!=1 else -down+.19*side*normal
            z = unit(dorsal-distal*(distal@dorsal))
            x = np.cross(distal,z)
            edge = (influence>.5)&(np.linalg.norm(s.p-base,axis=1)<.033)
            patch = (s.p[edge]-base)/length
            a,b,c = patch@x,patch@distal,patch@z
            width = .211 if finger!=1 else .237
            radius = (abs((a-np.median(a))/width)**3+abs((b-.655)/.288)**3)**(1/3)
            chart[edge,0] = np.clip(1.51-radius,.0,1)*ease((c-.024)/.058)
            if finger==2:
                # Ease the webbing between the straight index and the
                # curled middle finger. The negative part of the nail
                # channel has room for the full skinning weight.
                pointer = np.sum([w for _,w in bones],axis=0)
                zone = pointer>.001
                chart[zone,0] = -ease(pointer[zone]/.556)-chart[zone,0]
            if side>0:
                grasp(s,j,np.array([normal,down,direction]),bones,finger,delta)
            for pose,amount in enumerate((1.,.5)):
                total = np.eye(3)
                shift = np.zeros(3)
                for i,(location,influence) in enumerate(bones):
                    ids = np.nonzero(influence)[0]
                    turn = ([.445,.542,.562] if finger==1 else [1.178,1.454,.982])[i]
                    rot = Rotation.from_rotvec(axis*amount*turn).as_matrix()
                    shift += total@(location-rot@location)
                    total = total@rot
                    target = s.p[ids]@total.T+shift
                    delta[ids,pose] += influence[ids,None]*(target-s.p[ids])
    delta[:,1] -= .5*delta[:,0]
    return chart,delta


def refine_hands(piece):
    # One local Loop subdivision on the hands seen from behind the eyes.
    # Split by *edge*, including the last row by the wrist, so even the
    # curled and phone-holding shapes remain watertight at that boundary.
    p,tri = piece.p,piece.tri
    held = piece.uv[:,1] > -.012
    corners = tri[:,[[0,1],[1,2],[2,0]]]
    split = held[corners].all(axis=2)
    edges,inv = np.unique(np.sort(corners[split],axis=1),axis=0,return_inverse=True)
    ids = np.zeros_like(tri)
    ids[split] = inv+len(p)
    full = split.all(axis=1)
    triangles = [tri[~split.any(axis=1)],ids[full]]
    for i in range(3):
        j,k = (i+1)%3,(i+2)%3
        triangles.append(np.stack((tri[full,i],ids[full,i],ids[full,k]),1))
        single = split[:,i]&~full
        triangles.append(np.stack((tri[single,i],ids[single,i],tri[single,k]),1))
        triangles.append(np.stack((tri[single,j],tri[single,k],ids[single,i]),1))
    opposite = tri[:,[2,0,1]][split]
    influence = ease((piece.uv[:,1]+.012)/.026)
    from geometry import smooth
    near = smooth(tri,len(p))

    def refine(a):
        values = a.reshape(len(p),-1)
        middle = np.mean(values[edges],axis=1)
        # Reduce the usual one-eighth weight on each opposite vertex to
        # keep more of the nail contour. Fade the change out at the cuff.
        span = np.zeros_like(middle)
        np.add.at(span,inv,values[opposite]-middle[inv])
        middle += .098*span*influence[edges].min(axis=1)[:,None]
        old = values+.231*influence[:,None]*(near@values-values)
        return np.vstack((old,middle)).reshape((-1,*a.shape[1:]))

    charts = np.vstack((piece.uv,np.mean(piece.uv[edges],axis=1)))
    return Piece.create(refine(p),np.vstack(triangles),SKIN,refine(piece.rig),
                        charts,refine(piece.ao),refine(piece.deltas))


def anatomy(s,weights,fine):
    q = np.array(s.faces['body'])
    upper,lower = cuts(s,s.p)
    x,y,z = s.p.T
    hands_and_arms = (np.abs(x)>.133)&(y>.49)
    shins = (y>.035)&(y<.42)&(lower>-.035)
    neck = (y>.705)&(upper>-.033)
    visible = hands_and_arms|neck|shins
    ids,t = remap(q[visible[q].any(axis=1)&~s.head_mask])
    chart,delta = hands(s)
    p = s.p[ids]
    shade = cavity(p,t,.043,.637)
    shade *= 1-.16*ease((.024-upper[ids])/.032)*ease((p[:,1]-.558)/.151)
    # Retreat the edge of the skin a little below each sleeve and hem.
    from geometry import normals
    bury = ease(-np.where(p[:,1]<.47,lower[ids],upper[ids])/.043)
    # The ribbed sock grows directly out of the calf surface. Preserve
    # the same edge loop at the cuff when the ankle bends in mid stride.
    sock = ease((.154-p[:,1])/.018)
    p = p+normals(p,t)*(.00268*sock-.0031*bury)[:,None]
    piece = Piece.create(p,t,SKIN,weights[ids],chart[ids],shade,delta[ids])
    if fine and s.cut == 0:
        piece = refine_hands(piece)
    yield piece if fine else contour_reduce(piece,2270,p[:,1]>.85)
