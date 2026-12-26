import React, { useEffect, useState } from 'react';
import {
  Package, Plus, Edit3, Trash2, X, Save, ArrowUp, ArrowDown, ExternalLink, Eye, EyeOff, Loader2, Upload, Link2
} from 'lucide-react';
import {
  PRODUCTS_EVENT,
  DESCRIPTION_LIMIT,
  getStoredProducts,
  syncProductsFromCloud,
  watchProducts,
  saveProduct,
  deleteProduct,
  moveProduct,
  validateProduct,
  compressImageFile
} from '../../lib/productStore';
import { confirmAction, notify } from '../../lib/uiDialogs';

const EMPTY = { title: '', description: '', imageUrl: '', pageUrl: '', isPublished: true, imageMode: 'upload' };

// Admin: products shown on the About page under "Introducing our products".
export const AdminProductsManagement = () => {
  const [products, setProducts] = useState(() => getStoredProducts());
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    const onUpdate = (e) => setProducts(Array.isArray(e.detail) ? e.detail : getStoredProducts());
    window.addEventListener(PRODUCTS_EVENT, onUpdate);
    syncProductsFromCloud();
    const stop = watchProducts();
    return () => {
      window.removeEventListener(PRODUCTS_EVENT, onUpdate);
      stop();
    };
  }, []);

  const openNew = () => {
    setFormError('');
    setEditing({ ...EMPTY });
  };
  const openEdit = (p) => {
    setFormError('');
    setEditing({ ...p, imageMode: p.imageUrl?.startsWith('data:image/') ? 'upload' : 'link' });
  };
  const setField = (key, value) => setEditing((prev) => ({ ...prev, [key]: value }));

  const handleImageFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setField('imageUrl', await compressImageFile(file));
    } catch (err) {
      setFormError(err.message);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const problem = validateProduct(editing);
    if (problem) {
      setFormError(problem);
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const { imageMode, ...product } = editing;
      await saveProduct(product);
      setEditing(null);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const run = async (id, action) => {
    setBusyId(id);
    try {
      await action();
    } catch (err) {
      notify(err.message, { title: 'Could not update the product' });
    } finally {
      setBusyId('');
    }
  };

  const handleDelete = async (p) => {
    const ok = await confirmAction(`Delete "${p.title}"? It will be removed from the About page.`, {
      title: 'Delete product',
      confirmLabel: 'Delete',
      danger: true
    });
    if (ok) run(p.id, () => deleteProduct(p.id));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-700">
            <Package className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Products</h2>
            <p className="text-xs text-slate-600">
              Shown on the About page under “Introducing our products”. {products.length} product{products.length === 1 ? '' : 's'}.
            </p>
          </div>
        </div>
        <button
          onClick={openNew}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Add Product
        </button>
      </div>

      {products.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center space-y-2">
          <Package className="w-10 h-10 text-slate-400 mx-auto" />
          <p className="text-sm font-bold text-slate-800">No products yet</p>
          <p className="text-xs text-slate-600">Add a product and it appears on the About page straight away.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {products.map((p, i) => (
            <div key={p.id} className="flex flex-col sm:flex-row gap-4 bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
              <div className="w-full sm:w-40 aspect-[16/9] shrink-0 rounded-xl overflow-hidden bg-slate-100 border border-slate-200">
                {p.imageUrl && <img src={p.imageUrl} alt={p.title} className="w-full h-full object-cover" />}
              </div>
              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base font-bold text-slate-900">{p.title}</h3>
                  {p.isPublished === false ? (
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold">Hidden</span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">Live on About page</span>
                  )}
                </div>
                <p className="text-sm text-slate-600">{p.description}</p>
                <a href={p.pageUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline break-all">
                  {p.pageUrl} <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              </div>
              <div className="flex sm:flex-col items-center gap-1.5 shrink-0">
                {busyId === p.id ? (
                  <Loader2 className="w-5 h-5 text-blue-600 animate-spin" />
                ) : (
                  <>
                    <div className="flex gap-1.5">
                      <IconBtn label="Move up" disabled={i === 0} onClick={() => run(p.id, () => moveProduct(p.id, -1))}><ArrowUp className="w-4 h-4" /></IconBtn>
                      <IconBtn label="Move down" disabled={i === products.length - 1} onClick={() => run(p.id, () => moveProduct(p.id, 1))}><ArrowDown className="w-4 h-4" /></IconBtn>
                    </div>
                    <div className="flex gap-1.5">
                      <IconBtn
                        label={p.isPublished === false ? 'Show on About page' : 'Hide from About page'}
                        onClick={() => run(p.id, () => saveProduct({ ...p, isPublished: p.isPublished === false }))}
                      >
                        {p.isPublished === false ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                      </IconBtn>
                      <IconBtn label="Edit" onClick={() => openEdit(p)}><Edit3 className="w-4 h-4" /></IconBtn>
                      <IconBtn label="Delete" danger onClick={() => handleDelete(p)}><Trash2 className="w-4 h-4" /></IconBtn>
                    </div>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {editing && (
        <div className="sheet-overlay z-[60]">
          <form onSubmit={handleSave} className="sheet-panel bg-white p-6 border border-slate-200 space-y-4" noValidate>
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">{editing.id ? 'Edit Product' : 'Add Product'}</h3>
              <button type="button" onClick={() => setEditing(null)} className="p-1 text-slate-500 hover:text-slate-800 cursor-pointer" aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>

            <Field label="Title">
              <input
                value={editing.title}
                onChange={(e) => setField('title', e.target.value)}
                maxLength={80}
                placeholder="e.g. NexHR Workforce Suite"
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 focus:border-blue-600 outline-none"
              />
            </Field>

            <Field label="Short description" hint={`${editing.description.length}/${DESCRIPTION_LIMIT}`}>
              <textarea
                value={editing.description}
                onChange={(e) => setField('description', e.target.value.slice(0, DESCRIPTION_LIMIT))}
                rows={3}
                placeholder="One or two lines about what the product does."
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 focus:border-blue-600 outline-none resize-none"
              />
            </Field>

            <Field label="Image">
              <div className="flex gap-2 mb-2">
                {[['upload', 'Upload', Upload], ['link', 'Image link', Link2]].map(([mode, text, Icon]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setField('imageMode', mode)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                      editing.imageMode === mode ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-slate-300 text-slate-700'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" /> {text}
                  </button>
                ))}
              </div>
              {editing.imageMode === 'upload' ? (
                <label className="flex items-center justify-center gap-2 w-full px-3 py-3 rounded-lg border border-dashed border-slate-400 text-sm font-semibold text-slate-700 hover:border-blue-600 cursor-pointer">
                  <Upload className="w-4 h-4" /> Choose image (PNG, JPG, WebP, SVG)
                  <input type="file" accept="image/*" onChange={handleImageFile} className="hidden" />
                </label>
              ) : (
                <input
                  value={editing.imageUrl.startsWith('data:') ? '' : editing.imageUrl}
                  onChange={(e) => setField('imageUrl', e.target.value)}
                  placeholder="https://…/product.png"
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 focus:border-blue-600 outline-none"
                />
              )}
              {editing.imageUrl && (
                <div className="mt-2 w-full max-w-xs aspect-[16/9] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                  <img src={editing.imageUrl} alt="Preview" className="w-full h-full object-cover" />
                </div>
              )}
            </Field>

            <Field label="Page URL">
              <input
                value={editing.pageUrl}
                onChange={(e) => setField('pageUrl', e.target.value)}
                placeholder="https://yourproduct.com"
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 focus:border-blue-600 outline-none"
              />
            </Field>

            <label className="flex items-center gap-2 text-sm font-semibold text-slate-800 cursor-pointer">
              <input type="checkbox" checked={editing.isPublished !== false} onChange={(e) => setField('isPublished', e.target.checked)} className="w-4 h-4" />
              Show on the About page
            </label>

            {formError && <p className="text-sm font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{formError}</p>}

            <div className="flex gap-2 pt-2">
              <button type="button" onClick={() => setEditing(null)} className="flex-1 py-2.5 rounded-xl border border-slate-300 text-sm font-bold text-slate-700 cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold cursor-pointer disabled:opacity-60">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {editing.id ? 'Save changes' : 'Add product'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

const Field = ({ label, hint, children }) => (
  <div className="space-y-1.5">
    <div className="flex items-center justify-between">
      <span className="text-xs font-bold text-slate-800">{label}</span>
      {hint && <span className="text-[11px] text-slate-500">{hint}</span>}
    </div>
    {children}
  </div>
);

const IconBtn = ({ label, onClick, disabled, danger, children }) => (
  <button
    type="button"
    title={label}
    aria-label={label}
    disabled={disabled}
    onClick={onClick}
    className={`p-2 rounded-lg border cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
      danger ? 'border-red-200 text-red-700 hover:bg-red-50' : 'border-slate-200 text-slate-700 hover:bg-slate-50'
    }`}
  >
    {children}
  </button>
);

export default AdminProductsManagement;
