import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  InfoWindow,
  useMapsLibrary,
  useMap,
  useApiLoadingStatus,
  APILoadingStatus,
} from '@vis.gl/react-google-maps';
import { AppLanguage, LocationInfo } from '../types';
import { getSuggestedCalculationMethod } from '../utils/prayerTimes';
import {
  MapPin,
  Search,
  Navigation,
  Star,
  Crosshair,
  ExternalLink,
  CheckCircle2,
  Loader2,
  RefreshCw,
} from 'lucide-react';

export interface DiscoveredMosque {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  rating?: number;
  userRatingCount?: number;
  distanceKm: number;
}

interface WorldwideMosqueMapProps {
  language: AppLanguage;
  location: LocationInfo;
  onSelectLocation?: (loc: LocationInfo, suggestedMethod?: string) => void;
  compact?: boolean;
  showSearchBar?: boolean;
  showMosqueList?: boolean;
  allowTapToSetLocation?: boolean;
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function checkAndReportQuotaError(err: unknown): boolean {
  const str = String((err as { message?: string })?.message || err || '').toUpperCase();
  if (
    str.includes('429') ||
    str.includes('RESOURCE_EXHAUSTED') ||
    str.includes('OVER_QUERY_LIMIT') ||
    str.includes('OVERQUOTA') ||
    str.includes('QUOTA_EXCEEDED')
  ) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    return true;
  }
  return false;
}

