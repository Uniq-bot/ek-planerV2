# Wall texture assets

Wall material sources stay under `public/textures`. The asset script discovers named materials from `.gltf` files and reads each material's base color, normal, and metallic-roughness images. Standalone base color images can also be placed under `public/textures/walls/<category>/` (for example `walls/brick/` or `walls/paint/`). Names and folder paths determine the display name and category; normal, roughness, AO, and metallic sidecar images are not treated as standalone materials.

`npm run dev` and `npm run build` run `scripts/build-wall-texture-manifest.mjs`. It writes the browser manifest to `lib/wallTextures/manifest.generated.ts` and optimized maps to `public/wall-materials/`. Base color maps are resized to fit within 1024 × 1024 WebP; data maps are resized losslessly to the same limit; previews are 256 × 256 WebP. Original source files are kept unchanged.

Add source assets first, then run the dev server or production build so the manifest and runtime images are regenerated. Wall assignments store the stable material asset ID and real-world repeat dimensions in metres.
