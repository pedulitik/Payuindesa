import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
  useMap,
} from '@vis.gl/react-google-maps';
import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckCircle2,
  Loader2,
  MapPin,
  Plus,
  Star,
  Store,
  Trash2,
} from 'lucide-react';
import {
  DEFAULT_MAP_CENTER,
  MERCHANT_CATEGORY_META,
  PRODUCT_CATEGORY_LABELS,
  SERVICE_TYPE_META,
} from '../data/catalog';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  BLUEPRINT_LIMITS,
  formatRupiah,
  sanitizeString,
  type ImagePreset,
  type LatLngPoint,
  type MerchantCategory,
  type MerchantRecord,
  type OrderRecord,
  type ProductCategory,
  type ProductRecord,
  type ReviewRecord,
} from '../types/payuin';
import {
  GroboganRegionSelector,
  type ResolvedGroboganLocation,
} from './GroboganRegionSelector';
import { PlaceSearchInput, type SelectedPlaceValue } from './PlaceSearchInput';
import { RiceTerraceDivider } from './VillageArt';

const MerchantMapCamera: React.FC<{
  target: LatLngPoint;
  version: number;
}> = ({ target, version }) => {
  const map = useMap();
  const targetRef = useRef(target);
  useEffect(() => {
    targetRef.current = target;
  });

  useEffect(() => {
    if (!map || version === 0) return;
    map.panTo(targetRef.current);
    map.setZoom(15);
  }, [map, version]);

  return null;
};

interface MerchantPortalProps {
  user: User | null;
  onRequireSignIn: () => void;
  myMerchants: MerchantRecord[];
  myProducts: ProductRecord[];
  reviews: ReviewRecord[];
  onDataChanged: () => void;
  embedded?: boolean;
}

