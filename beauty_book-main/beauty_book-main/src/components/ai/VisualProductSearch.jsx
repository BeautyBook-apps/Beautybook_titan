import BeautyImage from '@/components/ui/BeautyImage';
import { ArrowRight, Camera, Loader2, Search, Store, X } from 'lucide-react';
import { productImageUrl, searchProductsByImage } from '@/lib/visualProductSearch';
import { useRef, useState } from 'react';

export default function VisualProductSearch({
  catalog = [],
  onSelect,
  onOpenBoutique,
  initialImage = '',
  label = 'Rechercher une correspondance dans la boutique',
  allowUpload = true,
}) {
  const inputRef = useRef(null);
  const [loading, setLoading] = useState(false);
  const [matches, setMatches] = useState([]);
  const [detectedItems, setDetectedItems] = useState([]);
  const [error, setError] = useState('');
  const canImport = allowUpload && !initialImage;

  async function search(file) {
    if (!file) return;
    setLoading(true);
    setError('');
    setMatches([]);
    try {
      const result = await searchProductsByImage(file, catalog);
      setDetectedItems(result.detectedItems);
      setMatches(result.products);
    } catch (err) {
      setDetectedItems([]);
      setError(err.message || 'La recherche par image est momentanément indisponible.');
    } finally {
      setLoading(false);
    }
  }

  async function searchImageUrl(url) {
    if (!url || loading) return;
    setLoading(true);
    setError('');
    setMatches([]);
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error('Cette image ne peut pas être analysée depuis la boutique.');
      const blob = await response.blob();
      const file = new File([blob], 'beautybook-reference.jpg', { type: blob.type || 'image/jpeg' });
      const result = await searchProductsByImage(file, catalog);
      setDetectedItems(result.detectedItems);
      setMatches(result.products);
    } catch (err) {
      setDetectedItems([]);
      setError(err.message || 'La recherche par image est momentanément indisponible.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-2">
      {canImport && <>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={event => { search(event.target.files?.[0]); event.target.value = ''; }}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={loading}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-primary/40 bg-primary/5 px-3 py-2 text-[11px] font-black text-primary transition hover:bg-primary/10 disabled:cursor-wait disabled:opacity-70"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
          {loading ? 'Recherche des correspondances…' : label}
        </button>
      </>}
      {detectedItems.length > 0 && (
        <p className="text-[10px] font-medium text-gray-500">
          Détecté : {detectedItems.map(item => [item.type, item.color].filter(Boolean).join(' ')).join(' · ')}
        </p>
      )}
      {error && <p role="alert" className="text-[10px] font-medium text-red-500">{error}</p>}
      {matches.length > 0 && (
        <div className="rounded-2xl border border-gray-100 bg-white p-2.5 shadow-sm">
          <div className="mb-2 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-gray-400">
            <Search className="h-3.5 w-3.5" /> Articles similaires
          </div>
          <div className="grid grid-cols-3 gap-2">
            {matches.slice(0, 6).map(product => {
              const image = productImageUrl(product);
              return (
                <button
                  type="button"
                  key={product.id}
                  onClick={() => onSelect?.(product)}
                  className="overflow-hidden rounded-xl border border-gray-100 bg-gray-50 text-left transition hover:border-primary active:scale-[0.98]"
                >
                  <BeautyImage src={image} alt={product.name || product.title || ''} className="aspect-square w-full object-cover" />
                  <span className="block p-1.5">
                    <span className="block truncate text-[10px] font-black text-gray-800">{product.name || product.title || 'Produit'}</span>
                    <span className="mt-0.5 block truncate text-[9px] text-gray-400">{product._visualScore > 0 ? 'Correspondance' : 'Suggestion proche'}</span>
                  </span>
                </button>
              );
            })}
          </div>
          {onOpenBoutique && (
            <button
              type="button"
              onClick={() => onOpenBoutique({ products: matches, detectedItems })}
              className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-3 py-2 text-[11px] font-black text-white shadow-sm shadow-primary/25 transition active:scale-[0.98]"
            >
              <Store className="h-4 w-4" /> Voir toutes les correspondances dans la boutique <ArrowRight className="h-4 w-4" />
            </button>
          )}
          <button type="button" onClick={() => { setMatches([]); setDetectedItems([]); }} className="mt-2 flex items-center gap-1 text-[10px] font-bold text-gray-400 hover:text-gray-600">
            <X className="h-3 w-3" /> Effacer les résultats
          </button>
        </div>
      )}
      {initialImage && matches.length === 0 && !loading && (
        <button
          type="button"
          onClick={() => searchImageUrl(initialImage)}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-primary/30 bg-primary/5 px-3 py-2 text-[11px] font-black text-primary transition hover:bg-primary/10 active:scale-[0.98]"
        >
          <Search className="h-4 w-4" /> Rechercher les produits correspondants à cette image
        </button>
      )}
    </div>
  );
}
