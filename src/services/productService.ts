import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { Product, ProductFilterState } from '../types';
import { activityLogService } from './activityLogService';

// Purge any legacy oversized product catalog cache keys from localStorage to prevent QuotaExceededError
export const clearLegacyProductLocalStorage = () => {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && (key.startsWith('luxe_products') || key.startsWith('luxe_catalog') || key.includes('products_v') || key.startsWith('luxe_deleted_products'))) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach(k => localStorage.removeItem(k));
  } catch (err) {
    console.warn('Error clearing legacy product localStorage keys:', err);
  }
};

// Immediately execute on module load to free up browser storage
clearLegacyProductLocalStorage();

// Legacy stubs kept for backward compatibility
export const getDeletedProductKeys = (): Set<string> => new Set();
export const saveDeletedProductKeys = (_keys: Set<string>) => {};
export const addDeletedProductKey = (..._keys: (string | undefined)[]) => {};
export const removeDeletedProductKey = (..._keys: (string | undefined)[]) => {};
export const isProductDeleted = (_p: { id?: string; slug?: string; sku?: string; name?: string }): boolean => false;

export const isCategoryMatch = (prodCat?: string, filterCat?: string): boolean => {
  if (!filterCat || filterCat === 'all') return true;
  if (!prodCat) return false;

  const p = prodCat.toLowerCase().trim();
  const f = filterCat.toLowerCase().trim();

  if (p === f) return true;

  // Normalize Cuadros variations (Cuadros, Cuadros & Espejos, Cuadros y Espejos)
  const isCuadrosFilter = f === 'cuadros' || f.includes('cuadro');
  const isCuadrosProd = p === 'cuadros' || p.includes('cuadro');

  if (isCuadrosFilter && isCuadrosProd) return true;

  // Normalize Espejos variations
  const isEspejosFilter = f === 'espejos' || f.includes('espejo');
  const isEspejosProd = p === 'espejos' || p.includes('espejo');

  if (isEspejosFilter && isEspejosProd) return true;

  // Normalize Mesas variations (Mesas, Mesas con Base, Mesas Completas)
  if (f === 'mesas' && p.includes('mesa')) return true;
  if ((f === 'mesas con base' || f.includes('base')) && (p === 'mesas con base' || p.includes('base'))) return true;
  if ((f === 'mesas completas' || f.includes('completa')) && (p === 'mesas completas' || p.includes('completa'))) return true;

  // Normalize Lavaplatos vs Lavamanos
  if ((f === 'lavaplatos' || f.includes('plato')) && (p === 'lavaplatos' || p.includes('plato'))) return true;
  if ((f === 'lavamanos' || f.includes('mano')) && (p === 'lavamanos' || p.includes('mano'))) return true;

  return false;
};

// Fecha límite oficial de Black Friday para Papeles de Colgadura:
// 30 de noviembre de 2026 a las 23:59:59 (Hora Colombia UTC-05:00)
export const WALLPAPER_BLACK_FRIDAY_DEADLINE_MS = new Date('2026-11-30T23:59:59-05:00').getTime();
export const WALLPAPER_BLACK_FRIDAY_PRICE = 480000;

export const isWallpaperBlackFridayActive = (nowMs: number = Date.now()): boolean => {
  return nowMs <= WALLPAPER_BLACK_FRIDAY_DEADLINE_MS;
};

export const isWallpaperProduct = (p: { category?: string; name?: string }): boolean => {
  const cat = (p.category || '').toLowerCase().trim();
  const name = (p.name || '').toLowerCase().trim();
  return cat.includes('papel') && name.includes('papel');
};

