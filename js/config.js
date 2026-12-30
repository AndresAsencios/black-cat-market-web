import axios from 'axios';

const backend = new URL(import.meta.env.VITE_API_URL || 'http://localhost:8080');
if (
    !['http:', 'https:'].includes(backend.protocol) ||
    backend.username ||
    backend.password ||
    backend.pathname !== '/' ||
    backend.search ||
    backend.hash
) {
    throw new Error('VITE_API_URL must be an HTTP(S) origin without credentials or a path.');
}

export const api = axios.create({ baseURL: backend.origin, timeout: 15000 });
