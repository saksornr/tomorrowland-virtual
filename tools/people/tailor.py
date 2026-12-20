"""Grade clothing around each body, then cut, sew and skin it."""
import numpy as np
from scipy.spatial import cKDTree
from geometry import (SKIN, TOP, TRIM, LEG, SEAM, Piece, triangles, ease,
                      unit, cavity, smooth, normals)
from head import remap
from sewing import sewn


def split(p,t):
    e = np.sort(t[:,[[0,1],[1,2],[2,0]]].reshape(-1,2),axis=1)
    new,index = np.unique(e,axis=0,return_inverse=True)
    a,b,c = t.T
    d,f,g = (index.reshape(-1,3)+len(p)).T
    tri = np.vstack([np.column_stack(v) for v in ((a,d,g),(d,b,f),(g,f,c),(d,f,g))])
    return new,tri


def clip(data,tri,level):
    # Interpolate weights and original UVs at every cut. Reuse an edge's
    # new vertex across the two incident triangles so cuffs stay welded.
    ok = level < 0
    active = ok[tri].sum(axis=1)
    inside = tri[active==3]
    edge = {}
    points = []
    hem,fragments = [],[]
    for face in tri[(active>0)&(active<3)]:
        ring,ends = [],[None,None]
        for i,x in enumerate(face):
            y = face[(i+1)%3]
            if ok[x]:
                ring.append(x)
            if ok[x] != ok[y]:
                key = min(x,y),max(x,y)
                if key not in edge:
                    edge[key] = len(data)+len(points)
                    w = level[x]/(level[x]-level[y])
                    points.append((1-w)*data[x]+w*data[y])
                ring.append(edge[key])
                # Leave first and enter second on every cut triangle.
                # The sewn rim then has one consistent outward normal.
                ends[0 if ok[x] else 1] = edge[key]
        hem.append(ends)
        fragments.append(ring[:3])
        if len(ring)==4:
            fragments.append([ring[0],ring[2],ring[3]])
    all_data = np.vstack((data,points))
    out = np.vstack((inside,fragments))
    return all_data,out,np.array(hem)


def refine(piece,zone):
    # Red/green subdivision over a restricted patch, leaving the neck
    # edge and finger charts intact on the original vertex loops.
    tri = piece.tri
    edge = tri[:,[[0,1],[1,2],[2,0]]]
    active = zone[edge].all(axis=2)
    new,inv = np.unique(np.sort(edge[active],axis=1),axis=0,return_inverse=True)
    mid = np.full_like(tri,-1)
    mid[active] = inv+len(piece.p)
    count = active.sum(axis=1)
    parts = [tri[count==0],mid[count==3]]
    for i in range(3):
        j,k = (i+1)%3,(i+2)%3
        def append(mask,*cols):
            parts.append(np.column_stack(cols)[mask])
        a,b,c = tri[:,[i,j,k]].T
        d,e,f = mid[:,[i,j,k]].T
        append(count==3,a,d,f)
        one = (count==1)&active[:,i]
        append(one,a,d,c)
        append(one,d,b,c)
        two = (count==2)&~active[:,j]
        append(two,a,d,f)
        append(two,d,b,c)
        append(two,c,f,d)
    def extend(values):
        return np.concatenate([values,values[new].mean(axis=1)])
    return Piece.create(extend(piece.p),np.vstack(parts),SKIN,extend(piece.rig),
                        extend(piece.uv),delta=extend(piece.deltas))


def extract(full,faces):
    ids,inv = np.unique(faces,return_inverse=True)
    return full[ids],inv.reshape(-1,3)


