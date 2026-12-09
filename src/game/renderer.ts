// ============================================================================
// لایه رسم گرافیکی (Renderer) روی بوم HTML5 Canvas 2D
// تمام منظره چندلایه روز/شب، دایناسور، مرغ خشمگین، موانع و ذرات اینجا رسم می‌شوند
// ============================================================================

import { CHICKEN_SCALE } from './constants';
import type { Obstacle, WorldState } from './types';

/** درون‌یابی خطی بین دو عدد برای انتقال نرم انیمیشن‌ها */
function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** درون‌یابی رنگی بین دو کد هگز (برای تبدیل تدریجی رنگ‌های روز به شب) */
function lerpHex(hexA: string, hexB: string, t: number): string {
  const a = Number.parseInt(hexA.slice(1), 16);
  const b = Number.parseInt(hexB.slice(1), 16);
  const ar = (a >> 16) & 255;
  const ag = (a >> 8) & 255;
  const ab = a & 255;
  const br = (b >> 16) & 255;
  const bg = (b >> 8) & 255;
  const bb = b & 255;
  const rr = Math.round(lerp(ar, br, t));
  const rg = Math.round(lerp(ag, bg, t));
  const rb = Math.round(lerp(ab, bb, t));
  return `rgb(${rr}, ${rg}, ${rb})`;
}

/** مختصات ثابت ۴۴ ستاره در آسمان شب با فاز چشمک‌زنی متفاوت */
const STARS = Array.from({ length: 44 }, (_, i) => ({
  xRatio: ((i * 73 + 19) % 100) / 100,
  yRatio: ((i * 41 + 7) % 58) / 100,
  size: 2 + (i % 3),
  twinklePhase: i * 1.37,
}));

/** فهرست ابرهای آسمان با سرعت‌های حرکت متفاوت برای حس عمق (Parallax) */
const CLOUDS = Array.from({ length: 6 }, (_, i) => ({
  offset: i * 320,
  yRatio: 0.11 + (i % 3) * 0.085,
  scale: 0.78 + (i % 3) * 0.24,
  speedRatio: 0.11 + (i % 2) * 0.05,
}));

interface GradientCache {
  key: string;
  skyGrad: CanvasGradient;
  earthGrad: CanvasGradient;
}

let cachedGradients: GradientCache | null = null;

/**
 * کش کردن گرادیانت آسمان و زمین؛
 * ساخت گرادیانت در هر فریم سرعت را کم می‌کند، پس تا وقتی ارتفاع یا مرحله شب عوض نشود ذخیره می‌ماند.
 */
function getCachedGradients(
  ctx: CanvasRenderingContext2D,
  h: number,
  groundY: number,
  nightBlend: number,
): GradientCache {
  const bucket = Math.round(nightBlend * 24);
  const key = `${h}:${groundY}:${bucket}`;
  if (cachedGradients && cachedGradients.key === key) {
    return cachedGradients;
  }
  const t = bucket / 24;
  const skyGrad = ctx.createLinearGradient(0, 0, 0, groundY);
  skyGrad.addColorStop(0, lerpHex('#2596e8', '#070b19', t));
  skyGrad.addColorStop(0.58, lerpHex('#7dd3fc', '#141e38', t));
  skyGrad.addColorStop(1, lerpHex('#fde68a', '#262049', t));

  const earthGrad = ctx.createLinearGradient(0, groundY, 0, h);
  earthGrad.addColorStop(0, lerpHex('#eab308', '#1e293b', t));
  earthGrad.addColorStop(0.25, lerpHex('#ca8a04', '#0f172a', t));
  earthGrad.addColorStop(1, lerpHex('#854d0e', '#060a14', t));

  cachedGradients = { key, skyGrad, earthGrad };
  return cachedGradients;
}

