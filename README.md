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
3. **Generate and edit posters:** Gemini drafts distinct, concise copy for the
   selected listings using the GoFloaters voice and an optional tone brief. It
   also drafts editable, platform-specific Instagram and LinkedIn carousel
   captions with hashtags. Nano Banana then generates one square background per
   selected listing.
   Generation is sequential, and successful posters remain available if another
   request fails. Edit the headline, caption, CTA, theme, layout, and font
   without another model request. Explicitly draft fresh copy and captions or
   regenerate an individual background when desired. Preview and finalize a
   square post (1080 × 1080), portrait carousel slide (1080 × 1350), or story
   (1080 × 1920) before downloading the current, selected, or all posters as
   separate PNG files. Copy Instagram and LinkedIn captions independently.

Nano Banana is the only image-generation mode shown in the UI. The Smart Design
text provider is used internally for copywriting, not as a user-selectable
mode. A batch uses one Gemini text request for poster copy and both social
captions, plus one paid image request per selected listing; explicitly drafting
fresh copy and captions uses one additional text request. Model pricing and
quota depend on the configured Gemini account.
The official logo, verified listing details and prices are rendered by the
application as overlays; generated imagery is a background, not a source of
exact text or listing facts.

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

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses `next/font/google` to load the GoFloaters Studio brand fonts:
DM Sans and Inter.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
# listing-to-post-generator
