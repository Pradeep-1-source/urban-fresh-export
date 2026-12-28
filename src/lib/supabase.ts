import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  Category,
  Product,
  HomepageContent,
  AboutContent,
  QualityContent,
  ContactSettings,
  SiteSettings,
} from '@/types/database';
import {
  defaultCategories,
  defaultProducts,
  defaultHomepageContent,
  defaultAboutContent,
  defaultQualityContent,
  defaultContactSettings,
  defaultSiteSettings,
} from './defaultData';

const isPlaceholder = (val: string) => {
  if (!val) return true;
  return val.includes('your-project-id') || val.includes('your-anon-key');
};

const getEnvOrLocal = (envKey: string, localKey: string) => {
  // If user entered valid credentials in the admin UI, prioritize them
  if (typeof window !== 'undefined') {
    const localVal = (localStorage.getItem(localKey) || '').trim();
    if (localVal && !isPlaceholder(localVal)) {
      return localVal;
    }
  }

  let val = '';
  if (typeof import.meta !== 'undefined' && import.meta.env) {
    val = (import.meta.env[`NEXT_PUBLIC_${envKey}`] || import.meta.env[`VITE_${envKey}`] || '') as string;
  }
  return (val || '').trim();
};

export const getSupabaseCredentials = () => {
  const url = getEnvOrLocal('SUPABASE_URL', 'uf_supabase_url');
  const key = getEnvOrLocal('SUPABASE_ANON_KEY', 'uf_supabase_anon_key');
  const isConfigured =
    Boolean(url) &&
    Boolean(key) &&
    !isPlaceholder(url) &&
    !isPlaceholder(key);
  return { url, key, isConfigured };
};

export const isSupabaseConfigured = (): boolean => {
  return getSupabaseCredentials().isConfigured;
};

let _supabaseInstance: SupabaseClient | null = null;
let _cachedUrl = '';
let _cachedKey = '';

const DEFAULT_SUPABASE_HOST = 'ocojbfytwcjvkljqjsow.supabase.co';

const getEffectiveSupabaseUrl = (rawUrl: string): string => {
  if (typeof window !== 'undefined' && rawUrl.includes(DEFAULT_SUPABASE_HOST)) {
    return `${window.location.origin}/sb`;
  }
  return rawUrl;
};

export const getSupabase = (): SupabaseClient | null => {
  const { url, key, isConfigured } = getSupabaseCredentials();
  if (!isConfigured) return null;
  const effectiveUrl = getEffectiveSupabaseUrl(url);
  if (!_supabaseInstance || _cachedUrl !== effectiveUrl || _cachedKey !== key) {
    _cachedUrl = effectiveUrl;
    _cachedKey = key;
    _supabaseInstance = createClient(effectiveUrl, key);
  }
  return _supabaseInstance;
};

export const supabase: SupabaseClient | null = isSupabaseConfigured()
  ? getSupabase()
  : null;

export const getClient = (): SupabaseClient | null => {
  return getSupabase() || supabase;
};

export interface SaveResult {
  success: boolean;
  error?: string;
}

export function isValidUUID(uuid?: string | null): boolean {
  if (!uuid || typeof uuid !== 'string') return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(uuid.trim());
}

export function generateSlug(text: string): string {
  if (!text) return `commodity-${Date.now().toString().slice(-4)}`;
  const clean = text
    .toString()
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return clean || `commodity-${Date.now().toString().slice(-4)}`;
}

