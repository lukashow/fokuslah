'use client';

/** Self-hosted cozy fireplace scene: static SVG room plus a procedural canvasNode overlay. */
import { useEffect, useRef } from 'react';
import { FIREPLACE_SVG } from './fireplace-scene';

export function FireplaceAmbience({ paused = false }: { paused?: boolean }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (paused) return;
    const rootEl = root.current;
    if (!rootEl) return;

    const canvasEl = rootEl.querySelector<HTMLCanvasElement>('.fireplace-fx');
    if (!canvasEl) return;
    const context = canvasEl.getContext('2d');
    if (!context) return;
    const canvasNode: HTMLCanvasElement = canvasEl;
    const ctx2d: CanvasRenderingContext2D = context;
    // Virtual resolution matches SVG viewBox 1600x900
    const VIRTUAL_W = 1600;
    const VIRTUAL_H = 900;

    // Resize canvasNode cleanly to match device pixel ratio
    function resizeCanvas() {
      const rect = canvasNode.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvasNode.width = Math.max(1, Math.floor(rect.width * dpr));
      canvasNode.height = Math.max(1, Math.floor(rect.height * dpr));
    }
    resizeCanvas();

    // -------------------------------------------------------------
    // 1. REAL-TIME WALL CLOCK ANIMATION
    // -------------------------------------------------------------
    const hourHand = rootEl.querySelector<SVGLineElement>('#clockHourHand');
    const minuteHand = rootEl.querySelector<SVGLineElement>('#clockMinuteHand');
    const secondHand = rootEl.querySelector<SVGLineElement>('#clockSecondHand');
    if (!hourHand || !minuteHand || !secondHand) return;
    const hour: SVGLineElement = hourHand;
    const minute: SVGLineElement = minuteHand;
    const second: SVGLineElement = secondHand;

    function updateClock() {
      const now = new Date();
      const sec = now.getSeconds() + now.getMilliseconds() / 1000;
      const min = now.getMinutes() + sec / 60;
      const hr = (now.getHours() % 12) + min / 60;

      hour.setAttribute('transform', `rotate(${hr * 30})`);
      minute.setAttribute('transform', `rotate(${min * 6})`);
      second.setAttribute('transform', `rotate(${sec * 6})`);
    }

    // -------------------------------------------------------------
    // 2. SNOWFALL OUTSIDE THE 4 NIGHT WINDOWS
    // -------------------------------------------------------------
    const windowRegions = [
      { x: 68, y: 68, w: 109, h: 468 }, // Outer Left
      { x: 250, y: 95, w: 180, h: 382 }, // Inner Left
      { x: 1170, y: 95, w: 180, h: 382 }, // Inner Right
      { x: 1423, y: 68, w: 109, h: 468 }, // Outer Right
    ];

    type Snowflake = {
      winIdx: number;
      x: number;
      y: number;
      r: number;
      vy: number;
      driftAmp: number;
      driftFreq: number;
      phase: number;
      alpha: number;
    };
    const snowflakes: Snowflake[] = [];
    windowRegions.forEach((win, idx) => {
      const count = idx === 1 || idx === 2 ? 26 : 16;
      for (let i = 0; i < count; i++) {
        snowflakes.push({
          winIdx: idx,
          x: win.x + Math.random() * win.w,
          y: win.y + Math.random() * win.h,
          r: 1.1 + Math.random() * 1.9,
          vy: 14 + Math.random() * 20,
          driftAmp: 4 + Math.random() * 8,
          driftFreq: 0.7 + Math.random() * 1.3,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.35 + Math.random() * 0.45,
        });
      }
    });

    function updateAndDrawSnow(dt: number, time: number) {
      snowflakes.forEach((s) => {
        const win = windowRegions[s.winIdx];
        s.y += s.vy * dt;
        if (s.y > win.y + win.h) {
          s.y = win.y;
          s.x = win.x + Math.random() * win.w;
        }
        const drawX = s.x + Math.sin(time * s.driftFreq + s.phase) * s.driftAmp;

        // Keep strictly inside window bounds
        if (drawX >= win.x && drawX <= win.x + win.w) {
          ctx2d.beginPath();
          ctx2d.arc(drawX, s.y, s.r, 0, Math.PI * 2);
          ctx2d.fillStyle = `rgba(215, 232, 255, ${s.alpha})`;
          ctx2d.fill();
        }
      });
    }

    // -------------------------------------------------------------
    // 3. ORGANIC ILLUSTRATED FIRE & RISING EMBERS
    // -------------------------------------------------------------
    let fireBoost = 0; // Decays smoothly for occasional brighter fire
    type Ember = {
      x: number;
      y: number;
      vx: number;
      vy: number;
      size: number;
      life: number;
      maxLife: number;
      wobblePhase: number;
      wobbleSpeed: number;
    };
    const embers: Ember[] = [];

    function spawnEmber(burst = false) {
      embers.push({
        x: 715 + Math.random() * 170,
        y: 660 + Math.random() * 35,
        vx: (Math.random() - 0.5) * (burst ? 95 : 32),
        vy: -(burst ? 130 + Math.random() * 140 : 65 + Math.random() * 95),
        size: 1.4 + Math.random() * 2.6,
        life: 0,
        maxLife: 1.4 + Math.random() * 2.1,
        wobblePhase: Math.random() * Math.PI * 2,
        wobbleSpeed: 3 + Math.random() * 4,
      });
    }

    // Seed initial embers
    for (let i = 0; i < 24; i++) {
      spawnEmber(false);
      embers[i].life = Math.random() * embers[i].maxLife;
    }

    // Clip helper matching the fireplace arch so flames stay inside the firebox
    function clipHearthArch() {
      ctx2d.beginPath();
      ctx2d.moveTo(575, 735);
      ctx2d.lineTo(575, 535);
      ctx2d.bezierCurveTo(575, 415, 1025, 415, 1025, 535);
      ctx2d.lineTo(1025, 735);
      ctx2d.closePath();
      ctx2d.clip();
    }

    // Draws an organic layered stylized tongue of flame matching the illustration's aesthetic
    function drawFlameTongue(
      baseX: number,
      baseY: number,
      width: number,
      height: number,
      swayTop: number,
      swayMid: number,
      colorStop1: string,
      colorStop2: string,
    ) {
      const grad = ctx2d.createLinearGradient(baseX, baseY, baseX + swayTop * 0.5, baseY - height);
      grad.addColorStop(0, colorStop1);
      grad.addColorStop(0.68, colorStop2);
      grad.addColorStop(1, 'rgba(255, 110, 15, 0)');

      ctx2d.beginPath();
      ctx2d.moveTo(baseX - width * 0.5, baseY);

      // Left side curve up to tip
      ctx2d.bezierCurveTo(
        baseX - width * 0.72 + swayMid * 0.6,
        baseY - height * 0.34,
        baseX - width * 0.25 + swayMid,
        baseY - height * 0.72,
        baseX + swayTop,
        baseY - height,
      );

      // Right side curve back down to base
      ctx2d.bezierCurveTo(
        baseX + width * 0.32 + swayMid * 0.85,
        baseY - height * 0.66,
        baseX + width * 0.68 + swayMid * 0.4,
        baseY - height * 0.3,
        baseX + width * 0.5,
        baseY,
      );

      ctx2d.closePath();
      ctx2d.fillStyle = grad;
      ctx2d.fill();
    }

    function drawFireplaceAnimation(dt: number, time: number) {
      // Decay fire boost
      if (fireBoost > 0) {
        fireBoost = Math.max(0, fireBoost - dt * 0.45);
      }

      const intensity = 1 + fireBoost * 0.38;

      ctx2d.save();
      clipHearthArch();

      // 1. Soft radial bloom behind flames
      const bloomRadius = (185 + Math.sin(time * 7.5) * 14) * intensity;
      const bloom = ctx2d.createRadialGradient(800, 625, 15, 800, 625, bloomRadius);
      bloom.addColorStop(0, 'rgba(255, 238, 150, 0.72)');
      bloom.addColorStop(0.45, 'rgba(255, 145, 30, 0.36)');
      bloom.addColorStop(1, 'rgba(255, 90, 10, 0)');
      ctx2d.fillStyle = bloom;
      ctx2d.fillRect(575, 420, 450, 315);

      // 2. Outer Rich Orange-Amber Flame Tongues (Main central spire + side licks)
      const mainSway = Math.sin(time * 4.6) * 18 + Math.cos(time * 8.1) * 7;
      const leftSway = Math.cos(time * 5.3 + 1.1) * 15;
      const rightSway = Math.sin(time * 5.8 + 2.3) * 16;

      // Left secondary flame lick
      drawFlameTongue(
        742,
        700,
        92 * intensity,
        (168 + Math.sin(time * 6.4) * 18) * intensity,
        leftSway - 12,
        leftSway * 0.6,
        '#ff7b19',
        '#ffb32c',
      );

      // Right secondary flame lick (iconic curved side tongue from illustration)
      drawFlameTongue(
        854,
        700,
        98 * intensity,
        (185 + Math.cos(time * 6.1) * 20) * intensity,
        rightSway + 16,
        rightSway * 0.75,
        '#ff7b19',
        '#ffb32c',
      );

      // Tall central flame spire
      drawFlameTongue(
        796,
        702,
        145 * intensity,
        (248 + Math.sin(time * 5.2) * 22) * intensity,
        mainSway,
        mainSway * 0.65,
        '#ff881c',
        '#ffc93c',
      );

      // 3. Mid Golden-Yellow Layer
      drawFlameTongue(
        755,
        702,
        68 * intensity,
        (125 + Math.cos(time * 7.2) * 14) * intensity,
        leftSway * 0.7,
        leftSway * 0.4,
        '#ffbe33',
        '#ffe66d',
      );

      drawFlameTongue(
        842,
        702,
        72 * intensity,
        (135 + Math.sin(time * 7.6) * 15) * intensity,
        rightSway * 0.75,
        rightSway * 0.5,
        '#ffbe33',
        '#ffe66d',
      );

      drawFlameTongue(
        798,
        704,
        104 * intensity,
        (182 + Math.cos(time * 6.8) * 16) * intensity,
        mainSway * 0.72,
        mainSway * 0.48,
        '#ffc83b',
        '#fff08a',
      );

      // 4. Inner Bright White-Yellow Core
      drawFlameTongue(
        798,
        706,
        68 * intensity,
        (105 + Math.sin(time * 8.4) * 10) * intensity,
        mainSway * 0.4,
        mainSway * 0.25,
        '#fffbe0',
        '#ffe875',
      );

      // 5. Floating Glowing Embers
      if (Math.random() < 0.42 + fireBoost * 0.5) {
        spawnEmber(fireBoost > 0.5);
      }

      for (let i = embers.length - 1; i >= 0; i--) {
        const e = embers[i];
        e.life += dt;
        if (e.life >= e.maxLife) {
          embers.splice(i, 1);
          continue;
        }

        e.y += e.vy * dt;
        e.x += (e.vx + Math.sin(time * e.wobbleSpeed + e.wobblePhase) * 24) * dt;

        const progress = e.life / e.maxLife;
        const alpha = Math.sin((1 - progress) * Math.PI * 0.85);

        ctx2d.beginPath();
        ctx2d.arc(e.x, e.y, e.size * (1 - progress * 0.4), 0, Math.PI * 2);
        ctx2d.fillStyle =
          progress < 0.4 ? `rgba(255, 240, 150, ${alpha})` : `rgba(255, 130, 35, ${alpha})`;
        ctx2d.fill();
      }

      ctx2d.restore();

      // 6. FOREGROUND WROUGHT-IRON FIREPLACE GRATE / FENDER (Drawn in front of the fire!)
      drawIronGrate();
    }

    function drawIronGrate() {
      const leftX = 636;
      const rightX = 964;
      const topBarY = 678;
      const midBarY = 708;
      const bottomFootY = 733;

      ctx2d.save();
      ctx2d.lineCap = 'round';

      // Subtle warm rim reflection on top edge of iron bars
      ctx2d.strokeStyle = '#633c26';
      ctx2d.lineWidth = 5.5;
      ctx2d.beginPath();
      ctx2d.moveTo(leftX, topBarY - 1);
      ctx2d.lineTo(rightX, topBarY - 1);
      ctx2d.stroke();

      // Main dark wrought iron horizontal rails
      ctx2d.strokeStyle = '#121014';
      ctx2d.lineWidth = 5;
      ctx2d.beginPath();
      ctx2d.moveTo(leftX, topBarY);
      ctx2d.lineTo(rightX, topBarY);
      ctx2d.moveTo(leftX, midBarY);
      ctx2d.lineTo(rightX, midBarY);
      ctx2d.stroke();

      // Vertical pickets with pointed finials
      const numBars = 19;
      const step = (rightX - leftX) / (numBars - 1);

      for (let i = 0; i < numBars; i++) {
        const bx = leftX + i * step;
        const isPost = i === 0 || i === numBars - 1;
        const topTipY = isPost ? topBarY - 16 : topBarY - 11;
        const botEndY = isPost ? bottomFootY : midBarY + 14;

        // Warm orange rim highlight on inner side of bar
        ctx2d.strokeStyle = '#57331e';
        ctx2d.lineWidth = isPost ? 6 : 4;
        ctx2d.beginPath();
        ctx2d.moveTo(bx, topTipY);
        ctx2d.lineTo(bx, botEndY);
        ctx2d.stroke();

        // Dark iron bar core
        ctx2d.strokeStyle = '#121014';
        ctx2d.lineWidth = isPost ? 5 : 3.2;
        ctx2d.beginPath();
        ctx2d.moveTo(bx, topTipY + 1);
        ctx2d.lineTo(bx, botEndY);
        ctx2d.stroke();

        // End post ball finial & splayed foot
        if (isPost) {
          ctx2d.fillStyle = '#17141a';
          ctx2d.beginPath();
          ctx2d.arc(bx, topTipY, 4.5, 0, Math.PI * 2);
          ctx2d.fill();

          ctx2d.strokeStyle = '#121014';
          ctx2d.lineWidth = 4.5;
          ctx2d.beginPath();
          ctx2d.moveTo(bx - 6, bottomFootY);
          ctx2d.lineTo(bx + 6, bottomFootY);
          ctx2d.stroke();
        }
      }

      ctx2d.restore();
    }

    // -------------------------------------------------------------
    // 5. MAIN ANIMATION LOOP
    // -------------------------------------------------------------
    let lastTimestamp = 0;

    function animate(timestamp: number) {
      if (!lastTimestamp) lastTimestamp = timestamp;
      const dt = Math.min((timestamp - lastTimestamp) / 1000, 0.1);
      lastTimestamp = timestamp;
      const elapsedSec = timestamp / 1000;

      updateClock();

      // Clear & scale canvasNode to virtual 1600x900 coordinate system
      ctx2d.save();
      ctx2d.clearRect(0, 0, canvasNode.width, canvasNode.height);
      ctx2d.scale(canvasNode.width / VIRTUAL_W, canvasNode.height / VIRTUAL_H);

      updateAndDrawSnow(dt, elapsedSec);
      drawFireplaceAnimation(dt, elapsedSec);

      ctx2d.restore();
      if (running) requestAnimationFrame(animate);
    }

    resizeCanvas();
    const observer = new ResizeObserver(resizeCanvas);
    observer.observe(canvasNode);
    let running = true;
    requestAnimationFrame(animate);
    return () => {
      running = false;
      observer.disconnect();
    };
  }, [paused]);

  return (
    <div ref={root} className="fireplace-scene" aria-hidden="true">
      <style>{`    .fireplace-scene {
      position: absolute;
      inset: 0;
      overflow: hidden;
      background: #0d121d;
    }
    .fireplace-scene svg {
      display: block;
      width: 100%;
      height: 100%;
    }
    .fireplace-fx {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
    }
    @keyframes fpRoomGlow {
      0%, 100% { opacity: 0.72; transform: scale(1); }
      22% { opacity: 0.86; transform: scale(1.018); }
      47% { opacity: 0.68; transform: scale(0.99); }
      73% { opacity: 0.9; transform: scale(1.022); }
    }
    .fire-ambient-glow {
      transform-origin: 800px 620px;
      animation: fpRoomGlow 3.6s ease-in-out infinite;
      pointer-events: none;
    }
    @keyframes fpCandleFlicker {
      0%, 100% { transform: scaleY(1) scaleX(1) skewX(0deg); opacity: 0.95; }
      25% { transform: scaleY(1.08) scaleX(0.94) skewX(-2deg); opacity: 1; }
      50% { transform: scaleY(0.92) scaleX(1.04) skewX(2.5deg); opacity: 0.88; }
      75% { transform: scaleY(1.05) scaleX(0.96) skewX(-1.5deg); opacity: 0.98; }
    }
    .candle-flame {
      transform-box: fill-box;
      transform-origin: 50% 90%;
      animation: fpCandleFlicker 1.8s ease-in-out infinite;
    }
    .candle-flame-alt {
      transform-box: fill-box;
      transform-origin: 50% 90%;
      animation: fpCandleFlicker 2.2s ease-in-out infinite reverse;
    }
    @keyframes fpCurtainLeft {
      0%, 100% { transform: skewX(0deg); }
      50% { transform: skewX(0.65deg); }
    }
    @keyframes fpCurtainRight {
      0%, 100% { transform: skewX(0deg); }
      50% { transform: skewX(-0.65deg); }
    }
    .curtain-left {
      transform-origin: 80px 0px;
      animation: fpCurtainLeft 7s ease-in-out infinite;
    }
    .curtain-right {
      transform-origin: 1520px 0px;
      animation: fpCurtainRight 7.5s ease-in-out infinite;
    }
    @keyframes fpLampPulse {
      0%, 100% { opacity: 0.88; }
      50% { opacity: 0.96; }
    }
    .lamp-glow {
      animation: fpLampPulse 4.5s ease-in-out infinite;
    }
`}</style>
      <div dangerouslySetInnerHTML={{ __html: FIREPLACE_SVG }} />
      <canvas className="fireplace-fx" />
    </div>
  );
}
