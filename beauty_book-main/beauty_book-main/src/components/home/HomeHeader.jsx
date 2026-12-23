import { MapPin, MessageSquare, Bell, ShoppingCart } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { readCartBadgeCount } from "@/lib/cartStorage";

export default function HomeHeader() {
  const navigate = useNavigate();
  const [cartCount, setCartCount] = useState(readCartBadgeCount);
  const [city, setCity] = useState(() => {
    try { return localStorage.getItem("bb_user_city") || "Localisation en cours…"; } catch { return "Localisation en cours…"; }
  });

  useEffect(() => {
    const handleLocationChange = (event) => {
      if (event.detail?.city) setCity(event.detail.city);
    };
    window.addEventListener("bb-location-change", handleLocationChange);
    return () => window.removeEventListener("bb-location-change", handleLocationChange);
  }, []);

  useEffect(() => {
    const syncCart = () => {
      setCartCount(readCartBadgeCount());
    };
    syncCart();
    window.addEventListener("bb-cart-updated", syncCart);
    window.addEventListener("storage", syncCart);
    return () => {
      window.removeEventListener("bb-cart-updated", syncCart);
      window.removeEventListener("storage", syncCart);
    };
  }, []);

  return (
    <header className="px-4 pt-4 pb-2 flex items-center justify-between">
      <div className="flex items-center gap-2">
        <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
          <MapPin className="w-4 h-4 text-primary" />
        </div>
        <div>
          <p className="text-[10px] text-primary font-semibold uppercase tracking-wider">Ravi de te revoir</p>
          <p className="text-sm font-bold text-foreground">{city}</p>
        </div>
      </div>
      <div className="flex items-center gap-1">
        <button onClick={() => navigate("/messages")} aria-label="Ouvrir les messages" className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-secondary transition-colors">
          <MessageSquare className="w-[18px] h-[18px] text-foreground" />
        </button>
        <button className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-secondary transition-colors relative">
          <Bell className="w-[18px] h-[18px] text-foreground" />
          <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-primary rounded-full" />
        </button>
        <button onClick={() => navigate("/panier")} aria-label="Ouvrir le panier" className="relative w-9 h-9 rounded-full flex items-center justify-center hover:bg-secondary transition-colors">
          <ShoppingCart className="w-[18px] h-[18px] text-foreground" />
          {cartCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-primary text-white border-2 border-white flex items-center justify-center text-[9px] font-black leading-none">
              {cartCount > 99 ? "99+" : cartCount}
            </span>
          )}
        </button>
      </div>
    </header>
  );
}
