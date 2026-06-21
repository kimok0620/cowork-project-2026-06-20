// 인증·세션·RBAC 공통 모듈 (server.js → Cloudflare Worker 포팅)
// Cloudflare Workers는 nodejs_compat 로 node:crypto 전체 지원 (2025-04 이후)
import crypto from "node:crypto";

const PASSWORD_KEY_LENGTH = 64;
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;

export const now = () => new Date().toISOString();
export const addMinutes = (date, m) => new Date(date.getTime() + m * 60000).toISOString();
export const minutesAgo = (m) => new Date(Date.now() - m * 60000).toISOString();

export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

export async function readBody(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

export const clientIp = (request) =>
  String(request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "")
    .split(",")[0]
    .trim();

const userAgent = (request) => request.headers.get("user-agent") || null;

// ---- 비밀번호 해싱 ----
const legacyHashPassword = (password) => crypto.createHash("sha256").update(String(password)).digest("hex");

export const hashPassword = (password) => {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto
    .scryptSync(String(password), salt, PASSWORD_KEY_LENGTH, { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P, maxmem: 64 * 1024 * 1024 })
    .toString("hex");
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt}$${derived}`;
};

const safeEqualHex = (left, right) => {
  const l = Buffer.from(String(left), "hex");
  const r = Buffer.from(String(right), "hex");
  return l.length === r.length && crypto.timingSafeEqual(l, r);
};

export const verifyPassword = (password, storedHash) => {
  const stored = String(storedHash || "");
  if (stored.startsWith("scrypt$")) {
    const [, rawN, rawR, rawP, salt, expected] = stored.split("$");
    if (!rawN || !rawR || !rawP || !salt || !expected) return false;
    const derived = crypto
      .scryptSync(String(password), salt, PASSWORD_KEY_LENGTH, { N: Number(rawN), r: Number(rawR), p: Number(rawP), maxmem: 64 * 1024 * 1024 })
      .toString("hex");
    return safeEqualHex(derived, expected);
  }
  return /^[a-f0-9]{64}$/i.test(stored) && safeEqualHex(legacyHashPassword(password), stored);
};

export const passwordNeedsRehash = (h) => !String(h || "").startsWith("scrypt$");
export const tokenHash = (token) => crypto.createHash("sha256").update(String(token)).digest("hex");
export const generateTemporaryPassword = () => {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
  return Array.from(crypto.randomBytes(18), (b) => a[b % a.length]).join("");
};

// ---- 보안 설정 ----
const SECURITY_DEFAULTS = { sessionTimeoutMinutes: 120, loginMaxFailures: 5, lockoutMinutes: 15, passwordMinLength: 12 };

export async function getSecurity(sql) {
  const rows = await sql`SELECT key, value FROM security_settings`;
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  const num = (k) => {
    const v = Number(map[k]);
    return Number.isFinite(v) && v > 0 ? v : SECURITY_DEFAULTS[k];
  };
  return {
    sessionTimeoutMinutes: num("sessionTimeoutMinutes"),
    loginMaxFailures: num("loginMaxFailures"),
    lockoutMinutes: num("lockoutMinutes"),
    passwordMinLength: num("passwordMinLength"),
    mfaRequired: map.mfaRequired === "1",
    ipAllowlist: String(map.ipAllowlist || ""),
  };
}

const normalizeAllowlist = (value) =>
  String(value || "").split(",").map((s) => s.trim()).filter(Boolean);

export const validatePasswordPolicy = (password, sec, user = {}) => {
  const value = String(password || "");
  const common = new Set(["admin123", "password", "password1", "qwerty123", "123456789", "yeojeong123"]);
  if (value.length < sec.passwordMinLength) return `비밀번호는 최소 ${sec.passwordMinLength}자 이상이어야 합니다.`;
  if (common.has(value.toLowerCase())) return "쉽게 추측할 수 있는 비밀번호는 사용할 수 없습니다.";
  if (user.email && value.toLowerCase().includes(String(user.email).split("@")[0].toLowerCase()))
    return "이메일과 유사한 비밀번호는 사용할 수 없습니다.";
  if (user.name && value.includes(String(user.name))) return "이름이 포함된 비밀번호는 사용할 수 없습니다.";
  return "";
};

// ---- 사용자 / 권한 로딩 ----
export async function loadUser(sql, id) {
  const [u] = await sql`
    SELECT id, email, name, status, last_login_at AS "lastLoginAt", password_reset_required AS "passwordResetRequired"
    FROM admin_users WHERE id = ${id}`;
  return u || null;
}

async function loadRoles(sql, id) {
  return sql`
    SELECT r.code, r.name, aur.branch_id AS "branchId", b.name AS "branchName"
    FROM admin_user_roles aur
    JOIN roles r ON r.id = aur.role_id
    LEFT JOIN branches b ON b.id = aur.branch_id
    WHERE aur.admin_user_id = ${id} ORDER BY r.id`;
}

async function loadPermissions(sql, id) {
  return sql`
    SELECT p.resource, p.action, rp.scope, aur.branch_id AS "branchId"
    FROM admin_user_roles aur
    JOIN role_permissions rp ON rp.role_id = aur.role_id
    JOIN permissions p ON p.id = rp.permission_id
    WHERE aur.admin_user_id = ${id}`;
}

export async function buildUserPayload(sql, user) {
  const [roles, permissions] = await Promise.all([loadRoles(sql, user.id), loadPermissions(sql, user.id)]);
  return { ...user, roles, permissions };
}

export async function branchRows(sql) {
  return sql`SELECT id, code, name FROM branches WHERE is_active = 1 ORDER BY id`;
}

export function hasPermission(user, resource, action, target = null) {
  if (!user || user.status !== "active") return false;
  return user.permissions.some((p) => {
    if (p.resource !== resource || p.action !== action) return false;
    if (!target) return true;
    if (p.scope === "all") return true;
    if (p.scope === "own" && target.createdBy === user.id) return true;
    if (p.scope === "branch" && target.branchId != null && p.branchId === target.branchId) return true;
    return false;
  });
}

// ---- 감사 로그 / 로그인 시도 ----
export async function createAuditLog(sql, request, user, action, resource, resourceId, before = null, after = null) {
  await sql`
    INSERT INTO audit_logs (actor_user_id, actor_name, action, resource, resource_id, before_data, after_data, ip_address, user_agent)
    VALUES (${user?.id || null}, ${user?.name || "시스템"}, ${action}, ${resource}, ${resourceId || null},
            ${before ? JSON.stringify(before) : null}, ${after ? JSON.stringify(after) : null},
            ${clientIp(request) || null}, ${userAgent(request)})`;
}

async function recordLoginAttempt(sql, request, email, user, success, reason = "") {
  await sql`
    INSERT INTO login_attempts (email, admin_user_id, success, reason, ip_address, user_agent, created_at)
    VALUES (${String(email || "").toLowerCase()}, ${user?.id || null}, ${success ? 1 : 0}, ${reason},
            ${clientIp(request) || null}, ${userAgent(request)}, ${now()})`;
}

async function recentFailedLoginCount(sql, request, email, sec) {
  const [row] = await sql`
    SELECT COUNT(*)::int AS count FROM login_attempts
    WHERE success = 0 AND created_at >= ${minutesAgo(sec.lockoutMinutes)}
      AND (LOWER(email) = LOWER(${email}) OR ip_address = ${clientIp(request)})`;
  return row.count;
}

const isUserLocked = (user) =>
  !!user && (user.status === "locked" || (user.locked_until && new Date(user.locked_until).getTime() > Date.now()));

async function resetLoginFailures(sql, userId) {
  await sql`UPDATE admin_users SET failed_login_count = 0, last_failed_login_at = NULL, locked_until = NULL, status = 'active', updated_at = ${now()} WHERE id = ${userId}`;
}

async function registerFailedLogin(sql, request, user, email, reason, sec) {
  await recordLoginAttempt(sql, request, email, user, false, reason);
  await createAuditLog(sql, request, user || null, "admin.login_failed", "admin_user", user?.id || null, null, {
    email: String(email || "").toLowerCase(),
    reason,
  });
  if (!user) return;
  const failedCount = Number(user.failed_login_count || 0) + 1;
  await sql`UPDATE admin_users SET failed_login_count = ${failedCount}, last_failed_login_at = ${now()}, updated_at = ${now()} WHERE id = ${user.id}`;
  if (failedCount >= sec.loginMaxFailures) {
    const lockedUntil = addMinutes(new Date(), sec.lockoutMinutes);
    await sql`UPDATE admin_users SET status = 'locked', locked_until = ${lockedUntil}, updated_at = ${now()} WHERE id = ${user.id}`;
    await createAuditLog(sql, request, user, "admin.account_locked", "admin_user", user.id, null, { lockedUntil, reason: "login_failures" });
  }
}

// ---- 세션 ----
async function createSession(sql, request, userId, sec) {
  const token = crypto.randomBytes(32).toString("base64url");
  const createdAt = now();
  const expiresAt = addMinutes(new Date(), sec.sessionTimeoutMinutes);
  await sql`
    INSERT INTO admin_sessions (token_hash, admin_user_id, ip_address, user_agent, created_at, last_seen_at, expires_at)
    VALUES (${tokenHash(token)}, ${userId}, ${clientIp(request) || null}, ${userAgent(request)}, ${createdAt}, ${createdAt}, ${expiresAt})`;
  return { token, expiresAt };
}

function bearerToken(request) {
  const h = request.headers.get("authorization") || "";
  return h.startsWith("Bearer ") ? h.slice(7) : "";
}

export async function revokeSessionToken(sql, token) {
  if (!token) return;
  await sql`UPDATE admin_sessions SET revoked_at = ${now()} WHERE token_hash = ${tokenHash(token)} AND revoked_at IS NULL`;
}

export async function authUser(sql, request) {
  const token = bearerToken(request);
  if (!token) return null;
  const [row] = await sql`
    SELECT id, admin_user_id AS "userId", expires_at AS "expiresAt", revoked_at AS "revokedAt"
    FROM admin_sessions WHERE token_hash = ${tokenHash(token)}`;
  if (!row || row.revokedAt || new Date(row.expiresAt).getTime() <= Date.now()) {
    if (token) await revokeSessionToken(sql, token);
    return null;
  }
  const user = await loadUser(sql, row.userId);
  if (!user || user.status !== "active") {
    await revokeSessionToken(sql, token);
    return null;
  }
  await sql`UPDATE admin_sessions SET last_seen_at = ${now()} WHERE id = ${row.id}`;
  return buildUserPayload(sql, user);
}

// ---- 인증 라우트 처리 (해당 없으면 null 반환) ----
export async function handleAuthRoutes(sql, request, env, pathname) {
  const method = request.method;

  if (method === "POST" && pathname === "/api/admin/login") {
    const body = await readBody(request);
    const email = String(body.email || "").trim().toLowerCase();
    const sec = await getSecurity(sql);

    const allowed = normalizeAllowlist(sec.ipAllowlist);
    if (allowed.length && !allowed.includes(clientIp(request))) {
      await recordLoginAttempt(sql, request, email, null, false, "ip_denied");
      return json({ message: "허용되지 않은 접속 위치입니다." }, 403);
    }
    if ((await recentFailedLoginCount(sql, request, email, sec)) >= sec.loginMaxFailures * 2) {
      await recordLoginAttempt(sql, request, email, null, false, "rate_limited");
      return json({ message: "로그인 실패가 많아 잠시 후 다시 시도해주세요." }, 429);
    }

    const [user] = await sql`
      SELECT id, email, name, status, password_hash, failed_login_count, locked_until
      FROM admin_users WHERE LOWER(email) = LOWER(${email})`;

    if (user?.status === "locked" && user.locked_until && new Date(user.locked_until).getTime() <= Date.now()) {
      await resetLoginFailures(sql, user.id);
      user.status = "active";
      user.failed_login_count = 0;
      user.locked_until = null;
    }

    if (!user || !verifyPassword(String(body.password || ""), user.password_hash)) {
      await registerFailedLogin(sql, request, user, email, user ? "bad_password" : "unknown_account", sec);
      return json({ message: "관리자 계정 정보를 확인해주세요." }, 401);
    }
    if (isUserLocked(user)) {
      await recordLoginAttempt(sql, request, email, user, false, "locked");
      return json({ message: "로그인 실패 횟수 초과로 계정이 잠겼습니다. 보안관리에서 해제할 수 있습니다." }, 423);
    }
    if (user.status !== "active") {
      await recordLoginAttempt(sql, request, email, user, false, "inactive");
      return json({ message: "비활성화된 관리자 계정입니다." }, 403);
    }

    if (passwordNeedsRehash(user.password_hash)) {
      await sql`UPDATE admin_users SET password_hash = ${hashPassword(String(body.password || ""))}, updated_at = ${now()} WHERE id = ${user.id}`;
    }
    await resetLoginFailures(sql, user.id);
    await sql`UPDATE admin_users SET last_login_at = ${now()}, updated_at = ${now()} WHERE id = ${user.id}`;
    await recordLoginAttempt(sql, request, email, user, true, "ok");

    const session = await createSession(sql, request, user.id, sec);
    const payload = await buildUserPayload(sql, await loadUser(sql, user.id));
    await createAuditLog(sql, request, payload, "admin.login", "admin_user", user.id, null, { email: user.email, expiresAt: session.expiresAt });
    return json({ token: session.token, expiresAt: session.expiresAt, user: payload, branches: await branchRows(sql) });
  }

  // 아래부터는 인증 필요
  const user = await authUser(sql, request);
  if (!user) return json({ message: "인증이 필요합니다." }, 401);

  if (method === "GET" && pathname === "/api/admin/me") {
    return json({ user, branches: await branchRows(sql) });
  }

  if (method === "POST" && pathname === "/api/admin/logout") {
    await createAuditLog(sql, request, user, "admin.logout", "admin_user", user.id);
    await revokeSessionToken(sql, bearerToken(request));
    return json({ ok: true });
  }

  if (method === "POST" && pathname === "/api/admin/me/password") {
    const body = await readBody(request);
    const [current] = await sql`SELECT id, email, name, password_hash FROM admin_users WHERE id = ${user.id}`;
    if (!current || !verifyPassword(String(body.currentPassword || ""), current.password_hash)) {
      return json({ message: "현재 비밀번호를 확인해주세요." }, 400);
    }
    const sec = await getSecurity(sql);
    const nextPassword = String(body.newPassword || "");
    const policyError = validatePasswordPolicy(nextPassword, sec, current);
    if (policyError) return json({ message: policyError }, 400);
    if (verifyPassword(nextPassword, current.password_hash)) return json({ message: "기존 비밀번호와 다른 비밀번호를 사용해주세요." }, 400);

    const token = bearerToken(request);
    await sql`UPDATE admin_users SET password_hash = ${hashPassword(nextPassword)}, password_changed_at = ${now()}, password_reset_required = 0, updated_at = ${now()} WHERE id = ${user.id}`;
    await sql`UPDATE admin_sessions SET revoked_at = ${now()} WHERE admin_user_id = ${user.id} AND token_hash <> ${tokenHash(token)} AND revoked_at IS NULL`;
    await createAuditLog(sql, request, user, "admin.password_changed", "admin_user", user.id, null, { revokedOtherSessions: true });
    return json({ ok: true });
  }

  // 인증은 됐지만 아직 포팅 안 된 관리자 API
  return json({ message: "이 관리자 기능은 현재 이전 작업 중입니다.", authenticated: true }, 501);
}
