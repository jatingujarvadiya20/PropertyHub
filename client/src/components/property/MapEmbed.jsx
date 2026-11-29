import { useCallback, useEffect, useRef, useState } from 'react';
import { ExternalLink, LoaderCircle, LocateFixed, MapPin, RotateCcw } from 'lucide-react';
import api from '../../lib/api';
import { cn } from '../../lib/utils';

const MAPS_KEY_EVENT = 'propertyhub:maps-key-changed';
const GEO_DENIED_KEY = 'propertyhub:geolocation-denied';

function readGeoDenied() {
  try {
    return sessionStorage.getItem(GEO_DENIED_KEY) === '1';
  } catch {
    return false;
  }
}

function LocateButton({ locating, current, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={locating}
      aria-label="Use my current location"
      title="Use my current location"
      className="inline-flex items-center gap-1.5 rounded-md bg-white/95 px-2 py-1 text-[10px] font-semibold text-navy-700 shadow-sm backdrop-blur transition hover:text-brand-700 disabled:opacity-70"
    >
      {locating
        ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        : <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />}
      <span className="hidden sm:inline">{current ? 'My location' : 'Locate me'}</span>
    </button>
  );
}

/**
 * Renders a Google Maps embed when the Maps key is switched On, otherwise an
 * OpenStreetMap embed (no key required) with the same marker. The key is read
 * from the API at runtime so the importer switch never reloads the page.
 *
 * With autoLocate enabled, the map asks for browser location when it mounts
 * and centres on the detected position. Browsers require permission and a
 * secure context (HTTPS or localhost) for this to work.
 */
