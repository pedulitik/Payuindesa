import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { Check, LogOut, ShoppingBag, UserCheck } from 'lucide-react';
import { CartDrawer } from './components/CartDrawer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { MarketplaceView } from './components/MarketplaceView';
import { OrdersView } from './components/OrdersView';
import { PartnerWorkspace } from './components/PartnerWorkspace';
import { RideFoodService } from './components/RideFoodService';
import { RuralMapFinder } from './components/RuralMapFinder';
import { RiceTerraceDivider } from './components/VillageArt';
import { SHOWCASE_PRODUCTS } from './data/catalog';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutUser,
} from './lib/firebase';
import {
  BLUEPRINT_LIMITS,
  BOOTSTRAPPED_SUPERADMIN_EMAIL,
  sanitizeString,
  type AppSection,
  type CartItem,
  type DispatchDestination,
  type DriverRecord,
  type MerchantRecord,
  type OrderRecord,
  type PortalRoleTab,
  type ProductRecord,
  type ReviewRecord,
} from './types/payuin';

const GOOGLE_MAPS_API_KEY =
  (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string) || '';

const NAV_ITEMS: { id: AppSection; label: string }[] = [
  { id: 'pasar', label: 'Pasar Desa' },
  { id: 'peta', label: 'Peta Lacak' },
  { id: 'ojek', label: 'Ojek & Food' },
  { id: 'lapak', label: 'Mitra & Panel' },
  { id: 'pesanan', label: 'Pesanan' },
];

