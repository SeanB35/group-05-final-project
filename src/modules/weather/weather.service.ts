// Weather forecast for an event's confirmed time, from Open-Meteo
// (https://open-meteo.com). It is free and needs no API key.
//
// 1. Geocoding API: place name -> latitude/longitude
// 2. Forecast API: hourly forecast at that spot, up to 16 days ahead
//
// Open-Meteo limits requests per IP address, and cloud hosts share their
// outgoing addresses between many apps, so it can refuse us even when we
// barely use it. If it fails, we fall back to OpenStreetMap's Nominatim
// for the place and MET Norway (https://api.met.no) for the forecast.
// Both are free with no key, but ask for an identifying User-Agent.

const GEOCODE_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';
const MET_NO_URL = 'https://api.met.no/weatherapi/locationforecast/2.0/compact';
const USER_AGENT = 'OtterSync/1.0 (ITSC 3155 student project)';
const FORECAST_DAYS = 16;
const TIMEOUT_MS = 8000;
const CACHE_MS = 30 * 60 * 1000;

export type WeatherResult =
  | {
      available: true;
      place: string;
      time: string;
      temperatureF: number;
      precipitationChance: number | null;
      summary: string;
      source: 'Open-Meteo' | 'MET Norway';
    }
  | { available: false; reason: string };

interface Place {
  name: string;
  latitude: number;
  longitude: number;
  admin1?: string;
  country?: string;
  country_code?: string;
}

// Short answers are cached so a busy event page doesn't call the API on
// every load.
const cache = new Map<string, { at: number; value: unknown }>();

export function clearWeatherCache() {
  cache.clear();
}

async function getJson(url: string): Promise<unknown> {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;

  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`${new URL(url).host} returned ${res.status}`);
  }
  const value = await res.json();
  cache.set(url, { at: Date.now(), value });
  return value;
}

const US_STATES: Record<string, string> = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California',
  CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', FL: 'Florida', GA: 'Georgia',
  HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa',
  KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland',
  MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi',
  MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada',
  NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York',
  NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma',
  OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina',
  SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont',
  VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin',
  WY: 'Wyoming', DC: 'District of Columbia',
};

// "Charlotte, NC" -> search "Charlotte", then prefer a result in North
// Carolina. The geocoder only matches the place name itself.
export async function findPlace(location: string): Promise<Place | null> {
  try {
    return await openMeteoPlace(location);
  } catch (err) {
    console.error('Open-Meteo geocoding failed, trying Nominatim:', err);
    return nominatimPlace(location);
  }
}

async function openMeteoPlace(location: string): Promise<Place | null> {
  const [name, ...rest] = location.split(',').map((s) => s.trim());
  if (!name) return null;

  const url = `${GEOCODE_URL}?name=${encodeURIComponent(name)}&count=10&language=en&format=json`;
  const data = (await getJson(url)) as { results?: Place[] };
  const results = data.results ?? [];
  if (!results.length) return null;

  const hint = rest.join(' ').toLowerCase();
  if (!hint) return results[0];

  const wanted = [hint, (US_STATES[hint.toUpperCase()] ?? '').toLowerCase()];
  const match = results.find((r) =>
    [r.admin1, r.country, r.country_code]
      .filter(Boolean)
      .some((v) => wanted.includes(String(v).toLowerCase())),
  );
  return match ?? results[0];
}

async function nominatimPlace(location: string): Promise<Place | null> {
  const url = `${NOMINATIM_URL}?q=${encodeURIComponent(location)}&format=json&limit=1&addressdetails=1`;
  const data = (await getJson(url)) as Array<{
    lat: string;
    lon: string;
    name?: string;
    address?: Record<string, string>;
  }>;
  const hit = data[0];
  if (!hit) return null;
  const a = hit.address ?? {};
  return {
    name: hit.name || a.city || a.town || a.village || location.split(',')[0]!.trim(),
    latitude: Number(hit.lat),
    longitude: Number(hit.lon),
    admin1: a.state,
    country: a.country,
    country_code: a.country_code?.toUpperCase(),
  };
}

// MET Norway symbol codes look like "partlycloudy_day" or "lightrainshowers"
export function describeMetSymbol(code: string): string {
  const base = code.replace(/_(day|night|polartwilight)$/, '');
  const words: Record<string, string> = {
    clearsky: 'Clear sky',
    fair: 'Mainly clear',
    partlycloudy: 'Partly cloudy',
    cloudy: 'Overcast',
    fog: 'Fog',
  };
  if (words[base]) return words[base];
  if (base.includes('thunder')) return 'Thunderstorm';
  if (base.includes('sleet')) return 'Sleet';
  if (base.includes('snow')) return base.includes('showers') ? 'Snow showers' : 'Snow';
  if (base.includes('rain')) return base.includes('showers') ? 'Rain showers' : 'Rain';
  return 'Unknown';
}

