"""Curtis James. A fitted rib tank, relaxed jeans and pocket construction.

All pattern dimensions use fractions of standing height. Use the rig of
the nearest cloth triangle for every rivet and pocket corner so a flexed
hip keeps a single silhouette during the high steps of the stair gait.
"""
import numpy as np
from scipy.spatial import cKDTree
from geometry import Piece, SKIN, TOP, TRIM, LEG, ease, unit, normals, triangles, smooth, cavity
from tailor import drape, panel, refine, extract, seam, clip
from anatomy import hands, refine_hands
from head import remap
from contours import contour_reduce

POCKET, LABEL, COPPER, LOOP = range(48,52)


def sculpt_cj(s):
    # Keep the upper and lower lid in register as they close. Broaden
    # the mandibular angle behind the smile and soften the nasal bridge.
    x,y,z = s.p.copy().T
    r = np.abs(x)
    profile = ease((-z-.025)/.034)
    jaw = ease((y-.858)/.022)*(1-ease((y-.882)/.035))*ease((r-.009)/.018)
    cheek = (1-ease(np.abs(y-.915)/.021))*ease((r-.018)/.012)
    lip = profile*(1-ease((np.abs(y-.892)-.004)/.012))*(1-ease((r-.014)/.011))
    s.p[:,0] *= 1+.088*jaw+.044*cheek+.067*lip
    s.p[:,2] += .0017*lip-.00096*cheek*profile
    s.p[:,1] += .00055*lip*ease(r/.014)
    tip = profile*(1-ease((np.abs(y-.906)-.003)/.014))*(1-ease((r-.006)/.009))
    s.p[:,0] *= 1+.048*tip
    s.p[:,2] += .0005*tip
    eye = profile*(1-ease((np.abs(y-.9304)-.004)/.011))*(1-ease((np.abs(r-.0167)-.007)/.009))
    s.p[:,1] += eye*(.063*(y-.9304)-.00029*np.clip((r-.0167)/.01,-1,1))
    # Resolve the shoulders and deltoid under a sleeveless garment. The
    # inner elbow and the clearance between the armpit and chest remain.
    for sign in [-1,1]:
        root = s.joint['l-shoulder']*[sign,1,1]
        axis = unit(s.joint['l-elbow']*[sign,1,1]-root)
        span = (s.p-root)@axis
        radial = s.p-root-span[:,None]*axis
        size = np.linalg.norm(radial,axis=1)
        arm = ease((x*sign-.089)/.032)*(1-ease((size-.038)/.027))
        muscle = .096*np.exp(-((span-.084)/.039)**2)
        cap = .093*np.exp(-((span-.035)/.032)**2)
        s.p += radial*(arm*(muscle+cap))[:,None]
    muscle = s.expression
    def expression(key):
        move = muscle(key)
        move[:,1] *= 1+.063*eye
        move[:,0] *= 1+.067*lip
        return move
    s.expression = expression


def shoulder_weights(s,weights):
    # The packed rig has three influences per vertex. Under a raised
    # shoulder the fourth weight could trade places with the neck at
    # adjacent collar vertices. Transfer the inner arm to the clavicle,
    # and the outer neck to the upper spine before any seam is cut.
    w = weights.copy()
    x,y,_ = s.p.T
    r = np.abs(x)
    high = ease((y-.713)/.065)*(1-ease((y-.855)/.016))
    for clavicle in [5,12]:
        arm = clavicle+1
        release = w[:,arm]*ease((.105-r)/.034)*high
        w[:,arm] -= release
        w[:,clavicle] += release
    release = w[:,3]*ease((r-.05)/.02)*high
    w[:,3] -= release
    w[:,2] += release
    return w


def pattern(p):
    x,y,z = p.T
    r = np.abs(x)
    front = ease((-z+.023)/.062)
    # Finite-radius, near-square scoop at the chest. Leave enough cloth
    # over each shoulder for both bindings to clear a raised upper arm.
    # Cut the implicit superellipse. Solving for height first produces
    # a vertical tangent that pulls each diagonal cut across the binding.
    down = np.maximum(0,.851-y)/(.046+.041*front)
    neck = .032*(1-(r/.056)**2.47-down**(1/.423))
    width = .087-.006*ease((.803-y)/.073)+.052*ease((.746-y)/.072)
    arm = r-width
    hem = .525-.0047*np.sin(x*42+z*35)-.0045*ease((z-.005)/.047)
    top = np.maximum.reduce((neck,arm,hem-y))
    ankle = .056+.0068*ease((-z-.009)/.023)+.003*np.sin(x*118+z*69)
    leg = np.maximum.reduce((y-.553,ankle-y,np.minimum(r-.128,y-.486)))
    return top,leg


