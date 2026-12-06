import { getGroundPlatform, shadeGroundPlatform } from "./groundPlatform";

const bounds = { minX: 12, maxX: 20, minY: -0.15, maxY: 3, minZ: -9, maxZ: -5 };

test("centers the platform below the model and puts every corner inside the solid ground", () => {
  const { position, diameter } = getGroundPlatform(bounds, false);
  expect(position).toEqual([16, -0.162, -7]);
  const cornerRadius = Math.hypot(4, 2);
  expect(cornerRadius / (diameter / 2)).toBeLessThan(0.58);
});

test("allows more room for study shadows on compact scenes", () => {
  const small = { ...bounds, maxX: 13, maxZ: -8 };
  expect(getGroundPlatform(small, true).diameter).toBeGreaterThan(getGroundPlatform(small, false).diameter);
  expect(getGroundPlatform(small, false).diameter).toBeGreaterThan(8);
});

test("uses Three's shadow mask and output color handling with a feathered grid", () => {
  const shader = {
    vertexShader: "#include <common>\n#include <begin_vertex>",
    fragmentShader: `
      #include <common>
      gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );
      #include <colorspace_fragment>
    `,
  };
  shadeGroundPlatform(shader);
  expect(shader.vertexShader).toContain("platformUv = uv;");
  expect(shader.vertexShader).toContain("platformWorldXZ = (modelMatrix");
  expect(shader.fragmentShader).not.toContain("opacity * ( 1.0 - getShadowMask() )");
  expect(shader.fragmentShader).toContain("mix(1.0 - opacity, 1.0, getShadowMask())");
  expect(shader.fragmentShader).toContain("vec4(ground, fade)");
  expect(shader.fragmentShader).toContain("#include <colorspace_fragment>");
});
