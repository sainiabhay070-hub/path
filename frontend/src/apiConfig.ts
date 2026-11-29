// Central API Base URL Configuration
// In production (Vercel), set VITE_API_URL to your Render backend URL (e.g. https://path-uk8x.onrender.com)
// Locally in development, defaults to http://localhost:5000

const envApiUrl = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');

if (import.meta.env.PROD && !envApiUrl) {
  console.error(
    'CONFIGURATION ERROR: VITE_API_URL is not configured for production build. Cannot use localhost in production.'
  );
}

export const API_BASE_URL = envApiUrl || (import.meta.env.PROD ? '' : 'http://localhost:5000');
