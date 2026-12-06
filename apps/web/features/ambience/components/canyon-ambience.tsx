'use client';

/**
 * Widescreen (16:9) animated canyon used as an ambience backdrop. Rendered
 * entirely on the device with the device clock driving the time-of-day palette
 * (FR-TLS-19). Paused for reduced-motion users. No network requests.
 */
import { useEffect, useMemo, useState } from 'react';
import { useReducedMotion } from 'framer-motion';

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
  trail: string;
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
  isDay: boolean;
  sunX: number;
  sunY: number;
  sunOpacity: number;
  moonX: number;
  moonY: number;
  moonOpacity: number;
};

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
    trail: '#1c2538',
    slope: ['#122120', '#182b29', '#223b37'],
    river: ['#7dd3fc', '#38bdf8', '#1e3a5f', '#11223b', '#091221'],
    riverShimmer: ['#bae6fd', '#38bdf8'],
    waterfall: ['#e0f2fe', '#93c5fd', '#60a5fa'],
    mist: '#93c5fd',
    mistOpacity: 0.24,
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
    trail: '#b88b68',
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
    trail: '#c9a679',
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
    trail: '#ba8e63',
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
    trail: '#2c314d',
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
    trail: '#1c2538',
    slope: ['#122120', '#182b29', '#223b37'],
    river: ['#7dd3fc', '#38bdf8', '#1e3a5f', '#11223b', '#091221'],
    riverShimmer: ['#bae6fd', '#38bdf8'],
    waterfall: ['#e0f2fe', '#93c5fd', '#60a5fa'],
    mist: '#93c5fd',
    mistOpacity: 0.24,
    cloud: ['#172342', '#24355e', '#1e2d52', '#2d4170'],
    moteColor: '#a3e635',
    starOpacity: 0.95,
    birdOpacity: 0,
    treeTint: 0.38,
  },
];

