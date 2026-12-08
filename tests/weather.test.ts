import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { setupTestDb } from './setup.js';
import {
  bearer,
  createEvent,
  createGroup,
  registerUser,
  type TestUser,
} from './helpers.js';
import {
  clearWeatherCache,
  describeWeatherCode,
  findPlace,
} from '../src/modules/weather/weather.service.js';

// The real Open-Meteo API is never called in tests: fetch is replaced with
// a fake that answers like it does.
let ava: TestUser;
let outsider: TestUser;
let groupId: number;
const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000)
  .toISOString()
  .slice(0, 10);

function fakeOpenMeteo(options: { places?: unknown[]; fail?: boolean } = {}) {
  const fetchMock = vi.fn(async (url: string) => {
    if (options.fail) return new Response('down', { status: 503 });
    if (url.includes('geocoding-api')) {
      return Response.json({
        results: options.places ?? [
          { name: 'Charlotte', latitude: 35.2, longitude: -80.8, admin1: 'North Carolina', country: 'United States', country_code: 'US' },
        ],
      });
    }
    return Response.json({
      hourly: {
        time: [`${tomorrow}T14:00`, `${tomorrow}T15:00`],
        temperature_2m: [60.2, 64.6],
        precipitation_probability: [10, 35],
        weather_code: [1, 61],
      },
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

async function confirmedEvent(location?: string) {
  const event = await createEvent(ava, groupId, {
    minAttendees: 1,
    minDurationMinutes: 60,
    ...(location ? { location } : {}),
  });
  const res = await request(app)
    .post(`/api/events/${event.id}/availability`)
    .set(bearer(ava))
    .send({ slots: [{ date: tomorrow, startTime: '15:00', endTime: '16:00' }] });
  expect(res.body.status).toBe('Confirmed');
  return event;
}

beforeEach(async () => {
  await setupTestDb();
  clearWeatherCache();
  ava = await registerUser('Ava', 'ava@example.com');
  outsider = await registerUser('Outsider', 'outsider@example.com');
  groupId = (await createGroup(ava)).id;
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('GET /api/events/:id/weather', () => {
  it('returns the forecast for the confirmed hour and place', async () => {
    const fetchMock = fakeOpenMeteo();
    const event = await confirmedEvent('Charlotte, NC');

    const res = await request(app)
      .get(`/api/events/${event.id}/weather`)
      .set(bearer(ava));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      available: true,
      place: 'Charlotte, North Carolina, United States',
      temperatureF: 65,
      precipitationChance: 35,
      summary: 'Rain',
      source: 'Open-Meteo',
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0][0])).toContain('name=Charlotte');
  });

  it('explains why there is no forecast', async () => {
    fakeOpenMeteo();
    const noPlace = await confirmedEvent();
    const res = await request(app)
      .get(`/api/events/${noPlace.id}/weather`)
      .set(bearer(ava));
    expect(res.body.available).toBe(false);
    expect(res.body.reason).toMatch(/No location/);

    const notConfirmed = await createEvent(ava, groupId, { location: 'Charlotte' });
    const res2 = await request(app)
      .get(`/api/events/${notConfirmed.id}/weather`)
      .set(bearer(ava));
    expect(res2.body.reason).toMatch(/confirmed/);
  });

  it('handles an unknown place and a broken weather service', async () => {
    fakeOpenMeteo({ places: [] });
    const event = await confirmedEvent('Nowhereville');
    const res = await request(app)
      .get(`/api/events/${event.id}/weather`)
      .set(bearer(ava));
    expect(res.body).toMatchObject({ available: false });
    expect(res.body.reason).toMatch(/Couldn't find/);

    clearWeatherCache();
    fakeOpenMeteo({ fail: true });
    const res2 = await request(app)
      .get(`/api/events/${event.id}/weather`)
      .set(bearer(ava));
    expect(res2.status).toBe(200);
    expect(res2.body.reason).toMatch(/not responding/);
  });

  it('falls back to Nominatim and MET Norway when Open-Meteo refuses', async () => {
    const event = await confirmedEvent('Charlotte, NC');
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes('open-meteo')) return new Response('limit', { status: 429 });
      if (url.includes('nominatim')) {
        return Response.json([
          { lat: '35.2', lon: '-80.8', name: 'Charlotte', address: { state: 'North Carolina', country: 'United States', country_code: 'us' } },
        ]);
      }
      return Response.json({
        properties: {
          timeseries: [
            { time: `${tomorrow}T14:00:00Z`, data: { instant: { details: { air_temperature: 10 } }, next_1_hours: { summary: { symbol_code: 'cloudy' } } } },
            { time: `${tomorrow}T15:00:00Z`, data: { instant: { details: { air_temperature: 20 } }, next_1_hours: { summary: { symbol_code: 'lightrainshowers_day' } } } },
            { time: `${tomorrow}T16:00:00Z`, data: { instant: { details: { air_temperature: 30 } } } },
          ],
        },
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await request(app)
      .get(`/api/events/${event.id}/weather`)
      .set(bearer(ava));
    expect(res.body).toMatchObject({
      available: true,
      place: 'Charlotte, North Carolina, United States',
      temperatureF: 68,
      precipitationChance: null,
      summary: 'Rain showers',
      source: 'MET Norway',
    });
  });

  it('is only for people connected to the event', async () => {
    fakeOpenMeteo();
    const event = await confirmedEvent('Charlotte');
    expect(
      (await request(app).get(`/api/events/${event.id}/weather`)).status,
    ).toBe(401);
    expect(
      (
        await request(app)
          .get(`/api/events/${event.id}/weather`)
          .set(bearer(outsider))
      ).status,
    ).toBe(403);
  });
});

describe('weather helpers', () => {
  it('prefers the place in the state that was asked for', async () => {
    fakeOpenMeteo({
      places: [
        { name: 'Charlotte', latitude: 1, longitude: 1, admin1: 'Michigan', country: 'United States' },
        { name: 'Charlotte', latitude: 2, longitude: 2, admin1: 'North Carolina', country: 'United States' },
      ],
    });
    const place = await findPlace('Charlotte, NC');
    expect(place?.admin1).toBe('North Carolina');
  });

  it('turns weather codes into words', () => {
    expect(describeWeatherCode(0)).toBe('Clear sky');
    expect(describeWeatherCode(63)).toBe('Rain');
    expect(describeWeatherCode(95)).toBe('Thunderstorm');
  });
});
