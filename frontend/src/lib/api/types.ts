/**
 * Shapes returned by the FastAPI backend (specs/008-fastapi-backend/contracts/api.md).
 * They mirror what the former Prisma services returned, so existing UI code keeps working.
 * Enum-like fields are typed with the shared string unions in src/lib/domain.ts.
 */
import type {
  MealType,
  PriceRange,
  RestaurantType,
  ReviewStatus,
  TourStatus,
  TransportMode,
  UserRole
} from "@/lib/domain";

export type IsoDate = string;

export type AreaSummary = {
  id: string;
  slug: string;
  nameVi: string;
  nameEn: string | null;
  coverImageUrl: string;
  coverImageAlt: string;
  coverImageCredit: string | null;
};

export type ActiveArea = AreaSummary & {
  summaryVi: string;
  summaryEn: string | null;
  latitude: number;
  longitude: number;
  sortOrder: number;
  isFeatured: boolean;
  /** What the trip planner can use in this area (active restaurants, places with a location). */
  catalogCounts?: { restaurants: number; places: number };
};

export type HomeAreaCard = ActiveArea & { placeCount: number };

export type RestaurantImageRow = { url: string; alt: string };
export type TagRow = { name: string };

export type RestaurantCard = {
  id: string;
  name: string;
  slug: string;
  description: string;
  address: string;
  latitude: number;
  longitude: number;
  type: RestaurantType;
  priceRange: PriceRange;
  minPrice: number;
  maxPrice: number;
  ratingAverage: number;
  ratingCount: number;
  isVegetarianFriendly: boolean;
  isSpicy: boolean;
  averageMealMinutes: number;
  isDemo: boolean;
  /** false for real catalog data whose prices are not known yet. */
  hasPriceInfo?: boolean;
  phone?: string | null;
  area: AreaSummary;
  images: RestaurantImageRow[];
  tags: TagRow[];
};

export type Pagination = { page: number; limit: number; total: number; totalPages: number };
export type Paginated<T> = { items: T[]; pagination: Pagination };

export type OpeningHourRow = {
  id: string;
  dayOfWeek: number;
  openTime: string;
  closeTime: string;
  breakStart: string | null;
  breakEnd: string | null;
  isClosed: boolean;
};

export type MenuItemRow = {
  id: string;
  name: string;
  description: string;
  price: number;
  isVegetarian: boolean;
  isSpicy: boolean;
  allergens: string[];
};

export type MenuCategoryRow = { id: string; name: string; sortOrder: number; items: MenuItemRow[] };

export type PublicReview = {
  id: string;
  userId: string;
  restaurantId: string;
  rating: number;
  comment: string;
  status: ReviewStatus;
  createdAt: IsoDate;
  updatedAt: IsoDate;
  user: { fullName: string; avatarUrl: string | null };
};

export type OwnReview = { id: string; rating: number; comment: string; status: ReviewStatus };

export type RestaurantDetail = Omit<RestaurantCard, "images" | "tags"> & {
  areaId: string;
  culturalStory: string;
  eatingTips: string;
  isActive: boolean;
  createdAt: IsoDate;
  updatedAt: IsoDate;
  images: Array<RestaurantImageRow & { id: string; sortOrder: number }>;
  tags: Array<TagRow & { id: string }>;
  openingHours: OpeningHourRow[];
  menuCategories: MenuCategoryRow[];
  reviews: PublicReview[];
  menuImages?: Array<{ id: string; url: string; alt: string; sortOrder: number }>;
  viewer: { isFavorite: boolean; ownReview: OwnReview | null };
};

export type FavoriteEntry = {
  userId: string;
  restaurantId: string;
  createdAt: IsoDate;
  restaurant: Pick<
    RestaurantCard,
    | "id"
    | "name"
    | "slug"
    | "description"
    | "minPrice"
    | "maxPrice"
    | "ratingAverage"
    | "averageMealMinutes"
    | "hasPriceInfo"
    | "area"
    | "images"
    | "tags"
  >;
};

export type TourSummary = {
  totalCost: number;
  totalDistanceKm: number;
  totalTravelMinutes: number;
  stopCount: number;
  /** Sightseeing stops (tourist places). */
  placeStops?: number;
  /** Restaurant stops without a known price; they are left out of `totalCost`. */
  unknownCostStops?: number;
};

