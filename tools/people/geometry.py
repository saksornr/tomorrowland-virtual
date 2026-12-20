"""Build, shade and pack the two near-field levels of detail."""
from dataclasses import dataclass
import numpy as np
from scipy.sparse import coo_matrix
from scipy.spatial import cKDTree
import fast_simplification as fs

SKIN, FACE, EAR, LASH, EYE, CAVITY, TEETH, TONGUE = range(8)
TOP, TRIM, LEG, SEAM, SHOE, SOLE, SOCK, CORD = range(8,16)
HAIR, TRESS, HAT, METAL, BAND, GLASS, LEATHER, LABEL, PHONE, SCREEN, WELT = range(16,27)


def unit(x):
    return x / np.maximum(1e-12, np.linalg.norm(x, axis=-1, keepdims=True))


def ease(x):
    u = np.clip(x,0,1)
    return u*u*(3-2*u)


def joint_weights(studio):
    # Collapse the helper rig to the 19 moving frames that contribute to
    # the silhouette at eye level. Keep the facial poses as blend shapes.
    weights = np.zeros((len(studio.base),19))
    central = {'root':0,'pelvis':0,'spine05':0,'spine04':1,'spine03':1,
               'spine02':2,'spine01':2,'breast':2,'neck01':3,'neck02':3,'neck03':4}
    peripheral = {'clavicle':0,'shoulder01':0,'upperarm01':1,'upperarm02':1,
                  'lowerarm01':2,'lowerarm02':2,'wrist':3,'metacarpal':3,'finger':3,
                  'upperleg01':4,'upperleg02':4,'lowerleg01':5,'lowerleg02':5,'foot':6,'toe':6}
    for k,w in studio.weights.items():
        base = k.split('.')[0]
        for key in ('metacarpal','finger','toe'):
            if base.startswith(key):
                base = key
        if base in peripheral:
            slot = (12 if k.endswith('.L') else 5) + peripheral[base]
        else:
            slot = central.get(base,4)
        weights[:,slot] += w
    return weights / np.maximum(.0001, weights.sum(axis=1,keepdims=True))


def normals(p, tri, area=False):
    a,b,c = p[tri].transpose(1,0,2)
    raw = np.cross(b-a,c-a)
    n = np.zeros_like(p)
    for i in tri.T:
        np.add.at(n,i,raw)
    if area:
        return unit(n), np.linalg.norm(n, axis=1)/6.
    return unit(n)


def smooth(tri, count):
    a,b = np.vstack([tri[:,[0,1]],tri[:,[1,2]],tri[:,[2,0]]]).T
    L = coo_matrix((np.ones(len(a)),(a,b)), shape=(count,count)).tocsr()
    L += L.T
    return L.multiply(1 / np.maximum(1, L.sum(axis=1))).tocsr()


def cavity(p, tri, radius, strength, count=74):
    # Integrate facing area over a small hemisphere at each sample. This
    # catches pinna folds, sewn hems and the webbing between the fingers.
    n, area = normals(p,tri,True)
    d,j = cKDTree(p).query(p,k=min(count,len(p)))
    j,d = j[:,1:],d[:,1:]
    r = p[j]-p[:,None,:]
    u = r / np.maximum(.0001,d[:,:,None])
    a = np.maximum(0., (u*n[:,None,:]).sum(axis=2)-.018)
    b = np.maximum(0.,-(u*n[j]).sum(axis=2))
    omega = area[j] / np.maximum(d*d+.29*area[j],1e-8)
    blocked = np.sum(a*(.18+.82*b)*omega*np.maximum(0.,1-(d/radius)**2),axis=1)
    return np.maximum(.29, 1/(1+blocked*(strength/np.pi)))


def triangles(q):
    return np.concatenate((q[:,[0,2,1]],q[:,[0,3,2]]))


@dataclass
class Piece:
    p: np.ndarray
    tri: np.ndarray
    uv: np.ndarray
    kind: np.ndarray
    ao: np.ndarray
    rig: np.ndarray
    deltas: np.ndarray

    @staticmethod
    def create(p, tri, kind, rig, uv=None, ao=1., delta=None):
        n = len(p)
        weights = np.zeros((n,19))
        if np.isscalar(rig):
            weights[:,rig] = 1
        else:
            weights = rig
        if uv is None:
            uv = p[:,:2].copy()
        if delta is None:
            delta = np.zeros((n,3,3))
        return Piece(p,tri,uv,np.broadcast_to(kind,(n,)),np.broadcast_to(ao,(n,)),weights,delta)

    def reduce(self, target, guard=False):
        if target >= len(self.tri):
            return self
        # Restrict simplification to one material panel at a time. Reproject
        # attributes from the nearest source corner to preserve seams.
        v,t = fs.simplify(self.p, self.tri.astype(np.int32), target_count=int(target),
                          agg=5 if guard else 7)
        _, i = cKDTree(self.p).query(v)
        return Piece(v,t,self.uv[i],self.kind[i],self.ao[i],self.rig[i],self.deltas[i])

    def storage(self, joined=None):
        # 40 bytes per sample. Signed offsets reserve a 44 mm excursion
        # for speech or blinks and a larger 11 cm excursion for curled hands.
        n = normals(self.p,self.tri)
        dn = []
        for delta in self.deltas.transpose(1,0,2):
            dn.append(normals(self.p+delta,self.tri)-n if delta.any() else delta)
        if self.kind[0] == SKIN and self.deltas.any():
            midpoint = self.p+self.deltas[:,0]*.5+self.deltas[:,1]
            dn[1] = normals(midpoint,self.tri)-n-.5*dn[0]
        bones = np.argsort(-self.rig, axis=1)[:,:3]
        weights = np.take_along_axis(self.rig,bones,1)
        weights /= np.maximum(.001,weights.sum(axis=1,keepdims=True))
        packed = np.zeros((len(n),40),dtype=np.uint8)
        packed[:,:6] = np.rint(self.p*31000).astype('<i2').view('u1').reshape(-1,6)
        packed[:,6:10] = np.rint(self.uv*4096).clip(-32767,32767).astype('<i2').view('u1').reshape(-1,4)
        packed[:,10] = self.kind
        packed[:,11] = np.rint(self.ao.clip(0,1)*255)
        packed[:,12:15] = bones
        packed[:,15:18] = np.rint(255*weights)
        packed[:,18:21] = np.rint((n if joined is None else joined)*127).astype('i1')
        scale = [1524,5080,1524] if self.kind[0]==SKIN else [5080,5080,10160]
        d = self.deltas*np.array(scale)[None,:,None]
        packed[:,21:30] = np.rint(d.reshape(-1,9)).clip(-127,127).astype('i1')
        packed[:,30:39] = np.rint(np.stack(dn,1).reshape(-1,9)*68).clip(-127,127).astype('i1')
        assert np.isfinite(self.p).all() and np.abs(self.p).max()<1.056
        assert np.allclose(weights.sum(axis=1),1)
        return packed
