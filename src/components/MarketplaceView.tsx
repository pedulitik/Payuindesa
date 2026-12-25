import React, { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Check,
  MapPin,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Store,
  X,
} from 'lucide-react';
import { IMAGE_PRESET_MAP, PRODUCT_CATEGORY_LABELS } from '../data/catalog';
import {
  formatRupiah,
  type AppSection,
  type CartItem,
  type ProductCategory,
  type ProductRecord,
  type ReviewRecord,
} from '../types/payuin';
import { ReviewListAndForm, StarRatingInline } from './RatingReviewPanel';
import {
  RiceStalkArt,
  RiceTerraceDivider,
  WovenBambooPattern,
} from './VillageArt';

interface MarketplaceViewProps {
  products: ProductRecord[];
  cart: CartItem[];
  reviews: ReviewRecord[];
  user: User | null;
  isSuperAdmin: boolean;
  onAddToCart: (product: ProductRecord, quantity?: number) => void;
  onNavigate: (section: AppSection) => void;
  onRequireSignIn: () => void;
  onReviewChanged: () => void;
}

const FILTER_OPTIONS: { id: 'all' | ProductCategory; label: string }[] = [
  { id: 'all', label: 'Semua Produk' },
  { id: 'hasil_tani', label: 'Hasil Tani' },
  { id: 'kuliner', label: 'Kuliner & Warung' },
  { id: 'kerajinan', label: 'Kerajinan Desa' },
  { id: 'jasa_bengkel', label: 'Suku Cadang & Jasa' },
];

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

