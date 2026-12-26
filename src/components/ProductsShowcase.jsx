import React, { useEffect, useState } from 'react';
import { ArrowUpRight, Package } from 'lucide-react';
import { PRODUCTS_EVENT, getStoredProducts, syncProductsFromCloud, watchProducts } from '../lib/productStore';

// "Introducing our products" on the About page. Products are managed by admin
// in the Products module; only published ones are shown.
export const ProductsShowcase = () => {
  const [products, setProducts] = useState(() => getStoredProducts());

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

  const visible = products.filter((p) => p.isPublished !== false);
  if (visible.length === 0) return null;

  return (
    <div className="space-y-8">
      <div className="max-w-3xl mx-auto text-center space-y-4">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-bold tracking-wide shadow-sm">
          <Package className="w-3.5 h-3.5" />
          <span>OUR PRODUCTS</span>
        </div>
        <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
          Introducing our <span className="text-gradient">products</span>
        </h2>
        <p className="text-sm sm:text-base text-slate-600">
          Products built and run by Sakith Harvan Technologies.
        </p>
      </div>

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((p) => (
          <a
            key={p.id}
            href={p.pageUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="product-card group flex flex-col bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <div className="aspect-[16/9] bg-slate-100 overflow-hidden">
              {p.imageUrl ? (
                <img
                  src={p.imageUrl}
                  alt={p.title}
                  loading="lazy"
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-slate-400">
                  <Package className="w-10 h-10" />
                </div>
              )}
            </div>
            <div className="flex-1 flex flex-col p-5 space-y-2">
              <h3 className="text-lg font-bold text-slate-900">{p.title}</h3>
              <p className="flex-1 text-sm text-slate-600 leading-relaxed">{p.description}</p>
              <span className="inline-flex items-center gap-1.5 pt-2 text-sm font-bold text-blue-700">
                Visit product
                <ArrowUpRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </span>
            </div>
          </a>
        ))}
      </div>
    </div>
  );
};

export default ProductsShowcase;
