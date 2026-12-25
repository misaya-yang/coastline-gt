"""Replace the F40 donor's central crossbar with a molded airfoil loft.

The ends are cuts in the original clamshell. Their sampled perimeters retain
the donor's mating geometry so the crossbar and uprights use one mesh.
"""
from collections import defaultdict
from math import sin, pi

import numpy as np

SPAN = .708
STATIONS = (-.647, -.582, -.49, -.36, -.235, -.115, 0,
            .115, .235, .36, .49, .582, .647)


def smoothstep(lo, hi, value):
    t = np.clip((value-lo)/(hi-lo), 0., 1.)
    return t*t*(3.-2.*t)


def rebuild_bridge(positions, normals, triangles):
    points, vectors = positions.tolist(), normals.tolist()
    surviving = []
    junctions = {-1: defaultdict(set), 1: defaultdict(set)}
    weld = {}

    def cut(a, b, side):
        x = SPAN*side
        t = (x-positions[a, 0])/(positions[b, 0]-positions[a, 0])
        p = positions[a] + (positions[b]-positions[a])*t
        key = (side, *np.rint(p[1:]*1e5).astype(int))
        if key not in weld:
            weld[key] = len(points)
            points.append([x, p[1], p[2]])
            n = normals[a] + (normals[b]-normals[a])*t
            vectors.append(n/np.linalg.norm(n))
        return weld[key]

    for triangle in triangles:
        # The wing perimeter lies above the nearby vented deck. Near the
        # end plates some lower faces run down into the rear quarter: keep
        # those faces as part of the continuous support.
        xyz = positions[triangle]
        if (xyz[:, 1].min() <= 1.01 or xyz[:, 2].max() >= -1.78
                or xyz[:, 0].min() > SPAN or xyz[:, 0].max() < -SPAN):
            surviving.append(tuple(triangle))
            continue
        for side in (-1, 1):
            if (xyz[:, 0]*side).max() <= SPAN:
                continue
            face, seam = [], []
            for a, b in zip(triangle, (triangle[1], triangle[2], triangle[0])):
                out_a = positions[a, 0]*side > SPAN
                out_b = positions[b, 0]*side > SPAN
                if out_a:
                    face.append(a)
                if out_a != out_b:
                    index = cut(a, b, side)
                    face.append(index)
                    seam.append(index)
            if len(seam) != 2 or seam[0] == seam[1]:
                raise ValueError('F40 crossbar cut did not cross a single edge pair')
            i, j = seam
            junctions[side][i].add(j)
            junctions[side][j].add(i)
            surviving.extend((face[0], face[i], face[i+1]) for i in range(1, len(face)-1))

    def perimeter(side):
        graph = junctions[side]
        if not graph or any(len(neighbours) != 2 for neighbours in graph.values()):
            raise ValueError('F40 crossbar cut must form one closed contour')
        # Start at the raised end of the trailing return. In this order
        # the quad normals point out of the wing at both junctions.
        start = min(graph, key=lambda i: points[i][2] - .08*points[i][1])
        ring = [start]
        next_vertex = min(graph[start], key=lambda i: points[i][1])
        while next_vertex != start and len(ring) <= len(graph):
            previous = ring[-1]
            ring.append(next_vertex)
            next_vertex = next(iter(graph[next_vertex] - {previous}))
        if len(ring) != len(graph) or next_vertex != start:
            raise ValueError('F40 crossbar cut contains disconnected contours')
        return ring

    left, right = perimeter(-1), perimeter(1)
    if len(left) != len(right):
        raise ValueError('F40 wing joint topology is asymmetric')
    # Both donor sides have the same ordered section seams, but use their
    # actual ring positions so there are no gaps at the skewed rear taper.
    left_p, right_p = np.asarray(points)[left], np.asarray(points)[right]
    left_n, right_n = np.asarray(vectors)[left], np.asarray(vectors)[right]
    neutral = (left_p + right_p)*.5
    chord = (neutral[:, 2]-neutral[:, 2].min())/np.ptp(neutral[:, 2], axis=0)
    n = (left_n + right_n)*.5
    crown = smoothstep(-.20, .98, n[:, 1])
    underside = smoothstep(-.05, .88, -n[:, 1])
    first = len(points)
    for x in STATIONS:
        blend = (x/SPAN + 1)*.5
        # Smooth spanwise crown, thick rounded nose, and a restrained
        # folded trailing return. Retain the bolt-on wicker's top datum.
        raise_shape = 1.-(x/SPAN)**2
        sculpt = smoothstep(0., .51, raise_shape)
        section = left_p*(1.-blend) + right_p*blend
        section[:, 0] = x
        section[:, 2] -= raise_shape*(.038-.018*chord)
        section[:, 1] += sculpt*(.0055*crown -
            underside*(.005 + .012*np.sin(pi*chord)**.7))
        row_start = len(points)
        points.extend(section.tolist())
        vectors.extend(left_n*(1.-blend) + right_n*blend)
        row = list(range(row_start, len(points)))
        surviving.extend(join_rings(left, row))
        left = row
    surviving.extend(join_rings(left, right))

    xyz, normal, faces = np.asarray(points), np.asarray(vectors), np.asarray(surviving, dtype=np.int32)
    # Blend the inboard upright into the existing crown of the rear
    # clamshell. The outboard fixing seams and the deck vents stay pinned.
    x, y, z = xyz.T
    waist = smoothstep(.763, .81, np.abs(x))*(1.-smoothstep(.835, .905, np.abs(x)))
    height = smoothstep(.843, .908, y)*(1.-smoothstep(.994, 1.08, y))
    chord_window = smoothstep(-2.136, -2.08, z)*(1.-smoothstep(-1.89, -1.813, z))
    inside = smoothstep(.09, .89, -np.sign(x)*normal[:, 0])
    xyz[:, 0] -= np.sign(x)*.009*waist*height*chord_window*inside
    xyz[:, 1] += .004*waist*height*chord_window*inside

    # Enforce outward winding and compute geometric normals for the new
    # loft. Leave the donor normal islands alone outside the cut.
    affected = np.any(faces >= first, axis=1)
    loft = faces[affected]
    order = np.cross(xyz[loft[:, 1]]-xyz[loft[:, 0]], xyz[loft[:, 2]]-xyz[loft[:, 0]])
    if np.einsum('ij,ij->', order, normal[loft].mean(axis=1)) < 0:
        loft = loft[:, [0, 2, 1]]
        faces[affected] = loft
        order *= -1
    smooth = np.zeros_like(normal)
    for corner in range(3):
        np.add.at(smooth, loft[:, corner], order)
    new = slice(first, len(xyz))
    normal[new] = smooth[new]/np.linalg.norm(smooth[new], axis=1, keepdims=True)
    used = np.unique(faces)
    compact = np.full(len(points), -1, dtype=np.int32)
    compact[used] = np.arange(len(used))
    return xyz[used], normal[used], compact[faces]


def join_rings(a, b):
    for i in range(len(a)):
        j = (i+1) % len(a)
        yield a[i], b[i], b[j]
        yield a[i], b[j], a[j]
