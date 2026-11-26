import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createAuthSession,
  createCompanionSession,
  createPostgresUser,
  getAllSystemSettings,
  getAnalyticsSummary,
  getCachedRateLimitRpm,
  getUserByEmail,
  getUserDashboardLayout,
  hasAnyAdminAccount,
  listActivityLogs,
  listAllUsers,
  listSecurityAudits,
  logActivity,
  refreshRateLimitSetting,
  resetUserDashboardLayout,
  runAndRecordSecurityAudit,
  saveUserDashboardLayout,
  triggerCloudSync,
  updateLastLogin,
  updateSystemSetting,
  updateUserAccessibility,
  updateUserRoleAndStatus,
} from './src/db/repository.ts';
import type {
  AccessibilityPreferences,
  DashboardWidgetConfig,
} from './src/db/schema.ts';
import {
  createSessionToken,
  hashIp,
  hashPassword,
  hashToken,
  verifyPassword,
} from './src/lib/security.ts';
import {
  requireAuth,
  requireRole,
  type AuthRequest,
  type UserRole,
} from './src/middleware/auth.ts';
import {
  createRateLimiter,
  extractClientIp,
  securityHeaders,
} from './src/middleware/security.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.set('trust proxy', true);
app.disable('x-powered-by');
app.use(securityHeaders);
app.use(express.json({ limit: '256kb' }));

app.use(
  createRateLimiter({
    getLimitRpm: getCachedRateLimitRpm,
    onLimitExceeded: (ipHash, reqPath) => {
      void logActivity({
        actorEmail: 'anonymous',
        actorRole: 'guest',
        action: 'rate_limit_exceeded',
        resource: reqPath,
        severity: 'warning',
        ipHash,
      });
    },
  })
);