const enrichProduct = (p: Product, localLookupMap?: Map<string, Product>): Product => {
  let fallback: Product | undefined;
  if (localLookupMap) {
    if (p.id) fallback = localLookupMap.get(p.id);
    if (!fallback && p.slug) fallback = localLookupMap.get(p.slug);
    if (!fallback && p.sku) fallback = localLookupMap.get(p.sku.toLowerCase());
    if (!fallback && p.name) fallback = localLookupMap.get(p.name.toLowerCase());
  }

  const resolvedStatus = (p.inventory_status && p.inventory_status.trim().length > 0)
    ? p.inventory_status
    : (fallback?.inventory_status || (p.stock > 0 ? 'Disponible' : 'Agotado'));

  const resolvedWholesalePrice = p.wholesale_price !== undefined && p.wholesale_price !== null && Number(p.wholesale_price) > 0
    ? Number(p.wholesale_price)
    : (fallback?.wholesale_price && Number(fallback.wholesale_price) > 0 ? Number(fallback.wholesale_price) : null);

  const resolvedWholesaleMinQty = p.wholesale_min_qty !== undefined && p.wholesale_min_qty !== null
    ? Number(p.wholesale_min_qty)
    : (fallback?.wholesale_min_qty ? Number(fallback.wholesale_min_qty) : (p.boxes_count && p.boxes_count > 0 ? p.boxes_count : 5));

  const resolvedImages = (p.images && p.images.length > 0)
    ? p.images
    : (fallback?.images && fallback.images.length > 0 ? fallback.images : []);

  const resolvedColors = Array.isArray(p.colors) ? p.colors : [];

  const resolvedUpdatedAt = p.updated_at || fallback?.updated_at || p.created_at || new Date().toISOString();
  const activeUser = activityLogService.getCurrentUser ? activityLogService.getCurrentUser() : null;
  const activeUserLabel = activeUser ? `${activeUser.name} (${activeUser.email})` : 'Administración';
  const resolvedUpdatedBy = p.updated_by || fallback?.updated_by || activeUserLabel;

  // Regla automática Black Friday para Papeles de Colgadura:
  // Hasta el 30 de noviembre 23:59:59 valen $480.000; después vuelven automáticamente a su precio normal.
  let resolvedPrice = Number(p.price) || 0;
  let resolvedOriginalPrice: number | undefined =
    p.original_price !== undefined && p.original_price !== null && Number(p.original_price) > 0
      ? Number(p.original_price)
      : undefined;

  if (isWallpaperProduct(p)) {
    const normalWallpaperPrice =
      resolvedOriginalPrice && resolvedOriginalPrice > WALLPAPER_BLACK_FRIDAY_PRICE
        ? resolvedOriginalPrice
        : resolvedPrice > WALLPAPER_BLACK_FRIDAY_PRICE
        ? resolvedPrice
        : 600000;

    if (isWallpaperBlackFridayActive()) {
      resolvedPrice = WALLPAPER_BLACK_FRIDAY_PRICE;
      resolvedOriginalPrice = normalWallpaperPrice;
    } else {
      resolvedPrice = normalWallpaperPrice;
      resolvedOriginalPrice = undefined;
    }
  }

  return {
    ...(fallback || {}),
    ...p,
    price: resolvedPrice,
    original_price: resolvedOriginalPrice,
    images: resolvedImages,
    colors: resolvedColors,
    sku: (p.sku && p.sku.trim().length > 0) ? p.sku : (fallback?.sku || ''),
    warehouse_stock: (() => {
      const w = p.warehouse_stock !== undefined ? Number(p.warehouse_stock) : (Number(fallback?.warehouse_stock) || 0);
      const s = p.store_stock !== undefined ? Number(p.store_stock) : (Number(fallback?.store_stock) || 0);
      const b = p.web_stock !== undefined ? Number(p.web_stock) : (fallback?.web_stock !== undefined ? Number(fallback.web_stock) : 0);
      // Si las divisiones están en 0 pero existía stock global previo, asignarlo a Bodega
      if (w === 0 && s === 0 && b === 0 && (Number(p.stock) || 0) > 0) {
        return Number(p.stock);
      }
      return w;
    })(),
    store_stock: p.store_stock !== undefined ? Number(p.store_stock) : (Number(fallback?.store_stock) || 0),
    web_stock: p.web_stock !== undefined ? Number(p.web_stock) : (fallback?.web_stock !== undefined ? Number(fallback.web_stock) : 0),
    stock: (() => {
      const w = p.warehouse_stock !== undefined ? Number(p.warehouse_stock) : (Number(fallback?.warehouse_stock) || 0);
      const s = p.store_stock !== undefined ? Number(p.store_stock) : (Number(fallback?.store_stock) || 0);
      const b = p.web_stock !== undefined ? Number(p.web_stock) : (fallback?.web_stock !== undefined ? Number(fallback.web_stock) : 0);
      const sum = w + s + b;
      if (sum > 0) return sum;
      return Number(p.stock || 0);
    })(),
    boxes_count: p.boxes_count !== undefined ? p.boxes_count : (fallback?.boxes_count ?? 0),
    warranty: (p.warranty && p.warranty.trim().length > 0) ? p.warranty : (fallback?.warranty || '3 años'),
    inventory_status: resolvedStatus,
    wholesale_price: resolvedWholesalePrice,
    wholesale_min_qty: resolvedWholesaleMinQty,
    shipping_returns_info: p.shipping_returns_info !== undefined ? p.shipping_returns_info : fallback?.shipping_returns_info,
    care_instructions: p.care_instructions !== undefined ? p.care_instructions : fallback?.care_instructions,
    fast_shipping_badge: p.fast_shipping_badge !== undefined ? p.fast_shipping_badge : fallback?.fast_shipping_badge,
    returns_policy_badge: p.returns_policy_badge !== undefined ? p.returns_policy_badge : fallback?.returns_policy_badge,
    updated_at: resolvedUpdatedAt,
    updated_by: resolvedUpdatedBy
  };
};

const SESSION_PRODUCTS_CACHE_KEY = 'dte_products_session_cache_v7';
const SESSION_CACHE_TTL_MS = 20 * 1000; // Revalidar automáticamente con Supabase cada 20s

const loadSessionCache = (): { items: Product[]; ts: number } | null => {
  try {
    const raw = sessionStorage.getItem(SESSION_PRODUCTS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.items) && parsed.items.length > 0) {
      return { items: parsed.items, ts: Number(parsed.ts) || 0 };
    }
    return null;
  } catch {
    return null;
  }
};

const saveSessionCache = (items: Product[]) => {
  try {
    sessionStorage.setItem(SESSION_PRODUCTS_CACHE_KEY, JSON.stringify({ items, ts: Date.now() }));
  } catch {
    // ignore storage quota errors in sessionStorage
  }
};

