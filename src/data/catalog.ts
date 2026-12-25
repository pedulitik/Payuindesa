import type { ImagePreset, MerchantCategory, ProductCategory, ProductRecord, ServiceType } from '../types/payuin';

export const IMAGE_PRESET_MAP: Record<ImagePreset, { src: string; alt: string }> = {
  pasar: {
    src: '/src/assets/images/hero_pasar_desa_1798135818616.jpg',
    alt: 'Suasana pasar desa dan lapak hasil bumi UMKM lokal di pagi hari',
  },
  beras: {
    src: '/src/assets/images/produk_beras_organik_1798135821292.jpg',
    alt: 'Beras organik pandan wangi kemasan anyaman buatan petani desa',
  },
  kopi: {
    src: '/src/assets/images/produk_kopi_desa_1798135830874.jpg',
    alt: 'Biji kopi sangrai UMKM desa dalam kemasan kraft bersama cangkir kopi seduh',
  },
  kuliner: {
    src: '/src/assets/images/kuliner_warung_desa_1798135820483.jpg',
    alt: 'Hidangan nasi pecel ayam bakar dan rempeyek kacang khas warung makan desa',
  },
  kerajinan: {
    src: '/src/assets/images/kerajinan_anyaman_bambu_1798135819744.jpg',
    alt: 'Tas anyaman bambu dan gula kelapa cetak buatan perajin desa',
  },
};

export const MERCHANT_CATEGORY_META: Record<
  MerchantCategory,
  { label: string; shortLabel: string; searchQuery: string; pinBg: string; pinBorder: string }
> = {
  bengkel_motor: {
    label: 'Bengkel Motor',
    shortLabel: 'Motor',
    searchQuery: 'bengkel sepeda motor tambal ban',
    pinBg: '#B45309',
    pinBorder: '#78350F',
  },
  bengkel_mobil: {
    label: 'Bengkel Mobil',
    shortLabel: 'Mobil',
    searchQuery: 'bengkel mobil servis kendaraan',
    pinBg: '#1D4ED8',
    pinBorder: '#1E3A8A',
  },
  warung_makan: {
    label: 'Warung Makan',
    shortLabel: 'Warung',
    searchQuery: 'warung makan kuliner lokal rumah makan',
    pinBg: '#C2410C',
    pinBorder: '#7C2D12',
  },
  umkm: {
    label: 'UMKM & Pasar',
    shortLabel: 'UMKM',
    searchQuery: 'toko kelontong umkm pasar desa hasil bumi',
    pinBg: '#146C43',
    pinBorder: '#0B462B',
  },
};

export const PRODUCT_CATEGORY_LABELS: Record<ProductCategory, string> = {
  hasil_tani: 'Hasil Tani',
  kuliner: 'Kuliner & Warung',
  kerajinan: 'Kerajinan Desa',
  jasa_bengkel: 'Suku Cadang & Jasa',
};

export const SERVICE_TYPE_META: Record<
  ServiceType,
  { label: string; tagline: string; baseFare: number; perKmFare: number }
> = {
  payuride: {
    label: 'PayuRide',
    tagline: 'Ojek motor desa antar dusun cepat & ramah',
    baseFare: 5000,
    perKmFare: 2500,
  },
  payucar: {
    label: 'PayuCar',
    tagline: 'Mobil antar keluarga atau angkut hasil panen',
    baseFare: 14000,
    perKmFare: 4800,
  },
  payusend: {
    label: 'PayuSend',
    tagline: 'Kurir paket, dokumen, dan pesanan UMKM lokal',
    baseFare: 6000,
    perKmFare: 2200,
  },
  payufood: {
    label: 'PayuFood',
    tagline: 'Pesan antar hidangan hangat dari warung makan desa',
    baseFare: 5000,
    perKmFare: 2000,
  },
  pasar: {
    label: 'Pasar Desa',
    tagline: 'Belanja langsung dari petani dan perajin UMKM',
    baseFare: 5000,
    perKmFare: 1800,
  },
};

export const DEFAULT_MAP_CENTER = {
  lat: -7.150975,
  lng: 110.920312,
};

