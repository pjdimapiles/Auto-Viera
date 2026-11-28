import React, { useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  Landmark,
  ShieldCheck,
  X,
} from 'lucide-react';
import { formatConvertedPrice } from '../data/initialData';
import {
  CurrencyCode,
  PaymentGatewayConfig,
  PaymentPurpose,
  PaymentTransaction,
} from '../types/marketplace';
import { sanitizeHttpUrl } from '../utils/paymentPortal';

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
  const [payerName, setPayerName] = useState(defaultName);
  const [payerEmail, setPayerEmail] = useState(defaultEmail);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [payment, setPayment] = useState<PaymentTransaction | null>(null);
  const [fallbackAvailable, setFallbackAvailable] = useState(true);
  const [copiedRef, setCopiedRef] = useState(false);
  const [txNote, setTxNote] = useState('');
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmedDone, setConfirmedDone] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setPayerName(defaultName);
    setPayerEmail(defaultEmail);
    setPayment(null);
    setErrorMsg('');
    setTxNote('');
    setConfirmedDone(false);

    fetch('/api/payments/config')
      .then((r) => r.json())
      .then((d: { config?: PaymentGatewayConfig }) => {
        if (d.config) setConfig(d.config);
      })
      .catch(() => {
        // ignore
      });
  }, [isOpen, defaultName, defaultEmail, purpose, vehicleId]);

  if (!isOpen) return null;

  const createCheckout = async (preferFallback = false, fallbackReason?: string) => {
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
          preferFallback,
          fallbackReason,
        }),
      });
      const data = (await res.json()) as {
        payment?: PaymentTransaction;
        config?: PaymentGatewayConfig;
        fallbackAvailable?: boolean;
        error?: string;
      };
      if (!res.ok || !data.payment) {
        setErrorMsg(data.error || 'Could not initialize payment checkout.');
        return;
      }
      setPayment(data.payment);
      if (data.config) setConfig(data.config);
      setFallbackAvailable(Boolean(data.fallbackAvailable));
      setConfirmedDone(false);
    } catch {
      setErrorMsg('Network error starting checkout session.');
    } finally {
      setBusy(false);
    }
  };

  const handleStartCheckout = (e: React.FormEvent) => {
    e.preventDefault();
    void createCheckout(false);
  };

  const handleSwitchToPaypalFallback = () => {
    void createCheckout(true, 'Wise unavailable or payer chose PayPal fallback');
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
          externalTxNote: txNote.trim() || `Paid via ${payment.gatewayUsed.toUpperCase()} (${payment.referenceCode})`,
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/65 p-3 sm:p-6 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Payment Portal: ${title}`}
        className="relative my-6 w-full max-w-[600px] overflow-hidden border shadow-2xl"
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
              <CreditCard className="h-3.5 w-3.5" />
              <span>Secure Payment Portal · Wise.com Primary + PayPal Fallback</span>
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

              <div
                className="border p-3.5 text-xs space-y-1"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-color)',
                  borderRadius: 'var(--radius-btn)',
                }}
              >
                <p className="font-semibold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                  <Landmark className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                  <span>
                    {config && !config.wiseEnabled
                      ? 'Auto-routing to PayPal Account'
                      : 'Primary Route: Wise.com (with instant PayPal Fallback)'}
                  </span>
                </p>
                <p style={{ color: 'var(--text-muted)' }}>
                  Payments route directly to the marketplace owner&apos;s Wise.com account first. If Wise is unavailable in your region, checkout automatically falls back to PayPal.
                </p>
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
                <span>{busy ? 'Generating Checkout Session...' : 'Proceed to Wise.com / PayPal Checkout'}</span>
              </button>
            </form>
          ) : (
            <div className="space-y-4">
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
                      backgroundColor: payment.gatewayUsed === 'wise' ? '#163300' : '#003087',
                      color: '#ffffff',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    {payment.gatewayUsed === 'wise'
                      ? 'Wise.com Primary Checkout'
                      : 'PayPal Fallback Checkout'}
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

                {payment.fallbackReason && (
                  <p className="text-xs font-medium text-amber-700">{payment.fallbackReason}</p>
                )}

                {payment.gatewayUsed === 'wise' ? (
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
                ) : (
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

                {safeCheckoutHref && (
                  <a
                    href={safeCheckoutHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold transition-opacity hover:opacity-90"
                    style={{
                      backgroundColor: payment.gatewayUsed === 'wise' ? '#163300' : '#0070ba',
                      color: '#ffffff',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <span>
                      {payment.gatewayUsed === 'wise'
                        ? `Pay $${payment.amountUsd.toLocaleString()} via Wise.com`
                        : `Pay $${payment.amountUsd.toLocaleString()} via PayPal`}
                    </span>
                    <ExternalLink className="h-4 w-4" />
                  </a>
                )}

                {payment.gatewayUsed === 'wise' && fallbackAvailable && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSwitchToPaypalFallback}
                    className="w-full inline-flex items-center justify-center gap-1.5 border px-3 py-2 text-xs font-medium cursor-pointer hover:opacity-85 disabled:opacity-60"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-primary)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <ArrowRightLeft className="h-3.5 w-3.5" />
                    <span>Wise unavailable in your country or failed? Switch to PayPal Fallback</span>
                  </button>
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
                    Already sent your {payment.gatewayUsed === 'wise' ? 'Wise' : 'PayPal'} payment? Enter transaction ID or confirmation note:
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={txNote}
                      onChange={(e) => setTxNote(e.target.value)}
                      placeholder="e.g., Wise Transfer #123456789 or PayPal Tx ID"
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
