
export interface Listing {
  id: string;
  sourceUrl: string;
  name: string | null;
  locality: string | null;
  city: string | null;
  price: string | null;
  priceType: string | null;
  openingHours: string | null;
  seats: number | null;
  amenities: string[];
  photos: string[];
}

export interface ListingExtractionSuccess {
  requestedUrl: string;
  ok: true;
  listing: Listing;
}

export interface ListingExtractionFailure {
  requestedUrl: string;
  ok: false;
  error: string;
}

export type ListingExtractionResult =
  | ListingExtractionSuccess
  | ListingExtractionFailure;

export interface ExtractResponse {
  results: ListingExtractionResult[];
}
