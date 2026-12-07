# GoFloaters Studio

GoFloaters Studio is an internal, three-page MVP for turning GoFloaters
workspace listings into editable social posters. It uses Next.js, TypeScript,
the Gemini API, and client-side PNG rendering.

## Three-page workflow

1. **Enter listing URLs:** Provide three or four distinct GoFloaters listing
   URLs (three required, one optional).
2. **Review listings:** Extracted details and photos can be checked and edited.
   Select which listings and photos to use, then finalize the review. Partial
   extraction success is retained; missing data is shown as unavailable.
3. **Generate and edit posters:** Nano Banana generates one square background
   for each selected listing. Generation is sequential, and successful posters
   remain available if another request fails. Edit the headline, caption, CTA,
   theme, layout, and font without another model request. Regenerate an
   individual poster when desired. Download the current, selected, or all
   posters as separate 1080 × 1080 PNG files.

Nano Banana is the only generation mode shown in the UI. The Smart Design
provider remains available through the server API, but is not a visible
workflow option. The official logo, verified listing details, prices, and
editable copy are rendered by the application as overlays; generated imagery
is a background, not a source of exact text or listing facts.

Each poster can use up to six selected reference photos, with a combined
server-side input limit of 4 MB. If the selected photos exceed those limits,
the request fails with an instruction to adjust photo selection on Page 2.
Listing images are fetched through the validated `/api/image` route for
cross-origin-safe preview and export.

## Requirements and local setup

- Node.js 20.9 or later
- npm
- A Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey)
  for model-backed features

Install dependencies and create a local environment file:

```powershell
npm install
Copy-Item .env.example .env.local
```

On macOS/Linux, use `cp .env.example .env.local` instead. Set `GEMINI_API_KEY`
in `.env.local`; keep the key server-side and never add a `NEXT_PUBLIC_` prefix.
The image model remains disabled until `ENABLE_PAID_IMAGE_GENERATION=true`.
Leave it `false` unless the project has authorized, billing-enabled access and
you intend to pay for image generation.

Run the app locally:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Before deploying, run:

```bash
npx tsc --noEmit
npm run lint
npm run build
```

## Environment variables

| Variable | Purpose | Default |
| --- | --- | --- |
| `GEMINI_API_KEY` | Server-side Gemini API credential | unset |
| `GEMINI_TEXT_MODEL` | Smart Design text/structured-output provider | `gemini-3.1-flash-lite` |
| `GEMINI_IMAGE_MODEL` | Nano Banana poster background provider | `gemini-nano-banana-2.1` |
| `ENABLE_PAID_IMAGE_GENERATION` | Server-side gate for paid image generation; only the literal `true` enables it | `false` |

These settings are read on the server. `.env.local` is ignored by Git;
`.env.example` contains names and safe defaults only.

## Gemini API costs

Gemini usage is billed by Google, not by this app. Prices and free-tier
availability can change; confirm the current rates and your account limits on
the official [Gemini API pricing page](https://ai.google.dev/gemini-api/docs/pricing)
before enabling paid generation.

At the time of writing, the standard Nano Banana 2.1 price lists image input at
$1.50 per million input tokens and generated image output at $30 per million
image tokens. Its default 1K image uses 1,120 output tokens, currently about
**$0.0336 per generated image**. 2K and 4K image outputs are listed at about
$0.0504 and $0.113 respectively. Prompt and selected-photo inputs, any text
output, applicable taxes, and retries can add cost. The app creates one image
per selected listing; every retry is another model request. The app does not
estimate or cap account spend.

Smart Design uses Gemini 3.1 Flash-Lite. Its current published standard rates
are $0.25 per million text/image/video input tokens and $1.50 per million
output tokens; the pricing page currently lists a free tier for this model.
Free-tier access is subject to Google’s availability, quotas, and terms. It is
not the visible UI generation mode. Google’s pricing page notes that free-tier
content may be used to improve its products; review the linked terms and avoid
sending confidential data through free-tier calls.

## Vercel deployment

1. Push the repository to GitHub and import it in
   [Vercel](https://vercel.com/new). Vercel should detect the Next.js framework;
   the production build command is `npm run build`.
2. In **Project Settings → Environment Variables**, add `GEMINI_API_KEY`,
   `GEMINI_TEXT_MODEL`, `GEMINI_IMAGE_MODEL`, and
   `ENABLE_PAID_IMAGE_GENERATION`. Configure the key for the environments that
   need it. Start with paid generation set to `false`.
3. Deploy a Preview, verify listing extraction and server configuration, and
   check the Vercel function logs. To enable Nano Banana, confirm Google API
   billing and set `ENABLE_PAID_IMAGE_GENERATION` to `true` for the intended
   environment, then create a new deployment. Vercel environment changes apply
   to new deployments.
4. Review the project’s Vercel function-duration and bandwidth limits. Model
   generation is synchronous and may take long enough to hit deployment-plan
   limits; no background job or persistent queue is configured.

Never commit `.env.local`, place the API key in client-side code, or enable
paid generation on a public deployment without appropriate access and spend
controls.

## Known limitations

- There is no authentication, database, saved project, or persistent poster
  sharing. Listings, edits, and generated images are held in browser memory and
  are lost on refresh. **Copy app link** copies only the app URL, not the
  artwork.
- The app is intended for internal use. Its API throttling is in-memory and is
  not a durable per-user quota or billing cap; serverless instances may not
  share that state.
- Extraction depends on GoFloaters’ current public listing HTML and structured
  data. Site changes, unavailable pages, or missing fields can produce partial
  results. The extractor does not bypass access restrictions.
- Native file sharing depends on browser support; otherwise the app downloads
  the current poster. Multi-poster downloads are separate PNGs; ZIP packaging
  is not implemented.
- Generated backgrounds can vary in composition and may not perfectly
  preserve every photo detail. Exact listing information and branding remain
  application-rendered overlays.
