import React, { useCallback, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { Loader2, MapPin, Search, X } from 'lucide-react';
import { useAutocompleteSuggestions } from '../hooks/useAutocompleteSuggestions';
import { triggerQuotaBannerIfNeeded, type LatLngPoint } from '../types/payuin';

export interface SelectedPlaceValue {
  label: string;
  address: string;
  location: LatLngPoint;
  placeId?: string;
}

interface PlaceSearchInputProps {
  label?: string;
  placeholder: string;
  value: string;
  onChangeText: (text: string) => void;
  onSelectPlace: (place: SelectedPlaceValue) => void;
  biasCenter?: LatLngPoint | null;
  id?: string;
}

export const PlaceSearchInput: React.FC<PlaceSearchInputProps> = ({
  label,
  placeholder,
  value,
  onChangeText,
  onSelectPlace,
  biasCenter,
  id,
}) => {
  const placesLib = useMapsLibrary('places');
  const [isOpen, setIsOpen] = useState(false);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const { suggestions, isLoading, error, retry, resetSession } =
    useAutocompleteSuggestions(isOpen ? value : '', biasCenter);

  const handleSelect = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      const pred = suggestion.placePrediction;
      if (!placesLib || !pred) return;

      setResolvingId(pred.placeId ?? pred.text.text);
      const place = pred.toPlace();

      try {
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location'],
        });

        const loc = place.location;
        if (loc) {
          const displayLabel =
            place.displayName || pred.mainText?.text || pred.text.text;
          const fullAddress = place.formattedAddress || pred.text.text;
          onChangeText(displayLabel);
          onSelectPlace({
            label: displayLabel,
            address: fullAddress,
            location: { lat: loc.lat(), lng: loc.lng() },
            placeId: place.id,
          });
        }
        setIsOpen(false);
        resetSession();
      } catch (err: unknown) {
        triggerQuotaBannerIfNeeded(err);
        console.error('Failed to fetch place fields:', err);
      } finally {
        setResolvingId(null);
      }
    },
    [placesLib, onChangeText, onSelectPlace, resetSession]
  );

  return (
    <div ref={containerRef} className="relative w-full">
      {label && (
        <label
          htmlFor={id}
          className="block text-xs font-semibold text-[#3A4740] mb-1.5"
        >
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        <Search
          className="w-4 h-4 text-[#6A7870] absolute left-3.5 pointer-events-none"
          aria-hidden="true"
        />
        <input
          id={id}
          type="text"
          value={value}
          onFocus={() => setIsOpen(true)}
          onBlur={() => {
            window.setTimeout(() => setIsOpen(false), 180);
          }}
          onChange={(e) => {
            onChangeText(e.target.value);
            setIsOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setIsOpen(false);
            }
          }}
          placeholder={placeholder}
          autoComplete="off"
          className="w-full h-11 pl-10 pr-9 text-sm bg-white border border-[#D4DCD1] rounded-lg text-[#17211B] placeholder:text-[#7D8B83] focus:outline-none focus:border-[#146C43] focus:ring-2 focus:ring-[#146C43]/15 transition-colors"
        />
        {isLoading || resolvingId ? (
          <Loader2
            className="w-4 h-4 text-[#146C43] animate-spin absolute right-3"
            aria-label="Mencari lokasi"
          />
        ) : (
          value.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onChangeText('');
                resetSession();
              }}
              aria-label="Hapus pencarian"
              className="absolute right-2.5 p-1 text-[#6A7870] hover:text-[#17211B] rounded cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )
        )}
      </div>

      {isOpen && error && (
        <div
          role="alert"
          className="absolute z-30 left-0 right-0 mt-1.5 p-3 bg-white border border-amber-200 rounded-lg shadow-md text-xs text-amber-900 flex items-center justify-between gap-2"
        >
          <span>Gagal memuat saran alamat.</span>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              retry();
            }}
            className="font-semibold text-[#146C43] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {isOpen && suggestions.length > 0 && (
        <ul className="absolute z-30 left-0 right-0 mt-1.5 bg-white border border-[#D4DCD1] rounded-lg shadow-lg max-h-64 overflow-y-auto divide-y divide-[#EFF2EE]">
          {suggestions.map((suggestion) => {
            const pred = suggestion.placePrediction;
            if (!pred) return null;
            const key = pred.placeId || pred.text.text;
            const mainText = pred.mainText?.text || pred.text.text;
            const secondaryText = pred.secondaryText?.text || '';

            return (
              <li key={key}>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    void handleSelect(suggestion);
                  }}
                  className="w-full text-left px-3.5 py-2.5 hover:bg-[#F3F6F2] transition-colors flex items-start gap-2.5 cursor-pointer"
                >
                  <MapPin
                    className="w-4 h-4 text-[#146C43] mt-0.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-[#17211B] truncate">
                      {mainText}
                    </span>
                    {secondaryText && (
                      <span className="block text-xs text-[#5E6D64] truncate mt-0.5">
                        {secondaryText}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
