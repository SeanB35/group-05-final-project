import { db } from '../../db/database.js';
import { AppError } from '../../middleware/error-handler.js';
import { comparePassword } from '../../utils/password.js';
import { EventsService } from '../events/events.service.js';

export class AccountService {
  // Delete the signed-in user's account after checking their password.
  //
  // Some rows point at the user and block a plain delete, so first:
  // - events they created are deleted
  // - groups where they are the only member are deleted
  // - if they are a group's last admin, the longest-standing member
  //   becomes admin, and that admin takes over as the group's creator
  // - invites they sent on other people's events move to the event creator
  // - their own event invites are removed, and those events are re-checked
  //   so they stop counting this person
  static async deleteAccount(userId: number, password: string) {
    const user = await db
      .selectFrom('users')
      .select(['user_id', 'password_hash'])
      .where('user_id', '=', userId)
      .executeTakeFirst();
    if (!user) throw new AppError('User not found', 404);

    // 400, not 401: a 401 would make the browser think the session expired.
    if (!(await comparePassword(password, user.password_hash))) {
      throw new AppError(
        'Password is incorrect',
        400,
        [{ field: 'password', message: 'Password is incorrect' }],
        'VALIDATION_ERROR',
      );
    }

    await db.transaction().execute(async (trx) => {
      await trx.deleteFrom('events').where('created_by', '=', userId).execute();

      const memberships = await trx
        .selectFrom('group_members')
        .select(['group_id', 'role'])
        .where('user_id', '=', userId)
        .execute();

      for (const m of memberships) {
        const others = await trx
          .selectFrom('group_members')
          .select(['user_id', 'role'])
          .where('group_id', '=', m.group_id)
          .where('user_id', '!=', userId)
          .orderBy('created_at', 'asc')
          .execute();

        if (others.length === 0) {
          await trx
            .deleteFrom('groups')
            .where('group_id', '=', m.group_id)
            .execute();
          continue;
        }

        let admin = others.find((o) => o.role === 'Admin');
        if (!admin) {
          admin = others[0];
          await trx
            .updateTable('group_members')
            .set({ role: 'Admin' })
            .where('group_id', '=', m.group_id)
            .where('user_id', '=', admin.user_id)
            .execute();
        }

        await trx
          .updateTable('groups')
          .set({ created_by: admin.user_id })
          .where('group_id', '=', m.group_id)
          .where('created_by', '=', userId)
          .execute();
      }

      // Groups they created but already left
      const leftovers = await trx
        .selectFrom('groups')
        .select('group_id')
        .where('created_by', '=', userId)
        .execute();
      for (const g of leftovers) {
        const admin = await trx
          .selectFrom('group_members')
          .select('user_id')
          .where('group_id', '=', g.group_id)
          .orderBy('created_at', 'asc')
          .executeTakeFirst();
        if (admin) {
          await trx
            .updateTable('groups')
            .set({ created_by: admin.user_id })
            .where('group_id', '=', g.group_id)
            .execute();
        } else {
          await trx
            .deleteFrom('groups')
            .where('group_id', '=', g.group_id)
            .execute();
        }
      }

      const sent = await trx
        .selectFrom('event_invites')
        .innerJoin('events', 'events.event_id', 'event_invites.event_id')
        .select(['event_invites.invite_id', 'events.created_by'])
        .where('event_invites.invited_by', '=', userId)
        .execute();
      for (const inv of sent) {
        await trx
          .updateTable('event_invites')
          .set({ invited_by: inv.created_by })
          .where('invite_id', '=', inv.invite_id)
          .execute();
      }

      const mine = await trx
        .selectFrom('event_invites')
        .select('event_id')
        .where('user_id', '=', userId)
        .execute();
      await trx
        .deleteFrom('event_invites')
        .where('user_id', '=', userId)
        .execute();

      // Removes their tokens, memberships, free times, notifications and so on
      await trx.deleteFrom('users').where('user_id', '=', userId).execute();

      for (const eventId of new Set(mine.map((i) => i.event_id))) {
        await EventsService.recomputeConfirmation(eventId, trx);
      }
    });
  }

  static async getProfile(userId: number) {
    const user = await db
      .selectFrom('users')
      .select(['user_id', 'name', 'email', 'avatar_color', 'created_at'])
      .where('user_id', '=', userId)
      .executeTakeFirst();

    if (!user) {
      throw new AppError('User not found', 404);
    }
    return user;
  }

  static async updateProfile(
    userId: number,
    data: { name?: string; email?: string; avatarColor?: string },
  ) {
    if (data.email) {
      const emailLower = data.email.toLowerCase().trim();
      const existing = await db
        .selectFrom('users')
        .select(['user_id'])
        .where('email', '=', emailLower)
        .where('user_id', '!=', userId)
        .executeTakeFirst();
      if (existing) {
        throw new AppError('Email already in use', 409);
      }
      data.email = emailLower;
    }

    const updated = await db
      .updateTable('users')
      .set({
        ...(data.name ? { name: data.name } : {}),
        ...(data.email ? { email: data.email } : {}),
        ...(data.avatarColor ? { avatar_color: data.avatarColor } : {}),
        updated_at: new Date(),
      })
      .where('user_id', '=', userId)
      .returning(['user_id', 'name', 'email', 'avatar_color', 'updated_at'])
      .executeTakeFirstOrThrow();

    return updated;
  }

  static async getPreferences(userId: number) {
    let prefs = await db
      .selectFrom('user_notification_preferences')
      .selectAll()
      .where('user_id', '=', userId)
      .executeTakeFirst();

    if (!prefs) {
      prefs = await db
        .insertInto('user_notification_preferences')
        .values({
          user_id: userId,
          pref_invites: true,
          pref_confirmed: true,
          pref_email: false,
        })
        .returningAll()
        .executeTakeFirstOrThrow();
    }

    return {
      prefInvites: prefs.pref_invites,
      prefConfirmed: prefs.pref_confirmed,
      prefEmail: prefs.pref_email,
    };
  }

  static async updatePreferences(
    userId: number,
    data: {
      prefInvites?: boolean;
      prefConfirmed?: boolean;
      prefEmail?: boolean;
    },
  ) {
    const existing = await db
      .selectFrom('user_notification_preferences')
      .select(['user_id'])
      .where('user_id', '=', userId)
      .executeTakeFirst();

    if (!existing) {
      await db
        .insertInto('user_notification_preferences')
        .values({
          user_id: userId,
          pref_invites: data.prefInvites ?? true,
          pref_confirmed: data.prefConfirmed ?? true,
          pref_email: data.prefEmail ?? false,
        })
        .execute();
    } else {
      await db
        .updateTable('user_notification_preferences')
        .set({
          ...(data.prefInvites !== undefined
            ? { pref_invites: data.prefInvites }
            : {}),
          ...(data.prefConfirmed !== undefined
            ? { pref_confirmed: data.prefConfirmed }
            : {}),
          ...(data.prefEmail !== undefined
            ? { pref_email: data.prefEmail }
            : {}),
          updated_at: new Date(),
        })
        .where('user_id', '=', userId)
        .execute();
    }

    return this.getPreferences(userId);
  }
}
