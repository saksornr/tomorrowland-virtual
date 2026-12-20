"""Read just the CC0 adult shape data needed by the festival wardrobe."""
from collections import defaultdict
from pathlib import Path
import json
import numpy as np


class Studio:
    def __init__(self, root):
        data = Path(root) / 'makehuman' / 'data'
        self.targets = data / 'targets'
        self.faces = defaultdict(list)
        points = []
        for line in (data / '3dobjs/base.obj').read_text().splitlines():
            if line.startswith('v '):
                points.append(line.split()[1:])
            elif line.startswith('g '):
                name = line.split()[1]
            elif line.startswith('f '):
                self.faces[name].append([int(i.split('/')[0])-1 for i in line.split()[1:]])
        self.base = np.array(points, dtype=float)
        self.groups = {k: np.unique(v) for k,v in self.faces.items()}
        weights = json.loads((data / 'rigs/default_weights.mhw').read_text())['weights']
        self.weights = {}
        for name, rows in weights.items():
            w = np.zeros(len(self.base))
            ids, values = np.array(rows).T
            w[ids.astype(int)] = values
            self.weights[name] = w

    def target(self, name):
        delta = np.zeros_like(self.base)
        table = np.loadtxt(self.targets / (name+'.target'), ndmin=2)
        if table.size:
            delta[table[:,0].astype(int)] = table[:,1:]
        return delta

    def shape(self, female=False, family=(.60,.24,.16), build=.25, mass=.1):
        cut = 'female' if female else 'male'
        p = self.base.copy()
        families = list(zip(family, ('caucasian', 'asian', 'african')))
        for w, family in families:
            p += w*self.target(f'macrodetails/{family}-{cut}-young')
        muscle = 'maxmuscle' if build >= 0 else 'minmuscle'
        size = 'maxweight' if mass >= 0 else 'minweight'
        p += abs(build)*self.target(f'macrodetails/universal-{cut}-young-{muscle}-averageweight')
        p += abs(mass)*self.target(f'macrodetails/universal-{cut}-young-averagemuscle-{size}')
        # Metre-independent units. The camera points down local -Z.
        ground = p[self.groups['body'],1].min()
        scale = .992 / (p[self.groups['body'],1].max() - ground)
        origin = [0, ground, p[self.groups['joint-pelvis'],2].mean()]
        transform = np.array([1,1,-1])*scale
        self.p = (p-origin)*transform
        self.joint = {k[6:]: self.p[g].mean(axis=0) for k,g in self.groups.items() if k.startswith('joint-')}
        def expression(key):
            return sum(w*self.target(f'expression/units/{family}/{key}') for w, family in families)*transform
        self.expression = expression
        return self
