import { Check, Download, Expand, Loader2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { saveGeneratedImage } from '@/lib/saveGeneratedImage';

export default function ResultImageActions({ imageUrl, beforeImage = '', filename = 'beautybook-result.png' }) {
  const [expanded, setExpanded] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [comparePos, setComparePos] = useState(50);
  const [dragging, setDragging] = useState(false);
  const compareRef = useRef(null);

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

  function moveCompare(clientX) {
    if (!compareRef.current) return;
    const rect = compareRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(clientX - rect.left, rect.width));
    setComparePos(Math.round((x / rect.width) * 100));
  }

  useEffect(() => {
    if (!expanded) return undefined;
    const onKeyDown = event => {
      if (event.key === 'Escape') setExpanded(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [expanded]);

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
      {expanded && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[2147483647] h-[100dvh] w-[100vw] overflow-hidden bg-black"
          role="dialog"
          aria-modal="true"
          aria-label={beforeImage ? 'Comparaison avant après en plein écran' : 'Image agrandie'}
          onClick={() => setExpanded(false)}
        >
          <div
            ref={compareRef}
            className="absolute inset-0 cursor-col-resize select-none touch-none"
            onClick={event => event.stopPropagation()}
            onMouseDown={event => { setDragging(true); moveCompare(event.clientX); }}
            onMouseMove={event => { if (dragging) moveCompare(event.clientX); }}
            onMouseUp={() => setDragging(false)}
            onMouseLeave={() => setDragging(false)}
            onTouchStart={event => { setDragging(true); moveCompare(event.touches[0].clientX); }}
            onTouchMove={event => { if (dragging) moveCompare(event.touches[0].clientX); }}
            onTouchEnd={() => setDragging(false)}
          >
            <img src={imageUrl} alt="Résultat BeautyBook agrandi" className="absolute inset-0 h-full w-full object-cover" />
            {beforeImage && (
              <div className="absolute inset-0 overflow-hidden" style={{ clipPath: `inset(0 ${100 - comparePos}% 0 0)` }}>
                <img src={beforeImage} alt="Image originale agrandie" className="absolute inset-0 h-full w-full object-cover" />
              </div>
            )}
            {beforeImage && <>
              <div className="absolute inset-y-0 z-10 w-0.5 bg-white shadow-[0_0_10px_rgba(0,0,0,0.65)]" style={{ left: `${comparePos}%` }}>
                <div className="absolute left-1/2 top-1/2 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-primary bg-white shadow-2xl">
                  <span className="flex items-center gap-0.5 text-primary"><span className="text-lg leading-none">‹</span><span className="text-lg leading-none">›</span></span>
                </div>
              </div>
              <div className="absolute bottom-5 left-5 z-10 rounded-full bg-black/70 px-3 py-1.5 text-[11px] font-black uppercase tracking-wider text-white backdrop-blur-sm">Avant</div>
              <div className="absolute bottom-5 right-5 z-10 rounded-full bg-primary/95 px-3 py-1.5 text-[11px] font-black uppercase tracking-wider text-white shadow-lg">Après</div>
              <p className="absolute bottom-5 left-1/2 z-10 -translate-x-1/2 rounded-full bg-black/45 px-3 py-1.5 text-center text-[10px] font-bold text-white/90 backdrop-blur-sm">Glissez pour comparer</p>
            </>}
            <div className="absolute inset-x-0 top-0 z-20 flex items-center justify-between bg-gradient-to-b from-black/75 to-transparent px-4 pb-8 pt-4 text-white">
              <div>
                <p className="text-[11px] font-black uppercase tracking-[0.18em]">{beforeImage ? 'Avant / Après' : 'Résultat BeautyBook'}</p>
                {beforeImage && <p className="mt-1 text-[10px] font-medium text-white/70">Comparaison en plein écran</p>}
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={event => { event.stopPropagation(); download(); }} aria-label="Télécharger l’image" className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-gray-900 shadow-xl active:scale-95">
                  {downloaded ? <Check className="h-5 w-5 text-green-600" /> : <Download className="h-5 w-5" />}
                </button>
                <button type="button" onClick={() => setExpanded(false)} aria-label="Fermer l’image agrandie" className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-gray-900 shadow-xl active:scale-95">
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
