import {useCallback, useEffect, useState} from 'react';

/**
 * Default asset configuration for Chaso (chaso.site).
 *
 * Replace these strings with paths inside `/public/images/...` (e.g.
 * `"/images/hero-desk.webp"`) before committing to GitHub, or test local
 * uploads live in the browser via the "Manage image slots" drawer in the footer.
 */
export interface SiteAssetMap {
  logo: string;
  heroVisual: string;
  editorialBanner: string;
  pouches: Record<string, string>;
}

export const DEFAULT_SITE_ASSETS: SiteAssetMap = {
  // Uses the provided Chaso brand mark by default; leave empty or swap path as needed.
  logo: '/assets/aistudio/image3__1__3ab1d05a.png',
  heroVisual: '',
  editorialBanner: '',
  pouches: {},
};

const STORAGE_KEY = 'chaso_custom_asset_slots_v1';

function readStoredAssets(): SiteAssetMap {
  if (typeof window === 'undefined') {
    return DEFAULT_SITE_ASSETS;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SITE_ASSETS;
    const parsed = JSON.parse(raw) as Partial<SiteAssetMap>;
    return {
      logo: typeof parsed.logo === 'string' ? parsed.logo : DEFAULT_SITE_ASSETS.logo,
      heroVisual: typeof parsed.heroVisual === 'string' ? parsed.heroVisual : DEFAULT_SITE_ASSETS.heroVisual,
      editorialBanner:
        typeof parsed.editorialBanner === 'string' ? parsed.editorialBanner : DEFAULT_SITE_ASSETS.editorialBanner,
      pouches: parsed.pouches && typeof parsed.pouches === 'object' ? parsed.pouches : {},
    };
  } catch {
    return DEFAULT_SITE_ASSETS;
  }
}

export function useSiteAssets() {
  const [assets, setAssets] = useState<SiteAssetMap>(() => readStoredAssets());
  const [storageWarning, setStorageWarning] = useState<string | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(assets));
      setStorageWarning(null);
    } catch {
      setStorageWarning(
        'Browser storage limit reached for large images; previews remain active for this session only.',
      );
    }
  }, [assets]);

  const setSiteSlot = useCallback((slot: 'logo' | 'heroVisual' | 'editorialBanner', dataUrl: string) => {
    setAssets((prev) => ({
      ...prev,
      [slot]: dataUrl,
    }));
  }, []);

  const setPouchSlot = useCallback((pouchId: string, dataUrl: string) => {
    setAssets((prev) => ({
      ...prev,
      pouches: {
        ...prev.pouches,
        [pouchId]: dataUrl,
      },
    }));
  }, []);

  const resetSlot = useCallback((slot: 'logo' | 'heroVisual' | 'editorialBanner') => {
    setAssets((prev) => ({
      ...prev,
      [slot]: DEFAULT_SITE_ASSETS[slot],
    }));
  }, []);

  const resetPouchSlot = useCallback((pouchId: string) => {
    setAssets((prev) => {
      const nextPouches = {...prev.pouches};
      delete nextPouches[pouchId];
      return {
        ...prev,
        pouches: nextPouches,
      };
    });
  }, []);

  const resetAllSlots = useCallback(() => {
    setAssets(DEFAULT_SITE_ASSETS);
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  }, []);

  return {
    assets,
    storageWarning,
    setSiteSlot,
    setPouchSlot,
    resetSlot,
    resetPouchSlot,
    resetAllSlots,
  };
}
