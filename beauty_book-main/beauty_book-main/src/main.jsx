import React from 'react'
import ReactDOM from 'react-dom/client'
import App from '@/App.jsx'
import '@/index.css'

// Override base44.integrations.Core.InvokeLLM → GLM backend
try {
  import('@/lib/base44Shim.js');
} catch {}

// Capacitor initialization (status bar, keyboard, splash screen)
import { initCapacitor } from '@/lib/capacitor-init'
try { initCapacitor(); } catch (e) { console.warn('[Init] Capacitor:', e); }

// Appliquer le thème sauvegardé dès le démarrage
import { applyTheme } from "@/hooks/useTheme";
try { applyTheme(localStorage.getItem("bb_theme") || "light"); } catch { applyTheme("light"); }

// Appliquer la langue sauvegardée dès le démarrage
import { setGlobalLang } from "@/hooks/useLocale";
try { setGlobalLang(localStorage.getItem("bb_lang") || "fr"); } catch { setGlobalLang("fr"); }

// Push registration is production-only. Development must never reuse cached modules.
if ('serviceWorker' in navigator) {
  if (import.meta.env.DEV) {
    navigator.serviceWorker.getRegistrations().then(registrations => Promise.all(registrations.filter(r => new URL(r.scope).origin === location.origin && new URL(r.active?.scriptURL || r.waiting?.scriptURL || r.installing?.scriptURL || location.href).pathname === '/sw.js').map(r => r.unregister()))).catch(() => {});
    caches.keys().then(names => Promise.all(names.filter(name => name.startsWith('beautybook-')).map(name => caches.delete(name)))).catch(() => {});
  } else {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {});
    });
  }
}

const rootElement = document.getElementById('root');
if (rootElement) {
  try {
    ReactDOM.createRoot(rootElement).render(<App />);
  } catch (err) {
    console.error('[Root Mount Error]', err);
    rootElement.innerHTML = `
      <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:100vh;padding:24px;text-align:center;font-family:system-ui;background:#fff;">
        <p style="font-size:40px;margin-bottom:16px;">✨</p>
        <p style="font-size:17px;font-weight:800;color:#111;margin-bottom:8px;">Chargement de BeautyBook</p>
        <p style="font-size:13px;color:#666;margin-bottom:24px;max-width:320px;">Une mise à jour récente est prête. Cliquez ci-dessous pour rafraîchir l'application.</p>
        <button onclick="localStorage.clear();sessionStorage.clear();if('serviceWorker' in navigator){navigator.serviceWorker.getRegistrations().then(r=>r.forEach(s=>s.unregister()));}location.reload(true);" style="background:#FF6B00;color:#fff;font-size:14px;font-weight:800;padding:12px 32px;border-radius:16px;border:none;cursor:pointer;box-shadow:0 10px 20px rgba(255,107,0,0.25);">
          Actualiser maintenant
        </button>
      </div>
    `;
  }
}