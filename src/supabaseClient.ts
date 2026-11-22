// @ts-nocheck
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || "https://zulbukvvmzrljqieepar.supabase.co";
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY || "sb_publishable_kToRQMc8GpUV9YDG0JfyGw_IG7AiKdc";

/**
 * معرف المتجر الحالي (Store ID)
 * 1. يبحث أولاً في الرابط: ?store=UUID
 * 2. ثم في التخزين المحلي localStorage
 * 3. أو يستخدم المعرف الافتراضي لمتجر VELTRIX
 */
export function getCurrentStoreId(): string {
  try {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const urlStoreId = params.get("store");
      if (urlStoreId && urlStoreId.trim()) {
        localStorage.setItem("nova_current_store_id", urlStoreId.trim());
        return urlStoreId.trim();
      }
      const savedStoreId = localStorage.getItem("nova_current_store_id");
      if (savedStoreId && savedStoreId.trim()) {
        return savedStoreId.trim();
      }
    }
  } catch (e) {
    // fallback
  }
  return "a0000000-0000-0000-0000-000000000001";
}

export const CURRENT_STORE_ID = getCurrentStoreId();

// إنشاء اتصال Supabase مع تمرير الهيدر الأمني x-store-id تلقائياً مع كل استعلام
export const supabase = createClient(supabaseUrl, supabaseKey, {
  global: {
    headers: {
      "x-store-id": CURRENT_STORE_ID,
    },
  },
});

