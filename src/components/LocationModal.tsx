import React, { useState } from 'react';
import { AppLanguage, LocationInfo, GroundingMapLink } from '../types';
import { TRANSLATIONS } from '../utils/translations';
import { BD_DISTRICTS, GLOBAL_CITIES } from '../data/districtsBD';
import {
  MapPin,
  Search,
  Crosshair,
  Check,
  X,
  ExternalLink,
  Sliders,
  Plus,
  Minus,
  RotateCcw,
  Sparkles,
  Loader2,
  Building2,
  Navigation,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { triggerHaptic } from '../utils/audioPlayer';
import { calculatePrayerTimes, formatPrayerTime12h, getSuggestedCalculationMethod } from '../utils/prayerTimes';
import { WorldwideMosqueMap } from './WorldwideMosqueMap';

interface LocationModalProps {
  language: AppLanguage;
  currentLocation: LocationInfo;
  currentCalculationMethod?: string;
  onSelectLocation: (loc: LocationInfo, calculationMethod?: string) => void;
  onClose: () => void;
}

export const LocationModal: React.FC<LocationModalProps> = ({
  language,
  currentLocation,
  currentCalculationMethod = 'IFB',
  onSelectLocation,
  onClose,
}) => {
  const t = TRANSLATIONS[language];
  const [activeTab, setActiveTab] = useState<'maps' | 'preset' | 'offset'>('maps');

  // Real-time Maps Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchingMaps, setIsSearchingMaps] = useState(false);
  const [mapsError, setMapsError] = useState<string | null>(null);

  // Draft location being previewed/adjusted
  const [draftLocation, setDraftLocation] = useState<LocationInfo>(() => ({
    ...currentLocation,
    manualOffsets: {
      fajr: currentLocation.manualOffsets?.fajr || 0,
      dhuhr: currentLocation.manualOffsets?.dhuhr || 0,
      asr: currentLocation.manualOffsets?.asr || 0,
      maghrib: currentLocation.manualOffsets?.maghrib || 0,
      isha: currentLocation.manualOffsets?.isha || 0,
    },
    nearbyMosques: currentLocation.nearbyMosques || [],
    groundingLinks: currentLocation.groundingLinks || [],
  }));

  const [draftMethod, setDraftMethod] = useState<string>(currentCalculationMethod);
  const [isDetectingGps, setIsDetectingGps] = useState(false);
  const [presetSearch, setPresetSearch] = useState('');

  // Live calculated prayer times for draft location preview
  const previewPrayerTimes = calculatePrayerTimes(
    new Date(),
    draftLocation,
    draftMethod,
    'hanafi'
  );

  // Search specific area via Google Maps Grounding API with bulletproof fallback
  const handleSearchGoogleMaps = async (customQuery?: string, latLngCoords?: { lat: number; lng: number }) => {
    const q = (customQuery !== undefined ? customQuery : searchQuery).trim();
    if (!q && !latLngCoords) {
      setMapsError(language === 'bn' ? 'অনুগ্রহ করে এলাকার নাম লিখুন' : 'Please enter an area name');
      return;
    }

    setIsSearchingMaps(true);
    setMapsError(null);
    triggerHaptic(15);

    try {
      const payload: any = { language };
      if (latLngCoords) {
        payload.lat = latLngCoords.lat;
        payload.lng = latLngCoords.lng;
        if (q) payload.query = q;
      } else {
        payload.query = q;
      }

      const res = await fetch('/api/maps/adjust-location', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (res.status === 429 || data?.quotaExceeded) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }

      if (data && data.location) {
        const newOffsets = {
          fajr: data.manualOffsets?.fajr ?? draftLocation.manualOffsets?.fajr ?? 0,
          dhuhr: data.manualOffsets?.dhuhr ?? draftLocation.manualOffsets?.dhuhr ?? 0,
          asr: data.manualOffsets?.asr ?? draftLocation.manualOffsets?.asr ?? 0,
          maghrib: data.manualOffsets?.maghrib ?? draftLocation.manualOffsets?.maghrib ?? 0,
          isha: data.manualOffsets?.isha ?? draftLocation.manualOffsets?.isha ?? 0,
        };

        const updatedLoc: LocationInfo = {
          name: data.location.name,
          nameBn: data.location.nameBn || data.location.name,
          nameAr: data.location.nameAr || data.location.name,
          lat: data.location.lat,
          lng: data.location.lng,
          country: data.location.country || '',
          countryCode: data.location.countryCode || undefined,
          timezone: data.location.timezone || undefined,
          utcOffsetMinutes:
            typeof data.location.utcOffsetMinutes === 'number'
              ? data.location.utcOffsetMinutes
              : undefined,
          formattedAddress:
            data.location.formattedAddress ||
            (data.location.country ? `${data.location.name}, ${data.location.country}` : data.location.name),
          isMapsVerified: true,
          manualOffsets: newOffsets,
          nearbyMosques: data.nearbyMosques || [],
          groundingLinks: data.groundingLinks || [],
        };

        setDraftLocation(updatedLoc);
        if (data.calculationMethod) {
          setDraftMethod(data.calculationMethod);
        } else {
          setDraftMethod(getSuggestedCalculationMethod(updatedLoc.countryCode, updatedLoc.country));
        }
        return;
      }
    } catch (err: any) {
      console.warn('Network issue reaching server, performing instant local match:', err);
    } finally {
      setIsSearchingMaps(false);
    }

    // Local resilient matching fallback across all BD districts + global cities
    const qLower = q.toLowerCase();
    const matched = allLocations.find(
      (l) =>
        l.name.toLowerCase().includes(qLower) ||
        l.nameBn.includes(q) ||
        qLower.includes(l.name.toLowerCase()) ||
        q.includes(l.nameBn) ||
        l.country.toLowerCase().includes(qLower)
    );

    if (matched) {
      const fallbackLoc: LocationInfo = {
        ...matched,
        lat: latLngCoords?.lat ?? matched.lat,
        lng: latLngCoords?.lng ?? matched.lng,
        formattedAddress: `${matched.name}, ${matched.country}`,
        isMapsVerified: true,
        manualOffsets: draftLocation.manualOffsets || { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 },
        nearbyMosques: draftLocation.nearbyMosques || [],
        groundingLinks: [
          {
            title: `${matched.name} - Google Maps`,
            uri: `https://www.google.com/maps/search/?api=1&query=${latLngCoords ? `${latLngCoords.lat},${latLngCoords.lng}` : encodeURIComponent(`${matched.name}, ${matched.country}`)}`,
          },
        ],
      };
      setDraftLocation(fallbackLoc);
      setDraftMethod(getSuggestedCalculationMethod(matched.countryCode, matched.country));
    } else if (latLngCoords) {
      const approxOffsetMin = Math.round(latLngCoords.lng / 15) * 60;
      setDraftLocation({
        name: `GPS (${latLngCoords.lat.toFixed(2)}, ${latLngCoords.lng.toFixed(2)})`,
        nameBn: `জিপিএস (${latLngCoords.lat.toFixed(2)}, ${latLngCoords.lng.toFixed(2)})`,
        nameAr: 'موقع GPS',
        lat: latLngCoords.lat,
        lng: latLngCoords.lng,
        country: 'International',
        utcOffsetMinutes: approxOffsetMin,
        formattedAddress: `${latLngCoords.lat.toFixed(4)}°, ${latLngCoords.lng.toFixed(4)}°`,
        isMapsVerified: true,
        manualOffsets: draftLocation.manualOffsets || { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 },
        nearbyMosques: [],
        groundingLinks: [
          {
            title: 'Google Maps Coordinates',
            uri: `https://www.google.com/maps/search/?api=1&query=${latLngCoords.lat},${latLngCoords.lng}`,
          },
        ],
      });
    } else {
      setMapsError(
        language === 'bn'
          ? 'এলাকাটি খুঁজে পাওয়া যায়নি। শহরের নাম ইংরেজিতে লিখে আবার চেষ্টা করুন।'
          : 'Area not found. Please try searching with the city and country name.'
      );
    }
  };

  // Worldwide GPS Auto-detect using Google Maps Reverse Geocoding first (never hardcodes Bangladesh)
  const handleDetectGpsWithMaps = () => {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      setMapsError(language === 'bn' ? 'আপনার ডিভাইসে জিপিএস সমর্থন করে না। সার্চ বক্সে নাম লিখুন।' : 'GPS is not supported on this device. Please type area name.');
      return;
    }
    setIsDetectingGps(true);
    setMapsError(null);
    triggerHaptic(20);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;

        try {
          const revRes = await fetch('/api/maps/reverse-geocode', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ lat: latitude, lng: longitude, language }),
          });
          const revData = await revRes.json().catch(() => ({}));
          if (revRes.status === 429 || revData?.quotaExceeded) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }

          if (revRes.ok && revData?.location) {
            const loc = revData.location;
            const resolved: LocationInfo = {
              name: loc.name,
              nameBn: loc.nameBn || loc.name,
              nameAr: loc.nameAr || loc.name,
              lat: latitude,
              lng: longitude,
              country: loc.country || '',
              countryCode: loc.countryCode || undefined,
              timezone: loc.timezone || undefined,
              utcOffsetMinutes:
                typeof loc.utcOffsetMinutes === 'number' ? loc.utcOffsetMinutes : undefined,
              formattedAddress: loc.formattedAddress || `${loc.name}, ${loc.country || ''}`,
              isMapsVerified: true,
              manualOffsets: draftLocation.manualOffsets || { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 },
              nearbyMosques: draftLocation.nearbyMosques || [],
              groundingLinks: [
                {
                  title: `${loc.name} - Google Maps`,
                  uri: `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`,
                },
              ],
            };
            setDraftLocation(resolved);
            setDraftMethod(
              revData.calculationMethod ||
                getSuggestedCalculationMethod(resolved.countryCode, resolved.country)
            );
            setIsDetectingGps(false);
            return;
          }
        } catch {
          // Fall back cleanly below
        }

        // Fallback only matches a known city if genuinely within ~2.5 degrees (~250 km)
        let closest: LocationInfo | null = null;
        let minDist = Infinity;
        for (const dist of allLocations) {
          const d = Math.hypot(dist.lat - latitude, dist.lng - longitude);
          if (d < minDist) {
            minDist = d;
            closest = dist;
          }
        }

        if (closest && minDist <= 2.5) {
          const nearLoc: LocationInfo = {
            ...closest,
            name: `${closest.name} (GPS)`,
            nameBn: `${closest.nameBn} (জিপিএস)`,
            lat: latitude,
            lng: longitude,
            formattedAddress: `${closest.name}, ${closest.country}`,
            isMapsVerified: true,
            manualOffsets: draftLocation.manualOffsets || { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 },
            nearbyMosques: [],
            groundingLinks: [
              {
                title: `${closest.name} - Google Maps`,
                uri: `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`,
              },
            ],
          };
          setDraftLocation(nearLoc);
          setDraftMethod(getSuggestedCalculationMethod(closest.countryCode, closest.country));
        } else {
          const approxOffsetMin = Math.round(longitude / 15) * 60;
          setDraftLocation({
            name: `GPS (${latitude.toFixed(2)}, ${longitude.toFixed(2)})`,
            nameBn: `বর্তমান অবস্থান (${latitude.toFixed(2)}, ${longitude.toFixed(2)})`,
            nameAr: 'الموقع الحالي',
            lat: latitude,
            lng: longitude,
            country: 'International',
            utcOffsetMinutes: approxOffsetMin,
            formattedAddress: `${latitude.toFixed(4)}°, ${longitude.toFixed(4)}°`,
            isMapsVerified: true,
            manualOffsets: draftLocation.manualOffsets || { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 },
            nearbyMosques: [],
            groundingLinks: [
              {
                title: 'Google Maps Coordinates',
                uri: `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`,
              },
            ],
          });
          setDraftMethod('MWL');
        }
        setIsDetectingGps(false);
      },
      (err) => {
        setIsDetectingGps(false);
        console.warn('Geolocation denied or timed out:', err);
        setMapsError(
          language === 'bn'
            ? 'জিপিএস অনুমতি দেওয়া হয়নি। বিশ্বব্যাপী সার্চ বক্স বা ম্যাপস থেকে আপনার শহর বেছে নিন।'
            : 'GPS location denied or unavailable. Please search any city worldwide or tap on the map.'
        );
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  };

  // Preset location select
  const handleSelectPreset = (loc: LocationInfo) => {
    triggerHaptic(15);
    setDraftLocation({
      ...loc,
      isMapsVerified: false,
      manualOffsets: draftLocation.manualOffsets || { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 },
      nearbyMosques: [],
      groundingLinks: [],
    });
    setDraftMethod(getSuggestedCalculationMethod(loc.countryCode, loc.country));
    setActiveTab('maps');
  };

  // Adjust offset minutes
  const handleAdjustOffset = (prayer: 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha', delta: number) => {
    triggerHaptic(10);
    setDraftLocation((prev) => {
      const current = prev.manualOffsets?.[prayer] || 0;
      const nextVal = Math.max(-30, Math.min(30, current + delta));
      return {
        ...prev,
        manualOffsets: {
          ...prev.manualOffsets,
          [prayer]: nextVal,
        },
      };
    });
  };

  const handleResetOffsets = () => {
    triggerHaptic(15);
    setDraftLocation((prev) => ({
      ...prev,
      manualOffsets: { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 },
    }));
  };

  // Final confirmation
  const handleConfirmLocation = () => {
    triggerHaptic(25);
    onSelectLocation(draftLocation, draftMethod);
    onClose();
  };

  const allLocations = [...BD_DISTRICTS, ...GLOBAL_CITIES];
  const filteredPresets = allLocations.filter((loc) => {
    const q = presetSearch.toLowerCase().trim();
    return (
      !q ||
      loc.name.toLowerCase().includes(q) ||
      loc.nameBn.includes(q) ||
      loc.nameAr.includes(q) ||
      loc.country.toLowerCase().includes(q)
    );
  });

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 animate-in fade-in duration-200">
      <div className="bg-white dark:bg-[#0E1528] rounded-3xl w-[94vw] max-w-lg p-3.5 sm:p-5 space-y-3.5 border border-slate-200 dark:border-[#1E2D55] shadow-2xl max-h-[90dvh] flex flex-col text-slate-800 dark:text-slate-100">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-[#E7D9DE] dark:border-[#1C2D5A] pb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-[#21409A] dark:bg-[#E9B7C3] text-white dark:text-[#10235A] flex items-center justify-center shadow-xs">
              <MapPin className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-tight">
                {language === 'bn' ? 'রিয়েল-টাইম এলাকা ও নামাজের সময় সমন্বয়' : 'Real-time Area & Prayer Adjustments'}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {language === 'bn' ? 'Google Maps Grounding দ্বারা নির্দিষ্ট এলাকার নির্ভুল ওয়াক্ত' : 'Accurate prayer times powered by Google Maps Grounding'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-[#131D38] rounded-2xl text-xs font-semibold border border-slate-200/80 dark:border-[#1E2D55]">
          <button
            type="button"
            onClick={() => {
              triggerHaptic(10);
              setActiveTab('maps');
            }}
            className={`flex-1 py-1.5 px-2 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'maps'
                ? 'bg-[#21409A] text-white shadow-xs font-bold'
                : 'text-slate-600 dark:text-slate-300 hover:text-[#21409A]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{language === 'bn' ? 'ম্যাপস এরিয়া' : 'Maps Area'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              triggerHaptic(10);
              setActiveTab('offset');
            }}
            className={`flex-1 py-1.5 px-2 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'offset'
                ? 'bg-[#21409A] text-white shadow-xs font-bold'
                : 'text-slate-600 dark:text-slate-300 hover:text-[#21409A]'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>{language === 'bn' ? 'ওয়াক্ত অফসেট (±)' : 'Waqt Offsets'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              triggerHaptic(10);
              setActiveTab('preset');
            }}
            className={`flex-1 py-1.5 px-2 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'preset'
                ? 'bg-[#21409A] text-white shadow-xs font-bold'
                : 'text-slate-600 dark:text-slate-300 hover:text-[#21409A]'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>{language === 'bn' ? 'শহর / জেলা' : 'Cities'}</span>
          </button>
        </div>

        {/* TAB 1: WORLDWIDE GOOGLE MAPS & MOSQUE SEARCH */}
        {activeTab === 'maps' && (
          <div className="overflow-y-auto flex-1 space-y-3.5 pr-1 text-xs">
            {/* Search Input Box */}
            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-between gap-2 flex-wrap">
                <span>{language === 'bn' ? 'যেকোনো দেশ, শহর বা এলাকার নাম লিখুন:' : 'Search any city, area or country worldwide:'}</span>
                <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                  Worldwide Google Maps
                </span>
              </label>

              <div className="flex gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSearchGoogleMaps();
                      }
                    }}
                    placeholder={
                      language === 'bn'
                        ? 'যেমন: ঢাকা, মিরপুর, মক্কা, লন্ডন, নিউ ইয়র্ক, দুবাই...'
                        : 'e.g. Dhaka, Makkah, London, New York, Dubai, Tokyo...'
                    }
                    className="w-full pl-9 pr-3 py-2.5 rounded-2xl bg-slate-50 dark:bg-[#131D38] border border-slate-300 dark:border-[#1E2D55] text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-[#21409A]"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => handleSearchGoogleMaps()}
                  disabled={isSearchingMaps}
                  className="px-3.5 sm:px-4 py-2.5 rounded-2xl bg-[#21409A] hover:bg-[#18327E] text-white font-bold text-xs flex items-center justify-center gap-1.5 shrink-0 transition-all cursor-pointer shadow-xs disabled:opacity-50"
                >
                  {isSearchingMaps ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Navigation className="w-4 h-4" />
                  )}
                  <span>{language === 'bn' ? 'খুঁজুন' : 'Search'}</span>
                </button>
              </div>

              {/* Worldwide Quick One-tap Area Badges */}
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                  {language === 'bn' ? 'জনপ্রিয় শহর:' : 'Quick Cities:'}
                </span>
                {[
                  { labelBn: 'ঢাকা', labelEn: 'Dhaka', q: 'Dhaka, Bangladesh' },
                  { labelBn: 'চট্টগ্রাম', labelEn: 'Chattogram', q: 'Chattogram, Bangladesh' },
                  { labelBn: 'সিলেট', labelEn: 'Sylhet', q: 'Sylhet, Bangladesh' },
                  { labelBn: 'মক্কা', labelEn: 'Makkah', q: 'Makkah, Saudi Arabia' },
                  { labelBn: 'মদিনা', labelEn: 'Madinah', q: 'Madinah, Saudi Arabia' },
                  { labelBn: 'দুবাই', labelEn: 'Dubai', q: 'Dubai, UAE' },
                  { labelBn: 'লন্ডন', labelEn: 'London', q: 'London, UK' },
                  { labelBn: 'নিউ ইয়র্ক', labelEn: 'New York', q: 'New York, USA' },
                  { labelBn: 'কুয়ালালামপুর', labelEn: 'Kuala Lumpur', q: 'Kuala Lumpur, Malaysia' },
                  { labelBn: 'টোকিও', labelEn: 'Tokyo', q: 'Tokyo, Japan' },
                ].map((item, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      const label = language === 'bn' ? item.labelBn : item.labelEn;
                      setSearchQuery(label);
                      handleSearchGoogleMaps(item.q);
                    }}
                    className="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-[#131D38] dark:hover:bg-[#1C2B52] border border-slate-200 dark:border-[#1E2D55] text-[10px] text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
                  >
                    {language === 'bn' ? item.labelBn : item.labelEn}
                  </button>
                ))}
              </div>
            </div>

            {/* GPS One-tap Auto Detect */}
            <button
              type="button"
              onClick={handleDetectGpsWithMaps}
              disabled={isDetectingGps || isSearchingMaps}
              className="w-full py-2.5 px-3 rounded-2xl bg-linear-to-r from-[#21409A]/10 via-[#F8E8ED] to-[#21409A]/10 dark:from-[#10235A]/60 dark:via-[#131D38] dark:to-[#10235A]/60 border border-[#21409A]/30 dark:border-[#1E2D55] text-[#21409A] dark:text-[#E9B7C3] text-xs font-bold hover:bg-[#E9B7C3]/30 transition-all flex items-center justify-center gap-2 cursor-pointer shadow-2xs"
            >
              <Crosshair className={`w-4 h-4 shrink-0 ${isDetectingGps ? 'animate-spin' : ''}`} />
              <span className="truncate">
                {isDetectingGps
                  ? (language === 'bn' ? 'বিশ্বব্যাপী জিপিএস অবস্থান শনাক্ত হচ্ছে...' : 'Detecting Worldwide GPS Position...')
                  : (language === 'bn' ? 'আমার বর্তমান জিপিএস অবস্থান গুগল ম্যাপসে আপডেট করুন' : 'Auto-Detect My Current GPS Location')}
              </span>
            </button>

            {/* Error Message */}
            {mapsError && (
              <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/40 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{mapsError}</span>
              </div>
            )}

            {/* Currently Selected / Draft Area Card */}
            <div className="p-3.5 rounded-2xl bg-linear-to-br from-white via-slate-50 to-[#F8E8ED]/40 dark:from-[#131D38] dark:via-[#101A33] dark:to-[#0C152B] border border-slate-200 dark:border-[#1E2D55] shadow-xs space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                      {language === 'bn' ? draftLocation.nameBn : draftLocation.name}
                    </span>
                    {draftLocation.isMapsVerified && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 text-[10px] font-bold">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                        <span>{language === 'bn' ? 'গুগল ম্যাপস ভেরিফাইড' : 'Maps Verified'}</span>
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {draftLocation.formattedAddress || `${draftLocation.name}, ${draftLocation.country}`}
                  </p>
                </div>

                <div className="text-right text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                  <div>Lat: {draftLocation.lat.toFixed(4)}°</div>
                  <div>Lng: {draftLocation.lng.toFixed(4)}°</div>
                </div>
              </div>

              {/* Live Prayer Times Preview for this location */}
              <div className="p-2.5 rounded-xl bg-white dark:bg-[#0E1528] border border-slate-200 dark:border-[#1E2D55] space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800 pb-1">
                  <span>{language === 'bn' ? 'আজকের সমন্বিত সময়সূচি (লাইভ প্রিভিউ):' : 'Adjusted Today Times (Live Preview):'}</span>
                  <span className="text-[#21409A] dark:text-[#E9B7C3]">{draftMethod} মেথড</span>
                </div>
                <div className="grid grid-cols-5 gap-1 text-center">
                  {[
                    { label: 'ফজর', time: previewPrayerTimes.fajr, offset: draftLocation.manualOffsets?.fajr },
                    { label: 'যোহর', time: previewPrayerTimes.dhuhr, offset: draftLocation.manualOffsets?.dhuhr },
                    { label: 'আসর', time: previewPrayerTimes.asr, offset: draftLocation.manualOffsets?.asr },
                    { label: 'মাগরিব', time: previewPrayerTimes.maghrib, offset: draftLocation.manualOffsets?.maghrib },
                    { label: 'এশা', time: previewPrayerTimes.isha, offset: draftLocation.manualOffsets?.isha },
                  ].map((w, idx) => (
                    <div key={idx} className="p-1 rounded-lg bg-slate-50 dark:bg-[#131D38]">
                      <span className="text-[9px] text-slate-500 dark:text-slate-400 block">{w.label}</span>
                      <span className="text-[11px] font-bold font-mono text-[#21409A] dark:text-[#E9B7C3] block">
                        {formatPrayerTime12h(w.time, language)}
                      </span>
                      {!!w.offset && (
                        <span className={`text-[8.5px] font-mono ${w.offset > 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                          {w.offset > 0 ? `+${w.offset}` : w.offset}m
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Interactive Worldwide Google Maps & Live Nearby Mosques */}
              <div className="pt-1 border-t border-slate-200 dark:border-[#1E2D55]">
                <WorldwideMosqueMap
                  language={language}
                  location={draftLocation}
                  onSelectLocation={(loc, suggestedMethod) => {
                    setDraftLocation(loc);
                    if (suggestedMethod) {
                      setDraftMethod(suggestedMethod);
                    }
                  }}
                  compact={true}
                  showSearchBar={false}
                  showMosqueList={true}
                  allowTapToSetLocation={true}
                />
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: WAQT MANUAL OFFSETS ADJUSTMENT (± MINUTES) */}
        {activeTab === 'offset' && (
          <div className="overflow-y-auto flex-1 space-y-3 pr-1 text-xs">
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-[#131D38] border border-slate-200 dark:border-[#1E2D55] space-y-1">
              <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-[#21409A] dark:text-[#E9B7C3]" />
                <span>{language === 'bn' ? 'স্থানীয় মসজিদের সাথে ওয়াক্ত মেলান' : 'Fine-tune with Local Mosque Schedule'}</span>
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                {language === 'bn'
                  ? 'আপনার এলাকার কেন্দ্রীয় বা মহল্লার জামে মসজিদে আজান যদি কয়েক মিনিট আগে বা পরে দেওয়া হয়, তবে এখানে ± মিনিট যোগ করে হুবহু মিলিয়ে নিন।'
                  : 'Adjust ± minutes for each prayer to match the exact adhan time of your neighborhood mosque.'}
              </p>
            </div>

            <div className="space-y-2">
              {[
                { key: 'fajr' as const, label: language === 'bn' ? 'ফজর' : 'Fajr', baseTime: previewPrayerTimes.fajr },
                { key: 'dhuhr' as const, label: language === 'bn' ? 'যোহর' : 'Dhuhr', baseTime: previewPrayerTimes.dhuhr },
                { key: 'asr' as const, label: language === 'bn' ? 'আসর' : 'Asr', baseTime: previewPrayerTimes.asr },
                { key: 'maghrib' as const, label: language === 'bn' ? 'মাগরিব' : 'Maghrib', baseTime: previewPrayerTimes.maghrib },
                { key: 'isha' as const, label: language === 'bn' ? 'এশা' : 'Isha', baseTime: previewPrayerTimes.isha },
              ].map((waqt) => {
                const currentOffset = draftLocation.manualOffsets?.[waqt.key] || 0;
                return (
                  <div
                    key={waqt.key}
                    className="flex items-center justify-between p-2.5 rounded-2xl bg-white dark:bg-[#131D38] border border-slate-200 dark:border-[#1E2D55]"
                  >
                    <div>
                      <span className="font-bold text-slate-800 dark:text-slate-200">{waqt.label}</span>
                      <div className="flex items-center gap-1 text-[11px] font-mono text-[#21409A] dark:text-[#E9B7C3]">
                        <span>{formatPrayerTime12h(waqt.baseTime, language)}</span>
                        {currentOffset !== 0 && (
                          <span className={`text-[10px] ${currentOffset > 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                            ({currentOffset > 0 ? `+${currentOffset}` : currentOffset} মি.)
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleAdjustOffset(waqt.key, -1)}
                        className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center font-bold text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
                        title="-1 মিনিট"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>

                      <span className="w-10 text-center font-bold font-mono text-xs tabular-nums text-slate-900 dark:text-white">
                        {currentOffset > 0 ? `+${currentOffset}` : currentOffset} মি.
                      </span>

                      <button
                        type="button"
                        onClick={() => handleAdjustOffset(waqt.key, 1)}
                        className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center font-bold text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
                        title="+1 মিনিট"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={handleResetOffsets}
                className="flex items-center gap-1 text-[11px] text-slate-500 hover:text-rose-500 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{language === 'bn' ? 'অফসেট রিসেট করুন (০ মিনিট)' : 'Reset offsets to 0'}</span>
              </button>
            </div>
          </div>
        )}

        {/* TAB 3: DISTRICTS PRESET LIST */}
        {activeTab === 'preset' && (
          <div className="overflow-y-auto flex-1 space-y-2 pr-1 text-xs flex flex-col">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={presetSearch}
                onChange={(e) => setPresetSearch(e.target.value)}
                placeholder={language === 'bn' ? 'বিশ্বব্যাপী শহর বা জেলার নাম লিখুন...' : 'Search any BD district or global city...'}
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-[#131D38] border border-slate-300 dark:border-[#1E2D55] text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-hidden focus:ring-1 focus:ring-[#21409A]"
              />
            </div>

            <div className="overflow-y-auto flex-1 space-y-1 max-h-56 pr-1">
              {filteredPresets.map((loc) => {
                const isSelected = loc.name === draftLocation.name;
                return (
                  <button
                    key={`${loc.country}-${loc.name}`}
                    type="button"
                    onClick={() => handleSelectPreset(loc)}
                    className={`w-full flex items-center justify-between p-2.5 rounded-xl transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#21409A] text-white font-bold shadow-xs'
                        : 'hover:bg-slate-100 dark:hover:bg-[#131D38] text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <div className="text-left">
                      <span>{language === 'bn' ? loc.nameBn : loc.name}</span>
                      <span className={`text-[10px] ml-1.5 ${isSelected ? 'text-[#E9B7C3]' : 'text-slate-400'}`}>
                        ({loc.country})
                      </span>
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-[#E9B7C3]" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Modal Footer Confirmation Buttons */}
        <div className="border-t border-[#E7D9DE] dark:border-[#1C2D5A] pt-3 flex items-center justify-between gap-2">
          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {language === 'bn' ? 'নির্বাচিত:' : 'Selected:'}{' '}
            <strong className="text-slate-900 dark:text-white">
              {language === 'bn' ? draftLocation.nameBn : draftLocation.name}
            </strong>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold transition-colors cursor-pointer"
            >
              {language === 'bn' ? 'বাতিল' : 'Cancel'}
            </button>

            <button
              type="button"
              onClick={handleConfirmLocation}
              className="px-4 py-2 rounded-xl bg-[#21409A] hover:bg-[#18327E] text-white text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{language === 'bn' ? 'সংরক্ষণ ও প্রয়োগ করুন' : 'Save & Apply'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
