import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { AuthSession } from '../types/marketplace';

export type ActiveView = 'browse' | 'dealers' | 'blog' | 'portal' | 'membership' | 'admin';

interface TopBarProps {
  siteName: string;
  siteLogoUrl?: string;
  activeView: ActiveView;
  session: AuthSession | null;
  onNavigate: (view: ActiveView) => void;
  onOpenSellModal: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  siteName,
  siteLogoUrl,
  activeView,
  session,
  onNavigate,
  onOpenSellModal,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNavClick = (view: ActiveView) => {
    onNavigate(view);
    setMobileMenuOpen(false);
  };

  const isAdmin = session?.role === 'admin';
  const isMember = session?.role === 'member';

  return (
    <header
      className="sticky top-0 z-30 border-b backdrop-blur-md transition-colors duration-200"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--bg-surface) 92%, transparent)',
        borderColor: 'var(--border-color)',
      }}
    >
      <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-6 px-4 py-3.5 sm:px-6">
        {/* Zone 1: Top-left Company Logo + single-line brand wordmark */}
        <button
          type="button"
          onClick={() => handleNavClick('browse')}
          className="inline-flex items-center gap-2.5 font-display text-left text-xl tracking-tight whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
          style={{ color: 'var(--text-primary)' }}
        >
          {siteLogoUrl && (
            <img
              src={siteLogoUrl}
              alt={`${siteName} logo`}
              className="h-10 sm:h-12 w-auto max-w-[180px] sm:max-w-[240px] rounded object-contain shrink-0"
            />
          )}
          <span>{siteName}</span>
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
          <button
            type="button"
            onClick={() => handleNavClick('browse')}
            className="relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-opacity hover:opacity-100"
            style={{
              color: activeView === 'browse' ? 'var(--text-primary)' : 'var(--text-muted)',
            }}
          >
            Browse Cars
            {activeView === 'browse' && (
              <span
                className="absolute inset-x-0 -bottom-0.5 h-[2px]"
                style={{ backgroundColor: 'var(--accent)' }}
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => handleNavClick('dealers')}
            className="relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-opacity hover:opacity-100"
            style={{
              color: activeView === 'dealers' ? 'var(--text-primary)' : 'var(--text-muted)',
            }}
          >
            Dealers
            {activeView === 'dealers' && (
              <span
                className="absolute inset-x-0 -bottom-0.5 h-[2px]"
                style={{ backgroundColor: 'var(--accent)' }}
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => handleNavClick('blog')}
            className="relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-opacity hover:opacity-100"
            style={{
              color: activeView === 'blog' ? 'var(--text-primary)' : 'var(--text-muted)',
            }}
          >
            Car Blog
            {activeView === 'blog' && (
              <span
                className="absolute inset-x-0 -bottom-0.5 h-[2px]"
                style={{ backgroundColor: 'var(--accent)' }}
              />
            )}
          </button>

          {isMember ? (
            <button
              type="button"
              onClick={() => handleNavClick('portal')}
              className="relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-opacity hover:opacity-100"
              style={{
                color: activeView === 'portal' ? 'var(--text-primary)' : 'var(--text-muted)',
              }}
            >
              Member Portal
              {activeView === 'portal' && (
                <span
                  className="absolute inset-x-0 -bottom-0.5 h-[2px]"
                  style={{ backgroundColor: 'var(--accent)' }}
                />
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleNavClick('membership')}
              className="relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-opacity hover:opacity-100"
              style={{
                color: activeView === 'membership' ? 'var(--text-primary)' : 'var(--text-muted)',
              }}
            >
              {isAdmin ? 'Account' : 'Membership'}
              {activeView === 'membership' && (
                <span
                  className="absolute inset-x-0 -bottom-0.5 h-[2px]"
                  style={{ backgroundColor: 'var(--accent)' }}
                />
              )}
            </button>
          )}

          {isAdmin ? (
            <button
              type="button"
              onClick={() => handleNavClick('admin')}
              className="relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-opacity hover:opacity-100"
              style={{
                color: activeView === 'admin' ? 'var(--text-primary)' : 'var(--text-muted)',
              }}
            >
              Admin Console
              {activeView === 'admin' && (
                <span
                  className="absolute inset-x-0 -bottom-0.5 h-[2px]"
                  style={{ backgroundColor: 'var(--accent)' }}
                />
              )}
            </button>
          ) : isMember ? (
            <button
              type="button"
              onClick={() => handleNavClick('membership')}
              className="relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-opacity hover:opacity-100"
              style={{
                color: activeView === 'membership' ? 'var(--text-primary)' : 'var(--text-muted)',
              }}
            >
              Account
              {activeView === 'membership' && (
                <span
                  className="absolute inset-x-0 -bottom-0.5 h-[2px]"
                  style={{ backgroundColor: 'var(--accent)' }}
                />
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleNavClick('membership')}
              className="py-1 whitespace-nowrap shrink-0 cursor-pointer transition-opacity hover:opacity-100"
              style={{ color: 'var(--text-muted)' }}
            >
              Sign In
            </button>
          )}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenSellModal}
            className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-transform duration-150 active:scale-[0.98]"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-fg)',
              borderRadius: 'var(--radius-btn)',
            }}
          >
            Sell a Vehicle
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex md:hidden items-center justify-center p-2 cursor-pointer"
            style={{
              color: 'var(--text-primary)',
              borderRadius: 'var(--radius-btn)',
              border: '1px solid var(--border-color)',
            }}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Responsive Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="md:hidden border-t px-4 py-4 space-y-2"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-color)',
          }}
        >
          <button
            type="button"
            onClick={() => handleNavClick('browse')}
            className="block w-full text-left px-3 py-2.5 text-sm font-medium cursor-pointer"
            style={{
              color: activeView === 'browse' ? 'var(--accent)' : 'var(--text-primary)',
            }}
          >
            Browse Cars
          </button>
          <button
            type="button"
            onClick={() => handleNavClick('dealers')}
            className="block w-full text-left px-3 py-2.5 text-sm font-medium cursor-pointer"
            style={{
              color: activeView === 'dealers' ? 'var(--accent)' : 'var(--text-primary)',
            }}
          >
            Dealers
          </button>
          <button
            type="button"
            onClick={() => handleNavClick('blog')}
            className="block w-full text-left px-3 py-2.5 text-sm font-medium cursor-pointer"
            style={{
              color: activeView === 'blog' ? 'var(--accent)' : 'var(--text-primary)',
            }}
          >
            Car Blog
          </button>
          {isMember && (
            <button
              type="button"
              onClick={() => handleNavClick('portal')}
              className="block w-full text-left px-3 py-2.5 text-sm font-medium cursor-pointer"
              style={{
                color: activeView === 'portal' ? 'var(--accent)' : 'var(--text-primary)',
              }}
            >
              Member Portal (Logo & Feed)
            </button>
          )}
          <button
            type="button"
            onClick={() => handleNavClick('membership')}
            className="block w-full text-left px-3 py-2.5 text-sm font-medium cursor-pointer"
            style={{
              color: activeView === 'membership' ? 'var(--accent)' : 'var(--text-primary)',
            }}
          >
            {session ? 'Account & Membership' : 'Membership & Sign In'}
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => handleNavClick('admin')}
              className="block w-full text-left px-3 py-2.5 text-sm font-medium cursor-pointer"
              style={{
                color: activeView === 'admin' ? 'var(--accent)' : 'var(--text-primary)',
              }}
            >
              Admin Console
            </button>
          )}
          <div className="pt-2">
            <button
              type="button"
              onClick={() => {
                onOpenSellModal();
                setMobileMenuOpen(false);
              }}
              className="w-full py-2.5 px-4 text-sm font-medium text-center cursor-pointer"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-fg)',
                borderRadius: 'var(--radius-btn)',
              }}
            >
              Sell a Vehicle
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
