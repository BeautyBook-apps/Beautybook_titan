import { Check, Download, Expand, Loader2, X } from 'lucide-react';
import { useState } from 'react';
import { saveGeneratedImage } from '@/lib/saveGeneratedImage';

export default function ResultImageActions({ imageUrl, filename = 'beautybook-result.png' }) {
  const [expanded, setExpanded] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloaded, setDownloaded] = useState(false);

  async function download() {
    if (!imageUrl || downloading) return;
    setDownloading(true);
    try {
      await saveGeneratedImage(imageUrl, filename);
      setDownloaded(true);
      window.setTimeout(() => setDownloaded(false), 2200);
    } catch (error) {
      console.error('[BeautyBook] image download failed:', error);
    } finally {
      setDownloading(false);
    }
  }

  return (
    <>
      <div className="absolute right-3 top-3 z-20 flex items-center gap-2">
        <button
          type="button"
          onClick={download}
          disabled={downloading}
          aria-label="Télécharger l’image dans la galerie"
          title="Télécharger dans la galerie"
          className="flex h-10 w-10 items-center justify-center rounded-full border border-white/60 bg-black/55 text-white shadow-lg backdrop-blur-md transition hover:bg-black/75 active:scale-95 disabled:opacity-70"
        >
          {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : downloaded ? <Check className="h-4 w-4" /> : <Download className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={() => setExpanded(true)}
          aria-label="Agrandir l’image"
          title="Agrandir"
          className="flex h-10 w-10 items-center justify-center rounded-full border border-white/60 bg-black/55 text-white shadow-lg backdrop-blur-md transition hover:bg-black/75 active:scale-95"
        >
          <Expand className="h-4 w-4" />
        </button>
      </div>
      {expanded && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center bg-black/90 p-3 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Image agrandie"
          onClick={() => setExpanded(false)}
        >
          <img src={imageUrl} alt="Résultat BeautyBook agrandi" className="max-h-full max-w-full rounded-xl object-contain" onClick={event => event.stopPropagation()} />
          <div className="absolute right-4 top-4 flex items-center gap-2">
            <button type="button" onClick={event => { event.stopPropagation(); download(); }} aria-label="Télécharger l’image" className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-gray-900 shadow-xl active:scale-95">
              {downloaded ? <Check className="h-5 w-5 text-green-600" /> : <Download className="h-5 w-5" />}
            </button>
            <button type="button" onClick={() => setExpanded(false)} aria-label="Fermer l’image agrandie" className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-gray-900 shadow-xl active:scale-95">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
