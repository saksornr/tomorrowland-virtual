"""Survey the scalp along each hair guide in the neutral pose."""
import numpy as np
from scipy.ndimage import gaussian_filter
from geometry import triangles


def measure(s):
    f = np.array(s.faces['body'])[s.head_mask]
    # Rays start within the cranium. Keep the first hit so that the ears
    # stay in front of the sideburns, even in full profile.
    centre = np.array([0,.937,s.joint['head'][2]-.002])
    facets = s.p[triangles(f)]-centre
    A = facets.transpose(0,2,1)
    inv = np.linalg.inv(A[np.abs(np.linalg.det(A))>1e-13])
    azimuth = np.linspace(0,np.pi,49)
    line = np.interp(azimuth,[0,.18,.35,.51,.67,.82,.95,1.05,1.15,1.225,1.31,1.45,1.59,1.83,2.,2.27,2.78,np.pi],
                     [.424,.464,.495,.461,.424,.39,.233,.165,.037,-.27,-.39,-.107,.041,.008,-.198,-.65,-.868,-.848])
    rays = []
    for a,bottom in zip(azimuth,line):
        for h in np.linspace(bottom,np.pi/2,17):
            rays.append((.043*np.sin(a)*np.cos(h),.055*np.sin(h),-.058*np.cos(a)*np.cos(h)))
    rays = np.array(rays)
    samples = []
    for chunk in np.array_split(rays,12):
        projected = inv@chunk.T
        valid = (projected>=-1e-7).all(axis=1)
        distance = np.where(valid, projected.sum(axis=1),0).max(axis=0)
        assert np.all(distance>0)
        samples.extend(1/distance)
    radius = np.reshape(samples,(49,17))
    smooth = gaussian_filter(radius,(1.11,.661),mode='nearest')
    radius = np.minimum(smooth+.041,np.maximum(radius,smooth))
    # Store half the symmetrical surface. 0.1 mm precision at game scale.
    points = (centre+radius.reshape(-1,1)*rays)*16000
    return points.round().astype(int).ravel().tolist()