// Periodically refresh dynamic rate limit from PostgreSQL when API traffic arrives
app.use('/api', (_req, _res, next) => {
  void refreshRateLimitSetting();
  next();
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Public aggregate overview for the homepage preview (strictly zero PII)
app.get('/api/public/overview', async (_req, res) => {
  try {
    const summary = await getAnalyticsSummary('24h', false);
    res.json({
      kpis: summary.kpis,
      categories: summary.categories,
      moods: summary.moods,
      timeseries: summary.timeseries.slice(-12),
    });
  } catch (error) {
    console.error('Public overview error:', error);
    res.status(500).json({ error: 'Unable to load public metrics.' });
  }
});

// Auth bootstrap & first-party PostgreSQL authentication
app.get('/api/auth/bootstrap-status', async (_req, res) => {
  try {
    const hasAdmin = await hasAnyAdminAccount();
    res.json({ hasAdmin });
  } catch (error) {
    console.error('Bootstrap status error:', error);
    res.status(500).json({ error: 'Unable to verify setup status.' });
  }
});

app.post('/api/auth/claim-admin', async (req, res) => {
  const ipHash = hashIp(extractClientIp(req));
  try {
    const hasAdmin = await hasAnyAdminAccount();
    if (hasAdmin) {
      res.status(409).json({
        error: 'An administrator account has already been configured.',
      });
      return;
    }

    const email =
      typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    const displayName =
      typeof req.body?.displayName === 'string'
        ? req.body.displayName.trim()
        : '';
    const password =
      typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !email.includes('@') || email.length > 160) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (!displayName || displayName.length < 2 || displayName.length > 80) {
      res
        .status(400)
        .json({ error: 'Display name must be between 2 and 80 characters.' });
      return;
    }
    if (password.length < 10) {
      res.status(400).json({
        error: 'Administrator password must be at least 10 characters long.',
      });
      return;
    }

    const existing = await getUserByEmail(email);
    if (existing) {
      res
        .status(409)
        .json({ error: 'An account with this email already exists.' });
      return;
    }

    const user = await createPostgresUser({
      email,
      displayName,
      passwordHash: hashPassword(password),
      role: 'admin',
    });

    const { rawToken, tokenHash } = createSessionToken(user.id, user.uid);
    await createAuthSession(user.id, tokenHash, 480);

    await logActivity({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'admin_account_claimed',
      resource: '/api/auth/claim-admin',
      severity: 'info',
      ipHash,
    });

    res.status(201).json({ token: rawToken, user });
  } catch (error) {
    console.error('Claim admin error:', error);
    res.status(500).json({ error: 'Unable to claim administrator account.' });
  }
});

app.post('/api/auth/register', async (req, res) => {
  const ipHash = hashIp(extractClientIp(req));
  try {
    const email =
      typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    const displayName =
      typeof req.body?.displayName === 'string'
        ? req.body.displayName.trim()
        : '';
    const password =
      typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !email.includes('@') || email.length > 160) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }
    if (!displayName || displayName.length < 2 || displayName.length > 80) {
      res
        .status(400)
        .json({ error: 'Display name must be between 2 and 80 characters.' });
      return;
    }
    if (password.length < 8) {
      res
        .status(400)
        .json({ error: 'Password must be at least 8 characters long.' });
      return;
    }

    const existing = await getUserByEmail(email);
    if (existing) {
      res
        .status(409)
        .json({ error: 'An account with this email already exists.' });
      return;
    }

    const user = await createPostgresUser({
      email,
      displayName,
      passwordHash: hashPassword(password),
      role: 'member',
    });

    const { rawToken, tokenHash } = createSessionToken(user.id, user.uid);
    await createAuthSession(user.id, tokenHash, 480);

    await logActivity({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'member_registered',
      resource: '/api/auth/register',
      severity: 'info',
      ipHash,
    });

    res.status(201).json({ token: rawToken, user });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Unable to complete registration.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const ipHash = hashIp(extractClientIp(req));
  try {
    const email =
      typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    const password =
      typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const userRow = await getUserByEmail(email);
    if (
      !userRow ||
      !userRow.passwordHash ||
      !verifyPassword(password, userRow.passwordHash)
    ) {
      await logActivity({
        actorEmail: email.toLowerCase(),
        actorRole: 'guest',
        action: 'login_failed',
        resource: '/api/auth/login',
        severity: 'warning',
        ipHash,
      });
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (userRow.status !== 'active') {
      res.status(403).json({ error: 'This account has been suspended.' });
      return;
    }

    await updateLastLogin(userRow.id);
    const { rawToken, tokenHash } = createSessionToken(
      userRow.id,
      userRow.uid
    );
    await createAuthSession(userRow.id, tokenHash, 480);

    const user = {
      id: userRow.id,
      uid: userRow.uid,
      email: userRow.email,
      displayName: userRow.displayName,
      role: userRow.role as UserRole,
      status: userRow.status,
      authProvider: userRow.authProvider,
      accessibilityPrefs: userRow.accessibilityPrefs,
    };

    await logActivity({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'login_success',
      resource: '/api/auth/login',
      severity: 'info',
      ipHash,
      details: { provider: 'postgres' },
    });

    res.json({ token: rawToken, user });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Unable to sign in.' });
  }
});

app.post('/api/auth/firebase-sync', requireAuth, async (req: AuthRequest, res) => {
  const ipHash = hashIp(extractClientIp(req));
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  await logActivity({
    actorId: req.authUser.id,
    actorEmail: req.authUser.email,
    actorRole: req.authUser.role,
    action: 'login_success',
    resource: '/api/auth/firebase-sync',
    severity: 'info',
    ipHash,
    details: { provider: 'firebase' },
  });
  res.json({ user: req.authUser });
});

app.post('/api/auth/logout', requireAuth, async (req: AuthRequest, res) => {
  const ipHash = hashIp(extractClientIp(req));
  const authHeader = req.headers.authorization;
  const token = authHeader?.slice('Bearer '.length).trim() ?? '';
  if (token.startsWith('ktl_')) {
    const { revokeAuthSession } = await import('./src/db/repository.ts');
    await revokeAuthSession(hashToken(token)).catch(() => undefined);
  }
  if (req.authUser) {
    await logActivity({
      actorId: req.authUser.id,
      actorEmail: req.authUser.email,
      actorRole: req.authUser.role,
      action: 'logout',
      resource: '/api/auth/logout',
      severity: 'info',
      ipHash,
    });
  }
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
  res.json({ user: req.authUser });
});

app.put(
  '/api/auth/accessibility',
  requireAuth,
  async (req: AuthRequest, res) => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    try {
      const body = req.body as Partial<AccessibilityPreferences>;
      const prefs: AccessibilityPreferences = {
        fontScale: body.fontScale === 'large' ? 'large' : 'standard',
        highContrast: Boolean(body.highContrast),
        reducedMotion: Boolean(body.reducedMotion),
        plainLanguage: Boolean(body.plainLanguage),
      };
      const updated = await updateUserAccessibility(req.authUser.id, prefs);
      res.json({ accessibilityPrefs: updated });
    } catch (error) {
      console.error('Accessibility save error:', error);
      res
        .status(500)
        .json({ error: 'Unable to save accessibility preferences.' });
    }
  }
);