function PayuinAppShell() {
  const [activeSection, setActiveSection] = useState<AppSection>('pasar');
  const [partnerRoleTab, setPartnerRoleTab] = useState<PortalRoleTab>('pelapak');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  const [merchants, setMerchants] = useState<MerchantRecord[]>([]);
  const [firestoreProducts, setFirestoreProducts] = useState<ProductRecord[]>(
    []
  );
  const [drivers, setDrivers] = useState<DriverRecord[]>([]);
  const [myDriverProfile, setMyDriverProfile] = useState<DriverRecord | null>(
    null
  );
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [cartToast, setCartToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [prefilledDestination, setPrefilledDestination] =
    useState<DispatchDestination | null>(null);

  // Listen for Google Maps Platform Demo Key quota events
  useEffect(() => {
    const onQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Auth readiness gate + private profile sync + Superadmin resolution
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);

      if (!currentUser || !currentUser.emailVerified) {
        setIsSuperAdmin(false);
        setMyDriverProfile(null);
        return;
      }

      const bootstrapped =
        currentUser.email?.toLowerCase() === BOOTSTRAPPED_SUPERADMIN_EMAIL;
      if (bootstrapped) {
        setIsSuperAdmin(true);
      } else {
        void getDoc(doc(db, 'admins', currentUser.uid))
          .then((snap) => setIsSuperAdmin(snap.exists()))
          .catch(() => setIsSuperAdmin(false));
      }

      const userRef = doc(db, 'users', currentUser.uid);
      void getDoc(userRef)
        .then((snap) => {
          if (!snap.exists()) {
            return setDoc(userRef, {
              uid: currentUser.uid,
              displayName: sanitizeString(
                currentUser.displayName ||
                  currentUser.email?.split('@')[0] ||
                  'Warga PAYUIN',
                BLUEPRINT_LIMITS.displayNameMax
              ),
              villageName: '',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        })
        .catch((err) => {
          console.error('Profile sync error:', err);
        });
    });
    return unsub;
  }, []);

  const uid = user?.uid ?? null;

  // Load public catalog: merchants, products, active drivers, own driver profile, and reviews
  const loadPublicCatalog = useCallback(async () => {
    try {
      const mSnap = await getDocs(
        query(
          collection(db, 'merchants'),
          where('isActive', '==', true),
          limit(50)
        )
      );
      setMerchants(
        mSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<MerchantRecord, 'id'>),
        }))
      );
    } catch (err) {
      console.error('Error loading merchants:', err);
    }

    try {
      const pSnap = await getDocs(
        query(
          collection(db, 'products'),
          where('isAvailable', '==', true),
          limit(50)
        )
      );
      setFirestoreProducts(
        pSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ProductRecord, 'id'>),
        }))
      );
    } catch (err) {
      console.error('Error loading products:', err);
    }

    try {
      const [onlineSnap, verifiedSnap] = await Promise.all([
        getDocs(
          query(
            collection(db, 'drivers'),
            where('isOnline', '==', true),
            limit(50)
          )
        ),
        getDocs(
          query(
            collection(db, 'drivers'),
            where('isVerified', '==', true),
            limit(50)
          )
        ),
      ]);
      const mergedDrivers = new Map<string, DriverRecord>();
      for (const snap of [onlineSnap, verifiedSnap]) {
        for (const d of snap.docs) {
          mergedDrivers.set(d.id, {
            id: d.id,
            ...(d.data() as Omit<DriverRecord, 'id'>),
          });
        }
      }
      setDrivers(Array.from(mergedDrivers.values()));
    } catch (err) {
      console.error('Error loading drivers:', err);
    }

    if (uid) {
      try {
        const myDrvSnap = await getDoc(doc(db, 'drivers', uid));
        if (myDrvSnap.exists()) {
          setMyDriverProfile({
            id: myDrvSnap.id,
            ...(myDrvSnap.data() as Omit<DriverRecord, 'id'>),
          });
        } else {
          setMyDriverProfile(null);
        }
      } catch (err) {
        console.error('Error loading my driver profile:', err);
      }
    } else {
      setMyDriverProfile(null);
    }

    try {
      const rSnap = await getDocs(
        query(
          collection(db, 'reviews'),
          where('targetType', 'in', ['merchant', 'driver']),
          limit(100)
        )
      );
      setReviews(
        rSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ReviewRecord, 'id'>),
        }))
      );
    } catch (err) {
      console.error('Error loading reviews:', err);
    }
  }, [uid]);

  useEffect(() => {
    if (!authReady) return;
    void loadPublicCatalog();
  }, [authReady, loadPublicCatalog]);

  // Live subscription to the authenticated user's own orders
  useEffect(() => {
    if (!authReady || !uid) {
      setOrders([]);
      setOrdersLoading(false);
      return;
    }

    setOrdersLoading(true);
    const ordersPath = 'orders';
    const q = query(
      collection(db, ordersPath),
      where('customerId', '==', uid),
      limit(50)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: OrderRecord[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<OrderRecord, 'id'>),
        }));
        list.sort((a, b) => b.id.localeCompare(a.id));
        setOrders(list);
        setOrdersLoading(false);
      },
      (error) => {
        setOrdersLoading(false);
        handleFirestoreError(error, OperationType.LIST, ordersPath);
      }
    );

    return unsubscribe;
  }, [authReady, uid]);

  const allProducts = useMemo(() => {
    return [...firestoreProducts, ...SHOWCASE_PRODUCTS];
  }, [firestoreProducts]);

  const foodProducts = useMemo(() => {
    return allProducts.filter(
      (p) => p.category === 'kuliner' || p.category === 'hasil_tani'
    );
  }, [allProducts]);

  const myMerchants = useMemo(() => {
    if (!uid) return [];
    return merchants.filter((m) => m.ownerId === uid);
  }, [merchants, uid]);

  const myProducts = useMemo(() => {
    if (!uid) return [];
    return firestoreProducts.filter((p) => p.ownerId === uid);
  }, [firestoreProducts, uid]);

  const totalCartItems = useMemo(
    () => cart.reduce((sum, entry) => sum + entry.quantity, 0),
    [cart]
  );

  const handleAddToCart = useCallback(
    (product: ProductRecord, quantity = 1) => {
      const safeQty = Math.max(1, Math.round(quantity));
      setCart((prev) => {
        const existing = prev.find((c) => c.product.id === product.id);
        if (existing) {
          return prev.map((c) =>
            c.product.id === product.id
              ? { ...c, quantity: c.quantity + safeQty }
              : c
          );
        }
        return [...prev, { product, quantity: safeQty }];
      });

      setCartToast(
        safeQty > 1
          ? `${safeQty}x ${product.name} masuk keranjang`
          : `${product.name} masuk keranjang`
      );
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setCartToast(null);
      }, 2800);
    },
    []
  );

  const handleUpdateQty = useCallback((productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) =>
          c.product.id === productId
            ? { ...c, quantity: c.quantity + delta }
            : c
        )
        .filter((c) => c.quantity > 0)
    );
  }, []);

  const handleRemoveItem = useCallback((productId: string) => {
    setCart((prev) => prev.filter((c) => c.product.id !== productId));
  }, []);

  const handleClearCart = useCallback(() => setCart([]), []);

  const handleSignIn = useCallback(async () => {
    try {
      await signInWithGoogle();
    } catch (err) {
      console.error('Google Sign-In canceled or failed:', err);
    }
  }, []);

  const handleDispatchRide = useCallback((dest: DispatchDestination) => {
    setPrefilledDestination(dest);
    setActiveSection('ojek');
  }, []);

  const handleNavigate = useCallback((section: AppSection) => {
    setActiveSection(section);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleOpenDriverPanel = useCallback(() => {
    setPartnerRoleTab('driver');
    handleNavigate('lapak');
  }, [handleNavigate]);

  return (
    <div className="min-h-screen flex flex-col village-canvas text-[#15221B]">
      {/* Demo Key Quota Banner (Sticky top z-50 when triggered) */}
      {quotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-[#F6F8F4]/90 backdrop-blur-md border-b border-[#DCE4D9]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => handleNavigate('pasar')}
            className="font-display text-xl font-bold tracking-tight text-[#15221B] hover:text-[#135E3A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            PAYUIN
          </button>

          {/* Zone 2: 5 Single-line Text Nav Links */}
          <nav
            aria-label="Navigasi utama PAYUIN"
            className="hidden md:flex items-center gap-7 text-sm font-semibold h-full"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  className={`relative h-full inline-flex items-center transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'text-[#135E3A]'
                      : 'text-[#526058] hover:text-[#15221B]'
                  }`}
                >
                  {item.label}
                  {active && (
                    <motion.span
                      layoutId="nav-active-underline"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#135E3A] rounded-full"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center shrink-0">
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => setCartOpen(true)}
              className="h-10 px-4 text-xs sm:text-sm font-semibold text-white bg-[#135E3A] hover:bg-[#0E4A2D] rounded-xl inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
            >
              <ShoppingBag className="w-4 h-4 shrink-0" />
              <span className="tabular-nums">
                Keranjang{totalCartItems > 0 ? ` (${totalCartItems})` : ''}
              </span>
            </motion.button>
          </div>
        </div>

        {/* Mobile Compact Horizontal Nav */}
        <nav
          aria-label="Navigasi seluler"
          className="md:hidden flex items-center gap-5 px-4 h-10 overflow-x-auto border-t border-[#E6ECE3] text-xs font-semibold"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`whitespace-nowrap shrink-0 py-1 cursor-pointer ${
                  active
                    ? 'text-[#135E3A] font-bold'
                    : 'text-[#526058] hover:text-[#15221B]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content Workspace with crisp view transitions */}
      <main className="flex-1">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeSection}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          >
            {activeSection === 'pasar' && (
              <MarketplaceView
                products={allProducts}
                cart={cart}
                reviews={reviews}
                user={user}
                isSuperAdmin={isSuperAdmin}
                onAddToCart={handleAddToCart}
                onNavigate={handleNavigate}
                onRequireSignIn={() => void handleSignIn()}
                onReviewChanged={() => void loadPublicCatalog()}
              />
            )}

            {activeSection === 'peta' && (
              <RuralMapFinder
                communityMerchants={merchants}
                reviews={reviews}
                user={user}
                isSuperAdmin={isSuperAdmin}
                onDispatchRide={handleDispatchRide}
                onRequireSignIn={() => void handleSignIn()}
                onReviewChanged={() => void loadPublicCatalog()}
              />
            )}

            {activeSection === 'ojek' && (
              <RideFoodService
                user={user}
                isSuperAdmin={isSuperAdmin}
                onRequireSignIn={() => void handleSignIn()}
                foodProducts={foodProducts}
                activeDrivers={drivers}
                reviews={reviews}
                prefilledDestination={prefilledDestination}
                onClearPrefilledDestination={() => setPrefilledDestination(null)}
                onOrderCreated={() => {}}
                onOpenDriverPanel={handleOpenDriverPanel}
                onReviewChanged={() => void loadPublicCatalog()}
              />
            )}

            {activeSection === 'lapak' && (
              <PartnerWorkspace
                activeRoleTab={partnerRoleTab}
                onChangeRoleTab={setPartnerRoleTab}
                user={user}
                isSuperAdmin={isSuperAdmin}
                myMerchants={myMerchants}
                myProducts={myProducts}
                myDriverProfile={myDriverProfile}
                reviews={reviews}
                onRequireSignIn={() => void handleSignIn()}
                onDataChanged={() => void loadPublicCatalog()}
              />
            )}

            {activeSection === 'pesanan' && (
              <OrdersView
                user={user}
                orders={orders}
                reviews={reviews}
                isSuperAdmin={isSuperAdmin}
                loading={ordersLoading}
                onRequireSignIn={() => void handleSignIn()}
                onReviewChanged={() => void loadPublicCatalog()}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Quiet Footer with Village Hairline Accent, Account Action & Google Maps Terms Disclosure */}
      <footer className="bg-white/95 mt-14 border-t border-[#DCE4D9]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-8">
          <RiceTerraceDivider className="mb-6 opacity-60" />
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-1.5">
              <p className="font-display text-base font-bold text-[#15221B]">
                PAYUIN — Marketplace &amp; Layanan Pedesaan
              </p>
              <p className="text-xs text-[#526058] max-w-xl leading-relaxed">
                Aplikasi ini mengintegrasikan fitur peta dan rute Google Maps Platform serta tunduk pada{' '}
                <a
                  href="https://maps.google.com/help/terms_maps/?utm_campaign=gmp_mcp_codeassist_v1_aistudio"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline hover:text-[#135E3A]"
                >
                  Ketentuan Pengguna Akhir Google Maps
                </a>
                .
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              {user ? (
                <>
                  <span className="inline-flex items-center gap-1.5 text-[#3A4740] font-semibold">
                    <UserCheck className="w-4 h-4 text-[#135E3A]" />
                    {user.displayName || user.email}
                    {isSuperAdmin ? ' · Superadmin' : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => void signOutUser()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold text-[#526058] hover:text-[#15221B] border border-[#D4DFD1] rounded-xl transition-colors cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Keluar
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleSignIn()}
                  className="px-4 py-2 font-semibold text-[#15221B] border border-[#D4DFD1] hover:border-[#135E3A] hover:text-[#135E3A] rounded-xl transition-colors cursor-pointer"
                >
                  Masuk Akun Google
                </button>
              )}
            </div>
          </div>
        </div>
      </footer>

      {/* Subtle Add-to-Cart Feedback Toast */}
      <AnimatePresence>
        {cartToast && !cartOpen && (
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.22 }}
            className="fixed bottom-5 right-5 z-40 max-w-sm bg-[#15221B] text-white px-4 py-3 rounded-xl shadow-[0_14px_30px_rgba(21,34,27,0.28)] border border-white/10 flex items-center gap-3 text-xs"
          >
            <span className="w-6 h-6 rounded-full bg-[#135E3A] text-[#C8E9D5] flex items-center justify-center shrink-0">
              <Check className="w-3.5 h-3.5" />
            </span>
            <span className="font-medium truncate">{cartToast}</span>
            <button
              type="button"
              onClick={() => {
                setCartToast(null);
                setCartOpen(true);
              }}
              className="ml-auto font-semibold text-[#9CE3BC] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              Lihat
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Cart & Checkout Drawer */}
      <CartDrawer
        isOpen={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        user={user}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onClearCart={handleClearCart}
        onRequireSignIn={() => void handleSignIn()}
        onOrderSuccess={() => {
          setCartOpen(false);
          handleNavigate('pesanan');
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary>
        <APIProvider
          apiKey={GOOGLE_MAPS_API_KEY}
          language="id"
          region="ID"
          libraries={['places', 'marker', 'routes']}
        >
          <PayuinAppShell />
        </APIProvider>
      </ErrorBoundary>
    </MotionConfig>
  );
}
