export type CurrencyCode =
  | 'USD'
  | 'PHP'
  | 'JPY'
  | 'EUR'
  | 'GBP'
  | 'AED'
  | 'AUD'
  | 'CAD'
  | 'SGD';

export type BodyType = string;

export type VehicleCondition = 'New' | 'Used' | 'Certified Pre-Owned';

export type SellerType = 'Dealership' | 'Private Seller';

export interface ThemeColors {
  canvas: string;
  surface: string;
  surfaceAlt: string;
  textPrimary: string;
  textMuted: string;
  border: string;
  accent: string;
  accentText: string;
}

export interface ThemeTypography {
  displayFont: string;
  bodyFont: string;
  headingWeight: 500 | 600 | 700;
  baseFontSize: number;
  headingTracking: '-0.03em' | '-0.015em' | '0em' | '0.02em';
}

export interface ThemeLayout {
  cardRadius: number;
  buttonRadius: number;
  gridColumns: 2 | 3;
  carouselIntervalMs: number;
  showHero: boolean;
}

export interface ThemeConfig {
  presetId: string;
  siteName: string;
  siteLogoUrl?: string;
  faviconUrl?: string;
  heroTitle: string;
  heroSubtitle: string;
  colors: ThemeColors;
  typography: ThemeTypography;
  layout: ThemeLayout;
}

export interface FeeConfig {
  monthlyPlanUsd: number;
  annualPlanUsd: number;
  trialDays: number;
  featuredBoostUsd: number;
  buyerSuccessFeePct: number;
  adminNotificationEmail: string;
  updatedAt: string;
}

export interface Dealer {
  id: string;
  name: string;
  slug: string;
  country: string;
  city: string;
  lat: number;
  lng: number;
  rating: number;
  reviewCount: number;
  verified: boolean;
  tier: 'Starter' | 'Pro Dealer' | 'Premier';
  phone: string;
  email: string;
  logoUrl?: string;
  description: string;
}

export interface ThemePreset {
  id: string;
  name: string;
  description: string;
  colors: ThemeColors;
  typography: Partial<ThemeTypography>;
}

export interface VehicleListing {
  id: string;
  ownerId?: string;
  stockNumber?: string;
  title: string;
  make: string;
  model: string;
  trim?: string;
  year: number;
  /** Canonical listing price stored strictly in USD ($) */
  price: number;
  /** Optional discounted price stored strictly in USD ($) */
  discountPrice?: number;
  currency: 'USD';
  country: string;
  city: string;
  mileage: number;
  mileageUnit: 'km' | 'mi';
  bodyType: string;
  transmission: 'Automatic' | 'Manual' | 'PDK / Dual-Clutch' | 'Single-Speed EV';
  fuelType: 'Petrol' | 'Hybrid' | 'Electric' | 'Diesel';
  drivetrain: string;
  exteriorColor: string;
  runningCondition?: string;
  condition: VehicleCondition;
  sellerType: SellerType;
  dealerId?: string;
  sellerName: string;
  sellerContact: string;
  sellerLogo?: string;
  description: string;
  highlights: string[];
  images: string[];
  video360Url: string;
  video360Label: string;
  featured?: boolean;
  isDemo?: boolean;
  feedErrors?: string[];
  createdAt: string;
}

export interface FeedErrorRow {
  rowNumber: number;
  stockNumber: string;
  year: string;
  make: string;
  model: string;
  trim: string;
  color: string;
  runningCondition: string;
  price: string;
  discountPrice: string;
  missingFields: string[];
  modelUnknown: boolean;
  errorSummary: string;
  listingId: string;
  listedOnline: boolean;
}

export interface NotificationLog {
  id: string;
  sellerEmail: string;
  adminEmail: string;
  source: 'csv-upload' | 'auto-fetch';
  totalImported: number;
  errorCount: number;
  errorRows: FeedErrorRow[];
  csvReportContent: string;
  deliveryStatus: string;
  createdAt: string;
}

export interface BlogPost {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  coverImage: string;
  category: string;
  author: string;
  published: boolean;
  readTimeMinutes: number;
  createdAt: string;
  updatedAt: string;
}

export interface ChangeLogEntry {
  id: string;
  version: string;
  date: string;
  title: string;
  category: 'Architecture' | 'Design System' | 'Media & 360°' | 'Marketplace' | 'Security';
  summary: string;
  items: string[];
}

export interface RoadmapNote {
  id: string;
  text: string;
  completed: boolean;
  createdAt: string;
}