def seam(data,loop,fine,kind):
    # Roll the binding inwards to meet the skin exactly. Duplicate
    # outer points for the change in fabric normal along the piping.
    ids,pairs = np.unique(loop,return_inverse=True)
    a,b = pairs.reshape(-1,2).T
    panel = data[ids]
    edge = panel[:,:3]
    n = unit(panel[:,3:6])
    levels = [1.,1.19,.83,0.,-.12] if fine else [1.,0.]
    p = [edge+n*layer*panel[:,6:7] for layer in levels]
    quads = [np.column_stack([a,b,b+len(ids),a+len(ids)])+j*len(ids)
             for j in range(len(levels)-1)]
    rig = np.tile(panel[:,7:26],(len(levels),1))
    shade = np.repeat(np.linspace(1,.46,len(levels)),len(ids))
    return Piece.create(np.vstack(p),triangles(np.vstack(quads)),kind,rig,ao=shade)


def cuts(s, original):
    # Signed distances to neck, hem, cuff and waistband in the relaxed
    # pose. Sleeve lengths are measured down the upper arm, not vertically.
    x,y,z = original.T
    x = np.abs(x)
    sleeve = [.086,0,.132,.097,0,.062,.106,0][s.cut]
    low = [.518,.525,.51,.527,.555,.511,.541,.532][s.cut]
    depth = [.015,.044,.017,.048,.058,.028,.007,.019][s.cut]
    end = [.094,.334,.282,.342,.367,.081,.321,.126][s.cut]
    front = ease((-z+.016)/.072)
    # A round rib collar, relaxed tanks, an open camp shirt, a high
    # jersey and a fitted scoop all follow different neckline curves.
    width = [.049,.071,.058,.064,.076,.064,.044,.051][s.cut]
    arc = np.sqrt(np.maximum(0.,1-(x/width)**2))
    v = arc if s.cut not in (3,5) else np.maximum(0.,1-x/width)
    neck = y-(.839-.006*arc-.005*front-depth*front*v)
    seam = y-low+.0057*np.cos(x*39+y*13+z*27+s.cut)
    sx,sy,_ = s.joint['l-shoulder']
    if sleeve:
        cut = (x-sx)*.674-(y-sy)*.739-sleeve
        cuff = np.minimum(cut,x-.132)
        cuff = np.maximum(cuff,np.minimum(x-.198,.713-y))
    else:
        band = {1:.819,4:.785,7:.704}[s.cut]
        cuff = x-(sx*band+.059*ease((.788-y)/.107))
    upper = np.maximum.reduce((neck,cuff,-seam))
    belt = .577 if s.cut in (4,6) else .562
    lower = np.maximum.reduce((y-belt,end-y,np.minimum(x-.126,y-.488)))
    return upper,lower


