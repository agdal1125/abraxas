// Object-space grain shared by the characters and the objects they hold.
export const SURFACE_GRAIN = /* glsl */ `
  float dust(vec3 p) {
    p = fract(p * .1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  float fibres(vec2 p) {
    vec2 grid = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    float a = mix(dust(vec3(grid, 1.)), dust(vec3(grid + vec2(1., 0.), 1.)), f.x);
    float b = mix(dust(vec3(grid + vec2(0., 1.), 1.)), dust(vec3(grid + 1., 1.)), f.x);
    return mix(a, b, f.y) - .5;
  }
`;