/** تابع اصلی رندر کردن کل دنیای بازی از پس‌زمینه تا پیش‌زمینه در هر فریم */
export function renderWorld(
  ctx: CanvasRenderingContext2D,
  world: WorldState,
): void {
  const { viewportWidth: w, viewportHeight: h, groundY, nightBlend } = world;

  ctx.save();

  // لرزش دوربین متناسب با مجذور شدت تروما (Camera Shake)
  if (world.trauma > 0.001) {
    const shake = world.trauma * world.trauma * 18;
    const dx = (Math.random() * 2 - 1) * shake;
    const dy = (Math.random() * 2 - 1) * shake;
    ctx.translate(dx, dy);
  }

  // ۱. آسمان روز یا شب
  const grads = getCachedGradients(ctx, h, groundY, nightBlend);
  ctx.fillStyle = grads.skyGrad;
  ctx.fillRect(-20, -20, w + 40, groundY + 24);

  // ۲. ستاره‌های چشمک‌زن در آسمان شب
  if (nightBlend > 0.05) {
    ctx.save();
    ctx.fillStyle = '#f8fafc';
    for (const star of STARS) {
      const twinkle =
        0.55 + 0.45 * Math.sin(world.elapsedTime * 2.8 + star.twinklePhase);
      ctx.globalAlpha = nightBlend * twinkle;
      const sx = star.xRatio * w;
      const sy = star.yRatio * groundY;
      ctx.fillRect(sx, sy, star.size, star.size);
    }
    ctx.restore();
  }

  // ۳. خورشید (غروب هنگام نزدیک شدن شب) و هلال ماه (طلوع در شب)
  const sunX = w * 0.8;
  const sunY = groundY * (0.22 + nightBlend * 0.55);
  if (nightBlend < 0.92) {
    ctx.save();
    ctx.globalAlpha = (1 - nightBlend) * 0.28;
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 54, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 1 - nightBlend;
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  if (nightBlend > 0.08) {
    const moonX = w * 0.78;
    const moonY = groundY * (0.6 - nightBlend * 0.38);
    ctx.save();
    ctx.globalAlpha = nightBlend * 0.18;
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(moonX, moonY, 44, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = nightBlend;
    ctx.fillStyle = '#f1f5f9';
    ctx.beginPath();
    ctx.arc(moonX, moonY, 26, 0, Math.PI * 2);
    ctx.fill();
    // برش دایره‌ای هم‌رنگ آسمان برای ساخت شکل هلال ماه
    ctx.fillStyle = lerpHex('#7dd3fc', '#0d1428', nightBlend);
    ctx.beginPath();
    ctx.arc(moonX - 10, moonY - 5, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ۴. ابرهای متحرک
  ctx.save();
  const cloudColor = lerpHex('#ffffff', '#334155', nightBlend);
  ctx.fillStyle = cloudColor;
  ctx.globalAlpha = lerp(0.88, 0.35, nightBlend);
  for (const cloud of CLOUDS) {
    const span = w + 320;
    const rawX = (cloud.offset - world.distance * cloud.speedRatio) % span;
    const cx = rawX < -160 ? rawX + span : rawX;
    const cy = groundY * cloud.yRatio;
    drawCloud(ctx, cx, cy, cloud.scale);
  }
  ctx.restore();

  // ۵. کوه‌های دور و فلات‌ها با حرکت آهسته (Parallax)
  drawParallaxMesas(ctx, w, groundY, world.distance * 0.18, nightBlend);

  // ۶. تپه‌های میانی و سرخس‌های ماقبل تاریخ
  drawParallaxHills(ctx, w, groundY, world.distance * 0.38, nightBlend);

  // ۷. مسیر دویدن زمین و لایه‌های خاک
  drawGround(ctx, w, h, groundY, world.distance, nightBlend, grads.earthGrad);

  // ۸. لکه‌های خون ماندگار روی زمین پس از برخورد صخره غول‌پیکر
  for (const decal of world.bloodDecals) {
    if (decal.onBoulder) continue;
    ctx.save();
    ctx.fillStyle = decal.color;
    ctx.globalAlpha = 0.92;
    ctx.beginPath();
    ctx.ellipse(
      decal.x,
      decal.y,
      decal.radiusX,
      decal.radiusY,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.restore();
  }

  // ۹. رسم موانع (خارها، پرنده‌ها و صخره غول‌پیکر)
  for (const obs of world.obstacles) {
    if (obs.kind === 'bird') {
      drawBird(ctx, obs, nightBlend);
    } else if (obs.kind === 'boulder') {
      drawGiantBoulder(ctx, obs, world, nightBlend);
    } else {
      drawSpike(ctx, obs, nightBlend);
    }
  }

  // ۱۰. رسم دایناسور و مرغ خشمگین تعقیب‌کننده
  drawDino(ctx, world);
  drawAngryChicken(ctx, world);

  // ۱۱. رسم ذرات فعال (گردوخاک، قطرات خون، پرها و جرقه دابل‌جامپ)
  for (const p of world.particles) {
    if (!p.active) continue;
    ctx.save();
    ctx.globalAlpha = p.alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ۱۲. کرم‌های شب‌تاب در مرحله شب
  if (nightBlend > 0.25) {
    ctx.save();
    for (let i = 0; i < 10; i++) {
      const fx = ((i * 197 - world.distance * 0.45) % (w + 60) + (w + 60)) % (w + 60) - 30;
      const fy = groundY - 35 - ((i * 53) % 160) + Math.sin(world.elapsedTime * 3 + i) * 14;
      const pulse = 0.4 + 0.6 * Math.abs(Math.sin(world.elapsedTime * 2.5 + i * 0.9));
      ctx.globalAlpha = nightBlend * pulse * 0.75;
      ctx.fillStyle = i % 2 === 0 ? '#5eead4' : '#fde047';
      ctx.fillRect(fx - 2, fy - 2, 5, 5);
    }
    ctx.restore();
  }

  // ۱۳. فلش قرمز صفحه هنگام آسیب دیدن یا له شدن
  if (world.redFlash > 0.01) {
    ctx.fillStyle = `rgba(220, 38, 38, ${world.redFlash * 0.45})`;
    ctx.fillRect(-20, -20, w + 40, h + 40);
  }

  // ۱۴. بنر اعلان مراحل مهم (شروع شب یا هشدار صخره) روی بوم
  if (world.banner && world.banner.timer > 0) {
    drawCanvasBanner(ctx, w, groundY, world.banner);
  }

  ctx.restore();
}

/** رسم یک ابر کارتونی از چند دایره هم‌پوشان */
function drawCloud(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, Math.PI * 2);
  ctx.arc(24, -8, 28, 0, Math.PI * 2);
  ctx.arc(54, -2, 22, 0, Math.PI * 2);
  ctx.arc(28, 8, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** رسم کوه‌ها و فلات‌های دوردست در پس‌زمینه */
function drawParallaxMesas(
  ctx: CanvasRenderingContext2D,
  w: number,
  groundY: number,
  scroll: number,
  nightBlend: number,
): void {
  const tileW = 420;
  const count = Math.ceil(w / tileW) + 2;
  const offset = scroll % tileW;

  ctx.fillStyle = lerpHex('#e07a5f', '#1e293b', nightBlend);
  ctx.beginPath();
  ctx.moveTo(-tileW, groundY);
  for (let i = -1; i < count; i++) {
    const x = i * tileW - offset;
    ctx.lineTo(x + 35, groundY - 90);
    ctx.lineTo(x + 95, groundY - 90);
    ctx.lineTo(x + 145, groundY - 40);
    ctx.lineTo(x + 210, groundY - 140);
    ctx.lineTo(x + 275, groundY - 140);
    ctx.lineTo(x + 335, groundY - 50);
    ctx.lineTo(x + 420, groundY);
  }
  ctx.lineTo(w + tileW, groundY);
  ctx.closePath();
  ctx.fill();
}

/** رسم تپه‌های سبز میانی و گیاهان ماقبل تاریخ */
function drawParallaxHills(
  ctx: CanvasRenderingContext2D,
  w: number,
  groundY: number,
  scroll: number,
  nightBlend: number,
): void {
  const tileW = 360;
  const count = Math.ceil(w / tileW) + 2;
  const offset = scroll % tileW;

  ctx.fillStyle = lerpHex('#4ea86d', '#0f3d3e', nightBlend);
  ctx.beginPath();
  ctx.moveTo(-tileW, groundY);
  for (let i = -1; i < count; i++) {
    const x = i * tileW - offset;
    ctx.quadraticCurveTo(x + 90, groundY - 62, x + 180, groundY - 18);
    ctx.quadraticCurveTo(x + 270, groundY - 74, x + 360, groundY);
  }
  ctx.lineTo(w + tileW, groundY);
  ctx.closePath();
  ctx.fill();

  const fernColor = lerpHex('#2d7a4c', '#134e4a', nightBlend);
  ctx.fillStyle = fernColor;
  for (let i = -1; i < count; i++) {
    const fx = i * tileW - offset + 125;
    ctx.beginPath();
    ctx.moveTo(fx, groundY - 20);
    ctx.lineTo(fx - 14, groundY - 44);
    ctx.lineTo(fx - 2, groundY - 34);
    ctx.lineTo(fx + 3, groundY - 52);
    ctx.lineTo(fx + 10, groundY - 34);
    ctx.lineTo(fx + 22, groundY - 42);
    ctx.closePath();
    ctx.fill();
  }
}

/** رسم سطح زمین، نوار چمن بالایی، سنگریزه‌ها و بوته‌های کوچک متحرک */
function drawGround(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  groundY: number,
  distance: number,
  nightBlend: number,
  earthGrad: CanvasGradient,
): void {
  ctx.fillStyle = lerpHex('#65a30d', '#0d9488', nightBlend);
  ctx.fillRect(-20, groundY - 6, w + 40, 10);

  ctx.fillStyle = earthGrad;
  ctx.fillRect(-20, groundY + 4, w + 40, h - groundY + 20);

  const seg = 90;
  const startIdx = Math.floor(distance / seg) - 1;
  const endIdx = startIdx + Math.ceil(w / seg) + 4;
  const pebbleColor = lerpHex('#a16207', '#334155', nightBlend);
  const tuftColor = lerpHex('#84cc16', '#2dd4bf', nightBlend);

  for (let idx = startIdx; idx < endIdx; idx++) {
    const x = idx * seg - distance;
    // تولید عدد شبه‌تصادفی پایدار بر اساس اندیس قطعه زمین
    const hash = Math.abs(Math.sin(idx * 12.9898) * 43758.5453) % 1;
    const py = groundY + 18 + hash * 36;
    ctx.fillStyle = pebbleColor;
    ctx.beginPath();
    ctx.ellipse(x + 22, py, 6 + hash * 6, 3 + hash * 2, 0, 0, Math.PI * 2);
    ctx.fill();

    if (hash > 0.45) {
      ctx.fillStyle = tuftColor;
      ctx.beginPath();
      ctx.moveTo(x + 54, groundY - 2);
      ctx.lineTo(x + 48, groundY - 14);
      ctx.lineTo(x + 56, groundY - 7);
      ctx.lineTo(x + 61, groundY - 16);
      ctx.lineTo(x + 66, groundY - 2);
      ctx.closePath();
      ctx.fill();
    }
  }
}

/** رسم مانع خار و کاکتوس بیابانی (تکی، دوتایی یا بلند) همراه با گل رنگی بالای آن */
function drawSpike(
  ctx: CanvasRenderingContext2D,
  obs: Obstacle,
  nightBlend: number,
): void {
  const { x, y, width, height, kind, colorVariant } = obs;
  const stemColor = lerpHex(
    colorVariant === 0 ? '#15803d' : colorVariant === 1 ? '#166534' : '#0f766e',
    '#115e59',
    nightBlend,
  );
  const highlightColor = lerpHex('#4ade80', '#2dd4bf', nightBlend);
  const thornColor = lerpHex('#fef08a', '#fbbf24', nightBlend);
  const bloomColor = lerpHex('#f43f5e', '#fb7185', nightBlend);

  const drawSingleCactus = (
    cx: number,
    cy: number,
    cw: number,
    ch: number,
  ) => {
    ctx.save();
    ctx.fillStyle = stemColor;
    ctx.strokeStyle = lerpHex('#052e16', '#042f2e', nightBlend);
    ctx.lineWidth = 2.5;

    const trunkW = cw * 0.48;
    const trunkX = cx + (cw - trunkW) / 2;
    ctx.beginPath();
    ctx.roundRect(trunkX, cy + 4, trunkW, ch - 4, [12, 12, 2, 2]);
    ctx.fill();
    ctx.stroke();

    // بازوهای چپ و راست کاکتوس
    ctx.beginPath();
    ctx.roundRect(cx + 2, cy + ch * 0.34, cw * 0.3, ch * 0.3, 6);
    ctx.roundRect(cx + cw - cw * 0.32, cy + ch * 0.24, cw * 0.3, ch * 0.32, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = highlightColor;
    ctx.globalAlpha = 0.45;
    ctx.fillRect(trunkX + 4, cy + 10, 4, ch - 18);
    ctx.globalAlpha = 1;

    // تیغ‌های زرد تیز در کنار تنه
    ctx.fillStyle = thornColor;
    const thornRows = 4;
    for (let r = 0; r < thornRows; r++) {
      const ty = cy + 12 + r * ((ch - 20) / thornRows);
      ctx.beginPath();
      ctx.moveTo(trunkX, ty);
      ctx.lineTo(trunkX - 7, ty - 3);
      ctx.lineTo(trunkX, ty + 4);
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(trunkX + trunkW, ty + 4);
      ctx.lineTo(trunkX + trunkW + 7, ty + 1);
      ctx.lineTo(trunkX + trunkW, ty + 8);
      ctx.fill();
    }

    // گل قرمز در تاج کاکتوس
    ctx.fillStyle = bloomColor;
    ctx.beginPath();
    ctx.arc(cx + cw / 2, cy + 4, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(cx + cw / 2, cy + 4, 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  };

  if (kind === 'spike_double') {
    drawSingleCactus(x, y + 4, width * 0.52, height - 4);
    drawSingleCactus(x + width * 0.46, y, width * 0.54, height);
  } else {
    drawSingleCactus(x, y, width, height);
  }
}

/** رسم پرنده در حال بال زدن که رو به چپ (به سمت دایناسور) پرواز می‌کند */
function drawBird(
  ctx: CanvasRenderingContext2D,
  obs: Obstacle,
  nightBlend: number,
): void {
  const { x, y, width, height, wingTime } = obs;
  const flap = Math.sin(wingTime);
  const cx = x + width * 0.5;
  const cy = y + height * 0.55;

  ctx.save();
  ctx.translate(cx, cy);

  const bodyColor = lerpHex('#7c3aed', '#a855f7', nightBlend);
  const wingColor = lerpHex('#ec4899', '#f472b6', nightBlend);
  const beakColor = lerpHex('#f59e0b', '#fbbf24', nightBlend);

  // بال عقبی
  ctx.fillStyle = lerpHex('#5b21b6', '#7e22ce', nightBlend);
  ctx.beginPath();
  ctx.moveTo(-4, -2);
  ctx.quadraticCurveTo(6, -24 * flap - 6, 18, -14 * flap);
  ctx.lineTo(6, 4);
  ctx.closePath();
  ctx.fill();

  // بدنه و دم
  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.ellipse(0, 2, 18, 9, -0.08, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(14, 0);
  ctx.lineTo(28, -5);
  ctx.lineTo(25, 4);
  ctx.closePath();
  ctx.fill();

  // سر و کاکل
  ctx.beginPath();
  ctx.arc(-16, -2, 8.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = wingColor;
  ctx.beginPath();
  ctx.moveTo(-14, -9);
  ctx.lineTo(-2, -16);
  ctx.lineTo(-8, -4);
  ctx.closePath();
  ctx.fill();

  // منقار تیز رو به دایناسور
  ctx.fillStyle = beakColor;
  ctx.beginPath();
  ctx.moveTo(-22, -4);
  ctx.lineTo(-34, 0);
  ctx.lineTo(-21, 4);
  ctx.closePath();
  ctx.fill();

  // چشم (در شب زرد درخشان می‌شود)
  ctx.fillStyle = nightBlend > 0.4 ? '#fde047' : '#ffffff';
  ctx.beginPath();
  ctx.arc(-18, -3, 2.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(-19, -3, 1.4, 0, Math.PI * 2);
  ctx.fill();

  // بال جلویی متحرک
  ctx.fillStyle = wingColor;
  ctx.strokeStyle = '#3b0764';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-4, 0);
  ctx.quadraticCurveTo(8, -28 * flap - 4, 20, -18 * flap + 2);
  ctx.lineTo(8, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

/** رسم صخره عظیم‌الجثه و چرخان به همراه ترک‌ها و لکه‌های خون چسبیده به آن */
function drawGiantBoulder(
  ctx: CanvasRenderingContext2D,
  obs: Obstacle,
  world: WorldState,
  nightBlend: number,
): void {
  const { x, y, width, height, rotation } = obs;
  const cx = x + width * 0.5;
  const cy = y + height * 0.5;
  const rx = width * 0.5;
  const ry = height * 0.5;

  ctx.save();

  // سایه سنگین روی زمین
  ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
  ctx.beginPath();
  ctx.ellipse(cx, world.groundY + 6, rx * 0.85, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(cx, cy);
  ctx.rotate(rotation);

  // شکل چندضلعی ناصاف صخره
  ctx.fillStyle = lerpHex('#57534e', '#334155', nightBlend);
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 5;

  const points = 14;
  ctx.beginPath();
  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2;
    const jag = i % 2 === 0 ? 1.0 : 0.93;
    const px = Math.cos(a) * rx * jag;
    const py = Math.sin(a) * ry * jag;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // بخش روشن‌تر برای حس سه‌بعدی بودن سنگ
  ctx.fillStyle = lerpHex('#78716c', '#475569', nightBlend);
  ctx.beginPath();
  ctx.arc(-rx * 0.18, -ry * 0.18, rx * 0.48, 0, Math.PI * 2);
  ctx.fill();

  // ترک‌های عمیق و رگه‌های سرخ درون سنگ
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.7)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-rx * 0.55, -ry * 0.25);
  ctx.lineTo(-rx * 0.1, -ry * 0.05);
  ctx.lineTo(-rx * 0.3, ry * 0.32);
  ctx.moveTo(rx * 0.2, -ry * 0.45);
  ctx.lineTo(rx * 0.05, 0);
  ctx.lineTo(rx * 0.42, ry * 0.28);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(239, 68, 68, 0.48)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-rx * 0.6, ry * 0.16);
  ctx.lineTo(-rx * 0.22, ry * 0.12);
  ctx.lineTo(-rx * 0.05, ry * 0.48);
  ctx.stroke();

  ctx.restore();

  // لکه‌های خون چسبیده به بخش جلویی صخره
  for (const decal of world.bloodDecals) {
    if (!decal.onBoulder) continue;
    ctx.save();
    ctx.fillStyle = decal.color;
    ctx.globalAlpha = 0.92;
    ctx.beginPath();
    ctx.ellipse(
      x + decal.boulderOffsetX,
      y + decal.boulderOffsetY,
      decal.radiusX,
      decal.radiusY,
      -0.3,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.restore();
  }
}

/** رسم دایناسور در ۴ حالت: دویدن ایستاده، خمیده، له شده زیر صخره، یا کوچک‌شده در نوک مرغ */
function drawDino(ctx: CanvasRenderingContext2D, world: WorldState): void {
  const { dino, groundY } = world;
  // وقتی کاملاً داخل منقار مرغ بلعیده شد، دیگر رسم نمی‌شود
  if (dino.eatenProgress >= 0.96) return;

  const cx = dino.x + dino.width * 0.5;

  // سایه دایناسور روی زمین که با بالا رفتن در هوا کوچک‌تر می‌شود
  const airHeight = Math.max(0, groundY - dino.y);
  const shadowScale = Math.max(0.35, 1 - airHeight / 220);
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.beginPath();
  ctx.ellipse(
    cx,
    groundY + 4,
    dino.squished ? 52 : 24 * shadowScale,
    dino.squished ? 7 : 5 * shadowScale,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();
  ctx.restore();

  // حالت له شدن زیر صخره غول‌پیکر
  if (dino.squished) {
    const p = dino.squishProgress;
    const flatH = lerp(42, 13, p);
    const flatW = lerp(58, 96, p);
    ctx.save();
    ctx.translate(cx, groundY);

    ctx.fillStyle = '#059669';
    ctx.beginPath();
    ctx.ellipse(-flatW * 0.48, -flatH * 0.3, 18, 5, -0.1, 0, Math.PI * 2);
    ctx.ellipse(flatW * 0.35, -3, 16, 4, 0.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = dino.hitFlashTimer > 0 ? '#ffffff' : '#10b981';
    ctx.strokeStyle = '#064e3b';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, -flatH * 0.5, flatW * 0.5, flatH * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.ellipse(6, -flatH * 0.22, flatW * 0.32, flatH * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();

    // زبان بیرون افتاده و چشم ضربدری
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.ellipse(flatW * 0.45, -3, 9, 3.5, 0.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    const ex = flatW * 0.22;
    const ey = -flatH * 0.58;
    ctx.beginPath();
    ctx.moveTo(ex - 4, ey - 4);
    ctx.lineTo(ex + 4, ey + 4);
    ctx.moveTo(ex + 4, ey - 4);
    ctx.lineTo(ex - 4, ey + 4);
    ctx.stroke();

    ctx.restore();
    return;
  }

  ctx.save();
  if (dino.eatenProgress > 0) {
    // کوچک شدن دایناسور به اندازه یک دانه و پرتاب شدن مستقیم به داخل نوک مرغ خشمگین
    const ep = dino.eatenProgress;
    if (ep < 0.45) {
      const t = ep / 0.45;
      const shrink = lerp(1, 0.22, t);
      ctx.translate(cx, dino.y);
      ctx.scale(shrink, shrink);
    } else {
      const t = (ep - 0.45) / 0.55;
      const px = lerp(cx, world.chicken.beakX, t);
      const py = lerp(dino.y, world.chicken.beakY, t) - Math.sin(t * Math.PI) * 28;
      const shrink = lerp(0.22, 0.12, t);
      ctx.translate(px, py);
      ctx.rotate(-t * 2.2);
      ctx.scale(shrink, shrink);
    }
  } else {
    ctx.translate(cx, dino.y);
    ctx.scale(dino.scaleX, dino.scaleY);
  }

  // چشمک زدن دایناسور در مدت زمان ضدضربه بودن
  if (dino.invulnTimer > 0 && Math.floor(dino.invulnTimer * 16) % 2 === 0) {
    ctx.globalAlpha = 0.42;
  }

  const flash = dino.hitFlashTimer > 0;
  const bodyColor = flash ? '#ffffff' : '#10b981';
  const darkGreen = flash ? '#ffffff' : '#047857';
  const bellyColor = flash ? '#ffffff' : '#fde68a';
  const crestColor = flash ? '#ffffff' : '#f97316';
  const outlineColor = '#064e3b';

  const crouching = dino.isDucking && dino.isGrounded;
  const legCycle = Math.sin(dino.strideDistance * 0.12);
  const legLiftA = dino.isGrounded ? Math.max(0, legCycle) * 10 : 6;
  const legLiftB = dino.isGrounded ? Math.max(0, -legCycle) * 10 : 2;

  if (crouching) {
    // حالت خمیده و آیرودینامیک برای فرار از پرنده‌ها
    ctx.fillStyle = darkGreen;
    ctx.fillRect(-10 + legCycle * 8, -14 - legLiftB * 0.6, 9, 14);

    ctx.fillStyle = bodyColor;
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-20, -24);
    ctx.lineTo(-42, -30);
    ctx.lineTo(-22, -12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.roundRect(-24, -34, 48, 22, 10);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.roundRect(14, -36, 26, 20, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = bellyColor;
    ctx.beginPath();
    ctx.roundRect(-14, -19, 28, 7, 4);
    ctx.fill();

    ctx.fillStyle = crestColor;
    for (let i = 0; i < 3; i++) {
      const sx = -16 + i * 11;
      ctx.beginPath();
      ctx.moveTo(sx, -34);
      ctx.lineTo(sx + 4, -42);
      ctx.lineTo(sx + 8, -34);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = bodyColor;
    ctx.fillRect(2 - legCycle * 8, -14 - legLiftA * 0.6, 9, 14);

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(28, -28, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(29.5, -28, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // حالت ایستاده و دویدن سریع
    const bob = dino.isGrounded ? Math.abs(legCycle) * 2.5 : 0;
    ctx.translate(0, -bob);

    ctx.fillStyle = darkGreen;
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-9 + legCycle * 9, -20 - legLiftB, 10, 20, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.moveTo(-14, -36);
    ctx.lineTo(-34, -44 + legCycle * 3);
    ctx.lineTo(-16, -20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = crestColor;
    for (let i = 0; i < 4; i++) {
      const sy = -58 + i * 9;
      const sx = -15 - i * 1.5;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - 8, sy + 4);
      ctx.lineTo(sx, sy + 8);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.roundRect(-16, -48, 30, 32, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = bellyColor;
    ctx.beginPath();
    ctx.ellipse(6, -32, 7, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.roundRect(10, -37, 12, 6, 3);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.roundRect(-6, -70, 34, 26, 9);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(14, -52);
    ctx.lineTo(27, -53);
    ctx.stroke();

    if (dino.blinkTimer > 0) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(15, -60, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(16.8, -60, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(11, -60);
      ctx.lineTo(20, -60);
      ctx.stroke();
    }

    ctx.fillStyle = bodyColor;
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(0 - legCycle * 9, -20 - legLiftA, 10, 20, 4);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * رسم مرغ خشمگین (با مقیاس ۲ برابر) که پشت سر دایناسور می‌دود و با منقار خود او را می‌خورد
 */
function drawAngryChicken(
  ctx: CanvasRenderingContext2D,
  world: WorldState,
): void {
  const { chicken, groundY, dino } = world;
  const cx = chicken.x;
  const cy = chicken.y;
  const legCycle = Math.sin(chicken.strideDistance * 0.14);
  const bob = chicken.eating ? 0 : Math.abs(legCycle) * 10;
  const angerLevel = dino.maxHp - dino.hp; // میزان خشم مرغ بر اساس جان از دست رفته دایناسور (۰ تا ۳)

  // سایه روی زمین متناسب با مقیاس فعلی مرغ (CHICKEN_SCALE = 2)
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
  ctx.beginPath();
  ctx.ellipse(
    cx + Math.sin(chicken.peckAngle) * 12 * CHICKEN_SCALE,
    groundY + 6,
    24 * CHICKEN_SCALE,
    6 * CHICKEN_SCALE,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(cx, cy - bob);
  ctx.rotate(chicken.peckAngle);
  ctx.scale(
    CHICKEN_SCALE * chicken.gulpScale,
    CHICKEN_SCALE * chicken.gulpScale,
  );

  const legLiftA = Math.max(0, legCycle) * 11;
  const legLiftB = Math.max(0, -legCycle) * 11;

  // پای عقبی نارنجی
  ctx.strokeStyle = '#ea580c';
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-6, -14);
  ctx.lineTo(-8 + legCycle * 10, -2 - legLiftB);
  ctx.lineTo(-1 + legCycle * 10, -2 - legLiftB);
  ctx.stroke();

  // پرهای دم
  ctx.fillStyle = '#f97316';
  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-18, -28);
  ctx.lineTo(-36, -42 + legCycle * 4);
  ctx.lineTo(-26, -24);
  ctx.lineTo(-38, -26);
  ctx.lineTo(-20, -16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // بدن پرپشت سفید-کرم
  ctx.fillStyle = '#fffbeb';
  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(0, -28, 24, 20, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // سایه سینه
  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.ellipse(6, -24, 14, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  // غبغب قرمز زیر گلو
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.ellipse(22, -31, 4.5, 6.5, 0.2, 0, Math.PI * 2);
  ctx.fill();

  // سر مرغ
  ctx.fillStyle = '#fffbeb';
  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(16, -44, 13.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // تاج قرمز دندانه‌دار بالای سر
  ctx.fillStyle = '#ef4444';
  ctx.strokeStyle = '#7f1d1d';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(6, -54);
  ctx.lineTo(9, -65);
  ctx.lineTo(14, -57);
  ctx.lineTo(19, -67);
  ctx.lineTo(23, -57);
  ctx.lineTo(27, -63);
  ctx.lineTo(26, -52);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // منقار طلایی تیز (هنگام حمله کاملاً باز می‌شود و روی دایناسور بسته می‌شود)
  let beakOpen = 0.08;
  if (chicken.eating) {
    if (chicken.eatProgress < 0.52) {
      beakOpen = 0.95;
    } else if (chicken.eatProgress < 0.68) {
      beakOpen = lerp(0.95, 0.05, (chicken.eatProgress - 0.52) / 0.16);
    } else {
      beakOpen = 0.05;
    }
  } else if (angerLevel >= 2) {
    beakOpen = 0.28 + Math.abs(Math.sin(world.elapsedTime * 14)) * 0.24;
  }

  ctx.fillStyle = '#f59e0b';
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 1.8;
  // فک بالایی منقار
  ctx.beginPath();
  ctx.moveTo(26, -46);
  ctx.lineTo(42, -44 - beakOpen * 9);
  ctx.lineTo(27, -41);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // فک پایینی منقار
  ctx.beginPath();
  ctx.moveTo(26, -41);
  ctx.lineTo(40, -39 + beakOpen * 10);
  ctx.lineTo(25, -36);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // چشم قرمز عصبانی + ابروی اخمو
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(20, -45, 4.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.arc(21.4, -45, 2.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(13, -52);
  ctx.lineTo(25, -47);
  ctx.stroke();

  // بال کوچک در حال بال زدن
  const wingTilt = Math.sin(chicken.strideDistance * 0.22) * 0.45;
  ctx.save();
  ctx.translate(-2, -29);
  ctx.rotate(wingTilt);
  ctx.fillStyle = '#fde68a';
  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(-4, 0, 12, 7.5, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // پای جلویی نارنجی
  ctx.strokeStyle = '#f97316';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(5, -14);
  ctx.lineTo(3 - legCycle * 10, -2 - legLiftA);
  ctx.lineTo(10 - legCycle * 10, -2 - legLiftA);
  ctx.stroke();

  // علامت عصبانیت بالای سر مرغ بعد از آسیب دیدن دایناسور
  if (angerLevel >= 1 && !chicken.eating) {
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(2, -62);
    ctx.lineTo(-4, -70);
    ctx.moveTo(-4, -60);
    ctx.lineTo(-10, -64);
    ctx.stroke();
  }

  ctx.restore();
}

/** رسم کادر اعلان رویدادها (شروع شب یا هشدار صخره غول‌پیکر) روی بوم بازی */
function drawCanvasBanner(
  ctx: CanvasRenderingContext2D,
  w: number,
  groundY: number,
  banner: NonNullable<WorldState['banner']>,
): void {
  const alpha = Math.min(1, banner.timer * 1.4);
  ctx.save();
  ctx.globalAlpha = alpha;
  const bx = w * 0.5;
  const by = Math.max(96, groundY * 0.24);

  const bg =
    banner.tone === 'danger'
      ? 'rgba(153, 27, 27, 0.88)'
      : 'rgba(15, 23, 42, 0.84)';
  const border =
    banner.tone === 'danger'
      ? 'rgba(252, 165, 165, 0.65)'
      : 'rgba(125, 211, 252, 0.55)';

  ctx.font = '700 24px Vazirmatn, sans-serif';
  const textW = ctx.measureText(banner.text).width;
  const boxW = Math.max(320, textW + 72);
  const boxH = 80;

  ctx.fillStyle = bg;
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(bx - boxW / 2, by - boxH / 2, boxW, boxH, 16);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = banner.tone === 'danger' ? '#fef2f2' : '#f8fafc';
  ctx.fillText(banner.text, bx, by - 13);

  ctx.font = '600 15px Vazirmatn, sans-serif';
  ctx.fillStyle = banner.tone === 'danger' ? '#fecaca' : '#cbd5e1';
  ctx.fillText(banner.subtext, bx, by + 16);

  ctx.restore();
}
