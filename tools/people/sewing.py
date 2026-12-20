"""Raised pockets, the camp collar and its opening follow the shirt beneath."""
import numpy as np
from geometry import Piece, triangles

PLACKET, COLLAR, BUTTON, POCKET = range(31,35)


class Front:
    def __init__(self, p, tri, weights, cut):
        # Query the front of the uncut garment at a series of pattern
        # coordinates. Keep the barycentric skin weights of the hit.
        q = p[tri]
        active = ((q[:,:,2].min(axis=1)<-.026)&(q[:,:,1].max(axis=1)>.501)&
                  (q[:,:,1].min(axis=1)<.864)&(np.abs(q[:,:,0]).min(axis=1)<.121))
        e = tri[active]
        a = np.ones((len(e),3,3))
        a[:,:2,:] = p[e,:2].transpose(0,2,1)
        ok = np.abs(np.linalg.det(a))>1e-11
        self.inverse = np.linalg.inv(a[ok])
        self.z = p[e[ok],2]
        self.rig = weights[e[ok]]
        self.cut = cut

    def pin(self,x,y,depth):
        bary = self.inverse@np.array([x,y,1.])
        z = (bary*self.z).sum(axis=1)
        # Use a nearby triangle at the outer shoulder if the lapel is
        # slightly oversized. A single skin influence would tear the seam.
        score = z+np.maximum(0,-bary.min(axis=1))*2.
        i = np.argmin(score)
        w = np.maximum(0,bary[i])
        w /= w.sum()
        return [x,y,w@self.z[i]-depth],w@self.rig[i]

    def panel(self,n,m,kind,position,reverse=False):
        points,pattern,rig,quads,shade = [],[],[],[],[]
        for j in range(m+1):
            for i in range(n+1):
                u,v = i/n,j/m
                x,y,depth,ao = position(u,v)
                p,w = self.pin(x,y,depth)
                points.append(p)
                rig.append(w)
                pattern.append([u,v])
                shade.append(ao)
                if i*j:
                    d = j*(n+1)+i
                    quads.append([d-n-2,d-n-1,d,d-1])
        t = triangles(np.array(quads))
        return Piece.create(np.array(points),t[:,::-1] if reverse else t,kind,
                            np.array(rig),np.array(pattern),np.array(shade))

    def button(self,y,fine):
        center,w = self.pin(0,y,.0037)
        count = 12 if fine else 6
        a = np.arange(count)*2*np.pi/count
        sphere = [(1.,0.),(.947,-.0008),(.793,-.0013),(.566,-.0009),(0,-.00078)]
        pts,tri,uv = [],[],[]
        for j,(r,z) in enumerate(sphere):
            for i,t in enumerate(a):
                x,d = np.cos(t)*r,np.sin(t)*r
                uv.append([x,d])
                pts.append(center+np.array([x*.0031,d*.0031,z]))
                if j:
                    k = j*count+i
                    h = j*count+(i+1)%count
                    tri.append([k-count,h-count,h,k])
        return Piece.create(np.array(pts),triangles(np.array(tri)),BUTTON,
                            np.tile(w,(len(pts),1)),np.array(uv))


def sewn(s,top,tri,w,fine):
    if s.cut not in (2,3):
        return
    front = Front(top,tri,w,s.cut)
    if s.cut==3:
        # One placket, five separate four-hole buttons and turned lapels.
        yield front.panel(5 if fine else 2,31 if fine else 16,PLACKET,
            lambda u,v:((u-.5)*.015,.525+v*.255,.0025+.00091*np.sin(np.pi*u),.964))
        for v in range(5):
            yield front.button(.546+.05*v,fine)
        for side in (-1,1):
            def lapel(u,v):
                y = .768+.054*v-.026*u*(1-v)
                x = .005+.031*v+(.064-.03*v)*u
                roll = np.sin(u*np.pi)*(.004+.002*(1-v))
                return x*side,y,.0034+roll,.79+.21*u
            yield front.panel(8 if fine else 4,8 if fine else 4,COLLAR,lapel,side<0)
    # A stitched chest pocket with two clipped corners and folded opening.
    def pocket(u,v):
        x = -.076+.052*u
        y = .651+.055*v+max(0.,abs(u-.5)-.24)*.025*(1-v)
        d = .00198+.00131*np.sin(np.pi*u)+.00175*v**6
        return x,y,d,.878+.122*v
    yield front.panel(7 if fine else 4,8 if fine else 5,POCKET,pocket)
