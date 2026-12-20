"""Simplify deforming surfaces without dropping a shared contour."""
import numpy as np
from geometry import Piece, normals, unit


def edges(tri):
    a = np.vstack((tri[:,[0,1]], tri[:,[1,2]], tri[:,[2,0]]))
    return np.unique(np.sort(a, axis=1), axis=0, return_counts=True)


def contour_reduce(piece, target, keep):
    # Collapse to an existing corner. The lid, oral cavity and neck are
    # separate charts with coincident boundary loops. Keep their boundary
    # samples and weights verbatim, including the expression offsets.
    p, tri = piece.p, piece.tri
    edge, degree = edges(tri)
    locked = keep.copy()
    locked[edge[degree == 1]] = True
    # Estimate curvature in several poses. This retains a little geometry
    # around a closed eyelid, between the fingers and at the lip corners.
    poses = [p] + [p+d for d in piece.deltas.transpose(1,0,2)]
    while len(tri) > target:
        valid = (degree == 2) & ~locked[edge].all(axis=1)
        a,b = edge[valid].T
        if not len(a):
            break
        bend = np.zeros((len(a),2))
        for shape in poses:
            n = normals(shape,tri)
            v = shape[b]-shape[a]
            curvature = np.einsum('ij,ij->i',v,v)*.018
            for j,i in enumerate((a,b)):
                error = np.einsum('ij,ij->i',v,n[i])**2
                bend[:,j] = np.maximum(bend[:,j],error+curvature)
        towards_b = (locked[b] | (bend[:,0] < bend[:,1])) & ~locked[a]
        start, end = np.where(towards_b,a,b), np.where(towards_b,b,a)
        order = np.argsort(bend.sum(axis=1))
        blocked = set()
        links = [set() for _ in p]
        for i,j in edge.tolist():
            links[i].add(j)
            links[j].add(i)
        # Contract only disjoint one-rings in a batch. Require a manifold
        # link and reject a fold into the opposite side of a narrow crease.
        parent = np.arange(len(p))
        needed = (len(tri)-target+1)//2
        for i,j in zip(start[order].tolist(),end[order].tolist()):
            if i in blocked or j in blocked or len(links[i] & links[j]) != 2:
                continue
            if len(links[i])<=3:
                continue
            parent[i] = j
            blocked.update(links[i])
            blocked.update(links[j])
            needed -= 1
            if needed == 0:
                break
        if not blocked:
            break
        revised = parent[tri]
        collapsed = ((revised[:,0]==revised[:,1]) | (revised[:,1]==revised[:,2]) |
                     (revised[:,2]==revised[:,0]))
        for shape in (p,poses[2]):
            def face(t):
                f,g,h = shape[t].transpose(1,0,2)
                return unit(np.cross(g-f,h-f))
            flipped = (face(tri)*face(revised)).sum(axis=1)<.11
            bad = np.unique(tri[flipped & ~collapsed])
            parent[bad] = bad
        revised = parent[tri]
        active = ((revised[:,0]!=revised[:,1]) & (revised[:,1]!=revised[:,2]) &
                  (revised[:,2]!=revised[:,0]))
        if active.all():
            break
        tri = revised[active]
        edge, degree = edges(tri)
    ids,t = np.unique(tri,return_inverse=True)
    return Piece(p[ids],t.reshape((-1,3)),piece.uv[ids],piece.kind[ids],
                 piece.ao[ids],piece.rig[ids],piece.deltas[ids])


def join_neck(pieces):
    # Neighboring triangles in different charts share the same lighting at
    # their boundary. Average the two one-sided normals and ambient terms.
    face, body = pieces
    face.ao = face.ao.copy()
    body.ao = body.ao.copy()
    normals_out = [normals(g.p,g.tri) for g in pieces]
    left = {tuple(face.p[k]):k for k in np.flatnonzero(face.p[:,1]<.857)}
    count = 0
    for j in np.flatnonzero(body.p[:,1]>.843):
        i = left.get(tuple(body.p[j]))
        if i is None:
            continue
        value = unit(normals_out[0][i]+normals_out[1][j])
        normals_out[0][i] = normals_out[1][j] = value
        face.ao[i] = body.ao[j] = (face.ao[i]+body.ao[j])*.5
        count += 1
    assert count > 20, 'neck seams must meet'
    return normals_out
