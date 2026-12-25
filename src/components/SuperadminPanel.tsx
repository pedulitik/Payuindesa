import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bike,
  CheckCircle2,
  Loader2,
  MessageSquare,
  RefreshCw,
  Shield,
  ShieldCheck,
  Star,
  Store,
  Trash2,
  Truck,
  UserPlus,
  Users,
} from 'lucide-react';
import { MERCHANT_CATEGORY_META, SERVICE_TYPE_META } from '../data/catalog';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  BLUEPRINT_LIMITS,
  BOOTSTRAPPED_SUPERADMIN_EMAIL,
  computeRatingSummary,
  formatRupiah,
  sanitizeString,
  type AdminRecord,
  type DriverRecord,
  type MerchantRecord,
  type OrderRecord,
  type OrderStatus,
  type ReviewRecord,
  type UserProfileRecord,
} from '../types/payuin';

interface SuperadminPanelProps {
  user: User | null;
  isSuperAdmin: boolean;
  onRequireSignIn: () => void;
  onGlobalDataChanged: () => void;
}

type AdminTab = 'merchants' | 'drivers' | 'orders' | 'reviews';

const ADMIN_TABS: {
  id: AdminTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'merchants', label: 'Pelapak & UMKM', icon: Store },
  { id: 'drivers', label: 'Mitra Driver', icon: Bike },
  { id: 'orders', label: 'Semua Pesanan', icon: Truck },
  { id: 'reviews', label: 'Ulasan & Admin', icon: MessageSquare },
];

