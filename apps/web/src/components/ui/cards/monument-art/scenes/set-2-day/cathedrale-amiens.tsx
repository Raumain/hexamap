import { useId } from 'react';

/* ── 5. Cathédrale d'Amiens — large façade, trois portails, tours jumelles ─ */

export function CathedraleAmiensDayArt() {
  const uid = useId().replace(/:/g, '');
  return (
    <>
      <defs>
        <linearGradient id={`${uid}-amiens-ciel`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-jour-ciel-haut)" />
          <stop offset="0.28" stopColor="var(--color-jour-ciel)" />
          <stop offset="0.52" stopColor="var(--color-jour-horizon)" />
          <stop offset="0.68" stopColor="var(--color-jour-brume)" />
          <stop offset="1" stopColor="var(--color-vellum)" />
        </linearGradient>
        <linearGradient
          id={`${uid}-amiens-pierre`}
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="40"
          x2="0"
          y2="190"
        >
          <stop offset="0" stopColor="var(--color-vellum)" />
          <stop offset="0.45" stopColor="var(--color-jour-pierre)" />
          <stop offset="1" stopColor="var(--color-jour-pierre-ombre)" />
        </linearGradient>
        <linearGradient id={`${uid}-amiens-vitrail`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-jour-eau-profonde)" />
          <stop offset="0.5" stopColor="var(--color-indigo)" />
          <stop offset="1" stopColor="var(--color-jour-terre)" />
        </linearGradient>
        <linearGradient id={`${uid}-amiens-sol`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-jour-pierre)" />
          <stop offset="0.4" stopColor="var(--color-jour-brume)" />
          <stop offset="1" stopColor="var(--color-vellum)" />
        </linearGradient>
        <radialGradient id={`${uid}-amiens-lueur`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="var(--color-jour-soleil-pale)" stopOpacity="0.9" />
          <stop offset="0.5" stopColor="var(--color-jour-soleil)" stopOpacity="0.35" />
          <stop offset="1" stopColor="var(--color-jour-soleil)" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Ciel bleu-vert pâle, soleil et lueur derrière la façade */}
      <rect width="200" height="280" fill={`url(#${uid}-amiens-ciel)`} />
      <circle cx="164" cy="34" r="20" fill={`url(#${uid}-amiens-lueur)`} opacity="0.85" />
      <circle cx="164" cy="34" r="8" fill="var(--color-jour-soleil)" />
      <circle cx="164" cy="34" r="4.5" fill="var(--color-jour-soleil-pale)" opacity="0.9" />
      <g fill="var(--color-vellum)" opacity="0.8">
        <ellipse cx="38" cy="24" rx="15" ry="3.6" />
        <ellipse cx="48" cy="20" rx="10" ry="3.2" />
        <ellipse cx="28" cy="21" rx="8" ry="2.6" />
        <ellipse cx="100" cy="38" rx="13" ry="3" />
        <ellipse cx="108" cy="34" rx="8" ry="2.6" />
        <ellipse cx="78" cy="54" rx="11" ry="2.6" />
        <ellipse cx="14" cy="66" rx="10" ry="2.4" />
        <ellipse cx="186" cy="62" rx="10" ry="2.4" />
      </g>
      <g fill="var(--color-jour-brume)" opacity="0.5">
        <ellipse cx="42" cy="27" rx="12" ry="2.2" />
        <ellipse cx="104" cy="41" rx="10" ry="2" />
      </g>
      <circle cx="100" cy="120" r="34" fill={`url(#${uid}-amiens-lueur)`} opacity="0.45" />

      {/* Ornement : double filet, frise de trèfles en arcs et trèfles d'angle */}
      <rect
        x="4.5"
        y="4.5"
        width="191"
        height="271"
        fill="none"
        stroke="var(--color-brass)"
        strokeWidth="0.8"
        opacity="0.65"
      />
      <rect
        x="9.5"
        y="9.5"
        width="181"
        height="261"
        fill="none"
        stroke="var(--color-verdigris)"
        strokeWidth="0.5"
        opacity="0.55"
      />
      <path
        d="M20 18 Q22 14 24 16 Q25 10 28 10 Q31 10 32 16 Q34 14 36 18 Q38 14 40 16 Q41 10 44 10 Q47 10 48 16 Q50 14 52 18 Q54 14 56 16 Q57 10 60 10 Q63 10 64 16 Q66 14 68 18 Q70 14 72 16 Q73 10 76 10 Q79 10 80 16 Q82 14 84 18 Q86 14 88 16 Q89 10 92 10 Q95 10 96 16 Q98 14 100 18 Q102 14 104 16 Q105 10 108 10 Q111 10 112 16 Q114 14 116 18 Q118 14 120 16 Q121 10 124 10 Q127 10 128 16 Q130 14 132 18 Q134 14 136 16 Q137 10 140 10 Q143 10 144 16 Q146 14 148 18 Q150 14 152 16 Q153 10 156 10 Q159 10 160 16 Q162 14 164 18 Q166 14 168 16 Q169 10 172 10 Q175 10 176 16 Q178 14 180 18"
        fill="none"
        stroke="var(--color-brass)"
        strokeWidth="0.7"
        opacity="0.55"
      />
      <g fill="none" stroke="var(--color-jour-terre)" strokeWidth="0.7" opacity="0.6">
        <circle cx="24" cy="29.5" r="3" />
        <circle cx="21.5" cy="34" r="3" />
        <circle cx="26.5" cy="34" r="3" />
        <circle cx="176" cy="29.5" r="3" />
        <circle cx="173.5" cy="34" r="3" />
        <circle cx="178.5" cy="34" r="3" />
      </g>
      <g fill="var(--color-jour-terre)" opacity="0.7">
        <circle cx="24" cy="32.5" r="1.1" />
        <circle cx="176" cy="32.5" r="1.1" />
      </g>

      {/* Arcs-boutants et culées latérales */}
      <rect
        x="14"
        y="150"
        width="5"
        height="38"
        fill={`url(#${uid}-amiens-pierre)`}
        stroke="var(--color-jour-terre)"
        strokeWidth="0.5"
      />
      <polygon
        points="13,150 16.5,136 20,150"
        fill="var(--color-jour-terre)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.4"
      />
      <path
        d="M30 126 Q22 134 18 152 L13 150 Q17 130 30 118 Z"
        fill="var(--color-jour-pierre-ombre)"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.5"
        opacity="0.9"
      />
      <rect
        x="181"
        y="150"
        width="5"
        height="38"
        fill={`url(#${uid}-amiens-pierre)`}
        stroke="var(--color-jour-terre)"
        strokeWidth="0.5"
      />
      <polygon
        points="180,150 183.5,136 187,150"
        fill="var(--color-jour-terre)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.4"
      />
      <path
        d="M170 126 Q178 134 182 152 L187 150 Q183 130 170 118 Z"
        fill="var(--color-jour-pierre-ombre)"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.5"
        opacity="0.9"
      />

      {/* Tours jumelles trapues */}
      <rect x="30" y="52" width="32" height="134" fill={`url(#${uid}-amiens-pierre)`} />
      <rect x="138" y="52" width="32" height="134" fill={`url(#${uid}-amiens-pierre)`} />
      <rect
        x="28"
        y="46"
        width="36"
        height="6"
        fill="var(--color-vellum)"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.5"
      />
      <rect
        x="136"
        y="46"
        width="36"
        height="6"
        fill="var(--color-vellum)"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.5"
      />
      <g fill="var(--color-jour-terre)" stroke="var(--color-brass-deep)" strokeWidth="0.4">
        <polygon points="30,46 33,32 36,46" />
        <polygon points="56,46 59,32 62,46" />
        <polygon points="138,46 141,32 144,46" />
        <polygon points="164,46 167,32 170,46" />
      </g>
      <path
        d="M30 62 H62 M30 110 H62 M30 156 H62 M138 62 H170 M138 110 H170 M138 156 H170"
        fill="none"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.5"
        opacity="0.55"
      />
      <path
        d="M35 102 V82 Q38 72 41 82 V102 Z M51 102 V82 Q54 72 57 82 V102 Z M35 148 V128 Q38 118 41 128 V148 Z M51 148 V128 Q54 118 57 128 V148 Z M143 102 V82 Q146 72 149 82 V102 Z M159 102 V82 Q162 72 165 82 V102 Z M143 148 V128 Q146 118 149 128 V148 Z M159 148 V128 Q162 118 165 128 V148 Z"
        fill={`url(#${uid}-amiens-vitrail)`}
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="0.6"
        opacity="0.9"
      />

      {/* Nef centrale, grand gable et rosace */}
      <rect x="62" y="104" width="76" height="82" fill={`url(#${uid}-amiens-pierre)`} />
      <polygon
        points="62,104 100,72 138,104"
        fill={`url(#${uid}-amiens-pierre)`}
        stroke="var(--color-jour-terre)"
        strokeWidth="0.7"
      />
      <path
        d="M100 72 V64 M96 67 H104"
        fill="none"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.8"
      />
      <g fill="var(--color-jour-terre)">
        <circle cx="69.6" cy="94.4" r="1" />
        <circle cx="77.2" cy="88.8" r="1" />
        <circle cx="84.8" cy="83.2" r="1" />
        <circle cx="92.4" cy="77.6" r="1" />
        <circle cx="130.4" cy="94.4" r="1" />
        <circle cx="122.8" cy="88.8" r="1" />
        <circle cx="115.2" cy="83.2" r="1" />
        <circle cx="107.6" cy="77.6" r="1" />
      </g>
      <circle
        cx="100"
        cy="87"
        r="4"
        fill="var(--color-jour-eau-profonde)"
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="0.5"
      />
      <circle cx="100" cy="122" r="30" fill={`url(#${uid}-amiens-lueur)`} opacity="0.45" />
      <circle
        cx="100"
        cy="120"
        r="13"
        fill={`url(#${uid}-amiens-vitrail)`}
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="0.8"
      />
      <circle
        cx="100"
        cy="120"
        r="15.5"
        fill="none"
        stroke="var(--color-brass)"
        strokeWidth="1.1"
      />
      <path
        d="M100 120 L113 120 M100 120 L109.2 129.2 M100 120 L100 133 M100 120 L90.8 129.2 M100 120 L87 120 M100 120 L90.8 110.8 M100 120 L100 107 M100 120 L109.2 110.8"
        fill="none"
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="0.5"
        opacity="0.85"
      />
      <circle
        cx="100"
        cy="120"
        r="8.5"
        fill="none"
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="0.6"
        opacity="0.8"
      />
      <circle cx="100" cy="120" r="3.5" fill="var(--color-medal-or)" />
      <g fill="var(--color-jour-soleil-pale)" opacity="0.65">
        <circle cx="110" cy="120" r="1.7" />
        <circle cx="107" cy="127" r="1.7" />
        <circle cx="100" cy="130" r="1.7" />
        <circle cx="93" cy="127" r="1.7" />
        <circle cx="90" cy="120" r="1.7" />
        <circle cx="93" cy="113" r="1.7" />
        <circle cx="100" cy="110" r="1.7" />
        <circle cx="107" cy="113" r="1.7" />
      </g>

      {/* Galerie des rois et triforium en arcatures */}
      <rect
        x="64"
        y="138"
        width="72"
        height="10"
        fill="var(--color-jour-terre)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.6"
        opacity="0.85"
      />
      <path
        d="M72 138 V148 M80 138 V148 M88 138 V148 M96 138 V148 M104 138 V148 M112 138 V148 M120 138 V148 M128 138 V148"
        fill="none"
        stroke="var(--color-vellum)"
        strokeWidth="0.6"
        opacity="0.65"
      />
      <path
        d="M64 142 Q68 136 72 142 Q76 136 80 142 Q84 136 88 142 Q92 136 96 142 Q100 136 104 142 Q108 136 112 142 Q116 136 120 142 Q124 136 128 142 Q132 136 136 142"
        fill="none"
        stroke="var(--color-vellum)"
        strokeWidth="0.6"
        opacity="0.65"
      />
      <path
        d="M66.5 147 V143 Q68 141.2 69.5 143 V147 Z M74.5 147 V143 Q76 141.2 77.5 143 V147 Z M82.5 147 V143 Q84 141.2 85.5 143 V147 Z M90.5 147 V143 Q92 141.2 93.5 143 V147 Z M98.5 147 V143 Q100 141.2 101.5 143 V147 Z M106.5 147 V143 Q108 141.2 109.5 143 V147 Z M114.5 147 V143 Q116 141.2 117.5 143 V147 Z M122.5 147 V143 Q124 141.2 125.5 143 V147 Z M130.5 147 V143 Q132 141.2 133.5 143 V147 Z"
        fill="var(--color-vellum)"
        opacity="0.75"
      />
      <path
        d="M64 156 Q67 150 70 156 Q73 150 76 156 Q79 150 82 156 Q85 150 88 156 Q91 150 94 156 Q97 150 100 156 Q103 150 106 156 Q109 150 112 156 Q115 150 118 156 Q121 150 124 156 Q127 150 130 156 Q133 150 136 156"
        fill="none"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.8"
        opacity="0.6"
      />
      <path
        d="M64 150 H136 M64 159 H136 M66 104 V186 M134 104 V186"
        fill="none"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.5"
        opacity="0.4"
      />

      {/* Trois portails à voussures et niches */}
      <polygon
        points="84,160 85.5,152 87,160"
        fill="var(--color-jour-terre)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.4"
      />
      <polygon
        points="113,160 114.5,152 116,160"
        fill="var(--color-jour-terre)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.4"
      />
      <path
        d="M87 186 V174 Q87 166 100 160 Q113 166 113 174 V186"
        fill="none"
        stroke="var(--color-jour-terre)"
        strokeWidth="1.4"
      />
      <path
        d="M90 186 V175 Q90 168 100 163.5 Q110 168 110 175 V186"
        fill="none"
        stroke="var(--color-medal-bronze)"
        strokeWidth="1"
      />
      <path
        d="M94 186 V177 Q94 171 100 169 Q106 171 106 177 V186 Z"
        fill="var(--color-jour-eau-profonde)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.8"
      />
      <path
        d="M96 186 V178 Q96 173 100 172 Q104 173 104 178 V186 Z"
        fill="var(--color-jour-soleil-pale)"
        opacity="0.4"
      />
      <rect
        x="99.2"
        y="173"
        width="1.6"
        height="13"
        fill="var(--color-jour-soleil-pale)"
        opacity="0.85"
      />
      <circle cx="100" cy="166" r="1.5" fill="var(--color-jour-soleil-pale)" opacity="0.8" />
      <path
        d="M71 186 V179 Q71 172 77 169 Q83 172 83 179 V186"
        fill="none"
        stroke="var(--color-jour-terre)"
        strokeWidth="1.1"
      />
      <path
        d="M74 186 V180 Q74 175 77 174 Q80 175 80 180 V186 Z"
        fill="var(--color-jour-eau-profonde)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.6"
      />
      <path
        d="M75.4 186 V180.5 Q75.4 177 77 176 Q78.6 177 78.6 180.5 V186 Z"
        fill="var(--color-jour-soleil-pale)"
        opacity="0.35"
      />
      <path
        d="M117 186 V179 Q117 172 123 169 Q129 172 129 179 V186"
        fill="none"
        stroke="var(--color-jour-terre)"
        strokeWidth="1.1"
      />
      <path
        d="M120 186 V180 Q120 175 123 174 Q126 175 126 180 V186 Z"
        fill="var(--color-jour-eau-profonde)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.6"
      />
      <path
        d="M121.4 186 V180.5 Q121.4 177 123 176 Q124.6 177 124.6 180.5 V186 Z"
        fill="var(--color-jour-soleil-pale)"
        opacity="0.35"
      />

      {/* Parvis clair et marches */}
      <rect x="0" y="186" width="200" height="94" fill={`url(#${uid}-amiens-sol)`} />
      <ellipse cx="100" cy="188" rx="76" ry="3.6" fill="var(--color-jour-ombre)" opacity="0.1" />
      <path
        d="M0 186 H200 M58 190 H142 M64 193 H136"
        fill="none"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.6"
        opacity="0.45"
      />
      <g fill="var(--color-jour-soleil)" opacity="0.2">
        <ellipse cx="100" cy="201" rx="16" ry="1.4" />
        <ellipse cx="77" cy="199" rx="7" ry="1" />
        <ellipse cx="123" cy="199" rx="7" ry="1" />
      </g>
    </>
  );
}