export interface MemberProfile {
  id: string;
  username: string;
  email: string;
  fullName: string;
  accountType: 'Private Seller' | 'Dealership';
  companyName: string;
  country: string;
  city?: string;
  logoUrl?: string;
  feedUrl?: string;
  autoSyncEnabled?: boolean;
  lastFeedSyncAt?: string | null;
  plan: 'monthly' | 'annual';
  priceUsd: number;
  status: 'trialing' | 'active';
  trialStartedAt: string | null;
  trialEndsAt: string | null;
  trialDaysRemaining: number;
  createdAt: string;
}

export interface TrialDeviceAudit {
  deviceFingerprintShort: string;
  ipHashShort: string;
  firstMemberEmail: string;
  deviceSummary: string;
  claimedAt: string;
  blockedAttempts: number;
  lastBlockedEmail: string | null;
  lastBlockedAt: string | null;
}

export interface PasswordResetDispatch {
  id: string;
  memberEmail: string;
  memberUsername: string;
  deliveryChannel: 'resend-email' | 'admin-preview-outbox';
  deliveryStatus: string;
  expiresAt: string;
  usedAt: string | null;
  previewResetUrl?: string;
  createdAt: string;
}

export type AuthSession =
  | {
      token: string;
      role: 'admin';
      username: string;
      email: string;
    }
  | {
      token: string;
      role: 'member';
      member: MemberProfile;
    };

export type LeadStatus = 'New' | 'Contacted' | 'Qualified' | 'Closed';

export interface CustomerLead {
  id: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  preferredVehicle: string;
  vehicleId?: string;
  budgetUsd?: number;
  country: string;
  notes: string;
  source: 'ai-chatbot' | 'lead-form';
  status: LeadStatus;
  adminEmail: string;
  deliveryChannel: 'resend-email' | 'admin-inbox-log';
  deliveryStatus: string;
  createdAt: string;
}

export interface AssistantChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  recommendedVehicleIds?: string[];
  capturedLeadId?: string;
  createdAt: string;
}

export interface SecurityConfig {
  seoOnlyCrawlers: boolean;
  strictSiteGate: boolean;
  formAntiBotEnabled: boolean;
  aiConciergeEnabled: boolean;
  videoProxyEnabled: boolean;
  csvAutofeedEnabled: boolean;
  showDemoVehicles: boolean;
  updatedAt: string;
}

export interface BotAuditStats {
  blockedScraperRequests: number;
  blockedRateLimitRequests: number;
  failedBotChallenges: number;
  verifiedHumanSubmissions: number;
  lastBlockedAgent: string | null;
  lastBlockedAt: string | null;
}

export interface BotChallengeProof {
  challengeId: string;
  answer: string;
  expiresAt: number;
  signature: string;
  startedAt: number;
  honeypot: string;
}

export type PaymentGateway = 'universal_link' | 'wise' | 'paypal' | 'bank_qr';

export type PaymentPurpose =
  | 'membership_monthly'
  | 'membership_annual'
  | 'featured_boost'
  | 'vehicle_deposit';

export type PaymentStatus =
  | 'Pending'
  | 'Awaiting Confirmation'
  | 'Paid'
  | 'Failed'
  | 'Refunded';

export interface PaymentGatewayConfig {
  universalEnabled?: boolean;
  universalProviderName?: string;
  universalMonthlyUrl?: string;
  universalAnnualUrl?: string;
  universalDefaultUrl?: string;
  wiseEnabled: boolean;
  wiseAccountHolder: string;
  wiseEmail: string;
  wiseTag: string;
  wisePayUrl: string;
  wiseBankInstructions: string;
  paypalEnabled: boolean;
  paypalEmail: string;
  paypalMeHandle: string;
  bankQrEnabled?: boolean;
  bankAccountDetails?: string;
  bankQrImageUrl?: string;
  depositPct: number;
  updatedAt: string;
}

export interface PaymentTransaction {
  id: string;
  referenceCode: string;
  purpose: PaymentPurpose;
  purposeLabel: string;
  amountUsd: number;
  payerName: string;
  payerEmail: string;
  memberId?: string;
  vehicleId?: string;
  vehicleTitle?: string;
  gatewayUsed: PaymentGateway;
  fallbackReason?: string;
  checkoutUrl: string;
  status: PaymentStatus;
  externalTxNote?: string;
  createdAt: string;
  updatedAt: string;
}