const initialCache = loadSessionCache();
let memoryProductsCache: Product[] | null = initialCache ? initialCache.items : null;
let lastFetchedAtMs: number = initialCache ? initialCache.ts : 0;
let productsFetchPromise: Promise<Product[]> | null = null;
let isProductRealtimeSubscribed = false;

export const clearProductCache = () => {
  memoryProductsCache = null;
  lastFetchedAtMs = 0;
  productsFetchPromise = null;
  try {
    sessionStorage.removeItem(SESSION_PRODUCTS_CACHE_KEY);
  } catch {
    // ignore
  }
};

export const notifyProductsUpdated = () => {
  clearProductCache();
  window.dispatchEvent(new Event('products_updated'));
};

export const subscribeToProducts = (callback: () => void): (() => void) => {
  const handleEvent = () => callback();
  window.addEventListener('products_updated', handleEvent);

  if (isSupabaseConfigured() && !isProductRealtimeSubscribed) {
    isProductRealtimeSubscribed = true;
    try {
      supabase
        .channel('public_products_realtime')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, () => {
          clearProductCache();
          window.dispatchEvent(new Event('products_updated'));
        })
        .subscribe();
    } catch (err) {
      console.warn('Supabase Realtime subscription warning for products:', err);
    }
  }

  return () => {
    window.removeEventListener('products_updated', handleEvent);
  };
};

const applyProductFilters = (products: Product[], filters?: Partial<ProductFilterState>, includePrivate: boolean = false): Product[] => {
  let result = [...products];

  if (!includePrivate) {
    result = result.filter(p => p.inventory_status !== 'Privado');
  }

  if (filters) {
    if (filters.category && filters.category !== 'all') {
      result = result.filter(p => isCategoryMatch(p.category, filters.category));
    }
    if (filters.style && filters.style !== 'all') {
      result = result.filter(p => p.style === filters.style);
    }
    if (filters.inStockOnly) {
      result = result.filter(p => p.stock > 0 && p.inventory_status !== 'Agotado');
    }
    if (filters.minPrice !== undefined) {
      const minVal = filters.minPrice;
      result = result.filter(p => p.price >= minVal);
    }
    if (filters.maxPrice !== undefined && filters.maxPrice > 0) {
      const maxVal = filters.maxPrice;
      result = result.filter(p => p.price <= maxVal);
    }
    if (filters.searchQuery) {
      const q = filters.searchQuery.toLowerCase().trim();
      result = result.filter(p => 
        p.name.toLowerCase().includes(q) || 
        p.description.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.style.toLowerCase().includes(q) ||
        (p.sku && p.sku.toLowerCase().includes(q)) ||
        (p.brand_collection && p.brand_collection.toLowerCase().includes(q)) ||
        (p.materials && p.materials.toLowerCase().includes(q))
      );
    }
    if (filters.sortBy) {
      result.sort((a, b) => {
        if (filters.sortBy === 'price-asc') return a.price - b.price;
        if (filters.sortBy === 'price-desc') return b.price - a.price;
        if (filters.sortBy === 'name') return a.name.localeCompare(b.name);
        return 0;
      });
    }
  }

  return result;
};

