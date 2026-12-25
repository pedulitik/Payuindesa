import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { motion } from 'motion/react';
import {
  Bike,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  Star,
  Store,
  Truck,
  XCircle,
} from 'lucide-react';
import { SERVICE_TYPE_META } from '../data/catalog';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  formatRupiah,
  type OrderRecord,
  type OrderStatus,
  type ReviewRecord,
  type ReviewTargetType,
} from '../types/payuin';
import { ReviewModal } from './RatingReviewPanel';
import { RiceStalkArt } from './VillageArt';

interface OrdersViewProps {
  user: User | null;
  orders: OrderRecord[];
  reviews: ReviewRecord[];
  isSuperAdmin: boolean;
  loading: boolean;
  onRequireSignIn: () => void;
  onReviewChanged: () => void;
}

const PROGRESS_STEPS: { key: OrderStatus; label: string }[] = [
  { key: 'menunggu', label: 'Menunggu' },
  { key: 'diproses', label: 'Disiapkan' },
  { key: 'diantar', label: 'Diantar Kurir' },
  { key: 'selesai', label: 'Selesai' },
];

const STATUS_DISPLAY: Record<
  OrderStatus,
  { label: string; toneClass: string; nextStatus?: OrderStatus; nextAction?: string }
> = {
  menunggu: {
    label: 'Menunggu Konfirmasi',
    toneClass: 'text-[#A8611A]',
    nextStatus: 'diproses',
    nextAction: 'Tandai Diproses',
  },
  diproses: {
    label: 'Sedang Disiapkan',
    toneClass: 'text-[#1D4ED8]',
    nextStatus: 'diantar',
    nextAction: 'Tandai Dalam Pengantaran',
  },
  diantar: {
    label: 'Dalam Perjalanan',
    toneClass: 'text-[#135E3A]',
    nextStatus: 'selesai',
    nextAction: 'Konfirmasi Selesai',
  },
  selesai: {
    label: 'Pesanan Selesai',
    toneClass: 'text-[#135E3A]',
  },
  dibatalkan: {
    label: 'Dibatalkan',
    toneClass: 'text-red-700',
  },
};

function renderStatusIcon(status: OrderStatus) {
  switch (status) {
    case 'menunggu':
    case 'diproses':
      return <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'diantar':
      return <Truck className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'selesai':
      return <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'dibatalkan':
      return <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />;
  }
}

