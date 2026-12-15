import { useLayoutEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router';
import { SideShelfMenu } from './SideShelfMenu';
import { CookieConsent } from './CookieConsent';
import { GoogleAnalytics } from './GoogleAnalytics';
import { Toaster } from 'sonner';
import { optimizedImageUrl } from '../utils/image';
import { SidebarSimple, X } from '@phosphor-icons/react';

const LOGO_URL = 'https://pink-quick-lizard-297.mypinata.cloud/ipfs/bafkreigbfdftxo3is42qjhskodw2llxngscv2rvjygdajx3m5ryxckfgwi';

export function AppLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  useLayoutEffect(() => {
    const resetScroll = () => {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    };

    setMenuOpen(false);
    resetScroll();

    // Run once more after the destination page has completed its first layout.
    const frame = window.requestAnimationFrame(resetScroll);
    return () => window.cancelAnimationFrame(frame);
  }, [location.pathname]);

  return (
    <div className="min-h-screen bg-background flex flex-col">

      {/* ── Header ─────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-[60] w-full border-b border-foreground bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <div className="px-8 md:px-16 max-w-6xl mx-auto">
          <div className="flex h-20 items-center justify-between gap-4">

            {/* Logo */}
            <button
              onClick={() => navigate('/')}
              className="flex items-center gap-3 hover:opacity-80 transition-opacity"
              aria-label="Return to home"
            >
              <img
                src={optimizedImageUrl(LOGO_URL, 280)}
                srcSet={`${optimizedImageUrl(LOGO_URL, 280)} 1x, ${optimizedImageUrl(LOGO_URL, 560)} 2x`}
                alt="ALANA Logo"
                height={28}
                loading="eager"
                decoding="async"
                fetchPriority="high"
                className="h-[28px] w-auto max-w-[140px] object-contain"
              />
            </button>

            {/* Right side */}
            <div className="flex items-center gap-3">
              {/* Hamburger — all screen sizes */}
              <button
                className="flex items-center justify-center w-10 h-10 text-foreground hover:text-accent transition-colors"
                onClick={() => setMenuOpen((v) => !v)}
                aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              >
                {menuOpen ? <X size={22} /> : <SidebarSimple size={22} mirrored />}
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* ── Side Shelf Menu ──────────────────────────────────────────────── */}
      <SideShelfMenu
        isOpen={menuOpen}
        onClose={() => setMenuOpen(false)}
        currentPath={location.pathname}
      />

      {/* ── Page Content ────────────────────────────────────────────────── */}
      <main role="main" className="flex w-full min-w-0 flex-1 flex-col overflow-x-clip">
        <Outlet />
      </main>

      <CookieConsent />
      <GoogleAnalytics />

{/* ── Toast Notifications ─────────────────────────────────────────── */}
      <Toaster />
    </div>
  );
}
