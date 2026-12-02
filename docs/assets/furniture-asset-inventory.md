# Furniture asset inventory and acquisition list

## Current repository status

No Sketchfab model files have been acquired or bundled yet. Sketchfab's indexed results listed the candidates below as downloadable with a **CC Attribution** label and showed the estimated triangle counts. Direct model-page access from the available browser returned HTTP 403, so the download panel, current license version, actual format, exact copy-ready attribution, and file sizes could not be verified. The entries below are acquisition candidates, not installed assets. Do not treat a candidate as cleared for release until its live model page and download dialog have been checked.

The installed asset registry is in `lib/3d/assets/furnitureAssets.ts`. Pending candidates carry `modelPath: null`, so they are not requested by the viewer. The viewer continues to render its existing per-object placeholder until a local GLB/glTF file is acquired and registered.

## Curated candidates

Sketchfab search-result triangle counts are estimates, not measurements of downloaded files. The source file size, optimized size, and optimization fields remain **not acquired** until the actual files are available.

| Internal ID | Category | Model and creator | Sketchfab page | License label | Est. triangles | Suggested local path | File size / optimization |
| --- | --- | --- | --- | --- | ---: | --- | --- |
| `sofa-modern-minimalist` | Sofa | Modern Minimalist Fabric Sofa — Sempay_3D | [Sketchfab](https://sketchfab.com/3d-models/modern-minimalist-fabric-sofa-be39bf64cf4c4a02b55a0ef1d40e1fbb) | CC Attribution | 9,900 | `public/models/furniture/sofas/sofa-modern-minimalist.glb` | Not acquired |
| `sofa-victorian` | Sofa | Victorian Style Sofa — ryankentpaule | [Sketchfab](https://sketchfab.com/3d-models/victorian-style-sofa-919854763a7640dc8c72afbfccd3e3ee) | CC Attribution | 26,300 | `public/models/furniture/sofas/sofa-victorian.glb` | Not acquired |
| `bed-modern` | Bed | Modern Bed — Ren Viro Store | [Sketchfab](https://sketchfab.com/3d-models/modern-bed-5610453d90754b6d8ec982bae336f94e) | CC Attribution | 73,500 | `public/models/furniture/beds/bed-modern.glb` | Not acquired; source description reports 4K textures, so review/resizing is needed |
| `bed-simple` | Bed | Simple Bed 3D Model | Low Poly Furniture Bed — Mrxxx | [Sketchfab](https://sketchfab.com/3d-models/simple-bed-3d-model-low-poly-furniture-bed-39f61b6ead4e4f75ae9778b0863e763d) | CC Attribution | 37,600 | `public/models/furniture/beds/bed-simple.glb` | Not acquired |
| `chair-dining-upholstered` | Dining chair | Modern Upholstered Dining Chair — SaretiX | [Sketchfab](https://sketchfab.com/3d-models/modern-upholstered-dining-chair-16974357da424390b48d9ad2eff6e07f) | CC Attribution | 19,400 | `public/models/furniture/chairs/chair-dining-upholstered.glb` | Not acquired; search result lists GLB among available formats |
| `chair-dining-wooden` | Dining chair | Wooden Dining Chair — MadeByYeshe | [Sketchfab](https://sketchfab.com/3d-models/wooden-dining-chair-61837ea5c8924eb0babc89e68c1dce66) | CC Attribution | 14,200 | `public/models/furniture/chairs/chair-dining-wooden.glb` | Not acquired |
| `table-wood-dining` | Dining table | Table — yryabchenko | [Sketchfab](https://sketchfab.com/3d-models/table-1132fa2850a24917892733566bd68e74) | CC Attribution | 3,400 | `public/models/furniture/tables/table-wood-dining.glb` | Not acquired |
| `table-white-low-poly` | Dining table | White Table - Low Poly Furniture — sktchfbe | [Sketchfab](https://sketchfab.com/3d-models/white-table-low-poly-furniture-9a70b215889f44bf8b05fff5480330a8) | CC Attribution | 456 | `public/models/furniture/tables/table-white-low-poly.glb` | Not acquired |
| `desk-modern-simple` | Office desk | Simple Modern Desk — Bazdy | [Sketchfab](https://sketchfab.com/3d-models/simple-modern-desk-9b925372278e4a47b6cbbe8005cbef11) | CC Attribution | 13,300 | `public/models/furniture/desks/desk-modern-simple.glb` | Not acquired |
| `chair-office-low-poly` | Office chair | Office Chair — abhisina | [Sketchfab](https://sketchfab.com/3d-models/office-chair-335cb5fab0814c968155650ca93f6fc1) | CC Attribution | 10,900 | `public/models/furniture/chairs/chair-office-low-poly.glb` | Not acquired |
| `wardrobe-low-poly` | Wardrobe | Wardrobe/Closet in low poly — BraveShadingCreations | [Sketchfab](https://sketchfab.com/3d-models/wardrobecloset-in-low-poly-ab04fc9439554f5c94fa33bc6bbdd230) | CC Attribution | 2,900 | `public/models/furniture/wardrobes/wardrobe-low-poly.glb` | Not acquired; source page describes approximately 1.0 × 1.7 × 0.6 m bounds |
| `cabinet-kitchen-01` | Kitchen cabinet | Kitchen cabinet 1 — ms_Butor | [Sketchfab](https://sketchfab.com/3d-models/kitchen-cabinet-1-6ad39b0f52ad439ea12cbfdc1a1dd37f) | CC Attribution | 4,700 | `public/models/furniture/cabinets/cabinet-kitchen-01.glb` | Not acquired |
| `bookshelf-wooden` | Bookshelf | Bookshelf — Yağız Solmaz | [Sketchfab](https://sketchfab.com/3d-models/bookshelf-b622a0d9698d4c52ae2b9e06376adfe1) | CC Attribution | 4,700 | `public/models/furniture/shelves/bookshelf-wooden.glb` | Not acquired |
| `table-modern-side` | Side table | Side Table — amanpatel9725 | [Sketchfab](https://sketchfab.com/3d-models/side-table-2c7af5706fc147edb40ab2109bf71257) | CC Attribution | 13,700 | `public/models/furniture/tables/table-modern-side.glb` | Not acquired |

## Manual acquisition steps

1. Open a candidate's Sketchfab page and verify that it is still downloadable, the exact license is still **CC Attribution**, and the creator's download panel permits the intended redistribution in this application.
2. Copy the attribution text from Sketchfab's download panel. Do not rely on the provisional text in this inventory if it differs.
3. Download the supplied GLB/glTF using the site's normal download control. Do not use private endpoints, API workarounds, or alternate download methods if the page requires authentication.
4. Preserve the downloaded source archive and record its file size. If optimization is needed, keep an original/reproducible source copy where license and repository size allow; record the optimized size and every transformation.
5. Place the optimized file at its suggested path, then change its registry entry from `pending-download` to `installed` and set `modelPath` to the public path.
6. Add the exact attribution to `furniture-attributions.md`. Check the model's materials, orientation, bounds, and license before shipping it.

Sketchfab explains that CC BY allows sharing/editing with creator credit, subject to any additional license variant shown on an individual model page. See [Sketchfab's license-filter guide](https://sketchfab.com/blogs/community/refine-downloadable-model-searches-with-new-license-filters/) and [Sketchfab's attribution guidance](https://www.sketchfab.com/blogs/community/setting-up-your-model-properties/).
