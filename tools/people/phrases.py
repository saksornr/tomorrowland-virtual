"""Fit short motion phrases to the in-place, forward-facing crowd rig."""
import h5py
import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.interpolate import CubicSpline
from geometry import unit, ease

# 0.03 s frames in the DeepMind 2020 fit of CMU. The walking cycles start
# at the right heel strike. Dance phrases favour weight shifts in place.
WALKS = [('007_04',38,48),('008_03',21,35),('007_12',20,29),('132_30',93,42)]
DANCES = [('060_03',553,122),('060_05',221,117),('061_02',25,127),
          ('061_04',17,128),('061_10',17,118),('061_15',33,125)]
COUNT = 96


def phrase(positions,start,length,walk):
    p = positions
    lateral = p[:,25]-p[:,18]
    x = lateral[start:start+length].mean(axis=0)
    x[2] = 0
    x = unit(x)
    up = np.array([0.,0.,1.])
    p = p@np.stack([x,up,np.cross(x,up)]).T
    p = gaussian_filter1d(p, .657, axis=0)
    center = .5*(p[:,1]+p[:,6])
    drift = gaussian_filter1d(center, 12 if walk else 22, axis=0)
    hip = (center-drift)*.5
    hip[:,1] = .5*(center[:,1]-np.percentile(center[:,1],84))
    q = p[:,6]-p[:,1]
    belt = np.arctan2(-q[:,2],q[:,0])
    tilt = np.arcsin(unit(q)[:,1])
    shoulders = p[:,25]-p[:,18]
    torso = np.arctan2(-shoulders[:,2],shoulders[:,0])
    lean = unit(p[:,14]-center)
    tip = np.arcsin(unit(shoulders)[:,1])
    # The spine's vertical offset includes the neutral pose of the source
    # skeleton. Retain only the variations around each subject's rest lean.
    signal = [hip, belt, tilt, torso, lean[:,2], -lean[:,0],tip]
    for k in [0,1]:
        j = k*7+18
        upper = unit(p[:,j+1]-p[:,j])
        lower = unit(p[:,j+3]-p[:,j+1])
        hand = unit(p[:,j+4]-p[:,j+3])
        foot = p[:,3+k*5]
        toe = p[:,4+k*5]-foot
        offset = (foot-drift)*.5
        offset[:,1] = np.maximum(0,foot[:,1] + np.minimum(0,toe[:,1])-.007)*.5
        signal.extend([upper,lower,offset,np.arcsin(unit(toe)[:,1]),hand[:,2]])
    data = np.column_stack(signal)
    assert data.shape[1]==31
    x = np.linspace(0,length,COUNT,endpoint=False)
    # Wrap the source with a smooth crossfade at the cycle boundary. Match
    # velocities as well as positions, especially for undulating wrists.
    k = min(start-1,len(p)-start-length-2,4 if walk else 12)
    spline = CubicSpline(np.arange(len(p)),data)
    out = spline(start+x)
    if k>0:
        shape = ease((x+k)/(2*k))
        out += (1-shape[:,None])*(spline(start+x+length)-out)
        shape = ease((x-length+k)/(2*k))
        out += shape[:,None]*(spline(start+x-length)-out)
    for i in [0,1,2,3,4,5,6,7,8,15,17,18,26,28,29]:
        out[:,i] -= out[:,i].mean()
    return np.round(out*12000).astype('<i2')


def capture(path):
    with h5py.File(path,'r') as data:
        clips = []
        for key,start,n in WALKS+DANCES:
            record = data['CMU_'+key]
            assert np.isclose(record.attrs['dt'],.03)
            frames = record['walkers/walker_0/body_positions'][:].T.reshape(-1,31,3)
            clips.append(phrase(frames,start,n,len(clips)<len(WALKS)))
    return np.array(clips).tobytes()
