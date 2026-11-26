import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  Lock,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useAuth, type UserRole } from '../context/AuthContext.tsx';
import { AuthPage } from './AuthPage.tsx';

interface AdminUserRow {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  authProvider: string;
  role: UserRole;
  status: 'active' | 'suspended';
  lastLoginAt: string | null;
  createdAt: string;
}

interface SystemSettingRow {
  key: string;
  value: string;
  category: string;
  description: string;
  updatedAt: string;
}

interface ActivityLogRow {
  id: number;
  actorEmail: string;
  actorRole: string;
  action: string;
  resource: string;
  severity: 'info' | 'warning' | 'critical';
  ipHash: string;
  details: Record<string, unknown>;
  createdAt: string;
}

interface AuditRecord {
  id: number;
  triggeredByEmail: string;
  overallStatus: 'passed' | 'attention';
  checksPassed: number;
  checksTotal: number;
  findings: Array<{
    id: string;
    control: string;
    status: 'pass' | 'warn';
    detail: string;
  }>;
  createdAt: string;
}

type AdminTab = 'users' | 'settings' | 'logs' | 'audits';

export function AdminPage({
  onNavigate,
}: {
  onNavigate: (path: string) => void;
}) {
  const { user, apiFetch } = useAuth();
  const [tab, setTab] = useState<AdminTab>('users');
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [settings, setSettings] = useState<SystemSettingRow[]>([]);
  const [draftSettings, setDraftSettings] = useState<Record<string, string>>(
    {}
  );
  const [logs, setLogs] = useState<ActivityLogRow[]>([]);
  const [severityFilter, setSeverityFilter] = useState('all');
  const [audits, setAudits] = useState<AuditRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [runningAudit, setRunningAudit] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAdminData = useCallback(async () => {
    if (!user || user.role !== 'admin') return;
    setLoading(true);
    setError(null);
    try {
      const [usersRes, settingsRes, logsRes, auditsRes] = await Promise.all([
        apiFetch('/api/admin/users'),
        apiFetch('/api/admin/settings'),
        apiFetch(`/api/admin/logs?severity=${severityFilter}`),
        apiFetch('/api/admin/audits'),
      ]);

      if (!usersRes.ok || !settingsRes.ok || !logsRes.ok || !auditsRes.ok) {
        throw new Error('Unable to load administration console data.');
      }

      const uData = (await usersRes.json()) as { users: AdminUserRow[] };
      const sData = (await settingsRes.json()) as {
        settings: SystemSettingRow[];
      };
      const lData = (await logsRes.json()) as { logs: ActivityLogRow[] };
      const aData = (await auditsRes.json()) as { audits: AuditRecord[] };

      setUsers(uData.users);
      setSettings(sData.settings);
      const map: Record<string, string> = {};
      for (const s of sData.settings) {
        map[s.key] = s.value;
      }
      setDraftSettings(map);
      setLogs(lData.logs);
      setAudits(aData.audits);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load admin console.'
      );
    } finally {
      setLoading(false);
    }
  }, [apiFetch, severityFilter, user]);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  if (!user) {
    return <AuthPage onNavigate={onNavigate} redirectAfterAuth="/admin" />;
  }

  if (user.role !== 'admin') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-6">
        <div className="kith-surface max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <Lock className="mx-auto h-10 w-10 text-slate-700" />
          <h1 className="font-display mt-4 text-xl font-bold text-slate-900">
            Administrator Access Required
          </h1>
          <p className="kith-muted mt-2 text-sm text-slate-600">
            Your current role ({user.role}) does not include system
            administration permissions.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/dashboard')}
            className="mt-6 min-h-[44px] rounded-lg bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800"
          >
            Return to Dashboard
          </button>
        </div>
      </div>
    );
  }

  const handleUserUpdate = async (
    targetId: number,
    updates: { role?: UserRole; status?: 'active' | 'suspended' }
  ) => {
    setFeedback(null);
    setError(null);
    const res = await apiFetch(`/api/admin/users/${targetId}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setError(data.error || 'Could not update user.');
      return;
    }
    setFeedback('User permissions updated and logged.');
    await loadAdminData();
  };

  const handleSaveSetting = async (key: string) => {
    setFeedback(null);
    setError(null);
    const value = draftSettings[key] ?? '';
    const res = await apiFetch('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify({ key, value }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setError(data.error || 'Could not update setting.');
      return;
    }
    setFeedback(`Saved "${key}" across PostgreSQL configuration.`);
    await loadAdminData();
  };

  const handleRunAudit = async () => {
    setRunningAudit(true);
    setFeedback(null);
    setError(null);
    try {
      const res = await apiFetch('/api/admin/audits/run', { method: 'POST' });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Audit run failed.');
      }
      setFeedback('Security audit completed and archived.');
      await loadAdminData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Audit failed.');
    } finally {
      setRunningAudit(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      <header className="kith-surface border-b border-slate-200 bg-white px-6 py-4">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => onNavigate('/dashboard')}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Workspace</span>
            </button>
            <div>
              <p className="kith-muted text-xs text-slate-500">
                Administration · Role-Based Access Control
              </p>
              <h1 className="font-display text-xl font-bold text-slate-900">
                System Administration & Security Console
              </h1>
            </div>
          </div>

          <div className="text-right text-xs text-slate-600">
            <p className="font-semibold text-slate-900">{user.email}</p>
            <p>Administrator Role Verified</p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-6 py-8">
        {/* Admin Navigation Tabs */}
        <div className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-1.5 w-fit">
          <button
            type="button"
            onClick={() => setTab('users')}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold whitespace-nowrap ${
              tab === 'users'
                ? 'bg-teal-700 text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Users className="h-4 w-4" />
            <span>User Roles</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('settings')}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold whitespace-nowrap ${
              tab === 'settings'
                ? 'bg-teal-700 text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Settings className="h-4 w-4" />
            <span>System Settings</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('logs')}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold whitespace-nowrap ${
              tab === 'logs'
                ? 'bg-teal-700 text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Activity className="h-4 w-4" />
            <span>Activity Logs</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('audits')}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold whitespace-nowrap ${
              tab === 'audits'
                ? 'bg-teal-700 text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <ShieldCheck className="h-4 w-4" />
            <span>Security Audits</span>
          </button>
        </div>

        {feedback && (
          <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-medium text-teal-900">
            {feedback}
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
          >
            {error}
          </div>
        )}

        {loading && users.length === 0 ? (
          <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        ) : null}

        {/* TAB 1: RBAC & Users */}
        {tab === 'users' && (
          <div className="space-y-6">
            <section className="kith-surface rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="font-display text-lg font-bold text-slate-900">
                User Accounts & Role Assignments
              </h2>
              <p className="kith-muted mt-1 text-sm text-slate-600">
                Manage PostgreSQL user roles and account status. Suspending an
                account immediately revokes active sessions.
              </p>

              <div className="mt-5 overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-2.5 pr-4">User</th>
                      <th className="py-2.5 pr-4">Auth Source</th>
                      <th className="py-2.5 pr-4">Role</th>
                      <th className="py-2.5 pr-4">Status</th>
                      <th className="py-2.5 text-right">Account Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {users.map((u) => {
                      const isSelf = u.id === user.id;
                      return (
                        <tr key={u.id} className="hover:bg-slate-50">
                          <td className="py-3 pr-4">
                            <p className="font-semibold text-slate-900">
                              {u.displayName}
                            </p>
                            <p className="text-xs text-slate-500">{u.email}</p>
                          </td>
                          <td className="py-3 pr-4 font-mono text-xs text-slate-600">
                            {u.authProvider}
                          </td>
                          <td className="py-3 pr-4">
                            <select
                              aria-label={`Role for ${u.email}`}
                              disabled={isSelf}
                              value={u.role}
                              onChange={(e) =>
                                void handleUserUpdate(u.id, {
                                  role: e.target.value as UserRole,
                                })
                              }
                              className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold disabled:opacity-60"
                            >
                              <option value="admin">admin</option>
                              <option value="coordinator">coordinator</option>
                              <option value="analyst">analyst</option>
                              <option value="member">member</option>
                            </select>
                          </td>
                          <td className="py-3 pr-4">
                            <span
                              className={`text-xs font-semibold ${
                                u.status === 'active'
                                  ? 'text-emerald-700'
                                  : 'text-red-700'
                              }`}
                            >
                              {u.status === 'active' ? 'Active' : 'Suspended'}
                            </span>
                          </td>
                          <td className="py-3 text-right">
                            {isSelf ? (
                              <span className="text-xs text-slate-500">
                                Current Admin
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleUserUpdate(u.id, {
                                    status:
                                      u.status === 'active'
                                        ? 'suspended'
                                        : 'active',
                                  })
                                }
                                className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                              >
                                {u.status === 'active'
                                  ? 'Suspend'
                                  : 'Reactivate'}
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            {/* RBAC Matrix */}
            <section className="kith-surface rounded-2xl border border-slate-200 bg-white p-6">
              <h3 className="font-display text-base font-bold text-slate-900">
                Role Permissions Reference
              </h3>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-600">
                      <th className="py-2 pr-4">Capability</th>
                      <th className="py-2 pr-4">Admin</th>
                      <th className="py-2 pr-4">Coordinator</th>
                      <th className="py-2 pr-4">Analyst</th>
                      <th className="py-2">Member</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    <tr>
                      <td className="py-2.5 pr-4 font-medium">
                        Customize Dashboard Layout
                      </td>
                      <td className="py-2.5 pr-4">Full</td>
                      <td className="py-2.5 pr-4">Full</td>
                      <td className="py-2.5 pr-4">Full</td>
                      <td className="py-2.5">Full</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-4 font-medium">
                        Decrypt Private Session Notes
                      </td>
                      <td className="py-2.5 pr-4">Allowed</td>
                      <td className="py-2.5 pr-4">Allowed</td>
                      <td className="py-2.5 pr-4">Masked</td>
                      <td className="py-2.5">Masked</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-4 font-medium">
                        Manage Roles, Settings & Security Audits
                      </td>
                      <td className="py-2.5 pr-4 font-semibold text-teal-800">
                        Allowed
                      </td>
                      <td className="py-2.5 pr-4">Restricted</td>
                      <td className="py-2.5 pr-4">Restricted</td>
                      <td className="py-2.5">Restricted</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: System-Wide Settings */}
        {tab === 'settings' && (
          <section className="kith-surface rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="font-display text-lg font-bold text-slate-900">
              System-Wide Configuration
            </h2>
            <p className="kith-muted mt-1 text-sm text-slate-600">
              Changes take effect immediately across API rate limiting, cloud
              sync cadence, and security policies.
            </p>

            <div className="mt-6 divide-y divide-slate-200">
              {settings.map((s) => (
                <div
                  key={s.key}
                  className="flex flex-col justify-between gap-4 py-4 sm:flex-row sm:items-center"
                >
                  <div className="max-w-xl">
                    <p className="font-mono text-sm font-semibold text-slate-900">
                      {s.key}
                    </p>
                    <p className="kith-muted mt-0.5 text-xs text-slate-600">
                      {s.description}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      aria-label={`Value for ${s.key}`}
                      type="text"
                      value={draftSettings[s.key] ?? ''}
                      onChange={(e) =>
                        setDraftSettings((prev) => ({
                          ...prev,
                          [s.key]: e.target.value,
                        }))
                      }
                      className="min-h-[40px] w-44 rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSaveSetting(s.key)}
                      className="min-h-[40px] rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                    >
                      Save
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* TAB 3: Activity Logs */}
        {tab === 'logs' && (
          <section className="kith-surface rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Detailed Activity & Security Audit Trail
                </h2>
                <p className="kith-muted mt-1 text-sm text-slate-600">
                  Immutable PostgreSQL event ledger with privacy-hashed client
                  identifiers.
                </p>
              </div>

              <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
                {(['all', 'info', 'warning', 'critical'] as const).map(
                  (sev) => (
                    <button
                      key={sev}
                      type="button"
                      onClick={() => setSeverityFilter(sev)}
                      className={`min-h-[36px] rounded-md px-3 py-1 text-xs font-semibold capitalize ${
                        severityFilter === sev
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600'
                      }`}
                    >
                      {sev}
                    </button>
                  )
                )}
              </div>
            </div>

            <div className="mt-5 overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-600">
                    <th className="py-2.5 pr-4">Timestamp</th>
                    <th className="py-2.5 pr-4">Actor</th>
                    <th className="py-2.5 pr-4">Action</th>
                    <th className="py-2.5 pr-4">Resource</th>
                    <th className="py-2.5 pr-4">Severity</th>
                    <th className="py-2.5 text-right">IP Hash</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {logs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-4 font-mono text-slate-500 tabular-nums whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                      <td className="py-2.5 pr-4 font-medium text-slate-900">
                        {log.actorEmail} · {log.actorRole}
                      </td>
                      <td className="py-2.5 pr-4 font-mono text-slate-800">
                        {log.action}
                      </td>
                      <td className="py-2.5 pr-4 text-slate-600">
                        {log.resource}
                      </td>
                      <td className="py-2.5 pr-4 font-semibold">
                        <span
                          className={
                            log.severity === 'warning'
                              ? 'text-amber-700'
                              : log.severity === 'critical'
                                ? 'text-red-700'
                                : 'text-teal-800'
                          }
                        >
                          {log.severity}
                        </span>
                      </td>
                      <td className="py-2.5 text-right font-mono text-slate-500">
                        {log.ipHash}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* TAB 4: Security Audits */}
        {tab === 'audits' && (
          <section className="space-y-6">
            <div className="kith-surface flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Automated Security Posture Audit
                </h2>
                <p className="kith-muted mt-1 text-sm text-slate-600">
                  Verify encryption key configuration, SQL parameterization,
                  rate limiting, and RBAC coverage against live PostgreSQL state.
                </p>
              </div>
              <button
                type="button"
                disabled={runningAudit}
                onClick={handleRunAudit}
                className="min-h-[44px] rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60 whitespace-nowrap"
              >
                {runningAudit ? 'Running Checks...' : 'Run Security Audit'}
              </button>
            </div>

            {audits.map((audit) => (
              <div
                key={audit.id}
                className="kith-surface rounded-2xl border border-slate-200 bg-white p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
                  <div className="flex items-center gap-2.5">
                    {audit.overallStatus === 'passed' ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                    ) : (
                      <ShieldAlert className="h-5 w-5 text-amber-700" />
                    )}
                    <span className="font-display text-base font-bold text-slate-900">
                      Audit #{audit.id} · {audit.checksPassed}/
                      {audit.checksTotal} Controls Passed
                    </span>
                  </div>
                  <span className="font-mono text-xs text-slate-500">
                    {new Date(audit.createdAt).toLocaleString()} ·{' '}
                    {audit.triggeredByEmail}
                  </span>
                </div>

                <div className="mt-4 divide-y divide-slate-100">
                  {audit.findings.map((f) => (
                    <div
                      key={f.id}
                      className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center"
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {f.control}
                        </p>
                        <p className="kith-muted text-xs text-slate-600">
                          {f.detail}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 text-xs font-bold uppercase ${
                          f.status === 'pass'
                            ? 'text-emerald-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {f.status === 'pass' ? 'Verified' : 'Attention'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </section>
        )}
      </main>
    </div>
  );
}
