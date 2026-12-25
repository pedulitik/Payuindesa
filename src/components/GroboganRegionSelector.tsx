import React, { useCallback, useMemo, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { Loader2 } from 'lucide-react';
import {
  formatGroboganArea,
  GROBOGAN_DISTRICTS,
} from '../data/groboganWilayah';
import { triggerQuotaBannerIfNeeded, type LatLngPoint } from '../types/payuin';

export interface ResolvedGroboganLocation {
  kecamatan: string;
  desa: string;
  label: string;
  location: LatLngPoint | null;
}

interface GroboganRegionSelectorProps {
  kecamatan: string;
  desa: string;
  onChange: (resolved: ResolvedGroboganLocation) => void;
  resolveCoordinates?: boolean;
  compact?: boolean;
  labelPrefix?: string;
}

export const GroboganRegionSelector: React.FC<GroboganRegionSelectorProps> = ({
  kecamatan,
  desa,
  onChange,
  resolveCoordinates = true,
  compact = false,
  labelPrefix = 'Kab. Grobogan',
}) => {
  const placesLib = useMapsLibrary('places');
  const [resolving, setResolving] = useState(false);
  const [resolveNote, setResolveNote] = useState<string | null>(null);
  const requestSeqRef = useRef(0);

  const selectedDistrict = useMemo(
    () => GROBOGAN_DISTRICTS.find((d) => d.kecamatan === kecamatan) ?? null,
    [kecamatan]
  );

  const resolveViaGooglePlaces = useCallback(
    async (nextKec: string, nextDesa: string) => {
      const label = formatGroboganArea(nextKec, nextDesa);
      if (!nextKec) {
        onChange({ kecamatan: '', desa: '', label: '', location: null });
        setResolveNote(null);
        return;
      }

      if (!resolveCoordinates || !placesLib) {
        onChange({
          kecamatan: nextKec,
          desa: nextDesa,
          label,
          location: null,
        });
        return;
      }

      const seq = ++requestSeqRef.current;
      setResolving(true);
      setResolveNote(null);

      const queryText = nextDesa
        ? `${nextDesa.replace(/^Kel\.\s*/, 'Kelurahan ')}, Kecamatan ${nextKec}, Kabupaten Grobogan, Jawa Tengah`
        : `Kecamatan ${nextKec}, Kabupaten Grobogan, Jawa Tengah`;

      try {
        const { places } = await placesLib.Place.searchByText({
          textQuery: queryText,
          fields: ['displayName', 'location', 'formattedAddress'],
          language: 'id',
          region: 'ID',
          maxResultCount: 1,
        });

        if (seq !== requestSeqRef.current) return;

        const first = places?.[0];
        const loc = first?.location
          ? { lat: first.location.lat(), lng: first.location.lng() }
          : null;

        if (!loc) {
          setResolveNote(
            'Titik peta otomatis tidak ditemukan; Anda dapat menggeser pin secara manual.'
          );
        }

        onChange({
          kecamatan: nextKec,
          desa: nextDesa,
          label,
          location: loc,
        });
      } catch (err: unknown) {
        if (seq !== requestSeqRef.current) return;
        triggerQuotaBannerIfNeeded(err);
        console.error('Grobogan region lookup failed:', err);
        setResolveNote(
          'Gagal mengarahkan peta otomatis. Anda tetap dapat menggeser pin di peta.'
        );
        onChange({
          kecamatan: nextKec,
          desa: nextDesa,
          label,
          location: null,
        });
      } finally {
        if (seq === requestSeqRef.current) {
          setResolving(false);
        }
      }
    },
    [placesLib, resolveCoordinates, onChange]
  );

  const handleKecamatanChange = (nextKec: string) => {
    void resolveViaGooglePlaces(nextKec, '');
  };

  const handleDesaChange = (nextDesa: string) => {
    void resolveViaGooglePlaces(kecamatan, nextDesa);
  };

  return (
    <div className="space-y-1.5">
      <div
        className={`grid grid-cols-1 ${compact ? 'sm:grid-cols-2 gap-2.5' : 'sm:grid-cols-2 gap-3'}`}
      >
        <div>
          <label className="block text-xs font-semibold text-[#3A4740] mb-1">
            Kecamatan ({labelPrefix})
          </label>
          <select
            value={kecamatan}
            onChange={(e) => handleKecamatanChange(e.target.value)}
            className="w-full h-10 px-3 text-sm bg-white border border-[#D4DCD1] rounded-lg text-[#17211B] focus:outline-none focus:border-[#146C43]"
          >
            <option value="">Pilih Kecamatan...</option>
            {GROBOGAN_DISTRICTS.map((item) => (
              <option key={item.kecamatan} value={item.kecamatan}>
                Kec. {item.kecamatan}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#3A4740] mb-1 flex items-center justify-between">
            <span>Desa / Kelurahan</span>
            {resolving && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#146C43]">
                <Loader2 className="w-3 h-3 animate-spin" />
                Mengarahkan peta...
              </span>
            )}
          </label>
          <select
            value={desa}
            disabled={!selectedDistrict}
            onChange={(e) => handleDesaChange(e.target.value)}
            className="w-full h-10 px-3 text-sm bg-white border border-[#D4DCD1] rounded-lg text-[#17211B] focus:outline-none focus:border-[#146C43] disabled:bg-[#F3F5F2] disabled:text-[#7D8B83]"
          >
            <option value="">
              {selectedDistrict
                ? 'Semua / Pilih Desa...'
                : 'Pilih kecamatan dahulu'}
            </option>
            {selectedDistrict?.desaList.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
      </div>

      {resolveNote && (
        <p className="text-[11px] text-amber-800">{resolveNote}</p>
      )}
    </div>
  );
};