const mix = (a: string[], b: string[], t: number): string[] =>
  a.map((color, i) => lerpColor(color, b[i], t));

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

  const isDay = h >= 5.5 && h <= 19.5;
  let sunX = 552;
  let sunY = 142;
  let sunOpacity = 0;
  if (isDay) {
    const dayProgress = (h - 5.5) / 14;
    sunX = 390 + dayProgress * 185;
    sunY = 158 - Math.sin(dayProgress * Math.PI) * 108;
    sunOpacity = Math.min(1, Math.sin(dayProgress * Math.PI) * 3.5);
  }

  let moonX = 480;
  let moonY = 75;
  let moonOpacity = 0;
  if (h >= 19 || h <= 6) {
    const nightHour = h >= 19 ? h - 19 : h + 5;
    const nightProgress = nightHour / 11;
    moonX = 370 + nightProgress * 220;
    moonY = 155 - Math.sin(nightProgress * Math.PI) * 102;
    moonOpacity = Math.min(1, Math.sin(nightProgress * Math.PI) * 3.5);
  }

  return {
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
    trail: lerpColor(k1.trail, k2.trail, t),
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

const STARS = Array.from({ length: 68 }, (_, i) => ({
  id: i,
  x: ((i * 139 + 47) % 940) + 10,
  y: ((i * 41 + 19) % 175) + 8,
  size: i % 5 === 0 ? 2.4 : 1.5,
  phase: i * 1.1,
}));

const PINE_TREES = [
  { x: 78, y: 318, scale: 1.38, swayOffset: 0, dark: '#182415', mid: '#293c21', light: '#586c36' },
  {
    x: 132,
    y: 270,
    scale: 0.72,
    swayOffset: 1.1,
    dark: '#1e2c1a',
    mid: '#314526',
    light: '#65783d',
  },
  {
    x: 215,
    y: 272,
    scale: 0.85,
    swayOffset: 2.3,
    dark: '#1c2918',
    mid: '#2e4124',
    light: '#61743b',
  },
  {
    x: 258,
    y: 280,
    scale: 0.56,
    swayOffset: 0.6,
    dark: '#24321e',
    mid: '#3a4e2c',
    light: '#738544',
  },
  {
    x: 284,
    y: 282,
    scale: 0.62,
    swayOffset: 1.9,
    dark: '#24321e',
    mid: '#3a4e2c',
    light: '#738544',
  },
  {
    x: 332,
    y: 312,
    scale: 0.88,
    swayOffset: 1.4,
    dark: '#1a2717',
    mid: '#2b3f23',
    light: '#5c7039',
  },
  {
    x: 185,
    y: 122,
    scale: 0.42,
    swayOffset: 0.8,
    dark: '#293822',
    mid: '#3f5232',
    light: '#788848',
  },
  {
    x: 218,
    y: 126,
    scale: 0.46,
    swayOffset: 2.1,
    dark: '#293822',
    mid: '#3f5232',
    light: '#788848',
  },
  { x: 252, y: 132, scale: 0.4, swayOffset: 3, dark: '#293822', mid: '#3f5232', light: '#788848' },
  {
    x: 422,
    y: 256,
    scale: 0.48,
    swayOffset: 1.2,
    dark: '#2a3822',
    mid: '#425432',
    light: '#7d8c4b',
  },
  {
    x: 454,
    y: 266,
    scale: 0.45,
    swayOffset: 2.5,
    dark: '#2a3822',
    mid: '#425432',
    light: '#7d8c4b',
  },
  {
    x: 618,
    y: 356,
    scale: 0.66,
    swayOffset: 0.9,
    dark: '#1e2c1a',
    mid: '#314526',
    light: '#65783d',
  },
  {
    x: 662,
    y: 335,
    scale: 0.56,
    swayOffset: 2.2,
    dark: '#22301d',
    mid: '#364a29',
    light: '#6d8041',
  },
  {
    x: 682,
    y: 332,
    scale: 0.62,
    swayOffset: 3.1,
    dark: '#22301d',
    mid: '#364a29',
    light: '#6d8041',
  },
  {
    x: 432,
    y: 472,
    scale: 0.78,
    swayOffset: 1.7,
    dark: '#162213',
    mid: '#25371e',
    light: '#516333',
  },
  {
    x: 456,
    y: 486,
    scale: 0.58,
    swayOffset: 2.9,
    dark: '#182415',
    mid: '#283b21',
    light: '#556936',
  },
  {
    x: 792,
    y: 382,
    scale: 0.68,
    swayOffset: 1.3,
    dark: '#1c2818',
    mid: '#2e4124',
    light: '#63763c',
  },
  {
    x: 862,
    y: 388,
    scale: 1.15,
    swayOffset: 0.4,
    dark: '#182415',
    mid: '#293c21',
    light: '#586c36',
  },
  { x: 902, y: 392, scale: 0.92, swayOffset: 2, dark: '#1a2616', mid: '#2c3e23', light: '#5e7239' },
  {
    x: 715,
    y: 268,
    scale: 0.36,
    swayOffset: 1.5,
    dark: '#37462d',
    mid: '#50613e',
    light: '#8b9756',
  },
  {
    x: 745,
    y: 262,
    scale: 0.38,
    swayOffset: 2.7,
    dark: '#37462d',
    mid: '#50613e',
    light: '#8b9756',
  },
];

const MOTES = Array.from({ length: 30 }, (_, i) => ({
  id: i,
  baseX: ((i * 113) % 920) + 20,
  baseY: ((i * 89) % 440) + 60,
  size: (i % 3) + 1.6,
  speedX: (i % 2 === 0 ? 1 : -1) * (1.3 + (i % 4) * 0.4),
  speedY: -0.6 - (i % 3) * 0.35,
  phase: i * 0.8,
}));

const RIVER_WAVES = [
  { x: 448, y: 398, w: 46 },
  { x: 428, y: 428, w: 58 },
  { x: 465, y: 462, w: 52 },
  { x: 515, y: 495, w: 68 },
  { x: 575, y: 522, w: 72 },
  { x: 522, y: 312, w: 40 },
];

const BIRDS = [
  { startX: 465, startY: 98, scale: 0.72, speed: 2.4, phase: 0 },
  { startX: 498, startY: 84, scale: 0.58, speed: 2.1, phase: 1.5 },
  { startX: 530, startY: 112, scale: 0.5, speed: 1.9, phase: 3.1 },
  { startX: 640, startY: 92, scale: 0.55, speed: 2.2, phase: 2.2 },
];

export function CanyonAmbience({ paused = false }: { paused?: boolean }) {
  const reducedMotion = useReducedMotion();
  const [tick, setTick] = useState(0);
  const [hour, setHour] = useState<number | null>(null);

  useEffect(() => {
    const syncClock = () => {
      const now = new Date();
      setHour(now.getHours() + now.getMinutes() / 60);
    };
    syncClock();
    const timer = setInterval(syncClock, 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (reducedMotion || paused) return;
    const timer = setInterval(() => setTick((prev) => (prev + 1) % 10_000), 125);
    return () => clearInterval(timer);
  }, [reducedMotion, paused]);

  const scene = useMemo(() => getSceneForHour(hour ?? 18.5), [hour]);

  const tintTreeColor = (hex: string, factor: number): string =>
    factor < 1
      ? lerpColor('#0b151e', hex, factor)
      : lerpColor(hex, '#6f9c46', Math.min(1, factor - 1));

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
  const cloudDriftSlow = ((tick * 1.6) % 1080) - 120;
  const cloudDriftFast = ((tick * 2.9) % 1120) - 140;
  const riverFlowOffset = (tick * 6) % 60;
  const waterfallOffset = (tick * 8) % 32;
  const mistShift1 = Math.sin(tick * 0.15) * 22;
  const mistShift2 = Math.cos(tick * 0.12) * 26;

  const activeBodyX = scene.sunOpacity >= scene.moonOpacity ? scene.sunX : scene.moonX;
  const activeBodyY = scene.sunOpacity >= scene.moonOpacity ? scene.sunY : scene.moonY;
  const glowCx = `${Math.round((activeBodyX / 960) * 100)}%`;
  const glowCy = `${Math.round((activeBodyY / 540) * 100)}%`;

  return (
    <svg
      viewBox="0 0 960 540"
      preserveAspectRatio="xMidYMid slice"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="absolute inset-0 size-full"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id="canyonSky16" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={scene.sky[0]} />
          <stop offset="22%" stopColor={scene.sky[1]} />
          <stop offset="45%" stopColor={scene.sky[2]} />
          <stop offset="68%" stopColor={scene.sky[3]} />
          <stop offset="100%" stopColor={scene.sky[4]} />
        </linearGradient>
        <radialGradient id="canyonGlow16" cx={glowCx} cy={glowCy} r="46%">
          <stop offset="0%" stopColor={scene.sunGlow[0]} stopOpacity="0.95" />
          <stop offset="18%" stopColor={scene.sunGlow[1]} stopOpacity="0.72" />
          <stop offset="52%" stopColor={scene.sunGlow[2]} stopOpacity="0.28" />
          <stop offset="100%" stopColor={scene.sunGlow[2]} stopOpacity="0" />
        </radialGradient>
        <linearGradient id="canyonMountain16" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={scene.mountain[0]} />
          <stop offset="100%" stopColor={scene.mountain[1]} />
        </linearGradient>
        <linearGradient id="canyonRockLit16" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={scene.rockLit[0]} />
          <stop offset="65%" stopColor={scene.rockLit[1]} />
          <stop offset="100%" stopColor={scene.rockLit[2]} />
        </linearGradient>
        <linearGradient id="canyonRockShadow16" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={scene.rockShadow[0]} />
          <stop offset="60%" stopColor={scene.rockShadow[1]} />
          <stop offset="100%" stopColor={scene.rockShadow[2]} />
        </linearGradient>
        <linearGradient id="canyonRiver16" x1="55%" y1="0%" x2="45%" y2="100%">
          <stop offset="0%" stopColor={scene.river[0]} />
          <stop offset="28%" stopColor={scene.river[1]} />
          <stop offset="58%" stopColor={scene.river[2]} />
          <stop offset="82%" stopColor={scene.river[3]} />
          <stop offset="100%" stopColor={scene.river[4]} />
        </linearGradient>
        <linearGradient id="canyonWaterfall16" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={scene.waterfall[0]} stopOpacity="0.95" />
          <stop offset="55%" stopColor={scene.waterfall[1]} stopOpacity="0.85" />
          <stop offset="100%" stopColor={scene.waterfall[2]} stopOpacity="0.3" />
        </linearGradient>
        <linearGradient id="canyonMist16" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={scene.mist} stopOpacity="0" />
          <stop offset="50%" stopColor={scene.mist} stopOpacity={scene.mistOpacity} />
          <stop offset="100%" stopColor={scene.mist} stopOpacity="0" />
        </linearGradient>
        <pattern id="canyonRiverShimmer16" width="60" height="40" patternUnits="userSpaceOnUse">
          <line
            x1="5"
            y1="10"
            x2="35"
            y2="12"
            stroke={scene.riverShimmer[0]}
            strokeWidth="2.2"
            strokeOpacity="0.55"
          />
          <line
            x1="20"
            y1="26"
            x2="52"
            y2="25"
            stroke={scene.riverShimmer[1]}
            strokeWidth="1.8"
            strokeOpacity="0.45"
          />
        </pattern>
        <pattern id="canyonRetroGrid16" width="4" height="4" patternUnits="userSpaceOnUse">
          <rect width="4" height="2" fill="#000000" fillOpacity="0.06" />
        </pattern>
      </defs>

      <rect x="0" y="0" width="960" height="340" fill="url(#canyonSky16)" />
      <rect x="0" y="0" width="960" height="340" fill="url(#canyonGlow16)" />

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
                points="0,0 -16,-360 16,-360"
                fill={scene.sunGlow[0]}
                transform={`rotate(${i * 30})`}
              />
            ))}
          </g>
          <g transform={`translate(${scene.sunX}, ${scene.sunY}) scale(${sunPulse})`}>
            <circle cx="0" cy="0" r="22" fill={scene.sunGlow[1]} opacity="0.45" />
            <circle cx="0" cy="0" r="12" fill="#fffdf0" />
          </g>
        </g>
      )}

      {scene.moonOpacity > 0.01 && (
        <g
          opacity={scene.moonOpacity}
          transform={`translate(${scene.moonX}, ${scene.moonY}) scale(${sunPulse})`}
        >
          <circle cx="0" cy="0" r="28" fill="#bae6fd" opacity="0.18" />
          <circle cx="0" cy="0" r="18" fill="#e0f2fe" opacity="0.3" />
          <circle cx="0" cy="0" r="12" fill="#f8fafc" />
          <circle cx="-3.5" cy="-2.5" r="2.6" fill="#cbd5e1" opacity="0.65" />
          <circle cx="3.5" cy="2.5" r="2.2" fill="#cbd5e1" opacity="0.55" />
          <circle cx="1.8" cy="-4.5" r="1.6" fill="#cbd5e1" opacity="0.5" />
        </g>
      )}

      <g transform={`translate(${cloudDriftSlow}, 0)`} opacity="0.82">
        <path
          d="M120,42 Q175,18 235,34 Q295,12 355,36 Q410,28 445,52 Q385,68 295,62 Q200,70 120,42 Z"
          fill={scene.cloud[0]}
        />
        <path
          d="M145,38 Q190,22 238,34 Q292,16 348,36 Q390,32 422,48 Q355,56 275,54 Z"
          fill={scene.cloud[1]}
        />
        <path
          d="M580,58 Q645,30 715,50 Q785,25 855,54 Q905,48 935,70 Q845,86 730,78 Q630,84 580,58 Z"
          fill={scene.cloud[0]}
        />
        <path d="M610,55 Q660,35 718,50 Q782,30 848,54 Q770,64 680,62 Z" fill={scene.cloud[1]} />
      </g>
      <g transform={`translate(${cloudDriftFast}, 0)`} opacity="0.72">
        <path d="M360,92 Q435,74 510,88 Q580,76 645,95 Q555,108 455,104 Z" fill={scene.cloud[2]} />
        <path
          d="M720,104 Q795,88 865,100 Q925,90 985,108 Q895,120 795,116 Z"
          fill={scene.cloud[3]}
        />
      </g>

      <polygon
        points="415,175 485,142 535,156 585,134 645,154 735,122 815,96 895,114 960,94 960,245 415,245"
        fill="url(#canyonMountain16)"
      />
      <polygon points="485,142 518,158 535,156 502,146" fill={scene.mountainLit} opacity="0.7" />
      <polygon points="815,96 865,116 895,114 845,102" fill={scene.mountainLit} opacity="0.75" />

      <polygon
        points="535,215 595,176 695,156 795,126 960,115 960,295 535,295"
        fill={scene.rightCanyon[0]}
      />
      <polygon points="725,188 790,174 805,222 725,228" fill={scene.rightCanyon[1]} />
      <polygon points="805,174 885,164 895,218 805,222" fill={scene.rightCanyon[2]} />
      <polygon points="885,164 960,152 960,225 895,218" fill={scene.rightCanyon[3]} />

      <polygon
        points="85,32 145,42 185,48 212,34 252,42 272,68 318,64 338,85 362,88 372,155 110,165"
        fill={scene.farButte[0]}
      />
      <polygon points="212,34 252,42 262,125 218,125" fill={scene.farButte[1]} />
      <polygon points="272,68 318,64 326,135 278,135" fill={scene.farButte[1]} />

      <g>
        <polygon
          points="422,245 430,126 440,118 452,118 460,130 468,225 482,198 492,202 498,245"
          fill="url(#canyonRockShadow16)"
        />
        <polygon points="444,118 452,118 460,130 468,225 446,230" fill="url(#canyonRockLit16)" />
        <line x1="429" y1="152" x2="462" y2="155" stroke={scene.rockShadow[2]} strokeWidth="1.8" />
        <line x1="427" y1="185" x2="464" y2="188" stroke={scene.rockShadow[2]} strokeWidth="2" />
      </g>

      <g>
        <polygon
          points="335,265 348,112 358,64 372,56 398,55 412,68 420,122 435,235 435,265"
          fill="url(#canyonRockShadow16)"
        />
        <polygon
          points="385,56 398,55 412,68 420,122 435,235 395,245 388,135"
          fill="url(#canyonRockLit16)"
        />
        <polygon points="356,82 413,85 411,92 355,89" fill={scene.rockShadow[1]} />
        <polygon points="386,84 413,85 411,91 386,90" fill={scene.rockLit[2]} />
        <polygon points="351,122 419,126 418,134 350,130" fill={scene.rockShadow[2]} />
        <polygon points="388,124 419,126 418,133 388,131" fill={scene.rockLit[2]} />
        <polygon points="345,168 426,174 425,182 344,176" fill={scene.rockShadow[2]} />
        <polygon points="391,171 426,174 425,181 391,178" fill={scene.rockLit[1]} />
        <line x1="376" y1="60" x2="371" y2="235" stroke={scene.rockShadow[2]} strokeWidth="2" />
      </g>

      <g>
        <polygon points="182,145 335,148 345,245 182,250" fill={scene.rockShadow[1]} />
        <polygon points="235,148 265,148 272,235 238,235" fill={scene.rockLit[0]} />
        <polygon points="282,148 315,148 322,238 286,238" fill={scene.rockLit[1]} />
        <polygon
          points="138,248 148,132 158,112 174,112 184,132 195,248"
          fill="url(#canyonRockShadow16)"
        />
        <polygon points="166,112 174,112 184,132 195,248 168,248" fill="url(#canyonRockLit16)" />
      </g>

      <g>
        <polygon points="0,0 105,0 118,88 142,138 142,275 0,285" fill={scene.rockShadow[0]} />
        <polygon points="62,0 105,0 118,88 74,92" fill={scene.rockLit[1]} />
        <polygon points="75,92 118,88 138,155 88,162" fill={scene.rockLit[0]} />
        <polygon points="88,162 138,155 142,245 92,245" fill={scene.rockLit[1]} />
      </g>

      <polygon points="345,235 535,215 565,255 445,305 335,295" fill={scene.slope[0]} />
      <polygon points="555,215 960,185 960,460 620,385 535,265" fill={scene.slope[1]} />
      <polygon points="645,248 945,218 960,315 685,295" fill={scene.slope[2]} opacity="0.72" />

      <path
        d="M555,215
           C535,222 585,230 568,240
           C542,252 492,262 505,280
           C522,302 622,302 638,325
           C654,352 505,355 462,388
           C412,425 385,468 468,512
           C512,532 565,538 615,540
           L785,540
           C695,505 585,482 555,445
           C528,412 615,388 662,352
           C695,326 655,292 585,272
           C552,262 602,244 582,226
           Z"
        fill="url(#canyonRiver16)"
      />

      <g transform={`translate(0, ${riverFlowOffset * 0.35})`}>
        <path
          d="M512,276 C538,292 612,300 622,322 C632,346 495,355 452,388 C412,422 398,465 478,508 C525,530 595,538 665,540 L735,540 C665,512 565,482 528,442 C495,406 545,368 605,336 C655,308 648,272 572,248 Z"
          fill="url(#canyonRiverShimmer16)"
        />
      </g>

      {RIVER_WAVES.map((wave, idx) => {
        const shiftX = Math.sin(tick * 0.35 + idx) * 6;
        return (
          <path
            key={idx}
            d={`M${wave.x + shiftX},${wave.y} Q${wave.x + wave.w / 2 + shiftX},${wave.y - 3.5} ${wave.x + wave.w + shiftX},${wave.y}`}
            fill="none"
            stroke={scene.riverShimmer[0]}
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.65"
          />
        );
      })}

      <path
        d="M532,278 C582,285 645,305 652,332 C656,352 612,366 578,374 L578,358 C612,348 632,336 626,324 C618,308 570,294 528,288 Z"
        fill={scene.rockLit[1]}
      />
      <path
        d="M528,288 C570,294 618,308 626,324 L626,338 C612,322 570,308 528,302 Z"
        fill={scene.rockShadow[0]}
      />

      <g>
        <rect x="576" y="356" width="22" height="24" fill="url(#canyonWaterfall16)" />
        <g transform={`translate(0, ${waterfallOffset * 0.45})`}>
          <line
            x1="581"
            y1="350"
            x2="581"
            y2="375"
            stroke={scene.waterfall[0]}
            strokeWidth="1.8"
            strokeDasharray="5 3"
          />
          <line
            x1="587"
            y1="348"
            x2="587"
            y2="378"
            stroke={scene.waterfall[0]}
            strokeWidth="2.2"
            strokeDasharray="6 3"
          />
          <line
            x1="593"
            y1="352"
            x2="593"
            y2="374"
            stroke={scene.waterfall[0]}
            strokeWidth="1.8"
            strokeDasharray="4 4"
          />
        </g>
        <ellipse
          cx="587"
          cy="380"
          rx={14 + (tick % 3) * 2}
          ry={3.5 + (tick % 2)}
          fill={scene.waterfall[0]}
          opacity="0.85"
        />
      </g>

      <polygon
        points="468,376 518,364 572,374 578,418 542,448 505,435 472,415"
        fill={scene.rockShadow[1]}
      />
      <polygon points="468,376 518,364 572,374 544,398 495,392" fill={scene.rockLit[1]} />
      <polygon points="492,390 515,394 515,432 490,422" fill={scene.rockShadow[0]} />
      <polygon points="522,396 544,398 542,448 520,438" fill={scene.rockShadow[1]} />

      <g>
        <polygon points="544,404 572,408 576,468 538,466" fill="url(#canyonWaterfall16)" />
        <g transform={`translate(0, ${waterfallOffset * 0.85})`}>
          {[547, 553, 558, 563, 568].map((wx, i) => (
            <line
              key={i}
              x1={wx}
              y1={392}
              x2={wx + (i - 2) * 1.2}
              y2={458}
              stroke={scene.waterfall[0]}
              strokeWidth={i % 2 === 0 ? '2.2' : '1.6'}
              strokeDasharray="8 5"
              opacity="0.9"
            />
          ))}
        </g>
        <ellipse
          cx="557"
          cy="468"
          rx={28 + (tick % 4) * 2.5}
          ry={7 + (tick % 3) * 1.2}
          fill={scene.waterfall[1]}
          opacity="0.85"
        />
        <ellipse
          cx="552"
          cy="465"
          rx={18 + ((tick + 2) % 3) * 2.5}
          ry={4.5}
          fill={scene.waterfall[0]}
          opacity="0.95"
        />
      </g>

      <polygon
        points="578,448 645,428 765,425 895,435 960,445 960,540 685,540 578,478"
        fill={scene.rockShadow[1]}
      />
      <polygon points="578,448 645,428 715,438 632,462" fill={scene.rockLit[0]} />
      <polygon points="745,442 845,432 945,448 875,478 755,468" fill={scene.rockLit[1]} />

      <g transform={`translate(${mistShift1}, 0)`}>
        <ellipse cx="265" cy="235" rx="115" ry="20" fill="url(#canyonMist16)" />
        <ellipse cx="545" cy="195" rx="110" ry="18" fill="url(#canyonMist16)" />
      </g>
      <g transform={`translate(${mistShift2}, 0)`}>
        <ellipse cx="385" cy="295" rx="95" ry="18" fill="url(#canyonMist16)" />
        <ellipse cx="755" cy="255" rx="115" ry="18" fill="url(#canyonMist16)" />
      </g>

      <polygon points="265,268 385,265 452,282 475,308 415,335 265,332" fill={scene.slope[0]} />
      <polygon points="385,295 475,308 468,342 385,335" fill={scene.rockShadow[0]} />
      <polygon points="418,300 452,306 448,338 415,335" fill={scene.rockLit[0]} />

      <polygon points="0,275 295,282 395,318 415,342 345,385 0,415" fill={scene.slope[0]} />
      <polygon points="0,295 265,302 365,335 285,375 0,385" fill={scene.slope[2]} opacity="0.7" />
      <path
        d="M0,388 Q95,358 175,342 T325,326 L345,334 Q255,346 185,358 T0,412 Z"
        fill={scene.trail}
        opacity="0.85"
      />

      {PINE_TREES.map((tree, idx) => renderPineTree(tree, idx))}

      <g>
        <polygon
          points="0,385 285,355 388,342 406,356 418,435 445,518 0,525"
          fill={scene.rockShadow[2]}
        />
        <polygon points="0,365 265,345 388,336 406,354 358,368 0,395" fill={scene.cliffTop} />
        <polygon points="348,354 406,354 412,388 355,392" fill={scene.rockLit[1]} />
        <polygon points="338,392 398,395 405,432 345,435" fill={scene.rockLit[0]} />
        <polygon points="356,436 412,440 422,485 366,482" fill={scene.rockLit[0]} />
        <polygon points="245,385 315,382 325,445 252,452" fill={scene.rockLit[0]} />
        <polygon points="155,412 225,408 238,478 162,485" fill={scene.rockLit[1]} />
        <line x1="348" y1="392" x2="408" y2="395" stroke={scene.rockShadow[2]} strokeWidth="3" />
        <line x1="345" y1="435" x2="412" y2="440" stroke={scene.rockShadow[2]} strokeWidth="3.5" />
        <line x1="245" y1="448" x2="325" y2="442" stroke={scene.rockShadow[2]} strokeWidth="3" />
      </g>

      <g>
        <polygon points="0,468 295,478 495,488 595,540 0,540" fill={scene.rockShadow[2]} />
        <polygon
          points="395,488 475,472 528,482 542,512 482,525 405,512"
          fill={scene.rockShadow[0]}
        />
        <polygon points="395,488 475,472 528,482 488,496 428,498" fill={scene.rockLit[1]} />
        <polygon points="298,505 352,494 395,508 382,526 305,524" fill={scene.rockShadow[1]} />
        <polygon points="298,505 352,494 378,502 335,510" fill={scene.rockLit[0]} />
        {Array.from({ length: 44 }).map((_, i) => {
          const gx = (i * 22) % 950;
          const gy = gx < 560 ? 485 + ((i * 17) % 52) : 495 + ((i * 13) % 42);
          const gSway = Math.sin(tick * 0.35 + i * 0.7) * 5;
          const height = 14 + (i % 4) * 5;
          return (
            <path
              key={i}
              d={`M${gx},${gy} Q${gx + gSway * 0.5},${gy - height * 0.6} ${gx + gSway},${gy - height}`}
              fill="none"
              stroke={i % 2 === 0 ? scene.cliffTop : scene.slope[2]}
              strokeWidth="2"
              strokeLinecap="round"
            />
          );
        })}
      </g>

      {scene.birdOpacity > 0.05 && (
        <g opacity={scene.birdOpacity}>
          {BIRDS.map((bird, idx) => {
            const bx = ((bird.startX + tick * bird.speed) % 1000) - 20;
            const by = bird.startY + Math.sin(tick * 0.2 + bird.phase) * 7;
            const wingFrame = (tick + idx) % 4;
            const wingY = wingFrame === 0 ? -6 : wingFrame === 1 ? -2 : wingFrame === 2 ? 4.5 : -1;
            return (
              <g key={idx} transform={`translate(${bx}, ${by}) scale(${bird.scale})`}>
                <path
                  d={`M-14,${wingY} Q-6,-5 0,0 Q6,-5 14,${wingY}`}
                  fill="none"
                  stroke={scene.rockShadow[2]}
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
              </g>
            );
          })}
        </g>
      )}

      {MOTES.map((mote) => {
        const mx = (mote.baseX + tick * mote.speedX + 960) % 960;
        const my = ((mote.baseY + tick * mote.speedY + 540) % 460) + 45;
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

      <rect
        x="0"
        y="0"
        width="960"
        height="540"
        fill="url(#canyonRetroGrid16)"
        pointerEvents="none"
      />
    </svg>
  );
}
