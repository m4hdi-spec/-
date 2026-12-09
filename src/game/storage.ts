import { STORAGE_KEYS } from './constants';

// ============================================================================
// توابع ذخیره‌سازی دائمی رکورد و تنظیمات صدا در localStorage مرورگر
// ============================================================================

/** خواندن بالاترین امتیاز ذخیره شده از حافظه مرورگر */
export function loadBestScore(): number {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.BEST_SCORE);
    if (!raw) return 0;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

/** ذخیره رکورد جدید در localStorage تا با رفرش صفحه پاک نشود */
export function saveBestScore(score: number): void {
  try {
    const clean = Math.max(0, Math.floor(score));
    window.localStorage.setItem(STORAGE_KEYS.BEST_SCORE, String(clean));
  } catch {
    // در صورت محدودیت حافظه یا حالت خصوصی مرورگر خطا نادیده گرفته می‌شود
  }
}

/** خواندن وضعیت بی‌صدا بودن (Mute) بازی */
export function loadMuted(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEYS.MUTED) === '1';
  } catch {
    return false;
  }
}

/** ذخیره وضعیت بی‌صدا بودن بازی */
export function saveMuted(muted: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.MUTED, muted ? '1' : '0');
  } catch {
    // نادیده گرفتن خطاهای احتمالی فضای ذخیره‌سازی
  }
}
