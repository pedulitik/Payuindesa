import React, { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckCircle2,
  Loader2,
  MessageSquare,
  Send,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  BLUEPRINT_LIMITS,
  computeRatingSummary,
  sanitizeString,
  type ReviewRecord,
  type ReviewTargetType,
} from '../types/payuin';

const RATING_LABELS: Record<number, string> = {
  1: 'Perlu banyak perbaikan',
  2: 'Kurang memuaskan',
  3: 'Cukup baik',
  4: 'Sangat baik & ramah',
  5: 'Istimewa, sangat direkomendasikan!',
};

interface StarRatingInlineProps {
  reviews: ReviewRecord[];
  targetType: ReviewTargetType;
  targetId: string;
  emptyLabel?: string;
}

export const StarRatingInline: React.FC<StarRatingInlineProps> = ({
  reviews,
  targetType,
  targetId,
  emptyLabel = 'Belum ada ulasan',
}) => {
  const summary = useMemo(
    () => computeRatingSummary(reviews, targetType, targetId),
    [reviews, targetType, targetId]
  );

  if (summary.count === 0) {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-[#6A7870]">
        <Star className="w-3.5 h-3.5 text-[#C5D1C1]" aria-hidden="true" />
        <span>{emptyLabel}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 text-xs font-mono tabular-nums text-[#A8611A] font-semibold">
      <Star className="w-3.5 h-3.5 fill-[#D97706] text-[#D97706]" aria-hidden="true" />
      <span>{summary.average.toFixed(1)}</span>
      <span className="font-sans font-normal text-[#526058]">
        ({summary.count} ulasan)
      </span>
    </span>
  );
};

interface ReviewListAndFormProps {
  targetType: ReviewTargetType;
  targetId: string;
  targetName: string;
  orderId?: string;
  reviews: ReviewRecord[];
  user: User | null;
  isSuperAdmin?: boolean;
  onRequireSignIn: () => void;
  onReviewChanged: () => void;
  compact?: boolean;
}

export const ReviewListAndForm: React.FC<ReviewListAndFormProps> = ({
  targetType,
  targetId,
  targetName,
  orderId,
  reviews,
  user,
  isSuperAdmin = false,
  onRequireSignIn,
  onReviewChanged,
  compact = false,
}) => {
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const targetReviews = useMemo(() => {
    return reviews
      .filter((r) => r.targetType === targetType && r.targetId === targetId)
      .sort((a, b) => b.id.localeCompare(a.id));
  }, [reviews, targetType, targetId]);

  const summary = useMemo(
    () => computeRatingSummary(reviews, targetType, targetId),
    [reviews, targetType, targetId]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!user) {
      onRequireSignIn();
      return;
    }

    const cleanComment = sanitizeString(comment, BLUEPRINT_LIMITS.commentMax);
    if (cleanComment.length < 3) {
      setFeedback({
        type: 'error',
        text: 'Tulis komentar singkat minimal 3 karakter agar bermanfaat bagi warga lain.',
      });
      return;
    }

    const cleanTargetName = sanitizeString(
      targetName,
      BLUEPRINT_LIMITS.targetNameMax
    );
    const reviewId = `rev_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setSubmitting(true);

    try {
      await setDoc(doc(db, 'reviews', reviewId), {
        authorId: user.uid,
        authorName: sanitizeString(
          user.displayName || user.email?.split('@')[0] || 'Warga PAYUIN',
          BLUEPRINT_LIMITS.displayNameMax
        ),
        targetType,
        targetId,
        targetName: cleanTargetName || 'Mitra PAYUIN',
        rating: Math.min(5, Math.max(1, Math.round(rating))),
        comment: cleanComment,
        ...(orderId ? { orderId } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setComment('');
      setRating(5);
      setFeedback({
        type: 'success',
        text: 'Terima kasih! Rating dan komentar Anda sudah tayang.',
      });
      onReviewChanged();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.CREATE, `reviews/${reviewId}`);
      } catch {
        setFeedback({
          type: 'error',
          text: 'Gagal mengirim ulasan. Pastikan akun Google Anda terverifikasi.',
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteReview = async (id: string) => {
    setDeletingId(id);
    try {
      await deleteDoc(doc(db, 'reviews', id));
      onReviewChanged();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `reviews/${id}`);
    } finally {
      setDeletingId(null);
    }
  };

  const activeStar = hoverRating ?? rating;
  const roleLabel = targetType === 'driver' ? 'Mitra Driver' : 'Pelapak';

  return (
    <div className={compact ? 'space-y-4' : 'space-y-5'}>
      {/* Summary Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-[#135E3A]">
            Ulasan &amp; Penilaian {roleLabel}
          </p>
          <p className="text-sm font-bold text-[#15221B] mt-0.5">
            {targetName}
          </p>
        </div>
        <div className="text-right">
          {summary.count > 0 ? (
            <div className="flex items-center gap-1.5">
              <Star className="w-4 h-4 fill-[#D97706] text-[#D97706]" />
              <span className="text-lg font-bold font-mono tabular-nums text-[#15221B]">
                {summary.average.toFixed(1)}
              </span>
              <span className="text-xs text-[#526058]">
                / 5 · {summary.count} ulasan
              </span>
            </div>
          ) : (
            <span className="text-xs text-[#6A7870]">Belum ada ulasan</span>
          )}
        </div>
      </div>

      {/* Interactive Rating Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-[#F6F8F4] border border-[#DCE4D9] rounded-xl p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#3A4740]">
            Beri Bintang
          </span>
          <div className="flex items-center gap-1" role="radiogroup" aria-label="Pilih jumlah bintang">
            {[1, 2, 3, 4, 5].map((star) => {
              const filled = star <= activeStar;
              return (
                <motion.button
                  key={star}
                  type="button"
                  whileTap={{ scale: 0.88 }}
                  onMouseEnter={() => setHoverRating(star)}
                  onMouseLeave={() => setHoverRating(null)}
                  onClick={() => setRating(star)}
                  aria-label={`${star} bintang`}
                  aria-checked={rating === star}
                  role="radio"
                  className="p-1 cursor-pointer"
                >
                  <Star
                    className={`w-5 h-5 transition-colors ${
                      filled
                        ? 'fill-[#D97706] text-[#D97706]'
                        : 'text-[#C5D1C1]'
                    }`}
                  />
                </motion.button>
              );
            })}
          </div>
        </div>

        <p className="text-xs text-[#A8611A] font-medium">
          {RATING_LABELS[activeStar]}
        </p>

        <textarea
          rows={compact ? 2 : 3}
          maxLength={BLUEPRINT_LIMITS.commentMax}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder={
            targetType === 'driver'
              ? 'Ceritakan keramahan driver, ketepatan waktu, atau kenyamanan perjalanan...'
              : 'Ceritakan kualitas produk, pelayanan pelapak, atau rasa masakan...'
          }
          className="w-full p-3 text-sm bg-white border border-[#D4DFD1] rounded-xl text-[#15221B] placeholder:text-[#7D8B83] focus:outline-none focus:border-[#135E3A]"
        />

        {feedback && (
          <div
            className={`p-2.5 rounded-lg text-xs flex items-center gap-2 ${
              feedback.type === 'success'
                ? 'bg-[#E6F2EB] text-[#104E30] border border-[#C1E0CE]'
                : 'bg-red-50 text-red-800 border border-red-200'
            }`}
          >
            {feedback.type === 'success' && (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        <div className="flex items-center justify-between gap-3">
          <span className="text-[11px] font-mono tabular-nums text-[#6A7870]">
            {comment.length}/{BLUEPRINT_LIMITS.commentMax}
          </span>
          <motion.button
            type="submit"
            whileTap={{ scale: 0.97 }}
            disabled={submitting}
            className="h-9 px-4 text-xs font-semibold text-white bg-[#135E3A] hover:bg-[#0E4A2D] rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            {user ? 'Kirim Ulasan' : 'Masuk Google untuk Ulas'}
          </motion.button>
        </div>
      </form>

      {/* Review List */}
      <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
        {targetReviews.length === 0 ? (
          <p className="text-xs text-[#6A7870] py-3 text-center">
            Jadilah warga pertama yang memberi ulasan untuk {targetName}.
          </p>
        ) : (
          targetReviews.map((rev) => {
            const canDelete =
              Boolean(user && user.uid === rev.authorId) || isSuperAdmin;
            return (
              <div
                key={rev.id}
                className="p-3.5 bg-white border border-[#E6ECE3] rounded-xl space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#15221B] truncate">
                      {rev.authorName}
                    </p>
                    <div className="flex items-center gap-0.5 mt-0.5">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`w-3 h-3 ${
                            s <= rev.rating
                              ? 'fill-[#D97706] text-[#D97706]'
                              : 'text-[#DCE4D9]'
                          }`}
                        />
                      ))}
                      <span className="ml-1 text-[11px] font-mono tabular-nums text-[#526058]">
                        {rev.rating}.0
                      </span>
                    </div>
                  </div>
                  {canDelete && (
                    <button
                      type="button"
                      disabled={deletingId === rev.id}
                      onClick={() => void handleDeleteReview(rev.id)}
                      aria-label="Hapus ulasan"
                      className="p-1.5 text-[#7D8B83] hover:text-red-700 rounded-lg cursor-pointer"
                    >
                      {deletingId === rev.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>
                <p className="text-xs text-[#3A4740] leading-relaxed">
                  {rev.comment}
                </p>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

interface ReviewModalProps {
  target: {
    targetType: ReviewTargetType;
    targetId: string;
    targetName: string;
    orderId?: string;
  } | null;
  onClose: () => void;
  reviews: ReviewRecord[];
  user: User | null;
  isSuperAdmin?: boolean;
  onRequireSignIn: () => void;
  onReviewChanged: () => void;
}

export const ReviewModal: React.FC<ReviewModalProps> = ({
  target,
  onClose,
  reviews,
  user,
  isSuperAdmin,
  onRequireSignIn,
  onReviewChanged,
}) => {
  return (
    <AnimatePresence>
      {target && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-[#0D1A12]/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Ulasan ${target.targetName}`}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-[#DCE4D9] rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#ECF1EA]">
              <div className="flex items-center gap-2 text-[#15221B]">
                <MessageSquare className="w-4 h-4 text-[#135E3A]" />
                <h3 className="text-base font-bold">Rating &amp; Komentar</h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup jendela ulasan"
                className="p-1.5 text-[#526058] hover:text-[#15221B] hover:bg-[#ECF1EA] rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ReviewListAndForm
              targetType={target.targetType}
              targetId={target.targetId}
              targetName={target.targetName}
              orderId={target.orderId}
              reviews={reviews}
              user={user}
              isSuperAdmin={isSuperAdmin}
              onRequireSignIn={onRequireSignIn}
              onReviewChanged={onReviewChanged}
            />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