const MapInner: React.FC<WorldwideMosqueMapProps> = ({
  language,
  location,
  onSelectLocation,
  compact = false,
  showSearchBar = true,
  showMosqueList = true,
  allowTapToSetLocation = true,
}) => {
  const isBn = language === 'bn';
  const placesLib = useMapsLibrary('places');
  const map = useMap();
  const apiStatus = useApiLoadingStatus();

  const initialCenterRef = useRef<{ lat: number; lng: number }>({
    lat: location.lat,
    lng: location.lng,
  });
  const [viewportCenter, setViewportCenter] = useState<{ lat: number; lng: number }>({
    lat: location.lat,
    lng: location.lng,
  });
  const [hasPannedAway, setHasPannedAway] = useState(false);
  const [mosques, setMosques] = useState<DiscoveredMosque[]>([]);
  const [selectedMosque, setSelectedMosque] = useState<DiscoveredMosque | null>(null);
  const [isLoadingMosques, setIsLoadingMosques] = useState(false);
  const [isSearchingPlace, setIsSearchingPlace] = useState(false);
  const [isUpdatingCoord, setIsUpdatingCoord] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [quotaHalted, setQuotaHalted] = useState(false);
  const [mapNotice, setMapNotice] = useState<string | null>(null);

  const lastFetchKeyRef = useRef<string>('');
  const lastFetchedPointRef = useRef<{ lat: number; lng: number }>({
    lat: location.lat,
    lng: location.lng,
  });

  // Smoothly pan camera only when the active location coordinates change externally
  useEffect(() => {
    if (!map) return;
    map.panTo({ lat: location.lat, lng: location.lng });
    setViewportCenter({ lat: location.lat, lng: location.lng });
    setHasPannedAway(false);
  }, [map, location.lat, location.lng]);

  const fetchNearbyMosques = useCallback(
    async (targetLat: number, targetLng: number, force = false) => {
      if (!placesLib || quotaHalted) return;
      const key = `${targetLat.toFixed(3)},${targetLng.toFixed(3)}`;
      if (!force && lastFetchKeyRef.current === key) return;
      lastFetchKeyRef.current = key;
      lastFetchedPointRef.current = { lat: targetLat, lng: targetLng };
      setHasPannedAway(false);

      setIsLoadingMosques(true);
      setMapNotice(null);

      try {
        const PlaceCls = placesLib.Place as unknown as {
          searchNearby?: (req: Record<string, unknown>) => Promise<{ places?: any[] }>;
          searchByText?: (req: Record<string, unknown>) => Promise<{ places?: any[] }>;
        };

        let rawPlaces: any[] = [];
        if (typeof PlaceCls?.searchNearby === 'function') {
          try {
            const nearbyRes = await PlaceCls.searchNearby({
              fields: ['id', 'displayName', 'location', 'formattedAddress', 'rating', 'userRatingCount'],
              locationRestriction: {
                center: { lat: targetLat, lng: targetLng },
                radius: 5000,
              },
              includedPrimaryTypes: ['mosque'],
              maxResultCount: 15,
              rankPreference: 'POPULARITY',
              language: isBn ? 'bn' : 'en',
            });
            rawPlaces = nearbyRes?.places || [];
          } catch (nearbyErr) {
            if (checkAndReportQuotaError(nearbyErr)) {
              setQuotaHalted(true);
              return;
            }
          }
        }

        // Fallback to Places searchByText if nearby returned empty or unsupported
        if (rawPlaces.length === 0 && typeof PlaceCls?.searchByText === 'function') {
          const textRes = await PlaceCls.searchByText({
            textQuery: 'mosque masjid',
            fields: ['id', 'displayName', 'location', 'formattedAddress', 'rating', 'userRatingCount'],
            locationBias: {
              center: { lat: targetLat, lng: targetLng },
              radius: 7500,
            },
            maxResultCount: 15,
            language: isBn ? 'bn' : 'en',
          });
          rawPlaces = textRes?.places || [];
        }

        // Normalize and deduplicate stacked centroid coordinates so pins don't all pile on 1 spot
        const seenCoords = new Set<string>();
        const normalized: DiscoveredMosque[] = rawPlaces
          .map((p, idx) => {
            const loc = p.location;
            const pLat = typeof loc?.lat === 'function' ? loc.lat() : Number(loc?.lat);
            const pLng = typeof loc?.lng === 'function' ? loc.lng() : Number(loc?.lng);
            if (!Number.isFinite(pLat) || !Number.isFinite(pLng)) return null;

            const coordKey = `${pLat.toFixed(4)},${pLng.toFixed(4)}`;
            if (seenCoords.has(coordKey)) return null;
            seenCoords.add(coordKey);

            const name =
              typeof p.displayName === 'string'
                ? p.displayName
                : p.displayName?.text || (isBn ? 'মসজিদ' : 'Mosque');

            return {
              id: p.id || `mosque_${idx}_${pLat.toFixed(4)}`,
              name,
              address: p.formattedAddress || `${pLat.toFixed(4)}, ${pLng.toFixed(4)}`,
              lat: pLat,
              lng: pLng,
              rating: typeof p.rating === 'number' ? p.rating : undefined,
              userRatingCount: typeof p.userRatingCount === 'number' ? p.userRatingCount : undefined,
              distanceKm: haversineKm(targetLat, targetLng, pLat, pLng),
            } as DiscoveredMosque;
          })
          .filter((x): x is DiscoveredMosque => Boolean(x))
          .sort((a, b) => a.distanceKm - b.distanceKm);

        setMosques(normalized);
        if (normalized.length === 0) {
          setMapNotice(
            isBn
              ? 'এই স্থানের ৫ কি.মি.-এর মধ্যে কোনো মসজিদের তথ্য পাওয়া যায়নি। ম্যাপ জুম-আউট বা শহর সার্চ করুন।'
              : 'No mosques found within 5 km here. Try searching another city or panning the map.'
          );
        }
      } catch (err) {
        if (checkAndReportQuotaError(err)) {
          setQuotaHalted(true);
        } else {
          setMapNotice(
            isBn
              ? 'আশেপাশের মসজিদ লোড করতে সমস্যা হয়েছে। অনুগ্রহ করে পরে চেষ্টা করুন।'
              : 'Unable to load nearby mosques right now.'
          );
        }
      } finally {
        setIsLoadingMosques(false);
      }
    },
    [placesLib, quotaHalted, isBn]
  );

  // Trigger initial mosque fetch when placesLib becomes ready or active location changes
  useEffect(() => {
    if (placesLib) {
      fetchNearbyMosques(location.lat, location.lng);
    }
  }, [placesLib, location.lat, location.lng, fetchNearbyMosques]);

  const applyCoordinatesAsActiveLocation = async (targetLat: number, targetLng: number, labelHint?: string) => {
    if (!onSelectLocation) return;
    setIsUpdatingCoord(true);
    try {
      const resp = await fetch('/api/maps/reverse-geocode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lat: targetLat, lng: targetLng, language }),
      });
      if (resp.status === 429) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        setQuotaHalted(true);
        return;
      }
      if (resp.ok) {
        const data = await resp.json();
        if (data?.quotaExceeded) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          setQuotaHalted(true);
        }
        if (data?.location) {
          onSelectLocation(data.location, data.calculationMethod);
          map?.panTo({ lat: targetLat, lng: targetLng });
          return;
        }
      }
    } catch {
      // Fallback below
    } finally {
      setIsUpdatingCoord(false);
    }

    const fallbackLoc: LocationInfo = {
      name: labelHint || `${targetLat.toFixed(3)}, ${targetLng.toFixed(3)}`,
      nameBn: labelHint || `${targetLat.toFixed(3)}, ${targetLng.toFixed(3)}`,
      nameAr: labelHint || `${targetLat.toFixed(3)}, ${targetLng.toFixed(3)}`,
      lat: targetLat,
      lng: targetLng,
      country: 'International',
      utcOffsetMinutes: Math.round(targetLng / 15) * 60,
      isMapsVerified: true,
    };
    onSelectLocation(fallbackLoc, getSuggestedCalculationMethod(undefined, fallbackLoc.country));
    map?.panTo({ lat: targetLat, lng: targetLng });
  };

  const handleWorldwideSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q || quotaHalted) return;

    setIsSearchingPlace(true);
    setMapNotice(null);
    try {
      const resp = await fetch('/api/maps/geocode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q, language }),
      });
      if (resp.status === 429) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        setQuotaHalted(true);
        return;
      }
      if (resp.ok) {
        const data = await resp.json();
        const first = Array.isArray(data?.results) ? data.results[0] : null;
        if (first) {
          map?.panTo({ lat: first.lat, lng: first.lng });
          map?.setZoom(14);
          setViewportCenter({ lat: first.lat, lng: first.lng });
          setSelectedMosque(null);
          if (onSelectLocation) {
            onSelectLocation(first, first.calculationMethod);
          }
          fetchNearbyMosques(first.lat, first.lng, true);
          return;
        }
      }

      // Fallback via Places searchByText
      const PlaceCls = placesLib?.Place as unknown as {
        searchByText?: (req: Record<string, unknown>) => Promise<{ places?: any[] }>;
      };
      if (typeof PlaceCls?.searchByText === 'function') {
        const textRes = await PlaceCls.searchByText({
          textQuery: q,
          fields: ['id', 'displayName', 'location', 'formattedAddress'],
          maxResultCount: 1,
          language: isBn ? 'bn' : 'en',
        });
        const top = textRes?.places?.[0];
        if (top?.location) {
          const tLat = typeof top.location.lat === 'function' ? top.location.lat() : Number(top.location.lat);
          const tLng = typeof top.location.lng === 'function' ? top.location.lng() : Number(top.location.lng);
          if (Number.isFinite(tLat) && Number.isFinite(tLng)) {
            map?.panTo({ lat: tLat, lng: tLng });
            map?.setZoom(14);
            setViewportCenter({ lat: tLat, lng: tLng });
            const nameStr = typeof top.displayName === 'string' ? top.displayName : top.displayName?.text || q;
            await applyCoordinatesAsActiveLocation(tLat, tLng, nameStr);
            fetchNearbyMosques(tLat, tLng, true);
            return;
          }
        }
      }

      setMapNotice(isBn ? `"${q}" খুঁজে পাওয়া যায়নি` : `No location found for "${q}"`);
    } catch (err) {
      if (checkAndReportQuotaError(err)) {
        setQuotaHalted(true);
      } else {
        setMapNotice(isBn ? 'অনুসন্ধান ব্যর্থ হয়েছে' : 'Search failed');
      }
    } finally {
      setIsSearchingPlace(false);
    }
  };

  if (apiStatus === APILoadingStatus.AUTH_FAILURE || apiStatus === APILoadingStatus.FAILED) {
    return (
      <div className="p-4 rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#D7E9E7] dark:border-[#13545A] space-y-2.5 text-xs">
        <p className="font-bold text-[#083B40] dark:text-white">
          {isBn
            ? 'এই ব্রাউজার ফ্রেমে ইন্টারেক্টিভ ম্যাপ লোড করা যায়নি।'
            : 'Interactive map could not load in this browser context.'}
        </p>
        <a
          href={`https://www.google.com/maps/search/?api=1&query=mosque+near+${location.lat},${location.lng}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0F5F62] text-white font-bold"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          <span>{isBn ? 'গুগল ম্যাপসে নিকটবর্তী মসজিদ খুলুন' : 'Open Nearby Mosques in Google Maps'}</span>
        </a>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {showSearchBar && (
        <form onSubmit={handleWorldwideSearch} className="flex gap-1.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#0F5F62] dark:text-[#B9E2DD] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isBn
                  ? 'বিশ্বের যেকোনো শহর, মসজিদ বা ঠিকানা খুঁজুন (যেমন: London, Makkah, Tokyo)...'
                  : 'Search any city, mosque or address worldwide...'
              }
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#D7E9E7] dark:border-[#13545A] text-xs sm:text-sm text-[#123234] dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-[#0F5F62]"
            />
          </div>
          <button
            type="submit"
            disabled={isSearchingPlace || quotaHalted}
            className="px-3.5 py-2.5 rounded-xl bg-[#0F5F62] hover:bg-[#083B40] disabled:opacity-50 text-white text-xs font-bold shrink-0 cursor-pointer flex items-center gap-1.5"
          >
            {isSearchingPlace ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
            <span>{isBn ? 'খুঁজুন' : 'Find'}</span>
          </button>
        </form>
      )}

      {/* Interactive Worldwide Google Map (uncontrolled camera so dragging, zooming & panning work smoothly) */}
      <div className={`relative w-full ${compact ? 'h-[260px]' : 'h-[310px] sm:h-[360px]'} rounded-2xl overflow-hidden border border-[#D7E9E7] dark:border-[#13545A] shadow-xs bg-[#F3FAF9] dark:bg-[#083B40]`}>
        <GoogleMap
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          defaultCenter={initialCenterRef.current}
          defaultZoom={14}
          gestureHandling="greedy"
          disableDefaultUI={false}
          zoomControl={true}
          mapTypeControl={false}
          streetViewControl={false}
          fullscreenControl={true}
          onCameraChanged={(ev) => {
            const c = ev.detail?.center;
            if (!c) return;
            setViewportCenter({ lat: c.lat, lng: c.lng });
            const movedKm = haversineKm(
              lastFetchedPointRef.current.lat,
              lastFetchedPointRef.current.lng,
              c.lat,
              c.lng
            );
            if (movedKm > 0.6) {
              setHasPannedAway(true);
            }
          }}
          onClick={(ev) => {
            if (!allowTapToSetLocation || !ev.detail?.latLng) return;
            const clickedLat = ev.detail.latLng.lat;
            const clickedLng = ev.detail.latLng.lng;
            setSelectedMosque(null);
            if (onSelectLocation) {
              applyCoordinatesAsActiveLocation(clickedLat, clickedLng);
            }
          }}
          style={{ width: '100%', height: '100%' }}
        >
          {/* Active Location Marker */}
          <AdvancedMarker
            position={{ lat: location.lat, lng: location.lng }}
            title={isBn ? location.nameBn : location.name}
          >
            <div className="flex flex-col items-center">
              <div className="w-8 h-8 rounded-full bg-amber-500 border-2 border-white shadow-lg flex items-center justify-center text-white">
                <Crosshair className="w-4 h-4" />
              </div>
              <span className="mt-0.5 px-1.5 py-0.5 rounded bg-slate-900/85 text-white text-[9px] font-bold shadow whitespace-nowrap max-w-[120px] truncate">
                {isBn ? location.nameBn : location.name}
              </span>
            </div>
          </AdvancedMarker>

          {/* Discovered Nearby Mosque Markers */}
          {mosques.map((mosque) => (
            <AdvancedMarker
              key={mosque.id}
              position={{ lat: mosque.lat, lng: mosque.lng }}
              title={mosque.name}
              onClick={() => setSelectedMosque(mosque)}
            >
              <div
                className={`w-8 h-8 rounded-full border-2 border-white shadow-md flex items-center justify-center text-sm transition-transform cursor-pointer ${
                  selectedMosque?.id === mosque.id
                    ? 'bg-emerald-600 scale-125 ring-4 ring-emerald-400/40'
                    : 'bg-[#0F5F62] hover:scale-110'
                }`}
              >
                <span role="img" aria-label="mosque">🕌</span>
              </div>
            </AdvancedMarker>
          ))}

          {/* Interactive Mosque InfoWindow */}
          {selectedMosque && (
            <InfoWindow
              position={{ lat: selectedMosque.lat, lng: selectedMosque.lng }}
              onCloseClick={() => setSelectedMosque(null)}
            >
              <div className="p-1 max-w-[230px] text-slate-900 space-y-1.5">
                <h5 className="text-xs font-bold leading-snug">{selectedMosque.name}</h5>
                <p className="text-[10.5px] text-slate-600 leading-snug">{selectedMosque.address}</p>
                <div className="flex items-center gap-2 text-[10px] font-semibold text-[#0F5F62]">
                  <span>
                    {selectedMosque.distanceKm < 1
                      ? `${Math.round(selectedMosque.distanceKm * 1000)} m`
                      : `${selectedMosque.distanceKm.toFixed(2)} km`}
                  </span>
                  {selectedMosque.rating && (
                    <span className="inline-flex items-center gap-0.5 text-amber-600">
                      <Star className="w-3 h-3 fill-current" />
                      {selectedMosque.rating.toFixed(1)}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1 pt-1">
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${selectedMosque.lat},${selectedMosque.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2 py-1 rounded-lg bg-[#0F5F62] text-white text-[10px] font-bold inline-flex items-center gap-1"
                  >
                    <Navigation className="w-2.5 h-2.5" />
                    <span>{isBn ? 'দিকনির্দেশনা' : 'Directions'}</span>
                  </a>
                  {onSelectLocation && (
                    <button
                      type="button"
                      onClick={() =>
                        applyCoordinatesAsActiveLocation(
                          selectedMosque.lat,
                          selectedMosque.lng,
                          selectedMosque.name
                        )
                      }
                      className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[10px] font-bold cursor-pointer"
                    >
                      {isBn ? 'এখানে সেট' : 'Set Here'}
                    </button>
                  )}
                </div>
              </div>
            </InfoWindow>
          )}
        </GoogleMap>

        {/* Top-left floating refresh/mosque count & Search This Area controls */}
        <div className="absolute top-2.5 left-2.5 z-10 flex items-center gap-1.5 flex-wrap max-w-[calc(100%-56px)]">
          <button
            type="button"
            onClick={() => fetchNearbyMosques(viewportCenter.lat, viewportCenter.lng, true)}
            disabled={isLoadingMosques || quotaHalted}
            className="px-2.5 py-1.5 rounded-xl bg-white/95 dark:bg-[#083B40]/95 text-[#0F5F62] dark:text-[#B9E2DD] text-[10.5px] font-bold shadow-md border border-[#D7E9E7] dark:border-[#13545A] flex items-center gap-1.5 cursor-pointer"
          >
            {isLoadingMosques ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <RefreshCw className="w-3 h-3" />
            )}
            <span>
              {isLoadingMosques
                ? isBn ? 'মসজিদ খুঁজছে...' : 'Finding mosques...'
                : isBn ? `${mosques.length}টি নিকটবর্তী মসজিদ` : `${mosques.length} nearby mosques`}
            </span>
          </button>

          {hasPannedAway && !isLoadingMosques && (
            <button
              type="button"
              onClick={() => fetchNearbyMosques(viewportCenter.lat, viewportCenter.lng, true)}
              className="px-2.5 py-1.5 rounded-xl bg-[#0F5F62] hover:bg-[#083B40] text-white text-[10.5px] font-bold shadow-md flex items-center gap-1 cursor-pointer"
            >
              <Search className="w-3 h-3" />
              <span>{isBn ? 'এই এলাকায় খুঁজুন' : 'Search this area'}</span>
            </button>
          )}
        </div>

        {isUpdatingCoord && (
          <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-10 px-3 py-1.5 rounded-full bg-slate-900/90 text-white text-[11px] font-bold flex items-center gap-1.5 shadow-lg">
            <Loader2 className="w-3 h-3 animate-spin" />
            <span>{isBn ? 'অবস্থান আপডেট হচ্ছে...' : 'Updating location...'}</span>
          </div>
        )}
      </div>

      {allowTapToSetLocation && onSelectLocation && (
        <p className="text-[10.5px] text-[#5E7475] dark:text-[#B9E2DD]/80 flex items-center gap-1">
          <MapPin className="w-3 h-3 shrink-0 text-[#0F5F62] dark:text-[#B9E2DD]" />
          <span>
            {isBn
              ? 'ম্যাপ ঘুরিয়ে বা যেকোনো স্থানে ট্যাপ করে লোকেশন পরিবর্তন করুন, অথবা মসজিদের পিনে ট্যাপ করে দিকনির্দেশনা দেখুন।'
              : 'Drag/zoom anywhere or tap the map to set active prayer location, or tap any mosque pin for details & directions.'}
          </span>
        </p>
      )}

      {mapNotice && (
        <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 text-[11px] text-amber-800 dark:text-amber-200">
          {mapNotice}
        </div>
      )}

      {/* Nearby Mosques Scrollable Directory */}
      {showMosqueList && mosques.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-bold text-[#0F5F62] dark:text-[#B9E2DD]">
            <span>{isBn ? 'নিকটবর্তী মসজিদসমূহ (Google Maps লাইভ)' : 'Nearby Mosques (Live Worldwide Data)'}</span>
            <span className="font-mono text-[10px] opacity-80">{mosques.length}</span>
          </div>

          <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
            {mosques.map((mosque) => (
              <div
                key={mosque.id}
                onClick={() => {
                  setSelectedMosque(mosque);
                  map?.panTo({ lat: mosque.lat, lng: mosque.lng });
                  if (map && (map.getZoom() || 14) < 15) {
                    map.setZoom(15);
                  }
                }}
                className={`p-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                  selectedMosque?.id === mosque.id
                    ? 'bg-[#F3FAF9] dark:bg-[#083B40] border-[#0F5F62] dark:border-[#B9E2DD]'
                    : 'bg-white dark:bg-[#0C454B]/70 border-[#D7E9E7] dark:border-[#13545A] hover:border-[#0F5F62]/50'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-bold text-[#123234] dark:text-white truncate max-w-full">
                      {mosque.name}
                    </span>
                    {mosque.rating && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-300 shrink-0">
                        <Star className="w-2.5 h-2.5 fill-current" />
                        {mosque.rating.toFixed(1)}
                      </span>
                    )}
                  </div>
                  <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {mosque.address}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="px-2 py-0.5 rounded-lg bg-[#F3FAF9] dark:bg-[#083B40] text-[#0F5F62] dark:text-[#B9E2DD] font-mono text-[10px] font-bold">
                    {mosque.distanceKm < 1
                      ? `${Math.round(mosque.distanceKm * 1000)}m`
                      : `${mosque.distanceKm.toFixed(1)}km`}
                  </span>
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${mosque.lat},${mosque.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="w-8 h-8 rounded-lg bg-[#0F5F62] hover:bg-[#083B40] text-white flex items-center justify-center shrink-0"
                    title={isBn ? 'গুগল ম্যাপে রাস্তা দেখুন' : 'Directions'}
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export const WorldwideMosqueMap: React.FC<WorldwideMosqueMapProps> = (props) => {
  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
  const isBn = props.language === 'bn';

  if (!apiKey) {
    return (
      <div className="p-4 rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#D7E9E7] dark:border-[#13545A] text-xs text-[#123234] dark:text-[#B9E2DD] flex items-center gap-2">
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        <span>
          {isBn
            ? 'Google Maps কী কনফিগার করা হয়নি। স্থানাঙ্ক অনুযায়ী নামাজের সময় নির্ণয় সক্রিয় আছে।'
            : 'Google Maps key is not configured. Worldwide astronomical prayer timing remains active.'}
        </span>
      </div>
    );
  }

  return (
    <APIProvider apiKey={apiKey} language={isBn ? 'bn' : 'en'}>
      <MapInner {...props} />
    </APIProvider>
  );
};

export default WorldwideMosqueMap;
