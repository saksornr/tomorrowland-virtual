"""Mali's lined silver halter, dance shorts and hand-set costume jewellery.

Work in bind space in fractions of standing height. Cut the exposed mesh
and the fabric from the same fitted pattern. There is no undressed body
under the bodice or shorts, even when viewed up close in motion.
"""
import numpy as np
from scipy.spatial import cKDTree, ConvexHull
from geometry import Piece, SKIN, cavity, normals, smooth, triangles, unit, ease
from head import remap
from anatomy import hands, refine_hands
from contours import contour_reduce
from tailor import clip
from sewing import Front

BODICE, SHORTS, BINDING, SILVER, STONE, DROP, SATIN = range(38,45)
SKIRT = 46


def likeness(s):
    # Sculpt the same eyelid space for the shut, open and smiling poses.
    # Moving every corresponding target keeps the tear line sealed.
    x,y,z = s.p.T
    x = np.abs(x)
    eye = (1-ease((np.abs(x-.0184)-.006)/.011))*(1-ease((np.abs(y-.92646)-.003)/.011))
    eye *= ease((-z-.041)/.019)
    # Keep a gentle upturn at the outer canthus. Raising the inside
    # corner and lowering the temple preserves the apex and tear duct.
    corner = np.clip((.0184-x)/.007,-1,1)
    lip = (1-ease((np.abs(y-.886)-.005)/.011))*ease((-z-.048)/.013)
    lip *= 1-ease((x-.013)/.016)
    aperture = .217+.082*(1-ease(np.abs(corner)*1.4))
    muscle = s.expression
    def expression(key):
        move = muscle(key)
        move[:,1] *= 1+aperture*eye-.103*lip
        move[:,0] *= 1+.089*eye+.098*lip
        return move
    s.expression = expression
    s.p[:,1] += (aperture*(y-.92646)+.00045+.00079*corner)*eye
    s.p[:,0] += .089*eye*(x-.0184)*np.sign(s.p[:,0])
    nose = (1-ease((np.abs(y-.904)-.004)/.015))*(1-ease((x-.006)/.011))*ease((-z-.058)/.01)
    s.p[:,0] *= 1-.113*nose
    s.p[:,1] += .001*nose
    # Shorten the resting opening and ease the cheek into a half-smile.
    s.p[:,0] *= 1+.098*lip
    s.p[:,1] += lip*(.00068*ease(x/.013)-.103*(y-.886))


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


