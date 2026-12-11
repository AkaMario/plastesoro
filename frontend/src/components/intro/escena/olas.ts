// Olas del mar: la misma fórmula se usa en el shader (GPU) y en JS para que las botellas floten
// exactamente sobre la superficie.
export const OLAS: [number, number, number, number, number][] = [
  // dirección x, dirección z, longitud de onda (m), amplitud (m), velocidad
  [1.0, 0.25, 3.4, 0.034, 0.9],
  [-0.35, 1.0, 2.1, 0.022, 1.1],
  [0.7, -0.6, 1.25, 0.012, 1.5],
  [-0.9, -0.3, 0.7, 0.006, 2.1],
];

export function alturaOla(x: number, z: number, t: number) {
  let y = 0;
  for (const [dx, dz, l, a, v] of OLAS) {
    const n = Math.hypot(dx, dz);
    const k = (Math.PI * 2) / l;
    y += a * Math.sin(k * ((dx / n) * x + (dz / n) * z) - t * v * 1.6);
  }
  return y;
}

/** GLSL equivalente: devuelve altura y pendiente (dy/dx, dy/dz) */
export const GLSL_OLAS = /* glsl */ `
vec3 olas(vec2 p, float t) {
  float y = 0.0; float gx = 0.0; float gz = 0.0;
  ${OLAS.map(([dx, dz, l, a, v]) => {
    const n = Math.hypot(dx, dz);
    const k = (Math.PI * 2) / l;
    return `{
    vec2 d = vec2(${(dx / n).toFixed(5)}, ${(dz / n).toFixed(5)});
    float f = ${k.toFixed(5)} * dot(d, p) - t * ${(v * 1.6).toFixed(5)};
    y += ${a.toFixed(5)} * sin(f);
    float c = ${(a * k).toFixed(5)} * cos(f);
    gx += c * d.x; gz += c * d.y;
  }`;
  }).join("\n  ")}
  return vec3(y, gx, gz);
}
`;