// Real-Time Analytics & Companion Session APIs
app.get('/api/analytics/summary', requireAuth, async (req: AuthRequest, res) => {
  try {
    const windowKey =
      typeof req.query.window === 'string' ? req.query.window : '24h';
    const canViewNotes =
      req.authUser?.role === 'admin' || req.authUser?.role === 'coordinator';
    const summary = await getAnalyticsSummary(windowKey, canViewNotes);
    res.json(summary);
  } catch (error) {
    console.error('Analytics summary error:', error);
    res.status(500).json({ error: 'Unable to load analytics summary.' });
  }
});

app.get('/api/analytics/stream', requireAuth, async (req: AuthRequest, res) => {
  const windowKey =
    typeof req.query.window === 'string' ? req.query.window : '24h';
  const canViewNotes =
    req.authUser?.role === 'admin' || req.authUser?.role === 'coordinator';

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  let closed = false;
  const pushUpdate = async () => {
    if (closed) return;
    try {
      const payload = await getAnalyticsSummary(windowKey, canViewNotes);
      if (!closed) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    } catch {
      // Keep stream alive across transient errors
    }
  };

  await pushUpdate();
  const interval = setInterval(() => {
    void pushUpdate();
  }, 5000);

  req.on('close', () => {
    closed = true;
    clearInterval(interval);
  });
});

app.post('/api/sessions', requireAuth, async (req: AuthRequest, res) => {
  const ipHash = hashIp(extractClientIp(req));
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  try {
    const companionName =
      typeof req.body?.companionName === 'string'
        ? req.body.companionName.trim()
        : '';
    const memberAlias =
      typeof req.body?.memberAlias === 'string'
        ? req.body.memberAlias.trim()
        : '';
    const category =
      typeof req.body?.category === 'string' ? req.body.category.trim() : '';
    const channel =
      typeof req.body?.channel === 'string' ? req.body.channel.trim() : '';
    const moodState =
      typeof req.body?.moodState === 'string' ? req.body.moodState.trim() : '';
    const notes =
      typeof req.body?.notes === 'string' ? req.body.notes.slice(0, 600) : '';
    const durationMinutes = Number(req.body?.durationMinutes);
    const satisfactionScore = Number(req.body?.satisfactionScore);

    if (!companionName || companionName.length > 80) {
      res.status(400).json({ error: 'Please provide a companion name.' });
      return;
    }
    if (!memberAlias || memberAlias.length > 60) {
      res.status(400).json({ error: 'Please provide a member identifier.' });
      return;
    }
    if (!Number.isFinite(durationMinutes) || durationMinutes < 1 || durationMinutes > 240) {
      res
        .status(400)
        .json({ error: 'Session duration must be between 1 and 240 minutes.' });
      return;
    }
    if (!Number.isFinite(satisfactionScore) || satisfactionScore < 1 || satisfactionScore > 5) {
      res
        .status(400)
        .json({ error: 'Satisfaction score must be between 1 and 5.' });
      return;
    }

    const created = await createCompanionSession({
      userId: req.authUser.id,
      companionName,
      memberAlias,
      category: category || 'Daily Check-In',
      channel: channel || 'Voice',
      durationMinutes: Math.round(durationMinutes),
      satisfactionScore: Math.round(satisfactionScore),
      moodState: moodState || 'Calm',
      notes,
    });

    await logActivity({
      actorId: req.authUser.id,
      actorEmail: req.authUser.email,
      actorRole: req.authUser.role,
      action: 'companion_session_logged',
      resource: `/api/sessions/${created.id}`,
      severity: 'info',
      ipHash,
      details: { category: created.category, channel: created.channel },
    });

    res.status(201).json({ session: created });
  } catch (error) {
    console.error('Create session error:', error);
    res.status(500).json({ error: 'Unable to save companion session.' });
  }
});

