import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
  useMap,
} from '@vis.gl/react-google-maps';
import type { User } from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bike,
  Car,
  CheckCircle2,
  Compass,
  Loader2,
  MessageSquare,
  Minus,
  Package,
  Plus,
  ShieldCheck,
  Utensils,
} from 'lucide-react';
import { DEFAULT_MAP_CENTER, SERVICE_TYPE_META } from '../data/catalog';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  BLUEPRINT_LIMITS,
  formatRupiah,
  sanitizeString,
  type DispatchDestination,
  type DriverRecord,
  type LatLngPoint,
  type PaymentMethod,
  type ProductRecord,
  type ReviewRecord,
  type RouteSummary,
  type ServiceType,
} from '../types/payuin';
import {
  GroboganRegionSelector,
  type ResolvedGroboganLocation,
} from './GroboganRegionSelector';
import { PlaceSearchInput, type SelectedPlaceValue } from './PlaceSearchInput';
import { ReviewModal, StarRatingInline } from './RatingReviewPanel';
import { RouteOverlay } from './RouteOverlay';
import { RiceTerraceDivider, WovenBambooPattern } from './VillageArt';

interface RideFoodServiceProps {
  user: User | null;
  isSuperAdmin: boolean;
  onRequireSignIn: () => void;
  foodProducts: ProductRecord[];
  activeDrivers: DriverRecord[];
  reviews: ReviewRecord[];
  prefilledDestination: DispatchDestination | null;
  onClearPrefilledDestination: () => void;
  onOrderCreated: () => void;
  onOpenDriverPanel: () => void;
  onReviewChanged: () => void;
}

type BookingMode = 'payuride' | 'payucar' | 'payusend' | 'payufood';

const MODES: { id: BookingMode; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'payuride', icon: Bike },
  { id: 'payucar', icon: Car },
  { id: 'payusend', icon: Package },
  { id: 'payufood', icon: Utensils },
];

const MapCameraSync: React.FC<{
  focusPoint: LatLngPoint | null;
  version: number;
}> = ({ focusPoint, version }) => {
  const map = useMap();
  const pointRef = useRef(focusPoint);
  useEffect(() => {
    pointRef.current = focusPoint;
  });

  useEffect(() => {
    if (map && pointRef.current && version > 0) {
      map.panTo(pointRef.current);
    }
  }, [map, version]);

  return null;
};

