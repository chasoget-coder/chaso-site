/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {onAuthStateChanged, User} from 'firebase/auth';
import {useCallback, useEffect, useState} from 'react';
import {AdminDashboard} from './components/AdminDashboard';
import {ComparisonSection} from './components/ComparisonSection';
import {ErrorBoundary} from './components/ErrorBoundary';
import {GuidanceAndFooter} from './components/GuidanceAndFooter';
import {HeroSection} from './components/HeroSection';
import {HowItWorksSection} from './components/HowItWorksSection';
import {LegalDocKey, LegalModal} from './components/LegalModal';
import {ReviewReader, ReviewsGrid} from './components/ReviewsSection';
import {AppRoute, TopNav} from './components/TopNav';
import {DEFAULT_SITE_ASSETS, SiteAssetMap} from './config/assets';
import {
  checkIsAdminUid,
  deletePouchFromFirestore,
  deleteReviewFromFirestore,
  fetchAllPouches,
  fetchAllReviews,
  fetchSiteMedia,
  importBundleToFirestore,
  savePouchToFirestore,
  saveReviewToFirestore,
  saveSiteMediaToFirestore,
  seedInitialDataToFirestore,
} from './data/firestoreStore';
import {PouchEntry, SEED_POUCHES} from './data/pouches';
import {ReviewArticle, SEED_REVIEWS} from './data/reviews';
import {ChasoDataBundle} from './data/store';
import {
  installGlobalErrorTracking,
  trackReviewView,
  trackSessionVisit,
} from './lib/analytics';
import {auth, BOOTSTRAPPED_ADMIN_EMAIL, testFirestoreConnection} from './lib/firebase';

