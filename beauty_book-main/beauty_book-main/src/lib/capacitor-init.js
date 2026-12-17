import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { StatusBar, Style } from '@capacitor/status-bar';
import { Keyboard } from '@capacitor/keyboard';
import { SplashScreen } from '@capacitor/splash-screen';

export function initCapacitor() {
  const isNative = !!window.Capacitor;

  if (!isNative) return;

  StatusBar.setStyle({ style: Style.Light }).catch(() => {});
  StatusBar.setBackgroundColor({ color: '#ffffff' }).catch(() => {});

  Keyboard.addListener('keyboardWillShow', (info) => {
    document.body.style.paddingBottom = `${info.keyboardHeight}px`;
  }).catch(() => {});

  Keyboard.addListener('keyboardWillHide', () => {
    document.body.style.paddingBottom = '0px';
  }).catch(() => {});

  SplashScreen.hide().catch(() => {});

  const forwardOAuthCallback = (url) => {
    if (!url || !url.startsWith('com.appsbeautybook.app://auth/callback')) return false;
    try {
      const callback = new URL(url);
      const target = `/auth/callback${callback.search}${callback.hash}`;
      Browser.close().catch(() => {});
      window.location.assign(target);
      return true;
    } catch {
      return false;
    }
  };

  // OAuth is opened in the system browser on native builds. When Google
  // redirects to the custom scheme, bring the code back into the WebView so
  // Supabase can exchange it with the verifier kept in this app's storage.
  App.addListener('appUrlOpen', ({ url }) => { forwardOAuthCallback(url); }).catch(() => {});
  App.getLaunchUrl().then(({ url } = {}) => { forwardOAuthCallback(url); }).catch(() => {});

  App.addListener('backButton', ({ canGoBack }) => {
    if (canGoBack) {
      window.history.back();
    } else {
      App.minimizeApp();
    }
  }).catch(() => {});
}
