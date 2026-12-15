const CLIENT_ID = import.meta.env.VITE_SPOTIFY_CLIENT_ID;
const REDIRECT_URI =
  import.meta.env.VITE_SPOTIFY_REDIRECT_URI || "http://127.0.0.1:5173/callback";

const SCOPES = [
  "user-read-currently-playing",
  "user-read-playback-state",
  "user-modify-playback-state",
  "user-read-recently-played",
].join(" ");

let exchangeInProgress = false;

function generateRandomString(length) {
  const possible =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const values = crypto.getRandomValues(new Uint8Array(length));
  return values.reduce((acc, x) => acc + possible[x % possible.length], "");
}

async function sha256(plain) {
  const encoder = new TextEncoder();
  const data = encoder.encode(plain);
  return window.crypto.subtle.digest("SHA-256", data);
}

function base64encode(input) {
  return btoa(String.fromCharCode(...new Uint8Array(input)))
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

export async function redirectToSpotifyLogin() {
  if (!CLIENT_ID) {
    alert(
      "Missing VITE_SPOTIFY_CLIENT_ID in .env! Restart Vite after saving .env.",
    );
    return;
  }

  const codeVerifier = generateRandomString(64);
  localStorage.setItem("spotify_code_verifier", codeVerifier);

  const hashed = await sha256(codeVerifier);
  const codeChallenge = base64encode(hashed);

  const params = new URLSearchParams({
    response_type: "code",
    client_id: CLIENT_ID,
    scope: SCOPES,
    code_challenge_method: "S256",
    code_challenge: codeChallenge,
    redirect_uri: REDIRECT_URI,
  });

  window.location.href = `https://accounts.spotify.com/authorize?${params.toString()}`;
}

export async function exchangeCodeForToken(code) {
  if (exchangeInProgress) return getValidToken();
  const codeVerifier = localStorage.getItem("spotify_code_verifier");
  if (!codeVerifier) return getValidToken();

  exchangeInProgress = true;
  try {
    const response = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: CLIENT_ID,
        grant_type: "authorization_code",
        code,
        redirect_uri: REDIRECT_URI,
        code_verifier: codeVerifier,
      }),
    });

    const data = await response.json();
    if (data.access_token) {
      saveTokens(data);
      localStorage.removeItem("spotify_code_verifier");
      window.history.replaceState({}, document.title, "/");
      return data.access_token;
    } else {
      console.error("Spotify Token Exchange Error:", data);
      return null;
    }
  } finally {
    exchangeInProgress = false;
  }
}

function saveTokens(data) {
  localStorage.setItem("spotify_access_token", data.access_token);
  if (data.refresh_token) {
    localStorage.setItem("spotify_refresh_token", data.refresh_token);
  }
  const expiresAt = Date.now() + (data.expires_in - 60) * 1000;
  localStorage.setItem("spotify_expires_at", String(expiresAt));
}

export async function getValidToken() {
  const token = localStorage.getItem("spotify_access_token");
  const expiresAt = Number(localStorage.getItem("spotify_expires_at") || 0);
  const refreshToken = localStorage.getItem("spotify_refresh_token");

  if (!token) return null;
  if (Date.now() < expiresAt) return token;
  if (!refreshToken) return null;

  const response = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: CLIENT_ID,
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }),
  });

  const data = await response.json();
  if (data.access_token) {
    saveTokens(data);
    return data.access_token;
  }
  return null;
}

export function logoutSpotify() {
  localStorage.removeItem("spotify_access_token");
  localStorage.removeItem("spotify_refresh_token");
  localStorage.removeItem("spotify_expires_at");
}

export async function spotifyFetch(endpoint, options = {}) {
  const token = await getValidToken();
  if (!token) return null;

  const res = await fetch(`https://api.spotify.com/v1${endpoint}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });

  if (res.status === 204 || res.status === 202) return { ok: true };
  if (!res.ok) {
    const errText = await res.text();
    console.error(`Spotify API Error (${res.status}) on ${endpoint}:`, errText);
    return null;
  }
  return res.json();
}
