import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  Globe,
  Landmark,
  QrCode,
  ShieldCheck,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import { formatConvertedPrice } from '../data/initialData';
import {
  CurrencyCode,
  PaymentGateway,
  PaymentGatewayConfig,
  PaymentPurpose,
  PaymentTransaction,
} from '../types/marketplace';
import {
  getAvailablePaymentMethods,
  sanitizeHttpUrl,
  sanitizeImageOrHttpUrl,
} from '../utils/paymentPortal';

interface PaymentPortalModalProps {
  isOpen: boolean;
  onClose: () => void;
  purpose: PaymentPurpose;
  title: string;
  subtitle?: string;
  estimatedAmountUsd: number;
  vehicleId?: string;
  token?: string;
  defaultName?: string;
  defaultEmail?: string;
  buyerCurrency: CurrencyCode;
  exchangeRates: Record<CurrencyCode, number>;
}

const GATEWAY_LABELS: Record<PaymentGateway, string> = {
  universal_link: 'Card / Apple Pay / Google Pay',
  wise: 'Wise.com',
  paypal: 'PayPal',
  bank_qr: 'Direct Bank / QR',
};

export const PaymentPortalModal: React.FC<PaymentPortalModalProps> = ({
  isOpen,
  onClose,
  purpose,
  title,
  subtitle,
  estimatedAmountUsd,
  vehicleId,
  token,
  defaultName = '',
  defaultEmail = '',
  buyerCurrency,
  exchangeRates,
}) => {
  const [config, setConfig] = useState<PaymentGatewayConfig | null>(null);
  const [selectedGateway, setSelectedGateway] = useState<PaymentGateway>('wise');
  const [payerName, setPayerName] = useState(defaultName);
  const [payerEmail, setPayerEmail] = useState(defaultEmail);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [payment, setPayment] = useState<PaymentTransaction | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copiedRef, setCopiedRef] = useState(false);
  const [txNote, setTxNote] = useState('');
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmedDone, setConfirmedDone] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setPayerName(defaultName);
    setPayerEmail(defaultEmail);
    setPayment(null);
    setQrDataUrl('');
    setErrorMsg('');
    setTxNote('');
    setConfirmedDone(false);

    fetch('/api/payments/config')
      .then((r) => r.json())
      .then((d: { config?: PaymentGatewayConfig }) => {
        if (d.config) {
          setConfig(d.config);
          const avail = getAvailablePaymentMethods(d.config, purpose);
          if (avail.universal_link) setSelectedGateway('universal_link');
          else if (avail.wise) setSelectedGateway('wise');
          else if (avail.paypal) setSelectedGateway('paypal');
          else if (avail.bank_qr) setSelectedGateway('bank_qr');
        }
      })
      .catch(() => {
        // ignore
      });
  }, [isOpen, defaultName, defaultEmail, purpose, vehicleId]);

  useEffect(() => {
    const href = payment ? sanitizeHttpUrl(payment.checkoutUrl) : '';
    if (!href) {
      setQrDataUrl('');
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(href, { width: 180, margin: 1 })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [payment?.checkoutUrl]);

  const availableMethods = useMemo(() => {
    if (!config) {
      return {
        universal_link: false,
        wise: true,
        paypal: true,
        bank_qr: false,
      };
    }
    return getAvailablePaymentMethods(config, purpose);
  }, [config, purpose]);

  const enabledMethodList = useMemo(() => {
    const order: PaymentGateway[] = ['universal_link', 'wise', 'paypal', 'bank_qr'];
    const filtered = order.filter((g) => availableMethods[g]);
    return filtered.length > 0 ? filtered : (['wise'] as PaymentGateway[]);
  }, [availableMethods]);

  if (!isOpen) return null;

  const createCheckout = async (chosenGateway: PaymentGateway, fallbackReason?: string) => {
    setErrorMsg('');
    setBusy(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch('/api/payments/create-checkout', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          purpose,
          payerName: payerName.trim(),
          payerEmail: payerEmail.trim(),
          vehicleId,
          preferredGateway: chosenGateway,
          preferFallback: chosenGateway === 'paypal',
          fallbackReason,
        }),
      });
      const data = (await res.json()) as {
        payment?: PaymentTransaction;
        config?: PaymentGatewayConfig;
        error?: string;
      };
      if (!res.ok || !data.payment) {
        setErrorMsg(data.error || 'Could not initialize payment checkout.');
        return;
      }
      setPayment(data.payment);
      setSelectedGateway(data.payment.gatewayUsed);
      if (data.config) setConfig(data.config);
      setConfirmedDone(false);
    } catch {
      setErrorMsg('Network error starting checkout session.');
    } finally {
      setBusy(false);
    }
  };

  const handleStartCheckout = (e: React.FormEvent) => {
    e.preventDefault();
    void createCheckout(selectedGateway);
  };

  const handleCopyRef = (code: string) => {
    try {
      void navigator.clipboard.writeText(code);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSubmitReference = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payment) return;
    setConfirmBusy(true);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/payments/${encodeURIComponent(payment.id)}/confirm-reference`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          referenceCode: payment.referenceCode,
          externalTxNote:
            txNote.trim() || `Paid via ${GATEWAY_LABELS[payment.gatewayUsed]} (${payment.referenceCode})`,
        }),
      });
      const data = (await res.json()) as { payment?: PaymentTransaction; error?: string };
      if (!res.ok || !data.payment) {
        setErrorMsg(data.error || 'Unable to log payment confirmation.');
        return;
      }
      setPayment(data.payment);
      setConfirmedDone(true);
    } catch {
      setErrorMsg('Network error logging payment reference.');
    } finally {
      setConfirmBusy(false);
    }
  };

  const displayAmountUsd = payment ? payment.amountUsd : estimatedAmountUsd;
  const safeCheckoutHref = payment ? sanitizeHttpUrl(payment.checkoutUrl) : '';
  const safeBankQrImg = config ? sanitizeImageOrHttpUrl(config.bankQrImageUrl) : '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/65 p-3 sm:p-6 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Payment Portal: ${title}`}
        className="relative my-6 w-full max-w-[640px] overflow-hidden border shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-color)',
          borderRadius: 'var(--radius-card)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div
          className="flex items-center justify-between gap-4 border-b px-5 py-4"
          style={{ borderColor: 'var(--border-color)' }}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-medium" style={{ color: 'var(--accent)' }}>
              <Globe className="h-3.5 w-3.5" />
              <span>Universal Global Checkout · Cards, Wise, PayPal &amp; Bank QR</span>
            </div>
            <h2 className="font-display text-lg sm:text-xl truncate mt-0.5" style={{ color: 'var(--text-primary)' }}>
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                {subtitle}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close payment portal"
            className="flex h-9 w-9 shrink-0 items-center justify-center border cursor-pointer hover:opacity-80"
            style={{
              borderColor: 'var(--border-color)',
              color: 'var(--text-primary)',
              borderRadius: 'var(--radius-btn)',
            }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* Amount Summary Bar */}
          <div
            className="flex flex-wrap items-center justify-between gap-3 border p-4"
            style={{
              backgroundColor: 'var(--bg-surface-alt)',
              borderColor: 'var(--border-color)',
              borderRadius: 'var(--radius-btn)',
            }}
          >
            <div>
              <span className="text-xs block" style={{ color: 'var(--text-muted)' }}>
                Total Due (USD Canonical)
              </span>
              <p className="font-display text-2xl tabular-nums" style={{ color: 'var(--text-primary)' }}>
                ${displayAmountUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD
              </p>
            </div>
            {buyerCurrency !== 'USD' && (
              <div className="text-right">
                <span className="text-xs block" style={{ color: 'var(--text-muted)' }}>
                  Approx. in {buyerCurrency}
                </span>
                <span className="text-sm font-semibold tabular-nums" style={{ color: 'var(--accent)' }}>
                  {formatConvertedPrice(displayAmountUsd, buyerCurrency, exchangeRates)}
                </span>
              </div>
            )}
          </div>

          {errorMsg && (
            <div
              className="border border-red-600 px-4 py-3 text-xs font-medium text-red-600"
              style={{ borderRadius: 'var(--radius-btn)' }}
            >
              {errorMsg}
            </div>
          )}

          {!payment ? (
            <form onSubmit={handleStartCheckout} className="space-y-4">
              {/* Choose Payment Method */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Choose How You Would Like to Pay:
                </label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {enabledMethodList.map((gw) => {
                    const active = selectedGateway === gw;
                    const label =
                      gw === 'universal_link'
                        ? config?.universalProviderName || GATEWAY_LABELS.universal_link
                        : GATEWAY_LABELS[gw];
                    return (
                      <button
                        key={gw}
                        type="button"
                        onClick={() => setSelectedGateway(gw)}
                        className="flex items-center gap-2 border px-3 py-2.5 text-left text-xs font-semibold cursor-pointer transition-colors"
                        style={{
                          backgroundColor: active ? 'var(--accent)' : 'var(--bg-surface-alt)',
                          borderColor: active ? 'var(--accent)' : 'var(--border-color)',
                          color: active ? 'var(--accent-fg)' : 'var(--text-primary)',
                          borderRadius: 'var(--radius-btn)',
                        }}
                      >
                        {gw === 'universal_link' ? (
                          <CreditCard className="h-4 w-4 shrink-0" />
                        ) : gw === 'bank_qr' ? (
                          <QrCode className="h-4 w-4 shrink-0" />
                        ) : (
                          <Landmark className="h-4 w-4 shrink-0" />
                        )}
                        <span className="truncate">{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                    Payer Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={payerName}
                    onChange={(e) => setPayerName(e.target.value)}
                    placeholder="Full name"
                    className="w-full border px-3 py-2 text-sm"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-primary)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                    Receipt &amp; Confirmation Email
                  </label>
                  <input
                    type="email"
                    required
                    value={payerEmail}
                    onChange={(e) => setPayerEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full border px-3 py-2 text-sm"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-primary)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold cursor-pointer disabled:opacity-60"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-fg)',
                  borderRadius: 'var(--radius-btn)',
                }}
              >
                <ShieldCheck className="h-4 w-4" />
                <span>
                  {busy
                    ? 'Generating Checkout Session...'
                    : `Continue with ${
                        selectedGateway === 'universal_link'
                          ? config?.universalProviderName || 'Card / Global Checkout'
                          : GATEWAY_LABELS[selectedGateway]
                      }`}
                </span>
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              {/* Switch Method Strip */}
              {enabledMethodList.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] mr-1" style={{ color: 'var(--text-muted)' }}>
                    Switch Method:
                  </span>
                  {enabledMethodList.map((gw) => (
                    <button
                      key={gw}
                      type="button"
                      disabled={busy || payment.gatewayUsed === gw}
                      onClick={() => void createCheckout(gw, `Customer selected ${GATEWAY_LABELS[gw]}`)}
                      className="border px-2.5 py-1 text-[11px] font-medium cursor-pointer disabled:opacity-55"
                      style={{
                        backgroundColor:
                          payment.gatewayUsed === gw ? 'var(--accent)' : 'var(--bg-surface-alt)',
                        borderColor:
                          payment.gatewayUsed === gw ? 'var(--accent)' : 'var(--border-color)',
                        color:
                          payment.gatewayUsed === gw ? 'var(--accent-fg)' : 'var(--text-primary)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    >
                      {GATEWAY_LABELS[gw]}
                    </button>
                  ))}
                </div>
              )}

              {/* Active Gateway Card */}
              <div
                className="border p-4 space-y-3"
                style={{
                  backgroundColor: 'var(--bg-surface-alt)',
                  borderColor: 'var(--accent)',
                  borderRadius: 'var(--radius-card)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold"
                    style={{
                      backgroundColor:
                        payment.gatewayUsed === 'wise'
                          ? '#163300'
                          : payment.gatewayUsed === 'paypal'
                            ? '#003087'
                            : 'var(--accent)',
                      color:
                        payment.gatewayUsed === 'wise' || payment.gatewayUsed === 'paypal'
                          ? '#ffffff'
                          : 'var(--accent-fg)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    {payment.gatewayUsed === 'universal_link'
                      ? config?.universalProviderName || 'Card / Global Checkout'
                      : GATEWAY_LABELS[payment.gatewayUsed]}
                  </span>

                  <div className="flex items-center gap-1.5 text-xs">
                    <span style={{ color: 'var(--text-muted)' }}>Ref:</span>
                    <code
                      className="border px-2 py-0.5 font-mono font-semibold"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-color)',
                        color: 'var(--text-primary)',
                        borderRadius: 'calc(var(--radius-btn) - 2px)',
                      }}
                    >
                      {payment.referenceCode}
                    </code>
                    <button
                      type="button"
                      onClick={() => handleCopyRef(payment.referenceCode)}
                      aria-label="Copy payment reference"
                      className="border p-1 cursor-pointer hover:opacity-80"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-color)',
                        borderRadius: 'calc(var(--radius-btn) - 2px)',
                      }}
                    >
                      {copiedRef ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>

                {payment.gatewayUsed === 'universal_link' && (
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Pay securely with Visa, Mastercard, Apple Pay, Google Pay, or local wallets. After completing checkout, enter your receipt confirmation below with reference{' '}
                    <strong>{payment.referenceCode}</strong>.
                  </p>
                )}

                {payment.gatewayUsed === 'wise' && (
                  <div className="space-y-2 text-xs">
                    {config?.wiseAccountHolder && (
                      <p style={{ color: 'var(--text-primary)' }}>
                        <strong>Recipient:</strong> {config.wiseAccountHolder}
                        {config.wiseEmail ? ` (${config.wiseEmail})` : ''}
                        {config.wiseTag ? ` · Tag: ${config.wiseTag}` : ''}
                      </p>
                    )}
                    {config?.wiseBankInstructions && (
                      <p
                        className="border p-2.5 leading-relaxed whitespace-pre-line"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-color)',
                          color: 'var(--text-muted)',
                          borderRadius: 'var(--radius-btn)',
                        }}
                      >
                        {config.wiseBankInstructions}
                      </p>
                    )}
                  </div>
                )}

                {payment.gatewayUsed === 'paypal' && (
                  <div className="space-y-1 text-xs" style={{ color: 'var(--text-primary)' }}>
                    <p>
                      <strong>PayPal Recipient:</strong>{' '}
                      {config?.paypalMeHandle || config?.paypalEmail || 'Configured Owner PayPal'}
                    </p>
                    <p style={{ color: 'var(--text-muted)' }}>
                      Include Reference <strong>{payment.referenceCode}</strong> if prompted in PayPal notes.
                    </p>
                  </div>
                )}

                {payment.gatewayUsed === 'bank_qr' && (
                  <div className="space-y-3 text-xs">
                    {config?.bankAccountDetails && (
                      <p
                        className="border p-3 leading-relaxed whitespace-pre-line font-mono"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-color)',
                          color: 'var(--text-primary)',
                          borderRadius: 'var(--radius-btn)',
                        }}
                      >
                        {config.bankAccountDetails}
                      </p>
                    )}
                    {safeBankQrImg && (
                      <div className="flex flex-col items-center gap-1.5 border bg-white p-3 rounded">
                        <img
                          src={safeBankQrImg}
                          alt="Direct Bank or E-Wallet Payment QR Code"
                          className="h-44 w-44 object-contain"
                        />
                        <span className="text-[11px] text-slate-600">
                          Scan with your banking app, GCash, Maya, or QRPh
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* Scannable Link QR + Direct Checkout Button */}
                {safeCheckoutHref && (
                  <div className="space-y-3">
                    {qrDataUrl && (
                      <div className="flex items-center gap-3 border bg-white p-2.5 rounded">
                        <img src={qrDataUrl} alt="Scan to pay on phone" className="h-20 w-20 shrink-0" />
                        <div className="text-[11px] text-slate-700 space-y-0.5">
                          <p className="font-semibold text-slate-900">Prefer paying on your phone?</p>
                          <p>Scan this QR code with your camera or click the button below to open checkout now.</p>
                        </div>
                      </div>
                    )}
                    <a
                      href={safeCheckoutHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold transition-opacity hover:opacity-90"
                      style={{
                        backgroundColor:
                          payment.gatewayUsed === 'wise'
                            ? '#163300'
                            : payment.gatewayUsed === 'paypal'
                              ? '#0070ba'
                              : 'var(--accent)',
                        color:
                          payment.gatewayUsed === 'wise' || payment.gatewayUsed === 'paypal'
                            ? '#ffffff'
                            : 'var(--accent-fg)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    >
                      <span>
                        Pay ${payment.amountUsd.toLocaleString()} via {GATEWAY_LABELS[payment.gatewayUsed]}
                      </span>
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  </div>
                )}
              </div>

              {/* Receipt / Confirmation Reference Form */}
              {confirmedDone || payment.status === 'Awaiting Confirmation' || payment.status === 'Paid' ? (
                <div
                  className="border p-4 space-y-1 text-xs"
                  style={{
                    backgroundColor: 'var(--bg-surface-alt)',
                    borderColor: '#15803d',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  <p className="font-semibold flex items-center gap-1.5 text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>
                      Payment Logged ({payment.status}) · Ref {payment.referenceCode}
                    </span>
                  </p>
                  <p style={{ color: 'var(--text-muted)' }}>
                    Your payment reference has been submitted to the site administrator for confirmation. Keep code{' '}
                    <strong>{payment.referenceCode}</strong> for your records.
                  </p>
                </div>
              ) : (
                <form
                  onSubmit={handleSubmitReference}
                  className="border-t pt-4 space-y-2.5"
                  style={{ borderColor: 'var(--border-color)' }}
                >
                  <label className="block text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
                    Completed your payment? Enter receipt / reference number to activate your account or boost:
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={txNote}
                      onChange={(e) => setTxNote(e.target.value)}
                      placeholder="e.g., Receipt # / Last 4 digits / Bank Ref #"
                      className="flex-1 min-w-[200px] border px-3 py-2 text-xs"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-color)',
                        color: 'var(--text-primary)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    />
                    <button
                      type="submit"
                      disabled={confirmBusy}
                      className="border px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-60"
                      style={{
                        backgroundColor: 'var(--bg-surface-alt)',
                        borderColor: 'var(--border-color)',
                        color: 'var(--text-primary)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    >
                      {confirmBusy ? 'Submitting...' : 'Submit Payment Reference'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
