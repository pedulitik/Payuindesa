import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { AnimatePresence, motion } from 'motion/react';
import type { User } from 'firebase/auth';
import {
  Bike,
  Car,
  Compass,
  ExternalLink,
  Loader2,
  MapPin,
  MessageSquare,
  Navigation,
  RefreshCw,
  Route as RouteIcon,
  Store,
  Utensils,
  Wrench,
} from 'lucide-react';
import { DEFAULT_MAP_CENTER, MERCHANT_CATEGORY_META } from '../data/catalog';
import {
  computeRatingSummary,
  triggerQuotaBannerIfNeeded,
  type DispatchDestination,
  type LatLngPoint,
  type LivePlaceResult,
  type MerchantCategory,
  type MerchantRecord,
  type ReviewRecord,
  type RouteSummary,
} from '../types/payuin';
import {
  GroboganRegionSelector,
  type ResolvedGroboganLocation,
} from './GroboganRegionSelector';
import { PlaceSearchInput, type SelectedPlaceValue } from './PlaceSearchInput';
import { ReviewModal } from './RatingReviewPanel';
import { RouteOverlay } from './RouteOverlay';

interface RuralMapFinderProps {
  communityMerchants: MerchantRecord[];
  reviews: ReviewRecord[];
  user: User | null;
  isSuperAdmin: boolean;
  onDispatchRide: (destination: DispatchDestination) => void;
  onRequireSignIn: () => void;
  onReviewChanged: () => void;
}

const CATEGORIES: MerchantCategory[] = [
  'bengkel_motor',
  'bengkel_mobil',
  'warung_makan',
  'umkm',
];

function getCategoryIcon(category: MerchantCategory) {
  switch (category) {
    case 'bengkel_motor':
      return Wrench;
    case 'bengkel_mobil':
      return Car;
    case 'warung_makan':
      return Utensils;
    case 'umkm':
      return Store;
  }
}

interface PlaceMarkerProps {
  item: LivePlaceResult;
  isSelected: boolean;
  onSelect: (item: LivePlaceResult) => void;
  onClose: () => void;
  onRouteTo: (item: LivePlaceResult) => void;
  onDispatchRide: (destination: DispatchDestination) => void;
}