def drape(s, weights):
    q = np.array(s.faces['helper-tights'])
    ids,tri = remap(q)
    p = s.p[ids]
    w = weights[ids]
    edges,tri = split(p,tri)
    p,w = (np.vstack([a,a[edges].mean(axis=1)]) for a in (p,w))
    K = smooth(tri,len(p))
    for _ in range(3):
        p = p*.22+.78*(K@p)
        w = w*.54+.46*(K@w)
    # Push fabric away from the base layer. Smooth the space between
    # neighbouring folds at the chest and hang fabric freely at the waist.
    n = normals(p,tri)
    X,y,z = p.T
    x = np.abs(X)
    span = ease((y-.5)/.13)*(1-ease((y-.726)/.073))*(1-ease((x-.101)/.032))
    waist = (1-ease((y-.54)/.15))*(1-ease((x-.115)/.038))
    loose = .41 if s.cut == 9 else [1.,.62,1.16,.97,.52,.91,.881,.66][s.cut]
    inset = (.0091+.0024*loose+.0067*waist+.0031*span)*loose
    sleeve = ease((x-.098)/.046)*ease((y-.501)/.071)
    inset = inset*(1-sleeve)+(.0098+.0031*loose)*sleeve
    height = (y-.666)*25
    a = np.arctan2(X,-z)
    crinkle = (.0017*np.sin(8*a+height*.89)+.0011*np.cos(14*a-height*1.3)
               +.00068*np.sin(22*a-height*.41))
    hem = np.cos(y*115+X*34+np.sin(6*a)*.69)
    diagonal = np.sin(y*146+X*57+np.sin(a*3)*1.6+s.cut)
    fold = crinkle*ease((y-.457)/.066)+waist*(.0026*hem+crinkle*.4+.0017*diagonal)
    fold += .0022*np.sin(X*158+y*137+s.cut)*sleeve
    top = p+n*(inset+fold*loose)[:,None]
    # Keep the silhouette round in front while the fabric bridges hollows.
    center = (1-ease(x/.055))*ease((-z-.039)/.025)*span
    top[:,2] -= center*(.0045+.0031*s.female)
    top[:,0] *= 1+.044*waist*loose
    top[:,1] -= (.014+.004*np.sin(X*41+z*33+s.cut))*waist*loose
    # A shirt spans the pelvis in one piece, retaining its hem during
    # long strides. Do not attach its centre line to either trouser leg.
    rise = ease((.597-y)/.098)
    leg_weights=w.copy()
    for k in [9,16]:
        release = w[:,k]*rise*.464
        w[:,k] -= release
        w[:,0] += release
    # Pants have a different grain direction and smaller cuff folds.
    crease = np.sin(y*122+X*37+z*29)*(.001+.00159*(1-ease(abs(y-.288)/.114)))
    crease += .0017*np.sin(a*18-y*59)
    leg = p+n*(.0052+.0028*ease((.441-y)/.138)+crease)[:,None]
    return p,tri,w,top,leg,leg_weights


def panel(s,original,tri,w,p,level,kind,fine):
    data = np.hstack([p,original,w,normals(p,tri)])
    cloth,faces,edge = clip(data,tri,level)
    ids,t = np.unique(faces,return_inverse=True)
    t = t.reshape(-1,3)
    pos = cloth[ids,:3]
    rig = cloth[ids,6:-3]
    x,y,z = cloth[ids,3:6].T
    dist = cKDTree(cloth[edge.ravel(),:3]).query(pos)[0]
    panel_uv = np.column_stack((dist, np.sign(x)*np.maximum(0.,np.abs(x)-.083)))
    ao = cavity(pos,t,.044,.453)
    ao *= 1-.139*(1.-ease(dist/.011))
    main = Piece.create(pos,t,kind,rig,panel_uv,ao)
    full = (3620 if kind==TOP else 2940)
    yield main.reduce(full if fine else full*.31,True)
    # Roll the cut edge inwards and add a narrow binding. Its outer lip
    # receives a second line of stitches in the material shader.
    seam = TRIM if kind==TOP else SEAM
    ids,pairs = np.unique(edge,return_inverse=True)
    outer = cloth[ids,:3]
    normal = unit(cloth[ids,-3:])
    if not fine:
        layers = [(0,.0008),(.62,-.007)]
    else:
        layers = [(0,.0012),(.38,.00091),(1,-.0032),(1.2,-.012)]
    count = len(ids)
    q,dye,strip = [],[],[]
    for j,(v,amount) in enumerate(layers):
        q.extend(outer+normal*amount)
        dye.extend([1.-.36*v]*count)
        if j:
            a,b = pairs.reshape(-1,2).T+(j-1)*count
            strip.extend(np.column_stack([a,b,b+count,a+count]))
    R = np.tile(cloth[ids,6:-3],(len(layers),1))
    yield Piece.create(np.array(q),triangles(np.array(strip)),seam,R,ao=np.array(dye))


def clothes(s,weights,fine):
    p,tri,w,shirt,pants,leg_weights = drape(s,weights)
    upper,lower = cuts(s,p)
    yield from panel(s,p,tri,w,shirt,upper,TOP,fine)
    yield from sewn(s,shirt,tri,w,fine)
    yield from panel(s,p,tri,leg_weights,pants,lower,LEG,fine)
