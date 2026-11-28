import { PaymentGateway, PaymentGatewayConfig, PaymentPurpose } from '../types/marketplace';

/**
 * Validates and sanitizes an external URL so only safe http(s) URLs are allowed.
 */
export function sanitizeHttpUrl(raw: string | undefined | null): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    return parsed.toString();
  } catch {
    return '';
  }
}

export function sanitizeImageOrHttpUrl(raw: string | undefined | null): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:image/') || trimmed.startsWith('/')) {
    return trimmed.slice(0, 1_500_000);
  }
  return sanitizeHttpUrl(trimmed);
}

export function extractWiseSlug(rawTagOrUrl: string | undefined | null): string {
  const trimmed = (rawTagOrUrl || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    try {
      const parsed = new URL(trimmed);
      const parts = parsed.pathname.split('/').filter(Boolean);
      const slug = parts[parts.length - 1] || '';
      return slug.replace(/[^a-zA-Z0-9._-]/g, '');
    } catch {
      return '';
    }
  }
  return trimmed.replace(/^@+/, '').replace(/[^a-zA-Z0-9._-]/g, '');
}

export function buildUniversalCheckoutUrl(
  config: PaymentGatewayConfig,
  purpose?: PaymentPurpose
): string {
  if (purpose === 'membership_monthly') {
    const monthly = sanitizeHttpUrl(config.universalMonthlyUrl);
    if (monthly) return monthly;
  }
  if (purpose === 'membership_annual') {
    const annual = sanitizeHttpUrl(config.universalAnnualUrl);
    if (annual) return annual;
  }
  return (
    sanitizeHttpUrl(config.universalDefaultUrl) ||
    sanitizeHttpUrl(config.universalMonthlyUrl) ||
    sanitizeHttpUrl(config.universalAnnualUrl) ||
    ''
  );
}

export function buildWisePayUrl(
  config: PaymentGatewayConfig,
  amountUsd: number,
  referenceCode: string
): string {
  const explicit = sanitizeHttpUrl(config.wisePayUrl);
  if (explicit) {
    try {
      const parsed = new URL(explicit);
      if (parsed.hostname.endsWith('wise.com')) {
        if (!parsed.searchParams.has('amount')) {
          parsed.searchParams.set('amount', amountUsd.toFixed(2));
        }
        if (!parsed.searchParams.has('currency')) {
          parsed.searchParams.set('currency', 'USD');
        }
        if (!parsed.searchParams.has('description')) {
          parsed.searchParams.set('description', referenceCode);
        }
      }
      return parsed.toString();
    } catch {
      return explicit;
    }
  }

  const slug = extractWiseSlug(config.wiseTag);
  if (slug) {
    return `https://wise.com/pay/me/${encodeURIComponent(slug)}?amount=${amountUsd.toFixed(2)}&currency=USD&description=${encodeURIComponent(referenceCode)}`;
  }

  return '';
}

export function buildPaypalCheckoutUrl(
  config: PaymentGatewayConfig,
  amountUsd: number,
  description: string,
  referenceCode: string
): string {
  const rawHandle = (config.paypalMeHandle || '').trim();
  if (rawHandle) {
    let handleSlug = rawHandle;
    if (rawHandle.startsWith('http://') || rawHandle.startsWith('https://')) {
      try {
        const parsed = new URL(rawHandle);
        if (parsed.hostname.includes('paypal.com') || parsed.hostname.includes('paypal.me')) {
          const parts = parsed.pathname.split('/').filter(Boolean);
          const candidate = parts.find((p) => p.toLowerCase() !== 'paypalme') || '';
          if (candidate) handleSlug = candidate;
        }
      } catch {
        handleSlug = '';
      }
    }
    const cleanSlug = handleSlug.replace(/^@+/, '').replace(/[^a-zA-Z0-9._-]/g, '');
    if (cleanSlug) {
      return `https://www.paypal.com/paypalme/${encodeURIComponent(cleanSlug)}/${amountUsd.toFixed(2)}USD`;
    }
  }

  const email = (config.paypalEmail || '').trim();
  if (email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    const params = new URLSearchParams({
      cmd: '_xclick',
      business: email,
      amount: amountUsd.toFixed(2),
      currency_code: 'USD',
      item_name: description.slice(0, 120),
      custom: referenceCode,
      no_shipping: '1',
    });
    return `https://www.paypal.com/cgi-bin/webscr?${params.toString()}`;
  }

  return '';
}

