import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { db } from '../src/db/database.js';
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

beforeEach(async () => {
  await setupTestDb();
  ava = await registerUser('Ava', 'ava@example.com');
  marcus = await registerUser('Marcus', 'marcus@example.com');
  priya = await registerUser('Priya', 'priya@example.com');
});

const deleteAccount = (user: TestUser, password = 'password123') =>
  request(app).delete('/api/account').set(bearer(user)).send({ password });

describe('DELETE /api/account', () => {
  it('deletes the account so the person can no longer log in', async () => {
    const res = await deleteAccount(ava);
    expect(res.status).toBe(204);

    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ava@example.com', password: 'password123' });
    expect(login.status).toBe(401);

    const row = await db
      .selectFrom('users')
      .select('user_id')
      .where('user_id', '=', ava.id)
      .executeTakeFirst();
    expect(row).toBeUndefined();
  });

  it('requires the right password', async () => {
    const res = await deleteAccount(ava, 'wrong-password');
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].field).toBe('password');

    const missing = await request(app)
      .delete('/api/account')
      .set(bearer(ava))
      .send({});
    expect(missing.status).toBe(400);
  });

  it('requires authentication', async () => {
    const res = await request(app)
      .delete('/api/account')
      .send({ password: 'password123' });
    expect(res.status).toBe(401);
  });

  it('deletes groups where the person was the only member', async () => {
    const group = await createGroup(ava);
    expect((await deleteAccount(ava)).status).toBe(204);

    const row = await db
      .selectFrom('groups')
      .select('group_id')
      .where('group_id', '=', group.id)
      .executeTakeFirst();
    expect(row).toBeUndefined();
  });

  it('hands a shared group to the next member and removes their events', async () => {
    const group = await createGroup(ava);
    await addMember(group.id, marcus);
    await createEvent(ava, group.id, { inviteEmails: ['marcus@example.com'] });

    expect((await deleteAccount(ava)).status).toBe(204);

    const detail = await request(app)
      .get(`/api/groups/${group.id}`)
      .set(bearer(marcus));
    expect(detail.status).toBe(200);
    expect(detail.body.role).toBe('Admin');
    expect(detail.body.members).toHaveLength(1);
    expect(detail.body.events).toHaveLength(0);
  });

  it('stops counting the person on events they were invited to', async () => {
    const group = await createGroup(ava);
    await addMember(group.id, marcus);
    await addMember(group.id, priya);
    const event = await createEvent(ava, group.id, {
      inviteEmails: ['marcus@example.com', 'priya@example.com'],
      minAttendees: 2,
      minDurationMinutes: 60,
    });

    await request(app)
      .post(`/api/events/${event.id}/availability`)
      .set(bearer(ava))
      .send({ slots: [slot('10:00', '12:00')] });
    const confirmed = await request(app)
      .post(`/api/events/${event.id}/availability`)
      .set(bearer(priya))
      .send({ slots: [slot('10:00', '12:00')] });
    expect(confirmed.body.status).toBe('Confirmed');

    expect((await deleteAccount(priya)).status).toBe(204);

    const detail = await request(app)
      .get(`/api/events/${event.id}`)
      .set(bearer(ava));
    expect(detail.body.status).toBe('Waiting for people');
    expect(
      detail.body.invites.map((i: { email: string }) => i.email),
    ).not.toContain('priya@example.com');
  });
});
