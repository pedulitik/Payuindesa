export type AppSection = 'peta' | 'pasar' | 'ojek' | 'lapak' | 'pesanan';

export type PortalRoleTab = 'pelapak' | 'driver' | 'superadmin';

export type MerchantCategory =
  | 'bengkel_motor'
  | 'bengkel_mobil'
  | 'warung_makan'
  | 'umkm';

export type ProductCategory =
  | 'hasil_tani'
  | 'kuliner'
  | 'kerajinan'
  | 'jasa_bengkel';

export type ImagePreset = 'beras' | 'kopi' | 'kuliner' | 'kerajinan' | 'pasar';

export type ServiceType =
  | 'payuride'
  | 'payucar'
  | 'payusend'
  | 'payufood'
  | 'pasar';

export type OrderStatus =
  | 'menunggu'
  | 'diproses'
  | 'diantar'
  | 'selesai'
  | 'dibatalkan';

export type PaymentMethod = 'COD' | 'QRIS' | 'TRANSFER';

export type VehicleType = 'motor' | 'mobil';

export type ReviewTargetType = 'merchant' | 'driver';

export const BOOTSTRAPPED_SUPERADMIN_EMAIL = 'pedulitik@gmail.com';

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface UserProfileRecord {
  id: string;
  uid: string;
  displayName: string;
  villageName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminRecord {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  role: 'superadmin';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DriverRecord {
  id: string;
  ownerId: string;
  fullName: string;
  vehicleType: VehicleType;
  vehicleModel: string;
  plateNumber: string;
  villageArea: string;
  whatsapp: string;
  isOnline: boolean;
  isVerified: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MerchantRecord {
  id: string;
  ownerId: string;
  businessName: string;
  category: MerchantCategory;
  description: string;
  villageArea: string;
  openHours: string;
  whatsapp: string;
  lat: number;
  lng: number;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProductRecord {
  id: string;
  ownerId: string;
  merchantId: string;
  merchantName: string;
  name: string;
  category: ProductCategory;
  price: number;
  unit: string;
  villageArea: string;
  description: string;
  imagePreset: ImagePreset;
  isAvailable: boolean;
  isCatalogShowcase?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrderRecord {
  id: string;
  customerId: string;
  customerName: string;
  serviceType: ServiceType;
  pickupLabel: string;
  destinationLabel: string;
  distanceKm: number;
  etaMinutes: number;
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  notes: string;
  itemsSummary: string;
  status: OrderStatus;
  driverId?: string;
  driverName?: string;
  merchantId?: string;
  merchantName?: string;
  merchantOwnerId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ReviewRecord {
  id: string;
  authorId: string;
  authorName: string;
  targetType: ReviewTargetType;
  targetId: string;
  targetName: string;
  rating: number;
  comment: string;
  orderId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RatingAggregate {
  average: number;
  count: number;
}

export interface CartItem {
  product: ProductRecord;
  quantity: number;
}

export interface LivePlaceResult {
  id: string;
  source: 'google_places' | 'community_merchant';
  merchantDocId?: string;
  name: string;
  category: MerchantCategory;
  address: string;
  lat: number;
  lng: number;
  rating?: number | null;
  userRatingCount?: number | null;
  businessStatus?: string | null;
  googleMapsURI?: string | null;
  openHours?: string;
  whatsapp?: string;
  description?: string;
}

export interface RouteSummary {
  distanceMeters: number;
  durationMillis: number;
}

export interface DispatchDestination {
  label: string;
  lat: number;
  lng: number;
  suggestedService?: ServiceType;
}

// Validation constants synchronized verbatim with firebase-blueprint.json
export const BLUEPRINT_LIMITS = {
  idPattern: /^[a-zA-Z0-9_-]+$/,
  whatsappPattern: /^[0-9+\-\s]*$/,
  platePattern: /^[A-Z0-9\s-]{3,20}$/,
  displayNameMax: 80,
  emailMax: 120,
  villageNameMax: 120,
  businessNameMax: 80,
  descriptionMax: 300,
  villageAreaMax: 120,
  openHoursMax: 60,
  whatsappMax: 24,
  productNameMax: 80,
  unitMax: 30,
  pickupLabelMax: 160,
  destinationLabelMax: 160,
  notesMax: 240,
  itemsSummaryMax: 400,
  fullNameMax: 80,
  vehicleModelMax: 60,
  plateNumberMax: 20,
  targetNameMax: 80,
  commentMax: 400,
} as const;

export function formatRupiah(amount: number): string {
  return `Rp ${Math.round(amount).toLocaleString('id-ID')}`;
}

export function sanitizeString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export function computeRatingSummary(
  reviews: ReviewRecord[],
  targetType: ReviewTargetType,
  targetId: string
): RatingAggregate {
  const matched = reviews.filter(
    (r) => r.targetType === targetType && r.targetId === targetId
  );
  if (matched.length === 0) {
    return { average: 0, count: 0 };
  }
  const sum = matched.reduce((acc, r) => acc + r.rating, 0);
  return {
    average: Number((sum / matched.length).toFixed(1)),
    count: matched.length,
  };
}

export function isQuotaError(err: unknown): boolean {
  const raw = err instanceof Error ? `${err.name} ${err.message}` : String(err);
  return (
    raw.includes('RESOURCE_EXHAUSTED') ||
    raw.includes('OVER_QUERY_LIMIT') ||
    raw.includes('OverQuotaMapError') ||
    raw.includes('QuotaExceeded') ||
    raw.includes('429')
  );
}

export function triggerQuotaBannerIfNeeded(err: unknown): void {
  if (isQuotaError(err)) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
}
