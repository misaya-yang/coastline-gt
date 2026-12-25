"""Selective curved subdivision of the Chiron donor's smooth body panels.

Patch endpoints and all crease, material and cut boundaries stay on the
donor. Only shared edges in the front wing, door flare and rear shoulders
can acquire new points. Curvature comes from the donor's vertex normals.
"""
from collections import defaultdict

import numpy as np


def unit(vector):
    return vector / np.maximum(1e-10, np.linalg.norm(vector, axis=-1, keepdims=True))


def face_children(face, middle):
    """Conforming subdivision for every combination of split edges."""
    n = sum(point is not None for point in middle)
    if n == 0:
        return [face]
    if n == 1:
        offset = next(i for i in range(3) if middle[i] is not None)
        a, b, c = np.roll(face, -offset)
        d = middle[offset]
        return [(a, d, c), (d, b, c)]
    if n == 2:
        offset = (middle.index(None) + 1) % 3
        a, b, c = np.roll(face, -offset)
        d, e = middle[offset], middle[(offset + 1) % 3]
        return [(a, d, c), (d, e, c), (d, b, e)]
    a, b, c = face
    d, e, f = middle
    return [(a, d, f), (d, b, e), (f, d, e), (f, e, c)]


def panel_mask(planar_face_centers, material):
    x, y, z = planar_face_centers.T
    x = np.abs(x)

    # Do not touch the air-intake lips, C-rail, roof corners, lower diffuser,
    # shut lines or the outer edge of either wheel opening.
    door_flare = (x > .60) & (.41 < y) & (y < .83) & (-.69 < z) & (z < .66)
    front_wing = (x > .42) & (.61 < y) & (y < .95) & (.72 < z) & (z < 1.81)
    rear_shoulder = (x > .57) & (.63 < y) & (y < 1.055) & (-1.97 < z) & (z < -.63)
    return door_flare | front_wing if material == 0 else rear_shoulder


def curved_midpoint(a, b, normal_a, normal_b):
    direction = b - a
    length = np.linalg.norm(direction)
    tangent = direction / length

    # Midpoint of a cubic Hermite segment, whose tangents are projected onto
    # the two tangent planes. Remove tangential slip and cap chordal error,
    # so an oblong donor triangle cannot bulge through a neighbouring panel.
    da = direction - normal_a * np.dot(direction, normal_a)
    db = direction - normal_b * np.dot(direction, normal_b)
    delta = .125 * (da - db)
    delta -= tangent * np.dot(tangent, delta)
    cap = min(.012, length * .069)
    delta *= min(1, cap / max(1e-10, np.linalg.norm(delta)))

    ns = unit(normal_a + normal_b)
    curved = unit(ns - tangent * 2 * np.dot(tangent, ns))
    shading = unit(.73 * ns + .27 * curved)
    return (a + b) * .5 + delta, shading, np.linalg.norm(delta)


def refine_coachwork(positions, normals, faces, material):
    # Quantized object-space positions are the runtime welding tolerance.
    # Normals on coincident vertices still need to agree across the edge.
    original_normals=normals
    grid = np.rint(positions * 10000).astype(np.int32)
    positions = grid.astype(np.float64) / 10000
    normals = unit(normals.astype(np.float64))
    _, vertex_key = np.unique(grid, axis=0, return_inverse=True)
    vertex_key = vertex_key.reshape(-1)
    edges = defaultdict(list)
    chosen = panel_mask(positions[faces].mean(axis=1), material)
    verts = positions[faces]
    face_unit = unit(np.cross(verts[:, 1] - verts[:, 0], verts[:, 2] - verts[:, 0]))
    keys = []

    for face_id, face in enumerate(faces):
        local = []
        for j in range(3):
            a, b = face[j], face[(j+1) % 3]
            pair = (vertex_key[a], vertex_key[b])
            if pair[0] > pair[1]:
                a, b, pair = b, a, pair[::-1]
            edges[pair].append((face_id, a, b))
            local.append(pair)
        keys.append(local)

    split = {}
    new_positions, new_normals = positions.tolist(), original_normals.tolist()
    lower,upper=positions.min(axis=0),positions.max(axis=0)
    sizes = {}
    for edge, neighbours in edges.items():
        if len(neighbours) != 2:
            continue
        (f, a, b), (g, c, d) = neighbours
        if f == g or not (chosen[f] and chosen[g]):
            continue
        dist = np.linalg.norm(positions[a] - positions[b])
        bend = np.dot(face_unit[f], face_unit[g])
        # Preserve hard features, geometrically tiny triangles and duplicate
        # boundary normals. A large but flat triangle needs no new samples.
        if not (.041 < dist < .47 and bend > np.cos(np.radians(27))):
            continue
        if min(np.dot(normals[a],normals[c]),np.dot(normals[b],normals[d])) < np.cos(np.radians(6)):
            continue
        na = unit(normals[a] + normals[c])
        nb = unit(normals[b] + normals[d])
        if np.dot(na, nb) < np.cos(np.radians(37)):
            continue
        center, normal, travel = curved_midpoint(positions[a],positions[b],na,nb)
        if travel < .00065:
            continue
        # A harmonic edge may reach a wheel or panel extent. Preserve the
        # original silhouette bounds in each axis by enforcing the donor span.
        center = np.clip(center, lower, upper)
        center = np.rint(center*1e4)*.0001
        split[edge] = len(new_positions)
        new_positions.append(center)
        new_normals.append(normal)
        sizes[edge] = travel

    # Reject splits that fold, invert or collapse an adjacent face after the
    # same position quantization that the runtime uses. Reject from both faces
    # by removing the shared edge, so there is no seam or T-junction.
    new_positions = np.asarray(new_positions)
    again = True
    while again:
        reject = set()
        for face_id, face in enumerate(faces):
            order = keys[face_id]
            ids = [split.get(edge) for edge in order]
            if all(i is None for i in ids):
                continue
            pp = new_positions[face_children(face,ids)]
            plane = np.cross(pp[:,1] - pp[:,0], pp[:,2] - pp[:,0])
            if np.min(plane @ face_unit[face_id]) < .000012:
                reject.update(edge for edge in order if edge in split)
        for edge in reject:
            del split[edge]
        again = bool(reject)

    out = np.array([
        subface
        for j, original in enumerate(faces)
        for subface in face_children(original,[split.get(edge) for edge in keys[j]])
    ],dtype=np.uint16)
    print(f"  panel {material}: {len(split)} curved edges, {len(out)-len(faces)} new faces, "
          f"bounded deviation {1000*max((sizes[edge] for edge in split),default=0):.2f} mm")
    return new_positions,np.asarray(new_normals,dtype=original_normals.dtype),out
