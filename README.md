This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Generation

After extracting 3–4 listings, Smart Design sends at most one size-limited
representative photo per listing to `POST /api/generate` and returns validated
`PostDesign` instructions for the carousel. The React preview renders the
original listing photos and applies the headline, exact price, CTA, theme,
font, and GoFloaters logo as editable overlays.

Page 3 uses Nano Banana as the only visible generation mode. It generates one
square background per checked listing, using all of that listing's selected
photos (up to six and 4 MB combined). Requests are sequential; completed
posters are kept if another listing fails, and each poster can be retried.
Generation is disabled unless `ENABLE_PAID_IMAGE_GENERATION=true`; the server
enforces this before any image request. Exact text, price, CTA, and logo remain
programmatic editable overlays.

Set `GEMINI_API_KEY`, `GEMINI_TEXT_MODEL`, and `GEMINI_IMAGE_MODEL` in the
server-only `.env.local` file. Defaults are shown in `.env.example`. Smart
Design remains available to the backend but is not exposed as a UI mode.

## Studio workflow

The studio starts with three or four listing URLs, then extracts details on the
review step. The review keeps original extraction results separate from manual
edits, supports selecting listings and photographs, and finalizes those choices
before generation. Opening hours and seat counts are shown only when present in
listing structured data or FAQ content; missing values remain unset.

Generation uses only selected listings and their checked photographs. The
poster editor keeps independent copy and style for each slide; changes update
the canvas and real poster thumbnails without another Gemini request. Regenerate
the active background after changing its creative direction. The download menu
exports the current, selected, or all posters as separate 1080 × 1080 PNGs.
Sharing uses native file sharing when supported and otherwise downloads the
poster; the copied app link does not include generated artwork. Listing photos
are fetched through the validated `/api/image` route so the PNG renderer does
not depend on cross-origin image access.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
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