def fitted(s,weights,fine):
    q = np.array(s.faces['body'])
    ids,tri = remap(q[(s.p[q,1].max(axis=1)>.073)&~s.head_mask])
    chart,delta = hands(s)
    piece = Piece.create(s.p[ids],tri,SKIN,weights[ids],chart[ids],delta=delta[ids])
    if fine:
        piece = refine_hands(piece)
    else:
        # Keep the body pattern dense at the neckline and the belt, but
        # simplify the hands, elbows and calves for the shadow silhouette.
        x,y,z = piece.p.T
        preserve = ((np.abs(x)<.124)&(y>.398)&(y<.795))|(y>.841)
        piece = contour_reduce(piece,4780,preserve)
    for pass_index in range(2 if fine else 1):
        x,y,z = piece.p.T
        zone = (np.abs(x)<.139)&(y>.376)&(y<.84)
        if pass_index:
            zone &= (y>.646)&(y<.804)&(z<-.018)
        piece = refine(piece,zone)
    p = piece.p
    K = smooth(piece.tri,len(p))
    for _ in range(4 if fine else 2):
        x,y,z = p.T
        smoothness = (1-ease((np.abs(x)-.098)/.04))*ease((y-.389)/.057)*(1-ease((y-.803)/.035))
        strength = .29+.56*ease((y-.642)/.047)
        p += (K@p-p)*(strength*smoothness)[:,None]
        piece.rig += (K@piece.rig-piece.rig)*(.29*smoothness)[:,None]
    # The dress form has a curved waist, a lightly flared hip line and
    # deep, shaped cups. Ease the material over the sternum and side seam.
    X,y,z = p.copy().T
    x = np.abs(X)
    waist = np.exp(-((y-.626)/.066)**2)
    hip = np.exp(-((y-.509)/.067)**2)
    torso = (1-ease((x-.112)/.025))*(1-ease((y-.773)/.058))
    p[:,0] *= 1+(.046*hip-.071*waist)*torso
    p[:,2] += (z+.021)*(.059*hip-.054*waist)*torso
    front = ease((-z-.014)/.04)*(1-ease((x-.088)/.023))*(1-ease((y-.787)/.039))
    shaping = ((x-.044)/.045)**2+((y-.731)/.045)**2
    cup = np.exp(-.92*shaping**1.37)*front
    p[:,2] -= .048*cup
    p[:,0] += X*.189*front*np.exp(-((y-.728)/.048)**2)*ease(x/.078)
    # Ease the tension across the whole panel. Expand on a radius so
    # the side profile turns under smoothly rather than pinching the tip.
    centre = np.column_stack([np.sign(X)*.047,np.full(len(X),.729),np.full(len(X),-.074)])
    scale = np.array([.052,.054,.056])
    normal = (p-centre)/scale
    distance = np.linalg.norm(normal,axis=1)
    spread = ease((-p[:,2]-.053)/.034)*ease(x/.016)
    spread *= 1-ease((distance-.971)/.369)
    p += normal*scale*((1.-distance)*spread*.91/np.maximum(.15,distance))[:,None]
    for _ in range(4):
        p += (K@p-p)*(.217*spread)[:,None]
    # Darts and diagonal gathers below the belt, with an uninterrupted
    # central seam. The shell bears all the garment's skinning weights.
    folds = np.sin(263*y+61*x+29*z+np.sin(52*x)*1.01)
    pleat = np.sin(289*x+46*y+np.sin(63*y))
    short = ease((.567-y)/.045)*ease((y-.37)/.073)*(1-ease((x-.114)/.022))
    support = (1-ease((x-.084)/.021))*ease((-z-.014)/.031)
    support *= ease((y-.668)/.036)*(1-ease((y-.739)/.02))
    p[:,2] -= .005*support*(1-ease(x/.019))
    p += normals(p,piece.tri)*((.002+.00087*folds+.00037*pleat)*short*ease(x/.044))[:,None]
    return piece


def cuts(p):
    X,y,z = p.T
    x = np.abs(X)
    front = ease((-z-.012)/.048)
    # A plunging neckline that rises to a pair of narrow straps, an
    # arched lower edge and a pointed inset waistband in front.
    centre = ease((x+.002)/.054)
    rise = .711+.072*centre-.055*ease((x-.053)/.046)
    top = .724+(rise-.724)*front
    base = .679-.028*(1-ease(x/.055))*front+.0022*np.cos(x*76.)
    upper = np.maximum.reduce((y-top,base-y,x-.104))
    waist = .558+.009*ease(x/.102)-.021*front*(1-ease(x/.096))
    leg = .405+.011*ease(x/.112)+.006*front
    shorts = np.maximum.reduce((y-waist,leg-y,x-.137))
    return upper,shorts


def extract(full,faces):
    ids,inv = np.unique(faces,return_inverse=True)
    return full[ids],inv.reshape(-1,3)


def seam(data,loop,fine):
    # Roll the silver binding inwards to meet the skin exactly. Duplicate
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
    return Piece.create(np.vstack(p),triangles(np.vstack(quads)),BINDING,rig,ao=shade)