export const productService = {
  getProductsSync(filters?: Partial<ProductFilterState>, includePrivate: boolean = true): Product[] {
    const base = memoryProductsCache || [];
    const enriched = base.map(p => enrichProduct(p));
    return applyProductFilters(enriched, filters, includePrivate);
  },

  getProductBySlugSync(slug: string, includePrivate: boolean = true): Product | null {
    const products = this.getProductsSync(undefined, includePrivate);
    const target = (slug || '').toLowerCase().trim();
    const found = products.find(p => 
      (p.slug && p.slug.toLowerCase().trim() === target) || 
      (p.id && p.id.toLowerCase().trim() === target) || 
      (p.sku && p.sku.toLowerCase().trim() === target)
    );
    return found || null;
  },

  async getProducts(filters?: Partial<ProductFilterState>, includePrivate: boolean = false, forceRefresh: boolean = false): Promise<Product[]> {
    const isCacheFresh = memoryProductsCache && memoryProductsCache.length > 0 && (Date.now() - lastFetchedAtMs) < SESSION_CACHE_TTL_MS;
    // Respuesta instantánea (0ms) si la caché en memoria está fresca (< 20s)
    if (isCacheFresh && !forceRefresh) {
      return applyProductFilters(memoryProductsCache!, filters, includePrivate);
    }

    if (productsFetchPromise && !forceRefresh) {
      const fetched = await productsFetchPromise;
      return applyProductFilters(fetched, filters, includePrivate);
    }

    productsFetchPromise = (async () => {
      let fetchedProducts: Product[] = [];

      if (isSupabaseConfigured()) {
        try {
          const { data, error } = await supabase.from('products').select('*').order('created_at', { ascending: false });
          if (!error && data && data.length > 0) {
            const expiredWallpapersToRestore: { id: string; normalPrice: number }[] = [];
            const bfActive = isWallpaperBlackFridayActive();

            (data as Product[]).forEach(sp => {
              if (!bfActive && isWallpaperProduct(sp) && Number(sp.price) === WALLPAPER_BLACK_FRIDAY_PRICE) {
                const normalPrice =
                  sp.original_price && Number(sp.original_price) > WALLPAPER_BLACK_FRIDAY_PRICE
                    ? Number(sp.original_price)
                    : 600000;
                expiredWallpapersToRestore.push({ id: sp.id, normalPrice });
              }
              fetchedProducts.push(enrichProduct(sp));
            });

            // Si ya pasó el 30 de noviembre 23:59:59, restaurar automáticamente el precio normal en Supabase
            if (expiredWallpapersToRestore.length > 0) {
              Promise.all(
                expiredWallpapersToRestore.map(item =>
                  supabase
                    .from('products')
                    .update({ price: item.normalPrice, original_price: null })
                    .eq('id', item.id)
                )
              ).catch(() => {});
            }
          } else if (error) {
            console.warn('Supabase fetch products error:', error.message);
          }
        } catch (err) {
          console.warn('Supabase fetch products exception:', err);
        }
      }

      if (fetchedProducts.length === 0) {
        fetchedProducts = memoryProductsCache || [];
      } else {
        lastFetchedAtMs = Date.now();
        saveSessionCache(fetchedProducts);
      }

      memoryProductsCache = fetchedProducts;
      productsFetchPromise = null;
      return fetchedProducts;
    })();

    const resultProducts = await productsFetchPromise;
    return applyProductFilters(resultProducts, filters, includePrivate);
  },

  async getProductBySlug(slug: string, includePrivate: boolean = true): Promise<Product | null> {
    const syncFound = this.getProductBySlugSync(slug, includePrivate);
    if (syncFound) return syncFound;

    const products = await this.getProducts(undefined, includePrivate, false);
    const target = (slug || '').toLowerCase().trim();
    const found = products.find(p => 
      (p.slug && p.slug.toLowerCase().trim() === target) || 
      (p.id && p.id.toLowerCase().trim() === target) || 
      (p.sku && p.sku.toLowerCase().trim() === target)
    );
    return found || null;
  },

  async uploadProductImage(fileInput: File | Blob | string, customFileName?: string): Promise<string> {
    if (typeof fileInput === 'string' && !fileInput.startsWith('data:image/')) {
      return fileInput;
    }

    if (!isSupabaseConfigured()) {
      throw new Error('Supabase no está configurado en las variables de entorno.');
    }

    try {
      let fileBody: File | Blob;
      let extension = 'jpg';

      if (typeof fileInput === 'string' && fileInput.startsWith('data:image/')) {
        const match = fileInput.match(/^data:(image\/\w+);base64,/);
        const mimeType = match ? match[1] : 'image/jpeg';
        extension = mimeType.split('/')[1] || 'jpg';
        const base64Data = fileInput.replace(/^data:image\/\w+;base64,/, '');
        const byteCharacters = atob(base64Data);
        const byteNumbers = new Array(byteCharacters.length);
        for (let i = 0; i < byteCharacters.length; i++) {
          byteNumbers[i] = byteCharacters.charCodeAt(i);
        }
        const byteArray = new Uint8Array(byteNumbers);
        fileBody = new Blob([byteArray], { type: mimeType });
      } else if (fileInput instanceof File || fileInput instanceof Blob) {
        fileBody = fileInput;
        if (fileInput instanceof File && fileInput.name) {
          const ext = fileInput.name.split('.').pop();
          if (ext) extension = ext.toLowerCase();
        }
      } else {
        throw new Error('Formato de imagen inválido.');
      }

      const uniqueId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID().substring(0, 8) : Math.floor(Math.random() * 100000);
      const fileName = customFileName 
        ? `${customFileName.replace(/[^a-zA-Z0-9_-]/g, '_')}_${Date.now()}.${extension}`
        : `prod_${Date.now()}_${uniqueId}.${extension}`;

      const filePath = `products/${fileName}`;

      const { data: uploadData, error: uploadErr } = await supabase.storage
        .from('product-images')
        .upload(filePath, fileBody, {
          contentType: fileBody.type || `image/${extension}`,
          cacheControl: '3600',
          upsert: true
        });

      if (uploadErr) {
        console.error('❌ Error al subir imagen a Supabase Storage:', uploadErr.message);
        throw new Error(`El bucket 'product-images' de Supabase Storage no está listo (${uploadErr.message}). Ejecuta el archivo SQL 'create_storage_bucket.sql' en el Editor SQL de Supabase.`);
      }

      if (uploadData?.path) {
        const { data: publicData } = supabase.storage
          .from('product-images')
          .getPublicUrl(uploadData.path);

        if (publicData?.publicUrl) {
          console.log('✅ Imagen subida exitosamente a Supabase Storage:', publicData.publicUrl);
          return publicData.publicUrl;
        }
      }
    } catch (err: any) {
      console.error('Excepción al subir imagen a Supabase Storage:', err);
      throw err;
    }

    throw new Error('No se pudo obtener la URL pública de la imagen en Supabase Storage.');
  },

  async uploadMultipleProductImages(images: (File | Blob | string)[]): Promise<string[]> {
    if (!images || images.length === 0) return [];
    const uploadedUrls: string[] = [];

    for (let i = 0; i < images.length; i++) {
      const img = images[i];
      if (typeof img === 'string' && !img.startsWith('data:image/')) {
        uploadedUrls.push(img);
        continue;
      }
      try {
        const url = await this.uploadProductImage(img);
        if (url && !url.startsWith('data:image/')) {
          uploadedUrls.push(url);
        }
      } catch (err) {
        console.warn('Falló la subida de imagen a Supabase Storage, se omitirá para no saturar la BD:', err);
      }
    }

    return uploadedUrls;
  },

  async createProduct(productData: Omit<Product, 'id'>): Promise<Product> {
    const generatedId = `prod-${Date.now()}`;
    const activeUser = activityLogService.getCurrentUser();
    const nowISO = new Date().toISOString();
    const userLabel = `${activeUser.name} (${activeUser.email})`;

    let finalImages: string[] = (productData.images || []).filter(img => typeof img === 'string' && img.trim().length > 0);
    if (finalImages.some(img => typeof img === 'string' && img.startsWith('data:image/'))) {
      const processed = await this.uploadMultipleProductImages(finalImages);
      finalImages = processed;
    }
    // Filter out ONLY base64 data URLs to protect DB quota, retaining relative (/images/...) and absolute HTTP URLs
    finalImages = finalImages.filter(img => typeof img === 'string' && !img.startsWith('data:image/'));
    
    const warehouse_stock = Math.max(0, Number(productData.warehouse_stock || 0));
    const store_stock = Math.max(0, Number(productData.store_stock || 0));
    const web_stock = Math.max(0, Number(productData.web_stock || 0));
    const totalCalculatedStock = warehouse_stock + store_stock + web_stock;

    const cleanPayload = {
      name: productData.name,
      slug: productData.slug,
      brand_collection: productData.brand_collection || 'Diseño Tu Espacio Collection',
      description: productData.description || '',
      price: Number(productData.price),
      original_price: productData.original_price ? Number(productData.original_price) : null,
      category: productData.category,
      style: productData.style,
      stock: totalCalculatedStock,
      images: finalImages,
      colors: productData.colors || [],
      is_featured: !!productData.is_featured,
      dimensions: productData.dimensions || '',
      materials: productData.materials || '',
      sku: productData.sku || '',
      warehouse_stock,
      store_stock,
      web_stock,
      boxes_count: Number(productData.boxes_count || 0),
      warranty: productData.warranty || '3 años',
      inventory_status: totalCalculatedStock <= 0 ? 'Agotado' : totalCalculatedStock <= 3 ? 'Poco Stock' : (productData.inventory_status || 'Disponible'),
      shipping_returns_info: productData.shipping_returns_info || '',
      care_instructions: productData.care_instructions || '',
      fast_shipping_badge: productData.fast_shipping_badge || '',
      returns_policy_badge: productData.returns_policy_badge || '',
      wholesale_price: productData.wholesale_price !== undefined && productData.wholesale_price !== null && Number(productData.wholesale_price) > 0 ? Number(productData.wholesale_price) : null,
      wholesale_min_qty: Number(productData.wholesale_min_qty || productData.boxes_count || 5),
      updated_at: nowISO,
      updated_by: userLabel
    };

    let createdProduct: Product = {
      ...cleanPayload,
      id: generatedId,
      original_price: productData.original_price ? Number(productData.original_price) : undefined
    };

    if (isSupabaseConfigured()) {
      try {
        let { data, error } = await supabase
          .from('products')
          .insert([cleanPayload])
          .select()
          .single();

        if (error && (error.message.includes('updated_at') || error.message.includes('updated_by') || error.message.includes('wholesale_price') || error.message.includes('wholesale_min_qty') || error.message.includes('column'))) {
          const { updated_at, updated_by, wholesale_price, wholesale_min_qty, shipping_returns_info, care_instructions, fast_shipping_badge, returns_policy_badge, ...fallbackPayload } = cleanPayload;
          const retryRes = await supabase.from('products').insert([fallbackPayload]).select().single();
          data = retryRes.data;
          error = retryRes.error;
        }

        if (!error && data) {
          createdProduct = enrichProduct(data as Product);
          console.log('✅ Producto guardado exitosamente en la nube Supabase:', createdProduct.name);
        } else if (error) {
          console.warn('⚠️ Supabase no permitió guardar en la nube:', error.message);
        }
      } catch (err) {
        console.error('Supabase createProduct exception:', err);
      }
    }

    activityLogService.logActivity({
      entity_type: 'product',
      entity_id: createdProduct.id,
      entity_name: createdProduct.name,
      action: 'create',
      description: `Registró el nuevo producto "${createdProduct.name}"`,
      details: `SKU: ${createdProduct.sku || createdProduct.id} | Categoría: ${createdProduct.category} | Precio: $${createdProduct.price.toLocaleString('es-CO')} COP | Stock: ${createdProduct.stock} u.`
    });

    notifyProductsUpdated();
    return createdProduct;
  },

  async updateProduct(id: string, updates: Partial<Product>): Promise<Product | null> {
    const activeUser = activityLogService.getCurrentUser();
    const nowISO = new Date().toISOString();
    const userLabel = `${activeUser.name} (${activeUser.email})`;

    let finalImages: string[] | undefined = updates.images ? updates.images.filter(img => typeof img === 'string' && img.trim().length > 0) : undefined;
    if (finalImages && finalImages.some(img => typeof img === 'string' && img.startsWith('data:image/'))) {
      const processed = await this.uploadMultipleProductImages(finalImages);
      finalImages = processed;
    }
    if (finalImages) {
      finalImages = finalImages.filter(img => typeof img === 'string' && !img.startsWith('data:image/'));
    }

    const cleanPayload: any = {
      updated_at: nowISO,
      updated_by: userLabel
    };
    if (updates.name !== undefined) cleanPayload.name = updates.name;
    if (updates.slug !== undefined) cleanPayload.slug = updates.slug;
    if (updates.brand_collection !== undefined) cleanPayload.brand_collection = updates.brand_collection;
    if (updates.description !== undefined) cleanPayload.description = updates.description;
    if (updates.price !== undefined) cleanPayload.price = Number(updates.price);
    if (updates.original_price !== undefined) cleanPayload.original_price = updates.original_price ? Number(updates.original_price) : null;
    if (updates.category !== undefined) cleanPayload.category = updates.category;
    if (updates.style !== undefined) cleanPayload.style = updates.style;
    if (updates.warehouse_stock !== undefined) cleanPayload.warehouse_stock = Math.max(0, Number(updates.warehouse_stock));
    if (updates.store_stock !== undefined) cleanPayload.store_stock = Math.max(0, Number(updates.store_stock));
    if (updates.web_stock !== undefined) cleanPayload.web_stock = Math.max(0, Number(updates.web_stock));

    // Si se enviaron divisiones, el stock total es obligatoriamente su suma estricta
    if (cleanPayload.warehouse_stock !== undefined || cleanPayload.store_stock !== undefined || cleanPayload.web_stock !== undefined) {
      const w = cleanPayload.warehouse_stock !== undefined ? cleanPayload.warehouse_stock : 0;
      const s = cleanPayload.store_stock !== undefined ? cleanPayload.store_stock : 0;
      const b = cleanPayload.web_stock !== undefined ? cleanPayload.web_stock : 0;
      cleanPayload.stock = w + s + b;
    } else if (updates.stock !== undefined) {
      cleanPayload.stock = Number(updates.stock);
    }

    if (finalImages !== undefined) cleanPayload.images = finalImages;
    if (updates.colors !== undefined) cleanPayload.colors = updates.colors;
    if (updates.is_featured !== undefined) cleanPayload.is_featured = !!updates.is_featured;
    if (updates.dimensions !== undefined) cleanPayload.dimensions = updates.dimensions;
    if (updates.materials !== undefined) cleanPayload.materials = updates.materials;
    if (updates.sku !== undefined) cleanPayload.sku = updates.sku;
    if (updates.boxes_count !== undefined) cleanPayload.boxes_count = Number(updates.boxes_count);
    if (updates.warranty !== undefined) cleanPayload.warranty = updates.warranty;
    if (updates.inventory_status !== undefined) cleanPayload.inventory_status = updates.inventory_status;
    if (updates.wholesale_price !== undefined) cleanPayload.wholesale_price = updates.wholesale_price ? Number(updates.wholesale_price) : null;
    if (updates.wholesale_min_qty !== undefined) cleanPayload.wholesale_min_qty = Number(updates.wholesale_min_qty);
    if (updates.shipping_returns_info !== undefined) cleanPayload.shipping_returns_info = updates.shipping_returns_info;
    if (updates.care_instructions !== undefined) cleanPayload.care_instructions = updates.care_instructions;
    if (updates.fast_shipping_badge !== undefined) cleanPayload.fast_shipping_badge = updates.fast_shipping_badge;
    if (updates.returns_policy_badge !== undefined) cleanPayload.returns_policy_badge = updates.returns_policy_badge;

    let updatedProduct: Product | null = null;

    if (isSupabaseConfigured()) {
      try {
        const isUUID = id && id.length > 20 && !id.startsWith('prod-') && !id.startsWith('real-') && !id.startsWith('w-');

        let query = supabase.from('products').update(cleanPayload);
        if (isUUID) {
          query = query.eq('id', id);
        } else {
          query = query.eq('slug', id);
        }

        let { data, error } = await query.select();

        if (error || !data || data.length === 0) {
          console.warn('⚠️ Intentando actualización con campos estándar en Supabase:', error?.message || 'Sin resultados');
          const { shipping_returns_info, care_instructions, fast_shipping_badge, returns_policy_badge, updated_at, updated_by, wholesale_price, wholesale_min_qty, ...fallbackPayload } = cleanPayload;
          
          let fallbackQuery = supabase.from('products').update(fallbackPayload);
          if (isUUID) {
            fallbackQuery = fallbackQuery.eq('id', id);
          } else {
            fallbackQuery = fallbackQuery.eq('slug', id);
          }
          const retryRes = await fallbackQuery.select();
          data = retryRes.data;
          error = retryRes.error;

          if ((!data || data.length === 0) && id) {
            const { data: skuData } = await supabase.from('products').update(fallbackPayload).eq('sku', id).select();
            if (skuData && skuData.length > 0) {
              data = skuData;
              error = null;
            }
          }
        }

        if (!error && data && data.length > 0) {
          updatedProduct = enrichProduct(data[0] as Product);
          console.log('✅ Producto actualizado exitosamente en Supabase Nube:', updatedProduct.name);
        } else if (error) {
          console.error('❌ Error al actualizar producto en Supabase Nube:', error.message);
        }
      } catch (err) {
        console.error('Supabase update exception:', err);
      }
    }

    const prodName = updates.name || (updatedProduct?.name) || id;
    activityLogService.logActivity({
      entity_type: 'product',
      entity_id: id,
      entity_name: prodName,
      action: updates.inventory_status ? 'status_change' : 'update',
      description: updates.inventory_status 
        ? `Cambió el estado a "${updates.inventory_status}" en el producto "${prodName}"`
        : `Actualizó datos del producto "${prodName}"`,
      details: `Campos modificados: ${Object.keys(updates).join(', ')}`
    });

    notifyProductsUpdated();
    return updatedProduct;
  },

  async deleteProduct(id: string): Promise<boolean> {
    if (isSupabaseConfigured()) {
      try {
        await supabase.from('products').delete().eq('id', id);
        await supabase.from('products').delete().eq('slug', id);
        await supabase.from('products').delete().eq('sku', id);
      } catch (err) {
        console.error('Supabase delete exception:', err);
      }
    }

    activityLogService.logActivity({
      entity_type: 'product',
      entity_id: id,
      entity_name: id,
      action: 'delete',
      description: `Eliminó el producto "${id}" del catálogo`
    });

    notifyProductsUpdated();
    return true;
  },

  async deductStockForItems(items: { product_id?: string; name?: string; quantity: number; stock_location?: 'store' | 'warehouse' | 'web' }[]): Promise<void> {
    if (!items || items.length === 0) return;

    for (const item of items) {
      if (isSupabaseConfigured()) {
        try {
          let targetProd: Product | null = null;
          if (item.product_id) {
            const { data } = await supabase
              .from('products')
              .select('*')
              .or(`id.eq.${item.product_id},slug.eq.${item.product_id}`)
              .limit(1);
            if (data && data.length > 0) targetProd = data[0] as Product;
          }

          if (!targetProd && item.name) {
            const { data } = await supabase
              .from('products')
              .select('*')
              .eq('name', item.name)
              .limit(1);
            if (data && data.length > 0) targetProd = data[0] as Product;
          }

          if (targetProd) {
            const qty = Math.max(1, item.quantity || 1);
            const location = item.stock_location || 'web';

            let newStoreStock = Math.max(0, Number(targetProd.store_stock) || 0);
            let newWarehouseStock = Math.max(0, Number(targetProd.warehouse_stock) || 0);
            let newWebStock = Math.max(0, Number(targetProd.web_stock) || 0);

            // Si las 3 divisiones estaban en 0 pero el producto tenía stock preexistente:
            if (newStoreStock === 0 && newWarehouseStock === 0 && newWebStock === 0 && (Number(targetProd.stock) || 0) > 0) {
              if (location === 'warehouse') newWarehouseStock = Number(targetProd.stock);
              else if (location === 'store') newStoreStock = Number(targetProd.stock);
              else newWebStock = Number(targetProd.stock);
            }

            // Descontar con prioridad en la división elegida y amortiguar en las otras si no alcanza
            let remaining = qty;
            if (location === 'store') {
              if (newStoreStock >= remaining) {
                newStoreStock -= remaining;
                remaining = 0;
              } else {
                remaining -= newStoreStock;
                newStoreStock = 0;
                if (newWarehouseStock >= remaining) {
                  newWarehouseStock -= remaining;
                  remaining = 0;
                } else {
                  remaining -= newWarehouseStock;
                  newWarehouseStock = 0;
                  newWebStock = Math.max(0, newWebStock - remaining);
                }
              }
            } else if (location === 'warehouse') {
              if (newWarehouseStock >= remaining) {
                newWarehouseStock -= remaining;
                remaining = 0;
              } else {
                remaining -= newWarehouseStock;
                newWarehouseStock = 0;
                if (newWebStock >= remaining) {
                  newWebStock -= remaining;
                  remaining = 0;
                } else {
                  remaining -= newWebStock;
                  newWebStock = 0;
                  newStoreStock = Math.max(0, newStoreStock - remaining);
                }
              }
            } else {
              // 'web'
              if (newWebStock >= remaining) {
                newWebStock -= remaining;
                remaining = 0;
              } else {
                remaining -= newWebStock;
                newWebStock = 0;
                if (newWarehouseStock >= remaining) {
                  newWarehouseStock -= remaining;
                  remaining = 0;
                } else {
                  remaining -= newWarehouseStock;
                  newWarehouseStock = 0;
                  newStoreStock = Math.max(0, newStoreStock - remaining);
                }
              }
            }

            // REGLA INDECLINABLE: El stock total es exactamente la suma de las 3 divisiones
            const finalStock = newStoreStock + newWarehouseStock + newWebStock;

            let newStatus = targetProd.inventory_status || 'Disponible';
            if (finalStock <= 0) {
              newStatus = 'Agotado';
            } else if (finalStock <= 3) {
              newStatus = 'Poco Stock';
            } else {
              newStatus = 'Disponible';
            }

            await supabase
              .from('products')
              .update({ 
                stock: finalStock, 
                store_stock: newStoreStock, 
                warehouse_stock: newWarehouseStock, 
                web_stock: newWebStock, 
                inventory_status: newStatus,
                updated_at: new Date().toISOString()
              })
              .eq('id', targetProd.id);

            activityLogService.logActivity({
              entity_type: 'product',
              entity_id: targetProd.id,
              entity_name: targetProd.name,
              action: 'update',
              description: `Descontó ${qty} un. de [${location.toUpperCase()}] por venta`,
              details: `Stock restante: Total: ${finalStock} (Tienda: ${newStoreStock}, Bodega: ${newWarehouseStock}, Web: ${newWebStock})`
            });

            console.log(`✅ Stock descontado de [${location.toUpperCase()}]: -${qty} u. (${targetProd.name}) -> Resta Tienda: ${newStoreStock}, Bodega: ${newWarehouseStock}, Web: ${newWebStock}`);
          }
        } catch (err) {
          console.warn('Supabase stock deduction error:', err);
        }
      }
    }

    notifyProductsUpdated();
  },

  async restoreStockForItems(items: { product_id?: string; name?: string; quantity: number; stock_location?: 'store' | 'warehouse' | 'web' }[]): Promise<void> {
    if (!items || items.length === 0) return;

    for (const item of items) {
      if (isSupabaseConfigured()) {
        try {
          let targetProd: Product | null = null;

          if (item.product_id) {
            const { data } = await supabase
              .from('products')
              .select('*')
              .or(`id.eq.${item.product_id},slug.eq.${item.product_id}`)
              .limit(1);
            if (data && data.length > 0) targetProd = data[0] as Product;
          }

          if (!targetProd && item.name) {
            const { data } = await supabase
              .from('products')
              .select('*')
              .eq('name', item.name)
              .limit(1);
            if (data && data.length > 0) targetProd = data[0] as Product;
          }

          if (targetProd) {
            const qty = Math.max(1, item.quantity || 1);
            const location = item.stock_location || 'web';

            let newStoreStock = Math.max(0, Number(targetProd.store_stock) || 0);
            let newWarehouseStock = Math.max(0, Number(targetProd.warehouse_stock) || 0);
            let newWebStock = Math.max(0, Number(targetProd.web_stock) || 0);

            if (location === 'store') {
              newStoreStock += qty;
            } else if (location === 'warehouse') {
              newWarehouseStock += qty;
            } else {
              // 'web'
              newWebStock += qty;
            }

            // REGLA INDECLINABLE: El stock total es exactamente la suma de las 3 divisiones
            const finalStock = newStoreStock + newWarehouseStock + newWebStock;

            let newStatus = targetProd.inventory_status || 'Disponible';
            if (finalStock > 3) {
              newStatus = 'Disponible';
            } else if (finalStock > 0 && finalStock <= 3) {
              newStatus = 'Poco Stock';
            } else {
              newStatus = 'Agotado';
            }

            await supabase
              .from('products')
              .update({ 
                stock: finalStock, 
                store_stock: newStoreStock, 
                warehouse_stock: newWarehouseStock, 
                web_stock: newWebStock, 
                inventory_status: newStatus,
                updated_at: new Date().toISOString()
              })
              .eq('id', targetProd.id);

            activityLogService.logActivity({
              entity_type: 'product',
              entity_id: targetProd.id,
              entity_name: targetProd.name,
              action: 'update',
              description: `Restauró ${qty} un. a [${location.toUpperCase()}] por anulación`,
              details: `Stock actualizado: Total: ${finalStock} (Tienda: ${newStoreStock}, Bodega: ${newWarehouseStock}, Web: ${newWebStock})`
            });

            console.log(`✅ Stock restaurado a [${location.toUpperCase()}]: +${qty} u. (${targetProd.name}) -> Tienda: ${newStoreStock}, Bodega: ${newWarehouseStock}, Web: ${newWebStock}`);
          }
        } catch (err) {
          console.warn('Supabase stock restoration error:', err);
        }
      }
    }

    notifyProductsUpdated();
  },

  async syncAllToSupabase(): Promise<{ success: boolean; count: number; message: string }> {
    if (!isSupabaseConfigured()) {
      return { success: false, count: 0, message: 'Supabase no está configurado en las variables de entorno.' };
    }

    try {
      const { data: dbProducts, error } = await supabase.from('products').select('*').order('created_at', { ascending: false });
      
      if (error) {
        return { success: false, count: 0, message: `Error al consultar Supabase Nube: ${error.message}` };
      }

      notifyProductsUpdated();

      return {
        success: true,
        count: dbProducts?.length || 0,
        message: `¡Caché de cliente actualizada! Se sincronizaron exitosamente ${dbProducts?.length || 0} productos desde Supabase Nube (Fuente Única de Verdad).`
      };
    } catch (err: any) {
      return {
        success: false,
        count: 0,
        message: `Excepción al refrescar desde Supabase: ${err?.message || 'Error desconocido'}`
      };
    }
  }
};
