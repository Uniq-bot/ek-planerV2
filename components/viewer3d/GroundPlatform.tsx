import { getGroundPlatform, shadeGroundPlatform } from "@/lib/3d/groundPlatform";
import type { SceneBounds } from "@/lib/3d/sceneModel";
import type { LightingPreset } from "./viewerTypes";

const groundColors = {
  day: "#D9AD7E",
  golden: "#DC9C63",
  night: "#344255",
} satisfies Record<LightingPreset, string>;

export function GroundPlatform({
  bounds,
  lighting,
  sunStudy,
}: {
  bounds: SceneBounds;
  lighting: LightingPreset;
  sunStudy: "day" | "night" | null;
}) {
  const { position, diameter } = getGroundPlatform(bounds, sunStudy !== null);
  const preset = sunStudy ?? lighting;

  return (
    <mesh
      position={position}
      rotation={[-Math.PI / 2, 0, 0]}
      receiveShadow
      raycast={() => {}}
    >
      <planeGeometry args={[diameter, diameter]} />
      <shadowMaterial
        color={groundColors[preset]}
        opacity={preset === "night" ? 0.32 : 0.60}
        onBeforeCompile={shadeGroundPlatform}
        transparent
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}
