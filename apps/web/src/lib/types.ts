// TypeScript types for OfferMarket

// ============================================================================
// USER & AUTH
// ============================================================================

export interface User {
  id: string;
  email: string;
  role: 'WORKER' | 'EMPLOYER' | 'ADMIN' | 'SUPPORT';
  emailVerified: boolean;
  phone?: string;
  phoneVerified: boolean;
  firstName?: string;
  lastName?: string;
  /** i18n: persisted UI/email locale (en/nl). Drives server-side email rendering. */
  preferredLocale?: string;
  /** Retention digest cadence preference. */
  digestFrequency?: 'AUTO' | 'WEEKLY' | 'MONTHLY' | 'OFF';
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface LoginResponse {
  user: User;
  tokens: AuthTokens;
}

// ============================================================================
// WORKER
// ============================================================================

export interface Worker {
  id: string;
  userId: string;
  publicId: string;
  regionId?: string;
  region?: Region;
  postalCode?: string;
  country: string;
  yearsOfExperience?: number;
  primaryTrade?: string;
  headline?: string;
  summary?: string;
  specializations: Specialization[];
  availability: Availability;
  noticePeriodDays?: number;
  desiredSalaryMin?: number;
  desiredSalaryMax?: number;
  desiredHourlyRate?: number;
  employmentTypes: string[];
  travelDistanceKm: number;
  hasDrivingLicense: boolean;
  hasOwnVehicle: boolean;
  workAuthorization?: WorkAuthorization;
  workSchedulePrefs: string[];
  industryPrefs: string[];
  careerPriorities: string[];
  profileVisibility: ProfileVisibility;
  isProfileComplete: boolean;
  profileCompletenessPct: number;
  reputationScore: number;
  safetyScore: number;
  skills?: ProfileSkill[];
  certifications?: Certification[];
  languages?: WorkerLanguage[];
  education?: Education[];
  projectExperiences?: ProjectExperience[];
  createdAt: Date;
  updatedAt: Date;
}

export interface PublicWorkerProfile {
  publicId: string;
  headline: string;
  summary?: string;
  region: {
    name: string;
    province?: string;
    type?: string;
  };
  yearsOfExperience?: number;
  primaryTrade?: string;
  specializations: string[];
  skills: PublicSkill[];
  certifications: PublicCertification[];
  languages: WorkerLanguage[];
  education: Education[];
  projectExperiences: ProjectExperience[];
  availability: Availability;
  hasDrivingLicense: boolean;
  hasOwnVehicle: boolean;
  travelDistanceKm: number;
  workAuthorization?: string;  // GDPR: Only shown with explicit consent
  hasWorkAuthorization?: boolean; // GDPR: Binary flag safe without consent
  desiredSalaryRange: {
    min?: number;
    max?: number;
  };
  employmentTypes: string[];
  workSchedulePrefs: string[];
  industryPrefs: string[];
  careerPriorities: string[];
  profileCompletenessPct: number;
  reputationScore: number;
  safetyScore: number;
  badges: string[];
  lastActive: Date;
  _meta: {
    identityRevealed: false;
    identityRevealedOn: 'offer_acceptance';
    hidden: {
      name: 'REDACTED';
      email: 'REDACTED';
      phone: 'REDACTED';
      exactAddress: 'REDACTED';
      currentEmployer: 'REDACTED';
      workAuthorizationDetail: 'REDACTED';
    };
  };
}

// Private worker profile type (what the worker sees when editing their own profile)
// Extends Worker with badges computed field
export interface PrivateWorkerProfile extends Worker {
  badges: string[];
}

// ============================================================================
// WORKER PROFILE STATS (retention dashboard)
// ============================================================================

export type WorkerStatsRange = '7d' | '30d';

export type WorkerStatsGatedReason =
  | 'BELOW_THRESHOLD'
  | 'SELECTED_COMPANIES'
  | 'HIDDEN'
  | 'NO_PROFILE';

export interface WorkerNudgeGap {
  code: string;
  points: number;
  current?: number;
  target?: number;
}

export interface WorkerStats {
  range: WorkerStatsRange;
  hasProfile: boolean;
  uniqueViewers: number | null;
  viewersGated: boolean;
  gatedReason: WorkerStatsGatedReason | null;
  offersReceived: number;
  offersAwaitingResponse: number;
  nudgeScore: number;
  nudgeComplete: boolean;
  nudgeGaps: WorkerNudgeGap[];
  profileVisibility: string | null;
  selectedCompanyCount: number;
}

export interface PublicSkill {
  id?: string;
  name: string;
  level: SkillLevel;
  yearsOfExperience?: number;
  isCertified: boolean;
  isPrimary?: boolean;
}

export interface PublicCertification {
  id?: string;
  name: string;
  issuingBody?: string;
  isValid: boolean;
  validUntil?: Date;
  isLifetime?: boolean;
}

export type Specialization =
  | 'RESIDENTIAL_INSTALLATIONS'
  | 'COMMERCIAL_INSTALLATIONS'
  | 'INDUSTRIAL_INSTALLATIONS'
  | 'MAINTENANCE'
  | 'HIGH_VOLTAGE'
  | 'LOW_VOLTAGE'
  | 'SOLAR_PV'
  | 'EV_CHARGING'
  | 'CONTROL_PANELS'
  | 'PLC_SYSTEMS'
  | 'AUTOMATION'
  | 'BUILDING_MANAGEMENT'
  | 'FIRE_ALARM_SYSTEMS'
  | 'SECURITY_SYSTEMS'
  | 'DATA_CABLING'
  | 'MARINE_ELECTRICAL'
  | 'RENEWABLE_ENERGY';

export type WorkAuthorization =
  | 'EU_CITIZEN'
  | 'DUTCH_WORK_PERMIT'
  | 'HIGHLY_SKILLED_MIGRANT'
  | 'REQUIRES_SPONSORSHIP';

export interface WorkerLanguage {
  id?: string;
  language: string;
  level: string; // A1, A2, B1, B2, C1, C2, NATIVE
}

export interface Education {
  id?: string;
  qualification: string;
  institution?: string;
  country?: string;
  yearCompleted?: number;
}

export interface ProjectExperience {
  id?: string;
  projectType: string;
  industry: string;
  durationMonths?: number;
  responsibilities: string[];
  startDate?: Date;
  endDate?: Date;
  description?: string;
}

export type Availability =
  | 'IMMEDIATE'
  | 'ONE_MONTH'
  | 'THREE_MONTHS'
  | 'SIX_MONTHS'
  | 'NOT_AVAILABLE';

export type ProfileVisibility =
  | 'ALL_VERIFIED'
  | 'SELECTED_COMPANIES'
  | 'HIDDEN';

export type SkillLevel =
  | 'BEGINNER'
  | 'INTERMEDIATE'
  | 'ADVANCED'
  | 'EXPERT'
  | 'MASTER';

// ============================================================================
// EMPLOYER
// ============================================================================

export interface Employer {
  id: string;
  userId: string;
  companyName: string;
  companyTradeName?: string;
  kvkNumber: string;
  vatNumber?: string;
  companySize?: string;
  industry?: string;
  foundedYear?: number;
  registeredAddress: any;
  businessAddress?: any;
  website?: string;
  phone?: string;
  billingEmail?: string;
  verificationStatus: EmployerVerificationStatus;
  verifiedAt?: Date;
  reputationScore: number;
  offerAcceptanceRate: number;
  avgResponseTimeHours: number;
  totalOffersSent: number;
  totalHires: number;
  billingStatus: string;
  subscriptionPlan: string;
  creditBalance: number;
  createdAt: Date;
  updatedAt: Date;
}

export type EmployerVerificationStatus =
  | 'PENDING'
  | 'BASIC_VERIFIED'
  | 'PREMIUM_VERIFIED'
  | 'REJECTED';

// ============================================================================
// OFFERS
// ============================================================================

export interface Offer {
  id: string;
  publicId: string;
  workerId: string;
  employerId: string;
  jobTitle: string;
  department?: string;
  jobDescription: string;
  status: OfferStatus;
  submittedAt?: Date;
  viewedAt?: Date;
  expiresAt: Date;
  acceptedAt?: Date;
  rejectedAt?: Date;
  withdrawnAt?: Date;
  shortlistedAt?: Date;
  counteredAt?: Date;
  currentVersionId?: string;
  currentVersion?: OfferVersion;
  versions: OfferVersion[];
  source?: string;
  createdAt: Date;
  updatedAt: Date;
  worker?: Worker;
  employer?: Employer;
  // Denormalized fields from current version for easy access
  compensation?: {
    salary?: {
      min?: number;
      max?: number;
      currency?: string;
    };
    equity?: number;
    bonus?: {
      amount?: number;
      type?: string;
    };
  };
  contract?: {
    type?: string;
    durationMonths?: number;
    probationPeriodMonths?: number;
    noticePeriodMonths?: number;
  };
  benefits?: {
    vacationDays?: number;
    pensionContribution?: number;
    healthInsurance?: boolean;
    travelAllowance?: boolean;
    mealAllowance?: boolean;
    phoneProvided?: boolean;
    laptopProvided?: boolean;
    educationBudget?: number;
  };
  workArrangement?: {
    type?: string;
    officeLocation?: string;
    remoteDaysPerWeek?: number;
    travelRequired?: boolean;
    relocationAssistance?: boolean;
  };
  requirements?: {
    skills?: { skill: string; required: boolean }[];
    preferredSkills?: { skill: string; required: boolean }[];
    minExperienceYears?: number;
    educationLevel?: string;
  };
}

export type OfferStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'VIEWED'
  | 'SHORTLISTED'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'EXPIRED'
  | 'WITHDRAWN'
  | 'COUNTERED';

export interface OfferVersion {
  id: string;
  offerId: string;
  version: number;
  isAcceptedVersion: boolean;

