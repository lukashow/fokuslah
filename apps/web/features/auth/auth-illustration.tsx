/**
 * Decorative artwork from the supplied design (retro pixel mascot).
 * Kept purely presentational; it makes no network requests (PRV-01…09).
 */
export function AuthIllustration() {
  return (
    <div aria-hidden="true" className="hidden p-3.5 lg:block">
      <div className="sticky top-0 h-dvh w-full overflow-hidden rounded-[24px] bg-[#27aef5] shadow-sm">
        <svg
          viewBox="0 0 800 960"
          preserveAspectRatio="xMidYMid slice"
          className="block h-full w-full"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient id="pixelSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1CA3F4" />
              <stop offset="65%" stopColor="#58C7FA" />
              <stop offset="100%" stopColor="#A9E6FF" />
            </linearGradient>
            <pattern id="ditherMatrix" width="6" height="6" patternUnits="userSpaceOnUse">
              <rect x="0" y="0" width="2" height="2" fill="#000000" fillOpacity="0.14" />
              <rect x="3" y="3" width="2" height="2" fill="#FFFFFF" fillOpacity="0.12" />
            </pattern>
          </defs>
          <rect width="800" height="960" fill="url(#pixelSky)" />
          <g fill="#EAF8FF">
            <circle cx="650" cy="180" r="95" />
            <circle cx="745" cy="210" r="85" />
            <circle cx="565" cy="245" r="70" />
            <circle cx="660" cy="275" r="105" />
            <circle cx="755" cy="315" r="90" />
            <circle cx="520" cy="335" r="65" />
            <circle cx="620" cy="360" r="85" />
          </g>
          <g fill="#B9E2F7" opacity="0.75">
            <circle cx="635" cy="295" r="80" />
            <circle cx="725" cy="325" r="75" />
            <circle cx="555" cy="345" r="55" />
          </g>
          <path d="M0 640 Q220 550 460 630 T800 600 L800 960 L0 960 Z" fill="#68B92E" />
          <path d="M0 700 Q320 630 580 710 T800 680 L800 960 L0 960 Z" fill="#4D9E1E" />
          <polygon points="40,760 130,540 245,620 270,810 40,830" fill="#8C9BA5" />
          <polygon points="130,540 245,620 190,740 110,690" fill="#B5C2CA" />
          <circle cx="700" cy="590" r="115" fill="#2A6B14" />
          <circle cx="640" cy="625" r="85" fill="#3B871B" />
          <circle cx="755" cy="650" r="90" fill="#215510" />
          <g fill="#FDE047">
            <circle cx="95" cy="490" r="14" />
            <circle cx="120" cy="515" r="11" />
            <circle cx="70" cy="535" r="12" />
            <circle cx="235" cy="570" r="15" />
            <circle cx="265" cy="605" r="12" />
            <circle cx="615" cy="690" r="16" />
            <circle cx="655" cy="725" r="13" />
            <circle cx="730" cy="740" r="15" />
            <circle cx="145" cy="780" r="14" />
            <circle cx="310" cy="835" r="13" />
            <circle cx="640" cy="845" r="15" />
          </g>
          <polygon points="160,910 250,795 365,830 390,940 150,950" fill="#7D8C96" />
          <polygon points="250,795 365,830 315,900 225,870" fill="#A8B5BD" />
          <polygon points="560,930 665,830 785,870 795,960 545,960" fill="#6D7C85" />
          <g transform="translate(335, 555)">
            <rect x="20" y="10" width="235" height="265" rx="22" fill="#C94108" />
            <rect x="0" y="0" width="225" height="265" rx="22" fill="#F25C05" />
            <rect x="10" y="8" width="205" height="14" rx="7" fill="#FF8533" opacity="0.65" />
            <rect x="24" y="26" width="177" height="142" rx="16" fill="#2E1104" />
            <rect x="30" y="32" width="165" height="130" rx="12" fill="#3D1706" />
            <rect x="64" y="72" width="26" height="18" rx="4" fill="#FF7A1A" />
            <rect x="135" y="72" width="26" height="18" rx="4" fill="#FF7A1A" />
            <path
              d="M 74 114 Q 112 142 151 114"
              stroke="#FF7A1A"
              strokeWidth="10"
              strokeLinecap="round"
              fill="none"
            />
            <rect x="125" y="198" width="66" height="8" rx="3" fill="#9E3104" />
            <rect x="148" y="218" width="18" height="10" rx="2" fill="#FF8B3D" />
            <polygon points="-22,265 225,265 242,294 -34,294" fill="#E05004" />
            <rect x="-16" y="271" width="225" height="12" rx="3" fill="#FF8533" opacity="0.7" />
          </g>
          <rect width="800" height="960" fill="url(#ditherMatrix)" />
        </svg>
      </div>
    </div>
  );
}
