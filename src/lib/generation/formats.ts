export const POSTER_FORMAT_IDS = ["square", "portrait", "story"] as const;
export type PosterFormatId = (typeof POSTER_FORMAT_IDS)[number];

export const POSTER_FORMATS = {
  square: {
    label: "Square post",
    ratio: "1:1",
    width: 1080,
    height: 1080,
  },
  portrait: {
    label: "Portrait carousel",
    ratio: "4:5",
    width: 1080,
    height: 1350,
  },
  story: {
    label: "Story",
    ratio: "9:16",
    width: 1080,
    height: 1920,
  },
} satisfies Record<
  PosterFormatId,
  { label: string; ratio: string; width: number; height: number }
>;