def trousers(p,leg,weights):
    x,y,z = p.T
    r = np.abs(x)
    n = np.sign(x)
    # Hang the straight leg from the thigh. The cuff folds where it
    # meets the tongue of the shoe and follows the shin above that.
    span = np.clip((y-.041)/.258,0,1)
    centre = .11745-.0312*span-.032*np.maximum(0,(y-.299)/.18)
    centre_z = -.006-.0077*span+.004*np.sin(np.pi*span)
    side,depth = r-centre,z-centre_z
    a = np.arctan2(side,depth)
    outer = 1-ease(np.abs(a-np.pi/2)/.119)
    drape = 1-ease((y-.29)/.17)
    cuff = 1-ease((y-.077)/.114)
    knee = 1-ease(np.abs(y-.28)/.099)
    crease = np.sin(136*y+1.7*np.sin(3*a)+.74*n)+.54*np.sin(211*y-2*a-.31*n)
    puckers = crease*(.00297*cuff+.00198*knee+.00037)
    slack = .0103+.0028*np.sin(11*a+.53*np.sin(27*y))+puckers+.00093*outer
    radius = np.sqrt(side**2+depth**2)
    target = np.maximum(.041+.0038*span+.0018*np.cos(a*3)+puckers,radius+slack)
    leg[:,0] = leg[:,0]*(1-drape)+n*(centre+target*np.sin(a))*drape
    leg[:,2] = leg[:,2]*(1-drape)+(centre_z+target*np.cos(a))*drape
    leg[:,1] -= .007*ease((.483-y)/.059)*(1-drape)
    # Cinch the hidden waistband inside the tank as the hips twist.
    leg[:,[0,2]] *= (1-.071*ease((y-.497)/.039))[:,None]
    # Keep the cuff spread around the ankle as the toe leaves the floor.
    for sign,index in ((-1,10),(1,17)):
        take = ease((.135-y)/.064)*(n==sign)
        weights *= (1-take[:,None])
        weights[:,index] += take
    return leg


class Seat:
    def __init__(self,p,t,weights):
        # Find the backmost hit on the cut leg panel at each anchor.
        q = p[t]
        active = (q[:,:,1].max(1)>.403)&(q[:,:,1].min(1)<.564)&(q[:,:,2].max(1)>.0)
        g = t[active]
        a = np.ones((len(g),3,3))
        a[:,:2,:] = p[g,:2].transpose(0,2,1)
        valid = np.abs(np.linalg.det(a))>1.e-11
        self.inverse = np.linalg.inv(a[valid])
        self.z = p[g[valid],2]
        self.w = weights[g[valid]]

    def pin(self,x,y,depth):
        b = self.inverse@np.array([x,y,1.])
        i = np.argmax((b*self.z).sum(1)+2*np.minimum(0,b.min(1)))
        w = np.maximum(0,b[i])
        w /= w.sum()
        return [x,y,w@self.z[i]+depth],w@self.w[i]

    def panel(self,n,m,kind,cut):
        pts,skin,uv,quads,shade = [],[],[],[],[]
        for j in range(m+1):
            for i in range(n+1):
                u,v = i/n,j/m
                x,y,d,ao = cut(u,v)
                p,w = self.pin(x,y,d)
                pts.append(p)
                skin.append(w)
                shade.append(ao)
                uv.append([u,v])
                if i*j:
                    k = len(pts)-1
                    quads.append([k-n-2,k-1,k,k-n-1])
        return Piece.create(np.array(pts),triangles(np.array(quads)),kind,
                            np.array(skin),np.array(uv),np.array(shade))

    def stud(self,x,y):
        points,skin,uv,quads = [],[],[],[]
        pos,w = self.pin(x,y,.0045)
        for j,(radius,depth) in enumerate(((.002,0),(.00187,.00071),(.0014,.00127),(.0,.00155))):
            for i in range(10):
                theta = i*np.pi/5
                points.append(pos+np.array([radius*np.sin(theta),radius*np.cos(theta),depth]))
                skin.append(w)
                uv.append([i/10,j/3])
                if j:
                    a,b = 10*j+i,10*j+(i+1)%10
                    quads.append([a-10,b-10,b,a])
        return Piece.create(np.array(points),triangles(np.array(quads)),COPPER,np.array(skin),np.array(uv))


def patches(leg,t,w,fine):
    seat = Seat(leg,t,w)
    for s in (-1,1):
        def pocket(u,v):
            p = 2*(u-.5)
            x = s*(.046+.005*(1-v))+p*(.024+.002*v)
            y = .435+.067*v+.012*np.abs(p)*(1-v)+.004*s*p
            return x,y,.0024+.0014*v**8+.001*np.cos(p*1.61),.812+.188*v
        yield seat.panel(12 if fine else 6,10 if fine else 6,POCKET,pocket)
        if fine:
            for u in (.085,.915):
                x,y,*_ = pocket(u,.958)
                yield seat.stud(x,y)
            def belt(u,v):
                return s*.026+.0067*(u-.5),.506+v*.033,.002+.0023*np.sin(v*np.pi),.92
            yield seat.panel(3,6,LOOP,belt)
    yield seat.panel(7,3,LABEL,lambda u,v:(.035+.032*u,.508+.016*v+.0021*u,.00253,.968))


