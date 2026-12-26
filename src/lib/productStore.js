// Products Store
// Admin adds products (title, short description, image, page URL); they are shown
// on the About page under "Introducing our products".
// Persistence: Supabase `products` table (source of truth) + localStorage cache.

import { supabase } from './supabaseClient';

const CACHE_KEY = 'sh_products';
export const PRODUCTS_EVENT = 'sh_products_updated';

const readCache = () => {
  try {
    const list = JSON.parse(localStorage.getItem(CACHE_KEY) || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};

const writeCache = (list) => {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(list));
  } catch (err) {
    console.warn('Failed to cache products:', err);
  }
  window.dispatchEvent(new CustomEvent(PRODUCTS_EVENT, { detail: list }));
};

const sortProducts = (list) =>
  [...list].sort(
    (a, b) => (a.sortOrder || 0) - (b.sortOrder || 0) || new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
  );

const rowToProduct = (r) => ({
  id: r.id,
  title: r.title || '',
  description: r.description || '',
  imageUrl: r.image_url || '',
  pageUrl: r.page_url || '',
  sortOrder: Number(r.sort_order) || 0,
  isPublished: r.is_published !== false,
  createdAt: r.created_at,
  updatedAt: r.updated_at || r.created_at
});

const productToRow = (p) => ({
  id: p.id,
  title: p.title,
  description: p.description || '',
  image_url: p.imageUrl || '',
  page_url: p.pageUrl || '',
  sort_order: Number(p.sortOrder) || 0,
  is_published: p.isPublished !== false,
  created_at: p.createdAt,
  updated_at: p.updatedAt
});

export const DESCRIPTION_LIMIT = 160;

// Adds https:// when the admin types a bare domain. Returns '' if it is not a valid web URL.
export const normalizeUrl = (value) => {
  const raw = (value || '').trim();
  if (!raw) return '';
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`;
  try {
    const url = new URL(withScheme);
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname.includes('.')) return '';
    return url.href;
  } catch {
    return '';
  }
};

export const validateProduct = (p) => {
  if (!p.title?.trim()) return 'Please enter the product title.';
  if (!p.description?.trim()) return 'Please enter a short description.';
  if (p.description.trim().length > DESCRIPTION_LIMIT) return `Keep the description under ${DESCRIPTION_LIMIT} characters.`;
  if (!p.imageUrl?.trim()) return 'Please add a product image.';
  if (!p.imageUrl.startsWith('data:image/') && !normalizeUrl(p.imageUrl)) return 'The image link is not a valid URL.';
  if (!normalizeUrl(p.pageUrl)) return 'Please enter a valid page URL (for example https://example.com).';
  return '';
};

export const getStoredProducts = () => readCache();

const CLOUD_ERROR = 'Could not save to the database. Please check your internet connection and try again.';
const cloudWrite = async (run) => {
  let error;
  try {
    ({ error } = await run());
  } catch (err) {
    error = err;
  }
  if (error) {
    console.warn('Supabase products write error:', error.message || error);
    throw new Error(CLOUD_ERROR);
  }
};

export const syncProductsFromCloud = async () => {
  try {
    const { data, error } = await supabase.from('products').select('*');
    if (error || !Array.isArray(data)) {
      if (error) console.warn('Supabase products fetch warning:', error.message);
      return readCache();
    }
    const list = sortProducts(data.map(rowToProduct));
    writeCache(list);
    return list;
  } catch (err) {
    console.warn('Supabase products connection error:', err);
    return readCache();
  }
};

export const saveProduct = async (product) => {
  const now = new Date().toISOString();
  const list = readCache();
  const existing = list.find((p) => p.id === product.id);
  const item = {
    ...existing,
    ...product,
    id: product.id || `PRD-${Date.now().toString(36).toUpperCase()}`,
    title: product.title.trim(),
    description: product.description.trim(),
    imageUrl: product.imageUrl.startsWith('data:image/') ? product.imageUrl : normalizeUrl(product.imageUrl),
    pageUrl: normalizeUrl(product.pageUrl),
    sortOrder: existing?.sortOrder ?? (list.length ? Math.max(...list.map((p) => p.sortOrder || 0)) + 1 : 0),
    isPublished: product.isPublished !== false,
    createdAt: existing?.createdAt || now,
    updatedAt: now
  };
  await cloudWrite(() => supabase.from('products').upsert([productToRow(item)], { onConflict: 'id' }));
  writeCache(sortProducts(existing ? list.map((p) => (p.id === item.id ? item : p)) : [...list, item]));
  return item;
};

export const deleteProduct = async (id) => {
  await cloudWrite(() => supabase.from('products').delete().eq('id', id));
  writeCache(readCache().filter((p) => p.id !== id));
};

// Swap a product with its neighbour (direction -1 = up, +1 = down).
export const moveProduct = async (id, direction) => {
  const list = sortProducts(readCache()).map((p, i) => ({ ...p, sortOrder: i }));
  const from = list.findIndex((p) => p.id === id);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= list.length) return;
  [list[from].sortOrder, list[to].sortOrder] = [to, from];
  const changed = [list[from], list[to]];
  await cloudWrite(() => supabase.from('products').upsert(changed.map(productToRow), { onConflict: 'id' }));
  writeCache(sortProducts(list));
};

// Shrinks an uploaded image so it can be stored with the product (max 900px wide, WebP/JPEG).
export const compressImageFile = (file, maxWidth = 900) =>
  new Promise((resolve, reject) => {
    if (!file?.type?.startsWith('image/')) {
      reject(new Error('Please choose an image file (PNG, JPG, WebP or SVG).'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read that image.'));
    reader.onload = () => {
      if (file.type === 'image/svg+xml') {
        resolve(reader.result);
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Could not read that image.'));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        const webp = canvas.toDataURL('image/webp', 0.82);
        resolve(webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });

// Live updates: realtime channel + refresh on focus, shared by every component that watches.
let watchers = 0;
let stopWatching = null;
export const watchProducts = () => {
  watchers += 1;
  if (watchers === 1) {
    let timer = null;
    const resync = () => {
      clearTimeout(timer);
      timer = setTimeout(syncProductsFromCloud, 300);
    };
    const channel = supabase
      .channel('products_live_updates')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, resync)
      .subscribe();
    const onVisible = () => document.visibilityState === 'visible' && resync();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', resync);
    stopWatching = () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', resync);
      supabase.removeChannel(channel);
    };
  }
  return () => {
    watchers -= 1;
    if (watchers === 0 && stopWatching) {
      stopWatching();
      stopWatching = null;
    }
  };
};
