import type { GoogleUserProfile } from '../types/play';

const DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/userinfo.profile',
  'https://www.googleapis.com/auth/userinfo.email',
].join(' ');

export function isChromeExtensionContext(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome.runtime?.id) && Boolean(chrome.identity);
}

let cachedPwaToken: string | null = null;
let cachedPwaTokenExpiry = 0;

async function ensureGisLoaded(): Promise<void> {
  if ((window as unknown as { google?: { accounts?: { oauth2?: unknown } } }).google?.accounts?.oauth2) return;
  await new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('No s’ha pogut carregar Google Identity Services (GIS).'));
    document.head.appendChild(script);
  });
}

export async function getGoogleAccessToken(options: {
  interactive: boolean;
  googleClientId?: string;
}): Promise<string> {
  // 1. Chrome Extension MV3 native Chrome Profile OAuth
  if (isChromeExtensionContext()) {
    const result = await chrome.identity.getAuthToken({ interactive: options.interactive });
    if (!result?.token) {
      throw new Error('No s’ha pogut obtenir el token del perfil de Google a Chrome.');
    }
    return result.token;
  }

  // 2. PWA / Web Google Identity Services (GIS)
  if (cachedPwaToken && Date.now() < cachedPwaTokenExpiry) {
    return cachedPwaToken;
  }

  const clientId = options.googleClientId?.trim();
  if (!clientId) {
    throw new Error(
      'Cal configurar el Google OAuth Client ID a Configuració → Google Drive per connectar en mode web/PWA.'
    );
  }

  await ensureGisLoaded();

  const googleAccounts = (
    window as unknown as {
      google: {
        accounts: {
          oauth2: {
            initTokenClient: (cfg: {
              client_id: string;
              scope: string;
              callback: (resp: { access_token?: string; expires_in?: number; error?: string }) => void;
            }) => { requestAccessToken: (opts: { prompt?: string }) => void };
          };
        };
      };
    }
  ).google.accounts.oauth2;

  return new Promise<string>((resolve, reject) => {
    const tokenClient = googleAccounts.initTokenClient({
      client_id: clientId,
      scope: DRIVE_SCOPES,
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(new Error(resp.error || 'Autenticació de Google cancel·lada.'));
          return;
        }
        cachedPwaToken = resp.access_token;
        cachedPwaTokenExpiry = Date.now() + ((resp.expires_in ?? 3500) - 60) * 1000;
        resolve(resp.access_token);
      },
    });
    tokenClient.requestAccessToken({ prompt: options.interactive ? 'consent' : '' });
  });
}

export async function fetchGoogleUserProfile(token: string): Promise<GoogleUserProfile> {
  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error('No s’ha pogut llegir el perfil de Google.');
  const data = await res.json();
  return {
    email: data.email || '',
    name: data.name || data.email || 'Usuari Google',
    picture: data.picture,
  };
}

export async function signOutGoogle(token?: string | null): Promise<void> {
  if (isChromeExtensionContext() && token) {
    await chrome.identity.removeCachedAuthToken({ token });
    try {
      await fetch(`https://accounts.google.com/o/oauth2/revoke?token=${encodeURIComponent(token)}`);
    } catch {
      // Ignore network errors during revoke
    }
  }
  cachedPwaToken = null;
  cachedPwaTokenExpiry = 0;
}