/** A trip stop is a meal at a restaurant or a visit to a tourist place. */
export type TourStopKind = "restaurant" | "place";

export type TourStopPlace = {
  id: string;
  areaId: string;
  slug: string;
  nameVi: string;
  nameEn: string | null;
  subtitleVi: string | null;
  address: string;
  latitude: number | null;
  longitude: number | null;
  image: { url: string; alt: string } | null;
};

export type TourListItem = {
  id: string;
  title: string;
  totalCost: number;
  totalDistanceKm: number;
  totalTravelMinutes: number;
  transportMode: TransportMode;
  area: AreaSummary | null;
  stops: Array<{
    id: string;
    kind: TourStopKind;
    restaurant: { name: string; slug: string } | null;
    place: { nameVi: string; nameEn: string | null; slug: string } | null;
    isCostKnown: boolean;
    distanceFromPreviousKm: number;
    estimatedTravelMinutes: number;
  }>;
  summary: TourSummary;
};

export type TourStopRestaurant = RestaurantCard & { areaId: string; culturalStory: string; eatingTips: string };

export type TourStop = {
  id: string;
  foodTourId: string;
  kind: TourStopKind;
  restaurantId: string | null;
  placeId: string | null;
  stopOrder: number;
  /** null for place stops (sightseeing is not a meal). */
  mealType: MealType | null;
  plannedArrivalAt: IsoDate;
  estimatedMealMinutes: number;
  estimatedTravelMinutes: number;
  distanceFromPreviousKm: number;
  estimatedCost: number;
  /** false for place stops and for restaurants without a price (their cost is 0 and left out of totals). */
  isCostKnown: boolean;
  reason: string;
  restaurant: TourStopRestaurant | null;
  place: TourStopPlace | null;
};

export type TourDetail = {
  id: string;
  userId: string;
  areaId: string | null;
  title: string;
  startAddress: string;
  startLatitude: number;
  startLongitude: number;
  startAt: IsoDate;
  durationHours: number;
  numberOfDays: number;
  numberOfPeople: number;
  budget: number;
  transportMode: TransportMode;
  preferences: Record<string, unknown>;
  totalCost: number;
  totalDistanceKm: number;
  totalTravelMinutes: number;
  status: TourStatus;
  isDemo: boolean;
  createdAt: IsoDate;
  updatedAt: IsoDate;
  area: AreaSummary | null;
  stops: TourStop[];
  summary: TourSummary;
};

export type SafeUser = {
  id: string;
  email: string | null;
  fullName: string;
  avatarUrl: string | null;
  role: UserRole;
  preferredLocale: "vi" | "en";
  isGuest: boolean;
};

export type PersonalBoard = {
  favoriteCount: number;
  tourCount: number;
  latestTour: null | {
    id: string;
    title: string;
    areaNameVi: string | null;
    areaNameEn: string | null;
    coverImageUrl: string | null;
    stopCount: number;
    totalCost: number;
    totalDistanceKm: number;
    totalTravelMinutes: number;
  };
};

export type HomePayload = {
  showDemoData: boolean;
  areas: HomeAreaCard[];
  featured: RestaurantCard[];
  food: RestaurantCard[];
  mapPins: Array<{ latitude: number; longitude: number }>;
  personal: PersonalBoard | null;
};

/** GET /api/places (real tourist sites, data_clean import). */
export type PlaceCard = {
  slug: string;
  nameVi: string;
  nameEn: string | null;
  subtitleVi: string | null;
  excerptVi: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  area: AreaSummary;
  image: { url: string; alt: string } | null;
  imageCount: number;
  isDemo: boolean;
};

export type StayCard = {
  slug: string;
  name: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  phones: string[];
  services: string[];
  area: AreaSummary;
  image: { url: string; alt: string } | null;
  isDemo: boolean;
};

export type PlaceDetail = PlaceCard & {
  code: string | null;
  descriptionVi: string;
  /** Free text set from the admin panel; null when unknown. */
  openingHoursVi: string | null;
  ticketPriceVi: string | null;
  /** `credit` is set for photos taken from elsewhere (Wikimedia Commons): author, licence, file page. */
  images: Array<{
    url: string;
    alt: string;
    credit?: { author: string | null; license: string | null; sourceUrl: string | null };
  }>;
  nearbyStays: StayCard[];
};