def panels(piece,fine):
    p,t = piece.p,piece.tri
    bodice,shorts = cuts(p)
    n = normals(p,t)
    rise = np.where(p[:,1]>.61,.0021,.0018)
    data = np.column_stack([p,n,rise,piece.rig,piece.uv,piece.deltas.reshape(-1,9)])
    outer,exposed,_ = clip(data,t,-np.minimum(bodice,shorts))
    body,tb = extract(outer,exposed)
    surface = body[:,:3]
    ao = cavity(surface,tb,.042,.634)
    level = np.minimum(*cuts(surface))
    ao *= .82+.18*ease(level/.009)
    uv = body[:,26:28]
    skin = Piece.create(surface,tb,SKIN,body[:,7:26],uv,ao,body[:,28:].reshape(-1,3,3))
    if fine:
        skin = contour_reduce(skin,32500,(surface[:,1]>.843)|(uv[:,1]>-.034))
    else:
        skin = contour_reduce(skin,3480,surface[:,1]>.843)
    yield skin
    for level,kind in [(bodice,BODICE),(shorts,SHORTS)]:
        full,faces,loop = clip(data,t,level)
        fabric,tf = extract(full,faces)
        p = fabric[:,:3]+unit(fabric[:,3:6])*fabric[:,6:7]
        dist = cKDTree(full[loop.ravel(),:3]).query(fabric[:,:3])[0]
        pattern = np.column_stack((dist,np.zeros(len(p))))
        shade = cavity(p,tf,.034,.489)*(.85+.15*ease(dist/.006))
        panel = Piece.create(p,tf,kind,fabric[:,7:26],pattern,shade)
        budget = (6350 if kind==BODICE else 2540) if fine else (1770 if kind==BODICE else 989)
        yield contour_reduce(panel,budget,dist<.0014)
        yield seam(full,loop,fine)


class Fitting(Front):
    """Find the front of the fitted dress, including the shoulder straps."""
    def __init__(self,g):
        p,t = g.p,g.tri
        a = p[t].mean(axis=1)
        active = t[(a[:,1]>.42)&(a[:,1]<.847)&(a[:,2]<.002)&(np.abs(a[:,0])<.123)]
        v = np.ones((len(active),3,3))
        v[:,:2,:] = p[active,:2].transpose(0,2,1)
        ok = np.abs(np.linalg.det(v))>1e-11
        self.inverse = np.linalg.inv(v[ok])
        self.z = p[active[ok],2]
        self.rig = g.rig[active[ok]]
        self.tree = cKDTree(p[active[ok],:2].mean(axis=1))

    def pin(self,x,y,depth):
        _,idx = self.tree.query((x,y),k=42)
        bary = self.inverse[idx]@[x,y,1.]
        score = np.sum(bary*self.z[idx],axis=1)+3.*np.maximum(0.,-bary.min(axis=1))
        k = score.argmin()
        w = np.maximum(0.,bary[k])
        w /= w.sum()
        i = idx[k]
        return np.array([x,y,w@self.z[i]-depth]),w@self.rig[i]


class Settings:
    """Shared chain, prong and cut-glass mesh builder. Each hanging drop
    stores the free length in its UV for secondary motion in the shader.
    """
    def __init__(self,fine):
        self.fine = fine
        self.p, self.tri, self.uv, self.w, self.material = [], [], [], [], []

    def add(self,p,w,kind,u=0.,v=0.):
        self.p.append(p)
        self.w.append(w)
        self.uv.append([u,v])
        self.material.append(kind)

    def cord(self,path,radius=.00071,kind=SILVER,loose=False):
        n = 5 if self.fine else 3
        angle = np.arange(n)*2.*np.pi/n
        guide = np.array([p for p,w in path])
        tangent = unit(np.gradient(guide,axis=0))
        across = unit(np.cross(tangent,[0.,0.,-1.]))
        up = unit(np.cross(tangent,across))
        for i,(p,w) in enumerate(path):
            length = i/(len(path)-1)
            v = length if loose else 0.
            j = len(self.p)
            rim = np.sin(angle)[:,None]*across[i]+np.cos(angle)[:,None]*up[i]
            for a,delta in enumerate(rim):
                self.add(p+radius*delta,w,kind,length,v)
                if i:
                    k = j+(a+1)%n
                    self.tri.extend([[j+a-n,k,j+a],[j+a-n,k-n,k]])

    def gem(self,centre,rx,ry=None,rz=None,kind=STONE,free=0.,angle=0.):
        p,w = centre
        ry,rz = ry or rx,rz or rx
        n = (7 if rx>.002 else 5) if self.fine else 4
        start = len(self.p)
        x = np.array([np.cos(angle),np.sin(angle),0.])
        y = np.array([-x[1],x[0],0.])
        # A crown with flat cut facets, a table and a pointed pavilion.
        crown = self.fine and rx>.002
        for k in range(n):
            a = 2*np.pi*k/n
            self.add(p+x*rx*np.cos(a)+y*ry*np.sin(a),w,kind,k/n,free)
        if crown:
            for k in range(n):
                a = 2*np.pi*(k+.5)/n
                self.add(p+x*rx*.58*np.cos(a)+y*ry*.58*np.sin(a)-[0,0,rz*.78],w,kind,k/n,free)
        top = len(self.p)
        self.add(p-[0.,0.,rz],w,kind,.5,free)
        self.add(p+[0.,0.,rz],w,kind,.5,free)
        for k in range(n):
            a,b = start+k,start+(k+1)%n
            self.tri.append([a,b,top+1])
            if crown:
                self.tri.extend([[a,a+n,b],[a+n,b+n,b]])
                a,b = a+n,b+n
            self.tri.append([a,top,b])

    def finish(self):
        return Piece.create(np.array(self.p),np.array(self.tri),np.array(self.material),
                            np.array(self.w),np.array(self.uv))


