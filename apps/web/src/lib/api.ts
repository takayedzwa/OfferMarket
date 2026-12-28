// API Client for OfferMarket Backend
import axios from 'axios';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

// Create axios instance with default config
export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth headers
api.interceptors.request.use((config) => {
  // Add JWT token from localStorage
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('accessToken');

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

// Response interceptor for error handling with automatic token refresh
let isRefreshing = false;
let failedQueue: Array<{ resolve: (value: any) => void; reject: (reason: any) => void }> = [];

const processQueue = (error: any, token: string | null = null) => {
  failedQueue.forEach(({ resolve, reject }) => {
    if (error) {
      reject(error);
    } else {
      resolve(token);
    }
  });
  failedQueue = [];
};

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // A 401 from the auth endpoints themselves (login, register, refresh,
    // forgot/reset-password) means "bad credentials" or "invalid token" — not
    // "the access token expired." Retrying those via the refresh flow is wrong
    // (it would loop /auth/refresh 401 -> /auth/refresh -> ... and never surface
    // the real error to the caller). Reject them directly.
    const isAuthEndpoint =
      originalRequest?.url?.startsWith('/auth/login') ||
      originalRequest?.url?.startsWith('/auth/register') ||
      originalRequest?.url?.startsWith('/auth/refresh') ||
      originalRequest?.url?.startsWith('/auth/forgot-password') ||
      originalRequest?.url?.startsWith('/auth/reset-password');

    if (error.response?.status === 401 && !originalRequest._retry && !isAuthEndpoint) {
      if (isRefreshing) {
        // Queue this request until the refresh completes
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        }).then((token) => {
          originalRequest.headers.Authorization = `Bearer ${token}`;
          return api(originalRequest);
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      const refreshToken = localStorage.getItem('refreshToken');
      if (!refreshToken) {
        // No refresh token — clear credentials and reject. We deliberately do
        // NOT hard-navigate to /login here: this interceptor runs on EVERY 401,
        // including the `/auth/me` probe AuthProvider fires on mount for
        // logged-out visitors on public pages (landing/login). Navigating here
        // caused an infinite reload loop (`/auth/me` 401 -> reload /login ->
        // `/auth/me` 401 -> ...). Route-level redirect-to-login for protected
        // pages is owned by AuthContext, which knows the current path.
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
        // Reset the refresh lock — without this, the early return left
        // isRefreshing stuck true, so every subsequent 401 on the page was
        // pushed onto failedQueue and hung forever (the queue is only drained
        // when a refresh completes, which never happens with no refresh token).
        isRefreshing = false;
        return Promise.reject(error);
      }

      try {
        const response = await api.post('/auth/refresh', { refreshToken });
        const newAccessToken = response.data.accessToken;
        const newRefreshToken = response.data.refreshToken;

        localStorage.setItem('accessToken', newAccessToken);
        if (newRefreshToken) {
          localStorage.setItem('refreshToken', newRefreshToken);
        }

        processQueue(null, newAccessToken);

        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        return api(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);
        // Refresh failed (expired/revoked) — clear credentials and reject.
        // AuthContext handles the redirect to login for protected pages; do
        // NOT reload here (see the no-refresh-token branch above).
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    // 403 with the email-not-verified code: the server-side VerifiedEmailGuard
    // blocked a transactional action (offers, messaging, ratings, doc upload).
    // Send the user to verify their email so they can verify and retry. This is
    // the server-driven gate — it fires even if a client-side guard was bypassed.
    // Skip when already on /verify-email (avoid a redirect loop).
    if (
      error.response?.status === 403 &&
      error.response?.data?.code === 'auth.email_not_verified' &&
      typeof window !== 'undefined' &&
      !window.location.pathname.startsWith('/verify-email')
    ) {
      window.location.assign('/verify-email');
    }

    return Promise.reject(error);
  }
);

// ============================================================================
// AUTH API
// ============================================================================

export const authApi = {
  registerWorker: (email: string, password: string, phone?: string, referralCode?: string) =>
    api.post('/auth/register/worker', { email, password, phone, ...(referralCode ? { referralCode } : {}) }),

  registerEmployer: (
    email: string,
    password: string,
    phone: string,
    company: { name: string; kvkNumber: string; website?: string },
    referralCode?: string,
  ) =>
    api.post('/auth/register/employer', { email, password, phone, company, ...(referralCode ? { referralCode } : {}) }),

  login: (email: string, password: string) =>
    api.post('/auth/login', { email, password }),

  // Request a verification code for the authenticated user's email or phone.
  // Sent automatically right after registration; this is also the "resend" the
  // verify-email UI calls. The raw code is delivered out-of-band (email) and is
  // never in the response.
  sendVerificationCode: (type: 'EMAIL' | 'PHONE' = 'EMAIL') =>
    api.post('/auth/send-verification-code', { type }),

  // Submit the 6-digit code to verify the authenticated user's email.
  verifyEmail: (code: string) =>
    api.post('/auth/verify-email', { code }),

  // Verify via the magic-link token (clicked from the email). Public endpoint —
  // the 256-bit token authenticates the request, no JWT/session required.
  verifyEmailToken: (token: string) =>
    api.post('/auth/verify-email-token', { token }),

  forgotPassword: (email: string) =>
    api.post('/auth/forgot-password', { email }),

  resetPassword: (token: string, newPassword: string) =>
    api.post('/auth/reset-password', { token, newPassword }),

  // Refresh the access token using a valid refresh token
  refreshToken: (refreshToken: string) =>
    api.post('/auth/refresh', { refreshToken }),

  // i18n: persist the user's preferred UI/email locale server-side so it
  // survives across sessions/devices and drives server-side email rendering.
  updatePreferredLocale: (preferredLocale: string) =>
    api.patch('/auth/me/preferred-locale', { preferredLocale }),

  updateDigestFrequency: (digestFrequency: 'AUTO' | 'WEEKLY' | 'MONTHLY' | 'OFF') =>
    api.patch('/auth/me/digest-frequency', { digestFrequency }),

  logout: () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('accessToken');
      localStorage.removeItem('refreshToken');
    }
  },
};

// ============================================================================
// PUBLIC EMAIL PREFERENCES API (token-authenticated, no login)
// ============================================================================
export const emailPreferencesApi = {
  get: (token: string) => api.get('/email-preferences', { params: { token } }),
  update: (payload: {
    token: string;
    digestFrequency?: 'AUTO' | 'WEEKLY' | 'MONTHLY' | 'OFF';
    nudgeConsent?: boolean;
  }) => api.post('/email-preferences', payload),
};

// ============================================================================
// REFERRALS API
// ============================================================================

// User-facing referral program endpoints (referral code, progress, rewards).
// Everything is keyed to the JWT identity — ids/counts are never sent to the
// backend, which derives progress server-side.
export const referralsApi = {
  // Code + shareable link + progress + reward history in one payload.
  getMyReferralInfo: () => api.get('/referrals/me'),

  // Referred users + qualification status (paginated).
  listMyReferrals: (params?: { page?: number; limit?: number }) =>
    api.get('/referrals/me/referrals', { params }),

  // Reward ledger (paginated).
  listMyRewards: (params?: { page?: number; limit?: number }) =>
    api.get('/referrals/me/rewards', { params }),
};

/**
 * Admin referral-program management (AdminGuard on the server). Uses the
 * axios client per A-L3 (central auth header + 401/refresh handling).
 */
export const referralAdminApi = {
  getSettings: () => api.get('/admin/referrals/settings'),

  // Partial update — omitted fields keep their stored values (merged server-side).
  updateSettings: (settings: {
    enabled?: boolean;
    rewardsEnabled?: boolean;
    recurringRewards?: boolean;
    threshold?: number;
    rewardType?: string;
    rewardAmountMinor?: number;
    rewardCurrency?: string;
    qualificationRule?: string;
  }) => api.patch('/admin/referrals/settings', settings),

  listReferrals: (params?: { page?: number; limit?: number; status?: string; referrerId?: string }) =>
    api.get('/admin/referrals', { params }),

  listRewards: (params?: { page?: number; limit?: number; status?: string; ownerId?: string }) =>
    api.get('/admin/referrals/rewards', { params }),

  // Manual fulfillment (or retry of a FAILED reward).
  fulfillReward: (rewardId: string) => api.post(`/admin/referrals/rewards/${rewardId}/fulfill`),

  // Void a PENDING/FAILED reward (fraud etc.) — FULFILLED is final.
  cancelReward: (rewardId: string, reason?: string) =>
    api.post(`/admin/referrals/rewards/${rewardId}/cancel`, { reason }),

  // Void a referral attributed/qualified in error.
  invalidateReferral: (referralId: string, reason?: string) =>
    api.post(`/admin/referrals/${referralId}/invalidate`, { reason }),
};

/**
 * Admin console API helpers. Endpoints are ADMIN-only (AdminGuard on the
 * server). The axios `api` instance attaches the JWT from localStorage and
 * handles 401/refresh centrally — A-L3: admin pages use these instead of raw
 * fetch() so auth headers and error handling aren't duplicated per page.
 */
export const adminApi = {
  getDashboardStats: () => api.get('/admin/dashboard-stats'),

  getUsers: (params?: {
    page?: number;
    limit?: number;
    role?: string;
    status?: string;
    search?: string;
  }) => api.get('/admin/users', { params }),

  getUserById: (id: string) => api.get(`/admin/users/${id}`),

  suspendUser: (id: string, reason?: string) =>
    api.post(`/admin/users/${id}/suspend`, { reason }),

  banUser: (id: string, reason?: string) =>
    api.post(`/admin/users/${id}/ban`, { reason }),

  restoreUser: (id: string) =>
    api.post(`/admin/users/${id}/restore`),

  getAuditLogs: (params?: {
    page?: number;
    limit?: number;
    userId?: string;
    adminId?: string;
    action?: string;
    entityType?: string;
    dateFrom?: string;
    dateTo?: string;
  }) => api.get('/admin/audit-logs', { params }),

  createStaffUser: (data: {
    email: string;
    password: string;
    role: 'ADMIN' | 'SUPPORT';
    firstName: string;
    lastName: string;
    phone?: string;
  }) => api.post('/admin/users/staff', data),

  // Worker credential review (certifications: BIG-registration, VOG, insurance)
  getPendingCertifications: (params?: { page?: number; limit?: number }) =>
    api.get('/admin/certifications/pending', { params }),

  verifyCertification: (id: string, notes?: string) =>
    api.post(`/admin/certifications/${id}/verify`, { notes }),

  rejectCertification: (id: string, reason: string) =>
    api.post(`/admin/certifications/${id}/reject`, { reason }),
};

// ============================================================================
// TRUST / FRAUD ADMIN API (ADMIN + SUPPORT)
// ============================================================================
export const trustApi = {
  // Suspicious-activity dashboard: counts + recent activities + indicators
  getSuspiciousActivities: () => api.get('/trust/suspicious-activity'),

  // Submit a verification document for the acting employer's own profile.
  // SECURITY: employerId is the employer's own id (resolved from /employers/me),
  // and the backend re-resolves it from the JWT and rejects path mismatches
  // (IDOR), so a client cannot submit documents on behalf of another employer.
  // The `key` is the server-generated object key returned by the presign step —
  // never a self-supplied URL — and the backend validates it belongs to this
  // employer before persisting.
  submitEmployerDocument: (
    employerId: string,
    data: {
      documentType: string;
      key: string;
      fileHash: string;
      mimeType: string;
      metadata?: Record<string, any>;
    },
  ) => api.post(`/trust/employers/${employerId}/documents`, data),

  // Employer verification status (ADMIN/SUPPORT only). Each verification
  // document includes a short-lived presigned `downloadUrl` for private S3
  // retrieval instead of a long-lived public object URL.
  getEmployerVerification: (employerId: string) =>
    api.get(`/trust/employers/${employerId}/verification`),
};

// ============================================================================
// PRIVACY (GDPR) ADMIN API
// ============================================================================
export const privacyAdminApi = {
  getRequests: (params?: {
    page?: number;
    limit?: number;
    status?: string;
    requestType?: string;
    userId?: string;
  }) => api.get('/privacy/admin/requests', { params }),

  getBreaches: (params?: { page?: number; limit?: number }) =>
    api.get('/privacy/admin/breaches', { params }),
};

// ============================================================================
// DSA (Digital Services Act) ADMIN API
// ============================================================================
export const dsaAdminApi = {
  getReports: (params?: {
    page?: number;
    limit?: number;
    status?: string;
    category?: string;
    priority?: string;
    targetType?: string;
  }) => api.get('/dsa/admin/reports', { params }),

  getComplaints: (params?: {
    page?: number;
    limit?: number;
    status?: string;
    complaintType?: string;
  }) => api.get('/dsa/admin/complaints', { params }),
};

// ============================================================================
// SUPPORT ADMIN API (ADMIN + SUPPORT)
// ============================================================================
export const supportAdminApi = {
  getDashboard: () => api.get('/support/dashboard'),

  getTickets: (params?: { status?: string; page?: number; limit?: number }) =>
    api.get('/support/tickets', { params }),

  getUsers: (params?: {
    page?: number;
    limit?: number;
    search?: string;
    role?: string;
    status?: string;
  }) => api.get('/support/users', { params }),
};

// ============================================================================
// ENUMS API
// ============================================================================

export const enumsApi = {
  // Get all enums at once
  getAll: () => api.get('/enums'),

  // Individual enum endpoints
  getAvailability: () => api.get('/enums/availability'),
  getProfileVisibility: () => api.get('/enums/profile-visibility'),
  getSkillLevel: () => api.get('/enums/skill-level'),
  getWorkSchedule: () => api.get('/enums/work-schedule'),
  getIndustry: () => api.get('/enums/industry'),
  getCareerPriority: () => api.get('/enums/career-priority'),
  getEmploymentType: () => api.get('/enums/employment-type'),
  getSpecialization: () => api.get('/enums/specialization'),
  getWorkAuthorization: () => api.get('/enums/work-authorization'),
  getLanguageLevel: () => api.get('/enums/language-level'),
  getTicketCategory: () => api.get('/enums/ticket-category'),
  getTicketPriority: () => api.get('/enums/ticket-priority'),
  getTicketStatus: () => api.get('/enums/ticket-status'),
};

// ============================================================================
// REGIONS API
// ============================================================================

export const regionsApi = {
  getRegions: (params?: { type?: string; province?: string; parentId?: string }) =>
    api.get('/regions', { params }),

  resolveRegion: (data: {
    countryCode: string;
    countryName?: string;
    provinceCode: string;
    provinceName: string;
    cityName: string;
    cityLatitude?: string;
    cityLongitude?: string;
  }) => api.post('/regions/resolve', data),
};

// ============================================================================
// WORKER API
// ============================================================================

export const workersApi = {
  // Get available trades
  getTrades: () => api.get('/workers/trades'),

  // Get available specializations
  getSpecializations: () => api.get('/workers/specializations'),

  // Get skills catalog
  getSkillsCatalog: (category?: string) => api.get('/workers/skills', { params: { category } }),

  // Search workers (for employers)
  searchWorkers: (params?: any) => api.get('/workers/search', { params }),

  // Get my private profile
  // SECURITY: userId is no longer sent as a query param. The backend extracts
  // it from the JWT token, preventing IDOR attacks.
  getMyProfile: () => api.get('/workers/me'),

  // Get my aggregate profile performance (k-anonymity gated server-side)
  getMyStats: (days: 7 | 30 = 7) =>
    api.get('/workers/me/stats', { params: { days } }),

  // Create worker profile
  createProfile: (data: any) => api.post('/workers', data),

  // Update worker profile
  updateProfile: (data: any) => api.patch('/workers/me', data),

  // Get public profile (anonymous - for employers viewing)
  getPublicProfile: (publicId: string, employerId?: string) =>
    api.get(`/workers/${publicId}`, { params: { employerId } }),

  // ============================================================================
  // PROFILE SKILLS CRUD
  // ============================================================================

  addSkill: (data: any) => api.post('/workers/me/skills', data),

  updateSkill: (id: string, data: any) => api.patch(`/workers/me/skills/${id}`, data),

  removeSkill: (id: string) => api.delete(`/workers/me/skills/${id}`),

  // ============================================================================
  // CERTIFICATIONS CRUD
  // ============================================================================

  addCertification: (data: any) => api.post('/workers/me/certifications', data),

  updateCertification: (id: string, data: any) => api.patch(`/workers/me/certifications/${id}`, data),

  removeCertification: (id: string) => api.delete(`/workers/me/certifications/${id}`),

  // ============================================================================
  // LANGUAGES CRUD
  // ============================================================================

  addLanguage: (data: any) => api.post('/workers/me/languages', data),

  updateLanguage: (id: string, data: any) => api.patch(`/workers/me/languages/${id}`, data),

  removeLanguage: (id: string) => api.delete(`/workers/me/languages/${id}`),

  // ============================================================================
  // EDUCATION CRUD
  // ============================================================================

  addEducation: (data: any) => api.post('/workers/me/education', data),

  updateEducation: (id: string, data: any) => api.patch(`/workers/me/education/${id}`, data),

  removeEducation: (id: string) => api.delete(`/workers/me/education/${id}`),

  // ============================================================================
  // PROJECT EXPERIENCE CRUD
  // ============================================================================

  addProjectExperience: (data: any) => api.post('/workers/me/projects', data),

  updateProjectExperience: (id: string, data: any) => api.patch(`/workers/me/projects/${id}`, data),

  removeProjectExperience: (id: string) => api.delete(`/workers/me/projects/${id}`),

  // ============================================================================
  // PRIVACY & VISIBILITY
  // ============================================================================

  // Block a company
  blockCompany: (employerId: string, reason?: string) =>
    api.post('/workers/me/block', { employerId, reason }),

  // Unblock a company
  unblockCompany: (employerId: string) =>
    api.delete(`/workers/me/block/${employerId}`),

  // Get blocked companies
  getBlockedCompanies: () => api.get('/workers/me/blocked'),

  // Update visibility
  updateVisibility: (visibility: 'ALL_VERIFIED' | 'SELECTED_COMPANIES' | 'HIDDEN') =>
    api.patch('/workers/me/visibility', { visibility }),

  // ============================================================================
  // VISIBLE COMPANIES (SELECTED_COMPANIES Visibility)
  // ============================================================================

  // Add a company to the visible companies list
  addVisibleCompany: (employerId: string) =>
    api.post('/workers/me/visible-companies', { employerId }),

  // Remove a company from the visible companies list
  removeVisibleCompany: (employerId: string) =>
    api.delete(`/workers/me/visible-companies/${employerId}`),

  // Get all visible companies
  getVisibleCompanies: () =>
    api.get('/workers/me/visible-companies'),

  // Delete profile
  deleteProfile: () => api.delete('/workers/me'),
};

// ============================================================================
// EMPLOYER API
// ============================================================================

export const employersApi = {
  // SECURITY: userId is no longer sent as a query param. The backend extracts
  // it from the JWT token, preventing IDOR attacks.
  getMyProfile: () => api.get('/employers/me'),

  // Create employer profile
  createProfile: (data: any) => api.post('/employers', data),

  // Update employer profile
  updateProfile: (data: any) => api.patch('/employers/me', data),

  // Get verification status
  getVerificationStatus: () => api.get('/employers/me/verification'),

  // Get company details
  getMyCompany: () => api.get('/employers/me'),
};

// ============================================================================
// RATINGS API
// SECURITY: All authenticated endpoints use the JWT token for userId.
// No userId query params are sent — the backend extracts identity from the token.
// ============================================================================

export const ratingsApi = {
  // Create a rating (authenticated)
  createRating: (data: any) => api.post('/ratings', data),

  // Get my ratings (authenticated)
  getMyRatings: () => api.get('/ratings/my'),

  // Get employer ratings (public)
  getEmployerRatings: (employerId: string, limit: number = 5, offset: number = 0) =>
    api.get(`/ratings/employer/${employerId}`, { params: { limit, offset } }),

  // Get employer rating stats (public)
  getEmployerRatingStats: (employerId: string) =>
    api.get(`/ratings/employer/${employerId}/stats`),

  // Get employer trust score (public)
  getEmployerTrustScore: (employerId: string) =>
    api.get(`/ratings/employer/${employerId}/trust-score`),

  // Update a rating (authenticated)
  updateRating: (ratingId: string, data: any) =>
    api.patch(`/ratings/${ratingId}`, data),

  // Get rating by ID (authenticated)
  getRatingById: (ratingId: string) =>
    api.get(`/ratings/${ratingId}`),
};

// ============================================================================
// OFFERS API
// ============================================================================

export const offersApi = {
  // Create offer — the acting employer is derived from the JWT server-side
  createOffer: (data: any) => {
    return api.post('/offers', data);
  },

  // Get offer details (worker)
  getOffer: (id: string) => {
    return api.get(`/offers/${id}`);
  },

  // Get offer details (employer) — ownership resolved from the JWT
  getEmployerOfferDetail: (id: string) =>
    api.get(`/offers/${id}/detail`),

  // Update offer (employer) — ownership resolved from the JWT
  updateOffer: (id: string, data: any) =>
    api.patch(`/offers/${id}`, data),

  // Submit offer (employer) — ownership resolved from the JWT
  submitOffer: (id: string) =>
    api.post(`/offers/${id}/submit`),

  // Accept offer
  acceptOffer: (id: string) => {
    return api.post(`/offers/${id}/accept`);
  },

  // Reject offer
  rejectOffer: (id: string, reason?: string, feedback?: string) => {
    return api.post(`/offers/${id}/reject`, { reason, feedback });
  },

  // Shortlist offer
  shortlistOffer: (id: string) => {
    return api.post(`/offers/${id}/shortlist`);
  },

  // Counter offer
  counterOffer: (id: string, data: any) => {
    return api.post(`/offers/${id}/counter`, data);
  },

  // Withdraw offer (employer) — ownership resolved from the JWT
  withdrawOffer: (id: string, reason?: string) =>
    api.post(`/offers/${id}/withdraw`, { reason }),

  // List offers (filtered by status). The scope (employer vs worker) is
  // resolved from the authenticated user's role on the server, so workerId/
  // employerId are no longer accepted from the client.
  listOffers: (params?: {
    status?: string;
    page?: number;
    limit?: number;
  }) => api.get('/offers', { params }),

  // Get offers for worker
  getWorkerOffers: () => {
    return api.get('/offers/worker/me');
  },

  // Get offers for employer — scoped to the authenticated employer (JWT)
  getEmployerOffers: () => {
    return api.get('/offers');
  },
};

// ============================================================================
// BILLING API
// ============================================================================

export const billingApi = {
  // Employer endpoints
  getMyInvoices: (params?: { unpaidOnly?: boolean; status?: string; page?: number; limit?: number }) =>
    api.get('/billing/invoices', { params }),

  getInvoice: (invoiceId: string) =>
    api.get(`/billing/invoices/${invoiceId}`),

  getInvoiceSummary: () =>
    api.get('/billing/invoices/summary'),

  // Admin endpoints
  adminGetInvoices: (params?: { employerId?: string; status?: string; page?: number; limit?: number }) =>
    api.get('/billing/admin/invoices', { params }),

  adminGetInvoice: (invoiceId: string) =>
    api.get(`/billing/admin/invoices/${invoiceId}`),

  adminMarkInvoicePaid: (invoiceId: string, data?: { paymentReference?: string; paymentMethod?: string; notes?: string }) =>
    api.post(`/billing/admin/invoices/${invoiceId}/mark-paid`, data),

  adminCancelInvoice: (invoiceId: string, reason?: string) =>
    api.post(`/billing/admin/invoices/${invoiceId}/cancel`, { reason }),

  adminCheckOverdue: () =>
    api.post('/billing/admin/check-overdue'),

  adminGetStats: () =>
    api.get('/billing/admin/stats'),

  adminGetSettings: () =>
    api.get('/billing/admin/settings'),

  adminUpdateSetting: (key: string, value: any) =>
    api.patch('/billing/admin/settings', { key, value }),
};

// ============================================================================
// CONVERSATIONS API
// ============================================================================

export const conversationsApi = {
  // List conversations
  // SECURITY: userId is no longer passed as a query param. The backend derives
  // the caller's identity from the JWT and only needs `userType`.
  listConversations: (userType: 'worker' | 'employer') =>
    api.get('/conversations', { params: { userType } }),

  // Get conversation details
  getConversation: (id: string) => api.get(`/conversations/${id}`),

  // Send message
  sendMessage: (conversationId: string, content: string, attachments?: any[]) =>
    api.post(`/conversations/${conversationId}/messages`, { content, attachments }),

  // Mark as read
  markAsRead: (conversationId: string) =>
    api.post(`/conversations/${conversationId}/read`),

  // Archive conversation
  archiveConversation: (conversationId: string) =>
    api.post(`/conversations/${conversationId}/archive`),
};

// ============================================================================
// UPLOADS API
// ============================================================================
// The server issues a short-lived presigned S3 POST form (url + fields) with a
// content-length-range condition that enforces the max file size at S3. The
// client POSTs the file as multipart/form-data directly to S3, then submits
// the returned server-generated `key` (plus a client-computed SHA-256
// `fileHash` and the `mimeType`) to POST /trust/employers/:employerId/documents.
export const uploadsApi = {
  presignVerificationDocument: (data: { fileName: string; mimeType: string }) =>
    api.post('/uploads/verification-document', data),
};

// ============================================================================
// NOTIFICATIONS API
// ============================================================================

export const notificationsApi = {
  // Get notifications for current user
  // SECURITY: userId is no longer passed as a query param. The backend
  // extracts it from the JWT token, preventing IDOR attacks.
  getNotifications: (params?: { unreadOnly?: boolean; page?: number; limit?: number }) => {
    return api.get('/notifications', { params });
  },

  // Get unread count
  getUnreadCount: () => {
    return api.get('/notifications/unread-count');
  },

  // Mark a single notification as read
  markAsRead: (notificationId: string) => {
    return api.patch(`/notifications/${notificationId}/read`);
  },

  // Mark all notifications as read
  markAllAsRead: () => {
    return api.patch('/notifications/read-all');
  },
};

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

// Locale-aware formatters. `locale` defaults to the English source-of-truth
// locale so a bare call never silently renders Dutch; component call sites
// should prefer the `useFormat()` hook, which passes the active locale from
// `useLocale()`. Replaces the former hardcoded `'nl-NL'` (which rendered Dutch
// even for English users).
export const formatCurrency = (amount: number, currency: string = 'EUR', locale: string = 'en', options?: Intl.NumberFormatOptions) => {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    ...options,
  }).format(amount);
};

