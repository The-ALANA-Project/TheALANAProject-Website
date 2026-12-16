import { createBrowserRouter } from 'react-router';
import { AppLayout } from './components/AppLayout';
import { HomePage } from './pages/HomePage';

export const router = createBrowserRouter([
  {
    path: '/',
    Component: AppLayout,
    children: [
      // ── Main Pages ──────────────────────────────────────────────────────
      { index: true,              Component: HomePage },
      { path: 'about',            lazy: () => import('./pages/AboutPage').then(m => ({ Component: m.AboutPage })) },
      { path: 'blog',             lazy: () => import('./pages/BlogPage').then(m => ({ Component: m.BlogPage })) },
      { path: 'blog/:slug',       lazy: () => import('./pages/BlogArticlePage').then(m => ({ Component: m.BlogArticlePage })) },
      { path: 'knowledge-hub',    lazy: () => import('./pages/KnowledgeHubPage').then(m => ({ Component: m.KnowledgeHubPage })) },
      { path: 'community',        lazy: () => import('./pages/CommunityPage').then(m => ({ Component: m.CommunityPage })) },
      { path: 'products',         lazy: () => import('./pages/ProductsPage').then(m => ({ Component: m.ProductsPage })) },
      { path: 'whitepaper',       lazy: () => import('./pages/WhitepaperPage').then(m => ({ Component: m.WhitepaperPage })) },

      { path: 'newsletter/confirm',     lazy: () => import('./pages/NewsletterPage').then(m => ({ Component: m.NewsletterConfirmPage })) },
      { path: 'newsletter/unsubscribe', lazy: () => import('./pages/NewsletterPage').then(m => ({ Component: m.NewsletterUnsubscribePage })) },

      // ── Legal / Footer Pages ─────────────────────────────────────────
      { path: 'terms',            lazy: () => import('./pages/TermsPage').then(m => ({ Component: m.TermsPage })) },
      { path: 'privacy',          lazy: () => import('./pages/PrivacyPage').then(m => ({ Component: m.PrivacyPage })) },
      { path: 'press-kit',        lazy: () => import('./pages/PressKitPage').then(m => ({ Component: m.PressKitPage })) },

      // ── Admin ────────────────────────────────────────────────────────
      { path: 'admin',            lazy: () => import('./pages/AdminPage').then(m => ({ Component: m.AdminPage })) },

      // ── Fallback ─────────────────────────────────────────────────────
      { path: '*',                lazy: () => import('./pages/NotFoundPage').then(m => ({ Component: m.NotFoundPage })) },
    ],
  },
]);
