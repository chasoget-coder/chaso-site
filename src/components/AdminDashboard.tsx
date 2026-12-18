import {signInWithPopup, signOut, User} from 'firebase/auth';
import {
  ArrowLeft,
  BarChart2,
  Database,
  Download,
  LogOut,
  Pin,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import {ChangeEvent, FormEvent, useState} from 'react';
import {SiteAssetMap} from '../config/assets';
import {AnalyticsPanel} from './AnalyticsPanel';
import {FieldLabel} from './FieldHint';
import {ImageUploadField} from './ImageUploadField';
import {
  calculateCostPer100Mg,
  calculateTotalCaffeineMg,
  DEFAULT_WARNINGS,
  formatGbp,
  PouchEntry,
} from '../data/pouches';
import {ReviewArticle, ReviewCategory} from '../data/reviews';
import {
  ChasoDataBundle,
  downloadDataJson,
  validateAndParseDataBundle,
} from '../data/store';
import {auth, BOOTSTRAPPED_ADMIN_EMAIL, googleProvider} from '../lib/firebase';
import {
  MAX_COVER_DATA_URL_CHARS,
  MAX_SITE_MEDIA_DATA_URL_CHARS,
  MAX_THUMBNAIL_DATA_URL_CHARS,
  parseVideoEmbed,
  sanitizeExternalUrl,
  sanitizeImageSrc,
  slugify,
} from '../utils/safeUrl';

type AdminTab = 'pouches' | 'reviews' | 'analytics' | 'media' | 'backup';

interface AdminDashboardProps {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  isCloudSynced: boolean;
  pouches: PouchEntry[];
  reviews: ReviewArticle[];
  assets: SiteAssetMap;
  onSavePouch: (entry: PouchEntry) => Promise<void>;
  onDeletePouch: (id: string) => Promise<void>;
  onSaveReview: (article: ReviewArticle) => Promise<void>;
  onDeleteReview: (id: string) => Promise<void>;
  onSaveMedia: (media: {logo: string; heroVisual: string; editorialBanner: string}) => Promise<void>;
  onSeedInitialData: () => Promise<{pouches: number; reviews: number}>;
  onImportBundle: (bundle: ChasoDataBundle) => Promise<void>;
  onExitAdmin: () => void;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function createBlankPouch(): PouchEntry {
  return {
    id: `pouch-${Date.now()}`,
    brand: '',
    name: '',
    manufacturer: '',
    flavour: '',
    caffeineMg: null,
    pouchCount: null,
    tinPrice: null,
    sugarFree: true,
    ingredients: [],
    manufacturerWarnings: DEFAULT_WARNINGS,
    verifiedAt: todayIso(),
    priceSourceUrl: '',
    isAffiliate: false,
    affiliateUrl: '',
    firstHandTested: true,
    tastingNotes: [],
    imageUrl: '',
    linkedReviewSlug: '',
  };
}

function createBlankReview(): ReviewArticle {
  const today = todayIso();
  return {
    id: `review-${Date.now()}`,
    slug: '',
    title: '',
    category: 'First-hand review',
    summary: '',
    body: '',
    coverImageUrl: '',
    galleryImages: [],
    videoUrl: '',
    linkedPouchId: '',
    comparablePouchIds: [],
    isPinned: false,
    firstHandNotes: '',
    manufacturerSpecsSummary: '',
    publishedAt: today,
    verifiedAt: today,
    sourceUrl: '',
    containsAffiliateLinks: false,
  };
}

function parseFriendlyError(err: unknown): string {
  if (!(err instanceof Error)) return 'Operation failed. Please try again.';
  const msg = err.message;
  if (msg.includes('permission') || msg.includes('PERMISSION_DENIED')) {
    return 'Permission denied by Firestore rules. Confirm you are signed in with the verified admin Google account and that firestore.rules are deployed.';
  }
  if (msg.includes('Quota exceeded')) {
    return 'Daily Firestore free-tier quota exceeded. Quotas reset at midnight Pacific.';
  }
  return msg.length > 260 ? 'Save failed — check console for Firestore details.' : msg;
}

export function AdminDashboard({
  user,
  authReady,
  isAdmin,
  isCloudSynced,
  pouches,
  reviews,
  assets,
  onSavePouch,
  onDeletePouch,
  onSaveReview,
  onDeleteReview,
  onSaveMedia,
  onSeedInitialData,
  onImportBundle,
  onExitAdmin,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('pouches');
  const [selectedAnalyticsSlug, setSelectedAnalyticsSlug] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Pouch form state
  const [editingPouch, setEditingPouch] = useState<PouchEntry | null>(null);
  const [ingredientsText, setIngredientsText] = useState('');
  const [tastingNotesText, setTastingNotesText] = useState('');

  // Review form state
  const [editingReview, setEditingReview] = useState<ReviewArticle | null>(null);
  const [galleryUrlsText, setGalleryUrlsText] = useState('');

  // Media form state
  const [logoUrl, setLogoUrl] = useState(assets.logo);
  const [heroUrl, setHeroUrl] = useState(assets.heroVisual);
  const [bannerUrl, setBannerUrl] = useState(assets.editorialBanner);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Google Sign-In could not complete. Please allow pop-ups and try again.',
      );
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleOpenPouchForm = (entry?: PouchEntry) => {
    setErrorMessage(null);
    setStatusMessage(null);
    const draft = entry ? {...entry, linkedReviewSlug: entry.linkedReviewSlug ?? ''} : createBlankPouch();
    setEditingPouch(draft);
    setIngredientsText(draft.ingredients.join(', '));
    setTastingNotesText(draft.tastingNotes.join('\n'));
  };

  const handleSubmitPouch = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingPouch) return;
    if (!editingPouch.brand.trim() || !editingPouch.name.trim()) {
      setErrorMessage('Brand and product name are required.');
      return;
    }

    const safePriceSource = sanitizeExternalUrl(editingPouch.priceSourceUrl) ?? '';
    const safeAffiliate = sanitizeExternalUrl(editingPouch.affiliateUrl) ?? '';
    const safeImage = sanitizeImageSrc(editingPouch.imageUrl);

    if (editingPouch.priceSourceUrl && !safePriceSource) {
      setErrorMessage('Price source URL must start with http:// or https://.');
      return;
    }
    if (editingPouch.isAffiliate && editingPouch.affiliateUrl && !safeAffiliate) {
      setErrorMessage('Affiliate URL must start with http:// or https://.');
      return;
    }
    if (safeImage.startsWith('data:') && safeImage.length > MAX_THUMBNAIL_DATA_URL_CHARS + 5000) {
      setErrorMessage(
        'That thumbnail image is too large. Please re-upload a JPG, PNG, or WebP using the upload button.',
      );
      return;
    }

    const id =
      editingPouch.id.startsWith('pouch-') && editingPouch.brand
        ? slugify(`${editingPouch.brand}-${editingPouch.name}`) || editingPouch.id
        : editingPouch.id;

    const cleaned: PouchEntry = {
      ...editingPouch,
      id,
      brand: editingPouch.brand.trim(),
      name: editingPouch.name.trim(),
      manufacturer: editingPouch.manufacturer.trim(),
      flavour: editingPouch.flavour.trim() || editingPouch.name.trim(),
      ingredients: ingredientsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 25),
      tastingNotes: tastingNotesText
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 5),
      priceSourceUrl: safePriceSource,
      affiliateUrl: safeAffiliate,
      imageUrl: safeImage,
      linkedReviewSlug: editingPouch.linkedReviewSlug?.trim() || '',
      manufacturerWarnings: editingPouch.manufacturerWarnings.trim() || DEFAULT_WARNINGS,
    };

    setBusy(true);
    setErrorMessage(null);
    try {
      await onSavePouch(cleaned);
      setEditingPouch(null);
      setStatusMessage(`Published "${cleaned.brand} ${cleaned.name}" live to Firestore.`);
    } catch (err) {
      setErrorMessage(parseFriendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRemovePouch = async (entry: PouchEntry) => {
    setBusy(true);
    setErrorMessage(null);
    try {
      await onDeletePouch(entry.id);
      if (editingPouch?.id === entry.id) setEditingPouch(null);
      setStatusMessage(`Deleted "${entry.brand} ${entry.name}" from Firestore.`);
    } catch (err) {
      setErrorMessage(parseFriendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleOpenReviewForm = (article?: ReviewArticle) => {
    setErrorMessage(null);
    setStatusMessage(null);
    const draft = article
      ? {
          ...article,
          comparablePouchIds: (article.comparablePouchIds ?? []).slice(0, 2),
          isPinned: Boolean(article.isPinned),
        }
      : createBlankReview();
    setEditingReview(draft);
    setGalleryUrlsText(draft.galleryImages.join('\n'));
  };

  const handleSubmitReview = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingReview) return;
    if (!editingReview.title.trim()) {
      setErrorMessage('Article title is required.');
      return;
    }

    const safeSource = sanitizeExternalUrl(editingReview.sourceUrl) ?? '';
    const safeVideo = sanitizeExternalUrl(editingReview.videoUrl) ?? '';
    const safeCover = sanitizeImageSrc(editingReview.coverImageUrl);

    if (editingReview.sourceUrl && !safeSource) {
      setErrorMessage('Source URL must start with http:// or https://.');
      return;
    }
    if (editingReview.videoUrl && !safeVideo) {
      setErrorMessage('Video URL must start with http:// or https://.');
      return;
    }

    if (safeCover.startsWith('data:') && safeCover.length > MAX_COVER_DATA_URL_CHARS + 10000) {
      setErrorMessage(
        'That cover image is too large. Please re-upload a smaller PNG, JPG, or WebP or paste a hosted URL.',
      );
      return;
    }

    const slug = editingReview.slug.trim() ? slugify(editingReview.slug) : slugify(editingReview.title);
    const cleanedComparable = (editingReview.comparablePouchIds ?? [])
      .filter((id) => id && id !== editingReview.linkedPouchId)
      .slice(0, 2);

    const cleaned: ReviewArticle = {
      ...editingReview,
      slug: slug || `review-${Date.now()}`,
      title: editingReview.title.trim(),
      summary: editingReview.summary.trim(),
      coverImageUrl: safeCover,
      galleryImages: galleryUrlsText
        .split(/\r?\n/)
        .map((line) => sanitizeImageSrc(line.trim()))
        .filter((u) => u && !u.startsWith('data:'))
        .slice(0, 10),
      videoUrl: safeVideo,
      linkedPouchId: editingReview.linkedPouchId?.trim() || '',
      comparablePouchIds: cleanedComparable,
      isPinned: Boolean(editingReview.isPinned),
      sourceUrl: safeSource,
      firstHandNotes: editingReview.firstHandNotes.trim(),
      manufacturerSpecsSummary: editingReview.manufacturerSpecsSummary.trim(),
    };

    setBusy(true);
    setErrorMessage(null);
    try {
      await onSaveReview(cleaned);
      setEditingReview(null);
      setStatusMessage(`Published article "${cleaned.title}" live to Firestore.`);
    } catch (err) {
      setErrorMessage(parseFriendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveReview = async (article: ReviewArticle) => {
    setBusy(true);
    setErrorMessage(null);
    try {
      await onDeleteReview(article.id);
      if (editingReview?.id === article.id) setEditingReview(null);
      setStatusMessage(`Deleted "${article.title}" from Firestore.`);
    } catch (err) {
      setErrorMessage(parseFriendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveMediaForm = async (e: FormEvent) => {
    e.preventDefault();
    const safeLogo = sanitizeImageSrc(logoUrl);
    const safeHero = sanitizeImageSrc(heroUrl);
    const safeBanner = sanitizeImageSrc(bannerUrl);
    const maxMediaLen = MAX_SITE_MEDIA_DATA_URL_CHARS + 20000;
    if (
      (safeLogo.startsWith('data:') && safeLogo.length > maxMediaLen) ||
      (safeHero.startsWith('data:') && safeHero.length > maxMediaLen) ||
      (safeBanner.startsWith('data:') && safeBanner.length > maxMediaLen)
    ) {
      setErrorMessage(
        'One of the uploaded site images is too large. Please re-upload it or paste a hosted image URL.',
      );
      return;
    }

    setBusy(true);
    setErrorMessage(null);
    try {
      await onSaveMedia({
        logo: safeLogo,
        heroVisual: safeHero,
        editorialBanner: safeBanner,
      });
      setStatusMessage('Published site media live to Firestore.');
    } catch (err) {
      setErrorMessage(parseFriendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSeed = async () => {
    setBusy(true);
    setErrorMessage(null);
    try {
      const counts = await onSeedInitialData();
      setStatusMessage(
        `Seeded ${counts.pouches} pouches (Cafero Vanilla Latte & it's Cola) and ${counts.reviews} guides into Firestore.`,
      );
    } catch (err) {
      setErrorMessage(parseFriendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleImportJsonFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== 'string') return;
      const {bundle, error} = validateAndParseDataBundle(reader.result);
      if (error || !bundle) {
        setErrorMessage(error || 'Unable to import JSON file.');
        return;
      }
      setBusy(true);
      setErrorMessage(null);
      try {
        await onImportBundle(bundle);
        setStatusMessage(
          `Imported and published ${bundle.pouches.length} pouches and ${bundle.reviews.length} reviews to Firestore.`,
        );
      } catch (err) {
        setErrorMessage(parseFriendlyError(err));
      } finally {
        setBusy(false);
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  if (!authReady) {
    return (
      <section className="mx-auto max-w-md px-4 py-20 text-center text-sm text-[#5E564D]">
        Checking admin sign-in…
      </section>
    );
  }

  if (!user || !isAdmin) {
    return (
      <section className="mx-auto max-w-md px-4 py-16 sm:px-6 sm:py-24">
        <button
          type="button"
          onClick={onExitAdmin}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#5E564D] transition-colors hover:text-[#3B2A20]"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
          <span>Back to Chaso</span>
        </button>

        <div className="mt-6 rounded-2xl border border-[#3B2A20]/12 bg-[#F6F3EC] p-6 sm:p-8">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E5DFD3] text-[#3B2A20]">
            <Database className="h-4 w-4" strokeWidth={1.5} />
          </div>

          <h1 className="mt-4 text-xl font-semibold text-[#3B2A20]">
            Chaso Admin Sign-In
          </h1>

          {!user ? (
            <>
              <p className="mt-2 text-xs leading-relaxed text-[#5E564D]">
                Sign in with your verified Google admin account to add, edit, or remove pouches, reviews, and media URLs live in Firebase Firestore.
              </p>
              <button
                type="button"
                onClick={handleGoogleSignIn}
                className="mt-6 min-h-[44px] w-full rounded-lg bg-[#3B2A20] px-4 py-2.5 text-sm font-medium text-[#EFEAE0] transition-colors hover:bg-[#4F392C]"
              >
                Continue with Google
              </button>
            </>
          ) : (
            <>
              <p className="mt-2 text-xs leading-relaxed text-[#5E564D]">
                Signed in as <span className="font-medium text-[#3B2A20]">{user.email}</span>, which does not currently have admin write access. Sign in with{' '}
                <span className="font-mono">{BOOTSTRAPPED_ADMIN_EMAIL}</span> or ask the owner to add your UID to <code className="font-mono">admins/</code>.
              </p>
              <button
                type="button"
                onClick={handleSignOut}
                className="mt-6 min-h-[44px] w-full rounded-lg border border-[#3B2A20]/20 bg-[#EFEAE0] px-4 py-2.5 text-sm font-medium text-[#3B2A20] hover:bg-[#E5DFD3]"
              >
                Sign out
              </button>
            </>
          )}

          {authError && (
            <p role="alert" className="mt-4 text-xs font-medium text-[#7A3520]">
              {authError}
            </p>
          )}
        </div>
      </section>
    );
  }

  const videoPreview = editingReview?.videoUrl ? parseVideoEmbed(editingReview.videoUrl) : null;

  return (
    <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="flex flex-col gap-4 border-b border-[#3B2A20]/10 pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <button
            type="button"
            onClick={onExitAdmin}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5E564D] hover:text-[#3B2A20]"
          >
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>Return to public site</span>
          </button>
          <h1 className="mt-2 text-2xl font-semibold tracking-[-0.02em] text-[#3B2A20] sm:text-3xl">
            Chaso Admin
          </h1>
          <p className="mt-1 text-xs text-[#5E564D]">
            Signed in as <span className="font-medium text-[#3B2A20]">{user.email}</span> ·{' '}
            {isCloudSynced ? 'Connected to live Firestore' : 'Showing initial TBC seed entries until saved to Firestore'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!isCloudSynced && (
            <button
              type="button"
              disabled={busy}
              onClick={handleSeed}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#7A5237]/40 bg-[#E5DFD3] px-3.5 py-2 text-xs font-medium text-[#3B2A20] hover:bg-[#D9D2C7] disabled:opacity-50"
            >
              <Database className="h-4 w-4" strokeWidth={1.5} />
              <span>Seed initial data to Firestore</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              downloadDataJson({
                version: 1,
                exportedAt: new Date().toISOString(),
                pouches,
                reviews,
              });
              setStatusMessage('Exported data.json.');
            }}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#3B2A20]/18 bg-[#F6F3EC] px-3.5 py-2 text-xs font-medium text-[#3B2A20] hover:bg-[#E5DFD3]"
          >
            <Download className="h-4 w-4" strokeWidth={1.5} />
            <span>Export data.json</span>
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#3B2A20] px-3.5 py-2 text-xs font-medium text-[#EFEAE0] hover:bg-[#4F392C]"
          >
            <LogOut className="h-4 w-4" strokeWidth={1.5} />
            <span>Sign out</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Admin sections"
        className="mt-6 flex flex-wrap gap-1 rounded-xl border border-[#3B2A20]/10 bg-[#E5DFD3] p-1"
      >
        {(
          [
            {id: 'pouches', label: `Pouches (${pouches.length})`},
            {id: 'reviews', label: `Reviews & Guides (${reviews.length})`},
            {id: 'analytics', label: 'Analytics'},
            {id: 'media', label: 'Site media'},
            {id: 'backup', label: 'Import / Export'},
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => {
              setActiveTab(tab.id);
              if (tab.id === 'analytics') setSelectedAnalyticsSlug(null);
              setErrorMessage(null);
            }}
            className={`min-h-[40px] rounded-lg px-4 py-2 text-xs font-medium transition-colors sm:text-sm ${
              activeTab === tab.id
                ? 'bg-[#3B2A20] text-[#EFEAE0]'
                : 'text-[#5E564D] hover:bg-[#EFEAE0]/70 hover:text-[#3B2A20]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {errorMessage && (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-[#7A3520]/35 bg-[#F6E8E4] px-4 py-3 text-xs font-medium text-[#7A3520]"
        >
          {errorMessage}
        </p>
      )}
      {statusMessage && (
        <p
          role="status"
          className="mt-4 rounded-xl border border-[#3B2A20]/15 bg-[#E5DFD3] px-4 py-3 text-xs font-medium text-[#3B2A20]"
        >
          {statusMessage}
        </p>
      )}

      {activeTab === 'analytics' && (
        <AnalyticsPanel
          reviews={reviews}
          selectedArticleSlug={selectedAnalyticsSlug}
          onSelectArticle={setSelectedAnalyticsSlug}
        />
      )}

      {/* TAB 1: POUCHES */}
      {activeTab === 'pouches' && (
        <div className="mt-6 space-y-6">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-lg font-semibold text-[#3B2A20]">Manage pouches</h2>
            <button
              type="button"
              onClick={() => handleOpenPouchForm()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#3B2A20] px-4 py-2 text-xs font-medium text-[#EFEAE0] hover:bg-[#4F392C]"
            >
              <Plus className="h-4 w-4" strokeWidth={1.5} />
              <span>Add pouch</span>
            </button>
          </div>

          {editingPouch && (
            <form
              onSubmit={handleSubmitPouch}
              className="space-y-5 rounded-2xl border border-[#3B2A20]/15 bg-[#F6F3EC] p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3B2A20]/10 pb-3">
                <h3 className="text-base font-semibold text-[#3B2A20]">
                  {pouches.some((p) => p.id === editingPouch.id) ? 'Edit pouch' : 'New pouch'}
                </h3>
                <p className="font-mono text-xs text-[#7A5237]">
                  Total: {calculateTotalCaffeineMg(editingPouch) ?? 'TBC'} mg · Cost/100mg:{' '}
                  {formatGbp(calculateCostPer100Mg(editingPouch))}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <FieldLabel
                    text="Brand"
                    required
                    hint="The main brand printed on the front of the tin (not the parent company)."
                  />
                  <input
                    type="text"
                    required
                    value={editingPouch.brand}
                    onChange={(e) => setEditingPouch({...editingPouch, brand: e.target.value})}
                    placeholder="e.g. it's or Cafero"
                    className="mt-1.5 w-full rounded-lg border border-[#3B2A20]/18 bg-[#EFEAE0] px-3 py-2 text-sm placeholder:text-[#5E564D]/60"
                  />
                </div>
                <div>
                  <FieldLabel
                    text="Product name"
                    required
                    hint="Usually the flavour or edition name printed below the brand."
                  />
                  <input
                    type="text"
                    required
                    value={editingPouch.name}
                    onChange={(e) => setEditingPouch({...editingPouch, name: e.target.value})}
                    placeholder="e.g. Cola or Vanilla Latte"
                    className="mt-1.5 w-full rounded-lg border border-[#3B2A20]/18 bg-[#EFEAE0] px-3 py-2 text-sm placeholder:text-[#5E564D]/60"
                  />
                </div>
                <div>
                  <FieldLabel
                    text="Manufacturer"
                    hint="Check the small print on the back or side label (e.g. 'Manufactured by...')."
                  />
                  <input
                    type="text"
                    value={editingPouch.manufacturer}
                    onChange={(e) =>
                      setEditingPouch({...editingPouch, manufacturer: e.target.value})
                    }
                    placeholder="e.g. Tough Code Ltd."
                    className="mt-1.5 w-full rounded-lg border border-[#3B2A20]/18 bg-[#EFEAE0] px-3 py-2 text-sm placeholder:text-[#5E564D]/60"
                  />
                </div>
                <div>
                  <FieldLabel
                    text="Flavour"
                    hint="Short flavour description shown under the product name in the table."
                  />
                  <input
                    type="text"
                    value={editingPouch.flavour}
                    onChange={(e) => setEditingPouch({...editingPouch, flavour: e.target.value})}
                    placeholder="e.g. Sweet cola"
                    className="mt-1.5 w-full rounded-lg border border-[#3B2A20]/18 bg-[#EFEAE0] px-3 py-2 text-sm placeholder:text-[#5E564D]/60"
                  />
                </div>

                <div>
                  <FieldLabel
                    text="Caffeine mg / pouch"
                    hint="Look for mg PER POUCH on the tin (not per tin or per 100g). Leave blank to show TBC."
                  />
                  <input
                    type="number"
                    min="0"
                    max="500"
                    step="1"
                    value={editingPouch.caffeineMg ?? ''}
                    onChange={(e) =>
                      setEditingPouch({
                        ...editingPouch,
                        caffeineMg: e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                    placeholder="e.g. 50 (blank = TBC)"
                    className="mt-1.5 w-full rounded-lg border border-[#3B2A20]/18 bg-[#EFEAE0] px-3 py-2 font-mono text-sm placeholder:text-[#5E564D]/60"
                  />
                </div>
                <div>
                  <FieldLabel
                    text="Pouches per tin"
                    hint="Total number of pouches inside one tin (commonly 15, 18, or 20). Leave blank for TBC."
                  />
                  <input
                    type="number"
                    min="0"
                    max="200"
                    step="1"
                    value={editingPouch.pouchCount ?? ''}
                    onChange={(e) =>
                      setEditingPouch({
                        ...editingPouch,
                        pouchCount: e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                    placeholder="e.g. 20 (blank = TBC)"
                    className="mt-1.5 w-full rounded-lg border border-[#3B2A20]/18 bg-[#EFEAE0] px-3 py-2 font-mono text-sm placeholder:text-[#5E564D]/60"
                  />
                </div>
                <div>
                  <FieldLabel
                    text="Tin price (£ GBP)"
                    hint="Standard UK single-tin retail price without the £ sign. Leave blank for TBC."
                  />
                  <input
                    type="number"
                    min="0"
                    max="500"
                    step="0.01"
                    value={editingPouch.tinPrice ?? ''}
                    onChange={(e) =>
                      setEditingPouch({
                        ...editingPouch,
                        tinPrice: e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                    placeholder="e.g. 5.99 (blank = TBC)"
                    className="mt-1.5 w-full rounded-lg border border-[#3B2A20]/18 bg-[#EFEAE0] px-3 py-2 font-mono text-sm placeholder:text-[#5E564D]/60"
                  />
                </div>
                <div>
                  <FieldLabel
                    text="Verified date"
                    hint="The date you last checked the physical tin label or live UK retail price."
                  />
                  <input
                    type="date"
                    value={editingPouch.verifiedAt}
                    onChange={(e) => setEditingPouch({...editingPouch, verifiedAt: e.target.value})}
                    className="mt-1.5 w-full rounded-lg border border-[#3B2A20]/18 bg-[#EFEAE0] px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>

              <div>
                <FieldLabel
                  text="Ingredients (comma-separated)"
                  hint="Copy items separated by commas straight from the tin label. Stick to exact ingredient names—no health claims."
                />
                <input
                  type="text"
                  value={ingredientsText}
                  onChange={(e) => setIngredientsText(e.target.value)}
                  placeholder="e.g. Caffeine, Plant fibre filler, Sweeteners, Flavourings"
                  className="mt-1.5 w-full rounded-lg border border-[#3B2A20]/18 bg-[#EFEAE0] px-3 py-2 text-sm placeholder:text-[#5E564D]/60"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <FieldLabel
                    text="Price source URL"
                    hint="Direct link to the retailer page where you checked the tin price (shown on non-affiliate rows)."
                  />
                  <input
                    type="url"
                    value={editingPouch.priceSourceUrl}
                    onChange={(e) =>
                      setEditingPouch({...editingPouch, priceSourceUrl: e.target.value})
                    }
                    placeholder="https://retailer.co.uk/product"
                    className="mt-1.5 w-full rounded-lg border border-[#3B2A20]/18 bg-[#EFEAE0] px-3 py-2 text-sm placeholder:text-[#5E564D]/60"
                  />
                </div>
                <div>
                  <FieldLabel
                    text="Affiliate URL"
                    hint="Only paste an approved partner tracking link. Tick 'Affiliate link' below so Chaso displays the required Ad badge."
                  />
                  <input
                    type="url"
                    value={editingPouch.affiliateUrl ?? ''}
                    onChange={(e) =>
                      setEditingPouch({...editingPouch, affiliateUrl: e.target.value})
                    }
                    placeholder="https://partner.example/ref/chaso"
                    className="mt-1.5 w-full rounded-lg border border-[#3B2A20]/18 bg-[#EFEAE0] px-3 py-2 text-sm placeholder:text-[#5E564D]/60"
                  />
                </div>
              </div>

              <ImageUploadField
                label="Thumbnail image"
                hint="Upload a tin photo (.png, .jpg, or .webp). Transparent PNGs keep their transparency."
                value={editingPouch.imageUrl ?? ''}
                onChange={(nextValue) =>
                  setEditingPouch((prev) => (prev ? {...prev, imageUrl: nextValue} : prev))
                }
                maxChars={MAX_THUMBNAIL_DATA_URL_CHARS}
                maxSides={[240, 192, 160]}
                previewClassName="h-14 w-14"
                urlPlaceholder="/images/pouches/tin.png or https://..."
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <FieldLabel
                    text="Linked Review / Guide"
                    hint="Optional. Links this comparison table row directly to a published post in Reviews & Guides ('Read review →')."
                  />
                  <select
                    value={editingPouch.linkedReviewSlug ?? ''}
                    onChange={(e) =>
                      setEditingPouch({...editingPouch, linkedReviewSlug: e.target.value})
                    }
                    className="mt-1.5 w-full rounded-lg border border-[#3B2A20]/18 bg-[#EFEAE0] px-3 py-2 text-sm"
                  >
                    <option value="">None</option>
                    {reviews.map((r) => (
                      <option key={r.id} value={r.slug}>
                        {r.title} ({r.category})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <FieldLabel
                    text="Ownership / Testing"
                    hint="Declare honestly whether Chaso personally owned and inspected the tin or researched specs from the label/retailer."
                  />
                  <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      aria-pressed={editingPouch.firstHandTested}
                      onClick={() => setEditingPouch({...editingPouch, firstHandTested: true})}
                      className={`min-h-[38px] rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors ${
                        editingPouch.firstHandTested
                          ? 'border-[#3B2A20] bg-[#3B2A20] text-[#EFEAE0]'
                          : 'border-[#3B2A20]/18 bg-[#EFEAE0] text-[#3B2A20] hover:bg-[#E5DFD3]'
                      }`}
                    >
                      Personally owned &amp; tested
                    </button>
                    <button
                      type="button"
                      aria-pressed={!editingPouch.firstHandTested}
                      onClick={() => setEditingPouch({...editingPouch, firstHandTested: false})}
                      className={`min-h-[38px] rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors ${
                        !editingPouch.firstHandTested
                          ? 'border-[#3B2A20] bg-[#3B2A20] text-[#EFEAE0]'
                          : 'border-[#3B2A20]/18 bg-[#EFEAE0] text-[#3B2A20] hover:bg-[#E5DFD3]'
                      }`}
                    >
                      Specs researched from label
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <FieldLabel
                  text="Factual tasting notes (1–5 bullets, one per line)"
                  hint="Describe flavour, sweetness, pouch texture, pouch size, or tin fit only. Avoid words like 'focus', 'clean energy', or 'gentler on teeth'."
                />
                <textarea
                  rows={4}
                  value={tastingNotesText}
                  onChange={(e) => setTastingNotesText(e.target.value)}
                  placeholder={'Sweet cola aroma with mild citrus spice.\nSlim, dry pouch sits flat under the lip.\nPocket-sized round tin with a firm snap lid.'}
                  className="mt-1.5 w-full rounded-lg border border-[#3B2A20]/18 bg-[#EFEAE0] px-3 py-2 text-sm placeholder:text-[#5E564D]/60"
                />
              </div>

              <div>
                <FieldLabel
                  text="Manufacturer warnings"
                  hint="Copy any warnings printed on the tin. Keep 'Contains caffeine. Not recommended for children or pregnant women.'"
                />
                <textarea
                  rows={2}
                  value={editingPouch.manufacturerWarnings}
                  onChange={(e) =>
                    setEditingPouch({...editingPouch, manufacturerWarnings: e.target.value})
                  }
                  placeholder="Contains caffeine. Not recommended for children or pregnant women. Adults 18+ only."
                  className="mt-1.5 w-full rounded-lg border border-[#3B2A20]/18 bg-[#EFEAE0] px-3 py-2 text-sm placeholder:text-[#5E564D]/60"
                />
              </div>

              <div className="flex flex-wrap gap-6 text-sm text-[#3B2A20]">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={editingPouch.sugarFree}
                    onChange={(e) =>
                      setEditingPouch({...editingPouch, sugarFree: e.target.checked})
                    }
                    className="h-4 w-4 accent-[#3B2A20]"
                  />
                  <span>Sugar-free</span>
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={editingPouch.isAffiliate}
                    onChange={(e) =>
                      setEditingPouch({...editingPouch, isAffiliate: e.target.checked})
                    }
                    className="h-4 w-4 accent-[#3B2A20]"
                  />
                  <span>Affiliate link (&ldquo;Ad&rdquo; badge)</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-[#3B2A20]/10 pt-4">
                <button
                  type="button"
                  onClick={() => setEditingPouch(null)}
                  className="min-h-[40px] rounded-lg border border-[#3B2A20]/18 px-4 py-2 text-xs font-medium text-[#3B2A20] hover:bg-[#E5DFD3]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[40px] rounded-lg bg-[#3B2A20] px-5 py-2 text-xs font-medium text-[#EFEAE0] hover:bg-[#4F392C] disabled:opacity-50"
                >
                  {busy ? 'Publishing…' : 'Publish pouch live'}
                </button>
              </div>
            </form>
          )}

          <div className="divide-y divide-[#3B2A20]/10 overflow-hidden rounded-2xl border border-[#3B2A20]/10 bg-[#F6F3EC]">
            {pouches.map((entry) => (
              <div
                key={entry.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#3B2A20]">
                    {entry.brand} · {entry.name}{' '}
                    {entry.manufacturer ? (
                      <span className="font-normal text-[#5E564D]">({entry.manufacturer})</span>
                    ) : null}
                  </p>
                  <p className="mt-0.5 text-xs text-[#5E564D]">
                    {entry.caffeineMg !== null ? `${entry.caffeineMg}mg` : 'mg TBC'} ·{' '}
                    {entry.pouchCount !== null ? `${entry.pouchCount} pouches` : 'count TBC'} ·{' '}
                    {formatGbp(entry.tinPrice)} ·{' '}
                    {entry.firstHandTested ? 'Personally tested' : 'Specs from label'} ·{' '}
                    {entry.isAffiliate ? 'Affiliate (Ad)' : 'Independent · No commission'}
                    {entry.linkedReviewSlug ? ` · Linked: /reviews/${entry.linkedReviewSlug}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleOpenPouchForm(entry)}
                    className="rounded-lg border border-[#3B2A20]/18 bg-[#EFEAE0] px-3 py-1.5 text-xs font-medium text-[#3B2A20] hover:bg-[#E5DFD3]"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRemovePouch(entry)}
                    aria-label={`Delete ${entry.brand} ${entry.name}`}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#3B2A20]/15 text-[#7A3520] hover:bg-[#F6E8E4] disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: REVIEWS & GUIDES */}
      {activeTab === 'reviews' && (
        <div className="mt-6 space-y-6">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-lg font-semibold text-[#3B2A20]">Manage Reviews &amp; Guides</h2>
            <button
              type="button"
              onClick={() => handleOpenReviewForm()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#3B2A20] px-4 py-2 text-xs font-medium text-[#EFEAE0] hover:bg-[#4F392C]"
            >
              <Plus className="h-4 w-4" strokeWidth={1.5} />
              <span>New post</span>
            </button>
          </div>

          {editingReview && (
            <form
              onSubmit={handleSubmitReview}
              className="space-y-5 rounded-2xl border border-[#3B2A20]/15 bg-[#F6F3EC] p-6"
            >
              <h3 className="border-b border-[#3B2A20]/10 pb-3 text-base font-semibold text-[#3B2A20]">
                {reviews.some((r) => r.id === editingReview.id) ? 'Edit article' : 'New article'}
              </h3>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <FieldLabel
                    text="Title"
                    required
                    hint="Short, factual headline in sentence case. Keep it descriptive rather than promotional (avoid hype words)."
                  />
                  <input
                    type="text"
                    required
                    value={editingReview.title}
                    onChange={(e) => setEditingReview({...editingReview, title: e.target.value})}
                    placeholder="e.g. it's Cola — first-hand tin & pouch review"
                    className="mt-1.5 w-full rounded-lg border border-[#3B2A20]/18 bg-[#EFEAE0] px-3 py-2 text-sm placeholder:text-[#5E564D]/60"
                  />
                </div>
                <div>
                  <FieldLabel
                    text="Category"
                    hint="Choose 'First-hand review' for a tin you tested, 'Guide' for plain explainers, or 'Comparison' for side-by-side notes."
                  />
                  <select
                    value={editingReview.category}
                    onChange={(e) =>
                      setEditingReview({
                        ...editingReview,
                        category: e.target.value as ReviewCategory,
                      })
                    }
                    className="mt-1.5 w-full rounded-lg border border-[#3B2A20]/18 bg-[#EFEAE0] px-3 py-2 text-sm"
                  >
                    <option value="First-hand review">First-hand review</option>
                    <option value="Guide">Guide</option>
                    <option value="Comparison">Comparison</option>
                  </select>
                </div>
                <div>
                  <FieldLabel
                    text="Primary Pouch Reviewed"
                    hint="Pulls the quick-specs box (mg, pouch count, tin price, cost per 100mg, ingredients, verified date) automatically from the pouch record."
                  />
                  <select
                    value={editingReview.linkedPouchId ?? ''}
                    onChange={(e) => {
                      const nextPrimary = e.target.value;
                      setEditingReview({
                        ...editingReview,
                        linkedPouchId: nextPrimary,
                        comparablePouchIds: (editingReview.comparablePouchIds ?? []).filter(
                          (id) => id !== nextPrimary,
                        ),
                      });
                    }}
                    className="mt-1.5 w-full rounded-lg border border-[#3B2A20]/18 bg-[#EFEAE0] px-3 py-2 text-sm"
                  >
                    <option value="">None</option>
                    {pouches.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.brand} — {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <FieldLabel
                    text="Comparable Alternatives (up to 2 pouches)"
                    hint="Shown in the 'Compare alternatives' strip at the bottom of the review. Affiliate rows are automatically labelled Ad."
                  />
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {pouches
                      .filter((p) => p.id !== editingReview.linkedPouchId)
                      .map((p) => {
                        const selectedIds = editingReview.comparablePouchIds ?? [];
                        const isSelected = selectedIds.includes(p.id);
                        const atLimit = !isSelected && selectedIds.length >= 2;
                        return (
                          <label
                            key={p.id}
                            className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                              isSelected
                                ? 'border-[#3B2A20] bg-[#3B2A20] text-[#EFEAE0]'
                                : atLimit
                                  ? 'cursor-not-allowed border-[#3B2A20]/10 bg-[#E5DFD3]/50 text-[#5E564D]/60'
                                  : 'border-[#3B2A20]/18 bg-[#EFEAE0] text-[#3B2A20] hover:bg-[#E5DFD3]'
                            }`}
                          >
                            <input
                              type="checkbox"
                              className="sr-only"
                              disabled={atLimit}
                              checked={isSelected}
                              onChange={() => {
                                const current = editingReview.comparablePouchIds ?? [];
                                const next = isSelected
                                  ? current.filter((id) => id !== p.id)
                                  : current.length < 2
                                    ? [...current, p.id]
                                    : current;
                                setEditingReview({...editingReview, comparablePouchIds: next});
                              }}
                            />
                            <span>
                              {p.brand} · {p.name}
                              {p.isAffiliate ? ' (Ad)' : ''}
                            </span>
                          </label>
                        );
                      })}
                    {pouches.filter((p) => p.id !== editingReview.linkedPouchId).length === 0 && (
                      <span className="text-xs text-[#5E564D]">Add more pouches to link alternatives.</span>
                    )}
                  </div>
                </div>
                <div>
                  <FieldLabel
                    text="Published date"
                    hint="Original publication date shown at the top of the article."
                  />
                  <input
                    type="date"
                    value={editingReview.publishedAt}
                    onChange={(e) =>
                      setEditingReview({...editingReview, publishedAt: e.target.value})
                    }
                    className="mt-1.5 w-full rounded-lg border border-[#3B2A20]/18 bg-[#EFEAE0] px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <FieldLabel
                    text="Last verified date"
                    hint="Date you last checked the label specs, warnings, and price against the tin or manufacturer page."
                  />
                  <input
                    type="date"
                    value={editingReview.verifiedAt}
                    onChange={(e) =>
                      setEditingReview({...editingReview, verifiedAt: e.target.value})
                    }
                    className="mt-1.5 w-full rounded-lg border border-[#3B2A20]/18 bg-[#EFEAE0] px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>

              <div>
                <FieldLabel
                  text="Short summary"
                  hint="One or two plain sentences shown on the Reviews & Guides card before a reader clicks in."
                />
                <textarea
                  rows={2}
                  value={editingReview.summary}
                  onChange={(e) => setEditingReview({...editingReview, summary: e.target.value})}
                  placeholder="e.g. Initial aroma, pouch fit, and tin build notes from an independently bought tin. Specs marked TBC until verified from the label."
                  className="mt-1.5 w-full rounded-lg border border-[#3B2A20]/18 bg-[#EFEAE0] px-3 py-2 text-sm placeholder:text-[#5E564D]/60"
                />
              </div>

              <div>
                <FieldLabel
                  text="Article body"
                  hint="Supports simple formatting: start a line with ## for a heading, - for a bullet, or wrap words in **double asterisks** for bold."
                />
                <textarea
                  rows={7}
                  value={editingReview.body}
                  onChange={(e) => setEditingReview({...editingReview, body: e.target.value})}
                  placeholder={'## First impressions\nPlain notes on tin build, seal, and aroma when opened.\n\n## Pouch texture & flavour\n- Dry slim format that sits flat under the lip.\n- Mild cola flavour with **low sweetness**.\n\n## Label details\nList only specs printed on the tin or confirmed by the manufacturer.'}
                  className="mt-1.5 w-full rounded-lg border border-[#3B2A20]/18 bg-[#EFEAE0] px-3 py-2 font-mono text-xs leading-relaxed placeholder:text-[#5E564D]/60"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <ImageUploadField
                  label="Cover image"
                  hint="Upload a cover image (.png, .jpg, or .webp) — transparency is preserved for PNGs — or paste a hosted URL."
                  value={editingReview.coverImageUrl ?? ''}
                  onChange={(nextValue) =>
                    setEditingReview((prev) =>
                      prev ? {...prev, coverImageUrl: nextValue} : prev,
                    )
                  }
                  maxChars={MAX_COVER_DATA_URL_CHARS}
                  maxSides={[800, 640, 480]}
                  previewClassName="h-16 w-24"
                  urlPlaceholder="/images/reviews/its-cola-cover.webp"
                />
                <div>
                  <FieldLabel
                    text="Video review URL"
                    hint="Optional. Paste a YouTube, Vimeo, TikTok, or direct .mp4/.webm link to embed a video player at the top of the review."
                  />
                  <input
                    type="url"
                    value={editingReview.videoUrl ?? ''}
                    onChange={(e) => setEditingReview({...editingReview, videoUrl: e.target.value})}
                    placeholder="https://www.youtube.com/watch?v=..."
                    className="mt-1.5 w-full rounded-lg border border-[#3B2A20]/18 bg-[#EFEAE0] px-3 py-2 text-sm placeholder:text-[#5E564D]/60"
                  />
                  {editingReview.videoUrl && (
                    <p className="mt-1 text-xs text-[#5E564D]">
                      {videoPreview
                        ? `Recognised embed: ${videoPreview.provider}`
                        : 'Link not recognised as a supported YouTube, Vimeo, TikTok, or .mp4/.webm URL.'}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <FieldLabel
                  text="Gallery image URLs (one per line)"
                  hint="Optional extra photos (tin back label, pouch close-up, size reference). Use https:// links or /images/... paths, one per line."
                />
                <textarea
                  rows={2}
                  value={galleryUrlsText}
                  onChange={(e) => setGalleryUrlsText(e.target.value)}
                  placeholder={'/images/reviews/its-cola-label.webp\n/images/reviews/its-cola-pouch.webp'}
                  className="mt-1.5 w-full rounded-lg border border-[#3B2A20]/18 bg-[#EFEAE0] px-3 py-2 font-mono text-xs placeholder:text-[#5E564D]/60"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <FieldLabel
                    text="What we tested (first-hand)"
                    hint="Observations strictly from your own tin — flavour, texture, pouch size, tin lid. Keep separate from manufacturer claims."
                  />
                  <textarea
                    rows={3}
                    value={editingReview.firstHandNotes}
                    onChange={(e) =>
                      setEditingReview({...editingReview, firstHandNotes: e.target.value})
                    }
                    placeholder="e.g. Tin purchased independently. Checked lid seal, pouch dimensions, moisture level, and cola aroma upon opening."
                    className="mt-1.5 w-full rounded-lg border border-[#3B2A20]/18 bg-[#EFEAE0] px-3 py-2 text-sm placeholder:text-[#5E564D]/60"
                  />
                </div>
                <div>
                  <FieldLabel
                    text="Manufacturer specifications summary"
                    hint="Factual specs printed on the label or manufacturer website (mg per pouch, pouch count, manufacturer name, warnings)."
                  />
                  <textarea
                    rows={3}
                    value={editingReview.manufacturerSpecsSummary}
                    onChange={(e) =>
                      setEditingReview({
                        ...editingReview,
                        manufacturerSpecsSummary: e.target.value,
                      })
                    }
                    placeholder="e.g. Manufactured by Tough Code Ltd. Caffeine mg per pouch, pouch count, and full ingredient list to be confirmed from the printed tin label."
                    className="mt-1.5 w-full rounded-lg border border-[#3B2A20]/18 bg-[#EFEAE0] px-3 py-2 text-sm placeholder:text-[#5E564D]/60"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-end">
                <div>
                  <FieldLabel
                    text="Source link URL"
                    hint="Direct link to the official product page, retailer listing, or label reference you used to verify specifications."
                  />
                  <input
                    type="url"
                    value={editingReview.sourceUrl ?? ''}
                    onChange={(e) =>
                      setEditingReview({...editingReview, sourceUrl: e.target.value})
                    }
                    placeholder="https://manufacturer.co.uk/product"
                    className="mt-1.5 w-full rounded-lg border border-[#3B2A20]/18 bg-[#EFEAE0] px-3 py-2 text-sm placeholder:text-[#5E564D]/60"
                  />
                </div>
                <div className="flex flex-col gap-3">
                  <label className="inline-flex min-h-[28px] items-center gap-2 text-sm text-[#3B2A20]">
                    <input
                      type="checkbox"
                      checked={Boolean(editingReview.isPinned)}
                      onChange={(e) =>
                        setEditingReview({
                          ...editingReview,
                          isPinned: e.target.checked,
                        })
                      }
                      className="h-4 w-4 accent-[#3B2A20]"
                    />
                    <span>Pinned / Featured (keep above regular reviews)</span>
                  </label>
                  <label className="inline-flex min-h-[28px] items-center gap-2 text-sm text-[#3B2A20]">
                    <input
                      type="checkbox"
                      checked={editingReview.containsAffiliateLinks}
                      onChange={(e) =>
                        setEditingReview({
                          ...editingReview,
                          containsAffiliateLinks: e.target.checked,
                        })
                      }
                      className="h-4 w-4 accent-[#3B2A20]"
                    />
                    <span>Contains affiliate links (show upfront &ldquo;Ad&rdquo; label)</span>
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-[#3B2A20]/10 pt-4">
                <button
                  type="button"
                  onClick={() => setEditingReview(null)}
                  className="min-h-[40px] rounded-lg border border-[#3B2A20]/18 px-4 py-2 text-xs font-medium text-[#3B2A20] hover:bg-[#E5DFD3]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[40px] rounded-lg bg-[#3B2A20] px-5 py-2 text-xs font-medium text-[#EFEAE0] hover:bg-[#4F392C] disabled:opacity-50"
                >
                  {busy ? 'Publishing…' : 'Publish article live'}
                </button>
              </div>
            </form>
          )}

          <div className="divide-y divide-[#3B2A20]/10 overflow-hidden rounded-2xl border border-[#3B2A20]/10 bg-[#F6F3EC]">
            {[...reviews]
              .sort((a, b) => {
                if (Boolean(a.isPinned) !== Boolean(b.isPinned)) return a.isPinned ? -1 : 1;
                return (b.publishedAt || '').localeCompare(a.publishedAt || '');
              })
              .map((article) => (
              <div
                key={article.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-[#3B2A20]">{article.title}</p>
                    {article.isPinned && (
                      <span className="inline-flex items-center gap-1 rounded border border-[#7A5237]/30 bg-[#E5DFD3] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#7A5237]">
                        <Pin className="h-2.5 w-2.5" strokeWidth={1.5} />
                        Pinned
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-[#5E564D]">
                    {article.category} · /reviews/{article.slug} · Published {article.publishedAt || 'Unset'} ·{' '}
                    {article.containsAffiliateLinks ? 'Ad disclosure on' : 'Independent'}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedAnalyticsSlug(article.slug);
                      setActiveTab('analytics');
                      setErrorMessage(null);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#3B2A20]/18 bg-[#EFEAE0] px-3 py-1.5 text-xs font-medium text-[#3B2A20] hover:bg-[#E5DFD3]"
                  >
                    <BarChart2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                    <span>Analytics</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenReviewForm(article)}
                    className="rounded-lg border border-[#3B2A20]/18 bg-[#EFEAE0] px-3 py-1.5 text-xs font-medium text-[#3B2A20] hover:bg-[#E5DFD3]"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRemoveReview(article)}
                    aria-label={`Delete ${article.title}`}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#3B2A20]/15 text-[#7A3520] hover:bg-[#F6E8E4] disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: SITE MEDIA */}
      {activeTab === 'media' && (
        <form
          onSubmit={handleSaveMediaForm}
          className="mt-6 space-y-5 rounded-2xl border border-[#3B2A20]/10 bg-[#F6F3EC] p-6"
        >
          <p className="text-xs leading-relaxed text-[#5E564D]">
            Upload <code className="font-mono">.png</code>, <code className="font-mono">.jpg</code>, or <code className="font-mono">.webp</code> assets directly (PNG transparency is preserved) or paste a hosted <code className="font-mono">https://</code> / <code className="font-mono">/images/...</code> URL.
          </p>

          <ImageUploadField
            label="Logo image"
            hint="Square PNG or WebP used in the top navigation bar and footer. Transparency is preserved."
            value={logoUrl}
            onChange={setLogoUrl}
            maxChars={MAX_SITE_MEDIA_DATA_URL_CHARS}
            maxSides={[320, 240]}
            previewClassName="h-16 w-16"
            urlPlaceholder="/assets/aistudio/image3__1__3ab1d05a.png"
          />

          <ImageUploadField
            label="Hero visual"
            hint="Landscape 4:3 or 16:9 tin/desk photograph or transparent PNG. Leave empty to keep the Chaso reference tin graphic."
            value={heroUrl}
            onChange={setHeroUrl}
            maxChars={MAX_SITE_MEDIA_DATA_URL_CHARS}
            maxSides={[900, 720, 560]}
            previewClassName="h-16 w-24"
            urlPlaceholder="Leave blank to show the Chaso reference tin visual"
          />

          <ImageUploadField
            label="Methodology panel image"
            hint="Optional photo replacing the cost-per-100mg bar chart in the 'How Chaso compares pouches' section."
            value={bannerUrl}
            onChange={setBannerUrl}
            maxChars={MAX_SITE_MEDIA_DATA_URL_CHARS}
            maxSides={[900, 720, 560]}
            previewClassName="h-16 w-24"
            urlPlaceholder="Leave blank to show the cost-per-100mg comparison chart"
          />

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#3B2A20]/10 pt-4">
            <button
              type="button"
              onClick={() => {
                setLogoUrl('/assets/aistudio/image3__1__3ab1d05a.png');
                setHeroUrl('');
                setBannerUrl('');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5E564D] underline underline-offset-4 hover:text-[#3B2A20]"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Reset fields to defaults</span>
            </button>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[40px] rounded-lg bg-[#3B2A20] px-5 py-2 text-xs font-medium text-[#EFEAE0] hover:bg-[#4F392C] disabled:opacity-50"
            >
              {busy ? 'Saving…' : 'Publish media live'}
            </button>
          </div>
        </form>
      )}

      {/* TAB 4: IMPORT / EXPORT */}
      {activeTab === 'backup' && (
        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="rounded-2xl border border-[#3B2A20]/10 bg-[#F6F3EC] p-6">
            <h2 className="text-base font-semibold text-[#3B2A20]">Export data.json</h2>
            <p className="mt-2 text-xs leading-relaxed text-[#5E564D]">
              Download all {pouches.length} pouches and {reviews.length} reviews as a backup JSON file anytime.
            </p>
            <button
              type="button"
              onClick={() => {
                downloadDataJson({
                  version: 1,
                  exportedAt: new Date().toISOString(),
                  pouches,
                  reviews,
                });
                setStatusMessage('Downloaded data.json.');
              }}
              className="mt-5 inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#3B2A20] px-4 py-2 text-xs font-medium text-[#EFEAE0] hover:bg-[#4F392C]"
            >
              <Download className="h-4 w-4" strokeWidth={1.5} />
              <span>Export data.json</span>
            </button>
          </div>

          <div className="rounded-2xl border border-[#3B2A20]/10 bg-[#F6F3EC] p-6">
            <h2 className="text-base font-semibold text-[#3B2A20]">Import data.json to Firestore</h2>
            <p className="mt-2 text-xs leading-relaxed text-[#5E564D]">
              Upload a Chaso <code className="font-mono">data.json</code> file to validate and publish its entries straight into your live Firestore database.
            </p>
            <label className="mt-5 inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-lg border border-[#3B2A20]/20 bg-[#EFEAE0] px-4 py-2 text-xs font-medium text-[#3B2A20] hover:bg-[#E5DFD3]">
              <Upload className="h-4 w-4" strokeWidth={1.5} />
              <span>Choose data.json</span>
              <input
                type="file"
                accept="application/json,.json"
                className="sr-only"
                onChange={handleImportJsonFile}
              />
            </label>
          </div>
        </div>
      )}
    </section>
  );
}