export const formatDate = (date: string | Date, locale: string = 'en', options?: Intl.DateTimeFormatOptions) => {
  return new Intl.DateTimeFormat(locale, options ?? {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(new Date(date));
};

export const getOfferStatusColor = (status: string) => {
  const colors: Record<string, string> = {
    DRAFT: 'bg-gray-100 text-gray-800',
    SUBMITTED: 'bg-blue-100 text-blue-800',
    VIEWED: 'bg-purple-100 text-purple-800',
    SHORTLISTED: 'bg-yellow-100 text-yellow-800',
    ACCEPTED: 'bg-green-100 text-green-800',
    REJECTED: 'bg-red-100 text-red-800',
    EXPIRED: 'bg-gray-100 text-gray-500',
    WITHDRAWN: 'bg-gray-100 text-gray-500',
    COUNTERED: 'bg-orange-100 text-orange-800',
  };
  return colors[status] || 'bg-gray-100 text-gray-800';
};

// Returns a translation key into the `enums.offerStatus` namespace (e.g.
// `enums.offerStatus.ACCEPTED`) rather than English prose, so the caller can
// render it with `useTranslations('enums.offerStatus')`. Unknown statuses fall
// back to the raw status string (no key). `getOfferStatusColor` is kept as-is
// since colours are not localized.
export const getOfferStatusLabel = (status: string): string => {
  const keys: Record<string, string> = {
    DRAFT: 'DRAFT',
    SUBMITTED: 'SUBMITTED',
    VIEWED: 'VIEWED',
    SHORTLISTED: 'SHORTLISTED',
    ACCEPTED: 'ACCEPTED',
    REJECTED: 'REJECTED',
    EXPIRED: 'EXPIRED',
    WITHDRAWN: 'WITHDRAWN',
    COUNTERED: 'COUNTERED',
  };
  return keys[status] ? `enums.offerStatus.${keys[status]}` : status;
};

// ============================================================================
// INSIGHTS — labor-market intelligence product
// ============================================================================
// Public reader endpoints + personalized market intelligence + admin CMS.
// Every data-driven field returned by these endpoints is either labeled with
// its data class (OFFERMARKT / OFFICIAL / THIRD_PARTY / EDITORIAL) or returned
// as an explicit INSUFFICIENT_DATA state — the API never sends a number the
// sample size cannot support (see apps/api/src/modules/insights).

export interface GatedValue<T> {
  available: boolean;
  reason?: 'INSUFFICIENT_DATA';
  value?: T;
  sampleSize?: number;
}

export interface WorkerMarketOverview {
  profile: {
    profession: string | null;
    regionName: string | null;
    regionId: string | null;
    yearsOfExperience: number | null;
    skills: string[];
    certifications: string[];
  };
  scopeUsed: 'city' | 'province' | 'country' | null;
  scopeNote: string | null;
  demand: GatedValue<{ level: string; offers: number }>;
  salaryRange: GatedValue<{ p25: number; p75: number; currency: string }>;
  salaryTrend: GatedValue<{ changePct: number; direction: 'up' | 'down' | 'stable' }>;
  mostValuableSkills: GatedValue<Array<{ skill: string; premiumPct: number }>>;
  relevantEmployers: GatedValue<{ count: number }>;
  relevantOffers: GatedValue<{ count: number }>;
  recentChanges: Array<{ metric: string; change: number; direction: 'up' | 'down' | 'stable' }>;
  /** Explainable market-value indicator: transparent points rubric, no black box. */
  marketValue: MarketValueIndicator;
}

export interface MarketValueComponent {
  key: 'EXPERIENCE' | 'SKILLS' | 'CERTIFICATIONS' | 'DEMAND' | 'COMPARABLE_OFFERS';
  points: number;
  maxPoints: number;
  detail: Record<string, unknown>;
  explanationKey: string;
  explanationParams: Record<string, string | number>;
}

export interface MarketValueIndicator {
  scorePct: number;
  maxScore: number;
  components: MarketValueComponent[];
  salaryPercentile: GatedValue<{ percentile: number }>;
}

export interface EmployerMarketView {
  profession: string | null;
  hiringDifficulty: GatedValue<{ level: string; candidatesPerOffer: number | null }>;
  salaryCompetitiveness: GatedValue<{
    yourMedian: number | null;
    marketMedian: number | null;
    position: 'above' | 'at' | 'below' | 'unknown';
  }>;
  demandByRegion: GatedValue<Array<{ regionName: string; offers: number }>>;
  candidateAvailability: GatedValue<{ count: number }>;
  competitorOfferRanges: GatedValue<{ p25: number; p50: number; p75: number; employersInCohort: number }>;
  timeToHire: GatedValue<{ medianDays: number }>;
  offerAcceptanceRate: GatedValue<{ ratePct: number; sampleSize: number }>;
}

export interface InsightArticleCard {
  id: string;
  slug: string;
  title: string;
  summary: string;
  category: string;
  profession?: string | null;
  skills?: string[];
  dataClass: string;
  sampleSize?: number | null;
  dataPeriodStart?: string | null;
  dataPeriodEnd?: string | null;
  publishedAt?: string | null;
  lastUpdatedAt?: string | null;
  viewCount?: number;
  uniqueReaderCount?: number;
  shareCount?: number;
}

export interface InsightSourceRef {
  source: {
    id: string;
    name: string;
    url: string;
    publisher: string;
    sourceType: string;
    publicationDate?: string | null;
    dataDate?: string | null;
    citation?: string | null;
  };
  isPrimary: boolean;
  order: number;
}

export interface InsightArticleDetail extends InsightArticleCard {
  content: string;
  region?: { id: string; name: string; nameEn?: string | null } | null;
  charts?: any[];
  statistics?: any[];
  keyStats?: any;
  methodology?: string | null;
  authorName?: string;
  seoTitle?: string | null;
  metaDescription?: string | null;
  socialTitle?: string | null;
  sources?: InsightSourceRef[];
}

export interface InsightFollow {
  id: string;
  profession?: string | null;
  regionId?: string | null;
  region?: { id: string; name: string } | null;
  skillSlug?: string | null;
  notifyEmail: boolean;
}

export interface MarketPublicPagePayload {
  profession: string;
  citySlug: string | null;
  indexable: boolean;
  verdict: string;
  gate: { indexableMinSamples: number; exitMinSamples: number; hysteresisMonths: number; sampleSize: number | null };
  region: { id: string; name: string; nameEn?: string | null } | null;
  snapshot: {
    date: string;
    data: {
      salary?: { available?: boolean; sampleSize?: number; value?: { p25?: number; p50?: number; p75?: number; currency?: string } };
      demand?: { available?: boolean; sampleSize?: number; value?: { offers?: number; employers?: number } };
      provenance?: { windowDays?: number; computedAt?: string; methodVersion?: string };
      [key: string]: unknown;
    } | null;
  };
}

export interface IndexableMarketPage {
  profession: string;
  citySlug: string | null;
}

export const insightsApi = {
  // --- public reads ---
  listArticles: (params?: { page?: number; limit?: number; category?: string; profession?: string; regionId?: string }) =>
    api.get('/insights/articles', { params }),
  getArticle: (slug: string) => api.get(`/insights/articles/${slug}`),
  getCategories: () => api.get('/insights/categories'),
  marketPreview: (profession?: string) => api.get('/insights/market/preview', { params: { profession } }),

  // --- public /market page data + gate (T11 endpoints) ---
  marketPublicPage: (profession: string, citySlug?: string) =>
    api.get(`/insights/market/public/${profession}${citySlug ? `/${citySlug}` : ''}`),
  marketPublicIndexable: () => api.get('/insights/market/public/indexable'),

  // --- personalized market intelligence ---
  workerMarketOverview: () => api.get<WorkerMarketOverview>('/insights/market/overview'),
  employerMarketView: () => api.get<EmployerMarketView>('/insights/market/employer'),

  // --- market trends + taxonomy (public reference data) ---
  marketTrends: (params?: { profession?: string; regionId?: string; granularity?: 'day' | 'week' | 'month' | 'quarter' | 'yoy' }) =>
    api.get('/insights/market/trends', { params }),
  listProfessions: (params?: { group?: string; search?: string }) => api.get('/insights/professions', { params }),
  listProfessionGroups: () => api.get('/insights/professions/groups'),
  searchSkills: (params?: { q?: string; limit?: number }) => api.get('/insights/skills', { params }),

  // --- analytics (anonymous-safe; sessionKey is a random per-browser key) ---
  trackEvent: (event: {
    sessionKey: string;
    eventType: string;
    articleId?: string;
    path?: string;
    referrer?: string;
    locale?: string;
  }) => api.post('/insights/analytics/event', event),

  // --- follows ---
  listFollows: () => api.get('/insights/follows'),
  createFollow: (data: { profession?: string; regionId?: string; skillSlug?: string; notifyEmail?: boolean }) =>
    api.post('/insights/follows', data),
  deleteFollow: (id: string) => api.delete(`/insights/follows/${id}`),
};

export const insightAdminApi = {
  listArticles: (params?: { page?: number; limit?: number; status?: string; category?: string }) =>
    api.get('/admin/insights/articles', { params }),
  getArticle: (id: string) => api.get(`/admin/insights/articles/${id}`),
  createArticle: (data: any) => api.post('/admin/insights/articles', data),
  updateArticle: (id: string, data: any) => api.patch(`/admin/insights/articles/${id}`, data),
  scheduleArticle: (id: string, publishAt: string) =>
    api.post(`/admin/insights/articles/${id}/schedule`, { publishAt }),
  publishArticle: (id: string) => api.post(`/admin/insights/articles/${id}/publish`),
  unpublishArticle: (id: string) => api.post(`/admin/insights/articles/${id}/unpublish`),
  archiveArticle: (id: string) => api.post(`/admin/insights/articles/${id}/archive`),
  deleteArticle: (id: string) => api.delete(`/admin/insights/articles/${id}`),
  listSources: () => api.get('/admin/insights/sources'),
  createSource: (data: any) => api.post('/admin/insights/sources', data),
  updateSource: (id: string, data: any) => api.patch(`/admin/insights/sources/${id}`, data),
  deleteSource: (id: string) => api.delete(`/admin/insights/sources/${id}`),

  // --- Market Intelligence administration ---
  // Dashboard: the composed engine view (totals, gated salary/demand, skills,
  // regional shortages, pending auto-drafts) with full provenance.
  getMarketDashboard: () => api.get('/admin/insights/market/dashboard'),
  // Statistical safeguards: sample-size thresholds (AdminSettings-backed).
  getThresholds: () => api.get('/admin/insights/market/thresholds'),
  updateThresholds: (data: Partial<Record<string, number>>) =>
    api.put('/admin/insights/market/thresholds', data),
  // Auto-draft generator config + run-now (same rules as the nightly cron).
  getGeneratorConfig: () => api.get('/admin/insights/market/generator-config'),
  updateGeneratorConfig: (data: Partial<Record<string, unknown>>) =>
    api.put('/admin/insights/market/generator-config', data),
  runGenerator: () => api.post('/admin/insights/market/generate'),
  // Data-provenance inspection: stored MarketSnapshot rows.
  listSnapshots: (params?: { profession?: string; regionId?: string; page?: number; limit?: number }) =>
    api.get('/admin/insights/market/snapshots', { params }),
  getSnapshot: (id: string) => api.get(`/admin/insights/market/snapshots/${id}`),
  // Profession taxonomy CRUD (soft-disable only — history is never destroyed).
  listProfessions: () => api.get('/admin/insights/professions'),
  createProfession: (data: any) => api.post('/admin/insights/professions', data),
  updateProfession: (id: string, data: any) => api.patch(`/admin/insights/professions/${id}`, data),
  deactivateProfession: (id: string) => api.delete(`/admin/insights/professions/${id}`),
};

export interface MarketDashboard {
  totals: { activeWorkers: number; activeEmployers: number; offersWindow: number; acceptedOffersWindow: number };
  salary: GatedValue<{ mean: number; median: number; p25: number; p50: number; p75: number; currency: string }>;
  demand: GatedValue<{ offers: number; employers: number; growthPct?: number }>;
  period: { start: string; end: string; windowDays: number };
  mostInDemandSkills: Array<{ skill: string; offers: number; prevOffers: number; growthPct: number | null }>;
  fastestGrowingSkills: Array<{ skill: string; offers: number; prevOffers: number; growthPct: number | null }>;
  regionalShortages: Array<{
    regionId: string;
    regionName: string;
    offers: number;
    availableCandidates: number;
    offersPerCandidate: number | null;
    shortageLevel: 'HIGH' | 'MODERATE' | 'LOW';
  }>;
  pendingDrafts: number;
  generatedAt: string;
  methodVersion: number;
}

/** Pseudonymous analytics session key: random, stored per-browser. Never an IP
 * or device fingerprint — the analytics events must carry no personal data. */
export const getInsightsSessionKey = (): string => {
  try {
    const existing = localStorage.getItem('insights_session_key');
    if (existing) return existing;
    const key = Array.from(crypto.getRandomValues(new Uint8Array(16)))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    localStorage.setItem('insights_session_key', key);
    return key;
  } catch {
    // localStorage can throw in privacy-restricted browsers — degrade to a
    // per-page-load key (only loses returning-reader detection).
    return Math.random().toString(36).slice(2) + Date.now().toString(36);
  }
};