function parsePathname(pathname: string): AppRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/admin') return {name: 'admin'};
  if (clean === '/reviews') return {name: 'reviews'};
  if (clean.startsWith('/reviews/')) {
    const slug = decodeURIComponent(clean.slice('/reviews/'.length));
    if (slug) return {name: 'review-detail', slug};
    return {name: 'reviews'};
  }
  return {name: 'home'};
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() =>
    typeof window !== 'undefined' ? parsePathname(window.location.pathname) : {name: 'home'},
  );
  const [pouches, setPouches] = useState<PouchEntry[]>(SEED_POUCHES);
  const [reviews, setReviews] = useState<ReviewArticle[]>(SEED_REVIEWS);
  const [assets, setAssets] = useState<SiteAssetMap>(DEFAULT_SITE_ASSETS);
  const [isCloudSynced, setIsCloudSynced] = useState(false);
  const [legalDoc, setLegalDoc] = useState<LegalDocKey | null>(null);

  // Firebase Auth state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  const loadLiveContent = useCallback(async () => {
    try {
      const [cloudPouches, cloudReviews, cloudMedia] = await Promise.all([
        fetchAllPouches(),
        fetchAllReviews(),
        fetchSiteMedia(),
      ]);
      const hasCloudData = cloudPouches.length > 0 || cloudReviews.length > 0;
      if (hasCloudData) {
        setPouches(cloudPouches);
        setReviews(cloudReviews);
        setIsCloudSynced(true);
      } else {
        setIsCloudSynced(false);
      }
      if (cloudMedia) {
        setAssets((prev) => ({
          ...prev,
          logo: cloudMedia.logo || DEFAULT_SITE_ASSETS.logo,
          heroVisual: cloudMedia.heroVisual || '',
          editorialBanner: cloudMedia.editorialBanner || '',
        }));
      }
    } catch {
      // Gracefully keep initial TBC seed items visible if rules aren't deployed yet
      setIsCloudSynced(false);
    }
  }, []);

  useEffect(() => {
    const cleanupErrors = installGlobalErrorTracking();
    trackSessionVisit();
    void testFirestoreConnection();
    void loadLiveContent();
    return cleanupErrors;
  }, [loadLiveContent]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setIsAdmin(false);
        setAuthReady(true);
        return;
      }
      const isOwnerEmail =
        nextUser.emailVerified &&
        nextUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;
      if (isOwnerEmail) {
        setIsAdmin(true);
      } else {
        const listedAdmin = await checkIsAdminUid(nextUser.uid);
        setIsAdmin(Boolean(nextUser.emailVerified && listedAdmin));
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRoute(parsePathname(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((path: string, sectionId?: string) => {
    if (typeof window !== 'undefined') {
      const targetUrl = sectionId ? `${path}#${sectionId}` : path;
      window.history.pushState({}, '', targetUrl);
    }
    const nextRoute = parsePathname(path);
    setRoute(nextRoute);

    if (sectionId) {
      window.setTimeout(() => {
        const el = document.getElementById(sectionId);
        if (el) el.scrollIntoView({behavior: 'smooth'});
      }, 40);
    } else if (typeof window !== 'undefined') {
      window.scrollTo({top: 0, behavior: 'smooth'});
    }
  }, []);

  const handleSavePouch = useCallback(async (entry: PouchEntry) => {
    await savePouchToFirestore(entry);
    await loadLiveContent();
  }, [loadLiveContent]);

  const handleDeletePouch = useCallback(async (id: string) => {
    await deletePouchFromFirestore(id);
    await loadLiveContent();
  }, [loadLiveContent]);

  const handleSaveReview = useCallback(async (article: ReviewArticle) => {
    await saveReviewToFirestore(article);
    await loadLiveContent();
  }, [loadLiveContent]);

  const handleDeleteReview = useCallback(async (id: string) => {
    await deleteReviewFromFirestore(id);
    await loadLiveContent();
  }, [loadLiveContent]);

  const handleSaveMedia = useCallback(
    async (media: {logo: string; heroVisual: string; editorialBanner: string}) => {
      await saveSiteMediaToFirestore(media);
      setAssets((prev) => ({
        ...prev,
        logo: media.logo || DEFAULT_SITE_ASSETS.logo,
        heroVisual: media.heroVisual || '',
        editorialBanner: media.editorialBanner || '',
      }));
    },
    [],
  );

  const handleSeedInitialData = useCallback(async () => {
    const counts = await seedInitialDataToFirestore();
    await loadLiveContent();
    return counts;
  }, [loadLiveContent]);

  const handleImportBundle = useCallback(
    async (imported: ChasoDataBundle) => {
      await importBundleToFirestore(imported.pouches, imported.reviews);
      await loadLiveContent();
    },
    [loadLiveContent],
  );

  const activeArticle =
    route.name === 'review-detail' ? reviews.find((r) => r.slug === route.slug) : undefined;

  const linkedPouch = activeArticle?.linkedPouchId
    ? pouches.find((p) => p.id === activeArticle.linkedPouchId)
    : undefined;

  const comparablePouches = activeArticle?.comparablePouchIds?.length
    ? activeArticle.comparablePouchIds
        .map((id) => pouches.find((p) => p.id === id))
        .filter((p): p is PouchEntry => Boolean(p && p.id !== linkedPouch?.id))
        .slice(0, 2)
    : [];

  useEffect(() => {
    if (route.name === 'review-detail' && route.slug) {
      trackReviewView(route.slug);
    }
  }, [route]);

  useEffect(() => {
    const defaultTitle = 'Chaso — UK Caffeine Pouch Comparison (18+)';
    const defaultDesc =
      'Compare zero-nicotine, sugar-free caffeine pouches sold in the UK. Side-by-side strength, ingredients, and cost per 100mg for adults 18+.';
    let title = defaultTitle;
    let desc = defaultDesc;
    let canonical = 'https://chaso.site/';
    let robots = 'index, follow';

    if (route.name === 'reviews') {
      title = 'Reviews & Guides — Chaso (18+ UK)';
      desc =
        'First-hand UK caffeine pouch reviews, label breakdowns, and plain comparison guides for adults 18+.';
      canonical = 'https://chaso.site/reviews';
    } else if (route.name === 'review-detail' && activeArticle) {
      title = `${activeArticle.title} — Chaso`;
      desc = (activeArticle.summary || defaultDesc).slice(0, 160);
      canonical = `https://chaso.site/reviews/${encodeURIComponent(activeArticle.slug)}`;
    } else if (route.name === 'admin') {
      title = 'Admin — Chaso';
      canonical = 'https://chaso.site/admin';
      robots = 'noindex, nofollow';
    }

    document.title = title;
    const descEl = document.querySelector('meta[name="description"]');
    if (descEl) descEl.setAttribute('content', desc);
    const robotsEl = document.querySelector('meta[name="robots"]');
    if (robotsEl) robotsEl.setAttribute('content', robots);
    const canonicalEl = document.querySelector('link[rel="canonical"]');
    if (canonicalEl) canonicalEl.setAttribute('href', canonical);
    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute('content', title);
    const ogDesc = document.querySelector('meta[property="og:description"]');
    if (ogDesc) ogDesc.setAttribute('content', desc);
    const ogUrl = document.querySelector('meta[property="og:url"]');
    if (ogUrl) ogUrl.setAttribute('content', canonical);
  }, [route, activeArticle]);

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-[#EFEAE0] text-[#3B2A20]">
        <TopNav logoSrc={assets.logo} route={route} onNavigate={navigate} />

        <main>
          {route.name === 'home' && (
            <>
              <HeroSection
                heroImageSrc={assets.heroVisual}
                onOpenAdmin={() => navigate('/admin')}
              />

              <ComparisonSection
                pouches={pouches}
                reviews={reviews}
                onOpenReview={(slug) => navigate(`/reviews/${encodeURIComponent(slug)}`)}
                onOpenDisclosure={() => setLegalDoc('disclosure')}
              />

              <ReviewsGrid
                reviews={reviews}
                onOpenArticle={(slug) => navigate(`/reviews/${encodeURIComponent(slug)}`)}
                onViewAll={() => navigate('/reviews')}
              />

              <HowItWorksSection
                editorialBannerSrc={assets.editorialBanner}
                onOpenAdmin={() => navigate('/admin')}
              />
            </>
          )}

          {route.name === 'reviews' && (
            <ReviewsGrid
              reviews={reviews}
              onOpenArticle={(slug) => navigate(`/reviews/${encodeURIComponent(slug)}`)}
              isStandalonePage
            />
          )}

          {route.name === 'review-detail' &&
            (activeArticle ? (
              <ReviewReader
                article={activeArticle}
                linkedPouch={linkedPouch}
                comparablePouches={comparablePouches}
                onBackToCompare={() => navigate('/', 'compare')}
                onBack={() => navigate('/reviews')}
                onOpenDisclosure={() => setLegalDoc('disclosure')}
              />
            ) : (
              <section className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6">
                <h1 className="text-2xl font-semibold text-[#3B2A20]">Article not found</h1>
                <p className="mt-2 text-sm text-[#5E564D]">
                  This review or guide may have been removed or renamed.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/reviews')}
                  className="mt-6 min-h-[42px] rounded-lg bg-[#3B2A20] px-5 py-2 text-sm font-medium text-[#EFEAE0] hover:bg-[#4F392C]"
                >
                  Browse Reviews &amp; Guides
                </button>
              </section>
            ))}

          {route.name === 'admin' && (
            <AdminDashboard
              user={user}
              authReady={authReady}
              isAdmin={isAdmin}
              isCloudSynced={isCloudSynced}
              pouches={pouches}
              reviews={reviews}
              assets={assets}
              onSavePouch={handleSavePouch}
              onDeletePouch={handleDeletePouch}
              onSaveReview={handleSaveReview}
              onDeleteReview={handleDeleteReview}
              onSaveMedia={handleSaveMedia}
              onSeedInitialData={handleSeedInitialData}
              onImportBundle={handleImportBundle}
              onExitAdmin={() => navigate('/')}
            />
          )}

          <GuidanceAndFooter
            logoSrc={assets.logo}
            showFaq={route.name === 'home'}
            onOpenLegal={setLegalDoc}
            onNavigate={navigate}
          />
        </main>

        <LegalModal docKey={legalDoc} onClose={() => setLegalDoc(null)} />
      </div>
    </ErrorBoundary>
  );
}