const PlaceMarker: React.FC<PlaceMarkerProps> = ({
  item,
  isSelected,
  onSelect,
  onClose,
  onRouteTo,
  onDispatchRide,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const meta = MERCHANT_CATEGORY_META[item.category];

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: item.lat, lng: item.lng }}
        title={item.name}
        zIndex={isSelected ? 40 : 10}
        onClick={() => onSelect(item)}
      >
        <Pin
          background={isSelected ? '#15221B' : meta.pinBg}
          borderColor={isSelected ? '#135E3A' : meta.pinBorder}
          glyphColor="#FFFFFF"
          scale={isSelected ? 1.25 : 1}
        />
      </AdvancedMarker>
      {isSelected && marker && (
        <InfoWindow anchor={marker} maxWidth={290} onCloseClick={onClose}>
          <div className="p-1 text-[#15221B]">
            <p className="text-[11px] font-medium text-[#526058] mb-0.5">
              {meta.label} · {item.source === 'community_merchant' ? 'Mitra PAYUIN' : 'Google Maps'}
            </p>
            <h4 className="text-sm font-bold leading-snug mb-1">{item.name}</h4>
            <p className="text-xs text-[#526058] leading-relaxed mb-2.5">
              {item.address}
            </p>
            {item.rating != null && (
              <p className="text-xs font-mono tabular-nums text-[#3A4740] mb-2.5">
                Rating {item.rating.toFixed(1)}
                {item.userRatingCount ? ` (${item.userRatingCount} ulasan)` : ''}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onRouteTo(item)}
                className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#135E3A] hover:bg-[#0E4A2D] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Lihat Rute
              </button>
              <button
                type="button"
                onClick={() =>
                  onDispatchRide({
                    label: item.name,
                    lat: item.lat,
                    lng: item.lng,
                    suggestedService:
                      item.category === 'warung_makan' ? 'payufood' : 'payuride',
                  })
                }
                className="px-2.5 py-1.5 text-xs font-semibold text-[#15221B] bg-[#ECF1EA] hover:bg-[#DFE7DC] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Antar ke Sini
              </button>
              {item.googleMapsURI && (
                <a
                  href={item.googleMapsURI}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#135E3A] hover:underline ml-auto"
                >
                  Maps
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

interface MapSearchControllerProps {
  center: LatLngPoint;
  category: MerchantCategory;
  searchTrigger: number;
  onResults: (places: LivePlaceResult[]) => void;
  onLoading: (loading: boolean) => void;
  onError: (msg: string | null) => void;
  onBoundsCenterChange: (pt: LatLngPoint) => void;
}

const MapSearchController: React.FC<MapSearchControllerProps> = ({
  center,
  category,
  searchTrigger,
  onResults,
  onLoading,
  onError,
  onBoundsCenterChange,
}) => {
  const map = useMap();
  const placesLib = useMapsLibrary('places');

  const lastSearchKeyRef = useRef<string | null>(null);
  const centerRef = useRef(center);
  const onResultsRef = useRef(onResults);
  const onLoadingRef = useRef(onLoading);
  const onErrorRef = useRef(onError);
  const onBoundsCenterChangeRef = useRef(onBoundsCenterChange);

  useEffect(() => {
    centerRef.current = center;
    onResultsRef.current = onResults;
    onLoadingRef.current = onLoading;
    onErrorRef.current = onError;
    onBoundsCenterChangeRef.current = onBoundsCenterChange;
  });

  // Sync camera smoothly when user explicitly picks a new center via search, region, or GPS
  const centerKey = `${center.lat.toFixed(5)},${center.lng.toFixed(5)}`;
  useEffect(() => {
    if (!map) return;
    map.panTo(centerRef.current);
  }, [map, centerKey]);

  // Track map drag idle center without auto-triggering API calls
  useEffect(() => {
    if (!map) return;
    const listener = map.addListener('idle', () => {
      const c = map.getCenter();
      if (c) {
        onBoundsCenterChangeRef.current({ lat: c.lat(), lng: c.lng() });
      }
    });
    return () => {
      google.maps.event.removeListener(listener);
    };
  }, [map]);

  // Execute Places API (New) Place.searchByText when category, explicit center, or manual trigger changes
  useEffect(() => {
    if (!placesLib) return;
    const searchKey = `${category}::${centerKey}::${searchTrigger}`;
    if (lastSearchKeyRef.current === searchKey) return;

    let cancelled = false;
    lastSearchKeyRef.current = searchKey;
    onLoadingRef.current(true);
    onErrorRef.current(null);

    const meta = MERCHANT_CATEGORY_META[category];

    placesLib.Place.searchByText({
      textQuery: meta.searchQuery,
      fields: [
        'displayName',
        'formattedAddress',
        'location',
        'rating',
        'userRatingCount',
        'businessStatus',
        'googleMapsURI',
      ],
      locationBias: {
        center: centerRef.current,
        radius: 12000,
      },
      language: 'id',
      region: 'ID',
      maxResultCount: 10,
    })
      .then(({ places }) => {
        if (cancelled) return;
        const mapped: LivePlaceResult[] = (places ?? [])
          .filter((p) => Boolean(p.location))
          .map((p) => ({
            id: p.id || `${p.displayName}-${p.location!.lat()}`,
            source: 'google_places',
            name: p.displayName || 'Lokasi Tanpa Nama',
            category,
            address: p.formattedAddress || 'Alamat tersedia di Google Maps',
            lat: p.location!.lat(),
            lng: p.location!.lng(),
            rating: p.rating ?? null,
            userRatingCount: p.userRatingCount ?? null,
            businessStatus: p.businessStatus ?? null,
            googleMapsURI: p.googleMapsURI ?? null,
          }));
        onResultsRef.current(mapped);
        onLoadingRef.current(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        triggerQuotaBannerIfNeeded(err);
        console.error('Places searchByText failed:', err);
        onResultsRef.current([]);
        onLoadingRef.current(false);
        onErrorRef.current(
          'Tidak dapat memuat lokasi Google Maps saat ini. Periksa koneksi atau coba cari ulang.'
        );
      });

    return () => {
      cancelled = true;
    };
  }, [placesLib, category, centerKey, searchTrigger]);

  return null;
};

export const RuralMapFinder: React.FC<RuralMapFinderProps> = ({
  communityMerchants,
  reviews,
  user,
  isSuperAdmin,
  onDispatchRide,
  onRequireSignIn,
  onReviewChanged,
}) => {
  const [activeCategory, setActiveCategory] =
    useState<MerchantCategory>('bengkel_motor');
  const [searchCenter, setSearchCenter] =
    useState<LatLngPoint>(DEFAULT_MAP_CENTER);
  const [viewportCenter, setViewportCenter] =
    useState<LatLngPoint>(DEFAULT_MAP_CENTER);
  const [userLocation, setUserLocation] = useState<LatLngPoint | null>(null);
  const [selectedKecamatan, setSelectedKecamatan] = useState('');
  const [selectedDesa, setSelectedDesa] = useState('');
  const [areaInput, setAreaInput] = useState('');
  const [searchTrigger, setSearchTrigger] = useState(0);

  const [googlePlaces, setGooglePlaces] = useState<LivePlaceResult[]>([]);
  const [loadingPlaces, setLoadingPlaces] = useState(false);
  const [placesError, setPlacesError] = useState<string | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsStatusText, setGpsStatusText] = useState<string | null>(null);

  const [selectedPlace, setSelectedPlace] = useState<LivePlaceResult | null>(
    null
  );
  const [routeTarget, setRouteTarget] = useState<LivePlaceResult | null>(null);
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [reviewMerchant, setReviewMerchant] = useState<{
    targetId: string;
    targetName: string;
  } | null>(null);

  const combinedResults = useMemo(() => {
    const communityMatches: LivePlaceResult[] = communityMerchants
      .filter((m) => m.category === activeCategory && m.isActive)
      .map((m) => {
        const ratingSummary = computeRatingSummary(reviews, 'merchant', m.id);
        return {
          id: `mitra-${m.id}`,
          merchantDocId: m.id,
          source: 'community_merchant',
          name: m.businessName,
          category: m.category,
          address: m.villageArea,
          lat: m.lat,
          lng: m.lng,
          rating: ratingSummary.count > 0 ? ratingSummary.average : null,
          userRatingCount: ratingSummary.count > 0 ? ratingSummary.count : null,
          openHours: m.openHours,
          whatsapp: m.whatsapp,
          description: m.description,
        };
      });
    return [...communityMatches, ...googlePlaces];
  }, [communityMerchants, activeCategory, googlePlaces, reviews]);

  const handleUseMyLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setGpsStatusText('Browser Anda tidak mendukung akses GPS.');
      return;
    }
    setGpsLoading(true);
    setGpsStatusText(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const pt = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setUserLocation(pt);
        setSearchCenter(pt);
        setViewportCenter(pt);
        setAreaInput('Lokasi GPS Saya');
        setRouteTarget(null);
        setSelectedPlace(null);
        setGpsLoading(false);
      },
      () => {
        setGpsLoading(false);
        setGpsStatusText(
          'Izin lokasi ditolak. Cari nama desa atau kecamatan pada kolom pencarian.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }, []);

  const handleSelectArea = useCallback((place: SelectedPlaceValue) => {
    setSearchCenter(place.location);
    setViewportCenter(place.location);
    setSelectedPlace(null);
    setRouteTarget(null);
  }, []);

  const handleSelectGroboganRegion = useCallback(
    (resolved: ResolvedGroboganLocation) => {
      setSelectedKecamatan(resolved.kecamatan);
      setSelectedDesa(resolved.desa);
      if (resolved.label) {
        setAreaInput(resolved.label);
      }
      if (resolved.location) {
        setSearchCenter(resolved.location);
        setViewportCenter(resolved.location);
        setUserLocation(resolved.location);
        setSelectedPlace(null);
        setRouteTarget(null);
      }
    },
    []
  );

  const handleOriginDragEnd = useCallback(
    (e: google.maps.MapMouseEvent) => {
      if (!e.latLng) return;
      const nextPt = { lat: e.latLng.lat(), lng: e.latLng.lng() };
      setUserLocation(nextPt);
      setSearchCenter(nextPt);
      setViewportCenter(nextPt);
      setAreaInput(`Titik Pin (${nextPt.lat.toFixed(4)}, ${nextPt.lng.toFixed(4)})`);
    },
    []
  );

  const handleSearchCurrentArea = useCallback(() => {
    setSearchCenter(viewportCenter);
    setSearchTrigger((n) => n + 1);
  }, [viewportCenter]);

  const handleCategorySwitch = useCallback((cat: MerchantCategory) => {
    setActiveCategory(cat);
    setSelectedPlace(null);
    setRouteTarget(null);
    setRouteSummary(null);
  }, []);

  const routeOrigin = userLocation ?? searchCenter;

  return (
    <section className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
      {/* Header & Search Controls */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-6"
      >
        <div className="max-w-2xl">
          <p className="text-xs font-semibold text-[#135E3A] mb-1.5">
            Peta Pelacakan Layanan Desa · Google Maps Platform
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#15221B] leading-[1.12]">
            Lacak bengkel, warung makan, dan UMKM sekitar desa
          </h1>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full lg:w-auto lg:min-w-[460px]">
          <div className="flex-1">
            <PlaceSearchInput
              placeholder="Cari desa, kecamatan, atau kota..."
              value={areaInput}
              onChangeText={setAreaInput}
              onSelectPlace={handleSelectArea}
              biasCenter={viewportCenter}
            />
          </div>
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={handleUseMyLocation}
            disabled={gpsLoading}
            className="h-11 px-4 inline-flex items-center justify-center gap-2 text-sm font-semibold text-[#15221B] bg-white border border-[#D4DFD1] hover:border-[#135E3A] hover:text-[#135E3A] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 shadow-[0_1px_4px_rgba(21,34,27,0.03)]"
          >
            {gpsLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Compass className="w-4 h-4 text-[#135E3A]" />
            )}
            Lokasi Saya
          </motion.button>
        </div>
      </motion.div>

      <AnimatePresence>
        {gpsStatusText && (
          <motion.p
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 mb-4"
          >
            {gpsStatusText}
          </motion.p>
        )}
      </AnimatePresence>

      {/* Pilihan Kecamatan & Desa Kabupaten Grobogan */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.06 }}
        className="bg-white/95 border border-[#DCE4D9] rounded-2xl p-4 sm:p-5 mb-5 flex flex-col lg:flex-row lg:items-end justify-between gap-4 shadow-[0_2px_10px_rgba(21,34,27,0.03)]"
      >
        <div className="flex-1">
          <GroboganRegionSelector
            kecamatan={selectedKecamatan}
            desa={selectedDesa}
            onChange={handleSelectGroboganRegion}
            compact
          />
        </div>
        <p className="text-xs text-[#526058] lg:max-w-xs leading-relaxed">
          Pilih Kecamatan &amp; Desa di Kabupaten Grobogan atau seret (geser) pin hitam pada peta untuk memindahkan titik pencarian.
        </p>
      </motion.div>

      {/* Animated Category Segmented Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#DCE4D9] mb-6">
        <div
          role="tablist"
          aria-label="Filter kategori lokasi"
          className="inline-flex flex-wrap items-center gap-1 p-1.5 bg-[#ECF1EA] rounded-xl"
        >
          {CATEGORIES.map((cat) => {
            const meta = MERCHANT_CATEGORY_META[cat];
            const Icon = getCategoryIcon(cat);
            const active = activeCategory === cat;
            return (
              <button
                key={cat}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => handleCategorySwitch(cat)}
                className={`relative px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'text-[#135E3A]'
                    : 'text-[#526058] hover:text-[#15221B]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="map-category-active"
                    transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                    className="absolute inset-0 bg-white rounded-lg shadow-[0_2px_8px_rgba(21,34,27,0.08)]"
                  />
                )}
                <Icon className="w-4 h-4 shrink-0 relative z-10" aria-hidden="true" />
                <span className="relative z-10">{meta.label}</span>
              </button>
            );
          })}
        </div>

        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          onClick={handleSearchCurrentArea}
          disabled={loadingPlaces}
          className="px-4 py-2.5 text-xs font-semibold text-[#15221B] bg-white border border-[#D4DFD1] hover:border-[#135E3A] hover:text-[#135E3A] rounded-xl inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-[0_1px_4px_rgba(21,34,27,0.03)]"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${loadingPlaces ? 'animate-spin' : ''}`}
          />
          Cari di Area Peta Ini
        </motion.button>
      </div>

      {/* Main Split Workspace: List + Live Google Map */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Results List */}
        <div className="lg:col-span-5 flex flex-col bg-white border border-[#DCE4D9] rounded-2xl overflow-hidden max-h-[640px] shadow-[0_4px_16px_rgba(21,34,27,0.04)]">
          <div className="px-5 py-4 border-b border-[#ECF1EA] flex items-center justify-between gap-3 bg-[#FAFCF9]">
            <div>
              <h2 className="text-base font-bold text-[#15221B]">
                {MERCHANT_CATEGORY_META[activeCategory].label} Terdekat
              </h2>
              <p className="text-xs text-[#526058] mt-0.5 tabular-nums">
                {loadingPlaces
                  ? 'Memuat data dari Google Maps...'
                  : `${combinedResults.length} lokasi ditemukan di sekitar area`}
              </p>
            </div>
            {routeTarget && (
              <button
                type="button"
                onClick={() => {
                  setRouteTarget(null);
                  setRouteSummary(null);
                }}
                className="text-xs font-semibold text-[#526058] hover:text-[#15221B] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Tutup Rute
              </button>
            )}
          </div>

          {/* Active Route Summary Bar */}
          <AnimatePresence initial={false}>
            {routeTarget && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden bg-[#EEF6F0] border-b border-[#D2E6D9]"
              >
                <div className="px-5 py-3.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#135E3A] flex items-center gap-1.5">
                      <RouteIcon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">Rute menuju {routeTarget.name}</span>
                    </p>
                    {routeLoading && (
                      <p className="text-xs text-[#526058] mt-1">
                        Menghitung jalur tercepat...
                      </p>
                    )}
                    {routeError && (
                      <p className="text-xs text-amber-800 mt-1">{routeError}</p>
                    )}
                    {routeSummary && !routeLoading && (
                      <p className="text-xs text-[#15221B] font-mono tabular-nums mt-1">
                        {(routeSummary.distanceMeters / 1000).toFixed(1)} km ·{' '}
                        {Math.max(1, Math.round(routeSummary.durationMillis / 60000))}{' '}
                        menit berkendara
                      </p>
                    )}
                  </div>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={() =>
                      onDispatchRide({
                        label: routeTarget.name,
                        lat: routeTarget.lat,
                        lng: routeTarget.lng,
                        suggestedService:
                          routeTarget.category === 'warung_makan'
                            ? 'payufood'
                            : 'payuride',
                      })
                    }
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-[#135E3A] hover:bg-[#0E4A2D] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Pesan Ojek
                  </motion.button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Scrollable List */}
          <div className="flex-1 overflow-y-auto divide-y divide-[#ECF1EA]">
            {loadingPlaces && combinedResults.length === 0 && (
              <div className="p-10 text-center text-sm text-[#526058] flex flex-col items-center gap-2.5">
                <Loader2 className="w-5 h-5 text-[#135E3A] animate-spin" />
                <span>Mencari lokasi aktif di Google Maps...</span>
              </div>
            )}

            {placesError && (
              <div className="p-6 text-sm text-amber-900 bg-amber-50/70">
                <p>{placesError}</p>
                <button
                  type="button"
                  onClick={handleSearchCurrentArea}
                  className="mt-2 text-xs font-semibold text-[#135E3A] hover:underline cursor-pointer"
                >
                  Coba Muat Ulang
                </button>
              </div>
            )}

            {!loadingPlaces && !placesError && combinedResults.length === 0 && (
              <div className="p-10 text-center">
                <p className="text-sm font-semibold text-[#15221B] mb-1">
                  Belum ada lokasi ditemukan di area ini
                </p>
                <p className="text-xs text-[#526058]">
                  Geser peta ke area desa atau kecamatan lain lalu tekan tombol &ldquo;Cari di Area Peta Ini&rdquo;.
                </p>
              </div>
            )}

            {combinedResults.map((item, idx) => {
              const selected = selectedPlace?.id === item.id;
              return (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22, delay: Math.min(idx * 0.03, 0.24) }}
                  onClick={() => setSelectedPlace(item)}
                  className={`p-4 sm:p-5 transition-colors cursor-pointer ${
                    selected ? 'bg-[#EEF6F0]/80' : 'hover:bg-[#F9FBF8]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-[#526058] mb-1">
                        {item.source === 'community_merchant'
                          ? 'Mitra PAYUIN Terdaftar'
                          : 'Google Maps'}
                        {item.rating != null && (
                          <>
                            {' · '}
                            <span className="font-mono tabular-nums text-[#A8611A] font-semibold">
                              ★ {item.rating.toFixed(1)}
                            </span>
                          </>
                        )}
                        {item.openHours && ` · ${item.openHours}`}
                      </p>
                      <h3 className="text-base font-semibold text-[#15221B] leading-snug">
                        {item.name}
                      </h3>
                      <p className="text-xs text-[#526058] mt-1 line-clamp-2 leading-relaxed">
                        {item.address}
                      </p>
                      {item.description && (
                        <p className="text-xs text-[#3A4740] mt-1.5 line-clamp-2">
                          {item.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 mt-3.5">
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedPlace(item);
                        setRouteTarget(item);
                      }}
                      className="px-3 py-1.5 text-xs font-semibold text-[#135E3A] bg-[#E6F2EB] hover:bg-[#D5EADDF0] rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      Rute Jalan
                    </motion.button>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDispatchRide({
                          label: item.name,
                          lat: item.lat,
                          lng: item.lng,
                          suggestedService:
                            item.category === 'warung_makan'
                              ? 'payufood'
                              : 'payuride',
                        });
                      }}
                      className="px-3 py-1.5 text-xs font-semibold text-[#15221B] bg-[#ECF1EA] hover:bg-[#DFE7DC] rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Bike className="w-3.5 h-3.5" />
                      Pesan Ojek / Antar
                    </motion.button>
                    {item.source === 'community_merchant' && item.merchantDocId && (
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          setReviewMerchant({
                            targetId: item.merchantDocId!,
                            targetName: item.name,
                          });
                        }}
                        className="px-3 py-1.5 text-xs font-semibold text-[#A8611A] bg-[#FEF6EB] hover:bg-[#FDEBD2] rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        Ulas Pelapak
                      </motion.button>
                    )}
                    {item.googleMapsURI && (
                      <a
                        href={item.googleMapsURI}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-[#526058] hover:text-[#135E3A]"
                      >
                        Buka Maps
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* Interactive Google Map Canvas (Explicit height required) */}
        <div className="lg:col-span-7 bg-white border border-[#DCE4D9] rounded-2xl overflow-hidden h-[500px] lg:h-[640px] relative shadow-[0_6px_22px_rgba(21,34,27,0.06)]">
          <GoogleMap
            defaultCenter={DEFAULT_MAP_CENTER}
            defaultZoom={13}
            mapId="DEMO_MAP_ID"
            gestureHandling="greedy"
            streetViewControl={false}
            mapTypeControl={false}
            fullscreenControl={true}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            className="w-full h-full"
          >
            <MapSearchController
              center={searchCenter}
              category={activeCategory}
              searchTrigger={searchTrigger}
              onResults={setGooglePlaces}
              onLoading={setLoadingPlaces}
              onError={setPlacesError}
              onBoundsCenterChange={setViewportCenter}
            />

            {/* Draggable User / Origin Pin */}
            <AdvancedMarker
              position={routeOrigin}
              draggable={true}
              onDragEnd={handleOriginDragEnd}
              title="Geser pin ini untuk memindahkan titik lokasi Anda"
              zIndex={35}
            >
              <div className="cursor-grab active:cursor-grabbing flex flex-col items-center">
                <div className="w-9 h-9 rounded-full bg-[#15221B] text-white border-2 border-white shadow-md flex items-center justify-center">
                  <MapPin className="w-4 h-4" />
                </div>
              </div>
            </AdvancedMarker>

            {/* Found Places & Community Merchants */}
            {combinedResults.map((item) => (
              <PlaceMarker
                key={item.id}
                item={item}
                isSelected={selectedPlace?.id === item.id}
                onSelect={setSelectedPlace}
                onClose={() => setSelectedPlace(null)}
                onRouteTo={(target) => setRouteTarget(target)}
                onDispatchRide={onDispatchRide}
              />
            ))}

            {/* Active Route via Routes API */}
            <RouteOverlay
              origin={routeTarget ? routeOrigin : null}
              destination={
                routeTarget ? { lat: routeTarget.lat, lng: routeTarget.lng } : null
              }
              travelMode="DRIVING"
              strokeColor="#135E3A"
              onRouteSummary={setRouteSummary}
              onRouteError={setRouteError}
              onLoadingChange={setRouteLoading}
            />
          </GoogleMap>
        </div>
      </div>
      <ReviewModal
        target={
          reviewMerchant
            ? {
                targetType: 'merchant',
                targetId: reviewMerchant.targetId,
                targetName: reviewMerchant.targetName,
              }
            : null
        }
        onClose={() => setReviewMerchant(null)}
        reviews={reviews}
        user={user}
        isSuperAdmin={isSuperAdmin}
        onRequireSignIn={onRequireSignIn}
        onReviewChanged={onReviewChanged}
      />
    </section>
  );
};
