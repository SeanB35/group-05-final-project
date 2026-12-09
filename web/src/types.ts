// Shapes of the API responses the pages use.

export interface User {
  id: number;
  name: string;
  email: string;
}

export interface Session {
  accessToken: string;
  refreshToken: string;
  user: User;
}

export type GroupColor = 'blue' | 'green' | 'amber' | 'pink' | 'violet';
export const GROUP_COLORS: GroupColor[] = ['blue', 'green', 'amber', 'pink', 'violet'];

export interface GroupSummary {
  id: number;
  name: string;
  description: string | null;
  membersLabel: string;
  next: string;
  nextStart: string | null;
  bg: string;
  fg: string;
  color: GroupColor;
  role: 'Admin' | 'Member';
}

export interface Member {
  id: number;
  name: string;
  displayName: string;
  email: string;
  role: 'Admin' | 'Member';
}

export type Rsvp = 'pending' | 'yes' | 'no';

export interface EventInvite {
  id: number;
  email: string;
  name: string;
  response: Rsvp;
  isYou: boolean;
}

export interface EventSummary {
  id: number;
  groupId: number;
  name: string;
  status: string;
  pillBg: string;
  pillFg: string;
  duration: string;
  people: string;
  progress: string;
  minDurationMinutes: number;
  minAttendees: number;
  location: string | null;
  confirmedStartTime: string | null;
  confirmedEndTime: string | null;
}

export interface EventDetail extends EventSummary {
  groupName?: string;
  creatorName: string | null;
  isCreator: boolean;
  canManage: boolean;
  myResponse: Rsvp | null;
  invites: EventInvite[];
}

export interface GroupDetail {
  id: number;
  name: string;
  description: string | null;
  color: GroupColor;
  role?: 'Admin' | 'Member';
  members: Member[];
  events: EventSummary[];
}

export interface HomeData {
  groups: GroupSummary[];
  invites: { id: number; groupId: number; name: string; group: string; rule: string }[];
  groupInvites: { id: number; groupId: number; groupName: string; invitedBy: string }[];
  unreadNotificationsCount: number;
}

export interface Notification {
  id: number;
  title: string;
  body: string;
  when: string;
  isRead: boolean;
  groupId: number | null;
  eventId: number | null;
}

export interface Slot {
  date: string;
  startTime: string;
  endTime: string;
}

export type Weather =
  | {
      available: true;
      place: string;
      time: string;
      temperatureF: number;
      precipitationChance: number | null;
      summary: string;
      source: string;
    }
  | { available: false; reason: string };

export type WeekAvailability = Record<string, string[]>;