  // Compensation
  salaryMin: number;
  salaryMax: number;
  salaryPeriod: string;
  hourlyRate?: number;
  signOnBonus: number;
  performanceBonusPct: number;
  overtimeRate?: number;
  weekendRate?: number;

  // Contract
  contractType: string;
  contractDurationMonths?: number;
  hoursPerWeek: number;
  startDateType: string;
  startDate?: Date;
  probationMonths: number;

  // Benefits
  vacationDays: number;
  holidayAllowancePct: number;
  pensionContributionPct: number;
  trainingBudget: number;
  companyVehicle: string;
  vehicleType?: string;
  vehicleValueEst?: number;
  travelAllowanceType: string;
  travelAllowanceValue?: number;
  phoneProvided: boolean;
  toolsProvided: boolean;

  // Work Arrangement
  scheduleType: string[];
  onCallDetails?: string;
  remoteWorkPct: number;
  travelRequiredPct: number;
  travelRegion?: string;
  physicalRequirements: string;

  // Requirements
  requiredCertifications: string[];
  requiredExperienceYears: number;

  createdAt: Date;
}

export interface CreateOfferDto {
  workerId: string;
  jobTitle: string;
  department?: string;
  jobDescription: string;
  compensation: CompensationDto;
  contract: ContractDto;
  benefits: BenefitsDto;
  workArrangement: WorkArrangementDto;
  requirements: RequirementsDto;
  expiresInDays?: number;
  source?: string;
}

export interface CompensationDto {
  salaryMin: number;
  salaryMax: number;
  salaryPeriod?: string;
  hourlyRate?: number;
  signOnBonus?: number;
  performanceBonusPct?: number;
  overtimeRate?: number;
  weekendRate?: number;
}

export interface ContractDto {
  type: string;
  durationMonths?: number;
  hoursPerWeek: number;
  startDateType?: string;
  startDate?: Date;
  probationMonths?: number;
}

export interface BenefitsDto {
  vacationDays: number;
  holidayAllowancePct?: number;
  pensionContributionPct?: number;
  trainingBudget?: number;
  companyVehicle: string;
  vehicleType?: string;
  vehicleValueEst?: number;
  travelAllowanceType: string;
  travelAllowanceValue?: number;
  phoneProvided?: boolean;
  toolsProvided?: boolean;
}

export interface WorkArrangementDto {
  scheduleType: string[];
  onCallDetails?: string;
  remoteWorkPct?: number;
  travelRequiredPct?: number;
  travelRegion?: string;
  physicalRequirements: string;
}

export interface RequirementsDto {
  requiredCertifications: string[];
  requiredExperienceYears?: number;
}

export interface CounterOfferDto {
  salaryMin?: number;
  salaryMax?: number;
  signOnBonus?: number;
  vacationDays?: number;
}

// ============================================================================
// CONVERSATIONS & MESSAGES
// ============================================================================

export interface Conversation {
  id: string;
  offerId: string;
  offer?: Offer;
  participant1Id: string;
  participant2Id: string;
  workerIdentityRevealed: boolean;
  workerIdentitySnapshot?: any;
  lastMessageAt?: Date;
  lastMessagePreview?: string;
  unreadCountWorker: number;
  unreadCountEmployer: number;
  isArchivedWorker: boolean;
  isArchivedEmployer: boolean;
  messages?: Message[];
  createdAt: Date;
  updatedAt: Date;
  worker?: {
    id: string;
    publicId?: string;
    firstName?: string;
    lastName?: string;
  };
  employer?: {
    id: string;
    companyName: string;
    kvkNumber: string;
  };
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  sender?: User;
  recipientId: string;
  recipient?: User;
  content: string;
  contentEncrypted?: string;
  messageType: MessageType;
  attachments: any[];
  isRead: boolean;
  readAt?: Date;
  isDeleted: boolean;
  isSystemMessage: boolean;
  createdAt: Date;
}

export type MessageType = 'TEXT' | 'FILE' | 'CALENDAR_INVITE' | 'DOCUMENT_REQUEST';

// ============================================================================
// SUPPORTING TYPES
// ============================================================================

export interface Region {
  id: string;
  parentId?: string;
  name: string;
  nameEn?: string;
  type: RegionType;
  province?: string;
  postalCodePrefix?: string;
  latitude?: number;
  longitude?: number;
}

export type RegionType =
  | 'COUNTRY'
  | 'PROVINCE'
  | 'CITY'
  | 'DISTRICT'
  | 'POSTAL_CODE';

export interface BlockedCompany {
  id: string;
  workerId: string;
  employerId: string;
  employer?: Employer;
  reason?: string;
  createdAt: Date;
}

export interface Skill {
  id: string;
  name: string;
  slug: string;
  category: string;
  subcategory?: string;
  description?: string;
  isCertification: boolean;
  certificationBody?: string;
  isActive: boolean;
  usageCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface ProfileSkill {
  id: string;
  profileId: string;
  skillId: string;
  skill?: Skill;
  level: SkillLevel;
  yearsOfExperience?: number;
  certificationNumber?: string;
  certifiedBy?: string;
  validUntil?: Date;
  isVerified: boolean;
  isPrimary: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface Certification {
  id: string;
  profileId: string;
  skillId?: string;
  skill?: Skill;
  name: string;
  certificationNumber?: string;
  issuingBody: string;
  issuedAt?: Date;
  validFrom?: Date;
  validUntil?: Date;
  isLifetime: boolean;
  verificationStatus: VerificationStatus;
  verifiedAt?: Date;
  verifiedBy?: string;
  verificationMethod?: string;
  documentUrl?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type VerificationStatus =
  | 'PENDING'
  | 'VERIFIED'
  | 'EXPIRED'
  | 'REVOKED';

// ============================================================================
// BILLING & INVOICES
// ============================================================================

export type InvoiceStatus =
  | 'DRAFT'
  | 'ISSUED'
  | 'PAID'
  | 'OVERDUE'
  | 'CANCELLED'
  | 'REFUNDED';

export interface Invoice {
  id: string;
  invoiceNumber: string;
  employerId: string;
  offerId: string;
  status: InvoiceStatus;
  currency: string;
  subtotalCents: number;
  vatRatePct: number;
  vatAmountCents: number;
  totalCents: number;
  dueDate: string;
  paidAt?: string;
  paymentMethod?: string;
  paymentReference?: string;
  notes?: string;
  issuedAt: string;
  createdAt: string;
  updatedAt: string;
  lineItems: InvoiceLineItem[];
  offer?: {
    id: string;
    jobTitle: string;
    publicId: string;
  };
  employer?: {
    id: string;
    companyName: string;
    billingEmail?: string;
  };
}

export interface InvoiceLineItem {
  id: string;
  invoiceId: string;
  description: string;
  quantity: number;
  unitPriceCents: number;
  totalCents: number;
}

export interface InvoiceSummary {
  unpaidCount: number;
  outstandingCents: number;
  nextDueDate?: string;
}

export interface BillingStats {
  totalInvoices: number;
  totalPaidInvoices: number;
  totalUnpaidInvoices: number;
  totalOverdueInvoices: number;
  totalRevenueCents: number;
  totalPaidCents: number;
  totalOutstandingCents: number;
  averageDaysToPayment: number;
}

export interface BillingSettings {
  introduction_fee_cents: number;
  vat_rate_pct: number;
  invoice_payment_terms_days: number;
  invoice_bank_account_iban: string;
  invoice_bank_account_name: string;
  invoice_prefix: string;
}

// ============================================================================
// API RESPONSE TYPES
// ============================================================================

export interface AcceptOfferResult {
  offer: Offer;
  conversation: Conversation;
  invoice: Invoice;
  workerIdentityRevealed: {
    fullName: string;
    email: string;
    phone: string;
  };
}

// ============================================================================
// NOTIFICATIONS
// ============================================================================

export interface Notification {
  id: string;
  userId: string;
  notificationType: string;
  category: string | null;
  title: string;
  body: string;
  actionUrl: string | null;
  actionData?: any;
  channelEmail: boolean;
  channelPush: boolean;
  channelSms: boolean;
  isRead: boolean;
  readAt: string | null;
  deliveredAt: string | null;
  createdAt: string;
}

export type NotificationCategory = 'offer' | 'message' | 'billing';

export interface NotificationsResponse {
  notifications: Notification[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface UnreadCountResponse {
  count: number;
}

// WebSocket notification events
export interface WebSocketNotificationEvent {
  id: string;
  type: string;
  category: string | null;
  title: string;
  body: string;
  /** i18n interpolation params pushed from the backend (Notification.actionData). */
  actionData?: Record<string, unknown> | null;
  actionUrl: string | null;
  createdAt: string;
}

export interface WebSocketUnreadCountEvent {
  count: number;
}

export interface ApiError {
  message: string;
  error: string;
  statusCode: number;
}
