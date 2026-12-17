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