export const MarketplaceView: React.FC<MarketplaceViewProps> = ({
  products,
  cart,
  reviews,
  user,
  isSuperAdmin,
  onAddToCart,
  onNavigate,
  onRequireSignIn,
  onReviewChanged,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<
    'all' | ProductCategory
  >('all');
  const [justAddedId, setJustAddedId] = useState<string | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [activeProduct, setActiveProduct] = useState<ProductRecord | null>(null);
  const [modalQty, setModalQty] = useState(1);

  const cartQtyById = useMemo(() => {
    const map: Record<string, number> = {};
    for (const entry of cart) {
      map[entry.product.id] = entry.quantity;
    }
    return map;
  }, [cart]);

  const filteredProducts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return products.filter((item) => {
      const catOk =
        selectedCategory === 'all' || item.category === selectedCategory;
      if (!catOk) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.merchantName.toLowerCase().includes(q) ||
        item.villageArea.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [products, searchTerm, selectedCategory]);

  const handleQuickAdd = (product: ProductRecord, qty = 1) => {
    onAddToCart(product, qty);
    setJustAddedId(product.id);
    window.setTimeout(() => {
      setJustAddedId((curr) => (curr === product.id ? null : curr));
    }, 950);
  };

  const openProductModal = (product: ProductRecord) => {
    setActiveProduct(product);
    setModalQty(1);
  };

  const heroImg = IMAGE_PRESET_MAP.pasar;

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-14">
      {/* Section 1: Artistic Sunlit Village Split Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: EASE_OUT }}
          className="lg:col-span-6 flex flex-col justify-center py-2 lg:py-6"
        >
          <p className="text-xs font-semibold text-[#135E3A] tracking-wide mb-3">
            Pasar Digital Pedesaan · Kabupaten Grobogan &amp; Sekitarnya
          </p>
          <h1 className="text-4xl sm:text-5xl lg:text-[3.25rem] font-bold tracking-tight text-[#15221B] leading-[1.08] max-w-xl">
            Pasar warga, ojek desa, dan lacak bengkel dalam satu ruang
          </h1>
          <p className="text-base text-[#4D5D54] leading-relaxed mt-5 max-w-xl">
            Belanja hasil panen dan olahan UMKM langsung dari tetangga desa, pesan ojek atau kurir lokal dengan rute Google Maps, serta temukan bengkel motor, bengkel mobil, dan warung makan terdekat.
          </p>

          <div className="flex flex-wrap items-center gap-3.5 mt-8">
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={() => onNavigate('peta')}
              className="h-12 px-6 text-sm font-semibold text-white bg-[#135E3A] hover:bg-[#0E4A2D] rounded-xl inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
            >
              <MapPin className="w-4 h-4" />
              Lacak Bengkel &amp; Warung
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={() => onNavigate('ojek')}
              className="h-12 px-5 text-sm font-semibold text-[#15221B] bg-white border border-[#D4DFD2] hover:border-[#135E3A] hover:text-[#135E3A] rounded-xl inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Pesan Ojek &amp; Food
              <ArrowRight className="w-4 h-4" />
            </motion.button>
          </div>

          <div className="mt-9 pt-6 border-t border-[#E2E9DF] grid grid-cols-3 gap-4 max-w-lg">
            <div>
              <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#15221B]">
                19
              </p>
              <p className="text-xs text-[#526058] mt-0.5">
                Kecamatan Grobogan
              </p>
            </div>
            <div>
              <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#15221B]">
                4
              </p>
              <p className="text-xs text-[#526058] mt-0.5">
                Layanan Antar Desa
              </p>
            </div>
            <div>
              <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#135E3A]">
                COD
              </p>
              <p className="text-xs text-[#526058] mt-0.5">
                Tunai &amp; QRIS Warga
              </p>
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.985 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, delay: 0.06, ease: EASE_OUT }}
          className="lg:col-span-6"
        >
          <div className="group relative rounded-2xl overflow-hidden border border-[#DCE4D9] bg-[#ECF1EA] aspect-[16/10] lg:aspect-auto lg:h-full lg:min-h-[400px] shadow-sm">
            <img
              src={heroImg.src}
              alt={heroImg.alt}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0D1A12]/85 via-[#0D1A12]/40 to-transparent p-6 sm:p-7">
              <p className="text-xs font-medium text-[#B8E6CB]">
                Ekosistem Ekonomi Desa Terhubung Peta
              </p>
              <p className="text-lg sm:text-xl font-bold text-white mt-1 leading-snug max-w-md">
                Dari hasil panen pagi, dapur warung hangat, hingga bengkel siaga desa.
              </p>
            </div>
          </div>
        </motion.div>
      </section>

      {/* Interactive 4-Pillar Village Service Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 border-y border-[#E2E9DF] py-6">
        {[
          {
            num: '01. Peta Layanan',
            title: 'Lacak Bengkel Motor & Mobil',
            desc: 'Temukan bengkel terdekat lewat Google Maps lengkap dengan jalur rute.',
            target: 'peta' as AppSection,
          },
          {
            num: '02. Transportasi',
            title: 'PayuRide, PayuCar & Kurir',
            desc: 'Ojek desa dan antar barang dengan tarif transparan berbasis jarak.',
            target: 'ojek' as AppSection,
          },
          {
            num: '03. Kuliner Desa',
            title: 'PayuFood Warung Lokal',
            desc: 'Pesan masakan hangat dari warung makan sekitar langsung ke rumah.',
            target: 'ojek' as AppSection,
          },
          {
            num: '04. Mitra & Pengelola',
            title: 'Panel Pelapak, Driver & Admin',
            desc: 'Daftar lapak UMKM, gabung Mitra Driver, dan kelola ekosistem PAYUIN.',
            target: 'lapak' as AppSection,
          },
        ].map((item) => (
          <motion.button
            key={item.num}
            type="button"
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.99 }}
            transition={{ duration: 0.18, ease: EASE_OUT }}
            onClick={() => onNavigate(item.target)}
            className="text-left group p-4 rounded-xl hover:bg-white border border-transparent hover:border-[#DCE4D9] transition-colors cursor-pointer"
          >
            <p className="text-xs font-medium text-[#526058]">{item.num}</p>
            <p className="text-base font-bold text-[#15221B] group-hover:text-[#135E3A] mt-1.5 flex items-center justify-between gap-2 transition-colors">
              <span>{item.title}</span>
              <ArrowRight className="w-4 h-4 shrink-0 opacity-50 transition-transform duration-200 group-hover:translate-x-1 group-hover:opacity-100" />
            </p>
            <p className="text-xs text-[#526058] mt-1.5 leading-relaxed">
              {item.desc}
            </p>
          </motion.button>
        ))}
      </section>

      {/* Section 2: Featured Pasar Desa Catalog */}
      <section aria-labelledby="katalog-pasar-heading" className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#135E3A] mb-1">
              Katalog Produk Warga
            </p>
            <h2
              id="katalog-pasar-heading"
              className="text-2xl sm:text-3xl font-bold tracking-tight text-[#15221B]"
            >
              Etalase Pasar Desa &amp; UMKM
            </h2>
            <p className="text-sm text-[#526058] mt-1">
              Klik kartu produk untuk melihat detail, rating, dan ulasan pelapak.
            </p>
          </div>

          <div className="relative w-full md:w-80">
            <Search
              className="w-4 h-4 text-[#6A7870] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari beras, kopi, pecel, bengkel..."
              className="w-full h-11 pl-10 pr-4 text-sm bg-white border border-[#D4DFD2] rounded-xl text-[#15221B] placeholder:text-[#7D8B83] focus:outline-none focus:border-[#135E3A] transition-colors"
            />
          </div>
        </div>

        {/* Animated Segmented Category Filter */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#EBF0E9] rounded-xl">
            {FILTER_OPTIONS.map((opt) => {
              const active = selectedCategory === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedCategory(opt.id)}
                  className={`relative px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'text-[#135E3A]'
                      : 'text-[#526058] hover:text-[#15221B]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="pasar-category-active"
                      transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                      className="absolute inset-0 bg-white rounded-lg shadow-sm"
                    />
                  )}
                  <span className="relative z-10">{opt.label}</span>
                </button>
              );
            })}
          </div>

          <span className="text-xs text-[#526058] font-mono tabular-nums">
            {filteredProducts.length} produk tersedia
          </span>
        </div>

        {/* Uniform 3-Column Interactive Product Grid */}
        {filteredProducts.length === 0 ? (
          <div className="bg-white border border-[#E2E9DF] rounded-2xl p-12 text-center">
            <p className="text-base font-bold text-[#15221B]">
              Produk tidak ditemukan
            </p>
            <p className="text-sm text-[#526058] mt-1">
              Ubah kata kunci pencarian atau pilih kategori lain.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredProducts.map((product, index) => {
              const preset =
                IMAGE_PRESET_MAP[product.imagePreset] ?? IMAGE_PRESET_MAP.pasar;
              const inCartQty = cartQtyById[product.id] ?? 0;
              const added = justAddedId === product.id;
              const imgFailed = brokenImages[product.id];

              return (
                <motion.article
                  key={product.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.32,
                    delay: Math.min(index * 0.04, 0.24),
                    ease: EASE_OUT,
                  }}
                  onClick={() => openProductModal(product)}
                  className="group bg-white border border-[#E2E9DF] hover:border-[#C7D6C4] rounded-2xl overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-1 hover:shadow-md cursor-pointer"
                >
                  <div className="aspect-[4/3] bg-[#ECF1EA] overflow-hidden relative">
                    {!imgFailed ? (
                      <img
                        src={preset.src}
                        alt={product.name}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenImages((prev) => ({
                            ...prev,
                            [product.id]: true,
                          }))
                        }
                        className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#ECF1EA] to-[#DFE8DC]">
                        <Store className="w-8 h-8 text-[#135E3A] mb-2" />
                        <span className="text-sm font-semibold text-[#15221B]">
                          {product.name}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="p-5 flex-1 flex flex-col">
                    <p className="text-xs text-[#526058] truncate">
                      {PRODUCT_CATEGORY_LABELS[product.category]} ·{' '}
                      {product.villageArea}
                    </p>

                    <h3 className="text-base font-bold text-[#15221B] group-hover:text-[#135E3A] mt-1.5 leading-snug transition-colors">
                      {product.name}
                    </h3>

                    <div className="flex flex-wrap items-center justify-between gap-2 mt-1">
                      <p className="text-xs text-[#526058] truncate">
                        {product.merchantName}
                      </p>
                      <StarRatingInline
                        reviews={reviews}
                        targetType="merchant"
                        targetId={product.merchantId}
                        emptyLabel="Ulas pelapak"
                      />
                    </div>

                    <p className="text-sm text-[#3F4E46] mt-2.5 leading-relaxed line-clamp-2 flex-1">
                      {product.description}
                    </p>

                    <div className="pt-4 mt-4 border-t border-[#EFF3ED] flex items-center justify-between gap-3">
                      <div>
                        <p className="text-base font-bold font-mono tabular-nums text-[#15221B]">
                          {formatRupiah(product.price)}
                        </p>
                        <p className="text-xs text-[#526058]">
                          per {product.unit}
                        </p>
                      </div>

                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.95 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleQuickAdd(product);
                        }}
                        className={`h-10 px-4 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          added
                            ? 'bg-[#15221B] text-white'
                            : 'bg-[#135E3A] hover:bg-[#0E4A2D] text-white'
                        }`}
                      >
                        {added ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            Ditambahkan
                          </>
                        ) : (
                          <>
                            <Plus className="w-3.5 h-3.5" />
                            {inCartQty > 0
                              ? `Keranjang (${inCartQty})`
                              : 'Tambah'}
                          </>
                        )}
                      </motion.button>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </div>
        )}
      </section>

      {/* Organic Rice Terrace Divider */}
      <RiceTerraceDivider />

      {/* Section 3: Artistic Rural Craft & Village Ecosystem Triptych */}
      <section className="space-y-6">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold text-[#A8611A] mb-1">
            Cerita &amp; Karsa Pedesaan
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#15221B]">
            Dirancang untuk ritme hidup dan gotong royong desa
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              img: IMAGE_PRESET_MAP.beras,
              kicker: 'Lumbung & Ladang',
              title: 'Hasil panen langsung tanpa rantai panjang',
              text: 'Petani dan perajin desa menjual hasil bumi langsung ke tetangga maupun pembeli antar kecamatan.',
              cta: 'Buka Panel Mitra Pelapak',
              target: 'lapak' as AppSection,
            },
            {
              img: IMAGE_PRESET_MAP.kuliner,
              kicker: 'Pawon & Warung Desa',
              title: 'Masakan hangat diantar kurir lokal',
              text: 'Dukung warung makan sekitar melalui PayuFood dengan ongkos antar transparan berbasis Google Routes.',
              cta: 'Pesan PayuFood',
              target: 'ojek' as AppSection,
            },
            {
              img: IMAGE_PRESET_MAP.kerajinan,
              kicker: 'Bengkel & Layanan Siaga',
              title: 'Temukan bengkel terdekat di jalan desa',
              text: 'Lacak bengkel motor dan mobil di 19 kecamatan Grobogan dengan pin geser dan navigasi rute langsung.',
              cta: 'Buka Peta Lacak',
              target: 'peta' as AppSection,
            },
          ].map((card) => (
            <div
              key={card.title}
              className="group bg-white border border-[#E2E9DF] rounded-2xl overflow-hidden flex flex-col"
            >
              <div className="aspect-[16/10] overflow-hidden bg-[#ECF1EA]">
                <img
                  src={card.img.src}
                  alt={card.img.alt}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                />
              </div>
              <div className="p-6 flex-1 flex flex-col">
                <p className="text-xs font-medium text-[#526058]">
                  {card.kicker}
                </p>
                <h3 className="text-lg font-bold text-[#15221B] mt-1 leading-snug">
                  {card.title}
                </h3>
                <p className="text-sm text-[#4D5D54] mt-2 leading-relaxed flex-1">
                  {card.text}
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate(card.target)}
                  className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#135E3A] hover:underline self-start cursor-pointer"
                >
                  {card.cta}
                  <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Section 4: Artistic Dark Forest Merchant Callout */}
      <section className="relative overflow-hidden bg-[#15221B] text-white rounded-2xl p-8 sm:p-11 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
        <WovenBambooPattern className="absolute inset-0 text-[#B8E6CB]" />
        <RiceStalkArt className="hidden lg:block absolute -right-4 -bottom-6 w-52 h-52 text-[#7BE0A8]/25" />

        <div className="relative z-10 max-w-2xl">
          <p className="text-xs font-semibold text-[#95E4B8] tracking-wide mb-2">
            Program Digitalisasi UMKM &amp; Mitra Desa
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Punya bengkel, warung makan, hasil kebun, atau ingin jadi driver desa?
          </h2>
          <p className="text-sm text-white/80 mt-2.5 leading-relaxed">
            Daftarkan lapak usaha atau bergabung sebagai Mitra Driver PAYUIN lengkap dengan pilihan Kecamatan &amp; Desa Kabupaten Grobogan serta pin geser Google Maps.
          </p>
        </div>

        <motion.button
          type="button"
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => onNavigate('lapak')}
          className="relative z-10 h-12 px-6 text-sm font-semibold text-[#15221B] bg-white hover:bg-[#ECF1EA] rounded-xl inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Buka Panel Mitra
          <ArrowRight className="w-4 h-4" />
        </motion.button>
      </section>

      {/* Interactive Product Detail Modal + Pelapak Rating & Komentar */}
      <AnimatePresence>
        {activeProduct && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setActiveProduct(null)}
            className="fixed inset-0 z-50 bg-[#0D1A12]/50 backdrop-blur-[2px] flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label={activeProduct.name}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              transition={{ duration: 0.22, ease: EASE_OUT }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white border border-[#DCE4D9] rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto shadow-xl"
            >
              <div className="grid grid-cols-1 md:grid-cols-12">
                <div className="md:col-span-5 bg-[#ECF1EA] aspect-[4/3] md:aspect-auto relative">
                  <img
                    src={
                      (
                        IMAGE_PRESET_MAP[activeProduct.imagePreset] ??
                        IMAGE_PRESET_MAP.pasar
                      ).src
                    }
                    alt={activeProduct.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="md:col-span-7 p-6 flex flex-col justify-between gap-5">
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-xs text-[#526058]">
                        {PRODUCT_CATEGORY_LABELS[activeProduct.category]} ·{' '}
                        {activeProduct.villageArea}
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveProduct(null)}
                        aria-label="Tutup detail produk"
                        className="p-1.5 -mt-1 -mr-1 text-[#526058] hover:text-[#15221B] rounded-lg cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <h3 className="text-xl font-bold text-[#15221B] mt-2 leading-snug">
                      {activeProduct.name}
                    </h3>
                    <div className="flex flex-wrap items-center gap-2 mt-1">
                      <p className="text-xs font-semibold text-[#135E3A]">
                        {activeProduct.merchantName}
                      </p>
                      <span className="text-[#CBD8C7]" aria-hidden="true">·</span>
                      <StarRatingInline
                        reviews={reviews}
                        targetType="merchant"
                        targetId={activeProduct.merchantId}
                      />
                    </div>
                    <p className="text-sm text-[#4D5D54] mt-3 leading-relaxed">
                      {activeProduct.description}
                    </p>
                  </div>

                  <div className="space-y-4 pt-4 border-t border-[#EFF3ED]">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xl font-bold font-mono tabular-nums text-[#15221B]">
                          {formatRupiah(activeProduct.price * modalQty)}
                        </p>
                        <p className="text-xs text-[#526058]">
                          {formatRupiah(activeProduct.price)} / {activeProduct.unit}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setModalQty((q) => Math.max(1, q - 1))}
                          aria-label="Kurangi jumlah"
                          className="w-9 h-9 rounded-lg border border-[#D4DFD2] flex items-center justify-center hover:bg-[#ECF1EA] cursor-pointer"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <span className="w-7 text-center text-sm font-mono tabular-nums font-bold">
                          {modalQty}
                        </span>
                        <button
                          type="button"
                          onClick={() => setModalQty((q) => Math.min(20, q + 1))}
                          aria-label="Tambah jumlah"
                          className="w-9 h-9 rounded-lg border border-[#D4DFD2] flex items-center justify-center hover:bg-[#ECF1EA] cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.98 }}
                      onClick={() => {
                        handleQuickAdd(activeProduct, modalQty);
                        setActiveProduct(null);
                      }}
                      className="w-full h-11 text-sm font-semibold text-white bg-[#135E3A] hover:bg-[#0E4A2D] rounded-xl inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <ShoppingBag className="w-4 h-4" />
                      Masukkan ke Keranjang
                    </motion.button>
                  </div>
                </div>
              </div>

              {/* Integrated Pelapak Rating & Comments */}
              <div className="p-6 border-t border-[#ECF1EA] bg-[#FAFCF9]">
                <ReviewListAndForm
                  targetType="merchant"
                  targetId={activeProduct.merchantId}
                  targetName={activeProduct.merchantName}
                  reviews={reviews}
                  user={user}
                  isSuperAdmin={isSuperAdmin}
                  onRequireSignIn={onRequireSignIn}
                  onReviewChanged={onReviewChanged}
                  compact
                />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
