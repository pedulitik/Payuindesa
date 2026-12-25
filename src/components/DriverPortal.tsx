import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  collection,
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
  Bike,
  Car,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  Power,
  ShieldCheck,
  Star,
  Truck,
} from 'lucide-react';
import { SERVICE_TYPE_META } from '../data/catalog';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  BLUEPRINT_LIMITS,
  computeRatingSummary,
  formatRupiah,
  sanitizeString,
  type DriverRecord,
  type OrderRecord,
  type OrderStatus,
  type ReviewRecord,
  type VehicleType,
} from '../types/payuin';
import {
  GroboganRegionSelector,
  type ResolvedGroboganLocation,
} from './GroboganRegionSelector';
import { RiceTerraceDivider } from './VillageArt';

interface DriverPortalProps {
  user: User | null;
  myDriverProfile: DriverRecord | null;
  reviews: ReviewRecord[];
  onRequireSignIn: () => void;
  onDriverChanged: () => void;
}

export const DriverPortal: React.FC<DriverPortalProps> = ({
  user,
  myDriverProfile,
  reviews,
  onRequireSignIn,
  onDriverChanged,
}) => {
  // Registration / edit form
  const [fullName, setFullName] = useState(
    myDriverProfile?.fullName || user?.displayName || ''
  );
  const [vehicleType, setVehicleType] = useState<VehicleType>(
    myDriverProfile?.vehicleType || 'motor'
  );
  const [vehicleModel, setVehicleModel] = useState(
    myDriverProfile?.vehicleModel || ''
  );
  const [plateNumber, setPlateNumber] = useState(
    myDriverProfile?.plateNumber || ''
  );
  const [selectedKecamatan, setSelectedKecamatan] = useState('');
  const [selectedDesa, setSelectedDesa] = useState('');
  const [villageArea, setVillageArea] = useState(
    myDriverProfile?.villageArea || ''
  );
  const [whatsapp, setWhatsapp] = useState(myDriverProfile?.whatsapp || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [togglingOnline, setTogglingOnline] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Orders for registered driver
  const [openOrders, setOpenOrders] = useState<OrderRecord[]>([]);
  const [assignedOrders, setAssignedOrders] = useState<OrderRecord[]>([]);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  useEffect(() => {
    if (!myDriverProfile) return;
    setFullName(myDriverProfile.fullName);
    setVehicleType(myDriverProfile.vehicleType);
    setVehicleModel(myDriverProfile.vehicleModel);
    setPlateNumber(myDriverProfile.plateNumber);
    setVillageArea(myDriverProfile.villageArea);
    setWhatsapp(myDriverProfile.whatsapp);
  }, [myDriverProfile]);

  const uid = user?.uid ?? null;
  const isRegistered = Boolean(myDriverProfile && uid);

  // Live subscription to unassigned 'menunggu' orders and orders assigned to this driver
  useEffect(() => {
    if (!isRegistered || !uid) {
      setOpenOrders([]);
      setAssignedOrders([]);
      return;
    }

    const openQuery = query(
      collection(db, 'orders'),
      where('status', '==', 'menunggu'),
      limit(40)
    );
    const unsubOpen = onSnapshot(
      openQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<OrderRecord, 'id'>) }))
          .filter((o) => !o.driverId);
        list.sort((a, b) => b.id.localeCompare(a.id));
        setOpenOrders(list);
      },
      (err) => {
        console.error('Driver open orders listener error:', err);
      }
    );

    const mineQuery = query(
      collection(db, 'orders'),
      where('driverId', '==', uid),
      limit(50)
    );
    const unsubMine = onSnapshot(
      mineQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<OrderRecord, 'id'>),
        }));
        list.sort((a, b) => b.id.localeCompare(a.id));
        setAssignedOrders(list);
      },
      (err) => {
        console.error('Driver assigned orders listener error:', err);
      }
    );

    return () => {
      unsubOpen();
      unsubMine();
    };
  }, [isRegistered, uid]);

  const handleSelectRegion = useCallback((resolved: ResolvedGroboganLocation) => {
    setSelectedKecamatan(resolved.kecamatan);
    setSelectedDesa(resolved.desa);
    if (resolved.label) {
      setVillageArea(
        sanitizeString(resolved.label, BLUEPRINT_LIMITS.villageAreaMax)
      );
    }
  }, []);

  const handleSaveDriverProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!user) {
      onRequireSignIn();
      return;
    }

    const cleanName = sanitizeString(fullName, BLUEPRINT_LIMITS.fullNameMax);
    const cleanModel = sanitizeString(
      vehicleModel,
      BLUEPRINT_LIMITS.vehicleModelMax
    );
    const cleanPlate = sanitizeString(
      plateNumber.toUpperCase().replace(/[^A-Z0-9\s-]/g, ''),
      BLUEPRINT_LIMITS.plateNumberMax
    );
    const cleanArea = sanitizeString(
      villageArea,
      BLUEPRINT_LIMITS.villageAreaMax
    );
    const cleanWa = sanitizeString(
      whatsapp.replace(/[^0-9+\-\s]/g, ''),
      BLUEPRINT_LIMITS.whatsappMax
    );

    if (
      cleanName.length < 2 ||
      cleanModel.length < 2 ||
      cleanPlate.length < 3 ||
      cleanArea.length < 2
    ) {
      setFeedback({
        type: 'error',
        text: 'Lengkapi nama driver, jenis & model kendaraan, plat nomor (misal K 4123 AB), dan wilayah desa.',
      });
      return;
    }

    setSavingProfile(true);
    try {
      const ref = doc(db, 'drivers', user.uid);
      if (!myDriverProfile) {
        await setDoc(ref, {
          ownerId: user.uid,
          fullName: cleanName,
          vehicleType,
          vehicleModel: cleanModel,
          plateNumber: cleanPlate,
          villageArea: cleanArea,
          whatsapp: cleanWa,
          isOnline: true,
          isVerified: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setFeedback({
          type: 'success',
          text: 'Pendaftaran Mitra Driver berhasil! Anda kini dapat mengambil pesanan masuk dan menunggu verifikasi Superadmin.',
        });
      } else {
        await updateDoc(ref, {
          fullName: cleanName,
          vehicleType,
          vehicleModel: cleanModel,
          plateNumber: cleanPlate,
          villageArea: cleanArea,
          whatsapp: cleanWa,
          updatedAt: serverTimestamp(),
        });
        setEditingProfile(false);
        setFeedback({
          type: 'success',
          text: 'Profil Mitra Driver berhasil diperbarui.',
        });
      }
      onDriverChanged();
    } catch (err) {
      try {
        handleFirestoreError(
          err,
          myDriverProfile ? OperationType.UPDATE : OperationType.CREATE,
          `drivers/${user.uid}`
        );
      } catch {
        setFeedback({
          type: 'error',
          text: 'Gagal menyimpan data Mitra Driver. Pastikan akun Google terverifikasi.',
        });
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleToggleOnline = async () => {
    if (!user || !myDriverProfile) return;
    setTogglingOnline(true);
    try {
      await updateDoc(doc(db, 'drivers', user.uid), {
        isOnline: !myDriverProfile.isOnline,
        updatedAt: serverTimestamp(),
      });
      onDriverChanged();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `drivers/${user.uid}`);
    } finally {
      setTogglingOnline(false);
    }
  };

  const handleClaimOrder = async (order: OrderRecord) => {
    if (!user || !myDriverProfile) return;
    setBusyOrderId(order.id);
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        driverId: user.uid,
        driverName: sanitizeString(
          myDriverProfile.fullName,
          BLUEPRINT_LIMITS.fullNameMax
        ),
        status: 'diproses',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleAdvanceOrder = async (orderId: string, nextStatus: OrderStatus) => {
    setBusyOrderId(orderId);
    try {
      await updateDoc(doc(db, 'orders', orderId), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
    } finally {
      setBusyOrderId(null);
    }
  };

  const driverReviews = useMemo(() => {
    if (!uid) return [];
    return reviews
      .filter((r) => r.targetType === 'driver' && r.targetId === uid)
      .sort((a, b) => b.id.localeCompare(a.id));
  }, [reviews, uid]);

  const ratingSummary = useMemo(() => {
    if (!uid) return { average: 0, count: 0 };
    return computeRatingSummary(reviews, 'driver', uid);
  }, [reviews, uid]);

  const completedTrips = assignedOrders.filter((o) => o.status === 'selesai');
  const totalDeliveryEarnings = completedTrips.reduce(
    (sum, o) => sum + o.deliveryFee,
    0
  );

  if (!user) {
    return (
      <div className="bg-white border border-[#DCE4D9] rounded-2xl p-10 text-center space-y-4 shadow-[0_4px_16px_rgba(21,34,27,0.04)]">
        <div className="w-12 h-12 rounded-2xl bg-[#EEF4EC] text-[#135E3A] flex items-center justify-center mx-auto">
          <Bike className="w-6 h-6" />
        </div>
        <h2 className="text-xl font-bold text-[#15221B]">
          Masuk untuk Akses Panel Mitra Driver
        </h2>
        <p className="text-sm text-[#526058] max-w-md mx-auto leading-relaxed">
          Daftar sebagai driver ojek desa, mobil antar panen, atau kurir PayuFood untuk menerima pesanan warga sekitar Grobogan.
        </p>
        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          onClick={onRequireSignIn}
          className="h-11 px-6 text-sm font-semibold text-white bg-[#135E3A] hover:bg-[#0E4A2D] rounded-xl transition-colors cursor-pointer"
        >
          Masuk dengan Google
        </motion.button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* KPI Bar for Registered Driver */}
      {myDriverProfile && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-[#DCE4D9] rounded-2xl p-5 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-[#526058]">Status Siaga Driver</p>
              <p className="text-base font-bold text-[#15221B] mt-1">
                {myDriverProfile.isOnline ? 'Aktif Menerima Order' : 'Sedang Istirahat'}
              </p>
              <p className="text-xs text-[#526058] mt-0.5">
                {myDriverProfile.isVerified
                  ? 'Terverifikasi Superadmin'
                  : 'Menunggu verifikasi pengelola'}
              </p>
            </div>
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              disabled={togglingOnline}
              onClick={() => void handleToggleOnline()}
              className={`h-10 px-3.5 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                myDriverProfile.isOnline
                  ? 'bg-[#135E3A] text-white hover:bg-[#0E4A2D]'
                  : 'bg-[#ECF1EA] text-[#15221B] hover:bg-[#DCE4D9]'
              }`}
            >
              {togglingOnline ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Power className="w-3.5 h-3.5" />
              )}
              {myDriverProfile.isOnline ? 'Online' : 'Offline'}
            </motion.button>
          </div>

          <div className="bg-white border border-[#DCE4D9] rounded-2xl p-5">
            <p className="text-xs text-[#526058]">Antrean Order Masuk</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#15221B] mt-1">
              {openOrders.length}
            </p>
            <p className="text-xs text-[#526058] mt-0.5">
              Pesanan menunggu penjemputan
            </p>
          </div>

          <div className="bg-white border border-[#DCE4D9] rounded-2xl p-5">
            <p className="text-xs text-[#526058]">Pendapatan Ongkir Selesai</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#135E3A] mt-1">
              {formatRupiah(totalDeliveryEarnings)}
            </p>
            <p className="text-xs text-[#526058] mt-0.5 font-mono tabular-nums">
              {completedTrips.length} pengantaran tuntas
            </p>
          </div>

          <div className="bg-white border border-[#DCE4D9] rounded-2xl p-5">
            <p className="text-xs text-[#526058]">Rating Penumpang</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#A8611A] mt-1 flex items-center gap-1.5">
              <Star className="w-5 h-5 fill-[#D97706] text-[#D97706]" />
              {ratingSummary.count > 0 ? ratingSummary.average.toFixed(1) : '—'}
            </p>
            <p className="text-xs text-[#526058] mt-0.5">
              {ratingSummary.count} ulasan warga
            </p>
          </div>
        </div>
      )}

      {/* Driver Registration OR Profile Summary */}
      {(!myDriverProfile || editingProfile) && (
        <form
          onSubmit={handleSaveDriverProfile}
          className="bg-white border border-[#DCE4D9] rounded-2xl p-6 space-y-5 shadow-[0_4px_16px_rgba(21,34,27,0.04)]"
        >
          <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#ECF1EA]">
            <div>
              <p className="text-xs font-semibold text-[#135E3A] mb-1">
                {myDriverProfile ? 'Perbarui Profil Driver' : 'Pendaftaran Mitra Driver Desa'}
              </p>
              <h2 className="text-lg font-bold text-[#15221B]">
                {myDriverProfile
                  ? 'Data Armada & Wilayah Operasional'
                  : 'Gabung Menjadi Mitra Driver PayuRide, PayuCar & PayuFood'}
              </h2>
            </div>
            {editingProfile && (
              <button
                type="button"
                onClick={() => setEditingProfile(false)}
                className="text-xs font-semibold text-[#526058] hover:text-[#15221B] cursor-pointer"
              >
                Batal
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="drv-name"
                className="block text-xs font-semibold text-[#3A4740] mb-1.5"
              >
                Nama Lengkap Driver
              </label>
              <input
                id="drv-name"
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.fullNameMax}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Misal: Mas Hendro Pratama"
                className="w-full h-10 px-3 text-sm bg-white border border-[#D4DFD1] rounded-xl focus:outline-none focus:border-[#135E3A]"
              />
            </div>

            <div>
              <label
                htmlFor="drv-type"
                className="block text-xs font-semibold text-[#3A4740] mb-1.5"
              >
                Jenis Armada
              </label>
              <select
                id="drv-type"
                value={vehicleType}
                onChange={(e) => setVehicleType(e.target.value as VehicleType)}
                className="w-full h-10 px-3 text-sm bg-white border border-[#D4DFD1] rounded-xl focus:outline-none focus:border-[#135E3A]"
              >
                <option value="motor">Sepeda Motor (PayuRide / PayuFood / Kurir)</option>
                <option value="mobil">Mobil (PayuCar / Angkut Hasil Panen)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="drv-model"
                className="block text-xs font-semibold text-[#3A4740] mb-1.5"
              >
                Merk &amp; Tipe Kendaraan
              </label>
              <input
                id="drv-model"
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.vehicleModelMax}
                value={vehicleModel}
                onChange={(e) => setVehicleModel(e.target.value)}
                placeholder="Misal: Honda Beat Merah / Toyota Avanza"
                className="w-full h-10 px-3 text-sm bg-white border border-[#D4DFD1] rounded-xl focus:outline-none focus:border-[#135E3A]"
              />
            </div>

            <div>
              <label
                htmlFor="drv-plate"
                className="block text-xs font-semibold text-[#3A4740] mb-1.5"
              >
                Nomor Polisi (Plat)
              </label>
              <input
                id="drv-plate"
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.plateNumberMax}
                value={plateNumber}
                onChange={(e) => setPlateNumber(e.target.value.toUpperCase())}
                placeholder="Misal: K 4218 AB"
                className="w-full h-10 px-3 text-sm font-mono uppercase bg-white border border-[#D4DFD1] rounded-xl focus:outline-none focus:border-[#135E3A]"
              />
            </div>
          </div>

          <GroboganRegionSelector
            kecamatan={selectedKecamatan}
            desa={selectedDesa}
            onChange={handleSelectRegion}
            resolveCoordinates={false}
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="drv-area"
                className="block text-xs font-semibold text-[#3A4740] mb-1.5"
              >
                Pangkalan / Wilayah Operasional Desa
              </label>
              <input
                id="drv-area"
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.villageAreaMax}
                value={villageArea}
                onChange={(e) => setVillageArea(e.target.value)}
                placeholder="Misal: Pangkalan Pasar Purwodadi, Grobogan"
                className="w-full h-10 px-3 text-sm bg-white border border-[#D4DFD1] rounded-xl focus:outline-none focus:border-[#135E3A]"
              />
            </div>

            <div>
              <label
                htmlFor="drv-wa"
                className="block text-xs font-semibold text-[#3A4740] mb-1.5"
              >
                Nomor WhatsApp Aktif
              </label>
              <input
                id="drv-wa"
                type="text"
                maxLength={BLUEPRINT_LIMITS.whatsappMax}
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="0812-xxxx-xxxx"
                className="w-full h-10 px-3 text-sm bg-white border border-[#D4DFD1] rounded-xl focus:outline-none focus:border-[#135E3A]"
              />
            </div>
          </div>

          <AnimatePresence>
            {feedback && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
                  feedback.type === 'success'
                    ? 'bg-[#E6F2EB] text-[#104E30] border border-[#C1E0CE]'
                    : 'bg-red-50 text-red-800 border border-red-200'
                }`}
              >
                {feedback.type === 'success' && (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                )}
                <span>{feedback.text}</span>
              </motion.div>
            )}
          </AnimatePresence>

          <motion.button
            type="submit"
            whileTap={{ scale: 0.98 }}
            disabled={savingProfile}
            className="h-11 px-6 text-sm font-semibold text-white bg-[#135E3A] hover:bg-[#0E4A2D] rounded-xl inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
          >
            {savingProfile && <Loader2 className="w-4 h-4 animate-spin" />}
            {myDriverProfile ? 'Simpan Perubahan Profil' : 'Daftar Sebagai Mitra Driver'}
          </motion.button>
        </form>
      )}

      {/* Active Driver Workspace */}
      {myDriverProfile && (
        <>
          {/* Compact Driver Card */}
          {!editingProfile && (
            <div className="bg-white border border-[#DCE4D9] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-[#EEF4EC] text-[#135E3A] flex items-center justify-center shrink-0">
                  {myDriverProfile.vehicleType === 'mobil' ? (
                    <Car className="w-5 h-5" />
                  ) : (
                    <Bike className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <p className="text-base font-bold text-[#15221B] flex flex-wrap items-center gap-2">
                    <span>{myDriverProfile.fullName}</span>
                    {myDriverProfile.isVerified && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#135E3A]">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Mitra Terverifikasi
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-[#526058] mt-0.5">
                    {myDriverProfile.vehicleModel} ·{' '}
                    <span className="font-mono font-semibold text-[#15221B]">
                      {myDriverProfile.plateNumber}
                    </span>{' '}
                    · {myDriverProfile.villageArea}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingProfile(true)}
                className="h-9 px-4 text-xs font-semibold text-[#15221B] bg-[#ECF1EA] hover:bg-[#DCE4D9] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-center"
              >
                Ubah Data Armada
              </button>
            </div>
          )}

          {/* Split Columns: Open Order Queue + Assigned Trips */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Available Orders Queue */}
            <div className="lg:col-span-6 bg-white border border-[#DCE4D9] rounded-2xl p-6 space-y-4 shadow-[0_4px_16px_rgba(21,34,27,0.04)]">
              <div className="pb-3 border-b border-[#ECF1EA] flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-[#15221B]">
                    Orderan Masuk Siap Ambil
                  </h3>
                  <p className="text-xs text-[#526058] mt-0.5">
                    Ambil pesanan ojek, kurir, atau belanja Pasar Desa yang sedang menunggu.
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums font-semibold text-[#135E3A]">
                  {openOrders.length} order
                </span>
              </div>

              {openOrders.length === 0 ? (
                <p className="text-xs text-[#6A7870] py-8 text-center">
                  Belum ada pesanan baru yang menunggu driver saat ini.
                </p>
              ) : (
                <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
                  {openOrders.map((order) => {
                    const meta = SERVICE_TYPE_META[order.serviceType];
                    const busy = busyOrderId === order.id;
                    return (
                      <div
                        key={order.id}
                        className="p-4 bg-[#F6F8F4] border border-[#DCE4D9] rounded-xl space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-xs font-mono tabular-nums text-[#526058]">
                              #{order.id.slice(-6).toUpperCase()} · {meta.label} · {order.paymentMethod}
                            </p>
                            <p className="text-sm font-bold text-[#15221B] mt-0.5">
                              {order.customerName}
                            </p>
                          </div>
                          <p className="text-sm font-bold font-mono tabular-nums text-[#135E3A]">
                            +{formatRupiah(order.deliveryFee)}
                          </p>
                        </div>

                        <p className="text-xs text-[#3A4740] flex items-start gap-1.5 leading-relaxed">
                          <MapPin className="w-3.5 h-3.5 text-[#135E3A] mt-0.5 shrink-0" />
                          <span>
                            {order.pickupLabel} → {order.destinationLabel}
                          </span>
                        </p>
                        <p className="text-xs text-[#526058] line-clamp-2">
                          {order.itemsSummary}
                        </p>

                        <div className="pt-2 flex items-center justify-between gap-3">
                          <span className="text-[11px] font-mono tabular-nums text-[#526058]">
                            {order.distanceKm > 0
                              ? `${order.distanceKm.toFixed(1)} km · est. ${order.etaMinutes} mnt`
                              : 'Area desa'}
                          </span>
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.96 }}
                            disabled={busy}
                            onClick={() => void handleClaimOrder(order)}
                            className="h-9 px-4 text-xs font-semibold text-white bg-[#135E3A] hover:bg-[#0E4A2D] rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                          >
                            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                            Ambil Pesanan
                          </motion.button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Assigned Active & Past Orders */}
            <div className="lg:col-span-6 bg-white border border-[#DCE4D9] rounded-2xl p-6 space-y-4 shadow-[0_4px_16px_rgba(21,34,27,0.04)]">
              <div className="pb-3 border-b border-[#ECF1EA] flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-[#15221B]">
                    Tugas Pengantaran Saya
                  </h3>
                  <p className="text-xs text-[#526058] mt-0.5">
                    Perbarui status pengantaran saat berangkat hingga pesanan diterima.
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums font-semibold text-[#526058]">
                  {assignedOrders.length} total
                </span>
              </div>

              {assignedOrders.length === 0 ? (
                <p className="text-xs text-[#6A7870] py-8 text-center">
                  Anda belum mengambil pesanan. Pilih orderan dari antrean di samping.
                </p>
              ) : (
                <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
                  {assignedOrders.map((order) => {
                    const meta = SERVICE_TYPE_META[order.serviceType];
                    const busy = busyOrderId === order.id;
                    const nextStatus: OrderStatus | null =
                      order.status === 'diproses'
                        ? 'diantar'
                        : order.status === 'diantar'
                          ? 'selesai'
                          : null;
                    const nextLabel =
                      order.status === 'diproses'
                        ? 'Mulai Antar'
                        : 'Selesaikan Order';

                    return (
                      <div
                        key={order.id}
                        className="p-4 bg-white border border-[#E2E9DF] rounded-xl space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-xs font-mono tabular-nums text-[#526058]">
                              #{order.id.slice(-6).toUpperCase()} · {meta.label}
                            </p>
                            <p className="text-sm font-bold text-[#15221B] mt-0.5">
                              {order.customerName}
                            </p>
                          </div>
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#135E3A]">
                            {order.status === 'diantar' ? (
                              <Truck className="w-3.5 h-3.5" />
                            ) : order.status === 'selesai' ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              <Clock className="w-3.5 h-3.5" />
                            )}
                            {order.status}
                          </span>
                        </div>

                        <p className="text-xs text-[#3A4740]">
                          {order.pickupLabel} → {order.destinationLabel}
                        </p>

                        <div className="pt-2 border-t border-[#F0F4EE] flex items-center justify-between gap-3">
                          <span className="text-xs font-mono tabular-nums font-semibold text-[#15221B]">
                            Total {formatRupiah(order.totalAmount)} ({order.paymentMethod})
                          </span>
                          {nextStatus && (
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.96 }}
                              disabled={busy}
                              onClick={() =>
                                void handleAdvanceOrder(order.id, nextStatus)
                              }
                              className="h-9 px-3.5 text-xs font-semibold text-white bg-[#135E3A] hover:bg-[#0E4A2D] rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                            >
                              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                              {nextLabel}
                            </motion.button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <RiceTerraceDivider />

          {/* Customer Ratings & Comments for this Driver */}
          <div className="bg-white border border-[#DCE4D9] rounded-2xl p-6 space-y-4 shadow-[0_4px_16px_rgba(21,34,27,0.04)]">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#ECF1EA]">
              <div>
                <h3 className="text-base font-bold text-[#15221B]">
                  Ulasan &amp; Rating Penumpang untuk Anda
                </h3>
                <p className="text-xs text-[#526058] mt-0.5">
                  Penilaian langsung dari warga yang menggunakan layanan antar Anda.
                </p>
              </div>
              <span className="text-sm font-bold font-mono tabular-nums text-[#A8611A] inline-flex items-center gap-1">
                <Star className="w-4 h-4 fill-[#D97706] text-[#D97706]" />
                {ratingSummary.count > 0
                  ? `${ratingSummary.average.toFixed(1)} (${ratingSummary.count})`
                  : 'Belum ada ulasan'}
              </span>
            </div>

            {driverReviews.length === 0 ? (
              <p className="text-xs text-[#6A7870] py-4">
                Belum ada komentar dari penumpang. Selesaikan pesanan dengan ramah agar pelanggan memberi bintang 5.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {driverReviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="p-4 bg-[#F6F8F4] border border-[#E2E9DF] rounded-xl space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-[#15221B]">
                        {rev.authorName}
                      </p>
                      <span className="text-xs font-mono tabular-nums text-[#A8611A] font-semibold">
                        ★ {rev.rating}.0
                      </span>
                    </div>
                    <p className="text-xs text-[#3A4740] leading-relaxed">
                      {rev.comment}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
