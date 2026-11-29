// Central API Base URL Configuration
// In production (Vercel), set VITE_API_URL to your Render backend URL (e.g. https://your-backend.onrender.com)
// Locally, it defaults to http://localhost:5000

const rawApiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000';
export const API_BASE_URL = String(rawApiUrl).trim().replace(/\/+$/, '');