def tank(s,weights,fine):
    # Bind the collar, armholes and visible skin to one common surface.
    # Cutting both sides at exactly the same points prevents splits as
    # the shoulder turns. Only the hem below the ribs hangs independently.
    q = np.array(s.faces['body'])
    ids,t = remap(q[~s.head_mask&(s.p[q,1].max(axis=1)>.466)])
    chart,delta = hands(s)
    g = Piece.create(s.p[ids],t,SKIN,weights[ids],chart[ids],delta=delta[ids])
    if fine:
        g = refine_hands(g)
    else:
        x,y,z = g.p.T
        g = contour_reduce(g,3820,((np.abs(x)<.113)&(y>.526))|(y>.842))
    for level in range(2 if fine else 1):
        x,y,z = g.p.T
        zone = (np.abs(x)<.156)&(y>.493)&(y<.844)
        if level:
            zone &= (y>.71)&(np.abs(x)<.11)
        g = refine(g,zone)
    p,t = g.p,g.tri
    K = smooth(t,len(p))
    # Let the sternum bridge softly and keep the actual attachment of
    # the fingers, head and shoulders intact through every subdivision.
    x,y,z = p.copy().T
    radius = np.abs(x)
    torso = (1-ease((radius-.12)/.039))*ease((y-.489)/.034)*(1-ease((y-.816)/.025))
    for _ in range(3):
        p += (K@p-p)*(.382*torso)[:,None]
        g.rig += (K@g.rig-g.rig)*(.21*torso)[:,None]
    front = ease((-z-.028)/.03)*torso
    chest = np.exp(-((radius-.045)/.046)**2-((y-.748)/.043)**2)
    p[:,2] -= front*(.0068*chest+.0018*ease((.809-y)/.023)*ease((y-.681)/.037))
    # A small raised ridge casts a soft shadow at the clavicle.
    ridge = (y-.807-.146*radius)/.0053
    p[:,2] -= front*ease(radius/.012)*.00188*np.exp(-ridge*ridge)
    p[:,0] *= 1+.032*torso*ease((y-.67)/.059)
    shoulder = ease((y-.663)/.077)
    slack = 1-ease((y-.524)/.126)
    p[:,0] *= 1-.021*torso*(1-shoulder)
    top,_ = pattern(p)
    # Skin below the waistband and behind the tank never gets packed.
    lower = .56-y
    lower[radius>.162] = -1
    upper = np.minimum(top,-lower)
    h = ease(-top/.025)
    phase = np.arctan2(x,-z-.015)
    crinkle = np.cos(11*phase+36*y)+.61*np.sin(17*phase-18*y)
    gathers = np.sin(167*y+21*x+1.85*np.sin(5*phase-11*y))+.58*np.cos(208*y+21*phase)
    folds = .00083*crinkle+.00097*slack*gathers+.0009*slack*crinkle
    rise = .00173+h*(.00211+folds)+slack*(.0134+.00137*gathers)
    rise = np.maximum(.00135,rise)
    normals0 = normals(p,t)
    wy = ease((.601-y)/.094)
    for index in [9,16]:
        release = g.rig[:,index]*.606*wy
        g.rig[:,index] -= release
        g.rig[:,0] += release
    data = np.column_stack([p,normals0,rise,g.rig,g.uv,g.deltas.reshape(-1,9)])
    outer,faces,_ = clip(data,t,-upper)
    body,tb = extract(outer,faces)
    surface = body[:,:3]
    shade = cavity(surface,tb,.043,.641)
    shade *= .86+.14*ease(pattern(surface)[0]/.009)
    skin = Piece.create(surface,tb,SKIN,body[:,7:26],body[:,26:28],shade,body[:,28:].reshape(-1,3,3))
    if not fine:
        skin = contour_reduce(skin,3540,surface[:,1]>.844)
    yield skin
    full,faces,loop = clip(data,t,top)
    fabric,tf = extract(full,faces)
    pos = fabric[:,:3]+unit(fabric[:,3:6])*fabric[:,6:7]
    distance = cKDTree(full[loop.ravel(),:3]).query(fabric[:,:3])[0]
    uv = np.column_stack((distance,np.zeros(len(pos))))
    shade = cavity(pos,tf,.042,.572)*(.939+.061*ease(distance/.008))
    cloth = Piece.create(pos,tf,TOP,fabric[:,7:26],uv,shade)
    yield contour_reduce(cloth,8070 if fine else 2120,distance<.0014)
    # The bottom hem is folded fabric. Only the armholes and neckline
    # need a binding whose inner end goes all the way back to the skin.
    rim = np.unique(loop)
    hem = rim[full[rim,1]<.586]
    full[hem,:3] += unit(full[hem,3:6])*(full[hem,6:7]-.00152)
    full[hem,6] = .00152
    yield seam(full,loop,fine,TRIM)


def streetwear(s,weights,fine):
    yield from tank(s,weights,fine)
    p,t,_,_,leg,rig = drape(s,weights)
    _,lower = pattern(p)
    leg = trousers(p,leg,rig)
    yield from panel(s,p,t,rig,leg,lower,LEG,fine)
    yield from patches(leg,t,rig,fine)
