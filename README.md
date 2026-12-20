# EK Planner

## Local development

Requires Node.js 22.12 or newer and a PostgreSQL database for client accounts.

```bash
npm ci
cp -n .env.example .env
# Set DATABASE_URL in .env to your local PostgreSQL connection.
npm run db:generate
npm run db:migrate
npm run dev
```

Open [the local editor](http://localhost:3000/editor). Guests can edit plans and import reference images. To import a project JSON file, use **Sign in** or **Sign up** in the toolbar. Clients can send a snapshot to an existing architect by their EK Planner email. Architects can open incoming plans as editable local copies and export them. Signing in does not upload your plans or change local saving. Only client accounts can be created through public sign-up.

### Import a plot to scale

In the 2D editor, choose **File → Import Plan Reference Image**.

1. Choose **Plot area**, select **ft²**, **m²** or **aana** under **Area unit**, and enter the **Total plot area**. Switching units converts the value and keeps the same scale. For mixed [Nepali land units](https://giwmscdnone.gov.np/media/pdf_upload/40_kj0tmxh.pdf#page=105), choose **Ropani + aana** and fill in the applicable fields.
2. If the image has margins or the plot is irregular, click the plot corners in order. Drag a corner to refine it. With no corners marked, the area applies to the whole image.
3. Pick **ft**, **in**, **m**, **cm** or **mm** under **Length unit** to set the workspace units. Check the side lengths and full image size. For example, a square of 1,369 ft² (4 aana) measures 37 ft on each side.
4. Choose **Import to scale**. The editor fits the image and updates the rulers. Imperial imports use a 1 ft (12 in) grid when the grid was at its default. Existing objects and custom grid spacing keep their dimensions.

**Two points** measures any span automatically once the scale is known. Enter the optional **Total plot area** here to calculate the distance, or type a known distance to set the scale directly. You can also use the full image width, or the paper width and print scale. Lengths can include units such as `30 ft 6 in`, `366 in` or `929.64 cm`. Print scales can be ratios such as `1:100` or equations such as `1 in = 20 ft`.

Use a flat, proportional plan. Perspective distortion and imprecise tracing affect distances. To check a known side or adjust the boundary later, choose **File → Scale and Adjust Reference Image**.

### Trace and resize a plot

Choose **Build → Drafting & structure → Plot** in 2D. Click the corners in order over a reference image or on the canvas. If you marked the boundary during import, **Use reference outline** creates the plot from those corners.

Choose **Undo corner** to correct a point. After three or more corners, click the first point, press **Enter**, or choose **Lock plot**. This closes the boundary and locks its proportions.

Select the outline and drag a square handle to scale from the opposite corner. In **Properties**, type a width, depth, side length, or total area to scale from the center. All dimensions update together. Press **Enter** to keep the change or **Esc** to cancel. The plot stays on the Dimensions layer, independent of the reference image.

### Add a dimension to a plan

In 2D, choose **Build → Drafting & structure → Dimension** or press **I**. Click the two endpoints to place a dimension in the workspace unit. With endpoint snapping on, the dimension tool snaps to the corners of a visible traced plot. Diagonal dimensions follow the selected points. Existing reference scale settings are unaffected.

### Furnish catalog artwork

The kitchen and bathroom fixtures are original, texture-free, PBR GLBs. Rebuild them with
`node scripts/build-kitchen-bath-models.mjs`. To refresh thumbnails from the installed models,
run `node scripts/build-catalog-thumbnails.mjs` with Blender installed (or set `BLENDER_BIN` to
your Blender executable). Rebuild the optional Garden Shade Tree GLB with
`node scripts/build-garden-tree-model.mjs`. Pass asset IDs to the thumbnail script to refresh just those cards. The generated WebP files
are checked in; Blender is not needed to run the editor.

Furniture and outdoor models are served from `public/models/`. Browsing Furnish only loads
thumbnails. **Add** fetches the selected model and its textures/buffers before placement.
The 3D viewer fetches only the models referenced by the visible plan and reuses files from
browser Cache Storage when available. Plans still store model IDs rather than file bytes.

Run `npm run models:manifest` after changing model files if the dev server is already running.
It is also run at normal dev/build startup. The generated manifest versions each model package
independently so changed files are downloaded without invalidating the rest of the catalog.

### Auth notes

- `/api/auth` uses Next.js Route Handlers, Prisma, and PostgreSQL. It returns the current account via GET and handles sign-up, sign-in, and sign-out via POST.
- Sessions expire after seven days. Sign-out revokes the session in the database. Passwords and session tokens are stored only as hashes.
- Use HTTPS in production. Configure a strong database password and use shared rate limiting before a multi-instance deployment. This first pass does not include password reset, email verification, paid architect onboarding, or architect verification. The architect role must be assigned by a trusted administrator. Role restrictions apply to the app’s own tools; local editor data is still available in the browser.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