export interface AvailablePaymentMethods {
  universal_link: boolean;
  wise: boolean;
  paypal: boolean;
  bank_qr: boolean;
}

export function getAvailablePaymentMethods(
  config: PaymentGatewayConfig,
  purpose?: PaymentPurpose
): AvailablePaymentMethods {
  const universalUrl = buildUniversalCheckoutUrl(config, purpose);
  const wiseDirectUrl = buildWisePayUrl(config, 10, 'CHECK');
  const wiseHasInstructions =
    Boolean(wiseDirectUrl) ||
    Boolean((config.wiseBankInstructions || '').trim()) ||
    Boolean((config.wiseEmail || '').trim());
  const paypalUrl = buildPaypalCheckoutUrl(config, 10, 'Order', 'CHECK');
  const bankHasInfo =
    Boolean((config.bankAccountDetails || '').trim()) ||
    Boolean(sanitizeImageOrHttpUrl(config.bankQrImageUrl));

  return {
    universal_link: Boolean(config.universalEnabled && universalUrl),
    wise: Boolean(config.wiseEnabled && wiseHasInstructions),
    paypal: Boolean(config.paypalEnabled && paypalUrl),
    bank_qr: Boolean(config.bankQrEnabled && bankHasInfo),
  };
}

export interface ResolvedGatewayCheckout {
  gatewayUsed: PaymentGateway;
  checkoutUrl: string;
  universalCheckoutUrl: string;
  wiseDirectUrl: string;
  paypalFallbackUrl: string;
  fallbackAvailable: boolean;
  availableMethods: AvailablePaymentMethods;
  fallbackReason?: string;
}

export function resolveGatewayCheckout(
  config: PaymentGatewayConfig,
  amountUsd: number,
  description: string,
  referenceCode: string,
  preferFallbackOrGateway: boolean | PaymentGateway = false,
  purpose?: PaymentPurpose
): ResolvedGatewayCheckout {
  const universalCheckoutUrl = buildUniversalCheckoutUrl(config, purpose);
  const wiseDirectUrl = buildWisePayUrl(config, amountUsd, referenceCode);
  const paypalFallbackUrl = buildPaypalCheckoutUrl(config, amountUsd, description, referenceCode);
  const availableMethods = getAvailablePaymentMethods(config, purpose);

  const requestedGateway: PaymentGateway | null =
    typeof preferFallbackOrGateway === 'string'
      ? preferFallbackOrGateway
      : preferFallbackOrGateway
        ? 'paypal'
        : null;

  const makeResult = (gatewayUsed: PaymentGateway, fallbackReason?: string): ResolvedGatewayCheckout => {
    const checkoutUrl =
      gatewayUsed === 'universal_link'
        ? universalCheckoutUrl
        : gatewayUsed === 'wise'
          ? wiseDirectUrl || 'https://wise.com/send'
          : gatewayUsed === 'paypal'
            ? paypalFallbackUrl
            : '';

    return {
      gatewayUsed,
      checkoutUrl,
      universalCheckoutUrl,
      wiseDirectUrl,
      paypalFallbackUrl,
      fallbackAvailable:
        availableMethods.paypal ||
        availableMethods.wise ||
        availableMethods.universal_link ||
        availableMethods.bank_qr,
      availableMethods,
      fallbackReason,
    };
  };

  if (requestedGateway && availableMethods[requestedGateway]) {
    const reason =
      preferFallbackOrGateway === true ? 'Customer switched to PayPal fallback checkout' : undefined;
    return makeResult(requestedGateway, reason);
  }

  // Default priority: Universal Link (Cards/Apple Pay/Google Pay) -> Wise.com -> PayPal -> Bank/QR
  if (availableMethods.universal_link) {
    return makeResult('universal_link');
  }
  if (availableMethods.wise) {
    return makeResult('wise');
  }
  if (availableMethods.paypal) {
    return makeResult(
      'paypal',
      !config.wiseEnabled
        ? 'Wise.com disabled in Admin settings — routed automatically to PayPal fallback'
        : 'Primary payout link unavailable — routed automatically to PayPal fallback'
    );
  }
  if (availableMethods.bank_qr) {
    return makeResult('bank_qr');
  }

  return makeResult('wise');
}
