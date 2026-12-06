// Generated from the original cozy fireplace scene; keep the SVG self-contained.
export const FIREPLACE_SVG = `<svg class="scene-svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <!-- Night Sky Window Gradients -->
          <linearGradient id="nightSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#0a1224" />
            <stop offset="55%" stop-color="#132340" />
            <stop offset="100%" stop-color="#1f365c" />
          </linearGradient>

          <!-- Wall Wood Panel Gradient -->
          <linearGradient id="wallDark" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#131926" />
            <stop offset="55%" stop-color="#182030" />
            <stop offset="100%" stop-color="#111622" />
          </linearGradient>

          <!-- Warm Firelight Ambient Wash -->
          <radialGradient id="fireRoomWash" cx="50%" cy="68%" r="55%" fx="50%" fy="68%">
            <stop offset="0%" stop-color="#ff8c2b" stop-opacity="0.45" />
            <stop offset="35%" stop-color="#d95b16" stop-opacity="0.22" />
            <stop offset="70%" stop-color="#5c2814" stop-opacity="0.08" />
            <stop offset="100%" stop-color="#0d121d" stop-opacity="0" />
          </radialGradient>

          <!-- Hearth Interior Warmth -->
          <radialGradient id="hearthBackGlow" cx="50%" cy="76%" r="55%">
            <stop offset="0%" stop-color="#fff3b0" />
            <stop offset="30%" stop-color="#ff9924" />
            <stop offset="68%" stop-color="#9e350d" />
            <stop offset="100%" stop-color="#2b120c" />
          </radialGradient>

          <!-- Floor Tile Gradient -->
          <linearGradient id="floorGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#1a2233" />
            <stop offset="40%" stop-color="#282633" />
            <stop offset="100%" stop-color="#121722" />
          </linearGradient>

          <!-- Rug Gradient -->
          <linearGradient id="rugSurface" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#5e3a2e" />
            <stop offset="45%" stop-color="#332938" />
            <stop offset="100%" stop-color="#23202e" />
          </linearGradient>

          <!-- Rug Warm Fire Reflection -->
          <radialGradient id="rugFireLight" cx="50%" cy="18%" r="58%">
            <stop offset="0%" stop-color="#ffb65c" stop-opacity="0.55" />
            <stop offset="55%" stop-color="#b85621" stop-opacity="0.2" />
            <stop offset="100%" stop-color="#1f1c29" stop-opacity="0" />
          </radialGradient>

          <!-- Lamp Shade Glow -->
          <radialGradient id="lampHalo" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#ffe89e" stop-opacity="0.7" />
            <stop offset="45%" stop-color="#ffad42" stop-opacity="0.25" />
            <stop offset="100%" stop-color="#ff9924" stop-opacity="0" />
          </radialGradient>

          <linearGradient id="lampShadeGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#ffcf70" />
            <stop offset="55%" stop-color="#ffe7a3" />
            <stop offset="100%" stop-color="#fff5d6" />
          </linearGradient>

          <!-- Candle Halo -->
          <radialGradient id="candleHalo" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#ffdf85" stop-opacity="0.75" />
            <stop offset="45%" stop-color="#ff9824" stop-opacity="0.25" />
            <stop offset="100%" stop-color="#ff9824" stop-opacity="0" />
          </radialGradient>

          <!-- Curtain Drape Gradient -->
          <linearGradient id="curtainLeftGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#1d1822" />
            <stop offset="45%" stop-color="#3b2c35" />
            <stop offset="80%" stop-color="#523b42" />
            <stop offset="100%" stop-color="#271e26" />
          </linearGradient>

          <linearGradient id="curtainRightGrad" x1="1" y1="0" x2="0" y2="0">
            <stop offset="0%" stop-color="#1d1822" />
            <stop offset="45%" stop-color="#3b2c35" />
            <stop offset="80%" stop-color="#523b42" />
            <stop offset="100%" stop-color="#271e26" />
          </linearGradient>

          <!-- Armchair Leather/Fabric Shading -->
          <linearGradient id="chairLeftGrad" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#6b4c46" />
            <stop offset="40%" stop-color="#3e3847" />
            <stop offset="100%" stop-color="#20222e" />
          </linearGradient>

          <linearGradient id="chairRightGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#6b4c46" />
            <stop offset="40%" stop-color="#3e3847" />
            <stop offset="100%" stop-color="#20222e" />
          </linearGradient>

          <!-- Fireplace Mantel Stone/Wood -->
          <linearGradient id="mantelStone" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#2a3142" />
            <stop offset="50%" stop-color="#1e2433" />
            <stop offset="100%" stop-color="#151924" />
          </linearGradient>

          <!-- Clip paths for windows so snow stays inside panes -->
          <clipPath id="clipWinOuterL">
            <rect x="65" y="65" width="115" height="475" rx="4" />
          </clipPath>
          <clipPath id="clipWinInnerL">
            <path d="M 248 135 Q 248 92 295 92 L 385 92 Q 432 92 432 135 L 432 480 L 248 480 Z" />
          </clipPath>
          <clipPath id="clipWinInnerR">
            <path d="M 1168 135 Q 1168 92 1215 92 L 1305 92 Q 1352 92 1352 135 L 1352 480 L 1168 480 Z" />
          </clipPath>
          <clipPath id="clipWinOuterR">
            <rect x="1420" y="65" width="115" height="475" rx="4" />
          </clipPath>

          <!-- Clip path for fireplace arch opening -->
          <clipPath id="hearthArchClip">
            <path d="M 575 735 L 575 535 C 575 415, 1025 415, 1025 535 L 1025 735 Z" />
          </clipPath>
        </defs>

        <!-- 1. BACK WALL & ARCHITECTURAL PANELING -->
        <rect x="0" y="0" width="1600" height="755" fill="url(#wallDark)" />

        <!-- Subtle vertical wainscot & trim lines -->
        <g stroke="#0b0e17" stroke-width="3">
          <rect x="215" y="45" width="250" height="690" fill="#151c2b" />
          <rect x="1135" y="45" width="250" height="690" fill="#151c2b" />
          <!-- Top Crown Molding -->
          <rect x="0" y="0" width="1600" height="32" fill="#101521" />
          <line x1="0" y1="32" x2="1600" y2="32" stroke="#283247" stroke-width="2" />
          <line x1="0" y1="44" x2="1600" y2="44" stroke="#0a0d14" stroke-width="3" />
        </g>

        <!-- 2. FOUR NIGHT WINDOWS -->
        <!-- Outer Left Window -->
        <g>
          <rect x="65" y="65" width="115" height="475" fill="url(#nightSky)" stroke="#0c101a" stroke-width="5" />
          <!-- Distant soft stars / night clouds -->
          <circle cx="110" cy="150" r="1.5" fill="#9ab8e8" opacity="0.6" />
          <circle cx="145" cy="220" r="1.2" fill="#9ab8e8" opacity="0.45" />
          <!-- Window Mullions -->
          <g stroke="#141b29" stroke-width="6">
            <line x1="122" y1="65" x2="122" y2="540" />
            <line x1="65" y1="185" x2="180" y2="185" />
            <line x1="65" y1="305" x2="180" y2="305" />
            <line x1="65" y1="425" x2="180" y2="425" />
          </g>
        </g>

        <!-- Inner Left Arched Window -->
        <g>
          <path d="M 244 135 Q 244 88 295 88 L 385 88 Q 436 88 436 135 L 436 484 L 244 484 Z" fill="#0c111c" />
          <path d="M 248 135 Q 248 92 295 92 L 385 92 Q 432 92 432 135 L 432 480 L 248 480 Z" fill="url(#nightSky)" />
          <circle cx="290" cy="155" r="1.6" fill="#b4cdf5" opacity="0.55" />
          <circle cx="385" cy="195" r="1.3" fill="#b4cdf5" opacity="0.4" />
          <circle cx="315" cy="260" r="1.4" fill="#b4cdf5" opacity="0.5" />
          <!-- Window Mullions -->
          <g stroke="#161e2e" stroke-width="6">
            <line x1="340" y1="90" x2="340" y2="480" />
            <line x1="248" y1="190" x2="432" y2="190" />
            <line x1="248" y1="290" x2="432" y2="290" />
            <line x1="248" y1="390" x2="432" y2="390" />
          </g>
          <!-- Window Sill & Small Candles -->
          <rect x="234" y="480" width="212" height="14" rx="2" fill="#232c3d" stroke="#0d111a" stroke-width="2" />
          <rect x="242" y="494" width="196" height="16" fill="#171d29" />
          <!-- Sill Candle Glow Left -->
          <circle cx="362" cy="462" r="46" fill="url(#candleHalo)" />
          <rect x="352" y="460" width="8" height="20" rx="1" fill="#f5e6c8" />
          <rect x="362" y="454" width="9" height="26" rx="1" fill="#fff0d4" />
          <rect x="373" y="464" width="7" height="16" rx="1" fill="#ebd6b0" />
          <ellipse class="candle-flame" cx="356" cy="454" rx="2.5" ry="5.5" fill="#ffcf54" />
          <ellipse class="candle-flame-alt" cx="366.5" cy="447" rx="3" ry="7" fill="#fff3b0" />
          <ellipse class="candle-flame" cx="376.5" cy="458" rx="2.2" ry="5" fill="#ffbe42" />
        </g>

        <!-- Inner Right Arched Window -->
        <g>
          <path d="M 1164 135 Q 1164 88 1215 88 L 1305 88 Q 1356 88 1356 135 L 1356 484 L 1164 484 Z" fill="#0c111c" />
          <path d="M 1168 135 Q 1168 92 1215 92 L 1305 92 Q 1352 92 1352 135 L 1352 480 L 1168 480 Z" fill="url(#nightSky)" />
          <circle cx="1220" cy="145" r="1.5" fill="#b4cdf5" opacity="0.55" />
          <circle cx="1310" cy="215" r="1.4" fill="#b4cdf5" opacity="0.45" />
          <circle cx="1275" cy="320" r="1.2" fill="#b4cdf5" opacity="0.4" />
          <!-- Window Mullions -->
          <g stroke="#161e2e" stroke-width="6">
            <line x1="1260" y1="90" x2="1260" y2="480" />
            <line x1="1168" y1="190" x2="1352" y2="190" />
            <line x1="1168" y1="290" x2="1352" y2="290" />
            <line x1="1168" y1="390" x2="1352" y2="390" />
          </g>
          <!-- Window Sill & Small Candles -->
          <rect x="1154" y="480" width="212" height="14" rx="2" fill="#232c3d" stroke="#0d111a" stroke-width="2" />
          <rect x="1162" y="494" width="196" height="16" fill="#171d29" />
          <!-- Sill Candle Glow Right -->
          <circle cx="1238" cy="462" r="46" fill="url(#candleHalo)" />
          <rect x="1225" y="463" width="7" height="17" rx="1" fill="#ebd6b0" />
          <rect x="1234" y="454" width="9" height="26" rx="1" fill="#fff0d4" />
          <rect x="1245" y="460" width="8" height="20" rx="1" fill="#f5e6c8" />
          <ellipse class="candle-flame-alt" cx="1228.5" cy="457" rx="2.2" ry="5" fill="#ffbe42" />
          <ellipse class="candle-flame" cx="1238.5" cy="447" rx="3" ry="7" fill="#fff3b0" />
          <ellipse class="candle-flame-alt" cx="1249" cy="454" rx="2.5" ry="5.5" fill="#ffcf54" />
        </g>

        <!-- Outer Right Window -->
        <g>
          <rect x="1420" y="65" width="115" height="475" fill="url(#nightSky)" stroke="#0c101a" stroke-width="5" />
          <circle cx="1465" cy="175" r="1.4" fill="#9ab8e8" opacity="0.55" />
          <circle cx="1495" cy="260" r="1.2" fill="#9ab8e8" opacity="0.4" />
          <g stroke="#141b29" stroke-width="6">
            <line x1="1477" y1="65" x2="1477" y2="540" />
            <line x1="1420" y1="185" x2="1535" y2="185" />
            <line x1="1420" y1="305" x2="1535" y2="305" />
            <line x1="1420" y1="425" x2="1535" y2="425" />
          </g>
        </g>

        <!-- 3. CHIMNEY BREAST & STONE FIREPLACE STRUCTURE -->
        <g id="fireplaceArchitecture">
          <!-- Upper Brick Chimney Breast -->
          <rect x="490" y="32" width="620" height="285" fill="#181f2e" stroke="#0c0f17" stroke-width="3" />
          <!-- Subtle Brick Courses -->
          <g stroke="#111622" stroke-width="2" opacity="0.85">
            <line x1="560" y1="65" x2="1040" y2="65" />
            <line x1="560" y1="95" x2="1040" y2="95" />
            <line x1="560" y1="125" x2="1040" y2="125" />
            <line x1="560" y1="155" x2="1040" y2="155" />
            <line x1="560" y1="185" x2="1040" y2="185" />
            <line x1="560" y1="215" x2="1040" y2="215" />
            <line x1="560" y1="245" x2="1040" y2="245" />
            <line x1="560" y1="275" x2="1040" y2="275" />
            <!-- Vertical Mortar Joints -->
            <line x1="620" y1="32" x2="620" y2="65" />
            <line x1="720" y1="32" x2="720" y2="65" />
            <line x1="880" y1="32" x2="880" y2="65" />
            <line x1="980" y1="32" x2="980" y2="65" />
            <line x1="595" y1="245" x2="595" y2="275" />
            <line x1="670" y1="245" x2="670" y2="275" />
            <line x1="930" y1="245" x2="930" y2="275" />
            <line x1="1005" y1="245" x2="1005" y2="275" />
          </g>

          <!-- Upper Fluted Pilasters (Left & Right) -->
          <g fill="#202738" stroke="#0d111a" stroke-width="2.5">
            <rect x="495" y="32" width="72" height="285" />
            <rect x="1033" y="32" width="72" height="285" />
            <!-- Fluting lines -->
            <line x1="513" y1="55" x2="513" y2="295" stroke="#131824" stroke-width="3" />
            <line x1="531" y1="55" x2="531" y2="295" stroke="#131824" stroke-width="3" />
            <line x1="549" y1="55" x2="549" y2="295" stroke="#131824" stroke-width="3" />
            <line x1="1051" y1="55" x2="1051" y2="295" stroke="#131824" stroke-width="3" />
            <line x1="1069" y1="55" x2="1069" y2="295" stroke="#131824" stroke-width="3" />
            <line x1="1087" y1="55" x2="1087" y2="295" stroke="#131824" stroke-width="3" />
          </g>

          <!-- Round Wall Clock Above Mantel -->
          <g id="wallClock" transform="translate(800, 155)">
            <!-- Warm rim highlight from fire/candles -->
            <circle cx="0" cy="0" r="88" fill="#121621" stroke="#3b3438" stroke-width="4" />
            <circle cx="0" cy="0" r="80" fill="#2b262c" stroke="#6e5746" stroke-width="3" />
            <!-- Decorative bezel ring -->
            <circle cx="0" cy="0" r="71" fill="#181c26" stroke="#8a6c52" stroke-width="1.5" stroke-dasharray="3 4" />
            <circle cx="0" cy="0" r="62" fill="#141822" stroke="#473c38" stroke-width="2" />
            <!-- Hour tick marks -->
            <g stroke="#b89872" stroke-width="2.2" stroke-linecap="round">
              <line x1="0" y1="-56" x2="0" y2="-46" />
              <line x1="28" y1="-48.5" x2="23" y2="-39.8" />
              <line x1="48.5" y1="-28" x2="39.8" y2="-23" />
              <line x1="56" y1="0" x2="46" y2="0" />
              <line x1="48.5" y1="28" x2="39.8" y2="23" />
              <line x1="28" y1="48.5" x2="23" y2="39.8" />
              <line x1="0" y1="56" x2="0" y2="46" />
              <line x1="-28" y1="48.5" x2="-23" y2="39.8" />
              <line x1="-48.5" y1="28" x2="-39.8" y2="23" />
              <line x1="-56" y1="0" x2="-46" y2="0" />
              <line x1="-48.5" y1="-28" x2="-39.8" y2="-23" />
              <line x1="-28" y1="-48.5" x2="-23" y2="-39.8" />
            </g>
            <!-- Clock Hands (Animated via JS) -->
            <line id="clockHourHand" x1="0" y1="6" x2="0" y2="-32" stroke="#d4b48c" stroke-width="3.5" stroke-linecap="round" />
            <line id="clockMinuteHand" x1="0" y1="8" x2="0" y2="-45" stroke="#e6c89e" stroke-width="2.4" stroke-linecap="round" />
            <line id="clockSecondHand" x1="0" y1="11" x2="0" y2="-49" stroke="#e87a3e" stroke-width="1.2" stroke-linecap="round" />
            <circle cx="0" cy="0" r="4.5" fill="#d4b48c" stroke="#141822" stroke-width="1.5" />
          </g>

          <!-- Mantel Shelf & Items -->
          <g id="mantelDecor">
            <!-- Left Brass Candlestick -->
            <circle cx="552" cy="212" r="65" fill="url(#candleHalo)" />
            <path d="M 541 312 L 563 312 L 557 304 L 555 270 L 560 264 L 544 264 L 549 270 L 547 304 Z" fill="#9c7344" stroke="#241911" stroke-width="1.5" />
            <rect x="548" y="226" width="8" height="38" rx="1" fill="#fff2d6" />
            <path class="candle-flame" d="M 552 204 C 547 214, 547 223, 552 225 C 557 223, 557 214, 552 204 Z" fill="#ffdf73" />
            <ellipse class="candle-flame" cx="552" cy="218" rx="2.2" ry="5" fill="#ffffff" />

            <!-- Left Cluster of Pillar Candles -->
            <circle cx="622" cy="272" r="58" fill="url(#candleHalo)" />
            <rect x="586" y="287" width="11" height="25" rx="1" fill="#f7e3be" />
            <ellipse class="candle-flame-alt" cx="591.5" cy="281" rx="2.5" ry="5.5" fill="#ffd25a" />

            <rect x="602" y="280" width="12" height="32" rx="1" fill="#fff0d1" />
            <ellipse class="candle-flame" cx="608" cy="273" rx="2.8" ry="6.5" fill="#ffe27a" />

            <rect x="619" y="264" width="13" height="48" rx="1" fill="#fff5de" />
            <ellipse class="candle-flame-alt" cx="625.5" cy="256" rx="3.2" ry="7.5" fill="#fff0a6" />

            <rect x="655" y="259" width="11" height="53" rx="1" fill="#fff2d6" />
            <ellipse class="candle-flame" cx="660.5" cy="251" rx="3" ry="7" fill="#ffe885" />

            <rect x="690" y="274" width="11" height="38" rx="1" fill="#f7e3be" />
            <ellipse class="candle-flame-alt" cx="695.5" cy="267" rx="2.6" ry="6" fill="#ffd25a" />

            <!-- Stacked Horizontal Books -->
            <rect x="708" y="303" width="66" height="9" rx="1.5" fill="#4f3b36" stroke="#1c1518" stroke-width="1.2" />
            <rect x="712" y="295" width="58" height="8" rx="1.5" fill="#6b5144" stroke="#1c1518" stroke-width="1.2" />

            <!-- Center-Right Pillar Candle -->
            <circle cx="806" cy="275" r="44" fill="url(#candleHalo)" />
            <rect x="801" y="268" width="10" height="44" rx="1" fill="#fff2d6" />
            <ellipse class="candle-flame" cx="806" cy="260" rx="2.8" ry="6.8" fill="#ffe885" />

            <!-- Row of Vertical Books on Mantel -->
            <g stroke="#141721" stroke-width="1.5">
              <rect x="822" y="274" width="11" height="38" fill="#2c3547" />
              <rect x="833" y="270" width="12" height="42" fill="#42363b" />
              <rect x="845" y="276" width="10" height="36" fill="#323d4f" />
              <rect x="855" y="268" width="13" height="44" fill="#5c473e" />
              <rect x="868" y="273" width="11" height="39" fill="#2a3242" />
              <rect x="879" y="266" width="12" height="46" fill="#705646" />
              <rect x="891" y="262" width="14" height="50" fill="#8f6d52" />
              <rect x="905" y="260" width="13" height="52" fill="#a88160" />
              <rect x="918" y="265" width="12" height="47" fill="#6e5344" />
              <rect x="930" y="271" width="11" height="41" fill="#3b3540" />
            </g>

            <!-- Right Cluster of Pillar Candles -->
            <circle cx="968" cy="276" r="55" fill="url(#candleHalo)" />
            <rect x="953" y="272" width="11" height="40" rx="1" fill="#fff2d6" />
            <ellipse class="candle-flame-alt" cx="958.5" cy="264" rx="2.8" ry="6.5" fill="#ffe885" />

            <rect x="966" y="269" width="12" height="43" rx="1" fill="#fff5de" />
            <ellipse class="candle-flame" cx="972" cy="261" rx="3" ry="7" fill="#fff0a6" />

            <rect x="981" y="284" width="10" height="28" rx="1" fill="#f7e3be" />
            <ellipse class="candle-flame-alt" cx="986" cy="278" rx="2.4" ry="5.5" fill="#ffd25a" />

            <rect x="995" y="280" width="11" height="32" rx="1" fill="#fff0d1" />
            <ellipse class="candle-flame" cx="1000.5" cy="273" rx="2.6" ry="6" fill="#ffe27a" />

            <!-- Right Brass Candlestick -->
            <circle cx="1046" cy="212" r="65" fill="url(#candleHalo)" />
            <path d="M 1035 312 L 1057 312 L 1051 304 L 1049 270 L 1054 264 L 1038 264 L 1043 270 L 1041 304 Z" fill="#9c7344" stroke="#241911" stroke-width="1.5" />
            <rect x="1042" y="226" width="8" height="38" rx="1" fill="#fff2d6" />
            <path class="candle-flame-alt" d="M 1046 204 C 1041 214, 1041 223, 1046 225 C 1051 223, 1051 214, 1046 204 Z" fill="#ffdf73" />
            <ellipse class="candle-flame-alt" cx="1046" cy="218" rx="2.2" ry="5" fill="#ffffff" />

            <!-- Small Decorative Dragon/Gargoyle Figurine on Far Right Mantel -->
            <path d="M 1068 312 L 1094 312 L 1092 296 C 1094 288, 1088 282, 1082 284 L 1076 278 L 1072 286 C 1067 291, 1066 302, 1068 312 Z" fill="#36323b" stroke="#12141c" stroke-width="1.5" />
          </g>

          <!-- Mantel Shelf Cornice Moldings -->
          <g fill="url(#mantelStone)" stroke="#0b0e17" stroke-width="2.5">
            <rect x="466" y="312" width="668" height="12" rx="2" />
            <rect x="476" y="324" width="648" height="14" rx="1" />
            <rect x="488" y="338" width="624" height="16" />
            <!-- Warm under-mantel highlight -->
            <line x1="488" y1="354" x2="1112" y2="354" stroke="#6b4e3d" stroke-width="2" />
          </g>

          <!-- Lower Fireplace Surround & Columns -->
          <g fill="#1c2230" stroke="#0c0f17" stroke-width="2.5">
            <!-- Main Surround Body -->
            <rect x="492" y="354" width="616" height="386" />
            <!-- Left & Right Lower Fluted Columns -->
            <rect x="502" y="366" width="56" height="356" fill="#232a3b" />
            <line x1="516" y1="382" x2="516" y2="706" stroke="#121722" stroke-width="3" />
            <line x1="530" y1="382" x2="530" y2="706" stroke="#121722" stroke-width="3" />
            <line x1="544" y1="382" x2="544" y2="706" stroke="#121722" stroke-width="3" />

            <rect x="1042" y="366" width="56" height="356" fill="#232a3b" />
            <line x1="1056" y1="382" x2="1056" y2="706" stroke="#121722" stroke-width="3" />
            <line x1="1070" y1="382" x2="1070" y2="706" stroke="#121722" stroke-width="3" />
            <line x1="1084" y1="382" x2="1084" y2="706" stroke="#121722" stroke-width="3" />

            <!-- Decorative Relief Panel Above Arch -->
            <path d="M 572 372 L 1028 372 L 1028 495 C 970 400, 630 400, 572 495 Z" fill="#181e2b" />
            <!-- Ornate Scrollwork Filigree -->
            <path d="M 650 398 Q 725 382 800 398 Q 875 382 950 398" fill="none" stroke="#364054" stroke-width="2.5" />
            <circle cx="800" cy="392" r="7" fill="none" stroke="#465169" stroke-width="2" />
          </g>

          <!-- Fireplace Archway Molding -->
          <path d="M 562 740 L 562 532 C 562 396, 1038 396, 1038 532 L 1038 740" fill="none" stroke="#2c3547" stroke-width="18" />
          <path d="M 571 740 L 571 534 C 571 410, 1029 410, 1029 534 L 1029 740" fill="none" stroke="#78533a" stroke-width="4" />

          <!-- HEARTH INTERIOR (Clipped to Arch) -->
          <g clip-path="url(#hearthArchClip)">
            <!-- Warm Glowing Firebrick Back & Side Walls -->
            <rect x="570" y="420" width="460" height="320" fill="url(#hearthBackGlow)" />

            <!-- Perspective Side Brick Walls inside Firebox -->
            <polygon points="575,430 675,495 675,715 575,735" fill="#4f2518" opacity="0.72" />
            <polygon points="1025,430 925,495 925,715 1025,735" fill="#4f2518" opacity="0.72" />

            <!-- Firebrick Mortar Lines inside Hearth -->
            <g stroke="#29110a" stroke-width="2" opacity="0.65">
              <!-- Back wall horizontal lines -->
              <line x1="675" y1="520" x2="925" y2="520" />
              <line x1="675" y1="550" x2="925" y2="550" />
              <line x1="675" y1="580" x2="925" y2="580" />
              <line x1="675" y1="610" x2="925" y2="610" />
              <line x1="675" y1="640" x2="925" y2="640" />
              <line x1="675" y1="670" x2="925" y2="670" />
              <!-- Left wall perspective lines -->
              <line x1="575" y1="470" x2="675" y2="520" />
              <line x1="575" y1="510" x2="675" y2="550" />
              <line x1="575" y1="550" x2="675" y2="580" />
              <line x1="575" y1="590" x2="675" y2="610" />
              <line x1="575" y1="630" x2="675" y2="640" />
              <line x1="575" y1="670" x2="675" y2="670" />
              <!-- Right wall perspective lines -->
              <line x1="1025" y1="470" x2="925" y2="520" />
              <line x1="1025" y1="510" x2="925" y2="550" />
              <line x1="1025" y1="550" x2="925" y2="580" />
              <line x1="1025" y1="590" x2="925" y2="610" />
              <line x1="1025" y1="630" x2="925" y2="640" />
              <line x1="1025" y1="670" x2="925" y2="670" />
            </g>

            <!-- Hearth Floor Bed -->
            <polygon points="575,735 675,705 925,705 1025,735" fill="#3d1c10" />

            <!-- Glowing Burning Logs at Base -->
            <g id="burningLogs">
              <ellipse cx="800" cy="706" rx="135" ry="18" fill="#ff7b1c" opacity="0.75" />
              <rect x="685" y="692" width="225" height="16" rx="8" fill="#2b1209" stroke="#ff9124" stroke-width="1.5" />
              <rect x="705" y="681" width="185" height="15" rx="7" transform="rotate(-4 795 688)" fill="#240e07" stroke="#ffb338" stroke-width="1.5" />
              <rect x="720" y="684" width="160" height="14" rx="7" transform="rotate(5 800 690)" fill="#301309" stroke="#ff9d2e" stroke-width="1.5" />
              <!-- Glowing ember cracks on logs -->
              <path d="M 720 698 L 765 696 M 790 700 L 855 697 M 745 688 L 820 686" stroke="#ffea78" stroke-width="2.5" stroke-linecap="round" />
            </g>
          </g>

          <!-- Hearth Base Stone Step -->
          <rect x="462" y="734" width="676" height="16" rx="2" fill="#2b3140" stroke="#0d1017" stroke-width="2" />
          <line x1="466" y1="736" x2="1134" y2="736" stroke="#9e7453" stroke-width="2" />
        </g>

        <!-- 4. FLOOR & ORNATE PERSIAN RUG -->
        <g id="floorAndRug">
          <rect x="0" y="750" width="1600" height="150" fill="url(#floorGrad)" />
          <!-- Perspective Stone Floor Grid -->
          <g stroke="#101521" stroke-width="2" opacity="0.75">
            <line x1="0" y1="778" x2="1600" y2="778" />
            <line x1="0" y1="812" x2="1600" y2="812" />
            <line x1="0" y1="852" x2="1600" y2="852" />
            <!-- Perspective radiating tile joints -->
            <line x1="220" y1="750" x2="80" y2="900" />
            <line x1="360" y1="750" x2="260" y2="900" />
            <line x1="1240" y1="750" x2="1340" y2="900" />
            <line x1="1380" y1="750" x2="1520" y2="900" />
          </g>

          <!-- Perspective Center Rug -->
          <polygon points="462,756 1138,756 1272,892 328,892" fill="url(#rugSurface)" stroke="#14131c" stroke-width="3" />
          <!-- Rug Outer Gold/Cream Border -->
          <polygon points="478,763 1122,763 1238,882 362,882" fill="none" stroke="#9e7d63" stroke-width="3" />
          <polygon points="494,771 1106,771 1206,872 394,872" fill="none" stroke="#6e5449" stroke-width="1.5" />
          <!-- Rug Center Medallion -->
          <ellipse cx="800" cy="818" rx="115" ry="28" fill="none" stroke="#b58d6b" stroke-width="2.5" />
          <ellipse cx="800" cy="818" rx="75" ry="17" fill="none" stroke="#d4aa83" stroke-width="1.5" />
          <!-- Warm Firelight Reflection Overlay on Rug -->
          <polygon points="462,756 1138,756 1272,892 328,892" fill="url(#rugFireLight)" />
        </g>

        <!-- 5. FURNITURE: LEFT & RIGHT ARMCHAIRS, SIDE TABLES & GLOWING LAMPS -->
        <!-- Left Side Table & Glowing Lamp -->
        <g id="leftLampAndTable">
          <!-- Warm Lamp Halo -->
          <circle class="lamp-glow" cx="115" cy="480" r="145" fill="url(#lampHalo)" />
          <!-- Lamp Base & Stem -->
          <ellipse cx="115" cy="575" rx="18" ry="5" fill="#473329" />
          <rect x="111" y="512" width="8" height="62" fill="#6e503d" />
          <!-- Lamp Shade -->
          <polygon points="94,452 136,452 152,512 78,512" fill="url(#lampShadeGrad)" stroke="#5c3d24" stroke-width="2" />
          <line x1="78" y1="512" x2="152" y2="512" stroke="#fffae6" stroke-width="2.5" />

          <!-- Left Round Side Table (Foreground Left) -->
          <g id="leftSideTable">
            <!-- Legs -->
            <rect x="75" y="715" width="9" height="125" fill="#131620" />
            <rect x="198" y="715" width="9" height="125" fill="#131620" />
            <rect x="136" y="722" width="10" height="135" fill="#181c29" />
            <!-- Lower Shelf -->
            <ellipse cx="141" cy="805" rx="68" ry="14" fill="#1b202e" stroke="#0d1017" stroke-width="2" />
            <!-- Table Top -->
            <ellipse cx="141" cy="708" rx="84" ry="18" fill="#292d3d" stroke="#11141c" stroke-width="2.5" />
            <ellipse cx="141" cy="705" rx="82" ry="15" fill="#36394a" />
            <!-- Small Book/Coaster on Table -->
            <polygon points="118,701 154,698 164,705 128,709" fill="#524652" stroke="#1d1a24" stroke-width="1.5" />
          </g>
        </g>

        <!-- Left Cozy Armchair -->
        <g id="leftArmchair">
          <!-- Chair Legs -->
          <rect x="65" y="782" width="14" height="32" rx="2" fill="#14161f" />
          <rect x="282" y="796" width="15" height="36" rx="2" fill="#14161f" />
          <rect x="366" y="762" width="14" height="30" rx="2" fill="#14161f" />
          <!-- Backrest -->
          <path d="M 32 610 C 32 555, 165 545, 225 588 L 255 685 L 45 710 Z" fill="url(#chairLeftGrad)" stroke="#12141c" stroke-width="3" />
          <!-- Rim highlight on backrest from firelight -->
          <path d="M 42 595 C 85 556, 175 556, 224 588" fill="none" stroke="#9e6d56" stroke-width="3" stroke-linecap="round" />
          <!-- Seat Cushion -->
          <path d="M 155 692 L 325 688 C 345 692, 348 725, 325 734 L 155 738 Z" fill="#3a3545" stroke="#12141c" stroke-width="2.5" />
          <!-- Far Armrest -->
          <path d="M 218 632 L 352 638 C 378 642, 384 672, 362 682 L 222 682 Z" fill="#463d4a" stroke="#12141c" stroke-width="2.5" />
          <!-- Near Armrest & Front Apron -->
          <path d="M 28 655 C 28 632, 75 632, 95 652 L 268 672 C 296 676, 302 715, 275 724 L 275 802 L 45 782 Z" fill="#2c2d3b" stroke="#12141c" stroke-width="3" />
          <!-- Warm fire highlight along near armrest edge -->
          <path d="M 92 652 L 268 672 C 286 675, 292 692, 286 706" fill="none" stroke="#855c4a" stroke-width="2.5" />
        </g>

        <!-- Right Side Table & Glowing Lamp -->
        <g id="rightLampAndTable">
          <!-- Warm Lamp Halo -->
          <circle class="lamp-glow" cx="1485" cy="480" r="145" fill="url(#lampHalo)" />
          <!-- Lamp Base & Stem -->
          <ellipse cx="1485" cy="575" rx="18" ry="5" fill="#473329" />
          <rect x="1481" y="512" width="8" height="62" fill="#6e503d" />
          <!-- Lamp Shade -->
          <polygon points="1464,452 1506,452 1522,512 1448,512" fill="url(#lampShadeGrad)" stroke="#5c3d24" stroke-width="2" />
          <line x1="1448" y1="512" x2="1522" y2="512" stroke="#fffae6" stroke-width="2.5" />

          <!-- Right Round Side Table (Foreground Right) -->
          <g id="rightSideTable">
            <rect x="1395" y="715" width="9" height="125" fill="#131620" />
            <rect x="1518" y="715" width="9" height="125" fill="#131620" />
            <rect x="1456" y="722" width="10" height="135" fill="#181c29" />
            <ellipse cx="1461" cy="805" rx="68" ry="14" fill="#1b202e" stroke="#0d1017" stroke-width="2" />
            <ellipse cx="1461" cy="708" rx="84" ry="18" fill="#292d3d" stroke="#11141c" stroke-width="2.5" />
            <ellipse cx="1461" cy="705" rx="82" ry="15" fill="#36394a" />
            <!-- Small Mug/Cup on Right Table -->
            <rect x="1434" y="688" width="14" height="16" rx="3" fill="#6e6570" stroke="#1d1a24" stroke-width="1.5" />
          </g>
        </g>

        <!-- Right Cozy Armchair -->
        <g id="rightArmchair">
          <!-- Chair Legs -->
          <rect x="1521" y="782" width="14" height="32" rx="2" fill="#14161f" />
          <rect x="1303" y="796" width="15" height="36" rx="2" fill="#14161f" />
          <rect x="1220" y="762" width="14" height="30" rx="2" fill="#14161f" />
          <!-- Backrest -->
          <path d="M 1568 610 C 1568 555, 1435 545, 1375 588 L 1345 685 L 1555 710 Z" fill="url(#chairRightGrad)" stroke="#12141c" stroke-width="3" />
          <!-- Rim highlight on backrest from firelight -->
          <path d="M 1558 595 C 1515 556, 1425 556, 1376 588" fill="none" stroke="#9e6d56" stroke-width="3" stroke-linecap="round" />
          <!-- Seat Cushion -->
          <path d="M 1445 692 L 1275 688 C 1255 692, 1252 725, 1275 734 L 1445 738 Z" fill="#3a3545" stroke="#12141c" stroke-width="2.5" />
          <!-- Far Armrest -->
          <path d="M 1382 632 L 1248 638 C 1222 642, 1216 672, 1238 682 L 1378 682 Z" fill="#463d4a" stroke="#12141c" stroke-width="2.5" />
          <!-- Near Armrest & Front Apron -->
          <path d="M 1572 655 C 1572 632, 1525 632, 1505 652 L 1332 672 C 1304 676, 1298 715, 1325 724 L 1325 802 L 1555 782 Z" fill="#2c2d3b" stroke="#12141c" stroke-width="3" />
          <!-- Warm fire highlight along near armrest edge -->
          <path d="M 1508 652 L 1332 672 C 1314 675, 1308 692, 1314 706" fill="none" stroke="#855c4a" stroke-width="2.5" />
        </g>

        <!-- 6. HEAVY FRAMING DRAPES / CURTAINS (Left & Right Edges) -->
        <g class="curtain-left">
          <path d="M 0 0 L 148 0 C 145 145, 118 290, 74 375 L 92 388 C 58 465, 48 565, 48 665 L 0 665 Z" fill="url(#curtainLeftGrad)" stroke="#110e14" stroke-width="3" />
          <!-- Curtain fold lines -->
          <path d="M 42 0 C 40 130, 32 260, 18 370" fill="none" stroke="#1c151d" stroke-width="4" />
          <path d="M 88 0 C 86 135, 72 265, 46 372" fill="none" stroke="#241b24" stroke-width="3.5" />
          <path d="M 122 0 C 118 125, 98 250, 66 368" fill="none" stroke="#694d54" stroke-width="2" opacity="0.6" />
          <!-- Tieback -->
          <path d="M 18 362 Q 52 385 88 374" fill="none" stroke="#785952" stroke-width="7" stroke-linecap="round" />
        </g>

        <g class="curtain-right">
          <path d="M 1600 0 L 1452 0 C 1455 145, 1482 290, 1526 375 L 1508 388 C 1542 465, 1552 565, 1552 665 L 1600 665 Z" fill="url(#curtainRightGrad)" stroke="#110e14" stroke-width="3" />
          <!-- Curtain fold lines -->
          <path d="M 1558 0 C 1560 130, 1568 260, 1582 370" fill="none" stroke="#1c151d" stroke-width="4" />
          <path d="M 1512 0 C 1514 135, 1528 265, 1554 372" fill="none" stroke="#241b24" stroke-width="3.5" />
          <path d="M 1478 0 C 1482 125, 1502 250, 1534 368" fill="none" stroke="#694d54" stroke-width="2" opacity="0.6" />
          <!-- Tieback -->
          <path d="M 1582 362 Q 1548 385 1512 374" fill="none" stroke="#785952" stroke-width="7" stroke-linecap="round" />
        </g>

        <!-- 7. AMBIENT PULSING WARM FIRELIGHT OVERLAY -->
        <ellipse class="fire-ambient-glow" cx="800" cy="610" rx="680" ry="380" fill="url(#fireRoomWash)" />
      </svg>`;