export const OrdersView: React.FC<OrdersViewProps> = ({
  user,
  orders,
  reviews,
  isSuperAdmin,
  loading,
  onRequireSignIn,
  onReviewChanged,
}) => {
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [reviewTarget, setReviewTarget] = useState<{
    targetType: ReviewTargetType;
    targetId: string;
    targetName: string;
    orderId: string;
  } | null>(null);

  const handleStatusUpdate = async (orderId: string, nextStatus: OrderStatus) => {
    setUpdatingId(orderId);
    try {
      await updateDoc(doc(db, 'orders', orderId), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <section className="max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-7">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      >
        <p className="text-xs font-semibold text-[#135E3A] mb-1.5">
          Riwayat, Pelacakan &amp; Ulasan Transaksi
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#15221B] leading-[1.12]">
          Pesanan Saya
        </h1>
      </motion.div>

      {!user ? (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative overflow-hidden bg-white border border-[#DCE4D9] rounded-2xl p-10 text-center space-y-4 shadow-[0_4px_16px_rgba(21,34,27,0.04)]"
        >
          <RiceStalkArt className="mx-auto w-14 h-20 text-[#135E3A]/45" />
          <h2 className="text-lg font-bold text-[#15221B]">
            Masuk untuk melihat riwayat pesanan Anda
          </h2>
          <p className="text-sm text-[#526058] max-w-md mx-auto leading-relaxed">
            Pesanan ojek desa, PayuFood, kurir, dan belanja Pasar Desa tersimpan aman pada akun Google Anda.
          </p>
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={onRequireSignIn}
            className="h-11 px-6 text-sm font-semibold text-white bg-[#135E3A] hover:bg-[#0E4A2D] rounded-xl transition-colors cursor-pointer shadow-sm"
          >
            Masuk dengan Google
          </motion.button>
        </motion.div>
      ) : loading ? (
        <div className="bg-white border border-[#DCE4D9] rounded-2xl p-12 flex items-center justify-center gap-2.5 text-sm text-[#526058]">
          <Loader2 className="w-5 h-5 text-[#135E3A] animate-spin" />
          Memuat daftar pesanan...
        </div>
      ) : orders.length === 0 ? (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white border border-[#DCE4D9] rounded-2xl p-10 text-center space-y-3 shadow-[0_4px_16px_rgba(21,34,27,0.04)]"
        >
          <RiceStalkArt className="mx-auto w-14 h-20 text-[#135E3A]/40" />
          <h2 className="text-base font-bold text-[#15221B]">
            Belum ada pesanan aktif
          </h2>
          <p className="text-sm text-[#526058] max-w-md mx-auto">
            Mulai belanja hasil bumi di Pasar Desa atau pesan layanan PayuRide / PayuFood.
          </p>
        </motion.div>
      ) : (
        <div className="space-y-5">
          {orders.map((order, idx) => {
            const statusInfo = STATUS_DISPLAY[order.status];
            const serviceMeta = SERVICE_TYPE_META[order.serviceType];
            const isTerminal =
              order.status === 'selesai' || order.status === 'dibatalkan';
            const canCancel =
              order.status === 'menunggu' || order.status === 'diproses';
            const busy = updatingId === order.id;

            const stepIndex = PROGRESS_STEPS.findIndex(
              (s) => s.key === order.status
            );
            const progressRatio =
              stepIndex <= 0 ? 0 : stepIndex / (PROGRESS_STEPS.length - 1);

            const canRateMerchant =
              order.status === 'selesai' &&
              Boolean(order.merchantId && order.merchantName);
            const canRateDriver =
              order.status === 'selesai' &&
              Boolean(order.driverId && order.driverName);

            return (
              <motion.article
                key={order.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.28,
                  delay: Math.min(idx * 0.05, 0.25),
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="bg-white border border-[#DCE4D9] rounded-2xl p-5 sm:p-6 space-y-5 shadow-[0_4px_16px_rgba(21,34,27,0.04)]"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#ECF1EA]">
                  <div>
                    <p className="text-xs text-[#526058] font-mono tabular-nums">
                      #{order.id.slice(-6).toUpperCase()} · {serviceMeta.label} · {order.paymentMethod}
                    </p>
                    <h3 className="text-base font-bold text-[#15221B] mt-1">
                      {order.itemsSummary}
                    </h3>
                  </div>

                  <div
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold ${statusInfo.toneClass}`}
                  >
                    {renderStatusIcon(order.status)}
                    <span>{statusInfo.label}</span>
                  </div>
                </div>

                {/* Animated 4-Step Village Delivery Progress Track */}
                {order.status !== 'dibatalkan' && (
                  <div className="pt-1 pb-2">
                    <div className="relative flex items-center justify-between">
                      <div className="absolute left-2 right-2 top-2.5 h-0.5 bg-[#E4ECE1] rounded-full" />
                      <motion.div
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: progressRatio }}
                        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                        style={{ transformOrigin: 'left center' }}
                        className="absolute left-2 right-2 top-2.5 h-0.5 bg-[#135E3A] rounded-full"
                      />

                      {PROGRESS_STEPS.map((step, i) => {
                        const completed = stepIndex >= i;
                        const isCurrent = stepIndex === i;
                        return (
                          <div
                            key={step.key}
                            className="relative z-10 flex flex-col items-center gap-1.5"
                          >
                            <div
                              className={`w-5 h-5 rounded-full flex items-center justify-center border-2 transition-colors ${
                                completed
                                  ? 'bg-[#135E3A] border-[#135E3A] text-white'
                                  : 'bg-white border-[#CBD8C7] text-transparent'
                              } ${isCurrent ? 'ring-4 ring-[#135E3A]/15' : ''}`}
                            >
                              <div className="w-1.5 h-1.5 rounded-full bg-current" />
                            </div>
                            <span
                              className={`text-[11px] font-medium whitespace-nowrap ${
                                completed ? 'text-[#15221B]' : 'text-[#7D8B83]'
                              }`}
                            >
                              {step.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-[#526058]">
                  <div>
                    <p className="font-semibold text-[#15221B] mb-1">
                      Rute Pengantaran
                    </p>
                    <p className="flex items-start gap-1.5 leading-relaxed">
                      <MapPin className="w-3.5 h-3.5 text-[#135E3A] mt-0.5 shrink-0" />
                      <span>
                        {order.pickupLabel} → {order.destinationLabel}
                      </span>
                    </p>
                    {order.notes && (
                      <p className="mt-1 text-[#6A7870]">Catatan: {order.notes}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div>
                      <p className="font-semibold text-[#15221B] mb-0.5">
                        Jarak &amp; Waktu
                      </p>
                      <p className="font-mono tabular-nums text-[#3A4740]">
                        {order.distanceKm > 0
                          ? `${order.distanceKm.toFixed(1)} km · est. ${order.etaMinutes} menit`
                          : 'Pengantaran area desa'}
                      </p>
                    </div>
                    {order.driverName && (
                      <p className="text-xs text-[#135E3A] font-medium flex items-center gap-1.5">
                        <Bike className="w-3.5 h-3.5 shrink-0" />
                        Driver: {order.driverName}
                      </p>
                    )}
                  </div>

                  <div className="md:text-right">
                    <p className="font-semibold text-[#15221B] mb-1">
                      Total Pembayaran
                    </p>
                    <p className="text-base font-bold font-mono tabular-nums text-[#135E3A]">
                      {formatRupiah(order.totalAmount)}
                    </p>
                    <p className="font-mono tabular-nums text-[11px] text-[#6A7870]">
                      Ongkir {formatRupiah(order.deliveryFee)}
                    </p>
                  </div>
                </div>

                {/* Active Order Actions */}
                {!isTerminal && (
                  <div className="pt-3.5 border-t border-[#ECF1EA] flex flex-wrap items-center justify-end gap-2.5">
                    {canCancel && (
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        disabled={busy}
                        onClick={() =>
                          void handleStatusUpdate(order.id, 'dibatalkan')
                        }
                        className="h-9 px-3.5 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        Batalkan
                      </motion.button>
                    )}
                    {statusInfo.nextStatus && (
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        disabled={busy}
                        onClick={() =>
                          void handleStatusUpdate(
                            order.id,
                            statusInfo.nextStatus!
                          )
                        }
                        className="h-9 px-4 text-xs font-semibold text-white bg-[#135E3A] hover:bg-[#0E4A2D] rounded-xl inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 shadow-sm"
                      >
                        {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        {statusInfo.nextAction}
                      </motion.button>
                    )}
                  </div>
                )}

                {/* Post-Order Rating & Comment Actions */}
                {(canRateMerchant || canRateDriver) && (
                  <div className="pt-3.5 border-t border-[#ECF1EA] flex flex-wrap items-center justify-end gap-2.5">
                    {canRateMerchant && (
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        onClick={() =>
                          setReviewTarget({
                            targetType: 'merchant',
                            targetId: order.merchantId!,
                            targetName: order.merchantName!,
                            orderId: order.id,
                          })
                        }
                        className="h-9 px-3.5 text-xs font-semibold text-[#A8611A] bg-[#FEF6EB] hover:bg-[#FDEBD2] border border-[#F3D9B5] rounded-xl inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Store className="w-3.5 h-3.5" />
                        <Star className="w-3.5 h-3.5 fill-[#D97706] text-[#D97706]" />
                        Beri Rating Pelapak
                      </motion.button>
                    )}
                    {canRateDriver && (
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        onClick={() =>
                          setReviewTarget({
                            targetType: 'driver',
                            targetId: order.driverId!,
                            targetName: order.driverName!,
                            orderId: order.id,
                          })
                        }
                        className="h-9 px-3.5 text-xs font-semibold text-[#135E3A] bg-[#E6F2EB] hover:bg-[#D5EADDF0] border border-[#C1E0CE] rounded-xl inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Bike className="w-3.5 h-3.5" />
                        <Star className="w-3.5 h-3.5 fill-[#135E3A] text-[#135E3A]" />
                        Beri Rating Driver
                      </motion.button>
                    )}
                  </div>
                )}
              </motion.article>
            );
          })}
        </div>
      )}

      <ReviewModal
        target={reviewTarget}
        onClose={() => setReviewTarget(null)}
        reviews={reviews}
        user={user}
        isSuperAdmin={isSuperAdmin}
        onRequireSignIn={onRequireSignIn}
        onReviewChanged={onReviewChanged}
      />
    </section>
  );
};