def halter(front,jewels,side):
    fine = jewels.fine
    def band(u,t):
        x = .051-.017*t+.006*np.sin(np.pi*t)
        width = .0052+.009*(1-ease(t/.35))
        x += width*(2*u-1)
        y = .766+t*.06
        return side*x,y,.0023+.001*np.sin(np.pi*t)+.0015*(1-t),.94+.06*np.sin(np.pi*u)
    yield front.panel(5 if fine else 3,19 if fine else 9,SATIN,band,side<0)
    for u in [.071,.929]:
        path = []
        for t in np.linspace(.02,1.,16 if fine else 8):
            x,y,d,_ = band(u,t)
            path.append(front.pin(x,y,d+.00041))
        jewels.cord(path,.00088)
    # The halter wraps around the neck, behind the hair.
    path = [front.pin(*band(.5,.947)[:3]),front.pin(*band(.5,1.)[:3])]
    for a in np.linspace(-.65,1.58,24 if fine else 11):
        p = np.array([.041*side*np.cos(a),.837+.008*np.sin(a),.009+.031*np.sin(a)])
        path.append((p,np.eye(19)[3]))
    jewels.cord(path,.0048,SATIN)
    for t in np.linspace(.134,.979,13 if fine else 6):
        x,y,d,_ = band(.5,t)
        jewels.gem(front.pin(x,y,d+.0014),.00178,.00264,.00141)


def drapes(front,jewels,side):
    fine = jewels.fine
    for n in range(2 if fine else 1):
        # Double swags meet at the brooch, with each hanging strand
        # long enough to clear the fabric as the wearer bends and turns.
        path = []
        for t in np.linspace(0,1,39 if fine else 15):
            x = side*(.004+.072*t)
            y = .661+.035*t-(.021+.016*n)*np.sin(np.pi*t)
            path.append(front.pin(x,y,.0058+.0041*np.sin(np.pi*t)+.002*n))
        jewels.cord(path,.00078 if fine else .00124)
        for i,point in enumerate(path):
            if i%2==0:
                jewels.gem(point,.00112+.00039*n)
    # Anchor the crystal fringe along the lower edge. Shorter strands
    # towards the sides give a deep, bell-shaped fall in front.
    for i in range(1,17 if fine else 9):
        t = i/(17 if fine else 9)
        x = .076*t
        y = .661+.026*ease(x/.049)-.002*np.cos(78*x)
        length = (.017+.034*(1-t))*(.91+.134*np.sin(12.36*i))
        root,rig = front.pin(x*side,y,.0048)
        path = []
        for v in np.linspace(0.,1.,6 if fine else 3):
            p = root+[side*.0018*v,-length*v,-.003*v+.004*v*v]
            path.append((p,rig))
        jewels.cord(path,.00066 if fine else .00109,DROP,True)
        jewels.gem(path[-1],.00168,.00337,.00169,DROP,1.)
        if fine:
            for j in [2,4]:
                jewels.gem(path[j],.00134,.0019,.00118,DROP,j/5)
    # Curving rows of beadwork on the cup and the bias seam.
    def set_row(a,b,number,curve,d):
        path = [front.pin(side*x,curve(x),d) for x in np.linspace(a,b,number)]
        jewels.cord(path,.00089)
        for i,point in enumerate(path):
            if i%2==0:
                jewels.gem(point,.00154,.00192,.00151)
    set_row(.001,.083,49 if fine else 19,
            lambda x:.707+.067*ease((x+.005)/.055)-.049*ease((x-.053)/.046),.0044)
    set_row(.002,.079,49 if fine else 19,
            lambda x:.66+.026*ease(x/.055)+.002*np.cos(76*x),.0045)
    if fine:
        for j in range(2):
            set_row(.002,.078,43,lambda x:.698+.021*(x/.078)**2-.007*j-.009*np.sin(x*48),.0044)
    # A shorter chain sits in the hollow between the collarbones.
    neck = [front.pin(.0331*side*t,.803+.024*t**.86,.00195)
            for t in np.linspace(0.,1.,23 if fine else 11)]
    jewels.cord(neck,.00049 if fine else .00071)
    if side>0:
        jewels.gem(front.pin(0.,.799,.0024),.00213,.00382,.00179)


