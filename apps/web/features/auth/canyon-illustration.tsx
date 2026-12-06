'use client';

/**
 * Animated retro canyon for the auth screen. The scene follows the device clock
 * and can be scrubbed from the control that appears when the top-right corner is
 * hovered or focused. Purely local: no network requests, no stored frames
 * (PRV-01…09).
 */
import { useEffect, useMemo, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { useTranslations } from 'next-intl';
import { useCanyonTime } from './canyon-time';

function lerpColor(hexA: string, hexB: string, t: number): string {
  const numA = parseInt(hexA.replace('#', ''), 16);
  const numB = parseInt(hexB.replace('#', ''), 16);
  const rA = (numA >> 16) & 255;
  const gA = (numA >> 8) & 255;
  const bA = numA & 255;
  const rB = (numB >> 16) & 255;
  const gB = (numB >> 8) & 255;
  const bB = numB & 255;
  const r = Math.round(rA + (rB - rA) * t);
  const g = Math.round(gA + (gB - gA) * t);
  const b = Math.round(bA + (bB - bA) * t);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

type TimeKeyframe = {
  hour: number;
  sky: string[];
  sunGlow: string[];
  mountain: string[];
  mountainLit: string;
  rightCanyon: string[];
  farButte: string[];
  rockLit: string[];
  rockShadow: string[];
  cliffTop: string;
  slope: string[];
  river: string[];
  riverShimmer: string[];
  waterfall: string[];
  mist: string;
  mistOpacity: number;
  cloud: string[];
  moteColor: string;
  starOpacity: number;
  birdOpacity: number;
  treeTint: number;
};

type Scene = Omit<TimeKeyframe, 'hour'> & {
  periodName: string;
  isDay: boolean;
  sunX: number;
  sunY: number;
  sunOpacity: number;
  moonX: number;
  moonY: number;
  moonOpacity: number;
};

/** Keyframes for the time-of-day palette (0 to 24 hours). */
const TIME_KEYFRAMES: TimeKeyframe[] = [
  {
    hour: 0,
    sky: ['#050814', '#0b132b', '#162447', '#1f335c', '#243b6b'],
    sunGlow: ['#e0f2fe', '#7dd3fc', '#1d4ed8'],
    mountain: ['#131d36', '#0d1528'],
    mountainLit: '#2c4270',
    rightCanyon: ['#15203b', '#1e2e52', '#263a66', '#10182e'],
    farButte: ['#10182b', '#1c2a4a'],
    rockLit: ['#283a61', '#3b5487', '#5675b3'],
    rockShadow: ['#0d1324', '#080c17', '#04060d'],
    cliffTop: '#162624',
    slope: ['#122120', '#182b29', '#223b37'],
    river: ['#7dd3fc', '#38bdf8', '#1e3a5f', '#11223b', '#091221'],
    riverShimmer: ['#bae6fd', '#38bdf8'],
    waterfall: ['#e0f2fe', '#93c5fd', '#60a5fa'],
    mist: '#93c5fd',
    mistOpacity: 0.22,
    cloud: ['#172342', '#24355e', '#1e2d52', '#2d4170'],
    moteColor: '#a3e635',
    starOpacity: 0.95,
    birdOpacity: 0,
    treeTint: 0.38,
  },
  {
    hour: 6,
    sky: ['#6b7fb3', '#d4a39c', '#f5b076', '#ffe0a3', '#ffd285'],
    sunGlow: ['#fffbeb', '#fde047', '#f97316'],
    mountain: ['#c9826b', '#9e625c'],
    mountainLit: '#f7b98b',
    rightCanyon: ['#8f5e52', '#ab715e', '#bd8168', '#784d45'],
    farButte: ['#6e4c49', '#996a5d'],
    rockLit: ['#8f5e49', '#c78563', '#f2ad7e'],
    rockShadow: ['#4f3534', '#382526', '#26181a'],
    cliffTop: '#687342',
    slope: ['#7c8549', '#6b7540', '#9ca356'],
    river: ['#fef08a', '#f59e0b', '#8c6d53', '#495246', '#263029'],
    riverShimmer: ['#fef9c3', '#fdba74'],
    waterfall: ['#fffbeb', '#e2e8f0', '#cbd5e1'],
    mist: '#ffedd5',
    mistOpacity: 0.42,
    cloud: ['#e0a189', '#f7cbb2', '#d9937e', '#fbd6be'],
    moteColor: '#fef08a',
    starOpacity: 0,
    birdOpacity: 1,
    treeTint: 0.92,
  },
  {
    hour: 13,
    sky: ['#1e6091', '#348aa7', '#5aa9e6', '#8ecae6', '#bde0fe'],
    sunGlow: ['#ffffff', '#fef9c3', '#38bdf8'],
    mountain: ['#6d8ea8', '#54738e'],
    mountainLit: '#9dc0db',
    rightCanyon: ['#9c7554', '#b88b63', '#cfa074', '#826044'],
    farButte: ['#6e675f', '#9c8c7a'],
    rockLit: ['#a8794d', '#d9a46c', '#f5c98e'],
    rockShadow: ['#594436', '#423228', '#2e221b'],
    cliffTop: '#6b8e3a',
    slope: ['#7ea343', '#6b8f39', '#9ec255'],
    river: ['#e0f2fe', '#7dd3fc', '#38bdf8', '#0284c7', '#0369a1'],
    riverShimmer: ['#ffffff', '#bae6fd'],
    waterfall: ['#ffffff', '#f0f9ff', '#bae6fd'],
    mist: '#f0f9ff',
    mistOpacity: 0.16,
    cloud: ['#e2e8f0', '#ffffff', '#cbd5e1', '#f8fafc'],
    moteColor: '#ffffff',
    starOpacity: 0,
    birdOpacity: 1,
    treeTint: 1.15,
  },
  {
    hour: 18.5,
    sky: ['#8fa0b3', '#d4b48c', '#f3b664', '#ffe39f', '#f7c873'],
    sunGlow: ['#fffbe6', '#ffe484', '#f59e0b'],
    mountain: ['#d99b52', '#b07c4f'],
    mountainLit: '#f6ca83',
    rightCanyon: ['#9e744c', '#b88758', '#c99663', '#8a6240'],
    farButte: ['#7a5b43', '#a67c56'],
    rockLit: ['#9c6f47', '#d49b63', '#f2be7e'],
    rockShadow: ['#5e4332', '#433025', '#2e211b'],
    cliffTop: '#7a793d',
    slope: ['#8f8c49', '#7c7d41', '#b0a454'],
    river: ['#fff3b0', '#f2b866', '#9c7c54', '#525949', '#2c352d'],
    riverShimmer: ['#fff7cc', '#ffd166'],
    waterfall: ['#fffbeb', '#e2e8f0', '#cbd5e1'],
    mist: '#ffedd5',
    mistOpacity: 0.38,
    cloud: ['#e8b882', '#f8d7a4', '#e2aa72', '#fce2b6'],
    moteColor: '#fff3b0',
    starOpacity: 0,
    birdOpacity: 1,
    treeTint: 1,
  },
  {
    hour: 21,
    sky: ['#0b1026', '#182042', '#2b2d5c', '#4a3563', '#362b54'],
    sunGlow: ['#e0f2fe', '#93c5fd', '#3b82f6'],
    mountain: ['#24294a', '#191d36'],
    mountainLit: '#464d7a',
    rightCanyon: ['#252845', '#323659', '#3f436b', '#1c1f36'],
    farButte: ['#1d2038', '#2d3152'],
    rockLit: ['#393e66', '#535a8c', '#747db8'],
    rockShadow: ['#16182b', '#0f101f', '#090a14'],
    cliffTop: '#1f2e2b',
    slope: ['#1d2b28', '#243632', '#314742'],
    river: ['#bae6fd', '#60a5fa', '#2d4670', '#192945', '#0f182b'],
    riverShimmer: ['#e0f2fe', '#7dd3fc'],
    waterfall: ['#e0f2fe', '#bae6fd', '#7dd3fc'],
    mist: '#bfdbfe',
    mistOpacity: 0.28,
    cloud: ['#272c4d', '#3a406b', '#2e3357', '#495080'],
    moteColor: '#bef264',
    starOpacity: 0.65,
    birdOpacity: 0.2,
    treeTint: 0.48,
  },
  {
    hour: 24,
    sky: ['#050814', '#0b132b', '#162447', '#1f335c', '#243b6b'],
    sunGlow: ['#e0f2fe', '#7dd3fc', '#1d4ed8'],
    mountain: ['#131d36', '#0d1528'],
    mountainLit: '#2c4270',
    rightCanyon: ['#15203b', '#1e2e52', '#263a66', '#10182e'],
    farButte: ['#10182b', '#1c2a4a'],
    rockLit: ['#283a61', '#3b5487', '#5675b3'],
    rockShadow: ['#0d1324', '#080c17', '#04060d'],
    cliffTop: '#162624',
    slope: ['#122120', '#182b29', '#223b37'],
    river: ['#7dd3fc', '#38bdf8', '#1e3a5f', '#11223b', '#091221'],
    riverShimmer: ['#bae6fd', '#38bdf8'],
    waterfall: ['#e0f2fe', '#93c5fd', '#60a5fa'],
    mist: '#93c5fd',
    mistOpacity: 0.22,
    cloud: ['#172342', '#24355e', '#1e2d52', '#2d4170'],
    moteColor: '#a3e635',
    starOpacity: 0.95,
    birdOpacity: 0,
    treeTint: 0.38,
  },
];

const mix = (a: string[], b: string[], t: number): string[] =>
  a.map((color, i) => lerpColor(color, b[i], t));

/** Computes the interpolated palette and celestial positions for any hour (0..24). */
function getSceneForHour(hour: number): Scene {
  const h = ((hour % 24) + 24) % 24;
  let k1 = TIME_KEYFRAMES[0];
  let k2 = TIME_KEYFRAMES[1];

  for (let i = 0; i < TIME_KEYFRAMES.length - 1; i++) {
    if (h >= TIME_KEYFRAMES[i].hour && h <= TIME_KEYFRAMES[i + 1].hour) {
      k1 = TIME_KEYFRAMES[i];
      k2 = TIME_KEYFRAMES[i + 1];
      break;
    }
  }

  const span = k2.hour - k1.hour || 1;
  const t = (h - k1.hour) / span;

  let periodName = 'Evening';
  if (h >= 22 || h < 4.5) periodName = 'Midnight';
  else if (h >= 4.5 && h < 8.5) periodName = 'Morning';
  else if (h >= 8.5 && h < 16.5) periodName = 'Afternoon';
  else if (h >= 16.5 && h < 20) periodName = 'Evening';
  else periodName = 'Night';

  const isDay = h >= 5.5 && h <= 19.5;
  let sunX = 420;
  let sunY = 225;
  let sunOpacity = 0;

  if (isDay) {
    const dayProgress = (h - 5.5) / 14;
    sunX = 270 + dayProgress * 165;
    sunY = 250 - Math.sin(dayProgress * Math.PI) * 165;
    sunOpacity = Math.min(1, Math.sin(dayProgress * Math.PI) * 3.5);
  }

  let moonX = 350;
  let moonY = 120;
  let moonOpacity = 0;

  if (h >= 19 || h <= 6) {
    const nightHour = h >= 19 ? h - 19 : h + 5;
    const nightProgress = nightHour / 11;
    moonX = 250 + nightProgress * 190;
    moonY = 245 - Math.sin(nightProgress * Math.PI) * 155;
    moonOpacity = Math.min(1, Math.sin(nightProgress * Math.PI) * 3.5);
  }

  return {
    periodName,
    isDay,
    sunX,
    sunY,
    sunOpacity,
    moonX,
    moonY,
    moonOpacity,
    sky: mix(k1.sky, k2.sky, t),
    sunGlow: mix(k1.sunGlow, k2.sunGlow, t),
    mountain: mix(k1.mountain, k2.mountain, t),
    mountainLit: lerpColor(k1.mountainLit, k2.mountainLit, t),
    rightCanyon: mix(k1.rightCanyon, k2.rightCanyon, t),
    farButte: mix(k1.farButte, k2.farButte, t),
    rockLit: mix(k1.rockLit, k2.rockLit, t),
    rockShadow: mix(k1.rockShadow, k2.rockShadow, t),
    cliffTop: lerpColor(k1.cliffTop, k2.cliffTop, t),
    slope: mix(k1.slope, k2.slope, t),
    river: mix(k1.river, k2.river, t),
    riverShimmer: mix(k1.riverShimmer, k2.riverShimmer, t),
    waterfall: mix(k1.waterfall, k2.waterfall, t),
    mist: lerpColor(k1.mist, k2.mist, t),
    mistOpacity: k1.mistOpacity + (k2.mistOpacity - k1.mistOpacity) * t,
    cloud: mix(k1.cloud, k2.cloud, t),
    moteColor: lerpColor(k1.moteColor, k2.moteColor, t),
    starOpacity: k1.starOpacity + (k2.starOpacity - k1.starOpacity) * t,
    birdOpacity: k1.birdOpacity + (k2.birdOpacity - k1.birdOpacity) * t,
    treeTint: k1.treeTint + (k2.treeTint - k1.treeTint) * t,
  };
}

const STARS = Array.from({ length: 48 }, (_, i) => ({
  id: i,
  x: ((i * 97 + 31) % 580) + 10,
  y: ((i * 53 + 17) % 270) + 12,
  size: i % 5 === 0 ? 2.5 : 1.5,
  phase: i * 1.1,
}));

const PINE_TREES = [
  { x: 65, y: 475, scale: 1.25, swayOffset: 0, dark: '#1a2618', mid: '#2b3e24', light: '#5a6e38' },
  { x: 135, y: 390, scale: 0.72, swayOffset: 1.2, dark: '#24311e', mid: '#3a4d2c', light: '#738544' },
  { x: 175, y: 375, scale: 0.65, swayOffset: 2.4, dark: '#24311e', mid: '#3a4d2c', light: '#738544' },
  { x: 215, y: 395, scale: 0.75, swayOffset: 0.7, dark: '#24311e', mid: '#3a4d2c', light: '#738544' },
  { x: 255, y: 420, scale: 0.58, swayOffset: 1.9, dark: '#2d3b24', mid: '#485b35', light: '#87964e' },
  { x: 195, y: 535, scale: 0.68, swayOffset: 3.1, dark: '#1e2b1a', mid: '#314526', light: '#667a3e' },
  { x: 230, y: 760, scale: 1.15, swayOffset: 1.5, dark: '#152013', mid: '#23351d', light: '#4d6130' },
  { x: 265, y: 785, scale: 0.78, swayOffset: 2.8, dark: '#182415', mid: '#283b21', light: '#556936' },
  { x: 545, y: 495, scale: 0.92, swayOffset: 0.5, dark: '#1c2818', mid: '#2e4124', light: '#63763c' },
  { x: 525, y: 525, scale: 0.78, swayOffset: 1.7, dark: '#1c2818', mid: '#2e4124', light: '#63763c' },
  { x: 565, y: 540, scale: 0.85, swayOffset: 2.9, dark: '#1a2516', mid: '#2b3c22', light: '#5c6e38' },
  { x: 505, y: 575, scale: 0.74, swayOffset: 1.1, dark: '#1c2818', mid: '#2e4124', light: '#63763c' },
  { x: 550, y: 635, scale: 0.88, swayOffset: 2.2, dark: '#162113', mid: '#25371e', light: '#516333' },
  { x: 315, y: 395, scale: 0.42, swayOffset: 0.9, dark: '#3d4c32', mid: '#566742', light: '#949f5c' },
  { x: 475, y: 410, scale: 0.45, swayOffset: 2.1, dark: '#3d4c32', mid: '#566742', light: '#949f5c' },
];

const MOTES = Array.from({ length: 24 }, (_, i) => ({
  id: i,
  baseX: ((i * 73) % 560) + 20,
  baseY: ((i * 137) % 720) + 120,
  size: (i % 3) + 1.8,
  speedX: (i % 2 === 0 ? 1 : -1) * (1.2 + (i % 4) * 0.4),
  speedY: -0.8 - (i % 3) * 0.4,
  phase: i * 0.8,
}));

const RIVER_WAVES = [
  { x: 255, y: 615, w: 48 },
  { x: 230, y: 665, w: 62 },
  { x: 270, y: 725, w: 54 },
  { x: 325, y: 785, w: 72 },
  { x: 375, y: 840, w: 68 },
  { x: 355, y: 475, w: 42 },
];

const BIRDS = [
  { startX: 285, startY: 165, scale: 0.75, speed: 2.2, phase: 0 },
  { startX: 315, startY: 148, scale: 0.6, speed: 2, phase: 1.5 },
  { startX: 345, startY: 182, scale: 0.52, speed: 1.8, phase: 3.1 },
];

const mockBuildHash = () => Math.random().toString(16).slice(2, 10);

export function CanyonIllustration() {
  const t = useTranslations('auth.canyon');
  const { timeOfDay } = useCanyonTime();
  const reducedMotion = useReducedMotion();
  const [tick, setTick] = useState(0);
  const [buildHash, setBuildHash] = useState<string | null>(null);

  // Fake build id, generated after hydration so SSR and client markup agree.
  useEffect(() => {
    setBuildHash(mockBuildHash());
  }, []);

  // Discrete 8 FPS stepping keeps the retro feel and stays cheap.
  useEffect(() => {
    if (reducedMotion) return;
    const timer = setInterval(() => setTick((prev) => (prev + 1) % 10_000), 125);
    return () => clearInterval(timer);
  }, [reducedMotion]);

  const scene = useMemo(() => getSceneForHour(timeOfDay), [timeOfDay]);

  const tintTreeColor = (hex: string, factor: number): string =>
    factor < 1 ? lerpColor('#0b151e', hex, factor) : lerpColor(hex, '#6f9c46', Math.min(1, factor - 1));

  const renderPineTree = (tree: (typeof PINE_TREES)[number], idx: number) => {
    const sway = Math.sin(tick * 0.25 + tree.swayOffset) * 2.5;
    const darkCol = tintTreeColor(tree.dark, scene.treeTint);
    const midCol = tintTreeColor(tree.mid, scene.treeTint);
    const lightCol = tintTreeColor(tree.light, scene.treeTint);

    return (
      <g key={idx} transform={`translate(${tree.x}, ${tree.y}) scale(${tree.scale})`}>
        <rect x="-3" y="-12" width="6" height="16" fill="#211812" />
        <g transform={`rotate(${sway}, 0, 0)`}>
          <polygon points="0,-42 -24,-8 24,-8" fill={darkCol} />
          <polygon points="0,-42 0,-8 24,-8" fill={midCol} />
          <polygon points="4,-38 8,-10 22,-10" fill={lightCol} opacity="0.7" />

          <polygon points="0,-64 -20,-28 20,-28" fill={darkCol} />
          <polygon points="0,-64 0,-28 20,-28" fill={midCol} />
          <polygon points="3,-60 6,-30 18,-30" fill={lightCol} opacity="0.75" />

          <polygon points="0,-84 -15,-48 15,-48" fill={darkCol} />
          <polygon points="0,-84 0,-48 15,-48" fill={midCol} />
          <polygon points="2,-80 5,-50 13,-50" fill={lightCol} opacity="0.8" />

          <polygon points="0,-104 -9,-68 9,-68" fill={darkCol} />
          <polygon points="0,-104 0,-68 9,-68" fill={lightCol} />
        </g>
      </g>
    );
  };

  const sunPulse = 1 + Math.sin(tick * 0.18) * 0.05;
  const sunRayRotate = (tick * 1.2) % 360;
  const cloudDriftSlow = ((tick * 1.5) % 700) - 100;
  const cloudDriftFast = ((tick * 2.8) % 750) - 120;
  const riverFlowOffset = (tick * 6) % 60;
  const waterfallOffset = (tick * 9) % 32;
  const mistShift1 = Math.sin(tick * 0.15) * 18;
  const mistShift2 = Math.cos(tick * 0.12) * 22;

  const activeBodyX = scene.sunOpacity >= scene.moonOpacity ? scene.sunX : scene.moonX;
  const activeBodyY = scene.sunOpacity >= scene.moonOpacity ? scene.sunY : scene.moonY;
  const glowCx = `${Math.round((activeBodyX / 600) * 100)}%`;
  const glowCy = `${Math.round((activeBodyY / 900) * 100)}%`;

  return (
    <div className="hidden p-3.5 lg:block">
      <div className="sticky top-0 h-dvh w-full overflow-hidden rounded-[24px] bg-[#0b132b] shadow-sm">
        <svg
          viewBox="0 0 600 900"
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="crispEdges"
          aria-hidden="true"
          className="block h-full w-full"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient id="canyonSky" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={scene.sky[0]} />
              <stop offset="18%" stopColor={scene.sky[1]} />
              <stop offset="35%" stopColor={scene.sky[2]} />
              <stop offset="48%" stopColor={scene.sky[3]} />
              <stop offset="65%" stopColor={scene.sky[4]} />
            </linearGradient>

            <radialGradient id="canyonCelestialGlow" cx={glowCx} cy={glowCy} r="48%">
              <stop offset="0%" stopColor={scene.sunGlow[0]} stopOpacity="0.95" />
              <stop offset="18%" stopColor={scene.sunGlow[1]} stopOpacity="0.75" />
              <stop offset="50%" stopColor={scene.sunGlow[2]} stopOpacity="0.3" />
              <stop offset="100%" stopColor={scene.sunGlow[2]} stopOpacity="0" />
            </radialGradient>

            <linearGradient id="canyonDistantMountain" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={scene.mountain[0]} />
              <stop offset="100%" stopColor={scene.mountain[1]} />
            </linearGradient>

            <linearGradient id="canyonRockLit" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={scene.rockLit[0]} />
              <stop offset="65%" stopColor={scene.rockLit[1]} />
              <stop offset="100%" stopColor={scene.rockLit[2]} />
            </linearGradient>

            <linearGradient id="canyonRockShadow" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={scene.rockShadow[0]} />
              <stop offset="60%" stopColor={scene.rockShadow[1]} />
              <stop offset="100%" stopColor={scene.rockShadow[2]} />
            </linearGradient>

            <linearGradient id="canyonRiver" x1="50%" y1="0%" x2="30%" y2="100%">
              <stop offset="0%" stopColor={scene.river[0]} />
              <stop offset="28%" stopColor={scene.river[1]} />
              <stop offset="55%" stopColor={scene.river[2]} />
              <stop offset="80%" stopColor={scene.river[3]} />
              <stop offset="100%" stopColor={scene.river[4]} />
            </linearGradient>

            <linearGradient id="canyonWaterfall" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={scene.waterfall[0]} stopOpacity="0.95" />
              <stop offset="50%" stopColor={scene.waterfall[1]} stopOpacity="0.85" />
              <stop offset="100%" stopColor={scene.waterfall[2]} stopOpacity="0.3" />
            </linearGradient>

            <linearGradient id="canyonMist" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={scene.mist} stopOpacity="0" />
              <stop offset="50%" stopColor={scene.mist} stopOpacity={scene.mistOpacity} />
              <stop offset="100%" stopColor={scene.mist} stopOpacity="0" />
            </linearGradient>

            <pattern id="canyonRiverShimmer" width="60" height="40" patternUnits="userSpaceOnUse">
              <line
                x1="5"
                y1="10"
                x2="35"
                y2="12"
                stroke={scene.riverShimmer[0]}
                strokeWidth="2.5"
                strokeOpacity="0.55"
              />
              <line
                x1="20"
                y1="26"
                x2="52"
                y2="25"
                stroke={scene.riverShimmer[1]}
                strokeWidth="2"
                strokeOpacity="0.45"
              />
            </pattern>

            <pattern id="canyonRetroGrid" width="4" height="4" patternUnits="userSpaceOnUse">
              <rect width="4" height="2" fill="#000000" fillOpacity="0.06" />
            </pattern>
          </defs>

          <rect x="0" y="0" width="600" height="520" fill="url(#canyonSky)" />
          <rect x="0" y="0" width="600" height="520" fill="url(#canyonCelestialGlow)" />

          {scene.starOpacity > 0.02 && (
            <g opacity={scene.starOpacity}>
              {STARS.map((star) => {
                const twinkle = 0.35 + Math.abs(Math.sin(tick * 0.25 + star.phase)) * 0.65;
                return (
                  <rect
                    key={star.id}
                    x={star.x}
                    y={star.y}
                    width={star.size}
                    height={star.size}
                    fill="#f8fafc"
                    opacity={twinkle}
                  />
                );
              })}
            </g>
          )}

          {scene.sunOpacity > 0.01 && (
            <g opacity={scene.sunOpacity}>
              <g
                transform={`translate(${scene.sunX}, ${scene.sunY}) rotate(${sunRayRotate})`}
                opacity="0.2"
              >
                {Array.from({ length: 12 }).map((_, i) => (
                  <polygon
                    key={i}
                    points="0,0 -18,-380 18,-380"
                    fill={scene.sunGlow[0]}
                    transform={`rotate(${i * 30})`}
                  />
                ))}
              </g>
              <g transform={`translate(${scene.sunX}, ${scene.sunY}) scale(${sunPulse})`}>
                <circle cx="0" cy="0" r="24" fill={scene.sunGlow[1]} opacity="0.45" />
                <circle cx="0" cy="0" r="14" fill="#fffdf0" />
              </g>
            </g>
          )}

          {scene.moonOpacity > 0.01 && (
            <g
              opacity={scene.moonOpacity}
              transform={`translate(${scene.moonX}, ${scene.moonY}) scale(${sunPulse})`}
            >
              <circle cx="0" cy="0" r="30" fill="#bae6fd" opacity="0.18" />
              <circle cx="0" cy="0" r="20" fill="#e0f2fe" opacity="0.3" />
              <circle cx="0" cy="0" r="14" fill="#f8fafc" />
              <circle cx="-4" cy="-3" r="3" fill="#cbd5e1" opacity="0.65" />
              <circle cx="4" cy="3" r="2.5" fill="#cbd5e1" opacity="0.55" />
              <circle cx="2" cy="-5" r="1.8" fill="#cbd5e1" opacity="0.5" />
            </g>
          )}

          <g transform={`translate(${cloudDriftSlow}, 0)`} opacity="0.82">
            <path
              d="M-60,70 Q-20,40 30,55 Q70,25 120,50 Q165,40 190,70 Q150,90 80,85 Q10,95 -60,70 Z"
              fill={scene.cloud[0]}
            />
            <path
              d="M-45,65 Q-10,42 30,54 Q68,30 115,50 Q145,45 170,64 Q120,72 60,70 Z"
              fill={scene.cloud[1]}
            />
            <path
              d="M240,105 Q290,75 340,95 Q395,70 445,98 Q480,92 505,115 Q430,130 340,122 Q270,128 240,105 Z"
              fill={scene.cloud[0]}
            />
            <path
              d="M260,102 Q300,80 342,95 Q392,75 438,98 Q380,108 310,105 Z"
              fill={scene.cloud[1]}
            />
          </g>

          <g transform={`translate(${cloudDriftFast}, 0)`} opacity="0.75">
            <path
              d="M80,155 Q140,135 200,150 Q255,138 305,158 Q230,172 150,168 Z"
              fill={scene.cloud[2]}
            />
            <path
              d="M360,170 Q430,150 495,165 Q555,152 615,172 Q530,186 435,182 Z"
              fill={scene.cloud[3]}
            />
          </g>

          <polygon
            points="210,275 275,225 325,245 365,215 415,248 485,235 600,205 600,360 210,360"
            fill="url(#canyonDistantMountain)"
          />
          <polygon
            points="275,225 305,248 325,245 292,232"
            fill={scene.mountainLit}
            opacity="0.7"
          />
          <polygon
            points="365,215 398,250 415,248 380,224"
            fill={scene.mountainLit}
            opacity="0.75"
          />

          <polygon
            points="350,340 415,285 505,265 555,215 600,210 600,450 350,450"
            fill={scene.rightCanyon[0]}
          />
          <polygon points="405,295 455,282 470,335 405,345" fill={scene.rightCanyon[1]} />
          <polygon points="470,275 535,262 545,330 470,335" fill={scene.rightCanyon[2]} />
          <polygon points="535,262 600,245 600,340 545,330" fill={scene.rightCanyon[3]} />

          <polygon
            points="0,120 45,140 50,130 78,135 88,210 215,215 235,280 0,310"
            fill={scene.farButte[0]}
          />
          <polygon points="45,140 78,135 85,215 48,215" fill={scene.farButte[1]} />

          <g>
            <polygon
              points="215,360 222,205 232,195 248,195 256,210 264,340 278,312 288,315 296,365"
              fill="url(#canyonRockShadow)"
            />
            <polygon
              points="240,195 248,195 256,210 264,340 242,345"
              fill="url(#canyonRockLit)"
            />
            <line x1="221" y1="235" x2="257" y2="238" stroke={scene.rockShadow[2]} strokeWidth="2" />
            <line x1="220" y1="275" x2="260" y2="279" stroke={scene.rockShadow[2]} strokeWidth="2.5" />
            <line x1="218" y1="315" x2="262" y2="320" stroke={scene.rockShadow[2]} strokeWidth="2" />
          </g>

          <g>
            <polygon points="0,105 42,135 65,215 95,255 95,470 0,470" fill={scene.rockShadow[0]} />
            <polygon points="0,175 55,210 72,330 0,360" fill={scene.farButte[0]} />

            <polygon
              points="78,435 92,185 102,110 118,98 152,96 168,112 178,195 198,370 198,435"
              fill="url(#canyonRockShadow)"
            />
            <polygon
              points="135,97 152,96 168,112 178,195 198,370 148,385 138,210"
              fill="url(#canyonRockLit)"
            />
            <polygon points="100,132 169,136 167,145 99,141" fill={scene.rockShadow[1]} />
            <polygon points="136,134 169,136 167,144 136,142" fill={scene.rockLit[2]} />
            <polygon points="94,188 177,194 176,204 93,198" fill={scene.rockShadow[2]} />
            <polygon points="138,191 177,194 176,203 138,200" fill={scene.rockLit[2]} />
            <polygon points="88,255 186,264 185,274 87,265" fill={scene.rockShadow[2]} />
            <polygon points="142,260 186,264 185,273 142,269" fill={scene.rockLit[1]} />
            <polygon points="82,318 193,328 192,338 81,328" fill={scene.rockShadow[2]} />

            <line x1="122" y1="102" x2="115" y2="380" stroke={scene.rockShadow[2]} strokeWidth="2.5" />
            <line x1="154" y1="112" x2="165" y2="365" stroke={scene.rockLit[0]} strokeWidth="2" />
          </g>

          <polygon points="185,355 365,335 395,385 265,465 165,455" fill={scene.slope[0]} />
          <polygon points="395,335 600,325 600,660 445,560 365,410" fill={scene.slope[1]} />
          <polygon
            points="430,365 585,345 595,435 465,425"
            fill={scene.slope[2]}
            opacity="0.75"
          />

          <path
            d="M395,335
               C375,345 435,355 415,368
               C385,385 320,395 335,420
               C355,450 475,450 495,485
               C515,525 325,525 275,575
               C215,635 165,710 245,795
               C305,855 415,885 480,900
               L600,900 L600,760
               C525,725 415,705 385,665
               C355,625 465,585 525,535
               C565,500 520,445 435,415
               C395,400 455,375 430,350
               Z"
            fill="url(#canyonRiver)"
          />

          <g transform={`translate(0, ${riverFlowOffset * 0.4})`}>
            <path
              d="M345,415 C375,435 465,445 475,480 C485,515 315,525 265,575 C215,625 185,705 265,785 C325,845 435,880 510,900 L565,900 C495,860 385,815 345,755 C305,695 365,615 445,565 C515,520 505,455 415,415 Z"
              fill="url(#canyonRiverShimmer)"
            />
          </g>

          {RIVER_WAVES.map((wave, idx) => {
            const shiftX = Math.sin(tick * 0.35 + idx) * 6;
            return (
              <path
                key={idx}
                d={`M${wave.x + shiftX},${wave.y} Q${wave.x + wave.w / 2 + shiftX},${wave.y - 4} ${wave.x + wave.w + shiftX},${wave.y}`}
                fill="none"
                stroke={scene.riverShimmer[0]}
                strokeWidth="2.2"
                strokeLinecap="round"
                opacity="0.65"
              />
            );
          })}

          <path
            d="M370,425 C430,435 505,465 515,505 C520,535 465,555 425,568 L425,545 C465,532 490,515 482,495 C472,470 415,450 365,442 Z"
            fill={scene.rockLit[1]}
          />
          <path
            d="M365,442 C415,450 472,470 482,495 L482,515 C465,492 415,470 365,462 Z"
            fill={scene.rockShadow[0]}
          />

          <g>
            <rect x="424" y="544" width="26" height="36" fill="url(#canyonWaterfall)" />
            <g transform={`translate(0, ${waterfallOffset * 0.5})`}>
              <line x1="429" y1="538" x2="429" y2="572" stroke={scene.waterfall[0]} strokeWidth="2" strokeDasharray="6 4" />
              <line x1="437" y1="535" x2="437" y2="575" stroke={scene.waterfall[0]} strokeWidth="2.5" strokeDasharray="8 4" />
              <line x1="445" y1="540" x2="445" y2="570" stroke={scene.waterfall[0]} strokeWidth="2" strokeDasharray="5 5" />
            </g>
            <ellipse cx="437" cy="580" rx={16 + (tick % 3) * 2} ry={4 + (tick % 2)} fill={scene.waterfall[0]} opacity="0.85" />
          </g>

          <polygon
            points="285,575 345,555 415,568 422,638 380,685 335,665 292,635"
            fill={scene.rockShadow[1]}
          />
          <polygon
            points="285,575 345,555 415,568 382,608 320,598"
            fill={scene.rockLit[1]}
          />
          <polygon points="315,595 342,602 342,658 312,645" fill={scene.rockShadow[0]} />
          <polygon points="352,604 382,608 380,685 350,672" fill={scene.rockShadow[1]} />

          <g>
            <polygon points="382,618 416,624 422,718 374,715" fill="url(#canyonWaterfall)" />
            <g transform={`translate(0, ${waterfallOffset})`}>
              {[386, 393, 400, 407, 413].map((wx, i) => (
                <line
                  key={i}
                  x1={wx}
                  y1={600}
                  x2={wx + (i - 2) * 1.5}
                  y2={705}
                  stroke={scene.waterfall[0]}
                  strokeWidth={i % 2 === 0 ? '2.5' : '1.8'}
                  strokeDasharray="10 6"
                  opacity="0.9"
                />
              ))}
            </g>
            <ellipse cx="398" cy="718" rx={32 + (tick % 4) * 3} ry={9 + (tick % 3) * 1.5} fill={scene.waterfall[1]} opacity="0.85" />
            <ellipse cx="392" cy="714" rx={20 + ((tick + 2) % 3) * 3} ry={6} fill={scene.waterfall[0]} opacity="0.95" />
          </g>

          <polygon
            points="422,695 495,672 600,665 600,825 465,785 422,735"
            fill={scene.rockShadow[1]}
          />
          <polygon points="422,695 495,672 565,685 475,718" fill={scene.rockLit[0]} />

          <g transform={`translate(${mistShift1}, 0)`}>
            <ellipse cx="245" cy="365" rx="95" ry="24" fill="url(#canyonMist)" />
            <ellipse cx="385" cy="315" rx="115" ry="22" fill="url(#canyonMist)" />
          </g>
          <g transform={`translate(${mistShift2}, 0)`}>
            <ellipse cx="145" cy="495" rx="85" ry="26" fill="url(#canyonMist)" />
            <ellipse cx="515" cy="425" rx="90" ry="20" fill="url(#canyonMist)" />
          </g>

          <polygon points="0,425 145,420 225,445 255,485 185,525 0,520" fill={scene.slope[0]} />
          <polygon points="145,465 255,485 245,535 145,525" fill={scene.rockShadow[0]} />
          <polygon points="185,472 225,480 220,530 182,525" fill={scene.rockLit[0]} />

          {PINE_TREES.map((tree, idx) => renderPineTree(tree, idx))}

          <g>
            <polygon points="0,535 125,522 165,542 182,665 215,825 0,840" fill={scene.rockShadow[2]} />
            <polygon points="0,515 115,505 165,535 125,552 0,555" fill={scene.cliffTop} />
            <polygon points="105,535 165,535 172,585 112,588" fill={scene.rockLit[1]} />
            <polygon points="95,588 158,592 166,645 102,648" fill={scene.rockLit[0]} />
            <polygon points="118,652 176,658 188,735 128,728" fill={scene.rockLit[0]} />
            <polygon points="135,735 192,742 212,825 148,818" fill={scene.rockShadow[0]} />
            <line x1="108" y1="588" x2="168" y2="592" stroke={scene.rockShadow[2]} strokeWidth="3.5" />
            <line x1="102" y1="648" x2="174" y2="656" stroke={scene.rockShadow[2]} strokeWidth="4" />
            <line x1="126" y1="728" x2="190" y2="740" stroke={scene.rockShadow[2]} strokeWidth="3.5" />
          </g>

          <g>
            <polygon points="0,785 185,795 335,815 455,900 0,900" fill={scene.rockShadow[2]} />
            <polygon points="175,815 265,785 328,798 345,845 275,865 185,848" fill={scene.rockShadow[0]} />
            <polygon points="175,815 265,785 328,798 282,822 215,824" fill={scene.rockLit[1]} />
            <polygon points="68,845 122,828 168,848 155,875 75,872" fill={scene.rockShadow[1]} />
            <polygon points="68,845 122,828 148,840 105,852" fill={scene.rockLit[0]} />

            {Array.from({ length: 28 }).map((_, i) => {
              const gx = (i * 22) % 460;
              const gy = 815 + ((i * 19) % 80);
              const gSway = Math.sin(tick * 0.35 + i * 0.7) * 5;
              const height = 18 + (i % 4) * 6;
              return (
                <path
                  key={i}
                  d={`M${gx},${gy} Q${gx + gSway * 0.5},${gy - height * 0.6} ${gx + gSway},${gy - height}`}
                  fill="none"
                  stroke={i % 2 === 0 ? scene.cliffTop : scene.slope[2]}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              );
            })}
          </g>

          {scene.birdOpacity > 0.05 && (
            <g opacity={scene.birdOpacity}>
              {BIRDS.map((bird, idx) => {
                const bx = ((bird.startX + tick * bird.speed) % 640) - 20;
                const by = bird.startY + Math.sin(tick * 0.2 + bird.phase) * 8;
                const wingFrame = (tick + idx) % 4;
                const wingY = wingFrame === 0 ? -7 : wingFrame === 1 ? -2 : wingFrame === 2 ? 5 : -1;
                return (
                  <g key={idx} transform={`translate(${bx}, ${by}) scale(${bird.scale})`}>
                    <path
                      d={`M-14,${wingY} Q-6,-5 0,0 Q6,-5 14,${wingY}`}
                      fill="none"
                      stroke={scene.rockShadow[2]}
                      strokeWidth="2.6"
                      strokeLinecap="round"
                    />
                  </g>
                );
              })}
            </g>
          )}

          {MOTES.map((mote) => {
            const mx = (mote.baseX + tick * mote.speedX + 600) % 600;
            const my = ((mote.baseY + tick * mote.speedY + 900) % 780) + 80;
            const pulseOpacity = 0.35 + Math.abs(Math.sin(tick * 0.3 + mote.phase)) * 0.65;
            return (
              <rect
                key={mote.id}
                x={mx}
                y={my}
                width={mote.size}
                height={mote.size}
                fill={scene.moteColor}
                opacity={pulseOpacity}
              />
            );
          })}

          <rect x="0" y="0" width="600" height="900" fill="url(#canyonRetroGrid)" pointerEvents="none" />
        </svg>

        <div className="group absolute bottom-3 right-3 z-10 max-w-[calc(100%-1.5rem)] rounded-tile border border-border bg-card/85 px-2.5 py-1.5 text-[10px] leading-snug text-card-foreground shadow-sm backdrop-blur-md">
          <span className="block group-hover:hidden">{t('copyright')}</span>
          <span className="hidden group-hover:block">
            {buildHash ? t('buildHash', { hash: buildHash }) : t('copyright')}
          </span>
        </div>
      </div>
    </div>
  );
}