export const RideFoodService: React.FC<RideFoodServiceProps> = ({
  user,
  isSuperAdmin,
  onRequireSignIn,
  foodProducts,
  activeDrivers,
  reviews,
  prefilledDestination,
  onClearPrefilledDestination,
  onOrderCreated,
  onOpenDriverPanel,
  onReviewChanged,
}) => {
  const [mode, setMode] = useState<BookingMode>('payuride');
  const [reviewDriver, setReviewDriver] = useState<DriverRecord | null>(null);
  const [pickupText, setPickupText] = useState('Titik Jemput Desa');
  const [pickupPoint, setPickupPoint] =
    useState<LatLngPoint>(DEFAULT_MAP_CENTER);

  const [destText, setDestText] = useState('');
  const [destPoint, setDestPoint] = useState<LatLngPoint | null>(null);

  const [mapClickTarget, setMapClickTarget] = useState<'pickup' | 'destination'>(
    'destination'
  );
  const [selectedKecamatan, setSelectedKecamatan] = useState('');
  const [selectedDesa, setSelectedDesa] = useState('');
  const [cameraVersion, setCameraVersion] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('COD');
  const [notes, setNotes] = useState('');

  // Food cart inside PayuFood
  const [foodQty, setFoodQty] = useState<Record<string, number>>({});

  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmedOrderId, setConfirmedOrderId] = useState<string | null>(null);

  // Hydrate prefilled destination sent from Map Finder
  useEffect(() => {
    if (!prefilledDestination) return;
    setDestText(prefilledDestination.label);
    setDestPoint({
      lat: prefilledDestination.lat,
      lng: prefilledDestination.lng,
    });
    if (
      prefilledDestination.suggestedService &&
      prefilledDestination.suggestedService !== 'pasar'
    ) {
      setMode(prefilledDestination.suggestedService);
    }
    onClearPrefilledDestination();
  }, [prefilledDestination, onClearPrefilledDestination]);

  const handleUseGpsPickup = useCallback(() => {
    if (!navigator.geolocation) return;
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPickupPoint({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        setPickupText('Lokasi GPS Saya');
        setCameraVersion((v) => v + 1);
        setGpsLoading(false);
      },
      () => setGpsLoading(false),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }, []);

  const handlePickupSelect = useCallback((place: SelectedPlaceValue) => {
    setPickupPoint(place.location);
    setPickupText(place.label);
    setCameraVersion((v) => v + 1);
  }, []);

  const handleDestSelect = useCallback((place: SelectedPlaceValue) => {
    setDestPoint(place.location);
    setDestText(place.label);
    setCameraVersion((v) => v + 1);
  }, []);

  const handleSelectGroboganRegion = useCallback(
    (resolved: ResolvedGroboganLocation) => {
      setSelectedKecamatan(resolved.kecamatan);
      setSelectedDesa(resolved.desa);
      if (!resolved.label) return;
      if (mapClickTarget === 'pickup') {
        setPickupText(resolved.label);
        if (resolved.location) {
          setPickupPoint(resolved.location);
          setCameraVersion((v) => v + 1);
        }
      } else {
        setDestText(resolved.label);
        if (resolved.location) {
          setDestPoint(resolved.location);
          setCameraVersion((v) => v + 1);
        }
      }
    },
    [mapClickTarget]
  );

  const distanceKm = routeSummary
    ? Number((routeSummary.distanceMeters / 1000).toFixed(2))
    : 0;
  const etaMinutes = routeSummary
    ? Math.max(2, Math.round(routeSummary.durationMillis / 60000))
    : 0;

  const foodSelection = useMemo(() => {
    return foodProducts
      .map((item) => ({ item, qty: foodQty[item.id] ?? 0 }))
      .filter((entry) => entry.qty > 0);
  }, [foodProducts, foodQty]);

  const foodSubtotal = useMemo(
    () => foodSelection.reduce((sum, e) => sum + e.item.price * e.qty, 0),
    [foodSelection]
  );

  const serviceMeta = SERVICE_TYPE_META[mode];
  const deliveryFee = destPoint
    ? Math.round(
        (serviceMeta.baseFare + Math.max(1, distanceKm) * serviceMeta.perKmFare) /
          500
      ) * 500
    : 0;
  const subtotal = mode === 'payufood' ? foodSubtotal : 0;
  const totalAmount = subtotal + deliveryFee;

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setConfirmedOrderId(null);

    if (!user) {
      onRequireSignIn();
      return;
    }

    if (!destPoint || destText.trim().length < 2) {
      setSubmitError('Pilih lokasi tujuan terlebih dahulu melalui pencarian atau klik di peta.');
      return;
    }

    if (mode === 'payufood' && foodSelection.length === 0) {
      setSubmitError('Pilih minimal satu menu warung makan untuk layanan PayuFood.');
      return;
    }

    const itemsSummary =
      mode === 'payufood'
        ? foodSelection
            .map((entry) => `${entry.qty}x ${entry.item.name}`)
            .join(', ')
        : `${serviceMeta.label}: ${pickupText} → ${destText}`;

    const firstFood = mode === 'payufood' ? foodSelection[0]?.item : undefined;
    const merchantId = firstFood?.merchantId || '';
    const merchantName = firstFood?.merchantName || '';
    const merchantOwnerId =
      firstFood && firstFood.ownerId !== 'showcase' ? firstFood.ownerId : '';

    const orderId = `ord_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setSubmitting(true);

    try {
      await setDoc(doc(db, 'orders', orderId), {
        customerId: user.uid,
        customerName: sanitizeString(
          user.displayName || user.email?.split('@')[0] || 'Warga PAYUIN',
          BLUEPRINT_LIMITS.displayNameMax
        ),
        serviceType: mode as ServiceType,
        pickupLabel: sanitizeString(
          pickupText || 'Titik Jemput Desa',
          BLUEPRINT_LIMITS.pickupLabelMax
        ),
        destinationLabel: sanitizeString(
          destText,
          BLUEPRINT_LIMITS.destinationLabelMax
        ),
        distanceKm: Number.isFinite(distanceKm) ? distanceKm : 0,
        etaMinutes: Number.isFinite(etaMinutes) ? etaMinutes : 0,
        subtotal,
        deliveryFee,
        totalAmount,
        paymentMethod,
        notes: sanitizeString(notes, BLUEPRINT_LIMITS.notesMax),
        itemsSummary: sanitizeString(
          itemsSummary,
          BLUEPRINT_LIMITS.itemsSummaryMax
        ),
        status: 'menunggu',
        ...(merchantId ? { merchantId } : {}),
        ...(merchantName
          ? {
              merchantName: sanitizeString(
                merchantName,
                BLUEPRINT_LIMITS.businessNameMax
              ),
            }
          : {}),
        ...(merchantOwnerId ? { merchantOwnerId } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setConfirmedOrderId(orderId);
      setNotes('');
      setFoodQty({});
      onOrderCreated();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.CREATE, `orders/${orderId}`);
      } catch (wrapped) {
        setSubmitError(
          wrapped instanceof Error
            ? 'Gagal membuat pesanan. Pastikan akun terverifikasi dan coba lagi.'
            : 'Gagal menyimpan pesanan.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="max-w-2xl mb-7"
      >
        <p className="text-xs font-semibold text-[#135E3A] mb-1.5">
          Transportasi, Kurir &amp; Kuliner Pedesaan
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#15221B] leading-[1.12]">
          Pesan ojek desa, kurir barang, dan antar makanan warung
        </h1>
      </motion.div>

      {/* Animated Mode Switcher */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 mb-6">
        {MODES.map(({ id, icon: Icon }) => {
          const meta = SERVICE_TYPE_META[id];
          const active = mode === id;
          return (
            <motion.button
              key={id}
              type="button"
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 420, damping: 28 }}
              onClick={() => {
                setMode(id);
                setSubmitError(null);
              }}
              className={`relative overflow-hidden text-left p-4 sm:p-5 rounded-2xl border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#15221B] text-white border-[#15221B] shadow-[0_10px_24px_rgba(21,34,27,0.16)]'
                  : 'bg-white text-[#15221B] border-[#DCE4D9] hover:border-[#135E3A] shadow-[0_2px_10px_rgba(21,34,27,0.03)]'
              }`}
            >
              {active && <WovenBambooPattern className="opacity-70" />}
              <div className="relative z-10 flex items-center justify-between mb-3">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                    active
                      ? 'bg-[#135E3A] text-[#C8E9D5]'
                      : 'bg-[#EEF4EC] text-[#135E3A]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <span
                  className={`text-xs font-mono tabular-nums ${
                    active ? 'text-[#C8E9D5]' : 'text-[#526058]'
                  }`}
                >
                  mulai {formatRupiah(meta.baseFare)}
                </span>
              </div>
              <p className="relative z-10 text-sm font-bold">{meta.label}</p>
              <p
                className={`relative z-10 text-xs mt-1 leading-relaxed ${
                  active ? 'text-white/75' : 'text-[#526058]'
                }`}
              >
                {meta.tagline}
              </p>
            </motion.button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Booking Form */}
        <form
          onSubmit={handleSubmitOrder}
          className="lg:col-span-5 bg-white border border-[#DCE4D9] rounded-2xl p-5 sm:p-6 flex flex-col gap-5 shadow-[0_4px_16px_rgba(21,34,27,0.04)]"
        >
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-semibold text-[#3A4740]">
                  {mode === 'payufood'
                    ? 'Lokasi Warung / Penjemputan'
                    : 'Titik Jemput'}
                </span>
                <button
                  type="button"
                  onClick={handleUseGpsPickup}
                  disabled={gpsLoading}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#135E3A] hover:underline cursor-pointer"
                >
                  <Compass className="w-3.5 h-3.5" />
                  {gpsLoading ? 'Mencari GPS...' : 'Gunakan GPS'}
                </button>
              </div>
              <PlaceSearchInput
                placeholder="Cari titik jemput atau dusun..."
                value={pickupText}
                onChangeText={setPickupText}
                onSelectPlace={handlePickupSelect}
                biasCenter={pickupPoint}
              />
            </div>

            <PlaceSearchInput
              label={
                mode === 'payusend'
                  ? 'Alamat Tujuan Penerima'
                  : 'Titik Tujuan Pengantaran'
              }
              placeholder="Cari alamat tujuan atau klik langsung di peta..."
              value={destText}
              onChangeText={setDestText}
              onSelectPlace={handleDestSelect}
              biasCenter={pickupPoint}
            />

            {/* Map Click & Region Target Helper */}
            <div className="space-y-3 pt-3 border-t border-[#ECF1EA]">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[#526058]">
                  Pilihan wilayah / klik peta mengatur:
                </span>
                <div className="inline-flex p-1 bg-[#ECF1EA] rounded-lg">
                  {(['pickup', 'destination'] as const).map((target) => {
                    const active = mapClickTarget === target;
                    return (
                      <button
                        key={target}
                        type="button"
                        onClick={() => setMapClickTarget(target)}
                        className={`relative px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active ? 'text-[#15221B]' : 'text-[#526058]'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="ride-target-active"
                            transition={{ type: 'spring', stiffness: 460, damping: 35 }}
                            className="absolute inset-0 bg-white rounded-md shadow-sm"
                          />
                        )}
                        <span className="relative z-10">
                          {target === 'pickup' ? 'Titik Jemput' : 'Titik Tujuan'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <GroboganRegionSelector
                kecamatan={selectedKecamatan}
                desa={selectedDesa}
                onChange={handleSelectGroboganRegion}
                compact
              />

              <p className="text-[11px] text-[#526058]">
                Anda juga dapat menggeser (seret) pin hijau atau oranye langsung di peta untuk akurasi titik.
              </p>
            </div>
          </div>

          {/* Menu Selection for PayuFood */}
          <AnimatePresence initial={false}>
            {mode === 'payufood' && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.25 }}
                className="overflow-hidden border-t border-[#ECF1EA]"
              >
                <div className="pt-4">
                  <p className="text-xs font-semibold text-[#3A4740] mb-3">
                    Pilih Menu Warung Makan Desa
                  </p>
                  <div className="space-y-2.5 max-h-52 overflow-y-auto pr-1">
                    {foodProducts.map((item) => {
                      const qty = foodQty[item.id] ?? 0;
                      return (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-3 py-2 border-b border-[#F2F6F0] last:border-none"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#15221B] truncate">
                              {item.name}
                            </p>
                            <p className="text-xs text-[#526058] font-mono tabular-nums">
                              {item.merchantName} · {formatRupiah(item.price)}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.9 }}
                              onClick={() =>
                                setFoodQty((prev) => ({
                                  ...prev,
                                  [item.id]: Math.max(0, (prev[item.id] ?? 0) - 1),
                                }))
                              }
                              aria-label={`Kurangi ${item.name}`}
                              className="w-7 h-7 rounded-lg border border-[#D4DFD1] flex items-center justify-center text-[#15221B] hover:bg-[#ECF1EA] cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </motion.button>
                            <span className="w-6 text-center text-xs font-mono tabular-nums font-semibold">
                              {qty}
                            </span>
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.9 }}
                              onClick={() =>
                                setFoodQty((prev) => ({
                                  ...prev,
                                  [item.id]: (prev[item.id] ?? 0) + 1,
                                }))
                              }
                              aria-label={`Tambah ${item.name}`}
                              className="w-7 h-7 rounded-lg bg-[#135E3A] text-white flex items-center justify-center hover:bg-[#0E4A2D] cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </motion.button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Notes & Payment */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-[#ECF1EA] pt-4">
            <div>
              <label
                htmlFor="ride-payment"
                className="block text-xs font-semibold text-[#3A4740] mb-1.5"
              >
                Metode Pembayaran
              </label>
              <select
                id="ride-payment"
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(e.target.value as PaymentMethod)
                }
                className="w-full h-10 px-3 text-sm bg-white border border-[#D4DFD1] rounded-xl text-[#15221B] focus:outline-none focus:border-[#135E3A]"
              >
                <option value="COD">Tunai / COD di Tempat</option>
                <option value="QRIS">QRIS Mitra Desa</option>
                <option value="TRANSFER">Transfer Bank</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="ride-notes"
                className="block text-xs font-semibold text-[#3A4740] mb-1.5"
              >
                Catatan Patokan Rumah
              </label>
              <input
                id="ride-notes"
                type="text"
                maxLength={BLUEPRINT_LIMITS.notesMax}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Misal: Depan masjid RT 02"
                className="w-full h-10 px-3 text-sm bg-white border border-[#D4DFD1] rounded-xl text-[#15221B] placeholder:text-[#7D8B83] focus:outline-none focus:border-[#135E3A]"
              />
            </div>
          </div>

          {/* Fare Breakdown */}
          <div className="bg-[#F6F8F4] border border-[#DCE4D9] rounded-xl p-4 space-y-2">
            <div className="flex items-center justify-between text-xs text-[#526058]">
              <span>Estimasi Jarak &amp; Waktu (Google Routes)</span>
              <span className="font-mono tabular-nums font-medium text-[#15221B]">
                {routeLoading
                  ? 'Menghitung...'
                  : destPoint && routeSummary
                    ? `${distanceKm.toFixed(1)} km · ${etaMinutes} mnt`
                    : 'Pilih tujuan'}
              </span>
            </div>
            {mode === 'payufood' && (
              <div className="flex items-center justify-between text-xs text-[#526058]">
                <span>Subtotal Makanan</span>
                <span className="font-mono tabular-nums text-[#15221B]">
                  {formatRupiah(subtotal)}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between text-xs text-[#526058]">
              <span>Ongkos {serviceMeta.label}</span>
              <span className="font-mono tabular-nums text-[#15221B]">
                {formatRupiah(deliveryFee)}
              </span>
            </div>
            <div className="pt-2.5 border-t border-[#DCE4D9] flex items-center justify-between">
              <span className="text-sm font-bold text-[#15221B]">
                Total Bayar
              </span>
              <span className="text-base font-bold font-mono tabular-nums text-[#135E3A]">
                {formatRupiah(totalAmount)}
              </span>
            </div>
          </div>

          <AnimatePresence>
            {routeError && (
              <motion.p
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5"
              >
                {routeError}
              </motion.p>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {submitError && (
              <motion.p
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5"
              >
                {submitError}
              </motion.p>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {confirmedOrderId && (
              <motion.div
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.98 }}
                className="p-3.5 bg-[#E6F2EB] border border-[#C1E0CE] rounded-xl flex items-start gap-2.5 text-xs text-[#104E30]"
              >
                <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
                <div>
                  <p className="font-bold">
                    Pesanan #{confirmedOrderId.slice(-6).toUpperCase()} Dikonfirmasi
                  </p>
                  <p className="mt-0.5">
                    Driver desa sedang menerima pesanan Anda. Pantau progres di menu Pesanan.
                  </p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <motion.button
            type="submit"
            whileTap={{ scale: 0.98 }}
            disabled={submitting}
            className="w-full h-11 px-5 text-sm font-semibold text-white bg-[#135E3A] hover:bg-[#0E4A2D] rounded-xl transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shadow-sm"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            {user ? `Pesan ${serviceMeta.label} Sekarang` : 'Masuk Google untuk Memesan'}
          </motion.button>
        </form>

        {/* Interactive Route Map */}
        <div className="lg:col-span-7 bg-white border border-[#DCE4D9] rounded-2xl overflow-hidden h-[460px] lg:h-auto lg:min-h-[600px] relative shadow-[0_6px_22px_rgba(21,34,27,0.06)]">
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
              if (!ll) return;
              const coordLabel = `Titik Peta (${ll.lat.toFixed(4)}, ${ll.lng.toFixed(4)})`;
              if (mapClickTarget === 'pickup') {
                setPickupPoint(ll);
                setPickupText(coordLabel);
              } else {
                setDestPoint(ll);
                setDestText(coordLabel);
              }
            }}
          >
            <MapCameraSync
              focusPoint={mapClickTarget === 'pickup' ? pickupPoint : destPoint ?? pickupPoint}
              version={cameraVersion}
            />

            <AdvancedMarker
              position={pickupPoint}
              draggable={true}
              className="cursor-grab active:cursor-grabbing"
              onDragEnd={(e) => {
                if (!e.latLng) return;
                const pt = { lat: e.latLng.lat(), lng: e.latLng.lng() };
                setPickupPoint(pt);
                setPickupText(
                  `Titik Jemput (${pt.lat.toFixed(4)}, ${pt.lng.toFixed(4)})`
                );
              }}
              title="Geser pin hijau untuk mengatur Titik Jemput"
            >
              <Pin
                background="#135E3A"
                borderColor="#0B4227"
                glyphColor="#FFFFFF"
                scale={1.15}
              />
            </AdvancedMarker>

            {destPoint && (
              <AdvancedMarker
                position={destPoint}
                draggable={true}
                className="cursor-grab active:cursor-grabbing"
                onDragEnd={(e) => {
                  if (!e.latLng) return;
                  const pt = { lat: e.latLng.lat(), lng: e.latLng.lng() };
                  setDestPoint(pt);
                  setDestText(
                    `Titik Tujuan (${pt.lat.toFixed(4)}, ${pt.lng.toFixed(4)})`
                  );
                }}
                title="Geser pin oranye untuk mengatur Titik Tujuan"
              >
                <Pin
                  background="#A8611A"
                  borderColor="#73410F"
                  glyphColor="#FFFFFF"
                  scale={1.15}
                />
              </AdvancedMarker>
            )}

            <RouteOverlay
              origin={destPoint ? pickupPoint : null}
              destination={destPoint}
              travelMode="DRIVING"
              strokeColor="#135E3A"
              onRouteSummary={setRouteSummary}
              onRouteError={setRouteError}
              onLoadingChange={setRouteLoading}
            />
          </GoogleMap>
        </div>
      </div>
      {/* Mitra Driver Desa Siaga + Rating & Komentar */}
      <RiceTerraceDivider className="my-10" />

      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#135E3A] mb-1">
              Armada Warga Terdaftar
            </p>
            <h2 className="text-2xl font-bold text-[#15221B]">
              Mitra Driver Desa Siaga &amp; Ulasan Penumpang
            </h2>
          </div>
          <button
            type="button"
            onClick={onOpenDriverPanel}
            className="h-10 px-4 text-xs font-semibold text-[#15221B] bg-white border border-[#D4DFD1] hover:border-[#135E3A] hover:text-[#135E3A] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
          >
            Daftar Jadi Mitra Driver
          </button>
        </div>

        {activeDrivers.length === 0 ? (
          <div className="bg-white border border-[#DCE4D9] rounded-2xl p-8 text-center space-y-2">
            <p className="text-sm font-bold text-[#15221B]">
              Belum ada Mitra Driver yang terdaftar di wilayah ini
            </p>
            <p className="text-xs text-[#526058]">
              Buka tab Mitra &amp; Panel untuk mendaftar sebagai driver PayuRide, PayuCar, atau PayuFood.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {activeDrivers.map((drv) => (
              <div
                key={drv.id}
                className="bg-white border border-[#DCE4D9] rounded-2xl p-5 flex flex-col justify-between gap-4 shadow-[0_2px_10px_rgba(21,34,27,0.03)]"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-[#EEF4EC] text-[#135E3A] flex items-center justify-center shrink-0">
                        {drv.vehicleType === 'mobil' ? (
                          <Car className="w-5 h-5" />
                        ) : (
                          <Bike className="w-5 h-5" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#15221B] truncate flex items-center gap-1.5">
                          <span className="truncate">{drv.fullName}</span>
                          {drv.isVerified && (
                            <ShieldCheck className="w-3.5 h-3.5 text-[#135E3A] shrink-0" />
                          )}
                        </p>
                        <p className="text-xs text-[#526058] truncate">
                          {drv.vehicleModel} ·{' '}
                          <span className="font-mono font-semibold text-[#15221B]">
                            {drv.plateNumber}
                          </span>
                        </p>
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-[#526058] leading-relaxed">
                    {drv.villageArea} ·{' '}
                    <span className={drv.isOnline ? 'text-[#135E3A] font-semibold' : 'text-[#6A7870]'}>
                      {drv.isOnline ? 'Siaga Online' : 'Sedang Istirahat'}
                    </span>
                  </p>
                </div>

                <div className="pt-3 border-t border-[#ECF1EA] flex items-center justify-between gap-2">
                  <StarRatingInline
                    reviews={reviews}
                    targetType="driver"
                    targetId={drv.id}
                  />
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={() => setReviewDriver(drv)}
                    className="h-8 px-3 text-xs font-semibold text-[#135E3A] bg-[#E6F2EB] hover:bg-[#D5EADDF0] rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Beri Rating
                  </motion.button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ReviewModal
        target={
          reviewDriver
            ? {
                targetType: 'driver',
                targetId: reviewDriver.id,
                targetName: reviewDriver.fullName,
              }
            : null
        }
        onClose={() => setReviewDriver(null)}
        reviews={reviews}
        user={user}
        isSuperAdmin={isSuperAdmin}
        onRequireSignIn={onRequireSignIn}
        onReviewChanged={onReviewChanged}
      />
    </section>
  );
};
