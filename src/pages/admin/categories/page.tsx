'use client';

import React, { useState, useEffect } from 'react';
import AdminHeader from '@/components/admin/AdminHeader';
import {
  fetchAllCategoriesAdmin,
  saveCategory,
  deleteCategory,
  generateUUID,
  isValidUUID,
} from '@/lib/supabase';
import { Category } from '@/types/database';
import { Plus, Trash2, Edit, Save, Layers, CheckCircle2, XCircle } from 'lucide-react';

export default function AdminCategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isToastError, setIsToastError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    loadCategories();
  }, []);

  const loadCategories = async () => {
    setLoading(true);
    try {
      const data = await fetchAllCategoriesAdmin();
      setCategories(data);
      if (data.length > 0 && !selectedCategory) {
        setSelectedCategory(data[0]);
      }
    } catch (e) {
      console.error('Failed to load categories:', e);
    } finally {
      setLoading(false);
    }
  };

  const showToast = (msg: string, isError = false) => {
    setToastMessage(msg);
    setIsToastError(isError);
    setTimeout(() => {
      setToastMessage(null);
      setIsToastError(false);
    }, 3800);
  };

  const isSelectedNew = Boolean(
    selectedCategory && !categories.some((c) => c.id === selectedCategory.id)
  );

  const handleAddNew = () => {
    const timestamp = Date.now().toString().slice(-4);
    const newCat: Category = {
      id: generateUUID(),
      name: '',
      slug: `category-${timestamp}`,
      description: '',
      published: true,
      sort_order: categories.length + 1,
    };
    setSelectedCategory(newCat);
  };

  const handleNameChange = (name: string) => {
    if (!selectedCategory) return;
    if (isSelectedNew) {
      const autoSlug = name
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9-_]/g, '-')
        .replace(/-+/g, '-');
      setSelectedCategory({
        ...selectedCategory,
        name,
        slug: autoSlug || selectedCategory.slug,
      });
    } else {
      setSelectedCategory({
        ...selectedCategory,
        name,
      });
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCategory || isSaving) return;

    if (!selectedCategory.name?.trim()) {
      showToast('Category name is required.', true);
      return;
    }

    try {
      setIsSaving(true);
      const rawSlug = selectedCategory.slug?.trim() || selectedCategory.name.trim();
      const sanitizedSlug = rawSlug
        .toLowerCase()
        .replace(/[^a-z0-9-_]/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '') || `category-${Date.now().toString().slice(-4)}`;

      const catToSave: Category = {
        ...selectedCategory,
        id: isValidUUID(selectedCategory.id) ? selectedCategory.id : generateUUID(),
        name: selectedCategory.name.trim(),
        slug: sanitizedSlug,
        description: selectedCategory.description?.trim() || '',
      };

      const result = await saveCategory(catToSave);
      if (!result.success) {
        showToast(result.error || 'Unable to save category.', true);
        return;
      }

      const reloaded = await fetchAllCategoriesAdmin();
      setCategories(reloaded);
      const found =
        reloaded.find((c) => c.id === catToSave.id) ||
        reloaded.find((c) => c.slug === catToSave.slug) ||
        catToSave;
      setSelectedCategory(found);
      showToast('Category saved and updated successfully!');
    } catch (err: any) {
      console.error('Error saving category:', err);
      showToast('Unable to save category. Please try again.', true);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (isSaving) return;
    if (confirm('Are you sure you want to delete this category? Products in this category will become uncategorized.')) {
      try {
        setIsSaving(true);
        const result = await deleteCategory(id);
        if (!result.success) {
          showToast(result.error || 'Unable to delete category.', true);
          return;
        }
        const reloaded = await fetchAllCategoriesAdmin();
        setCategories(reloaded);
        setSelectedCategory(reloaded.length > 0 ? reloaded[0] : null);
        showToast('Category removed successfully.');
      } catch (err: any) {
        console.error('Error deleting category:', err);
        showToast('Unable to delete category.', true);
      } finally {
        setIsSaving(false);
      }
    }
  };

  return (
    <>
      <AdminHeader
        title="Commodity Categories Manager"
        subtitle="Organize export product groups, classifications, and sectors"
      />

      {toastMessage && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-5 py-3 rounded-xl font-extrabold text-sm shadow-xl animate-bounce flex items-center gap-2 ${
            isToastError
              ? 'bg-red-600 text-white border border-red-700'
              : 'bg-gradient-to-r from-brand-green to-brand-lime text-navy-dark shadow-glow-green'
          }`}
        >
          <span>{isToastError ? '✕' : '✓'}</span>
          <span>{toastMessage}</span>
        </div>
      )}

      <main className="p-4 sm:p-8 space-y-6 sm:space-y-8 flex-1 min-w-0">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-stone-900 flex items-center gap-2">
            <Layers className="w-5 h-5 text-brand-green" />
            Categories Portfolio ({categories.length})
          </h2>
          <button
            onClick={handleAddNew}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-green hover:bg-[#984C34] text-white font-extrabold text-xs shadow-md hover:scale-105 active:scale-95 transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>Add Category</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Categories List */}
          <div className="lg:col-span-6 rounded-2xl bg-white border border-stone-200 p-6 shadow-sm space-y-3">
            {loading ? (
              <p className="text-xs text-stone-700 font-medium">Loading categories...</p>
            ) : (
              <>
                {/* Highlight newly created unsaved category if active */}
                {isSelectedNew && selectedCategory && (
                  <div
                    onClick={() => setSelectedCategory(selectedCategory)}
                    className="p-4 rounded-xl cursor-pointer flex items-center justify-between transition-all bg-amber-500/10 border-2 border-brand-green shadow-sm animate-pulse"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-bold text-stone-900">
                          {selectedCategory.name || 'New Category (Unsaved)'}
                        </h4>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-brand-green text-white font-extrabold uppercase shadow-sm">
                          Draft
                        </span>
                      </div>
                      <p className="text-xs text-stone-700 font-medium mt-0.5">
                        Slug: {selectedCategory.slug}
                      </p>
                    </div>
                    <span className="text-xs font-bold text-brand-green">Editing now →</span>
                  </div>
                )}

                <div className="divide-y divide-stone-200">
                  {categories.map((c) => (
                    <div
                      key={c.id}
                      onClick={() => setSelectedCategory(c)}
                      className={`py-4 px-3 rounded-xl cursor-pointer flex items-center justify-between transition-colors ${
                        selectedCategory?.id === c.id && !isSelectedNew
                          ? 'bg-stone-50 border border-brand-green/40 shadow-sm'
                          : 'hover:bg-stone-50/60'
                      }`}
                    >
                      <div className="min-w-0 pr-3">
                        <h4 className="text-sm font-bold text-stone-900 truncate">{c.name}</h4>
                        <p className="text-xs text-stone-700 font-medium mt-0.5 truncate">
                          {c.description || `/${c.slug}`}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase shadow-sm ${
                            c.published
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-300'
                              : 'bg-stone-100 text-stone-700 border border-stone-300'
                          }`}
                        >
                          {c.published ? 'Active' : 'Draft'}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDelete(c.id);
                          }}
                          className="p-1.5 text-stone-400 hover:text-red-600 transition-colors"
                          title="Delete Category"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {categories.length === 0 && !isSelectedNew && (
                  <div className="text-center py-8 space-y-3">
                    <p className="text-sm text-stone-600">No categories found.</p>
                    <button
                      onClick={handleAddNew}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-green text-white text-xs font-bold"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Create First Category</span>
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Category Edit / Create Form */}
          {selectedCategory && (
            <div className="lg:col-span-6 rounded-2xl bg-white border border-stone-200 p-6 shadow-sm">
              <form onSubmit={handleSave} className="space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-stone-200">
                  <h3 className="text-sm font-extrabold text-stone-900">
                    {isSelectedNew ? 'Create New Category' : `Edit Category: ${selectedCategory.name}`}
                  </h3>
                  <div className="flex items-center gap-2">
                    {isSelectedNew && categories.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedCategory(categories[0])}
                        className="px-3 py-1.5 rounded-xl border border-stone-300 text-stone-700 hover:bg-stone-50 font-bold text-xs transition-all"
                      >
                        Cancel
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={isSaving}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-green hover:bg-[#984C34] text-white font-extrabold text-xs shadow-md hover:scale-105 active:scale-95 transition-all disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{isSaving ? 'Saving...' : 'Save Category'}</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-stone-900 uppercase tracking-wider mb-1">
                    Category Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Spices & Seasonings, Grains & Pulses"
                    value={selectedCategory.name}
                    onChange={(e) => handleNameChange(e.target.value)}
                    className="admin-field w-full py-2.5 px-3.5 rounded-xl bg-white border border-[#CBD5E1] text-[#17212B] placeholder:text-[#64748B] text-sm focus:outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20"
                  />
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-stone-900 uppercase tracking-wider mb-1">
                    Slug (URL identifier) *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. spices-seasonings"
                    value={selectedCategory.slug}
                    onChange={(e) =>
                      setSelectedCategory({ ...selectedCategory, slug: e.target.value })
                    }
                    className="admin-field w-full py-2.5 px-3.5 rounded-xl bg-white border border-[#CBD5E1] text-[#17212B] text-xs font-mono focus:outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20"
                  />
                  <p className="text-[11px] text-stone-500 mt-1">
                    Unique URL-safe path name for this category.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-stone-900 uppercase tracking-wider mb-1">
                    Description
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Brief description of commodities grouped in this category"
                    value={selectedCategory.description || ''}
                    onChange={(e) =>
                      setSelectedCategory({ ...selectedCategory, description: e.target.value })
                    }
                    className="admin-field w-full py-2.5 px-3.5 rounded-xl bg-white border border-[#CBD5E1] text-[#17212B] placeholder:text-[#64748B] text-sm focus:outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20"
                  />
                </div>

                <div className="flex items-center justify-between pt-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedCategory.published}
                      onChange={(e) =>
                        setSelectedCategory({ ...selectedCategory, published: e.target.checked })
                      }
                      className="w-4 h-4 rounded text-brand-green"
                    />
                    <span className="text-xs font-bold text-stone-900">Active in Catalogue</span>
                  </label>

                  <span className="text-xs text-stone-700 font-medium">
                    Sort Order: {selectedCategory.sort_order}
                  </span>
                </div>
              </form>
            </div>
          )}
        </div>
      </main>
    </>
  );
}