def pinwheel(front,jewels,h,scale):
    root,w = front.pin(0.,h,.014 if h<.57 else .009)
    for a in np.arange(8)*np.pi/4:
        point = root+scale*np.array([-.0065*np.sin(a),.0065*np.cos(a),.001])
        jewels.gem((point,w),scale*.00225,scale*.0043,scale*.0019,angle=a)
    jewels.gem((root,w),.0044*scale,.0044*scale,.0037*scale)


def wrap(form,jewels):
    # Cross-sections of the two thighs become a single wrap skirt.
    # Interpolate both the surface and its rig along the convex span
    # between the legs. The loose panel follows each leg in long strides.
    fine = jewels.fine
    p,tri,w = form.p,form.tri,form.rig
    edges = np.sort(tri[:,[[0,1],[1,2],[2,0]]].reshape(-1,2),axis=1)
    edges = np.unique(edges,axis=0)
    edge = p[edges]
    valid = (np.max(np.abs(edge[:,:,0]),axis=1)<.139)&(edge[:,:,1].min(axis=1)<.59)&(edge[:,:,1].max(axis=1)>.396)
    a,b = edges[valid].T
    lo,hi = np.minimum(p[a,1],p[b,1]),np.maximum(p[a,1],p[b,1])
    n,m = (112,28) if fine else (48,12)
    # For each horizontal slice, keep all corners of the envelope in
    # angular order. Cut the hem diagonally up towards the tied left hip.
    rings = []
    heights = np.linspace(.409,.575,42)
    for h in heights:
        q = (lo<=h)&(hi>h)
        left,right = a[q],b[q]
        t = ((h-p[left,1])/(p[right,1]-p[left,1]))[:,None]
        points = (1-t)*p[left]+t*p[right]
        rig = (1-t)*w[left]+t*w[right]
        hull = ConvexHull(points[:,[0,2]]).vertices
        pos = points[hull]
        angles = np.arctan2(pos[:,0],-pos[:,2])
        order = np.argsort(angles)
        r = np.column_stack((pos,rig[hull]))[order]
        rings.append((np.r_[angles[order[-1]]-np.pi*2,angles[order],angles[order[0]]+np.pi*2],
                      np.vstack((r[-1],r,r[0]))))

    def sample(a,h):
        row = int(np.clip(np.searchsorted(heights,h),1,len(rings)-1))
        def radius(i):
            angles,r = rings[i]
            j = np.searchsorted(angles,a)
            t = (a-angles[j-1])/(angles[j]-angles[j-1])
            return r[j-1]*(1-t)+r[j]*t
        t = (h-heights[row-1])/(heights[row]-heights[row-1])
        return (1-t)*radius(row-1)+t*radius(row)
    def place(a,v,extra=0.):
        a = np.arctan2(np.sin(a),np.cos(a))
        draw = np.exp(8*(np.cos(a-1.17)-1))
        hem = .438+.012*np.sin(a-.28)+.047*draw-.006*np.cos(a*2)
        belt = .563-.022*max(0.,np.cos(a))**4+.005*np.sin(a)**2
        h = hem+(belt-hem)*v
        hit = sample(a,h)
        # Bias folds gather towards the knot. Keep a smooth top binding.
        pleat = .0033*np.sin(31.*v+6.*np.cos(a-1.)+.67*np.sin(17*a))
        pleat += .0011*np.sin(63.*v+7.*np.sin(a)+.27*np.sin(10*a))
        relief = (1-ease((v-.818)/.16))*(.64+.43*draw)*pleat
        radius = .0056+.0081*(1.-v)**2+relief+extra
        pos = hit[:3]+radius*np.array([np.sin(a),0.,-np.cos(a)])
        return pos,hit[3:]
    points,quads,rig,chart = [],[],[],[]
    for j in range(m+1):
        for i in range(n):
            v = j/m
            pos,weight = place(i*np.pi*2/n,v)
            points.append(pos)
            rig.append(weight)
            chart.append((.11*min(v,1-v),v))
            if j:
                x,y = (j-1)*n+i,(j-1)*n+(i+1)%n
                quads.append([x,y,y+n,x+n])
    g = np.array(points)
    t = triangles(np.array(quads))
    yield Piece.create(g,t,SKIRT,np.array(rig),np.array(chart),cavity(g,t,.024,.383))
    for v in [0.,1.]:
        jewels.cord([place(a,v,.00027) for a in np.linspace(0,2*np.pi,n+1)],.00172)
    for side in [-1,1]:
        for j in range(3 if fine else 2):
            path = []
            for t in np.linspace(.0,1.,47 if fine else 21):
                v = .966-(.171+.149*j)*np.sin(np.pi*t)
                path.append(place(side*1.22*t,v,.0047+.0013*j))
            jewels.cord(path,.00084 if fine else .00151)
            for i,point in enumerate(path):
                if i%2==0:
                    jewels.gem(point,.00161,.0022,.00173)
        pos,weight = place(side*1.22,.943,.004)
        jewels.gem((pos,weight),.005,.0056,.0068)
    pos,weight = place(1.17,.957,.0051)
    for i in range(6 if fine else 3):
        path = []
        for u in np.linspace(0.,1.,10 if fine else 5):
            x = .006+.019*np.sin(u*1.542)+.0013*i
            y = -.002-u*(.122+.036*np.sin(5*i))
            z = u*(-.019+.007*i)-.016*np.sin(u*3.1)
            path.append((pos+[x,y,z],weight))
        jewels.cord(path,.00131,DROP,True)
        for j,point in enumerate(path):
            jewels.gem(point,.0017,.00236,.00194,DROP,j/(len(path)-1))
        jewels.gem(path[-1],.00253,.005,.00244,DROP,1.)


def cuff(s,jewels):
    origin = s.joint['l-shoulder']
    down = unit(s.joint['l-elbow']-origin)
    radial = unit(np.array([-down[1],down[0],0]))
    outward = np.cross(down,radial)
    def point(a,h):
        return (origin+down*h+(.0261*np.sin(a)-.0016)*radial+
                (.0276*np.cos(a)+.0012)*outward,np.eye(19)[13])
    for row in [0,1]:
        path = [point(a,.077+.0054*row+.0022*np.sin(5*a+row*np.pi))
                for a in np.linspace(0,2.*np.pi,53 if jewels.fine else 22)]
        jewels.cord(path,.00132)
        for gem in path[::5]:
            jewels.gem(gem,.00192,.00229,.00193)


def couture(s,weights,fine):
    form = fitted(s,weights,fine)
    yield from panels(form,fine)
    front = Fitting(form)
    jewels = Settings(fine)
    for side in [-1,1]:
        yield from halter(front,jewels,side)
        drapes(front,jewels,side)
    yield from wrap(form,jewels)
    cuff(s,jewels)
    pinwheel(front,jewels,.71,1.17)
    pinwheel(front,jewels,.542,1.09)
    pinwheel(front,jewels,.661,.942)
    yield jewels.finish()
