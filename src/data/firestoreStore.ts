/**
 * Live Firestore persistence layer for Chaso (chaso.site).
 *
 * Uses bounded one-time getDocs/getDoc queries for public visitors so reads
 * stay fast and quota-efficient. Admin writes require verified Google Sign-In
 * matching firestore.rules and validate field lengths against firebase-blueprint.json.
 */

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  writeBatch,
} from 'firebase/firestore';
import {SiteAssetMap} from '../config/assets';
import {auth, db, handleFirestoreError, OperationType} from '../lib/firebase';
import {sanitizeExternalUrl, sanitizeImageSrc} from '../utils/safeUrl';
import {DEFAULT_WARNINGS, PouchEntry, SEED_POUCHES} from './pouches';
import {ReviewArticle, ReviewCategory, SEED_REVIEWS} from './reviews';

const VALID_CATEGORIES: ReviewCategory[] = ['First-hand review', 'Guide', 'Comparison'];

function clip(val: string, max: number): string {
  return val.trim().slice(0, max);
}

const SAFE_RASTER_DATA_RE = /^data:image\/(webp|jpeg|jpg|png);base64,[A-Za-z0-9+/=]+$/i;

function normalizeBoundedImageForFirestore(raw: string | undefined, maxDataChars: number): string {
  const safe = sanitizeImageSrc(raw);
  if (!safe) return '';
  if (safe.startsWith('data:')) {
    return safe.length <= maxDataChars && SAFE_RASTER_DATA_RE.test(safe) ? safe : '';
  }
  return safe.length <= 2000 ? safe : '';
}

function normalizeImageForFirestore(raw?: string): string {
  // Gallery images remain hosted URLs or /images paths so multi-photo articles stay lightweight.
  return normalizeBoundedImageForFirestore(raw, 0);
}

function normalizePouchThumbnailForFirestore(raw?: string): string {
  return normalizeBoundedImageForFirestore(raw, 120000);
}

function normalizeCoverImageForFirestore(raw?: string): string {
  return normalizeBoundedImageForFirestore(raw, 300000);
}

function normalizeSiteMediaForFirestore(raw?: string): string {
  return normalizeBoundedImageForFirestore(raw, 280000);
}