export const SuperadminPanel: React.FC<SuperadminPanelProps> = ({
  user,
  isSuperAdmin,
  onRequireSignIn,
  onGlobalDataChanged,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('merchants');
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [allMerchants, setAllMerchants] = useState<MerchantRecord[]>([]);
  const [allDrivers, setAllDrivers] = useState<DriverRecord[]>([]);
  const [allOrders, setAllOrders] = useState<OrderRecord[]>([]);
  const [allReviews, setAllReviews] = useState<ReviewRecord[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfileRecord[]>([]);
  const [allAdmins, setAllAdmins] = useState<AdminRecord[]>([]);

  // Add new Superadmin form
  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [adminFeedback, setAdminFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const loadAdminOverview = useCallback(async () => {
    if (!isSuperAdmin) return;
    setLoading(true);
    try {
      const [mSnap, dSnap, oSnap, rSnap, uSnap, aSnap] = await Promise.all([
        getDocs(query(collection(db, 'merchants'), limit(100))),
        getDocs(query(collection(db, 'drivers'), limit(100))),
        getDocs(query(collection(db, 'orders'), limit(100))),
        getDocs(
          query(
            collection(db, 'reviews'),
            where('targetType', 'in', ['merchant', 'driver']),
            limit(100)
          )
        ),
        getDocs(query(collection(db, 'users'), limit(100))),
        getDocs(query(collection(db, 'admins'), limit(50))),
      ]);

      setAllMerchants(
        mSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<MerchantRecord, 'id'>),
        }))
      );
      setAllDrivers(
        dSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<DriverRecord, 'id'>),
        }))
      );
      const ordersList = oSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<OrderRecord, 'id'>),
      }));
      ordersList.sort((a, b) => b.id.localeCompare(a.id));
      setAllOrders(ordersList);

      const reviewsList = rSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ReviewRecord, 'id'>),
      }));
      reviewsList.sort((a, b) => b.id.localeCompare(a.id));
      setAllReviews(reviewsList);

      setAllUsers(
        uSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<UserProfileRecord, 'id'>),
        }))
      );
      setAllAdmins(
        aSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AdminRecord, 'id'>),
        }))
      );
    } catch (err) {
      console.error('Superadmin overview fetch failed:', err);
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    void loadAdminOverview();
  }, [loadAdminOverview]);

  const avgPlatformRating = useMemo(() => {
    if (allReviews.length === 0) return 0;
    const sum = allReviews.reduce((acc, r) => acc + r.rating, 0);
    return Number((sum / allReviews.length).toFixed(1));
  }, [allReviews]);

  const handleToggleMerchantActive = async (m: MerchantRecord) => {
    setBusyId(m.id);
    try {
      await updateDoc(doc(db, 'merchants', m.id), {
        isActive: !m.isActive,
        updatedAt: serverTimestamp(),
      });
      await loadAdminOverview();
      onGlobalDataChanged();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `merchants/${m.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteMerchant = async (id: string) => {
    setBusyId(id);
    try {
      await deleteDoc(doc(db, 'merchants', id));
      await loadAdminOverview();
      onGlobalDataChanged();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `merchants/${id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleDriverVerify = async (d: DriverRecord) => {
    setBusyId(d.id);
    try {
      await updateDoc(doc(db, 'drivers', d.id), {
        isVerified: !d.isVerified,
        updatedAt: serverTimestamp(),
      });
      await loadAdminOverview();
      onGlobalDataChanged();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `drivers/${d.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleDriverOnline = async (d: DriverRecord) => {
    setBusyId(`online-${d.id}`);
    try {
      await updateDoc(doc(db, 'drivers', d.id), {
        isOnline: !d.isOnline,
        updatedAt: serverTimestamp(),
      });
      await loadAdminOverview();
      onGlobalDataChanged();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `drivers/${d.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleAdminOrderStatus = async (
    orderId: string,
    nextStatus: OrderStatus
  ) => {
    setBusyId(orderId);
    try {
      await updateDoc(doc(db, 'orders', orderId), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      await loadAdminOverview();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    setBusyId(reviewId);
    try {
      await deleteDoc(doc(db, 'reviews', reviewId));
      await loadAdminOverview();
      onGlobalDataChanged();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `reviews/${reviewId}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleAddSuperAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminFeedback(null);

    const cleanUid = sanitizeString(newAdminUid, 128);
    const cleanEmail = sanitizeString(newAdminEmail, BLUEPRINT_LIMITS.emailMax);
    const cleanName = sanitizeString(
      newAdminName,
      BLUEPRINT_LIMITS.displayNameMax
    );

    if (
      !BLUEPRINT_LIMITS.idPattern.test(cleanUid) ||
      cleanEmail.length < 5 ||
      cleanName.length < 2
    ) {
      setAdminFeedback({
        type: 'error',
        text: 'Masukkan UID valid, alamat email, dan nama pengelola.',
      });
      return;
    }

    setBusyId('add-admin');
    try {
      await setDoc(doc(db, 'admins', cleanUid), {
        uid: cleanUid,
        email: cleanEmail,
        displayName: cleanName,
        role: 'superadmin',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setNewAdminUid('');
      setNewAdminEmail('');
      setNewAdminName('');
      setAdminFeedback({
        type: 'success',
        text: `Pengelola "${cleanName}" berhasil ditambahkan ke tim Superadmin PAYUIN.`,
      });
      await loadAdminOverview();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.CREATE, `admins/${cleanUid}`);
      } catch {
        setAdminFeedback({
          type: 'error',
          text: 'Gagal menambahkan Superadmin baru.',
        });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveSuperAdmin = async (adminId: string) => {
    setBusyId(adminId);
    try {
      await deleteDoc(doc(db, 'admins', adminId));
      await loadAdminOverview();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `admins/${adminId}`);
    } finally {
      setBusyId(null);
    }
  };

  const q = searchQuery.trim().toLowerCase();
  const filteredMerchants = useMemo(
    () =>
      allMerchants.filter(
        (m) =>
          !q ||
          m.businessName.toLowerCase().includes(q) ||
          m.villageArea.toLowerCase().includes(q)
      ),
    [allMerchants, q]
  );
  const filteredDrivers = useMemo(
    () =>
      allDrivers.filter(
        (d) =>
          !q ||
          d.fullName.toLowerCase().includes(q) ||
          d.plateNumber.toLowerCase().includes(q) ||
          d.villageArea.toLowerCase().includes(q)
      ),
    [allDrivers, q]
  );

  if (!user || !isSuperAdmin) {
    return (
      <div className="bg-white border border-[#DCE4D9] rounded-2xl p-10 text-center space-y-4 shadow-[0_4px_16px_rgba(21,34,27,0.04)]">
        <div className="w-12 h-12 rounded-2xl bg-[#EEF4EC] text-[#135E3A] flex items-center justify-center mx-auto">
          <Shield className="w-6 h-6" />
        </div>
        <h2 className="text-xl font-bold text-[#15221B]">
          Akses Khusus Superadmin Pengelola PAYUIN
        </h2>
        <p className="text-sm text-[#526058] max-w-lg mx-auto leading-relaxed">
          Panel ini digunakan pengelola PAYUIN untuk memverifikasi Mitra Driver, mengelola lapak UMKM, memantau seluruh transaksi desa, serta memoderasi rating dan komentar.
        </p>
        <p className="text-xs text-[#6A7870] font-mono">
          {user
            ? `Masuk sebagai ${user.email || user.uid} (bukan role Superadmin)`
            : `Masuk dengan akun pengelola (${BOOTSTRAPPED_SUPERADMIN_EMAIL})`}
        </p>
        {!user && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={onRequireSignIn}
            className="h-11 px-6 text-sm font-semibold text-white bg-[#135E3A] hover:bg-[#0E4A2D] rounded-xl transition-colors cursor-pointer"
          >
            Masuk Akun Pengelola
          </motion.button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Executive KPI Overview Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#DCE4D9] rounded-2xl p-5">
          <p className="text-xs text-[#526058]">Total Mitra Pelapak</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#15221B] mt-1">
            {allMerchants.length}
          </p>
          <p className="text-xs text-[#135E3A] mt-0.5 font-mono tabular-nums">
            {allMerchants.filter((m) => m.isActive).length} aktif di peta
          </p>
        </div>

        <div className="bg-white border border-[#DCE4D9] rounded-2xl p-5">
          <p className="text-xs text-[#526058]">Total Mitra Driver</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#15221B] mt-1">
            {allDrivers.length}
          </p>
          <p className="text-xs text-[#135E3A] mt-0.5 font-mono tabular-nums">
            {allDrivers.filter((d) => d.isVerified).length} terverifikasi ·{' '}
            {allDrivers.filter((d) => d.isOnline).length} online
          </p>
        </div>

        <div className="bg-white border border-[#DCE4D9] rounded-2xl p-5">
          <p className="text-xs text-[#526058]">Total Transaksi Desa</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#15221B] mt-1">
            {allOrders.length}
          </p>
          <p className="text-xs text-[#526058] mt-0.5 font-mono tabular-nums">
            {allOrders.filter((o) => o.status === 'selesai').length} selesai ·{' '}
            {allUsers.length} pengguna
          </p>
        </div>

        <div className="bg-white border border-[#DCE4D9] rounded-2xl p-5">
          <p className="text-xs text-[#526058]">Rating Rata-rata Platform</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#A8611A] mt-1 flex items-center gap-1.5">
            <Star className="w-5 h-5 fill-[#D97706] text-[#D97706]" />
            {allReviews.length > 0 ? avgPlatformRating.toFixed(1) : '—'}
          </p>
          <p className="text-xs text-[#526058] mt-0.5 font-mono tabular-nums">
            {allReviews.length} ulasan masuk
          </p>
        </div>
      </div>

      {/* Sub-navigation + Refresh & Search */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#DCE4D9]">
        <div className="inline-flex flex-wrap items-center gap-1 p-1.5 bg-[#ECF1EA] rounded-xl">
          {ADMIN_TABS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`relative px-3.5 py-2 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'text-[#135E3A]'
                    : 'text-[#526058] hover:text-[#15221B]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="superadmin-tab-active"
                    transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                    className="absolute inset-0 bg-white rounded-lg shadow-sm"
                  />
                )}
                <Icon className="w-3.5 h-3.5 relative z-10" />
                <span className="relative z-10">{label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto">
          {(activeTab === 'merchants' || activeTab === 'drivers') && (
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter nama atau desa..."
              className="h-9 px-3 text-xs bg-white border border-[#D4DFD1] rounded-xl text-[#15221B] placeholder:text-[#7D8B83] focus:outline-none focus:border-[#135E3A] flex-1 sm:w-52"
            />
          )}
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            disabled={loading}
            onClick={() => void loadAdminOverview()}
            className="h-9 px-3.5 text-xs font-semibold text-[#15221B] bg-white border border-[#D4DFD1] hover:border-[#135E3A] rounded-xl inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Muat Ulang
          </motion.button>
        </div>
      </div>

      {/* Tab 1: Merchants Management */}
      {activeTab === 'merchants' && (
        <div className="bg-white border border-[#DCE4D9] rounded-2xl overflow-hidden shadow-[0_4px_16px_rgba(21,34,27,0.04)]">
          {filteredMerchants.length === 0 ? (
            <p className="p-8 text-center text-sm text-[#6A7870]">
              Belum ada data lapak UMKM / bengkel yang cocok.
            </p>
          ) : (
            <div className="divide-y divide-[#ECF1EA]">
              {filteredMerchants.map((m) => {
                const rating = computeRatingSummary(allReviews, 'merchant', m.id);
                const busy = busyId === m.id;
                return (
                  <div
                    key={m.id}
                    className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#FAFCF9]"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#15221B] truncate">
                        {m.businessName}
                      </p>
                      <p className="text-xs text-[#526058] mt-0.5">
                        {MERCHANT_CATEGORY_META[m.category].label} · {m.villageArea} ·{' '}
                        <span className={m.isActive ? 'text-[#135E3A] font-semibold' : 'text-red-700 font-semibold'}>
                          {m.isActive ? 'Aktif' : 'Nonaktif'}
                        </span>
                        {rating.count > 0 && (
                          <>
                            {' · '}
                            <span className="font-mono tabular-nums text-[#A8611A] font-semibold">
                              ★ {rating.average.toFixed(1)} ({rating.count})
                            </span>
                          </>
                        )}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleToggleMerchantActive(m)}
                        className="h-9 px-3.5 text-xs font-semibold text-[#15221B] bg-[#ECF1EA] hover:bg-[#DCE4D9] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        {m.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDeleteMerchant(m.id)}
                        aria-label={`Hapus ${m.businessName}`}
                        className="p-2 text-[#6A7870] hover:text-red-700 hover:bg-red-50 rounded-xl cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Drivers Verification & Management */}
      {activeTab === 'drivers' && (
        <div className="bg-white border border-[#DCE4D9] rounded-2xl overflow-hidden shadow-[0_4px_16px_rgba(21,34,27,0.04)]">
          {filteredDrivers.length === 0 ? (
            <p className="p-8 text-center text-sm text-[#6A7870]">
              Belum ada Mitra Driver yang terdaftar.
            </p>
          ) : (
            <div className="divide-y divide-[#ECF1EA]">
              {filteredDrivers.map((d) => {
                const rating = computeRatingSummary(allReviews, 'driver', d.id);
                const busyVerify = busyId === d.id;
                const busyOnline = busyId === `online-${d.id}`;
                return (
                  <div
                    key={d.id}
                    className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#FAFCF9]"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#15221B] flex items-center gap-2">
                        <span>{d.fullName}</span>
                        {d.isVerified && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#135E3A]">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Terverifikasi
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-[#526058] mt-0.5">
                        {d.vehicleType === 'mobil' ? 'Mobil' : 'Motor'} · {d.vehicleModel} ·{' '}
                        <span className="font-mono font-semibold text-[#15221B]">
                          {d.plateNumber}
                        </span>{' '}
                        · {d.villageArea}
                        {rating.count > 0 && (
                          <>
                            {' · '}
                            <span className="font-mono tabular-nums text-[#A8611A] font-semibold">
                              ★ {rating.average.toFixed(1)} ({rating.count})
                            </span>
                          </>
                        )}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyVerify}
                        onClick={() => void handleToggleDriverVerify(d)}
                        className={`h-9 px-3.5 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                          d.isVerified
                            ? 'bg-[#ECF1EA] text-[#15221B] hover:bg-[#DCE4D9]'
                            : 'bg-[#135E3A] text-white hover:bg-[#0E4A2D]'
                        }`}
                      >
                        {d.isVerified ? 'Cabut Verifikasi' : 'Verifikasi Driver'}
                      </button>
                      <button
                        type="button"
                        disabled={busyOnline}
                        onClick={() => void handleToggleDriverOnline(d)}
                        className="h-9 px-3 text-xs font-semibold text-[#526058] border border-[#D4DFD1] hover:border-[#135E3A] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        {d.isOnline ? 'Set Offline' : 'Set Online'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: All Orders Oversight */}
      {activeTab === 'orders' && (
        <div className="bg-white border border-[#DCE4D9] rounded-2xl overflow-hidden shadow-[0_4px_16px_rgba(21,34,27,0.04)]">
          {allOrders.length === 0 ? (
            <p className="p-8 text-center text-sm text-[#6A7870]">
              Belum ada pesanan masuk di platform PAYUIN.
            </p>
          ) : (
            <div className="divide-y divide-[#ECF1EA]">
              {allOrders.map((order) => {
                const meta = SERVICE_TYPE_META[order.serviceType];
                const busy = busyId === order.id;
                return (
                  <div
                    key={order.id}
                    className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#FAFCF9]"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-mono tabular-nums text-[#526058]">
                        #{order.id.slice(-6).toUpperCase()} · {meta.label} · {order.paymentMethod} ·{' '}
                        {formatRupiah(order.totalAmount)}
                      </p>
                      <p className="text-sm font-bold text-[#15221B] mt-0.5">
                        {order.customerName} — {order.itemsSummary}
                      </p>
                      <p className="text-xs text-[#526058] mt-0.5">
                        {order.pickupLabel} → {order.destinationLabel}
                        {order.driverName ? ` · Driver: ${order.driverName}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <label htmlFor={`adm-st-${order.id}`} className="sr-only">
                        Ubah status pesanan
                      </label>
                      <select
                        id={`adm-st-${order.id}`}
                        disabled={busy}
                        value={order.status}
                        onChange={(e) =>
                          void handleAdminOrderStatus(
                            order.id,
                            e.target.value as OrderStatus
                          )
                        }
                        className="h-9 px-3 text-xs font-semibold bg-white border border-[#D4DFD1] rounded-xl text-[#15221B] focus:outline-none focus:border-[#135E3A]"
                      >
                        <option value="menunggu">Menunggu</option>
                        <option value="diproses">Diproses</option>
                        <option value="diantar">Diantar</option>
                        <option value="selesai">Selesai</option>
                        <option value="dibatalkan">Dibatalkan</option>
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Reviews Moderation + Superadmin Team Management */}
      {activeTab === 'reviews' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Reviews Moderation */}
          <div className="lg:col-span-7 bg-white border border-[#DCE4D9] rounded-2xl p-6 space-y-4 shadow-[0_4px_16px_rgba(21,34,27,0.04)]">
            <div className="pb-3 border-b border-[#ECF1EA]">
              <h3 className="text-base font-bold text-[#15221B]">
                Moderasi Rating &amp; Komentar ({allReviews.length})
              </h3>
              <p className="text-xs text-[#526058] mt-0.5">
                Pantau seluruh ulasan warga untuk pelapak maupun driver desa.
              </p>
            </div>

            {allReviews.length === 0 ? (
              <p className="text-xs text-[#6A7870] py-6 text-center">
                Belum ada ulasan yang dikirim pengguna.
              </p>
            ) : (
              <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
                {allReviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="p-4 bg-[#F6F8F4] border border-[#E2E9DF] rounded-xl flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-xs text-[#526058]">
                        {rev.targetType === 'driver' ? 'Driver' : 'Pelapak'} ·{' '}
                        <span className="font-semibold text-[#15221B]">
                          {rev.targetName}
                        </span>{' '}
                        ·{' '}
                        <span className="font-mono tabular-nums font-semibold text-[#A8611A]">
                          ★ {rev.rating}.0
                        </span>
                      </p>
                      <p className="text-xs text-[#3A4740] leading-relaxed">
                        &ldquo;{rev.comment}&rdquo;
                      </p>
                      <p className="text-[11px] text-[#6A7870]">
                        Oleh {rev.authorName}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyId === rev.id}
                      onClick={() => void handleDeleteReview(rev.id)}
                      aria-label="Hapus ulasan"
                      className="p-2 text-[#6A7870] hover:text-red-700 hover:bg-red-50 rounded-xl cursor-pointer shrink-0"
                    >
                      {busyId === rev.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Superadmin Team & Registered Users */}
          <div className="lg:col-span-5 space-y-6">
            <form
              onSubmit={handleAddSuperAdmin}
              className="bg-white border border-[#DCE4D9] rounded-2xl p-6 space-y-4 shadow-[0_4px_16px_rgba(21,34,27,0.04)]"
            >
              <div className="pb-3 border-b border-[#ECF1EA]">
                <h3 className="text-base font-bold text-[#15221B] flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-[#135E3A]" />
                  Tim Superadmin Pengelola
                </h3>
                <p className="text-xs text-[#526058] mt-0.5">
                  Akun utama: <span className="font-mono">{BOOTSTRAPPED_SUPERADMIN_EMAIL}</span>
                </p>
              </div>

              <div className="space-y-3">
                <input
                  type="text"
                  required
                  value={newAdminUid}
                  onChange={(e) => setNewAdminUid(e.target.value)}
                  placeholder="Firebase UID pengguna..."
                  className="w-full h-10 px-3 text-xs font-mono bg-white border border-[#D4DFD1] rounded-xl focus:outline-none focus:border-[#135E3A]"
                />
                <input
                  type="email"
                  required
                  value={newAdminEmail}
                  onChange={(e) => setNewAdminEmail(e.target.value)}
                  placeholder="Email pengelola..."
                  className="w-full h-10 px-3 text-xs bg-white border border-[#D4DFD1] rounded-xl focus:outline-none focus:border-[#135E3A]"
                />
                <input
                  type="text"
                  required
                  value={newAdminName}
                  onChange={(e) => setNewAdminName(e.target.value)}
                  placeholder="Nama pengelola..."
                  className="w-full h-10 px-3 text-xs bg-white border border-[#D4DFD1] rounded-xl focus:outline-none focus:border-[#135E3A]"
                />
              </div>

              <AnimatePresence>
                {adminFeedback && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
                      adminFeedback.type === 'success'
                        ? 'bg-[#E6F2EB] text-[#104E30] border border-[#C1E0CE]'
                        : 'bg-red-50 text-red-800 border border-red-200'
                    }`}
                  >
                    {adminFeedback.type === 'success' && (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    )}
                    <span>{adminFeedback.text}</span>
                  </motion.div>
                )}
              </AnimatePresence>

              <button
                type="submit"
                disabled={busyId === 'add-admin'}
                className="w-full h-10 text-xs font-semibold text-white bg-[#135E3A] hover:bg-[#0E4A2D] rounded-xl inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
              >
                {busyId === 'add-admin' && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                Tambah Superadmin
              </button>

              {allAdmins.length > 0 && (
                <div className="pt-3 border-t border-[#ECF1EA] space-y-2">
                  {allAdmins.map((adm) => (
                    <div
                      key={adm.id}
                      className="flex items-center justify-between gap-2 text-xs py-1.5"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#15221B] truncate">
                          {adm.displayName}
                        </p>
                        <p className="text-[11px] font-mono text-[#6A7870] truncate">
                          {adm.email}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleRemoveSuperAdmin(adm.id)}
                        aria-label={`Hapus admin ${adm.displayName}`}
                        className="p-1.5 text-[#6A7870] hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </form>

            {/* Quick Users Directory (to copy UIDs easily) */}
            <div className="bg-white border border-[#DCE4D9] rounded-2xl p-6 space-y-3 shadow-[0_4px_16px_rgba(21,34,27,0.04)]">
              <h3 className="text-sm font-bold text-[#15221B] flex items-center gap-2">
                <Users className="w-4 h-4 text-[#135E3A]" />
                Warga Terdaftar ({allUsers.length})
              </h3>
              <div className="divide-y divide-[#ECF1EA] max-h-48 overflow-y-auto">
                {allUsers.map((u) => (
                  <div
                    key={u.id}
                    className="py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="font-medium text-[#15221B] truncate">
                      {u.displayName}
                    </span>
                    <button
                      type="button"
                      onClick={() => setNewAdminUid(u.uid)}
                      className="text-[11px] font-mono text-[#135E3A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Pakai UID
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