app.post('/api/sync/push', requireAuth, async (req: AuthRequest, res) => {
  const ipHash = hashIp(extractClientIp(req));
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  try {
    const syncEvent = await triggerCloudSync(req.authUser.email);
    await logActivity({
      actorId: req.authUser.id,
      actorEmail: req.authUser.email,
      actorRole: req.authUser.role,
      action: 'cloud_sync_triggered',
      resource: '/api/sync/push',
      severity: 'info',
      ipHash,
      details: { checksum: syncEvent.checksum, records: syncEvent.recordsSynced },
    });
    res.json({ syncEvent });
  } catch (error) {
    console.error('Sync push error:', error);
    res.status(500).json({ error: 'Unable to synchronize cloud telemetry.' });
  }
});

// Per-user customizable dashboard layout endpoints
app.get('/api/dashboard/layout', requireAuth, async (req: AuthRequest, res) => {
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  try {
    const layout = await getUserDashboardLayout(req.authUser.id);
    res.json({ layout });
  } catch (error) {
    console.error('Get layout error:', error);
    res.status(500).json({ error: 'Unable to load dashboard layout.' });
  }
});

app.put('/api/dashboard/layout', requireAuth, async (req: AuthRequest, res) => {
  const ipHash = hashIp(extractClientIp(req));
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  try {
    const gridColumns = req.body?.gridColumns === 2 ? 2 : 3;
    const density =
      req.body?.density === 'compact' ? 'compact' : 'comfortable';
    const rawWidgets = Array.isArray(req.body?.widgets)
      ? (req.body.widgets as DashboardWidgetConfig[])
      : [];

    if (rawWidgets.length === 0) {
      res.status(400).json({ error: 'At least one widget entry is required.' });
      return;
    }

    const sanitizedWidgets: DashboardWidgetConfig[] = rawWidgets.map(
      (w, index) => ({
        id: String(w.id).slice(0, 40),
        type: w.type,
        title: String(w.title).slice(0, 80),
        colSpan: w.colSpan === 1 || w.colSpan === 2 || w.colSpan === 3 ? w.colSpan : 1,
        visible: Boolean(w.visible),
        order: index,
      })
    );

    const saved = await saveUserDashboardLayout(req.authUser.id, {
      gridColumns,
      density,
      widgets: sanitizedWidgets,
    });

    await logActivity({
      actorId: req.authUser.id,
      actorEmail: req.authUser.email,
      actorRole: req.authUser.role,
      action: 'dashboard_layout_customized',
      resource: '/api/dashboard/layout',
      severity: 'info',
      ipHash,
      details: { gridColumns, density },
    });

    res.json({ layout: saved });
  } catch (error) {
    console.error('Save layout error:', error);
    res.status(500).json({ error: 'Unable to save dashboard layout.' });
  }
});

app.delete(
  '/api/dashboard/layout',
  requireAuth,
  async (req: AuthRequest, res) => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    try {
      const saved = await resetUserDashboardLayout(req.authUser.id);
      res.json({ layout: saved });
    } catch (error) {
      console.error('Reset layout error:', error);
      res.status(500).json({ error: 'Unable to reset dashboard layout.' });
    }
  }
);

// Admin RBAC, System-Wide Settings, Activity Logs & Security Audits
app.get(
  '/api/admin/users',
  requireAuth,
  requireRole(['admin']),
  async (_req, res) => {
    try {
      const usersList = await listAllUsers();
      res.json({ users: usersList });
    } catch (error) {
      console.error('Admin list users error:', error);
      res.status(500).json({ error: 'Unable to load user directory.' });
    }
  }
);