export const MerchantPortal: React.FC<MerchantPortalProps> = ({
  user,
  onRequireSignIn,
  myMerchants,
  myProducts,
  reviews,
  onDataChanged,
  embedded = false,
}) => {
  // Merchant form state
  const [businessName, setBusinessName] = useState('');
  const [category, setCategory] = useState<MerchantCategory>('umkm');
  const [selectedKecamatan, setSelectedKecamatan] = useState('');
  const [selectedDesa, setSelectedDesa] = useState('');
  const [villageArea, setVillageArea] = useState('');
  const [openHours, setOpenHours] = useState('07.00 - 20.00 WIB');
  const [whatsapp, setWhatsapp] = useState('');
  const [description, setDescription] = useState('');
  const [pinLocation, setPinLocation] =
    useState<LatLngPoint>(DEFAULT_MAP_CENTER);
  const [cameraVersion, setCameraVersion] = useState(0);
  const [pinSearchText, setPinSearchText] = useState('');
  const [savingMerchant, setSavingMerchant] = useState(false);
  const [merchantFeedback, setMerchantFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Product form state
  const [selectedMerchantId, setSelectedMerchantId] = useState('');
  const [productName, setProductName] = useState('');
  const [productCategory, setProductCategory] =
    useState<ProductCategory>('hasil_tani');
  const [priceInput, setPriceInput] = useState('25000');
  const [unitInput, setUnitInput] = useState('1 kg');
  const [productDesc, setProductDesc] = useState('');
  const [imagePreset, setImagePreset] = useState<ImagePreset>('beras');
  const [savingProduct, setSavingProduct] = useState(false);
  const [productFeedback, setProductFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Incoming merchant orders
  const [incomingOrders, setIncomingOrders] = useState<OrderRecord[]>([]);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  const uid = user?.uid ?? null;
  useEffect(() => {
    if (!uid) {
      setIncomingOrders([]);
      return;
    }
    const q = query(
      collection(db, 'orders'),
      where('merchantOwnerId', '==', uid),
      limit(40)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<OrderRecord, 'id'>),
        }));
        list.sort((a, b) => b.id.localeCompare(a.id));
        setIncomingOrders(list);
      },
      (err) => {
        console.error('Merchant orders listener error:', err);
      }
    );
    return unsub;
  }, [uid]);

  const myMerchantReviews = useMemo(() => {
    const idSet = new Set(myMerchants.map((m) => m.id));
    return reviews
      .filter((r) => r.targetType === 'merchant' && idSet.has(r.targetId))
      .sort((a, b) => b.id.localeCompare(a.id));
  }, [myMerchants, reviews]);

  const avgMerchantRating = useMemo(() => {
    if (myMerchantReviews.length === 0) return 0;
    const sum = myMerchantReviews.reduce((acc, r) => acc + r.rating, 0);
    return Number((sum / myMerchantReviews.length).toFixed(1));
  }, [myMerchantReviews]);

  const handleSelectPinPlace = (place: SelectedPlaceValue) => {
    setPinLocation(place.location);
    setCameraVersion((v) => v + 1);
    if (!villageArea.trim()) {
      setVillageArea(
        sanitizeString(place.address, BLUEPRINT_LIMITS.villageAreaMax)
      );
    }
  };

  const handleSelectGroboganRegion = (resolved: ResolvedGroboganLocation) => {
    setSelectedKecamatan(resolved.kecamatan);
    setSelectedDesa(resolved.desa);
    if (resolved.label) {
      setVillageArea(
        sanitizeString(resolved.label, BLUEPRINT_LIMITS.villageAreaMax)
      );
    }
    if (resolved.location) {
      setPinLocation(resolved.location);
      setCameraVersion((v) => v + 1);
    }
  };

  const handleCreateMerchant = async (e: React.FormEvent) => {
    e.preventDefault();
    setMerchantFeedback(null);

    if (!user) {
      onRequireSignIn();
      return;
    }

    const cleanName = sanitizeString(
      businessName,
      BLUEPRINT_LIMITS.businessNameMax
    );
    const cleanArea = sanitizeString(
      villageArea,
      BLUEPRINT_LIMITS.villageAreaMax
    );
    const cleanDesc = sanitizeString(
      description,
      BLUEPRINT_LIMITS.descriptionMax
    );
    const cleanHours = sanitizeString(
      openHours,
      BLUEPRINT_LIMITS.openHoursMax
    );
    const cleanWa = sanitizeString(
      whatsapp.replace(/[^0-9+\-\s]/g, ''),
      BLUEPRINT_LIMITS.whatsappMax
    );

    if (cleanName.length < 2 || cleanArea.length < 2 || cleanDesc.length < 4) {
      setMerchantFeedback({
        type: 'error',
        text: 'Lengkapi nama usaha, alamat desa/dusun, dan deskripsi singkat.',
      });
      return;
    }

    const merchantId = `mtr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setSavingMerchant(true);

    try {
      await setDoc(doc(db, 'merchants', merchantId), {
        ownerId: user.uid,
        businessName: cleanName,
        category,
        description: cleanDesc,
        villageArea: cleanArea,
        openHours: cleanHours || '08.00 - 18.00 WIB',
        whatsapp: cleanWa,
        lat: Number(pinLocation.lat.toFixed(6)),
        lng: Number(pinLocation.lng.toFixed(6)),
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setBusinessName('');
      setDescription('');
      setWhatsapp('');
      setSelectedMerchantId(merchantId);
      setMerchantFeedback({
        type: 'success',
        text: `Lapak "${cleanName}" berhasil didaftarkan dan langsung tampil di Peta Lacak PAYUIN.`,
      });
      onDataChanged();
    } catch (err) {
      try {
        handleFirestoreError(
          err,
          OperationType.CREATE,
          `merchants/${merchantId}`
        );
      } catch {
        setMerchantFeedback({
          type: 'error',
          text: 'Gagal menyimpan lapak. Pastikan Anda sudah masuk dengan akun Google terverifikasi.',
        });
      }
    } finally {
      setSavingMerchant(false);
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setProductFeedback(null);

    if (!user) {
      onRequireSignIn();
      return;
    }

    const targetMerchant =
      myMerchants.find((m) => m.id === selectedMerchantId) ?? myMerchants[0];
    if (!targetMerchant) {
      setProductFeedback({
        type: 'error',
        text: 'Daftarkan minimal satu lapak usaha terlebih dahulu sebelum menambah produk.',
      });
      return;
    }

    const parsedPrice = Number(priceInput);
    const cleanName = sanitizeString(
      productName,
      BLUEPRINT_LIMITS.productNameMax
    );
    const cleanUnit = sanitizeString(unitInput, BLUEPRINT_LIMITS.unitMax);
    const cleanDesc = sanitizeString(
      productDesc,
      BLUEPRINT_LIMITS.descriptionMax
    );

    if (
      cleanName.length < 2 ||
      cleanDesc.length < 4 ||
      !Number.isFinite(parsedPrice) ||
      parsedPrice < 500 ||
      parsedPrice > 50000000
    ) {
      setProductFeedback({
        type: 'error',
        text: 'Pastikan nama produk, deskripsi, dan harga (minimal Rp 500) sudah benar.',
      });
      return;
    }

    const productId = `prd_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setSavingProduct(true);

    try {
      await setDoc(doc(db, 'products', productId), {
        ownerId: user.uid,
        merchantId: targetMerchant.id,
        merchantName: sanitizeString(
          targetMerchant.businessName,
          BLUEPRINT_LIMITS.businessNameMax
        ),
        name: cleanName,
        category: productCategory,
        price: Math.round(parsedPrice),
        unit: cleanUnit || '1 pcs',
        villageArea: sanitizeString(
          targetMerchant.villageArea,
          BLUEPRINT_LIMITS.villageAreaMax
        ),
        description: cleanDesc,
        imagePreset,
        isAvailable: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setProductName('');
      setProductDesc('');
      setProductFeedback({
        type: 'success',
        text: `Produk "${cleanName}" berhasil tayang di Pasar Desa PAYUIN.`,
      });
      onDataChanged();
    } catch (err) {
      try {
        handleFirestoreError(
          err,
          OperationType.CREATE,
          `products/${productId}`
        );
      } catch {
        setProductFeedback({
          type: 'error',
          text: 'Gagal menambahkan produk ke Pasar Desa.',
        });
      }
    } finally {
      setSavingProduct(false);
    }
  };

  const handlePrepareOrder = async (orderId: string) => {
    setBusyOrderId(orderId);
    try {
      await updateDoc(doc(db, 'orders', orderId), {
        status: 'diproses',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleDeleteMerchant = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'merchants', id));
      onDataChanged();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `merchants/${id}`);
    }
  };

  const handleDeleteProduct = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'products', id));
      onDataChanged();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `products/${id}`);
    }
  };

  const WrapperTag = embedded ? 'div' : 'section';
  const wrapperClass = embedded
    ? 'space-y-8'
    : 'max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-10';

  return (
    <WrapperTag className={wrapperClass}>
      {!embedded && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col md:flex-row md:items-end justify-between gap-4"
        >
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-[#135E3A] mb-2">
              Portal Mitra Pelapak · UMKM, Warung &amp; Bengkel
            </p>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#15221B] leading-[1.12]">
              Daftarkan lapak usaha &amp; pasang produk desa Anda
            </h1>
          </div>
          {!user && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={onRequireSignIn}
              className="h-11 px-5 text-sm font-semibold text-white bg-[#135E3A] hover:bg-[#0E4A2D] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
            >
              Masuk dengan Google
            </motion.button>
          )}
        </motion.div>
      )}

      {/* Pelapak KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#DCE4D9] rounded-2xl p-5">
          <p className="text-xs text-[#526058]">Lapak Terdaftar</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#15221B] mt-1">
            {myMerchants.length}
          </p>
          <p className="text-xs text-[#526058] mt-0.5">
            Tampil di Peta Lacak PAYUIN
          </p>
        </div>
        <div className="bg-white border border-[#DCE4D9] rounded-2xl p-5">
          <p className="text-xs text-[#526058]">Produk &amp; Menu Aktif</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#15221B] mt-1">
            {myProducts.length}
          </p>
          <p className="text-xs text-[#526058] mt-0.5">
            Tayang di Pasar Desa
          </p>
        </div>
        <div className="bg-white border border-[#DCE4D9] rounded-2xl p-5">
          <p className="text-xs text-[#526058]">Pesanan Masuk Lapak</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#135E3A] mt-1">
            {incomingOrders.length}
          </p>
          <p className="text-xs text-[#526058] mt-0.5 font-mono tabular-nums">
            {incomingOrders.filter((o) => o.status === 'menunggu').length} perlu disiapkan
          </p>
        </div>
        <div className="bg-white border border-[#DCE4D9] rounded-2xl p-5">
          <p className="text-xs text-[#526058]">Rating Pembeli</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#A8611A] mt-1 flex items-center gap-1.5">
            <Star className="w-5 h-5 fill-[#D97706] text-[#D97706]" />
            {myMerchantReviews.length > 0 ? avgMerchantRating.toFixed(1) : '—'}
          </p>
          <p className="text-xs text-[#526058] mt-0.5">
            {myMerchantReviews.length} ulasan pelanggan
          </p>
        </div>
      </div>

      {/* Incoming Orders & Customer Reviews for Pelapak */}
      {user && (incomingOrders.length > 0 || myMerchantReviews.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white border border-[#DCE4D9] rounded-2xl p-6 space-y-4 shadow-[0_4px_16px_rgba(21,34,27,0.04)]">
            <div className="pb-3 border-b border-[#ECF1EA]">
              <h2 className="text-base font-bold text-[#15221B]">
                Pesanan Masuk ke Lapak Anda ({incomingOrders.length})
              </h2>
              <p className="text-xs text-[#526058] mt-0.5">
                Konfirmasi dan siapkan pesanan pembeli agar kurir desa dapat segera menjemput.
              </p>
            </div>
            {incomingOrders.length === 0 ? (
              <p className="text-xs text-[#6A7870] py-4">
                Belum ada pesanan masuk untuk lapak Anda.
              </p>
            ) : (
              <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                {incomingOrders.map((order) => (
                  <div
                    key={order.id}
                    className="p-4 bg-[#F6F8F4] border border-[#DCE4D9] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-mono tabular-nums text-[#526058]">
                        #{order.id.slice(-6).toUpperCase()} · {SERVICE_TYPE_META[order.serviceType].label} · {order.status}
                      </p>
                      <p className="text-sm font-bold text-[#15221B] mt-0.5">
                        {order.customerName} — {order.itemsSummary}
                      </p>
                      <p className="text-xs text-[#526058] mt-0.5">
                        Antar ke: {order.destinationLabel} ·{' '}
                        <span className="font-mono font-semibold text-[#135E3A]">
                          {formatRupiah(order.totalAmount)}
                        </span>
                      </p>
                    </div>
                    {order.status === 'menunggu' && (
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        disabled={busyOrderId === order.id}
                        onClick={() => void handlePrepareOrder(order.id)}
                        className="h-9 px-3.5 text-xs font-semibold text-white bg-[#135E3A] hover:bg-[#0E4A2D] rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        {busyOrderId === order.id && (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        )}
                        Siapkan Pesanan
                      </motion.button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 bg-white border border-[#DCE4D9] rounded-2xl p-6 space-y-4 shadow-[0_4px_16px_rgba(21,34,27,0.04)]">
            <div className="pb-3 border-b border-[#ECF1EA]">
              <h2 className="text-base font-bold text-[#15221B]">
                Ulasan Pelanggan ({myMerchantReviews.length})
              </h2>
              <p className="text-xs text-[#526058] mt-0.5">
                Rating dan komentar terbaru pada lapak Anda.
              </p>
            </div>
            {myMerchantReviews.length === 0 ? (
              <p className="text-xs text-[#6A7870] py-4">
                Belum ada ulasan dari pembeli.
              </p>
            ) : (
              <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                {myMerchantReviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="p-3.5 bg-[#F6F8F4] border border-[#E2E9DF] rounded-xl space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[#15221B]">
                        {rev.authorName}
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-[#A8611A]">
                        ★ {rev.rating}.0
                      </span>
                    </div>
                    <p className="text-xs text-[#3A4740] leading-relaxed">
                      {rev.comment}
                    </p>
                    <p className="text-[11px] text-[#6A7870]">
                      Lapak: {rev.targetName}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Step 1: Register Merchant + Pin Location on Google Maps */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <form
          onSubmit={handleCreateMerchant}
          className="lg:col-span-6 bg-white border border-[#DCE4D9] rounded-2xl p-6 space-y-4 shadow-[0_4px_16px_rgba(21,34,27,0.04)]"
        >
          <div className="pb-3 border-b border-[#ECF1EA]">
            <p className="text-xs font-mono font-semibold text-[#A8611A] mb-1">
              Langkah 01
            </p>
            <h2 className="text-lg font-bold text-[#15221B]">
              Pendaftaran Lapak / Bengkel / Warung
            </h2>
            <p className="text-xs text-[#526058] mt-0.5">
              Lokasi usaha yang didaftarkan otomatis tampil di Peta Lacak PAYUIN.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="m-name"
                className="block text-xs font-semibold text-[#3A4740] mb-1.5"
              >
                Nama Usaha / Bengkel
              </label>
              <input
                id="m-name"
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.businessNameMax}
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="Misal: Bengkel Motor Pak Slamet"
                className="w-full h-10 px-3 text-sm bg-white border border-[#D4DFD1] rounded-xl focus:outline-none focus:border-[#135E3A]"
              />
            </div>

            <div>
              <label
                htmlFor="m-cat"
                className="block text-xs font-semibold text-[#3A4740] mb-1.5"
              >
                Kategori Usaha
              </label>
              <select
                id="m-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as MerchantCategory)}
                className="w-full h-10 px-3 text-sm bg-white border border-[#D4DFD1] rounded-xl focus:outline-none focus:border-[#135E3A]"
              >
                <option value="umkm">UMKM &amp; Pasar Desa</option>
                <option value="warung_makan">Warung Makan / Kuliner</option>
                <option value="bengkel_motor">Bengkel Sepeda Motor</option>
                <option value="bengkel_mobil">Bengkel Mobil</option>
              </select>
            </div>
          </div>

          <GroboganRegionSelector
            kecamatan={selectedKecamatan}
            desa={selectedDesa}
            onChange={handleSelectGroboganRegion}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="m-area"
                className="block text-xs font-semibold text-[#3A4740] mb-1.5"
              >
                Detail Dusun / RT-RW / Desa
              </label>
              <input
                id="m-area"
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.villageAreaMax}
                value={villageArea}
                onChange={(e) => setVillageArea(e.target.value)}
                placeholder="Misal: Dusun Krajan RT 02, Desa Panunggalan"
                className="w-full h-10 px-3 text-sm bg-white border border-[#D4DFD1] rounded-xl focus:outline-none focus:border-[#135E3A]"
              />
            </div>

            <div>
              <label
                htmlFor="m-hours"
                className="block text-xs font-semibold text-[#3A4740] mb-1.5"
              >
                Jam Operasional
              </label>
              <input
                id="m-hours"
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.openHoursMax}
                value={openHours}
                onChange={(e) => setOpenHours(e.target.value)}
                placeholder="07.00 - 20.00 WIB"
                className="w-full h-10 px-3 text-sm bg-white border border-[#D4DFD1] rounded-xl focus:outline-none focus:border-[#135E3A]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="m-wa"
              className="block text-xs font-semibold text-[#3A4740] mb-1.5"
            >
              Nomor Kontak Usaha (Opsional)
            </label>
            <input
              id="m-wa"
              type="text"
              maxLength={BLUEPRINT_LIMITS.whatsappMax}
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="0812-xxxx-xxxx"
              className="w-full h-10 px-3 text-sm bg-white border border-[#D4DFD1] rounded-xl focus:outline-none focus:border-[#135E3A]"
            />
          </div>

          <div>
            <label
              htmlFor="m-desc"
              className="block text-xs font-semibold text-[#3A4740] mb-1.5"
            >
              Deskripsi Layanan / Produk Unggulan
            </label>
            <textarea
              id="m-desc"
              rows={3}
              required
              maxLength={BLUEPRINT_LIMITS.descriptionMax}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Jelaskan layanan utama, seperti tambal ban, servis injeksi, menu warung, atau produk hasil tani."
              className="w-full p-3 text-sm bg-white border border-[#D4DFD1] rounded-xl focus:outline-none focus:border-[#135E3A]"
            />
          </div>

          <p className="text-xs font-mono tabular-nums text-[#526058] flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-[#135E3A]" />
            Koordinat Pin: {pinLocation.lat.toFixed(5)}, {pinLocation.lng.toFixed(5)}
          </p>

          <AnimatePresence>
            {merchantFeedback && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                className={`p-3.5 rounded-xl text-xs flex items-start gap-2 ${
                  merchantFeedback.type === 'success'
                    ? 'bg-[#E6F2EB] text-[#104E30] border border-[#C1E0CE]'
                    : 'bg-red-50 text-red-800 border border-red-200'
                }`}
              >
                {merchantFeedback.type === 'success' && (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{merchantFeedback.text}</span>
              </motion.div>
            )}
          </AnimatePresence>

          <motion.button
            type="submit"
            whileTap={{ scale: 0.98 }}
            disabled={savingMerchant}
            className="w-full h-11 text-sm font-semibold text-white bg-[#135E3A] hover:bg-[#0E4A2D] rounded-xl inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60 shadow-sm"
          >
            {savingMerchant && <Loader2 className="w-4 h-4 animate-spin" />}
            {user ? 'Simpan & Tampilkan di Peta' : 'Masuk Google untuk Daftar Lapak'}
          </motion.button>
        </form>

        {/* Interactive Google Map Pin Picker */}
        <div className="lg:col-span-6 bg-white border border-[#DCE4D9] rounded-2xl p-5 flex flex-col gap-3.5 shadow-[0_4px_16px_rgba(21,34,27,0.04)]">
          <div>
            <h3 className="text-sm font-bold text-[#15221B]">
              Tentukan Titik Lokasi di Google Maps
            </h3>
            <p className="text-xs text-[#526058] mt-0.5">
              Pilih Kecamatan/Desa, klik peta, atau seret (geser) pin hijau tepat ke lokasi lapak Anda.
            </p>
          </div>

          <PlaceSearchInput
            placeholder="Cari lokasi spesifik di peta..."
            value={pinSearchText}
            onChangeText={setPinSearchText}
            onSelectPlace={handleSelectPinPlace}
            biasCenter={pinLocation}
          />

          <div className="flex-1 min-h-[340px] rounded-xl overflow-hidden border border-[#DCE4D9]">
            <GoogleMap
              defaultCenter={DEFAULT_MAP_CENTER}
              defaultZoom={13}
              mapId="DEMO_MAP_ID"
              gestureHandling="greedy"
              streetViewControl={false}
              mapTypeControl={false}
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              className="w-full h-full"
              onClick={(ev) => {
                const ll = ev.detail.latLng;
                if (ll) setPinLocation(ll);
              }}
            >
              <MerchantMapCamera target={pinLocation} version={cameraVersion} />
              <AdvancedMarker
                position={pinLocation}
                draggable={true}
                className="cursor-grab active:cursor-grabbing"
                onDragEnd={(e) => {
                  if (e.latLng) {
                    setPinLocation({
                      lat: e.latLng.lat(),
                      lng: e.latLng.lng(),
                    });
                  }
                }}
                title="Geser pin untuk memindahkan lokasi lapak"
              >
                <Pin
                  background="#135E3A"
                  borderColor="#0B4227"
                  glyphColor="#FFFFFF"
                  scale={1.15}
                />
              </AdvancedMarker>
            </GoogleMap>
          </div>
        </div>
      </div>

      {/* Artistic Village Rice-Terrace Divider */}
      <RiceTerraceDivider />

      {/* Step 2: Add Product to Pasar Desa */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleCreateProduct}
          className="lg:col-span-6 bg-white border border-[#DCE4D9] rounded-2xl p-6 space-y-4 shadow-[0_4px_16px_rgba(21,34,27,0.04)]"
        >
          <div className="pb-3 border-b border-[#ECF1EA]">
            <p className="text-xs font-mono font-semibold text-[#A8611A] mb-1">
              Langkah 02
            </p>
            <h2 className="text-lg font-bold text-[#15221B]">
              Tambah Produk / Menu ke Pasar Desa
            </h2>
            <p className="text-xs text-[#526058] mt-0.5">
              Pasarkan hasil tani, hidangan warung, kerajinan, atau paket servis bengkel.
            </p>
          </div>

          <div>
            <label
              htmlFor="p-merchant"
              className="block text-xs font-semibold text-[#3A4740] mb-1.5"
            >
              Pilih Lapak Terdaftar Anda
            </label>
            <select
              id="p-merchant"
              value={selectedMerchantId || myMerchants[0]?.id || ''}
              onChange={(e) => setSelectedMerchantId(e.target.value)}
              disabled={myMerchants.length === 0}
              className="w-full h-10 px-3 text-sm bg-white border border-[#D4DFD1] rounded-xl focus:outline-none focus:border-[#135E3A] disabled:bg-[#F3F5F2]"
            >
              {myMerchants.length === 0 ? (
                <option value="">
                  Belum ada lapak — daftarkan lapak pada langkah 01 dulu
                </option>
              ) : (
                myMerchants.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.businessName} ({MERCHANT_CATEGORY_META[m.category].label})
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="p-name"
                className="block text-xs font-semibold text-[#3A4740] mb-1.5"
              >
                Nama Produk / Menu
              </label>
              <input
                id="p-name"
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.productNameMax}
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder="Misal: Madu Hutan Murni"
                className="w-full h-10 px-3 text-sm bg-white border border-[#D4DFD1] rounded-xl focus:outline-none focus:border-[#135E3A]"
              />
            </div>

            <div>
              <label
                htmlFor="p-cat"
                className="block text-xs font-semibold text-[#3A4740] mb-1.5"
              >
                Kategori Produk
              </label>
              <select
                id="p-cat"
                value={productCategory}
                onChange={(e) =>
                  setProductCategory(e.target.value as ProductCategory)
                }
                className="w-full h-10 px-3 text-sm bg-white border border-[#D4DFD1] rounded-xl focus:outline-none focus:border-[#135E3A]"
              >
                <option value="hasil_tani">Hasil Tani</option>
                <option value="kuliner">Kuliner &amp; Warung</option>
                <option value="kerajinan">Kerajinan Desa</option>
                <option value="jasa_bengkel">Suku Cadang &amp; Jasa</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="p-price"
                className="block text-xs font-semibold text-[#3A4740] mb-1.5"
              >
                Harga (Rp)
              </label>
              <input
                id="p-price"
                type="number"
                min={500}
                max={50000000}
                required
                value={priceInput}
                onChange={(e) => setPriceInput(e.target.value)}
                className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border border-[#D4DFD1] rounded-xl focus:outline-none focus:border-[#135E3A]"
              />
            </div>
            <div>
              <label
                htmlFor="p-unit"
                className="block text-xs font-semibold text-[#3A4740] mb-1.5"
              >
                Satuan
              </label>
              <input
                id="p-unit"
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.unitMax}
                value={unitInput}
                onChange={(e) => setUnitInput(e.target.value)}
                placeholder="1 kg / 1 porsi"
                className="w-full h-10 px-3 text-sm bg-white border border-[#D4DFD1] rounded-xl focus:outline-none focus:border-[#135E3A]"
              />
            </div>
            <div>
              <label
                htmlFor="p-img"
                className="block text-xs font-semibold text-[#3A4740] mb-1.5"
              >
                Foto Etalase
              </label>
              <select
                id="p-img"
                value={imagePreset}
                onChange={(e) => setImagePreset(e.target.value as ImagePreset)}
                className="w-full h-10 px-3 text-sm bg-white border border-[#D4DFD1] rounded-xl focus:outline-none focus:border-[#135E3A]"
              >
                <option value="beras">Hasil Tani / Beras</option>
                <option value="kopi">Kopi / Olahan</option>
                <option value="kuliner">Kuliner Warung</option>
                <option value="kerajinan">Kerajinan / Gula Aren</option>
                <option value="pasar">Pasar &amp; Jasa Desa</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="p-desc"
              className="block text-xs font-semibold text-[#3A4740] mb-1.5"
            >
              Deskripsi Produk
            </label>
            <textarea
              id="p-desc"
              rows={2}
              required
              maxLength={BLUEPRINT_LIMITS.descriptionMax}
              value={productDesc}
              onChange={(e) => setProductDesc(e.target.value)}
              placeholder="Keunggulan produk, ketersediaan panen, atau paket porsi."
              className="w-full p-3 text-sm bg-white border border-[#D4DFD1] rounded-xl focus:outline-none focus:border-[#135E3A]"
            />
          </div>

          <AnimatePresence>
            {productFeedback && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                className={`p-3.5 rounded-xl text-xs flex items-start gap-2 ${
                  productFeedback.type === 'success'
                    ? 'bg-[#E6F2EB] text-[#104E30] border border-[#C1E0CE]'
                    : 'bg-red-50 text-red-800 border border-red-200'
                }`}
              >
                <span>{productFeedback.text}</span>
              </motion.div>
            )}
          </AnimatePresence>

          <motion.button
            type="submit"
            whileTap={{ scale: 0.98 }}
            disabled={savingProduct || myMerchants.length === 0}
            className="w-full h-11 text-sm font-semibold text-white bg-[#15221B] hover:bg-[#23352B] rounded-xl inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
          >
            {savingProduct ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
            Tayangkan ke Pasar Desa
          </motion.button>
        </form>

        {/* My Registered Merchants & Products */}
        <div className="lg:col-span-6 bg-white border border-[#DCE4D9] rounded-2xl p-6 space-y-6 shadow-[0_4px_16px_rgba(21,34,27,0.04)]">
          <div className="pb-3 border-b border-[#ECF1EA]">
            <p className="text-xs font-mono font-semibold text-[#135E3A] mb-1">
              Inventaris Mitra
            </p>
            <h2 className="text-lg font-bold text-[#15221B]">
              Lapak &amp; Produk Saya
            </h2>
            <p className="text-xs text-[#526058] mt-0.5">
              {user
                ? `Tersimpan di akun ${user.displayName || user.email}`
                : 'Masuk dengan akun Google untuk mengelola lapak Anda.'}
            </p>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-[#526058]">
              Lapak Terdaftar ({myMerchants.length})
            </h3>
            {myMerchants.length === 0 ? (
              <p className="text-xs text-[#6A7870] py-3 border-t border-[#ECF1EA]">
                Anda belum mendaftarkan lapak UMKM, warung, atau bengkel.
              </p>
            ) : (
              <div className="divide-y divide-[#ECF1EA] border-t border-[#ECF1EA]">
                {myMerchants.map((m) => (
                  <div
                    key={m.id}
                    className="py-3 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#15221B] flex items-center gap-1.5">
                        <Store className="w-3.5 h-3.5 text-[#135E3A] shrink-0" />
                        <span className="truncate">{m.businessName}</span>
                      </p>
                      <p className="text-xs text-[#526058] mt-0.5">
                        {MERCHANT_CATEGORY_META[m.category].label} · {m.villageArea}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteMerchant(m.id)}
                      aria-label={`Hapus lapak ${m.businessName}`}
                      className="p-2 text-[#6A7870] hover:text-red-700 rounded-lg hover:bg-red-50/70 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-3 pt-2 border-t border-[#DCE4D9]">
            <h3 className="text-xs font-semibold text-[#526058]">
              Produk Etalase ({myProducts.length})
            </h3>
            {myProducts.length === 0 ? (
              <p className="text-xs text-[#6A7870] py-2">
                Belum ada produk yang ditayangkan.
              </p>
            ) : (
              <div className="divide-y divide-[#ECF1EA]">
                {myProducts.map((p) => (
                  <div
                    key={p.id}
                    className="py-3 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#15221B] truncate">
                        {p.name}
                      </p>
                      <p className="text-xs text-[#526058] font-mono tabular-nums mt-0.5">
                        {PRODUCT_CATEGORY_LABELS[p.category]} · {formatRupiah(p.price)} / {p.unit}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteProduct(p.id)}
                      aria-label={`Hapus produk ${p.name}`}
                      className="p-2 text-[#6A7870] hover:text-red-700 rounded-lg hover:bg-red-50/70 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </WrapperTag>
  );
};