export function generateUUID(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

// Helper to check for client-side local overrides (from Admin in demo mode)
const getLocalOverride = <T>(key: string, fallback: T): T => {
  if (typeof window === 'undefined') return fallback;
  try {
    const item = localStorage.getItem(`uf_${key}`);
    return item ? JSON.parse(item) : fallback;
  } catch {
    return fallback;
  }
};

export const setLocalOverride = <T>(key: string, data: T): boolean => {
  if (typeof window === 'undefined') return true;
  try {
    localStorage.setItem(`uf_${key}`, JSON.stringify(data));
    return true;
  } catch (e) {
    console.error('Error saving local override', e);
    return false;
  }
};

/**
 * Enriches product objects with the latest matching Category metadata
 * so that renaming/updating/switching a category reflects immediately everywhere.
 */
export const enrichProductsWithCategories = (
  products: Product[],
  categories: Category[]
): Product[] => {
  const catMap = new Map<string, Category>();
  categories.forEach((c) => {
    if (c.id) catMap.set(c.id.toLowerCase(), c);
    if (c.slug) catMap.set(c.slug.toLowerCase(), c);
  });

  return products.map((p) => {
    let resolvedCategory = p.category;
    const catId = p.category_id ? p.category_id.toLowerCase() : '';
    const pCatId = p.category?.id ? p.category?.id.toLowerCase() : '';
    const pCatSlug = p.category?.slug ? p.category?.slug.toLowerCase() : '';

    if (catId && catMap.has(catId)) {
      resolvedCategory = catMap.get(catId);
    } else if (pCatId && catMap.has(pCatId)) {
      resolvedCategory = catMap.get(pCatId);
    } else if (pCatSlug && catMap.has(pCatSlug)) {
      resolvedCategory = catMap.get(pCatSlug);
    }

    // Recover category from defaultProducts if missing in corrupted local cache
    if (!resolvedCategory) {
      const defaultMatch = defaultProducts.find(
        (dp) => dp.id === p.id || dp.slug === p.slug || dp.title === p.title
      );
      if (defaultMatch?.category_id && catMap.has(defaultMatch.category_id.toLowerCase())) {
        resolvedCategory = catMap.get(defaultMatch.category_id.toLowerCase());
      }
    }

    const finalCategoryId = resolvedCategory?.id || p.category_id;
    const normalizedImages = Array.isArray(p.images)
      ? p.images.map((img) =>
          img.image_url?.startsWith(`https://${DEFAULT_SUPABASE_HOST}/`)
            ? { ...img, image_url: img.image_url.replace(`https://${DEFAULT_SUPABASE_HOST}/`, '/sb/') }
            : img
        )
      : p.images;

    return {
      ...p,
      category_id: finalCategoryId,
      category: resolvedCategory || p.category,
      images: normalizedImages,
    };
  });
};

/* ========================================================
   FETCH FUNCTIONS (SUPABASE WITH AUTOMATIC FALLBACK)
======================================================== */

export async function fetchCategories(): Promise<Category[]> {
  const client = getClient();
  if (isSupabaseConfigured() && client) {
    try {
      const { data, error } = await client
        .from('categories')
        .select('*')
        .eq('published', true)
        .order('sort_order', { ascending: true });

      if (!error && data && data.length > 0) {
        setLocalOverride('categories', data);
        return data as Category[];
      }
    } catch (e) {
      console.warn('Falling back to default categories', e);
    }
  }
  const local = getLocalOverride<Category[]>('categories', defaultCategories);
  return local && local.length > 0 ? local : defaultCategories;
}

export async function fetchAllCategoriesAdmin(): Promise<Category[]> {
  const client = getClient();
  if (isSupabaseConfigured() && client) {
    try {
      const { data, error } = await client
        .from('categories')
        .select('*')
        .order('sort_order', { ascending: true });

      if (!error && data && data.length > 0) {
        setLocalOverride('categories', data);
        return data as Category[];
      }
    } catch (e) {
      console.warn('Falling back to local categories for admin', e);
    }
  }
  const local = getLocalOverride<Category[]>('categories', defaultCategories);
  return local && local.length > 0 ? local : defaultCategories;
}

export async function fetchProducts(): Promise<Product[]> {
  const client = getClient();
  const allCategories = await fetchCategories();

  if (isSupabaseConfigured() && client) {
    try {
      const { data, error } = await client
        .from('products')
        .select(`
          *,
          category:categories(*),
          images:product_images(*),
          highlights:product_highlights(*)
        `)
        .eq('published', true)
        .order('sort_order', { ascending: true });

      if (!error && data) {
        data.forEach((p: any) => {
          if (Array.isArray(p.images)) {
            p.images.sort((a: any, b: any) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
          }
          if (Array.isArray(p.highlights)) {
            p.highlights.sort((a: any, b: any) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
          }
        });
        const enriched = enrichProductsWithCategories(data as Product[], allCategories);
        setLocalOverride('products', enriched);
        return enriched;
      }
      if (error) {
        console.error('fetchProducts Supabase error:', error);
      }
    } catch (e) {
      console.warn('Falling back to default products', e);
    }
  }

  const local = getLocalOverride<Product[]>('products', defaultProducts);
  return enrichProductsWithCategories(local, allCategories);
}

export async function fetchAllProductsAdmin(): Promise<Product[]> {
  const client = getClient();
  const allCategories = await fetchAllCategoriesAdmin();

  if (isSupabaseConfigured() && client) {
    try {
      const { data, error } = await client
        .from('products')
        .select(`
          *,
          category:categories(*),
          images:product_images(*),
          highlights:product_highlights(*)
        `)
        .order('sort_order', { ascending: true });

      if (!error && data) {
        data.forEach((p: any) => {
          if (Array.isArray(p.images)) {
            p.images.sort((a: any, b: any) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
          }
          if (Array.isArray(p.highlights)) {
            p.highlights.sort((a: any, b: any) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
          }
        });
        const enriched = enrichProductsWithCategories(data as Product[], allCategories);
        setLocalOverride('products', enriched);
        return enriched;
      }
      if (error) {
        console.error('fetchAllProductsAdmin Supabase error:', error);
      }
    } catch (e) {
      console.warn('Falling back to local products for admin', e);
    }
  }

  const local = getLocalOverride<Product[]>('products', defaultProducts);
  return enrichProductsWithCategories(local, allCategories);
}

export async function fetchProductBySlug(slug: string): Promise<Product | null> {
  if (!slug) return null;

  const normalizedSlug = slug.trim().toLowerCase();
  const client = getClient();
  const allCategories = await fetchCategories();

  if (isSupabaseConfigured() && client) {
    try {
      const { data, error } = await client
        .from('products')
        .select(`
          *,
          category:categories(*),
          images:product_images(*),
          highlights:product_highlights(*)
        `)
        .ilike('slug', normalizedSlug)
        .eq('published', true)
        .maybeSingle();

      if (!error && data) {
        if (Array.isArray(data.images)) {
          data.images.sort((a: any, b: any) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
        }
        if (Array.isArray(data.highlights)) {
          data.highlights.sort((a: any, b: any) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
        }
        const [enriched] = enrichProductsWithCategories([data as Product], allCategories);
        return enriched;
      }
      if (error) {
        console.error('fetchProductBySlug Supabase error:', error);
      }
    } catch (e) {
      console.warn('Falling back for fetchProductBySlug', e);
    }
  }

  const products = await fetchProducts();
  const product = products.find((p) => p.slug?.toLowerCase() === normalizedSlug);
  return product || null;
}

export async function fetchHomepageContent(): Promise<HomepageContent> {
  const client = getClient();
  if (isSupabaseConfigured() && client) {
    try {
      const { data, error } = await client
        .from('homepage_content')
        .select('*')
        .eq('id', 'default')
        .single();

      if (!error && data) {
        return data as HomepageContent;
      }
    } catch (e) {
      console.warn('Falling back to default homepage content', e);
    }
  }
  return getLocalOverride('homepage_content', defaultHomepageContent);
}

export async function fetchAboutContent(): Promise<AboutContent> {
  const client = getClient();
  if (isSupabaseConfigured() && client) {
    try {
      const { data, error } = await client
        .from('about_content')
        .select('*')
        .eq('id', 'default')
        .single();

      if (!error && data) {
        return data as AboutContent;
      }
    } catch (e) {
      console.warn('Falling back to default about content', e);
    }
  }
  return getLocalOverride('about_content', defaultAboutContent);
}

export async function fetchQualityContent(): Promise<QualityContent> {
  const client = getClient();
  if (isSupabaseConfigured() && client) {
    try {
      const { data, error } = await client
        .from('quality_content')
        .select('*')
        .eq('id', 'default')
        .single();

      if (!error && data) {
        return data as QualityContent;
      }
    } catch (e) {
      console.warn('Falling back to default quality content', e);
    }
  }
  return getLocalOverride('quality_content', defaultQualityContent);
}

export async function fetchContactSettings(): Promise<ContactSettings> {
  const client = getClient();
  if (isSupabaseConfigured() && client) {
    try {
      const { data, error } = await client
        .from('contact_settings')
        .select('*')
        .eq('id', 'default')
        .single();

      if (!error && data) {
        return data as ContactSettings;
      }
    } catch (e) {
      console.warn('Falling back to default contact settings', e);
    }
  }
  return getLocalOverride('contact_settings', defaultContactSettings);
}

export async function fetchSiteSettings(): Promise<SiteSettings> {
  const client = getClient();
  if (isSupabaseConfigured() && client) {
    try {
      const { data, error } = await client
        .from('site_settings')
        .select('*')
        .eq('id', 'default')
        .single();

      if (!error && data) {
        return data as SiteSettings;
      }
    } catch (e) {
      console.warn('Falling back to default site settings', e);
    }
  }
  return getLocalOverride('site_settings', defaultSiteSettings);
}

/* ========================================================
   SAVE / UPDATE MUTATIONS FOR ADMIN CMS
======================================================== */

export async function saveHomepageContent(content: HomepageContent): Promise<boolean> {
  setLocalOverride('homepage_content', content);
  const client = getClient();
  if (isSupabaseConfigured() && client) {
    try {
      const { error } = await client
        .from('homepage_content')
        .upsert({ ...content, id: 'default', updated_at: new Date().toISOString() });
      if (error) throw error;
    } catch (e) {
      console.error('Supabase update failed:', e);
      return false;
    }
  }
  return true;
}

export async function saveAboutContent(content: AboutContent): Promise<boolean> {
  setLocalOverride('about_content', content);
  const client = getClient();
  if (isSupabaseConfigured() && client) {
    try {
      const { error } = await client
        .from('about_content')
        .upsert({ ...content, id: 'default', updated_at: new Date().toISOString() });
      if (error) throw error;
    } catch (e) {
      console.error('Supabase update failed:', e);
      return false;
    }
  }
  return true;
}

export async function saveQualityContent(content: QualityContent): Promise<boolean> {
  setLocalOverride('quality_content', content);
  const client = getClient();
  if (isSupabaseConfigured() && client) {
    try {
      const { error } = await client
        .from('quality_content')
        .upsert({ ...content, id: 'default', updated_at: new Date().toISOString() });
      if (error) throw error;
    } catch (e) {
      console.error('Supabase update failed:', e);
      return false;
    }
  }
  return true;
}

export async function saveContactSettings(settings: ContactSettings): Promise<boolean> {
  setLocalOverride('contact_settings', settings);
  const client = getClient();
  if (isSupabaseConfigured() && client) {
    try {
      const { error } = await client
        .from('contact_settings')
        .upsert({ ...settings, id: 'default', updated_at: new Date().toISOString() });
      if (error) throw error;
    } catch (e) {
      console.error('Supabase update failed:', e);
      return false;
    }
  }
  return true;
}

export async function saveSiteSettings(settings: SiteSettings): Promise<boolean> {
  setLocalOverride('site_settings', settings);
  const client = getClient();
  if (isSupabaseConfigured() && client) {
    try {
      const { error } = await client
        .from('site_settings')
        .upsert({ ...settings, id: 'default', updated_at: new Date().toISOString() });
      if (error) throw error;
    } catch (e) {
      console.error('Supabase update failed:', e);
      return false;
    }
  }
  return true;
}

export async function saveProduct(product: Product): Promise<SaveResult> {
  if (!product) {
    return { success: false, error: 'No product data provided.' };
  }

  const title = product.title?.trim();
  if (!title) {
    return { success: false, error: 'Product title is required.' };
  }

  const description = product.description?.trim();
  if (!description) {
    return { success: false, error: 'Product description is required.' };
  }

  // Preserve existing slug unless empty or placeholder, otherwise auto-generate from title
  const isPlaceholderSlug = !product.slug || product.slug.startsWith('new-commodity-');
  const slug = (!isPlaceholderSlug && product.slug?.trim())
    ? product.slug.toLowerCase().trim().replace(/[^a-z0-9-_]/g, '-')
    : generateSlug(title);

  const productId = isValidUUID(product.id) ? product.id : generateUUID();

  // Resolve matching category object so embedded product.category is always up to date
  const allCategories = await fetchAllCategoriesAdmin();
  let matchedCategory = allCategories.find((c) => {
    const target = product.category_id?.trim().toLowerCase();
    return target && (c.id.toLowerCase() === target || c.slug.toLowerCase() === target);
  });

  if (!matchedCategory && product.category) {
    matchedCategory = allCategories.find((c) => {
      const catId = product.category?.id?.trim().toLowerCase();
      const catSlug = product.category?.slug?.trim().toLowerCase();
      return (catId && c.id.toLowerCase() === catId) || (catSlug && c.slug.toLowerCase() === catSlug);
    });
  }

  const validCategoryId = matchedCategory
    ? matchedCategory.id
    : (isValidUUID(product.category_id) ? product.category_id : null);

  const normalizedProduct: Product = {
    ...product,
    id: productId,
    category_id: validCategoryId || undefined,
    category: matchedCategory || product.category,
    title,
    slug,
    description,
  };

  // Synchronize to Supabase database if configured
  const client = getClient();
  if (isSupabaseConfigured() && client) {
    try {
      const productRow = {
        id: productId,
        category_id: validCategoryId,
        title,
        slug,
        tagline: product.tagline?.trim() || null,
        description,
        applications: product.applications?.trim() || null,
        grade: product.grade?.trim() || null,
        moq: product.moq?.trim() || null,
        certifications: product.certifications?.trim() || null,
        packaging: product.packaging?.trim() || null,
        featured: Boolean(product.featured),
        published: Boolean(product.published),
        sort_order: typeof product.sort_order === 'number' ? product.sort_order : 0,
        seo_title: product.seo_title?.trim() || null,
        seo_description: product.seo_description?.trim() || null,
        updated_at: new Date().toISOString(),
      };

      const { error: prodError } = await client
        .from('products')
        .upsert(productRow, { onConflict: 'id' });

      if (prodError) {
        console.error('Supabase save product error:', prodError);
        if (prodError.message?.includes('duplicate key') || prodError.message?.includes('unique constraint')) {
          return { success: false, error: 'A product with this URL slug already exists. Please adjust the title.' };
        }
        return { success: false, error: `Cloud database update failed: ${prodError.message}` };
      }

      // Synchronize product images
      await client.from('product_images').delete().eq('product_id', productId);
      const rawImages = product.images || [];
      const imagesToInsert = rawImages
        .filter((img) => img.image_url && img.image_url.trim() !== '')
        .map((img, idx) => ({
          product_id: productId,
          image_url: img.image_url.trim(),
          alt_text: img.alt_text?.trim() || title,
          sort_order: typeof img.sort_order === 'number' ? img.sort_order : idx + 1,
        }));

      if (imagesToInsert.length > 0) {
        const { error: insImgErr } = await client.from('product_images').insert(imagesToInsert);
        if (insImgErr) {
          console.error('Supabase insert product_images error:', insImgErr);
          return { success: false, error: `Failed to save product images: ${insImgErr.message}` };
        }
      }

      // Synchronize product highlights
      await client.from('product_highlights').delete().eq('product_id', productId);
      const rawHighlights = product.highlights || [];
      const highlightsToInsert = rawHighlights
        .filter((h) => h.label && h.label.trim() !== '' && h.value && h.value.trim() !== '')
        .map((h, idx) => ({
          product_id: productId,
          label: h.label.trim(),
          value: h.value.trim(),
          sort_order: typeof h.sort_order === 'number' ? h.sort_order : idx + 1,
        }));

      if (highlightsToInsert.length > 0) {
        const { error: insHighErr } = await client.from('product_highlights').insert(highlightsToInsert);
        if (insHighErr) {
          console.error('Supabase insert product_highlights error:', insHighErr);
          return { success: false, error: `Failed to save product highlights: ${insHighErr.message}` };
        }
      }
    } catch (e: any) {
      console.error('Supabase saveProduct failed with exception:', e);
      return { success: false, error: `Database error: ${e?.message || 'Failed to save product'}` };
    }
  }

  // Update local override cache
  const localProducts = getLocalOverride<Product[]>('products', defaultProducts);
  const existingIdx = localProducts.findIndex((p) => p.id === productId);
  let updatedProducts: Product[];
  if (existingIdx >= 0) {
    updatedProducts = [...localProducts];
    updatedProducts[existingIdx] = normalizedProduct;
  } else {
    updatedProducts = [normalizedProduct, ...localProducts];
  }
  setLocalOverride('products', updatedProducts);

  return { success: true };
}

export async function deleteProduct(productId: string): Promise<SaveResult> {
  if (!productId) {
    return { success: false, error: 'Product ID is required for deletion.' };
  }

  // 1. Remove from local override cache immediately
  const localProducts = getLocalOverride<Product[]>('products', defaultProducts);
  const updatedProducts = localProducts.filter((p) => p.id !== productId);
  setLocalOverride('products', updatedProducts);

  // 2. Remove from Supabase if connected
  const client = getClient();
  if (isSupabaseConfigured() && client) {
    try {
      const { error } = await client.from('products').delete().eq('id', productId);
      if (error) {
        console.error('Supabase deleteProduct error:', error);
        return { success: false, error: `Cloud database deletion failed: ${error.message}` };
      }
    } catch (e: any) {
      console.error('Supabase deleteProduct failed with exception:', e);
      return { success: false, error: `Database error: ${e?.message || 'Delete failed'}` };
    }
  }

  return { success: true };
}

export async function saveCategory(category: Category): Promise<SaveResult> {
  if (!category || !category.name?.trim()) {
    return { success: false, error: 'Category name is required.' };
  }

  const catId = isValidUUID(category.id) ? category.id : generateUUID();
  const rawSlug = category.slug?.trim() || category.name.trim();
  const sanitizedSlug = rawSlug
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '') || `sector-${Date.now().toString().slice(-4)}`;

  const normalizedCategory: Category = {
    ...category,
    id: catId,
    name: category.name.trim(),
    slug: sanitizedSlug,
    description: category.description?.trim() || '',
    image_url: category.image_url?.trim() || undefined,
    published: typeof category.published === 'boolean' ? category.published : true,
    sort_order: typeof category.sort_order === 'number' ? category.sort_order : 0,
  };

  const currentCategories = await fetchAllCategoriesAdmin();
  const slugConflict = currentCategories.find(
    (c) => c.id !== catId && c.slug?.toLowerCase() === sanitizedSlug
  );
  if (slugConflict) {
    return {
      success: false,
      error: `A category with slug "${sanitizedSlug}" already exists ("${slugConflict.name}"). Please choose a unique slug.`,
    };
  }

  // 1. Sync to Supabase cloud database FIRST if connected
  const client = getClient();
  if (isSupabaseConfigured() && client) {
    try {
      const categoryRow = {
        id: catId,
        name: normalizedCategory.name,
        slug: normalizedCategory.slug,
        description: normalizedCategory.description || null,
        image_url: normalizedCategory.image_url || null,
        published: normalizedCategory.published,
        sort_order: normalizedCategory.sort_order,
      };

      const existsLocally = currentCategories.some((c) => c.id === catId);
      let savedRows: any[] | null = null;

      if (existsLocally) {
        const { data: updatedRows, error: updateErr } = await client
          .from('categories')
          .update({
            name: categoryRow.name,
            slug: categoryRow.slug,
            description: categoryRow.description,
            image_url: categoryRow.image_url,
            published: categoryRow.published,
            sort_order: categoryRow.sort_order,
          })
          .eq('id', catId)
          .select();

        if (updateErr) {
          console.error('Supabase update category failed:', updateErr);
          if (updateErr.message?.includes('duplicate key') || updateErr.message?.includes('unique constraint')) {
            return { success: false, error: 'A category with this URL slug already exists. Please choose a unique slug.' };
          }
          return { success: false, error: `Cloud database update failed: ${updateErr.message}` };
        }
        savedRows = updatedRows;
      }

      if (!savedRows || savedRows.length === 0) {
        const { data: upsertedRows, error: upsertErr } = await client
          .from('categories')
          .upsert(categoryRow, { onConflict: 'id' })
          .select();

        if (upsertErr) {
          console.error('Supabase saveCategory failed:', upsertErr);
          if (upsertErr.message?.includes('duplicate key') || upsertErr.message?.includes('unique constraint')) {
            return { success: false, error: 'A category with this URL slug already exists. Please choose a unique slug.' };
          }
          return { success: false, error: `Cloud database save failed: ${upsertErr.message}` };
        }

        if (!upsertedRows || upsertedRows.length === 0) {
          return {
            success: false,
            error: 'Database did not confirm saving the category. Please check your Supabase permissions (RLS policies).',
          };
        }
      }
    } catch (e: any) {
      console.error('Supabase saveCategory failed with exception:', e);
      return {
        success: false,
        error: `Database error: ${e?.message || 'Failed to save category to cloud database.'}`,
      };
    }
  }

  // 2. Update local categories override cache
  const existingIdx = currentCategories.findIndex((c) => c.id === catId);
  let updatedCategories: Category[];
  if (existingIdx >= 0) {
    updatedCategories = [...currentCategories];
    updatedCategories[existingIdx] = normalizedCategory;
  } else {
    updatedCategories = [...currentCategories, normalizedCategory];
  }
  const savedLocally = setLocalOverride('categories', updatedCategories);
  if (!savedLocally && !isSupabaseConfigured()) {
    return {
      success: false,
      error: 'Unable to save category locally (browser storage full). Please connect Supabase or clear unused data.',
    };
  }

  // 3. Cascade update to all local products that belong to this category
  const localProducts = getLocalOverride<Product[]>('products', defaultProducts);
  const updatedLocalProducts = localProducts.map((p) => {
    if (p.category_id === catId || p.category?.id === catId) {
      return {
        ...p,
        category_id: catId,
        category: normalizedCategory,
      };
    }
    return p;
  });
  setLocalOverride('products', updatedLocalProducts);

  return { success: true };
}

export async function deleteCategory(categoryId: string): Promise<SaveResult> {
  if (!categoryId) {
    return { success: false, error: 'Category ID is required.' };
  }

  // 1. Delete from Supabase FIRST if connected
  const client = getClient();
  if (isSupabaseConfigured() && client) {
    try {
      const { error } = await client.from('categories').delete().eq('id', categoryId);
      if (error) {
        console.error('Supabase deleteCategory failed:', error);
        return { success: false, error: `Cloud database deletion failed: ${error.message}` };
      }
    } catch (e: any) {
      console.error('Supabase deleteCategory failed with exception:', e);
      return { success: false, error: `Database error: ${e?.message || 'Delete failed'}` };
    }
  }

  // 2. Remove from local categories override
  const currentCategories = getLocalOverride<Category[]>('categories', defaultCategories);
  const updatedCategories = currentCategories.filter((c) => c.id !== categoryId);
  setLocalOverride('categories', updatedCategories);

  // 3. Cascade delete from local products
  const localProducts = getLocalOverride<Product[]>('products', defaultProducts);
  const updatedLocalProducts = localProducts.map((p) => {
    if (p.category_id === categoryId || p.category?.id === categoryId) {
      const { category, ...rest } = p;
      return { ...rest, category_id: undefined, category: undefined };
    }
    return p;
  });
  setLocalOverride('products', updatedLocalProducts);

  return { success: true };
}

export async function uploadProductImage(file: File): Promise<string> {
  if (!file) {
    throw new Error('No file provided for upload.');
  }

  const client = getClient();
  if (isSupabaseConfigured() && client) {
    try {
      const fileExt = file.name.split('.').pop()?.toLowerCase() || 'jpg';
      const cleanFileName = `${Date.now()}-${Math.random().toString(36).substring(2, 8)}.${fileExt}`;
      const filePath = `products/${cleanFileName}`;

      const { data, error } = await client.storage
        .from('product-images')
        .upload(filePath, file, {
          cacheControl: '3600',
          upsert: true,
        });

      if (!error && data) {
        const { data: publicData } = client.storage
          .from('product-images')
          .getPublicUrl(filePath);

        if (publicData?.publicUrl) {
          return publicData.publicUrl;
        }
      }
      if (error) {
        console.warn('Storage upload error, falling back to local data URL:', error.message);
      }
    } catch (e) {
      console.warn('Supabase storage upload failed, using local file reader', e);
    }
  }

  // Local DataURL fallback (for offline, local demo, and immediate rendering)
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = (error) => reject(error);
    reader.readAsDataURL(file);
  });
}

