import { useEffect, useRef } from 'react';
import { useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import {
  triggerQuotaBannerIfNeeded,
  type LatLngPoint,
  type RouteSummary,
} from '../types/payuin';

interface RouteOverlayProps {
  origin: LatLngPoint | null;
  destination: LatLngPoint | null;
  travelMode?: google.maps.TravelModeString;
  strokeColor?: string;
  onRouteSummary?: (summary: RouteSummary | null) => void;
  onRouteError?: (message: string | null) => void;
  onLoadingChange?: (loading: boolean) => void;
}

type ComputeRoutesPromise = ReturnType<
  typeof google.maps.routes.Route.computeRoutes
>;

function serializePoint(pt: LatLngPoint | null): string {
  if (!pt) return '';
  return `${pt.lat.toFixed(5)},${pt.lng.toFixed(5)}`;
}

// Computes routes via modern google.maps.routes.Route.computeRoutes (Routes API)
// Documentation: https://developers.google.com/maps/documentation/javascript/routes?utm_campaign=gmp_mcp_codeassist_v1_aistudio
export function RouteOverlay({
  origin,
  destination,
  travelMode = 'DRIVING',
  strokeColor = '#146C43',
  onRouteSummary,
  onRouteError,
  onLoadingChange,
}: RouteOverlayProps) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{
    key: string;
    promise: ComputeRoutesPromise;
  } | null>(null);

  const originRef = useRef(origin);
  const destinationRef = useRef(destination);
  const onRouteSummaryRef = useRef(onRouteSummary);
  const onRouteErrorRef = useRef(onRouteError);
  const onLoadingChangeRef = useRef(onLoadingChange);

  useEffect(() => {
    originRef.current = origin;
    destinationRef.current = destination;
    onRouteSummaryRef.current = onRouteSummary;
    onRouteErrorRef.current = onRouteError;
    onLoadingChangeRef.current = onLoadingChange;
  });

  const originKey = serializePoint(origin);
  const destinationKey = serializePoint(destination);

  useEffect(() => {
    if (!originKey || !destinationKey) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;
      inFlightRef.current = null;
      onRouteSummaryRef.current?.(null);
      onRouteErrorRef.current?.(null);
      onLoadingChangeRef.current?.(false);
      return;
    }

    if (!routesLib || !map) {
      return;
    }

    const requestKey = `${originKey}->${destinationKey}:${travelMode}`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      onLoadingChangeRef.current?.(false);
      return;
    }

    let cancelled = false;
    let activePromise: ComputeRoutesPromise;

    if (inFlightRef.current?.key === requestKey) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: originRef.current!,
        destination: destinationRef.current!,
        travelMode,
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      };

      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    onRouteErrorRef.current?.(null);
    onLoadingChangeRef.current?.(true);

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        onLoadingChangeRef.current?.(false);

        if (!routes || routes.length === 0) {
          onRouteSummaryRef.current?.(null);
          onRouteErrorRef.current?.('Rute jalan tidak ditemukan untuk titik ini.');
          return;
        }

        const primaryRoute = routes[0];
        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor,
            strokeOpacity: 0.92,
            strokeWeight: 6,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport, 64);
        }

        onRouteSummaryRef.current?.({
          distanceMeters: primaryRoute.distanceMeters ?? 0,
          durationMillis: primaryRoute.durationMillis ?? 0,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        onLoadingChangeRef.current?.(false);
        onRouteSummaryRef.current?.(null);
        triggerQuotaBannerIfNeeded(err);
        console.error('Error computing routes:', err);
        onRouteErrorRef.current?.(
          'Gagal menghitung rute Google Maps. Coba pilih titik lain.'
        );
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originKey, destinationKey, travelMode, strokeColor]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}
