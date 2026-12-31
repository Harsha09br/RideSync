import axios from 'axios';
export const api = axios.create({ baseURL: '/api', withCredentials: true });
export const errorText = e => e.response?.data?.error || e.message || 'Cannot reach the server.';