export function MapEmbed({ lat, lng, label, className, zoom = 15, height = 320, autoLocate = false, onLocationChange }) {
  const [key, setKey] = useState(() => import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '');
  const [current, setCurrent] = useState(null);
  const [showCurrent, setShowCurrent] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [denied, setDenied] = useState(readGeoDenied);
  const autoRequested = useRef(false);
  const coordsKey = `${lat}|${lng}`;
  const lastCoordsKey = useRef(coordsKey);
  const onLocationChangeRef = useRef(onLocationChange);

  useEffect(() => {
    onLocationChangeRef.current = onLocationChange;
  }, [onLocationChange]);

  useEffect(() => {
    let active = true;
    const loadKey = async () => {
      try {
        const res = await api.get('/config/maps');
        if (active) setKey(res.data?.data?.key || '');
      } catch {
        if (active) setKey(import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '');
      }
    };
    const onKeyChange = () => loadKey();
    loadKey();
    window.addEventListener(MAPS_KEY_EVENT, onKeyChange);
    return () => {
      active = false;
      window.removeEventListener(MAPS_KEY_EVENT, onKeyChange);
    };
  }, []);

  useEffect(() => {
    if (lastCoordsKey.current === coordsKey) return;
    lastCoordsKey.current = coordsKey;
    setCurrent(null);
    setShowCurrent(false);
    setLocationError('');
  }, [coordsKey]);

  const locate = useCallback(() => {
    autoRequested.current = true;
    if (!navigator.geolocation) {
      setLocationError('This browser does not support location detection.');
      return;
    }

    setLocating(true);
    setLocationError('');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const accuracy = Number.isFinite(coords.accuracy) ? Math.round(coords.accuracy) : null;
        setCurrent({ lat: coords.latitude, lng: coords.longitude, accuracy });
        setShowCurrent(true);
        setDenied(false);
        setLocating(false);
        onLocationChangeRef.current?.({ lat: coords.latitude, lng: coords.longitude, accuracy });
        try {
          sessionStorage.removeItem(GEO_DENIED_KEY);
        } catch {
          // Storage can be blocked; location still works for this visit.
        }
      },
      (error) => {
        setLocating(false);
        onLocationChangeRef.current?.(null);
        if (error.code === 1) {
          setDenied(true);
          setLocationError('Location blocked. Allow location access, then try again.');
          try {
            sessionStorage.setItem(GEO_DENIED_KEY, '1');
          } catch {
            // Ignore blocked storage.
          }
        } else if (error.code === 2) {
          setLocationError('Location unavailable. Try again in a moment.');
        } else if (error.code === 3) {
          setLocationError('Location took too long. Try again.');
        } else {
          setLocationError('Could not detect your location.');
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
    );
  }, []);

  useEffect(() => {
    if (!autoLocate || denied || autoRequested.current) return;
    locate();
  }, [autoLocate, denied, locate]);

  const usingCurrent = showCurrent && Boolean(current);
  const mapLat = usingCurrent ? current.lat : lat;
  const mapLng = usingCurrent ? current.lng : lng;
  const hasCoords = Number.isFinite(Number(mapLat)) && Number.isFinite(Number(mapLng));
  const effectiveZoom = usingCurrent ? Math.max(zoom, 16) : zoom;
  const span = effectiveZoom >= 18 ? 0.003 : effectiveZoom === 17 ? 0.0045 : effectiveZoom === 16 ? 0.006 : 0.01;
  const frameClass = cn('h-64 w-full sm:h-[var(--map-height)]', className);
  const frameStyle = { '--map-height': `${height}px` };

  if (!hasCoords) {
    return (
      <div className={cn('relative flex flex-col items-center justify-center gap-2 rounded-xl bg-navy-50 text-navy-400', frameClass)} style={frameStyle}>
        <MapPin className="h-6 w-6" />
        <p className="text-xs font-medium">Map location not available</p>
        {autoLocate && (
          <div className="absolute right-2 top-2">
            <LocateButton locating={locating} current={current} onClick={locate} />
          </div>
        )}
        {locationError && (
          <p className="absolute bottom-2 left-2 max-w-[70%] rounded-md bg-white/95 px-2 py-1 text-[10px] font-medium text-amber-700">{locationError}</p>
        )}
      </div>
    );
  }

  const src = key
    ? `https://www.google.com/maps/embed/v1/place?key=${key}&q=${mapLat},${mapLng}&zoom=${effectiveZoom}`
    : `https://www.openstreetmap.org/export/embed.html?bbox=${Number(mapLng) - span}%2C${Number(mapLat) - span * 0.8}%2C${Number(mapLng) + span}%2C${Number(mapLat) + span * 0.8}&layer=mapnik&marker=${mapLat}%2C${mapLng}`;

  return (
    <div className={cn('group relative overflow-hidden rounded-xl border border-navy-100 bg-navy-50', frameClass)} style={frameStyle}>
      <iframe
        title={usingCurrent ? 'Your current location' : label || 'Property location'}
        src={src}
        width="100%"
        height="100%"
        className="h-full w-full"
        style={{ border: 0 }}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
        allowFullScreen
      />
      <div className="pointer-events-none absolute left-2 top-2 rounded-md bg-white/90 px-2 py-1 text-[10px] font-semibold text-navy-600 shadow-sm backdrop-blur">
        {key ? 'Google Maps' : 'OpenStreetMap fallback'}
      </div>
      <div className="absolute right-2 top-2 flex items-center gap-1.5">
        {usingCurrent && (
          <button
            type="button"
            onClick={() => {
              setShowCurrent(false);
              onLocationChangeRef.current?.(null);
            }}
            title="Show search area"
            className="inline-flex items-center gap-1.5 rounded-md bg-white/95 px-2 py-1 text-[10px] font-semibold text-navy-700 shadow-sm backdrop-blur transition hover:text-brand-700"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Search area</span>
          </button>
        )}
        <LocateButton locating={locating} current={current} onClick={() => {
          setDenied(false);
          locate();
        }} />
      </div>
      {usingCurrent ? (
        <div className="pointer-events-none absolute bottom-2 left-2 rounded-md bg-white/95 px-2 py-1 text-[10px] font-semibold text-navy-700 shadow-sm backdrop-blur">
          Your location{current.accuracy ? ` · ±${current.accuracy} m` : ''}
        </div>
      ) : locationError ? (
        <div className="pointer-events-none absolute bottom-2 left-2 max-w-[70%] rounded-md bg-white/95 px-2 py-1 text-[10px] font-medium text-amber-700 shadow-sm backdrop-blur">
          {locationError}
        </div>
      ) : null}
      <a
        href={`https://www.google.com/maps/search/?api=1&query=${mapLat},${mapLng}`}
        target="_blank"
        rel="noreferrer"
        className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md bg-white/95 px-2 py-1 text-[10px] font-semibold text-navy-700 shadow-sm backdrop-blur hover:text-brand-700"
      >
        Open map <ExternalLink className="h-3 w-3" />
      </a>
    </div>
  );
}

export default MapEmbed;
