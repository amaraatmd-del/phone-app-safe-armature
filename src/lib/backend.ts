import { demoBackend } from './demoBackend';
import { createSupabaseBackend } from './supabaseBackend';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const isDemo = !url || !key;
// Туршилтын горим дэлгүүрт гарах хувилбарт орохоос сэргийлнэ.
if (isDemo && !__DEV__) throw new Error('EXPO_PUBLIC_SUPABASE_URL / PUBLISHABLE_KEY тохируулаагүй байна');

export const backend = url && key ? createSupabaseBackend(url, key) : demoBackend;
