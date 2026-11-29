import BeautyImage from "@/components/ui/BeautyImage";
import { UtensilsCrossed, Wine, ChevronRight } from "lucide-react";
import { isMenuItemFree, menuItemPriceLabel } from "@/lib/restaurantMenu";

export default function MenuCard({ item, kind = "restaurant", onClick }) {
  const isBar = kind === "bar";
  const title = item.nom || (isBar ? "Boisson" : "Plat");
  const priceLabel = menuItemPriceLabel(item);
  const offered = isMenuItemFree(item);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Voir ${title}`}
      className="group flex min-h-[116px] w-full items-center gap-3 overflow-hidden rounded-[24px] border border-slate-100 bg-white p-2.5 text-left shadow-[0_10px_28px_rgba(15,23,42,0.06)] transition-[box-shadow,transform] duration-200 active:scale-[0.99] active:shadow-[0_5px_14px_rgba(15,23,42,0.05)]"
    >
      <div className={`h-[94px] w-[94px] shrink-0 overflow-hidden rounded-[19px] ${isBar ? "bg-white" : "bg-slate-50"}`}>
        {item.image_url ? (
          <BeautyImage
            src={item.image_url}
            alt={title}
            className={`h-full w-full ${isBar ? "object-contain" : "object-cover"}`}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-slate-50 text-slate-300">
            {isBar ? <Wine className="h-9 w-9" strokeWidth={1.5} /> : <UtensilsCrossed className="h-9 w-9" strokeWidth={1.5} />}
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1 py-1">
        <div className="flex min-w-0 items-center gap-2">
          <p className="min-w-0 flex-1 truncate text-[15px] font-black leading-tight tracking-[-0.015em] text-slate-950">{title}</p>
          {priceLabel && <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-black ${offered ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200" : "bg-orange-50 text-primary ring-1 ring-orange-100"}`}>{priceLabel}</span>}
        </div>
        <p className="mt-1.5 text-[9px] font-black uppercase tracking-[.14em] text-slate-400">{isBar ? 'Bar & boissons' : 'Menu du restaurant'}</p>
        {item.description && <p className="mt-2 line-clamp-2 text-[11px] font-medium leading-[1.5] text-slate-500">{item.description}</p>}
      </div>

      <span className="mr-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-50 text-slate-400"><ChevronRight className="h-4 w-4 transition-transform duration-200 group-active:translate-x-0.5" aria-hidden="true" /></span>
    </button>
  );
}
