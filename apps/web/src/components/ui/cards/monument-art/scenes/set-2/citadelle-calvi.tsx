import { useId } from 'react';

/* ── 2. Citadelle de Calvi — promontoire génois sur la baie au couchant ──── */

export function CitadelleCalviArt() {
  const uid = useId().replace(/:/g, '');
  return (
    <>
      <defs>
        <linearGradient
          id={`${uid}-calvi-ciel`}
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="0"
          x2="0"
          y2="132"
        >
          <stop offset="0" stopColor="var(--color-indigo)" />
          <stop offset="0.4" stopColor="var(--color-metal-email)" />
          <stop offset="0.68" stopColor="var(--color-oxide)" />
          <stop offset="0.86" stopColor="var(--color-metal-cuivre)" />
          <stop offset="1" stopColor="var(--color-brass)" />
        </linearGradient>
        <linearGradient
          id={`${uid}-calvi-mer`}
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="128"
          x2="0"
          y2="280"
        >
          <stop offset="0" stopColor="var(--color-verdigris)" />
          <stop offset="0.2" stopColor="var(--color-metal-email)" />
          <stop offset="0.45" stopColor="var(--color-indigo)" />
          <stop offset="0.72" stopColor="var(--color-foil-deep)" />
          <stop offset="1" stopColor="var(--color-cabinet-sunk)" />
        </linearGradient>
        <linearGradient
          id={`${uid}-calvi-rocher`}
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="96"
          x2="0"
          y2="196"
        >
          <stop offset="0" stopColor="var(--color-metal-cuivre)" />
          <stop offset="0.4" stopColor="var(--color-oxide)" />
          <stop offset="0.7" stopColor="var(--color-medal-bronze)" />
          <stop offset="1" stopColor="var(--color-foil-deep)" />
        </linearGradient>
        <linearGradient
          id={`${uid}-calvi-mur`}
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="48"
          x2="0"
          y2="100"
        >
          <stop offset="0" stopColor="var(--color-vellum)" />
          <stop offset="0.55" stopColor="var(--color-brass-pale)" />
          <stop offset="1" stopColor="var(--color-brass)" />
        </linearGradient>
        <radialGradient id={`${uid}-calvi-soleil`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="var(--color-medal-or)" stopOpacity="0.95" />
          <stop offset="0.45" stopColor="var(--color-brass)" stopOpacity="0.4" />
          <stop offset="1" stopColor="var(--color-brass)" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Ciel du couchant, étoiles, soleil bas et mer */}
      <rect x="0" y="0" width="200" height="132" fill={`url(#${uid}-calvi-ciel)`} />
      <g fill="var(--color-brass-pale)">
        <circle cx="20" cy="18" r="0.8" opacity="0.7" />
        <circle cx="44" cy="30" r="0.6" opacity="0.6" />
        <circle cx="72" cy="14" r="0.8" opacity="0.75" />
        <circle cx="96" cy="34" r="0.7" opacity="0.65" />
        <circle cx="120" cy="16" r="0.6" opacity="0.6" />
        <circle cx="176" cy="24" r="0.8" opacity="0.7" />
        <circle cx="184" cy="50" r="0.6" opacity="0.55" />
        <circle cx="60" cy="54" r="0.7" opacity="0.65" />
        <circle cx="24" cy="64" r="0.6" opacity="0.55" />
        <circle cx="108" cy="52" r="0.5" opacity="0.55" />
        <circle cx="182" cy="84" r="0.6" opacity="0.5" />
        <circle cx="16" cy="92" r="0.5" opacity="0.5" />
      </g>
      <circle cx="158" cy="108" r="32" fill={`url(#${uid}-calvi-soleil)`} opacity="0.75" />
      <circle cx="158" cy="108" r="8" fill="var(--color-medal-or)" opacity="0.95" />
      <rect x="0" y="130" width="200" height="150" fill={`url(#${uid}-calvi-mer)`} />

      {/* Montagnes corses à l'horizon */}
      <path
        d="M0 131 L22 113 L46 121 L74 104 L102 118 L128 109 L160 121 L184 112 L200 120 V133 H0 Z"
        fill="var(--color-metal-email)"
        opacity="0.55"
      />
      <path
        d="M0 132 L28 120 L54 126 L86 115 L114 125 L144 117 L172 126 L200 119 V134 H0 Z"
        fill="var(--color-indigo)"
        opacity="0.88"
      />
      <path
        d="M0 132 L28 120 L54 126 L86 115 M114 125 L144 117 L172 126"
        fill="none"
        stroke="var(--color-verdigris)"
        strokeWidth="0.6"
        opacity="0.4"
      />

      {/* Vagues et reflet du soleil */}
      <g fill="none" stroke="var(--color-brass-pale)" strokeWidth="0.6" opacity="0.22">
        <path d="M0 142 Q10 137 20 142 T40 142 T60 142 T80 142 T100 142 T120 142 T140 142 T160 142 T180 142 T200 142" />
        <path d="M0 154 Q10 149 20 154 T40 154 T60 154 T80 154 T100 154 T120 154 T140 154 T160 154 T180 154 T200 154" />
        <path d="M0 168 Q10 163 20 168 T40 168 T60 168 T80 168 T100 168 T120 168 T140 168 T160 168 T180 168 T200 168" />
      </g>
      <g fill="var(--color-medal-or)">
        <rect x="153" y="134" width="10" height="1.2" rx="0.6" opacity="0.5" />
        <rect x="148" y="139" width="20" height="1.4" rx="0.7" opacity="0.4" />
        <rect x="154" y="145" width="10" height="1.4" rx="0.7" opacity="0.35" />
        <rect x="146" y="151" width="24" height="1.6" rx="0.8" opacity="0.28" />
        <rect x="152" y="159" width="12" height="1.5" rx="0.7" opacity="0.22" />
        <rect x="144" y="168" width="28" height="1.6" rx="0.8" opacity="0.16" />
      </g>

      {/* Promontoire rocheux */}
      <path
        d="M0 190 L0 166 L10 150 L18 134 L26 118 L36 106 L48 98 L120 98 L132 110 L140 126 L148 146 L154 164 L162 180 L170 192 Q150 196 130 194 Q110 198 90 194 Q68 198 46 195 Q22 198 0 190 Z"
        fill={`url(#${uid}-calvi-rocher)`}
        stroke="var(--color-brass-deep)"
        strokeWidth="0.5"
      />
      <path
        d="M120 98 L132 110 L140 126 L148 146 L154 164 L162 180 L170 192 L148 194 L134 168 L124 142 L114 120 Z"
        fill="var(--color-foil-deep)"
        opacity="0.45"
      />
      <path
        d="M48 98 L36 106 L26 118 L18 134 L10 150 L0 166 L0 190 L8 176 L18 154 L26 136 L36 118 L50 104 Z"
        fill="var(--color-brass-pale)"
        opacity="0.16"
      />
      <g fill="none" stroke="var(--color-brass-pale)" strokeWidth="0.6" opacity="0.3">
        <path d="M12 174 L30 160 L46 164" />
        <path d="M22 184 L44 164 L60 168" />
        <path d="M38 180 L58 158" />
        <path d="M54 188 L76 160" />
        <path d="M70 190 L92 162" />
        <path d="M120 120 L136 132" />
        <path d="M126 144 L142 154" />
        <path d="M134 166 L148 174" />
        <path d="M142 180 L154 186" />
      </g>

      {/* Village et chapelle derrière les remparts */}
      <rect
        x="76"
        y="70"
        width="12"
        height="16"
        fill="var(--color-vellum-2)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.4"
      />
      <polygon
        points="74,70 82,62 90,70"
        fill="var(--color-oxide)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.3"
      />
      <circle cx="82" cy="76" r="1.3" fill="var(--color-medal-or)" opacity="0.85" />
      <rect
        x="88"
        y="66"
        width="14"
        height="20"
        fill="var(--color-brass-pale)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.4"
      />
      <polygon
        points="86,66 95,58 104,66"
        fill="var(--color-metal-cuivre)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.3"
      />
      <g fill="var(--color-medal-or)" opacity="0.85">
        <circle cx="94" cy="73" r="1.2" />
        <circle cx="94" cy="79" r="1.2" />
      </g>
      <rect
        x="103"
        y="60"
        width="7"
        height="26"
        fill="var(--color-vellum)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.4"
      />
      <polygon
        points="102,60 106.5,50 111,60"
        fill="var(--color-brass-deep)"
        stroke="var(--color-brass-pale)"
        strokeWidth="0.3"
      />
      <path
        d="M106.5 50 V46 M104.5 47.5 H108.5"
        fill="none"
        stroke="var(--color-brass-pale)"
        strokeWidth="0.5"
      />
      <circle cx="106.5" cy="67" r="1" fill="var(--color-medal-or)" opacity="0.8" />

      {/* Remparts crénelés */}
      <path
        d="M44 100 V84 H49 V80 H54 V84 H59 V80 H64 V84 H69 V80 H74 V84 H79 V80 H84 V84 H89 V80 H94 V84 H99 V80 H104 V84 H109 V80 H114 V84 H119 V80 H124 V84 V100 Z"
        fill={`url(#${uid}-calvi-mur)`}
        stroke="var(--color-brass-deep)"
        strokeWidth="0.5"
      />
      <path
        d="M44 92 H124 M44 96 H124"
        fill="none"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.4"
        opacity="0.5"
      />
      <g fill="var(--color-indigo)" opacity="0.85">
        <rect x="56.5" y="86" width="1.5" height="5" rx="0.5" />
        <rect x="101.5" y="86" width="1.5" height="5" rx="0.5" />
        <rect x="113.5" y="86" width="1.5" height="5" rx="0.5" />
      </g>
      <path
        d="M80 100 V92 Q80 86 86 84 Q92 86 92 92 V100 Z"
        fill="var(--color-indigo)"
        stroke="var(--color-brass-pale)"
        strokeWidth="0.7"
      />
      <path
        d="M82 100 V93 Q82 88.5 86 87 Q90 88.5 90 93 V100 Z"
        fill="var(--color-medal-or)"
        opacity="0.28"
      />
      <path
        d="M83.5 86 V100 M86 86 V100 M88.5 86 V100"
        fill="none"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.4"
        opacity="0.7"
      />
      <circle cx="86" cy="80" r="4" fill="var(--color-medal-or)" opacity="0.15" />
      <circle cx="86" cy="80" r="1.3" fill="var(--color-medal-or)" />

      {/* Tour ronde à drapeau et tour de guet */}
      <path
        d="M50 98 V54 H54 V50 H58 V54 H62 V50 H66 V54 H70 V50 H72 V98 Z"
        fill={`url(#${uid}-calvi-mur)`}
        stroke="var(--color-brass-deep)"
        strokeWidth="0.5"
      />
      <rect x="64" y="57" width="8" height="40" fill="var(--color-indigo)" opacity="0.15" />
      <rect
        x="59.5"
        y="62"
        width="1.6"
        height="7"
        rx="0.8"
        fill="var(--color-indigo)"
        opacity="0.85"
      />
      <rect
        x="59.5"
        y="78"
        width="1.6"
        height="6"
        rx="0.8"
        fill="var(--color-indigo)"
        opacity="0.85"
      />
      <line x1="61" y1="50" x2="61" y2="34" stroke="var(--color-brass-pale)" strokeWidth="0.7" />
      <polygon
        points="61,34 74,37.5 61,41"
        fill="var(--color-oxide)"
        stroke="var(--color-medal-or)"
        strokeWidth="0.3"
      />
      <path
        d="M110 98 V68 H112 V64 H115 V68 H118 V64 H120 V98 Z"
        fill={`url(#${uid}-calvi-mur)`}
        stroke="var(--color-brass-deep)"
        strokeWidth="0.5"
      />
      <rect
        x="113.5"
        y="72"
        width="1.4"
        height="6"
        rx="0.7"
        fill="var(--color-indigo)"
        opacity="0.85"
      />

      {/* Mer au premier plan et écume */}
      <path
        d="M0 192 Q30 186 60 192 T120 192 T180 190 L200 188 V280 H0 Z"
        fill={`url(#${uid}-calvi-mer)`}
      />
      <path
        d="M0 192 Q30 186 60 192 T120 192 T180 190 L200 188"
        fill="none"
        stroke="var(--color-brass-pale)"
        strokeWidth="0.8"
        opacity="0.45"
      />
      <g fill="none" stroke="var(--color-verdigris)" strokeWidth="0.7" opacity="0.22">
        <path d="M0 206 Q10 201 20 206 T40 206 T60 206 T80 206 T100 206 T120 206 T140 206 T160 206 T180 206 T200 206" />
        <path d="M0 218 Q10 213 20 218 T40 218 T60 218 T80 218 T100 218 T120 218 T140 218 T160 218 T180 218 T200 218" />
      </g>

      {/* Ornement : filet, créneaux, bastions d'angle et frise de vagues */}
      <rect
        x="4.5"
        y="4.5"
        width="191"
        height="271"
        fill="none"
        stroke="var(--color-brass)"
        strokeWidth="0.8"
        opacity="0.55"
      />
      <rect
        x="8"
        y="8"
        width="184"
        height="264"
        fill="none"
        stroke="var(--color-verdigris)"
        strokeWidth="0.5"
        opacity="0.6"
      />
      <path
        d="M8 14 V9 H13 V14 H17 V9 H22 V14 H26 V9 H31 V14 H35 V9 H40 V14 H44 V9 H49 V14 H53 V9 H58 V14 H62 V9 H67 V14 H71 V9 H76 V14 H80 V9 H85 V14 H89 V9 H94 V14 H98 V9 H103 V14 H107 V9 H112 V14 H116 V9 H121 V14 H125 V9 H130 V14 H134 V9 H139 V14 H143 V9 H148 V14 H152 V9 H157 V14 H161 V9 H166 V14 H170 V9 H175 V14 H179 V9 H184 V14 H188 V9 H192 V14"
        fill="none"
        stroke="var(--color-brass-pale)"
        strokeWidth="0.7"
        opacity="0.4"
      />
      <g
        fill="var(--color-brass-deep)"
        stroke="var(--color-brass-pale)"
        strokeWidth="0.5"
        opacity="0.4"
      >
        <polygon points="4,4 20,4 4,20" />
        <polygon points="196,4 180,4 196,20" />
        <polygon points="4,276 20,276 4,260" />
        <polygon points="196,276 180,276 196,260" />
      </g>
      <g fill="none" strokeWidth="0.7">
        <path
          d="M0 206 Q10 200 20 206 T40 206 T60 206 T80 206 T100 206 T120 206 T140 206 T160 206 T180 206 T200 206"
          stroke="var(--color-verdigris)"
          opacity="0.3"
        />
        <path
          d="M0 212 Q10 207 20 212 T40 212 T60 212 T80 212 T100 212 T120 212 T140 212 T160 212 T180 212 T200 212"
          stroke="var(--color-brass)"
          opacity="0.18"
        />
      </g>
    </>
  );
}
