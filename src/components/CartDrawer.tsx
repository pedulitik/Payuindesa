import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { User } from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  CheckCircle2,
  Loader2,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  BLUEPRINT_LIMITS,
  formatRupiah,
  sanitizeString,
  type CartItem,
  type PaymentMethod,
} from '../types/payuin';
import {
  GroboganRegionSelector,
  type ResolvedGroboganLocation,
} from './GroboganRegionSelector';
import { PlaceSearchInput, type SelectedPlaceValue } from './PlaceSearchInput';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  cart: CartItem[];
  user: User | null;
  onUpdateQty: (productId: string, delta: number) => void;
  onRemoveItem: (productId: string) => void;
  onClearCart: () => void;
  onRequireSignIn: () => void;
  onOrderSuccess: () => void;
}

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  cart,
  user,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onRequireSignIn,
  onOrderSuccess,
}) => {
  const [selectedKecamatan, setSelectedKecamatan] = useState('');
  const [selectedDesa, setSelectedDesa] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('COD');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [receiptId, setReceiptId] = useState<string | null>(null);

  const subtotal = cart.reduce(
    (sum, entry) => sum + entry.product.price * entry.quantity,
    0
  );
  const deliveryFee = subtotal === 0 ? 0 : subtotal >= 100000 ? 0 : 6000;
  const totalAmount = subtotal + deliveryFee;

  const handleSelectAddress = (place: SelectedPlaceValue) => {
    setAddress(place.address || place.label);
  };

  const handleSelectGroboganRegion = (resolved: ResolvedGroboganLocation) => {
    setSelectedKecamatan(resolved.kecamatan);
    setSelectedDesa(resolved.desa);
    if (resolved.label) {
      setAddress(resolved.label);
    }
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setReceiptId(null);

    if (!user) {
      onRequireSignIn();
      return;
    }

    if (cart.length === 0) return;

    const cleanAddress = sanitizeString(
      address,
      BLUEPRINT_LIMITS.destinationLabelMax
    );
    if (cleanAddress.length < 3) {
      setErrorMsg('Masukkan alamat dusun/desa pengantaran terlebih dahulu.');
      return;
    }

    const orderId = `ord_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const itemsSummary = sanitizeString(
      cart.map((c) => `${c.quantity}x ${c.product.name}`).join(', '),
      BLUEPRINT_LIMITS.itemsSummaryMax
    );

    const firstProduct = cart[0]?.product;
    const merchantId = firstProduct?.merchantId || '';
    const merchantName = firstProduct?.merchantName || 'Pasar Desa PAYUIN';
    const merchantOwnerId =
      firstProduct && firstProduct.ownerId !== 'showcase'
        ? firstProduct.ownerId
        : '';

    setSubmitting(true);
    try {
      await setDoc(doc(db, 'orders', orderId), {
        customerId: user.uid,
        customerName: sanitizeString(
          user.displayName || user.email?.split('@')[0] || 'Warga PAYUIN',
          BLUEPRINT_LIMITS.displayNameMax
        ),
        serviceType: 'pasar',
        pickupLabel: sanitizeString(
          merchantName,
          BLUEPRINT_LIMITS.pickupLabelMax
        ),
        destinationLabel: cleanAddress,
        distanceKm: 2.5,
        etaMinutes: 15,
        subtotal,
        deliveryFee,
        totalAmount,
        paymentMethod,
        notes: sanitizeString(notes, BLUEPRINT_LIMITS.notesMax),
        itemsSummary,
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

      setReceiptId(orderId);
      onClearCart();
      setNotes('');
      onOrderSuccess();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.CREATE, `orders/${orderId}`);
      } catch {
        setErrorMsg(
          'Gagal memproses pesanan. Pastikan Anda masuk dengan akun Google.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex justify-end bg-[#0D1A12]/45 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Keranjang Belanja PAYUIN"
        >
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.28, ease: EASE_OUT }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#FAFBF9] h-full flex flex-col shadow-2xl border-l border-[#DCE4D9]"
          >
            <div className="px-6 py-4 bg-white border-b border-[#E2E9DF] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShoppingBag className="w-5 h-5 text-[#135E3A]" />
                <h2 className="text-lg font-bold text-[#15221B]">
                  Keranjang Belanja
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup keranjang"
                className="p-2 text-[#526058] hover:text-[#15221B] hover:bg-[#ECF1EA] rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {receiptId && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="p-4 bg-[#E8F3EC] border border-[#C4E0CE] rounded-xl text-xs text-[#104E30] space-y-1"
                >
                  <p className="font-bold flex items-center gap-1.5 text-sm">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    Pesanan #{receiptId.slice(-6).toUpperCase()} Dikonfirmasi
                  </p>
                  <p>
                    Penjual UMKM sedang menyiapkan barang Anda. Lihat status di menu Pesanan.
                  </p>
                </motion.div>
              )}

              {cart.length === 0 ? (
                <div className="py-14 text-center">
                  <p className="text-base font-bold text-[#15221B]">
                    Keranjang masih kosong
                  </p>
                  <p className="text-xs text-[#526058] mt-1.5 max-w-xs mx-auto leading-relaxed">
                    Pilih produk hasil tani, kuliner warung, atau kerajinan dari Pasar Desa.
                  </p>
                </div>
              ) : (
                <div className="bg-white border border-[#E2E9DF] rounded-xl px-4 divide-y divide-[#EFF3ED]">
                  <AnimatePresence initial={false}>
                    {cart.map(({ product, quantity }) => (
                      <motion.div
                        key={product.id}
                        layout
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, x: 16 }}
                        transition={{ duration: 0.18 }}
                        className="py-3.5 flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-[#15221B] truncate">
                            {product.name}
                          </p>
                          <p className="text-xs text-[#526058]">
                            {product.merchantName}
                          </p>
                          <p className="text-xs font-mono tabular-nums font-semibold text-[#135E3A] mt-1">
                            {formatRupiah(product.price * quantity)}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.92 }}
                            onClick={() => onUpdateQty(product.id, -1)}
                            aria-label={`Kurangi ${product.name}`}
                            className="w-8 h-8 rounded-lg border border-[#D4DFD2] flex items-center justify-center hover:bg-[#ECF1EA] cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </motion.button>
                          <span className="w-6 text-center text-xs font-mono tabular-nums font-semibold">
                            {quantity}
                          </span>
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.92 }}
                            onClick={() => onUpdateQty(product.id, 1)}
                            aria-label={`Tambah ${product.name}`}
                            className="w-8 h-8 rounded-lg border border-[#D4DFD2] flex items-center justify-center hover:bg-[#ECF1EA] cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </motion.button>
                          <button
                            type="button"
                            onClick={() => onRemoveItem(product.id)}
                            aria-label={`Hapus ${product.name}`}
                            className="p-1.5 text-[#6A7870] hover:text-red-700 cursor-pointer ml-1"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>
              )}

              {cart.length > 0 && (
                <form
                  id="cart-checkout-form"
                  onSubmit={handleCheckout}
                  className="bg-white border border-[#E2E9DF] rounded-xl p-4 space-y-4"
                >
                  <GroboganRegionSelector
                    kecamatan={selectedKecamatan}
                    desa={selectedDesa}
                    onChange={handleSelectGroboganRegion}
                    resolveCoordinates={false}
                    compact
                  />

                  <PlaceSearchInput
                    label="Detail Alamat Pengantaran (Dusun / RT-RW)"
                    placeholder="Cari alamat atau lengkapi RT/RW dusun..."
                    value={address}
                    onChangeText={setAddress}
                    onSelectPlace={handleSelectAddress}
                  />

                  <div>
                    <label
                      htmlFor="cart-payment"
                      className="block text-xs font-semibold text-[#3A4740] mb-1.5"
                    >
                      Metode Pembayaran
                    </label>
                    <select
                      id="cart-payment"
                      value={paymentMethod}
                      onChange={(e) =>
                        setPaymentMethod(e.target.value as PaymentMethod)
                      }
                      className="w-full h-10 px-3 text-sm bg-white border border-[#D4DFD2] rounded-lg focus:outline-none focus:border-[#135E3A]"
                    >
                      <option value="COD">
                        COD (Bayar Tunai saat Kurir Tiba)
                      </option>
                      <option value="QRIS">QRIS Mitra Desa</option>
                      <option value="TRANSFER">Transfer Bank</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="cart-notes"
                      className="block text-xs font-semibold text-[#3A4740] mb-1.5"
                    >
                      Catatan untuk Penjual / Kurir
                    </label>
                    <input
                      id="cart-notes"
                      type="text"
                      maxLength={BLUEPRINT_LIMITS.notesMax}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Misal: Titip di teras rumah"
                      className="w-full h-10 px-3 text-sm bg-white border border-[#D4DFD2] rounded-lg focus:outline-none focus:border-[#135E3A]"
                    />
                  </div>

                  {errorMsg && (
                    <p className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                      {errorMsg}
                    </p>
                  )}
                </form>
              )}
            </div>

            {cart.length > 0 && (
              <div className="px-6 py-4 border-t border-[#E2E9DF] bg-white space-y-3">
                <div className="space-y-1 text-xs text-[#526058]">
                  <div className="flex justify-between">
                    <span>Subtotal Produk</span>
                    <span className="font-mono tabular-nums text-[#15221B]">
                      {formatRupiah(subtotal)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>
                      Ongkir Kurir Desa{' '}
                      {subtotal >= 100000 ? '(Gratis ≥ Rp 100rb)' : ''}
                    </span>
                    <span className="font-mono tabular-nums text-[#15221B]">
                      {deliveryFee === 0 ? 'Gratis' : formatRupiah(deliveryFee)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-[#EFF3ED] text-sm font-bold text-[#15221B]">
                    <span>Total Bayar</span>
                    <span className="font-mono tabular-nums text-[#135E3A]">
                      {formatRupiah(totalAmount)}
                    </span>
                  </div>
                </div>

                <motion.button
                  type="submit"
                  form="cart-checkout-form"
                  whileTap={{ scale: 0.98 }}
                  disabled={submitting}
                  className="w-full h-11 text-sm font-semibold text-white bg-[#135E3A] hover:bg-[#0E4A2D] rounded-xl inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  {user ? 'Konfirmasi Pesanan' : 'Masuk Google untuk Checkout'}
                </motion.button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
