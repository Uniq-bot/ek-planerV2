# Furniture assets

The left sidebar reads its items from `lib/3d/assets/furnitureAssets.ts`. Add a
registry entry for each local `.gltf` or `.glb` model; the cards, category
filters, 2D footprints, and 3D model selection are derived from that entry.

Keep model files and any external buffers or textures together below
`public/models/furniture/`. Give each item a stable `id`, a public `modelPath`,
a preview image, a category, a compatible plan object type, and default
dimensions in millimetres. Include the source and license attribution alongside
the asset. The library tests check that model, preview, license, buffer, and
texture files are present.

`FurnitureObject.assetId` links a placed 2D footprint to the same registry
entry used by the 3D viewer. The 3D viewer fits the source model to the saved
instance dimensions, so edits in the 2D properties remain in sync.

The GLTF loader uses the locally bundled Draco decoder in `public/draco/`.
Three.js GLTFLoader handles WebP texture extensions directly. Do not run model
optimization from the application; optimize assets offline before adding them.
