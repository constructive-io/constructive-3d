/**
 * Normals that make a faceted shape read as a rounded one.
 *
 * A car or a person is built of flat faces, and drawn flat each face is one tone, with a hard line where it meets
 * the next. A real panel is curved: light runs across it. So where two faces meet at less than `crease`, the
 * corner they share is given one normal between theirs, and the light runs across the join. Where they meet more
 * sharply (the edge of a box, a wheel's rim) the edge stays an edge.
 *
 * Each face counts by its size and by the angle it has at the corner, so a large flat face stays flat and it is
 * the small face beside it, the chamfer, that carries the turn. Faces of different colours are different things
 * and are not joined.
 *
 * An edge that stays an edge is still not a knife: a pressed panel turns over a radius, and that radius catches
 * the light as a bright line. So each corner also carries `c3dRound`, the way the shape faces there if every join
 * were rounded, and `c3dEdge`, how far it is from each sharp edge of its face. A material can lean the normal
 * toward `c3dRound` within a finger's width of such an edge (`surfaceDetail` does, for paint) and the edge reads
 * as turned, with no geometry added.
 */
import { type BufferGeometry, Float32BufferAttribute } from 'three';

/** Gives a mesh of separate triangles rounded normals. `crease`, in degrees, is the sharpest join that is rounded. */
export function roundNormals(geometry: BufferGeometry, crease = 50): void {
  const position = geometry.getAttribute('position'), color = geometry.getAttribute('color');
  if (!position || geometry.getIndex() || position.count % 3 !== 0) return;
  const at = position.array as ArrayLike<number>, tint = color?.array as ArrayLike<number> | undefined;
  const count = position.count, faces = count / 3, limit = Math.cos(crease * Math.PI / 180);
  // Each face: which way it faces, and how much each of its corners counts (its area times the corner's angle).
  const facing = new Float32Array(faces * 3), weight = new Float32Array(count);
  for (let f = 0; f < faces; f++) {
    const p = f * 9, edge = (a: number, b: number, k: number) => at[p + b * 3 + k] - at[p + a * 3 + k];
    const ux = edge(0, 1, 0), uy = edge(0, 1, 1), uz = edge(0, 1, 2), vx = edge(0, 2, 0), vy = edge(0, 2, 1), vz = edge(0, 2, 2);
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, area = Math.hypot(nx, ny, nz);
    if (area > 0) { facing[f * 3] = nx / area; facing[f * 3 + 1] = ny / area; facing[f * 3 + 2] = nz / area; }
    for (let c = 0; c < 3; c++) {
      const a = (c + 1) % 3, b = (c + 2) % 3;
      const x1 = edge(c, a, 0), y1 = edge(c, a, 1), z1 = edge(c, a, 2), x2 = edge(c, b, 0), y2 = edge(c, b, 1), z2 = edge(c, b, 2);
      const lengths = Math.hypot(x1, y1, z1) * Math.hypot(x2, y2, z2);
      weight[f * 3 + c] = lengths > 0 ? area * Math.acos(Math.min(1, Math.max(-1, (x1 * x2 + y1 * y2 + z1 * z2) / lengths))) : 0;
    }
  }
  // Corners at one place, to a tenth of a millimetre, of one colour.
  const places = new Map<string, number[]>();
  for (let i = 0; i < count; i++) {
    const key = Math.round(at[i * 3] * 1e4) + ' ' + Math.round(at[i * 3 + 1] * 1e4) + ' ' + Math.round(at[i * 3 + 2] * 1e4)
      + (tint ? ' ' + Math.round(tint[i * 3] * 255) + ' ' + Math.round(tint[i * 3 + 1] * 255) + ' ' + Math.round(tint[i * 3 + 2] * 255) : '');
    const there = places.get(key);
    if (there) there.push(i); else places.set(key, [i]);
  }
  const normals = new Float32Array(count * 3), round = new Float32Array(count * 3), place = new Int32Array(count);
  let named = 0;
  for (const corners of places.values()) {
    for (const i of corners) {
      place[i] = named;
      const f = Math.floor(i / 3) * 3;
      // The normal: of the faces here that meet this one at less than the crease. And `round`: of all that do not face away.
      let x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0;
      for (const j of corners) {
        const g = Math.floor(j / 3) * 3, same = facing[f] * facing[g] + facing[f + 1] * facing[g + 1] + facing[f + 2] * facing[g + 2];
        if (same >= limit) { x += facing[g] * weight[j]; y += facing[g + 1] * weight[j]; z += facing[g + 2] * weight[j]; }
        if (same > -0.5) { rx += facing[g] * weight[j]; ry += facing[g + 1] * weight[j]; rz += facing[g + 2] * weight[j]; }
      }
      const length = Math.hypot(x, y, z), all = Math.hypot(rx, ry, rz);
      if (length > 0) { normals[i * 3] = x / length; normals[i * 3 + 1] = y / length; normals[i * 3 + 2] = z / length; }
      else { normals[i * 3] = facing[f]; normals[i * 3 + 1] = facing[f + 1]; normals[i * 3 + 2] = facing[f + 2]; }
      if (all > 0) { round[i * 3] = rx / all; round[i * 3 + 1] = ry / all; round[i * 3 + 2] = rz / all; }
      else { round[i * 3] = facing[f]; round[i * 3 + 1] = facing[f + 1]; round[i * 3 + 2] = facing[f + 2]; }
    }
    named++;
  }
  // The sharp edges: those where a face meets another beyond the crease, and not folded right back on itself.
  const edges = new Map<number, number[]>(), edgeOf = (f: number, c: number): number => {
    const a = place[f * 3 + (c + 1) % 3], b = place[f * 3 + (c + 2) % 3];
    return Math.min(a, b) * named + Math.max(a, b);
  };
  for (let f = 0; f < faces; f++) for (let c = 0; c < 3; c++) {
    const key = edgeOf(f, c), there = edges.get(key);
    if (there) there.push(f); else edges.set(key, [f]);
  }
  // For each corner, how far it is from each edge of its face that is sharp (the edge opposite corner 0, 1, 2);
  // far, for an edge that is not. Across the face that runs evenly, so it is the distance at every point.
  const far = 1e3, edge = new Float32Array(count * 3).fill(far);
  for (let f = 0; f < faces; f++) for (let c = 0; c < 3; c++) {
    const sharp = edges.get(edgeOf(f, c))!.some(g => {
      const same = facing[f * 3] * facing[g * 3] + facing[f * 3 + 1] * facing[g * 3 + 1] + facing[f * 3 + 2] * facing[g * 3 + 2];
      return g !== f && same < limit && same > -0.5;
    });
    if (!sharp) continue;
    // The height of the face over this edge: twice its area over the edge's length.
    const a = f * 9 + ((c + 1) % 3) * 3, b = f * 9 + ((c + 2) % 3) * 3, o = f * 9 + c * 3;
    const ex = at[b] - at[a], ey = at[b + 1] - at[a + 1], ez = at[b + 2] - at[a + 2], ox = at[o] - at[a], oy = at[o + 1] - at[a + 1], oz = at[o + 2] - at[a + 2];
    const long = Math.hypot(ex, ey, ez), height = long > 0 ? Math.hypot(ey * oz - ez * oy, ez * ox - ex * oz, ex * oy - ey * ox) / long : 0;
    for (let k = 0; k < 3; k++) edge[(f * 3 + k) * 3 + c] = k === c ? height : 0;
  }
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('c3dRound', new Float32BufferAttribute(round, 3));
  geometry.setAttribute('c3dEdge', new Float32BufferAttribute(edge, 3));
}
