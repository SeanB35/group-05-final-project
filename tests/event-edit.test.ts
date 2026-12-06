import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { setupTestDb } from './setup.js';
import {
  addMember,
  bearer,
  createEvent,
  createGroup,
  registerUser,
  slot,
  type TestUser,
} from './helpers.js';

let ava: TestUser;
let marcus: TestUser;
let priya: TestUser;
let outsider: TestUser;
let groupId: number;

beforeEach(async () => {
  await setupTestDb();
  ava = await registerUser('Ava', 'ava@example.com');
  marcus = await registerUser('Marcus', 'marcus@example.com');
  priya = await registerUser('Priya', 'priya@example.com');
  outsider = await registerUser('Outsider', 'outsider@example.com');
  groupId = (await createGroup(ava)).id;
  await addMember(groupId, marcus);
  await addMember(groupId, priya);
});

const edit = (user: TestUser, id: number, body: Record<string, unknown>) =>
  request(app).put(`/api/events/${id}`).set(bearer(user)).send(body);

describe('PUT /api/events/:id', () => {
  it('lets the creator rename an event and set a location', async () => {
    const event = await createEvent(ava, groupId);
    const res = await edit(ava, event.id, {
      name: 'Sunday study session',
      location: 'Charlotte, NC',
    });
    expect(res.status).toBe(200);
    expect(res.body.name).toBe('Sunday study session');
    expect(res.body.location).toBe('Charlotte, NC');

    const cleared = await edit(ava, event.id, { location: '' });
    expect(cleared.body.location).toBeNull();
  });

  it('stores a location given when the event is created', async () => {
    const event = await createEvent(ava, groupId, { location: 'Boone' });
    const res = await request(app)
      .get(`/api/events/${event.id}`)
      .set(bearer(ava));
    expect(res.body.location).toBe('Boone');
  });

  it('confirms the event when a shorter length now fits everyone', async () => {
    const event = await createEvent(ava, groupId, {
      inviteEmails: ['marcus@example.com'],
      minAttendees: 2,
      minDurationMinutes: 180,
    });
    await request(app)
      .post(`/api/events/${event.id}/availability`)
      .set(bearer(ava))
      .send({ slots: [slot('10:00', '12:00')] });
    const waiting = await request(app)
      .post(`/api/events/${event.id}/availability`)
      .set(bearer(marcus))
      .send({ slots: [slot('10:00', '12:00')] });
    expect(waiting.body.status).toBe('Waiting for people');

    const res = await edit(ava, event.id, { minDurationMinutes: 60 });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('Confirmed');
    expect(res.body.minDurationMinutes).toBe(60);
  });

  it('lets a group admin edit someone else event, but not a plain member', async () => {
    const event = await createEvent(marcus, groupId);
    expect((await edit(ava, event.id, { name: 'By the admin' })).status).toBe(
      200,
    );
    expect((await edit(priya, event.id, { name: 'Nope' })).status).toBe(403);
    expect((await edit(outsider, event.id, { name: 'Nope' })).status).toBe(
      403,
    );
  });

  it('validates the changes', async () => {
    const event = await createEvent(ava, groupId);
    expect((await edit(ava, event.id, {})).status).toBe(400);
    expect((await edit(ava, event.id, { name: '' })).status).toBe(400);
    expect(
      (await edit(ava, event.id, { minDurationMinutes: 5 })).status,
    ).toBe(400);
    // one invite plus the creator: at most 2 people
    const tooMany = await edit(ava, event.id, { minAttendees: 5 });
    expect(tooMany.status).toBe(400);
    expect(tooMany.body.error.details[0].field).toBe('minAttendees');
  });

  it('refuses to edit a cancelled event', async () => {
    const event = await createEvent(ava, groupId);
    await request(app).delete(`/api/events/${event.id}`).set(bearer(ava));
    expect((await edit(ava, event.id, { name: 'Back on' })).status).toBe(409);
  });

  it('requires authentication and an existing event', async () => {
    const event = await createEvent(ava, groupId);
    expect(
      (await request(app).put(`/api/events/${event.id}`).send({ name: 'x' }))
        .status,
    ).toBe(401);
    expect((await edit(ava, 99999, { name: 'x' })).status).toBe(404);
  });
});