// Curated showcase catalog (synthetic rural product listings; real merchants/products added by users are merged from Firestore)
export const SHOWCASE_PRODUCTS: ProductRecord[] = [
  {
    id: 'katalog-beras-organik',
    ownerId: 'showcase',
    merchantId: 'showcase-tani',
    merchantName: 'Kelompok Tani Lumbung Makmur',
    name: 'Beras Organik Mentik Wangi',
    category: 'hasil_tani',
    price: 78000,
    unit: '5 kg',
    villageArea: 'Sentra Tani Pedesaan',
    description: 'Beras panen baru bebas pestisida sintetis, pulen alami, dikemas rapi dengan kantong pandan.',
    imagePreset: 'beras',
    isAvailable: true,
    isCatalogShowcase: true,
  },
  {
    id: 'katalog-kopi-desa',
    ownerId: 'showcase',
    merchantId: 'showcase-kopi',
    merchantName: 'Sangrai Kopi Lereng Desa',
    name: 'Kopi Robusta Sangrai Sedang',
    category: 'hasil_tani',
    price: 42000,
    unit: '250 gr',
    villageArea: 'UMKM Pengolahan Kopi',
    description: 'Biji petik merah hasil kebun rakyat, disangrai skala kecil tiap pekan dengan aroma cokelat kacang.',
    imagePreset: 'kopi',
    isAvailable: true,
    isCatalogShowcase: true,
  },
  {
    id: 'katalog-pecel-ayam',
    ownerId: 'showcase',
    merchantId: 'showcase-warung',
    merchantName: 'Warung Pawon Bu Sari',
    name: 'Paket Nasi Pecel Ayam Bakar',
    category: 'kuliner',
    price: 22000,
    unit: '1 porsi',
    villageArea: 'Kuliner Warung Desa',
    description: 'Nasi hangat, sayuran rebus segar, bumbu kacang sangrai, rempeyek kacang renyah, dan ayam kampung bakar.',
    imagePreset: 'kuliner',
    isAvailable: true,
    isCatalogShowcase: true,
  },
  {
    id: 'katalog-anyaman-gula',
    ownerId: 'showcase',
    merchantId: 'showcase-kerajinan',
    merchantName: 'Perajin Anyam Bambu Sejahtera',
    name: 'Tas Anyaman Bambu & Gula Aren',
    category: 'kerajinan',
    price: 65000,
    unit: '1 paket',
    villageArea: 'Sentra Kerajinan Ibu-Ibu Desa',
    description: 'Tas bundar anyaman bambu halus buatan tangan lengkap dengan 3 keping gula kelapa cetak murni.',
    imagePreset: 'kerajinan',
    isAvailable: true,
    isCatalogShowcase: true,
  },
  {
    id: 'katalog-sayur-harian',
    ownerId: 'showcase',
    merchantId: 'showcase-pasar',
    merchantName: 'Lapak Sayur Pagi Dusun',
    name: 'Keranjang Sayur Segar Harian',
    category: 'hasil_tani',
    price: 35000,
    unit: '1 keranjang',
    villageArea: 'Pasar Pagi Desa',
    description: 'Paket bayam, wortel, jagung manis, cabai rawit, dan tomat petik subuh langsung dari ladang warga.',
    imagePreset: 'pasar',
    isAvailable: true,
    isCatalogShowcase: true,
  },
  {
    id: 'katalog-servis-panggilan',
    ownerId: 'showcase',
    merchantId: 'showcase-bengkel',
    merchantName: 'Bengkel Siaga Motor Desa',
    name: 'Paket Ganti Oli & Tambal Ban Panggilan',
    category: 'jasa_bengkel',
    price: 55000,
    unit: '1 layanan',
    villageArea: 'Layanan Bengkel Keliling',
    description: 'Ganti oli mesin 4T standar, pengecekan rantai, tekanan angin, dan penanganan darurat ban bocor di jalan desa.',
    imagePreset: 'pasar',
    isAvailable: true,
    isCatalogShowcase: true,
  },
];