app.patch(
  '/api/admin/users/:id',
  requireAuth,
  requireRole(['admin']),
  async (req: AuthRequest, res) => {
    const ipHash = hashIp(extractClientIp(req));
    if (!req.authUser) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const targetId = Number.parseInt(String(req.params.id), 10);
    if (!Number.isFinite(targetId)) {
      res.status(400).json({ error: 'Invalid user ID.' });
      return;
    }
    if (targetId === req.authUser.id) {
      res.status(400).json({
        error: 'Administrators cannot modify their own active role or status.',
      });
      return;
    }

    try {
      const role = req.body?.role as UserRole | undefined;
      const status = req.body?.status as 'active' | 'suspended' | undefined;
      const updated = await updateUserRoleAndStatus(targetId, { role, status });
      if (!updated) {
        res.status(404).json({ error: 'User account not found.' });
        return;
      }

      await logActivity({
        actorId: req.authUser.id,
        actorEmail: req.authUser.email,
        actorRole: req.authUser.role,
        action: 'admin_user_updated',
        resource: `/api/admin/users/${targetId}`,
        severity: status === 'suspended' ? 'warning' : 'info',
        ipHash,
        details: { targetEmail: updated.email, role: updated.role, status: updated.status },
      });

      res.json({ user: updated });
    } catch (error) {
      console.error('Admin update user error:', error);
      res.status(500).json({ error: 'Unable to update user permissions.' });
    }
  }
);

app.get(
  '/api/admin/settings',
  requireAuth,
  requireRole(['admin']),
  async (_req, res) => {
    try {
      const settings = await getAllSystemSettings();
      res.json({ settings });
    } catch (error) {
      console.error('Admin get settings error:', error);
      res.status(500).json({ error: 'Unable to load system settings.' });
    }
  }
);

app.put(
  '/api/admin/settings',
  requireAuth,
  requireRole(['admin']),
  async (req: AuthRequest, res) => {
    const ipHash = hashIp(extractClientIp(req));
    if (!req.authUser) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    try {
      const key = typeof req.body?.key === 'string' ? req.body.key.trim() : '';
      const value =
        typeof req.body?.value === 'string' ? req.body.value.trim() : '';
      if (!key || !value) {
        res.status(400).json({ error: 'Setting key and value are required.' });
        return;
      }

      if (key === 'rate_limit_rpm') {
        const rpm = Number.parseInt(value, 10);
        if (!Number.isFinite(rpm) || rpm < 30 || rpm > 600) {
          res.status(400).json({
            error: 'Rate limit must be between 30 and 600 requests per minute.',
          });
          return;
        }
      }

      const updated = await updateSystemSetting(key, value, req.authUser.id);
      if (!updated) {
        res.status(404).json({ error: 'System setting key not found.' });
        return;
      }

      await logActivity({
        actorId: req.authUser.id,
        actorEmail: req.authUser.email,
        actorRole: req.authUser.role,
        action: 'system_setting_updated',
        resource: `/api/admin/settings/${key}`,
        severity: 'info',
        ipHash,
        details: { key, value },
      });

      res.json({ setting: updated });
    } catch (error) {
      console.error('Admin update setting error:', error);
      res.status(500).json({ error: 'Unable to update system setting.' });
    }
  }
);

app.get(
  '/api/admin/logs',
  requireAuth,
  requireRole(['admin']),
  async (req, res) => {
    try {
      const severity =
        typeof req.query.severity === 'string' ? req.query.severity : 'all';
      const logs = await listActivityLogs(80, severity);
      res.json({ logs });
    } catch (error) {
      console.error('Admin list logs error:', error);
      res.status(500).json({ error: 'Unable to load activity logs.' });
    }
  }
);

app.get(
  '/api/admin/audits',
  requireAuth,
  requireRole(['admin']),
  async (_req, res) => {
    try {
      const audits = await listSecurityAudits();
      res.json({ audits });
    } catch (error) {
      console.error('Admin list audits error:', error);
      res.status(500).json({ error: 'Unable to load security audits.' });
    }
  }
);

app.post(
  '/api/admin/audits/run',
  requireAuth,
  requireRole(['admin']),
  async (req: AuthRequest, res) => {
    const ipHash = hashIp(extractClientIp(req));
    if (!req.authUser) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    try {
      const audit = await runAndRecordSecurityAudit(
        req.authUser.id,
        req.authUser.email
      );
      await logActivity({
        actorId: req.authUser.id,
        actorEmail: req.authUser.email,
        actorRole: req.authUser.role,
        action: 'security_audit_executed',
        resource: '/api/admin/audits/run',
        severity: audit.overallStatus === 'passed' ? 'info' : 'warning',
        ipHash,
        details: {
          checksPassed: audit.checksPassed,
          checksTotal: audit.checksTotal,
        },
      });
      res.status(201).json({ audit });
    } catch (error) {
      console.error('Run audit error:', error);
      res.status(500).json({ error: 'Unable to execute security audit.' });
    }
  }
);

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Kithline server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
