/** Shapes of the content admin API (/api/admin/places|stays|restaurants|areas, backend/app/modules/admin/content.py). */

export type AreaRef = { id: string; slug: string; nameVi: string; nameEn: string | null };

export type AreaOption = AreaRef & { latitude: number; longitude: number; isActive: boolean };

export type AdminImage = { id: string; url: string; alt: string; sortOrder: number; kind?: "photo" | "menu" };

export type Pagination = { page: number; limit: number; total: number; totalPages: number };

export type Page<T> = { items: T[]; pagination: Pagination };

/** Provenance of imported records: source URLs / dataset ids and flags ("needs_review", "source:wikipedia", ...). */
type Provenance = { flags: string[]; sources: string[] };

type Audit = {
  editedFields: string[];
  editedAt: string | null;
  editedBy: string | null;
  updatedAt: string;
  createdAt: string;
};

export type AdminPlaceSummary = {
  id: string;
  slug: string;
  nameVi: string;
  subtitleVi: string | null;
  address: string;
  hasCoordinates: boolean;
  isActive: boolean;
  isDemo: boolean;
  area: AreaRef;
  image: { url: string; alt: string } | null;
  imageCount: number;
  edited: boolean;
  updatedAt: string;
} & Provenance;

export type AdminPlace = Audit &
  Provenance & {
    id: string;
    slug: string;
    code: string | null;
    nameVi: string;
    nameEn: string | null;
    subtitleVi: string | null;
    descriptionVi: string;
    address: string;
    latitude: number | null;
    longitude: number | null;
    openingHoursVi: string | null;
    ticketPriceVi: string | null;
    sortOrder: number;
    isActive: boolean;
    isDemo: boolean;
    area: AreaRef;
    images: AdminImage[];
    _count: { tourStops: number };
  };

export type StayService = "lodging" | "dining";

export type AdminStaySummary = {
  id: string;
  slug: string;
  name: string;
  address: string;
  phones: string[];
  services: StayService[];
  hasCoordinates: boolean;
  isActive: boolean;
  isDemo: boolean;
  area: AreaRef;
  image: { url: string; alt: string } | null;
  imageCount: number;
  edited: boolean;
  updatedAt: string;
} & Provenance;

export type AdminStay = AdminStaySummary &
  Audit & {
    latitude: number | null;
    longitude: number | null;
    images: AdminImage[];
    restaurant: { id: string; name: string } | null;
  };

export type AdminRestaurant = Provenance & {
  id: string;
  name: string;
  slug: string;
  description: string;
  culturalStory: string;
  eatingTips: string;
  address: string;
  latitude: number;
  longitude: number;
  type: string;
  priceRange: string;
  minPrice: number;
  maxPrice: number;
  hasPriceInfo: boolean;
  phone: string | null;
  averageMealMinutes: number;
  ratingAverage: number;
  ratingCount: number;
  isVegetarianFriendly: boolean;
  isSpicy: boolean;
  isActive: boolean;
  isDemo: boolean;
  stayId: string | null;
  area: AreaRef;
  images: AdminImage[];
  editedFields: string[];
  editedAt: string | null;
  updatedAt: string;
  _count: { reviews: number; favorites: number; tourStops: number };
};

export type AdminArea = {
  id: string;
  slug: string;
  nameVi: string;
  nameEn: string | null;
  summaryVi: string;
  summaryEn: string | null;
  descriptionVi: string | null;
  descriptionEn: string | null;
  coverImageUrl: string;
  coverImageAlt: string;
  coverImageCredit: string | null;
  isActive: boolean;
  updatedAt: string;
};

export type ImageResource = "places" | "stays" | "restaurants";

export type AdminEnums = { restaurantTypes: string[]; priceRanges: string[] };
