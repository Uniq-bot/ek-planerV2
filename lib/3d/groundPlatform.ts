import type { SceneBounds } from "./sceneModel";

export function getGroundPlatform(
  bounds: SceneBounds,
  sunStudy: boolean
) {
  const halfDiagonal = Math.hypot(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ) / 2;
  const radius = halfDiagonal + Math.max(sunStudy ? 7 : 4, halfDiagonal * 1.25);

  return {
    position: [
      bounds.minX + (bounds.maxX - bounds.minX) / 2,
      bounds.minY - 0.012,
      bounds.minZ + (bounds.maxZ - bounds.minZ) / 2,
    ] as [number, number, number],
    diameter: radius * 2,
  };
}

// Keep Three's directional shadow sampling and color-space handling. One plane
// shades both the ground and shadows so both feather out at the same radius.
export function shadeGroundPlatform(shader: { vertexShader: string; fragmentShader: string }) {
  const varyings = "#include <common>\nvarying vec2 platformUv;\nvarying vec2 platformWorldXZ;";
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", varyings)
    .replace("#include <begin_vertex>", `
      #include <begin_vertex>
      platformUv = uv;
      platformWorldXZ = (modelMatrix * vec4(position, 1.0)).xz;
    `);
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", varyings)
    .replace(
      "gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );",
      /* glsl */ `
        vec2 centered = platformUv * 2.0 - 1.0;
        float radius = length(centered);

        // World-space X/Z keeps the grid at one metre as the model grows or moves.
        vec2 p = platformWorldXZ;
        vec2 line = abs(fract(p - 0.5) - 0.5) / max(fwidth(p), vec2(0.0001));
        float grid = 1.0 - smoothstep(0.0, 1.0, min(line.x, line.y));
        // A one-metre grid should disappear, not shimmer, once it is subpixel.
        grid *= 1.0 - smoothstep(0.18, 0.50, max(fwidth(p.x), fwidth(p.y)));

        float fade = 1.0 - smoothstep(0.58, 1.0, radius);
        vec3 ground = color * (1.0 - 0.16 * grid);
        ground *= mix(1.0 - opacity, 1.0, getShadowMask());
        gl_FragColor = vec4(ground, fade);
      `
    );
}
