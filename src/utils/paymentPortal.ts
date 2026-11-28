import { PaymentGateway, PaymentGatewayConfig } from '../types/marketplace';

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

export interface ResolvedGatewayCheckout {
  gatewayUsed: PaymentGateway;
  checkoutUrl: string;
  wiseDirectUrl: string;
  paypalFallbackUrl: string;
  fallbackAvailable: boolean;
  fallbackReason?: string;
}

export function resolveGatewayCheckout(
  config: PaymentGatewayConfig,
  amountUsd: number,
  description: string,
  referenceCode: string,
  preferFallback = false
): ResolvedGatewayCheckout {
  const wiseDirectUrl = buildWisePayUrl(config, amountUsd, referenceCode);
  const paypalFallbackUrl = buildPaypalCheckoutUrl(config, amountUsd, description, referenceCode);

  const wiseHasInstructions =
    Boolean(wiseDirectUrl) ||
    Boolean((config.wiseBankInstructions || '').trim()) ||
    Boolean((config.wiseEmail || '').trim());

  const canUseWise = Boolean(config.wiseEnabled && wiseHasInstructions);
  const canUsePaypal = Boolean(config.paypalEnabled && paypalFallbackUrl);

  if (!preferFallback && canUseWise) {
    return {
      gatewayUsed: 'wise',
      checkoutUrl: wiseDirectUrl || 'https://wise.com/send',
      wiseDirectUrl,
      paypalFallbackUrl,
      fallbackAvailable: canUsePaypal,
    };
  }

  if (canUsePaypal) {
    const fallbackReason = preferFallback
      ? 'Customer switched to PayPal fallback checkout'
      : !config.wiseEnabled
        ? 'Wise.com disabled in Admin settings — routed automatically to PayPal fallback'
        : 'Wise.com payout details unavailable — routed automatically to PayPal fallback';

    return {
      gatewayUsed: 'paypal',
      checkoutUrl: paypalFallbackUrl,
      wiseDirectUrl,
      paypalFallbackUrl,
      fallbackAvailable: true,
      fallbackReason,
    };
  }

  // Last-resort Wise transfer details if PayPal is also disabled
  return {
    gatewayUsed: 'wise',
    checkoutUrl: wiseDirectUrl || 'https://wise.com/send',
    wiseDirectUrl,
    paypalFallbackUrl,
    fallbackAvailable: false,
    fallbackReason: preferFallback
      ? 'PayPal fallback is disabled; displaying Wise.com payout instructions'
      : undefined,
  };
}