// WMO weather codes used by Open-Meteo
export function describeWeatherCode(code: number): string {
  if (code === 0) return 'Clear sky';
  if (code === 1) return 'Mainly clear';
  if (code === 2) return 'Partly cloudy';
  if (code === 3) return 'Overcast';
  if (code === 45 || code === 48) return 'Fog';
  if (code >= 51 && code <= 55) return 'Drizzle';
  if (code === 56 || code === 57) return 'Freezing drizzle';
  if (code >= 61 && code <= 65) return 'Rain';
  if (code === 66 || code === 67) return 'Freezing rain';
  if (code >= 71 && code <= 75) return 'Snow';
  if (code === 77) return 'Snow grains';
  if (code >= 80 && code <= 82) return 'Rain showers';
  if (code === 85 || code === 86) return 'Snow showers';
  if (code === 95) return 'Thunderstorm';
  if (code === 96 || code === 99) return 'Thunderstorm with hail';
  return 'Unknown';
}

export async function forecastFor(
  location: string | null,
  startTime: Date | null,
): Promise<WeatherResult> {
  if (!location) return { available: false, reason: 'No location set for this event.' };
  if (!startTime) return { available: false, reason: 'The forecast shows once the event is confirmed.' };

  const start = new Date(startTime);
  const now = Date.now();
  if (start.getTime() < now - 60 * 60 * 1000) {
    return { available: false, reason: 'This event has already happened.' };
  }
  if (start.getTime() > now + (FORECAST_DAYS - 1) * 24 * 60 * 60 * 1000) {
    return { available: false, reason: `Forecasts only go ${FORECAST_DAYS} days ahead. Check back closer to the day.` };
  }

  let place: Place | null;
  try {
    place = await findPlace(location);
  } catch (err) {
    console.error('Weather: place lookup failed:', err);
    return { available: false, reason: 'The weather service is not responding right now.' };
  }
  if (!place) return { available: false, reason: `Couldn't find "${location}". Try a city name.` };

  const placeName = [place.name, place.admin1, place.country].filter(Boolean).join(', ');
  // Hourly forecasts are for whole hours, in UTC
  const hour = new Date(start);
  hour.setUTCMinutes(0, 0, 0);

  try {
    return await openMeteoForecast(place, placeName, start, hour);
  } catch (err) {
    console.error('Open-Meteo forecast failed, trying MET Norway:', err);
  }
  try {
    return await metNoForecast(place, placeName, start, hour);
  } catch (err) {
    console.error('MET Norway forecast failed:', err);
    return { available: false, reason: 'The weather service is not responding right now.' };
  }
}

async function openMeteoForecast(
  place: Place,
  placeName: string,
  start: Date,
  hour: Date,
): Promise<WeatherResult> {
  const day = hour.toISOString().slice(0, 10);
  const url =
    `${FORECAST_URL}?latitude=${place.latitude}&longitude=${place.longitude}` +
    '&hourly=temperature_2m,precipitation_probability,weather_code' +
    `&temperature_unit=fahrenheit&timezone=UTC&start_date=${day}&end_date=${day}`;
  const data = (await getJson(url)) as {
    hourly?: {
      time: string[];
      temperature_2m: number[];
      precipitation_probability?: (number | null)[];
      weather_code: number[];
    };
  };

  // Hourly times come back as "YYYY-MM-DDTHH:00" in UTC
  const hourKey = hour.toISOString().slice(0, 13) + ':00';
  const i = data.hourly?.time.indexOf(hourKey) ?? -1;
  if (!data.hourly || i < 0) {
    return { available: false, reason: 'No forecast for that hour yet.' };
  }

  return {
    available: true,
    place: placeName,
    time: start.toISOString(),
    temperatureF: Math.round(data.hourly.temperature_2m[i]),
    precipitationChance: data.hourly.precipitation_probability?.[i] ?? null,
    summary: describeWeatherCode(data.hourly.weather_code[i]),
    source: 'Open-Meteo',
  };
}

// MET Norway gives hourly steps for about 2.5 days, then 6-hour steps out
// to about 10 days, so we take the closest step at or before the event.
async function metNoForecast(
  place: Place,
  placeName: string,
  start: Date,
  hour: Date,
): Promise<WeatherResult> {
  const lat = place.latitude.toFixed(4);
  const lon = place.longitude.toFixed(4);
  const data = (await getJson(`${MET_NO_URL}?lat=${lat}&lon=${lon}`)) as {
    properties?: {
      timeseries: Array<{
        time: string;
        data: {
          instant: { details: { air_temperature: number } };
          next_1_hours?: { summary: { symbol_code: string } };
          next_6_hours?: { summary: { symbol_code: string } };
          next_12_hours?: { summary: { symbol_code: string } };
        };
      }>;
    };
  };

  const series = data.properties?.timeseries ?? [];
  const target = hour.getTime();
  let step: (typeof series)[number] | undefined;
  for (const s of series) {
    const t = Date.parse(s.time);
    if (t > target) break;
    step = s;
  }
  if (!step || target - Date.parse(step.time) > 6 * 60 * 60 * 1000) {
    return { available: false, reason: 'No forecast for that hour yet. Check back closer to the day.' };
  }

  const d = step.data;
  const symbol =
    d.next_1_hours?.summary.symbol_code ??
    d.next_6_hours?.summary.symbol_code ??
    d.next_12_hours?.summary.symbol_code;
  const celsius = d.instant.details.air_temperature;
  return {
    available: true,
    place: placeName,
    time: start.toISOString(),
    temperatureF: Math.round((celsius * 9) / 5 + 32),
    precipitationChance: null,
    summary: symbol ? describeMetSymbol(symbol) : 'Unknown',
    source: 'MET Norway',
  };
}
