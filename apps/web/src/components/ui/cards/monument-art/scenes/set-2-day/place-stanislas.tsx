import { useId } from 'react';

/* ── 4. Place Stanislas — perspective diurne, grilles et pavillons dorés ── */

export function PlaceStanislasDayArt() {
  const uid = useId().replace(/:/g, '');
  const grille = (
    <>
      <path
        d="M6 104 V190 M13 104 V190 M20 104 V190 M27 104 V190 M34 104 V190 M40 104 V190"
        fill="none"
        stroke="var(--color-medal-or)"
        strokeWidth="1"
        opacity="0.95"
      />
      <path
        d="M4.8 106 L6 99 L7.2 106 Z M11.8 106 L13 99 L14.2 106 Z M18.8 106 L20 99 L21.2 106 Z M25.8 106 L27 99 L28.2 106 Z M32.8 106 L34 99 L35.2 106 Z M38.8 106 L40 99 L41.2 106 Z"
        fill="var(--color-medal-or)"
      />
      <path
        d="M4 112 H41 M4 140 H41 M4 167 H41 M4 188 H41"
        fill="none"
        stroke="var(--color-medal-or)"
        strokeWidth="1.2"
      />
      <g fill="none" stroke="var(--color-medal-or)" strokeWidth="1.1">
        <path d="M20 120 C27 118 28 127 22 129 C17 130 14 125 16 120" />
        <circle cx="21" cy="148" r="7" />
        <path d="M21 143 C25 143 26 147 22 149 C19 150 17 147 19 145" />
        <path d="M9 158 C12 152 19 153 20 159 C21 165 15 168 10 165" />
        <path d="M33 158 C30 152 23 153 22 159 C21 165 27 168 32 165" />
        <path d="M8 140 C11 136 16 138 16 142" />
        <path d="M34 140 C31 136 26 138 26 142" />
      </g>
      <circle cx="21" cy="148" r="1.3" fill="var(--color-medal-or)" />
      <path
        d="M7 104 Q10 94 21 92 Q32 94 35 104"
        fill="none"
        stroke="var(--color-medal-or)"
        strokeWidth="1.4"
      />
      <path
        d="M12 102 Q15 97 21 96 Q27 97 30 102"
        fill="none"
        stroke="var(--color-brass-pale)"
        strokeWidth="0.7"
        opacity="0.85"
      />
      <path d="M21 84 L24 89 L21 94 L18 89 Z" fill="var(--color-medal-or)" />
      <circle cx="7" cy="104" r="1.5" fill="var(--color-medal-or)" />
      <circle cx="35" cy="104" r="1.5" fill="var(--color-medal-or)" />
    </>
  );
  const lampadaire = (
    <g>
      <rect
        x="42.5"
        y="100"
        width="3.5"
        height="94"
        fill="var(--color-brass-deep)"
        stroke="var(--color-medal-or)"
        strokeWidth="0.5"
      />
      <polygon
        points="41.5,100 44.25,94 47,100"
        fill="var(--color-brass-deep)"
        stroke="var(--color-medal-or)"
        strokeWidth="0.5"
      />
      <line
        x1="44.25"
        y1="94"
        x2="44.25"
        y2="90"
        stroke="var(--color-medal-or)"
        strokeWidth="0.7"
      />
      <circle cx="44.25" cy="86" r="11" fill={`url(#${uid}-stanislas-lueur)`} opacity="0.9" />
      <circle
        cx="44.25"
        cy="86"
        r="3.5"
        fill="var(--color-jour-soleil-pale)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.7"
      />
      <circle cx="44.25" cy="86" r="1.6" fill="var(--color-vellum)" opacity="0.9" />
      <polygon
        points="42,81.5 44.25,78 46.5,81.5"
        fill="var(--color-brass-deep)"
        stroke="var(--color-medal-or)"
        strokeWidth="0.5"
      />
    </g>
  );
  return (
    <>
      <defs>
        <linearGradient
          id={`${uid}-stanislas-ciel`}
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="0"
          x2="0"
          y2="166"
        >
          <stop offset="0" stopColor="var(--color-jour-ciel-haut)" />
          <stop offset="0.45" stopColor="var(--color-jour-ciel)" />
          <stop offset="0.85" stopColor="var(--color-jour-horizon)" />
          <stop offset="1" stopColor="var(--color-jour-brume)" />
        </linearGradient>
        <linearGradient
          id={`${uid}-stanislas-facade`}
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="96"
          x2="0"
          y2="168"
        >
          <stop offset="0" stopColor="var(--color-vellum)" />
          <stop offset="0.5" stopColor="var(--color-jour-pierre)" />
          <stop offset="1" stopColor="var(--color-jour-pierre-ombre)" />
        </linearGradient>
        <linearGradient
          id={`${uid}-stanislas-sol`}
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="166"
          x2="0"
          y2="280"
        >
          <stop offset="0" stopColor="var(--color-jour-pierre)" />
          <stop offset="0.35" stopColor="var(--color-jour-brume)" />
          <stop offset="1" stopColor="var(--color-vellum)" />
        </linearGradient>
        <radialGradient id={`${uid}-stanislas-lueur`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="var(--color-jour-soleil-pale)" stopOpacity="0.9" />
          <stop offset="0.5" stopColor="var(--color-jour-soleil)" stopOpacity="0.4" />
          <stop offset="1" stopColor="var(--color-jour-soleil)" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${uid}-stanislas-soleil`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="var(--color-jour-soleil-pale)" stopOpacity="0.95" />
          <stop offset="0.45" stopColor="var(--color-jour-soleil)" stopOpacity="0.4" />
          <stop offset="1" stopColor="var(--color-jour-soleil)" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Ciel clair, soleil et lueur douce de la place */}
      <rect width="200" height="280" fill={`url(#${uid}-stanislas-ciel)`} />
      <circle cx="162" cy="36" r="22" fill={`url(#${uid}-stanislas-soleil)`} opacity="0.85" />
      <circle cx="162" cy="36" r="8" fill="var(--color-jour-soleil)" />
      <circle cx="162" cy="36" r="4.5" fill="var(--color-jour-soleil-pale)" opacity="0.9" />
      <g fill="var(--color-vellum)" opacity="0.8">
        <ellipse cx="36" cy="26" rx="15" ry="3.6" />
        <ellipse cx="46" cy="22" rx="10" ry="3.2" />
        <ellipse cx="26" cy="23" rx="8" ry="2.6" />
        <ellipse cx="100" cy="40" rx="14" ry="3.2" />
        <ellipse cx="108" cy="36" rx="8" ry="2.8" />
        <ellipse cx="68" cy="60" rx="12" ry="2.8" />
        <ellipse cx="186" cy="64" rx="10" ry="2.6" />
        <ellipse cx="14" cy="66" rx="10" ry="2.6" />
      </g>
      <g fill="var(--color-jour-brume)" opacity="0.5">
        <ellipse cx="40" cy="29" rx="12" ry="2.2" />
        <ellipse cx="104" cy="43" rx="10" ry="2" />
      </g>
      <circle cx="100" cy="138" r="58" fill={`url(#${uid}-stanislas-soleil)`} opacity="0.35" />

      {/* Pavillon de gauche */}
      <polygon
        points="2,120 8,106 52,106 58,120"
        fill="var(--color-jour-terre)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.7"
      />
      <path
        d="M8 106 H52"
        fill="none"
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="0.6"
        opacity="0.65"
      />
      <g fill="var(--color-vellum)" stroke="var(--color-jour-terre)" strokeWidth="0.4">
        <polygon points="16,120 20,112 24,120" />
        <polygon points="28,120 32,112 36,120" />
        <polygon points="40,120 44,112 48,120" />
      </g>
      <g fill="var(--color-medal-or)" opacity="0.85">
        <circle cx="20" cy="116" r="1" />
        <circle cx="32" cy="116" r="1" />
        <circle cx="44" cy="116" r="1" />
      </g>
      <rect
        x="2"
        y="120"
        width="56"
        height="48"
        fill={`url(#${uid}-stanislas-facade)`}
        stroke="var(--color-jour-terre)"
        strokeWidth="0.5"
      />
      <rect
        x="2"
        y="120"
        width="56"
        height="4"
        fill="var(--color-vellum)"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.4"
      />
      <path
        d="M8 124 V168 M20 124 V168 M32 124 V168 M44 124 V168"
        fill="none"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.4"
        opacity="0.45"
      />
      <g fill="var(--color-jour-eau)" stroke="var(--color-jour-terre)" strokeWidth="0.4">
        <rect x="10" y="128" width="7" height="13" rx="1" />
        <rect x="26" y="128" width="7" height="13" rx="1" />
        <rect x="42" y="128" width="7" height="13" rx="1" />
        <rect x="10" y="150" width="7" height="13" rx="1" />
        <rect x="26" y="150" width="7" height="13" rx="1" />
        <rect x="42" y="150" width="7" height="13" rx="1" />
      </g>
      <g fill="var(--color-jour-soleil-pale)" opacity="0.7">
        <rect x="11.5" y="130" width="4" height="9" rx="0.5" />
        <rect x="27.5" y="130" width="4" height="9" rx="0.5" />
        <rect x="43.5" y="130" width="4" height="9" rx="0.5" />
        <rect x="11.5" y="152" width="4" height="9" rx="0.5" />
        <rect x="27.5" y="152" width="4" height="9" rx="0.5" />
        <rect x="43.5" y="152" width="4" height="9" rx="0.5" />
      </g>
      <path
        d="M5 145 H55 M5 166 H55"
        fill="none"
        stroke="var(--color-medal-or)"
        strokeWidth="0.8"
        strokeDasharray="1 2"
        opacity="0.85"
      />

      {/* Pavillon de droite (symétrique) */}
      <polygon
        points="142,120 148,106 192,106 198,120"
        fill="var(--color-jour-terre)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.7"
      />
      <path
        d="M148 106 H192"
        fill="none"
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="0.6"
        opacity="0.65"
      />
      <g fill="var(--color-vellum)" stroke="var(--color-jour-terre)" strokeWidth="0.4">
        <polygon points="152,120 156,112 160,120" />
        <polygon points="164,120 168,112 172,120" />
        <polygon points="176,120 180,112 184,120" />
      </g>
      <g fill="var(--color-medal-or)" opacity="0.85">
        <circle cx="156" cy="116" r="1" />
        <circle cx="168" cy="116" r="1" />
        <circle cx="180" cy="116" r="1" />
      </g>
      <rect
        x="142"
        y="120"
        width="56"
        height="48"
        fill={`url(#${uid}-stanislas-facade)`}
        stroke="var(--color-jour-terre)"
        strokeWidth="0.5"
      />
      <rect
        x="142"
        y="120"
        width="56"
        height="4"
        fill="var(--color-vellum)"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.4"
      />
      <path
        d="M158 124 V168 M170 124 V168 M182 124 V168 M194 124 V168"
        fill="none"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.4"
        opacity="0.45"
      />
      <g fill="var(--color-jour-eau)" stroke="var(--color-jour-terre)" strokeWidth="0.4">
        <rect x="183" y="128" width="7" height="13" rx="1" />
        <rect x="167" y="128" width="7" height="13" rx="1" />
        <rect x="151" y="128" width="7" height="13" rx="1" />
        <rect x="183" y="150" width="7" height="13" rx="1" />
        <rect x="167" y="150" width="7" height="13" rx="1" />
        <rect x="151" y="150" width="7" height="13" rx="1" />
      </g>
      <g fill="var(--color-jour-soleil-pale)" opacity="0.7">
        <rect x="184.5" y="130" width="4" height="9" rx="0.5" />
        <rect x="168.5" y="130" width="4" height="9" rx="0.5" />
        <rect x="152.5" y="130" width="4" height="9" rx="0.5" />
        <rect x="184.5" y="152" width="4" height="9" rx="0.5" />
        <rect x="168.5" y="152" width="4" height="9" rx="0.5" />
        <rect x="152.5" y="152" width="4" height="9" rx="0.5" />
      </g>
      <path
        d="M145 145 H195 M145 166 H195"
        fill="none"
        stroke="var(--color-medal-or)"
        strokeWidth="0.8"
        strokeDasharray="1 2"
        opacity="0.85"
      />

      {/* Arc central, statues et arches */}
      <rect
        x="76"
        y="108"
        width="48"
        height="57"
        fill={`url(#${uid}-stanislas-facade)`}
        stroke="var(--color-jour-terre)"
        strokeWidth="0.5"
      />
      <rect
        x="78"
        y="96"
        width="44"
        height="12"
        fill="var(--color-vellum)"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.5"
      />
      <path
        d="M84 101 H96 M104 101 H116"
        fill="none"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.5"
        opacity="0.6"
      />
      <rect
        x="74"
        y="106"
        width="52"
        height="5"
        fill="var(--color-vellum)"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.4"
      />
      <g>
        <g transform="translate(84 0)">
          <rect
            x="-3"
            y="90"
            width="6"
            height="6"
            fill="var(--color-vellum)"
            stroke="var(--color-jour-terre)"
            strokeWidth="0.4"
          />
          <circle cx="0" cy="84" r="1.5" fill="var(--color-medal-bronze)" />
          <path
            d="M-2 90 V87 Q0 84.5 2 87 V90 Z"
            fill="var(--color-medal-bronze)"
            stroke="var(--color-jour-terre)"
            strokeWidth="0.3"
          />
        </g>
        <g transform="translate(100 0)">
          <rect
            x="-3"
            y="90"
            width="6"
            height="6"
            fill="var(--color-vellum)"
            stroke="var(--color-jour-terre)"
            strokeWidth="0.4"
          />
          <circle cx="0" cy="83.5" r="1.7" fill="var(--color-medal-bronze)" />
          <path
            d="M-2.2 90 V86.5 Q0 84 2.2 86.5 V90 Z"
            fill="var(--color-medal-bronze)"
            stroke="var(--color-jour-terre)"
            strokeWidth="0.3"
          />
        </g>
        <g transform="translate(116 0)">
          <rect
            x="-3"
            y="90"
            width="6"
            height="6"
            fill="var(--color-vellum)"
            stroke="var(--color-jour-terre)"
            strokeWidth="0.4"
          />
          <circle cx="0" cy="84" r="1.5" fill="var(--color-medal-bronze)" />
          <path
            d="M-2 90 V87 Q0 84.5 2 87 V90 Z"
            fill="var(--color-medal-bronze)"
            stroke="var(--color-jour-terre)"
            strokeWidth="0.3"
          />
        </g>
      </g>
      <path
        d="M90 164 V138 Q90 128 100 124 Q110 128 110 138 V164 Z"
        fill="var(--color-jour-eau-profonde)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.7"
      />
      <path
        d="M93 164 V139 Q93 131 100 128 Q107 131 107 139 V164 Z"
        fill="var(--color-jour-soleil-pale)"
        opacity="0.4"
      />
      <path
        d="M81 164 V150 Q81 143 85 140 Q89 143 89 150 V164 Z M111 164 V150 Q111 143 115 140 Q119 143 119 150 V164 Z"
        fill="var(--color-jour-eau-profonde)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.5"
      />
      <path
        d="M89.5 112 V164 M110.5 112 V164"
        fill="none"
        stroke="var(--color-medal-or)"
        strokeWidth="0.6"
        opacity="0.8"
      />
      <circle
        cx="100"
        cy="117"
        r="2.2"
        fill="none"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.5"
        opacity="0.7"
      />

      {/* Pavés en perspective et reflets doux */}
      <rect x="0" y="168" width="200" height="112" fill={`url(#${uid}-stanislas-sol)`} />
      <ellipse cx="100" cy="170" rx="88" ry="4" fill="var(--color-jour-ombre)" opacity="0.1" />
      <g fill="none" stroke="var(--color-jour-terre)" strokeWidth="0.6" opacity="0.35">
        <path d="M80 168 L0 204 M84 168 L20 204 M92 168 L60 204 M100 168 L100 204 M108 168 L140 204 M116 168 L180 204 M120 168 L200 204" />
      </g>
      <g fill="none" stroke="var(--color-jour-terre)" strokeWidth="0.5" opacity="0.22">
        <path d="M0 174 H200 M0 182 H200 M0 190 H200 M0 200 H200" />
      </g>
      <ellipse cx="100" cy="182" rx="36" ry="8" fill="var(--color-jour-soleil)" opacity="0.2" />

      {/* Fontaine centrale et statue */}
      <ellipse
        cx="100"
        cy="174"
        rx="22"
        ry="5"
        fill="var(--color-jour-pierre)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.8"
      />
      <ellipse cx="100" cy="174" rx="18" ry="3" fill="var(--color-jour-eau)" opacity="0.9" />
      <rect
        x="97"
        y="158"
        width="6"
        height="11"
        fill="var(--color-jour-pierre-ombre)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.4"
      />
      <circle cx="100" cy="143" r="2.2" fill="var(--color-medal-bronze)" />
      <path
        d="M97 158 V150 Q98 145 100 145 Q102 145 103 150 V158 Z M102.5 149 L106 143"
        fill="var(--color-medal-bronze)"
        stroke="var(--color-medal-or)"
        strokeWidth="0.4"
      />
      <g fill="none" stroke="var(--color-vellum)" strokeWidth="0.6" opacity="0.9">
        <path d="M100 168 Q94 158 88 170" />
        <path d="M100 168 Q107 157 112 170" />
        <path d="M100 168 Q100 154 100 166" />
      </g>
      <g fill="var(--color-vellum)" opacity="0.85">
        <circle cx="88" cy="170" r="0.7" />
        <circle cx="112" cy="170" r="0.7" />
      </g>

      {/* Grilles dorées et lampadaires en premier plan */}
      {grille}
      <g transform="translate(200 0) scale(-1 1)">{grille}</g>
      {lampadaire}
      <g transform="translate(200 0) scale(-1 1)">{lampadaire}</g>

      {/* Ornement : filet doré, pointillé et volutes rocaille d'angle */}
      <rect
        x="4.5"
        y="4.5"
        width="191"
        height="271"
        fill="none"
        stroke="var(--color-medal-or)"
        strokeWidth="0.8"
        opacity="0.65"
      />
      <rect
        x="10"
        y="10"
        width="180"
        height="260"
        fill="none"
        stroke="var(--color-brass)"
        strokeWidth="0.4"
        strokeDasharray="2 4"
        opacity="0.7"
      />
      <g fill="none" stroke="var(--color-medal-or)" strokeWidth="0.8" opacity="0.8">
        <path d="M8 32 C8 18 18 8 32 8 C24 12 18 18 14 26 C20 20 26 16 36 16" />
        <path
          d="M8 32 C8 18 18 8 32 8 C24 12 18 18 14 26 C20 20 26 16 36 16"
          transform="translate(200 0) scale(-1 1)"
        />
        <path
          d="M8 32 C8 18 18 8 32 8 C24 12 18 18 14 26 C20 20 26 16 36 16"
          transform="translate(0 280) scale(1 -1)"
        />
        <path
          d="M8 32 C8 18 18 8 32 8 C24 12 18 18 14 26 C20 20 26 16 36 16"
          transform="translate(200 280) scale(-1 -1)"
        />
      </g>
    </>
  );
}
