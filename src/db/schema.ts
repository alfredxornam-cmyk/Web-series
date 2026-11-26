import { relations } from 'drizzle-orm';
import {
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export interface AccessibilityPreferences {
  fontScale: 'standard' | 'large';
  highContrast: boolean;
  reducedMotion: boolean;
  plainLanguage: boolean;
}

export interface DashboardWidgetConfig {
  id: string;
  type:
    | 'kpi_overview'
    | 'realtime_stream'
    | 'category_breakdown'
    | 'mood_wellbeing'
    | 'sync_health'
    | 'recent_sessions'
    | 'quick_checkin';
  title: string;
  colSpan: 1 | 2 | 3;
  visible: boolean;
  order: number;
}

export interface AuditFinding {
  id: string;
  control: string;
  status: 'pass' | 'warn';
  detail: string;
}

export const DEFAULT_ACCESSIBILITY_PREFS: AccessibilityPreferences = {
  fontScale: 'standard',
  highContrast: false,
  reducedMotion: false,
  plainLanguage: false,
};

export const DEFAULT_DASHBOARD_WIDGETS: DashboardWidgetConfig[] = [
  {
    id: 'w-kpi',
    type: 'kpi_overview',
    title: 'Service Pulse & Key Metrics',
    colSpan: 3,
    visible: true,
    order: 0,
  },
  {
    id: 'w-stream',
    type: 'realtime_stream',
    title: 'Real-Time Companion Activity',
    colSpan: 2,
    visible: true,
    order: 1,
  },
  {
    id: 'w-mood',
    type: 'mood_wellbeing',
    title: 'Member Wellbeing Outcomes',
    colSpan: 1,
    visible: true,
    order: 2,
  },
  {
    id: 'w-category',
    type: 'category_breakdown',
    title: 'Support Categories & Channels',
    colSpan: 2,
    visible: true,
    order: 3,
  },
  {
    id: 'w-sync',
    type: 'sync_health',
    title: 'Cloud API Synchronization',
    colSpan: 1,
    visible: true,
    order: 4,
  },
  {
    id: 'w-sessions',
    type: 'recent_sessions',
    title: 'Recent Companion Check-Ins',
    colSpan: 2,
    visible: true,
    order: 5,
  },
  {
    id: 'w-checkin',
    type: 'quick_checkin',
    title: 'Log Companion Check-In',
    colSpan: 1,
    visible: true,
    order: 6,
  },
];

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull().unique(),
    displayName: text('display_name').notNull(),
    passwordHash: text('password_hash'),
    authProvider: text('auth_provider').notNull().default('postgres'),
    role: text('role').notNull().default('member'),
    status: text('status').notNull().default('active'),
    accessibilityPrefs: jsonb('accessibility_prefs')
      .$type<AccessibilityPreferences>()
      .notNull()
      .default(DEFAULT_ACCESSIBILITY_PREFS),
    lastLoginAt: timestamp('last_login_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('users_role_idx').on(table.role),
    index('users_status_idx').on(table.status),
  ]
);

export const authSessions = pgTable(
  'auth_sessions',
  {
    id: serial('id').primaryKey(),
    tokenHash: text('token_hash').notNull().unique(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    revokedAt: timestamp('revoked_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('auth_sessions_user_idx').on(table.userId)]
);

export const companionSessions = pgTable(
  'companion_sessions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    companionName: text('companion_name').notNull(),
    memberAlias: text('member_alias').notNull(),
    category: text('category').notNull(),
    channel: text('channel').notNull(),
    durationMinutes: integer('duration_minutes').notNull(),
    satisfactionScore: integer('satisfaction_score').notNull(),
    responseLatencyMs: integer('response_latency_ms').notNull(),
    moodState: text('mood_state').notNull(),
    encryptedNotes: text('encrypted_notes'),
    syncStatus: text('sync_status').notNull().default('synced'),
    recordedAt: timestamp('recorded_at').defaultNow().notNull(),
  },
  (table) => [
    index('companion_sessions_recorded_idx').on(table.recordedAt),
    index('companion_sessions_category_idx').on(table.category),
    index('companion_sessions_mood_idx').on(table.moodState),
  ]
);

export const userDashboardLayouts = pgTable('user_dashboard_layouts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  gridColumns: integer('grid_columns').notNull().default(3),
  density: text('density').notNull().default('comfortable'),
  widgets: jsonb('widgets')
    .$type<DashboardWidgetConfig[]>()
    .notNull()
    .default(DEFAULT_DASHBOARD_WIDGETS),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const systemSettings = pgTable('system_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  category: text('category').notNull(),
  description: text('description').notNull(),
  updatedBy: integer('updated_by').references(() => users.id, {
    onDelete: 'set null',
  }),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const activityLogs = pgTable(
  'activity_logs',
  {
    id: serial('id').primaryKey(),
    actorId: integer('actor_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    actorEmail: text('actor_email').notNull(),
    actorRole: text('actor_role').notNull(),
    action: text('action').notNull(),
    resource: text('resource').notNull(),
    severity: text('severity').notNull().default('info'),
    ipHash: text('ip_hash').notNull(),
    details: jsonb('details')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('activity_logs_created_idx').on(table.createdAt),
    index('activity_logs_actor_idx').on(table.actorId),
    index('activity_logs_severity_idx').on(table.severity),
  ]
);

export const securityAudits = pgTable('security_audits', {
  id: serial('id').primaryKey(),
  triggeredBy: integer('triggered_by').references(() => users.id, {
    onDelete: 'set null',
  }),
  triggeredByEmail: text('triggered_by_email').notNull(),
  overallStatus: text('overall_status').notNull(),
  checksPassed: integer('checks_passed').notNull(),
  checksTotal: integer('checks_total').notNull(),
  findings: jsonb('findings').$type<AuditFinding[]>().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const syncEvents = pgTable(
  'sync_events',
  {
    id: serial('id').primaryKey(),
    region: text('region').notNull(),
    payloadType: text('payload_type').notNull(),
    recordsSynced: integer('records_synced').notNull(),
    latencyMs: integer('latency_ms').notNull(),
    checksum: text('checksum').notNull(),
    status: text('status').notNull().default('completed'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('sync_events_created_idx').on(table.createdAt)]
);

export const usersRelations = relations(users, ({ many, one }) => ({
  sessions: many(authSessions),
  companionSessions: many(companionSessions),
  dashboardLayout: one(userDashboardLayouts),
  activityLogs: many(activityLogs),
}));

export const authSessionsRelations = relations(authSessions, ({ one }) => ({
  user: one(users, {
    fields: [authSessions.userId],
    references: [users.id],
  }),
}));

export const companionSessionsRelations = relations(
  companionSessions,
  ({ one }) => ({
    user: one(users, {
      fields: [companionSessions.userId],
      references: [users.id],
    }),
  })
);

export const userDashboardLayoutsRelations = relations(
  userDashboardLayouts,
  ({ one }) => ({
    user: one(users, {
      fields: [userDashboardLayouts.userId],
      references: [users.id],
    }),
  })
);