function normalizeStringList(list: string[], maxItems: number, maxLen = 240): string[] {
  return list
    .map((s) => s.trim().slice(0, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

export async function fetchAllPouches(): Promise<PouchEntry[]> {
  const path = 'pouches';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        brand: typeof d.brand === 'string' ? d.brand : '',
        name: typeof d.name === 'string' ? d.name : '',
        manufacturer: typeof d.manufacturer === 'string' ? d.manufacturer : '',
        flavour: typeof d.flavour === 'string' ? d.flavour : '',
        caffeineMg: typeof d.caffeineMg === 'number' ? d.caffeineMg : null,
        pouchCount: typeof d.pouchCount === 'number' ? d.pouchCount : null,
        tinPrice: typeof d.tinPrice === 'number' ? d.tinPrice : null,
        sugarFree: typeof d.sugarFree === 'boolean' ? d.sugarFree : true,
        ingredients: Array.isArray(d.ingredients) ? d.ingredients : [],
        manufacturerWarnings:
          typeof d.manufacturerWarnings === 'string' ? d.manufacturerWarnings : DEFAULT_WARNINGS,
        verifiedAt: typeof d.verifiedAt === 'string' ? d.verifiedAt : '',
        priceSourceUrl: typeof d.priceSourceUrl === 'string' ? d.priceSourceUrl : '',
        isAffiliate: Boolean(d.isAffiliate),
        affiliateUrl: typeof d.affiliateUrl === 'string' ? d.affiliateUrl : '',
        firstHandTested: Boolean(d.firstHandTested),
        tastingNotes: Array.isArray(d.tastingNotes) ? d.tastingNotes : [],
        imageUrl: typeof d.imageUrl === 'string' ? d.imageUrl : '',
        linkedReviewSlug: typeof d.linkedReviewSlug === 'string' ? d.linkedReviewSlug : '',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllReviews(): Promise<ReviewArticle[]> {
  const path = 'reviews';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      const cat: ReviewCategory = VALID_CATEGORIES.includes(d.category as ReviewCategory)
        ? (d.category as ReviewCategory)
        : 'First-hand review';
      return {
        id: docSnap.id,
        slug: typeof d.slug === 'string' ? d.slug : docSnap.id,
        title: typeof d.title === 'string' ? d.title : '',
        category: cat,
        summary: typeof d.summary === 'string' ? d.summary : '',
        body: typeof d.body === 'string' ? d.body : '',
        coverImageUrl: typeof d.coverImageUrl === 'string' ? d.coverImageUrl : '',
        galleryImages: Array.isArray(d.galleryImages) ? d.galleryImages : [],
        videoUrl: typeof d.videoUrl === 'string' ? d.videoUrl : '',
        linkedPouchId: typeof d.linkedPouchId === 'string' ? d.linkedPouchId : '',
        comparablePouchIds: Array.isArray(d.comparablePouchIds)
          ? d.comparablePouchIds.filter((x): x is string => typeof x === 'string').slice(0, 2)
          : [],
        isPinned: Boolean(d.isPinned),
        firstHandNotes: typeof d.firstHandNotes === 'string' ? d.firstHandNotes : '',
        manufacturerSpecsSummary:
          typeof d.manufacturerSpecsSummary === 'string' ? d.manufacturerSpecsSummary : '',
        publishedAt: typeof d.publishedAt === 'string' ? d.publishedAt : '',
        verifiedAt: typeof d.verifiedAt === 'string' ? d.verifiedAt : '',
        sourceUrl: typeof d.sourceUrl === 'string' ? d.sourceUrl : '',
        containsAffiliateLinks: Boolean(d.containsAffiliateLinks),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchSiteMedia(): Promise<Partial<Pick<SiteAssetMap, 'logo' | 'heroVisual' | 'editorialBanner'>> | null> {
  const path = 'siteConfig/media';
  try {
    const snap = await getDoc(doc(db, 'siteConfig', 'media'));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      logo: typeof d.logo === 'string' ? d.logo : '',
      heroVisual: typeof d.heroVisual === 'string' ? d.heroVisual : '',
      editorialBanner: typeof d.editorialBanner === 'string' ? d.editorialBanner : '',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function checkIsAdminUid(uid: string): Promise<boolean> {
  const path = `admins/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

function buildPouchPayload(entry: PouchEntry, uid: string, createdAt: Timestamp | ReturnType<typeof serverTimestamp>) {
  const clampNum = (val: number | null, max: number): number | null => {
    if (val === null || !Number.isFinite(val) || val < 0) return null;
    return Math.min(val, max);
  };
  return {
    brand: clip(entry.brand, 80),
    name: clip(entry.name, 100),
    manufacturer: clip(entry.manufacturer || '', 100),
    flavour: clip(entry.flavour || entry.name, 80),
    caffeineMg: clampNum(entry.caffeineMg, 500),
    pouchCount: clampNum(entry.pouchCount, 200),
    tinPrice: clampNum(entry.tinPrice, 500),
    sugarFree: Boolean(entry.sugarFree),
    ingredients: normalizeStringList(entry.ingredients, 25),
    manufacturerWarnings: clip(entry.manufacturerWarnings || DEFAULT_WARNINGS, 600),
    verifiedAt: clip(entry.verifiedAt || '', 32),
    priceSourceUrl: clip(sanitizeExternalUrl(entry.priceSourceUrl) ?? '', 500),
    isAffiliate: Boolean(entry.isAffiliate),
    affiliateUrl: clip(sanitizeExternalUrl(entry.affiliateUrl) ?? '', 500),
    firstHandTested: Boolean(entry.firstHandTested),
    tastingNotes: normalizeStringList(entry.tastingNotes, 5),
    imageUrl: normalizePouchThumbnailForFirestore(entry.imageUrl),
    linkedReviewSlug: clip(entry.linkedReviewSlug || '', 100),
    createdAt,
    updatedAt: serverTimestamp(),
    updatedBy: uid,
  };
}

function buildReviewPayload(article: ReviewArticle, uid: string, createdAt: Timestamp | ReturnType<typeof serverTimestamp>) {
  const safeGallery = article.galleryImages
    .map((u) => normalizeImageForFirestore(u))
    .filter(Boolean)
    .slice(0, 10);

  return {
    slug: clip(article.slug.replace(/[^a-zA-Z0-9-]/g, '-'), 100),
    title: clip(article.title, 180),
    category: VALID_CATEGORIES.includes(article.category) ? article.category : 'First-hand review',
    summary: clip(article.summary || '', 600),
    body: article.body.slice(0, 30000),
    coverImageUrl: normalizeCoverImageForFirestore(article.coverImageUrl),
    galleryImages: safeGallery,
    videoUrl: clip(sanitizeExternalUrl(article.videoUrl) ?? '', 500),
    linkedPouchId: clip(article.linkedPouchId || '', 128),
    comparablePouchIds: normalizeStringList(article.comparablePouchIds ?? [], 2, 128),
    isPinned: Boolean(article.isPinned),
    firstHandNotes: clip(article.firstHandNotes || '', 3000),
    manufacturerSpecsSummary: clip(article.manufacturerSpecsSummary || '', 3000),
    publishedAt: clip(article.publishedAt || '', 32),
    verifiedAt: clip(article.verifiedAt || '', 32),
    sourceUrl: clip(sanitizeExternalUrl(article.sourceUrl) ?? '', 500),
    containsAffiliateLinks: Boolean(article.containsAffiliateLinks),
    createdAt,
    updatedAt: serverTimestamp(),
    updatedBy: uid,
  };
}

export async function savePouchToFirestore(entry: PouchEntry): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('You must be signed in as admin to save changes.');
  const safeId = entry.id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  const path = `pouches/${safeId}`;
  const ref = doc(db, 'pouches', safeId);

  try {
    const existing = await getDoc(ref);
    const createdAt = existing.exists() ? (existing.data().createdAt as Timestamp) : serverTimestamp();
    await setDoc(ref, buildPouchPayload({...entry, id: safeId}, uid, createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deletePouchFromFirestore(id: string): Promise<void> {
  const path = `pouches/${id}`;
  try {
    await deleteDoc(doc(db, 'pouches', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveReviewToFirestore(article: ReviewArticle): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('You must be signed in as admin to save changes.');
  const safeId = article.id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  const path = `reviews/${safeId}`;
  const ref = doc(db, 'reviews', safeId);

  try {
    const existing = await getDoc(ref);
    const createdAt = existing.exists() ? (existing.data().createdAt as Timestamp) : serverTimestamp();
    await setDoc(ref, buildReviewPayload({...article, id: safeId}, uid, createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteReviewFromFirestore(id: string): Promise<void> {
  const path = `reviews/${id}`;
  try {
    await deleteDoc(doc(db, 'reviews', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveSiteMediaToFirestore(media: {
  logo: string;
  heroVisual: string;
  editorialBanner: string;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('You must be signed in as admin to save media URLs.');
  const path = 'siteConfig/media';
  try {
    await setDoc(doc(db, 'siteConfig', 'media'), {
      logo: normalizeSiteMediaForFirestore(media.logo),
      heroVisual: normalizeSiteMediaForFirestore(media.heroVisual),
      editorialBanner: normalizeSiteMediaForFirestore(media.editorialBanner),
      updatedAt: serverTimestamp(),
      updatedBy: uid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function seedInitialDataToFirestore(): Promise<{pouches: number; reviews: number}> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('You must be signed in as admin to seed the database.');
  const batch = writeBatch(db);

  for (const pouch of SEED_POUCHES) {
    const ref = doc(db, 'pouches', pouch.id);
    batch.set(ref, buildPouchPayload(pouch, uid, serverTimestamp()));
  }
  for (const review of SEED_REVIEWS) {
    const ref = doc(db, 'reviews', review.id);
    batch.set(ref, buildReviewPayload(review, uid, serverTimestamp()));
  }

  try {
    await batch.commit();
    return {pouches: SEED_POUCHES.length, reviews: SEED_REVIEWS.length};
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'batch_seed');
  }
}

export async function importBundleToFirestore(
  pouches: PouchEntry[],
  reviews: ReviewArticle[],
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('You must be signed in as admin to import data.');
  const batch = writeBatch(db);

  for (const pouch of pouches.slice(0, 100)) {
    const safeId = pouch.id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
    if (!safeId) continue;
    const ref = doc(db, 'pouches', safeId);
    const existing = await getDoc(ref);
    const createdAt = existing.exists() ? (existing.data().createdAt as Timestamp) : serverTimestamp();
    batch.set(ref, buildPouchPayload({...pouch, id: safeId}, uid, createdAt));
  }

  for (const review of reviews.slice(0, 100)) {
    const safeId = review.id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
    if (!safeId) continue;
    const ref = doc(db, 'reviews', safeId);
    const existing = await getDoc(ref);
    const createdAt = existing.exists() ? (existing.data().createdAt as Timestamp) : serverTimestamp();
    batch.set(ref, buildReviewPayload({...review, id: safeId}, uid, createdAt));
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'batch_import');
  }
}
