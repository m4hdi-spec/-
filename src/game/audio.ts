// ============================================================================
// موتور تولید افکت‌های صوتی بازی با استفاده از Web Audio API
// تمام صداها به صورت بلادرنگ و بدون نیاز به دانلود فایل صوتی خارجی ساخته می‌شوند
// ============================================================================

import type { SoundEvent } from './types';

/** کلاس مدیریت پخش و بی‌صدا کردن افکت‌های صوتی بازی */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean;
  /** بافر نویز سفید از پیش ساخته‌شده برای صداهای برخورد، لرزش و خرد شدن */
  private noiseBuffer: AudioBuffer | null = null;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
  }

  /** بررسی وضعیت بی‌صدا بودن */
  public isMuted(): boolean {
    return this.muted;
  }

  /** تغییر وضعیت صدا (وصل یا بی‌صدا) */
  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  /**
   * آماده‌سازی و فعال‌سازی AudioContext مرورگر.
   * مرورگرها اجازه پخش صدا را فقط پس از اولین کلیک یا کلید کاربر می‌دهند.
   */
  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.noiseBuffer && this.ctx) {
      const length = this.ctx.sampleRate * 1.2;
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }
    return this.ctx;
  }

  /** باز کردن قفل صدا هنگام اولین تعامل کاربر */
  public unlock(): void {
    this.ensureContext();
  }

  /** پخش همه رویدادهای صوتی صف‌شده در یک فریم و خالی کردن صف */
  public playEvents(events: SoundEvent[]): void {
    if (events.length === 0) return;
    if (this.muted) {
      events.length = 0;
      return;
    }
    for (const evt of events) {
      this.play(evt);
    }
    events.length = 0;
  }

  /** تولید و پخش هر افکت صوتی بر اساس نوع رویداد با اسیلاتور و فیلترهای صوتی */
  public play(event: SoundEvent): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // تغییر جزئی فرکانس (jitter) تا صداهای تکراری طبیعی‌تر و زنده‌تر شنیده شوند
    const jitter = 0.94 + Math.random() * 0.12;

    switch (event) {
      // صدای پرش اول: بالا رفتن سریع فرکانس با موج مثلثی
      case 'jump': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(240 * jitter, now);
        osc.frequency.exponentialRampToValueAtTime(640 * jitter, now + 0.13);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.16);
        break;
      }
      // صدای فرود روی زمین: افت بم کوتاه
      case 'land': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(125 * jitter, now);
        osc.frequency.exponentialRampToValueAtTime(48, now + 0.08);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.1);
        break;
      }
      // صدای خم شدن: سوت رو به پایین کوتاه
      case 'duck': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(340, now);
        osc.frequency.exponentialRampToValueAtTime(140, now + 0.07);
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.09);
        break;
      }
      // صدای قدم زدن سریع دایناسور روی خاک
      case 'step': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(95 * jitter, now);
        osc.frequency.exponentialRampToValueAtTime(55, now + 0.035);
        gain.gain.setValueAtTime(0.045, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.045);
        break;
      }
      // آکورد ۳ نتی تشویق در هر ۵۰۰ امتیاز
      case 'milestone': {
        const notes = [523.25, 659.25, 783.99];
        notes.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const start = now + idx * 0.065;
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, start);
          gain.gain.setValueAtTime(0.12, start);
          gain.gain.exponentialRampToValueAtTime(0.001, start + 0.18);
          osc.connect(gain).connect(ctx.destination);
          osc.start(start);
          osc.stop(start + 0.19);
        });
        break;
      }
      // ملودی مرموز هنگام ورود به مرحله شب
      case 'night_start': {
        const chord = [293.66, 349.23, 440, 523.25];
        chord.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const start = now + idx * 0.07;
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, start);
          gain.gain.setValueAtTime(0.001, start);
          gain.gain.linearRampToValueAtTime(0.11, start + 0.08);
          gain.gain.exponentialRampToValueAtTime(0.001, start + 0.75);
          osc.connect(gain).connect(ctx.destination);
          osc.start(start);
          osc.stop(start + 0.8);
        });
        break;
      }
      // صدای جیغ کوتاه هنگام ظاهر شدن پرنده در آسمان
      case 'bird_spawn': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(980 * jitter, now);
        osc.frequency.exponentialRampToValueAtTime(620, now + 0.08);
        osc.frequency.exponentialRampToValueAtTime(1180 * jitter, now + 0.16);
        gain.gain.setValueAtTime(0.04, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.19);
        break;
      }
      // غرش بم زلزله و نویز فیلترشده هنگام نزدیک شدن صخره غول‌پیکر
      case 'boulder_warning': {
        if (this.noiseBuffer) {
          const src = ctx.createBufferSource();
          src.buffer = this.noiseBuffer;
          const filter = ctx.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(140, now);
          const gain = ctx.createGain();
          gain.gain.setValueAtTime(0.01, now);
          gain.gain.linearRampToValueAtTime(0.24, now + 0.45);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 1.15);
          src.connect(filter).connect(gain).connect(ctx.destination);
          src.start(now);
          src.stop(now + 1.18);
        }
        const sub = ctx.createOscillator();
        const subGain = ctx.createGain();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(55, now);
        sub.frequency.linearRampToValueAtTime(38, now + 0.9);
        subGain.gain.setValueAtTime(0.22, now);
        subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
        sub.connect(subGain).connect(ctx.destination);
        sub.start(now);
        sub.stop(now + 1.0);
        break;
      }
      // صدای پرش دوم (دابل‌جامپ) با دو لایه فرکانسی پرانرژی
      case 'double_jump': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(380 * jitter, now);
        osc.frequency.exponentialRampToValueAtTime(860 * jitter, now + 0.14);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.17);

        const chime = ctx.createOscillator();
        const cGain = ctx.createGain();
        chime.type = 'triangle';
        chime.frequency.setValueAtTime(740, now + 0.03);
        chime.frequency.exponentialRampToValueAtTime(1040, now + 0.12);
        cGain.gain.setValueAtTime(0.08, now + 0.03);
        cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        chime.connect(cGain).connect(ctx.destination);
        chime.start(now + 0.03);
        chime.stop(now + 0.15);
        break;
      }
      // صدای برخورد با مانع (ضربه به دایناسور + قدقد خشمگین مرغ پشت سرش)
      case 'hurt': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(210, now);
        osc.frequency.exponentialRampToValueAtTime(65, now + 0.18);
        gain.gain.setValueAtTime(0.22, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.21);

        // قدقد خشمگین مرغ خشمگین
        const cluck = ctx.createOscillator();
        const cluckGain = ctx.createGain();
        cluck.type = 'square';
        cluck.frequency.setValueAtTime(620, now + 0.05);
        cluck.frequency.setValueAtTime(790, now + 0.11);
        cluck.frequency.exponentialRampToValueAtTime(480, now + 0.2);
        cluckGain.gain.setValueAtTime(0.07, now + 0.05);
        cluckGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        cluck.connect(cluckGain).connect(ctx.destination);
        cluck.start(now + 0.05);
        cluck.stop(now + 0.23);
        break;
      }
      // صدای ۳ مرحله‌ای خورده شدن توسط مرغ: جیغ حمله + تق نوک زدن + قورت دادن
      case 'chicken_eat': {
        const squawk = ctx.createOscillator();
        const sqGain = ctx.createGain();
        squawk.type = 'sawtooth';
        squawk.frequency.setValueAtTime(720, now);
        squawk.frequency.exponentialRampToValueAtTime(1060, now + 0.09);
        squawk.frequency.exponentialRampToValueAtTime(510, now + 0.22);
        sqGain.gain.setValueAtTime(0.16, now);
        sqGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        squawk.connect(sqGain).connect(ctx.destination);
        squawk.start(now);
        squawk.stop(now + 0.25);

        // صدای تق بسته شدن منقار
        if (this.noiseBuffer) {
          const snap = ctx.createBufferSource();
          snap.buffer = this.noiseBuffer;
          const filter = ctx.createBiquadFilter();
          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(1400, now + 0.26);
          const sGain = ctx.createGain();
          sGain.gain.setValueAtTime(0.28, now + 0.26);
          sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
          snap.connect(filter).connect(sGain).connect(ctx.destination);
          snap.start(now + 0.26);
          snap.stop(now + 0.38);
        }

        // صدای کارتونی قورت دادن
        const gulp = ctx.createOscillator();
        const gGain = ctx.createGain();
        gulp.type = 'sine';
        gulp.frequency.setValueAtTime(220, now + 0.55);
        gulp.frequency.exponentialRampToValueAtTime(520, now + 0.68);
        gulp.frequency.exponentialRampToValueAtTime(150, now + 0.84);
        gGain.gain.setValueAtTime(0.24, now + 0.55);
        gGain.gain.exponentialRampToValueAtTime(0.001, now + 0.88);
        gulp.connect(gGain).connect(ctx.destination);
        gulp.start(now + 0.55);
        gulp.stop(now + 0.9);
        break;
      }
      // صدای مهیب له شدن زیر صخره غول‌پیکر (بم سنگین + خرد شدن + پاشیدن خون)
      case 'boulder_crush': {
        // ۱. ضربه سنگین ساب‌بیس برخورد صخره
        const boom = ctx.createOscillator();
        const boomGain = ctx.createGain();
        boom.type = 'sine';
        boom.frequency.setValueAtTime(110, now);
        boom.frequency.exponentialRampToValueAtTime(24, now + 0.52);
        boomGain.gain.setValueAtTime(0.45, now);
        boomGain.gain.exponentialRampToValueAtTime(0.001, now + 0.56);
        boom.connect(boomGain).connect(ctx.destination);
        boom.start(now);
        boom.stop(now + 0.6);

        // ۲. صدای خرد شدن و پاشیدن خون با نویز فیلترشده
        if (this.noiseBuffer) {
          const crunch = ctx.createBufferSource();
          crunch.buffer = this.noiseBuffer;
          const crunchFilter = ctx.createBiquadFilter();
          crunchFilter.type = 'bandpass';
          crunchFilter.frequency.setValueAtTime(950, now);
          crunchFilter.frequency.exponentialRampToValueAtTime(220, now + 0.35);
          crunchFilter.Q.setValueAtTime(1.8, now);
          const crunchGain = ctx.createGain();
          crunchGain.gain.setValueAtTime(0.38, now);
          crunchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
          crunch.connect(crunchFilter).connect(crunchGain).connect(ctx.destination);
          crunch.start(now);
          crunch.stop(now + 0.4);

          const splat = ctx.createBufferSource();
          splat.buffer = this.noiseBuffer;
          const splatFilter = ctx.createBiquadFilter();
          splatFilter.type = 'lowpass';
          splatFilter.frequency.setValueAtTime(1800, now + 0.04);
          splatFilter.frequency.exponentialRampToValueAtTime(190, now + 0.3);
          splatFilter.Q.setValueAtTime(4.5, now + 0.04);
          const splatGain = ctx.createGain();
          splatGain.gain.setValueAtTime(0.001, now);
          splatGain.gain.linearRampToValueAtTime(0.28, now + 0.05);
          splatGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
          splat.connect(splatFilter).connect(splatGain).connect(ctx.destination);
          splat.start(now + 0.02);
          splat.stop(now + 0.36);
        }
        break;
      }
    }
  }
}
